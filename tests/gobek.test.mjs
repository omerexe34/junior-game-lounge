// Arka göbek: her göbeğin vuruş sıklığı, Oniks'in ve pedalın sessizliği, kavrama, eski kayıt, telefondaki yük. Tarayıcısız: kaynakları ve düzeyleri yazan sahte bir ses bağlamı.
import test from 'node:test'; import assert from 'node:assert/strict';
import { BANDS, HZ as SR, TURN, createHub, hubBody, hubGrains, hubLoop, rateOf, ringModes } from '../src/audio/hub.js'; import { createRide } from '../src/audio/ride.js';
import { DEFAULT_LOADOUT, ITEMS, byId, choices, worn } from '../src/data/catalog.js'; import { createStore } from '../src/game/store.js'; import { createBus } from '../src/core/events.js'; import { loadoutOf, wearOf } from '../src/net/wear.js';
const hubs = [...new Map(ITEMS.filter(i => i.slot === 'hub' && i.voice).map(i => [i.name, i])).values()], loud = hubs.filter(i => i.voice.pts);
function lab() {
  const ctx = { currentTime: 0, made: 0, live: new Set(), shots: 0 }, param = () => ({ value: 0, setTargetAtTime(v) { this.value = v; }, setValueAtTime(v) { this.value = v; }, cancelScheduledValues() {}, exponentialRampToValueAtTime() {} }), node = () => { ctx.made++; return { gain: param(), frequency: param(), Q: param(), detune: param(), playbackRate: param(), connect() {}, disconnect() {}, start() {}, stop() {} }; };
  ctx.createGain = ctx.createBiquadFilter = ctx.createOscillator = ctx.createConvolver = node; ctx.createBuffer = (c, n, r) => ({ length: n, duration: n / r, copyToChannel() {} });
  ctx.createBufferSource = () => { const s = node(); s.start = () => { if (s.loop) ctx.live.add(s); else ctx.shots++; }; s.stop = () => ctx.live.delete(s); return s; };
  const M = { ctx, send: node(), bus: { ride: node(), fx: node(), ui: node() }, node, dip() {}, tone: build => { let on = false; return { set(g) { if (g && !on) { on = true; build(node()); } } }; }, saz: () => null, hit() {}, loop: () => ({ out: node(), set() {} }) }; return { ctx, M };
}
/** v (m/s) hızının döngüsü. */
const nth = v => BANDS.findIndex(b => Math.abs(b / v - 1) < 0.02);
/** Darbeler: enerjinin birden yükseldiği yerler. */
function onsets(d) { let n = 0, e = 0, quiet = 99; const top = d.reduce((m, x) => Math.max(m, Math.abs(x)), 0); for (const x of d) { e = Math.abs(x) > top * 0.2 ? 1 : 0; if (e && quiet > SR * 0.004) n++; quiet = e ? 0 : quiet + 1; } return n; }
/** Döngünün en güçlü yinelenme sıklığı, beklenen değerin çevresinde: aynı fazda toplanan enerji. */
function phase(d, f) { let a = 0, b = 0, s = 0; for (let i = 0; i < d.length; i++) { const e = d[i] * d[i], w = 2 * Math.PI * f * i / SR; a += e * Math.cos(w); b += e * Math.sin(w); s += e; } return Math.hypot(a, b) / s; }
test('vuruş sıklığı = teker hızı × diş: yavaşta sayılır, hızlıda gerçek perdededir', () => {
  assert.ok(hubs.length >= 11); for (const { name, voice } of loud) {
    const d = hubLoop(voice, nth(0.5)), want = d.length / SR * rateOf(voice, 0.5); if (voice.pts <= 72) assert.ok(Math.abs(onsets(d) - want) <= 1.01, `${name} ${onsets(d)} / ${want.toFixed(1)}`);
    for (const b of [nth(4), nth(8)]) { const f = rateOf(voice, BANDS[b]), l = hubLoop(voice, b), k = l.length / SR, near = [0.94, 1.06].map(m => phase(l, Math.round(f * m * k) / k)); assert.ok(phase(l, f) > 3 * Math.max(...near), `${name} ${f.toFixed(0)} Hz ${phase(l, f).toFixed(2)}`); assert.ok(l.every(Number.isFinite)); }
  }
});
test('döngü hangi hızda çalarsa çalsın saniyedeki vuruş doğrudur, kovanın süzgeçleri yerinde kalır', () => {
  for (const it of loud) { const { ctx, M } = lab(), H = createHub(ctx, M.bus.ride); H.use(it); for (const v of [0.4, 1.39, 3, 4.17, 6.2, 8.33, 13.9, 21]) { for (let i = 0; i < 3; i++) H.set(v, 0.5); assert.ok(Math.abs(H.rate / (it.voice.pts * v / TURN) - 1) < 0.01, `${it.name} ${v}`); } assert.equal(ctx.live.size, 1); }
});
test('Oniks susar; pedal çevrilirken göbek susar, kavrarken bir kez vurur; havada yerdekinden belirgindir', () => {
  const run = id => { const { ctx, M } = lab(), R = createRide(M, () => byId.firtina, { hub: () => byId[id] }); return { ctx, go(o, sec = 1) { const P = { mode: 'ride', pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 8 }, speed: 8, grounded: true, airborne: false, mat: 'asphalt', brake: 0, pedaling: false, crank: 0, ...o }; for (let i = 0; i < sec * 60; i++) { ctx.currentTime += 1 / 60; R.update(1 / 60, P, true); } } }; };
  const s = run('hu_oniks'); s.go({}); s.go({ pedaling: true }); s.go({ airborne: true, grounded: false }); assert.equal(s.ctx.live.size + s.ctx.shots, 0);
  const a = run('hu_faith4_siyah'); a.go({}); assert.equal(a.ctx.live.size, 1); a.go({ pedaling: true }); assert.equal(a.ctx.live.size, 0); assert.equal(a.ctx.shots, 1); a.go({ airborne: true, grounded: false }); assert.equal(a.ctx.live.size, 1);
});
test('pedal basılı kalsa da bacakların durduğu yerde göbek öter; kısa duraklamanın kavraması hafiftir', () => {
  const { ctx, M } = lab(), hits = [], gain = ctx.createGain; const R = createRide(M, () => byId.firtina, { hub: () => byId.hu_faith4_siyah }), P = { mode: 'ride', pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 8 }, speed: 8, grounded: true, airborne: false, mat: 'stone', brake: 0, pedaling: true, crank: 0, pitch: 0, manual: 0, stair: { k: 0 } };
  ctx.createGain = () => { const g = gain(); hits.push(g); return g; }; const go = (o, sec) => { Object.assign(P, o); hits.length = 0; for (let i = 0; i < sec * 60; i++) { ctx.currentTime += 1 / 60; if (P.pedaling) P.crank += 8 / 60; R.update(1 / 60, P, true); } };
  go({}, 1); assert.equal(ctx.live.size, 0); for (const o of [{ stair: { k: 1 }, onStairs: true }, { pitch: -0.3 }, { manual: 0.5 }]) { go(o, 0.5); assert.equal(ctx.live.size, 1, JSON.stringify(o)); go({ stair: { k: 0 }, onStairs: false, pitch: 0, manual: 0 }, 1); assert.equal(ctx.live.size, 0); }
  const hit = sec => { go({ pedaling: false }, sec); const n = ctx.shots; go({ pedaling: true }, 1); return ctx.shots > n ? hits[0].gain.value : 0; }; const [tap, short, long] = [0.1, 0.3, 1.2].map(hit); assert.equal(tap, 0); assert.ok(short > 0 && short < 0.35 * long, `${short} ${long}`);
});
test('garajda renk değiştirmek döngüleri yeniden kurmaz', () => {
  const { ctx, M } = lab(); let n = 0; const make = ctx.createBuffer; ctx.createBuffer = (...a) => (n++, make(...a)); const H = createHub(ctx, M.bus.ui); H.use(byId.hu_hydro_siyah); assert.equal(n, BANDS.length + 2); H.use(byId.hu_hydro_mor); H.set(8, 0.5); assert.equal(n, BANDS.length + 3, 'yalnız gövde yenidir'); H.use(byId.hu_hydro_siyah); assert.equal(n, BANDS.length + 3); assert.equal(ctx.live.size, 1);
});
test('her bisikletin fabrika göbeği vardır, seçilebilir; eski kayıt ve eski sürüm göbeksiz de açılır', () => {
  for (const b of ITEMS.filter(i => i.slot === 'bike')) { const w = worn({ ...DEFAULT_LOADOUT, bike: b.id }, 'hub'); assert.ok(w.voice, b.id); assert.ok(choices(b, 'hub').length > 20); }
  const old = { v: 3, money: 900, owned: ['marti', 'firtina'], loadout: { ...DEFAULT_LOADOUT, bike: 'firtina' }, builds: {}, settings: { sound: 0.4 } }; delete old.loadout.hub; const m = {}, mem = { getItem: k => m[k] ?? null, setItem(k, v) { m[k] = v; }, removeItem(k) { delete m[k]; } }; const s0 = createStore(createBus(), { storage: mem }); s0.save(); const key = Object.keys(m)[0]; m[key] = JSON.stringify({ ...JSON.parse(m[key]), ...old });
  const s = createStore(createBus(), { storage: mem }), d = s.data; assert.equal(d.loadout.bike, 'firtina'); assert.equal(d.loadout.hub, 'hu_orj'); assert.equal(d.settings.hub, 1); assert.equal(worn(d.loadout, 'hub').id, 'hu_dt54'); assert.equal(s.setting('hub', 9), 1.5);
  assert.equal(wearOf({ loadout: { ...DEFAULT_LOADOUT, hub: 'hu_oniks' } }).hub, 'hu_oniks'); assert.equal(loadoutOf({ bike: 'ida' }).hub, 'hu_orj');
});
test('yük: göbeğin bütün döngüleri 3 MB altında, kurulması 60 ms altında, sürerken yeni düğüm açılmaz', () => {
  for (const it of loud) { let n = 0; for (let b = 0; b < BANDS.length; b++) n += hubLoop(it.voice, b).length; assert.ok(n * 4 < 3e6, `${it.name} ${n * 4}`); }
  for (let b = 0; b < BANDS.length; b++) hubLoop(loud[0].voice, b); const t = process.cpuUsage(); for (const it of loud) for (let b = 0; b < BANDS.length; b++) hubLoop(it.voice, b); const ms = process.cpuUsage(t).user / 1000 / loud.length; assert.ok(ms < 60, `${ms.toFixed(1)} ms`); // işlemci süresi: bilgisayar meşgulken de doğru ölçülür
  const { ctx, M } = lab(), H = createHub(ctx, M.bus.ride); H.use(loud[0]); H.set(8, 0.5); const n = ctx.made; for (let i = 0; i < 600; i++) H.set(8 + Math.sin(i / 40) * 1.5, 0.5); assert.equal(ctx.made, n);
});

