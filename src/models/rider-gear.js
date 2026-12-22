import { Vector3 } from 'three';
import { lerp, smooth } from '../core/math.js';
import { B, BIND, L } from './rider-rig.js';
import { smin, smax, ellipsoid, capsule, cast, gradient, rgb, chain, blend } from './rider-mesh.js';
import { armAt, armFrame, gauss, legAt, legFrame, limbArm, limbLeg, lowerField, upperW } from './rider-body.js';
import { HARD, WHITE, hardUV } from './outfit.js';

/** Göğüslük, tam zırh, dizlik ve ayakkabı. Plakalar kumaş alanının üstüne ışınla oturtulur, kalınlıklıdır. */
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), DEG = Math.PI / 180, ONE = [1, 1, 1];
const spineZ = y => -0.012 * smooth(1.1, 1.3, y);

/** Gövde plakası: f0(v), f1(v) derece sınırları (0 ön), y0..y1. off(u,v) kumaştan yükseklik. */
function plate(W, field, { f0, f1, y0, y1, nu, nv, off, c, w, skip, rim = 0.012, back, uv = null, curve = () => 0 }) {
  const o = V(), d = V(), g = V();
  W.grid(nu, nv, (i, j) => {
    const u = i / nu, v = j / nv, f = lerp(f0(v), f1(v), u) * DEG, y = lerp(y0, y1, v) + curve(u, v); o.set(0, y, spineZ(y)); d.set(Math.sin(f), 0, Math.cos(f));
    const r = Math.min(cast(field, o, d, 0.3), 0.215 / Math.max(0.2, Math.abs(d.x))), q = d.clone().multiplyScalar(r).add(o); gradient(field, q.x, q.y, q.z, g); const p = q.clone().addScaledVector(g, off(u, v)), t = uv ? uv(u, v) : WHITE;
    return { p, u: t[0], v: t[1], c, w: typeof w === 'function' ? w(q) : w };
  }, { skip, rim: { d: rim, c: back }, edges: true });
}
/** Uzuv plakası: s0..s1 boyunca, açı f0..f1 (tur; 0 ön/iç, .25 üst/dış, .5 arka). */
function limbPlate(W, field, { at, frame, s0, s1, f0, f1, nu, nv, off, c, w, rim = 0.01, back, skip = null, closed = false, max = 0.16, uv = WHITE }) {
  const d = V(), g = V();
  W.grid(nu, nv, (i, j) => {
    const u = i / nu, v = j / nv, f = lerp(f0(v), f1(v), u) * Math.PI * 2, s = lerp(s0, s1, v), o = at(s), [a, b] = frame(s); d.copy(a).multiplyScalar(Math.cos(f)).addScaledVector(b, Math.sin(f));
    const q = d.clone().multiplyScalar(cast(field, o, d, max)).add(o); gradient(field, q.x, q.y, q.z, g); return { p: q.clone().addScaledVector(g, off(u, v)), u: uv[0], v: uv[1], c, w: typeof w === 'function' ? w(q, s) : w };
  }, { flip: true, closed, skip, rim: { d: rim, c: back } });
}
const k = v => () => v, dome = (u, v, e = 0.16) => smooth(0, e, u) * smooth(1, 1 - e, u) * smooth(0, e, v) * smooth(1, 1 - e, v);

