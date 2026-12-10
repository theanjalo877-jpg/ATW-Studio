// Frame pacing shared by the full-screen scenes: a pixel budget, a one-way resolution governor and a 30 fps idle drift.
window.atwPace=window.atwPace||(()=>{
  let input=-1e9;
  const poke=()=>{input=performance.now();};
  for(const type of ['scroll','wheel','pointermove','touchmove','keydown'])addEventListener(type,poke,{passive:true,capture:true});
  return cap=>{
    let scale=1,total=0,samples=0,painted=0;
    const pace={
      onChange:null,
      ratio(width,height){return Math.max(.75,Math.min(devicePixelRatio||1,cap(width),Math.sqrt(3.8e6/Math.max(1,width*height)))*scale);},
      busy(now){return now-input<650;},
      skip(now){return !pace.busy(now)&&now-painted<31;},
      mark(now,dt){
        painted=now;
        if(!pace.busy(now)||!(dt>0))return;
        total+=dt;samples+=1;
        if(samples<40)return;
        const average=total/samples;total=samples=0;
        if(average>.0215&&scale>.6){scale*=.85;pace.onChange&&pace.onChange();}
      }
    };
    return pace;
  };
})();
// Shared spatial stage for all editorial stations on Brands & Concepts.
function createBrandOrbit(T, stage, centers, onHover, onChoose) {
  const canvas=stage.querySelector('.orbit-canvas');
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});
  renderer.setClearColor(0x070605,0);
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.25;
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(42,1,.1,75);
  const gold=0xd8a657,copper=0xc87d4b;
  const group=new T.Group();
  scene.add(group);
  const vector=(x,y,z)=>new T.Vector3(x,y,z);
  function mesh(geometry,material,parent,x=0,y=0,z=0,sx=1,sy=1,sz=1){
    const m=new T.Mesh(geometry,material);
    m.position.set(x,y,z); m.scale.set(sx,sy,sz);
    parent.add(m);
    return m;
  }
  function grain(){
    const canvas=document.createElement('canvas'); canvas.width=canvas.height=1024;
    const ctx=canvas.getContext('2d'), data=ctx.createImageData(1024,1024);
    let seed=1109;
    const noise=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    for(let y=0;y<1024;y++){
      for(let x=0;x<1024;x++){
        // Coarse strata plus fine mineral speckle for a crisper basalt grain.
        const speckle=noise()>.985?60:0;
        const tone=Math.min(255,78+noise()*86+10*Math.sin(x*.1+y*.08)*Math.sin(y*.13)+speckle);
        data.data.set([tone,tone,tone,255],(y*1024+x)*4);
      }
    }
    ctx.putImageData(data,0,0);
    const texture=new T.CanvasTexture(canvas);
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.repeat.set(3,3);
    texture.anisotropy=renderer.capabilities.getMaxAnisotropy();
    return texture;
  }
  // Studio light probe for physically based reflections: warm key softbox, cool fill, gold rim.
  const probe=new T.Scene();
  probe.add(new T.Mesh(new T.SphereGeometry(20,32,16),new T.MeshBasicMaterial({color:0x07060a,side:T.BackSide})));
  for(const [color,strength,x,y,z,w,h] of [[0xffd19a,3.2,6,7,-6,9,5],[0x9fb4d4,1.1,-9,3,5,7,7],[0xd8a657,2.4,0,-2,-10,14,1.2]]){
    const panel=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(strength),side:T.DoubleSide}));
    panel.position.set(x,y,z); panel.lookAt(0,0,0); probe.add(panel);
  }
  const pmrem=new T.PMREMGenerator(renderer);
  scene.environment=pmrem.fromScene(probe,.035).texture;
  pmrem.dispose();
  const stoneGrain=grain();
  const stone=new T.MeshStandardMaterial({color:0x222126,roughness:.84,metalness:.14,bumpMap:stoneGrain,bumpScale:.12,
    roughnessMap:stoneGrain,envMapIntensity:.38});
  const planes=[
    [.78,.63,.10,.76],[-.72,.44,.54,.83],[.21,.35,.91,.79],[-.22,-.82,.53,.82],
    [.81,-.29,-.50,.81],[-.83,-.40,-.39,.85],[.07,.73,-.68,.83],[.19,-.91,-.36,.80]
  ];
  // Volcanic basalt: ridged multifractal over value noise, cut by cleavage planes and stepped into ledges.
  const lattice=(x,y,z)=>{const n=Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453;return n-Math.floor(n);};
  function valueNoise(x,y,z){
    const xi=Math.floor(x),yi=Math.floor(y),zi=Math.floor(z);
    const f=t=>t*t*(3-2*t), u=f(x-xi), v=f(y-yi), w=f(z-zi);
    const mixv=(a,b,t)=>a+(b-a)*t;
    const c=(i,j,k)=>lattice(xi+i,yi+j,zi+k);
    return mixv(mixv(mixv(c(0,0,0),c(1,0,0),u),mixv(c(0,1,0),c(1,1,0),u),v),
      mixv(mixv(c(0,0,1),c(1,0,1),u),mixv(c(0,1,1),c(1,1,1),u),v),w)*2-1;
  }
  function ridged(x,y,z,octaves=5){
    let sum=0,amp=.5,freq=1.7,weight=1;
    for(let o=0;o<octaves;o++){
      let n=1-Math.abs(valueNoise(x*freq,y*freq,z*freq));
      n*=n; n*=weight; weight=Math.min(1,n*1.6);
      sum+=n*amp; amp*=.5; freq*=2.07;
    }
    return sum;
  }
  function radius(x,y,z,phase=0){
    let r=.98+.2*ridged(x+phase,y,z-phase);
    for(const [a,b,c,d] of planes){
      const facing=x*a+y*b+z*c;
      if(facing>.45)r=Math.min(r,(d+.04*Math.sin(phase+a*3))/facing);
    }
    return r;
  }
  function rock(detail,phase=0){
    const geometry=new T.IcosahedronGeometry(1,detail*4+3), p=geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i), r=radius(x,y,z,phase);
      let px=x*r, py=y*r, pz=z*r;
      // Stratified ledges: pull heights toward stepped layers, strongest on the flanks.
      const step=1/7, wobble=.035*valueNoise(x*3+phase,0,z*3), q=(py+wobble)/step, base=Math.floor(q), f=q-base;
      const terrace=(base+f*f*f*(f*(f*6-15)+10))*step-wobble;
      py+=(terrace-py)*.22*(1-Math.abs(y));
      p.setXYZ(i,px,py,pz);
    }
    geometry.computeVertexNormals();
    // Weld normals of coincident vertices so facets read as carved stone, not tiles.
    const n=geometry.attributes.normal, shared=new Map();
    for(let i=0;i<p.count;i++){
      const key=Math.round(p.getX(i)*1e4)+','+Math.round(p.getY(i)*1e4)+','+Math.round(p.getZ(i)*1e4);
      const acc=shared.get(key)||[0,0,0,[]];
      acc[0]+=n.getX(i);acc[1]+=n.getY(i);acc[2]+=n.getZ(i);acc[3].push(i);shared.set(key,acc);
    }
    for(const [x,y,z,list] of shared.values()){
      const l=Math.hypot(x,y,z)||1;
      for(const i of list)n.setXYZ(i,x/l,y/l,z/l);
    }
    n.needsUpdate=true;
    return geometry;
  }
  const basalt=rock(5);
  const sculpture=new T.MeshPhysicalMaterial({
    color:0x17110d,roughness:.36,metalness:.72,clearcoat:.5,clearcoatRoughness:.28,envMapIntensity:.9,
    sheen:.25,sheenColor:new T.Color(0xc88a4e),sheenRoughness:.5
  });
  const slab=mesh(rock(5,1.1),stone,group,0,-1.3,0,1.63,.4,1.15);
  slab.rotation.set(-.12,.32,.08);

  // Seated figure: organic lathe and spline-tube forms, grouped so breathing and poise can animate.
  const sq=v=>v*v;
  const figure=new T.Group(); group.add(figure);
  const chest=new T.Group(); chest.position.y=-.38; figure.add(chest);
  const shoulders=new T.Group(); figure.add(shoulders);
  const headPivot=new T.Group(); headPivot.position.set(0,.2,.01); figure.add(headPivot);
  function lathe(profile,parent,y,depth,shape,segments=72){
    const curve=new T.SplineCurve(profile.map(([r,h])=>new T.Vector2(r,h)));
    const geometry=new T.LatheGeometry(curve.getPoints(96),segments);
    const positions=geometry.attributes.position;
    for(let i=0;i<positions.count;i++){
      const px=positions.getX(i),py=positions.getY(i),pz=positions.getZ(i)*depth;
      positions.setZ(i,shape?shape(px,py,pz):pz);
    }
    geometry.computeVertexNormals();
    return mesh(geometry,sculpture,parent,0,y,0);
  }
  function limb(parent,points,radii,flatten=1,folds=0,foldCount=6){
    const path=new T.CatmullRomCurve3(points.map(point=>vector(...point)));
    const steps=72,radial=48;
    const geometry=new T.TubeGeometry(path,steps,1,radial,false);
    const positions=geometry.attributes.position;
    const center=new T.Vector3();
    const profile=new T.SplineCurve(radii.map((r,i)=>new T.Vector2(i/(radii.length-1),r)));
    for(let i=0;i<=steps;i++){
      const t=i/steps;
      path.getPointAt(t,center);
      const radius=Math.max(.002,profile.getPoint(t).y);
      for(let j=0;j<=radial;j++){
        const k=i*(radial+1)+j;
        const ridge=1+folds*Math.cos(2*Math.PI*j/radial*foldCount+t*7)*Math.sin(Math.PI*t);
        positions.setXYZ(k,center.x+(positions.getX(k)-center.x)*radius*ridge,
          center.y+(positions.getY(k)-center.y)*radius*flatten*ridge,
          center.z+(positions.getZ(k)-center.z)*radius*ridge);
      }
    }
    geometry.computeVertexNormals();
    return mesh(geometry,sculpture,parent);
  }
  // Pelvis and abdomen to ribcage, chest and the slope of the trapezius into the neck.
  lathe([[0,0],[.3,.01],[.36,.1],[.3,.3],[.27,.46],[.3,.64],[.33,.76],[.31,.84],[.2,.9],[.09,.95],[0,.96]],
    chest,-.45,.68,(x,y,z)=>z+(z>0?-.03*Math.exp(-sq((y-.7)/.12))*Math.exp(-sq(x/.12)):.02*Math.exp(-sq((y-.55)/.25))));
  // Neck.
  lathe([[0,0],[.075,0],[.068,.08],[.072,.15],[0,.16]],figure,.12,.95);
  // Head: cranium, brow, cheek and jaw taper.
  const head=lathe([[0,0],[.06,.006],[.1,.045],[.128,.11],[.142,.19],[.14,.27],[.122,.33],[.08,.37],[0,.38]],headPivot,0,1.12,
    (x,y,z)=>z+(z>0?.03*Math.exp(-sq(x/.03)-sq((y-.17)/.05))+.012*Math.exp(-sq((y-.25)/.03)):0));
  headPivot.rotation.set(.16,0,.04);
  // Shoulders, arms falling relaxed to hands resting on the knees.
  for(const side of [-1,1]){
    limb(shoulders,[[side*.08,.17,0],[side*.24,.16,-.01],[side*.33,.11,0]],[.05,.075,.085],1,0);
    limb(shoulders,[[side*.32,.11,0],[side*.38,-.05,.04],[side*.42,-.25,.1],[side*.45,-.33,.16]],[.082,.074,.062,.052],.92,.02,5);
    limb(shoulders,[[side*.45,-.33,.16],[side*.49,-.46,.28],[side*.53,-.56,.4],[side*.55,-.6,.47]],[.054,.05,.042,.034],.9,.015,5);
    // Hand: palm resting on the knee with gently curled fingers.
    const palm=mesh(new T.SphereGeometry(1,40,24),sculpture,shoulders,side*.56,-.63,.52,.05,.022,.075);
    palm.rotation.set(.25,side*-.3,side*.12);
    for(let f=0;f<4;f++){
      limb(shoulders,[[side*(.53+f*.02),-.635,.57],[side*(.535+f*.022),-.645,.62],[side*(.54+f*.022),-.67,.635]],[.012,.011,.009],1,0);
    }
  }
  // Crossed legs: thighs splay to the knees, shins fold in front to the opposite ankle.
  for(const side of [-1,1]){
    limb(figure,[[side*.13,-.79,0],[side*.38,-.8,.14],[side*.6,-.76,.38]],[.15,.13,.1],.78,.025,7);
    limb(figure,[[side*.6,-.76,.38],[side*.4,-.8,.58],[side*.02,-.8,.6],[-side*.24,-.79,.5]],[.095,.085,.065,.055],.85,.02,7);
    const foot=mesh(new T.SphereGeometry(1,40,24),sculpture,figure,-side*.3,-.78,.46,.11,.045,.05);
    foot.rotation.y=side*.5;
  }
  // Drapery: a robe over the lap and a fold across the chest from shoulder to hip.
  lathe([[0,.04],[.3,.03],[.55,.0],[.72,-.05],[.78,-.09],[.76,-.11],[0,-.11]],figure,-.71,.78,
    (x,y,z)=>z+.035*Math.sin(Math.atan2(z,x)*9)*Math.max(0,Math.hypot(x,z)-.25),96);
  limb(chest,[[-.28,.45,.06],[-.12,.3,.21],[.06,.1,.24],[.22,-.1,.21],[.3,-.22,.1]],[.03,.05,.055,.05,.035],.45,.18,9);
  // Rim catches the halo: a warm light parented to the figure.
  const figureRim=new T.PointLight(gold,9,4,2); figureRim.position.set(0,.9,-.9); figure.add(figureRim);

  const halo=new T.Group();
  scene.add(halo);
  const ringMetal=new T.MeshPhysicalMaterial({color:gold,emissive:0xb16427,emissiveIntensity:1.4,metalness:.82,roughness:.24,
    clearcoat:1,clearcoatRoughness:.12,envMapIntensity:1.25});
  mesh(new T.TorusGeometry(3.52,.026,10,160),ringMetal,halo);
  mesh(new T.TorusGeometry(3.54,.008,6,160),new T.MeshBasicMaterial({color:0xffe1a4}),halo);
  const additive=opacity=>new T.MeshBasicMaterial({color:gold,opacity,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending});
  mesh(new T.TorusGeometry(3.52,.065,8,144),additive(.13),halo);
  mesh(new T.TorusGeometry(3.52,.117,8,128),additive(.05),halo);
  // Wide, faint shells give the halo a soft volumetric bloom without a post-process pass.
  mesh(new T.TorusGeometry(3.52,.24,10,128),additive(.022),halo);
  mesh(new T.TorusGeometry(3.52,.42,10,128),additive(.009),halo);
  // Fresnel rim shell: brightest where the ring turns edge-on, for a soft volumetric bloom.
  const rimBloom=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{tint:{value:new T.Color(gold)},level:{value:.42}},
    vertexShader:`varying float facing; void main(){ vec4 view=modelViewMatrix*vec4(position,1.);
      facing=abs(dot(normalize(normalMatrix*normal),normalize(-view.xyz))); gl_Position=projectionMatrix*view; }`,
    fragmentShader:`varying float facing; uniform vec3 tint; uniform float level;
      void main(){ gl_FragColor=vec4(tint,pow(1.-facing,2.2)*level); }`,
  });
  mesh(new T.TorusGeometry(3.52,.15,16,180),rimBloom,halo);

  scene.add(new T.HemisphereLight(0xeee2cd,0x212026,.67));
  function light(color,power,x,y,z) {
    const l=new T.DirectionalLight(color,power);
    l.position.set(x,y,z);
    scene.add(l);
  }
  light(0xffc677,4.8,1,3,-4);
  light(0xaab7cb,.65,-4,2,3);
  light(0xf9c886,1.4,3,1,3);
  const rim=new T.PointLight(gold,27,9);
  rim.position.set(2.4,1.1,1.7);
  scene.add(rim);

  const beacons=stage.querySelector('.orbit-beacons');
  const heroes=centers.map(({center,name},i)=>{
    const node=new T.Group();
    scene.add(node);
    mesh(basalt,stone,node,0,0,0,.47,.58,.43);
    const mineral=new T.MeshBasicMaterial({color:i%2?gold:copper,transparent:true,opacity:.65,depthWrite:false});
    // Follow points on the rock surface for the branching mineral seam.
    const outline=[];
    for(let j=0;j<16;j++){
      const phi=.5+j*.141, theta=.9+Math.sin(j*.88)*.14;
      const x=Math.sin(phi)*Math.cos(theta),y=Math.cos(phi),z=Math.sin(phi)*Math.sin(theta);
      const strength=radius(x,y,z);
      outline.push(vector(x*(strength+.018)*.47,y*(strength+.018)*.58,z*(strength+.018)*.43));
    }
    mesh(new T.TubeGeometry(new T.CatmullRomCurve3(outline),30,.009,5,false),mineral,node);
    const crystal=mesh(new T.IcosahedronGeometry(.057,0),mineral,node,.31,.1,.29,1,.72,1);
    const button=document.createElement('button');
    button.className='orbit-beacon'; button.type='button'; button.hidden=true;
    const label=document.createElement('span');
    label.textContent=name;
    button.append(label);
    button.setAttribute('aria-label','Preview '+name);
    button.addEventListener('pointerenter',()=>onHover(i));
    button.addEventListener('pointerleave',()=>onHover(-1));
    button.addEventListener('focus',()=>onHover(i));
    button.addEventListener('blur',()=>onHover(-1));
    button.addEventListener('click',()=>onChoose(i));
    beacons.append(button);
    return {node,button,crystal,mineral,angle:center*Math.PI*2+.02,drift:0,speed:0};
  });
  const fragments=new T.InstancedMesh(rock(1),stone,56);
  fragments.frustumCulled=false;
  scene.add(fragments);
  const motesGeometry=new T.BufferGeometry();
  const motePositions=[];
  for(let i=0;i<96;i++){
    const angle=i*2.39996,r=1+i%19*.30;
    motePositions.push(Math.cos(angle)*r,Math.sin(i*5.83)*4.5,Math.sin(angle)*r);
  }
  motesGeometry.setAttribute('position',new T.Float32BufferAttribute(motePositions,3));
  const moteMaterial=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{glow:{value:0},pixelRatio:{value:1}},
    vertexShader:`uniform float pixelRatio;
      void main(){vec4 p=modelViewMatrix*vec4(position,1.);
      gl_PointSize=clamp(54./-p.z,1.,5.)*pixelRatio;gl_Position=projectionMatrix*p;}`,
    fragmentShader:`uniform float glow;
      void main(){float light=1.-smoothstep(.08,.50,length(gl_PointCoord-.5));
      gl_FragColor=vec4(1.,.59,.21,light*glow);}`
  });
  const motes=new T.Points(motesGeometry,moteMaterial);
  scene.add(motes);
  const pulseMaterial=additive(0);
  const pulse=mesh(new T.TorusGeometry(3.52,.022,6,100),pulseMaterial,halo);
  const instance=new T.Object3D();
  const cursor=new T.Vector2(),target=new T.Vector2(),cursorVelocity=new T.Vector2();
  const projected=vector(0,0,0);
  const move=(event)=>{
    const rect=stage.getBoundingClientRect();
    target.set(T.MathUtils.clamp((event.clientX-rect.left)/rect.width*2-1,-1,1),
      T.MathUtils.clamp(1-(event.clientY-rect.top)/rect.height*2,-1,1));
  };
  stage.addEventListener('pointermove',move,{passive:true});
  for(const event of ['pointerleave','pointercancel','pointerup']){
    stage.addEventListener(event,()=>target.set(0,0),{passive:true});
  }
  let time=0,last=0,width=1,height=1,lost=false,portrait=false,paced=0;
  const pace=atwPace(w=>w<=768?1.5:2);
  pace.onChange=()=>resize();
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true;});
  canvas.addEventListener('webglcontextrestored',()=>{lost=false;resize();});
  function resize(){
    width=stage.clientWidth; height=stage.clientHeight;
    if(!width||!height)return;
    portrait=width<=768;
    renderer.setPixelRatio(pace.ratio(width,height));
    renderer.setSize(width,height,false);
    moteMaterial.uniforms.pixelRatio.value=renderer.getPixelRatio();
    camera.aspect=width/height;
    camera.fov=portrait?49:42;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(stage);
  resize();
  return function draw(now,progress,index,hovered,animated){
    if(lost)return;
    const dt=last?Math.min(.04,(now-last)/1000):.016;
    last=now;
    if(animated){
      time+=dt;
      cursorVelocity.addScaledVector(target,dt*9).addScaledVector(cursor,-dt*9).multiplyScalar(Math.exp(-dt*7));
      cursor.addScaledVector(cursorVelocity,dt);
    }else cursor.set(0,0);
    const angle=progress*Math.PI*2+cursor.x*.18;
    const zoom=Math.sin(progress*Math.PI);
    const finale=T.MathUtils.smoothstep(progress,.9,1);
    const portraitFit=portrait?1.35+finale*Math.max(0,.62-camera.aspect):1;
    const distance=(13.2-zoom*2.1)*portraitFit;
    camera.position.set(Math.sin(angle)*distance,3.45+cursor.y*.72,Math.cos(angle)*distance);
    camera.lookAt(0,portrait?-.25:-.1,0);
    if(portrait)camera.translateY(-2.7+finale*1.25);
    else camera.translateX(-1.35+3*T.MathUtils.smoothstep(progress,.045,.20)+.35*T.MathUtils.smoothstep(progress,.9,1));
    camera.updateMatrixWorld();
    // Weightless levitation shared by the figure and the halo, with breathing and head poise.
    group.position.y=Math.sin(time*.45)*.055;
    const breath=animated?Math.sin(time*.9)*.015:0;
    chest.scale.set(1+breath,1+breath*.45,1+breath*1.4);
    shoulders.position.y=breath*.9;
    headPivot.position.y=.2+breath*.9;
    headPivot.rotation.set(.16+(animated?Math.sin(time*.31)*.025:0),animated?Math.sin(time*.23)*.03:0,.04);
    halo.position.y=.35+group.position.y;
    halo.rotation.set(Math.PI*.5-.419+cursor.y*.055,0,angle*.74+cursor.x*.045);
    const finaleGlow=T.MathUtils.smoothstep(progress,.90,.96);
    motes.visible=pulse.visible=finaleGlow>0;
    if(motes.visible){
      moteMaterial.uniforms.glow.value=finaleGlow*.65;
      motes.rotation.y=time*.028;
      motes.position.y=Math.sin(time*.19)*.35;
      const breath=(Math.sin(time*.58)+1)*.5;
      pulse.scale.setScalar(1+breath*.22);
      pulseMaterial.opacity=finaleGlow*(1-breath)*.22;
    }
    for(let i=0;i<heroes.length;i++){
      const hero=heroes[i];
      const selected=hovered===i||index===i+1;
      const a=hero.angle+time*.04+hero.drift*.2;
      const spread=animated?cursor.x*.075*Math.cos(a-angle)+cursor.y*.035:0;
      hero.speed+=(spread-hero.drift)*dt*7;
      hero.speed*=Math.exp(-dt*7);
      hero.drift+=hero.speed*dt;
      const r=3.75+hero.drift;
      hero.node.position.set(Math.sin(a)*r,-.04+Math.sin(a*2)*.64+hero.drift,Math.cos(a)*r);
      if(animated){
        hero.node.rotation.y+=dt*(selected?.018:.04);
        hero.node.rotation.x=.24+i*.06;
      }
      hero.mineral.opacity=selected?1:.55;
      hero.crystal.scale.setScalar(selected?1.45:1);
      projected.copy(hero.node.position).project(camera);
      const px=(1+projected.x)*width/2,py=(1-projected.y)*height/2;
      const safe=px>62&&px<width-62&&py>24&&py<height*(portrait?.56:.9)&&
        (portrait||index===0||px<width*.58);
      if(hero.button.hidden===safe)hero.button.hidden=!safe;
      if(safe)hero.button.style.transform=`translate3d(${Math.round(px-22)}px,${Math.round(py-22)}px,0)`;
    }
    for(let i=0;i<fragments.count;i++){
      const a=i*2.39996+time*.04;
      const r=2.6+(i%15)*.17;
      instance.position.set(Math.sin(a)*r,Math.sin(i*5.21)*2.05+Math.sin(a*2)*.12,Math.cos(a)*r);
      instance.scale.setScalar(.028+(i%11)*.011);
      instance.rotation.set(a*.85,a,-a*.63);
      instance.updateMatrix();
      fragments.setMatrixAt(i,instance.matrix);
    }
    fragments.instanceMatrix.needsUpdate=true;
    renderer.render(scene,camera);
    pace.mark(now,paced?Math.min(.1,(now-paced)/1000):0);paced=now;
    if(!canvas.hasAttribute('data-orbit-ready'))canvas.dataset.orbitReady='';
  };
}
