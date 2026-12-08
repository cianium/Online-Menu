import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import {randomToken,sha256} from '../lib/security.mjs';

assert.equal(process.env.VPS_QR_TEST_DATABASE,'isolated-ci');
const url=new URL(process.env.DATABASE_URL);
assert.equal(url.pathname,'/vps_qr_qa');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const origin='https://discount.example.test';
Object.assign(process.env,{VERCEL:'1',NODE_ENV:'test',AUTO_TRANSLATE:'false',ROMANO_VPS_PUBLIC_ORIGIN:origin});
delete process.env.ADMIN_TOTP_KEY;
const {default:app}=await import('../server.mjs');
const pool=new pg.Pool({connectionString:url.href});
const row=async(...q)=>(await pool.query(...q)).rows[0];
async function fixture(slug, role='owner'){
  const restaurant=await row("insert into restaurants(slug,name,currency) values($1,$2,'IRR') returning id",[slug,slug]);
  const user=await row("insert into users(email,display_name) values($1,$1) returning id",[slug+'@example.test']);
  const rid=restaurant.id;
  await pool.query('insert into restaurant_memberships(restaurant_id,user_id,role) values($1,$2,$3)',[rid,user.id,role]);
  const category=await row("insert into categories(restaurant_id,slug) values($1,'food') returning id",[rid]);
  await pool.query("insert into products(restaurant_id,category_id,slug,price) values($1,$2,'soup',10000)",[rid,category.id]);
  return {rid,...await authSession(user.id)};
}
async function authSession(id){
  const session=randomToken(32),csrf=randomToken(24);
  await pool.query("insert into sessions(user_id,session_hash,csrf_hash,expires_at) values($1,$2,$3,now()+interval '1 hour')",[id,sha256(session),sha256(csrf)]);
  return {session,csrf};
}
function browser(auth){
  const jar=new Map(auth?[['romano_session',auth.session],['romano_csrf',auth.csrf]]:[]);
  async function send(method,path,payload){
    const headers={origin,cookie:[...jar].map(([key,v])=>key+'='+v).join('; ')};
    if(auth)headers['x-csrf-token']=auth.csrf;
    const r=await app.inject({url:'/api/v1'+path,method,headers,...(payload===undefined?{}:{payload})});
    for(const entry of [].concat(r.headers['set-cookie']||[])){
      const kv=entry.split(';',1)[0],i=kv.indexOf('=');
      jar.set(kv.slice(0,i),kv.slice(i+1));
    }
    const {data,error}=r.json();
    return {status:r.statusCode,data,error};
  }
  return {get:p=>send('GET',p),post:(p,v)=>send('POST',p,v),put:(p,v)=>send('PUT',p,v)};
}
const route='/admin/discounts';
const items=[{productId:'soup',quantity:1,modifiers:[]}];
const draft=(code,more={})=>({code,percent:25,minSubtotalMinor:0,...more});
const quote=(b,discountCode)=>b.post('/orders/quote',{discountCode,language:'en',items});
const submit=(b,q,idempotencyKey)=>b.post('/orders/submit',{discountCode:q.discountCode,expectedQuote:q.quoteId,language:'en',items,idempotencyKey,notes:null});

