import test from 'node:test';
import assert from 'node:assert/strict';
import {base32,generateTotpSecret,totpCode,matchTotpStep,sealTotp,openTotp,adminTotpKey,normalizeUsername,normalizeAdminContact} from '../lib/admin-totp.mjs';
test('TOTP RFC 6238 SHA-1 vector, six digits and replay prevention',()=>{
  const secret=base32(Buffer.from('12345678901234567890'));
  assert.equal(totpCode(secret,1),'287082');
  assert.equal(matchTotpStep(secret,'287082',null,59000),1);
  assert.equal(matchTotpStep(secret,'287082',1,59000),null);
  assert.equal(matchTotpStep(secret,'287082',null,150000),null);
  assert.equal(matchTotpStep(secret,'12345',null,59000),null);
});
test('TOTP secret authenticated encryption binds the username',()=>{
  const key=adminTotpKey({ADMIN_TOTP_KEY:'ab'.repeat(32)});
  const secret=generateTotpSecret();assert.match(secret,/^[A-Z2-7]{32}$/);
  const sealed=sealTotp(key,'owner',secret);
  assert.notEqual(sealed,secret);assert.equal(openTotp(key,'owner',sealed),secret);
  assert.throws(()=>openTotp(key,'other',sealed));
  assert.throws(()=>adminTotpKey({ADMIN_TOTP_KEY:'abc'}));
  assert.throws(()=>adminTotpKey({ADMIN_TOTP_KEY:'ab'.repeat(32),PHONE_AUTH_SMS_CONFIG_KEY:'ab'.repeat(32)}));
  assert.equal(adminTotpKey({}),null);
});
test('Administrator username and single email-or-phone field',()=>{
  assert.equal(normalizeUsername('Owner_1'),'owner_1');
  assert.equal(normalizeUsername('bad name'),null);
  assert.deepEqual(normalizeAdminContact('۰۹۱۲۳۴۵۶۷۸۹'),{value:'+989123456789',phone:'+989123456789',email:null});
  assert.deepEqual(normalizeAdminContact('Owner@example.com'),{value:'owner@example.com',phone:null,email:'owner@example.com'});
  assert.equal(normalizeAdminContact('not a contact'),null);
  for(const bad of ['"bad"@example.com','bad..name@example.com','owner@bad..com','owner@-bad.com','owner\u0000@example.com'])assert.equal(normalizeAdminContact(bad),null);
  assert.deepEqual(normalizeAdminContact(' Owner+tag@example.com '),{value:'owner+tag@example.com',phone:null,email:'owner+tag@example.com'});
});
