import { LEVEL, LINES, STAIRS } from './town-plan.js';
import { TRANSFERS } from './town-data.js';
/**
 * Sokağın üstü: hat boyunca her birkaç saniyede bir baş üstünden bir şey geçer ve her mahallenin kendi işi vardır. Upper Town'da çamaşır, Lantern Hill'de gece yanan kâğıt fenerler,
 * Old Town'da ampul dizili sarmaşık, Clock Square'de kuleden açılan flama yelpazesi, çarşıda açık şemsiyelerden tavan. İp gerçek duvara bağlanır; duvar yoksa boyalı direğe.
 * Hiçbir ip sürülen zemine 4.6 m'den, bir uçuşun üstüne 2.4 m'den fazla yaklaşmaz; yaklaşacak olan hiç gerilmez.
 */
const ACIK = 4.6, UCUS = 2.4, G = 12;
export const FENER = ['#ffb21c', '#e8402c', '#ff7a3c', '#f6efe0', '#12b0a6', '#e8508c'], SEMSIYE = ['#e8402c', '#ffb21c', '#1f8fd6', '#f6efe0', '#e8508c', '#12a08c', '#ff7a1a', '#7a52c7'];
/** Transferlerin en hızlı uçuşu: (x, z)'nin üstünde sürücünün başı en çok nerede (yoksa -Infinity). */
const flights = TRANSFERS.map(t => { const yaw = t.yaw || 0, v = t.v * 1.35, a = t.kicker ? Math.atan(1.5 * t.kicker.h / t.kicker.d) : 0; return { x: t.at[0], z: t.at[1], s: Math.sin(yaw), c: Math.cos(yaw), y: t.y + (t.kicker?.h || 0), vx: v * Math.cos(a), vy: v * Math.sin(a) + (t.hop ? 3 : 0), far: Math.hypot(t.to.x - t.at[0], t.to.z - t.at[1]) + (t.to.d || 4) }; });
export const flightTop = (x, z) => { let top = -Infinity; for (const f of flights) { const dx = x - f.x, dz = z - f.z, u = dx * f.s + dz * f.c, w = dx * f.c - dz * f.s; if (u < -4 || u > f.far || Math.abs(w) > 2.4) continue; const t = Math.max(0, u) / f.vx; top = Math.max(top, f.y + f.vy * t - G / 2 * t * t); } return top; };

