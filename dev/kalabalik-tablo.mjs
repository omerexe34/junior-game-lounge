/**
 * Kalabalığın bedeli, tek tabloda: gerçek sunucu, açık şehir, SAYI'daki her basamakta o kadar sahte sürücü (dev/kalabalik.mjs'teki gibi oyuncunun önündeki halkalarda döner).
 * Her basamakta çizim, üçgen, kare başına JS (three.js'in çizim hazırlığı dahil; çizim komutları yutulur) ve öteki sürücülerin payı; ilk yirmisi gelirken en uzun kare. Süreler iş parçacığının işlemci zamanıdır (tools/cpu-time.mjs).
 *   FOTO=<klasör> SAYI=0,24,60,100,300 YER=0,172,3.14 node --import ./tools/node-assets.mjs tools/play.mjs dev/kalabalik-tablo.mjs --size 844x390 --touch --q mid --throttle 4 --url x.html
 * SEHIR=100: o kadar kişilik oda (ücretli oda da aynı yoldan geçer).
 */
import { WebSocket } from 'ws';
import { createApp } from '../server/src/app.js';
import { rng } from '../src/core/math.js';
import { ITEMS } from '../src/data/catalog.js';
import { createClock } from '../src/net/clock.js';
import { PONG, SIZE, STATE, writeState } from '../src/net/codec.js';
import { blankPose } from '../src/net/pose.js';
import { traced } from '../tools/cpu-time.mjs';

