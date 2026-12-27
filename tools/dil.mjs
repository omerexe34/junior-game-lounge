// Oyunun sözlerini toplar: dil sınaması (tests/dil.test.mjs) ve çevirmen bunu kullanır.
//   node tools/dil.mjs              her dilde eksik ve artık sözlerin sayısı
//   node tools/dil.mjs de           Almancada eksik olanlar, dosyaya yapıştırılacak biçimde (anahtarın yanında geçtiği yer yazar)
//   node tools/dil.mjs --hepsi      bütün sözler, geçtikleri yerle
// Söz nereden gelir: t('…'), tn('…'), mark('…') ve sayfanın T('…') çağrıları; dünya verisindeki adlar ve açıklamalar (*-data.js), dünyaya konan
// tabelalar (PROP); kataloğun ve konuşma balonlarının listeleri. Dünya dosyalarında ekrana çıkan yazı büyük harfle ya da rakamla başlar, kimlik ve ağ adı küçük harfle. Kod çalıştırılmadan okunur, bu yüzden t() içine yalnız düz yazı konur, kalıp (`…`) konmaz.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ITEMS, SLOTS } from '../src/data/catalog.js';
import { LANGS } from '../src/i18n/index.js';
import { LINES } from '../src/world/life-talk.js';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = f => readFileSync(join(ROOT, f), 'utf8');

/**
 * JS kaynağındaki yazılar -> [{ text, line, call, prop, quiet, tpl, joined }]. Yorumlar ve düzenli ifadeler atlanır.
 * call: yazıyı ilk değerinde taşıyan çağrının adı; prop: değeri olduğu alanın adı; quiet: konsola, hata iletisine ya da süre ölçümüne gider;
 * tpl: `kalıp` (değişkenlerin yeri \u0001); joined: '+' ile bir şeye ekleniyor. Karşılaştırmada duran yazı (tür === 'hat') söz sayılmaz: call ve prop boş kalır.
 */
