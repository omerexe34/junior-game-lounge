// Dil: her söz her dilde var mı, kaynakta başka dilden ya da t() dışında kalmış söz var mı, sayılar ve çoğullar doğru mu. Eksikleri yazdıran: node tools/dil.mjs tr
import test from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, readFileSync, readdirSync } from 'node:fs'; import { join } from 'node:path';
import { BRAND, NAMES, ROOT, WAIT, WAIT_SLOTS, collect, compare, literals, waiting } from '../tools/dil.mjs'; import { COIN, LANGS, coins, dist, guess, lang, num, pct, setLang, t, time, tn, upper } from '../src/i18n/index.js'; import { ITEMS } from '../src/data/catalog.js';

const read = f => readFileSync(join(ROOT, f), 'utf8'), { keys, files } = collect(), others = LANGS.slice(1), holes = s => [...new Set(s.match(/\{\w+\}/g) || [])].sort().join(' '), at = k => `${JSON.stringify(k)} (${keys.get(k)?.at})`;
const TURKISH = /[çğıİöşüÇĞÖŞÜ₺]/, WORDS = /\b(ve|bir|icin|cok|yok|merdiven|basamak|bisiklet|surucu|zirve|liman|carsi|kasaba|mahalle|cay|simit|ayran|dolmus|lira|cami|yaris|teslimat|gorev|hedef|basla|bitir|devam|geri|yukari|asagi|hiz|puan|garaj|dukkan|ayar|muzik|tamam|iptal|evet|hayir|sokak|deniz|tepe|orman|bahce|ekmek|firin|siyah|beyaz|mavi|eldiven|jant|lastik)\b/i;
/** Geliştirici raporu ve hata kaydı: oyuncu görmez, Türkçe kalır. */
const INTERNAL = /^src\/(core\/(tempo|worker|karakutu)|world\/mountain-trail)\.js$/;
const code = l => l.text.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, ''); // gölgelendirici metnindeki yorumlar sayılmaz

