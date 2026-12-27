import { Color } from 'three';
import { rng } from '../core/math.js';
import { people } from './life-pack.js';
import { ROOT, root, skeleton, solve } from './life-rig.js';
import { figure, hands, plant } from './crowd-pose.js';
/**
 * Kasabalılar: yirmi iki ayrı kişi, hazır modellerden (life-pack.js). Modeller +z'ye bakar, +x soldadır; dinlenme pozunda kollar yanda, tabanlar yerde düzdür.
 * Kalabalık ayarda aynı kişi ikinci kez gelirse başka renk giyinir.
 */
export const BONES = 13;
const PELVIS = 0, CHEST = 1, HEAD = 2, ARM = [3, 5], FORE = [4, 6], THIGH = [7, 9], SHIN = [8, 10], FOOT = [11, 12], UP = [0, 0, 1, 1, 3, 1, 5, 0, 7, 0, 9, 8, 10];
/** Taban: bilekten yere, parmak kökünün ve topuğun bilekten uzaklığı (m, 1.75 m'lik kişide). */
const BALL = 0.15, HEEL = 0.055;

/** held: [sol el, sağ el]. renk: ikinci gelişte giyilenler; yuvalar 1 üst, 2 alt, 3 ek (yelek, şapka), 4 saç. */
export const TYPES = {
  firinci: { voice: 'esnaf', speed: 0.95, armUp: 1 },
  teyze: { voice: 'teyze', speed: 0.95, held: ['file', null], skirt: 0.4, renk: [{ 1: '#c9d6cf', 2: '#7fa6c4', 3: '#2f7d8a' }] },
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
  satici: { voice: 'esnaf', speed: 1.05 },
  kayikci: { voice: 'amca', speed: 1.1 },
  yerel: { voice: 'amca', speed: 1.1 },
  yerelK: { voice: 'teyze', speed: 1.2, skirt: 0.6 },
  uzunboy: { voice: 'genc', speed: 1.35 },
  komsu: { voice: 'teyze', speed: 0.95, skirt: 0.7 },
};
export const CAST = ['firinci', 'teyze', 'amca', 'cocuk', 'turist', 'gencK', 'dede', 'garson', 'hanim', 'kiz', 'uzunboy', 'balikci', 'turistK', 'yerel', 'yerelK', 'gencK2', 'satici', 'komsu', 'delikanli', 'memur', 'bey', 'kayikci', 'cocuk', 'turist', 'hanim', 'gencK'];

const _c = new Color(), rgb = hex => (_c.set(hex), [_c.r, _c.g, _c.b]);
/** Giysi dokuda ve köşede boyasızdır, rengi yuvasından gelir: kişinin giydiği, yoksa modelin kendi rengi. */
const dye = (M, wear) => (q, s) => (s ? rgb(wear[s] || M.renk[s] || '#ffffff') : [1, 1, 1]);
/** Yarış seyircisi (life-fans.js): look, crowd-looks.js LOOKS satırı. kid: omzundaki çocuk. */
export function buildFan(R, { body, renk = {}, kid }, look = 0) {
  const M = people()[body], b = R.alloc(BONES), child = !kid && /cocuk|kiz|bebe/.test(body);
  return { type: body, look, id: R.ready(b, M.kad, dye(M, renk), 1), base: b, fig: figure(M.piv, M.boy), scale: M.boy / 1.75, armUp: 0, voice: child ? 'cocuk' : /nine|anne|komsu/.test(body) ? 'teyze' : /dayi|baba|bey|kayikci/.test(body) ? 'amca' : 'genc', kid: kid ? buildFan(R, { body: kid }) : null };
}
/** Bir kişiyi iskelete ekler. */
export function buildPerson(R, type, seed) {
  const T = TYPES[type], M = people()[type], r = rng(seed * 977 + 13), n = (R.crowd ||= {})[type] = (R.crowd[type] ?? -1) + 1, wear = n ? T.renk?.[(n - 1) % T.renk.length] || {} : {}, b = R.alloc(BONES), P = M.piv;
  const id = R.ready(b, M.kad, dye(M, wear)), size = n ? r.range(0.96, 1.03) : 1, held = T.held || [null, null];
  return {
    type, id, base: b, bones: skeleton(UP.map((u, k) => (k ? [u, P[k * 3], P[k * 3 + 1], P[k * 3 + 2]] : [0, 0, 0, 0]))), size, scale: M.boy * size / 1.75, hunch: T.hunch || 0, armUp: T.armUp || 0, held, speed: T.speed, voice: T.voice, skirt: T.skirt || 0,
    fig: figure(P, M.boy), idle: [!T.armUp && (!held[0] || held[0] === 'telefon'), !held[1] || held[1] === 'telefon'], free: T.armUp || !held[1] ? 1 : 0, full: !!(T.armUp || held[0] || held[1]), // idle: tavır yapabilen kol (sol, sağ); free: el sallayan; full: iki eli birden boş değil
    swing: r.range(0.8, 1.2) * (T.hunch ? 0.7 : 1), wide: r.range(0.8, 1.3), // kendi yürüyüşü: kolunun genliği, ayaklarının arası
  };
}

