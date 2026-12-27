import { FACTORY, fits as goes, partClass, stockHub, wheelKey } from './parts.js';

/**
 * Kendi bisikletini toplama. Dükkânda her bisikletin iki fiyatı vardır: komple ve yalnız kadro.
 * Dolapta bisikletin kendi kimliği komplesidir, 'kadro.<bisiklet>' yalnız kadrosudur; ikisi birlikte durmaz. Kadroya takılanlar her bisiklette olduğu gibi builds'tedir (game/store.js).
 * Komple bisikletlerin fabrika parçaları da başka bisiklete takılır: dükkânda satılan modelse (fren, lastik, göbek) kendi kimliğiyle, değilse '<fabrika parçası>.<bisiklet>' kimliğiyle ('ma_orj.kartal').
 * Bu kimlikler byId'dedir, ITEMS'ta yoktur: satılmazlar.
 */
/** Bunlar takılmadan binilmez; tezgâhtaki sırası da budur. rims iki tekerdir: lastik ve göbeğin sadesi kadroyla gelir. */
export const NEED = ['fork', 'shock', 'rims', 'brakes'];
/** Kadroyla gelen sade lastik ve göbek. Öteki küçük parçalar bisikletin kendi sade parçasıdır (fabrika kimliği). */
const PLAIN = { tires: 'ti_std', hub: 'hu_18' };
/** Elden takılacak parça bu bisiklete olur mu? lend: telli fren iniş ve enduro bisikletini durduramaz. */
export const fits = (it, bike) => goes(it, bike) && (!it.lend || it.lend.includes(partClass(bike)));
export const frameOf = bike => 'kadro.' + bike;
/** Kimliği bisikletinkiyle değişen fabrika parçaları. */
const TAKEN = ['fork', 'shock', 'rims', 'bar', 'grips', 'saddle', 'pedals'];
/** dhz2'nin kutusu bu kadrolara girmez (data/parts.js skip). */
const DHZ2 = ['firtina', 'ida', 'lodos', 'sis'], TIGHT = ['sahin', 'devran'], LONG = ['dh', 'enduro'];

/** Fabrika parçasının dükkândaki karşılığı (Coin): sınıfının en iyisinin, bisikletin kendi fiyatına göre bir payı. Başlangıç bisikletininki en sadesidir. */
const TOP = { fork: { dh: 1215, enduro: 840, trail: 585, dirt: 540 }, shock: { dh: 930, enduro: 930, dirt: 380 }, rims: { dh: 440, enduro: 440, trail: 400, dirt: 400 } };
const grade = bike => (bike.price ? Math.min(0.9, 0.3 + bike.price / 15000) : 0.12);
export const worthOf = (bike, slot) => (slot === 'shock' && !bike.geo.shock ? 0 : Math.round((TOP[slot]?.[partClass(bike)] || 0) * grade(bike)));
/** Yarı değerindeki parça bunun yarısını, çok kötüsü tamamına yakınını götürür. */
const GAP = {
  fork: { dh: { susp: 16, jump: 6, speed: 6 }, enduro: { susp: 16, jump: 6, agility: 6 }, trail: { susp: 14, jump: 5 }, dirt: { jump: 14, air: 4, susp: 4 } },
  shock: { dh: { susp: 12, jump: 8 }, enduro: { susp: 12, jump: 8 }, dirt: { jump: 8, susp: 8, air: 3 } },
  rims: { dh: { accel: 8, speed: 6 }, enduro: { accel: 8, speed: 6 }, trail: { accel: 6, speed: 4 }, dirt: { accel: 6, jump: 3 } },
}, UP = 0.35;
/** Kadroyla gelen küçük parçalar komplesindekilerden biraz sadedir. */
const SIMPLE = { bar: { agility: -3 }, grips: { agility: -1 }, saddle: { air: -2 }, pedals: { accel: -3 }, rotor: { brake: -2 } };

