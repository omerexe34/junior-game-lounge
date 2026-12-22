import { Vector3 } from 'three';
import { lerp, smooth, noise2 } from '../core/math.js';
import { B, BIND, FINGER, L, SIDE_N, THUMB } from './rider-rig.js';
import { smin, smax, ellipsoid, capsule, cast, gradient, table, rgb, mix3, chain, blend } from './rider-mesh.js';
import { UV, uvIn, WHITE } from './outfit.js';

/**
 * Beden ve kumaş. Önce bağlama duruşunda uzaklık alanı (gövde + kollar, leğen + bacaklar) tanımlanır, sonra eksenlerden
 * dışa ışın atılarak ilmekler (loft) örülür. Ağırlıklar yalnızca KONUMA bağlı olduğundan kol ile gövde, bacak ile leğen
 * dikişte aynı yüzeyde kalır: hiçbir pozda açıklık oluşmaz.
 */
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), TAU = Math.PI * 2;
const S = BIND.shoulder, E = BIND.elbow, Wr = BIND.wrist, H = BIND.hip, K = BIND.knee, A = BIND.ankle;
const gauss = (x, w) => Math.exp(-(x * x) / (w * w));

// y, yarı en, ön derinlik, arka derinlik, z merkezi (çıplak beden)
const TORSO = [
  [0.84, 0.168, 0.100, 0.118, -0.004], [0.95, 0.166, 0.100, 0.116, -0.002], [1.02, 0.150, 0.101, 0.098, 0.004], [1.1, 0.143, 0.103, 0.090, 0.006],
  [1.18, 0.150, 0.109, 0.098, 0], [1.27, 0.164, 0.117, 0.112, -0.008], [1.34, 0.171, 0.117, 0.117, -0.013], [1.395, 0.168, 0.104, 0.112, -0.017], [1.432, 0.140, 0.084, 0.098, -0.022],
  [1.462, 0.096, 0.066, 0.080, -0.026], [1.49, 0.063, 0.053, 0.061, -0.026], [1.53, 0.0515, 0.050, 0.054, -0.02], [1.6, 0.050, 0.053, 0.053, -0.012]];
const tt = [], superK = (x, z, a, b, n) => (Math.pow(Math.pow(Math.abs(x) / a, n) + Math.pow(Math.abs(z) / b, n), 1 / n) - 1) * Math.min(a, b);

