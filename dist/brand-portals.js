(async function mountBrandPortals() {
  const gallery = document.querySelector('.portal-gallery');
  if (!gallery) return;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (n,min=0,max=1) => Math.min(max,Math.max(min,n));
  const smooth = n => { const t=clamp(n); return t*t*(3-2*t); };
  const portals = [...gallery.querySelectorAll('.brand-portal')].map(element=>({
    element, scene:element.querySelector('.portal-scene'), start:0, height:0, progress:0,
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
      portalStyle.setProperty('--zoom',(1+1.65*eased).toFixed(4));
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
  gallery.querySelectorAll('[data-portal-watch],[data-portal-flacon],.portal-drape')
    .forEach(target=>loaders.observe(target));
  async function loadWorld(target) {
    if(target.hasAttribute('data-portal-watch')){
      const program=document.createElement('script');
      program.textContent=await loadPreviewRuntime();
      document.body.append(program);
    }else{
      await loadPreviewRuntime();
      if(target.hasAttribute('data-portal-flacon'))mountFragrancePreview(target,target.parentElement,{orbit:true});
      else mountLinen(target);
    }
  }

  function mountLinen(mount) {
    const T=window.THREE;
    const portal=mount.closest('.brand-portal');
    const sceneState=portals.find(item=>item.element===portal);
    const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'});
    const camera=new T.PerspectiveCamera(37,1,.1,40);
    camera.position.set(0,0,7.8);
    const scene=new T.Scene();
    const label=document.createElement('canvas');
    label.width=512;
    label.height=192;
    const ink=label.getContext('2d');
    ink.fillStyle='#d9c9b4'; ink.fillRect(0,0,512,192);
    ink.strokeStyle='#725c4c'; ink.lineWidth=3; ink.setLineDash([5,4]);
    ink.strokeRect(15,15,482,162);
    ink.fillStyle='#493c32'; ink.font='italic 105px Georgia'; ink.textAlign='center';
    ink.fillText('lysse',256,132);
    const labelTexture=new T.CanvasTexture(label);
    labelTexture.colorSpace=T.SRGBColorSpace;
    labelTexture.anisotropy=renderer.capabilities.getMaxAnisotropy();
    const vector=new T.Vector2();
    const pointer=new T.Vector2();
    const uniforms={
      tick:{value:0}, cursor:{value:vector}, sweep:{value:0}, badge:{value:labelTexture},
      linen:{value:new T.Color('#EDE6DA')}, slate:{value:new T.Color('#334454')},
      terracotta:{value:new T.Color('#B85A3A')},
    };
    const cloth=new T.ShaderMaterial({
      uniforms, side:T.DoubleSide,
      vertexShader:`
        uniform float tick, sweep;
        uniform vec2 cursor;
        varying vec2 weave;
        varying vec3 clothNormal;
        float fold(vec2 p){
          float hang=clamp((2.35-p.y)/4.7,0.,1.);
          float breeze=sin(p.x*2.7+p.y*1.9-tick*1.45)*(.08+.19*hang);
          float drape=sin(p.x*5.1+p.y*.66 + .5*sin(p.y*1.6))* (.14+.21*hang);
          float touch=sin(p.y*4.7-p.x*3.8-tick*2.9)*
            exp(-.62*length(p-cursor*vec2(2.6,2.2)))*length(cursor)*.12;
          return drape+breeze+touch+sweep*sin(p.y*2.6+p.x*2.1)*.16;
        }
        void main(){
          weave=uv;
          vec3 p=position;
          float z=fold(p.xy);
          p.z+=z;
          p.x+=.15*sin(p.y*.84)+.09*sin(tick*.7+p.y)*uv.y;
          p.y-=.15*cos(p.x*.72);
          clothNormal=normalize(vec3(z-fold(position.xy+vec2(.014,0.)),
            z-fold(position.xy+vec2(0.,.014)),.014));
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`
        uniform vec3 linen,slate,terracotta;
        uniform sampler2D badge;
        varying vec2 weave;
        varying vec3 clothNormal;
        float thread(float phase,float grad){
          return cos(phase)* (1.-smoothstep(.45,2.8,grad));
        }
        void main(){
          vec2 uv=weave;
          vec2 yarn=uv*vec2(1120.,950.);
          vec2 antialias=fwidth(yarn);
          float warp=thread(yarn.x,antialias.x),weft=thread(yarn.y,antialias.y);
          float crossYarn=warp*weft;
          float slub=sin(uv.x*457.+1.8*sin(uv.y*113.))+sin(uv.y*418.+1.2*sin(uv.x*79.));
          vec3 n=normalize(clothNormal+vec3(.09*warp,.09*weft,0.));
          vec3 sun=normalize(vec3(-.61,.58,.71));
          float direct=max(0.,dot(n,sun));
          float reflection=pow(max(0.,dot(reflect(-sun,n),vec3(0.,0.,1.))),9.);
          float offset=uv.x+.045*sin(uv.y*7.1);
          vec3 dye=mix(linen,slate,smoothstep(.37,.383,offset));
          dye=mix(dye,terracotta,smoothstep(.79,.804,offset));
          vec2 labelUV=(uv-vec2(.445,.28))/vec2(.255,.12);
          if(all(greaterThan(labelUV,vec2(0.)))&&all(lessThan(labelUV,vec2(1.)))){
            dye=texture2D(badge,labelUV).rgb;
          }
          float sideLight=mix(.7,1.,smoothstep(.14,.62,uv.x+uv.y*.38));
          float selvage=.89+.11*smoothstep(.002,.022,min(uv.x,1.-uv.x));
          vec3 color=dye*(.61+.55*direct+.09*crossYarn+.025*slub)*sideLight*selvage+reflection*.018;
          gl_FragColor=vec4(color,1.);
          #include <colorspace_fragment>
        }`,
    });
    const sheet=new T.Mesh(new T.PlaneGeometry(5.6,4.72,120,120),cloth);
    sheet.rotation.set(-.1,-.09,.095);
    scene.add(sheet);
    let time=0, previous=0, request=0, inView=false, lost=false;
    const gesture=(event)=>{
      if(event.pointerType==='touch')return;
      const box=mount.getBoundingClientRect();
      pointer.set((event.clientX-box.left)/box.width*2-1,1-(event.clientY-box.top)/box.height*2);
    };
    mount.addEventListener('pointermove',gesture,{passive:true});
    mount.addEventListener('pointerleave',()=>pointer.set(0,0));
    function render(now) {
      request=0;
      if(!inView||lost||document.hidden)return;
      const moving=choreographed()&&portal.hasAttribute('data-portal-active');
      if(moving){
        time+=previous?Math.min(.05,(now-previous)/1000):.016;
        vector.lerp(pointer,.08);
      }
      previous=moving?now:0;
      uniforms.tick.value=time;
      uniforms.sweep.value=sceneState.progress;
      renderer.render(scene,camera);
      mount.dataset.ready='';
      if(moving)request=requestAnimationFrame(render);
    }
    function sync() {
      cancelAnimationFrame(request);
      previous=0;
      request=inView&&!lost&&!document.hidden?requestAnimationFrame(render):0;
    }
    function fit() {
      const w=mount.clientWidth,h=mount.clientHeight;
      if(!w||!h||lost)return;
      camera.aspect=w/h;
      camera.position.z=Math.max(7.15,5.72/camera.aspect);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
      renderer.setSize(w,h,false);
      sync();
    }
    mount.append(renderer.domElement);
    renderer.compile(scene,camera);
    const observer=new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;sync();});
    observer.observe(mount);
    new ResizeObserver(fit).observe(mount);
    document.addEventListener('brand-portal-visibility',sync);
    document.addEventListener('visibilitychange',sync);
    document.addEventListener('studio-motion',sync);
    reduced.addEventListener('change',sync);
    renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true;delete mount.dataset.ready;sync();});
    renderer.domElement.addEventListener('webglcontextrestored',()=>{lost=false;fit();});
    fit();
  }
})();
