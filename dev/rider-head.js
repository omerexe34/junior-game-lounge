import { stage, sheet, createRider, PRO_LOADOUT, DEFAULT_LOADOUT, FULL } from './rider-stage.js';
/** Baş yakın plan: 0 bere, 1 zirve dh, 2 karbon, 3 yarım kask + şeffaf gözlük. */
export default function (C) {
  stage(C); const lo = [DEFAULT_LOADOUT, PRO_LOADOUT, FULL, { ...DEFAULT_LOADOUT, helmet: 'he_yarim', goggles: 'go_seffaf', jersey: 'je_cizgi' }, { ...PRO_LOADOUT, helmet: 'he_ff2', goggles: 'go_yok' }][C.view], r = createRider(lo); console.log(r.parts);
  C.scene.add(r.group); for (let i = 0; i < 9; i++) r.update({ dt: 1 / 60, mode: 'walk', walk: { speed: 0, grounded: true, vy: 0 } });
  const h = r.headPos, at = [h.x, h.y - 0.02, h.z], V = (a, e, d = 1.25) => ({ from: [at[0] + Math.sin(a) * Math.cos(e) * d, at[1] + Math.sin(e) * d, at[2] + Math.cos(a) * Math.cos(e) * d], at, fov: 21 });
  return sheet(C, 3, 2, [V(0, 0.05), V(0.75, 0.1), V(1.57, 0.05), V(2.4, 0.25), V(3.14, 0.1), V(0.5, 0.75)]);
}
