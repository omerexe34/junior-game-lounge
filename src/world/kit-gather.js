import { Matrix4, Quaternion, Vector3 } from 'three';
import { Sculpt } from './kit-sculpt.js';
import { STEPS, sortByWidth, triWidths } from './lod-sort.js';
import { FIELDS, SwarmBuild } from './swarm-build.js';
import { coarsenLeaves, coarsenSolid, coarsenTree, solidOnly } from './kit-lod.js';
import { PROPS } from './kit-props.js';
import { PATCH, bandOf } from './weave.js';
import * as bikes from './park-bikes.js';
import * as cars from './park-cars.js';
import * as folk from './park-people.js';
/**
 * Kitin eşya listesinden (kit.js) iki sürünün verisi: biçimler yontulur, uzak hâlleri türetilir, pervazlar hücrelere bölünür, hepsi veri
 * dokusuna kodlanır. Telefonda ayrı bir işçide yapılır (crew.js): açılışta ana iş parçacığını meşgul eden en uzun tek parça buydu.
 */
const UP = new Vector3(0, 1, 0), pack = L => { const known = new Map(), names = []; return { names, at: Uint16Array.from(L, v => { let i = known.get(v); if (i === undefined) { known.set(v, i = names.length); names.push(v); } return i; }) }; };
/** İş: props [{ type, matrix, color }], trims yontma tamponları, nearTrims uzakta yerini boyanmış hâli tutanlar. Düz dizilere dökülür ki işçiye kopyalanmadan geçsin. low, lodK, px: kalite ayarının karşılıkları. */
export function kitJob({ props, trims, nearTrims = [], low, lodK, px }) {
  const m = new Float64Array(props.length * 16); props.forEach((p, i) => m.set(p.matrix.elements, i * 16));
  return { low, lodK, px, m, type: pack(props.map(p => p.type)), color: pack(props.map(p => p.color)), bikes: bikes.archive(), cars: cars.archive(), folk: folk.archive(),
    trims: [...trims, ...nearTrims].map(({ p, n, c, f, i, whole }, k) => ({ p: new Float64Array(p), n: new Float64Array(n), c: new Float64Array(c), f: new Float64Array(f), i: new Uint32Array(i), whole, near: k >= trims.length })) };
}
/** İşin kopyalanmadan geçecek tamponları (arşivler hariç: onlar burada da gerekir). */
export const jobBuffers = j => [j.m, j.type.at, j.color.at, ...j.trims.flatMap(t => [t.p, t.n, t.c, t.f, t.i])].map(v => v.buffer);
/** Düşük ayarda kademe başına pervaz eşiği: korkuluk telleri ve flamalar orta uzaklığa kadar kalır, ötesinde bir iki pikselden ince her şey düşer. */
const TRIMS = 24, TRIM_LOW = [0.45, 0.45, 0.6, 1.1, 1.2, 1.2, 1, 1.2], TRIM_MID = [1, 1, 1, 1.35, 1.55, 1.7, 1.8, 1.8];
/**
 * Pervaz, tel ve korkulukları üçgen üçgen hücrelere ayırıp sürüye katar; ince parçalar uzakta düşer. near olanlar (evlerin doğraması) yapıların karolarıyla (weave.js PATCH)
 * aynı hücrelerdedir ve duvar uzak hâline geçtikten az sonra bütünüyle kaybolur: pencereler artık duvara boyanmıştır.
 */
