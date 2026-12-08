import { z } from 'zod';
import { httpError } from './http.mjs';
import { LANGUAGES, sha256 } from './security.mjs';

const COOKIE = 'romano_table_session';
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const LANG = z.enum(LANGUAGES);
const controls = /[\p{Cc}\p{Cf}\p{Cs}]/u;
const bodySchema = z.string().max(4000).transform(value => value.trim()).refine(value =>
  Array.from(value).length >= 1 && Array.from(value).length <= 2000 &&
  !controls.test(value.replace(/[\n\t\u200c\u200d]/g,'')));
const messageFields = {clientId:z.string().regex(UUID).transform(value=>value.toLowerCase()),text:bodySchema,language:LANG};
const sendSchema = z.strictObject(messageFields);
const version = z.number().int().min(1).max(2147483646);
const commands = z.discriminatedUnion('type',[
  z.strictObject({type:z.literal('send'),expectedVersion:version,...messageFields}),
  z.strictObject({type:z.literal('assign'),expectedVersion:version,assigneeId:z.literal('self')}),
  ...['resolve','reopen','close'].map(type=>z.strictObject({type:z.literal(type),expectedVersion:version})),
]);
const fail = (status,code,message) => { throw httpError(status,message,code); };
const expired = () => fail(401,'CONNECT_EXPIRED','Scan the current table QR.');
const missing = () => fail(404,'CONNECT_NOT_FOUND','Conversation not found.');
const inactive = () => fail(409,'CONNECT_INACTIVE','This conversation is not active.');
const unavailable = () => fail(503,'CONNECT_UNAVAILABLE','Online chat is not configured.');
const first = result => result.rows[0];
const time = value => new Date(value).getTime();

function shapeConversation(row, staff) {
  return {id:row.id,tableId:row.table_code,language:row.language,status:row.visit_open===false?'closed':row.status,version:row.version,
    guestMessageCount:row.guest_message_count,createdAt:time(row.created_at),updatedAt:time(row.updated_at),
    expiresAt:time(row.expires_at),assigneeId:staff&&row.assignee_id?'assigned':null,orderId:null,firstResponseMs:row.first_response_ms};
}

function shapeMessage(row, viewer) {
  return {sequence:row.sequence,clientId:row.client_id,senderKind:row.sender_kind,language:row.language,
    text:row.body,createdAt:time(row.created_at),
    own:viewer===null?row.sender_kind==='guest':row.sender_kind==='staff'&&row.sender_user_id===viewer};
}

async function snapshot(c,row,viewer) {
  if(!row)return {conversation:null,messages:[]};
  const {rows}=await c.query('select * from vps_connect_messages where conversation_id=$1 order by sequence',[row.id]);
  return {conversation:shapeConversation(row,viewer!==null),messages:rows.map(m=>shapeMessage(m,viewer))};
}

