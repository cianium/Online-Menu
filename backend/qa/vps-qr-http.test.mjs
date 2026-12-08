import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import {randomToken,sha256} from '../lib/security.mjs';

assert.equal(process.env.VPS_QR_TEST_DATABASE,'isolated-ci');
const url=new URL(process.env.DATABASE_URL);
assert.equal(url.pathname,'/vps_qr_qa');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const origin='https://ramen.example.test';
Object.assign(process.env,{VERCEL:'1',NODE_ENV:'test',AUTO_TRANSLATE:'false',ROMANO_VPS_PUBLIC_ORIGIN:origin});
delete process.env.ADMIN_TOTP_KEY;
const {default:app}=await import('../server.mjs');
const pool=new pg.Pool({connectionString:url.href});
const createTenant=async (slug,role)=>{
  const {rows:[r]}=await pool.query("insert into restaurants(slug,name,currency) values($1,$2,'IRR') returning *",[slug,slug]);
  const {rows:[u]}=await pool.query('insert into users(email,display_name) values($1,$2) returning id',[slug+'@example.test',slug]);
  await pool.query('insert into restaurant_memberships(restaurant_id,user_id,role) values($1,$2,$3)',[r.id,u.id,role]);
  const {rows:[cat]}=await pool.query("insert into categories(restaurant_id,slug) values($1,'food') returning id",[r.id]);
  const {rows:[item]}=await pool.query("insert into products(restaurant_id,category_id,slug,price) values($1,$2,'rice',12000) returning id",[r.id,cat.id]);
  await pool.query("insert into product_translations(product_id,language_code,name) values($1,'fa','برنج'),($1,'en','Rice')",[item.id]);
  const session=randomToken(32),csrf=randomToken(24);
  await pool.query("insert into sessions(user_id,session_hash,csrf_hash,expires_at) values($1,$2,$3,now()+interval '1 hour')",[u.id,sha256(session),sha256(csrf)]);
  return {r,session,csrf};
};
function browser(staff) {
  const cookie=new Map(staff?[['romano_session',staff.session],['romano_csrf',staff.csrf]]:[]);
  async function request(method,path,payload){
    const headers={origin,cookie:[...cookie].map(([key,v])=>key+'='+v).join('; ')};
    if(staff)headers['x-csrf-token']=staff.csrf;
    const r=await app.inject({url:'/api/v1'+path,method,headers,...(payload===undefined?{}:{payload})});
    for(const entry of [].concat(r.headers['set-cookie']||[])){
      const kv=entry.split(';',1)[0],i=kv.indexOf('=');
      cookie.set(kv.slice(0,i),kv.slice(i+1));
    }
    const {data,error}=r.json();
    return {status:r.statusCode,data,error,headers:r.headers};
  }
  return {g:p=>request('GET',p),p:(p,v)=>request('POST',p,v),u:(p,v)=>request('PUT',p,v)};
}
test('Fastify: normal QR admin and guest order lifecycle, without live services',async()=>{
  try{
    const owner=await createTenant('qr-owner','owner'), unrelated=await createTenant('qr-other','owner');
    const admin=browser(owner),other=browser(unrelated),guest=browser(),elsewhere=browser();
    const prefix='/admin/branches/'+owner.r.id,tables=prefix+'/tables';
    const branches=await admin.g('/admin/branches');
    assert.equal(branches.data.branches.length,1);
    assert.equal(branches.data.branches[0].id,owner.r.id);
    assert.equal(branches.data.canManageTables,true);
    assert.deepEqual((await admin.g(tables)).data.tables,[]);
    const premature=await admin.u(prefix+'/settings',{qrOrderingEnabled:true});
    assert.equal(premature.error.code,'QR_ORDERING_NOT_READY');
    const created=await admin.p(tables,{code:' a_1 ',name:' میز اول '});
    assert.equal(created.status,201);
    const table=created.data.table, route=tables+'/'+table.id;
    assert.equal(table.code,'A_1');
    assert.equal((await admin.p(tables,{code:'A_1',name:'Another'})).error.code,'TABLE_CODE_EXISTS');
    const qr=await admin.g(route+'/qr');
    assert.equal(qr.status,200);
    const link=new URL(qr.data.qrUrl), qrToken=link.searchParams.get('qr');
    assert.equal(link.origin,origin);
    assert.equal(link.searchParams.get('restaurant'),owner.r.slug);
    assert.equal((await admin.g(route+'/qr')).data.qrUrl,link.href);
    assert.equal((await other.g(tables)).status,404);
    assert.equal((await guest.p('/orders/session',{qrToken})).error.code,'QR_TABLE_NOT_AVAILABLE');
    assert.equal((await admin.u(prefix+'/settings',{qrOrderingEnabled:true})).status,200);
    assert.equal((await admin.u(route+'/status',{active:false})).error.code,'LAST_ACTIVE_TABLE');
    const opened=await guest.p('/orders/session',{qrToken});
    assert.equal(opened.status,201);
    assert.equal(opened.data.table.id,table.id);
    assert.equal(opened.data.paymentOnlineEnabled,false);
    assert.match(opened.headers['set-cookie'],/HttpOnly/);
    const payload={idempotencyKey:'qa-order-rice-001',language:'en',notes:'No garnish',items:[{productId:'rice',quantity:2,modifiers:[]}]};
    const placed=await guest.p('/orders/submit',payload);
    assert.equal(placed.status,201);
    assert.equal(placed.data.totalMinor,240000);
    assert.equal(placed.data.currencyCode,'IRR');
    assert.equal(placed.data.items[0].name,'Rice');
    const retained=await guest.p('/orders/submit',payload);
    assert.equal(retained.status,200);
    assert.equal(retained.data.id,placed.data.id);
    assert.equal(retained.data.idempotentReplay,true);
    const orderId=placed.data.id;
    assert.equal((await guest.g('/orders/'+orderId)).data.status,'submitted');
    assert.equal((await elsewhere.p('/orders/session',{qrToken})).status,201);
    assert.equal((await elsewhere.g('/orders/'+orderId)).status,404);
    assert.deepEqual((await other.g('/admin/orders')).data.orders,[]);
    assert.equal((await admin.g('/admin/orders')).data.orders[0].id,orderId);
    let version=1;
    for(const status of ['accepted','preparing','ready','served','completed']){
      const transition=await admin.p('/admin/orders/'+orderId+'/transition',{version,status,reason:null});
      assert.equal(transition.status,200);
      assert.equal(transition.data.version,++version);
      assert.equal((await guest.g('/orders/'+orderId)).data.status,status);
    }
    const rotated=await admin.p(route+'/rotate',{});
    assert.equal(rotated.status,200);
    assert.equal(rotated.data.table.qr_version,table.qr_version+1);
    assert.equal((await guest.p('/orders/session',{qrToken})).error.code,'QR_TABLE_NOT_AVAILABLE');
    assert.equal((await elsewhere.g('/orders/'+orderId)).status,401);
    const newLink=new URL((await admin.g(route+'/qr')).data.qrUrl);
    assert.notEqual(newLink.searchParams.get('qr'),qrToken);
    assert.equal((await guest.p('/orders/session',{qrToken:newLink.searchParams.get('qr')})).status,201);
    assert.equal((await admin.u(prefix+'/settings',{qrOrderingEnabled:false})).status,200);
    assert.equal((await admin.u(route+'/status',{active:false})).status,200);
    assert.equal((await admin.g(route+'/qr')).status,404);
    await pool.query("delete from products where restaurant_id=$1 and slug='rice'",[owner.r.id]);
    const history=(await admin.g('/admin/orders')).data.orders[0];
    assert.equal(history.status,'completed');
    assert.equal(history.items[0].name,'Rice');
    assert.equal(history.totalMinor,240000);
  }finally{await app.close();await pool.end();}
});
