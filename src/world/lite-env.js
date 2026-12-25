import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBFormat, UnsignedInt5999Type } from 'three';
import { fbm2, noise2, sat, smooth } from '../core/math.js';
import { advance, finish } from '../core/slice.js';
import { AT, PK } from './lite-glsl.js';
/**
 * Telefon yolunun yansıma haritası: bütün çevre tek bir sekizyüzlü karede durur (gök ortada, ufuk baklavanın kenarında, yer köşelerde). three'nin PMREM'i yerine
 * geçer: pikselde tek okuma, kat = pürüz × 5. İşlemcide pişer; ekran kartında ne program ister ne çizim. Verisi bellekte kaldığından bağlam kaybolup
 * gelince three onu kendisi yeniden yükler. Güneşin diski haritada yoktur: parıltısı gölgeyle birlikte pikselde hesaplanır (models/lite-model.js).
 */
/**
 * Telefonda three'nin PMREM haritası (scene.environment) da kurulsun mu? Sürücü, bisiklet, dükkân ve dünya onu okumaz; yalnız three'nin hazır malzemesinde kalanlar ister:
 * game/markers.js (simit, konfeti, bez, yer boyası), game/missions-ghost.js (hayalet), main.js (bayrak). Onlar da hafif yola geçince false: environment.js haritayı hiç kurmaz.
 */
export const STOCK_ENV = true;
const TAPS = 16, GOLD = 2.399963, FINE = 64; // FINE: pürüzün 0 olduğu katın boyu; daha büyük haritanın fazladan katları yalnız keskinliktir

/** Kaba kattaki yansıma lobunun açısı (radyan). l: kat; GGX'in açıklığı pürüzün karesiyle büyür. */
const spread = l => Math.SQRT2 * (Math.max(0, l) / 5) ** 2;
/** Doğrusal renk → 32 bitlik ortak üslü sayı (RGB9E5): kırpılmadan, süzülerek okunur. */
function pack(r, g, b) {
  const m = Math.max(r, g, b, 0); if (m < 1e-5) return 0; let e = Math.max(-15, Math.floor(Math.log2(m)) + 1), k = 2 ** (9 - e); if (Math.round(m * k) > 511) { e++; k /= 2; }
  return ((e + 15) << 27 | Math.round(Math.max(b, 0) * k) << 18 | Math.round(Math.max(g, 0) * k) << 9 | Math.round(Math.max(r, 0) * k)) >>> 0;
}

