(() => {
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

  addEventListener('scroll',schedule,{passive:true});
  addEventListener('resize',schedule);
  reduced.addEventListener('change',schedule);
  document.addEventListener('visibilitychange',schedule);
  document.addEventListener('studio-motion',schedule);

  for (const film of document.querySelectorAll('[data-film="scroll"]')) {
    const section = film.closest('.cinema-layer');
    const host = section.closest('.studio-visual-heading') || section;
    const entry = {film, section};
    const chapter = section.classList.contains('cinema-night') ? section.closest('.cinema-chapter') : null;
    const story = chapter?.closest('.fragrance-story');
    let centered = false;
    function blendChapter() {
      if (!story) return;
      const active = centered && host.classList.contains('is-cinema-ready');
      if (story.classList.contains('is-cinema-chapter') === active) return;
      story.classList.toggle('is-cinema-chapter',active);
      story.dispatchEvent(new Event('cinema-chapter'));
    }
    if (chapter) {
      new IntersectionObserver(([event]) => {
        centered = event.isIntersecting;
        blendChapter();
      },{rootMargin:'-40% 0px -40% 0px'}).observe(chapter);
    }
    film.addEventListener('loadeddata', () => {
      host.classList.add('is-cinema-ready');
      blendChapter();
      host.dispatchEvent(new Event('cinema-ready', {bubbles:true}));
      schedule();
    });
    film.addEventListener('seeked',schedule);
    film.addEventListener('error', () => {
      host.classList.remove('is-cinema-ready');
      blendChapter();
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
    if (!films.length) continue;
    let active;
    let hovering;
    let focused;
    let visible = false;

    function updatePreview() {
      const key = focused || hovering;
      const next = visible && key && inMotion()
        ? films.find(film => (film.dataset.filmKey || 'default') === key)
        : undefined;
      if (next === active) return;
      active = next;
      if (!next) {
        delete region.dataset.cinemaTint;
        for (const film of films) {
          film.classList.remove('is-current');
          film.pause();
        }
        return;
      }
      region.dataset.cinemaTint = key;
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
      return films.length === 1 ? 'default' : target.closest('[data-project]')?.dataset.project;
    }
    region.addEventListener('pointerover',event => {
      if (event.pointerType === 'touch') return;
      const key = keyFor(event.target);
      if (key) hovering = key;
      updatePreview();
    });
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
