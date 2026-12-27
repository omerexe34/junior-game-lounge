/**
 * Eklerin resimleri: numara levhası, çamurluğun ve çantanın yazısı (atlasın boş köşelerinde, ek-kit.js EK_BOX) ve kadro çıkartmaları (kadronun kendi atlasında).
 * Kanallar kadronunkiyle aynıdır: R ikinci renk, G yazı rengi, siyah parçanın kendi rengi. Çıkartma bisikletin iki renginden basılır: hangi boya sürülürse ona uyar.
 */
import { axisOf } from './bike-art.js';
import { EK_BOX } from './ek-kit.js';

const poly = (g, P, ch) => { g.fillStyle = ch; g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
/** Levhanın zemini; x, y, w, h: kare. */
const PLATE = {
  serit(g, x, y, w, h) { g.fillStyle = '#f00'; g.fillRect(x, y, w, h * 0.235); g.fillRect(x, y + h * 0.875, w, h * 0.125); },
  egik(g, x, y, w, h) { for (const e of [0, 1]) for (const [a, b] of [[0, 0.17], [0.20, 0.235]]) { const q = t => (e ? x + w * (1 - t) : x + w * t); poly(g, [[q(a), y], [q(b), y], [q(b - 0.09), y + h], [q(a - 0.09), y + h]], '#f00'); } g.fillRect(x + w * 0.2, y, w * 0.6, h * 0.19); },
  dama(g, x, y, w, h) { g.fillStyle = '#f00'; const n = 16, c = w / n; for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) if ((i + j) % 2) g.fillRect(x + i * c, y + h - (j + 1) * c * 1.05, c, c * 1.05); g.fillRect(x, y, w, h * 0.21); },
  // dipten yükselen, uçları bir yana yatan diller
  alev(g, x, y, w, h) { const T = [[0.02, 0.50, 1], [0.13, 0.30, 1], [0.25, 0.42, 1], [0.38, 0.22, 1], [0.50, 0.34, -1], [0.62, 0.22, -1], [0.75, 0.42, -1], [0.87, 0.30, -1], [0.98, 0.50, -1]], X = u => x + w * u, Y = v => y + h * (1 - v); g.fillStyle = '#f00'; g.fillRect(x, Y(0.10), w, h * 0.10 + 1); for (const [u, k, e] of T) { g.beginPath(); g.moveTo(X(u - 0.075), Y(0.08)); g.bezierCurveTo(X(u - 0.055), Y(k * 0.55), X(u - 0.010 - e * 0.02), Y(k * 0.50), X(u + e * 0.030), Y(k)); g.bezierCurveTo(X(u + 0.020 + e * 0.022), Y(k * 0.60), X(u + 0.060), Y(k * 0.45), X(u + 0.075), Y(0.08)); g.fill(); } g.fillRect(x, y, w, h * 0.19); },
  duz(g, x, y, w, h) { g.strokeStyle = '#f00'; g.lineWidth = h * 0.035; g.beginPath(); g.roundRect(x + h * 0.06, y + h * 0.06, w - h * 0.12, h * 0.88, h * 0.16); g.stroke(); },
};
/** strip: livery.js'in yazı basıcısı. */
export function extrasArt(g, { plaka, basma, etiket }, strip) {
  const box = ([x, y, w, h], fn) => { g.save(); g.beginPath(); g.rect(x - 1, y - 1, w + 2, h + 2); g.clip(); g.fillStyle = '#000'; g.fillRect(x - 1, y - 1, w + 2, h + 2); fn(x, y, w, h); g.restore(); };
  box(EK_BOX.tone, (x, y, w, h) => ['#f00', '#0f0'].forEach((c, i) => { g.fillStyle = c; g.fillRect(x + w * (i + 1) / 3, y - 1, w, h + 2); })); // ek-kit.js TONE
  if (plaka) box(EK_BOX.plate, (x, y, w, h) => {
    const d = plaka.desen || 'serit', top = d === 'duz' ? 0 : 1; PLATE[d](g, x, y, w, h); if (top) strip(g, 'STEPDOWN', x + w * 0.1, y, w * 0.8, h * 0.21, { size: 0.56, stretch: 1.25, ch: '#000' });
    strip(g, plaka.no, x + w * 0.14, y + h * (top ? 0.21 : 0.12), w * 0.72, h * (d === 'alev' ? 0.62 : 0.67), { size: 0.80, stretch: 1.06, heavy: true }); if (d === 'serit') strip(g, 'CITY SERIES', x + w * 0.1, y + h * 0.875, w * 0.8, h * 0.125, { size: 0.56, stretch: 1.3, ch: '#000' });
    if (d !== 'duz') { g.fillStyle = '#000'; for (const e of [0.055, 0.945]) { g.beginPath(); g.arc(x + w * e, y + h * 0.105, h * 0.022, 0, 7); g.fill(); } } // cırt delikleri
  });
  // Çamurluk açılmış şerittir: sol ön uç, sağ arka uç; ortası (dikeyde) tekerin sırtı.
  if (basma) box(EK_BOX.print, (x, y, w, h) => { g.fillStyle = '#f00'; for (let i = 0; i < 7; i++) for (const e of [0, 1]) { const a = x + w * (0.60 + i * 0.05), k = h * (0.30 - i * 0.026), b = e ? y + h : y, q = e ? -1 : 1; poly(g, [[a, b], [a + w * 0.026, b], [a + w * 0.052, b + q * k], [a + w * 0.026, b + q * k]], '#f00'); } strip(g, basma.yazi || 'MUDHOG', x + w * 0.10, y, w * 0.46, h, { size: 0.42, stretch: 1.15, heavy: true, ch: '#0f0' }); });
  if (etiket) box(EK_BOX.label, (x, y, w, h) => { g.fillStyle = '#f00'; g.fillRect(x, y + h * 0.80, w, h * 0.07); if (/kafes/.test(etiket.model)) for (let i = 0; i < 3; i++) poly(g, [[x + w * (0.05 + i * 0.05), y + h * 0.70], [x + w * (0.08 + i * 0.05), y + h * 0.70], [x + w * (0.12 + i * 0.05), y + h * 0.20], [x + w * (0.09 + i * 0.05), y + h * 0.20]], '#f00'); const roll = /rulo|tup/.test(etiket.model); /* rulonun yazısı iki kayışın arasına sığar */ strip(g, etiket.yazi || 'DROMEDARY', x + w * (roll ? 0.26 : 0.24), y + h * 0.12, w * (roll ? 0.48 : 0.68), h * 0.62, { size: 0.42, stretch: 1.05, heavy: true }); });
}

