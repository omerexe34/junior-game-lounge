/**
 * Gerçek oyun, sanal ekran kartı: derlenmiş oyun başsız tarayıcıda koşar, çizim komutları yutulur, her resim dev/telefon.mjs'teki telefonun süresini alır (yer, ısınma, saat yöneticisi dahil).
 * İşlemci tarayıcının kendi kısıcısıyla yavaşlatılır. İki açılış ölçülür: ilki hiçbir şey bilmeden, ikincisi öğrendikleriyle.
 *   TELEFON='Mali-G57 MC2' KISMA=4 node tools/play.mjs dev/tempo-oyun.mjs --size 844x390 --touch --dpr 1 --q 'auto&tempo=1' --url derlenmiş.html
 *   env: SURE=25 (sn, bir sürüş) SICAK=0 (0..1, başlangıç ısınması) ACILIS=2 IZ=1 (değişimler tek tek)
 */
import { PHONES } from './telefon.mjs';
const E = process.env, NAME = E.TELEFON || 'Mali-G57 MC2', RATE = +(E.KISMA || 4), SEC = +(E.SURE || 25), HOT = +(E.SICAK || 0), RUNS = +(E.ACILIS || 2);

/** Sayfada, oyundan önce koşar. */
function virtualGpu({ F, B, name, hot, dpr }) {
  Object.defineProperty(window, 'devicePixelRatio', { get: () => dpr });
  const V = window.__v = { F, B, k: 1 + 0.54 * hot, freq: 1, free: 0, busy: 0, winAt: 0, mp: 0.5, dirty: false, pres: [], raf: 0, P: 1000 / 60, live: false, draws: 0, sizes: 0 }, GL = WebGL2RenderingContext.prototype, now = () => performance.now(); let main = null, fb = null;
  const watch = proto => { const real = proto.getContext; proto.getContext = function (type, o) { const c = real.call(this, type, o); if (c && type === 'webgl2' && !main && (this.id === 'game' || this.tagName === undefined && o?.antialias !== undefined && o.depth)) main = c; return c; }; }; watch(HTMLCanvasElement.prototype); watch(OffscreenCanvas.prototype);
  // Yer: 9 saniyede bir başka bir semt; saat yöneticisi dolu geçen süreyi %85'te tutar
  const place = t => 1 + 0.25 * Math.sin(t / 9000 * 6.28 / 2.7) * Math.sin(t / 5100), govern = t => { while (V.winAt + 100 < t) { const use = Math.min(1, V.busy / 100), want = Math.min(1, Math.max(0.35, V.freq * use / 0.85)); V.freq += (want - V.freq) * (want > V.freq ? 0.8 : 0.3); V.busy = Math.max(0, V.busy - 100); V.winAt += 100; } };
  const submit = () => { if (!V.dirty) return null; V.dirty = false; const t = now(); govern(t); const ms = (V.F + V.B * V.mp) * V.k * place(t) * (0.95 + Math.random() * 0.1) / V.freq, start = Math.max(t + 0.5, V.free); V.free = start + ms; V.busy += ms; V.draws++; return V.free; };
  const present = (id, done) => { if (V.live) V.pres.push({ id, done, at: V.raf, mp: V.mp }); };
  let direct = 0; const draw = gl => { if (gl === main && !fb && !V.dirty) { V.dirty = true; if (main.canvas.id === 'game') direct = 1; } };
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) { const real = GL[n]; GL[n] = function (...a) { if (this !== main) return real.apply(this, a); draw(this); }; }
  const ext = GL.getExtension; GL.getExtension = function (n) { const x = ext.call(this, n), gl = this; if (x && n === 'WEBGL_multi_draw' && !x.__s) { x.__s = 1; for (const k of ['multiDrawElementsWEBGL', 'multiDrawArraysWEBGL', 'multiDrawElementsInstancedWEBGL', 'multiDrawArraysInstancedWEBGL']) x[k] = () => draw(gl); } return x; };
  const bind = GL.bindFramebuffer; GL.bindFramebuffer = function (t, f) { if (this === main && t !== 0x8CA8) fb = f; return bind.call(this, t, f); };
  const vp = GL.viewport; GL.viewport = function (x, y, w, h) { if (this === main && !fb && w * h > 4096) { V.mp = w * h / 1e6; return vp.call(this, 0, 0, 64, 64); } return vp.call(this, x, y, w, h); };
  const rp = GL.readPixels; GL.readPixels = function (...a) { if (this !== main || fb) return rp.apply(this, a); submit(); while (now() < V.free); };
  const fences = new WeakMap(), fs = GL.fenceSync, gs = GL.getSyncParameter; GL.fenceSync = function (...a) { const s = fs.apply(this, a); if (this === main) { submit(); fences.set(s, V.free + 1); } return s; }; GL.getSyncParameter = function (s, n) { const t = fences.get(s); return t == null ? gs.call(this, s, n) : now() >= t ? this.SIGNALED : this.UNSIGNALED; };
  const par = GL.getParameter; GL.getParameter = function (p) { return p === 0x9246 ? name : par.call(this, p); };
  const tr = OffscreenCanvas.prototype.transferToImageBitmap, back = new WeakMap(); OffscreenCanvas.prototype.transferToImageBitmap = function () { const b = tr.call(this); if (main && this === main.canvas) back.set(b, submit() ?? V.free); return b; };
  const from = ImageBitmapRenderingContext.prototype.transferFromImageBitmap; ImageBitmapRenderingContext.prototype.transferFromImageBitmap = function (b) { if (back.has(b)) present('d', back.get(b)); return from.call(this, b); };
  const gi = CanvasRenderingContext2D.prototype.getImageData; CanvasRenderingContext2D.prototype.getImageData = function (...a) { const d = gi.apply(this, a); if (this.canvas.width === 8 && this.canvas.height === 8) d.data.fill(200); return d; }; // çizimler yutulduğu için resim boştur
  // Oyunun tuvali gerçekte 64 pikseldir: yazılım ekran kartının birleştirme süresi işlemci ölçüsüne karışmasın. Oyun kendi istediği boyu görür
  for (const C of [HTMLCanvasElement, OffscreenCanvas]) for (const k of ['width', 'height']) { const d = Object.getOwnPropertyDescriptor(C.prototype, k); Object.defineProperty(C.prototype, k, { ...d, get() { return main && this === main.canvas ? V[k] ?? d.get.call(this) : d.get.call(this); }, set(v) { if (!main || this !== main.canvas) return d.set.call(this, v); if (k === 'width' && V.live) V.sizes++; V[k] = v; if (d.get.call(this) !== 64) d.set.call(this, 64); } }); }
  // Ekran kartında iki resim beklerken geri çağrı gelmez (Chromium'un geri basıncı)
  const real = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => { const go = t => { if (V.live && V.free - now() > V.P * 1.05) return void real(go); V.raf = t; f(t); if (direct) { direct = 0; const e = submit() ?? V.free; present('y', e); } }; return real(go); };
  const mark = performance.mark.bind(performance); performance.mark = (n, o) => { if (n === 'jf:yukle 1') window.__yavasla?.(); return mark(n, o); };
}

