import { clamp } from '../core/math.js';
import { SR } from './dsp.js';
import { HITS, LOOPS, SAZ_ROOTS, renderHit, renderLoop } from './bank.js';
/**
 * Karıştırıcı: kanallar, yankı, sınırlayıcı ve tampon önbelleği. AudioContext da OfflineAudioContext da olur.
 *   ride (sürekli sürüş) + fx (vuruşlar) + amb (ortam) -> world -> sound ┐
 *   ui -------------------------------------------------> sound ---------┼-> yapıştırıcı -> sınırlayıcı -> yumuşak kırpma
 *   music ------------------------------------------------- musicVol ----┘
 */
const MAX_VOICES = 56;
export function createMixer(ctx) {
  const node = (g, to) => { const n = ctx.createGain(); n.gain.value = g; if (to) n.connect(to); return n; };
  const clip = ctx.createWaveShaper(), curve = new Float32Array(1025); for (let i = 0; i <= 1024; i++) { const x = i / 512 - 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27)); } clip.curve = curve; clip.connect(ctx.destination);
  const comp = (th, kn, ra, at, re) => { const c = ctx.createDynamicsCompressor(); c.threshold.value = th; c.knee.value = kn; c.ratio.value = ra; c.attack.value = at; c.release.value = re; return c; };
  const trim = node(0.78, clip), limit = comp(-7, 3, 18, 0.002, 0.09), glue = comp(-17, 14, 2.4, 0.012, 0.22); limit.connect(trim); glue.connect(limit);
  const sound = node(1, glue), musicVol = node(1, glue), world = node(1, sound), low = ctx.createBiquadFilter(); low.type = 'highpass'; low.frequency.value = 48; low.connect(world);
  const bus = { ride: node(0.62, low), fx: node(1, low), amb: node(0.34, world), ui: node(1, sound), music: node(1, musicVol) };

  // Taş sokak yankısı: kısa, koyu; ilk yansımalar belirgin
  const room = ctx.createConvolver(), ir = ctx.createBuffer(2, Math.round(ctx.sampleRate * 0.85), ctx.sampleRate); let s = 12345; const rnd = () => (s = (s * 16807) % 2147483647) / 1073741823.5 - 1;
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < d.length; i++) { const t = i / ctx.sampleRate, k = 0.55 - 0.4 * t; y += k * (rnd() - y); d[i] = y * Math.exp(-t * 7.5) * Math.min(1, t * 90); } for (const [t, g] of [[0.021, 0.7], [0.037, 0.5], [0.058, 0.42], [0.083, 0.3]]) d[Math.round((t + c * 0.004) * ctx.sampleRate)] += g; }
  room.normalize = true; room.buffer = ir; const send = node(1, room); room.connect(node(0.75, world)); const sendUi = node(1); // ara yüz yankısı dünya kısılınca da duyulur
  const room2 = ctx.createConvolver(); room2.buffer = ir; sendUi.connect(room2); room2.connect(node(0.7, sound));

  const bufs = new Map(), wrap = d => { const b = ctx.createBuffer(1, d.length, SR); b.copyToChannel(d, 0); return b; };
  const hitBuf = (n, i) => { const k = n + i; let b = bufs.get(k); if (!b) bufs.set(k, b = wrap(renderHit(n, i))); return b; };
  const loopBuf = n => { let b = bufs.get(n); if (!b) bufs.set(n, b = wrap(renderLoop(n))); return b; };
  let voices = 0; const done = () => { voices--; }, last = {}, queue = [];
  for (const n in HITS) for (let i = 0; i < HITS[n][0]; i++) queue.push(() => hitBuf(n, i)); for (const n in LOOPS) queue.push(() => loopBuf(n));

  const M = {
    ctx, bus, send, sendUi, world: world.gain, sound: sound.gain, musicVol: musicVol.gain, node, get voices() { return voices; }, get ready() { return !queue.length; },
    /** Bankayı oyun akarken azar azar doldurur; ms: bu karede harcanacak süre. */
    warm(ms) { const t = performance.now(); while (queue.length && performance.now() - t < ms) queue.shift()(); },
    /** Tek vuruş. at: şimdiden itibaren sn. wet: yankıya giden pay. Aynı varyant art arda gelmez. */
    hit(to, name, gain, rate = 1, at = 0, pan = 0, wet = 0, dur = 0) {
      if (gain < 0.002 || (voices >= MAX_VOICES && gain < 0.25)) return null; const n = HITS[name][0]; let i = Math.floor(Math.random() * n); if (n > 1 && i === last[name]) i = (i + 1) % n; last[name] = i;
      return M.voice(to, hitBuf(name, i), gain, rate, at, pan, wet, dur);
    },
    voice(to, buffer, gain, rate, at, pan, wet, dur) {
      const t = ctx.currentTime + Math.max(0, at), src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buffer; src.playbackRate.value = rate; g.gain.setValueAtTime(gain, t); src.connect(g); let o = g;
      if (pan && ctx.createStereoPanner) { o = ctx.createStereoPanner(); o.pan.value = clamp(pan, -1, 1); g.connect(o); }
      o.connect(bus[to]); if (wet > 0) { const w = ctx.createGain(); w.gain.value = wet; o.connect(w); w.connect(to === 'ui' ? sendUi : send); }
      if (dur) { g.gain.setValueAtTime(gain, t + dur); g.gain.exponentialRampToValueAtTime(gain * 0.001, t + dur + 0.07); }
      voices++; src.onended = done; src.start(t); if (dur) src.stop(t + dur + 0.08); return o;
    },
    /** Bağlama teli. f Hz; dur verilirse tel susturulur (kısa, funk çırpması). */
    saz(to, f, gain, at = 0, wet = 0, dur = 0, pan = 0, soft = false) { let k = 0; for (let i = 1; i < SAZ_ROOTS.length; i++) if (Math.abs(Math.log(f / SAZ_ROOTS[i])) < Math.abs(Math.log(f / SAZ_ROOTS[k]))) k = i; return gain < 0.002 ? null : M.voice(to, hitBuf('saz' + k, soft ? 0 : 1), gain, f / SAZ_ROOTS[k], at, pan, wet, dur); },
    /** Tembel döngü: yalnız duyulurken kaynak çalıştırır. set(gain, rate, freq) her karede çağrılabilir. */
    loop(name, to, { type = null, f = 1000, q = 0.7 } = {}) {
      const out = ctx.createGain(); out.gain.value = 0; let src = null, idle = 0, g0 = 0, r0 = 1, f0 = f, flt = null; const dest = to.connect ? to : bus[to];
      if (type) { flt = ctx.createBiquadFilter(); flt.type = type; flt.frequency.value = f; flt.Q.value = q; flt.connect(out); } out.connect(dest);
      return {
        out, filter: flt,
        set(g, rate = 1, freq = 0, tau = 0.035) {
          const t = ctx.currentTime; if (!(g > 0.0006)) g = 0;
          if (g && !src) { src = ctx.createBufferSource(); src.buffer = loopBuf(name); src.loop = true; src.playbackRate.value = r0 = rate; src.connect(flt || out); src.start(t, Math.random() * src.buffer.duration); }
          if (!src) return; idle = g ? 0 : idle + 1; if (idle > 45) { src.stop(); src.disconnect(); src = null; idle = 0; g0 = 0; out.gain.cancelScheduledValues(t); out.gain.value = 0; return; }
          if (g !== g0 && Math.abs(g - g0) > g0 * 0.015) out.gain.setTargetAtTime(g0 = g, t, tau); else if (!g && g0) out.gain.setTargetAtTime(g0 = 0, t, tau);
          if (Math.abs(rate - r0) > r0 * 0.008) src.playbackRate.setTargetAtTime(r0 = rate, t, 0.03); if (freq && Math.abs(freq - f0) > f0 * 0.015) flt.frequency.setTargetAtTime(f0 = freq, t, 0.04);
        },
      };
    },
  };
  return M;
}
