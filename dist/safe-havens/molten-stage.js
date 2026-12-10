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
  // One damped requestAnimationFrame loop drives every scroll-linked layer on the page.
  const tasks=new Set();
  let frame=0,last=0;
  function loop(now){
    frame=0;
    if(document.hidden){last=0;return;}
    const dt=last?Math.min(.05,(now-last)/1000):1/60;
    last=now;
    let again=false;
    for(const task of tasks)again=task(now,dt)||again;
    if(again)frame=requestAnimationFrame(loop);else last=0;
  }
  function wake(){if(!frame&&!document.hidden&&tasks.size)frame=requestAnimationFrame(loop);}
  function add(task){tasks.add(task);wake();}
  addEventListener('scroll',wake,{passive:true,capture:true});
  addEventListener('resize',wake,{passive:true});
  document.addEventListener('visibilitychange',()=>{last=0;wake();});
  return {measure,add,wake};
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

  // Scroll journey: five acts staged along the camera's z axis, flown through as the dossier is read.
  groups.forEach(group=>{group.visible=false;});
  particles.visible=false;
  async function stageData(){
    try{
      const embedded=document.getElementById('safe-havens-data');
      if(embedded)return JSON.parse(embedded.textContent);
      const response=await fetch('safe_havens_data.json');
      return response.ok?await response.json():null;
    }catch{return null;}
  }
  const data=await stageData();
  const observed=data?.observed_and_estimated;
  const clamp=n=>Math.min(1,Math.max(0,n));
  const lerp=(a,b,t)=>a+(b-a)*t;
  const ease=t=>t*t*(3-2*t);
  const fmt=(n,d=1)=>new Intl.NumberFormat('en-GB',{minimumFractionDigits:d,maximumFractionDigits:d}).format(n);
  const rupee=n=>'₹'+new Intl.NumberFormat('en-IN',{maximumFractionDigits:0}).format(n);
  const pct=(n,d=2)=>(n>0?'+':n<0?'−':'')+fmt(Math.abs(n),d)+'%';
  const quarter=p=>p.replace(/(\d{4})-Q(\d)/,'Q$2 $1');
  const anisotropy=renderer.capabilities.getMaxAnisotropy();
  const STEP=18, station=k=>-k*STEP;
  scene.fog=new T.FogExp2(0x070605,.04);

  function seeded(seed){
    return()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);
      t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
  }
  const mono='"IBM Plex Mono", ui-monospace, monospace', serif='"Cormorant Garamond", Georgia, serif';
  // Crisp canvas plaques: kicker, headline and an optional detail line.
  function plaque(kicker,headline,detail='',accent='#f5b841',width=1.75){
    const board=document.createElement('canvas');board.width=1024;board.height=288;
    const ink=board.getContext('2d');
    const texture=new T.CanvasTexture(board);
    texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=anisotropy;
    const sprite=new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false,depthTest:false,fog:false}));
    sprite.center.set(.5,.5);sprite.scale.set(width,width*288/1024,1);sprite.renderOrder=10;
    function paint(k=kicker,h=headline,d=detail){
      kicker=k;headline=h;detail=d;
      ink.clearRect(0,0,1024,288);
      let size=76;
      ink.font=`600 ${size}px ${serif}`;
      while(ink.measureText(h).width>930&&size>40){size-=2;ink.font=`600 ${size}px ${serif}`;}
      const hw=ink.measureText(h).width;
      ink.font=`500 30px ${mono}`;const kw=ink.measureText(k.toUpperCase()).width*1.08;
      ink.font=`400 30px ${mono}`;const dw=d?ink.measureText(d).width:0;
      const panel=Math.min(1024,Math.max(kw,hw,dw)+70), tall=d?250:190, left=(1024-panel)/2;
      ink.save();ink.translate(left,0);
      const shade=ink.createLinearGradient(0,0,panel,0);
      shade.addColorStop(0,'rgba(7,6,5,.84)');shade.addColorStop(1,'rgba(7,6,5,.34)');
      ink.fillStyle=shade;ink.fillRect(0,(288-tall)/2,panel,tall);
      ink.fillStyle=accent;ink.fillRect(0,(288-tall)/2,5,tall);
      const top=(288-tall)/2;
      ink.letterSpacing='3px';ink.fillStyle=accent;ink.font=`500 30px ${mono}`;ink.fillText(k.toUpperCase(),34,top+52);
      ink.letterSpacing='0px';ink.fillStyle='#fbf4e6';ink.font=`600 ${size}px ${serif}`;ink.fillText(h,32,top+132);
      if(d){ink.fillStyle='#d9c7ad';ink.font=`400 30px ${mono}`;ink.fillText(d,34,top+208);}
      ink.restore();
      texture.needsUpdate=true;
    }
    paint();
    document.fonts?.ready.then(()=>paint());
    sprite.userData.paint=paint;
    return sprite;
  }
  const additive=(color,opacity=1)=>new T.MeshBasicMaterial({color,transparent:true,opacity,blending:T.AdditiveBlending,depthWrite:false,fog:false});

  // Act 0 · carved basalt cavern veined with molten gold and teal mineral crystals.
  function cavernMaps(){
    const random=seeded(11),w=2048,h=1024;
    const base=document.createElement('canvas');base.width=w;base.height=h;
    const stone=base.getContext('2d');
    stone.fillStyle='#0c0e11';stone.fillRect(0,0,w,h);
    for(let i=0;i<5200;i++){
      const r=3+random()**3*70,l=8+random()*24;
      stone.fillStyle=`rgba(${l+6|0},${l+8|0},${l+12|0},${.07+random()*.17})`;
      stone.beginPath();stone.ellipse(random()*w,random()*h,r*(1+random()*1.8),r,random()*Math.PI,0,Math.PI*2);stone.fill();
    }
    for(let y=0;y<h;y+=16+random()*38){stone.fillStyle=`rgba(0,0,0,${.1+random()*.2})`;stone.fillRect(0,y,w,1+random()*3);}
    const glow=document.createElement('canvas');glow.width=w;glow.height=h;
    const vein=glow.getContext('2d');vein.fillStyle='#000';vein.fillRect(0,0,w,h);
    vein.lineCap=vein.lineJoin='round';
    const strokes=[];
    for(let i=0;i<34;i++){
      let x=random()*w,y=random()*h,a=random()*Math.PI*2;const points=[[x,y]];
      for(let j=0,n=18+random()*46|0;j<n;j++){a+=(random()-.5)*.9;x+=Math.cos(a)*18;y+=Math.sin(a)*10;points.push([x,y]);}
      strokes.push([points,.7+random()*2.4]);
    }
    for(const [blur,colour,scale] of [[16,'rgba(245,184,65,.45)',3],[0,'#f5b841',1],[0,'#fff0c2',.38]]){
      vein.shadowBlur=blur;vein.shadowColor='#f5b841';vein.strokeStyle=colour;
      for(const [points,size] of strokes)for(const dx of [-w,0,w]){
        vein.lineWidth=size*scale;vein.beginPath();
        points.forEach(([x,y],i)=>i?vein.lineTo(x+dx,y):vein.moveTo(x+dx,y));vein.stroke();
      }
    }
    stone.globalCompositeOperation='screen';stone.drawImage(glow,0,0);
    return [base,glow];
  }
  const cavern=new T.Group();scene.add(cavern);
  const wallMaterial=(()=>{
    const [stoneCanvas,glowCanvas]=cavernMaps();
    const texture=(source,srgb)=>{const t=new T.CanvasTexture(source);t.wrapS=t.wrapT=T.RepeatWrapping;
      t.repeat.set(2,3);t.anisotropy=anisotropy;if(srgb)t.colorSpace=T.SRGBColorSpace;return t;};
    return new T.MeshStandardMaterial({map:texture(stoneCanvas,true),emissiveMap:texture(glowCanvas,true),emissive:0xf5b841,
      emissiveIntensity:1.25,bumpMap:texture(stoneCanvas),bumpScale:.09,roughness:.6,metalness:.28,side:T.BackSide,envMapIntensity:.55});
  })();
  {
    const shape=new T.CylinderGeometry(5.4,5.4,30,160,110,true);
    shape.rotateX(Math.PI/2);
    const position=shape.attributes.position;
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
      const a=Math.atan2(y,x);
      const ridge=1-Math.abs(Math.sin(a*5+z*.43)*Math.cos(a*3-z*.21));
      const swell=Math.sin(a*2+z*.17)*.08+Math.sin(a*9-z*.9)*.025+Math.sin(z*1.3+a*13)*.012;
      const r=1+swell+.12*ridge*ridge;
      position.setXYZ(i,x*r,y*r,z);
    }
    shape.computeVertexNormals();
    cavern.add(new T.Mesh(shape,wallMaterial));
  }
  const random=seeded(29);
  for(let i=0;i<16;i++){
    const angle=i*2.399+random()*.4,z=12-i*1.6-random()*.6,r=4.35;
    const batch=cluster(cavern,Math.cos(angle)*r,Math.sin(angle)*r,z,teal,1.1+random()*.7);
    batch.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(-Math.cos(angle),-Math.sin(angle),0));
  }
  for(let i=0;i<34;i++){
    const angle=random()*Math.PI*2,r=4.6+random()*.3;
    place(cavern,ore,gold,Math.cos(angle)*r,Math.sin(angle)*r,13-random()*27,.16+random()*.2,.12+random()*.16,.16+random()*.2)
      .rotation.set(random()*3,random()*3,0);
  }
  const formations=[];
  for(let i=0;i<12;i++){
    const side=i%2?1:-1,z=7-i*1.45;
    const mount=new T.Group();
    mount.position.set(side*(1.45+random()*1.2),(random()-.5)*2.6,z);
    place(mount,slate,rock,0,0,0,.55+random()*.4,.42+random()*.3,.5+random()*.4).rotation.set(random()*3,random()*3,random()*3);
    if(i%3===0)place(mount,ore,gold,.18*side,.2,.24,.16,.12,.16);
    cavern.add(mount);
    formations.push({mount,base:mount.position.clone(),spin:(random()-.5)*.6});
  }
  const lantern=new T.PointLight(0xffc06a,16,15,1.6);
  const tealLight=new T.PointLight(0x14b8a6,9,13,1.8);
  scene.add(lantern,tealLight);

  const acts=[];
  function act(k,side){
    const group=new T.Group();group.position.z=station(k);scene.add(group);
    const entry={group,k,side,labels:[],tick:()=>{}};acts.push(entry);return entry;
  }
  function label(entry,sprite,x,y,z=0){sprite.position.set(x,y,z);sprite.scale.multiplyScalar(1.4);entry.group.add(sprite);entry.labels.push(sprite);return sprite;}

  // Act I · a cast 24k bar suspended in price-shock rings.
  const one=act(1,-1);
  {
    const bar=bullion(one.group,0,0,0,0,1.15);
    bar.rotation.x=.62;
    const tilt=Math.PI/2-.42;
    const waves=[0,1,2,3].map(i=>{
      const wave=new T.Mesh(new T.TorusGeometry(1,.011,6,180),additive(i%2?0x14b8a6:0xf5b841,0));
      wave.rotation.x=tilt;one.group.add(wave);return wave;
    });
    const peakRing=new T.Mesh(new T.TorusGeometry(2.3,.02,8,200),additive(0xf5b841,.75));
    peakRing.rotation.x=tilt;peakRing.position.y=.62;
    const dipRing=new T.Mesh(new T.TorusGeometry(2.02,.02,8,200),additive(0x14b8a6,.75));
    dipRing.rotation.x=tilt;dipRing.position.y=-.4;
    one.group.add(peakRing,dipRing);
    const prices=observed?.gold_quarterly_price;
    if(prices?.length){
      const peak=prices.reduce((a,b)=>b.value>a.value?b:a),latest=prices.at(-1);
      label(one,plaque('LBMA PM peak · '+quarter(peak.period),'US$'+fmt(peak.value)+'/oz','Quarterly average'),.2,1.75,.2);
      label(one,plaque(quarter(latest.period)+' · '+pct((latest.value/peak.value-1)*100)+' from peak','US$'+fmt(latest.value)+'/oz','Pullback','#14b8a6'),.2,-1.65,.4);
    }
    one.tick=t=>{
      bar.rotation.y=Math.sin(t*.4)*.38;
      bar.position.y=Math.sin(t*.8)*.06;
      waves.forEach((wave,i)=>{
        const phase=(t*.22+i/4)%1;
        wave.scale.setScalar(1+phase*3.4);
        wave.material.opacity=(1-phase)**1.6*.6;
      });
      peakRing.position.y=.62+Math.sin(t*.9)*.05;
      dipRing.position.y=-.4-Math.sin(t*.9+1)*.05;
    };
  }

  // Act II · concentric 22k bangles, orbiting coins and rupee credit pillars.
  const two=act(2,1);
  {
    const jewellery=new T.MeshPhysicalMaterial({color:0xe4a84a,metalness:1,roughness:.18,clearcoat:.7,clearcoatRoughness:.15});
    const bangles=[];
    for(let i=0;i<6;i++){
      const pivot=new T.Group();
      const radius=.6+i*.27;
      pivot.add(new T.Mesh(new T.TorusGeometry(radius,.045+.012*(i%3),20,180),jewellery));
      if(i===5)for(let j=0,bead=new T.SphereGeometry(.026,12,8);j<40;j++){
        const angle=j/40*Math.PI*2;
        place(pivot,bead,jewellery,Math.cos(angle)*(radius+.07),Math.sin(angle)*(radius+.07),0);
      }
      pivot.rotation.set(.5+i*.21,i*.37,i*.11);
      two.group.add(pivot);bangles.push({pivot,speed:(i%2?-1:1)*(.12+i*.035)});
    }
    const coinShape=new T.CylinderGeometry(.16,.16,.032,48);coinShape.rotateX(Math.PI/2);
    const coins=new T.Group();coins.rotation.x=.38;two.group.add(coins);
    for(let i=0;i<26;i++){
      const angle=i/26*Math.PI*2;
      const coin=place(coins,coinShape,gold,Math.cos(angle)*2.45,0,Math.sin(angle)*2.45);
      coin.lookAt(Math.cos(angle)*5,0,Math.sin(angle)*5);
    }
    const credit=observed?.india_credit||[];
    const series=['banks_retail_gold_jewellery','nbfc_advances_to_individuals_against_gold'].map(sector=>credit.filter(row=>row.sector===sector));
    const max=Math.max(1,...credit.map(row=>row.value));
    const pillar=new T.BoxGeometry(.17,1,.17);
    series.forEach((rows,s)=>rows.forEach((row,i)=>{
      const height=row.value/max*1.75;
      const column=place(two.group,pillar,s?copper:gold,-1+i*.5+s*.22,-2.05+height/2,1.05-s*.25,1,height,1);
      column.userData.height=height;
    }));
    const household=observed?.household_gold;
    if(household)label(two,plaque('India household gold · estimate',fmt(household.lower,0)+'–'+fmt(household.upper,0)+'t','Historical stock, not a census'),0,2.35,.2);
    const [banks,nbfc]=series;
    if(banks?.length&&nbfc?.length)label(two,plaque('Organised gold credit · ₹ crore','Banks '+rupee(banks[0].value)+' → '+rupee(banks.at(-1).value),'NBFCs '+rupee(nbfc[0].value)+' → '+rupee(nbfc.at(-1).value),'#f5b841',2.1),0,-2.75,.8);
    two.tick=t=>{
      bangles.forEach(({pivot,speed},i)=>{pivot.rotation.z=t*speed;pivot.rotation.x=.5+i*.21+Math.sin(t*.3+i)*.08;});
      coins.rotation.y=t*.09;
    };
  }

  // Act III · dual-hemisphere mineral lattice: electrification metals against fertiliser minerals.
  const three=act(3,-1);
  {
    const lattice=new T.Group();three.group.add(lattice);
    const ico=new T.IcosahedronGeometry(2,2);
    const wire=new T.WireframeGeometry(ico);
    const tones={copper:new T.Color(0xc87d4b),silver:new T.Color(0xdce2ec),sulphur:new T.Color(0xe8c547),phosphate:new T.Color(0xd9d3b8)};
    const colours=[],point=wire.attributes.position;
    for(let i=0;i<point.count;i++){
      const tone=point.getX(i)<0?(point.getY(i)>0?tones.copper:tones.silver):(point.getY(i)>0?tones.sulphur:tones.phosphate);
      colours.push(tone.r,tone.g,tone.b);
    }
    wire.setAttribute('color',new T.Float32BufferAttribute(colours,3));
    lattice.add(new T.LineSegments(wire,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.45,blending:T.AdditiveBlending,depthWrite:false})));
    const seam=new T.Mesh(new T.TorusGeometry(2.03,.014,8,220),additive(0xf5b841,.9));
    seam.rotation.y=Math.PI/2;lattice.add(seam);
    const phosphate=new T.MeshPhysicalMaterial({color:0xd9d3b8,roughness:.42,metalness:.1,clearcoat:.4});
    const brimstone=new T.MeshPhysicalMaterial({color:0xe8c547,roughness:.38,metalness:.2,clearcoat:.5,emissive:0x3a2a00});
    const prism=new T.CylinderGeometry(.085,.085,.46,6);
    const seen=new Set(),conductors=[];
    const up=new T.Vector3(0,1,0);
    const vertex=ico.attributes.position;
    for(let i=0;i<vertex.count;i++){
      const node=new T.Vector3(vertex.getX(i),vertex.getY(i),vertex.getZ(i));
      const key=node.toArray().map(v=>v.toFixed(3)).join();
      if(seen.has(key))continue;seen.add(key);
      if(node.x<-.25){
        const metal=(node.y>0?copper:silver).clone();
        metal.emissive=new T.Color(node.y>0?0xc87d4b:0xdce2ec);metal.emissiveIntensity=0;
        const mesh=place(lattice,prism,metal,node.x,node.y,node.z);
        mesh.quaternion.setFromUnitVectors(up,node.clone().normalize());
        conductors.push(mesh);
      }else if(node.x>.25&&seen.size%2===0){
        const batch=cluster(lattice,node.x,node.y,node.z,node.y>0?brimstone:phosphate,.3);
        batch.quaternion.setFromUnitVectors(up,node.clone().normalize());
      }
    }
    const route=new T.CatmullRomCurve3([[1.7,.25,.5],[2.25,-.05,.85],[2.7,-.3,.55],[3.1,-.3,-.1],[3.5,0,-.9]].map(p=>new T.Vector3(...p)));
    three.group.add(new T.Mesh(new T.TubeGeometry(route,220,.014,8),additive(0x14b8a6,.85)));
    const gap=route.getPoint(.62);
    for(const offset of [.44,-.44])
      place(three.group,slate,rock,gap.x,gap.y+offset*.8,gap.z,.42,.22,.36).rotation.set(.3,offset*2,.2);
    const glints=Array.from({length:16},()=>{const bead=new T.Mesh(new T.SphereGeometry(.034,10,8),additive(0xffd38a));three.group.add(bead);return bead;});
    const prices=observed?.commodity_prices||[];
    const change=name=>{const row=prices.find(item=>item.commodity===name);return row?(row.values[2]/row.values[0]-1)*100:null;};
    const copperChange=change('copper'),silverChange=change('silver');
    if(copperChange!==null&&silverChange!==null)label(three,plaque('Electrification metals · Q3 vs Q1 2026','Copper '+pct(copperChange)+' · Silver '+pct(silverChange),'World Bank quarterly averages','#c87d4b',2),0,2.55,.3);
    const fertiliser=[['DAP','DAP'],['phosphate_rock','Phosphate'],['urea_eastern_europe','Urea']].map(([name,title])=>[title,change(name)]).filter(([,v])=>v!==null);
    const food=observed?.food_indices?.find(row=>row.metric==='food_price_index');
    if(fertiliser.length)label(three,plaque('Fertiliser inputs · Q3 vs Q1 2026',fertiliser.map(([title,v])=>title+' '+pct(v,1)).join(' · '),food?'FAO Food Price Index '+fmt(food.value)+' · '+food.period:'','#e8c547',2.2),0,-2.55,.3);
    label(three,plaque('Gulf chokepoint','Strait of Hormuz','','#14b8a6',1.05),gap.x+.15,gap.y-.75,gap.z+.3);
    three.tick=t=>{
      lattice.rotation.y=Math.sin(t*.18)*.3;
      lattice.rotation.x=Math.sin(t*.13)*.08;
      conductors.forEach((mesh,i)=>{mesh.material.emissiveIntensity=.08+.42*Math.max(0,Math.sin(t*2.6-i*.7))**6;});
      glints.forEach((bead,i)=>{bead.position.copy(route.getPoint((t*.07+i/16)%1));});
    };
  }

  // Act IV · collateral column inside the 85% / 80% / 75% regulatory ceiling rings.
  const four=act(4,1);
  const gauge={stressed:.65,cap:.75,shown:.65,cash:0};
  {
    const H=2.6,base=-1.35;
    const vault=new T.Mesh(new T.CylinderGeometry(.62,.62,H*1.04,64,1,true),
      new T.MeshPhysicalMaterial({color:0x9fe9df,transparent:true,opacity:.1,roughness:.06,side:T.DoubleSide,depthWrite:false}));
    vault.position.y=base+H*.52;
    const column=new T.Mesh(new T.CylinderGeometry(.4,.4,1,64),gold.clone());
    const cap=new T.Mesh(new T.CylinderGeometry(.41,.41,.02,64),additive(0xffe2a0,.9));
    const plinth=new T.Mesh(new T.CylinderGeometry(.9,1.05,.16,64),rock);
    plinth.position.y=base-.08;
    four.group.add(vault,column,cap,plinth);
    const bands=data?.regulatory_parameters?.ltv_bands||[{maximum_ltv:.85},{maximum_ltv:.8},{maximum_ltv:.75}];
    const bandNames=['≤ ₹2.5 lakh','Over ₹2.5 lakh to ₹5 lakh','Over ₹5 lakh'];
    const rings=bands.map((band,i)=>{
      const material=new T.MeshStandardMaterial({color:0xdce2ec,metalness:.9,roughness:.24,emissive:0x14b8a6,emissiveIntensity:0});
      const ring=new T.Mesh(new T.TorusGeometry(.98+(2-i)*.07,.028,16,200),material);
      ring.rotation.x=Math.PI/2;ring.position.y=base+band.maximum_ltv*H;
      four.group.add(ring);
      label(four,plaque(bandNames[i]||'',fmt(band.maximum_ltv*100,0)+'%','','#14b8a6',.82),(i===1?-1:1)*(1.68+(2-i)*.07),ring.position.y+(i===0?.07:i===2?-.07:0),0);
      return {ring,cap:band.maximum_ltv};
    });
    const orbit=new T.Mesh(new T.TorusGeometry(1.78,.045,16,220),gold);
    four.group.add(orbit);
    const readout=label(four,plaque('Post-shock LTV','—','Cash cure —','#f5b841',1.8),0,2.05,.3);
    const paintReadout=()=>readout.userData.paint('Post-shock LTV · '+fmt(gauge.cap*100,0)+'% ceiling',fmt(gauge.stressed*100,2)+'%','Cash cure '+rupee(gauge.cash));
    if(safeHavensScroll.stress){const d=safeHavensScroll.stress;Object.assign(gauge,{stressed:d.stressed,cap:d.cap,cash:d.cash,shown:d.stressed});paintReadout();}
    document.addEventListener('safe-havens-stress',event=>{
      Object.assign(gauge,{stressed:event.detail.stressed,cap:event.detail.cap,cash:event.detail.cash??Math.max(0,event.detail.debt-event.detail.cap*event.detail.recognised)});
      paintReadout();safeHavensScroll.wake();
    });
    four.tick=(t,k)=>{
      gauge.shown+=(Math.min(1.25,gauge.stressed)-gauge.shown)*k;
      const height=Math.max(.02,gauge.shown*H);
      column.scale.y=height;column.position.y=base+height/2;cap.position.y=base+height+.01;
      const breach=gauge.stressed>gauge.cap;
      column.material.emissive.setHex(breach?0xb5401c:0x000000);
      column.material.emissiveIntensity=breach?.35+.25*Math.sin(t*4):0;
      rings.forEach(({ring,cap:limit})=>{
        const chosen=Math.abs(limit-gauge.cap)<1e-6;
        ring.material.emissiveIntensity+=((chosen?1.6+.3*Math.sin(t*2.2):0)-ring.material.emissiveIntensity)*k;
        ring.scale.setScalar(chosen?1.04:1);
      });
      orbit.rotation.set(Math.PI/2-.35+Math.sin(t*.3)*.08,t*.2,0);
      return Math.abs(Math.min(1.25,gauge.stressed)-gauge.shown)>.001;
    };
  }

  // Lanes: hero track, chapters and transition tracks in reading order.
  const lanes=[...document.querySelectorAll('main > .scene-track, main > .chapter')];
  const opening=document.querySelector('.opening');
  const references=lanes.findIndex(lane=>lane.id==='references');
  const lastLane=lanes.length-1;
  function readJourney(){
    const middle=innerHeight*.5;
    for(let i=0;i<lanes.length;i++){
      const box=lanes[i].getBoundingClientRect();
      if(i===0&&box.bottom>middle)return clamp(-box.top/Math.max(1,box.height-middle));
      if(i>0&&(box.bottom>middle||i===lastLane))return i+clamp((middle-box.top)/Math.max(1,box.height));
    }
    return 0;
  }
  function pose(J){
    const lane=Math.min(lastLane,Math.floor(J)),p=Math.min(1,J-lane),e=ease(p);
    if(lane===0)return {focus:lerp(3,station(1),e),distance:lerp(8,8.4,e),angle:-.4*e,hero:p};
    if(lane===references)return {focus:station(4),distance:lerp(6.4,9.5,e),angle:.42+.3*e,dim:e};
    if(lane%2===1){const k=Math.min(4,(lane+1)/2);return {focus:station(k),distance:lerp(8.4,6.4,p),angle:-.4+.82*p};}
    const k=Math.min(3,lane/2);
    return {focus:lerp(station(k),station(k+1),e),distance:lerp(6.4,8.4,e),angle:lerp(.42,-.4,e)};
  }

  let journey=readJourney(),time=0,lastPaint=-1,width=0,height=0,firstFrame=true,yaw=0,pitch=0,pointerX=0,pointerY=0,dim=-1;
  let globalShown=-1;
  const sectionShown=new Map();
  document.addEventListener('pointermove',event=>{
    if(event.pointerType!=='mouse')return;
    pointerX=event.clientX/innerWidth*2-1;pointerY=1-event.clientY/innerHeight*2;
    safeHavensScroll.wake();
  },{passive:true});
  function resize(){
    const w=innerWidth,h=innerHeight;
    if(w===width&&h===height)return;
    width=w;height=h;
    const mobile=w<=768;
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,mobile?1.75:2.25,Math.sqrt((software?420000:4200000)/(w*h))));
    renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.fov=mobile?52:38;
    if(w>=900)camera.setViewOffset(w,h,-w*.17,0,w,h);
    else camera.setViewOffset(w,h,0,-h*.1,w,h);
    camera.updateProjectionMatrix();
  }
  const view=new T.Vector3();
  function tick(now,dt){
    const motion=!reduced.matches;
    const target=readJourney();
    journey=motion?journey+(target-journey)*(1-Math.pow(1-.06,dt*60)):target;
    if(Math.abs(target-journey)<.0004)journey=target;
    const moving=journey!==target;
    if(motion)time+=dt;
    resize();
    const scrollable=Math.max(1,document.documentElement.scrollHeight-innerHeight);
    const global=clamp(scrollY/scrollable);
    if(Math.abs(global-globalShown)>.001){globalShown=global;document.documentElement.style.setProperty('--journey',global.toFixed(4));}
    lanes.forEach((lane,i)=>{
      const local=clamp(journey-i);
      if(Math.abs((sectionShown.get(lane)??-1)-local)>.002){sectionShown.set(lane,local);lane.style.setProperty('--section-progress',local.toFixed(4));}
    });
    const shot=pose(journey);
    const k=motion?1-Math.pow(1-.06,dt*60):1;
    yaw+=(pointerX-yaw)*k;pitch+=(pointerY-pitch)*k;
    const angle=shot.angle+(motion?yaw*.16:0);
    camera.position.set(Math.sin(angle)*shot.distance,.5+(motion?pitch*.22:0),shot.focus+Math.cos(angle)*shot.distance);
    camera.lookAt(0,-.05,shot.focus);
    if(shot.hero!==undefined){
      opening?.style.setProperty('--hero-depth',(motion?shot.hero:0).toFixed(4));
      opening?.style.setProperty('--price-fill',(motion?Math.min(1,shot.hero*1.6)*100:100)+'%');
    }
    // On phones the stage recedes behind long reading sections so charts and copy stay clear.
    const readLane=Math.min(lastLane,Math.floor(journey)),readLocal=journey-readLane;
    const reading=innerWidth<=768&&readLane%2===1?1-clamp(1-Math.min(readLocal,1-readLocal)*6):0;
    const fade=Math.max(shot.dim??0,reading*1.2);
    if(Math.abs(fade-dim)>.002){dim=fade;canvas.style.opacity=(1-.62*fade).toFixed(3);}
    // Cavern: walls glow, foreground formations part as the camera reaches them.
    cavern.visible=camera.position.z>station(1)-2;
    if(cavern.visible){
      wallMaterial.emissiveIntensity=1.1+.3*Math.sin(time*1.3);
      for(const {mount,base,spin} of formations){
        const near=ease(clamp((base.z+9-camera.position.z)/7.5));
        mount.position.set(base.x*(1+1.6*near),base.y*(1+.9*near),base.z);
        mount.rotation.set(time*spin*.2,time*spin,0);
      }
    }
    lantern.position.set(camera.position.x+1.4,camera.position.y+1,camera.position.z-3);
    tealLight.position.set(camera.position.x-2,camera.position.y-1.2,camera.position.z-6);
    // Plaques belong to the hero and transition scenes; long reading sections keep the stage wordless.
    const lane=Math.min(lastLane,Math.floor(journey)),local=journey-lane;
    const stageLabels=lane%2===1||lane===references?clamp(1-Math.min(local,1-local)*10):1;
    let settling=false;
    for(const entry of acts){
      const part=entry.k<4?ease(clamp(journey-2*entry.k)):0;
      const distance=Math.abs(camera.position.z-station(entry.k));
      entry.group.visible=distance<32&&part<.995;
      if(!entry.group.visible)continue;
      entry.group.position.set(entry.side*5.2*part,1.3*part,station(entry.k));
      entry.group.scale.setScalar(.8*(1-.35*part));
      settling=entry.tick(time,k)||settling;
      const legible=clamp(1-(distance-9.5)/7)*(1-part)*stageLabels;
      for(const sprite of entry.labels){sprite.material.opacity=legible;sprite.visible=legible>.01;}
    }
    const interval=software?.066:moving||settling?0:.033;
    if(firstFrame||!motion||moving||settling||now/1000-lastPaint>=interval){
      renderer.render(scene,camera);
      lastPaint=now/1000;firstFrame=false;
    }
    return motion||moving||settling;
  }
  safeHavensScroll.add(tick);
  reduced.addEventListener('change',safeHavensScroll.wake);
  canvas.dataset.renderer='webgl';
})().catch(()=>{});
