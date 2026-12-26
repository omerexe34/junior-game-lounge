import { LEVEL as L, QUAY, RISE, STAIRS, edgeZ } from './town-plan.js';
const Q = Math.PI / 4, S = id => STAIRS.find(s => s.id === id), H = n => n * RISE;
/** İniş kutusu: merdivenin başından a..b metre aşağısı. dx: eksenden kaçış. */
const on = (id, a, b, dx = 0, w = 7) => { const s = S(id), m = (a + b) / 2; return { x: s.x + dx + Math.sin(s.yaw || 0) * m, z: s.z + Math.cos(s.yaw || 0) * m, w: Math.min(w, s.w - 0.4), d: b - a }; };
/** Sokağın ucundan aşağıdaki merdivene: dudakta ahşap rampa, inişi merdivenin orta ve alt yarısı. Cascade'de rampalar ortadadır: düz giden her merdivene havadan girer, kenardan giden yuvarlanır. */
const lip = (id, name, desc, dif, v, dx, kicker = { h: 0.5, d: 2.2 }, to = [3, 13.4]) => { const s = S(id); return { id, name, desc, dif, at: [s.x + dx, s.z], y: s.y, v, kicker, to: on(id, ...to, dx, 6) }; };
/**
 * Cascade'in sağında ustanın yolu: basamakların üstüne kurulu ahşap köprü, ucu rampa. n. basamaktan düz çıkar, sokağın üstünden, tekeri sokağa değdirmeden sonraki merdivene uçulur.
 * Boşluk (gap) hep aynıdır: köprü geniş sokaklarda kaldırımın üstüne uzar, böylece bütün atlayışlar aynı hızla ve aynı ritimle gelir.
 */
