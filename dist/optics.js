// © 2026 Anjalo Theophine Wilson · All Rights Reserved
// Shared across the portfolio iframe and the individual experience documents.
window.ATWOptics = (() => {
  // Capture non-bubbling errors before a player skips a clip or displays its poster.
  document.addEventListener('error', event => {
    const video = event.target;
    if (!(video instanceof HTMLVideoElement)) return;
    const local = video.dataset.localVideo;
    if (!local) return;
    event.stopImmediatePropagation();
    delete video.dataset.localVideo; // A local failure must reach the normal player handlers.
    if (video.hasAttribute('data-source')) video.dataset.source = local;
    const position = video.currentTime;
    video.src = local;
    video.load();
    if (position > 0) video.currentTime = position;
    video.play().catch(() => {});
    video.dispatchEvent(new Event('local-video'));
  }, true);

  // Preserve rAF cancellation, ordering and next-frame scheduling across scenes.
  const queue = new Map();
  let next = 0, frame = 0;
  function wake() {
    if (!frame && queue.size && !document.hidden) frame = requestAnimationFrame(run);
  }
  function run(now) {
    frame = 0;
    if (document.hidden) return;
    const through = next;
    for (const [id, callback] of queue) {
      if (id > through) break;
      queue.delete(id);
      try { callback(now); } catch (error) { console.error(error); }
    }
    wake();
  }
  document.addEventListener('visibilitychange', wake);
  function request(callback) {
    queue.set(++next, callback);
    wake();
    return next;
  }
  function cancel(id) { queue.delete(id); }

  const ratio = () => Math.min(window.devicePixelRatio || 1,
    innerWidth <= 768 || (innerWidth < innerHeight && matchMedia('(pointer: coarse)').matches) ? 1.75 : 2.5);
  function calibrate(T, renderer) {
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
  }
  function texture(T, renderer, map) {
    map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    map.generateMipmaps = true;
    map.minFilter = T.LinearMipmapLinearFilter;
    map.magFilter = T.LinearFilter;
    map.needsUpdate = true;
    return map;
  }
  // A monitor move or browser zoom can change DPR without changing the CSS box.
  function watchDensity() {
    matchMedia('(resolution: ' + (devicePixelRatio || 1) + 'dppx)').addEventListener('change', () => {
      watchDensity();
      window.dispatchEvent(new Event('resize'));
    }, {once:true});
  }
  watchDensity();
  for (const type of ['contextmenu','dragstart']) {
    document.addEventListener(type, event => {
      if (event.target.matches?.('canvas,video')) event.preventDefault();
    }, true);
  }
  return {request, cancel, ratio, calibrate, texture};
})();
