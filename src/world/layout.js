import { clamp, lerp, smooth, fbm2 } from '../core/math.js';
/** Dünya: +x doğu, -z kuzey (dağ), +z güney (deniz). Metre. Deniz seviyesi y=0. */
export const BOUNDS = { x0: -320, x1: 320, z0: -560, z1: 300 };
/** Bölge sahipliği: her modül yalnızca kendi alanına yapı ve arazi değişikliği koyar. */
export const REGIONS = {
  town: { x0: -150, x1: 135, z0: -135, z1: 200 },     // world/town.js: kasaba, liman, merdivenler
  park: { x0: 150, x1: 300, z0: -125, z1: 45 },       // world/mountain.js: eski taş ocağı bike park
  mountain: { x0: -300, x1: 300, z0: -550, z1: -135 },// world/mountain.js: orman ve downhill parkurları
  olives: { x0: -310, x1: -155, z0: -130, z1: 180 },  // world/mountain.js: zeytinlik, seyrek yol
};
/** Bölgelerin buluştuğu sabit geçiş noktaları (iki tarafın yolu da tam burada, bu yükseklikte bitmeli). */
export const GATES = {
  mountainRoad: { x: 0, z: -135, y: 53, w: 7 },   // kasabanın tepesi <-> dağ servis yolu ve parkur bitişi
  parkRoad: { x: 135, z: -45, y: 38, w: 7 },      // kasaba <-> bike park (park yolu x=135..150 arasını kendisi çizer)
  oliveRoad: { x: -150, z: 30, y: 25, w: 6 },     // kasaba <-> zeytinlik
};
const PROFILE = [[320, -9], [235, -6], [200, -2], [190, 1.2], [180, 2.2], [160, 2.6], [-130, 52], [-190, 62], [-320, 105], [-450, 152], [-500, 166], [-530, 162], [-580, 140]];
/** Doğal arazi yüksekliği (değişiklikler uygulanmadan önce). */
export function baseHeight(x, z) {
  let y = PROFILE[0][1];
  for (let i = 1; i < PROFILE.length; i++) if (z <= PROFILE[i - 1][0]) { const [za, ya] = PROFILE[i - 1], [zb, yb] = PROFILE[i]; y = lerp(ya, yb, clamp((za - z) / (za - zb), 0, 1)); if (z >= zb) break; }
  const m = smooth(-140, -300, z); // dağlık alan ağırlığı
  y -= m * 46 * (x / 320) ** 2;
  const edge = smooth(150, 320, Math.abs(x)) * smooth(195, 120, z);
  y += edge * 10 * (fbm2(x * 0.012 + 5, z * 0.012, 3) - 0.35);
  y += (0.4 + m * 9 + edge * 4) * (fbm2(x * 0.018, z * 0.018, 4) - 0.5) * smooth(195, 150, z);
  return y;
}
