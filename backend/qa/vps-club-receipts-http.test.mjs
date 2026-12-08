import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import {randomToken,sha256} from '../lib/security.mjs';

assert.equal(process.env.VPS_CLUB_TEST_DATABASE,'isolated-ci');
const url=new URL(process.env.DATABASE_URL);
assert.equal(url.hostname,'127.0.0.1');
assert.equal(url.pathname,'/vps_club_qa');
const origin='https://ramen.example.test';
Object.assign(process.env,{VERCEL:'1',NODE_ENV:'test',AUTO_TRANSLATE:'false',ROMANO_VPS_PUBLIC_ORIGIN:origin});
delete process.env.ADMIN_TOTP_KEY;
const {default:app}=await import('../server.mjs');
const pool=new pg.Pool({connectionString:url.href});
const row=async(sql,params=[]) => (await pool.query(sql,params)).rows[0];
async function client(restaurant,role,phone){
  const u=await row('insert into users(email,display_name,phone) values($1,$2,$3) returning id',
    [phone?null:randomToken(6)+'@example.test',phone?'مشتری آزمایشی':'مدیر آزمایشی',phone??null]);
  if(role)await row('insert into restaurant_memberships(restaurant_id,user_id,role) values($1,$2,$3)',[restaurant.id,u.id,role]);
  const session=randomToken(32),csrf=randomToken(24);
  await row("insert into sessions(user_id,session_hash,csrf_hash,expires_at) values($1,$2,$3,now()+interval '1 hour')",[u.id,sha256(session),sha256(csrf)]);
  return {uid:u.id,session,csrf};
}
async function browser(user){
  const cookie=new Map(user?[['romano_session',user.session],['romano_csrf',user.csrf]]:[]);
  async function req(method,path,payload){
    const headers={origin,cookie:[...cookie].map(([key,v])=>key+'='+v).join('; ')};
    if(user)headers['x-csrf-token']=user.csrf;
    const r=await app.inject({url:'/api/v1'+path,method,headers,...(payload===undefined?{}:{payload})});
    for(const entry of [].concat(r.headers['set-cookie']||[])){
      const kv=entry.split(';',1)[0],i=kv.indexOf('=');cookie.set(kv.slice(0,i),kv.slice(i+1));
    }
    const {data,error}=r.json();return {status:r.statusCode,data,error};
  }
  return {g:p=>req('GET',p),p:(p,v)=>req('POST',p,v),u:(p,v)=>req('PUT',p,v)};
}
test('real club and manual receipt ledger: membership, private CRM, paid-only revenue, idempotency and refunds',async()=>{
  try{
    const restaurant=await row("insert into restaurants(slug,name) values('club-qa','Restaurant QA') returning id,slug");
    const other=await row("insert into restaurants(slug,name) values('club-other','Other QA') returning id,slug");
    const owner=await browser(await client(restaurant,'owner'));
    const otherOwner=await browser(await client(other,'owner'));
    const viewer=await browser(await client(restaurant,'viewer'));
    const clubUser=await client(null,null,'+989120000099'),customer=await browser(clubUser),anonymous=await browser();
    const prefix='/admin/branches/'+restaurant.id;
    const club='/public/'+restaurant.slug+'/club';
    assert.equal((await anonymous.g(club)).status,401);
    assert.deepEqual((await customer.g(club)).data,{membership:null});
    const joined=await customer.p(club,{});
    assert.equal(joined.data.membership.points,0);
    assert.deepEqual((await customer.p(club,{})).data,joined.data);
    assert.equal((await viewer.g('/admin/club/members')).status,403);
    assert.deepEqual((await otherOwner.g('/admin/club/members')).data.rows,[]);
    const member=(await owner.g('/admin/club/members?q='+encodeURIComponent(clubUser.uid))).data;
    assert.deepEqual(member.rows,[]);
    assert.equal((await owner.g('/admin/club/members?q='+encodeURIComponent('آزمایشی'))).data.rows[0].id,clubUser.uid);
    assert.equal((await owner.u('/admin/club/members/'+clubUser.uid+'/note',{note:'یادداشت خصوصی رستوران',version:1})).data.saved,true);
    assert.equal((await owner.u('/admin/club/members/'+clubUser.uid+'/note',{note:'نسخه قدیمی',version:1})).error.code,'CLUB_NOTE_CHANGED');
    assert.equal((await customer.g(club)).data.membership.note,undefined);
    assert.equal((await otherOwner.u('/admin/club/members/'+clubUser.uid+'/note',{note:'other',version:1})).status,404);
    const category=await row("insert into categories(restaurant_id,slug) values($1,'food') returning id",[restaurant.id]);
    const product=await row("insert into products(restaurant_id,category_id,slug,price) values($1,$2,'rice',12000) returning id",[restaurant.id,category.id]);
    await row("insert into product_translations(product_id,language_code,name) values($1,'fa','برنج')",[product.id]);
    const table=(await owner.p(prefix+'/tables',{code:'QA',name:'میز آزمون'})).data.table;
    const token=new URL((await owner.g(prefix+'/tables/'+table.id+'/qr')).data.qrUrl).searchParams.get('qr');
    assert.equal((await owner.u(prefix+'/settings',{qrOrderingEnabled:true})).status,200);
    assert.equal((await customer.p('/orders/session',{qrToken:token})).status,201);
    const order=(await customer.p('/orders/submit',{idempotencyKey:'qa-club-order-001',language:'fa',items:[{productId:'rice',quantity:1,modifiers:[]}]})).data;
    assert.equal(order.totalMinor,120000);
    assert.equal((await row('select customer_user_id from vps_qr_orders where id=$1',[order.id])).customer_user_id,clubUser.uid);
    const finance='/admin/finance/revenue?days=30',receipt='/admin/orders/'+order.id+'/receipt';
    const payment={confirmed:true,operation:'received',method:'cash',reference:'fixture'};
    assert.deepEqual((await owner.g(finance)).data.rows,[]);
    assert.equal((await owner.p(receipt,payment)).status,409);
    let version=1;
    for(const status of ['accepted','preparing','ready','served','completed']){
      const res=await owner.p('/admin/orders/'+order.id+'/transition',{version,status,reason:null});
      assert.equal(res.status,200);version++;
    }
    assert.deepEqual((await owner.g(finance)).data.rows,[]);
    assert.equal((await customer.g(club)).data.membership.points,0);
    assert.equal((await otherOwner.p(receipt,payment)).status,404);
    const records=await Promise.all([owner.p(receipt,payment),owner.p(receipt,payment)]);
    assert.deepEqual(records.map(x=>x.status).sort(),[200,201]);
    assert.equal((await owner.p(receipt,{...payment,method:'terminal'})).status,409);
    const report=(await owner.g(finance)).data;
    assert.equal(report.rows.length,1);
    assert.equal(report.rows[0].netMinor,120000);
    assert.equal(report.rows[0].receivedCount,1);
    assert.equal((await customer.g(club)).data.membership.points,1);
    const refund={confirmed:true,operation:'refunded',reference:'refunded-in-fixture'};
    assert.equal((await owner.p(receipt,refund)).status,201);
    assert.equal((await owner.p(receipt,refund)).status,200);
    const refunded=(await owner.g(finance)).data.rows[0];
    assert.equal(refunded.netMinor,0);
    assert.equal(refunded.refundedCount,1);
    assert.equal((await customer.g(club)).data.membership.points,0);
    assert.deepEqual((await owner.g('/admin/order-receipts')).data.receipts.map(x=>x.operation),['received','refunded']);
  }finally{await app.close();await pool.end();}
});
