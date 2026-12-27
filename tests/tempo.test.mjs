// Kare temposunun parçaları tek tek: ekranın hızı, karar tablosu, oyunun saati, ölçü, tuval, telefonun belleği, açılış kademesi. Tarayıcısız, gerçek saatsiz.
// Hepsinin birlikte nasıl aktığı: tests/tempo-telefon.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { DRAW, UPDATE, createPacer, early, plan, room, stepsFor } from '../src/core/tempo.js';
import { createRefreshMeter, measureRefresh } from '../src/core/refresh.js'; import { bench, createGpuProbe, warmUp } from '../src/core/bench.js';
import { canHandOver, createStage, needsHandOver } from '../src/core/stage.js'; import { openPhone, readPhone, smoothEdges, writePhone } from '../src/core/phone.js';
import { LEVELS, chooseLevel, judge, knownLevel, leastPixels, mostPixels, pathOf, pickQuality, ridePixels, roomPixels } from '../src/core/quality.js'; import { gpuLevel, probeGpu, steady60 } from '../src/core/device.js';
import { PerspectiveCamera, Vector3 } from 'three'; import { aim, tiles } from '../src/core/keskin.js'; import { rng } from '../src/core/math.js'; import { createFlow } from '../src/core/flow.js'; import { PHONES } from '../dev/telefon.mjs';

const near = (a, b, tol, say = '') => assert.ok(Math.abs(a - b) <= tol, `${say} ${a} yerine ${b} beklendi (pay ${tol})`);
/** Belli aralıklarla çağrılan tempo: her çizimde oyuna verilen süreler. gap(i): i. geri çağrıdan öncekine kadar geçen ms. */
function run(pacer, n, gap, from = 1000) { let t = from; const dts = [], draws = []; for (let i = 0; i < n; i++) { t += gap(i); const k = pacer.tick(t); if (k & UPDATE) dts.push(pacer.dt); if (k & DRAW) draws.push(t); } return { dts, draws, t }; }
const sum = a => a.reduce((x, y) => x + y, 0);

test('ekran hızı: 60, 72, 90, 120, 144 Hz titrek zamanlarla da bulunur; yük altında bozulmaz', () => {
  for (const hz of [60, 72, 90, 120, 144]) { const m = createRefreshMeter(), r = rng(hz); let t = 0, was = 0; for (let i = 0; i < 60; i++) { t += 1000 / hz * (r() < 0.15 ? 2 : 1); const s = t + (r() - 0.5) * 0.8; if (i) m.push(s - was); was = s; } near(1000 / m.period, hz, 0.5); }
  const m = createRefreshMeter(); for (let i = 0; i < 60; i++) m.push(1000 / 120); for (let i = 0; i < 300; i++) m.push(1000 / 40); near(1000 / m.period, 120, 0.5, 'ağır yük ekran hızı sanıldı');
});
test('ekran hızı: 60 ile 90 arasında gidip gelen ekran on iki karede tanınır, atlanan tazelemeler şaşırtmaz', () => {
  const m = createRefreshMeter(1000 / 90), r = rng(3), feed = (hz, n) => { for (let i = 0; i < n; i++) m.push(1000 / hz * (r() < 0.2 ? 2 : 1) + (r() - 0.5) * 0.6); return Math.round(1000 / m.period); };
  assert.equal(feed(90, 60), 90); assert.equal(feed(60, 26), 60); assert.equal(feed(90, 26), 90); assert.equal(feed(120, 26), 120); assert.equal(feed(60, 60), 120, '120 Hz ekranda iki tazelemede bir gelen kare ekranı 60 yapmaz');
});
test('ekran hızı: açılışta boş karelerle ölçülür, sayfa gizliyse tahminle döner', async () => {
  let t = 0; near(await measureRefresh({ raf: f => f(t += 1000 / 90), count: 20 }), 90, 0.5); near(await measureRefresh({ meter: createRefreshMeter(1000 / 60), raf: () => {}, limit: 5 }), 60, 0.01);
});

