import { AXIS, MACKA_STAIRS } from './macka-plan.js';
const head = id => MACKA_STAIRS.find(s => s.id === id);
const jump = (id, stair, name, desc, dif, v, dx, from, to, w = 8.6) => { const s = head(stair), m = s.z + (from + to) / 2; return { id, name, desc, dif, at: [AXIS + dx, s.z], y: s.y, v, kicker: null, bare: true, w, to: { x: AXIS + dx, z: m, w, d: to - from } }; };
/** town-data.js TRANSFERS ile aynı biçim. Merdiven boştur: rampa, boya, bayrak yoktur (bare); çıplak tuğla kenardan hız ve zıplayışla uçulur. w: merdivenin bütün eni sayılır, çizgi aranmaz. */
export const MACKA_TRANSFERS = [
  jump('macka1', 'm1', 'Maçka Triple', 'Three flights in one jump', 4, 9, 0, 9.6, 18.4), jump('macka1b', 'm1', 'Maçka Double', 'Two flights, land on the third', 2, 7.4, -3.1, 7.4, 13.4, 3.4),
  jump('macka2', 'm2', 'Maçka Single', 'One flight, get ready for three', 2, 7, 0, 2.4, 14.4),
  jump('macka3', 'm3', 'Maçka Last Triple', 'Three more, down to the square', 4, 9, 0, 9.6, 18.4), jump('macka3b', 'm3', 'Maçka Last Double', 'Two flights, then the square', 2, 7.4, -3.1, 7.4, 13.4, 3.4),
];