/** Adım: evrenin bir radyanında gidilen yol (m). Yavaş yürüyen kısa, koşan uzun atar; life-walkers.js evreyi bununla ilerletir ki basan ayak kaymasın. */
export const stride = (D, P) => D.scale * 0.2 * (0.62 + 0.38 * P.walk + 0.7 * P.run) * (1 - 0.18 * D.skirt);
const ANG = new Float32Array(BONES * 3), PI = Math.PI, fx = [0, 0], fy = [0, 0], fz = [0, 0], fa = [0, 0];
/** Kemik k'nın açıları. Küçük ve hep aynı biçimde çağrılır: motor yerine açar, çöp üretmez. */
const turn = (k, x, y, z) => { const j = k * 3; ANG[j] = x; ANG[j + 1] = y; ANG[j + 2] = z; };
/** Ön kol: a kadar bükülür, b kadar kendi ekseninde döner (avuç yukarı bakar). */
function roll(k, a, b) { const sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b); turn(k, Math.asin(sa * cb), Math.atan2(sb, ca * cb), Math.atan2(sa * sb, ca)); }
/** Tek elle yapılan tavırlar: öteki kol yürüyüşünde kalır. */
const ONE = { salla: 1, isaret: 1, yumruk: 1 };
/** Kalçanın bir adımda inip kalktığı en çok yol (m, 1.75 m'lik kişide): gerçek yürüyüşte 4-5 cm'dir, basan diz hafif bükük kalır. Arkadaki topuk kalktığı için en alçak yer, düz tabanla hesaplanandan 2 cm yukarıdadır. */
const RISE = 0.040;
/**
 * Poz. P: { x,y,z,yaw, phase (yürüyüş evresi rad), walk 0..1 (adım genliği), run 0..1, hop 0..1 (sıçrama: kollar havada), arm (crowd-pose.js ACTS'tan el duruşu), armK 0..1 (payı), q (coşkusu),
 *           talk 0..1, look (baş yaw), nod (baş eğimi), t (sn), fear 0..1 (diz kırar, sırtını toplar) }
 */
