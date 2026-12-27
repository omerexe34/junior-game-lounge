import { sat } from '../core/math.js';
import { MUD } from '../models/mud-map.js';
/**
 * Çamur, 0..1. Toprakta sürerken tekerin savurduğuyla birikir, ıslakta çok daha hızlı; kuruyken yalnız ince bir toz tabakası kalır. Yağmur, deniz ve taşta dönen teker onu ağır ağır
 * temizler. x: lastikteki (çabuk dolar, çabuk boşalır), y ve z: bisiklete ve sürücüye sıçrayan. Üçü de yalnız büyüklüktür; yerini gölgelendirici bilir (models/mud-map.js).
 */
const DIRTY = { dirt: 1, trail: 0.85, grass: 0.45, gravel: 0.25, sand: 0.3, rock: 0.15 };
export const wash = () => { MUD.set(0, 0, 0); };
/** v: hız (m/s), touch: teker yerde, wet ve rain: hava (weather.js), keep: çamurluğun geçirdiği pay (0..1; lastiğe etkisi yok). */
export function gather(dt, v, mat, touch, wet, rain, keep = 1) {
  const d = touch ? (DIRTY[mat] || 0) * sat((v - 1.5) / 7) : 0, most = 0.3 + 0.7 * wet, fast = d * (0.25 + 1.75 * wet) * dt;
  if (d) { MUD.x += Math.max(0, Math.min(0.95, most * 1.15) - MUD.x) * Math.min(1, fast * 0.5); MUD.y += Math.max(0, most * 0.85 * keep - MUD.y) * Math.min(1, fast * 0.075); MUD.z += Math.max(0, most * 0.8 * keep - MUD.z) * Math.min(1, fast * 0.05); }
  else if (touch && v > 1) MUD.x *= Math.exp(-dt * v * (0.006 + 0.014 * wet)); // dönen lastik taşta kendini siler
  if (rain > 0) { const k = Math.exp(-dt * rain * (d ? 0.004 : 0.016)); MUD.y *= k; MUD.z *= k; } if (!d && MUD.x + MUD.y + MUD.z < 0.01) wash(); return MUD; // iz kadarı silinir: temiz bisiklet gölgelendiricide bedavadır
}