/** Üst beden alanı. off(y) gövde bolluğu, sleeve(s) kol bolluğu (s: omuzdan bileğe metre). */
export function upperField(off = () => 0, sleeve = () => 0) {
  const biceps = S.clone().lerp(E, 0.52).add(V(0, 0, 0.012)), triceps = S.clone().lerp(E, 0.45).add(V(0, 0, -0.014)), belly = E.clone().lerp(Wr, 0.24).add(V(0.004, 0.003, 0));
  const ax = BIND.armDir, trapA = V(0.026, 1.495, -0.04), trapB = V(0.15, 1.437, -0.028);
  return (x, y, z) => {
    x = Math.abs(x); table(TORSO, y, tt); const dz = z - tt[3], o = off(y);
    let d = superK(x, dz, tt[0], dz > 0 ? tt[1] : tt[2], 2.35);
    d = smin(d, ellipsoid(x - 0.07, y - 1.312, z - 0.068, 0.078, 0.062, 0.046), 0.035); // göğüs
    d = smin(d, ellipsoid(x - 0.085, y - 1.33, z + 0.082, 0.075, 0.1, 0.045), 0.04); // kürek
    d = smin(d, capsule(x, y, z, trapA, trapB, 0.034, 0.03), 0.045);
    const s = (x - S.x) * ax.x + (y - S.y) * ax.y + (z - S.z) * ax.z;
    let a = Math.min(capsule(x, y, z, S, E, 0.053, 0.039), capsule(x, y, z, E, Wr, 0.0395, 0.0265));
    a = smin(a, ellipsoid(x - S.x - 0.006, y - S.y + 0.004, z - S.z, 0.064, 0.062, 0.062), 0.03);
    a = smin(a, ellipsoid(x - biceps.x, y - biceps.y, z - biceps.z, 0.046, 0.044, 0.037), 0.03); a = smin(a, ellipsoid(x - triceps.x, y - triceps.y, z - triceps.z, 0.052, 0.048, 0.036), 0.03);
    a = smin(a, ellipsoid(x - belly.x, y - belly.y, z - belly.z, 0.052, 0.045, 0.044), 0.03);
    return smin(d - o, a - sleeve(s), 0.05);
  };
}
/** Alt beden alanı: leğen, kalça kasları, bacaklar. leg(s): kalçadan ayak bileğine metre başına bolluk. */
export function lowerField(off = () => 0, leg = () => 0) {
  const calf = K.clone().lerp(A, 0.27).add(V(-0.002, 0, -0.024)), quad = H.clone().lerp(K, 0.42).add(V(0.006, 0, 0.022)), ham = H.clone().lerp(K, 0.45).add(V(0, 0, -0.026)), d0 = BIND.thighDir;
  return (x, y, z) => {
    x = Math.abs(x); table(TORSO, Math.max(y, 0.86), tt); const dz = z - tt[3];
    const s = (x - H.x) * d0.x + (y - H.y) * d0.y + (z - H.z) * d0.z, o = off(y);
    let d = superK(x, dz, tt[0], dz > 0 ? tt[1] : tt[2], 2.3); d = smax(d, 0.855 - y, 0.05);
    d = smin(d, ellipsoid(x - 0.075, y - 0.89, z + 0.062, 0.088, 0.098, 0.082), 0.03); d = smin(d, ellipsoid(x, y - 0.875, z + 0.06, 0.05, 0.085, 0.074), 0.035); // kalça
    let l = Math.min(capsule(x, y, z, H, K, 0.088, 0.055), capsule(x, y, z, K, A, 0.053, 0.036));
    l = smin(l, ellipsoid(x - quad.x, y - quad.y, z - quad.z, 0.066, 0.17, 0.062), 0.03); l = smin(l, ellipsoid(x - ham.x, y - ham.y, z - ham.z, 0.062, 0.16, 0.052), 0.03);
    l = smin(l, ellipsoid(x - calf.x, y - calf.y, z - calf.z, 0.049, 0.112, 0.046), 0.03);
    l = smin(l, ellipsoid(x - K.x, y - K.y + 0.004, z - K.z - 0.022, 0.043, 0.05, 0.036), 0.025); // diz kapağı
    return smin(d - o, l - leg(s), 0.045);
  };
}

