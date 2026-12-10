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
(async function mountSystemsWeb() {
  const page = document.querySelector('.web-experience');
  if (!page) return;

  const stage = page.querySelector('.web-stage');
  const embedded = document.getElementById('three-runtime');
  try {
    if (!window.THREE && embedded) {
      const runtime = document.createElement('script');
      runtime.textContent = embedded.textContent;
      document.body.append(runtime);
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

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(45, 1, .1, 125);
  renderer.setClearColor(0x040609, 0);
  renderer.domElement.setAttribute('aria-hidden', 'true');
  stage.append(renderer.domElement);

  const silver = new T.Color('#DCE2EC');
  const copper = new T.Color('#C87D4B');
  const teal = new T.Color('#14B8A6');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const motion = page.querySelector('.web-motion');
  const letters = [...page.querySelectorAll('.web-letter')];
  const chapters = [...page.querySelectorAll('[data-web-node]')];
  const hubLayer = page.querySelector('.web-hubs');
  const vector = (x,y,z) => new T.Vector3(x,y,z);
  const clamp = T.MathUtils.clamp;
  const ease = x => { x = clamp(x,0,1); return x*x*(3-2*x); };
  const up = vector(0,1,0);
  const pointer = new T.Vector2(-4,-4);
  const pluck = new T.Vector2(-4,-4);
  const uniforms = {
    silk:{value:silver}, emerald:{value:teal}, pointer:{value:pointer}, pluck:{value:pluck},
    aperture:{value:new T.Vector4()},
    clock:{value:0}, medallionOrigin:{value:vector(0,0,0)}, ignition:{value:-10}, copper:{value:copper}, strike:{value:-10}, selected:{value:-1}, aspect:{value:1},
  };

  const silkMaterial = new T.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`
      attribute float strength;
      attribute float hub;
      attribute float previousHub;
      attribute float tension;
      varying float light;
      varying float inspect;
      varying float pulse;
      uniform vec2 pointer, pluck;
      uniform float clock, strike, selected, aspect, ignition;
      uniform vec3 medallionOrigin;
      uniform vec4 aperture;
      void main(){
        vec4 view = modelViewMatrix * vec4(position,1.);
        vec4 clip = projectionMatrix * view;
        vec2 screen = clip.xy / max(.01,clip.w);
        vec2 metric = vec2(aspect,1.);
        float nearPointer = exp(-22.*length((screen-pointer)*metric));
        float nearStrike = exp(-14.*length((screen-pluck)*metric));
        float age = max(0.,clock-strike);
        float wave = sin(age*27.-length((screen-pluck)*metric)*32.)*exp(-age*3.8);
        clip.y += clip.w*tension*(.033*nearPointer+.13*nearStrike*wave);
        float current = step(.5,hub)*(1.-step(.1,abs(hub-selected)));
        float previous = step(.5,previousHub)*(1.-step(.1,abs(previousHub-selected)));
        inspect = max(current,previous);
        float travel = clock-ignition;
        float radius = distance(position,medallionOrigin);
        float front = (radius-travel*12.)*.77;
        pulse = inspect*step(0.,travel)*exp(-travel*1.65-front*front);
        light = strength * (1.+nearPointer*.9) * smoothstep(2.,6.,-view.z)
          * (1.-smoothstep(18.,52.,-view.z));
        // The empty area spans nearby silk planes so far threads don't fill
        // the opening as the camera passes from one layer to the next.
        vec3 gap = position-aperture.xyz;
        gap.z *= .35;
        light *= smoothstep(aperture.w*.72,aperture.w+.18,length(gap));
        gl_Position=clip;
      }`,
    fragmentShader:`
      varying float light, inspect, pulse;
      uniform vec3 silk, emerald, copper;
      void main(){
        vec3 hue = mix(silk,emerald,.48*inspect);
        hue = mix(hue,mix(emerald,copper,smoothstep(.15,.8,pulse)),clamp(pulse*2.,0.,1.));
        gl_FragColor=vec4(hue,light*(1.+.70*inspect+5.*pulse));
        #include <colorspace_fragment>
      }`,
  });

  const identities = [
    {mark:'CV', label:'CASH FORECAST / MARGIN', accent:'#14B8A6', metal:'#DCE2EC'},
    {mark:'CA', label:'COHORTS / CLTV', accent:'#10B981', metal:'#74998E'},
    {mark:'FR', label:'AL AIN / DISPATCH', accent:'#C87D4B', metal:'#DCE2EC'},
    {mark:'VD', label:'DUAL VERIFICATION', accent:'#D8A657', metal:'#14B8A6'},
    {mark:'.PULSE', label:'72 BPM', accent:'#C87D4B', metal:'#14B8A6'},
  ];
  const medallionRadius = 1.21;
  const bezelGeometry = new T.TorusGeometry(medallionRadius, .034, 10, 64);
  const glassGeometry = new T.CylinderGeometry(medallionRadius, medallionRadius-.055, .18, 64)
    .rotateX(Math.PI/2);
  const faceGeometry = new T.CircleGeometry(medallionRadius-.035, 64);
  const traceGlowGeometry = new T.SphereGeometry(.041, 10, 8);
  const dispatchRoute = [[-.57,-.58],[-.43,-.35],[-.18,-.42],[-.04,-.23],[.14,-.35],[.34,-.24],[.54,-.48]];
  const heartbeat = [[-.62,-.40],[-.44,-.40],[-.34,-.32],[-.24,-.40],[-.12,-.40],
    [-.06,-.55],[.02,-.12],[.11,-.62],[.19,-.37],[.31,-.37],[.40,-.29],[.51,-.40],[.62,-.40]];

  function makeFace({mark,label,accent,metal}) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    const glass = ctx.createRadialGradient(430,240,45,512,512,560);
    glass.addColorStop(0,'#243338');
    glass.addColorStop(.62,'#0b171b');
    glass.addColorStop(1,'#070b10');
    ctx.fillStyle = glass;
    ctx.fillRect(0,0,1024,1024);
    ctx.lineWidth = 2;
    ctx.strokeStyle = metal;
    ctx.globalAlpha = .65;
    ctx.beginPath();
    ctx.arc(512,512,466,0,Math.PI*2);
    ctx.stroke();
    ctx.globalAlpha = .52;
    ctx.strokeStyle = accent;
    ctx.beginPath();
    ctx.moveTo(250,513);
    ctx.lineTo(774,513);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 27px sans-serif';
    ctx.fillStyle = '#cce3e3';
    ctx.fillText(label,512,824);
    ctx.font = mark === '.PULSE' ? '700 154px sans-serif' : '700 236px sans-serif';
    const lettering = ctx.createLinearGradient(0,190,0,495);
    lettering.addColorStop(0,'#f6fafc');
    lettering.addColorStop(.65,accent);
    lettering.addColorStop(1,metal);
    ctx.shadowColor = accent;
    ctx.shadowBlur = 25;
    ctx.fillStyle = lettering;
    ctx.fillText(mark,512,371);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return texture;
  }

  function trace(points, material) {
    const path = new T.CurvePath();
    points.slice(1).forEach(([x,y],i) => {
      path.add(new T.LineCurve3(vector(...points[i],0),vector(x,y,0)));
    });
    return {
      path,
      mesh:new T.Mesh(new T.TubeGeometry(path,points.length*4,.011,5,false),material),
    };
  }

  function makeEmblem(identity, index) {
    const crown = new T.Group();
    const glass = new T.MeshPhysicalMaterial({
      color:0x11181e, roughness:.14, clearcoat:1, metalness:.37,
      transparent:true, opacity:.88, depthWrite:false,
    });
    const rim = new T.MeshPhysicalMaterial({
      color:identity.metal, metalness:.73, roughness:.29, clearcoat:1,
      emissive:identity.accent, emissiveIntensity:.08, transparent:true, depthWrite:false,
    });
    const texture = makeFace(identity);
    const face = new T.MeshPhysicalMaterial({
      map:texture, emissiveMap:texture, emissive:0xffffff, emissiveIntensity:.35,
      roughness:.14, clearcoat:1, transparent:true, opacity:.88, depthWrite:false,
    });
    const detail = new T.MeshStandardMaterial({
      color:identity.metal, emissive:identity.accent, emissiveIntensity:.35,
      roughness:.27, transparent:true, depthWrite:false,
    });
    const backlight = new T.ShaderMaterial({
      transparent:true, depthWrite:false, blending:T.AdditiveBlending,
      uniforms:{tint:{value:new T.Color(identity.accent)}, level:{value:0}},
      vertexShader:'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 vUv; uniform vec3 tint; uniform float level;
        void main(){ float r=length(vUv-.5)*2.; float halo=exp(-r*r*3.2)*(1.-smoothstep(.8,1.,r));
          gl_FragColor=vec4(tint,halo*level); }`,
    });
    const glowPlate = new T.Mesh(new T.PlaneGeometry(medallionRadius*3.4,medallionRadius*3.4),backlight);
    glowPlate.position.z = -.16;
    glowPlate.renderOrder = -1;
    crown.add(glowPlate);
    const housing = new T.Mesh(glassGeometry,glass);
    const enamel = new T.Mesh(faceGeometry,face);
    enamel.position.z = .105;
    const bezel = new T.Mesh(bezelGeometry,rim);
    bezel.position.z = .095;
    const preview = new T.Group();
    preview.position.z = .19;
    crown.add(housing,enamel,bezel,preview);
    let runner, runnerPath, seal;

    if(index===0) {
      const bars = new T.BoxGeometry(.068,1,.055);
      [.08,.16,.12,.23,.27,.21].forEach((height,i) => {
        const bar = new T.Mesh(bars,detail);
        bar.scale.y = height;
        bar.position.set(-.53+i*.114,-.61+height/2,0);
        preview.add(bar);
      });
      preview.add(trace([[-.6,-.51],[-.40,-.43],[-.17,-.48],[.03,-.33],[.22,-.37],[.54,-.24]],detail).mesh);
    } else if(index===1) {
      for(const [radius,sweep,angle] of [[.17,4.7,.5],[.116,3.6,1.1]]) {
        const ring = new T.Mesh(new T.TorusGeometry(radius,.016,8,35,sweep),detail);
        ring.position.set(-.37,-.41,0);
        ring.rotation.z = angle;
        preview.add(ring);
      }
      const curve = new T.CubicBezierCurve3(vector(-.09,-.54,0),vector(.11,-.54,0),
        vector(.21,-.23,0),vector(.56,-.26,0));
      preview.add(new T.Mesh(new T.TubeGeometry(curve,24,.014,6,false),detail));
    } else if(index===2) {
      const route = trace(dispatchRoute,detail);
      runnerPath = route.path;
      preview.add(route.mesh,trace([[-.43,-.35],[-.37,-.58],[-.12,-.60],[.14,-.35]],detail).mesh);
      for(const [x,y] of dispatchRoute) {
        const node = new T.Mesh(traceGlowGeometry,detail);
        node.scale.setScalar(.65);
        node.position.set(x,y,0);
        preview.add(node);
      }
      runner = new T.Mesh(traceGlowGeometry,detail);
      preview.add(runner);
    } else if(index===3) {
      const shield = [[-.15,.12],[0,.16],[.15,.12],[.13,-.015],[.07,-.10],[0,-.145],
        [-.07,-.10],[-.13,-.015],[-.15,.12]];
      seal = new T.Group();
      seal.position.y = -.42;
      for(const x of [-.14,.14]) {
        const outline = trace(shield,detail).mesh;
        outline.position.set(x,0,x>0?.04:0);
        seal.add(outline);
      }
      seal.add(trace([[-.06,-.01],[-.01,-.06],[.085,.05]],detail).mesh);
      preview.add(seal);
    } else {
      const waveform = trace(heartbeat,detail);
      runnerPath = waveform.path;
      runner = new T.Mesh(traceGlowGeometry,detail);
      preview.add(waveform.mesh,runner);
    }
    scene.add(crown);
    return {crown,glass,rim,face,detail,backlight,runner,runnerPath,seal,glow:0};
  }

  const hubs = chapters.map((chapter,index) => {
    const center = vector(2.5 + Math.sin(index*1.65)*1.2, Math.cos(index*1.43)*1.05, -11-index*12);
    const emblem = makeEmblem(identities[index],index);
    emblem.crown.position.copy(center);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'web-hub';
    button.hidden = true;
    button.setAttribute('aria-label', 'Inspect '+chapter.querySelector('h2').textContent);
    button.setAttribute('aria-pressed','false');
    hubLayer.append(button);
    return {center,button,chapter,id:index+1,shown:false,...emblem};
  });

  function silk(lines, strength, hub=0, previousHub=0) {
    const position=[], tension=[], power=[], owners=[];
    for (const points of lines) {
      for (let i=1;i<points.length;i++) {
        for (const j of [i-1,i]) {
          position.push(points[j].x,points[j].y,points[j].z);
          tension.push(Math.sin(Math.PI*j/(points.length-1)));
          power.push(strength);
          owners.push(hub);
        }
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
    geometry.setAttribute('tension',new T.Float32BufferAttribute(tension,1));
    geometry.setAttribute('strength',new T.Float32BufferAttribute(power,1));
    geometry.setAttribute('hub',new T.Float32BufferAttribute(owners,1));
    geometry.setAttribute('previousHub',new T.BufferAttribute(new Float32Array(owners.length).fill(previousHub),1));
    const strands=new T.LineSegments(geometry,silkMaterial);
    scene.add(strands);
    return strands;
  }

  const dew=[];
  const finalCenter=vector(0,0,-74);
  const finalThread=new T.LineCurve3(hubs.at(-1).center,finalCenter);
  const finalSilk=silk([finalThread.getPoints(36)],.4,5).geometry;
  const engaged=silk(Array.from({length:8},(_,i)=>{
    const angle=i*Math.PI/4;
    return new T.LineCurve3(finalCenter,vector(Math.cos(angle)*2.4,Math.sin(angle)*2.1,-74)).getPoints(12);
  }),.24).geometry;
  const centerGlow=new T.Mesh(new T.TorusGeometry(.55,.012,6,48),
    new T.MeshBasicMaterial({color:teal,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  centerGlow.position.copy(finalCenter);
  centerGlow.visible=false;
  scene.add(centerGlow);
  engaged.setDrawRange(0,0);
  finalSilk.setDrawRange(0,0);
  const webCenters=[vector(2.3,.5,0),...hubs.map(hub=>hub.center),finalCenter];
  webCenters.forEach((center,layer) => {
    const spokes=12, rings=8;
    const point=(ray,r) => {
      const angle=ray/spokes*Math.PI*2+layer*.24;
      const radius=r*(1+.14*Math.sin(angle*3+layer));
      return vector(center.x+Math.cos(angle)*radius,center.y+Math.sin(angle)*radius*.78,
        center.z+Math.sin(angle+layer)*r*.37-r*.085);
    };
    const radial=Array.from({length:spokes},(_,ray)=>
      Array.from({length:19},(_,step)=>point(ray,step*.57)));
    silk(radial,layer===0?.23:.16,layer<6?layer:0);
    const curves=[];
    for(let ring=1;ring<=rings;ring++){
      const radius=ring*1.19;
      for(let ray=0;ray<spokes;ray++){
        const a=point(ray,radius), b=point(ray+1,radius+.10);
        const curve=Array.from({length:9},(_,i)=>{
          const t=i/8;
          const p=a.clone().lerp(b,t);
          p.lerp(center,.14*Math.sin(Math.PI*t));
          return p;
        });
        curves.push(curve);
        if((ray+ring+layer)%3===0) dew.push(curve[(ray+ring)%7+1]);
      }
    }
    silk(curves,layer===0?.23:.19,layer<6?layer:0);
  });

  const connections=hubs.map((hub,index)=>{
    const previous=webCenters[index];
    const paths=Array.from({length:5},(_,branch)=>{
      const a=branch*.7;
      const start=previous.clone().add(vector(Math.sin(a)*2,Math.cos(a)*2,0));
      const guide=start.clone().lerp(hub.center,.48).add(vector((branch-2)*1.06,-.6,-1));
      return new T.QuadraticBezierCurve3(start,guide,hub.center).getPoints(36);
    });
    // Interleave the five strands so they tension together.
    const sections=[];
    for(let i=1;i<paths[0].length;i++) for(const path of paths) sections.push(path.slice(i-1,i+1));
    const connection=silk(sections,.38,hub.id,index);
    connection.geometry.attributes.tension.array.fill(.8);
    connection.geometry.setDrawRange(0,0);
    return connection.geometry;
  });

  const glints = new T.BufferGeometry().setFromPoints(dew);
  glints.setAttribute('seed',new T.Float32BufferAttribute(dew.map((_,i)=>(i*.6180339)%1),1));
  const glintsDraw=new T.Points(glints,new T.ShaderMaterial({
    uniforms:{clock:uniforms.clock, density:{value:1}, pointer:uniforms.pointer, pluck:uniforms.pluck,
      strike:uniforms.strike, aspect:uniforms.aspect, aperture:uniforms.aperture},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute float seed; uniform float clock,density,strike,aspect;
      uniform vec2 pointer,pluck; uniform vec4 aperture;
      varying float shine, blur;
      void main(){
        vec4 view=modelViewMatrix*vec4(position,1.);
        float depth=-view.z;
        // Beads ride the same pluck wave as the silk and catch extra light near the cursor.
        vec4 clip=projectionMatrix*view;
        vec2 screen=clip.xy/max(.01,clip.w), metric=vec2(aspect,1.);
        float nearPointer=exp(-22.*length((screen-pointer)*metric));
        float nearStrike=exp(-14.*length((screen-pluck)*metric));
        float age=max(0.,clock-strike);
        float wave=sin(age*27.-length((screen-pluck)*metric)*32.)*exp(-age*3.8);
        clip.y+=clip.w*.8*(.033*nearPointer+.13*nearStrike*wave);
        vec3 gap=position-aperture.xyz; gap.z*=.35;
        float open=smoothstep(aperture.w*.72,aperture.w+.18,length(gap));
        blur=clamp(abs(depth-10.)*.07,0.,1.);
        shine=(.48+.77*pow(.5+.5*sin(clock*1.5+seed*53.),4.)+1.1*pow(.5+.5*sin(clock*2.3+seed*91.),24.))
          * smoothstep(2.,5.,depth)*(1.-smoothstep(20.,57.,depth))*open*(1.+.8*nearPointer);
        gl_PointSize=density*clamp(17./max(1.,depth)+blur*(4.+seed*5.),1.8,10.);
        gl_Position=clip;
      }`,
    fragmentShader:`
      varying float shine, blur;
      void main(){
        vec2 d=(gl_PointCoord-.5)*2.;
        float r=length(d);
        // Soft bead, white-hot specular core and a fine four-point glint for in-focus drops.
        float bead=exp(-r*r*6.)+.4*exp(-r*r*44.);
        float core=exp(-r*r*140.);
        float star=(exp(-abs(d.x)*30.)*exp(-abs(d.y)*4.)+exp(-abs(d.y)*30.)*exp(-abs(d.x)*4.))*(1.-blur);
        vec3 tone=mix(vec3(.75,.86,1.),vec3(1.),core);
        gl_FragColor=vec4(tone,(bead+1.6*core+.55*star*smoothstep(.9,1.4,shine))*shine*mix(.92,.22,blur)*(1.-smoothstep(.7,1.,r)));
      }`,
  }));
  scene.add(glintsDraw);

  scene.add(new T.HemisphereLight(0xdce2ec,0x482618,2.05));
  const edgeLight=new T.DirectionalLight(0xd7e8ff,2.4);
  edgeLight.position.set(-3,7,8); scene.add(edgeLight);
  const rimLight=new T.DirectionalLight(0xffa86c,2.25);
  rimLight.position.set(5,-2,1); scene.add(rimLight);
  const darkShell=new T.MeshStandardMaterial({color:0x1c1a1b,metalness:.04,roughness:.88});
  const copperShell=new T.MeshStandardMaterial({color:0x684332,metalness:.02,roughness:.91});
  // Grazing silver rim so the silhouette and bristles read against the dark corridor.
  const rimSilver={rimColor:{value:new T.Color(0xdce2ec)}};
  function addRim(material,strength){
    material.onBeforeCompile=shader=>{
      shader.uniforms.rimColor=rimSilver.rimColor;
      shader.fragmentShader='uniform vec3 rimColor;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
        `float rimFacing=1.-clamp(dot(normalize(normal),normalize(vViewPosition)),0.,1.);
        outgoingLight+=rimColor*pow(rimFacing,3.)*${strength.toFixed(2)};
        #include <opaque_fragment>`);
    };
  }
  const spider=new T.Group();
  scene.add(spider);
  const sphere=new T.SphereGeometry(1,20,12);
  const bone=new T.CylinderGeometry(1,.73,1,8);
  function joint(material,x,y,z,sx,sy,sz) {
    const part=new T.Mesh(sphere,material);
    part.position.set(x,y,z); part.scale.set(sx,sy,sz); spider.add(part);
    return part;
  }
  const follicle=new T.ConeGeometry(1,1,3);
  follicle.translate(0,.5,0);
  const bristleMaterial=new T.MeshStandardMaterial({color:0xffffff,roughness:.62});
  addRim(darkShell,.38); addRim(copperShell,.3); addRim(bristleMaterial,.55);
  const shellMaterial=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.FrontSide,
    vertexShader:`
      varying vec3 furNormal; varying vec3 fuzz;
      void main(){
        fuzz=position*105.; furNormal=normalize(normalMatrix*normal);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 furNormal; varying vec3 fuzz;
      void main(){
        float grain=fract(sin(dot(floor(fuzz),vec3(12.9898,78.233,35.37)))*43758.5453);
        float rim=pow(1.-abs(furNormal.z),2.);
        gl_FragColor=vec4(mix(vec3(.13,.08,.06),vec3(.55,.42,.32),rim),step(.71,grain)*(.16+rim*.31));
        #include <colorspace_fragment>
      }`,
  });
  const follicleTransform=new T.Object3D();
  const follicleColor=new T.Color();
  const direction=vector(0,0,0);
  const noise=i=>{const v=Math.sin(i*127.18+19.73)*43758.5453;return v-Math.floor(v);};
  function addBristles(parent,count,body){
    const hairs=new T.InstancedMesh(follicle,bristleMaterial,count);
    for(let i=0;i<count;i++){
      const angle=i*2.399963;
      const y=body ? 1-2*(i+.5)/count : -.45+.90*noise(i+6);
      const r=body?Math.sqrt(1-y*y):.865+.27*y;
      direction.set(Math.cos(angle)*r,body?y:.025,Math.sin(angle)*r);
      follicleTransform.position.set(direction.x,y,direction.z);
      direction.normalize();
      follicleTransform.quaternion.setFromUnitVectors(up,direction);
      const width=body?.009:.027;
      follicleTransform.scale.set(width,(body?.08:.27)*(1+noise(i+8)),width);
      follicleTransform.updateMatrix();
      hairs.setMatrixAt(i,follicleTransform.matrix);
      hairs.setColorAt(i,follicleColor.setHex(i%5===0?0x9b624a:i%3===0?0x533a34:0x282326));
    }
    parent.add(hairs);
    if(body)for(const radius of [1.017,1.038]){
      const shell=new T.Mesh(sphere,shellMaterial);
      shell.scale.setScalar(radius);
      parent.add(shell);
    }
  }
  const abdomen=joint(darkShell,-.28,0,0,.47,.34,.30);
  const thorax=joint(copperShell,.24,0,0,.29,.24,.22);
  addBristles(abdomen,620,true);
  addBristles(thorax,330,true);
  const eyes=new T.MeshBasicMaterial({color:0xc29e85});
  const palps=[];
  for(const side of [-1,1]) {
    joint(eyes,.43,side*.055,.13,.019,.019,.019);
    palps.push(joint(copperShell,.48,side*.13,.01,.116,.039,.052));
  }
  const legs=[];
  for(const side of [-1,1]) for(let i=0;i<4;i++){
    const hip=vector(.35-i*.18,side*.13,0);
    const upper=new T.Mesh(bone,copperShell), lower=new T.Mesh(bone,darkShell);
    const knee=joint(darkShell,0,0,0,.043,.043,.043);
    spider.add(lower,upper);
    addBristles(upper,58,false); addBristles(lower,48,false);
    legs.push({side,i,hip,upper,lower,knee});
  }

  const delta=vector(0,0,0), foot=vector(0,0,0), bend=vector(0,0,0), kneePos=vector(0,0,0);
  function boneBetween(mesh,a,b,radius) {
    delta.subVectors(b,a);
    mesh.position.copy(a).addScaledVector(delta,.5);
    mesh.scale.set(radius,delta.length(),radius);
    mesh.quaternion.setFromUnitVectors(up,delta.normalize());
  }
  let gait=0;
  const lastPosition=vector(0,0,0);
  function stepSpider(time, weaving) {
    for(const leg of legs){
      const {side,i,hip,upper,lower,knee}=leg;
      const phase=time+i*1.72+(side===1?Math.PI:0);
      const reach=weaving?(i<2?.13:.035):.23;
      foot.set(hip.x+(.5-i*.29)+reach*Math.cos(phase),
        side*(.83+.23*Math.sin((i+.35)*.8)),-.22+reach*Math.max(0,Math.sin(phase)));
      delta.subVectors(foot,hip);
      const distance=delta.length(), fore=.64, hind=.77;
      delta.multiplyScalar(1/distance);
      const along=(fore*fore-hind*hind+distance*distance)/(2*distance);
      bend.set(.16,side*.08,1).addScaledVector(delta,-delta.dot(bend)).normalize();
      kneePos.copy(hip).addScaledVector(delta,along)
        .addScaledVector(bend,Math.sqrt(Math.max(.01,fore*fore-along*along)));
      knee.position.copy(kneePos);
      boneBetween(upper,hip,kneePos,.035);
      boneBetween(lower,kneePos,foot,.024);
    }
  }

  const letterTargets=letters.map(()=>({x:0,y:0}));
  const filamentData=new Float32Array(letters.length*6);
  const filamentGeometry=new T.BufferGeometry();
  const filamentAttribute=new T.BufferAttribute(filamentData,3).setUsage(T.DynamicDrawUsage);
  filamentGeometry.setAttribute('position',filamentAttribute);
  const filaments=new T.LineSegments(filamentGeometry,
    new T.LineBasicMaterial({color:silver,transparent:true,opacity:.51,depthWrite:false,blending:T.AdditiveBlending}));
  filaments.frustumCulled=false; scene.add(filaments);

  const stops=[0,.15,.32,.50,.68,.84,1];
  const cameraStops=[0,.235,.41,.59,.76,.92,1];
  const route=new T.CatmullRomCurve3([vector(0,0,0), ...hubs.map(h=>h.center.clone()),vector(0,0,-72)]);
  const holeCenter=vector(0,0,0);
  const stitches=hubs.map((hub,i)=>{
    const center=route.getPoint((i+.63)/6);
    const curves=Array.from({length:8},(_,strand)=>{
      const angle=strand*Math.PI/4;
      return Array.from({length:14},(_,point)=>{
        const radius=2.8*(1-point/13);
        const twist=angle+.30*(point/13);
        return vector(center.x+radius*Math.cos(twist),center.y+radius*Math.sin(twist),
          center.z-.16*radius*Math.sin(twist));
      });
    });
    const mesh=silk(curves,.28,hub.id);
    mesh.geometry.setDrawRange(0,0);
    return mesh.geometry;
  });

  function routeParameter(progress) {
    let index=0;
    while(index<5&&progress>cameraStops[index+1])index++;
    const segment=clamp((progress-cameraStops[index])/(cameraStops[index+1]-cameraStops[index]),0,1);
    return (index+segment)/6;
  }

  function clearEmblems(point) {
    for(const hub of hubs) {
      const center=hub.crown.position;
      const depth=Math.abs(point.z-center.z);
      if(depth>5.5)continue;
      // The minimum includes the maximally expanded bezel and room for the legs.
      const clearance=medallionRadius*1.12+1.15;
      const radius=clearance*(1-ease((depth-2.2)/3.3));
      const x=point.x-center.x, y=point.y-center.y;
      if(Math.abs(x)<radius) point.y=Math.max(point.y,center.y+Math.sqrt(radius*radius-x*x));
    }
  }

  const screenPoint=vector(0,0,0), traveler=vector(0,0,0), aim=vector(0,0,0), projected=vector(0,0,0);
  let heading=0, angularVelocity=0;
  let width=1,height=1,scrollEnd=1, progress=0, targetProgress=0;
  let hovered=-1,pinned=-1,selected=-1,frame=0,last=0,time=0,paused=false,contextLost=false;
  const pace=atwPace(w=>w<=768?1.5:1.6);
  const applyRatio=()=>{renderer.setPixelRatio(pace.ratio(width,height));renderer.setSize(width,height,false);glintsDraw.material.uniforms.density.value=renderer.getPixelRatio();};
  pace.onChange=applyRatio;
  let previousPointerTime=-100, litHub=-1;
  function updateSelection() {
    selected=hovered<0?pinned:hovered;
    for(const hub of hubs){
      hub.chapter.toggleAttribute('data-inspected',hub.id===selected);
      hub.button.setAttribute('aria-pressed',String(hub.id===pinned));
    }
  }
  for (const hub of hubs) {
    const focus=()=>{hovered=hub.id;updateSelection();invalidate();};
    const blur=()=>{if(hovered===hub.id){hovered=-1;updateSelection();invalidate();}};
    hub.button.addEventListener('pointerenter',focus);
    hub.button.addEventListener('pointerleave',blur);
    hub.button.addEventListener('focus',focus);
    hub.button.addEventListener('blur',blur);
    hub.button.addEventListener('click',()=>{
      pinned=pinned===hub.id?-1:hub.id;updateSelection();invalidate();
    });
    hub.chapter.addEventListener('focusin',focus);
    hub.chapter.addEventListener('focusout',event=>{if(!hub.chapter.contains(event.relatedTarget))blur();});
  }

  function readScroll() {
    targetProgress=clamp(scrollY/scrollEnd,0,1);
    invalidate();
  }
  function measure() {
    width=stage.clientWidth || innerWidth; height=stage.clientHeight || innerHeight;
    camera.aspect=width/height;
    camera.updateProjectionMatrix();
    uniforms.aspect.value=camera.aspect;
    applyRatio();
    scrollEnd=Math.max(1,document.documentElement.scrollHeight-innerHeight);
    for(let i=0;i<letters.length;i++){
      const letter=letters[i];
      const transform=letter.style.transform;
      letter.style.transform='none';
      const rect=letter.getBoundingClientRect();
      letterTargets[i].x=rect.left+rect.width*.52;
      letterTargets[i].y=rect.top+scrollY+rect.height*.54;
      letter.style.transform=transform;
    }
    readScroll();
  }

  function onPointer(event) {
    if(event.pointerType==='touch'||reduced.matches||paused)return;
    const x=event.clientX/width*2-1, y=1-event.clientY/height*2;
    if(time-previousPointerTime>.085 && (Math.abs(pointer.x-x)+Math.abs(pointer.y-y))>.035){
      pluck.set(x,y);uniforms.strike.value=time;previousPointerTime=time;
    }
    pointer.set(x,y);
    invalidate();
  }
  function projectToSilk(x,y,z,out) {
    out.set(x/width*2-1,1-y/height*2,.5).unproject(camera).sub(camera.position);
    out.multiplyScalar((z-camera.position.z)/out.z).add(camera.position);
  }

  function draw(now) {
    frame=0;
    if(contextLost||document.hidden)return;
    if(!paused&&!reduced.matches&&Math.abs(targetProgress-progress)<.002&&pace.skip(now)){frame=requestAnimationFrame(draw);return;}
    const dt=last?Math.min(.05,(now-last)/1000):1/60;
    last=now;
    const moving=!paused&&!reduced.matches;
    if(moving)time+=dt;
    uniforms.clock.value=time;
    progress=moving?progress+(targetProgress-progress)*(1-Math.pow(.94,dt*60)):targetProgress;
    if(Math.abs(targetProgress-progress)<.0002)progress=targetProgress;
    const approach=ease((progress-.85)/.15);
    finalSilk.setDrawRange(0,2*Math.floor(36*approach));
    engaged.setDrawRange(0,approach>.99?engaged.attributes.position.count:0);
    centerGlow.visible=approach>.83;
    centerGlow.material.opacity=ease((approach-.83)/.17)*(.32+.25*Math.sin(time*3.1)**2);
    const tension=engaged.attributes.strength;
    if(approach>.99){
      tension.array.fill(.25+.13*Math.sin(time*3.1));
      tension.needsUpdate=true;
    }
    const path=routeParameter(progress);
    const spiderPath=routeParameter(clamp(progress+.055,0,1));
    const ahead=clamp(progress+.08,0,1);
    if(ahead>=.85) finalThread.getPoint(ease((ahead-.85)/.15),holeCenter);
    else route.getPoint(routeParameter(ahead),holeCenter);
    const opening=2.9*ease((progress-.085)/.08)*(1-ease((progress-.92)/.08));
    uniforms.aperture.value.set(holeCenter.x,holeCenter.y,holeCenter.z,opening);
    stitches.forEach((geometry,i)=>{
      const start=(i+.63)/6;
      const completed=ease((spiderPath-start)/.11);
      geometry.setDrawRange(0,2*Math.floor(geometry.attributes.position.count*completed/2));
    });
    route.getPoint(path,aim);
    const mobile=width<700;
    camera.position.set(aim.x-(mobile?.28:camera.aspect*1.16),aim.y-(mobile?2.35:0),aim.z+10.8);
    camera.rotation.set(mobile?.025:0,0,0);
    camera.updateMatrixWorld();
    for(let i=0;i<hubs.length;i++){
      const hub=hubs[i];
      const weave=ease((progress-(stops[i]+.035))/(stops[i+1]-stops[i]));
      const geometry=connections[i];
      geometry.setDrawRange(0,2*Math.floor(geometry.attributes.position.count*weave/2));
      if(hub.id===5) finalThread.getPoint(approach,hub.crown.position);
      const distance=camera.position.z-hub.crown.position.z;
      hub.lightFalloff=(1-ease((distance-16)/15))*ease((distance-5.3)/3);
      projected.copy(hub.crown.position).project(camera);
      hub.shown=distance>6&&distance<21&&Math.abs(projected.x)<.93&&Math.abs(projected.y)<.89;
      hub.button.hidden=!hub.shown;
      if(hub.shown){
        const diameter=clamp(height*medallionRadius/(distance*Math.tan(Math.PI/8))*hub.crown.scale.x,44,width*.46);
        hub.button.style.width=hub.button.style.height=diameter+'px';
        hub.button.style.transform=`translate(${(projected.x+1)*width/2-diameter/2}px,${(1-projected.y)*height/2-diameter/2}px)`;
        hub.screen={x:(projected.x+1)*width/2,y:(1-projected.y)*height/2,r:diameter/2,distance};
      }
    }
    // Keep emblems from overlapping on screen: the nearer emblem wins, a farther one waits its turn.
    const placed=[];
    for(const hub of hubs)hub.clash=false;
    for(const hub of hubs.filter(item=>item.shown).sort((a,b)=>a.screen.distance-b.screen.distance)){
      const clash=placed.some(other=>Math.hypot(hub.screen.x-other.x,hub.screen.y-other.y)<(hub.screen.r+other.r)*.94);
      if(clash){hub.shown=false;hub.clash=true;hub.button.hidden=true;}
      else placed.push(hub.screen);
    }
    const assembling=moving&&time<5.6&&progress<.11;
    const reveal=assembling?time:6;
    const activeLetter=clamp(Math.floor((reveal-.36)/.32),0,letters.length-1);
    const endpoint=letterTargets[activeLetter], next=letterTargets[Math.min(letters.length-1,activeLetter+1)];
    const across=ease(((reveal-.36)/.32)%1);
    const openingOffset=scrollY;
    const lift=mobile?15:24;
    if(assembling){
      const x=T.MathUtils.lerp(endpoint.x,next.x,across)+ (mobile?18:42);
      const y=T.MathUtils.lerp(endpoint.y,next.y,across)-openingOffset-(mobile?85:105);
      projectToSilk(x,y,1,traveler);
    }else if(progress>=.85){
      finalThread.getPoint(approach,traveler);
    }else{
      route.getPoint(spiderPath,traveler);
    }
    if(!assembling) clearEmblems(traveler);
    const vx=traveler.x-spider.position.x,vy=traveler.y-spider.position.y;
    if(vx*vx+vy*vy>.000006){
      const turn=Math.atan2(vy,vx)-heading;
      const error=Math.atan2(Math.sin(turn),Math.cos(turn));
      angularVelocity+=(error*9-angularVelocity)*(1-Math.exp(-dt*11));
    }else angularVelocity*=Math.exp(-dt*8);
    if(moving)heading+=angularVelocity*dt;
    spider.position.lerp(traveler,moving?1-Math.pow(.81,dt*60):1);
    if(!assembling) clearEmblems(spider.position);
    // Hover takes priority over a scroll arrival. Use the existing spider route
    // so ignition never changes the camera, the spider, or the web geometry.
    const nearest = hubs.reduce((closest,hub) => {
      const distance = spider.position.distanceToSquared(hub.crown.position);
      return hub.shown && distance < (closest?.distance ?? 11) ? {hub,distance} : closest;
    },null);
    const inspected = hubs[selected-1];
    const active = inspected?.shown ? inspected : nearest?.hub;
    const activeId = active?.id ?? -1;
    if(activeId !== litHub) {
      litHub = activeId;
      uniforms.selected.value = litHub;
      if(active) {
        uniforms.ignition.value = moving ? time : -10;
      }
    }
    if(active) uniforms.medallionOrigin.value.copy(active.crown.position);
    const beat = (time*72/60)%1;
    const heartbeatLight = moving ? Math.exp(-((beat-.10)**2)/.0012)
      + .48*Math.exp(-((beat-.34)**2)/.002) : 0;
    const damping = moving ? 1-Math.pow(.92,dt*60) : 1;
    for(const hub of hubs){
      hub.glow = T.MathUtils.lerp(hub.glow,Number(hub===active),damping);
      hub.veil = T.MathUtils.lerp(hub.veil ?? 0,Number(hub.clash),damping);
      const opacity = hub.lightFalloff * (1-hub.veil) * T.MathUtils.lerp(active ? .32 : .88,.88,hub.glow);
      const beatLight = hub.id===5 ? heartbeatLight : 0;
      hub.crown.rotation.set(.10,Math.sin(time*.78+hub.id)*.17,.025);
      hub.crown.scale.setScalar(1+.12*hub.glow);
      hub.crown.visible = opacity>.008;
      hub.glass.opacity = hub.face.opacity = hub.rim.opacity = hub.detail.opacity = opacity;
      hub.backlight.uniforms.level.value = opacity*(.16+.5*hub.glow+beatLight*.25);
      hub.face.emissiveIntensity = .35+.90*hub.glow;
      hub.rim.emissiveIntensity = .08+.7*hub.glow;
      hub.detail.emissiveIntensity = .35+.90*hub.glow + beatLight*.55;
      if(hub.runner) {
        hub.runnerPath.getPointAt(hub.id===5 ? beat : (time*.55)%1,hub.runner.position);
        if(hub.id===5) hub.runner.scale.setScalar(.45+beatLight*.85);
      }
      if(hub.seal) hub.seal.rotation.y = time*.82;
    }
    spider.scale.setScalar(mobile?.72:1);
    const tracking=Math.abs(pointer.x)<=1&&Math.abs(pointer.y)<=1;
    projected.copy(spider.position).project(camera);
    const cursorHeading=Math.atan2(pointer.y-projected.y,(pointer.x-projected.x)*camera.aspect)-heading;
    const look=tracking?clamp(Math.sin(cursorHeading),-.7,.7):0;
    spider.rotation.set(.13,0,heading);
    thorax.rotation.z=look*.29;
    palps.forEach((palp,i)=>{palp.rotation.z=look*.62+(i?1:-1)*Math.sin(time*3.1)*.16;});
    const weaving=approach>.98;
    const travelled=Math.min(.5,spider.position.distanceTo(lastPosition));
    lastPosition.copy(spider.position);
    if(moving)gait+=weaving?dt*3.1:travelled*16+dt*.35;
    stepSpider(gait,weaving);
    let strands=0;
    for(let i=0;i<letters.length;i++){
      const p=ease((reveal-.48-i*.32)/.83);
      const offset=(1-p)*(i%2?1:-1);
      if(assembling||letters[i].style.transform){
        letters[i].style.transform=p===1?'':`translate3d(${offset*12}px,${offset*lift}px,${(1-p)*42}px) rotateY(${offset*32}deg) rotateZ(${offset*8}deg)`;
      }
      if(!assembling||p>=1||reveal<.36+i*.32)continue;
      const target=letterTargets[i];
      projectToSilk(target.x+offset*12,target.y-openingOffset+offset*lift,1.08,screenPoint);
      const shot=ease((reveal-.36-i*.32)/.14);
      screenPoint.lerp(spider.position,1-shot);
      const j=strands++*6;
      filamentData[j]=spider.position.x+.22;
      filamentData[j+1]=spider.position.y;
      filamentData[j+2]=spider.position.z;
      filamentData[j+3]=screenPoint.x;
      filamentData[j+4]=screenPoint.y;
      filamentData[j+5]=screenPoint.z;
    }
    filamentAttribute.needsUpdate=strands>0;
    filamentGeometry.setDrawRange(0,strands*2);
    renderer.render(scene,camera);
    pace.mark(now,dt);
    if(!page.dataset.webReady)page.dataset.webReady='true';
    if(moving)invalidate();
  }
  function invalidate() {
    if(!frame&&!document.hidden&&!contextLost)frame=requestAnimationFrame(draw);
  }

  motion.hidden=reduced.matches;
  motion.addEventListener('click',()=>{
    paused=!paused; last=0;
    motion.setAttribute('aria-pressed',String(paused));
    motion.textContent=paused?'Resume scene motion':'Pause scene motion';
    page.toggleAttribute('data-motion-paused',paused);
    invalidate();
  });
  reduced.addEventListener('change',()=>{motion.hidden=reduced.matches;last=0;invalidate();});
  document.addEventListener('visibilitychange',()=>{last=0;invalidate();});
  renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();contextLost=true;});
  renderer.domElement.addEventListener('webglcontextrestored',()=>{contextLost=false;last=0;measure();});
  addEventListener('pointermove',onPointer,{passive:true});
  document.documentElement.addEventListener('pointerleave',()=>{pointer.set(-4,-4);invalidate();});
  addEventListener('scroll',readScroll,{passive:true});
  addEventListener('resize',measure,{passive:true});
  new ResizeObserver(measure).observe(page);
  document.fonts.ready.then(measure);
  renderer.compile(scene,camera);
  measure();
  route.getPoint(0,traveler); spider.position.copy(traveler);
  invalidate();
})();
