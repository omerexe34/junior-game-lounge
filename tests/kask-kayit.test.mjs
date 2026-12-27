import test from 'node:test'; import assert from 'node:assert/strict';
import { DEFAULT_LOADOUT, ITEMS, byId, deriveStats, kamerali } from '../src/data/catalog.js';
import { createBus } from '../src/core/events.js';
import { createKaskKayit, FILM, SIZES } from '../src/game/kask-kayit.js';
import { createAlbum, memory } from '../src/game/telefon-album.js';
import { createRecorder } from '../src/game/telefon-kayit.js';
import { createStore } from '../src/game/store.js';
import { DynamicDrawUsage, NormalBlending } from 'three';
import { createRider } from '../src/models/rider.js';
import aksiyon, { oturus, tutamak, yuz } from '../src/models/gear/aksiyon.js';
import { KALIP } from '../src/models/gear/aksiyon-cihaz.js';
import { createGoz, gozOf, tonOf } from '../src/game/aksiyon-goz.js'; import { createYuv } from '../src/game/film-cizim.js';
import { kaskb } from '../src/models/gear/kaskb.js';
import { pack } from '../src/models/packs.js';
import { loadoutOf, wearOf } from '../src/net/wear.js';

const cams = ITEMS.filter(i => i.slot === 'camera' && i.price), full = ITEMS.filter(i => i.slot === 'helmet' && i.style === 'full'), models = [...new Map(full.map(i => [i.model, i])).values()];
const bus = () => { const L = {}; return { on(e, f) { (L[e] ||= []).push(f); return () => {}; }, emit(e, d) { for (const f of L[e] || []) f(d); (L.log ||= []).push([e, d?.what]); }, log: () => (L.log || []).filter(q => q[0] === 'film').map(q => q[1]) }; };

