/* ATW. Studio — shared CSS 3D depth tunnel (docs/APPS_SYSTEMS_DESIGN.md §3).
   One engine for every Apps & Systems page: identical scroll physics, checkpoints and fallbacks.

   Markup:  <section class="tn" data-stops="0,.22,.46,.70,.92">
              <div class="tn-stage"><div class="tn-world">
                <article class="tn-plane" data-z="0" data-x="0" data-y="0" data-label="Verdict">…</article> …
              </div><nav class="tn-rail"></nav></div></section>
   Planes sit at fixed Z; the world moves toward the viewer by camZ. Checkpoints put camZ at 0/520/1420/2320/3220. */
(() => {
  'use strict';
  const CAM = [0, 520, 1420, 2320, 3220];       // camera depth at each checkpoint (px)
  const LERP = 0.12;                            // smoothing per frame toward the scroll target
  const SNAP_WINDOW = 0.08;                     // snap only when this close to a checkpoint (share of the section)
  const SNAP_MS = 700, IDLE_MS = 140;
  // Depth cues. The panel being read sits 400px behind the picture plane (the frame at 0). Panels further back
  // drop quickly to a 16% hint, softened, then fade out by 1800px, so they never compete with the text in front.
  const FRONT_FADE = 260, READ = 400, HINT_AT = 700, HINT = 0.16, BACK_FADE = 1800, BLUR_FROM = 700;
  const ease = t => 1 - Math.pow(1 - t, 4);     // close to cubic-bezier(.16,1,.3,1)
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = matchMedia('(max-width: 719px)');
  const supports3d = CSS.supports('transform-style', 'preserve-3d') && CSS.supports('perspective', '1px');

  class Tunnel {
    constructor(root) {
      this.root = root;
      this.world = root.querySelector('.tn-world');
      this.planes = [...root.querySelectorAll('.tn-plane')];
      this.stops = (root.dataset.stops || '0,.23,.48,.72,.93').split(',').map(Number);
      this.cam = 0; this.target = 0; this.raf = 0; this.visible = false; this.snapping = null; this.idle = 0;
      this.live = new Set();
      this.planes.forEach(p => {
        p.style.setProperty('--x', `${+p.dataset.x || 0}px`);
        p.style.setProperty('--y', `${+p.dataset.y || 0}px`);
        p.style.setProperty('--z', `${+p.dataset.z || 0}px`);
      });
      this.buildRail();
      this.onScroll = this.onScroll.bind(this);
      this.frame = this.frame.bind(this);
      this.cancelSnap = () => { this.snapping = null; };
      this.mode();
      reduce.addEventListener?.('change', () => this.mode());
      narrow.addEventListener?.('change', () => this.mode());
      new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) this.kick(); }).observe(root);
    }

    get is3d() { return this.root.classList.contains('is-3d'); }

    mode() {
      const on = supports3d && !reduce.matches && !narrow.matches;
      this.root.classList.toggle('is-3d', on);
      if (!on) {                                    // flat: planes in normal flow, everything shown and live
        this.planes.forEach(p => { p.style.opacity = ''; p.style.filter = ''; p.style.transform = ''; p.style.willChange = ''; p.removeAttribute('aria-hidden'); });
        this.world.style.transform = '';
        this.planes.forEach(p => this.activate(p));
        removeEventListener('scroll', this.onScroll);
        return;
      }
      addEventListener('scroll', this.onScroll, { passive: true });
      ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(t => addEventListener(t, this.cancelSnap, { passive: true }));
      this.target = this.cam = this.camFor(this.progress());
      this.render();
    }

    /* share of the tunnel section scrolled, 0..1 */
    progress() {
      const r = this.root.getBoundingClientRect();
      const run = r.height - innerHeight;
      return run > 0 ? clamp(-r.top / run, 0, 1) : 0;
    }

    /* piecewise-linear map from progress to camera depth through the checkpoints; holds after the last one */
    camFor(p) {
      const s = this.stops;
      if (p <= s[0]) return CAM[0];
      for (let i = 1; i < s.length; i++) {
        if (p <= s[i]) return CAM[i - 1] + (CAM[i] - CAM[i - 1]) * (p - s[i - 1]) / (s[i] - s[i - 1]);
      }
      return CAM[CAM.length - 1];
    }

    scrollFor(p) {
      const top = this.root.getBoundingClientRect().top + scrollY;
      return top + p * (this.root.offsetHeight - innerHeight);
    }

    onScroll() {
      if (!this.visible) return;
      this.target = this.camFor(this.progress());
      clearTimeout(this.idle);
      if (!this.snapping) this.idle = setTimeout(() => this.maybeSnap(), IDLE_MS);
      this.kick();
    }

    maybeSnap() {
      const p = this.progress();
      if (p <= 0 || p >= 1) return;
      const i = this.nearest(p);
      const d = Math.abs(this.stops[i] - p);
      if (d > 0.002 && d <= SNAP_WINDOW) this.goTo(i);
    }

    nearest(p) {
      let best = 0;
      this.stops.forEach((s, i) => { if (Math.abs(s - p) < Math.abs(this.stops[best] - p)) best = i; });
      return best;
    }

    goTo(i) {
      if (!this.is3d) { this.planes[i]?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      const from = scrollY, to = this.scrollFor(this.stops[i]), t0 = performance.now();
      const snap = this.snapping = {};
      const step = now => {
        if (this.snapping !== snap) return;
        const k = clamp((now - t0) / SNAP_MS, 0, 1);
        scrollTo(0, from + (to - from) * ease(k));
        if (k < 1) requestAnimationFrame(step); else this.snapping = null;
      };
      requestAnimationFrame(step);
    }

    kick() { if (!this.raf && this.is3d) this.raf = requestAnimationFrame(this.frame); }

    frame() {
      this.raf = 0;
      if (!this.is3d) return;
      const delta = this.target - this.cam;
      this.cam = Math.abs(delta) < 0.4 ? this.target : this.cam + delta * LERP;
      this.render();
      const moving = this.cam !== this.target || !!this.snapping;
      this.root.classList.toggle('is-moving', moving);
      if (moving) this.kick();
    }

    render() {
      // FleetRelay lowers onto its map: the corridor starts tilted and levels out by checkpoint 3.
      const tilt = (+this.world.dataset.tilt || 0) * clamp(1 - this.cam / CAM[2], 0, 1);
      this.world.style.transform = `translate3d(0,0,${this.cam.toFixed(2)}px)` + (tilt ? ` rotateX(${tilt.toFixed(3)}deg)` : '');
      // the panel being read: the one closest to the reading distance (400px behind the picture plane)
      const reading = this.planes.map((p, i) => [Math.abs(+p.dataset.z + this.cam + 400 * (i > 0)), i]).sort((a, b) => a[0] - b[0])[0][1];
      const near = this.planes.map((p, i) => [Math.abs(+p.dataset.z + this.cam), i]).sort((a, b) => a[0] - b[0]).slice(0, 2).map(x => x[1]);
      this.planes.forEach((p, i) => {
        const d = +p.dataset.z + this.cam;      // > 0: in front of the picture plane (being passed through)
        let o = 1, s = 1;
        if (d > 0) { o = 1 - d / FRONT_FADE; s = 1 + 0.06 * clamp(d / FRONT_FADE, 0, 1); }
        else if (-d > HINT_AT) o = HINT * (1 - (-d - HINT_AT) / (BACK_FADE - HINT_AT));
        else if (-d > READ) o = 1 - (1 - HINT) * (-d - READ) / (HINT_AT - READ);
        o = clamp(o, 0, 1);
        p.style.opacity = o.toFixed(3);
        p.style.filter = -d > BLUR_FROM ? 'blur(3px)' : '';
        p.style.transform = `translate(-50%,-50%) translate3d(var(--x),var(--y),var(--z)) scale(${s.toFixed(4)})`;
        p.style.visibility = o < 0.01 ? 'hidden' : '';
        p.style.pointerEvents = o < 0.6 ? 'none' : '';
        p.style.willChange = near.includes(i) ? 'transform, opacity' : '';
        p.classList.toggle('is-near', i === reading);
        if (o < 0.01) p.setAttribute('aria-hidden', 'true'); else p.removeAttribute('aria-hidden');
        if (d > -700 && d < 120) this.activate(p);
      });
      const cur = this.nearestCam();
      this.rail?.querySelectorAll('button').forEach((b, i) => {
        if (i === cur) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      });
    }

    nearestCam() {
      let best = 0;
      CAM.forEach((c, i) => { if (Math.abs(c - this.cam) < Math.abs(CAM[best] - this.cam)) best = i; });
      return best;
    }

    activate(p) {
      if (this.live.has(p)) return;
      this.live.add(p);
      p.classList.add('is-live');
      p.dispatchEvent(new CustomEvent('tunnel:live', { bubbles: true }));
    }

    buildRail() {
      this.rail = this.root.querySelector('.tn-rail');
      if (!this.rail) return;
      this.rail.setAttribute('aria-label', 'Checkpoints');
      this.planes.forEach((p, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        const label = p.dataset.label || `Layer ${i + 1}`;
        b.setAttribute('aria-label', `Go to ${i + 1} of ${this.planes.length}: ${label}`);
        b.innerHTML = `<span>${label}</span>`;
        b.addEventListener('click', () => this.goTo(i));
        this.rail.append(b);
      });
    }
  }

  window.ATWTunnel = Tunnel;
  const start = () => document.querySelectorAll('.tn').forEach(el => { el.tunnel = new Tunnel(el); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
