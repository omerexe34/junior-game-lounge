/** Mağaza yapımı: sınırsız para yoktur. Satın almanın telefondaki yarısı tests/kasa.test.mjs'tedir. */
import test from 'node:test'; import assert from 'node:assert/strict'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { createBus } from '../src/core/events.js'; import { START_MONEY, createStore } from '../src/game/store.js'; import { STORE_MARK, bundleApp } from '../tools/build.mjs';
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
