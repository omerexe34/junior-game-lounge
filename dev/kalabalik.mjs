/**
 * Kalabalık bir meydan gerçek sayfada: gerçek sunucu, açık şehir, KISI sahte sürücü oyuncunun çevresinde döner. Yirmisi birden gelir: o sırada kare başına düşen iş, sonra çizim sayısı ve üçgen yazılır, resmi FOTO klasörüne konur.
 *   FOTO=<klasör> KISI=40 YER=0,172,3.14 node --import ./tools/node-assets.mjs tools/play.mjs dev/kalabalik.mjs --size 844x390 --touch --q mid --url x.html
 */
import { WebSocket } from 'ws';
import { createApp } from '../server/src/app.js';
import { rng } from '../src/core/math.js';
import { ITEMS } from '../src/data/catalog.js';
import { createClock } from '../src/net/clock.js';
import { PONG, SIZE, STATE, writeState } from '../src/net/codec.js';
import { blankPose } from '../src/net/pose.js';

const nap = ms => new Promise(r => setTimeout(r, ms)), r = rng(7), of = slot => ITEMS.filter(i => i.slot === slot).map(i => i.id), SETS = ['bike', 'helmet', 'jersey', 'pants', 'paint'].map(s => [s, of(s)]);
export default async h => {
  const D = process.env.FOTO || '.preview', N = +process.env.KISI || 40, [X, Z, YAW] = (process.env.YER || '0,172,3.14').split(',').map(Number), app = createApp({ logN: 10 }), port = await app.listen(0), bots = [];
  /** Bir sürücü: oyuncunun önündeki halkada döner, beşte biri durur. ys: halkanın yer yüksekliği. */
  function bot(k, map, rings) {
    const user = app.accounts.guest(), ws = new WebSocket(`ws://127.0.0.1:${port}/ride`), clock = createClock(), pose = blankPose(), ring = rings[k % rings.length], still = k % 5 === 0, v = still ? 0 : 2.5 + r() * 3; let a = r() * 6.28; ws.on('error', () => {}); const wear = {}; for (const [s, ids] of SETS) if (ids.length && r() < 0.85) wear[s] = r.pick(ids);
    ws.on('open', () => { ws.send(JSON.stringify({ t: 'hello', v: 1, map, token: user.token, city: true, sky: true, wear })); ws.send('{"t":"quick"}'); for (let i = 0; i < 4; i++) setTimeout(() => ws.readyState === 1 && ws.send(clock.ping()), i * 60); }); ws.on('message', (d, bin) => { if (bin && d[0] === PONG) clock.pong(new Uint8Array(d)); });
    const timer = setInterval(() => { if (ws.readyState !== 1 || !clock.ready) return; a += v / ring.R * 0.083; const n = ring.y.length, x = ring.x + Math.sin(a) * ring.R, z = ring.z + Math.cos(a) * ring.R, y = ring.y[Math.floor((a / 6.2832 % 1 + 1) % 1 * n) % n]; Object.assign(pose, { t: clock.now(), x, y, z, yaw: a + Math.PI / 2, vx: Math.cos(a) * v, vz: -Math.sin(a) * v, vy: 0, speed: v, mode: 'ride', pedal: !still, still, lean: still ? 0 : -0.12, air: false }); const b = new Uint8Array(SIZE + 1); b[0] = STATE; writeState(pose, b, 1); ws.send(b); }, 83); bots.push([ws, timer]);
  }
  try {
    await h.load(); await h.eval(p => { __game.store.data.net = { server: 'ws://127.0.0.1:' + p }; __game.store.data.done['in:dag_slalom'] = 1; __game.store.save(); }, port); await h.load(); await h.start(); await h.eval(() => { const g = __game; g.missions?.skipTutorial?.(); if (g.missions.active) g.missions.abort(); g.net.enter({ t: 'quick' }); }); const y = await h.eval(([x, z]) => __game.ground.height(x, z, 400), [X, Z]); await h.go(X, y, Z, YAW);
    for (let i = 0; i < 60 && await h.eval(() => __game.net.phase) !== 'in'; i++) { await nap(200); await h.sim(0.05); } const { map } = app.rooms.people.values().next().value;
    const rings = await h.eval(([x, z, yaw]) => { const G = __game.ground, y0 = G.height(x, z, 400), out = []; for (const [f, s, R] of [[7, 0, 2.5], [9, 4, 3.5], [10, -5, 3], [14, 0, 5], [18, 6, 4], [18, -6, 4], [26, 0, 6], [6, 6, 2]]) { const cx = x + Math.sin(yaw) * f + Math.cos(yaw) * s, cz = z + Math.cos(yaw) * f - Math.sin(yaw) * s; out.push({ x: cx, z: cz, R, y: Array.from({ length: 32 }, (_, i) => G.height(cx + Math.sin(i / 32 * 6.2832) * R, cz + Math.cos(i / 32 * 6.2832) * R, y0 + 14)) }); } return out; }, [X, Z, YAW]);
    await h.eval(() => { const g = __game; g.kac9 = { T: [], F: [] }; g.kos9 = async sec => { const end = performance.now() + sec * 1000; let was = performance.now(); g.kac9.T.length = g.kac9.F.length = 0; while (performance.now() < end) { const n = performance.now(), dt = Math.min(0.05, (n - was) / 1000); was = n; const rr = g.renderer.render; g.renderer.render = () => {}; g.frame(dt); g.renderer.render = rr; g.kac9.F.push(performance.now() - n); await new Promise(r => setTimeout(r, 14)); } const S = a => { const s = [...a].sort((x, y) => x - y); return [0.5, 0.95, 0.99, 1].map(p => +(s[Math.min(s.length - 1, Math.floor(s.length * p))] || 0).toFixed(2)); }; return { kare: g.kac9.F.length, oteki: S(g.kac9.T), hepsi: S(g.kac9.F) }; }; });
    const measure = () => h.eval(() => { const g = __game, I = g.renderer.info, O = g.others; I.autoReset = false; I.reset(); g.frame(1 / 60); const a = { cizim: I.render.calls, ucgen: I.render.triangles, program: I.programs.length, oda: g.net.count, yanimda: g.net.riders.size, nokta: g.net.dots?.length, listede: O?.list.length, model: O?.list.filter(q => q.far.mesh.visible || q.slot?.vf.visible).length, giyinen: O?.list.filter(q => q.look && q.look === q.r.look).length, mesgul: O?.busy }; I.autoReset = true; return a; });
    h.log('kimse yokken', await measure()); bot(0, map, rings); for (let i = 0; i < 40 && !await h.eval(() => __game.others?.ready); i++) await h.eval(() => __game.kos9(0.5)); await h.eval(() => { const O = __game.others, u = O.update; O.update = (...a) => { const { P } = __game, v = P.speed; P.speed = Math.max(6, v); /* sürüyormuş gibi: kuruluma ayrılan süre o zaman dardır */ const t = performance.now(); u(...a); __game.kac9.T.push(performance.now() - t); P.speed = v; }; }); h.log('tek kişi', await h.eval(() => __game.kos9(3)), await measure());
    for (let k = 1; k <= 20; k++) bot(k, map, rings); h.log('yirmi kişi birden (ms: p50, p95, p99, en çok)', await h.eval(() => __game.kos9(8)), await measure()); await h.page.screenshot({ path: `${D}/kalabalik-ilk.png` });
    for (let k = 21; k < N; k++) bot(k, map, rings); await h.eval(() => __game.kos9(5)); for (let i = 0; i < 12 && await h.eval(() => __game.others.busy); i++) await h.eval(() => __game.kos9(5)); h.log(`${N} kişi`, await h.eval(() => __game.kos9(5)), await measure()); await h.page.screenshot({ path: `${D}/kalabalik.png` });
    await h.eval(() => { __game.manual(false); __game.ui.open('online'); }); await nap(9000); await h.page.screenshot({ path: `${D}/kalabalik-oda.png` }); await h.eval(() => __game.ui.open('map')); await nap(3500); await h.page.screenshot({ path: `${D}/kalabalik-harita.png` });
  } finally { for (const [ws, t] of bots) { clearInterval(t); ws.terminate(); } await app.close(); }
};
