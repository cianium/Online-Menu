import { z } from 'zod';
import { httpError } from './http.mjs';

const currencyCodes=new Set(Intl.supportedValuesOf('currency'));
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const vpsDiscountCode=z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{1,23}$/);
const date=z.iso.datetime({offset:true}).nullable().optional();
const input=z.strictObject({
  code:vpsDiscountCode,percent:z.number().int().min(1).max(99),
  startsAt:date,endsAt:date,maxUses:z.number().int().min(1).max(1000000).nullable().optional(),
  minSubtotalMinor:z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
});
export function vpsCurrency(value) {
  const code=String(value || '').trim().toUpperCase();
  if (code==='IRT' || code==='IRR') return {code:'IRR',exponent:0,factor:10n};
  if (!currencyCodes.has(code)) return null;
  const exponent=new Intl.NumberFormat('en',{style:'currency',currency:code}).resolvedOptions().maximumFractionDigits;
  if (exponent>3) return null;
  return {code,exponent,factor:10n**BigInt(exponent)};
}
const first=r=>r.rows[0];
function reject(message,code='VALIDATION_ERROR',status=422){throw httpError(status,message,code);}
function details(row){return {
  id:row.id,code:row.code,percent:row.percent,currencyCode:row.currency_code,minSubtotalMinor:Number(row.min_subtotal_minor),
  maxUses:row.max_uses,usedCount:row.used_count,startsAt:row.starts_at,endsAt:row.ends_at,active:row.active,
};}
async function lockRestaurant(client,rid){
  const row=first(await client.query('select currency from restaurants where id=$1 for update',[rid]));
  if(!row)reject('Restaurant not found.','NOT_FOUND',404);
  return row;
}
export function registerVpsDiscounts({adminRoute,db,transaction,ok,audit}) {
  adminRoute('get','/discounts','manager',async({request,reply,membership})=>{
    const rid=membership.restaurant_id;
    const r=first(await db('select currency from restaurants where id=$1',[rid]));
    const unit=vpsCurrency(r?.currency);
    const {rows}=await db('select * from vps_order_discounts where restaurant_id=$1 order by created_at desc,id limit 201',[rid]);
    return reply.send(ok({currencyCode:unit?.code ?? null,currencyExponent:unit?.exponent ?? null,
      discounts:rows.slice(0,200).map(details),hasMore:rows.length>200},request.id));
  });
  adminRoute('post','/discounts','manager',async({request,reply,membership,session})=>{
    const rid=membership.restaurant_id;
    const parsed=input.safeParse(request.body);
    if(!parsed.success)reject('Invalid discount.');
    const {code,percent,startsAt=null,endsAt=null,maxUses=null,minSubtotalMinor}=parsed.data;
    let row;
    try{
      row=await transaction(async c=>{
        const unit=vpsCurrency((await lockRestaurant(c,rid)).currency);
        if(!unit)reject('Configure the restaurant currency first.','DISCOUNT_BAD_CURRENCY');
        if(!first(await c.query(`select ($2::timestamptz is null or $2::timestamptz>greatest(coalesce($1::timestamptz,now()),now())) as valid`,[startsAt,endsAt])).valid)
          reject('End date must be after the start date and in the future.','DISCOUNT_BAD_DATES');
        return first(await c.query(`insert into vps_order_discounts
          (restaurant_id,code,percent,currency_code,min_subtotal_minor,max_uses,starts_at,ends_at)
          values($1,$2,$3,$4,$5,$6,coalesce($7::timestamptz,now()),$8) returning *`,
          [rid,code,percent,unit.code,minSubtotalMinor,maxUses,startsAt,endsAt]));
      });
    }catch(error){
      if(error.code==='23505')reject('Discount code already exists.','DISCOUNT_CODE_EXISTS',409);
      throw error;
    }
    await audit(membership,session.user_id,'discount.created','discount',row.id,{code:row.code});
    return reply.code(201).send(ok({discount:details(row)},request.id));
  },{bodyLimit:4096});
  adminRoute('put','/discounts/:discountId/status','manager',async({request,reply,membership,session})=>{
    const rid=membership.restaurant_id;
    const id=request.params.discountId;
    if(!uuid.test(id))reject('Discount not found.','NOT_FOUND',404);
    const parsed=z.strictObject({active:z.boolean()}).safeParse(request.body);
    if(!parsed.success)reject('Invalid status.');
    const {active}=parsed.data;
    const row=await transaction(async c=>{
      await lockRestaurant(c,rid);
      const next=first(await c.query('update vps_order_discounts set active=$3 where restaurant_id=$1 and id=$2 returning *',[rid,id,active]));
      if(!next)reject('Discount not found.','NOT_FOUND',404);
      return next;
    });
    await audit(membership,session.user_id,'discount.status.updated','discount',row.id,{active});
    return reply.send(ok({discount:details(row)},request.id));
  },{bodyLimit:4096});
}

// Call under the tenant's transaction lock. Validation and consumption occur in
// the same transaction as the new order. A quote never increments usage.
export async function priceVpsDiscount(client,rid,code,currencyCode,subtotal){
  if(!code)return {id:null,code:null,minor:0n};
  const row=first(await client.query(`select id,code,percent,min_subtotal_minor,currency_code,active,
    starts_at<=clock_timestamp() and (ends_at is null or ends_at>clock_timestamp()) as in_window,
    max_uses is null or used_count<max_uses as has_uses
    from vps_order_discounts where restaurant_id=$1 and code=$2 for update`,[rid,code]));
  if(!row || !row.active || !row.in_window || !row.has_uses || row.currency_code!==currencyCode || subtotal<BigInt(row.min_subtotal_minor))
    reject('Discount does not apply to this order.','DISCOUNT_UNAVAILABLE',409);
  const minor=subtotal*BigInt(row.percent)/100n;
  if(minor<1n)reject('Discount does not apply to this order.','DISCOUNT_UNAVAILABLE',409);
  return {id:row.id,code:row.code,minor};
}

export async function consumeVpsDiscount(client,rid,id){
  if(!id)return;
  // Time is checked again after pricing, while the discount row stays locked.
  const result=await client.query(`update vps_order_discounts set used_count=used_count+1 where restaurant_id=$1 and id=$2
    and active and starts_at<=clock_timestamp() and (ends_at is null or ends_at>clock_timestamp())
    and (max_uses is null or used_count<max_uses)`,[rid,id]);
  if(result.rowCount!==1)reject('Discount does not apply to this order.','DISCOUNT_UNAVAILABLE',409);
}