export class EnvMap {
  /** size: ikinin kuvveti, en az 64. */
  constructor(size = FINE) {
    this.size = size; this.bias = Math.log2(size / FINE); this.levels = []; const maps = []; for (let n = size; n >= 2; n >>= 1) { this.levels.push(new Float32Array(n * n * 3)); maps.push({ data: new Uint32Array(n * n), width: n, height: n }); }
    const t = this.texture = new DataTexture(maps[0].data, size, size, RGBFormat, UnsignedInt5999Type); t.internalFormat = 'RGB9_E5'; t.mipmaps = maps; t.generateMipmaps = false; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.needsUpdate = true;
  }
  /** Üreteç (core/slice.js): çevreyi baştan pişirir, doku bitince bir kerede değişir. radiance(x, y, z, c): birim yönden gelen ışık, c'ye yazılır. */
  *bake(radiance) {
    const d = [0, 0, 0], c = [0, 0, 0], { levels: L, size } = this;
    for (let j = 0; j < size; j++) { for (let i = 0; i < size; i++) { toward(i, j, size, d); radiance(d[0], d[1], d[2], c); L[0].set(c, (j * size + i) * 3); } yield; }
    seam(L[0], size);
    for (let l = 1; l < L.length; l++) { const n = size >> l; for (let j = 0; j < n; j++) { this.blur(l, j); if (n > 16 || j === n - 1) yield; } seam(L[l], n); }
    this.texture.mipmaps.forEach(({ data }, l) => { const s = L[l]; for (let i = 0; i < data.length; i++) data[i] = pack(s[i * 3], s[i * 3 + 1], s[i * 3 + 2]); }); this.texture.needsUpdate = true;
  }
  /** l. katın j. satırı: bir ince katın, aradaki açıklık farkı kadar bulandırılmışı. */
  blur(l, j) {
    const s = this.levels[l - 1], o = this.levels[l], n = this.size >> l, m = n * 2, r = l - this.bias, w = Math.sqrt(spread(r) ** 2 - spread(r - 1) ** 2), d = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      let R = 0, G = 0, B = 0, k = 0; const at = (j * n + i) * 3;
      if (w < 0.01) { for (let q = 0; q < 4; q++) { const p = ((j * 2 + (q >> 1)) * m + i * 2 + (q & 1)) * 3; R += s[p]; G += s[p + 1]; B += s[p + 2]; } k = 4; }
      else {
        toward(i, j, n, d); const [x, y, z] = d, flat = Math.abs(y) < 0.9, l1 = flat ? Math.hypot(x, z) : Math.hypot(y, z), tx = flat ? z / l1 : 0, ty = flat ? 0 : z / l1, tz = flat ? -x / l1 : -y / l1, bx = y * tz - z * ty, by = z * tx - x * tz, bz = x * ty - y * tx;
        for (; k < TAPS; k++) { const a = Math.min(3, w * Math.sqrt(-2 * Math.log(1 - (k + 0.5) / TAPS))), f = k * GOLD + i + j * 1.7, sa = Math.sin(a), ca = Math.cos(a), u = Math.cos(f) * sa, v = Math.sin(f) * sa, p = texel(x * ca + tx * u + bx * v, y * ca + ty * u + by * v, z * ca + tz * u + bz * v, m); R += s[p]; G += s[p + 1]; B += s[p + 2]; }
      }
      o[at] = R / k; o[at + 1] = G / k; o[at + 2] = B / k;
    }
  }
  /** Haritadan işlemcide okuma (kat: pürüz × 5): oda ışığı köşelere pişerken metalin yansıması buradan gelir. */
  look(x, y, z, lod, o) {
    const l = Math.min(this.levels.length - 1, Math.max(0, Math.round(lod + this.bias))), n = this.size >> l, s = this.levels[l], h = 1 / (Math.abs(x) + Math.abs(y) + Math.abs(z)); let u = x * h, v = z * h; if (y < 0) { const a = (1 - Math.abs(v)) * (u < 0 ? -1 : 1); v = (1 - Math.abs(u)) * (v < 0 ? -1 : 1); u = a; }
    u = Math.min(n - 1, Math.max(0, (u * 0.5 + 0.5) * n - 0.5)); v = Math.min(n - 1, Math.max(0, (v * 0.5 + 0.5) * n - 0.5)); const i = Math.min(n - 2, u | 0), j = Math.min(n - 2, v | 0), a = u - i, b = v - j, p = (j * n + i) * 3, q = p + n * 3;
    for (let k = 0; k < 3; k++) o[k] = (s[p + k] * (1 - a) + s[p + 3 + k] * a) * (1 - b) + (s[q + k] * (1 - a) + s[q + 3 + k] * a) * b; return o;
  }
  dispose() { this.texture.dispose(); }
}
/** Karedeki noktanın baktığı birim yön. */
function toward(i, j, n, o) {
  let x = (i + 0.5) / n * 2 - 1, z = (j + 0.5) / n * 2 - 1; const y = 1 - Math.abs(x) - Math.abs(z); if (y < 0) { const a = (1 - Math.abs(z)) * (x < 0 ? -1 : 1); z = (1 - Math.abs(x)) * (z < 0 ? -1 : 1); x = a; }
  const l = 1 / Math.hypot(x, y, z); o[0] = x * l; o[1] = y * l; o[2] = z * l;
}
/** Tersi: yöndeki noktanın dizideki yeri. */
function texel(x, y, z, n) {
  const l = 1 / (Math.abs(x) + Math.abs(y) + Math.abs(z)); let u = x * l, v = z * l; if (y < 0) { const a = (1 - Math.abs(v)) * (u < 0 ? -1 : 1); v = (1 - Math.abs(u)) * (v < 0 ? -1 : 1); u = a; }
  return (Math.min(n - 1, (v * 0.5 + 0.5) * n | 0) * n + Math.min(n - 1, (u * 0.5 + 0.5) * n | 0)) * 3;
}
/** Karenin kenarları kendi üstüne katlanır: karşılıklı noktalar eşitlenmezse yer yansımasında ek çizgisi görünür. */
function seam(a, n) {
  const even = (p, q) => { for (let k = 0; k < 3; k++) a[p * 3 + k] = a[q * 3 + k] = (a[p * 3 + k] + a[q * 3 + k]) / 2; };
  for (let k = 0; k < n / 2; k++) { const e = n - 1 - k; even(k, e); even((n - 1) * n + k, (n - 1) * n + e); even(k * n, e * n); even(k * n + n - 1, e * n + n - 1); }
}

// ---------------------------------------------------------------- açık hava
const lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), KEYS = [AT.sun, AT.light, AT.amb, AT.amb + 1, AT.horizon, AT.glow, AT.zenith];
/**
 * Dışarının ışıması, bütünüyle ışık paketinden (lite-glsl.js PK) türer: kimse ayrıca haber vermez. Gök geçişi ekrandakiyle aynıdır; altında kasabanın ve
 * tepelerin çizgisi, güneş alan yüzleri parlak, güneşi arkasına alan yüzleri koyu durur, onun altında güneş görmüş yer vardır. Boya ve metal ancak bu
 * keskin geçişlerle boya ve metal gibi görünür. Gece ufukta sıcak pencere ışıkları.
 */
