import {createHmac} from 'node:crypto';
import argon2 from 'argon2';
import {httpError} from './http.mjs';
import {sha256,randomToken} from './security.mjs';
import {normalizeUsername,normalizeAdminContact,generateTotpSecret,sealTotp,openTotp,matchTotpStep} from './admin-totp.mjs';

const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
const credentials=()=>httpError(401,'Invalid credentials or verification code.','ADMIN_AUTH_INVALID');
const unavailable=()=>httpError(503,'Administrator TOTP is not configured.','ADMIN_AUTH_UNAVAILABLE');
const invalid=()=>httpError(400,'Invalid administrator registration details.','ADMIN_AUTH_DETAILS');
const conflict=()=>httpError(409,'Enrollment unavailable or identity already assigned.','ADMIN_AUTH_CONFLICT');
const limited=()=>httpError(429,'Too many attempts. Try again later.','ADMIN_AUTH_RATE_LIMIT');
const passwordValid=p=>typeof p==='string'&&p.length>=12&&p.length<=128;

export function registerAdminAuth(api,{key,db,transaction,issueSession,dummyHash,isRequired,activate}) {
  api.get('/auth/admin/status',async()=>{if(key)await activate();return {data:{enabled:await isRequired(),configured:!!key},error:null};});
  const requireEnabled=async()=>{if(!key)throw unavailable();await activate();};
  const options={bodyLimit:4096,config:{rateLimit:{max:10,timeWindow:'10 minutes'}}};
  const response=(request,data)=>({data,error:null,requestId:request.id});
  async function limit(client,scope,value,max) {
    const digest=createHmac('sha256',key).update('admin:'+scope+':'+value).digest('hex');
    const result=await client.query("insert into phone_auth_limits(key,window_start,hits) values($1,now(),1) on conflict(key) do update set window_start=case when phone_auth_limits.window_start<=now()-interval '10 minutes' then now() else phone_auth_limits.window_start end,hits=case when phone_auth_limits.window_start<=now()-interval '10 minutes' then 1 else least(phone_auth_limits.hits+1,$2+1) end returning hits",[digest,max]);
    return result.rows[0].hits<=max;
  }
  async function checkLimits(request,scope,identity) {
    const allowed=await transaction(async c=>{
      const ip=await limit(c,scope+'-ip',request.ip,20);
      const account=await limit(c,scope+'-identity',identity,8);
      return ip&&account;
    });
    if(!allowed)throw limited();
  }
  async function identityFree(client,username,contact,existingId) {
    const found=await client.query('select id from users where (admin_username=$1 or lower(email)=$2 or phone=$3) and ($4::uuid is null or id<>$4::uuid)',[username,contact.email,contact.phone,existingId]);
    return found.rowCount===0;
  }
  api.post('/auth/admin/enroll',options,async request=>{
    await requireEnabled();
    const {username:rawUsername,contact:rawContact,license,password,passwordConfirm}=request.body||{};
    const username=normalizeUsername(rawUsername),contact=normalizeAdminContact(rawContact);
    if(!username||!contact||typeof license!=='string'||!tokenPattern.test(license)||!passwordValid(password)||password!==passwordConfirm)throw invalid();
    const licenseDigest=sha256(license);
    await checkLimits(request,'enroll',licenseDigest);
    const eligible=(await db('select * from admin_enrollment_licenses where digest=$1 and contact=$2 and consumed_at is null and expires_at>now()',[licenseDigest,contact.value])).rows[0];
    if(!eligible)throw credentials();
    const hash=await argon2.hash(password,{type:argon2.argon2id});
    const secret=generateTotpSecret(),token=randomToken(32),digest=sha256(token);
    const encrypted=sealTotp(key,username,secret);
    const result=await transaction(async c=>{
      const row=(await c.query('select * from admin_enrollment_licenses where digest=$1 and contact=$2 and consumed_at is null and expires_at>now() for update',[licenseDigest,contact.value])).rows[0];
      if(!row||!await identityFree(c,username,contact,row.existing_user_id))return false;
      if(row.existing_user_id&&!(await c.query('select 1 from users u join restaurant_memberships m on m.user_id=u.id where u.id=$1 and u.active and u.admin_username is null and m.restaurant_id=$2 and m.role=$3',[row.existing_user_id,row.restaurant_id,row.role])).rowCount)return false;
      await c.query('delete from admin_enrollments where expires_at<=now() or license_digest=$1',[licenseDigest]);
      await c.query("insert into admin_enrollments(digest,license_digest,username,password_hash,totp_ciphertext,expires_at) values($1,$2,$3,$4,$5,now()+interval '10 minutes')",[digest,licenseDigest,username,hash,encrypted]);
      return true;
    });
    if(!result)throw conflict();
    const uri='otpauth://totp/'+encodeURIComponent('RAMEN:'+username)+'?secret='+secret+'&issuer=RAMEN&algorithm=SHA1&digits=6&period=30';
    return response(request,{enrollment:token,secret,uri,expiresIn:600});
  });
  api.post('/auth/admin/confirm',options,async(request,reply)=>{
    await requireEnabled();
    const {enrollment,code}=request.body||{};
    if(typeof enrollment!=='string'||!tokenPattern.test(enrollment)||typeof code!=='string'||!/^\d{6}$/.test(code))throw credentials();
    const digest=sha256(enrollment);
    await checkLimits(request,'confirm',digest);
    let result;
    try{
      result=await transaction(async c=>{
        // Always lock the license before the pending enrollment; serializes confirmation and re-enrollment.
        const pending=(await c.query('select license_digest from admin_enrollments where digest=$1',[digest])).rows[0];
        if(!pending)return null;
        const license=(await c.query('select * from admin_enrollment_licenses where digest=$1 and expires_at>now() and consumed_at is null for update',[pending.license_digest])).rows[0];
        if(!license)return null;
        const row=(await c.query('select * from admin_enrollments where digest=$1 and expires_at>now() and attempts<5 for update',[digest])).rows[0];
        if(!row)return null;
        const step=matchTotpStep(openTotp(key,row.username,row.totp_ciphertext),code);
        if(step===null){await c.query('update admin_enrollments set attempts=attempts+1 where digest=$1',[digest]);return null;}
        const contact=normalizeAdminContact(license.contact);
        if(!contact||!await identityFree(c,row.username,contact,license.existing_user_id))return null;
        let user;
        if(license.existing_user_id){
          user=(await c.query("update users u set admin_username=$1,password_hash=$2,admin_totp_ciphertext=$3,admin_totp_last_step=$4,email=coalesce($5,email),phone=coalesce($6,phone) where id=$7 and active and admin_username is null and exists(select 1 from restaurant_memberships m where m.user_id=u.id and m.restaurant_id=$8 and m.role=$9) returning u.id,u.email,u.phone,u.display_name",[row.username,row.password_hash,row.totp_ciphertext,step,contact.email,contact.phone,license.existing_user_id,license.restaurant_id,license.role])).rows[0];
          if(!user)return null;
        }else{
          user=(await c.query('insert into users(admin_username,password_hash,admin_totp_ciphertext,admin_totp_last_step,email,phone,display_name) values($1,$2,$3,$4,$5,$6,$1) returning id,email,phone,display_name',[row.username,row.password_hash,row.totp_ciphertext,step,contact.email,contact.phone])).rows[0];
          await c.query('insert into restaurant_memberships(restaurant_id,user_id,role) values($1,$2,$3)',[license.restaurant_id,user.id,license.role]);
        }
        await c.query('update admin_enrollment_licenses set consumed_at=now() where digest=$1',[license.digest]);
        await c.query('delete from admin_enrollments where license_digest=$1',[license.digest]);
        await c.query('delete from sessions where user_id=$1',[user.id]);
        const session=await issueSession(c,user,request,true);
        return {user,session};
      });
    }catch(error){if(error.code==='23505')throw conflict();throw error;}
    if(!result)throw credentials();
    result.session.setCookies(reply);
    return response(request,{role:'admin',user:{id:result.user.id,displayName:result.user.display_name},csrfToken:result.session.csrf});
  });
  api.post('/auth/admin/login',options,async(request,reply)=>{
    await requireEnabled();
    const {username:rawUsername,password,code}=request.body||{};
    const username=normalizeUsername(rawUsername);
    if(!username||typeof password!=='string'||password.length>128||!password||typeof code!=='string'||!/^\d{6}$/.test(code))throw credentials();
    await checkLimits(request,'login',username);
    const user=(await db('select id,active,password_hash,admin_totp_ciphertext from users where admin_username=$1',[username])).rows[0];
    const valid=await argon2.verify(user?.password_hash||dummyHash,password).catch(()=>false);
    if(!user?.active||!valid||!user.admin_totp_ciphertext)throw credentials();
    const result=await transaction(async c=>{
      const fresh=(await c.query('select id,display_name,active,password_hash,admin_totp_ciphertext,admin_totp_last_step from users where id=$1 and admin_username=$2 for update',[user.id,username])).rows[0];
      if(!fresh?.active||fresh.password_hash!==user.password_hash||fresh.admin_totp_ciphertext!==user.admin_totp_ciphertext||!(await c.query('select 1 from restaurant_memberships where user_id=$1',[user.id])).rowCount)return null;
      const step=matchTotpStep(openTotp(key,username,fresh.admin_totp_ciphertext),code,fresh.admin_totp_last_step);
      if(step===null)return null;
      await c.query('update users set admin_totp_last_step=$1 where id=$2',[step,user.id]);
      return {user:fresh,session:await issueSession(c,fresh,request,true)};
    });
    if(!result)throw credentials();
    result.session.setCookies(reply);
    return response(request,{role:'admin',user:{id:result.user.id,displayName:result.user.display_name},csrfToken:result.session.csrf});
  });
}
