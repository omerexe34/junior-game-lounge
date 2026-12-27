// iPhone kabuğu Mac olmadan denetlenir: proje dosyası, bildirimler, dosya türleri, köprünün iki yakası, sayfadaki yarısının davranışı. Swift'in kendisine tools/ios/denetle.mjs bakar.
import test from 'node:test'; import assert from 'node:assert/strict'; import vm from 'node:vm'; import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { PACKS, ROOMS, STARTER } from '../src/data/market.js';
import { LANGS } from '../src/i18n/index.js';
import { createFiles } from '../src/core/native.js';
import { project } from '../tools/ios/proje.mjs';

const url = f => new URL('../' + f, import.meta.url), read = f => readFileSync(url(f), 'utf8'), DIR = 'ios/JuniorFreeride/', names = readdirSync(url(DIR)), swift = Object.fromEntries(names.filter(n => n.endsWith('.swift')).map(n => [n, read(DIR + n)]));

/** Bildirim dosyası (plist) → nesne. Tanımadığı ya da kapanmayan etikette atar. */
function plist(text) {
  const tags = [...text.replace(/<\?xml[^>]*>|<!DOCTYPE[^>]*>|<!--[\s\S]*?-->/g, '').matchAll(/<(\/?)([\w]+)([^>]*?)(\/?)>([^<]*)/g)]; let i = 0;
  const next = () => tags[i++] || assert.fail('dosya yarım'), end = name => { const t = next(); assert.ok(t[1] && t[2] === name, `</${name}> yok`); };
  const value = t => {
    const [, close, name, , empty, body] = t; assert.ok(!close, 'beklenmeyen </' + name); if (name === 'true' || name === 'false') { assert.ok(empty); return name === 'true'; }
    if (name === 'string' || name === 'integer') { if (empty) return ''; end(name); return name === 'string' ? body : +body; } if (name === 'array') { const l = []; if (empty) return l; while (!tags[i][1]) l.push(value(next())); end('array'); return l; }
    assert.equal(name, 'dict'); const o = {}; if (empty) return o; while (!tags[i][1]) { const k = next(); assert.equal(k[2], 'key'); end('key'); assert.ok(!(k[5] in o), 'iki kez: ' + k[5]); o[k[5]] = value(next()); } end('dict'); return o;
  };
  assert.equal(next()[2], 'plist'); const o = value(next()); end('plist'); assert.equal(i, tags.length); return o;
}
/** .strings dosyası → { ad: söz }; okunamayan satırda atar. */
const strings = text => Object.fromEntries(text.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter(l => l.trim()).map(l => { const m = /^"((?:[^"\\]|\\.)+)" = "((?:[^"\\]|\\.)*)";$/.exec(l.trim()); assert.ok(m, 'okunamayan satır: ' + l); return [m[1], m[2]]; }));
const info = plist(read(DIR + 'Info.plist'));

test('Xcode projesi klasördeki dosyalarla aynıdır (değilse: node tools/ios/proje.mjs)', () => {
  for (const [name, text] of Object.entries(project())) assert.equal(read('ios/Stepdown.xcodeproj/' + name), text, name);
});
test('proje dosyasında boşa giden kimlik, unutulan Swift dosyası yoktur; oyunun klasörü ve kimliği yerindedir', () => {
  const text = read('ios/Stepdown.xcodeproj/project.pbxproj'), ids = [...text.matchAll(/^\t\t([0-9A-F]{24}) = \{ isa = (\w+)/gm)], known = new Set(ids.map(m => m[1])); assert.equal(known.size, ids.length, 'aynı kimlik iki kez');
  for (const m of text.matchAll(/\b[0-9A-F]{24}\b/g)) assert.ok(known.has(m[0]), 'tanımsız kimlik ' + m[0]); let depth = 0; for (const c of text.replace(/"(?:[^"\\]|\\.)*"/g, '')) { if ('{('.includes(c)) depth++; if ('})'.includes(c)) depth--; assert.ok(depth >= 0); } assert.equal(depth, 0);
  const sources = /isa = PBXSourcesBuildPhase;.*?files = \(([^)]*)\)/.exec(text)[1].split(', ').length; assert.equal(sources, Object.keys(swift).length);
  assert.match(text, /lastKnownFileType = folder; name = www; path = \.\.\/www;/); assert.match(text, /PRODUCT_BUNDLE_IDENTIFIER = com\.juniorfreeride\.game;/); assert.match(text, /IPHONEOS_DEPLOYMENT_TARGET = 15\.0;/); assert.doesNotMatch(text, /DEVELOPMENT_TEAM/);
});

