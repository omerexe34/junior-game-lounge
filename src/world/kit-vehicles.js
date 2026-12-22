/** Park etmiş araçlar ve tekneler. +z ön. Gövde rengi örnek rengidir (tint). */
const GLASS = ['#7fa2b0', { gloss: 0.95 }], BLACK = ['#1b1d1f', { gloss: 0.25 }], CHROME = ['#c9cdd0', { gloss: 0.9 }], PAINT = { gloss: 0.8, tint: 1 };

/** Yarı genişlik w, alt y0, üst y1 olan yuvarlak köşeli kesit; ilerleme +z. */
const ring = (z, w, y0, y1, c = 0.09, t = 0.05) => [[-w + t, y0, z], [-w, y0 + 0.1, z], [-w - 0.012, (y0 + y1) / 2, z], [-w, y1 - c, z], [-w + c * 1.3, y1, z], [w - c * 1.3, y1, z], [w, y1 - c, z], [w + 0.012, (y0 + y1) / 2, z], [w, y0 + 0.1, z], [w - t, y0, z]];
function wheel(S, x, z, r, w, hub = '#b9bdc1', far = false) {
  const q = Math.sign(x); if (far) { S.at(x, r, z, 0, 0, -q * Math.PI / 2).brush('#1a1b1c').lathe([[r, -w * 0.5], [r, w * 0.5], [r * 0.6, w * 0.5]], 9).brush(hub, { gloss: 0.8 }).lathe([[r * 0.6, w * 0.46], [0, w * 0.46]], 7); S.at(); return; } S.at(x, r, z, 0, 0, -q * Math.PI / 2).brush('#1a1b1c', { gloss: 0.1 }).lathe([[r, -w * 0.5], [r, w * 0.36], [r * 0.93, w * 0.5], [r * 0.68, w * 0.5]], 16); S.brush(hub, { gloss: 0.8 }).lathe([[r * 0.62, w * 0.34], [r * 0.56, w * 0.42], [r * 0.2, w * 0.36], [r * 0.16, w * 0.46], [0, w * 0.46]], 12); S.brush('#101112').lathe([[r * 0.68, w * 0.5], [r * 0.62, w * 0.34]], 16); S.at();
}
function arch(S, x, z, r, yb = 0.35) { const q = Math.sign(x), P = []; for (let i = 0; i <= 10; i++) { const a = Math.PI * i / 10; P.push([Math.cos(a) * r, r * 0.84 + Math.sin(a) * r]); } P.push([-r, yb], [r, yb]); S.at(x + q * 0.016, 0, z, q * Math.PI / 2).brush('#141516', { gloss: 0.05 }).poly(P, 0, true); S.at(); }
/** Kabin: belden tavana daralan, camları gövdeden 6 mm önde duran hacim. b/r = [ön z, arka z, yarı genişlik, y] */
function cabin(S, b, r, posts = [0.5]) {
  const [zf, zr, wb, yb] = b, [rf, rr, wr, yr] = r; S.at().brush('#ffffff', PAINT);
  const R = (zF, zR, w, y) => [[-w, y, zR], [-w, y, zF], [w, y, zF], [w, y, zR]], q = [R(zf, zr, wb, yb), R(rf, rr, wr, yr - 0.05), R(rf - 0.09, rr + 0.09, wr - 0.1, yr)];
  S.loft(q.map(a => a.slice().reverse()), { crease: 0.75 });
  const L = (t, k) => { const m = (yr - 0.05 - yb) ? t : 0; return [zf + (rf - zf) * m, zr + (rr - zr) * m, wb + (wr - wb) * m, yb + (yr - 0.05 - yb) * m][k]; }, lo = 0.08, hi = 0.93, e = 0.008;
  S.brush(...GLASS); for (const [zi, s] of [[0, 1], [1, -1]]) { const w0 = L(lo, 2) - 0.07, w1 = L(hi, 2) - 0.08, z0 = L(lo, zi) + s * e, z1 = L(hi, zi) + s * e, y0 = L(lo, 3), y1 = L(hi, 3); S.quad([-w0 * s, y0, z0], [w0 * s, y0, z0], [w1 * s, y1, z1], [-w1 * s, y1, z1], null, 0.3, 0.3, 1, 1); }
  const cuts = [0, ...posts, 1]; for (const s of [1, -1]) for (let i = 0; i < cuts.length - 1; i++) {
    const g = 0.035, p = (t, c, d) => { const f = L(t, 0) - 0.1, k = L(t, 1) + 0.1, z = f + (k - f) * c + d; return [s * (L(t, 2) + e), L(t, 3), z]; }, A = p(lo, cuts[i], -g), B = p(lo, cuts[i + 1], g), C = p(hi, cuts[i + 1], g), D = p(hi, cuts[i], -g); s > 0 ? S.quad(A, B, C, D, null, 0.3, 0.3, 0.95, 0.95) : S.quad(B, A, D, C, null, 0.3, 0.3, 0.95, 0.95);
  }
}
function face(S, W, zf, zr, yl, { round = false, lw = 0.3, lh = 0.14, grille = true, tail = '#c02a20', amb = null, bumper = '#2a2c2e', yb = 0.3 } = {}) {
  S.at(); for (const s of [1, -1]) { const x = s * (W / 2 - 0.12 - lw / 2); S.brush('#eef2f2', { gloss: 0.95 }); if (round) S.at(x, yl, zf - 0.01, 0, Math.PI / 2).cyl(0.105, 0.09, 0, 0.035, 10); else S.box(x - lw / 2, x + lw / 2, yl - lh / 2, yl + lh / 2, zf - 0.05, zf + 0.012, 'k'); const ax = amb === null ? s * (W / 2 - 0.05) : x - s * amb; S.at().brush('#f09020', { gloss: 0.8 }).box(ax - 0.05, ax + 0.05, yl - lh / 2, yl + lh / 2, zf - 0.1, zf + 0.006, 'k'); S.brush(tail, { gloss: 0.85 }).box(x - lw / 2, x + lw / 2, yl + 0.02 - lh / 2, yl + 0.04 + lh / 2, zr - 0.012, zr + 0.05, 'f'); }
  if (grille) { const g = W / 2 - 0.2 - lw - (amb || 0) * 0.5; S.brush('#17191a', { gloss: 0.4 }).box(-g, g, yl - lh / 2, yl + lh / 2, zf - 0.03, zf + 0.008, 'k'); S.brush(...CHROME).box(-g, g, yl - 0.008, yl + 0.008, zf, zf + 0.014, 'k'); }
  S.brush(bumper, { gloss: 0.35 }); for (const [z0, z1] of [[zf - 0.08, zf + 0.09], [zr - 0.09, zr + 0.08]]) S.box(-W / 2 - 0.02, W / 2 + 0.02, yb, yb + 0.17, z0, z1);
}
function trimLines(S, W, zs, y0, y1) { S.brush('#1b1d1f', { gloss: 0.2 }); for (const z of zs) for (const s of [1, -1]) S.box(s * (W / 2 + 0.0135) - 0.003, s * (W / 2 + 0.0135) + 0.003, y0, y1, z - 0.006, z + 0.006, 'tb'); S.brush(...CHROME); for (const z of zs) for (const s of [1, -1]) S.box(s * (W / 2 + 0.02) - 0.015, s * (W / 2 + 0.02) + 0.015, y1 - 0.13, y1 - 0.1, z + 0.09, z + 0.22, 't'); }
const mirrors = (S, x, y, z) => { for (const s of [1, -1]) S.at().brush('#1f2224', { gloss: 0.4 }).box(s * x - 0.08, s * x + 0.08, y, y + 0.13, z - 0.04, z + 0.05); };
function wheels(S, W, zs, r, far) { for (const z of zs) for (const s of [1, -1]) { arch(S, s * W / 2, z, r * 1.2); wheel(S, s * (W / 2 - 0.09), z, r, 0.2, undefined, far); } }

