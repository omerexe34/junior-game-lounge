import { Vector3 } from 'three';
import { clamp, lerp, smooth, noise2 } from '../core/math.js';
import { B, BIND } from './rider-rig.js';
import { smin, smax, ellipsoid, capsule, cast, gradient, table, rgb, mix3 } from './rider-mesh.js';
import { HARD, KNIT, WHITE, faceUV, hardUV } from './outfit.js';

/** Baş: yüz, saç, bere, yarım kask, full face kask ve gözlük. Bütün ölçüler kafa merkezine (BIND.skull) göredir. */
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), C = BIND.skull, DEG = Math.PI / 180, HEAD = [[B.head, 1]];
const gauss = (x, w) => Math.exp(-(x * x) / (w * w)), at = p => p.clone().add(C);
const dir = (f, t, o = V()) => o.set(Math.sin(f * DEG) * Math.cos(t * DEG), Math.sin(t * DEG), Math.cos(f * DEG) * Math.cos(t * DEG));
const mirrorList = a => [...a.slice(1).reverse().map(v => -v), ...a];
const UP = V(0, 1, 0), EYE = V(0.0312, -0.002, 0.0722), EYE_R = 0.0158;

export function headField(x, y, z) {
  x = Math.abs(x);
  let d = ellipsoid(x, y - 0.024, z + 0.013, 0.077, 0.093, 0.097);
  d = smin(d, ellipsoid(x, y + 0.036, z - 0.020, 0.0635, 0.082, 0.070), 0.035);
  d = smin(d, ellipsoid(x, y + 0.079, z - 0.030, 0.049, 0.035, 0.052), 0.03); d = smin(d, ellipsoid(x, y + 0.101, z - 0.064, 0.021, 0.016, 0.02), 0.02); // çene
  d = smin(d, ellipsoid(x - 0.037, y + 0.034, z - 0.058, 0.026, 0.024, 0.025), 0.03); // elmacık
  d = smin(d, ellipsoid(x - 0.022, y - 0.0165, z - 0.080, 0.033, 0.010, 0.0125), 0.018); // kaş kemeri
  d = smax(d, -ellipsoid(x - EYE.x, y - EYE.y - 0.001, z - 0.104, 0.0215, 0.0142, 0.0205), 0.007); // göz çukuru
  d = smin(d, capsule(x, y, z, N0, N1, 0.0078, 0.0112), 0.011); d = smin(d, ellipsoid(x - 0.0105, y + 0.0335, z - 0.1005, 0.0078, 0.0068, 0.009), 0.006); // burun
  d = smin(d, ellipsoid(x, y + 0.0615, z - 0.0862, 0.024, 0.005, 0.0072), 0.006); d = smin(d, ellipsoid(x, y + 0.0705, z - 0.0842, 0.0195, 0.0058, 0.0076), 0.0055); // dudaklar
  return d;
}
const N0 = V(0, 0.008, 0.0895), N1 = V(0, -0.0275, 0.1055);
const neckRoot = (x, y, z) => smin(headField(x, y, z), capsule(x, y, z, V(0, -0.2, -0.03), V(0, -0.06, -0.022), 0.055, 0.053), 0.03);

