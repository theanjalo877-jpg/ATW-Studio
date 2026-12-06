document.querySelectorAll('[data-scene]').forEach(layer => {

  const theme = layer.dataset.scene;
  const stage = layer.closest('.stage, .qame-feature, .data-chapter, .study-banner, .studio-showcase');
  const film = theme === 'brand' ? stage.querySelector('video:not([data-film])') : null;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const brass = '#C89D6C';
  let visible = false;
  let frame = 0;
  let setup;
  let draw;
  let progress = 0;
  let pointerX = 0;
  let pointerY = 0;
  let pointerOverGlobe = false;
  let x = 0;
  let y = 0;
  let last = 0;
  const clamp = value => Math.max(0, Math.min(1, value));
  const canMove = () => !reduced.matches && !document.body.classList.contains('motion-paused');

  async function start() {
    const embedded = document.getElementById('three-runtime');
    if (!window.THREE && embedded && typeof loadPortfolioThree !== 'function') {
      const runtime = document.createElement('script');
      runtime.textContent = embedded.textContent;
      document.body.append(runtime);
    }
    const T = window.THREE || (typeof loadPortfolioThree === 'function'
      ? await loadPortfolioThree()
      : await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js'));
    const renderer = new T.WebGLRenderer({alpha: true, antialias: true, powerPreference: 'low-power'});
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(36, 1, .1, 80);
    camera.position.z = 10;
    const update = {home: sanctuary, brand: espresso, web: dataGlass, studies: aviationGlobe, showcase: showcaseModels}[theme](T, scene);
    layer.append(renderer.domElement);
    renderer.domElement.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      draw = undefined;
      layer.classList.remove('is-rendered');
      renderer.domElement.remove();
      renderer.dispose();
      resizeObserver.disconnect();
    });
    const resizeObserver = new ResizeObserver(() => {
      camera.aspect = layer.clientWidth / Math.max(1, layer.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(layer.clientWidth, layer.clientHeight, false);
      schedule();
    });
    resizeObserver.observe(layer);
    draw = (time, scroll, px, py) => {
      update(time, scroll, px, py, camera);
      renderer.render(scene, camera);
    };
    schedule();
  }

  function replacedByFilm() {
    return theme === 'studies' && stage.classList.contains('is-cinema-ready');
  }

  function schedule() {
    if (!replacedByFilm() && visible && !document.hidden && !frame) frame = requestAnimationFrame(render);
  }

  function render(now) {
    frame = 0;
    if (!visible || document.hidden || replacedByFilm()) return;
    const rect = stage.getBoundingClientRect();
    const target = theme === 'home'
      ? clamp(-rect.top / Math.max(1, rect.height))
      : theme === 'web'
        ? clamp(-rect.top / Math.max(1, rect.height - innerHeight))
        : theme === 'studies'
          ? clamp(-rect.top / Math.max(1, rect.height * .8))
          : clamp((innerHeight - rect.top) / (innerHeight + rect.height));
    const dt = Math.min((now - (last || now - 16)) / 1000, .05);
    last = now;
    const moving = canMove();
    const ease = 1 - Math.exp(-dt * 8);
    progress += (target - progress) * ease;
    x += ((moving ? pointerX : 0) - x) * ease;
    y += ((moving ? pointerY : 0) - y) * ease;

    if (theme === 'home') {
      stage.style.setProperty('--desk-zoom', moving ? 1 + .29 * progress : 1);
    }
    if (theme === 'studies') {
      const fade = target * target * (3 - 2 * target);
      layer.style.setProperty('--network-opacity', (1 - fade).toFixed(3));
    }
    if (draw) {
      draw(moving ? now / 1000 : 0, moving ? progress : 0, moving ? x : 0, moving ? y : 0);
      layer.classList.add('is-rendered');
    }
    if (moving && (draw || theme === 'home')) schedule();
  }

  const startWhenNeeded = () => {
    if (!visible || replacedByFilm() || (film && !film.error)) return;
    if (!setup) setup = start().catch(() => {});
    schedule();
  };
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
    }
    startWhenNeeded();
  }).observe(stage);
  film?.addEventListener('error', () => {
    film.classList.add('has-media-error');
    startWhenNeeded();
  });
  if (film?.error) film.classList.add('has-media-error');
  stage.addEventListener('pointermove', event => {
    if (theme === 'home' || event.pointerType === 'touch') return;
    const rect = layer.getBoundingClientRect();
    if (theme === 'studies') {
      pointerOverGlobe = event.clientX >= rect.left && event.clientX <= rect.right &&
        event.clientY >= rect.top && event.clientY <= rect.bottom;
      if (!pointerOverGlobe) {
        pointerX = pointerY = 0;
        return;
      }
    }
    pointerX = clamp((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointerY = clamp((event.clientY - rect.top) / rect.height) * 2 - 1;
  }, {passive: true});
  stage.addEventListener('pointerleave', () => { pointerX = pointerY = 0; pointerOverGlobe = false; });
  stage.addEventListener('cinema-error',startWhenNeeded);
  document.addEventListener('visibilitychange', schedule);
  document.addEventListener('studio-motion', schedule);
  reduced.addEventListener('change', schedule);

  function sanctuary(T, scene) {
    const positions = new Float32Array(120 * 3);
    const seeds = Array.from({length: 120}, (_, i) => ({
      height: (i * .618) % 1,
      radius: (i * .381) % 1,
      angle: i * 2.39996,
      speed: .025 + (i % 7) * .007,
    }));
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
    const motes = new T.Points(geometry, new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=3.;}',
      fragmentShader: 'void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(.78,.61,.42,.55*(1.-smoothstep(0.,.5,d)));}',
    }));
    motes.frustumCulled = false;
    scene.add(motes);
    return (time, scroll, px, py, camera) => {
      camera.position.set(px * .15, -py * .08, 10 - scroll);
      seeds.forEach(({height, radius, angle, speed}, i) => {
        const h = (height + time * speed) % 1;
        const steam = i > 92;
        const spread = steam ? .12 + .32 * h : .2 + 1.2 * h;
        positions[3*i] = (steam ? .58 : -.14) + Math.cos(angle + time * speed) * radius * spread;
        positions[3*i+1] = steam ? -.85 + h : 1.85 - h * 2.35;
        positions[3*i+2] = Math.sin(angle) * radius * spread;
      });
      geometry.attributes.position.needsUpdate = true;
    };
  }

  function espresso(T, scene) {
    const uniforms = {uTime: {value: 0}, uScroll: {value: 0}};
    const material = new T.ShaderMaterial({
      uniforms, depthTest: false,
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime, uScroll;
        float hash(vec2 p){return fract(sin(dot(p,vec2(21.7,74.15)))*43758.54);}
        void main(){
          vec2 p=(vUv-vec2(.62,.53))*vec2(1.45,1.);
          float radius=length(p);
          float angle=atan(p.y,p.x);
          float swirl=sin(70.*radius + 5.*sin(3.*angle+radius*17.+uTime*.12)-uScroll*12.);
          float flecks=hash(floor(vUv*420.));
          float crema=smoothstep(.24,.95,swirl*.5+.5+flecks*.23);
          float cup=1.-smoothstep(.30,.312,radius);
          float rim=smoothstep(.309,.314,radius)*(1.-smoothstep(.319,.332,radius));
          vec2 weave=cos(vUv*vec2(770.,560.));
          vec3 linen=vec3(.17,.108,.071)*(1.+.23*weave.x*weave.y);
          vec3 coffee=mix(vec3(.16,.05,.018),vec3(.68,.35,.13),crema);
          gl_FragColor=vec4(mix(linen,coffee,cup)+rim*vec3(.29,.2,.13),1.);
        }`,
    });
    scene.add(new T.Mesh(new T.PlaneGeometry(2, 2), material));
    return (time, scroll) => { uniforms.uTime.value = time; uniforms.uScroll.value = scroll; };
  }

  function dataGlass(T, scene) {
    const group = new T.Group();
    group.position.x = .9;
    scene.add(group);
    const uniforms = {uTime: {value: 0}};
    const material = new T.ShaderMaterial({
      uniforms, transparent: true,
      vertexShader: `
        varying vec3 vNormal, vView;
        varying vec2 vUv;
        void main(){
          vec4 point=modelViewMatrix*vec4(position,1.);
          vNormal=normalize(normalMatrix*normal);
          vView=normalize(-point.xyz);
          vUv=uv;
          gl_Position=projectionMatrix*point;
        }`,
      fragmentShader: `
        varying vec3 vNormal,vView;
        varying vec2 vUv;
        uniform float uTime;
        void main(){
          vec3 n=normalize(vNormal), v=normalize(vView);
          vec3 ray=refract(-v,n,.68);
          float fresnel=pow(1.-max(dot(n,v),0.),3.);
          float bands=pow(.5+.5*sin(ray.x*25.+vUv.y*10.-uTime*1.2),8.);
          float wire=1.-smoothstep(.012,.033,min(min(vUv.x,1.-vUv.x),min(vUv.y,1.-vUv.y)));
          vec3 gold=vec3(.78,.61,.42), green=vec3(.16,.39,.29);
          vec3 color=vec3(.09,.075,.059)+mix(gold,green,smoothstep(-.3,.32,ray.y))*(bands*.55+fresnel*.58+wire*.42);
          gl_FragColor=vec4(color,.64+wire*.3);
        }`,
    });
    const geometry = new T.BoxGeometry(.58, 1, .58);
    const prisms = Array.from({length: 11}, (_, i) => {
      const bar = new T.Mesh(geometry, material);
      group.add(bar);
      return bar;
    });
    return (time, scroll, px, py) => {
      uniforms.uTime.value = time;
      const aligned = Math.min(1, scroll * 1.75);
      group.rotation.set(.22 + py * .13, -.32 + px * .21, 0);
      prisms.forEach((bar, i) => {
        const angle = i * Math.PI * 2 / prisms.length;
        const height = .6 + ((i * 7) % 11) * .16;
        bar.scale.y = height * (.58 + aligned * .42);
        bar.position.set(
          T.MathUtils.lerp(Math.cos(angle) * 2.2, (i - 5) * .67, aligned),
          T.MathUtils.lerp(Math.sin(angle) * .9, bar.scale.y * .5 - 1, aligned),
          T.MathUtils.lerp(Math.sin(angle) * 1.25, 0, aligned),
        );
        bar.rotation.y = angle * (1 - aligned) + Math.sin(time * .65 + i) * .10;
      });
    };
  }

  function showcaseModels(T, scene) {
    const display = new T.Group();
    scene.add(display, new T.HemisphereLight('#f6d1a1', '#241d25', 2.2));
    for (const [color, intensity, position] of [
      ['#f5c386', 23, [-3, 4, 5]], ['#819eb0', 16, [4, 1, -3]],
    ]) {
      const light = new T.PointLight(color, intensity);
      light.position.set(...position);
      scene.add(light);
    }

    const material = (color, metalness = .35) => new T.MeshStandardMaterial({color, metalness, roughness: .34});
    const copper = material('#bb7950', .56);
    const gold = material(brass, .52);
    const cream = material('#efe6d5', .14);
    const dark = material('#252f38', .53);
    const teal = material('#318475', .48);
    const models = new Map();
    function model(name) {
      const group = new T.Group();
      group.visible = false;
      display.add(group);
      models.set(name, group);
      return group;
    }
    function mesh(group, geometry, finish, x = 0, y = 0, z = 0) {
      const object = new T.Mesh(geometry, finish);
      object.position.set(x, y, z);
      group.add(object);
      return object;
    }
    const cup = model('qame');
    const profile = [[0,-.67],[.45,-.67],[.57,-.56],[.78,.31],[.77,.37],[.69,.35],[.56,-.43],[0,-.43]];
    mesh(cup, new T.LatheGeometry(profile.map(point => new T.Vector2(...point)), 72), cream);
    mesh(cup, new T.CylinderGeometry(.65,.64,.025,64), copper,0,.19);
    mesh(cup, new T.TorusGeometry(.33,.064,12,36), cream,.83,-.03);
    mesh(cup, new T.CylinderGeometry(1.15,1.04,.08,64), gold,0,-.71);

    const watch = model('meridian');
    mesh(watch, new T.CylinderGeometry(.73,.73,.22,64), gold).rotation.x = Math.PI / 2;
    mesh(watch, new T.CylinderGeometry(.62,.62,.05,64), dark,0,0,.12).rotation.x = Math.PI / 2;
    mesh(watch, new T.TorusGeometry(.68,.045,12,64), cream,0,0,.14);
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6;
      mesh(watch, new T.BoxGeometry(.026,.09,.022), cream,Math.sin(angle)*.54,Math.cos(angle)*.54,.16).rotation.z = -angle;
    }
    mesh(watch, new T.BoxGeometry(.035,.43,.024), gold,-.1,.08,.19).rotation.z = .75;
    mesh(watch, new T.BoxGeometry(.035,.32,.024), gold,.11,.04,.20).rotation.z = -1.25;
    for (const side of [-1,1]) for (let i = 0; i < 4; i++) {
      mesh(watch, new T.BoxGeometry(.55-i*.045,.16,.13), dark,0,side*(.78+i*.19),-.05-i*.075);
    }

    const fragrance = model('after-hours');
    const bottle = new T.Shape();
    bottle.moveTo(-.55,-.94); bottle.lineTo(.55,-.94);
    bottle.quadraticCurveTo(.65,-.94,.65,-.83); bottle.lineTo(.65,.44);
    bottle.quadraticCurveTo(.65,.60,.42,.67); bottle.lineTo(-.42,.67);
    bottle.quadraticCurveTo(-.65,.60,-.65,.44); bottle.lineTo(-.65,-.83);
    bottle.quadraticCurveTo(-.65,-.94,-.55,-.94);
    const glass = new T.ExtrudeGeometry(bottle,{depth:.56,bevelSize:.055,bevelThickness:.045,bevelSegments:4});
    glass.translate(0,0,-.28);
    mesh(fragrance,glass,material('#152435',.72));
    mesh(fragrance,new T.CylinderGeometry(.28,.28,.1,36),gold,0,.72);
    mesh(fragrance,new T.CylinderGeometry(.31,.27,.45,48),dark,0,1);

    const pulse = model('pulse');
    mesh(pulse,new T.TorusGeometry(.94,.04,12,64),copper);
    mesh(pulse,new T.TorusGeometry(1.11,.014,10,64),teal,0,0,-.10);
    const wave = [[-.75,0],[-.33,0],[-.22,.17],[-.12,-.16],[.026,.53],[.18,-.35],[.29,.17],[.40,0],[.75,0]];
    for (let i = 1; i < wave.length; i++) {
      const [ax,ay]=wave[i-1], [bx,by]=wave[i];
      const length = Math.hypot(bx-ax,by-ay);
      mesh(pulse,new T.BoxGeometry(length+.025,.035,.075),gold,(ax+bx)/2,(ay+by)/2,.08).rotation.z=Math.atan2(by-ay,bx-ax);
    }
    const clearview = model('clearview');
    [.47,.94,.75,1.36,1.78].forEach((height,i) => {
      mesh(clearview,new T.BoxGeometry(.28,height,.48),i%2?gold:teal,(i-2)*.44,height/2-.91,0);
    });
    const careem = model('careem');
    for (let i=0; i<5; i++) {
      const angle=i*2*Math.PI/5;
      const x=Math.cos(angle)*.96, y=Math.sin(angle)*.96;
      mesh(careem,new T.SphereGeometry(.15,24,16),i%2?gold:teal,x,y);
      mesh(careem,new T.BoxGeometry(.91,.023,.023),copper,x/2,y/2).rotation.z=angle;
    }
    mesh(careem,new T.IcosahedronGeometry(.23,1), cream);

    let active = cup;
    let changeAt = 0;
    let lastTime = 0;
    active.visible = true;
    const select = target => {
      const key = target?.closest('[data-project]')?.dataset.project;
      if (!models.has(key) || active === models.get(key)) return;
      active.visible = false;
      active = models.get(key);
      active.visible = true;
      changeAt = lastTime;
      schedule();
    };
    const selectAnchor = () => select(document.getElementById(location.hash.slice(1)));
    stage.addEventListener('focusin',event => select(event.target));
    stage.addEventListener('pointerover',event => select(event.target));
    addEventListener('hashchange',selectAnchor);
    selectAnchor();
    return (time, scroll, px, py) => {
      lastTime = time;
      const reveal = canMove() ? clamp((time-changeAt)*3) : 1;
      active.scale.setScalar(.79 + .21 * (1-(1-reveal)**3));
      display.rotation.set(.23+py*.18,Math.sin(time*.52)*.48+px*.4,scroll*.15-.08);
      display.position.y = Math.sin(time*1.16)*.08;
    };
  }

  function aviationGlobe(T, scene) {
    const radius = 2;
    const globe = new T.Group();
    scene.add(globe);
    const shell = new T.Mesh(new T.SphereGeometry(radius * .995, 40, 24),
      new T.MeshBasicMaterial({color:'#110E0C',transparent:true,opacity:.24,depthWrite:false}));
    shell.renderOrder = -1;
    globe.add(shell);

    function location(lat, lon, distance = radius) {
      const phi = T.MathUtils.degToRad(lat);
      const theta = T.MathUtils.degToRad(lon);
      return new T.Vector3(
        distance * Math.cos(phi) * Math.sin(theta),
        distance * Math.sin(phi),
        distance * Math.cos(phi) * Math.cos(theta),
      );
    }

    function lines(paths, color, opacity) {
      const segments = [];
      for (const path of paths) {
        for (let i = 1; i < path.length; i++) {
          segments.push(...path[i - 1].toArray(), ...path[i].toArray());
        }
      }
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(segments,3));
      globe.add(new T.LineSegments(geometry,new T.LineBasicMaterial({
        color, opacity, transparent:true, depthWrite:false,
      })));
    }

    const parallels = [-60,-40,-20,0,20,40,60].map(lat =>
      Array.from({length:73},(_,i) => location(lat,i * 5)));
    const meridians = Array.from({length:12},(_,i) =>
      Array.from({length:37},(_,j) => location(j * 5 - 90,i * 30)));
    lines([...parallels,...meridians],brass,.25);

    const hubs = [
      {name:'Abu Dhabi', code:'AUH', lat:24.43, lon:54.65},
      {name:'London', code:'LHR', lat:51.47, lon:-.45},
      {name:'Tokyo', code:'HND', lat:35.55, lon:139.78},
      {name:'New York', code:'JFK', lat:40.64, lon:-73.78},
    ].map(hub => ({...hub,point:location(hub.lat,hub.lon,radius * 1.008)}));
    const routes = [[0,1],[0,2],[0,3],[1,3]].map(([from,to]) => {
      const a = hubs[from].point;
      const b = hubs[to].point;
      const lift = radius * (1.17 + a.angleTo(b) * .24);
      return new T.CubicBezierCurve3(a,
        a.clone().lerp(b,.29).setLength(lift),
        a.clone().lerp(b,.71).setLength(lift),b);
    });
    lines(routes.map(curve => curve.getPoints(72)),brass,.73);

    function dots(positions, size, color) {
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position',positions);
      const material = new T.ShaderMaterial({
        transparent:true, depthWrite:false,
        uniforms:{size:{value:size * Math.min(devicePixelRatio || 1,1.5)}, tint:{value:new T.Color(color)}},
        vertexShader:'uniform float size; void main(){gl_PointSize=size;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:`
          uniform vec3 tint;
          void main(){
            float d=length(gl_PointCoord-.5);
            float alpha=(1.-smoothstep(.11,.5,d))*.69+exp(-d*d*100.)*.31;
            gl_FragColor=vec4(tint,alpha);
            #include <colorspace_fragment>
          }`,
      });
      const points = new T.Points(geometry,material);
      points.frustumCulled = false;
      globe.add(points);
      return points;
    }
    dots(new T.Float32BufferAttribute(hubs.flatMap(hub=>hub.point.toArray()),3),8,'#edbb87');
    const pulsePositions = new T.BufferAttribute(new Float32Array(routes.length * 6),3);
    dots(pulsePositions,5,'#fff0c8');
    const marker = dots(new T.BufferAttribute(new Float32Array(3),3),16,'#ffe4ad');
    marker.visible = false;
    const readout = layer.querySelector('.aviation-coordinate');
    const [code,detail] = readout.children;
    const world = new T.Vector3();
    const projected = new T.Vector3();
    const pulse = new T.Vector3();
    let selected, startedAt;

    return (time,_scroll,px,py,camera) => {
      startedAt ??= time;
      time = Math.max(0,time - startedAt);
      camera.position.z = camera.aspect < 1 ? 9.4 / camera.aspect : 9.4;
      camera.updateMatrixWorld();
      globe.rotation.set(.11 + py * .21, -.83 + time * .105 + px * .39, -.19);
      globe.updateMatrixWorld();
      routes.forEach((curve,index) => {
        for (let trail=0; trail<2; trail++) {
          curve.getPointAt((time * (.18 + index * .012) + index * .23 + trail * .5) % 1,pulse);
          pulsePositions.setXYZ(index * 2 + trail,pulse.x,pulse.y,pulse.z);
        }
      });
      pulsePositions.needsUpdate = true;

      let nearest;
      let distance = .29;
      if (pointerOverGlobe && canMove()) {
        for (const hub of hubs) {
          world.copy(hub.point).applyMatrix4(globe.matrixWorld);
          if (world.z * camera.position.z < radius ** 2) continue;
          projected.copy(world).project(camera);
          const offset = Math.hypot((pointerX - projected.x) * camera.aspect,pointerY + projected.y);
          if (offset < distance) {
            nearest = hub;
            distance = offset;
          }
        }
      }
      if (nearest !== selected) {
        selected = nearest;
        marker.visible = Boolean(selected);
        readout.hidden = !selected;
        if (selected) {
          marker.position.copy(selected.point);
          code.textContent = selected.code + ' · ' + selected.name;
          detail.textContent = selected.lat.toFixed(2) + '° N / ' +
            Math.abs(selected.lon).toFixed(2) + (selected.lon < 0 ? '° W' : '° E');
        }
      }
      if (selected) {
        projected.copy(selected.point).applyMatrix4(globe.matrixWorld).project(camera);
        readout.style.left = (50 + projected.x * 50) + '%';
        readout.style.top = (50 - projected.y * 50) + '%';
      }
    };
  }
});
