(function mountBrandPortals() {
  const gallery = document.querySelector('body[data-portfolio-page="brand"] .portal-gallery');
  if (!gallery) return;

  const stage = gallery.querySelector('.portal-stage');
  const stations = [...stage.children].map((element, index, all) => ({
    element,
    center: (index + 0.5) / all.length,
    scene: element.querySelector('.portal-scene'),
    aperture: element.querySelector('.portal-aperture'),
    video: element.querySelector('video'),
    preview: element.querySelector('[data-portal-watch],[data-portal-flacon]'),
  }));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = n => Math.min(1, Math.max(0, n));
  let currentProgress;
  let targetProgress = 0;
  let active;
  let focusStation;
  let frame = 0;
  let staticWatch;
  let onScreen = false;
  const loaded = new WeakSet();
  const motionEnabled = () => !reduced.matches && !document.body.classList.contains('motion-paused');

  function syncMedia() {
    const video = active?.video;
    if (!video) return;
    if (onScreen && !document.hidden && motionEnabled()) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }

  function select(station) {
    if (active === station) return;
    active?.video?.pause();
    for (const item of stations) {
      const selected = item === station;
      item.element.toggleAttribute('data-portal-active', selected);
      item.element.inert = !selected;
    }
    active = station;
    document.dispatchEvent(new Event('brand-portal-visibility'));
    syncMedia();

    const preview = active?.preview;
    if (preview && !loaded.has(preview)) {
      loaded.add(preview);
      loadWorld(preview).catch(() => { /* Keep the poster if WebGL is unavailable. */ });
    }
  }

  function draw() {
    frame = 0;
    currentProgress ??= targetProgress;
    const animated = motionEnabled();
    if (!animated || Math.abs(targetProgress - currentProgress) < 0.0004) {
      currentProgress = targetProgress;
    } else {
      currentProgress += (targetProgress - currentProgress) * 0.08;
    }

    const index = Math.min(stations.length - 1, Math.floor(currentProgress * stations.length));
    const station = stations[index];
    select(Math.abs(currentProgress - station.center) <= 0.14 ? station : undefined);
    if (active) {
      if (focusStation === station) {
        const heading = station.element.querySelector('h2');
        heading.tabIndex = -1;
        heading.focus({preventScroll: true});
      }
      const phase = clamp(currentProgress * stations.length - index);
      const eased = animated ? phase * phase * (3 - 2 * phase) : 0;
      const style = station.element.style;
      if (station.scene) {
        if (!station.edges) {
          const scene = station.scene.getBoundingClientRect();
          const aperture = station.aperture.getBoundingClientRect();
          station.edges = [aperture.top - scene.top, scene.right - aperture.right,
            scene.bottom - aperture.bottom, aperture.left - scene.left];
        }
        // Keep canvas backing stores stable and portrait media in its own row.
        const expansion = station.preview || innerWidth <= 768 ? 0 : eased;
        style.setProperty('--portal-inset', station.edges.map(edge => (-edge * expansion).toFixed(2) + 'px').join(' '));
        style.setProperty('--frame-alpha', 1 - expansion);
        style.setProperty('--zoom', 1 + 0.75 * eased);
        style.setProperty('--photo-depth', (eased * 46).toFixed(2) + 'px');
        style.setProperty('--ambient-scale', 1 + 0.24 * eased);
      } else {
        style.setProperty('--quartet-scale', 1 + 0.035 * eased);
      }
    }
    focusStation = undefined;
    if (targetProgress !== currentProgress) wake();
  }

  function wake() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function updateTarget() {
    const travel = Math.max(1, gallery.clientHeight - stage.clientHeight);
    targetProgress = clamp(-gallery.getBoundingClientRect().top / travel);
    wake();
  }

  function jumpTo(hash, focus = false) {
    const station = stations.find(item => '#' + item.element.id === hash);
    if (!station) return false;
    const travel = gallery.clientHeight - stage.clientHeight;
    scrollTo({top: scrollY + gallery.getBoundingClientRect().top + travel * station.center, behavior: 'instant'});
    currentProgress = station.center;
    if (focus) focusStation = station;
    updateTarget();
    return true;
  }

  gallery.classList.add('is-choreographed');
  updateTarget();
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    syncMedia();
  }).observe(stage);
  addEventListener('scroll', updateTarget, {passive: true});
  const layout = new ResizeObserver(() => {
    for (const station of stations) station.edges = undefined;
    updateTarget();
  });
  layout.observe(stage);
  document.fonts.ready.then(updateTarget);
  addEventListener('hashchange', () => jumpTo(location.hash));
  document.addEventListener('click', event => {
    const link = event.target.closest('.brand-heading a[href^="#"]');
    if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (jumpTo(link.hash, true)) event.preventDefault();
  }, {capture: true});
  document.addEventListener('visibilitychange', syncMedia);
  for (const [target, event] of [[reduced, 'change'], [document, 'studio-motion']]) {
    target.addEventListener(event, () => {
      syncMedia();
      wake();
    });
  }
  if (location.hash) document.fonts.ready.then(() => jumpTo(location.hash));

  async function loadPreviewRuntime() {
    const embedded=document.getElementById('watch-renderer');
    if(embedded){await loadPortfolioThree();return embedded.textContent;}
    if(!staticWatch){
      staticWatch=fetch(new URL('meridian/',document.baseURI)).then(response=>{
        if(!response.ok)throw new Error('Watch preview unavailable');
        return response.text();
      }).then(html=>{
        const scripts=new DOMParser().parseFromString(html,'text/html').querySelectorAll('script:not([src])');
        if(!window.THREE){
          const runtime=document.createElement('script');
          runtime.textContent=scripts[0].textContent;
          document.body.append(runtime);
        }
        return scripts[1].textContent;
      });
    }
    return staticWatch;
  }
  async function loadWorld(target) {
    if(target.hasAttribute('data-portal-watch')){
      const program=document.createElement('script');
      program.textContent=await loadPreviewRuntime();
      document.body.append(program);
    }else{
      await loadPreviewRuntime();
      mountFragrancePreview(target,target.parentElement,{orbit:true});
    }
  }
})();
