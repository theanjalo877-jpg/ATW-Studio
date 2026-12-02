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

const bodyBase = -1.62;
const bodyHeight = 2.55;

function crystalProfile(y) {
  const foot = Math.sqrt(1 - Math.min(1, Math.max(0, (bodyBase + .14 - y) / .14)) ** 2);
  const shoulder = Math.min(1, Math.max(0, (y - .81) / .12));
  const roll = shoulder ** 3 * (10 + shoulder * (-15 + 6 * shoulder));
  return [.50 - .075 * (1 - foot) - .258 * roll, y, .36 - .063 * (1 - foot) - .118 * roll];
}

function volcanicStone(T, seed) {
  const geometry = new T.IcosahedronGeometry(1, 19);
  const points = geometry.attributes.position;
  const colors = [];
  const dark = new T.Color(0x07090d);
  const ash = new T.Color(0x7a899a);
  const color = new T.Color();
  function hash(x, y, z) {
    const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed) * 43758.5453;
    return n - Math.floor(n);
  }
  function noise(x, y, z) {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
    const ease = t => t * t * (3 - 2 * t);
    const mix = T.MathUtils.lerp;
    const a = ease(x - i), b = ease(y - j), c = ease(z - k);
    const plane = q => mix(mix(hash(i,j,q),hash(i+1,j,q),a),mix(hash(i,j+1,q),hash(i+1,j+1,q),a),b);
    return mix(plane(k), plane(k+1), c);
  }
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), y = points.getY(i), z = points.getZ(i);
    const shape = noise(x * 2.3, y * 2.5, z * 2.3);
    const fractures = noise(x * 7, y * 9, z * 7);
    const grains = noise(x * 22, y * 21, z * 22);
    const taper = .95 - .23 * Math.max(y, 0);
    const radius = .72 + shape * .56 + fractures * .21 + grains * .07;
    points.setXYZ(i, x * radius * taper + y * .25, y * radius, z * radius);
    color.copy(dark).lerp(ash, Math.pow(fractures * .48 + grains * .52, 2.1));
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const material = new T.MeshStandardMaterial({
    vertexColors: true, color: 0xb7c4d7, roughness: .85, metalness: .11, envMapIntensity: .65,
  });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 stonePoint;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      stonePoint = position;
    `);
    shader.fragmentShader = 'varying vec3 stonePoint;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 p = stonePoint;
      float grain = sin(91.0*p.x + 13.0*sin(35.0*p.z)) * sin(82.0*p.y + 11.0*sin(37.0*p.x));
      float vein = pow(max(0.0, sin(24.0*p.y + 6.0*sin(12.0*p.x + 9.0*p.z))), 12.0);
      float ridge = smoothstep(.12, .83, p.y + .22*p.x);
      diffuseColor.rgb *= .69 + .51*grain*grain + ridge*vein*.8;
      diffuseColor.rgb += vec3(.024,.031,.045)*ridge*vein;
    `);
  };
  return new T.Mesh(geometry, material);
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
    {angle: -.93, spread: .16, reach: .64, rgb: [3.15, 3.28, 3.48]},
    {angle: 1.02, spread: .21, reach: .72, rgb: [1.65, 1.9, 2.5]},
    {angle: -2.45, spread: .39, reach: .48, rgb: [.40, .55, .79]},
    {angle: 2.42, spread: .44, reach: .54, rgb: [.43, .63, 1.18]},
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

