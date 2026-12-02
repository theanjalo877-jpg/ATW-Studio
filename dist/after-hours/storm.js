function createLuxuryStorm(T, rimLight, preview) {
  const scene = new T.Scene();
  const uniforms = {
    uTime: {value: 0},
    uFlash: {value: 0},
    uStrikePos: {value: new T.Vector2(.65, .72)},
    uBolt: {value: 0},
    uSeed: {value: 0},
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
      uniform float uTime, uFlash, uIsMobile, uBolt, uSeed;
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
      float arc(vec2 p, vec2 origin, vec2 step, float seed) {
        float d = 1.0;
        vec2 a = origin;
        for (int i=1; i<=5; i++) {
          float k = float(i);
          vec2 b = origin + k*step + vec2((hash(vec2(k,seed))-.5)*.043, 0.0);
          vec2 ab = b - a;
          d = min(d, length(p-a-ab*clamp(dot(p-a,ab)/dot(ab,ab),0.0,1.0)));
          a = b;
        }
        return d;
      }
      void main() {
        vec2 uv = vUv * vec2(2.2, 1.4);
        float drift = fbm(uv + vec2(uTime * .025, -uTime * .01));
        float detail = fbm(uv * 2.4 - vec2(uTime * .04, 0.0));
        float cloud = smoothstep(.31, .69, drift * .63 + detail * .37);
        float edge = smoothstep(0.0, .25, vUv.x) * (1.0 - smoothstep(.75, 1.0, vUv.x))
                   * smoothstep(0.0, .22, vUv.y) * (1.0 - smoothstep(.78, 1.0, vUv.y));
        edge *= 1.0 - smoothstep(.20, .69, length((vUv-.5)*vec2(.94,1.05)));
        float glow = exp(-distance(vUv, uStrikePos) * 3.4) * uFlash * (.45 + cloud * 1.15);
        float bolt = 0.0;
        if (uBolt * uFlash > .015) {
          vec2 start = uStrikePos + vec2(-.035,.105);
          float trunk = arc(vUv,start,vec2(.014,-.039),uSeed);
          float branch = arc(vUv,start+vec2(.027,-.078),vec2(-.017,-.019),uSeed+1.0);
          float core = 1.0 - smoothstep(.0009,.0034,min(trunk,branch));
          bolt = (core*.8 + exp(-36.0*trunk)*.23) * uBolt * uFlash;
        }
        vec3 color = mix(vec3(.076,.083,.097), vec3(.68,.81,.97), clamp(glow*.84 + bolt,0.0,1.0));
        gl_FragColor = vec4(color, clamp((cloud*.27 + glow*.63 + bolt) * edge,0.0,.82));
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  let nextStrike = 2.5;
  let age = -1;
  let cooldown = 0;

  function triggerStrike(hover = false) {
    if (age >= 0 || (hover && cooldown > 0)) return;
    cooldown = 2.5;
    uniforms.uBolt.value = hover || Math.random() < .38 ? 1 : 0;
    uniforms.uSeed.value = Math.random() * 91;
    age = 0;
    nextStrike = 8 + Math.random() * 8;
    uniforms.uStrikePos.value.set((preview ? .32 : .46) + Math.random() * .34, .57 + Math.random() * .18);
  }

  function update(dt, elapsed, enabled, reduced) {
    uniforms.uTime.value = reduced ? 0 : elapsed;
    cooldown = Math.max(0, cooldown - dt);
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
