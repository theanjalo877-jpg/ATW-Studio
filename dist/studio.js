const stage = document.querySelector('#intro');
const replay = document.querySelector('#replay');
const motion = document.querySelector('#motion');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let paused = false;
const canAnimate = () => !paused && !reduced.matches;

{
  const header = document.querySelector('.top');
  const words = [...header.querySelectorAll('.nav-wave')];
  function fitWave() {
    const boxes = words.map(word => word.getBoundingClientRect());
    const offsets = [0];
    for (let i = 1; i < boxes.length; i++) {
      const gap = boxes[i].left - boxes[i - 1].right;
      offsets.push(offsets[i - 1] + boxes[i - 1].width + (gap >= 0 ? gap : 24));
    }
    const width = offsets.at(-1) + boxes.at(-1).width + 100;
    header.style.setProperty('--wave-width', width + 'px');
    words.forEach((word, i) => word.style.setProperty('--wave-offset', offsets[i] + 'px'));
    header.dataset.waveReady = '';
  }
  const observer = new ResizeObserver(fitWave);
  observer.observe(header);
  words.forEach(word => observer.observe(word));
}

if (document.querySelector('.closing-wordmark')) {
  const wordmark = document.querySelector('.closing-wordmark');
  const mark = wordmark.querySelector('strong');
  const letter = document.createRange();
  letter.setStart(mark.firstChild, 1);
  letter.setEnd(mark.firstChild, 2);
  function centerStudio() {
    const word = mark.getBoundingClientRect();
    const t = letter.getBoundingClientRect();
    wordmark.style.setProperty('--studio-offset', ((t.left + t.right - word.left - word.right) / 2) + 'px');
  }
  new ResizeObserver(centerStudio).observe(mark);
  document.fonts.ready.then(centerStudio);
}

if (stage) {
  const video = stage.querySelector('.stage-video');
  const nameLetters = [...stage.querySelectorAll('.office-name > span')].flatMap(word => {
    const letters = Array.from(word.textContent, character => {
      const letter = document.createElement('i');
      letter.textContent = character;
      return letter;
    });
    word.replaceChildren(...letters);
    return letters;
  });
  const mode = stage.querySelector('#desk-mode');
  const desk = stage.querySelector('.office-shot');
  const hotspots = desk.querySelector('.desk-hotspots');
  const points = [...hotspots.querySelectorAll('a')];
  const touchLayout = matchMedia('(hover: none), (max-width: 700px)');
  function placeHotspots() {
    const parent = touchLayout.matches ? stage : desk;
    if (hotspots.parentElement !== parent) parent.append(hotspots);
  }
  hotspots.hidden = false;
  hotspots.inert = true;
  placeHotspots();
  touchLayout.addEventListener('change', placeHotspots);
  let pinnedPhase;
  mode.hidden = false;
  function setPhase(phase) {
    stage.dataset.phase = phase;
    mode.setAttribute('aria-pressed', String(phase === 'night'));
    const showHotspots = Boolean(stage.dataset.introComplete) || pinnedPhase === 'night';
    hotspots.inert = !showHotspots;
    stage.toggleAttribute('data-hotspots-visible', showHotspots);
  }

  function pinPhase(phase) {
    pinnedPhase = stage.dataset.manualPhase = phase;
    delete stage.dataset.introComplete;
    stopTracking();
    video.pause();
    video.classList.remove('is-playing');
    nameLetters.forEach(letter => letter.style.setProperty('--name-reveal', '1'));
    stage.style.setProperty('--lamp-level', '1');
    setPhase(phase);
    updateControls();
  }

  function lightDesk(event) {
    if (event.pointerType === 'touch' || !stage.hasAttribute('data-hotspots-visible')) return;
    const rect = desk.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    desk.style.setProperty('--lamp-x', (100 * x) + '%');
    desk.style.setProperty('--lamp-y', (100 * y) + '%');
    desk.dataset.lit = '';
    for (const point of points) {
      const box = point.getBoundingClientRect();
      const distance = Math.hypot(event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2);
      point.classList.toggle('is-lit', distance < Math.max(90, rect.width * .115));
    }
  }

  stage.addEventListener('pointermove', lightDesk, {passive: true});
  stage.addEventListener('pointerleave', () => {
    delete desk.dataset.lit;
    points.forEach(point => point.classList.remove('is-lit'));
  });
  mode.addEventListener('click', () => pinPhase(stage.dataset.phase === 'night' ? 'day' : 'night'));
  points.forEach(point => point.addEventListener('pointerenter', () => {
    if (!pinnedPhase && !stage.dataset.introComplete && stage.dataset.phase === 'night') pinPhase('night');
  }));
  hotspots.addEventListener('focusin', () => {
    if (!pinnedPhase && !stage.dataset.introComplete) pinPhase('night');
  });

  const dayEnds = 2.48;
  // The fixture flickers once before settling. These times match the encoded frames.
  const lampOn = 3.708;
  const dayReturn = 6.25;
  const lampLevels = [[lampOn,.15],[3.792,.90],[3.833,1],[3.958,.22],[4.083,1]];
  let visible = false, needsPlay = false, frame = 0;

  function paintPhase() {
    const time = video.currentTime;
    if (pinnedPhase) return;
    if (reduced.matches || video.error) stage.dataset.introComplete = 'true';
    else if (!video.ended) delete stage.dataset.introComplete;
    setPhase(reduced.matches || video.error ? 'night'
      : time >= dayReturn ? 'dusk' : time >= lampOn ? 'night' : time >= dayEnds ? 'dusk' : 'day');
    if (stage.dataset.phase === 'day') {
      nameLetters.forEach((letter, index) => {
        const progress = Math.max(0, Math.min(1, (time - .1 - index * .081) / .36));
        letter.style.setProperty('--name-reveal', (1 - (1 - progress) ** 3).toFixed(3));
      });
    }
    const next = lampLevels.findIndex(([at]) => at > time);
    let level = 1;
    if (!reduced.matches && !video.error && next > 0) {
      const [from, dim] = lampLevels[next - 1], [to, bright] = lampLevels[next];
      level = dim + (bright - dim) * (time - from) / (to - from);
    }
    if (!reduced.matches && !video.error && time < dayReturn) level *= Math.min(1, (dayReturn - time) / .38);
    stage.style.setProperty('--lamp-level', level.toFixed(3));
  }

  // Read media time so buffering and pause cannot advance the reveal.
  function trackPlayback() {
    paintPhase();
    frame = requestAnimationFrame(trackPlayback);
  }

  function stopTracking() {
    cancelAnimationFrame(frame);
    frame = 0;
  }

  function updateControls() {
    replay.hidden = reduced.matches;
    motion.hidden = Boolean(pinnedPhase) || reduced.matches;
    motion.textContent = needsPlay || video.ended ? 'Play intro' : paused ? 'Resume motion' : 'Pause motion';
    replay.disabled = needsPlay && !pinnedPhase;
  }

  function syncIntro() {
    stopTracking();
    if (pinnedPhase || !canAnimate() || !visible || document.hidden || video.ended || needsPlay) {
      video.pause();
      paintPhase();
      return;
    }
    if (!video.paused && video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) trackPlayback();
    video.play().catch(error => {
      if (error.name === 'AbortError') return;
      stopTracking();
      needsPlay = true;
      updateControls();
    });
  }

  function syncMotion() {
    document.body.classList.toggle('motion-paused', !canAnimate());
    if (reduced.matches) video.classList.remove('is-playing');
    updateControls();
    syncIntro();
    document.dispatchEvent(new Event('studio-motion'));
  }

  function restart() {
    pinnedPhase = undefined;
    delete stage.dataset.manualPhase;
    delete stage.dataset.introComplete;
    stage.removeAttribute('data-hotspots-visible');
    if (video.error) video.load();
    video.currentTime = 0;
    paused = needsPlay = false;
    syncMotion();
  }

  video.addEventListener('playing', () => {
    if (pinnedPhase) return;
    needsPlay = false;
    video.classList.add('is-playing');
    if (!frame) trackPlayback();
    updateControls();
  });
  video.addEventListener('waiting', stopTracking);
  video.addEventListener('ended', () => {
    stopTracking();
    stage.dataset.introComplete = 'true';
    paintPhase();
    updateControls();
  });
  video.addEventListener('error', () => {
    needsPlay = true;
    video.classList.remove('is-playing');
    stopTracking();
    paintPhase();
    updateControls();
  });
  new IntersectionObserver(([entry]) => {
    const returning = entry.isIntersecting && !visible;
    visible = entry.isIntersecting;
    if (returning && canAnimate() && needsPlay && !video.ended) {
      if (video.error) video.load();
      needsPlay = false;
      video.currentTime = 0;
      updateControls();
    }
    syncIntro();
  }).observe(stage);
  document.addEventListener('visibilitychange', syncIntro);
  window.addEventListener('pageshow', syncIntro);
  motion.addEventListener('click', () => {
    if (video.ended || video.error) return restart();
    if (needsPlay) paused = needsPlay = false;
    else paused = !paused;
    syncMotion();
  });
  replay.addEventListener('click', restart);
  reduced.addEventListener('change', syncMotion);
  syncMotion();
}

