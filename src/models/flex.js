/**
 * Esneyen parçalar: zincir ve kablolar. Hareketleri köşe gölgelendiricisinde hesaplanır (model-material.js), burada yalnız durağan ağ ve
 * zincir yolunun uniformları üretilir. Böylece bütün bisiklet tek çizim çağrısıdır ve her karede tampon yüklenmez.
 */
import { Vector3 } from 'three';
import { PITCH } from './bike-spec.js';
import { Soup } from './builder.js';
import { frames, tube } from './tubes.js';
const TAU = Math.PI * 2;
export const CHAIN = 40; // zincir yolu uniformunun boyu: en çok beş çember, her biri iki vec4

/** Zincir yolu: yönlü çemberlerin (aynadişli, makaralar, ruble dişlisi, varsa ana mildeki avara dişli) ortak teğetleri. chain: vec4[10] = her çember için [y, z, r, yön], [giriş açısı, çıkış açısı, yay boyu, doğru boyu]. */
export class ChainPath {
  constructor(o) {
    this.o = o; this.c = [...(o.single ? [1, 1] : [1, 1, -1, 1]), ...(o.idler ? [1] : [])].map(s => ({ s, y: 0, z: 0, r: 0, din: 0, dout: 0, line: 0, arc: 0 })); this.data = new Float32Array(CHAIN); this.info = new Float32Array(4); // boy, adım, kayma, -
    this.solve(o.axleR, o.jock0, o.jock1); this.N = Math.round(this.L / PITCH / 2) * 2; this.update(0, o.axleR, o.jock0, o.jock1);
  }
  solve(axle, J, K) {
    const { o, c } = this, n = c.length, set = (k, p, r) => { c[k].y = p[0]; c[k].z = p[1]; c[k].r = r; }; set(0, o.bb, o.ringR); if (o.single) set(1, axle, o.cogR); else { set(1, K, o.jockR); set(2, J, o.jockR); set(3, axle, o.cogR); } if (o.idler) set(n - 1, o.idler.p, o.idler.r);
    let L = 0;
    for (let k = 0; k < n; k++) { const A = c[k], B = c[(k + 1) % n], dz = B.z - A.z, dy = B.y - A.y, D = Math.hypot(dz, dy), q = A.s * A.r - B.s * B.r; A.dout = B.din = Math.atan2(dy, dz) - Math.asin(Math.max(-1, Math.min(1, q / D))); A.line = Math.sqrt(Math.max(0, D * D - q * q)); L += A.line; }
    for (const A of c) { const t = ((A.din - A.dout) * A.s % TAU + TAU) % TAU; A.arc = (t > TAU - 1e-3 ? 0 : t) * A.r; L += A.arc; } this.L = L;
  }
  update(crank, axle, J, K) {
    this.solve(axle, J, K); const { data: d, c, info } = this, step = this.L / this.N; info[0] = this.L; info[1] = step; info[2] = ((crank * this.o.ringR) % (step * 2) + step * 2) % (step * 2);
    for (let k = 0; k < CHAIN / 8; k++) { const A = c[Math.min(k, c.length - 1)], i = k * 8, on = k < c.length; d[i] = A.y; d[i + 1] = A.z; d[i + 2] = A.r; d[i + 3] = A.s; d[i + 4] = A.din; d[i + 5] = A.dout; d[i + 6] = on ? A.arc : 0; d[i + 7] = on ? A.line : 0; }
  }
}

