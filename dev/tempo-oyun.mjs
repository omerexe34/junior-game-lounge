/**
 * Gerçek oyun, sanal telefon: derlenmiş oyun başsız tarayıcıda koşar ama saati, ekranının tazelemesi, ekran kartı ve işlemcisinin yavaşlığı dev/telefon.mjs'ten gelir.
 * Çizim komutları yutulur, her resim o telefonun süresini alır (yer, ısınma, gece, saat yöneticisi). Oyunun her görevi gerçekten koşar; süresi bu makinede ölçülüp telefonun yavaşlığıyla çarpılır.
 * Zaman sanal olduğu için sonuç makinenin yoğunluğundan etkilenmez, 90 ve 120 Hz de sınanır. İki açılış ölçülür: ilki hiçbir şey bilmeden, ikincisi öğrendikleriyle.
 *   node tools/play.mjs dev/tempo-oyun.mjs --size 844x390 --touch --dpr 1 --q 'auto&tempo=1' --url derlenmiş.html      (--url eski bir derleme de olabilir: aynı telefonda yan yana)
 *   env: TELEFON='Mali-G57 MC2,Adreno 610 (600)' HZ=60,90 SURE=60 (sürüş, sn) BASLIK=5 (başlıkta bekleme, sn) ACILIS=2 ISI=serin|sicak|isinir GECE=0..1 IZ=1 (netlik değişimleri, uzun görevler)
 */