/** Çıkartma takımları. s: livery.js Side; q: yardımcılar. Yazıların ve amblemlerin altı kesilir (boya görünür): iki renkle de okunur. */
const box = (w, h, k = 0) => [[-w / 2 - k, -h / 2], [w / 2 - k, -h / 2], [w / 2 + k, h / 2], [-w / 2 + k, h / 2]];
/** Bir borunun a..b arasındaki yazıyı siler. */
const wipe = (q, A, a, b) => { if (A) q.clear(A, A.len * (a + b) / 2, 0, A.len * (b - a), 0.07); };
const STICKER = {
  bomba(q, { tt, ss }) { wipe(q, tt, 0.06, 0.97); const T = ['rox', 'marzano', 'maxima', 'nordin', 'rokko', 'sunrise', 'faith', 'intercont', 'manitoba', 'frx']; let i = 0; for (const [A, a, b, h] of [[tt, 0.08, 0.95, 0.0125], [ss, 0.10, 0.90, 0.0105]]) if (A) for (let s = A.len * a, row = 0; s < A.len * b - 0.03; row++) { const t = T[i++ % T.length], w = h * (3.2 + t.length * 0.42); q.word(A, s + w / 2, 0, w, h, t, (i + row) % 3 ? 1 : 0, (row % 2 ? 1 : -1) * 0.0012); s += w + 0.004; } },
  dama(q, { tt, ss }) { wipe(q, tt, 0.20, 0.95); const c = 0.0085; for (const [A, a, b] of [[tt, 0.58, 0.92], [ss, 0.15, 0.62]]) if (A) { q.clear(A, A.len * (a + b) / 2, 0, A.len * (b - a), 0.07); for (let s = A.len * a, i = 0; s < A.len * b; s += c, i++) for (let j = -3; j < 3; j++) if ((i + j) & 1) q.s.shape(A, s, j * c, [[0, 0], [c, 0], [c, c], [0, c]], '#f00'); } },
  simsek(q, { tt, ss }) { wipe(q, tt, 0.20, 0.88); const B = [[-0.018, -0.002], [0.006, 0.013], [0.001, 0.003], [0.019, 0.004], [-0.006, -0.013], [0.000, -0.0025]]; for (const [A, a, n, k] of [[tt, 0.30, 6, 0.95], [ss, 0.25, 3, 0.8]]) if (A) for (let i = 0; i < n; i++) { const s = A.len * a + i * 0.047 * k, z = k * (1 - i * 0.09); q.clear(A, s, 0, 0.036 * z, 0.030 * z); q.s.shape(A, s, 0, B.map(([u, v]) => [u * z, v * z]), i % 2 ? '#0f0' : '#f00'); } },
  kafa(q, { tt, ss }) { wipe(q, tt, 0.20, 0.88); for (const [A, a, n, k] of [[tt, 0.33, 6, 1], [ss, 0.35, 2, 0.85]]) if (A) for (let i = 0; i < n; i++) { const s = A.len * a + i * 0.036 * k, r = 0.0098 * k, S = q.s; q.clear(A, s, 0, 0.034 * k, 0.036 * k); for (const [c, d] of [['#f00', 0.26], ['#0f0', 0]]) { S.dot(A, s, r * 0.28, r * (1 + d), c); S.shape(A, s, -r * 0.78, box(r * (1.15 + d * 2), r * (0.9 + d * 2)), c); } /* çevresi ikinci renk: yazı rengi boyaya yakın olan bisiklette de okunur */ q.cut(() => { for (const d of [-1, 1]) S.dot(A, s + d * r * 0.42, r * 0.12, r * 0.29, '#000'); S.shape(A, s, -r * 0.34, [[-r * 0.13, -r * 0.12], [r * 0.13, -r * 0.12], [0, r * 0.16]], '#000'); for (const d of [-0.28, 0, 0.28]) S.shape(A, s + d * r, -r * 0.98, box(r * 0.09, r * 0.52), '#000'); }); } },
  // Alın borusundan geriye yalayan diller: uçları incelip kıvrılır, aralarındaki koylar yuvarlaktır. Alt boruya konmaz: orada kadronun adı var.
  alev(q, { tt }) {
    const T = [[0.16, -1.00, 0.22], [0.00, -0.12, 0.42], [0.20, 0.80, 0.34]], K = [0.56, 0.62]; // dil: [ucu, yeri, kıvrımı]; koyun derinliği
    const shape = (w, h, thin, back) => { const P = [], bay = i => w * (K[Math.max(0, Math.min(1, i))] + back * 0.10), edge = (i, d) => { const [u, v, c] = T[i], x0 = w * (u + back * 0.20), x1 = bay(d < 0 ? i - 1 : i), lim = T[i + d] ? (T[i + d][1] - v) / 2 * thin : d * 0.24 * thin, R = []; for (let k = 0; k <= 9; k++) { const t = k / 9, f = 0.72 * t ** 1.15 + 0.28 * (1 - Math.sqrt(1 - t * t)); R.push([x0 + (x1 - x0) * t, (v + lim * f + c * (1 - t) ** 2.2 * (1 - 0.4 * back)) * h]); } return R; };
      P.push([w, T[0][1] * h * 1.3]); T.forEach((_, i) => { const l = edge(i, -1).reverse(), r = edge(i, 1); if (thin < 1 && i) { const e = P.at(-1); P.push([e[0] + w * 0.06, (e[1] + l[0][1]) / 2]); } P.push(...l, ...r.slice(1)); }); P.push([w, T.at(-1)[1] * h * 1.3]); return P; };
    const A = tt, a = 0.46, h = 0.030; if (A) { const L = A.len, w = L * (1 - a); q.clear(A, L * (1 + a) / 2, 0, w, h * 2.6); q.s.shape(A, L * a, 0, shape(w, h, 1, 0), '#f00'); q.cut(() => q.s.shape(A, L * a, 0, shape(w, h, 0.62, 0.9), '#000')); q.s.shape(A, L * a, 0, shape(w, h, 0.50, 1.3), '#0f0'); }
  },
  yildiz(q, { tt, ss }) { wipe(q, tt, 0.10, 0.95); const S = Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.40 : 1; return [Math.cos(a) * r, Math.sin(a) * r]; }); for (const [A, a, b, r0] of [[tt, 0.12, 0.93, 0.0115], [ss, 0.18, 0.85, 0.0085]]) if (A) for (let s = A.len * a, i = 0; s < A.len * b; i++) { const r = r0 * [1, 0.55, 0.8, 0.5][i % 4], n = r0 * [0.1, 0.55, -0.35, -0.6][i % 4]; q.clear(A, s, n, r * 2.1, r * 2.1); q.s.shape(A, s, n, S.map(([u, v]) => [u * r, v * r]), i % 2 ? '#0f0' : '#f00'); s += r0 * 2.0; } },
  zebra(q, { tt, ss }) { for (const [A, a, b] of [[tt, 0.10, 0.96], [ss, 0.06, 0.94]]) if (A) { q.clear(A, A.len * (a + b) / 2, 0, A.len * (b - a), 0.12); for (let s = A.len * a, i = 0; s < A.len * b - 0.02; i++) { const w = 0.0062 + 0.0050 * Math.abs(Math.sin(i * 2.3)), k = 0.016 * Math.sin(i * 1.7), P = [[0, -0.05], [w, -0.05], [w * 1.25 + k * 0.4, -0.012], [w * 0.8 + k, 0.012], [w + k * 1.2, 0.05], [k * 1.2, 0.05], [k - w * 0.1, 0.010], [k * 0.4 + w * 0.2, -0.012]]; q.s.shape(A, s, 0, P, '#f00'); s += w * 2.1; } } },
  yaris(q, { tt, ss }) { for (const [A, a, b, h] of [[tt, 0.06, 0.94, 0.010], [ss, 0.10, 0.92, 0.008]]) if (A) { q.clear(A, A.len * (a + b) / 2, 0, A.len * (b - a), 0.07); q.s.ribbon(A, A.len * a, A.len * b, -h * 0.25, h, { slant: 0.8 }); q.s.ribbon(A, A.len * a + 0.012, A.len * b + 0.006, -h * 0.85, -h * 0.5, { slant: 0.8, ch: '#0f0' }); q.cut(() => { for (let i = 0; i < 4; i++) q.s.shape(A, A.len * b - 0.024 - i * 0.012, h * 0.375, box(0.0045, h * 1.4, h * 0.5), '#000'); }); } },
};
export function stickerArt(s, o, kind) {
  const A = Object.fromEntries(['tt', 'dt', 'ss'].map(n => [n, axisOf(o.id, o, n)])), g = s.g, cut = fn => { const m = g.globalCompositeOperation; g.globalCompositeOperation = 'source-over'; fn(); g.globalCompositeOperation = m; };
  STICKER[kind]?.({ s, cut, clear: (a, at, n, w, h) => s.hole(a, at, n, box(w, h)), /** Dolu (fill) ya da çerçeveli yazı plakası. */
    word(a, at, n, w, h, text, fill, tilt = 0) { const P = box(w, h, tilt); s.hole(a, at, n, box(w + 0.0024, h + 0.0024, tilt)); s.shape(a, at, n, P, fill ? '#f00' : '#0f0'); cut(() => { if (!fill) s.shape(a, at, n, box(w - 0.0026, h - 0.0026, tilt), '#000'); s.along(text, a, at, h * 0.56, { off: n, ch: fill ? '#000' : '#0f0', stretch: 0.96 }); }); },
  }, A);
}
