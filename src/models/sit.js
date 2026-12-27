import * as THREE from 'three';
import { damp, lerp, sat, smooth } from '../core/math.js';

/**
 * Oturuş: bankta, sandalyede, tribünde, alçak duvarda. Oyuncunun (game/oturma.js) ve başka telefondaki arkadaşın (game/other-pose.js) duruşu buradan çıkar.
 * Bedenin yeri iki ayağın arasıdır; kalça onun HIP kadar gerisinde, oturağın üstündedir. ACTS sırası ağa da gider (net/codec.js crouch, yayan: 1 + sıra, on beşte): sona eklenir, sırası değişmez.
 */
export const HIP = 0.5, ACTS = ['rest', 'back', 'lean', 'look', 'drink', 'phone', 'wave', 'clap'];
export const act = Object.fromEntries(ACTS.map((n, i) => [n, i + 1]));
const DOWN = 1.05, UP = 0.8, FLESH = 0.1, TRUNK = 0.468, SHOULDER = 0.187, PALM_UP = 0.112; // sn: oturma, kalkma; m: kalça kemiğinin oturaktan yüksekliği, leğenden omuza, omzun yanı; avucu uyluğa değen bileğin uyluk ekseninden yüksekliği
export const RISE = UP;

/** Oturanın hâli. code: istenen tavır (act), look ve tilt: baktığı yön (rad, bedene göre), h: oturağın yerden yüksekliği, back: arkalık var. */
export function createSit() {
  return {
    k: 0.001, t: 0.001, h: 0.455, back: 1, code: 1, base: 1, hand: 0, w: 0.001, age: 0.001, look: 0.001, tilt: 0.001, going: false,
    /** on: otursun mu. Dönen: hâlâ duruşta payı var mı. */
    update(dt, on, code = 1) {
      this.going = on ? this.k < 1 : this.k > 0; this.k = sat(this.k + (on ? dt / DOWN : -dt / UP)); this.t += dt; if (!on) code = 1; this.code = code;
      const g = code >= act.drink ? code : 0; if (!g) this.base = code; // el işi biterken gövde eski oturuşundadır
      if (g !== this.hand) { this.w = Math.max(0, this.w - dt / 0.3); if (!this.w) { this.hand = g; this.age = 0; } } else if (g) this.w = Math.min(1, this.w + dt / 0.4); this.age += dt; return this.k > 0;
    },
  };
}

/** Eli bedenin yerelinde bir noktaya götürür (kollar omza göre yazılır, omuz gövdenin eğimiyle gezer). */
function reach(P, s, x, y, z, w, hy, hz, cp) { P.hand(s, x - SHOULDER, y - hy - TRUNK * Math.cos(cp), z - hz - TRUNK * Math.sin(cp) + 0.02, w); P.blend(P.Q.lp, s, 0, w); }

/** Avucu uyluğun üstüne yatırır: f kalçadan dize giden yolda bileğin yeri. Uyluk oturağın boyuna göre eğilir, yeri iskeletin son karesinden okunur. */
function lay(P, s, f, w, hy, hz, cp) { const { H, K } = P.rig.J, h = H[s], k = K[s], dy = k.y - h.y, dz = k.z - h.z, l = Math.hypot(dy, dz) || 1, up = PALM_UP + 0.04 * Math.max(0, -dy / l); /* eğik uylukta kol biraz kısa kalır */ reach(P, s, Math.abs(lerp(h.x, k.x, f)) + 0.01, lerp(h.y, k.y, f) + dz / l * up, lerp(h.z, k.z, f) - dy / l * up, w, hy, hz, cp); P.blend(P.Q.lp, s, 1, w); }

