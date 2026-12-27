import * as THREE from 'three';
import { rng } from '../core/math.js';
import { Sculpt, compose, toBatchGeometry, toFxGeometry, appendBuf, newBuf, createFxMaterial, createFxDepth, nightK } from './kit-mesh.js';
import { pixelOf } from './lod-sort.js';
import { Swarm } from './swarm.js';
import { gatherKit, jobBuffers, kitJob } from './kit-gather.js';
import { ask, hired } from './crew.js';
import { baking, keep } from './pismis.js';
import { createSigns } from './kit-signs.js';
import { buildHouse } from './kit-house.js';
import { PROPS, SEMSIYE, TEZGAH, flama } from './kit-props.js';
import { TREES, TREE_ALIAS, palmTrunk, planeTrunk } from './kit-plants.js';
import { TAC, VINE_R, VINE_Z, vineColumns } from './tac.js';
import { phonePath } from './materials.js';
import { CARS, DOLMUS, HANG, hangAt, sampleTop } from './kit-vehicles.js';
import { PARK, PARK_COLORS, saddlePose } from './park-bikes.js';
import { axles } from './park-cars.js';
import * as L from './kit-landmarks.js';
import * as Y from './kit-race.js';
import { OWN_DYE, dyeOf, held } from './crowd-looks.js';
export { kickerProfile, kickerCurve } from './kit-landmarks.js';
/**
 * Bina ve şehir eşyası kiti. Her parça hem çizer hem çarpışma ekler (API: docs/MIMARI.md).
 * Çizim yolları:
 *  - sıva/taş/kiremit/ahşap  -> batch (dünyanın ortak parçaları)
 *  - boyalı her şey (kapı, kepenk, korkuluk, cam) -> 'trim': 24 m'lik parçalar hâlinde gövde sürüsüne katılır
 *  - tekrarlı eşya ve cephe ayrıntısı -> iki sürü (gövde / yaprak, swarm.js): her biri tek çizim, eşya eşya ayıklanır ve sadeleşir
 *  - yazılar -> tek atlas, tek ağ
 */
const LOW_H = { oleander: 1.7, taflan: 1.25, katir: 1.5, lavender: 0.75 }; // gövdesiz çalıların boy çarpanı (kit-plants.js shrub)
/**
 * Bir oturağın çevresindeki yeşillik (world.calilar): dibindeki çalı ve begonvil { x, y, z, r, h } (dik silindir), çevresindeki ağaç { x, y, z, k: tür, s: ölçek } (dilimleri: tac.js).
 * Oturanın gözü ve kamerası için saklanır (game/gorus.js); şehrin öteki bitkileri kimseyi ilgilendirmez.
 */
export function bushesNear(seats, bushes, far = 5) {
  const m = v => Math.round(v * 100) / 100, close = b => { const R = b.k ? 45 : far, Y = b.k ? 25 : 4; for (const s of seats) if (Math.abs(s.x - b.x) < R + 3 && Math.abs(s.z - b.z) < R + 3 && Math.abs(s.y - b.y) < Y && Math.hypot(s.x - b.x, s.z - b.z) < R + s.n * s.gap / 2) return true; return false; };
  return bushes.filter(close).map(b => (b.k ? { x: m(b.x), y: m(b.y), z: m(b.z), k: b.k, s: m(b.s) } : { x: m(b.x), y: m(b.y), z: m(b.z), r: m(b.r), h: m(b.h) }));
}
const SHOP_FLOWERS = ['#d8352f', '#e2557f', '#f4f1e8', '#c72a78', '#ffc629'];
const CAR_COLORS = ['#f4f1e8', '#c9ccd0', '#c8302a', '#1f5f8b', '#2f6350', '#e0a526', '#7c2f34', '#8fb4c4', '#2b2d30'];
const PLATES = ['SC 482 ZY', 'SC 317 AB', 'SC 08 CUN', 'SC 64 KZD', 'SC 526 FR', 'SC 971 ME'];
const BUNTING = ['#c8302a', '#ffc629', '#1747a6', '#f4f1e8', '#2f6350'];
const HOUSE_MAT = { plaster: 'plaster', stoneWall: 'stoneWall', concrete: 'concrete' };

