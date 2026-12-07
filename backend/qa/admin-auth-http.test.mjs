// Separate process and disposable PostgreSQL CI; never use against a production database.
import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import argon2 from 'argon2';
import {randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {randomToken,sha256} from '../lib/security.mjs';
import {totpCode} from '../lib/admin-totp.mjs';
assert.equal(process.env.PHONE_AUTH_TEST_DATABASE,'isolated-ci');
assert.equal(new URL(process.env.DATABASE_URL).pathname,'/phone_auth_qa');
Object.assign(process.env,{VERCEL:'1',NODE_ENV:'test',AUTO_TRANSLATE:'false',ADMIN_TOTP_KEY:randomBytes(32).toString('hex'),PHONE_AUTH_ENABLED:'true',PHONE_AUTH_SECRET:randomToken(32),PHONE_AUTH_SMS_TOKEN:randomToken(32),PHONE_AUTH_SMS_URL:'https://sms-adapter.example.test/send',PHONE_AUTH_LEGACY_PASSWORD:'true'});
const delivered=new Map(),fetchOriginal=globalThis.fetch;
globalThis.fetch=async(url,options)=>{assert.equal(url,process.env.PHONE_AUTH_SMS_URL);const data=JSON.parse(options.body);delivered.set(data.phone,data.code);return {ok:true};};
const {default:app}=await import('../server.mjs');
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});
const slug='admin-totp-qa';
const restaurant=(await pool.query('insert into restaurants(slug,name) values($1,$2) returning id',[slug,'TOTP QA'])).rows[0].id;
const password='QA-only-password-123';
const username='qa_owner';
const phone='+989123451001';
const clock=()=>Math.floor(Date.now()/30000);
function browser(initialCookie=''){
 const jar=new Map();if(initialCookie)jar.set('romano_session',initialCookie);let csrf;
 async function call(method,path,body,withCsrf=true){
  const headers={cookie:[...jar].map(([k,v])=>k+'='+v).join('; ')};
  if(withCsrf&&csrf)headers['x-csrf-token']=csrf;
  const r=await app.inject({method,url:'/api/v1'+path,headers,...(body===undefined?{}:{payload:body})});
  for(const value of [].concat(r.headers['set-cookie']||[])){const [pair]=value.split(';');const i=pair.indexOf('=');jar.set(pair.slice(0,i),pair.slice(i+1));}
  const payload=r.json();if(payload.data?.csrfToken)csrf=payload.data.csrfToken;
  return {status:r.statusCode,data:payload.data,error:payload.error,headers:r.headers};
 }
 return {get:p=>call('GET',p),post:(p,b)=>call('POST',p,b),init:()=>call('GET','/auth/csrf')};
}
const route=name=>'/auth/admin/'+name;
async function license(contact,existing=null){
 const token=randomToken(32);
 await pool.query("insert into admin_enrollment_licenses(digest,restaurant_id,contact,role,existing_user_id,expires_at) values($1,$2,$3,'owner',$4,now()+interval '1 hour')",[sha256(token),restaurant,contact,existing]);
 return token;
}
test('Licensed admin enrollment, TOTP login, old-session rejection and customer separation',async()=>{
 try{
  const owner=browser();
  assert.equal((await owner.get(route('status'))).data.enabled,true);
  const key=await license(phone);
  const payload={username,contact:phone,license:key,password,passwordConfirm:password};
  assert.equal((await owner.post(route('enroll'),payload)).status,403);
  await owner.init();
  assert.equal((await owner.post(route('enroll'),{...payload,passwordConfirm:'mismatch'})).status,400);
  assert.equal((await owner.post(route('enroll'),{...payload,contact:'+989123451002'})).status,401);
  const pending=await owner.post(route('enroll'),payload);assert.equal(pending.status,200);
  assert.match(pending.data.secret,/^[A-Z2-7]{32}$/);
  assert.equal((await pool.query('select 1 from users where admin_username=$1',[username])).rowCount,0);
  assert.equal((await owner.get('/auth/me')).data,null);
  const step=clock(),code=totpCode(pending.data.secret,step),bad=code==='000000'?'000001':'000000';
  assert.equal((await owner.post(route('confirm'),{enrollment:pending.data.enrollment,code:bad})).status,401);
  const confirmed=await owner.post(route('confirm'),{enrollment:pending.data.enrollment,code});
  assert.equal(confirmed.status,200);assert.equal(confirmed.data.role,'admin');
  assert.equal((await owner.get('/auth/me')).data.membership.role,'owner');
  assert.equal((await owner.get('/admin/data')).status,200);
  assert.equal((await owner.post(route('confirm'),{enrollment:pending.data.enrollment,code})).status,401);
  assert.equal((await owner.post(route('enroll'),payload)).status,401);
  const row=(await pool.query('select id,password_hash,admin_totp_ciphertext from users where admin_username=$1',[username])).rows[0];
  assert.notEqual(row.admin_totp_ciphertext,pending.data.secret);
  assert.ok(await argon2.verify(row.password_hash,password));
  const login=browser();await login.init();
  assert.equal((await login.post(route('login'),{username,password:'wrong',code})).status,401);
  assert.equal((await login.post(route('login'),{username,password,code})).status,401);
  assert.equal((await login.post(route('login'),{username,password,code:totpCode(pending.data.secret,Math.max(step+1,clock()))})).status,200);
  assert.equal((await login.get('/admin/data')).status,200);
  assert.equal((await login.post('/auth/login',{email:'owner@example.test',password})).status,410);
  assert.equal((await login.post('/auth/phone/enroll-admin',{phone,name:'Old admin',accessKey:randomToken(32)})).status,410);
  assert.equal((await login.post('/auth/phone/start',{phone})).status,400);
  // An old password/OTP session for a manager cannot bypass TOTP.
  const legacySession=randomToken(32);
  await pool.query("insert into sessions(user_id,session_hash,csrf_hash,expires_at) values($1,$2,$3,now()+interval '1 hour')",[row.id,sha256(legacySession),sha256(randomToken(32))]);
  const legacy=browser(legacySession);
  assert.equal((await legacy.get('/auth/me')).data,null);
  assert.equal((await legacy.get('/admin/data')).status,401);
  // Customer phone-first flow is unaffected; no admin permissions.
  const customer=browser(),customerPhone='+989123451003';await customer.init();
  assert.deepEqual((await customer.post('/auth/phone/lookup',{phone:customerPhone})).data,{needsName:true});
  const started=await customer.post('/auth/phone/start',{phone:customerPhone,name:'Customer Name'});assert.equal(started.status,200);
  const verified=await customer.post('/auth/phone/verify',{challenge:started.data.challenge,code:delivered.get(customerPhone)});
  assert.equal(verified.status,200);assert.equal(verified.data.role,'customer');
  assert.equal((await customer.get('/admin/data')).status,403);
  assert.deepEqual((await customer.post('/auth/phone/lookup',{phone:customerPhone})).data,{needsName:false});
  // Migrate an existing administrator without replacing its identity or membership.
  const existingEmail='existing-totp@example.test';
  const existing=(await pool.query('insert into users(email,display_name,password_hash) values($1,$2,$3) returning id',[existingEmail,'Existing Owner',await argon2.hash(password)])).rows[0].id;
  await pool.query("insert into restaurant_memberships(restaurant_id,user_id,role) values($1,$2,'owner')",[restaurant,existing]);
  const old=browser();await old.init();
  const oldKey=await license(existingEmail,existing);
  const issuePath=fileURLToPath(new URL('../lib/issue-admin-license.mjs',import.meta.url));
  const checkPath=fileURLToPath(new URL('../lib/check-admin-license.mjs',import.meta.url));
  const run=(file,args=[],input='')=>spawnSync(process.execPath,[file,...args],{env:{...process.env,DOTENV_CONFIG_QUIET:'true'},input,encoding:'utf8',timeout:15000});
  const file=token=>'Role: owner\nAccount: '+existing+'\nContact: '+existingEmail+'\nLicense: '+token+'\nValid for 24 hours\n';
  const check=token=>{const output=run(checkPath,[],file(token));assert.equal(output.status,0,output.stderr);assert.ok(!output.stdout.includes(token));return JSON.parse(output.stdout.trim());};
  assert.equal(check(oldKey).status,'VALID');
  const replaced=run(issuePath,[slug,existingEmail,'owner',existing,'--replace']);
  assert.equal(replaced.status,0,replaced.stderr);
  const replacement=replaced.stdout.trim();assert.match(replacement,/^[A-Za-z0-9_-]{43}$/);
  assert.equal(check(oldKey).status,'EXPIRED');
  assert.equal(check(replacement).status,'VALID');
  const enrollment=await old.post(route('enroll'),{username:'existing_owner',contact:existingEmail,license:replacement,password,passwordConfirm:password});
  assert.equal(enrollment.status,200);
  const migrated=await old.post(route('confirm'),{enrollment:enrollment.data.enrollment,code:totpCode(enrollment.data.secret,clock())});
  assert.equal(migrated.status,200);assert.equal(migrated.data.user.id,existing);
  assert.equal((await old.get('/auth/me')).data.user.displayName,'Existing Owner');
  assert.equal(check(replacement).status,'USED');
  assert.notEqual(run(issuePath,[slug,existingEmail,'owner',existing,'--replace']).status,0);
 }finally{globalThis.fetch=fetchOriginal;await app.close();await pool.end();}
});
