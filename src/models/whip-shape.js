import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, smooth } from '../core/math.js';

/**
 * Bisikletin whip'teki biçimi: arka yana ve biraz yukarı savrulur, bisiklet yandan görünür, sürücü gittiği yere bakar. Tabletop değildir (bisiklet yatmaz), tailwhip değildir (kadro turlamaz).
 * s: P.swing, bisikletin yukarıdan görülen sapması (rad, + arka sürücünün SOLUNA). Ağda da bu gider. Oyuncunun ve ötekilerin bisikleti aynı işlevi kullanır (models/bike.js, game/avatar.js, game/other-pose.js).
 * Hız çizgisi değişmez: yalnız görünen bisiklet, sürücünün elleriyle kalçası arasındaki bir noktanın çevresinde döner.
 */
export const TURN = 1.5;
export const WHIP = { pitch: 0.4, roll: 0.56, y: 0.95, z: 0, up: 0.09, back: -0.02, counter: 0.5, tuck: -0.3, crank: 1.15 };
const q = new Quaternion(), r = new Quaternion(), v = new Vector3(), one = new Vector3(1, 1, 1), m = new Matrix4(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
/** Savruluşun payı 0..1 (işaretsiz). */
export const swingK = s => clamp(Math.abs(s) / TURN, 0, 1.08);
/** Gidonun savruluşla dönüşü (rad): açılırken ve küçük whip'te ön teker gidilen yöne bakmayı sürdürür, tam whip'te arkanın ardından içeri kıvrılır; dönerken yine önce o düzelir. */
export function swingBar(s) { const u = swingK(s); return u ? Math.sign(s) * (WHIP.counter * smooth(0, 0.32, u) * smooth(1, 0.5, u) + WHIP.tuck * smooth(0.55, 1, u)) : 0; }
/** Krank: dıştaki ayak yukarıda, öbürü aşağıda durur. crank: o anki (yatay) açı. */
export function swingCrank(crank, s) { const u = smooth(0.1, 0.9, swingK(s)); if (!u) return crank; const flat = Math.round(crank / Math.PI) * Math.PI; return crank + (flat - Math.sign(s) * WHIP.crank * (Math.cos(flat) > 0 ? 1 : -1) - crank) * u; }
/** Şasiye çarpılacak matris. flat 0..1: yere inmiş bisikletin payı; yatış ve arkanın yüksekliği söner, yalnız sapma kalır. */
export function swing(s, flat = 0) {
  const g = Math.sign(s), u = swingK(s), k = smooth(0, 1, u) * (1 - flat), p = WHIP; q.setFromAxisAngle(Y, -s).multiply(r.setFromAxisAngle(X, p.pitch * k)).multiply(r.setFromAxisAngle(Z, g * p.roll * k));
  v.set(0, p.y * (1 - flat), p.z).applyQuaternion(q).negate(); v.y += p.y * (1 - flat) + p.up * k; v.z += p.z + p.back * k; return m.compose(v, q, one);
}

/** Tam whip'te bedenin yeri (models/rider-pose.js): arka SOLA savrulurken yazılır, öbür yanda aynalanır. h: kalça göbeğin dinlenme yerinden, p/c/n: leğen, göğüs, baş açıları; e/k: dirsek ve diz yönleri, f: ayağın pedalda dönüşü (o: dıştaki, i: içteki yan). */
export const WHIP_POSE = {
  hx: 0.06, hy: 0.8, hz: -0.16, ax: -0.02, ay: 0.03, az: -0.03, pp: 0.45, pr: 0.32, py: -0.35, cp: 0.72, cr: 0.12, cy: -0.3, np: 0.22, nr: 0, ny: 0,
  eo: [0.5, 0.2, 0.9], ei: [0.9, 0.2, -0.6], ko: [-0.6, 0.6, 0.8], ki: [-0.4, 0, 1], fo: 0.7, fi: 0.1,
};