export function buildFace(M, tone, { lod = 0, eyes = '#5a3a20', masked = false } = {}) {
  const W = M.skin, c = rgb(tone), O = V(0, -0.012, 0), nu = lod ? 12 : masked ? 36 : 52, d = V(), g = V();
  const ths = lod ? [-62, -40, -20, 0, 25, 60, 90] : masked ? [-68, -58, -49, -41, -34, -28, -22, -16, -10, -4, 2, 8, 15, 24, 36, 90] : [-68, -60, -54, -49, -44.5, -41, -38, -35.5, -33, -30.5, -28, -25.5, -23, -20.5, -18, -15.5, -13, -10.5, -8, -5.5, -3, -0.5, 2, 4.5, 7, 9.5, 12, 15, 18.5, 23, 29, 37, 48, 61, 75, 90];
  W.grid(nu, ths.length - 1, (i, j) => {
    const t = i / nu * 2 - 1, f = 180 * (lod ? t : 0.36 * t + 0.64 * t * t * t); dir(f, ths[j], d); const r = cast(neckRoot, O, d, 0.2), p = d.clone().multiplyScalar(r).add(O);
    // önden izdüşüm; arkada boyalı bölgenin dışında kal
    const x = Math.abs(f) < 78 ? p.x : Math.sign(f || 1) * Math.max(Math.abs(p.x), 0.074), [u, v] = lod ? WHITE : faceUV(x, p.y), k = smooth(-0.1, -0.16, p.y);
    return { p: at(p), u, v, c: k ? mix3(c, [c[0] * 0.82, c[1] * 0.74, c[2] * 0.7], k) : c, w: k > 0 ? [[B.head, 1 - k * 0.6], [B.neck, k * 0.6]] : HEAD, n: lod ? null : gradient(neckRoot, p.x, p.y, p.z, g, 0.0022) };
  }, { closed: true, skip: masked ? (i, j) => ths[j] > 36 || (ths[j] > -44 && Math.abs(i + 0.5 - nu / 2) > nu * 0.36) : lod ? null : (i, j) => ths[j] >= 48 }); // tepe her zaman bere/kask altında
  for (const side of [0, 1]) {
    W.side = side; if (!masked) { // kulak
    const ec = V(0.077, -0.012, -0.013), n = lod ? 5 : 10, m = lod ? 3 : 6;
    W.grid(n, m, (i, j) => { const a = i / n * Math.PI * 2, b = j / m * Math.PI, s = Math.sin(b), p = V(0.0085 * -Math.cos(b) + 0.006 * s, Math.cos(a) * s * 0.031 * (1 + 0.12 * Math.cos(a)), Math.sin(a) * s * 0.019); if (j > m * 0.7) p.x -= 0.006; p.x += Math.max(0, -p.z) * 0.35; return { p: at(p.add(ec)), u: WHITE[0], v: WHITE[1], c: j > m * 0.6 ? [c[0] * 0.8, c[1] * 0.62, c[2] * 0.55] : [c[0] * 0.98, c[1] * 0.88, c[2] * 0.84], w: HEAD }; }, { closed: true, flip: true }); }
    if (lod) { const p = EYE, e = rgb('#1d120c'), q = (x, y) => ({ p: at(V(p.x + x, p.y + y, 0.0945 - x * 0.35)), c: e, w: HEAD }); W.grid(1, 1, (i, j) => q((i - 0.5) * 0.023, (j - 0.5) * 0.013)); W.grid(1, 1, (i, j) => { const o = q((i - 0.5) * 0.036, 0.021 + (j - 0.5) * 0.007 - (i ? 0.003 : 0)); o.c = rgb('#3a2619'); return o; }); continue; }
    const white = rgb('#f1ebe2'), iris = rgb(eyes), rings = [[0, '#070606'], [11, '#070606'], [11.2, null], [26, null], [27.5, '#22150c'], [29, white], [50, white], [75, '#cfb9ab'], [100, '#cfb9ab']], q = V();
    W.grid(16, rings.length - 1, (i, j) => { const [b, col] = rings[j], a = i / 16 * Math.PI * 2; q.set(Math.cos(a) * Math.sin(b * DEG), Math.sin(a) * Math.sin(b * DEG), Math.cos(b * DEG)).applyAxisAngle(UP, 0.06); return { p: at(q.clone().multiplyScalar(EYE_R).add(EYE)), u: WHITE[0], v: WHITE[1], c: col === null ? mix3(iris, [iris[0] * 2.2, iris[1] * 2, iris[2] * 1.6], smooth(12, 24, b) * (0.5 + 0.5 * Math.sin(a * 1 - 1.4))) : typeof col === 'string' ? rgb(col) : col, w: HEAD, n: q.clone() }; }, { closed: true, flip: true });
    W.disc(at(EYE.clone().add(V(-0.002, 0.0048, EYE_R * 0.945))), V(-0.15, 0.25, 1), 0.0014, 0.0004, [1.6, 1.6, 1.6], HEAD, 6, WHITE); // göz ışıltısı
    const lid = (e0, e1, bone, r, dark) => W.grid(12, 5, (i, j) => { const az = lerp(-82, 82, i / 12), k = Math.sqrt(Math.max(0, 1 - (az / 84) ** 2)), el = lerp(e0 * k, e1, j / 5); dir(az, el, q); return { p: at(q.clone().multiplyScalar(r).add(EYE)), u: WHITE[0], v: WHITE[1], c: j === 0 ? rgb(dark) : [c[0] * 0.93, c[1] * 0.84, c[2] * 0.8], w: [[bone, 1]], n: q.clone() }; }, { flip: e1 < 0 });
    lid(25, 80, B.lids, EYE_R + 0.0011, '#1c110b'); lid(-29, -80, B.head, EYE_R + 0.0008, '#a8745a');
  }
  W.side = 0;
}