/** Pose.walk'ın sonunda çağrılır: ayaktaki duruştan oturuşa k kadar geçer. Dönen: duruşun izlenme hızı. */
export function sitting(P, q, rate) {
  const k = q.k, T = q.t, moving = q.going, down = smooth(0.1, 0.9, k), far = smooth(0, 0.72, k), arms = smooth(0.12, 0.55, k), post = q.base, lean = post === act.lean ? 1 : 0, rest = post === act.back ? 1 : 0;
  const breath = Math.sin(T * 1.5), hang = smooth(0.52, 0.6, q.h), slide = 0.05 * rest;
  // Gövde: önce kalça geri gider ve öne eğilir, ağırlık oturağa binince doğrulur
  let cp = lerp(0.13 + 0.012 * breath, rest ? (q.back ? -0.17 : -0.1) : 0.72, lean || rest), pp = lerp(-0.1, rest ? -0.26 : 0.22, lean || rest); const bow = Math.sin(Math.PI * Math.pow(k, 0.85)) * 0.62;
  const hy = q.h + FLESH + 0.003 * breath - 0.012 * rest, hz = -HIP + slide; P.mix('hy', hy, down); P.mix('hz', hz, far); P.mix('hx', 0.012 * Math.sin(T * 0.23), down);
  P.mix('cp', cp, down); P.add('cp', bow); P.mix('pp', pp, down); P.add('pp', bow * 0.45); P.mix('pr', 0.02 * Math.sin(T * 0.23), down); P.mix('cr', 0.02 * Math.sin(T * 0.31 + 1), down); P.mix('py', 0, down);
  const wander = post === act.look ? 0.75 * Math.sin(T * 0.55) * smooth(0.25, 0.8, Math.abs(Math.sin(T * 0.31))) : 0.16 * Math.sin(T * 0.27) * (1 - lean * 0.5), yaw = q.look + wander;
  P.mix('cy', yaw * 0.24, down); P.mix('ny', yaw, down); P.mix('np', (lean ? 0.12 : rest ? -0.02 : 0.05) - q.tilt * 0.6 + 0.02 * breath, down); P.mix('nr', 0.03 * Math.sin(T * 0.19), down); P.add('np', bow * 0.35);
  for (let s = 0; s < 2; s++) {
    // Ayaklar: birer küçük adımla oturağın önüne; yaslananın bir ayağı ileride
    const u = smooth(s ? 0.18 : 0, s ? 0.48 : 0.3, k), up = 0.05 * Math.sin(Math.PI * u), out = rest ? (s ? 0.2 : 0.09) : lean ? -0.02 : s ? 0.015 : -0.015, z = -HIP + 0.42 + out + slide;
    P.foot(s, lerp(0.15, 0.19, lean) + 0.012 * Math.sin(T * 0.17 + s * 2), 0, z, rest && s ? 0.0 : 0, u); P.t[P.Q.fy[s]] += up; P.knee(s, lerp(0.16, 0.24, lean), 0.55, 1, u); P.blend(P.Q.fw, s, 0.16, u); P.blend(P.Q.tb, s, 0, u);
    if (hang) P.blend(P.Q.ft, s, 0.18 * hang, u);
    const c = lerp(P.t[P.I.cp], cp, 0.5), x = lerp(0.15, 0.2, lean); // gövde eğilip doğrulurken eller dizde kalır
    if (lean) { const side = s ? 1 : -1; reach(P, s, 0.035 + 0.01 * s, hy + 0.095 + 0.018 * side, hz + 0.555, arms, hy, hz, c); P.back(s, 0.5, 0.75, 0.25, arms); P.elbow(s, 0.45, -0.9, -0.25, arms); P.blend(P.Q.cu, s, 0.5, arms); }
    else if (rest && !q.back) { reach(P, s, 0.29, q.h + 0.045, hz - 0.12, arms, hy, hz, c); P.blend(P.Q.lp, s, -1, arms); P.back(s, 0.35, 0.6, 0.6, arms); P.elbow(s, 0.7, 0.1, -0.9, arms); P.blend(P.Q.cu, s, 0.1, arms); }
    else if (rest) { reach(P, s, 0.06, hy + 0.072 + 0.02 * s, hz + 0.2, arms, hy, hz, c); P.back(s, 0.35, 0.85, 0.35, arms); P.elbow(s, 0.75, -0.55, -0.6, arms); P.blend(P.Q.cu, s, 0.4, arms); }
    else { lay(P, s, s ? 0.62 : 0.55, arms, hy, hz, c); P.back(s, 0.12, 1, 0.25, arms); P.elbow(s, 0.65, -0.35, -0.7, arms); P.blend(P.Q.cu, s, 0.06, arms); }
    P.blend(P.Q.sp, s, 0.15, arms);
  }
  // El işi
  const g = q.hand, w = smooth(0, 1, q.w) * arms; let fast = 0; if (g && w > 0.001) {
    const c = lerp(P.t[P.I.cp], 0.02, w); if (lean || rest) { P.mix('cp', 0.04, w); P.mix('pp', -0.05, w); }
    if (g === act.clap) { fast = 1; const b = Math.pow(0.5 + 0.5 * Math.cos(q.age * 26), 0.8), y = hy + 0.36 + 0.01 * Math.sin(q.age * 3); for (let s = 0; s < 2; s++) { reach(P, s, 0.028 + 0.075 * b, y + (s ? 0.012 : -0.012), hz + 0.31, w, hy, hz, c); P.back(s, 1, 0.1 + 0.25 * s, 0.12, w); P.elbow(s, 0.85, -0.85, -0.2, w); P.blend(P.Q.cu, s, 0.06, w); P.blend(P.Q.sp, s, 0.2, w); } P.mix('np', -0.06, w); }
    else if (g === act.wave) { fast = 0.7; reach(P, 1, 0.33 + 0.09 * Math.sin(q.age * 8.5), hy + TRUNK + 0.27, hz + 0.16, w, hy, hz, c); P.back(1, 0.05, 0.1, -1, w); P.elbow(1, 1, -0.55, 0.05, w); P.mix('cu1', 0.05, w); P.mix('sp1', 0.8, w); P.mix('cr', 0.05, w); }
    else if (g === act.phone) { for (let s = 0; s < 2; s++) { reach(P, s, 0.1, hy + 0.25, hz + 0.31, w, hy, hz, c); P.back(s, 1, -0.5, 0.35, w); P.elbow(s, 0.8, -1, -0.15, w); P.blend(P.Q.cu, s, 0.5, w); } P.mix('np', 0.48, w); P.mix('ny', 0.05 * Math.sin(T * 0.4), w); P.mix('cy', 0, w); }
    else if (g === act.drink) { const sip = smooth(0.45, 0.95, q.age) * (1 - smooth(2.1, 2.7, q.age)); P.mix('np', lerp(0.1, -0.3, sip), w); P.mix('ny', q.look * 0.3, w); reach(P, 1, lerp(0.13, 0.075, sip), hy + lerp(0.22, TRUNK + 0.05, sip), hz + lerp(0.3, 0.2, sip), w, hy, hz, c); P.back(1, 0.8, lerp(0.05, 0.25, sip), lerp(0.4, 0.55, sip), w); P.elbow(1, lerp(0.7, 0.95, sip), -0.8, -0.1, w); P.mix('cu1', 0.62, w); fast = 0.2; }
  }
  return moving || k < 1 ? Math.max(rate, 15) : lerp(4.2, 30, Math.max(fast * w, 0));
}