/** Gücün 48 bölmeli tayfı (dB değil), 4096'lık pencerelerin ortalaması; A ağırlıklı. */
function spectrum(d) {
  const N = 4096, P = new Float64Array(N / 2), re = new Float64Array(N), im = new Float64Array(N); for (let o = 0; o + N <= d.length; o += N / 2) {
    for (let i = 0; i < N; i++) { let j = 0; for (let b = 1, k = i; b < N; b <<= 1, k >>= 1) j = j << 1 | k & 1; re[j] = d[o + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); im[j] = 0; }
    for (let m = 2; m <= N; m *= 2) for (let k = 0; k < m / 2; k++) { const c = Math.cos(2 * Math.PI * k / m), s = -Math.sin(2 * Math.PI * k / m); for (let i = k; i < N; i += m) { const j = i + m / 2, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y; } }
    for (let i = 1; i < N / 2; i++) { const f = (i * SR / N) ** 2, a = 148693636 * f * f / ((f + 424.36) * Math.sqrt((f + 11599.29) * (f + 544496.41)) * (f + 148693636)) * 1.2589; P[i] += (re[i] ** 2 + im[i] ** 2) * a * a; }
  } return (a, z) => { let s = 0; for (let i = Math.round(a * N / SR); i < Math.min(N / 2, z * N / SR); i++) s += P[i]; return s; };
}
const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 9973; return h; }, sound = (it, b) => { const x = hubLoop(it.voice, b), h = hubBody(it.voice, SR, hash(it.id), hash(it.voice.root || it.id)), n = Math.min(x.length, SR * 0.5) | 0, y = new Float32Array(n); for (let i = 0; i < n; i++) if (Math.abs(x[i]) > 1e-6) for (let j = 0; j < h.length && i + j < n; j++) y[i + j] += x[i] * h[j]; return y; };
test('kulağı yormaz: hiçbir göbeğin gücü 3-5 kHz arasında toplanmaz; telefon hoparlörünün çaldığı yerdedir, tizi kısıktır', () => {
  for (const it of loud) for (const b of [nth(2), nth(8)]) { const { name } = it, P = spectrum(sound(it, b)), all = P(20, 24000); assert.ok(P(3000, 5000) / all < 0.34, `${name} ${b} sert ${(P(3000, 5000) / all).toFixed(2)}`); assert.ok(P(900, 9000) / all > 0.7, `${name} ${b} hoparlör ${(P(900, 9000) / all).toFixed(2)}`); assert.ok(P(12500, 24000) / all < 0.05, name + ' tiz'); }
});
test('yürüyüş hızında da aynı birkaç vuruş dönüp durmaz: her döngü en az bir tam tur ya da 38 vuruştur', () => {
  for (const { name, voice } of loud) for (let b = 0; b < BANDS.length; b++) { const n = Math.round(hubLoop(voice, b).length / SR * rateOf(voice, BANDS[b])); assert.ok(n >= Math.min(38, voice.pts), `${name} ${BANDS[b]} m/s ${n} vuruş`); }
});
test('makineli tüfek değildir: göbek başına en az 16 ayrı tane vardır, art arda gelen vuruşlar birbirinin aynı değildir; yavaşta vuruşlar tek tek ayrılır', () => {
  const like = (a, b) => { let s = 0, p = 0, q = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) { s += a[i] * b[i]; p += a[i] ** 2; q += b[i] ** 2; } return s / Math.sqrt(p * q); };
  for (const { name, voice } of loud) { const g = hubGrains(voice); assert.ok(g.length >= 16); for (let i = 1; i < g.length; i++) assert.ok(like(g[i], g[i - 1]) < 0.995, `${name} ${i}`); }
  for (const it of loud.filter(i => i.voice.pts <= 54)) { const { name, voice } = it, y = sound(it, nth(2)), T = SR / rateOf(voice, 2), n = Math.floor(y.length / T) - 1, q = []; for (let k = 1; k < n; k++) q.push(y.subarray(Math.round(k * T), Math.round((k + 1) * T))); let m = 0; for (let k = 1; k < q.length; k++) m += like(q[k], q[k - 1]) / (q.length - 1); assert.ok(m < 0.93, `${name} benzerlik ${m.toFixed(2)}`); let pk = 0, e = 0; for (const x of y) { pk = Math.max(pk, Math.abs(x)); e += x * x; } assert.ok(pk / Math.sqrt(e / y.length) > 6, name + ' vuruşlar birbirine karışmış'); }
});
test('29 göbeğin her biri ayrıdır: tınıları ölçüden gelir, aynı modelin renkleri de az farklı çınlar', () => {
  const list = ITEMS.filter(i => i.slot === 'hub' && i.voice?.pts), seen = new Set(), made = [], { ctx, M: mix } = lab(); assert.equal(list.length, 28, 'Oniks sessizdir'); ctx.sampleRate = 32000; ctx.createBuffer = (c, n, r) => ({ length: n, duration: n / r, copyToChannel(d) { if (n === Math.round(32000 * 0.045)) made.push(d); } }); const H = createHub(ctx, mix.bus.ui, { whole: false });
  for (const it of list) H.use(it); assert.equal(made.length, list.length); for (const d of made) { assert.ok(d.every(Number.isFinite)); seen.add(d[7].toFixed(5) + d[40].toFixed(5)); } assert.equal(seen.size, list.length); assert.ok(Math.abs(ringModes(25, 3, 5090)[0] / 2258 - 1) < 0.01);
});
test('döngü değişirken ritim kaymaz: hız ses motorundaki gibi kayarak değişse de yeni döngü iki dişin arasında kalınan yerden başlar; pedalda hemen susar', () => {
  const { ctx, M } = lab(), starts = [], mk = ctx.createBufferSource; let now = 0, goal = 0; ctx.createBufferSource = () => { const s = mk(), go = s.start, r = s.playbackRate; Object.defineProperty(r, 'value', { set(v) { now = goal = v; }, get: () => now }); r.setTargetAtTime = v => { goal = v; }; s.start = (t, o) => { starts.push(o); go(); }; return s; }; const taus = [], gain = ctx.createGain; ctx.createGain = () => { const g = gain(), set = g.gain.setTargetAtTime; g.gain.setTargetAtTime = function (v, t, tau) { taus.push([v, tau]); set.call(this, v); }; return g; };
  const it = loud.find(i => i.voice.pts === 18), H = createHub(ctx, M.bus.ride); H.use(it); let beat = 0, v = 2.0, n = 0, band = nth(2); H.set(v, 0.5); for (let i = 0; i < 400; i++) { for (let k = 0; k < 250; k++) { now += (goal - now) * (1 - Math.exp(-1e-4 / 0.025)); beat += now * rateOf(it.voice, BANDS[band]) * 1e-4; } ctx.currentTime += 0.025; v *= 1.004; H.set(v, 0.5); if (starts.length > n + 1) { n++; band++; const at = starts[n] * rateOf(it.voice, BANDS[band]), d = Math.abs(at % 1 - beat % 1); assert.ok(Math.min(d, 1 - d) < 0.02, `${at} ${beat}`); } } assert.ok(n >= 3);
  taus.length = 0; H.set(0, 0); assert.ok(taus.some(([v, tau]) => v === 0 && tau <= 0.01));
});
test('dar sokakta ve köprü altında göbek yankılanır, açıkta neredeyse hiç', () => {
  const { ctx, M } = lab(), gain = ctx.createGain, wet = []; ctx.createGain = () => { const g = gain(); g.connect = to => { if (to === M.send) wet.push(g); }; return g; }; const R = createRide(M, () => byId.firtina, { hub: () => byId.hu_faith4_siyah }), P = { mode: 'ride', pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 8 }, speed: 8, grounded: true, airborne: false, mat: 'asphalt', brake: 0, pedaling: false, crank: 0 }, at = (wall, roof) => { for (let i = 0; i < 5; i++) { ctx.currentTime += 0.03; R.update(0.03, P, true, wall, 1, 0, roof); } return wet[0].gain.value; };
  assert.equal(wet.length, 1); const free = at(0, 0), alley = at(1, 0), arch = at(0, 1); assert.ok(free < 0.08 && alley > 4 * free && arch > 4 * free, [free, alley, arch].join());
});

