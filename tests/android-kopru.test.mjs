import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { SAVE_KEY, createBackup, createNative, restoreSave } from '../src/core/native.js';
import { SAVE_KEY as STORE_KEY } from '../src/game/store.js';
import { STILLER, stil } from '../tools/stil.mjs';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
/** Tarayıcı deposu ve kabuk taklidi. */
const box = (init = {}) => { const m = new Map(Object.entries(init)); return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const shell = (json = '', stamp = '0') => ({ json, stamp, saves: 0, load() { return this.json; }, saved() { return this.stamp; }, save(j, s) { this.json = j; this.stamp = s; this.saves++; } });
const KEY = 'junior-freeride', STAMP = KEY + '.an', save = money => JSON.stringify({ v: 1, money });

test('yedek ve sayfanın başındaki betik, oyunun kendi kayıt anahtarını kullanır', () => { assert.equal(SAVE_KEY, STORE_KEY); assert.ok(readFileSync(new URL('../src/erken.js', import.meta.url), 'utf8').includes(`getItem('${STORE_KEY}')`)); });

test('WebView deposu silinmişse kayıt yedekten gelir', () => {
  const s = box(), n = shell(save(900), '500');
  assert.equal(restoreSave(n, s), true); assert.equal(s.getItem(KEY), save(900)); assert.equal(s.getItem(STAMP), '500');
});
test('yeni olan kazanır: eski yedek kaydı ezmez, yeni yedek ezer', () => {
  const s = box({ [KEY]: save(10), [STAMP]: '800' });
  assert.equal(restoreSave(shell(save(5), '700'), s), false); assert.equal(s.getItem(KEY), save(10));
  assert.equal(restoreSave(shell(save(20), '900'), s), true); assert.equal(s.getItem(KEY), save(20));
});
test('bozuk kayıt yedekle değişir, bozuk yedek kullanılmaz', () => {
  const s = box({ [KEY]: '{"v":1,"mon', [STAMP]: '800' });
  assert.equal(restoreSave(shell('{bozuk', '900'), s), false); assert.equal(restoreSave(shell('', '0'), s), false);
  assert.equal(restoreSave(shell(save(7), '800'), s), true); assert.equal(s.getItem(KEY), save(7));
});
test('yedek yalnız kayıt değişince yazılır ve damgası hep büyür', () => {
  const later = Date.now() + 1e7, s = box({ [KEY]: save(1), [STAMP]: String(later) }), n = shell(), backup = createBackup(n, s);
  assert.equal(backup(), true); assert.equal(backup(), false); assert.equal(n.saves, 1);
  s.setItem(KEY, save(2)); assert.equal(backup(), true); assert.equal(n.json, save(2)); assert.ok(+n.stamp > later); assert.equal(s.getItem(STAMP), n.stamp);
  assert.equal(restoreSave(n, s), false, 'eşit damgada kayıt yerinde kalır');
});
test('kabuk ya da depo hata verirse oyun durmaz', () => {
  const bad = { getItem() { throw new Error('kapalı'); }, setItem() { throw new Error('kapalı'); } }, warn = console.warn; console.warn = () => {};
  try { assert.equal(restoreSave(shell(save(1), '5'), bad), false); assert.equal(createBackup(shell(), bad)(), false); assert.equal(createBackup({ save() { throw new Error('dolu'); } }, box({ [KEY]: save(1) }))(), false); }
  finally { console.warn = warn; }
});
test('tarayıcıda köprü boştur ama hata vermez', () => {
  const n = createNative(); assert.equal(n.present, false); assert.equal(n.otherMusic, false); n.buzz(8); n.fps('max'); n.exit();
});
test('titreşim deseni kabuğa tek çağrıyla gider; desen bilmeyen eski kabuk ilk vuruşu çalar', async () => {
  const played = async (...names) => { // köprü kabuğu bir kez, yüklenirken arar: her kabuk için ayrı yüklenir
    const out = []; globalThis.JFNative = Object.fromEntries(names.map(k => [k, (...a) => { out.push([k, ...a]); }]));
    try { const n = (await import('../src/core/native.js?' + names)).createNative(); for (const p of [8, [14, 45, 22], [20, 90, 20, 90], 0]) n.buzz(p); return out; } finally { delete globalThis.JFNative; }
  };
  assert.deepEqual(await played('buzz', 'pattern'), [['buzz', 8], ['pattern', '14,45,22', 255], ['pattern', '20,90,20,90', 130], ['pattern', '', 255]]);
  assert.deepEqual(await played('buzz'), [['buzz', 8], ['buzz', 14], ['buzz', 20]]);
});

test('Android manifesti yalnız titreşim, birlikte sürüş için internet ve arkadaşlarla konuşmak için mikrofon izni ister, şifresiz bağlantı kapalı, davet bağlantısı oyunu açar', () => {
  const m = read('android/app/src/main/AndroidManifest.xml'); assert.deepEqual([...m.matchAll(/uses-permission[^>]*name="([^"]+)"/g)].map(x => x[1]), ['android.permission.INTERNET', 'android.permission.ACCESS_NETWORK_STATE', 'android.permission.VIBRATE', 'android.permission.RECORD_AUDIO', 'android.permission.MODIFY_AUDIO_SETTINGS']); assert.match(m, /hardware\.microphone" android:required="false"/); assert.match(m, /usesCleartextTraffic="false"/); assert.match(m, /<data android:scheme="juniorfreeride" android:host="k" \/>/);
});
test('köprünün iki yakası aynı adları kullanır', () => {
  const java = read('android/app/src/main/java/com/juniorfreeride/game/Bridge.java'), js = read('src/core/native.js') + read('src/index.html');
  const offered = [...java.matchAll(/@JavascriptInterface public \w+ (\w+)\(/g)].map(x => x[1]), used = [...new Set([...js.matchAll(/\bcall\('(\w+)'/g), ...js.matchAll(/\bnative\.(load|saved|save|file\w+|canKeep)\(/g), ...js.matchAll(/\bN\.(\w+)\(/g)].map(x => x[1]))];
  assert.deepEqual(used.filter(k => !offered.includes(k)), []); assert.deepEqual(offered.filter(k => !used.includes(k)), []);
  const called = [...read('android/app/src/main/java/com/juniorfreeride/game/MainActivity.java').matchAll(/js\("(\w+)\(/g)].map(x => x[1]);
  for (const k of new Set([...called, 'back'])) assert.match(js, new RegExp(`\\n  ${k}(\\(|:)|, ${k}\\(`), 'JFHost.' + k);
});
test('sayfa dışarıdan hiçbir şey istemez', () => { // gömülü SVG'nin ad alanı bir adres değildir, istek doğurmaz
  const page = read('src/index.html') + stil().replaceAll('http://www.w3.org/2000/svg', ''); assert.deepEqual(page.match(/(?:https?:)?\/\/[\w-]+\.\w[^\s"')]*/g) || [], []);
});

// En eski desteklenen WebView Chrome 88'dir (src/index.html içindeki ön denetim). Aşağıdakiler daha sonra geldi: kullanılırsa oyun Google'sız ya da
// güncellenmeyen telefonlarda açılışta kırılır. Yedeği index.html'e eklenenler (at, hasOwn, roundRect) serbesttir.
const TOO_NEW_JS = [[/\bstructuredClone\(/, 98], [/\.findLast(Index)?\(/, 97], [/\.to(Sorted|Reversed|Spliced)\(/, 110], [/\b(Object|Map)\.groupBy\(/, 117], [/\.withResolvers\(/, 119],
  [/\bArray\.fromAsync\(/, 121], [/\brandomUUID\(/, 92], [/\bAbortSignal\.(timeout|any)\(/, 103], [/\.createConicGradient\(/, 99], [/\bstartViewTransition\(/, 111], [/\.showPopover\(/, 114],
  [/\.(values|keys|entries)\(\)\.(map|filter|find|some|every|reduce|forEach|toArray|take|drop)\(/, 122], [/\.style\.(translate|rotate|scale)\b/, 104]];
const TOO_NEW_CSS = [[/:has\(/, 105], [/@container/, 105], [/@layer/, 99], [/color-mix\(/, 111], [/\bok(lch|lab)\(/, 111], [/light-dark\(/, 123], [/\d(d|s|l)v[hw]\b/, 108], [/\dcq[whib]\b/, 105],
  [/(^|[;{\s])(translate|rotate|scale)\s*:/, 104]];
test('oyun Chrome 88 sonrası bir özelliğe yaslanmaz', () => {
  const js = readdirSync(new URL('../src', import.meta.url), { recursive: true }).map(String).filter(f => f.endsWith('.js')), found = [];
  for (const [files, rules] of [[js, TOO_NEW_JS], [STILLER, TOO_NEW_CSS]]) {
    for (const f of files) read('src/' + f).split('\n').forEach((line, i) => { for (const [re, v] of rules) if (re.test(line)) found.push(`src/${f}:${i + 1} ${re.exec(line)[0]} Chrome ${v} ister`); });
  }
  assert.deepEqual(found, []);
});