const projectObserver = new IntersectionObserver(entries => {
  entries.forEach(entry => entry.target.classList.toggle('project-visible', entry.isIntersecting));
});
document.querySelectorAll('.project, .build-bay').forEach(project => projectObserver.observe(project));

// Fragment links need to stay inside Streamlit's embedded document.
{
  const dialog = document.querySelector('#contact-dialog');
  const heading = document.querySelector('#contact-heading');
  const message = document.querySelector('#contact-message');
  const address = document.querySelector('#contact-address');
  const status = document.querySelector('#copy-status');
  const compose = document.querySelector('#compose-email');
  const composeUrl = new URL(compose.href);
  let opener;

  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = document.getElementById(link.getAttribute('href').slice(1));
    if (!target) return;
    event.preventDefault();
    if (link.dataset.contact && typeof dialog.showModal === 'function') {
      const project = link.dataset.contact === 'project';
      opener = link;
      heading.textContent = project ? 'Discuss your project' : 'Email Anjalo';
      message.textContent = project ? 'Tell me about your business, what you need, and when you’d like to launch.' : 'Copy the address or open a new message in Gmail.';
      composeUrl.searchParams.set('su', project ? 'ATW Studio project consultation' : 'Hello from ATW Studio');
      if (project) composeUrl.searchParams.set('body','Hi Anjalo,\n\nBusiness or project:\nWhat I would like to build or improve:\nIdeal launch date:\nLinks or references:\n\nThanks,');
      else composeUrl.searchParams.delete('body');
      compose.href = composeUrl.href;
      status.textContent = '';
      dialog.showModal();
      return;
    }

    const focus = target.querySelector('h2, h3') || target;
    if (!focus.hasAttribute('tabindex')) focus.tabIndex = -1;
    focus.focus({preventScroll:true});
    target.scrollIntoView({behavior:reduced.matches ? 'instant' : 'smooth', block:'start'});
    if (target.id === 'work') {
      target.classList.remove('section-arrival');
      void target.offsetWidth;
      target.classList.add('section-arrival');
    }
  });

  dialog.addEventListener('close', () => opener?.focus({preventScroll:true}));
  document.querySelector('#copy-address').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(address.value);
      status.textContent = 'Email address copied.';
    } catch {
      address.focus();
      address.select();
      status.textContent = 'Email selected. Use your device’s Copy command.';
    }
  });
}

{
  const qame = document.querySelector('.qame-feature#qame');
  if (qame && 'IntersectionObserver' in window) {
    const story = qame.querySelector('.qame-story');
    const portrait = qame.querySelector('.qame-portrait-film');
    const visible = new Set();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting && entry.intersectionRatio > 0) {
          visible.add(entry.target);
          if (entry.target === story) story.classList.add('qame-story-visible');
        } else {
          visible.delete(entry.target);
        }
      }
      qame.classList.toggle('qame-in-view', visible.size > 0);
    }, {threshold: [0, .08]});
    observer.observe(story);
    observer.observe(portrait);
  }
}

if (!reduced.matches) {
  const storyObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('atelier-visible');
      storyObserver.unobserve(entry.target);
    }
  }, {threshold:.3});
  for (const [selector, ready] of [['.atelier-feature','atelier-ready']]) {
    const feature = document.querySelector(selector);
    if (!feature) continue;
    feature.classList.add(ready);
    storyObserver.observe(feature);
  }
}

if (!reduced.matches) {
  const enters = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('portfolio-entered');
      enters.unobserve(entry.target);
    }
  }, {threshold:.18});
  document.querySelectorAll('.brand-projects, .study-banner, [data-study]').forEach((node, index) => {
    if (node.hasAttribute('data-study')) node.style.setProperty('--entrance-delay', (index % 3) * .07 + 's');
    enters.observe(node);
  });
}

// Study previews respond to entering the viewport without changing document flow.
const studyPreviews = document.querySelectorAll('.tesseract-preview');
if (studyPreviews.length) {
  const previews = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) target.classList.toggle('study-in-view', isIntersecting);
  }, {threshold:.18});
  studyPreviews.forEach(preview => previews.observe(preview));
}