export function registerVpsConnect(api,{adminRoute,db,transaction,ok,publicOrigin}){
  let origin;
  try {
    const url=new URL(publicOrigin||'');
    if(url.protocol==='https:'&&url.href===url.origin+'/'&&!url.username&&!url.password)origin=url.origin;
  } catch { /* Invalid configuration must not enable chat. */ }

  const visitOpen=`exists (select 1 from vps_qr_sessions s
    join vps_qr_tables t on t.id=s.table_id and t.restaurant_id=s.restaurant_id
    join vps_qr_settings f on f.restaurant_id=s.restaurant_id join restaurants r on r.id=s.restaurant_id
    where s.id=c.session_id and s.restaurant_id=c.restaurant_id and s.expires_at>clock_timestamp() and
      s.revoked_at is null and s.qr_version=t.qr_version and r.published and t.active and f.enabled)`;
  function requireOrigin(request) {
    if(!origin)unavailable();
    if(request.headers.origin!==origin)fail(403,'CONNECT_FORBIDDEN','Origin not allowed.');
    if(request.headers['content-type']?.split(';',1)[0].trim().toLowerCase()!=='application/json')
      fail(415,'CONNECT_INVALID_REQUEST','JSON required.');
  }

  async function guestVisit(c,request,write){
    const token=request.cookies[COOKIE];
    if(typeof token!=='string'||!TOKEN.test(token))expired();
    const digest=sha256(token);
    const initial=first(await c.query('select restaurant_id from vps_qr_sessions where token_hash=$1',[digest]));
    if(!initial)expired();
    // QR updates take this restaurant lock before changing settings/tables/sessions.
    await c.query('select id from restaurants where id=$1 for share',[initial.restaurant_id]);
    const query=`select s.id,s.restaurant_id,t.code,s.expires_at
      from vps_qr_sessions s join vps_qr_tables t on t.id=s.table_id and t.restaurant_id=s.restaurant_id
      join vps_qr_settings f on f.restaurant_id=s.restaurant_id join restaurants r on r.id=s.restaurant_id
      where s.token_hash=$1 and s.restaurant_id=$2 and s.expires_at>clock_timestamp() and s.revoked_at is null
        and s.qr_version=t.qr_version and r.published and t.active and f.enabled
      for ${write?'update':'share'} of s`;
    const row=first(await c.query(query,[digest,initial.restaurant_id]));
    // Explicit selector prevents an older tab from using a newer table cookie.
    if(!row||request.headers['x-romano-vps-visit']!==row.id)expired();
    return row;
  }

  async function cleanup(c,rid) {
    await c.query(`delete from vps_connect_conversations where id in (
      select id from vps_connect_conversations where restaurant_id=$1 and expires_at<=now()-interval '24 hours'
      order by expires_at limit 100 for update skip locked)`,[rid]);
  }

  async function append(c,row,input,viewer) {
    const kind=viewer===null?'guest':'staff';
    const found=first(await c.query('select sender_kind,sender_user_id,language,body from vps_connect_messages where conversation_id=$1 and client_id=$2',[row.id,input.clientId]));
    if(found){
      if(found.sender_kind!==kind||found.sender_user_id!==viewer||found.language!==input.language||found.body!==input.text)
        fail(409,'CONNECT_IDEMPOTENCY_CONFLICT','Message identifier already used.');
      return row;
    }
    if(row.message_count>=200)fail(409,'CONNECT_MESSAGE_LIMIT','Conversation has reached its limit.');
    if(time(row.expires_at)<=Date.now()||!['new','in_progress'].includes(row.status))inactive();
    if(input.expectedVersion!==undefined&&row.version!==input.expectedVersion)
      fail(409,'CONNECT_STALE','Conversation changed. Refresh and retry.');
    const {count}=first(await c.query(`select count(*)::int as count from vps_connect_messages
      where conversation_id=$1 and sender_kind=$2 and created_at>now()-interval '1 minute'`,[row.id,kind]));
    if(count>=10)fail(429,'CONNECT_RATE_LIMIT','Too many messages. Try again shortly.');
    await c.query(`insert into vps_connect_messages(conversation_id,sequence,client_id,sender_kind,sender_user_id,language,body)
      values($1,$2,$3,$4,$5,$6,$7)`,[row.id,row.message_count+1,input.clientId,kind,viewer,input.language,input.text]);
    return first(await c.query(`update vps_connect_conversations set version=version+1,message_count=message_count+1,
      guest_message_count=guest_message_count+case when $2::boolean then 1 else 0 end,
      status=case when message_count+1=200 then 'closed' when $2::boolean then status else 'in_progress' end, updated_at=now(),
      first_response_ms=case when $2::boolean then first_response_ms else coalesce(first_response_ms,
        greatest(0,floor(extract(epoch from (now()-created_at))*1000))::int) end
      where id=$1 returning *`,[row.id,viewer===null]));
  }

  const guestOptions={bodyLimit:12288,config:{vpsQrGuest:true,rateLimit:{max:100,timeWindow:'1 minute'}}};
  api.get('/orders/connect',{config:{rateLimit:{max:240,timeWindow:'1 minute'}}},async (request,reply)=>{
    if(!origin)unavailable();
    const data=await transaction(async c=>{
      const visit=await guestVisit(c,request,false);
      // A shared conversation lock keeps version and messages in the same snapshot.
      const row=first(await c.query('select * from vps_connect_conversations where restaurant_id=$1 and session_id=$2 for share',[visit.restaurant_id,visit.id]));
      return snapshot(c,row,null);
    });
    return reply.send(ok(data,request.id));
  });
  api.post('/orders/connect',guestOptions,async (request,reply)=>{
    requireOrigin(request);
    const parsed=sendSchema.safeParse(request.body);
    if(!parsed.success)fail(422,'CONNECT_INVALID_MESSAGE','Invalid message.');
    const input=parsed.data;
    const data=await transaction(async c=>{
      const visit=await guestVisit(c,request,true);
      await cleanup(c,visit.restaurant_id);
      let row=first(await c.query('select * from vps_connect_conversations where restaurant_id=$1 and session_id=$2 for update',[visit.restaurant_id,visit.id]));
      if(!row)row=first(await c.query(`insert into vps_connect_conversations(restaurant_id,session_id,table_code,language,expires_at)
        values($1,$2,$3,$4,$5) returning *`,[visit.restaurant_id,visit.id,visit.code,input.language,visit.expires_at]));
      return snapshot(c,await append(c,row,input,null),null);
    });
    return reply.send(ok(data,request.id));
  });

  adminRoute('get','/connect','manager',async ({request,membership,session,reply})=>{
    if(!origin)unavailable();
    const {rows}=await db(`select c.*,${visitOpen} as visit_open,to_jsonb(m) as latest from vps_connect_conversations c
      left join lateral (select * from vps_connect_messages where conversation_id=c.id order by sequence desc limit 1) m on true
      where c.restaurant_id=$1 and c.expires_at>now()-interval '24 hours' order by c.updated_at desc,c.id limit 50`,[membership.restaurant_id]);
    return reply.send(ok(rows.map(row=>({...shapeConversation(row,true),lastMessage:row.latest?shapeMessage(row.latest,session.user_id):null})),request.id));
  });

  async function staffConversation(c,rid,id,write=false) {
    if(!UUID.test(id))missing();
    if(write)await c.query('select id from restaurants where id=$1 for share',[rid]);
    const row=first(await c.query(`select c.*,${visitOpen} as visit_open from vps_connect_conversations c
      where c.restaurant_id=$1 and c.id=$2 and c.expires_at>now()-interval '24 hours'
      for ${write?'update':'share'} of c`,[rid,id]));
    if(!row)missing();
    return row;
  }
  adminRoute('get','/connect/:id','manager',async ({request,membership,session,reply})=>{
    if(!origin)unavailable();
    const data=await transaction(async c=>snapshot(c,await staffConversation(c,membership.restaurant_id,request.params.id),session.user_id));
    return reply.send(ok(data,request.id));
  });

  adminRoute('post','/connect/:id','manager',async ({request,membership,session,reply})=>{
    if(!origin)unavailable();
    const parsed=commands.safeParse(request.body);
    if(!parsed.success)fail(422,request.body?.type==='send'?'CONNECT_INVALID_MESSAGE':'CONNECT_INVALID_REQUEST','Invalid chat command.');
    const input=parsed.data;
    const data=await transaction(async c=>{
      const row=await staffConversation(c,membership.restaurant_id,request.params.id,true);
      if(!row.visit_open)inactive();
      if(input.type==='send')return snapshot(c,await append(c,row,input,session.user_id),session.user_id);
      if(row.version!==input.expectedVersion)fail(409,'CONNECT_STALE','Conversation changed. Refresh and retry.');
      if(time(row.expires_at)<=Date.now()||row.status==='closed')inactive();
      const active=['new','in_progress'].includes(row.status);
      let state=row.status,assigneeId=row.assignee_id;
      if(input.type==='assign'&&active){assigneeId=session.user_id;state='in_progress';}
      else if(input.type==='resolve'&&active)state='resolved';
      else if(input.type==='reopen'&&row.status==='resolved')state='in_progress';
      else if(input.type==='close')state='closed';
      else inactive();
      const updated=first(await c.query('update vps_connect_conversations set status=$2,assignee_id=$3,version=version+1,updated_at=now() where id=$1 returning *',[row.id,state,assigneeId]));
      return snapshot(c,updated,session.user_id);
    });
    return reply.send(ok(data,request.id));
  },{bodyLimit:12288,config:{rateLimit:{max:30,timeWindow:'1 minute'}}});
}
