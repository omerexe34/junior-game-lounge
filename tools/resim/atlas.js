// Resimleri atlasa yerleştirir (tarayıcıda çalışır, çağıran tools/resim.mjs). Her resim kat kat büyük boyanır, küçültülür; aradaki boşluğa kenarı taşırılır.
import { ATLAS, YER } from '../../src/world/mural-atlas.js';
import { Tuval, bitir } from './boya.js';
import { KALIP } from './kalip.js';
import { RESIMLER } from './resimler.js';

const KAT = 4, tuval = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, env = { createCanvas: tuval, Path2D, DOMMatrix };
export const adlar = Object.keys(RESIMLER);
export function boya(ad, kat = KAT) { const q = RESIMLER[ad], T = new Tuval(env, q.w, 1000, q.px[1] * kat / 1000, q.tohum); q.f(T, KALIP); return bitir(T, q.bitir).c; }
const yazi = async (c, tur, kalite) => { const b = await new Promise(r => c.toBlob(r, tur, kalite)), a = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s); };
export const tek = ad => yazi(boya(ad), 'image/png');

/** Saydam piksele en yakın boyalı komşunun rengini verir: süzme ve küçük mip, kenara siyah bulaştırmasın. */
function tasir(d, w, h, tur = 8) {
  let dolu = new Uint8Array(w * h); for (let i = 0; i < dolu.length; i++) dolu[i] = d[i * 4 + 3] > 8 ? 1 : 0;
  for (let t = 0; t < tur; t++) { const yeni = dolu.slice(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (dolu[i]) continue; let r = 0, g = 0, b = 0, n = 0; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y ? i - w : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && dolu[j]) { r += d[j * 4]; g += d[j * 4 + 1]; b += d[j * 4 + 2]; n++; } if (n) { d[i * 4] = r / n; d[i * 4 + 1] = g / n; d[i * 4 + 2] = b / n; yeni[i] = 1; } } dolu = yeni; }
}
export async function atlas() {
  const [W, H] = ATLAS, c = tuval(W, H), g = c.getContext('2d'), pay = 6; g.imageSmoothingQuality = 'high';
  for (const ad of adlar) {
    const [x, y, w, h] = YER[ad], k = tuval(w, h), kg = k.getContext('2d'); kg.imageSmoothingQuality = 'high'; kg.drawImage(boya(ad), 0, 0, w, h);
    g.save(); g.beginPath(); g.rect(x - pay, y - pay, w + pay * 2, h + pay * 2); g.clip(); g.imageSmoothingEnabled = false; // boşluk: kenar pikselleri dışa uzar
    for (const [sx, sy, sw, sh, dx, dy, dw, dh] of [[0, 0, 1, h, x - pay, y, pay, h], [w - 1, 0, 1, h, x + w, y, pay, h], [0, 0, w, 1, x, y - pay, w, pay], [0, h - 1, w, 1, x, y + h, w, pay]]) g.drawImage(k, sx, sy, sw, sh, dx, dy, dw, dh); g.restore(); g.drawImage(k, x, y);
  }
  const im = g.getImageData(0, 0, W, H); tasir(im.data, W, H); g.putImageData(im, 0, 0); return yazi(c, 'image/webp', 0.86);
}
