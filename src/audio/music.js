import { rng, sat, damp } from '../core/math.js';
/**
 * Kodla çalan parça: dub bas + el davulu + on iki telli gitar. Nota dizisi her oturumda yeniden dokunur; bölümler (gezinti, ezgi, dub, nefes)
 * ve kipler sırayla değişir, ezgi cümleleri soru-cevap biçimindedir. Aksiyon (0..1) davul, zil, çırpma ve süsleme katmanlarını açar.
 * Kipler herhangi bir ülkeyi çağrıştırmayan üçü: dorian, minör, miksolidyen.
 */
const BPM = 92, S16 = 60 / BPM / 4, SWING = 0.17 * S16, LOOK = 0.16;
const MODES = [ // aralıklar + 4 ölçülük kök yürüyüşleri (dizi derecesi)
  { n: 'dorian', s: [0, 2, 3, 5, 7, 9, 10], p: [[0, 0, 3, 3], [0, 6, 3, 0], [0, 0, 6, 3]] },
  { n: 'minor', s: [0, 2, 3, 5, 7, 8, 10], p: [[0, 0, 5, 6], [0, 3, 6, 0], [0, 5, 6, 0]] },
  { n: 'mixolydian', s: [0, 2, 4, 5, 7, 9, 10], p: [[0, 0, 6, 3], [0, 6, 3, 0], [0, 3, 6, 0]] },
];
const TONICS = [146.83, 130.81, 164.81]; // Re, Do, Mi
// Bas: [16'lık, dizi derecesi farkı, uzunluk(16'lık)]. Boşluk dub'ın yarısıdır.
const BASS = [[[0, 0, 3], [6, 0, 2], [10, 4, 2], [13, 2, 2]], [[2, 0, 2], [5, 0, 1], [8, 0, 4], [14, 6, 2]], [[0, 0, 5], [8, 4, 2], [11, 7, 3]], [[0, 0, 2], [3, 0, 1], [7, 2, 2], [10, 0, 3], [14, 4, 1]], [[4, 0, 3], [8, 0, 2], [11, 2, 1], [12, 4, 3]]];
// Ezgi motifleri: [16'lık, derece, uzunluk]
const CALL = [[[0, 4, 2], [2, 3, 1], [3, 2, 1], [4, 4, 4], [10, 5, 2], [12, 4, 4]], [[2, 0, 2], [4, 2, 2], [6, 4, 2], [8, 3, 2], [10, 2, 1], [11, 3, 1], [12, 4, 4]], [[0, 7, 3], [3, 6, 1], [4, 5, 2], [6, 6, 2], [8, 4, 6]], [[4, 4, 1], [5, 5, 1], [6, 6, 2], [8, 7, 4], [13, 6, 1], [14, 5, 2]], [[0, 2, 1], [1, 3, 1], [2, 4, 3], [6, 4, 2], [8, 6, 2], [10, 5, 2], [12, 4, 3]], [[3, 4, 1], [4, 7, 4], [9, 8, 1], [10, 7, 2], [12, 6, 2], [14, 7, 2]]];
const REPLY = [[[0, 5, 2], [2, 4, 2], [4, 3, 2], [6, 2, 2], [8, 1, 2], [10, 0, 6]], [[2, 3, 1], [3, 2, 1], [4, 1, 2], [6, 2, 2], [8, 0, 7]], [[0, 4, 3], [4, 2, 2], [6, 1, 1], [7, -1, 1], [8, 0, 6]], [[0, 2, 1], [1, 1, 1], [2, 0, 4], [8, 4, 1], [9, 2, 1], [10, 0, 5]], [[4, 3, 2], [6, 1, 2], [8, 2, 1], [9, 1, 1], [10, 0, 6]]];
const FORM = [ // bölüm: [ad, ölçü, bas, davul, ezgi olasılığı, çırpma, dolgu sesi]
  ['acilis', 4, 0, 0.5, 0.5, 0, 0.8], ['gezinti', 8, 1, 1, 0.55, 0.5, 0.3], ['ezgi', 8, 1, 1, 0.95, 0.35, 0], ['dub', 8, 1, 0.9, 0.12, 1, 0.5], ['ezgi', 8, 1, 1, 0.9, 0.5, 0], ['nefes', 6, 0.35, 0.35, 0.4, 0.15, 1], ['gezinti', 8, 1, 1, 0.6, 0.7, 0.2],
];
const HAND = [['D', 0], ['t', 2], ['T', 4], ['t', 6], ['D', 8], ['t', 11], ['T', 12], ['t', 14]], FILL = [['T', 8], ['t', 9], ['T', 10], ['D', 11], ['t', 12], ['t', 13], ['T', 14], ['T', 15]];