import { build } from 'esbuild'; import { dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
import { PHONES, look } from './telefon.mjs';

/** Bu oyunun bir karesi bu makinede kaç ms sürer (dev/telefon.mjs PHONES.cpu bunun katıdır). Başka bir makinede: MAKINE=1.6 */
const HERE = +(process.env.MAKINE || 1.3);

/** Sayfada, oyundan önce koşar. */
function inPage({ createPhone, heat35 }, o) {
  const real = performance.now.bind(performance), rAF = requestAnimationFrame.bind(window), sT = setTimeout.bind(window), cT = clearTimeout.bind(window), cA = cancelAnimationFrame.bind(window), Channel = MessageChannel;
  let live = false, inside = false, t0 = 0, t1 = 0, base = 0, id = 1e9, titled = false, over = false, flip = false, pic = null, mp = 0.5, main = null, fb = null, dirty = false, direct = false, ring = []; const gone = new Set(), V = window.__v = { tasks: [], sizes: 0, notes: [], marks: {} };
  const settle = () => { if (!inside) return; inside = false; const ms = Math.max(0, t1 - t0); phone.spend(ms * o.slow); V.tasks.push([phone.now(), ms]); };
  const phone = V.phone = createPhone({ gpu: o.gpu, hz: o.hz, slack: 500 / o.hz, gov: o.gov, seed: o.seed, night: () => o.night, heat: o.heat === 'isinir' ? heat35 : () => (o.heat === 'sicak' ? 1.54 : 1), extra: () => (inside ? (real() - t0) * o.slow : 0),
    // Görevin sözleri (await) görevden sayılır: ardından beş kuşak söz daha beklenir, son biten an alınır
    exec(f) { inside = true; t0 = t1 = real(); try { f(); } catch (e) { sT(() => { throw e; }); } flush(); t1 = real(); let n = 0; const more = () => { flush(); t1 = real(); if (n++ < 5) queueMicrotask(more); }; queueMicrotask(more); } });
  const now = () => (live ? base + phone.now() : real()); performance.now = now;
  window.requestAnimationFrame = f => { if (!live) return rAF(f); ring.push([++id, f]); return id; }; window.cancelAnimationFrame = i => { if (i > 1e9) ring = ring.filter(r => r[0] !== i); else cA(i); };
  window.setTimeout = (f, ms = 0, ...a) => { if (!live || typeof f !== 'function') return sT(f, ms, ...a); const i = ++id; phone.after(ms, () => { if (!gone.delete(i)) f(...a); }); return i; }; window.clearTimeout = i => (i > 1e9 ? gone.add(i) : cT(i));
  window.setInterval = (f, ms, ...a) => { const i = ++id, go = () => window.setTimeout(() => { if (gone.delete(i)) return; f(...a); go(); }, ms); go(); return i; }; window.clearInterval = i => { if (i > 1e9) gone.add(i); };
  window.MessageChannel = function () { const make = () => ({ onmessage: null, other: null, postMessage(data) { const q = this.other, go = () => q.onmessage?.({ data }); if (live) phone.post(go); else sT(go); }, start() {}, close() {} }), a = make(), b = make(); a.other = b; b.other = a; this.port1 = a; this.port2 = b; };
  // Sanal saatin motoru: her sanal görev ayrı bir gerçek görevdir
  const tick = T => { const q = ring; ring = []; for (const [, f] of q) f(base + T); if (window.__game && !titled) { titled = true; title(); } };
  const it = phone.go(1e7, tick), line = new Channel(); line.port1.onmessage = () => { settle(); if (over) return; it.next(); line.port2.postMessage(0); };
  const start = () => { base = real(); live = true; line.port2.postMessage(0); };
  const mark = performance.mark.bind(performance); performance.mark = (n, x) => { if (n === 'jf:yukle 1' && !live) start(); return mark(n, x); };
  // Ekran kartı
  const every = () => { const P = window.__game?.pacer; return P?.every ?? (P ? 1000 / P.state.target : 1000 / 60); }, flush = () => { if (!dirty) return; dirty = false; if (!live) return; pic = phone.send(mp, { direct, every: every() }); phone.touch(); }, GL = WebGL2RenderingContext.prototype;
  const watch = proto => { const get = proto.getContext; proto.getContext = function (type, a) { const c = get.call(this, type, a); if (c && type === 'webgl2' && !main && (this.id === 'game' || this.tagName === undefined && a?.antialias !== undefined && a.depth)) { main = c; direct = this.id === 'game'; } return c; }; }; watch(HTMLCanvasElement.prototype); watch(OffscreenCanvas.prototype);
  const draw = gl => { if (gl === main && !fb) dirty = true; };
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) { const f = GL[n]; GL[n] = function (...a) { if (this !== main) return f.apply(this, a); draw(this); }; }
  const ext = GL.getExtension; GL.getExtension = function (n) { const x = ext.call(this, n), gl = this; if (x && n === 'WEBGL_multi_draw' && !x.__s) { x.__s = 1; for (const k of ['multiDrawElementsWEBGL', 'multiDrawArraysWEBGL', 'multiDrawElementsInstancedWEBGL', 'multiDrawArraysInstancedWEBGL']) x[k] = () => draw(gl); } return x; };
  const bind = GL.bindFramebuffer; GL.bindFramebuffer = function (t, f) { if (this === main && t !== 0x8CA8) fb = f; return bind.call(this, t, f); };
  const vp = GL.viewport; GL.viewport = function (x, y, w, h) { if (this === main && !fb && w * h > 4096) { mp = w * h / 1e6; return vp.call(this, 0, 0, 64, 64); } return vp.call(this, x, y, w, h); };
  const rp = GL.readPixels; GL.readPixels = function (...a) { if (this !== main || fb) return rp.apply(this, a); flush(); if (live) phone.drain(); };
  const fences = new WeakMap(), fs = GL.fenceSync, gs = GL.getSyncParameter; GL.fenceSync = function (...a) { const s = fs.apply(this, a); if (this === main && live) { flush(); fences.set(s, pic); } return s; }; GL.getSyncParameter = function (s, n) { const p = fences.get(s); return p ? (phone.done(p) ? 0x9119 : 0x9118) : gs.call(this, s, n); };
  const par = GL.getParameter; GL.getParameter = function (p) { return p === 0x9246 ? o.name : par.call(this, p); };
  const back = new WeakMap(), tr = OffscreenCanvas.prototype.transferToImageBitmap; OffscreenCanvas.prototype.transferToImageBitmap = function () { const b = tr.call(this); if (main && this === main.canvas) { flush(); back.set(b, pic); } return b; };
  const from = ImageBitmapRenderingContext.prototype.transferFromImageBitmap; ImageBitmapRenderingContext.prototype.transferFromImageBitmap = function (b) { if (back.get(b) && live) { phone.show(back.get(b)); phone.touch(); } return from.call(this, b); };
  const gi = CanvasRenderingContext2D.prototype.getImageData; CanvasRenderingContext2D.prototype.getImageData = function (...a) { const d = gi.apply(this, a); if (this.canvas.width === 8 && this.canvas.height === 8) d.data.fill(200); return d; }; // çizimler yutulduğu için resim boştur
  // Oyunun tuvali gerçekte 64 pikseldir: yazılım ekran kartı makineyi yormasın. Oyun kendi istediği boyu görür
  Object.defineProperty(window, 'devicePixelRatio', { get: () => o.dpr });
  for (const C of [HTMLCanvasElement, OffscreenCanvas]) for (const k of ['width', 'height']) { const d = Object.getOwnPropertyDescriptor(C.prototype, k); Object.defineProperty(C.prototype, k, { ...d, get() { return main && this === main.canvas ? V[k] ?? d.get.call(this) : d.get.call(this); }, set(v) { if (!main || this !== main.canvas) return d.set.call(this, v); V[k] = v; V.sizes++; d.set.call(this, 64); } }); }
  /** Başlık göründü: olaylar sanal saatle dizilir. */
  function title() {
    const g = window.__game, P = g.pacer, at = () => phone.now() / 1000, st = () => { const s = P.state; return { target: s.target, late: !!s.late, mp: s.mp ?? mp, top: s.top, F: s.F, B: s.B, k: s.k, gpu: s.gpu, cpu: s.cpu, detail: s.detail, why: s.why, parts: s.parts }; }, note = n => { V.marks[n] = at(); V.notes.push([n, st()]); };
    note('başlık'); V.log = []; let was = ''; const name = P.tick ? 'tick' : 'begin', f = P[name]; P[name] = (...a) => { const r = f(...a), s = P.state, q = `${s.target} ${(s.mp ?? mp).toFixed(2)} a${s.detail}`; if (q !== was) { was = q; V.log.push(`${at().toFixed(1)} ${q} ${s.why || ''}`); } return r; };
    phone.after(o.title * 1000, () => {
      note('oyna'); g.actions.play(); g.ui.close?.(); const read = g.input.update, from = at(); g.input.update = (...a) => { const s = read.apply(g.input, a), t = at() - from; return Object.assign(s, { steer: Math.sin(t * 0.5) * 0.4, pedal: true, brake: 0, jump: t % 4 > 3.4, pitch: 0, trick: null }); };
      phone.after(2000, () => { note('sürüş'); V.sizes0 = V.sizes; }); phone.after(2000 + o.ride * 1000, () => { note('son'); V.sizes -= V.sizes0; over = true; dispatchEvent(new Event('pagehide')); window.__bitti = true; });
    });
  }
}