// Saç: ense ve şakaklar; bere/kask altından görünür
const HAIRLINE = [[0, 47], [30, 46], [48, 34], [58, 18], [66, 2], [72, -8], [78, 4], [90, 12], [104, 6], [112, -14], [125, -30], [150, -37], [180, -38]];
export function buildHair(M, color, { lod = 0, cut = 90 }) {
  const W = M.soft || M.cloth, c = rgb(color), c2 = rgb(color, 1.7), hid = cut < 90, nu = lod ? 12 : hid ? 44 : 56, nv = lod ? 3 : hid ? 7 : 14, O = V(), d = V();
  W.grid(nu, nv, (i, j) => {
    const f = i / nu * 360 - 180, lo = table(HAIRLINE, Math.abs(f))[0], t = lerp(lo, hid ? Math.max(lo + 4, cut + 14) : 90, j / nv); dir(f, t, d); let r = cast(headField, O, d, 0.2);
    const n = noise2(f * 0.16 + 30, t * 0.05 + 9), over = t > cut ? -0.01 : 0; r += (j === 0 ? -0.002 : 0.0045 + 0.0055 * n + 0.004 * smooth(0, 30, t - lo)) + over;
    return { p: at(d.clone().multiplyScalar(r)), u: WHITE[0], v: WHITE[1], c: mix3(c, c2, n * n), w: HEAD };
  }, { closed: true });
}

export function beanieField(x, y, z) { return smin(headField(x, y, z), ellipsoid(x, y - 0.045, z + 0.024, 0.078, 0.092, 0.099), 0.02) - 0.0075; }
const BEANIE = [[0, 24], [60, 14], [95, 2], [130, -10], [180, -13]];
export function buildBeanie(M, cols, { lod = 0 }) {
  const W = M.cloth, a = rgb(cols[0]), b = rgb(cols[1]), nu = lod ? 12 : 50, O = V(), d = V(), top = lod ? 3 : 9;
  const P = (f, t, off) => { dir(f, t, d); return at(d.clone().multiplyScalar(cast(beanieField, O, d, 0.22) + off)); }, low = f => table(BEANIE, Math.abs(f))[0], rib = i => (lod ? 0 : i % 2 ? -0.0014 : 0);
  W.grid(nu, top, (i, j) => { const f = i / nu * 360 - 180, t = lerp(low(f) + 6, 90, Math.pow(j / top, 0.9)), [u, v] = lod ? WHITE : KNIT(lerp(0.01, 0.99, i / nu), j / top); return { p: P(f, t, rib(i) + 0.004 * smooth(0.5, 1, j / top) + 0.003 * noise2(f * 0.05 + 40, t * 0.08)), u, v, c: a, w: HEAD }; }, { closed: true });
  const cuff = lod ? [[-2, -0.004], [0, 0.006], [15, 0.006], [17, 0]] : [[2, -0.006], [-1, 0.001], [-0.5, 0.0062], [4, 0.0085], [9, 0.0088], [14, 0.0082], [17.5, 0.0058], [18, 0]];
  W.grid(nu, cuff.length - 1, (i, j) => { const f = i / nu * 360 - 180, [u, v] = lod ? WHITE : KNIT(lerp(0.01, 0.99, i / nu), j / 7); return { p: P(f, low(f) + cuff[j][0], cuff[j][1] + rib(i) * 1.3), u, v, c: b, w: HEAD }; }, { closed: true });
  if (lod) return; // dokuma etiket
  const lb = rgb('#c8502b'); W.grid(3, 2, (i, j) => { const f = lerp(20, 34, i / 3); return { p: P(f, low(f) + lerp(4, 12.5, j / 2), 0.0108), u: WHITE[0], v: WHITE[1], c: lb, w: HEAD }; }, { rim: { d: 0.004 } });
}

