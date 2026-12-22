// Dükkân sahnesi: her görünüm bir bölüm. --views 14; son görünümler dükkân arayüzüyle birlikte.
import { createShowroom } from '../src/ui/showroom.js';
import { SLOTS, PRO_LOADOUT, DEFAULT_LOADOUT } from '../src/data/catalog.js';
export default async function ({ renderer, view, size }) {
  await document.fonts.ready; const s = SLOTS[view % 13].id, r = createShowroom({ renderer, quality: { level: 'high' } }); window.r = r;
  r.setInset(size[0] < size[1] ? { bottom: size[1] * 0.6 } : { right: size[0] * 0.35 }); r.resize(size[0], size[1]); r.setLoadout(view % 2 ? { ...PRO_LOADOUT, bike: 'ida' } : view === 0 ? PRO_LOADOUT : { ...PRO_LOADOUT, bike: 'firtina', helmet: 'he_karbon', armor: 'ar_zirh', jersey: 'je_junior', pants: 'pt_kor' }); if (view === 13) r.setLoadout(DEFAULT_LOADOUT); r.focus(s);
  for (let i = 0; i < 200; i++) r.update(1 / 30); let t = performance.now(); r.render(); renderer.getContext().finish(); return r;
}