test('kamera yalnız tam kaskla kaydeder, sahibinde kalır, sürüşü değiştirmez', () => {
  assert.equal(cams.length, 10); for (const c of cams) { assert.ok(c.price >= 300 && c.price <= 700, 'gerçek dolar fiyatı'); assert.deepEqual(deriveStats({ ...DEFAULT_LOADOUT, camera: c.id }), deriveStats(DEFAULT_LOADOUT)); }
  assert.equal(kamerali(DEFAULT_LOADOUT), null); assert.equal(kamerali({ ...DEFAULT_LOADOUT, camera: 'ca_hero13' }).id, 'ca_hero13'); assert.equal(kamerali({ ...DEFAULT_LOADOUT, camera: 'ca_hero13', helmet: 'he_yarim' }), null); assert.equal(kamerali({ bike: 'marti' }), null, 'eski kayıtta yuva yok');
  const w = wearOf({ loadout: { ...DEFAULT_LOADOUT, camera: 'ca_ace' } }); assert.equal(loadoutOf(w).camera, 'ca_ace', 'odadakiler de görür'); assert.equal(loadoutOf({}).camera, 'ca_yok');
});
test('kamera her tam kaskın çenesine değer, içine girmez; açık kaskta yoktur', () => {
  const g = i => ({ helmet: i }); assert.equal(aksiyon.parts(cams[0], g(byId.he_yarim)).length, 0); assert.equal(aksiyon.parts(byId.ca_yok, g(models[0])).length, 0);
  for (const h of models) for (const L of [1, 2]) {
    const K = pack(kaskb(h) ? 'kaskb' : 'kask').get(h.model, L), T = tutamak(K), z = T.Z.flat(), U = tutamak(K, 5, 7, true).Z.flat(); assert.ok(Math.min(...z) > 0.19 && Math.max(...z) < 0.25, h.model + ' yapışkan çenenin yüzünde'); assert.ok(T.y1 - T.y0 > 0.035 && T.y1 - T.y0 < 0.085); assert.ok(Math.min(...U) > 1.74 && Math.max(...U) < 1.84 && Math.max(...U) - Math.min(...U) < 0.012, `${h.model} tepe ${Math.min(...U)} ${Math.max(...U)}`);
const kabuk = yuz(K, false, 0.05); for (const c of cams) { const [[ad]] = aksiyon.parts(c, g(h)), tepe = KALIP[c.model].yer === 'tepe', P = aksiyon.pack.get(ad, L), n = P.idx.length / 3; assert.ok(L > 1 ? n < 380 : n < 2100, `${c.id} ${n} üçgen`); for (let v = 0; v < P.nv; v++) if (P.raw[v * 24 + 6] === 0) { const x = P.o[0] + P.u16[v * 12] * P.s, y = P.o[1] + P.u16[v * 12 + 1] * P.s, zz = P.o[2] + P.u16[v * 12 + 2] * P.s; assert.ok(tepe ? y > Math.max(...U) + 0.02 : y > 1.49 && zz > kabuk(x + 0.0002, y) + 0.001, `${c.id} ${h.model} gövdesi kabuğun dışında`); } }
  }
  for (const c of cams) assert.ok(aksiyon.pack.get(`${c.model}|kaskb|d4`, 3).idx.length / 3 <= 30);
});
test('ayak kaska oturur: tokanın altından ışık sızmaz; küçük cihazın ayağı cihazdan yüksek değildir', () => {
  const nokta = (P, i) => { const h = P.idx[i] * 12; return [0, 1, 2].map(j => (P.o[j] + P.u16[h + j] * P.s) * 1000); };
  for (const h of models) for (const L of [0, 1, 2]) {
    const A = pack(kaskb(h) ? 'kaskb' : 'kask'), T = tutamak(A.get(h.model, Math.max(L, A.meta.ilk || 0)), L ? (L > 1 ? 3 : 7) : 11, L ? (L > 1 ? 4 : 9) : 15), O = oturus(T), P = aksiyon.pack.get(aksiyon.parts(byId.ca_hero13, { helmet: h })[0][0], L), F = []; for (let i = 0; i < P.idx.length; i += 3) F.push([nokta(P, i), nokta(P, i + 1), nokta(P, i + 2)]);
    const kapali = (y, z) => F.some(([a, b, c]) => { const d = (b[1] - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (b[2] - a[2]); if (Math.abs(d) < 1e-9) return false; const u = ((y - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (z - a[2])) / d, w = ((b[1] - a[1]) * (z - a[2]) - (y - a[1]) * (b[2] - a[2])) / d; return u >= 0 && w >= 0 && u + w <= 1; });
    const mid = (T.xs.length - 1) / 2, yuzu = y => { const b = (y / 1000 - T.y0) / (T.y1 - T.y0) * (T.ys.length - 1), j = Math.max(0, Math.min(T.ys.length - 2, Math.floor(b))); return (T.Z[mid][j] + (T.Z[mid][j + 1] - T.Z[mid][j]) * (b - j)) * 1000 + 2.6; };
    for (let Y = -17; Y <= 17; Y += 2) { const y = O.yo + Y, z0 = yuzu(y), z1 = O.zo + Y * Math.tan(O.eg) + 1; let gap = 0; for (let z = z0; z < z1; z += 0.25) if (!kapali(y, z)) gap += 0.25; assert.ok(gap <= 1.5, `${h.model} düzey ${L}: ${y.toFixed(0)} mm yükseklikte ${gap} mm aralık`); }
  }
  for (const c of cams) if (KALIP[c.model].kucuk) { const T = tutamak(pack('kaskb').get('d4', 1), 7, 9, false, true); assert.ok((T.y1 - T.y0) * 1000 < KALIP[c.model].b[1] && T.hx * 2000 < KALIP[c.model].b[0], c.id); }
});
test('cihazlar gerçek ölçüsündedir; vitrin ayrıntılıdır; ad, ekran ve mercek gövdenin yüzünde kalır, üst üste binmez', () => {
  for (const c of cams) {
    const K = KALIP[c.model], [w, h] = K.b, l = K.lens, kare = ([x, y, a, b]) => [x - a / 2, y - b / 2, x + a / 2, y + b / 2], R = [[l.x - l.H, l.y - l.H, l.x + l.H, l.y + l.H], ...(K.ekran ? [kare(K.ekran)] : []), kare(K.ad)]; assert.ok(gozOf(c), 'gözü var');
    for (const [i, r] of R.entries()) { assert.ok(r[0] >= -w / 2 && r[2] <= w / 2 && r[1] >= -h / 2 && r[3] <= h / 2, `${c.id} ${i} yüzden taşıyor`); for (const q of R.slice(i + 1)) assert.ok(r[2] <= q[0] + 0.01 || q[2] <= r[0] + 0.01 || r[3] <= q[1] + 0.01 || q[3] <= r[1] + 0.01, `${c.id} ${i} üst üste`); }
    const P = aksiyon.pack.get(`${c.model}|kaskb|d4`, 0); assert.ok(P.idx.length / 3 > 4500 && P.idx.length / 3 < 14000); for (const v of P.idx) assert.ok(v < P.nv);
  }
});

test('kayıt lambası çekerken yanar, çekmezken söner; sürüşteki kamera saydam çizim açmaz', () => {
  const l = { ...DEFAULT_LOADOUT, helmet: 'he_transit_retro', goggles: 'go_yok', camera: 'ca_hero13' };
  for (const quality of ['low', 'mid', 'high']) {
    const r = createRider(l, { game: true, quality }), m = r.group.children.find(q => q.name === 'surucu-takim'), A = m.geometry.attributes.aColor;
    if (quality !== 'high') { const count = () => { let n = 0; for (let v = 0; v < A.count; v++) if (A.array[v * 4] === 255 && A.array[v * 4 + 1] === 74 && A.array[v * 4 + 2] === 58) n++; return n; }; assert.equal(count(), 0); r.filming = true; assert.ok(count() > 3); r.filming = false; assert.equal(count(), 0); assert.equal(A.usage, DynamicDrawUsage, 'yüklenince bırakılmaz'); assert.equal(m.material.blending, NormalBlending); } else { r.filming = true; r.filming = false; }
  }
});

/** Kaydedicinin yerine geçen: gerçek olanla aynı sözleşme. */
function sahne({ level = 'mid', settings = {}, loadout = { camera: 'ca_hero13' }, free = 1e9 } = {}) {
  const b = bus(), added = [], P = { mode: 'ride', grounded: true, vel: { x: 6, z: 0 }, pos: { y: 50 } }, tel = { up: false, sync() { } }, store = { data: { loadout: { ...DEFAULT_LOADOUT, ...loadout }, settings: { kayit: 'gor', kayitsayi: false, anlar: 'kapali', ...settings } }, setting(k, v) { this.data.settings[k] = v; } };
  let R; const make = ({ done }) => (R = { type: 'video/webm', on: false, time: 0, beat: 16, fit: () => SIZES[1], longest: 0, start(o) { R.on = true; R.time = 0; R.longest = o.longest; return true; }, stop() { if (!R.on) return; R.on = false; const ms = R.time * 1000; queueMicrotask(() => done({ blob: { size: 1e6 }, poster: { toBlob: f => f({ size: 1 }) }, ms, w: 1280, h: 720, type: 'video/webm' })); }, frame() { if (R.time >= R.longest) R.stop(); }, pace() { } });
  const K = createKaskKayit({ store, bus: b, album: { free, async add(s) { added.push(s); return s; } }, player: P, tel, sound: null, place: () => 'Old Town', level, make }), rest = () => new Promise(f => setTimeout(f, 5)), run = async (sec, busy) => { for (let i = 0; i < sec * 20; i++) { R.time += 0.05; K.update(0.05, busy); K.frame(null, 0, 0, 1, 1); if (i % 20 === 0) await rest(); } await rest(); };
  return { K, P, tel, store, b, added, run, rest, get R() { return R; } };
}
test('kayıt: başla, dur, albüme düşer; menü, telefon ve kask değişimi de bitirip saklar', async () => {
  const s = sahne(); assert.ok(s.K.ready); s.K.toggle(); assert.ok(s.K.on); assert.equal(s.K.chin, false); s.store.data.settings.kayit = 'kask'; assert.equal(s.K.chin, true); await s.run(3); s.K.toggle(); await s.rest(); assert.equal(s.K.on, false); assert.equal(s.K.chin, false);
  assert.equal(s.added.length, 1); assert.equal(s.added[0].from, 'kask'); assert.equal(s.added[0].place, 'Old Town'); assert.deepEqual(s.b.log(), ['rec', 'cut', 'kept']);
  s.K.toggle(); await s.run(2); await s.run(0.1, true); assert.equal(s.added.length, 2, 'menü açılınca saklandı'); s.K.toggle(); await s.run(1); s.tel.up = true; await s.run(0.1); assert.equal(s.added.length, 3); assert.equal(s.K.ready, false); s.tel.up = false;
  s.K.toggle(); await s.run(1); s.store.data.loadout.helmet = 'he_yarim'; s.b.emit('equip', {}); await s.rest(); assert.equal(s.added.length, 4); assert.equal(s.K.ready, false); assert.equal(s.K.toggle(), false); s.store.data.loadout.helmet = 'he_dh'; s.b.emit('equip', {}); assert.ok(s.K.ready, 'tam kaskla geri gelir');
});
test('çift dokunuş filmi açıp hemen kapatmaz; boş çıkan film söylenir', async () => {
  const s = sahne(); s.K.toggle(); s.R.time = 0.3; assert.equal(s.K.toggle(), true); assert.ok(s.K.on, 'ikinci dokunuş sayılmaz'); await s.run(2); s.K.toggle(); await s.rest(); assert.equal(s.added.length, 1);
  let done; const b = bus(), K = createKaskKayit({ store: s.store, bus: b, album: { free: 1e9, async add() { } }, player: s.P, tel: null, place: () => '', make: o => { done = o.done; return { type: 'video/mp4', on: false, time: 2, ms: 9000, fit: () => SIZES[1], start() { this.on = true; return true; }, stop() { this.on = false; done(null); } }; } }); K.toggle(); K.toggle(); assert.deepEqual(b.log(), ['rec', 'cut', 'lost']);
});
test('kaydedici: yer bitmeden durur; hatayla duran kaydedicinin çektiği de verilir, bir kez', async () => {
  const G = globalThis, was = [G.MediaRecorder, G.HTMLCanvasElement]; let t = 0, last, slice; const out = [], cv = () => ({ getContext: () => ({ drawImage() { } }), captureStream: () => ({ getVideoTracks: () => [{ requestFrame() { } }], getTracks: () => [], addTrack() { } }) });
  G.HTMLCanvasElement = class { captureStream() { } }; G.MediaRecorder = class { static isTypeSupported() { return true; } constructor(s) { this.stream = s; last = this; } start(n) { this.state = 'recording'; slice = n; } stop() { if (this.state === 'inactive') throw new Error('InvalidStateError'); this.state = 'inactive'; queueMicrotask(() => this.onstop()); } };
  try {
    const R = createRecorder({ level: 'mid', done: c => out.push(c), now: () => t, doc: { createElement: cv } }), parca = n => last.ondataavailable({ data: new Blob([new Uint8Array(n)]) }), kare = n => { for (let i = 0; i < n; i++) { t += 40; R.frame({}, 0, 0, 16, 9); } }, rest = () => new Promise(f => setTimeout(f, 5));
    assert.ok(R.start({ longest: 30, space: 1000 })); assert.ok(slice > 0, 'kısa filmin yeri de sayılır'); kare(25); for (let i = 0; i < 9 && R.on; i++) { parca(200); kare(5); } assert.equal(R.on, false); await rest(); assert.equal(out.length, 1); assert.ok(out[0].blob.size <= 1000 && out[0].blob.size >= 600, 'filmin boyu ' + out[0].blob.size);
    assert.ok(R.start({ longest: 180 })); kare(50); parca(300); last.state = 'inactive'; last.onerror({}); parca(100); last.onstop(); await rest(); assert.equal(out.length, 2); assert.equal(out[1].blob.size, 400, 'hatadan önce çekilen saklanır');
  } finally { [G.MediaRecorder, G.HTMLCanvasElement] = was; }
});
test('üç dakikada kendiliğinden biter; yer azsa film baştan kısadır, hiç yoksa başlamaz', async () => {
  const s = sahne(); s.K.toggle(); assert.equal(s.R.longest, FILM); s.R.time = FILM; s.K.frame(null, 0, 0, 1, 1); await s.rest(); assert.equal(s.added.length, 1); const k = sahne({ free: 20e6 }); k.K.toggle(); assert.ok(k.R.longest > 20 && k.R.longest < 40); const n = sahne({ free: 1e6 }); assert.equal(n.K.toggle(), false); assert.deepEqual(n.b.log(), ['full']);
  const A = createAlbum({ disk: async () => memory(), limit: 100, count: 9, estimate: () => null }); await A.ready; assert.equal(A.free, 100); const q = await A.add({}, { size: 70 }); assert.equal(A.free, 30); await A.keep(q.id); assert.equal(A.free, 100, 'kopyası olan silinebilir');
});
test('iyi anlar: iyi inişten sonra dört saniye sunulur; yavaşlayan telefonda kapanır, düşük ayarda yoktur', async () => {
  const s = sahne({ settings: { anlar: 'acik' } }); await s.run(8); assert.equal(s.K.on, false, 'düğme kayıtta görünmez'); s.b.emit('land', { airTime: 1.5, tricks: [] }); await s.run(2); assert.ok(s.K.offer); assert.equal(s.added.length, 0); s.K.take(); await s.rest(); assert.equal(s.added.length, 1); await s.run(8); s.b.emit('transfer', {}); await s.run(2); assert.ok(s.K.offer); await s.run(5); assert.equal(s.K.offer, false, 'istenmeyen an gider'); assert.equal(s.added.length, 1);
  await s.run(2); s.K.toggle(); await s.rest(); assert.ok(s.K.on, 'dönen filmin yerine oyuncununki geçer'); await s.run(1); s.K.toggle(); await s.rest(); await s.run(3); s.R.beat = 30; await s.run(12); assert.equal(s.store.data.settings.anlar, 'kapali'); assert.equal(sahne({ level: 'low' }).K.moments, false);
});
test('giysi, oyuncunun filmi bitene dek bekler; arkada dönen kısa filmi beklemez', async () => {
  const s = sahne({ settings: { anlar: 'acik' } }); assert.equal(s.K.yield(), true, 'kayıt yok'); s.K.toggle(); await s.run(2); assert.equal(s.K.yield(), false); assert.ok(s.K.on, 'film sürer'); s.K.toggle(); await s.rest(); assert.equal(s.K.yield(), true); assert.equal(s.added.length, 1); await s.run(3); assert.ok(s.R.on, 'dönen film'); assert.equal(s.K.yield(), true); assert.equal(s.R.on, false); await s.rest(); assert.equal(s.added.length, 1); assert.equal(s.K.offer, false);
});
test('eski kayıt yeni yuvayla açılır, alınan kamera kayıtta kalır', () => {
  const box = {}, storage = { getItem: k => box[k] ?? null, setItem: (k, v) => { box[k] = v; }, removeItem(k) { delete box[k]; } }, open = () => createStore(createBus(), { storage });
  const a = open(); a.data.money = 500; assert.equal(a.data.loadout.camera, 'ca_yok'); assert.ok(a.buy('ca_osmo').ok); assert.ok(a.equip('ca_osmo')); a.save(); assert.equal(open().data.loadout.camera, 'ca_osmo'); const k = Object.keys(box).find(q => /loadout/.test(box[q])), raw = JSON.parse(box[k]); delete (raw.data || raw).loadout.camera; box[k] = JSON.stringify(raw); assert.equal(open().data.loadout.camera, 'ca_yok');
});
test('kaydedici: kendi süresi, boyları ve üst yazısı; filmin sesi yalnız verilen sestir', () => {
  const G = globalThis, was = [G.MediaRecorder, G.HTMLCanvasElement]; let t = 0, stamped = 0, tracks = 0; const g = { drawImage() { } }, cv = () => ({ getContext: () => g, captureStream: () => ({ getVideoTracks: () => [{ requestFrame() { } }], getTracks: () => [], addTrack() { tracks++; } }) });
  G.HTMLCanvasElement = class { captureStream() { } }; let slice; G.MediaRecorder = class { static isTypeSupported() { return true; } constructor(s, o) { this.stream = s; G.opt = o; } start(n) { slice = n; } stop() { } };
  try { const R = createRecorder({ level: 'mid', sizes: SIZES, stamp: () => stamped++, sound: () => ({ stream: { getAudioTracks: () => [{}] }, close() { } }), done() { }, now: () => t, doc: { createElement: cv } }); assert.ok(R.start({ longest: 180 })); assert.equal(G.opt.videoBitsPerSecond, SIZES[1][2]); assert.ok(slice > 0, 'uzun film parça parça alınır'); assert.equal(tracks, 1); t = 60000; R.frame({}, 0, 0, 844, 390); assert.ok(R.on); assert.equal(stamped, 1); t = 180001; R.frame({}, 0, 0, 844, 390); assert.equal(R.on, false); } finally { [G.MediaRecorder, G.HTMLCanvasElement] = was; delete G.opt; }
});

test('mercek: netlik değişince doku yeniden ayrılmaz, köşedeki resim kendi dikdörtgeninden okunur; düşük ayarda hiç çizilmez', () => {
  const ayir = [], kopya = [], ciz = []; const r = { getContext: () => ({ invalidateFramebuffer() { } }), initTexture: q => ayir.push([q.image.width, q.image.height]), copyFramebufferToTexture: q => kopya.push([q.image.width, q.image.height]), render: s => ciz.push(s.children[0].material.uniforms) };
  const g = createGoz(r, 'mid'), z = gozOf(cams.find(c => c.id === 'ca_hero13')); g.draw(z, 1600, 720, [2000, 900]); g.draw(z, 1000, 450, [2000, 900]); g.draw(z, 2000, 900, [2000, 900]); g.draw(null, 2000, 900, [2000, 900]);
  assert.deepEqual(ayir, [[2000, 900]]); assert.deepEqual(kopya, [[1600, 720], [1000, 450], [2000, 900]]); assert.equal(ciz.length, 3); assert.deepEqual(ciz[2].uS.value.toArray(), [1, 1]); g.draw(z, 1000, 450, [2000, 900]); assert.deepEqual(ciz[3].uS.value.toArray(), [0.5, 0.5]);
  const { x: a, y: k, z: s } = ciz[0].uF.value, R2 = a * a + 1; assert.ok(Math.abs((1 + k * R2) * s - 1) < 1e-9, 'köşe yerinde kalır, siyah kenar yok'); assert.ok(s > 0.6 && s < 1);
  const d = createGoz(r, 'low'); assert.equal(d.on, false); d.draw(z, 100, 50); assert.equal(ciz.length, 4);
});
test('mercek gölgelendiricisi: kullanılan her değişken bildirilmiş, bildirilen her değer verilmiştir (biri eksikse görüntü simsiyah kalır)', () => {
  let m; createGoz({ getContext: () => ({ invalidateFramebuffer() { } }), initTexture() { }, copyFramebufferToTexture() { }, render: s => { m = s.children[0].material; } }, 'mid').draw(gozOf(cams[0]), 800, 400, [800, 400]); const var1 = new Set();
  for (const kod of [m.vertexShader, m.fragmentShader]) { const adlar = [...kod.matchAll(/uniform\s+(?:(?:lowp|mediump|highp)\s+)?\w+\s+([^;]+);/g)].flatMap(x => x[1].split(',').map(y => y.trim())), geri = kod.replace(/uniform[^;]+;/g, ''); for (const [u] of geri.matchAll(/\bu[A-Z]\w*/g)) assert.ok(adlar.includes(u), `${u} bildirilmemiş`); for (const u of adlar) { var1.add(u); assert.ok(m.uniforms[u], `${u} verilmiyor`); } }
  assert.deepEqual([...var1].sort(), Object.keys(m.uniforms).sort());
});
test('saklanan film ekrandaki mercekle aynıdır: gölgelendiricide bildirilmemiş ad yok, renk ve gece aynı sayılardan', () => {
  const kod = [], sayi = {}, gl = new Proxy({}, { get: (_, k) => (k === 'shaderSource' ? (q, m) => kod.push(m) : k === 'getUniformLocation' ? (q, n) => n : /^uniform\d/.test(k) ? (n, ...v) => { sayi[n] = v.flat(); } : k === 'getProgramParameter' ? () => true : k === 'isContextLost' ? () => false : typeof k === 'string' && k === k.toUpperCase() ? 1 : () => ({})) }), doc = { createElement: () => ({ getContext: () => gl }) };
  const z = gozOf(byId.ca_osmo6), y = createYuv(1920, 1080, doc, { ...z, oran: 2.2 }), F = kod[1], adlar = [...F.matchAll(/uniform\s+\w+\s+([^;]+);/g)].flatMap(x => x[1].split(',').map(q => q.trim())); for (const [u] of F.replace(/uniform[^;]+;/g, '').matchAll(/\bu[A-Z]\w*/g)) assert.ok(adlar.includes(u), u + ' bildirilmemiş');
  y.take({}, false); assert.ok(!sayi.uG, 'mercekten değilken kare olduğu gibi'); y.take({}, true, 0); assert.deepEqual([sayi.uC, sayi.uG], tonOf(z, 0)); assert.equal(sayi.uL[3], 1); y.take({}, true, 1); assert.deepEqual(sayi.uG, tonOf(z, 1)[1]); assert.ok(tonOf(z, 1)[1][3] > tonOf(z, 0)[1][3] + 1.5); y.take({}, false); assert.equal(sayi.uL[3], 0);
  y.take({}, true, 0, { height: 135 }); assert.deepEqual([sayi.uB, sayi.uO], [[0.125], [2]], 'hız yazısı mercekten sonra, bükülmeden konur'); y.take({}, true, 0); assert.deepEqual(sayi.uB, [0]);
});
test('her kameranın gözü tanınır: açı, renk ya da sarsıntı ötekinden belirgin ayrıdır; en pahalısı en geniştir; düşük ayarda da ayrıdır', () => {
  const Z = [...new Map(cams.map(c => [c.model, gozOf(c)])).entries()].filter(([, z]) => !z.cubuk), en = Math.max(...Z.map(([, z]) => z.aci)); assert.equal(gozOf(byId.ca_vizyon).aci, en); assert.ok(Z.every(([m, z]) => m === 'vizyon' || z.aci <= en - 10), 'en genişi on derece önde');
  const fark = (a, b) => Math.abs(a.aci - b.aci) / 10 + Math.abs(a.fici - b.fici) / 0.2 + Math.abs(a.ton[0] - b.ton[0]) / 0.2 + Math.abs(a.ton[1] - b.ton[1]) / 0.2 + Math.abs(a.ton[2] - b.ton[2]) / 0.05 + Math.abs(a.sars - b.sars) / 0.5 + Math.abs(a.ufuk - b.ufuk) / 0.3 + Math.abs(a.gece - b.gece); for (const [i, [m, a]] of Z.entries()) for (const [n, b] of Z.slice(i + 1)) assert.ok(fark(a, b) > 1.8, `${m} ile ${n} aynı çekiyor: ${fark(a, b).toFixed(2)}`);
  for (const c of cams) { const s = gozOf(c, true), g = gozOf(c); assert.ok(s.aci <= g.aci && s.aci > g.aci - 16); assert.deepEqual([s.yer, s.ufuk, s.sars, s.cubuk], [g.yer, g.ufuk, g.sars, g.cubuk], 'yer, ufuk ve sarsıntı düşük ayarda da cihazın'); } assert.ok(gozOf(byId.ca_x5, true).cubuk); assert.equal(gozOf(null), null); assert.equal(gozOf(byId.ca_yok), null);
  { let u; const r = { getContext: () => ({ invalidateFramebuffer() { } }), initTexture() { }, copyFramebufferToTexture() { }, render: s => { u = s.children[0].material.uniforms.uG.value.w; } }, q = createGoz(r, 'mid'), at = (id, n) => { q.draw(gozOf(byId[id]), 800, 400, [800, 400], n); return u; }; assert.ok(at('ca_osmo6', 1) > at('ca_osmo6', 0) + 1.5, 'gece merceği açılır'); assert.ok(at('ca_osmo', 1) < at('ca_osmo', 0) && at('ca_hero13', 1) === 0); }
  assert.equal(new Set(cams.map(c => c.desc)).size, 9, 'kartında farkı yazar'); assert.equal(gozOf(byId.ca_osmo6).gece, 1);
});
