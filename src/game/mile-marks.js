import { cloth, feather, pole, Soup } from './cloth.js';
import { CLOTH } from './markers-art.js';
import { STEP } from './mile.js';

const METAL = [['bronze', '#c98548', '#8a4d25'], ['silver', '#dfe4e8', '#8d99a3'], ['gold', '#f2bf3c', '#b27a12']]; // madalya levhasının yüzü ve kenarı
const BOARDS = [0, 50, 100, 150], SIDE = 0.95; // m: tabelası olan çizgiler (0: başlangıç); tabelanın yolun kenarına uzaklığı
/**
 * Tek teker yolunun işaretleri. Yerde (paint: markers.js decal'i, ortak boya çizimi): başlangıçta damalı çizgi ve gerisinde tek teker resmi, sonra her on metrede çizgi ve sayı (sağda: solda bisikletin gölgesinde kalır).
 * Yanda: başlangıcın ve her elli metrenin tahta tabelası; sağda her madalyanın metresinde yuvarlak levhası (yardım düzeyi değişince yeri de değişir); en iyi derecenin düştüğü yerde bayrak ile metresi. Yol başına tek ağ, uzaktayken çizilmez.
 */
export function createMileMarks({ miles, paint, cells, art, clear, add, mat, range }) {
  const signs = new Map();
  for (const m of miles) {
    const L = m.lane, put = (d, u, w, l, cell) => paint({ ...L.at(d, u) }, w, l, cell); put(0.3, 0, L.w, 1, cells.start); put(-3.6, 0, 2.3, 3.4, cells.teker);
    for (let d = STEP; d <= L.len + 0.5; d += STEP) { put(d, 0, L.w, 0.26, cells.cizgi); put(d + 1.7, 0.45 - L.w / 2, 1.7, 2.5, cells['m' + d]); }
    signs.set(m.id, { m, L, mesh: null, key: '', at: L.at(L.len / 2) });
  }
  /** Tabelanın durabileceği yan. first: önce bakılan (1 sol, -1 sağ). */
  const stand = (L, d, out = SIDE, first = 1) => { for (const o of [out, out + 0.7]) for (const m of [first, -first]) { const p = L.at(d, m * (L.w / 2 + o)); const y = clear(p); if (y !== null) return { ...p, y }; } return null; };
  function board(S, p, w, h, top, cell, text = '') {
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw), N = [-s, -c], face = (w, h, up, off, C, x0 = 0) => cloth(S, 1, 1, (a, b) => { const q = w / 2 - w * a - x0; return [p.x + c * q + N[0] * off, p.y + up + h * b, p.z - s * q + N[1] * off, 0]; }, (a, b) => [C[0] + (C[2] - C[0]) * a, C[1] + (C[3] - C[1]) * b], N, 1);
    S.base = p.y - 0.1; pole(S, art.white, [[p.x - N[0] * 0.03, p.y - 0.1, p.z - N[1] * 0.03, 0], [p.x - N[0] * 0.03, p.y + top + 0.04, p.z - N[1] * 0.03, 0]], 0.045, '#7a5a3c', 6); face(w, h, top - h, 0.02, cell);
    const gw = h * 0.42, W = gw * text.length; [...text].forEach((ch, i) => face(gw, h * 0.7, top - h * 0.85, 0.045, art['n' + ch], -W / 2 + gw * (i + 0.5)));
  }
  /** Madalya levhası: direğin tepesinde iki halkalı yuvarlak, altında metresi. */
  function medal(S, p, [, face, rim], m) {
    board(S, p, 0.26 + 0.2 * String(m).length, 0.42, 1.46, art.tahta, m + 'm'); const s = Math.sin(p.yaw), c = Math.cos(p.yaw), N = [-s, -c], W = art.white, u = (W[0] + W[2]) / 2, v = (W[1] + W[3]) / 2; pole(S, W, [[p.x, p.y + 1.45, p.z, 0], [p.x, p.y + 1.7, p.z, 0]], 0.045, '#7a5a3c', 6);
    for (const [R, off, col] of [[0.46, 0.03, rim], [0.37, 0.05, face], [0.22, 0.07, rim], [0.165, 0.09, face]]) cloth(S, 1, 18, (a, b) => { const q = -Math.cos(b * Math.PI * 2) * R * a; return [p.x + c * q + N[0] * off, p.y + 1.98 + Math.sin(b * Math.PI * 2) * R * a, p.z - s * q + N[1] * off, 0]; }, () => [u, v], N, 1, 0, col);
  }
  function build(id, best, time = 0) {
    const q = signs.get(id), T = q?.m.target || {}, key = [best, T.bronze, T.silver, T.gold].join(); if (!q || q.key === key) return; q.key = key; const S = new Soup(), L = q.L;
    for (const M of METAL) { const m = T[M[0]], p = m <= L.len && stand(L, m, 0.5, -1); if (p) medal(S, p, M, m); }
    for (const d of BOARDS) { if (d > L.len + 0.5) continue; const p = stand(L, d); if (!p) continue; if (d) board(S, p, 0.95, 0.52, 1.55, art.tahta, d + 'm'); else board(S, p, 1.25, 0.94, 1.9, art.milteker); }
    if (best >= 3) { S.born = time; const p = stand(L, best, 0.35); if (p) { feather(S, art.white, art.star, p.x, p.y, p.z, p.yaw + Math.PI, { h: 2.7, color: CLOTH.night }); board(S, p, 0.24 + 0.2 * String(best).length, 0.38, 1.0, art.tahta, best + 'm'); } }
    const g = S.geometry(); g.computeBoundingSphere(); if (q.mesh) { q.mesh.geometry.dispose(); q.mesh.geometry = g; } else { q.mesh = add(g, mat, 'mil-tabelalari', true); q.mesh.visible = false; }
  }
  for (const m of miles) build(m.id, 0);
  return { build, update(P) { for (const q of signs.values()) q.mesh.visible = Math.hypot(P.x - q.at.x, P.z - q.at.z) < range + q.L.len / 2; } };
}
