import { createMp4, readFilm } from '../core/mp4.js';
import { avcPiece, colorOf, pickH264, soundOf, stopped, weave } from './film-sade.js';
import { HEAD as H, createReel } from './film-iz.js';
import { TON, tonOf } from './aksiyon-goz.js';

/**
 * Filmi izinden (film-iz.js) yeniden çizer: telefon düşük ayarda oynasa da kaydedilen film 1440p, saniyede tam 60 kare, uzak ayrıntısı açık ve kenarları yumuşaktır. Oyun o sırada durur (albüm açıktır), sürerken hiçbir şey yavaşlamaz.
 * Kare: sahne izden kurulur → dünya o ana güncellenir → karolar hâlinde 2B tuvale çizilir (stage.into) → BT.709 YUV'ye ekran kartında çevrilir → telefonun H.264 çipine gider → core/mp4.js. Ses çekilen filmin kendi sesidir.
 */
export const FPS = 60, SIZES = [[2560, 1440, 40e6, 22e6], [1920, 1080, 25e6, 11e6]]; // en, boy, bit/sn, en az bit/sn (altında o boy istenmez: game/film-hazir.js)
const FINE = 0.45, WARM = 26, MEMO = 'jf-film-ms', PX = 2560 * 1440; // FINE: ayrıntı kademelerinin uzaklık çarpanı (küçük: uzaktaki de ayrıntılı); WARM: gölge haritaları yerine otursun diye çizilmeyen adım
const AIM = [25, 1.4], FAR = [60, 2]; // bekleme (sn, filmin katı): güzelleştiren örnekler AIM'e sığdığı kadar; 60 kare FAR'ı aşacaksa film 30 karedir
const breath = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });

const VERT = `#version 300 es
void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(p, 0., 1.); }`, FRAG = `#version 300 es
precision highp float; precision highp int; uniform sampler2D uT, uO; uniform float uB; uniform ivec2 uS; uniform vec4 uL, uC, uG; uniform float uR; out vec4 o;
${TON}
float Y(vec3 c) { return (16. + 219. * dot(c, vec3(.2126, .7152, .0722))) / 255.; }
vec3 at(vec2 p) {
  vec2 px = 1. / vec2(uS), t = p * px, t0 = t; if (uL.w == 0.) return texture(uT, t).rgb;
  vec2 q = (t * 2. - 1.) * vec2(float(uS.x) / float(uS.y), 1.); float r = dot(q, q); t = clamp((t - .5) * (1. + uL.x * r) * uL.y + .5, px * 1.5, 1. - px * 1.5); // GLSL: game/aksiyon-goz.js ile aynı mercek
  vec3 c = texture(uT, t).rgb, b = texture(uT, t + px).rgb + texture(uT, t - px).rgb + texture(uT, t + vec2(px.x, -px.y)).rgb + texture(uT, t + vec2(-px.x, px.y)).rgb; c = clamp(c + clamp((c - b * .25) * uL.z, -.09, .09), 0., 1.);
  c = clamp(ton(c, r * r * uR), 0., 1.); if (t0.y > 1. - uB) { vec4 y = texture(uO, vec2(t0.x, (t0.y - 1. + uB) / uB)); c = mix(c, y.rgb, y.a); } return c; // alttaki yazı şeridi bükülmez, kesilmez
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); int w = uS.x, h = uS.y;
  if (p.y < h) { vec4 r; for (int i = 0; i < 4; i++) r[i] = Y(at(vec2(p.x * 4 + i, p.y) + .5)); o = r; return; }
  int q = p.y - h, half4 = h / 4; bool v = q >= half4; if (v) q -= half4; int e = w / 8, right = p.x >= e ? 1 : 0, line = q * 2 + right, x = (p.x - right * e) * 4; vec4 r;
  for (int i = 0; i < 4; i++) { vec3 c = at(vec2(float(x + i) * 2. + 1., float(line) * 2. + 1.)); float y = dot(c, vec3(.2126, .7152, .0722)); r[i] = (128. + 224. * (v ? (c.r - y) / 1.5748 : (c.b - y) / 1.8556)) / 255.; } o = r;
}`;
/** Tuvali I420'ye (BT.709, sınırlı aralık) çevirir: { take(tuval) → Uint8Array, close() }. Kurulamazsa null. Renkler kodlayıcının tahminine kalmaz, ekrandakiyle aynıdır. */
export function createYuv(w, h, doc = document, eye = null) {
  if (w % 8 || h % 4) return null; const cv = doc.createElement('canvas'); cv.width = cv.height = 1; const gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' }); if (!gl) return null;
  const prog = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q); gl.attachShader(prog, q); } gl.linkProgram(prog); const close = () => gl.getExtension('WEBGL_lose_context')?.loseContext(); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('[film] yuv', gl.getProgramInfoLog(prog)); close(); return null; }
  const tex = i => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, i === 1 ? gl.NEAREST : gl.LINEAR); return t; };
  const out = tex(1), W = w / 4, R = h * 3 / 2; gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, R); gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer()); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, out, 0); tex(0); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.useProgram(prog); gl.uniform1i(gl.getUniformLocation(prog, 'uT'), 0); gl.uniform2i(gl.getUniformLocation(prog, 'uS'), w, h); gl.viewport(0, 0, W, R); gl.bindVertexArray(gl.createVertexArray()); const px = new Uint8Array(W * R * 4), loc = n => gl.getUniformLocation(prog, n), R2 = eye ? eye.oran * eye.oran + 1 : 1, bend = eye ? eye.fici / R2 : 0; if (eye) gl.uniform1f(loc('uR'), 1 / (R2 * R2)); const glass = loc('uL'), uC = loc('uC'), uG = loc('uG'), uB = loc('uB'); let on = false, dark = -1, strip = null, band = 0; if (eye) gl.uniform1i(loc('uO'), 2);
  return { /** through: bu kare mercekten; gece: o karede havanın kararması (0..1); over: karenin altına, mercekten sonra konan şeffaf yazı şeridi (tuval, en w). */ take(c, through = false, gece = 0, over = null) { if (gl.isContextLost()) throw new Error('yuv bağlamı koptu'); if (eye && through !== on) { on = through; gl.uniform4f(glass, bend, 1 / (1 + bend * R2), eye.ton[3], +on); } if (on && Math.abs(gece - dark) > 1e-3) { dark = gece; const [a, b] = tonOf(eye, gece); gl.uniform4fv(uC, a); gl.uniform4fv(uG, b); } if (on) { const n = over ? over.height / h : 0; if (n !== band) gl.uniform1f(uB, band = n); if (over) { strip ? gl.activeTexture(gl.TEXTURE2) : strip = tex(2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, over); gl.activeTexture(gl.TEXTURE0); } } gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, W, R, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; }, close };
}

