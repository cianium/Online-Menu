import { z } from 'zod';
import { httpError } from './http.mjs';

const uuid = z.string().uuid();
const slug = z.string().min(1).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const note = z.object({ note: z.string().trim().max(500), version:z.number().int().min(1).max(2147483646) }).strict();
const receipt = z.object({
  operation: z.enum(['received','refunded']),
  method: z.enum(['cash','terminal']).optional(),
  reference: z.string().trim().max(80).default(''),
  confirmed: z.literal(true)
}).strict().superRefine((v,ctx)=>{
  if(v.operation==='received'&&!v.method)ctx.addIssue({code:'custom',path:['method'],message:'Choose the payment method.'});
  if(v.operation==='refunded'&&(!v.reference||v.method))ctx.addIssue({code:'custom',path:['reference'],message:'Record a full refund with a reference only.'});
});
const reportInput=z.object({days:z.coerce.number().int().refine(n=>[7,30,90].includes(n)).default(30)});
const pageInput=z.object({q:z.string().trim().max(80).default(''),offset:z.coerce.number().int().min(0).max(10000).default(0)});
const notFound=()=>httpError(404,'Not found.','NOT_FOUND');
const conflict=()=>httpError(409,'Receipt was already recorded with different details.','RECEIPT_CONFLICT');

function number(value) {
  const parsed=Number(value);
  if(!Number.isSafeInteger(parsed))throw httpError(422,'Report exceeds supported amount.','REPORT_RANGE');
  return parsed;
}
function memberDto(row) {
  const paidOrders=number(row.paid_orders||0);
  return { joinedAt:row.joined_at,paidOrders,points:paidOrders,tier:paidOrders>=10?'loyal':paidOrders>=3?'regular':'member' };
}
const countOrders= `select count(*) as paid_orders from vps_qr_orders o
   join vps_receipt_events p on p.restaurant_id=o.restaurant_id and p.order_id=o.id and p.event_type='received'
   where o.restaurant_id=m.restaurant_id and o.customer_user_id=m.user_id and p.recorded_at>=m.joined_at
     and not exists(select 1 from vps_receipt_events f where f.restaurant_id=o.restaurant_id and f.order_id=o.id and f.event_type='refunded')`;
function receiptDto(row) {
  return {operation:row.event_type,method:row.method,amountMinor:number(row.amount_minor),currencyCode:row.currency_code,
    currencyExponent:row.currency_exponent,reference:row.external_reference,recordedAt:row.recorded_at};
}

