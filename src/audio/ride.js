import { clamp, sat, smooth } from '../core/math.js';
import { createHub, hubGain } from './hub.js';
import { createStairs, floorOf } from './stairs.js';
import { createMoves } from './moves.js';
/**
 * Sürüş boyunca süren sesler. Hepsi oyuncu durumundan okunur: lastik, cırcır, zincir, rüzgâr, fren, kayma, sürtünme, adım; basamaklar stairs.js'te, havadaki hareketler moves.js'te.
 * Hız duyulur: rüzgâr, lastiğin tizliği ve diş uğultusu hızla birlikte yükselir. bike(): binilen bisikletin katalog kaydı (yoksa sert kadro sayılır). hub(): takılı arka göbeğin kaydı, hubVol(): ayardaki düzeyi 0..1,5.
 */
// zemin -> [döngü, tane hız varyantı var mı, düzey, açıklık (Hz), diş uğultusu]
const SURF = {
  asphalt: ['smooth', 0, 0.58, 2300, 0.8], concrete: ['smooth', 0, 0.54, 2200, 0.6], cobble: ['cobble', 1, 0.96, 2400, 0], stone: ['stone', 1, 0.74, 4200, 0.35], tile: ['tile', 1, 0.56, 6000, 0], wood: ['wood', 1, 0.86, 1700, 0], metal: ['metal', 1, 0.56, 5200, 0.2],
  brick: ['brick', 0, 0.7, 3400, 0.2], dirt: ['dirt', 0, 0.68, 1700, 0], trail: ['trail', 0, 0.6, 2600, 0], grass: ['grass', 0, 0.58, 4200, 0], gravel: ['gravel', 0, 0.62, 5200, 0], sand: ['sand', 0, 0.68, 700, 0], rock: ['stone', 1, 0.95, 2600, 0],
};
export const stepSound = mat => (mat === 'wood' ? 'stepWood' : /gravel|sand|dirt|trail/.test(mat) ? 'stepLoose' : mat === 'grass' ? 'stepSoft' : 'stepHard');
const HARD = /asphalt|brick|concrete|cobble|stone|tile|metal|rock/;
/** Rüzgârın düzeyi: hız (m/s) ve kazanç. 7'den önce yok (kaskın altında duyulmaz); 10'da fısıltı, 13'te lastikle eşit, 17'den sonra önde: rüzgârı duyan gerçekten hızlıdır. */
const WIND = [7, 8.5, 11, 14, 18, 24], GUST = [0, 0.05, 0.19, 0.38, 0.58, 0.74];
export const windOf = v => { let i = 1; while (i < WIND.length - 1 && v > WIND[i]) i++; return GUST[i - 1] + (GUST[i] - GUST[i - 1]) * sat((v - WIND[i - 1]) / (WIND[i] - WIND[i - 1])); };
/** Kadronun sertliği: 1 arkası sert, kısa çatallı bisiklet, 0 uzun süspansiyonlu iniş bisikleti. */
export const hardness = b => (b ? 1 - 0.75 * sat(b.geo.travelR / 0.17) - 0.25 * sat(b.geo.travelF / 0.2) : 0.85);

/** Gevşek parçaların payı: ucuz bisiklet basamakta takırdar, iyisi susar. */
export const looseness = b => (b ? 1 - sat((b.price || 0) / 350) : 0.3);

