/**
 * Arkadaşlarla yarış gerçek sayfada: gerçek sunucu, kayıtlı inişleri süren iki arkadaş. Sayım, sıra, kapı farkı, sonuç listesi film şeridi olarak D'ye yazılır.
 * D=<klasör> YARIS=dag_kaz ANLAR=-0.8,2,6,12 (sn, yeşile göre) node --import ./tools/node-assets.mjs tools/play.mjs dev/arkadas-yaris.mjs --size 844x390 --touch --q low --url x.html
 */
import { WebSocket } from 'ws';
import { createApp } from '../server/src/app.js';
import { createClock } from '../src/net/clock.js';
import { PONG, SIZE, STATE, writeState } from '../src/net/codec.js';
import { blankPose } from '../src/net/pose.js';
import { rides } from '../src/game/rivals-data.js';

const NAMES = ['Ada', 'Leo'], WEAR = [{ bike: 'kartal', helmet: 'he_dh_kor', jersey: 'je_kor' }, { bike: 'sahin', paint: 'p_begonvil', helmet: 'he_vg_mor', jersey: 'je_begonvil' }], nap = ms => new Promise(r => setTimeout(r, ms));
export default async h => {
  const D = process.env.D || '.preview', id = process.env.YARIS || 'dag_slalom', app = createApp({ logN: 10 }), port = await app.listen(0), L = rides().of[id], bots = []; try {
    await h.load(); await h.eval(p => { __game.store.data.net = { server: 'ws://127.0.0.1:' + p }; __game.store.data.done['in:dag_slalom'] = 1; __game.store.save(); }, port); await h.load(); await h.start(); await h.eval(() => __game.net.enter({ t: 'create' }));
    let code = ''; for (let i = 0; i < 60 && !code; i++) { await nap(200); await h.sim(0.05); code = await h.eval(() => (__game.net.phase === 'in' ? __game.net.room.code : '')); } const { map } = app.rooms.people.values().next().value;
    for (const [k, name] of NAMES.entries()) {
      const user = app.accounts.guest(), ws = new WebSocket(`ws://127.0.0.1:${port}/ride`), clock = createClock(), ride = L[Math.min(L.length - 1, 2 + k * 2)], pose = blankPose(); let race = null, g = 0; ws.on('error', () => {}); const say = m => ws.send(JSON.stringify(m));
      ws.on('open', () => { say({ t: 'hello', v: 1, map, token: user.token, wear: WEAR[k] }); say({ t: 'join', code }); ws.send(clock.ping()); }); ws.on('message', (d, bin) => { if (bin) { if (d[0] === PONG) clock.pong(new Uint8Array(d)); return; } const m = JSON.parse(d); if (m.t === 'race') { if (m.race?.phase === 'open' && race?.phase !== 'open') setTimeout(() => say({ t: 'race-in' }), 300); race = m.race; } });
      const timer = setInterval(() => { if (ws.readyState !== 1 || !clock.ready || !race?.at) return; const now = clock.now(), t = (now - race.at) / 1000; ride.at(Math.max(ride.start, Math.min(ride.end, t - 0.2)), pose); pose.t = now; if (t < 0) pose.vx = pose.vy = pose.vz = 0; const b = new Uint8Array(SIZE + 1); b[0] = STATE; writeState(pose, b, 1); ws.send(b); while (race.phase === 'run' && g < ride.gate.length - 1 && t - 0.2 > ride.gate[g + 1]) { g++; const ms = Math.round((ride.gate[g] + 0.2) * 1000); say(g === ride.gate.length - 1 ? { t: 'end', ms, fine: 0 } : { t: 'gate', i: g, ms, fine: 0 }); } }, 80); bots.push([ws, timer]);
    }
    await nap(1500); await h.eval(id => {
      const g = __game, M = g.guide.marks, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); g.steer9 = () => { const { P } = g; let b = -1, bs = 1e9; for (let i = 0; i < M.live.length; i++) { const d = Math.hypot(M.x[i] - P.pos.x, M.z[i] - P.pos.z); if (M.live[i] && d > 4 + P.speed * 0.35 && d < 22 && M.s[i] < bs) { bs = M.s[i]; b = i; } } const H = g.missions.hud(), t = b >= 0 ? [M.x[b], M.z[b]] : H?.x != null ? [H.x, H.z] : null, e = t ? wrap(Math.atan2(t[0] - P.pos.x, t[1] - P.pos.z) - P.yaw) : 0; return { pedal: !P.airborne && P.speed < 7.5, steer: P.airborne ? 0 : Math.max(-1, Math.min(1, e * 2.5)) }; };
      g.last9 = performance.now(); g.live9 = setInterval(() => { const n = performance.now(); let s = Math.min(0.5, (n - g.last9) / 1000); g.last9 = n; for (; s > 0.004; s -= 1 / 60) g.sim(1 / 60, g.steer9()); }, 30); g.actions.raceTogether(id);
    }, id);
    for (const [i, t] of (process.env.ANLAR || '-2.2,-0.4,1.5,4,8,14,20,34').split(',').map(Number).entries()) {
      const s = await h.eval(async t => { const g = __game, end = performance.now() + 70000, at = () => (g.net.race?.at && g.net.race.phase !== 'open' ? (g.net.clock.now() - g.net.race.at) / 1000 : -99); while (at() < t && performance.now() < end) await new Promise(r => setTimeout(r, 20)); return { t: +at().toFixed(1), faz: g.net.race?.phase, sira: document.querySelector('.objective')?.textContent, ekran: g.ui.screen, oteki: [...g.net.riders.values()].map(r => r.name + ' ' + Math.hypot(r.track.view.x - g.P.pos.x, r.track.view.z - g.P.pos.z).toFixed(1)).join(', '), liste: document.querySelector('.ksira')?.textContent }; }, t); await h.shot('ark' + i); await h.page.screenshot({ path: `${D}/ark-${String(i).padStart(2, '0')}.png` }); h.log(JSON.stringify(s));
    }
  } finally { for (const [ws, t] of bots) { clearInterval(t); ws.terminate(); } await app.close(); }
};