export function createKit({ scene, batch, ground, quality = {}, mats = {} }) {
  const U = { uKitTime: { value: 0 }, uKitGlow: { value: 0.1 } }, fx = createFxMaterial(U), leafMap = mats.leafcard?.map || null, solid = new Swarm(), leaves = new Swarm(), signs = createSigns(), trim = new Map(), trimNear = new Map(), props = [], rotors = [], hands = [], crowd = [], lamps = [], seats = [], bushes = [], M = new THREE.Matrix4();
  const CHUNK = 72, low = quality.level === 'low', lodK = { low: 0.65, mid: 0.85, high: 1 }[quality.level] ?? 1; let flushed = false, clockMin = 17 * 60 + 10, stat = { houses: 0, tris: 0 };

  const seedOf = o => o.seed ?? Math.abs(Math.round(o.x * 7.3 + o.z * 13.7 + (o.y || 0))) + 1;
  const addProp = (type, matrix, color = '#ffffff') => { if (flushed) throw new Error('kit.flush sonrası eşya eklenemez: ' + type); if (!PROPS[type]) throw new Error('Kitte böyle bir eşya yok: ' + type); props.push({ type, matrix, color }); return props.length - 1; };
  const trimAdd = (map, buf, matrix) => { const e = matrix.elements, k = Math.floor(e[12] / CHUNK) + '|' + Math.floor(e[14] / CHUNK); let B = map.get(k); if (!B) map.set(k, B = newBuf()); appendBuf(B, buf, matrix); };
  /** Sculpt çıktısını ilgili malzeme kovalarına dağıtır. Kova adı 'malzeme@bant' olabilir (batch.band). near: uzakta yerini boyanmış hâli tutar (evin doğraması, tentesi), pervazları orada çizilmez. */
  const emit = (S, matrix, near = false) => { for (const k in S.bufs) { const b = S.bufs[k]; if (!b.i.length) continue; if (k === 'fx') trimAdd(near ? trimNear : trim, b, matrix); else { const [m, band] = k.split('@'); batch.band = band || null; batch.geo(toBatchGeometry(b), HOUSE_MAT[m] || m, matrix); batch.band = null; } } };

  /**
   * Yerel çarpışma yardımcıları. (cx, cz) parçanın kendi çerçevesindedir: a kadar dönmüş ve half kadar dışarı
   * ötelenmiş cephe (evler) ya da doğrudan nesne ekseni (a = half = 0).
   */
  function local(W, yaw, y) {
    const e = W.elements, ox = e[12], oz = e[14], c0 = Math.cos(yaw), s0 = Math.sin(yaw), P = { x: 0, z: 0 }, T = new THREE.Matrix4();
    const at = (cx, cz, a, half) => { const c = Math.cos(a), s = Math.sin(a), z = cz + half, lx = cx * c + z * s, lz = -cx * s + z * c; P.x = ox + lx * c0 + lz * s0; P.z = oz - lx * s0 + lz * c0; return P; };
    const K = {
      solid(cx, cz, w, d, y0, y1, mat = 'stone', a = 0, half = 0, noTop = false) { const p = at(cx, cz, a, half); return ground.addBox({ x: p.x, z: p.z, w, d, y0: y + y0, y1: y + y1, yaw: yaw + a, mat, noTop }); },
      profile(cx, cz, w, d, y0, ys, mat = 'wood', a = 0, half = 0, noTop = false) { const p = at(cx, cz, a, half), s = ground.addProfile({ x: p.x, z: p.z, w, d, y0: y + y0, ys: ys.map(v => y + v), yaw: yaw + a, mat }); if (noTop) s.noTop = true; return s; },
      pole(cx, cz, r, y0, y1, a = 0, mat = 'metal', noTop = r < 0.2) { const p = at(cx, cz, a, 0); return ground.addCylinder({ x: p.x, z: p.z, r, y0: y + y0, y1: y + y1, mat, noTop }); },
      surface(pos, idx, mat, base) { const v = new THREE.Vector3(), out = []; T.multiplyMatrices(W, base); for (let i = 0; i < pos.length; i += 3) { v.set(pos[i], pos[i + 1], pos[i + 2]).applyMatrix4(T); out.push(v.x, v.y, v.z); } ground.addSurface(out, idx, mat); },
      shade(cx, cz, w, d, y0, y1) { const p = at(cx, cz, 0, 0); ground.addShade({ x: p.x, z: p.z, w, d, y0: y + y0, y1: y + y1, yaw }); },
      /** Oturulacak yer (oturaklar): oturağın üstü yerelde (cx, cy, cz), +z'ye bakar. */
      seat(cx, cy, cz, o = {}, a = 0) { const p = at(cx, cz, a, 0); kit.seat({ ...o, x: p.x, y: y + cy, z: p.z, yaw: yaw + a }); },
      block(base, w, d, y0, y1) { T.multiplyMatrices(W, base); const q = T.elements; ground.addBox({ x: q[12], z: q[14], w, d, y0: y + y0, y1: y + y1, yaw: Math.atan2(q[8], q[10]), mat: 'tile' }); },
      detail(type, m, color) { return addProp(type, m.premultiply(W), color); },
      sign(o) { o.matrix.premultiply(W); signs.add(o); },
      awning(m, w, depth, color, drop) { const w2 = m.premultiply(W), S = new Sculpt(), q = w2.elements; L.awning(S, local(w2, Math.atan2(q[8], q[10]), q[13]), { w, depth, color, drop }); emit(S, w2, phonePath()); },
      rotor(m, build) { const S = new Sculpt(); build(S); addRotor(toFxGeometry(S.bufs.fx), m.premultiply(W)); },
      hand(type, m) { m.premultiply(W); hands.push({ type, base: m.clone(), id: addProp(type, m) }); },
      emit, local,
    }; return K;
  }
  function addRotor(geometry, base) { const mesh = new THREE.Mesh(geometry, fx); mesh.matrixAutoUpdate = false; mesh.castShadow = true; rotors.push({ mesh, base, a: rotors.length }); scene.add(mesh); }
  const shapeOf = ({ index, attributes }) => { const g = new THREE.BufferGeometry(); for (const [k, a, n, unit] of attributes) g.setAttribute(k, new THREE.BufferAttribute(a, n, unit)); if (index) g.setIndex(new THREE.BufferAttribute(index, 1)); return g; };
  const VINE = { low: 1.3, mid: 1.15 }[quality.level] || 1; // begonvil kümesinin boyu: telefonda az ve iri küme, aynı duvarı üçte iki üçgenle örter
  const frame = (o, s = 1) => compose(new THREE.Matrix4(), o.x, o.y || 0, o.z, o.yaw || 0, 0, 0, s);
  const loc = o => local(frame(o), o.yaw || 0, o.y || 0);
  const dizi = (type, o) => { const [ax, ay, az] = o.from, [bx, by, bz] = o.to, len = Math.hypot(bx - ax, bz - az), sag = o.sag ?? len * 0.045, n = Math.max(1, Math.round(len / (o.gap || 1.7))), q = o.seed || 0, C = o.colors, yaw = Math.atan2(-(bz - az), bx - ax); kit.cable({ from: o.from, to: o.to, sag, color: '#2b2f31', r: 0.009 }); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; addProp(type, compose(new THREE.Matrix4(), ax + (bx - ax) * t, ay + (by - ay) * t - sag * 4 * t * (1 - t), az + (bz - az) * t, yaw + (type === 'sarmasikDal' ? (i % 2) * Math.PI : i * 2.4 + q), 0, 0, 0.95 + ((i * 7 + q * 3) % 5) * 0.06), C[(i * 2 + q * 3 + (i / C.length | 0)) % C.length]); } };
  /** Tek parça yontma nesne: build(S, K, o) çağırır ve sahneye dağıtır. */
  const carve = build => (o = {}) => { const S = new Sculpt(), W = frame(o), r = build(S, local(W, o.yaw || 0, o.y || 0), o) || {}; emit(S, W); return { x: o.x, y: o.y || 0, z: o.z, ...r }; };
  const span = build => o => {
    const [ax, ay, az] = o.from, [bx, by, bz] = o.to, len = Math.hypot(bx - ax, bz - az); if (len < 0.05) return null;
    const W = compose(new THREE.Matrix4(), (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, Math.atan2(bx - ax, bz - az)), S = new Sculpt(); build(S, local(W, Math.atan2(bx - ax, bz - az), (ay + by) / 2), len, by - ay, o); emit(S, W); return { length: len };
  };
  const pick = (o, arr) => arr[Math.floor(rng(seedOf(o) * 31 + 7)() * arr.length)];
  /** y zeminden 1.2 m'den fazla yukarıdaysa nesne duvara asılıdır. */
  const hung = o => (o.y || 0) - ground.height(o.x, o.z, (o.y || 0) + 0.3) > 1.2;
  const SCALED = new Set(['saksi', 'teneke', 'kasa', 'kasaMeyve', 'fici']); // ölçek yalnız çarpışması da ölçeklenenlerde geçerli
  const prop = (type, o, color) => addProp(type, frame(o, SCALED.has(type) || type.startsWith('seyirci') ? o.s || 1 : 1), color);

  const kit = {
    /** Konan kahve masaları ve iskemleleri (crowd-seats.js oturtur). */
    tables: [],
    lamps, seats, bushes, material: fx, swarms: { solid, leaves }, lite: low,
    get stats() { return { props: props.length, ...stat, solid: solid.stats, leaves: leaves.stats }; },
    /** Kare temposu yükü azaltınca eşya erken sadeleşir ve kaybolur. k: 2 tam, 1 az, 0 en az. */
    setDetail(k) { const r = [0.6, 0.8, 1][k] ?? 1; solid.setReach(r); leaves.setReach(r); },
    house(o) { const r = buildHouse(o, { local, lite: low, far: phonePath() }); stat.houses++; stat.tris += r.tris; return r; },

    /**
     * Oturulacak yer: her oturak kurulurken kendini buraya yazar, oyun (game/oturma.js) yalnız bu listeyi bilir. (x, y, z) kalçanın değdiği yer, oturağın üstünde; oturan yaw'a bakar.
     * n: yan yana kaç kişi, gap: aralıkları (m), on: kalçadan ön kenara (m), back: arkalık var mı, tip: 'bank' | 'sandalye' | 'masa' (önü masa, yandan geçilir) | 'tribun' | 'duvar' | 'balya'.
     */
    seat({ x, y, z, yaw = 0, n = 1, gap = 0.8, on = 0.28, back = 0, tip = 'bank' }) { const r = v => Math.round(v * 1000) / 1000; seats.push({ x: r(x), y: r(y), z: r(z), yaw: r(yaw), n, gap: r(gap), on, back, tip }); },
    // ---- Küçük eşyalar
    /** kind: 'direk' (varsayılan) | 'duvar'. Işık noktası kit.lamps listesine eklenir. */
    lamp(o) { const wall = o.kind === 'duvar' || o.kind === 'wall', yaw = o.yaw || 0; prop(wall ? 'duvarLambasi' : 'lamba', o); if (!wall) loc(o).pole(0, 0, 0.13, -0.2, 3.5, 0, 'metal'); const r = wall ? 0.3 : 0.66; lamps.push({ x: o.x + Math.sin(yaw) * r, y: (o.y || 0) + (wall ? -0.1 : 3.1), z: o.z + Math.cos(yaw) * r }); return o; },
    bench(o) { prop(o.kind === 'park' ? 'parkBank' : 'bank', o); const K = loc(o); K.solid(0, 0.03, 1.72, 0.42, -0.1, 0.455, 'wood'); K.solid(0, -0.235, 1.72, 0.1, 0.45, 0.88, 'wood'); K.seat(0, 0.455, -0.03, { n: 2, gap: 0.84, back: 1 }); return o; },
    /** w: boy (m, varsayılan 1.28) */
    planter(o) { const w = o.w || 1.28; addProp('tekneSaksi', compose(new THREE.Matrix4(), o.x, o.y || 0, o.z, o.yaw || 0, 0, 0, w / 1.28, 1, 1), o.color || pick(o, SHOP_FLOWERS)); loc(o).solid(0, 0, w, 0.52, -0.2, 0.5, 'stone'); return o; },
    /** kind: 'saksi' toprak saksı | 'teneke' zeytinyağı tenekesi */
    pot(o) { const s = o.s || 1, tin = o.kind ? o.kind === 'teneke' : seedOf(o) % 4 === 0; prop(tin ? 'teneke' : 'saksi', { ...o, yaw: o.yaw ?? seedOf(o) }, o.color || pick(o, SHOP_FLOWERS)); loc(o).pole(0, 0, (tin ? 0.15 : 0.22) * s, -0.1, 0.36 * s, 0, 'stone', false); return o; },
    bin(o) { if (o.kind === 'konteyner') return kit.container({ ...o, kind: 'cop' }); prop('cop', o); loc(o).pole(0, 0, 0.25, 0, 1.0, 0, 'metal', false); return o; },
    /** kind: 'bistro' ya da (verilmezse) örtülü kare masa; chairs 0-4; umbrella true/renk */
    cafeTable(o) {
      const bis = o.kind === 'bistro', n = o.chairs ?? 4, r = rng(seedOf(o)), col = o.color || pick(o, ['#2d6ea6', '#2d6ea6', '#3f7a5c', '#8a5a35', '#c8502b']), K = loc(o), W = frame(o); prop(bis ? 'bistro' : 'masa', o); bis ? K.pole(0, 0, 0.35, 0, 0.75, 0, 'wood', false) : K.solid(0, 0, 0.8, 0.8, 0, 0.74, 'wood');
      const table = { x: o.x, z: o.z, seats: [] }; kit.tables.push(table); for (let i = 0; i < n; i++) { const a = i * Math.PI / 2 + (bis ? 0.6 : 0) + r.range(-0.14, 0.14), d = 0.68 + r.range(0, 0.14), cx = Math.sin(a) * d, cz = Math.cos(a) * d, m = compose(new THREE.Matrix4(), cx, 0, cz, a + Math.PI + r.range(-0.2, 0.2)).premultiply(W), e = m.elements; addProp('sandalye', m, col); table.seats.push({ x: e[12], y: o.y || 0, z: e[14], yaw: Math.atan2(e[8], e[10]) }); const C = local(m, Math.atan2(e[8], e[10]), o.y || 0); C.solid(0, 0, 0.4, 0.38, 0, 0.465, 'wood'); C.solid(0, -0.21, 0.4, 0.07, 0.46, 0.88, 'wood', 0, 0, true); C.seat(0, 0.465, -0.02, { on: 0.21, back: 1, tip: 'masa' }); }
      if (o.umbrella) kit.umbrella({ x: o.x + Math.sin((o.yaw || 0) + 0.785) * 0.62, y: o.y, z: o.z + Math.cos((o.yaw || 0) + 0.785) * 0.62, yaw: o.yaw, color: typeof o.umbrella === 'string' ? o.umbrella : undefined }); return o;
    },
    chair(o) { prop('sandalye', o, o.color || '#2d6ea6'); const K = loc(o); K.solid(0, 0, 0.4, 0.38, 0, 0.465, 'wood'); K.seat(0, 0.465, -0.02, { on: 0.21, back: 1, tip: 'sandalye' }); return o; },
    umbrella(o) { prop('semsiye', o, o.color || pick(o, ['#c8502b', '#1747a6', '#2f6350', '#e0a526'])); const K = loc(o), { r, y0, y1, n } = SEMSIYE, pos = [0, y1, 0], idx = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283185; pos.push(Math.sin(a) * r, y0, Math.cos(a) * r); idx.push(0, i + 1, (i + 1) % n + 1); } K.surface(pos, idx, 'metal', new THREE.Matrix4()); ground.addShade({ x: o.x, z: o.z, w: r * 1.8, d: r * 1.8, y0: (o.y || 0) + y0 - 0.3, y1: (o.y || 0) + y1 + 0.2, yaw: o.yaw || 0 }); K.pole(0, 0, 0.27, -0.1, 0.06, 0, 'metal', false); K.pole(0, 0, 0.04, 0, y1 - 0.05, 0, 'metal', true); return o; },
    /** kind: 'sebze' | 'zeytin' */
    stall(o) { const v = o.kind ? (o.kind === 'zeytin' ? 1 : 0) : seedOf(o) % 2, K = loc(o); prop('tezgah' + v, o, o.color || pick(o, ['#c8302a', '#1747a6', '#2f6350', '#e0a526'])); K.solid(0, 0, 2.2, 1.0, 0, 0.92, 'wood'); K.profile(0, 0, TEZGAH.w, TEZGAH.d, TEZGAH.y0 - 0.03, [TEZGAH.y1, TEZGAH.y0], 'metal'); for (const x of [-1.05, 1.05]) for (const z of [-0.52, 0.52]) K.solid(x, z, 0.07, 0.07, 0, 2, 'wood', 0, 0, true); return o; },
    crate(o) { const f = o.fruit ?? o.fill ?? seedOf(o) % 2, s = o.s || 1; prop(f ? 'kasaMeyve' : 'kasa', o, typeof f === 'string' ? f : pick(o, ['#d8352f', '#f0a22c', '#6da33a', '#e9d24a', '#6b3f73'])); loc(o).solid(0, 0, 0.54 * s, 0.38 * s, 0, 0.27 * s, 'wood'); return o; },
    barrel(o) { prop('fici', o); loc(o).pole(0, 0, 0.31 * (o.s || 1), -0.05, 0.9 * (o.s || 1), 0, 'wood', false); return o; },
    /** kind: 'demir' | 'tas' */
    bollard(o) { const t = o.kind === 'tas'; prop(t ? 'tasDuba' : 'duba', o); loc(o).pole(0, 0, t ? 0.2 : 0.09, -0.1, t ? 0.54 : 0.88, 0, t ? 'stone' : 'metal'); return o; },
    net(o) { prop('ag', o); loc(o).solid(0.05, 0.05, 1.5, 1.0, 0, 0.26, 'sand'); return o; },
    /** kind: park-bikes.js PARK; hang: bu yükseklikteki kirişe seleden takılı durur (x, y, z kirişin yeridir). */
    bike(o) {
      const id = o.kind || pick(o, PARK), yaw = o.yaw || 0, p = o.hang ? saddlePose(id, o.hang) : { rx: 0, y: 0, z: 0 }, q = { x: o.x + Math.sin(yaw) * p.z, y: (o.y || 0) + p.y, z: o.z + Math.cos(yaw) * p.z, yaw };
      addProp('bisiklet_' + id, compose(new THREE.Matrix4(), q.x, q.y, q.z, yaw, p.rx, o.lean || 0), o.color || pick({ ...o, seed: seedOf(o) + 3 }, PARK_COLORS)); loc({ ...q, y: o.y }).solid(0, 0, 0.16, 1.7, 0, 0.85, 'metal', 0, 0, true); return o;
    },
    /** Sergi askısı: boyalı demir kiriş, bisikletler bir o yana bir bu yana seleden asılı. n bisiklet; kinds, colors: sırayla. */
    bikeRack(o) {
      const n = o.n || 4, L = n * 0.6 + 0.3, S = new Sculpt(), W = frame(o), K = loc(o); S.brush(o.frame || '#1f4f6e', { gloss: 0.5 }).tube([[-L / 2, 0.93, 0], [L / 2, 0.93, 0]], 0.03, 8); for (const s of [1, -1]) S.tube([[s * L / 2, 0.93, 0], [s * L / 2, 0.02, 0.34]], 0.024, 6).tube([[s * L / 2, 0.93, 0], [s * L / 2, 0.02, -0.34]], 0.024, 6).tube([[s * L / 2, 0.02, 0.4], [s * L / 2, 0.02, -0.4]], 0.02, 6);
      emit(S, W); K.solid(0, 0, L + 0.06, 0.12, 0, 0.96, 'metal', 0, 0, true); const c = Math.cos(o.yaw || 0), s = Math.sin(o.yaw || 0); for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * 0.6; kit.bike({ x: o.x + u * c, y: o.y, z: o.z - u * s, yaw: (o.yaw || 0) + (i % 2 ? Math.PI : 0), hang: 0.96, kind: o.kinds?.[i % o.kinds.length] || PARK[(i + seedOf(o)) % PARK.length], color: o.colors?.[i % o.colors.length] || PARK_COLORS[(i * 3 + seedOf(o)) % PARK_COLORS.length] }); }
      return o;
    },

    // ---- Yarış (kit-race.js); düzeni town-race.js'te
    /** Duran seyirci, çarpışmasız. tip: crowd-looks.js POSES sırası. Dönen sayı showFan içindir: yakındakinin yerini canlı kişi alır (life-fans.js). */
    fan(o) { const e = held(o); if (e) { addProp(e.ad, frame(e, e.s), o.esya); if (e.ad === 'puset') loc(e).solid(0, 0.9, 0.5, 0.9, -1.4, -0.4, 'metal', 0, 0, true); } crowd.push(prop('seyirci' + o.tip, o, dyeOf({ x: o.x, z: o.z, tip: o.tip, c: o.color }))); return crowd.length - 1; },
    /** Yerdeki açık çalgı kutusu, 0,92 x 0,3 m. */
    musicCase(o) { prop('calgiKutusu', o); return o; },
    showFan(i, on) { if (flushed && crowd[i] >= 0) solid.show(crowd[i], on); },
    photographer(o) { prop('fotografci', o, OWN_DYE.s_foto); loc(o).solid(0, 0, 0.5, 0.6, 0, 1.1, 'wood', 0, 0, true); return o; },
    /** Çelik bariyer, 2.3 m; +z ön yüzü. Panosu bezdir (town-race.js). */
    barrier(o) { prop('bariyer', o); loc(o).solid(0, 0, 2.3, 0.1, 0, 1.06, 'metal', 0, 0, true); return o; },
    hay(o) { prop('balya', o); const K = loc(o); K.solid(0, 0, 1, 0.5, -0.1, 0.46, 'grass'); for (const a of [0, Math.PI]) K.seat(0, 0.46, 0, { on: 0.25, tip: 'balya' }, a); return o; },
    foam(o) { prop('minder', o, o.color || '#1747a6'); loc(o).solid(0, 0, 1.5, 0.5, -0.1, 0.98, 'grass'); return o; },
    tent(o) { prop('cadir', o, o.color || '#1747a6'); const K = loc(o); for (const x of [-1.47, 1.47]) for (const z of [-1.47, 1.47]) K.solid(x, z, 0.08, 0.08, 0, 2.2, 'metal', 0, 0, true); K.solid(0, -0.42, 1.9, 0.65, 0, 0.78, 'wood'); K.surface([-1.5, 2.2, 1.5, 1.5, 2.2, 1.5, 1.5, 2.2, -1.5, -1.5, 2.2, -1.5, 0, 3.15, 0], [0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4], 'metal', new THREE.Matrix4()); ground.addShade({ x: o.x, z: o.z, w: 3, d: 3, y0: (o.y || 0) + 1.9, y1: (o.y || 0) + 3.15, yaw: o.yaw || 0 }); return o; },
    finishArch(o) { prop('sismeTak', o, o.color || '#e8402c'); const K = loc(o), { x, r } = Y.TAK; for (const e of [1, -1]) K.pole(e * x, 0, r, -0.2, 5, 0, 'metal', true); return o; },
    /** İpe dizili asma eşya. gap: aralık (m), colors: sırayla. Yeri town-overhead.js'te. */
    lanterns(o) { dizi('kagitFener', o); }, umbrellas(o) { dizi('asiliSemsiye', o); }, garland(o) { dizi('sarmasikDal', { gap: 0.8, colors: ['#ffffff'], ...o }); },
    /** Boyalı ince direk: ip bağlanacak duvar yoksa. */
    mast(o) { const S = new Sculpt(); S.at().use('paint').brush(o.color || '#1747a6').cyl(0.065, 0.045, 0, o.h, 7); S.brush('#f6efe0').cyl(0.1, 0.085, 0, 0.5, 7); S.use('fx').brush('#c99a35', { gloss: 0.9 }).at(0, o.h + 0.05, 0).blob(0.08, 0.08, 0.08, { detail: 0 }); emit(S, frame(o)); loc(o).pole(0, 0, 0.09, -0.2, o.h, 0, 'metal', true); return o; },
    /** Bir kerelik yontma nesne: build(S, K, o). */
    sculpt: (o, build) => carve(build)(o), startGate: carve(Y.startGate), grandstand: carve(Y.grandstand), podium: carve(Y.podium),

    // ---- Bitkiler
    /** tree({kind,...}) ya da tree('zeytin', {...}); s ölçek. Çeşitler: kit-plants.js TREES + 'bougainvillea' */
    tree(a, b) {
      const o = typeof a === 'string' ? { kind: a, ...b } : a, k = TREE_ALIAS[o.kind] || o.kind || 'olive'; if (k === 'bougainvillea') return kit.bougainvillea(o); const t = TREES[k]; if (!t) throw new Error('Bilinmeyen ağaç: ' + k);
      const r = rng(seedOf(o) * 17 + 3), s = (o.s || o.scale || 1) * r.range(0.9, 1.12), v = r.int(0, 1), W = compose(new THREE.Matrix4(), o.x, o.y || 0, o.z, o.yaw ?? r() * 6.283, 0, 0, s, s * r.range(0.94, 1.08), s); addProp(`tree_${k}${v}`, W, o.color);
      const trunk = { plane: [planeTrunk, 'cinar'], palm: [palmTrunk, 'bark'] }[k]; if (trunk) { const S = new Sculpt(); trunk[0](S.use(trunk[1] + (phonePath() ? '@cokyakin' : '')), v, s); emit(S, W); } if (t.r) { ground.addCylinder({ x: o.x, z: o.z, r: t.r * s, y0: (o.y || 0) - 0.5, y1: (o.y || 0) + t.h * s, mat: 'wood', noTop: true }); if (TAC[k]) bushes.push({ x: o.x, y: o.y || 0, z: o.z, k, s }); }
      else { const y = o.y || 0, yaw = Math.atan2(-W.elements[2], W.elements[0]), long = k === 'cit'; for (const u of long ? [-0.62, 0, 0.62] : [0]) bushes.push({ x: o.x + Math.cos(yaw) * u * s, y, z: o.z - Math.sin(yaw) * u * s, r: (long ? 0.62 : 0.8) * s, h: (long ? 1.12 : 1.15 * (LOW_H[k] || 1)) * s }); } // gövdesiz çalı çarpışmaz; oturanın kamerası içine girmesin (game/oturma.js)
      return o;
    },
    /** Duvara tırmanan begonvil; ön yüzü +z, w x h alanı doldurur. */
    bougainvillea(o) { const { w = 2.4, h = 2.8, color = pick(o, ['#d2307f', '#c72a78', '#d2307f', '#e0662c', '#efe6ee']) } = o, r = rng(seedOf(o) * 11 + 1), W = frame(o); { const c = Math.cos(o.yaw || 0), q = Math.sin(o.yaw || 0); for (const [u, y0, y1] of vineColumns(w, h)) bushes.push({ x: o.x + u * c + VINE_Z * q, y: (o.y || 0) + y0, z: o.z - u * q + VINE_Z * c, r: VINE_R, h: y1 - y0 }); } const n = Math.ceil(h / 0.62 / VINE); for (let j = 0; j < n; j++) { const t = (j + 0.5) / n, ww = w * (0.22 + 0.78 * Math.min(1, t * 1.5)), m = Math.max(1, Math.round(ww / 0.8 / VINE)); for (let i = 0; i < m; i++) { if (m > 1 && t < 0.9 && r.chance(0.12)) continue; const s = r.range(0.75, 1.1) * VINE; addProp('begonvil', compose(new THREE.Matrix4(), (i - (m - 1) / 2) * 0.8 * VINE + r.range(-0.14, 0.14), 0.25 + t * (h - 0.3) + r.range(-0.12, 0.12), 0.12, r.range(-0.5, 0.5), 0, r() * 6, s, s, s * 0.6 / VINE).premultiply(W), color); } } const S = new Sculpt(); S.brush('#6b5340'); for (const e of [-0.12, 0.1]) S.tube([[e, -0.2, 0.12], [e * 2 + 0.05, h * 0.3, 0.07], [e * 5, h * 0.7, 0.07]], [0.05, 0.035, 0.015], 5, false); emit(S, W); return o; },

    // ---- Taşıtlar
    /** kind: 'sahin' | 'hatch' | 'kamyonet' */
    car(o) { const k = o.kind && CARS[o.kind] ? o.kind : pick(o, ['sahin', 'hatch', 'sahin', 'hatch', 'kamyonet']), c = CARS[k], K = loc(o), W = frame(o); prop('car_' + k, o, o.color || pick({ ...o, seed: seedOf(o) + 5 }, CAR_COLORS)); K.profile(0, 0, c.W, c.L, 0.16, sampleTop(c.top, c.L), 'metal'); const text = o.plate || pick(o, PLATES); for (const [z, y] of c.plate) signs.add({ matrix: compose(new THREE.Matrix4(), 0, y, z, z > 0 ? 0 : Math.PI).premultiply(W), w: 0.48, h: 0.11, style: 'plate', text, depth: 0 }); return o; },
    scooter(o) { prop('scooter', o, o.color || pick(o, ['#c8302a', '#8fb4c4', '#f4f1e8', '#e0a526', '#2f6350'])); const K = loc(o); K.solid(0, -0.45, 0.42, 0.85, 0, 0.82, 'metal'); K.solid(0, 0.3, 0.42, 0.66, 0, 0.95, 'metal', 0, 0, true); return o; },
    /** kind: 'tekne' 7 m balıkçı | 'sandal' 4 m. y su çizgisi (karada zemin + 0.6 / 0.22). */
    boat(o) { const small = o.kind === 'sandal'; prop(small ? 'sandal' : 'tekne', o, o.color || pick(o, ['#1f5f8b', '#2f6350', '#c8502b', '#e0a526', '#12a0a8'])); const K = loc(o); if (small) { K.solid(0, -0.45, 1.36, 2.9, -0.2, 0.46, 'wood'); K.solid(0, 1.4, 0.7, 0.8, -0.1, 0.62, 'wood'); } else { K.solid(0, -1.1, 2.3, 4.2, -0.5, 0.76, 'wood'); K.solid(0, 1.65, 1.6, 1.3, -0.4, 1.0, 'wood'); K.solid(0, 2.75, 0.7, 0.9, -0.1, 1.25, 'wood'); K.solid(0, -0.1, 1.74, 2.06, 0.76, 1.93, 'wood'); } return o; },
    /** Yokuş servisi: arkasında bisiklet askılı minibüs. Yokuşta dört tekeri de yola basar. */
    shuttleVan(o) { const yaw = o.yaw || 0, [zf, , zr] = axles('dolmus').at.map(p => p[2]), [yf, yr] = [zf, zr].map(d => ground.height(o.x + Math.sin(yaw) * d, o.z + Math.cos(yaw) * d, (o.y || 0) + 1)), m = (yf - yr) / (zf - zr), y = yf - m * zf, W = compose(new THREE.Matrix4(), o.x, y, o.z, yaw, -Math.atan(m)), K = local(W, yaw, y); addProp('dolmus', W, o.color || '#fbf7ee'); for (const h of HANG) K.detail('bisiklet_' + h.id, compose(new THREE.Matrix4(), ...hangAt(h)), h.color); K.profile(0, DOLMUS.off, DOLMUS.W, DOLMUS.L, 0.2 - Math.abs(m) * DOLMUS.L / 2, sampleTop(DOLMUS.top.map(([z, h]) => [z - DOLMUS.off, h + m * z]), DOLMUS.L), 'metal'); const put = (x, y, z, yaw, s) => signs.add({ matrix: compose(new THREE.Matrix4(), x, y, z, yaw).premultiply(W), depth: 0.01, ...s }); const text = o.text || 'Cresta'; for (const s of [1, -1]) put(s * 1.022, 1.06, -0.4, s * Math.PI / 2, { w: 1.5, h: 0.24, style: 'service', text }); put(0, 2.58, 1.02, 0, { w: 1.24, h: 0.26, style: 'service', text, bg: '#1747a6', fg: '#ffffff' }); put(0, 2.58, 0.92, Math.PI, { w: 1.24, h: 0.26, style: 'service', text, bg: '#1747a6', fg: '#ffffff' }); put(0, 0.42, 2.7, 0, { w: 0.48, h: 0.11, style: 'plate', text: 'SC 2026' }); return o; },

    // ---- Tabelalar
    /**
     * Mavi emaye sokak tabelası. y zemindeyse direkli, y duvarda asılıysa (zeminden > 1.2 m) tabelanın merkezi sayılır.
     * wall: true/false ile elle seçilebilir.
     */
    streetSign(o) { const wall = o.wall ?? hung(o), w = o.w || 0.72, h = w * 0.3, y = (o.y || 0) + (wall ? 0 : 2.45), S = new Sculpt(), W = frame(o); const cy = wall ? 0 : 2.45; S.brush('#dfe3e4', { gloss: 0.6 }).box(-w / 2 - 0.012, w / 2 + 0.012, cy - h / 2 - 0.012, cy + h / 2 + 0.012, wall ? 0 : -0.012, wall ? 0.018 : 0.012); if (!wall) { S.brush('#8d9296', { gloss: 0.6 }).cyl(0.03, 0.03, -0.3, 2.66, 8); S.at(0, 2.66, 0).blob(0.045, 0.045, 0.045, { detail: 0 }); loc(o).pole(0, 0, 0.04, -0.3, 2.66, 0, 'metal'); } emit(S, W); signs.add({ matrix: compose(new THREE.Matrix4(), 0, cy, wall ? 0.03 : 0.034).premultiply(W), w, h, style: 'street', text: o.text, sub: o.sub || '', depth: 0 }); if (!wall) signs.add({ matrix: compose(new THREE.Matrix4(), 0, cy, -0.034, Math.PI).premultiply(W), w, h, style: 'street', text: o.text, sub: o.sub || '', depth: 0 }); return { ...o, y }; },
    /** Genel tabela. style: 'shop' | 'trail' | 'warn' | 'flat' | 'plaque'. Direkli/duvar kuralı streetSign ile aynı. */
    /** Tebeşir izi (style: 'seksek'). yere: true ise düz zemine serilir. */
    decal(o) { signs.add({ matrix: compose(new THREE.Matrix4(), o.x, o.y || 0, o.z, o.yaw || 0, o.yere ? -Math.PI / 2 : 0), w: o.w || 2, h: o.h || 0.7, style: o.style, text: o.text || '', depth: 0.02 }); return o; },
    sign(o) { const style = o.style || (o.kind === 'uyari' ? 'warn' : o.kind === 'parkur' ? 'trail' : o.kind || 'shop'), sz = { shop: [2.2, 0.5], trail: [1.1, 0.3], warn: [0.6, 0.6], flat: [1.6, 0.4], plaque: [0.9, 0.4] }[style] || [2, 0.5], w = o.w || sz[0], h = o.h || sz[1], wall = o.wall ?? hung(o), cy = wall ? 0 : (o.height || 1.7), S = new Sculpt(), W = frame(o), K = loc(o); S.brush(style === 'trail' ? '#6b4a30' : '#4c5356', { gloss: 0.3 }).box(-w / 2 - 0.03, w / 2 + 0.03, cy - h / 2 - 0.03, cy + h / 2 + 0.03, wall ? 0 : -0.03, wall ? 0.05 : 0.03); if (!wall) { for (const x of w > 1.3 ? [-w / 2 + 0.12, w / 2 - 0.12] : [0]) { S.brush(style === 'trail' ? '#7a5537' : '#5a6063', { gloss: 0.3 }).box(x - 0.04, x + 0.04, -0.4, cy + h / 2 + 0.1, -0.11, -0.03, 'b'); K.solid(x, -0.07, 0.09, 0.09, -0.4, cy + h / 2 + 0.1, 'wood', 0, 0, true); } K.solid(0, 0, w + 0.06, 0.07, cy - h / 2 - 0.03, cy + h / 2 + 0.03, 'wood', 0, 0, true); } emit(S, W); signs.add({ matrix: compose(new THREE.Matrix4(), 0, cy, wall ? 0.062 : 0.042).premultiply(W), w, h, style, text: o.text || '', sub: o.sub || '', bg: o.bg || o.color, fg: o.fg, depth: 0 }); return o; },

    // ---- Çizgisel öğeler
    railing: span((S, K, l, dy, o) => L.railing(S, K, l, dy, { lite: low, ...o })), wall: span(L.wall),
    /** Elektrik/telefon teli ya da ip; çarpışmasız. */
    cable(o) { const [ax, ay, az] = o.from, [bx, by, bz] = o.to, len = Math.hypot(bx - ax, by - ay, bz - az), sag = o.sag ?? len * 0.035, S = new Sculpt(), P = [], n = 10; for (let i = 0; i <= n; i++) { const t = i / n; P.push([ax + (bx - ax) * t, ay + (by - ay) * t - sag * 4 * t * (1 - t), az + (bz - az) * t]); } const W = new THREE.Matrix4().setPosition(ax, 0, az); for (const p of P) { p[0] -= ax; p[2] -= az; } S.brush(o.color || '#2a2c2e').tube(P, o.r || 0.012, 3, false); emit(S, W); return o; },
    /** İki uç arasında çamaşır ipi (uç yükseklikleri ip yüksekliğidir). */
    laundry(o) { const from = o.from || [o.x - Math.cos(o.yaw || 0) * (o.w || 3) / 2, (o.y || 0) + 2.1, o.z + Math.sin(o.yaw || 0) * (o.w || 3) / 2], to = o.to || [o.x + Math.cos(o.yaw || 0) * (o.w || 3) / 2, (o.y || 0) + 2.1, o.z - Math.sin(o.yaw || 0) * (o.w || 3) / 2], len = Math.hypot(to[0] - from[0], to[2] - from[2]), sag = o.sag ?? len * 0.03, yaw = Math.atan2(-(to[2] - from[2]), to[0] - from[0]), r = rng(o.seed || Math.round(from[0] * 3 + from[2] * 5) + 77); kit.cable({ from, to, sag, color: '#e8e2d2', r: 0.008 }); if (!o.from) { const S = new Sculpt(), K = loc(o), w = (o.w || 3) / 2; S.brush('#8d9296', { gloss: 0.5 }); for (const x of [-w, w]) { S.box(x - 0.03, x + 0.03, -0.2, 2.2, -0.03, 0.03, 'b'); K.solid(x, 0, 0.07, 0.07, -0.2, 2.2, 'metal', 0, 0, true); } emit(S, frame(o)); }
      const W = { tisort: 0.8, havlu: 0.62, carsaf: 1.65, pantolon: 0.55 }, col = ['#f4f1e8', '#f4f1e8', '#8fb4c4', '#d8352f', '#ffc629', '#2d6ea6', '#e2a4b4', '#6d9a86', '#e0662c']; for (let x = 0.35; x < len - 0.4;) { const k = r.pick(['tisort', 'tisort', 'havlu', 'carsaf', 'pantolon']), w = W[k]; if (x + w > len - 0.25) { x += 0.3; continue; } const t = (x + w / 2) / len; addProp(k, compose(new THREE.Matrix4(), from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t), from[2] + (to[2] - from[2]) * t, yaw), k === 'pantolon' ? r.pick(['#2f4a66', '#3a3f44', '#7d6a4c']) : r.pick(col)); x += w + r.range(0.08, 0.3); } return o; },
    /** Sokak üstü renkli flama dizisi. light: flamaların arasında gece yanan ampuller. */
    bunting(o) {
      const [ax, ay, az] = o.from, [bx, by, bz] = o.to, len = Math.hypot(bx - ax, bz - az), sag = o.sag ?? len * 0.05, n = Math.round(len / 0.42), yaw = Math.atan2(-(bz - az), bx - ax), y = t => ay + (by - ay) * t - sag * 4 * t * (1 - t); kit.cable({ ...o, sag, color: '#e8e2d2', r: 0.008 });
      const S = new Sculpt(), W = new THREE.Matrix4().setPosition((ax + bx) / 2, 0, (az + bz) / 2); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; S.at((bx - ax) * (t - 0.5), y(t), (bz - az) * (t - 0.5), yaw); flama(S, BUNTING[i % 5]); } emit(S, W);
      if (o.light) for (let i = 5; i + 4 < n; i += 9) { const t = i / n; addProp('ampul', compose(new THREE.Matrix4(), ax + (bx - ax) * t, y(t), az + (bz - az) * t, yaw, 0, Math.atan2(by - ay - sag * 4 * (1 - 2 * t), len))); } return o;
    },
    /** Tente. y duvara bağlanma yüksekliği (zeminden > 1.2 m); y zemindeyse 2.5 m'ye direkli kurulur. */
    awning(o) { const free = !(o.wall ?? hung(o)), W = compose(new THREE.Matrix4(), o.x, (o.y || 0) + (free ? 2.5 : 0), o.z, o.yaw || 0), S = new Sculpt(); L.awning(S, local(W, o.yaw || 0, (o.y || 0) + (free ? 2.5 : 0)), { ...o, depth: o.depth || o.d || 1.3, posts: free ? 2.5 : false }); emit(S, W); return o; },
    /** Düz renk bayrak; renk verilmezse flamaların renklerinden biri. pole false ise yalnız kumaş (y üst kenar). */
    flag(o) { const h = o.h || 6, s = o.s || 1; if (o.pole !== false) { const S = new Sculpt(); S.use('plaster').brush('#dcc49a').box(-0.3, 0.3, -0.4, 0.3, -0.3, 0.3, 'b').use('fx').at(0, h, 0).brush('#c99a35', { gloss: 0.9 }).blob(0.07); emit(S, frame(o)); addProp('direk', compose(new THREE.Matrix4(), 0, 0.3, 0).scale(new THREE.Vector3(1, (h - 0.3) / 3, 1)).premultiply(frame(o))); const K = loc(o); K.solid(0, 0, 0.6, 0.6, -0.4, 0.3, 'stone'); K.pole(0, 0, 0.05, 0.3, h, 0, 'metal'); } addProp('bayrak', compose(new THREE.Matrix4(), 0.04, o.pole === false ? 0 : h - 0.1, 0, 0, 0, 0, s).premultiply(frame(o)), o.color || pick(o, BUNTING)); return o; },

    // ---- Yapılar
    arch: carve((S, K, o) => { const r = L.arch(S, K, o); return { ...r, top: (o.y || 0) + r.top }; }), fountain: carve(L.fountain), well: carve(L.well), clockTower: carve(L.clockTower), windmill: carve(L.windmill), kiosk: carve(L.kiosk), pergola: carve((S, K, o) => L.pergola(S, K, { ...o, seed: seedOf(o) })), billboard: carve(L.billboard),
    /** kind: 'cop' belediye çöp konteyneri; aksi hâlde 20 ft yük konteyneri. */
    container: o => { if (o.kind !== 'cop') return carve(L.container)(o); prop('copKonteyner', o, o.color || '#3f7a5c'); const K = loc(o); K.profile(0, 0, 1.02, 1.34, 0.18, [1.16, 1.16], 'metal', Math.PI / 2); K.profile(0, 0, 1.32, 1.1, 1.1, [1.14, 1.26, 1.345, 1.375, 1.345, 1.26, 1.14], 'metal'); return o; },
    /** Ahşap kicker: +z yönünde yükselir, taban y. Dönen: {lipY, lipAngle}. curve 0 düz, 1 parabol (varsayılan 0.5). */
    kicker: carve((S, K, o) => { const r = L.kicker(S, K, o); return { lipY: (o.y || 0) + r.lipY, lipAngle: r.lipAngle }; }),
    /** Rampayı basamakların üstünde taşıyan tahta köprü; yalnız inişi olan merdivende. */
    perch: carve(L.perch),

    /** Saati ayarlar (0..24). Kadranlar bunu gösterir. */
    setClock(h) { const m = Math.floor(h * 60); if (m !== clockMin) { clockMin = m; turnHands(); } },
    /** Türü verilen eşyayı çarpışmasız koyar (deneme sayfaları). */
    put: prop, flush, update,
  };
  kit.ramp = o => kit.kicker(o); kit.woodKicker = kit.ramp; kit.table = kit.cafeTable;

  const Z = new THREE.Matrix4();
  function turnHands() { for (const h of hands) { const a = h.type === 'akrep' ? clockMin / 720 : (clockMin % 60) / 60; M.copy(h.base).multiply(Z.makeRotationZ(-a * Math.PI * 2)); if (h.at !== undefined) solid.move(h.at, M); else props[h.id].matrix.copy(M); } }

  /**
   * Yerleştirme bitti: eşyalar iki sürüye dökülür (kit-gather.js). İşçiler açıksa hesap orada yapılır; ağlar ve malzemeler hemen kurulur ki
   * gölgelendiriciler derlenmeye başlasın, veriler gelince dolar. Dönen söz o zaman çözülür. İşçi yoksa her şey çağrı bitmeden yerindedir.
   * hot: pişmiş dünya (pismis.js). Sürüler hazırdır, kit boştur; tabela, pervane, akrep ve lambalar oradaki listeden kurulur.
   */
  function flush(hot = null) {
    if (flushed) return Promise.resolve(); flushed = true; const { esya: herd, kit: K, ibre: H } = hot || {};
    if (K) { for (const s of K.signs) signs.add({ ...s, matrix: new THREE.Matrix4().fromArray(s.matrix) }); for (const r of K.rotors) addRotor(shapeOf(r), new THREE.Matrix4().fromArray(r.base)); hands.push(...H.hands.map(h => ({ ...h, base: new THREE.Matrix4().fromArray(h.base) }))); crowd.push(...H.crowd); lamps.push(...K.lamps); stat = K.stat; clockMin = H.clock; }
    else if (baking) keep('kit', { signs: signs.items.map(s => ({ ...s, matrix: s.matrix.toArray() })), rotors: rotors.map(r => ({ base: r.base.toArray(), index: r.mesh.geometry.index?.array, attributes: Object.entries(r.mesh.geometry.attributes).map(([k, a]) => [k, a.array, a.itemSize, a.normalized]) })), lamps, stat: { ...stat, props: props.length } }); if (!K) turnHands(); const clock = clockMin, job = () => kitJob({ props, trims: [...trim.values()], nearTrims: [...trimNear.values()], low, lodK, px: pixelOf(quality) });
    const mount = (w, name, map) => { w.open({ name, material: createFxMaterial(U, map, w.uniforms), depth: quality.shadows ? createFxDepth(U, map, w.uniforms) : null }); for (const m of [w.mesh, w.shade, w.shadeFar]) if (m) scene.add(m); };
    const fill = r => {
      for (const [w, d, name, map] of [[solid, r.solid, 'esyalar', null], [leaves, r.leaves, 'yapraklar', leafMap]]) if (d.n) { if (!w.mesh) mount(w, name, map); w.take(d).fillFarShade(240 * lodK); } // uzak gölge haritasında doku noktası 28 cm: iri eşyanın en sade hâli yeter
      if (!K) { for (const h of hands) h.at = r.ids[h.id]; crowd.forEach((id, i) => { crowd[i] = r.ids[id]; }); keep('ibre', { clock, crowd, hands: hands.map(h => ({ type: h.type, at: h.at, base: h.base.toArray() })) }); stat.props = props.length; } props.length = 0; trim.clear(); if (clockMin !== clock) turnHands(); // liste artık sürüdedir
    };
    // Kuşbakışı harita karosu: o çizim için liste düzlemsel kameraya göre kurulur, sonraki kare kendi listesine döner
    const before = scene.onBeforeRender; scene.onBeforeRender = function (r, sc, cam, target) { before.call(this, r, sc, cam, target); if (cam.isOrthographicCamera) for (const w of [solid, leaves]) if (w.near) w.fillTop(cam, 90 * lodK); };
    signs.flush(scene);
    for (const r of rotors) { r.mesh.matrix.copy(r.base); r.mesh.matrixWorldNeedsUpdate = true; }
    if (!herd && !hired()) { fill(keep('esya', gatherKit(job()))); return Promise.resolve(); }
    mount(solid, 'esyalar', null); mount(leaves, 'yapraklar', leafMap); if (herd) { fill(herd); return Promise.resolve(); } const j = job(); return ask('boyaci', 'esya', j, () => gatherKit(job()), { move: jobBuffers(j) }).then(fill);
  }
  const last = new THREE.Vector3(1e9, 0, 0);
  function update(dt, view) {
    U.uKitTime.value += dt; U.uKitGlow.value = 0.1 + 2.3 * nightK(); if (view?.hour !== undefined) kit.setClock(view.hour);
    for (const r of rotors) { r.a = (r.a + dt * 0.55) % (Math.PI * 2); r.mesh.matrix.copy(r.base).multiply(Z.makeRotationZ(r.a)); r.mesh.matrixWorldNeedsUpdate = true; }
    const cam = view?.camera; if (!cam || !flushed) return; const e = cam.matrixWorld.elements, eye = view.player?.pos || last, at = view.player?.sunAt; last.set(e[12], e[13], e[14]);
    if (solid.near) { solid.update(cam); solid.updateShade(eye.x, eye.z, 42, low ? 23 : 0, at); } if (leaves.near) { leaves.update(cam); leaves.updateShade(eye.x, eye.z, 42, low ? 23 : 0, at); }
  }
  return kit;
}
