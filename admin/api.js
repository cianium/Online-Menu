/* ROMANO API client for the admin panel. Loaded before admin.js. */
(() => {
  "use strict";
  const API_PREFIX = "/api/v1";
  const standalone = document.querySelector('meta[name="online-menu-mode"]')?.content === 'standalone';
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
      if(response.status===401&&path.startsWith("/admin/")) {
        csrfToken=null;
        document.dispatchEvent(new Event("romano:admin-session-expired"));
      }
      const error = new Error(body?.error?.message || `Request failed (${response.status}).`);
      error.status = response.status;
      error.code = body?.error?.code || "REQUEST_ERROR";
      throw error;
    }
    if (!body || typeof body !== "object" || Array.isArray(body) || !("data" in body)) throw new Error("Invalid API response");
    return body.data;
  }

  /**
   * A production failure is never a signal to switch to local data.
   * Only an explicit standalone export or the loopback preview can use the demo.
   * Resolves to { available: boolean, session: object | null }.
   */
  async function detect() {
    if (standalone) window.RomanoDemoBranches?.context();
    if (!canUseBackend) return { available: false, session: null };
    const response = await fetch(`${API_PREFIX}/auth/me`, { credentials: "include", cache: "no-store", redirect: "error", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    const isJson = (response.headers.get("content-type") || "").includes("application/json");
    if (response.status === 404 && !isJson &&
        ["127.0.0.1","localhost","[::1]"].includes(location.hostname) &&
        response.headers.get("X-Ramen-Preview")==="standalone") {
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
    phoneAuthStatus: async () => { try { return (await request("/auth/phone/status"))?.enabled === true; } catch (error) { if([401,403,404].includes(error.status))return false; throw error; } },
    login: async (email, password) => {
      await csrf();
      const data = await request("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      // The server rotates the CSRF token on login; adopt the new one.
      if (data?.csrfToken) csrfToken = data.csrfToken;
      return data;
    },
    logout: async () => { try {
      const data=await request("/auth/logout",{method:"POST",body:JSON.stringify({})});
      if(data?.loggedOut!==true)throw Error("Logout was not acknowledged");
      return data;
    } finally { csrfToken=null; } },
    uploadImage: dataUrl => request("/admin/media", { method: "POST", signal: AbortSignal.timeout(60000), body: JSON.stringify({ dataUrl }) }),
    adminData: () => request("/admin/data"),
    smsSettings: () => request('/admin/sms-settings'),
    saveSmsSettings: value => request('/admin/sms-settings',{method:'PUT',body:JSON.stringify(value)}),
    checkSmsSettings: version => request('/admin/sms-settings/check',{method:'POST',body:JSON.stringify({version})}),
    setSmsEnabled: (enabled,version) => request('/admin/sms-settings/status',{method:'PUT',body:JSON.stringify({enabled,version})}),
    saveSnapshot: snapshot => request("/admin/snapshot", { method: "PUT", body: JSON.stringify(snapshot) }),
    orders: () => request("/admin/orders"),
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