if (document.querySelector('.closing-film')) {
  const closing = document.querySelector('.closing-film');
  const film = closing.querySelector('video');
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) closing.classList.remove('show-contacts');
  }, {rootMargin:'0px 0px -48px'}).observe(closing.querySelector('.closing-brand'));
  let nearby = false;
  function syncClosingFrame() {
    const time = film.currentTime;
    closing.classList.toggle('show-tease', time >= 5.7 && time < 7.15);
    if (time >= 7.4) closing.classList.add('show-soon');
    if (time >= 9.2 || film.error) closing.classList.add('show-brand');
    if (time >= 10.5 || film.error) closing.classList.add('show-contacts');
  }
  function syncClosingFilm() {
    if (nearby && canAnimate() && !document.hidden) {
      film.play().catch(error => {
        if (error.name !== 'AbortError') closing.classList.add('closing-fallback');
      });
    } else {
      film.pause();
    }
  }
  film.addEventListener('playing', () => closing.classList.remove('closing-fallback'));
  for (const event of ['timeupdate', 'seeking', 'seeked', 'error']) {
    film.addEventListener(event, syncClosingFrame);
  }
  new IntersectionObserver(([entry]) => {
    nearby = entry.isIntersecting;
    syncClosingFilm();
  }, {rootMargin:'0px 0px 60px'}).observe(film);
  document.addEventListener('visibilitychange', syncClosingFilm);
  document.addEventListener('studio-motion', syncClosingFilm);
}

{
  const fragrance = document.querySelector('.collection-fragrance');
  const banner = fragrance?.querySelector('.collection-glimpse');
  const mount = banner?.querySelector('.fragrance-preview');
  if (mount && 'IntersectionObserver' in window) {
    const fragranceLoader = new IntersectionObserver(async ([entry]) => {
      if (!entry.isIntersecting) return;
      fragranceLoader.disconnect();
      try {
        await loadPortfolioThree();
        mountFragrancePreview(mount, banner, {orbit: true});
      } catch {
        // The poster remains visible when the runtime or WebGL is unavailable.
      }
    }, {rootMargin: '420px 0px'});
    fragranceLoader.observe(fragrance);
  }
}

{
  const manifesto = document.querySelector('.portfolio-manifesto');
  if (manifesto && 'IntersectionObserver' in window) {
    const heading = manifesto.querySelector('h2');
    const reveal = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      reveal.disconnect();
      if (!canAnimate()) return;

      heading.setAttribute('aria-label', heading.textContent.trim());
      const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
      const textNodes = [];
      while (walker.nextNode()) textNodes.push(walker.currentNode);
      let index = 0;
      for (const node of textNodes) {
        const letters = document.createDocumentFragment();
        for (const token of node.data.split(/(\s+)/)) {
          if (!token) continue;
          if (/^\s+$/.test(token)) {
            letters.append(token);
            continue;
          }
          const word = document.createElement('span');
          word.className = 'manifesto-word';
          word.setAttribute('aria-hidden', 'true');
          for (const character of token) {
            const glyph = document.createElement('span');
            glyph.className = 'char';
            glyph.style.setProperty('--i', index++);
            glyph.textContent = character;
            word.append(glyph);
          }
          letters.append(word);
        }
        node.replaceWith(letters);
      }
      manifesto.classList.add('is-revealed');
    }, {threshold: .2});
    reveal.observe(heading);
  }
}

{
  const skills = document.querySelector('#skills');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  if (skills && 'IntersectionObserver' in window && !reducedMotion.matches) {
    const reveal = new IntersectionObserver(([entry]) => {
      const inView = entry.isIntersecting && entry.intersectionRatio > 0;
      skills.classList.toggle('in-view', inView);
      if (!inView || skills.classList.contains('is-visible') || reducedMotion.matches) return;

      const heading = skills.querySelector('#skills-heading');
      const title = heading.textContent.trim();
      const letters = document.createDocumentFragment();
      let index = 0;
      for (const text of title.split(/\s+/)) {
        if (index) letters.append(' ');
        const word = document.createElement('span');
        word.className = 'skills-word';
        word.setAttribute('aria-hidden', 'true');
        for (const character of text) {
          const glyph = document.createElement('span');
          glyph.className = 'skills-letter';
          glyph.style.setProperty('--letter', index++);
          glyph.textContent = character;
          word.append(glyph);
        }
        letters.append(word);
      }
      heading.setAttribute('aria-label', title);
      heading.replaceChildren(letters);
      skills.classList.add('is-visible');
    }, {threshold: [0, .10]});
    reveal.observe(skills);
  }
}

