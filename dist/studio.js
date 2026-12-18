// © 2026 Anjalo Theophine Wilson · All Rights Reserved
const stage = document.querySelector('#intro');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const canAnimate = () => !reduced.matches;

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
  const desk = stage.querySelector('.office-shot');
  const hotspots = desk.querySelector('.desk-hotspots');
  const points = hotspots ? [...hotspots.querySelectorAll('a')] : [];
  const touchLayout = matchMedia('(hover: none), (max-width: 700px)');
  function placeHotspots() {
    if (!hotspots) return;
    // On touch and narrow screens the desk labels join the hero copy block, so they never sit on top of it.
    const copy = stage.querySelector('.hero-bottom');
    const parent = touchLayout.matches ? (copy || stage) : desk;
    if (hotspots.parentElement !== parent) parent.prepend(hotspots);
  }
  if (hotspots) {
    hotspots.hidden = false;
    hotspots.inert = true;
  }
  placeHotspots();
  touchLayout.addEventListener('change', placeHotspots);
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
  const dayEnds = 2.48;
  // The fixture flickers once before settling. These times match the encoded frames.
  const lampOn = 3.708;
  const dayReturn = 6.25;
  const steadyLight = 4.083, fadeStart = dayReturn - .38;
  const mark = stage.querySelector('.office-mark');
  const lampLevels = [[lampOn,.15],[3.792,.90],[3.833,1],[3.958,.22],[4.083,1]];
  let visible = false, useStill = false, frame = 0;

  function paintPhase() {
    const time = video.currentTime;
    const still = reduced.matches || video.error || useStill;
    const showHotspots = still || time >= lampOn || stage.hasAttribute('data-hotspots-visible');
    if (hotspots && hotspots.inert === showHotspots) hotspots.inert = !showHotspots;
    stage.toggleAttribute('data-hotspots-visible', showHotspots);
    const phase = still ? 'night'
      : time >= dayReturn ? 'dusk' : time >= lampOn ? 'night' : time >= dayEnds ? 'dusk' : 'day';
    if (stage.dataset.phase !== phase) stage.dataset.phase = phase;
    if (phase === 'day') {
      nameLetters.forEach((letter, index) => {
        const progress = Math.max(0, Math.min(1, (time - .1 - index * .081) / .36));
        const reveal = (1 - (1 - progress) ** 3).toFixed(3);
        if (letter.style.getPropertyValue('--name-reveal') !== reveal) letter.style.setProperty('--name-reveal', reveal);
      });
    }
    // Stretch only the steady light to three seconds. The native loop keeps
    // moving, with no timer, seek or pause to race offscreen playback.
    const shining = !still && time >= steadyLight && time < fadeStart;
    const rate = shining ? .6 : 1;
    if (video.playbackRate !== rate) video.playbackRate = rate;
    if (shining) {
      const t = (time - steadyLight) / (fadeStart - steadyLight);
      mark.style.setProperty('--glint', (100 * (1 - t * t * (3 - 2 * t))).toFixed(2) + '%');
    } else {
      mark.style.removeProperty('--glint');
    }
    const next = lampLevels.findIndex(([at]) => at > time);
    let level = 1;
    if (!still && next > 0) {
      const [from, dim] = lampLevels[next - 1], [to, bright] = lampLevels[next];
      level = dim + (bright - dim) * (time - from) / (to - from);
    }
    if (!still && time < dayReturn) level *= Math.min(1, (dayReturn - time) / .38);
    stage.style.setProperty('--lamp-level', level.toFixed(3));
  }

  // Read media time so buffering and pause cannot advance the reveal.
  let decodedFrame = 0;
  function trackPlayback() {
    frame = decodedFrame = 0;
    if (video.paused || !visible || document.hidden) return;
    paintPhase();
    // The name and lamp only need to update when a new video frame is available.
    if (video.requestVideoFrameCallback) decodedFrame = video.requestVideoFrameCallback(trackPlayback);
    else frame = ATWOptics.request(trackPlayback);
  }

  function stopTracking() {
    ATWOptics.cancel(frame);
    if (decodedFrame) video.cancelVideoFrameCallback(decodedFrame);
    frame = decodedFrame = 0;
  }

  function showStill() {
    useStill = true;
    video.classList.remove('is-playing');
    stopTracking();
    paintPhase();
  }

  function syncIntro() {
    if (!canAnimate() || !visible || document.hidden || video.error) {
      stopTracking();
      video.pause();
      paintPhase();
      return;
    }
    video.play().catch(error => {
      if (error.name !== 'AbortError') showStill();
    });
  }

  function syncMotion() {
    document.body.classList.toggle('motion-paused', !canAnimate());
    if (reduced.matches) video.classList.remove('is-playing');
    syncIntro();
    document.dispatchEvent(new Event('studio-motion'));
  }

  video.addEventListener('playing', () => {
    useStill = false;
    video.classList.add('is-playing');
    if (!frame && !decodedFrame) trackPlayback();
  });
  video.addEventListener('local-video', syncIntro);
  document.addEventListener('click', () => { if (video.paused && visible) syncIntro(); });
  video.addEventListener('waiting', stopTracking);
  video.addEventListener('error', showStill);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncIntro();
  }).observe(stage);
  document.addEventListener('visibilitychange', syncIntro);
  window.addEventListener('pageshow', syncIntro);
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
      heading.textContent = project ? 'Discuss your project' : 'Email ATW';
      message.textContent = project ? 'Specify the platform, operational workflow, or brand initiative you would like to discuss.' : 'Copy the address or open a new message in Gmail.';
      composeUrl.searchParams.set('su', project ? 'ATW project consultation' : 'Enquiry via anjalowilson.com');
      const service = link.dataset.service;
      if (service) {
        heading.textContent = service;
        message.textContent = `Outline your objectives for ${service.toLowerCase()} to receive a structured technical and commercial proposal.`;
        composeUrl.searchParams.set('su', `ATW · ${service} proposal`);
      }
      if (project) composeUrl.searchParams.set('body',`Hello,\n\n${service ? 'Service: ' + service + '\n' : ''}Organisation or initiative:\nObjectives and scope:\nTarget launch date:\nLinks or references:\n\nThanks,`);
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
    document.body.classList.toggle('at-closing-end', entry.isIntersecting);
  }, {rootMargin:'0px 0px 2px'}).observe(closing.querySelector('.closing-end'));
  let nearby = false;
  function syncClosingFrame() {
    const time = film.currentTime;
    closing.classList.toggle('show-tease', time >= 5.7 && time < 7.15);
    closing.classList.toggle('show-soon', time >= 7.4);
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
  film.addEventListener('local-video', syncClosingFilm);
  document.addEventListener('click', () => { if (film.paused && nearby) syncClosingFilm(); });
  film.addEventListener('playing', () => closing.classList.remove('closing-fallback'));
  film.addEventListener('error', () => closing.classList.add('closing-fallback'));
  for (const event of ['timeupdate', 'seeking', 'seeked']) {
    film.addEventListener(event, syncClosingFrame);
  }
  new IntersectionObserver(([entry]) => {
    nearby = entry.isIntersecting;
    closing.classList.toggle('show-brand', nearby);
    syncClosingFilm();
  }, {rootMargin:'0px 0px 60px'}).observe(closing);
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
      const density = ATWOptics.ratio();
      canvas.width = Math.round(width*density);
      canvas.height = Math.round(height*density);
      ink.setTransform(density,0,0,density,0,0);
      draw();
    }

    function schedule() {
      if (!frame && nearby && !document.hidden && canAnimate()) frame = ATWOptics.request(tick);
    }

    function tick(now) {
      frame = 0;
      if (!nearby || document.hidden || !canAnimate()) { previous = 0; return; }
      const delta = previous ? (now - previous)/1000 : 0;
      previous = now;
      time += Math.min(.05, delta);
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
        ATWOptics.cancel(frame);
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
        if (!frame) frame = ATWOptics.request(animate);
      } else {
        ATWOptics.cancel(frame);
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
    const phoneLayout = matchMedia('(max-width:700px)');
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
      // On phones the hero copy sits below the office scene, so the landscape rises behind it.
      const copy = phoneLayout.matches && hero.querySelector('.hero-bottom');
      const start = copy ? top(copy) : top(hero) + hero.offsetHeight;
      const end = document.documentElement.scrollHeight - innerHeight;
      anchors = [start, top(ecosystem), top(categories), end];
      wake();
    }

    function resize() {
      width = canvas.clientWidth || innerWidth;
      height = canvas.clientHeight || innerHeight;
      const ratio = ATWOptics.ratio();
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
      const delta = lastTime === undefined ? 16.67 : Math.min(50, now - lastTime);
      lastTime = now;
      if (!motion || progress === undefined || Math.abs(target - progress) < .0005) progress = target;
      else progress += (target - progress) * (1 - .94 ** (delta / 16.67));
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
      if (!frame && !document.hidden) frame = ATWOptics.request(render);
    }

    Promise.all(planes).then(bitmaps => { art = bitmaps; resize(); });
    addEventListener('scroll', wake, {passive:true});
    addEventListener('resize', resize, {passive:true});
    new ResizeObserver(measure).observe(document.body);
    new ResizeObserver(resize).observe(canvas);
    document.addEventListener('visibilitychange', wake);
    document.addEventListener('studio-motion', wake);
    reduced.addEventListener('change', wake);
  }
}

