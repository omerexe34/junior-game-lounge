// Kare temposu ve açılış kademesi: yapay ekran ve yapay telefonla, tarayıcısız. Sayılar gerçek zamandan bağımsızdır.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { createPacer, createRefreshMeter, gearsFor, judge, chooseLevel, pickQuality, fitDpr } from '../src/core/quality.js'; import { gpuLevel } from '../src/core/device.js'; import { rng } from '../src/core/math.js';
import { createFlow } from '../src/core/flow.js';

/**
 * Yapay telefon: ekran hz ile tazelenir. rAF, ana iş parçacığı boşalınca gelir (geç kalırsa kaçırdığı tazelemenin zamanıyla) ve
 * ekran kartının kuyruğunda en çok bir kare varken. cost(sn, {dpr, detail}) -> { js, gpu } ms.
 * Çözünürlük değişimi ekran kartına bir kerelik 15 ms ek iş çıkarır.
 */
function play({ hz = 60, seconds = 60, cost, mode = 'auto', probe = true, jitter = 0, base = 2, hold = null, warm = true, seed = 5 }) {
  const R = rng(seed), st = { dpr: base, detail: 2 }, out = { draws: [], dts: [], sizes: [], steps: [], st }, flight = [];
  let clock = 0, extra = 0, ask = null, tv = 0;
  const pacer = createPacer({
    quality: { level: 'mid', dpr: 2, px: 1e9 }, base: () => base, floor: 0.5, mode, now: () => clock, gpu: probe ? { sample: cb => { ask = cb; } } : null,
    resize: d => { st.dpr = d; extra = 15; out.sizes.push([clock / 1000, d]); }, detail: d => { st.detail = d; out.steps.push([clock / 1000, d]); },
  });
  out.pacer = pacer; if (warm) { let t = 0; pacer.calibrate(f => f(t += 1000 / (typeof hz === 'function' ? hz(0) : hz))); } // açılıştaki boş kareler
  while (clock < seconds * 1000) {
    const P = 1000 / (typeof hz === 'function' ? hz(clock / 1000) : hz); tv += P; while (tv + P <= clock) tv += P;
    while (flight.filter(f => f > Math.max(tv, clock)).length > 1) tv += P;
    clock = Math.max(clock, tv) + (hold?.(tv / 1000) || 0);
    const dt = pacer.begin(tv + (jitter ? (R() - 0.5) * 2 * jitter : 0)); if (!dt) continue;
    const c = cost(tv / 1000, st); out.draws.push(tv); out.dts.push(dt); clock += c.js; pacer.end();
    const end = Math.max(clock, flight[flight.length - 1] || 0) + c.gpu + extra; extra = 0; if (ask) { const f = ask; ask = null; f(end - clock); }
    flight.push(end); if (flight.length > 4) flight.shift();
  }
  return out;
}
const gaps = (o, from) => { const g = []; for (let i = 1; i < o.draws.length; i++) if (o.draws[i] > from * 1000) g.push(o.draws[i] - o.draws[i - 1]); return g; }, share = (g, v) => g.filter(x => Math.abs(x - v) < 1).length / g.length;
const fill = (a, b, js = 3) => (t, s) => ({ js, gpu: a + b * (s.dpr / 2) ** 2 }); // ekran kartı darboğazı: b tam çözünürlükteki dolgu süresi

