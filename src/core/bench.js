/** Ekran kartının ölçülmesi: bir kez yükleme çubuğunun ardında (bench), sonra sürerken bekletmeden (createGpuProbe). Birimler: ms ve milyon piksel (mp). */
import { Camera, Mesh, PlaneGeometry, Scene, ShaderMaterial } from 'three';

const YOUNG = 0.8; // açılıştaki kod daha tam derlenmemiştir: bir dakika sonra aynı kare beşte bir kısa sürer (sanal telefonda, gerçek oyunla ölçüldü)
const SEEN = 1.2; // sürerken ölçülen süreye işaretin görülme gecikmesi de girer (createGpuProbe): ilk ölçü de öyle söylensin

/** Ekran kartını meşgul eden, işlemciye hemen hiç yük getirmeyen iş: 256 x 256 piksel, n turluk döngü. Döner: heat(n) ve temizleyen dispose(). */
export function createHeater(renderer) {
  const isi = { value: 0 }, stuff = new ShaderMaterial({ uniforms: { isi }, depthTest: false, depthWrite: false, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform float isi; void main() { vec2 q = gl_FragCoord.xy * .01; for (float i = 0.; i < isi; i++) q = sin(q.yx * 1.7 + i); gl_FragColor = vec4(q, .5, 1.); }' });
  const plane = new Mesh(new PlaneGeometry(2, 2), stuff), scene = new Scene(), camera = new Camera(); plane.frustumCulled = false; scene.add(plane);
  const heat = n => { isi.value = n; renderer.setViewport(0, 0, 256, 256); renderer.render(scene, camera); }; heat.dispose = () => { stuff.dispose(); plane.geometry.dispose(); }; return heat;
}

/**
 * Isınma. Kod ilk karelerde yorumlayıcıda koşar, tarayıcı onu ancak yüzlerce çağrıdan sonra derler; ekran kartı da yarı boş dururken saatini üçte bire indirir.
 * Başlığın ilk saniyeleri bunu titreyerek ödemesin, ölçü de soğuk telefonu yavaş sanmasın: kareler perdenin ardında arka arkaya koşar, işlemcinin süresi düşmez olunca ya da limit dolunca biter.
 * O sırada kart ısıtma işiyle hep doludur: her öbekte işlemciden biraz sonra bitirir.
 *   step(): oyunu bir kare ilerletir. draw(mp): bir kare çizer. heat(n): bkz. createHeater. drain(): ekran kartı bitene dek bekler. rest(): tarayıcıya nefes.
 * Döner: { n: kare sayısı, took: ms, unit: ısıtmanın bir turu kaç ms, cpu: { oyun, cizim } } - işlemcinin sürerken bir karede harcayacağı ortalama süre (ms).
 */
export async function warmUp({ step, draw, heat, drain, rest, high = 1, now = () => performance.now(), limit = 800 }) {
  const from = now(), BLOCK = 8, cpu = { oyun: 0, cizim: 0 }; let n = 0, best = Infinity, flat = 0, w = 256, unit = 0;
  do {
    const t = now(); let a = 0, b = 0; heat(w); for (let i = 0; i < BLOCK; i++) { const t = now(); step(); const u = now(); draw(high * 0.1); a += u - t; b += now() - u; }
    const ms = now() - t; drain(); const gpu = now() - t; n += BLOCK; unit = gpu / w; w = Math.min(1e5, Math.max(64, w * (gpu < 1.1 * ms ? 3 : 1.4 * ms / gpu))); // öbek işlemciyle birlikte bittiyse kart erken bitirmiştir: ne kadar erken, bilinmez
    flat = ms > best * 0.93 ? flat + 1 : 0; if (ms < best * 1.15) { cpu.oyun = YOUNG * a / BLOCK; cpu.cizim = YOUNG * b / BLOCK; } best = Math.min(best, ms); await rest();
  } while (now() - from < limit && (flat < 3 || n < 48));
  return { n, took: now() - from, unit, cpu };
}

/**
 * Bu telefon bu sahnenin bir karesini ne kadar sürede çiziyor? İki netlikte ölçülür, doğru geçirilir: F + B * mp. Telefonda 0,2-0,7 sn sürer; ısınmanın hemen ardından çağrılır.
 * Her ölçü iki işin farkıdır: (ısıtma + üç kare) - (yalnız ısıtma). Isıtma, işlemci üç kareyi yollayana dek sürer: kart hiç boş kalmaz, saati düşmez, işlemcinin süresi ölçüye karışmaz.
 *   warm: warmUp'ın döndürdüğü. Hep en hızlı ölçü alınır: araya giren başka bir iş süreyi yalnız uzatır.
 * Döner: { F, B, cpu, took }. Saçma ölçü (B <= 0) olduğu gibi döner; tempo.js güvenli varsayılana geçer.
 */
export function bench({ draw, heat, drain, warm, high = 1, now = () => performance.now(), limit = 700 }) {
  const from = now(), low = high * 0.4, N = 3; let w = 256, own = 0, rate = warm.unit, base = 1e9, a = 1e9, b = 1e9;
  const batch = (mp, n) => { const t = now(); heat(w); for (let i = 0; i < n; i++) draw(mp); if (n) own = Math.max(0.6 * own, now() - t); drain(); return now() - t; };
  own = N * warm.cpu.cizim; drain(); for (let i = 0; i < 6 && (i < 2 || now() - from < limit * 0.75); i++) {
    const need = Math.max(256, (1.3 * own + 2) / rate); if (need > 1.2 * w || need < 0.5 * w) { w = need; base = a = b = 1e9; } // ısıtmanın boyu değişince farklar yeniden kurulur
    const t = batch(0, 0); rate = Math.min(rate, t / w); base = Math.min(base, t); a = Math.min(a, batch(high, N)); b = Math.min(b, batch(low, N));
  }
  const A = (a - base) / N, B = (A - (b - base) / N) / (high - low); return { F: Math.max(0.3, A - B * high) + SEEN, B, cpu: warm.cpu, took: now() - from };
}

/**
 * Ekran kartı bir kareyi ne kadar sürede bitiriyor? Çizimin sonuna işaret konur, ara sıra yoklanır; done(ilk "bitti", son "bitmedi") ms.
 * Ana iş parçacığı doluyken yoklanamaz: tek sayı vermek o bekleyişi de ekran kartına yazar, resim boş yere bulanıklaşırdı.
 */
export function createGpuProbe(gl, now = () => performance.now(), later = setTimeout) {
  if (!gl?.fenceSync) return null; let s = null, t0 = 0, lo = 0, cb = null;
  const look = () => {
    if (!s) return; const ms = now() - t0; if (gl.isContextLost()) { s = null; return; } const done = gl.getSyncParameter(s, gl.SYNC_STATUS) === gl.SIGNALED;
    if (!done && ms < 150) { lo = ms; return; } gl.deleteSync(s); s = null; cb(ms, lo); // 150 ms'de bitmediyse beklenmez: bilinen, en az bu kadar sürdüğüdür
  }, tick = () => { look(); if (s) later(tick, 2); };
  return { /** Döngünün başında da bakılır: zamanlayıcı gecikse de aralık daralır. */ look, sample(done) { if (s || gl.isContextLost()) return; s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!s) return; gl.flush(); t0 = now(); lo = 0; cb = done; later(tick, 2); } };
}
