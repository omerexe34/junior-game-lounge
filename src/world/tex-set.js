import { makeLeafCard, makeTexture, makeTufts, makeWater, releaseFields } from './textures.js';
/**
 * Telefon yolunun bütün dokuları tek işte: malzeme katmanları, su, yaprak kartı. three'ye bağımlı değildir; ayrı bir işçide
 * (crew.js) çalışır ki telefonun ana çekirdeği o sırada dünyayı kursun. İşçi açılamazsa aynı işlev ana iş parçacığında çağrılır.
 */
const ROOT = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return Math.sqrt(c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); });

/**
 * Bir katmanı paketler. a, n: makeTexture çıktısı (albedo sRGB, normal). out: RGBA8 hedef dizi, o: başlangıcı.
 * Dönen: { c0, c1: renk ekseninin iki ucu (parlaklık 1 iken karekök uzayında), mean: ortalama parlaklık, avg: ortalama renk (karekök) }
 */
export function packLayer(a, n, out, o = 0) {
  const N = a.length / 4, M = [0, 0, 0]; let top = 0, sum = 0;
  const lum = i => 0.3 * ROOT[a[i]] + 0.59 * ROOT[a[i + 1]] + 0.11 * ROOT[a[i + 2]];
  for (let i = 0; i < N * 4; i += 4) { const l = lum(i); if (l > top) top = l; sum += l; for (let k = 0; k < 3; k++) M[k] += ROOT[a[i + k]]; }
  const mean = M.map(v => v / Math.max(sum, 1e-6)), C = [0, 0, 0, 0, 0, 0]; // parlaklığa bölünmüş ortalama renk ve değişintisi
  for (let i = 0; i < N * 4; i += 28) { // her yedinci nokta eksen için yeter
    const l = lum(i); if (l < 0.02) continue; const x = ROOT[a[i]] / l - mean[0], y = ROOT[a[i + 1]] / l - mean[1], z = ROOT[a[i + 2]] / l - mean[2], w = l * l;
    C[0] += w * x * x; C[1] += w * x * y; C[2] += w * x * z; C[3] += w * y * y; C[4] += w * y * z; C[5] += w * z * z;
  }
  let ax = [1, -0.2, -0.9]; // kuvvet yinelemesi: en uzun eksen
  for (let k = 0; k < 24; k++) { const [x, y, z] = ax, v = [C[0] * x + C[1] * y + C[2] * z, C[1] * x + C[3] * y + C[4] * z, C[2] * x + C[4] * y + C[5] * z], l = Math.hypot(...v); if (l < 1e-9) break; ax = v.map(q => q / l); }
  const hist = new Uint32Array(256), at = i => { const l = lum(i); if (l < 0.02) return 0; return (ROOT[a[i]] / l - mean[0]) * ax[0] + (ROOT[a[i + 1]] / l - mean[1]) * ax[1] + (ROOT[a[i + 2]] / l - mean[2]) * ax[2]; };
  for (let i = 0; i < N * 4; i += 28) hist[Math.max(0, Math.min(255, Math.round(at(i) * 160 + 128)))]++;
  let lo = 0, hi = 255, s = 0; const cut = N / 7 * 0.004; while (lo < 127 && (s += hist[lo]) < cut) lo++; s = 0; while (hi > 128 && (s += hist[hi]) < cut) hi--; // uçtaki tek tük nokta ekseni uzatmasın
  const t0 = (lo - 128.5) / 160, t1 = (hi - 127.5) / 160, kl = 255 / top, kt = 255 / (t1 - t0);
  for (let i = 0, q = o; i < N * 4; i += 4, q += 4) {
    out[q] = Math.min(255, Math.round(lum(i) * kl)); const t = (at(i) - t0) * kt; out[q + 1] = t < 0 ? 0 : t > 255 ? 255 : Math.round(t); out[q + 2] = n[i]; out[q + 3] = n[i + 1];
  }
  return { c0: mean.map((m, k) => (m + ax[k] * t0) * top), c1: mean.map((m, k) => (m + ax[k] * t1) * top), mean: sum / N / top, avg: M.map(v => v / N) };
}

/**
 * names: katman sırası, S: kenar (nokta). Son katman düz beyazdır (boya). Dönen: { S, data, packs: [{ c0, c1, mean, avg, metres }], water, leaf, tuft }.
 * from, to: yalnız [from, to) katmanları (iş iki işçiye bölünürken); boya katmanı, su, yaprak ve ot ikinci yarıdadır.
 */
export function buildTextures({ S, names, from = 0, to = names.length + 1 }) {
  const px = S * S * 4, n = names.length, data = new Uint8Array(px * (to - from)), packs = names.slice(from, to).map((k, i) => { const t = makeTexture(k, S); return { ...packLayer(t.albedo, t.normal, data, i * px), metres: t.metres }; }), out = { S, data, packs };
  if (to > n) { for (let i = (n - from) * px; i < data.length; i += 4) { data[i] = 255; data[i + 2] = data[i + 3] = 128; } out.water = makeWater(256); out.leaf = makeLeafCard(S); out.tuft = makeTufts(128); } releaseFields(); return out;
}
/** Kopyalanmadan aktarılacak tamponlar. */
export const textureBuffers = r => [r.data, r.water?.data, r.leaf?.albedo, r.leaf?.normal, r.tuft?.data].filter(Boolean).map(a => a.buffer);
