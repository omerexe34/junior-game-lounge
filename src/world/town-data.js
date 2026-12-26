import { LEVEL as L, QUAY, RISE, STAIRS, edgeZ } from './town-plan.js';
const Q = Math.PI / 4, S = id => STAIRS.find(s => s.id === id), H = n => n * RISE;
/** İniş kutusu: merdivenin başından a..b metre aşağısı. dx: eksenden kaçış. */
const on = (id, a, b, dx = 0, w = 7) => { const s = S(id), m = (a + b) / 2; return { x: s.x + dx + Math.sin(s.yaw || 0) * m, z: s.z + Math.cos(s.yaw || 0) * m, w: Math.min(w, s.w - 0.4), d: b - a }; };
/** Sokağın ucundan aşağıdaki merdivene: dudakta ahşap rampa, inişi merdivenin orta ve alt yarısı. */
const lip = (id, name, desc, dif, v, dx, kicker = { h: 0.5, d: 2.2 }, to = [3, 13.4]) => { const s = S(id); return { id, name, desc, dif, at: [s.x + dx, s.z], y: s.y, v, kicker, to: on(id, ...to, dx, 6) }; };
/** İkiz merdiven: geciken kolun sahanlığından yanındaki kola. */
const zip = (k, name) => { const e = k % 2 ? -1 : 1, a = S('z' + k + (e > 0 ? 'a' : 'b')), b = S('z' + k + (e > 0 ? 'b' : 'a')); return { id: 'zip' + k, name, desc: 'Off the landing, onto the other stairs', dif: 3, at: [a.x + e * (a.w / 2 - 0.1), a.z + 4.7], yaw: e * 0.5, y: a.y - H(8), v: 6.8, hop: true, early: 2, to: on(b.id, 7, 15) }; };
/** Sahanlıktan sokağın üstünden sonraki merdivene. */
const over = (k, name, desc, dif, v, next, kicker, to) => { const s = S('o' + k), n = s.go[0]; return { id: 'over' + k, name, desc, dif, at: [s.x + 2.7, s.z + n * 0.34 + s.go[1].land], y: s.y - H(n), v, kicker, to: on(next, ...to, 2.2, 5) }; };
/** Merdiven köşede döner, sen düz gidersin: sokağın üstünden merdiven bloğuna. */
const straight = (k, name, desc) => { const s = S('e' + k), n = s.go[0], b = S('e' + k + 'b'); return { id: 'elbow' + k, name, desc, dif: 3, at: [s.x, s.z + n * 0.34 + s.w], y: s.y - H(n), v: 6.6, to: on(b.id, 0.6, 9, 0, 6) }; };
/** Dam terasından sokağın üstünden merdivene. */
const roof = (id, name, desc, dif, v, next, to) => { const s = S(id), n = s.go[0]; return { id: 'roof' + id.slice(1), name, desc, dif, at: [s.x, s.z + n * 0.34 + s.go[1].land], y: s.y - H(n), v, to: next ? on(next, ...to, 0, 8) : to }; };
/**
 * Transferler. at: kalkış dudağı [x, z], yaw uçuş yönü, y kalkış kotu, to: iniş kutusu {x, z, w, d, y: yaklaşık kot}.
 * early: sahanlıktan kırılan kalkışlarda, sahanlığa inen basamaklardan bu kadar metre erken uçan da sayılır (kolay düzey).
 * kicker {h, d}: dudaktaki ahşap rampa. v: gereken en düşük hız. lane: ev yerleşiminin boş bıraktığı koridor uçuşunkinden başkaysa.
 * Her satır tests/town.test.mjs içinde v .. 1.35v aralığında gerçek çarpışmayla denenir.
 */
