import { stage, sheet, createRider, PRO_LOADOUT, FULL } from './rider-stage.js';
import { createBike } from '../src/models/bike.js';
import { pose } from './rider-ride.js';
/** Tek hareketin yakın çekimi: her görünümde üç hareket, iki açı. */
const S = { barspin: { barspin: 2.4 }, tailwhip: { whip: 2.4 }, tabletop: { table: 1.25 }, xup: { barspin: 2.0 } };
export default function (C) {
  stage(C); const T = ['tabletop', 'xup', 'cancan', 'nofoot', 'barspin', 'onehand', 'superman', 'nohander', 'tailwhip'].slice(C.view * 3, C.view * 3 + 3), lo = C.view === 1 ? FULL : PRO_LOADOUT, r = createRider(lo), b = createBike(lo), g = new C.THREE.Group(); g.position.y = 0.4; g.add(r.group, b.group); C.scene.add(g);
  const cell = (id, from) => ({ from, at: [0, 1.4, 0], fov: 30, before() { pose(r, b, { grounded: false, airTime: 0.5, trick: { id, k: 1 } }, S[id] || {}); g.updateMatrixWorld(true); } }); return sheet(C, 3, 2, [...T.map(id => cell(id, [2.6, 2.0, 3.4])), ...T.map(id => cell(id, [-3.0, 2.2, -3.0]))]);
}
