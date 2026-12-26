import * as THREE from 'three';
import { onceTexture } from '../core/release.js';
import { t, upper } from '../i18n/index.js';
import { worldWrap } from './kit-mesh.js';
/**
 * Bütün yazılı tabelalar tek doku atlasında, tek ağda toplanır (bir çizim çağrısı).
 * add(...) kuyruğa alır, flush(scene) atlası boyar. Tarayıcı yoksa (testler) sessizce geçer. Yazılar kaynakta İngilizcedir, boyanırken oyunun diline çevrilir;
 * tabloda olmayan söz (dükkân, marka, plaka) olduğu gibi kalır.
 */
const FONT = '"Helvetica Neue", Arial, "Liberation Sans", "DejaVu Sans", sans-serif';
const SERIF = 'Georgia, "Liberation Serif", "DejaVu Serif", serif';
/** Stil başına doku çözünürlüğü (piksel). */
const PX = { street: [288, 88], number: [56, 56], shop: [384, 88], board: [432, 232], clock: [208, 208], service: [256, 56], plaque: [160, 72], warn: [96, 96], trail: [208, 56], plate: [104, 24], flat: [128, 32], sprey: [176, 60], seksek: [72, 176], kedi: [72, 72] };

export function createSigns() {
  const size = 1024, items = [], P = [[-1, -1], [1, -1], [1, 1], [-1, 1]], v = new THREE.Vector3(), n = new THREE.Vector3();
  return {
    items,
    /** matrix: tabelanın merkezi, +z'ye bakar. w,h metre. two: arka yüze de bas. */
    add({ matrix, w, h, style = 'street', text = '', sub = '', bg, fg, two = false, depth = 0.03 }) { items.push({ matrix: matrix.clone(), w, h, style, text, sub, bg, fg, two, depth }); },
    flush(scene) {
      if (!items.length) return null;
      const uniq = new Map(); for (const s of items) { const k = [s.style, s.text, s.sub, s.bg, s.fg].join('|'); s.key = k; if (!uniq.has(k)) uniq.set(k, { ...s }); }
      const cells = [...uniq.values()].sort((a, b) => PX[b.style][1] - PX[a.style][1]); let scale = 1;
      while (!pack(cells, size, scale)) scale *= 0.93;
      let map = null;
      if (typeof document !== 'undefined') {
        const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'); g.fillStyle = '#1747a6'; g.fillRect(0, 0, size, size);
        for (const c of cells) { g.save(); g.beginPath(); g.rect(c.x, c.y, c.pw, c.ph); g.clip(); if (DECAL.has(c.style)) g.clearRect(c.x, c.y, c.pw, c.ph); g.translate(c.x, c.y); g.scale(c.pw / PX[c.style][0], c.ph / PX[c.style][1]); DRAW[c.style](g, PX[c.style][0], PX[c.style][1], { ...c, text: t(c.text), sub: t(c.sub) }); g.restore(); }
        map = onceTexture(new THREE.CanvasTexture(cv)); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
      }
      const pos = [], nor = [], uv = [], idx = [];
      for (const s of items) {
        const c = uniq.get(s.key), e = 1.2, u0 = (c.x + e) / size, u1 = (c.x + c.pw - e) / size, v0 = 1 - (c.y + c.ph - e) / size, v1 = 1 - (c.y + e) / size;
        for (const side of s.two ? [1, -1] : [1]) {
          const o = pos.length / 3; n.set(0, 0, side).transformDirection(s.matrix);
          for (const [a, b] of P) { v.set(a * side * s.w / 2, b * s.h / 2, side * s.depth / 2).applyMatrix4(s.matrix); pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); uv.push(a < 0 ? u0 : u1, b < 0 ? v0 : v1); }
          idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
        }
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
      const mesh = new THREE.Mesh(geo, worldWrap(new THREE.MeshStandardMaterial({ map, roughness: 0.42, metalness: 0, alphaTest: 0.4 }), { var: 0, lean: { map: true, base: 'vec3( 1. )', alpha: '.4', gloss: '.5', grain: 200 } })); mesh.name = 'tabelalar'; mesh.matrixAutoUpdate = false; mesh.receiveShadow = true; scene.add(mesh); items.length = 0; return mesh;
    },
  };
}
/** Zemini saydam, boya ya da tebeşir izleri. */
const DECAL = new Set(['sprey', 'seksek', 'kedi']);
/** Raf yerleşimi: yüksekten alçağa satır satır. */
function pack(cells, size, scale) {
  let x = 0, y = 0, row = 0;
  for (const c of cells) { c.pw = Math.floor(PX[c.style][0] * scale); c.ph = Math.floor(PX[c.style][1] * scale); if (x + c.pw > size) { x = 0; y += row + 2; row = 0; } c.x = x; c.y = y; x += c.pw + 2; row = Math.max(row, c.ph); if (y + row > size) return false; } return true;
}
/** Yazıyı kutuya sığdırır: önce yatay daraltır (en az %72), sonra punto küçültür. */
function fit(g, text, x, y, w, px, style = 'bold', font = FONT) {
  for (;; px -= 1) { g.font = `${style} ${px}px ${font}`; const m = g.measureText(text).width, k = Math.min(1, w / m); if (k > 0.72 || px < 9) { g.save(); g.translate(x, y); g.scale(k, 1); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 0); g.restore(); return px; } }
}
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const screw = (g, x, y, r = 3) => { const s = g.createRadialGradient(x, y, r * 0.6, x, y, r * 2.4); s.addColorStop(0, 'rgba(120,60,20,.55)'); s.addColorStop(1, 'rgba(120,60,20,0)'); g.fillStyle = s; g.fillRect(x - r * 3, y - r * 3, r * 6, r * 6); g.fillStyle = '#c9ccd0'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = '#6a6e74'; g.lineWidth = 1; g.beginPath(); g.moveTo(x - r * 0.7, y - r * 0.7); g.lineTo(x + r * 0.7, y + r * 0.7); g.stroke(); };
function enamel(g, w, h, bg = '#1747a6') {
  const f = g.createLinearGradient(0, 0, w * 0.4, h); f.addColorStop(0, '#2a62c6'); f.addColorStop(0.45, bg); f.addColorStop(1, '#12398a'); g.fillStyle = bg === '#1747a6' ? f : bg; g.fillRect(0, 0, w, h);
}
const DRAW = {
  street(g, w, h, s) {
    enamel(g, w, h); g.strokeStyle = '#fff'; g.lineWidth = 3; rr(g, 7, 7, w - 14, h - 14, 7); g.stroke(); g.fillStyle = '#fff';
    if (s.sub) { fit(g, upper(s.text), w / 2, h * 0.42, w - 50, 36); fit(g, upper(s.sub), w / 2, h * 0.74, w - 80, 14, '600'); } else fit(g, upper(s.text), w / 2, h * 0.53, w - 44, 42);
    for (const [x, y] of [[15, 15], [w - 15, 15], [15, h - 15], [w - 15, h - 15]]) screw(g, x, y, 2.6);
  },
  number(g, w, h, s) { enamel(g, w, h); g.strokeStyle = '#fff'; g.lineWidth = 2.5; rr(g, 4, 4, w - 8, h - 8, 5); g.stroke(); g.fillStyle = '#fff'; fit(g, s.text, w / 2, h * 0.54, w - 18, 30); },
  shop(g, w, h, s) {
    const bg = s.bg || '#7c2f34', fg = s.fg || '#fbf1d8'; g.fillStyle = bg; g.fillRect(0, 0, w, h); const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, 'rgba(255,255,255,.12)'); f.addColorStop(1, 'rgba(0,0,0,.16)'); g.fillStyle = f; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = 2; g.strokeRect(7, 7, w - 14, h - 14); g.lineWidth = 1; g.strokeRect(11, 11, w - 22, h - 22); g.fillStyle = 'rgba(0,0,0,.35)'; const Y = s.sub ? h * 0.42 : h * 0.53, serif = s.text.length % 2 ? SERIF : FONT;
    fit(g, s.text, w / 2 + 2, Y + 2, w - 44, 46, 'bold', serif); g.fillStyle = fg; fit(g, s.text, w / 2, Y, w - 44, 46, 'bold', serif); if (s.sub) fit(g, upper(s.sub), w / 2, h * 0.78, w - 70, 14, '600');
  },
  board(g, w, h, s) {
    const bg = s.bg || '#ffc629', fg = s.fg || '#14202b'; g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(w * 0.8, h * 0.42, 62, 0, 7); g.fill();
    g.fillStyle = '#c8502b'; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * 0.86); g.lineTo(w * 0.55, h * 0.8); g.quadraticCurveTo(w * 0.72, h * 0.76, w * 0.78, h * 0.6); g.lineTo(w * 0.8, h); g.fill();
    bikeArt(g, w * 0.83, h * 0.36, 0.95, fg); g.fillStyle = fg; g.save(); g.translate(20, 0); lines(g, s.text, w * 0.56).forEach((q, i, a) => { g.font = `900 ${a.length > 2 ? 32 : 38}px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(q, 0, h * (0.2 + i * 0.165)); }); g.restore();
    if (s.sub) { g.fillStyle = '#fff'; g.save(); fit(g, s.sub, w * 0.3, h * 0.915, w * 0.5, 17, '700'); g.restore(); }
  },
  clock(g, w, h) {
    const c = w / 2; g.fillStyle = '#d8b886'; g.fillRect(0, 0, w, h); g.fillStyle = '#23272b'; g.beginPath(); g.arc(c, c, c - 2, 0, 7); g.fill(); g.fillStyle = '#fbf7ee'; g.beginPath(); g.arc(c, c, c - 9, 0, 7); g.fill();
    g.strokeStyle = '#14202b'; g.lineWidth = 1.5; g.beginPath(); g.arc(c, c, c - 14, 0, 7); g.stroke();
    for (let i = 0; i < 60; i++) { const a = i * Math.PI / 30, r0 = c - (i % 5 ? 19 : 25); g.lineWidth = i % 5 ? 1.5 : 4; g.beginPath(); g.moveTo(c + Math.sin(a) * r0, c - Math.cos(a) * r0); g.lineTo(c + Math.sin(a) * (c - 14), c - Math.cos(a) * (c - 14)); g.stroke(); }
    g.fillStyle = '#14202b'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold 23px ${SERIF}`; ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((q, i) => { g.save(); g.translate(c, c); g.rotate(i * Math.PI / 6); g.fillText(q, 0, -(c - 39)); g.restore(); });
  },
  service(g, w, h, s) { g.fillStyle = s.bg || '#fbf7ee'; g.fillRect(0, 0, w, h); g.fillStyle = s.fg || '#1747a6'; fit(g, upper(s.text), w / 2, h * 0.54, w - 16, 36, '900'); },
  plaque(g, w, h, s) { g.fillStyle = '#e9e2d2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8d8268'; g.lineWidth = 2; g.strokeRect(4, 4, w - 8, h - 8); g.fillStyle = '#5a4b33'; fit(g, upper(s.text), w / 2, h * 0.38, w - 24, 22, 'bold', SERIF); fit(g, s.sub, w / 2, h * 0.72, w - 40, 15, 'italic', SERIF); },
  warn(g, w, h, s) {
    g.fillStyle = '#e8e6df'; g.fillRect(0, 0, w, h); g.fillStyle = s.bg || '#ffc629'; g.fillRect(4, 4, w - 8, h - 8); g.strokeStyle = '#14202b'; g.lineWidth = 3; g.strokeRect(8, 8, w - 16, h - 16); bikeArt(g, w / 2, h * 0.38, 0.42, '#14202b'); g.fillStyle = '#14202b'; fit(g, upper(s.text), w / 2, h * 0.76, w - 24, 17, '900');
  },
  trail(g, w, h, s) { g.fillStyle = '#7a5537'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(40,22,10,.35)'; for (let i = 0; i < 9; i++) { g.lineWidth = 1 + (i % 3); g.beginPath(); g.moveTo(0, i * 7 + 2); g.bezierCurveTo(w * 0.3, i * 7 - 3, w * 0.6, i * 7 + 8, w, i * 7 + 1); g.stroke(); } g.fillStyle = s.bg || '#c8502b'; g.fillRect(0, 0, 14, h); g.fillStyle = '#fbf1d8'; fit(g, s.text, w / 2 + 8, h * 0.54, w - 38, 29, '800'); },
  plate(g, w, h, s) { g.fillStyle = '#f7f7f4'; g.fillRect(0, 0, w, h); g.fillStyle = '#1747a6'; g.fillRect(0, 0, 11, h); g.fillStyle = '#15171a'; fit(g, s.text, w / 2 + 6, h * 0.55, w - 20, 20); },
  sprey(g, w, h, s) { // duvar yazısı: açık renk kenar, dolgu, alttan akan boya
    const col = s.bg || '#1773b8'; g.save(); g.translate(w / 2, h / 2); g.rotate(-0.04); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; let px = 44; const two = s.sub ? 0.72 : 1; do g.font = `italic 900 ${px--}px ${FONT}`; while (g.measureText(s.text).width > w - 22);
    px = Math.min(px, 40 * two); g.font = `italic 900 ${px}px ${FONT}`; const y = s.sub ? -9 : 0; g.strokeStyle = '#f7f1e2'; g.lineWidth = 9; g.strokeText(s.text, 0, y); g.fillStyle = col; g.fillText(s.text, 0, y); const m = g.measureText(s.text).width / 2; for (let i = 0; i < 4; i++) { const x = -m + (i * 2 + 1) * m / 4.3; g.fillRect(x, y + px * 0.3, 3, 7 + (i * 5) % 9); }
    if (s.sub) { g.font = `italic 700 14px ${FONT}`; g.lineWidth = 5; g.strokeText(s.sub, 8, 19); g.fillStyle = '#22303a'; g.fillText(s.sub, 8, 19); } g.restore();
  },
  seksek(g, w, h) { // tebeşirle çizilmiş seksek
    g.strokeStyle = g.fillStyle = '#fdfaf0'; g.lineWidth = 3.6; g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 17px ${FONT}`; const c = 25, x = w / 2; let y = h - 4, n = 1;
    for (const k of [1, 1, 2, 1, 2]) { y -= c; for (let i = 0; i < k; i++) { const X = k === 1 ? x - c / 2 : x - c + i * c; g.strokeRect(X + ((n * 7) % 3 - 1), y, c, c); g.fillText(String(n++), X + c / 2, y + c / 2 + 1); } }
    g.beginPath(); g.arc(x, y, c, Math.PI, 0); g.closePath(); g.stroke(); g.fillText(String(n), x, y - 10);
  },
  kedi(g, w, h, s) { // şablonla basılmış kedi
    g.fillStyle = s.bg || '#22303a'; g.beginPath(); g.ellipse(34, 50, 17, 18, 0, 0, 7); g.fill(); g.beginPath(); g.arc(34, 25, 13, 0, 7); g.fill(); for (const e of [-1, 1]) { g.beginPath(); g.moveTo(34 + e * 13, 24); g.lineTo(34 + e * 12, 5); g.lineTo(34 + e * 2, 14); g.fill(); }
    g.strokeStyle = g.fillStyle; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(48, 62); g.quadraticCurveTo(68, 60, 60, 38); g.stroke(); g.fillStyle = '#ffc629'; for (const e of [-1, 1]) { g.beginPath(); g.arc(34 + e * 5, 24, 2.6, 0, 7); g.fill(); }
  },
  flat(g, w, h, s) { g.fillStyle = s.bg || '#14202b'; g.fillRect(0, 0, w, h); g.fillStyle = s.fg || '#fff'; fit(g, s.text, w / 2, h * 0.54, w - 12, 22); },
};
function lines(g, text, w) { g.font = `900 32px ${FONT}`; const out = []; let cur = ''; for (const q of text.split(' ')) { const n = cur ? cur + ' ' + q : q; if (cur && g.measureText(n).width > w) { out.push(cur); cur = q; } else cur = n; } out.push(cur); return out.slice(0, 4); }
/** Havada bisikletçi silüeti. */
function bikeArt(g, x, y, s, col) {
  g.save(); g.translate(x, y); g.scale(s, s); g.rotate(-0.3); g.strokeStyle = g.fillStyle = col; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 5; for (const X of [-28, 28]) { g.beginPath(); g.arc(X, 22, 16, 0, 7); g.stroke(); }
  g.lineWidth = 4; g.beginPath(); g.moveTo(-28, 22); g.lineTo(-4, 24); g.lineTo(20, 2); g.lineTo(28, 22); g.moveTo(-4, 24); g.lineTo(-10, 4); g.lineTo(20, 2); g.lineTo(18, -8); g.lineTo(26, -10); g.stroke();
  g.lineWidth = 9; g.beginPath(); g.moveTo(-22, -14); g.lineTo(-2, -28); g.lineTo(8, -14); g.lineTo(20, -9); g.moveTo(-22, -14); g.lineTo(-4, -2); g.lineTo(-6, 20); g.stroke(); g.beginPath(); g.arc(8, -38, 10, 0, 7); g.fill(); g.fillRect(8, -44, 16, 5); g.restore();
}
