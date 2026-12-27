import { clamp, rng, sat } from '../core/math.js';
/**
 * Arka göbeğin sesi. Boşta dönerken her tırnak dişten düşer ve kovana vurur: saniyedeki vuruş = teker hızı × diş sayısı. Yürürken tık tık sayılır, hızlanınca takırdar, sonra vızıltıya erir.
 * Ses iki parçadır, gerçekte de öyle:
 *   1. Vuruş (hubLoop): tırnağın dişe değdiği o çok kısa an. Döngülerde kendi yerinde, örneğin arasına bile düşerek durur; göbek başına 24 ayrı tane, her tırnağın kendi gecikmesi ve gücü, sekmesi, dişe sürtünmesi.
 *      Döngü en az bir tam turdur: tekerin kendi örüntüsü yinelenir, tek bir "tık" değil. Hız 1,4 katına çıkınca sıradaki döngüye (BANDS) aynı dişten geçilir, ritim kaymaz.
 *   2. Gövde (hubBody): kovanın, dişli halkanın, mil ve tellerin tınısı. Kipler gerçek ölçülerden halka formülüyle hesaplanır; sabit bir katlama süzgecidir, hız değişince yerinde kalır (kayıt hızlandırılsaydı göbek küçülmüş gibi duyulurdu).
 *
 * Göbeğin sesi (data/parts.js, VOICE):
 *   pts bir turdaki vuruş; sets sırayla vuran takım sayısı; pawls takımda birlikte düşen tırnak; odd dişler arası düzensizlik; snap darbenin keskinliği (yay sert, gres az: 1); hop tırnağın sekme payı
 *   shell [yarıçap, et] ve ring [yarıçap, et] (mm; ring çelik dişli gövdesi), live tınının uzunluğu (1: çıplak alüminyum, 0,5: gresli), mix [pes gövde, kovan, halka, hava, kuru vuruş] payları, top en üst sıklık, loud düzey.
 */
export const HZ = 48000, TURN = 2.1, BANDS = Array.from({ length: 13 }, (_, i) => 0.25 * 2 ** (i / 2)); // döngülerin örnek hızı; m: tekerin çevresi; m/s: döngünün kendi hızı
const NONE = { pts: 0 }, TAU = 2 * Math.PI, GRAINS = 24, OVER = 4;
/** v hızında (m/s) saniyedeki vuruş. */
export const rateOf = (voice, v) => (voice?.pts || 0) * Math.abs(v) / TURN;

/** Göbeğin taneleri, OVER kat sık örneklenmiş: değme darbesi (sert çelikte 55, gresli dişte 150 mikrosaniye) ve ardından metalin hışırtısı. Hepsi 13 kHz'in altındadır, hızlanan döngü katlanma yapmaz. */
export function hubGrains(o, r = rng(41)) {
  return Array.from({ length: GRAINS }, () => {
    const hz = HZ * OVER, n = Math.round(hz * 0.0014), d = new Float32Array(n + 2), w = hz * (0.00015 - 0.000095 * o.snap) * (0.8 + 0.4 * r()), tau = hz * (0.00016 + 0.0002 * r()), nz = (0.5 + 0.5 * r()) * (0.5 + 0.5 * o.snap), k = 1 - Math.exp(-TAU * (6500 + 4500 * o.snap) * (0.85 + 0.3 * r()) / hz); let a = 0, b = 0;
    for (let i = 0; i < n; i++) { const x = (i < w ? 0.5 - 0.5 * Math.cos(TAU * i / w) : 0) + nz * (r() * 2 - 1) * 3 * Math.exp(-i / tau) * Math.min(1, i / 12); a += k * (x - a); b += k * (a - b); d[i] = b * Math.min(1, (n - i) / 40); } return d;
  });
}
/** Taneyi kesirli yere ekler; w verilirse döngünün başına sarar. */
function drop(d, g, at, a, wrap) { const i0 = Math.ceil(at), N = d.length, L = Math.floor((g.length - 2) / OVER) - 1; let p = (i0 - at) * OVER, j = wrap ? ((i0 % N) + N) % N : i0; const q = p | 0, f = p - q; for (let i = 0; i < L && j < N; i++) { const m = q + i * OVER; d[j] += a * (g[m] + (g[m + 1] - g[m]) * f); if (++j === N && wrap) j = 0; } }

