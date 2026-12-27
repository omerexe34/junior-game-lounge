/**
 * Esneyen parçalar: zincir ve kablolar. Hareketleri köşe gölgelendiricisinde hesaplanır (model-material.js), burada yalnız durağan ağ ve
 * zincir yolunun uniformları üretilir. Böylece bütün bisiklet tek çizim çağrısıdır ve her karede tampon yüklenmez.
 */
import { CatmullRomCurve3, Vector3 } from 'three';
import { PITCH, makeLinkState, solveLink } from './bike-spec.js';
import { Soup } from './builder.js';
import { tube } from './tubes.js';
const TAU = Math.PI * 2;
export const CHAIN = 40; // zincir yolu uniformunun boyu: en çok beş çember, her biri iki vec4

/** Zincir yolu: yönlü çemberlerin (aynadişli, makaralar, ruble dişlisi, varsa ana mildeki avara dişli) ortak teğetleri. chain: vec4[10] = her çember için [y, z, r, yön], [giriş açısı, çıkış açısı, yay boyu, doğru boyu]. */
export class ChainPath {
  constructor(o) {
    this.o = o; this.c = [...(o.single ? (o.tense ? [1, -1, 1] : [1, 1]) : [1, 1, -1, 1]), ...(o.idler ? [1] : [])].map(s => ({ s, y: 0, z: 0, r: 0, din: 0, dout: 0, line: 0, arc: 0 })); this.data = new Float32Array(CHAIN); this.info = new Float32Array(4); this.off = 0; this.sag = 0; // boy, adım, kayma, -; off: 1 aynakoldan atmış, 2 arka tekeri gitmiş (fall)
    this.solve(o.axleR, o.jock0, o.jock1); this.N = Math.round(this.L / PITCH / 2) * 2; this.update(0, o.axleR, o.jock0, o.jock1);
  }
  solve(axle, J, K) {
    const { o, c } = this, n = c.length, set = (k, p, r) => { c[k].y = p[0]; c[k].z = p[1]; c[k].r = r; }; set(0, o.bb, o.ringR); if (o.single) { if (o.tense) set(1, o.tense.p, o.tense.r); set(o.tense ? 2 : 1, axle, o.cogR); } else { set(1, K, o.jockR1); set(2, J, o.jockR); set(3, axle, o.cogR); } if (o.idler) set(n - 1, o.idler.p, o.idler.r);
    if (this.off) { const A = this.off === 1 ? c[0] : c[o.single ? (o.tense ? 2 : 1) : 3]; A.y -= this.sag; if (this.off === 1) A.z -= 0.02; else A.z += 0.03; A.r = 0.014; } let L = 0;
    for (let k = 0; k < n; k++) { const A = c[k], B = c[(k + 1) % n], dz = B.z - A.z, dy = B.y - A.y, D = Math.hypot(dz, dy), q = A.s * A.r - B.s * B.r; A.dout = B.din = Math.atan2(dy, dz) - Math.asin(Math.max(-1, Math.min(1, q / D))); A.line = Math.sqrt(Math.max(0, D * D - q * q)); L += A.line; }
    for (const A of c) { const t = ((A.din - A.dout) * A.s % TAU + TAU) % TAU; A.arc = (t > TAU - 1e-3 ? 0 : t) * A.r; L += A.arc; } this.L = L;
  }
  /** Zincir atar: dişlisinden çıkan uç, boyu değişmeden aşağı sarkar. kind 0: yerine takılır. */
  fall(kind, axle, J, K) { const want = this.N * PITCH; this.off = kind; this.sag = 0; if (!kind) return; let a = 0, b = 0.45; for (let i = 0; i < 12; i++) { this.sag = (a + b) / 2; this.solve(axle, J, K); if (this.L < want) a = this.sag; else b = this.sag; } }
  update(crank, axle, J, K) {
    this.solve(axle, J, K); const { data: d, c, info } = this, step = this.L / this.N; info[0] = this.L; info[1] = step; info[2] = ((crank * this.o.ringR) % (step * 2) + step * 2) % (step * 2);
    for (let k = 0; k < CHAIN / 8; k++) { const A = c[Math.min(k, c.length - 1)], i = k * 8, on = k < c.length; d[i] = A.y; d[i + 1] = A.z; d[i + 2] = A.r; d[i + 3] = A.s; d[i + 4] = A.din; d[i + 5] = A.dout; d[i + 6] = on ? A.arc : 0; d[i + 7] = on ? A.line : 0; }
  }
}

