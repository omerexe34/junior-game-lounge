/**
 * Bisikletin ekleri ve sürücünün çantası, boyunluğu, çorabı. Kurallar catalog.js'teki gibidir; buradaki price doğrudan Coin'dir. Her yuvanın ilk maddesi "yok"tur ve bedavadır.
 * Bisiklet ekleri sürücüyle gelir: bisiklet değişince yenisine takılır (FACTORY yuvaları gibi bisiklette kalmaz). Biçimler: models/ek-kit.js, resimler: models/ek-art.js, sürücününkiler: models/gear/canta.js.
 */
export const EXTRA_SLOTS = [
  { id: 'plate', name: 'Number plate', group: 'ek' },
  { id: 'fender', name: 'Mudguard', group: 'ek' },
  { id: 'carry', name: 'Bottle and tools', group: 'ek' },
  { id: 'light', name: 'Lights', group: 'ek' },
  { id: 'bell', name: 'Bell', group: 'ek' },
  { id: 'sticker', name: 'Frame stickers', group: 'ek' },
  { id: 'neck', name: 'Neck brace', group: 'koruma' },
  { id: 'bag', name: 'Bag', group: 'kiyafet' },
  { id: 'socks', name: 'Socks', group: 'kiyafet' },
];
const E = (slot, id, name, price, desc, x) => ({ slot, id, name, price, ...(desc && { desc }), ...x });
// colors: [zemin, ikinci, yazı]; model: levhanın kalıbı, desen: baskısı (ek-art.js PLATE)
const plate = (id, name, price, desc, model, desen, no, ...colors) => E('plate', id, name, price, desc, { model, desen, no, colors });
// keep: sıçrayan çamurun ne kadarı bisiklete ve sürücüye varır (game/mud.js)
const FEND = { kisa: 0.7, uzun: 0.5, 'uzun+': 0.35 };
const fender = (id, name, price, desc, model, ...colors) => E('fender', id, name, price, desc, { model, keep: FEND[model], colors });
// colors: [gövde, baskı ve kayış, yazı]; gidon çantasında üçüncüsü bezin rengi
const carry = (id, name, price, desc, model, yazi, ...colors) => E('carry', id, name, price, desc, { model, yazi, colors });
const light = (id, name, price, desc, model, beam, ...colors) => E('light', id, name, price, desc, { model, beam, colors }); // beam: gece ışığının gücüne çarpan (headlamp.js)
const bell = (id, name, price, desc, model, colors, x) => E('bell', id, name, price, desc, { model, colors, ...x });
const sticker = (id, name, price, desc, model) => E('sticker', id, name, price, desc, { model });
const bag = (id, name, price, desc, style, ...colors) => E('bag', id, name, price, desc, { style, colors });
const neck = (id, name, price, desc, a, b, x) => E('neck', id, name, price, desc, { style: 'halka', guard: 5, colors: [a, b], ...x });
const sock = (id, name, price, desen, a, b, c, yazi) => E('socks', id, name, price, 'Seen with shorts', { desen, colors: [a, b, c], ...(yazi && { yazi }) });
export const EXTRAS = [
  E('plate', 'pl_yok', 'No plate', 0),
  plate('pl_mini', 'Rostrum Mini 7 Yellow', 15, 'Small plate, street style', 'mini', 'duz', '7', '#ffcf1a', '#15161a', '#15161a'),
  plate('pl_mini_mor', 'Rostrum Mini 23 Black', 15, 'Small plate, street style', 'mini', 'duz', '23', '#17181c', '#a86cff', '#f3f1ff'),
  plate('pl_dh_mavi', 'Rostrum Race 14 Blue', 25, 'Stage race look', 'dh', 'serit', '14', '#f6f7f5', '#1457d9', '#101216'),
  plate('pl_dh_kirmizi', 'Rostrum Race 88 Red', 25, 'Stage race look', 'dh', 'serit', '88', '#f6f7f5', '#d8101c', '#101216'),
  plate('pl_dh_dama', 'Rostrum Finish 3 Lime', 30, 'Chequered, for fast riders', 'dh', 'dama', '3', '#d6f21c', '#15171a', '#15171a'),
  plate('pl_mx_kor', 'Rostrum Moto 51 Orange', 35, 'Wide motocross shape', 'mx', 'egik', '51', '#f7f7f4', '#f4560c', '#15161a'),
  plate('pl_mx_alev', 'Rostrum Moto 66 Flames', 40, 'Wide motocross shape', 'mx', 'alev', '66', '#141518', '#ff5a12', '#fff1c4'),
  E('fender', 'fe_yok', 'No mudguard', 0),
  fender('fe_kisa', 'Mudhog Shorty Black', 15, 'Keeps mud off your face', 'kisa', '#1b1c1f', '#5a5e66', '#e9ebee'),
  fender('fe_kisa_beyaz', 'Mudhog Shorty White', 15, 'Keeps mud off your face', 'kisa', '#eef0ee', '#e8500f', '#17181b'),
  fender('fe_uzun', 'Mudhog Full Send Black', 30, 'Long, for wet tracks', 'uzun', '#1b1c1f', '#c8f018', '#c8f018'),
  fender('fe_uzun_kirmizi', 'Mudhog Full Send Red', 30, 'Long, for wet tracks', 'uzun', '#d3141d', '#17181b', '#f8f6f0'),
  fender('fe_set', 'Mudhog Storm Set Black', 45, 'Front and rear pair', 'uzun+', '#1b1c1f', '#2f9bff', '#f1f4f8'),
  fender('fe_set_sari', 'Mudhog Storm Set Yellow', 45, 'Front and rear pair', 'uzun+', '#ffc914', '#17181b', '#17181b'),
  E('carry', 'yu_yok', 'No carrier', 0),
  carry('yu_rulo', 'Dromedary Tool Roll Navy', 30, 'Tools on the top tube', 'rulo', 'DROMEDARY', '#22365c', '#f07a1c', '#f3efe4'),
  carry('yu_rulo_zeytin', 'Dromedary Tool Roll Olive', 30, 'Tools on the top tube', 'rulo', 'DROMEDARY', '#565c33', '#d9c48c', '#efe6c8'),
  carry('yu_tup', 'Dromedary Tube Strap Black', 45, 'Spare tube, pump and lever', 'tup', 'DROMEDARY', '#1d1e21', '#c9ee1c', '#e8eaec'),
  carry('yu_sele', 'Dromedary Saddle Bag Black', 35, 'Small bag under the saddle', 'sele', 'DROMEDARY', '#1f2023', '#d3202a', '#e8eaec'),
  carry('yu_matara', 'Dromedary Feed Bag Sand', 45, 'Bottle at the handlebar', 'matara', 'DROMEDARY', '#dfe6ea', '#1b72d8', '#b59a6a'),
  carry('yu_kafes', 'Dromedary Cage Bottle Clear', 40, 'Wherever your frame has room', 'kafes', 'DROMEDARY', '#dde5e9', '#1b72d8', '#1b72d8'),
  carry('yu_kafes_kor', 'Dromedary Cage Bottle Orange', 40, 'Wherever your frame has room', 'kafes', 'DROMEDARY', '#f0560f', '#17181b', '#f6f4ee'),
  E('light', 'is_yok', 'Standard lamps', 0),
  light('is_ince', 'Lumeno Slim Silver', 90, 'Small light front and rear', 'ince', 1.1, '#b9bec4'),
  light('is_yassi', 'Lumeno Trail 1600 Black', 170, 'Finned body, front and rear', 'yassi', 1.2, '#1a1b1e'),
  light('is_dev', 'Lumeno Nova 3000 Orange', 320, 'Big lamp for night rides', 'dev', 1.35, '#e65a12'),
  E('bell', 'ze_yok', 'No bell', 0),
  bell('ze_can', 'Dingo Brass Dome', 25, 'Ring it, people step aside', 'can', ['#c9973a', '#8f6a26']),
  bell('ze_can_krom', 'Dingo Chrome Dome', 25, 'Ring it, people step aside', 'can', ['#e9edf0', '#aeb4ba'], { krom: 1 }),
  bell('ze_halka', 'Dingo Ring Copper', 40, 'Slim ring, high clear note', 'halka', ['#c4703f', '#24262a']),
  bell('ze_ordek', 'Dingo Duck Yellow', 15, 'Quacks when you press it', 'ordek', ['#ffce12', '#f0700f', '#d8121e']),
  E('sticker', 'et_yok', 'No stickers', 0),
  sticker('et_bomba', 'Slaptag Sticker Bomb', 20, 'Brand stickers everywhere', 'bomba'),
  sticker('et_yildiz', 'Slaptag Stars', 15, 'Stars in frame colours', 'yildiz'),
  sticker('et_simsek', 'Slaptag Lightning', 15, 'Bolts in frame colours', 'simsek'),
  sticker('et_dama', 'Slaptag Chequers', 15, 'Race flag squares', 'dama'),
  sticker('et_kafa', 'Slaptag Skulls', 20, 'Little skulls on tubes', 'kafa'),
  sticker('et_alev', 'Slaptag Flames', 20, 'Flames behind the head tube', 'alev'),
  sticker('et_zebra', 'Slaptag Zebra', 20, 'Wild stripes on tubes', 'zebra'),
  sticker('et_yaris', 'Slaptag Race Lines', 15, 'Clean lines along tubes', 'yaris'),

  E('bag', 'cn_yok', 'No bag', 0, '', { style: 'none' }),
  // style: 'sirt' sırt çantası, 'bel' bel çantası; colors: [bez, cepler, hortum ya da matara]
  bag('cn_sirt', 'Dromedary Chaser 8 Black', 130, 'Small backpack with water hose', 'sirt', '#24272c', '#e8641c', '#2f7fd6'),
  bag('cn_sirt_kum', 'Dromedary Chaser 8 Sand', 130, 'Small backpack with water hose', 'sirt', '#b9a47a', '#3b4a34', '#2b2e33'),
  bag('cn_sirt_mavi', 'Dromedary Chaser 8 Teal', 130, 'Small backpack with water hose', 'sirt', '#11646e', '#f3c21b', '#e9ecee'),
  bag('cn_bel', 'Dromedary Podium Belt Black', 75, 'Hip pack with a bottle', 'bel', '#24272c', '#3a3e45', '#d5202b'),
  bag('cn_bel_kor', 'Dromedary Podium Belt Orange', 75, 'Hip pack with a bottle', 'bel', '#e4571a', '#23262b', '#dfe6ea'),
  bag('cn_bel_zeytin', 'Dromedary Podium Belt Olive', 75, 'Hip pack with a bottle', 'bel', '#575d35', '#c9b27b', '#f0c420'),
  E('neck', 'bo_yok', 'No neck brace', 0, '', { style: 'none' }),
  neck('bo_siyah', 'Lett Collar Black', 290, 'Guards the neck in crashes', '#1d2024', '#d9202b'),
  neck('bo_beyaz', 'Lett Collar White', 290, 'Guards the neck in crashes', '#eef0ee', '#1b62d8'),
  neck('bo_karbon', 'Lett Collar Carbon Lime', 560, 'Lighter, for race days', '#1a1b1e', '#c8ee1b', { guard: 7, carbon: 1 }),
  E('socks', 'co_duz', 'Plain Socks', 0, 'Matches your shoes'),
  // desen: canta.js corap; uzun paçada görünmez
  sock('co_halka', 'Rox Crew Stripes White', 15, 'halka', '#f1efe8', '#d3202a', '#1b3f9c'),
  sock('co_blok', 'Rox Crew Block Navy', 15, 'blok', '#1c2a4a', '#f4c21b', '#f1efe8', 'ROX'),
  sock('co_cizgi', 'Bambole Hoops Black', 10, 'cizgi', '#17181b', '#c9ee1c', '#c9ee1c'),
  sock('co_damali', 'Bambole Chequer White', 10, 'damali', '#f1efe8', '#17181b', '#17181b', 'STEPDOWN'),
  sock('co_zikzak', 'Bambole Zigzag Teal', 10, 'zikzak', '#0f7d84', '#f6d23a', '#f1efe8'),
  sock('co_nokta', 'Bambole Dots Purple', 10, 'nokta', '#5a2ea6', '#ffd23a', '#ff7ab8'),
];
/** Takılı bir şey yokken yuvalarda duranlar. */
export const EXTRA_DEFAULTS = { plate: 'pl_yok', fender: 'fe_yok', carry: 'yu_yok', light: 'is_yok', bell: 'ze_yok', sticker: 'et_yok', neck: 'bo_yok', bag: 'cn_yok', socks: 'co_duz' };
