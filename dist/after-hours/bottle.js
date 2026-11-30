let portfolioThreeRequest;

function loadPortfolioThree() {
  if (window.THREE) return Promise.resolve(window.THREE);
  if (portfolioThreeRequest) return portfolioThreeRequest;

  const script = document.createElement('script');
  const embedded = document.getElementById('three-runtime');
  if (embedded) {
    script.textContent = embedded.textContent;
    document.body.append(script);
    return Promise.resolve(window.THREE);
  }

  portfolioThreeRequest = new Promise((resolve, reject) => {
    script.src = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js';
    script.onload = () => resolve(window.THREE);
    script.onerror = reject;
    document.head.append(script);
  });
  return portfolioThreeRequest;
}

function superellipseLoft(T, profile, levels, punt = 0, meniscus = 0) {
  const sides = 128;
  const positions = [];
  const indices = [];
  const contour = Array.from({length: sides}, (_, i) => {
    const angle = 2 * Math.PI * i / sides;
    const power = value => Math.sign(value) * Math.abs(value) ** (2 / 3.6);
    return [power(Math.cos(angle)), power(Math.sin(angle))];
  });
  function ring(x, y, z) {
    for (const [u, v] of contour) positions.push(x * u, y, z * v);
  }
  function bridge(from, to) {
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      indices.push(from + i, to + i, from + next, from + next, to + i, to + next);
    }
  }

  const [baseX, baseY, baseZ] = profile(0);
  const [topX, topY, topZ] = profile(1);
  const endRings = 12;
  for (let i = 1; i <= endRings; i++) {
    const radius = i / endRings;
    ring(baseX * radius, baseY + punt * (1 - radius ** 2) ** 3, baseZ * radius);
  }
  for (let i = 1; i <= levels; i++) ring(...profile(i / levels));
  for (let i = endRings - 1; i > 0; i--) {
    const radius = i / endRings;
    ring(topX * radius, topY - meniscus * (1 - radius ** 8), topZ * radius);
  }

  const last = positions.length / 3 - sides;
  for (let start = 0; start < last; start += sides) bridge(start, start + sides);
  const bottom = positions.length / 3;
  positions.push(0, baseY + punt, 0, 0, topY - meniscus, 0);
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    indices.push(bottom, i, next, bottom + 1, last + next, last + i);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function crystalProfile(y) {
  const foot = Math.sqrt(1 - Math.min(1, Math.max(0, (-.83 - y) / .16)) ** 2);
  const shoulder = Math.min(1, Math.max(0, (y - .29) / .43));
  const roll = shoulder ** 3 * (10 + shoulder * (-15 + 6 * shoulder));
  return [.65 - .10 * (1 - foot) - .405 * roll, y, .39 - .075 * (1 - foot) - .16 * roll];
}

function studioEnvironment(T, renderer) {
  const width = 384;
  const height = 192;
  const data = new Float32Array(width * height * 4);
  const lights = [
    {angle: -.93, spread: .16, reach: .64, rgb: [4.8, 3.8, 3.15]},
    {angle: 1.02, spread: .21, reach: .72, rgb: [2.75, 3.2, 4.5]},
    {angle: -2.45, spread: .39, reach: .48, rgb: [1.95, .86, .39]},
    {angle: 2.42, spread: .44, reach: .54, rgb: [.53, .68, 1.87]},
  ];
  for (let y = 0; y < height; y++) {
    const latitude = Math.PI * ((y + .5) / height - .5);
    for (let x = 0; x < width; x++) {
      const longitude = 2 * Math.PI * ((x + .5) / width - .5);
      const offset = 4 * (y * width + x);
      const fill = .13 + .26 * Math.max(0, Math.sin(latitude));
      data.set([fill, fill, fill * 1.2, 1], offset);
      for (const {angle, spread, reach, rgb} of lights) {
        const delta = Math.atan2(Math.sin(longitude - angle), Math.cos(longitude - angle));
        const strip = Math.exp(-.5 * ((delta / spread) ** 2 + (latitude / reach) ** 6))
          * Math.cos(latitude) ** 2;
        for (let channel = 0; channel < 3; channel++) data[offset + channel] += rgb[channel] * strip;
      }
    }
  }
  const source = new T.DataTexture(data, width, height, T.RGBAFormat, T.FloatType);
  source.mapping = T.EquirectangularReflectionMapping;
  source.needsUpdate = true;
  const pmrem = new T.PMREMGenerator(renderer);
  const environment = pmrem.fromEquirectangular(source);
  source.dispose();
  pmrem.dispose();
  return environment;
}