test('VPS promotions: manager, trusted prices, scheduling, reconciliation and concurrent usage',async()=>{
  try{
    const owner=await fixture('discount-owner'),other=await fixture('discount-other'),viewer=await fixture('discount-viewer','viewer');
    const customer=await row("insert into users(email,display_name,phone) values('discount-customer@example.test','QA customer','+989111234567') returning id");
    const manager=browser(owner),outsider=browser(other),readOnly=browser(viewer),g1=browser(await authSession(customer.id)),g2=browser();
    const prefix='/admin/branches/'+owner.rid;
    const table=(await manager.post(prefix+'/tables',{code:'D01',name:'Discount QA'})).data.table;
    const link=new URL((await manager.get(prefix+'/tables/'+table.id+'/qr')).data.qrUrl);
    const qrToken=link.searchParams.get('qr');
    assert.equal((await manager.put(prefix+'/settings',{qrOrderingEnabled:true})).status,200);
    for(const guest of [g1,g2])assert.equal((await guest.post('/orders/session',{qrToken})).data.discountSupported,true);

    assert.equal((await readOnly.post(route,draft('VIEWER'))).status,403);
    const listed=await manager.get(route);
    assert.deepEqual(listed.data.discounts,[]);
    assert.equal(listed.data.currencyCode,'IRR');
    const created=await manager.post(route,draft(' lunch25 ',{maxUses:1,minSubtotalMinor:100000}));
    assert.equal(created.status,201);
    assert.equal(created.data.discount.code,'LUNCH25');
    assert.equal((await manager.post(route,draft('lunch25'))).error.code,'DISCOUNT_CODE_EXISTS');
    assert.deepEqual((await outsider.get(route)).data.discounts,[]);

    const starts=new Date(Date.now()+300000).toISOString();
    const ends=new Date(Date.now()+600000).toISOString();
    assert.equal((await manager.post(route,draft('INVERTED',{startsAt:ends,endsAt:starts}))).error.code,'DISCOUNT_BAD_DATES');
    assert.equal((await manager.post(route,draft('LATER',{startsAt:starts,endsAt:ends}))).status,201);
    assert.equal((await quote(g1,'LATER')).error.code,'DISCOUNT_UNAVAILABLE');
    const min=(await manager.post(route,draft('MINIMUM',{minSubtotalMinor:100001}))).data.discount;
    assert.equal((await quote(g1,min.code)).error.code,'DISCOUNT_UNAVAILABLE');

    const held=(await Promise.all([quote(g1,'lunch25'),quote(g2,'LUNCH25')])).map(r=>{assert.equal(r.status,200);return r.data;});
    assert.equal(held[0].subtotalMinor,100000);
    assert.equal(held[0].discountMinor,25000);
    assert.equal(held[0].totalMinor,75000);
    assert.equal((await manager.get(route)).data.discounts.find(d=>d.code==='LUNCH25').usedCount,0);
    const outcomes=await Promise.all([submit(g1,held[0],'discount-order-one'),submit(g2,held[1],'discount-order-two')]);
    assert.deepEqual(outcomes.map(r=>r.status).sort(),[201,409]);
    const i=outcomes.findIndex(r=>r.status===201), order=outcomes[i].data;
    assert.equal(order.paymentStatus,'unpaid');
    assert.equal(order.discountCode,'LUNCH25');
    assert.equal(order.totalMinor,75000);
    const retry=await submit([g1,g2][i],held[i],['discount-order-one','discount-order-two'][i]);
    assert.equal(retry.status,200);
    assert.equal(retry.data.id,order.id);
    assert.equal(retry.data.idempotentReplay,true);
    assert.equal((await manager.get(route)).data.discounts.find(d=>d.code==='LUNCH25').usedCount,1);
    const persisted=await row('select customer_user_id,total_minor,discount_code from vps_qr_orders where id=$1',[order.id]);
    assert.equal(persisted.customer_user_id,i===0?customer.id:null);
    assert.equal(persisted.discount_code,'LUNCH25');

    const reprice=(await manager.post(route,draft('REPRICE'))).data.discount;
    const old=(await quote(g1,reprice.code)).data;
    await pool.query("update products set price=11000 where restaurant_id=$1 and slug='soup'",[owner.rid]);
    assert.equal((await submit(g1,old,'discount-price-recheck')).error.code,'PRICE_CHANGED');
    assert.equal((await manager.get(route)).data.discounts.find(d=>d.code===reprice.code).usedCount,0);
    const current=(await quote(g1,reprice.code)).data;
    assert.equal(current.totalMinor,82500);
    assert.equal((await manager.put(route+'/'+reprice.id+'/status',{active:false})).status,200);
    assert.equal((await submit(g1,current,'discount-paused-after-quote')).error.code,'DISCOUNT_UNAVAILABLE');
    assert.equal((await quote(g1,reprice.code)).error.code,'DISCOUNT_UNAVAILABLE');

    // Confirm an ordinary new order persists optional customer linkage without a code.
    const ordinary=await g1.post('/orders/submit',{language:'en',items,idempotencyKey:'discount-ordinary-order',notes:null});
    assert.equal(ordinary.status,201);
    assert.equal(ordinary.data.discountMinor,0);
    assert.equal((await row('select customer_user_id from vps_qr_orders where id=$1',[ordinary.data.id])).customer_user_id,customer.id);
    assert.equal((await manager.get('/admin/orders')).data.orders.find(o=>o.id===order.id).totalMinor,75000);
  }finally{await app.close();await pool.end();}
});
