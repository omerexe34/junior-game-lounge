// Konuşma ölçümünün sayfası (dev/konusma-olcum.mjs): oyunun gerçek ağı ve sesi, dünyası ve çizimi yok.
import { createBus } from '../src/core/events.js';
import { createStore } from '../src/game/store.js';
import { openNet } from '../src/net/index.js';

const bus = createBus(), q = new URLSearchParams(location.search), store = createStore(bus, { storage: null }), P = { mode: 'ride', pos: { x: +q.get('x') || 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, turn: 0, pitch: 0, lean: 0, speed: 0, steer: 0, slip: 0, crouch: 0, manual: 0, trick: null, compF: 0, compR: 0, airborne: false, grounded: true, pedaling: false, brake: 0, skid: 0, stair: { k: 0 }, walk: { grounded: true } };
const rec = { mic: [], out: [], mails: 0, voice: 0, talks: [], bytes: 0 }; const socket = u => { const w = new WebSocket(u), send = w.send.bind(w); w.send = m => { rec.mails++; if (typeof m !== 'string' && m[0] === 5) { rec.voice++; rec.bytes += m.length; } send(m); }; return w; };
const net = await openNet({ store, bus, world: { env: null, races: [{ points: [{ x: 1, y: 0, z: 0 }] }] }, player: P, ground: null, socket, address: 'ws://127.0.0.1:' + q.get('port') });
bus.on('net', e => { if (e.what === 'talk') rec.talks.push([Date.now(), e.rider.s, e.rider.talks]); }); let last = performance.now(); setInterval(() => { const t = performance.now(); net.update((t - last) / 1000, false); last = t; }, 16);
/** Çalınan sesi 60 ms'lik parçalarla ve duvar saatiyle kaydeder. */
const record = async () => { const { ctx, out } = net.voice.debug, tap = new AudioWorkletNode(ctx, 'jf-mic', { numberOfOutputs: 0 }), t0 = Date.now(); out.connect(tap); tap.port.onmessage = e => rec.out.push(e.data); rec.at = t0; };
{ const { take } = net.voice; rec.ms = 0; net.voice.take = b => { const t = performance.now(); take(b); rec.ms += performance.now() - t; }; } // ana ipteki iş
window.K = { net, bus, store, rec, record, P };