/** Siperli şapka: altı dilimli kumaş tepe, bant, kavisli siper, düğme. */
export function buildCap(M, cols, { lod = 0 }) {
  const W = M.cloth, a = rgb(cols[0]), b = rgb(cols[1]), under = rgb(cols[0], 0.6), nu = lod ? 12 : 48, top = lod ? 3 : 9, O = V(), d = V();
  const P = (f, t, off) => { dir(f, t, d); return at(d.clone().multiplyScalar(cast(beanieField, O, d, 0.22) + off)); }, low = f => lerp(19, -9, smooth(20, 165, Math.abs(f))), base = p => ({ p, u: WHITE[0], v: WHITE[1], w: HEAD });
  const seam = f => (lod ? 0 : 0.0012 * Math.exp(-Math.pow((((f + 360) % 60) - 30) / 4, 2)));
  W.grid(nu, top, (i, j) => { const f = i / nu * 360 - 180, v = j / top, t = lerp(low(f), 90, Math.pow(v, 0.9)); return { ...base(P(f, t, -0.002 + 0.0075 * smooth(0, 0.3, v) * smooth(1.05, 0.55, v) * (0.6 + 0.4 * Math.cos(f * DEG)) + (v < 0.99 ? seam(f) : 0))), c: a }; }, { closed: true });
  if (!lod) W.grid(nu, 3, (i, j) => { const f = i / nu * 360 - 180; return { ...base(P(f, low(f) - 1 + j * 2.6, [-0.004, 0.0012, 0.0014, -0.001][j])), c: a }; }, { closed: true });
  const n = lod ? 6 : 16, m = lod ? 1 : 5, FW = 56;
  W.grid(n, m, (i, j) => { const f = lerp(-FW, FW, i / n), k = j / m, x = Math.abs(f) / FW, len = 0.09 * Math.pow(1 - Math.pow(x, 3.2), 0.6), p = P(f, low(f) + 2.5, -0.001); p.x += Math.sin(f * DEG) * len * 0.22 * k; p.z += len * k; p.y -= 0.002 * k + 0.01 * k * k + 0.016 * x * x * k; return { ...base(p), c: lod || j > 0 ? b : a }; }, { flip: true, inner: { d: 0.0035, c: under } });
  if (lod) return; W.grid(8, 2, (i, j) => { const f = i / 8 * 360, r = [0.0085, 0.006, 0][j], p = P(0, 90, 0); p.x += Math.sin(f * DEG) * r; p.z += Math.cos(f * DEG) * r; p.y += [0, 0.0045, 0.0055][j]; return { ...base(p), c: b }; }, { closed: true });
  W.grid(4, 2, (i, j) => { const f = lerp(-9, 9, i / 4); return { ...base(P(f, low(f) + lerp(9, 22, j / 2), 0.009)), c: b }; }, { rim: { d: 0.004 } }); // ön arma
}

// ---------------------------------------------------------------- kasklar
const HO = V(0, 0.002, 0.012);
export function shellField(x, y, z) { // full face kabuk
  x = Math.abs(x); let d = ellipsoid(x, y - 0.022, z + 0.014, 0.1235, 0.139, 0.149);
  d = smin(d, ellipsoid(x, y + 0.05, z + 0.012, 0.113, 0.085, 0.128), 0.03); // ense
  const ch = Math.pow(Math.pow(x / 0.106, 2.3) + Math.pow(Math.abs(y + 0.083) / 0.062, 2.6) + Math.pow(z > 0.02 ? (z - 0.02) / 0.172 : (0.02 - z) / 0.11, 2.1), 1 / 2.25);
  d = smin(d, (ch - 1) * 0.06, 0.028);
  d = smin(d, capsule(x, y, z, RA, RB, 0.012, 0.006), 0.02); d = smin(d, capsule(x, y, z, RC, RD, 0.008, 0.006), 0.018); // yan kırım, sırt kanadı
  return d;
}
const RA = V(0.098, -0.045, 0.075), RB = V(0.108, -0.005, -0.075), RC = V(0.045, 0.135, 0.02), RD = V(0.06, 0.075, -0.125);
const halfField = (x, y, z) => smin(ellipsoid(x, y - 0.026, z + 0.014, 0.107, 0.117, 0.134), capsule(Math.abs(x), y, z, HA, HB, 0.008, 0.005), 0.02);
const HA = V(0.04, 0.12, 0.05), HB = V(0.055, 0.06, -0.115);
const PORT = 75, port = f => { const k = 1 - Math.pow(Math.min(1, Math.abs(f) / PORT), 3.2); return Math.sqrt(k); };
const portLow = f => lerp(3, -16.5, port(f)), portHigh = f => lerp(3, 29, port(f));
const CHIN = [[0, -41], [30, -42], [60, -46], [95, -52], [130, -48], [180, -41]];
const surf = (field, f, t, off, O = HO) => { const d = dir(f, t); return d.multiplyScalar(cast(field, O, d, 0.3) + off).add(O); };

