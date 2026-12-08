/* ROMANO API client for the admin panel. Loaded before admin.js. */
(() => {
  "use strict";
  const API_PREFIX = "/api/v1";
  const mode = document.querySelector('meta[name="online-menu-mode"]')?.content;
  const standalone = mode === 'standalone';
  const production = mode === 'production';
  const canUseBackend = !standalone && ["http:", "https:"].includes(window.location.protocol);
  let backendAvailable = canUseBackend;
  let csrfToken = null;

  async function csrf() {
    if (!backendAvailable) throw new Error("API is not available in this deployment.");
    const r = await fetch(`${API_PREFIX}/auth/csrf`, { credentials: "include", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000), headers: { Accept: "application/json" } });
    const body = await r.json();
    if (!r.ok || !body?.data?.csrfToken) throw new Error(body?.error?.message || "Unable to initialize security token.");
    csrfToken = body.data.csrfToken;
    return csrfToken;
  }

  async function request(path, options = {}) {
    if (!backendAvailable) throw new Error("API is not available in this deployment.");
    const method = String(options.method || "GET").toUpperCase();
    if (method !== "GET" && !csrfToken) await csrf();
    const headers = new Headers(options.headers || {});
    headers.set("Accept", "application/json");
    if (options.body !== undefined && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    if (method !== "GET" && csrfToken) headers.set("X-CSRF-Token", csrfToken);
    let response = await fetch(`${API_PREFIX}${path}`, { ...options, headers, credentials: "include", cache: "no-store", redirect: "error", signal: options.signal || AbortSignal.timeout(30000) });
    let body = await response.json().catch(() => null);
    if (method !== "GET" && response.status === 403 && body?.error?.code === "CSRF_INVALID" && !options.__retried) {
      csrfToken = null;
      return request(path, { ...options, __retried: true });
    }
    if (!response.ok) {
      const error = new Error(body?.error?.message || `Request failed (${response.status}).`);
      error.status = response.status;
      error.code = body?.error?.code || "REQUEST_ERROR";
      throw error;
    }
    if (!body || typeof body !== "object" || Array.isArray(body) || !("data" in body)) throw new Error("Invalid API response");
    return body.data;
  }

  /**
   * Probe the backend once. When the API route is absent (including JSON 404
   * responses from an un-deployed Edge Function), use the local demo store.
   * Resolves to { available: boolean, session: object | null }.
   */
  async function detect() {
    if (standalone) window.RomanoDemoBranches?.context();
    if (!canUseBackend) return { available: false, session: null };
    const response = await fetch(`${API_PREFIX}/auth/me`, { credentials: "include", cache: "no-store", redirect: "error", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    const isJson = (response.headers.get("content-type") || "").includes("application/json");
    if (response.status === 404) {
      if(production)throw new Error('Production authentication service unavailable');
      backendAvailable = false;
      return { available: false, session: null };
    }
    if (response.status === 401) { backendAvailable = true; return { available: true, session: null }; }
    if (!response.ok || !isJson) throw new Error("Admin service unavailable");
    const body = await response.json();
    if (!body || typeof body !== "object" || Array.isArray(body) || !("data" in body)) throw new Error("Invalid session response");
    backendAvailable = true;
    return { available: true, session: body.data || null };
  }

  window.RomanoAPI = Object.freeze({
    get enabled() { return backendAvailable; },
    detect,
    csrf,
    me: () => request("/auth/me"),
    adminAuthStatus: async () => { try { return (await request('/auth/admin/status'))?.enabled === true; } catch (error) { if(error.status===404)return false; throw error; } },
    phoneAuthStatus: async () => { try { return (await request("/auth/phone/status"))?.enabled === true; } catch (error) { if([401,403,404].includes(error.status))return false; throw error; } },
    login: async (email, password) => {
      await csrf();
      const data = await request("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      // The server rotates the CSRF token on login; adopt the new one.
      if (data?.csrfToken) csrfToken = data.csrfToken;
      return data;
    },
    logout: async () => { try { return await request("/auth/logout", { method: "POST", body: JSON.stringify({}) }); } finally { csrfToken = null; } },
    uploadImage: dataUrl => request("/admin/media", { method: "POST", signal: AbortSignal.timeout(60000), body: JSON.stringify({ dataUrl }) }),
    adminData: () => request("/admin/data"),
    smsSettings: () => request('/admin/sms-settings'),
    saveSmsSettings: value => request('/admin/sms-settings',{method:'PUT',body:JSON.stringify(value)}),
    checkSmsSettings: version => request('/admin/sms-settings/check',{method:'POST',body:JSON.stringify({version})}),
    testSmsTemplate: version => request('/admin/sms-settings/test-template',{method:'POST',body:JSON.stringify({version})}),
    setSmsEnabled: (enabled,version) => request('/admin/sms-settings/status',{method:'PUT',body:JSON.stringify({enabled,version})}),
    saveSnapshot: snapshot => request("/admin/snapshot", { method: "PUT", body: JSON.stringify(snapshot) }),
    orders: () => request("/admin/orders"),
    clubMembers: (q,offset) => request('/admin/club/members?'+new URLSearchParams({q,offset})),
    saveClubNote: (id,note,version) => request('/admin/club/members/'+encodeURIComponent(id)+'/note',{method:'PUT',body:JSON.stringify({note,version})}),
    receiptStates: () => request('/admin/order-receipts'),
    recordReceipt: (id,data) => request('/admin/orders/'+encodeURIComponent(id)+'/receipt',{method:'POST',body:JSON.stringify(data)}),
    financeRevenue: days => request('/admin/finance/revenue?'+new URLSearchParams({days})),
    discountList: () => request('/admin/discounts'),
    createDiscount: value => request('/admin/discounts',{method:'POST',body:JSON.stringify(value)}),
    setDiscountActive: (id,active) => request('/admin/discounts/'+encodeURIComponent(id)+'/status',{method:'PUT',body:JSON.stringify({active})}),
    connectList: () => request("/admin/connect",{cache:"no-store",signal:AbortSignal.timeout(10000)}),
    connectRead: id => request(`/admin/connect/${encodeURIComponent(id)}`,{cache:"no-store",signal:AbortSignal.timeout(10000)}),
    connectCommand: (id,command) => request(`/admin/connect/${encodeURIComponent(id)}`,{method:"POST",cache:"no-store",signal:AbortSignal.timeout(10000),body:JSON.stringify(command)}),
    transitionOrder: (orderId, version, status, reason = null) => request(`/admin/orders/${encodeURIComponent(orderId)}/transition`, {
      method: "POST", body: JSON.stringify({ version, status, reason })
    }),
    branches: () => request("/admin/branches"),
    branchSettings: (branchId, value) => request(`/admin/branches/${encodeURIComponent(branchId)}/settings`, { method:"PUT", body:JSON.stringify(value) }),
    tables: branchId => request(`/admin/branches/${encodeURIComponent(branchId)}/tables`),
    createTable: (branchId, value) => request(`/admin/branches/${encodeURIComponent(branchId)}/tables`, { method:"POST", body:JSON.stringify(value) }),
    tableQr: (branchId, tableId) => request(`/admin/branches/${encodeURIComponent(branchId)}/tables/${encodeURIComponent(tableId)}/qr`),
    setTableActive: (branchId, tableId, active) => request(`/admin/branches/${encodeURIComponent(branchId)}/tables/${encodeURIComponent(tableId)}/status`, {
      method:"PUT", body:JSON.stringify({ active })
    }),
    rotateTableQr: (branchId, tableId) => request(`/admin/branches/${encodeURIComponent(branchId)}/tables/${encodeURIComponent(tableId)}/rotate`, {
      method:"POST", body:JSON.stringify({})
    }),
    saveGateway: (branchId, gateway) => request(`/admin/branches/${encodeURIComponent(branchId)}/gateway`, {
      method: "PUT", body: JSON.stringify(gateway)
    })
  });
})();
