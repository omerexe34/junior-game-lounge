import { clamp, lerp, sat, smooth } from '../core/math.js';

/**
 * Garajın beceri gözünde sürücü bisikletin üstünde o işi yapar (showroom.js çizer, garaj 'beceri-<id>' diye odaklanır). Oyunun kendi duruşlarıdır (models/rider-pose.js); burası yalnız yolu verir.
 * a: burnun açısı (rad), y: iki tekerin platformdan yüksekliği (m), k: hareketin payı. Tek tekerde arka, stoppie'de ön lastik platformdan ayrılmaz.
 * Zıplayanlar aynı döngüdür: çömelir, patlar, uçar, iner; beceriye göre boyu, burnu ve inişin çöküşü değişir. Hareketi azaltan telefonda tepedeki an durur.
 */
const JUMP = { hop: { t: 0.62, h: 0.42, a: [0.3, 0.02], every: 2.1 }, transfer: { t: 0.95, h: 0.66, a: [0.22, -0.34], every: 2.6 }, tricks: { t: 0.95, h: 0.74, a: [0.16, -0.04], every: 2.6 }, landing: { t: 0.72, h: 0.62, a: [0.06, -0.02], every: 2.4 } }, WIND = 0.42; // t: uçuş, h: boy, a: kalkışta ve inişten önce burun, every: döngü (sn); WIND: çömeliş (sn)
export const SHOWN = ['wheelie', 'stoppie', ...Object.keys(JUMP)];

/** t: gösterinin başından beri (sn). o: her karede aynı nesne. */
export function skillShow(id, t, still, o) {
  o.a = o.y = o.vy = o.crouch = o.manual = o.nose = o.table = o.k = 0; o.air = false; o.airT = 0; o.left = 9; o.comp = 0.04; o.lift = 9; o.hits = 0; o.roll = 0; const J = JUMP[id];
  if (!J) {
    const up = still ? 1 : smooth(0.15, 0.85, t), w = still ? 0 : 0.035 * Math.sin(t * 2.1) + 0.02 * Math.sin(t * 3.7 + 1);
    if (id === 'stoppie') { o.nose = up; o.a = -(0.66 + w) * up; o.crouch = 0; } else { o.manual = up; o.a = (0.78 + w) * up; o.roll = still ? 0 : 0.03 * Math.sin(t * 1.6) * up; } return o;
  }
  const u = still ? WIND + J.t * 0.5 : t % J.every, f = (u - WIND) / J.t, since = u - WIND - J.t; o.hits = still ? 0 : Math.floor(t / J.every) + (since >= 0 ? 1 : 0);
  if (f < 0) { o.crouch = 0.9 * smooth(0, WIND * 0.7, u); o.comp = lerp(0.04, 0.5, o.crouch); }
  else if (f < 1) { o.air = true; o.airT = f * J.t; o.left = J.t - o.airT; o.lift = o.airT; o.y = 4 * J.h * f * (1 - f); o.vy = 4 * J.h * (1 - 2 * f) / J.t; o.a = lerp(J.a[0] * smooth(0, 0.18, f), J.a[1], smooth(0.2, 0.8, f)) * smooth(1, 0.93, f); o.comp = 0; if (id === 'tricks') o.k = smooth(0.08, 0.42, f) * smooth(0.96, 0.66, f); }
  else { const deep = id === 'landing' ? 1 : 0.55; o.comp = lerp(0.04, 0.85 * deep, Math.max(0, 1 - since / 0.4) * sat(since / 0.05)); o.crouch = 0.5 * deep * clamp(1 - since / 0.5, 0, 1); }
  return o;
}
