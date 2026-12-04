import {createCipheriv,createDecipheriv,randomBytes,randomInt} from 'node:crypto';
import {httpError} from './http.mjs';
const endpoint='https://rest.payamak-panel.com/api/SendSMS/';
const rejected=()=>httpError(502,'SMS provider did not accept the request.','SMS_PROVIDER_REJECTED');
const invalid=()=>httpError(400,'Invalid SMS settings.','SMS_SETTINGS_INVALID');
const conflict=()=>httpError(409,'SMS settings have changed. Reload and try again.','SMS_SETTINGS_CONFLICT');
export function smsKey(env){
 const raw=env.PHONE_AUTH_SMS_CONFIG_KEY||'';
 if(!raw)return null;
 if(!/^[a-fA-F0-9]{64}$/.test(raw)||String(env.PHONE_AUTH_SECRET||'').length<32)throw Error('Managed SMS requires a 32-byte hex encryption key and separate OTP secret.');
 return Buffer.from(raw,'hex');
}
export function sealPassword(key,id,password){
 const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,nonce);
 cipher.setAAD(Buffer.from('ramen:sms:v1:'+id));
 return [nonce,Buffer.concat([cipher.update(password,'utf8'),cipher.final()]),cipher.getAuthTag()].map(b=>b.toString('base64url')).join('.');
}
export function openPassword(key,id,sealed){
 const parts=String(sealed).split('.');
 if(parts.length!==3)throw Error('SMS_SECRET_INVALID');
 const [nonce,encrypted,tag]=parts.map(p=>Buffer.from(p,'base64url'));
 if(nonce.length!==12||tag.length!==16)throw Error('SMS_SECRET_INVALID');
 const decipher=createDecipheriv('aes-256-gcm',key,nonce);
 decipher.setAAD(Buffer.from('ramen:sms:v1:'+id));decipher.setAuthTag(tag);
 return Buffer.concat([decipher.update(encrypted),decipher.final()]).toString('utf8');
}
export function parseSettings(body){
 const {username,password='',bodyId,version}=body||{};
 if(typeof username!=='string'||!username.trim()||username.length>128||/[\p{Cc}\p{Cf}]/u.test(username)||typeof password!=='string'||password.length>256||/[\p{Cc}\p{Cf}]/u.test(password)||!Number.isSafeInteger(bodyId)||bodyId<1||bodyId>2147483647||!Number.isSafeInteger(version)||version<0)throw invalid();
 return {username:username.trim(),password,bodyId,version};
}
async function providerRequest(method,fields,fetcher){
 try{
  const response=await fetcher(endpoint+method,{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000),headers:{Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(fields)});
  if(!response.ok)throw rejected();
  const data=await response.json();
  if(!data||String(data.RetStatus)!=='1')throw rejected();
  return String(data.Value??'');
 }catch{throw rejected();}
}
export async function checkCredit(config,fetcher=fetch){
 const value=await providerRequest('GetCredit',{UserName:config.username,PassWord:config.password},fetcher);
 if(!/^\d+(?:\.\d+)?$/.test(value)||!Number.isFinite(Number(value)))throw rejected();
 return value;
}
export async function sendMeliOtp(config,phone,code,fetcher=fetch){
 if(!/^\+989\d{9}$/.test(phone)||!/^\d{6}$/.test(code))throw rejected();
 const value=await providerRequest('BaseServiceNumber',{username:config.username,password:config.password,to:'0'+phone.slice(3),text:code,bodyId:String(config.bodyId)},fetcher);
 if(!/^\d{4,24}$/.test(value)||BigInt(value)<1000n)throw rejected();
}
const dto=(row,available)=>({available,configured:Boolean(row),enabled:row?.enabled===true,username:row?.username||'',bodyId:row?.body_id||null,version:row?.version||0,checked:!!row?.checked_at,templateChecked:!!row?.template_checked_at});
export function managedSms({env,db,transaction,legacy,adminRoute,audit,ok,fetcher=fetch}){
 const key=smsKey(env),supported=Boolean(key)&&!legacy.enabled;
 const iranianMobile=/^\+989\d{9}$/;
 async function single(query){const r=await query('select id from restaurants limit 2');return r.rows.length===1?r.rows[0].id:null;}
 async function rowFor(query,id,lock=false){return (await query('select * from restaurant_sms_settings where restaurant_id=$1'+(lock?' for update':''),[id])).rows[0]||null;}
 const credentials=row=>({username:row.username,password:openPassword(key,row.restaurant_id,row.password_ciphertext),bodyId:row.body_id});
 const available=async membership=>supported&&(await single(db))===membership.restaurant_id;
 const requireAvailable=async membership=>{if(!await available(membership))throw httpError(503,'Managed SMS is unavailable on this installation.','SMS_SETTINGS_UNAVAILABLE');};
 const opts={bodyLimit:4096,config:{rateLimit:{max:12,timeWindow:'1 minute'}}};
 adminRoute('get','/sms-settings','owner',async({request,reply,membership})=>{
  const ready=await available(membership);
  return reply.send(ok(dto(ready?await rowFor(db,membership.restaurant_id):null,ready),request.id));
 });
 adminRoute('put','/sms-settings','owner',async({request,reply,membership,session})=>{
  await requireAvailable(membership);const input=parseSettings(request.body),id=membership.restaurant_id;
  const row=await transaction(async client=>{
   const q=client.query.bind(client);
   await q('select pg_advisory_xact_lock(hashtextextended($1,0))',['sms:'+id]);
   if(await single(q)!==id)throw conflict();
   const old=await rowFor(q,id,true);
   if(input.version!==(old?.version||0))throw conflict();
   if(!input.password&&(!old||old.username!==input.username))throw invalid();
   const sealed=input.password?sealPassword(key,id,input.password):old.password_ciphertext;
   const next=(await q("insert into restaurant_sms_settings(restaurant_id,username,password_ciphertext,body_id) values($1,$2,$3,$4) on conflict(restaurant_id) do update set username=excluded.username,password_ciphertext=excluded.password_ciphertext,body_id=excluded.body_id,enabled=false,checked_at=null,template_checked_at=null,version=restaurant_sms_settings.version+1,updated_at=now() returning *",[id,input.username,sealed,input.bodyId])).rows[0];
   await q('update phone_auth_challenges set consumed_at=now() where consumed_at is null');return next;
  });
  await audit(membership,session.user_id,'sms.settings.saved','restaurant',id);
  return reply.send(ok(dto(row,true),request.id));
 },opts);
 adminRoute('post','/sms-settings/check','owner',async({request,reply,membership,session})=>{
  await requireAvailable(membership);const id=membership.restaurant_id,row=await rowFor(db,id);
  if(!row||row.version!==request.body?.version)throw conflict();
  await checkCredit(credentials(row),fetcher);
  const result=(await db('update restaurant_sms_settings set checked_at=now(),version=version+1 where restaurant_id=$1 and version=$2 returning *',[id,row.version])).rows[0];
  if(!result)throw conflict();
  await audit(membership,session.user_id,'sms.credentials.checked','restaurant',id);
  return reply.send(ok(dto(result,true),request.id));
 },{bodyLimit:1024,config:{rateLimit:{max:4,timeWindow:'1 minute'}}});
 adminRoute('post','/sms-settings/test-template','owner',async({request,reply,membership,session})=>{
  await requireAvailable(membership);
  const id=membership.restaurant_id,row=await rowFor(db,id);
  if(!row||row.version!==request.body?.version||!row.checked_at)throw conflict();
  const phone=iranianMobile.test(session.phone||'')?session.phone:env.PHONE_AUTH_SMS_TEST_PHONE;
  if(!iranianMobile.test(phone||''))throw httpError(422,'Set an Iranian owner mobile or a server-configured SMS test mobile.','SMS_TEST_PHONE_REQUIRED');
  // The verification route never sees this sample code. Test sends cannot set a destination.
  const sample=String(randomInt(0,1000000)).padStart(6,'0');
  await sendMeliOtp(credentials(row),phone,sample,fetcher);
  const result=(await db('update restaurant_sms_settings set template_checked_at=now(),version=version+1 where restaurant_id=$1 and version=$2 returning *',[id,row.version])).rows[0];
  if(!result)throw conflict();
  await audit(membership,session.user_id,'sms.template.checked','restaurant',id);
  return reply.send(ok(dto(result,true),request.id));
 },{bodyLimit:1024,config:{rateLimit:{max:2,timeWindow:'10 minutes'}}});
 adminRoute('put','/sms-settings/status','owner',async({request,reply,membership,session})=>{
  await requireAvailable(membership);const {enabled,version}=request.body||{},id=membership.restaurant_id;
  if(typeof enabled!=='boolean'||!Number.isSafeInteger(version))throw invalid();
  const row=await transaction(async client=>{
   const q=client.query.bind(client);
   await q('select pg_advisory_xact_lock(hashtextextended($1,0))',['sms:'+id]);
   if(await single(q)!==id)throw conflict();
   const old=await rowFor(q,id,true);
   if(!old||old.version!==version)throw conflict();
   if(enabled&&(!old.checked_at||!old.template_checked_at))throw httpError(409,'Check the credentials and template before enabling SMS.','SMS_CHECK_REQUIRED');
   if(enabled)credentials(old);
   const updated=(await q('update restaurant_sms_settings set enabled=$2,version=version+1,updated_at=now() where restaurant_id=$1 returning *',[id,enabled])).rows[0];
   await q('update phone_auth_challenges set consumed_at=now() where consumed_at is null');return updated;
  });
  await audit(membership,session.user_id,enabled?'sms.enabled':'sms.disabled','restaurant',id);
  return reply.send(ok(dto(row,true),request.id));
 },opts);
 return async()=>{
  if(legacy.enabled)return legacy;
  if(!supported)return {enabled:false};
  try{
   const id=await single(db),row=id?await rowFor(db,id):null;
   if(!row?.enabled||!row.checked_at)return {enabled:false};
   return {enabled:true,provider:'melipayamak',secret:env.PHONE_AUTH_SECRET,version:row.version,...credentials(row),allowLegacyPassword:true};
  }catch{return {enabled:false};}
 };
}