function mountLandscape3D(canvas, T) {
  const renderer = new T.WebGLRenderer({canvas, antialias:false, powerPreference:'high-performance'});
  ATWOptics.calibrate(T, renderer);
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
  const dawn = new T.DirectionalLight(0xe69d5c,2.4);
  dawn.position.set(-12,5,-18);
  const lantern = new T.PointLight(0x5bb8d6,55,16,2);
  const silverRim = new T.DirectionalLight(0xc6e4ef,0);
  silverRim.position.set(8,3,-12);
  scene.add(dawn,lantern,silverRim);

  const stone = new T.MeshStandardMaterial({color:0x0b1320, roughness:.75, flatShading:true});
  const caveStone = new T.MeshStandardMaterial({color:0x0d1e2e,roughness:.64,flatShading:true});
  const wetStone = new T.MeshStandardMaterial({color:0x0d1e2e, roughness:.3, metalness:.18, flatShading:true});
  // Chiaroscuro rim: a grazing-angle edge light, burnished amber on the pass and ice-teal in the cavern.
  const rimUniforms = {rimColor:{value:new T.Color(0xe69d5c)}, rimStrength:{value:.55}};
  const amberRim = new T.Color(0xe69d5c), tealRim = new T.Color(0x5bb8d6);
  for (const material of [stone, caveStone, wetStone]) {
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, rimUniforms);
      shader.fragmentShader = 'uniform vec3 rimColor;\nuniform float rimStrength;\n' + shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `float rimFacing = 1. - clamp(dot(normalize(normal), normalize(vViewPosition)), 0., 1.);
        outgoingLight += rimColor * pow(rimFacing, 2.4) * rimStrength * (.35 + .65 * diffuseColor.a);
        #include <opaque_fragment>`);
    };
  }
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
  // Two observers: an architect on the mountain ledge and a second figure deeper in the cavern shaft.
  // Outlines are drawn as smooth splines with human proportions (head about one eighth of the height).
  function figureShape(pose) {
    const coat = pose === 'lookout'
      ? [[.03,.85],[.064,.83],[.112,.812],[.136,.788],[.145,.735],[.143,.66],[.138,.585],[.146,.515],[.153,.44],[.166,.36],[.184,.3],[.176,.279]]
      : [[.03,.85],[.066,.831],[.114,.81],[.14,.784],[.178,.715],[.214,.645],[.222,.604],[.196,.588],[.146,.57],[.142,.5],[.15,.43],[.16,.35],[.171,.292],[.163,.278]];
    const far = pose === 'lookout'
      ? [[.03,.85],[.064,.831],[.11,.814],[.134,.79],[.14,.735],[.137,.655],[.133,.58],[.14,.51],[.146,.44],[.154,.365],[.163,.305],[.155,.281]]
      : [[.03,.85],[.062,.832],[.108,.815],[.131,.792],[.136,.735],[.134,.66],[.13,.585],[.136,.51],[.141,.44],[.149,.37],[.157,.31],[.15,.282]];
    const leg = [[.122,.272],[.076,.268],[.069,.2],[.063,.11],[.058,.045],[.084,.02],[.089,.003],[.022,.002],[.024,.06],[.02,.17],[.013,.258]];
    const right = [[0,1],[.037,.991],[.055,.955],[.053,.905],[.039,.874], ...coat, ...leg, [0,.268]];
    const left = [...leg].reverse().map(([x,y]) => [-x*.97,y]).concat(far.slice().reverse().map(([x,y]) => [-x,y]), [[-.039,.874],[-.054,.908],[-.056,.955],[-.036,.992]]);
    const points = [...right, ...left].map(([x,y]) => new T.Vector2(x,y));
    const shape = new T.Shape();
    shape.moveTo(points[0].x, points[0].y);
    shape.splineThru(points.slice(1).concat(points[0]));
    return shape;
  }
  const coatBreeze={value:0}, coatClock={value:0};
  silhouette.onBeforeCompile=shader=>{
    shader.uniforms.coatBreeze=coatBreeze;
    shader.uniforms.coatClock=coatClock;
    shader.vertexShader='uniform float coatBreeze;\nuniform float coatClock;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      // The coat moves from the hem upward: a slow gust plus two travelling ripples; the legs stay planted.
      float coat=smoothstep(.255,.3,position.y)*(1.-smoothstep(.3,.62,position.y));
      float edge=smoothstep(.06,.17,abs(position.x));
      float ripple=sin(coatClock*2.1+position.y*19.+position.x*11.)*.55+sin(coatClock*3.7-position.y*31.)*.25;
      float lift=coat*edge*(coatBreeze*.85+ripple*.5);
      transformed.x+=lift*.024*(.6+.4*sign(position.x));
      transformed.y+=coat*edge*abs(ripple)*.006;
      transformed.z+=coat*edge*ripple*.022;
    `);
  };
  const figureDepth={depth:.05,bevelEnabled:true,bevelSize:.009,bevelThickness:.013,bevelSegments:3,curveSegments:10};
  const person=new T.ExtrudeGeometry(figureShape('lookout'),figureDepth);
  const architect=mesh(person,silhouette,[-2.9,-1.67,-8.1],[1.18,1.18,1.18],-.24);
  const observerGeometry=new T.ExtrudeGeometry(figureShape('observer'),figureDepth);
  formation(rockGeometry, wetStone, [2.35,-2.5,-49.3],[1.25,.62,1.05],.6,0);
  const observer=mesh(observerGeometry,silhouette,[2.42,-1.94,-49.4],[-.93,.93,.93],.3);

  for (let i=0; i<14; i++) {
    const side = i%2 ? -1 : 1;
    const z = -28-i*4.1;
    formation(rockGeometry, caveStone, [side*(5.3+i%3),1,z],[3.4,6.7,5.1],i*.8);
    formation(rockGeometry, wetStone, [side*(2.9+i%4),-3.45,z],[2.6,1.65,3.4],i*.4);
    const tooth = formation(peakGeometry, caveStone, [side*(1.3+i%4),4.5,z-1.2],[.75+i%3*.4,1.5+i%4*.36,1.2],i*.5);
    tooth.rotation.z = Math.PI + side*.18;
    formation(rockGeometry, caveStone, [0,6.7,z],[5.2,2.65,5.3],i*.7,side);
  }

  // Volumetric mist shafts falling through openings in the cavern ceiling.
  const shaftTint = {value:0};
  const shaftMaterial = new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending, side:T.DoubleSide, fog:false,
    uniforms:{tint:shaftTint, clock:{value:0}, color:{value:new T.Color(0x5bb8d6)}},
    vertexShader:`varying vec2 vUv; varying float vFacing;
      void main(){ vUv=uv; vec4 view=modelViewMatrix*vec4(position,1.);
        vec3 n=normalize(normalMatrix*normal); vFacing=abs(dot(n,normalize(-view.xyz)));
        gl_Position=projectionMatrix*view; }`,
    fragmentShader:`varying vec2 vUv; varying float vFacing; uniform float tint, clock; uniform vec3 color;
      void main(){
        float along = smoothstep(0.,.35,vUv.y)*(1.-smoothstep(.72,1.,vUv.y));
        float drift = .78 + .22*sin(vUv.y*9. - clock*.0006 + vUv.x*6.2831);
        float body = pow(vFacing, 1.6);
        gl_FragColor = vec4(color, along*body*drift*tint*.16);
      }`,
  });
  const shaftGeometry = new T.CylinderGeometry(.35,2.3,12,24,1,true);
  const shafts = [];
  for (let i=0;i<7;i++) {
    const shaft = new T.Mesh(shaftGeometry, shaftMaterial);
    shaft.position.set((i%2?-1:1)*(.8+(i*1.7)%3.1), 1.2, -31-i*7.4);
    shaft.rotation.z = (i%2?1:-1)*(.08+(i%3)*.05);
    shaft.renderOrder = 2;
    scene.add(shaft); shafts.push(shaft);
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
    // On phones the hero copy sits below the office scene, so the landscape rises behind it.
    const copy = matchMedia('(max-width:700px)').matches && hero.querySelector('.hero-bottom');
    bounds = [(copy ? copy.getBoundingClientRect().top : hero.getBoundingClientRect().bottom) + scrollY,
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
    renderer.setPixelRatio(ATWOptics.ratio());
    const width = canvas.clientWidth || innerWidth, height = canvas.clientHeight || innerHeight;
    renderer.setSize(width,height,false);
    camera.aspect = width / height;
    camera.fov = camera.aspect < .85 ? 64 : 54;
    camera.updateProjectionMatrix();
    measure();
  }
  function wake() {
    if (!frame && !document.hidden) frame=ATWOptics.request(draw);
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
    if (motion && progress === target && now - lastTime < 65 && ATWOptics.prioritiseVideo()) {
      wake();
      return;
    }
    const delta = lastTime === undefined ? 16.67 : Math.min(50,now-lastTime);
    const weight = 1-.94**(delta/16.67); // lerp 0.06 per 60 Hz frame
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
    silverRim.intensity=2.15*caveLight;
    rimUniforms.rimColor.value.copy(amberRim).lerp(tealRim,caveLight);
    rimUniforms.rimStrength.value=(.55+.25*caveLight)*(1-.55*clamp((progress-.72)/.28));
    shaftTint.value=caveLight*(1-clamp((progress-.68)/.22));
    shaftMaterial.uniforms.clock.value=clock;
    for (const shaft of shafts) shaft.visible=shaftTint.value>.01;
    lantern.intensity=106*caveLight*(1-.7*clamp((progress-.7)/.3));
    scene.fog.color.setRGB(.018,.026,.038);
    scene.fog.density=.025+.065*clamp((progress-.66)/.34);
    progressUniform.value=progress;
    if (motion) clock += delta;
    coatBreeze.value=Math.sin(clock*.0019)*.72+Math.sin(clock*.0031)*.28;
    coatClock.value=clock*.001;
    architect.rotation.z=Math.sin(clock*.00071)*.007;
    observer.rotation.z=Math.sin(clock*.00063+1.7)*.006;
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
    new ResizeObserver(resize).observe(canvas);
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


// Hero atmosphere: drifting studio dust, discipline pins after the first full intro, and a zoom exit on scroll.
{
  const stage = document.querySelector('#intro');
  const hero = stage?.closest('.hero');
  const video = stage?.querySelector('.stage-video');
  const desk = stage?.querySelector('.office-shot');
  const hud = stage?.querySelector('.studio-hud');
  const dust = stage?.querySelector('.hero-dust');
  if (stage && hero && video && desk && hud && dust) {
    const ink = dust.getContext('2d');
    const touchLayout = matchMedia('(hover: none), (max-width: 700px)');
    const placeHud = () => {
      const parent = touchLayout.matches ? stage : desk;
      if (hud.parentElement !== parent) parent.append(hud);
    };
    hud.hidden = false;
    placeHud();
    touchLayout.addEventListener('change', placeHud);

    // Pins appear once the intro has played through, or immediately when motion is reduced.
    let lastTime = 0, introDone = false;
    const finishIntro = () => {
      if (introDone) return;
      introDone = true;
      stage.toggleAttribute('data-intro-complete', true);
    };
    video.addEventListener('timeupdate', () => {
      const time = video.currentTime, length = video.duration;
      if ((length && time >= length - .2) || time + 1 < lastTime) finishIntro();
      lastTime = time;
    });
    video.addEventListener('ended', finishIntro);
    video.addEventListener('error', finishIntro);
    if (reduced.matches) finishIntro();
    reduced.addEventListener('change', () => { if (reduced.matches) finishIntro(); });

    // Light sources in office-shot coordinates: the pendant lamp and the dual monitors.
    const lamp = {x:.468, y:.17}, screens = {x:.47, y:.38};
    const motes = Array.from({length:110}, (_, i) => {
      const r = n => { const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v); };
      return {x:r(1), y:r(2), z:.35 + r(3) * .65, size:.5 + r(4) * 1.3, phase:r(5) * 6.283, speed:.4 + r(6) * .8};
    });
    let width = 0, height = 0, ratio = 1, visible = true, frame = 0, clock = 0, last = 0;
    let tiltX = 0, tiltY = 0, aimX = 0, aimY = 0;

    function size() {
      width = stage.clientWidth; height = stage.clientHeight;
      ratio = Math.min(1.5, ATWOptics.ratio());
      dust.width = Math.round(width * ratio); dust.height = Math.round(height * ratio);
      ink.setTransform(ratio, 0, 0, ratio, 0, 0);
      wake();
    }
    function toStage(point) {
      const shot = desk.getBoundingClientRect(), box = stage.getBoundingClientRect();
      return {x: shot.left - box.left + point.x * shot.width, y: shot.top - box.top + point.y * shot.height, scale: shot.width};
    }
    function paint(now) {
      frame = 0;
      if (ATWOptics.prioritiseVideo() && now - last < 120) {
        wake();
        return;
      }
      const dt = last ? Math.min(.05, (now - last) / 1000) : 1 / 60;
      last = now;
      const moving = canAnimate();
      if (moving) clock += dt;
      const ease = 1 - Math.pow(.9, dt * 60);
      tiltX += ((moving ? aimX : 0) - tiltX) * ease;
      tiltY += ((moving ? aimY : 0) - tiltY) * ease;
      dust.style.transform = `perspective(900px) translate3d(${(tiltX * 10).toFixed(2)}px,${(tiltY * 7).toFixed(2)}px,0) rotateY(${(tiltX * 1.5).toFixed(3)}deg) rotateX(${(-tiltY * 1.5).toFixed(3)}deg)`;
      ink.clearRect(0, 0, width, height);
      const warm = toStage(lamp), cool = toStage(screens);
      const night = stage.dataset.phase === 'night' ? 1 : .45;
      for (const m of motes) {
        const x = ((m.x + Math.sin(clock * .05 * m.speed + m.phase) * .02 + clock * .004 * m.speed) % 1) * width + tiltX * 14 * m.z;
        const y = ((m.y - clock * .006 * m.speed + 1) % 1) * height + Math.sin(clock * .3 * m.speed + m.phase) * 4 + tiltY * 10 * m.z;
        const lampGlow = Math.exp(-(((x - warm.x) / (warm.scale * .17)) ** 2 + ((y - warm.y - warm.scale * .1) / (warm.scale * .2)) ** 2));
        const screenGlow = Math.exp(-(((x - cool.x) / (cool.scale * .14)) ** 2 + ((y - cool.y) / (cool.scale * .08)) ** 2));
        const alpha = (.05 + .5 * lampGlow + .32 * screenGlow) * m.z * night * (.75 + .25 * Math.sin(clock * 1.7 * m.speed + m.phase));
        if (alpha < .012) continue;
        const tone = lampGlow >= screenGlow ? '255,214,160' : '170,205,255';
        ink.fillStyle = `rgba(${tone},${alpha.toFixed(3)})`;
        ink.beginPath();
        ink.arc(x, y, m.size * m.z, 0, 6.2832);
        ink.fill();
      }
      if (moving && visible && !document.hidden) wake();
    }
    function wake() { if (!frame && visible && !document.hidden) frame = ATWOptics.request(paint); }

    // Scroll exit: push in from 1.0 to 1.14 and draw an obsidian vignette as the hero leaves the viewport.
    let exitFrame = 0, exitZoom = '', exitVeil = '';
    const veil = stage.querySelector('.hero-exit-veil');
    function queueExit() {
      if (!exitFrame) exitFrame = ATWOptics.request(exit);
    }
    function exit() {
      exitFrame = 0;
      const box = hero.getBoundingClientRect();
      const progress = Math.max(0, Math.min(1, -box.top / Math.max(1, box.height * .9)));
      const eased = progress * progress * (3 - 2 * progress);
      // Write only when the value changes, and on the elements that use it, so scrolling
      // elsewhere on the page never restyles the whole intro.
      const zoom = canAnimate() ? (1 + .14 * eased).toFixed(4) : '1', shade = eased.toFixed(3);
      if (zoom !== exitZoom) { exitZoom = zoom; desk.style.setProperty('--exit-zoom', zoom); }
      if (shade !== exitVeil) { exitVeil = shade; (veil || stage).style.setProperty('--exit-veil', shade); }
    }

    stage.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch') return;
      const box = stage.getBoundingClientRect();
      aimX = Math.max(-1, Math.min(1, (event.clientX - box.left) / box.width * 2 - 1));
      aimY = Math.max(-1, Math.min(1, (event.clientY - box.top) / box.height * 2 - 1));
      wake();
    }, {passive:true});
    stage.addEventListener('pointerleave', () => { aimX = aimY = 0; wake(); });
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); }).observe(stage);
    new ResizeObserver(size).observe(stage);
    addEventListener('scroll', queueExit, {passive:true});
    addEventListener('resize', queueExit, {passive:true});
    document.addEventListener('visibilitychange', wake);
    document.addEventListener('studio-motion', () => { exit(); wake(); });
    size(); exit();
  }
}

// Depth scroll: every portfolio page beyond home pulls copy, headings and media through a damped focal plane.
{
  const body = document.body;
  const page = body.dataset.portfolioPage;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  if (page && page !== 'home' && !calm.matches) {
    const kinds = [
      ['type', 'h1,h2,h3,.portal-category,.web-kicker,.tesseract-label,.automotive-eyebrow,.work-map-title'],
      ['copy', 'p,.portal-story,.web-copy,.tesseract-copy,.orbit-copy,.showcase-copy,li'],
      ['media', page === 'brand' ? 'img' : 'img,video']
    ];
    const skip = 'nav,button,.studio-hud,.office-hero,[data-maison-reveal],.web-word,.web-letter,.qame-story,.atelier-copy,.fab-copy,.brand-heading-art,[data-kinetic],[aria-hidden="true"]';
    const items = [];
    const pinned = node => {
      for (let el = node; el && el !== body; el = el.parentElement) {
        const position = getComputedStyle(el).position;
        if (position === 'fixed' || position === 'sticky') return true;
      }
      return false;
    };
    const scan = () => {
      for (const [kind, selector] of kinds) {
        for (const el of document.querySelectorAll(selector)) {
          if (el.dataset.depth || el.closest(skip) || el.parentElement?.closest('[data-depth]') || pinned(el)) continue;
          const style = getComputedStyle(el);
          if (style.translate !== 'none' || style.scale !== 'none') continue;
          el.dataset.depth = kind;
          const props = style.transitionProperty.split(','), times = style.transitionDuration.split(',');
          const moves = props.filter((name, i) => parseFloat(times[i % times.length]) > 0).join(' ');
          const fades = kind !== 'media' && (style.opacity !== '1' || /opacity|\ball\b/.test(moves));
          if (fades || style.animationName !== 'none' || /\ball\b|translate|scale/.test(moves)) { delete el.dataset.depth; continue; }
          items.push({ el, kind, value: 0, lit: false });
        }
      }
    };
    // Positions are read once per layout change (never per frame), so the loop only writes transforms.
    let raf = 0, last = 0, rest = 0, dirty = true;
    const measure = () => {
      dirty = false;
      const y = scrollY;
      for (const item of items) {
        const rect = item.el.getBoundingClientRect();
        item.height = rect.height;
        item.mid = rect.top + rect.height / 2 + y - (item.shift || 0);
      }
    };
    const frame = now => {
      const dt = Math.min(.05, (now - (last || now)) / 1000); last = now;
      if (dirty) measure();
      const view = innerHeight, y = scrollY, mobile = innerWidth < 768, ease = 1 - Math.pow(1 - .11, dt * 60);
      let moving = false;
      for (const item of items) {
        if (!item.height) continue;
        const target = Math.max(-1.4, Math.min(1.4, (item.mid - y) / view * 2 - 1));
        if (Math.abs(target - item.value) < .002 && item.done) continue;
        item.value += (target - item.value) * ease;
        const settled = Math.abs(target - item.value) < .002;
        if (settled) item.value = target; else moving = true;
        item.done = settled;
        // Off-screen items take their final pose once and are then left alone.
        if (Math.abs(item.value) > 1.38 && Math.abs(item.painted ?? 9) > 1.38 && item.painted !== undefined) continue;
        item.painted = item.value;
        const away = Math.abs(item.value), focus = 1 - Math.min(1, Math.max(0, (away - .64) / .6));
        const style = item.el.style;
        if (item.kind === 'media') {
          item.shift = -item.value * (mobile ? 10 : 20);
          style.translate = `0 ${item.shift.toFixed(1)}px`;
          style.scale = (1.1 - .1 * focus + .03 * Math.max(0, -item.value)).toFixed(3);
        } else {
          item.shift = (1 - focus) * Math.sign(item.value) * (mobile ? 10 : 16);
          style.translate = `0 ${item.shift.toFixed(1)}px`;
          style.opacity = (.3 + .7 * focus).toFixed(2);
        }
      }
      if (moving) rest = 0; else rest += 1;
      raf = rest < 6 ? ATWOptics.request(frame) : 0;
    };
    const wake = () => { rest = 0; if (!raf) { last = 0; raf = ATWOptics.request(frame); } };
    const relayout = () => { dirty = true; wake(); };
    const start = () => { scan(); body.classList.add('depth-scroll'); relayout(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    addEventListener('load', () => { scan(); relayout(); });
    setTimeout(() => { scan(); relayout(); }, 1600);
    new ResizeObserver(relayout).observe(document.querySelector('main') || body);
    addEventListener('scroll', wake, { passive: true });
    addEventListener('resize', wake, { passive: true });
  }
}

// Home intro: multi-plane cursor parallax (fine pointers only). The desk, the dust and the copy sit at different depths.
{
  const stage = document.querySelector('#intro');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const planes = stage ? [
    [stage.querySelector('.office-shot'), 11, 7],
    [stage.querySelector('.hero-dust'), 24, 15],
    [stage.querySelector('.hero-bottom'), -6, -4]
  ].filter(([el]) => el) : [];
  if (planes.length && fine.matches) {
    const desk = planes[0][0];
    desk.style.scale = '1.03';
    let aimX = 0, aimY = 0, x = 0, y = 0, raf = 0, last = 0, inView = true;
    const frame = now => {
      const dt = Math.min(.05, (now - (last || now)) / 1000 || 1 / 60); last = now;
      const k = 1 - Math.pow(1 - .08, dt * 60);
      x += (aimX - x) * k; y += (aimY - y) * k;
      for (const [el, dx, dy] of planes) el.style.translate = `${(x * dx).toFixed(2)}px ${(y * dy).toFixed(2)}px`;
      const moving = Math.abs(aimX - x) + Math.abs(aimY - y) > .001;
      raf = moving && inView ? ATWOptics.request(frame) : 0;
      if (!raf) last = 0;
    };
    const wake = () => { if (!raf && inView) raf = ATWOptics.request(frame); };
    stage.addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse' || calm.matches) return;
      const box = stage.getBoundingClientRect();
      aimX = ((event.clientX - box.left) / box.width) * 2 - 1;
      aimY = ((event.clientY - box.top) / box.height) * 2 - 1;
      wake();
    }, { passive: true });
    stage.addEventListener('pointerleave', () => { aimX = aimY = 0; wake(); });
    new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; if (inView) wake(); }).observe(stage);
  }
}

// Shining descriptions: each letter lights up once as the copy comes into view, then a slow light wave keeps passing through it.
{
  const copy = document.querySelectorAll('.skills-lead,.skills-craft,.skills-pillar > p,.work-index-grid p');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  if (copy.length && !still.matches && 'IntersectionObserver' in window) {
    const ignite = p => {
      const text = p.textContent;
      const letters = document.createElement('span');
      letters.className = 'shine-letters';
      letters.setAttribute('aria-hidden', 'true');
      const total = text.replace(/\s/g, '').length;
      const step = Math.min(38, 3600 / Math.max(total, 1));
      let index = 0;
      for (const part of text.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) { letters.append(part); continue; }
        const word = document.createElement('span');
        word.className = 'shine-word';
        for (const character of part) {
          const letter = document.createElement('span');
          letter.className = 'shine-letter';
          letter.textContent = character;
          letter.style.animationDelay = Math.round(index++ * step) + 'ms';
          word.append(letter);
        }
        letters.append(word);
      }
      const spoken = document.createElement('span');
      spoken.className = 'shine-spoken';
      spoken.textContent = text;
      p.replaceChildren(spoken, letters);
      p.classList.add('is-igniting');
      // Once every letter has lit, hand back plain text so the continuous wave costs one layer, not hundreds.
      setTimeout(() => {
        p.textContent = text;
        p.classList.remove('is-igniting');
        p.classList.add('is-shining');
      }, index * step + 2800);
    };
    const lit = new WeakSet();
    const watch = new IntersectionObserver(entries => {
      for (const entry of entries) {
        // The light wave only runs while the paragraph is on screen.
        entry.target.classList.toggle('is-onscreen', entry.isIntersecting);
        if (!entry.isIntersecting || lit.has(entry.target) || entry.intersectionRatio < .35) continue;
        lit.add(entry.target);
        ignite(entry.target);
      }
    }, { threshold: [0, .35] });
    copy.forEach(p => { p.classList.add('shine-copy'); watch.observe(p); });
  }
}

// Brand reel: a full 360° 3D drum of brand films, seen slightly from above. Scrolling through
// the section turns the drum (with a gentle zoom); left alone it turns by itself to the next
// film, rests while that film plays (the Buhaira film plays to its end), then turns again. Only
// the front film loads and plays. Drag, swipe, buttons and arrow keys also turn it, and a
// click opens a film full-bleed at its true shape.
{
  const reel = document.querySelector('.brand-reel');
  if (reel) {
    const stage = reel.querySelector('.reel-stage');
    const ring = reel.querySelector('.reel-ring');
    const focus = reel.querySelector('.reel-focus');
    const caption = reel.querySelector('.reel-caption');
    const pauseButton = reel.querySelector('.reel-pause');
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const originals = [...ring.querySelectorAll('.reel-card')];
    const cards = [...originals];
    // Repeat the set so the drum is full and turns without a seam.
    while (cards.length < 10) {
      for (const card of originals) {
        const copy = card.cloneNode(true);
        for (const name of ['role', 'aria-roledescription', 'aria-label']) copy.removeAttribute(name);
        copy.setAttribute('aria-hidden', 'true');
        ring.append(copy);
        cards.push(copy);
      }
    }
    const count = cards.length;
    const MOVE = 2400, REST = 3200, FULL_CAP = 30000, SCROLL_TURN = 180;
    const ease = t => .5 - Math.cos(Math.PI * t) / 2;
    const wrap = d => ((d % 360) + 540) % 360 - 180;
    const index = n => ((n % count) + count) % count;
    // angle = own turning (auto, drag, buttons) + the turn that scrolling adds.
    let own = 0, scrollTurn = 0, angle = 0, radius = 0, theta = [], degPerPx = 1;
    let frame = 0, tween = null, restUntil = 0, restStart = 0, scrolledAt = 0, zoom = 1;
    let paused = still.matches, inView = false, centre = -1, playing = null, open = null, closeTimer = 0;
    let drag = null, dragged = false, hovered = null;
    const lean = {x: 0, y: 0, tx: 0, ty: 0};
    pauseButton.setAttribute('aria-pressed', String(paused));

    function layout() {
      const gap = innerWidth <= 768 ? 12 : 18;
      const widths = cards.map(card => card.offsetWidth || 240);
      const total = widths.reduce((sum, w) => sum + w + gap, 0);
      radius = total / (2 * Math.PI);
      degPerPx = 360 / total;
      let run = 0;
      theta = widths.map(w => { const at = (run + w / 2) * degPerPx; run += w + gap; return at; });
      cards.forEach((card, i) => { card.style.transform = `rotateY(${theta[i].toFixed(3)}deg) translateZ(${radius.toFixed(1)}px)`; });
      stage.style.perspective = Math.max(900, radius * 1.7).toFixed(0) + 'px';
      centre = -1;
      draw();
    }
    const nearest = at => {
      let best = 0, gap = 999;
      theta.forEach((t, i) => { const d = Math.abs(wrap(t - at)); if (d < gap) { gap = d; best = i; } });
      return best;
    };
    // The own-angle that brings card i to the front, by the shortest way round.
    const ownFor = (i, from = own) => from + wrap(theta[i] - (from + scrollTurn));

    function startFilm(card) {
      const film = card.querySelector('.reel-film');
      if (!film.getAttribute('src')) film.src = film.dataset.source;
      const begin = () => {
        const start = parseFloat(card.dataset.start) || 0;
        if (start && film.duration > start && film.currentTime < start) film.currentTime = start;
        if (film.videoWidth) card.dataset.shape = film.videoWidth / film.videoHeight >= 1.2 ? 'wide' : 'tall';
      };
      if (film.readyState >= 1) begin(); else film.addEventListener('loadedmetadata', begin, {once: true});
      film.addEventListener('playing', () => { if (playing === card) card.toggleAttribute('data-playing', true); }, {once: true});
      film.play().catch(() => {});
      playing = card;
    }
    function stopFilm(card) {
      if (!card) return;
      card.removeAttribute('data-playing');
      if (open?.card === card) return;
      const film = card.querySelector('.reel-film');
      film.pause();
      film.removeAttribute('src');
      film.load();
      if (playing === card) playing = null;
    }
    function draw() {
      angle = own + scrollTurn;
      ring.style.transform = `scale(${zoom.toFixed(4)}) translateZ(${(-radius).toFixed(1)}px) rotateX(${(-7 + lean.y * 3).toFixed(2)}deg) rotateY(${(-angle - lean.x * 4).toFixed(2)}deg)`;
      const now = nearest(angle);
      if (now === centre) return;
      centre = now;
      cards.forEach((card, i) => {
        let d = Math.abs(i - centre);
        d = Math.min(d, count - d);
        card.dataset.d = d;
        card.toggleAttribute('data-centre', d === 0);
      });
      if (playing !== cards[centre]) {
        stopFilm(playing);
        if (inView && !document.hidden) startFilm(cards[centre]);
      }
    }
    // A film marked data-play="full" holds the drum until it has played to the end.
    function rested(now) {
      const card = cards[centre];
      if (card?.dataset.play !== 'full') return now >= restUntil;
      const film = card.querySelector('.reel-film');
      if (now - restStart > FULL_CAP) return true;
      return film.ended || (film.duration > 0 && film.currentTime >= film.duration - .15 && film.paused);
    }
    function settle(now) {
      restStart = now;
      restUntil = now + REST;
      const card = cards[centre];
      if (card?.dataset.play === 'full') {
        const film = card.querySelector('.reel-film');
        if (film.getAttribute('src') && film.currentTime > .5) { film.currentTime = 0; film.play().catch(() => {}); }
      }
    }
    function readScroll() {
      const box = reel.getBoundingClientRect();
      const track = box.height - stage.offsetHeight;
      const progress = track > 0 ? Math.min(1, Math.max(0, -box.top / track)) : 0;
      // Zoom gently in as the reel arrives, a touch out as it leaves; never more than ~8%.
      const arrive = Math.min(1, Math.max(0, 1 - box.top / innerHeight));
      const leave = Math.min(1, Math.max(0, (box.bottom - innerHeight * .2) / (innerHeight * .8)));
      const target = .92 + .08 * ease(Math.min(arrive, leave)) + .03 * Math.sin(Math.PI * progress);
      return {turn: progress * SCROLL_TURN, zoom: still.matches ? 1 : target};
    }
    function tick(now) {
      frame = 0;
      lean.x += (lean.tx - lean.x) * .1;
      lean.y += (lean.ty - lean.y) * .1;
      const read = readScroll();
      if (Math.abs(read.turn - scrollTurn) > .01) { scrollTurn = read.turn; scrolledAt = now; tween = null; }
      zoom += (read.zoom - zoom) * .14;
      if (drag?.live) {
        // The pointer owns the drum while dragging.
      } else if (tween) {
        const t = Math.min(1, (now - tween.start) / tween.duration);
        own = tween.from + (tween.to - tween.from) * ease(t);
        if (t >= 1) { tween = null; draw(); settle(now); }
      } else if (now - scrolledAt < 260) {
        // Still scrolling: hold the auto turn back.
        restUntil = Math.max(restUntil, now + 900);
      } else if (Math.abs(wrap(theta[nearest(angle)] - angle)) > .05) {
        // Scrolling (or a drag) stopped between films: ease onto the nearest one.
        const to = ownFor(nearest(angle));
        tween = {from: own, to, start: now, duration: 700};
      } else if (!paused && !open && !still.matches && rested(now)) {
        tween = {from: own, to: ownFor(index(centre + 1)), start: now, duration: MOVE};
      }
      draw();
      if (inView && !document.hidden) frame = requestAnimationFrame(tick);
    }
    function wake() { if (!frame && inView && !document.hidden) frame = requestAnimationFrame(tick); }
    function nudge(cardsAway) {
      const from = tween ? nearest(tween.to + scrollTurn) : centre;
      const target = index(from + cardsAway);
      const to = ownFor(target, tween ? tween.to : own);
      if (still.matches) { own = to; tween = null; draw(); return; }
      tween = {from: own, to, start: performance.now(), duration: 900 + 250 * (Math.abs(cardsAway) - 1)};
      wake();
    }

    function box(film) {
      const bounds = stage.getBoundingClientRect();
      const ratio = film.videoWidth && film.videoHeight ? film.videoWidth / film.videoHeight
        : (film.closest('[data-shape]')?.dataset.shape === 'tall' ? 9 / 16 : 16 / 9);
      let width, height;
      if (ratio >= 1.2) { width = bounds.width; height = Math.min(bounds.height, width / ratio); }
      else { height = bounds.height * (innerWidth <= 768 ? .82 : .9); width = Math.min(bounds.width, height * ratio); height = width / ratio; }
      return {bounds, width, height, left: (bounds.width - width) / 2, top: (bounds.height - height) / 2};
    }
    function place(film, shape) {
      Object.assign(film.style, {left: shape.left + 'px', top: shape.top + 'px', width: shape.width + 'px', height: shape.height + 'px'});
    }
    function expand(card) {
      if (playing !== card) { stopFilm(playing); startFilm(card); }
      const film = card.querySelector('.reel-film');
      const shape = box(film);
      const from = card.getBoundingClientRect();
      const top = from.top - shape.bounds.top - shape.top, left = from.left - shape.bounds.left - shape.left;
      const inset = [top, shape.width - left - from.width, shape.height - top - from.height, left].map(v => Math.max(0, v).toFixed(1) + 'px');
      focus.style.setProperty('--reel-from', `inset(${inset.join(' ')} round 16px)`);
      place(film, shape);
      focus.replaceChildren(film);
      focus.classList.add('is-on');
      hovered?.removeAttribute('data-hover'); hovered = null;
      film.play().catch(() => {});
      caption.replaceChildren(...[...card.querySelector('.reel-copy').children].map(node => node.cloneNode(true)));
      focus.getBoundingClientRect();
      requestAnimationFrame(() => { focus.classList.add('is-open'); caption.classList.add('is-on'); });
      open = {card, film};
      clearTimeout(closeTimer);
      // The full film stays open until it ends; the others for a short beat.
      if (card.dataset.play === 'full') {
        film.addEventListener('ended', function done() { if (open?.film === film) collapse(); }, {once: true});
        closeTimer = setTimeout(() => collapse(), FULL_CAP);
      } else {
        closeTimer = setTimeout(() => collapse(), (parseFloat(card.dataset.hold) || 4.5) * 1000 + 750);
      }
    }
    function collapse(instant) {
      clearTimeout(closeTimer);
      if (!open) return;
      const {card, film} = open;
      caption.classList.remove('is-on');
      focus.classList.remove('is-open');
      const finish = () => {
        if (open?.film !== film) return;
        film.removeAttribute('style');
        card.append(film);
        focus.classList.remove('is-on');
        open = null;
        if (inView && !document.hidden && playing === card && card === cards[centre]) {
          if (film.ended) restStart = restUntil = 0; else film.play().catch(() => {});
        } else stopFilm(card);
        wake();
      };
      if (instant === true || still.matches) finish(); else setTimeout(finish, 760);
    }

    reel.querySelector('.reel-prev').addEventListener('click', () => { collapse(); nudge(-1); });
    reel.querySelector('.reel-next').addEventListener('click', () => { collapse(); nudge(1); });
    pauseButton.addEventListener('click', () => {
      paused = !paused;
      pauseButton.setAttribute('aria-pressed', String(paused));
      pauseButton.setAttribute('aria-label', paused ? 'Play the reel' : 'Pause the reel');
      wake();
    });
    ring.addEventListener('click', event => {
      if (dragged) { dragged = false; return; }
      const card = event.target.closest('.reel-card');
      if (!card || open) return;
      if (card === cards[centre]) { expand(card); return; }
      let delta = cards.indexOf(card) - centre;
      if (delta > count / 2) delta -= count;
      if (delta < -count / 2) delta += count;
      nudge(delta);
      const wait = still.matches ? 0 : (tween ? tween.duration : 900) + 80;
      setTimeout(() => { if (!open && cards[centre] === card) expand(card); }, wait);
    });
    focus.addEventListener('click', () => collapse());

    // Drag or swipe the drum round; on release it coasts and settles on the nearest film.
    stage.addEventListener('pointerdown', event => {
      if (open || event.button > 0 || event.target.closest('.reel-controls')) return;
      drag = {x: event.clientX, y: event.clientY, own, last: event.clientX, at: performance.now(), speed: 0, live: false};
      dragged = false;
    }, {passive: true});
    addEventListener('pointermove', event => {
      if (!drag) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (!drag.live) {
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
        if (Math.abs(dx) < 8) return;
        drag.live = dragged = true; tween = null; drag.own = own; drag.x = event.clientX; collapse(); wake();
        return;
      }
      const now = performance.now();
      drag.speed = (event.clientX - drag.last) / Math.max(8, now - drag.at);
      drag.last = event.clientX; drag.at = now;
      own = drag.own - (event.clientX - drag.x) * degPerPx;
    }, {passive: true});
    function release() {
      if (!drag) return;
      const was = drag;
      drag = null;
      if (!was.live) return;
      const coast = own - was.speed * 260 * degPerPx;
      const to = ownFor(nearest(coast + scrollTurn), coast);
      tween = {from: own, to, start: performance.now(), duration: 900};
      wake();
    }
    addEventListener('pointerup', release, {passive: true});
    addEventListener('pointercancel', release, {passive: true});

    // Hover: the card under the pointer lifts out of the shade with a warm spotlight, and the
    // drum leans slightly toward the pointer. No custom cursor.
    stage.addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse') return;
      const bounds = stage.getBoundingClientRect();
      lean.tx = ((event.clientX - bounds.left) / bounds.width - .5) * 2;
      lean.ty = ((event.clientY - bounds.top) / bounds.height - .5) * 2;
      const card = open ? null : event.target.closest?.('.reel-card');
      if (card !== hovered) { hovered?.removeAttribute('data-hover'); hovered = card; card?.toggleAttribute('data-hover', true); }
      if (card) {
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--mx', ((event.clientX - rect.left) / rect.width * 100).toFixed(1) + '%');
        card.style.setProperty('--my', ((event.clientY - rect.top) / rect.height * 100).toFixed(1) + '%');
      }
    }, {passive: true});
    stage.addEventListener('pointerleave', () => {
      lean.tx = lean.ty = 0;
      hovered?.removeAttribute('data-hover'); hovered = null;
    }, {passive: true});

    let wheelAt = 0;
    stage.addEventListener('wheel', event => {
      if (Math.abs(event.deltaX) < 30 || Math.abs(event.deltaX) < Math.abs(event.deltaY)) return;
      const now = performance.now();
      if (now - wheelAt < 700) return;
      wheelAt = now;
      collapse();
      nudge(event.deltaX > 0 ? 1 : -1);
    }, {passive: true});
    reel.addEventListener('keydown', event => {
      if (event.key === 'ArrowRight') { collapse(); nudge(1); event.preventDefault(); }
      if (event.key === 'ArrowLeft') { collapse(); nudge(-1); event.preventDefault(); }
      if (event.key === 'Escape') collapse();
    });

    function sleep() {
      cancelAnimationFrame(frame);
      frame = 0;
      collapse(true);
      stopFilm(playing);
    }
    function resume() {
      if (centre >= 0 && playing !== cards[centre]) startFilm(cards[centre]);
      wake();
    }
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting === inView) return;
      inView = entry.isIntersecting;
      if (inView && !document.hidden) resume(); else sleep();
    }, {threshold: 0, rootMargin: '-15% 0px'}).observe(reel);
    document.addEventListener('visibilitychange', () => { if (document.hidden) sleep(); else if (inView) resume(); });
    new ResizeObserver(() => { layout(); if (open) place(open.film, box(open.film)); }).observe(stage);
    const first = readScroll();
    scrollTurn = first.turn; zoom = first.zoom;
    layout();
  }
}

// Client ring: rests while offscreen so it costs nothing out of view.
{
  const ring = document.querySelector('.client-ring');
  if (ring) new IntersectionObserver(([entry]) => ring.classList.toggle('is-asleep', !entry.isIntersecting)).observe(ring);
}

// Services + products: reveal, kinetic titles, spring tilt, rim glow, magnetic arrows.
{
  const offer = document.querySelector('.studio-offer');
  if (offer) {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    new IntersectionObserver(([e]) => offer.classList.toggle('is-live', e.isIntersecting), { rootMargin: '10% 0px' }).observe(offer);
    const reveal = new IntersectionObserver(entries => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); reveal.unobserve(e.target); }
    }, { threshold: .18 });
    offer.querySelectorAll('[data-kinetic]').forEach(el => reveal.observe(el));
    offer.querySelectorAll('.offer-card').forEach((el, i) => el.style.setProperty('--d', i));
    offer.querySelectorAll('.mono').forEach((el, i) => { el.style.setProperty('--d', i); el.firstElementChild.style.setProperty('--d', i); });

    // Titles split into letters so hover can open their spacing with transforms alone.
    for (const h of offer.querySelectorAll('.offer-card h3')) {
      const text = h.textContent; let k = 0;
      h.setAttribute('aria-label', text);
      h.innerHTML = text.split(' ').map(word => `<span class="kw" aria-hidden="true">${[...word].map(ch => `<span class="kc" style="--k:${k++}">${ch.replace(/&/, '&amp;')}</span>`).join('')}</span>`).join(' ');
    }

    if (!still && matchMedia('(hover: hover) and (pointer: fine)').matches) {
      const items = [
        ...[...offer.querySelectorAll('.offer-card')].map(el => ({ el, tilt: 7, persp: 1000, spot: el.querySelector('.oc-spot'), sheen: el.querySelector('.oc-sheen'), link: el.querySelector('a'), arrow: el.querySelector('a span') })),
        ...[...offer.querySelectorAll('.mono-card')].map(el => ({ el, tilt: 11, persp: 800, spot: el.querySelector('.oc-spot') }))
      ];
      for (const it of items) Object.assign(it, { rx: 0, ry: 0, vx: 0, vy: 0, tx: 0, ty: 0, ax: 0, ay: 0, aw: 0, gx: 0, gy: 0, gw: 0, hot: false });
      let raf = 0, last = 0;
      const step = now => {
        const dt = Math.min(2.5, (now - (last || now)) / 16.67); last = now;
        let busy = false;
        for (const it of items) {
          // Damped spring: a little overshoot, then settles.
          it.vx = (it.vx + (it.tx - it.rx) * .085 * dt) * Math.pow(.8, dt);
          it.vy = (it.vy + (it.ty - it.ry) * .085 * dt) * Math.pow(.8, dt);
          it.rx += it.vx * dt; it.ry += it.vy * dt;
          const f = 1 - Math.pow(.82, dt);
          it.ax += (it.gx - it.ax) * f; it.ay += (it.gy - it.ay) * f; it.aw += (it.gw - it.aw) * f;
          const moving = Math.abs(it.tx - it.rx) + Math.abs(it.ty - it.ry) + Math.abs(it.vx) + Math.abs(it.vy) > .01
            || Math.abs(it.gx - it.ax) + Math.abs(it.gy - it.ay) + Math.abs(it.gw - it.aw) > .05;
          if (!moving && !it.hot) {
            if (it.painted) { it.el.style.transform = ''; if (it.link) { it.link.style.transform = ''; it.arrow.style.transform = ''; } it.painted = false; }
            continue;
          }
          busy = busy || moving;
          it.painted = true;
          it.el.style.transform = `perspective(${it.persp}px) rotateX(${it.rx.toFixed(2)}deg) rotateY(${it.ry.toFixed(2)}deg)`;
          if (it.link) {
            it.link.style.transform = `translate3d(${it.ax.toFixed(1)}px,${it.ay.toFixed(1)}px,0)`;
            it.arrow.style.transform = `translate3d(${it.aw.toFixed(1)}px,0,0)`;
          }
        }
        raf = busy ? requestAnimationFrame(step) : 0;
        if (!raf) last = 0;
      };
      const kick = () => { if (!raf) raf = requestAnimationFrame(step); };
      for (const it of items) {
        it.el.addEventListener('pointerenter', () => { it.box = it.el.getBoundingClientRect(); it.hot = true; it.el.classList.add('is-hot'); kick(); });
        it.el.addEventListener('pointermove', e => {
          const b = it.box || (it.box = it.el.getBoundingClientRect());
          const x = e.clientX - b.left, y = e.clientY - b.top;
          it.ty = (x / b.width - .5) * it.tilt; it.tx = -(y / b.height - .5) * it.tilt * .8;
          it.spot.style.setProperty('--sx', `${x.toFixed(0)}px`); it.spot.style.setProperty('--sy', `${y.toFixed(0)}px`);
          if (it.sheen) { it.sheen.style.setProperty('--sx', `${x.toFixed(0)}px`); it.sheen.style.setProperty('--sy', `${y.toFixed(0)}px`); }
          if (it.link) {
            const l = it.link.getBoundingClientRect();
            const dx = e.clientX - (l.left + l.width / 2), dy = e.clientY - (l.top + l.height / 2);
            const pull = Math.max(0, 1 - Math.hypot(dx, dy) / 140);
            it.gx = Math.max(-9, Math.min(9, dx * .16 * pull)); it.gy = Math.max(-5, Math.min(5, dy * .22 * pull)); it.gw = 7 * pull;
          }
          kick();
        });
        it.el.addEventListener('pointerleave', () => { it.hot = false; it.box = null; it.tx = it.ty = it.gx = it.gy = it.gw = 0; it.el.classList.remove('is-hot'); kick(); });
      }
      addEventListener('scroll', () => { for (const it of items) it.box = null; }, { passive: true });
    }
  }
}