/** H.264 kodlayıcı ve mp4: frame(tuval, i) sırayla, end() → Blob. */
async function createWriter({ w, h, bits, fps, sound, at, doc, eye }) {
  const cfg = await pickH264({ w, h, fps, bits }); if (!cfg) return null; let bad = null, config = null, W = null, done = 0; const yuv = createYuv(w, h, doc, eye), cs = { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false };
  const e = new VideoEncoder({ output(c, m) { const b = new Uint8Array(c.byteLength); c.copyTo(b); const p = avcPiece(b, m, config); config = p.config; if (!config) { bad ||= new Error('H.264 başlığı yok'); return; } W ||= weave(createMp4({ w, h, avcC: config, color: yuv ? [1, 1, 1, 0] : colorOf(m?.decoderConfig?.colorSpace) || [1, 1, 6, 0], at, audio: sound }), sound); W.video(p.b, c.type === 'key', Math.round(c.timestamp * fps / 1e6), fps); done++; }, error(x) { bad ||= x; } });
  try { e.configure(cfg); } catch (x) { yuv?.close(); throw x; }
  return {
    cfg, /** Kare mercekten geçebilir mi? */ glass: !!yuv && !!eye, get done() { return done; },
    async frame(cv, i, through, gece, over) { if (bad) throw bad; const timestamp = Math.round(i / fps * 1e6), duration = Math.round(1e6 / fps), f = yuv ? new VideoFrame(yuv.take(cv, through, gece, over), { format: 'I420', codedWidth: w, codedHeight: h, timestamp, duration, colorSpace: cs }) : new VideoFrame(cv, { timestamp, duration }); e.encode(f, { keyFrame: i % fps === 0 }); f.close(); do await breath(); while (e.encodeQueueSize > 4 && !bad); },
    async end(n) { await e.flush(); if (bad) throw bad; if (done !== n || !W) throw new Error(`eksik kare ${done}/${n}`); return W.end(n / fps); }, close() { yuv?.close(); try { e.close(); } catch { /* kapanmış */ } },
  };
}

