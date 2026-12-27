/** Dizlik boyası. Kare: sol yarı diz kapağı, sağ yarı kaval plakası (metre çatkısı: x ortadan dışa, y yerden yukarı). Örgü kılıf ve köpük petekler düz renktir. */
import { pack } from '../packs.js';
import { BIND, L } from '../rider-rig.js';
import { dark, inkOn, light, line, lum, mix, word } from './boya.js';

/** Dirseklik giyiliyor mu: tam zırhın kendi dirsekliği vardır. */
export const elbows = g => !!g?.pads?.elbow && g.armor?.style !== 'suit';
const T0 = 0.190, T1 = 0.400, NT = 14, NA = 24;
/** Bağlama uzayındaki noktanın koldaki yeri: s omuzdan uzaklık, r eksenden uzaklık, a çevredeki açı, c eksenin o noktası. */
function onArm(x, y, z, o) {
  const S = BIND.shoulder, E = BIND.elbow, up = (x - S.x) * BIND.armDir.x + (y - S.y) * BIND.armDir.y + (z - S.z) * BIND.armDir.z, D = up < L.upper ? BIND.armDir : BIND.foreDir, C = up < L.upper ? S : E, t = up < L.upper ? up : Math.max(0, (x - E.x) * D.x + (y - E.y) * D.y + (z - E.z) * D.z);
  o.s = up < L.upper ? up : L.upper + t; o.c = [C.x + D.x * t, C.y + D.y * t, C.z + D.z * t]; const q = [x - o.c[0], y - o.c[1], z - o.c[2]]; o.r = Math.hypot(...q); o.a = (Math.atan2(q[2], -q[0] * D.y + q[1] * D.x) / (2 * Math.PI) + 1) * NA % NA; return o;
}
const hid = {};
/** Kolluğun altında kalan kumaş ve ten çizilmez: kol bükülünce içinden çıkıyordu. (rider-build.js keep) */
export const bare = (x, y, z) => { if (x > -0.28 && x < 0.28) return true; onArm(Math.abs(x), y, z, hid); return hid.s < T0 + 0.016 || hid.s > T1 - 0.016 || hid.r > 0.12; };
let table = null;
/** Uzun kolun dirseklik altında ezilmesi: kumaş kolluğun içinde kalır, iki ucunda yeniden bollaşır. p bağlama uzayında bir nokta, yerinde değişir (rider-build.js fit.pull). */
export function cuff() {
  if (table) return table; const P = pack('diz'), g = P.get('dirsek', 0), R = new Float32Array(NT * NA).fill(9), o = {}, lim = (i, j) => R[Math.max(0, Math.min(NT - 1, i)) * NA + (j + NA) % NA];
  for (let k = 0; k < g.nv; k++) { if (!/^knit/.test(P.mats[g.raw[k * 24 + 6]])) continue; const h = k * 12, x = g.o[0] + g.u16[h] * g.s; if (x < 0) continue; onArm(x, g.o[1] + g.u16[h + 1] * g.s, g.o[2] + g.u16[h + 2] * g.s, o); const c = Math.max(0, Math.min(NT - 1, Math.floor((o.s - T0) / (T1 - T0) * NT))) * NA + Math.floor(o.a) % NA; R[c] = Math.min(R[c], o.r); }
  for (let pass = 0; pass < NA && R.some(v => v > 8); pass++) { const Q = R.slice(); for (let i = 0; i < NT; i++) for (let j = 0; j < NA; j++) if (Q[i * NA + j] > 8) { const at = (a, b) => (a < 0 || a >= NT ? 9 : Q[a * NA + (b + NA) % NA]), v = [at(i, j - 1), at(i, j + 1), at(i - 1, j), at(i + 1, j)].filter(v => v < 8); if (v.length) R[i * NA + j] = v.reduce((a, b) => a + b) / v.length; } }
  return table = p => {
    const e = Math.sign(p[0]) || 1; if (Math.abs(p[0]) < 0.28) return; onArm(p[0] * e, p[1], p[2], o); const out = Math.max(0, T0 - o.s, o.s - T1); if (out > 0.06 || o.r < 0.01) return;
    const f = (o.s - T0) / (T1 - T0) * NT - 0.5, i = Math.floor(f), t = f - i, a = o.a - 0.5, j = Math.floor(a), u = a - j, m = (lim(i, j) * (1 - u) + lim(i, j + 1) * u) * (1 - t) + (lim(i + 1, j) * (1 - u) + lim(i + 1, j + 1) * u) * t - 0.0028 + out * 0.55 + 5 * Math.max(0, out - 0.03) ** 1.5;
    if (o.r > m && o.r < m + 0.09) { const k = m / o.r; p[0] = (o.c[0] + (p[0] * e - o.c[0]) * k) * e; p[1] = o.c[1] + (p[1] - o.c[1]) * k; p[2] = o.c[2] + (p[2] - o.c[2]) * k; }
  };
}