function mountFragrancePreview(mount, interaction = mount.parentElement) {
  const T = window.THREE;
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0, 0);
  renderer.domElement.className = 'collection-canvas';
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1.72, 1.72, 1.72, -1.72, .1, 30);
  camera.position.set(0, .32, 6.4);
  camera.lookAt(0, 0, 0);

  const bottle = new T.Group();
  scene.add(bottle);
  const environment = studioEnvironment(T, renderer);
  scene.environment = environment.texture;
  const glass = new T.Mesh(superellipseLoft(T, t => crystalProfile(-.99 + 1.71 * t), 64, .095),
    new T.MeshPhysicalMaterial({
      color: 0x121418, transmission: .96, ior: 1.52, thickness: 1.5,
      roughness: .025, metalness: 0, clearcoat: 1, clearcoatRoughness: .02,
      attenuationColor: 0xbac7dc, attenuationDistance: 5,
      // Composite the reflective shell over the separately shaded liquid.
      transparent: true, opacity: .68, depthWrite: false,
    }));
  glass.renderOrder = 2;
  bottle.add(glass);

  const liquidMaterial = new T.MeshPhysicalMaterial({
    transmission: .88, ior: 1.36, roughness: .04, thickness: .46,
    attenuationDistance: .78, emissiveIntensity: .18, side: T.FrontSide,
  });
  const liquid = new T.Mesh(superellipseLoft(T, t => {
    const [x, y, z] = crystalProfile(-.76 + 1.01 * t);
    return [x - .09, y, z - .09];
  }, 64, 0, .012), liquidMaterial);
  bottle.add(liquid);

  const capMaterial = new T.MeshPhysicalMaterial({
    color: 0x34363d, metalness: .92, roughness: .26, clearcoat: .35,
  });
  const cap = new T.Mesh(superellipseLoft(T, t => {
    const y = .785 + .43 * t;
    const edge = Math.max(0, .015 - Math.min(y - .785, 1.215 - y));
    const chamfer = .015 - Math.sqrt(Math.max(0, .015 ** 2 - edge ** 2));
    return [.259 - chamfer, y, .226 - chamfer];
  }, 48), capMaterial);
  bottle.add(cap);
  const titanium = new T.MeshStandardMaterial({color: 0x131415, metalness: .86, roughness: .31});
  const champagne = new T.MeshStandardMaterial({color: 0xa16424, metalness: .75, roughness: .24});
  const collar = new T.Group();
  for (const [bottom, top, x, z, material] of [
    [.70, .752, .258, .226, titanium],
    [.752, .762, .250, .218, champagne],
    [.762, .788, .258, .226, titanium],
  ]) {
    collar.add(new T.Mesh(superellipseLoft(T, t => [x, bottom + (top - bottom) * t, z], 4), material));
  }

  bottle.add(collar);
  const atomizer = new T.Mesh(superellipseLoft(T, t => {
    const edge = .012 * (Math.abs(t * 2 - 1) ** 8);
    return [.111 - edge, .724 + .18 * t, .096 - edge];
  }, 24), champagne);
  bottle.add(atomizer);

  const label = document.createElement('canvas');
  label.width = 448;
  label.height = 448;
  const ink = label.getContext('2d');
  ink.fillStyle = '#e9b98b';
  ink.textAlign = 'center';
  ink.font = '67px Georgia';
  ink.fillText('AFTER', 224, 189);
  ink.fillText('HOURS', 224, 275);
  ink.font = '24px sans-serif';
  ink.fillText('ATW STUDIO', 224, 365);
  const texture = new T.CanvasTexture(label);
  texture.colorSpace = T.SRGBColorSpace;
  const face = new T.Mesh(new T.PlaneGeometry(.92, .92), new T.MeshBasicMaterial({map: texture, transparent: true, depthWrite: false}));
  face.position.set(0, -.14, .392);
  face.renderOrder = 3;
  bottle.add(face);

  const dusk = new T.Color(0xad5b35);
  const dawn = new T.Color(0xe1ad70);
  const duskAbsorption = new T.Color(0x793a55);
  const dawnAbsorption = new T.Color(0xd69051);
  const story = mount.closest('[data-fragrance-story]');
  const slider = story?.querySelector('[data-fragrance-phase]');
  const preset = story?.querySelector('[data-motion-preset]');
  const explode = story?.querySelector('[data-explode]');
  function updateLiquid() {
    const phase = slider ? Number(slider.value) / 100 : .3;
    liquidMaterial.color.copy(dusk).lerp(dawn, phase);
    liquidMaterial.attenuationColor.copy(duskAbsorption).lerp(dawnAbsorption, phase);
    liquidMaterial.emissive.copy(liquidMaterial.attenuationColor);
    liquidMaterial.attenuationDistance = T.MathUtils.lerp(.58, 1.15, phase);
  }
  updateLiquid();

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const events = new AbortController();
  const options = {signal: events.signal};
  let hoverX = 0, hoverY = 0, spin = 0, velocity = 0, dragX = 0;
  let pointerId = null, lastDrag = 0, dragVelocity = 0, dragged = false;
  let frame = 0, previous = 0, visible = false;
  let framing = 0, expansion = 0, aspect = 1, projectionScale = 1;
  const basePitch = .08;
  const baseYaw = -.32;
  const smooth = value => {
    const t = T.MathUtils.clamp(value, 0, 1);
    return t * t * (3 - 2 * t);
  };
  bottle.rotation.set(basePitch, baseYaw, -.08);
  const render = () => renderer.render(scene, camera);
  function project() {
    const halfHeight = 1.72 * projectionScale * Math.max(1, .66 / aspect);
    camera.left = -halfHeight * aspect;
    camera.right = halfHeight * aspect;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
  }
  function resize() {
    const {clientWidth: width, clientHeight: height} = mount;
    if (!width || !height) return;
    aspect = width / height;
    project();
    renderer.setSize(width, height, false);
    render();
  }
  function update(now) {
    if (!visible) return;
    const elapsed = previous ? Math.min((now - previous) / (1000 / 60), 6) : 1;
    previous = now;
    const rate = preset?.value === 'snap' ? .10 : preset?.value === 'drift' ? .045 : .06;
    const weight = reduced.matches ? 1 : 1 - (1 - rate) ** elapsed;
    if (!reduced.matches && pointerId === null) {
      spin += velocity * elapsed;
      velocity *= .89 ** elapsed;
      if (Math.abs(velocity) < .0001) velocity = 0;
    }
    bottle.rotation.x = T.MathUtils.lerp(bottle.rotation.x, basePitch + hoverY * .08, weight);
    bottle.rotation.y = T.MathUtils.lerp(bottle.rotation.y, baseYaw + spin + hoverX * .14, weight);
    bottle.position.y = reduced.matches ? 0 : Math.sin(now * .0008) * .03;

    if (story) {
      const top = story.getBoundingClientRect().top;
      const remaining = document.documentElement.scrollHeight - window.innerHeight - (top + window.scrollY);
      const range = Math.max(1, Math.min(remaining, story.offsetHeight - story.firstElementChild.offsetHeight));
      const progress = T.MathUtils.clamp(-top / range, 0, 1);
      const macro = smooth((progress - .35) / .35);
      const reveal = smooth((progress - .70) / .30);
      const target = explode.getAttribute('aria-pressed') === 'true' ? 1 : reveal;
      expansion = T.MathUtils.lerp(expansion, target, weight);
      const zoom = T.MathUtils.lerp(1 + .75 * macro, 1.25, expansion);
      const targetY = T.MathUtils.lerp(.49 * macro, .42, expansion);
      framing = T.MathUtils.lerp(framing, targetY, weight);
      const scale = 1 + .18 * expansion;
      if (Math.abs(camera.zoom - zoom) > .0001 || Math.abs(projectionScale - scale) > .0001) {
        camera.zoom = T.MathUtils.lerp(camera.zoom, zoom, weight);
        projectionScale = scale;
        project();
      }
      camera.position.y = .32 + framing;
      camera.lookAt(0, framing, 0);
      cap.position.y = .63 * expansion;
      collar.position.y = .19 * expansion;
      atomizer.position.y = .37 * expansion;
    }
    render();
    frame = requestAnimationFrame(update);
  }

  mount.append(renderer.domElement);
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(mount);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    cancelAnimationFrame(frame);
    previous = 0;
    if (visible) frame = requestAnimationFrame(update);
  });
  visibility.observe(mount);
  slider?.addEventListener('input', () => {
    updateLiquid();
    render();
  }, options);
  explode?.addEventListener('click', () => {
    const pressed = explode.getAttribute('aria-pressed') === 'true';
    explode.setAttribute('aria-pressed', String(!pressed));
  }, options);

  interaction.addEventListener('pointermove', event => {
    if (pointerId === event.pointerId) {
      const delta = event.clientX - dragX;
      const angle = delta * .012;
      if (delta) {
        spin += angle;
        dragVelocity = T.MathUtils.clamp(angle * 16 / Math.max(8, event.timeStamp - lastDrag), -.18, .18);
        dragX = event.clientX;
        lastDrag = event.timeStamp;
        dragged = true;
      }
    } else if (!reduced.matches && event.pointerType !== 'touch') {
      const rect = interaction.getBoundingClientRect();
      hoverX = T.MathUtils.clamp(2 * (event.clientX - rect.left) / rect.width - 1, -1, 1);
      hoverY = T.MathUtils.clamp(2 * (event.clientY - rect.top) / rect.height - 1, -1, 1);
    }
  }, options);
  interaction.addEventListener('pointerleave', () => {
    hoverX = hoverY = 0;
  }, options);
  if (story) {
    interaction.addEventListener('pointerdown', event => {
      if (event.button !== 0 || pointerId !== null) return;
      pointerId = event.pointerId;
      dragX = event.clientX;
      lastDrag = event.timeStamp;
      dragVelocity = velocity = 0;
      dragged = false;
      interaction.setPointerCapture(pointerId);
    }, options);
    function endDrag(event) {
      if (event.pointerId !== pointerId) return;
      velocity = dragged && event.type === 'pointerup' && event.timeStamp - lastDrag < 90
        ? dragVelocity : 0;
      pointerId = null;
      hoverX = hoverY = 0;
    }
    interaction.addEventListener('pointerup', endDrag, options);
    interaction.addEventListener('pointercancel', endDrag, options);
    interaction.addEventListener('lostpointercapture', endDrag, options);
  }
  renderer.domElement.addEventListener('webglcontextlost', () => {
    observer.disconnect();
    visibility.disconnect();
    cancelAnimationFrame(frame);
    events.abort();
    environment.dispose();
    texture.dispose();
    bottle.traverse(object => {
      object.geometry?.dispose();
      object.material?.dispose();
    });
    renderer.dispose();
    if (slider) slider.disabled = true;
    if (story) delete story.dataset.live;
    if (explode) explode.closest('.fragrance-controls').hidden = true;
    delete mount.dataset.ready;
    renderer.domElement.remove();
  }, {once: true});
  if (slider) slider.disabled = false;
  mount.dataset.ready = '';
}
