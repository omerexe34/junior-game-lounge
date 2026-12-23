import * as THREE from 'three';
import { rng } from '../core/math.js';
import { Sculpt, compose, toBatchGeometry, toFxGeometry, appendBuf, newBuf, createFxMaterial, createFxDepth, nightK } from './kit-mesh.js';
import { STEPS, pixelOf, sortByWidth, triWidths } from './lod.js';
import { Swarm } from './swarm.js';
import { coarsenLeaves, coarsenSolid, coarsenTree, solidOnly } from './kit-lod.js';
import { createSigns } from './kit-signs.js';
import { buildHouse } from './kit-house.js';
import { PROPS, SEMSIYE, TEZGAH, flama } from './kit-props.js';
import { TREES, TREE_ALIAS, planeTrunk } from './kit-plants.js';
import { phonePath } from './materials.js';
import { CARS, DOLMUS, HANG, hangAt, sampleTop } from './kit-vehicles.js';
import { PARK, PARK_COLORS, saddlePose } from './park-bikes.js';
import * as L from './kit-landmarks.js';
export { kickerProfile, kickerCurve } from './kit-landmarks.js';
/**
 * Bina ve şehir eşyası kiti. Her parça hem çizer hem çarpışma ekler (API: docs/MIMARI.md).
 * Çizim yolları:
 *  - sıva/taş/kiremit/ahşap  -> batch (dünyanın ortak parçaları)
 *  - boyalı her şey (kapı, kepenk, korkuluk, cam) -> 'trim': 24 m'lik parçalar hâlinde gövde sürüsüne katılır
 *  - tekrarlı eşya ve cephe ayrıntısı -> iki sürü (gövde / yaprak, swarm.js): her biri tek çizim, eşya eşya ayıklanır ve sadeleşir
 *  - yazılar -> tek atlas, tek ağ
 */
const SHOP_FLOWERS = ['#d8352f', '#e2557f', '#f4f1e8', '#c72a78', '#ffc629'];
const CAR_COLORS = ['#f4f1e8', '#c9ccd0', '#c8302a', '#1f5f8b', '#2f6350', '#e0a526', '#7c2f34', '#8fb4c4', '#2b2d30'];
const PLATES = ['10 ZY 482', '10 AB 317', '35 CUN 08', '10 KZD 64', '34 FR 526', '10 ME 971'];
const HOUSE_MAT = { plaster: 'plaster', stoneWall: 'stoneWall', concrete: 'concrete' };

