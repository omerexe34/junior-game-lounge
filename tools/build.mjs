// src/ -> tek dosyalık index.html (depo kökü). Sunucusuz da açılır.
import { build } from 'esbuild'; import { readFileSync, writeFileSync } from 'node:fs';
export async function bundle({ minify = true } = {}) {
  const r = await build({ entryPoints: ['src/main.js'], bundle: true, format: 'esm', minify, write: false, target: 'es2021', legalComments: 'none', logLevel: 'warning', loader: { '.css': 'text' } });
  const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--'), css = readFileSync('src/ui/style.css', 'utf8');
  return readFileSync('src/index.html', 'utf8').replace('<!--CSS-->', () => `<style>\n${css}\n</style>`).replace('<!--JS-->', () => `<script type="module">\n${js}\n</script>`);
}
if (process.argv[1]?.endsWith('build.mjs')) { const h = await bundle(); writeFileSync('index.html', h); console.log('index.html', (h.length / 1024).toFixed(0), 'KB'); }
