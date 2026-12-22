import { stage, sheet, createRider, PRO_LOADOUT, DEFAULT_LOADOUT, FULL } from './rider-stage.js';
/** Yürüme/koşma/zıplama kareleri. 0 yürüyüş yan, 1 koşu yan, 2 koşu 3/4 ön, 3 hava ve duruş */
export default function (C) {
  stage(C); const v = C.view, r = createRider([DEFAULT_LOADOUT, DEFAULT_LOADOUT, PRO_LOADOUT, DEFAULT_LOADOUT][v]); C.scene.add(r.group); const speed = [2.7, 5.6, 5.6, 0][v], at = [0, 0.92, 0]; let n = 0;
  const step = (k, w) => { for (let i = 0; i < k; i++) r.update({ dt: 1 / 60, mode: 'walk', walk: { speed, run: speed > 3, turn: 0, grounded: true, vy: 0, ...w } }); }; step(120, {});
  const air = [[20, {}], [8, { grounded: false, vy: 4 }], [10, { grounded: false, vy: 0.5 }], [12, { grounded: false, vy: -5 }], [20, { grounded: false, vy: -11 }], [5, {}], [9, {}], [70, {}]];
  const stride = (0.78 + 0.33 * speed) / speed * 60 / 8;
  return sheet(C, 4, 2, Array.from({ length: 8 }, (_, i) => ({ from: v === 2 ? [2.6, 1.6, 3.4] : v === 3 ? [2.9, 1.5, 3.1] : [4.4, 1.1, 0.4], at, fov: 27, before() { if (v === 3) step(...air[i]); else { const t = Math.round(stride * (i + 1)); step(t - n, {}); n = t; } } })));
}