/** Havalandırma delikleri: köşe hücrelerinde üçgen bırakarak yuvarlatır. H: yarım kabuktaki sütun sayısı. */
const vents = (H, holes, open) => (i, j) => {
  if (open && open(i, j)) return true; const left = i < H, h = left ? H - 1 - i : i - H;
  for (const [a, b, c, d] of holes) if (h >= a && h <= b && j >= c && j <= d) { const lo = h === a && a > 0, hi = h === b; if (j === c && lo) return left ? 'b' : 'a'; if (j === c && hi) return left ? 'a' : 'b'; if (j === d && lo) return left ? 'c' : 'd'; if (j === d && hi) return left ? 'd' : 'c'; return true; }
  return false;
};
export function buildFullFace(M, item) {
  const W = M.hard, S = M.soft, w = HEAD, lite = [1, 1, 1], black = rgb('#0e0f11'), foam = rgb('#23262b'), foam2 = rgb('#3a3f46'), acc = rgb(item.colors[1]), dh = item.guard > 20;
  const half = [0, 4, 8, 12, 17, 22, 28, 34, 40, 46, 52, 57.5, 62.5, 66.5, 70, 73, 75, 79, 84, 90, 97, 104, 112, 120, 128, 136, 144, 152, 160, 168, 174, 180], cols = mirrorList(half), nu = cols.length - 1, H = half.length - 1;
  const lowT = [0, 0.06, 0.2, 0.36, 0.52, 0.68, 0.86, 1], upT = [0, 0.05, 0.13, 0.22, 0.31, 0.4, 0.49, 0.58, 0.68, 0.82, 1], nl = lowT.length, g = V();
  const TH = (f, j) => { const b = table(CHIN, Math.abs(f))[0]; return j < nl ? lerp(b, portLow(f), lowT[j]) : lerp(portHigh(f), 90, upT[j - nl]); };
  // havalandırma: [ilk sütun, son sütun, ilk satır, son satır] yarım kabukta, hücre sırası
  const U = nl, holes = [[0, 1, 2, 3], [5, 8, 2, 4], [3, 5, U + 5, U + 8], [26, 28, 2, 4], [23, 24, U + 3, U + 6], ...(dh ? [[7, 9, U + 5, U + 8], [26, 27, U + 3, U + 6]] : [])];
  const isPort = (i, j) => j === nl - 1 && Math.abs(cols[i] + cols[i + 1]) / 2 < PORT;
  const cut = vents(H, holes, isPort);
  W.grid(nu, nl + upT.length - 1, (i, j) => {
    const f = cols[i], t = TH(f, j), p = surf(shellField, f, t, 0), [u, v] = hardUV(HARD.shell, (f + 180) / 360, clamp((t + 60) / 150, 0, 1));
    return { p: at(p), u, v, c: lite, w, n: gradient(shellField, p.x, p.y, p.z, g, 0.005) };
  }, { closed: true, skip: cut, rim: { d: 0.012, c: black } });
  // iç köpük: kabuğun 16 mm içinde, havalandırmadan ve ağızdan görünür
  const fc = mirrorList([0, 16, 32, 48, 62, 71, 75, 86, 100, 118, 138, 160, 180]), fl = [0, 0.4, 0.8, 1], fu = [0, 0.15, 0.35, 0.6, 1];
  S.grid(fc.length - 1, 8, (i, j) => { const f = fc[i], a = Math.abs(f), t = j < 4 ? lerp(table(CHIN, a)[0], portLow(f), fl[j]) : lerp(portHigh(f), 90, fu[j - 4]), p = surf(shellField, f, t, -0.0122 - 0.014 * smooth(40, 80, a) * smooth(140, 110, a) * smooth(30, 0, t)); return { p: at(p), c: a > 50 && a < 120 && j < 5 ? foam2 : foam, w }; }, { closed: true, skip: (i, j) => j === 3 && Math.abs(fc[i] + fc[i + 1]) / 2 < PORT, inner: { d: 0.006, c: foam } });
  // ağız ve ense fitili
  const bead = (pts, r, c, Bd) => { const n = pts.length; Bd.grid(5, n, (i, j) => { const p = pts[j % n], q = pts[(j + 1) % n], o = pts[(j + n - 1) % n], t = V().copy(q).sub(o).normalize(), nn = gradient(shellField, p.x, p.y, p.z, V()), b = V().crossVectors(t, nn).normalize(), a = i / 5 * Math.PI * 2, m = V().copy(nn).multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a)); return { p: at(p.clone().addScaledVector(m, r)), c, w, n: m }; }, { closed: true }); };
  const ring = []; for (let k = 0; k <= 22; k++) ring.push(surf(shellField, lerp(-PORT, PORT, k / 22), portHigh(lerp(-PORT, PORT, k / 22)), -0.001)); for (let k = 21; k > 0; k--) ring.push(surf(shellField, lerp(-PORT, PORT, k / 22), portLow(lerp(-PORT, PORT, k / 22)), -0.001));
  bead(ring, 0.0036, black, S); const hem = []; for (let k = 0; k < 30; k++) { const f = 180 - k * 12; hem.push(surf(shellField, f, table(CHIN, Math.abs(f))[0], -0.003)); } bead(hem, 0.0048, black, S);
  // çene ızgarası
  for (let k = -2; k <= 2; k++) { const p = surf(shellField, 0, -29 + k * 3.4, -0.009); S.box(at(p), V(0.017, 0, 0), V(0, 0.0014, 0), V(0, 0, 0.004), rgb('#3b3f45'), w); }
  buildVisor(M, shellField, acc, { len: dh ? 0.158 : 0.138, c: lite, holes: dh });
}

