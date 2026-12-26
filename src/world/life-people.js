import { Color } from 'three';
import { rng } from '../core/math.js';
import { people } from './life-pack.js';
import { ROOT, root, skeleton, solve } from './life-rig.js';
import { figure, plant } from './crowd-pose.js';
/**
 * Kasabalılar: on altı ayrı kişi, hazır modellerden (life-pack.js). Modeller +z'ye bakar, +x soldadır; dinlenme pozunda kollar yanda, tabanlar yerde düzdür.
 * Kalabalık ayarda aynı kişi ikinci kez gelirse başka renk giyinir.
 */
export const BONES = 13;
const PELVIS = 0, CHEST = 1, HEAD = 2, ARM = [3, 5], FORE = [4, 6], THIGH = [7, 9], SHIN = [8, 10], FOOT = [11, 12], UP = [0, 0, 1, 1, 3, 1, 5, 0, 7, 0, 9, 8, 10];
/** Taban: bilekten yere, parmak kökünün ve topuğun bilekten uzaklığı (m, 1.75 m'lik kişide). */
const BALL = 0.15, HEEL = 0.055;

/** held: [sol el, sağ el]. renk: ikinci gelişte giyilenler; yuvalar 1 üst, 2 alt, 3 ek (yelek, şapka), 4 saç. */
export const TYPES = {
  firinci: { voice: 'esnaf', speed: 0.95, armUp: 1 },
  teyze: { voice: 'teyze', speed: 0.95, held: ['file', null], skirt: 0.4, renk: [{ 1: '#c9d6cf', 2: '#7fa6c4', 3: '#f3e3ea' }] },
  amca: { voice: 'amca', speed: 1.05, renk: [{ 1: '#b9cbd6', 2: '#3f4a57', 3: '#4b5a50', 4: '#6d6862' }] },
  cocuk: { voice: 'cocuk', speed: 1.65, held: ['top', null], renk: [{ 1: '#d6ecf4', 2: '#7a6a4c', 3: '#c8302a', 4: '#2e211a' }] },
  turist: { voice: 'turist', speed: 0.9, renk: [{ 1: '#cfe8ec', 2: '#8f9aa0', 3: '#c8302a', 4: '#8a5a34' }] },
  gencK: { voice: 'genc', speed: 1.3, held: [null, 'telefon'], renk: [{ 1: '#e9e4da', 2: '#2c3036', 4: '#2a1b14' }] },
  dede: { voice: 'dede', speed: 0.68, held: [null, 'baston'], hunch: 0.22, renk: [{ 1: '#c3cdd0', 2: '#4a4a48', 3: '#454d55' }] },
  delikanli: { voice: 'genc', speed: 1.35, renk: [{ 1: '#2f6350', 2: '#3a3f46', 4: '#1f1713' }] },
  hanim: { voice: 'teyze', speed: 1.05, held: ['canta', null], skirt: 1, renk: [{ 1: '#d3dcea', 2: '#a4846f', 3: '#b5447a' }] },
  kiz: { voice: 'cocuk', speed: 1.6, renk: [{ 1: '#e58aa6', 4: '#2b1c14', 3: '#1f8a83' }] },
  turistK: { voice: 'turist', speed: 0.9, held: [null, 'canta'], skirt: 0.7, renk: [{ 1: '#cfe0f0', 4: '#7a4a2a' }] },
  balikci: { voice: 'amca', speed: 0.95, held: ['kova', null] },
  garson: { voice: 'genc', speed: 1.25 },
  gencK2: { voice: 'genc', speed: 1.35 },
  bey: { voice: 'amca', speed: 1.1 },
  memur: { voice: 'teyze', speed: 1.2, held: [null, 'canta'], skirt: 1 },
};
export const CAST = ['firinci', 'teyze', 'amca', 'cocuk', 'turist', 'gencK', 'dede', 'garson', 'hanim', 'kiz', 'delikanli', 'balikci', 'turistK', 'bey', 'memur', 'gencK2', 'amca', 'teyze', 'cocuk', 'gencK', 'delikanli', 'hanim', 'turist', 'dede', 'turistK', 'kiz'];