test('hızlar: hep tazelemenin tam katı, birbirinden belirgin ayrı', () => {
  assert.deepEqual(stepsFor(60), [1, 2, 3]); assert.deepEqual(stepsFor(90), [1, 2, 3, 4]); assert.deepEqual(stepsFor(120), [2, 3, 4, 5, 6]); assert.equal(stepsFor(144)[0], 2); assert.deepEqual(stepsFor(30), [1]);
  assert.deepEqual(stepsFor(120, '30'), [4]); assert.deepEqual(stepsFor(120, '60'), [2]); assert.deepEqual(stepsFor(120, 'max'), [1, 2]); assert.deepEqual(stepsFor(144, 'max'), [1, 2]); assert.deepEqual(stepsFor(60, 'max'), [1]); assert.deepEqual(stepsFor(60, '30'), [2]); assert.deepEqual(stepsFor(90, '60'), [2], '90 Hz ekranda 60 eşit bölünmez');
});
test('karar: on telefon, üç ekran; ilk dakikada sürenin en çok %62si dolar, sıcak gecede de sığar', () => {
  const fps = {}; for (const [name, g] of Object.entries(PHONES)) for (const hz of [60, 90, 120]) {
    const P = 1000 / hz, cpu = { oyun: g.cpu * 0.4, cizim: g.cpu * 0.4, sayfa: g.cpu * 0.2 }, q = plan({ F: g.F + 1.5, B: g.B, cpu, P, steps: stepsFor(hz), late: true }), E = q.step * P, gpu = g.F + g.B * q.mp, all = g.cpu;
    (fps[name] ||= []).push(Math.round(1000 / E)); assert.ok(q.mp >= 0.3 && q.mp <= 1.2, `${name} ${hz}: ${q.mp}`); assert.ok(E > 30 || gpu <= 0.62 * 1.1 * E + 0.01, `${name} ${hz} Hz: ekran kartı ${gpu.toFixed(1)} / ${E.toFixed(1)}`); assert.ok(all < 0.9 * E, `${name} ${hz} Hz: işlemci`);
    const early = cpu.cizim * 1.54 + 0.5; assert.ok(E > 30 || (g.F + g.B * 0.3) * 1.54 * 1.4 <= 0.95 * Math.min(1.1 * E, E + 6 - early), `${name} ${hz} Hz: sıcak gecede en bulanık resim bile sığmıyor`);
  }
  assert.deepEqual(fps, { 'Mali-G52 MC1': [30, 30, 30], 'Mali-G52 MC2': [60, 45, 60], 'Mali-G57 MC1': [30, 45, 40], 'Mali-G57 MC2': [60, 90, 60], 'Mali-G68 MC4': [60, 90, 60], 'Adreno 610 (600)': [60, 45, 60], 'Adreno 610 (950)': [60, 45, 60], 'Adreno 618': [60, 90, 60], 'Adreno 730': [60, 90, 60], 'PowerVR GE8320': [30, 30, 30] });
});
test('karar: titrek 60 yerine düzgün 30; zorunlu hız değişmez', () => {
  const slow = { F: 1, B: 24, cpu: { oyun: 6, cizim: 6, sayfa: 2 }, P: 1000 / 60 }; assert.equal(plan({ ...slow, steps: stepsFor(60) }).step, 2); assert.equal(plan({ ...slow, steps: stepsFor(60, '60') }).step, 1);
  assert.equal(plan({ F: 1, B: 60, cpu: { oyun: 12, cizim: 14, sayfa: 6 }, P: 1000 / 60, steps: stepsFor(60) }).step, 3, 'işlemci 30a da yetişmiyorsa 20');
});
test('oyunun yeri: hızlı işlemcide çizimin önünde (az gecikme), yavaşta önceki çizimin ardında; tek tazelemede hep önünde', () => {
  assert.equal(early(1, 16.7, { oyun: 9, cizim: 9 }), false); assert.equal(early(2, 16.7, { oyun: 1.5, cizim: 1.5 }), false); assert.equal(early(2, 16.7, { oyun: 5, cizim: 5 }), true); assert.equal(early(2, 16.7, { oyun: 2.7, cizim: 2.6 }, true), true, 'sınırda gidip gelmez'); assert.equal(early(2, 16.7, { oyun: 2.7, cizim: 2.6 }, false), false);
  assert.ok(room(2, 16.7, true, 6, 14) > room(2, 16.7, false, 6, 14), 'devir yolu ekran kartına daha çok süre verir');
});

