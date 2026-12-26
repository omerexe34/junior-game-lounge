import { cloth, feather, pole, Soup } from './cloth.js';
import { CLOTH } from './markers-art.js';
import { STEP } from './mile.js';

const BOARDS = [0, 50, 100, 150], SIDE = 0.95; // m: tabelası olan çizgiler (0: başlangıç); tabelanın yolun kenarına uzaklığı
/**
 * Tek teker yolunun işaretleri. Yerde (paint: markers.js decal'i, ortak boya çizimi): başlangıçta damalı çizgi ve gerisinde tek teker resmi, sonra her on metrede çizgi ve sayı (sağda: solda bisikletin gölgesinde kalır).
 * Yanda: başlangıcın ve her elli metrenin tahta tabelası; en iyi derecenin düştüğü yerde bayrak ile metresi. Yol başına tek ağ, uzaktayken çizilmez.
 */
export function createMileMarks({ miles, paint, cells, art, clear, add, mat, range }) {
  const signs = new Map();
  for (const m of miles) {
    const L = m.lane, put = (d, u, w, l, cell) => paint({ ...L.at(d, u) }, w, l, cell); put(0.3, 0, L.w, 1, cells.start); put(-3.6, 0, 2.3, 3.4, cells.teker);
    for (let d = STEP; d <= L.len + 0.5; d += STEP) { put(d, 0, L.w, 0.26, cells.cizgi); put(d + 1.7, 0.45 - L.w / 2, 1.7, 2.5, cells['m' + d]); }
    signs.set(m.id, { L, mesh: null, best: -1, at: L.at(L.len / 2) });
  }
  /** Tabelanın durabileceği yan: solda yer yoksa sağ. */
  const stand = (L, d, out = SIDE) => { for (const o of [out, out + 0.7]) for (const m of [1, -1]) { const p = L.at(d, m * (L.w / 2 + o)); const y = clear(p); if (y !== null) return { ...p, y }; } return null; };
  function board(S, p, w, h, top, cell, text = '') {
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw), N = [-s, -c], face = (w, h, up, off, C, x0 = 0) => cloth(S, 1, 1, (a, b) => { const q = w / 2 - w * a - x0; return [p.x + c * q + N[0] * off, p.y + up + h * b, p.z - s * q + N[1] * off, 0]; }, (a, b) => [C[0] + (C[2] - C[0]) * a, C[1] + (C[3] - C[1]) * b], N, 1);
    S.base = p.y - 0.1; pole(S, art.white, [[p.x - N[0] * 0.03, p.y - 0.1, p.z - N[1] * 0.03, 0], [p.x - N[0] * 0.03, p.y + top + 0.04, p.z - N[1] * 0.03, 0]], 0.045, '#7a5a3c', 6); face(w, h, top - h, 0.02, cell);
    const gw = h * 0.42, W = gw * text.length; [...text].forEach((ch, i) => face(gw, h * 0.7, top - h * 0.85, 0.045, art['n' + ch], -W / 2 + gw * (i + 0.5)));
  }
  function build(id, best, time = 0) {
    const q = signs.get(id); if (!q || q.best === best) return; q.best = best; const S = new Soup(), L = q.L;
    for (const d of BOARDS) { if (d > L.len + 0.5) continue; const p = stand(L, d); if (!p) continue; if (d) board(S, p, 0.95, 0.52, 1.55, art.tahta, d + 'm'); else board(S, p, 1.25, 0.94, 1.9, art.milteker); }
    if (best >= 3) { S.born = time; const p = stand(L, best, 0.35); if (p) { feather(S, art.white, art.star, p.x, p.y, p.z, p.yaw + Math.PI, { h: 2.7, color: CLOTH.night }); board(S, p, 0.24 + 0.2 * String(best).length, 0.38, 1.0, art.tahta, best + 'm'); } }
    const g = S.geometry(); g.computeBoundingSphere(); if (q.mesh) { q.mesh.geometry.dispose(); q.mesh.geometry = g; } else { q.mesh = add(g, mat, 'mil-tabelalari', true); q.mesh.visible = false; }
  }
  for (const m of miles) build(m.id, 0);
  return { build, update(P) { for (const q of signs.values()) q.mesh.visible = Math.hypot(P.x - q.at.x, P.z - q.at.z) < range + q.L.len / 2; } };
}
