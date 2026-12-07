(async function mountBrandPortals() {
  const gallery = document.querySelector('.portal-gallery');
  if (!gallery) return;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (n,min=0,max=1) => Math.min(max,Math.max(min,n));
  const smooth = n => { const t=clamp(n); return t*t*(3-2*t); };
  const portals = [...gallery.querySelectorAll('.brand-portal')].map(element=>({
    element, scene:element.querySelector('.portal-scene'), aperture:element.querySelector('.portal-aperture'),
    start:0, height:0, progress:0,
  }));
  const finale = gallery.querySelector('.portal-finale');
  const visible = new Set();
  let active = null;
  let frame = 0, last = 0, staticWatch, finaleTop = 0, finaleProgress = 1;
  const choreographed = () => !reduced.matches && !document.body.classList.contains('motion-paused');
  function synchronize() {
    gallery.classList.toggle('is-choreographed',choreographed());
    measure();
  }

  function measure() {
    const top=scrollY;
    for(const portal of portals){
      const rect=portal.element.getBoundingClientRect();
      portal.start=rect.top+top;
      portal.height=rect.height;
      portal.sceneHeight=portal.scene.offsetHeight;
      const sceneRect=portal.scene.getBoundingClientRect();
      const aperture=portal.aperture.getBoundingClientRect();
      portal.edges=[aperture.top-sceneRect.top,sceneRect.right-aperture.right,
        sceneRect.bottom-aperture.bottom,aperture.left-sceneRect.left];
    }
    finaleTop=finale.getBoundingClientRect().top+top;
    wake();
  }
  function choose(top) {
    let next=null;
    let distance=Infinity;
    for(const portal of visible){
      const local=top-portal.start;
      const overlap=portal.sceneHeight*(innerWidth<=768?.17:.22);
      const followsPortal=portal.element.previousElementSibling?.classList.contains('brand-portal');
      const crossfading=choreographed()&&followsPortal&&local<0&&local>=-overlap*.5;
      const start=crossfading?top:Math.min(Math.max(portal.start,top),portal.start+portal.height-portal.sceneHeight);
      const current=Math.abs(start+portal.sceneHeight/2-(top+innerHeight/2));
      if(current<=distance){next=portal;distance=current;}
    }
    if(next===active)return;
    active?.element.removeAttribute('data-portal-active');
    active=next;
    active?.element.setAttribute('data-portal-active','');
    document.dispatchEvent(new Event('brand-portal-visibility'));
  }
  function draw(now) {
    frame=0;
    const top=scrollY;
    const animated=choreographed();
    const delta=last?Math.min(now-last,66):16.67;
    last=now;
    const blend=1-Math.pow(.94,delta/16.67);
    let settling=false;
    choose(top);
    for(const portal of visible){
      const local=top-portal.start;
      const distance=Math.max(1,Math.min(portal.height-portal.sceneHeight,portal.sceneHeight*.75));
      const progress=animated?clamp(local/distance):0;
      portal.progress+=(progress-portal.progress)*(animated?blend:1);
      if(Math.abs(progress-portal.progress)>.00035)settling=true;
      else portal.progress=progress;
      const eased=smooth(portal.progress);
      const portalStyle=portal.element.style;
      const overlap=portal.sceneHeight*(innerWidth<=768?.17:.22);
      const overlapsPrevious=portal.element.previousElementSibling?.classList.contains('brand-portal');
      const overlapsNext=portal.element.nextElementSibling?.classList.contains('brand-portal');
      const entry=overlapsPrevious?smooth((local+overlap)/overlap):1;
      const exit=overlapsNext?smooth((portal.height-local)/portal.sceneHeight):1;
      const shift=animated&&overlapsPrevious?clamp(local,-overlap,0):0;
      portalStyle.setProperty('--portal-shift',shift.toFixed(2)+'px');
      portalStyle.setProperty('--zoom',(1+1.4*eased).toFixed(4));
      portalStyle.setProperty('--portal-inset',portal.edges.map(edge=>`${(-edge*eased).toFixed(2)}px`).join(' '));
      portalStyle.setProperty('--frame-alpha',(1-eased).toFixed(4));
      portalStyle.setProperty('--photo-depth',`${(eased*70).toFixed(2)}px`);
      portalStyle.setProperty('--story-lift',`${(-eased*14).toFixed(2)}px`);
      portalStyle.setProperty('--ambient-scale',(1+.24*eased).toFixed(4));
      portalStyle.setProperty('--depth',(Math.min(innerWidth<=768?20:45,portal.sceneHeight*.045)*eased).toFixed(2)+'px');
      portalStyle.setProperty('--portal-alpha',animated?(entry*exit).toFixed(4):'1');
      if(portal.element.classList.contains('portal-fab')){
        portalStyle.setProperty('--reel-scale',(1+eased*(innerWidth<=768?.035:.38)).toFixed(4));
      }
    }
    const pullback=animated?clamp((top+innerHeight-finaleTop)/(innerHeight*.73)):1;
    finaleProgress+=(pullback-finaleProgress)*(animated?blend:1);
    if(Math.abs(pullback-finaleProgress)>.00035)settling=true;
    else finaleProgress=pullback;
    finale.style.setProperty('--quartet-scale',(1+.13*(1-smooth(finaleProgress))).toFixed(4));
    if(settling)wake();
  }
  function wake() { if(!frame)frame=requestAnimationFrame(draw); }
  const visibility=new IntersectionObserver(entries=>{
    for(const entry of entries){
      const portal=portals.find(item=>item.element===entry.target);
      if(entry.isIntersecting)visible.add(portal);
      else visible.delete(portal);
    }
    wake();
  });
  portals.forEach(portal=>visibility.observe(portal.element));
  addEventListener('scroll',wake,{passive:true});
  addEventListener('resize',measure,{passive:true});
  reduced.addEventListener('change',synchronize);
  document.addEventListener('studio-motion',synchronize);
  document.fonts.ready.then(measure);
  new ResizeObserver(measure).observe(gallery);
  synchronize();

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
  const loaders=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      if(!isIntersecting)continue;
      loaders.unobserve(target);
      loadWorld(target).catch(()=>{ /* The artwork remains visible if WebGL is unavailable. */ });
    }
  });
  gallery.querySelectorAll('[data-portal-watch],[data-portal-flacon]')
    .forEach(target=>loaders.observe(target));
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