test('saat: oyuna verilen sürelerin toplamı gerçek zamandır, kare kare titremez', () => {
  for (const [hz, step] of [[59.94, 1], [120, 2], [90, 1]]) {
    const r = rng(9), p = createPacer({ hz }); p.boot({ F: 1, B: 2, cpu: { oyun: 1, cizim: 1, sayfa: 1 } }); assert.equal(p.step, step); let was = 0; const { dts, draws } = run(p, 60 * 60, () => { const j = (r() - 0.5) * 0.8, g = 1000 / hz + j - was; was = j; return g; });
    near(sum(dts.slice(1)), (draws[draws.length - 1] - draws[0]) / 1000, 0.02, `${hz} Hz`); const d = dts.slice(120), want = step / hz; assert.ok(Math.max(...d) - want < 0.0008 && want - Math.min(...d) < 0.0008, `${hz} Hz süre titriyor: ${Math.min(...d)} .. ${Math.max(...d)}`);
  }
});
test('saat: geç gelen kareden sonra dünya düzgün yürür, uzun duraklama bisikleti sıçratmaz', () => {
  const p = createPacer({ hz: 60 }); p.boot({ F: 1, B: 2, cpu: { oyun: 1, cizim: 1, sayfa: 1 } }); const P = 1000 / 60, a = run(p, 300, i => (i === 100 ? 3 * P : i === 200 ? 300000 : P));
  assert.ok(Math.max(...a.dts) <= 0.0501, `en uzun adım ${Math.max(...a.dts)}`); near(a.dts[100], 0.05, 0.001, 'üç tazeleme geç kalan kare'); near(a.dts[101], P / 1000, 0.0008); near(a.dts[200], P / 1000, 0.0001, 'beş dakika arka planda kaldıktan sonra tek olağan adım'); near(a.dts[201], P / 1000, 0.0008);
});
test('saat: önceden ilerletilen kare bir kez ilerler, bir kez çizilir', () => {
  const p = createPacer({ hz: 60 }); p.boot({ F: 1, B: 14, cpu: { oyun: 6, cizim: 6, sayfa: 2 } }); assert.equal(p.step, 2); let t = 1000, updates = 0, draws = 0, time = 0; const P = 1000 / 60;
  for (let i = 0; i < 600; i++) { t += P; const k = p.tick(t); if (k & UPDATE) { updates++; time += p.dt; } if (k & DRAW) { draws++; if (p.ahead) { p.next(); updates++; time += p.dt; } } }
  near(draws, 300, 1); near(updates, draws + 1, 1); near(time, 10, 0.06);
});
test('araçların sayfası: netlik hep istenen, hiçbir ölçü onu değiştirmez', () => {
  let n = 0; const p = createPacer({ hz: 60, apply: () => n++, probe: { sample: cb => cb(90, 80) } }); p.fix(1.1); let t = 1000; for (let i = 0; i < 1200; i++) { t += 16.7; if (p.tick(t)) p.drawn(t); } assert.equal(p.mp, 1.1); assert.equal(p.step, 1); assert.equal(n, 1); assert.ok(p.state.k > 0);
});
test('ilk karar: saçma ölçüde güvenli varsayılan, geçen oturumda yetişilemeyen hız bir süre denenmez', () => {
  const cpu = { oyun: 2, cizim: 2, sayfa: 1 }, bad = createPacer({ hz: 60 }), q = bad.boot({ F: 3, B: -2, cpu }); assert.equal(q.step, 1); near(q.mp, 0.6, 0.1, 'yarım milyon piksel dolayı'); assert.equal(createPacer({ hz: 60 }).boot({ F: 0.5, B: 6, cpu }).step, 1);
  const again = createPacer({ hz: 60, memo: { E: 16.7, wait: 3, tries: 1 } }); assert.equal(again.boot({ F: 0.5, B: 6, cpu }).step, 2); assert.deepEqual(again.memo, { cpu: undefined, B: 6, E: 16.7, wait: 2, tries: 1 }); assert.equal(createPacer({ hz: 60, memo: { E: 0, wait: 0, tries: 1 } }).boot({ F: 0.5, B: 6, cpu }).step, 1, 'süre dolunca yeniden denenir');
  const know = { E: 0, wait: 0, tries: 0, cpu: { oyun: 3, cizim: 4, sayfa: 1.5 }, B: 9 }, third = createPacer({ hz: 60, late: true, memo: know }), slow = { F: 2, B: 40, cpu: { oyun: 7, cizim: 8, sayfa: 2 } }; assert.equal(createPacer({ hz: 60, late: true }).boot(slow).step, 2);
  assert.equal(third.boot(slow).step, 1, 'açılışta araya giren iş telefonu yavaş göstermez'); near(third.state.B, 14.4, 0.01); near(third.state.cpu, 1.15 * 8.5, 0.01); assert.deepEqual(third.memo.cpu, know.cpu, 'kısa oturum bilineni silmez');
  assert.ok(needsHandOver({ touch: true, sure: true, hz: 60, every: 16.7, cpu: 9 }) && !needsHandOver({ touch: true, sure: true, hz: 60, every: 16.7, cpu: 6 }), 'işlemcisi yavaş telefonda yedek resim için devir yolu');
});
test('dükkân ve menü: dükkânın kendi netliği vardır, menüden bir şey öğrenilmez, sürüşe aynı netlikle dönülür', () => {
  const p = createPacer({ hz: 60, cap: () => 1.2 }); p.boot({ F: 1, B: 14, cpu: { oyun: 3, cizim: 3, sayfa: 1 } }); const mp = p.mp, top = p.top; p.scene('still'); assert.equal(p.mp, mp); p.scene('room'); assert.ok(p.mp > mp, 'dükkân daha net'); assert.equal(p.top, 1.2); p.scene('ride'); assert.equal(p.mp, mp); assert.equal(p.top, top);
});

