// Real HTTP/inject + PostgreSQL test. Only disposable CI; SMS is mocked.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import pg from 'pg';
import {randomToken,sha256} from '../lib/security.mjs';
import {ownerTotpAt} from '../lib/owner-auth.mjs';
assert.equal(process.env.OWNER_AUTH_TEST_DATABASE,'isolated-ci');
assert.equal(new URL(process.env.DATABASE_URL).pathname,'/owner_auth_qa');
const license=randomToken(32),password='qa-Strong-Owner-password-2026',email='owner@example.test',phone='+989123456789';
Object.assign(process.env,{VERCEL:'1',NODE_ENV:'test',AUTO_TRANSLATE:'false',RAMEN_OWNER_AUTH_KEY:crypto.randomBytes(32).toString('hex'),RAMEN_OWNER_SETUP_KEY_HASH:sha256(license),PHONE_AUTH_ENABLED:'true',PHONE_AUTH_SECRET:randomToken(32),PHONE_AUTH_SMS_TOKEN:randomToken(32),PHONE_AUTH_SMS_URL:'https://sms-adapter.example.test/send',PHONE_AUTH_LEGACY_PASSWORD:'true'});
let sms;
const originalFetch=globalThis.fetch;
globalThis.fetch=async(url,options)=>{assert.equal(url,process.env.PHONE_AUTH_SMS_URL);sms=JSON.parse(options.body);return {ok:true};};
const {default:app}=await import('../server.mjs');
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});
function browser(ip='198.51.100.10'){
 const jar=new Map();let csrf;
 async function call(method,path,body,withCsrf=true){
  const headers={cookie:[...jar].map(([k,v])=>k+'='+v).join('; ')};
  if(withCsrf&&csrf)headers['x-csrf-token']=csrf;
  const r=await app.inject({method,url:'/api/v1'+path,remoteAddress:ip,headers,...(body===undefined?{}:{payload:body})});
  for(const value of [].concat(r.headers['set-cookie']||[])){const pair=value.split(';')[0],i=pair.indexOf('=');jar.set(pair.slice(0,i),pair.slice(i+1));}
  const payload=r.json();if(payload.data?.csrfToken)csrf=payload.data.csrfToken;
  return {status:r.statusCode,data:payload.data,error:payload.error};
 }
 return {get:p=>call('GET',p),post:(p,b,withCsrf=true)=>call('POST',p,b,withCsrf),init:()=>call('GET','/auth/csrf')};
}
const path=n=>'/auth/owner/'+n;
test('Owner registration is single-use, MFA is mandatory, recovery codes cannot be reused',async()=>{
 try{
  await pool.query("insert into restaurants(slug,name) values('romano','QA RAMEN')");
  const owner=browser();const details={username:'qa.owner',identifier:email,licenseKey:license,password,passwordConfirm:password};
  assert.deepEqual((await owner.get(path('status'))).data,{enabled:true,enrolled:false,enrollmentReady:true});
  assert.equal((await owner.post(path('enroll'),details)).status,403);
  await owner.init();
  assert.equal((await owner.post(path('enroll'),{...details,licenseKey:randomToken(32)})).status,401);
  const started=await owner.post(path('enroll'),details);assert.equal(started.status,200);assert.match(started.data.secret,/^[A-Z2-7]{32}$/);
  assert.equal((await pool.query('select count(*)::int as n from users')).rows[0].n,0);
  const step=Math.floor(Date.now()/30000),code=ownerTotpAt(started.data.secret,step);
  const bad=['000000','111111','222222','333333'].find(x=>![-1,0,1].some(offset=>ownerTotpAt(started.data.secret,step+offset)===x));
  assert.equal((await owner.post(path('confirm'),{token:started.data.token,code:bad})).status,401);
  const confirmed=await owner.post(path('confirm'),{token:started.data.token,code});assert.equal(confirmed.status,200);assert.equal(confirmed.data.recoveryCodes.length,8);
  assert.equal((await owner.get('/auth/me')).data.membership.role,'owner');
  assert.equal((await owner.get('/admin/data')).status,200);
  assert.deepEqual((await owner.get(path('status'))).data,{enabled:true,enrolled:true,enrollmentReady:false});
  assert.equal((await owner.post(path('enroll'),details)).status,409);
  assert.equal((await owner.post(path('confirm'),{token:started.data.token,code})).status,401);
  const row=(await pool.query('select u.id,c.encrypted_totp from users u join owner_auth_credentials c on c.user_id=u.id')).rows[0];assert.notEqual(row.encrypted_totp,started.data.secret);
  await pool.query('update users set phone=$1 where id=$2',[phone,row.id]);
  const guest=browser('198.51.100.11');await guest.init();
  assert.equal((await guest.post('/auth/login',{email,password})).status,401);
  const challenge=await guest.post('/auth/phone/start',{phone});assert.equal(challenge.status,200);assert.equal(sms.phone,phone);
  assert.equal((await guest.post('/auth/phone/verify',{challenge:challenge.data.challenge,code:sms.code})).status,401);
  assert.equal((await guest.get('/auth/me')).data,null);
  assert.equal((await guest.post(path('login'),{identifier:'qa.owner',password,code})).status,401);
  const recovery=confirmed.data.recoveryCodes[0];
  assert.equal((await guest.post(path('login'),{identifier:email,password:'wrong-password-2026',code:recovery})).status,401);
  assert.equal((await guest.post(path('login'),{identifier:phone,password,code:recovery})).status,200);
  assert.equal((await guest.get('/auth/me')).data.membership.role,'owner');
  assert.equal((await guest.post('/auth/logout',{})).status,200);
  await guest.init();
  assert.equal((await guest.post(path('login'),{identifier:'qa.owner',password,code:recovery})).status,401);
  const next=ownerTotpAt(started.data.secret,Math.floor(Date.now()/30000)+1);
  assert.equal((await guest.post(path('login'),{identifier:'qa.owner',password,code:next})).status,200);
 }finally{globalThis.fetch=originalFetch;await app.close();await pool.end();}
});
