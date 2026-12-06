(() => {
  const layer = document.querySelector('[data-scene]');
  if (!layer) return;

  const theme = layer.dataset.scene;
  const stage = layer.closest('.stage, .qame-feature, .data-chapter, .study-banner');
  const film = theme === 'brand' ? stage.querySelector('video') : null;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const brass = '#C89D6C';
  let visible = false;
  let frame = 0;
  let setup;
  let draw;
  let progress = 0;
  let pointerX = 0;
  let pointerY = 0;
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
    const update = {home: sanctuary, brand: espresso, web: dataGlass, studies: wing}[theme](T, scene);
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

  function schedule() {
    if (visible && !document.hidden && !frame) frame = requestAnimationFrame(render);
  }

  function render(now) {
    frame = 0;
    if (!visible || document.hidden) return;
    const rect = stage.getBoundingClientRect();
    const target = theme === 'home'
      ? clamp(-rect.top / Math.max(1, rect.height))
      : theme === 'web'
        ? clamp(-rect.top / Math.max(1, rect.height - innerHeight))
        : clamp((innerHeight - rect.top) / (innerHeight + rect.height));
    const dt = Math.min((now - (last || now - 16)) / 1000, .05);
    last = now;
    const moving = canMove();
    const ease = 1 - Math.exp(-dt * 8);
    progress += (target - progress) * ease;
    x += ((moving ? pointerX : 0) - x) * ease;
    y += ((moving ? pointerY : 0) - y) * ease;

    if (theme === 'home') {
      stage.style.setProperty('--desk-x', (moving ? 12 * x : 0) + 'px');
      stage.style.setProperty('--desk-y', (moving ? 8 * y : 0) + 'px');
      stage.style.setProperty('--desk-zoom', moving ? 1 + .13 * progress : 1);
    }
    if (film && !film.error && film.readyState >= 2 && moving && !film.seeking && Number.isFinite(film.duration)) {
      const time = Math.min(film.duration - .05, progress * film.duration);
      if (time >= 0 && Math.abs(film.currentTime - time) > .04) film.currentTime = time;
    }
    const showScene = !film || film.error;
    if (showScene && draw) {
      draw(moving ? now / 1000 : 0, moving ? progress : 0, moving ? x : 0, moving ? y : 0);
      layer.classList.add('is-rendered');
    }
    if (moving && (draw || film || theme === 'home')) schedule();
  }

  const startWhenNeeded = () => {
    if (visible && (!film || film.error) && !setup) setup = start().catch(() => {});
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
    if (event.pointerType === 'touch') return;
    const rect = layer.getBoundingClientRect();
    pointerX = clamp((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointerY = clamp((event.clientY - rect.top) / rect.height) * 2 - 1;
  }, {passive: true});
  stage.addEventListener('pointerleave', () => { pointerX = pointerY = 0; });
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

  function wing(T, scene) {
    const group = new T.Group();
    group.position.set(.9,.3,0);
    scene.add(group);
    const geometry = new T.PlaneGeometry(7.5, 2.35, 60, 24);
    const points = geometry.attributes.position;
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i);
      const y = points.getY(i);
      const span = (x + 3.75) / 7.5;
      const chord = (y + 1.175) / 2.35;
      points.setXYZ(i, x, y * (1 - .63 * span) + span ** 1.6 * 1.55, Math.sin(chord * Math.PI) * (.6 - span * .42) + .2 * span ** 2);
    }
    geometry.computeVertexNormals();
    const uniforms = {uSweep: {value: 0}, uBrass: {value: new T.Color(brass)}};
    const surface = new T.ShaderMaterial({
      uniforms, side: T.DoubleSide,
      vertexShader: `
        varying vec2 vUv; varying vec3 vN;
        void main(){vUv=uv;vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
      `,
      fragmentShader: `
        varying vec2 vUv; varying vec3 vN;
        uniform float uSweep; uniform vec3 uBrass;
        void main(){
          float brush=fract(sin(floor(vUv.y*950.)*57.91)*43758.);
          float contour=pow(abs(dot(normalize(vN),normalize(vec3(.13,.9,.4)))),3.);
          float beam=exp(-abs(vUv.x+.31*vUv.y-uSweep)*34.);
          float edge=pow(abs(2.*vUv.y-1.),26.);
          vec3 titanium=vec3(.19,.19,.2)*(.38+contour)*(.77+.23*brush);
          gl_FragColor=vec4(titanium+uBrass*(beam*(.55+.45*contour)+edge*.22),1.);
        }`,
    });
    group.add(new T.Mesh(geometry, surface));
    const turbine = new T.Mesh(new T.TorusGeometry(.57,.10,12,64), surface);
    turbine.position.set(-1.6,-.46,.49);
    turbine.rotation.y = -.42;
    group.add(turbine);
    return (_time, scroll, px, py) => {
      uniforms.uSweep.value = -.12 + scroll * 1.6;
      group.rotation.set(-.25 + py * .12, -.12 + px * .16, -.15 + scroll * .24);
    };
  }
})();
