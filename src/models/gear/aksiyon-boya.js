/** Aksiyon kameralarının resmi: öndeki ad, mercek kaplaması, merceğin çevresindeki yazı, yanan ekranlar, yan yazılar. Kareler ve ölçüler aksiyon-cihaz.js'te. Birim milimetre ya da karenin 1/128'i. */
import { dark, light, lum, word } from './boya.js';
import { KALIP, KARE, olcek } from './aksiyon-cihaz.js';

/** Kareyi açar: içeride orta (0, 0), birim piksel karesi; w, h verilirse birim milimetredir (y aşağı). */
function kare(c, S, ad, f, w, h) { const [x, y, a, b] = KARE[ad]; c.save(); c.scale(S, S); c.beginPath(); c.rect(x, y, a, b); c.clip(); c.translate(x + a / 2, y + b / 2); if (w) { const s = olcek(ad, w, h); c.scale(s, s); } f(a, b); c.restore(); }
/** Çember boyunca yazı; a0: ortasının açısı (0 üst). */
function cember(c, s, r, a0, h, fill, set = 'text') { const adim = h * 0.98 / Math.abs(r), n = s.length; [...s].forEach((q, i) => { if (q === ' ') return; c.save(); c.rotate(a0 + (i - (n - 1) / 2) * adim * Math.sign(r)); word(c, q, 0, -r, h, { fill, set, sx: 1 }); c.restore(); }); }
const daire = (c, x, y, r, f) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };

