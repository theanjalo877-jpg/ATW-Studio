/* ATW. Studio — telemetry chart component (docs/APPS_SYSTEMS_DESIGN.md §4).
   Hairline grid, 1.5px accent line with a 24% → 0 area fill, last-point halo, bars, one-time counters,
   verification rings. Everything renders its final state without JS; JS adds the draw-in, once, when the
   plane holding it goes live (tunnel:live) or, outside a tunnel, when it scrolls into view. */
(() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fmt = (v, dp = 0) => v.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
  const ease = t => 1 - Math.pow(1 - t, 4);
  let uid = 0;
  const el = (name, attrs = {}, parent) => {
    const n = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    parent?.append(n);
    return n;
  };
  const nums = s => (s || '').split(',').map(x => x.trim()).filter(Boolean).map(Number);

  /* ---- area line ------------------------------------------------------------------------------- */
  function area(fig) {
    const values = nums(fig.dataset.values);
    const alt = nums(fig.dataset.alt);
    const labels = (fig.dataset.labels || '').split(',').map(s => s.trim());
    const floor = fig.dataset.floor ? +fig.dataset.floor : null;
    const W = 640, H = +(fig.dataset.height || 220), L = 54, R = 12, T = 14, B = 26;
    const all = [...values, ...alt, ...(floor !== null ? [floor] : [])];
    let lo = Math.min(...all), hi = Math.max(...all);
    const pad = (hi - lo) * 0.12 || 1; lo -= pad; hi += pad;
    if (fig.dataset.zero === 'true') lo = Math.min(0, lo);
    const x = i => L + (W - L - R) * (i / Math.max(1, values.length - 1));
    const y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': fig.dataset.title || 'Chart' });
    const id = `tm${++uid}`;
    const defs = el('defs', {}, svg);
    const g = el('linearGradient', { id: `${id}f`, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: 0, 'stop-color': 'var(--accent)', 'stop-opacity': 0.24 }, g);
    el('stop', { offset: 1, 'stop-color': 'var(--accent)', 'stop-opacity': 0 }, g);
    const grid = el('g', { class: 'tm-grid' }, svg);
    const unit = fig.dataset.unit || '';
    for (let k = 0; k <= 4; k++) {
      const v = lo + (hi - lo) * (k / 4), yy = y(v);
      el('line', { x1: L, x2: W - R, y1: yy, y2: yy }, grid);
      const t = el('text', { x: L - 8, y: yy + 3, 'text-anchor': 'end', class: 'tm-axis' }, svg);
      t.textContent = short(v) + (k === 4 ? unit : '');
    }
    const pts = values.map((v, i) => [x(i), y(v)]);
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
    const base = H - B;
    el('path', { d: `${d} L${x(values.length - 1)} ${base} L${L} ${base} Z`, fill: `url(#${id}f)`, class: 'tm-area' }, svg);
    if (floor !== null) {
      const fy = y(floor);
      const clip = el('clipPath', { id: `${id}c` }, defs);
      el('rect', { x: L, y: fy, width: W - L - R, height: base - fy }, clip);
      el('path', { d: `${d} L${x(values.length - 1)} ${fy} L${L} ${fy} Z`, fill: 'var(--down)', 'fill-opacity': 0.18,
                   'clip-path': `url(#${id}c)` }, svg);
      el('line', { x1: L, x2: W - R, y1: fy, y2: fy, class: 'tm-floor' }, svg);
      const t = el('text', { x: W - R, y: fy - 6, 'text-anchor': 'end', class: 'tm-axis' }, svg);
      t.textContent = fig.dataset.floorLabel || 'Floor';
    }
    if (alt.length) {
      const ad = alt.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
      el('path', { d: ad, class: 'tm-line alt' }, svg);
    }
    const line = el('path', { d, class: 'tm-line' }, svg);
    const last = pts[pts.length - 1];
    const ring = el('circle', { cx: last[0], cy: last[1], r: 8, class: 'tm-ring' }, svg);
    const dot = el('circle', { cx: last[0], cy: last[1], r: 4, class: 'tm-dot' }, svg);
    const marks = labels.length > 1 ? [0, Math.floor((labels.length - 1) / 2), labels.length - 1] : [];
    marks.forEach(i => {
      const t = el('text', { x: x(i), y: H - 6, 'text-anchor': i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle', class: 'tm-axis' }, svg);
      t.textContent = labels[i];
    });
    fig.prepend(svg);
    fig.tmPlay = () => {
      if (reduce) return;
      const len = line.getTotalLength();
      line.style.strokeDasharray = len; line.style.strokeDashoffset = len;
      [ring, dot].forEach(c => { c.style.opacity = 0; });
      line.getBoundingClientRect();
      line.style.transition = 'stroke-dashoffset 1.4s cubic-bezier(.16,1,.3,1)';
      line.style.strokeDashoffset = 0;
      setTimeout(() => [ring, dot].forEach(c => { c.style.transition = 'opacity .4s'; c.style.opacity = 1; }), 1100);
    };
  }
  const short = v => Math.abs(v) >= 1e6 ? `${fmt(v / 1e6, 1)}M` : Math.abs(v) >= 1e3 ? `${fmt(v / 1e3, 0)}k` : fmt(v, 0);

  /* ---- bars -------------------------------------------------------------------------------------- */
  function bars(list) {
    const rows = [...list.querySelectorAll('li')];
    const vals = rows.map(r => +r.dataset.v);
    const total = vals.reduce((a, b) => a + b, 0), peak = Math.max(...vals);
    rows.forEach((r, i) => {
      const name = r.textContent.trim();
      r.innerHTML = '';
      const n = document.createElement('span'); n.textContent = name;
      const tr = document.createElement('span'); tr.className = 'tr'; tr.innerHTML = '<i></i>';
      const v = document.createElement('span'); v.className = 'v'; v.textContent = fmt(vals[i]) + (list.dataset.unit || '');
      const p = document.createElement('span'); p.className = 'p'; p.textContent = `${Math.round(vals[i] / total * 100)}%`;
      r.append(n, tr, v, p);
      tr.firstChild.dataset.w = `${Math.max(2, vals[i] / peak * 100).toFixed(1)}%`;
      if (reduce) tr.firstChild.style.width = tr.firstChild.dataset.w;
    });
    list.tmPlay = () => list.querySelectorAll('.tr i').forEach((b, i) => setTimeout(() => { b.style.width = b.dataset.w; }, i * 70));
  }

  /* ---- counters: count once, tabular figures, exact final value ----------------------------------- */
  function counter(node) {
    const to = +node.dataset.count, dp = +(node.dataset.dp || 0);
    const pre = node.dataset.prefix || '', suf = node.dataset.suffix || '';
    const show = v => { node.textContent = `${pre}${fmt(v, dp)}${suf}`; };
    show(to);
    node.tmPlay = () => {
      if (reduce) return;
      const t0 = performance.now();
      const step = now => {
        const k = Math.min(1, (now - t0) / 900);
        show(k < 1 ? to * ease(k) : to);
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
  }

  /* ---- verification ring ------------------------------------------------------------------------- */
  function badge(node) {
    const big = node.classList.contains('big');
    const r = big ? 54 : 9, c = big ? 60 : 11;
    const circ = (2 * Math.PI * r).toFixed(1);
    node.innerHTML = `<svg viewBox="0 0 ${c * 2} ${c * 2}" aria-hidden="true"><circle class="trk" cx="${c}" cy="${c}" r="${r}"/>` +
      `<circle class="arc" cx="${c}" cy="${c}" r="${r}" style="stroke-dasharray:${circ};stroke-dashoffset:${circ}"/>` +
      (node.dataset.state === 'failed'
        ? `<path class="ck" style="opacity:1;stroke:var(--down)" d="M${c - r * .38} ${c - r * .38} L${c + r * .38} ${c + r * .38} M${c + r * .38} ${c - r * .38} L${c - r * .38} ${c + r * .38}"/>`
        : `<path class="ck" d="M${c - r * .42} ${c + r * .02} L${c - r * .1} ${c + r * .34} L${c + r * .44} ${c - r * .3}"/>`) + '</svg>';
    const final = node.dataset.state || 'pending';
    const start = node.dataset.from || final;
    const set = s => {
      node.classList.remove('pending', 'verified', 'failed');
      node.classList.add(s);
      const arc = node.querySelector('.arc');
      arc.style.strokeDashoffset = s === 'verified' ? 0 : circ;
    };
    set(reduce ? final : start);
    const label = node.getAttribute('aria-label');
    if (!label) node.setAttribute('aria-label', final === 'verified' ? 'Verified' : final === 'failed' ? 'Failed' : 'Pending');
    node.setAttribute('role', 'img');
    node.tmPlay = () => setTimeout(() => set(final), +(node.dataset.delay || 0));
    if (!node.dataset.from) node.tmPlay = () => {};
  }

  /* ---- wiring -------------------------------------------------------------------------------------- */
  const play = scope => scope.querySelectorAll('[data-tm],[data-count],.tm-badge').forEach(n => {
    if (n.tmPlayed) return;
    n.tmPlayed = true;
    n.tmPlay?.();
  });
  function init() {
    document.querySelectorAll('[data-tm="area"]').forEach(area);
    document.querySelectorAll('[data-tm="bars"]').forEach(bars);
    document.querySelectorAll('[data-count]').forEach(counter);
    document.querySelectorAll('.tm-badge').forEach(badge);
    document.addEventListener('tunnel:live', e => play(e.target));
    const loose = [...document.querySelectorAll('[data-tm],[data-count],.tm-badge')].filter(n => !n.closest('.tn-plane'));
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); play(e.target.parentNode); } }));
    loose.forEach(n => io.observe(n));
    document.querySelectorAll('.tn-plane.is-live').forEach(play);   // planes that went live before this ran
  }
  window.ATWTelemetry = { init, area, bars, counter, badge };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