{
  const teaser = document.querySelector('.pulse-teaser');
  if (teaser && 'IntersectionObserver' in window) {
    const video = teaser.querySelector('.pulse-video');
    video.autoplay = false;
    video.pause();
    const canvas = teaser.querySelector('canvas');
    const ink = canvas.getContext('2d');
    const acts = [...teaser.querySelectorAll('[data-pulse-act]')];
    const word = teaser.querySelector('.pulse-word');
    const letters = [...word.querySelectorAll('.pulse-letter')];
    const pageButtons = [...teaser.querySelectorAll('[data-pulse-page]')];
    const period = 60 / 72;
    video.playbackRate = .92;
    const tracePeak = .515;
    const visibleCycles = 3.4;
    const finalPage = 13;
    const trace = [[0,0],[.26,0],[.31,-.13],[.355,.09],[.395,0],[.438,0],
      [.476,.27],[.515,-.8],[.55,.63],[.58,-.16],[.622,0],[.68,0],[.72,-.10],[.78,0],[1,0]];
    let current = 3, time = finalPage, previous = 0, frame = 0;
    let width = 1, height = 1, nearby = false, started = false;

    function show(beat) {
      current = beat;
      teaser.dataset.beat = beat;
      pageButtons.forEach(button => {
        if (Number(button.dataset.pulsePage) === beat) button.setAttribute('aria-current', 'true');
        else button.removeAttribute('aria-current');
      });
      acts.forEach((act, i) => {
        const inactive = i !== beat - 1;
        act.inert = inactive;
        act.setAttribute('aria-hidden', String(inactive));
      });
    }

    function draw() {
      const hasFilm = !video.paused && !video.error && video.readyState >= 2;
      const rhythm = (hasFilm ? video.currentTime : time * video.playbackRate) / period;
      const cycle = rhythm % 3;
      const phase = rhythm % 1;
      const envelope = (value, center, spread) => Math.exp(-(((value - center) / spread) ** 2));
      const pulse = Math.min(1, envelope(phase, .16, .15) + .55 * envelope(phase, .39, .12));
      const together = canAnimate() && cycle >= 2 ? pulse : 0;
      word.style.translate = `0 ${-4 * together}px`;
      word.style.scale = String(1 + .04 * together);
      word.style.setProperty('--pulse-glow', String(.18 + .38 * together));
      letters.forEach((letter, index) => {
        const lift = canAnimate() && cycle < 2 ? envelope(cycle, .2 + index * .34, .10) : 0;
        letter.style.translate = `0 ${-6 * lift}px`;
        letter.style.scale = String(1 + .035 * lift);
      });
      if (!ink) return;
      ink.clearRect(0, 0, width, height);
      if (hasFilm) return;
      const x0 = width * .075, y0 = height * .55;
      const range = width - 2 * x0;
      const amplitude = Math.min(height * .19, 104);
      const head = Math.min(time / 1.65, 1);
      const rightPhase = time * video.playbackRate / period + tracePeak;
      const leftPhase = rightPhase - visibleCycles * head;
      const intensity = current === 3 ? .46 : .72;
      const colour = ink.createLinearGradient(x0, 0, width - x0, 0);
      colour.addColorStop(0, '#c87d4b00');
      colour.addColorStop(.22, '#c87d4b');
      colour.addColorStop(.53, '#e09f6e');
      colour.addColorStop(.72, '#14b8a6');
      colour.addColorStop(1, '#14b8a600');
      ink.save();
      ink.globalAlpha = intensity;
      ink.strokeStyle = colour;
      ink.shadowColor = '#c87d4b';
      ink.shadowBlur = 13;
      ink.lineWidth = 1.3;
      ink.beginPath();
      for (let i = 0; i <= 240; i++) {
        const progress = i / 240;
        const phase = leftPhase + visibleCycles * head * progress;
        const cycle = phase - Math.floor(phase);
        const segment = trace.findIndex(([x]) => x > cycle);
        const [lastX, lastY] = trace[segment - 1];
        const [x, y] = trace[segment];
        const sample = lastY + (y - lastY) * (cycle - lastX) / (x - lastX);
        const pointX = x0 + progress * head * range;
        const pointY = y0 + sample * amplitude;
        if (i === 0) ink.moveTo(pointX, pointY);
        else ink.lineTo(pointX, pointY);
      }
      ink.stroke();
      ink.restore();

      const space = Math.max(0, Math.min(1, (time - 1.8) / 1.25));
      if (space) {
        const points = Array.from({length: 18}, (_, i) => {
          const angle = i * 2.39996 + time * (.09 + i % 3 * .027);
          const radius = (.36 + (i % 5) * .15) * Math.min(width * .43, 520);
          const depth = (Math.sin(angle) + 1) / 2;
          return [width * .5 + Math.cos(angle) * radius, height * .49 + Math.sin(angle*1.31+i)*radius*.41, depth];
        });
        ink.save();
        ink.globalAlpha = .44 * space;
        points.forEach(([x,y,z], i) => {
          const [nextX,nextY] = points[(i+5) % points.length];
          ink.strokeStyle = i % 2 ? '#c87d4b2e' : '#14b8a62a';
          ink.beginPath(); ink.moveTo(x,y); ink.lineTo(nextX,nextY); ink.stroke();
          ink.fillStyle = i % 2 ? '#c87d4b' : '#14b8a6';
          ink.beginPath(); ink.arc(x,y,.65+z*1.35,0,Math.PI*2); ink.fill();
        });
        ink.restore();
      }
      if (time > 4.4) {
        const shift = Math.min(1, (time-4.4)/2.6);
        const flareX = width * (.25 + shift*.50);
        const size = Math.max(1, width * .42);
        const flare = ink.createRadialGradient(flareX, y0, 0, flareX, y0, size);
        flare.addColorStop(0, '#c87d4b32');
        flare.addColorStop(.30, '#14b8a620');
        flare.addColorStop(1, '#07080a00');
        ink.save();
        ink.globalAlpha = .18 + Math.sin(shift*Math.PI)*.65;
        ink.translate(0,y0);ink.scale(1,.26);ink.translate(0,-y0);
        ink.fillStyle = flare;ink.fillRect(0,y0-size,width,size*2);
        ink.restore();
        const shock = Math.max(0, (time-4.58)/1.65);
        if (shock > 0 && shock < 1) {
          ink.strokeStyle = 'rgba(20,184,166,' + .23*(1-shock)**2 + ')';
          ink.beginPath();
          ink.ellipse(width*.44,y0,16+width*.42*shock,9+height*.30*shock,0,0,Math.PI*2);
          ink.stroke();
        }
      }
    }

    function resizeSignal() {
      [width, height] = [teaser.clientWidth || 1, teaser.clientHeight || 1];
      if (!ink) return;
      const density = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(width*density);
      canvas.height = Math.round(height*density);
      ink.setTransform(density,0,0,density,0,0);
      draw();
    }

    function schedule() {
      if (!frame && nearby && !document.hidden && canAnimate()) frame = requestAnimationFrame(tick);
    }

    function tick(now) {
      frame = 0;
      if (!nearby || document.hidden || !canAnimate()) { previous = 0; return; }
      const delta = previous ? (now - previous)/1000 : 0;
      previous = now;
      time += Math.min(.10, delta);
      const beat = time < 5.5 ? 1 : time < 6.65 ? 0
        : time < 11.85 ? 2 : time < finalPage ? 0 : 3;
      if (!teaser.classList.contains('pulse-manual') && beat !== current) show(beat);
      draw();
      schedule();
    }

    function replay() {
      teaser.classList.remove('pulse-manual');
      started = true;
      previous = 0;
      time = canAnimate() ? 0 : finalPage;
      video.currentTime = 0;
      show(canAnimate() ? 1 : 3);
      draw();
      schedule();
    }

    pageButtons.forEach(button => button.addEventListener('click', () => {
      started = true;
      teaser.classList.add('pulse-manual');
      show(Number(button.dataset.pulsePage));
      const stage = teaser.querySelector('.pulse-acts').getBoundingClientRect();
      if (stage.top + stage.height / 2 < 0 || stage.top + stage.height / 2 > window.innerHeight) {
        teaser.scrollIntoView({block: 'center', behavior: 'instant'});
      }
    }));

    const replayButton = teaser.querySelector('.pulse-replay');
    replayButton.addEventListener('click', replay);
    teaser.querySelector('.pulse-controls').hidden = false;
    teaser.classList.toggle('pulse-static', !canAnimate());
    if (canAnimate()) time = 0;
    show(canAnimate() ? 1 : 3);
    new ResizeObserver(resizeSignal).observe(teaser);
    new IntersectionObserver(([entry]) => {
      nearby = entry.isIntersecting && entry.intersectionRatio >= .25;
      teaser.classList.toggle('pulse-in-view', nearby);
      previous = 0;
      if (!nearby) {
        cancelAnimationFrame(frame);
        frame = 0;
      } else if (!started && canAnimate()) {
        replay();
      }
      syncVideo();
      schedule();
    }, {threshold: [.25]}).observe(teaser);
    function syncVideo() {
      if (nearby && !document.hidden && canAnimate()) video.play().catch(() => {});
      else video.pause();
    }
    document.addEventListener('visibilitychange', () => {
      previous = 0;
      syncVideo();
      schedule();
    });
    function syncPulseMotion() {
      teaser.classList.toggle('pulse-static', !canAnimate());
      previous = 0;
      if (!canAnimate()) {
        started = true;
        time = Math.max(time, finalPage);
        if (!teaser.classList.contains('pulse-manual')) show(3);
        draw();
      }
      syncVideo();
      schedule();
    }
    document.addEventListener('studio-motion', syncPulseMotion);
    reduced.addEventListener('change', syncPulseMotion);
    resizeSignal();
  }
}

