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

function superellipseContour(sides) {
  return Array.from({length: sides}, (_, i) => {
    const angle = 2 * Math.PI * i / sides;
    const power = value => Math.sign(value) * Math.abs(value) ** (2 / 3.6);
    return [power(Math.cos(angle)), power(Math.sin(angle))];
  });
}

function superellipseLoft(T, profile, levels, {punt = 0} = {}) {
  const sides = 128;
  const positions = [];
  const indices = [];
  const contour = superellipseContour(sides);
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
  const bottomRings = 12;
  for (let i = 1; i <= bottomRings; i++) {
    const radius = i / bottomRings;
    ring(baseX * radius, baseY + punt * (1 - radius ** 2) ** 3, baseZ * radius);
  }
  for (let i = 1; i <= levels; i++) ring(...profile(i / levels));
  for (let i = 11; i > 0; i--) {
    const radius = i / 12;
    ring(topX * radius, topY, topZ * radius);
  }

  const last = positions.length / 3 - sides;
  for (let start = 0; start < last; start += sides) bridge(start, start + sides);
  const bottom = positions.length / 3;
  positions.push(0, baseY + punt, 0, 0, topY, 0);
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

function meniscusGeometry(T, width, depth, height) {
  const sides = 128;
  const rings = 48;
  const contour = superellipseContour(sides);
  const positions = [0, height, 0];
  const indices = [];
  for (let ring = 1; ring <= rings; ring++) {
    const radius = ring / rings;
    const y = height + .015 * radius ** 8;
    const start = 1 + (ring - 1) * sides;
    for (let i = 0; i < sides; i++) {
      const [x, z] = contour[i];
      positions.push(x * width * radius, y, z * depth * radius);
      const next = (i + 1) % sides;
      if (ring === 1) {
        indices.push(0, start + next, start + i);
      } else {
        const inner = start - sides;
        indices.push(inner + i, inner + next, start + i, start + i, inner + next, start + next);
      }
    }
  }
  const surface = new T.BufferGeometry();
  surface.setAttribute('position', new T.Float32BufferAttribute(positions, 3).setUsage(T.DynamicDrawUsage));
  surface.setIndex(indices);
  surface.computeVertexNormals();
  const rim = new T.BufferGeometry();
  rim.setAttribute('position', new T.Float32BufferAttribute(positions.slice(-sides * 3), 3).setUsage(T.DynamicDrawUsage));
  return {surface, rim};
}

function studioEnvironment(T, renderer) {
  const width = 384;
  const height = 192;
  const data = new Float32Array(width * height * 4);
  const lights = [
    {angle: -.93, spread: .16, reach: .64, rgb: [3.6, 2.8, 2.35]},
    {angle: 1.02, spread: .21, reach: .72, rgb: [1.65, 1.9, 2.5]},
    {angle: -2.45, spread: .39, reach: .48, rgb: [1.95, .86, .39]},
    {angle: 2.42, spread: .44, reach: .54, rgb: [.53, .68, 1.87]},
  ];
  for (let y = 0; y < height; y++) {
    const latitude = Math.PI * ((y + .5) / height - .5);
    for (let x = 0; x < width; x++) {
      const longitude = 2 * Math.PI * ((x + .5) / width - .5);
      const offset = 4 * (y * width + x);
      const fill = .045 + .14 * Math.max(0, Math.sin(latitude));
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

function mountFragrancePreview(mount, interaction = mount.parentElement, {orbit = false} = {}) {
  const T = window.THREE;
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0, 0);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.domElement.className = 'collection-canvas';
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1.72, 1.72, 1.72, -1.72, .1, 30);
  camera.position.set(0, .32, 6.4);
  camera.lookAt(0, 0, 0);

  const bottle = new T.Group();
  scene.add(bottle);
  const environment = studioEnvironment(T, renderer);
  scene.environment = environment.texture;
  const bodyHeight = 1.71;
  const glassGeometry = superellipseLoft(T, t => crystalProfile(-.99 + bodyHeight * t), 64, {punt: .16});
  const glass = new T.Mesh(glassGeometry, new T.MeshPhysicalMaterial({
    color: 0x10141c, transmission: .92, ior: 1.54, thickness: 2.6,
    attenuationColor: 0x1e2838, attenuationDistance: 1.1,
    roughness: .02, metalness: .05, clearcoat: 1, clearcoatRoughness: .015,
    envMapIntensity: 2.4, transparent: true, opacity: .84, depthWrite: false,
  }));
  bottle.add(glass);

  const floor = -.99 + bodyHeight * .20;
  bottle.add(new T.Mesh(superellipseLoft(T, t => {
    const y = floor - .075 + .075 * t;
    const [x, , z] = crystalProfile(y);
    const roll = .74 + .07 * Math.sin(Math.PI * t);
    return [x * roll, y, z * roll];
  }, 16, {punt: .031}), new T.MeshPhysicalMaterial({
    color: 0x06080c, ior: 1.6, roughness: .04, metalness: .2,
    clearcoat: 1, clearcoatRoughness: .025, envMapIntensity: .48,
  })));

  const filmMaterial = new T.MeshPhysicalMaterial({
    color: 0x3a2210, emissive: 0x5c310e, emissiveIntensity: .35,
    roughness: .05, metalness: .15, clearcoat: 1, side: T.DoubleSide,
    transparent: true, opacity: .58, depthWrite: false,
  });
  const fillHeight = -.99 + bodyHeight * .74;
  const [cavityWidth, , cavityDepth] = crystalProfile(fillHeight + .015);
  const meniscus = meniscusGeometry(T, cavityWidth * .85, cavityDepth * .85, fillHeight);
  const film = new T.Mesh(meniscus.surface, filmMaterial);
  const rimLine = new T.LineLoop(meniscus.rim, new T.LineBasicMaterial({
    color: 0xe2a856, transparent: true, opacity: .86, depthWrite: false, toneMapped: false,
  }));
  film.renderOrder = 1;
  rimLine.renderOrder = 2;
  bottle.add(film, rimLine);

  const surface = meniscus.surface.attributes.position;
  const edge = meniscus.rim.attributes.position;
  const liquidRest = surface.array.slice();
  const radii = Array.from({length: surface.count}, (_, i) => Math.hypot(surface.getX(i), surface.getZ(i)));
  let sloshX = 0, sloshZ = 0, velocityX = 0, velocityZ = 0;
  let previousPitch = .08, previousYaw = -.32, previousZoom = 1;
  let surfaceMoving = false;
  function moveLiquid(elapsed, now, motionReduced) {
    const pitchDelta = (bottle.rotation.x - previousPitch) / elapsed;
    const yawDelta = (bottle.rotation.y - previousYaw) / elapsed;
    const zoomDelta = (camera.zoom - previousZoom) / elapsed;
    previousPitch = bottle.rotation.x;
    previousYaw = bottle.rotation.y;
    previousZoom = camera.zoom;
    const goalX = motionReduced ? 0 : T.MathUtils.clamp(-yawDelta * 2.6, -.18, .18);
    const goalZ = motionReduced ? 0 : T.MathUtils.clamp(pitchDelta * 2.9 - zoomDelta * .7, -.14, .14);
    // Fixed-size integration steps keep the spring stable on slower devices.
    const steps = Math.max(1, Math.ceil(elapsed));
    const dt = elapsed / steps;
    for (let i = 0; i < steps; i++) {
      velocityX = (velocityX + (goalX - sloshX) * .2 * dt) * .82 ** dt;
      velocityZ = (velocityZ + (goalZ - sloshZ) * .2 * dt) * .82 ** dt;
      sloshX += velocityX * dt;
      sloshZ += velocityZ * dt;
    }
    const energy = Math.abs(sloshX) + Math.abs(sloshZ) + Math.abs(velocityX) + Math.abs(velocityZ);
    const moving = !motionReduced && energy > .001;
    if (!moving && !surfaceMoving) return;
    const rippleAmp = Math.min(.009, energy * .12);
    const rimStart = surface.count - edge.count;
    for (let i = 0; i < surface.count; i++) {
      const offset = i * 3;
      const x = liquidRest[offset], y = liquidRest[offset + 1], z = liquidRest[offset + 2];
      const ripple = Math.sin(radii[i] * 10 - now * .005) * rippleAmp;
      const height = y + (moving ? sloshX * x + sloshZ * z + ripple : 0);
      surface.setY(i, height);
      if (i >= rimStart) edge.setY(i - rimStart, height);
    }
    surface.needsUpdate = true;
    edge.needsUpdate = true;
    meniscus.surface.computeVertexNormals();
    surfaceMoving = moving;
  }

  const capMaterial = new T.MeshPhysicalMaterial({
    color: 0x0e1013, metalness: .95, roughness: .22, clearcoat: .35,
  });
  const cap = new T.Mesh(superellipseLoft(T, t => {
    const y = .785 + .43 * t;
    const edge = Math.max(0, .015 - Math.min(y - .785, 1.215 - y));
    const chamfer = .015 - Math.sqrt(Math.max(0, .015 ** 2 - edge ** 2));
    return [.259 - chamfer, y, .226 - chamfer];
  }, 48), capMaterial);
  bottle.add(cap);
  const titanium = new T.MeshStandardMaterial({color: 0x131415, metalness: .86, roughness: .31});
  const champagne = new T.MeshStandardMaterial({color: 0xc89d54, metalness: .75, roughness: .24});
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
  const nozzle = new T.Mesh(new T.CylinderGeometry(.025, .025, .006, 24),
    new T.MeshStandardMaterial({color: 0x151416, metalness: .46, roughness: .28}));
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.set(0, .85, .097);
  atomizer.add(nozzle);
  bottle.add(atomizer);
  const dipTube = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([
    new T.Vector3(0, .73, -.02), new T.Vector3(.015, .3, -.035),
    new T.Vector3(.18, -.33, -.075), new T.Vector3(.44, -.60, -.13),
  ]), 32, .012, 12), new T.MeshStandardMaterial({
    color: 0xd6c4a5, transparent: true, opacity: .14, depthWrite: false, depthTest: false, roughness: .28,
  }));
  dipTube.renderOrder = 1;
  bottle.add(dipTube);

  const label = document.createElement('canvas');
  label.width = label.height = 2048;
  const ink = label.getContext('2d');
  ink.fillStyle = '#fff';
  ink.textAlign = 'center';
  function lettering(text, baseline, size, font, tracking) {
    ink.font = size + 'px ' + font;
    ink.letterSpacing = tracking + 'px';
    ink.fillText(text, 1024, baseline);
  }
  lettering('AFTER HOURS', 671, 260, 'Georgia', 30);
  lettering('MIDNIGHT', 955, 160, 'Georgia', 41);
  lettering('EXTRAIT DE PARFUM', 1210, 91, 'sans-serif', 19);
  lettering('PARIS · DUBAI', 1424, 93, 'sans-serif', 21);
  lettering('100 ML   e   3.4 FL. OZ.   80% VOL.', 1770, 69, 'sans-serif', 10);
  const texture = new T.CanvasTexture(label);
  const relief = document.createElement('canvas');
  relief.width = relief.height = 2048;
  const emboss = relief.getContext('2d');
  emboss.fillStyle = '#ccc';
  emboss.fillRect(0, 0, 2048, 2048);
  emboss.filter = 'blur(2px)';
  emboss.drawImage(label, 0, 0);
  const bump = new T.CanvasTexture(relief);
  bump.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const foil = new T.PlaneGeometry(1.08, 1.08, 32, 24);
  const foilVertices = foil.attributes.position;
  for (let i = 0; i < foilVertices.count; i++) {
    const x = foilVertices.getX(i);
    const y = foilVertices.getY(i) - .17;
    const [width, , depth] = crystalProfile(y);
    const z = depth * (1 - (Math.abs(x) / width) ** 3.6) ** (1 / 3.6);
    foilVertices.setXYZ(i, x, y, z + .003);
  }
  foil.computeVertexNormals();
  const face = new T.Mesh(foil, new T.MeshStandardMaterial({
    map: texture, color: 0xd4af6a, metalnessMap: texture, metalness: .78, roughness: .23,
    bumpMap: bump, bumpScale: -.011,
    emissive: 0x805323, emissiveMap: texture, emissiveIntensity: .42,
    transparent: true, alphaTest: .07, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  }));
  face.renderOrder = 3;
  bottle.add(face);

  const key = new T.DirectionalLight(0xffd7a0, 1.1);
  const rim = new T.DirectionalLight(0x9ba9ff, .8);
  key.position.set(-3, 2, 3);
  rim.position.set(3, 2, -2);
  scene.add(key, rim);
  const palette = [
    [0x3a2210, 0x5c310e, 0xffbb78, 0xb9b4dc],
    [0x202a39, 0x352138, 0xc4ccff, 0x8a92df],
    [0x352a1e, 0x614026, 0xffe4c0, 0xc0d4ff],
  ].map(colors => colors.map(hex => new T.Color(hex)));
  const story = mount.closest('[data-fragrance-story]');
  const slider = story?.querySelector('[data-fragrance-phase]');
  const explode = mount.closest('.fragrance-page')?.querySelector('[data-explode]');
  const presets = mount.closest('.fragrance-page')?.querySelector('[data-motion-preset]');
  const chapters = story ? [...story.querySelectorAll('[data-chapter]')] : [];
  const editorial = story?.querySelector('.fragrance-editorial');
  let mist, mistTexture;
  if (story) {
    const mote = document.createElement('canvas');
    mote.width = mote.height = 32;
    const light = mote.getContext('2d');
    const glow = light.createRadialGradient(16, 16, 1, 16, 16, 15);
    glow.addColorStop(0, '#fff');
    glow.addColorStop(1, '#fff0');
    light.fillStyle = glow;
    light.fillRect(0, 0, 32, 32);
    mistTexture = new T.CanvasTexture(mote);
    const positions = [];
    for (let i = 0; i < 90; i++) {
      positions.push(Math.sin(i * 4.713) * 2.5, Math.cos(i * 1.321) * 1.9, Math.cos(i * 2.293) * 2);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    mist = new T.Points(geometry, new T.PointsMaterial({
      color: 0xe7c5a0, map: mistTexture, size: .1, opacity: .21, transparent: true,
      depthWrite: false, blending: T.AdditiveBlending,
    }));
    scene.add(mist);
  }
  function updateLiquid() {
    const phase = slider ? Number(slider.value) / 50 : 0;
    const step = Math.min(1, Math.floor(phase));
    const t = phase - step;
    const from = palette[step], to = palette[step + 1];
    filmMaterial.color.copy(from[0]).lerp(to[0], t);
    filmMaterial.emissive.copy(from[1]).lerp(to[1], t);
    key.color.copy(from[2]).lerp(to[2], t);
    rim.color.copy(from[3]).lerp(to[3], t);
  }
  updateLiquid();

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const events = new AbortController();
  const options = {signal: events.signal};
  let hoverX = 0, hoverY = 0, spin = 0, velocity = 0, dragX = 0;
  let pointerId = null, lastDrag = 0, dragVelocity = 0, dragged = false;
  let frame = 0, previous = 0, visible = false, orbitAngle = 0, lift = 0;
  let hovering = false, manualAssembly = null, manualArrived = false;
  let framing = 0, expansion = 0, aspect = 1, projectionScale = 1, currentProgress = 0;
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
    const elapsed = previous ? T.MathUtils.clamp((now - previous) / (1000 / 60), .05, 6) : 1;
    previous = now;
    const rate = presets?.value === 'snap' ? .10 : presets?.value === 'drift' ? .045 : .06;
    const weight = reduced.matches ? 1 : 1 - (1 - rate) ** elapsed;
    if (!reduced.matches && pointerId === null) {
      spin += velocity * elapsed;
      velocity *= .89 ** elapsed;
      if (Math.abs(velocity) < .0001) velocity = 0;
    }
    if (orbit && !hovering && !reduced.matches) orbitAngle += elapsed * (Math.PI * 2 / (28 * 60));
    lift = T.MathUtils.lerp(lift, orbit && hovering && !reduced.matches ? 1 : 0, weight);
    let macro = 0, reveal = 0, closing = 0, depth = 0;
    if (chapters.length) {
      const position = Math.max(0, -chapters[0].getBoundingClientRect().top);
      const index = chapters.findLastIndex(chapter => chapter.offsetTop <= position);
      const start = chapters[index].offsetTop;
      const next = chapters[index + 1]?.offsetTop;
      const targetProgress = index + (next === undefined ? 0 : (position - start) / (next - start));
      if (manualAssembly !== null) {
        if (Math.abs(targetProgress - 3) < .12) manualArrived = true;
        else if (manualArrived && Math.abs(targetProgress - 3) > .3) {
          manualAssembly = null;
          manualArrived = false;
          explode.setAttribute('aria-pressed', 'false');
        }
      }
      const scrollWeight = reduced.matches ? 1 : 1 - (1 - .08) ** elapsed;
      currentProgress += (targetProgress - currentProgress) * scrollWeight;
      macro = smooth(currentProgress / 2);
      reveal = smooth(currentProgress - 2);
      closing = smooth(currentProgress - 3);
      depth = smooth((window.innerHeight * .78 - editorial.getBoundingClientRect().top) / window.innerHeight);
      if (!reduced.matches) {
        mist.rotation.y = now * .000035;
        mist.position.y = Math.sin(now * .00034) * .12;
        mist.material.opacity = .16 + .1 * depth;
      }
    }
    bottle.rotation.x = T.MathUtils.lerp(bottle.rotation.x, basePitch + hoverY * .08, weight);
    bottle.rotation.y = T.MathUtils.lerp(bottle.rotation.y, baseYaw + spin + orbitAngle + .65 * macro + hoverX * .14 + depth * Math.sin(now * .00036) * .26 * Number(!reduced.matches), weight);
    bottle.position.y = reduced.matches ? 0 : Math.sin(now * .0008) * .03 + lift * .045;

    if (story) {
      const target = manualAssembly === null ? reveal * (1 - closing) : Number(manualAssembly);
      expansion = T.MathUtils.lerp(expansion, target, weight);
      const zoom = T.MathUtils.lerp(T.MathUtils.lerp(1 + 1.1 * macro, 1 - .21 * depth, closing), 1.25, Math.max(expansion, reveal * (1 - closing)));
      const targetY = T.MathUtils.lerp(.42 * macro * (1 - closing), .42, expansion);
      framing = T.MathUtils.lerp(framing, targetY, weight);
      const scale = 1 + .18 * expansion;
      if (Math.abs(camera.zoom - zoom) > .0001 || Math.abs(projectionScale - scale) > .0001) {
        camera.zoom = T.MathUtils.lerp(camera.zoom, zoom, weight);
        projectionScale = scale;
        project();
      }
      camera.position.y = .32 + framing;
      camera.lookAt(0, framing, 0);
      const opacity = 1 - smooth(1 - Math.abs(currentProgress - 1) / .65);
      interaction.style.opacity = opacity * (1 - depth * (aspect < .95 ? .79 : .34));
      interaction.style.pointerEvents = opacity < .3 || depth > .5 ? 'none' : '';
      cap.position.y = .63 * expansion;
      collar.position.y = .19 * expansion;
      atomizer.position.y = .37 * expansion;
      interaction.style.setProperty('--contact-shadow', 1 - .72 * macro);
    } else if (orbit && Math.abs(camera.zoom - (1 + .08 * lift)) > .0001) {
      camera.zoom = 1 + .08 * lift;
      project();
    }
    moveLiquid(elapsed, now, reduced.matches);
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
    manualAssembly = !pressed;
    manualArrived = false;
    explode.setAttribute('aria-pressed', String(manualAssembly));
    chapters[3].scrollIntoView({behavior: reduced.matches ? 'instant' : 'smooth', block: 'start'});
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
  interaction.addEventListener('pointerenter', event => {
    hovering = event.pointerType !== 'touch';
  }, options);
  interaction.addEventListener('pointerleave', () => {
    hovering = false;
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
    bump.dispose();
    mistTexture?.dispose();
    mist?.geometry.dispose();
    mist?.material.dispose();
    bottle.traverse(object => {
      object.geometry?.dispose();
      object.material?.dispose();
    });
    renderer.dispose();
    if (story) delete story.dataset.live;
    if (explode) explode.closest('.fragrance-controls').hidden = true;
    delete mount.dataset.ready;
    renderer.domElement.remove();
  }, {once: true});
  mount.dataset.ready = '';
}
