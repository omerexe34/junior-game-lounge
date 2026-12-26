/**
 * Gerçek oyun, sanal telefon: derlenmiş oyun başsız tarayıcıda koşar ama saati, ekranının tazelemesi, ekran kartı ve işlemcisinin yavaşlığı dev/telefon.mjs'ten gelir.
 * Çizim komutları yutulur, her resim o telefonun süresini alır (yer, ısınma, gece, saat yöneticisi). Oyunun her görevi gerçekten koşar; süresi bu makinede ölçülüp telefonun yavaşlığıyla çarpılır.
 * Zaman sanal olduğu için sonuç makinenin yoğunluğundan etkilenmez, 90 ve 120 Hz de sınanır. İki açılış ölçülür: ilki hiçbir şey bilmeden, ikincisi öğrendikleriyle.
 *   node tools/play.mjs dev/tempo-oyun.mjs --size 844x390 --touch --dpr 1 --q 'auto&tempo=1' --url derlenmiş.html      (--url eski bir derleme de olabilir: aynı telefonda yan yana)
 *   env: PROFIL=40 (telefonda bu kadar ms'den uzun görevlerin içi, SATIR=5 işlev, ZINCIR=1 çağrı zinciriyle; küçültülmemiş derlemeyle okunur) TELEFON='Mali-G57 MC2,Adreno 610 (600)' HZ=60,90 SURE=60 (sürüş, sn) BASLIK=5 (başlıkta bekleme, sn) OTURUM=1 (on dakikalık oturum: takılan adımlar, kurulan programlar, çöp toplama) TEKRAR=1 (Oyna, başlığa dön, yeniden Oyna: ilk kullanımın payı) ACILIS=2 ISI=serin|sicak|isinir GECE=0..1 YAVAS=6 (işlemcinin yavaşlığı) IZ=1 (netlik değişimleri, uzun görevler)
 */
import { build } from 'esbuild'; import { dirname, resolve } from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
import { PHONES, look } from './telefon.mjs';
import { line, profile } from './profil.mjs';

/** Bu oyunun bir karesi bu makinede kaç ms sürer (dev/telefon.mjs PHONES.cpu bunun katıdır). Başka bir makinede: MAKINE=1.6 */
const HERE = +(process.env.MAKINE || 1.3);

