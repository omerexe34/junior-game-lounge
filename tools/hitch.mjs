// Takılma avcısı. node tools/play.mjs tools/hitch.mjs --size 844x390 --touch --q mid [--part dongu|kasaba|ekran|dag]
// Oyunun her anından geçer (başlık, ilk hat, denize atlayış, sonuç kartı, sürüş, kaza, yürüyüş, görev, ekranlar, dükkân, dağ, gece, deniz) ve işlemci zamanı ortancanın
// 4 katını aşan her kareyi nedeniyle yazar: derlenen gölgelendirici, yüklenen doku ya da tampon, çöp toplama, oyunun hangi işlevi.
// Çizim komutları ekran kartına gönderilmez (yazılım GPU'nun kuyruğu ölçüyü bozar); derleme ve yükleme gerçektir.
import { markFrames, traced } from './cpu-time.mjs';

/** Sayfada: WebGL çağrılarını sayar, çizimleri yutar, __oyna ve __is işlevlerini kurar. */
function setup() {
  const g = __game, gl = g.renderer.getContext(), proto = gl.constructor.prototype, N = { prog: 0, tex: 0, texB: 0, bufB: 0 };
  const wrap = (names, count) => { for (const n of names) { const real = proto[n]; if (real) gl[n] = function (...a) { count(a); return real.apply(gl, a); }; } };
  const bytes = a => { // tampon yüklemesi: yalnız gönderilen aralık sayılır
    const i = a.findIndex(v => v?.byteLength !== undefined); if (i < 0) return typeof a[1] === 'number' ? a[1] : 0;
    return a[i + 2] > 0 && a.length === i + 3 ? a[i + 2] * a[i].BYTES_PER_ELEMENT : a[i].byteLength;
  };
  wrap(['linkProgram'], () => N.prog++); wrap(['bufferData', 'bufferSubData'], a => { N.bufB += bytes(a); });
  wrap(['texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D', 'texStorage2D', 'texStorage3D'], a => { N.tex++; N.texB += bytes(a); });
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) gl[n] = () => {};
  let drive = null; const L = window.__liste = [], known = new Set(g.renderer.info.programs.map(p => p.cacheKey)), read = g.input.update;
  const rest = { pitch: 0, moveY: 0, brake: 0, press: false, manual: false, trick: null, run: false, jump: false, pedal: true, steer: 0 };
  g.input.update = (...a) => { const s = read.apply(g.input, a); return drive ? Object.assign(g.input.state, rest, drive()) : s; };
  const measure = (at, i, fn) => {
    const c = { ...N }; window.__kare(fn); const d = { at, i }; for (const k in N) d[k] = N[k] - c[k];
    if (d.prog) d.names = g.renderer.info.programs.filter(p => !known.has(p.cacheKey) && known.add(p.cacheKey)).map(p => p.name || '?'); L.push(d);
  };
  /** sec saniyelik bölüm oynatır. make(): girdi işlevi üretir. */
  window.__oyna = async (at, sec, make = null) => { drive = make?.() || null; for (let i = 0; i < Math.round(sec * 60); i++) { measure(at, i, () => g.frame(1 / 60)); if (i % 8 === 7) await new Promise(r => setTimeout(r)); } };
  /** Kare dışı iş: düğmeye basınca olan. */
  window.__is = (at, fn) => measure('* ' + at, 0, fn);
}

