/** Ayrıntı kademelerinin saf hesabı (lod.js): parça genişliği ve genişliğe göre sıralama. Ayrı iş parçacığında da çalışır. */
/** Kademe başlangıç uzaklıkları (m). */
export const STEPS = [0, 14, 30, 55, 90, 140, 210, 310];
/** Piksel karşılığı (radyan): bundan ince görünen parça çizilmez. */
const PIXEL = { low: 0.0068, mid: 0.0021, high: 0.001 };
export const pixelOf = quality => PIXEL[quality?.level] || PIXEL.high;
/** Düşük ayarda 55 m'den ötesi daha da sadedir. */
const COARSE = [1, 1, 1, 1.7, 1.7, 1.7, 1.7, 1.7];

/** Dizinle bağlı parçaların genişliği (alan / köşegen), üçgen başına. Uzun ince çizgi (korkuluk, tel, direk) göze daha uzaktan görünür: stretch kata kadar kalın sayılır. idx: tris*3; pos: xyz dizisi. */
export function triWidths(pos, idx, scale = 1, stretch = 3) {
  let lo = Infinity, hi = -1; for (let i = 0; i < idx.length; i++) { if (idx[i] < lo) lo = idx[i]; if (idx[i] > hi) hi = idx[i]; } if (hi < 0) return [];
  const n = hi - lo + 1, up = new Int32Array(n), find = a => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }; for (let i = 0; i < n; i++) up[i] = i;
  for (let i = 0; i < idx.length; i += 3) { const a = find(idx[i] - lo), b = find(idx[i + 1] - lo); if (a !== b) up[b] = a; const c = find(idx[i + 2] - lo), d = find(idx[i] - lo); if (c !== d) up[c] = d; }
  const area = new Float64Array(n), box = new Float32Array(n * 6); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { box[i * 6 + k] = 1e9; box[i * 6 + k + 3] = -1e9; }
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, r = find(idx[i] - lo), ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    area[r] += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    for (let j = 0; j < 3; j++) { const q = j ? j > 1 ? c : b : a; for (let k = 0, o = r * 6; k < 3; k++, o++) { const v = pos[q + k]; if (v < box[o]) box[o] = v; if (v > box[o + 3]) box[o + 3] = v; } }
  }
  const out = new Array(idx.length / 3); for (let i = 0; i < out.length; i++) { const r = find(idx[i * 3] - lo), d = Math.hypot(box[r * 6 + 3] - box[r * 6], box[r * 6 + 4] - box[r * 6 + 1], box[r * 6 + 5] - box[r * 6 + 2]); out[i] = d > 1e-6 ? area[r] / d * scale * Math.min(stretch, Math.max(1, d / 0.6)) : 0; }
  return out;
}
/** Üçgenleri kademelere göre sıralar. Dönen: { index (tipli dizi), counts[kademe] }; counts dizin sayısıdır. px: pixelOf(quality). grow: kademe başına eşik çarpanı (azalmamalı). */
export function sortByWidth(idx, w, vertexCount, px, grow = px > 0.004 ? COARSE : null) {
  const K = STEPS.length, n = w.length, cls = new Uint8Array(n), size = new Uint32Array(K + 1); // sınıf: üçgenin hâlâ çizildiği en uzak kademe
  for (let i = 0; i < n; i++) { let c = K - 1; while (c > 0 && w[i] < STEPS[c] * px * (grow ? grow[c] : 1)) c--; cls[i] = c; size[c]++; }
  const at = new Uint32Array(K), counts = new Array(K); let s = 0; for (let c = K - 1; c >= 0; c--) { at[c] = s; s += size[c]; counts[c] = s * 3; }
  const index = new (vertexCount > 65535 ? Uint32Array : Uint16Array)(n * 3); for (let i = 0; i < n; i++) { const o = at[cls[i]]++ * 3; index[o] = idx[i * 3]; index[o + 1] = idx[i * 3 + 1]; index[o + 2] = idx[i * 3 + 2]; }
  return { index, counts };
}
