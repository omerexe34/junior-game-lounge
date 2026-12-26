// Duvar resimlerinin atlasını boyar: tools/resim/*.js çizer, sonuç assets/duvar.webp olur. Yerleşim src/world/mural-atlas.js'tedir.
//   node tools/resim.mjs                      atlası yazar
//   node tools/resim.mjs --bak klasör [ad,…]  resimleri tek tek, dört kat büyük PNG olarak bırakır
import { build } from 'esbuild';
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..'), arg = process.argv.slice(2), bak = arg.indexOf('--bak');
const { chromium } = createRequire(import.meta.url)(join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'playwright')); // play.mjs ile aynı kurulum
const js = (await build({ entryPoints: [join(ROOT, 'tools/resim/atlas.js')], bundle: true, format: 'iife', globalName: 'RESIM', write: false, logLevel: 'warning' })).outputFiles[0].text;
const tarayici = await chromium.launch(), sayfa = await tarayici.newPage(); await sayfa.setContent('<!doctype html><meta charset="utf-8">'); await sayfa.addScriptTag({ content: js });
const yaz = (yol, b64) => { const b = Buffer.from(b64, 'base64'); writeFileSync(yol, b); console.log(yol, (b.length / 1024).toFixed(0) + ' KB'); };
if (bak >= 0) { const [, yer, adlar] = arg.slice(bak); mkdirSync(yer, { recursive: true }); for (const ad of adlar ? adlar.split(',') : await sayfa.evaluate(() => RESIM.adlar)) yaz(join(yer, ad + '.png'), await sayfa.evaluate(a => RESIM.tek(a), ad)); }
else yaz(join(ROOT, 'assets/duvar.webp'), await sayfa.evaluate(() => RESIM.atlas()));
await tarayici.close();
