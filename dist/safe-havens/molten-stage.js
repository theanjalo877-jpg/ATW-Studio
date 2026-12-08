(async function mountMoltenStage() {
  const thumbnail = document.getElementById('safe-crucible-preview');
  const canvas = thumbnail || document.getElementById('molten-stage');
  if (!canvas) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const context = canvas.getContext('webgl2',{alpha:true,antialias:false,powerPreference:'low-power'});
  if (!context) return;
  if (thumbnail) await new Promise(resolve=>{
    const observer = new IntersectionObserver(([entry])=>{
      if (entry.isIntersecting) {observer.disconnect();resolve();}
    });
    observer.observe(canvas);
  });
  if (!window.THREE) {
    const embedded = document.getElementById('safe-havens-three') || document.getElementById('three-runtime');
    if (embedded) {
      const script = document.createElement('script');
      script.textContent = embedded.textContent;
      document.head.append(script);
    } else if (typeof loadPortfolioThree === 'function') {
      await loadPortfolioThree();
    } else {
      await new Promise((resolve,reject)=>{
        const script = document.createElement('script');
        script.src='https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js';
        script.onload=resolve;
        script.onerror=reject;
        document.head.append(script);
      });
    }
  }
  const T = window.THREE;
  document.dispatchEvent(new Event('safe-havens-three-ready'));
  const renderer = new T.WebGLRenderer({canvas,context,alpha:true,antialias:false});
  renderer.outputColorSpace = T.SRGBColorSpace;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(38,1,.1,60);
  camera.position.set(0,1.6,8);
  camera.lookAt(0,0,0);
  scene.add(new T.HemisphereLight(0xffdfaf,0x211407,2.1));
  const key = new T.DirectionalLight(0xffbd59,4);
  key.position.set(-4,5,7);
  const rim = new T.DirectionalLight(0x14b8a6,2.1);
  rim.position.set(4,2,-3);
  scene.add(key,rim);

  const rock = new T.MeshStandardMaterial({color:0x23160f,roughness:.84,flatShading:true});
  const gold = new T.MeshStandardMaterial({color:0xf5b841,roughness:.27,metalness:.59});
  const lava = new T.MeshStandardMaterial({color:0xffbd56,emissive:0xff7819,emissiveIntensity:1.5,roughness:.33});
  const ore = new T.IcosahedronGeometry(1,0);
  const groups = Array.from({length:5},()=>new T.Group());
  groups.forEach(group=>scene.add(group));

  function place(group,shape,material,x,y,z,sx=1,sy=1,sz=1) {
    const mesh = new T.Mesh(shape,material);
    mesh.position.set(x,y,z);
    mesh.scale.set(sx,sy,sz);
    group.add(mesh);
    return mesh;
  }

  const bowlProfile = [[0,-.62],[.91,-.62],[1.18,-.4],[1.34,.05],[1.31,.11],[1.18,.08],[.94,-.34],[0,-.4]];
  place(groups[0],new T.LatheGeometry(bowlProfile.map(([x,y])=>new T.Vector2(x,y)),24),rock,0,-.25,0);
  place(groups[0],new T.CylinderGeometry(1.07,1.04,.04,24),lava,0,-.42,0);
  for(let i=0;i<13;i++) {
    const nugget=place(groups[0],ore,gold,Math.sin(i*2.39)*.9,-.31+Math.cos(i)*.14,Math.cos(i*2.39)*.9,.32,.23,.28);
    nugget.rotation.set(i,i*.72,i*.34);
  }

  place(groups[1],new T.BoxGeometry(2.5,.32,1.35),rock,0,-.65,0);
  const pool = place(groups[1],new T.CylinderGeometry(.62,.62,.05,40),lava,0,-.45,0,1.6,1,.8);
  const stream = new T.TubeGeometry(new T.CatmullRomCurve3([
    new T.Vector3(.3,2.2,0),new T.Vector3(.12,1.5,0),new T.Vector3(.23,.55,.02),new T.Vector3(0,-.44,0),
  ]),32,.08,8,false);
  place(groups[1],stream,lava,0,0,0);
  const sparks = new T.BufferGeometry();
  const positions = new Float32Array(80*3);
  sparks.setAttribute('position',new T.BufferAttribute(positions,3));
  groups[1].add(new T.Points(sparks,new T.PointsMaterial({color:0xffce73,size:.035,transparent:true,opacity:.76,depthWrite:false})));

  const outline = new T.Shape();
  outline.moveTo(-1.24,-.58);
  for(const [x,y] of [[1.24,-.58],[1.12,.58],[-1.12,.58],[-1.24,-.58]]) outline.lineTo(x,y);
  const cast = place(groups[2],new T.ExtrudeGeometry(outline,{depth:.24,bevelEnabled:true,bevelSize:.1,bevelThickness:.08,bevelSegments:2}),gold,0,-.2,0);
  cast.rotation.x=-.78;
  for(let i=0;i<8;i++) {
    const curve=new T.CatmullRomCurve3([new T.Vector3(-4,-.4+i*.15,-1),new T.Vector3(-1,.5+i*.09,-1.2),new T.Vector3(1,-.3+i*.16,-1),new T.Vector3(4,.45+i*.13,-2)]);
    groups[2].add(new T.Line(new T.BufferGeometry().setFromPoints(curve.getPoints(26)),
      new T.LineBasicMaterial({color:[0xd8a657,0xc87d4b,0x14b8a6][i%3],transparent:true,opacity:.54})));
  }
  const ring=place(groups[3],new T.TorusGeometry(1,.17,16,64),gold,0,0,0);
  const halo=place(groups[3],new T.TorusGeometry(1.36,.014,6,80),lava,0,0,-.45);
  for(let i=0;i<9;i++) place(groups[4],new T.BoxGeometry(5.5,.012,.01),lava,0,(i-4)*.18,-1);

  if (thumbnail) {
    const slate = place(scene,new T.BoxGeometry(4.6,.33,2.6),rock,0,-.82,0);
    slate.rotation.y=.12;
    groups[0].position.set(-.92,.08,.02);
    groups[0].scale.setScalar(.76);
    groups[0].rotation.z=.23;
    groups[1].position.set(.65,-.18,.14);
    groups[1].scale.setScalar(.64);
    groups[2].position.set(.72,-.36,.45);
    groups[2].scale.setScalar(.63);
    for(const child of groups[2].children) if(child!==cast) child.visible=false;
    for(const child of groups[1].children) if(child.material===rock) child.visible=false;
    groups[3].visible=groups[4].visible=false;
    camera.position.set(0,1.6,6.7);
    camera.lookAt(0,.08,0);

    let visible=false, frame=0, pointerX=0,pointerY=0,x=0,y=0;
    function schedule() { if(visible&&!frame&&!document.hidden) frame=requestAnimationFrame(drawThumbnail); }
    function drawThumbnail(now) {
      frame=0;
      if(!visible||document.hidden)return;
      const motion=!reduced.matches;
      x+=(pointerX-x)*.08; y+=(pointerY-y)*.08;
      camera.position.x=motion?x*.5:0;
      camera.position.y=1.6+(motion?y*.28:0);
      camera.lookAt(0,.08,0);
      const clock=motion?now:0;
      for(let i=0;i<80;i++){
        const p=(i*.137+clock*.00043)%1;
        positions.set([Math.sin(i*2.4)*p,1.6*p-.45,Math.cos(i*2.4)*p*.7],i*3);
      }
      sparks.attributes.position.needsUpdate=true;
      renderer.render(scene,camera);
      if(motion)schedule();
    }
    new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      if(!visible){cancelAnimationFrame(frame);frame=0;}else schedule();
    }).observe(canvas);
    new ResizeObserver(()=>{
      const {clientWidth:w,clientHeight:h}=canvas;
      if(!w||!h)return;
      renderer.setPixelRatio(Math.min(devicePixelRatio||1,2.25,1000/w));
      renderer.setSize(w,h,false);
      camera.aspect=w/h;
      camera.updateProjectionMatrix();
      schedule();
    }).observe(canvas);
    canvas.addEventListener('pointermove',event=>{
      const box=canvas.getBoundingClientRect();
      pointerX=(event.clientX-box.left)/box.width*2-1;
      pointerY=1-(event.clientY-box.top)/box.height*2;
    },{passive:true});
    canvas.addEventListener('pointerleave',()=>{pointerX=pointerY=0;});
    document.addEventListener('visibilitychange',schedule);
    reduced.addEventListener('change',schedule);
    canvas.dataset.renderer='webgl';
    return;
  }

  const chapters=[...document.querySelectorAll('.chapter')];
  const opening=document.querySelector('.opening');
  const cut=[0,.20,.45,.70,.90,1];
  const clamp=n=>Math.min(1,Math.max(0,n));
  let positionsY=[], frame=0, progress, lastTime, time=0, stress=.5;
  function request() {
    if(!frame&&!document.hidden) frame=requestAnimationFrame(draw);
  }
  function size() {
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,2.25,2100/innerWidth,1400/innerHeight));
    renderer.setSize(innerWidth,innerHeight,false);
    camera.aspect=innerWidth/innerHeight;
    camera.updateProjectionMatrix();
    positionsY=chapters.map(section=>section.getBoundingClientRect().top+scrollY-innerHeight*.42);
    positionsY[0]=0;
    positionsY.push(Math.max(positionsY.at(-1)+1,document.documentElement.scrollHeight-innerHeight));
    request();
  }
  function draw(now) {
    frame=0;
    const index=positionsY.slice(1).findIndex(boundary=>scrollY<boundary);
    const current=index<0?4:index;
    const target=cut[current]+(cut[current+1]-cut[current])*clamp(
      (scrollY-positionsY[current])/Math.max(1,positionsY[current+1]-positionsY[current]));
    const delta=lastTime?Math.min(65,now-lastTime):16.67;
    lastTime=now;
    progress=reduced.matches||progress===undefined?target:progress+(target-progress)*(1-.94**(delta/16.67));
    if(!reduced.matches) time+=delta;
    const phase=Math.max(0,cut.findLastIndex(value=>value<=progress&&value<1));
    const local=(progress-cut[phase])/(cut[phase+1]-cut[phase]);
    for(let i=0;i<groups.length;i++){
      const group=groups[i];
      const outgoing=i===phase&&local>.88&&i<4;
      const incoming=i===phase+1&&local>.88;
      group.visible=i===phase||incoming;
      const blend=clamp((local-.88)/.12);
      group.scale.setScalar(outgoing?1-.32*blend:incoming?.68+.32*blend:1);
      group.position.set((innerWidth<768?.5:1.45)+(incoming?3.5*(1-blend):outgoing?-3.5*blend:0),0,0);
      group.rotation.y=Math.sin(time*.00028)*.32;
    }
    pool.scale.set(1.6+Math.sin(time*.003)*.08,1,.8);
    ring.rotation.set(.12+Math.sin(time*.00034)*.35,time*.00029,0);
    halo.scale.setScalar(1+stress*.17);
    if(groups[1].visible){
      for(let i=0;i<80;i++){
        const p=(i*.137+time*.00047)%1;
        positions.set([Math.sin(i*2.4)*p*.9,p*1.7-.45,Math.cos(i*2.4)*p*.7],i*3);
      }
      sparks.attributes.position.needsUpdate=true;
    }
    opening.style.setProperty('--price-progress',clamp(progress/.20));
    camera.position.z=8-progress*1.1;
    renderer.render(scene,camera);
    if(!reduced.matches) request();
  }
  addEventListener('scroll',request,{passive:true});
  addEventListener('resize',size,{passive:true});
  document.addEventListener('visibilitychange',()=>{
    lastTime=0;
    if(document.hidden){cancelAnimationFrame(frame);frame=0;}else request();
  });
  document.addEventListener('safe-havens-stress',event=>{stress=Math.min(1,event.detail.ratio/1.4);request();});
  reduced.addEventListener('change',request);
  new ResizeObserver(size).observe(document.body);
  size();
  canvas.dataset.renderer='webgl';
})().catch(()=>{});