const _c = new Color(), rgb = hex => (_c.set(hex), [_c.r, _c.g, _c.b]);
/** Yakın kademenin dokusunda giysi beyazdır, rengi köşeden gelir; uzak kademelerin dokusu kişinin kendi rengindedir, köşede yalnız farkı durur. */
const dye = (M, wear) => (q, s) => { if (!s) return [1, 1, 1]; const own = rgb(M.renk[s] || '#ffffff'), c = wear[s] ? rgb(wear[s]) : own; return q ? c.map((v, e) => v / Math.max(own[e], 1e-3)) : c; };
/** Yarış seyircisi (life-fans.js): look, crowd-looks.js LOOKS satırı. kid: omzundaki çocuk. */
export function buildFan(R, { body, renk = {}, kid }, look = 0) {
  const M = people()[body], b = R.alloc(BONES), child = !kid && /cocuk|kiz|bebe/.test(body);
  return { type: body, look, id: R.ready(b, M.kad, dye(M, renk)), base: b, fig: figure(M.piv, M.boy), scale: M.boy / 1.75, armUp: 0, voice: child ? 'cocuk' : /nine|anne/.test(body) ? 'teyze' : /dayi|baba/.test(body) ? 'amca' : 'genc', kid: kid ? buildFan(R, { body: kid }) : null };
}
/** Bir kişiyi iskelete ekler. */
export function buildPerson(R, type, seed) {
  const T = TYPES[type], M = people()[type], r = rng(seed * 977 + 13), n = (R.crowd ||= {})[type] = (R.crowd[type] ?? -1) + 1, wear = n ? T.renk?.[(n - 1) % T.renk.length] || {} : {}, b = R.alloc(BONES), P = M.piv;
  const id = R.ready(b, M.kad, dye(M, wear)), size = n ? r.range(0.96, 1.03) : 1, held = T.held || [null, null];
  return {
    type, id, base: b, bones: skeleton(UP.map((u, k) => (k ? [u, P[k * 3], P[k * 3 + 1], P[k * 3 + 2]] : [0, 0, 0, 0]))), size, scale: M.boy * size / 1.75, hunch: T.hunch || 0, armUp: T.armUp || 0, held, speed: T.speed, voice: T.voice, skirt: T.skirt || 0,
    fig: figure(P, M.boy), free: held[1] && !held[0] ? 0 : 1, full: !!(T.armUp || held[0] || held[1]), // free: el sallayan (boş) kol; full: eli dolu olan alkışlamaz
  };
}

/** Adım: evrenin bir radyanında gidilen yol (m). Yavaş yürüyen kısa, koşan uzun atar; life-walkers.js evreyi bununla ilerletir ki basan ayak kaymasın. */
export const stride = (D, P) => D.scale * 0.2 * (0.62 + 0.38 * P.walk + 0.7 * P.run) * (1 - 0.18 * D.skirt);
const ANG = new Float32Array(BONES * 3), PI = Math.PI, fx = [0, 0], fy = [0, 0], fz = [0, 0], fa = [0, 0];
/** Kemik k'nın açıları. Küçük ve hep aynı biçimde çağrılır: motor yerine açar, çöp üretmez. */
const turn = (k, x, y, z) => { const j = k * 3; ANG[j] = x; ANG[j + 1] = y; ANG[j + 2] = z; };
/** Ön kol: a kadar bükülür, b kadar kendi ekseninde döner (avuç yukarı bakar). */
function roll(k, a, b) { const sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b); turn(k, Math.asin(sa * cb), Math.atan2(sb, ca * cb), Math.atan2(sa * sb, ca)); }
/**
 * Poz. P: { x,y,z,yaw, phase (yürüyüş evresi rad), walk 0..1 (adım genliği), run 0..1, hop 0..1 (sıçrama: kollar havada), clap 0..1, wave 0..1, point 0..1 (el sallayıp azarlama),
 *           talk 0..1, look (baş yaw), nod (baş eğimi), t (sn), fear 0..1, joy 0..1 (kollar havada, sevinç) }
 */
