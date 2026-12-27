import { clamp } from '../core/math.js';
import { SR } from './dsp.js';
import { HITS, SAZ_ROOTS, renderHit, renderLoop } from './bank.js';
/**
 * Karıştırıcı: kanallar, yankı, sınırlayıcı ve tampon önbelleği. AudioContext da OfflineAudioContext da olur.
 *   ride (sürekli sürüş) + fx (vuruşlar) + amb (ortam) -> world -> sound ┐
 *   ui -------------------------------------------------> sound ---------┼-> yapıştırıcı -> sınırlayıcı -> yumuşak kırpma
 *   konuşma (arkadaş) --------------------------------------------------> sınırlayıcı; konuşurken oyun (game) 6 dB iner
 *   music -> süzgeç (sky) --------------------------------- musicVol ----┘
 * Yük bu ağın büyüklüğüyle belirlenir (telefonda ses ipi de aynı çekirdekleri paylaşır): tek yankı, sesi kısılınca duran üreteçler,
 * sınırlı ses sayısı. o.voices: aynı anda en çok ses; o.bank: loadBank() (yoksa burada üretilir);
 * o.boost: bütün sesin çıkış kazancı (tepeler yumuşak kırpılır). Telefonda 1'den büyük; hoparlörünün çalamadığı pes orada kısılır, sınırlayıcıyı boşuna bastırmasın;
 * o.awake: saat işliyor mu (duran bağlamda planlanan sesler birikip hepsi birden çalmasın).
 */
