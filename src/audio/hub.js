import { clamp, rng, sat } from '../core/math.js';
import { SR } from './dsp.js';
/**
 * Arka göbeğin sesi. Boşta dönerken her tırnak dişten düşer ve kovana vurur: saniyedeki vuruş = teker hızı × diş sayısı. Yürürken tık tık sayılır, hızlanınca takırdar, sonra bir perdeye erir.
 * Vuruşlar kuru darbedir ve döngülerde gerçek sıklığında durur; kovanın tınısı döngünün içinde değil, ardındaki sabit süzgeçlerdedir. Hız değişince döngü yalnız ±%28 hızlanır, sıklık değişir ama kovanın sesi
 * yerinde kalır: bir kayıt hızlandırılsaydı göbek küçülmüş gibi duyulurdu. Hız her 1,4 katına çıktığında sıradaki döngüye (BANDS) kısa bir geçişle değişilir; aralık açılırsa değişim yerinde sesin parlaklığı sıçrar.
 *
 * Göbeğin sesi (data/parts.js, hub): pts bir turdaki vuruş, sets kaç takım tırnağın sırayla vurduğu (takımların gücü eşit değildir: vızıltının altına daha pes bir hırıltı ekler),
 * odd dişler arası düzensizlik, snap darbenin keskinliği (yay sert, gres azsa 1), shell kovanın tınıları [Hz, Q, pay], top en üst sıklık (gres kısar), loud düzey.
 */
export const TURN = 2.1, BANDS = Array.from({ length: 13 }, (_, i) => 0.25 * 2 ** (i / 2)); // m: tekerin çevresi; m/s: döngünün kendi hızı
const NONE = { pts: 0 };
/** v hızında (m/s) saniyedeki vuruş. */
export const rateOf = (voice, v) => (voice?.pts || 0) * Math.abs(v) / TURN;

/** BANDS[b] hızında bir döngü. Takım sayısının katı kadar vuruş içerir, eklemi duyulmaz. */
export function hubLoop(o, b, r = rng(97 + b)) {
  const v = BANDS[b], rate = rateOf(o, v), sets = o.sets || 1, turn = TURN / v, len = clamp(turn * Math.max(1, Math.ceil(0.5 / turn)), 0.5, 1.05), n = Math.max(sets, Math.round(len * rate / sets) * sets), d = new Float32Array(Math.round(n / rate * SR)), N = d.length;
  const teeth = Array.from({ length: o.pts }, () => [r() - 0.5, r() - 0.5]), force = Array.from({ length: sets }, (_, i) => (sets > 1 ? 1 - 0.42 * ((i * 0.618) % 1) : 1)), odd = o.odd ?? 0.05;
  const tau = SR * (0.00022 - 0.00013 * o.snap), w = 2 * Math.PI * (2600 + 3600 * o.snap) / SR, hiss = SR * 0.0005, L = Math.round(tau * 9), H = Math.max(L, Math.round(hiss * 3));
  const puff = Array.from({ length: 8 }, () => Float32Array.from({ length: H }, (_, i) => 0.16 * Math.exp(-i / hiss) * (r() * 2 - 1))), fall = Math.exp(-1 / tau), c = 2 * fall * Math.cos(w), f2 = fall * fall;
  for (let k = 0; k < n; k++) {
    const [dt, da] = teeth[k % o.pts], at = (k + odd * (dt * 1.6 + (r() - 0.5) * 0.5)) / n * N, a = force[k % sets] * (1 + 5 * odd * da + 2 * odd * (r() - 0.5)) * (1 + 0.1 * Math.sin(2 * Math.PI * k / o.pts)), i0 = Math.ceil(at), x = i0 - at, p = puff[(r() * 8) | 0];
    let y1 = a * Math.exp(-(x - 1) / tau) * Math.sin(w * (x - 1)), y2 = a * Math.exp(-(x - 2) / tau) * Math.sin(w * (x - 2)), j = (i0 + N) % N; // sönen salınım, tam örneğe yuvarlanmadan: sık dişte sıklık titrerdi
    for (let i = 0; i < H; i++) { let y = a * p[i]; if (i < L) { const q = c * y1 - f2 * y2; y2 = y1; y1 = q; y += q; } d[j] += y; if (++j === N) j = 0; }
  }
  let e = 0, pk = 0; for (let i = 0; i < N; i++) { const x = d[i]; e += x * x; if (x > pk) pk = x; else if (-x > pk) pk = -x; } const k = Math.min(0.95 / pk, 0.1 * (v / 8) ** 0.25 / Math.sqrt(e / N)); for (let i = 0; i < N; i++) d[i] *= k; // seyrek vuruşta tepe, sıkta güç sınırlıdır
  return d;
}
/** Pedal yakalayınca: tırnaklar birlikte oturur, zincir gerilir. */
function clack(o) {
  const N = Math.round(SR * 0.05), d = new Float32Array(N), r = rng(31); for (const [t, a] of [[0, 1], [0.0045, 0.75], [0.011, 0.3]]) { const i0 = Math.round(t * SR); for (let i = i0; i < N; i++) { const x = (i - i0) / SR; d[i] += a * (0.8 * Math.exp(-x * 5200) * (r() * 2 - 1) + 0.5 * Math.exp(-x * 420) * Math.sin(2 * Math.PI * 1150 * x)); } }
  for (let i = 0; i < N; i++) d[i] *= 0.85 * (0.6 + 0.4 * o.snap); return d;
}
/** Elle döndürülen tekerin hızı: garajda dinlemek için, t sn sonra m/s. */
export const demoSpeed = t => 11 * Math.exp(-1.45 * t);

