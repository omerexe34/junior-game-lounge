import { AXIS, MACKA_STAIRS } from './macka-plan.js';
const head = id => MACKA_STAIRS.find(s => s.id === id), len = s => s.bottom.z - s.z;
const jump = (id, stair, name, desc, dif, v, dx, from, to, w = 8.6) => { const s = head(stair), m = s.z + (from + to) / 2; return { id, name, desc, dif, at: [AXIS + dx, s.z], y: s.y, v, kicker: null, bare: true, feat: dif === 5, size: { 5: 3, 3: 2, 2: 1 }[dif], w, to: { x: AXIS + dx, z: m, w, d: to - from } }; };
/** Üç kolu birden aşmak: üçüncü kolun son üç basamağına ya da ötesine inmek. İkili: ikinci sahanlıktan üçüncü kolun içine. */
const uclu = s => [len(s) - 0.2, len(s) + 14], ikili = s => { const p = s._parts; return [p[3].z0 - s.z + 0.2, len(s) - 1.2]; };
/** town-data.js TRANSFERS ile aynı biçim. Merdiven boştur: rampa, boya, bayrak yoktur (bare); çıplak tuğla kenardan hız ve zıplayışla uçulur. w: merdivenin bütün eni sayılır, çizgi aranmaz. feat: marifet ister, yardım oraya taşımaz ve kutunun dışına ineni saymaz. size: bir uçuşta aşılan kol sayısı, ekranda adıyla söylenir. */
export const MACKA_TRANSFERS = [
  jump('macka1', 'm1', 'Maçka Triple', 'Three flights in one jump', 5, 13, 0, ...uclu(head('m1'))), jump('macka1b', 'm1', 'Maçka Double', 'Two flights, land on the third', 3, 9.5, 0, ...ikili(head('m1'))),
  jump('macka2', 'm2', 'Maçka Single', 'One flight, get ready for three', 2, 7, 0, 3, 24),
  jump('macka3', 'm3', 'Maçka Last Triple', 'Three more, down to the square', 5, 13, 0, ...uclu(head('m3'))), jump('macka3b', 'm3', 'Maçka Last Double', 'Two flights, then the square', 3, 9.5, 0, ...ikili(head('m3'))),
];
