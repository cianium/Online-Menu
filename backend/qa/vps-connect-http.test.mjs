import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import {randomToken,sha256} from '../lib/security.mjs';

assert.equal(process.env.VPS_CONNECT_TEST_DATABASE,'isolated-ci');
const url=new URL(process.env.DATABASE_URL);
assert.equal(url.pathname,'/vps_connect_qa');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const origin='https://ramen.example.test';
Object.assign(process.env,{VERCEL:'1',NODE_ENV:'test',AUTO_TRANSLATE:'false',ROMANO_VPS_PUBLIC_ORIGIN:origin});
delete process.env.ADMIN_TOTP_KEY;
const {default:app}=await import('../server.mjs');
const pool=new pg.Pool({connectionString:url.href});
const mkUser=async (name,rid,role)=>{
  const {rows:[u]}=await pool.query('insert into users(email,display_name) values($1,$2) returning id',[name+'@example.test',name]);
  if(role)await pool.query('insert into restaurant_memberships(restaurant_id,user_id,role) values($1,$2,$3)',[rid,u.id,role]);
  const session=randomToken(32),csrf=randomToken(24);
  await pool.query("insert into sessions(user_id,session_hash,csrf_hash,expires_at) values($1,$2,$3,now()+interval '1 hour')",[u.id,sha256(session),sha256(csrf)]);
  return {session,csrf,id:u.id};
};
function browser(staff,otherHeaders={}){
  const cookie=new Map(staff?[['romano_session',staff.session],['romano_csrf',staff.csrf]]:[]);
  let selector;
  async function call(method,path,body,headers={}){
    const req={origin,cookie:[...cookie].map(([key,v])=>key+'='+v).join('; '),...otherHeaders};
    if(selector)req['x-romano-vps-visit']=selector;
    if(staff)req['x-csrf-token']=staff.csrf;
    const r=await app.inject({url:'/api/v1'+path,method,headers:{...req,...headers},...(body===undefined?{}:{payload:body})});
    for(const entry of [].concat(r.headers['set-cookie']||[])){
      const kv=entry.split(';',1)[0],i=kv.indexOf('=');
      cookie.set(kv.slice(0,i),kv.slice(i+1));
    }
    const {data,error}=r.json();
    return {status:r.statusCode,data,error,headers:r.headers};
  }
  return {get:(path,h)=>call('GET',path,undefined,h),post:(path,b,h)=>call('POST',path,b,h),put:(path,b)=>call('PUT',path,b),
    scan:async qrToken=>{
      const opened=await call('POST','/orders/session',{qrToken});
      assert.equal(opened.status,201,JSON.stringify(opened.error));selector=opened.data.sessionId;
      return opened;
    }};
}
const conn='/orders/connect', inbox='/admin/connect';
const send=(text='درود، لطفاً راهنمایی کنید.')=>({clientId:randomUUID(),text,language:'fa'});