function createLuxuryStorm(T, rimLight) {
  const scene = new T.Scene();
  const uniforms = {
    uTime: {value: 0},
    uFlash: {value: 0},
    uStrikePos: {value: new T.Vector2(.65, .72)},
    uIsMobile: {value: 0},
  };
  const geometry = new T.PlaneGeometry(2, 2);
  const material = new T.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, .999, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime, uFlash, uIsMobile;
      uniform vec2 uStrikePos;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                   mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = .5;
        for (int i = 0; i < 4; i++) {
          if (i >= 2 && uIsMobile > .5) break;
          v += a * noise(p);
          p = p * 2.03 + vec2(1.7, 9.2);
          a *= .5;
        }
        return v;
      }
      void main() {
        vec2 uv = vUv * vec2(2.2, 1.4);
        float drift = fbm(uv + vec2(uTime * .025, -uTime * .01));
        float detail = fbm(uv * 2.4 - vec2(uTime * .04, 0.0));
        float cloud = smoothstep(.38, .85, drift * .7 + detail * .3);
        float edge = smoothstep(0.0, .25, vUv.x) * (1.0 - smoothstep(.75, 1.0, vUv.x))
                   * smoothstep(0.0, .22, vUv.y) * (1.0 - smoothstep(.78, 1.0, vUv.y));
        float glow = exp(-distance(vUv, uStrikePos) * 3.4) * uFlash * (.45 + cloud * 1.15);
        vec3 color = vec3(.11, .12, .14) + vec3(.62, .76, .96) * glow;
        gl_FragColor = vec4(color, clamp((cloud * .12 + glow * .54) * edge, 0.0, .70));
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  let nextStrike = 2.5;
  let age = -1;

  function triggerStrike() {
    age = 0;
    nextStrike = 8 + Math.random() * 8;
    uniforms.uStrikePos.value.set(.45 + Math.random() * .4, .55 + Math.random() * .3);
  }

  function update(dt, elapsed, enabled, reduced) {
    uniforms.uTime.value = reduced ? 0 : elapsed;
    let flash = 0;
    if (enabled && !reduced) {
      nextStrike -= dt;
      if (nextStrike <= 0) triggerStrike();
      if (age >= 0) {
        age += dt;
        const leader = Math.max(0, 1 - Math.abs(age - .052) / .052);
        const returnStroke = Math.max(0, 1 - Math.abs(age - .172) / .052);
        const afterglow = age > .172 ? .16 * Math.exp(-(age - .172) * 13) : 0;
        flash = leader * .68 + returnStroke * .49 + afterglow;
        if (age >= .64) age = -1;
      }
    } else {
      age = -1;
    }
    uniforms.uFlash.value = flash;
    rimLight.intensity = .8 + flash * 3.6;
  }
  return {scene, geometry, material, update, triggerStrike};
}

