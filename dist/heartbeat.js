// © 2026 Anjalo Theophine Wilson · All Rights Reserved
(() => {
  const health = new URL('_stcore/health', document.baseURI);
  setInterval(() => {
    if (!document.hidden) fetch(health, { cache: 'no-store' }).catch(() => {});
  }, 240000);
})();
