import { AXIS, MACKA_STAIRS } from './macka-plan.js';
const head = id => MACKA_STAIRS.find(s => s.id === id), K3 = { h: 0.62, d: 2.4, w: 2.8 }, K2 = { h: 0.36, d: 1.9, w: 2.2 };
const jump = (id, stair, name, desc, dif, v, dx, kicker, from, to) => { const s = head(stair), m = s.z + (from + to) / 2; return { id, name, desc, dif, at: [AXIS + dx, s.z], y: s.y, v, kicker, to: { x: AXIS + dx, z: m, w: 4, d: to - from } }; };
/** town-data.js TRANSFERS ile aynı biçim. Ortadaki rampa üçünü birden aşar, sağdaki alçak rampa ikisini; soldan yuvarlanarak inilir. */
export const MACKA_TRANSFERS = [
  jump('macka1', 'm1', 'Maçka Triple', 'Three flights in one jump', 4, 9.6, 0, K3, 9.6, 17.6), jump('macka1b', 'm1', 'Maçka Double', 'Two flights, land on the third', 2, 7.4, -3.1, K2, 7.4, 13.4),
  jump('macka2', 'm2', 'Maçka Single', 'One flight, get ready for three', 2, 7.4, 0, { h: 0.42, d: 2, w: 2.8 }, 2.4, 9.4),
  jump('macka3', 'm3', 'Maçka Last Triple', 'Three more, down to the square', 4, 9.6, 0, K3, 9.6, 17.6), jump('macka3b', 'm3', 'Maçka Last Double', 'Two flights, then the square', 2, 7.4, -3.1, K2, 7.4, 13.4),
];