function buildVisor(M, field, acc, { len, c, holes, small = false }) {
  const W = M.hard, w = HEAD, nu = small ? 14 : 20, nv = small ? 4 : 8, A = small ? 58 : 82, g = V(), lift = small ? 0.02 : 0.2;
  W.grid(nu, nv, (i, j) => {
    const a = lerp(-A, A, i / nu), k = Math.cos(a / A * Math.PI / 2), v = j / nv, base = surf(field, a * 0.96, small ? 26 + 6 * k : 13 + 34 * Math.pow(k, 0.75), 0.0035), l = len * Math.pow(k, 0.62) * v; g.copy(base);
    base.z += l; base.y += l * lift - 0.018 * v * v * (1 - k) + 0.006 * gauss(a, 13) * smooth(0, 0.3, v) - 0.02 * v * v * v; base.x *= 1 - 0.13 * v * v; const [u, vv] = hardUV(HARD.visor, i / nu, v); return { p: at(base), u, v: vv, c, w };
  }, { skip: holes ? (i, j) => { const a = Math.abs((i + 0.5) / nu - 0.5) * 2; return j >= 3 && j < 6 && a > 0.12 && a < 0.36; } : null, flip: true, rim: { d: 0.0034 }, inner: { d: 0.0034, c: rgb('#17181b') } });
  if (small) return; const sc = surf(shellField, 79, 13, 0.0045), n = V(1, 0.05, 0.1), dk = rgb('#1b1d20');
  for (const side of [0, 1]) { W.side = side; W.disc(at(sc), n, 0.0135, 0.0055, acc, w, 14); W.disc(at(sc.clone().addScaledVector(n, 0.0052)), n, 0.0062, 0.0014, dk, w, 6); const s2 = surf(shellField, 62, -28, 0); W.disc(at(s2), gradient(shellField, s2.x, s2.y, s2.z, V()), 0.0055, 0.0022, dk, w, 8); }
  W.side = 0;
}

