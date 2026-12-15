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
atwMonogram('titanium');
(() => {
  const display = document.querySelector('.editorial-display');
  const slides = [...display.querySelectorAll('.oled-slide')];
  const indicators = [...display.querySelectorAll('.oled-progress button')];
  const title = display.querySelector('.oled-title');
  const autoplay = display.querySelector('.oled-autoplay');
  const announcement = display.querySelector('.oled-announcement');
  const fullscreen = document.querySelector('.editorial-fullscreen');
  const detail = fullscreen.querySelector('.inspection-photo-area');
  const image = detail.querySelector('img');
  const zoom = fullscreen.querySelector('.inspection-zoom');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const duration = 4500;
  let index = 0, elapsed = 0, last = 0, frame = 0;
  let visible = false, hovering = false, paused = reduced.matches;

  function refreshButton() {
    autoplay.textContent = paused ? '▶' : 'Ⅱ';
    autoplay.setAttribute('aria-label', paused ? 'Play slideshow' : 'Pause slideshow');
  }

  function progress() {
    indicators[index].style.setProperty('--fill', elapsed / duration);
  }

  function select(next, announce = true) {
    index = (next + slides.length) % slides.length;
    elapsed = last = 0;
    slides.forEach((slide, i) => {
      slide.classList.toggle('is-current', i === index);
      slide.setAttribute('aria-hidden', String(i !== index));
      indicators[i].style.setProperty('--fill', i < index ? 1 : 0);
      if (i === index) indicators[i].setAttribute('aria-current', 'true');
      else indicators[i].removeAttribute('aria-current');
    });
    title.textContent = slides[index].dataset.title;
    if (announce) announcement.textContent = title.textContent;
    sync();
  }

  function clock(now) {
    if (last) elapsed += now - last;
    last = now;
    if (elapsed >= duration) select(index + 1, false);
    else {
      progress();
      frame = ATWOptics.request(clock);
    }
  }

  function sync() {
    ATWOptics.cancel(frame);
    frame = last = 0;
    const focused = display.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
    if (visible && !document.hidden && !paused && !hovering && !focused && !fullscreen.open) {
      frame = ATWOptics.request(clock);
    }
  }

  function setZoom(native) {
    fullscreen.classList.toggle('is-native', native);
    zoom.setAttribute('aria-pressed', String(native));
    zoom.textContent = native ? 'Fit to screen' : 'Loupe · 100%';
    if (native) {
      const [x, y] = slides[index].dataset.focus.split(' ').map(Number);
      detail.scrollLeft = image.offsetWidth * x / 100 - detail.clientWidth / 2;
      detail.scrollTop = image.offsetHeight * y / 100 - detail.clientHeight / 2;
      detail.focus({preventScroll:true});
    }
  }

  display.querySelector('.oled-prev').addEventListener('click', () => select(index - 1));
  display.querySelector('.oled-next').addEventListener('click', () => select(index + 1));
  indicators.forEach((button, i) => button.addEventListener('click', () => select(i)));
  autoplay.addEventListener('click', () => { paused = !paused; refreshButton(); sync(); });
  display.addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    select(index + (event.key === 'ArrowLeft' ? -1 : 1));
  });
  display.addEventListener('pointerenter', event => { hovering = event.pointerType === 'mouse'; sync(); });
  display.addEventListener('pointerleave', () => { hovering = false; sync(); });
  display.addEventListener('focusin', sync);
  display.addEventListener('focusout', () => queueMicrotask(sync));
  display.querySelector('.oled-expand').addEventListener('click', () => {
    const slide = slides[index];
    image.src = slide.src;
    image.alt = slide.alt;
    fullscreen.showModal();
    setZoom(false);
    sync();
  });
  zoom.addEventListener('click', () => setZoom(!fullscreen.classList.contains('is-native')));
  fullscreen.querySelector('.inspection-close').addEventListener('click', () => fullscreen.close());
  fullscreen.addEventListener('close', sync);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(display);
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', () => { paused = reduced.matches; refreshButton(); sync(); });
  refreshButton();
})();