export default {
  pack: 'diz', box: [0, 0, 0.5, 0.25],
  parts: (i, g) => ({ soft: [['yumusak', g?.pants.style === 'short' ? 'sort' : null]], hard: [['sert'], ...(elbows(g) ? [['dirsek']] : [])] })[i.style] || [], // şortun altında üst kenar içeri çekilir; dirseklik uzun kolun da üstüne takılır, kumaş altında ezilir (cuff)
  mats: i => {
    const [a, b] = i.colors || ['#1a1c1f', '#4d535a'], k = lum(a) < 0.25 ? light(a, 0.05) : '#26292e';
    return {
      plate: { color: a, rough: 0.36, coat: 0.45, kind: 1 }, plateB: { color: b, rough: 0.40, coat: 0.35 }, pad: { color: i.style === 'soft' ? mix(a, '#000000', 0.18) : k, rough: 0.92 }, padB: { color: b, rough: 0.88 },
      strap: { color: '#17181b', rough: 0.85 }, velcro: { color: b, rough: 0.9 }, mesh: { color: '#1c1e22', rough: 0.95 }, knit: { color: a, rough: 0.95, kind: 4, freq: 260 }, knitB: { color: b, rough: 0.95, kind: 4, freq: 220 }, metal: { color: '#b9bdc2', rough: 0.3, metal: 1 },
    };
  },
  paint(c, i, W, H, meta) {
    if (i.style !== 'hard') return; const [a, b] = i.colors, ink = inkOn(a), low = lum(a) > 0.5 ? dark(a, 0.18) : light(a, 0.09);
    /** Kareyi metre çatkısına çevirir (y yukarı). */
    const inBox = (k, [w, y0, y1], fn) => { c.save(); c.beginPath(); c.rect(k * W / 2, 0, W / 2, H); c.clip(); c.transform(W / 4 / w, 0, 0, -H / (y1 - y0), (k + 0.5) * W / 2, H + y0 * H / (y1 - y0)); fn(); c.restore(); };
    inBox(0, meta.kapak, () => { // kapak: üst alında koyu alan, iki yanda ince çizgi, altta küçük yazı
      c.fillStyle = low; c.beginPath(); c.moveTo(-0.06, 0.60); c.lineTo(0.06, 0.60); c.lineTo(0.040, 0.553); c.lineTo(-0.040, 0.553); c.fill();
      for (const s of [-1, 1]) line(c, [[s * 0.060, 0.553], [s * 0.0405, 0.5485], [s * 0.0250, 0.5485]], 0.0022, b);
      c.save(); c.scale(1, -1); word(c, 'VULPA', 0, -0.4560, 0.0090, { fill: ink, skew: 0.12 }); c.restore();
    });
    inBox(1, meta.kaval, () => { // kaval: ortada boydan şerit, dikey yazı
      for (const s of [-1, 1]) line(c, [[s * 0.0105, 0.415], [s * 0.0090, 0.235]], 0.0019, b);
      c.save(); c.translate(0, 0.330); c.rotate(-Math.PI / 2); c.scale(1, -1); word(c, 'VULPA', 0, 0, 0.0125, { fill: ink, skew: 0.12 }); c.restore();
    });
  },
};
