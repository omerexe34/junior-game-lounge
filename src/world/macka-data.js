import { AXIS, MACKA_STAIRS } from './macka-plan.js';
const head = id => MACKA_STAIRS.find(s => s.id === id), len = s => s.bottom.z - s.z;
const jump = (id, stair, name, desc, dif, v, size, from, to) => { const s = head(stair), m = s.z + (from + to) / 2, w = s.w - 0.2; return { id, name, desc, dif, at: [s.x, s.z], y: s.y, v, kicker: null, bare: true, el: true, feat: size === s.kol, size, w, to: { x: s.x, z: m, w: w + 0.6, d: to - from } }; };
/** hepsi: merdivenin bütün kollarını aşmak, son basamağın burnuna ya da ötesine inmek. sonkol: sondan bir önceki sahanlığı da geçip son kolun içine. */
const hepsi = s => [len(s) + (s.kol > 2 ? 0.05 : -0.1), len(s) + 14], sonkol = s => [s._parts.at(-1).z0 - s.z + 0.2, len(s) - 1.2];
/** town-data.js TRANSFERS ile aynı biçim. Merdiven boştur: rampa, boya, bayrak yoktur (bare); çıplak tuğla kenardan hız ve zıplayışla uçulur. w: merdivenin bütün eni sayılır, çizgi aranmaz. size: bir uçuşta aşılan kol sayısı, ekranda adıyla söylenir. el: elden zıplanır; hiçbir düzeyde kendiliğinden zıplanmaz, uçuşa dokunulmaz, boyu basış belirler (assist.js hand, physics.js KISA); basmadan aşağı yuvarlanan transfer yapmış sayılmaz. feat: merdivenin bütün kollarını aşmak; marifet ister, yardım oraya taşımaz ve kutunun dışına ineni saymaz. */
export const MACKA_TRANSFERS = [
  jump('macka1', 'm1', 'Maçka Triple', 'Three flights, full speed, long hold', 5, 10.5, 3, ...hepsi(head('m1'))), jump('macka1b', 'm1', 'Maçka Double', 'Two flights, land on the third', 3, 8, 2, ...sonkol(head('m1'))),
  jump('macka2a', 'm2', 'Maçka Middle Double', 'Both flights in one jump', 4, 9, 2, ...hepsi(head('m2'))), jump('macka2b', 'm2', 'Maçka Single', 'One flight, a tap is enough', 2, 5.5, 1, ...sonkol(head('m2'))),
  jump('macka3', 'm3', 'Maçka Last Triple', 'Three more, down to the promenade', 5, 10.5, 3, ...hepsi(head('m3'))), jump('macka3b', 'm3', 'Maçka Last Double', 'Two flights, then the promenade', 3, 8.5, 2, ...sonkol(head('m3'))),
];
