// © 2026 Anjalo Theophine Wilson · All Rights Reserved
// Shared across the portfolio iframe and the individual experience documents.
window.ATWOptics = (() => {
  // One fallback per film. A CDN connection can stop delivering frames without
  // firing error. Only monitor players that have actually requested playback.
  const timers = new Map();
  function stopWatching(video) {
    clearTimeout(timers.get(video));
    timers.delete(video);
  }
  function useLocal(video) {
    const local = video.dataset.localVideo;
    if (!local) return;
    stopWatching(video);
    delete video.dataset.localVideo;
    const position = video.currentTime;
    if (video.hasAttribute('data-source')) video.dataset.source = local;
    video.src = local;
    video.load();
    if (position > 0) video.currentTime = position;
    // Let the owning scene decide whether this film is still visible / selected.
    video.dispatchEvent(new Event('local-video'));
    // Standalone lazy films have no scene controller.
    if (video.hasAttribute('data-source') && !video.dataset.film && !document.hidden) {
      video.play().catch(() => {});
    }
  }
  function watch(video) {
    if (!video.dataset.localVideo || video.paused || video.ended || document.hidden || timers.has(video)) return;
    const position = video.currentTime;
    timers.set(video, setTimeout(() => {
      timers.delete(video);
      if (video.paused || video.ended || document.hidden || !video.isConnected) return;
      if (video.currentTime === position && video.readyState < 3) useLocal(video);
      else watch(video);
    }, 4500));
  }
  document.addEventListener('error', event => {
    const video = event.target;
    if (!(video instanceof HTMLVideoElement) || !video.dataset.localVideo) return;
    event.stopImmediatePropagation();
    useLocal(video);
  }, true);
  for (const type of ['play', 'waiting', 'stalled', 'pause', 'ended']) {
    document.addEventListener(type, ({target}) => {
      if (!(target instanceof HTMLVideoElement)) return;
      if (target.paused || target.ended) stopWatching(target);
      else watch(target);
    }, true);
  }
  document.addEventListener('visibilitychange', () => {
    for (const video of document.querySelectorAll('video[data-local-video]')) {
      if (document.hidden) stopWatching(video);
      else watch(video);
    }
  });

  // Leave video resolution untouched. Back off decorative rendering only when
  // a decoder reports sustained drops, then restore the normal frame budget.
  let busyUntil = 0;
  const samples = new WeakMap();
  document.addEventListener('timeupdate', ({target: video}) => {
    if (video.paused || document.hidden || !video.getVideoPlaybackQuality) return;
    const current = video.getVideoPlaybackQuality();
    const prev = samples.get(video);
    if (prev) {
      const frames = current.totalVideoFrames - prev.totalVideoFrames;
      if (frames >= 0 && frames < 12) return;
      if (frames > 0 && current.droppedVideoFrames - prev.droppedVideoFrames > frames * .1) {
        busyUntil = performance.now() + 5000;
      }
    }
    samples.set(video, current);
  }, true);
  const prioritiseVideo = () => performance.now() < busyUntil;

  // Preserve rAF cancellation, ordering and next-frame scheduling across scenes.
  const queue = new Map();
  let next = 0, frame = 0;
  function wake() {
    if (!frame && queue.size && !document.hidden) frame = requestAnimationFrame(run);
  }
  // Adaptive resolution: if decorative scenes keep missing frames, step their
  // pixel density down (never below 1x CSS pixels). Fast machines keep full quality.
  let quality = 1, lastRun = 0, slowFrames = 0, lastDrop = 0;
  function pace(now) {
    const gap = lastRun ? now - lastRun : 0;
    lastRun = now;
    if (!gap || gap > 250) return;
    slowFrames = gap > 24 ? slowFrames + 1 : Math.max(0, slowFrames - 2);
    if (slowFrames > 45 && quality > .55 && now - lastDrop > 2500) {
      quality = Math.max(.55, quality * .8);
      slowFrames = 0;
      lastDrop = now;
      window.dispatchEvent(new Event('resize'));
    }
  }
  function run(now) {
    frame = 0;
    if (document.hidden) { lastRun = 0; return; }
    pace(now);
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

  const ratio = () => Math.max(1, Math.min(window.devicePixelRatio || 1,
    innerWidth <= 768 || (innerWidth < innerHeight && matchMedia('(pointer: coarse)').matches) ? 1.5 : 2) * quality);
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
  return {request, cancel, ratio, calibrate, texture, prioritiseVideo};
})();
