import { stage, sheet, createRider, PRO_LOADOUT, FULL } from './rider-stage.js';
/** Bütçeyi en çok zorlayan karışımların yakın çekimi: yarım kask/bere + zırh, yelek, yumuşak dizlik. */
export default function (C) {
  stage(C); const L = [{ ...PRO_LOADOUT, helmet: 'he_yarim', armor: 'ar_yelek', pads: 'pa_yumusak', pants: 'pt_sort' }, { ...FULL, helmet: 'he_bere', goggles: 'go_seffaf' }, { ...PRO_LOADOUT, helmet: 'he_yarim', armor: 'ar_yelek', jersey: 'je_junior', pads: 'pa_yumusak', pants: 'pt_beyaz', gloves: 'gl_yok' }];
  L.forEach((l, i) => { const r = createRider(l); r.group.position.x = i * 6; for (let k = 0; k < 40; k++) r.update({ dt: 1 / 60, mode: 'walk', walk: { speed: 0, grounded: true, vy: 0 } }); C.scene.add(r.group); });
  return sheet(C, 3, 2, [0, 1, 2].map(i => ({ from: [i * 6 + 1, 1.7, 2.6], at: [i * 6, 1.35, 0], fov: 24 })).concat([0, 1, 2].map(i => ({ from: [i * 6 + 1, 0.8, 2.6], at: [i * 6, 0.55, 0], fov: 26 }))));
}