/**
 * Parçanın bu bisikletin fabrikasınınkine göre farkını r'ye ekler. Komple bisiklette alınmış parça yalnız kendi katkısını (add) verir, burada bir şey değişmez;
 * başka bisikletin fabrika parçası her yerde, alınmış parça ise yalnız kadroda, değeri kadar iş görür. gone: yuva boş.
 */
export function tune(r, slot, it, bike, frame, plain, gone) {
  const g = GAP[slot]?.[partClass(bike)]; let v = plain ? SIMPLE[slot] : null, k = 1;
  if (g && (gone || (frame ? !plain : it.from))) { const own = worthOf(bike, slot), w = gone ? 0 : it.worth ?? it.price; v = g; k = own ? (w - own) / Math.max(w, own) : 0; if (k > 0) k *= it.from ? UP : 0; }
  for (const s in v) r[s] += v[s] * k; if (gone && slot === 'brakes') r.brake = 0;
}

/** l donanımında binmek için eksik olan yuvalar; komple bisiklette hiç yoktur. */
export const missing = (l, byId) => (l?.frame ? NEED.filter(s => (s !== 'shock' || byId[l.bike].geo.shock) && (!byId[l[s]] || l[s] === FACTORY[s] || !fits(byId[l[s]], byId[l.bike]))) : []);

/** Kadroya hiçbir şey takılmadan üstünde duranlar. */
export const bareSet = { ...FACTORY, ...PLAIN };
/** Kadronun yuvasını sadeye döndüren kimlik: takılanlar arasında yazılmaz. */
export const plainOf = slot => bareSet[slot];

/** Komple bisikletin yuvasındaki fabrika parçasının başka bisiklette taşıyacağı kimlik; başka bisiklete geçmeyende null. */
export const factoryId = (bike, slot) => bike.kit.find(p => p.startsWith(FACTORY[slot].slice(0, 3))) || (slot === 'hub' ? stockHub(bike) : TAKEN.includes(slot) && (slot !== 'shock' || bike.geo.shock) ? `${FACTORY[slot]}.${bike.id}` : null);

/** Dolaptakilerle takılabilecek her parça: alınanlar ve komple bisikletlerin fabrika parçaları. */
export function poolOf(owned, byId) { const s = new Set(owned); for (const id of owned) { const b = byId[id]; if (b?.slot === 'bike') for (const slot in FACTORY) { const p = factoryId(b, slot); if (p) s.add(p); } } return s; }

/** Katalogun sonuna eklenenler: her bisikletin fabrika parçaları ve ücretli bisikletlerin kadroları. */
export function extras(bikes, byId, tidy) {
  const out = []; for (const b of bikes) {
    const c = partClass(b), only = { fork: [c], shock: c === 'dirt' ? [c] : LONG, saddle: c === 'trail' || c === 'enduro' && b.id !== 'sahin' ? ['enduro', 'trail', 'dirt'] : null };
    for (const slot of TAKEN) { if (slot === 'shock' && !b.geo.shock) continue; const own = byId[FACTORY[slot]]; out.push({ slot, id: `${own.id}.${b.id}`, name: own.name, price: 0, from: b.id, worth: worthOf(b, slot), ...(only[slot] && { fits: only[slot] }), ...(slot === 'shock' && DHZ2.includes(b.id) && { skip: TIGHT }), ...(slot === 'rims' && { wheels: wheelKey(b) }) }); }
    if (!b.price) continue; const parts = NEED.concat('tires', 'hub').reduce((n, s) => n + (TOP[s] ? worthOf(b, s) : byId[factoryId(b, s)].price), 0), share = Math.min(0.6, Math.max(0.4, 1 - parts / b.price)), raw = b.price * share, step = raw < 100 ? 5 : raw < 1000 ? 10 : 50, low = Math.ceil(b.price * 0.4 / step) * step, high = Math.floor(b.price * 0.6 / step) * step;
    out.push({ slot: 'frame', id: frameOf(b.id), name: b.name, bike: b.id, price: Math.min(high, Math.max(low, tidy(raw))) }); // yuvarlayınca da %40 ile %60 arasındadır
  }
  return out;
}
