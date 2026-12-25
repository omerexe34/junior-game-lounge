import { Color } from 'three';
const known = new Map(), _c = new Color();
/** Renk ('#fff', 0xffffff, Color) → doğrusal [r, g, b]. Dünyayı kuran kod aynı birkaç yüz rengi on binlerce kez sorar: sonuç saklanır. Dönen dizi ortaktır, DEĞİŞTİRME. */
export function linear(c) {
  let v = known.get(c); if (v) return v; v = _c.set(c).toArray(); if (typeof c === 'string' || typeof c === 'number') known.set(c, v); return v;
}
/** Köşe renginin sıkıştırılmış hâli: doğrusal 0..1.5 → karekök 0..255. */
export const tint8 = v => Math.min(255, Math.round(Math.sqrt(v / 1.5) * 255));
