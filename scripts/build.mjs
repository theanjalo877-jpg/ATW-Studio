// © 2026 Anjalo Theophine Wilson · All Rights Reserved
// From the repo root: npm install --no-save --no-package-lock terser@5
// node scripts/build.mjs
import { minify } from 'terser';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const options = {
  compress: false, mangle: { toplevel: false }, sourceMap: false,
  format: { comments: false, inline_script: true, quote_style: 2 }
};

async function emit(name, source) {
  const { code } = await minify(source, options);
  if (!code || /sourceMappingURL|<\/script/i.test(code)) throw new Error(name);
  const output = join('release', name);
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, '/*! © 2026 Anjalo Theophine Wilson · All Rights Reserved */\n' + code + '\n');
}

async function build(dir = '') {
  for (const file of await readdir(join('dist', dir), { withFileTypes: true })) {
    const name = join(dir, file.name);
    if (file.isDirectory()) await build(name);
    else if (file.name.endsWith('.js')) await emit(name, await readFile(join('dist', name), 'utf8'));
  }
}
await build();
const page = await readFile('dist/meridian/index.html', 'utf8');
const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if (scripts.length !== 4 || !scripts[0][1].includes('Three.js Authors') || !scripts[2][1].includes('GSAP')) {
  throw new Error('Unexpected Meridian script order');
}
await emit('meridian/watch-model.js', scripts[1][1]);
await emit('meridian/watch-motion.js', scripts[3][1]);
