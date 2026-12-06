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
  placeHotspots();
  touchLayout.addEventListener('change', placeHotspots);
  let pinnedPhase;
  mode.hidden = false;
  function setPhase(phase) {
    stage.dataset.phase = phase;
    mode.setAttribute('aria-pressed', String(phase === 'night'));
    hotspots.hidden = phase !== 'night';
  }

  function pinPhase(phase) {
    pinnedPhase = stage.dataset.manualPhase = phase;
    stopTracking();
    video.pause();
    video.classList.remove('is-playing');
    nameLetters.forEach(letter => letter.style.setProperty('--name-reveal', '1'));
    stage.style.setProperty('--lamp-level', '1');
    setPhase(phase);
    updateControls();
  }

  function lightDesk(event) {
    if (event.pointerType === 'touch' || stage.dataset.phase !== 'night') return;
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
    if (!pinnedPhase && stage.dataset.phase === 'night') pinPhase('night');
  }));
  hotspots.addEventListener('focusin', () => {
    if (!pinnedPhase) pinPhase('night');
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
    if (returning && canAnimate() && (needsPlay || video.ended)) {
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
  const qame = document.querySelector('#qame');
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

const studyMotionObserver = new IntersectionObserver(entries => {
  for (const {target, isIntersecting} of entries) target.classList.toggle('study-in-view', isIntersecting);
}, {threshold:.15});
document.querySelectorAll('.study-banner, .study-card:has(.study-flight)').forEach(card => studyMotionObserver.observe(card));
for (const book of document.querySelectorAll('.study-book')) {
  let preview = false;
  const spine = book.closest('.study-card');
  spine.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse' || book.open) return;
    preview = true;
    book.open = true;
  });
  spine.addEventListener('pointerleave', () => {
    if (preview && !book.contains(document.activeElement)) book.open = false;
    preview = false;
  });
  book.querySelector('summary').addEventListener('click', event => {
    if (!preview || event.detail === 0) return;
    event.preventDefault();
    preview = false;
  });
}

const studyPage = document.querySelector('#case-studies');
if (studyPage) {
  const aircraft = studyPage.querySelector('.study-aircraft-stage');
  let frame = 0;
  let active = false;
  function updateAircraft() {
    frame = 0;
    const {top,height} = aircraft.getBoundingClientRect();
    const progress = Math.max(0, Math.min(1, (innerHeight - top) / (innerHeight + height * .38)));
    const eased = progress * progress * (3 - 2 * progress);
    aircraft.style.setProperty('--aircraft-zoom',(1 + eased * .20).toFixed(3));
  }
  function scheduleAircraft() {
    if (active && canAnimate() && !frame) frame = requestAnimationFrame(updateAircraft);
  }
  new IntersectionObserver(([entry]) => {
    studyPage.classList.toggle('study-page-in-view',entry.isIntersecting);
  }).observe(studyPage);
  new IntersectionObserver(([entry]) => {
    active = entry.isIntersecting;
    scheduleAircraft();
  },{rootMargin:'120px 0px'}).observe(aircraft);
  addEventListener('scroll',scheduleAircraft,{passive:true});
  addEventListener('resize',scheduleAircraft);
  reduced.addEventListener('change',scheduleAircraft);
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
    closing.classList.toggle('show-soon', time >= 7.4);
    closing.classList.toggle('show-brand', time >= 9.2 || Boolean(film.error));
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

if (document.querySelector('.fab-cover video')) {
  const preview = document.querySelector('.fab-cover video');
  let inView = false, heldPointer = null, heldKey = false;
  function syncFabPreview() {
    if (inView && heldPointer === null && !heldKey && canAnimate() && !document.hidden) {
      preview.play().catch(() => {});
    } else {
      preview.pause();
    }
  }
  preview.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    heldPointer = event.pointerId;
    preview.setPointerCapture(event.pointerId);
    syncFabPreview();
  });
  function releasePreview(event) {
    if (event.pointerId !== heldPointer) return;
    heldPointer = null;
    syncFabPreview();
  }
  preview.addEventListener('pointerup', releasePreview);
  preview.addEventListener('pointercancel', releasePreview);
  preview.addEventListener('lostpointercapture', releasePreview);
  preview.addEventListener('contextmenu', event => event.preventDefault());
  preview.addEventListener('keydown', event => {
    if (event.code !== 'Space') return;
    event.preventDefault();
    heldKey = true;
    syncFabPreview();
  });
  preview.addEventListener('keyup', event => {
    if (event.code !== 'Space') return;
    event.preventDefault();
    heldKey = false;
    syncFabPreview();
  });
  preview.addEventListener('blur', () => {
    heldKey = false;
    syncFabPreview();
  });
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    syncFabPreview();
  }, {threshold: .2}).observe(preview);
  document.addEventListener('visibilitychange', syncFabPreview);
  document.addEventListener('studio-motion', syncFabPreview);
}

if (!reduced.matches && document.querySelector('.fab-copy')) {
  const copy = document.querySelector('.fab-copy');
  const description = copy.querySelector('.fab-description');
  const reveal = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    reveal.disconnect();
    if (!canAnimate()) return;

    const original = document.createElement('span');
    original.className = 'fab-description-source';
    original.textContent = description.textContent;
    const typed = document.createElement('span');
    typed.setAttribute('aria-hidden', 'true');
    let delay = 2250;
    for (const word of original.textContent.split(' ')) {
      if (typed.childNodes.length) typed.append(' ');
      const group = document.createElement('span');
      group.className = 'fab-description-word';
      for (const character of word) {
        const letter = document.createElement('span');
        letter.className = 'fab-letter';
        letter.textContent = character;
        letter.style.setProperty('--fab-delay', delay + 'ms');
        group.append(letter);
        delay += /[,.]/.test(character) ? 130 : 45;
      }
      typed.append(group);
    }
    description.replaceChildren(original, typed);
    copy.classList.add('fab-revealing');
  }, {threshold:.35});
  reveal.observe(copy);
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

const revealGroups = document.querySelectorAll('.hero-copy, .showcase-copy');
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
  const links = [...document.querySelectorAll('.showcase-projects > li > a')];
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
        if (!row.visible) continue;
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
        const x = strokeX + (row.endX - strokeX) * progress;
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
      if (canAnimate() && !document.hidden && rows.some(row => row.visible)) {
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