function sahin(S, far) { // köşeli yerli sedan
  const W = 1.64, w = W / 2; S.at().brush('#ffffff', PAINT).loft([ring(2.02, w - 0.06, 0.34, 0.8), ring(1.98, w - 0.02, 0.28, 0.85), ring(0.95, w, 0.26, 0.93), ring(-1.2, w, 0.26, 0.95), ring(-1.98, w - 0.02, 0.28, 0.93), ring(-2.04, w - 0.06, 0.34, 0.88)].reverse(), { crease: 0.6 });
  cabin(S, [0.92, -1.28, w - 0.05, 0.92], [0.28, -0.82, w - 0.2, 1.4], [0.52]); face(S, W, 2.03, -2.05, 0.68, { bumper: '#c9cdd0' }); wheels(S, W, [1.28, -1.24], 0.29, far); if (far) return; trimLines(S, W, [0.62, -0.32], 0.34, 0.84); mirrors(S, w + 0.04, 0.96, 0.62); S.brush('#1b1d1f').box(-w - 0.02, w + 0.02, 0.5, 0.56, -1.95, 1.95, 'tbfk');
}
function hatch(S, far) { // küçük yuvarlak hatchback
  const W = 1.58, w = W / 2; S.at().brush('#ffffff', PAINT).loft([ring(1.74, w - 0.24, 0.36, 0.72), ring(1.66, w - 0.08, 0.28, 0.8, 0.14), ring(1.1, w - 0.01, 0.25, 0.92, 0.14), ring(0.7, w, 0.25, 0.97, 0.12), ring(-1.3, w, 0.25, 1.0, 0.12), ring(-1.66, w - 0.05, 0.28, 0.98, 0.12), ring(-1.73, w - 0.14, 0.34, 0.92)].reverse(), { crease: 0.8 });
  cabin(S, [0.98, -1.62, w - 0.05, 0.95], [0.2, -1.28, w - 0.2, 1.5], [0.56]); face(S, W, 1.735, -1.72, 0.66, { round: true, lw: 0.34, lh: 0.17, grille: false, amb: 0.2 }); S.brush('#17191a', { gloss: 0.4 }).box(-0.3, 0.3, 0.5, 0.56, 1.7, 1.75, 'k'); wheels(S, W, [1.08, -1.1], 0.3, far); if (far) return; trimLines(S, W, [0.55, -0.5], 0.34, 0.86); mirrors(S, w + 0.04, 0.99, 0.55);
}
function kamyonet(S, far) { // kasalı pazarcı kamyoneti
  const W = 1.66, w = W / 2; S.at().brush('#ffffff', PAINT).loft([ring(2.1, w - 0.1, 0.4, 0.88), ring(2.03, w - 0.03, 0.34, 0.98, 0.12), ring(1.3, w, 0.32, 1.08, 0.12), ring(-0.05, w, 0.32, 1.08, 0.12)].reverse(), { crease: 0.7 });
  cabin(S, [1.42, -0.02, w - 0.05, 1.05], [0.8, 0.06, w - 0.17, 1.66], []); face(S, W, 2.08, -2.3, 0.76, { lw: 0.28 }); S.at().brush(...BLACK).box(-w + 0.1, w - 0.1, 0.42, 0.62, -2.25, 0);
  S.brush('#ffffff', PAINT).grad(0.85, 1); S.box(-w, w, 0.62, 0.7, -2.28, -0.1); for (const s of [1, -1]) S.box(s * w - 0.025, s * w + 0.025, 0.7, 1.08, -2.28, -0.1); S.box(-w, w, 0.7, 1.08, -2.3, -2.25).box(-w, w, 0.7, 1.12, -0.13, -0.08); S.brush('#8a6a48').box(-w + 0.03, w - 0.03, 0.7, 0.72, -2.25, -0.13, 'fklrb');
  for (const [x, z, c] of [[-0.4, -0.5, '#d8352f'], [0.35, -0.55, '#f0a22c'], [-0.35, -1.2, '#6da33a'], [0.4, -1.25, '#d8352f']]) { S.brush('#a87c50').box(x - 0.3, x + 0.3, 0.72, 0.98, z - 0.22, z + 0.22, 'tb'); S.brush(c, { gloss: 0.4 }).at(x, 0.96, z).blob(0.27, 0.09, 0.2, { detail: 1, wob: 0.16, kb: 0.7 }); S.at(); }
  wheels(S, W, [1.35, -1.45], 0.31, far); if (far) return; trimLines(S, W, [0.2], 0.4, 0.95); mirrors(S, w + 0.06, 1.12, 1.0);
}
/** Üst yüzey eğrileri: [z, y] çiftleri; çarpışma profili bunlardan örneklenir. */
export const CARS = {
  sahin: { build: sahin, W: 1.64, L: 4.2, top: [[-2.1, 0.88], [-1.98, 0.93], [-1.28, 0.94], [-0.84, 1.38], [-0.7, 1.4], [0.2, 1.4], [0.3, 1.38], [0.92, 0.93], [1.95, 0.85], [2.1, 0.8]], plate: [[2.125, 0.39], [-2.145, 0.39]] },
  hatch: { build: hatch, W: 1.58, L: 3.56, top: [[-1.78, 0.92], [-1.62, 0.98], [-1.3, 1.46], [-1.19, 1.5], [0.12, 1.5], [0.22, 1.46], [0.98, 0.95], [1.6, 0.8], [1.78, 0.72]], plate: [[1.795, 0.39], [-1.815, 0.39]] },
  kamyonet: { build: kamyonet, W: 1.7, L: 4.5, top: [[-2.3, 1.08], [-0.15, 1.08], [0.02, 1.1], [0.12, 1.64], [0.2, 1.66], [0.72, 1.66], [0.82, 1.62], [1.42, 1.07], [2.0, 0.98], [2.2, 0.88]], plate: [[2.175, 0.39], [-2.395, 0.39]] },
};
/** Eşit aralıklı üst profil örnekleri (ground.addProfile). */
export function sampleTop(pts, L, n = 28) { const ys = []; for (let i = 0; i <= n; i++) { const z = -L / 2 + L * i / n; let y = pts[0][1]; for (let k = 1; k < pts.length; k++) { const [a, b] = pts[k - 1], [c, d] = pts[k]; if (z >= a) y = z >= c ? d : b + (d - b) * (z - a) / (c - a); } ys.push(y); } return ys; }

