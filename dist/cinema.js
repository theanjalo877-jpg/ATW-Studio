// © 2026 Anjalo Theophine Wilson · All Rights Reserved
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
    if (!frame && scrub.size && inMotion()) frame = ATWOptics.request(updateFrames);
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
    let visible = false, current = film, timer = 0;
    function sync() {
      if (!visible || document.hidden) {
        film.pause();
        portrait.pause();
        return;
      }
      if (current.ended || timer) return;
      const next = current;
      next.play().then(() => {
        if (current !== next || !visible || document.hidden) return;
        film.hidden = next !== film;
        portrait.hidden = next !== portrait;
      }).catch(error => {
        if (next === portrait && error.name !== 'AbortError') returnToFilm();
      });
    }
    function returnToFilm() {
      if (timer) return;
      timer = setTimeout(() => {
        timer = 0;
        current = film;
        film.currentTime = 0;
        sync();
      }, 6000);
    }
    film.addEventListener('ended', () => {
      if (portrait.error) return returnToFilm();
      current = portrait;
      portrait.currentTime = 0;
      sync();
    });
    portrait.addEventListener('ended', returnToFilm);
    portrait.addEventListener('error', () => { if (current === portrait) returnToFilm(); });
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }).observe(frame);
    document.addEventListener('visibilitychange', sync);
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

// Studio sheen: the normal arrow cursor stays; a faint gold and teal glow sits under it over 3D scenes (fine pointers only).
(() => {
  if (window.__atwReticle) return;
  window.__atwReticle = true;
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  if (!fine.matches) return;
  const start = () => {
    const style = document.createElement('style');
    style.textContent = `.atw-sheen{position:fixed;left:0;top:0;z-index:2147483000;width:420px;height:420px;margin:-210px 0 0 -210px;border-radius:50%;pointer-events:none;opacity:0;mix-blend-mode:screen;will-change:transform;transition:opacity .4s ease;
      background:radial-gradient(circle at 42% 40%,rgba(216,166,87,.14),rgba(200,125,75,.06) 34%,rgba(20,184,166,.045) 56%,transparent 70%)}
      .atw-sheen.is-on{opacity:1}`;
    document.head.append(style);
    const sheen = document.createElement('div');
    sheen.className = 'atw-sheen';
    sheen.setAttribute('aria-hidden', 'true');
    document.body.append(sheen);
    let x = 0, y = 0, raf = 0;
    const paint = () => { raf = 0; sheen.style.transform = `translate3d(${x}px,${y}px,0)`; };
    addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse') return;
      x = event.clientX; y = event.clientY;
      const target = event.target instanceof Element ? event.target : null;
      const over = !!target?.closest('canvas,.research-3d,.editorial-plate') && !target.closest('a[href],button,input,select,textarea');
      sheen.classList.toggle('is-on', over);
      if (!raf) raf = ATWOptics.request(paint);
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => sheen.classList.remove('is-on'));
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });
})();
