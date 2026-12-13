// © 2026 Anjalo Theophine Wilson · All Rights Reserved
const watchPreview = document.querySelector('.collection-watch');
const watchLoader = new IntersectionObserver(async ([entry]) => {
  if (!entry.isIntersecting) return;
  watchLoader.disconnect();
  await loadPortfolioThree();
  const program = document.createElement('script');
  program.textContent = document.getElementById('watch-renderer').textContent;
  document.body.append(program);
});
if (watchPreview) watchLoader.observe(watchPreview);