export function literals(src) {
  const out = [], n = src.length, frames = []; let i = 0, last = '', word = ''; // last: son belirteç, word: ondan önce gelen ad ('.' ile biten nesneleriyle: 'console.warn')
  const top = () => frames[frames.length - 1], lines = []; for (let k = -1; (k = src.indexOf('\n', k + 1)) >= 0;) lines.push(k);
  const lineOf = p => { let a = 0, b = lines.length; while (a < b) { const m = (a + b) >> 1; if (lines[m] < p) a = m + 1; else b = m; } return a + 1; };
  const REGEX = /^(?:[({[,;:=!&|?+\-*%~^<>}]|=>|return|typeof|case|in|of|delete|void|throw|new|else|do|await|yield)?$/, EQUAL = /^[!=]==?$/;
  const escape = () => { const c = src[i + 1]; i += 2; if (c === 'u' && src[i] === '{') { const e = src.indexOf('}', i), s = String.fromCodePoint(parseInt(src.slice(i + 1, e), 16)); i = e + 1; return s; } if (c === 'u' || c === 'x') { const l = c === 'u' ? 4 : 2, s = String.fromCharCode(parseInt(src.slice(i, i + l), 16)); i += l; return s; } return c === 'n' ? '\n' : c === '\n' ? '' : c; };
  const push = (at, text, tpl) => {
    let after = i; while (/\s/.test(src[after] || '')) after++; const compared = EQUAL.test(last) || /^[!=]=/.test(src.slice(after, after + 2)); let k = frames.length - 1; while (k >= 0 && frames[k].open === '(' && !frames[k].name) k--; const f = frames[k];
    out.push({ text, line: lineOf(at), tpl, joined: last === '+' || src[after] === '+', call: !compared && f?.open === '(' && !f.arg ? f.name : '', prop: !compared && f?.open === '{' ? f.prop : '', quiet: frames.some(q => q.open === '(' && /^(console\.\w+|performance\.mark|\w*Error)$/.test(q.name)) }); last = 'x'; word = '';
  };
  function code(stop) {
    last = ''; word = '';
    while (i < n) {
      const c = src[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); if (i < 0) i = n; continue; }
      if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2) + 2; continue; }
      if (c === "'" || c === '"') { const p = i++; let s = ''; while (src[i] !== c) { if (i >= n) throw new Error('yazı bitmedi: satır ' + lineOf(p)); s += src[i] === '\\' ? escape() : src[i++]; } i++; push(p, s, false); continue; }
      if (c === '`') { const p = i++; let s = ''; while (src[i] !== '`') { if (i >= n) throw new Error('kalıp bitmedi: satır ' + lineOf(p)); if (src[i] === '\\') s += escape(); else if (src[i] === '$' && src[i + 1] === '{') { i += 2; const l = last, w = word; frames.push({ open: '$' }); code(true); frames.pop(); i++; last = l; word = w; s += '\u0001'; } else s += src[i++]; } i++; push(p, s, true); continue; }
      if (c === '/' && REGEX.test(last)) { i++; for (let set = false; src[i] !== '/' || set; i++) { if (src[i] === '\\') i++; else if (src[i] === '[') set = true; else if (src[i] === ']') set = false; } i++; while (/[a-z]/.test(src[i] || '')) i++; last = 'x'; word = ''; continue; }
      if (/[\w$]/.test(c)) { const p = i; while (/[\w$]/.test(src[i] || '')) i++; const w = src.slice(p, i), f = top(); if (f?.open === '{' && f.key) { let k = i; while (/\s/.test(src[k] || '')) k++; if (src[k] === ':') f.prop = w; f.key = false; } word = last === '.' ? word + '.' + w : w; last = REGEX.test(w) ? w : 'x'; continue; }
      if (c === '(' || c === '[' || c === '{') { frames.push({ open: c, name: c === '(' ? word : '', arg: 0, key: c === '{', prop: '' }); last = c; word = ''; i++; continue; }
      if (c === ')' || c === ']' || c === '}') { if (c === '}' && stop && top().open === '$') return; frames.pop(); last = c === '}' ? '}' : 'x'; word = ''; i++; continue; }
      if (c === ',' && top()) { const f = top(); f.arg++; f.key = f.open === '{'; f.prop = ''; }
      if (c === '=' || c === '!') { const m = /^[!=]==?|^=>|^[!=]/.exec(src.slice(i, i + 3))[0]; last = m; word = ''; i += m.length; continue; }
      last = c; if (c !== '.' && c !== '?') word = ''; i++;
    }
  }
  code(false); return out;
}

/** Çevrilmeden kalan adlar: yerler, parkurlar, oyunun adı. İsteyen dil yine de karşılık yazabilir. */
export const NAMES = new Set(['Scalara', 'Mount Cresta', 'Cresta', 'Cresta Peak', 'Pine Flow', 'Blackroot DH', 'Wild Goose', 'Pine Flow · Blackroot DH · Wild Goose', 'Garage 48', 'The Bike Shop', 'Stepdown', 'Kai']);
/** Uydurma markalar: bu sözle başlayan ürün adı her dilde aynıdır. */
export const BRAND = /^(99%|Aspire|Bambole|Bergtek|BT|Chime|Chroma|Cinder Creek|Commensal|COP|Crank Cousins|CTS|Dartmoon|Dayton|DGI|Dingo|DMX|DR|Dromedary|DT Suisse|DVX|Ergan|Faith|Ferrum|Formela|Galfor|Gigant|Goride|Hadlow|Haylo|Haze|Industry 10|Instant 360|Intercont|Kendo|Knott|Kris Kong|Kubik|Lett|LT Design|Lumeno|Magma|Manitoba|Marzano|Maxima|Michelon|Mudhog|Nine Ten|Nordin|ODE|Oniks|Profila|Race Phase|Radion|Ravine|Rendal|Ride Theory|Rockraider|Rokko|Rostrum|Rox|Santa Luz|SGD|Shimada|Skott|Slaptag|Smythe|Stram|Sunrise|Swift|Trax|TRQ|Truvatix|TwoUp|Vulpa|XTE|Zerone)(?= |$)/;
/** Karşılığı olmasa da olur: özel ad, marka, büyük harfle yazılmış tabela (SCALARA FREIGHT: firma yazısı gibi durur), harfsiz söz. */
export const free = k => NAMES.has(k) || BRAND.test(k) || !/\p{Ll}/u.test(k.replace(/\{\w+\}/g, ''));