test('Info.plist: ad, davet bağlantısı, yatay ekran, izin gerekçeleri; kamera, konum ve izleme istenmez', () => {
  assert.equal(info.CFBundleDisplayName, 'Stepdown'); assert.deepEqual(info.CFBundleURLTypes[0].CFBundleURLSchemes, ['juniorfreeride']); assert.equal(info.CFBundleShortVersionString, '$(MARKETING_VERSION)'); assert.equal(info.CFBundleVersion, '$(CURRENT_PROJECT_VERSION)');
  assert.deepEqual(info.UISupportedInterfaceOrientations, ['UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight']); assert.equal(info.UIRequiresFullScreen, true); assert.equal(info.ITSAppUsesNonExemptEncryption, false);
  assert.deepEqual(Object.keys(info).filter(k => /UsageDescription$/.test(k)).sort(), ['NSMicrophoneUsageDescription', 'NSPhotoLibraryAddUsageDescription']); assert.ok(!('NSAppTransportSecurity' in info), 'şifresiz bağlantı kapalı kalır'); assert.ok(info.UIApplicationSceneManifest, 'yeni iOS sahnesiz uygulamayı açmaz');
  for (const k of [info.UILaunchScreen.UIColorName + '.colorset', info.UILaunchScreen.UIImageName + '.imageset', 'AppIcon.appiconset']) { const at = DIR + 'Assets.xcassets/' + k + '/', c = JSON.parse(read(at + 'Contents.json')); for (const i of c.images || []) if (i.filename) assert.ok(existsSync(url(at + i.filename)), at + i.filename); }
});
test('mağaza simgesi 1024 karedir ve saydam değildir', () => { const b = readFileSync(url(DIR + 'Assets.xcassets/AppIcon.appiconset/icon.png')); assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20), b[25]], [1024, 1024, 2]); });
test('her dilin kabuk sözleri tamdır', () => {
  assert.deepEqual([...info.CFBundleLocalizations].sort(), LANGS.map(l => l.code).sort(), 'Info.plist CFBundleLocalizations'); assert.deepEqual(names.filter(n => n.endsWith('.lproj')).map(n => n.slice(0, -6)).sort(), LANGS.map(l => l.code).sort());
  for (const f of ['Localizable.strings', 'InfoPlist.strings']) { const base = strings(read(`${DIR}en.lproj/${f}`)); for (const { code } of LANGS) { const s = strings(read(`${DIR}${code}.lproj/${f}`)); assert.deepEqual(Object.keys(s), Object.keys(base), `${code} ${f}`); for (const [k, v] of Object.entries(s)) assert.ok(v && !/[;…–—]/.test(v), `${code} ${k}`); } }
  const said = strings(read(DIR + 'en.lproj/InfoPlist.strings')); for (const k in said) assert.equal(info[k], said[k]);
  const used = [...swift['Notice.swift'].matchAll(/"((?:crashed_\w+|retry))"/g)].map(m => m[1]); assert.deepEqual(used.sort(), Object.keys(strings(read(DIR + 'en.lproj/Localizable.strings'))).sort());
});
test('gizlilik bildirimi: izleme yok, toplananların amacı yalnız oyunun çalışması; gerekçe isteyen işlevler kullanılmaz', () => {
  const p = plist(read(DIR + 'PrivacyInfo.xcprivacy')); assert.equal(p.NSPrivacyTracking, false); assert.deepEqual(p.NSPrivacyTrackingDomains, []); assert.deepEqual(p.NSPrivacyAccessedAPITypes, []);
  assert.deepEqual(p.NSPrivacyCollectedDataTypes.map(d => d.NSPrivacyCollectedDataType.replace('NSPrivacyCollectedDataType', '')), ['UserID', 'GameplayContent', 'PurchaseHistory']);
  for (const d of p.NSPrivacyCollectedDataTypes) { assert.equal(d.NSPrivacyCollectedDataTypeTracking, false); assert.deepEqual(d.NSPrivacyCollectedDataTypePurposes, ['NSPrivacyCollectedDataTypePurposeAppFunctionality']); }
  for (const [n, s] of Object.entries(swift)) assert.doesNotMatch(s, /UserDefaults|systemUptime|mach_absolute_time|modificationDate|creationDate|volumeAvailableCapacity|activeInputModes/, n + ': Apple bu işlev için bildirimde gerekçe ister');
});

