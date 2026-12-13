// © 2026 Anjalo Theophine Wilson · All Rights Reserved
{
  const views = new Set(['home', 'web', 'studies', 'brand', 'skills', 'pulse']);
  const route = new URLSearchParams(location.search).get('work');
  const requested = route === 'systems' ? 'web' : route;
  const view = document.body.dataset.portfolioPage || (views.has(requested) ? requested : 'home');
  if (!document.body.dataset.portfolioPage) {
    const blocks = document.createTreeWalker(document.body, NodeFilter.SHOW_COMMENT);
    const remove = [];
    let start;
    for (let node = blocks.nextNode(); node; node = blocks.nextNode()) {
      const marker = node.data.trim();
      if (marker.startsWith('portfolio:')) start = node;
      else if (marker === '/portfolio' && start) {
        const keys = start.data.trim().split(':')[1].split(',');
        if (!keys.includes(view) && !(keys.includes('subpage') && view !== 'home')) remove.push([start,node]);
        start = undefined;
      }
    }
    for (const [first,last] of remove) {
      const range = document.createRange();
      range.setStartBefore(first);
      range.setEndAfter(last);
      range.deleteContents();
    }
    document.body.dataset.portfolioPage = view;
  }
  const nav = document.querySelector('.top nav');
  const current = nav.querySelector(`[data-work-route="${view}"]`);
  current?.setAttribute('aria-current','page');
  if (view !== 'home') {
    const title = document.querySelector('main h1, main h2')?.textContent.trim();
    if (title) {
      document.title = `${title} · ATW Studio`;
      const footerTitle = document.querySelector('[data-footer-title]');
      if (footerTitle) footerTitle.textContent = title;
    }
  }
}