/** Sahte telefon: işlemcinin kodu ısındıkça hızlanır, ekran kartı boş kaldıkça saatini kısar (0,35'e dek), dolu kaldıkça açar. */
const fakeGpu = (F, B, js = 2, { young = 1 } = {}) => {
  let t = 0, free = 0, clock = 0.4, n = 0, idle = 0, mark = 0; const slow = () => 1 + (young - 1) * Math.exp(-n / 40);
  const add = ms => { if (t > free) idle += t - free; if (t - mark > 40) { const use = 1 - idle / (t - mark); clock = Math.min(1, Math.max(0.35, use > 0.9 ? clock * 1.35 : clock * (0.6 + 0.4 * use))); mark = t; idle = 0; } free = Math.max(t, free) + ms / clock; };
  return { now: () => t, draw(mp) { t += js * slow(); add(F + B * mp); }, heat(k) { t += 0.05; add(k * 0.01); }, drain() { t = Math.max(t, free) + 0.4; }, step() { n++; t += 3 * slow(); }, rest: async () => { t += 0.5; }, get t() { return t; }, get clock() { return clock; }, get n() { return n; } };
};
test('ısınma ve ölçü: kart boşta kalmaz, saati açılır; F ve B, soğuk başlangıçtan ve işlemciden bağımsız bulunur', async () => {
  for (const [F, B, js] of [[0.5, 1.2, 2], [0.5, 5.6, 3], [0.8, 9.4, 5], [0.8, 23, 8], [1.5, 26, 9]]) {
    const g = fakeGpu(F, B, js, { young: 2.4 }), warm = await warmUp({ step: g.step, draw: g.draw, heat: g.heat, drain: g.drain, rest: g.rest, now: g.now }), at = g.t, name = `(${F},${B})`; assert.ok(at < 1000 && warm.n >= 24, `ısınma ${at} ms, ${warm.n} kare`);
    const b = bench({ draw: g.draw, heat: g.heat, drain: g.drain, warm, now: g.now }); assert.ok(g.t - at < 900, `ölçü ${(g.t - at).toFixed(0)} ms sürdü ${name}`); near(g.clock, 1, 0.12, `saat ${name}`); near(b.B, B, B * 0.12 + 0.1, `B ${name}`); near(b.F, F + 1.2, 0.5, `F ${name}`);
    assert.ok(b.cpu.cizim > 0.75 * js && b.cpu.cizim < 1.45 * js && b.cpu.oyun > 2.2, `işlemci ${JSON.stringify(b.cpu)} ${name}`);
  }
  const g = fakeGpu(0.4, 1.2), warm = await warmUp({ step: g.step, draw: g.draw, heat: g.heat, drain: g.drain, rest: g.rest, now: g.now }), p = createPacer({ hz: 60 }); assert.equal(p.boot(bench({ draw: g.draw, heat: g.heat, drain: g.drain, warm, now: g.now })).mp, 1.2);
});
test('ölçer: işaret bir aralık verir, ana iş parçacığı geç baksa da süreyi olduğundan uzun sanmaz', () => {
  let t = 0, done = 0; const timers = [], gl = { SYNC_GPU_COMMANDS_COMPLETE: 1, SYNC_STATUS: 2, SIGNALED: 3, isContextLost: () => false, fenceSync: () => ({}), flush() {}, deleteSync() {}, getSyncParameter: () => (t >= done ? 3 : 4) }, p = createGpuProbe(gl, () => t, (f, ms) => timers.push([t + ms, f]));
  const go = until => { while (timers.length && timers[0][0] <= until) { const [at, f] = timers.shift(); t = Math.max(t, at); f(); } t = until; }; let got = null; done = 10; p.sample((hi, lo) => { got = [hi, lo]; }); go(9); t = 30; p.look(); assert.deepEqual(got, [30, 8], 'dokuzuncu ms ile otuzuncu ms arasında bitti'); timers.length = 0;
  got = null; done = t + 500; p.sample((hi, lo) => { got = [hi, lo]; }); go(t + 400); assert.ok(got && got[0] >= 150 && got[0] < 160, 'takılan işaret sonsuza dek beklenmez'); assert.equal(createGpuProbe({}), null);
});