const TRUNK = [[0.99, B.pelvis], [1.085, B.spine], [1.22, B.chest], [1.465, B.chest], [1.525, B.neck], [1.56, B.neck], [1.6, B.head]];
const ax0 = BIND.armDir, fx0 = BIND.foreDir, tx0 = BIND.thighDir, sx0 = BIND.shinDir;
const proj = (p, o, d) => (p.x - o.x) * d.x + (p.y - o.y) * d.y + (p.z - o.z) * d.z;
/** Kol üzerindeki parametre: omuzdan bileğe (0.. upper .. upper+fore). */
export const armS = p => { const s = proj(p, S, ax0); return s < L.upper ? s : Math.max(L.upper, L.upper + proj(p, E, fx0)); };
export const legS = p => { const s = proj(p, H, tx0); return s < L.thigh ? s : Math.max(L.thigh, L.thigh + proj(p, K, sx0)); };
export function limbArm(s) {
  const u = L.upper, f = u + L.fore;
  return chain([[-0.085, B.chest], [-0.03, B.clav], [0.03, B.shoulder], [0.1, B.arm], [u - 0.062, B.arm], [u, B.elbow], [u + 0.062, B.fore], [u + 0.1, B.fore], [u + 0.175, B.twist], [f - 0.045, B.twist], [f + 0.012, B.hand]], s);
}
export function limbLeg(s, cloth = true) {
  const u = L.thigh, f = u + L.shin;
  return chain([[-0.09, B.pelvis], [0.02, B.hip], [0.14, B.thigh], [u - 0.075, B.thigh], [u, B.knee], [u + 0.075, B.shin], ...(cloth ? [] : [[f - 0.05, B.shin], [f + 0.01, B.foot]])], s);
}
/** Üst beden köşesi için ağırlık: gövde zinciri + kola yakınlık. */
export function upperW(p) {
  const s = proj(p, S, ax0), dx = p.x - S.x - ax0.x * s, dy = p.y - S.y - ax0.y * s, dz = p.z - S.z - ax0.z * s, near = 1 - smooth(0.08, 0.135, Math.hypot(dx, dy, dz * 0.6));
  return blend(chain(TRUNK, p.y), limbArm(armS(p)), near);
}
export function lowerW(p) {
  const s = proj(p, H, tx0), k = smooth(-0.005, 0.07, p.x) * (1 - smooth(0.99, 1.05, p.y));
  return blend(chain(TRUNK, p.y), limbLeg(s < L.thigh ? s : legS(p)), s > 0.16 ? 1 : k);
}

// ---------------------------------------------------------------- kumaş ilmekleri
/** Gövde ilmeği. rows: [[y, içe çekme]]; tilt(y,φ): yaka/etek eğimi. */
function trunkLoft(M, field, rows, nu, { rect, color, weight, tilt = () => 0, disp = null, clampX = null, tint = null }) {
  const c = V(), d = V(), y0 = rows[rows.length - 1][2] ?? rows[rows.length - 1][0], yb = rows[0][2] ?? rows[0][0];
  M.grid(nu, rows.length - 1, (i, j) => {
    const f = i / nu * TAU - Math.PI / 2, [yr, dr = 0, uvY = yr] = rows[j], y = yr + tilt(yr, f), zc = table(TORSO, y, tt)[3]; c.set(0, y, zc); d.set(Math.sin(f), 0, Math.cos(f));
    let r = cast(field, c, d, 0.36); if (clampX) { const lim = clampX(y); if (Math.abs(d.x) * r > lim) r = lim / Math.abs(d.x) - 0.004; }
    if (disp) r += disp(f, y); const p = d.clone().multiplyScalar(r + dr).add(c), q = p.x < 0 ? V(-p.x, p.y, p.z) : p;
    const w = weight(q); // sağ yarı: ağırlıklar aynadan, kemik sırası sağa
    const [u, v] = rect ? uvIn(rect, i / nu, (uvY - yb) / (y0 - yb)) : WHITE;
    return { p, u, v, c: tint ? tint(j, f, y) : color(i / nu, (uvY - yb) / (y0 - yb)), w: p.x < 0 ? w.map(([b, k]) => [mirrorBone(b), k]) : w };
  }, { closed: true });
}
export const mirrorBone = b => (b >= B.clav ? b + SIDE_N : b);