/** Bir karenin tahmini süresi (ms). one: 1440p, tek örnek. */
export const costOf = (one, [w, h], n) => 6 + one * n * (0.2 + 0.8 * w * h / PX);
/** Filmin boyu, örneği ve hızı telefonun hızına göre seçilir: { i (sizes sırası), n, fps, sec (tahmini bekleme) }. Önce büyük boy; bekleme filmden çok uzun sürmesin diye önce örnek, sonra boy, en son kare hızı düşer. */
export function pickGrade(sec, sizes, one) {
  const lim = ([a, b]) => Math.max(a, sec * b), out = (i, n, fps = FPS) => ({ i, n, fps, sec: Math.max(1, Math.round(sec * fps)) * costOf(one, sizes[i], n) / 1000 }), last = sizes.length - 1;
  for (let i = 0; i <= last; i++) for (let n = sizes[i][1] > 1080 ? 4 : 3; n; n--) { const g = out(i, n); if (g.sec <= lim(AIM)) return g; } const g = out(last, 1); return g.sec <= lim(FAR) ? g : out(last, 1, FPS / 2);
}

/**
 * G: { renderer, stage, scene, camera, world, view, player, draw, hold(açık mı), wear(donanım) }. hold: oyunun döngüsü durur, ekrandaki resim yerinde kalır. wear: oyuncuya filmdeki donanımı giydirir, geri giydiren işlevi döndürür (üstündeki aynıysa null).
 * make(iz, o) → Blob + { w, h, ms, fps }. o: { film: çekilen dosya (sesi için), at, stamp(g, en, boy, ms), progress(0..1, kalan sn), signal, sizes }. Atar: AbortError, NoAac, NoH264 ya da kodlayıcının hatası: o zaman çekilen film verilir.
 */