/** BANDS[b] hızında bir döngü: yalnız vuruşlar, gövdesiz. Takım sayısının katı kadar vuruş içerir, eklemi duyulmaz. */
export function hubLoop(o, b, r = rng(97 + b), grains = hubGrains(o)) {
  const v = BANDS[b], rate = rateOf(o, v), sets = o.sets || 1, P = o.pawls || 1, turn = TURN / v, len = clamp(turn * Math.max(1, Math.ceil(0.5 / turn)), 0.5, 1.05), n = Math.max(sets, Math.round(len * rate / sets) * sets), d = new Float32Array(Math.round(n / rate * HZ)), N = d.length, step = N / n, odd = o.odd ?? 0.05, s = rng(o.pts * 7 + 5); // s: göbeğin değişmez ölçüleri, her hızda aynı
  const teeth = Array.from({ length: o.pts }, () => [s() - 0.5, s() - 0.5]), late = Array.from({ length: sets }, (_, i) => (sets > 1 ? (s() - 0.5) * 0.7 : 0)), force = Array.from({ length: sets }, (_, i) => (sets > 1 ? 1 - 0.45 * ((i * 0.618) % 1) : 1));
  const pawl = Array.from({ length: P }, (_, i) => [i ? (0.2 + 0.8 * s()) * i : 0, i ? 0.5 + 0.45 * s() : 1]), wide = Math.min(step * sets * 0.035, HZ * 0.0011), back = HZ * (0.0011 + 0.0007 * s()), hop = step * sets > back * 1.6 ? o.hop ?? 0.25 : 0; let last = 0;
  const pick = () => { let g = (r() * (GRAINS - 1)) | 0; if (g >= last) g++; last = g; return grains[g]; };
  for (let k = 0; k < n; k++) {
    const [dt, da] = teeth[k % o.pts], at = (k + late[k % sets] + odd * (dt * 1.6 + (r() - 0.5) * 0.7)) * step, a = force[k % sets] * (1 + 5 * odd * da + (1.6 * odd + 0.07) * (r() - 0.5)) * (1 + 0.12 * Math.sin(TAU * k / o.pts) + 0.05 * Math.sin(2 * TAU * k / o.pts + 1));
    for (const [w, g] of pawl) { const t = at + w * wide * (0.75 + 0.5 * r()), h = a * g * (0.9 + 0.2 * r()); drop(d, pick(), t, h, true); if (hop) drop(d, pick(), t + back * (0.85 + 0.3 * r()), h * hop * (0.5 + r()), true); }
  }
  // Tırnak dişin sırtına tırmanırken yağın üstünde sürtünür: vuruşların arasını dolduran ince soluk
  let e = 0, x = 0, q = 7; for (let i = 0; i < N; i++) e += d[i] * d[i]; const amp = (o.rub ?? 0.012) * Math.sqrt(e / N) * 6; const up = 1 / (step * sets); let u = 0; for (let i = 0; i < N; i++) { q ^= q << 13; q ^= q >>> 17; q ^= q << 5; x += 0.5 * (q / 2147483648 - x); if ((u += up) >= 1) u -= 1; d[i] += amp * x * u; }
  let pk = 0; e = 0; for (let i = 0; i < N; i++) { const y = d[i]; e += y * y; if (y > pk) pk = y; else if (-y > pk) pk = -y; } const k = Math.min(0.98 / pk, 0.1 * (v / 8) ** 0.33 / Math.sqrt(e / N)); for (let i = 0; i < N; i++) d[i] *= k; // hızlandıkça gürleşir; seyrek vuruşta tepe, sıkta güç sınırlıdır
  return d;
}

