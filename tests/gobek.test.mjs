// Arka göbek: her göbeğin vuruş sıklığı, Oniks'in ve pedalın sessizliği, kavrama, eski kayıt, telefondaki yük. Tarayıcısız: kaynakları ve düzeyleri yazan sahte bir ses bağlamı.
import test from 'node:test'; import assert from 'node:assert/strict';
import { BANDS, TURN, createHub, hubLoop, rateOf } from '../src/audio/hub.js'; import { SR } from '../src/audio/dsp.js'; import { createRide } from '../src/audio/ride.js';
import { DEFAULT_LOADOUT, ITEMS, byId, choices, worn } from '../src/data/catalog.js'; import { createStore } from '../src/game/store.js'; import { createBus } from '../src/core/events.js'; import { loadoutOf, wearOf } from '../src/net/wear.js';
const hubs = [...new Map(ITEMS.filter(i => i.slot === 'hub' && i.voice).map(i => [i.name, i])).values()], loud = hubs.filter(i => i.voice.pts);
function lab() {
  const ctx = { currentTime: 0, made: 0, live: new Set(), shots: 0 }, param = () => ({ value: 0, setTargetAtTime(v) { this.value = v; }, setValueAtTime(v) { this.value = v; }, cancelScheduledValues() {}, exponentialRampToValueAtTime() {} }), node = () => { ctx.made++; return { gain: param(), frequency: param(), Q: param(), detune: param(), playbackRate: param(), connect() {}, disconnect() {}, start() {}, stop() {} }; };
  ctx.createGain = ctx.createBiquadFilter = ctx.createOscillator = node; ctx.createBuffer = (c, n, r) => ({ length: n, duration: n / r, copyToChannel() {} });
  ctx.createBufferSource = () => { const s = node(); s.start = () => { if (s.loop) ctx.live.add(s); else ctx.shots++; }; s.stop = () => ctx.live.delete(s); return s; };
  const M = { ctx, bus: { ride: node(), fx: node(), ui: node() }, node, dip() {}, tone: build => { let on = false; return { set(g) { if (g && !on) { on = true; build(node()); } } }; }, saz: () => null, hit() {}, loop: () => ({ out: node(), set() {} }) }; return { ctx, M };
}
/** Darbeler: enerjinin birden yükseldiği yerler. */
function onsets(d) { let n = 0, e = 0, quiet = 99; const top = d.reduce((m, x) => Math.max(m, Math.abs(x)), 0); for (const x of d) { e = Math.abs(x) > top * 0.3 ? 1 : 0; if (e && quiet > SR * 0.004) n++; quiet = e ? 0 : quiet + 1; } return n; }
/** Döngünün en güçlü yinelenme sıklığı, beklenen değerin çevresinde: aynı fazda toplanan enerji. */
function phase(d, f) { let a = 0, b = 0, s = 0; for (let i = 0; i < d.length; i++) { const e = d[i] * d[i], w = 2 * Math.PI * f * i / SR; a += e * Math.cos(w); b += e * Math.sin(w); s += e; } return Math.hypot(a, b) / s; }
test('vuruş sıklığı = teker hızı × diş: yavaşta sayılır, hızlıda gerçek perdededir', () => {
  assert.ok(hubs.length >= 11); for (const { name, voice } of loud) {
    const d = hubLoop(voice, 2), want = d.length / SR * rateOf(voice, BANDS[2]); if (voice.pts <= 72) assert.ok(Math.abs(onsets(d) - want) <= 1.01, `${name} ${onsets(d)} / ${want.toFixed(1)}`);
    for (const b of [8, 10]) { const f = rateOf(voice, BANDS[b]), l = hubLoop(voice, b), k = l.length / SR, near = [0.94, 1.06].map(m => phase(l, Math.round(f * m * k) / k)); assert.ok(phase(l, f) > 3 * Math.max(...near), `${name} ${f.toFixed(0)} Hz ${phase(l, f).toFixed(2)}`); assert.ok(l.every(Number.isFinite)); }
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
  const { ctx, M } = lab(); let n = 0; const make = ctx.createBuffer; ctx.createBuffer = (...a) => (n++, make(...a)); const H = createHub(ctx, M.bus.ui); H.use(byId.hu_hydro_siyah); assert.equal(n, BANDS.length + 1); H.use(byId.hu_hydro_mor); H.set(8, 0.5); assert.equal(n, BANDS.length + 1); assert.equal(ctx.live.size, 1);
});
test('her bisikletin fabrika göbeği vardır, seçilebilir; eski kayıt ve eski sürüm göbeksiz de açılır', () => {
  for (const b of ITEMS.filter(i => i.slot === 'bike')) { const w = worn({ ...DEFAULT_LOADOUT, bike: b.id }, 'hub'); assert.ok(w.voice, b.id); assert.ok(choices(b, 'hub').length > 20); }
  const old = { v: 3, money: 900, owned: ['marti', 'firtina'], loadout: { ...DEFAULT_LOADOUT, bike: 'firtina' }, builds: {}, settings: { sound: 0.4 } }; delete old.loadout.hub; const m = {}, mem = { getItem: k => m[k] ?? null, setItem(k, v) { m[k] = v; }, removeItem(k) { delete m[k]; } }; const s0 = createStore(createBus(), { storage: mem }); s0.save(); const key = Object.keys(m)[0]; m[key] = JSON.stringify({ ...JSON.parse(m[key]), ...old });
  const s = createStore(createBus(), { storage: mem }), d = s.data; assert.equal(d.loadout.bike, 'firtina'); assert.equal(d.loadout.hub, 'hu_orj'); assert.equal(d.settings.hub, 1); assert.equal(worn(d.loadout, 'hub').id, 'hu_dt54'); assert.equal(s.setting('hub', 9), 1.5);
  assert.equal(wearOf({ loadout: { ...DEFAULT_LOADOUT, hub: 'hu_oniks' } }).hub, 'hu_oniks'); assert.equal(loadoutOf({ bike: 'ida' }).hub, 'hu_orj');
});
test('yük: göbeğin bütün döngüleri 1,6 MB altında, kurulması 90 ms altında, sürerken yeni düğüm açılmaz', () => {
  for (const it of loud) { let n = 0; for (let b = 0; b < BANDS.length; b++) n += hubLoop(it.voice, b).length; assert.ok(n * 4 < 1.6e6, `${it.name} ${n * 4}`); }
  for (let b = 0; b < BANDS.length; b++) hubLoop(loud[0].voice, b); const t = performance.now(); for (const it of loud) for (let b = 0; b < BANDS.length; b++) hubLoop(it.voice, b); assert.ok((performance.now() - t) / loud.length < 90, `${((performance.now() - t) / loud.length).toFixed(1)} ms`);
  const { ctx, M } = lab(), H = createHub(ctx, M.bus.ride); H.use(loud[0]); H.set(8, 0.5); const n = ctx.made; for (let i = 0; i < 600; i++) H.set(8 + Math.sin(i / 40) * 1.5, 0.5); assert.equal(ctx.made, n);
});