/** Sahte sayfa: tuvaller boylarını ve kaç kez ayrıldıklarını sayar. */
function fakePage({ blank = false, noRenderer = false } = {}) {
  const log = { covers: 0, alloc: 0, shown: 0, closed: 0 }, gl = { SAMPLES: 7, getParameter: () => 4, isContextLost: () => false }, listeners = {};
  const two = w => ({ drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(256).fill(blank ? 0 : 120) }) }), canvas = { style: {}, getContext: (type, a) => (type === 'webgl2' ? (log.attrs = a, gl) : type === 'bitmaprenderer' && !noRenderer ? { transferFromImageBitmap: () => { log.shown++; } } : null), dispatchEvent: e => { log.event = e.type; return true; } };
  class Off { constructor() { this.off = true; } getContext(type, a) { log.attrs = a; return gl; } transferToImageBitmap() { return { close() { log.closed++; } }; } addEventListener(n, f) { listeners[n] = f; } }
  const doc = { createElement: () => ({ getContext: two, style: {}, appendChild(c) { if (this.kid) log.covers++; else this.kid = c; }, remove() { log.covers--; } }) }; canvas.parentElement = { insertBefore(box) { log.box = box; } }; const renderer = { setDrawingBufferSize: () => { log.alloc++; }, setViewport: (x, y, w, h) => { log.view = [w, h]; } };
  return { log, canvas, doc, renderer, gl, listeners, with(fn) { const keep = [globalThis.OffscreenCanvas, globalThis.ImageBitmapRenderingContext]; globalThis.OffscreenCanvas = Off; globalThis.ImageBitmapRenderingContext = class {}; try { return fn(); } finally { [globalThis.OffscreenCanvas, globalThis.ImageBitmapRenderingContext] = keep; } } };
}
test('tuval: ekran değişmedikçe bir kez ayrılır, netlik yalnız çizilen köşeyi ve CSS ölçeğini değiştirir', () => {
  const f = fakePage(), s = createStage({ canvas: f.canvas, doc: f.doc }); s.use(f.renderer); assert.ok(f.log.box.kid === f.canvas && /overflow:hidden/.test(f.log.box.style.cssText), 'büyütülen tuval sayfayı kaydırılabilir yapmaz: kendi kutusunda kesilir'); assert.deepEqual([f.log.attrs.alpha, f.log.attrs.stencil, f.log.attrs.preserveDrawingBuffer, f.log.attrs.antialias], [false, false, false, true]); s.fit(844, 390, 1.2, 2.75); assert.equal(f.log.alloc, 1); near(s.size.full[0] * s.size.full[1], 1.2e6, 4000);
  for (let mp = 1.2; mp > 0.3; mp *= 0.95) { s.scale(mp); s.draw(() => {}); near(f.log.view[0] * f.log.view[1], mp * 1e6, 4000); near(f.log.view[0] / f.log.view[1], 844 / 390, 0.01, 'resim yassılmaz'); } assert.equal(f.log.alloc, 1, 'netlik değişince tuval yeniden ayrıldı'); assert.match(f.canvas.style.transform, /^scale\(/); assert.equal(f.canvas.style.transformOrigin, '0 100%');
  s.scale(1.2); s.draw(() => {}); assert.equal(f.canvas.style.transform, 'none'); s.fit(844, 390, 1.2, 2.75); assert.equal(f.log.alloc, 1); s.fit(390, 844, 1.2, 2.75); assert.equal(f.log.alloc, 2, 'dönüşte bir kez'); s.fit(844, 390, 9, 1); assert.deepEqual(s.size.full, [844, 390], 'aygıtın kendi pikselinden çok olmaz');
});
test('tuval: devir yolunda resim show() ile görünür, atlanan resim bırakılır, bağlam olayları sayfadaki tuvale gelir', () => {
  const f = fakePage(); f.with(() => {
    const s = createStage({ canvas: f.canvas, handOver: true, doc: f.doc }); s.use(f.renderer); assert.equal(s.late, true); s.fit(844, 390, 1.2, 2); s.scale(0.6); s.draw(() => {}); assert.equal(f.canvas.style.transform, undefined, 'ölçek resimden önce değişmez'); s.show(); assert.match(f.canvas.style.transform, /^scale\(/); assert.equal(f.log.shown, 1); s.show(); assert.equal(f.log.shown, 1);
    s.draw(() => {}); s.draw(() => {}); assert.equal(f.log.closed, 1); assert.equal(s.works(() => {}), true); globalThis.Event ||= class { constructor(t) { this.type = t; } }; f.listeners.webglcontextlost({ preventDefault() {} }); assert.equal(f.log.event, 'webglcontextlost');
  });
  const g = fakePage({ noRenderer: true }); g.with(() => { const s = createStage({ canvas: g.canvas, handOver: true, doc: g.doc }); assert.equal(s.late, false, 'devir kurulamazsa doğrudan yola düşer'); assert.equal(s.works(() => {}), true); }); const b = fakePage({ blank: true }); b.with(() => { const s = createStage({ canvas: b.canvas, handOver: true, doc: b.doc }); s.use(b.renderer); s.fit(844, 390, 1, 2); assert.equal(s.works(() => {}), false, 'boş gelen resim anlaşılır'); });
});
test('duran resim: karolar bütün resmi bir kez örter, tuval yeniden ayrılmaz, sıradaki kare onu kaldırır', () => {
  for (const [w, h, bw, bh] of [[2400, 1080, 1632, 735], [2560, 1440, 2560, 1440], [2560, 1440, 700, 1100]]) {
    const T = tiles(w, h, bw, bh); assert.ok(T.w <= bw && T.h <= bh && T.nx * T.w >= w && T.ny * T.h >= h); const c = new PerspectiveCamera(50, w / h, 0.1, 100), at = new Vector3(0.7, -0.4, -5), full = at.clone().applyMatrix4(c.projectionMatrix), X = (full.x + 1) / 2 * w, Y = (1 - full.y) / 2 * h, keep = c.projectionMatrix.clone();
    const i = Math.floor(X / T.w), j = Math.floor(Y / T.h); aim(c, T, i, j, [0.25, -0.5], w, h); const q = at.clone().applyMatrix4(c.projectionMatrix); near((q.x + 1) / 2 * T.w + i * T.w, X + 0.25, 1e-6); near((1 - q.y) / 2 * T.h + j * T.h, Y - 0.5, 1e-6, 'aynı nokta aynı piksele düşer'); assert.ok(!keep.equals(c.projectionMatrix));
  }
  const f = fakePage(), s = createStage({ canvas: f.canvas, doc: f.doc }), c = new PerspectiveCamera(50, 2, 0.1, 100), keep = c.projectionMatrix.clone(); s.use(f.renderer); s.fit(844, 390, 1.2, 2.75); s.draw(() => {}); const boy = f.log.alloc; let n = 0, k = 0; globalThis.devicePixelRatio = 2.75;
  try { while (s.sharpen(c, () => { n++; })) assert.ok(++k < 99); } finally { delete globalThis.devicePixelRatio; } assert.equal(n, 1 + 4 * 4, 'o anki resim, sonra dört karo dört kat'); assert.equal(s.sharpen(c, () => { n++; }), false); assert.equal(n, 17, 'biten resim bir daha çizilmez'); assert.ok(keep.equals(c.projectionMatrix)); assert.equal(f.log.alloc, boy); assert.equal(f.log.covers, 1); s.draw(() => {}); assert.equal(f.log.covers, 0);
  assert.equal(s.photo(2560, 1440, () => { n++; }, c, 2).width, 2560); assert.equal(n, 17 + 8); assert.equal(f.log.alloc, boy);
});
test('sakin yerler: güçlü kartta başlık ekranın kendi piksellerine çıkar, sürüşe eski netliğiyle dönülür; zayıfı da zorlamaz', () => {
  const cpu = { oyun: 3, cizim: 3, sayfa: 1 }, own = () => 2.6; let n = 0; const p = createPacer({ hz: 60, cap: () => 1.2, own, apply: () => n++ }); p.boot({ F: 2, B: 2, cpu }); const mp = p.mp, top = p.top; p.scene('title'); assert.equal(p.mp, 2.6); p.scene('still'); p.scene('title'); assert.equal(n, 2); p.scene('ride'); assert.deepEqual([p.mp, p.top], [mp, top]); p.scene('lens'); assert.equal(p.mp, 2.6);
  const z = createPacer({ hz: 60, cap: () => 1.2, own }); z.boot({ F: 1.5, B: 18, cpu }); const t = z.mp; z.scene('title'); assert.ok(z.mp >= t && 1.5 + 18 * z.mp < 0.9 * z.every, 'zayıf kart başlıkta da yetişir'); z.scene('ride'); assert.equal(z.mp, t);
  assert.ok(p.grain(3.7) === 4 && createPacer({}).grain(12) < 4);
});
test('devir yolu: yalnız bir resmin birkaç tazeleme kalabileceği telefonda, yalnız Chromium', () => {
  const T = { 'Adreno (TM) 610': 0, 'ANGLE (Qualcomm, Adreno (TM) 619, OpenGL ES 3.2)': 1, 'Adreno (TM) 702': 0, 'Adreno (TM) 740': 1, 'Mali-G57': 0, 'Mali-G57 MC2': 1, 'Mali-G57 MC1': 0, 'Mali-G52 MC2': 0, 'Mali-G68 MC4': 1, 'Mali-G76': 1, 'Mali-G310': 0, 'Mali-G610 MC6': 1, 'Immortalis-G720': 1, 'ANGLE (Samsung Xclipse 920) on Vulkan': 1, 'PowerVR Rogue GE8320': 0, '': 0 }; for (const n in T) assert.equal(+steady60(n), T[n], n);
  assert.equal(needsHandOver({ touch: true, sure: true, hz: 60 }), false); assert.equal(needsHandOver({ touch: true, sure: true, hz: 90 }), true); assert.equal(needsHandOver({ touch: true, sure: false, hz: 60 }), true); assert.equal(needsHandOver({ touch: true, sure: true, hz: 60, every: 33.3 }), true, 'geçen sürüş 30da bitti'); assert.equal(needsHandOver({ touch: false, sure: false, hz: 144 }), false, 'masaüstü');
  assert.equal(canHandOver({ userAgent: 'Mozilla/5.0 (iPhone) Version/17 Safari/604' }), false); assert.equal(smoothEdges('Adreno (TM) 506'), false); assert.equal(smoothEdges('Adreno (TM) 610'), true); assert.equal(smoothEdges('Mali-G52'), true);
});

/** Sahte depo. */
const disk = (closed = false) => { const m = {}; return { m, getItem: k => m[k] ?? null, setItem(k, v) { if (closed) throw new Error('kapalı'); m[k] = v; } }; };
test('telefonun belleği: ikinci açılış ilkinin öğrendikleriyle başlar; yarım kalan devir denemesi iki kezden sonra bırakılır', async () => {
  const f = fakePage(), store = disk(), nav = globalThis.navigator, ua = { userAgent: 'Mozilla/5.0 (Linux; Android 13) Chrome/120.0 Mobile Safari/537.36' }; Object.defineProperty(globalThis, 'navigator', { value: ua, configurable: true });
  const keep = [globalThis.OffscreenCanvas, globalThis.ImageBitmapRenderingContext, globalThis.document]; f.with(() => { keep.push(globalThis.OffscreenCanvas, globalThis.ImageBitmapRenderingContext); }); [globalThis.OffscreenCanvas, globalThis.ImageBitmapRenderingContext] = keep.slice(3); globalThis.document = f.doc;
  try {
    let asked = 0; const open = (more = {}) => openPhone({ canvas: f.canvas, quality: { gpu: 'Mali-G52', level: 'low' }, query: new URLSearchParams(''), touch: true, version: '3', store, measure: async () => { asked++; return 90; }, ...more }), pacer = { state: { hz: 90 }, every: 33.33, memo: { E: 22.2, wait: 3, tries: 1 } };
    const a = await open(); assert.equal(a.stage.late, true); assert.equal(a.memo, null); assert.equal(asked, 1); a.opened(); a.save(pacer, 'Mali-G52'); const b = await open(); assert.equal(asked, 1, 'ekranın hızı bilinirken yeniden beklenmez'); assert.equal(b.hz, 90); assert.deepEqual(b.memo, pacer.memo); assert.equal((await open({ version: '4' })).memo, null, 'yeni sürümde ölçüler eskir');
    assert.equal((await open()).stage.late, false, 'başlığa varamayan iki açılıştan sonra doğrudan yol'); const s2 = disk(); assert.equal((await open({ store: s2 })).flat(), true); assert.equal((await open({ store: s2 })).stage.late, false); assert.equal((await open({ store: disk(true) })).flat(), false, 'depo kapalıysa sayfa boşuna yenilenmez');
    const t = await open({ query: new URLSearchParams('q=mid'), store: disk() }); assert.equal(t.tools, true); assert.equal(t.stage.late, false); assert.equal((await open({ query: new URLSearchParams('q=mid&resim=1'), store: disk() })).stage.late, true);
  } finally { [globalThis.OffscreenCanvas, globalThis.ImageBitmapRenderingContext, globalThis.document] = keep; Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true }); }
  assert.deepEqual(readPhone({ getItem: () => '{bozuk' }), {}); assert.deepEqual(readPhone({ getItem: () => '{"v":99}' }), {}); assert.equal(writePhone({ hz: 60 }, disk(true)), false);
});