function outdoors() {
  const row = (i, f = v => v) => [0, 1, 2].map(k => f(PK[i * 4 + k])), Z = row(AT.zenith, lin), H = row(AT.horizon, lin), G = row(AT.glow, lin), S = row(AT.sun), L = row(AT.light), A = row(AT.amb), U = row(AT.amb + 1), night = PK[AT.sun * 4 + 3], glowK = PK[AT.horizon * 4 + 3], day = 1 - night, W = [1.05, 1, 0.93];
  const fl = Math.hypot(S[0], S[2]) || 1, fx = S[0] / fl, fz = S[2] / fl, land = [0.34, 0.31, 0.26].map((a, k) => a * (L[k] * Math.max(S[1], 0) + A[k] + U[k])), wall = [0.42, 0.37, 0.3], roof = [0.17, 0.13, 0.09];
  return (x, y, z, c) => {
    const az = Math.atan2(z, x), h = Math.max(y, 0), e = Math.exp(-3.1 * h), q = e ** 4, side = (x * fx + z * fz) / Math.max(Math.hypot(x, z), 1e-4), g = glowK * (side * 0.5 + 0.5) ** 6 * e * e, mu = Math.max(0, x * S[0] + y * S[1] + z * S[2]);
    const cx = x / (h + 0.25), cz = z / (h + 0.25), cloud = smooth(0.5, 0.72, fbm2(cx * 1.6 + 5, cz * 1.6, 3)) * smooth(0.02, 0.22, y) * 0.6, sky = [0, 0, 0]; let l = 0;
    for (let k = 0; k < 3; k++) { const m = Z[k] + (H[k] - Z[k]) * (0.42 * e + 0.58 * q); sky[k] = m + (G[k] - m) * g; l += sky[k] / 3; }
    const top = 0.03 + 0.13 * noise2(az * 2.4 + 40, 3) + 0.05 * noise2(az * 9 + 40, 8), built = smooth(top + 0.02, top - 0.02, y), down = smooth(0.01, -0.05, y), face = Math.max(0, -side) * Math.max(0.25, 1 - S[1]), tile = noise2(az * 7, 17), under = 1 - 0.35 * smooth(-0.6, -0.95, y);
    const lamp = night * 5 * Math.max(0, noise2(az * 11 + 9, 2) - 0.62) * smooth(0.1, 0.03, Math.abs(y - 0.03));
    for (let k = 0; k < 3; k++) {
      let v = l * W[k] + (sky[k] - l * W[k]) * (0.62 + 0.2 * night); v += (Math.max(l, 0.02) * 1.15 + L[k] * 0.32 - v) * cloud; v = v * 1.1 + day * L[k] * (0.55 * mu ** 8 + 1.6 * mu ** 60);
      const mass = (tile > 0.5 ? wall[k] : roof[k]) * (L[k] * face + (A[k] + U[k] * 0.3)), ground = land[k] * under; v += (mass - v) * built; v += (ground - v) * down; c[k] = Math.max(0, v) + lamp * [1, 0.55, 0.2][k];
    }
  };
}
let sky = null; const seen = new Float32Array(KEYS.length * 4).fill(9), SHIFT = 0.025, JUMP = 0.3;
/** Dünyanın haritası: ilk isteyen kurdurur (masaüstünde hiç kurulmaz), ilk çizimde pişer. */
export const skyMap = () => { if (!sky) { sky = new EnvMap(FINE); sky.job = null; } return sky; };
/** Oyuncu çizilirken çağrılır: ışık gözle görülür değiştiyse haritayı kareden kareye yeniden pişirir; ilk çizimde ve saat birden atlayınca hemen. ms: bu karede harcanabilecek süre. */
export function stepSky(ms = 0.4) {
  if (!sky) return; let d = 0; for (let i = 0; i < KEYS.length; i++) for (let k = 0, r = KEYS[i]; k < 4; k++) if (r !== AT.glow || k < 3) d = Math.max(d, Math.abs(PK[r * 4 + k] - seen[i * 4 + k]));
  if (d > SHIFT && (!sky.job || d > JUMP)) { KEYS.forEach((r, i) => seen.set(PK.subarray(r * 4, r * 4 + 4), i * 4)); sky.job = sky.bake(outdoors()); } if (!sky.job) return;
  if (d > JUMP) { finish(sky.job); sky.job = null; } else if (advance(sky.job, ms)) sky.job = null;
}
