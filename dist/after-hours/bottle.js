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
    const power = value => Math.sign(value) * Math.abs(value) ** (2 / 2.65);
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
  const shoulder = Math.min(1, Math.max(0, (y - .64) / .29));
  const roll = shoulder ** 3 * (10 + shoulder * (-15 + 6 * shoulder));
  const body = Math.min(1, Math.max(0, (y - bodyBase) / bodyHeight));
  const belly = Math.sin(Math.PI * body) ** .75;
  return [.40 + .25 * belly - .045 * (1 - foot) - .15 * roll,
    y, .29 + .13 * belly - .045 * (1 - foot) - .053 * roll];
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

function studioEnvironment(T, renderer, editorial = false) {
  const width = 384;
  const height = 192;
  const data = new Float32Array(width * height * 4);
  const lights = [
    {angle: -.92, spread: .078, reach: .81, rgb: [15.6, 15.8, 16]},
    {angle: 1.32, spread: .105, reach: .86, rgb: [15.7, 15.85, 16].map(channel => channel * .65)},
  ];
  if (editorial) lights.splice(0, 2,
    {angle:-.92, spread:.085, reach:.81, rgb:[13.2,8.2,4.7]},
    {angle:1.32, spread:.11, reach:.86, rgb:[6.4,9,13.6]},
    {angle:2.71, spread:.042, reach:.91, rgb:[15,15.5,16]},
  );
  for (let y = 0; y < height; y++) {
    const latitude = Math.PI * ((y + .5) / height - .5);
    for (let x = 0; x < width; x++) {
      const longitude = 2 * Math.PI * ((x + .5) / width - .5);
      const offset = 4 * (y * width + x);
      data[offset + 3] = 1;
      for (const {angle, spread, reach, rgb} of lights) {
        const delta = Math.atan2(Math.sin(longitude - angle), Math.cos(longitude - angle));
        const strip = Math.exp(-.5 * ((delta / spread) ** 6 + (latitude / reach) ** 8))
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
      const length = dx || dy ? Math.sqrt(dx * dx + dy * dy + 1) : 1;
      out[i] = 127.5 - dx / length * 127.5;
      out[i + 1] = 127.5 - dy / length * 127.5;
      out[i + 2] = 127.5 + 127.5 / length;
      out[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return new T.CanvasTexture(canvas);
}

function crystalSeal(T, size) {
  const crest = document.createElement('canvas');
  crest.width = crest.height = size;
  const ctx = crest.getContext('2d');
  ctx.scale(size / 1024, size / 1024);
  ctx.translate(512,512);
  ctx.strokeStyle = ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const radius of [465,441,310]) {
    ctx.lineWidth = radius === 441 ? 4 : 8;
    ctx.beginPath();
    ctx.arc(0,0,radius,0,Math.PI*2);
    ctx.stroke();
  }
  for (let i = 0; i < 32; i++) {
    ctx.save();
    ctx.rotate(i * Math.PI / 16);
    ctx.lineWidth = i % 4 ? 4 : 9;
    ctx.beginPath();
    ctx.moveTo(0,-320);
    ctx.lineTo(0,i % 4 ? -341 : -364);
    ctx.stroke();
    ctx.restore();
  }
  ctx.font = '360px Georgia';
  ctx.fillText('A',-105,7);
  ctx.fillText('W',100,52);
  ctx.font = '250px Georgia';
  ctx.fillText('T',0,-100);
  ctx.font = '55px Georgia';
  const legend = 'NOCTURNE · EXTRAIT · N° 01';
  [...legend].forEach((letter,i) => {
    ctx.save();
    ctx.rotate((i - (legend.length - 1) / 2) * .081);
    ctx.fillText(letter,0,-389);
    ctx.restore();
  });
  const height = document.createElement('canvas');
  height.width = height.height = size;
  const relief = height.getContext('2d');
  relief.fillStyle = '#ddd';
  relief.fillRect(0,0,size,size);
  relief.globalCompositeOperation = 'difference';
  relief.drawImage(crest,0,0);
  return {
    mask:new T.CanvasTexture(crest),
    depth:new T.CanvasTexture(height),
    normal:engravingNormalMap(T,height),
  };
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
  const silver = new T.MeshStandardMaterial({color: 0xdce4ee, metalness: .91, roughness: .19, transparent:true,
    emissive: 0x526275, emissiveIntensity: .72});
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
        const glassFace = d * (1 - (Math.abs(x) / w) ** 2.65) ** (1 / 2.65);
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
  const story = mount.closest('[data-fragrance-story]');
  const portal = mount.closest('.brand-portal');
  const inspectionPreview = mount.hasAttribute('data-inspection');
  const floatingPreview = orbit || inspectionPreview;
  const renderer = new T.WebGLRenderer({alpha: true, antialias: true, powerPreference: "high-performance"});
  const pixelLimit = () => portal ? (innerWidth <= 768 ? 1.5 : 2) : innerWidth <= 768 ? 1.75 : 2.25;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelLimit()));
  renderer.setClearColor(0, 0);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.domElement.className = 'collection-canvas';
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1.72, 1.72, 1.72, -1.72, .1, 30);
  camera.position.set(0, .32, 6.4);
  camera.lookAt(0, 0, 0);

  const bottle = new T.Group();
  scene.add(bottle);
  const environment = studioEnvironment(T, renderer, Boolean(story));
  scene.environment = environment.texture;
  const glassGeometry = superellipseLoft(T, t => crystalProfile(bodyBase + bodyHeight * t), 96, {punt: story ? .198 : .145});
  const glass = new T.Mesh(glassGeometry, new T.MeshPhysicalMaterial({
    color: 0x020305, transmission: 0, ior: 1.54, reflectivity: 1,
    roughness: .02, metalness: .20, clearcoat: 1, clearcoatRoughness: .02,
    envMapIntensity: 3.8, transparent: true, opacity: 1, depthWrite: false,
  }));
  glass.renderOrder = 2;
  glass.material.onBeforeCompile = shader => {
    shader.uniforms.pitchBlack = {value: new T.Color(0x020305)};
    shader.uniforms.sapphire = {value: new T.Color(0x071729)};
    shader.vertexShader = 'varying float glassHeight;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      glassHeight = (position.y + ${-bodyBase}) / ${bodyHeight};
    `);
    shader.fragmentShader = 'varying float glassHeight; uniform vec3 pitchBlack, sapphire;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float blue = 1.0 - smoothstep(.06, ${story ? '.46' : '.35'}, glassHeight);
      diffuseColor.rgb = mix(pitchBlack, sapphire, blue);
    `).replace('#include <opaque_fragment>', `
      float edge = pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 5.0);
      float blueGlow = exp(-pow((glassHeight - .14) * 5.4, 2.0));
      vec3 specular = totalSpecular + clearcoatSpecularDirect + clearcoatSpecularIndirect;
      outgoingLight = outgoingLight - specular + specular * mix(.21, .62, edge);
      outgoingLight += vec3(.025, .032, .044) * edge;
      outgoingLight += vec3(.0065, .018, .044) * blueGlow * (.24 + edge * 1.35);
      ${story ? `outgoingLight += vec3(.30, .40, .55) * pow(edge, 14.0) * .55;
      // Physically led glass: Schlick Fresnel for n = 1.54 (F0 = .045), and Beer-Lambert absorption along the
      // slanted path through the wall, so light passing through deepens to sapphire as the glass thickens.
      float cosView = max(dot(normal, normalize(vViewPosition)), .0);
      float fresnel = .045 + .955 * pow(1. - cosView, 5.);
      float wall = mix(1.15, .32, blue) / max(cosView, .22);
      vec3 through = exp(-vec3(4.4, 2.9, 1.25) * wall);
      outgoingLight += through * vec3(.02, .045, .10) * (1. - fresnel) * (.3 + blue);
      outgoingLight += specular * fresnel * .55;
      diffuseColor.a = clamp(1. - (1. - fresnel) * dot(through, vec3(.2126, .7152, .0722)) * .9, .30, 1.0);` :
      'diffuseColor.a = clamp(.99 - blue * .61 + edge * .28, .30, 1.0);'}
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
    emissive: 0x133559, emissiveIntensity: .22,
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
  const uplight = new T.PointLight(floatingPreview ? 0x614b4a : 0x346b9d, 1.35, 3.0, 2);
  uplight.position.set(-.14, -1.95, .48);
  bottle.add(uplight);

  const filmMaterial = new T.MeshPhysicalMaterial({
    color: 0xf3fbff, ior: 1.333, roughness: .03, metalness: 0,
    transparent: true, opacity: .045, depthWrite: false,
    clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 3.0, side: T.DoubleSide,
  });
  const causticTime = {value: 0};
  const causticEnergy = {value: 0};
  const fluidMotion = {value: new T.Vector3()};
  filmMaterial.onBeforeCompile = shader => {
    shader.uniforms.causticTime = causticTime;
    shader.uniforms.causticEnergy = causticEnergy;
    shader.uniforms.fluidMotion = fluidMotion;
    shader.fragmentShader = "uniform float causticTime, causticEnergy; uniform vec3 fluidMotion;\n" + shader.fragmentShader;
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
      ${story ? `
        float facing = abs(dot(normal, normalize(vViewPosition)));
        float pathLength = mix(.16, .90, facing);
        vec3 transmission = exp(-vec3(2.15, 1.28, .57) * pathLength);
        // A soft, low-frequency glow in place of hard filaments, so no lines or grid read through the glass.
        float swell = .5 + .5 * sin(vViewPosition.x * 6. + vViewPosition.y * 5. + causticTime * .6 + fluidMotion.z * 4.);
        outgoingLight += transmission * vec3(.037,.077,.13) * (.65 + grazing);
        outgoingLight += vec3(.65,.29,.085) * swell * swell * (.03 + causticEnergy * .25) * (.35 + grazing);
        diffuseColor.a = clamp(diffuseColor.a + .04, 0., .4);
      ` : ''}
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
  const liquid = new T.Group();
  bottle.add(liquid);
  // On the After Hours page the sapphire glass carries the liquid's colour, so no inner shell is drawn
  // (it read as a second, transparent cylinder); only the free surface remains, clipped to the cavity.
  for (const geometry of story ? [meniscus.surface] : [walls, meniscus.surface]) {
    const liquidSurface = new T.Mesh(geometry, filmMaterial);
    liquidSurface.renderOrder = 1;
    liquid.add(liquidSurface);
  }
  const rimLine = new T.LineLoop(meniscus.rim, new T.LineBasicMaterial({
    color: 0xa5caff, transparent: true, opacity: .24, depthWrite: false, toneMapped: false,
  }));
  rimLine.renderOrder = 1;
  rimLine.visible = !story;
  liquid.add(rimLine);

  const dropSeeds = Array.from({length: 32}, (_, i) => ({
    phase: (i * .618) % 1, angle: i * 2.39996, radius: .09 + (i % 7) * .031,
  }));
  const drops = story ? new T.Points(
    new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(dropSeeds.length * 3),3)),
    new T.ShaderMaterial({
      transparent:true, depthWrite:false,
      vertexShader:`void main(){
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=clamp(2.1 / abs(gl_Position.w), 1.5, 3.);}`,
      fragmentShader:`void main(){
        vec2 point=gl_PointCoord-.5;
        float radius=length(point);
        float rim=exp(-pow((radius-.34)*17.,2.));
        float glint=exp(-dot(point-vec2(-.15,.14),point-vec2(-.15,.14))*68.);
        gl_FragColor=vec4(mix(vec3(.51,.66,.91),vec3(.96,.59,.25),glint), (rim*.34+glint*.61)*(1.-smoothstep(.42,.5,radius)));
      }`,
    }),
  ) : null;
  if (drops) {
    drops.frustumCulled = false;
    drops.renderOrder = 1;
    liquid.add(drops);
  }
  function driftDrops(seconds) {
    if (!drops) return;
    const positions = drops.geometry.attributes.position;
    dropSeeds.forEach(({phase, angle, radius}, index) => {
      const rise = (phase + seconds * (.021 + index % 4 * .004)) % 1;
      const y = floor + .15 + rise * (fillHeight - floor - .24);
      const x = Math.cos(angle + seconds * .26) * radius + sloshX * rise * .38;
      const z = Math.sin(angle + seconds * .18) * radius * .61 + sloshZ * rise * .32;
      positions.setXYZ(index, x, y, z);
    });
    positions.needsUpdate = true;
  }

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
    const reach = story ? .55 : 1;
    const goalX = motionReduced ? 0 : T.MathUtils.clamp(-yawDelta * 2.6, -.18 * reach, .18 * reach);
    const goalZ = motionReduced ? 0 : T.MathUtils.clamp(pitchDelta * 2.9 - zoomDelta * .7, -.14 * reach, .14 * reach);
    // Fixed-size integration steps keep the spring stable on slower devices.
    const steps = Math.max(1, Math.ceil(elapsed));
    const dt = elapsed / steps;
    for (let i = 0; i < steps; i++) {
      velocityX = (velocityX + (goalX - sloshX) * .2 * dt) * .82 ** dt;
      velocityZ = (velocityZ + (goalZ - sloshZ) * .2 * dt) * .82 ** dt;
      sloshX += velocityX * dt;
      sloshZ += velocityZ * dt;
    }
    fluidMotion.value.set(velocityX, velocityZ, sloshX);
    driftDrops(motionReduced ? 0 : now * .001);
    causticTime.value = motionReduced ? 0 : now * .0016;
    const energy = Math.abs(sloshX) + Math.abs(sloshZ) + Math.abs(velocityX) + Math.abs(velocityZ);
    causticEnergy.value = motionReduced ? 0 : .14 + Math.min(.75, energy * 5.5);
    const strikeRipple = rippleAge < 1.2 ? .006 * Math.sin(Math.PI * Math.min(1,rippleAge / 1.2)) * Math.exp(-2.7 * rippleAge) : 0;
    const moving = !motionReduced && (energy > .001 || strikeRipple > 0);
    if (!moving && !surfaceMoving) return;
    const rippleAmp = Math.min(.009, energy * .12);
    const rimStart = surface.count - edge.count;
    for (let i = 0; i < surface.count; i++) {
      const offset = i * 3;
      const x = liquidRest[offset], y = liquidRest[offset + 1], z = liquidRest[offset + 2];
      const ripple = Math.sin(radii[i] * 10 - now * .005) * rippleAmp + Math.sin(radii[i] * 14 - rippleAge * 13) * strikeRipple;
      let height = y + (moving ? sloshX * x + sloshZ * z + ripple : 0);
      if (story) {
        // Keep the tilted surface inside the glass: cap its rise below the shoulder and pull its edge in
        // wherever the cavity narrows at that height.
        height = Math.min(height, lipHeight + .02);
        const [wide, , deep] = crystalProfile(height);
        surface.setX(i, x * Math.min(1, wide * .88 / cavityWidth / .91));
        surface.setZ(i, z * Math.min(1, deep * .88 / cavityDepth / .91));
      }
      surface.setY(i, height);
      const slope = radii[i] ? (Math.cos(radii[i] * 10 - now * .005) * rippleAmp * 10 + Math.cos(radii[i] * 14 - rippleAge * 13) * strikeRipple * 14) / radii[i] : 0;
      tiltNormal(waterNormal, waterRestNormal, i, moving ? sloshX + slope * x : 0, moving ? sloshZ + slope * z : 0);
      if (i >= rimStart) edge.setY(i - rimStart, height);
    }
    for (const [i, weight, radius] of wallVertices) {
      const offset = i * 3;
      const ripple = Math.sin(radius * 10 - now * .005) * rippleAmp + Math.sin(radius * 14 - rippleAge * 13) * strikeRipple;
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
    color: 0xffffff, metalness: 1, roughness: .02, clearcoat: 1, clearcoatRoughness: .02,
    envMapIntensity: 4.5,
  });
  const cap = new T.Group();
  const capProfile = [
    [0,.953],[.226,.953],[.256,1.015],[.342,1.105],
    [.412,1.205],[.430,1.325],[.405,1.445],[.340,1.545],[.228,1.624],[0,1.676],
  ];
  const capSections = 16;
  const capLathe = capProfile.flatMap(([radius,y], i) => {
    const next = capProfile[i + 1];
    if (!next) return [new T.Vector2(radius,y)];
    return Array.from({length:capSections}, (_, j) =>
      new T.Vector2(T.MathUtils.lerp(radius,next[0],j / capSections),
        T.MathUtils.lerp(y,next[1],j / capSections)));
  });
  const cut = new T.LatheGeometry(capLathe,192);
  const cutPoints = cut.attributes.position;
  // On the After Hours page the closure stays a smooth, unfaceted satin-black monolith.
  for (let i = 0; i < (story ? 0 : cutPoints.count); i++) {
    const x = cutPoints.getX(i), z = cutPoints.getZ(i);
    const slice = Math.PI / 4;
    const face = ((Math.atan2(x,z) + Math.PI * 2 + slice / 2) % slice) - slice / 2;
    const polygon = Math.cos(slice / 2) / Math.cos(face);
    cutPoints.setX(i,x * polygon);
    cutPoints.setZ(i,z * polygon);
  }
  cut.computeVertexNormals();
  const stopper = new T.MeshPhysicalMaterial({
    color:story ? 0x08090b : 0x111317, metalness:story ? .2 : .94,
    roughness:story ? .16 : .24, ior:1.58, clearcoat:story ? 1 : .85,
    transmission:0, thickness:.28, attenuationDistance:.4,
    attenuationColor:new T.Color(0x8e8178), clearcoatRoughness:story ? .035 : .12, envMapIntensity:story ? 2.6 : 2.2,
  });
  if (story) {
    const liner = new T.Mesh(new T.CylinderGeometry(.201,.217,.39,56,1,true),
      new T.MeshPhysicalMaterial({color:0xadb5c0,metalness:.98,roughness:.26,anisotropy:.65,side:T.DoubleSide}));
    liner.position.y = 1.22;
    cap.add(liner);
    stopper.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        float rim = pow(1. - max(0., dot(normal, normalize(vViewPosition))), 3.5);
        // Lacquer Fresnel: the satin-black curves brighten towards grazing angles, tracing the cap's silhouette.
        outgoingLight += .09 * vec3(.62,.70,.82) * rim + .22 * vec3(.75,.82,.95) * pow(rim, 4.);
        #include <opaque_fragment>
      `);
    };
  }
  cap.add(new T.Mesh(cut,stopper));
  bottle.add(cap);
  const collarProfile = [[0,.88],[.224,.88],[.242,.896],[.245,.925],[.232,.957],[0,.957]];
  const collar = new T.Mesh(
    new T.LatheGeometry(collarProfile.map(([r, y]) => new T.Vector2(r, y)), 128),
    new T.MeshPhysicalMaterial({color:story ? 0xc89d6c : 0x9c7a4c, metalness:.95, roughness:.22, anisotropy:story ? .7 : 0, envMapIntensity:2.2}),
  );
  let collarBrush;
  if (story) {
    const grain = document.createElement('canvas');
    grain.width = grain.height = 128;
    const brush = grain.getContext('2d');
    for (let y = 0; y < 128; y++) {
      const shade = 170 + Math.round(53 * Math.sin(y * 2.31) * Math.cos(y * 1.73));
      brush.fillStyle = `rgb(${shade},${shade},${shade})`;
      brush.fillRect(0,y,128,1);
    }
    collarBrush = new T.CanvasTexture(grain);
    collarBrush.wrapS = collarBrush.wrapT = T.RepeatWrapping;
    collarBrush.repeat.set(1,3);
    collar.material.roughnessMap = collarBrush;
    collar.material.bumpMap = collarBrush;
    collar.material.bumpScale = .009;
  }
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
  const labelSize = orbit ? 768 : 2048;
  label.width = label.height = labelSize;
  const ink = label.getContext('2d');
  ink.scale(labelSize / 2048, labelSize / 2048);
  ink.fillStyle = '#fff';
  ink.textAlign = 'center';
  function lettering(text, baseline, size, font, tracking) {
    ink.font = size + 'px ' + font;
    ink.letterSpacing = tracking + 'px';
    ink.fillText(text, 1024, baseline);
  }
  const wordmark = machinedWordmark(T);
  const wordmarkFinish = wordmark.children[0].material;
  if (story) wordmarkFinish.color.set(0xe0ae73);
  wordmark.children.forEach(letter => { letter.renderOrder = 4; });
  bottle.add(wordmark);
  lettering('MIDNIGHT', 955, 160, 'Georgia', 41);
  lettering('EXTRAIT DE PARFUM', 1210, 91, 'sans-serif', 19);
  lettering('PARIS · DUBAI', 1424, 93, 'sans-serif', 21);
  lettering('100 ML · 3.4 FL. OZ.', 1770, 77, 'sans-serif', 15);
  const texture = new T.CanvasTexture(label);
  const relief = document.createElement('canvas');
  relief.width = relief.height = labelSize;
  const emboss = relief.getContext('2d');
  emboss.fillStyle = '#ccc';
  emboss.fillRect(0, 0, labelSize, labelSize);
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
    map: texture, color: story ? 0xe0ae73 : 0xdce6f1, metalnessMap: texture, metalness: .96, roughness: .16,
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

  const sealMaps = crystalSeal(T, orbit ? 256 : 1024);
  const sealShine = {value:.05};
  const sealNormal = new T.Vector3();
  const sealPoint = new T.Vector3();
  const sealLight = new T.Vector3();
  function addSeal(size, centerX, centerY, strength) {
    const geometry = new T.PlaneGeometry(size,size,32,32);
    const points = geometry.attributes.position;
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i) + centerX;
      const y = points.getY(i) + centerY;
      const [width,,depth] = crystalProfile(y);
      const z = depth * (1 - (Math.abs(x) / width) ** 3.6) ** (1 / 3.6);
      points.setXYZ(i,x,y,z + .0025);
    }
    geometry.computeVertexNormals();
    const material = new T.MeshPhysicalMaterial({
      map:sealMaps.mask, emissiveMap:sealMaps.mask, emissive:0x9a8a70,
      color:0x524635, metalness:.35, roughness:.19, clearcoat:1,
      normalMap:sealMaps.normal, normalScale:new T.Vector2(3.2,3.2),
      bumpMap:sealMaps.depth, bumpScale:.014, transparent:true, depthWrite:false,
      alphaTest:.02, opacity:.14 * strength,
    });
    material.onBeforeCompile = shader => {
      shader.uniforms.uSealShine = sealShine;
      shader.fragmentShader = 'uniform float uSealShine;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
        float sealFresnel = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
        vec3 glint = mix(vec3(.48,.33,.17), vec3(.30,.44,.66), sealFresnel);
        float light = clamp((uSealShine - .05) / 1.4, 0.0, 1.0);
        outgoingLight += glint * uSealShine * (.45 + sealFresnel * .55);
        diffuseColor.a *= mix(1.0, .65 / .14, light);
        #include <opaque_fragment>
      `);
    };
    const seal = new T.Mesh(geometry,material);
    seal.renderOrder = 5;
    bottle.add(seal);
    return seal;
  }
  const shoulderSeal = addSeal(.27,0,.733,1);
  const heelSeal = addSeal(.145,.295,-1.32,.48);

  const key = new T.DirectionalLight(0xe2ebff, 1.1);
  const rim = new T.DirectionalLight(0x9ec0eb, .8);
  key.position.set(-3, 2, 3);
  rim.position.set(3, 2, -2);
  scene.add(key, rim);
  const palette = [
    [0xe2ebff, 0x9ec0eb],
    [0xc4d1ee, 0x9ec0eb],
    [0xf2f6ff, 0x9ec0eb],
  ].map(colors => colors.map(hex => new T.Color(hex)));
  const slider = story?.querySelector('[data-fragrance-phase]');
  const explode = mount.closest('.fragrance-page')?.querySelector('[data-explode]');
  const presets = mount.closest('.fragrance-page')?.querySelector('[data-motion-preset]');
  const chapters = story ? [...story.querySelectorAll('[data-chapter]')] : [];
  const editorial = story?.querySelector('.fragrance-editorial');
  const stormToggle = mount.closest('.fragrance-page')?.querySelector('[data-storm]');
  const hasLandscape = Boolean(story);
  const storm = hasLandscape ? createLuxuryStorm(T, rim, orbit, orbit ? interaction : document.documentElement) : null;
  let stormEnabled = Boolean(storm);
  const terrain = hasLandscape ? basaltLandscape(T, orbit) : null;
  const rocks = terrain?.rocks ?? [];
  for (const {mesh} of rocks) {
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  const strikeLight = terrain ? new T.SpotLight(0xa8ccf5, 0, 13, .80, .32, 2) : null;
  const strikeOrigin = storm?.material.uniforms.uStrikePos3D.value;
  const ledge = new T.Vector3(orbit ? .92 : 2.65, -1.48,.55);
  if (strikeLight) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    strikeLight.castShadow = true;
    strikeLight.shadow.bias = -.0005;
    strikeLight.shadow.normalBias = .018;
    strikeLight.shadow.mapSize.setScalar(orbit ? 384 : 768);
    strikeLight.shadow.camera.near = .25;
    strikeLight.shadow.camera.far = 13;
    strikeLight.target.position.copy(terrain.cliff.position);
    scene.add(terrain.cliff, strikeLight, strikeLight.target);
    const bounce = new T.PointLight(0x9e602d,.10,2.2,2);
    bounce.position.set(ledge.x,-1.52,-1.55);
    scene.add(bounce);
  }
  if (rocks.length) {
    const stoneLight = new T.DirectionalLight(0x93acd0, .22);
    stoneLight.position.set(-2, 5, 1);
    scene.add(stoneLight);
  }
  const uplightPhases = [0x614b4a, 0x346b9d, 0x537496].map(color => new T.Color(color));
  function updateLiquid() {
    const phase = slider ? Number(slider.value) / 50 : 0;
    const step = Math.min(1, Math.floor(phase));
    const t = phase - step;
    const from = palette[step], to = palette[step + 1];
    key.color.copy(from[0]).lerp(to[0], t);
    rim.color.copy(from[1]).lerp(to[1], t);
    if (story) uplight.color.copy(uplightPhases[step]).lerp(uplightPhases[step + 1], t);
  }
  updateLiquid();

  const compact = matchMedia('(max-width: 768px), (pointer: coarse)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const events = new AbortController();
  const options = {signal: events.signal};
  let terrainX = 0, terrainY = 0;
  let hoverX = 0, hoverY = 0, hoverOrbit = 0, spin = 0, velocity = 0, dragX = 0;
  let pointerId = null, lastDrag = 0, dragVelocity = 0, dragged = false;
  let frame = 0, previous = 0, visible = false, orbitAngle = 0;
  let manualAssembly = null, manualArrived = false;
  let framing = 0, expansion = 0, aspect = 1, projectionScale = 1, currentProgress = 0;
  let mobile = false;
  const chapterZoom = [1, 1.42, 1.95, 2.15, 1.22, 1.22];
  const chapterAim = [0, .22, -.42, .68, 0, 0];
  const chapterYaw = [0, .35, 1.15, 2.45, Math.PI * 2, Math.PI * 2];
  const basePitch = .025;
  let pitch = basePitch;
  // The After Hours flacon moves as a weighted body: a lightly under-damped spring gives it inertia and a soft settle.
  let pitchVelocity = 0, yawVelocity = 0, springYaw = null;
  const baseYaw = story ? 0 : -.25;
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
  const bounds = new T.Box3();
  let dustLife = 0, rippleAge = 2, accumulator = 0, shockDelay = Infinity;
  let strikeId = -1;
  let dustTexture;
  if (story && terrain) {
    const cloud = document.createElement('canvas');
    cloud.width = cloud.height = 32;
    const ink = cloud.getContext('2d');
    const feather = ink.createRadialGradient(16,16,0,16,16,16);
    feather.addColorStop(0,'rgba(255,255,255,.8)');
    feather.addColorStop(.42,'rgba(255,255,255,.28)');
    feather.addColorStop(1,'rgba(255,255,255,0)');
    ink.fillStyle = feather;
    ink.fillRect(0,0,32,32);
    dustTexture = new T.CanvasTexture(cloud);
  }
  const dust = dustTexture ? new T.Points(
    new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(
      Array.from({length:18}, (_, i) => {
        const angle = i * 2.39996;
        return [Math.cos(angle) * .48, (i % 4) * .019, Math.sin(angle) * .48];
      }).flat(), 3)),
    new T.PointsMaterial({color:0x93a5bc, size:.13, map:dustTexture, transparent:true, opacity:0, depthWrite:false})
  ) : null;
  if (dust) scene.add(dust);
  const mist = dustTexture ? new T.Points(
    new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(
      Array.from({length:28}, (_,i) => [
        ((i * .618) % 1 - .5) * 7.8,
        -1.33 + (i * .291 % 1) * .48,
        ((i * .381) % 1 - .5) * 3.8,
      ]).flat(),3)),
    new T.PointsMaterial({color:0xa5b5c6,map:dustTexture,size:.58,transparent:true,opacity:.13,depthWrite:false})
  ) : null;
  const silkGeometry = story ? new T.PlaneGeometry(8,3.5,64,26) : null;
  let silk;
  if (silkGeometry) {
    silkGeometry.rotateX(-Math.PI / 2);
    const vertices = silkGeometry.attributes.position;
    for (let i=0; i<vertices.count; i++) {
      const x = vertices.getX(i), z = vertices.getZ(i);
      vertices.setY(i, .11 * Math.sin(x * 3.4 + z * 1.9 + Math.sin(z * 3.5)) ** 4);
    }
    silkGeometry.computeVertexNormals();
    silk = new T.Mesh(silkGeometry,new T.MeshPhysicalMaterial({
      color:0x0b0d13,roughness:.62,sheen:1,sheenColor:0x343747,sheenRoughness:.63,
    }));
    silk.position.set(1.2,-1.82,-1.3);
    scene.add(silk);
  }
  const footCaustic = story ? new T.Mesh(new T.PlaneGeometry(1.75,1.3),new T.ShaderMaterial({
    uniforms:{causticTime,causticEnergy,causticPointer:{value:new T.Vector2()},causticFlash:{value:0}}, transparent:true,depthWrite:false,
    vertexShader:'varying vec2 p; void main(){p=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 p;
      uniform float causticTime, causticEnergy, causticFlash; uniform vec2 causticPointer;
      void main(){
        // Light refracted through the liquid lands on the ledge; the pointer steers the focus and lightning sharpens it.
        vec2 q=p-causticPointer*vec2(.10,-.07);
        float r=length(q*vec2(1.,1.4));
        float filament=pow(.5+.5*sin(83.*r+2.*sin(20.*q.x-16.*q.y+causticTime)),8.);
        float net=pow(.5+.5*sin(41.*q.x+9.*sin(23.*q.y+causticTime*.7))*sin(37.*q.y-7.*sin(19.*q.x-causticTime*.6)),10.);
        float fade=1.-smoothstep(.05,.49,r);
        vec3 tint=mix(vec3(.25,.41,.65),vec3(.67,.39,.17),smoothstep(-.27,.28,q.x));
        float energy=(.14+causticEnergy*.14)*(filament+net*.55)+causticFlash*(filament*.6+net*.9);
        gl_FragColor=vec4(mix(tint,vec3(.72,.84,1.),causticFlash*.6),energy*fade);
      }`,
  })) : null;
  if (footCaustic) {
    footCaustic.rotation.x = -Math.PI / 2;
    scene.add(footCaustic,mist);
  }

  // Exploded flacon: hairline callouts follow each component as the closure lifts along the vertical axis.
  const callouts = story ? [
    ['Weighted Satin-Black Monolith Cap','Magnetic architectural closure',() => [1.36 + cap.position.y, .45]],
    ['Micro-Milled Atomiser Collar','Precision mist dispersion',() => [.93 + atomizer.position.y, .27]],
    ['Heavy-Base Ink-Sapphire Crystal Flacon','UV-shielding, thick-walled glass',() => [-.95, .66]],
    ['Extrait de Parfum Concentration','Black cardamom · smoked iris · aged oud',() => [.28, .5]],
  ] : [];
  let calloutLayer = null, calloutShown = false;
  const calloutPoint = new T.Vector3();
  if (callouts.length) {
    calloutLayer = document.createElement('div');
    calloutLayer.className = 'flacon-callouts';
    calloutLayer.setAttribute('aria-hidden', 'true');
    calloutLayer.innerHTML = '<svg class="flacon-leaders"></svg>' + callouts.map(([title, detail], i) =>
      `<p class="flacon-callout"><span>0${i + 1}</span><strong>${title}</strong><em>${detail}</em></p>`).join('');
    mount.append(calloutLayer);
    const svg = calloutLayer.firstChild;
    callouts.forEach(item => {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('r', '2.4');
      svg.append(line, dot);
      item.push(line, dot);
    });
  }
  function updateCallouts() {
    if (!calloutLayer) return;
    const show = expansion > .06 && manualAssembly !== false;
    if (!show) {
      if (calloutShown) { calloutLayer.style.opacity = '0'; calloutShown = false; }
      return;
    }
    calloutShown = true;
    calloutLayer.style.opacity = '1';
    const width = renderer.domElement.clientWidth, height = renderer.domElement.clientHeight;
    const unit = height * camera.zoom / (camera.top - camera.bottom) * bottle.scale.x;
    const cards = [...calloutLayer.querySelectorAll('.flacon-callout')];
    const spots = callouts.map(([, , anchor], i) => {
      const [y, radius] = anchor();
      calloutPoint.set(0, y, 0);
      bottle.localToWorld(calloutPoint).project(camera);
      const x = (calloutPoint.x + 1) / 2 * width, top = (1 - calloutPoint.y) / 2 * height;
      return {i, x, y: top, edge: radius * unit};
    });
    // Desktop keeps the notes in the quiet column right of the flacon, away from the chapter copy;
    // phones show one note at a time, for the part nearest the centre of view. Parts out of frame stay unlabelled.
    const narrow = width < 760;
    const centre = spots[2].x;
    const column = Math.min(centre + spots[2].edge + 28, width - 250);
    const inView = spot => spot.y > 28 && spot.y < height - 40;
    const focus = narrow ? [...spots].filter(inView).sort((a, b) => Math.abs(a.y - height * .5) - Math.abs(b.y - height * .5))[0] : null;
    let floor = -Infinity;
    for (const spot of [...spots].sort((a, b) => a.y - b.y)) {
      const card = cards[spot.i];
      const cardHeight = card.offsetHeight || 48;
      const cardWidth = card.offsetWidth || 200;
      const [, , , line, dot] = callouts[spot.i];
      const shown = narrow ? spot === focus : inView(spot) && spot.y < height - 110;
      const reveal = shown ? smooth((expansion - .12 - (narrow ? 0 : spot.i * .1)) / .3) : 0;
      card.style.opacity = line.style.opacity = dot.style.opacity = reveal.toFixed(3);
      card.classList.toggle('is-left', false);
      card.classList.toggle('is-centred', narrow);
      if (!shown) continue;
      let left, top, cx, cy, ax = spot.x + spot.edge * .92, ay = spot.y, elbow;
      if (narrow) {
        left = Math.max(12, (width - cardWidth) / 2);
        top = height - cardHeight - 118;
        ax = spot.x; cx = width / 2; cy = top - 8;
        elbow = Math.max(ay + 12, cy - 22);
        line.setAttribute('points', `${ax.toFixed(1)},${ay.toFixed(1)} ${ax.toFixed(1)},${elbow.toFixed(1)} ${cx.toFixed(1)},${elbow.toFixed(1)} ${cx.toFixed(1)},${cy.toFixed(1)}`);
      } else {
        top = Math.max(16, spot.y - cardHeight / 2, floor + 12);
        top = Math.min(top, height - cardHeight - 104);
        floor = top + cardHeight;
        left = Math.min(column, width - cardWidth - 20);
        cx = left - 6; cy = top + Math.min(18, cardHeight / 2);
        elbow = Math.max(ax + 14, cx - 26);
        line.setAttribute('points', `${ax.toFixed(1)},${ay.toFixed(1)} ${elbow.toFixed(1)},${cy.toFixed(1)} ${cx.toFixed(1)},${cy.toFixed(1)}`);
      }
      card.style.transform = `translate3d(${left.toFixed(1)}px,${top.toFixed(1)}px,0)`;
      dot.setAttribute('cx', ax.toFixed(1));
      dot.setAttribute('cy', ay.toFixed(1));
    }
  }

  const inspection = story ? {
    cap: ['Lacquer cap','Satin-black lacquer · smooth unfaceted crown · brushed chrome liner'],
    atomizer: ['Atomizer','Mirror chrome actuator · radial-brushed champagne collar'],
    liquid: ['Liquid extract','32% extrait · mineral-blue depth and amber caustics'],
    punt: ['Glass punt','Thick optical crystal · recessed base with refractive edge'],
    stone: ['Basalt stone','Opaque volcanic basalt · porous grain and wet mineral ridges'],
  } : null;
  const inspectionButtons = story ? [...story.querySelectorAll('[data-inspect]')] : [];
  const inspectionCaption = story?.querySelector('[data-inspection-caption]');
  const inspectionSpec = story?.querySelector('[data-inspection-spec]');
  const inspectionRay = story ? new T.Raycaster() : null;
  const inspectionPointer = new T.Vector2();
  const inspectionTargets = story ? new Map([
    [cap,'cap'],[atomizer,'atomizer'],[collar,'atomizer'],[punt,'punt'],
    ...rocks.map(({mesh}) => [mesh,'stone']),
  ]) : null;
  const inspectionObjects = inspectionTargets ? [...inspectionTargets.keys()] : [];
  let selectedPart, activePart;
  let needsPick = false;
  function showInspection(id) {
    if (id === activePart) return;
    activePart = id;
    const part = inspection[id];
    inspectionCaption.hidden = !part;
    if (!part) return;
    const [name,spec] = part;
    const [title,detail] = inspectionCaption.children;
    title.textContent = name;
    detail.textContent = spec;
  }
  function inspectPointer() {
    if (needsPick && !selectedPart && pointerId === null) {
      needsPick = false;
      inspectionRay.setFromCamera(inspectionPointer,camera);
      const hit = inspectionRay.intersectObjects(inspectionObjects,true)[0];
      let object = hit?.object;
      while (object && !inspectionTargets.has(object)) object = object.parent;
      showInspection(inspectionTargets.get(object));
    }
  }
  inspectionButtons.forEach(button => button.addEventListener('click', () => {
    selectedPart = selectedPart === button.dataset.inspect ? undefined : button.dataset.inspect;
    inspectionButtons.forEach(item => item.setAttribute('aria-pressed',String(item.dataset.inspect === selectedPart)));
    showInspection(selectedPart);
    inspectionSpec.textContent = inspection[selectedPart]?.[1] || '';
  },options));

  const pebbleMesh = dust ? new T.InstancedMesh(
    new T.DodecahedronGeometry(1,0),
    new T.MeshStandardMaterial({color:0x131923, roughness:.38, metalness:.06}),12
  ) : null;
  const pebbles = pebbleMesh ? Array.from({length:12}, (_,i) => {
    const angle = i * 2.39996;
    const size = .023 + (i % 4) * .006;
    return {x:Math.cos(angle)*(.12+i*.019), z:Math.sin(angle)*(.12+i*.019),
      y:size*.64, vx:0, vy:0, vz:0, spin:angle, angular:0, size};
  }) : [];
  const pebblePose = new T.Object3D();
  const shelfRay = new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,4);
  const shelfHits = [];
  if (pebbleMesh) {
    pebbleMesh.receiveShadow = true;
    pebbleMesh.frustumCulled = false;
    scene.add(pebbleMesh);
  }
  function updateShockwave(seconds, reducedMotion, ledgeMesh) {
    if (!pebbleMesh) return;
    const step = 1 / 120;
    accumulator = Math.min(accumulator + seconds,.1);
    while (accumulator >= step) {
      accumulator -= step;
      shockDelay -= step;
      if (shockDelay <= 0) {
        shockDelay = Infinity;
        rippleAge = 0;
        dustLife = .65;
        for (const pebble of pebbles) {
          const dx = ledge.x + pebble.x - strikeOrigin.x;
          const dz = ledge.z + pebble.z - strikeOrigin.z;
          const distance = Math.hypot(dx,dz) || 1;
          pebble.vx += .11 * dx / distance;
          pebble.vz += .11 * dz / distance;
          pebble.vy += .29;
          pebble.angular += 1.7 * Math.sign(dx);
        }
      }
      rippleAge += step;
      dustLife = Math.max(0,dustLife - step);
      for (const pebble of pebbles) {
        pebble.vy -= 4.2 * step;
        pebble.y += pebble.vy * step;
        if (pebble.y < pebble.size * .64) {
          pebble.y = pebble.size * .64;
          pebble.vy = pebble.vy < -.06 ? -pebble.vy * .25 : 0;
          const speed = Math.hypot(pebble.vx,pebble.vz);
          const friction = speed ? Math.max(0,1 - .52 * 4.2 * step / speed) : 0;
          pebble.vx *= friction;
          pebble.vz *= friction;
          pebble.angular *= Math.exp(-8 * step);
        }
        pebble.x += pebble.vx * step;
        pebble.z += pebble.vz * step;
        pebble.spin += pebble.angular * step;
      }
    }
    if (ledgeMesh) {
      bounds.setFromObject(ledgeMesh);
      ledge.set(ledgeMesh.position.x,bounds.max.y - .035,ledgeMesh.position.z);
    }
    pebbles.forEach((pebble,i) => {
      const x = ledge.x+pebble.x, z = ledge.z+pebble.z;
      shelfRay.ray.origin.set(x,ledge.y+1,z);
      shelfHits.length = 0;
      if (ledgeMesh) shelfRay.intersectObject(ledgeMesh,false,shelfHits);
      pebblePose.position.set(x,(shelfHits[0]?.point.y ?? ledge.y)+pebble.y,z);
      pebblePose.rotation.set(.17,pebble.spin,.24);
      pebblePose.scale.set(pebble.size,pebble.size*.65,pebble.size*.8);
      pebblePose.updateMatrix();
      pebbleMesh.setMatrixAt(i,pebblePose.matrix);
    });
    pebbleMesh.instanceMatrix.needsUpdate = true;
    dust.visible = !reducedMotion && dustLife > 0;
    dust.position.copy(ledge);
    dust.position.y += (.65 - dustLife) * .19;
    dust.scale.setScalar(.6 + (.65 - dustLife) * 1.15);
    dust.material.opacity = dustLife * .24;
  }

  function placeTerrain() {
    if (!terrain) return;
    bounds.setFromObject(glass);
    const {x: bottleX, z: bottleZ} = bottle.position;
    const bottomY = bounds.min.y;
    const bottleRadius = Math.hypot(
      Math.max(bottleX - bounds.min.x, bounds.max.x - bottleX),
      Math.max(bottleZ - bounds.min.z, bounds.max.z - bottleZ)
    );
    const span = camera.right / camera.zoom;
    const rise = camera.top / camera.zoom;
    const centerY = story ? camera.position.y - .32 : 0;
    for (const layer of rocks) {
      const {mesh,side,depth,edge,floor,height,width,parallax} = layer;
      const motion = reduced.matches ? 0 : parallax;
      const dock = story ? Math.max(span * .43,1.45) : Math.max(span * .33,.95);
      const baseline = depth === .4 ? Math.min(rise*.89, 1.66) : rise*floor;
      mesh.position.set(camera.position.x + side * (depth === .4 ? dock : span*edge) - terrainX*motion,
        centerY - baseline + (side === 1 ? .16 : 0) - terrainY*motion*.21 - currentProgress*motion*.15,depth);
      mesh.scale.set(Math.min(span*width,2.25), Math.min(rise*height,depth === .4 ? .62 : 1.1), depth === .4 ? .5 : .72);
      mesh.rotation.set(.18 + terrainY*motion*.11,side * .46,side * .22);
      bounds.setFromObject(mesh);
      const rockRadius = Math.hypot(
        Math.max(mesh.position.x - bounds.min.x, bounds.max.x - mesh.position.x),
        Math.max(mesh.position.z - bounds.min.z, bounds.max.z - mesh.position.z)
      );
      const dx = mesh.position.x - bottleX, dz = mesh.position.z - bottleZ;
      const distance = Math.hypot(dx, dz);
      const separation = Math.max(0, bottleRadius + rockRadius + .32 - distance);
      mesh.position.x += distance ? dx / distance * separation : side * separation;
      if (distance) mesh.position.z += dz / distance * separation;
      mesh.position.y -= Math.max(0, bounds.max.y - bottomY - .04);
    }
  }
  let terrainPlaced = false;
  let renderWidth = 0, renderHeight = 0, editorialDepth = 0, scrollLift = 0;
  let chapterOffsets = [], firstChapterY = 0, editorialY = 0;
  function measureStory() {
    if (!chapters.length) return;
    firstChapterY = chapters[0].getBoundingClientRect().top + window.scrollY;
    chapterOffsets = chapters.map(chapter => chapter.offsetTop - chapters[0].offsetTop);
    editorialY = editorial.getBoundingClientRect().top + window.scrollY;
  }
  function resize() {
    const {clientWidth: width, clientHeight: height} = mount;
    if (!width || !height) return;
    const displayRatio = window.devicePixelRatio || 1;
    const minRatio = width > 768 && story ? 1.5 : 1;
    const dpr = Math.min(pixelLimit(), Math.max(displayRatio, minRatio), 3840 / width, 2160 / height);
    if (width === renderWidth && height === renderHeight && renderer.getPixelRatio() === dpr) return;
    renderWidth = width;
    renderHeight = height;
    aspect = width / height;
    mobile = width <= 768;
    if (storm) storm.material.uniforms.uIsMobile.value = Number(compact.matches);
    if (renderer.getPixelRatio() !== dpr) renderer.setPixelRatio(dpr);
    bottle.position.x = story && !mobile ? 1.55 : 0;
    project();
    renderer.setSize(width, height, false);
    placeTerrain();
    terrainPlaced = true;
    render();
  }
  const projectedStrike = new T.Vector3();
  function update(now) {
    if (!visible) return;
    const interval = previous ? now - previous : 1000 / 60;
    const seconds = Math.min(.05,interval / 1000);
    const elapsed = T.MathUtils.clamp(seconds * 60, .05, 15);
    previous = now;
    const rate = presets?.value === 'snap' ? .10 : presets?.value === 'drift' ? .045 : .055;
    const weight = reduced.matches ? 1 : 1 - (1 - rate) ** elapsed;
    if (!reduced.matches && pointerId === null) {
      spin += velocity * elapsed;
      velocity *= .89 ** elapsed;
      if (Math.abs(velocity) < .0001) velocity = 0;
    }
    if (orbit && !reduced.matches) orbitAngle += elapsed * .52 / 60;
    if (story && pointerId === null && !reduced.matches) orbitAngle = Math.sin(now * .00028) * .14;
    let reveal = 0, closing = 0, depth = 0, scrolling = false;
    if (chapterOffsets.length) {
      const position = Math.max(0, window.scrollY - firstChapterY);
      const index = chapterOffsets.findLastIndex(offset => offset <= position);
      const start = chapterOffsets[index];
      const next = chapterOffsets[index + 1];
      const targetProgress = index + (next === undefined ? 0 : (position - start) / (next - start));
      if (manualAssembly !== null) {
        if (Math.abs(targetProgress - 3) < .12) manualArrived = true;
        else if (manualArrived && Math.abs(targetProgress - 3) > .3) {
          manualAssembly = null;
          manualArrived = false;
          explode.setAttribute('aria-pressed', 'false');
        }
      }
      const scrollWeight = reduced.matches ? 1 : 1 - (1 - .055) ** elapsed;
      scrolling = Math.abs(currentProgress - targetProgress) > .018;
      currentProgress += (targetProgress - currentProgress) * scrollWeight;
      reveal = smooth(currentProgress - 2);
      closing = smooth(currentProgress - 3);
      const targetDepth = smooth((window.innerHeight * .78 + window.scrollY - editorialY) / window.innerHeight);
      editorialDepth = T.MathUtils.lerp(editorialDepth, targetDepth, scrollWeight);
      depth = editorialDepth;
    }
    const chapter = Math.min(chapterZoom.length - 2, Math.floor(currentProgress));
    const step = smooth(currentProgress - chapter);
    const chapterAngle = story ? T.MathUtils.lerp(chapterYaw[chapter], chapterYaw[chapter + 1], step) : 0;
    const yawOffset = floatingPreview
      ? hoverX * .58 + Math.sin(orbitAngle) * .10
      : orbitAngle + hoverOrbit * (1 - smooth(currentProgress));
    const phase = Number(slider?.value ?? 100) / 50;
    const scrubWeight = slider?.dataset.touched === 'true' ? smooth(currentProgress - 3) * (1 - smooth(currentProgress - 4)) : 0;
    if (story) storm?.setMood(chapter, step, phase, scrubWeight);
    const pitchTarget = basePitch + hoverY * (orbit ? .045 : .08);
    const yawTarget = baseYaw + spin + yawOffset + chapterAngle + hoverX * (orbit ? .08 : .14) + depth * Math.sin(now * .00036) * .26 * Number(!reduced.matches);
    if (story && !reduced.matches) {
      // Semi-implicit Euler in short sub-steps: stiffness 30, damping ratio .78 (a heavy glass body, no wobble).
      if (springYaw === null) springYaw = yawTarget;
      const stiffness = 30, damping = 2 * .78 * Math.sqrt(stiffness);
      let remaining = Math.min(seconds, .1);
      while (remaining > 0) {
        const dt = Math.min(remaining, 1 / 120);
        yawVelocity += ((yawTarget - springYaw) * stiffness - yawVelocity * damping) * dt;
        pitchVelocity += ((pitchTarget - pitch) * stiffness - pitchVelocity * damping) * dt;
        springYaw += yawVelocity * dt;
        pitch += pitchVelocity * dt;
        remaining -= dt;
      }
      bottle.rotation.x = pitch;
      bottle.rotation.y = springYaw;
    } else {
      pitch = T.MathUtils.lerp(pitch, pitchTarget, weight);
      bottle.rotation.x = pitch;
      bottle.rotation.y = T.MathUtils.lerp(bottle.rotation.y, yawTarget, weight);
    }
    terrainX = T.MathUtils.lerp(terrainX, hoverX, weight);
    terrainY = T.MathUtils.lerp(terrainY, hoverY, weight);
    const faceAngle = Math.cos(bottle.rotation.y);
    const faceClarity = T.MathUtils.smoothstep(faceAngle,.06,.29);
    const frontVisible = faceClarity > 0;
    face.material.opacity = faceClarity;
    wordmarkFinish.opacity = faceClarity;
    shoulderSeal.material.opacity = .14 * faceClarity;
    heelSeal.material.opacity = .14 * .48 * faceClarity;
    face.visible = frontVisible;
    wordmark.visible = frontVisible;
    scrollLift = T.MathUtils.lerp(scrollLift, scrolling ? 1 : 0, weight);
    bottle.position.y = reduced.matches ? 0 : Math.sin(now * .0008) * (.03 - .018 * scrollLift) + .038 * scrollLift;

    if (story) {
      const target = manualAssembly === null ? reveal * (1 - closing) : Number(manualAssembly);
      expansion = T.MathUtils.lerp(expansion, target, weight);
      const zoom = T.MathUtils.lerp(chapterZoom[chapter], chapterZoom[chapter + 1], step);
      const targetY = T.MathUtils.lerp(chapterAim[chapter], chapterAim[chapter + 1], step);
      framing = T.MathUtils.lerp(framing, targetY, weight);
      const chamber = smooth(currentProgress - 1) * (1 - smooth(currentProgress - 2));
      const scale = 1 + .17 * chamber + .12 * expansion;
      if (Math.abs(camera.zoom - zoom) > .0001 || Math.abs(projectionScale - scale) > .0001) {
        camera.zoom = T.MathUtils.lerp(camera.zoom, zoom, weight);
        projectionScale = scale;
        project();
      }
      bottle.scale.setScalar(1 - depth * (mobile ? .62 : .25));
      const aimX = mobile ? 0 : 1.55 - .38 * camera.right / camera.zoom;
      const aimY = framing + expansion * .93 - chamber * .14 - (mobile ? .44 * camera.top / camera.zoom : 0);
      camera.position.x = aimX;
      camera.position.y = .32 + aimY;
      camera.lookAt(aimX, aimY, 0);
      cap.position.y = .86 * expansion ** 1.36;
      collar.position.y = .14 * expansion;
      atomizer.position.y = .40 * expansion;

    }
    if (!orbit || !terrainPlaced) {
      placeTerrain();
      terrainPlaced = true;
    }
    if (storm && strikeLight) {
      const paused = reduced.matches || (orbit && document.body.classList.contains('motion-paused'));
      storm.update(seconds, stormEnabled, paused, !scrolling);
      if (storm.strikeId !== strikeId) {
        strikeId = storm.strikeId;
        if (strikeId > 0) {
          strikeOrigin.copy(terrain.cliff.position).add(projectedStrike.set(storm.strikeSide * .95,2.25,1.25));
          strikeLight.position.copy(strikeOrigin);
          renderer.shadowMap.needsUpdate = true;
          if (pebbleMesh && !paused) shockDelay = ledge.distanceTo(strikeOrigin) / 12;
        }
      }
      const flash = storm.flash;
      strikeLight.intensity = flash * (orbit ? 11 : 34);
      terrain.strikeWetness.value = Math.min(1,flash * (orbit ? 5 : 2.5));
      if (strikeId > 0) {
        camera.updateMatrixWorld();
        projectedStrike.copy(strikeOrigin).project(camera);
        storm.material.uniforms.uStrikePos.value.set(projectedStrike.x*.5+.5,projectedStrike.y*.5+.5);
      }
      updateShockwave(seconds,paused,rocks.find(layer => layer.depth === .4 && layer.side === 1)?.mesh);
    }
    shoulderSeal.visible = heelSeal.visible = frontVisible;
    bottle.updateMatrixWorld();
    sealNormal.set(0,0,1).transformDirection(bottle.matrixWorld);
    sealPoint.set(0,.733,.36).applyMatrix4(bottle.matrixWorld);
    sealLight.copy(key.position).sub(sealPoint).normalize();
    const flash = storm?.flash ?? 0;
    const sweep = Math.max(0,sealNormal.dot(sealLight)) ** 6 + flash * .85;
    sealShine.value = T.MathUtils.lerp(sealShine.value,.05 + 1.4 * Math.min(1,sweep),weight);
    moveLiquid(Math.min(elapsed, 6), now, reduced.matches);
    if (story) {
      if (mist) {
        const drift = reduced.matches ? 0 : now * .00016;
        mist.position.set(camera.position.x + Math.sin(drift)*.72 + terrainX*.18, Math.cos(drift)*.055,0);
      }
      footCaustic.position.set(bottle.position.x,-1.695,.44);
      footCaustic.material.uniforms.causticPointer.value.set(terrainX,terrainY);
      footCaustic.material.uniforms.causticFlash.value = Math.min(1, (storm?.flash ?? 0) * 1.6);
      updateCallouts();
      footCaustic.rotation.z = bottle.rotation.y * .17;
      camera.updateMatrixWorld();
      inspectPointer();
    }
    render();
    if (!portal) frame = requestAnimationFrame(update);
  }

  mount.append(renderer.domElement);
  measureStory();
  resize();
  const observer = new ResizeObserver(() => {
    measureStory();
    resize();
  });
  observer.observe(mount);
  if (story) observer.observe(story);
  let inViewport = false;
  function syncVisibility() {
    visible = inViewport && (!portal || (portal.hasAttribute('data-portal-active') && !document.hidden));
    cancelAnimationFrame(frame);
    previous = 0;
    if (visible && !portal) frame = requestAnimationFrame(update);
    else if (!visible) storm?.clearFlash();
  }
  const visibility = new IntersectionObserver(([entry]) => {
    inViewport = entry.isIntersecting && entry.intersectionRatio > 0;
    syncVisibility();
  }, {threshold: [0, .00001]});
  visibility.observe(orbit && !inspectionPreview ? interaction : mount);
  if (portal) {
    document.addEventListener('brand-portal-visibility', syncVisibility, options);
    portal.addEventListener('brand-portal-frame', event => {
      if(visible)update(event.detail.now);
    }, options);
    document.addEventListener('visibilitychange', syncVisibility, options);
    document.addEventListener('studio-motion', syncVisibility, options);
    reduced.addEventListener('change', syncVisibility, options);
  }
  slider?.addEventListener('input', () => {
    slider.dataset.touched = 'true';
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

  if (floatingPreview) {
    interaction.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch' || reduced.matches) return;
      const {left, top, width, height} = interaction.getBoundingClientRect();
      hoverX = T.MathUtils.clamp(2 * (event.clientX-left) / Math.max(1,width) - 1, -1, 1);
      hoverY = T.MathUtils.clamp(2 * (event.clientY-top) / Math.max(1,height) - 1, -1, 1);
    }, options);
    interaction.addEventListener('pointerleave', () => { hoverX = hoverY = 0; }, options);
    interaction.addEventListener('pointercancel', () => { hoverX = hoverY = 0; }, options);
  }

  if (story) {
    window.addEventListener('pointermove', event => {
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
      } else if (event.pointerType !== 'touch') {
        inspectionPointer.set(2 * event.clientX / innerWidth - 1,1 - 2 * event.clientY / innerHeight);
        needsPick = !event.target.closest?.('a,button,summary,input,select');
        if (!needsPick && !selectedPart) showInspection(undefined);
        if (reduced.matches) return;
        hoverX = T.MathUtils.clamp(2 * event.clientX / window.innerWidth - 1, -1, 1);
        hoverY = T.MathUtils.clamp(2 * event.clientY / window.innerHeight - 1, -1, 1);
        const artworkStart = window.innerWidth * .48;
        hoverOrbit = needsPick && event.clientX > artworkStart && !mobile
          ? (2 * (event.clientX - artworkStart) / (window.innerWidth - artworkStart) - 1) * Math.PI
          : 0;
      }
    }, options);
    document.documentElement.addEventListener('pointerleave', () => {
      hoverX = hoverY = hoverOrbit = 0;
      needsPick = false;
      if (!selectedPart) showInspection(undefined);
    }, options);
    window.addEventListener('pointerdown', event => {
      if (event.button !== 0 || pointerId !== null || event.target.closest?.('a,button,input,select,label,summary')) return;
      pointerId = event.pointerId;
      dragX = event.clientX;
      lastDrag = event.timeStamp;
      dragVelocity = velocity = 0;
      dragged = false;
      if (!selectedPart) showInspection(undefined);
      story.classList.add('is-dragging');
    }, options);
    function endDrag(event) {
      if (event.pointerId !== pointerId) return;
      velocity = dragged && event.type === 'pointerup' && event.timeStamp - lastDrag < 90
        ? dragVelocity : 0;
      pointerId = null;
      story.classList.remove('is-dragging');
      hoverX = hoverY = hoverOrbit = 0;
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
    collarBrush?.dispose();
    normal.dispose();
    for (const map of Object.values(sealMaps)) map.dispose();
    for (const {mesh} of rocks) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    terrain?.bump.dispose();
    terrain?.cliff.geometry.dispose();
    terrain?.cliff.material.dispose();
    strikeLight?.shadow.dispose();
    pebbleMesh?.geometry.dispose();
    pebbleMesh?.material.dispose();
    for (const object of [mist,silk,footCaustic]) {
      object?.geometry.dispose();
      object?.material.dispose();
    }
    if (inspectionCaption) inspectionCaption.hidden = true;
    dust?.geometry.dispose();
    dust?.material.dispose();
    dustTexture?.dispose();
    storm?.clearFlash();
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