const chestW = q => blend([[B.chest, 1]], upperW(q), 0.35);
/** style 'chest' | 'suit'. field: formanın alanı. */
export function buildArmor(M, item, field) {
  const H = M.hard, S = M.soft, a = rgb(item.colors[0]), b = rgb(item.colors[1]), dk = rgb('#101113'), web = rgb('#17181b'), foam = rgb('#2b2e33'), suit = item.style === 'suit';
  // file iç yelek: plakaların altından taşan ince kenar
  const half = v => 33 + 13 * smooth(0, 0.6, v) - 4 * smooth(0.8, 1, v), low = rgb(item.colors[0], 0.8);
  plate(S, field, { f0: v => -half(v) - 3.5, f1: v => half(v) + 3.5, y0: 1.108, y1: 1.418, nu: 12, nv: 8, off: k(0.0065), c: foam, w: chestW, back: dk });
  // tek parça geniş göğüs kalkanı: köprücük kemiğine kadar çıkar, yanları kaburgaya sarar; düz yüzey, kenar pahı, yatay hava yarıkları
  const HU = v => 36 + 8 * smooth(0, 0.55, v) - 3 * smooth(0.75, 1, v);
  plate(H, field, { f0: v => -HU(v), f1: HU, y0: 1.24, y1: 1.412, nu: 20, nv: 9, c: a, w: chestW, back: dk, rim: 0.014, curve: (u, v) => { const t = Math.abs(u - 0.5) * 2; return 0.018 * t * t * smooth(0.5, 1, v) + 0.014 * t * t * smooth(0.5, 0, v); },
    off: (u, v) => { const t = Math.abs(u - 0.5) * 2; return 0.0135 + 0.006 * dome(u, v, 0.09) + 0.005 * smooth(0.3, 0.36, t) * smooth(0.95, 0.88, t) * smooth(0.1, 0.18, v) * smooth(0.95, 0.86, v); },
    skip: (q, r) => { const t = q < 10 ? 9 - q : q - 10; return (r === 2 || r === 4 || r === 6) && t >= 4 && t <= (r === 6 ? 6 : 7); } });
  // iman tahtası çubuğu, yanlarda ince kemer yuvası
  plate(H, field, { f0: v => -4 - 5 * v, f1: v => 4 + 5 * v, y0: 1.262, y1: 1.384, nu: 4, nv: 4, off: (u, v) => 0.0235 + 0.005 * dome(u, v, 0.35), c: b, w: chestW, back: dk, rim: 0.012 });
  // karın: birbirinin üstüne binen üç eklemli dilim
  for (let n = 0; n < 3; n++) { const w = 33 - n * 2.5; plate(H, field, { f0: v => -w - 2 * v, f1: v => w + 2 * v, y0: 1.122 + (2 - n) * 0.04, y1: 1.158 + (2 - n) * 0.04, nu: 10, nv: 3, curve: u => -0.012 * (1 - Math.pow(Math.abs(u - 0.5) * 2, 1.5)), off: (u, v) => 0.0135 - n * 0.0012 + 0.008 * dome(u, v, 0.28), c: low, w: chestW, back: dk, rim: 0.011, skip: (q, r) => r === 1 && (q === 2 || q === 7) }); }
  // sırt: köpük taban, plaka, omurga dilimleri
  const bh = v => 24 + 18 * smooth(0, 0.5, v) - 8 * smooth(0.75, 1, v);
  plate(S, field, { f0: v => 180 - bh(v) - 4, f1: v => 180 + bh(v) + 4, y0: 1.055, y1: 1.428, nu: 12, nv: 9, off: k(0.0065), c: foam, w: chestW, back: dk });
  plate(H, field, { f0: v => 180 - bh(v), f1: v => 180 + bh(v), y0: 1.07, y1: 1.418, nu: 16, nv: 12, off: (u, v) => 0.012 + 0.01 * dome(u, v, 0.12), c: ONE, w: chestW, back: dk, rim: 0.013, uv: (u, v) => hardUV(HARD.plate, u, v), skip: (i, j) => { const u = Math.abs((i + 0.5) / 16 - 0.5) * 2; return (j === 2 || j === 4) && u > 0.35 && u < 0.72; } });
  // askılar: omuz üstünden ve yanlardan
  const arc = (Bd, x0, x1, off, c, a0, a1, n, rim, w = q => blend(chestW(q), upperW(q), 0.6)) => { const o = V(), d = V(), g = V(); Bd.grid(3, n, (i, j) => { const x = lerp(x0, x1, i / 3), t = lerp(a0, a1, j / n) * DEG; o.set(x, 1.34, -0.018); d.set(0, Math.sin(t), Math.cos(t)); const q = d.clone().multiplyScalar(cast(field, o, d, 0.25)).add(o); gradient(field, q.x, q.y, q.z, g); return { p: q.clone().addScaledVector(g, off), c, w: w(q), u: WHITE[0], v: WHITE[1] }; }, { flip: false, rim: { d: rim, c: dk } }); };
  for (const side of [0, 1]) {
    H.side = S.side = side; arc(S, 0.072, 0.132, 0.0065, foam, 26, 152, 12, 0.005); if (!suit) arc(H, 0.079, 0.125, 0.0115, a, 38, 132, 12, 0.005);
    for (const y of [1.135, 1.2]) plate(S, field, { f0: k(38), f1: k(150), y0: y, y1: y + 0.028, nu: 9, nv: 1, off: k(0.0055), c: web, w: chestW, back: dk, rim: 0.005 });
    for (const y of [1.149, 1.214]) { const o = V(0, y, 0), d = V(Math.sin(68 * DEG), 0, Math.cos(68 * DEG)), p = d.clone().multiplyScalar(cast(field, o, d, 0.3) + 0.008).add(o), t = V(d.z, 0, -d.x); H.box(p, t.multiplyScalar(0.013), V(0, 0.017, 0), d.clone().multiplyScalar(0.003), b, chestW(p)); }
    if (suit) {
      const arm = { at: armAt, frame: armFrame, back: dk }, sh = [[B.shoulder, 0.55], [B.arm, 0.45]];
      for (let n = 0; n < 3; n++) limbPlate(H, field, { ...arm, s0: -0.055 + n * 0.052, s1: 0.012 + n * 0.052, f0: v => 0.02 + n * 0.012 - 0.0 * v, f1: v => 0.5 - n * 0.012, nu: 9, nv: 4, off: (u, v) => 0.017 - n * 0.0025 + 0.008 * dome(u, v, 0.35), c: n === 1 ? b : a, w: n ? sh : [[B.shoulder, 0.6], [B.clav, 0.4]], rim: 0.012 });
      limbPlate(S, field, { ...arm, s0: 0.16, s1: 0.45, f0: k(0), f1: k(1), closed: true, nu: 12, nv: 7, off: k(0.0085), c: foam, w: (q, s) => limbArm(s), rim: 0.004 });
      limbPlate(H, field, { ...arm, s0: 0.225, s1: 0.335, f0: v => 0.5 - 0.17 * Math.sin(Math.PI * (0.16 + 0.68 * v)), f1: v => 0.5 + 0.17 * Math.sin(Math.PI * (0.16 + 0.68 * v)), nu: 7, nv: 6, off: (u, v) => 0.012 + 0.018 * Math.pow(dome(u, v, 0.5), 0.8), c: a, w: [[B.elbow, 1]], rim: 0.012 });
      limbPlate(H, field, { ...arm, s0: 0.35, s1: 0.455, f0: v => 0.27 + 0.03 * v, f1: v => 0.6 - 0.04 * v, nu: 6, nv: 5, off: (u, v) => 0.010 + 0.007 * dome(u, v, 0.3), c: b, w: [[B.fore, 0.6], [B.twist, 0.4]], rim: 0.008 });
    }
  }
  H.side = S.side = 0;
}

