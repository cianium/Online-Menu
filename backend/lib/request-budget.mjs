// The same browser loads assets and makes API calls on a VPS. Keep those
// budgets independent, while sharing the API budget across both prefixes.
const budgets = Object.freeze({ api: 100, static: 1200 });

function scope(request) {
  const route = request.routeOptions?.url;
  return typeof route === 'string' && !route.startsWith('/api/') ? 'static' : 'api';
}

export function requestBudgetLimit(request) {
  return budgets[scope(request)];
}

export function requestBudgetKey(request) {
  return scope(request) + ':' + request.ip;
}
