import { clamp, sat, smooth } from '../core/math.js';
/**
 * Sürüş boyunca süren sesler. Hepsi oyuncu durumundan okunur: lastik, basamak, cırcır, zincir, rüzgâr, fren, kayma, sürtünme, adım.
 */
// zemin -> [döngü, tane hız varyantı var mı, düzey, açıklık (Hz), diş uğultusu]
const SURF = {
  asphalt: ['smooth', 0, 0.6, 900, 1], concrete: ['smooth', 0, 0.66, 1300, 0.6], cobble: ['cobble', 1, 0.95, 2400, 0], stone: ['stone', 1, 0.8, 2200, 0.35], tile: ['tile', 1, 0.62, 4200, 0], wood: ['wood', 1, 1, 1700, 0], metal: ['metal', 1, 0.6, 4200, 0.2],
  dirt: ['dirt', 0, 0.62, 1500, 0], trail: ['dirt', 0, 0.56, 1150, 0], grass: ['grass', 0, 0.62, 1500, 0], gravel: ['gravel', 0, 0.5, 2600, 0], sand: ['sand', 0, 0.9, 700, 0], rock: ['stone', 1, 0.95, 2600, 0],
};
export const stepSound = mat => (mat === 'wood' ? 'stepWood' : /gravel|sand|dirt|trail/.test(mat) ? 'stepLoose' : mat === 'grass' ? 'stepSoft' : 'stepHard');
const HARD = /asphalt|concrete|cobble|stone|tile|metal|rock/;
const STEP_RUN = 0.31, BEAT = 11.5; // merdiven basamağı derinliği (m); vurgunun en çok sıklığı (1/sn), ekrandaki sarsıntıyla aynı