/** Uzuv ilmeği: eksen noktası s'ye göre; rows: [[s, dr, taban]]. */
function limbLoft(M, field, rows, nu, { at, frame, rect, color, weight, max = 0.13, disp = null, midClamp = false, sink = null, close = false }) {
  const d = V(), g = V(), s0 = rows[0][2] ?? rows[0][0], s1 = rows[rows.length - 1][2] ?? rows[rows.length - 1][0];
  M.grid(nu, rows.length - 1, (i, j) => {
    const f = i / nu * TAU, [s, dr = 0, sv = s] = rows[j], c = at(s), [a, b] = frame(s); d.copy(a).multiplyScalar(Math.cos(f)).addScaledVector(b, Math.sin(f));
    let r = cast(field, c, d, max); if (midClamp && d.x < -1e-3 && c.x + d.x * r < 0) r = Math.min(r, -c.x / d.x);
    const p0 = d.clone().multiplyScalar(r).add(c); if (disp) r += disp(f, s, p0); if (sink) r -= sink(p0, s);
    const p = d.clone().multiplyScalar(Math.max(0, r + dr)).add(c); if (midClamp && p.x < 0) p.x = 0;
    const t = (sv - s0) / (s1 - s0), [u, v] = rect ? uvIn(rect, t, i / nu) : WHITE;
    return { p, u, v, c: color(i / nu, t), w: weight(p0, s), n: sink && sink(p0, s) > 0.0002 ? gradient(field, p0.x, p0.y, p0.z, g) : null };
  }, { flip: true, closed: true });
}
const armAt = s => (s < L.upper ? S.clone().addScaledVector(ax0, s) : E.clone().addScaledVector(fx0, s - L.upper));
const armA = V(0, 0, 1), armB = V().crossVectors(armA, ax0).normalize(); armA.crossVectors(ax0, armB).normalize();
const armFrame = () => [armA, armB];
const legAt = s => (s < L.thigh ? H.clone().addScaledVector(tx0, s) : K.clone().addScaledVector(sx0, s - L.thigh));
const legA = V(0, 0, 1), legB = V(1, 0, 0), legFrame = () => [legA, legB];

/** Kumaş kırışıkları (geometri): dirsek/diz içi, manşet yığılması ve düşük frekanslı dalga. */
const wob = (f, s, k) => noise2(Math.cos(f) * 1.6 + 7 + s * k, Math.sin(f) * 1.6 + s * k * 0.6 + 3) - 0.5;
const armFold = (f, s, amp) => amp * (0.0075 * wob(f, s, 9) + 0.0036 * gauss(s - L.upper, 0.075) * Math.sin(s * 150 + Math.cos(f) * 2.4) * (0.55 + 0.45 * Math.cos(f)) + 0.003 * gauss(s - 0.5, 0.05) * Math.sin(s * 210 + Math.sin(f) * 1.7) + 0.0025 * gauss(s - 0.08, 0.06) * Math.sin(s * 120 + f * 2));
const legFold = (f, s, amp) => amp * (0.013 * wob(f, s, 7) + 0.0045 * gauss(s - L.thigh - 0.02, 0.08) * Math.sin(s * 120 + Math.cos(f) * 2.2) * (0.5 - 0.5 * Math.cos(f)) + 0.0065 * gauss(s - 0.76, 0.075) * Math.sin(s * 128 + Math.sin(f) * 2 + 1) + 0.003 * gauss(s - 0.12, 0.08) * Math.sin(s * 90 + f * 2));