/** Sayfada, oyundan önce koşar. */
function inPage({ createPhone, heat35 }, o) {
  const real = performance.now.bind(performance), rAF = requestAnimationFrame.bind(window), sT = setTimeout.bind(window), cT = clearTimeout.bind(window), cA = cancelAnimationFrame.bind(window), Channel = MessageChannel;
  let live = false, inside = false, t0 = 0, t1 = 0, base = 0, id = 1e9, titled = false, over = false, flip = false, pic = null, mp = 0.5, main = null, fb = null, dirty = null, direct = false, ring = [], hot = false, isi = 0; const gone = new Set(), V = window.__v = { tasks: [], sizes: 0, notes: [], marks: {} };
  const settle = () => { if (!inside) return; inside = false; const ms = Math.max(0, t1 - t0); phone.spend(ms * o.slow); V.tasks.push([phone.now(), ms, t0]); }; V.real = real;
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
  let rested = real(); const it = phone.go(1e7, tick), line = new Channel(); line.port1.onmessage = () => { settle(); if (over) return; it.next(); if (real() - rested > 100) sT(() => { rested = real(); line.port2.postMessage(0); }, 10); else line.port2.postMessage(0); }; // arada soluk: çekirdek, işlemciyi hiç bırakmayan öncelikli süreci saniyede 50 ms durdurur (chrt)
  const start = () => { base = real(); live = true; line.port2.postMessage(0); };
  const mark = performance.mark.bind(performance); performance.mark = (n, x) => { if (n === 'jf:yukle 1' && !live) start(); return mark(n, x); };
  // Ekran kartı
  const every = () => { const P = window.__game?.pacer; return P?.every ?? (P ? 1000 / P.state.target : 1000 / 60); }, flush = () => { if (!dirty) return; const [size, own] = dirty; dirty = null; if (!live) return; pic = phone.send(size, { direct, every: every(), own }); phone.touch(); }, GL = WebGL2RenderingContext.prototype;
  const watch = proto => { const get = proto.getContext; proto.getContext = function (type, a) { const c = get.call(this, type, a); if (c && type === 'webgl2' && !main && (this.id === 'game' || this.tagName === undefined && a?.antialias !== undefined && a.depth)) { main = c; direct = this.id === 'game'; } return c; }; }; watch(HTMLCanvasElement.prototype); watch(OffscreenCanvas.prototype);
  const draw = gl => { if (gl === main && !fb) dirty ||= [mp, hot ? isi * phone.spec.B * 0.0035 : 0]; }, clear = GL.clear; GL.clear = function (b) { if (this === main && !fb) flush(); return clear.call(this, b); }; // her kare silerek başlar: aynı görevde art arda çizilenler (açılış ölçüsü) ayrı resimdir
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) { const f = GL[n]; GL[n] = function (...a) { if (this !== main) return f.apply(this, a); draw(this); }; }
  const ext = GL.getExtension; GL.getExtension = function (n) { const x = ext.call(this, n), gl = this; if (x && n === 'WEBGL_multi_draw' && !x.__s) { x.__s = 1; for (const k of ['multiDrawElementsWEBGL', 'multiDrawArraysWEBGL', 'multiDrawElementsInstancedWEBGL', 'multiDrawArraysInstancedWEBGL']) x[k] = () => draw(gl); } return x; };
  const bind = GL.bindFramebuffer; GL.bindFramebuffer = function (t, f) { if (this === main && t !== 0x8CA8) fb = f; return bind.call(this, t, f); };
  const vp = GL.viewport; GL.viewport = function (x, y, w, h) { if (this === main && !fb && w * h > 4096) { mp = w * h / 1e6; hot = w === 256 && h === 256; return vp.call(this, 0, 0, 64, 64); } return vp.call(this, x, y, w, h); };
  const rp = GL.readPixels; GL.readPixels = function (...a) { if (this !== main || fb) return rp.apply(this, a); flush(); if (live) phone.drain(); };
  const fences = new WeakMap(), fs = GL.fenceSync, gs = GL.getSyncParameter; GL.fenceSync = function (...a) { const s = fs.apply(this, a); if (this === main && live) { flush(); fences.set(s, pic); } return s; }; GL.getSyncParameter = function (s, n) { const p = fences.get(s); return p ? (phone.done(p) ? 0x9119 : 0x9118) : gs.call(this, s, n); };
  // Açılıştaki ısıtma işi (src/core/bench.js createHeater): süresi tur sayısıyla orantılıdır
  const link = GL.linkProgram; V.linked = []; GL.linkProgram = function (p) { if (titled) V.linked.push([Math.round(phone.now() / 100) / 10, V.steps?.[V.steps.length - 1]?.[0] || 'başlık']); return link.call(this, p); };
  const heat = new WeakSet(), ul = GL.getUniformLocation, u1 = GL.uniform1f; GL.getUniformLocation = function (p, n) { const l = ul.call(this, p, n); if (l && n === 'isi') heat.add(l); return l; }; GL.uniform1f = function (l, v) { if (l && heat.has(l)) isi = v; return u1.call(this, l, v); };
  const par = GL.getParameter; GL.getParameter = function (p) { return p === 0x9246 ? o.name : par.call(this, p); };
  // Devir: bu makinede birleştirme yazılımla yapıldığından tarayıcı resmi geri okur ve bekler; telefonda beklemez. Yerine küçük bir resim ve telefonun payı (bu makineye göre 0,1 ms) konur
  const back = new WeakMap(), tr = OffscreenCanvas.prototype.transferToImageBitmap; let tiny = null; OffscreenCanvas.prototype.transferToImageBitmap = function () { if (!main || this !== main.canvas) return tr.call(this); if (!tiny) { tiny = new OffscreenCanvas(1, 1); tiny.getContext('2d'); } const b = tr.call(tiny), t = real(); flush(); back.set(b, pic); while (real() - t < 0.1); return b; };
  const from = ImageBitmapRenderingContext.prototype.transferFromImageBitmap; ImageBitmapRenderingContext.prototype.transferFromImageBitmap = function (b) { if (back.get(b) && live) { phone.show(back.get(b)); phone.touch(); } return from.call(this, b); };
  const gi = CanvasRenderingContext2D.prototype.getImageData; CanvasRenderingContext2D.prototype.getImageData = function (...a) { const d = gi.apply(this, a); if (this.canvas.width === 8 && this.canvas.height === 8) d.data.fill(200); return d; }; // çizimler yutulduğu için resim boştur
  // Oyunun tuvali gerçekte 64 pikseldir: yazılım ekran kartı makineyi yormasın. Oyun kendi istediği boyu görür
  Object.defineProperty(window, 'devicePixelRatio', { get: () => o.dpr });
  for (const C of [HTMLCanvasElement, OffscreenCanvas]) for (const k of ['width', 'height']) { const d = Object.getOwnPropertyDescriptor(C.prototype, k); Object.defineProperty(C.prototype, k, { ...d, get() { return main && this === main.canvas ? V[k] ?? d.get.call(this) : d.get.call(this); }, set(v) { if (!main || this !== main.canvas) return d.set.call(this, v); V[k] = v; V.sizes++; d.set.call(this, 64); } }); }
  /** Başlık göründü: olaylar sanal saatle dizilir. */
  function title() {
    const g = window.__game, P = g.pacer, at = () => phone.now() / 1000, st = () => { const s = P.state; return { target: s.target, late: !!s.late, mp: s.mp ?? mp, top: s.top, F: s.F, B: s.B, k: s.k, gpu: s.gpu, cpu: s.cpu, detail: s.detail, why: s.why, parts: s.parts }; }, note = n => { V.marks[n] = at(); V.notes.push([n, st()]); };
    note('başlık'); V.log = []; let was = ''; const name = P.tick ? 'tick' : 'begin', f = P[name]; P[name] = (...a) => { const r = f(...a), s = P.state, q = `${s.target} ${(s.mp ?? mp).toFixed(2)} a${s.detail}`; if (q !== was) { was = q; V.log.push(`${at().toFixed(1)} ${q} ${s.why || ''}`); } return r; };
    if (o.session) return void session(g, at, note);
    if (o.again) phone.after(o.title * 1000, () => { g.actions.play(); g.ui.close?.(); phone.after(2500, () => g.actions.title()); });
    phone.after(o.title * (o.again ? 2 : 1) * 1000 + (o.again ? 3000 : 0), () => {
      note('oyna'); g.actions.play(); g.ui.close?.(); const read = g.input.update, from = at(); g.input.update = (...a) => { const s = read.apply(g.input, a), t = at() - from; return Object.assign(s, { steer: Math.sin(t * 0.5) * 0.4, pedal: true, brake: 0, jump: t % 4 > 3.4, pitch: 0, trick: null }); };
      phone.after(2000, () => { note('sürüş'); V.sizes0 = V.sizes; }); phone.after(2000 + o.ride * 1000, () => { note('son'); V.sizes -= V.sizes0; over = true; dispatchEvent(new Event('pagehide')); window.__bitti = true; });
    });
  }

  /** On dakikalık oturum: hat, final, kart, yukarı çık, kaza, ekranlar, dağ, garaj, dükkânda üç alışveriş, gece. V.steps: [adım, başladığı an (sn)]. */
  async function session(g, at, note) {
    const W = g.world, P = g.P, S = V.steps = [], wait = s => new Promise(r => phone.after(s * 1000, r)), say = n => S.push([n, at()]), read = g.input.update; let drive = null, sim = 0;
    const rest = { pitch: 0, moveY: 0, brake: 0, press: false, manual: false, trick: null, run: false, jump: false, pedal: true, steer: 0 }; g.input.update = (...a) => { const q = read.apply(g.input, a); sim = at(); return drive ? Object.assign(g.input.state, rest, drive()) : q; };
    const follow = () => { const w = g.hud.way || g.hud.objective, a = w?.x == null ? 0 : Math.atan2(w.x - P.pos.x, w.z - P.pos.z) - P.yaw; return { steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(a), Math.cos(a)) * 2.2)), jump: sim % 5 > 4.6 }; }, weave = () => ({ steer: Math.sin(sim * 0.5) * 0.4, jump: sim % 4 > 3.4 });
    const tap = q => { const e = [...document.querySelectorAll(q)].find(x => x.offsetParent); if (e) e.click(); return !!e; }, close = async () => { for (let k = 0; k < 5 && g.ui.screen; k++) { if (g.ui.screen === 'pause' || !g.ui.back) g.ui.close(); else g.ui.back(); await wait(0.4); } };
    await wait(4); note('oyna'); say('Oyna'); drive = follow; g.actions.play(); await wait(1); say('ilk hat'); for (let k = 0; k < 110 && g.ui.screen !== 'kart'; k++) { if (g.missions.due) { if (S[S.length - 1][0] !== 'final') say('final'); } await wait(1); }
    say('kart'); await wait(4); say('yukarı çık'); if (!tap('.kyukari')) { await close(); g.actions.lift(); } await wait(1.5); say('ikinci hat'); await wait(45);
    say('kaza'); g.ph.crash('Deneme', 9); await wait(3.5); drive = weave; await wait(10);
    for (const [n, name] of [['map', 'harita'], ['missions', 'görevler'], ['settings', 'ayarlar']]) { say(name); g.ui.open(n); await wait(3); if (n !== 'map') tap('.tabs button:nth-child(2), .tab:nth-child(2)'); await wait(1); say(name + ' kapandı'); await close(); await wait(3); }
    say('dağa çıkış'); g.bus.emit('goto', { ...W.places.summit, yaw: 0 }); await wait(2); const id = W.races[W.races.length - 1].id; say('dağ'); g.actions.startMission(id); drive = follow; await wait(75);
    await close(); say('kasabaya dönüş'); if (g.missions.active) g.missions.abort(); g.bus.emit('goto', { ...W.spawn }); drive = weave; await wait(12);
    say('garaj'); drive = null; g.ui.open('garage'); await wait(12); say('garaj kapandı'); await close(); await wait(4);
    say('dükkân'); g.store.data.money += 90000; g.store.data.level = Math.max(g.store.data.level, 20); g.ui.open('shop'); for (let k = 0; k < 40 && !(g.showroom && !g.showroom.busy); k++) await wait(0.5); await wait(2);
    const tabs = () => [...document.querySelectorAll('.shop:not([hidden]) .gtab')]; for (let i = 0; i < 3; i++) { say('alışveriş ' + (i + 1)); tabs()[i]?.click(); await wait(1.5); const L = [...document.querySelectorAll('.shop:not([hidden]) .card')]; L[Math.min(L.length - 1, 2)]?.click(); await wait(2.5); V.bought = (V.bought || 0) + (tap('.buy .big') ? 1 : 0); await wait(3); }
    say('dükkân kapandı'); await close(); drive = weave; await wait(12); say('gece'); g.store.setting('hour', 21.5); await wait(60); say('gece hattı'); await close(); drive = follow; g.actions.lift(); await wait(5); while (at() < V.marks.oyna + 600) { await wait(5); if (g.ui.screen === 'kart') { say('kart 2'); await wait(3); if (!tap('.kyukari')) { await close(); g.actions.lift(); } say('gece hattı'); } }
    note('sürüş'); note('son'); over = true; dispatchEvent(new Event('pagehide')); window.__bitti = true;
  }
}