/** Resimlerin ekrana çıkış anları: iş bitip birleştirildikten sonraki ilk tazeleme, bir tazelemede en çok bir resim. */
function times(pres, P) { let last = -1e9; return pres.map(q => { const k = Math.max(q.at + P, Math.ceil((q.done + 1.2 - q.at) / P - 1e-6) * P + q.at); last = Math.max(last + P, k); return last; }); }
function grade(pres, P, every) {
  const t = times(pres, P), iv = []; for (let i = 1; i < t.length; i++) iv.push((t[i] - t[i - 1]) / every); const sec = new Map(); for (let i = 0; i < iv.length; i++) { const s = Math.floor((t[i + 1] - t[0]) / 1000); if (Math.abs(iv[i] - 1) > 0.2) sec.set(s, (sec.get(s) || 0) + 1); }
  const pc = v => (100 * v).toFixed(1), n = Math.max(1, iv.length); return `kare ${iv.length} (${(1000 * iv.length / (t[t.length - 1] - t[0])).toFixed(1)}/sn)  geç %${pc(iv.filter(v => v > 1.2).length / n)}  çok geç %${pc(iv.filter(v => v > 1.5).length / n)}  dalgalı sn ${[...sec.values()].filter(v => v > 1).length}/${Math.round((t[t.length - 1] - t[0]) / 1000)}  en uzun ${(Math.max(...iv) * every).toFixed(0)} ms`;
}

