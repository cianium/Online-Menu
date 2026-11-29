import test from 'node:test';
import assert from 'node:assert/strict';
import {smsKey,sealPassword,openPassword,parseSettings,checkCredit,sendMeliOtp,managedSms} from '../lib/sms-settings.mjs';
const key=Buffer.from('ab'.repeat(32),'hex'),cfg={username:'qa-user',password:'qa-token',bodyId:12345};
test('SMS credentials encrypted with randomized nonce and restaurant binding',()=>{
 assert.equal(smsKey({}),null);assert.throws(()=>smsKey({PHONE_AUTH_SMS_CONFIG_KEY:'a'}));
 const a=sealPassword(key,'r1',cfg.password),b=sealPassword(key,'r1',cfg.password);
 assert.notEqual(a,b);assert.ok(!a.includes(cfg.password));assert.equal(openPassword(key,'r1',a),cfg.password);
 assert.throws(()=>openPassword(key,'r2',a));assert.throws(()=>openPassword(Buffer.alloc(32),'r1',a));
 assert.deepEqual(parseSettings({...cfg,version:0}),{...cfg,version:0});
 for(const bodyId of [0,-1,'12345',1.5,2147483648])assert.throws(()=>parseSettings({...cfg,bodyId,version:0}));
});
test('Meli Payamak pattern request is fixed HTTPS, form encoded and rejects provider error codes',async()=>{
 let sent;await sendMeliOtp(cfg,'+989123456789','123456',async(url,options)=>{sent={url,options};return {ok:true,json:async()=>({RetStatus:1,Value:'123456789'})};});
 assert.equal(sent.url,'https://rest.payamak-panel.com/api/SendSMS/BaseServiceNumber');assert.equal(sent.options.redirect,'error');
 assert.deepEqual(Object.fromEntries(sent.options.body),{username:'qa-user',password:'qa-token',to:'09123456789',text:'123456',bodyId:'12345'});
 for(const value of ['0','1','-10','ERROR'])await assert.rejects(sendMeliOtp(cfg,'+989123456789','123456',async()=>({ok:true,json:async()=>({RetStatus:1,Value:value})})));
 await assert.rejects(sendMeliOtp(cfg,'+12025550101','123456',()=>{throw Error('must not send');}));
 assert.equal(await checkCredit(cfg,async(url,options)=>{assert.match(url,/GetCredit$/);assert.equal(options.body.get('PassWord'),'qa-token');return {ok:true,json:async()=>({RetStatus:1,Value:'1000.5'})};}),'1000.5');
 await assert.rejects(checkCredit(cfg,async()=>({ok:true,json:async()=>({RetStatus:0,Value:'10000'})})));
});
test('Managed SMS off without keys and every settings operation requires owner',async()=>{
 const routes=[];const db=()=>{throw Error('must not query database');};
 const resolve=managedSms({env:{},db,transaction:db,legacy:{enabled:false},adminRoute:(method,path,role)=>routes.push({method,path,role}),audit:db,ok:db});
 assert.deepEqual(await resolve(),{enabled:false});assert.equal(routes.length,4);assert.ok(routes.every(r=>r.role==='owner'));
});

test('Managed SMS preserves owner-only recovery when provider is disabled or database fails',async()=>{
 const env={PHONE_AUTH_SMS_CONFIG_KEY:'ab'.repeat(32),PHONE_AUTH_SECRET:'z'.repeat(48)},db=async()=>{throw Error('db unavailable');};
 const args={env,db,transaction:db,legacy:{enabled:false},adminRoute:()=>{},audit:db,ok:db};
 assert.deepEqual(await managedSms(args)(),{enabled:false,passwordOwnerOnly:true});
 assert.throws(()=>managedSms({...args,legacy:{enabled:true}}));
});
