// Build a standalone copy without starting Streamlit or exporting its secrets.
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, copyFileSync, linkSync } from 'node:fs';
import { posix as path } from 'node:path';

const out = 'vercel-public';
const read = file => readFileSync('dist/' + file, 'utf8');
const watch = [...read('meridian/index.html').matchAll(/<script>([\s\S]*?)<\/script>/g)];
if (watch.length !== 4) throw Error('Check Meridian runtime and watch model order');
const runtime = (id, code) => `<script type="text/plain" id="${id}">${code}</script>`;
const three = runtime('three-runtime', watch[0][1]);
const scripts = {
  home: ['watch-preview.js'],
  brand: ['brand-orbit.js', 'brand-portals.js'],
  web: ['systems-web.js'],
  studies: ['safe-havens/molten-stage.js', 'studies-library.js'],
  skills: [], pulse: []
};

function portfolio(view) {
  const preview = ['brand', 'home'].includes(view);
  let extras = scripts[view].length ? three : '';
  if (preview) extras += runtime('watch-renderer', watch[1][1]);
  for (const src of scripts[view]) extras += `<script src="${src}" defer></script>`;
  const template = read('index.html');
  return (view === 'pulse' ? template.replaceAll('href="?work=', 'href="https://www.anjalowilson.com/?work=') : template)
    .replace(/<!-- portfolio:([\w,]+) -->([\s\S]*?)<!-- \/portfolio -->/g, (_, keys, block) =>
      keys.split(',').some(k => k === view || (view !== 'home' && k === 'subpage')) ? block : '')
    .replace('data-portfolio-page=""', `data-portfolio-page="${view}"`)
    .replace(/<script src="([^"]+)" defer><\/script>/g, (tag, src) =>
      Object.values(scripts).flat().includes(src) || (!preview && src.startsWith('after-hours/')) ? '' : tag)
    .replace(/href="(qame|meridian|after-hours)\/"/g, 'href="/?experience=$1"')
    .replaceAll('href="apps/?app=', 'href="/?app=')
    .replace('</body>', () => extras + '</body>');
}

function experience(folder) {
  let page = read(folder + '/index.html');
  if (folder === 'after-hours') page = page.replace('<script src="bottle.js">', tag => three + tag);
  if (folder === 'safe-havens') {
    const data = read('safe-havens/safe_havens_data.json').replaceAll('<', '\\u003c');
    page = page.replace('</body>', () =>
      `<script id="safe-havens-data" type="application/json">${data}</script>` +
      runtime('safe-havens-three', watch[0][1]) + '</body>');
  }
  return page;
}

const home = 'https://www.anjalowilson.com/';
function homeMetadata(page) {
  const title = 'Anjalo Wilson | Enterprise Systems, Commercial Intelligence &amp; Brand Architecture | ATW';
  const ogTitle = 'ATW · Anjalo Theophine Wilson';
  const description = 'ATW, led by Anjalo Theophine Wilson: enterprise software, commercial intelligence and bespoke brand architecture. Live business platforms, financial analytics, brand worlds and case studies.';
  const logo = home + 'og-logo.png';
  // One entity for search: the site (ATW) and its author (Anjalo Wilson).
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': home + '#site', url: home, name: 'ATW',
        alternateName: 'ATW.', inLanguage: 'en', publisher: { '@id': home + '#anjalo' } },
      { '@type': 'Person', '@id': home + '#anjalo', name: 'Anjalo Wilson',
        alternateName: ['Anjalo Theophine Wilson', 'Anjalo T. Wilson'],
        url: home, image: logo,
        jobTitle: 'Product Developer, Business Intelligence & Brand Strategist',
        worksFor: { '@type': 'Organization', '@id': home + '#studio', name: 'ATW', url: home, logo },
        sameAs: [
          'https://www.linkedin.com/in/anjalowilson',
          'https://clearview-platform-anjalotheophinewilson.streamlit.app/',
          'https://careem-auto-analyst-ms3azkdx8grjenv5jj56a3.streamlit.app/'
        ] }
    ]
  };
  return page.replace(/<title>.*?<\/title>/, `<title>${title}</title>`)
    .replace(/<meta name="description" [^>]*>/, `<meta name="description" content="${description}">
<link rel="canonical" href="${home}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="ATW">
<meta property="og:title" content="${ogTitle}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${home}">
<meta property="og:image" content="${logo}">
<meta property="og:image:width" content="512">
<meta property="og:image:height" content="512">
<meta property="og:image:alt" content="ATW monogram">
<script type="application/ld+json">${JSON.stringify(graph)}</script>`);
}