test('ekran kartı tablosu', () => {
  const T = { 'Adreno (TM) 610': 'mid', 'ANGLE (Qualcomm, Adreno (TM) 619, OpenGL ES 3.2)': 'mid', 'Adreno (TM) 506': 'low', 'Adreno (TM) 740': 'mid', 'Adreno (TM) 702': 'low', 'Mali-G57 MC2': 'mid', 'ANGLE (ARM, Mali-G52, OpenGL ES 3.2)': 'low', 'Mali-T830': 'low', 'Mali-G710': 'mid', 'Immortalis-G720': 'mid', 'PowerVR Rogue GE8320': 'low', 'PowerVR B-Series BXM-8-256': 'mid', 'ANGLE (Samsung Xclipse 920) on Vulkan': 'mid', 'Google SwiftShader': 'low', 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060)': 'high', 'Mali-G72': null, 'Bilinmeyen 9000': null };
  for (const n in T) assert.equal(gpuLevel(n), T[n], n);
});
test('açılış kademesi: telefon kendiliğinden high açılmaz, ölçü saklanır, elle seçim ezilmez', () => {
  assert.equal(chooseLevel({ touch: true, name: 'Apple GPU' }), 'mid'); assert.equal(chooseLevel({ touch: true, name: 'Adreno (TM) 610', memory: 2 }), 'low'); assert.equal(chooseLevel({ name: 'NVIDIA GeForce RTX 3060' }), 'high'); assert.equal(chooseLevel({ touch: true, name: 'X', score: 900 }), 'mid'); assert.equal(chooseLevel({ touch: true, name: 'X', score: 90 }), 'low');
  let kept = null, asked = 0; const probe = name => ({ needScore }) => { const s = needScore(name); if (s) asked++; return { name, score: s ? 900 : null }; }, save = (level, key) => { kept = { level, key }; };
  assert.equal(pickQuality('auto', { touch: true, save, probe: probe('Mali-G72') }).level, 'mid'); assert.equal(asked, 1); assert.equal(pickQuality('auto', { touch: true, memo: kept, save, probe: probe('Mali-G72') }).level, 'mid'); assert.equal(asked, 1, 'aynı kart yeniden ölçüldü');
  const j = judge('mid', { time: 200, weak: 150, strong: 0 }, kept.key); assert.equal(j.level, 'low'); assert.equal(pickQuality('auto', { touch: true, memo: j, save, probe: probe('Mali-G72') }).level, 'low'); assert.equal(judge('low', { time: 900, weak: 0, strong: 890 }, j.key), null, 'iki kademe arasında gidip gelir');
  assert.equal(judge('low', { time: 900, weak: 0, strong: 890 }, 'v2|x').level, 'mid'); assert.equal(judge('mid', { time: 30, weak: 30, strong: 0 }, 'v2|x'), null); const top = pickQuality('high', { touch: true }), plain = pickQuality('mid', { touch: true }); assert.deepEqual([top.level, top.rich, top.name, pathOf('high')], ['mid', true, 'high', 'mid'], 'en yüksek ayar telefon yolundan çizer'); assert.ok(top.px > plain.px && !plain.rich);
});
test('sayfanın başındaki okuma (erken.js) oyunla aynı kademeyi seçer; ölçü gerekiyorsa bilemez', () => {
  const memos = [null, { level: 'low', key: 'v2|Mali-G72-' }, { level: 'mid', key: 'v2|Mali-G72' }, { level: 'mid', key: 'v2|Adreno (TM) 610+' }, { level: 'yok', key: 'v2|Mali-G72' }], G = globalThis; let sure = 0;
  for (const set of ['auto', undefined, 'low', 'mid', 'high']) for (const memo of memos) for (const card of ['Mali-G72', 'Adreno (TM) 610', 'Adreno (TM) 740', 'Apple GPU', 'Bilinmeyen', '']) {
    const early = knownLevel(set, memo, card, true); let asked = false; const real = pickQuality(set, { touch: true, memo, probe: ({ needScore }) => ({ name: card, score: (asked = needScore(card)) ? 900 : null }) }).level;
    if (early) { sure++; assert.equal(pathOf(early), real, `${set} ${JSON.stringify(memo)} ${card}`); } assert.equal(!early, asked, `${set} ${JSON.stringify(memo)} ${card}`);
  }
  assert.ok(sure > 100); assert.equal(knownLevel('auto', null, 'Mali-G72', true), null); G.__kart = 'Adreno (TM) 740'; try { assert.deepEqual(probeGpu({ doc: null }), { name: 'Adreno (TM) 740', score: null }, 'ön denetimin okuduğu ad yeter, bağlam açılmaz'); } finally { delete G.__kart; }
});
test('piksel sınırları: telefonda en çok 1,2 milyon ve ekranın kendisi; en az kısa kenar 360', () => {
  const q = { px: 1.2e6, dpr: 3 }; near(mostPixels(q, q.px, 844, 390, 2.75), 1.2, 1e-9); near(mostPixels(q, q.px, 844, 390, 1), 0.329, 0.001); near(mostPixels(q, 1.8e6, 844, 390, 2.75), 1.8, 1e-9); const low = leastPixels(1.2, 844, 390); assert.ok(low >= 0.3 && low < 0.31); near(leastPixels(0.2, 844, 390), 0.2, 1e-9); near(leastPixels(1.2, 960, 400), 0.1296 * 2.4, 1e-6, 'uzun ekranda kısa kenar 360 kalır');
  assert.equal(ridePixels(1.2e6, { F: 2, B: 9.4 }), 1.2e6, 'zayıf kartta sınır oynamaz'); near(ridePixels(1.2e6, { F: 2, B: 3.8 }) / 1e6, 1.97, 0.01); assert.equal(ridePixels(1.2e6, { F: 1.9, B: 1.2 }), 2.6e6, 'güçlü kart ekranın kendisini çizer'); assert.equal(ridePixels(1.2e6, { F: 3, B: -2 }), 1.2e6, 'saçma ölçü'); assert.equal(ridePixels(6e6, null), 6e6); assert.deepEqual([2, 3, 8].map(m => roomPixels(1.2e6, m)), [1.5e6, 2.2e6, 3e6]); assert.equal(roomPixels(6e6, 8), 6e6);
});