{
  const story = document.querySelector('.pulse-research');
  if (story && 'IntersectionObserver' in window) {
    const controls = story.querySelector('.pulse-story-controls');
    const buttons = [...controls.querySelectorAll('[data-chapter]')];
    const pages = [...story.querySelectorAll('.pulse-story-pages article')];
    const playback = controls.querySelector('[data-story-play]');
    let active = 0, timer, visible = false, manual = false;
    function show(index) {
      active = index;
      pages.forEach((page, i) => { page.hidden = i !== active; });
      buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === active)));
    }
    function schedule() {
      clearTimeout(timer);
      const permitted = canAnimate() && !document.hidden;
      playback.hidden = !canAnimate();
      playback.textContent = manual ? 'Play' : 'Pause';
      if (visible && permitted && !manual) timer = setTimeout(() => {
        show((active + 1) % pages.length);
        schedule();
      }, 14500);
    }
    buttons.forEach((button, i) => button.addEventListener('click', () => {
      manual = true;
      show(i);
      schedule();
    }));
    playback.addEventListener('click', () => { manual = !manual; schedule(); });
    story.addEventListener('focusin', event => {
      if (event.target === playback) return;
      manual = true;
      schedule();
    });
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule(); }, {threshold:.25}).observe(story);
    document.addEventListener('visibilitychange', schedule);
    document.addEventListener('studio-motion', schedule);
    reduced.addEventListener('change', schedule);
    controls.hidden = false;
    show(0);
    schedule();
  }
}

const revealGroups = document.querySelectorAll('.hero-copy, .showcase-copy:not(.home-descent .showcase-copy)');
if (revealGroups.length && 'IntersectionObserver' in window) {
  const revealObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.intersectionRatio >= .15) entry.target.classList.add('is-visible');
      else if (!entry.isIntersecting) entry.target.classList.remove('is-visible');
    }
  }, {threshold:[0,.15]});
  revealGroups.forEach(group => revealObserver.observe(group));
}

{
  const links = [...document.querySelectorAll('.showcase-projects > li > a, .portal-link:has(> b)')];
  if (links.length && 'IntersectionObserver' in window && 'ResizeObserver' in window) {
    const cycle = 8500;
    const sweepDuration = 4800;
    const landingDuration = 420;
    const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, {granularity:'grapheme'}) : null;
    let frame = 0;
    const rows = links.map((link, index) => {
      const rest = link.querySelector(':scope > b');
      const arrow = rest.cloneNode(true);
      arrow.className = 'showcase-sweep-arrow';
      arrow.textContent = '→';
      arrow.hidden = true;
      link.append(arrow);
      const letters = [...link.querySelectorAll(':scope > strong, :scope > span')].flatMap(label => {
        const characters = [];
        const fragments = (segmenter ? [...segmenter.segment(label.textContent)].map(({segment}) => segment) : Array.from(label.textContent)).map(segment => {
          if (/^\s$/u.test(segment)) return document.createTextNode(segment);
          const letter = document.createElement('span');
          letter.className = 'sweep-letter';
          letter.textContent = segment;
          characters.push(letter);
          return letter;
        });
        label.replaceChildren(...fragments);
        return characters;
      });
      return {link, rest, arrow, letters, index, visible:false, strokes:[], lit:new Set()};
    });
    const byLink = new Map(rows.map(row => [row.link,row]));

    function measure(row) {
      const box = row.link.getBoundingClientRect();
      const rest = row.rest.getBoundingClientRect();
      row.y = rest.top - box.top + rest.height / 2;
      row.endX = rest.left - box.left;
      row.maxX = Math.max(0, Math.min(box.right, innerWidth) - box.left - rest.width - 2);
      const lines = [];
      for (const letter of row.letters) {
        const rect = letter.getBoundingClientRect();
        const y = rect.bottom - box.top;
        let line = lines.find(line => Math.abs(line.baseline-y) < 10);
        if (!line) {
          line = {baseline:y, points:[]};
          lines.push(line);
        }
        line.points.push({letter, x:rect.left-box.left+rect.width/2});
      }
      lines.sort((a,b) => a.baseline-b.baseline);
      row.distance = 0;
      row.strokes = lines.map((line, index) => {
        const first = Math.min(...line.points.map(point => point.x));
        const last = Math.max(...line.points.map(point => point.x));
        const end = index === lines.length-1 && lines.length === 1 ? row.endX : last + 8;
        const start = row.distance;
        row.distance += Math.max(1,end-first);
        return {...line, first, end, start, stop:row.distance};
      });
    }

    function settle(row) {
      row.arrow.hidden = true;
      row.link.classList.remove('sweeping');
      for (const letter of row.lit) letter.classList.remove('is-lit');
      row.lit.clear();
    }

    function animate(now) {
      frame = 0;
      for (const row of rows) {
        if (!row.visible || row.link.closest('.brand-portal[inert]')) continue;
        const time = (now + cycle - row.index * 420) % cycle;
        if (time >= sweepDuration + landingDuration || !row.strokes.length) {
          settle(row);
          continue;
        }
        const travel = Math.min(1,time / sweepDuration) * row.distance;
        const stroke = row.strokes.find(line => travel <= line.stop) || row.strokes.at(-1);
        const landing = Math.max(0,time-sweepDuration)/landingDuration;
        const progress = 1 - (1 - landing) ** 2;
        const strokeX = stroke.first + travel - stroke.start;
        const strokeY = row.strokes.length === 1 ? row.y : stroke.baseline - 9;
        const x = Math.min(row.maxX, strokeX + (row.endX - strokeX) * progress);
        const y = strokeY + (row.y - strokeY) * progress;
        row.arrow.hidden = false;
        row.link.classList.add('sweeping');
        row.arrow.style.transform = `translate(${x}px, ${y}px) translateY(-50%) rotate(${-45 * progress}deg)`;
        const lit = new Set(stroke.points.filter(point => landing === 0 && x >= point.x && x - point.x < 26).map(point => point.letter));
        for (const letter of row.lit) if (!lit.has(letter)) letter.classList.remove('is-lit');
        for (const letter of lit) if (!row.lit.has(letter)) letter.classList.add('is-lit');
        row.lit = lit;
      }
      sync();
    }

    function sync() {
      if (canAnimate() && !document.hidden && rows.some(row => row.visible && !row.link.closest('.brand-portal[inert]'))) {
        if (!frame) frame = requestAnimationFrame(animate);
      } else {
        cancelAnimationFrame(frame);
        frame = 0;
        rows.forEach(settle);
      }
    }

    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const row = byLink.get(entry.target);
        row.visible = entry.isIntersecting;
        if (row.visible) measure(row);
        else settle(row);
      }
      sync();
    });
    const resize = new ResizeObserver(entries => {
      for (const {target} of entries) measure(byLink.get(target));
    });
    rows.forEach(({link}) => {
      observer.observe(link);
      resize.observe(link);
    });
    document.fonts.ready.then(() => rows.filter(row => row.visible).forEach(measure));
    document.addEventListener('brand-portal-visibility', () => {
      for (const row of rows) {
        if (row.link.closest('.brand-portal[inert]')) settle(row);
        else if (row.visible) measure(row);
      }
      sync();
    });
    document.addEventListener('studio-motion',sync);
    document.addEventListener('visibilitychange',sync);
    reduced.addEventListener('change',sync);
  }
}