function publish(file, page) {
  if (file === 'home.html') page = homeMetadata(page);
  // Query rewrites leave the browser at /, so resolve files from the original folder.
  const html = page.replace(/<(?:a|link|script|video|img|source)\s[^>]*>/gi, tag =>
    tag.replace(/\s(src|href|poster|data-source)="([^"]+)"/g, (attr, key, value) => {
      if (/^(?:[a-z]+:|\/|#|\?)/i.test(value)) return attr;
      const local = path.resolve('/', path.dirname(file), value);
      if (local.endsWith('.mp4')) {
        // Films play from this Vercel deployment, so they stay up even if the
        // Supabase project pauses. Supabase is kept only as the backup copy that
        // ATWOptics switches to if the Vercel file fails or stalls.
        const base = 'https://llehlwxvrceyoeukqueh.supabase.co/storage/v1/object/public/studio-media';
        return ` ${key}="${local}" data-local-video="${base}/${encodeURIComponent(path.basename(local))}"`;
      }
      return ` ${key}="${local}"`;
    }));
  // Icons are built from logo.png by scripts/make_icons.py.
  const icons = `<link rel="icon" type="image/png" sizes="96x96" href="/favicon-96x96.png">
<link rel="icon" type="image/png" sizes="192x192" href="/favicon-192x192.png">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" href="/atw-mark.svg" type="image/svg+xml">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">`;
  writeFileSync(out + '/' + file, html.replace('</head>', icons + '\n</head>'));
}

rmSync(out, {recursive: true, force: true});
mkdirSync(out);
for (const file of readdirSync('dist', {recursive: true})) {
  if (!/\.(css|js|jpg|webp|mp4|json|txt|xml|woff2?|png|ico|svg)$/i.test(file) || file === 'heartbeat.js') continue;
  const target = out + '/' + file;
  mkdirSync(path.dirname(target), {recursive: true});
  const src = file.endsWith('.js') && existsSync('release/' + file) ? 'release/' + file : 'dist/' + file;
  try { linkSync(src, target); } catch { copyFileSync(src, target); }
}
for (const view of Object.keys(scripts)) publish(view + '.html', portfolio(view));
for (const dir of ['apps','after-hours','meridian','safe-havens','qame']) publish(dir + '/index.html', experience(dir));

// Give each product host a complete landing page even without a query string.
for (const app of ['clearview', 'fleetrelay', 'careem', 'verifydesk']) {
  const page = experience('apps')
    .replace(/<!-- app:(\w+) -->([\s\S]*?)<!-- \/app -->/g, (_, key, block) => key === app ? block : '')
    .replace('data-product="clearview"', `data-product="${app}" data-app="${app}"`);
  const hostPrefix = app === "careem" ? "careemautoanalyst" : app;
  if (!page.includes(`https://${hostPrefix}-`) || !page.includes('class="tn"')) throw Error('Missing product ' + app);
  publish(`apps/${app}.html`, page);
}

// The Streamlit runtime keeps the app's existing WebSocket session and secrets.
// Load it directly, avoiding the outer cloud dashboard and its third-party cookies.
mkdirSync(out + '/live');
const products = {clearview: 'ClearView', careem: 'Careem Auto-Analyst', fleetrelay: 'FleetRelay', verifydesk: 'VerifyDesk'};
for (const [app, title] of Object.entries(products)) {
  const walkthrough = readFileSync(out + '/apps/' + app + '.html', 'utf8');
  const urls = [...walkthrough.matchAll(/class="cta" href="(https:\/\/[a-z0-9-]+\.streamlit\.app\/)"/g)].map(m => m[1]);
  if (urls.length !== 2 || urls[0] !== urls[1]) throw Error('Check workspace links for ' + app);
  const url = urls[0];
  publish('live/' + app + '.html', `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src ${url}; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'">
<title>${title} · Anjalo Wilson</title>
<style>
body{margin:0;background:#101418}
iframe{position:fixed;inset:0;width:100%;height:100%;border:0}
a{position:fixed;top:-100px;background:white;color:black;padding:12px}
a:focus{top:0;z-index:1}
</style>
</head>
<body>
<a href="${url}">Open ${title} directly on Streamlit</a>
<iframe title="${title}" src="${url}~/+/?embed=true" allow="fullscreen; clipboard-write" referrerpolicy="strict-origin"></iframe>
</body></html>`);
}

// Fail the deployment if a page would ship without a local asset or video fallback.
for (const rule of JSON.parse(readFileSync('vercel.json')).rewrites) {
  const match = rule.has?.[0].value.match(/^\(\?<([a-z]+)>([a-z|-]+)\)$/);
  const targets = match ? match[2].split('|').map(name => rule.destination.replace(':' + match[1], name)) : [rule.destination];
  for (const target of targets) {
    const page = readFileSync(out + target, 'utf8');
    for (const [, url] of page.matchAll(/\s(?:src|href|poster|data-local-video)="(\/[^"?#]*)/g)) {
      if (!existsSync(out + url)) throw Error(`${target} references missing ${url}`);
    }
  }
}
