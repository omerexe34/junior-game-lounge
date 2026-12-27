import { crownOf } from './park-bikes.js';
/** Araçların ölçüleri ve çarpışma eğrileri (modelleri park-cars.js'te), servis minibüsünün bisiklet askısı, tekneler. +z ön. Gövde rengi örnek rengidir (tint). */
/** Üst yüzey eğrileri: [z, y] çiftleri; çarpışma profili bunlardan örneklenir. */
export const CARS = {
  sahin: { W: 1.64, L: 4.2, top: [[-2.1, 0.88], [-1.98, 0.93], [-1.28, 0.94], [-0.84, 1.38], [-0.7, 1.4], [0.2, 1.4], [0.3, 1.38], [0.92, 0.93], [1.95, 0.85], [2.1, 0.8]], plate: [[2.136, 0.39], [-2.156, 0.39]] },
  hatch: { W: 1.58, L: 3.56, top: [[-1.78, 0.92], [-1.62, 0.98], [-1.3, 1.46], [-1.19, 1.5], [0.12, 1.5], [0.22, 1.46], [0.98, 0.95], [1.6, 0.8], [1.78, 0.72]], plate: [[1.795, 0.39], [-1.815, 0.39]] },
  kamyonet: { W: 1.7, L: 4.5, top: [[-2.3, 1.08], [-0.15, 1.08], [0.02, 1.1], [0.12, 1.64], [0.2, 1.66], [0.72, 1.66], [0.82, 1.62], [1.42, 1.07], [2.0, 0.98], [2.2, 0.88]], plate: [[2.175, 0.39], [-2.395, 0.39]] },
};
/** Eşit aralıklı üst profil örnekleri (ground.addProfile). */
export function sampleTop(pts, L, n = 28) { const ys = []; for (let i = 0; i <= n; i++) { const z = -L / 2 + L * i / n; let y = pts[0][1]; for (let k = 1; k < pts.length; k++) { const [a, b] = pts[k - 1], [c, d] = pts[k]; if (z >= a) y = z >= c ? d : b + (d - b) * (z - a) / (c - a); } ys.push(y); } return ys; }

/** Servis minibüsünün arkasındaki dikey askı: bisiklet çatal tacından üst boruya takılır; ön teker yukarıda, seleler minibüse bakar. */
export const HANG = [['firtina', '#c8302a'], ['kartal', '#e9e4d6'], ['yoruk', '#1773b8']].map(([id, color], i) => ({ id, color, x: (i - 1) * 0.62, y: 1.96 - (i % 2) * 0.13, z: -2.98, yaw: Math.PI + 0.42 }));
/** Askıdaki bisikletin yontma çerçevesi: at() değerleri. */
export function hangAt({ id, x, y, z, yaw }) { const [cy, cz] = crownOf(id); return [x + cy * Math.sin(yaw), y - cz, z + cy * Math.cos(yaw), yaw, -Math.PI / 2, 0]; }
export const DOLMUS = { W: 2.04, L: 6.44, off: -0.62, top: [[-3.8, 2.3], [-2.5, 2.42], [-2.3, 2.42], [1.65, 2.42], [1.8, 2.3], [2.35, 1.3], [2.9, 1.12], [2.95, 1.0]] };