if ('ResizeObserver' in window) {
  const mapTitles = document.querySelectorAll('.work-map-title, .collection-cta-title');
  if (mapTitles.length) {
    const measureMapTitles = new ResizeObserver(entries => {
      for (const {target, contentRect} of entries) {
        const label = target.closest('.collection-cta') ?? target.closest('a');
        label.style.setProperty('--map-title-width', `${contentRect.width}px`);
      }
    });
    mapTitles.forEach(title => measureMapTitles.observe(title));
  }
}

function mountLandscapeFallback(canvas) {
  const context = canvas?.getContext('2d', {alpha:false});
  if (context) {
    const hero = document.querySelector('.hero');
    const ecosystem = document.getElementById('ecosystem');
    const categories = document.getElementById('categories');
    const artwork = document.getElementById('home-landscape-art');
    const clamp = n => Math.min(1, Math.max(0, n));
    const smooth = n => { const t = clamp(n); return t * t * (3 - 2 * t); };
    const planes = [...artwork.content.children].map(svg => {
      const image = new Image();
      const source = svg.cloneNode(true);
      source.setAttribute('width', '1440');
      source.setAttribute('height', '900');
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(source));
      return image.decode().then(async () => {
        try { return await createImageBitmap(image); } catch { return image; }
      }).catch(() => null);
    });
    const dust = Array.from({length:24}, (_, index) => ({
      x: (index * .61803) % 1, y: (index * .41421) % 1, size: .45 + index % 4 * .22,
    }));

    let art;
    let width, height, sky, mist, amber;
    let anchors;
    let progress;
    let frame = 0;
    let lastTime;
    let lastPainted;
    let clock = 0;

    function glow(x, y, rx, ry, stops) {
      // Bake the soft lighting once per viewport size.
      const bitmap = document.createElement('canvas');
      bitmap.width = 320;
      bitmap.height = 200;
      const brush = bitmap.getContext('2d');
      brush.scale(rx * bitmap.width, ry * bitmap.height);
      const gradient = brush.createRadialGradient(x / rx, y / ry, 0, x / rx, y / ry, 1);
      stops.forEach(([offset, color]) => gradient.addColorStop(offset, color));
      brush.fillStyle = gradient;
      brush.fillRect(0, 0, 1 / rx, 1 / ry);
      return bitmap;
    }

    function measure() {
      const y = scrollY;
      // Align visual act breaks to the content even when the mobile sections wrap.
      const top = element => element.getBoundingClientRect().top + y;
      const start = top(hero) + hero.offsetHeight;
      const end = document.documentElement.scrollHeight - innerHeight;
      anchors = [start, top(ecosystem), top(categories), end];
      wake();
    }

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      const ratio = Math.min(devicePixelRatio || 1, 1.75);
      canvas.width = Math.floor(width * ratio);
      canvas.height = Math.floor(height * ratio);
      context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      sky = glow(.52,.36,.58,.47,[[0,'#c87d4b'],[.34,'#77423b'],[.66,'#302432'],[1,'#05070a00']]);
      mist = glow(.52,.49,.51,.7,[[0,'#4b6171'],[.38,'#263849'],[.64,'#152230'],[1,'#08101800']]);
      amber = glow(.5,.82,.64,.46,[[0,'#442719'],[.42,'#1a1314'],[1,'#04060900']]);
      lastPainted = undefined;
      measure();
    }

    function depth(bitmap, scale, x = 0, y = 0, pin = .5) {
      if (!bitmap) return;
      const cover = Math.max(width / 1440, height / 900) * scale;
      const w = 1440 * cover, h = 900 * cover;
      context.drawImage(bitmap, (width - w) / 2 + x * width, (height - h) * pin + y * height, w, h);
    }

    function render(now) {
      frame = 0;
      if (!art || !anchors || document.hidden) return;
      const scroll = scrollY;
      const visible = scroll + height > anchors[0];
      canvas.classList.toggle('is-visible', visible);
      if (!visible) {
        progress = lastPainted = lastTime = undefined;
        return;
      }
      const [start, cave, sanctuary, end] = anchors;
      const segment = (a, b) => clamp((scroll - a) / Math.max(1, b - a));
      const target = .35 * segment(start, cave) + .35 * segment(cave, sanctuary) + .3 * segment(sanctuary, end);
      const motion = canAnimate();
      const delta = lastTime === undefined ? 16.67 : Math.min(65, now - lastTime);
      lastTime = now;
      if (!motion || progress === undefined || Math.abs(target - progress) < .0005) progress = target;
      else progress += (target - progress) * (1 - .92 ** (delta / 16.67));
      const mountain = clamp(progress / .35);
      const cavern = smooth((progress - .26) / .14);
      const deep = clamp((progress - .35) / .35);
      const closing = smooth((progress - .63) / .25);
      const drifting = motion && closing > .02;
      if (lastPainted === progress && !drifting) { lastTime = undefined; return; }
      lastPainted = progress;
      if (drifting) clock += delta;

      context.fillStyle = '#05070a';
      context.fillRect(0, 0, width, height);
      context.drawImage(sky, -.09 * width * mountain, -.06 * height * mountain, width * (1 + .18 * mountain), height * (1 + .12 * mountain));
      const [peak, left, right, cliff, ceiling, floor] = art;
      depth(peak, 1 + .36 * mountain);
      depth(left, 1 + .75 * mountain, -.14 * mountain, 0, .59);
      depth(right, 1 + .75 * mountain, .14 * mountain, 0, .59);
      depth(cliff, .9 + 1.85 * mountain, 0, .25 - .58 * mountain, .75);
      if (cavern > 0) {
        context.globalAlpha = cavern;
        context.fillStyle = '#081018';
        context.fillRect(0, 0, width, height);
        context.drawImage(mist, 0, 0, width, height);
        depth(ceiling, 1 + .42 * deep, 0, -.06 * deep, 0);
        depth(floor, 1 + .22 * deep, 0, .06 * deep, 1);
      }
      if (closing > 0) {
        context.globalAlpha = closing;
        context.fillStyle = '#040609';
        context.fillRect(0, 0, width, height);
        context.drawImage(amber, 0, 0, width, height);
        context.fillStyle = '#d6ab77';
        context.globalAlpha = .32 * closing;
        for (const mote of dust) {
          const x = (mote.x + clock * .000008) % 1;
          const y = (mote.y + 1 - (clock * .000018) % 1) % 1;
          context.fillRect(x * width, y * height, mote.size, mote.size);
        }
      }
      context.globalAlpha = 1;
      if ((motion && progress !== target) || drifting) wake();
      else lastTime = undefined;
    }

    function wake() {
      if (!frame && !document.hidden) frame = requestAnimationFrame(render);
    }

    Promise.all(planes).then(bitmaps => { art = bitmaps; resize(); });
    addEventListener('scroll', wake, {passive:true});
    addEventListener('resize', resize, {passive:true});
    new ResizeObserver(measure).observe(document.body);
    document.addEventListener('visibilitychange', wake);
    document.addEventListener('studio-motion', wake);
    reduced.addEventListener('change', wake);
  }
}