/** Forma/tişört. o: {item, vest, lod} -> üst alan döner (zırh onun üstüne oturur). */
export function buildJersey(M, item, { vest = null, lod = 0, paint }) {
  const long = item.sleeve === 'long', tee = !long, th = vest ? 0.011 : 0;
  const off = y => (tee ? 0.014 : 0.012) + 0.012 * smooth(1.2, 0.98, y) + th * smooth(1.46, 1.38, y) - 0.007 * smooth(1.44, 1.5, y);
  const cuffS = long ? L.upper + L.fore - 0.022 : 0.185;
  const sl = s => (long ? 0.013 + 0.004 * gauss(s - 0.3, 0.12) - 0.008 * smooth(0.42, 0.52, s) : 0.013 + 0.014 * smooth(0.02, 0.2, s)) * smooth(-0.1, 0.02, s) + 0.008 * smooth(-0.02, -0.1, s);
  const up = upperField(off, sl), under = lowerField(() => 0.022, () => 0.027), field = (x, y, z) => (y > 1.06 ? up(x, y, z) : smin(up(x, y, z), under(x, y, z) + 0.05 * smooth(0.98, 1.06, y), 0.02));
  const W = M.cloth, nu = lod ? 14 : 36, white = [1, 1, 1], colT = lod ? paint.torso : () => white, colS = lod ? paint.sleeve : () => white;
  const hem = 0.875, rows = [[hem + 0.03, -0.014, hem], [hem + 0.002, -0.011, hem], [hem - 0.003, -0.004, hem]];
  const ys = lod ? [hem, 1.0, 1.12, 1.24, 1.34, 1.41, 1.455] : [hem, 0.9, 0.93, 0.962, 0.99, 1.018, 1.046, 1.074, 1.102, 1.135, 1.17, 1.205, 1.24, 1.275, 1.31, 1.34, 1.366, 1.39, 1.411, 1.43, 1.448, 1.465, 1.477, 1.484];
  for (const y of ys) rows.push([y, 0]); const top = ys[ys.length - 1]; rows.push([top + 0.004, -0.003, top], [top - 0.004, -0.0085, top], [top - 0.03, -0.012, top]); if (lod) rows.splice(0, 2);
  // yaka önde alçak; etek arkada uzun
  const tilt = (y, f) => { const fr = Math.cos(f); return smooth(1.4, 1.484, y) * ((tee ? -0.036 : -0.022) * smooth(-0.1, 1, fr) + 0.026 * smooth(0.75, 0, fr)) - smooth(0.93, 0.87, y) * (0.028 * smooth(0.2, -1, fr) + 0.004 * Math.sin(f * 3)); };
  const disp = lod ? null : (f, y) => {
    const side = Math.abs(Math.sin(f)), k = smooth(1.44, 1.38, y); let r = 0.011 * (noise2(Math.sin(f) * 1.8 + 5 + y * 3, y * 11 + Math.cos(f) * 1.5) - 0.5) * k;
    r += 0.0032 * gauss(y - 1.06, 0.07) * Math.sin(y * 150 + Math.sin(f * 2) * 2.2) * (0.35 + 0.65 * side) + 0.003 * gauss(y - 0.9, 0.04) * Math.sin(f * 9 + y * 20);
    if (vest) { r += 0.004 * smooth(0.95, 0.8, side) * smooth(1.08, 1.12, y) * smooth(1.41, 1.36, y) - 0.0035 * gauss(Math.sin(f), 0.07) * smooth(1.42, 1.36, y) * smooth(1.05, 1.1, y); }
    return r;
  };
  trunkLoft(W, field, rows, nu, { rect: UV.torso, color: colT, weight: upperW, tilt, disp, clampX: y => 0.222 - 0.02 * smooth(1.36, 1.44, y) });
  if (vest && !lod) { // forma altı yelek: yakadan çıkan köpük boyunluk ve etekten sarkan kenar
    const a = rgb(vest.colors[0]), b = rgb(vest.colors[1]), band = (list, trim) => trunkLoft(W, field, list, 24, { tint: j => (j === trim ? b : a), weight: upperW, tilt });
    band([[top - 0.012, -0.006], [top + 0.01, -0.0035], [top + 0.022, -0.002], [top + 0.0245, -0.0045], [top + 0.012, -0.0105]], 2); band([[hem + 0.012, -0.017], [hem - 0.02, -0.013], [hem - 0.022, -0.0085], [hem - 0.014, -0.007], [hem + 0.012, -0.007]], 2);
  }
  // kollar: omuz ağzından içeride başlar, gövdeye gömülü kısım biraz çekilir
  const ss = lod ? [-0.05, 0, 0.07, 0.15] : [-0.055, -0.03, -0.008, 0.014, 0.036, 0.06, 0.088, 0.118, 0.15];
  if (long) ss.push(...(lod ? [0.23, 0.285, 0.34, 0.43] : [0.18, 0.208, 0.232, 0.252, 0.27, 0.288, 0.306, 0.326, 0.348, 0.374, 0.402, 0.43, 0.455, 0.476, 0.496]));
  const sr = ss.map(s => [s, 0]); sr.push([cuffS, 0], [cuffS + 0.003, -0.003, cuffS], [cuffS - 0.002, -0.008, cuffS]); if (!lod) sr.push([cuffS - 0.035, -0.011, cuffS]);
  const sink = p => 0.005 * smooth(0.012, -0.03, (p.x - 0.2) * 0.9 + (p.y - 1.4) * 0.28), fold = lod ? null : (f, s) => armFold(f, s, long ? 1 : 0.7) * smooth(-0.01, 0.05, s) * smooth(cuffS + 0.01, cuffS - 0.03, s);
  for (const side of [0, 1]) { W.side = side; limbLoft(W, field, sr, lod ? 8 : 18, { at: armAt, frame: armFrame, rect: side ? UV.sleeveR : UV.sleeveL, color: colS, weight: (p, s) => (s < 0.13 ? upperW(p) : limbArm(s)), max: 0.115, disp: fold, sink }); } W.side = 0;
  return field;
}

