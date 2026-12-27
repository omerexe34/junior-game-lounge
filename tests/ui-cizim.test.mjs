import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync, statSync } from 'node:fs'; import { transformSync } from 'esbuild';
import { HERO, JUMPS } from '../src/game/cinema.js'; import { text } from '../tools/arayuz/pafta.mjs'; import { makeWorld } from './feel-world.mjs'; import { ITEMS } from '../src/data/catalog.js';
import { ICON_NAMES, iconSVG } from '../src/ui/icons.js'; import { hasPhoto } from '../src/ui/foto.js'; import { stil } from '../tools/stil.mjs'; import { lineLength, profile } from '../src/ui/pafta.js';

const root = new URL('../', import.meta.url), read = p => readFileSync(new URL(p, root), 'utf8'), css = stil().replace(/\/\*[\s\S]*?\*\//g, ''), { world, ground } = makeWorld();
const ui = readdirSync(new URL('src/ui/', root)).filter(f => f.endsWith('.js')), sources = [...ui.map(f => 'src/ui/' + f), 'src/index.html', 'src/main.js'].map(read).join('\n');

test('yükleme ekranındaki binici logonun binicisidir, tek dolu parçadır; simgelerde yuvarlak uç ve çizgi yoktur', () => { assert.match(read('src/index.html'), /id="load-bar"><svg viewBox="0 0 100 100"[^>]*><g><path fill="currentColor" fill-rule="evenodd" d="M[^"]{900,}"\/><\/g><\/svg>/); for (const n of ICON_NAMES) assert.doesNotMatch(iconSVG(n), /stroke|undefined|NaN/, n); });
test('ekranların andığı her simge listede vardır', () => { const at = [...sources.matchAll(/\b(?:icon|iconSVG)\('([^']+)'\)|\bcorner\(ctx, '([^']+)'/g)].map(m => m[1] || m[2]); assert.ok(at.length > 12); assert.deepEqual(at.filter(n => !ICON_NAMES.includes(n)), []); });
test('harita, kasaba planıyla aynı', () => assert.ok(text === read('src/ui/pafta-veri.js'), 'plan değişti: node --import ./tools/node-assets.mjs tools/arayuz/pafta.mjs'));
test('her hattın kesiti ve fotoğrafı, her meydanın fotoğrafı var; hepsi 1,9 MB içinde', () => {
  for (const r of world.races) { assert.ok(hasPhoto(r.id), r.id); assert.ok(lineLength(r.id) > 100, r.id); assert.doesNotMatch(profile(r.id, 200, 40), /NaN|undefined/, r.id); } for (const z of world.scoreZones) assert.ok(hasPhoto('m_' + z.id), z.id); for (const m of world.miles) assert.ok(hasPhoto(m.id), m.id);
  const dir = new URL('assets/foto/', root), all = readdirSync(dir).reduce((n, f) => n + statSync(new URL(f, dir)).size, 0); assert.ok(all < 1.9e6, all + ' bayt');
});
test('başlık filmi: transferleri şehirde var, sürücü merdivende durur, kamera basamağın üstündedir', () => {
  const ids = new Set(world.transfers.map(q => q.id)); assert.deepEqual(JUMPS.map(j => j[0]).filter(id => !ids.has(id)), []);
  for (const q of HERO) { const h = (x, z) => ground.height(x, z, 1e3), y = h(q.x, q.z); assert.ok(h(q.x, q.z - 2) - h(q.x, q.z + 2) > 1, `${q.x},${q.z} basamak değil`); assert.ok(y + q.up > h(q.x + Math.sin(q.cam) * q.r, q.z + Math.cos(q.cam) * q.r) + 0.3, `${q.x},${q.z} kamera basamağa gömülür`); }
});
test('tek görünüş (docs/GORUNUM.md): iki yazı tipi, köşe yuvarlanmaz, gölge, bulanıklık ve ışıma yok, eski görünüşün boyaları dönmez', () => {
  assert.doesNotMatch(css, /blur\(|backdrop|filter:|text-transform|letter-spacing|italic/); assert.doesNotMatch(css, /--(?:emaye|kagit|gunes|kiremit|turkuaz|egri|boya)\b/); assert.match(css, /clip-path/); for (const [, r] of css.matchAll(/border-radius:\s*([^;}]+)/g)) assert.match(r.trim(), /^(?:0|50%|inherit)$/, 'köşe ' + r);
  for (const [, f] of css.matchAll(/font:\s*([^;}]+)/g)) assert.match(f, /var\(--(?:yazi|iri)\)|inherit|monospace/, 'yazı ' + f); for (const [, s] of css.matchAll(/box-shadow:\s*([^;}]+)/g)) for (const part of s.replace(/calc\([^)]*\)/g, '0').split(/,(?![^(]*\))/)) { const n = part.match(/-?[\d.]+(?:px|rem)?(?= |$)/g) || []; assert.ok(n.length < 3 || parseFloat(n[2]) === 0, 'bulanık gölge: ' + part); }
});
test('stil dosyasında ölü sınıf, çift ya da boşta duran canlandırma yok', () => {
  const names = [...css.matchAll(/@keyframes ([\w-]+)/g)].map(m => m[1]); assert.equal(new Set(names).size, names.length, 'aynı adlı iki @keyframes: ' + names.filter((n, i) => names.indexOf(n) !== i)); for (const n of names) assert.match(css, new RegExp(`animation[^;}]*\\b${n}\\b`), n);
  const cls = new Set([...css.replace(/\{[^{}]*\}/g, '{}').matchAll(/\.([a-zA-Z][\w-]*)/g)].map(m => m[1])); assert.deepEqual([...cls].filter(c => !new RegExp(`(?<![\\w-])${c}(?![\\w-])`).test(sources)), []);
});
test('bir sınıfın yeri ve boyu tek dosyada yazılıdır: ekran dosyaları birbirinin sınıfını ezmez', () => { // aynı ad iki ekranda ayrı şey olunca biri ötekinin yerine kayar
  const at = {}; for (const f of readdirSync(new URL('src/ui/css/', root)).filter(f => f !== 'temel.css')) for (const [, sel] of read('src/ui/css/' + f).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)) for (const s of sel.split(',')) { const m = s.trim().match(/^\.([\w-]+)$/); if (m) (at[m[1]] ||= new Set()).add(f); }
  assert.deepEqual(Object.entries(at).filter(([, s]) => s.size > 1).map(([k, s]) => k + ': ' + [...s]), []);
});
/** Kaynaktaki yazılar: yorumlar atılır, içinde Türkçe harf ya da iki sözcük olan dizgiler kalır. */
const words = file => [...transformSync(read(file), { charset: 'utf8', minifyWhitespace: true, legalComments: 'none' }).code.matchAll(/"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)].map(m => (m[1] ?? m[2] ?? m[3]).replace(/\$\{[^}]*\}/g, '0')).filter(s => /[çğışöüÇĞİŞÖÜ]/.test(s) && !/[<>{}]|^\W*$/.test(s));
test('sayfa hiçbir ekranda yerinden kaymaz: #app kırpar ama kaydırılamaz, sayfanın içinde duran şeritler kendini kaydırır', () => { // dersin parmağı ekranın altına taşarken açılan görevler bütün oyunu 8 px yukarı itiyordu
  assert.match(css, /#app \{[^}]*overflow: clip/); assert.doesNotMatch(read('src/ui/tasks.js'), /scrollIntoView/);
});
test('sözler sade: noktalı virgül, uzun çizgi, üç nokta, emoji yok', () => {
  const files = [...ui.map(f => 'src/ui/' + f), 'src/game/missions.js', 'src/game/missions-data.js', 'src/game/missions-modes.js', 'src/game/store.js', 'src/game/assist.js', 'src/game/assist-hint.js', 'src/game/tricks.js', 'src/main.js'], bad = [];
  for (const f of files) for (const s of words(f)) if (/[;–—…]|\.\.\.|[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(s)) bad.push(`${f}: ${s}`); assert.deepEqual(bad, []);
  for (const i of ITEMS) assert.ok(!i.desc || i.desc.split(' ').length <= 6 && !/[;.–—…]/.test(i.desc), `${i.id}: ${i.desc}`); for (const t of world.transfers) assert.ok(t.desc.split(' ').length <= 6 && !/[;.–—…]/.test(t.desc), `${t.id}: ${t.desc}`);
});