test('ekran hızı: 60, 90, 120, 144 Hz titrek zamanlarla da bulunur; yük altında bozulmaz', () => {
  for (const hz of [60, 72, 90, 120, 144]) { const m = createRefreshMeter(), r = rng(hz); let t = 0, was = 0; for (let i = 0; i < 60; i++) { t += 1000 / hz * (r() < 0.15 ? 2 : 1); const s = t + (r() - 0.5) * 0.8; if (i) m.push(s - was); was = s; } assert.ok(Math.abs(1000 / m.period - hz) < 0.5, `${hz} -> ${1000 / m.period}`); }
  const m = createRefreshMeter(); for (let i = 0; i < 60; i++) m.push(1000 / 120); for (let i = 0; i < 300; i++) m.push(1000 / 40); assert.ok(Math.abs(1000 / m.period - 120) < 0.5, 'ağır yük ekran hızı sanıldı');
});
test('vitesler hep eşit aralıklıdır', () => {
  assert.deepEqual(gearsFor(60), [1, 2]); assert.deepEqual(gearsFor(90), [1, 2, 3]); assert.deepEqual(gearsFor(120), [2, 3, 4]); assert.deepEqual(gearsFor(144).slice(0, 2), [2, 3]);
  assert.deepEqual(gearsFor(120, '30'), [4]); assert.deepEqual(gearsFor(120, '60'), [2]); assert.deepEqual(gearsFor(120, 'max'), [1]); assert.deepEqual(gearsFor(60, '30'), [2]);
});
test('hızlı ekranda 60 kare: tazelemeler eşit atlanır, süre tam 1/60 verilir', () => {
  for (const [hz, want] of [[120, 1000 / 60], [144, 1000 / 72], [60, 1000 / 60]]) { const o = play({ hz, seconds: 12, cost: fill(2, 4, 2), jitter: 0.25 }), g = gaps(o, 3); assert.ok(share(g, want) > 0.995, `${hz} Hz: ${share(g, want)}`); const d = o.dts.slice(200); assert.ok(Math.max(...d) - Math.min(...d) < 0.0006, 'süre titriyor ' + (Math.max(...d) - Math.min(...d))); assert.equal(o.sizes.length, 0); }
});
test('oyuna verilen sürenin toplamı gerçek zamanla aynı kalır', () => {
  const o = play({ hz: 59.94, seconds: 60, cost: fill(2, 4), jitter: 0.6 }), sum = o.dts.slice(1).reduce((a, b) => a + b, 0), real = (o.draws[o.draws.length - 1] - o.draws[0]) / 1000; assert.ok(Math.abs(sum - real) < 0.02, `${sum} / ${real}`);
});
test('uzun duraklama sıçrama yaratmaz, tek takılma yükü düşürmez', () => {
  const o = play({ seconds: 30, cost: fill(2, 6), hold: t => (Math.abs(t - 10) < 0.005 ? 900 : Math.abs(t - 20) < 0.005 ? 120 : 0) }); assert.ok(Math.max(...o.dts) <= 0.0501, 'en uzun adım ' + Math.max(...o.dts)); assert.equal(o.sizes.length, 0); assert.equal(o.pacer.state.target, 60);
});
test('dolgu darboğazı: ~1.5 sn içinde çözünürlük iner, 60 tutar, gidip gelmez', () => {
  const o = play({ seconds: 150, cost: fill(4, 20) }), g = gaps(o, 20); assert.equal(o.pacer.state.target, 60); assert.ok(o.st.dpr < 1.8, 'çözünürlük inmedi'); assert.ok(o.sizes[0][0] < 4.8, 'ilk tepki ' + o.sizes[0][0]); assert.ok(o.sizes.length <= 8, 'çok kez değişti: ' + JSON.stringify(o.sizes)); assert.ok(share(g, 1000 / 60) > 0.97, 'düzgünlük ' + share(g, 1000 / 60));
});
test('en düşük çözünürlükte de 60 tutmayan telefon eşit 30a kilitlenir ve orada kalır', () => {
  for (const probe of [true, false]) { const o = play({ seconds: 240, cost: fill(16, 16), probe }), g = gaps(o, 25); assert.equal(o.pacer.state.target, 30); assert.ok(share(g, 1000 / 30) > (probe ? 0.985 : 0.93), 'düzgünlük ' + share(g, 1000 / 30) + ' ölçer ' + probe); assert.ok(o.sizes.length < 16, 'değişim ' + o.sizes.length); }
});
test('120 Hz ekranda ara vites: 40', () => { const o = play({ hz: 120, seconds: 120, cost: fill(15, 10) }), g = gaps(o, 30); assert.ok(share(g, 25) > 0.95, JSON.stringify(o.pacer.state) + share(g, 25)); });
test('açılış ölçüsü kaçırılsa da ekran hızı oynarken bulunur', () => { const o = play({ hz: 120, seconds: 20, cost: fill(2, 4, 2), warm: false, jitter: 0.2 }), g = gaps(o, 2); assert.equal(o.pacer.state.hz, 120); assert.ok(share(g, 1000 / 60) > 0.99); });
test('işlemci darboğazında çözünürlük düşmez, ayrıntı azalır', () => {
  const o = play({ seconds: 90, cost: (t, s) => ({ js: 11 + s.detail * 3.5, gpu: 6 }) }); assert.equal(o.st.dpr, 2, 'çözünürlük boşuna düştü'); assert.ok(o.st.detail < 2); assert.equal(o.pacer.state.target, 60);
  const p = play({ seconds: 90, cost: (t, s) => ({ js: 19 + s.detail, gpu: 6 }) }); assert.equal(p.pacer.state.target, 30); assert.ok(share(gaps(p, 20), 1000 / 30) > 0.97);
});
test('darboğaz çizim komutlarıysa (çözünürlük işe yaramıyor) netlik geri verilir', () => {
  const o = play({ seconds: 80, cost: (t, s) => ({ js: 4, gpu: 12.5 + s.detail * 4 }) }); assert.equal(o.st.dpr, 2, JSON.stringify(o.sizes)); assert.ok(o.st.detail < 2); assert.equal(o.pacer.state.target, 60);
});
test('yük geçince uzun sakinlikten sonra 60a ve tam görüntüye döner', () => {
  const o = play({ seconds: 400, cost: (t, s) => (t < 40 ? { js: 5, gpu: 18 + 12 * (s.dpr / 2) ** 2 } : { js: 3, gpu: 2 + 4 * (s.dpr / 2) ** 2 }) }); assert.equal(o.pacer.state.target, 60, JSON.stringify(o.pacer.state)); assert.ok(o.st.dpr > 1.9 && o.st.detail === 2, JSON.stringify(o.pacer.state));
});
test('90 Hz ekran: 60 Hz ekranda rahat 60 veren telefon düşük kademeye itilmez, 45 karede tam netlikte kalır', () => {
  const o = play({ hz: 90, seconds: 300, cost: fill(3, 13, 4), jitter: 0.3 }), s = o.pacer.state; assert.equal(s.target, 45, JSON.stringify(s)); assert.equal(s.res, 0); assert.equal(judge('mid', o.pacer.tally, 'v2|x'), null, JSON.stringify(o.pacer.tally));
  const z = play({ hz: 90, seconds: 300, cost: fill(12, 30, 4) }); assert.equal(judge('mid', z.pacer.tally, 'v2|x')?.level, 'low', 'gerçekten zayıf telefon düşürülmeli ' + JSON.stringify(z.pacer.state));
});
test('90 Hz ekranda her kare iki tazeleme sürse de ekran 48 Hz sanılmaz, oyunun saati geri kalmaz', () => {
  for (const warm of [true, false]) { const o = play({ hz: 90, seconds: 60, cost: () => ({ js: 15, gpu: 2 }), warm }), k = o.draws.findIndex(t => t > 8000), sum = o.dts.slice(k + 1).reduce((a, b) => a + b, 0), real = (o.draws[o.draws.length - 1] - o.draws[k]) / 1000; assert.equal(o.pacer.state.hz, 90, `ısınma ${warm}`); assert.ok(Math.abs(sum / real - 1) < 0.004, `saat ${sum / real}`); }
});
test('dalgalı yükte 90 ile 45 kare arasında gidip gelinmez', () => {
  let was = 0, flips = 0; play({ hz: 90, seconds: 900, cost: (t, s) => { const g = 18 + 8 * Math.sin(t / 90 * 6.283); return { js: 4, gpu: g * (0.8 * (s.dpr / 2) ** 2 + 0.2) }; } }).draws.forEach((t, i, d) => { if (i < 30 || t - d[i - 30] > 900) return; const f = (t - d[i - 30]) / 30 > 16 ? 45 : 90; if (was && f !== was) flips++; was = f; }); assert.ok(flips <= 8, `${flips} geçiş`);
});
test('zorunlu kare hızları', () => {
  assert.ok(share(gaps(play({ seconds: 10, mode: '30', cost: fill(2, 4) }), 3), 1000 / 30) > 0.99); assert.ok(share(gaps(play({ hz: 120, seconds: 10, mode: 'max', cost: fill(2, 3, 2) }), 3), 1000 / 120) > 0.98);
});
test('oynarken ekran 120den 60a düşerse tempo bozulmaz', () => { const o = play({ hz: t => (t < 10 ? 120 : 60), seconds: 25, cost: fill(2, 4) }); assert.ok(share(gaps(o, 12), 1000 / 60) > 0.98); });

