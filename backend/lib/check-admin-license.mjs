// Read-only operator diagnostic. Pass the deployment license file over stdin; never echo credentials.
import 'dotenv/config';
import {readFileSync} from 'node:fs';
import pg from 'pg';
import {sha256} from './security.mjs';
import {normalizeAdminContact} from './admin-totp.mjs';
if(!process.env.DATABASE_URL)throw Error('DATABASE_URL is required');
const input=readFileSync(0,'utf8');
if(input.length>65536)throw Error('Unexpected license file size');
const records=input.split(/\r?\n\s*\r?\n/).filter(block=>block.trim()).map(block=>{
  const fields=Object.fromEntries(block.split(/\r?\n/).map(line=>{const colon=line.indexOf(':');return colon<0?['',line]:[line.slice(0,colon).trim(),line.slice(colon+1).trim()];}));
  return {role:fields.Role,account:fields.Account,contact:fields.Contact,license:fields.License};
});
if(!records.length)throw Error('No license records found');
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1});
try{
 for(const [index,record] of records.entries()){
  const contact=normalizeAdminContact(record.contact);
  if(!/^[A-Za-z0-9_-]{43}$/.test(record.license||'')){console.log(JSON.stringify({record:index+1,status:'INVALID_FORMAT'}));continue;}
  const result=await pool.query("select l.contact,l.role,l.existing_user_id,l.consumed_at is not null as used,l.expires_at<=now() as expired,case when l.existing_user_id is null then true else coalesce(u.active and u.admin_username is null and m.role=l.role,false) end as eligible from admin_enrollment_licenses l left join users u on u.id=l.existing_user_id left join restaurant_memberships m on m.user_id=u.id and m.restaurant_id=l.restaurant_id where l.digest=$1",[sha256(record.license)]);
  const row=result.rows[0];
  if(!row){console.log(JSON.stringify({record:index+1,status:'NOT_FOUND'}));continue;}
  const identityMatches=!!contact&&row.contact===contact.value&&row.role===record.role&&(row.existing_user_id||'NEW')===record.account;
  const status=row.used?'USED':row.expired?'EXPIRED':!identityMatches?'FILE_MISMATCH':!row.eligible?'ACCOUNT_NOT_ELIGIBLE':'VALID';
  console.log(JSON.stringify({record:index+1,role:row.role,status,contactMatches:!!contact&&row.contact===contact.value,identityMatches,existingAccount:!!row.existing_user_id}));
 }
}finally{await pool.end();}
