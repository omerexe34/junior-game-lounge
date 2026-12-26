import * as THREE from 'three';
import { TAU } from '../core/math.js';
/**
 * Altın dişli: toplanan aynakol. Dar geniş dişli halka, ondan ayrı kalın çember, beş kollu örümcek, kolların ucunda alyan cıvatalar, ortada göbek yuvası.
 * Yarıçapı 0,38 m, ortası (0, 0, 0), yüzü z eksenine bakar.
 */
const YUZ = '#ffc832', PAH = '#fff0a8', YAN = '#a8650c', KOL = '#f7b21c', CIVATA = '#fff0bd', KOYU = '#4f2a06', KOLLAR = 5;
const at = (r, a) => [Math.cos(a) * r, Math.sin(a) * r], ring = (r, n) => Array.from({ length: n }, (_, i) => at(r, -i / n * TAU));
const loop = (path, pts) => { pts.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y))); path.closePath(); return path; };

/** far: tek levha; dişleri seyrek, kolların arası yine boş, uzaktan da aynakol diye okunur. */
export function cogGeometry(far = false) {
  const P = [], N = [], C = [], col = new THREE.Color();
  /** dish: yüz normali dışa doğru yatar; dişli dönerken parıltı bütün yüzde birden yanmaz, üstünden geçer. */
  const put = (g, tone, dish = 0.3) => {
    const p = g.attributes.position, n = g.attributes.normal, I = g.index, m = I ? I.count : p.count;
    for (let i = 0; i < m; i++) {
      const j = I ? I.getX(i) : i, x = p.getX(j), y = p.getY(j), nz = n.getZ(j), flat = Math.abs(nz) > 0.95, r = Math.hypot(x, y) || 1, k = flat ? dish * Math.min(1, r / 0.3) : 0;
      let a = n.getX(j) + x / r * k, b = n.getY(j) + y / r * k; const l = 1 / Math.hypot(a, b, nz); a *= l; b *= l; P.push(x, y, p.getZ(j)); N.push(a, b, nz * l); col.set(tone(nz, flat)); C.push(col.r, col.g, col.b);
    } g.dispose();
  };
  const slab = (pts, holes, z, depth, bevel, tone, dish) => { const s = loop(new THREE.Shape(), pts); for (const h of holes) s.holes.push(loop(new THREE.Path(), h)); const g = new THREE.ExtrudeGeometry(s, { depth, steps: 1, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1 }); g.translate(0, 0, z - depth / 2); put(g, tone, dish); };
  const gold = (face, edge = PAH, side = YAN) => (nz, flat) => (flat ? face : Math.abs(nz) > 0.2 ? edge : side);
  const teeth = (n, T) => Array.from({ length: n }, (_, i) => T(i).map(([r, f]) => at(r, (i + f) / n * TAU))).flat();
  if (far) {
    const pencere = i => [[0.135, 0.24], [0.262, 0.13], [0.275, 0.5], [0.262, 0.87], [0.135, 0.76]].map(([r, f]) => at(r, (i + 1 - f) / KOLLAR * TAU));
    slab(teeth(16, () => [[0.325, 0.02], [0.385, 0.34], [0.385, 0.62]]), [ring(0.055, 6), ...Array.from({ length: KOLLAR }, (_, i) => pencere(i))], 0, 0.075, 0, gold(YUZ), 0.3);
  } else {
    slab(teeth(26, i => (i % 2 ? [[0.337, 0.1], [0.386, 0.4], [0.386, 0.62], [0.337, 0.92]] : [[0.337, 0], [0.382, 0.26], [0.382, 0.76], [0.337, 1 - 1e-3]])), [ring(0.29, 26)], 0, 0.026, 0, gold(KOL, PAH, YUZ), 0.2); // dişler: bir dar bir geniş, çemberden ince
    slab(ring(0.332, 40).reverse(), [ring(0.262, 30)], 0, 0.05, 0.012, gold(YUZ)); // çember
    const arms = []; for (let i = 0; i < KOLLAR; i++) for (const [r, f] of [[0.118, -0.27], [0.15, -0.165], [0.24, -0.085], [0.29, -0.09], [0.29, 0.09], [0.24, 0.085], [0.15, 0.165], [0.118, 0.27]]) arms.push(at(r, (i + f) / KOLLAR * TAU));
    slab(arms, [Array.from({ length: 24 }, (_, i) => at(i % 2 ? 0.066 : 0.052, -i / 24 * TAU))], 0, 0.07, 0.014, gold(KOL)); // örümcek; göbek yuvası tırtıklı
    const nut = new THREE.CylinderGeometry(0.105, 0.105, 0.098, 24, 1, true); nut.rotateX(Math.PI / 2); put(nut, () => YAN); slab(ring(0.105, 24).reverse(), [ring(0.074, 24)], 0, 0.1, 0.006, gold(CIVATA, PAH));
    for (let i = 0; i < KOLLAR; i++) { const [x, y] = at(0.276, i / KOLLAR * TAU); for (const s of [1, -1]) { const head = new THREE.CylinderGeometry(s > 0 ? 0.021 : 0.027, s > 0 ? 0.027 : 0.021, 0.026, 9, 1); head.rotateX(Math.PI / 2); head.translate(x, y, s * 0.052); put(head, (nz, flat) => (flat ? CIVATA : YAN), 0.1); const hex = new THREE.CircleGeometry(0.0115, 6); if (s < 0) hex.rotateY(Math.PI); hex.translate(x, y, s * 0.0655); put(hex, () => KOYU, 0); } } // alyan başlı cıvatalar
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}
