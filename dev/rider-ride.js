import { stage, sheet, createRider, PRO_LOADOUT, DEFAULT_LOADOUT, FULL } from './rider-stage.js';
import { createBike } from '../src/models/bike.js';
const TAU = Math.PI * 2, tr = (id, k = 1) => ({ trick: { id, k }, grounded: false, airTime: 0.6 });
/** Duruş listeleri: [ad, sürücü durumu, bisiklet durumu, yukseklik] */
const SETS = [
  [DEFAULT_LOADOUT, [['atak', {}], ['çömel', { crouch: 1 }], ['öne', { fore: 1 }], ['arkaya', { fore: -1, brake: 1 }], ['sol viraj', { lean: 0.6, steer: 0.5, speed: 9 }, { steer: 0.12, roll: -0.6 }], ['pedal', { pedaling: true, speed: 7, sprint: true }, { crank: 1.2 }], ['otur', { pedaling: true, speed: 2.5 }, { crank: 0.6 }], ['idle', { idle: true, speed: 0 }]]],
  [PRO_LOADOUT, [['atak', {}], ['çömel', { crouch: 1 }], ['hava', { grounded: false, airTime: 0.5, crouch: 0.35 }], ['iniş', { impact: 1 }, { compF: 0.9, compR: 0.9 }], ['sağ viraj', { lean: -0.6, steer: -0.5, speed: 9 }, { steer: -0.12, roll: 0.6 }], ['pedal', { pedaling: true, speed: 7 }, { crank: 1.57 }], ['otur', { pedaling: true, speed: 2.5 }, { crank: 3.9 }], ['idle', { idle: true, speed: 0, look: 0.7 }]]],
  [PRO_LOADOUT, [['barspin', tr('barspin'), { barspin: 2.2 }], ['tailwhip', tr('tailwhip'), { whip: 2.4 }], ['nohander', tr('nohander')], ['superman', tr('superman')], ['cancan', tr('cancan')], ['nofoot', tr('nofoot')], ['tabletop', tr('tabletop'), { table: 1.25 }], ['xup', tr('xup'), { barspin: 2.0 }]]],
];
export function pose(r, b, p, s = {}, n = 90) { b.update({ dt: 1 / 60, steer: 0, barspin: 0, whip: 0, table: 0, crank: 0, wheelF: 0, wheelR: 0, compF: 0.25, compR: 0.25, brakeF: 0, brakeR: 0 }); const base = { dt: 1 / 60, mode: 'ride', bike: b, crouch: 0, fore: 0, lean: 0, steer: 0, grounded: true, airTime: 0, speed: 8, pedaling: false, sprint: false, brake: 0, trick: null, look: 0, impact: 0, idle: false }; r.snap(); r.update(base); b.update(s); for (let i = 0; i < n; i++) r.update({ ...base, ...p }); if (p.impact) for (let i = 0; i < 1; i++) r.update({ ...base, ...p }); }
export default function (C) {
  stage(C); const three = C.view >= 6, [lo, list] = SETS[C.view % 3], r = createRider(lo), b = createBike(lo), g = new C.THREE.Group(); g.add(r.group, b.group); C.scene.add(g);
  const ang = [[-1.15, 0.12], [-2.5, 0.28], [0.7, 0.2]][Math.floor(C.view / 3)], tk = C.view % 3 === 2, at = [0, tk ? 1.35 : 0.95, tk ? -0.1 : 0], d = 5.2; void three;
  return sheet(C, 4, 2, list.map(([name, p, s = {}]) => ({ from: [Math.sin(ang[0]) * Math.cos(ang[1]) * d, 0.95 + Math.sin(ang[1]) * d, Math.cos(ang[0]) * Math.cos(ang[1]) * d], at, fov: tk ? 32 : 25, before() { const { roll = 0, ...q } = s; pose(r, b, p, q); g.rotation.z = roll; g.position.y = p.grounded === false ? 0.35 : 0; g.updateMatrixWorld(true); void name; } })));
}
