import { stage, sheet, createRider, PRO_LOADOUT, DEFAULT_LOADOUT, FULL } from './rider-stage.js';
import { createBike } from '../src/models/bike.js';
import { pose } from './rider-ride.js';
/** Yakın planlar. Görünüm: 0 el/kol, 1 arka gövde, 2 ayak, 3 kucak. */
export default function (C) {
  stage(C); const lo = C.view % 2 ? FULL : DEFAULT_LOADOUT, r = createRider(lo), b = createBike(lo); C.scene.add(r.group, b.group); const V = (from, at, fov, p = {}, s = {}) => ({ from, at, fov, before: () => pose(r, b, p, s) });
  const S = [
    [V([1.5, 1.6, 2.2], [0.1, 1.15, 0.2], 28), V([0.9, 1.25, 1.1], [0.36, 1.0, 0.3], 16, { brake: 1 }), V([-1.3, 1.5, 0.9], [-0.3, 1.0, 0.3], 18), V([-1.2, 2.2, -1.8], [0, 1.1, -0.1], 26), V([0, 1.5, -2.6], [0, 1.0, -0.1], 26), V([1.6, 0.5, 0.7], [0.1, 0.35, -0.1], 24)],
  ][0];
  return sheet(C, 3, 2, S);
}