/** Basit bisiklet (servis askılığı, dükkân önü süsü). */
export function miniBike(S, x, y, z, ry, col) {
  S.at(x, y, z, ry); for (const q of [-0.56, 0.56]) { S.at(x, y, z, ry).brush('#17191a'); const P = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * 6.283; P.push([0, 0.34 + Math.sin(a) * 0.32, q + Math.cos(a) * 0.32]); } S.tube(P, 0.028, 4, false); }
  S.brush(col, { gloss: 0.7, tint: 1 }); const T = (a, b, r = 0.022) => S.tube([a, b], r, 5, false); T([0, 0.34, -0.56], [0, 0.36, -0.08]); T([0, 0.36, -0.08], [0, 0.78, 0.36], 0.03); T([0, 0.36, -0.08], [0, 0.72, -0.2]); T([0, 0.7, -0.2], [0, 0.82, 0.34]); T([0, 0.34, -0.56], [0, 0.7, -0.19]); S.brush('#23272b', { gloss: 0.6 }); T([0, 0.95, 0.32], [0, 0.34, 0.56], 0.026); T([-0.36, 1.0, 0.3], [0.36, 1.0, 0.3], 0.016); S.box(-0.06, 0.06, 0.8, 0.85, -0.36, -0.1); S.at();
}
export function dolmus(S) { // yokuş servisi: arka askıda bisikletler
  const W = 2.0, w = W / 2; S.at().brush('#ffffff', PAINT).loft([ring(2.62, w - 0.14, 0.42, 1.0, 0.12), ring(2.55, w - 0.04, 0.34, 1.12, 0.12), ring(1.95, w, 0.32, 1.3, 0.1), ring(-2.5, w, 0.32, 1.34, 0.08), ring(-2.58, w - 0.06, 0.38, 1.32)].reverse(), { crease: 0.6 });
  cabin(S, [2.0, -2.56, w - 0.02, 1.28], [1.42, -2.46, w - 0.16, 2.4], [0.24, 0.5, 0.76]); face(S, W, 2.628, -2.585, 0.8, { lw: 0.34, lh: 0.2, yb: 0.34, amb: 0.24 });
  S.at().brush('#1747a6', { gloss: 0.7 }).box(-w - 0.018, w + 0.018, 0.66, 0.86, -2.45, 1.75, 'tbfk'); S.brush('#ffc629', { gloss: 0.7 }).box(-w - 0.018, w + 0.018, 0.88, 0.94, -2.45, 1.75, 'tbfk'); wheels(S, W, [1.62, -1.6], 0.36); trimLines(S, W, [1.1], 0.42, 1.15); mirrors(S, w + 0.12, 1.3, 1.62);
  S.brush('#e8eaea', { gloss: 0.5 }).box(-0.66, 0.66, 2.38, 2.73, 0.925, 1.015, 'b'); S.brush('#23272b', { gloss: 0.4 }); for (const s of [1, -1]) S.beam(s * 0.72, 2.38, -2.2, s * 0.72, 2.38, 0.85, 0.05).beam(s * 0.7, 0.5, -2.6, s * 0.7, 1.7, -2.72, 0.05).beam(s * 0.7, 0.55, -2.6, s * 0.7, 0.55, -3.3, 0.05); for (const z of [-2.1, -1.1, -0.1, 0.75]) S.beam(-0.8, 2.41, z, 0.8, 2.41, z, 0.04); S.beam(-0.9, 0.55, -3.3, 0.9, 0.55, -3.3, 0.05).beam(-0.8, 1.7, -2.72, 0.8, 1.7, -2.72, 0.05);
  miniBike(S, 0, 0.58, -2.8, Math.PI / 2, '#c8502b'); miniBike(S, 0.1, 0.58, -3.0, -Math.PI / 2, '#12a0a8'); miniBike(S, -0.05, 0.58, -3.2, Math.PI / 2, '#ffc629');
}
export const DOLMUS = { W: 2.04, L: 5.9, off: -0.35, top: [[-3.0, 1.55], [-2.35, 1.6], [-2.3, 2.42], [1.65, 2.42], [1.8, 2.3], [2.35, 1.3], [2.9, 1.12], [2.95, 1.0]] };