function mountLandscape3D(canvas, T) {
  const renderer = new T.WebGLRenderer({canvas, antialias:false, powerPreference:'high-performance'});
  renderer.outputColorSpace = T.SRGBColorSpace;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(54, 1, .12, 110);
  scene.fog = new T.FogExp2(0x111923, .027);
  const mobileLight = {value:0};
  const progressUniform = {value:0};
  const atmosphere = new T.Mesh(new T.PlaneGeometry(2,2), new T.ShaderMaterial({
    depthTest:false, depthWrite:false,
    uniforms:{progress:progressUniform,mobileLight},
    vertexShader:'varying vec2 vUv; void main(){vUv=uv; gl_Position=vec4(position.xy,1.,1.);}',
    fragmentShader:`
      varying vec2 vUv;
      uniform float progress;
      uniform float mobileLight;
      void main() {
        vec2 uv = vUv;
        float dawn = exp(-8. * length((uv-vec2(.53,.58))*vec2(.8,1.5)));
        float shaft = exp(-5. * length((uv-vec2(.51,.5))*vec2(2.5,.45)));
        float rim = exp(-5. * length((uv-vec2(.51,.15))*vec2(.8,1.7)));
        vec3 dark = vec3(5.,7.,11.) / 255.;
        vec3 sky = mix(dark,vec3(56.,31.,18.) / 255.,max(dawn,rim*.55));
        vec3 cave = mix(dark,vec3(13.,30.,46.) / 255.,shaft) + shaft * vec3(.08,.19,.24);
        vec3 closing = dark + rim * vec3(.13,.064,.028);
        vec3 color = mix(sky,cave,smoothstep(.25,.43,progress));
        color = mix(color,closing,smoothstep(.65,.87,progress));
        color *= 1. - .48 * smoothstep(.18,.78,length(uv-.5));
        vec3 mobileMist = vec3(.086,.141,.212)*(.12+shaft*.32) + vec3(.20,.125,.078)*rim*.30;
        color += mobileLight * mobileMist;
        gl_FragColor=vec4(color,1.);
      }`,
  }));
  atmosphere.frustumCulled = false;
  atmosphere.renderOrder = -100;
  const ambient = new T.HemisphereLight(0x879ab5,0x0a121e,1.35);
  scene.add(atmosphere, ambient);
  const dawn = new T.DirectionalLight(0xd88c52,2.4);
  dawn.position.set(-12,5,-18);
  const lantern = new T.PointLight(0x4fa3c2,55,16,2);
  const silverRim = new T.DirectionalLight(0xc6e4ef,0);
  silverRim.position.set(8,3,-12);
  scene.add(dawn,lantern,silverRim);

  const stone = new T.MeshStandardMaterial({color:0x0a121e, roughness:.75, flatShading:true});
  const caveStone = new T.MeshStandardMaterial({color:0x0d1e2e,roughness:.64,flatShading:true});
  const wetStone = new T.MeshStandardMaterial({color:0x0d1e2e, roughness:.36, metalness:.13, flatShading:true});
  const silhouette = new T.MeshBasicMaterial({color:0x040609,fog:false});
  const rockGeometry = new T.IcosahedronGeometry(1,1);
  const peakGeometry = new T.ConeGeometry(1,2,7,3);
  const tips = peakGeometry.attributes.position;
  for (let i=0; i<tips.count; i++) {
    const x=tips.getX(i), y=tips.getY(i), z=tips.getZ(i);
    const fracture=.12*Math.sin(x*19+y*13+z*22);
    tips.setXYZ(i,x+fracture,y+.45*Math.sin(z*8+x*3),z-fracture);
  }
  peakGeometry.computeVertexNormals();

  function mesh(geometry, material, position, scale, rotation = 0) {
    const object = new T.Mesh(geometry,material);
    object.position.set(...position);
    object.scale.set(...scale);
    object.rotation.y = rotation;
    scene.add(object);
    return object;
  }

  function formation(geometry,material,[x,y,z],scale,rotation,side=Math.sign(x)) {
    return mesh(geometry,material,[x+side*1.2,y,z],scale,rotation);
  }

  for (let i=0; i<13; i++) {
    const side = i%2 ? -1 : 1;
    formation(peakGeometry, stone, [side*(4.2 + (i%5)*2.2),-3,-8-i*1.65],
      [3.5+i%3,4.5+i%4,3+i%3], i*.69);
  }
  formation(peakGeometry, stone, [1.8,-2.5,-27],[8,11,6],.24);
  formation(rockGeometry, stone, [-2,-2.8,-7],[4.7,1.6,4.2],.2);
  const lookout=new T.Shape();
  lookout.moveTo(-.09,0);
  lookout.lineTo(-.18,0); lookout.quadraticCurveTo(-.198,.021,-.157,.038);
  lookout.lineTo(-.118,.069); lookout.lineTo(-.09,.42);
  lookout.quadraticCurveTo(-.173,.398,-.199,.425);
  lookout.quadraticCurveTo(-.142,.55,-.143,.65);
  lookout.quadraticCurveTo(-.169,.563,-.206,.54);
  lookout.quadraticCurveTo(-.246,.54,-.227,.591);
  lookout.lineTo(-.188,.741);
  lookout.quadraticCurveTo(-.163,.795,-.077,.817);
  lookout.lineTo(-.048,.86);
  lookout.quadraticCurveTo(-.115,.967,-.037,1.016);
  lookout.quadraticCurveTo(.049,1.052,.086,.962);
  lookout.lineTo(.105,.926); lookout.lineTo(.078,.918);
  lookout.quadraticCurveTo(.09,.877,.04,.861);
  lookout.lineTo(.047,.821);
  lookout.quadraticCurveTo(.141,.8,.163,.721);
  lookout.lineTo(.191,.617); lookout.quadraticCurveTo(.2,.581,.167,.572);
  lookout.lineTo(.128,.62); lookout.quadraticCurveTo(.145,.51,.176,.48);
  lookout.quadraticCurveTo(.13,.442,.085,.447);
  lookout.lineTo(.105,.28); lookout.lineTo(.12,.058);
  lookout.quadraticCurveTo(.199,.034,.185,.003);
  lookout.lineTo(.084,.003); lookout.lineTo(.057,.035);
  lookout.lineTo(.005,.404); lookout.lineTo(-.035,.244);
  lookout.lineTo(-.069,.021); lookout.closePath();
  const coatBreeze={value:0};
  silhouette.onBeforeCompile=shader=>{
    shader.uniforms.coatBreeze=coatBreeze;
    shader.vertexShader='uniform float coatBreeze;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float hem=smoothstep(.35,.43,position.y)*(1.-smoothstep(.47,.62,position.y));
      float looseEdge=smoothstep(.075,.18,abs(position.x));
      transformed.x+=hem*looseEdge*coatBreeze*.019;
      transformed.z+=hem*looseEdge*coatBreeze*.012;
    `);
  };
  const person=new T.ExtrudeGeometry(lookout,{depth:.058,bevelEnabled:true,bevelSize:.01,bevelThickness:.014,bevelSegments:2});
  mesh(person,silhouette,[-2.9,-1.67,-8.1],[1,1,1],-.24);

  for (let i=0; i<14; i++) {
    const side = i%2 ? -1 : 1;
    const z = -28-i*4.1;
    formation(rockGeometry, caveStone, [side*(5.3+i%3),1,z],[3.4,6.7,5.1],i*.8);
    formation(rockGeometry, wetStone, [side*(2.9+i%4),-3.45,z],[2.6,1.65,3.4],i*.4);
    const tooth = formation(peakGeometry, caveStone, [side*(1.3+i%4),4.5,z-1.2],[.75+i%3*.4,1.5+i%4*.36,1.2],i*.5);
    tooth.rotation.z = Math.PI + side*.18;
    formation(rockGeometry, caveStone, [0,6.7,z],[5.2,2.65,5.3],i*.7,side);
  }

  const positions = [];
  for (let i=0;i<140;i++) positions.push(Math.sin(i*68.3)*5,Math.cos(i*29.9)*3,-5-i/140*80);
  const dustGeometry = new T.BufferGeometry();
  dustGeometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const dust = new T.Points(dustGeometry,new T.PointsMaterial({
    color:0xeac99b,size:.07,transparent:true,opacity:.29,depthWrite:false,blending:T.AdditiveBlending,
  }));
  scene.add(dust);

  const hero = document.querySelector('.hero');
  const chapters = ['ecosystem','categories'].map(id => document.getElementById(id));
  const clamp = n => Math.max(0,Math.min(1,n));
  let bounds, progress, frame, lastTime;
  let pointerX=0, pointerY=0, aimX=0, aimY=0, clock=0;
  let painted = false;

  function measure() {
    bounds = [hero.getBoundingClientRect().bottom + scrollY,
      ...chapters.map(element=>element.getBoundingClientRect().top + scrollY),
      document.documentElement.scrollHeight - innerHeight];
    wake();
  }
  function resize() {
    const mobile = innerWidth <= 768;
    mobileLight.value = Number(mobile);
    ambient.intensity = mobile ? 2.05 : 1.35;
    ambient.groundColor.setHex(0x0a121e);
    scene.fog.color.setHex(mobile ? 0x162436 : 0x111923);
    scene.fog.density = mobile ? .029 : .027;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1,1.75));
    renderer.setSize(innerWidth,innerHeight,false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    measure();
  }
  function wake() {
    if (!frame && !document.hidden) frame=requestAnimationFrame(draw);
  }
  function draw(now) {
    frame=0;
    const [start,cave,closing,end] = bounds;
    const scroll = scrollY;
    const visible = scroll + innerHeight > start;
    canvas.classList.toggle('is-visible', visible && painted);
    if (!visible) { progress=lastTime=undefined; return; }
    const segment = (a,b)=>clamp((scroll-a)/Math.max(1,b-a));
    const target = .35*segment(start,cave)+.35*segment(cave,closing)+.3*segment(closing,end);
    const motion = canAnimate();
    const delta = lastTime === undefined ? 16.67 : Math.min(65,now-lastTime);
    const weight = 1-.92**(delta/16.67);
    lastTime=now;
    progress = !motion || progress === undefined || Math.abs(target-progress)<.0005
      ? target : progress+(target-progress)*weight;
    aimX += ((motion ? pointerX : 0)-aimX)*weight;
    aimY += ((motion ? pointerY : 0)-aimY)*weight;
    camera.position.set(aimX*.72, .45+aimY*.42, 4-84*progress);
    camera.rotation.set(-.024+aimY*.045,-aimX*.065,-aimX*.012);
    lantern.position.set(0,2.8,camera.position.z-4);
    const caveLight=T.MathUtils.smoothstep(progress,.25,.47);
    dawn.intensity=(innerWidth<=768?3.7:3.25)*(1-caveLight);
    silverRim.intensity=1.9*caveLight;
    lantern.intensity=95*caveLight*(1-.7*clamp((progress-.7)/.3));
    scene.fog.color.setRGB(.018,.026,.038);
    scene.fog.density=.025+.065*clamp((progress-.66)/.34);
    progressUniform.value=progress;
    if (motion) clock += delta;
    coatBreeze.value=Math.sin(clock*.0019)*.72+Math.sin(clock*.0031)*.28;
    dust.position.x=.35*Math.sin(clock*.00022);
    dust.position.y=.4*Math.sin(clock*.00017);
    renderer.render(scene,camera);
    painted=true;
    canvas.classList.add('is-visible');
    if (motion) wake();
    else lastTime=undefined;
  }

  addEventListener('scroll',wake,{passive:true});
  addEventListener('resize',resize,{passive:true});
  addEventListener('pointermove',event=>{
    pointerX=clamp(event.clientX/innerWidth)*2-1;
    pointerY=1-clamp(event.clientY/innerHeight)*2;
  },{passive:true});
  document.addEventListener('pointerout',event=>{
    if (!event.relatedTarget) pointerX=pointerY=0;
  });
  for (const event of ['pointerup','pointercancel']) addEventListener(event,e=>{
    if(e.pointerType==='touch') pointerX=pointerY=0;
  },{passive:true});
  document.addEventListener('visibilitychange',wake);
  document.addEventListener('studio-motion',wake);
  reduced.addEventListener('change',wake);
  new ResizeObserver(measure).observe(document.body);
  resize();
  canvas.dataset.renderer='webgl';
}

function initializeHomeLandscape() {
  const canvas = document.querySelector('.home-landscape');
  if (canvas) {
    const context = canvas.getContext('webgl2', {antialias:false,powerPreference:'high-performance'});
    if (context) {
      loadPortfolioThree().then(T=>mountLandscape3D(canvas,T)).catch(()=>{
        const replacement=canvas.cloneNode();
        canvas.replaceWith(replacement);
        mountLandscapeFallback(replacement);
      });
    } else {
      mountLandscapeFallback(canvas);
    }
  }
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initializeHomeLandscape, {once:true});
else initializeHomeLandscape();
