import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { httpError } from './http.mjs';
import { consumeVpsDiscount, priceVpsDiscount, vpsCurrency, vpsDiscountCode } from './vps-discounts.mjs';
import { hasRole, LANGUAGES, randomToken, safeEqual, sha256 } from './security.mjs';

const COOKIE = 'romano_table_session';
const HOURS = 4;
const TTL = HOURS * 60 * 60;
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const MAX_MINOR = BigInt(Number.MAX_SAFE_INTEGER);
const tableInput = z.strictObject({
  code: z.string().trim().min(1).max(32).regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/),
  name: z.string().trim().min(1).max(80),
});
const yesNo = name => z.strictObject({ [name]: z.boolean() });
const orderInput = z.strictObject({
  idempotencyKey: z.string().min(8).max(100).regex(/^[A-Za-z0-9:_-]+$/),
  language: z.enum(LANGUAGES),
  notes: z.string().trim().max(1000).nullable().optional(),
  discountCode:vpsDiscountCode.optional(),
  expectedQuote:z.string().regex(/^[0-9a-f]{64}$/).optional(),
  items: z.array(z.strictObject({
    productId: z.string().min(1).max(120), quantity: z.number().int().min(1).max(99),
    modifiers: z.array(z.never()).max(0).optional()
  })).min(1).max(50),
});
const allowedTransitions = Object.freeze({
  submitted:['accepted','rejected','cancelled'], accepted:['preparing','cancelled'],
  preparing:['ready','cancelled'], ready:['served','delivered','cancelled'],
  served:['completed'], delivered:['completed'],
});
const first = result => result.rows[0];
function invalid(message, code = 'VALIDATION_ERROR', status = 422) { throw httpError(status,message,code); }
function missing(kind) { invalid(kind+' not found.','NOT_FOUND',404); }
function parse(schema, body) {
  const r=schema.safeParse(body);
  if (!r.success) invalid('Invalid request.');
  return r.data;
}
function amount(price, factor) {
  // PostgreSQL numeric arrives as a decimal string. Avoid floating point rounding.
  const [whole,fraction='']=String(price).split('.');
  if (!/^\d+$/.test(whole) || !/^\d{0,2}$/.test(fraction)) return null;
  const scaled=(BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0')))*factor;
  const minor=scaled/100n;
  return scaled%100n===0n && minor>0n && minor<=MAX_MINOR ? minor : null;
}
function publicOrder(row) {
  return {
    id:row.id, orderNumber:String(row.order_number), status:row.status, version:row.version,
    tableName:row.table_name, currencyCode:row.currency_code, currencyExponent:row.currency_exponent,
    paymentStatus:'unpaid', subtotalMinor:Number(row.subtotal_minor??row.total_minor), discountMinor:Number(row.discount_minor??0), discountCode:row.discount_code??null, totalMinor:Number(row.total_minor), notes:row.notes, items:row.items, submittedAt:row.submitted_at,
  };
}

export function registerVpsQr(api,{adminRoute,db,transaction,ok,cookieBase,audit,publicOrigin,getSession}) {
  let origin;
  try {
    const url=new URL(publicOrigin || '');
    if (url.protocol==='https:' && url.href===url.origin+'/' && !url.username && !url.password) origin=url.origin;
  } catch { /* No valid configuration: fail closed for public ordering and printed QR. */ }
  function requireOrigin(request) {
    if (!origin) invalid('QR ordering is not configured.','QR_ORDERING_NOT_READY',503);
    if (request.headers.origin!==origin) invalid('Origin not allowed.','ORIGIN_NOT_ALLOWED',403);
    if (request.headers['content-type']?.split(';',1)[0].trim().toLowerCase()!=='application/json')
      invalid('JSON required.','INVALID_REQUEST_BODY',415);
  }
  function requireBranch(branch,rid) {
    // The local product uses exactly one operational location per restaurant.
    if (branch!==rid) missing('Branch');
  }
  async function lockRestaurant(client,rid) {
    const r=first(await client.query('select id,slug,published,currency from restaurants where id=$1 for update',[rid]));
    if (!r) missing('Restaurant');
    return r;
  }
  async function settings(client,rid) {
    await client.query('insert into vps_qr_settings(restaurant_id) values($1) on conflict do nothing',[rid]);
    return first(await client.query('select enabled,signing_key from vps_qr_settings where restaurant_id=$1',[rid]));
  }
  async function catalogReady(client,r) {
    const unit=vpsCurrency(r.currency);
    if (!origin || !r.published || !unit) return false;
    const valid=await client.query(`select p.price from products p join categories c on c.id=p.category_id and c.restaurant_id=p.restaurant_id
      where p.restaurant_id=$1 and p.active and c.active and p.price>0`,[r.id]);
    return valid.rows.length>0 && valid.rows.every(row=>amount(row.price,unit.factor)!==null);
  }
  async function findTable(client,rid,id) {
    if (!UUID.test(id)) missing('Table');
    const t=first(await client.query('select id,code,display_name,active,qr_version from vps_qr_tables where restaurant_id=$1 and id=$2',[rid,id]));
    if (!t) missing('Table');
    return t;
  }
  const qrMac=(payload,key)=>createHmac('sha256',key).update('romano-vps-table-v1:'+payload).digest('base64url');

  adminRoute('get','/branches','viewer',async ({request,membership,reply})=>{
    const row=first(await db(`select r.id,r.name,coalesce(s.enabled,false) as qr_ordering_enabled from restaurants r
      left join vps_qr_settings s on s.restaurant_id=r.id where r.id=$1`,[membership.restaurant_id]));
    return reply.send(ok({branches:row?[{...row,active:true,gateway:null,onlinePaymentSupported:false,qrConfigured:Boolean(origin)}]:[],canManageTables:hasRole(membership.role,'manager')},request.id));
  });
  adminRoute('post','/branches','manager',()=>invalid('Additional locations are not supported.','FEATURE_DISABLED',405));
  adminRoute('get','/branches/:branchId/tables','viewer',async ({request,membership,reply})=>{
    const rid=membership.restaurant_id;
    requireBranch(request.params.branchId,rid);
    const {rows}=await db('select id,code,display_name,active,qr_version from vps_qr_tables where restaurant_id=$1 order by created_at,id',[rid]);
    return reply.send(ok({tables:rows},request.id));
  });
  adminRoute('post','/branches/:branchId/tables','manager',async ({request,membership,session,reply})=>{
    const rid=membership.restaurant_id;
    requireBranch(request.params.branchId,rid);
    const {code,name}=parse(tableInput,request.body);
    let table;
    try {
      table=await transaction(async c=>{
        await lockRestaurant(c,rid);
        return first(await c.query(`insert into vps_qr_tables(restaurant_id,code,display_name) values($1,$2,$3)
          returning id,code,display_name,active,qr_version`,[rid,code.toUpperCase(),name]));
      });
    } catch (e) {
      if (e.code==='23505') invalid('Table code already exists.','TABLE_CODE_EXISTS',409);
      throw e;
    }
    await audit(membership,session.user_id,'table.created','restaurant_table',table.id);
    return reply.code(201).send(ok({table},request.id));
  },{bodyLimit:4096});
  adminRoute('put','/branches/:branchId/settings','manager',async ({request,membership,session,reply})=>{
    const rid=membership.restaurant_id;
    requireBranch(request.params.branchId,rid);
    const {qrOrderingEnabled:enabled}=parse(yesNo('qrOrderingEnabled'),request.body);
    await transaction(async c=>{
      const r=await lockRestaurant(c,rid);
      await settings(c,rid);
      if (enabled && (!await catalogReady(c,r) ||
        !first(await c.query('select 1 from vps_qr_tables where restaurant_id=$1 and active limit 1',[rid]))))
        invalid('Configure a public menu with prices and an active table.','QR_ORDERING_NOT_READY');
      await c.query('update vps_qr_settings set enabled=$2 where restaurant_id=$1',[rid,enabled]);
      if (!enabled) await c.query('update vps_qr_sessions set revoked_at=now() where restaurant_id=$1 and revoked_at is null',[rid]);
    });
    await audit(membership,session.user_id,'table.ordering.updated','restaurant',rid,{enabled});
    return reply.send(ok({saved:true,enabled},request.id));
  },{bodyLimit:4096});
  adminRoute('get','/branches/:branchId/tables/:tableId/qr','manager',async ({request,membership,reply})=>{
    const rid=membership.restaurant_id;
    requireBranch(request.params.branchId,rid);
    if (!origin) invalid('QR links require the configured HTTPS public origin.','QR_ORDERING_NOT_READY',503);
    const result=await transaction(async c=>{
      const r=await lockRestaurant(c,rid);
      const table=await findTable(c,rid,request.params.tableId);
      if (!r.published || !table.active) missing('Active table');
      const s=await settings(c,rid);
      const payload=[rid,table.id,table.qr_version].join('.');
      const url=new URL('/',origin);
      url.searchParams.set('restaurant',r.slug);
      url.searchParams.set('qr',payload+'.'+qrMac(payload,s.signing_key));
      return {qrUrl:url.href,qrVersion:table.qr_version};
    });
    return reply.send(ok(result,request.id));
  });
  for (const rotate of [false,true]) adminRoute(rotate?'post':'put',`/branches/:branchId/tables/:tableId/${rotate?'rotate':'status'}`,'manager',
    async ({request,membership,session,reply})=>{
      const rid=membership.restaurant_id;
      requireBranch(request.params.branchId,rid);
      const active=rotate?null:parse(yesNo('active'),request.body).active;
      const table=await transaction(async c=>{
        await lockRestaurant(c,rid);
        const t=await findTable(c,rid,request.params.tableId);
        if (!rotate && !active && t.active) {
          const s=first(await c.query('select enabled from vps_qr_settings where restaurant_id=$1',[rid]));
          if (s?.enabled && !first(await c.query('select 1 from vps_qr_tables where restaurant_id=$1 and id<>$2 and active limit 1',[rid,t.id])))
            invalid('Disable QR ordering before deactivating the last active table.','LAST_ACTIVE_TABLE',409);
        }
        if (rotate && t.qr_version>=2147483647) invalid('QR version limit reached.');
        const updated=first(await c.query(`update vps_qr_tables set active=coalesce($3,active),qr_version=qr_version+$4
          where restaurant_id=$1 and id=$2 returning id,code,display_name,active,qr_version`,[rid,t.id,active,rotate?1:0]));
        if (rotate || active===false) await c.query('update vps_qr_sessions set revoked_at=now() where restaurant_id=$1 and table_id=$2 and revoked_at is null',[rid,t.id]);
        return updated;
      });
      await audit(membership,session.user_id,rotate?'table.qr.rotated':'table.status.updated','restaurant_table',table.id,{active:table.active,qrVersion:table.qr_version});
      return reply.send(ok({table},request.id));
    },{bodyLimit:4096});
  adminRoute('put','/branches/:branchId/gateway','manager',()=>invalid('Online payments are not available in the local backend.','FEATURE_DISABLED',405));

  const openOptions={bodyLimit:4096,config:{vpsQrGuest:true,rateLimit:{max:20,timeWindow:'1 minute'}}};
  api.post('/orders/session',openOptions,async (request,reply)=>{
    requireOrigin(request);
    const raw=request.body?.qrToken;
    const parts=typeof raw==='string' && raw.length<=150 ? raw.split('.') : [];
    const [rid,tid,version,signature]=parts;
    if (parts.length!==4 || !UUID.test(rid) || !UUID.test(tid) || !/^[1-9][0-9]{0,9}$/.test(version) || !TOKEN.test(signature))
      invalid('Invalid table QR.','INVALID_QR_TOKEN',400);
    const token=randomToken(32);
    const result=await transaction(async c=>{
      const s=first(await c.query('select signing_key from vps_qr_settings where restaurant_id=$1',[rid]));
      if (!s || !safeEqual(signature,qrMac([rid,tid,version].join('.'),s.signing_key)))
        invalid('Invalid table QR.','INVALID_QR_TOKEN',400);
      const r=await lockRestaurant(c,rid);
      const t=await findTable(c,rid,tid);
      const state=first(await c.query('select enabled from vps_qr_settings where restaurant_id=$1',[rid]));
      if (!r.published || !t.active || t.qr_version!==Number(version) || !state.enabled)
        invalid('Table not available.','QR_TABLE_NOT_AVAILABLE',409);
      // Expired unreferenced sessions are disposable; orders keep their historical session row.
      await c.query(`delete from vps_qr_sessions where id in (select s.id from vps_qr_sessions s
        where s.restaurant_id=$1 and s.expires_at<now() and not exists
        (select 1 from vps_qr_orders o where o.session_id=s.id) limit 100)`,[rid]);
      const row=first(await c.query(`insert into vps_qr_sessions(restaurant_id,table_id,token_hash,qr_version,expires_at)
        values($1,$2,$3,$4,now()+make_interval(hours=>$5)) returning id,expires_at`,[rid,tid,sha256(token),t.qr_version,HOURS]));
      return {sessionId:row.id,expiresAt:row.expires_at,table:{id:t.id,name:t.display_name,code:t.code},paymentOnlineEnabled:false,discountSupported:true,connectMode:'vps'};
    });
    return reply.setCookie(COOKIE,token,{...cookieBase,path:'/api/v1/orders',maxAge:TTL})
      .header('Referrer-Policy','no-referrer').code(201).send(ok(result,request.id));
  });
  async function sessionContext(client,token) {
    if (!TOKEN.test(token || '')) invalid('Scan the table QR.','TABLE_SESSION_REQUIRED',401);
    const row=first(await client.query(`select s.id,s.restaurant_id,s.table_id,t.display_name,r.currency
      from vps_qr_sessions s join vps_qr_tables t on t.id=s.table_id and t.restaurant_id=s.restaurant_id
      join vps_qr_settings f on f.restaurant_id=s.restaurant_id join restaurants r on r.id=s.restaurant_id
      where s.token_hash=$1 and s.expires_at>now() and s.revoked_at is null
        and s.qr_version=t.qr_version and r.published and t.active and f.enabled`,[sha256(token)]));
    if (!row) invalid('Scan the current table QR.','TABLE_SESSION_REQUIRED',401);
    return row;
  }
  function orderItems(input) {
    const items=input.items.map(({productId,quantity})=>({productId,quantity})).sort((a,b)=>a.productId.localeCompare(b.productId));
    if (new Set(items.map(i=>i.productId)).size!==items.length) invalid('Duplicate order item.','DUPLICATE_ORDER_ITEM');
    return items;
  }
  async function priceOrder(c,s,items,language,discountCode) {
    const unit=vpsCurrency(s.currency);
      if (!unit) invalid('Ordering currency not available.','QR_ORDERING_NOT_READY');
      const {rows}=await c.query(`select p.slug,p.price,coalesce(pt.name,pf.name,p.slug) as name
        from products p join categories c on c.id=p.category_id and c.restaurant_id=p.restaurant_id
        left join product_translations pt on pt.product_id=p.id and pt.language_code=$3
        left join product_translations pf on pf.product_id=p.id and pf.language_code='fa'
        where p.restaurant_id=$1 and p.slug=any($2::text[]) and p.active and c.active for share of p,c`,
        [s.restaurant_id,items.map(i=>i.productId),language]);
      if (rows.length!==items.length) invalid('One or more products are unavailable.','PRODUCT_UNAVAILABLE',409);
      let total=0n;
      const bySlug=new Map(rows.map(row=>[row.slug,row]));
      const priced=items.map(i=>{
        const product=bySlug.get(i.productId);
        const price=amount(product.price,unit.factor);
        if (!price) invalid('A product price is unavailable.','PRODUCT_UNAVAILABLE',409);
        const line=price*BigInt(i.quantity);
        total+=line;
        if (total>MAX_MINOR) invalid('Order total is too large.');
        return {...i,name:product.name,unitPriceMinor:Number(price),lineTotalMinor:Number(line)};
      });

    const subtotal=total;
    const discount=await priceVpsDiscount(c,s.restaurant_id,discountCode,unit.code,subtotal);
    const quoteId=sha256(JSON.stringify([unit.code,unit.exponent,discount.id,subtotal.toString(),discount.minor.toString(),priced]));
    return {unit,priced,subtotal,discount,total:subtotal-discount.minor,quoteId};
  }
  const guestQuote={bodyLimit:32768,config:{vpsQrGuest:true,rateLimit:{max:20,timeWindow:'1 minute'}}};
  api.post('/orders/quote',guestQuote,async(request,reply)=>{
    requireOrigin(request);
    const input=parse(orderInput.omit({idempotencyKey:true,notes:true,expectedQuote:true}).required({discountCode:true}),request.body);
    const items=orderItems(input),token=request.cookies[COOKIE];
    const quote=await transaction(async c=>{
      const initial=await sessionContext(c,token);
      await lockRestaurant(c,initial.restaurant_id);
      const current=await sessionContext(c,token);
      return priceOrder(c,current,items,input.language,input.discountCode);
    });
    return reply.send(ok({currencyCode:quote.unit.code,currencyExponent:quote.unit.exponent,
      subtotalMinor:Number(quote.subtotal),discountMinor:Number(quote.discount.minor),totalMinor:Number(quote.total),
      discountCode:quote.discount.code,quoteId:quote.quoteId},request.id));
  });
  api.post('/orders/submit',guestQuote,async (request,reply)=>{
    requireOrigin(request);
    const input=parse(orderInput,request.body);
    if(Boolean(input.discountCode)!==Boolean(input.expectedQuote))invalid('Refresh and confirm the discounted total.','PRICE_CHANGED',409);
    const items=orderItems(input);
    const notes=input.notes || null;
    // Keep a legacy no-discount submission's fingerprint identical across the additive migration.
    const fingerprint=sha256(JSON.stringify([input.language,notes,items,...(input.discountCode?[input.discountCode,input.expectedQuote]:[])]));
    const token=request.cookies[COOKIE];
    const auth=typeof getSession==='function'?await getSession(request):null;
    const result=await transaction(async c=>{
      const initial=await sessionContext(c,token);
      await lockRestaurant(c,initial.restaurant_id);
      const current=await sessionContext(c,token);
      const existing=first(await c.query('select * from vps_qr_orders where session_id=$1 and idempotency_key=$2',[current.id,input.idempotencyKey]));
      if (existing) {
        if (existing.fingerprint!==fingerprint) invalid('Order key already used.','IDEMPOTENCY_CONFLICT',409);
        return {row:existing,replayed:true};
      }
      const quote=await priceOrder(c,current,items,input.language,input.discountCode);
      if(input.expectedQuote && input.expectedQuote!==quote.quoteId) invalid('Refresh and confirm the discounted total.','PRICE_CHANGED',409);
      const customer=auth?.user_id && auth?.phone ? first(await c.query(
        `select id from users u where u.id=$1 and u.active and u.phone=$2 and not exists
          (select 1 from restaurant_memberships m where m.user_id=u.id) for share of u`,
        [auth.user_id,auth.phone])) : null;
      await consumeVpsDiscount(c,current.restaurant_id,quote.discount.id);
      const row=first(await c.query(`insert into vps_qr_orders
        (restaurant_id,session_id,idempotency_key,fingerprint,table_name,currency_code,currency_exponent,
         total_minor,notes,items,subtotal_minor,discount_minor,discount_code,customer_user_id)
        values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13,$14) returning *`,
        [current.restaurant_id,current.id,input.idempotencyKey,fingerprint,current.display_name,quote.unit.code,quote.unit.exponent,
         quote.total.toString(),notes,JSON.stringify(quote.priced),quote.subtotal.toString(),quote.discount.minor.toString(),quote.discount.code,customer?.id??null]));
      return {row,replayed:false};
    });
    return reply.code(result.replayed?200:201).send(ok({...publicOrder(result.row),idempotentReplay:result.replayed},request.id));
  });
  api.get('/orders/:orderId',async (request,reply)=>{
    const id=request.params.orderId;
    if (!UUID.test(id)) missing('Order');
    const s=await sessionContext({query:db},request.cookies[COOKIE]);
    const row=first(await db('select * from vps_qr_orders where id=$1 and session_id=$2',[id,s.id]));
    if (!row) missing('Order');
    return reply.send(ok(publicOrder(row),request.id));
  });
  adminRoute('get','/orders','viewer',async ({request,membership,reply})=>{
    const {rows}=await db('select * from vps_qr_orders where restaurant_id=$1 order by submitted_at desc,id limit 100',[membership.restaurant_id]);
    return reply.send(ok({orders:rows.map(publicOrder)},request.id));
  });
  adminRoute('post','/orders/:orderId/transition','manager',async ({request,membership,session,reply})=>{
    const id=request.params.orderId;
    if (!UUID.test(id)) missing('Order');
    const {version,status,reason}=parse(z.strictObject({version:z.number().int().min(1).max(2147483646),
      status:z.enum(['accepted','preparing','ready','served','delivered','completed','rejected','cancelled']),
      reason:z.string().trim().max(1000).nullable().optional()}),request.body);
    const row=await transaction(async c=>{
      const current=first(await c.query('select status,version from vps_qr_orders where restaurant_id=$1 and id=$2 for update',[membership.restaurant_id,id]));
      if (!current) missing('Order');
      if (current.version!==version) invalid('Order changed; refresh and retry.','VERSION_CONFLICT',409);
      if (!allowedTransitions[current.status]?.includes(status)) invalid('Invalid order transition.','INVALID_TRANSITION',409);
      return first(await c.query('update vps_qr_orders set status=$3,version=version+1 where restaurant_id=$1 and id=$2 returning *',[membership.restaurant_id,id,status]));
    });
    await audit(membership,session.user_id,'table.order.transition','order',id,{status,version:row.version,...(reason?{reason}:{})});
    return reply.send(ok(publicOrder(row),request.id));
  },{bodyLimit:4096});
}