export const TRANSFERS = [
  lip('c9', 'First Flight', 'Off the street, onto the stairs', 1, 6.5, 4.2), lip('c8', 'Rooster Tail', 'The long flight below Upper Town', 1, 6.5, -4.2), lip('c7', 'Lantern Lip', 'Short stairs, short flight', 2, 6.2, 4.2, { h: 0.4, d: 2 }, [2.6, 11]),
  lip('c5', 'Boulevard Jump', 'Between the cars, down the stairs', 2, 6.5, -4.2), lip('c4', 'Old Town Jump', 'Off the wall into Old Town', 2, 6.5, 4.2, { h: 0.45, d: 2 }, [2.8, 12.4]), lip('c3', 'Clock Drop', 'Down to Clock Square', 2, 6.8, -4.2), lip('c2', 'Market Jump', 'Over the market steps', 2, 6.5, 4.2, { h: 0.45, d: 2 }, [2.8, 12.4]),
  lip('c1', 'Grand Stairs', 'Over the landing to the second flight', 3, 8.4, 5.2, { h: 0.5, d: 2.2 }, [6.9, 21.3]), { ...lip('c1', 'Grand Leap', 'Two landings in one flight', 5, 11.6, -4.8, { h: 0.42, d: 2.6 }, [13.5, 21.4]), id: 'c1b' },
  zip(10, 'Zipper One'), zip(9, 'Zipper Two'), zip(8, 'Zipper Three'), zip(7, 'Zipper Four'), zip(6, 'Zipper Five'), zip(5, 'Zipper Six'), zip(4, 'Zipper Seven'), zip(3, 'Zipper Eight'), zip(2, 'Zipper Nine'), zip(1, 'Zipper Ten'),
  over(10, 'Overpass', 'From the landing, over the street', 4, 10.4, 'o9', { h: 0.62, d: 2.6 }, [0.6, 14.6]), over(8, 'Second Overpass', 'Over the street, onto the next stairs', 4, 10.4, 'o7', { h: 0.62, d: 2.6 }, [0.6, 11.9]), over(6, 'Road Gap', 'Over the cars, onto the stairs', 5, 11.6, 'o5', { h: 0.7, d: 2.8 }, [0.6, 14.6]), over(4, 'Third Overpass', 'Over the awnings, onto the stairs', 4, 10.4, 'o3', { h: 0.62, d: 2.6 }, [0.6, 16]),
  straight(10, 'Straight On', 'The stairs turn, you do not'), straight(8, 'Missed Turn', 'Out of the corner, over the alley'), straight(5, 'No Left Turn', 'Out of the corner, over the alley'), straight(3, 'Shortcut', 'The fast way to Clock Square'),
  roof('r10', 'Roof Terrace', 'From the terrace, over the street', 3, 7.2, 'r9', [1, 10]), roof('r8', 'Roof to Roof', 'One roof to the next', 3, 7, null, { x: -72, z: -16.6, w: 8, d: 7 }), { id: 'roof8b', name: 'Off the Bakery', desc: 'Bakery roof, street, stairs', dif: 4, at: [-72, -13.6], y: L[7] + 3, v: 7.2, to: on('r7', 1, 10, 0, 8) },
  roof('r4', 'Tile Drop', 'From the terrace onto the long stairs', 3, 7, 'r3', [1, 11]), roof('r2', 'Fish Market', 'Off the market roof, down to the harbour', 3, 7, 'r1', [0.8, 8]),
  { id: 'iskele', name: 'Pier Gap', desc: 'Pier to pontoon, sea between', dif: 2, at: [9.2, 183], y: 2.6, v: 6.6, kicker: { h: 0.4, d: 1.8 }, to: { x: 9, z: 191, w: 4, d: 9 } },
  { id: 'mavna', name: 'Barge Drop', desc: 'From the quay onto the barge', dif: 3, at: [46, 176], y: L[0], v: 7.4, kicker: { h: 0.7, d: 2.4 }, to: { x: 46, z: 184.6, w: 5.4, d: 9 } },
];

/**
 * "Top to Harbour" yarışının sonu: rıhtımın kenarında, iki babanın arasında ahşap rampa. Bitiş takı dudağındadır, sürücü denize uçar (game/finale.js).
 * x, z: dudağın ortası, uçuş yönü güney; w, d, h: rampanın eni, boyu, yüksekliği. Büyük Merdiven'in tam karşısıdır.
 * run: Cascade'in son düzlüğü [x, z]. shore: denizden çıkanın konacağı yer [x, z, yön].
 */
export const FINALE = { x: 0, z: QUAY, y: L[0], yaw: 0, w: 3.6, d: 3.4, h: 0.9, run: [[0, 160], [0, 170.5], [0, 175.7]], shore: [-7, 172, -2 * Q] };

/** Elle yerleştirilen yapılar: transfer damları ve hikâyesi olan binalar. role adları town.js'te kullanılır. */
export const SPECIAL = [
  { id: 'garaj', x: 21, z: -115.4, w: 10, d: 8, floors: 2, roof: 'gable', y: S('skygate').y, wall: 'plaster', color: '#fbf7ee', shop: { sign: 'GARAGE 48', awning: false, color: '#2d6ea6' }, plain: ['back'], balcony: false },
  { id: 'dukkan', x: -14.8, z: edgeZ(6, 0) + 4.52, w: 12, d: 9, floors: 2, roof: 'gable', k: 5, hide: { back: L[6] }, wall: 'plaster', color: '#fbf7ee', shop: { sign: 'THE BIKE SHOP', sub: 'bikes · repairs · gear', awning: '#ffc629', color: '#1747a6', signColor: '#1747a6' }, balcony: false },
  { id: 'firin', x: -72, z: -17.1, w: 9, d: 7, floors: 1, roof: 'flat', flat: true, k: 7, shop: { sign: 'BAKERY', awning: false, color: '#8f4038' } },
];

/** Teslimat kapıları: [ad, x, z]. Ev ve bahçe yerleşimi bunların önünü boş bırakır. */
export const DELIVERIES = [
  ['The Bike Shop', -15, 20], ['Upper Town', 16, -70], ['Lantern Hill', -20, -20], ['The Bakery', -66, -4], ['Old Town', 48, 80], ['Clock Square', 5, 106.5], ['The Market', -28, 132], ['Lighthouse', -62, 191],
];
