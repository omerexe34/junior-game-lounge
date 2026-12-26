/** Gözlük: çerçeve, üç katlı sünger, kollar ('dar': berede ve kepte başa yaslanır), cam ve kayışın resmi (üreten: tools/models/gear/gozluk.py; resim kareleri oradaki META'dan gelir). Katalog satırı: frame çerçeve, arm kol ve burun siperi, accent küçük parçalar, lens [ana renk, açı değişince beliren renk], strap [zemin, yazı, vurgu], clear saydam cam. */
import { dark, glow, inkOn, light, line, lum, mix, poly, word } from './boya.js';

const kalip = i => i.model || 'armeda', knott = i => kalip(i) === 'ufuk';
const AD = { armeda: 'ARMEDA', yaris: 'RACECREW', ufuk: 'OUTLOOK' };
/** Uydurma markanın işareti: 99%. (x, y) orta, h: boy. Yüzde işaretinin iki halkası kare köşelidir. -> eni */
export function isaret(c, x, y, h, fill, skew = 0.16) {
  const w9 = h * 0.70, ara = h * 0.07, wp = h * 0.92, w = w9 * 2 + ara * 2 + wp; c.save(); c.translate(x, y); c.transform(1, 0, -skew, 1, 0, 0); c.translate(-w / 2, 0); c.fillStyle = c.strokeStyle = fill; const t = h * 0.215;
  for (const k of [0, 1]) { const X = k * (w9 + ara), a = X + t / 2, b = X + w9 - t / 2, u = -h / 2 + t / 2, m = h * 0.075, e = h * 0.10; c.lineWidth = t; c.lineJoin = 'round'; c.beginPath(); c.moveTo(b, m); c.lineTo(a + e, m); c.lineTo(a, m - e); c.lineTo(a, u + e); c.lineTo(a + e, u); c.lineTo(b - e, u); c.lineTo(b, u + e); c.lineTo(b, h / 2 - t / 2 - e); c.lineTo(b - e, h / 2 - t / 2); c.lineTo(a, h / 2 - t / 2); c.stroke(); }
  c.translate((w9 + ara) * 2, 0); c.lineWidth = h * 0.13; for (const [u, v] of [[0.20, -0.29], [0.72, 0.29]]) c.strokeRect((u - 0.115) * h, (v - 0.135) * h, h * 0.23, h * 0.27); poly(c, [[0.60 * h, -h / 2], [0.80 * h, -h / 2], [0.32 * h, h / 2], [0.12 * h, h / 2]], fill); c.restore(); return w;
}
const marka = (c, i, x, y, h, fill, max) => (knott(i) ? word(c, 'KNOTT', x, y, h, { fill, skew: 0.10, track: 3, ...(max && { max }) }) : isaret(c, x, y, h, fill));
const kayisRengi = i => i.strap || [i.frame || '#1b1d21', '#f4f4f2', '#e2342b'];
/** Ayar tokası, kulağın arkasında: iki dikme ve arasından geçen kayış; ışıklı üst kenarı ve yana düşen gölgesi çizilidir. Resmi iki yan ayna gibi okur, onun için ortada ve simetriktir. */
function toka(c, Y, k) {
  const g = (x0, x1, a) => { const q = c.createLinearGradient(x0, 0, x1, 0); q.addColorStop(0, `rgba(0,0,0,${a})`); q.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = q; c.fillRect(Math.min(x0, x1), -Y - 3, Math.abs(x1 - x0), 2 * Y + 6); };
  for (const s of [-1, 1]) { g(s * 11.5, s * 14, 0.4); g(s * 5.5, s * 3.2, 0.45); c.fillStyle = k; c.fillRect(s < 0 ? -11.5 : 5.5, -Y - 3, 6, 2 * Y + 6); c.fillStyle = light(k, 0.35); c.fillRect(s < 0 ? -10.9 : 6.1, -Y - 3, 1.2, 2 * Y + 6); }
  for (const s of [-1, 1]) { c.fillStyle = k; c.fillRect(-11.5, s < 0 ? -Y - 3 : Y - 2.6, 23, 5.6); c.fillStyle = light(k, 0.35); c.fillRect(-10.9, s < 0 ? -Y + 0.8 : Y - 2.6, 21.8, 0.9); }
}
const TOKA = 88, EN = 263, BOY = 46.4; // yarım kayışın gerçek boyu (mm)
/** Yarım kayış (kolun ucundan enseye): iki yan aynı resmi okur, ensede desenin iki ucu birleşir. Orta (0, 0), en w, boy h piksel; çizim milimetre ölçüsündedir. */
export function kayisBoya(c, i, w, h) {
  const [z, yazi, v] = kayisRengi(i), X = -EN / 2 - 3, G = EN + 6, Y = BOY / 2, ince = lum(z) > 0.5 ? 'rgba(0,0,0,.13)' : 'rgba(255,255,255,.13)', serit = (y0, y1, f) => { c.fillStyle = f; c.fillRect(X, y0, G, y1 - y0); }; // 3 mm taşar: ensede iki yarının birleştiği yerde çizgi kalmaz
  c.save(); c.scale(w / EN, h / BOY); serit(-Y - 3, Y + 3, z); const m = kalip(i);
  if (m === 'armeda') serit(Y - 6.6, Y + 3, v); else if (m === 'ufuk') { serit(-Y + 3.4, -Y + 5.4, v); serit(Y - 5.4, Y - 3.4, v); }
  for (const y of m === 'armeda' ? [-0.22, -0.08, 0.06] : [-0.13, 0, 0.13]) serit(y * BOY - 0.9, y * BOY + 0.9, ince); // silikon çizgiler
  // yazı her yanda bir kez, kulağın arkasında; ensede yalnız desen ve iki toka: 6 m arkadan büyük yazı kayışı oyuncak gibi gösterir. İki yan aynı resmi ters yönde okur, yazı bu yüzden tam ortadadır
  if (m === 'yaris') for (const x of [-EN / 2, EN / 2]) { const L = (d, g, k) => poly(c, [[x + d - g + 6, -Y - 3], [x + d + g + 6, -Y - 3], [x + d + g - 6, Y + 3], [x + d - g - 6, Y + 3]], k); L(0, 7, v); for (const d of [-1, 1]) L(d * 11.5, 1.8, v), L(d * 15.5, 0.8, yazi); }
  if (m === 'yaris') for (const d of [-1, 1]) poly(c, [[d * 36 - 1.1 + 5, -Y - 3], [d * 36 + 1.1 + 5, -Y - 3], [d * 36 + 1.1 - 5, Y + 3], [d * 36 - 1.1 - 5, Y + 3]], v);
  marka(c, i, 0, m === 'armeda' ? -3.4 : 0, knott(i) ? 17 : 21, yazi, 74); if (m === 'armeda') word(c, 'ARMEDA', 0, Y - 3.2, 4.6, { fill: inkOn(v), set: 'text' });
  // dokumanın dikişli iki kenarı
  c.setLineDash([2.4, 1.5]); c.lineWidth = 0.6; c.strokeStyle = lum(z) > 0.5 ? 'rgba(0,0,0,.30)' : 'rgba(255,255,255,.34)'; for (const y of [-Y + 1.5, Y - 1.5]) { c.beginPath(); c.moveTo(X, y); c.lineTo(X + G, y); c.stroke(); } c.setLineDash([]);
  for (const e of [-1, 1]) { c.save(); c.translate(e * TOKA, 0); toka(c, Y, lum(z) < 0.12 ? '#3b3e46' : '#17181c'); c.restore(); }
  c.restore();
}
/** Camın üstündeki yazının karesi (takımın resim karesi içinde: x, y, en, boy) ve camda kapladığı yer (mm): rider-material.js LENS ile aynı. */
const YAZI = [0.01, 0.02, 0.22, 0.24, 44, 13];
export default {
  pack: 'gozluk', box: [0.5, 0.75, 0.5, 0.25],
  parts: (i, g) => (i.style === 'none' ? [] : [[kalip(i), g?.helmet.style === 'none' ? 'dar' : null], [kalip(i) + '.cam']]),
  mats: i => {
    const f = i.frame || '#1b1d21', a = i.arm || f, v = i.accent || '#e2342b', [l] = i.lens || ['#888888']; const g = lum(f) > 0.5;
    return { frame: { color: f, rough: 0.55, coat: 0.12 }, label: { color: f, rough: 0.55, coat: 0.12, kind: 1 }, frameB: { color: a, rough: 0.5, coat: 0.15 }, plate: { color: i.plate || v, rough: 0.42, coat: 0.3, kind: 1 }, plastic: { color: g ? '#34373d' : '#1c1e22', rough: 0.3, coat: 0.5 }, dark: { color: '#08090a', rough: 0.95 },
      padB: { color: '#17181b', rough: 1 }, pad: { color: i.clear ? '#4b4f57' : '#747a83', rough: 1 }, foam: { color: '#26282d', rough: 1 }, vida: { color: v, rough: 0.34, metal: 0.35, coat: 0.4 }, metal: { color: i.clear ? '#33363b' : mix(l, '#d8dbe0', 0.6), rough: 0.3, metal: 0.75 }, strap: { color: kayisRengi(i)[0], rough: 0.88 },
      lens: { color: i.clear ? '#1d2529' : l, coat: i.clear ? 0.35 : 1, kind: 7, ...(i.clear ? { rough: 0.10, glow: 0.94 } : { rough: 0.10, metal: 0.9 }) } };
  },
  paint(c, i, W, H, M) {
    const kare = ([x, y, w, h], f) => { c.save(); c.beginPath(); c.rect(x * W, (1 - y - h) * H, w * W, h * H); c.clip(); c.translate((x + w / 2) * W, (1 - y - h / 2) * H); f(w * W, h * H); c.restore(); }, f = i.frame || '#1b1d21', a = i.accent || '#e2342b';
    // cam: boyu 1 olan yerin üstünde kalan pay, bakış yatıklaştıkça kayılan renktir
    { const [x, y, w, h] = M.cam, [l, l2] = i.lens, at = t => (1 - y - h * t) * H; if (!i.clear) { const q = c.createLinearGradient(0, at(0), 0, at(1.83)); [[-0.05, light(l2, 0.12)], [0.16, l2], [0.46, mix(l, l2, 0.35)], [0.70, l], [0.95, dark(l, 0.30)], [1.18, l], [1.45, l2], [1.83, light(l2, 0.25)]].forEach(([t, k]) => q.addColorStop(Math.max(0, t / 1.83), k)); c.fillStyle = q; c.fillRect(0, 0, (x + w + 0.02) * W, at(-0.05)); glow(c, W * w * 0.34, at(0.62), W * 0.10, H * 0.20, light(l, 0.5), 0.35, 0.5); } else { const X0 = (x + w * 0.10) * W, Y0 = at(0), Y1 = at(1.05); for (const [o, g, k] of [[0, 0.13, 0.15], [0.17, 0.035, 0.11], [0.60, 0.05, 0.07]]) poly(c, [[X0 + o * w * W, Y0], [X0 + (o + g) * w * W, Y0], [X0 + (o + g + 0.16) * w * W, Y1], [X0 + (o + 0.16) * w * W, Y1]], `rgba(226,240,248,${k})`); const q = c.createLinearGradient(0, at(1.02), 0, at(0.72)); q.addColorStop(0, 'rgba(210,228,238,.20)'); q.addColorStop(1, 'rgba(210,228,238,0)'); c.fillStyle = q; c.fillRect(0, at(1.05), (x + w + 0.02) * W, at(0.72) - at(1.05)); } } // saydam cam: göğün eğik yansıması ve ışıklı üst kenar, yoksa cam yok gibi durur
    { const [x, y, w, h, en, boy] = YAZI; c.clearRect(x * W, (1 - y - h) * H, w * W, h * H); kare([x, y, w, h], (pw, ph) => { c.scale(pw / en, ph / boy); marka(c, i, 0, 0, knott(i) ? 4.2 : 5.4, i.clear ? 'rgba(255,255,255,.42)' : lum(i.lens[0]) > 0.5 ? 'rgba(20,20,24,.6)' : 'rgba(255,255,255,.62)'); }); }
    // çerçevenin yanı: üstte ve altta süngerli hava yarıkları, köşede model adı
    M.yan.forEach((k, s) => kare(k, (pw, ph) => { c.scale((s ? -1 : 1) * pw / 250, ph / 14); const yarik = (x0, x1) => poly(c, [[x0 - 125, 3.6], [x0 - 122, 0], [x1 - 125, 0], [x1 - 128, 3.6]].map(([x, y]) => [x, -y + 1.4]), '#0b0c0e'); for (const [p, q] of [[8, 24], [28, 46], [50, 66], [152, 168], [172, 184]]) yarik(p, q); if (i.clear) return; c.translate(80 - 125, 0); c.scale(s ? -1 : 1, 1); word(c, AD[kalip(i)], 0, 0, 5, { fill: inkOn(f), set: 'text', max: 24 }); })); // saydam camdan yazının tersi görünürdü
    kare(M.kol, (pw, ph) => { c.scale(pw / 32, ph / 52); const z = i.plate || a, y = inkOn(z); if (kalip(i) === 'armeda') { c.rotate(-Math.PI / 2); isaret(c, 0, 0.6, 9.2, y); } else marka(c, i, 0, 0, knott(i) ? 3.4 : 6.2, y); });
  },
};