const HALF = [[0, 27], [35, 25], [62, 15], [85, 7], [108, 0], [135, -14], [180, -20]];
export function buildHalfHelmet(M, item) {
  const W = M.hard, S = M.soft, w = HEAD, half = [0, 7, 13, 19, 25, 32, 39, 47, 56, 66, 77, 88, 98, 107, 116, 126, 138, 148, 157, 166, 180], cols = mirrorList(half), nu = cols.length - 1, ts = [0, 0.06, 0.16, 0.26, 0.36, 0.46, 0.56, 0.67, 0.8, 1], g = V(), black = rgb('#121316');
  const TH = (f, j) => lerp(table(HALF, Math.abs(f))[0], 90, ts[j]), vent = vents(half.length - 1, [[0, 0, 4, 6], [3, 4, 2, 5], [6, 8, 4, 7], [11, 14, 3, 6], [16, 18, 2, 6]]);
  W.grid(nu, ts.length - 1, (i, j) => { const f = cols[i], t = TH(f, j), p = surf(halfField, f, t, 0), [u, v] = hardUV(HARD.shell, (f + 180) / 360, clamp((t + 60) / 150, 0, 1)); return { p: at(p), u, v, c: [1, 1, 1], w, n: gradient(halfField, p.x, p.y, p.z, g, 0.005) }; }, { closed: true, skip: vent, rim: { d: 0.017, c: black } });
  S.grid(nu, ts.length - 1, (i, j) => ({ p: at(surf(halfField, cols[i], TH(cols[i], j), -0.0165)), c: rgb('#2a2d32'), w }), { closed: true, inner: { d: 0.004, c: black } });
  buildVisor(M, halfField, null, { len: 0.05, c: [1, 1, 1], small: true });
  strapY(M);
}
/** Yarım kaskın çene kayışı: şakaktan ve ense yanından gelip çene altında birleşir. */
function strapY(M) {
  const S = M.soft, c = rgb('#17181a'), w = HEAD, pts = (P) => P.map(q => V(...q)), rib = (P) => S.grid(P.length - 1, 1, (i, j) => { const p = P[i], t = V().copy(P[Math.min(i + 1, P.length - 1)]).sub(P[Math.max(0, i - 1)]).normalize(), out = V(p.x, 0, p.z * 0.4 + 0.01).normalize(), b = V().crossVectors(out, t).normalize(); return { p: at(p.clone().addScaledVector(b, (j - 0.5) * 0.013)), c, w }; }, { inner: { d: 0.0016, c } });
  for (const side of [0, 1]) { S.side = side; rib(pts([[0.086, 0.03, 0.05], [0.0825, -0.01, 0.035], [0.0765, -0.055, 0.03], [0.062, -0.092, 0.035], [0.035, -0.116, 0.045], [0, -0.123, 0.05]])); rib(pts([[0.087, 0.01, -0.045], [0.0835, -0.03, -0.012], [0.0765, -0.055, 0.03]])); S.box(at(V(0.0785, -0.055, 0.03)), V(0.0015, 0, 0), V(0, 0.009, 0), V(0, 0, 0.008), rgb('#3a3d42'), w); } S.side = 0;
}

/** lod=1 kask: kabuk, göz açıklığı ve siperlik. */
export function buildSimpleHelmet(W, item, lens) {
  const a = rgb(item.colors[0]), b = rgb(item.colors[1]), full = item.style === 'full', F = full ? shellField : halfField, dk = rgb(lens || '#15171a'), g = V(), fs = [-180, -140, -105, -76, -50, -22, 0, 22, 50, 76, 105, 140, 180], w = HEAD;
  const rows = full ? [f => table(CHIN, Math.abs(f))[0], f => lerp(table(CHIN, Math.abs(f))[0], portLow(f), 0.5), portLow, portHigh, f => lerp(portHigh(f), 90, 0.4), () => 90] : [f => table(HALF, Math.abs(f))[0], f => lerp(table(HALF, Math.abs(f))[0], 90, 0.35), f => lerp(table(HALF, Math.abs(f))[0], 90, 0.7), () => 90];
  const P = (f, t, o) => surf(F, f, t, o); W.grid(fs.length - 1, rows.length - 1, (i, j) => { const p = P(fs[i], rows[j](fs[i]), 0); return { p: at(p), c: full && j < 2 ? b : a, w, n: gradient(F, p.x, p.y, p.z, g, 0.006) }; }, { closed: true, skip: full ? (i, j) => j === 2 && Math.abs(fs[i] + fs[i + 1]) / 2 < 76 : null });
  if (full) W.grid(6, 2, (i, j) => { const f = lerp(-74, 74, i / 6); return { p: at(P(f, lerp(portLow(f), portHigh(f), j / 2), -0.022)), c: dk, w }; });
  const n = full ? 6 : 4, A = full ? 78 : 50; W.grid(n, 2, (i, j) => { const f = lerp(-A, A, i / n), q = Math.cos(f / A * Math.PI / 2), p = P(f, full ? 13 + 32 * q : 26 + 6 * q, 0.004); p.z += (full ? 0.14 : 0.05) * Math.pow(q, 0.6) * j / 2; p.y += full ? 0.012 * j * q : 0; return { p: at(p), c: a, w }; }, { flip: true, inner: { d: 0.004, c: rgb('#17181b') } });
}