/**
 * Sırasını bekleyen yerler: başka kolda yeniden yazılıyor, burada hâlâ Türkçedir. O iş birleşince satırı sil, `node tools/dil.mjs tr` ile eksikleri doldur;
 * silinmezse sınama uyarır.
 */
export const WAIT = [];
/** Kataloğun başka kollarda yeniden adlandırılan bölümleri (yap/kask, yap/parca). */
export const WAIT_SLOTS = ['armor', 'pads', 'shoes'];
export const waiting = file => WAIT.some(w => w.test(file));

/** Oyunun kaynak dosyaları (dil tabloları dışında), depo köküne göre. */
export const sources = () => readdirSync(join(ROOT, 'src'), { recursive: true }).map(f => 'src/' + String(f).replaceAll('\\', '/')).filter(f => f.endsWith('.js') && !f.startsWith('src/i18n/')).sort();
const PROP = /^(name|desc|text|sub|sign|title|label)$/, WORLD = /^src\/world\//, DATA = /^src\/world\/[\w-]*data\.js$/, SHOWN = /^[\p{Lu}\d“]/u;

/** -> { keys: Map(söz -> { at: 'dosya:satır', many }), items: her dosyanın yazıları } */
export function collect() {
  const keys = new Map(), files = new Map(), add = (k, at, many = false) => { if (!k) return; const e = keys.get(k); if (e) e.many ||= many; else keys.set(k, { at, many }); };
  const page = read('src/index.html'); for (const m of page.matchAll(/\bT\('((?:[^'\\]|\\.)*)'\)/g)) add(m[1].replace(/\\(.)/g, '$1'), 'src/index.html');
  for (const f of sources()) {
    const list = literals(read(f)); files.set(f, list); if (waiting(f)) continue;
    for (const l of list) if (!l.tpl && (/^(t|tn|mark)$/.test(l.call) || (SHOWN.test(l.text) && !l.quiet && (DATA.test(f) || (WORLD.test(f) && PROP.test(l.prop)))))) add(l.text, `${f}:${l.line}`, l.call === 'tn');
  }
  for (const s of SLOTS) add(s.name, 'src/data/catalog.js'); for (const i of ITEMS) if (!WAIT_SLOTS.includes(i.slot) || BRAND.test(i.name)) { add(i.name, 'src/data/catalog.js'); add(i.desc, 'src/data/catalog.js'); if (i.tone) add(i.tone, 'src/data/catalog.js'); }
  for (const g of Object.values(LINES)) for (const l of Object.values(g)) for (const s of l) add(s, 'src/world/life-talk.js');
  return { keys, files };
}
/** Dilin tablosu: { missing: eksik sözler, extra: kimsenin kullanmadığı karşılıklar } */
export function compare(table, keys) { return { missing: [...keys.keys()].filter(k => table[k] == null && !free(k)), extra: Object.keys(table).filter(k => !keys.has(k) && !NAMES.has(k)) }; }

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { keys } = collect(), want = process.argv[2], show = l => { for (const k of l) console.log(`  ${JSON.stringify(k).replace(/^"|"$/g, "'").replace(/\\"/g, '"')}: '', // ${keys.get(k)?.at || 'artık'}`); };
  if (want === '--hepsi') show(keys.keys());
  else if (want) { const l = LANGS.find(q => q.code === want); if (!l) throw new Error('Dil yok: ' + want); const { missing, extra } = compare(l.table, keys); show(missing); for (const k of extra) console.log('ARTIK', JSON.stringify(k)); }
  else for (const l of LANGS.slice(1)) { const { missing, extra } = compare(l.table, keys); console.log(l.code, `${keys.size} söz, ${missing.length} eksik, ${extra.length} artık`); }
}