export default async h => {
  const E = process.env, A = process.argv, arg = n => A[A.indexOf('--' + n) + 1], num = (n, d) => +(E[n] ?? d), list = (n, d) => (E[n] || d).split(',').map(s => s.trim()), pc = v => `%${(100 * v).toFixed(1)}`, n1 = (v, k = 1) => (v ?? 0).toFixed(k);
  const { outputFiles: [{ text }] } = await build({ stdin: { contents: `import * as T from './telefon.mjs'; (${inPage})(T, window.__telefon);`, resolveDir: dirname(fileURLToPath(import.meta.url)) }, bundle: true, write: false, format: 'iife', logLevel: 'error' });
  h.log('telefon, ekran, açılış: yol, ilk karar | başlık geç | ilk 2 sn geç | sürüş: resim/sn, geç, çok geç, dalgalı saniye, en uzun ara, netlik (son), çeyrek saniyede netlik değişimi, hız değişimi | işlemci (oyun + çizim + sayfa) | bu makinede 8 ms\'den uzun görev');
  for (const gpu of list('TELEFON', 'Mali-G57 MC2')) for (const hz of list('HZ', '60').map(Number)) {
    const spec = PHONES[gpu], page = await h.page.context().newPage(), o = { gpu, hz, name: `ANGLE (Virtual, ${gpu})`, slow: num('YAVAS', spec.cpu / HERE), gov: num('YONETICI', 0.85), seed: num('TOHUM', 5), heat: E.ISI || 'serin', night: num('GECE', 0), dpr: 2.75, title: num('BASLIK', 5), again: num('TEKRAR', 0), session: num('OTURUM', 0), ride: num('SURE', 60) };
    page.on('pageerror', e => h.log('[HATA]', e.message)); if (E.KONUS) page.on('console', m => h.log('   >', m.text().slice(0, 200))); await page.addInitScript(`window.__telefon = ${JSON.stringify(o)};`); await page.addInitScript(text);
    for (let run = 1; run <= num('ACILIS', 2); run++) {
      await page.goto(pathToFileURL(resolve(arg('url'))).href + '?q=' + arg('q')); if (run === 1) { await page.evaluate(() => localStorage.clear()); await page.reload(); } const prof = E.PROFIL ? await profile(page) : null;
      for (let i = 0; i < 2400 && !(await page.evaluate('window.__bitti')); i++) await new Promise(r => setTimeout(r, 300)); // sayfanın kendi zamanlayıcıları sanaldır: dışarıdan yoklanır
      const r = await page.evaluate(() => ({ pres: __v.phone.pres, tasks: __v.tasks, marks: __v.marks, notes: __v.notes, log: __v.log, sizes: __v.sizes, iz: __v.phone.iz, steps: __v.steps, linked: __v.linked, bought: __v.bought, box: window.__game.kutu?.doc })), M = r.marks, N = Object.fromEntries(r.notes), s = N.başlık, e = N.son, part = (from, to) => look(r, { from, to }), a = part(M.sürüş, M.son), t = r.pres.map(p => p.t).filter(v => v > M.sürüş * 1000);
      if (o.session) { // adım adım: 100 ms'den uzun donmalar (telefonda), 8 ms'den uzun işler (burada)
        const S = r.steps.map((q, i) => ({ name: q[0], from: q[1] * 1000, to: (r.steps[i + 1]?.[1] ?? M.son) * 1000 })), P = r.pres.map(p => p.t), T = r.tasks.filter(q => q[0] / 1000 > M.oyna); let froze = 0;
        h.log(`${gpu} ${hz} Hz, işlemci x${o.slow.toFixed(1)}, ${((M.son - M.oyna) / 60).toFixed(1)} dakika, ${r.bought} alışveriş. Başlıktan sonra kurulan program: ${r.linked.length}${r.linked.length ? ' ' + JSON.stringify(r.linked.slice(0, 12)) : ''}; tuval ${r.sizes} kez ayrıldı`);
        for (const q of S) { const L = T.filter(k => k[0] >= q.from && k[0] < q.to).map(k => k[1]), big = L.filter(v => v > 8), ice = L.filter(v => v * o.slow > 100), t = P.filter(v => v >= q.from && v < q.to), gap = Math.max(0, ...t.slice(1).map((v, i) => v - t[i])); froze += ice.length; h.log(`  ${q.name.padEnd(18)} ${((q.to - q.from) / 1000).toFixed(0).padStart(4)} sn  en uzun iş ${(Math.max(0, ...L) * o.slow).toFixed(0).padStart(4)} ms (burada ${Math.max(0, ...L).toFixed(1)})  8 ms'den uzun ${String(big.length).padStart(2)}  donma ${ice.length}  resim arası en çok ${gap.toFixed(0)} ms`); }
        h.log(`  toplam donma (100 ms üstü): ${froze}`); if (prof) { const list = T.filter(k => k[1] * o.slow > +E.PROFIL).sort((a, b) => b[1] - a[1]).slice(0, 30).map(([t, ms, from]) => ({ t, ms, from, to: from + ms })); for (const q of await prof.stop(list)) h.log(`   ${S.find(k => q.t >= k.from && q.t < k.to)?.name} ${(q.t / 1000 - M.oyna).toFixed(1)} sn: ${(q.ms * o.slow).toFixed(0)} ms (burada ${q.ms.toFixed(1)}): ${line(q, +(E.SATIR || 5), E.ZINCIR ? 'chains' : 'inside')}`); }
        if (E.KUTU) h.log(JSON.stringify(r.box).slice(0, +E.KUTU)); continue;
      }
      const long = r.tasks.filter(q => q[0] / 1000 > M.oyna && q[1] > 8), gap = Math.max(...t.slice(1).map((v, i) => v - t[i]));
      h.log(`${gpu.padEnd(17)}${String(hz).padStart(4)} ${run}: ${s.late ? 'devir   ' : 'doğrudan'} ${n1(s.target, 0)}/sn ${n1(s.mp, 2)}${s.F ? ` (F ${n1(s.F)} B ${n1(s.B)} işlemci ${n1(s.cpu)})` : ''} | ${pc(part(M.başlık + 0.05, M.oyna).late)} | ${pc(part(M.oyna, M.sürüş).late)} | ${(a.n / (M.son - M.sürüş)).toFixed(1)}/sn ${pc(a.late)} ${pc(a.over)} ${a.uneven}/${Math.round(M.son - M.sürüş)} sn ${gap.toFixed(0)} ms ${a.mp.toFixed(2)} (${n1(e.mp, 2)}) ${pc(a.jump)} ${a.rates.length} | ${n1(e.cpu)}${e.parts ? ` (${Object.values(e.parts).map(v => n1(v)).join(' + ')})` : ''} | ${long.length}${r.sizes ? ` | TUVAL ${r.sizes} KEZ AYRILDI` : ''}`);
      if (E.IZ) h.log('   ' + r.log.join(' | ').slice(0, 2500), '\n   uzun: ' + long.slice(0, 12).map(q => `${(q[0] / 1000 - M.oyna).toFixed(1)} sn ${q[1].toFixed(0)}`).join(', '));
      if (E.GEC) { // geç resimler: çizim, ekran kartı, gösterme, birleştirme anları (resmin gösterildiği tazelemeye göre ms) ve o sıradaki görevler
        const Z = new Map(r.iz.map(q => [q.id, q])), rows = []; for (let i = 1; i < r.pres.length; i++) { const a = r.pres[i - 1], b = r.pres[i], q = Z.get(b.id), w = Z.get(a.id); if (b.t / 1000 < (E.BAS ? M.başlık : M.oyna) || b.t / 1000 > M.son || b.t - a.t < 1.2 * b.every || !q || !w) continue; const T = q.show, v = x => (x - T).toFixed(0);
          rows.push(`${(b.t / 1000 - (E.BAS ? M.başlık : M.oyna)).toFixed(2)} ara ${(b.t - a.t).toFixed(0)} | bu: çizildi ${v(q.at)} kart ${q.ms?.toFixed(0)}/${q.f?.toFixed(2)} bitti ${v(q.end)} birleşti ${v(q.comp)} göründü ${v(b.t)} | önceki: çizildi ${v(w.at)} bitti ${v(w.end)} gösterildi ${v(w.show)} birleşti ${v(w.comp)} göründü ${v(a.t)} | görevler ${r.tasks.filter(k => k[0] > T - 45 && k[0] < T + 20).map(k => `${v(k[0])}:${(k[1] * o.slow).toFixed(0)}`).join(' ')}`); }
        h.log('   ' + rows.slice(0, +E.GEC).join('\n   ')); }
      if (prof) { // uzun görevlerin içi
        const zero = E.BAS ? M.başlık : M.oyna, list = r.tasks.filter(k => k[1] * o.slow > +E.PROFIL && k[0] / 1000 > zero - 0.05 && k[0] / 1000 < M.son).slice(0, 24).map(([t, ms, from]) => ({ t: t / 1000 - zero, ms, from, to: from + ms }));
        for (const q of await prof.stop(list)) h.log(`   ${q.t.toFixed(2)} sn: ${(q.ms * o.slow).toFixed(0)} ms (burada ${q.ms.toFixed(1)}): ${line(q, +(E.SATIR || 5), E.ZINCIR ? 'chains' : 'inside')}`);
      }
      if (E.SAAT) h.log('   saat: ' + r.iz.filter(q => q.at < M.başlık * 1000 + 800).map(q => `${(q.at / 1000 - M.başlık).toFixed(2)}:${q.f?.toFixed(2)}*${q.mp.toFixed(1)}=${q.ms?.toFixed(0)}`).filter((x, i) => i % +E.SAAT === 0).join(' '));
      if (E.BAS) { const f = r.pres.filter(p => p.t > M.başlık * 1000 - 100 && p.t < M.başlık * 1000 + 2500); h.log('   başlıkta geç: ' + f.map((p, i) => [((p.t / 1000) - M.başlık).toFixed(2), i ? p.t - f[i - 1].t : 0]).filter(q => q[1] > 1.2 * f[0].every).map(q => q[0] + ':' + q[1].toFixed(0)).join(' ')); }
    }
    await page.close();
  }
};