/** Makaraların merkezleri: kafes a kadar döner (+: alt makara arkaya), sonra dingili taşıyan kemikle (kol ya da üst destek) gider. piv: kafesin mili; markasına göre üst makaradan ayrı durur. */
export function jockeys(o, link, a, A, B) {
  const p = o.pivot || o.jock0, c = Math.cos(a), n = Math.sin(a), arm = o.axleOn === 'arm', piv = arm ? o.P1 : o.P2, to = arm ? o.P1 : link?.P2, w = o.fs ? arm ? link.arm : link.stay : 0, C = Math.cos(w), N = Math.sin(w);
  for (const [q, out] of [[o.jock0, A], [o.jock1, B]]) { const y = q[0] - p[0], z = q[1] - p[1]; let Y = p[0] + c * y - n * z, Z = p[1] + n * y + c * z; if (o.fs) { const u = Y - piv[0], v = Z - piv[1]; Y = to[0] + C * u - N * v; Z = to[1] + N * u + C * v; } out[0] = Y; out[1] = Z; }
}
const REST = 8, swings = new WeakMap();
/** Kafesin salınımı: zincirin boyu değişmez, teker yukarı çıkarken uzayan yolu kafes öne dönerek verir. -> cR 0..1 için REST + 1 açı. Ölçü seti başına bir kez hesaplanır. */
export function swingOf(o) {
  let S = swings.get(o); if (S) return S; S = new Float64Array(REST + 1); swings.set(o, S); if (!o.fs || !o.jock0) return S; const C = new ChainPath(o), L0 = C.L, link = makeLinkState(), A = [0, 0], B = [0, 0];
  for (let i = 1; i <= REST; i++) { solveLink(o, i / REST, link); let lo = -0.9, hi = 0.6; for (let k = 0; k < 16; k++) { const a = (lo + hi) / 2; jockeys(o, link, a, A, B); C.solve(link.axle, A, B); if (C.L > L0) hi = a; else lo = a; } S[i] = (lo + hi) / 2; }
  return S;
}
export const swingAt = (S, c) => { const x = Math.max(0, Math.min(1, c)) * REST, i = Math.min(REST - 1, Math.floor(x)); return S[i] + (S[i + 1] - S[i]) * (x - i); };

