/** Dizlik boyası. Kare: sol yarı diz kapağı, sağ yarı kaval plakası (metre çatkısı: x ortadan dışa, y yerden yukarı). Örgü kılıf ve köpük petekler düz renktir. */
import { dark, inkOn, light, line, lum, mix, word } from './boya.js';

export default {
  pack: 'diz', box: [0, 0, 0.5, 0.25],
  parts: (i, g) => ({ soft: [['yumusak', g?.pants.style === 'short' ? 'sort' : null]], hard: [['sert'], ...(i.elbow && g?.jersey.sleeve === 'short' && g.armor.style !== 'suit' ? [['dirsek']] : [])] })[i.style] || [], // şortun altında üst kenar içeri çekilir; dirseklik uzun kollunun altında kalır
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