/** Dizlik. skin: çıplak bacak üstünde (şort). */
export function buildPads(M, item, field, bare) {
  const H = M.hard, S = M.soft, a = rgb(item.colors[0]), b = rgb(item.colors[1]), dk = rgb('#101113'), u0 = L.thigh, f = bare ? lowerField() : field, leg = { at: legAt, frame: legFrame, back: dk, max: 0.14 }, lw = (q, s) => limbLeg(s), hard = item.style === 'hard';
  const wrap = (s0, s1, off, c, rim = off) => limbPlate(S, f, { ...leg, s0, s1, f0: k(0), f1: k(1), closed: true, nu: 12, nv: Math.max(1, Math.round((s1 - s0) / 0.04)), off: k(off), c, w: lw, rim });
  for (const side of [0, 1]) {
    H.side = S.side = side;
    if (!hard) {
      wrap(u0 - 0.115, u0 + 0.125, 0.0055, a); wrap(u0 - 0.118, u0 - 0.09, 0.0085, b, 0.004); wrap(u0 + 0.1, u0 + 0.128, 0.0085, b, 0.004);
      const w = [[B.knee, 0.8], [B.shin, 0.2]], P = (s0, s1, r, off, c) => limbPlate(S, f, { ...leg, s0, s1, f0: v => -r * Math.sqrt(1 - Math.pow(Math.abs(v - 0.5) * 2, 3) * 0.7), f1: v => r * Math.sqrt(1 - Math.pow(Math.abs(v - 0.5) * 2, 3) * 0.7), nu: 8, nv: 6, off: (u, v) => 0.006 + off * dome(u, v, 0.35), c, w, rim: 0.004 });
      P(u0 - 0.075, u0 - 0.018, 0.15, 0.013, b); P(u0 - 0.012, u0 + 0.042, 0.15, 0.015, b); P(u0 + 0.048, u0 + 0.095, 0.13, 0.012, b);
      continue;
    }
    wrap(u0 - 0.135, u0 + 0.13, 0.009, dk, 0.012); for (const s of [u0 - 0.115, u0 + 0.085, u0 + 0.255]) wrap(s, s + 0.032, 0.0125, rgb('#2a2d32'), 0.008);
    const oval = (r, p = 2.6) => v => r * Math.pow(1 - Math.pow(Math.abs(v - 0.5) * 2, p) * 0.62, 0.7);
    const thighP = oval(0.13), cup = oval(0.17), kn = [[B.knee, 1]], shin = [[B.shin, 1]], shinR = v => 0.165 - 0.075 * v;
    limbPlate(H, f, { ...leg, s0: u0 - 0.128, s1: u0 - 0.052, f0: v => -thighP(v), f1: thighP, nu: 8, nv: 5, off: (u, v) => 0.011 + 0.008 * dome(u, v, 0.3), c: b, w: [[B.thigh, 0.75], [B.knee, 0.25]] });
    limbPlate(H, f, { ...leg, s0: u0 - 0.068, s1: u0 + 0.07, f0: v => -cup(v), f1: cup, nu: 9, nv: 12, off: (u, v) => 0.017 + 0.017 * Math.pow(dome(u, v, 0.5), 0.75) + 0.003 * gauss(Math.abs(u - 0.5) - 0.26, 0.05), c: a, w: kn, rim: 0.014, skip: (i, j) => (j === 3 || j === 6) && (i === 2 || i === 9) });
    limbPlate(H, f, { ...leg, s0: u0 + 0.055, s1: u0 + 0.315, f0: v => -shinR(v), f1: shinR, nu: 8, nv: 11, off: (u, v) => 0.012 + 0.009 * dome(u, v, 0.14) + 0.006 * gauss(u - 0.5, 0.09), c: a, w: shin, rim: 0.012, skip: (i, j) => j >= 2 && j < 10 && j % 3 !== 1 && (i === 1 || i === 6) });
    limbPlate(H, f, { ...leg, s0: u0 + 0.10, s1: u0 + 0.225, f0: v => -0.055 + 0.025 * v, f1: v => 0.055 - 0.025 * v, nu: 4, nv: 5, off: (u, v) => 0.026 + 0.004 * dome(u, v, 0.3), c: b, w: shin, rim: 0.012 });
    const s = V(1, 0, 0.15).normalize(), at = legAt(u0).addScaledVector(s, cast(f, legAt(u0), s, 0.14) + 0.012); H.disc(at, s, 0.0115, 0.0045, b, kn, 10, WHITE);
  }
  H.side = S.side = 0;
}