test('akıcılık kaydı: kare hızı ve en uzun duraksama son bir iki dakikayı anlatır, uygulama değiştirmek sayılmaz', () => {
  const f = createFlow(60); assert.equal(f.report(), null); for (let i = 0; i < 300; i++) f.add(1 / 60); assert.equal(f.report(), null, 'kısa sürüşte konuşmaz');
  f.add(0.4); f.add(5); f.add(0); f.add(NaN); for (let i = 0; i < 600; i++) f.add(1 / 60); let r = f.report(); assert.ok(Math.abs(r.fps - 58.4) < 0.5, `${r.fps}`); assert.equal(r.worst, 0.4); assert.equal(r.stalls, 1);
  for (let i = 0; i < 60 * 125; i++) f.add(1 / 60); r = f.report(); assert.ok(r.worst < 0.02 && r.stalls === 0 && r.seconds < 122, 'eski takılma unutulur');
});
test('oyunun tuvali yalnız stage.js boylanır, çizimin hemen önünde: sonradan değişen boy ekranı bir kare karartır', () => {
  const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'); assert.equal(src.match(/renderer\.(setSize|setPixelRatio|setDrawingBufferSize|setViewport)\(/g), null, 'main.js çizim boyuna dokunuyor'); assert.match(src, /const size = \(\) => \{ if \(!sized\) \{ sized = true; stage\.fit\(innerWidth, innerHeight, pacer\.top\); stage\.scale\(pacer\.mp\); \} \};/);
  assert.match(src, /function draw\(\) \{ if \(!paint\) \{[^}]*return false; \} size\(\); stage\.draw\(paint\);/); assert.equal(src.match(/stage\.draw\(/g).length, 1, 'ekrana tek yerden çizilir');
});

test('film çekilirken: telefon hız düşürebilir ama bunu öğrenmez, film bitince önceki kararına döner', () => {
  const kur = () => { const p = createPacer({ now: () => 0, detail: () => {} }); p.boot({ F: 2, B: 6, cpu: { oyun: 3, cizim: 3, sayfa: 1 } }); return p; }; let t = 1000;
  const sur = (p, sn, ms) => { for (let i = 0; i < sn * 60; i++) { t += 1000 / 60; if (p.tick(t) & DRAW) { p.spent('oyun', ms); p.spent('cizim', ms); } } };
  const a = kur(); sur(a, 25, 3); const once = [a.step, a.detail, a.memo.cpu.oyun]; a.film(true); const agir = a.tally.time; sur(a, 40, 12); assert.ok(a.step > once[0], 'ağır film hızı indirir'); assert.equal(a.tally.time, agir); assert.equal(a.memo.E, 0, 'bir dahaki açılışa kalmaz'); assert.equal(a.memo.cpu.oyun, once[2]);
  a.film(false); assert.deepEqual([a.step, a.detail], once.slice(0, 2)); sur(a, 20, 3); assert.equal(a.step, once[0]); assert.ok(a.tally.time > agir);
  const b = kur(); sur(b, 25, 3); sur(b, 40, 12); assert.ok(b.memo.E > 0, 'filmsiz yavaşlık öğrenilir');
});

test('yüksek ayar bulanıklaşmaz: telefon yetişemezse netlik değil kare hızı iner', () => {
  const cpu = { oyun: 4, cizim: 4, sayfa: 2 }, q = LEVELS.high;
  for (const [F, B] of [[2.5, 16], [2, 9], [1.6, 6], [1, 3]]) for (const hz of [60, 90, 120]) {
    const o = { F, B, cpu, P: 1000 / hz, steps: stepsFor(hz), late: true, cap: q.px / 1e6, floor: q.least, want: q.want, heat: 0.3 }, r = plan(o); assert.ok(r.mp >= q.least, `${F}/${B} ${hz} Hz: ${r.mp}`);
    assert.ok(r.mp >= plan({ ...o, cap: LEVELS.mid.px / 1e6, floor: LEVELS.mid.least, want: LEVELS.mid.want }).mp - 1e-9, 'yüksek, ortadan bulanık olamaz');
  }
});