export function createRide(M) {
  const { ctx } = M, L = (n, o) => M.loop(n, 'ride', o), tires = {};
  const tire = (n, two) => tires[n] || (tires[n] = two ? { a: L(n + '.a', { type: 'lowpass', f: 1500 }), b: L(n + '.b', { type: 'lowpass', f: 1500 }) } : { a: L(n, { type: 'lowpass', f: 1200, q: 0.5 }), b: null });
  const osc = (type, f) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; return o; }, filt = (type, f, q, to) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q) n.Q.value = q; n.connect(to); return n; };
  // Diş uğultusu: hızla incelen testere, dar süzgeç
  let hum, humF; const humT = M.tone(out => { hum = osc('sawtooth', 40); hum.connect(humF = filt('lowpass', 420, 0, out)); return [hum, humF]; }, 'ride');
  // Titreşim: gıcırtı ve ciyaklama aynı 31 Hz'lik salınımla kapışır
  const shake = (k, ...to) => { const l = osc('sine', 31), g = M.node(k); l.connect(g); for (const o of to) g.connect(o.frequency); return [l, g]; };
  // Fren gıcırtısı: iki kapışan yüksek ses + titreme
  let sqA, sqB; const sqT = M.tone(out => { const f = filt('bandpass', 2300, 1.4, out); sqA = osc('triangle', sqBase); sqB = osc('triangle', sqBase * 1.013); sqA.connect(f); sqB.connect(f); return [sqA, sqB, f, ...shake(26, sqA, sqB)]; }, 'ride');
  const pawl = L('ratchet', { type: 'highpass', f: 1500, q: 0.6 }), pawlTone = ctx.createBiquadFilter(); pawl.out.disconnect(); pawlTone.type = 'peaking'; pawlTone.frequency.value = 3400; pawlTone.Q.value = 1.1; pawlTone.gain.value = 11; const pawlTop = ctx.createBiquadFilter(); pawlTop.type = 'lowpass'; pawlTop.frequency.value = 7200; pawl.out.connect(pawlTone); pawlTone.connect(pawlTop); pawlTop.connect(M.bus.ride);
  const chain = L('drive', { type: 'bandpass', f: 2200, q: 0.5 }), wind = L('wind', { type: 'bandpass', f: 400, q: 0.45 }), gust = L('hiss', { type: 'bandpass', f: 1800, q: 0.5 }), disc = L('hiss', { type: 'bandpass', f: 3800, q: 1.2 }), skid = L('hiss', { type: 'bandpass', f: 900, q: 1.1 }), slide = L('scrape', { type: 'lowpass', f: 3500 });
  let rub; const rubT = M.tone(out => { const f = filt('bandpass', 1150, 2.2, out); rub = osc('sawtooth', 620); rub.connect(f); return [rub, f, ...shake(130, rub)]; }, 'ride');
  const go = (p, v, tau = 0.04) => p.setTargetAtTime(v, ctx.currentTime, tau);

  let wheel = 0, nextF = 0, nextR = 0, stairN = 0, slap = 0.3, compF = 0.2, compR = 0.2, pssT = 0, squeal = 0, braking = false, sqBase = 2100, stride = 0, scuff = 0, cur = SURF.asphalt;
  /** Basamak darbeleri ses saatinde, önceden planlanır; kare hızından etkilenmez. */
  function stairs(v, on) {
    const t = ctx.currentTime, per = STEP_RUN / Math.max(v, 0.5), every = Math.max(1, Math.ceil(1 / per / BEAT)); if (!on || v < 0.7) { nextF = nextR = 0; return; }
    if (nextF < t) { nextF = t + 0.004; nextR = nextF + ((1.2 / Math.max(v, 0.5)) % per || per / 2); stairN = 0; }
    // Her vuruş aynı güçte olunca hızlı iniş uğultuya döner: vurgulu basamak öne çıkar, aradakiler onu doldurur
    const g = 0.15 + 0.2 * sat(v / 9), h = t + 0.075, fill = every > 1 ? 0.5 : 1;
    while (nextF < h) { const beat = stairN++ % every === 0; M.hit('ride', 'stair', g * (beat ? 1.25 : fill) * (0.85 + Math.random() * 0.3), (beat ? 0.86 : 1.02) + Math.random() * 0.08 + v * 0.006, nextF - t, 0, 0.12); if (beat && stairN % (every * 2) === 1) M.hit('ride', 'chain', g * 0.5, 0.9 + Math.random() * 0.3, nextF - t + 0.02); nextF += per * (0.985 + Math.random() * 0.03); }
    while (nextR < h) { M.hit('ride', 'stair', g * fill * 0.8 * (0.8 + Math.random() * 0.3), 0.8 + Math.random() * 0.1, nextR - t, 0, 0.1); nextR += per * (0.985 + Math.random() * 0.03); }
  }
  return {
    update(dt, P, on) {
      const ride = on && P.mode === 'ride', walk = on && P.mode === 'walk', crash = on && P.mode === 'crash', v = Math.abs(P.speed) || 0, touch = ride && !P.airborne && P.grounded, air = ride && P.airborne, vel = P.vel ? Math.hypot(P.vel.x, P.vel.y, P.vel.z) : v;
      // Lastik
      const S = SURF[P.mat] || SURF.stone; if (touch) cur = S; const k = Math.pow(sat(v / 12), 0.8), stairK = P.onStairs ? 0.3 : 1; tire(cur[0], cur[1]);
      for (const n in tires) {
        const T = tires[n], live = touch && cur[0] === n; const g = live && v > 0.15 ? cur[2] * (0.08 + 0.92 * k) * 0.62 * stairK * smooth(0.15, 1.2, v) : 0; const f = clamp(cur[3] * (0.35 + v * 0.105), 200, 9000), tau = live ? 0.05 : 0.03;
        if (T.b) { const m = smooth(5, 9, v); T.a.set(g * Math.sqrt(1 - m), clamp(v / 4, 0.3, 2), f, tau); T.b.set(g * Math.sqrt(m), clamp(v / 11, 0.45, 1.7), f, tau); } else T.a.set(g, clamp(0.75 + v * 0.03, 0.6, 1.4), f, tau);
      }
      const hg = touch && v > 1 ? cur[4] * 0.05 * k * stairK : 0; humT.set(hg); if (hg) { go(hum.frequency, 14 + v * 17.5); go(humF.frequency, 160 + v * 42); }
      stairs(v, touch && P.onStairs);
      // Cırcır: teker döner, pedal dönmez. Havada tekerler dönmeyi sürdürür ve ses öne çıkar.
      if (ride) wheel = touch ? v : wheel * Math.exp(-0.35 * dt); else wheel *= Math.exp(-(crash ? 0.7 : 6) * dt); const spin = (ride && !P.pedaling && !(touch && P.brake > 0.85)) || crash ? wheel : 0;
      pawl.set(spin > 0.35 ? (air ? 0.17 : crash ? 0.11 : 0.075) * (0.55 + 0.45 * sat(spin / 9)) * (P.onStairs && touch ? 0.6 : 1) : 0, clamp(spin / 22, 0.012, 1), 0, 0.03);
      const push = ride && P.pedaling && touch; chain.set(push ? 0.32 * (0.4 + 0.6 * Math.abs(Math.sin(P.crank || 0))) * sat(0.35 + v / 9) : 0, clamp(0.6 + v * 0.06, 0.6, 1.4), 1700 + v * 90, 0.02);
      // Zincir vurması: bozuk zeminde ara sıra
      if (touch && v > 3 && !P.onStairs && /cobble|rock|gravel|dirt|trail|stone/.test(P.mat) && (slap -= dt * v * (0.5 + (P.compF || 0))) < 0) { slap = 2.2 + Math.random() * 6; M.hit('ride', 'chain', 0.05 + 0.13 * k * Math.random(), 0.85 + Math.random() * 0.35); }
      // Rüzgâr hızın karesiyle artar
      const w = on ? sat(vel / 21) ** 2 * (air ? 1.15 : 1) * (crash ? 0.5 : 1) : 0; wind.set(w * 0.6, 1, 260 + vel * 38, 0.12); gust.set(w * 0.13, 1, 1200 + vel * 70, 0.15);
      // Fren
      const br = touch ? P.brake * sat(v / 2.5) : 0; disc.set(br * 0.16 * (0.5 + 0.5 * sat(v / 8)), clamp(0.7 + v * 0.03, 0.7, 1.3), 3000 + v * 120);
      if (br > 0.4 && !braking) { braking = true; squeal = Math.random() < 0.55 && v > 1.5 ? 0.4 + Math.random() * 0.6 : 0; sqBase = 1850 + Math.random() * 650; } else if (P.brake < 0.2) braking = false;
      const sq = braking && touch && HARD.test(P.mat) ? squeal * P.brake * smooth(0.3, 1.2, v) * (1 - 0.75 * smooth(3, 9, v)) * 0.075 : 0; sqT.set(sq, sq ? 0.09 : 0.03); if (sq) { go(sqA.frequency, sqBase + v * 28); go(sqB.frequency, sqBase * 1.013 + v * 24); }
      // Kayma: sert zeminde lastik ciyaklar, yumuşakta hışırdar
      const sk = touch ? sat(P.skid || 0) * smooth(0.8, 3, v) : 0, hard = HARD.test(P.mat); skid.set(sk * (hard ? 0.7 : 1.05), 1, hard ? 1250 : 700, 0.03); const rb = hard ? sk * sk * 0.15 : 0; rubT.set(rb, 0.03); if (rb) go(rub.frequency, 480 + v * 26);
      // Süspansiyon: hızlı sıkışmada kısa hava sesi
      pssT -= dt; const cf = P.compF || 0, cr = P.compR || 0, rate = (Math.max(0, cf - compF) + Math.max(0, cr - compR)) / Math.max(dt, 1e-3); compF = cf; compR = cr; if (ride && rate > 7 && pssT < 0 && !P.onStairs) { pssT = 0.16; M.hit('ride', 'psss', clamp(rate * 0.009, 0.05, 0.2), 0.9 + Math.random() * 0.25); }
      // Kaza: bisiklet yerde sürünür
      const low = crash && P.pos && Math.abs(P.vel?.y || 0) < 3 && v > 0.4; slide.set(low ? 0.75 * sat(v / 7) : 0, clamp(0.7 + v * 0.05, 0.7, 1.25), HARD.test(P.mat) ? 4200 : 1600, 0.04);
      if (crash && low && (scuff -= dt * (2 + v)) < 0) { scuff = 1 + Math.random() * 2.5; M.hit('ride', 'clang', 0.08 + 0.2 * sat(v / 9) * Math.random(), 0.8 + Math.random() * 0.6, 0, 0, 0.15); }
      // Yürüyüş
      const W = P.walk; if (walk && W?.grounded && W.speed > 0.4) { stride += W.speed * dt; if (stride > (W.run ? 1.15 : 0.74)) { stride = 0; M.hit('fx', stepSound(P.mat), W.run ? 0.4 : 0.22, 0.92 + Math.random() * 0.16, 0, 0, 0.08); } } else stride = 0.5;
    },
  };
}