const nap = ms => new Promise(r => setTimeout(r, ms)), r = rng(7), of = slot => ITEMS.filter(i => i.slot === slot).map(i => i.id), SETS = ['bike', 'helmet', 'jersey', 'pants', 'paint'].map(s => [s, of(s)]);
const at = (a, k) => a[Math.min(a.length - 1, Math.floor(a.length * k))] ?? 0, row = f => { const s = [...f].sort((a, b) => a - b); return [at(s, 0.5), at(s, 0.95), at(s, 1)].map(v => v.toFixed(2).padStart(6)).join(' '); };
export default async h => {
  const D = process.env.FOTO || '.preview', LIST = (process.env.SAYI || '0,24,60,100,300').split(',').map(Number), [X, Z, YAW] = (process.env.YER || '0,172,3.14').split(',').map(Number), app = createApp({ logN: 10, city: +process.env.SEHIR || 300 }), port = await app.listen(0), bots = []; let map = '', rings = [];
  const beat = setInterval(() => { for (const b of bots) b.step(); }, 83); // hepsi tek saatle: üç yüz ayrı sayaç bu işlemi boğar
  function bot(k) {
    const user = app.accounts.guest(), ws = new WebSocket(`ws://127.0.0.1:${port}/ride`), clock = createClock(), pose = blankPose(), ring = rings[k % rings.length], still = k % 5 === 0, v = still ? 0 : 2.5 + r() * 3; let a = r() * 6.28; const wear = {}; for (const [s, ids] of SETS) if (ids.length && r() < 0.85) wear[s] = r.pick(ids); ws.on('error', () => {});
    ws.on('open', () => { ws.send(JSON.stringify({ t: 'hello', v: 1, map, token: user.token, city: true, sky: true, wear })); ws.send('{"t":"quick"}'); for (let i = 0; i < 4; i++) setTimeout(() => ws.readyState === 1 && ws.send(clock.ping()), i * 60); }); ws.on('message', (d, bin) => { if (bin && d[0] === PONG) clock.pong(new Uint8Array(d)); });
    bots.push({ ws, step() { if (ws.readyState !== 1 || !clock.ready) return; a += v / ring.R * 0.083; const n = ring.y.length, x = ring.x + Math.sin(a) * ring.R, z = ring.z + Math.cos(a) * ring.R, y = ring.y[Math.floor((a / 6.2832 % 1 + 1) % 1 * n) % n]; Object.assign(pose, { t: clock.now(), x, y, z, yaw: a + Math.PI / 2, vx: Math.cos(a) * v, vz: -Math.sin(a) * v, vy: 0, speed: v, mode: 'ride', pedal: !still, still, lean: still ? 0 : -0.12, air: false }); const b = new Uint8Array(SIZE + 1); b[0] = STATE; writeState(pose, b, 1); ws.send(b); } });
  }
  /** sec saniye boyunca oyun kendi hızında akar; kare kare işlemci süresi. */
  const run = sec => traced(h.page, async s => {
    const g = __game, end = performance.now() + s * 1000; let was = performance.now(), n = 0; const M = performance, sub = [];
    while (M.now() < end) { const t = M.now(), dt = Math.min(0.05, (t - was) / 1000); was = t; window.__kare(() => g.frame(dt)); n++; await new Promise(r => setTimeout(r, 6)); } return { n, sub };
  }, sec);
  const count = () => h.eval(() => { const g = __game, I = g.renderer.info, O = g.others; I.autoReset = false; I.reset(); g.frame(1 / 60); const a = { c: I.render.calls, t: I.render.triangles, oda: g.net.count, yan: g.net.riders.size, nokta: g.net.dots?.length || 0, model: O?.list.filter(q => q.vis > 0).length || 0, kendi: O?.list.filter(q => q.look && q.look === q.r.look).length || 0, geo: I.memory.geometries }; I.autoReset = true; return a; });
  const say = async (n, w) => { const f = w.frames.slice(3), c = await count(); h.log(String(n).padStart(5), String(c.c).padStart(6), String(c.t).padStart(7), ' oteki', row(f.map(q => q.oteki)), ' toplam', row(f.map(q => q.js + q.draw)), ' kare', f.length, JSON.stringify(c)); };
  try {
    await h.load(); await h.eval(p => { __game.store.data.net = { server: 'ws://127.0.0.1:' + p }; __game.store.data.done['in:dag_slalom'] = 1; __game.store.save(); }, port); await h.load(); await h.start(); await h.eval(() => { const g = __game; g.missions?.skipTutorial?.(); if (g.missions.active) g.missions.abort(); g.net.enter({ t: 'quick' }); }); const y = await h.eval(([x, z]) => __game.ground.height(x, z, 400), [X, Z]); await h.go(X, y, Z, YAW);
    for (let i = 0; i < 90 && await h.eval(() => __game.net.phase) !== 'in'; i++) { await nap(200); await h.sim(0.05); } map = app.rooms.people.values().next().value.map;
    rings = await h.eval(([x, z, yaw]) => { const G = __game.ground, y0 = G.height(x, z, 400), out = []; for (const [f, s, R] of [[7, 0, 2.5], [9, 4, 3.5], [10, -5, 3], [14, 0, 5], [18, 6, 4], [18, -6, 4], [26, 0, 6], [6, 6, 2], [34, 5, 6], [42, -5, 7], [55, 0, 8]]) { const cx = x + Math.sin(yaw) * f + Math.cos(yaw) * s, cz = z + Math.cos(yaw) * f - Math.sin(yaw) * s; out.push({ x: cx, z: cz, R, y: Array.from({ length: 32 }, (_, i) => G.height(cx + Math.sin(i / 32 * 6.2832) * R, cz + Math.cos(i / 32 * 6.2832) * R, y0 + 14)) }); } return out; }, [X, Z, YAW]);
    // Bir sürücü gelip gider: gölgelendiriciler derlensin, ölçüye karışmasın
    bot(3); for (let i = 0; i < 200 && !await h.eval(() => __game.others?.ready && !!__game.others.list.length); i++) { await h.eval(() => __game.frame(1 / 60)); await nap(50); } await h.eval(async () => { for (let i = 0; i < 1500 && __game.others.busy; i++) { __game.frame(1 / 60); await new Promise(r => setTimeout(r)); } }); await h.page.screenshot({ path: `${D}/tek.png` });
    await h.eval(() => { const g = __game, gl = g.renderer.getContext(), M = performance; g.gercek = {}; for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) { g.gercek[n] = gl[n]; gl[n] = () => {}; } });
    await h.eval(() => { const O = __game.others, u = O.update; O.update = (...a) => { const { P } = __game, v = P.speed; P.speed = Math.max(6, v); /* sürüyormuş gibi: kuruluma ayrılan süre o zaman dardır */ performance.mark('jf:o0'); u(...a); performance.mark('jf:o1'); P.speed = v; }; });
    await h.page.evaluate((await import('../tools/cpu-time.mjs')).markFrames); h.log('  kişi  çizim   üçgen  oteki p50 p95 en çok   toplam p50 p95 en çok (ms, işlemci zamanı)');
    const drop = () => { for (const b of bots) b.ws.terminate(); bots.length = 0; }; drop(); for (let i = 0; i < 40; i++) { await nap(100); await h.eval(() => __game.frame(1 / 60)); }
    for (const n of LIST) {
      if (n && !bots.length) { while (bots.length < 20) bot(bots.length); await say('gelir', await run(10)); }
      while (bots.length < n) { bot(bots.length); if (bots.length % 10 === 0) await nap(60); } await h.eval(async () => { const end = performance.now() + 20000; let calm = 0; while (performance.now() < end && calm < 60) { __game.frame(1 / 60); calm = __game.others.busy ? 0 : calm + 1; await new Promise(r => setTimeout(r, 8)); } }); await run(1); await say(n, await run(6));
    }
    await h.eval(() => { const gl = __game.renderer.getContext(); for (const [n, f] of Object.entries(__game.gercek)) gl[n] = f; }); await h.eval(() => { for (let i = 0; i < 3; i++) __game.frame(1 / 60); }); await h.page.screenshot({ path: `${D}/kalabalik.png` });
  } finally { clearInterval(beat); for (const b of bots) b.ws.terminate(); await app.close(); }
};
