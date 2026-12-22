import { stage, sheet, createRider, PRO_LOADOUT, DEFAULT_LOADOUT, FULL } from './rider-stage.js';
/** Ayakta duruş: görünüm 0 başlangıç, 1 profesyonel, 2 tam zırh, 3 bağlama duruşu, 4+ yakın plan. */
export default function (C) {
  stage(C); const v = C.view, lo = [DEFAULT_LOADOUT, PRO_LOADOUT, FULL, DEFAULT_LOADOUT][v % 4], t0 = performance.now(), r = createRider(lo); console.log('kurulum ms', (performance.now() - t0).toFixed(0), 'üçgen', r.tris, 'çağrı', r.drawCalls);
  C.scene.add(r.group); if (v !== 3) for (let i = 0; i < 60; i++) r.update({ dt: 1 / 60, mode: 'walk', walk: { speed: 0, grounded: true, vy: 0 } });
  const at = [0, 0.92, 0], d = 4.2; return sheet(C, 4, 1, [{ from: [0, 1.1, d], at }, { from: [-d * 0.7, 1.3, d * 0.7], at }, { from: [d, 1.1, 0], at }, { from: [d * 0.6, 1.4, -d * 0.8], at }]);
}
