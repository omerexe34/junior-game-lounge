/** Görünen ten: baş, boyun, eller, kısa kolda kol, şortta bacak. Doku assets/models/ten.webp (kind 3: ten rengiyle çarpılır, 6: olduğu gibi). */
import { bare, elbows } from './diz.js';
const MEAN = [0.80, 0.622, 0.486]; // dokunun ortalama rengi (sRGB): çarpan bununla dengelenir
const tone = hex => { const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v, i) => Math.round(Math.min(1, v / 255 / MEAN[i]) * 255)); return `rgb(${c})`; };
// Başın yalnız görünen yüzü çizilir (bağlama uzayı, m). Tam kaskta açıklığın içi (perçemin uçları alnın üstünden diş diş sarkardı, saç çizilmez), aynalı camda gözler de atılır; açık kaskta, berede ve kepte astarın başa değdiği yerin üstü (alında y 1.715, ensede 1.655).
const face = (x, y, z, m) => m !== 'hair' && z > 0.052 && y < 1.708, alti = (x, y, z) => y < 1.715 - 0.286 * (0.15 - z), blind = (x, y, z, m) => face(x, y, z, m) && !(Math.abs(x) < 0.058 && y > 1.622 && y < 1.672);
export default {
  pack: 'govde', box: null,
  /** dark: gölge kopyası (kaskın içindeki baş gölge düşürmez). */
  parts: (_, g, dark) => { const full = g.helmet.style === 'full', out = [['boyun']]; if (!full || !dark) out.push(['bas', null, !full ? alti : g.goggles.style === 'none' || g.goggles.clear ? face : blind]); if (g.gloves.style === 'none') out.push(['el']); if (g.jersey.sleeve === 'short') out.push(['kol', null, elbows(g) ? bare : null]); if (g.pants.style === 'short') out.push(['bacak', { hard: 'diz', soft: 'dizy' }[g.pads.style] || null]); return out; },
  mats: (look) => ({ skin: { color: tone(look.skin), rough: 0.52, kind: 3 }, eye: { rough: 0.12, coat: 1, kind: 6 }, hair: { rough: 0.5, kind: 6 }, dark: { color: '#1a0d0b', rough: 0.9 } }),
};
