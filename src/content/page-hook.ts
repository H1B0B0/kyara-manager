// Runs in MAIN world as an extension file, without inline scripts or a CSP bypass.
(() => {
  const host = window as Window & { __kyaraManagerFetchHook?: boolean };
  if (host.__kyaraManagerFetchHook) return;
  host.__kyaraManagerFetchHook = true;
  const original = window.fetch;
  let seq = 0;

  window.fetch = async function (...args: Parameters<typeof fetch>) {
    const response = await original.apply(this, args);
    const input = args[0];
    const init = args[1];
    const method = (init?.method || (typeof Request !== 'undefined' && input instanceof Request ? input.method : 'GET')).toUpperCase();
    if (method !== 'POST' || !response.ok) {
      return response;
    }

    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(rawUrl, location.href);
    const match = url.origin === location.origin ? url.pathname.match(/^\/api\/packs\/([^/]+)\/open(?:-many)?$/) : null;
    if (match) {
      const packId = decodeURIComponent(match[1]);
      const pullId = `${Date.now()}-${++seq}-${Math.random().toString(36).slice(2, 8)}`;
      void response.clone().json().then((detail) => {
        const payload = detail && typeof detail === 'object'
          ? { ...detail, __kmPullId: pullId, __kmPackId: packId, __kmSource: 'km-page-hook' }
          : { __kmPullId: pullId, __kmPackId: packId, __kmSource: 'km-page-hook' };
        window.dispatchEvent(new CustomEvent('km:kyara-pull', { detail: payload }));
      }).catch(() => {});
    }
    return response;
  };
})();