/** Sayfada: oyunun turu. part boşsa hepsi. */
async function tour(part) {
  const g = __game, W = g.world, P = g.P, play = window.__oyna, act = window.__is, wait = ms => new Promise(r => setTimeout(r, ms)), on = p => !part || part === p;
  const go = p => { if (P.mode === 'crash') g.bus.emit('respawn', {}); g.ph.place(p.x, p.y, p.z, p.yaw || 0); g.cam.snap(P); };
  const weave = (k = 0.7, hop = 3) => () => { let t = 0; return () => { t += 1 / 60; return { steer: Math.sin(t * k) * 0.5, jump: t % hop > hop - 0.2 }; }; };
  g.manual(true); if (on('kasaba') || on('dongu')) await play('başlık', 2);
  act('Oyna', () => { g.actions.play(); g.ui.close?.(); }); await wait(50); await play('ilk kareler', 0.5);
  if (on('dongu')) { // okları izleyerek iner, denize atlar, kartta "Yukarı çık"a basar
    const follow = () => () => { const w = g.hud.way || g.hud.objective, a = w?.x == null ? 0 : Math.atan2(w.x - P.pos.x, w.z - P.pos.z) - P.yaw; return { steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(a), Math.cos(a)) * 2.2)) }; };
    for (let k = 0; k < 90 && !g.missions.due; k++) await play('ilk hat', 1, follow); for (let k = 0; k < 16 && !g.ui.screen; k++) await play('final', 0.25); await play('kart', 2.5); await wait(600);
    act('yukarı çık', () => document.querySelector('.kart .btn.yellow').click()); await wait(700); await play('ikinci hat', 8, follow);
  }
  if (on('kasaba')) {
    go(W.spawn); await play('kasaba', 9, weave()); act('kaza', () => g.ph.crash('Deneme', 9)); await play('kaza', 2.5); go(W.spawn); await play('kaza sonrası', 0.5);
    P.speed = 0; P.vel.set(0, 0, 0); act('inme', () => g.ph.dismount()); await play('yürüyüş', 2, () => () => ({ moveY: 1 })); act('binme', () => g.ph.dismount()); await play('bindi', 0.5);
    const id = W.races[0].id; act('görev başı', () => { const at = g.missions.startPoint(id); if (at) go(at); g.missions.start(id); }); await play('görev', 5, weave(0.3, 9));
    go(W.places.harbor); await play('liman', 2.5, weave());
  }
  if (on('ekran')) for (const s of ['pause', 'map', 'missions', 'settings', 'shop', 'garage']) {
    act('aç ' + s, () => g.ui.open(s)); await play(s, 0.7);
    for (let k = 0; g.ui.screen && k < 5; k++) { act('kapat ' + s, () => { if (g.ui.screen === 'pause' || !g.ui.back) g.ui.close(); else g.ui.back(); }); await wait(5); } await play(s + ' kapandı', 0.3);
  }
  if (on('dag')) {
    go(W.places.summit); await play('zirve', 1);
    for (const r of W.races.slice(-2)) { const a = r.points[1], b = r.points[2]; go({ ...a, yaw: Math.atan2(b.x - a.x, b.z - a.z) }); await play('dağ ' + r.id, 5, weave(0.4, 5)); }
    act('gece', () => W.env.setHour(22)); go(W.spawn); await play('gece', 3, weave()); act('gündüz', () => W.env.setHour(17)); await play('gündüz', 1);
    act('deniz', () => g.bus.emit('splash', { pos: new g.THREE.Vector3(P.pos.x, 0, P.pos.z) })); await play('deniz', 1.5);
    for (const i of [2, 8, 14]) { go(W.transfers[i % W.transfers.length].from); await play('atlayış ' + i, 1, () => () => ({})); }
  }
  return window.__liste;
}

export default async h => {
  await h.load(); await h.page.evaluate(setup); await h.page.evaluate(markFrames);
  const i = process.argv.indexOf('--part'), run = await traced(h.page, tour, i < 0 ? '' : process.argv[i + 1], { stacks: true }), L = run.value.map((f, k) => ({ ...f, ...run.frames[k] }));
  const med = k => { const v = L.filter(f => f.at[0] !== '*').map(f => f[k]).sort((a, b) => a - b); return v[v.length >> 1]; }, js = med('js'), draw = med('draw');
  const kb = b => (b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : (b / 1e3).toFixed(0) + ' KB'); let shown = 0, loss = 0;
  h.log(`kare ${L.length} (iz ${run.frames.length}) · ortanca oyun ${js.toFixed(2)} ms, çizim ${draw.toFixed(2)} ms · işlemci zamanı`);
  for (const f of L) {
    const own = f.at[0] === '*', slow = own ? f.js + f.draw > 4 * (js + draw) : f.js > 4 * js || f.draw > 4 * draw; if (!slow && !f.prog) continue; loss += f.js + f.draw; shown++; const why = [];
    if (f.prog) why.push(`${f.prog} gölgelendirici [${(f.names || []).join(', ')}]`); if (f.texB > 1e5) why.push(`doku ${kb(f.texB)}`); if (f.bufB > 1.5e5) why.push(`tampon ${kb(f.bufB)}`);
    if (f.gc > 0.5) why.push(`çöp ${f.gc.toFixed(1)} ms`); if (f.path) why.push(f.path); h.log(`${(f.at + ' #' + f.i).padEnd(22)} oyun ${f.js.toFixed(1).padStart(6)}  çizim ${f.draw.toFixed(1).padStart(5)}  ${why.join(' · ')}`);
  }
  h.log(`takılan kare ${shown}, toplam ${loss.toFixed(0)} ms · oyun içinde derlenen gölgelendirici ${L.reduce((a, f) => a + f.prog, 0)}`);
};
