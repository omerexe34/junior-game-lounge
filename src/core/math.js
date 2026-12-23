export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const sat = v => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Kare hızından bağımsız yaklaşma: k = saniyedeki yaklaşma hızı. */
export const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
/** Açıyı (-PI, PI] aralığına indirger. */
export const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const dampAngle = (a, b, k, dt) => a + wrap(b - a) * (1 - Math.exp(-k * dt));
/** Tohumlu rastgele üreteç (mulberry32). Dünya üretiminde Math.random KULLANMA. */
export function rng(seed = 1) {
  let s = seed >>> 0;
  const f = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (a, b) => a + (b - a) * f();
  f.int = (a, b) => Math.floor(f.range(a, b + 1));
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  f.chance = p => f() < p;
  return f;
}
const hash2 = (x, z) => { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Pürüzsüz değer gürültüsü, 0..1 */
export function noise2(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), u = x - xi, v = z - zi;
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return lerp(lerp(hash2(xi, zi), hash2(xi + 1, zi), a), lerp(hash2(xi, zi + 1), hash2(xi + 1, zi + 1), a), b);
}
export function fbm2(x, z, oct = 4) { let s = 0, a = 0.5, n = 0; for (let i = 0; i < oct; i++) { s += a * noise2(x, z); n += a; x = x * 2.03 + 17.1; z = z * 2.03 - 9.7; a *= 0.5; } return s / n; }
/**
 * Izgara köşesinde yüksekliğin bir eksendeki farkı (önceki - sonraki; b köşenin kendisi). Bir yanı dümdüz, öbür yanı set olan köşede yalnız düz yan sayılır:
 * ortalaması alınsa terasın kenarındaki ve duvar dibindeki son kare yokuş gibi aydınlanırdı.
 */
export const ledge = (a, b, c) => { const p = a - b, q = b - c; return Math.abs(q) > 0.5 && Math.abs(p) < 0.05 ? p * 2 : Math.abs(p) > 0.5 && Math.abs(q) < 0.05 ? q * 2 : p + q; };