/** Kaplamalı ön mercek: yeşil, mor ve kehribar yansımalar; ortada karanlık diyafram. */
function kaplama(c, R, kure) {
  daire(c, 0, 0, R * 1.05, '#05060a'); const g = c.createRadialGradient(0, 0, 0, 0, 0, R); (kure ? [[0, '#020308'], [0.34, '#04060d'], [0.52, '#0b1430'], [0.7, '#1b2f66'], [0.84, '#2a2358'], [0.95, '#0b0d1a'], [1, '#040509']] : [[0, '#010205'], [0.3, '#03050b'], [0.36, '#16224a'], [0.44, '#0a1026'], [0.62, '#141a3c'], [0.74, '#2b1f52'], [0.86, '#0d1130'], [1, '#05060c']]).forEach(([t, k]) => g.addColorStop(t, k)); daire(c, 0, 0, R, g);
  const hilal = (r, w, a0, a1, renk) => { c.strokeStyle = renk; c.lineWidth = R * w; c.lineCap = 'round'; c.beginPath(); c.arc(0, 0, R * r, a0, a1); c.stroke(); };
  hilal(0.80, 0.10, 3.5, 4.7, 'rgba(92,120,255,.55)'); hilal(0.66, 0.07, 3.7, 4.5, 'rgba(190,90,230,.5)'); hilal(0.72, 0.08, 0.5, 1.4, 'rgba(64,220,170,.34)'); hilal(0.54, 0.04, 0.7, 1.3, 'rgba(255,170,80,.4)');
  c.save(); c.rotate(-0.75); c.fillStyle = 'rgba(225,235,255,.88)'; c.beginPath(); c.ellipse(0, -R * 0.60, R * 0.20, R * 0.075, 0, 0, 7); c.fill(); c.restore(); daire(c, R * 0.30, R * 0.34, R * 0.055, 'rgba(170,235,215,.6)');
}
/** Ekrandaki canlı görüntü: patika, gidon ve tepeler; üstünde kaydın göstergeleri. w, h mm. */
function goruntu(c, w, h, i, genis) {
  const W = w / 2, H = h / 2, B = 1.3, x0 = -W + B, y0 = -H + B, a = w - 2 * B, b = h - 2 * B; c.fillStyle = '#040506'; c.fillRect(-W - 2, -H - 2, w + 4, h + 4); c.save(); c.beginPath(); c.roundRect(x0, y0, a, b, 1.6); c.clip();
  const g = c.createLinearGradient(0, y0, 0, y0 + b); [[0, '#3f8fe0'], [0.36, '#bfe0f4'], [0.42, '#e9efe6'], [0.44, '#6f9a4a'], [1, '#3b5a2a']].forEach(([t, k]) => g.addColorStop(t, k)); c.fillStyle = g; c.fillRect(x0, y0, a, b); const u = y0 + b * 0.42;
  c.fillStyle = '#5b7f9b'; c.beginPath(); c.moveTo(x0, u); for (const [p, q] of [[0.12, 0.10], [0.24, 0.05], [0.38, 0.17], [0.52, 0.07], [0.68, 0.14], [0.84, 0.04], [1, 0.12]]) c.lineTo(x0 + a * p, u - b * q); c.lineTo(x0 + a, u + 1); c.fill();
  for (const [p, q, r] of [[0.06, 0.30, 0.10], [0.20, 0.12, 0.06], [0.90, 0.32, 0.12], [0.76, 0.12, 0.06]]) { c.fillStyle = '#254a22'; c.beginPath(); c.moveTo(x0 + a * (p - r), u + b * 0.08); c.lineTo(x0 + a * p, u - b * q); c.lineTo(x0 + a * (p + r), u + b * 0.08); c.fill(); }
  c.fillStyle = '#c9a878'; c.beginPath(); c.moveTo(-a * 0.02, u); c.lineTo(a * 0.03, u); c.lineTo(a * 0.36, y0 + b); c.lineTo(-a * 0.36, y0 + b); c.fill(); c.strokeStyle = '#15171a'; c.lineWidth = b * 0.06; c.lineCap = 'round'; c.beginPath(); c.moveTo(-a * 0.40, y0 + b * 0.86); c.quadraticCurveTo(-a * 0.16, y0 + b * 0.76, 0, y0 + b * 0.80); c.quadraticCurveTo(a * 0.16, y0 + b * 0.76, a * 0.40, y0 + b * 0.86); c.stroke(); for (const s of [-1, 1]) daire(c, s * a * 0.33, y0 + b * 0.83, b * 0.065, '#c23a2a');
  c.fillStyle = 'rgba(0,0,0,.42)'; c.fillRect(x0, y0, a, b * 0.17); const t = b * 0.088; daire(c, x0 + t * 1.5, y0 + b * 0.085, t * 0.55, '#ff2a2a'); word(c, '02.14', x0 + t * 4.3, y0 + b * 0.085, t, { fill: '#ffffff', set: 'text' }); c.strokeStyle = '#ffffff'; c.lineWidth = t * 0.18; c.strokeRect(x0 + a - t * 3.2, y0 + b * 0.085 - t * 0.5, t * 1.9, t); c.fillStyle = '#58dc6c'; c.fillRect(x0 + a - t * 3.0, y0 + b * 0.085 - t * 0.3, t * 1.2, t * 0.6);
  c.fillStyle = 'rgba(0,0,0,.42)'; c.beginPath(); c.roundRect(-a * 0.24, y0 + b * 0.875, a * 0.48, b * 0.11, b * 0.05); c.fill(); word(c, genis ? '4K 60  WIDE' : '4K 60', 0, y0 + b * 0.93, t * 0.92, { fill: '#ffffff', set: 'text', max: a * 0.42 }); c.restore();
}
/** Yalnız bilgi yazan küçük ekran. */
function bilgi(c, w, h) { c.fillStyle = '#040506'; c.fillRect(-w, -h, w * 2, h * 2); daire(c, -w * 0.27, -h * 0.25, h * 0.055, '#ff2a2a'); word(c, '02.14', w * 0.08, -h * 0.25, h * 0.13, { fill: '#ffffff', set: 'text' }); word(c, '8K', 0, h * 0.02, h * 0.21, { fill: '#ffffff' }); word(c, '30 WIDE', 0, h * 0.21, h * 0.085, { fill: '#aeb4bc', set: 'text' }); c.fillStyle = '#3a3e45'; c.fillRect(-w * 0.28, h * 0.32, w * 0.56, h * 0.035); c.fillStyle = '#58dc6c'; c.fillRect(-w * 0.28, h * 0.32, w * 0.40, h * 0.035); }