/** Pantolon/şort. Bacak ilmeği kalçadan başlar, leğenle aynı alanı izler. */
export function buildPants(M, item, { lod = 0, paint }) {
  const st = item.style, short = st === 'short', jean = st === 'jean', end = short ? L.thigh + 0.055 : L.thigh + L.shin - (jean ? 0.004 : 0.022);
  const off = () => 0.009, u = L.thigh, leg = s => {
    const root = 0.009 * smooth(-0.1, 0, s);
    if (short) return root + 0.004 + 0.02 * smooth(0.02, 0.42, s) + 0.012 * smooth(0.4, 0.49, s);
    if (jean) return root + 0.006 + 0.006 * smooth(0.2, 0.45, s) + 0.017 * smooth(u + 0.02, end, s);
    return root + 0.008 + 0.010 * gauss(s - u, 0.12) + 0.004 * smooth(u + 0.1, u + 0.25, s) - 0.004 * smooth(u + 0.3, end, s);
  };
  const field = lowerField(off, leg), W = M.cloth, white = [1, 1, 1], col = lod ? paint.pants : () => white, nu = lod ? 14 : 40;
  const ys = lod ? [0.83, 0.9, 1.0] : [0.835, 0.855, 0.876, 0.9, 0.93, 0.965, 1.01];
  const lf = lod ? null : (f, s) => legFold(f, s, short ? 0.8 : jean ? 1.1 : 0.85) * smooth(0, 0.08, s) * smooth(end + 0.004, end - 0.03, s);
  trunkLoft(W, field, ys.map(y => [y, 0]), nu, { rect: UV.pelvis, color: col, weight: lowerW, clampX: y => 0.2 - 0.03 * smooth(0.9, 0.83, y) });
  const ss = lod ? [-0.02, 0.06, 0.16, 0.3, 0.38, u, u + 0.05] : [-0.03, -0.005, 0.02, 0.045, 0.075, 0.11, 0.15, 0.195, 0.24, 0.285, 0.325, 0.355, 0.38, 0.402, u, u + 0.024];
  if (!short) ss.push(...(lod ? [u + 0.14, u + 0.27] : [u + 0.048, u + 0.076, u + 0.11, u + 0.15, u + 0.19, u + 0.225, u + 0.255, u + 0.28, u + 0.303, u + 0.325, u + 0.346, u + 0.366, u + 0.384].filter(s => s < end - 0.006))); else if (!lod) ss.push(u + 0.042);
  const rows = ss.map(s => [s, 0]); rows.push([end, 0], [end + 0.003, -0.003, end], [end - 0.002, -0.009, end]); if (!lod) rows.push([end - 0.04, -0.013, end]);
  const sink = p => 0.005 * smooth(0.86, 0.905, p.y + Math.abs(p.z) * 0.05 - (p.x - 0.09) * 0.25);
  for (const side of [0, 1]) { W.side = side; limbLoft(W, field, rows, lod ? 9 : 22, { at: legAt, frame: legFrame, rect: side ? UV.legR : UV.legL, color: col, weight: (p, s) => (s < 0.17 ? lowerW(p) : limbLeg(s)), max: 0.17, midClamp: true, disp: lf, sink }); } W.side = 0;
  return { field, end };
}