// Ses motorunun taklidi: döngü 48 kHz'den bağlamın hızına doğrusal ara değerle çalınır; gövde ve alçak geçiren tayfta çarpılır. Telefon 32, bilgisayar 48 kHz.
const hubItems = ITEMS.filter(i => i.slot === 'hub' && i.voice?.pts), N = 4096, db = x => 10 * Math.log10(x);
function fft(re, im) { for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } } for (let m = 2; m <= N; m *= 2) for (let k = 0, h = m / 2; k < h; k++) { const c = Math.cos(2 * Math.PI * k / m), s = -Math.sin(2 * Math.PI * k / m); for (let i = k; i < N; i += m) { const j = i + h, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y; } } }
const loops = new Map(), dryLoop = (o, b, hz) => { const k = o.pts + '|' + o.top + '|' + b + '|' + hz; if (!loops.has(k)) loops.set(k, hubLoop(o, b, undefined, hubGrains(o, hz))); return loops.get(k); }, pick = v => { let b = 0; while (b < BANDS.length - 1 && v > BANDS[b] * 1.19) b++; return b; };
/** Kuru döngünün güç tayfı: v hızında, b döngüsünden; whole döngünün tam katı kadar (yoksa bir saniye). */
function dry(o, v, hz, b = pick(v), whole = 0) { const L = dryLoop(o, b, hz), r = v / BANDS[b], sec = whole ? N / 2 / hz + whole * L.length / SR / r : 1, step = r * SR / hz, P = new Float64Array(N / 2), re = new Float64Array(N), im = new Float64Array(N); let m = 0; for (let at = 0; at + N <= sec * hz; at += N / 2, m++) { for (let i = 0; i < N; i++) { const p = (at + i) * step % L.length, j = p | 0; re[i] = (L[j] + (L[(j + 1) % L.length] - L[j]) * (p - j)) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); im[i] = 0; } fft(re, im); for (let i = 1; i < N / 2; i++) P[i] += re[i] ** 2 + im[i] ** 2; } const g = r ** (2 * (o.ease ?? 0.55)) / m / (N / 2) ** 2; return P.map(x => x * g); }
const bodies = new Map(), body = (it, hz) => { const k = it.id + hz; if (!bodies.has(k)) { const re = new Float64Array(N), im = new Float64Array(N); hubBody(it.voice, hz, hash(it.id), hash(it.voice.root || it.id)).forEach((x, i) => { re[i] = x; }); fft(re, im); bodies.set(k, Float64Array.from({ length: N / 2 }, (_, i) => re[i] ** 2 + im[i] ** 2)); } return bodies.get(k); };
/** Duyulan: A ağırlıklı pay, düzey, en güçlü 80 Hz'lik şerit, üçte bir oktavlar. */
function hear(it, v, hz, D = dry(it.voice, v, hz)) {
  const H = body(it, hz), top = it.voice.top * (0.66 + 0.34 * Math.min(1, v / 11)), d = hz / N, P = D.map((x, i) => x * H[i] / (1 + (i * d / top) ** 4)), A = P.map((x, i) => { const f = (i * d) ** 2, a = 148693636 * f * f / ((f + 424.36) * Math.sqrt((f + 11599.29) * (f + 544496.41)) * (f + 148693636)) * 1.2589; return x * a * a; }), sum = (q, a, z) => { let s = 0; for (let i = Math.round(a / d); i < Math.min(N / 2, z / d); i++) s += q[i]; return s; }, all = sum(A, 20, hz / 2), w = Math.round(80 / d); let line = 0; for (let i = 0; i + w < N / 2; i++) { let s = 0; for (let j = 0; j < w; j++) s += A[i + j]; line = Math.max(line, s / all); }
  const oct = Array.from({ length: 12 }, (_, i) => 630 * 2 ** (i / 3)).map(c => db(sum(P, c / 1.122, c * 1.122))), mean = oct.reduce((a, b) => a + b) / 12; return { level: db(all), hard: sum(A, 3000, 5000) / all, line, oct: oct.map(x => x - mean) };
}
const apart = (a, b) => Math.sqrt(a.reduce((s, x, i) => s + (x - b[i]) ** 2, 0) / a.length), mean = q => q.reduce((a, b) => a + b) / q.length, tint = (it, hz, D) => { const q = [4, 6, 8, 10].map((v, i) => hear(it, v, hz, D[i]).oct); return q[0].map((_, i) => mean(q.map(o => o[i]))); };
test('her göbek, her renk, 2-15 m/s, telefonda ve bilgisayarda: 3-5 kHz kulağı yormaz, ses tek bir ıslığa dönüşmez', () => {
  for (const { voice } of loud) for (const hz of [32000, 48000]) for (let v = 2; v <= 15; v += v < 5 ? 1 : 0.5) { const D = dry(voice, v, hz); for (const it of hubItems.filter(i => i.voice === voice)) { const q = hear(it, v, hz, D); assert.ok(q.hard < 0.34, `${it.id} ${v} ${hz} sert ${q.hard.toFixed(2)}`); if (v >= 5) assert.ok(q.line < (v > 13 ? 0.46 : 0.4), `${it.id} ${v} ${hz} ıslık ${q.line.toFixed(2)}`); } }
});
test('hızlanırken düzey basamaksız artar: döngü geçişinde fark duyulmaz (en çok 1,1 dB; eskiden 3,7)', () => {
  for (const it of loud) for (let b = 0; b < BANDS.length - 1; b++) { const v = BANDS[b] * 2 ** 0.25, q = [b, b + 1].map(i => hear(it, v, 32000, dry(it.voice, v, 32000, i, 2)).level); assert.ok(Math.abs(q[0] - q[1]) < 1.1, `${it.id} ${v.toFixed(1)} m/s ${(q[1] - q[0]).toFixed(2)} dB`); }
});
test('göbek telefonda (32 kHz) bilgisayardaki gibidir; renk tınıyı az, gürlüğü hiç değiştirmez', () => {
  for (const { voice, name } of loud) {
    const mine = hubItems.filter(i => i.voice === voice), S = [32000, 48000].map(hz => [4, 6, 8, 10].map(v => dry(voice, v, hz))), T = tint(mine[0], 32000, S[0]), lev = (it, k) => mean([4, 6, 8, 10].map((v, i) => hear(it, v, k ? 48000 : 32000, S[k][i]).level));
    assert.ok(apart(T, tint(mine[0], 48000, S[1])) < 0.6, name + ' tını'); assert.ok(Math.abs(lev(mine[0], 0) - lev(mine[0], 1)) < 0.6, name + ' düzey'); for (const it of mine) { assert.ok(apart(T, tint(it, 32000, S[0])) < 1.4, `${it.id} ${apart(T, tint(it, 32000, S[0])).toFixed(2)}`); assert.ok(Math.abs(lev(it, 0) - lev(mine[0], 0)) < 0.5, it.id + ' gürlük'); }
  }
});
