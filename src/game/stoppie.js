import { clamp, damp, lerp, sat, smooth } from '../core/math.js';

/**
 * Ön tekerin üstünde gitmek (stoppie). Düğmesi yoktur: çubuk iki kez geri çekilip tutulur (core/double.js). Tek tekerin tersidir ama aynı dilden konuşur: a arkanın yüzeye göre kalkıklığı (rad), v hızı.
 * Çubuğun ne kadar geride durduğu (nose) arkanın yüksekliğini söyler: geriye çektikçe kalkar, ortaya yaklaştıkça iner, bırakınca yumuşak konar, ileri itince hemen iner ve pedala geçilir.
 * Hızı ön fren yer: arka alçakken fren serttir, denge noktasına yakın bisiklet neredeyse serbest yuvarlanır; yol uzunluğunu bu ustalık verir.
 * Yana itilen çubuk arkayı ön tekerin çevresinde savurur: hızlıyken biraz, durmaya yakınken yarım tur. Dönüş yerdeki ön tekerin çevresindedir, gidilen yol (way) düz kalır.
 */
export const BALANCE = 0.76, MIN_SPEED = 3.06; // rad: denge noktası (44°); m/s (11 km/sa): bundan yavaşken kalkmaz
/**
 * zone: bölgenin yarı genişliği (rad), top: sonuna dek çekilen çubuğun istediği açı (denge noktasından, rad), fall: denge noktasından kaçışın sertliği (1/sn), back: buradan ötesi gidonun üstünden uçuştur (rad),
 * wob: yalpa, hold: ustalığın kazandırdığı sürenin payı, save: sınıra varan sürücü freni kendisi bırakır, arka iner. kolayda sınıra varılmaz.
 */
export const LEVELS = {
  kolay: { zone: 0.18, top: 0.02, fall: 0, back: 0.42, wob: 0.25, hold: 1, save: true },
  normal: { zone: 0.15, top: 0.32, fall: 0.7, back: 0.36, wob: 0.5, hold: 1.2, save: true },
  pro: { zone: 0.12, top: 0.34, fall: 1.5, back: 0.4, wob: 0.8, hold: 0.85, save: false },
};
const NERVE = [0, 0.8, 1.35, 2.1, 3.1, 4.5]; const EASE = [1, 0.92, 0.87, 0.82, 0.73, 0.6]; // sn: dibine çekilen çubuğu usta beden bu kadar tutar; o sırada arkanın denge noktasını aşan yolunun kalan payı
/**
 * Öğrenilmiş stoppie (data/skills.js, 0..5): bölge genişler, yalpa azalır. Çubuğu dibine çekene beden karşı koyar: arka sınıra nerve sn'de varır, her basamakta bir öncekinin üçte birinden çok daha geç; yardımsız düzeyde en usta da
 * hızlıyken sonunda gidonun üstünden uçar. Ağırlığını önde tutan bedenin freni daha az yer (bite): yol uzar. 0 düzeyin kendisidir.
 */
const learn = (L, k) => ({ ...L, zone: L.zone * (1 + 0.1 * k), nerve: NERVE[k] * L.hold, ease: EASE[k], back: L.back * (1 + 0.01 * k), fall: L.fall * (1 - 0.03 * k), wob: L.wob * (1 - 0.12 * k), bite: 1 - 0.07 * k });
const LEARNT = Object.fromEntries(Object.entries(LEVELS).map(([id, L]) => [id, [0, 1, 2, 3, 4, 5].map(k => learn(L, k))]));
/** Düzeyin ve becerinin sayıları. */
export const levelAt = (level, skill) => (LEARNT[level] || LEARNT.pro)[skill | 0] || LEARNT[level][0];
const MID = 0.62; // çubuğun denge noktasını tutan yeri
const LIFT = [1.9, 3], SOFT = [0.55, 2.2], FAST = 5.5, QUICK = 11; // rad/sn: kalkış (uzun, kısa bisiklet); bırakınca iniş (en az, açı başına); ileri itince ve kenarda iniş; açısal hızın hedefine varışı (1/sn)
const BRIEF = 0.34; // sn: bundan kısa süren hiç başlamamış sayılır (olay yok, puan yok), o sırada arka ağır kalkar
const GRIND = [5, 1.7], STILL = 0.7, STAND = 0.5; // m/s²: arka alçakken ve dengedeyken ön frenin yediği hız (hızlıyken biraz daha çok); m/s: durmuş sayılan hız; sn: durunca dengede kalabildiği süre
const SWING = [1.7, 6.2], REACH = [0.55, Math.PI], SLOW = [4.2, 1.5]; // rad/sn: arkanın savruluşu, hızlıyken ve durmaya yakınken; en çok ne kadar savrulduğu (rad); m/s: ikisinin arası
export const MARKS = [5, 10, 15, 20]; // m
const sway = t => (Math.sin(t * 2.9) + 0.6 * Math.sin(t * 4.9 + 1.1)) / 1.6;

