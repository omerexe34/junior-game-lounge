import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { damp, lerp, sat, smooth } from '../core/math.js';
import { liteRoom } from './lite-model.js';

/**
 * Sürücünün cebindeki telefon (Papaya 16 Pro, docs/devir/adlar.md): modeli, çekerkenki duruş ve elin içindeki yeri.
 * Model yatay durur: +x uzun kenar, +y yukarı, +z arkası (objektifler), -z cam. Ölçüsü gerçeğin 1,1 katı: elde, uzaktan da telefon diye okunsun.
 */
const W = 0.174, H = 0.084, T = 0.0095, R = 0.014, BODY = [0.86, 0.23, 0.035], DARK = [0.012, 0.013, 0.016];
const ink = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
function slab(w, h, r) { const s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(r - x, -y); s.lineTo(x - r, -y); s.absarc(x - r, r - y, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(r - x, y); s.absarc(r - x, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, r - y); s.absarc(r - x, r - y, r, Math.PI, Math.PI * 1.5); return s; }
const block = (w, h, r, t, bevel, z, c) => ink(new THREE.ExtrudeGeometry(slab(w - bevel * 2, h - bevel * 2, r), { depth: t - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 5 }).translate(0, 0, z + bevel), c);
const face = (w, h, r, z, c, x = 0, y = 0, back = false) => { const g = new THREE.ShapeGeometry(slab(w, h, r), 4); if (!back) g.rotateY(Math.PI); return ink(g.translate(x, y, z), c); };
const disc = (r, x, y, z, c, n = 18) => ink(new THREE.CircleGeometry(r, n).translate(x, y, z), c);
function lens(x, y) { const z = T / 2 + 0.0016; return [ink(new THREE.CylinderGeometry(0.0098, 0.0104, 0.003, 20).rotateX(Math.PI / 2).translate(x, y, z + 0.0014), [0.5, 0.5, 0.52]), disc(0.0084, x, y, z + 0.00295, DARK), disc(0.0046, x, y, z + 0.003, [0.02, 0.035, 0.08]), disc(0.0014, x - 0.0022, y + 0.0024, z + 0.00305, [0.7, 0.8, 0.95], 8)]; }
/** Amblem: ikiye bölünmüş papaya, içinde üç çekirdek. */
function fruit() { const s = new THREE.Shape(); s.moveTo(0, 0.0105); s.bezierCurveTo(0.0045, 0.0085, 0.0085, 0.001, 0.0075, -0.0045); s.bezierCurveTo(0.0065, -0.0105, -0.0065, -0.0105, -0.0075, -0.0045); s.bezierCurveTo(-0.0085, 0.001, -0.0045, 0.0085, 0, 0.0105); const g = [ink(new THREE.ShapeGeometry(s, 6).translate(0.012, 0, T / 2 + 0.0002), [1, 0.78, 0.5])]; for (const [x, y] of [[0, 0.001], [-0.0026, -0.0042], [0.0026, -0.0042]]) g.push(disc(0.0015, 0.012 + x, y, T / 2 + 0.0004, [0.25, 0.05, 0.01], 8)); return g; }
const build = () => mergeGeometries([
  block(W, H, R, T, 0.0018, -T / 2, BODY), face(W - 0.004, H - 0.004, R - 0.002, -T / 2 - 0.0002, DARK), // gövde, camın siyah kenarı
  face(W - 0.011, (H - 0.009) * 0.55, 0.004, -T / 2 - 0.0004, [0.42, 0.72, 0.95], 0, 0.017), face(W - 0.011, (H - 0.009) * 0.5, 0.004, -T / 2 - 0.0005, [0.86, 0.72, 0.5], 0, -0.0185), disc(0.0062, -0.069, 0, -T / 2 - 0.0007, [1, 1, 1]).rotateY(Math.PI).translate(0, 0, -T - 0.0014), // yanan ekran: gök, taş, deklanşör
  block(0.036, 0.066, 0.009, 0.0022, 0.0006, T / 2 - 0.0004, [0.7, 0.17, 0.025]).translate(-0.061, 0, 0), ...lens(-0.0635, 0.0205), ...lens(-0.0635, -0.0205), ...lens(-0.0555, 0), disc(0.0032, -0.0495, 0.022, T / 2 + 0.002, [1, 0.93, 0.7], 10), ...fruit(),
]);
let geo = null;
/** lite: telefonun ışık yolu (rider ile aynı). Ağ sürücünün grubuna eklenir; hold() elin içine koyar. */
export function createPhone(lite) {
  const m = new THREE.Mesh(geo ||= build(), lite ? liteRoom() : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.1 })); m.name = 'telefon'; m.visible = m.castShadow = false; m.matrixAutoUpdate = false; m.frustumCulled = false; return m;
}

