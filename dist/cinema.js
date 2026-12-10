(() => {
  const contact = document.createElement('nav');
  contact.className = 'quick-contact';
  contact.setAttribute('aria-label', 'Quick contact');
  contact.innerHTML = `
    <a href="mailto:anjalotwilson@gmail.com" aria-label="Email" title="Email">
      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>
      <span>Email</span>
    </a>
    <a href="https://wa.me/971524381749" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" title="WhatsApp">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 11.8a8.5 8.5 0 0 1-12.6 7.5L3.5 20.5l1.2-4.3a8.5 8.5 0 1 1 15.8-4.4Z"/><path d="M8.5 8.3c-.8 2 2.9 5.8 5 6.5.8.3 1.4-.3 1.8-1l-2-1-1 .7c-1.2-.6-2.3-1.7-3-2.9l.5-.9-.7-1.6Z"/></svg>
      <span>WhatsApp</span>
    </a>`;
  if (document.getElementById('contact-dialog') && document.getElementById('contact')) {
    const email = contact.firstElementChild;
    email.setAttribute('href', '#contact');
    email.dataset.contact = 'email';
  }
  const portrait = document.createElement('span');
  portrait.className = 'contact-guide';
  portrait.setAttribute('aria-hidden', 'true');
  const assetBase = document.currentScript.src || document.baseURI;
  for (const source of ["contact-look.webp", "contact-email.webp", "contact-whatsapp.webp"]) {
    const pose = document.createElement('img');
    pose.src = new URL(source, assetBase).href;
    pose.alt = '';
    portrait.append(pose);
  }
  contact.prepend(portrait);
  document.body.append(contact);

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const scrub = new Set();
  let frame = 0;

  function inMotion() {
    return !reduced.matches && !document.hidden && !document.body.classList.contains('motion-paused');
  }

  function updateFrames() {
    frame = 0;
    if (!inMotion()) return;
    for (const {film, section} of scrub) {
      if (film.readyState < 1 || film.seeking || !Number.isFinite(film.duration)) continue;
      const {top, height} = section.getBoundingClientRect();
      const progress = Math.max(0, Math.min(1, (innerHeight - top) / (innerHeight + height)));
      const target = Math.min(Math.max(0,film.duration - .05), progress * film.duration);
      if (Math.abs(target - film.currentTime) > .046) film.currentTime = target;
    }
  }

  function schedule() {
    if (!frame && scrub.size && inMotion()) frame = requestAnimationFrame(updateFrames);
  }

  function load(film) {
    if (!film.hasAttribute('src')) film.src = film.dataset.source;
  }

  document.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || !inMotion()) return;
    const control = event.target.closest('a[href], button:not(:disabled), summary');
    if (!control) return;
    const ring = document.createElement('span');
    ring.className = 'studio-press';
    ring.setAttribute('aria-hidden','true');
    ring.style.left = event.clientX + 'px';
    ring.style.top = event.clientY + 'px';
    ring.addEventListener('animationend',() => ring.remove(),{once:true});
    document.body.append(ring);
  },{passive:true});

  addEventListener('scroll',schedule,{passive:true});
  addEventListener('resize',schedule);
  reduced.addEventListener('change',schedule);
  document.addEventListener('visibilitychange',schedule);
  document.addEventListener('studio-motion',schedule);

  for (const frame of document.querySelectorAll('[data-qame-sequence]')) {
    const [film, portrait] = frame.querySelectorAll('video');
    async function showNext(current, next) {
      next.currentTime = 0;
      try {
        await next.play();
        current.hidden = true;
        next.hidden = false;
      } catch {
        if (next === portrait) replay(film);
      }
    }
    film.addEventListener('ended', () => showNext(film, portrait));
    portrait.addEventListener('ended', () => window.setTimeout(() => showNext(portrait, film), 6000));
    portrait.addEventListener('error', () => {
      if (film.ended && !film.hidden) replay(film);
    });
  }

  function replay(video) {
    window.setTimeout(() => {
      if (!video.ended) return;
      video.currentTime = 0;
      video.play().catch(() => {});
    }, 6000);
  }

  for (const film of document.querySelectorAll('[data-film="loop"]')) {
    const layer = film.closest('.cinema-layer');
    let visible = false;
    function syncLoop() {
      if (visible && inMotion() && !film.ended) film.play().catch(() => {});
      else film.pause();
    }
    film.addEventListener('loadeddata', () => layer.classList.add('is-cinema-ready'));
    film.addEventListener('error', () => layer.classList.remove('is-cinema-ready'));
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) load(film);
      syncLoop();
    }).observe(layer);
    reduced.addEventListener('change',syncLoop);
    document.addEventListener('visibilitychange',syncLoop);
    document.addEventListener('studio-motion',syncLoop);
  }

  for (const film of document.querySelectorAll('[data-film="scroll"]')) {
    const section = film.closest('.cinema-layer');
    const host = section.closest('.studio-visual-heading') || section;
    const entry = {film, section};
    film.addEventListener('loadeddata', () => {
      host.classList.add('is-cinema-ready');
      host.dispatchEvent(new Event('cinema-ready', {bubbles:true}));
      schedule();
    });
    film.addEventListener('seeked',schedule);
    film.addEventListener('error', () => {
      host.classList.remove('is-cinema-ready');
      host.dispatchEvent(new Event('cinema-error',{bubbles:true}));
      scrub.delete(entry);
    });
    new IntersectionObserver(([event]) => {
      if (event.isIntersecting) {
        load(film);
        scrub.add(entry);
        schedule();
      } else {
        scrub.delete(entry);
      }
    },{rootMargin:'160px 0px'}).observe(section);
  }

  for (const region of document.querySelectorAll('[data-film-preview]')) {
    const films = [...region.querySelectorAll('[data-film="hover"]')];
    const art = region.querySelector('.cinema-showcase');
    const inspections = [...region.querySelectorAll('[data-inspection]')];
    let insideArt = false;
    if (!films.length) continue;
    let active;
    let hovering;
    let focused;
    let visible = false;

    function updateInspection() {
      const key = focused || hovering;
      for (const mount of inspections) {
        mount.hidden = !(inMotion() && mount.dataset.inspection === key && (insideArt || key !== 'qame'));
        if (!mount.hidden && key === 'after-hours' && !mount.dataset.mounted) {
          mount.dataset.mounted = 'true';
          loadPortfolioThree().then(() => mountFragrancePreview(mount, art, {orbit: true})).catch(() => {
            delete mount.dataset.mounted;
          });
        }
      }
    }

    function updatePreview() {
      updateInspection();
      const key = focused || hovering;
      if (key && visible) region.dataset.cinemaTint = key;
      else delete region.dataset.cinemaTint;
      const next = visible && key && inMotion()
        ? films.find(film => (film.dataset.filmKey || 'default') === key)
        : undefined;
      if (next === active) return;
      active = next;
      if (!next) {
        for (const film of films) {
          film.classList.remove('is-current');
          film.pause();
        }
        return;
      }
      load(next);
      next.play().then(() => {
        if (next !== active) {
          if (!next.classList.contains('is-current')) next.pause();
          return;
        }
        next.classList.add('is-current');
        for (const film of films) {
          if (film === next) continue;
          film.classList.remove('is-current');
          film.pause();
        }
      }).catch(() => {
        if (next !== active) return;
        active = undefined;
        for (const film of films) {
          film.classList.remove('is-current');
          film.pause();
        }
      });
    }

    function keyFor(target) {
      return art ? target.closest('[data-project]')?.dataset.project : 'default';
    }
    region.addEventListener('pointerover',event => {
      if (event.pointerType === 'touch') return;
      const key = keyFor(event.target);
      if (key) hovering = key;
      updatePreview();
    });
    art?.addEventListener('pointerenter',event => {
      insideArt = event.pointerType !== 'touch';
      updateInspection();
    });
    art?.addEventListener('pointerleave',() => { insideArt = false; updateInspection(); });
    region.addEventListener('pointerleave',() => { hovering = undefined; updatePreview(); });
    region.addEventListener('focusin',event => { focused = keyFor(event.target); updatePreview(); });
    region.addEventListener('focusout',event => {
      if (!region.contains(event.relatedTarget)) {
        focused = undefined;
        updatePreview();
      }
    });
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      updatePreview();
    }).observe(region);
    reduced.addEventListener('change',updatePreview);
    document.addEventListener('visibilitychange',updatePreview);
    document.addEventListener('studio-motion',updatePreview);
  }
})();

