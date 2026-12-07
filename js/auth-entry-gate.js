/* Set before the first body paint; never use this visual gate for authorization. */
(() => {
  const login = new URLSearchParams(location.search).get('login');
  if (login === '1' || login === 'admin') document.documentElement.classList.add('auth-entry-only');
})();
