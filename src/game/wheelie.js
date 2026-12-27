import { clamp, damp, lerp, sat, smooth } from '../core/math.js';
import { gain } from '../data/skills.js';

/**
 * Tek teker: bisikletin yüzeye göre açısı (a) ve onun hızı (v). Denge noktasının önünde ağırlık ön tekeri indirir, arkasında geriye devirir; tam üstünde bisiklet neredeyse ağırlıksızdır.
 * Ön tekeri disk kaldırır; ondan sonra basılı disk ya da ileri itili çubuk (gas) çeker, ikisi de bırakılınca iner; öbür el zıplamaya boş kalır. Çubuğu ileri tutan diski ne zaman bırakırsa bıraksın ön teker havada kalır:
 * geriye kaçmışsa önce denge noktasına iner, orada çubuk tutar. Fren burnu çabuk indirir. Kısa bırakış düzeltmedir, süren bırakış ön tekeri yarım saniyede yere koyar.
 * Üç düzey aynı bisiklettir; yalnız yardım değişir. kolay: basılı tutan sürücü bölgede tutulur (calm), birkaç saniye sonra yardım yorulur, kısa dokunuşlar onu dinlendirir; geriye kaçan bisikleti kendisi öne bırakır.
 */
export const BALANCE = 0.82, MIN_SPEED = 1.4, CRUISE = 7.4; // rad: denge noktası (47°); m/s: bundan yavaşken kalkmaz; pedalla tutulan hız
/**
 * zone: bölgenin yarı genişliği (rad), fall: denge noktasından kaçışın sertliği (1/sn), pull/drop: bölgede basılıyken geriye, kısa bırakışta öne gidiş (rad/sn), back: buradan ötesi arkaya düşüştür (denge noktasından, rad),
 * calm: yardımın bölgeyi tuttuğu ilk süre, rest: kısa bir dokunuşla kazanılan süre (sn), train: yardımsız düzeyde öğrenilen her basamağın calm'a kattığı süre (sn), wob: yalpanın boyu, grow: süre uzadıkça büyüyüşü, nudge: geri çekilen çubuğun düzeltme sayıldığı süre (sn), stay: kolların ve sırtın dayandığı süre (sn): sonra çekiş söner, yalpa büyür, en iyi el de inmek zorunda kalır.
 */
export const LEVELS = {
  kolay: { zone: 0.17, fall: 0.7, pull: 0.42, drop: 0.55, back: 0.36, calm: 4.5, rest: 2.4, wob: 0.35, grow: 0.3, nudge: 0.4, stay: 19, save: true },
  normal: { zone: 0.14, fall: 0.8, pull: 0.3, drop: 0.6, back: 0.48, calm: 0, rest: 0, train: 1.5, wob: 0.55, grow: 0.7, nudge: 0.3, stay: 17, save: false },
  pro: { zone: 0.11, fall: 2.1, pull: 0.62, drop: 0.7, back: 0.4, calm: 0, rest: 0, train: 0.9, wob: 0.9, grow: 0.8, nudge: 0.1, stay: 15, save: false },
};
/**
 * Öğrenilmiş tek teker (data/skills.js, 0..5): düzeyin sayıları ustalıkla yumuşar, 0 düzeyin kendisidir. Asıl fark dayanmadır (stay): her basamak bir öncekinin dörtte birinden çok uzun; onu elden bağımsız herkes duyar. Bölge genişler, denge noktasından kaçış ve yalpa azalır, yorgunluk geç gelir, süren bırakış geç iner (tap).
 * lift: ön tekeri daha çabuk kaldırır; ride: taş, basamak ve uygunsuz hız onu daha az sarsar. calm, rest, firm: usta beden bir süre dengeyi kendisi tutar, kısa düzeltmeler onu tazeler; firm bunun gücüdür. Hiç düzeltmeyen usta da sonunda düşer.
 */