// Studio reticle: a sprung precision cursor with a faint molten-gold and ice-teal sheen (fine pointers only).
(() => {
  if (window.__atwReticle) return;
  window.__atwReticle = true;
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  if (!fine.matches) return;
  const css = `
html.atw-reticle,html.atw-reticle *{cursor:none!important}
html.atw-reticle :is(input:not([type=range]):not([type=checkbox]):not([type=radio]),textarea,select,[contenteditable=true]){cursor:text!important}
.atw-reticle-layer{position:fixed;inset:0;z-index:2147483000;pointer-events:none;contain:strict}
.atw-reticle-layer>*{position:absolute;left:0;top:0;will-change:transform;pointer-events:none}
.atw-reticle-sheen{width:440px;height:440px;margin:-220px 0 0 -220px;border-radius:50%;opacity:0;mix-blend-mode:screen;
  background:radial-gradient(circle at 42% 40%,rgba(216,166,87,.16),rgba(200,125,75,.07) 34%,rgba(20,184,166,.05) 56%,transparent 70%);transition:opacity .5s ease}
.atw-reticle-ring{width:38px;height:38px;margin:-19px 0 0 -19px;border-radius:50%;border:1px solid rgba(245,247,250,.62);
  box-shadow:0 0 0 .5px rgba(7,8,10,.35),0 0 14px rgba(216,166,87,.22),inset 0 0 10px rgba(20,184,166,.12);
  transition:width .35s cubic-bezier(.16,1,.3,1),height .35s cubic-bezier(.16,1,.3,1),margin .35s cubic-bezier(.16,1,.3,1),border-color .3s,border-radius .35s,background-color .3s,opacity .3s}
.atw-reticle-ring::before,.atw-reticle-ring::after{content:"";position:absolute;left:50%;top:50%;background:rgba(245,247,250,.5);transition:opacity .3s}
.atw-reticle-ring::before{width:1px;height:7px;margin:-3.5px 0 0 -.5px;transform:translateY(-26px)}
.atw-reticle-ring::after{width:7px;height:1px;margin:-.5px 0 0 -3.5px;transform:translateX(26px)}
.atw-reticle-dot{width:5px;height:5px;margin:-2.5px 0 0 -2.5px;border-radius:50%;background:#f5f7fa;box-shadow:0 0 8px rgba(216,166,87,.9);transition:opacity .25s,background-color .3s}
.atw-reticle-layer[data-mode="link"] .atw-reticle-ring{width:62px;height:62px;margin:-31px 0 0 -31px;border-color:rgba(216,166,87,.85);background:rgba(216,166,87,.07)}
.atw-reticle-layer[data-mode="link"] .atw-reticle-dot{background:#d8a657}
.atw-reticle-layer[data-mode="stage"] .atw-reticle-ring{width:52px;height:52px;margin:-26px 0 0 -26px;border-color:rgba(20,184,166,.8);border-radius:38%}
.atw-reticle-layer[data-mode="stage"] .atw-reticle-sheen{opacity:1}
.atw-reticle-layer[data-mode="text"] .atw-reticle-ring{opacity:0}
.atw-reticle-layer:is([data-mode="link"],[data-mode="text"]) .atw-reticle-ring::before,.atw-reticle-layer:is([data-mode="link"],[data-mode="text"]) .atw-reticle-ring::after{opacity:0}
.atw-reticle-layer[data-away] > *{opacity:0!important}
.atw-reticle-layer[data-press] .atw-reticle-ring{width:30px;height:30px;margin:-15px 0 0 -15px}`;
  const start = () => {
    const style = document.createElement('style');
    style.textContent = css;
    document.head.append(style);
    const layer = document.createElement('div');
    layer.className = 'atw-reticle-layer';
    layer.setAttribute('aria-hidden', 'true');
    layer.dataset.away = '';
    layer.innerHTML = '<i class="atw-reticle-sheen"></i><i class="atw-reticle-ring"></i><i class="atw-reticle-dot"></i>';
    document.body.append(layer);
    const [sheen, ring, dot] = layer.children;
    document.documentElement.classList.add('atw-reticle');
    const links = 'a[href],button,summary,label,select,[role="button"],[role="tab"],[tabindex]:not([tabindex="-1"]),input[type=range],input[type=checkbox],input[type=radio]';
    const stages = 'canvas,video,.research-3d,.editorial-plate';
    const typing = 'input:not([type=range]):not([type=checkbox]):not([type=radio]),textarea,[contenteditable=true]';
    let x = innerWidth / 2, y = innerHeight / 2, rx = x, ry = y, sx = x, sy = y, aimX = x, aimY = y;
    let raf = 0, last = 0, magnet = null;
    const frame = now => {
      const dt = Math.min(.05, (now - (last || now)) / 1000 || 1 / 60); last = now;
      const k = calm.matches ? 1 : 1 - Math.pow(1 - .14, dt * 60);
      const ks = calm.matches ? 1 : 1 - Math.pow(1 - .07, dt * 60);
      aimX = x; aimY = y;
      if (magnet && magnet.isConnected) {
        const box = magnet.getBoundingClientRect();
        if (box.width < 320 && box.height < 160) { aimX = x + (box.left + box.width / 2 - x) * .28; aimY = y + (box.top + box.height / 2 - y) * .28; }
      }
      rx += (aimX - rx) * k; ry += (aimY - ry) * k;
      sx += (x - sx) * ks; sy += (y - sy) * ks;
      ring.style.transform = `translate3d(${rx.toFixed(2)}px,${ry.toFixed(2)}px,0)`;
      dot.style.transform = `translate3d(${x}px,${y}px,0)`;
      sheen.style.transform = `translate3d(${sx.toFixed(1)}px,${sy.toFixed(1)}px,0)`;
      const moving = Math.abs(aimX - rx) + Math.abs(aimY - ry) + Math.abs(x - sx) + Math.abs(y - sy) > .3;
      raf = moving ? requestAnimationFrame(frame) : 0;
      if (!moving) last = 0;
    };
    const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };
    addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse') return;
      x = event.clientX; y = event.clientY;
      if (layer.hasAttribute('data-away')) { rx = sx = x; ry = sy = y; delete layer.dataset.away; }
      const target = event.target instanceof Element ? event.target : null;
      const link = target?.closest(links);
      const mode = target?.closest(typing) ? 'text' : link ? 'link' : target?.closest(stages) ? 'stage' : '';
      magnet = mode === 'link' ? link : null;
      if (layer.dataset.mode !== mode) layer.dataset.mode = mode;
      document.documentElement.style.setProperty('--reticle-x', x + 'px');
      document.documentElement.style.setProperty('--reticle-y', y + 'px');
      wake();
    }, { passive: true });
    addEventListener('pointerdown', () => { layer.dataset.press = ''; }, { passive: true });
    addEventListener('pointerup', () => { delete layer.dataset.press; }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { layer.dataset.away = ''; });
    addEventListener('blur', () => { layer.dataset.away = ''; });
    fine.addEventListener('change', () => {
      document.documentElement.classList.toggle('atw-reticle', fine.matches);
      layer.hidden = !fine.matches;
    });
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });
})();
