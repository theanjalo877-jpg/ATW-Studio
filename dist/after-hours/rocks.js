function basaltLandscape(T, preview) {
  function hash(x, y, z) {
    const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
    return n - Math.floor(n);
  }
  function noise(x, y, z) {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
    const smooth = t => t * t * (3 - 2 * t);
    const mix = T.MathUtils.lerp;
    const a = smooth(x - i), b = smooth(y - j), c = smooth(z - k);
    const plane = q => mix(mix(hash(i,j,q),hash(i+1,j,q),a),mix(hash(i,j+1,q),hash(i+1,j+1,q),a),b);
    return mix(plane(k), plane(k+1), c);
  }
  function ridges(x, y, z) {
    let result = 0, weight = .57;
    for (let octave = 0; octave < 5; octave++) {
      const ridge = 1 - Math.abs(2 * noise(x,y,z) - 1);
      result += weight * ridge * ridge;
      weight *= .52 * (.55 + .45 * ridge);
      x *= 2.17;
      y *= 2.11;
      z *= 2.13;
    }
    return result;
  }
  const size = preview ? 256 : 512;
  const strikeWetness = {value:0};
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size * Math.PI * 2, v = y / size * Math.PI * 2;
      const px = (3 + Math.cos(v)) * Math.cos(u);
      const py = (3 + Math.cos(v)) * Math.sin(u);
      const pz = 3 * Math.sin(v);
      const strata = ridges(px,py,pz);
      const seams = Math.abs(2 * noise(px*7,py*7,pz*7) - 1);
      const grain = noise(px*19,py*19,pz*19);
      const minerals = Math.max(0,grain - .52) * .9;
      const chips = Math.min(1,seams * 7);
      const height = .40 * strata + .26 * chips + .22 * grain + minerals;
      const offset = (y * size + x) * 4;
      pixels.fill(Math.round(Math.min(1,height) * 255), offset, offset + 3);
      pixels[offset + 3] = 255;
    }
  }
  const bump = new T.DataTexture(pixels,size,size);
  bump.wrapS = bump.wrapT = T.RepeatWrapping;
  bump.repeat.set(3, 2);
  bump.magFilter = T.LinearFilter;
  bump.minFilter = T.LinearMipmapLinearFilter;
  bump.generateMipmaps = true;
  bump.needsUpdate = true;

  function sculpt(seed, foreground, distant, cliff = false) {
    // Five ridged octaves use a denser mesh than the engine's linear detail scale.
    const detail = 5;
    const geometry = new T.DodecahedronGeometry(1, detail * (preview ? 1 : foreground || distant ? 2 : 4));
    const points = geometry.attributes.position;
    const normals = geometry.attributes.normal;
    const colors = new Float32Array(points.count * 3);
    const dark = new T.Color(foreground ? 0x8993a4 : 0xabb5c4);
    const ash = new T.Color(distant ? 0xc3c7d0 : 0xffffff);
    const color = new T.Color();
    function surface(p, target) {
      const {x,y,z} = p;
      const folds = ridges(x * 2.2 + seed,y * 2.7,z * 2.3);
      const spurs = cliff ? .20 * Math.sin(x * 10 + y * 2) ** 4 : 0;
      const radius = .8 + folds * .72 + noise(x*3+seed,y*3,z*3)*.36 + spurs;
      const shelf = 1 - .15 * Math.max(0,y);
      const rise = y * radius;
      const strata = Math.sin(rise * 13 + x * 2 + z * 1.5);
      const cleavage = .045 * Math.tanh(strata * 3);
      return target.set(x * (radius + cleavage) * shelf + y * .16,
        rise - .24 * Math.max(0, rise - .55), z * (radius + cleavage));
    }
    const point = new T.Vector3(), tangent = new T.Vector3(), bitangent = new T.Vector3();
    const samples = [new T.Vector3(),new T.Vector3(),new T.Vector3(),new T.Vector3()];
    const normal = new T.Vector3(), tangentSlope = new T.Vector3(), bitangentSlope = new T.Vector3();
    const axis = new T.Vector3(0,1,0), pole = new T.Vector3(1,0,0);
    for (let i = 0; i < points.count; i++) {
      point.fromBufferAttribute(points,i).normalize();
      tangent.crossVectors(Math.abs(point.y) > .93 ? pole : axis,point).normalize();
      bitangent.crossVectors(point,tangent);
      surface(samples[0].copy(point).addScaledVector(tangent,.002).normalize(),samples[0]);
      surface(samples[1].copy(point).addScaledVector(tangent,-.002).normalize(),samples[1]);
      surface(samples[2].copy(point).addScaledVector(bitangent,.002).normalize(),samples[2]);
      surface(samples[3].copy(point).addScaledVector(bitangent,-.002).normalize(),samples[3]);
      normal.crossVectors(tangentSlope.subVectors(samples[0],samples[1]),bitangentSlope.subVectors(samples[2],samples[3])).normalize();
      const grain = ridges(point.x*5+seed,point.y*5,point.z*5);
      color.copy(dark).lerp(ash,grain * (foreground ? .12 : .76)).toArray(colors,i*3);
      surface(point,point);
      points.setXYZ(i,point.x,point.y,point.z);
      normals.setXYZ(i,normal.x,normal.y,normal.z);
    }
    geometry.setAttribute('color',new T.BufferAttribute(colors,3));
    const material = new T.MeshStandardMaterial({
      vertexColors:true, color:0x090b0e, bumpMap:bump, bumpScale:.14,
      roughness:.74, metalness:.06, envMapIntensity:.48, side:T.FrontSide, transparent:false,
    });
    material.onBeforeCompile = shader => {
      shader.uniforms.strikeWetness = strikeWetness;
      shader.vertexShader = 'varying vec3 basaltPoint; varying float basaltRise;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        basaltPoint = position;
        basaltRise = normal.y;
      `);
      shader.fragmentShader = 'uniform float strikeWetness; varying vec3 basaltPoint; varying float basaltRise;\n' + shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        vec3 p = basaltPoint;
        float crevice = abs(sin(17.0*p.y + 6.0*sin(8.0*p.x + 7.0*p.z)));
        float wet = smoothstep(.18,.72,basaltRise) * smoothstep(.16,.7,crevice);
        roughnessFactor = mix(.74,.32,wet * strikeWetness);
      `);
    };
    return new T.Mesh(geometry,material);
  }
  const layers = [
    {depth:.4, parallax:.14, edge:.54, floor:.98, height:.44, width:.24},
    {depth:2.2, parallax:.29, edge:.96, floor:1.15, height:.59, width:.31},
  ];
  const rocks = layers.flatMap((layer,index) => [-1,1].map(side => ({
    ...layer, side, mesh:sculpt(index*18 + (side < 0 ? 12 : 45),index===1,false),
  })));
  const cliff = sculpt(43,false,true,true);
  cliff.position.set(preview ? .95 : 2.6, -.25, -3);
  cliff.scale.set(preview ? 3.3 : 2.9, 2.55, .84);
  cliff.castShadow = cliff.receiveShadow = true;
  return {rocks,bump,cliff,strikeWetness};
}
