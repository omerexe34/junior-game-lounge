/**
 * Kalabalığın ortak ağı kendi ağıyla yan yana: aynı on iki kişi önde kendi ağıyla, arkada kalabalık ağıyla. Sunucu gerekmez.
 *   FOTO=<klasör> node --import ./tools/node-assets.mjs tools/play.mjs dev/kalabalik-yakin.mjs --size 1600x740 --q mid [--url x.html]
 */
import { rng } from '../src/core/math.js';
import { ITEMS } from '../src/data/catalog.js';
export default async h => {
  const r = rng(11), of = slot => ITEMS.filter(i => i.slot === slot).map(i => i.id), SETS = ['bike', 'helmet', 'jersey', 'pants', 'shoes', 'gloves', 'goggles', 'fork'].map(s => [s, of(s)]), folk = Array.from({ length: 12 }, () => { const w = {}; for (const [s, ids] of SETS) w[s] = r.pick(ids); return w; }), D = process.env.FOTO || '.preview', [X, Z, YAW] = (process.env.YER || '0,172,3.14').split(',').map(Number);
  await h.start(); await h.eval(() => { const g = __game; g.missions?.skipTutorial?.(); if (g.missions.active) g.missions.abort(); }); await h.go(X, await h.eval(([x, z]) => __game.ground.height(x, z, 400), [X, Z]), Z, YAW); await h.sim(0.3);
  await h.eval(async ([folk, X, Z, YAW]) => {
    const g = __game, O = await g.drawOthers(), riders = new Map(), s = Math.sin(YAW), c = Math.cos(YAW), put = (i, wear, f, a) => { const x = X + s * f + c * a, z = Z + c * f - s * a, y = g.ground.height(x, z, g.P.pos.y + 4); riders.set(i, { s: i, id: 'k' + i, name: 'Rider' + i, wear, look: JSON.stringify(wear), call: -1, track: { n: 1, shown: 1, view: { mode: 'ride', x, y, z, vx: 0, vy: 0, vz: 0, yaw: YAW + 1.9, pitch: 0, lean: 0, steer: 0, crouch: 0.2, manual: 0, trick: null, k: 0, spin: 0, compF: 0.2, compR: 0.2, air: false, pedal: false, brake: false, stairs: false, skid: false, still: true, speed: 0, fresh: false, hidden: false } } }); };
    folk.forEach((w, i) => put(i + 1, w, 5 + (i % 2) * 2.4, (i - 5.5) * 1.05)); O.source({ room: { code: 'x' }, seats: 25, riders }); g.bus.emit('net', {}); g.riders9 = riders; for (let i = 0; i < 4000 && (O.busy || i < 200); i++) { g.frame(1 / 60); if (i % 4 === 0) await new Promise(r => setTimeout(r)); } O.tags.mesh.visible = false;
  }, [folk, X, Z, YAW]); const pic = async n => { await h.eval(() => { const O = __game.others; for (let i = 0; i < 40; i++) __game.frame(1 / 60); }); await h.page.screenshot({ path: `${D}/${n}.png`, timeout: 200000 }); h.log(n, await h.eval(() => { const O = __game.others; return [O.owns.filter(o => o.done).length, O.crowd.count, O.crowd.tris]; })); };
  await h.eval(() => { __game.view9 = 1; }); await pic('kendi'); await h.eval(() => { const O = __game.others; O.owns.forEach(o => { if (o.q) o.q.own = null; o.q = null; }); O.owns.length = 0; for (const q of O.list) { q.at = null; q.posed = false; } }); await pic('ortak');
  await h.eval(() => { for (const r of __game.riders9.values()) { const v = r.track.view, P = __game.P.pos; v.x += (v.x - P.x) * 3; v.z += (v.z - P.z) * 3; v.y = __game.ground.height(v.x, v.z, P.y + 9); } }); await pic('ortak-uzak');
};
