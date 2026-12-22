// Bölüm değişimi: bisikletten kaska geçişin ara kareleri (son görünüm: geri dönüş).
import { createShowroom } from '../src/ui/showroom.js'; import { PRO_LOADOUT } from '../src/data/catalog.js';
export default async function ({ renderer, view, size }) {
  const r = createShowroom({ renderer, quality: { level: 'high' } }); r.setInset({ right: size[0] * 0.35 }); r.resize(size[0], size[1]); r.setLoadout(PRO_LOADOUT); r.focus('bike'); const run = s => { for (let i = 0; i < s * 60; i++) r.update(1 / 60); };
  run(4); r.focus('helmet'); if (view < 5) run([0.2, 0.45, 0.7, 1, 1.6][view]); else { run(3); r.focus('bike'); run(0.5); } return r;
}
