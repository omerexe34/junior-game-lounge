import { lev } from './kit-sculpt.js';
/**
 * Parktakilerin elindekiler: kitap, trompet, saksofon, gitar, çocuk arabası, bir de yerdeki açık çalgı kutusu. Kişi dururken yontulmuş eşya, yanında ayrı bir parçadır: donmuş kişi yerini canlısına bıraksa da eşya yerinde kalır.
 * Ölçü crowd-pose.js'in el ölçüsüdür: sıfır noktası iki omzun ortası, +x kişinin solu, +z önü (yerini crowd-looks.js held verir). Çalgı kutusunun tabanı y=0'dır.
 */
const PIRINC = '#e0a83a', KOYU = '#22262a';
/** Giderek genişleyen boru: noktalar arasında kalınlık r0'dan r1'e. */
function boru(S, pts, r0, r1, seg) { for (let i = 0; i + 1 < pts.length; i++) S.tube([pts[i], pts[i + 1]], r0 + (r1 - r0) * (i + 0.5) / (pts.length - 1), seg, false); }
/** a noktasından b'ye bakan huni. prof: [yarıçap, uzunluk]. */
function huni(S, a, b, prof, seg) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), w = d.map(v => v / l), u0 = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], c = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], x = c(u0, w), k = Math.hypot(...x), X = x.map(v => v / k), Y = c(w, X);
  const P = (i, [r, t]) => { const g = i / seg * Math.PI * 2, e = Math.cos(g) * r, f = Math.sin(g) * r; return a.map((v, n) => v + w[n] * t * l + X[n] * e + Y[n] * f); }; for (let j = 0; j + 1 < prof.length; j++) for (let i = 0; i < seg; i++) lev(S, P(i, prof[j]), P(i + 1, prof[j]), P(i + 1, prof[j + 1]), P(i, prof[j + 1]));
}