const high = (k, name, desc, { n = 18, to = 9 } = {}, gap = 9, h = 0.75, d = 2.8) => { const s = S('c' + k), m = s.go[0] - n, z = S('c' + (k - 1)).z - gap; return { id: 'high' + k, name, desc, dif: 4, at: [-4.7, z], y: s.y - H(m), v: 8.6, hop: true, kicker: { h, d, w: 2.8, deck: z - d - s.z - m * s.run }, to: on('c' + (k - 1), 0.4, to, -4.7, 4.4) }; };
/** Bahçe basamakları: sahanlıktan dar sokağın üstünden sonraki merdivene. */
const garden = (k, name, desc, to) => { const s = S('g' + k), n = s.go[0]; return { id: 'garden' + k, name, desc, dif: 3, at: [s.x + 1.15, s.z + n * s.run + s.go[1].land], y: s.y - H(n), v: 7, hop: true, kicker: { h: 0.45, d: 2, w: 2.2 }, to: on('g' + (k === 7 ? 6 : k - 1), 0.4, to, 0, 4.6) }; };
const C = { h: 0.5, d: 2.2, w: 3.2 };
/** İkiz merdiven: geciken kolun sahanlığından yanındaki kola. */
const zip = (k, name) => { const e = k % 2 ? -1 : 1, a = S('z' + k + (e > 0 ? 'a' : 'b')), b = S('z' + k + (e > 0 ? 'b' : 'a')); return { id: 'zip' + k, name, desc: 'Off the landing, across the gap', dif: 3, at: [a.x + e * (a.w / 2 - 0.1), a.z + 4.7], yaw: e * 0.5, y: a.y - H(8), v: 6.8, hop: true, early: 2, to: on(b.id, 7, 15) }; };
/** Overpass: sahanlığın ortasından sokağın üstünden sonraki merdivenin ortasına; düz giden uçar, kenardan giden basamaklardan iner. deck: rampayı kaldırımın üstüne uzatan köprü (bulvarda). */
const over = (k, name, desc, to, { dif = 4, v = 9, deck } = {}) => { const s = S('o' + k), n = s.go[0], d = 2.6; return { id: 'over' + k, name, desc, dif, at: [s.x, s.z + n * s.run + s.go[1].land + (deck ? deck + d : 0)], y: s.y - H(n), v, hop: true, kicker: { h: 0.62, d, w: 2.8, deck }, to: on('o' + (k - 1), 0.4, to, 0, 6) }; };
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
  // A, Cascade: her basamağın başında ortada bir rampa. Kenarda (sağda) ustanın köprüleri: sokağa hiç değmeden iki merdiven birden
  lip('c10', 'Sky Step', 'First street, first stairs', 1, 6.2, 0, { h: 0.42, d: 2, w: 3.2 }, [2.4, 12.6]), lip('c9', 'First Flight', 'Off the street, onto the stairs', 1, 6.5, 0, C), lip('c8', 'Rooster Tail', 'The long flight below Upper Town', 1, 6.5, 0, C), lip('c7', 'Lantern Lip', 'Short stairs, short flight', 2, 6.2, 0, { h: 0.4, d: 2, w: 3.2 }, [2.6, 11]), lip('c6', 'Shop Window', 'Past the bikes, down the stairs', 2, 6.5, 0, C),
  lip('c5', 'Boulevard Jump', 'Between the cars, down the stairs', 2, 6.5, 0, C), lip('c4', 'Old Town Jump', 'Off the wall into Old Town', 2, 6.5, 0, { h: 0.45, d: 2, w: 3.2 }, [2.8, 12.4]), lip('c3', 'Clock Drop', 'Down to Clock Square', 2, 6.8, 0, C), lip('c2', 'Market Jump', 'Over the market steps', 2, 6.5, 0, { h: 0.45, d: 2, w: 3.2 }, [2.8, 12.4]),
  lip('c1', 'Grand Stairs', 'Clear the landing, hit flight two', 3, 8.4, 0, C, [6.9, 21.3]), { ...lip('c1', 'Grand Leap', 'Two landings in one flight', 5, 11.6, -4.8, { h: 0.42, d: 2.6 }, [13.5, 21.4]), id: 'c1b' },
  high(10, 'High Road', 'From stairs to stairs, right over the street'), high(9, 'Clean Tyres', 'A whole street, and none of it touched'), high(8, 'Lantern Leap', 'Over the street, into Lantern Hill', { to: 8 }), high(7, 'No Parking', 'Nobody stops here', { n: 12 }), high(6, 'Rush Hour', 'Over the cars on the boulevard'), high(5, 'Postcard', 'The whole harbour under your wheels', { to: 8 }), high(4, 'Old Town Express', 'Straight on, over the next street', { n: 16 }), high(3, 'Stop the Clock', 'Over the edge of Clock Square'),
  zip(10, 'Zipper One'), zip(9, 'Zipper Two'), zip(8, 'Zipper Three'), zip(7, 'Zipper Four'), zip(6, 'Zipper Five'), zip(5, 'Zipper Six'), zip(4, 'Zipper Seven'), zip(3, 'Zipper Eight'), zip(2, 'Zipper Nine'), zip(1, 'Zipper Ten'),
  over(10, 'Overpass', 'From the landing, over the street', 10), over(9, 'Flyover', 'Land, roll, fly again', 11.4), over(8, 'Second Overpass', 'Over the street, onto more stairs', 7.6), over(7, 'Skywalk', 'Short stairs, same big street', 11), over(6, 'Road Gap', 'Over the cars, onto the stairs', 10, { dif: 5, v: 9.4, deck: 2.2 }), over(5, 'Long Shadow', 'Your shadow takes the street', 9), over(4, 'Third Overpass', 'Over the awnings, onto the stairs', 11.4), over(3, 'Grand Overpass', 'From Old Town to the market', 9), over(2, 'Last Overpass', 'One more, then the harbour', 7.8),
  straight(10, 'Straight On', 'The stairs turn, you do not'), straight(8, 'Missed Turn', 'Out of the corner, straight on'), straight(5, 'No Left Turn', 'Out of the corner, straight on'), straight(3, 'Shortcut', 'The fast way to Clock Square'),
  lip('e9', 'Wide Open', 'Twenty metres of stairs to land on', 2, 6.5, -5), lip('e7', 'Lamplighter', 'Wide stairs, take your pick', 2, 6.2, 4, { h: 0.4, d: 2 }, [2.6, 11]), lip('e4', 'Washing Day', 'Under the lines, onto the stairs', 2, 6.5, -5, { h: 0.45, d: 2 }, [2.8, 12.4]), lip('e2', 'Last Orders', 'One more before the harbour', 2, 6.5, 4, { h: 0.45, d: 2 }, [2.8, 12.4]),
  roof('r10', 'Roof Terrace', 'From the terrace, over the street', 3, 7.2, 'r9', [1, 10]), roof('r8', 'Roof to Roof', 'One roof to the next', 3, 7, null, { x: -72, z: -16.6, w: 8, d: 7 }), { id: 'roof8b', name: 'Off the Bakery', desc: 'Bakery roof, street, stairs', dif: 4, at: [-72, -13.6], y: L[7] + 3, v: 7.2, to: on('r7', 1, 10, 0, 8) },
  lip('r6', 'Chimney Sweep', 'Between the roofs, down the stairs', 2, 6.5, 0), lip('r5', 'Tin Roof', 'Off the boulevard, onto the stairs', 2, 6.5, 0), roof('r4', 'Tile Drop', 'Off the terrace, down long stairs', 3, 7, 'r3', [1, 11]), roof('r2', 'Fish Market', 'Market roof down to the harbour', 3, 7, 'r1', [0.8, 8]),
  garden(7, 'Garden Gate', 'Stairs, a lane, more stairs', 9.6), garden(5, 'Orange Row', 'Over the lane, onto the stairs', 11), garden(4, 'Fig Tree', 'Over the lane, onto the stairs', 13), garden(3, 'Watering Can', 'Over the lane, onto the stairs', 11), garden(2, 'Garden Party', 'The last lane, the longest stairs', 12),
  // Cat Alley: sokak döner, düz giden dama iner; damın ucundan sokağın üstünden aşağıdaki dar merdivene
  { id: 'cat5', name: 'Cat Burglar', desc: 'The alley turns, the roof does not', dif: 3, at: [-106, 46.8], y: L[5] - H(16), v: 6, to: { x: -106, z: 52.9, w: 7, d: 6.6 } }, { id: 'cat5b', name: 'Nine Lives', desc: 'Off the roof, over the street', dif: 4, at: [-106, 56.5], y: L[4] + 3, v: 7.2, kicker: { h: 0.4, d: 2 }, to: on('y4', 0.6, 8, 0, 4) },
  { id: 'clock', name: 'Clock Hip', desc: 'Off the square, sideways onto the stairs', dif: 3, at: [-13.4, 114], yaw: -0.75, y: L[2], v: 6.6, kicker: { h: 0.45, d: 2 }, to: { x: -18.6, z: 118.4, w: 8, d: 7, yaw: -2 * Q } },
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
  { id: 'kedi', x: -106, z: 53, w: 8, d: 7, floors: 1, roof: 'flat', flat: true, k: 4, shop: { sign: 'LAUNDRY', awning: false, color: '#1f5f8b' } },
  { id: 'firin', x: -72, z: -17.1, w: 9, d: 7, floors: 1, roof: 'flat', flat: true, k: 7, shop: { sign: 'BAKERY', awning: false, color: '#8f4038' } },
];

/** Teslimat kapıları: [ad, x, z]. Ev ve bahçe yerleşimi bunların önünü boş bırakır. */
export const DELIVERIES = [
  ['The Bike Shop', -15, 20], ['Upper Town', 16, -70], ['Lantern Hill', -20, -20], ['The Bakery', -66, -4], ['Old Town', 48, 80], ['Clock Square', 5, 106.5], ['The Market', -28, 132], ['Lighthouse', -62, 191],
];