const p = new THREE.Vector3(), r = new THREE.Quaternion(), e = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1), PALM = new THREE.Vector3(0, 0.088, -0.045);
/** Matara: gövde, omuz, kapak. Köşe renkli; telefonun malzemesiyle çizilir. */
export function createBottle(material) {
  const g = new THREE.LatheGeometry([[0, -0.1], [0.031, -0.1], [0.034, -0.094], [0.034, 0.03], [0.029, 0.045], [0.034, 0.06], [0.034, 0.075], [0.018, 0.1], [0.018, 0.102], [0.02, 0.104], [0.02, 0.124], [0.011, 0.13], [0, 0.13]].map(([x, y]) => new THREE.Vector2(x, y)), 14).toNonIndexed(), P = g.attributes.position, C = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i += 3) { const y = (P.getY(i) + P.getY(i + 1) + P.getY(i + 2)) / 3, c = y > 0.099 ? [0.03, 0.035, 0.045] : y > -0.045 && y < -0.005 ? [0.93, 0.9, 0.82] : [0.03, 0.27, 0.42]; for (let k = 0; k < 3; k++) C.set(c, (i + k) * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.deleteAttribute('uv'); const m = new THREE.Mesh(g, material); m.name = 'matara'; m.visible = m.castShadow = false; m.matrixAutoUpdate = false; m.frustumCulled = false; return m;
}
/** Matarayı sağ avucun içine koyar; yudumda ağzı aşağı döner. */
export function holdBottle(m, rig, hand, q) { const sip = smooth(0.55, 1, q.age) * (1 - smooth(2.1, 2.6, q.age)); p.copy(PALM).applyQuaternion(rig.quat[hand]).add(rig.pos[hand]); m.matrix.compose(p, r.setFromEuler(e.set(lerp(-0.1, -1.85, sip), 0, 0)), ONE); m.matrixWorldNeedsUpdate = true; }
