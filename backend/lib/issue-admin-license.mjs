// Trusted VPS operator only. Prints a contact-bound, single-use enrollment license once.
import 'dotenv/config';
import pg from 'pg';
import {normalizeAdminContact,adminTotpKey} from './admin-totp.mjs';
import {randomToken,sha256} from './security.mjs';
const [slug,rawContact,role,existingUser]=process.argv.slice(2);
const contact=normalizeAdminContact(rawContact);
if(!slug||!contact||!['owner','manager'].includes(role)||!process.env.DATABASE_URL||!adminTotpKey(process.env)){
  console.error('Usage: node backend/lib/issue-admin-license.mjs restaurant-slug phone-or-email owner|manager [existing-admin-uuid]');
  process.exit(1);
}
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1});
try{
  const token=randomToken(32);
  const result=await pool.query("insert into admin_enrollment_licenses(digest,restaurant_id,contact,role,existing_user_id,expires_at) select $1,r.id,$2,$3,$4::uuid,now()+interval '24 hours' from restaurants r where r.slug=$5 and ($4::uuid is null or exists(select 1 from users u join restaurant_memberships m on m.user_id=u.id where u.id=$4::uuid and u.active and u.admin_username is null and m.restaurant_id=r.id and m.role=$3)) and not exists(select 1 from users where (lower(email)=$6 or phone=$7) and ($4::uuid is null or id<>$4::uuid)) returning digest",[sha256(token),contact.value,role,existingUser||null,slug,contact.email,contact.phone]);
  if(result.rowCount!==1)throw Error('No eligible enrollment target. For existing administrators supply their UUID and current role.');
  await pool.query('insert into admin_auth_policy(singleton) values(true) on conflict do nothing');
  console.log(token);
}finally{await pool.end();}