export function createMixer(ctx, { voices: MAX = 56, bank = null, awake = () => true, boost = 1 } = {}) {
  const node = (g, to) => { const n = ctx.createGain(); n.gain.value = g; if (to) n.connect(to); return n; };
  const clip = ctx.createWaveShaper(), curve = new Float32Array(1025); for (let i = 0; i <= 1024; i++) { const x = i / 512 - 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27)); } clip.curve = curve; clip.connect(ctx.destination);
  const comp = (th, kn, ra, at, re) => { const c = ctx.createDynamicsCompressor(); c.threshold.value = th; c.knee.value = kn; c.ratio.value = ra; c.attack.value = at; c.release.value = re; return c; };
  const trim = node(boost, clip), limit = comp(-4.5, 4, 16, 0.0015, 0.09), glue = comp(-12, 12, 1.9, 0.014, 0.2); limit.connect(trim); glue.connect(limit); // büyük ile küçük vuruşun farkı burada ezilmesin: basınç azdır, sınırlayıcı yalnız en büyüklere değer
  const game = node(1, glue), sound = node(1, game), musicVol = node(1, game), speech = node(0, limit), world = node(1, sound), low = ctx.createBiquadFilter(); low.type = 'highpass'; low.frequency.value = boost > 1 ? 85 : 48; low.connect(world);
  const thin = ctx.createBiquadFilter(), veil = ctx.createBiquadFilter(); thin.type = 'highpass'; thin.frequency.value = 20; veil.type = 'lowpass'; veil.frequency.value = 7000; veil.connect(thin); thin.connect(musicVol);
  const AMB = 0.34; let open1 = 1, room1 = 1; const REST = { ride: 0.5, amb: AMB, music: 1 }, bus = { ride: node(REST.ride, low), fx: node(1, low), amb: node(REST.amb, world), ui: node(1, sound), music: node(REST.music, veil) };

  // Taş sokak yankısı: kısa, koyu; ilk yansımalar belirgin. Dünya kısılınca (mola) yalnız ara yüzün yankısı kalsın diye kısma girişte de yapılır.
  const send = node(1), sendUi = node(1), wetWorld = node(0.75), wet = node(1); send.connect(wetWorld); wetWorld.connect(wet); sendUi.connect(node(0.7, wet));
  const room = ctx.createConvolver(), ir = ctx.createBuffer(2, Math.round(ctx.sampleRate * 0.85), ctx.sampleRate); let s = 12345; const rnd = () => (s = (s * 16807) % 2147483647) / 1073741823.5 - 1;
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < d.length; i++) { const t = i / ctx.sampleRate, k = 0.55 - 0.4 * t; y += k * (rnd() - y); d[i] = y * Math.exp(-t * 7.5) * Math.min(1, t * 90); }
    for (const [t, g] of [[0.021, 0.7], [0.037, 0.5], [0.058, 0.42], [0.083, 0.3]]) d[Math.round((t + c * 0.004) * ctx.sampleRate)] += g;
  }
  room.normalize = true; room.buffer = ir; wet.connect(room); room.connect(sound);
  /** Yankı payları yirmide bir adımla paylaşılır: her ses kendi düğümünü açmaz. */
  const wets = new Map(), wetOf = (ui, k) => { const i = Math.max(1, Math.round(k * 20)), key = ui ? -i : i; let n = wets.get(key); if (!n) wets.set(key, n = node(i / 20, ui ? sendUi : send)); return n; };

  const bufs = new Map(), wrap = d => { const b = ctx.createBuffer(1, d.length, SR); b.copyToChannel(d, 0); return b; };
  /** Hazır örnek; banka henüz oraya gelmediyse null (o ses bu kez duyulmaz, kare beklemez). */
  const get = (key, make) => { let b = bufs.get(key); if (!b) { const d = bank ? bank.take(key) : make(); if (!d) return null; bufs.set(key, b = wrap(d)); } return b; };
  const hitBuf = (n, i) => get(n + i, () => renderHit(n, i)), loopBuf = n => get(n, () => renderLoop(n));
  /** Yolun dinlenme düzeyi değişir. İniş kısması (dip) sürerken yeni düzey onun dönüşüne yazılır: eski dönüş kalsaydı merdivene inince şehir ve müzik öne çıkardı. */
  let held = 0; const rest = (n, v, tau) => { if (REST[n] === v) return; REST[n] = v; const g = bus[n].gain, t = ctx.currentTime; if (t < held) { g.cancelScheduledValues(held); g.setTargetAtTime(v, held, 0.08); } else g.setTargetAtTime(v, t, tau); };
  let voices = 0; const done = () => { voices--; }, last = {};

  const M = {
    /** Arkadaş konuşurken oyunun bütün sesi 6 dB iner, susunca ağırca döner. */
    under(on) { trim.gain.setTargetAtTime(boost * (on ? 0.5 : 1), ctx.currentTime, on ? 0.09 : 0.35); },
    /** Arkadaşın sözü (dost.js): oyun 6 dB iner, söz bitince döner. Süren sözü kesen { stop() } verir. */
    talk(buffer) {
      if (!awake()) return null; const src = ctx.createBufferSource(), g = node(1, speech), t = ctx.currentTime; src.buffer = buffer; src.connect(g); game.gain.cancelScheduledValues(t); game.gain.setTargetAtTime(0.63, t, 0.05); game.gain.setTargetAtTime(1, t + buffer.duration, 0.25);
      src.start(t); return { stop() { const q = ctx.currentTime; g.gain.setTargetAtTime(0, q, 0.02); src.stop(q + 0.12); } };
    },
    speech: speech.gain,
    ctx, out: clip, bus, send, sendUi, duck(k, tau) { world.gain.setTargetAtTime(k, ctx.currentTime, tau); wetWorld.gain.setTargetAtTime(k * 0.75, ctx.currentTime, tau); }, world: world.gain, sound: sound.gain,
    /** Vuruş anında geri kalan her şey (sürüş, ortam, müzik) kısa bir an çekilir: iniş küçük hoparlörde de seçilsin. k: kalan pay (0.63: 4 dB), hold: ne kadar (sn). */
    dip(k = 0.63, hold = 0.12) { const t = ctx.currentTime; held = t + hold; for (const n in REST) { const g = bus[n].gain; g.cancelScheduledValues(t); g.setTargetAtTime(REST[n] * (n === 'ride' ? k : Math.max(k, 0.63)), t, 0.005); g.setTargetAtTime(REST[n], held, 0.08); } },
    /** Müziğin süzgeci. open 0..1 tizi açar ve müziği yükseltir (en çok 2,6 dB: rüzgâr ve lastik onu örtmesin); havada (up) bas çekilir ve tiz sonuna dek açılır, inişte ikisi birden geri gelir. */
    sky(open, up) { const t = ctx.currentTime; open1 = 1 + 0.35 * open; rest('music', open1 * room1, 0.3); veil.frequency.setTargetAtTime(up ? 15000 : 3600 + 5400 * open, t, up ? 0.14 : 0.03); thin.frequency.setTargetAtTime(up ? 210 : 20, t, up ? 0.1 : 0.012); },
    /** Sürüşün önü açılır (k 0..1): şehir ve müzik geri çekilir, merdiven hiçbirinin altında kalmaz. */
    front(k) { room1 = 1 - 0.34 * k; rest('amb', AMB * (1 - 0.5 * k), 0.15); rest('music', open1 * room1, 0.15); },
    musicVol: musicVol.gain, node, get voices() { return voices; },
    /** Tek vuruş. at: şimdiden itibaren sn. wet: yankıya giden pay. Aynı varyant art arda gelmez. */
    hush: 0, // 0..1: zincir ne kadar susar (kavramalı aktarıcı, ride.js)
    hit(to, name, gain, rate = 1, at = 0, pan = 0, wet = 0, dur = 0) {
      if (name === 'chain') gain *= 1 - 0.8 * M.hush;
      if (gain < 0.002 || (voices >= MAX && (gain < 0.25 || voices >= MAX * 1.5))) return null; const n = HITS[name][0]; let i = Math.floor(Math.random() * n); if (n > 1 && i === last[name]) i = (i + 1) % n; last[name] = i;
      return M.voice(to, hitBuf(name, i), gain, rate, at, pan, wet, dur);
    },
    voice(to, buffer, gain, rate, at, pan, wet, dur) {
      if (!buffer || !awake()) return null; const t = ctx.currentTime + Math.max(0, at), src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buffer; src.playbackRate.value = rate; g.gain.setValueAtTime(gain, t); src.connect(g); let o = g;
      if (Math.abs(pan) > 0.04 && ctx.createStereoPanner) { o = ctx.createStereoPanner(); o.pan.value = clamp(pan, -1, 1); g.connect(o); }
      o.connect(bus[to]); if (wet > 0) o.connect(wetOf(to === 'ui', wet));
      if (dur) { g.gain.setValueAtTime(gain, t + dur); g.gain.exponentialRampToValueAtTime(gain * 0.001, t + dur + 0.07); }
      voices++; src.onended = done; src.start(t); if (dur) src.stop(t + dur + 0.08); return o;
    },
    /** Gitar teli. f Hz; dur verilirse tel susturulur (kısa, funk çırpması). */
    saz(to, f, gain, at = 0, wet = 0, dur = 0, pan = 0, soft = false) { let k = 0; for (let i = 1; i < SAZ_ROOTS.length; i++) if (Math.abs(Math.log(f / SAZ_ROOTS[i])) < Math.abs(Math.log(f / SAZ_ROOTS[k]))) k = i; return gain < 0.002 ? null : M.voice(to, hitBuf('saz' + k, soft ? 0 : 1), gain, f / SAZ_ROOTS[k], at, pan, wet, dur); },
    /** Tembel döngü: yalnız duyulurken kaynak çalıştırır. set(gain, rate, freq) her karede çağrılabilir. */
    loop(name, to, { type = null, f = 1000, q = 0.7 } = {}) {
      const out = ctx.createGain(); out.gain.value = 0; let src = null, idle = 0, g0 = 0, r0 = 1, f0 = f, flt = null; const dest = to.connect ? to : bus[to];
      if (type) { flt = ctx.createBiquadFilter(); flt.type = type; flt.frequency.value = f; flt.Q.value = q; flt.connect(out); } out.connect(dest);
      return {
        out, filter: flt,
        set(g, rate = 1, freq = 0, tau = 0.035) {
          const t = ctx.currentTime; if (!(g > 0.0006)) g = 0;
          if (g && !src) { const b = loopBuf(name); if (!b) return; src = ctx.createBufferSource(); src.buffer = b; src.loop = true; src.playbackRate.value = r0 = rate; src.connect(flt || out); src.start(t, Math.random() * src.buffer.duration); }
          if (!src) return; idle = g ? 0 : idle + 1; if (idle > 45) { src.stop(); src.disconnect(); src = null; idle = 0; g0 = 0; out.gain.cancelScheduledValues(t); out.gain.value = 0; return; }
          if (g !== g0 && Math.abs(g - g0) > g0 * 0.015) out.gain.setTargetAtTime(g0 = g, t, tau); else if (!g && g0) out.gain.setTargetAtTime(g0 = 0, t, tau);
          if (Math.abs(rate - r0) > r0 * 0.008) src.playbackRate.setTargetAtTime(r0 = rate, t, 0.03); if (freq && Math.abs(freq - f0) > f0 * 0.015) flt.frequency.setTargetAtTime(f0 = freq, t, 0.04);
        },
      };
    },
    /** Tembel üreteç (gıcırtı, uğultu): build(çıkış) osilatörleri kurup listeler; ses kısılınca durur ve sökülür. */
    tone(build, to) {
      const out = node(0, bus[to]); let list = null, idle = 0, g0 = 0;
      return {
        get live() { return !!list; },
        set(g, tau = 0.04) {
          if (g && !list) { list = build(out); for (const o of list) if (o.start) o.start(); }
          if (!list) return; idle = g ? 0 : idle + 1; if (idle > 30) { for (const o of list) { o.stop?.(); o.disconnect(); } list = null; idle = 0; }
          if (Math.abs(g - g0) > 0.0004 || (!g && g0)) out.gain.setTargetAtTime(g0 = g, ctx.currentTime, tau);
        },
      };
    },
  };
  return M;
}
