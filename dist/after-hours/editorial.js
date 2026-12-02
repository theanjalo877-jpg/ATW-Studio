{
  const timeline = document.querySelector('[data-fragrance-phase]');
  const stops = [...document.querySelectorAll('[data-phase-stop]')];
  const display = document.querySelector('.fragrance-display');
  const copy = document.querySelector('.phase-copy');
  const chapters = [
    {label: '18:00 Last Light', text: 'Saffron warms blood orange and labdanum in the last light.', halo: [22, 31, 43]},
    {label: '00:00 Midnight', text: 'Black cardamom, smoked iris and aged oud settle into the stillness of midnight.', halo: [14, 21, 34]},
    {label: '06:00 First Train', text: 'Bergamot, white tea and rain-cooled cedar linger as the city wakes.', halo: [27, 38, 52]},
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
    const title = document.querySelector('#after-hours');
    const name = title.textContent.trim();
    const script = document.createElement('span');
    script.className = 'script-wordmark';
    script.textContent = name;
    const serif = document.createElement('span');
    serif.className = 'serif-wordmark';
    let index = 0;
    for (const text of name.split(' ')) {
      if (index) serif.append(' ');
      const word = document.createElement('span');
      word.className = 'serif-word';
      for (const letter of text) {
        const glyph = document.createElement('span');
        glyph.className = 'silver-glyph char';
        glyph.style.setProperty('--i', index++);
        glyph.textContent = letter;
        word.append(glyph);
      }
      serif.append(word);
    }
    title.setAttribute('aria-label', name);
    script.setAttribute('aria-hidden', 'true');
    serif.setAttribute('aria-hidden', 'true');
    title.replaceChildren(script, serif);
    title.classList.add('morph-wordmark');
    for (const heading of document.querySelectorAll('.fragrance-page h2')) {
      const label = heading.textContent.trim();
      const letters = document.createDocumentFragment();
      let i = 0;
      for (const text of label.split(/\s+/)) {
        if (i) letters.append(' ');
        const word = document.createElement('span');
        word.className = 'metal-word';
        word.setAttribute('aria-hidden', 'true');
        for (const letter of text) {
          const glyph = document.createElement('span');
          glyph.className = 'char';
          glyph.style.setProperty('--i', i++);
          glyph.textContent = letter;
          word.append(glyph);
        }
        letters.append(word);
      }
      heading.setAttribute('aria-label', label);
      heading.replaceChildren(letters);
    }
    for (const heading of document.querySelectorAll('.fragrance-page :is(h1,h2)')) {
      heading.addEventListener('pointerenter', event => {
        if (event.pointerType === 'touch' || motionPreference.matches) return;
        const surfaces = heading.querySelectorAll('.script-wordmark, .char');
        surfaces.forEach((surface, index) => surface.animate([
          {filter: 'brightness(1)', textShadow: '0 0 0 transparent'},
          {filter: 'brightness(1.30)', textShadow: '0 0 .18em #b9dbff80'},
          {filter: 'brightness(1)', textShadow: '0 0 0 transparent'},
        ], {duration: 2600, delay: index * 125, easing: 'ease-in-out'}));
      });
    }
    const reveal = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const inView = entry.isIntersecting && entry.intersectionRatio > 0;
        entry.target.classList.toggle('in-view', inView);
        if (inView) entry.target.classList.add('revealed');
      }
    }, {threshold: [0, .15]});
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
