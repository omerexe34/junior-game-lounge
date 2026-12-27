/**
 * Kasabalıların hazır modelleri (assets/halk.bin + assets/halk.webp; yazan: tools/models/halk.py).
 * Kişi başına dört kademe, hepsi aynı halkalardan elle seçilir ve aynı dokuyu okur: yakın ~1980, orta ~710, uzak ~265, en uzak ~160 üçgen. Hayvanda üç kademe vardır, uzaktakinin rengi köşesindedir (rgb: u ve v sütunları renk taşır).
 */
import { SRGBColorSpace, Texture } from 'three';
import { onceTexture } from '../core/release.js';
import { picture } from '../core/crate.js';
import { fromBase64, inflate } from '../models/inflate.js';
import data from '../../assets/halk.bin';
import cover from '../../assets/halk.webp';

let K = null;
/** -> { ad: { boy, piv: Float32Array(39), renk: { yuva: '#hex' }, kad: [{ nv, p, n, uv, a, b, w, slot, dim, gloss, i }] } } */
export function people() {
  if (K) return K; const b = fromBase64(data), n = new DataView(b.buffer, b.byteOffset).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), raw = inflate(b.subarray(4 + n), J.boyut); let o = 0; K = {};
  const wide = n => { const r = new Int16Array(n); for (let k = 0, v = 0; k < n; k++) { const z = raw[o + k] | raw[o + n + k] << 8; v += (z >>> 1) ^ -(z & 1); r[k] = v; } o += 2 * n; return r; }; // zikzak fark, önce alt baytlar
  const byte = n => { const r = new Uint8Array(n); for (let k = 0, v = 0; k < n; k++) r[k] = v = v + raw[o + k] & 255; o += n; return r; };
  for (const { ad, boy, piv, renk, at, kad } of J.kisi) {
    o = at; K[ad] = { boy, renk, piv: Float32Array.from(piv.flat()), kad: kad.map(([nv, ni, rgb]) => {
      const X = [wide(nv), wide(nv), wide(nv)], ox = byte(nv), oy = byte(nv), u = wide(nv), v = wide(nv), bone = byte(nv), w = byte(nv), s = byte(nv), gloss = byte(nv), i = wide(ni), p = new Float32Array(nv * 3), N = new Int8Array(nv * 3);
      for (let k = 0; k < nv; k++) {
        for (let c = 0; c < 3; c++) p[k * 3 + c] = X[c][k] * 3e-4; let x = (ox[k] - 127) / 127, y = (oy[k] - 127) / 127; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const q = x; x = (1 - Math.abs(y)) * (q < 0 ? -1 : 1); y = (1 - Math.abs(q)) * (y < 0 ? -1 : 1); }
        const h = 127 / Math.hypot(x, y, z); N[k * 3] = x * h; N[k * 3 + 1] = y * h; N[k * 3 + 2] = z * h;
      }
      return { nv, p, n: N, u, v, rgb, bone, w, s, gloss, i };
    }) };
  }
  return K;
}

/** Ortak doku. Çözülene kadar boş durur; ready bittiğinde yüklenmeye hazırdır. Düşük ayarda yarı boy. */
export function peopleTexture(level) {
  const t = new Texture(); t.colorSpace = SRGBColorSpace; t.flipY = false; t.anisotropy = level === 'low' ? 1 : 2; t.name = 'halk'; t.ready = Promise.resolve();
  if (typeof createImageBitmap === 'undefined' || typeof document === 'undefined') return t;
  const small = level === 'low' ? { resizeWidth: 1024, resizeHeight: 1024, resizeQuality: 'medium' } : {}, o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  const plain = () => { const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.fillStyle = '#b59a86'; g.fillRect(0, 0, 1, 1); return c; }; // resim açılamazsa kişiler siyah değil düz renk görünür
  t.ready = picture(cover).then(blob => createImageBitmap(blob, { ...o, ...small }).catch(() => createImageBitmap(blob))).catch(e => { console.warn('halk dokusu açılamadı:', e.message); return plain(); }).then(b => { t.image = b; t.needsUpdate = true; }); return onceTexture(t); // çözülmüş resim 16 MB
}