/** Baklalar: konum bakla yerelinde (z boyuna, −/+ yarım adım), bakla sırası uv.x'te. level: 0-1 ayrı levhalar, 2 sade kutu, 3 iki baklaya bir kutu (uzaktan boğumlar seçilmez, zincirin köşesi ise en pahalısıdır). */
export function chainSoup(N, level, ids) {
  const s = new Soup(), h = PITCH / 2, plate = (x0, x1, r, waist, i) => { // iki uçta yuvarlak, belden ince levha
    const n = level === 0 ? 6 : 3, P = []; for (const e of [1, -1]) for (let k = 0; k <= n; k++) { const a = (k / n - 0.5) * Math.PI; P.push([Math.sin(a) * r * e, e * (h + Math.cos(a) * r)]); } if (waist) { P.splice(n + 1, 0, [r * waist, 0]); P.push([-r * waist, 0]); } // P: [y, z]
    for (const [x, d] of [[x1, 1], [x0, -1]]) { const c = s.v(x, 0, 0, d, 0, 0, 1, i), k = P.map(p => s.v(x, p[0], p[1], d, 0, 0, 1, i)); for (let j = 0; j < k.length; j++) { const g = (j + 1) % k.length; if (d > 0) s.tri(c, k[g], k[j]); else s.tri(c, k[j], k[g]); } }
    if (level < 2) for (let j = 0; j < P.length; j++) { const a = P[j], b = P[(j + 1) % P.length], ny = b[1] - a[1], nz = a[0] - b[0], l = Math.hypot(ny, nz) || 1, sgn = (a[0] + b[0]) * ny + (a[1] + b[1]) * nz >= 0 ? 1 : -1, n1 = [0, sgn * ny / l, sgn * nz / l]; s.face(s.v(x0, a[0], a[1], ...n1, 0.8, i), s.v(x0, b[0], b[1], ...n1, 0.8, i), s.v(x1, b[0], b[1], ...n1, 0.8, i), s.v(x1, a[0], a[1], ...n1, 0.8, i)); }
  };
  const hop = level > 2 ? 2 : 1, H = h * hop;
  for (let i = 0; i < N; i += hop) {
    const u = (i + 0.5) / 65535 * 256, out = i % 2 === 0, x = out ? 0.0032 : 0.0021; s.mat = out ? ids.chain : ids.chainI ?? ids.chain; s.ao = hop > 1 ? 0.8 : level === 2 ? (out ? 0.95 : 0.78) : out ? 1 : 0.62;
    if (level < 2) for (const e of [1, -1]) plate(e > 0 ? x - 0.0010 : -x, e > 0 ? x : -x + 0.0010, 0.0041, 0.62, u);
    else { const r = 0.0040, q = [[r * 0.75, -H - r * 0.6], [r * 0.75, H + r * 0.6], [-r * 0.75, H + r * 0.6], [-r * 0.75, -H - r * 0.6]]; for (const e of [1, -1]) { const k = q.map(p => s.v(e * x, p[0], p[1], e, 0, 0, hop < 2 && p[1] < 0 ? 0.42 : 1, u)); /* baklanın bir ucu koyu: boğum seçilir ama zincir uzaktan kopuk çizgiye dönmez */ if (e > 0) s.quad(k[0], k[1], k[2], k[3]); else s.quad(k[3], k[2], k[1], k[0]); } for (const e of [1, -1]) s.face(s.v(-x, e * r * 0.75, -H, 0, e, 0, 0.7, u), s.v(-x, e * r * 0.75, H, 0, e, 0, 0.7, u), s.v(x, e * r * 0.75, H, 0, e, 0, 0.7, u), s.v(x, e * r * 0.75, -H, 0, e, 0, 0.7, u)); }
    if (level < 2) { s.mat = ids.chainI ?? ids.steel; s.ao = 0.75; const n = level === 0 ? 8 : 5; for (let j = 0; j < n; j++) { const a = j / n * TAU, b = (j + 1) / n * TAU, P = (w, q) => s.v(w, Math.sin(q) * 0.0038, -h + Math.cos(q) * 0.0038, 0, Math.sin(q), Math.cos(q), 1, u); s.face(P(-0.0022, a), P(-0.0022, b), P(0.0022, b), P(0.0022, a)); }
      if (level === 0) for (const e of [1, -1]) { const c = s.v(e * 0.0037, 0, -h, e, 0, 0, 1, u), k = Array.from({ length: 6 }, (_, j) => s.v(e * 0.0036, Math.sin(j / 6 * TAU) * 0.0017, -h + Math.cos(j / 6 * TAU) * 0.0017, e, 0, 0, 1, u)); for (let j = 0; j < 6; j++) e > 0 ? s.tri(c, k[(j + 1) % 6], k[j]) : s.tri(c, k[j], k[(j + 1) % 6]); } }
  }
  return s;
}