// ---------------------------------------------------------------- gözlük
const gy = (f, k) => lerp(-0.036 + 0.021 * gauss(f, 10) + 0.012 * Math.pow(Math.abs(f) / 62, 3), 0.044 - 0.014 * Math.pow(Math.abs(f) / 62, 2.5), k);
const gp = (f, y, off = 0) => { const a = f * DEG; return V((0.083 + off) * Math.sin(a), y + 0.001, (0.112 + off) * Math.cos(a) - 0.002 - 0.10 * y * y * 8); };
export function buildGoggles(M, item, over) {
  const S = M.soft, w = HEAD, fr = rgb(item.frame), dk = rgb('#141518'), A = 62, pts = [], n = 16;
  for (let i = 0; i <= n; i++) pts.push([lerp(-A, A, i / n), 1]); for (let i = 1; i < 5; i++) pts.push([A, 1 - i / 5, 1]); for (let i = 0; i <= n; i++) pts.push([lerp(A, -A, i / n), 0]); for (let i = 1; i < 5; i++) pts.push([-A, i / 5, 1]);
  const m = pts.length, P = pts.map(([f, k, e]) => gp(f + (e ? Math.sign(f) * 4 * Math.sin(k * Math.PI) : 0), gy(f, k)));
  const frame = (Bd, prof, c) => Bd.grid(prof.length, m, (i, j) => { const p = P[j % m], t = V().copy(P[(j + 1) % m]).sub(P[(j + m - 1) % m]).normalize(), o = V(p.x, 0, p.z).normalize(), b = V().crossVectors(o, t).normalize(), [q, r] = prof[i % prof.length]; return { p: at(p.clone().addScaledVector(o, r).addScaledVector(b, q)), c, w, u: 0.99, v: 0.01 }; }, { closed: true });
  frame(M.hard, [[-0.0035, -0.002], [0.007, -0.002], [0.0085, 0.001], [0.007, 0.005], [-0.001, 0.0062], [-0.0035, 0.003]], fr); frame(S, [[-0.002, -0.021], [0.0095, -0.021], [0.0075, -0.001], [-0.001, -0.001]], dk);
  M.lens.grid(16, 5, (i, j) => { const f = lerp(-A, A, i / 16), p = gp(f, gy(f, j / 5), 0.0025); return { p: at(p), u: i / 16, v: j / 5, c: [1, 1, 1], w }; });
  // kayış: çerçeveden çıkar, kaskın/berenin dışından dolaşır
  const field = { full: shellField, half: halfField, none: beanieField }[over], O = V(0, 0, 0), sy = f => lerp(0.004, over === 'full' ? 0.03 : 0.022, smooth(60, 180, Math.abs(f))), stripe = rgb(item.lens), nu = 36, prof = [[-0.0195, 0], [-0.019, 0.0024], [-0.007, 0.0026], [-0.0069, 0.0026], [0.007, 0.0026], [0.0071, 0.0026], [0.019, 0.0024], [0.0195, 0]];
  S.grid(nu, prof.length - 1, (i, j) => { const f = lerp(60, 300, i / nu), ff = f > 180 ? f - 360 : f, y = sy(ff) + prof[j][0], d = V(Math.sin(f * DEG), 0, Math.cos(f * DEG)), r = cast(field, O.set(0, y, 0), d, 0.3) + 0.0012 + prof[j][1], g = gp(clamp(ff, -A, A), y, 0.002), k = smooth(60, 82, Math.abs(ff)); const p = d.multiplyScalar(r).add(O).lerp(g, 1 - k); return { p: at(p), c: j >= 3 && j <= 4 ? stripe : fr, w }; });
  for (const side of [0, 1]) { M.hard.side = side; const p = gp(61, 0.004, 0.003); M.hard.box(at(p), V(0.003, 0, -0.008), V(0, 0.021, 0), V(0.004, 0, 0.0015), fr, w); } M.hard.side = 0;
}
