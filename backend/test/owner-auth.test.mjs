import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {generateOwnerTotpSecret,ownerTotpAt,matchOwnerTotp,sealOwnerSecret,openOwnerSecret,ownerAuthConfig,normalizeOwnerUsername,ownerIdentity} from '../lib/owner-auth.mjs';
test('TOTP RFC 6238 SHA1 and replay prevention',()=>{
  const secret='GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  assert.equal(ownerTotpAt(secret,1),'287082');
  assert.equal(matchOwnerTotp(secret,'287082',-1,59000),1);
  assert.equal(matchOwnerTotp(secret,'287082',1,59000),null);
  assert.equal(matchOwnerTotp(secret,'287082',-1,300000),null);
});
test('secret authenticated encryption binds factor to owner identity',()=>{
  const key=crypto.randomBytes(32),secret=generateOwnerTotpSecret();
  assert.match(secret,/^[A-Z2-7]{32}$/);
  const encrypted=sealOwnerSecret(key,'owner-1',secret);
  assert.equal(openOwnerSecret(key,'owner-1',encrypted),secret);
  assert.throws(()=>openOwnerSecret(key,'owner-2',encrypted));
  assert.throws(()=>openOwnerSecret(crypto.randomBytes(32),'owner-1',encrypted));
  assert.notEqual(sealOwnerSecret(key,'owner-1',secret),encrypted);
});
test('owner config fails closed and identity is unambiguous',()=>{
  assert.equal(ownerAuthConfig({}).key,null);
  assert.throws(()=>ownerAuthConfig({RAMEN_OWNER_SETUP_KEY_HASH:'a'.repeat(64)}));
  assert.throws(()=>ownerAuthConfig({RAMEN_OWNER_AUTH_KEY:'weak'}));
  assert.equal(normalizeOwnerUsername(' Sample.Owner '),'sample.owner');
  assert.equal(normalizeOwnerUsername('09123456789'),null);
  assert.equal(normalizeOwnerUsername('bad@owner'),null);
  assert.deepEqual(ownerIdentity('۰۹۱۲۳۴۵۶۷۸۹'),{email:null,phone:'+989123456789'});
  assert.deepEqual(ownerIdentity('Owner@example.com'),{email:'owner@example.com',phone:null});
  assert.equal(ownerIdentity('bad@example'),null);
});
