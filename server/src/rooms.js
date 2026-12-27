import { CALLS, END, HEAD, PACK, RAINS, RATE, SEATS, SIZE, STATES, VOICES, openTime, put16, put32, readState } from '../../src/net/codec.js';
import { createCity } from './city.js';
import { createLimiter } from './limits.js';
import { rude } from './names.js';
import { FREE } from './passes.js';
import { createRace } from './race.js';
import { refuse } from './refusal.js';
import { readCourse } from './scores.js';

const EVERY = 1000 / RATE, PARTS = 8; // odaların vuruşları sekiz ana yayılır: bütün iletiler aynı milisaniyede çıkmasın
const FAR = 120, SPARSE = 4; // bundan uzaktaki (m) sürücünün dört durumundan biri gider: haritada yeri görünür, telefonun verisi harcanmaz
const HOLD = { lost: 45e3, away: 600e3 }, IDLE = 900e3; // kopanın yeri bu kadar tutulur; oyundan bir şey yollamak için çıkanınki daha uzun. Hiç kımıldamayan çıkarılır.
const CLOSE = 8, NEXT = 24, RARE = 8; // on altı kişiden kalabalık arkadaş odasında: en yakın CLOSE kişinin her durumu gider, NEXT'e dek üçte biri, ötekilerin RARE'de biri (haritada noktadırlar)
const TALKERS = 4, BREATH = 600; // aynı anda en çok bu kadar konuşan geçer; bu kadar (ms) susanın sırası boşalır
const FOREVER = 1e10; // ms: duran saatin başı bu kadar ileridedir; hourAt geçmeyen süreyi sıfır sayar, saati durdurmayı bilmeyen eski oyunda da güneş yerinde kalır
const LETTERS = 'ABCDEFGHJKMNPRSTWXYZ', CODE = new RegExp(`^[${LETTERS}]{5}$`), EDGE = 5000; // oda adında I L O Q U V yok: söylerken de yazarken de karışmaz

/** Kodlu odalarda birlikte sürdükleri: şehirde uzaktan da görülürler. */
const friendsOf = raw => new Set(Array.isArray(raw) ? raw.filter(id => typeof id === 'string' && id.length <= 24).slice(0, 32) : []);
const isHour = h => typeof h === 'number' && h >= 0 && h < 24;

