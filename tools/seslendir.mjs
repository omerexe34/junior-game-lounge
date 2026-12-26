// Arkadaşın sözlerini seslendirir ve paketler: src/data/sozler.js -> assets/anlatici/<dil>.ses (oyun okur: src/audio/konus.js)
//   node tools/seslendir.mjs --deneme            yalnız sayar: eksik ya da değişen kaç söz, kaç harf
//   node tools/seslendir.mjs tr en soluk         eksik olanı yapar (aynı anda en çok 3 istek), paketi yazar
//   node tools/seslendir.mjs tr --yeniden buyuk1,basla0    beğenilmeyeni baştan alır
//   node tools/seslendir.mjs tr --liste          paketteki sözlerin boyu, gürlüğü
// Yapılmış söz paketin kendisinde durur, bir daha istenmez: başlıkta metnin ve sesin özeti yazılıdır. HAM=klasör verilirse gelen ham kayıtlar da orada kalır, seslendirme ayarı değişince (--ham) oradan yeniden işlenir.
// Ağ geçidi olan yerde NODE_USE_ENV_PROXY=1 ile koş. Anahtar yazılmaz: çalışılan ortamın ağ geçidi ekler. Üretim bitmiştir, oyun hiçbir zaman dışarı bağlanmaz.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SESLER, SOLUK, SOZLER } from '../src/data/sozler.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), args = process.argv.slice(2), flag = n => args.includes(n), after = n => (flag(n) ? args[args.indexOf(n) + 1] : '');
const again = new Set(after('--yeniden').split(',').filter(Boolean)), langs = args.filter(a => a in SESLER), HAM = process.env.HAM || '', MODEL = 'eleven_v4', VOICE = { stability: 0.25, similarity_boost: 0.75, style: 0.6 };
const SR = 22050, LUFS = -16, SOFT = -19, MOST = 400 * 1024; // fısıltı fısıltı kalır: biraz geride

/** Bir dilin bütün sözleri: [anahtar + sıra, metin]. */
const lines = lang => Object.entries(lang === 'soluk' ? SOLUK : SOZLER).flatMap(([k, v]) => (lang === 'soluk' ? v : v[lang] || []).map((text, i) => [k + i, text]));
const path = lang => join(ROOT, 'assets/anlatici', lang + '.ses');
const hash = (lang, text) => createHash('sha1').update(SESLER[lang].id + '|' + text).digest('hex').slice(0, 10);

/** Paket: 4 bayt başlık boyu, JSON { ad: { at, len, ms, lufs, h } }, mp3'ler art arda. */
function read(lang) { if (!existsSync(path(lang))) return {}; const b = readFileSync(path(lang)), n = b.readUInt32BE(0), H = JSON.parse(b.subarray(4, 4 + n)); for (const q of Object.values(H)) q.mp3 = b.subarray(4 + n + q.at, 4 + n + q.at + q.len); return H; }
function write(lang, clips) {
  let at = 0; const H = {}, body = []; for (const [key] of lines(lang)) { const q = clips[key]; if (!q) continue; H[key] = { at, len: q.mp3.length, ms: q.ms, lufs: q.lufs, h: q.h }; at += q.mp3.length; body.push(q.mp3); }
  const s = Buffer.from(JSON.stringify(H)), n = Buffer.alloc(4); n.writeUInt32BE(s.length); mkdirSync(dirname(path(lang)), { recursive: true }); const b = Buffer.concat([n, s, ...body]); writeFileSync(path(lang), b); return b.length;
}