export function registerVpsClubReceipts(api,{adminRoute,db,transaction,ok,getSession,audit}) {
  async function customer(request) {
    const session=await getSession(request);
    if(!session?.phone)throw httpError(401,'Verified customer session required.','UNAUTHENTICATED');
    if((await db('select 1 from restaurant_memberships where user_id=$1 limit 1',[session.user_id])).rowCount)
      throw httpError(403,'Customer account required.','FORBIDDEN');
    return session;
  }
  async function clubContext(request) {
    const session=await customer(request);
    const restaurant=(await db('select id from restaurants where slug=$1 and published',[slug.parse(request.params.slug)])).rows[0];
    if(!restaurant)throw notFound();
    return {user:session.user_id,rid:restaurant.id};
  }
  const clubRead=async({rid,user})=>{
    const row=(await db(`select m.joined_at,c.paid_orders from vps_club_members m
       cross join lateral (${countOrders}) c where m.restaurant_id=$1 and m.user_id=$2`,[rid,user])).rows[0];
    return {membership:row?memberDto(row):null};
  };
  api.get('/public/:slug/club',async(request,reply)=>reply.send(ok(await clubRead(await clubContext(request)),request.id)));
  api.post('/public/:slug/club',async(request,reply)=>{
    const ctx=await clubContext(request);
    await db('insert into vps_club_members(restaurant_id,user_id) values($1,$2) on conflict do nothing',[ctx.rid,ctx.user]);
    return reply.send(ok(await clubRead(ctx),request.id));
  });

  adminRoute('get','/club/members','manager',async({request,reply,membership})=>{
    const {q,offset}=pageInput.parse(request.query);
    const rows=(await db(`select m.user_id,m.joined_at,m.internal_note,m.note_version,u.display_name,u.phone,c.paid_orders
      from vps_club_members m join users u on u.id=m.user_id and u.active
      cross join lateral (${countOrders}) c
      where m.restaurant_id=$1 and (strpos(lower(coalesce(u.display_name,'')),lower($2))>0
         or strpos(coalesce(u.phone,''),$2)>0 or $2='')
      order by m.joined_at desc,m.user_id limit 26 offset $3`,[membership.restaurant_id,q,offset])).rows;
    return reply.send(ok({rows:rows.slice(0,25).map(r=>({...memberDto(r),id:r.user_id,name:r.display_name,phone:r.phone,note:r.internal_note,version:r.note_version})),
      nextOffset:rows.length>25&&offset<10000?offset+25:null},request.id));
  });
  adminRoute('put','/club/members/:id/note','manager',async({request,reply,membership,session})=>{
    const id=uuid.parse(request.params.id),{note:body,version}=note.parse(request.body);
    const rid=membership.restaurant_id;
    const result=await db(`update vps_club_members set internal_note=$3,note_version=note_version+1
      where restaurant_id=$1 and user_id=$2 and note_version=$4 returning note_version`,[rid,id,body,version]);
    if(!result.rowCount){
      if(!(await db('select 1 from vps_club_members where restaurant_id=$1 and user_id=$2',[rid,id])).rowCount)throw notFound();
      throw httpError(409,'This note has changed. Check the latest note before saving.','CLUB_NOTE_CHANGED');
    }
    await audit(membership,session.user_id,'club.note.updated','club_member',id);
    return reply.send(ok({saved:true,note:body,version:result.rows[0].note_version},request.id));
  });
  adminRoute('get','/order-receipts','manager',async({request,reply,membership})=>{
    // Only the operations board's recent orders are needed here. Never expose a gateway reference.
    const rows=(await db(`select e.order_id,e.event_type,e.recorded_at from vps_receipt_events e
      join (select id from vps_qr_orders where restaurant_id=$1 order by submitted_at desc,id limit 100) o on o.id=e.order_id
      where e.restaurant_id=$1 order by e.recorded_at,e.event_type`,[membership.restaurant_id])).rows;
    return reply.send(ok({receipts:rows.map(r=>({orderId:r.order_id,operation:r.event_type,recordedAt:r.recorded_at}))},request.id));
  });
  adminRoute('post','/orders/:id/receipt','manager',async({request,reply,membership,session})=>{
    const id=uuid.parse(request.params.id),rid=membership.restaurant_id,data=receipt.parse(request.body);
    const fresh=await transaction(async c=>{
      const order=(await c.query('select * from vps_qr_orders where restaurant_id=$1 and id=$2 for update',[rid,id])).rows[0];
      if(!order)throw notFound();
      const prior=(await c.query('select * from vps_receipt_events where restaurant_id=$1 and order_id=$2',[rid,id])).rows;
      const previous=prior.find(r=>r.event_type===data.operation);
      const received=prior.find(r=>r.event_type==='received');
      if(previous){
        if(previous.external_reference===data.reference&&(data.operation==='refunded'||previous.method===data.method))return {row:previous,created:false};
        throw conflict();
      }
      if(data.operation==='received'&&!['served','delivered','completed'].includes(order.status))throw httpError(409,'Record receipt only after serving the order.','RECEIPT_NOT_ELIGIBLE');
      if(data.operation==='refunded'&&!received)throw httpError(409,'No recorded payment to refund.','RECEIPT_NOT_ELIGIBLE');
      const row=(await c.query(`insert into vps_receipt_events
        (restaurant_id,order_id,event_type,currency_code,currency_exponent,amount_minor,method,actor_user_id,external_reference)
        values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *`,
        [rid,id,data.operation,order.currency_code,order.currency_exponent,order.total_minor,data.method||received?.method,session.user_id,data.reference])).rows[0];
      return {row,created:true};
    });
    if(fresh.created)await audit(membership,session.user_id,'receipt.'+data.operation,'vps_qr_order',id);
    return reply.code(fresh.created?201:200).send(ok(receiptDto(fresh.row),request.id));
  });

  adminRoute('get','/finance/revenue','manager',async({request,reply,membership})=>{
    const {days}=reportInput.parse(request.query);
    const now=(await db(`select to_char(now() at time zone 'Asia/Tehran','YYYY-MM-DD') as today`)).rows[0].today;
    const {rows}=await db(`with clock as (select $3::date as today)
      select to_char((e.recorded_at at time zone 'Asia/Tehran')::date,'YYYY-MM-DD') as day,
             e.currency_code,e.currency_exponent,
             sum(case when e.event_type='received' then e.amount_minor else -e.amount_minor end) as net,
             count(*) filter(where e.event_type='received') as received_count,
             count(*) filter(where e.event_type='refunded') as refunded_count
        from vps_receipt_events e cross join clock
        where e.restaurant_id=$1 and e.recorded_at >= ((clock.today-($2::int*2-1))::timestamp at time zone 'Asia/Tehran')
        group by day,e.currency_code,e.currency_exponent order by day`,[membership.restaurant_id,days,now]);
    return reply.send(ok({days,today:now,timezone:'Asia/Tehran',rows:rows.map(r=>({day:r.day,currencyCode:r.currency_code,
      currencyExponent:r.currency_exponent,netMinor:number(r.net),receivedCount:number(r.received_count),refundedCount:number(r.refunded_count)}))},request.id));
  });
}
