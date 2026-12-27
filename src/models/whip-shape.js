import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, smooth } from '../core/math.js';

/**
 * Bisikletin whip'teki biçimi: arka yana ve biraz yukarı savrulur, bisiklet yandan görünür, sürücü gittiği yere bakar. Tabletop değildir (bisiklet yatmaz), tailwhip değildir (kadro turlamaz).
 * s: P.swing, bisikletin yukarıdan görülen sapması (rad, + arka sürücünün SOLUNA). Ağda da bu gider. Oyuncunun ve ötekilerin bisikleti aynı işlevi kullanır (models/bike.js, game/avatar.js, game/other-pose.js).
 * Hız çizgisi değişmez: yalnız görünen bisiklet, sürücünün elleriyle kalçası arasındaki bir noktanın çevresinde döner.
 */
export const TURN = 1.5;
/** Kumandanın istediği yan: + arka SOLA. Yansız istek ('whip': tuş, oyun kolu, Hareket düğmesi) yönü direksiyondan alır (game/physics.js). */
export const SIDES = { 'whip:l': 1, 'whip:r': -1 };
export const WHIP = { pitch: 0.4, roll: 0.52, y: 0.95, z: 0, up: 0.09, back: -0.02, counter: 0.5, tuck: -0.25, crank: 0.95, toe: 0.45 };
const q = new Quaternion(), r = new Quaternion(), v = new Vector3(), one = new Vector3(1, 1, 1), m = new Matrix4(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
/** Savruluşun payı 0..1 (işaretsiz). */
export const swingK = s => clamp(Math.abs(s) / TURN, 0, 1.08);
/** Gidonun savruluşla dönüşü (rad): açılırken ve küçük whip'te ön teker gidilen yöne bakmayı sürdürür, tam whip'te arkanın ardından içeri kıvrılır; dönerken yine önce o düzelir. */
export function swingBar(s) { const u = swingK(s); return u ? Math.sign(s) * (WHIP.counter * smooth(0, 0.32, u) * smooth(1, 0.5, u) + WHIP.tuck * smooth(0.55, 1, u)) : 0; }
/** Krank: dıştaki ayak arkada ve yukarıda, öbürü önde ve aşağıda durur (WHIP.crank: dıştaki kolun yataydan yukarı açısı); böylece dıştaki diz göğse değil üst boruya yakın kalır. Dıştaki ayak öndeyken istenirse pedal geriye, tepeden aşırılır. crank: o anki açı. */
export function swingCrank(crank, s) { const u = smooth(0.1, 0.9, swingK(s)); if (!u) return crank; const flat = Math.round(crank / Math.PI) * Math.PI, fore = Math.cos(flat) * s > 0; return crank + (flat + (fore ? WHIP.crank - Math.PI : WHIP.crank) - crank) * u; }
/** Pedalların ek eğimi (+: burun aşağı): savrulan bisiklette topuklar kalkar, ayak pedalı ucuyla yakalar. */
export function swingToe(s) { return WHIP.toe * smooth(0.1, 0.9, swingK(s)); }
/** Şasiye çarpılacak matris. flat 0..1: yere inmiş bisikletin payı; yatış ve arkanın yüksekliği söner, yalnız sapma kalır. */
export function swing(s, flat = 0) {
  const g = Math.sign(s), u = swingK(s), k = smooth(0, 1, u) * (1 - flat), p = WHIP; q.setFromAxisAngle(Y, -s).multiply(r.setFromAxisAngle(X, p.pitch * k)).multiply(r.setFromAxisAngle(Z, g * p.roll * k));
  v.set(0, p.y * (1 - flat), p.z).applyQuaternion(q).negate(); v.y += p.y * (1 - flat) + p.up * k; v.z += p.z + p.back * k; return m.compose(v, q, one);
}

/**
 * Tam whip'te bedenin yeri (models/rider-pose.js): arka SOLA savrulurken yazılır, öbür yanda aynalanır. h: kalça göbeğin dinlenme yerinden (my, mz: yolun başındaki yer, qu: bedenin savruluşa katıldığı pay), p/c/n: leğen, göğüs, baş açıları;
 * e/k: dirsek ve diz yönleri (km: yarı yolda dıştaki diz üst borunun dışından dolaşır, kq payı), f: ayağın pedalda dönüşü (o: dıştaki, i: içteki yan). gi: arkada kalan elin tutamaçta kola doğru dönüşü (bilek kırılmaz), reach: kolların düze yakın uzanışı.
 */
export const WHIP_POSE = {
  hx: 0.07, hy: 1.015, hz: -0.3, my: 0.81, mz: 0.18, qu: 0.2, ax: 0, ay: 0, az: 0.017, pp: 0.21, pr: 0.45, py: -0.22, cp: 0.4, cr: 0.09, cy: -0.29, np: 0.22, nr: 0, ny: 0, gi: 0.95, reach: 1,
  eo: [0.69, -0.61, 1], ei: [1.18, 0.05, -0.43], ko: [-1.39, 0.67, 0.54], km: [1.36, 0.37, 1.4], kq: 0.26, ki: [0.98, -0.14, 0.66], fo: 1.1, fi: 0,
};
