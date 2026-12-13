// © 2026 Anjalo Theophine Wilson · All Rights Reserved
(function mountBrandPortals() {
  const gallery = document.querySelector('body[data-portfolio-page="brand"] .portal-gallery');
  if (!gallery) return;

  const stage = gallery.querySelector('.portal-stage');
  const stops=[0,.14,.30,.46,.62,.78,.90,1];
  const stations = [...stage.querySelectorAll(':scope > section')].map((element, index) => ({
    element,
    center: (stops[index]+stops[index+1])/2,
    scene: element.querySelector('.portal-scene'),
    video: element.querySelector('video'),
    preview: element.querySelector('[data-portal-watch],[data-portal-flacon]'),
  }));
  const mobile = matchMedia('(max-width: 768px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = n => Math.min(1, Math.max(0, n));
  const previewFrame = new CustomEvent('brand-portal-frame', {detail:{now:0}});
  let currentProgress;
  let targetProgress = 0;
  let galleryStart=0, galleryTravel=1;
  let active;
  let focusStation;
  let frame = 0;
  let lastDraw, lastOrbit = -Infinity, layoutDirty = true;
  let staticWatch;
  let onScreen = false;
  let previewTimer, hoverTimer, hovered=-1, orbit, orbitRequested=false;
  const heroStations=stations.slice(1,-1);
  const finaleTitle=stations.at(-1).element.querySelector('h2');
  const title=finaleTitle.textContent.trim();
  finaleTitle.setAttribute('aria-label',title);
  let letter=0;
  finaleTitle.replaceChildren(...title.split(' ').flatMap((word,index)=>{
    const span=document.createElement('span');
    span.className='finale-word';
    span.setAttribute('aria-hidden','true');
    for(const char of word){
      const glyph=document.createElement('span');
      glyph.textContent=char;
      glyph.style.setProperty('--glyph',letter++);
      span.append(glyph);
    }
    return index?[' ',span]:[span];
  }));
  function hoverStone(index){
    clearTimeout(hoverTimer);
    if(index<0){hovered=-1;wake();return;}
    if(mobile.matches)return;
    hoverTimer=setTimeout(()=>{hovered=index;wake();},150);
  }
  function chooseStone(index){
    clearTimeout(hoverTimer);
    hovered=-1;
    jumpTo('#'+heroStations[index].element.id,true);
  }
  function startOrbit(){
    if(orbitRequested)return;
    orbitRequested=true;
    loadPreviewRuntime().then(()=>{
      orbit=createBrandOrbit(window.THREE,stage,heroStations.map(station=>({
        center:station.center,name:station.element.querySelector('[data-brand-name], h2').textContent.trim(),
      })),hoverStone,chooseStone);
      wake();
    }).catch(()=>{ /* Editorial stations and links still work without WebGL. */ });
  }
  const loaded = new WeakSet();
  for (const {video} of stations) {
    if (!video) continue;
    video.addEventListener('play', () => {
      if (video !== active?.video || !onScreen || document.hidden) video.pause();
    });
    video.pause();
  }
  const motionEnabled = () => !reduced.matches && !document.body.classList.contains('motion-paused');

  function syncMedia() {
    for (const station of stations) if (station !== active) station.video?.pause();
    const video = active?.video;
    if (!video) return;
    if (onScreen && !document.hidden) {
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

    queuePreview();
  }

  function queuePreview() {
    clearTimeout(previewTimer);
    const station = active;
    if (!onScreen || !station?.preview || loaded.has(station.preview) || Math.abs(targetProgress-currentProgress)>.012) return;
    previewTimer = setTimeout(async () => {
      try {
        const program = await loadPreviewRuntime();
        if (!onScreen || active !== station || loaded.has(station.preview) || Math.abs(targetProgress-currentProgress)>.012) return;
        loaded.add(station.preview);
        mountWorld(station.preview, program);
        new MutationObserver((_,observer)=>{
          if(!station.preview.hasAttribute('data-ready'))return;
          observer.disconnect();
          wake();
        }).observe(station.preview,{attributes:true,attributeFilter:['data-ready']});
        wake();
      } catch {
        // Keep the poster if WebGL is unavailable.
      }
    }, 200);
  }

  function draw(now) {
    frame = 0;
    if(layoutDirty){
      layoutDirty=false;
      measure();
    }
    const dt=lastDraw ? Math.min(50,now-lastDraw) : 1000/60; // clamp spikes so tab switches never jump
    lastDraw=now;
    currentProgress ??= targetProgress;
    const animated = motionEnabled();
    const wasTravelling=Math.abs(targetProgress-currentProgress)>.012;
    if (!animated || Math.abs(targetProgress - currentProgress) < 0.0004) {
      currentProgress = targetProgress;
    } else {
      currentProgress += (targetProgress - currentProgress) * (1 - Math.pow(1-.06,dt/(1000/60))); // lerp 0.06 per 60 Hz frame
    }

    let index=stops.findIndex((boundary,i)=>i>0&&currentProgress<boundary)-1;
    if(index<0)index=stations.length-1;
    const station=hovered>=0?heroStations[hovered]:stations[index];
    const left = index === 0 ? 1 : clamp((currentProgress - stops[index] - .012) / .019);
    const right = index === stations.length - 1 ? 1 : clamp((stops[index + 1] - currentProgress - .012) / .019);
    const fade = hovered >= 0 || !animated ? 1 : Math.min(left, right);
    const near=hovered>=0||Math.abs(currentProgress-station.center)<=.22;
    select(onScreen && !document.hidden && near && fade > 0 ? station : undefined);
    if (active) {
      if (focusStation === station) {
        const heading = station.element.querySelector('h2');
        heading.tabIndex = -1;
        heading.focus({preventScroll: true});
      }
      const phase=clamp((currentProgress-stops[index])/(stops[index+1]-stops[index]));
      const eased = animated ? phase * phase * (3 - 2 * phase) : 0;
      const style = station.element.style;
      if(station.fade!==fade){
        station.fade=fade;
        style.setProperty('--station-opacity', fade * fade * (3 - 2 * fade));
      }
      if (station.scene) {
        if(station.eased!==eased){
          station.eased=eased;
          style.setProperty('--zoom', 1 + 0.75 * eased);
          style.setProperty('--photo-depth', (eased * 46).toFixed(2) + 'px');
          style.setProperty('--ambient-scale', 1 + 0.24 * eased);
        }
      } else {
        style.setProperty('--quartet-scale', 1 + 0.035 * eased);
      }
    }
    if(wasTravelling&&Math.abs(targetProgress-currentProgress)<=.012)queuePreview();
    focusStation = undefined;
    const rendering=animated&&active?.preview?.hasAttribute('data-ready');
    if(rendering){
      previewFrame.detail.now=now;
      active.element.dispatchEvent(previewFrame);
    }
    // Let the active media have the frame budget while the orbit is nearly stationary.
    const travelling=Math.abs(targetProgress-currentProgress)>.0004;
    // Throttle only while the orbit is at rest, so scrolling always renders at full rate without stepping.
    const interval=travelling ? 0 : 31;
    if(orbit&&onScreen&&!document.hidden&&now-lastOrbit>=interval){
      lastOrbit=now;
      orbit(now,currentProgress,index,hovered,animated);
    }
    if (targetProgress !== currentProgress || rendering || (orbit&&onScreen&&animated&&!document.hidden)) wake();
  }

  function wake() {
    if (!frame) frame = ATWOptics.request(draw);
  }

  function updateTarget() {
    targetProgress=clamp((scrollY-galleryStart)/galleryTravel);
    wake();
  }

  function measure() {
    galleryStart=gallery.getBoundingClientRect().top+scrollY;
    galleryTravel=Math.max(1,gallery.clientHeight-stage.clientHeight);
    updateTarget();
  }

  function jumpTo(hash, focus = false) {
    const station = stations.find(item => '#' + item.element.id === hash);
    if (!station) return false;
    scrollTo({top:galleryStart+galleryTravel*station.center,behavior:'instant'});
    currentProgress = station.center;
    if (focus) focusStation = station;
    updateTarget();
    return true;
  }

  gallery.classList.add('is-choreographed');
  measure();
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if(onScreen)startOrbit();
    else {hoverStone(-1);lastDraw=undefined;lastOrbit=-Infinity;}
    syncMedia();
    queuePreview();
    wake();
  }).observe(stage);
  addEventListener('scroll', () => { if(hovered>=0)hoverStone(-1); updateTarget(); }, {passive: true});
  const layout=new ResizeObserver(()=>{layoutDirty=true;wake();});
  layout.observe(stage);
  const heading=gallery.previousElementSibling;
  if(heading){
    layout.observe(heading);

  }
  const showroom=document.querySelector('.automotive-showcase video');
  if(showroom)observeShowroom(showroom);
  function observeShowroom(video){
    let visible=false;
    const sync=()=>visible&&!document.hidden ? video.play().catch(()=>{}) : video.pause();
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync();});
    observer.observe(video);
    video.addEventListener('play',()=>{if(!visible||document.hidden)video.pause();});
    document.addEventListener('visibilitychange',sync);
  }
  document.fonts.ready.then(measure);
  addEventListener('hashchange', () => jumpTo(location.hash));
  document.addEventListener('click', event => {
    const link = event.target.closest('.brand-heading a[href^="#"], .brand-directory a[href^="#"]');
    if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (jumpTo(link.hash, true)) event.preventDefault();
  }, {capture: true});
  document.addEventListener('visibilitychange', () => { syncMedia(); wake(); });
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
  function mountWorld(target, source) {
    if(target.hasAttribute('data-portal-watch')){
      const program=document.createElement('script');
      program.textContent=source;
      document.body.append(program);
    }else{
      mountFragrancePreview(target,target.parentElement,{orbit:true});
    }
  }
})();