// Serif outlines from Liberation Serif (SIL Open Font License).
const letterOutlines = {"A":[1479,[["M",461,53],["L",461,0],["L",20,0],["L",20,53],["L",172,80],["L",629,1352],["L",819,1352],["L",1294,80],["L",1464,53],["L",1464,0],["L",897,0],["L",897,53],["L",1077,80],["L",944,467],["L",416,467],["L",281,80],["M",676,1208],["L",446,557],["L",913,557]]],"F":[1139,[["M",424,602],["L",424,80],["L",647,53],["L",647,0],["L",72,0],["L",72,53],["L",231,80],["L",231,1262],["L",59,1288],["L",59,1341],["L",1065,1341],["L",1065,1020],["L",999,1020],["L",967,1237],["Q",855,1251,643,1251],["L",424,1251],["L",424,692],["L",819,692],["L",850,852],["L",911,852],["L",911,440],["L",850,440],["L",819,602]]],"T":[1251,[["M",315,0],["L",315,53],["L",528,80],["L",528,1255],["L",477,1255],["Q",224,1255,131,1235],["L",104,1026],["L",37,1026],["L",37,1341],["L",1217,1341],["L",1217,1026],["L",1149,1026],["L",1122,1235],["Q",1092,1242,991,1248],["Q",890,1253,770,1253],["L",721,1253],["L",721,80],["L",934,53],["L",934,0]]],"E":[1251,[["M",59,53],["L",231,80],["L",231,1262],["L",59,1288],["L",59,1341],["L",1065,1341],["L",1065,1020],["L",999,1020],["L",967,1237],["Q",855,1251,643,1251],["L",424,1251],["L",424,727],["L",786,727],["L",817,887],["L",881,887],["L",881,475],["L",817,475],["L",786,637],["L",424,637],["L",424,90],["L",688,90],["Q",946,90,1026,106],["L",1083,354],["L",1149,354],["L",1130,0],["L",59,0]]],"R":[1366,[["M",424,588],["L",424,80],["L",627,53],["L",627,0],["L",72,0],["L",72,53],["L",231,80],["L",231,1262],["L",59,1288],["L",59,1341],["L",638,1341],["Q",890,1341,1010,1256],["Q",1130,1171,1130,983],["Q",1130,849,1057,752],["Q",984,654,855,616],["L",1218,80],["L",1363,53],["L",1363,0],["L",1042,0],["L",665,588],["M",931,969],["Q",931,1122,856,1186],["Q",782,1251,595,1251],["L",424,1251],["L",424,678],["L",601,678],["Q",780,678,856,744],["Q",931,811,931,969]]]," ":[512,[]],"H":[1479,[["M",59,0],["L",59,53],["L",231,80],["L",231,1262],["L",59,1288],["L",59,1341],["L",596,1341],["L",596,1288],["L",424,1262],["L",424,735],["L",1055,735],["L",1055,1262],["L",883,1288],["L",883,1341],["L",1419,1341],["L",1419,1288],["L",1247,1262],["L",1247,80],["L",1419,53],["L",1419,0],["L",883,0],["L",883,53],["L",1055,80],["L",1055,645],["L",424,645],["L",424,80],["L",596,53],["L",596,0]]],"O":[1479,[["M",293,672],["Q",293,349,401,204],["Q",509,59,739,59],["Q",968,59,1077,204],["Q",1186,349,1186,672],["Q",1186,993,1078,1134],["Q",969,1276,739,1276],["Q",508,1276,400,1134],["Q",293,993,293,672],["M",84,672],["Q",84,1356,739,1356],["Q",1063,1356,1229,1182],["Q",1395,1009,1395,672],["Q",1395,330,1227,155],["Q",1059,-20,739,-20],["Q",420,-20,252,154],["Q",84,329,84,672]]],"U":[1479,[["M",1159,1262],["L",979,1288],["L",979,1341],["L",1436,1341],["L",1436,1288],["L",1264,1262],["L",1264,461],["Q",1264,220,1132,100],["Q",999,-20,747,-20],["Q",480,-20,348,100],["Q",215,221,215,442],["L",215,1262],["L",43,1288],["L",43,1341],["L",579,1341],["L",579,1288],["L",407,1262],["L",407,457],["Q",407,92,762,92],["Q",954,92,1056,183],["Q",1159,274,1159,453]]],"S":[1139,[["M",139,361],["L",204,361],["L",239,180],["Q",276,133,366,97],["Q",457,61,545,61],["Q",685,61,764,132],["Q",842,204,842,330],["Q",842,402,812,449],["Q",781,496,732,528],["Q",682,561,619,584],["Q",556,606,490,629],["Q",423,652,360,680],["Q",297,708,248,751],["Q",198,794,168,858],["Q",137,921,137,1014],["Q",137,1174,257,1265],["Q",377,1356,590,1356],["Q",752,1356,942,1313],["L",942,1034],["L",877,1034],["L",842,1198],["Q",740,1272,590,1272],["Q",456,1272,380,1218],["Q",305,1163,305,1067],["Q",305,1002,336,959],["Q",366,916,416,886],["Q",465,855,528,833],["Q",592,811,658,788],["Q",725,764,788,734],["Q",852,705,902,660],["Q",951,614,982,548],["Q",1012,483,1012,387],["Q",1012,193,893,86],["Q",774,-20,550,-20],["Q",442,-20,333,-1],["Q",224,18,139,51]]]};

function machinedWordmark(T) {
  const words = 'AFTER HOURS';
  const tracking = 105;
  const advance = [...words].reduce((sum, letter) => sum + letterOutlines[letter][0] + tracking, -tracking);
  const scale = .78 / advance;
  let pen = -advance / 2;
  const group = new T.Group();
  const silver = new T.MeshStandardMaterial({color: 0xdce4ee, metalness: .98, roughness: .12,
    emissive: 0x343e4b, emissiveIntensity: .57});
  for (const letter of words) {
    const [width, outline] = letterOutlines[letter];
    if (outline.length) {
      const path = new T.ShapePath();
      for (const [op, ...pts] of outline) {
        const values = pts.map((n, j) => n * scale + (j % 2 ? .31 : pen * scale));
        if (op === 'M') path.moveTo(...values);
        else if (op === 'L') path.lineTo(...values);
        else if (op === 'Q') path.quadraticCurveTo(...values);
        else path.bezierCurveTo(...values);
      }
      const geometry = new T.ExtrudeGeometry(path.toShapes(), {
        depth: .025, bevelEnabled: true, bevelThickness: .002, bevelSize: .0012,
        bevelSegments: 2, curveSegments: 5,
      });
      const points = geometry.attributes.position;
      for (let i = 0; i < points.count; i++) {
        const x = points.getX(i), y = points.getY(i);
        const [w, , d] = crystalProfile(y);
        const glassFace = d * (1 - (Math.abs(x) / w) ** 3.6) ** (1 / 3.6);
        points.setZ(i, points.getZ(i) + glassFace - .001);
      }
      geometry.computeVertexNormals();
      group.add(new T.Mesh(geometry, silver));
    }
    pen += width + tracking;
  }
  return group;
}

