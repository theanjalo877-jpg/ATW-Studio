document.addEventListener('DOMContentLoaded', () => {
  const story = document.querySelector('.story');
  const film = story.querySelector('video');
  const lamp = story.querySelector('.lamp');
  const menu = document.getElementById('evening-menu');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;
  let currentTime = 0;

  lamp.addEventListener('click', () => {
    const lit = lamp.getAttribute('aria-pressed') !== 'true';
    lamp.setAttribute('aria-pressed', String(lit));
    menu.hidden = !lit;
    document.body.classList.toggle('lamp-lit', lit);
    schedule();
  });

  function render() {
    frame = 0;
    const {top, height} = story.getBoundingClientRect();
    const progress = Math.max(0, Math.min(1, -top / Math.max(1, height - innerHeight)));
    const target = progress * Math.max(0, film.duration - .05);
    currentTime += (target - currentTime) * .22;
    if (!film.seeking && Math.abs(film.currentTime - currentTime) > .045) {
      film.currentTime = currentTime;
    }
    if (film.seeking ? Math.abs(target - currentTime) > .045 : Math.abs(target - film.currentTime) > .09) schedule();
  }

  function schedule() {
    if (!frame && !document.hidden && !reduced.matches && Number.isFinite(film.duration) && !film.error) {
      frame = requestAnimationFrame(render);
    }
  }

  addEventListener('scroll', schedule, {passive: true});
  addEventListener('resize', schedule);
  document.addEventListener('visibilitychange', schedule);
  reduced.addEventListener('change', () => {
    if (reduced.matches) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else {
      schedule();
    }
  });
  film.addEventListener('loadedmetadata', schedule);
  film.addEventListener('seeked', schedule);
  schedule();
});