export function overhead({ ground, kit, quality }, houses) {
  const top = h => h.top ?? h.y + h.floors * 3; let tohum = 0;
  /** İpin altı boş mu? drop: asılanın sarkması. */
  const bos = ([ax, ay, az], [bx, by, bz], sag, drop) => { for (let i = 1; i < 16; i++) { const t = i / 16, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = ay + (by - ay) * t - sag * 4 * t * (1 - t) - drop; if (y < flightTop(x, z) + UCUS || y < ground.height(x, z, Math.min(ay, by) - 0.6) + ACIK || houses.some(h => Math.abs(h.x - x) < h.w / 2 - 0.05 && Math.abs(h.z - z) < h.d / 2 - 0.05 && y > h.y && y < top(h) + 0.5)) return false; } return true; };
  const AS = {
    camasir: (from, to, sag) => kit.laundry({ from, to, sag, seed: ++tohum }), flama: (from, to, sag) => kit.bunting({ from, to, sag, light: true }), fener: (from, to, sag) => kit.lanterns({ from, to, sag, gap: 1.75, colors: FENER, seed: ++tohum }),
    semsiye: (from, to, sag) => kit.umbrellas({ from, to, sag, gap: 1.62, colors: SEMSIYE, seed: ++tohum }), sarmasik: (from, to, sag) => kit.garland({ from, to, sag, seed: ++tohum }),
  }, SARK = { camasir: 1.1, flama: 0.35, fener: 0.8, semsiye: 0.8, sarmasik: 0.45 };
  const ger = (tur, from, to, sag) => { const L = Math.hypot(to[0] - from[0], to[2] - from[2]); sag ??= L * 0.045; if (L < 3 || L > 34 || !bos(from, to, sag, SARK[tur])) return false; AS[tur](from, to, sag); return true; };
  /** (x, z, y)'ye bakan yan duvar: e yönündeki en yakın evin yüzü. */
  const duvar = (x, z, y, e, far = 13) => { let en = null, uz = far; for (const h of houses) { if (h.side || Math.abs(h.z - z) > h.d / 2 - 0.25 || y < h.y + 2.2 || y > top(h) - 0.25) continue; const q = (h.x - x) * e - h.w / 2; if (q > 0.2 && q < uz) { uz = q; en = x + e * q; } } return en; };
  /** Merdivenin bir yanından öbürüne: başından dz ötede, üst sokaktan up yukarıda. */
  const karsi = (tur, id, dz, up, eg = 0) => { const s = STAIRS.find(q => q.id === id); if (!s) return false; const x = s.x + (s.twin ? 2.7 : 0), z = s.z + dz, y = s.y + up; for (const k of [0, -0.4, -0.8, 0.5]) { const a = duvar(x, z, y + k, -1, 16), b = duvar(x, z + eg, y + k, 1, 16); if (a !== null && b !== null && ger(tur, [a + 0.03, y + k, z], [b - 0.03, y + k + 0.15, z + eg])) return true; } return false; };
  /** Sokağın üstünden çapraz: üst merdivenin ayağındaki alt evin yüzünden, aşağıdaki merdivenin başındaki üst evin yüzüne. e: hangi yandan başlar. */
  const capraz = (tur, ust, alt, e, up = 5.4) => { const a = STAIRS.find(q => q.id === ust), b = STAIRS.find(q => q.id === alt), y = a.yb + up, yakin = (test, sec) => houses.filter(h => !h.side && Math.abs(h.y - a.yb) < 0.6 && top(h) > y + 0.2 && test(h)).sort(sec)[0]; const N = yakin(h => !h.on && (h.x - a.x) * e > 0 && Math.abs(h.x - a.x) < 26 && Math.abs(h.z + h.d / 2 - a.bottom.z) < 9, (p, q) => Math.abs(p.x - a.x) - Math.abs(q.x - a.x)), T = yakin(h => h.on && (h.x - b.x) * e < 0 && Math.abs(h.x - b.x) < 26 && Math.abs(h.z - h.d / 2 - b.z) < 2.5, (p, q) => Math.abs(p.x - b.x) - Math.abs(q.x - b.x)); return !!N && !!T && ger(tur, [N.x - e * (N.w / 2 - 0.7), y, N.z + N.d / 2 + 0.03], [T.x + e * (T.w / 2 - 0.7), y - 0.1, T.z - T.d / 2 - 0.03]); };
  const direk = (x, z, k, h, renk) => { const y = LEVEL[k]; kit.mast({ x, y, z, h, color: renk }); return y + h - 0.15; };

  // Upper Town: çamaşır
  karsi('camasir', 'c9', 1.7, 5.3); karsi('camasir', 'c9', 5.6, 4.9, 0.5); capraz('flama', 'c10', 'c9', 1); karsi('camasir', 'c8', 2, 5.4); capraz('camasir', 'c9', 'c8', -1, 5.6);
  // Lantern Hill: fenerler, sokağın ve basamakların üstünde
  karsi('fener', 'c8', 6.4, 5.2); capraz('fener', 'c8', 'c7', 1); karsi('fener', 'c7', 1.4, 5.4); karsi('fener', 'c7', 4, 5.1, 0.6); karsi('fener', 'c7', 6.6, 5); capraz('fener', 'c7', 'c6', 1); capraz('fener', 'c7', 'c6', -1, 5.2); karsi('fener', 'c6', 2, 5.3); karsi('fener', 'c6', 5.4, 5.1);
  for (const id of ['z8a', 'z7a']) { karsi('fener', id, 1.6, 5.3); karsi('fener', id, 4.6, 5.1); }
  // Bulvar: iri flamalar
  karsi('flama', 'c5', 1.6, 6); karsi('flama', 'c5', 5, 5.6, 0.8); capraz('flama', 'c6', 'c5', -1, 6.4);
  // Old Town: ampullü sarmaşık
  karsi('sarmasik', 'c4', 1.5, 5.2); karsi('sarmasik', 'c4', 4.6, 5); capraz('sarmasik', 'c5', 'c4', 1, 5.3); capraz('sarmasik', 'c4', 'c3', -1, 5.3); karsi('sarmasik', 'z4a', 1.8, 5.1); karsi('sarmasik', 'z6a', 1.8, 5.1);
  // Öteki hatlar
  for (const [t, id, dz, up] of [['camasir', 'o9', 2, 5.4], ['camasir', 'o9', 6, 5.2], ['fener', 'o7', 2, 5.2], ['fener', 'o7', 5, 5], ['flama', 'o5', 2, 5.4], ['camasir', 'e9', 1.8, 5.5], ['camasir', 'e9', 6.4, 5.2], ['fener', 'e7', 1.6, 5.3], ['fener', 'e7', 4.4, 5.1], ['flama', 'e2', 1.8, 5.6], ['flama', 'e2', 5, 5.2]]) karsi(t, id, dz, up);
  // Çarşı: Cascade'in geçtiği sokağın üstü açık şemsiyelerle örtülü
  { const k = 1, z0 = 128.9, z1 = 134.9, X = 15.4, up = 7.1; for (const e of [1, -1]) for (const z of [z0 - 0.4, z1 + 0.4]) direk(e * X, z, k, up, '#e8701c'); for (const e of [1, -1]) kit.cable({ from: [e * X, LEVEL[k] + up - 0.15, z0 - 0.4], to: [e * X, LEVEL[k] + up - 0.15, z1 + 0.4], sag: 0.05 }); const n = quality?.level === 'low' ? 3 : 4; for (let i = 0; i < n; i++) { const z = z0 + (z1 - z0) * i / (n - 1); ger('semsiye', [-X, LEVEL[k] + up - 0.15, z], [X, LEVEL[k] + up - 0.15, z], 0.75); } ground.addShade({ x: 0, z: (z0 + z1) / 2, w: 2 * X, d: z1 - z0 + 1, y0: LEVEL[k] + up - 1.7, y1: LEVEL[k] + up + 0.2, yaw: 0 }); }
  // Clock Square: kuleden yelpaze
  { const T = [13.5, LEVEL[2] + 10.4, 107.5]; for (const [x, z, h] of [[-7.6, 97.2, 7], [-21.6, 103, 7], [-21, 112.6, 6.6], [27.4, 101, 6.6], [28, 112.4, 6.6]]) { const w = duvar(x + 0.4, z, LEVEL[2] + h - 0.4, -1, 1.2), y = w === null ? direk(x, z, 2, h, '#d9477a') : LEVEL[2] + h - 0.4, a = Math.atan2(x - T[0], z - T[2]); ger('flama', [T[0] + Math.sin(a) * 1.9, T[1], T[2] + Math.cos(a) * 1.9], [w ?? x, y, z], 0.9); } }
}