export function createStudio(G, { doc = globalThis.document, Enc = globalThis.VideoEncoder } = {}) {
  let busy = false, able = null, speed = 0; try { speed = +localStorage.getItem(MEMO) || 0; } catch { /* depo kapalı */ }
  return {
    get busy() { return busy; }, /** Bu film ne olur, ne kadar sürer: { h, fps, sec }; sec bu telefonda hiç film hazırlanmadıysa 0. */ plan(ms, sizes = SIZES) { const g = pickGrade(ms / 1000, sizes, speed || 12); return { h: sizes[g.i][1], fps: g.fps, sec: speed ? g.sec + 4 : 0 }; }, /** Bu telefon filmi yeniden çizip kodlayabilir mi? */ ready: () => (able ||= (async () => { if (!Enc) return false; for (const [w, h, bits] of SIZES) if (await pickH264({ w, h, fps: FPS, bits, Enc })) return true; return false; })()),
    async make(tape, { film, at = Date.now(), stamp = null, native, progress = () => {}, signal = null, sizes = SIZES, grade = null } = {}) {
      if (busy) throw new Error('sürüyor'); if (tape.dead) throw new Error(tape.dead); busy = true; const { stage, camera, world, view, player: P, renderer } = G, env = world.env, was = { p: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov, aspect: camera.aspect, pos: P.pos.clone(), vel: P.vel.clone(), yaw: P.yaw, time: view.time, zoom: view.zoom, hour: env.hour, flow: env.flowing, air: new Float32Array(10) }; env.air?.(was.air, 0); let reel = null, W = null, cv = null, undress = null, yazi = null;
      const check = async () => { if (signal?.aborted) throw stopped(); if (tape.dead) throw new Error(tape.dead); if (renderer.getContext().isContextLost()) throw new Error('bağlam koptu'); while (doc.hidden && !signal?.aborted) await new Promise(r => setTimeout(r, 300)); };
      try {
        const sound = film ? await soundOf(film.blob, film.info ||= await readFilm(film.blob), { t0: film.info.video?.samples[0]?.t || 0, native, signal }) : null; await G.hold(true); undress = G.wear?.(tape.look) || null; if (undress) G.draw(); /* yeni malzemeler derlensin: iz onlara bağlanır */ reel = createReel(tape, { scene: G.scene, roots: world.roots, uniforms: m => renderer.properties.get(m).uniforms }); reel.open(); camera.aspect = 16 / 9; camera.matrixWorldAutoUpdate = true;
        const set = async (t, dt) => {
          const h = await reel.at(t); camera.position.set(h[1], h[2], h[3]); camera.quaternion.set(h[4], h[5], h[6], h[7]); camera.fov = h[H.fov]; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); P.pos.set(h[H.px], h[H.py], h[H.pz]); P.vel.set(h[H.vx], h[H.vy], h[H.vz]); P.yaw = h[H.yaw]; view.time = h[H.time]; view.zoom = h[H.zoom]; world.setZoom?.(Math.max(1, view.zoom) / FINE); env.air?.(h, H.air, true); reel.apply(); step(dt);
        }, step = dt => { world.update(dt, view); for (const r of world.roots) r.updateMatrixWorld(); };
        const head = await reel.at(0), t0 = head[H.t]; env.setHour(head[H.hour], !was.flow); await set(t0, 0); const plate = i => { const [w, h] = sizes[i]; cv ||= doc.createElement('canvas'); cv.width = w; cv.height = h; return cv.getContext('2d', { alpha: false }); };
        for (let i = 0; i < WARM; i++) { step(0); if (i % 8 === 7) { G.draw(); await breath(); } } await check();
        // Önce ölçülür: bir kare en büyük boyda, tek örnekle ne kadar sürüyor?
        let g = plate(0), one = 0; { const y = createYuv(cv.width, cv.height, doc); for (let i = 0; i < 4; i++) { const a = performance.now(); stage.into(g, cv.width, cv.height, G.draw, camera, 1); if (y) y.take(cv); else renderer.getContext().finish(); if (i) one += (performance.now() - a) / 3; await breath(); } y?.close(); }
        speed = one / (0.2 + 0.8 * sizes[0][0] * sizes[0][1] / PX); try { localStorage.setItem(MEMO, speed.toFixed(1)); } catch { /* depo kapalı */ }
        const sec = Math.max(0.1, tape.ms / 1000), g0 = grade ? { i: grade[0], n: grade[1], fps: grade[2] || FPS } : pickGrade(sec, sizes, speed), { n, fps } = g0, N = Math.max(1, Math.round(sec * fps)); let s = Math.min(g0.i, sizes.length - 1), spent = 0; console.log(`[film] kare ${one.toFixed(1)} ms, ${sizes[s][1]}p, ${n} örnek, ${N} kare, saniyede ${fps}`);
        /** Kalan süre (sn): önce tahmin, kareler çıktıkça ölçülen. */ const left = i => { const m = costOf(speed, sizes[s], n), k = Math.min(1, i / 40); return (N - i) * (m * (1 - k) + (i ? spent / i : m) * k) / 1000; }; progress(0, left(0));
        for (; s < sizes.length; s++) { W = await createWriter({ w: sizes[s][0], h: sizes[s][1], bits: sizes[s][2], fps, sound, at, doc, eye: tape.lens }); if (W) break; } if (!W) throw Object.assign(new Error('H.264 kodlayıcısı yok'), { name: 'NoH264' }); if (cv.width !== sizes[s][0]) g = plate(s); g = cv.getContext('2d', { alpha: false });
        for (let i = 0; i < N; i++) { await check(); const a = performance.now(), t = t0 + i * 1000 / fps; await set(t, i ? 1 / fps : 0); if (reel.head[H.cut]) for (let k = 0; k < WARM; k++) step(0); stage.into(g, cv.width, cv.height, G.draw, camera, n); const bent = W.glass && reel.head[H.lens] > 0.5, ms = i * 1000 / fps; if (stamp && bent) { if (!yazi) { yazi = doc.createElement('canvas'); yazi.width = cv.width; yazi.height = cv.height / 8; } const y = yazi.getContext('2d'); y.setTransform(1, 0, 0, 1, 0, 0); y.clearRect(0, 0, yazi.width, yazi.height); y.translate(0, yazi.height - cv.height); stamp(y, cv.width, cv.height, ms); } else stamp?.(g, cv.width, cv.height, ms); await W.frame(cv, i, bent, env.nightFactor || 0, stamp && bent ? yazi : null); spent += performance.now() - a; progress((i + 1) / N, left(i + 1)); }
        return Object.assign(await W.end(N), { w: cv.width, h: cv.height, ms: N / fps * 1000, fps });
      } finally {
        W?.close(); reel?.close(); undress?.(); for (const c of [cv, yazi]) if (c) c.width = c.height = 0; camera.position.copy(was.p); camera.quaternion.copy(was.q); camera.fov = was.fov; camera.aspect = was.aspect; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); P.pos.copy(was.pos); P.vel.copy(was.vel); P.yaw = was.yaw; view.time = was.time; view.zoom = was.zoom; world.setZoom?.(was.zoom || 1); env.setHour(was.hour, !was.flow); env.air?.(was.air, 0, true); busy = false; await G.hold(false);
      }
    },
  };
}