test('uygulamaya giren her dosyanın türü bellidir ve Android kabuğuyla aynıdır; sayfanın kuralı da', () => {
  const java = read('android/app/src/main/java/com/juniorfreeride/game/GameWeb.java'), of = (s, re) => Object.fromEntries([...s.matchAll(re)].map(m => [m[1], m[2]])), ios = of(swift['GamePack.swift'], /case "(\w+)": return "([^";]+)/g);
  assert.deepEqual(ios, of(java, /case "(\w+)": return "([^"]+)"/g)); assert.equal(/static let policy = "([^"]+)"/.exec(swift['GamePack.swift'])[1], /POLICY = "([^"]+)"/.exec(java)[1]);
  const kinds = new Set(['html', 'js', ...['assets', 'src', 'www'].filter(d => existsSync(url(d))).flatMap(d => readdirSync(url(d), { recursive: true }).map(String)).filter(n => /\.(bin|webp|png|jpg|wasm|svg|json|woff2)$/.test(n)).map(n => n.split('.').pop())]);
  for (const k of kinds) assert.ok(ios[k] || k === 'bin', k + ' türü GamePack.swift içinde yok'); // .bin: octet-stream
});

/** kopru.js'i sahte bir sayfada çalıştırır. asks: prompt'a verilen yanıtlar. */
function page({ state = {}, asks = {}, media = null, active = true } = {}) {
  const sent = [], asked = [], types = [], session = { set type(v) { types.push(v); } }, timers = [];
  const ctx = { webkit: { messageHandlers: { jf: { postMessage: m => sent.push([...m]) } } }, prompt: (n, v) => { asked.push([n, v]); return asks[n] ?? ''; }, requestAnimationFrame: f => f(), document: { getElementById: () => ({}) }, addEventListener() {}, setTimeout: f => timers.push(f), navigator: { audioSession: session, mediaDevices: media, userActivation: { isActive: active } }, JSON, String, Array };
  ctx.window = ctx; vm.runInNewContext(read(DIR + 'kopru.js') + `(${JSON.stringify({ version: '1.2.3', insets: '0.0,59.0,21.0,59.0', music: false, json: '', stamp: '0', shop: { prices: {}, owned: [] }, ...state })});`, ctx);
  return { N: ctx.JFNative, sent, asked, types, media, tick: () => { for (const f of timers.splice(0)) f(); } };
}
const MISSING = ['exit', 'fps', 'updateWebView', 'update', 'aacOpen', 'aacPart', 'aacEnd', 'fileRoom', 'fileKeepAt', 'fileKeepAs']; // iOS'ta bilerek yok (kopru.js başı); update: uzaktan güncelleme, iPhone'da uygulama App Store'dan güncellenir; aac: Safari sesi kendisi AAC yazar; file: Fotoğraflar her sürümde vardır, yer bitince parça sayısı tutmaz
test('köprünün iki yakası: oyunun her çağrısı sayfadaki yarıda vardır, sayfadaki yarının her iletisini Swift tanır, Swift yalnız oyunun bildiği adlara seslenir', () => {
  const js = read('src/core/native.js') + read('src/index.html'), { N } = page(), used = [...new Set([...js.matchAll(/\bcall\('(\w+)'/g), ...js.matchAll(/\bnative\.(load|saved|save|file\w+|canKeep)\(/g), ...js.matchAll(/\bN\.(\w+)\(/g)].map(m => m[1]))];
  assert.deepEqual(used.filter(k => !(k in N) && !MISSING.includes(k)), []); assert.deepEqual(MISSING.filter(k => k in N), []); assert.deepEqual(Object.keys(N).filter(k => k !== 'set' && !used.includes(k) && !k.startsWith('shop')), []);
  const kopru = read(DIR + 'kopru.js'), calls = Object.fromEntries([...swift['PageCall.swift'].matchAll(/case \("(\w+)", (\d)\)/g)].map(m => [m[1], +m[2]])), sends = [...kopru.matchAll(/\bsend\('(\w+)'((?:[^()]|\([^()]*\))*)\)/g)].map(m => [m[1], 1 + (m[2].match(/,/g) || []).length]);
  for (const [name, count] of sends) if (name !== 'log') assert.equal(calls[name], count, `send('${name}') ve PageCall.swift`); assert.deepEqual(Object.keys(calls).filter(k => !sends.some(s => s[0] === k) && !['fileShare', 'fileKeep'].includes(k)), []);
  for (const m of kopru.matchAll(/\bask\('(\w+)'/g)) assert.match(swift['PageCall.swift'], new RegExp(`case \\("${m[1]}"`), m[1]);
  const told = new Set(Object.values(swift).flatMap(s => [...s.matchAll(/\.tell\("(\w+)"/g)].map(m => m[1]))); assert.ok(told.size > 6); for (const k of told) if (k !== 'shop') assert.match(js, new RegExp(`\\n  ${k}(\\(|:)|, ${k}\\(`), 'JFHost.' + k);
});
test('sayfadaki yarı: durum önceden bilinir, kayıt hemen okunur, çağrılar yazı olarak gider', () => {
  const { N, sent } = page({ state: { json: '{"v":1}', stamp: '5' } }); assert.equal(N.version(), '1.2.3'); assert.equal(N.insets(), '0.0,59.0,21.0,59.0'); assert.equal(N.load(), '{"v":1}'); N.save('{"v":2}', '9'); assert.equal(N.load(), '{"v":2}'); assert.equal(N.saved(), '9');
  N.pattern('14,45', 255); N.playing(true); N.set({ music: true }); assert.equal(N.otherMusic(), true); assert.equal(N.share(''), false); assert.equal(N.share('gel'), true); assert.deepEqual(sent, [['painted'], ['save', '{"v":2}', '9'], ['pattern', '14,45', '255'], ['playing', 'true'], ['share', 'gel']]);
});
test('çekilen dosya parça parça gider, sonunda parça sayısı sorulur', async () => {
  const { N, sent, asked } = page({ asks: { fileShare: 'true', fileKeep: 'false' } }), files = createFiles(N, null), blob = new Blob([new Uint8Array(900000)], { type: 'video/mp4' }); assert.equal(files.canKeep, true);
  assert.equal(await files.share(blob, 'a.mp4'), true); const parts = sent.filter(s => s[0] === 'filePart'); assert.deepEqual(sent.find(s => s[0] === 'fileOpen'), ['fileOpen', '1', 'a.mp4', 'video/mp4']); assert.equal(parts.length, 3); assert.equal(Buffer.from(parts.map(p => p[2]).join(''), 'base64').length, 900000);
  assert.equal(await files.keep(blob, 'b.mp4'), false); assert.deepEqual(asked, [['fileShare', '1,3'], ['fileKeep', '2,3']]); assert.equal(N.filePart(1, 'QUJD'), false, 'eski dosyaya yazılmaz');
});
test('mikrofon: istenirken ses türü değişir, bırakılınca ve izin alınmayınca geri döner', async () => {
  const ok = page({ media: { getUserMedia: async () => 'akış' } }); assert.equal(await ok.media.getUserMedia({ audio: true }), 'akış'); ok.N.mic(true); ok.tick(); assert.deepEqual(ok.types, ['ambient', 'play-and-record']); ok.N.mic(false); assert.equal(ok.types.at(-1), 'ambient');
  const only = page({ media: { getUserMedia: async () => 'akış' } }); await only.media.getUserMedia({ audio: true }); only.tick(); assert.equal(only.types.at(-1), 'ambient', 'yalnız izin sorulduysa');
  const deny = () => { throw Object.assign(new Error('hayır'), { name: 'NotAllowedError' }); }, no = page({ media: { getUserMedia: async () => deny() } }); await assert.rejects(no.media.getUserMedia({ audio: true })); assert.equal(no.types.at(-1), 'ambient'); assert.deepEqual(no.sent.slice(-2), [['micAsk'], ['micDenied']]);
  const quiet = page({ active: false, media: { getUserMedia: async () => deny() } }); await assert.rejects(quiet.media.getUserMedia({ audio: true })); assert.deepEqual(quiet.sent.at(-1), ['micAsk'], 'dokunmadan istenince oyuncu ayarlara götürülmez');
});
test('satış: durum yazı olarak okunur, biten pencere bir kez; ürün adları oyununkidir', () => {
  const { N, sent } = page(); N.set({ shop: { prices: { coins_s: '₺29,99' }, owned: [{ id: 'coins_s', token: 'a.b.c', paid: true, done: false }], ended: { id: 'coins_s', how: 'ok', token: 'a.b.c' } } }); assert.equal(JSON.parse(N.shopRead()).ended.how, 'ok'); assert.equal(JSON.parse(N.shopRead()).ended, undefined);
  assert.equal(N.shop(), true); N.shopOpen('coins_s,starter'); N.shopBuy('coins_s', '12'); N.shopDone('a.b.c', false); assert.deepEqual(sent.slice(1), [['shopOpen', 'coins_s,starter'], ['shopBuy', 'coins_s'], ['shopDone', 'a.b.c']]);
  assert.match(swift['Shop.swift'], new RegExp(`once = "${STARTER.id}"`)); const guide = read('docs/IOS.md'); for (const p of [...PACKS, STARTER, ...ROOMS]) assert.ok(guide.includes('`' + p.id + '`'), p.id + ' docs/IOS.md içinde yok');
});
test('GitHub işi yalnız elle başlar, sırlar dosyada durmaz', () => {
  const w = read('.github/workflows/ios.yml'), on = /^on:\n((?: .*\n|\n)+)/m.exec(w)[1]; assert.match(on, /workflow_dispatch/); assert.doesNotMatch(on, /pull_request|branches|schedule/); assert.match(on, /tags: \['ios-\*'\]/); assert.doesNotMatch(w, /BEGIN (EC )?PRIVATE KEY|wss?:\/\/\w/); assert.match(w, /permissions:\n  contents: read/);
});