const ff = (a, input) => { const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...a], { input, maxBuffer: 1 << 28 }); if (r.status) throw new Error(String(r.stderr).slice(-300)); return r; };
const pcm = b => { const o = ff(['-v', 'error', '-i', 'pipe:0', '-ac', '1', '-ar', String(SR), '-af', 'highpass=f=80', '-f', 'f32le', 'pipe:1'], b).stdout; return new Float32Array(o.buffer.slice(o.byteOffset, o.byteOffset + o.length)); };
/** Gürlük (LUFS): kısa söz üç saniyeyi doldurana dek yinelenir, yoksa ölçü tutmaz. */
export function loud(x) {
  const n = Math.max(1, Math.ceil(3 * SR / x.length)), y = new Float32Array(x.length * n); for (let i = 0; i < n; i++) y.set(x, i * x.length);
  const m = String(ff(['-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', 'pipe:0', '-af', 'ebur128', '-f', 'null', '-'], Buffer.from(y.buffer)).stderr).match(/I:\s+(-?[\d.]+) LUFS\s+Threshold/g); return +m.at(-1).match(/-?[\d.]+/)[0];
}
/** Baştaki ve sondaki sessizlik atılır, içteki uzun boşluk 0,2 saniyeye iner, uçlar yumuşatılır (çıt yok), gürlük eşitlenir, tepeler bozulmadan (kazancı kısarak) sınırlanır. */
export function master(x, soft) {
  const W = Math.round(SR / 100), e = []; let top = 0; for (let i = 0; i + W <= x.length; i += W) { let s = 0; for (let j = 0; j < W; j++) s += x[i + j] ** 2; e.push(Math.sqrt(s / W)); top = Math.max(top, e.at(-1)); }
  const lim = top * 0.025, a = Math.max(0, e.findIndex(v => v > lim) - 2), b = Math.min(e.length, e.findLastIndex(v => v > lim) + 5), keep = []; let quiet = [];
  const rest = () => { if (quiet.length > 24) quiet = [...quiet.slice(0, 10), ...quiet.slice(-10)]; keep.push(...quiet); quiet = []; }; for (let i = a; i < b; i++) if (e[i] <= lim) quiet.push(i); else { rest(); keep.push(i); } rest();
  let y = new Float32Array(keep.length * W); keep.forEach((q, i) => { const cut = i && keep[i - 1] !== q - 1; for (let j = 0; j < W; j++) y[i * W + j] = cut ? x[q * W + j] * j / W + x[(keep[i - 1] + 1) * W + j] * (1 - j / W) : x[q * W + j]; }); // ek yeri çapraz geçişlidir
  for (let pass = 0; pass < 2; pass++) { // sınırlama gürlüğü düşürür: ikinci geçiş yerine getirir
  const g = 10 ** (((soft ? SOFT : LUFS) - loud(y)) / 20), T = 0.78, B = 44, n = Math.ceil(y.length / B), need = new Float32Array(n).fill(1); y = y.map(v => v * g);
  for (let i = 0; i < y.length; i++) need[i / B | 0] = Math.min(need[i / B | 0], T / Math.max(T, Math.abs(y[i]))); const low = need.map((_, i) => Math.min(...need.slice(Math.max(0, i - 6), i + 7))), even = low.map((_, i) => { const q = low.slice(Math.max(0, i - 3), i + 4); return q.reduce((s, v) => s + v, 0) / q.length; });
  for (let i = 0; i < y.length; i++) { const q = i / B - 0.5, k = Math.max(0, Math.floor(q)), f = Math.min(1, Math.max(0, q - k)); y[i] *= even[k] * (1 - f) + even[Math.min(n - 1, k + 1)] * f; }
  }
  const f0 = SR * 0.006, f1 = SR * 0.045; for (let i = 0; i < f0; i++) y[i] *= i / f0; for (let i = 0; i < f1; i++) y[y.length - 1 - i] *= i / f1; return y;
}
const pack = y => ff(['-v', 'error', '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', 'pipe:0', '-c:a', 'libmp3lame', '-b:a', '24k', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', 'pipe:1'], Buffer.from(y.buffer, y.byteOffset, y.byteLength)).stdout;

async function speak(lang, text) {
  const { id, code } = SESLER[lang], body = JSON.stringify({ text, model_id: MODEL, ...(code && { language_code: code }), voice_settings: VOICE });
  for (let i = 0; ; i++) {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${id}?output_format=mp3_44100_128`, { method: 'POST', headers: { 'content-type': 'application/json' }, body }); if (r.ok) return Buffer.from(await r.arrayBuffer());
    if (r.status !== 429 || i > 5) throw new Error(r.status + ' ' + (await r.text()).slice(0, 200)); await new Promise(f => setTimeout(f, 1500 * (i + 1)));
  }
}

async function make(lang) {
  const have = read(lang), all = lines(lang), same = {}; for (const [k, q] of Object.entries(have)) if (!again.has(k)) same[q.h] = q; // sırası değişen söz özetinden bulunur
  const clips = {}, todo = []; for (const [k, text] of all) { const q = same[hash(lang, text)]; if (q && !flag('--ham')) clips[k] = q; else todo.push([k, text]); }
  const n = todo.reduce((a, [, s]) => a + s.length, 0); console.log(`${lang}: ${all.length} söz, ${todo.length} yapılacak, ${n} harf`); if (flag('--deneme')) return;
  if (HAM) mkdirSync(join(HAM, lang), { recursive: true });
  const one = async () => {
    for (let q; (q = todo.shift());) {
      const [k, text] = q, h = hash(lang, text), file = HAM && join(HAM, lang, h + '.mp3'); let raw = file && !again.has(k) && existsSync(file) ? readFileSync(file) : null; if (!raw) { try { raw = await speak(lang, text); } catch (e) { console.log(k, e.message, e.cause?.code || ''); continue; } if (file) writeFileSync(file, raw); }
      const y = master(pcm(raw), /whispers/.test(text)), mp3 = pack(y); clips[k] = { h, mp3, ms: Math.round(y.length / SR * 1000), lufs: loud(y) };
    }
  };
  try { await Promise.all([one(), one(), one()]); } finally { const b = write(lang, clips); console.log(`${lang}: ${(b / 1024).toFixed(0)} KB${b > MOST ? ' FAZLA' : ''}`); } // yarıda kalırsa yapılanlar kalır
}

/** Beğenilmeyecek kaydı yakalar: boyu sözüne uymayan, içinde uzun boşluk olan, kırpılan. */
function list(lang) {
  const H = read(lang); for (const [k, text] of lines(lang)) {
    const q = H[k]; if (!q) { console.log(k, 'YOK'); continue; } const x = pcm(q.mp3), said = text.replace(/\[.*?\]/g, '').trim(), W = SR / 50 | 0, e = []; for (let i = 0; i + W <= x.length; i += W) { let s = 0; for (let j = 0; j < W; j++) s += x[i + j] ** 2; e.push(Math.sqrt(s / W)); }
    const top = Math.max(...e); let gap = 0, g = 0, clip = 0; for (const v of e) { g = v < top * 0.02 ? g + 20 : 0; gap = Math.max(gap, g); } for (const v of x) if (Math.abs(v) > 0.985) clip++;
    const bad = [q.ms > 900 + said.length * 105 && 'UZUN', q.ms < 180 + said.length * 28 && 'KISA', gap > 450 && 'BOŞLUK ' + gap, clip > 3 && 'KIRPIK ' + clip, Math.abs(q.lufs - (/whispers/.test(text) ? SOFT : LUFS)) > 2 && 'GÜRLÜK'].filter(Boolean).join(' '); console.log([k.padEnd(11), String(q.ms).padStart(5) + ' ms', String(q.lufs).padStart(6), text, bad && '<< ' + bad].join('  '));
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const l of langs.length ? langs : Object.keys(SESLER)) if (flag('--liste')) list(l); else await make(l);
