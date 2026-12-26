import { clamp, lerp, noise2, sat, smooth } from '../core/math.js';
import { groundTint } from './ground-bake.js';
/**
 * Hatların derisi: hangi köşe hangi renkte, hangi kenarda ot, hangisinde kürekle kesilmiş kil. Ölçü ve çarpışma mountain-mesh.js'tedir, burası yalnız görünüştür.
 * Doku (textures.js trail) binilen çizgiye göre döşenir: u = 0 cilalı orta, ±1 m'den ötesi savrulmuş toprak. Renkler dokunun ortalama rengini çarpar (doğrusal, en çok 1.5).
 *   band: tekerlerin parlattığı orta, side: gevşek omuz, wall: virajın kil duvarı, land: kürekle düzeltilmiş kalkış ve iniş, cut: masanın kesik yanı, top: üstünden uçulan toprak
 */
const LOOK = {
  cam: { band: [1.26, 0.9, 0.7], side: [0.48, 0.28, 0.215], wall: [0.8, 0.45, 0.32], land: [1.44, 1.06, 0.83], cut: [0.56, 0.29, 0.21], top: [0.42, 0.24, 0.18] }, // çam altında kızıl toprak
  sarikiz: { band: [0.5, 0.48, 0.5], side: [0.175, 0.16, 0.165], wall: [0.29, 0.265, 0.27], land: [0.68, 0.65, 0.65], cut: [0.2, 0.175, 0.18], top: [0.15, 0.135, 0.14] }, // kara, nemli orman toprağı
  kaz: { band: [1.5, 1.3, 0.84], side: [0.7, 0.55, 0.32], wall: [1.04, 0.83, 0.48], land: [1.5, 1.38, 0.98], cut: [0.74, 0.57, 0.32], top: [0.54, 0.43, 0.26] }, // sarı kil
  ocak: { band: [1.5, 1.44, 1.32], side: [0.94, 0.93, 0.88], wall: [1.2, 1.14, 1.04], land: [1.5, 1.5, 1.46], cut: [0.92, 0.93, 0.9], top: [0.74, 0.72, 0.68] }, // solgun ocak toprağı
  patika: { band: [1.36, 1.02, 0.74], side: [0.6, 0.43, 0.32], wall: [0.86, 0.6, 0.43], land: [1.45, 1.14, 0.86], cut: [0.62, 0.43, 0.31], top: [0.5, 0.36, 0.27] },
};
export const lookOf = T => LOOK[T.id] || LOOK.ocak;
/** Çarpışmaya girmeyen ot kenarı yalnız çimenli yamaçlarda; ocak çukurunun içindeki hatların ve ikiz slalomun iki yanı topraktır. */
const PITTED = { kucuk: 1, kucuk2: 1, duvar: 1, dropKucuk: 1, dropOrta: 1, dropBuyuk: 1, mega: 1, kontYol: 1, pump: 1 };

/** Binilen çizginin eksenden sapması (m, + sol): virajda duvara tırmanır. */
export function lineU(T, s) { let c = 0; for (let i = -3; i <= 3; i++) { const q = clamp(s + i * 1.7, 0, T.length), k = T.curv(q) * T._flat(q); c -= clamp(k * 11.5, -1, 1) * (4 - Math.abs(i)); } return c / 16 * T.half(s) * 0.3; } // yayılmış ortalama: izler viraja kırılarak değil kıvrılarak girer
/** Bir köşenin rengi ve dokudaki yeri: [r, g, b, u]. */
export function skin(T, p, s, u, hw) {
  const L = lookOf(T), c = lineU(T, s), k = T.curv(s) * T._flat(s), bank = sat(Math.abs(k) * 11.5) * sat(T.berm * 2), j = T.jumpAt(s), a = Math.abs(u - c), n = noise2(s * 0.31 + 5, u * 0.7 + 3) - 0.5, out = bank > 0.02 ? sat((-Math.sign(k) * u) / hw) * bank : 0;
  let band = 1 - smooth(0.42, 1.12, a + n * 0.35), C = mix(L.side, L.wall, smooth(0.15, 0.7, out)), loose = 0, lip = 0;
  if (out > 0) band = Math.max(band, 0) * 0.86;
  if (p.kind === 'table') { loose = 1; C = L.top; band *= 0.12; }
  else if (j) { // kalkış ve iniş: boydan boya düzgün, açık renkli; öbür her şeyden önce onlar görülür
    const up = s <= j.sL ? smooth(j.sL - 3.6, j.sL - 0.8, s) : 0, down = s >= j.sK - 0.01 ? smooth(j.sE + 1, j.sE - 3, s) : 0; lip = Math.max(up, down) * (1 - smooth(hw * 0.82, hw * 0.98, Math.abs(u)));
  }
  C = mix(mix(C, L.band, band), L.land, lip); const v = 1 + n * 0.16 + (noise2(s * 0.09, 7.7) - 0.5) * 0.16;
  return [C[0] * v, C[1] * v, C[2] * v, loose ? 1.9 + u * 0.4 : (u - c) * lerp(1, 0.66, Math.max(bank, lip))];
}
export const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/** Kesik kil yan mı (true), ot mu. Kalkışın ve inişin yanları kürekle kesilmiştir. */
export const isCut = (T, p, s) => { if (PITTED[T.id] || p.kind === 'floor' || p.kind === 'table') return true; const j = T.jumpAt(s); return !!j && s > j.sA + j.La * 0.35 && s < j.sE - 1.5; };
/** Otun şeride sarkması (m): düz bir çizgi değil, dil dil. Virajın dış duvarında kil tepeye kadar çıplaktır. */
export const fringe = (T, s, sg, hw) => (1 - 0.85 * smooth(0.02, 0.09, -sg * T.curv(s) * T._flat(s)) * sat(T.berm * 2)) * Math.min(hw * 0.27, 0.06 + 0.62 * smooth(0.2, 0.8, noise2(s * 0.3 + sg * 31, sg * 9 + s * 0.05)));

let ink = null, from = null;
/** Yamacın otunun rengi (zemin haritasıyla aynı hesap, ground-bake.js): kenardaki ot arazininkiyle birleşir. Masaüstünde ve testte sabit ton. */
export function grassTone(mats, x, z) {
  const g = mats?.ground; if (!g?.macro) return [0.94, 0.98, 0.9]; if (from !== g) { from = g; ink = groundTint(g.layers.map(l => l.avg), g.macro); }
  const o = ink([1, 0, 0, 0, 0, 0, 0, 0], [1, 1, 1], x, z, 60, 0.95, 0, 1), A = g.layers[0].avg, bare = Math.min(0.6, o.share); return [0, 1, 2].map(k => clamp(lerp(o.soft[k], o.hard[k], bare) / (A[k] * A[k]), 0.2, 1.5)); // çıplak leke şevde de sürer
}