/** Giysi ve bisiklet: oyunun bildiği kısa adlar ve sayılar. Yazı taşımaz: başka telefonlara serbest söz böyle de yollanamaz. */
export function readWear(raw) {
  let left = 64; const ok = (v, deep) => --left >= 0 && (typeof v === 'string' ? /^[\w#.:-]{0,40}$/.test(v) : typeof v === 'number' ? Number.isFinite(v) : typeof v === 'boolean' || v === null || deep < 3 && typeof v === 'object' && Object.entries(v).every(([k, w]) => /^(?!__|constructor$|prototype$)[\w-]{1,24}$/.test(k) && ok(w, deep + 1)));
  if (raw === undefined) return {}; if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !ok(raw, 0) || JSON.stringify(raw).length > 1200) refuse('bad'); return raw;
}

const KNOCK = 30000; // ms
/** Geçişleri bilmeyen kullanıma (sınamalar): her oda beş kişilik. */
const NONE = { free: FREE, of: () => ({ size: FREE, until: 0 }), state: () => null, note() {}, forget() {}, hostOf: () => 0 };

/**
 * Odalar: tek saat, tek gün. Açık oda 16 kişiliktir. Arkadaş odasının yeri (room.size) yalnız sunucudadır: 5, sahibinin geçişi varsa 12, 30 ya da 100 (passes.js); telefonun istediği sayıya bakılmaz.
 * Geçiş oda açıkken biterse kimse çıkarılmaz, yer 5'e iner: dolu odaya yenisi giremez. Geçişin sahibi odadan düşerse geçiş on dakika daha işler (room.host), yeri boş tutulur, dönünce oda yine onundur.
 * Kodla girilen odanın bir sahibi (owner) vardır: günün saatini ve havayı yalnız o seçer; temelli çıkarsa odada en uzun duran sahip olur. Açık odanın sahibi yoktur, orada saat da hava da akar.
 * same: açık odada aynı adresten en çok kişi; şehirde üç katı; verilmezse şehirde sınır yoktur (telefon şirketinin arkasındaki yüzlerce kişinin adresi birdir).
 * city: açık şehrin yeri; bunu bilen oyunlar (hello city) açık odada 16 değil bu kadar kişidir (city.js), 0 ise açık oda da 16 kişiliktir. Eski oyunlar her zaman 16 kişilik odalara girer. cityPack: şehirde bir iletiye konan durum sayısı.
 * Sürücü (rider) hesabıyla tanınır: { user, id, name, wear, link bağlantısı (koptuysa null), room, seat, x, z, ... }. link: { text, bytes, open: durum alabilir mi, bye }.
 * pack: telefonun bir iletiye koyacağı durum sayısı. Bulut gelen iletiyi sayar, orada 2'dir: ileti yarıya iner, gecikme bir vuruş (83 ms) artar.
 * talk: ses iletilebilir mi (bulutta günün hakkı azalınca susar). Ses yalnız kodla girilen odalardadır: açık odada yabancılar konuşamaz. Olduğu gibi iletilir; saklanmaz, yazılmaz.
 * Durumlar geldikçe değil odanın vuruşunda, hepsi tek iletide gider: on altı kişilik odada telefonun aldığı ileti saniyede 180 değil 12'dir.
 */
export function createRooms({ scores, now = () => performance.now(), random = Math.random, times, pack = 1, city = 300, cityPack = pack, same = 0, passes = NONE, talk = () => true, log = console }) {
  const rooms = new Map(), people = new Map(), seen = {}, pick = [], seats = []; let timer = null, slot = 0, minutes = 0, closing = false; // people: hesap -> sürücü (bağlı olan ya da yeri tutulan)
  const wears = createLimiter(1 / 2, 6, now), calls = createLimiter(1, 4, now), offers = createLimiter(1 / 8, 4, now), skies = createLimiter(1 / 2, 6, now), breaths = createLimiter(8, 12, now), loads = createLimiter(4500, 9000, now), /* saniyede ses iletisi ve baytı: olağanı 5,6 ve 2600 */ codes = createLimiter(1 / 3, 40, now); // codes: adres başına, yalnız tutmayan kod sayılır: özel odaların kodu deneye deneye bulunmasın, aynı okuldan yüz arkadaş art arda girebilsin
  const say = (r, m) => r.link?.text(JSON.stringify(m)), tell = (room, m, not) => { const text = JSON.stringify(m); for (const r of room.riders) if (r !== not) r.link?.text(text); };
  const face = r => ({ s: r.seat, id: r.id, name: r.name, wear: r.wear, away: r.away, lost: !r.link }), sizeOf = room => room.city?.size || room.size, live = room => room.riders.reduce((n, r) => n + !!r.link, 0);
  const kin = (room, r) => (r.from ? room.riders.filter(q => q.from === r.from).length : 0); // aynı adresten sürücüler: biri robotlarıyla açık odaları dolduramasın, arkadaşlar kodla yine birlikte girer
  const view = (room, r, back) => ({ t: 'room', code: room.code, open: room.open, seat: r.seat, hour: room.hour, at: room.at, now: Math.round(now()), tick: { every: EVERY, at: room.part * EVERY / PARTS, pack: room.city || room.size > SEATS ? cityPack : pack }, size: sizeOf(room), count: room.riders.length, ...(!room.city && { riders: room.riders.map(face), race: room.race?.state() ?? null }), back, voice: room.voice, owner: seatOf(room, room.owner), hold: room.hold, rain: room.rain });
  /** Odayı ona yollar. Şehirde yalnız çevresindekiler; kendi yeri hep 0. */
  function show(room, r, back) { if (!room.city) return say(r, view(room, r, back)); const race = room.city.race(r), text = JSON.stringify({ ...view(room, r, back), seat: 0, race, city: room.city.size, n: r.n }); r.link?.text(`${text.slice(0, -1)},"riders":${room.city.faces(r)}}`); room.city.calm(r); }
  /** Kartı değişti (giysi, ad, koptu, döndü): görenlere. all: kendisine de. */
  function news(r, all) { const { room } = r; if (!room) return; if (room.city) room.city.changed(r); else tell(room, { t: 'in', r: face(r) }, all ? null : r); }
  const seatOf = (room, user) => (user ? room.riders.find(q => q.user === user)?.seat ?? -1 : -1);
  const share = room => (room.city ? same * 3 || Infinity : same || SEATS), inside = r => r.room || refuse('no_room');

  /** Oda bırakılınca sıradaki sahip: odaya en önce girenlerden, şu an oyunda olanı. */
  function crown(room) { const L = room.riders, next = L.find(q => q.link && !q.away) || L.find(q => q.link) || L[0]; if (!next) return; room.owner = next.user; tell(room, { t: 'owner', s: next.seat }); measure(room); }
  /** Veritabanı bir an susarsa (bulutta günün hakkı bitince) oda olduğu gibi kalır, vuruş durmaz. */
  const safe = (f, or = null) => { try { return f(); } catch (e) { if (e.message !== 'day') log.error('oda', e.stack); return or; } };
  /** Arkadaş odasının yerini sahibinin geçişinden yeniden okur; değiştiyse odadakiler duyar. On altıdan çoğunu bilmeyen eski oyun içerideyken (first: odayı kuran) yer on altıyı geçmez. */
  function measure(room, first = null) {
    if (room.open) return; if (room.host && (now() >= room.hostEnd || room.host === room.owner)) room.host = 0;
    const own = safe(() => passes.of(room.owner)), away = room.host ? safe(() => passes.of(room.host)) : null; if (!own) { room.until = Date.now() / 1000 + 60; return; } const { size: most, until } = away?.size > own.size ? away : own, payer = most > passes.free ? (away?.size > own.size ? room.host : room.owner) : 0;
    const size = most > SEATS && (first && !first.big || room.riders.some(q => !q.big)) ? SEATS : most; room.until = until; if (size !== room.size) { room.size = size; tell(room, { t: 'size', size }); }
    if (payer !== room.payer) { const was = room.payer; room.payer = payer; safe(() => (payer ? passes.note(payer, room.code) : passes.forget(was, room.code))); }
  }
  /** Oda boşaldı. Sunucu yenileniyorsa defterdeki yeri kalır: birazdan aynı kodla yeniden kurulacak. */
  function shut(room) { rooms.delete(room.code); if (room.payer && !closing) safe(() => passes.forget(room.payer, room.code)); }
  /** m: { hour, hold, rain, owner } isteğin istedikleri. owner: yenilenen sunucuda aynı kodla kurulan odanın eski sahibinin kimliği; on dakika içinde dönerse oda yine onundur. */
  function make(r, open, m, code) {
    while (!code || rooms.has(code) || rude(code)) code = Array.from({ length: 5 }, () => LETTERS[Math.floor(random() * LETTERS.length)]).join('');
    const { hour } = m, hold = !open && m.hold === true && isHour(hour), room = { code, open, map: r.map, owner: open ? 0 : r.user, heir: !open && typeof m.owner === 'string' && m.owner !== r.id ? m.owner : '', born: now(), hold, rain: !open && RAINS.includes(m.rain) ? m.rain : RAINS[0], hour: isHour(hour) ? hour : 9 + random() * 7, at: Math.round(now()) + (hold ? FOREVER : 0), part: Math.floor(random() * PARTS), beat: 0, voice: !open && talk(), talks: new Map(), riders: [], race: null, city: null, size: SEATS, until: 0, payer: 0, host: 0, hostEnd: 0, knock: 0 }; if (!open) { leave(r); /* çıktığı oda da aşağıda sayılsın */ for (const q of rooms.values()) if (q.host === r.user) { q.host = 0; measure(q); } /* geçiş tek odada işler: yenisini açanın eskisi beşe iner */ room.size = passes.free; if (code && (room.host = safe(() => passes.hostOf(code), 0))) { room.hostEnd = now() + HOLD.away; room.heir = ''; } measure(room, r); } if (open && r.city && city > SEATS) { room.city = createCity({ size: city, now, say, scores, times }); room.riders = room.city.riders; } rooms.set(code, room); wake(); return room;
  }
  /** Biri dolu odaya giremedi: yalnız sahibi duyar, adı söylenmez, yarım dakikada en çok bir kez. */
  function knock(room) { const own = !room.open && room.riders.find(q => q.user === room.owner), t = now(); if (!own?.big || t < room.knock) return; room.knock = t + KNOCK; say(own, { t: 'knock' }); }
  function enter(r, room) {
    if (r.room === room) return show(room, r, true); measure(room, room.riders.length ? null : r); const size = sizeOf(room), count = room.riders.length, host = room.host === r.user, seats = size - (room.host && !host && size > passes.free ? 1 : 0); // odadan düşen geçiş sahibinin yeri dönene dek boş durur
    if (!r.big && size > SEATS && !room.open) refuse('map'); /* kalabalık arkadaş odasını çizemeyen eski oyun */ if (count >= seats) { const lost = count === seats && room.riders.filter(q => !q.link && q.user !== room.owner).sort((a, b) => a.gone - b.gone)[0]; if (lost) leave(lost, 'lost'); else { knock(room); refuse('full', 409, { size, count }); } } leave(r);
    if (room.city) { Object.assign(r, { room, beat: 0, x: 0, z: 0, fresh: true, away: false }); room.city.join(r); return show(room, r, false); }
    const taken = new Set(room.riders.map(q => q.seat)); r.seat = 0; while (taken.has(r.seat)) r.seat++; Object.assign(r, { room, beat: 0, x: 0, z: 0, fresh: true, away: false }); room.riders.push(r); r.pace = null; if (host || room.heir === r.id && now() - room.born < HOLD.away) { room.owner = r.user; room.heir = ''; room.host = 0; tell(room, { t: 'in', r: face(r) }, r); tell(room, { t: 'owner', s: r.seat }, r); say(r, view(room, r, false)); } else { say(r, view(room, r, false)); tell(room, { t: 'in', r: face(r) }, r); }
  }
  function leave(r, why = 'left') {
    const room = r.room; if (room?.city) { room.city.leave(r); r.room = null; if (!room.riders.length) shut(room); } else if (room) { room.riders.splice(room.riders.indexOf(r), 1); room.talks.delete(r); r.room = null; tell(room, { t: 'out', s: r.seat, why }); if (room.riders.length) { room.race?.quit(r, now()); if (room.owner === r.user) { if (safe(() => passes.of(r.user))?.size > passes.free) { room.host = r.user; room.hostEnd = now() + HOLD.away; } crown(room); } else if (!r.big) measure(room); } else shut(room); } if (!r.link) people.delete(r.user);
  }

  /* ---- Vuruş ---- */
  /** Kalabalık arkadaş odasında kimin kaç vuruşta bir gideceği: yer -> 1, 3, 4 ya da RARE. Saniyede bir bakılır. */
  function rank(r, L) { const far = q => Math.hypot(q.x - r.x, q.z - r.z), near = L.filter(q => q !== r && q.beat).sort((a, b) => far(a) - far(b)); r.pace = new Uint8Array(256).fill(RARE); near.slice(0, NEXT).forEach((q, i) => { r.pace[q.seat] = far(q) > FAR ? SPARSE : i < CLOSE ? 1 : 3; }); }
  function beat(room, t) {
    const k = ++room.beat, big = room.riders.length > SEATS; if (room.city) return room.city.beat(k, t); for (const r of room.riders) {
      if (!r.link?.open || r.away) continue; let n = 0; const wide = (k + r.seat) % SPARSE === 0; if (big && (!r.pace || r.fresh || (k + r.seat) % RATE === 0)) rank(r, room.riders);
      for (const q of room.riders) if (q !== r && q.beat) { if (big) { const p = r.pace[q.seat], all = p === 1 && q.beat === k; if (all || r.fresh || p > 1 && (k + r.seat) % p === 0 && q.beat > k - p) for (let i = all ? 0 : q.many - 1; i < q.many; i++) { seats[n] = q.seat; pick[n++] = q.states[i]; } continue; } const near = q.beat === k && Math.hypot(q.x - r.x, q.z - r.z) < FAR; if (r.fresh || near || wide && q.beat > k - SPARSE) for (let i = near ? 0 : q.many - 1; i < q.many; i++) { seats[n] = q.seat; pick[n++] = q.states[i]; } }
      r.fresh = false; if (!n) continue; const b = new Uint8Array(HEAD + n * (SIZE + 1)); b[0] = STATES; put32(b, 1, t); b[5] = n; for (let i = 0, o = HEAD; i < n; i++, o += SIZE + 1) { b[o] = seats[i]; b.set(pick[i], o + 1); } r.link.bytes(b);
    }
  }
  function chores(t) {
    for (const room of [...rooms.values()]) {
      for (const r of [...room.riders]) if (!r.link && t - r.gone > (r.away ? HOLD.away : HOLD.lost)) leave(r, 'lost'); else if (r.link && t - r.moved > IDLE) drop(r, 'idle');
      const voice = !room.open && talk(); if (voice !== room.voice) { room.voice = voice; tell(room, { t: 'voice', on: voice }); }
      if (room.until && Date.now() / 1000 >= room.until || room.host && t >= room.hostEnd) measure(room); room.city?.step(t); if (room.race) { room.race.step(t); if (room.race.phase === 'over') room.race = null; }
    }
  }
  /** Oda varken döner. Geç uyanırsa aradakileri atlar: üst üste iki vuruş kimseye bir şey kazandırmaz. */
  function wake() {
    if (timer || !rooms.size) return; const step = EVERY / PARTS; slot = Math.floor(now() / step);
    const turn = () => {
      const t = now(), due = Math.floor(t / step); if (due - slot > PARTS) slot = due - PARTS; while (slot < due) { slot++; for (const room of rooms.values()) if (room.part === slot % PARTS) beat(room, t); if (slot % 24 === 0) chores(t); }
      timer = rooms.size ? setTimeout(turn, Math.max(1, (slot + 1) * step - now())) : null;
    }; timer = setTimeout(turn, step);
  }
  function drop(r, why, more) { r.link?.bye(why, more); r.link = null; leave(r); } // neden yalnız kendisine söylenir

  return {
    people, live: () => { let n = 0; for (const r of people.values()) n += !!r.link; return n; },
    /** Bağlanan oyuncu. back: bağlantısı kopmuştu, yeri duruyorsa oraya döner. Aynı hesabın eski bağlantısı kapanır. */
    hello(user, { map, wear, back, voice = false, sky = false, city: wide = false, rooms: big = false, friends, from = '' }, link) {
      let r = people.get(user.id); if (r?.link) { r.link.bye('elsewhere'); r.link = null; } if (r?.room && (!back || r.map !== map)) leave(r);
      if (!people.has(user.id)) people.set(user.id, r = { user: user.id, id: user.pub, room: null, seat: 0, states: Array.from({ length: PACK }, () => new Uint8Array(SIZE)), many: 1, beat: 0, x: 0, z: 0, heard: 0, gone: 0 }); Object.assign(r, { link, map, wear, from, hears: voice, skies: sky, city: wide, big, friends: friendsOf(friends), name: user.name, away: false, fresh: true, moved: now() });
      say(r, { t: 'hello', me: { id: r.id, name: r.name, guest: !user.pass }, now: Math.round(now()), online: this.live(), ...(big && { pass: safe(() => passes.state(user.id)) }) }); if (r.room) { show(r.room, r, true); news(r); } return r;
    },
    /** Bağlantı koptu: yeri bir süre durur. */
    lost(r, link) { if (r.link !== link) return; r.link = null; r.gone = now(); if (r.room) news(r, true); else people.delete(r.user); },
    /** Sürücünün durumları. b: türü atılmış, eskiden yeniye en çok PACK durum. Son vuruştan beri gelenlerin en yeni PACK tanesi gider. */
    state(r, b) {
      if (!r.room) return; const t = now(); for (let o = 0; o < b.length; o += SIZE) {
        readState(b, o, t, seen); if (Math.abs(seen.x) > EDGE || Math.abs(seen.z) > EDGE) return; if (r.beat !== r.room.beat + 1) { r.beat = r.room.beat + 1; r.many = 0; } if (r.many === PACK) r.states.push(r.states.shift()); else r.many++;
        const s = r.states[r.many - 1]; s.set(b.subarray(o, o + SIZE)); if (Math.abs(seen.t - t) > 2500) put16(s, 0, Math.round(t)); // saati şaşmış telefonun durumu da gösterilsin
        r.x = seen.x; r.z = seen.z; r.heard = t; if (!seen.still) r.moved = t;
      } r.room.city?.moved(r);
    },
    /** Konuşma: odadaki dinleyenlere hemen geçer. Yavaş hattı olana, arka plandakine ve bunu bilmeyen oyuna gitmez; hızını aşan ve beşinci konuşan sessizce atlanır. */
    voice(r, b) {
      const { room } = r; if (!room?.voice || r.away) return; const t = now(); r.moved = t; if (breaths.take(r.user) || loads.take(r.user, b.length)) return;
      for (const [q, at] of room.talks) if (t - at > BREATH) room.talks.delete(q); if (!room.talks.has(r) && room.talks.size >= TALKERS) return; if (b[1] & END) room.talks.delete(r); else room.talks.set(r, t);
      let out = null; for (const q of room.riders) if (q !== r && q.hears && !q.away && q.link?.free) { if (!out) { out = new Uint8Array(b.length + 1); out[0] = VOICES; out[1] = r.seat; out.set(b.subarray(1), 2); } q.link.bytes(out); }
    },
    /** Oyundan gelen seyrek iletiler. m.t adıdır; dönen değer yok, uymayan Refusal atar. */
    on: {
      quick(r, m) { if (m.friends) r.friends = friendsOf(m.friends); let best = null, most = -1; for (const room of rooms.values()) if (room.open && !!room.city === (r.city && city > SEATS) && room.map === r.map && room.code !== m.not && room !== r.room) { const n = live(room), rank = n + (room.city && [...r.friends].some(id => room.city.has(id)) ? 1e4 : 0); if (n < sizeOf(room) && rank > most && kin(room, r) < share(room)) { best = room; most = rank; } } /* arkadaşının olduğu şehir önce */ enter(r, best || make(r, true, m)); },
      create(r, m) { enter(r, make(r, false, m)); },
      /** again: sunucu yeniden başlamış, odadakiler aynı adla yeniden toplanıyor; ilk gelen odayı açar. */
      join(r, m) { if (m.friends) r.friends = friendsOf(m.friends); const code = typeof m.code === 'string' ? m.code.toUpperCase() : '', room = CODE.test(code) ? rooms.get(code) : null, wait = codes.take(r.from); if (wait) refuse('slow', 429, { wait }); if (room) codes.back(r.from); if (!room && !(m.again === true && CODE.test(code) && !rude(code))) refuse('no_room'); if (room && (room.map !== r.map || room.city && !r.city)) refuse('map'); /* şehri bilmeyen oyun eski sürümdür */ if (room?.open && room !== r.room && kin(room, r) >= share(room)) refuse('full'); enter(r, room || make(r, m.open === true, m, code)); },
      leave: r => leave(r),
      wear(r, m) { const w = readWear(m.wear), wait = wears.take(r.user); if (wait) refuse('slow', 429, { wait }); r.wear = w; news(r); },
      call(r, m) { if (!Number.isInteger(m.k) || !CALLS[m.k]) refuse('bad'); const room = inside(r), wait = calls.take(r.user); if (wait) refuse('slow', 429, { wait }); if (room.city) room.city.call(r, m.k); else tell(room, { t: 'call', s: r.seat, k: m.k }, r); },
      /** Odanın sahibi günün saatini ve havayı seçer; öteki alanlar olduğu gibi kalır. hour: bu saatte durur; run: saat şimdiki yerinden akar; rain: RAINS. */
      sky(r, m) {
        const room = inside(r); if (room.owner !== r.user) refuse('not_owner', 403); if (m.hour !== undefined && !isHour(m.hour) || m.rain !== undefined && !RAINS.includes(m.rain)) refuse('bad'); const wait = skies.take(r.user); if (wait) refuse('slow', 429, { wait }); const t = now();
        if (m.hour !== undefined) { room.hour = m.hour; room.hold = true; room.at = Math.round(t) + FOREVER; } else if (m.run === true && room.hold) { room.hold = false; room.at = Math.round(t); } if (m.rain) room.rain = m.rain;
        const text = JSON.stringify({ t: 'sky', hour: room.hour, at: room.at, hold: room.hold, rain: room.rain }); for (const q of room.riders) if (q.skies) q.link?.text(text); else say(q, view(room, q, true)); // bu iletiyi bilmeyen oyun odanın kendisini yeniden alır: güneşi yine yerine gelir
      },
      /** Sesleri kısan oyuncuya ses yollanmaz. */
      hear(r, m) { r.hears = m.on === true; },
      /** Oyun arka plana gitti ya da döndü. */
      away(r, m) { const on = m.on === true; if (on === r.away) return; r.away = on; r.fresh = true; news(r); },
      race(r, m) {
        const room = inside(r), course = readCourse(m.course); if (room.city) { const wait = offers.take(r.user); if (wait) refuse('slow', 429, { wait }); room.city.on.race(r, course); return; } if (room.race && !['done', 'over'].includes(room.race.phase)) refuse('race_on', 409); const wait = offers.take(r.user); if (wait) refuse('slow', 429, { wait });
        room.race = createRace({ room: { tell: x => tell(room, x), present: () => room.riders.filter(q => q.link && !q.away) }, course, by: r, all: m.all === true && !room.open, most: SEATS, now: now(), record: scores.record, times });
      },
      'race-in': inCity(r => race(r).join(r, now()), 'race-in'), 'race-pass': inCity(r => race(r).pass(r, now()), 'race-pass'), 'race-go': inCity(r => race(r).go(r, now()), 'race-go'), 'race-out': inCity(r => race(r).quit(r, now()), 'race-out'),
      gate: inCity((r, m) => race(r).gate(r, m.i, m.ms, m.fine ?? 0, now()), 'gate'), end: inCity((r, m) => race(r).end(r, m.ms, m.fine ?? 0, now()), 'end'),
    },
    /** Odasındakilerin hesapları (kendisi de); şehirde çevresindekiler. */
    mates: user => { const r = people.get(user), { room } = r || {}; return room?.city ? room.city.mates(r) : room?.riders.map(q => q.user) || [user]; },
    renamed(u) { const r = people.get(u.id); if (!r || r.name === u.name) return; r.name = u.name; say(r, { t: 'name', name: u.name }); news(r); },
    /** Hesabın oda geçişi değişti (alındı, iade edildi): açık odası yeniden ölçülür, kendisine söylenir. */
    passed(user) { for (const room of rooms.values()) if (room.owner === user || room.host === user) measure(room); const r = people.get(user); if (r?.big) say(r, { t: 'pass', pass: safe(() => passes.state(user)) }); },
    /** Misafir hesabına girdi, geçişi de oraya taşındı: açık odası hesabını bekler. */
    inherit(old, user) { for (const room of rooms.values()) if (!room.open && (room.owner === old || room.host === old) && safe(() => passes.of(user))?.size > passes.free) { room.host = user; room.hostEnd = now() + HOLD.away; } },
    gone(user, why, more) { const r = people.get(user); if (r) drop(r, why, more); },
    stats() { return { riders: this.live(), rooms: rooms.size, city, room: passes.free }; },
    sweep() { for (const l of [wears, calls, offers, skies, codes, breaths, loads]) l.sweep(); for (const r of people.values()) if (!r.room && now() - r.moved > IDLE) drop(r, 'idle'); if (++minutes % 5 === 0) for (const room of rooms.values()) if (room.payer) safe(() => passes.note(room.payer, room.code)); },
    close(why) { closing = true; for (const room of rooms.values()) if (room.payer) safe(() => passes.note(room.payer, room.code)); for (const r of [...people.values()]) drop(r, why); clearTimeout(timer); timer = null; closing = false; },
  };
  /** Şehirde aynı ileti city.js'e gider. */
  function inCity(f, name) { return (r, m) => { const { city } = inside(r); return city ? city.on[name](r, m) : f(r, m); }; }
  function race(r) { return inside(r).race || refuse('no_race'); }
}