export function posePerson(out, D, P) {
  const w = P.walk, t = P.t, s = Math.sin(P.phase), calm = 1 - w, br = Math.sin(t * 1.7 + D.base) * 0.012, hop = P.hop, F = D.fig, K = F.k;
  // Omuzlar ve kollar bacağın tersine, topuk basınca en geride: cw ön bacağın sol (+) ya da sağ (-) oluşu
  const cw = Math.cos(P.phase - 0.32) * w, sway = calm * Math.sin(t * 0.55 + D.base) * 0.025, lean = 0.045 * w + 0.12 * P.run * w + D.hunch * 0.35;
  // Bacaklar: basan taban yerde kalır, gövde üstünden geçer (ters kinematik); arkada topuk kalkar, ayak savrulup topukla basar. Kalça iki bacağın da yettiği en alçak yerden başlar, basan bacağın üstünde yumuşakça yükselir.
  const go = Math.min(1, w * 3), duty = 0.6 - 0.24 * P.run, C = stride(D, P) * 6.2832 / D.size, turnY = -cw * (0.10 + 0.05 * P.run) * (1 - 0.5 * D.skirt), roll3 = s * 0.050 * w * (1 - 0.4 * D.skirt), b0 = Math.sin(t * 0.43 + D.base), rest = calm * Math.max(-1, Math.min(1, b0 * 1.7)), shift = (rest * 0.034 + s * 0.020 * w) * K, crouch = P.fear * 0.07 * K; let hip = 0.02 * K * P.run * go;
  const zc = duty * C * 0.5 * go, G0 = F.legs[0], LL = (G0.l1 + G0.l2) ** 2 * 0.992, low = Math.sqrt(Math.max(0.1, LL - (zc + Math.abs(G0.ankle[2] - G0.a[2])) ** 2)) + G0.ankle[1] - G0.a[1];
  for (let i = 0; i < 2; i++) {
    const G = F.legs[i], u = ((P.phase / 6.2832 + 0.5 * i) % 1 + 1) % 1, st = u < duty, p = st ? u / duty : (u - duty) / (1 - duty), e = p * p * (3 - 2 * p); let z = duty * C * (st ? 0.5 - p : e - 0.5), tip = st ? (p < 0.18 ? -0.32 * (1 - p / 0.18) : p > 0.62 ? 0.8 * ((p - 0.62) / 0.38) ** 1.5 : 0) : 0.8 + (-1.12) * e, up = st ? 0 : (0.030 + 0.10 * P.run) * Math.sin(p * PI) * K;
    z *= go; tip *= go * (1 - 0.35 * D.skirt); up *= go; const sn = Math.sin(tip); fz[i] = z + (tip > 0 ? BALL * (1 - Math.cos(tip)) * K : 0) + G.ankle[2] + calm * (i ? -0.02 : 0.03) * K; fy[i] = G.ankle[1] + up + (tip > 0 ? BALL * sn : -HEEL * sn) * K; fa[i] = tip; fx[i] = Math.abs(G.a[0]) * (0.9 - 0.16 * w) * D.wide + 0.028 * calm * K;
    const dz = fz[i] - G.a[2], reach = Math.sqrt(Math.max(0.1, LL - dz * dz)) + fy[i] - G.a[1]; if (reach < hip) hip = reach;
  }
  const soft = Math.min(hip, low + 0.022 * K + RISE * K * (0.5 - 0.5 * Math.cos(2 * P.phase - 0.63))); hip += (soft - hip) * go * (1 - P.run) - crouch;
  const cr = Math.cos(roll3), sr = Math.sin(roll3), hy = G0.a[1], sx = shift + sr * hy; hip += (1 - cr) * hy;
  for (let i = 0; i < 2; i++) {
    const sd = i ? -1 : 1, x = sd * fx[i] - sx, y = fy[i] - hip; turn(THIGH[i], -hop * (i ? 0.62 : 0.30), 0, sd * hop * 0.10); turn(SHIN[i], hop * (i ? 0.95 : 0.6), 0, 0); turn(FOOT[i], hop * 0.15, 0, 0); plant(ANG, F, i, x * cr + y * sr, y * cr - x * sr, fz[i], fa[i], sd * (0.10 + 0.08 * calm), turnY, hop);
  }
  ROOT[0] = P.x + sx * Math.cos(P.yaw) * D.size; ROOT[1] = P.y + (hip * (1 - hop) - hop * 0.02) * D.size; ROOT[2] = P.z - sx * Math.sin(P.yaw) * D.size; ROOT[3] = P.yaw + turnY; ROOT[4] = 0; ROOT[5] = roll3 * (1 - hop); ROOT[6] = ROOT[7] = ROOT[8] = D.size; root(out, D.base * 16);
  const cy = cw * (0.24 + 0.12 * P.run) * D.swing + P.talk * Math.sin(t * 1.9) * 0.08, cx = lean + D.hunch * 0.6 + br - hop * 0.10 + P.fear * 0.16, cz = -roll3 * 1.4 - sway * 1.4 - rest * 0.05;
  turn(CHEST, cx, cy, cz);
  if (D.armUp) turn(HEAD, -lean - br, P.look * 0.35 - cy - turnY, -cz); else turn(HEAD, P.nod - lean * 0.75 - D.hunch * 0.45 - P.fear * 0.12 + P.talk * Math.sin(t * 5.1) * 0.05 - 0.02 * Math.cos(2 * P.phase) * w, P.look - (cy + turnY) * 0.9, sway * 0.8 - cz * 0.75 - P.look * 0.06);
  for (let i = 0; i < 2; i++) {
    const sd = i ? -1 : 1, carry = D.held[i], phone = carry === 'telefon', still = carry && !phone ? 0.35 : 1, tray = D.armUp && !i; // tray: ekmek tablasını tutan kol
    // Kol: omuzdan sallanır, öne gelirken dirsek bükülür; üstüne tavırlar karışır. ileri: kol önde (+) mi arkada (-) mı
    const ileri = -sd * cw * still * D.swing; let ax = -ileri * (0.40 + 0.3 * P.run) + 0.05 * w + 0.03 - D.hunch * 0.1, az = sd * 0.035, ay = -sd * 0.10 * w, fx = -0.20 - 0.10 * w * still - Math.max(0, ileri + 0.35) * 0.27 - P.run * w * 1.0 * still, fy = 0, fz = 0, up = 0;
    if (phone && P.run < 0.3) { ax = ax * 0.2 - 0.5 * calm - 0.1; fx = -0.4 - 1.05 * calm; ay = -sd * 0.25 * calm; up = calm; }
    if (carry === 'baston') { ax = -0.12 - s * 0.22 * w; fx = -0.12; }
    if (tray) { ax = -1.8; ay = -0.31; az = 0.23; fx = -0.87; fy = 1.04; fz = -0.92; } // parmaklar tablanın ön kenarını kavrar
    if (P.talk > 0.01 && !tray) { const k = P.talk * (0.55 + 0.45 * Math.sin(t * 2.3 + i * 2.2 + D.base)) * (carry && !phone ? 0.3 : 1); ax += (-0.42 - ax) * k; fx += (-1.25 + Math.sin(t * 6 + i) * 0.22 - fx) * k; ay += sd * 0.35 * k; }
    if (hop > 0.01 && !tray) { ax += (-0.35 - ax) * hop; az += (sd * (carry ? 0.3 : 0.62) - az) * hop; fx += (-0.85 - fx) * hop; fz += (sd * 0.15 - fz) * hop; }
    turn(ARM[i], ax, ay, az); if (up > 0.01) roll(FORE[i], fx, sd * 1.35 * up); else turn(FORE[i], fx, fy, fz);
  }
  if (P.armK > 0.01) { const o = ONE[P.arm]; hands(ANG, F, P.arm, t, P.q, P.armK * (1 - hop), D.idle[0] && (!o || D.free === 0), D.idle[1] && (!o || D.free === 1)); }
  solve(out, D.base, D.bones, ANG);
}
