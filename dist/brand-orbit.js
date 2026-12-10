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
    const canvas=document.createElement('canvas'); canvas.width=canvas.height=512;
    const ctx=canvas.getContext('2d'), data=ctx.createImageData(512,512);
    let seed=1109;
    const noise=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    for(let y=0;y<512;y++){
      for(let x=0;x<512;x++){
        const tone=80+noise()*91+10*Math.sin(x*.2+y*.16)*Math.sin(y*.26);
        data.data.set([tone,tone,tone,255],(y*512+x)*4);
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
  const stone=new T.MeshStandardMaterial({color:0x222126,roughness:.87,metalness:.12,bumpMap:grain(),bumpScale:.09,envMapIntensity:.32});
  const planes=[
    [.78,.63,.10,.76],[-.72,.44,.54,.83],[.21,.35,.91,.79],[-.22,-.82,.53,.82],
    [.81,-.29,-.50,.81],[-.83,-.40,-.39,.85],[.07,.73,-.68,.83],[.19,-.91,-.36,.80]
  ];
  function radius(x,y,z,phase=0){
    let r=1.08+.105*Math.sin(x*5.7+z*4.4+phase)*Math.cos(y*7.1-z*3.7);
    for(const [a,b,c,d] of planes){
      const facing=x*a+y*b+z*c;
      if(facing>.45)r=Math.min(r,(d+.04*Math.sin(phase+a*3))/facing);
    }
    return r+.025*Math.sin(x*31+y*13)*Math.cos(z*26-y*18)+.015*Math.sin(x*52+z*41+phase);
  }
  function rock(detail,phase=0){
    const geometry=new T.IcosahedronGeometry(1,detail*4+3), p=geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i), r=radius(x,y,z,phase);
      p.setXYZ(i,x*r,y*r,z*r);
    }
    geometry.computeVertexNormals();
    return geometry;
  }
  const basalt=rock(4);
  const sculpture=new T.MeshPhysicalMaterial({
    color:0x120f0d,roughness:.4,metalness:.65,clearcoat:.45,clearcoatRoughness:.32,envMapIntensity:.85
  });
  const slab=mesh(rock(5,1.1),stone,group,0,-1.12,0,1.63,.43,1.15);
  slab.rotation.set(-.12,.32,.08);
  function lathe(profile,x,y,z,sx,sy,sz,shape){
    const curve=new T.SplineCurve(profile.map(([r,h])=>new T.Vector2(r,h)));
    const geometry=new T.LatheGeometry(curve.getPoints(72),64);
    const positions=geometry.attributes.position;
    if(shape){
      for(let i=0;i<positions.count;i++){
        const px=positions.getX(i),py=positions.getY(i),pz=positions.getZ(i);
        positions.setZ(i,shape(px,py,pz));
      }
    }
    geometry.computeVertexNormals();
    return mesh(geometry,sculpture,group,x,y,z,sx,sy,sz);
  }
  // One continuous profile closes around the torso, shoulders and neck.
  lathe([[0,0],[.31,.02],[.43,.12],[.36,.33],[.30,.53],[.35,.72],
    [.43,.89],[.38,.98],[.24,1.04],[.10,1.10],[.095,1.23],[0,1.25]],
    0,-.83,0,1,1,.71,(x,y,z)=>z+.018*Math.cos(x*34+y*6)*Math.sin(y*2.7));
  lathe([[0,0],[.089,.025],[.134,.087],[.157,.175],[.171,.258],
    [.166,.346],[.134,.414],[.071,.458],[0,.471]],0,.31,.025,1,1,1.11,
    (x,y,z)=>z+(z>0?.04*Math.exp(-((x/.032)**2)-(((y-.22)/.048)**2)):0));
  function limb(points,radii,flatten,folds){
    const path=new T.CatmullRomCurve3(points.map(point=>vector(...point)));
    const steps=56,radial=64;
    const geometry=new T.TubeGeometry(path,steps,1,radial,false);
    const positions=geometry.attributes.position;
    const center=new T.Vector3();
    const profile=new T.SplineCurve(radii.map((r,i)=>new T.Vector2(i/(radii.length-1),r)));
    for(let i=0;i<=steps;i++){
      const t=i/steps;
      path.getPointAt(t,center);
      const radius=Math.max(0,profile.getPoint(t).y);
      for(let j=0;j<=radial;j++){
        const k=i*(radial+1)+j;
        const ridge=1+folds*Math.cos(2*Math.PI*j/radial*6+t*5);
        positions.setXYZ(k,center.x+(positions.getX(k)-center.x)*radius*ridge,
          center.y+(positions.getY(k)-center.y)*radius*flatten*ridge,
          center.z+(positions.getZ(k)-center.z)*radius*ridge);
      }
    }
    geometry.computeVertexNormals();
    mesh(geometry,sculpture,group);
  }
  for(const side of [-1,1]){
    limb([[side*.11,-.61,-.13],[side*.55,-.64,.00],[side*.70,-.71,.29],
      [side*.46,-.76,.50],[side*.07,-.77,.58],[-side*.32,-.77,.59+side*.09]],
      [0,.25,.228,.172,.116,0],.82,.065);
    limb([[side*.29,.05,-.015],[side*.43,-.07,.015],[side*.52,-.32,.12],
      [side*.52,-.46,.26],[side*.63,-.56,.42],[side*.73,-.58,.45]],
      [0,.137,.107,.084,.054,0],.86,.045);
  }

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
  let time=0,last=0,width=1,height=1,lost=false,portrait=false;
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true;});
  canvas.addEventListener('webglcontextrestored',()=>{lost=false;resize();});
  function resize(){
    width=stage.clientWidth; height=stage.clientHeight;
    if(!width||!height)return;
    portrait=width<=768;
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,portrait?1.75:2.25));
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
    group.position.y=Math.sin(time*.12)*.025;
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
    if(!canvas.hasAttribute('data-orbit-ready'))canvas.dataset.orbitReady='';
  };
}
