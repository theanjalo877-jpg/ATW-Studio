{
  const timeline = document.querySelector('[data-fragrance-phase]');
  const stops = [...document.querySelectorAll('[data-phase-stop]')];
  const display = document.querySelector('.fragrance-display');
  const copy = document.querySelector('.phase-copy');
  const chapters = [
    {label: '18:00 Last Light', text: 'Saffron warms blood orange and labdanum in the last light.', halo: [64, 91, 123]},
    {label: '00:00 Midnight', text: 'Black cardamom, smoked iris and aged oud settle into the stillness of midnight.', halo: [44, 62, 99]},
    {label: '06:00 First Train', text: 'Bergamot, white tea and rain-cooled cedar linger as the city wakes.', halo: [78, 99, 126]},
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
    const reveal = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('revealed');
        reveal.unobserve(entry.target);
      }
    }, {threshold: .25});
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
requestAnimationFrame(() => requestAnimationFrame(() => {
  if ('requestIdleCallback' in window) requestIdleCallback(startFlacon, {timeout: 280});
  else setTimeout(startFlacon, 0);
}));
