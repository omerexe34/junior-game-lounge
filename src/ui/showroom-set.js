import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng, noise2 } from '../core/math.js';
import { t, upper } from '../i18n/index.js';

/** Dükkânın durağan dekoru. Malzeme başına tek ağ: bütün oda birkaç çizim çağrısıdır. */
const canvasTex = (w, h, draw, rx = 1, ry = 1) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; return t;
};
/** Boyayı ve betonu canlı tutan hafif leke. */
function grime(g, w, h, amount, seed = 1, s = 5) {
  const im = g.getImageData(0, 0, w, h), d = im.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, n = (noise2(x / w * s + seed, y / h * s) - 0.5) * 0.7 + (noise2(x * 0.5 + seed, y * 0.5) - 0.5) * 0.3, k = 1 + n * amount; d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; }
  g.putImageData(im, 0, 0);
}
const rubber = () => canvasTex(256, 256, (g, w) => {
  g.fillStyle = '#4b4d50'; g.fillRect(0, 0, w, w); const n = 8, s = w / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = (i + 0.5) * s, y = (j + 0.5) * s; g.fillStyle = '#3a3c3f'; g.beginPath(); g.arc(x + 1, y + 1.5, s * 0.31, 0, 7); g.fill(); g.fillStyle = '#5b5e61'; g.beginPath(); g.arc(x, y, s * 0.28, 0, 7); g.fill(); }
  grime(g, w, w, 0.35, 3, 4);
}, 7, 7);
const wallTex = () => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#c9c3b4'; g.fillRect(0, 0, w, h); const y = h * (1 - 1.32 / 3.3); g.fillStyle = '#58748a'; g.fillRect(0, y, w, h); g.fillStyle = '#2a3d4c'; g.fillRect(0, y - 5, w, 9);
  grime(g, w, h, 0.16, 9, 6); const r = rng(4); g.fillStyle = '#d8ceb8'; for (let i = 0; i < 9; i++) g.fillRect(r() * w, y + 20 + r() * (h - y - 30), 3 + r() * 9, 2 + r() * 5);
});
const pegTex = () => canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#6c8093'; g.fillRect(0, 0, w, h); grime(g, w, h, 0.2, 5, 9); g.fillStyle = '#2f3e4b'; for (let x = 8; x < w; x += 16) for (let y = 8; y < h; y += 16) { g.beginPath(); g.arc(x, y, 1.9, 0, 7); g.fill(); } }, 3.4 / 1.0, 1.5 / 0.5);
const woodTex = () => canvasTex(256, 256, (g, w, h) => { const r = rng(8); for (let i = 0; i < 4; i++) { g.fillStyle = ['#9b6a3e', '#a8764a', '#8f5f36', '#a2703f'][i]; g.fillRect(0, i * 64, w, 64); g.fillStyle = '#4e321b'; g.fillRect(0, i * 64, w, 2); } g.globalAlpha = 0.25; for (let i = 0; i < 120; i++) { g.strokeStyle = r.chance(0.5) ? '#5d3c20' : '#c4925c'; g.beginPath(); const y = r() * h; g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + r.range(-4, 4), w * 0.6, y + r.range(-4, 4), w, y); g.stroke(); } g.globalAlpha = 1; });
/** Garajın tabelası: mürekkep levha, adı addaki harflerle; numarası yarış plakası gibi beyaz, yatık kenarlı gözde. */
const signTex = () => canvasTex(768, 160, (g, w, h) => {
  const all = upper(t('Garage 48')), no = all.match(/\d+/)?.[0] || '', name = all.replace(no, '').trim(), box = no ? 214 : 0; g.fillStyle = '#14202b'; g.fillRect(0, 0, w, h);
  g.font = '700 128px "Sofia Dar", "Arial Black", Arial, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText(name, (w - box) / 2, h / 2 + 8, w - box - 60); if (!no) return;
  g.beginPath(); g.moveTo(w - box + 42, 0); g.lineTo(w, 0); g.lineTo(w, h); g.lineTo(w - box, h); g.fill(); g.fillStyle = '#14202b'; g.fillText(no, w - box / 2 + 12, h / 2 + 8, box - 60);
});

/**
 * Odanın bütün yüzeyleri tek, bütün ışıltıları (lamba, pencere, yer gölgesi) ikinci bir gölgelendiriciyle çizilir: telefonda her yeni gölgelendirici derlenirken beklenir.
 * Bunun için hepsinin dokusu ve köşe rengi vardır; olmayana düz beyaz verilir.
 */
