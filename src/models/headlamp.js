import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { smooth } from '../core/math.js';
import { BONE } from './bike-spec.js';
import { liteRoom } from './lite-model.js';
/**
 * Gece lambaları: gidonda beyaz far, sele borusunda kırmızı arka lamba. Hava kararınca kendiliğinden yanar, gündüz çizilmez.
 * Farın yola düşen ışığını dünya malzemeleri hesaplar (env.setBeam, world/lite-glsl.js GLSL_BEAM); burada yalnız lambanın kendisi, yeri ve yönü vardır.
 */
const POWER = 3.3, DIP = -0.13; // ışık gücü, aşağı eğim (ön yönün 1'ine karşı)
const paint = (g, r, gr, b) => { const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set([r, gr, b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); return g; };
const barrel = (r0, r1, z0, z1, n = 14) => new THREE.CylinderGeometry(r1, r0, z1 - z0, n).rotateX(Math.PI / 2).translate(0, 0, (z0 + z1) / 2);
/** Orijin gidonun ekseni, +z ileri. */
const front = () => mergeGeometries([
  paint(new THREE.BoxGeometry(0.013, 0.02, 0.036).translate(0, 0.014, 0), 0.012, 0.012, 0.014), // kelepçe
  paint(barrel(0.0135, 0.0165, -0.022, 0.012).translate(0, 0.036, 0), 0.02, 0.021, 0.024), paint(barrel(0.0185, 0.0185, 0.012, 0.027).translate(0, 0.036, 0), 0.03, 0.031, 0.035), // gövde, çerçeve
  paint(new THREE.CircleGeometry(0.0155, 14).translate(0, 0.036, 0.0275), 1, 0.98, 0.9), paint(new THREE.CircleGeometry(0.0022, 6).rotateY(Math.PI).translate(0, 0.036, -0.0225), 0.1, 0.9, 0.35), // cam, arkadaki yeşil gösterge
]);
/** Orijin sele borusunun arkası, -z geri. */
const rear = () => mergeGeometries([
  paint(new THREE.BoxGeometry(0.02, 0.036, 0.014).translate(0, 0, -0.006), 0.014, 0.014, 0.016),
  paint(new THREE.BoxGeometry(0.0155, 0.03, 0.006).translate(0, 0, -0.0155), 1, 0.05, 0.03),
]);

export function createHeadlamp(bike) {
  const mat = bike.lite ? liteRoom() : new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), make = (g, name) => { const m = new THREE.Mesh(g, mat); m.name = name; m.visible = m.matrixAutoUpdate = m.castShadow = false; bike.group.add(m); return m; };
  const far = make(front(), 'far'), tail = make(rear(), 'arka lamba'), at = new THREE.Vector3(), dir = new THREE.Vector3(), up = new THREE.Vector3();
  return {
    far, tail,
    /** Her karede, bisiklet duruşunu aldıktan sonra. */
    update(env) {
      const k = smooth(0.3, 0.75, env.nightFactor); far.visible = tail.visible = k > 0; if (!k) return env.setBeam(at, dir, 0);
      const { points: P, bones: B, group } = bike; far.matrix.copy(B[BONE.steer]).setPosition(P.lamp); tail.matrix.copy(B[BONE.frame]).setPosition(P.tail); far.matrixWorldNeedsUpdate = tail.matrixWorldNeedsUpdate = true;
      group.updateWorldMatrix(true, false); const M = group.matrixWorld; dir.set(0, 0, 1).transformDirection(B[BONE.steer]).transformDirection(M); up.set(0, 1, 0).transformDirection(B[BONE.steer]).transformDirection(M);
      at.set(0, 0.036, 0.03).applyMatrix4(far.matrix).applyMatrix4(M); env.setBeam(at, dir.addScaledVector(up, DIP).normalize(), k * POWER * P.beam);
    },
    dispose() { for (const m of [far, tail]) { m.removeFromParent(); m.geometry.dispose(); } mat.dispose(); },
  };
}