function kitap(S, far) {
  const P = (u, v, h) => [u, -0.300 + v * 0.42 + h * 0.90, 0.335 + v * 0.90 - h * 0.42], U = far ? [0, 0.13] : [0, 0.03, 0.08, 0.13], H = far ? [0, 0.012] : [0.002, 0.018, 0.017, 0.010]; S.at();
  for (const s of [1, -1]) for (let i = 0; i + 1 < U.length; i++) { const q = (a, b, k) => (s > 0 ? S.quad(P(a[0], -0.095, a[1]), P(b[0], -0.095, b[1]), P(b[0], 0.095, b[1]), P(a[0], 0.095, a[1]), null, k) : S.quad(P(-b[0], -0.095, b[1]), P(-a[0], -0.095, a[1]), P(-a[0], 0.095, a[1]), P(-b[0], 0.095, b[1]), null, k)); S.brush('#f4eddd', { gloss: 0.1 }); q([U[i], H[i]], [U[i + 1], H[i + 1]], i ? 1 : 0.82); }
  S.brush('#a8332b', { gloss: 0.25 }); for (const s of [1, -1]) { const a = P(0, -0.102, -0.006), b = P(0.137 * s, -0.102, 0.002), c = P(0.137 * s, 0.102, 0.002), d = P(0, 0.102, -0.006); lev(S, a, b, c, d); if (!far) lev(S, P(0.137 * s, -0.102, 0.002), P(0.137 * s, 0.102, 0.002), P(0.130 * s, 0.095, 0.010), P(0.130 * s, -0.095, 0.010)); }
  if (far) return; S.brush('#6d675c'); for (const s of [1, -1]) for (let k = 0; k < 6; k++) { const v = 0.066 - k * 0.025, a = s > 0 ? 0.034 : -0.116, l = k === 5 ? 0.045 : 0.082; S.quad(P(a, v - 0.004, 0.0195), P(a + l, v - 0.004, 0.0195), P(a + l, v + 0.004, 0.0195), P(a, v + 0.004, 0.0195)); }
}
function trompet(S, far) {
  const n = far ? 5 : 9, y = 0.150, k = 0.012; S.at().brush(PIRINC, { gloss: 0.95 }); boru(S, [[0, y + k, 0.165], [0, y, 0.52]], 0.0065, 0.008, far ? 3 : 6); huni(S, [0, y - 0.002, 0.50], [0, y - 0.010, 0.70], [[0.008, 0], [0.013, 0.45], [0.026, 0.78], [0.060, 1]], n); if (far) return;
  huni(S, [0, y + k, 0.150], [0, y + k, 0.185], [[0.012, 0], [0.005, 1]], 6); S.tube([[0, y, 0.24], [0, y - 0.075, 0.25], [0, y - 0.082, 0.42], [0, y - 0.075, 0.52], [0, y - 0.01, 0.53]], 0.0062, 5);
  for (let i = 0; i < 3; i++) { const z = 0.335 + i * 0.034; S.brush(PIRINC, { gloss: 0.95 }).at(0, 0, z).cyl(0.0125, 0.0125, y - 0.10, y + 0.030, 7, { cap0: true }); S.brush('#f4efe2', { gloss: 0.8 }).cyl(0.0085, 0.0085, y + 0.030, y + 0.052, 6); } S.at();
}
function saksofon(S, far) {
  const n = far ? 5 : 8; S.at().brush(PIRINC, { gloss: 0.95 }); huni(S, [0, 0.140, 0.264], [-0.045, -0.435, 0.300], [[0.012, 0], [0.020, 0.4], [0.030, 1]], n); S.tube([[-0.045, -0.43, 0.300], [-0.050, -0.485, 0.325], [-0.056, -0.480, 0.370], [-0.060, -0.42, 0.392]], 0.033, n, false); huni(S, [-0.060, -0.43, 0.390], [-0.075, -0.16, 0.425], [[0.033, 0], [0.043, 0.55], [0.058, 0.85], [0.080, 1]], n + 1); boru(S, [[0, 0.140, 0.264], [0, 0.178, 0.245], [0, 0.178, 0.190]], 0.012, 0.009, far ? 3 : 6); S.brush(KOYU, { gloss: 0.6 }).tube([[0, 0.179, 0.200], [0, 0.166, 0.130]], 0.011, far ? 3 : 6); if (far) return;
  for (let i = 0; i < 6; i++) { const t = 0.12 + i * 0.13, x = -0.045 * t, y = 0.165 - 0.6 * t, z = 0.265 + 0.035 * t; huni(S, [x, y, z + 0.018 + t * 0.008], [x, y, z + 0.030 + t * 0.008], [[0.012 + t * 0.006, 0], [0.012 + t * 0.006, 0.7], [0, 1]], 6); } S.brush('#b98222', { gloss: 0.9 }); for (const s of [1, -1]) S.tube([[0.022 * s, 0.09, 0.275], [-0.040 + 0.028 * s, -0.40, 0.305]], 0.0035, 4, false);
  S.brush(KOYU, { gloss: 0.2 }).tube([[0.070, 0.125, 0.0], [0.074, 0.085, 0.092], [0.050, -0.010, 0.165], [0, -0.06, 0.262], [-0.050, -0.010, 0.165], [-0.074, 0.085, 0.092], [-0.070, 0.125, 0.0]], 0.006, 4, false); // boyun askısı
}
function gitar(S, far) {
  const c = Math.cos(0.29), s = Math.sin(0.29), P = (u, v, z) => [-0.07 + u * c - v * s, -0.30 + u * s + v * c, z], n = far ? 8 : 18, R = i => { const a = i / n * Math.PI * 2, x = Math.cos(a), w = x > 0 ? 0.135 - 0.02 * Math.cos(a * 2) : 0.180; return [x * (x > 0 ? 0.20 : 0.21) + 0.01, Math.sin(a) * w * (1 - 0.30 * Math.exp(-(((x - 0.25) / 0.22) ** 2)))]; }, z0 = 0.150, z1 = 0.245;
  S.at(); for (let i = 0; i < n; i++) { const a = R(i), b = R(i + 1); S.brush('#7c3f1d', { gloss: 0.55 }).quad(P(...b, z1), P(...b, z0), P(...a, z0), P(...a, z1), null, 0.9); S.brush('#dfa35a', { gloss: 0.6 }).tri3(P(0, 0, z1), P(...a, z1), P(...b, z1), null, 1); S.brush('#7c3f1d').tri3(P(0, 0, z0), P(...b, z0), P(...a, z0), null, 0.7); }
  const kutu = (u0, u1, v, a, b, k) => { const Q = (u, w, z) => P(u, w, z); S.quad(Q(u0, -v, b), Q(u1, -v * k, b), Q(u1, v * k, b), Q(u0, v, b)).quad(Q(u0, v, b), Q(u1, v * k, b), Q(u1, v * k, a), Q(u0, v, a)).quad(Q(u0, -v, a), Q(u1, -v * k, a), Q(u1, -v * k, b), Q(u0, -v, b)).quad(Q(u0, v, a), Q(u1, v * k, a), Q(u1, -v * k, a), Q(u0, -v, a)).quad(Q(u1, -v * k, a), Q(u1, v * k, a), Q(u1, v * k, b), Q(u1, -v * k, b)); };
  S.brush('#3a2417', { gloss: 0.4 }); kutu(0.10, 0.60, 0.028, 0.225, 0.252, 0.85); S.brush('#5a2e17', { gloss: 0.5 }); kutu(0.60, 0.76, 0.036, 0.215, 0.240, 1); if (far) return;
  S.brush('#2a1a12'); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832, b = (i + 1) / 10 * 6.2832; S.tri3(P(0.075, 0, z1 + 0.001), P(0.075 + Math.cos(a) * 0.048, Math.sin(a) * 0.048, z1 + 0.001), P(0.075 + Math.cos(b) * 0.048, Math.sin(b) * 0.048, z1 + 0.001)); } S.brush('#3a2417'); kutu(-0.105, -0.080, 0.055, z1, z1 + 0.010, 1);
  S.brush('#f1ead8', { gloss: 0.6 }); for (let k = 0; k < 6; k++) { const v = (k - 2.5) * 0.008; S.quad(P(-0.09, v - 0.0009, 0.2560), P(0.60, v - 0.0009, 0.2560), P(0.60, v + 0.0009, 0.2560), P(-0.09, v + 0.0009, 0.2560)); } for (let k = 0; k < 6; k++) { const u = 0.63 + (k % 3) * 0.045, v = k < 3 ? 0.046 : -0.046; S.tube([P(u, v * 0.7, 0.228), P(u, v * 1.25, 0.228)], 0.006, 4); }
}
/** Çocuk arabası: kollar kişinin elinde, sepet ve körük önünde; teker yere değer (omuz yerden 1,43 el ölçüsü yukarıda). */
function puset(S, far) {
  const Y = -1.425, r = 0.125, n = far ? 6 : 12; S.at();
  for (const s of [1, -1]) for (const z of [0.62, 1.20]) { S.at(s * 0.25, Y + r, z, 0, 0, Math.PI / 2).brush('#1c1e20', { gloss: 0.2 }).cyl(r, r, -0.022, 0.022, n, { cap0: true }); if (!far) S.brush('#c9ced0', { gloss: 0.8 }).cyl(r * 0.62, r * 0.62, -0.025, 0.025, 10, { cap0: true }); }
  S.at().brush('#b9bfc2', { gloss: 0.8 }); for (const s of [1, -1]) { S.tube([[s * 0.21, -0.40, 0.355], [s * 0.22, -0.60, 0.52], [s * 0.225, Y + r, 1.20]], 0.013, far ? 3 : 6); S.tube([[s * 0.225, -0.70, 0.98], [s * 0.225, Y + r, 0.62]], 0.012, far ? 3 : 5); } S.brush(KOYU, { gloss: 0.3 }).tube([[-0.21, -0.40, 0.355], [0.21, -0.40, 0.355]], 0.017, far ? 4 : 7);
  const kat = [[0.150, 0.245, -0.965], [0.185, 0.300, -0.90], [0.205, 0.345, -0.74], [0.205, 0.350, -0.68]], N = far ? 8 : 14, zc = 0.90, Q = (i, [a, b, y]) => { const g = i / N * Math.PI * 2, e = Math.cos(g), f = Math.sin(g), p = v => Math.sign(v) * Math.abs(v) ** 0.72; return [p(e) * a, y, zc + p(f) * b]; };
  S.brush('#2f5f7a', { gloss: 0.12 }); for (let j = 0; j < 3; j++) for (let i = 0; i < N; i++) S.quad(Q(i + 1, kat[j]), Q(i, kat[j]), Q(i, kat[j + 1]), Q(i + 1, kat[j + 1]), null, 0.72 + j * 0.13, 0.72 + j * 0.13, 0.85 + j * 0.13, 0.85 + j * 0.13); S.brush('#f1e9d8', { gloss: 0.1 }); for (let i = 0; i < N; i++) S.tri3(Q(i, [0.19, 0.33, -0.70]), [0, -0.665, zc], Q(i + 1, [0.19, 0.33, -0.70]), null, 0.95);
  const M = far ? 5 : 9, K = far ? 2 : 4, B = (i, k) => { const a = i / M * Math.PI, b = k / K * 1.75; return [Math.cos(a) * 0.212, -0.69 + Math.sin(a) * Math.sin(b) * 0.30, zc + 0.02 + (k / K < 0.02 ? 0.33 : 0.33 - (1 - Math.cos(b)) * 0.29) * (0.35 + 0.65 * Math.max(Math.sin(a), 0.25))]; };
  for (let k = 0; k < K; k++) { S.brush(k % 2 ? '#2f5f7a' : '#376d8b', { gloss: 0.12 }); for (let i = 0; i < M; i++) lev(S, B(i, k), B(i + 1, k), B(i + 1, k + 1), B(i, k + 1)); } S.at().brush('#3a4146', { gloss: 0.1 }).box(-0.17, 0.17, Y + 0.20, Y + 0.32, 0.70, 1.10, 'b');
}
/** Açık çalgı kutusu, içinde birkaç bozuk para. */
function calgiKutusu(S, far) {
  const L = 0.46, W = 0.15; S.at().brush('#1d1f22', { gloss: 0.25 }).box(-L, L, 0, 0.11, -W, W, 'bt'); S.brush('#8c1f2b', { gloss: 0.05 }).quad([-L + 0.015, 0.07, W - 0.015], [L - 0.015, 0.07, W - 0.015], [L - 0.015, 0.07, -W + 0.015], [-L + 0.015, 0.07, -W + 0.015], null, 0.85);
  lev(S, [-L, 0.11, -W], [L, 0.11, -W], [L, 0.38, -W - 0.12], [-L, 0.38, -W - 0.12]); S.quad([-L + 0.02, 0.12, -W + 0.004], [L - 0.02, 0.12, -W + 0.004], [L - 0.02, 0.37, -W - 0.108], [-L + 0.02, 0.37, -W - 0.108], null, 1.05); if (far) return;
  S.brush('#e4b54a', { gloss: 0.9 }); for (const [x, z] of [[-0.2, 0.04], [-0.12, -0.03], [0.02, 0.05], [0.13, 0.0], [0.19, 0.07], [0.27, -0.04], [-0.02, -0.06]]) S.at(x, 0.074, z).cyl(0.016, 0.016, 0, 0.004, 6); S.at().brush('#cfd8c4', { gloss: 0.1 }).quad([-0.33, 0.076, 0.06], [-0.24, 0.076, 0.08], [-0.23, 0.08, 0.02], [-0.32, 0.08, 0.0]);
}
const E = (build, d, o = {}) => ({ build, d, lod: 12, far: true, keep: true, ...o });
export const PARKTA = { kitap: E(kitap, 60, { shadow: false }), trompet: E(trompet, 70, { shadow: false }), saksofon: E(saksofon, 80, { shadow: false }), gitar: E(gitar, 90, { shadow: false }), puset: E(puset, 120), calgiKutusu: E(calgiKutusu, 70, { shadow: false }) };
