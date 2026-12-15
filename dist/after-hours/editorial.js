// © 2026 Anjalo Theophine Wilson · All Rights Reserved
// ATW. opening monogram: a milled, extruded mark that swings into focus and dissolves through a focal vignette.
// It never captures input, so scrolling and pointer interaction stay live underneath it.
function atwMonogram(theme) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !document.body) return;
  const looks = {
    obsidian: {face: ['#2a3448', '#090c13', '#1f3352'], edge: ['#3f80d6', '#cfe6ff', '#2a62b8'], shine: 'rgba(150,196,255,.85)', void: '#040609', depth: '#03050a'},
    titanium: {face: ['#a7b0b6', '#6d777d', '#c9d0d4'], edge: ['#8a6a3c', '#f3d9a6', '#b58a4e'], shine: 'rgba(255,240,214,.9)', void: '#0a0908', depth: '#2a2a2a'},
  };
  const look = looks[theme];
  const id = 'atw-mono-' + theme;
  const stripes = theme === 'titanium'
    ? `<pattern id="${id}-grain" width="3" height="400" patternUnits="userSpaceOnUse"><rect width="3" height="400" fill="url(#${id}-face)"/><rect width="1" height="400" fill="rgba(255,255,255,.07)"/></pattern>`
    : `<pattern id="${id}-grain" width="400" height="400" patternUnits="userSpaceOnUse"><rect width="400" height="400" fill="url(#${id}-face)"/></pattern>`;
  const word = (fill, stroke, width) => `<text x="300" y="162" text-anchor="middle" font-family="'Cormorant Garamond','Playfair Display',Georgia,serif" font-weight="600" font-size="168" letter-spacing="-6" fill="${fill}" stroke="${stroke}" stroke-width="${width}" paint-order="stroke">ATW.</text>`;
  const layers = Array.from({length: 9}, (_, i) =>
    `<svg class="atw-mono-slice" viewBox="0 0 600 220" style="transform:translateZ(${-i * 2.2}px)">${word(look.depth, look.depth, 2)}</svg>`).join('');
  const shell = document.createElement('div');
  shell.className = 'atw-monogram';
  shell.setAttribute('aria-hidden', 'true');
  shell.innerHTML = `<div class="atw-mono-stage"><div class="atw-mono-solid">${layers}
    <svg class="atw-mono-face" viewBox="0 0 600 220"><defs>
      <linearGradient id="${id}-face" x1="0" y1="0" x2="0" y2="1">${look.face.map((c, i) => `<stop offset="${i / 2}" stop-color="${c}"/>`).join('')}</linearGradient>
      <linearGradient id="${id}-edge" x1="0" y1="0" x2="1" y2="1">${look.edge.map((c, i) => `<stop offset="${i / 2}" stop-color="${c}"/>`).join('')}</linearGradient>
      <linearGradient id="${id}-shine" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${look.shine}" stop-opacity="0"/><stop offset=".5" stop-color="${look.shine}"/><stop offset="1" stop-color="${look.shine}" stop-opacity="0"/></linearGradient>
      ${stripes}
      <clipPath id="${id}-clip">${word('#000', 'none', 0)}</clipPath>
    </defs>${word(`url(#${id}-grain)`, `url(#${id}-edge)`, theme === 'obsidian' ? 3.4 : 2.4)}
    <g clip-path="url(#${id}-clip)"><rect class="atw-mono-sweep" x="-260" y="0" width="200" height="220" fill="url(#${id}-shine)" transform="skewX(-18)"/></g></svg>
  </div></div>`;
  const style = document.createElement('style');
  style.textContent = `.atw-monogram{position:fixed;inset:0;z-index:2147482000;pointer-events:none;display:grid;place-items:center;
      background:radial-gradient(ellipse at 50% 50%,${look.void}e6 0%,${look.void} 70%);perspective:900px}
    .atw-mono-stage{width:min(62vw,640px);aspect-ratio:600/220;transform-style:preserve-3d}
    .atw-mono-solid{position:relative;width:100%;height:100%;transform-style:preserve-3d}
    .atw-mono-solid svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
    .atw-mono-face{filter:drop-shadow(0 18px 30px rgba(0,0,0,.55))${theme === 'obsidian' ? ' drop-shadow(0 0 18px rgba(80,140,230,.35))' : ''}}
    @media (max-width:768px){.atw-mono-stage{width:74vw}}`;
  document.head.append(style);
  document.body.append(shell);
  const solid = shell.querySelector('.atw-mono-solid');
  const sweep = shell.querySelector('.atw-mono-sweep');
  const curve = 'cubic-bezier(.16,1,.3,1)';
  solid.style.opacity = '0';
  // Start on the first painted frame, so the reveal is seen even while the 3D scene is still compiling.
  ATWOptics.request(() => ATWOptics.request(() => play()));
  function play() {
  solid.animate([
    {transform: 'translateZ(-160px) rotateX(24deg) rotateY(-34deg)', opacity: 0, filter: 'blur(8px)'},
    {transform: 'translateZ(0) rotateX(0) rotateY(-6deg)', opacity: 1, filter: 'blur(0)', offset: .62},
    {transform: 'translateZ(40px) rotateX(0) rotateY(4deg)', opacity: 1, filter: 'blur(0)'},
  ], {duration: 980, easing: curve, fill: 'forwards'});
  sweep.animate([{transform: 'skewX(-18deg) translateX(0)'}, {transform: 'skewX(-18deg) translateX(980px)'}],
    {duration: 560, delay: 380, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'forwards'});
  const exit = shell.animate([
    {opacity: 1, maskImage: 'radial-gradient(circle at 50% 50%,#000 100%,#000 100%)', WebkitMaskImage: 'radial-gradient(circle at 50% 50%,#000 100%,#000 100%)'},
    {opacity: 0, maskImage: 'radial-gradient(circle at 50% 50%,transparent 60%,#000 100%)', WebkitMaskImage: 'radial-gradient(circle at 50% 50%,transparent 60%,#000 100%)', filter: 'blur(6px)'},
  ], {duration: 440, delay: 940, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards'});
  exit.finished.then(() => { shell.remove(); style.remove(); }, () => shell.remove());
  setTimeout(() => { shell.remove(); style.remove(); }, 1500);
  }
}
atwMonogram('obsidian');
{
  const timeline = document.querySelector('[data-fragrance-phase]');
  const stops = [...document.querySelectorAll('[data-phase-stop]')];
  const display = document.querySelector('.fragrance-display');
  const copy = document.querySelector('.phase-copy');
  const chapters = [
    {label: '18:00 Last Light', text: 'Saffron warms blood orange and labdanum in the last light.', halo: [22, 31, 43]},
    {label: '00:00 Midnight', text: 'Black cardamom, smoked iris and aged oud settle into the stillness of midnight.', halo: [14, 21, 34]},
    {label: '06:00 First Train', text: 'Bergamot, white tea and rain-cooled cedar linger as the city wakes.', halo: [27, 38, 52]},
  ];
  function updateTimeline() {
    const phase = Number(timeline.value) / 50;
    const i = Math.min(1, Math.floor(phase));
    const t = phase - i;
    display.style.setProperty('--halo', chapters[i].halo.map((v, c) => Math.round(v + (chapters[i + 1].halo[c] - v) * t)).join(','));
    const active = Math.round(phase);
    if (copy.textContent !== chapters[active].text) copy.textContent = chapters[active].text;
    timeline.setAttribute('aria-valuetext', chapters[active].label + ', ' + timeline.value + '%');
    stops.forEach((stop, index) => stop.setAttribute('aria-pressed', String(index === active)));
  }
  timeline.addEventListener('input', updateTimeline);
  stops.forEach(stop => stop.addEventListener('click', () => {
    timeline.value = stop.dataset.phaseStop;
    timeline.dispatchEvent(new Event('input', {bubbles: true}));
  }));
  updateTimeline();
}
const storyRoot = document.querySelector('[data-fragrance-story]');
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
if ('IntersectionObserver' in window) {
  const hero = storyRoot.querySelector('[data-chapter="orbit"]');
  new IntersectionObserver(([entry]) => {
    storyRoot.classList.toggle('past-hero', !entry.isIntersecting);
  }).observe(hero);

  if (!motionPreference.matches) {
    for (const heading of document.querySelectorAll('.fragrance-page h2')) {
      const label = heading.textContent.trim();
      const letters = document.createDocumentFragment();
      let i = 0;
      for (const text of label.split(/\s+/)) {
        if (i) letters.append(' ');
        const word = document.createElement('span');
        word.className = 'metal-word';
        word.setAttribute('aria-hidden', 'true');
        for (const letter of text) {
          const glyph = document.createElement('span');
          glyph.className = 'char';
          glyph.style.setProperty('--i', i++);
          glyph.textContent = letter;
          word.append(glyph);
        }
        letters.append(word);
      }
      heading.setAttribute('aria-label', label);
      heading.replaceChildren(letters);
    }
    for (const heading of document.querySelectorAll('.fragrance-page :is(h1,h2)')) {
      heading.addEventListener('pointerenter', event => {
        if (event.pointerType === 'touch' || motionPreference.matches) return;
        const surfaces = heading.querySelectorAll('.script-wordmark, .char');
        surfaces.forEach((surface, index) => surface.animate([
          {filter: 'brightness(1)', textShadow: '0 0 0 transparent'},
          {filter: 'brightness(1.30)', textShadow: '0 0 .18em #b9dbff80'},
          {filter: 'brightness(1)', textShadow: '0 0 0 transparent'},
        ], {duration: 2600, delay: index * 125, easing: 'ease-in-out'}));
      });
    }
    const reveal = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const inView = entry.isIntersecting && entry.intersectionRatio > 0;
        entry.target.classList.toggle('in-view', inView);
        if (inView) entry.target.classList.add('revealed');
      }
    }, {threshold: [0, .15]});
    document.querySelector('.fragrance-page').classList.add('has-reveals');
    document.querySelectorAll('.sequence-copy, .fragrance-chapter').forEach(spread => reveal.observe(spread));
  }
}

function startFlacon() {
  loadPortfolioThree().then(() => {
    mountFragrancePreview(document.querySelector('.fragrance-preview'));
    storyRoot.dataset.live = '';
    document.querySelector('.fragrance-controls').hidden = false;
  }).catch(() => {});
}
// Give the poster and heading a paint before allocating WebGL resources.
ATWOptics.request(() => setTimeout(startFlacon, 0));