test('Local table chat end-to-end: signed visit, staff inbox and state, privacy and limits',async()=>{
  try{
    const {rows:[r,other]}=await pool.query("insert into restaurants(slug,name,currency) values ('connect-one','Connect QA','IRR'),('connect-other','Other tenant','IRR') returning id");
    const {rows:[cat]}=await pool.query("insert into categories(restaurant_id,slug) values($1,'food') returning id",[r.id]);
    await pool.query("insert into products(restaurant_id,category_id,slug,price) values($1,$2,'rice',12000)",[r.id,cat.id]);
    const host=await mkUser('connect-manager',r.id,'manager');
    const admin=browser(host),outside=browser(await mkUser('connect-outside',other.id,'owner'));
    const viewer=browser(await mkUser('connect-viewer',r.id,'viewer'));
    const customer=browser(await mkUser('connect-customer'));
    const one=browser(),two=browser(),guest=browser();
    const prefix='/admin/branches/'+r.id;
    const table=(await admin.post(prefix+'/tables',{code:'a2',name:'میز دوم'})).data.table;
    const tablePath=prefix+'/tables/'+table.id;
    assert.equal((await admin.put(prefix+'/settings',{qrOrderingEnabled:true})).status,200);
    const printed=await admin.get(tablePath+'/qr');
    const token=new URL(printed.data.qrUrl).searchParams.get('qr');
    const opened=await one.scan(token), openedTwo=await two.scan(token);
    assert.notEqual(opened.data.sessionId,openedTwo.data.sessionId);
    assert.match(opened.headers['set-cookie'],/HttpOnly/i);
    assert.equal((await guest.get(conn,{'x-romano-vps-visit':opened.data.sessionId})).status,401);
    assert.equal((await customer.get(conn,{'x-romano-vps-visit':opened.data.sessionId})).status,401);
    assert.equal((await two.get(conn,{'x-romano-vps-visit':opened.data.sessionId})).status,401);
    assert.deepEqual((await one.get(conn)).data,{conversation:null,messages:[]});
    assert.match((await one.get(conn)).headers['cache-control'],/no-store/);
    assert.equal((await one.post(conn,send(),{origin:'https://other.example.test'})).status,403);
    assert.equal((await one.post(conn,{...send(),conversationId:randomUUID()})).error.code,'CONNECT_INVALID_MESSAGE');
    assert.equal((await one.post(conn,send('bad\u0000text'))).error.code,'CONNECT_INVALID_MESSAGE');
    const text='  درخواست آب — <b>متن ساده</b>  ',first=send(text);
    const concurrent=await Promise.all([one.post(conn,first),one.post(conn,first)]);
    assert.deepEqual(concurrent.map(x=>x.status),[200,200]);
    const conversation=concurrent[0].data.conversation,id=conversation.id;
    assert.equal(concurrent[1].data.messages.length,1);
    assert.equal(conversation.tableId,'A2');
    assert.equal(concurrent[0].data.messages[0].text,text.trim());
    assert.equal(concurrent[0].data.messages[0].own,true);
    assert.equal((await one.post(conn,{...first,text:'not the same'})).error.code,'CONNECT_IDEMPOTENCY_CONFLICT');
    assert.deepEqual((await two.get(conn)).data,{conversation:null,messages:[]});
    assert.equal((await viewer.get(inbox)).status,403);
    assert.equal((await customer.get(inbox)).status,403);
    assert.equal((await outside.get(inbox+'/'+id)).status,404);
    assert.deepEqual((await outside.get(inbox)).data,[]);
    const rows=(await admin.get(inbox)).data;
    assert.equal(rows[0].id,id);
    assert.equal(rows[0].lastMessage.own,false);
    assert.equal((await admin.get(inbox+'/'+id)).data.messages.length,1);
    const reply={type:'send',expectedVersion:conversation.version,...send('حتماً، در خدمتیم.')};
    assert.equal((await admin.post(inbox+'/'+id,reply,{'x-csrf-token':''})).error.code,'CSRF_INVALID');
    const answered=await admin.post(inbox+'/'+id,reply);
    assert.equal(answered.status,200);
    assert.equal((await admin.post(inbox+'/'+id,reply)).data.messages.length,2);
    assert.equal(answered.data.messages[1].own,true);
    assert.ok(answered.data.conversation.firstResponseMs>=0);
    const fresh=await one.get(conn);
    assert.equal(fresh.data.messages[1].text,reply.text);
    assert.equal(fresh.data.messages[1].own,false);
    assert.equal(fresh.data.conversation.assigneeId,null);
    assert.ok(!JSON.stringify(fresh.data).includes(host.id));
    assert.equal((await admin.post(inbox+'/'+id,{type:'resolve',expectedVersion:conversation.version})).error.code,'CONNECT_STALE');
    const assign=await admin.post(inbox+'/'+id,{type:'assign',assigneeId:'self',expectedVersion:fresh.data.conversation.version});
    assert.equal(assign.data.conversation.assigneeId,'assigned');
    const resolved=await admin.post(inbox+'/'+id,{type:'resolve',expectedVersion:assign.data.conversation.version});
    assert.equal(resolved.data.conversation.status,'resolved');
    assert.equal((await one.post(conn,send())).error.code,'CONNECT_INACTIVE');
    const reopened=await admin.post(inbox+'/'+id,{type:'reopen',expectedVersion:resolved.data.conversation.version});
    assert.equal(reopened.data.conversation.status,'in_progress');
    for(let i=0;i<9;i++)assert.equal((await one.post(conn,send('message '+i))).status,200);
    assert.equal((await one.post(conn,send())).error.code,'CONNECT_RATE_LIMIT');
    // Rotating the QR revokes the active conversations without losing staff history.
    assert.equal((await admin.post(tablePath+'/rotate',{})).status,200);
    assert.equal((await one.get(conn)).status,401);
    assert.equal((await two.get(conn)).status,401);
    const archived=await admin.get(inbox+'/'+id);
    assert.equal(archived.data.conversation.status,'closed');
    assert.equal((await admin.post(inbox+'/'+id,{...reply,clientId:randomUUID(),expectedVersion:archived.data.conversation.version})).error.code,'CONNECT_INACTIVE');
    const secondQr=new URL((await admin.get(tablePath+'/qr')).data.qrUrl).searchParams.get('qr');
    await one.scan(secondQr);
    assert.equal((await one.get(conn)).data.conversation,null);
    const second=(await one.post(conn,send())).data.conversation;
    assert.notEqual(second.id,id);
    // Delete a revoked QR visit the same way an expired-session sweep would;
    // conversation audit remains bounded and isn't leaked to a rescan.
    await pool.query('delete from vps_qr_sessions where id=$1',[opened.data.sessionId]);
    assert.equal((await admin.get(inbox+'/'+id)).data.conversation.status,'closed');
    assert.equal((await one.get(conn)).data.conversation.id,second.id);
    // Seed a completed, inactive history, then verify the actual last write closes it.
    await pool.query(`insert into vps_connect_messages(conversation_id,sequence,client_id,sender_kind,language,body,created_at)
      select $1,n,gen_random_uuid(),'guest','fa','Archived fixture',now()-interval '2 minutes' from generate_series(2,199) n`,[second.id]);
    await pool.query(`update vps_connect_conversations set message_count=199,guest_message_count=199,version=200 where id=$1`,[second.id]);
    const last=send('Final message');
    const end=await one.post(conn,last);
    assert.equal(end.status,200);
    assert.equal(end.data.conversation.status,'closed');
    assert.equal(end.data.messages.length,200);
    assert.equal((await one.post(conn,last)).status,200);
    assert.equal((await one.post(conn,send('extra'))).error.code,'CONNECT_MESSAGE_LIMIT');
  }finally{await app.close();await pool.end();}
});