/** lod=1: zırh ve dizliğin iki-üç parçalık hali. */
export function buildSimpleArmor(W, item, field) {
  const a = rgb(item.colors[0]), b = rgb(item.colors[1]), o = { nu: 5, nv: 3, off: k(0.016), w: chestW, back: a };
  plate(W, field, { ...o, f0: v => -32 - 14 * v, f1: v => 32 + 14 * v, y0: 1.12, y1: 1.4, c: a }); plate(W, field, { ...o, f0: v => 150 - 8 * v, f1: v => 210 + 8 * v, y0: 1.08, y1: 1.41, c: a }); plate(W, field, { ...o, nu: 2, nv: 2, f0: k(-4), f1: k(4), off: k(0.021), y0: 1.235, y1: 1.355, c: b });
  if (item.style === 'suit') for (const side of [0, 1]) { W.side = side; limbPlate(W, field, { at: armAt, frame: armFrame, back: a, s0: -0.05, s1: 0.1, f0: k(0.02), f1: k(0.5), nu: 4, nv: 2, off: k(0.016), c: b, w: [[B.shoulder, 0.6], [B.arm, 0.4]] }); } W.side = 0;
}
export function buildSimplePads(W, item, field, bare) {
  const f = bare ? lowerField() : field, a = rgb(item.colors[0]), b = rgb(item.colors[1]), u0 = L.thigh;
  for (const side of [0, 1]) { W.side = side; const o = { at: legAt, frame: legFrame, back: a, f0: k(-0.2), f1: k(0.2), nu: 4, max: 0.14 }; limbPlate(W, f, { ...o, s0: u0 - 0.08, s1: u0 + 0.07, nv: 3, off: k(0.018), c: a, w: [[B.knee, 1]] }); if (item.style === 'hard') limbPlate(W, f, { ...o, s0: u0 + 0.08, s1: u0 + 0.29, nv: 2, off: k(0.013), c: b, w: [[B.shin, 1]] }); }
  W.side = 0;
}