const RINGS = [2, 3, 4].map(n => n * (n * n - 1) / Math.sqrt(n * n + 1));
/** Halkanın eğilme kipleri (Hz): yarıçap ve et mm, c malzemede sesin hızı (alüminyum 5090, çelik 5060 m/s). Yan flanşların kütlesi dörtte bir pesletir. */
export const ringModes = (R, h, c = 5080) => RINGS.map(k => 0.75 * k * c * h * 1000 / (TAU * Math.sqrt(12) * R * R));
/** Gövdenin darbe yanıtı, hz örnek hızında. seed: aynı modelin her rengi az farklı tınlar (iki göbek birbirinin aynı değildir). */
export function hubBody(o, hz = HZ, seed = 1) {
  const r = rng(seed * 131 + 17), n = Math.round(hz * 0.045), d = new Float32Array(n), size = 1 + 0.07 * (r() - 0.5), live = o.live ?? 0.8, [low, shell, ring, air, dry] = o.mix, list = [], lean = r() * 2 - 1;
  const put = (f, a, ms, split = 0.012) => { f *= size * (1 + 0.02 * (r() - 0.5)); a *= (1 + 0.3 * (r() - 0.5)); ms *= live * (0.55 + 0.2 * r()); list.push([f, a, ms]); if (split) list.push([f * (1 + split * (0.6 + 0.8 * r())), -a * 0.8, ms * 0.9]); }; // yuvarlak gövdenin her kipi çifttir, birbirine yakın iki ses parıldar
  const A = ringModes(...o.shell), B = ringModes(o.ring[0], o.ring[1], 5060);
  for (const [k, a, ms] of [[1, 0.8 + 0.2 * lean, 2.3], [1.17, 0.5, 1.9], [1.43, 0.55, 1.7], [1.62, 0.3, 1.4]]) put(A[0] * k, shell * a, ms); for (const [k, a, ms] of [[1, 0.42, 1.2], [1.12, 0.34, 1.1], [1.31, 0.4, 1]]) put(A[1] * k, shell * a, ms); // iki flanş kipleri çoğaltır: ses tek perdeye takılmaz
  for (const [k, a, ms] of [[1, 0.8 - 0.2 * lean, 1.15], [1.14, 0.75, 1], [1.3, 0.7, 0.9], [1.52, 0.5, 0.7]]) put(B[0] * k, ring * a, ms); put(A[2], ring * 0.3, 0.6);
  for (const [k, a, ms] of [[0.36, 0.2, 2.6], [0.49, 0.3, 2.4], [0.71, 0.42, 2.2]]) put(A[0] * k, low * a, ms); // kovan, mil ve kadro ucu birlikte
  for (let i = 1; i < 6; i++) for (const f of [308, 402]) put(f * i, low * 0.022 / Math.sqrt(i), 18 / Math.sqrt(i), 0.006); // teller: 27 cm, iki yanın gerginliği ayrı
  for (const [f, a, ms] of list) { if (f > hz * 0.46) continue; const w = TAU * f / hz, c = 2 * Math.cos(w), e = Math.exp(-1000 / (ms * hz)); let s1 = 0, s0 = -Math.sin(w), g = a; for (let i = 0; i < n; i++) { d[i] += s1 * g; const s = c * s1 - s0; s0 = s1; s1 = s; g *= e; } }
  d[0] += dry * 1.6; let y = 0, z = 0, m = 0; const k = 1 - Math.exp(-TAU * 9500 / hz), h = 1 - Math.exp(-TAU * 2400 / hz); for (let i = 0; i < n; i++) { const x = r() * 2 - 1, t = i / hz * 1000; y += k * (x - y); z += h * (y - z); d[i] += (y - z) * air * 1.6 * (Math.exp(-t / (0.9 * live)) + 0.09 * Math.exp(-t / 11)); } // jant ve tellerin saçtığı ses: perdesiz, hızla seyrelir
  { const w = TAU * 3900 / hz, A = 10 ** (-9 / 40), al = Math.sin(w) / 1.7, c = -2 * Math.cos(w), a0 = 1 + al / A; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < n; i++) { const x = d[i], y = ((1 + al * A) * x + c * x1 + (1 - al * A) * x2 - c * y1 - (1 - al / A) * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; d[i] = y; } } // kulağı yoran 3-5 kHz 9 dB çukurdur
  const p = Math.exp(-TAU * 430 / hz); let e = 0; for (let k = 0; k < 2; k++) { let u = 0, x1 = 0; for (let i = 0; i < n; i++) { const x = d[i]; u = p * (u + x - x1); x1 = x; d[i] = u; } } // telefonun çalamadığı uğultu sınırlayıcıyı boşuna yormasın
  for (let i = 0; i < n; i++) { d[i] *= Math.min(1, (n - i) / (n * 0.25)); e += d[i] * d[i]; } m = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= m; return d;
}
/** Pedal yakalayınca: tırnaklar birlikte dibe oturur, zincir gerilir. */
function clack(o, grains) { const d = new Float32Array(Math.round(HZ * 0.05)), r = rng(31), P = o.pawls || 1; for (const [t, a] of [[0, 1], [0.0045, 0.7], [0.011, 0.32], [0.019, 0.12]]) for (let i = 0; i <= P; i++) for (let j = 0; j < 3; j++) drop(d, grains[(r() * GRAINS) | 0], (t + 0.0003 * i * r() + 0.00012 * j) * HZ, a * (0.6 + 0.4 * r()), false); let pk = 0; for (const x of d) pk = Math.max(pk, Math.abs(x)); return d.map(x => x * 0.95 * (0.65 + 0.35 * o.snap) / pk); }
/** Elle döndürülen tekerin hızı: garajda dinlemek için, t sn sonra m/s. */
export const demoSpeed = t => 11 * Math.exp(-1.45 * t);

