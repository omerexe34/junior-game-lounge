import { Vector3 } from 'three';
import { B, SIDE_N } from './rider-rig.js';

/**
 * Genç oran: baş, boyun ve ayaklar gerçek ölçüden biraz büyük çizilir; uzaktan bakınca oyuncu yetişkin bir manken değil, delikanlı görünür.
 * İskelet gerçek ölçüde kalır: duruş, IK, ragdoll ve kamera değişmez, yalnız deri matrisleri büyür. Kemiğe bağlı her şey (kask, gözlük, ayakkabı) onunla büyür.
 */
export const BIG = { head: 1.09, full: 1.03, neck: 1.14, foot: 1.08 };
/** Baş boyun boyunca bu kadar aşağı iner (m). Gerçek binicide boyun kısalır: baş omuzların arasına gömülür, çene öne uzanır; iskelet boynu ise ayakta duran mankenin boynudur. */
export const SINK = 0.03;
const SOLE = new Vector3(0, -0.1, 0), at = new Vector3(), sink = new Vector3(); // bilekten taban altına (ayak uzayı): ayak buradan büyür, taban pedalda ve yerde kalır

/** Kemiğin deri matrisini p noktasından k kat büyütür. Matris önce yerinden yeniden kurulur: kaç kez çağrılırsa çağrılsın sonuç aynıdır. */
function grow(rig, i, p, k, d = null) {
  rig.set(i, rig.pos[i], rig.quat[i]); const m = rig.skeleton.boneMatrices, o = i * 16;
  for (let j = 0; j < 12; j++) m[o + j] *= k; m[o + 12] = m[o + 12] * k + p.x * (1 - k); m[o + 13] = m[o + 13] * k + p.y * (1 - k); m[o + 14] = m[o + 14] * k + p.z * (1 - k);
  if (d) { m[o + 12] += d.x; m[o + 13] += d.y; m[o + 14] += d.z; }
}

/** full: tam kask takılı. Kask zaten iri durur: baş onunla daha az büyür. */
export function growRider(rig, full) {
  const { pos, quat } = rig, k = full ? BIG.full : BIG.head; sink.copy(pos[B.neck]).sub(pos[B.head]).setLength(SINK); grow(rig, B.neck, pos[B.neck], BIG.neck); grow(rig, B.head, pos[B.head], k, sink); grow(rig, B.lids, pos[B.head], k, sink); // göz kapağı başla aynı noktadan
  for (const o of [0, SIDE_N]) { at.copy(SOLE).applyQuaternion(quat[B.foot + o]).add(pos[B.foot + o]); grow(rig, B.foot + o, at, BIG.foot); grow(rig, B.toe + o, at, BIG.foot); }
}