// ---------------------------------------------------------------- ayakkabı
const A = BIND.ankle, fp = p => V(p.x + A.x, p.y + A.y, p.z + A.z), footW = z => chain([[0.085, B.foot], [0.13, B.toe]], z);
const shoeField = hi => (x, y, z) => {
  let d = ellipsoid(x, y + 0.046, z + 0.030, 0.0365, 0.05, 0.043); d = smin(d, capsule(x, y, z, S0, S1, 0.0375, 0.036), 0.02); d = smin(d, capsule(x, y, z, S2, S3, 0.037, 0.0315), 0.025); d = smin(d, ellipsoid(x - 0.005, y + 0.058, z - 0.137, 0.0455, 0.031, 0.056), 0.02);
  return smax(d, -0.0725 - y, 0.004) - hi;
};
const S0 = V(0, -0.006, -0.012), S1 = V(0, -0.045, -0.012), S2 = V(0, -0.02, 0.016), S3 = V(0.004, -0.052, 0.105);
const outline = (x, z) => Math.min(capsule(x, 0, z, O0, O1, 0.0355, 0.045), capsule(x, 0, z, O1, O2, 0.045, 0.0475)), O0 = V(0, 0, -0.03), O1 = V(0.004, 0, 0.09), O2 = V(0.006, 0, 0.14);
const spring = z => 0.012 * smooth(0.12, 0.2, z) + 0.003 * smooth(-0.04, -0.075, z);
export function buildShoes(M, item, { lod = 0 }) {
  const S = M.soft, a = rgb(item.colors[0]), b = rgb(item.colors[1]), dh = item.grip > 80, flat = item.grip > 60, sole = flat ? b : rgb('#ddd6c6'), solD = rgb(flat ? item.colors[1] : '#b9b09c', 0.55), field = shoeField(0.001), o = V(), d = V(), dark = rgb('#141517'), lace = lod ? null : rgb(dh ? '#d8d4c8' : flat ? '#c9bfa8' : '#f1ece0');
  const zs = lod ? [-0.073, -0.05, 0.0, 0.07, 0.13, 0.185, 0.193] : [-0.0735, -0.071, -0.062, -0.045, -0.02, 0.005, 0.03, 0.06, 0.09, 0.12, 0.15, 0.172, 0.187, 0.1925, 0.194], nu = lod ? 7 : 14;
  for (const side of [0, 1]) {
    S.side = side;
    const loft = (fld, list, c, extra = 0) => S.grid(nu, list.length - 1, (i, j) => {
      const z = list[j], t = i / nu * Math.PI * 2, end = extra ? z > 0 && j === list.length - 1 : (j === 0 || j === list.length - 1), cy = -0.054; o.set(0.003, cy, z); d.set(Math.sin(t), Math.cos(t), 0); const r = end ? 0 : cast(fld, o, d, 0.1), p = d.clone().multiplyScalar(r).add(o); p.y += spring(z) * smooth(0, -0.05, p.y);
      return { p: fp(p), c: typeof c === 'function' ? c(p) : c, w: footW(z), u: WHITE[0], v: WHITE[1] };
    }, { closed: true, flip: true });
    loft(field, zs, a);
    // taban: kontur halkası, ince diş çizgisi
    const n = lod ? 10 : 20, rows = lod ? [[0, -0.088, 0], [1, -0.088, 0.001], [1, -0.066, 0.003], [0.8, -0.062, 0]] : [[0, -0.088, 0], [0.86, -0.088, 0], [0.975, -0.0875, 0], [1, -0.084, 0.001], [1, -0.079, 0.002], [1, -0.0785, 0], [1, -0.076, 0.002], [1, -0.067, 0.0025], [0.985, -0.0635, 0], [0.8, -0.063, 0]], lines = lod ? 9 : 4;
    S.grid(n, rows.length - 1, (i, j) => { const t = i / n * Math.PI * 2, [m, y, out] = rows[j]; o.set(0.003, 0, 0.055); d.set(Math.sin(t), 0, Math.cos(t)); let r = cast((x, _, z) => outline(x, z), o, d, 0.2); r = (r + out) * m; const p = d.clone().multiplyScalar(r).add(o); p.y = y + spring(p.z); return { p: fp(p), c: j === lines + 1 || j < 2 ? solD : sole, w: footW(p.z), u: WHITE[0], v: WHITE[1] }; }, { closed: true });
    if (lod) continue;
    if (!flat) loft(shoeField(0.0026), [0.14, 0.15, 0.162, 0.174, 0.184, 0.1915, 0.1975], b, 1); else if (dh) loft(shoeField(0.0036), [0.118, 0.13, 0.145, 0.16, 0.174, 0.184, 0.1925, 0.1985], dark, 1); // burun
    loft(shoeField(0.0026), [-0.0755, -0.068, -0.056, -0.042], flat ? dark : b, 1); // topuk
    // bilek yakası
    const hy = dh ? 0.05 : 0.014, col = [[-0.03, 0.001], [-0.012, 0.0035], [hy * 0.6, 0.005], [hy - 0.004, 0.006], [hy, 0.0035], [hy - 0.003, -0.002], [hy - 0.03, -0.004]], cf = capsuleField();
    S.grid(14, col.length - 1, (i, j) => { const t = i / 14 * Math.PI * 2, [y, off] = col[j]; o.set(0, y + (dh ? 0.012 * -Math.cos(t) : 0.006 * -Math.cos(t)) * smooth(-0.02, hy, y), -0.012); d.set(Math.sin(t), 0, Math.cos(t)); const p = d.clone().multiplyScalar(cast(cf, o, d, 0.1) + off).add(o); return { p: fp(p), c: j > 4 ? dark : dh ? a : a, w: [[B.foot, 1 - smooth(0, 0.05, y) * 0.55], [B.shin, smooth(0, 0.05, y) * 0.55 + 1e-4]], u: WHITE[0], v: WHITE[1] }; }, { closed: true });
    if (dh) { const cap = V(0.0425, 0.012, -0.008); S.disc(fp(cap), V(1, 0.05, 0), 0.02, 0.0045, b, [[B.foot, 0.8], [B.shin, 0.2]], 12); }
    // dil + bağcıklar + yan şerit
    const top = (x, z, off) => { o.set(x, -0.054, z); d.set(0, 1, 0); return V(x, -0.054 + cast(field, o, d, 0.12) + off, z); };
    S.grid(2, 6, (i, j) => { const x = lerp(-0.017, 0.017, i / 2), z = lerp(0.112, 0.024, j / 6); return { p: fp(top(x, z, 0.0012)), c: rgb(item.colors[0], 0.6), w: footW(z) }; });
    for (let n = 0; n < 5; n++) { const z = 0.104 - n * 0.0165, row = i => { const x = lerp(-0.0215, 0.0215, i / 4), q = top(x, z + (n % 2 ? 1 : -1) * x * 0.12, 0.0024); return { p: fp(q), a: V(0, 0.8, 0.6), b: V(0, 0.6, -0.8), ra: 0.0026, rb: 0.0036, c: lace, w: footW(z) }; }; S.tube(Array.from({ length: 5 }, (_, i) => row(i)), 4, { flip: true }); }
    const strp = (z0, sl, wd, c) => S.grid(1, 4, (i, j) => { const y = lerp(-0.058, -0.018, j / 4), z = z0 + sl * (j / 4) + wd * (i - 0.5); o.set(0, y, z); d.set(1, 0, 0); return { p: fp(V(cast(field, o, d, 0.09) + 0.0013, y, z)), c, w: footW(z) }; }, { flip: true });
    const strI = (z0, sl, wd, c) => S.grid(1, 4, (i, j) => { const y = lerp(-0.058, -0.018, j / 4), z = z0 + sl * (j / 4) + wd * (i - 0.5); o.set(0, y, z); d.set(-1, 0, 0); return { p: fp(V(-cast(field, o, d, 0.09) - 0.0013, y, z)), c, w: footW(z) }; });
    for (const [z, c] of [[0.062, b], [0.040, b]]) { strp(z, -0.03, 0.011, c); strI(z, -0.03, 0.011, c); }
  }
  S.side = 0;
}
const capsuleField = () => (x, y, z) => capsule(x, 0, z, CF0, CF1, 0.036, 0.034), CF0 = V(0, 0, -0.016), CF1 = V(0, 0, 0.006);