export function scooter(S) {
  wheel(S, 0.04, 0.58, 0.215, 0.1, '#d5d8da'); wheel(S, -0.04, 0.58, 0.215, 0.1, '#d5d8da'); wheel(S, 0.04, -0.56, 0.215, 0.1, '#d5d8da'); wheel(S, -0.04, -0.56, 0.215, 0.1, '#d5d8da');
  const P = { gloss: 0.85, tint: 1 }, R = (z, w, y0, y1) => ring(z, w, y0, y1, 0.05, 0.03); S.at().brush('#ffffff', P).loft([R(-0.86, 0.06, 0.48, 0.62), R(-0.76, 0.15, 0.36, 0.7), R(-0.5, 0.21, 0.27, 0.74), R(-0.2, 0.17, 0.25, 0.7), R(-0.12, 0.12, 0.25, 0.62)], { crease: 1 });
  S.loft([R(-0.2, 0.17, 0.2, 0.3), R(0.28, 0.18, 0.2, 0.3), R(0.36, 0.16, 0.24, 0.34)], { crease: 0.8 }); S.loft([ring(0, 0.17, 0, 0.82, 0.12), ring(0.05, 0.14, 0.02, 0.8, 0.12)].map(r => r.map(([x, y, z]) => [x * (1 - y * 0.25), y + 0.26, z + 0.36 - y * 0.2])), { crease: 0.7 });
  S.at(0, 0, 0.58).loft([R(-0.2, 0.05, 0.38, 0.44), R(0, 0.09, 0.4, 0.5), R(0.2, 0.05, 0.36, 0.42)], { crease: 1.2 }); S.at().brush('#2a2220', { gloss: 0.4 }).loft([R(-0.8, 0.1, 0.7, 0.78), R(-0.4, 0.15, 0.72, 0.84), R(-0.05, 0.1, 0.7, 0.79)], { crease: 1.2 });
  S.brush('#8d9296', { gloss: 0.8 }).tube([[0, 0.3, 0.55], [0, 1.02, 0.18]], 0.028, 6).tube([[-0.33, 1.06, 0.1], [-0.12, 1.05, 0.18], [0.12, 1.05, 0.18], [0.33, 1.06, 0.1]], 0.016, 5); S.brush('#1b1d1f').tube([[-0.35, 1.06, 0.09], [-0.22, 1.055, 0.14]], 0.024, 6).tube([[0.22, 1.055, 0.14], [0.35, 1.06, 0.09]], 0.024, 6);
  S.brush('#ffffff', P).at(0, 1.05, 0.2).blob(0.12, 0.09, 0.1, { kb: 0.8, kt: 1 }); S.at(0, 1.05, 0.28, 0, Math.PI / 2).brush('#f4f6f2', { gloss: 0.95 }).cyl(0.062, 0.055, 0, 0.03, 10); S.at().brush('#c02a20', { gloss: 0.8 }).box(-0.05, 0.05, 0.56, 0.62, -0.88, -0.84); S.brush('#8d9296').beam(0.1, 0.22, -0.1, 0.16, 0.0, -0.18, 0.02); for (const s of [1, -1]) S.at(s * 0.26, 1.2, 0.17, 0, Math.PI / 2).brush('#23272b').cyl(0.055, 0.055, 0, 0.015, 8, { cap0: true }); S.at().brush('#23272b').tube([[0.24, 1.06, 0.14], [0.26, 1.2, 0.16]], 0.008, 4).tube([[-0.24, 1.06, 0.14], [-0.26, 1.2, 0.16]], 0.008, 4);
}