test('ekran kartı tablosu', () => {
  const T = { 'Adreno (TM) 610': 'mid', 'ANGLE (Qualcomm, Adreno (TM) 619, OpenGL ES 3.2)': 'mid', 'Adreno (TM) 506': 'low', 'Adreno (TM) 740': 'mid', 'Adreno (TM) 702': 'low', 'Mali-G57 MC2': 'mid', 'ANGLE (ARM, Mali-G52, OpenGL ES 3.2)': 'low', 'Mali-T830': 'low', 'Mali-G710': 'mid', 'Immortalis-G720': 'mid', 'PowerVR Rogue GE8320': 'low', 'PowerVR B-Series BXM-8-256': 'mid', 'ANGLE (Samsung Xclipse 920) on Vulkan': 'mid', 'Google SwiftShader': 'low', 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060)': 'high', 'Mali-G72': null, 'Bilinmeyen 9000': null };
  for (const n in T) assert.equal(gpuLevel(n), T[n], n);
});
test('açılış kademesi: telefon kendiliğinden high açılmaz, ölçü saklanır, elle seçim ezilmez', () => {
  assert.equal(chooseLevel({ touch: true, name: 'Apple GPU' }), 'mid'); assert.equal(chooseLevel({ touch: true, name: 'Adreno (TM) 610', memory: 2 }), 'low'); assert.equal(chooseLevel({ name: 'NVIDIA GeForce RTX 3060' }), 'high'); assert.equal(chooseLevel({ touch: true, name: 'X', score: 900 }), 'mid'); assert.equal(chooseLevel({ touch: true, name: 'X', score: 90 }), 'low');
  let kept = null, asked = 0; const probe = name => ({ needScore }) => { const s = needScore(name); if (s) asked++; return { name, score: s ? 900 : null }; }, save = (level, key) => { kept = { level, key }; };
  assert.equal(pickQuality('auto', { touch: true, save, probe: probe('Mali-G72') }).level, 'mid'); assert.equal(asked, 1); assert.equal(pickQuality('auto', { touch: true, memo: kept, save, probe: probe('Mali-G72') }).level, 'mid'); assert.equal(asked, 1, 'aynı kart yeniden ölçüldü');
  const j = judge('mid', { time: 200, weak: 150, strong: 0 }, kept.key); assert.equal(j.level, 'low'); assert.equal(pickQuality('auto', { touch: true, memo: j, save, probe: probe('Mali-G72') }).level, 'low'); assert.equal(judge('low', { time: 900, weak: 0, strong: 890 }, j.key), null, 'iki kademe arasında gidip gelir');
  assert.equal(judge('low', { time: 900, weak: 0, strong: 890 }, 'v2|x').level, 'mid'); assert.equal(judge('mid', { time: 30, weak: 30, strong: 0 }, 'v2|x'), null); assert.equal(pickQuality('high', { touch: true }).level, 'high');
});
test('çözünürlük: 1600x720 sınıfı orta, 960x540 sınıfı düşük', () => {
  const m = fitDpr({ px: 1.2e6, dpr: 2 }, 844, 390, 3), l = fitDpr({ px: 0.6e6, dpr: 2 }, 844, 390, 3); assert.ok(390 * m > 690 && 390 * m < 760, 390 * m); assert.ok(390 * l > 500 && 390 * l < 560, 390 * l); assert.equal(fitDpr({ px: 1.2e6, dpr: 2 }, 844, 390, 1), 1);
});

