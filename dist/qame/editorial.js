document.addEventListener('DOMContentLoaded', () => {
  const lamp = document.querySelector('.lamp');
  const menu = document.getElementById('evening-menu');

  lamp.addEventListener('click', () => {
    const lit = lamp.getAttribute('aria-pressed') !== 'true';
    lamp.setAttribute('aria-pressed', String(lit));
    menu.hidden = !lit;
    document.body.classList.toggle('lamp-lit', lit);
  });
});
