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
(async function mountTesseractLibrary() {
  const library = document.querySelector('.tesseract-library');
  if (!library) return;

  const stage = library.querySelector('.tesseract-stage');
  const runtime = document.getElementById('three-runtime');
  try {
    if (!window.THREE && runtime) {
      const script = document.createElement('script');
      script.textContent = runtime.textContent;
      document.body.append(script);
    } else if (!window.THREE) {
      await loadPortfolioThree();
    }
  } catch {
    return;
  }
  const T = window.THREE;
  if (!T) return;
  let renderer;
  try {
    renderer = new T.WebGLRenderer({alpha:true, antialias:true, powerPreference:'high-performance'});
  } catch {
    return;
  }
  renderer.setClearColor(0x040609,0);
  stage.append(renderer.domElement);

  const scene = new T.Scene();
  scene.fog = new T.FogExp2(0x040609,.041);
  const camera = new T.PerspectiveCamera(46,1,.15,64);
  const bronze = new T.Color('#C87D4B');
  const amber = new T.Color('#E09F6E');
  const silver = new T.Color('#DCE2EC');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const control = library.querySelector('.tesseract-motion');
  const position = new T.Vector3();
  const scale = new T.Vector3();
  const rotation = new T.Quaternion();
  const unitZ = new T.Vector3(0,0,1);
  const transform = new T.Matrix4();
  const cursor = new T.Vector2(0,0);
  const target = new T.Vector2(0,0);
  const hover = new T.Vector2(-3,-3);
  const uniforms = {time:{value:0}, hover:{value:hover}, warm:{value:amber}, cool:{value:silver}};
  const corridor = new T.Group();
  scene.add(corridor);

  const frame = new T.MeshStandardMaterial({color:0x65514c,metalness:.54,roughness:.48,envMapIntensity:.5});
  const glow = new T.MeshBasicMaterial({color:0x9c5b35});
  const box = new T.BoxGeometry();
  const color = new T.Color();
  const bookColors=[0x231712,0x2e1416,0x121a26,0x181a1e];
  const parchment=0xd8cfc0;
  const random = i => {
    const n = Math.sin(i*128.53+72.91)*42758.5453;
    return n-Math.floor(n);
  };
  function bindingTexture(kind) {
    const canvas=document.createElement('canvas');
    // Drawn at twice the layout resolution for crisper leather grain, cloth weave and gold foil.
    canvas.width=512; canvas.height=1024;
    const ink=canvas.getContext('2d');
    ink.scale(2,2);
    ink.fillStyle=kind==='pages'?'#e6e0d7':'#e3dbd4';
    ink.fillRect(0,0,256,512);
    if(kind==='catalog'||kind==='title'){
      ink.fillStyle=kind==='catalog'?'#352a23':'#71502b';
      ink.textAlign='center'; ink.textBaseline='middle';
      ink.font=kind==='catalog'?'bold 58px Georgia':'bold 57px Georgia';
      if(kind==='catalog'){
        ink.strokeStyle='#968372'; ink.lineWidth=8; ink.strokeRect(14,14,228,484);
        ['ATW','641.5','VOL. I'].forEach((word,i)=>ink.fillText(word,128,148+i*101));
      }else{
        ink.fillText('ARCHIVE',128,256,230);
      }
    }else if(kind==='pages'){
      for(let y=0;y<512;y++){
        ink.fillStyle=`rgba(65,40,27,${random(y)*.29})`;
        ink.fillRect(0,y,256,1);
      }
    }else if(kind==='cloth'){
      for(let x=0;x<256;x+=3){
        ink.fillStyle=x%2?'#b9b2ab':'#f2eae3';
        ink.fillRect(x,0,1,512);
      }
      for(let y=0;y<512;y+=3){
        ink.fillStyle='rgba(64,48,40,.15)';
        ink.fillRect(0,y,256,1);
      }
    }else{
      for(let i=0;i<7500;i++){
        ink.fillStyle=i%2?'#40322a24':'#fff9ee50';
        const x=random(i)*256,y=random(i+6011)*512;
        ink.fillRect(x,y,1+random(i+31)*3,1+random(i+23)*2);
      }
    }
    const texture=new T.CanvasTexture(canvas);
    texture.colorSpace=T.SRGBColorSpace;
    texture.anisotropy=renderer.capabilities.getMaxAnisotropy();
    return texture;
  }
  // Warm reading-room light probe so leather and gold foil carry soft specular reflections.
  const probe=new T.Scene();
  probe.add(new T.Mesh(new T.SphereGeometry(20,24,12),new T.MeshBasicMaterial({color:0x0a0706,side:T.BackSide})));
  for(const [hex,power,x,y,z] of [[0xffc98c,3,0,6,-8],[0xe09f6e,1.6,-7,-2,2],[0xdce2ec,.8,7,2,4]]){
    const lamp=new T.Mesh(new T.PlaneGeometry(6,3),new T.MeshBasicMaterial({color:new T.Color(hex).multiplyScalar(power),side:T.DoubleSide}));
    lamp.position.set(x,y,z); lamp.lookAt(0,0,0); probe.add(lamp);
  }
  const pmrem=new T.PMREMGenerator(renderer);
  scene.environment=pmrem.fromScene(probe,.04).texture;
  pmrem.dispose();
  const covers=['leather','cloth'].map(kind=>{
    const map=bindingTexture(kind);
    return kind==='leather'
      ? new T.MeshPhysicalMaterial({color:0xffffff,map,bumpMap:map,bumpScale:.018,roughness:.62,
          clearcoat:.35,clearcoatRoughness:.42,envMapIntensity:.55})
      : new T.MeshPhysicalMaterial({color:0xffffff,map,bumpMap:map,bumpScale:.012,roughness:.86,
          sheen:.5,sheenRoughness:.6,sheenColor:new T.Color(0xc8a07a),envMapIntensity:.3});
  });
  const paper=new T.MeshStandardMaterial({color:0xffffff,map:bindingTexture('pages'),roughness:.96,envMapIntensity:.08});
  const foil=new T.MeshStandardMaterial({color:0xd4a764,map:bindingTexture('title'),metalness:.9,roughness:.28,
    emissive:0x2a1606,emissiveIntensity:.3,envMapIntensity:1.4});
  const labels=new T.MeshStandardMaterial({color:0xb8ac95,map:bindingTexture('catalog'),roughness:.9,envMapIntensity:.15});
  const tilt=new T.Quaternion(),unitX=new T.Vector3(1,0,0);
  function batch(parts,material) {
    const mesh = new T.InstancedMesh(box,material,parts.length);
    parts.forEach(([x,y,z,w,h,d,angle,paint,lean=0],i) => {
      position.set(x,y,z);
      scale.set(w,h,d);
      rotation.setFromAxisAngle(unitZ,angle).multiply(tilt.setFromAxisAngle(unitX,lean));
      transform.compose(position,rotation,scale);
      mesh.setMatrixAt(i,transform);
      if(paint!==undefined)mesh.setColorAt(i,color.setHex(paint));
    });
    mesh.computeBoundingSphere();
    return mesh;
  }

  const filamentMaterial = new T.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`
      attribute float along, tint;
      uniform float time;
      uniform vec2 hover;
      varying float intensity, tone;
      void main(){
        vec4 view=modelViewMatrix*vec4(position,1.);
        vec4 clip=projectionMatrix*view;
        vec2 p=clip.xy/max(.01,clip.w);
        float distanceToPointer=length(p-hover);
        float nearPointer=exp(-6.*distanceToPointer);
        clip.y += clip.w*sin(along*23.-time*9.)*sin(along*3.14159)*nearPointer*.037;
        clip.x += clip.w*sin(along*16.+time*6.)*sin(along*3.14159)*nearPointer*.012;
        float depth=-view.z;
        intensity=(.30+.51*nearPointer+.09*sin(time*1.7+along*13.))
          *smoothstep(1.4,5.,depth)*(1.-smoothstep(18.,47.,depth));
        tone=tint;
        gl_Position=clip;
      }`,
    fragmentShader:`
      uniform vec3 warm,cool;
      varying float intensity,tone;
      void main(){
        gl_FragColor=vec4(mix(warm,cool,tone)*(1.+.35*intensity),intensity*.6);
        #include <colorspace_fragment>
      }`,
  });

  const beamMaterial = new T.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, side:T.DoubleSide, blending:T.AdditiveBlending,
    vertexShader:`
      varying vec2 beam,screen;
      varying float depth;
      void main(){
        vec4 view=modelViewMatrix*vec4(position,1.);
        vec4 p=projectionMatrix*view;
        beam=uv; depth=-view.z; screen=p.xy/max(.01,p.w);
        gl_Position=p;
      }`,
    fragmentShader:`
      varying vec2 beam,screen;
      varying float depth;
      uniform float time;
      uniform vec2 hover;
      uniform vec3 warm,cool;
      void main(){
        float width=mix(.13,.49,beam.y);
        float x=abs(beam.x-.5)/width;
        float falloff=1.-smoothstep(.02,1.,x);
        float lengthFade=smoothstep(0.,.07,beam.y)*(1.-smoothstep(.59,1.,beam.y));
        float pulse=.87+.13*sin(time*.78+beam.y*6.);
        float shimmer=.74+.26*sin(beam.x*94.+beam.y*10.-time*.67);
        float nearPointer=exp(-7.*length(screen-hover));
        float range=smoothstep(1.,4.,depth)*(1.-smoothstep(16.,44.,depth));
        float alpha=falloff*lengthFade*shimmer*pulse*range*(.205+.24*nearPointer);
        gl_FragColor=vec4(mix(warm,cool,pow(falloff,4.)*.64),alpha);
        #include <colorspace_fragment>
      }`,
  });

  const moteSeeds=[];
  for(let i=0;i<70;i++)moteSeeds.push((random(i+401)-.5)*2,(random(i+517)-.5)*10,(random(i+633)-.5)*.5);
  const moteGeometry=new T.BufferGeometry();
  moteGeometry.setAttribute('position',new T.Float32BufferAttribute(moteSeeds,3));
  const moteMaterial=new T.ShaderMaterial({
    uniforms:{time:uniforms.time,warm:uniforms.warm,density:{value:1}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`uniform float time,density; varying float glow;
      void main(){
        vec3 p=position;
        float seed=fract(p.x*7.13+p.z*13.7);
        p.y=mod(p.y+5.+time*(.08+.1*seed),10.)-5.;
        float spread=mix(.2,.75,(5.-p.y)/10.);
        p.x=p.x*spread*1.6+sin(time*.4+seed*20.)*.08;
        vec4 view=modelViewMatrix*vec4(p,1.);
        float depth=-view.z;
        glow=smoothstep(-4.6,-2.5,p.y)*(1.-smoothstep(1.,4.8,p.y))*smoothstep(1.,4.,depth)*(1.-smoothstep(14.,36.,depth))
          *(.55+.45*sin(time*1.3+seed*40.));
        gl_PointSize=density*clamp(9./max(1.,depth),1.,4.);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`uniform vec3 warm; varying float glow;
      void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(warm*1.3,exp(-r*r*5.)*glow*.7);
        #include <colorspace_fragment>
      }`,
  });

  const span = 14;
  const count = 8;
  const loopSpan = span*count;
  function makeBay(index) {
    const bay = new T.Group();
    const structure=[], bindings=[[],[]], pages=[], trims=[], catalog=[], shelfLights=[], strings=[], along=[], tint=[];
    // Four inward-facing bookshelf walls are assembled in the same local coordinates.
    for(let side=0;side<4;side++){
      const angle=side*Math.PI/2;
      const c=Math.cos(angle), s=Math.sin(angle);
      const add=(parts,x,y,z,w,h,d,paint,lean) => parts.push([x*c-y*s,x*s+y*c,z,w,h,d,angle,paint,lean]);
      for(const boundary of [-5.3,5.3]){
        add(structure,5.06,boundary,0,.32,.29,span-.32);
        add(structure,5.01,0,boundary*1.28,.43,10.7,.28);
      }
      add(structure,5.53,0,0,.31,10.75,span-.3);
      for(let shelf=0;shelf<7;shelf++){
        const y=-4.97+shelf*1.57;
        add(structure,5.19,y,0,.81,.11,span-.41);
        add(shelfLights,4.78,y+.056,0,.045,.028,span-.48);
        for(let i=0;i<46;i++){
          const seed=(index*137+side*81+shelf*23)*47+i;
          if(random(seed+33)<.063)continue;
          const z=-6.55+i*.288, h=.44+random(seed)*.82, w=.106+random(seed+2)*.15;
          const front=4.94+random(seed+5)*.17;
          const depth=.28+random(seed+15)*.21;
          const lean=(random(seed+29)-.5)*.08;
          const binding=bindings[seed%2], dye=bookColors[Math.floor(random(seed+2)*4)];
          const part=(parts,x,cy,cz,dx,dy,dz,paint)=>
            add(parts,front+x,y+.06+cy*Math.cos(lean)-cz*Math.sin(lean),
              z+cy*Math.sin(lean)+cz*Math.cos(lean),dx,dy,dz,paint,lean);
          part(binding,.025,h*.5,0,.05,h,w,dye);
          for(const side of [-1,1])part(binding,depth*.5,h*.5,side*(w-.015)*.5,depth,h,.015,dye);
          part(pages,depth*.5,h*.5,0,depth-.07,h-.036,w-.038,parchment);
          for(const hub of [.16,.79])part(binding,-.004,h*hub,0,.019,.023,w*.94,dye);
          part(trims,-.012,h*.59,0,.004,.032,w*.71);
          part(trims,-.012,h*.64,0,.004,.010,w*.52);
          if(seed%4===0)part(catalog,-.013,h*.09,0,.004,.04,w*.66);
        }
      }
    }
    bay.add(batch(structure,frame),batch(pages,paper),batch(trims,foil),batch(catalog,labels),batch(shelfLights,glow));
    bindings.forEach((parts,i)=>bay.add(batch(parts,covers[i])));
    for(let corner=0;corner<4;corner++){
      const x=corner<2?-1:1, y=corner%2?-1:1;
      for(let thread=0;thread<4;thread++){
        const first=new T.Vector3(x*(4.55+thread*.19),y*4.98,-6.8);
        const end=new T.Vector3(x*4.97,y*(4.07-thread*.25),6.8);
        const guide=new T.Vector3(x*(3.0+thread*.44),y*3.05,-.4+thread*.52);
        const curve=new T.QuadraticBezierCurve3(first,guide,end).getPoints(16);
        for(let k=1;k<curve.length;k++)for(const n of [k-1,k]){
          const p=curve[n]; strings.push(p.x,p.y,p.z);
          along.push(n/16); tint.push(thread%3===0?1:0);
        }
      }
    }
    const fibers=new T.BufferGeometry();
    fibers.setAttribute('position',new T.Float32BufferAttribute(strings,3));
    fibers.setAttribute('along',new T.Float32BufferAttribute(along,1));
    fibers.setAttribute('tint',new T.Float32BufferAttribute(tint,1));
    bay.add(new T.LineSegments(fibers,filamentMaterial));

    const lights = new T.Group();
    for(const side of [-1,1]){
      const plane = new T.Mesh(beamGeometry,beamMaterial);
      plane.position.set(side*(3.4+random(index+5)*.52),0,-4.4+random(index+14)*8.8);
      plane.rotation.set(.27,side*.54,side*.24);
      const cross = new T.Mesh(beamGeometry,beamMaterial);
      cross.rotation.y = Math.PI/2;
      plane.add(cross,new T.Points(moteGeometry,moteMaterial));
      lights.add(plane);
    }
    bay.add(lights);
    corridor.add(bay);
    return bay;
  }

  const beamGeometry = new T.PlaneGeometry(3.2,10.5);
  const beamUV = beamGeometry.attributes.uv;
  for(let i=0;i<beamUV.count;i++)beamUV.setY(i,1-beamUV.getY(i));
  const bays = Array.from({length:count},(_,i)=>makeBay(i));
  scene.add(new T.HemisphereLight(0xd7dfea,0x704126,1.15));
  const key = new T.PointLight(bronze,55,26);
  key.position.set(0,1.8,-5);
  const farLight = new T.PointLight(amber,66,27);
  farLight.position.set(0,-1.1,-21);
  scene.add(key,farLight);

  const mod=(x,n)=>((x%n)+n)%n;
  const pace=atwPace(w=>w<=768?1.5:1.6);
  pace.onChange=()=>resize();
  let width=1,height=1,widthFactor=1,targetTravel=0,travel=0,travelVelocity=0,idle=0,time=0,last=0,request=0;
  let paused=false,lost=false,touchX=0,touchY=0;
  const moving=()=>!paused&&!reduced.matches;
  function updateScroll() {
    targetTravel=(scrollY/Math.max(1,height))*span*1.55;
    invalidate();
  }
  function resize() {
    width=stage.clientWidth||innerWidth;
    height=stage.clientHeight||innerHeight;
    camera.aspect=width/height;
    widthFactor=width<=768&&camera.aspect<1?1.45:1;
    camera.fov=widthFactor>1?55:46;
    camera.updateProjectionMatrix();
    corridor.scale.x=widthFactor;
    renderer.setPixelRatio(pace.ratio(width,height));
    renderer.setSize(width,height,false);
    moteMaterial.uniforms.density.value=renderer.getPixelRatio();
    updateScroll();
  }

  function draw(now) {
    request=0;
    if(lost||document.hidden)return;
    if(moving()&&Math.abs(targetTravel-travel)<.01&&pace.skip(now)){request=requestAnimationFrame(draw);return;}
    const dt=last?Math.min((now-last)/1000,.05):1/60;
    last=now;
    const animate=moving();
    const lag=targetTravel-travel;
    const blend=1-Math.pow(.94,dt*60);
    // Critically damped spring (about 0.3 s settle) gives the dive inertia without overshoot.
    if(animate){
      const omega=2/.3, x=omega*dt, decay=1/(1+x+.48*x*x+.235*x*x*x);
      const change=travel-targetTravel, temp=(travelVelocity+omega*change)*dt;
      travelVelocity=(travelVelocity-omega*temp)*decay;
      travel=targetTravel+(change+temp)*decay;
    }else{travel=targetTravel;travelVelocity=0;}
    if(animate){
      time+=dt;
      idle=mod(idle+dt*.88,loopSpan);
      cursor.lerp(target,blend);
    }else cursor.set(0,0);
    uniforms.time.value=time;
    const cameraZ=-(travel+idle);
    for(let i=0;i<count;i++){
      // The seam is beyond the front clip plane and beyond the back fog curtain.
      bays[i].position.z=mod(-i*span-cameraZ+loopSpan*.5,loopSpan)-loopSpan*.5-5.2;
    }
    const bank=animate?T.MathUtils.clamp(lag*.0022,-.065,.065):0;
    camera.position.set(cursor.x*.6,cursor.y*.36,widthFactor>1?1.9:0);
    camera.rotation.set(cursor.y*.035,-cursor.x*.046,Math.sin(time*.23)*.046+bank-cursor.x*.023);
    renderer.render(scene,camera);
    pace.mark(now,dt);
    if(!library.dataset.libraryReady)library.dataset.libraryReady='true';
    if(animate)invalidate();
  }
  function invalidate() {
    if(!request&&!lost&&!document.hidden)request=requestAnimationFrame(draw);
  }

  function pointer(event) {
    if(event.pointerType==='touch'||!moving())return;
    target.set(event.clientX/width*2-1,1-event.clientY/height*2);
    hover.copy(target);
  }
  function releasePointer() {
    target.set(0,0);
    hover.set(-3,-3);
    invalidate();
  }
  addEventListener('pointermove',pointer,{passive:true});
  document.documentElement.addEventListener('pointerleave',releasePointer);
  addEventListener('touchstart',event=>{
    if(event.touches.length!==1)return;
    touchX=event.touches[0].clientX; touchY=event.touches[0].clientY;
  },{passive:true});
  addEventListener('touchmove',event=>{
    if(event.touches.length!==1||!moving())return;
    const touch=event.touches[0];
    target.set(T.MathUtils.clamp((touch.clientX-touchX)/90,-1,1),
      T.MathUtils.clamp((touchY-touch.clientY)/145,-1,1));
    hover.set(touch.clientX/width*2-1,1-touch.clientY/height*2);
  },{passive:true});
  addEventListener('touchend',releasePointer,{passive:true});
  addEventListener('touchcancel',releasePointer,{passive:true});
  addEventListener('scroll',updateScroll,{passive:true});
  addEventListener('resize',resize,{passive:true});
  control.hidden=reduced.matches;
  control.addEventListener('click',()=>{
    paused=!paused;
    control.setAttribute('aria-pressed',String(paused));
    control.textContent=paused?'Resume scene motion':'Pause scene motion';
    library.toggleAttribute('data-motion-paused',paused);
    releasePointer();
  });
  reduced.addEventListener('change',()=>{control.hidden=reduced.matches;last=0;releasePointer();});
  document.addEventListener('visibilitychange',()=>{last=0;invalidate();});
  renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true;});
  renderer.domElement.addEventListener('webglcontextrestored',()=>{lost=false;last=0;resize();});
  renderer.compile(scene,camera);
  resize();
  invalidate();
})();