export function createMusic(M, seed = (Math.random() * 1e9) | 0) {
  const { ctx } = M, r = rng(seed), out = M.node(1, M.bus.music), dry = M.node(1, out);
  // Dub yankısı: noktalı sekizlik, her tekrarda koyulaşır
  const dub = M.node(1), dl = ctx.createDelay(1.5), fb = M.node(0.46), lp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter(); dl.delayTime.value = S16 * 3; lp.type = 'lowpass'; lp.frequency.value = 1700; hp.type = 'highpass'; hp.frequency.value = 280; dub.connect(dl); dl.connect(lp); lp.connect(hp); hp.connect(fb); fb.connect(dl); hp.connect(M.node(0.6, out));
  const melody = M.node(1, dry), drums = M.node(1, dry), perc = M.node(0, dry), hats = M.node(0, dry), low = M.node(1, dry), chop = M.node(1, dry), pad = M.node(1, dry), echo = (from, g) => { const e = M.node(g); from.connect(e); e.connect(dub); };
  echo(melody, 0.3); echo(chop, 0.55); echo(perc, 0.1); echo(pad, 0.35); const rim = M.node(1, drums); echo(rim, 0.22);
  const busOf = { melody, drums, perc, hats, chop, rim }; for (const k in busOf) M.bus['m_' + k] = busOf[k];
  let act = 0, loud = 0, next = 0, step = 0, bar = 0, secN = -1, sec = FORM[0], secBar = 0, mode = MODES[0], prog = mode.p[0], tonic = TONICS[0], bassP = BASS[0], bassQ = BASS[1], phrase = [], A = CALL[0], B = REPLY[0], started = false;
  const hz = (deg, oct = 0) => { const n = mode.s.length, o = Math.floor(deg / n); return tonic * Math.pow(2, (mode.s[deg - o * n] + 12 * (o + oct)) / 12); };
  const H = (b, n, g, t, rate = 1) => M.hit('m_' + b, n, g, rate, t - ctx.currentTime);

  function section() {
    secN = (secN + 1) % FORM.length; if (!secN && started) secN = 1; sec = FORM[secN]; secBar = 0; if (secN === 1 || secN === 4) { mode = r.pick(MODES.filter(m => m !== mode)); if (secN === 1 && started) tonic = r.pick(TONICS.filter(x => x !== tonic)); }
    prog = r.pick(mode.p); bassP = r.pick(BASS); bassQ = r.pick(BASS.filter(b => b !== bassP)); A = r.pick(CALL.filter(m => m !== A)); B = r.pick(REPLY.filter(m => m !== B)); started = true;
  }
  /** Bu ölçünün ezgisi: A soru, B cevap; ikinci turda çeşitlenir. */
  function compose() {
    const q = secBar % 4, src = q === 0 ? A : q === 1 ? B : q === 2 ? (r.chance(0.5) ? A : r.pick(CALL)) : B; phrase = [];
    if (!r.chance(sec[4]) && q !== 0) return; if (sec[4] < 0.2 && !r.chance(0.25)) return;
    const shift = q === 2 && r.chance(0.6) ? r.pick([1, 2, -1]) : 0; for (const [s, d, l] of src) { if (r.chance(0.08)) continue; phrase.push({ s, d: d + (d ? shift : 0), l, orn: l >= 3 && r.chance(0.3) ? (r.chance(0.75) ? 'cekic' : 'titretme') : null }); }
  }
  function bassNote(t, f, len, g) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), fl = ctx.createBiquadFilter(), a = ctx.createGain(), dur = len * S16 * 0.92; while (f > 95) f /= 2; o.type = 'sawtooth'; o2.type = 'sine'; o.frequency.setValueAtTime(f * 1.03, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.03); o2.frequency.value = f; fl.type = 'lowpass'; fl.Q.value = 2.5;
    const top = 340 + 520 * act; fl.frequency.setValueAtTime(top * 1.7, t); fl.frequency.exponentialRampToValueAtTime(top * 0.55, t + Math.min(dur, 0.35)); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + 0.008); a.gain.setTargetAtTime(g * 0.62, t + 0.03, 0.12); a.gain.setTargetAtTime(0, t + dur, 0.035);
    o.connect(fl); o2.connect(a); fl.connect(a); a.connect(low); o.start(t); o2.start(t); o.stop(t + dur + 0.25); o2.stop(t + dur + 0.25);
  }
  /** Flüt gibi üflemeli uzun ses. */
  function flute(t, f, len, g) {
    const dur = len * S16, o = ctx.createOscillator(), h = ctx.createOscillator(), v = ctx.createOscillator(), vg = ctx.createGain(), a = ctx.createGain(), hg = M.node(0.22, a); o.type = 'sine'; h.type = 'triangle'; o.frequency.setValueAtTime(f * 0.965, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.14); h.frequency.value = f * 2; v.frequency.value = 4.6; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.009, t + dur * 0.7);
    v.connect(vg); vg.connect(o.frequency); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + 0.16); a.gain.setTargetAtTime(g * 0.75, t + 0.2, 0.3); a.gain.setTargetAtTime(0, t + dur, 0.12); o.connect(a); h.connect(hg); a.connect(pad); for (const x of [o, h, v]) { x.start(t); x.stop(t + dur + 0.7); }
  }
  function tick(t0) {
    const s = step, t = t0 + (s & 1 ? SWING : 0), at = t - ctx.currentTime, [, len, wB, wD, , wC, wP] = sec, root = prog[secBar % 4], last = secBar === len - 1;
    if (!s) compose();
    // Davul: one-drop ağırlıklı, ses az, boşluk çok
    if (s === 0 && secBar % 2 === 0 || s === 8) H('drums', 'kick', (s ? 0.27 : 0.22) * wD, t); if (s === 8 && wD > 0.6) H('rim', 'rim', 0.24, t); if (s === 14 && secBar % 4 === 3 && wD > 0.6) H('rim', 'rim', 0.16, t, 1.12);
    if (s % 2 === 0) H('drums', 'shaker', (s % 4 === 2 ? 0.095 : 0.05) * wD * r.range(0.8, 1.1), t); else if (r.chance(0.35)) H('drums', 'shaker', 0.03 * wD, t);
    if (act > 0.12) { for (const [k, q] of last && s >= 8 ? FILL : HAND) if (q === s) H('perc', k === 'D' ? 'dum' : 'tek', k === 't' ? 0.085 * r.range(0.6, 1.1) : k === 'T' ? 0.19 : 0.24, t, k === 't' ? 1.08 : 1); if (s % 2 && r.chance(0.3 * act)) H('perc', 'tek', 0.06, t, 1.15); }
    if (act > 0.3) { if (s % 4 === 2) H('hats', s === 14 ? 'hatO' : 'hat', s === 14 ? 0.07 : 0.1, t); else H('hats', 'hat', 0.035 * r(), t); if (s === 4 || s === 12) H('hats', 'snare', 0.17, t); }
    // Bas
    for (const [q, d, l] of secBar % 2 ? bassQ : bassP) if (q === s && wB && (wB > 0.5 || q < 6)) bassNote(t, hz(root + d, -1), l, 0.15 * (0.7 + 0.3 * wB));
    // Çırpma: susturulmuş tel akoru, vuruş arası
    if ((s === 4 || s === 12 || (s === 10 && act > 0.35) || (s === 7 && act > 0.6 && r.chance(0.6))) && r.chance(wC + act * 0.5)) for (const [i, d] of [0, 2, 4, 7].entries()) M.saz('m_chop', hz(root + d, 1), 0.085 * (s === 4 || s === 12 ? 1 : 0.7), at + i * 0.007, 0, 0.055 + 0.03 * r());
    // Gitar ezgisi: 'cekic' üst perdeden çarpıp iner, 'titretme' aynı perdeyi on altılıklarla döver
    for (const n of phrase) if (n.s === s) {
      const g = (s % 4 === 0 ? 0.36 : 0.29) * r.range(0.88, 1.08), f = hz(n.d, 1), h = r.range(0, 0.006); if (n.orn === 'cekic') { M.saz('m_melody', hz(n.d + 1, 1), g * 0.7, at, 0, 0.045); M.saz('m_melody', f, g, at + 0.052); } else if (n.orn === 'titretme') for (let i = 0; i < n.l; i++) M.saz('m_melody', f, g * (i ? 0.5 + 0.08 * i : 1), at + i * S16, 0, i < n.l - 1 ? S16 * 0.9 : 0, 0, i > 0); else M.saz('m_melody', f, g, at + h, 0, n.l < 2 ? S16 * 1.6 : 0, 0, n.l < 2);
      if (n.l >= 4 && s % 8 === 0) M.saz('m_melody', hz(root, 0), 0.12, at + 0.004, 0, 0, 0, true);
    }
    // Aksiyon tarağı: ince, sürekli on altılık
    if (act > 0.62 && !phrase.length && r.chance(0.75)) M.saz('m_melody', hz(root + [0, 4, 7, 4, 2, 4, 7, 9][s % 8], 1), 0.075 + (s % 4 ? 0 : 0.04), at, 0, S16 * 0.8, 0, true);
    if (s === 0 && secBar % 2 === 0 && r.chance(wP * (1 - act * 0.7))) flute(t + S16 * 2, hz(root + r.pick([4, 2, 7]), 1), r.pick([10, 14, 20]), 0.085);
    if (++step > 15) { step = 0; bar++; if (++secBar >= len) section(); }
  }
  section();
  return {
    get state() { return { section: sec[0], mode: mode.n, bar, act }; },
    /** Çalan kipin perdesi (Hz): dizi derecesi ve sekizli. Ödül sesleri bunu kullanır, müzikle hep uyumlu kalır. */
    note: hz,
    /** intensity 0..1; on=false ise hiçbir düğüm üretilmez. Hız artınca rüzgâr da yükselir: parça onun altında kalmasın diye aksiyonla birlikte açılır. */
    update(dt, intensity, on) {
      act = damp(act, sat(intensity), intensity > act ? 0.9 : 0.28, dt); const t = ctx.currentTime; if (!on) { next = 0; return; }
      if (next < t - 0.05) next = t + 0.06; const p = sat((act - 0.12) / 0.35), h = sat((act - 0.32) / 0.35); if (Math.abs(act - loud) > 0.04) out.gain.setTargetAtTime(1 + 1.2 * (loud = act), t, 0.3); if (Math.abs(p - perc.gain.value) > 0.01) perc.gain.setTargetAtTime(p, t, 0.2); if (Math.abs(h - hats.gain.value) > 0.01) hats.gain.setTargetAtTime(h, t, 0.2);
      while (next < t + LOOK) { tick(next); next += S16; }
    },
  };
}