export default async h => {
  const E = process.env, { page } = h, num = (n, d) => +(E[n] ?? d), list = (n, d) => (E[n] || d).split(',').map(s => s.trim()), pc = v => `%${(100 * v).toFixed(1)}`;
  const { outputFiles: [{ text }] } = await build({ stdin: { contents: `import * as T from './telefon.mjs'; (${inPage})(T, window.__telefon);`, resolveDir: dirname(fileURLToPath(import.meta.url)) }, bundle: true, write: false, format: 'iife', logLevel: 'error' });
  let first = true; for (const gpu of list('TELEFON', 'Mali-G57 MC2')) for (const hz of list('HZ', '60').map(Number)) {
    const spec = PHONES[gpu], o = { gpu, hz, name: `ANGLE (Virtual, ${gpu})`, slow: spec.cpu / HERE, gov: num('YONETICI', 0.85), seed: num('TOHUM', 5), heat: E.ISI || 'serin', night: num('GECE', 0), dpr: 2.75, title: num('BASLIK', 5), ride: num('SURE', 60) };
    if (!first) await page.evaluate(() => localStorage.clear()); await page.addInitScript(`window.__telefon = ${JSON.stringify(o)};`); if (first) await page.addInitScript(text); first = false; h.log(`== ${gpu}, ${hz} Hz, işlemci x${o.slow.toFixed(1)}, ${o.heat}${o.night ? ', gece' : ''}`);
    for (let run = 1; run <= num('ACILIS', 2); run++) {
      await h.load(); for (let i = 0; i < 1200 && !(await page.evaluate('window.__bitti')); i++) await new Promise(r => setTimeout(r, 300)); // sayfanın kendi zamanlayıcıları sanaldır: dışarıdan yoklanır
      const r = await page.evaluate(() => ({ pres: __v.phone.pres, tasks: __v.tasks, marks: __v.marks, notes: __v.notes, log: __v.log, sizes: __v.sizes })), M = r.marks, N = Object.fromEntries(r.notes), n1 = (v, k = 1) => (v ?? 0).toFixed(k);
      const part = (from, to) => { const a = look(r, { from, to }), t = r.pres.map(p => p.t).filter(t => t > from * 1000 && t < to * 1000), gap = Math.max(...t.slice(1).map((v, i) => v - t[i])); return `${(a.n / (to - from)).toFixed(1)} resim/sn, geç ${pc(a.late)}, çok geç ${pc(a.over)}, dalgalı sn ${a.uneven}/${Math.round(to - from)}, en uzun ${gap.toFixed(0)} ms, ${a.mp.toFixed(2)} mp, netlik sıçraması ${pc(a.jump)}, hız değişimi ${a.rates.length}`; };
      const s = N.başlık, e = N.son, long = r.tasks.filter(t => t[0] / 1000 > M.oyna && t[1] > 8), all = r.tasks.filter(t => t[0] / 1000 > M.sürüş).map(t => t[1]).sort((a, b) => a - b);
      h.log(`${run}. açılış: ${s.late ? 'devir' : 'doğrudan'}, ${n1(s.target, 0)}/sn ${n1(s.mp, 2)} mp` + (s.F ? `, F ${n1(s.F)} B ${n1(s.B)}, işlemci ${n1(s.cpu)}` : '')); h.log('   başlık  ' + part(M.başlık + 0.05, M.oyna)); h.log('   oyna    ' + part(M.oyna, M.sürüş)); h.log('   sürüş   ' + part(M.sürüş, M.son) + `, tuval yeniden ayrıldı ${r.sizes}`);
      h.log(`   sonunda ${n1(e.target, 0)}/sn ${n1(e.mp, 2)} mp, kart ${n1(e.gpu)} ms` + (e.cpu ? `, işlemci ${n1(e.cpu)} ms (${Object.values(e.parts).map(v => n1(v)).join(' + ')})` : '') + `, ayrıntı ${e.detail}; 8 ms'den uzun görev (bu makinede) ${long.length}: ${long.slice(0, 8).map(t => `${(t[0] / 1000 - M.oyna).toFixed(1)} sn ${t[1].toFixed(0)}`).join(', ')}`);
      if (E.IZ) h.log('   ' + r.log.join(' | ').slice(0, 2500));
    }
  }
};