function gatherTrims(solid, { trims, low, px }) {
  for (const B of trims) {
    const TRIM = B.near ? PATCH : TRIMS, end = B.near ? bandOf(low) + PATCH : 1e9;
    const w = triWidths(B.p, B.i), cells = new Map(); for (const [a, b] of B.whole || []) w.fill(1e3, a, b); // genişlik, parçanın bütününden hesaplanır; hücrelere sonra bölünür
    for (let t = 0; t < w.length; t++) { const a = B.i[t * 3] * 3, b = B.i[t * 3 + 1] * 3, c = B.i[t * 3 + 2] * 3, k = (Math.floor((B.p[a] + B.p[b] + B.p[c]) / 3 / TRIM) + 256) * 512 + Math.floor((B.p[a + 2] + B.p[b + 2] + B.p[c + 2]) / 3 / TRIM) + 256; let L = cells.get(k); if (!L) cells.set(k, L = []); L.push(t); }
    const D = (a, b) => (B.p[a * 3] - B.p[b * 3]) ** 2 + (B.p[a * 3 + 1] - B.p[b * 3 + 1]) ** 2 + (B.p[a * 3 + 2] - B.p[b * 3 + 2]) ** 2, long = new Float64Array(w.length); for (let t = 0; t < w.length; t++) { const a = B.i[t * 3], b = B.i[t * 3 + 1], c = B.i[t * 3 + 2]; long[t] = Math.max(D(a, b), D(b, c), D(c, a)); }
    for (const [k, L] of cells) {
      L.sort((a, b) => long[a] - long[b]); // parçalar 24 üçgenliktir: kademenin son parçası bir sonraki sınıfın ilk üçgenleriyle dolar. Onlar kısa olsun ki uzakta tek başına bir korkuluk çubuğu kalmasın
      const idx = new Uint32Array(L.length * 3), wide = new Float32Array(L.length); let lo = 1e9, hi = -1e9;
      for (let i = 0; i < L.length; i++) { wide[i] = w[L[i]]; for (let j = 0; j < 3; j++) { const v = idx[i * 3 + j] = B.i[L[i] * 3 + j], y = B.p[v * 3 + 1]; if (y < lo) lo = y; if (y > hi) hi = y; } }
      const q = low ? sortByWidth(idx, wide, 1e6, px, TRIM_LOW) : sortByWidth(idx, wide, 1e6, px * 1.4, TRIM_MID);
      solid.fixed(B, q.index, q.counts, STEPS, [(Math.floor(k / 512) - 256 + 0.5) * TRIM, (lo + hi) / 2, (k % 512 - 256 + 0.5) * TRIM], TRIM / 2, { end });
    }
  }
}
/** Dönen: { solid, leaves: sürü verisi (FIELDS), ids: eşyanın gövde sürüsündeki numarası (-1 yok) }. */
export function gatherKit(job) {
  const { low, lodK, px } = job; bikes.feed(job.bikes); cars.feed(job.cars); folk.feed(job.folk);
  const props = Array.from(job.type.at, (t, k) => ({ type: job.type.names[t], color: job.color.names[job.color.at[k]], matrix: new Matrix4().fromArray(job.m, k * 16) })), ids = new Int32Array(props.length).fill(-1);
  const sculpted = new Map(); // tür -> { near, far } Sculpt
  function shape(type) { let g = sculpted.get(type); if (!g) { const d = PROPS[type], near = new Sculpt(); d.build(near, false); let far = null; let last = null; if (d.far) { far = new Sculpt(); d.build(far, true); } if (d.far2) { last = new Sculpt(); d.build(last, 2); } sculpted.set(type, g = { near, far, last, d }); } return g; }
  /** Türün kademeleri: [{ from: başladığı uzaklık, buf }]. Düşük ayarda görüntü küçüktür: uzak hâli elle yontulmuş eşya daha erken sadeleşir (k), kaybolduğu yer değişmez. İlk ikisi elle yontulmuş, ötekiler türetilmiş (kit-lod.js). */
  function levels(type, key) {
    const q = shape(type), base = (q.last || q.far || q.near).bufs[key], L = [{ from: 0, buf: q.near.bufs[key] }], end = q.d.d * lodK, leaf = key === 'leaf', tree = type.startsWith('tree_'), k = !low || !q.far ? lodK : tree || type === 'begonvil' ? 0.6 : 0.5, first = (q.d.lod || 34) * k, one = q.d.once ? first * lodK / k : first;
    if (q.far) L.push({ from: one, buf: q.far.bufs[key] }); if (q.last) L.push({ from: first * 2.2, buf: q.last.bufs[key] }); if (q.d.keep || (q.last && !q.d.trim)) return L;
    const near = low ? 0.8 : 1, D = q.last ? [first * 4, first * 8] : [q.far ? first * 2 : first, Math.max(first * 3.2, 90 * k) * near, Math.max(first * 5, 150 * k) * near]; let was = L[L.length - 1].buf.i.length;
    D.forEach((d, i) => {
      if (d > end * 0.85) return; const buf = leaf ? coarsenLeaves(base, tree ? (q.last ? [2, 4] : [1, 3, 5])[i] : i + (q.far ? 1 : 2)) : (tree && i && coarsenTree(base, 2)) || coarsenSolid(base, Math.min(d * px * 0.75, q.last ? 0.2 : 9), i > 0 || !!q.far); // aracın tekerleği hiç atılmaz
      if (buf.i.length < was * 0.86) { L.push({ from: d, buf }); was = buf.i.length; }
    });
    return L;
  }
  /** Begonvil küme küme eklenir; uzakta dört-beş kümenin, çok uzakta bütün öbeğin yerini tek büyük küme alır: [başladığı uzaklık, en çok küme, bir araya gelme yarıçapı]. */
  const FAR_VINE = 44, VINES = [[FAR_VINE, 5, 1.35], [low ? 92 : 115, 9, 1.75]], OVER = 1.15; // OVER: küçülerek kaybolan, yerini alacak olan göründükten sonra küçülmeye başlasın
  function gatherVines(swarm, key) {
    const all = props.filter(p => p.type === 'begonvil').map(p => { const o = { at: new Vector3(), q: new Quaternion(), s: new Vector3(), color: p.color }; p.matrix.decompose(o.at, o.q, o.s); return o; }); if (!all.length) return;
    const far = shape('begonvil').far.bufs[key], buf = key === 'leaf' ? coarsenLeaves(far, 2) : coarsenSolid(far, 0.05, true), c = new Vector3(), z = new Vector3(), turn = new Quaternion(), M = new Matrix4();
    VINES.forEach(([from, most, near], tier) => {
      const G = []; for (const p of all) { let g = null; for (let i = G.length - 1; i >= 0 && i > G.length - 12; i--) if (G[i][0].color === p.color && G[i].length < most && G[i][0].at.distanceTo(p.at) < near) { g = G[i]; break; } g ? g.push(p) : G.push([p]); }
      const t = swarm.type([{ from: 0, buf: null }, { from: from * lodK, buf }], (tier ? PROPS.begonvil.d : VINES[1][0] * OVER) * lodK, { leaf: key === 'leaf', name: 'begonvilUzak', cast: !tier });
      for (const g of G) {
        const n = g.length, s = g.reduce((v, p) => v + p.s.x, 0) / n; c.set(0, 0, 0); for (const p of g) c.addScaledVector(p.at, 1 / n);
        if (n < 2) { const k = s * 0.94; swarm.add(t, M.compose(c, g[0].q, z.set(k, k, k * 0.5)), g[0].color); continue; }
        // öbeğin yatayda uzandığı yön ve o eksenlerde kapladığı kutu: duvarı da çiti de pergolayı da aynı ölçüyle kaplar. Tek kümenin eğik duruşu kullanılırsa çit uzakta W biçiminde kollara ayrılır, yaklaşınca birden dolar
        let xx = 0, xz = 0, zz = 0; for (const p of g) { const x = p.at.x - c.x, w = p.at.z - c.z; xx += x * x; xz += x * w; zz += w * w; } const a = Math.atan2(2 * xz, xx - zz) / 2, ca = Math.cos(a), sa = Math.sin(a), lo = [9, 9, 9], hi = [-9, -9, -9];
        for (const p of g) { const x = p.at.x - c.x, w = p.at.z - c.z; [x * ca + w * sa, p.at.y - c.y, w * ca - x * sa].forEach((v, k) => { lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }); }
        const [u, v, w] = [0, 1, 2].map(k => (lo[k] + hi[k]) / 2), [hu, hv, hw] = [0, 1, 2].map(k => (hi[k] - lo[k]) / 2 + 0.6 * s); c.x += u * ca - w * sa; c.y += v; c.z += u * sa + w * ca;
        swarm.add(t, M.compose(c, turn.setFromAxisAngle(UP, -a), z.set(hu / 0.85, hv / 0.62, hw / 0.55)), g[0].color);
      }
    });
  }
  /** Eşyaları sürüye kaydeder; aynı türdekiler tek biçimi paylaşır. key: 'fx' gövde | 'leaf' yaprak kartları. */
  function gather(swarm, key) {
    const types = new Map(), leaf = key === 'leaf'; for (let k = 0; k < props.length; k++) {
      const p = props[k], q = shape(p.type); if (!q.near.bufs[key]?.i.length) continue; let t = types.get(p.type);
      if (t === undefined) types.set(p.type, t = swarm.type(levels(p.type, key).filter(l => p.type !== 'begonvil' || l.from < FAR_VINE * lodK - 1).map(l => ({ from: l.from, buf: solidOnly(l.buf) })), (p.type === 'begonvil' ? FAR_VINE * OVER : q.d.d) * lodK, { leaf, name: p.type, front: q.d.front, cast: q.d.shadow !== false && !(low && p.type === 'begonvil') })); // düşük ayarda gölgeyi yalnız büyük kümeler atar
      const id = swarm.add(t, p.matrix, p.color); if (!leaf) ids[k] = id;
    }
  }
  const solid = new SwarmBuild(), leaves = new SwarmBuild(), out = w => { w.pack(); return Object.fromEntries(FIELDS.map(k => [k, w[k]])); };
  gather(solid, 'fx'); gatherVines(solid, 'fx'); gatherTrims(solid, job); gather(leaves, 'leaf'); gatherVines(leaves, 'leaf'); return { solid: out(solid), leaves: out(leaves), ids };
}
export const kitBuffers = r => [r.ids.buffer, ...[r.solid, r.leaves].flatMap(w => FIELDS.map(k => w[k]).filter(ArrayBuffer.isView).map(v => v.buffer))];