const SHIFT = { span: 2, hold: 0.6, rest: 3 };
/** Göbeğin düzeyi: havada en önde, yerde lastiğin üstünde, basamakta vuruşların arasında. */
const HUB = { air: 0.8, roll: 0.62, crash: 0.62, steps: 0.3, clack: 0.55 }, GEAR = 1.1; // m: kol bir radyan dönünce tekerin aldığı yol
export function createRide(M, bike, { hub: hubOf = null, drive = null, hubVol = () => 1 } = {}) {
  const { ctx } = M, L = (n, o) => M.loop(n, 'ride', o), tires = {};
  const tire = (n, two) => tires[n] || (tires[n] = two ? { a: L(n + '.a', { type: 'lowpass', f: 1500 }), b: L(n + '.b', { type: 'lowpass', f: 1500 }) } : { a: L(n, { type: 'lowpass', f: 1200, q: 0.5 }), b: null });
  const osc = (type, f) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; return o; }, filt = (type, f, q, to) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q) n.Q.value = q; n.connect(to); return n; };
  // Diş uğultusu: hızla incelen testere, dar süzgeç
  let hum, humF; const humT = M.tone(out => { hum = osc('sawtooth', 40); hum.connect(humF = filt('lowpass', 420, 0, out)); return [hum, humF]; }, 'ride');
  // Fren gıcırtısı 31 Hz'lik salınımla titrer
  const shake = (k, ...to) => { const l = osc('sine', 31), g = M.node(k); l.connect(g); for (const o of to) g.connect(o.frequency); return [l, g]; };
  // Fren gıcırtısı: iki kapışan yüksek ses + titreme
  let sqA, sqB; const sqT = M.tone(out => { const f = filt('bandpass', 2300, 1.4, out); sqA = osc('triangle', sqBase); sqB = osc('triangle', sqBase * 1.013); sqA.connect(f); sqB.connect(f); return [sqA, sqB, f, ...shake(26, sqA, sqB)]; }, 'ride');
  const chain = L('drive', { type: 'bandpass', f: 2200, q: 0.5 }), wind = L('wind', { type: 'bandpass', f: 400, q: 0.45 }), gust = L('hiss', { type: 'bandpass', f: 1800, q: 0.5 }), disc = L('disk', { type: 'lowpass', f: 5000 }), skid = L('hiss', { type: 'bandpass', f: 900, q: 1.1 }), slide = L('scrape', { type: 'lowpass', f: 3500 }), squeak = L('ciyak', { type: 'lowpass', f: 3200 }), dig = L('kazi', { type: 'lowpass', f: 3600 }), spray = L('islak', { type: 'lowpass', f: 5000 });
  // Tek tekerin dengesi: yumuşak, tek perdeli ses; bölgede fısıltı, arkaya kaçtıkça incelir ve belirir
  let den; const denT = M.tone(out => { const f = filt('lowpass', 900, 0, out); den = osc('triangle', 196); den.connect(f); return [den, f]; }, 'ride');
  /**
   * Vites sesi: kumandanın tok tıkı, ardından zincirin yeni dişliye oturması. Dişliler 1,5 - 14 m/s'ye yayılır. Sürücü her dalgalanmada vites atmaz: hız eski dişlinin bir tam basamak (en az SHIFT.span m/s) dışında SHIFT.hold sn kalınca atar,
   * aradaki dişliler tek seferde geçilir, iki vites arasında SHIFT.rest sn sessizlik vardır.
   */
  function shift(dt, v, gears) {
    shiftT -= dt; const f = clamp((v - 1.5) / 12.5, 0, 0.999) * gears; if (gear < 0) gear = Math.floor(f); if (Math.abs(f - gear - 0.5) < 0.5 + Math.max(1, SHIFT.span * gears / 12.5)) { hold = 0; return; }
    if ((hold += dt) < SHIFT.hold || shiftT > 0) return; gear = Math.floor(f); shiftT = SHIFT.rest; hold = 0; M.hit('ride', 'vites', 0.13); M.hit('ride', 'chain', 0.05, 1.2, 0.07);
  }
  const go = (p, v, tau = 0.04) => p.setTargetAtTime(v, ctx.currentTime, tau);

  const hub = createHub(ctx, M.bus.ride, { send: M.send }); let coast = 9, level = 0; if (hubOf) hub.use(hubOf()); // döngüler ses ağıyla birlikte kurulur, sürerken değil
  const steps = createStairs(M), moves = createMoves(M);
  let gear = -1, shiftT = 0, hold = 0;
  let bite = 0, wheel = 0, slap = 0.3, compF = 0.2, compR = 0.2, pssT = 0, outT = 0, deep = 0, squeal = 0, braking = false, sqBase = 2100, stride = 0, scuff = 0, cur = SURF.asphalt;
  return {
    /** wall: yanlardaki duvarın yakınlığı 0..1 (world/life-pass.js); dar sokakta ses geri döner. wet: yolun ıslaklığı 0..1. roof: üstü kapalı mı 0..1 (köprü altı). */
    update(dt, P, on, wall = 0, ear = 1, wet = 0, roof = 0) {
      const ride = on && P.mode === 'ride', walk = on && P.mode === 'walk', crash = on && P.mode === 'crash', v = Math.abs(P.speed) || 0, touch = ride && !P.airborne && P.grounded, air = ride && P.airborne, vel = P.vel ? Math.hypot(P.vel.x, P.vel.y, P.vel.z) : v, stiff = hardness(bike?.()), stepping = touch && P.onStairs, mat = floorOf(P);
      const D = drive?.(); M.hush = D?.hush || 0;
      // Lastik
      const S = SURF[mat] || SURF.stone; if (touch) cur = S; const k = Math.pow(sat(v / 12), 0.8), stairK = P.onStairs ? 0.16 : 1; tire(cur[0], cur[1]); // basamakta lastik susar: vuruşlar arasında boşluk kalmalı
      bite += ((touch ? sat((Math.abs(P.lean || 0) - 0.3) / 0.45) * sat(v / 6) : 0) - bite) * Math.min(1, dt * 9); // virajda lastik yere basar: diş uğultusu ve hışırtı kalınlaşır
      for (const n in tires) {
        const T = tires[n], live = touch && cur[0] === n; const g = live && v > 0.15 ? cur[2] * (0.07 + 0.93 * k) * 0.62 * stairK * (1 + 0.3 * wall) * (1 + 0.55 * bite) * (1 - 0.35 * (P.manual || 0)) * smooth(0.15, 1.2, v) : 0; const f = clamp(cur[3] * (0.35 + v * 0.105), 200, 9000), tau = live ? 0.05 : 0.03;
        if (T.b) { const m = smooth(5, 9, v); T.a.set(g * Math.sqrt(1 - m), clamp(v / 4, 0.3, 2), f, tau); T.b.set(g * Math.sqrt(m), clamp(v / 11, 0.45, 1.7), f, tau); } else T.a.set(g, clamp(0.75 + v * 0.03, 0.6, 1.4), f, tau);
      }
      const hg = touch && v > 1 ? cur[4] * 0.045 * k * stairK * (1 + 1.5 * bite) : 0; humT.set(hg); if (hg) { go(hum.frequency, 18 + v * 27); go(humF.frequency, 260 + v * 70); }
      spray.set(touch && wet > 0.05 ? wet * 0.34 * smooth(1, 9, v) * (0.5 + 0.5 * stairK) * (1 + 0.4 * bite) : 0, clamp(0.75 + v * 0.03, 0.75, 1.3), 2600 + v * 260, 0.06); // ıslak yol: lastik suyu yırtar
      steps.update(dt, P, stepping, v, stiff, looseness(bike?.()), mat); moves.update(P, on);
      // Cırcır: teker döner, pedal dönmez. Havada tekerler dönmeyi sürdürür ve ses öne çıkar.
      if (ride) wheel = touch ? v : wheel * Math.exp(-0.12 * dt); else wheel *= Math.exp(-(crash ? 0.7 : 6) * dt); const legs = touch && P.pedaling && !(P.stair?.k > 0.3 || P.pitch <= -0.16 || P.manual >= 0.1), spin = (ride && !legs && !(touch && P.brake > 0.85)) || crash ? wheel : 0;
      // Tuşa basılı olsa da bacaklar basamakta, dik inişte, tek tekerde ve havada durur (game/avatar.js cranks): göbek o zaman da boştadır. Durunca kollar yere paralele geri çevrilir, dişler bir an daha hızlı geçer.
      if (hubOf) hub.use(hubOf()); const back = ride && coast > 0.1 ? Math.max(0, level) * 9 * Math.exp(-9 * (coast - 0.1)) * GEAR : 0;
      const free = spin + back, gH = free > 0.12 ? hubVol() * hubGain(free) * (air ? HUB.air : crash ? HUB.crash : stepping ? HUB.steps : HUB.roll) * ear : 0; hub.set(free, gH); hub.echo(0.05 + 0.3 * wall + 0.3 * roof * (1 - 0.5 * wall)); // dar sokakta ve köprü altında duvarlar göbeği geri verir
      if (legs) { if (coast > 0.15) hub.clack(hubVol() * HUB.clack * smooth(0, 1, coast) * (0.6 + 0.4 * sat(v / 8))); coast = 0; if (D?.gears > 1) shift(dt, v, D.gears); level = P.crank - Math.round(P.crank / Math.PI) * Math.PI || 0; } else coast += dt; // tırnaklar dişe oturdu: kısa bir duraklamadan sonra vuruş hafiftir
      chain.set(legs ? 0.15 * ear * (0.12 + 0.88 * Math.cos(P.crank || 0) ** 2) * sat(0.35 + v / 9) : 0, clamp(0.6 + v * 0.06, 0.6, 1.4), 1700 + v * 90, 0.02);
      // Zincir vurması: bozuk zeminde ara sıra
      if (touch && v > 3 && !P.onStairs && /cobble|rock|gravel|dirt|trail|stone/.test(P.mat) && (slap -= dt * v * (0.5 + (P.compF || 0))) < 0) { slap = 2.2 + Math.random() * 6; M.hit('ride', 'chain', (0.05 + 0.13 * k * Math.random()) * (0.45 + 0.7 * stiff), 0.85 + Math.random() * 0.35); }
      // Rüzgâr (ear: kask kamerasında kulağa ve kendi bisikletine yakın): yumuşak girer, havada açılır ve tizleşir; basamakta vuruşlara yer bırakır
      const w = on ? windOf(vel) * ear * (air ? 1.15 : stepping ? 0.5 : 1) * (crash ? 0.5 : 1) * (1 + 0.2 * wall) : 0, lift = air ? 1.3 : 1; wind.set(w, 1, (350 + vel * 60) * lift, air ? 0.12 : 0.2); gust.set(w * 0.2, 1, (1300 + vel * 80) * lift, 0.2);
      // Fren
      // Fren: balata delikli diske basar; vızıltının perdesi tekerle birlikte düşer, yavaşladığı kulaktan anlaşılır. Gıcırtı seyrektir ve yalnız durmaya yakın çıkar
      const br = touch && P.speed > 0 ? P.brake * sat(v / 1.5) : 0; disc.set(br * 0.3 * (0.45 + 0.55 * sat(v / 9)), clamp(v / 8, 0.3, 1.7), 2200 + v * 330, 0.025);
      if (br > 0.4 && !braking) { braking = true; squeal = Math.random() < 0.3 && v > 1.5 ? 0.4 + Math.random() * 0.6 : 0; sqBase = 1850 + Math.random() * 650; } else if (P.brake < 0.2) braking = false;
      const sq = braking && br > 0 && HARD.test(P.mat) ? squeal * P.brake * smooth(0.3, 1, v) * (1 - smooth(2.2, 4.5, v)) * 0.05 : 0; sqT.set(sq, sq ? 0.09 : 0.03); if (sq) { go(sqA.frequency, sqBase + v * 28); go(sqB.frequency, sqBase * 1.013 + v * 24); }
      // Kayma: kuru taşta lastik tutup bırakarak ciyaklar, toprakta kazır, ıslakta yalnız hışırdar. Sınıra dayanınca (derin viraj, sonuna dek fren) kaymadan önce de fısıldar: oyuncu sınırı duyar.
      const edge = touch && !P.onStairs ? Math.max(0.2 * sat((bite - 0.72) / 0.28), br > 0.82 ? 0.22 * sat((v - 2.5) / 4) : 0) : 0, sk = touch ? Math.max(edge, sat(P.skid || 0)) * smooth(0.8, 3, v) : 0, hard = mat === 'wood' || HARD.test(mat), dry = 1 - 0.85 * wet; // tahtada da kazınacak toprak yok
      squeak.set(hard ? sk ** 1.4 * 0.5 * dry : 0, clamp(0.78 + v * 0.024 + 0.1 * sk, 0.78, 1.25), 2000 + 1500 * sk, 0.035); dig.set(sk * (hard ? 0.24 : 0.95), clamp(0.74 + v * 0.035, 0.74, 1.2), hard ? 2400 : 1500 + v * 150, 0.03); skid.set(sk * (hard ? 0.22 + 0.4 * wet : 0.3), 1, hard ? 1250 : 700, 0.03);
      // Süspansiyon: hızlı sıkışmada kısa hava sesi
      pssT -= dt; const cf = P.compF || 0, cr = P.compR || 0, rate = (Math.max(0, cf - compF) + Math.max(0, cr - compR)) / Math.max(dt, 1e-3); compF = cf; compR = cr; if (ride && rate > 7 && pssT < 0 && !P.onStairs) { pssT = 0.16; M.hit('ride', 'psss', clamp(rate * 0.009, 0.05, 0.2), 0.9 + Math.random() * 0.25); }
      // Çatal sonuna dek açıldı: yağın ardından küçük, tok bir dayanma
      outT -= dt; if (ride && stiff < 0.95 && outT < 0 && deep > 0.4 && cf < 0.12 && !P.onStairs) { deep = 0; outT = 0.5; M.hit('ride', 'psss', 0.1, 1.45); M.hit('ride', 'soft', 0.09, 1.5, 0.05); } deep = Math.max(cf, deep * Math.exp(-4 * dt));
      const T = P.stoppie?.on ? P.stoppie : P.wheelie, tk = touch && T?.on ? sat((T.a - 0.25) / 0.3) : 0, dg = tk && tk * (0.012 + 0.05 * T.edge); denT.set(dg, 0.06); if (dg) go(den.frequency, 196 * 2 ** (clamp(T.e / 0.42, -1, 1) * 0.75), 0.05);
      // Kaza: bisiklet yerde sürünür
      const low = crash && P.pos && Math.abs(P.vel?.y || 0) < 3 && v > 0.4; slide.set(low ? 0.75 * sat(v / 7) : 0, clamp(0.7 + v * 0.05, 0.7, 1.25), HARD.test(P.mat) ? 4200 : 1600, 0.04);
      if (crash && low && (scuff -= dt * (2 + v)) < 0) { scuff = 1 + Math.random() * 2.5; M.hit('ride', 'clang', 0.08 + 0.2 * sat(v / 9) * Math.random(), 0.8 + Math.random() * 0.6, 0, 0, 0.15); }
      // Yürüyüş
      const W = P.walk; if (walk && W?.grounded && W.speed > 0.4) { stride += W.speed * dt; if (stride > (W.run ? 1.15 : 0.74)) { stride = 0; M.hit('fx', stepSound(P.mat), W.run ? 0.4 : 0.22, 0.92 + Math.random() * 0.16, 0, 0, 0.08); } } else stride = 0.5;
    },
  };
}
