/** Çıkartma atlası: beyaz yazı/şekiller; rengi köşe rengi verir. Bütün yazılar canvas ile üretilir. */
import * as THREE from 'three';
const W = 1024, H = 512, box = (x, y, w, h) => [(x + 2) / W, 1 - (y + h - 2) / H, (x + w - 2) / W, 1 - (y + 2) / H];
const AREA = { name: [0, 0, 1024, 150], stripes: [0, 152, 700, 84], small: [704, 152, 320, 84], bars: [0, 240, 420, 76], solid: [430, 246, 60, 60], tire: [0, 320, 1024, 72], rim: [0, 396, 640, 60], fork: [644, 396, 380, 60] };
export const RECT = Object.fromEntries(Object.entries(AREA).map(([k, a]) => [k, box(...a)]));

function fit(g, text, x, y, w, h, { font = '900', slant = -0.2, space = 0, size = 0.8 } = {}) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.font = `${font} ${h * size}px "Arial Black", "Helvetica Neue", Arial, sans-serif`; if ('letterSpacing' in g) g.letterSpacing = space + 'px';
  const m = g.measureText(text), sk = Math.abs(slant) * h, k = Math.min(1.75, (w - sk - 12) / m.width); g.translate(x + w / 2, y + h * 0.5); g.transform(1, 0, slant, 1, 0, 0); g.scale(k, 1); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'miter'; g.lineWidth = h * 0.035; g.strokeStyle = g.fillStyle = '#fff'; g.fillText(text, 0, h * 0.075); g.strokeText(text, 0, h * 0.075); g.restore();
}
export function decalTexture(o, tireName) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = '#fff';
  const up = s => s.toLocaleUpperCase('tr'), [first, ...rest] = o.name.split(' '); g.clearRect(0, 0, W, H);
  fit(g, up(first.length < 5 ? o.name : first), 0, 3, 1024, 144, { space: 14, size: 0.86 });
  { const [x, y, w, h] = AREA.stripes; for (let k = 0; k < 9; k++) { const t = k / 9, x0 = x + 30 + t * (w - 90), wd = 58 * (1 - t) + 6; g.beginPath(); g.moveTo(x0, y + h); g.lineTo(x0 + wd, y + h); g.lineTo(x0 + wd + 26, y); g.lineTo(x0 + 26, y); g.fill(); } g.fillRect(x + 6, y + h - 12, w - 60, 6); }
  fit(g, rest.length ? up(rest.join(' ')) : 'JUNIOR', ...AREA.small, { slant: -0.12 });
  { const [x, y, w, h] = AREA.bars; g.beginPath(); g.moveTo(x + 6, y + h * 0.3); g.lineTo(x + w - 20, y + h * 0.42); g.lineTo(x + w - 20, y + h * 0.58); g.lineTo(x + 6, y + h * 0.7); g.fill(); }
  g.fillRect(...AREA.solid);
  fit(g, `${up(tireName)}   ·   TUBELESS   ·   JUNIOR`, ...AREA.tire, { slant: 0, space: 6 });
  fit(g, `JUNIOR   ${o.R < 0.34 ? '26' : o.R > 0.362 ? '29' : '27.5'}   FREERIDE`, ...AREA.rim, { slant: 0, space: 10 });
  fit(g, `${o.dual ? 'ZİRVE' : 'YAMAÇ'} ${Math.round(o.geo.travelF * 1000)}`, ...AREA.fork, { slant: -0.15 });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t;
}