const made = new Map(); // göbek -> { ctx, bufs }: aynı göbekli iki sürücü döngüyü paylaşır
function buffers(ctx, item, whole) {
  let q = made.get(item.id); if (!q || q.ctx !== ctx) { made.delete(item.id); if (made.size > 5) made.delete(made.keys().next().value); made.set(item.id, q = { ctx, loops: [], clack: null }); }
  q.wrap ||= d => { const b = ctx.createBuffer(1, d.length, SR); b.copyToChannel(d, 0); return b; }; q.at ||= b => (q.loops[b] ||= q.wrap(hubLoop(item.voice, b)));
  if (whole) { for (let b = 0; b < BANDS.length; b++) q.at(b); q.clack ||= q.wrap(clack(item.voice)); } return q;
}

/** to: bağlanacağı düğüm. Yalnız duyulurken kaynak çalıştırır; iş parçacığı ve ses işçisi istemez, eski WebView'de de aynıdır. */
export function createHub(ctx, to, { whole = true } = {}) {
  const gain = (g, n) => { const q = ctx.createGain(); q.gain.value = g; if (n) q.connect(n); return q; }, filt = (type, n) => { const q = ctx.createBiquadFilter(); q.type = type; q.connect(n); return q; };
  const top = filt('lowpass', to), low = filt('highpass', top), body = [0, 1, 2].map(() => { const g = gain(0, low), f = filt('bandpass', g); return { g, f }; }), input = gain(1), dry = gain(0.5, low), level = gain(0, input); input.connect(dry); for (const { f } of body) input.connect(f); low.frequency.value = 900;
  let item = null, voice = NONE, band = -1, src = null, g0 = 0, idle = 0, bufs = null;
  const drop = (s, t) => { if (!s) return; s.g.gain.setTargetAtTime(0, t, 0.012); s.n.stop(t + 0.09); };
  const api = {
    get level() { return g0; }, get voice() { return voice; }, get rate() { return src ? src.rate * rateOf(voice, BANDS[band]) : 0; },
    /** Göbeği değiştirir (katalog kaydı). */
    use(it) {
      if (it === item) return; const t = ctx.currentTime; drop(src, t); src = null; band = -1; item = it; voice = it?.voice || NONE; if (!voice.pts) return; bufs = buffers(ctx, it, whole);
      top.frequency.value = voice.top || 9000; body.forEach(({ g, f }, i) => { const [hz, q, k] = voice.shell[i] || [1000, 1, 0]; f.frequency.value = hz; f.Q.value = q; g.gain.value = k; });
    },
    /** Göbek v (m/s) hızında boşta dönüyor; g 0 ise susar. */
    set(v, g, tau = 0.03) {
      v = Math.abs(v); if (!voice.pts || !(g > 0.0006) || v < 0.12) g = 0; const t = ctx.currentTime;
      if (g) {
        idle = 0; const x = v / (BANDS[band] || 1e-9); if (!src || x > 1.28 || x < 0.78) {
          let b = 0; while (b < BANDS.length - 1 && v > BANDS[b] * 1.19) b++;
          if (!src || b !== band) { drop(src, t); band = b; const n = ctx.createBufferSource(), e = gain(0, level), q = bufs.at(b); n.buffer = q; n.loop = true; n.connect(e); e.gain.setTargetAtTime(1, t, 0.008); n.start(t, Math.random() * q.duration); src = { n, g: e, rate: 0 }; }
        }
        const k = clamp(v / BANDS[band], 0.3, 2.4); if (Math.abs(k - src.rate) > src.rate * 0.004) { if (src.rate) src.n.playbackRate.setTargetAtTime(k, t, 0.025); else src.n.playbackRate.value = k; src.rate = k; }
      } else if (src && ++idle > 20) { drop(src, t); src = null; band = -1; }
      g *= voice.loud || 0; if (Math.abs(g - g0) > g0 * 0.015 || (!g && g0)) level.gain.setTargetAtTime(g0 = g, t, tau);
    },
    /** Kavrama sesi: g düzey. Döngünün düzeyinden bağımsızdır, aynı kovandan çınlar. */
    clack(g) { if (!voice.pts || !(g > 0.002) || !bufs?.clack) return; const n = ctx.createBufferSource(), e = gain(g * voice.loud, input); n.buffer = bufs.clack; n.playbackRate.value = 0.94 + Math.random() * 0.12; n.connect(e); n.start(); n.onended = () => e.disconnect(); },
    dispose() { drop(src, ctx.currentTime); src = null; top.disconnect(); },
  };
  return api;
}
/** Düzey hızla biraz artar: yavaş dönen tekerin tek tek vuruşları da duyulsun. */
export const hubGain = v => 0.8 + 0.2 * sat(v / 9);
