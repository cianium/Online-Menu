(() => {
  "use strict";
  const production = document.querySelector('meta[name="online-menu-mode"]')?.content === 'production';
  const standalone = document.querySelector('meta[name="online-menu-mode"]')?.content === 'standalone';
  const enabled = !standalone && ["http:", "https:"].includes(location.protocol);
  const explicitRestaurant = Boolean(document.body.dataset.restaurantSlug) || new URLSearchParams(location.search).has("restaurant");
  async function load(slug, lang) {
    if (standalone) window.RomanoDemoBranches?.context();
    if (!enabled) {
      if (explicitRestaurant) { const error = new Error("Menu API unavailable"); error.status = 404; throw error; }
      return null;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(`/api/v1/public/restaurants/${encodeURIComponent(slug)}/menu?lang=${encodeURIComponent(lang)}`, { signal: controller.signal, credentials: "same-origin", cache: "no-store", redirect: "error", headers: { Accept: "application/json" } });
      const json = (response.headers.get("content-type") || "").includes("application/json");
      // Only the unqualified demo route may fall back to bundled sample data.
      // An explicit restaurant slug must fail closed when that restaurant is missing.
      if (response.status === 404 && !explicitRestaurant && !production) return null;
      if (!response.ok || !json) { const error = new Error(`Menu API ${response.status}`); error.status = response.status; throw error; }
      const body = await response.json();
      if (!body?.data) throw new Error("Invalid menu response");
      return body.data;
    } finally { clearTimeout(timer); }
  }
  window.RomanoPublicAPI = Object.freeze({ enabled, standalone, load });
})();