const made = new Map(), hash = s => { let h = 7; for (const c of s || '') h = (h * 31 + c.charCodeAt(0)) % 9973; return h; }; // ses -> döngüler: göbeğin renkleri ve aynı göbekli iki sürücü onları paylaşır
function buffers(ctx, voice, whole) {
  let q = made.get(voice); if (q?.ctx !== ctx) q = null; made.delete(voice); if (made.size > 3) made.delete(made.keys().next().value);
  if (!q) { const wrap = (d, hz = HZ) => { const b = ctx.createBuffer(1, d.length, hz); b.copyToChannel(d, 0); return b; }, loops = [], bodies = new Map(), grains = hubGrains(voice); let hit = null; q = { ctx, at: b => (loops[b] ||= wrap(hubLoop(voice, b, undefined, grains))), get clack() { return hit ||= wrap(clack(voice, grains)); }, body(id) { let b = bodies.get(id); if (!b) bodies.set(id, b = wrap(hubBody(voice, ctx.sampleRate || HZ, hash(id)), ctx.sampleRate || HZ)); return b; } }; } made.set(voice, q);
  if (whole) { for (let b = 0; b < BANDS.length; b++) q.at(b); q.clack; } return q;
}

/** to: bağlanacağı düğüm; send: sokağın yankısına giden düğüm (yoksa yankısız). Yalnız duyulurken kaynak çalıştırır; iş parçacığı ve ses işçisi istemez, eski WebView'de de aynıdır. */
export function createHub(ctx, to, { whole = true, send = null } = {}) {
  const gain = (g, n) => { const q = ctx.createGain(); q.gain.value = g; if (n) q.connect(n); return q; };
  let item = null, voice = NONE, band = -1, src = null, g0 = 0, idle = 0, bufs = null, net = null, top0 = 0, wet0 = 0, beat = 0, was = 0;
  const build = () => { const top = ctx.createBiquadFilter(); top.type = 'lowpass'; top.Q.value = 0.5; top.connect(to); const wet = send && gain(0, send); if (wet) top.connect(wet); const level = gain(0), hit = gain(1); return { top, wet, level, hit, body: null }; };
  const fade = (s, t) => { if (!s) return; s.g.gain.setTargetAtTime(0, t, 0.012); s.n.onended = () => s.g.disconnect(); s.n.stop(t + 0.09); };
  const tune = (f, t) => { if (Math.abs(f - top0) > top0 * 0.03) net.top.frequency.setTargetAtTime(top0 = f, t, 0.05); };
  const api = {
    get level() { return g0; }, get voice() { return voice; }, get rate() { return src ? src.rate * rateOf(voice, BANDS[band]) : 0; },
    /** Göbeği değiştirir (katalog kaydı). */
    use(it) {
      if (it === item) return; const t = ctx.currentTime, old = voice; item = it; voice = it?.voice || NONE; if (voice !== old) { fade(src, t); src = null; band = -1; } if (!voice.pts) return; bufs = buffers(ctx, voice, whole); net ||= build();
      const b = ctx.createConvolver(), o = net.body; b.normalize = false; b.buffer = bufs.body(it.id); b.connect(net.top); net.level.connect(b); net.hit.connect(b); if (o) { net.level.disconnect(o); net.hit.disconnect(o); o.disconnect(); } net.body = b; top0 = 0.01; tune(voice.top || 9000, t);
    },
    /** Göbek v (m/s) hızında boşta dönüyor; g 0 ise hemen susar. Yaklaşan ya da uzaklaşanın kayması v ile verilir. */
    set(v, g, tau = 0.03) {
      v = Math.abs(v); if (!voice.pts || !(g > 0.0006) || v < 0.12) g = 0; const t = ctx.currentTime; if (src) beat += src.rate * rateOf(voice, BANDS[band]) * Math.max(0, t - was); was = t; // beat: kaç diş geçti
      if (g) {
        idle = 0; const x = v / (BANDS[band] || 1e-9); if (!src || x > 1.28 || x < 0.78) {
          let b = 0; while (b < BANDS.length - 1 && v > BANDS[b] * 1.19) b++;
          if (!src || b !== band) { fade(src, t); band = b; const n = ctx.createBufferSource(), e = gain(0, net.level), q = bufs.at(b), hz = rateOf(voice, BANDS[b]), all = Math.max(1, Math.round(q.duration * hz)); n.buffer = q; n.loop = true; n.connect(e); e.gain.setTargetAtTime(1, t, 0.008); n.start(t, ((Math.floor(Math.random() * all) + beat % 1) % all) / hz); src = { n, g: e, rate: 0 }; } // iki dişin arasında kaldığı yerden sürer
        }
        const k = clamp(v / BANDS[band], 0.3, 2.4); if (Math.abs(k - src.rate) > src.rate * 0.004) { if (src.rate) src.n.playbackRate.setTargetAtTime(k, t, 0.025); else src.n.playbackRate.value = k; src.rate = k; } tune((voice.top || 9000) * (0.66 + 0.34 * sat(v / 11)), t);
      } else if (src && ++idle > 20) { fade(src, t); src = null; band = -1; }
      g *= voice.loud || 0; if (Math.abs(g - g0) > g0 * 0.015 || (!g && g0)) net.level.gain.setTargetAtTime(g0 = g, t, g ? tau : Math.min(tau, 0.007));
    },
    /** Yankıya giden pay: dar sokakta duvarlar göbeği geri verir. */
    echo(k) { if (net?.wet && Math.abs(k - wet0) > 0.015) net.wet.gain.setTargetAtTime(wet0 = k, ctx.currentTime, 0.12); },
    /** Kavrama sesi: g düzey. Döngünün düzeyinden bağımsızdır, aynı kovandan çınlar. */
    clack(g) { if (!voice.pts || !(g > 0.002)) return; const n = ctx.createBufferSource(), e = gain(g * voice.loud, net.hit); n.buffer = bufs.clack; n.playbackRate.value = 0.94 + Math.random() * 0.12; n.connect(e); n.start(); n.onended = () => e.disconnect(); },
  };
  return api;
}
/** Düzey hızla biraz artar: yavaş dönen tekerin tek tek vuruşları da duyulsun. */
export const hubGain = v => 0.8 + 0.2 * sat(v / 9);
