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
  const stone=new T.MeshStandardMaterial({color:0x211b18,roughness:.92});
  const bronze=new T.MeshStandardMaterial({color:0x554039,metalness:.56,roughness:.54});
  const fabric=new T.MeshStandardMaterial({color:0x42322a,metalness:.24,roughness:.72});
  const folds=new T.MeshStandardMaterial({color:0x695040,metalness:.32,roughness:.7});
  const vector=(x,y,z)=>new T.Vector3(x,y,z);
  const ellipse=new T.SphereGeometry(1,32,20);
  function mesh(geometry,material,parent,x=0,y=0,z=0,sx=1,sy=1,sz=1){
    const m=new T.Mesh(geometry,material);
    m.position.set(x,y,z); m.scale.set(sx,sy,sz);
    parent.add(m);
    return m;
  }
  function rock(){
    const geometry=new T.IcosahedronGeometry(1,2);
    const p=geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const shape=1+.20*Math.sin(x*7.2+y*4.8)*Math.cos(z*6.7-y*3.2)
        +.13*Math.sin(z*11+x*13+y*9);
      p.setXYZ(i,x*shape,y*shape,z*shape);
    }
    geometry.computeVertexNormals();
    return geometry;
  }
  const basalt=rock();
  const slab=mesh(basalt,stone,group,0,-1.05,0,1.95,.47,1.43);
  slab.rotation.set(-.09,.3,.085);
  const bodyProfile=[[.05,0],[.38,.02],[.42,.13],[.31,.32],[.27,.48],[.33,.65],[.36,.8],[.29,.92],[.14,1.01],[.025,1.02]];
  const torso=mesh(new T.LatheGeometry(bodyProfile.map(([r,y])=>new T.Vector2(r,y)),36),
    fabric,group,0,-.64,0,1,1,.72);
  torso.rotation.x=-.065;
  const pelvis=mesh(ellipse,fabric,group,0,-.64,.02,.48,.22,.33);
  pelvis.rotation.x=.12;
  mesh(ellipse,bronze,group,0,.39,0,.111,.21,.108);
  const head=mesh(ellipse,bronze,group,0,.68,.036,.188,.237,.182);
  head.rotation.x=.14;
  mesh(ellipse,fabric,group,0,.72,-.095,.164,.176,.122);
  mesh(ellipse,bronze,group,0,.644,.194,.035,.056,.043);
  for(const side of [-1,1])mesh(ellipse,bronze,group,side*.168,.663,.02,.035,.075,.034);
  function drape(points,radii,material){
    const path=new T.CatmullRomCurve3(points.map(p=>vector(...p)));
    const geometry=new T.TubeGeometry(path,24,1,12,false);
    const p=geometry.attributes.position;
    const center=vector(0,0,0);
    for(let i=0;i<=24;i++){
      const t=i/24;
      path.getPointAt(t,center);
      const along=t*(radii.length-1);
      const a=Math.min(radii.length-2,Math.floor(along));
      const radius=T.MathUtils.lerp(radii[a],radii[a+1],along-a);
      for(let k=0;k<=12;k++){
        const n=i*13+k;
        p.setXYZ(n,center.x+(p.getX(n)-center.x)*radius,
          center.y+(p.getY(n)-center.y)*radius,center.z+(p.getZ(n)-center.z)*radius);
      }
    }
    geometry.computeVertexNormals();
    return mesh(geometry,material,group);
  }
  for(const side of [-1,1]){
    // The two shins cross in front of the pelvis at slightly different depths.
    drape([[side*.21,-.55,-.09],[side*.65,-.66,.05],[side*.77,-.73,.31],
      [side*.38,-.73,.50],[-side*.36,-.77,.57+side*.07]],[.19,.22,.185,.125,.084],fabric);
    const sole=mesh(ellipse,bronze,group,-side*.40,-.763,.61+side*.07,.15,.058,.083);
    sole.rotation.y=side*.38;
    drape([[side*.26,.19,.006],[side*.44,.05,.04],[side*.54,-.31,.17],
      [side*.54,-.52,.32],[side*.67,-.59,.46]],[.134,.112,.088,.071,.046],fabric);
    const hand=mesh(ellipse,bronze,group,side*.67,-.60,.48,.12,.05,.078);
    hand.rotation.z=-side*.18;
    for(let i=0;i<4;i++)mesh(ellipse,bronze,group,side*(.72+i*.024),-.595+i*.003,.53-i*.010,.034,.017,.018);
    for(let i=0;i<4;i++){
      drape([[side*(.05+i*.037),.25,.157],[side*(.09+i*.055),-.04,.204],
        [side*(.12+i*.067),-.33,.215],[side*(.16+i*.073),-.57,.247]],
        [.012,.014,.013,.008],folds);
    }
  }

  const halo=new T.Group();
  scene.add(halo);
  const ringMetal=new T.MeshStandardMaterial({color:gold,emissive:0xb16427,emissiveIntensity:1.55,metalness:.66,roughness:.36});
  mesh(new T.TorusGeometry(3.52,.026,10,160),ringMetal,halo);
  mesh(new T.TorusGeometry(3.54,.008,6,160),new T.MeshBasicMaterial({color:0xffe1a4}),halo);
  const additive=opacity=>new T.MeshBasicMaterial({color:gold,opacity,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending});
  mesh(new T.TorusGeometry(3.52,.065,8,144),additive(.13),halo);
  mesh(new T.TorusGeometry(3.52,.117,8,128),additive(.05),halo);

  scene.add(new T.HemisphereLight(0xefc49c,0x281416,1.24));
  function light(color,power,x,y,z) {
    const l=new T.DirectionalLight(color,power);
    l.position.set(x,y,z);
    scene.add(l);
  }
  light(0xffd197,3.1,1,3,-4);
  light(0xefbd8f,2.3,-4,2,3);
  light(0xa6a3bb,.8,3,1,3);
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
      const strength=1+.20*Math.sin(x*7.2+y*4.8)*Math.cos(z*6.7-y*3.2)
        +.13*Math.sin(z*11+x*13+y*9);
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
  const fragments=new T.InstancedMesh(basalt,stone,72);
  fragments.frustumCulled=false;
  scene.add(fragments);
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
      cursorVelocity.addScaledVector(target,dt*29).addScaledVector(cursor,-dt*29).multiplyScalar(Math.exp(-dt*10));
      cursor.addScaledVector(cursorVelocity,dt);
    }else cursor.set(0,0);
    const angle=progress*Math.PI*2+cursor.x*.18;
    const zoom=Math.sin(progress*Math.PI);
    const finale=T.MathUtils.smoothstep(progress,.9,1);
    const portraitFit=portrait?1.35+finale*Math.max(0,.62-camera.aspect):1;
    const distance=(13.2-zoom*2.1)*portraitFit;
    camera.position.set(Math.sin(angle)*distance,3.45+cursor.y*.72,Math.cos(angle)*distance);
    camera.lookAt(0,portrait?-.25:-.1,0);
    if(portrait)camera.translateY(-2.7);
    else camera.translateX(-1.35+3*T.MathUtils.smoothstep(progress,.045,.20)+.35*T.MathUtils.smoothstep(progress,.9,1));
    camera.updateMatrixWorld();
    group.position.y=Math.sin(time*.8)*.08;
    halo.position.y=.04+group.position.y;
    halo.rotation.set(Math.PI*.5-.419+cursor.y*.17,0,angle*.74+cursor.x*.13);
    for(let i=0;i<heroes.length;i++){
      const hero=heroes[i];
      const selected=hovered===i||index===i+1;
      const a=hero.angle+Math.sin(time*.20)*.21+Math.sin(time*.21+i)*.08+hero.drift*.45;
      const spread=animated?cursor.x*.15*Math.cos(a-angle)+cursor.y*.08:0;
      hero.speed+=(spread-hero.drift)*dt*20;
      hero.speed*=Math.exp(-dt*7);
      hero.drift+=hero.speed*dt;
      const r=3.75+hero.drift;
      hero.node.position.set(Math.sin(a)*r,-.04+Math.sin(a*2)*.64+hero.drift,Math.cos(a)*r);
      if(animated){
        hero.node.rotation.y+=dt*(selected?.17:.46);
        hero.node.rotation.x=.55*Math.sin(time*.34+i);
      }
      hero.mineral.opacity=selected?1:.55;
      hero.crystal.scale.setScalar(selected?1.45:1);
      projected.copy(hero.node.position).project(camera);
      const px=(1+projected.x)*width/2,py=(1-projected.y)*height/2;
      const safe=px>62&&px<width-62&&py>24&&py<height*(portrait?.56:.9)&&
        (portrait||index===0||px<width*.58);
      hero.button.hidden=!safe;
      if(safe)hero.button.style.transform=`translate3d(${Math.round(px-22)}px,${Math.round(py-22)}px,0)`;
    }
    for(let i=0;i<fragments.count;i++){
      const a=i*2.39996+time*(.10+(i%5)*.005);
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
