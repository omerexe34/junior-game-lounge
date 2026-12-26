/**
 * Doğrudanlık: parmağın kıpırdadığı andan bisikletin yattığı ve döndüğü ana kaç ms geçer (tarayıcısız, 60 kare). node dev/dogrudan.mjs [kolay|normal|pro]
 * Sütunlar: ilk kare · gidonun, yatışın ve dönüş hızının üçte ikisi · bırakınca dönüşün üçte ikisinin sönmesi · kameranın dönüşe yetişmesi · tam kırışta dönüş çapı (m)
 * Alt satırlar: 12 m/sn'de küçük düzeltmeler (parmak 0,25 sn boyunca n px yanda): yönün kaç derece döndüğü.
 */
import * as THREE from 'three';
import { Ground } from '../src/core/ground.js';
import { IN, rider } from '../tests/feel-world.mjs';
import { RULES } from '../src/game/physics.js';
import { createCamera } from '../src/game/camera.js';
import { createFingers } from '../src/ui/fingers.js';
import { padLayout } from '../src/ui/padlayout.js';

const ground = new Ground(), N = 201; ground.setHeightmap({ x0: -200, z0: -200, cell: 2, nx: N, nz: N, data: new Float32Array(N * N) }, () => 'asphalt');
const level = process.argv[2] || 'kolay', DT = 1 / 60, deg = 57.3;
function go(v, move, secs = 1.6) {
  const r = rider(ground), P = r.p; Object.assign(P.rules, RULES[level]); const T = { steer: 0, pitch: 0 }, F = createFingers({ T }), L = padLayout({ w: 844, h: 390 }); F.layout(L, 'basit', level !== 'kolay');
  const camera = new THREE.PerspectiveCamera(60, 2, 0.1, 500), cam = createCamera({ camera, ground, input: { lookX: 0, lookY: 0, sens: 1 } });
  r.ph.place(0, 0, 0, 0, v); let t = 0; F.down(1, 140, 280, 0); const log = [], step = n => { for (let i = 0; i < n; i++) { F.tick(t * 1000, DT); const y = P.yaw; r.ph.step(DT, { ...IN({}), steer: -T.steer, pedal: v < 13, brake: 0 }, 0); cam.update(DT, P, null); t += DT; log.push({ t, steer: P.steer, lean: P.lean, rate: (P.yaw - y) / DT, yaw: P.yaw, cam: cam.yaw, v: P.speed }); } };
  step(30); log.length = 0; const t0 = t; let last = -1; for (let i = 0; i < secs / DT; i++) { const x = move((t - t0) * 1000); if (x !== last) { F.move(1, 140 + x, 280); last = x; } step(1); } return { log, t0, P };
}
const when = (log, k, end, from = 0) => { const i = log.findIndex((q, i) => i >= from && Math.abs(q[k]) >= Math.abs(end) * 2 / 3); return i < 0 ? '-' : Math.round((i + 1 - from) * DT * 1000); };
console.log(level, '| hız  ilk  gidon yatış dönüş  sönme  kamera  çap');
for (const v of [1.4, 6, 12]) {
  const a = go(v, t => Math.min(62, t * 62 / 33)), e = a.log[47], fall = go(v, t => (t < 800 ? 62 : 0)), z = fall.log.slice(48), out = z.findIndex(q => Math.abs(q.rate) < Math.abs(fall.log[47].rate) / 3), first = a.log.findIndex(q => Math.abs(q.lean) > 0.01), camK = go(v, t => (t < 500 ? 62 : 0), 2.5), last = camK.log.at(-1).yaw, c = camK.log.findIndex(q => Math.abs(q.cam) > Math.abs(last) * 2 / 3);
  console.log(String(v).padStart(12), String(Math.round((first + 1) * DT * 1000)).padStart(5), String(when(a.log, 'steer', e.steer)).padStart(5), String(when(a.log, 'lean', e.lean)).padStart(5), String(when(a.log, 'rate', e.rate)).padStart(5), String(Math.round((out + 1) * DT * 1000)).padStart(6), String(Math.round((c + 1) * DT * 1000)).padStart(7), (2 * e.v / Math.abs(e.rate)).toFixed(1).padStart(6));
}
console.log('12 m/sn düzeltme:', [4, 8, 12, 20, 30].map(px => { const q = go(12, t => (t < 250 ? px : 0), 1); return `${px}px ${Math.abs(q.log.at(-1).yaw * deg).toFixed(1)}°`; }).join('  '));
