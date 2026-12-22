import { stage, sheet, createRider, PRO_LOADOUT, FULL, DEFAULT_LOADOUT } from './rider-stage.js';
/** lod=1 yayalar ve bütün formalar/pantolonlar. 0: uzak model, 1-2: forma ve pantolon desenleri (ön/arka) */
export default function (C) {
  stage(C); const D = DEFAULT_LOADOUT, J = [['je_tisort', 'pt_kot'], ['je_cizgi', 'pt_sort', 'pa_yumusak'], ['je_korfez', 'pt_dh'], ['je_kor', 'pt_kor'], ['je_junior', 'pt_beyaz'], ['je_siyah', 'pt_sort', 'pa_sert']], L = J.map(([jersey, pants, pads = 'pa_yok'], i) => ({ ...D, jersey, pants, pads, gloves: i % 2 ? 'gl_kor' : 'gl_yok', shoes: ['sh_spor', 'sh_flat', 'sh_dh'][i % 3], armor: i === 2 ? 'ar_yelek' : 'ar_yok', helmet: i ? 'he_yarim' : 'he_bere' }));
  const list = C.view ? L : [D, PRO_LOADOUT, FULL, L[1], { ...D, jersey: { id: 'x', sleeve: 'short', pattern: 'plain', colors: ['#c72a78', '#fff'] }, pants: L[1].pants }, L[4]];
  list.forEach((l, i) => { const r = createRider(l, { lod: C.view ? 0 : 1, look: i === 4 && !C.view ? { hair: '#7a4a22', skin: '#e8b48c' } : {} }); r.group.position.x = (i - 2.5) * 0.95; r.group.rotation.y = C.view === 2 ? Math.PI : 0.3; for (let k = 0; k < 40 + i * 9; k++) r.update({ dt: 1 / 60, mode: 'walk', walk: { speed: C.view ? 0 : 1.6, grounded: true, vy: 0 } }); C.scene.add(r.group); console.log(i, r.tris); });
  return sheet(C, 1, 1, [{ from: [0, 1.3, 8], at: [0, 0.9, 0], fov: 25 }]);
}