export function createKit({ scene, batch, ground, quality = {}, mats = {} }) {
  const U = { uKitTime: { value: 0 }, uKitGlow: { value: 0.1 } }, fx = createFxMaterial(U), leafMap = mats.leafcard?.map || null, solid = new Swarm(), leaves = new Swarm(), signs = createSigns(quality.level === 'low' ? 512 : 1024), trim = new Map(), props = [], rotors = [], hands = [], lamps = [], M = new THREE.Matrix4();
  const CHUNK = 72, TRIM = 24, low = quality.level === 'low', lodK = { low: 0.65, mid: 0.85, high: 1 }[quality.level] ?? 1; let flushed = false, clockMin = 17 * 60 + 10, stat = { houses: 0, tris: 0 };

  const seedOf = o => o.seed ?? Math.abs(Math.round(o.x * 7.3 + o.z * 13.7 + (o.y || 0))) + 1;
  const addProp = (type, matrix, color = '#ffffff') => { if (flushed) throw new Error('kit.flush sonrası eşya eklenemez: ' + type); if (!PROPS[type]) throw new Error('Kitte böyle bir eşya yok: ' + type); props.push({ type, matrix, color }); return props.length - 1; };
  const trimAdd = (buf, matrix) => { const e = matrix.elements, k = Math.floor(e[12] / CHUNK) + '|' + Math.floor(e[14] / CHUNK); let B = trim.get(k); if (!B) trim.set(k, B = newBuf()); appendBuf(B, buf, matrix); };
  /** Sculpt çıktısını ilgili malzeme kovalarına dağıtır. Kova adı 'malzeme@bant' olabilir (batch.band). */
  const emit = (S, matrix) => { for (const k in S.bufs) { const b = S.bufs[k]; if (!b.i.length) continue; if (k === 'fx') trimAdd(b, matrix); else { const [m, band] = k.split('@'); batch.band = band || null; batch.geo(toBatchGeometry(b), HOUSE_MAT[m] || m, matrix); batch.band = null; } } };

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
      block(base, w, d, y0, y1) { T.multiplyMatrices(W, base); const q = T.elements; ground.addBox({ x: q[12], z: q[14], w, d, y0: y + y0, y1: y + y1, yaw: Math.atan2(q[8], q[10]), mat: 'tile' }); },
      detail(type, m, color) { return addProp(type, m.premultiply(W), color); },
      sign(o) { o.matrix.premultiply(W); signs.add(o); },
      awning(m, w, depth, color, drop) { const w2 = m.premultiply(W), S = new Sculpt(), q = w2.elements; L.awning(S, local(w2, Math.atan2(q[8], q[10]), q[13]), { w, depth, color, drop }); emit(S, w2); },
      rotor(m, build) { const S = new Sculpt(); build(S); const mesh = new THREE.Mesh(toFxGeometry(S.bufs.fx), fx); mesh.matrixAutoUpdate = false; mesh.castShadow = true; rotors.push({ mesh, base: m.premultiply(W), a: rotors.length }); scene.add(mesh); },
      hand(type, m) { m.premultiply(W); hands.push({ type, base: m.clone(), id: addProp(type, m) }); },
      emit, local,
    }; return K;
  }
  const frame = (o, s = 1) => compose(new THREE.Matrix4(), o.x, o.y || 0, o.z, o.yaw || 0, 0, 0, s);
  const loc = o => local(frame(o), o.yaw || 0, o.y || 0);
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
  const prop = (type, o, color) => addProp(type, frame(o, SCALED.has(type) ? o.s || 1 : 1), color);

  const kit = {
    lamps, material: fx, swarms: { solid, leaves }, lite: low,
    get stats() { return { ...stat, props: props.length, solid: solid.stats, leaves: leaves.stats }; },
    /** Kare temposu yükü azaltınca eşya erken sadeleşir ve kaybolur. k: 2 tam, 1 az, 0 en az. */
    setDetail(k) { const r = [0.6, 0.8, 1][k] ?? 1; solid.setReach(r); leaves.setReach(r); },
    house(o) { const r = buildHouse(o, { local, lite: low }); stat.houses++; stat.tris += r.tris; return r; },

    // ---- Küçük eşyalar
    /** kind: 'direk' (varsayılan) | 'duvar'. Işık noktası kit.lamps listesine eklenir. */
    lamp(o) { const wall = o.kind === 'duvar' || o.kind === 'wall', yaw = o.yaw || 0; prop(wall ? 'duvarLambasi' : 'lamba', o); if (!wall) loc(o).pole(0, 0, 0.13, -0.2, 3.5, 0, 'metal'); const r = wall ? 0.3 : 0.66; lamps.push({ x: o.x + Math.sin(yaw) * r, y: (o.y || 0) + (wall ? -0.1 : 3.1), z: o.z + Math.cos(yaw) * r }); return o; },
    bench(o) { prop('bank', o); const K = loc(o); K.solid(0, 0.03, 1.72, 0.42, -0.1, 0.455, 'wood'); K.solid(0, -0.235, 1.72, 0.1, 0.45, 0.88, 'wood'); return o; },
    /** w: boy (m, varsayılan 1.28) */
    planter(o) { const w = o.w || 1.28; addProp('tekneSaksi', compose(new THREE.Matrix4(), o.x, o.y || 0, o.z, o.yaw || 0, 0, 0, w / 1.28, 1, 1), o.color || pick(o, SHOP_FLOWERS)); loc(o).solid(0, 0, w, 0.52, -0.2, 0.5, 'stone'); return o; },
    /** kind: 'saksi' toprak saksı | 'teneke' zeytinyağı tenekesi */
    pot(o) { const s = o.s || 1, tin = o.kind ? o.kind === 'teneke' : seedOf(o) % 4 === 0; prop(tin ? 'teneke' : 'saksi', { ...o, yaw: o.yaw ?? seedOf(o) }, o.color || pick(o, SHOP_FLOWERS)); loc(o).pole(0, 0, (tin ? 0.15 : 0.22) * s, -0.1, 0.36 * s, 0, 'stone', false); return o; },
    bin(o) { if (o.kind === 'konteyner') return kit.container({ ...o, kind: 'cop' }); prop('cop', o); loc(o).pole(0, 0, 0.25, 0, 1.0, 0, 'metal', false); return o; },
    /** kind: 'cay' (örtülü kare masa) | 'bistro'; chairs 0-4; umbrella true/renk */
    cafeTable(o) {
      const bis = o.kind === 'bistro', n = o.chairs ?? 4, r = rng(seedOf(o)), col = o.color || pick(o, ['#2d6ea6', '#2d6ea6', '#3f7a5c', '#8a5a35', '#c8502b']), K = loc(o), W = frame(o); prop(bis ? 'bistro' : 'masa', o); bis ? K.pole(0, 0, 0.35, 0, 0.75, 0, 'wood', false) : K.solid(0, 0, 0.8, 0.8, 0, 0.74, 'wood');
      for (let i = 0; i < n; i++) { const a = i * Math.PI / 2 + (bis ? 0.6 : 0) + r.range(-0.14, 0.14), d = 0.68 + r.range(0, 0.14), cx = Math.sin(a) * d, cz = Math.cos(a) * d, m = compose(new THREE.Matrix4(), cx, 0, cz, a + Math.PI + r.range(-0.2, 0.2)).premultiply(W), e = m.elements; addProp('sandalye', m, col); const C = local(m, Math.atan2(e[8], e[10]), o.y || 0); C.solid(0, 0, 0.4, 0.38, 0, 0.465, 'wood'); C.solid(0, -0.21, 0.4, 0.07, 0.46, 0.88, 'wood', 0, 0, true); }
      if (o.umbrella) kit.umbrella({ x: o.x + Math.sin((o.yaw || 0) + 0.785) * 0.62, y: o.y, z: o.z + Math.cos((o.yaw || 0) + 0.785) * 0.62, yaw: o.yaw, color: typeof o.umbrella === 'string' ? o.umbrella : undefined }); return o;
    },
    chair(o) { prop('sandalye', o, o.color || '#2d6ea6'); loc(o).solid(0, 0, 0.4, 0.38, 0, 0.465, 'wood'); return o; },
    umbrella(o) { prop('semsiye', o, o.color || pick(o, ['#c8502b', '#1747a6', '#2f6350', '#e0a526'])); const K = loc(o), { r, y0, y1, n } = SEMSIYE, pos = [0, y1, 0], idx = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283185; pos.push(Math.sin(a) * r, y0, Math.cos(a) * r); idx.push(0, i + 1, (i + 1) % n + 1); } K.surface(pos, idx, 'metal', new THREE.Matrix4()); K.pole(0, 0, 0.27, -0.1, 0.06, 0, 'metal', false); K.pole(0, 0, 0.04, 0, y1 - 0.05, 0, 'metal', true); return o; },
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

    // ---- Bitkiler
    /** tree({kind,...}) ya da tree('zeytin', {...}); s ölçek. Çeşitler: kit-plants.js TREES + 'bougainvillea' */
    tree(a, b) {
      const o = typeof a === 'string' ? { kind: a, ...b } : a, k = TREE_ALIAS[o.kind] || o.kind || 'olive'; if (k === 'bougainvillea') return kit.bougainvillea(o); const t = TREES[k]; if (!t) throw new Error('Bilinmeyen ağaç: ' + k);
      const r = rng(seedOf(o) * 17 + 3), s = (o.s || o.scale || 1) * r.range(0.9, 1.12), v = r.int(0, 1), W = compose(new THREE.Matrix4(), o.x, o.y || 0, o.z, o.yaw ?? r() * 6.283, 0, 0, s, s * r.range(0.94, 1.08), s); addProp(`tree_${k}${v}`, W);
      if (k === 'plane') { const S = new Sculpt(); planeTrunk(S.use(phonePath() ? 'cinar@cokyakin' : 'cinar'), v, s); emit(S, W); } if (t.r) ground.addCylinder({ x: o.x, z: o.z, r: t.r * s, y0: (o.y || 0) - 0.5, y1: (o.y || 0) + t.h * s, mat: 'wood', noTop: true }); return o;
    },
    /** Duvara tırmanan begonvil; ön yüzü +z, w x h alanı doldurur. */
    bougainvillea(o) { const { w = 2.4, h = 2.8, color = pick(o, ['#d2307f', '#c72a78', '#d2307f', '#e0662c', '#efe6ee']) } = o, r = rng(seedOf(o) * 11 + 1), W = frame(o); const n = Math.ceil(h / 0.62); for (let j = 0; j < n; j++) { const t = (j + 0.5) / n, ww = w * (0.22 + 0.78 * Math.min(1, t * 1.5)), m = Math.max(1, Math.round(ww / 0.8)); for (let i = 0; i < m; i++) { if (t < 0.9 && r.chance(0.12)) continue; const s = r.range(0.75, 1.1); addProp('begonvil', compose(new THREE.Matrix4(), (i - (m - 1) / 2) * 0.8 + r.range(-0.14, 0.14), 0.25 + t * (h - 0.3) + r.range(-0.12, 0.12), 0.12, r.range(-0.5, 0.5), 0, r() * 6, s, s, s * 0.6).premultiply(W), color); } } const S = new Sculpt(); S.brush('#6b5340'); for (const e of [-0.12, 0.1]) S.tube([[e, -0.2, 0.12], [e * 2 + 0.05, h * 0.3, 0.07], [e * 5, h * 0.7, 0.07]], [0.05, 0.035, 0.015], 5, false); emit(S, W); return o; },

    // ---- Taşıtlar
    /** kind: 'sahin' | 'hatch' | 'kamyonet' */
    car(o) { const k = o.kind && CARS[o.kind] ? o.kind : pick(o, ['sahin', 'hatch', 'sahin', 'hatch', 'kamyonet']), c = CARS[k], K = loc(o), W = frame(o); prop('car_' + k, o, o.color || pick({ ...o, seed: seedOf(o) + 5 }, CAR_COLORS)); K.profile(0, 0, c.W, c.L, 0.16, sampleTop(c.top, c.L), 'metal'); const text = o.plate || pick(o, PLATES); for (const [z, y] of c.plate) signs.add({ matrix: compose(new THREE.Matrix4(), 0, y, z, z > 0 ? 0 : Math.PI).premultiply(W), w: 0.48, h: 0.11, style: 'plate', text, depth: 0 }); return o; },
    scooter(o) { prop('scooter', o, o.color || pick(o, ['#c8302a', '#8fb4c4', '#f4f1e8', '#e0a526', '#2f6350'])); const K = loc(o); K.solid(0, -0.45, 0.42, 0.85, 0, 0.82, 'metal'); K.solid(0, 0.3, 0.42, 0.66, 0, 0.95, 'metal', 0, 0, true); return o; },
    /** kind: 'tekne' 7 m balıkçı | 'sandal' 4 m. y su çizgisi (karada zemin + 0.6 / 0.22). */
    boat(o) { const small = o.kind === 'sandal'; prop(small ? 'sandal' : 'tekne', o, o.color || pick(o, ['#1f5f8b', '#2f6350', '#c8502b', '#e0a526', '#12a0a8'])); const K = loc(o); if (small) { K.solid(0, -0.45, 1.36, 2.9, -0.2, 0.46, 'wood'); K.solid(0, 1.4, 0.7, 0.8, -0.1, 0.62, 'wood'); } else { K.solid(0, -1.1, 2.3, 4.2, -0.5, 0.76, 'wood'); K.solid(0, 1.65, 1.6, 1.3, -0.4, 1.0, 'wood'); K.solid(0, 2.75, 0.7, 0.9, -0.1, 1.25, 'wood'); K.solid(0, -0.1, 1.74, 2.06, 0.76, 1.93, 'wood'); } return o; },
    /** Yokuş servisi: arkasında bisiklet askılı minibüs. */
    shuttleVan(o) { prop('dolmus', o, o.color || '#fbf7ee'); const K = loc(o), W = frame(o); for (const h of HANG) K.detail('bisiklet_' + h.id, compose(new THREE.Matrix4(), ...hangAt(h)), h.color); K.profile(0, DOLMUS.off, DOLMUS.W, DOLMUS.L, 0.2, sampleTop(DOLMUS.top.map(([z, y]) => [z - DOLMUS.off, y]), DOLMUS.L), 'metal'); const put = (x, y, z, yaw, s) => signs.add({ matrix: compose(new THREE.Matrix4(), x, y, z, yaw).premultiply(W), depth: 0.01, ...s }); const text = o.text || 'Dağ Servisi'; for (const s of [1, -1]) put(s * 1.022, 1.06, -0.4, s * Math.PI / 2, { w: 1.5, h: 0.24, style: 'service', text }); put(0, 2.58, 1.02, 0, { w: 1.24, h: 0.26, style: 'service', text, bg: '#1747a6', fg: '#ffffff' }); put(0, 2.58, 0.92, Math.PI, { w: 1.24, h: 0.26, style: 'service', text, bg: '#1747a6', fg: '#ffffff' }); put(0, 0.42, 2.7, 0, { w: 0.48, h: 0.11, style: 'plate', text: '10 J 2026' }); return o; },

    // ---- Tabelalar
    /**
     * Mavi emaye sokak tabelası. y zemindeyse direkli, y duvarda asılıysa (zeminden > 1.2 m) tabelanın merkezi sayılır.
     * wall: true/false ile elle seçilebilir.
     */
    streetSign(o) { const wall = o.wall ?? hung(o), w = o.w || 0.72, h = w * 0.3, y = (o.y || 0) + (wall ? 0 : 2.45), S = new Sculpt(), W = frame(o); const cy = wall ? 0 : 2.45; S.brush('#dfe3e4', { gloss: 0.6 }).box(-w / 2 - 0.012, w / 2 + 0.012, cy - h / 2 - 0.012, cy + h / 2 + 0.012, wall ? 0 : -0.012, wall ? 0.018 : 0.012); if (!wall) { S.brush('#8d9296', { gloss: 0.6 }).cyl(0.03, 0.03, -0.3, 2.66, 8); S.at(0, 2.66, 0).blob(0.045, 0.045, 0.045, { detail: 0 }); loc(o).pole(0, 0, 0.04, -0.3, 2.66, 0, 'metal'); } emit(S, W); signs.add({ matrix: compose(new THREE.Matrix4(), 0, cy, wall ? 0.03 : 0.034).premultiply(W), w, h, style: 'street', text: o.text, sub: o.sub || '', depth: 0 }); if (!wall) signs.add({ matrix: compose(new THREE.Matrix4(), 0, cy, -0.034, Math.PI).premultiply(W), w, h, style: 'street', text: o.text, sub: o.sub || '', depth: 0 }); return { ...o, y }; },
    /** Genel tabela. style: 'shop' | 'trail' | 'warn' | 'flat' | 'plaque'. Direkli/duvar kuralı streetSign ile aynı. */
    /** Boya / tebeşir izi. style: 'sprey' (text, sub, bg), 'seksek', 'kedi'. yere: true ise düz zemine serilir. */
    decal(o) { signs.add({ matrix: compose(new THREE.Matrix4(), o.x, o.y || 0, o.z, o.yaw || 0, o.yere ? -Math.PI / 2 : 0), w: o.w || 2, h: o.h || 0.7, style: o.style || 'sprey', text: o.text || '', sub: o.sub || '', bg: o.bg, depth: 0.02 }); return o; },
    sign(o) { const style = o.style || (o.kind === 'uyari' ? 'warn' : o.kind === 'parkur' ? 'trail' : o.kind || 'shop'), sz = { shop: [2.2, 0.5], trail: [1.1, 0.3], warn: [0.6, 0.6], flat: [1.6, 0.4], plaque: [0.9, 0.4] }[style] || [2, 0.5], w = o.w || sz[0], h = o.h || sz[1], wall = o.wall ?? hung(o), cy = wall ? 0 : (o.height || 1.7), S = new Sculpt(), W = frame(o), K = loc(o); S.brush(style === 'trail' ? '#6b4a30' : '#4c5356', { gloss: 0.3 }).box(-w / 2 - 0.03, w / 2 + 0.03, cy - h / 2 - 0.03, cy + h / 2 + 0.03, wall ? 0 : -0.03, wall ? 0.05 : 0.03); if (!wall) { for (const x of w > 1.3 ? [-w / 2 + 0.12, w / 2 - 0.12] : [0]) { S.brush(style === 'trail' ? '#7a5537' : '#5a6063', { gloss: 0.3 }).box(x - 0.04, x + 0.04, -0.4, cy + h / 2 + 0.1, -0.11, -0.03, 'b'); K.solid(x, -0.07, 0.09, 0.09, -0.4, cy + h / 2 + 0.1, 'wood', 0, 0, true); } K.solid(0, 0, w + 0.06, 0.07, cy - h / 2 - 0.03, cy + h / 2 + 0.03, 'wood', 0, 0, true); } emit(S, W); signs.add({ matrix: compose(new THREE.Matrix4(), 0, cy, wall ? 0.062 : 0.042).premultiply(W), w, h, style, text: o.text || '', sub: o.sub || '', bg: o.bg || o.color, fg: o.fg, depth: 0 }); return o; },

    // ---- Çizgisel öğeler
    railing: span((S, K, l, dy, o) => L.railing(S, K, l, dy, { lite: low, ...o })), wall: span(L.wall),
    /** Elektrik/telefon teli ya da ip; çarpışmasız. */
    cable(o) { const [ax, ay, az] = o.from, [bx, by, bz] = o.to, len = Math.hypot(bx - ax, by - ay, bz - az), sag = o.sag ?? len * 0.035, S = new Sculpt(), P = [], n = 10; for (let i = 0; i <= n; i++) { const t = i / n; P.push([ax + (bx - ax) * t, ay + (by - ay) * t - sag * 4 * t * (1 - t), az + (bz - az) * t]); } const W = new THREE.Matrix4().setPosition(ax, 0, az); for (const p of P) { p[0] -= ax; p[2] -= az; } S.brush(o.color || '#2a2c2e').tube(P, o.r || 0.012, 3, false); emit(S, W); return o; },
    /** İki uç arasında çamaşır ipi (uç yükseklikleri ip yüksekliğidir). */
    laundry(o) { const from = o.from || [o.x - Math.cos(o.yaw || 0) * (o.w || 3) / 2, (o.y || 0) + 2.1, o.z + Math.sin(o.yaw || 0) * (o.w || 3) / 2], to = o.to || [o.x + Math.cos(o.yaw || 0) * (o.w || 3) / 2, (o.y || 0) + 2.1, o.z - Math.sin(o.yaw || 0) * (o.w || 3) / 2], len = Math.hypot(to[0] - from[0], to[2] - from[2]), sag = o.sag ?? len * 0.03, yaw = Math.atan2(-(to[2] - from[2]), to[0] - from[0]), r = rng(o.seed || Math.round(from[0] * 3 + from[2] * 5) + 77); kit.cable({ from, to, sag, color: '#e8e2d2', r: 0.008 }); if (!o.from) { const S = new Sculpt(), K = loc(o), w = (o.w || 3) / 2; S.brush('#8d9296', { gloss: 0.5 }); for (const x of [-w, w]) { S.box(x - 0.03, x + 0.03, -0.2, 2.2, -0.03, 0.03, 'b'); K.solid(x, 0, 0.07, 0.07, -0.2, 2.2, 'metal', 0, 0, true); } emit(S, frame(o)); }
      const W = { tisort: 0.8, havlu: 0.62, carsaf: 1.65, pantolon: 0.55 }, col = ['#f4f1e8', '#f4f1e8', '#8fb4c4', '#d8352f', '#ffc629', '#2d6ea6', '#e2a4b4', '#6d9a86', '#e0662c']; for (let x = 0.35; x < len - 0.4;) { const k = r.pick(['tisort', 'tisort', 'havlu', 'carsaf', 'pantolon']), w = W[k]; if (x + w > len - 0.25) { x += 0.3; continue; } const t = (x + w / 2) / len; addProp(k, compose(new THREE.Matrix4(), from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t), from[2] + (to[2] - from[2]) * t, yaw), k === 'pantolon' ? r.pick(['#2f4a66', '#3a3f44', '#7d6a4c']) : r.pick(col)); x += w + r.range(0.08, 0.3); } return o; },
    /** Sokak üstü renkli flama dizisi. */
    bunting(o) { const [ax, ay, az] = o.from, [bx, by, bz] = o.to, len = Math.hypot(bx - ax, bz - az), sag = o.sag ?? len * 0.05, n = Math.round(len / 0.42), yaw = Math.atan2(-(bz - az), bx - ax), C = ['#c8302a', '#ffc629', '#1747a6', '#f4f1e8', '#2f6350']; kit.cable({ ...o, sag, color: '#e8e2d2', r: 0.008 }); const S = new Sculpt(), W = new THREE.Matrix4().setPosition((ax + bx) / 2, 0, (az + bz) / 2); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; S.at((bx - ax) * (t - 0.5), ay + (by - ay) * t - sag * 4 * t * (1 - t), (bz - az) * (t - 0.5), yaw); flama(S, C[i % 5]); } emit(S, W); return o; },
    /** Tente. y duvara bağlanma yüksekliği (zeminden > 1.2 m); y zemindeyse 2.5 m'ye direkli kurulur. */
    awning(o) { const free = !(o.wall ?? hung(o)), W = compose(new THREE.Matrix4(), o.x, (o.y || 0) + (free ? 2.5 : 0), o.z, o.yaw || 0), S = new Sculpt(); L.awning(S, local(W, o.yaw || 0, (o.y || 0) + (free ? 2.5 : 0)), { ...o, depth: o.depth || o.d || 1.3, posts: free ? 2.5 : false }); emit(S, W); return o; },
    /** Türk bayrağı; color verilirse o renkte düz bayrak. pole false ise yalnız kumaş (y üst kenar). */
    flag(o) { const h = o.h || 6, s = o.s || 1; if (o.pole !== false) { const S = new Sculpt(); S.use('plaster').brush('#dcc49a').box(-0.3, 0.3, -0.4, 0.3, -0.3, 0.3, 'b').use('fx').at(0, h, 0).brush('#c99a35', { gloss: 0.9 }).blob(0.07); emit(S, frame(o)); addProp('direk', compose(new THREE.Matrix4(), 0, 0.3, 0).scale(new THREE.Vector3(1, (h - 0.3) / 3, 1)).premultiply(frame(o))); const K = loc(o); K.solid(0, 0, 0.6, 0.6, -0.4, 0.3, 'stone'); K.pole(0, 0, 0.05, 0.3, h, 0, 'metal'); } addProp(o.color ? 'bayrakDuz' : 'bayrak', compose(new THREE.Matrix4(), 0.04, o.pole === false ? 0 : h - 0.1, 0, 0, 0, 0, s).premultiply(frame(o)), o.color || '#ffffff'); return o; },

    // ---- Yapılar
    arch: carve((S, K, o) => { const r = L.arch(S, K, o); return { ...r, top: (o.y || 0) + r.top }; }), fountain: carve(L.fountain), well: carve(L.well), clockTower: carve(L.clockTower), windmill: carve(L.windmill), kiosk: carve(L.kiosk), pergola: carve((S, K, o) => L.pergola(S, K, { ...o, seed: seedOf(o) })), billboard: carve(L.billboard),
    /** kind: 'cop' belediye çöp konteyneri; aksi hâlde 20 ft yük konteyneri. */
    container: o => { if (o.kind !== 'cop') return carve(L.container)(o); prop('copKonteyner', o, o.color || '#3f7a5c'); const K = loc(o); K.profile(0, 0, 1.02, 1.34, 0.18, [1.16, 1.16], 'metal', Math.PI / 2); K.profile(0, 0, 1.32, 1.1, 1.1, [1.14, 1.26, 1.345, 1.375, 1.345, 1.26, 1.14], 'metal'); return o; },
    /** Ahşap kicker: +z yönünde yükselir, taban y. Dönen: {lipY, lipAngle}. curve 0 düz, 1 parabol (varsayılan 0.5). */
    kicker: carve((S, K, o) => { const r = L.kicker(S, K, o); return { lipY: (o.y || 0) + r.lipY, lipAngle: r.lipAngle }; }),

    /** Saati ayarlar (0..24). Kadranlar bunu gösterir. */
    setClock(h) { const m = Math.floor(h * 60); if (m !== clockMin) { clockMin = m; turnHands(); } },
    /** Türü verilen eşyayı çarpışmasız koyar (deneme sayfaları). */
    put: prop, flush, update,
  };
  kit.ramp = o => kit.kicker(o); kit.woodKicker = kit.ramp; kit.table = kit.cafeTable; kit.simitCart = o => kit.kiosk({ ...o, kind: 'simit' });

  const Z = new THREE.Matrix4();
  function turnHands() { for (const h of hands) { const a = h.type === 'akrep' ? clockMin / 720 : (clockMin % 60) / 60; M.copy(h.base).multiply(Z.makeRotationZ(-a * Math.PI * 2)); const p = props[h.id]; if (p.id !== undefined) solid.move(p.id, M); else p.matrix.copy(M); } }

  const sculpted = new Map(); // tür -> { near, far } Sculpt
  function shape(type) { let g = sculpted.get(type); if (!g) { const d = PROPS[type], near = new Sculpt(); d.build(near, false); let far = null; let last = null; if (d.far) { far = new Sculpt(); d.build(far, true); } if (d.far2) { last = new Sculpt(); d.build(last, 2); } sculpted.set(type, g = { near, far, last, d }); } return g; }
  const px = pixelOf(quality);
  /** Türün kademeleri: [{ from: başladığı uzaklık, buf }]. Düşük ayarda görüntü küçüktür: uzak hâli elle yontulmuş eşya daha erken sadeleşir (k), kaybolduğu yer değişmez. İlk ikisi elle yontulmuş, ötekiler türetilmiş (kit-lod.js). */
  function levels(type, key) {
    const q = shape(type), base = (q.last || q.far || q.near).bufs[key], L = [{ from: 0, buf: q.near.bufs[key] }], end = q.d.d * lodK, leaf = key === 'leaf', tree = type.startsWith('tree_'), k = !low || !q.far ? lodK : tree || type === 'begonvil' ? 0.6 : 0.5, first = (q.d.lod || 34) * k, one = q.d.once ? first * lodK / k : first;
    if (q.far) L.push({ from: one, buf: q.far.bufs[key] }); if (q.last) L.push({ from: first * 2.2, buf: q.last.bufs[key] }); if (q.d.keep || (q.last && !q.d.trim)) return L;
    const D = q.last ? [first * 4, first * 8] : [q.far ? first * 2 : first, Math.max(first * 3.2, 90 * k), Math.max(first * 5, 150 * k)]; let was = L[L.length - 1].buf.i.length;
    D.forEach((d, i) => {
      if (d > end * 0.85) return; const buf = leaf ? coarsenLeaves(base, tree ? [1, 3, 5][i] : i + (q.far ? 1 : 2)) : (tree && i && coarsenTree(base, 2)) || coarsenSolid(base, Math.min(d * px * 0.75, q.last ? 0.2 : 9), i > 0 || !!q.far); // aracın tekerleği hiç atılmaz
      if (buf.i.length < was * 0.86) { L.push({ from: d, buf }); was = buf.i.length; }
    });
    return L;
  }
  /** Begonvil küme küme eklenir; uzakta dört-beş kümenin, çok uzakta bütün öbeğin yerini tek büyük küme alır: [başladığı uzaklık, en çok küme, bir araya gelme yarıçapı]. */
  const FAR_VINE = 44, VINES = [[FAR_VINE, 5, 1.35], [115, 9, 1.75]], OVER = 1.15; // OVER: küçülerek kaybolan, yerini alacak olan göründükten sonra küçülmeye başlasın
  function gatherVines(swarm, key) {
    const all = props.filter(p => p.type === 'begonvil').map(p => { const o = { at: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(), color: p.color }; p.matrix.decompose(o.at, o.q, o.s); return o; }); if (!all.length) return;
    const far = shape('begonvil').far.bufs[key], buf = key === 'leaf' ? coarsenLeaves(far, 2) : coarsenSolid(far, 0.05, true), c = new THREE.Vector3(), z = new THREE.Vector3(), turn = new THREE.Quaternion();
    VINES.forEach(([from, most, near], tier) => {
      const G = []; for (const p of all) { let g = null; for (let i = G.length - 1; i >= 0 && i > G.length - 12; i--) if (G[i][0].color === p.color && G[i].length < most && G[i][0].at.distanceTo(p.at) < near) { g = G[i]; break; } g ? g.push(p) : G.push([p]); }
      const t = swarm.type([{ from: 0, buf: null }, { from: from * lodK, buf }], (tier ? PROPS.begonvil.d : VINES[1][0] * OVER) * lodK, { leaf: key === 'leaf', name: 'begonvilUzak', cast: !tier });
      for (const g of G) {
        const n = g.length, s = g.reduce((v, p) => v + p.s.x, 0) / n; c.set(0, 0, 0); for (const p of g) c.addScaledVector(p.at, 1 / n);
        if (!tier || n < 4) { const k = s * Math.sqrt(n) * 0.94; swarm.add(t, M.compose(c, g[0].q, z.set(k, k, k * 0.5)), g[0].color); continue; }
        // öbeğin yatayda uzandığı yön ve üç eksende yarı boyu: duvarı da pergolayı da aynı ölçüyle kaplar
        let xx = 0, xz = 0, zz = 0, yy = 0; for (const p of g) { const x = p.at.x - c.x, y = p.at.y - c.y, w = p.at.z - c.z; xx += x * x; xz += x * w; zz += w * w; yy += y * y; } const a = Math.atan2(2 * xz, xx - zz) / 2, r = Math.hypot((xx - zz) / 2, xz), half = v => Math.sqrt(Math.max(0, 3 * v / n));
        swarm.add(t, M.compose(c, turn.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -a), z.set((half((xx + zz) / 2 + r) + 0.62 * s) / 0.85, (half(yy) + 0.62 * s) / 0.62, (half((xx + zz) / 2 - r) + 0.6 * s) / 0.55)), g[0].color);
      }
    });
  }
  /** Eşyaları sürüye kaydeder; aynı türdekiler tek biçimi paylaşır. key: 'fx' gövde | 'leaf' yaprak kartları. */
  function gather(swarm, key) {
    const types = new Map(), leaf = key === 'leaf'; for (const p of props) {
      const q = shape(p.type); if (!q.near.bufs[key]?.i.length) continue; let t = types.get(p.type);
      if (t === undefined) types.set(p.type, t = swarm.type(levels(p.type, key).filter(l => p.type !== 'begonvil' || l.from < FAR_VINE * lodK - 1).map(l => ({ from: l.from, buf: solidOnly(l.buf) })), (p.type === 'begonvil' ? FAR_VINE * OVER : q.d.d) * lodK, { leaf, name: p.type, front: q.d.front, cast: q.d.shadow !== false && !(low && p.type === 'begonvil') })); // düşük ayarda gölgeyi yalnız büyük kümeler atar
      const id = swarm.add(t, p.matrix, p.color); if (!leaf) p.id = id;
    }
  }

  /** Düşük ayarda kademe başına pervaz eşiği: korkuluk telleri ve flamalar orta uzaklığa kadar kalır, ötesinde bir iki pikselden ince her şey düşer. */
  const TRIM_LOW = [0.45, 0.45, 0.54, 1, 1, 0.95, 0.74, 0.95];
  /** Pervaz, tel ve korkulukları üçgen üçgen TRIM metrelik hücrelere ayırıp sürüye katar; ince parçalar uzakta düşer. */
  function gatherTrims() {
    for (const B of trim.values()) {
      const w = triWidths(B.p, B.i), cells = new Map(); for (const [a, b] of B.whole || []) w.fill(1e3, a, b); // genişlik, parçanın bütününden hesaplanır; hücrelere sonra bölünür
      for (let t = 0; t < w.length; t++) { const a = B.i[t * 3] * 3, b = B.i[t * 3 + 1] * 3, c = B.i[t * 3 + 2] * 3, k = (Math.floor((B.p[a] + B.p[b] + B.p[c]) / 3 / TRIM) + 256) * 512 + Math.floor((B.p[a + 2] + B.p[b + 2] + B.p[c + 2]) / 3 / TRIM) + 256; let L = cells.get(k); if (!L) cells.set(k, L = []); L.push(t); }
      const D = (a, b) => (B.p[a * 3] - B.p[b * 3]) ** 2 + (B.p[a * 3 + 1] - B.p[b * 3 + 1]) ** 2 + (B.p[a * 3 + 2] - B.p[b * 3 + 2]) ** 2, long = new Float64Array(w.length); for (let t = 0; t < w.length; t++) { const a = B.i[t * 3], b = B.i[t * 3 + 1], c = B.i[t * 3 + 2]; long[t] = Math.max(D(a, b), D(b, c), D(c, a)); }
      for (const [k, L] of cells) {
        L.sort((a, b) => long[a] - long[b]); // parçalar 24 üçgenliktir: kademenin son parçası bir sonraki sınıfın ilk üçgenleriyle dolar. Onlar kısa olsun ki uzakta tek başına bir korkuluk çubuğu kalmasın
        const idx = new Uint32Array(L.length * 3), wide = new Float32Array(L.length); let lo = 1e9, hi = -1e9;
        for (let i = 0; i < L.length; i++) { wide[i] = w[L[i]]; for (let j = 0; j < 3; j++) { const v = idx[i * 3 + j] = B.i[L[i] * 3 + j], y = B.p[v * 3 + 1]; if (y < lo) lo = y; if (y > hi) hi = y; } }
        const q = low ? sortByWidth(idx, wide, 1e6, px, TRIM_LOW) : sortByWidth(idx, wide, 1e6, px * 1.4);
        solid.fixed(B, q.index, q.counts, STEPS, [(Math.floor(k / 512) - 256 + 0.5) * TRIM, (lo + hi) / 2, (k % 512 - 256 + 0.5) * TRIM], TRIM / 2);
      }
    }
    trim.clear();
  }

  function flush() {
    if (flushed) return; flushed = true;
    turnHands(); gather(solid, 'fx'); gatherVines(solid, 'fx'); gatherTrims(); gather(leaves, 'leaf'); gatherVines(leaves, 'leaf'); sculpted.clear(); const big = 240 * lodK;
    for (const [w, name, map] of [[solid, 'eşyalar', null], [leaves, 'yapraklar', leafMap]]) {
      if (!w.items.length) continue; w.finish({ name, material: createFxMaterial(U, map, w.uniforms), depth: quality.shadows ? createFxDepth(U, map, w.uniforms) : null });
      for (const m of [w.mesh, w.shade, w.shadeFar]) if (m) scene.add(m); w.fillFarShade(big); // uzak gölge haritasında doku noktası 28 cm: iri eşyanın en sade hâli yeter
    }
    // Kuşbakışı harita karosu: o çizim için liste düzlemsel kameraya göre kurulur, sonraki kare kendi listesine döner
    const before = scene.onBeforeRender; scene.onBeforeRender = function (r, sc, cam, target) { before.call(this, r, sc, cam, target); if (cam.isOrthographicCamera) for (const w of [solid, leaves]) if (w.mesh) w.fillTop(cam, 90 * lodK); };
    signs.flush(scene);
    for (const r of rotors) { r.mesh.matrix.copy(r.base); r.mesh.matrixWorldNeedsUpdate = true; }
  }
  const last = new THREE.Vector3(1e9, 0, 0);
  function update(dt, view) {
    U.uKitTime.value += dt; U.uKitGlow.value = 0.1 + 2.3 * nightK(); if (view?.hour !== undefined) kit.setClock(view.hour);
    for (const r of rotors) { r.a = (r.a + dt * 0.55) % (Math.PI * 2); r.mesh.matrix.copy(r.base).multiply(Z.makeRotationZ(r.a)); r.mesh.matrixWorldNeedsUpdate = true; }
    const cam = view?.camera; if (!cam || !flushed) return; const e = cam.matrixWorld.elements, eye = view.player?.pos || last, at = view.player?.sunAt; last.set(e[12], e[13], e[14]);
    if (solid.mesh) { solid.update(cam); solid.updateShade(eye.x, eye.z, 42, low ? 23 : 0, at); } if (leaves.mesh) { leaves.update(cam); leaves.updateShade(eye.x, eye.z, 42, low ? 23 : 0, at); }
  }
  return kit;
}
