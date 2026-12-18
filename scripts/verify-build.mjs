// © 2026 Anjalo Theophine Wilson · All Rights Reserved
// Release guard for the Vercel build of anjalowilson.com.
//
//   node scripts/verify-build.mjs            static checks (runs inside the Vercel build)
//   node scripts/verify-build.mjs --browser  static checks + headless Chromium checks (CI and local)
//
// Static checks (no dependencies):
//   a) every .mp4 the Brands & Concepts page plays exists in the output with a non-zero size;
//   c) every station inside the orbit stage (.portal-stage > section) has a non-empty title;
//   d) the "More worlds in development" closing block sits after the orbit gallery, never inside it.
// Browser checks (Playwright + Chromium, at 1440×900 and 390×844):
//   b) /?work=brand loads with no pageerror or console.error and the halo orbit reports data-orbit="ready";
//   c) the same station-title rule, on the live DOM;
//   d) the closing block's box never overlaps the gallery or the sticky orbit canvas; no sideways scroll.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, JSON.parse(readFileSync(path.join(root, 'vercel.json'), 'utf8')).outputDirectory || 'vercel-public');
const page = 'brand.html';
// The films the Brands & Concepts page must always have: the video reel and the hand film.
const REQUIRED_FILMS = ['/atw-automotive.mp4', '/videos/qame-ritual.mp4', '/videos/buhaira-cheminchery.mp4',
  '/videos/cheminchery-bus.mp4', '/fab-preview.mp4', '/assets/videos/brand-hand.mp4'];
const failures = [];
const fail = message => failures.push(message);
const pass = message => console.log(`  ✓ ${message}`);

// ---------- static ----------
console.log(`Verifying ${path.relative(root, out)}/${page}`);
if (!existsSync(path.join(out, page))) {
  console.error(`✗ ${page} is missing. Run node scripts/vercel-build.mjs first.`);
  process.exit(1);
}
const html = readFileSync(path.join(out, page), 'utf8');

