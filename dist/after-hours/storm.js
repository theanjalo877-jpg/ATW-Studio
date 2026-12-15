// © 2026 Anjalo Theophine Wilson · All Rights Reserved
function createLuxuryStorm(T, rimLight, preview, lightTarget = document.documentElement) {
  const scene = new T.Scene();
  const uniforms = {
    uTime: {value: 0},
    uSky: {value: new T.Color(0x040609)},
    uHorizon: {value: new T.Color(0x160d08)},
    uClouds: {value: .20},
    uSpeed: {value: .34},
    uPreview: {value: Number(preview)},
    uFlash: {value: 0},
    uStrikePos3D: {value: new T.Vector3()},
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
      uniform float uTime, uFlash, uIsMobile, uBolt, uSeed, uClouds, uPreview;
      uniform vec3 uSky, uHorizon;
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
        float air = clamp((cloud*uClouds + glow*.63 + bolt) * edge,0.0,.82);
        float horizon = exp(-dot((vUv-vec2(.68,.22))*vec2(1.5,2.3),(vUv-vec2(.68,.22))*vec2(1.5,2.3)));
        vec3 sky = mix(uSky, uHorizon, horizon);
        float bleed = uFlash * (.23 + .44 * exp(-distance(vUv,uStrikePos)*1.35));
        vec3 flashSky = vec3(.28,.43,.70) * bleed * (.28 + cloud * .72);
        vec3 atmosphere = mix(sky, color * color, air) + flashSky + vec3(.62,.77,.98)*bolt*.50;
        gl_FragColor = uPreview > .5 ? vec4(color,air) : vec4(atmosphere,1.0);
        if (uPreview < .5) {
          #include <colorspace_fragment>
        }
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  let nextStrike = 2.5;
  let age = -1;
  let cooldown = 0;
  let vaporTime = 0;
  const moods = [
    [0x040609, 0x160d08, .16, .26, 0],
    [0x040609, 0x060910, .18, .20, 0],
    [0x040609, 0x080e17, .40, .95, 1],
    [0x040609, 0x070a0f, .21, .46, .16],
    [0x060910, 0x0d1826, .23, .30, 0],
    [0x040609, 0x101826, .16, .24, 0],
  ].map(([sky, horizon, ...settings]) => [new T.Color(sky), new T.Color(horizon), ...settings]);
  const trilogy = [moods[0], moods[2], moods[4]];
  let lightning = preview ? 1 : .32;
  const scrubSky = new T.Color(), scrubHorizon = new T.Color();

  function setMood(index, blend, phase, influence) {
    const from = moods[index], to = moods[Math.min(index + 1, moods.length - 1)];
    const a = Math.min(1, Math.floor(phase));
    const mix = T.MathUtils.lerp;
    uniforms.uSky.value.copy(from[0]).lerp(to[0], blend);
    uniforms.uHorizon.value.copy(from[1]).lerp(to[1], blend);
    if (influence > 0) {
      const sky = scrubSky.copy(trilogy[a][0]).lerp(trilogy[a+1][0],phase-a);
      const horizon = scrubHorizon.copy(trilogy[a][1]).lerp(trilogy[a+1][1],phase-a);
      uniforms.uSky.value.lerp(sky,influence);
      uniforms.uHorizon.value.lerp(horizon,influence);
    }
    const channel = i => mix(mix(from[i],to[i],blend),mix(trilogy[a][i],trilogy[a+1][i],phase-a),influence);
    uniforms.uClouds.value = channel(2);
    uniforms.uSpeed.value = channel(3);
    const strength = channel(4);
    if (lightning < .45 && strength >= .45 && age < 0) nextStrike = Math.min(nextStrike, .38);
    lightning = Math.max(.32,strength);
  }

  let strikeId = 0, strikeSide = 1;
  function triggerStrike(hover = false) {
    if (age >= 0 || (hover && cooldown > 0)) return;
    cooldown = 2.5;
    strikeId++;
    strikeSide *= -1;
    uniforms.uBolt.value = preview ? 0 : 1;
    uniforms.uSeed.value = Math.random() * 91;
    age = 0;
    nextStrike = 8 + Math.random() * 8;
    uniforms.uStrikePos.value.set((preview ? .32 : .46) + Math.random() * .34, .57 + Math.random() * .18);
  }

  let lastFlash, flashEnvelope = 0;
  function publishFlash(envelope) {
    const value = T.MathUtils.clamp(envelope,0,1).toFixed(3);
    if (value === lastFlash && envelope === 0) return;
    lastFlash = value;
    lightTarget.style.setProperty('--lightning-flash', value);
    lightTarget.style.setProperty('--lightning-sweep', `${100 * (1 - Math.min(1,Math.max(0,age/.36)))}%`);
  }

  function clearFlash() {
    uniforms.uFlash.value = 0;
    flashEnvelope = 0;
    rimLight.intensity = 1.02;
    publishFlash(0);
  }

  function update(dt, enabled, reduced, allowNewStrike = true) {
    if (!reduced) vaporTime += dt * uniforms.uSpeed.value;
    uniforms.uTime.value = vaporTime;
    cooldown = Math.max(0, cooldown - dt);
    let flash = 0;
    if (enabled && !reduced && lightning > .02) {
      if (allowNewStrike) {
        nextStrike -= dt;
        if (nextStrike <= 0) triggerStrike();
      }
      if (age >= 0) {
        age += Math.min(dt, .052);
        const leader = Math.max(0, 1 - Math.abs(age - .052) / .052);
        const returnStroke = Math.max(0, 1 - Math.abs(age - .172) / .052);
        const afterglow = age > .172 ? .16 * Math.exp(-(age - .172) * 13) : 0;
        flash = preview ? Math.sin(Math.PI * Math.min(1, age / .42)) ** 2 * .72 :
          leader * .68 + returnStroke * .49 + afterglow;
        if (age >= .64) age = -1;
      }
    } else {
      age = -1;
    }
    flash *= lightning * (preview ? .38 : 1);
    uniforms.uFlash.value = preview ? 0 : flash;
    flashEnvelope = flash;
    rimLight.intensity = 1.02 + flash * (preview ? .48 : 1.2);
    if (!preview) publishFlash(flash * .30);
  }
  return {scene, geometry, material, update, triggerStrike, setMood, clearFlash,
    get flash() { return flashEnvelope; }, get strikeId() { return strikeId; }, get strikeSide() { return strikeSide; }};
}
