import assert from 'node:assert/strict'; import { test } from 'node:test';
import { rng } from '../src/core/math.js';
import { createSpeech } from '../src/net/speech.js';
import { Speaker } from '../src/net/speaker.js';

const SR = 48000, PART = 2880, r = rng(5);
/** İnsan sesi gibi: 130 Hz ve katları, hece hece. t sn. */
const vowel = t => { let s = 0; for (let k = 1; k < 14; k++) s += Math.sin(2 * Math.PI * 130 * k * t + k) / (1 + Math.abs(k - 5)); return s * 0.05 * (0.65 + 0.35 * Math.sin(2 * Math.PI * 4 * t)); };
const parts = (sec, f) => Array.from({ length: Math.round(sec / 0.06) }, (_, k) => Float32Array.from({ length: PART }, (_, i) => f((k * PART + i) / SR))), noise = g => () => (r() * 2 - 1) * g;
const run = (g, L, echo) => L.map(p => g.push(p, echo)), sent = R => R.reduce((n, q) => n + (q?.parts.length || 0), 0);

test('sessizlik, uğultu, parmak vuruşları ve gürültü kapıyı açmaz', () => {
  const g = createSpeech(); assert.equal(sent(run(g, parts(3, () => 0))), 0); assert.equal(sent(run(g, parts(6, noise(0.01)))), 0); const tap = noise(0.4); assert.equal(sent(run(g, parts(6, t => (t % 0.4 < 0.012 ? tap() : 0.002 * tap())))), 0, 'vuruş'); assert.equal(sent(run(g, parts(4, t => 0.2 * Math.sin(2 * Math.PI * 30 * t) + noise(0.003)()))), 0, 'uğultu'); assert.ok(sent(run(g, parts(4, noise(0.06)))) <= 3, 'rüzgâr');
});
test('konuşma başıyla sonuyla geçer, üçlüyle biter; susunca kapanır', () => {
  const g = createSpeech(), hiss = noise(0.002); run(g, parts(1.2, hiss)); const R = run(g, [...parts(1.5, t => vowel(t) + hiss()), ...parts(1.5, hiss)]), a = R.findIndex(Boolean), end = R.findIndex(q => q?.end); assert.ok(a <= 1, 'başladı: ' + a); assert.equal(R[a].start, true); assert.equal(R[a].parts.length, 3, 'sözün başı');
  const n = sent(R); assert.equal(n % 3, 0); assert.ok(end >= 30 && end <= 34, 'bitti: ' + end); assert.ok(R.slice(end + 1).every(q => !q)); assert.equal(sent(run(createSpeech(), parts(1.5, t => vowel(t) * 0.09 + hiss() * 0.1), true)), 0, 'hoparlörden dönen yankı');
});

/** Yolu düzensiz bir hat: 180 ms'lik iletiler late(k) ms geç varır. Dönen: çalınan ses, tampon. */
function play(sec, late, drift = 1) {
  const s = new Speaker(), out = [], blk = new Float32Array(128), box = [], n = Math.floor(sec / 0.18); let last = 0; for (let k = 0; k < n; k++) { const at = last = Math.max(last, (k + 1) * 180 * drift + 40 + late(k)); box.push({ at, k }); }
  for (let i = 0; i < (sec + 1) * SR; i += 128) { while (box.length && box[0].at <= i / 48) { const { k } = box.shift(); for (let f = 0; f < 3; f++) s.push(Float32Array.from({ length: PART }, (_, j) => vowel(((k * 3 + f) * PART + j) / SR))); if (k === n - 1) s.end(); } out.push(s.read(blk) ? Float32Array.from(blk) : new Float32Array(128)); }
  const y = new Float32Array(out.length * 128); out.forEach((b, i) => y.set(b, i * 128)); return { s, y };
}
/** Bir örnekten ötekine en büyük sıçrama: tık. */
const click = y => { let m = 0; for (let i = 1; i < y.length; i++) m = Math.max(m, Math.abs(y[i] - y[i - 1])); return m; }, where = y => { let k = 0, m = 0; for (let i = 1; i < y.length; i++) { const d = Math.abs(y[i] - y[i - 1]); if (d > m) { m = d; k = i; } } return k / 48 + ' ms: ' + [...y.subarray(k - 2, k + 2)].map(v => v.toFixed(3)); }, start = y => y.findIndex(v => Math.abs(v) > 0.01) / 48;
const calm = click(Float32Array.from({ length: SR }, (_, i) => vowel(i / SR))) * 4;

test('düzgün hatta boşluk yok, ilk sese 120 ms; pay zamanla küçülür', () => { const { s, y } = play(30, () => 0); assert.equal(s.holes, 0); assert.ok(Math.abs(start(y) - 340) < 12, 'ilk ses ' + start(y)); assert.ok(s.pay <= 48 * 60, 'pay ' + s.pay / 48); assert.ok(click(y) < calm, `tık ${click(y)} ${calm}`); assert.equal(s.on, false); });
test('oynak hatta alışır: birkaç boşluktan sonra düzgün', () => { const j = Array.from({ length: 400 }, () => (r() < 0.05 ? 260 : r() * 60)), { s, y } = play(60, k => j[k]); assert.ok(s.holes <= 8, 'boşluk ' + s.holes); assert.ok(click(y) < calm, `tık ${click(y)} ${calm} ${where(y)}`); });
test('üç saniyelik kesintiden sonra yığılan ses erir', () => { const { s, y } = play(40, k => (k > 40 && k < 57 ? (57 - k) * 180 : 0)); assert.ok(s.holes <= 2, 'boşluk ' + s.holes); assert.ok(click(y) < calm, `tık ${click(y)} ${calm} ${where(y)}`); const tail = y.length / 48 - [...y].reverse().findIndex(v => Math.abs(v) > 0.01) / 48; assert.ok(tail < 40000 + 40 + 330, 'son ses ' + tail); });
test('saatleri binde iki farklı iki telefon on dakikada kaymaz', () => { for (const d of [0.998, 1.002]) { const { s } = play(120, () => 0, d); assert.ok(s.holes <= 1, d + ' boşluk ' + s.holes); assert.ok(s.cuts > 10, 'uydu ' + s.cuts); } });