// a) films
const films = new Set(REQUIRED_FILMS);
for (const [, url] of html.matchAll(/\s(?:src|data-source|data-local-video)="(\/[^"?#]+\.mp4)"/g)) films.add(url);
let filmCount = 0;
for (const url of films) {
  const file = path.join(out, url);
  if (!existsSync(file)) fail(`(a) ${url} is missing from the build output`);
  else if (statSync(file).size === 0) fail(`(a) ${url} is empty (0 bytes)`);
  else filmCount++;
}
if (filmCount === films.size) pass(`(a) ${filmCount} brand films present with non-zero size`);

// Direct <section> children of a container, found by tracking div/section nesting.
function childSections(source, openIndex) {
  const tags = /<(\/?)(div|section)\b[^>]*>/gi;
  tags.lastIndex = openIndex;
  const first = tags.exec(source);
  const stack = [first[2].toLowerCase()];
  const sections = [];
  let start = -1, end = -1;
  for (let match; (match = tags.exec(source));) {
    const [tag, closing, nameRaw] = match;
    const name = nameRaw.toLowerCase();
    if (!closing) {
      if (stack.length === 1 && name === 'section') start = match.index;
      stack.push(name);
    } else {
      stack.pop();
      if (stack.length === 1 && name === 'section' && start >= 0) { sections.push(source.slice(start, match.index + tag.length)); start = -1; }
      if (stack.length === 0) { end = match.index + tag.length; break; }
    }
  }
  return { sections, end };
}
const text = fragment => fragment.replace(/<[^>]+>/g, '').replace(/&[a-z#0-9]+;/gi, ' ').trim();

// c) station titles
const galleryAt = html.search(/<div class="portal-gallery"/);
const stageAt = html.search(/<div class="portal-stage"/);
if (galleryAt < 0 || stageAt < 0) fail('(c) .portal-gallery / .portal-stage not found');
else {
  const { sections } = childSections(html, stageAt);
  const untitled = sections.filter(section => {
    const title = section.match(/<([a-z0-9]+)[^>]*\bdata-brand-name\b[^>]*>([\s\S]*?)<\/\1>/i) || section.match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/i);
    return !title || !text(title[title.length - 1]);
  });
  if (sections.length < 3) fail(`(c) only ${sections.length} orbit stations found`);
  else if (untitled.length) fail(`(c) ${untitled.length} orbit station(s) have no title: ${untitled.map(s => s.slice(0, 90)).join(' | ')}`);
  else pass(`(c) all ${sections.length} orbit stations have titles`);

  // d) closing block placement
  const { end: galleryEnd } = childSections(html, galleryAt);
  const closingAt = html.search(/<section[^>]*\bid="brand-closing"/);
  if (closingAt < 0) fail('(d) #brand-closing section not found');
  else if (closingAt < galleryEnd) fail('(d) #brand-closing is inside the orbit gallery');
  else if (!/More worlds in development/.test(html.slice(closingAt))) fail('(d) "More worlds in development" is not in #brand-closing');
  else pass('(d) "More worlds in development" is a standalone section after the orbit gallery');
}

// ---------- browser ----------
async function browserChecks() {
  let chromium;
  try { ({ chromium } = createRequire(path.join(root, 'package.json'))('playwright')); }
  catch { fail('(b) --browser needs Playwright: npm install --no-save playwright && npx playwright install chromium'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
    '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.glb': 'model/gltf-binary' };
  const server = createServer((req, res) => {
    let url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (url === '/') url = '/' + page; // the Vercel rewrite of /?work=brand
    const file = path.join(out, path.normalize(url));
    if (!file.startsWith(out) || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    const size = statSync(file).size, range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
    const type = types[path.extname(file)] || 'application/octet-stream';
    if (range) {
      const start = Number(range[1] || 0), stop = Math.min(size - 1, range[2] ? Number(range[2]) : size - 1);
      res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${stop}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': stop - start + 1 });
      res.end(readFileSync(file).subarray(start, stop + 1));
    } else {
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes' });
      res.end(readFileSync(file));
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  try {
    for (const [width, height, label] of [[1440, 900, 'desktop'], [390, 844, 'mobile']]) {
      const context = await browser.newContext({ viewport: { width, height } });
      const tab = await context.newPage();
      const errors = [];
      // Only this build is under test: third-party hosts are blocked, so their load failures are not counted.
      await tab.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
      tab.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
      tab.on('console', message => {
        if (message.type() !== 'error') return;
        const where = message.location().url || '';
        if (/Failed to load resource/.test(message.text()) && !where.startsWith(origin)) return;
        errors.push(`console.error: ${message.text()}`);
      });
      await tab.goto(`${origin}/?work=brand`, { waitUntil: 'load' });
      // Walk through the page so every scene (reel, orbit, finale, closing) is exercised.
      const total = await tab.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y <= total; y += Math.round(height * .8)) { await tab.evaluate(top => scrollTo(0, top), y); await tab.waitForTimeout(60); }
      const gallery = await tab.evaluate(() => { const r = document.querySelector('.portal-gallery').getBoundingClientRect(); return { top: r.top + scrollY, height: r.height }; });
      await tab.evaluate(g => scrollTo(0, g.top + g.height * .4), gallery);
      const orbit = await tab.waitForFunction(() => document.querySelector('.portal-gallery')?.dataset.orbit, null, { timeout: 20000 })
        .then(handle => handle.jsonValue()).catch(() => 'timeout');
      if (orbit === 'ready') pass(`(b) ${label}: halo orbit initialised`);
      else fail(`(b) ${label}: halo orbit did not initialise (data-orbit=${orbit})`);

      const titles = await tab.evaluate(() => [...document.querySelectorAll('.portal-stage > section')].map(s => (s.querySelector('[data-brand-name], h2')?.textContent || '').trim()));
      if (titles.length && titles.every(Boolean)) pass(`(c) ${label}: ${titles.length} live stations titled`);
      else fail(`(c) ${label}: untitled live station in [${titles.map(t => JSON.stringify(t)).join(', ')}]`);

      // Finale on screen, then the closing block on screen: boxes must never intersect.
      const overlaps = [];
      const stops = [gallery.top + gallery.height - height, gallery.top + gallery.height - height * .5, gallery.top + gallery.height, total];
      for (const top of stops) {
        await tab.evaluate(y => scrollTo(0, y), top); await tab.waitForTimeout(400);
        const boxes = await tab.evaluate(() => {
          const box = el => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; };
          return { closing: box(document.querySelector('#brand-closing')), gallery: box(document.querySelector('.portal-gallery')),
            canvas: box(document.querySelector('.orbit-canvas')), overflow: document.documentElement.scrollWidth - innerWidth,
            heading: getComputedStyle(document.querySelector('#portal-finale-heading')).visibility };
        });
        const hit = (a, b) => Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) * Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
        if (hit(boxes.closing, boxes.gallery) > 0.5) overlaps.push(`closing overlaps gallery at y=${Math.round(top)}`);
        if (hit(boxes.closing, boxes.canvas) > 0.5) overlaps.push(`closing overlaps orbit canvas at y=${Math.round(top)}`);
        if (boxes.overflow > 1) overlaps.push(`horizontal overflow ${boxes.overflow}px at y=${Math.round(top)}`);
        if (top === total && boxes.heading !== 'visible') overlaps.push('closing heading is not visible');
      }
      if (overlaps.length) fail(`(d) ${label}: ${overlaps.join('; ')}`);
      else pass(`(d) ${label}: closing block clear of the orbit at ${stops.length} scroll positions`);

      if (errors.length) fail(`(b) ${label}: ${errors.length} runtime error(s): ${errors.slice(0, 5).join(' | ')}`);
      else pass(`(b) ${label}: no pageerror or console.error`);
      await context.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
}

if (process.argv.includes('--browser')) await browserChecks();
else console.log('  · browser checks skipped (run with --browser; CI runs them on every push)');

if (failures.length) {
  console.error(`\n✗ ${failures.length} check(s) failed:\n` + failures.map(f => `  - ${f}`).join('\n'));
  process.exit(1);
}
console.log('\nAll release checks passed.');
