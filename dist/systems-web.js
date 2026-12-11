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

  uniforms.resolution={value:new T.Vector2(1,1)};
  uniforms.pixelRatio={value:1};
  uniforms.beatOrigin={value:vector(0,0,-74)};
  uniforms.beatRadius={value:-10};
  uniforms.beatLevel={value:0};
  const hash=i=>{const v=Math.sin(i*127.18+19.73)*43758.5453;return v-Math.floor(v);};
  // Shared silk motion. A slow two-frequency breeze displaces every thread in world space
  // (anchors stay put, mid-span silk flexes most) and the cursor pluck ripples in screen space.
  const MOTION=`
    uniform vec2 pointer, pluck; uniform float clock, strike, aspect;
    vec3 breeze(vec3 p,float tension){
      float gust=.62+.38*sin(clock*.21+p.z*.02);
      float a=sin(clock*.83+p.x*.41+p.z*.07)+.55*sin(clock*1.37+p.y*.73-p.z*.05);
      float b=sin(clock*.61+p.y*.37+p.x*.29);
      return vec3(.032*b,.07*a,.055*sin(clock*.71+p.x*.33+p.y*.21))*tension*gust;
    }
    float nearCursor(vec4 clip){
      vec2 screen=clip.xy/max(.01,clip.w);
      return exp(-22.*length((screen-pointer)*vec2(aspect,1.)));
    }
    float ripple(vec4 clip,float tension){
      vec2 screen=clip.xy/max(.01,clip.w), metric=vec2(aspect,1.);
      float nearStrike=exp(-14.*length((screen-pluck)*metric));
      float age=max(0.,clock-strike);
      float wave=sin(age*27.-length((screen-pluck)*metric)*32.)*exp(-age*3.8);
      return clip.w*tension*(.033*nearCursor(clip)+.13*nearStrike*wave);
    }`;
  // Every thread is a screen-space ribbon: radial anchor spokes are drawn thicker than the viscid spiral,
  // and both thin with distance like real silk catching light.
  const silkMaterial = new T.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, blending:T.AdditiveBlending, side:T.DoubleSide,
    vertexShader:`
      attribute vec3 tip;
      attribute float side, end, strength, hub, previousHub, tension, tipTension, thickness, kind;
      varying float light, inspect, pulse, edge, vKind, sheen;
      uniform float selected, ignition, beatRadius, beatLevel, pixelRatio;
      uniform vec3 medallionOrigin, beatOrigin;
      uniform vec4 aperture;
      uniform vec2 resolution;
      ${MOTION}
      vec4 place(vec3 p,float t){
        vec4 c=projectionMatrix*modelViewMatrix*vec4(p+breeze(p,t),1.);
        c.y+=ripple(c,t);
        return c;
      }
      void main(){
        vec4 view = modelViewMatrix * vec4(position,1.);
        vec4 clip = place(position,tension), other = place(tip,tipTension);
        vec2 s0 = clip.xy/max(.01,clip.w)*resolution, s1 = other.xy/max(.01,other.w)*resolution;
        vec2 dir = s1-s0; dir = length(dir)>1e-4 ? normalize(dir) : vec2(1.,0.);
        vec2 normal = vec2(-dir.y,dir.x)*(end<.5?1.:-1.);
        float depth = max(.5,-view.z);
        float px = pixelRatio*clamp(thickness*9./depth,.62,thickness*1.35);
        clip.xy += normal*side*px/resolution*clip.w;
        edge = side; vKind = kind;
        sheen = .5+.5*sin(position.x*1.7+position.y*2.3+clock*.35);
        float nearPointer = nearCursor(clip);
        float current = step(.5,hub)*(1.-step(.1,abs(hub-selected)));
        float previous = step(.5,previousHub)*(1.-step(.1,abs(previousHub-selected)));
        inspect = max(current,previous);
        float travel = clock-ignition;
        float radius = distance(position,medallionOrigin);
        float front = (radius-travel*12.)*.77;
        pulse = inspect*step(0.,travel)*exp(-travel*1.65-front*front);
        // Sub-pixel threads keep their energy instead of flickering out.
        light = strength * (1.+nearPointer*.9) * smoothstep(2.,6.,depth)
          * (1.-smoothstep(18.,52.,depth)) * clamp(.75/px+.55,.55,1.3);
        // The heartbeat ring lights the finished web as it passes through it.
        float beatDistance = length((position-beatOrigin).xy);
        light *= 1.+beatLevel*2.6*exp(-pow(beatDistance-beatRadius,2.)*1.4)*step(abs(position.z-beatOrigin.z),3.);
        vec3 gap = position-aperture.xyz;
        gap.z *= .35;
        light *= smoothstep(aperture.w*.72,aperture.w+.18,length(gap));
        gl_Position=clip;
      }`,
    fragmentShader:`
      varying float light, inspect, pulse, edge, vKind, sheen;
      uniform vec3 silk, emerald, copper;
      void main(){
        // Anchor spokes read cool white; capture spiral carries a faint silver-teal interference sheen.
        vec3 anchor = vec3(.886,.910,.941);
        vec3 spiral = mix(silk, vec3(.70,.93,.90), .22*sheen);
        vec3 hue = mix(anchor, spiral, vKind);
        hue = mix(hue,emerald,.48*inspect);
        hue = mix(hue,mix(emerald,copper,smoothstep(.15,.8,pulse)),clamp(pulse*2.,0.,1.));
        float profile = 1.-edge*edge*.8;
        gl_FragColor=vec4(hue,light*profile*(1.+.70*inspect+5.*pulse));
        #include <colorspace_fragment>
      }`,
  });
  const unspool=(geometry,fraction)=>geometry.setDrawRange(0,6*Math.floor(geometry.userData.segments*clamp(fraction,0,1)));

  const identities = [
    {mark:'CV', label:'30-DAY AED CASH BUFFER', sub:'WEEKLY DECISION DESK', accent:'#2DD4BF', metal:'#C9D3DE', glass:'#0b2a2f'},
    {mark:'CA', label:'COHORT RETENTION · CLTV / CAC', sub:'88% PREDICTIVE ACCURACY', accent:'#10B981', metal:'#A7F3D0', glass:'#06261d', badge:'88%'},
    {mark:'FR', label:'UAE ROUNDABOUT · DUAL DISPATCH', sub:'SCHOOL BUS + RECOVERY', accent:'#F59E0B', metal:'#14B8A6', glass:'#2a1c07'},
    {mark:'VD', label:'MAKER · CHECKER', sub:'IBAN · TRN SHIELD', accent:'#5EEAD4', metal:'#0F766E', glass:'#05211f'},
    {mark:'PULSE', label:'CONCEPT LAB · 5TH PROJECT', sub:'72 BPM', accent:'#C87D4B', metal:'#14B8A6', glass:'#22140c'},
  ];
  const medallionRadius = 1.21;
  const faceScale = (medallionRadius-.035)/512;   // canvas pixels -> medallion units
  const bezelGeometry = new T.TorusGeometry(medallionRadius, .034, 10, 64);
  const glassGeometry = new T.CylinderGeometry(medallionRadius, medallionRadius-.055, .18, 64)
    .rotateX(Math.PI/2);
  const faceGeometry = new T.CircleGeometry(medallionRadius-.035, 64);
  const traceGlowGeometry = new T.SphereGeometry(.041, 10, 8);
  const unitBox = new T.BoxGeometry(1,1,1);
  const heartbeat = [[-.62,-.28],[-.44,-.28],[-.34,-.20],[-.24,-.28],[-.12,-.28],
    [-.06,-.43],[.02,0],[.11,-.50],[.19,-.25],[.31,-.25],[.40,-.17],[.51,-.28],[.62,-.28]];

  function makeFace({mark,label,sub,accent,metal,glass:tone,badge}) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    const glass = ctx.createRadialGradient(420,250,40,512,512,560);
    glass.addColorStop(0,'#26363b');
    glass.addColorStop(.55,tone);
    glass.addColorStop(1,'#05080c');
    ctx.fillStyle = glass;
    ctx.fillRect(0,0,1024,1024);
    ctx.lineWidth = 2;
    ctx.strokeStyle = metal;
    ctx.globalAlpha = .65;
    ctx.beginPath(); ctx.arc(512,512,466,0,Math.PI*2); ctx.stroke();
    ctx.globalAlpha = .28;
    ctx.setLineDash([3,9]);
    ctx.beginPath(); ctx.arc(512,512,438,0,Math.PI*2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = .52;
    ctx.strokeStyle = accent;
    ctx.beginPath(); ctx.moveTo(262,452); ctx.lineTo(762,452); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 26px sans-serif';
    ctx.fillStyle = '#d6e6e6';
    ctx.fillText(label,512,808);
    ctx.font = '700 22px sans-serif';
    ctx.fillStyle = accent;
    ctx.fillText(sub,512,850);
    if(badge){
      ctx.font = '700 40px sans-serif';
      ctx.fillStyle = '#eafff6';
      ctx.fillText(badge,668,615);
    }
    ctx.font = mark.length>2 ? '700 150px sans-serif' : '700 226px sans-serif';
    const lettering = ctx.createLinearGradient(0,200,0,440);
    lettering.addColorStop(0,'#f6fafc');
    lettering.addColorStop(.62,accent);
    lettering.addColorStop(1,metal);
    ctx.shadowColor = accent;
    ctx.shadowBlur = 26;
    ctx.fillStyle = lettering;
    ctx.fillText(mark,512,322);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = Math.min(8,renderer.capabilities.getMaxAnisotropy());
    return texture;
  }

  function trace(points, material, radius=.011, closed=false) {
    const curve = new T.CatmullRomCurve3(points.map(([x,y,z=0])=>vector(x,y,z)),closed,'centripetal',.2);
    return {path:curve, mesh:new T.Mesh(new T.TubeGeometry(curve,points.length*8,radius,5,closed),material)};
  }
  function polyline(points, material, radius=.011) {
    const path = new T.CurvePath();
    points.slice(1).forEach(([x,y],i) => path.add(new T.LineCurve3(vector(...points[i],0),vector(x,y,0))));
    return {path, mesh:new T.Mesh(new T.TubeGeometry(path,points.length*4,radius,5,false),material)};
  }
  const glowMaterial=(color,intensity=.35)=>new T.MeshStandardMaterial({
    color, emissive:color, emissiveIntensity:intensity, roughness:.27, transparent:true, depthWrite:false,
  });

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
    const detail = glowMaterial(identity.accent);
    const second = glowMaterial(identity.metal,.5);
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
    const fades=[glass,rim,face,detail,second];
    let tick=()=>{};

    if(index===0) {
      // ClearView: thirty daily AED cash-buffer bars above a safety floor, with the weekly decision-desk waveform.
      const bars=[];
      for(let day=0;day<30;day++){
        const level=.13+.11*(.5+.5*Math.sin(day*.47+.6))-.07*Math.exp(-((day-19)**2)/6)+.004*day;
        const bar=new T.Mesh(unitBox,day>=17&&day<=21?second:detail);
        bar.scale.set(.021,level,.03);
        bar.position.set(-.5+day*.0345,-.5+level/2,0);
        bar.userData.level=level;
        bars.push(bar); preview.add(bar);
      }
      for(let i=0;i<16;i++){
        const dash=new T.Mesh(unitBox,second);
        dash.scale.set(.034,.007,.01); dash.position.set(-.51+i*.068,-.5+.12,.02);
        preview.add(dash);
      }
      const wave=Array.from({length:33},(_,i)=>{const x=-.55+i*1.1/32;return [x,-.11+.055*Math.sin(i/32*Math.PI*8)*(.6+.4*Math.sin(i*.3))];});
      const desk=trace(wave,second,.009);
      const runner=new T.Mesh(traceGlowGeometry,detail);
      preview.add(desk.mesh,runner);
      tick=(time,glow)=>{
        bars.forEach((bar,day)=>{const h=bar.userData.level*(1+(.05+.08*glow)*Math.sin(time*1.7-day*.38));bar.scale.y=h;bar.position.y=-.5+h/2;});
        desk.path.getPointAt((time*.16)%1,runner.position);
      };
    } else if(index===1) {
      // Careem: a 3D cohort retention triangle (cohort rows, month columns) beside the 88% telemetry arc.
      const matrix=new T.Group();
      matrix.position.set(-.3,-.25,0);
      matrix.rotation.set(-.38,.3,0);
      const cells=[];
      const tones=[glowMaterial('#10B981',.55),glowMaterial('#34D399',.4),glowMaterial('#065F46',.3)];
      fades.push(...tones);
      for(let row=0;row<6;row++)for(let month=0;month<6-row;month++){
        const retention=Math.pow(.86-row*.012,month);
        const cell=new T.Mesh(unitBox,tones[retention>.75?0:retention>.55?1:2]);
        cell.scale.set(.062,.062,.02+.2*retention);
        cell.position.set(-.2+month*.078,.2-row*.078,cell.scale.z/2);
        cell.userData={retention,row,month};
        cells.push(cell); matrix.add(cell);
      }
      preview.add(matrix);
      const track=new T.Mesh(new T.TorusGeometry(.15,.01,8,64),second);
      track.position.set(.33,-.27,0);
      const arc=new T.Mesh(new T.TorusGeometry(.15,.021,8,64,Math.PI*2*.88),detail);
      arc.position.copy(track.position); arc.rotation.z=Math.PI/2;
      preview.add(track,arc);
      tick=time=>{
        for(const cell of cells){
          const depth=(.02+.2*cell.userData.retention)*(1+.18*Math.sin(time*2.2-(cell.userData.row+cell.userData.month)*.7));
          cell.scale.z=depth; cell.position.z=depth/2;
        }
        arc.scale.setScalar(1+.04*Math.sin(time*2.4));
        matrix.rotation.y=.3+.1*Math.sin(time*.5);
      };
    } else if(index===2) {
      // FleetRelay: a counter-clockwise UAE roundabout loop with the school bus (amber) and the recovery unit (teal).
      const hub=vector(-.16,-.27,0), ringR=.12;
      const ring=new T.Mesh(new T.TorusGeometry(ringR,.016,8,48),second);
      ring.position.copy(hub);
      const island=new T.Mesh(new T.CircleGeometry(ringR*.55,32),second);
      island.position.copy(hub);
      preview.add(ring,island);
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const arm=new T.Mesh(unitBox,second);
        const len=dy?.1:.24;
        arm.scale.set(dx?len:.02,dy?len:.02,.01);
        arm.position.set(hub.x+dx*(ringR+len/2),hub.y+dy*(ringR+len/2),0);
        preview.add(arm);
      }
      const loop=[[-.58,-.27],[-.34,-.27]];
      for(let k=0;k<=9;k++){const a=Math.PI+k*Math.PI/9;loop.push([hub.x+Math.cos(a)*ringR,hub.y+Math.sin(a)*ringR]);}
      loop.push([.12,-.27],[.42,-.22],[.55,-.4],[.3,-.52],[-.3,-.52],[-.58,-.42]);
      const busRoute=trace(loop,detail,.008,true);
      const recovery=polyline([[.56,-.02],[.3,-.1],[.06,-.2]],second,.008);
      const arrow=new T.Mesh(new T.ConeGeometry(.035,.08,12),second);
      arrow.position.set(.06,-.2,0); arrow.rotation.z=Math.PI/2+Math.atan2(.1,.24);
      const bus=new T.Mesh(unitBox,detail); bus.scale.set(.085,.04,.04);
      const truck=new T.Mesh(unitBox,second); truck.scale.set(.075,.036,.04);
      preview.add(busRoute.mesh,recovery.mesh,arrow,bus,truck);
      const tangent=vector(0,0,0);
      tick=time=>{
        const u=(time*.09)%1;
        busRoute.path.getPointAt(u,bus.position);
        busRoute.path.getTangentAt(u,tangent);
        bus.rotation.z=Math.atan2(tangent.y,tangent.x);
        const v=(time*.22)%1;
        recovery.path.getPointAt(v,truck.position);
        truck.rotation.z=Math.atan2(-.1,-.26);
        arrow.scale.setScalar(.85+.25*Math.max(0,Math.sin(time*5)));
      };
    } else if(index===3) {
      // VerifyDesk: dual counter-rotating maker / checker rings around an IBAN-TRN shield.
      const seal=new T.Group();
      seal.position.y=-.27;
      const makerRing=new T.Group(), checkerRing=new T.Group();
      makerRing.add(new T.Mesh(new T.TorusGeometry(.23,.009,6,64),second));
      checkerRing.add(new T.Mesh(new T.TorusGeometry(.17,.009,6,64),detail));
      for(let i=0;i<24;i++){
        const tickMark=new T.Mesh(unitBox,second), a=i/24*Math.PI*2;
        tickMark.scale.set(.008,i%6?.025:.045,.01);
        tickMark.position.set(Math.cos(a)*.255,Math.sin(a)*.255,0); tickMark.rotation.z=a-Math.PI/2;
        makerRing.add(tickMark);
      }
      for(let i=0;i<12;i++){
        const tickMark=new T.Mesh(unitBox,detail), a=i/12*Math.PI*2;
        tickMark.scale.set(.008,.024,.01);
        tickMark.position.set(Math.cos(a)*.145,Math.sin(a)*.145,0); tickMark.rotation.z=a-Math.PI/2;
        checkerRing.add(tickMark);
      }
      const maker=new T.Mesh(traceGlowGeometry,second); maker.position.set(0,.23,0); makerRing.add(maker);
      const checker=new T.Mesh(traceGlowGeometry,detail); checker.position.set(0,.17,0); checkerRing.add(checker);
      const shield=[[-.09,.07],[0,.1],[.09,.07],[.08,-.01],[.04,-.06],[0,-.09],[-.04,-.06],[-.08,-.01],[-.09,.07]];
      const outline=polyline(shield,detail,.009).mesh;
      const check=polyline([[-.035,-.005],[-.005,-.035],[.05,.03]],second,.011).mesh;
      seal.add(makerRing,checkerRing,outline,check);
      preview.add(seal);
      tick=time=>{
        makerRing.rotation.z=time*.55; checkerRing.rotation.z=-time*.85;
        // The seal flares when maker and checker meet at the top: both approvals recorded.
        const meet=Math.cos(makerRing.rotation.z)*.5+Math.cos(checkerRing.rotation.z)*.5;
        check.scale.setScalar(1+.35*Math.max(0,meet-.8)*5);
        seal.rotation.y=Math.sin(time*.6)*.35;
      };
    } else {
      const waveform = polyline(heartbeat,detail);
      const runner = new T.Mesh(traceGlowGeometry,detail);
      preview.add(waveform.mesh,runner);
      tick=(time,glow,beat,beatLight)=>{
        waveform.path.getPointAt(beat,runner.position);
        runner.scale.setScalar(.45+beatLight*.85);
      };
    }
    scene.add(crown);
    return {crown,glass,rim,face,detail,second,fades,backlight,tick,glow:0};
  }

  const hubs = chapters.map((chapter,index) => {
    const center = vector(2.5 + Math.sin(index*1.65)*1.2, Math.cos(index*1.43)*1.05, -11-index*12);
    const emblem = makeEmblem(identities[index],index);
    emblem.lightFalloff = 0;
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

  function silk(lines, strength, hub=0, previousHub=0, thickness=1, kind=1) {
    const position=[], tip=[], side=[], end=[], tension=[], tipTension=[], index=[];
    let vertex=0, segments=0;
    for (const points of lines) {
      const last=points.length-1;
      for (let i=1;i<points.length;i++) {
        const a=points[i-1], b=points[i];
        const ta=Math.sin(Math.PI*(i-1)/last), tb=Math.sin(Math.PI*i/last);
        for (const [p,q,tp,tq,e] of [[a,b,ta,tb,0],[b,a,tb,ta,1]]) for (const s of [-1,1]) {
          position.push(p.x,p.y,p.z); tip.push(q.x,q.y,q.z);
          side.push(s); end.push(e); tension.push(tp); tipTension.push(tq);
        }
        index.push(vertex,vertex+1,vertex+2,vertex,vertex+2,vertex+3);
        vertex+=4; segments++;
      }
    }
    const fill=value=>new T.BufferAttribute(new Float32Array(vertex).fill(value),1);
    const geometry=new T.BufferGeometry();
    geometry.setIndex(index);
    geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
    geometry.setAttribute('tip',new T.Float32BufferAttribute(tip,3));
    geometry.setAttribute('side',new T.Float32BufferAttribute(side,1));
    geometry.setAttribute('end',new T.Float32BufferAttribute(end,1));
    geometry.setAttribute('tension',new T.Float32BufferAttribute(tension,1));
    geometry.setAttribute('tipTension',new T.Float32BufferAttribute(tipTension,1));
    geometry.setAttribute('strength',fill(strength));
    geometry.setAttribute('hub',fill(hub));
    geometry.setAttribute('previousHub',fill(previousHub));
    geometry.setAttribute('thickness',fill(thickness));
    geometry.setAttribute('kind',fill(kind));
    geometry.userData.segments=segments;
    const strands=new T.Mesh(geometry,silkMaterial);
    strands.frustumCulled=false;
    scene.add(strands);
    return strands;
  }

  const dew=[], beads=[];
  const finalCenter=vector(0,0,-74);
  const finalThread=new T.LineCurve3(hubs.at(-1).center,finalCenter);
  const finalSilk=silk([finalThread.getPoints(36)],.4,5,0,1.9,0).geometry;
  const engaged=silk(Array.from({length:8},(_,i)=>{
    const angle=i*Math.PI/4;
    return new T.LineCurve3(finalCenter,vector(Math.cos(angle)*2.4,Math.sin(angle)*2.1,-74)).getPoints(12);
  }),.24,0,0,1.5,0).geometry;
  const centerGlow=new T.Mesh(new T.TorusGeometry(.55,.012,6,48),
    new T.MeshBasicMaterial({color:teal,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  centerGlow.position.copy(finalCenter);
  centerGlow.visible=false;
  scene.add(centerGlow);
  const pulseRings=[0xC87D4B,0x14B8A6].map(color=>{
    const ring=new T.Mesh(new T.TorusGeometry(1,.012,6,128),
      new T.MeshBasicMaterial({color,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending}));
    ring.position.copy(finalCenter); ring.visible=false; scene.add(ring);
    return ring;
  });
  unspool(engaged,0);
  unspool(finalSilk,0);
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
    silk(radial,layer===0?.25:.18,layer<6?layer:0,0,2.3,0);
    const curves=[];
    for(let ring=1;ring<=rings;ring++){
      const radius=ring*1.19;
      for(let ray=0;ray<spokes;ray++){
        const a=point(ray,radius), b=point(ray+1,radius+.10);
        // Viscid capture thread: a catenary that sags under gravity between the spokes.
        const span=a.distanceTo(b), sag=.045+.05*span;
        const curve=Array.from({length:11},(_,i)=>{
          const t=i/10, arch=4*t*(1-t);
          const p=a.clone().lerp(b,t);
          p.lerp(center,.05*arch);
          p.y-=sag*arch*(1-.25*Math.abs(Math.cos(ray/spokes*Math.PI*2+layer*.24)));
          return p;
        });
        curves.push(curve);
        // Dew condenses along the sticky spiral in uneven beads.
        const seed=layer*977+ring*61+ray*7;
        for(let k=0;k<3;k++){
          if(hash(seed+k*3.1)>.5)continue;
          const t=.1+.8*hash(seed+k*5.7), f=t*10, i0=Math.floor(f);
          const at=curve[i0].clone().lerp(curve[Math.min(10,i0+1)],f-i0);
          beads.push({at,tension:4*t*(1-t),size:.007+.015*hash(seed+k*9.3)**2});
          if(k===0&&(ray+ring+layer)%2===0) dew.push(at);
        }
      }
    }
    silk(curves,layer===0?.22:.18,layer<6?layer:0,0,1.05,1);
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
    const connection=silk(sections,.38,hub.id,index,1.6,0);
    connection.geometry.attributes.tension.array.fill(.8);
    connection.geometry.attributes.tipTension.array.fill(.8);
    unspool(connection.geometry,0);
    return connection.geometry;
  });

  const glints = new T.BufferGeometry().setFromPoints(dew);
  glints.setAttribute('seed',new T.Float32BufferAttribute(dew.map((_,i)=>(i*.6180339)%1),1));
  glints.setAttribute('beadTension',new T.Float32BufferAttribute(dew.map(()=>.8),1));
  const glintsDraw=new T.Points(glints,new T.ShaderMaterial({
    uniforms:{clock:uniforms.clock, density:{value:1}, pointer:uniforms.pointer, pluck:uniforms.pluck,
      strike:uniforms.strike, aspect:uniforms.aspect, aperture:uniforms.aperture},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute float seed, beadTension; uniform float density; uniform vec4 aperture;
      varying float shine, blur;
      ${MOTION}
      void main(){
        vec4 view=modelViewMatrix*vec4(position+breeze(position,beadTension),1.);
        float depth=-view.z;
        // Glints ride the same breeze and pluck wave as the silk and catch extra light near the cursor.
        vec4 clip=projectionMatrix*view;
        float nearPointer=nearCursor(clip);
        clip.y+=ripple(clip,beadTension);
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

  // Dew micro-droplets: instanced clear-coated beads with a thin-film silver-teal rim glint.
  const beadMaterial=new T.MeshPhysicalMaterial({
    color:0x9fb8c6, roughness:.04, metalness:0, clearcoat:1, clearcoatRoughness:.02,
    iridescence:1, iridescenceIOR:1.33, iridescenceThicknessRange:[160,540],
    emissive:0x6fd6c8, emissiveIntensity:.04, transparent:true, opacity:.62, depthWrite:false,
  });
  beadMaterial.onBeforeCompile=shader=>{
    for(const key of ['clock','pointer','pluck','strike','aspect','aperture'])shader.uniforms[key]=uniforms[key];
    shader.vertexShader='attribute float beadTension;\nuniform vec4 aperture;\n'+MOTION+'\n'+shader.vertexShader.replace('#include <project_vertex>',`
      vec3 beadWorld=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
      vec3 beadGap=beadWorld-aperture.xyz; beadGap.z*=.35;
      transformed*=smoothstep(aperture.w*.72,aperture.w+.18,length(beadGap));
      #include <project_vertex>
      mvPosition.xyz+=(viewMatrix*vec4(breeze(beadWorld,beadTension),0.)).xyz;
      gl_Position=projectionMatrix*mvPosition;
      gl_Position.y+=ripple(gl_Position,beadTension);`);
  };
  const beadMesh=new T.InstancedMesh(new T.SphereGeometry(1,10,7),beadMaterial,beads.length);
  {
    const place=new T.Object3D(), tensions=new Float32Array(beads.length);
    beads.forEach((bead,i)=>{
      place.position.copy(bead.at);
      place.scale.set(bead.size,bead.size*1.12,bead.size);
      place.updateMatrix();
      beadMesh.setMatrixAt(i,place.matrix);
      tensions[i]=bead.tension;
    });
    beadMesh.geometry.setAttribute('beadTension',new T.InstancedBufferAttribute(tensions,1));
    beadMesh.frustumCulled=false;
  }
  scene.add(beadMesh);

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
  const spinnerets=[joint(copperShell,-.745,.026,-.035,.032,.022,.024),joint(copperShell,-.745,-.026,-.035,.032,.022,.024)];
  const abdomenRest=abdomen.position.clone();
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
  let gait=0, stride=0;
  const lastPosition=vector(0,0,0);
  // Alternating tetrapod gait: L1 R2 L3 R4 swing while R1 L2 R3 L4 stay planted, then the sets swap.
  // Stance feet slide back at body speed (gripping the silk); swing feet lift clear and reach forward.
  function stepSpider(cycle, weaving, speed) {
    stride+=((weaving?.06:clamp(.1+speed*2.4,.1,.3))-stride)*.15;
    for(const leg of legs){
      const {side,i,hip,upper,lower,knee}=leg;
      const set=(i+(side>0?1:0))%2;
      const u=(((cycle/(Math.PI*2))+set*.5)%1+1)%1;
      const reach=weaving&&i<2?.12:stride*(1-.12*i);
      let along, lift;
      if(u<.5){ along=reach*(1-4*u); lift=0; }
      else { const s=(u-.5)*2; along=-reach+2*reach*ease(s); lift=Math.sin(Math.PI*s)*(.1+reach*.55); }
      foot.set(hip.x+(.5-i*.29)+along, side*(.83+.23*Math.sin((i+.35)*.8)), -.22+lift);
      delta.subVectors(foot,hip);
      const distance=delta.length(), fore=.64, hind=.77;
      delta.multiplyScalar(1/distance);
      const span=(fore*fore-hind*hind+distance*distance)/(2*distance);
      bend.set(.16,side*.08,1).addScaledVector(delta,-delta.dot(bend)).normalize();
      kneePos.copy(hip).addScaledVector(delta,span)
        .addScaledVector(bend,Math.sqrt(Math.max(.01,fore*fore-span*span)));
      knee.position.copy(kneePos);
      boneBetween(upper,hip,kneePos,.035);
      boneBetween(lower,kneePos,foot,.024);
    }
    // Body rides the gait: two bobs per cycle, abdomen counter-sways and pumps while spinning.
    const bob=Math.sin(cycle*2);
    thorax.position.z=.012*bob;
    abdomen.position.set(abdomenRest.x-.01*Math.cos(cycle*2),abdomenRest.y+.018*Math.sin(cycle),abdomenRest.z+.016*bob);
    abdomen.rotation.set(.05*Math.sin(cycle),-.06*bob,.08*Math.sin(cycle));
  }

  // Silk filament: a luminous dragline paid out from the spinnerets, plus the bridging thread to the stitch being woven.
  const TRAIL=30;
  const filamentGeometry2=new T.BufferGeometry();
  const fP=new Float32Array((TRAIL+2)*12), fQ=new Float32Array((TRAIL+2)*12), fS=new Float32Array((TRAIL+2)*4), fE=new Float32Array((TRAIL+2)*4), fG=new Float32Array((TRAIL+2)*4);
  {
    const order=[];
    for(let i=0;i<TRAIL+2;i++){const v=i*4;order.push(v,v+1,v+2,v,v+2,v+3);for(let k=0;k<4;k++){fS[v+k]=k%2?1:-1;fE[v+k]=k<2?0:1;}}
    filamentGeometry2.setIndex(order);
  }
  const fPosition=new T.BufferAttribute(fP,3).setUsage(T.DynamicDrawUsage), fTip=new T.BufferAttribute(fQ,3).setUsage(T.DynamicDrawUsage), fGlow=new T.BufferAttribute(fG,1).setUsage(T.DynamicDrawUsage);
  filamentGeometry2.setAttribute('position',fPosition);
  filamentGeometry2.setAttribute('tip',fTip);
  filamentGeometry2.setAttribute('side',new T.BufferAttribute(fS,1));
  filamentGeometry2.setAttribute('end',new T.BufferAttribute(fE,1));
  filamentGeometry2.setAttribute('glow',fGlow);
  const dragline=new T.Mesh(filamentGeometry2,new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending, side:T.DoubleSide,
    uniforms:{resolution:uniforms.resolution, pixelRatio:uniforms.pixelRatio, clock:uniforms.clock},
    vertexShader:`
      attribute vec3 tip; attribute float side, end, glow;
      uniform vec2 resolution; uniform float pixelRatio;
      varying float vGlow, vEdge;
      void main(){
        vec4 c=projectionMatrix*modelViewMatrix*vec4(position,1.), o=projectionMatrix*modelViewMatrix*vec4(tip,1.);
        vec2 d=o.xy/max(.01,o.w)*resolution-c.xy/max(.01,c.w)*resolution;
        d=length(d)>1e-4?normalize(d):vec2(1.,0.);
        vec2 n=vec2(-d.y,d.x)*(end<.5?1.:-1.);
        c.xy+=n*side*(1.2+1.6*glow)*pixelRatio/resolution*c.w;
        vGlow=glow; vEdge=side; gl_Position=c;
      }`,
    fragmentShader:`
      varying float vGlow, vEdge; uniform float clock;
      void main(){
        float core=1.-vEdge*vEdge;
        vec3 tone=mix(vec3(.78,.9,1.),vec3(1.),core*core);
        gl_FragColor=vec4(tone,core*vGlow*(.85+.15*sin(clock*9.)));
        #include <colorspace_fragment>
      }`,
  }));
  dragline.frustumCulled=false;
  scene.add(dragline);
  const trail=[];
  const spinneret=vector(0,0,0), stitchHead=vector(0,0,0);
  function setStrand(i,a,b,ga,gb){
    for(let k=0;k<4;k++){
      const v=(i*4+k)*3, here=k<2?a:b, there=k<2?b:a;
      fP[v]=here.x;fP[v+1]=here.y;fP[v+2]=here.z;fQ[v]=there.x;fQ[v+1]=there.y;fQ[v+2]=there.z;
      fG[i*4+k]=k<2?ga:gb;
    }
  }
  function updateDragline(active, bridge) {
    spider.updateMatrixWorld();
    spinneret.set(-.79,0,-.05);
    spider.localToWorld(spinneret);
    if(!trail.length||trail[0].distanceToSquared(spinneret)>.0064){
      trail.unshift(spinneret.clone());
      if(trail.length>TRAIL)trail.pop();
    }
    let n=0;
    if(active){
      setStrand(n++,spinneret,trail[0],.95,.95);
      for(let i=0;i+1<trail.length&&n<TRAIL;i++){
        const fade=Math.pow(1-(i+1)/TRAIL,1.6)*.85;
        setStrand(n++,trail[i],trail[i+1],Math.pow(1-i/TRAIL,1.6)*.85,fade);
      }
      if(bridge) setStrand(n++,spinneret,stitchHead,1,.7);
    }
    fPosition.needsUpdate=fTip.needsUpdate=fGlow.needsUpdate=true;
    filamentGeometry2.setDrawRange(0,n*6);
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
    const mesh=silk(curves,.28,hub.id,0,1.15,1);
    unspool(mesh.geometry,0);
    mesh.geometry.userData.points=curves.flatMap(curve=>curve.slice(1));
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

  // Screen-space clearance: whatever the depth difference, the spider (legs included) never overlaps an emblem
  // on screen. Inside the keep-out disc (medallion radius + .75) it is lifted onto the upper rim.
  const clearProbe=vector(0,0,0), hubProbe=vector(0,0,0);
  function screenClear(point) {
    const focal=height/(2*Math.tan(T.MathUtils.degToRad(camera.fov)/2));
    const body=spider.scale.x;
    for(let pass=0;pass<2;pass++)for(const hub of hubs){
      const fade=clamp(hub.lightFalloff*(1-(hub.veil??0))/.2,0,1);
      if(fade<=0)continue;
      hubProbe.copy(hub.crown.position).applyMatrix4(camera.matrixWorldInverse);
      clearProbe.copy(point).applyMatrix4(camera.matrixWorldInverse);
      const hubDepth=-hubProbe.z, depth=-clearProbe.z;
      if(hubDepth<.6||depth<.6)continue;
      const r=medallionRadius*hub.crown.scale.x;
      const need=Math.max((r+.75)*focal/hubDepth, r*focal/hubDepth+1.1*body*focal/depth);
      const cx=hubProbe.x/hubDepth*focal, cy=hubProbe.y/hubDepth*focal;
      const sx=clearProbe.x/depth*focal, sy=clearProbe.y/depth*focal;
      const dx=sx-cx;
      if(Math.abs(dx)>=need)continue;
      const floor=cy+Math.sqrt(need*need-dx*dx);
      if(sy<floor) point.y+=(floor-sy)*fade*depth/focal;
    }
  }
  const screenPoint=vector(0,0,0), traveler=vector(0,0,0), aim=vector(0,0,0), projected=vector(0,0,0);
  let heading=0, angularVelocity=0;
  let width=1,height=1,scrollEnd=1, progress=0, targetProgress=0;
  let hovered=-1,pinned=-1,selected=-1,frame=0,last=0,time=0,paused=false,contextLost=false;
  const pace=atwPace(w=>w<=768?1.75:2.25);
  const applyRatio=()=>{renderer.setPixelRatio(pace.ratio(width,height));renderer.setSize(width,height,false);const ratio=renderer.getPixelRatio();glintsDraw.material.uniforms.density.value=ratio;uniforms.pixelRatio.value=ratio;uniforms.resolution.value.set(width*ratio,height*ratio);};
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
    unspool(finalSilk,approach);
    unspool(engaged,approach>.99?1:0);
    centerGlow.visible=approach>.83;
    centerGlow.material.opacity=ease((approach-.83)/.17)*(.32+.25*Math.sin(time*3.1)**2);
    // PULSE: a 72 BPM lub-dub. Each beat sends a light ring out through the finished web.
    const beat=(time*72/60)%1;
    const heartbeatLight=moving?Math.exp(-((beat-.10)**2)/.0012)+.48*Math.exp(-((beat-.34)**2)/.002):0;
    const tension=engaged.attributes.strength;
    if(approach>.99){
      tension.array.fill(.22+.2*heartbeatLight);
      tension.needsUpdate=true;
    }
    const beatAge=beat<.34?beat-.10:beat-.34;
    uniforms.beatOrigin.value.copy(finalCenter);
    uniforms.beatRadius.value=beatAge<0?-10:.6+beatAge*14;
    uniforms.beatLevel.value=approach>.8&&moving?ease((approach-.8)/.2)*Math.exp(-Math.max(0,beatAge)*2.2)*(beat<.34?1:.6):0;
    pulseRings.forEach((ring,i)=>{
      const age=((beat-(i?.34:.10))%1+1)%1;
      ring.visible=uniforms.beatLevel.value>0||(approach>.8&&!moving);
      ring.scale.setScalar(.7+age*13);
      ring.material.opacity=ease((approach-.8)/.2)*(i?.32:.55)*Math.exp(-age*3.2)*(moving?1:.4);
    });
    const path=routeParameter(progress);
    const spiderPath=routeParameter(clamp(progress+.055,0,1));
    const ahead=clamp(progress+.08,0,1);
    if(ahead>=.85) finalThread.getPoint(ease((ahead-.85)/.15),holeCenter);
    else route.getPoint(routeParameter(ahead),holeCenter);
    const opening=2.9*ease((progress-.085)/.08)*(1-ease((progress-.92)/.08));
    uniforms.aperture.value.set(holeCenter.x,holeCenter.y,holeCenter.z,opening);
    let weavingStitch=false;
    stitches.forEach((geometry,i)=>{
      const start=(i+.63)/6;
      const completed=ease((spiderPath-start)/.11);
      unspool(geometry,completed);
      if(completed>0&&completed<1){
        const points=geometry.userData.points;
        stitchHead.copy(points[Math.min(points.length-1,Math.floor(points.length*completed))]);
        weavingStitch=true;
      }
    });
    route.getPoint(path,aim);
    const mobile=width<700;
    // Scroll zoom: pull back to reveal the web between systems, push in as each emblem arrives.
    const leg=(path*6)%1, travel=Math.sin(Math.PI*leg)*(progress>.02&&progress<.97?1:0);
    camera.fov=45+5*travel;
    camera.updateProjectionMatrix();
    camera.position.set(aim.x-(mobile?.28:camera.aspect*1.16),aim.y-(mobile?2.35:0),aim.z+10.8+2.6*travel);
    camera.rotation.set(mobile?.025:0,0,0);
    camera.updateMatrixWorld();
    for(let i=0;i<hubs.length;i++){
      const hub=hubs[i];
      const weave=ease((progress-(stops[i]+.035))/(stops[i+1]-stops[i]));
      unspool(connections[i],weave);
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
    if(!assembling){ clearEmblems(traveler); screenClear(traveler); }
    const vx=traveler.x-spider.position.x,vy=traveler.y-spider.position.y;
    if(vx*vx+vy*vy>.000006){
      const turn=Math.atan2(vy,vx)-heading;
      const error=Math.atan2(Math.sin(turn),Math.cos(turn));
      angularVelocity+=(error*9-angularVelocity)*(1-Math.exp(-dt*11));
    }else angularVelocity*=Math.exp(-dt*8);
    if(moving)heading+=angularVelocity*dt;
    spider.position.lerp(traveler,moving?1-Math.pow(.81,dt*60):1);
    if(!assembling){ clearEmblems(spider.position); screenClear(spider.position); }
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
    const damping = moving ? 1-Math.pow(.92,dt*60) : 1;
    for(const hub of hubs){
      hub.glow = T.MathUtils.lerp(hub.glow,Number(hub===active),damping);
      hub.veil = T.MathUtils.lerp(hub.veil ?? 0,Number(hub.clash),damping);
      const opacity = hub.lightFalloff * (1-hub.veil) * T.MathUtils.lerp(active ? .32 : .88,.88,hub.glow);
      const beatLight = hub.id===5 ? heartbeatLight : 0;
      hub.crown.rotation.set(.10,Math.sin(time*.78+hub.id)*.17,.025);
      hub.crown.scale.setScalar(1+.12*hub.glow);
      hub.crown.visible = opacity>.008;
      for(const material of hub.fades) material.opacity = opacity;
      hub.backlight.uniforms.level.value = opacity*(.16+.5*hub.glow+beatLight*.25);
      hub.face.emissiveIntensity = .35+.90*hub.glow;
      hub.rim.emissiveIntensity = .08+.7*hub.glow;
      hub.detail.emissiveIntensity = .35+.90*hub.glow + beatLight*.55;
      hub.second.emissiveIntensity = .3+.6*hub.glow;
      if(hub.crown.visible) hub.tick(time,hub.glow,beat,beatLight);
    }
    spider.scale.setScalar(mobile?.72:1);
    const tracking=Math.abs(pointer.x)<=1&&Math.abs(pointer.y)<=1;
    projected.copy(spider.position).project(camera);
    const cursorHeading=Math.atan2(pointer.y-projected.y,(pointer.x-projected.x)*camera.aspect)-heading;
    const look=tracking?clamp(Math.sin(cursorHeading),-.7,.7):0;
    spider.rotation.set(.13,0,heading);
    thorax.rotation.z=look*.29;
    // Pedipalps tap the silk alternately, faster while walking.
    palps.forEach((palp,i)=>{
      palp.rotation.z=look*.62+(i?1:-1)*Math.sin(time*3.1)*.16;
      palp.position.z=.01+.035*Math.max(0,Math.sin(gait*2+(i?Math.PI:0)));
    });
    const weaving=approach>.98;
    const travelled=Math.min(.5,spider.position.distanceTo(lastPosition));
    lastPosition.copy(spider.position);
    if(moving)gait+=weaving?dt*3.1:travelled*16+dt*.35;
    stepSpider(gait,weaving,dt>0?travelled/dt*.02:0);
    spinnerets.forEach((gland,i)=>gland.scale.set(.032+.006*Math.sin(time*7+i),.022,.024));
    if(weaving) stitchHead.copy(finalCenter);
    updateDragline(!assembling&&!reduced.matches, weavingStitch||weaving);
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
    page.webProbe=webProbe;
    if(moving)invalidate();
  }
  // Read-only geometry probe for automated checks: screen-space gap (px) between the spider body and each visible emblem rim.
  function webProbe() {
    const focal=height/(2*Math.tan(T.MathUtils.degToRad(camera.fov)/2));
    clearProbe.copy(spider.position).applyMatrix4(camera.matrixWorldInverse);
    const depth=-clearProbe.z, sx=clearProbe.x/depth*focal, sy=clearProbe.y/depth*focal;
    return hubs.filter(hub=>hub.crown.visible&&hub.lightFalloff*(1-(hub.veil??0))>.5).map(hub=>{
      hubProbe.copy(hub.crown.position).applyMatrix4(camera.matrixWorldInverse);
      const hd=-hubProbe.z, r=medallionRadius*hub.crown.scale.x*focal/hd;
      const gap=Math.hypot(sx-hubProbe.x/hd*focal,sy-hubProbe.y/hd*focal)-r-.47*spider.scale.x*focal/depth;
      return {id:hub.id,gap:Math.round(gap),rim:Math.round(r)};
    });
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