function mountFragrancePreview(mount, interaction = mount.parentElement, {orbit = false} = {}) {
  const T = window.THREE;
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, matchMedia('(max-width: 768px), (pointer: coarse)').matches ? 1.5 : 1.75));
  renderer.setClearColor(0, 0);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.45;
  renderer.domElement.className = 'collection-canvas';
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1.72, 1.72, 1.72, -1.72, .1, 30);
  camera.position.set(0, .32, 6.4);
  camera.lookAt(0, 0, 0);

  const bottle = new T.Group();
  scene.add(bottle);
  const environment = studioEnvironment(T, renderer);
  scene.environment = environment.texture;
  const glassGeometry = superellipseLoft(T, t => crystalProfile(bodyBase + bodyHeight * t), 96, {punt: .145});
  const glass = new T.Mesh(glassGeometry, new T.MeshPhysicalMaterial({
    color: 0x040507, transmission: 0, ior: 1.54, reflectivity: 1,
    roughness: .02, metalness: .20, clearcoat: 1, clearcoatRoughness: .02,
    envMapIntensity: 3.8, transparent: true, opacity: 1, depthWrite: false,
  }));
  glass.renderOrder = 2;
  glass.material.onBeforeCompile = shader => {
    shader.uniforms.pitchBlack = {value: new T.Color(0x040507)};
    shader.uniforms.sapphire = {value: new T.Color(0x163d66)};
    shader.vertexShader = 'varying float glassHeight;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      glassHeight = (position.y + ${-bodyBase}) / ${bodyHeight};
    `);
    shader.fragmentShader = 'varying float glassHeight; uniform vec3 pitchBlack, sapphire;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float blue = 1.0 - smoothstep(.08, .46, glassHeight);
      diffuseColor.rgb = mix(pitchBlack, sapphire, blue);
    `).replace('#include <opaque_fragment>', `
      float edge = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.1);
      float blueGlow = exp(-pow((glassHeight - .14) * 5.4, 2.0));
      vec3 specular = totalSpecular + clearcoatSpecularDirect + clearcoatSpecularIndirect;
      outgoingLight = outgoingLight - specular + specular * mix(.052, .46, edge);
      outgoingLight += vec3(.011, .053, .145) * blueGlow * (.24 + edge * 1.35);
      diffuseColor.a = clamp(.99 - blue * .61 + edge * .28, .30, 1.0);
      #include <opaque_fragment>
    `);
  };
  bottle.add(glass);

  const floor = bodyBase + bodyHeight * .22;
  const punt = new T.Mesh(superellipseLoft(T, t => {
    const y = floor - .27 + .30 * t;
    const [x, , z] = crystalProfile(y);
    const roll = .71 + .18 * Math.sin(t * Math.PI / 2);
    return [x * roll, y, z * roll];
  }, 32, {punt: .16, openTop: true}), new T.MeshPhysicalMaterial({
    color: 0x081b33, ior: 1.54, roughness: .055, metalness: .36,
    clearcoat: 1, envMapIntensity: .93, side: T.DoubleSide,
    emissive: 0x0d4474, emissiveIntensity: .30,
    transparent: true, depthWrite: false,
  }));
  punt.material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying float footHeight;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      footHeight = position.y;
    `);
    shader.fragmentShader = 'varying float footHeight;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      diffuseColor.a = .76 * (1.0 - smoothstep(${floor - .12}, ${floor + .028}, footHeight));
      #include <opaque_fragment>
    `);
  };
  punt.renderOrder = 1;
  bottle.add(punt);
  const uplight = new T.PointLight(0x3b82c4, 3.6, 3.3, 2);
  uplight.position.set(-.14, -1.95, .48);
  bottle.add(uplight);

  const filmMaterial = new T.MeshPhysicalMaterial({
    color: 0xf3fbff, ior: 1.333, roughness: .03, metalness: 0,
    transparent: true, opacity: .045, depthWrite: false,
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
  const fillHeight = .77;
  const lipHeight = fillHeight + .015;
  const [cavityWidth, , cavityDepth] = crystalProfile(lipHeight);
  const meniscus = meniscusGeometry(T, cavityWidth * .91, cavityDepth * .91, fillHeight);
  const walls = superellipseLoft(T, t => {
    const [x, y, z] = crystalProfile(T.MathUtils.lerp(floor + .003, lipHeight, t));
    return [x * .91, y, z * .91];
  }, 80, {openTop: true});
  for (const geometry of [walls, meniscus.surface]) {
    const liquidSurface = new T.Mesh(geometry, filmMaterial);
    liquidSurface.renderOrder = 1;
    bottle.add(liquidSurface);
  }
  const rimLine = new T.LineLoop(meniscus.rim, new T.LineBasicMaterial({
    color: 0xa5caff, transparent: true, opacity: .24, depthWrite: false, toneMapped: false,
  }));
  rimLine.renderOrder = 1;
  bottle.add(rimLine);

  const surface = meniscus.surface.attributes.position;
  const edge = meniscus.rim.attributes.position;
  const sidewall = walls.attributes.position;
  sidewall.setUsage(T.DynamicDrawUsage);
  const liquidRest = surface.array.slice();
  const wallRest = sidewall.array.slice();
  const wallNormal = walls.attributes.normal;
  const wallRestNormal = wallNormal.array.slice();
  const waterNormal = meniscus.surface.attributes.normal;
  const waterRestNormal = waterNormal.array.slice();
  const deformedNormal = new T.Vector3();
  function tiltNormal(attribute, baseline, i, dx, dz) {
    const j = i * 3;
    const ny = baseline[j + 1];
    deformedNormal.set(baseline[j] - dx * ny, ny, baseline[j + 2] - dz * ny).normalize();
    attribute.setXYZ(i, deformedNormal.x, deformedNormal.y, deformedNormal.z);
  }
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
      const slope = radii[i] ? Math.cos(radii[i] * 10 - now * .005) * rippleAmp * 10 / radii[i] : 0;
      tiltNormal(waterNormal, waterRestNormal, i, moving ? sloshX + slope * x : 0, moving ? sloshZ + slope * z : 0);
      if (i >= rimStart) edge.setY(i - rimStart, height);
    }
    for (const [i, weight, radius] of wallVertices) {
      const offset = i * 3;
      const ripple = Math.sin(radius * 10 - now * .005) * rippleAmp;
      const displacement = sloshX * wallRest[offset] + sloshZ * wallRest[offset + 2] + ripple;
      sidewall.setY(i, wallRest[offset + 1] + (moving ? weight * displacement : 0));
      tiltNormal(wallNormal, wallRestNormal, i, moving ? sloshX * weight : 0, moving ? sloshZ * weight : 0);
    }
    sidewall.needsUpdate = true;
    wallNormal.needsUpdate = true;
    surface.needsUpdate = true;
    edge.needsUpdate = true;
    waterNormal.needsUpdate = true;
    surfaceMoving = moving;
  }

  const chrome = new T.MeshPhysicalMaterial({
    color: 0xdce4ee, metalness: 1, roughness: .06, clearcoat: 1, clearcoatRoughness: .04,
    envMapIntensity: 1.25,
  });
  const capProfile = [
    [0, .96], [.211, .96], [.232, .974], [.239, .998], [.239, 1.476],
    [.244, 1.501], [.270, 1.520], [.281, 1.552], [.281, 1.612],
    [.274, 1.641], [.251, 1.668], [.211, 1.680], [0, 1.680],
  ];
  const cap = new T.Mesh(new T.LatheGeometry(capProfile.map(([r, y]) => new T.Vector2(r, y)), 128), chrome);
  bottle.add(cap);
  const collarProfile = [[0,.88],[.224,.88],[.242,.896],[.245,.925],[.232,.957],[0,.957]];
  const collar = new T.Mesh(
    new T.LatheGeometry(collarProfile.map(([r, y]) => new T.Vector2(r, y)), 128), chrome,
  );
  bottle.add(collar);
  const atomizer = new T.Mesh(superellipseLoft(T, t => {
    const edge = .012 * (Math.abs(t * 2 - 1) ** 8);
    return [.111 - edge, .908 + .18 * t, .096 - edge];
  }, 24), chrome);
  const nozzle = new T.Mesh(new T.CylinderGeometry(.025, .025, .006, 24),
    new T.MeshStandardMaterial({color: 0x151416, metalness: .46, roughness: .28}));
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.set(0, 1.034, .097);
  atomizer.add(nozzle);
  bottle.add(atomizer);
  const dipTube = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([
    new T.Vector3(0, .93, -.02), new T.Vector3(.012, .23, -.035),
    new T.Vector3(.05, -.64, -.075), new T.Vector3(.24, -1.035, -.13),
  ]), 32, .012, 12), new T.MeshStandardMaterial({
    color: 0xdce6f1, transparent: true, opacity: .14, depthWrite: false, depthTest: false, roughness: .28,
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
  const wordmark = machinedWordmark(T);
  bottle.add(wordmark);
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
  const foil = new T.PlaneGeometry(.83, 1.08, 96, 96);
  const foilVertices = foil.attributes.position;
  for (let i = 0; i < foilVertices.count; i++) {
    const x = foilVertices.getX(i);
    const y = foilVertices.getY(i) + .095;
    const [width, , depth] = crystalProfile(y);
    const z = depth * (1 - (Math.abs(x) / width) ** 3.6) ** (1 / 3.6);
    foilVertices.setXYZ(i, x, y, z + .003);
  }
  foil.computeVertexNormals();
  const face = new T.Mesh(foil, new T.MeshStandardMaterial({
    map: texture, color: 0xdce6f1, metalnessMap: texture, metalness: .96, roughness: .16,
    displacementMap: bump, displacementScale: .018, displacementBias: -.015,
    bumpMap: bump, bumpScale: .045, normalMap: normal, normalScale: new T.Vector2(2.2, 2.2),
    emissive: 0x3b4a5c, emissiveMap: texture, emissiveIntensity: .42,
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

  const key = new T.DirectionalLight(0xe2ebff, 1.1);
  const rim = new T.DirectionalLight(0x9ba9ff, .8);
  key.position.set(-3, 2, 3);
  rim.position.set(3, 2, -2);
  scene.add(key, rim);
  const palette = [
    [0xe2ebff, 0xadbcd3],
    [0xc4d1ee, 0x8199c5],
    [0xf2f6ff, 0xc0d4ff],
  ].map(colors => colors.map(hex => new T.Color(hex)));
  const story = mount.closest('[data-fragrance-story]');
  const slider = story?.querySelector('[data-fragrance-phase]');
  const pointerTarget = story ? window : interaction;
  const explode = mount.closest('.fragrance-page')?.querySelector('[data-explode]');
  const presets = mount.closest('.fragrance-page')?.querySelector('[data-motion-preset]');
  const chapters = story ? [...story.querySelectorAll('[data-chapter]')] : [];
  const editorial = story?.querySelector('.fragrance-editorial');
  const stormToggle = mount.closest('.fragrance-page')?.querySelector('[data-storm]');
  const storm = story ? createLuxuryStorm(T, rim) : null;
  let stormEnabled = Boolean(storm);
  const rocks = story ? [volcanicStone(T, 12), volcanicStone(T, 45)] : [];
  for (const rock of rocks) scene.add(rock);
  if (rocks.length) {
    const stoneLight = new T.DirectionalLight(0x93acd0, .55);
    stoneLight.position.set(-2, 5, 1);
    scene.add(stoneLight);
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

  const compact = matchMedia('(max-width: 768px), (pointer: coarse)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const events = new AbortController();
  const options = {signal: events.signal};
  let hoverX = 0, hoverY = 0, spin = 0, velocity = 0, dragX = 0;
  let pointerId = null, lastDrag = 0, dragVelocity = 0, dragged = false;
  let frame = 0, previous = 0, visible = false, orbitAngle = 0, lift = 0;
  let hovering = false, manualAssembly = null, manualArrived = false;
  let framing = 0, expansion = 0, aspect = 1, projectionScale = 1, currentProgress = 0;
  let mobile = false;
  const chapterZoom = [1, 1.35, 1.9, 2.1, 1.14];
  const chapterAim = [0, .22, .63, .38, 0];
  const basePitch = .025;
  const baseYaw = -.25;
  const smooth = value => {
    const t = T.MathUtils.clamp(value, 0, 1);
    return t * t * (3 - 2 * t);
  };
  bottle.rotation.set(basePitch, baseYaw, -.025);
  const render = () => {
    if (storm) {
      renderer.autoClear = false;
      renderer.clear();
      renderer.render(storm.scene, camera);
      renderer.clearDepth();
    }
    renderer.render(scene, camera);
  };
  function project() {
    const halfHeight = 2.04 * projectionScale * (story && mobile ? 1 / .52 : Math.max(1, .66 / aspect));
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
    mobile = width <= 768;
    if (storm) storm.material.uniforms.uIsMobile.value = Number(compact.matches);
    const dpr = Math.min(window.devicePixelRatio || 1, compact.matches ? 1.5 : 1.75);
    if (renderer.getPixelRatio() !== dpr) renderer.setPixelRatio(dpr);
    bottle.position.x = story && !mobile ? 1.55 : 0;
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
    if (orbit && !hovering && !reduced.matches) orbitAngle += elapsed * .22 / 60;
    if (story && pointerId === null && !reduced.matches) orbitAngle = Math.sin(now * .00028) * .14;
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
    }
    bottle.rotation.x = T.MathUtils.lerp(bottle.rotation.x, basePitch + hoverY * .08, weight);
    bottle.rotation.y = T.MathUtils.lerp(bottle.rotation.y, baseYaw + spin + orbitAngle + .33 * macro + hoverX * .14 + depth * Math.sin(now * .00036) * .26 * Number(!reduced.matches), weight);
    const frontVisible = Math.cos(bottle.rotation.y) > .11;
    face.visible = frontVisible;
    wordmark.visible = frontVisible;
    bottle.position.y = reduced.matches ? 0 : Math.sin(now * .0008) * .03 + lift * .045;

    if (story) {
      const target = manualAssembly === null ? reveal * (1 - closing) : Number(manualAssembly);
      expansion = T.MathUtils.lerp(expansion, target, weight);
      const chapter = Math.min(3, Math.floor(currentProgress));
      const step = smooth(currentProgress - chapter);
      const zoom = T.MathUtils.lerp(chapterZoom[chapter], chapterZoom[chapter + 1], step);
      const targetY = T.MathUtils.lerp(chapterAim[chapter], chapterAim[chapter + 1], step);
      framing = T.MathUtils.lerp(framing, targetY, weight);
      const scale = 1 + 1.14 * expansion;
      if (Math.abs(camera.zoom - zoom) > .0001 || Math.abs(projectionScale - scale) > .0001) {
        camera.zoom = T.MathUtils.lerp(camera.zoom, zoom, weight);
        projectionScale = scale;
        project();
      }
      bottle.scale.setScalar(1 - depth * (mobile ? .62 : .25));
      const aimX = mobile ? 0 : 1.55 - .38 * camera.right / camera.zoom;
      const aimY = framing - (mobile ? .44 * camera.top / camera.zoom : 0);
      camera.position.x = aimX;
      camera.position.y = .32 + aimY;
      camera.lookAt(aimX, aimY, 0);
      cap.position.y = .86 * expansion;
      collar.position.y = .14 * expansion;
      atomizer.position.y = .40 * expansion;
      const spread = camera.right / camera.zoom;
      const rise = camera.top / camera.zoom;
      const parallax = reduced.matches ? 0 : hoverX * .13;
      rocks.forEach((rock, i) => {
        const side = i ? 1 : -1;
        rock.position.set(aimX + side * spread * (mobile ? .95 : .87) - parallax,
          aimY - rise * (i ? .99 : 1.10) - currentProgress * .042, 1.4);
        const width = Math.min(spread * .45, 1.52);
        const tilt = reduced.matches ? 0 : hoverY * .025;
        rock.scale.set(width, rise * (i ? .60 : .43), .64);
        rock.rotation.set(.19 + tilt, i ? -.28 : .42, side * .17 + parallax * .22);
      });

    } else if (orbit && Math.abs(camera.zoom - (1 + .08 * lift)) > .0001) {
      camera.zoom = 1 + .08 * lift;
      project();
    }
    storm?.update(elapsed / 60, now / 1000, stormEnabled, reduced.matches);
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
    if (stormEnabled) storm?.triggerStrike();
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
    for (const rock of rocks) {
      rock.geometry.dispose();
      rock.material.dispose();
    }
    storm?.geometry.dispose();
    storm?.material.dispose();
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
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (renderer.domElement.isConnected) mount.dataset.ready = '';
  }));
}