test('akıcılık kaydı: kare hızı ve en uzun duraksama son bir iki dakikayı anlatır, uygulama değiştirmek sayılmaz', () => {
  const f = createFlow(60); assert.equal(f.report(), null); for (let i = 0; i < 300; i++) f.add(1 / 60); assert.equal(f.report(), null, 'kısa sürüşte konuşmaz');
  f.add(0.4); f.add(5); f.add(0); f.add(NaN); for (let i = 0; i < 600; i++) f.add(1 / 60); let r = f.report(); assert.ok(Math.abs(r.fps - 58.4) < 0.5, `${r.fps}`); assert.equal(r.worst, 0.4); assert.equal(r.stalls, 1);
  for (let i = 0; i < 60 * 125; i++) f.add(1 / 60); r = f.report(); assert.ok(r.worst < 0.02 && r.stalls === 0 && r.seconds < 122, 'eski takılma unutulur');
});
test('tuvalin boyu yalnız çizimin hemen önünde değişir: sonradan değişen boy ekranı bir kare karartır', () => {
  const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'), frame = src.slice(src.indexOf('  function frame(real) {'), src.indexOf('  function loop(t) {'));
  assert.equal(src.match(/set(DrawingBuffer)?Size\(|setPixelRatio\(/g).length, 2, 'açılış ve size() dışında boy değiştiren var'); assert.match(src, /const size = \(\) => \{ if \(!sized\)/);
  const draws = frame.match(/.{8}(renderer|showroom)\.render\(/g); assert.equal(draws.length, 2); for (const d of draws) assert.match(d, /size\(\); (renderer|showroom)/, d);
});
