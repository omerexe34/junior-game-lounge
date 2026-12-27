/** Aksiyon kameralarının resmi: öndeki ad, mercek kaplaması, merceğin çevresindeki yazı, yanan ekranlar, yan yazılar. Kareler ve ölçüler aksiyon-cihaz.js'te. Birim milimetre ya da karenin 1/128'i. */
import { lum, word } from './boya.js';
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
/** Cihazın kendi çözünürlüğü: ekranda da yanında da aynı yazar. */
const cozum = i => /[\d.]+K(?: \d+)?/.exec(`${i.yan?.[1] || ''} ${i.halka?.[1] || ''}`)?.[0] || '4K';
/** Ekrandaki canlı görüntü: şehir, merdiven ve gidon; üstünde kip ve pil. Kayıt işareti ve süre yazmaz: çektiğini yalnız gövdedeki lamba söyler. w, h mm. */
function goruntu(c, w, h, i, genis) {
  const W = w / 2, H = h / 2, B = 1.3, x0 = -W + B, y0 = -H + B, a = w - 2 * B, b = h - 2 * B; c.fillStyle = '#040506'; c.fillRect(-W - 2, -H - 2, w + 4, h + 4); c.save(); c.beginPath(); c.roundRect(x0, y0, a, b, 1.6); c.clip();
  // şehir: gök, deniz, tepe, evler; ortada perspektifle inen merdiven, önde gidon ve eldivenli eller
  const X = p => x0 + a * p, Y = q => y0 + b * q, dolgu = (renk, P) => { c.fillStyle = renk; c.beginPath(); P.forEach(([p, q], k) => (k ? c.lineTo(X(p), Y(q)) : c.moveTo(X(p), Y(q)))); c.fill(); }, gecis = (q0, q1, L) => { const g = c.createLinearGradient(0, Y(q0), 0, Y(q1)); L.forEach(([k, r]) => g.addColorStop(k, r)); return g; };
  c.fillStyle = gecis(0, 0.46, [[0, '#2f74c4'], [0.6, '#86b9e4'], [0.8, '#d6e5ea'], [0.81, '#2b7fa6'], [1, '#4fa5b8']]); c.fillRect(x0, y0, a, b * 0.47); dolgu('#7f99a6', [[0.20, 0.375], [0.32, 0.31], [0.44, 0.285], [0.58, 0.33], [0.70, 0.345], [0.80, 0.375]]);
  c.fillStyle = gecis(0.44, 1, [[0, '#b9a88e'], [1, '#8f7c63']]); c.fillRect(x0, Y(0.44), a, b * 0.57);
  for (const [p0, p1, q0, q1, duvar, cati] of [[-0.02, 0.17, 0.16, 0.62, '#e9e2d2', '#b4562f'], [0.17, 0.29, 0.27, 0.53, '#5f8fb8', '#a84e2c'], [0.29, 0.36, 0.335, 0.49, '#efe6d6', '#b4562f'], [0.85, 1.02, 0.12, 0.64, '#3f73a8', '#b4562f'], [0.73, 0.85, 0.25, 0.54, '#efe4cf', '#a84e2c'], [0.66, 0.73, 0.33, 0.49, '#cfa27a', '#b4562f']]) {
    const w1 = p1 - p0, h1 = q1 - q0; c.fillStyle = duvar; c.fillRect(X(p0), Y(q0), a * w1, b * h1); dolgu(cati, [[p0 - 0.01, q0 + 0.01], [p0 + w1 * 0.15, q0 - h1 * 0.13], [p1 - w1 * 0.15, q0 - h1 * 0.13], [p1 + 0.01, q0 + 0.01]]); c.fillStyle = 'rgba(28,38,52,.62)'; for (const u of [0.2, 0.62]) for (const v of [0.14, 0.5]) c.fillRect(X(p0 + w1 * u), Y(q0 + h1 * v), a * w1 * 0.2, b * h1 * 0.2); c.fillStyle = p0 > 0.5 ? 'rgba(10,20,40,.20)' : 'rgba(255,240,205,.14)'; c.fillRect(X(p0), Y(q0), a * w1, b * h1);
  }
  const N = 13, sira = k => 0.47 + 0.55 * (k / N) ** 1.7, yari = q => 0.055 + (q - 0.47) * 0.66; for (let k = 0; k < N; k++) { const q = sira(k), r = sira(k + 1), m = q + (r - q) * 0.58; dolgu(k % 4 === 2 ? '#4a80b4' : '#e8e3d6', [[0.51 - yari(q), q], [0.51 + yari(q), q], [0.51 + yari(m), m], [0.51 - yari(m), m]]); dolgu(k % 4 === 2 ? '#2f5c88' : '#a59d8e', [[0.51 - yari(m), m], [0.51 + yari(m), m], [0.51 + yari(r), r], [0.51 - yari(r), r]]); }
  for (const s of [-1, 1]) dolgu('#d9d2c2', [[0.51 + s * yari(0.47), 0.44], [0.51 + s * (yari(0.47) + 0.012), 0.44], [0.51 + s * (yari(1.02) + 0.09), 1.02], [0.51 + s * yari(1.02), 1.02]]);
  const cizgi = (renk, en, P) => { c.strokeStyle = renk; c.lineWidth = b * en; c.lineCap = 'round'; c.beginPath(); c.moveTo(X(P[0]), Y(P[1])); c.quadraticCurveTo(X(P[2]), Y(P[3]), X(P[4]), Y(P[5])); c.stroke(); };
  cizgi('#1b4f86', 0.075, [0.5, 0.80, 0.5, 0.9, 0.5, 1.02]); for (const s of [-1, 1]) { cizgi('#0e0f12', 0.036, [0.5, 0.80, 0.5 + s * 0.14, 0.755, 0.5 + s * 0.30, 0.79]); cizgi('#0e0f12', 0.055, [0.5 + s * 0.27, 0.785, 0.5 + s * 0.32, 0.79, 0.5 + s * 0.36, 0.80]); cizgi('#23262b', 0.15, [0.5 + s * 0.38, 0.92, 0.5 + s * 0.42, 0.99, 0.5 + s * 0.47, 1.06]); cizgi('#2c3036', 0.085, [0.5 + s * 0.285, 0.785, 0.5 + s * 0.33, 0.80, 0.5 + s * 0.365, 0.86]); } cizgi('#17191d', 0.07, [0.47, 0.80, 0.5, 0.79, 0.53, 0.80]);
  c.fillStyle = 'rgba(0,0,0,.42)'; c.fillRect(x0, y0, a, b * 0.17); const t = b * 0.088; word(c, 'VIDEO', x0 + t * 2.7, y0 + b * 0.085, t * 0.8, { fill: '#ffffff', set: 'text', max: t * 4.2 }); c.strokeStyle = '#ffffff'; c.lineWidth = t * 0.18; c.strokeRect(x0 + a - t * 3.2, y0 + b * 0.085 - t * 0.5, t * 1.9, t); c.fillStyle = '#58dc6c'; c.fillRect(x0 + a - t * 3.0, y0 + b * 0.085 - t * 0.3, t * 1.2, t * 0.6);
  c.fillStyle = 'rgba(0,0,0,.42)'; c.beginPath(); c.roundRect(-a * 0.22, y0 + b * 0.885, a * 0.44, b * 0.1, b * 0.05); c.fill(); word(c, genis ? cozum(i) + '  WIDE' : cozum(i), 0, y0 + b * 0.935, t * 0.86, { fill: '#ffffff', set: 'text', max: a * 0.42 }); c.restore();
}
/** Yalnız bilgi yazan küçük ekran. */
function bilgi(c, w, h, i) { const [k, n = 'AUTO'] = cozum(i).split(' '); c.fillStyle = '#040506'; c.fillRect(-w, -h, w * 2, h * 2); word(c, 'VIDEO', 0, -h * 0.25, h * 0.11, { fill: '#aeb4bc', set: 'text' }); word(c, k, 0, h * 0.02, h * 0.23, { fill: '#ffffff' }); word(c, n + ' WIDE', 0, h * 0.21, h * 0.085, { fill: '#aeb4bc', set: 'text' }); c.fillStyle = '#3a3e45'; c.fillRect(-w * 0.28, h * 0.32, w * 0.56, h * 0.035); c.fillStyle = '#58dc6c'; c.fillRect(-w * 0.28, h * 0.32, w * 0.40, h * 0.035); }