const learn = (L, k) => ({ ...L, zone: L.zone * (1 + 0.09 * k), back: L.back * (1 + 0.05 * k), fall: L.fall * (1 - 0.1 * k), wob: L.wob * (1 - 0.1 * k), grow: L.grow * (1 - 0.12 * k), calm: L.calm * (1 + 0.6 * k) || L.train * k, rest: L.rest * (1 + 0.15 * k) || L.train * 0.3 * k, firm: L.calm ? 1 : 0.13 * k, tap: 1 + 0.22 * Math.sqrt(k), stay: L.stay * (1 + gain('wheelie', k)), lift: 1 + 0.07 * k, ride: 1 - 0.13 * k });
const LEARNT = Object.fromEntries(Object.entries(LEVELS).map(([id, L]) => [id, [0, 1, 2, 3, 4, 5].map(k => learn(L, k))]));
/** Düzeyin ve becerinin sayıları. */
export const levelAt = (level, skill) => (LEARNT[level] || LEARNT.pro)[skill | 0] || LEARNT[level][0];
const TAP = [0.2, 0.5], DOWN = 3.6, LIFT = [1.7, 3.1], QUICK = 12, BRAKE = 2.6, EASE = [0.75, 3.2]; // sn: bırakışın düzeltme olmaktan çıkıp inişe döndüğü ara; rad/sn: inişin hızı, kalkışın hızı (uzun, kısa bisiklet); açısal hızın hedefine varışı (1/sn); tam frenin burnu indirişi; EASE: çubuğu geri çeken önce bununla indirir (rad/sn, sapma başına 1/sn): düzeltmektir, süren çekiş yere koyar
const COAST = 0.35, LEGS = 0.65, STALL = [2.6, 1.5]; // tek başına pedalın çekişi, diskinkinin payı; pedalsız tutulan bisikletin geriye gidişi (çekişin payı); m/s: ağırlaşan bisikletin ön tekeri havada duramaz
export const MARKS = [10, 25, 50, 100, 250, 500, 1000]; // m: ekranda, seste ve elde duyulan taşlar
const OFF = 1.15; // sn: geriden inip bisikletin ardından koşma
const ROUGH = { cobble: 0.5, stone: 0.25, tile: 0.2, wood: 0.3, dirt: 0.5, trail: 0.6, grass: 0.7, gravel: 0.9, sand: 1, rock: 1 };
export const nimble = geo => sat((1.3 - geo.wheelbase) / 0.28); // 0 uzun iniş bisikleti, 1 kısa hafif bisiklet

/** Üç uyumsuz dalga: yalpa düzenli sallanmaz. -1..1 */
const sway = t => (Math.sin(t * 2.3) + 0.7 * Math.sin(t * 3.7 + 1.3) + 0.5 * Math.sin(t * 6.1 + 0.4)) / 2.2;