/** c: kameranın karesi, W x H piksel (2'ye 1). Geniş tuval vitrindir: orada nervürler gerçektir, dar tuvalde çizilir. */
export function boya(c, i, W) {
  const S = W / 512, K = KALIP[i.model], [bw, bh, bd] = K.b, l = K.lens, vitrin = W > 900, ink = i.ink, G = i.colors[0], iz = lum(G) > 0.4 ? 0.30 : 0.55;
  kare(c, S, 'on', () => {
    for (const [x0, y0, x1, y1] of K.nerv || []) if (vitrin) { c.fillStyle = `rgba(0,0,0,${iz * 0.5})`; c.fillRect(x0, -y1, x1 - x0, y1 - y0); } else { c.fillStyle = `rgba(0,0,0,${iz})`; const n = K.dik ? 2.05 : K.b[1] > 100 ? 2.3 : 1.5; if (K.dik) for (let x = x0; x < x1; x += n) c.fillRect(x, -y1, n * 0.42, y1 - y0); else for (let y = y0; y < y1; y += n) c.fillRect(x0, -y, x1 - x0, n * 0.42); }
    const [ax, ay, aw, ah] = K.ad; if (K.nerv?.some(([x0, y0, x1, y1]) => ax > x0 && ax < x1 && ay > y0 && ay < y1)) { c.fillStyle = i.colors[1]; c.beginPath(); c.roundRect(ax - aw / 2 - 1.9, -ay - ah / 2 - 1.6, aw + 3.8, ah + 3.2, 1.2); c.fill(); }
    word(c, i.yazi, ax, -ay, ah, { fill: ink, max: aw, track: i.model === 'mini' || i.model === 'ultra' ? 14 : 6 }); if (i.alt) { const [t, x, y, h] = i.alt; word(c, t, x, -y, h, { fill: i.ink2 || ink, set: 'text' }); }
  }, bw, bh);
  kare(c, S, 'cam', () => kaplama(c, l.ic, l.kure), l.ic * 2, l.ic * 2);
  kare(c, S, 'halka', () => { const g = l.G, r = g > 11 && l.g < g - 1 ? g * 0.965 : g * 0.925; c.fillStyle = '#0b0c0f'; c.fillRect(-g * 1.2, -g * 1.2, g * 2.4, g * 2.4); c.strokeStyle = 'rgba(255,255,255,.10)'; c.lineWidth = 0.12; c.beginPath(); c.arc(0, 0, g * 0.985, 0, 7); c.stroke(); const [u, a] = i.halka || ['ULTRA WIDE', '4K']; cember(c, u, r, 0, g * 0.066, '#e4e7ea'); cember(c, a, -r, 0, g * 0.066, '#e4e7ea'); }, l.G * 2, l.G * 2);
  if (K.ekran) kare(c, S, 'ekran', () => (i.model === 'ace' ? bilgi(c, K.ekran[2], K.ekran[3]) : goruntu(c, K.ekran[2], K.ekran[3], i)), K.ekran[2], K.ekran[3]); else kare(c, S, 'ekran', () => { c.fillStyle = '#040506'; c.fillRect(-64, -64, 128, 128); });
  { const w = bh > 100 ? 62 : bw * 0.82, h = bh > 100 ? 33 : bh * 0.80; kare(c, S, 'arka', () => goruntu(c, w, h, i, true), w, h); }
  const yan = i.yan || [], sik = lum(G) > 0.4 ? dark(G, 0.55) : light(G, 0.45);
  kare(c, S, 'sag', () => { c.save(); c.rotate(-Math.PI / 2); if (yan[0]) word(c, yan[0], -3.5, -2.4, 3.6, { fill: i.ink2 || ink, max: bh * 0.42 }); if (yan[1]) word(c, yan[1], -3.5, 2.6, 2.2, { fill: i.ink2 || ink, set: 'text', max: bh * 0.42 }); c.restore(); }, bd, bh);
  kare(c, S, 'sol', () => { word(c, 'SD', 0, -bh * 0.16, 2, { fill: sik, set: 'text' }); word(c, '10M', 0, -bh * 0.06, 2, { fill: sik, set: 'text' }); }, bd, bh);
}
