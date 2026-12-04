/* Adapt the Barber main owner enrollment/TOTP contract to RAMEN's single-restaurant
 * PostgreSQL users, memberships and sessions. No external service or default key. */
import crypto from 'node:crypto';
import {httpError} from './http.mjs';
import {randomToken,safeEqual,sha256} from './security.mjs';
import {normalizePhone} from './phone-auth.mjs';

const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
const hexKey=/^[0-9a-f]{64}$/i;
const invalid=()=>httpError(400,'Invalid owner enrollment details.','OWNER_AUTH_INVALID');
const denied=()=>httpError(401,'Invalid credentials or verification code.','OWNER_AUTH_DENIED');
const unavailable=()=>httpError(503,'Owner authentication is not configured.','OWNER_AUTH_UNAVAILABLE');
const conflict=()=>httpError(409,'Owner enrollment is unavailable or identity is already in use.','OWNER_AUTH_CONFLICT');
const limited=()=>httpError(429,'Too many attempts. Try again later.','OWNER_AUTH_RATE_LIMIT');

export function ownerAuthConfig(env) {
  const raw=String(env.RAMEN_OWNER_AUTH_KEY||'');
  const hash=String(env.RAMEN_OWNER_SETUP_KEY_HASH||'');
  if((raw&&!hexKey.test(raw))||(hash&&!hexKey.test(hash))||(hash&&!raw))throw Error('Invalid RAMEN owner authentication configuration.');
  return {key:raw?Buffer.from(raw,'hex'):null,setupHash:hash.toLowerCase()};
}
export function normalizeOwnerUsername(value) {
  if(typeof value!=='string')return null;
  const s=value.trim().toLowerCase();
  return /^[a-z0-9_][a-z0-9_.-]{2,31}$/.test(s)&&!normalizePhone(s)?s:null;
}
export function ownerIdentity(value) {
  if(typeof value!=='string'||value.length>254)return null;
  const s=value.trim().toLowerCase();
  const phone=normalizePhone(s);
  if(phone)return {email:null,phone};
  if(/^[^\s@<>]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(s)&&!/[\p{Cc}\p{Cf}]/u.test(s)&&s.split('@')[0].length<=64)return {email:s,phone:null};
  return null;
}
export function generateOwnerTotpSecret(){
  let bits=0,v=0,s='';
  for(const byte of crypto.randomBytes(20)){v=(v<<8)|byte;bits+=8;while(bits>=5){s+=alphabet[(v>>>(bits-5))&31];bits-=5;}}
  return s;
}
function decodeBase32(secret){
  if(typeof secret!=='string'||!/^[A-Z2-7]{32}$/.test(secret))throw Error('Invalid TOTP secret');
  let bits=0,v=0;const out=[];
  for(const c of secret){v=(v<<5)|alphabet.indexOf(c);bits+=5;if(bits>=8){out.push((v>>>(bits-8))&255);bits-=8;}}
  return Buffer.from(out);
}
export function ownerTotpAt(secret,step){
  const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(step));
  const digest=crypto.createHmac('sha1',decodeBase32(secret)).update(counter).digest();
  return String((digest.readUInt32BE(digest[digest.length-1]&15)&0x7fffffff)%1000000).padStart(6,'0');
}
export function matchOwnerTotp(secret,code,lastStep,now=Date.now()){
  if(typeof code!=='string'||!/^\d{6}$/.test(code))return null;
  const step=Math.floor(now/30000);
  for(const candidate of [step-1,step,step+1])if(candidate>=0&&candidate>lastStep&&safeEqual(ownerTotpAt(secret,candidate),code))return candidate;
  return null;
}
function hmac(key,scope,value){return crypto.createHmac('sha256',key).update(JSON.stringify([scope,value])).digest('hex');}
export function sealOwnerSecret(key,scope,secret){
  const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',key,iv);
  cipher.setAAD(Buffer.from('ramen-owner-totp:v1:'+scope));
  return Buffer.concat([iv,cipher.update(secret,'utf8'),cipher.final(),cipher.getAuthTag()]).toString('base64url');
}
export function openOwnerSecret(key,scope,encrypted){
  const data=Buffer.from(encrypted,'base64url');
  if(data.length!==60)throw Error('Invalid encrypted owner factor');
  const decipher=crypto.createDecipheriv('aes-256-gcm',key,data.subarray(0,12));
  decipher.setAAD(Buffer.from('ramen-owner-totp:v1:'+scope));decipher.setAuthTag(data.subarray(-16));
  return Buffer.concat([decipher.update(data.subarray(12,-16)),decipher.final()]).toString('utf8');
}
const uri=(username,secret)=>'otpauth://totp/RAMEN:'+encodeURIComponent(username)+'?'+new URLSearchParams({secret,issuer:'RAMEN',algorithm:'SHA1',digits:'6',period:'30'});
const validPassword=p=>typeof p==='string'&&p.length>=12&&p.length<=256;
const recoveryCode=()=>crypto.randomBytes(10).toString('hex').toUpperCase().match(/.{1,5}/g).join('-');
const recoveryDigest=(key,user,code)=>hmac(key,'recovery:'+user,code.replace(/-/g,'').toUpperCase());
const setupProof=config=>hmac(config.key,'setup',config.setupHash);
export async function ownerFactorRequired(query,userId){
  return (await query('select 1 from owner_auth_credentials where user_id=$1',[userId])).rowCount>0;
}
async function ownerState(query,lock=false){
  return (await query("select r.id, exists(select 1 from restaurant_memberships m where m.restaurant_id=r.id and m.role='owner') as has_owner, exists(select 1 from restaurant_memberships m join owner_auth_credentials c on c.user_id=m.user_id where m.restaurant_id=r.id and m.role='owner') as enrolled from restaurants r where r.slug='romano' and (select count(*) from restaurants)=1"+(lock?' for update of r':''))).rows[0];
}
async function consume(client,key,scope,max){
  const digest=hmac(key,'throttle',scope);
  const r=await client.query("insert into owner_auth_limits(key,window_start,hits) values($1,now(),1) on conflict(key) do update set window_start=case when owner_auth_limits.window_start<=now()-interval '10 minutes' then now() else owner_auth_limits.window_start end,hits=case when owner_auth_limits.window_start<=now()-interval '10 minutes' then 1 else least(owner_auth_limits.hits+1,$2+1) end returning hits",[digest,max]);
  return r.rows[0].hits<=max;
}
export function registerOwnerAuth(api,{config,db,transaction,issueSession,hashPassword,verifyPassword,dummyHash}){
  const ok=(data,request)=>({data,error:null,requestId:request.id});
  const options=()=>({bodyLimit:8192,config:{rateLimit:{max:8,timeWindow:'10 minutes'}}});
  const key=()=>{if(!config.key)throw unavailable();return config.key;};
  const setup=()=>{key();if(!config.setupHash)throw unavailable();};
  const throttle=async(scope,max)=>{if(!await transaction(client=>consume(client,key(),scope,max)))throw limited();};
  api.get('/auth/owner/status',async request=>{
    const state=await ownerState(db);
    const ready=Boolean(state&&!state.has_owner&&config.key&&config.setupHash);
    return ok({enabled:Boolean(state&&(state.enrolled||(!state.has_owner&&config.key))),enrolled:Boolean(state?.enrolled),enrollmentReady:ready},request);
  });
  api.post('/auth/owner/enroll',options(),async(request)=>{
    setup();
    await throttle('enroll-ip:'+request.ip,8);
    const {username:rawUsername,identifier,licenseKey,password,passwordConfirm}=request.body||{};
    const username=normalizeOwnerUsername(rawUsername),identity=ownerIdentity(identifier);
    if(!username||!identity||!validPassword(password)||password!==passwordConfirm||typeof licenseKey!=='string'||licenseKey.length<32||licenseKey.length>200)throw invalid();
    if(!safeEqual(sha256(licenseKey),config.setupHash))throw denied();
    const passwordHash=await hashPassword(password);
    const token=randomToken(32),digest=sha256(token),secret=generateOwnerTotpSecret();
    await transaction(async client=>{
      await client.query('lock table restaurants in share row exclusive mode');
      const state=await ownerState(client.query.bind(client),true);
      if(!state||state.has_owner)throw conflict();
      const existing=await client.query('select 1 from users where lower(email)=$1 or phone=$2',[identity.email,identity.phone]);
      if(existing.rowCount)throw conflict();
      await client.query("insert into owner_auth_enrollments(restaurant_id,token_hash,username,email,phone,password_hash,encrypted_totp,setup_proof,expires_at) values($1,$2,$3,$4,$5,$6,$7,$8,now()+interval '10 minutes') on conflict(restaurant_id) do update set token_hash=excluded.token_hash,username=excluded.username,email=excluded.email,phone=excluded.phone,password_hash=excluded.password_hash,encrypted_totp=excluded.encrypted_totp,setup_proof=excluded.setup_proof,expires_at=excluded.expires_at,attempts=0",[state.id,digest,username,identity.email,identity.phone,passwordHash,sealOwnerSecret(key(),'pending:'+digest,secret),setupProof(config)]);
    });
    return ok({token,secret,otpauthUri:uri(username,secret),expiresIn:600},request);
  });
  api.post('/auth/owner/confirm',options(),async(request,reply)=>{
    setup();
    const {token,code}=request.body||{};
    if(typeof token!=='string'||!tokenPattern.test(token)||typeof code!=='string'||!/^\d{6}$/.test(code))throw invalid();
    await throttle('confirm-ip:'+request.ip,8);
    const digest=sha256(token);
    const result=await transaction(async client=>{
      await client.query('lock table restaurants in share row exclusive mode');
      const state=await ownerState(client.query.bind(client),true);
      if(!state||state.has_owner)return null;
      const row=(await client.query('select *,expires_at>now() as valid from owner_auth_enrollments where restaurant_id=$1 and token_hash=$2 for update',[state.id,digest])).rows[0];
      if(!row||!row.valid||row.attempts>=8||!safeEqual(row.setup_proof,setupProof(config)))return null;
      const secret=openOwnerSecret(key(),'pending:'+digest,row.encrypted_totp);
      const step=matchOwnerTotp(secret,code,-1);
      if(step===null){await client.query('update owner_auth_enrollments set attempts=attempts+1 where token_hash=$1',[digest]);return null;}
      const user=(await client.query('insert into users(email,phone,display_name,password_hash) values($1,$2,$3,$4) returning id,email,phone,display_name',[row.email,row.phone,row.username,row.password_hash])).rows[0];
      await client.query("insert into restaurant_memberships(restaurant_id,user_id,role) values($1,$2,'owner')",[state.id,user.id]);
      await client.query('insert into owner_auth_credentials(user_id,username,encrypted_totp,last_used_step) values($1,$2,$3,$4)',[user.id,row.username,sealOwnerSecret(key(),user.id,secret),step]);
      const recoveryCodes=Array.from({length:8},recoveryCode);
      for(const value of recoveryCodes)await client.query('insert into owner_auth_recovery(user_id,code_hash) values($1,$2)',[user.id,recoveryDigest(key(),user.id,value)]);
      await client.query('delete from owner_auth_enrollments where restaurant_id=$1',[state.id]);
      return {session:await issueSession(client,user,request),recoveryCodes};
    }).catch(error=>{if(error?.code==='23505')throw conflict();throw error;});
    if(!result)throw denied();
    result.session.setCookies(reply);
    return ok({authenticated:true,csrfToken:result.session.csrf,recoveryCodes:result.recoveryCodes},request);
  });
  api.post('/auth/owner/login',options(),async(request,reply)=>{
    key();
    const {identifier,password,code}=request.body||{};
    const identity=ownerIdentity(identifier),username=identity?null:normalizeOwnerUsername(identifier);
    if((!identity&&!username)||!validPassword(password)||typeof code!=='string'||!(/^\d{6}$/.test(code)||/^[0-9a-f]{5}(?:-?[0-9a-f]{5}){3}$/i.test(code)))throw denied();
    await throttle('login-ip:'+request.ip,8);
    const result=await transaction(async client=>{
      const user=(await client.query("select u.id,u.active,u.password_hash,c.encrypted_totp,c.last_used_step from owner_auth_credentials c join users u on u.id=c.user_id join restaurant_memberships m on m.user_id=u.id and m.role='owner' join restaurants r on r.id=m.restaurant_id and r.slug='romano' where c.username=$1 or lower(u.email)=$2 or u.phone=$3 for update of c",[username,identity?.email||null,identity?.phone||null])).rows[0];
      if(!await consume(client,key(),user?'login-owner:'+user.id:'login-unknown:'+request.ip,8))return {rate:true};
      const valid=await verifyPassword(user?.password_hash||dummyHash,password);
      if(!user?.active||!user.password_hash||!valid)return null;
      if(/^\d{6}$/.test(code)){
        const step=matchOwnerTotp(openOwnerSecret(key(),user.id,user.encrypted_totp),code,Number(user.last_used_step));
        if(step===null)return null;
        await client.query('update owner_auth_credentials set last_used_step=$2 where user_id=$1',[user.id,step]);
      }else{
        const recovered=await client.query('update owner_auth_recovery set consumed_at=now() where user_id=$1 and code_hash=$2 and consumed_at is null',[user.id,recoveryDigest(key(),user.id,code)]);
        if(recovered.rowCount!==1)return null;
      }
      return {session:await issueSession(client,user,request)};
    });
    if(result?.rate)throw limited();
    if(!result)throw denied();
    result.session.setCookies(reply);
    return ok({authenticated:true,csrfToken:result.session.csrf},request);
  });
}