export function createWheelie({ bus }) {
  /**
   * Herkesin okuduğu durum. on: ön teker havada; k: 0..1 varlığı; e: denge noktasından sapma (rad, + geri); zone: bölgenin içinde ne kadar (0..1); edge: arkaya düşmeye yakınlık (0..1);
   * m, good: gidilen yol ve onun bölgede geçen payı (m); t: süre; slope: sakin yüzey eğimi; off: geriden inmiş, koşuyor (0..1); roll: yalpanın yatışı; n: kaçıncı tek teker; spin: ön tekerin dönüş hızı (m/s).
   */
  const W = { on: false, k: 0.0001, a: 0.0001, v: 0.0001, e: -BALANCE, zone: 0.0001, edge: 0.0001, m: 0.0001, good: 0.0001, t: 0.0001, slope: 0.0001, off: 0.0001, roll: 0.0001, n: 0, spin: 0.0001, held: false, latch: false, tail: false, half: LEVELS.pro.zone, back: LEVELS.pro.back, tired: 0.0001 };
  let relT = 9, brkT = 9, mark = 0, down = false, ease = false, calmT = 0, calm = 0.0001, offT = 0, refuse = false, was = false, clock = 0.0001, airT = 0, inside = false;

  function start(a, tail) {
    W.on = true; W.tail = tail; W.n++; W.m = W.good = W.t = 0; mark = 0; W.a = a; W.v = tail ? 0 : 0.6; relT = brkT = 0; calmT = -1; calm = 1; inside = false; airT = 0; W.latch = ease = false; bus.emit('wheelie', { phase: 'start', tail, n: W.n });
  }
  /** how: 'down' indi, 'hop' zıplayıp çıktı, 'air' yerden kesildi, 'off' geriden indi, 'crash'. */
  function end(how) { if (!W.on) return; W.on = W.latch = false; W.v = 0; bus.emit('wheelie', { phase: 'end', how, m: W.m, good: W.good, t: W.t, n: W.n, tail: W.tail }); }
  function reset() { W.on = W.latch = false; W.k = W.a = W.v = W.zone = W.edge = W.off = W.roll = W.slope = W.tired = 0; W.e = -BALANCE; offT = 0; refuse = false; relT = 9; }

  /**
   * Yerdeki bir adım. s: yüzeyin eğimi, floor: ön tekerin yere değdiği açı (sakin eğime göre), c: { hold: disk basılı, gas: oyuncu pedala basıyor, brake, speed, mat, stair, agile, level, skill }. Yunuslama açısını döner; W.on değilken null.
   */
  function step(dt, s, floor, c) {
    clock += dt; const L = levelAt(c.level, c.skill), av = Math.abs(c.speed); W.half = L.zone; W.back = L.back; if (!c.hold && !(W.latch && c.gas)) refuse = false; const disc = c.hold && !refuse, tap = disc && W.latch && !down;
    if (disc) ease = false; else if (down && W.on) W.latch = ease = true; if (W.a <= BALANCE) ease = false; // latch: disk bırakıldı, sıra çubukta; ease: denge noktasına inmesi bekleniyor
    down = disc; const gas = W.latch && c.gas && !refuse, hold = W.held = disc || gas && !ease;
    W.slope += (s - W.slope) * (1 - Math.exp(-(W.on ? 6 : 30) * dt));
    if (offT > 0) return away(dt);
    if (!W.on) {
      if (disc && c.speed > MIN_SPEED && !(c.brake > 0.3)) start(Math.max(0, floor), false); else { W.k = damp(W.k, 0, 14, dt); W.zone = W.edge = 0; W.roll = damp(W.roll, 0, 8, dt); was = hold; return null; }
    }
    airT = 0; W.t += dt; const e = W.a - BALANCE, up = hold && e < -L.zone;
    if (hold) { if ((tap || !was && relT > 0.03 && relT < 0.34) && W.a > BALANCE - L.zone * 2) { calmT = Math.max(calmT, L.rest * (1 - 0.45 * sat(W.t / 60))); W.v = Math.min(0, W.v); } relT = 0; } else relT = e > 0 || gas ? 0 : relT + dt; was = hold; brkT = c.brake > 0.1 ? e > 0 ? 0 : brkT + dt : 0; const grip = clamp(c.brake, 0, 1), firm = c.brake > 0.1 ? smooth(L.nudge, L.nudge + 0.2, brkT) : 1; // firm: geri çekiş düzeltme mi (0), indirme mi (1)
    // kısa dokunuş bisikleti yatıştırır
    // Yardımın dinlenmişliği: bölgeye ilk varışta başlar, bitince iki saniyede tükenir
    if (!L.calm) calm = 0; else { if (calmT < 0 && e > -L.zone) calmT = L.calm; if (calmT > 0) { calmT = Math.max(0, calmT - dt); calm = Math.min(1, calm + 4 * dt); } else if (calmT === 0) calm = Math.max(0, calm - 0.42 * dt); } const weak = Math.max(0, W.t - L.stay) / (L.stay * 0.5); W.tired = Math.max(L.save ? 1 - calm : sat(W.t / 14) * (1 - calm * L.firm), sat(weak * 2)); // weak: dayanma bitti, süre yarısı kadar daha geçince çekiş tümden söner
    const age = Math.log1p(W.t / 12), rough = (ROUGH[c.mat] || 0) * sat(av / 6), pace = smooth(3.4, 2, av) + smooth(12, 16, av), wob = L.wob * (1 + L.grow * age) * (0.35 + 0.65 * W.tired + (rough + 1.1 * c.stair + pace) * L.ride + 1.5 * weak) * sway(clock * (1 + 0.3 * c.stair));
    const lean = Math.sign(e) * Math.max(0, Math.abs(e) - L.zone * 0.35), gravity = clamp(lean * L.fall * (1 + 0.2 * age), -0.9, 0.9); let rate;
    if (up) rate = Math.min(lerp(LIFT[0], LIFT[1], c.agile) * L.lift, 0.4 + 5 * (-e)) * (c.gas ? 1 : 0.8) - weak * 3; // çekiş: hızla kalkar, bölgeye yumuşak girer
    else if (hold) { rate = L.pull * lerp(0.85, 1.15, c.agile) * (disc ? c.gas ? 1 : COAST : LEGS) + gravity + wob; if (calm > 0) rate = lerp(rate, clamp(-4.5 * (e - 0.02), -1.2, 1.2) + wob * 0.6, calm * L.firm); rate -= weak * 0.9; }
    else rate = -L.drop - 1.5 * Math.max(0, e) + Math.min(gravity, 0.4 * L.drop) + wob * 0.5 - DOWN * Math.max(grip ? 0 : smooth(TAP[0] * L.tap, TAP[1] * L.tap, relT), sat(grip * 1.4 - 0.4) * firm);
    if (c.brake && rate > 0) rate *= 1 - grip; rate -= lerp(grip ? EASE[0] + EASE[1] * Math.max(0, e) : 0, BRAKE * grip, firm) + DOWN * smooth(STALL[0], STALL[1], av) * (c.gas ? 0 : 1);
    W.v = damp(W.v, rate, QUICK, dt); W.a += W.v * dt;
    if (W.a <= floor && (W.v <= 0 || floor > 1.2)) { W.a = Math.max(0, floor); if (W.t > 0.12) { end('down'); return W.slope + W.a; } } else if (W.a < floor) W.a = floor;
    W.e = W.a - BALANCE; W.zone = 1 - smooth(L.zone * 0.85, L.zone * 1.25, Math.abs(W.e)); W.edge = smooth(L.zone, L.back, W.e); W.k = damp(W.k, smooth(0.06, 0.42, W.a), 14, dt); W.roll = damp(W.roll, sway(clock * 0.8 + 5) * (0.35 + 0.65 * W.tired) * W.k, 5, dt);
    if (W.a > 0.14) { W.m += av * dt; if (W.m >= MARKS[mark]) bus.emit('wheelie', { phase: 'mark', m: MARKS[mark++], k: mark, n: W.n }); if (W.zone > 0.5) W.good += av * dt; }
    if (inside ? Math.abs(W.e) > L.zone * 1.25 : Math.abs(W.e) < L.zone * 0.8) { inside = !inside; if (!inside && (hold || W.e > 0)) bus.emit('wheelie', { phase: 'edge', back: W.e > 0, n: W.n }); }
    if (W.e > L.back) { if (L.save) { refuse = true; relT = 1; was = false; W.v = Math.min(0, W.v); } else { offT = OFF; end('off'); bus.emit('stepoff', {}); } }
    return W.slope + W.a;
  }
  /** Geriden inen sürücü bisikletin ardında koşar: ön yavaşça iner, sonra yeniden biner. */
  function away(dt) {
    offT -= dt; const q = 1 - offT / OFF; refuse = true; W.off = smooth(0, 0.12, q) * smooth(1, 0.72, q); const to = q < 0.5 ? 1.02 : 1.02 * smooth(1, 0.5, q); W.a = damp(W.a, to, 9, dt); W.k = damp(W.k, smooth(0.06, 0.42, W.a), 14, dt); W.zone = W.edge = 0; if (offT <= 0) { offT = W.off = W.a = 0; } return W.slope + W.a;
  }
  return {
    W, step, end, reset, get away() { return offT > 0; },
    /** Havada: küçük bir kenardan düşen tek teker sürer, uzun uçuşta biter. */
    air(dt) { if (W.on && (airT += dt) > 0.45) end('air'); W.k = damp(W.k, 0, 5, dt); W.zone = W.edge = 0; },
    /** İniş. rel: bisikletin yüzeye göre açısı. Tek teker sürüyorsa ya da parmak basılıysa arka tekerin üstünde gidilir. */
    land(rel, slope, hold) {
      W.slope = slope; was = hold; if (rel < 0.16 || rel > 1.35) return void (W.on && end('down')); if (W.on) { W.a = Math.min(rel, BALANCE + 0.1); W.v = 0; airT = 0; return; } if (hold) start(Math.min(rel, BALANCE + 0.05), true); // başı yere yakın inen oturur: iniş oyuncuyu arkaya atmaz
    },
  };
}