// ---------------------------------------------------------------- ten
export function buildSkinLimbs(M, tone, { armFrom, legFrom, lod }) {
  const W = M.skin, c = rgb(tone), up = upperField(), lo = lowerField();
  for (const side of [0, 1]) {
    W.side = side;
    if (armFrom < 0.5) { const n = lod ? 5 : Math.ceil((0.55 - armFrom) / 0.028), rows = []; for (let i = 0; i <= n; i++) rows.push([lerp(armFrom, L.upper + L.fore + 0.004, i / n), 0]); limbLoft(W, up, rows, lod ? 7 : 16, { at: armAt, frame: armFrame, color: () => c, weight: (p, s) => limbArm(s), max: 0.1 }); }
    if (legFrom < 0.8) { const n = lod ? 5 : 16, rows = []; for (let i = 0; i <= n; i++) rows.push([lerp(legFrom, L.thigh + L.shin, i / n), 0]); limbLoft(W, lo, rows, lod ? 7 : 16, { at: legAt, frame: legFrame, color: () => c, weight: (p, s) => limbLeg(s, false), max: 0.12 }); }
  }
  W.side = 0;
  // boyun
  const rows = (lod ? [1.42, 1.5, 1.6] : [1.42, 1.45, 1.475, 1.5, 1.52, 1.54, 1.56, 1.58, 1.605]).map(y => [y, -0.007 * smooth(1.515, 1.47, y)]), neck = (x, y, z) => smin(up(x, y, z), capsule(Math.abs(x), y, z, NA, NB, 0.0115, 0.0105), 0.02);
  trunkLoft(W, neck, rows, lod ? 8 : 20, { color: () => mix3(c, [c[0] * 0.8, c[1] * 0.72, c[2] * 0.68], 0.25), weight: p => chain(TRUNK, p.y), clampX: () => 0.12 });
}
const NA = V(0.016, 1.455, 0.032), NB = V(0.043, 1.585, -0.014); // boyun kası