/** Ahşap tekne gövdesi: istasyonlar [z, yarı genişlik, omurga y, borda y]. Renk kuşakları yükseğe göre. Uzakta küpeşte tek şerit, borda içi yok. */
function hull(S, st, deckY, cols, far) {
  const n = far ? 3 : 5, rings = st.map(([z, w, k, g]) => { const a = []; for (let i = -n; i <= n; i++) { const t = Math.abs(i) / n, x = Math.sign(i) * w * Math.pow(Math.sin(t * Math.PI / 2), 0.62); a.push([x, k + (g - k) * Math.pow(t, 1.9), z]); } return a; });
  const m = 2 * n; S.at().loft(rings.slice().reverse(), { closed: false, caps: false, crease: 0.9, col: i => { const k = i % m, t = k < n ? n - 1 - k : k - n; const c = far ? [0, 3, 4][t] : t; S.brush(cols[c], { gloss: 0.55, tint: c === 3 ? 1 : 0 }); } });
  S.brush('#e9dfc9', { gloss: 0.4 }); for (let i = 0; i < st.length - 1; i++) for (const s of [1, -1]) { const [z0, w0, , g0] = st[i], [z1, w1, , g1] = st[i + 1]; if (far) { const a = [s * w0, g0 + 0.03, z0], b = [s * w1, g1 + 0.03, z1], c = [s * Math.max(0, w1 - 0.12), g1 + 0.02, z1], d = [s * Math.max(0, w0 - 0.12), g0 + 0.02, z0]; s > 0 ? S.quad(a, d, c, b) : S.quad(a, b, c, d); if (s > 0) S.quad([-w0, deckY, z0], [-w1, deckY, z1], [w1, deckY, z1], [w0, deckY, z0], null, 0.62); continue; } S.beam(s * w0, g0 + 0.02, z0, s * w1, g1 + 0.02, z1, 0.09, 0.07, false); const a = [s * (w0 - 0.03), g0, z0], b = [s * (w1 - 0.03), g1, z1], q0 = Math.max(0, w0 - 0.12) * s, q1 = Math.max(0, w1 - 0.12) * s, c = [q1, deckY, z1], d = [q0, deckY, z0]; s > 0 ? S.quad(a, d, c, b, null, 0.8, 0.55) : S.quad(a, b, c, d, null, 0.8, 0.8, 0.55, 0.55); if (s > 0) S.quad([-q0, deckY, z0], [-q1, deckY, z1], [q1, deckY, z1], [q0, deckY, z0], null, 0.62); }
  const z = st[0][0], g = st[0][3]; S.brush(cols[4], { gloss: 0.5 }); const T = rings[0]; for (let i = 0; i < T.length - 1; i++) S.tri3([0, g, z], T[i + 1], T[i], null, 0.9);
}
export function tekne(S, far) { // balıkçı teknesi 7 m; y=0 su çizgisi
  const cam = () => S.brush('#5e7f8c', { gloss: 0.95 }).grad(0.45, 1); hull(S, [[-3.2, 0.95, -0.35, 0.75], [-2.4, 1.12, -0.5, 0.7], [-0.8, 1.22, -0.58, 0.72], [0.8, 1.14, -0.55, 0.82], [2.0, 0.82, -0.42, 1.02], [2.9, 0.4, -0.15, 1.25], [3.5, 0.03, 0.45, 1.5]], 0.38, ['#a8402c', '#a8402c', '#f4f1e8', '#ffffff', '#f4f1e8'], far);
  S.at().brush('#f4f1e8', { gloss: 0.5 }).grad(0.85, 1).box(-0.72, 0.72, 0.38, 1.85, -0.9, 0.7, far ? 'tb' : 'b'); if (far) { S.grad().box(-0.86, 0.86, 1.83, 1.95, -1.15, 0.9, 'b'); cam().rect(-0.6, 0.6, 1.18, 1.68, 0.712); for (const s of [1, -1]) S.at(0, 0, 0, s * Math.PI / 2).rect(s > 0 ? -0.55 : -0.65, s > 0 ? 0.65 : 0.55, 1.18, 1.68, 0.732); S.at().brush('#9a6a3e').grad().tube([[0, 1.9, -0.2], [0, 4.1, -0.25]], 0.055, 3, false).brush('#1d1e1f'); for (const s of [1, -1]) for (const z of [-1.55, 0.25]) S.at(s * 1.27, 0.4, z, s * Math.PI / 2).rect(-0.19, 0.19, -0.2, 0.2); S.at(); return; }
  S.grad().box(-0.86, 0.86, 1.85, 1.93, -1.15, 0.9); S.brush('#1f5f8b', { gloss: 0.5 }).box(-0.87, 0.87, 1.87, 1.91, -1.16, 0.91, 'tb'); cam().box(-0.6, -0.05, 1.18, 1.68, 0.7, 0.712, 'k').box(0.05, 0.6, 1.18, 1.68, 0.7, 0.712, 'k'); for (const s of [1, -1]) S.box(s * 0.726 - 0.006, s * 0.726 + 0.006, 1.18, 1.68, -0.65, 0.05, 'tb').box(s * 0.726 - 0.006, s * 0.726 + 0.006, 1.18, 1.68, 0.12, 0.55, 'tb'); S.brush('#7d5232').grad().box(-0.3, 0.3, 0.38, 1.7, -0.915, -0.9, 'f');
  S.brush('#9a6a3e').tube([[0, 1.9, -0.2], [0, 4.1, -0.25]], [0.06, 0.035], 6).tube([[0, 2.2, -0.25], [0, 2.9, -2.6]], 0.035, 5); S.brush('#5a5146').tube([[0, 4.0, -0.25], [0, 1.5, 3.4]], 0.01, 3, false).tube([[0, 4.0, -0.25], [0, 0.8, -3.1]], 0.01, 3, false);
  S.brush('#6b7a7a', { gloss: 0.5 }).at(-0.3, 0.55, -2.2, 0, 0, -Math.PI / 2).cyl(0.2, 0.2, 0, 0.6, 10, { cap0: true }); S.at(0.3, 0.38, 1.6).brush('#1f8a86').blob(0.4, 0.16, 0.35, { detail: 1, wob: 0.2 }); S.at(-0.45, 0.38, -1.5).brush('#e08a28').blob(0.3, 0.13, 0.35, { wob: 0.2 }); for (const [x, y, z] of [[1.22, 0.4, -1.6], [1.27, 0.42, 0.2], [-1.24, 0.4, -1.5], [-1.27, 0.42, 0.3]]) { const P = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * 6.283; P.push([x, y + Math.sin(a) * 0.17, z + Math.cos(a) * 0.17]); } S.at().brush('#1d1e1f').tube(P, 0.06, 5, false); } S.at();
}
export function sandal(S, far, kurek = true) { // 4 m kürekli sandal; kurek: kürekler içine yatırılmış
  hull(S, [[-1.9, 0.5, -0.12, 0.48], [-1.2, 0.68, -0.2, 0.44], [0, 0.74, -0.22, 0.45], [1.0, 0.56, -0.18, 0.54], [1.7, 0.26, -0.02, 0.66], [2.05, 0.02, 0.3, 0.76]], 0.02, ['#a8402c', '#f4f1e8', '#f4f1e8', '#ffffff', '#f4f1e8'], far);
  S.at().brush('#a87c50'); for (const [z, w] of [[-1.3, 0.62], [-0.2, 0.7], [0.85, 0.54]]) S.box(-w, w, 0.28, 0.32, z - 0.12, z + 0.12, far ? 'fklrb' : ''); if (far || !kurek) return; for (const s of [1, -1]) { S.brush('#c99a62').tube([[s * 0.48, 0.42, -1.4], [s * 0.24, 0.4, 0.9]], 0.022, 5); S.box(s * 0.23 - 0.07, s * 0.23 + 0.07, 0.39, 0.41, 0.85, 1.35); }
}