/**
 * Duruş: cepten çıkarır, iki eliyle kaldırır, çeker. f = { k: 0..1 çekilişin neresinde, low: 0..1 çömelme, self: 0..1 kol boyu öz çekim, pitch: bakışın eğimi (rad), in: 1 camın içinden bakılıyor (öz çekimde kol çerçevenin dışından uzanır, telefonun kendisi görünmez) }.
 * Pose.walk'ın sonunda çağrılır: bacaklar yürümeyi sürdürür, kollar ve gövde buradandır. Dönen: duruşun izlenme hızı.
 */
export function filming(P, f, still, rate) {
  const dig = smooth(0, 0.18, f.k) * (1 - smooth(0.3, 0.55, f.k)), up = smooth(0.3, 0.72, f.k), both = smooth(0.55, 0.95, f.k) * (1 - f.self), low = f.low * up * (1 - f.self), s = f.pitch;
  P.mix('np', lerp(0.42, 0.1 - s * 0.5, up), Math.max(dig, up)); P.mix('ny', lerp(-0.3, 0, up), Math.max(dig, up)); P.mix('cy', -0.14 * f.self, up); P.mix('cp', 0.06 + 0.1 * dig - 0.1 * s, Math.max(dig, up) * (1 - low));
  if (dig > 0.001) { P.hand(1, 0.05, -0.47, 0.06, dig); P.back(1, 1, 0.1, 0.1, dig); P.elbow(1, 0.5, 0, -1, dig); P.mix('cu1', 0.75, dig); }
  if (up > 0.001) { // sağ el: camın sağ ucu; öz çekimde kol uzanır
    P.hand(1, lerp(-0.085, 0.05 + 0.22 * f.in, f.self), lerp(-0.09 + 0.16 * s, 0.16 + 0.3 * s - 0.34 * f.in, f.self), lerp(0.36, 0.5 - 0.14 * f.in, f.self), up); P.back(1, lerp(1, 0.55, f.self), lerp(-0.15, -0.35, f.self), lerp(0.45, 0.9, f.self), up); P.elbow(1, 0.75, -1, -0.15, up); P.mix('cu1', 0.5, up); P.mix('sp1', 0.25, up);
  }
  if (both > 0.001) { P.hand(0, -0.085, -0.09 + 0.16 * s, 0.36, both); P.back(0, 1, -0.15, 0.45, both); P.elbow(0, 0.75, -1, -0.15, both); P.mix('cu0', 0.5, both); P.mix('sp0', 0.25, both); }
  const wave = f.self * up; if (wave > 0.001) { P.hand(0, 0.2, 0.02, 0.2, wave); P.back(0, 0.25, 0.1, -1, wave); P.elbow(0, 0.9, -0.9, -0.3, wave); P.mix('cu0', 0.02, wave); P.mix('sp0', 0.9, wave); } // boştaki el selam verir
  if (low > 0.001) { const w = low * lerp(0.35, 1, still); P.mix('hy', 0.56, w); P.mix('hz', -0.2, w); P.mix('cp', 0.42, low); P.mix('pp', 0.2, w); P.mix('np', -0.05 - s * 0.5, low); P.foot(0, 0.17, 0, 0.17, 0, w * still); P.foot(1, 0.16, 0.05, -0.2, 0.5, w * still); P.mixB('kx', 0.5, w); }
  return Math.min(rate, up > 0.98 && !still ? rate : 11);
}

const a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), PALM = new THREE.Vector3(0.012, 0.085, -0.03), ONE = new THREE.Vector3(1, 1, 1);
/** Telefonu elin (yatayda iki elin) içine koyar. rig: sürücünün iskeleti, hand: el kemiğinin sırası [sol, sağ]. */
export function hold(mesh, rig, hand, f) {
  mesh.visible = f.k > 0.3 && !(f.in && f.self > 0.5); if (!mesh.visible) return; const both = smooth(0.55, 0.95, f.k) * (1 - f.self), up = smooth(0.3, 0.72, f.k);
  a.copy(PALM).setX(-PALM.x).applyQuaternion(rig.quat[hand[1]]).add(rig.pos[hand[1]]); b.copy(PALM).applyQuaternion(rig.quat[hand[0]]).add(rig.pos[hand[0]]).add(a).multiplyScalar(0.5); a.y += 0.05 * up * (1 - both) ; a.lerp(b, both); a.y += 0.018 * both; a.z += 0.012 * both;
  mesh.quaternion.setFromEuler(e.set(lerp(0.9, -f.pitch, up), Math.PI * f.self, lerp(-Math.PI / 2, 0, Math.max(both, f.self * up)))); mesh.matrix.compose(a, mesh.quaternion, ONE); mesh.matrixWorldNeedsUpdate = true;
}
/** Durum: her karede hedefine yürür. */
export function ease(f, dt, { on, low = 0, self = false, pitch = 0 }) {
  f.k = sat(f.k + (on ? dt / 0.75 : -dt / 0.45)); f.low = damp(f.low, low, 7, dt); f.self = damp(f.self, self ? 1 : 0, 8, dt); f.pitch = damp(f.pitch, pitch, 14, dt); return f;
}