export function posePerson(out, D, P) {
  const w = P.walk, t = P.t, clap = D.full ? 0 : P.clap, wave = D.full ? Math.max(P.wave, P.clap) : P.wave, s = Math.sin(P.phase), c = Math.cos(P.phase), calm = 1 - w, br = Math.sin(t * 1.7 + D.base) * 0.012, hop = P.hop;
  const sway = calm * Math.sin(t * 0.55 + D.base) * 0.025, lean = 0.03 * w + 0.12 * P.run * w + D.hunch * 0.35;
  // Bacaklar: basan taban yerde kalır, gövde üstünden geçer (ters kinematik); arkada topuk kalkar, ayak savrulup topukla basar. Kalça, uzanan bacağın yettiği yere iner: adımın iniş çıkışı buradan doğar.
  const F = D.fig, K = F.k, go = Math.min(1, w * 3), duty = 0.6 - 0.24 * P.run, C = stride(D, P) * 6.2832 / D.size, shift = calm * Math.sin(t * 0.43 + D.base) * 0.03 * K, crouch = P.fear * 0.06 * K, turnY = s * 0.07 * w; let hip = 0.02 * K * P.run * go;
  for (let i = 0; i < 2; i++) {
    const G = F.legs[i], u = ((P.phase / 6.2832 + 0.5 * i) % 1 + 1) % 1, st = u < duty, p = st ? u / duty : (u - duty) / (1 - duty), e = p * p * (3 - 2 * p); let z = duty * C * (st ? 0.5 - p : e - 0.5), tip = st ? (p < 0.18 ? -0.32 * (1 - p / 0.18) : p > 0.62 ? 0.8 * ((p - 0.62) / 0.38) ** 1.5 : 0) : 0.8 + (-1.12) * e, up = st ? 0 : (0.035 + 0.10 * P.run) * Math.sin(p * PI) * K;
    z *= go; tip *= go * (1 - 0.35 * D.skirt); up *= go; const sn = Math.sin(tip); fz[i] = z + (tip > 0 ? BALL * (1 - Math.cos(tip)) * K : 0) + G.ankle[2] + calm * (i ? -0.02 : 0.03) * K; fy[i] = G.ankle[1] + up + (tip > 0 ? BALL * sn : -HEEL * sn) * K; fa[i] = tip; fx[i] = Math.abs(G.a[0]) * (0.9 - 0.25 * w) + 0.028 * calm * K;
    const dz = fz[i] - G.a[2], reach = Math.sqrt(Math.max(0.1, (G.l1 + G.l2) ** 2 * 0.992 - dz * dz)) + fy[i] - G.a[1]; if (reach < hip) hip = reach;
  }
  hip -= crouch;
  for (let i = 0; i < 2; i++) {
    const sd = i ? -1 : 1; turn(THIGH[i], -hop * (i ? 0.85 : 0.25), 0, sd * hop * 0.16); turn(SHIN[i], hop * (i ? 1.15 : 0.7), 0, 0); turn(FOOT[i], hop * 0.1, 0, 0); plant(ANG, F, i, sd * fx[i] - shift, fy[i] - hip, fz[i], fa[i], sd * (0.10 + 0.08 * calm), turnY, hop);
  }
  ROOT[0] = P.x + shift * Math.cos(P.yaw) * D.size; ROOT[1] = P.y + (hip * (1 - hop) - hop * 0.02) * D.size; ROOT[2] = P.z - shift * Math.sin(P.yaw) * D.size; ROOT[3] = P.yaw + turnY; ROOT[4] = ROOT[5] = 0; ROOT[6] = ROOT[7] = ROOT[8] = D.size; root(out, D.base * 16);
  turn(CHEST, lean + D.hunch * 0.6 + br + clap * 0.05 * Math.sin(t * 9) - hop * 0.12 + P.fear * 0.1, -s * 0.16 * w + P.talk * Math.sin(t * 1.9) * 0.08, -sway * 1.4);
  if (D.armUp) turn(HEAD, -lean - br, P.look * 0.35, 0); else turn(HEAD, P.nod - lean * 0.7 - D.hunch * 0.45 + P.talk * Math.sin(t * 5.1) * 0.05, P.look, sway * 0.8);
  for (let i = 0; i < 2; i++) {
    const sd = i ? -1 : 1, carry = D.held[i], phone = carry === 'telefon', still = carry && !phone ? 0.35 : 1, tray = D.armUp && !i; // tray: ekmek tablasını tutan kol
    // Kol: yürüyüş sallanışı, üstüne tavırlar karışır
    let ax = (i ? 1 : -1) * -s * (0.42 + 0.3 * P.run) * w * still + 0.04 - D.hunch * 0.1, az = 0, ay = 0, fx = -0.1 - 0.12 * w - P.run * w * 1.1 * still, fy = 0, fz = 0, up = 0;
    if (phone && P.run < 0.3) { ax = ax * 0.2 - 0.5 * calm - 0.1; fx = -0.4 - 1.05 * calm; ay = -sd * 0.25 * calm; up = calm; }
    if (carry === 'baston') { ax = -0.12 - s * 0.22 * w; fx = -0.12; }
    if (tray) { ax = -1.8; ay = -0.31; az = 0.23; fx = -0.87; fy = 1.04; fz = -0.92; } // parmaklar tablanın ön kenarını kavrar
    if (P.talk > 0.01 && !tray) { const k = P.talk * (0.55 + 0.45 * Math.sin(t * 2.3 + i * 2.2 + D.base)) * (carry && !phone ? 0.3 : 1); ax += (-0.42 - ax) * k; fx += (-1.25 + Math.sin(t * 6 + i) * 0.22 - fx) * k; ay += sd * 0.35 * k; }
    if (clap > 0.01) { const k = clap, q2 = 0.5 + 0.5 * Math.sin(t * 19); ax += (-0.5 - ax) * k; ay += (-sd * (0.11 + q2 * 0.22) - ay) * k; az += (-sd * 0.2 - az) * k; fx += (-1.3 - fx) * k; }
    if (P.point > 0.01 && i === D.free) { const k = P.point; ax += (-1.2 + Math.sin(t * 11) * 0.12 - ax) * k; ay += (-sd * 0.12 - ay) * k; az += (sd * 0.12 - az) * k; fx += (-1.3 + Math.sin(t * 11) * 0.34 - fx) * k; up -= up * k; }
    // El sallama: üst kol yana omuz hizasına kalkar, önkol dik durur, avuç öne bakar (dönüşün yarısı omuzda, yarısı önkolda)
    if (wave > 0.01 && i === D.free) { const k = wave; ax += (-0.7 - ax) * k; ay += (sd * 0.21 - ay) * k; az += (sd * 1.28 - az) * k; fx += (-1.65 + Math.sin(t * 9) * 0.32 - fx) * k; fy += (sd * 0.77 - fy) * k; up -= up * k; }
    if (hop > 0.01 && !tray) { ax += (-0.4 - ax) * hop; az += (sd * (carry ? 0.4 : 1.25) - az) * hop; fx += (-0.4 - fx) * hop; fz += (sd * (carry ? 0.1 : 0.45) - fz) * hop; }
    if (P.fear > 0.01 && !tray) { const k = P.fear * (carry && !phone ? 0.4 : 1); ax += (-1.35 - ax) * k; ay += (-sd * 0.35 - ay) * k; fx += (-1.95 - fx) * k; az += (sd * 0.02 - az) * k; up -= up * k; }
    if (P.joy > 0.01 && !tray && (!carry || phone)) { const k = P.joy; ax += (-0.2 - ax) * k; ay -= ay * k; az += (sd * (2.45 + Math.sin(t * 9 + i * 1.7) * 0.16) - az) * k; fx += (-0.3 + Math.sin(t * 9 + i) * 0.22 - fx) * k; up -= up * k; }
    turn(ARM[i], ax, ay, az); if (up > 0.01) roll(FORE[i], fx, sd * 1.35 * up); else turn(FORE[i], fx, fy, fz);
  }
  solve(out, D.base, D.bones, ANG);
}