export default async h => {
  const { page } = h, spec = PHONES[NAME], cdp = await page.context().newCDPSession(page), slow = rate => cdp.send('Emulation.setCPUThrottlingRate', { rate });
  await page.exposeFunction('__yavasla', () => slow(RATE)); await page.addInitScript(virtualGpu, { F: spec.F, B: spec.B, name: `ANGLE (Virtual, ${NAME})`, hot: HOT, dpr: 2.75 });
  h.log(`${NAME}, işlemci /${RATE}, sıcaklık ${HOT}`);
  for (let run = 1; run <= RUNS; run++) {
    await slow(1); await h.load(); const st = () => page.evaluate(() => { const s = __game.pacer.state; return `${s.target}/sn ${s.mp.toFixed(2)} mp (en çok ${s.top.toFixed(2)}) F ${s.F.toFixed(1)} B ${s.B.toFixed(1)} k ${s.k.toFixed(2)} kart ${s.gpu.toFixed(1)} işlemci ${s.cpu.toFixed(1)} (${Object.values(s.parts).map(v => v.toFixed(1)).join('+')}) yer ${s.when} bekletme ${s.hold} ayrıntı ${s.detail} neden: ${s.why}`; });
    h.log(`-- ${run}. açılış: ${await page.evaluate(() => (__game.stage.late ? 'devir' : 'doğrudan'))}, ${await st()}`);
    await page.evaluate(() => { const g = __game, P = g.pacer; window.__e = []; window.__orn = []; let was = ''; const tick = P.tick; P.tick = (...a) => { const k = tick(...a), s = P.state, q = `${s.target} ${s.mp.toFixed(2)} a${s.detail} b${s.hold} y${s.when}`; if (q !== was) { was = q; __e.push(((performance.now() - __t0) / 1000).toFixed(1) + ' ' + q + ' ' + s.why); } return k; }; window.__t0 = performance.now(); __v.live = true; });
    await page.waitForTimeout(4000); const title = await page.evaluate(() => __v.pres.splice(0)); if (title.length > 30) h.log('   başlık  ' + grade(title, 1000 / 60, await page.evaluate(() => __game.pacer.every)));
    await page.evaluate(() => { __game.actions.play(); __game.ui.close(); const g = __game, read = g.input.update, t0 = performance.now(); g.input.update = (...a) => { const s = read.apply(g.input, a), t = (performance.now() - t0) / 1000; return Object.assign(s, { steer: Math.sin(t * 0.5) * 0.4, pedal: true, brake: 0, jump: t % 4 > 3.4, pitch: 0, trick: null }); }; });
    await page.waitForTimeout(2000); await page.evaluate(() => { __v.pres.length = 0; __v.sizes = 0; }); await page.waitForTimeout(SEC * 1000);
    const r = await page.evaluate(() => ({ pres: __v.pres.splice(0), e: __e, every: __game.pacer.every, sizes: __v.sizes })); h.log('   sürüş   ' + grade(r.pres, 1000 / 60, r.every) + `  tuval yeniden ayrıldı ${r.sizes}`); h.log('   ' + await st());
    if (E.ORNEK) { const o = await page.evaluate(() => ({ o: window.__orn || [], t: __t0 })); let k = -1; for (const q of o.o) { const sn = Math.floor((q[0] - o.t) / 500); if (sn === k) continue; k = sn; h.log('   örnek ' + ((q[0] - o.t) / 1000).toFixed(1) + ' sn: üst ' + q[1].toFixed(1) + ' alt ' + q[2].toFixed(1) + ' m ' + q[3].toFixed(1) + ' lead ' + q[4].toFixed(1) + ' sınır ' + q[5].toFixed(1) + ' mp ' + q[6].toFixed(2)); if (sn > 40) break; } }
    if (E.IZ) h.log('   ' + r.e.join(' | ').slice(0, 1800)); await page.evaluate(() => dispatchEvent(new Event('pagehide')));
  }
};
