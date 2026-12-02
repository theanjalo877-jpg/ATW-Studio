{
  const timeline = document.querySelector('[data-fragrance-phase]');
  const stops = [...document.querySelectorAll('[data-phase-stop]')];
  const display = document.querySelector('.fragrance-display');
  const copy = document.querySelector('.phase-copy');
  const chapters = [
    {label: '18:00 Last Light', text: 'Saffron warms blood orange and labdanum in the last light.', halo: [88, 52, 29]},
    {label: '00:00 Midnight', text: 'Black cardamom, smoked iris and aged oud settle into the stillness of midnight.', halo: [36, 41, 69]},
    {label: '06:00 First Train', text: 'Bergamot, white tea and rain-cooled cedar linger as the city wakes.', halo: [66, 62, 52]},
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
{
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const editorial = document.querySelector('.fragrance-editorial');
    const reveal = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('revealed');
        reveal.unobserve(entry.target);
      }
    }, {threshold: .12});
    editorial.classList.add('editorial-reveals');
    editorial.querySelectorAll('.fragrance-chapter, .fragrance-grid div, .case-grid article').forEach((element, index) => {
      element.dataset.reveal = '';
      element.style.setProperty('--reveal-delay', (index % 4) * 70 + 'ms');
      reveal.observe(element);
    });
  }
}
const storyRoot = document.querySelector('[data-fragrance-story]');
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
if ('IntersectionObserver' in window) {
  const hero = storyRoot.querySelector('[data-chapter="orbit"]');
  new IntersectionObserver(([entry]) => {
    storyRoot.classList.toggle('past-hero', !entry.isIntersecting);
  }).observe(hero);
  if (!motionPreference.matches) {
    const headingObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('revealed-heading');
        headingObserver.unobserve(entry.target);
      }
    }, {threshold:.2});
    document.querySelector('.fragrance-page').classList.add('letter-sweep');
    document.querySelectorAll('.sequence-copy h1, .sequence-copy h2, .fragrance-chapter h2').forEach(heading => {
      const label = heading.textContent;
      // Script accents stay whole so their connecting strokes remain joined.
      if (heading.classList.contains('after-hours-script')) return;
      heading.setAttribute('aria-label', label);
      let index = 0;
      const words = label.split(/(\s+)/).map(token => {
        if (!token.trim()) return document.createTextNode(token);
        const word = document.createElement('span');
        word.className = 'heading-word';
        word.setAttribute('aria-hidden','true');
        for (const letter of token) {
          const character = document.createElement('span');
          character.className = 'char';
          character.style.setProperty('--i', index++);
          character.textContent = letter;
          word.append(character);
        }
        return word;
      });
      heading.replaceChildren(...words);
      headingObserver.observe(heading);
    });
  }
}
const preset = document.querySelector('[data-motion-preset]');
preset.addEventListener('change', () => {
  document.querySelector('[data-preset-rationale]').textContent = preset.value === 'drift'
    ? 'Longer easing lets the flacon settle slowly after each gesture.'
    : 'Shorter easing keeps the flacon close to the scroll and pointer.';
});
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