/** Güzergâhı esnek çubuk gibi yumuşatır: iki uçta noktayı ve yönü tutar, arada bend boyundan (m) kısa kıvrımları açar. -> eşit aralıklı noktalar */
function springy(points, bend, N = 72) {
  const c = new CatmullRomCurve3(points, false, 'centripetal'), P = c.getSpacedPoints(N), h = c.getLength() / N, k = (bend / h) ** 4, n = N - 3, D = [], A = [], B = [], end = points.length - 1;
  P[1].subVectors(points[1], points[0]).setLength(h).add(P[0]); P[N - 1].subVectors(points[end - 1], points[end]).setLength(h).add(P[N]);
  for (let i = 0; i < n; i++) { B[i] = i > 1 ? k / D[i - 2] : 0; A[i] = i ? (-4 * k - (i > 1 ? k * A[i - 1] : 0)) / D[i - 1] : 0; D[i] = 1 + 6 * k - (i ? A[i] * A[i] * D[i - 1] : 0) - (i > 1 ? B[i] * B[i] * D[i - 2] : 0); }
  for (const x of ['x', 'y', 'z']) {
    const q = i => P[i][x], r = Array.from({ length: n }, (_, i) => q(i + 2)); r[0] += k * (4 * q(1) - q(0)); r[1] -= k * q(1); r[n - 1] += k * (4 * q(N - 1) - q(N)); r[n - 2] -= k * q(N - 1);
    for (let i = 1; i < n; i++) r[i] -= A[i] * r[i - 1] + (i > 1 ? B[i] * r[i - 2] : 0); for (let i = n - 1; i >= 0; i--) r[i] = r[i] / D[i] - (i + 1 < n ? A[i + 1] * r[i + 1] : 0) - (i + 2 < n ? B[i + 2] * r[i + 2] : 0); for (let i = 0; i < n; i++) P[i + 2][x] = r[i];
  }
  return P;
}
/**
 * Kablo: araç çerçevesinde noktalar. weight(t) 0..255 ağırlığı aMix.w'ye yazılır: 'sar' kemiğinde gidonla dönme payı, 'kay' kemiğinde alt bacakla inme payı.
 * Gidona bağlı uç 1, kadroya giren uç 0. bend: hortumun kendiliğinden büküldüğü en kısa boy (m). Halkalar kıvrımda sık, düzde seyrektir.
 */
export function cableSoup(s, points, r, weight, { rings = 22, sides = 6, bend = 0.05 } = {}) {
  const P = springy(points, bend), N = P.length - 1, G = P.map((_, i) => new Vector3().subVectors(P[Math.min(N, i + 1)], P[Math.max(0, i - 1)]).normalize()), way = [0], len = [0], F = [], T = []; let u = Math.abs(G[0].x) < 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
  for (let i = 1; i <= N; i++) { const d = P[i].distanceTo(P[i - 1]); len[i] = len[i - 1] + d; way[i] = way[i - 1] + d + G[i].angleTo(G[i - 1]) * 0.09; }
  for (let j = 0, i = 0; j <= rings; j++) {
    const w = way[N] * j / rings; while (i < N - 1 && way[i + 1] < w) i++; const f = Math.min(1, (w - way[i]) / (way[i + 1] - way[i])), t = G[i].clone().lerp(G[i + 1], f).normalize();
    u = u.clone().addScaledVector(t, -u.dot(t)).normalize(); F.push({ p: P[i].clone().lerp(P[i + 1], f), t, u, v: new Vector3().crossVectors(t, u) }); T.push((len[i] + f * (len[i + 1] - len[i])) / len[N]);
  }
  const from = s.nv; tube(s, null, r, { F, sides, caps: false }); s.w = s.w || []; const n = s.nv - from, per = n / (rings + 1); for (let i = 0; i < n; i++) s.w[from + i] = Math.round(255 * Math.max(0, Math.min(1, weight(T[Math.floor(i / per)])))); return F;
}
