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

function superellipseLoft(T, profile, levels, {punt = 0, openTop = false} = {}) {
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
  for (let i = openTop ? 0 : 11; i > 0; i--) {
    const radius = i / 12;
    ring(topX * radius, topY, topZ * radius);
  }

  const last = positions.length / 3 - sides;
  for (let start = 0; start < last; start += sides) bridge(start, start + sides);
  const bottom = positions.length / 3;
  positions.push(0, baseY + punt, 0);
  if (!openTop) positions.push(0, topY, 0);
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    indices.push(bottom, i, next);
    if (!openTop) indices.push(bottom + 1, last + next, last + i);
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

function engravingNormalMap(T, relief) {
  const size = relief.width;
  const source = relief.getContext('2d').getImageData(0, 0, size, size).data;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const image = context.createImageData(size, size);
  const out = image.data;
  const stride = size * 4;
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const i = y * stride + x * 4;
      const tl = source[i - stride - 4], tc = source[i - stride], tr = source[i - stride + 4];
      const ml = source[i - 4], mr = source[i + 4];
      const bl = source[i + stride - 4], bc = source[i + stride], br = source[i + stride + 4];
      const dx = (tr + 2 * mr + br - tl - 2 * ml - bl) / 180;
      const dy = (tl + 2 * tc + tr - bl - 2 * bc - br) / 180;
      const length = Math.hypot(dx, dy, 1);
      out[i] = 127.5 - dx / length * 127.5;
      out[i + 1] = 127.5 - dy / length * 127.5;
      out[i + 2] = 127.5 + 127.5 / length;
      out[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return new T.CanvasTexture(canvas);
}

function createCloudLayers(T, scene) {
  const geometry = new T.PlaneGeometry(5.8, 4.2);
  const layers = [];
  for (let i = 0; i < 3; i++) {
    const material = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: {
        drift: {value: i * 1.8}, opacity: {value: [.19, .13, .11][i]},
        blue: {value: new T.Color(0x5366a2)}, amber: {value: new T.Color(0x9b572b)},
        flash: {value: 0}, screenSize: {value: new T.Vector2(1, 1)},
      },
      vertexShader: `
        varying vec2 coords;
        void main() {
          coords = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float drift, opacity, flash;
        uniform vec3 blue, amber;
        uniform vec2 screenSize;
        varying vec2 coords;
        float hash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float noise(vec2 p) {
          vec2 c = floor(p), f = fract(p);
          f = f*f*(3.0-2.0*f);
          return mix(mix(hash(c),hash(c+vec2(1.,0.)),f.x),
                     mix(hash(c+vec2(0.,1.)),hash(c+vec2(1.,1.)),f.x),f.y);
        }
        void main() {
          vec2 p = coords - .5;
          vec2 q = p * vec2(6.,10.) + vec2(drift,drift*.19);
          float n = noise(q)*.58 + noise(q*2.03)*.28 + noise(q*4.21)*.14;
          float cloud = smoothstep(.38,.79,n);
          float vignette = 1.0-smoothstep(.12,.58,length(p*vec2(1.,1.19)));
          float glow = exp(-dot(p-vec2(.16,.09),p-vec2(.16,.09))*13.0);
          vec3 tint = mix(amber,blue,smoothstep(-.28,.37,p.x));
          vec3 light = tint + vec3(.23,.38,.68)*flash*glow;
          vec2 screen = abs(2.0 * gl_FragCoord.xy / screenSize - 1.0);
          float screenFade = 1.0 - smoothstep(.72, 1.0, max(screen.x, screen.y));
          gl_FragColor = vec4(light, screenFade*vignette*(cloud*opacity+flash*glow*.12));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    const layer = new T.Mesh(geometry, material);
    layer.position.set((i - 1) * .27, (1 - i) * .16, -2.0 - i * .65);
    layer.renderOrder = -5 + i;
    layers.push(layer);
    scene.add(layer);
  }
  return {layers, geometry};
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
    color: 0x182535, transmission: 0, ior: 1.54, reflectivity: 1,
    roughness: .02, metalness: .1, clearcoat: 1, clearcoatRoughness: .015,
    envMapIntensity: 3.4, transparent: true, opacity: .26, depthWrite: false,
  }));
  glass.renderOrder = 2;
  glass.material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float rimFresnel = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.5);
      outgoingLight += vec3(0.53, 0.68, 0.92) * rimFresnel * 0.33;
      diffuseColor.a = min(0.74, diffuseColor.a + rimFresnel * 0.44);
      #include <opaque_fragment>
    `);
  };
  bottle.add(glass);

  const floor = -.99 + bodyHeight * .22;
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
    color: 0xf3fbff, ior: 1.333, roughness: .03, metalness: 0,
    transparent: true, opacity: .075, depthWrite: false,
    clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 3.0, side: T.DoubleSide,
  });
  const causticTime = {value: 0};
  const causticEnergy = {value: 0};
  filmMaterial.onBeforeCompile = shader => {
    shader.uniforms.causticTime = causticTime;
    shader.uniforms.causticEnergy = causticEnergy;
    shader.fragmentShader = "uniform float causticTime, causticEnergy;\n" + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      // Keep the main face clear; the liquid reads through the grazing
      // reflections instead of a filled colour or a second transmission pass.
      float grazing = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.2);
      vec3 reflected = totalSpecular + clearcoatSpecularDirect + clearcoatSpecularIndirect;
      outgoingLight = totalDiffuse * 0.06 + reflected * mix(0.13, 0.59, grazing);
      diffuseColor.a = min(.32, diffuseColor.a + .23 * grazing);
      float bands = sin(vViewPosition.y * 24.0 + sin(vViewPosition.x * 27.0 - causticTime) * 1.7 + causticTime);
      float caustic = pow(max(0.0, bands), 6.0) * causticEnergy * grazing;
      outgoingLight += vec3(.31,.39,.46) * caustic;
      #include <opaque_fragment>
    `);
  };
  const fillHeight = .693;
  const lipHeight = fillHeight + .015;
  const [cavityWidth, , cavityDepth] = crystalProfile(lipHeight);
  const meniscus = meniscusGeometry(T, cavityWidth * .91, cavityDepth * .91, fillHeight);
  const walls = superellipseLoft(T, t => {
    const [x, y, z] = crystalProfile(T.MathUtils.lerp(floor + .003, lipHeight, t));
    return [x * .91, y, z * .91];
  }, 64, {openTop: true});
  for (const geometry of [walls, meniscus.surface]) {
    const liquidSurface = new T.Mesh(geometry, filmMaterial);
    liquidSurface.renderOrder = 1;
    bottle.add(liquidSurface);
  }
  const rimLine = new T.LineLoop(meniscus.rim, new T.LineBasicMaterial({
    color: 0xe7dbc0, transparent: true, opacity: .47, depthWrite: false, toneMapped: false,
  }));
  rimLine.renderOrder = 3;
  bottle.add(rimLine);

  const surface = meniscus.surface.attributes.position;
  const edge = meniscus.rim.attributes.position;
  const sidewall = walls.attributes.position;
  sidewall.setUsage(T.DynamicDrawUsage);
  const liquidRest = surface.array.slice();
  const wallRest = sidewall.array.slice();
  const wallVertices = [];
  for (let i = 0; i < sidewall.count; i++) {
    const weight = T.MathUtils.smoothstep(sidewall.getY(i), lipHeight - .26, lipHeight);
    if (weight > 0) wallVertices.push([i, weight, Math.hypot(sidewall.getX(i), sidewall.getZ(i))]);
  }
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
    causticTime.value = motionReduced ? 0 : now * .0016;
    const energy = Math.abs(sloshX) + Math.abs(sloshZ) + Math.abs(velocityX) + Math.abs(velocityZ);
    causticEnergy.value = motionReduced ? 0 : .14 + Math.min(.75, energy * 5.5);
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
    for (const [i, weight, radius] of wallVertices) {
      const offset = i * 3;
      const ripple = Math.sin(radius * 10 - now * .005) * rippleAmp;
      const displacement = sloshX * wallRest[offset] + sloshZ * wallRest[offset + 2] + ripple;
      sidewall.setY(i, wallRest[offset + 1] + (moving ? weight * displacement : 0));
    }
    sidewall.needsUpdate = true;
    walls.computeVertexNormals();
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
  lettering('100 ML · 3.4 FL. OZ.', 1770, 77, 'sans-serif', 15);
  const texture = new T.CanvasTexture(label);
  const relief = document.createElement('canvas');
  relief.width = relief.height = 2048;
  const emboss = relief.getContext('2d');
  emboss.fillStyle = '#ccc';
  emboss.fillRect(0, 0, 2048, 2048);
  emboss.filter = 'blur(2px)';
  emboss.drawImage(label, 0, 0);
  const bump = new T.CanvasTexture(relief);
  const normal = engravingNormalMap(T, relief);
  bump.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const foil = new T.PlaneGeometry(1.08, 1.08, 192, 192);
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
    map: texture, color: 0xd8b268, metalnessMap: texture, metalness: .96, roughness: .16,
    displacementMap: bump, displacementScale: .018, displacementBias: -.015,
    bumpMap: bump, bumpScale: .045, normalMap: normal, normalScale: new T.Vector2(2.2, 2.2),
    emissive: 0x805323, emissiveMap: texture, emissiveIntensity: .42,
    transparent: true, alphaTest: .07, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  }));
  face.material.onBeforeCompile = shader => {
    // Three's standard material selects normals or bump by default. Layer
    // the fine depth gradient onto the Sobel-perturbed normal.
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      #if defined(USE_NORMALMAP_TANGENTSPACE) && defined(USE_BUMPMAP)
        normal = perturbNormalArb(-vViewPosition, normal, dHdxy_fwd(), faceDirection);
      #endif
    `);
  };
  face.renderOrder = 4;
  bottle.add(face);

  const key = new T.DirectionalLight(0xffd7a0, 1.1);
  const rim = new T.DirectionalLight(0x9ba9ff, .8);
  key.position.set(-3, 2, 3);
  rim.position.set(3, 2, -2);
  scene.add(key, rim);
  const palette = [
    [0xffbb78, 0xb9b4dc],
    [0xc4ccff, 0x8a92df],
    [0xffe4c0, 0xc0d4ff],
  ].map(colors => colors.map(hex => new T.Color(hex)));
  const story = mount.closest('[data-fragrance-story]');
  const slider = story?.querySelector('[data-fragrance-phase]');
  const pointerTarget = story ? window : interaction;
  const explode = mount.closest('.fragrance-page')?.querySelector('[data-explode]');
  const presets = mount.closest('.fragrance-page')?.querySelector('[data-motion-preset]');
  const chapters = story ? [...story.querySelectorAll('[data-chapter]')] : [];
  const editorial = story?.querySelector('.fragrance-editorial');
  const stormToggle = mount.closest('.fragrance-page')?.querySelector('[data-storm]');
  const clouds = story ? createCloudLayers(T, scene) : null;
  const lightning = clouds ? new T.DirectionalLight(0x9dbaff, 0) : null;
  if (lightning) {
    lightning.position.set(3, 2, 1);
    scene.add(lightning);
  }
  let stormEnabled = false, nextStrike = Infinity;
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
    key.color.copy(from[0]).lerp(to[0], t);
    rim.color.copy(from[1]).lerp(to[1], t);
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
  let mobile = false;
  const basePitch = .08;
  const baseYaw = -.32;
  const smooth = value => {
    const t = T.MathUtils.clamp(value, 0, 1);
    return t * t * (3 - 2 * t);
  };
  bottle.rotation.set(basePitch, baseYaw, -.08);
  const render = () => renderer.render(scene, camera);
  function project() {
    const halfHeight = 1.72 * projectionScale * (story && mobile ? 1 / .52 : Math.max(1, .66 / aspect));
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
    mobile = width <= 720;
    bottle.position.x = story && !mobile ? 1.65 : 0;
    project();
    renderer.setSize(width, height, false);
    clouds?.layers.forEach(layer => renderer.getDrawingBufferSize(layer.material.uniforms.screenSize.value));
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
      const visual = 1 - smooth(1 - Math.abs(currentProgress - 1) / .65);
      bottle.scale.setScalar(Math.max(.01, visual * (1 - depth * (mobile ? .62 : .25))));
      bottle.visible = visual > .03;
      const aimX = mobile ? 0 : 1.65 - .38 * camera.right / camera.zoom;
      const aimY = framing - (mobile ? .48 * camera.top / camera.zoom : 0);
      camera.position.x = aimX;
      camera.position.y = .32 + aimY;
      camera.lookAt(aimX, aimY, 0);
      cap.position.y = .63 * expansion;
      collar.position.y = .19 * expansion;
      atomizer.position.y = .37 * expansion;
      interaction.style.setProperty('--contact-shadow', 1 - .72 * macro);
    } else if (orbit && Math.abs(camera.zoom - (1 + .08 * lift)) > .0001) {
      camera.zoom = 1 + .08 * lift;
      project();
    }
    if (clouds) {
      let flash = 0;
      if (stormEnabled) {
        if (reduced.matches) {
          flash = .22;
        } else if (now >= nextStrike) {
          const age = (now - nextStrike) / 1000;
          const pulse = (center, spread) => Math.exp(-((age - center) ** 2) / spread);
          flash = .48 * pulse(.20, .014) + .24 * pulse(.65, .022);
          if (age > 1.3) nextStrike = now + 10500 + Math.random() * 9500;
        }
      }
      lightning.intensity = flash * 2.7;
      clouds.layers.forEach((layer, index) => {
        layer.material.uniforms.flash.value = flash;
        const width = 2 * camera.right / camera.zoom;
        const height = 2 * camera.top / camera.zoom;
        layer.scale.set(width * 1.55 / 5.8, height * 1.55 / 4.2, 1);
        layer.position.x = camera.position.x + (index - 1) * width * .055;
        layer.position.y = camera.position.y + (1 - index) * height * .035;
        if (!reduced.matches) layer.material.uniforms.drift.value = index * 1.8 + now * .000053 * (1 + index * .17);
      });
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
  stormToggle?.addEventListener('click', () => {
    stormEnabled = !stormEnabled;
    stormToggle.setAttribute('aria-pressed', String(stormEnabled));
    nextStrike = stormEnabled ? performance.now() : Infinity;
  }, options);
  explode?.addEventListener('click', () => {
    const pressed = explode.getAttribute('aria-pressed') === 'true';
    manualAssembly = !pressed;
    manualArrived = false;
    explode.setAttribute('aria-pressed', String(manualAssembly));
    chapters[3].scrollIntoView({behavior: reduced.matches ? 'instant' : 'smooth', block: 'start'});
  }, options);

  pointerTarget.addEventListener('pointermove', event => {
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
      const rect = story ? {left:0,top:0,width:window.innerWidth,height:window.innerHeight} : interaction.getBoundingClientRect();
      hoverX = T.MathUtils.clamp(2 * (event.clientX - rect.left) / rect.width - 1, -1, 1);
      hoverY = T.MathUtils.clamp(2 * (event.clientY - rect.top) / rect.height - 1, -1, 1);
    }
  }, options);
  interaction.addEventListener('pointerenter', event => {
    hovering = event.pointerType !== 'touch';
  }, options);
  (story ? document.documentElement : interaction).addEventListener('pointerleave', () => {
    hovering = false;
    hoverX = hoverY = 0;
  }, options);
  if (story) {
    window.addEventListener('pointerdown', event => {
      if (event.button !== 0 || pointerId !== null || event.target.closest?.('a,button,input,select,label,summary')) return;
      pointerId = event.pointerId;
      dragX = event.clientX;
      lastDrag = event.timeStamp;
      dragVelocity = velocity = 0;
      dragged = false;
      story.classList.add('is-dragging');
    }, options);
    function endDrag(event) {
      if (event.pointerId !== pointerId) return;
      velocity = dragged && event.type === 'pointerup' && event.timeStamp - lastDrag < 90
        ? dragVelocity : 0;
      pointerId = null;
      story.classList.remove('is-dragging');
      hoverX = hoverY = 0;
    }
    window.addEventListener('pointerup', endDrag, options);
    window.addEventListener('pointercancel', endDrag, options);
    window.addEventListener('blur', () => {
      if (pointerId !== null) endDrag({pointerId, type: 'pointercancel'});
    }, options);
  }
  renderer.domElement.addEventListener('webglcontextlost', () => {
    observer.disconnect();
    visibility.disconnect();
    cancelAnimationFrame(frame);
    events.abort();
    environment.dispose();
    texture.dispose();
    bump.dispose();
    normal.dispose();
    clouds?.geometry.dispose();
    clouds?.layers.forEach(layer => layer.material.dispose());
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