let white = null; const blank = () => { if (!white) { white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.colorSpace = THREE.SRGBColorSpace; white.needsUpdate = true; } return white; };
export const surface = o => new THREE.MeshStandardMaterial({ map: blank(), vertexColors: true, ...o });
export const shine = o => new THREE.MeshBasicMaterial({ map: blank(), transparent: true, toneMapped: false, ...o });
export function tint(geo, color = '#fff') { const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; }

/**
 * Odanın ışığı köşe rengine pişer: bisikletin arkasında geniş, yumuşak bir ışık havuzu, kenarlara doğru loşluk, tezgâh altında gölge. Dekor hep bisikletten sönüktür,
 * göz önce onu görür; ekran kartına bedeli yoktur. Uzaktaki renk biraz da odanın petrol tonuna çekilir: takımların alacası bisikletin boyasıyla yarışmaz.
 */
const HAZE = new THREE.Color('#5b6c7c');
function bake(geo, haze = 0, gain = 1) {
  const p = geo.attributes.position, c = geo.attributes.color.array;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), under = (z < -1.5 && y < 0.88 ? 0.6 : 1) * gain, w = Math.exp(-((x / 1.7) ** 2) - ((y - 1.05) / 1.1) ** 2 - (Math.max(0, z - 0.4) / 1.8) ** 2) * 0.5, l = Math.exp(-(((Math.abs(x) - 1.15) / 0.6) ** 2) - ((y - 2.15) / 0.75) ** 2 - (Math.max(0, z) / 1.5) ** 2) * 0.46, o = i * 3; // w: havuz, l: iki lambanın altı; loş yer serin kalır
    c[o] = (c[o] + (HAZE.r - c[o]) * haze) * (0.065 + w * 1.06 + l * 1.3) * under; c[o + 1] = (c[o + 1] + (HAZE.g - c[o + 1]) * haze) * (0.075 + w + l * 0.95) * under; c[o + 2] = (c[o + 2] + (HAZE.b - c[o + 2]) * haze) * (0.085 + w * 0.9 + l * 0.55) * under;
  }
  return geo;
}
/** Parça toplayıcı: add(geometri, malzeme, renk, konum, dönüş, ölçek). */
function collector() {
  const bins = {}, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
  return {
    bins,
    add(geo, mat, color, [x, y, z], [rx, ry, rz] = [0, 0, 0], k = 1) {
      const g = geo.clone(); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); g.applyMatrix4(m.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s.setScalar(k))); (bins[mat] ||= []).push(mat === 'glow' ? tint(g, color) : bake(tint(g, color), 0.35, mat === 'metal' ? 0.45 : 1)); // metal çevreyi yansıtır, köşe rengi az kısar
    },
  };
}
const cut = l => Math.ceil(l / 0.45), box = (w, h, d) => new THREE.BoxGeometry(w, h, d, cut(w), cut(h), cut(d)), // uzun parça bölünür: pişen ışık köşeden köşeye akar
  cyl = (r0, r1, h, n = 14) => new THREE.CylinderGeometry(r0, r1, h, n), tor = (r, t, a = 8, b = 40) => new THREE.TorusGeometry(r, t, a, b);
const extrude = (pts, d = 0.012) => { const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 1 }); };
/** Açık ağızlı anahtar; L boy (m). */
function spanner(L) { const r = L * 0.13, p = []; for (const [cy, dir] of [[L / 2, 1], [-L / 2, -1]]) { const a0 = dir > 0 ? -1.15 : Math.PI - 1.15; for (let i = 0; i <= 12; i++) { const a = a0 + (i / 12) * 5.44; if (i === 6) p.push([Math.cos(a) * r * 0.25, cy + Math.sin(a) * r * 0.25]); const jaw = i === 5 || i === 7 ? 1.02 : 1; p.push([Math.cos(a) * r * jaw, cy + Math.sin(a) * r * jaw]); } } return extrude(p); }