export function createStoppie({ bus }) {
  /**
   * on: arka teker havada; k: 0..1 varlığı; e: denge noktasından sapma (rad, + gidonun üstüne); zone, edge: bölgenin içinde, sınıra yakınlık (0..1); m, good: yol ve bölgede geçen payı (m); t: süre; slope: yüzeyin eğimi;
   * turn, w: arkanın savruluşu (rad, + burun sola) ve hızı; n: kaçıncı; spin: havadaki arka tekerin dönüşü (m/s); nose: çubuğun derinliği; live: sayılmaya başladı (ekran o zaman gösterir); bar: ön tekeri gittiği yolda tutan gidonun açısı (rad); mid: denge noktası.
   */
  const W = { on: false, k: 0.0001, a: 0.0001, v: 0.0001, e: -BALANCE, zone: 0.0001, edge: 0.0001, m: 0.0001, good: 0.0001, t: 0.0001, slope: 0.0001, turn: 0.0001, w: 0.0001, way: 0.0001, n: 0, spin: 0.0001, nose: 0.0001, half: LEVELS.pro.zone, back: LEVELS.pro.back, land: false, live: false, bar: 0.0001, mid: BALANCE };
  let mark = 0, inside = false, still = 0.0001, drop = false, done = false, told = false, clock = 0.0001, strain = 0.0001;

  /** a: arkanın başlangıçtaki kalkıklığı, land: ön tekerin üstüne inildi, way: gidilen yön. */
  function start(a, way, spin, land = false) {
    W.on = true; W.live = false; W.land = land; W.n++; W.a = a; W.v = 0; W.m = W.good = W.t = W.turn = W.w = 0; W.way = way; W.spin = spin; mark = 0; still = strain = 0; inside = drop = done = told = false;
  }
  /** how: 'down' indi, 'hop' zıplayıp çıktı, 'air' ön teker yerden kesildi, 'crash'. turn: dönülen derece. */
  function end(how) { if (!W.on) return; W.on = W.live = false; W.v = W.w = 0; if (told) bus.emit('stoppie', { phase: 'end', how, m: W.m, good: W.good, t: W.t, turn: Math.abs(W.turn) * 57.2958, n: W.n, land: W.land }); }
  function reset() { W.on = W.live = false; W.bar = 0; W.k = W.a = W.v = W.zone = W.edge = W.turn = W.w = W.nose = 0; W.e = -BALANCE; }
  /** Arka yerdeyken: varlığı söner. */
  function rest(dt) { W.bar = damp(W.bar, 0, 10, dt); if (W.k > 0.001) { W.k = damp(W.k, 0, 12, dt); W.zone = W.edge = 0; } else W.k = 0; }

  /**
   * Bir adım. c: { nose, gas: ileri itiyor, steer, speed, agile, level, skill, down: önü kenar ya da merdiven }. Ön frenin yediği hızı döner (m/s²); indiyse -1, gidonun üstünden uçtuysa -2.
   */
  function step(dt, c) {
    const L = levelAt(c.level, c.skill), av = Math.abs(c.speed), slow = smooth(SLOW[0], SLOW[1], av); clock += dt; W.t += dt; W.half = L.zone; W.back = L.back; W.nose = damp(W.nose, c.nose, 30, dt); if (!told && W.t > BRIEF && c.nose > 0) { told = W.live = true; bus.emit('stoppie', { phase: 'start', land: W.land, n: W.n }); }
    still = av < STILL ? still + dt : 0; const s = clamp(c.steer, -1, 1), side = Math.abs(s) > 0.18 && !done, spinning = side || Math.abs(W.w) > 0.8; if (still > (spinning ? 1.6 : STAND)) drop = true; // duvara dayanıp dönemeyen de iner
    const e = W.a - BALANCE, x = W.nose, lean = Math.sign(e) * Math.max(0, Math.abs(e) - L.zone * 0.35), wob = L.wob * (0.4 + 0.6 * sat(W.t / 3)) * sway(clock); let rate;
    const soon = c.nose <= 0 && W.t < BRIEF; // hemen bırakan el fren pompalıyordur: arka yalnız hafiflemiş olur
    if (c.gas || c.down || soon) rate = -FAST; else if (drop || c.nose <= 0) rate = -SOFT[0] - SOFT[1] * W.a;
    else { const aim = x < MID ? BALANCE * Math.sqrt(x / MID) : BALANCE + L.top * (x - MID) / (1 - MID) * (L.nerve ? lerp(L.ease, 1.6, sat(strain / L.nerve) ** 3) : 1); rate = clamp((aim - W.a) * 6.5, -2.6, lerp(LIFT[0], LIFT[1], c.agile) * (W.land ? 1 : 0.3 + 0.7 * smooth(0.04, 0.3, W.t))) + (W.a > 0.35 ? wob * 0.35 + clamp(lean * L.fall, -0.5, 0.9) : 0); }
    if (e > 0 && x > 0.86) strain += dt * smooth(0.86, 0.94, x); else strain = Math.max(0, strain - dt * 2);
    W.v = damp(W.v, rate, c.gas || c.down || soon ? 22 : QUICK, dt); W.a += W.v * dt; if (L.top < 0.1) W.a = Math.min(W.a, BALANCE + L.zone * 0.8);
    // Savruluş: hafif arka çubuğu izler; hızlıyken bırakınca toplanır, durmaya yakınken yarıyı geçen dönüş kendisi tamamlanır
    const up = smooth(0.1, 0.38, W.a), most = lerp(SWING[0], SWING[1], slow) * (0.35 + 0.65 * up) * up, half = Math.abs(W.turn) > 1.75;
    const to = side ? lerp(s * REACH[0], Math.sign(s) * REACH[1], slow) : half ? Math.sign(W.turn) * REACH[1] : slow > 0.5 ? W.turn : 0, want = done ? (Math.sign(W.turn) * Math.PI - W.turn) * 9 : clamp((to - W.turn) * (half ? 9 : 7), -most, most) * (side ? 0.4 + 0.6 * smooth(0.1, 0.8, Math.abs(s)) : 1);
    W.w = damp(W.w, want, done ? 30 : side || half ? 10 : 8, dt); W.turn += W.w * dt; if (!done && Math.abs(W.turn) > REACH[1] - 0.09) { done = drop = true; bus.emit('stoppie', { phase: 'turn', n: W.n }); }
    W.bar = damp(W.bar, -clamp(W.turn, -1.05, 1.05) * lerp(0.15, 0.95, sat(av / 1.6)), 14, dt); W.e = W.a - BALANCE; W.zone = 1 - smooth(L.zone * 0.85, L.zone * 1.25, Math.abs(W.e)); W.edge = L.top < 0.1 ? 0 : smooth(L.zone, L.back, W.e); W.k = damp(W.k, smooth(0.04, 0.34, W.a), 16, dt);
    if (W.a > 0.12) { W.m += av * dt; if (W.zone > 0.5) W.good += av * dt; if (W.m >= MARKS[mark]) bus.emit('stoppie', { phase: 'mark', m: MARKS[mark++], k: mark, n: W.n }); }
    if (inside ? Math.abs(W.e) > L.zone * 1.25 : Math.abs(W.e) < L.zone * 0.8) { inside = !inside; if (!inside && W.e > 0) bus.emit('stoppie', { phase: 'edge', n: W.n }); }
    if (W.e > L.back) { if (L.save) { drop = true; W.v = Math.min(W.v, -1); } else return -2; }
    if (W.a <= 0) { W.a = 0; return -1; }
    const bite = c.nose > 0 && !c.gas ? 0.75 + 0.35 * x : 0.25; return lerp(GRIND[0], GRIND[1], smooth(0.05, 0.95, W.a / BALANCE)) * bite * L.bite * (0.75 + 0.08 * av) + 4.5 * Math.abs(Math.sin(W.turn)) * up;
  }
  return { W, start, step, end, reset, rest };
}
