import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { randomBytes } from 'node:crypto';
import { randomToken, sha256 } from '../lib/security.mjs';

const dbUrl = new URL(process.env.DATABASE_URL);
assert.equal(process.env.PHONE_AUTH_TEST_DATABASE, 'isolated-ci');
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(dbUrl.hostname));
assert.equal(dbUrl.pathname, '/phone_auth_qa');
Object.assign(process.env, { VERCEL: '1', NODE_ENV: 'test', AUTO_TRANSLATE: 'false', ADMIN_TOTP_KEY: randomBytes(32).toString('hex') });
const { default: app } = await import('../server.mjs');
const pool = new pg.Pool({ connectionString: dbUrl.href });

test('VPS admin compares both editor snapshots and keeps the first successful concurrent save', async () => {
  try {
    const slug = 'catalog-revision-qa';
    const { rows: [restaurant] } = await pool.query('insert into restaurants(slug,name) values($1,$2) returning id', [slug, 'Revision QA']);
    const { rows: [user] } = await pool.query('insert into users(email,display_name) values($1,$2) returning id', ['revision@example.test','Revision QA']);
    await pool.query("insert into restaurant_memberships(restaurant_id,user_id,role) values($1,$2,'owner')",[restaurant.id,user.id]);
    const session = randomToken(32), csrf = randomToken(24);
    await pool.query('insert into sessions(user_id,session_hash,csrf_hash,expires_at,admin_totp_verified_at) values($1,$2,$3,now()+interval \'1 hour\',now())',[user.id,sha256(session),sha256(csrf)]);
    const headers = { cookie: 'romano_session='+session+'; romano_csrf='+csrf, 'x-csrf-token': csrf };
    const get = async () => {
      const r = await app.inject({method:'GET',url:'/api/v1/admin/data',headers});
      assert.equal(r.statusCode,200);return r.json().data;
    };
    const revision = (await get()).revision;
    assert.match(revision,/^[a-f0-9]{64}$/);
    assert.equal((await get()).revision,revision);
    const save = id => app.inject({method:'PUT',url:'/api/v1/admin/snapshot',headers,payload:{
      baseRevision:revision,mode:'replace',
      categories:[{id:'qa-category',name:'QA Category'}],
      products:[{id,name:id,category:'qa-category',price:18}],
    }});
    const results=await Promise.all([save('qa-first'),save('qa-second')]);
    assert.deepEqual(results.map(r=>r.statusCode).sort(),[200,409]);
    const saved=results.find(r=>r.statusCode===200).json().data.data;
    const rejected=results.find(r=>r.statusCode===409).json().error;
    assert.equal(rejected.code,'REMOTE_CATALOG_CONFLICT');
    assert.notEqual(saved.revision,revision);
    assert.deepEqual((await get()).products,saved.products);
  } finally { await app.close(); await pool.end(); }
});
