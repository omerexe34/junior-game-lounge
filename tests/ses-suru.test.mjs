// Sürüşün sesi: merdivenin ritmi, hızla artan rüzgâr, kombonun basamakları, havadaki hareketler, yandan geçiş. Tarayıcısız: karıştırıcının yerine çağrıları yazan sahte bir ağ.
import test from 'node:test'; import assert from 'node:assert/strict';
import { BEAT, accent, beatEvery } from '../src/game/stair-beat.js'; import { createRide, hardness, looseness, windOf } from '../src/audio/ride.js'; import { createShots } from '../src/audio/shots.js'; import { createPass } from '../src/world/life-pass.js'; import { floorOf } from '../src/audio/stairs.js'; import { createMixer } from '../src/audio/mixer.js';
import { Ground } from '../src/core/ground.js'; import { createBus } from '../src/core/events.js'; import { byId } from '../src/data/catalog.js'; import { HITS, CIN } from '../src/audio/bank.js';
const param = () => ({ value: 0, setTargetAtTime() {}, setValueAtTime() {}, cancelScheduledValues() {}, exponentialRampToValueAtTime() {} }), node = () => ({ gain: param(), frequency: param(), Q: param(), detune: param(), connect() {}, disconnect() {}, start() {}, stop() {}, type: '' });
/** hits: [an, ad, güç, hız]; loops: döngünün son düzeyi ve frekansı. */
function fake() {
  const hits = [], loops = {}, ctx = { currentTime: 0, createBiquadFilter: node, createOscillator: node, createGain: node }; let dips = 0;
  return { ctx, hits, loops, bus: { ride: node(), fx: node() }, get dips() { return dips; }, node, dip() { dips++; }, tone: build => { let on = false; return { set(g) { if (g && !on) { on = true; build(node()); } } }; }, saz: () => null, hit(to, n, g, r = 1, at = 0) { assert.ok(HITS[n], n + ' bankada yok'); hits.push([ctx.currentTime + at, n, g, r]); }, loop: n => ({ out: node(), set(g, rate, f) { loops[n] = loops[n]?.g > g && n === 'hiss' ? loops[n] : { g, rate, f }; } }) };
}
const rider = o => ({ mode: 'ride', pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 8 }, yaw: 0, speed: 8, grounded: true, airborne: false, onStairs: false, mat: 'stone', brake: 0, pedaling: false, skid: 0, compF: 0, compR: 0, crank: 0, spin: 0, flip: 0, barspin: 0, whip: 0, trick: null, walk: {}, stair: { on: false, step: 0, rate: 0, t: 0 }, ...o });
/** sn boyunca iner; saat (ctx.currentTime) telefondaki gibi 21 ms'lik basamaklarla ilerler. */
function descend(v, bike, sec = 2) {
  const M = fake(), R = createRide(M, () => byId[bike]), P = rider({ speed: v, onStairs: true, vel: { x: 0, y: -v / 2, z: v } }), S = P.stair; S.on = true;
  for (let t = 0; t < sec; t += 1 / 60) { S.t = t; S.step += v / 0.3 / 60; S.rate += (v / 0.3 - S.rate) * (1 - Math.exp(-10 / 60)); M.ctx.currentTime = Math.floor(t / 0.021) * 0.021; R.update(1 / 60, P, true); } return M.hits;
}
test('ortak vuruş saniyede 10,5\'i geçmez, sınırda gidip gelmez', () => {
  for (let r = 2; r < 45; r += 0.5) { const n = beatEvery({}, r, 1); assert.ok(r / n <= BEAT, `${r}`); assert.ok(n === 1 || r / n > BEAT / 2 - 0.1, `${r} çok seyrek`); }
  let n = 2, was = 0, flips = 0; for (let i = 0; i < 400; i++) { n = beatEvery({}, 21 + Math.sin(i) * 0.8, n); if (was && n !== was) flips++; was = n; } assert.ok(flips <= 1, `${flips} kez değişti`); assert.equal(beatEvery({ every: 5 }, 30), 5);
});
const front = h => h.filter(x => x[1] === 'tac' || x[1] === 'tok'); // ön tekerin vuruşu: güçlüsü taşa çakar (tac), zayıfı yalnız lastiktir (tok)
test('merdiven: vurgular eşit aralıklı, aradakiler belirgin biçimde kısık', () => {
  for (const v of [5, 8, 11]) {
    const h = descend(v, 'marti'), t = front(h).map(x => x[0]), d = t.slice(1).map((x, i) => x - t[i]).slice(3), mid = d.reduce((a, b) => a + b) / d.length; assert.ok(1 / mid > 7.5 && 1 / mid < BEAT + 0.1, `${v} m/s: ${(1 / mid).toFixed(1)} vuruş/sn`);
    assert.ok(Math.max(...d.map(x => Math.abs(x - mid))) < 0.008, `${v} m/s: ritim oynuyor ${d.map(x => (x * 1000).toFixed(0))}`); const loud = Math.min(...front(h).map(x => x[2])), soft = Math.max(...h.filter(x => x[1] === 'ta').map(x => x[2]), 0); assert.ok(soft < loud * 0.36, `${soft} / ${loud}`); assert.ok(h.length / 2 < 60, `saniyede ${h.length / 2} vuruş`);
  }
});
test('merdiven: hiçbir vuruş öncekine benzemez, örüntü yinelenmez; gücü ortak sayaçtandır; hızlandıkça gürleşir', () => {
  const h = descend(8, 'marti', 3), g = front(h).map(x => x[2]), top = Math.max(...g); for (let i = 1; i < g.length; i++) assert.ok(Math.abs(g[i] - g[i - 1]) > top * 0.004, `${i}. vuruş öncekinin aynısı`);
  for (const lag of [2, 3, 4, 5, 6]) { let d = 0; for (let i = lag; i < g.length; i++) d += Math.abs(g[i] - g[i - lag]); assert.ok(d / (g.length - lag) > top * 0.08, `${lag} vuruşta bir yineleniyor`); } assert.ok(Math.max(...g) > Math.min(...g) * 1.7, 'hep aynı güçte');
  const each = g.map((x, i) => x / accent(2.5 + 3 * i)); for (const x of each) assert.ok(Math.abs(x - each[0]) < 1e-6, 'gücü görünen vuruşla aynı değil');
  const mean = v => { const q = front(descend(v, 'marti')).map(x => x[2]); return q.reduce((a, b) => a + b) / q.length; }; assert.ok(mean(11) > mean(3) * 1.7, `${mean(11).toFixed(2)} / ${mean(3).toFixed(2)}`);
});
test('sert kadro takırdar, iniş bisikleti basamağı yutar', () => {
  assert.ok(hardness(byId.marti) > 0.8 && hardness(byId.firtina) < 0.05); const a = descend(8, 'marti'), b = descend(8, 'firtina'), n = (h, k) => h.filter(x => x[1] === k).length; assert.ok(n(a, 'takir') > 10 && !n(a, 'pof')); assert.ok(n(b, 'pof') > 10 && !n(b, 'takir'));
  const pitch = h => { const q = front(h); return q.reduce((s, x) => s + x[3], 0) / q.length; }; assert.ok(pitch(b) < pitch(a) * 0.88, 'uzun süspansiyon daha pes');
});
test('rüzgâr gerçekten hızlanınca duyulur: 7 m/s\'den önce yok, sonra hızla büyür ve tizleşir; havada açılır', () => {
  assert.equal(windOf(6.9), 0); for (const [v, g] of [[8.5, 0.05], [11, 0.19], [14, 0.38], [18, 0.58]]) assert.ok(Math.abs(windOf(v) - g) < 1e-9); assert.ok(windOf(8) < 0.05); const at = o => { const M = fake(), R = createRide(M), P = rider(o); P.vel.z = P.speed; R.update(0.03, P, true); return M.loops.wind; };
  const slow = at({ speed: 8.5 }), fast = at({ speed: 14 }), air = at({ speed: 14, airborne: true, grounded: false }); assert.ok(fast.g > slow.g * 4 && fast.f > slow.f + 300); assert.ok(air.g > fast.g * 1.1 && air.f > fast.f * 1.2);
});
test('kombo: aynı karede gelen parçalar art arda ve her biri bir basamak yukarıdan çalar', () => {
  const M = fake(), bus = createBus(), note = (d, o) => 100 * 2 ** ((d + 7 * o) / 7); createShots(M, bus, { note, bike: () => byId.marti }); for (let i = 1; i <= 6; i++) bus.emit('combo', { state: 'add', items: Array(i), total: 100, mult: 1 });
  const q = M.hits.filter(h => h[1] === 'cin'); assert.equal(q.length, 6); for (let i = 1; i < 6; i++) { assert.ok(q[i][0] - q[i - 1][0] > 0.05 && q[i][0] - q[i - 1][0] < 0.12); assert.ok(q[i][3] > q[i - 1][3]); } assert.ok(Math.abs(q[0][3] * CIN - note(0, 2)) < 1, 'müziğin perdesinden');
  M.hits.length = 0; M.ctx.currentTime = 5; bus.emit('combo', { state: 'bank', items: [], total: 4000, mult: 3 }); assert.ok(M.hits.filter(h => h[1] === 'cin').length > 6);
});
test('iniş: darbe büyüdükçe güçlü ve pes, geri kalan ses çekilir; temiz ve savruk ayırt edilir', () => {
  const hit = (impact, quality) => { const M = fake(), bus = createBus(); createShots(M, bus, { player: { mat: 'stone', speed: 8 }, bike: () => byId.marti }); bus.emit('land', { airTime: 0.6, impact, quality }); return { h: M.hits, dips: M.dips, body: M.hits.filter(x => x[1] === 'land')[0] }; }, a = hit(4, 'clean'), b = hit(10, 'clean');
  assert.ok(b.body[2] > a.body[2] * 1.3 && b.body[3] < a.body[3]); assert.equal(b.dips, 1); assert.ok(!a.h.some(x => x[1] === 'cin' || x[1] === 'surt')); assert.ok(hit(5, 'perfect').h.some(x => x[1] === 'cin')); assert.ok(hit(5, 'sketchy').h.some(x => x[1] === 'surt'));
});
test('iniş düşüşün enerjisi kadar duyulur: 3 metre 0,8 metrenin en az iki buçuk katı, sürücü soluğunu yalnız büyük inişte bırakır; merdiven ezgisi takırtının altındadır', () => {
  const fall = h => { const M = fake(), bus = createBus(), D = []; M.dip = (k, t) => D.push(k, t); createShots(M, bus, { player: { mat: 'stone', speed: 8 }, bike: () => byId.marti }); bus.emit('land', { airTime: 0.6, impact: Math.sqrt(24 * h), quality: 'clean' }); return { sum: M.hits.reduce((s, x) => s + x[2], 0), names: M.hits.map(x => x[1]), D }; };
  const a = fall(0.8), b = fall(1.5), c = fall(3); assert.ok(b.sum > a.sum * 1.45 && c.sum > a.sum * 2.5, [a, b, c].map(x => x.sum.toFixed(2)).join()); assert.ok(!a.names.includes('hih') && c.names.includes('hih') && !b.names.includes('bottom') && c.names.includes('bottom')); assert.ok(c.D[0] < a.D[0] - 0.2 && c.D[1] > a.D[1] + 0.08, 'büyük iniş çevresini daha çok ve uzun susturur');
  const M = fake(), bus = createBus(); createShots(M, bus, { player: { mat: 'stone', speed: 8 }, bike: () => byId.marti }); bus.emit('stairs', { phase: 'tens', n: 20 }); assert.ok(Math.max(...M.hits.map(x => x[2])) < 0.09);
});
test('havada: her hareketin savruluşu ve tutuşu duyulur', () => {
  const M = fake(), R = createRide(M), P = rider({ airborne: true, grounded: false }), go = () => { M.ctx.currentTime += 0.03; R.update(0.03, P, true); return M.hits.splice(0).map(h => h[1]); }; go();
  P.trick = { id: 'barspin', k: 0.2 }; assert.ok(go().includes('savur')); P.barspin = 3; assert.ok(!go().includes('savur')); P.trick.done = true; assert.ok(go().includes('clack')); P.trick = null; assert.ok(!go().includes('clack'));
  P.trick = { id: 'nohander', k: 0.2 }; assert.ok(go().includes('bez')); P.trick = null; assert.ok(go().includes('clack')); P.spin = 2.2; assert.ok(go().includes('savur')); P.flip = 1.4; assert.ok(go().includes('devir'));
});
test('yandan geçiş: direk ve insan bir kez duyulur, duvar boyunca susar ama dar sokağı bildirir', () => {
  const G = new Ground(), said = [], man = { x: -1.1, y: 0, z: 30, gone: false }; G.addCylinder({ x: 1.2, z: 6, r: 0.12, y0: 0, y1: 3 }); for (const s of [-1, 1]) G.addBox({ x: s * 2.1, z: 17, w: 1.6, d: 10, y0: 0, y1: 4 });
  const pass = createPass({ ground: G, sound: (n, x, y, z, g) => said.push([n, z, g]), walkers: [man] }), P = rider({ speed: 9 }); P.vel.z = 9; let most = 0, end = 1; for (let z = 0; z < 36; z += 0.15) { P.pos.z = z; end = pass.update(1 / 60, P); if (z > 13 && z < 21) most = Math.max(most, end); }
  assert.equal(said.filter(s => s[1] < 8).length, 1, 'direk'); assert.equal(said.filter(s => s[1] > 8 && s[1] < 27).length, 2, 'iki duvarın ucu'); assert.equal(said.filter(s => s[1] > 27).length, 1, 'insan'); assert.ok(most > 0.9 && end < 0.05); said.length = 0; P.vel.z = 2; for (let z = 0; z < 8; z += 0.03) { P.pos.z = z; pass.update(1 / 60, P); } assert.equal(said.length, 0, 'yavaşken susar');
});
test('basamağın malzemesi duyulur: Maçka tuğladır (fizik ona taş der), ahşap ve saç kendi kaydıyla çalar', () => {
  assert.equal(floorOf({ mat: 'stone', pos: { x: 189, z: 100 } }), 'brick'); assert.equal(floorOf({ mat: 'stone', pos: { x: 189, z: 170 } }), 'brick', 'son merdivenin altındaki düzlük'); assert.equal(floorOf({ mat: 'stone', pos: { x: 0, z: 100 } }), 'stone'); assert.equal(floorOf({ mat: 'grass', pos: { x: 189, z: 100 } }), 'grass');
  const first = (mat, x, v = 4) => { const M = fake(), R = createRide(M, () => byId.marti), P = rider({ speed: v, onStairs: true, mat, pos: { x, y: 0, z: 100 } }); P.stair.on = true; for (let t = 0; t < 1; t += 1 / 60) { P.stair.t = t; P.stair.step += v / 0.3 / 60; P.stair.rate = v / 0.3; M.ctx.currentTime = t; R.update(1 / 60, P, true); } return new Set(M.hits.map(h => h[1])); };
  assert.ok(first('stone', 189).has('tugon') && !first('stone', 189).has('tac')); assert.ok(first('wood', 0).has('ahsar')); assert.ok(first('metal', 0).has('izgon')); for (const m of ['wood', 'metal']) assert.ok(![...first(m, 0, 11)].some(n => /^(ta|tac|tok|toc)$/.test(n)), m + ' basamakta taş tıkırtısı'); assert.ok(first('stone', 0, 11).has('ta'));
});
test('ucuz bisikletin parçaları takırdar, iyisininki susar; ıslakta lastik ciyaklamaz, su serper', () => {
  assert.equal(looseness(byId.marti), 1); assert.equal(looseness(byId.firtina), 0); assert.equal(descend(8, 'ari').filter(h => h[1] === 'takir').length, 0);
  const at = (mat, wet) => { const M = fake(), R = createRide(M), P = rider({ mat, skid: 0.9, brake: 1 }); R.update(0.03, P, true, 0, 1, wet); return M.loops; };
  assert.ok(at('stone', 0).ciyak.g > 0.2 && at('stone', 0).kazi.g < at('stone', 0).ciyak.g && at('dirt', 0).ciyak.g === 0 && at('dirt', 0).kazi.g > 0.5); assert.ok(at('stone', 1).ciyak.g < at('stone', 0).ciyak.g * 0.2 && at('stone', 1).islak.g > 0.15 && at('stone', 0).islak.g === 0);
});
test('merdivene inen teker sekmez, kayan lastik tahtada toprak kazımaz', () => {
  const land = (onStairs, bike) => { const M = fake(), bus = createBus(); createShots(M, bus, { player: rider({ onStairs }), bike: () => byId[bike] }); bus.emit('land', { airTime: 0.6, impact: 6, quality: 'clean', seat: 0, chain: 0 }); return M.hits; };
  assert.ok(land(false, 'ari').some(h => h[0] > 0.15 && h[1] === 'soft')); assert.ok(!land(true, 'ari').some(h => h[0] > 0.15 && h[1] === 'soft')); assert.ok(land(true, 'marti').some(h => h[1] === 'takir') && !land(true, 'ari').some(h => h[1] === 'takir' && h[2] >= 0.002));
  const M = fake(); createRide(M).update(0.03, rider({ mat: 'wood', skid: 0.9, brake: 1 }), true); assert.ok(M.loops.kazi.g < M.loops.ciyak.g);
});
test('iniş kısması sürerken merdiven başlarsa şehir ve müzik kısık düzeye döner, eskisine değil', () => {
  const live = v0 => { let ev = [[0, v0, 0]]; return { get value() { return v0; }, set value(v) { v0 = v; ev = [[0, v, 0]]; }, setTargetAtTime(v, t, c) { ev.push([t, v, c]); ev.sort((a, b) => a[0] - b[0]); }, cancelScheduledValues(t) { ev = ev.filter(e => e[0] < t || e[0] === 0); }, setValueAtTime() {}, at(t) { let x = ev[0][1]; ev.forEach(([a, v, c], i) => { const b = Math.min(t, ev[i + 1]?.[0] ?? t); if (c && b > a) x = v + (x - v) * Math.exp(-(b - a) / c); }); return x; } }; };
  const any = () => new Proxy({}, { get: (o, k) => o[k] ??= /^(connect|disconnect)$/.test(k) ? () => {} : live(1), set: (o, k, v) => { o[k] = v; return true; } }), ctx = { currentTime: 0, sampleRate: 8000, destination: {}, createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }) };
  for (const k of ['Gain', 'WaveShaper', 'DynamicsCompressor', 'BiquadFilter', 'Convolver']) ctx['create' + k] = any;
  const M = createMixer(ctx, { bank: { take: () => null } }), amb = M.bus.amb.gain, mus = M.bus.music.gain, a0 = amb.at(0); ctx.currentTime = 1; M.dip(0.4, 0.25); ctx.currentTime = 1.1; M.front(1); assert.ok(amb.at(1.2) < a0 * 0.75);
  assert.ok(Math.abs(amb.at(3) - a0 * 0.5) < 0.01, `şehir ${amb.at(3)}`); assert.ok(Math.abs(mus.at(3) - 0.66) < 0.02, `müzik ${mus.at(3)}`); ctx.currentTime = 4; M.front(0); assert.ok(Math.abs(amb.at(6) - a0) < 0.01);
});