// ---------------------------------------------------------------- el
const HQ = { x: V(), y: fx0.clone(), z: V(0.64, 0.76, 0) }; HQ.z.addScaledVector(HQ.y, -HQ.z.dot(HQ.y)).normalize(); HQ.x.crossVectors(HQ.y, HQ.z);
/** El yereli (sol) -> bağlama uzayı. */
export const handPt = (x, y, z) => Wr.clone().addScaledVector(HQ.x, x).addScaledVector(HQ.y, y).addScaledVector(HQ.z, z);
/** El ya da eldiven. fat: eldiven payı. cols {back, palm, tip}. */
export function buildHands(M, target, cols, { fat = 0, lod = 0, uv = WHITE }) {
  const W = M[target], hw = [[B.hand, 1]], td = V(...THUMB.dir).normalize();
  // avuç: el sırtı düz, başparmak yastığı dolgun
  const T1 = V(...THUMB.p).addScaledVector(td, THUMB.len[0]), T0 = V(0.012, 0.012, -0.006);
  const f = (x, y, z) => { let d = ellipsoid(x, y - 0.056, z, 0.0445, 0.062, 0.0165); d = smax(d, y - 0.103, 0.012); d = smin(d, capsule(x, y, z, T0, T1, 0.0165, 0.0125), 0.018); d = smin(d, ellipsoid(x + 0.022, y - 0.035, z + 0.007, 0.017, 0.036, 0.013), 0.012); d = smin(d, ellipsoid(x, y + 0.004, z, 0.0275, 0.034, 0.0195), 0.022); return d - fat; };
  const ys = lod ? [-0.01, 0.04, 0.08, 0.105] : [-0.012, 0.002, 0.016, 0.03, 0.044, 0.058, 0.072, 0.085, 0.096, 0.104], nu = lod ? 7 : 16, c0 = V(), d = V();
  for (const side of [0, 1]) {
    W.side = side;
    W.grid(nu, ys.length, (i, j) => {
      const y = ys[Math.min(j, ys.length - 1)], a = i / nu * TAU; c0.set(0, y, 0); d.set(Math.cos(a), 0, Math.sin(a)); const r = j === ys.length ? 0 : cast(f, c0, d, 0.09); const q = d.clone().multiplyScalar(r).add(c0);
      const k = smooth(-0.004, 0.006, q.z); return { p: handPt(q.x, q.y, q.z), u: uv[0], v: uv[1], c: mix3(cols.palm, cols.back, k), w: y < 0.004 ? [[B.hand, 0.8], [B.twist, 0.2]] : hw };
    }, { flip: true, closed: true });
    const mk = (base, dir, up, len, r, bones, tipN) => {
      const xA = V().crossVectors(dir, up).normalize(), zA = V().crossVectors(xA, dir).normalize(), tot = len[0] + len[1] + len[2], rows = [];
      const ts = lod ? [-0.01, len[0], tot] : [-0.012, 0.012, len[0] - 0.007, len[0], len[0] + 0.007, len[0] + len[1] - 0.006, len[0] + len[1], len[0] + len[1] + 0.006, tot - 0.007, tot - 0.002];
      for (const t of ts) {
        const bump = lod ? 1 : 1 + 0.05 * gauss(t - len[0], 0.006) + 0.04 * gauss(t - len[0] - len[1], 0.006), tip = t > tot - 0.004 ? 0.62 : t > tot - 0.01 ? 0.92 : 1, rr = (r + fat) * lerp(1.06, 0.86, t / tot) * bump * tip;
        rows.push({ p: base.clone().addScaledVector(dir, t), a: xA, b: zA, ra: rr, rb: rr * 0.96, c: t > tipN ? cols.tip : cols.back, w: lod ? hw : t < 0 ? [[B.hand, 0.6], [bones[0], 0.4]] : chain([[len[0] - 0.008, bones[0]], [len[0] + 0.006, bones[1]], [len[0] + len[1] - 0.007, bones[1]], [len[0] + len[1] + 0.006, bones[2]]], t) });
      }
      W.tube(rows.map(q => ({ ...q, p: handPt(q.p.x, q.p.y, q.p.z), a: handPt(q.a.x, q.a.y, q.a.z).sub(Wr), b: handPt(q.b.x, q.b.y, q.b.z).sub(Wr) })), lod ? 4 : fat ? 6 : 7, { caps: [0, 1], u: uv[0], v: uv[1], flip: true });
    };
    if (lod) { mk(V(0, 0.09, 0), V(0, 1, 0), V(0, 0, 1), [0.04, 0.03, 0.015], 0.026, [B.hand, B.hand, B.hand], 9); }
    else FINGER.forEach((q, k) => mk(V(...q.p), V(-Math.sin(q.yaw), Math.cos(q.yaw), 0), V(0, 0, 1), q.len, q.r, [B.f0a + k * 3, B.f0b + k * 3, B.f0c + k * 3], cols.cut ? 0.05 : 9));
    mk(V(...THUMB.p), td, V(0.75, -0.45, 0.35), THUMB.len, THUMB.r, [B.ta, B.tb, B.tc], 9);
  }
  W.side = 0;
}
export { armAt, legAt, trunkLoft, limbLoft, armFrame, legFrame, TRUNK, gauss };
