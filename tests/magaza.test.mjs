/** Mağaza yapımı: sınırsız para yoktur. Satın almanın telefondaki yarısı tests/kasa.test.mjs'tedir. */
import test from 'node:test'; import assert from 'node:assert/strict'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { createBus } from '../src/core/events.js'; import { START_MONEY, createStore } from '../src/game/store.js'; import { STORE_MARK, bundleApp } from '../tools/build.mjs';
import { readdirSync, readFileSync } from 'node:fs'; import { join } from 'node:path'; import { ROOT } from '../tools/build.mjs';
const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; }, open = (storage, o) => createStore(createBus(), { storage, autosave: 1e6, ...o });

test('mağaza sürümünde sınırsız para yoktur: denemede açık kalmış kayıtta da kapanır, ayardan açılmaz, dolap ve biriken para durur', () => {
  const st = mem(), a = open(st, { bol: true }); assert.ok(a.rich); a.buy('sahin'); a.money(700); a.save();
  const b = open(st, { magaza: true }); assert.equal(b.rich, false); assert.equal(b.purse, START_MONEY + 700); assert.ok(b.owned('sahin')); assert.equal(b.canBuy('kasirga').code, 'money');
  assert.equal(b.setting('bol', 'acik'), 'kapali'); assert.equal(b.rich, false); b.adopt({ ...a.data, settings: { bol: 'acik' } }); assert.equal(b.rich, false, 'kayıt koduyla da açılmaz'); b.reset(); assert.equal(b.rich, false); b.save(); assert.equal(open(st, { bol: true }).rich, false);
  assert.equal(open(mem(), { bol: true, magaza: true }).rich, false, 'mağaza her şeyin üstündedir');
});
test('mağaza yapımının betiğinde sınırsız para kapalı ve sayfası işaretli, deneme yapımı olduğu gibi', async () => {
  const how = async magaza => {
    const f = await bundleApp({ magaza }), js = f['oyun.js'].toString('latin1'), look = n => new RegExp(`[ ,;]${n.replace(/\$/g, '\\$&')}=(!?[\\w$]+)[,;]`).exec(js)[1], value = v => (/^!?[01]$/.test(v) ? v === '!0' : v[0] === '!' ? !value(v.slice(1)) : value(look(v))); // küçültülmüş betikte değer değişkenin arkasında durur
    return [f['index.html'].includes(STORE_MARK), .../\{bol:([!\w$]+),magaza:([!\w$]+)\}/.exec(js).slice(1).map(value)];
  };
  assert.deepEqual(await how(true), [true, false, true]); assert.deepEqual(await how(false), [false, true, false]);
});
test('sınırsız paralı oyun mağazaya paketlenemez', () => {
  const run = (...a) => spawnSync(process.execPath, ['tools/android/build-apk.mjs', ...a], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8' }).stderr;
  assert.match(run('--aab'), /--magaza ver/); assert.match(run('--magaza', '--yanina'), /mağazaya gitmez/); assert.match(run('--magaza', '--debug'), /incelenebilir olamaz/);
});
test('mağaza klasörü: gizlilik metni sunucununkiyle, ürünler ve fiyatlar oyununkiyle aynı; eski ad ve boş yer yok', async () => {
  const { PAGES } = await import('../tools/android/gizlilik.mjs'), { PACKS, ROOMS, STARTER } = await import('../src/data/market.js'), at = f => readFileSync(join(ROOT, 'magaza', f), 'utf8'); for (const [f, text] of Object.entries(PAGES)) assert.equal(at(f).trim(), text.trim(), f + ': node tools/android/gizlilik.mjs');
  const rows = new Map(at('URUNLER.md').split('\n').filter(l => l.startsWith('| `')).map(l => l.split('|').map(c => c.trim())).map(c => [c[1].slice(1, -1), c.slice(6, 8)])); assert.deepEqual([...rows].sort(), [...PACKS, STARTER, ...ROOMS].map(p => [p.id, [p.usd, p.tl].map((n, i) => n.toFixed(2).replace('.', ',') + (i ? ' TL' : ' $'))]).sort());
  for (const f of readdirSync(join(ROOT, 'magaza')).filter(f => /txt|md|html/.test(f))) assert.doesNotMatch(at(f), /Junior Freeride|DEVELOPER NAME|workers\.dev/, f);
});