/** Eldiven: el sırtı plakaları ve bilek bandı (el gövdesi rider-body'de). */
export function buildGloveTrim(M, item, handPt) {
  const S = M.soft, H = M.hard, a = rgb(item.colors[0]), b = rgb(item.colors[1]), w = [[B.hand, 1]], O = handPt(0, 0, 0), ax = v => handPt(v.x, v.y, v.z).sub(O);
  for (const side of [0, 1]) {
    S.side = H.side = side;
    // bilek bandı: el ile önkol burulma kemiği arasında
    const rows = [[-0.052, 0.0325, 0.0275], [-0.0515, 0.0345, 0.0295], [-0.03, 0.0345, 0.0285], [-0.008, 0.0345, 0.0265], [-0.0075, 0.031, 0.024]];
    S.tube(rows.map(([y, ra, rb]) => ({ p: handPt(0, y, 0), a: ax(V(1, 0, 0)), b: ax(V(0, 0, 1)), ra, rb, c: y > -0.03 ? b : a, w: chain([[-0.055, B.twist], [0, B.hand]], y) })), 16, { caps: [0, 0], flip: true, u: WHITE[0], v: WHITE[1] });
    for (const [x, y, r] of [[0.030, 0.091, 0.0068], [0.0105, 0.097, 0.0074], [-0.0105, 0.093, 0.007], [-0.029, 0.084, 0.006]]) H.tube([[0, 1], [0.003, 0.95], [0.0055, 0.6]].map(([h, m]) => ({ p: handPt(x, y - 0.004, 0.0105 + h), a: ax(V(1, 0, 0)), b: ax(V(0, 1, 0)), ra: r * 1.12 * m, rb: r * 1.55 * m, c: b, w })), 7, { caps: [0, 1], u: WHITE[0], v: WHITE[1] });
    S.grid(4, 3, (i, j) => { const x = lerp(-0.026, 0.026, i / 4), y = lerp(0.03, 0.066, j / 3); return { p: handPt(x, y, 0.0168 * Math.sqrt(Math.max(0, 1 - (x / 0.046) ** 2 - ((y - 0.056) / 0.066) ** 2)) + 0.0034), c: b, w }; }, { flip: false, rim: { d: 0.003 } });
  }
  S.side = H.side = 0;
}
