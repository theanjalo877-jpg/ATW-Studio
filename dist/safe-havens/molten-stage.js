const safeHavensScroll = (() => {
  const ports = new WeakMap();
  const clamp = n => Math.min(1,Math.max(0,n));
  function viewportFor(element){
    if(!ports.has(element)){
      let parent=element.parentElement;
      while(parent&&parent!==document.body&&!/^(auto|scroll)$/.test(getComputedStyle(parent).overflowY)){
        parent=parent.parentElement;
      }
      ports.set(element,parent===document.body?null:parent);
    }
    const port=ports.get(element);
    const rect=port?.getBoundingClientRect();
    return rect?{top:rect.top,height:port.clientHeight,scroll:port.scrollTop}:
      {top:0,height:innerHeight,scroll:Math.max(window.scrollY,document.documentElement.scrollTop,document.body.scrollTop)};
  }
  function measure(element,through=false){
    const view=viewportFor(element);
    const box=element.getBoundingClientRect();
    const top=box.top-view.top;
    const span=Math.max(1,through?box.height+view.height:box.height-view.height);
    return {top,bottom:top+box.height,height:view.height,scroll:view.scroll,
      progress:clamp(((through?view.height:0)-top)/span)};
  }
  return {measure};
})();

(async function mountMoltenStage() {
  const thumbnail = document.getElementById('safe-crucible-preview');
  const canvas = thumbnail || document.getElementById('molten-stage');
  if (!canvas) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const context = canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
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
  const renderer = new T.WebGLRenderer({canvas,context,alpha:true,antialias:true});
  renderer.outputColorSpace = T.SRGBColorSpace;
  const debugRenderer=context.getExtension('WEBGL_debug_renderer_info');
  const software=debugRenderer&&/swiftshader|llvmpipe|software/i.test(context.getParameter(debugRenderer.UNMASKED_RENDERER_WEBGL));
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

  const rock = new T.MeshPhysicalMaterial({color:0x141b21,roughness:.39,clearcoat:.48,flatShading:true});
  const gold = new T.MeshPhysicalMaterial({color:0xf5b841,metalness:1,roughness:.14,clearcoat:1});
  const teal = new T.MeshPhysicalMaterial({color:0x14b8a6,metalness:.34,roughness:.16,
    clearcoat:1,transparent:true,opacity:.82,depthWrite:false,ior:1.55});
  const copper = new T.MeshPhysicalMaterial({color:0xc87d4b,metalness:.84,roughness:.24,clearcoat:.42});
  const silver = new T.MeshPhysicalMaterial({color:0xd5e2e7,metalness:.91,roughness:.2});
  const sulphur = new T.MeshPhysicalMaterial({color:0xd6aa44,metalness:.3,roughness:.43});
  const glow = new T.MeshBasicMaterial({color:0xffd38a,transparent:true,opacity:.65});
  const groups = Array.from({length:4},()=>new T.Group());
  groups.forEach(group=>scene.add(group));

  // Broad studio reflections articulate polished faces and narrow milled bevels.
  const reflectionRoom=new T.Scene();
  reflectionRoom.background=new T.Color(0x65513a);
  const reflectors=[
    [[-3,3,3],[6,2],0xffdfaf],[[4,1,0],[1.1,5],0xecf4ff],
    [[0,4,-4],[5,1.4],0x70e8dd],[[1,-3,2],[3,2],0x715136],
    [[0,4,1],[7,4],0xffe9bd],
  ];
  for(const [position,extent,color] of reflectors){
    const panel=new T.Mesh(new T.PlaneGeometry(...extent),new T.MeshBasicMaterial({color,side:T.DoubleSide}));
    panel.position.set(...position);panel.lookAt(0,0,0);reflectionRoom.add(panel);
  }
  const pmrem=new T.PMREMGenerator(renderer);
  const environment=pmrem.fromScene(reflectionRoom,.12);
  scene.environment=environment.texture;
  pmrem.dispose();
  reflectionRoom.children.forEach(panel=>{panel.geometry.dispose();panel.material.dispose();});

  function place(group,shape,material,x,y,z,sx=1,sy=1,sz=1) {
    const mesh=new T.Mesh(shape,material);
    mesh.position.set(x,y,z);
    mesh.scale.set(sx,sy,sz);
    group.add(mesh);
    return mesh;
  }

  function fractured(shape,amount){
    const position=shape.attributes.position;
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
      const deformation=1+amount*Math.sin(29*x+15*z)*Math.cos(19*y-11*z);
      position.setXYZ(i,x*deformation,y*deformation,z*deformation);
    }
    shape.computeVertexNormals();
    return shape;
  }
  const ore=fractured(new T.IcosahedronGeometry(1,2),.23);
  const slate=fractured(new T.DodecahedronGeometry(1,1),.19);
  const crystal=fractured(new T.CylinderGeometry(.055,.42,1.72,6),.26);
  const slab=new T.Shape();
  [[-1.17,-.51],[1.17,-.51],[1.17,.51],[-1.17,.51],[-1.17,-.51]].forEach(([x,y],i)=>i?slab.lineTo(x,y):slab.moveTo(x,y));
  const ingot=new T.ExtrudeGeometry(slab,{depth:.24,bevelSize:.09,bevelThickness:.09,bevelSegments:3});
  const stamp=document.createElement('canvas');
  stamp.width=768;stamp.height=320;
  const ink=stamp.getContext('2d');
  ink.textAlign='center';ink.fillStyle='#88501b';ink.font='600 62px Georgia';
  ink.fillText('999.9 FINE GOLD',384,167);
  ink.font='30px Georgia';ink.fillText('24K',384,230);
  ink.strokeStyle='#9d632d';ink.lineWidth=2;ink.strokeRect(30,32,708,256);
  const lettering=new T.CanvasTexture(stamp);
  lettering.colorSpace=T.SRGBColorSpace;
  lettering.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const stampMaterial=new T.MeshStandardMaterial({map:lettering,transparent:true,alphaTest:.06,
    roughness:.29,metalness:.62,bumpMap:lettering,bumpScale:.026,polygonOffset:true,polygonOffsetFactor:-3});
  const stampPlane=new T.PlaneGeometry(2.21,.94);

  function bullion(parent,x,y,z,yaw=0,size=1){
    const mount=new T.Group();
    mount.position.set(x,y,z);mount.rotation.y=yaw;mount.scale.setScalar(size);
    parent.add(mount);
    const cast=place(mount,ingot,gold,0,0,0);
    cast.rotation.x=-Math.PI/2;
    const mark=place(mount,stampPlane,stampMaterial,0,.332,0);
    mark.rotation.x=-Math.PI/2;
    return mount;
  }

  function cluster(parent,x,y,z,material,scale=1){
    const batch=new T.Group();
    batch.position.set(x,y,z);batch.scale.setScalar(scale);parent.add(batch);
    for(let i=0;i<5;i++){
      const shard=place(batch,crystal,material,Math.sin(i*2.4)*.4,.1+(i%3)*.12,Math.cos(i*2.4)*.3,
        .65+(i%2)*.24,.45+(i%3)*.17,.75);
      shard.rotation.set(Math.sin(i)*.65,i*.47,Math.cos(i)*.38);
    }
    return batch;
  }

  const sparks = new T.BufferGeometry();
  const positions = new Float32Array(80*3);
  sparks.setAttribute('position',new T.BufferAttribute(positions,3));
  const particles=new T.Points(sparks,new T.PointsMaterial({color:0xffcf7b,size:.034,transparent:true,
    opacity:.75,depthWrite:false,blending:T.AdditiveBlending}));
  particles.frustumCulled=false;
  scene.add(particles);

  if(thumbnail){
    place(groups[0],slate,rock,0,-.72,0,2.4,.52,1.45).rotation.y=.35;
    bullion(groups[0],-.52,-.24,.1,-.41,1.04);
    cluster(groups[0],1.22,-.17,-.29,teal,.92);
    for(let i=0;i<8;i++)place(groups[0],ore,copper,Math.sin(i*3.1)*1.6,-.36,Math.cos(i*2.3)*.9,.12,.09,.12);
  }else{
    for(let i=0;i<17;i++){
      const angle=i*2.399;
      const radius=1.7+(i%4)*.46;
      const x=Math.cos(angle)*radius,y=Math.sin(angle)*radius*.68;
      place(groups[0],slate,rock,x,y,-.65-(i%3)*.66,1.2,.72,1.1).rotation.set(i*.57,angle,.3);
      place(groups[0],ore,gold,x*.83,y*.87,.15-(i%3)*.48,.54,.42,.48).rotation.y=angle;
    }
    cluster(groups[0],-1.8,-1.05,.4,teal,1.05);
    cluster(groups[0],1.55,-.72,.3,teal,1.37);
    for(let i=0;i<4;i++){
      const item=bullion(groups[1],(i%2-.5)*2,(i-1.5)*.52,-i*.42,(i%2?1:-1)*.54,.77);
      item.rotation.z=(i%2?1:-1)*.19;
    }
    for(let i=0;i<3;i++){
      const balance=place(groups[1],new T.TorusGeometry(1.32+i*.3,.019,8,80),i===1?silver:gold,0,0,-.5-i*.44);
      balance.rotation.set(.39+i*.23,-.38+i*.3,.13);
    }
    const copperCell=new T.BoxGeometry(.67,.67,.67);
    for(let i=0;i<13;i++){
      const angle=i*2.399,r=.65+(i%5)*.42;
      const x=Math.cos(angle)*r,y=Math.sin(angle)*r*.64,z=-.7+(i%4)*.44;
      const cell=place(groups[2],i%3===0?copperCell:i%3===1?crystal:ore,[copper,silver,sulphur][i%3],x,y,z,.83,.86,.83);
      cell.rotation.set(i*.75,angle,i*.13);
    }
    cluster(groups[2],1.48,-.76,.5,teal,.83);
    cluster(groups[2],-1.47,-.94,.3,sulphur,.72);
  }
  const ring=place(groups[3],new T.TorusGeometry(1,.17,20,88),gold,0,0,0);
  const halo=place(groups[3],new T.TorusGeometry(1.36,.014,8,88),glow,0,0,-.45);

  if (thumbnail) {
    for(const group of groups.slice(1)) group.visible=false;
    camera.position.set(0,2.6,6.2);
    camera.lookAt(0,.08,0);

    let visible=false, frame=0, pointerX=0,pointerY=0,x=0,y=0;
    function schedule() { if(visible&&!frame&&!document.hidden) frame=requestAnimationFrame(drawThumbnail); }
    function drawThumbnail(now) {
      frame=0;
      if(!visible||document.hidden)return;
      const motion=!reduced.matches;
      x+=(pointerX-x)*.08; y+=(pointerY-y)*.08;
      camera.position.x=motion?x*.5:0;
      camera.position.y=2.6+(motion?y*.38:0);
      groups[0].rotation.y=motion?x*.14:0;
      key.position.x=-4+x*2;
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
      renderer.setPixelRatio(Math.min(devicePixelRatio||1,innerWidth<=768?1.75:2.25,Math.sqrt((software?420000:2000000)/(w*h))));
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

  const opening=document.querySelector('.opening');
  const lanes=[...document.querySelectorAll('.scene-track,.chapter')].map(element=>({
    element,phase:Number(element.querySelector('.chapter-scene')?.dataset.phase ??
      ({crucible:0,pour:1,ingot:2,ring:3,references:3})[element.id] ?? 0),
  }));
  const clamp=n=>Math.min(1,Math.max(0,n));
  const collateral=place(groups[3],new T.CylinderGeometry(.34,.34,1,24),gold,0,-.48,.18);
  const ceiling=place(groups[3],new T.TorusGeometry(.55,.02,8,64),new T.MeshBasicMaterial({color:0x14b8a6}),0,.48,.18);
  ceiling.rotation.x=-Math.PI/2;
  let frame=0, phase=-1, progress=0, lastTime=0, time=0, stress=.5, limit=.75, column=0;
  let width=0,height=0,pointerX=0,pointerY=0,yaw=0,pitch=0,lastTrack,orbitX=0,cameraZ=14,lastPaint=-Infinity;
  document.addEventListener('pointermove',event=>{
    if(event.pointerType!=='mouse')return;
    pointerX=event.clientX/innerWidth*2-1;
    pointerY=1-event.clientY/innerHeight*2;
    request();
  },{passive:true});
  function request() {
    if(!frame&&!document.hidden) frame=requestAnimationFrame(draw);
  }
  function draw(now) {
    frame=0;
    const readings=lanes.map(lane=>({...lane,...safeHavensScroll.measure(lane.element)}));
    const current=readings.find(item=>item.top<=item.height*.5&&item.bottom>item.height*.5) ||
      readings.reduce((nearest,item)=>Math.abs(item.top)<Math.abs(nearest.top)?item:nearest);
    const isOpening=current.element===opening.parentElement;
    const target=isOpening?current.progress:safeHavensScroll.measure(current.element,true).progress;
    const changed=lastTrack!==current.element;
    if(changed){
      phase=current.phase;
      lastTrack=current.element;
      progress=target;
    }
    const w=innerWidth,h=innerHeight;
    if(w!==width||h!==height){
      width=w;height=h;
      renderer.setPixelRatio(Math.min(devicePixelRatio||1,innerWidth<=768?1.75:2.25,Math.sqrt((software?420000:2000000)/(w*h))));
      renderer.setSize(w,h,false);
      camera.aspect=w/h;
      camera.updateProjectionMatrix();
    }
    const delta=lastTime?Math.min(65,now-lastTime):16.67;
    lastTime=now;
    const motion=!reduced.matches;
    const damping=1-.92**(delta/16.67);
    progress=motion?progress+(target-progress)*damping:target;
    if(motion)time+=delta;
    const zoom=motion?progress:0;
    const outfit=groups[phase];
    groups.forEach((group,i)=>{group.visible=i===phase;});
    outfit.scale.setScalar(1);
    outfit.position.set(w<768?0:1.55, w<768?-.55:0,0);
    yaw+=(pointerX-yaw)*.06; pitch+=(pointerY-pitch)*.06;
    outfit.rotation.y=motion?Math.sin(time*.00028)*.19+yaw*(phase===2?.24:.1):0;
    outfit.rotation.x=motion&&phase===2?pitch*.14:0;
    ring.rotation.set(.12+Math.sin(time*.00034)*.35,time*.00029,0);
    halo.scale.setScalar(1+stress*.17);
    column+=(Math.min(1.75,stress)-column)*(motion?damping:1);
    collateral.scale.y=Math.max(.02,column*1.22);
    collateral.position.y=-.65+collateral.scale.y/2;
    ceiling.position.y=-.65+limit*1.22;
    particles.position.copy(outfit.position);
    if(motion||!time){
      for(let i=0;i<80;i++){
        const p=(i*.137+time*.00031)%1;
        positions.set([Math.sin(i*2.4)*(1+p)*1.4,p*3-1.35,Math.cos(i*2.4)*(1+p)],i*3);
      }
      sparks.attributes.position.needsUpdate=true;
    }
    const desiredZ=motion?(isOpening?14-11*zoom:11.2-6.2*zoom):(w<768?10.6:9);
    cameraZ+=(desiredZ-cameraZ)*(motion?damping:1);
    const orbit=motion?((zoom-.47)*(phase===1?3.1:phase===2?2.4:1.2)+yaw*.42):0;
    orbitX+=(orbit-orbitX)*(motion?damping:1);
    camera.position.set(orbitX,1.26+pitch*.28+(motion?zoom*.47:0),cameraZ);
    const fov=(w<768?51:38)-(motion?zoom*3:0);
    if(Math.abs(camera.fov-fov)>.01){camera.fov=fov;camera.updateProjectionMatrix();}
    camera.lookAt(w<768?0:.14,outfit.position.y*.5,0);
    if(isOpening){
      opening.style.setProperty('--hero-depth',zoom);
      opening.style.setProperty('--price-fill',(motion?Math.min(1,zoom*1.6)*100:100)+'%');
    }
    const moving=Math.abs(target-progress)>.001||Math.abs(desiredZ-cameraZ)>.008;
    const interval=software?66:current.element.classList.contains('scene-track')||moving?15:40;
    if(changed||!motion||now-lastPaint>=interval){
      renderer.render(scene,camera);
      lastPaint=now;
    }
    if(motion)request();
  }
  addEventListener('scroll',request,{passive:true,capture:true});
  addEventListener('resize',request,{passive:true});
  document.addEventListener('visibilitychange',()=>{
    lastTime=0;
    if(document.hidden){cancelAnimationFrame(frame);frame=0;}else request();
  });
  document.addEventListener('safe-havens-stress',event=>{stress=event.detail.stressed;limit=event.detail.cap;request();});
  reduced.addEventListener('change',request);
  canvas.dataset.renderer='webgl';
  request();
})().catch(()=>{});