/** Ahşap tekne gövdesi: istasyonlar [z, yarı genişlik, omurga y, borda y]. Renk kuşakları yükseğe göre. */
function hull(S, st, deckY, cols) {
  const n = 5, rings = st.map(([z, w, k, g]) => { const a = []; for (let i = -n; i <= n; i++) { const t = Math.abs(i) / n, x = Math.sign(i) * w * Math.pow(Math.sin(t * Math.PI / 2), 0.62); a.push([x, k + (g - k) * Math.pow(t, 1.9), z]); } return a; });
  const m = 2 * n; S.at().loft(rings.slice().reverse(), { closed: false, caps: false, crease: 0.9, col: i => { const k = i % m, t = k < n ? n - 1 - k : k - n; S.brush(cols[t], { gloss: 0.55, tint: t === 3 ? 1 : 0 }); } });
  S.brush('#e9dfc9', { gloss: 0.4 }); for (let i = 0; i < st.length - 1; i++) for (const s of [1, -1]) { const [z0, w0, , g0] = st[i], [z1, w1, , g1] = st[i + 1]; S.beam(s * w0, g0 + 0.02, z0, s * w1, g1 + 0.02, z1, 0.09, 0.07, false); const a = [s * (w0 - 0.03), g0, z0], b = [s * (w1 - 0.03), g1, z1], q0 = Math.max(0, w0 - 0.12) * s, q1 = Math.max(0, w1 - 0.12) * s, c = [q1, deckY, z1], d = [q0, deckY, z0]; s > 0 ? S.quad(a, d, c, b, null, 0.8, 0.55) : S.quad(a, b, c, d, null, 0.8, 0.8, 0.55, 0.55); if (s > 0) S.quad([-q0, deckY, z0], [-q1, deckY, z1], [q1, deckY, z1], [q0, deckY, z0], null, 0.62); }
  const z = st[0][0], g = st[0][3]; S.brush(cols[4], { gloss: 0.5 }); const T = rings[0]; for (let i = 0; i < T.length - 1; i++) S.tri3([0, g, z], T[i + 1], T[i], null, 0.9);
}
export function tekne(S) { // balıkçı teknesi 7 m; y=0 su çizgisi
  hull(S, [[-3.2, 0.95, -0.35, 0.75], [-2.4, 1.12, -0.5, 0.7], [-0.8, 1.22, -0.58, 0.72], [0.8, 1.14, -0.55, 0.82], [2.0, 0.82, -0.42, 1.02], [2.9, 0.4, -0.15, 1.25], [3.5, 0.03, 0.45, 1.5]], 0.38, ['#a8402c', '#a8402c', '#f4f1e8', '#ffffff', '#f4f1e8']);
  S.at().brush('#f4f1e8', { gloss: 0.5 }).grad(0.85, 1).box(-0.72, 0.72, 0.38, 1.85, -0.9, 0.7, 'b'); S.grad().box(-0.86, 0.86, 1.85, 1.93, -1.15, 0.9); S.brush('#1f5f8b', { gloss: 0.5 }).box(-0.87, 0.87, 1.87, 1.91, -1.16, 0.91, 'tb'); S.brush('#5e7f8c', { gloss: 0.95 }).grad(0.45, 1); S.box(-0.6, -0.05, 1.18, 1.68, 0.7, 0.712, 'k').box(0.05, 0.6, 1.18, 1.68, 0.7, 0.712, 'k'); for (const s of [1, -1]) S.box(s * 0.726 - 0.006, s * 0.726 + 0.006, 1.18, 1.68, -0.65, 0.05, 'tb').box(s * 0.726 - 0.006, s * 0.726 + 0.006, 1.18, 1.68, 0.12, 0.55, 'tb'); S.brush('#7d5232').grad().box(-0.3, 0.3, 0.38, 1.7, -0.915, -0.9, 'f');
  S.brush('#9a6a3e').tube([[0, 1.9, -0.2], [0, 4.1, -0.25]], [0.06, 0.035], 6).tube([[0, 2.2, -0.25], [0, 2.9, -2.6]], 0.035, 5); S.brush('#5a5146').tube([[0, 4.0, -0.25], [0, 1.5, 3.4]], 0.01, 3, false).tube([[0, 4.0, -0.25], [0, 0.8, -3.1]], 0.01, 3, false);
  S.brush('#6b7a7a', { gloss: 0.5 }).at(-0.3, 0.55, -2.2, 0, 0, -Math.PI / 2).cyl(0.2, 0.2, 0, 0.6, 10, { cap0: true }); S.at(0.3, 0.38, 1.6).brush('#1f8a86').blob(0.4, 0.16, 0.35, { detail: 1, wob: 0.2 }); S.at(-0.45, 0.38, -1.5).brush('#e08a28').blob(0.3, 0.13, 0.35, { wob: 0.2 }); for (const [x, y, z] of [[1.22, 0.4, -1.6], [1.27, 0.42, 0.2], [-1.24, 0.4, -1.5], [-1.27, 0.42, 0.3]]) { const P = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * 6.283; P.push([x, y + Math.sin(a) * 0.17, z + Math.cos(a) * 0.17]); } S.at().brush('#1d1e1f').tube(P, 0.06, 5, false); } S.at();
}
export function sandal(S) { // 4 m kürekli sandal
  hull(S, [[-1.9, 0.5, -0.12, 0.48], [-1.2, 0.68, -0.2, 0.44], [0, 0.74, -0.22, 0.45], [1.0, 0.56, -0.18, 0.54], [1.7, 0.26, -0.02, 0.66], [2.05, 0.02, 0.3, 0.76]], 0.02, ['#a8402c', '#f4f1e8', '#f4f1e8', '#ffffff', '#f4f1e8']);
  S.at().brush('#a87c50'); for (const [z, w] of [[-1.3, 0.62], [-0.2, 0.7], [0.85, 0.54]]) S.box(-w, w, 0.28, 0.32, z - 0.12, z + 0.12); for (const s of [1, -1]) { S.brush('#c99a62').tube([[s * 0.5, 0.42, -1.4], [s * 0.42, 0.4, 0.9]], 0.022, 5); S.box(s * 0.42 - 0.07, s * 0.42 + 0.07, 0.39, 0.41, 0.85, 1.4); }
}
