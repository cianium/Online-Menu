import test from 'node:test';
import assert from 'node:assert/strict';
import { requestBudgetLimit, requestBudgetKey } from '../lib/request-budget.mjs';

const request = (url, ip = '192.0.2.1') => ({ ip, routeOptions: { url } });

test('VPS asset requests use a separate budget from connected admin requests', () => {
  for (const route of ['/', '/admin/', '/admin/*', '/assets/*', '/css/*', '/js/*', '/uploads/*']) {
    assert.equal(requestBudgetLimit(request(route)), 1200);
    assert.equal(requestBudgetKey(request(route)), 'static:192.0.2.1');
  }
  for (const route of ['/api/v1/admin/data', '/api/admin/data', '/api/v1/auth/login']) {
    assert.equal(requestBudgetLimit(request(route)), 100);
    assert.equal(requestBudgetKey(request(route)), 'api:192.0.2.1');
  }
  assert.equal(requestBudgetLimit({ ip: '192.0.2.1' }), 100);
  assert.notEqual(requestBudgetKey(request('/api/v1/admin/data', '192.0.2.2')), requestBudgetKey(request('/api/v1/admin/data')));
});