/** Üreteç (core/slice.js): dekoru sahneye ekler. */
export function* buildSet(scene) {
  const C = collector(), { add } = C, r = rng(12), WALL = -2.3, steel = '#b9bfc4', dark = '#2a2d31', red = '#c0402a', wood = '#ffffff';
  // --- Tezgâh ve çekmeceler ---
  add(box(3.7, 0.07, 0.74), 'wood', wood, [0.1, 0.93, WALL + 0.38]); for (const x of [-1.7, 1.9]) add(box(0.09, 0.9, 0.64), 'wood', '#cdbfae', [x, 0.45, WALL + 0.38]);
  add(box(1.05, 0.84, 0.6), 'paint', '#24405c', [1.25, 0.46, WALL + 0.38]); for (let i = 0; i < 5; i++) { const y = 0.78 - i * 0.155; add(box(0.99, 0.135, 0.02), 'paint', '#2f5273', [1.25, y, WALL + 0.69]); add(box(0.7, 0.018, 0.03), 'metal', steel, [1.25, y + 0.045, WALL + 0.705]); }
  add(box(2.2, 0.04, 0.6), 'wood', '#cdbfae', [-0.45, 0.3, WALL + 0.36]);
  for (let i = 0; i < 5; i++) add(box(0.3, 0.2 + r() * 0.1, 0.36), 'paint', r.pick(['#b98a55', '#a77a48', '#c79a62']), [-1.35 + i * 0.4, 0.44, WALL + 0.36], [0, r.range(-0.1, 0.1), 0]);
  // mengene, yağdanlık, teneke, telsiz radyo
  add(box(0.14, 0.12, 0.2), 'paint', '#2f5f9c', [-1.35, 1.03, WALL + 0.6]); add(box(0.2, 0.08, 0.05), 'metal', '#8f959b', [-1.35, 1.12, WALL + 0.66]); add(box(0.2, 0.08, 0.05), 'metal', '#8f959b', [-1.35, 1.12, WALL + 0.74]); add(cyl(0.012, 0.012, 0.26), 'metal', steel, [-1.35, 1.02, WALL + 0.82], [0, 0, Math.PI / 2]);
  add(cyl(0.05, 0.06, 0.13), 'paint', '#d9a520', [-0.9, 1.03, WALL + 0.45]); add(cyl(0.004, 0.02, 0.17), 'metal', steel, [-0.87, 1.17, WALL + 0.45], [0, 0, -0.35]);
  for (let i = 0; i < 4; i++) add(cyl(0.045, 0.045, 0.16), 'paint', ['#e0622a', '#12a0a8', '#f0ede4', '#1747a6'][i], [-0.66 + i * 0.12, 1.045, WALL + 0.3]);
  add(box(0.34, 0.2, 0.12), 'paint', '#7a4b2c', [1.55, 1.065, WALL + 0.25]); add(cyl(0.065, 0.065, 0.02, 20), 'paint', '#e6dcc4', [1.47, 1.065, WALL + 0.312], [Math.PI / 2, 0, 0]); add(cyl(0.004, 0.004, 0.42, 6), 'metal', steel, [1.66, 1.36, WALL + 0.2], [0, 0, -0.3]);
  add(tor(0.09, 0.012, 6, 24), 'metal', '#8f959b', [0.55, 0.978, WALL + 0.42], [Math.PI / 2, 0, 0]); add(cyl(0.055, 0.045, 0.085, 18), 'paint', '#f4efe2', [0.25, 1.01, WALL + 0.5]);
  yield;
  // --- Takım panosu ---
  const px = 0.1, py = 1.86, pw = 3.4, ph = 1.36, zf = WALL + 0.07; for (const [w, h, x, y] of [[pw + 0.1, 0.06, 0, ph / 2], [pw + 0.1, 0.06, 0, -ph / 2], [0.06, ph, pw / 2, 0], [0.06, ph, -pw / 2, 0]]) add(box(w, h, 0.06), 'wood', '#b9a48c', [px + x, py + y, WALL + 0.045]);
  for (let i = 0; i < 9; i++) add(spanner(0.17 + i * 0.028), 'metal', steel, [px - 1.52 + i * 0.105, py + 0.42 - i * 0.014, zf]);
  for (let i = 0; i < 6; i++) { const x = px - 0.42 + i * 0.1, l = 0.12 + (i % 3) * 0.03; add(cyl(0.018, 0.015, 0.1, 8), 'paint', i % 2 ? red : '#1747a6', [x, py + 0.47, zf + 0.02]); add(cyl(0.006, 0.006, l, 6), 'metal', steel, [x, py + 0.42 - l / 2, zf + 0.02]); }
  const hammer = (x, y, a, head) => { const s = Math.sin(a), c = Math.cos(a); add(cyl(0.014, 0.018, 0.34, 8), 'wood', '#e8d3b4', [x, y, zf + 0.03], [0, 0, a]); add(box(0.15, 0.05, 0.05), head === 'k' ? 'paint' : 'metal', head === 'k' ? dark : '#7f868d', [x - s * 0.17, y + c * 0.17, zf + 0.03], [0, 0, a]); }; hammer(px + 0.4, py + 0.36, 0.06); hammer(px + 0.62, py + 0.36, -0.05, 'k');
  add(tor(0.17, 0.012, 6, 36), 'metal', steel, [px + 0.98, py + 0.36, zf + 0.02]); add(tor(0.13, 0.03, 6, 30), 'metal', '#6f767c', [px + 1.4, py + 0.4, zf + 0.02]); add(tor(0.075, 0.014, 6, 24), 'metal', '#d8a62a', [px + 1.4, py + 0.4, zf + 0.03]);
  yield;
  // pense, zincir sökücü, testere, pompa
  for (let i = 0; i < 3; i++) { const x = px - 1.45 + i * 0.24, c = [red, '#1747a6', '#d9a520'][i]; for (const s of [-1, 1]) add(extrude([[0, 0], [s * 0.035, -0.05], [s * 0.05, -0.19], [s * 0.03, -0.195], [s * 0.012, -0.05]], 0.014), 'paint', c, [x, py - 0.17, zf]); add(extrude([[-0.02, 0], [0.02, 0], [0.012, 0.09], [-0.012, 0.09]], 0.014), 'metal', '#8f959b', [x, py - 0.18, zf]); }
  add(extrude([[0, 0], [0.42, 0.03], [0.42, 0.045], [0, 0.11]], 0.004), 'metal', steel, [px - 0.55, py - 0.34, zf]); add(extrude([[0, -0.02], [-0.12, 0], [-0.13, 0.1], [0, 0.12]], 0.02), 'wood', '#d3a878', [px - 0.55, py - 0.34, zf]);
  add(cyl(0.02, 0.02, 0.5, 12), 'paint', '#1747a6', [px + 0.25, py - 0.33, zf + 0.03]); add(cyl(0.012, 0.012, 0.16, 8), 'metal', steel, [px + 0.25, py - 0.02, zf + 0.03]); add(box(0.18, 0.028, 0.028), 'paint', dark, [px + 0.25, py + 0.06, zf + 0.03]);
  for (let i = 0; i < 7; i++) { const x = px + 0.48 + i * 0.055, l = 0.09 + i * 0.022; add(cyl(0.004 + i * 0.0007, 0.004 + i * 0.0007, l, 6), 'metal', '#5f666d', [x, py - 0.12 - l / 2, zf + 0.012]); add(cyl(0.004 + i * 0.0007, 0.004 + i * 0.0007, 0.035, 6), 'metal', '#5f666d', [x + 0.015, py - 0.12, zf + 0.012], [0, 0, Math.PI / 2]); }
  add(tor(0.15, 0.011, 6, 34), 'paint', dark, [px + 1.1, py - 0.3, zf + 0.02]); add(tor(0.14, 0.011, 6, 34), 'paint', dark, [px + 1.12, py - 0.31, zf + 0.035]); add(tor(0.145, 0.009, 6, 34), 'paint', '#c8502b', [px + 1.42, py - 0.3, zf + 0.02]);
  yield;
  // --- Duvarda lastikler (sol) ve raflar (sağ) ---
  for (let i = 0; i < 4; i++) { const x = -2.35 - (i % 2) * 0.72, y = i < 2 ? 2.35 : 1.6; add(tor(0.31, 0.034, 10, 48), 'rubber', i === 2 ? '#8a6845' : '#2a2b2d', [x, y, WALL + 0.06]); add(tor(0.3, 0.028, 8, 48), 'rubber', '#232426', [x + 0.02, y - 0.01, WALL + 0.12]); add(cyl(0.012, 0.012, 0.18, 8), 'metal', steel, [x, y + 0.27, WALL + 0.08], [Math.PI / 2, 0, 0]); }
  for (const y of [1.15, 1.7, 2.25]) { add(box(1.5, 0.04, 0.36), 'wood', '#d9c7ae', [2.95, y, WALL + 0.2]); let x = 2.27; while (x < 3.6) { const w = r.range(0.12, 0.26), h = r.range(0.14, 0.34); add(box(w, h, 0.26), 'paint', r.pick(['#cdb98f', '#b99a68', '#1747a6', '#d8cdb6', '#2f6f74', '#a5845a', '#7d5b3a']), [x + w / 2, y + 0.02 + h / 2, WALL + 0.18]); x += w + 0.02; } } for (const x of [2.22, 3.68]) add(box(0.04, 1.75, 0.34), 'metal', '#5f666d', [x, 1.55, WALL + 0.19]);
  yield;
  // jantlar, ayak pompası, takoz
  for (let i = 0; i < 2; i++) { add(tor(0.3, 0.014, 6, 44), 'metal', i ? '#d8a62a' : '#c9ccd0', [-2.9 + i * 0.1, 0.33, WALL + 0.35 + i * 0.12], [-0.16, 0.1, 0]); for (let k = 0; k < 8; k++) add(cyl(0.0022, 0.0022, 0.6, 4), 'metal', steel, [-2.9 + i * 0.1, 0.33, WALL + 0.35 + i * 0.12], [-0.16, 0.1, k * Math.PI / 8]); }
  add(cyl(0.035, 0.035, 0.5, 12), 'paint', '#d9a520', [2.35, 0.29, WALL + 0.8]); add(box(0.24, 0.025, 0.1), 'paint', dark, [2.35, 0.02, WALL + 0.8]); add(box(0.3, 0.03, 0.03), 'paint', dark, [2.35, 0.72, WALL + 0.8]); add(cyl(0.008, 0.008, 0.2, 6), 'metal', steel, [2.35, 0.62, WALL + 0.8]);
  // süpürgelik, tavan borusu, lamba gövdeleri
  add(box(8.8, 0.12, 0.03), 'paint', '#2f4a44', [0, 0.06, WALL + 0.02]); add(cyl(0.03, 0.03, 8.8, 10), 'paint', '#e0d6c0', [0, 3.08, WALL + 0.1], [0, 0, Math.PI / 2]);
  const lamps = [[-1.15, 2.62, 0.15], [1.15, 2.62, 0.15]]; for (const [x, y, z] of lamps) { const cone = new THREE.ConeGeometry(0.27, 0.2, 28, 1, true), inner = cone.clone(); inner.index.array.reverse(); for (let i = 0; i < inner.attributes.normal.array.length; i++) inner.attributes.normal.array[i] *= -1; for (const q of [cone, inner]) add(q, 'lamp', '#1747a6', [x, y, z]); add(cyl(0.05, 0.06, 0.08), 'paint', '#1747a6', [x, y + 0.11, z]); add(cyl(0.008, 0.008, 1.2, 6), 'paint', dark, [x, y + 0.72, z]); add(new THREE.SphereGeometry(0.075, 16, 12), 'glow', '#ffe2a8', [x, y - 0.06, z]); }

  for (const [w, h, y, z] of [[0.05, 1.3, 1.95, -0.55], [0.05, 1.3, 1.95, 0.2], [0.05, 1.3, 1.95, 0.95], [1.6, 0.05, 1.35, 0.2], [1.6, 0.05, 2.55, 0.2], [1.6, 0.05, 1.95, 0.2]]) add(box(0.05, h, w), 'paint', '#e9e2d0', [-4.15, y, z]); // pencere çerçevesi
  yield;
  const M = {
    wood: surface({ map: woodTex(), roughness: 0.62 }), paint: surface({ roughness: 0.45 }), metal: surface({ roughness: 0.3, metalness: 0.9 }),
    rubber: surface({ roughness: 0.85 }), lamp: surface({ roughness: 0.35, emissive: '#ffb860', emissiveIntensity: 0.12 }), glow: shine({ color: '#fff1cf' }),
  };
  for (const k in C.bins) { const m = new THREE.Mesh(mergeGeometries(C.bins[k].map(g => { if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; })), M[k]); m.castShadow = k !== 'glow' && k !== 'lamp'; m.receiveShadow = true; scene.add(m); yield; }

  const plane = (w, h, mat, x, y, z, ry = 0, rx = 0) => { const g = new THREE.PlaneGeometry(w, h, cut(w), cut(h)); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0)).setPosition(x, y, z)); const m = new THREE.Mesh(bake(tint(g)), mat); m.receiveShadow = true; scene.add(m); };
  yield; const wt = wallTex(), wall = surface({ map: wt, roughness: 0.7 }); wt.repeat.set(1, 1);
  plane(9, 3.3, wall, 0, 1.65, WALL); plane(9.5, 3.3, wall, -4.2, 1.65, 2.4, Math.PI / 2); plane(9.5, 3.3, wall, 4.2, 1.65, 2.4, -Math.PI / 2);
  yield; plane(9, 10, surface({ map: rubber(), roughness: 0.82 }), 0, 0, 2.5, 0, -Math.PI / 2);
  yield; plane(pw, ph, surface({ map: pegTex(), roughness: 0.8 }), px, py, WALL + 0.03); plane(1.9, 0.4, surface({ map: signTex(), roughness: 0.22 }), px, 2.83, WALL + 0.04);
  // Soldan giren gün ışığı: pencere
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.2), shine({ color: '#ffdf9f' })); win.position.set(-4.17, 1.95, 0.2); win.rotation.y = Math.PI / 2; scene.add(win);
}