/** c: kameranın karesi, W x H piksel (2'ye 1). Geniş tuval vitrindir: orada nervürler gerçektir, dar tuvalde çizilir. */
export function boya(c, i, W) {
  const S = W / 512, K = KALIP[i.model], [bw, bh, bd] = K.b, l = K.lens, vitrin = W > 900, ink = i.ink, G = i.colors[0], iz = lum(G) > 0.4 ? 0.30 : 0.55;
  kare(c, S, 'on', () => {
    for (let [x0, y0, x1, y1] of K.nerv || []) { if (K.parmak) x0 = K.ad[0] + K.ad[2] / 2 + 2.2; /* adın yanı düzdür */ if (vitrin) { c.fillStyle = `rgba(0,0,0,${iz * 0.5})`; c.fillRect(x0, -y1, x1 - x0, y1 - y0); } else { c.fillStyle = `rgba(0,0,0,${iz})`; const n = K.dik ? 2.05 : K.b[1] > 100 ? 2.3 : 1.5; if (K.dik) for (let x = x0; x < x1; x += n) c.fillRect(x, -y1, n * 0.42, y1 - y0); else for (let y = y0; y < y1; y += n) c.fillRect(x0, -y, x1 - x0, n * 0.42); } }
    const [ax, ay, aw, ah] = K.ad; if (!K.parmak && K.nerv?.some(([x0, y0, x1, y1]) => ax > x0 && ax < x1 && ay > y0 && ay < y1)) { c.fillStyle = i.colors[1]; c.beginPath(); c.roundRect(ax - aw / 2 - 1.9, -ay - ah / 2 - 1.6, aw + 3.8, ah + 3.2, 1.2); c.fill(); }
    word(c, i.yazi, ax, -ay, ah, { fill: ink, max: aw, track: i.model === 'mini' || i.model === 'ultra' ? 14 : 6 }); if (i.alt) { const [t, x, y, h] = i.alt; word(c, t, x, -y, h, { fill: i.ink2 || ink, set: 'text' }); }
  }, bw, bh);
  kare(c, S, 'cam', () => kaplama(c, l.ic, l.kure), l.ic * 2, l.ic * 2);
  kare(c, S, 'halka', () => { const g = l.G, r = g > 11 && l.g < g - 1 ? g * 0.948 : g * 0.925; c.fillStyle = '#0b0c0f'; c.fillRect(-g * 1.2, -g * 1.2, g * 2.4, g * 2.4); c.strokeStyle = 'rgba(255,255,255,.10)'; c.lineWidth = 0.12; c.beginPath(); c.arc(0, 0, g * 0.985, 0, 7); c.stroke(); const [u, a] = i.halka || ['ULTRA WIDE', '4K']; cember(c, u, r, 0, g * 0.066, '#e4e7ea'); cember(c, a, -r, 0, g * 0.066, '#e4e7ea'); }, l.G * 2, l.G * 2);
  if (K.ekran) kare(c, S, 'ekran', () => (i.model === 'ace' ? bilgi(c, K.ekran[2], K.ekran[3], i) : goruntu(c, K.ekran[2], K.ekran[3], i)), K.ekran[2], K.ekran[3]); else kare(c, S, 'ekran', () => { c.fillStyle = '#040506'; c.fillRect(-64, -64, 128, 128); });
  { const w = bh > 100 ? 62 : bw * 0.82, h = bh > 100 ? 33 : bh * 0.80; kare(c, S, 'arka', () => goruntu(c, w, h, i, true), w, h); }
  const yan = i.yan || [];
  { const a0 = -bh / 2 + K.r + 3.4, a1 = bh / 2 - K.r - (K.parmak ? 12 : 11), m = (a0 + a1) / 2; kare(c, S, 'sag', () => { c.save(); c.rotate(-Math.PI / 2); if (yan[0]) word(c, yan[0], m, -2.2, 3.4, { fill: i.ink2 || ink, max: a1 - a0 }); if (yan[1]) word(c, yan[1], m, 2.4, 2.2, { fill: i.ink2 || ink, set: 'text', max: a1 - a0 }); c.restore(); }, bd, bh); } // ad, düğme ile vidaların arasına sığar
}
