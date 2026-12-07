import {createCipheriv,createDecipheriv,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {normalizePhone} from './phone-auth.mjs';

const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function adminTotpKey(env) {
  const raw=env.ADMIN_TOTP_KEY||'';
  if(!raw)return null; // Existing installations opt in after provisioning a recovery/enrollment license.
  if(!/^[a-fA-F0-9]{64}$/.test(raw)||raw.toLowerCase()===String(env.PHONE_AUTH_SMS_CONFIG_KEY||'').toLowerCase()||raw===env.PHONE_AUTH_SECRET)throw Error('ADMIN_TOTP_KEY must be an independent 32-byte hex secret.');
  return Buffer.from(raw,'hex');
}
export function normalizeUsername(value) {
  if(typeof value!=='string')return null;
  const name=value.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9_.-]{2,31}$/.test(name)?name:null;
}
export function normalizeAdminContact(value) {
  if(typeof value!=='string'||value.length>254)return null;
  const phone=normalizePhone(value);
  if(phone)return {value:phone,phone,email:null};
  const email=value.trim().toLowerCase();
  // Common unquoted ASCII mailbox syntax; reject shell fragments, control characters and invalid DNS labels.
  const parts=email.split('@');
  if(parts.length!==2)return null;
  const [local,domain]=parts;
  const labels=domain.split('.');
  const localValid=local.length<=64&&/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/i.test(local);
  const domainValid=labels.length>=2&&labels.every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))&&/^[a-z]{2,63}$/i.test(labels.at(-1));
  return localValid&&domainValid?{value:email,email,phone:null}:null;
}
export function base32(bytes) {
  let bits=0,acc=0,out='';
  for(const byte of bytes){acc=(acc<<8)|byte;bits+=8;while(bits>=5){bits-=5;out+=alphabet[(acc>>>bits)&31];}}
  if(bits)out+=alphabet[(acc<<(5-bits))&31];
  return out;
}
export function decodeBase32(value) {
  if(typeof value!=='string'||!/^[A-Z2-7]+$/.test(value))throw Error('Invalid TOTP secret');
  let bits=0,acc=0;const out=[];
  for(const char of value){acc=(acc<<5)|alphabet.indexOf(char);bits+=5;if(bits>=8){bits-=8;out.push((acc>>>bits)&255);}}
  return Buffer.from(out);
}
export const generateTotpSecret=()=>base32(randomBytes(20));
export function totpCode(secret,step) {
  const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(step));
  const digest=createHmac('sha1',decodeBase32(secret)).update(counter).digest();
  return String((digest.readUInt32BE(digest[digest.length-1]&15)&0x7fffffff)%1000000).padStart(6,'0');
}
export function matchTotpStep(secret,code,lastStep=null,now=Date.now()) {
  if(typeof code!=='string'||!/^\d{6}$/.test(code))return null;
  const current=Math.floor(now/30000);
  for(const step of [current,current-1,current+1]){
    if(step<0||(lastStep!==null&&step<=Number(lastStep)))continue;
    if(timingSafeEqual(Buffer.from(totpCode(secret,step)),Buffer.from(code)))return step;
  }
  return null;
}
export function sealTotp(key,username,secret) {
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
  cipher.setAAD(Buffer.from('ramen-admin-totp:'+username));
  const encrypted=Buffer.concat([cipher.update(secret,'utf8'),cipher.final()]);
  return [iv,encrypted,cipher.getAuthTag()].map(b=>b.toString('base64url')).join('.');
}
export function openTotp(key,username,sealed) {
  const [iv,encrypted,tag]=sealed.split('.').map(v=>Buffer.from(v,'base64url'));
  const cipher=createDecipheriv('aes-256-gcm',key,iv);
  cipher.setAAD(Buffer.from('ramen-admin-totp:'+username));cipher.setAuthTag(tag);
  return Buffer.concat([cipher.update(encrypted),cipher.final()]).toString('utf8');
}
