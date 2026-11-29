// Isolated PostgreSQL CI only. No real provider request or SMS is allowed.
import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import argon2 from 'argon2';
import {randomBytes} from 'node:crypto';
import {randomToken,sha256} from '../lib/security.mjs';

assert.equal(process.env.PHONE_AUTH_TEST_DATABASE,'isolated-ci');
assert.equal(new URL(process.env.DATABASE_URL).pathname,'/phone_auth_qa');
process.env.VERCEL='1';
process.env.NODE_ENV='test';
process.env.AUTO_TRANSLATE='false';
process.env.PHONE_AUTH_ENABLED='false';
process.env.PHONE_AUTH_SECRET=randomToken(32);
process.env.PHONE_AUTH_SMS_CONFIG_KEY=randomBytes(32).toString('hex');
const username='qa-webservice-user',password=randomToken(24),bodyId=74123;
const passwordLogin=randomToken(24),messages=[],calls=[];
const originalFetch=globalThis.fetch;
globalThis.fetch=async(url,options)=>{
 assert.equal(options.redirect,'error');
 const endpoint='https://rest.payamak-panel.com/api/SendSMS/';
 assert.ok([endpoint+'GetCredit',endpoint+'BaseServiceNumber'].includes(url),'Unexpected outbound request');
 const fields=Object.fromEntries(options.body);
 calls.push(url);
 if(url.endsWith('/GetCredit')){
  assert.deepEqual(fields,{UserName:username,PassWord:password});
  return {ok:true,json:async()=>({RetStatus:1,Value:'250000.5'})};
 }
 assert.equal(fields.username,username);assert.equal(fields.password,password);
 assert.equal(fields.bodyId,String(bodyId));assert.match(fields.text,/^\d{6}$/);
 messages.push(fields);
 return {ok:true,json:async()=>({RetStatus:1,Value:'123456789'})};
};
const {default:app}=await import('../server.mjs');
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});
function browser(){
 const jar=new Map();let csrf;
 async function call(method,path,body,withCsrf=true){
  const headers={cookie:[...jar].map(([k,v])=>k+'='+v).join('; ')};
  if(withCsrf&&csrf)headers['x-csrf-token']=csrf;
  const r=await app.inject({method,url:'/api/v1'+path,headers,...(body===undefined?{}:{payload:body})});
  for(const value of [].concat(r.headers['set-cookie']||[])){const pair=value.split(';')[0],i=pair.indexOf('=');jar.set(pair.slice(0,i),pair.slice(i+1));}
  const payload=r.json();if(payload.data?.csrfToken)csrf=payload.data.csrfToken;
  return {status:r.statusCode,data:payload.data,error:payload.error,headers:r.headers};
 }
 return {call,get:path=>call('GET',path),post:(path,body)=>call('POST',path,body),put:(path,body)=>call('PUT',path,body),async init(){await call('GET','/auth/csrf');}};
}
test('Owner-managed SMS: real SQL and HTTP auth, disabled default, encrypted settings, stale version, credit and OTP',async()=>{
 try{
  const restaurants=(await pool.query('select id,slug from restaurants')).rows;
  assert.ok(restaurants.length<=1&&restaurants.every(r=>r.slug==='phone-auth-qa'));
  const rid=restaurants[0]?.id||(await pool.query("insert into restaurants(slug,name) values('phone-auth-qa','QA Restaurant') returning id")).rows[0].id;
  const hash=await argon2.hash(passwordLogin,{type:argon2.argon2id});
  const ownerEmail='sms-owner@example.test',staffEmail='sms-manager@example.test';
  for(const [email,role] of [[ownerEmail,'owner'],[staffEmail,'manager']]){
   const id=(await pool.query('insert into users(email,display_name,password_hash) values($1,$2,$3) returning id',[email,role,hash])).rows[0].id;
   await pool.query('insert into restaurant_memberships(restaurant_id,user_id,role) values($1,$2,$3)',[rid,id,role]);
  }
  const route='/admin/sms-settings',owner=browser(),guest=browser(),staff=browser();
  assert.equal((await guest.get('/auth/phone/status')).data.enabled,false);
  assert.equal((await guest.get(route)).status,401);
  await guest.init();await owner.init();await staff.init();
  assert.equal((await staff.post('/auth/login',{email:staffEmail,password:passwordLogin})).status,410);
  assert.equal((await owner.post('/auth/login',{email:ownerEmail,password:passwordLogin})).status,200);
  const initial=await owner.get(route);assert.equal(initial.status,200);
  assert.equal(initial.data.configured,false);assert.equal(initial.data.enabled,false);
  assert.equal(initial.data.available,true);assert.equal(initial.data.version,0);
  const input={username,password,bodyId,version:0};
  assert.equal((await owner.call('PUT',route,input,false)).status,403);
  const saved=await owner.put(route,input);assert.equal(saved.status,200);
  assert.equal(saved.data.enabled,false);assert.equal(saved.data.checked,false);
  assert.equal(saved.data.bodyId,bodyId);assert.ok(!JSON.stringify(saved.data).includes(password));
  const record=(await pool.query('select * from restaurant_sms_settings where restaurant_id=$1',[rid])).rows[0];
  assert.notEqual(record.password_ciphertext,password);assert.ok(!record.password_ciphertext.includes(password));
  assert.equal(calls.length,0);
  assert.equal((await owner.put(route,input)).status,409);
  assert.equal((await owner.put(route+'/status',{enabled:true,version:saved.data.version})).status,409);
  assert.equal((await guest.post('/auth/phone/start',{phone:'+989123450071',name:'QA customer'})).status,503);
  const checked=await owner.post(route+'/check',{version:saved.data.version});
  assert.equal(checked.status,200);assert.equal(checked.data.credit,'250000.5');
  assert.equal((await owner.get(route)).data.credit,'250000.5');assert.equal(calls.length,1);
  assert.ok(!JSON.stringify(checked.data).includes(password));
  const on=await owner.put(route+'/status',{enabled:true,version:checked.data.version});
  assert.equal(on.status,200);assert.equal(on.data.enabled,true);
  assert.equal((await guest.get('/auth/phone/status')).data.enabled,true);
  const phone='+989123450071',started=await guest.post('/auth/phone/start',{phone,name:'QA customer'});
  assert.equal(started.status,200);assert.equal(messages.length,1);assert.equal(messages[0].to,'09123450071');
  const verified=await guest.post('/auth/phone/verify',{challenge:started.data.challenge,code:messages[0].text});
  assert.equal(verified.status,200);assert.equal(verified.data.role,'customer');
  assert.equal((await guest.get(route)).status,403);
  const another=browser();await another.init();
  const pending=await another.post('/auth/phone/start',{phone:'+989123450072',name:'QA pending'});
  assert.equal(pending.status,200);assert.equal(messages.length,2);
  const off=await owner.put(route+'/status',{enabled:false,version:on.data.version});
  assert.equal(off.status,200);assert.equal(off.data.enabled,false);
  assert.equal((await another.post('/auth/phone/verify',{challenge:pending.data.challenge,code:messages[1].text})).status,503);
  assert.equal((await staff.post('/auth/login',{email:staffEmail,password:passwordLogin})).status,410);
  const digest=sha256(pending.data.challenge);
  assert.ok((await pool.query('select consumed_at from phone_auth_challenges where digest=$1',[digest])).rows[0].consumed_at);
  assert.equal(calls.length,3);
 }finally{
  globalThis.fetch=originalFetch;
  await app.close();await pool.end();
 }
});