test('sözler toplanıyor: çağrı, koşullu söz, veri, tabela, sayfanın kendi sözleri', () => {
  const l = literals("t('A b'); t(x === 'no' ? 'Yes it is' : \"Not yet\"); h('i', t('In {n}', { n: `q${tn('{n} step|{n} steps', 3)}` })); console.warn('kayıt'); const o = { text: on ? 'Sign' : '', id: 'k' }; /'re/.test(a) /* t('yorum') */; t(`bad ${x}`); t('jo' + y)");
  assert.deepEqual(l.filter(x => x.call === 't').map(x => x.text), ['A b', 'Yes it is', 'Not yet', 'In {n}', 'bad \u0001', 'jo']); assert.deepEqual(l.filter(x => x.call === 'tn').map(x => x.text), ['{n} step|{n} steps']); assert.equal(l.find(x => x.text === 'kayıt').quiet, true);
  assert.equal(l.find(x => x.text === 'Sign').prop, 'text'); assert.equal(l.find(x => x.text === 'jo').joined, true); assert.equal(l.find(x => x.text.startsWith('bad')).tpl, true); assert.ok(!l.some(x => x.text === 'yorum'));
  assert.ok(keys.size > 600, keys.size + ' söz'); for (const k of ['Settings', 'Building the city', 'Short stairs and kerbs', 'Log Pier', 'Terrace Trail', 'Are you all right?', '{n} step|{n} steps']) assert.ok(keys.has(k), k);
});
for (const { code: c, table } of others) test(`${c}: her sözün karşılığı var, fazlası yok, ayraçlar ve çoğullar tam`, () => {
  const { missing, extra } = compare(table, keys), bad = []; assert.deepEqual(missing.map(at), [], `eksik: node tools/dil.mjs ${c}`); assert.deepEqual(extra, [], 'bu karşılıkları artık kimse kullanmıyor');
  const rule = new Intl.PluralRules(c), forms = [...new Set(Array.from({ length: 200 }, (_, n) => rule.select(n)))], flat = /^(tr|id|ja|ko|zh)/.test(c); // bu dillerde sayının yanındaki ad değişmez: tek söz yeter
  for (const [k, v] of Object.entries(table)) {
    const many = keys.get(k)?.many, all = typeof v === 'string' ? [v] : Object.values(v); if (all.some(s => typeof s !== 'string' || !s.trim())) bad.push('boş: ' + k); if (typeof v !== 'string' && !many) bad.push('tn() değil, tek söz ister: ' + k);
    if (many && forms.length > 1 && (typeof v === 'string' ? !flat && /\{n\}/.test(k) : forms.some(f => v[f] == null))) bad.push(`çoğul biçimleri eksik (${forms.join(', ')}): ${k}`);
    const want = holes(many ? k.split('|').at(-1) : k.split('|')[0]); for (const s of all) if (holes(s) !== want && !(many && holes(s + '{n}') === holes(want + '{n}'))) bad.push(`ayraçlar farklı: ${k} -> ${s}`);
    for (const s of all) { if (/^\s|\s$|  /.test(s)) bad.push('boşluk: ' + k); if (/[;–—…]|\.\.\./.test(s)) bad.push('sade değil: ' + s); if (/[.!?]$/.test(s) !== /[.!?。！？]$/.test(k.split('|')[0])) bad.push(`sondaki nokta farklı: ${k} -> ${s}`); }
  }
  assert.deepEqual(bad, []);
});
test('kaynak dil İngilizce: kodda ve veride Türkçe söz kalmadı', () => {
  const bad = []; for (const [k, { at: p }] of keys) if (TURKISH.test(k) || WORDS.test(k)) bad.push(`${p} ${k}`);
  for (const [f, list] of files) if (!waiting(f) && !INTERNAL.test(f)) for (const l of list) if (!l.quiet && TURKISH.test(code(l)) && !(f === 'src/data/catalog.js' && ITEMS.some(i => WAIT_SLOTS.includes(i.slot) && (i.name === l.text || i.desc === l.text)))) bad.push(`${f}:${l.line} ${code(l).slice(0, 60)}`);
  assert.deepEqual(bad.filter(b => !b.includes('Maçka')), []); // oyuncunun kendi merdiveni: adı her dilde Maçka
});
test('ekrana çıkan söz t() içinde durur, parçalardan kurulmaz', () => {
  const bad = [], KEY = /^(Maçka|Shift|Tab|Esc|Escape|Enter|Space|Junior|Freeride|Stepdown Freeride|Rowdies, sans-serif)$/, SENTENCE = /^\p{Lu}[\p{L}’']*([ ,.!?:·-]+[\p{L}\d’'{}\u0001]+)*[.!?]?$/u;
  for (const [f, list] of files) for (const l of list) {
    if (/^(t|tn|mark)$/.test(l.call)) { if (l.tpl || l.joined) bad.push(`${f}:${l.line} t() içinde kalıp ya da ekleme: ${l.text}`); continue; }
    if (/^src\/(ui|game|core|main)/.test(f) && !INTERNAL.test(f) && !l.quiet && !KEY.test(l.text) && !NAMES.has(l.text) && SENTENCE.test(l.text) && /\p{Ll}/u.test(l.text) && !/[A-Za-z]\d|\d[a-z]|[a-z][A-Z]/.test(l.text)) bad.push(`${f}:${l.line} ${l.text}`);
  }
  assert.deepEqual(bad, []);
});
test('bekleyen işler listesi eskimedi', () => {
  for (const w of WAIT) assert.ok([...files].some(([f, l]) => w.test(f) && l.some(x => !x.quiet && TURKISH.test(code(x)))), `${w} artık Türkçe değil: tools/dil.mjs WAIT listesinden çıkar, "node tools/dil.mjs tr" ile eksikleri doldur`);
  for (const s of WAIT_SLOTS) assert.ok(ITEMS.some(i => i.slot === s && [TURKISH, WORDS].some(r => r.test(`${i.name} ${i.desc}`))), `${s} bölümü artık Türkçe değil: tools/dil.mjs WAIT_SLOTS listesinden çıkar, eksikleri doldur`);
  for (const i of ITEMS) if (i.slot === 'bike') assert.match(i.name, BRAND, i.id + ' marka adıyla başlamıyor'); for (const n of NAMES) assert.doesNotMatch(n, TURKISH);
});
test('sayı, para, süre, uzaklık, çoğul ve büyük harf dile göre yazılır', () => {
  try {
    assert.equal(lang(), 'en'); assert.deepEqual([num(12480), num(1234), num(-7), num(2.5, 1), num(0.25), time(42.31), time(59.97), time(null), dist(840), dist(1240), pct(0.6), coins(1500), upper('Finish')], ['12,480', '1,234', '-7', '2.5', '0.25', '0:42.3', '1:00.0', '--', '840 m', '1.2 km', '60%', '1,500' + COIN, 'FINISH']);
    assert.deepEqual([tn('{n} step|{n} steps', 1), tn('{n} step|{n} steps', 2), tn('{n} step|{n} steps', 1200), t('Back|direction'), t('{a} and {b}', { a: 1 })], ['1 step', '2 steps', '1,200 steps', 'Back', '1 and {b}']);
    setLang('tr'); assert.deepEqual([num(12480), num(2.5, 1), time(67), dist(1240), pct(0.6), coins(1500), upper('liman içi')], ['12.480', '2,5', '1:07,0', '1,2 km', '%60', '1.500' + COIN, 'LİMAN İÇİ']); assert.equal(tn('{n} step|{n} steps', 3), '3 basamak'); assert.equal(t('No such words here'), 'No such words here');
  } finally { setLang('en'); }
});
test('açılış dili: sayfanın ön denetimi ile oyun aynı dili seçer', () => {
  const src = read('src/index.html'), from = src.indexOf('var DIL ='), to = src.indexOf("L = L || 'en'"); assert.ok(from > 0 && to > from); const table = JSON.stringify(Object.fromEntries(LANGS.map(l => [l.code, {}])));
  const pick = (languages, saved, name) => new Function('W', 'D', 'navigator', src.slice(from, to).replace('/*DIL*/{}', table).replace(/D\.documentElement\.lang = *$/, '') + "return L || 'en';")({ localStorage: { getItem: () => saved ?? null }, name: name || '' }, {}, { languages, language: languages?.[0] });
  for (const l of [['tr-TR', 'en-US'], ['en-GB'], ['xx', 'tr'], ['de-CH', 'fr'], ['TR'], ['pt-BR', 'pt'], ['zh-Hans-CN'], ['id-ID'], [], ['']]) assert.equal(pick(l), guess(l), l.join());
  assert.equal(pick(['en'], '{"settings":{"lang":"tr"}}'), 'tr', 'kayıttaki seçim telefonun dilinden önce gelir'); assert.equal(pick(['tr'], '{"settings":{}}'), 'tr'); assert.equal(pick(['tr'], 'bozuk'), 'tr'); assert.equal(pick(['en'], null, 'junior-freeride.don{"lang":"tr"}'), 'tr', 'depo kapalıyken seçim window.name ile taşınır');
});
test('yazı tiplerimizde her dilin bütün harfleri var', () => {
  const known = new Set(read('src/fonts/harfler.txt')), lost = new Set(), see = s => { for (const c of s) if (c > '~' && /[\p{L}\p{N}\p{P}\p{S}]/u.test(c) && !known.has(c)) lost.add(c); };
  for (const k of keys.keys()) see(k); for (const l of LANGS) { see(l.name); for (const v of Object.values(l.table)) see(typeof v === 'string' ? v : Object.values(v).join('')); setLang(l.code); see(num(1234567.8) + pct(0.5) + time(61) + coins(1)); } setLang('en'); assert.deepEqual([...lost], [], 'harfler.txt ve tools/fonts.py');
});
test('Android kabuğu ve mağaza metinleri aynı dilleri konuşur', () => {
  const res = 'android/app/src/main/res/', folder = c => 'values' + (c === 'en' ? '' : c === 'id' ? '-in' : /^\w+-[A-Z]{2}$/.test(c) ? '-' + c.replace('-', '-r') : /-/.test(c) ? '-b+' + c.replaceAll('-', '+') : '-' + c), names = s => [...s.matchAll(/<string name="(\w+)"(?! translatable="false")/g)].map(m => m[1]).sort(), base = names(read(res + 'values/strings.xml'));
  for (const { code: c } of LANGS) { const f = res + folder(c) + '/strings.xml'; assert.ok(existsSync(join(ROOT, f)), f + ' yok'); assert.deepEqual(names(read(f)), base, f); }
  assert.deepEqual([...read(res + 'xml/locales_config.xml').matchAll(/<locale android:name="([\w-]+)"/g)].map(m => m[1]).sort(), LANGS.map(l => l.code).sort(), 'locales_config.xml'); assert.match(read('android/app/src/main/AndroidManifest.xml'), /android:localeConfig="@xml\/locales_config"/); assert.doesNotMatch(read(res + 'values/strings.xml').replace(/<!--[\s\S]*?-->/g, ''), TURKISH);
  const store = readdirSync(join(ROOT, 'android/store')).filter(f => f.endsWith('.txt')); for (const { code: c } of LANGS) assert.ok(store.some(f => f.replace('.txt', '').split('-')[0] === c.split('-')[0]), c + ': android/store içinde mağaza metni yok');
  for (const f of store) {
    const boxes = read('android/store/' + f).replaceAll('\r', '').split(/^(?=(?:UYGULAMA ADI|KISA AÇIKLAMA|TAM AÇIKLAMA|YENİLİKLER|KATEGORİ|ETİKETLER) ?[(\n])/m).filter(b => /^.*en çok \d+ karakter/.test(b)); assert.equal(boxes.length, 4, f + ': dört kutu (ad, kısa, tam, yenilikler)');
    for (const b of boxes) { const max = +/en çok (\d+)/.exec(b)[1], text = b.slice(b.indexOf('\n')).trim(); assert.ok(text.length > 10 && text.length <= max, `${f}: ${text.length} / ${max} harf: ${text.slice(0, 40)}`); }
  }
});