/** Baklalar: konum bakla yerelinde (z boyuna, −/+ yarım adım), bakla sırası uv.x'te. level: 0-1 ayrı levhalar, 2 sade kutu, 3 iki baklaya bir kutu (uzaktan boğumlar seçilmez, zincirin köşesi ise en pahalısıdır). */
export function chainSoup(N, level, ids) {
  const s = new Soup(), h = PITCH / 2, plate = (x0, x1, r, waist, i) => { // iki uçta yuvarlak, belden ince levha
    const n = level === 0 ? 6 : 3, P = []; for (const e of [1, -1]) for (let k = 0; k <= n; k++) { const a = (k / n - 0.5) * Math.PI; P.push([Math.sin(a) * r * e, e * (h + Math.cos(a) * r)]); } if (waist) { P.splice(n + 1, 0, [r * waist, 0]); P.push([-r * waist, 0]); } // P: [y, z]
    for (const [x, d] of [[x1, 1], [x0, -1]]) { const c = s.v(x, 0, 0, d, 0, 0, 1, i), k = P.map(p => s.v(x, p[0], p[1], d, 0, 0, 1, i)); for (let j = 0; j < k.length; j++) { const g = (j + 1) % k.length; if (d > 0) s.tri(c, k[g], k[j]); else s.tri(c, k[j], k[g]); } }
    if (level < 2) for (let j = 0; j < P.length; j++) { const a = P[j], b = P[(j + 1) % P.length], ny = b[1] - a[1], nz = a[0] - b[0], l = Math.hypot(ny, nz) || 1, sgn = (a[0] + b[0]) * ny + (a[1] + b[1]) * nz >= 0 ? 1 : -1, n1 = [0, sgn * ny / l, sgn * nz / l]; s.face(s.v(x0, a[0], a[1], ...n1, 0.8, i), s.v(x0, b[0], b[1], ...n1, 0.8, i), s.v(x1, b[0], b[1], ...n1, 0.8, i), s.v(x1, a[0], a[1], ...n1, 0.8, i)); }
  };
  const hop = level > 2 ? 2 : 1, H = h * hop;
  for (let i = 0; i < N; i += hop) {
    const u = (i + 0.5) / 65535 * 256, out = i % 2 === 0, x = out ? 0.0032 : 0.0021; s.mat = ids.chain; s.ao = hop > 1 ? 0.8 : out ? 1 : 0.62;
    if (level < 2) for (const e of [1, -1]) plate(e > 0 ? x - 0.0010 : -x, e > 0 ? x : -x + 0.0010, 0.0041, 0.62, u);
    else { const r = 0.0040, q = [[r * 0.75, -H - r * 0.6], [r * 0.75, H + r * 0.6], [-r * 0.75, H + r * 0.6], [-r * 0.75, -H - r * 0.6]]; for (const e of [1, -1]) { const k = q.map(p => s.v(e * x, p[0], p[1], e, 0, 0, 1, u)); if (e > 0) s.quad(k[0], k[1], k[2], k[3]); else s.quad(k[3], k[2], k[1], k[0]); } for (const e of [1, -1]) s.face(s.v(-x, e * r * 0.75, -H, 0, e, 0, 0.7, u), s.v(-x, e * r * 0.75, H, 0, e, 0, 0.7, u), s.v(x, e * r * 0.75, H, 0, e, 0, 0.7, u), s.v(x, e * r * 0.75, -H, 0, e, 0, 0.7, u)); }
    if (level < 2) { s.mat = ids.steel; s.ao = 0.75; const n = level === 0 ? 8 : 5; for (let j = 0; j < n; j++) { const a = j / n * TAU, b = (j + 1) / n * TAU, P = (w, q) => s.v(w, Math.sin(q) * 0.0038, -h + Math.cos(q) * 0.0038, 0, Math.sin(q), Math.cos(q), 1, u); s.face(P(-0.0022, a), P(-0.0022, b), P(0.0022, b), P(0.0022, a)); }
      if (level === 0) for (const e of [1, -1]) { const c = s.v(e * 0.0037, 0, -h, e, 0, 0, 1, u), k = Array.from({ length: 6 }, (_, j) => s.v(e * 0.0036, Math.sin(j / 6 * TAU) * 0.0017, -h + Math.cos(j / 6 * TAU) * 0.0017, e, 0, 0, 1, u)); for (let j = 0; j < 6; j++) e > 0 ? s.tri(c, k[(j + 1) % 6], k[j]) : s.tri(c, k[j], k[(j + 1) % 6]); } }
  }
  return s;
}

/**
 * Kablo: araç çerçevesinde noktalar. weight(t) 0..255 ağırlığı aMix.w'ye yazılır: 'sar' kemiğinde gidonla dönme payı, 'kay' kemiğinde alt bacakla inme payı.
 * Gidona bağlı uç 1, kadroya giren uç 0. relax: eğriyi yumuşatma turu.
 */
export function cableSoup(s, points, r, weight, { rings = 22, sides = 6, relax = 10 } = {}) {
  const F = frames(points, rings), P = F.map(f => f.p); for (let k = 0; k < relax; k++) for (let i = 2; i < P.length - 2; i++) P[i].lerp(new Vector3().addVectors(P[i - 1], P[i + 1]).multiplyScalar(0.5), 0.5);
  const from = s.nv; tube(s, P, r, { seg: rings, sides, caps: false }); s.w = s.w || []; const n = s.nv - from, per = n / (rings + 1); for (let i = 0; i < n; i++) s.w[from + i] = Math.round(255 * Math.max(0, Math.min(1, weight(Math.floor(i / per) / rings)))); return P;
}
