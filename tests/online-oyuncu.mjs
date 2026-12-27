import { connect, createServer } from 'node:net';
import { createBus } from '../src/core/events.js';
import { createStore } from '../src/game/store.js';
import { openNet } from '../src/net/index.js';
import { until } from './online-yardim.mjs';

/** Tarayıcısız bir oyun: gerçek ağ katmanı, kayıt, yayıncı, düz yolda giden sahte oyuncu. said: gelen 'net' olayları. */
export async function game(port, { data = {}, map = 'a', v = null, fetch, races, env = null } = {}) {
  const bus = createBus(), store = createStore(bus, { storage: null }), said = []; Object.assign(store.data, data); bus.on('net', e => said.push(e));
  const P = { mode: 'ride', pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, turn: 0, pitch: 0, lean: 0, speed: 0, steer: 0, slip: 0, crouch: 0, manual: 0, trick: null, compF: 0, compR: 0, airborne: false, grounded: true, pedaling: false, brake: 0, skid: 0, stair: { k: 0 }, walk: { grounded: true } };
  const g = { bus, store, P, said, port, sent: 0, mails: 0, paused: false, frame: null, no: () => said.filter(e => e.what === 'no').map(e => e.why) };
  const socket = u => { const w = new WebSocket(u), send = w.send.bind(w); w.send = m => { g.mails++; if (typeof m !== 'string' && m.length > 5) g.sent++; send(v !== null && m[0] === '{' ? m.replace(/"v":\d+/, '"v":' + v) : m); }; return w; }; // sent: yollanan durum iletisi, mails: bütün iletiler
  const world = { env, races: races || [{ points: [{ x: map.charCodeAt(0), y: 0, z: 0 }] }] }; g.net = await openNet({ store, bus, world, player: P, ground: null, socket, fetch, address: `ws://127.0.0.1:${port}` });
  let last = performance.now(); const timer = setInterval(() => { const t = performance.now(), dt = (t - last) / 1000; last = t; P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt; g.net.update(dt, g.paused); g.frame?.(dt); }, 12);
  g.stop = () => { clearInterval(timer); g.net.leave(); }; return g;
}
export const inside = g => until(() => g.net.phase === 'in', () => `odaya girilemedi: ${g.net.phase} ${g.net.why} ${g.net.state}`, 9000), other = g => [...g.net.riders.values()][0], sees = g => !!other(g)?.track.live;
/** İki oyun aynı özel odada. */
export async function pair(a, b) { a.net.enter({ t: 'create' }); await inside(a); b.net.enter({ t: 'join', code: a.net.room.code.toLowerCase() }); await inside(b); await until(() => a.net.riders.size === 1 && b.net.riders.size === 1); return a.net.room.code; }

/** Telefonla sunucu arasındaki ağ. hold(true): veri akmaz ama bağlantı açık görünür (tünel); cut(): kopar, open(true) olana dek yenisi de kurulamaz. */
export async function wire(port) {
  const lines = new Set(); let held = false, shut = false;
  const server = createServer(a => { if (shut) return a.destroy(); const b = connect(port, '127.0.0.1'), pair = [a, b]; lines.add(pair); for (const [x, y] of [[a, b], [b, a]]) { x.on('data', d => y.write(d)); x.on('error', () => {}); x.on('close', () => { lines.delete(pair); y.destroy(); }); if (held) x.pause(); } });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const all = () => [...lines].flat();
  return { port: server.address().port, hold(on) { held = on; for (const s of all()) on ? s.pause() : s.resume(); }, cut() { shut = true; for (const s of all()) s.destroy(); }, open() { shut = false; }, close() { for (const s of all()) s.destroy(); return new Promise(ok => server.close(ok)); } };
}
