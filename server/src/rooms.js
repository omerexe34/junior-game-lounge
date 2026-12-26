import { CALLS, END, HEAD, PACK, RATE, SEATS, SIZE, STATES, VOICES, openTime, put16, put32, readState } from '../../src/net/codec.js';
import { createLimiter } from './limits.js';
import { rude } from './names.js';
import { createRace } from './race.js';
import { refuse } from './refusal.js';
import { readCourse } from './scores.js';

const EVERY = 1000 / RATE, PARTS = 8; // odaların vuruşları sekiz ana yayılır: bütün iletiler aynı milisaniyede çıkmasın
const FAR = 120, SPARSE = 4; // bundan uzaktaki (m) sürücünün dört durumundan biri gider: haritada yeri görünür, telefonun verisi harcanmaz
const HOLD = { lost: 45e3, away: 600e3 }, IDLE = 900e3; // kopanın yeri bu kadar tutulur; oyundan bir şey yollamak için çıkanınki daha uzun. Hiç kımıldamayan çıkarılır.
const TALKERS = 4, BREATH = 600; // aynı anda en çok bu kadar konuşan geçer; bu kadar (ms) susanın sırası boşalır
const LETTERS = 'ABCDEFGHJKMNPRSTWXYZ', CODE = new RegExp(`^[${LETTERS}]{5}$`), EDGE = 5000; // oda adında I L O Q U V yok: söylerken de yazarken de karışmaz

/** Giysi ve bisiklet: oyunun bildiği kısa adlar ve sayılar. Yazı taşımaz: başka telefonlara serbest söz böyle de yollanamaz. */
export function readWear(raw) {
  let left = 64; const ok = (v, deep) => --left >= 0 && (typeof v === 'string' ? /^[\w#.:-]{0,40}$/.test(v) : typeof v === 'number' ? Number.isFinite(v) : typeof v === 'boolean' || v === null || deep < 3 && typeof v === 'object' && Object.entries(v).every(([k, w]) => /^(?!__|constructor$|prototype$)[\w-]{1,24}$/.test(k) && ok(w, deep + 1)));
  if (raw === undefined) return {}; if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !ok(raw, 0) || JSON.stringify(raw).length > 1200) refuse('bad'); return raw;
}

/**
 * Odalar: 16 kişi, tek saat, tek gün. Sürücü (rider) hesabıyla tanınır: { user, id, name, wear, link bağlantısı (koptuysa null), room, seat, x, z, ... }. link: { text, bytes, open: durum alabilir mi, bye }.
 * pack: telefonun bir iletiye koyacağı durum sayısı. Bulut gelen iletiyi sayar, orada 2'dir: ileti yarıya iner, gecikme bir vuruş (83 ms) artar.
 * talk: ses iletilebilir mi (bulutta günün hakkı azalınca susar). Ses yalnız kodla girilen odalardadır: açık odada yabancılar konuşamaz. Olduğu gibi iletilir; saklanmaz, yazılmaz.
 * Durumlar geldikçe değil odanın vuruşunda, hepsi tek iletide gider: on altı kişilik odada telefonun aldığı ileti saniyede 180 değil 12'dir.
 */
export function createRooms({ scores, now = () => performance.now(), random = Math.random, times, pack = 1, same = SEATS, talk = () => true }) {
  const rooms = new Map(), people = new Map(), seen = {}, pick = [], seats = []; let timer = null, slot = 0; // people: hesap -> sürücü (bağlı olan ya da yeri tutulan)
  const wears = createLimiter(1 / 2, 6, now), calls = createLimiter(1, 4, now), offers = createLimiter(1 / 8, 4, now), breaths = createLimiter(8, 12, now), loads = createLimiter(4500, 9000, now), /* saniyede ses iletisi ve baytı: olağanı 5,6 ve 2600 */ codes = createLimiter(1 / 3, 40, now); // codes: adres başına; özel odaların kodu deneye deneye bulunmasın
  const say = (r, m) => r.link?.text(JSON.stringify(m)), tell = (room, m, not) => { const text = JSON.stringify(m); for (const r of room.riders) if (r !== not) r.link?.text(text); };
  const face = r => ({ s: r.seat, id: r.id, name: r.name, wear: r.wear, away: r.away, lost: !r.link }), live = room => room.riders.reduce((n, r) => n + !!r.link, 0);
  const kin = (room, r) => (r.from ? room.riders.filter(q => q.from === r.from).length : 0); // aynı adresten sürücüler: biri robotlarıyla açık odaları dolduramasın, arkadaşlar kodla yine birlikte girer
  const view = (room, r, back) => ({ t: 'room', code: room.code, open: room.open, seat: r.seat, hour: room.hour, at: room.at, now: Math.round(now()), tick: { every: EVERY, at: room.part * EVERY / PARTS, pack }, riders: room.riders.map(face), race: room.race?.state() ?? null, back, voice: room.voice });
  const inside = r => r.room || refuse('no_room');

  function make(r, open, hour, code) {
    while (!code || rooms.has(code) || rude(code)) code = Array.from({ length: 5 }, () => LETTERS[Math.floor(random() * LETTERS.length)]).join('');
    const room = { code, open, map: r.map, hour: Number.isFinite(hour) && hour >= 0 && hour < 24 ? hour : 9 + random() * 7, at: Math.round(now()), part: Math.floor(random() * PARTS), beat: 0, voice: !open && talk(), talks: new Map(), riders: [], race: null }; rooms.set(code, room); wake(); return room;
  }
  function enter(r, room) {
    if (r.room === room) return say(r, view(room, r, true)); const lost = room.riders.filter(q => !q.link).sort((a, b) => a.gone - b.gone)[0]; if (room.riders.length >= SEATS) lost ? leave(lost, 'lost') : refuse('full'); leave(r);
    const taken = new Set(room.riders.map(q => q.seat)); r.seat = 0; while (taken.has(r.seat)) r.seat++; Object.assign(r, { room, beat: 0, x: 0, z: 0, fresh: true, away: false }); room.riders.push(r); say(r, view(room, r, false)); tell(room, { t: 'in', r: face(r) }, r);
  }
  function leave(r, why = 'left') {
    const room = r.room; if (room) { room.riders.splice(room.riders.indexOf(r), 1); room.talks.delete(r); r.room = null; tell(room, { t: 'out', s: r.seat, why }); if (room.riders.length) room.race?.quit(r, now()); else rooms.delete(room.code); } if (!r.link) people.delete(r.user);
  }

  /* ---- Vuruş ---- */
  function beat(room, t) {
    const k = ++room.beat; for (const r of room.riders) {
      if (!r.link?.open || r.away) continue; let n = 0; const wide = (k + r.seat) % SPARSE === 0;
      for (const q of room.riders) if (q !== r && q.beat) { const near = q.beat === k && Math.hypot(q.x - r.x, q.z - r.z) < FAR; if (r.fresh || near || wide && q.beat > k - SPARSE) for (let i = near ? 0 : q.many - 1; i < q.many; i++) { seats[n] = q.seat; pick[n++] = q.states[i]; } }
      r.fresh = false; if (!n) continue; const b = new Uint8Array(HEAD + n * (SIZE + 1)); b[0] = STATES; put32(b, 1, t); b[5] = n; for (let i = 0, o = HEAD; i < n; i++, o += SIZE + 1) { b[o] = seats[i]; b.set(pick[i], o + 1); } r.link.bytes(b);
    }
  }
  function chores(t) {
    for (const room of [...rooms.values()]) {
      for (const r of [...room.riders]) if (!r.link && t - r.gone > (r.away ? HOLD.away : HOLD.lost)) leave(r, 'lost'); else if (r.link && t - r.moved > IDLE) drop(r, 'idle');
      const voice = !room.open && talk(); if (voice !== room.voice) { room.voice = voice; tell(room, { t: 'voice', on: voice }); }
      if (room.race) { room.race.step(t); if (room.race.phase === 'over') room.race = null; }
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
    hello(user, { map, wear, back, voice = false, from = '' }, link) {
      let r = people.get(user.id); if (r?.link) { r.link.bye('elsewhere'); r.link = null; } if (r?.room && (!back || r.map !== map)) leave(r);
      if (!people.has(user.id)) people.set(user.id, r = { user: user.id, id: user.pub, room: null, seat: 0, states: Array.from({ length: PACK }, () => new Uint8Array(SIZE)), many: 1, beat: 0, x: 0, z: 0, heard: 0, gone: 0 }); Object.assign(r, { link, map, wear, from, hears: voice, name: user.name, away: false, fresh: true, moved: now() });
      say(r, { t: 'hello', me: { id: r.id, name: r.name, guest: !user.pass }, now: Math.round(now()), online: this.live() }); if (r.room) { say(r, view(r.room, r, true)); tell(r.room, { t: 'in', r: face(r) }, r); } return r;
    },
    /** Bağlantı koptu: yeri bir süre durur. */
    lost(r, link) { if (r.link !== link) return; r.link = null; r.gone = now(); if (r.room) tell(r.room, { t: 'in', r: face(r) }); else people.delete(r.user); },
    /** Sürücünün durumları. b: türü atılmış, eskiden yeniye en çok PACK durum. Son vuruştan beri gelenlerin en yeni PACK tanesi gider. */
    state(r, b) {
      if (!r.room) return; const t = now(); for (let o = 0; o < b.length; o += SIZE) {
        readState(b, o, t, seen); if (Math.abs(seen.x) > EDGE || Math.abs(seen.z) > EDGE) return; if (r.beat !== r.room.beat + 1) { r.beat = r.room.beat + 1; r.many = 0; } if (r.many === PACK) r.states.push(r.states.shift()); else r.many++;
        const s = r.states[r.many - 1]; s.set(b.subarray(o, o + SIZE)); if (Math.abs(seen.t - t) > 2500) put16(s, 0, Math.round(t)); // saati şaşmış telefonun durumu da gösterilsin
        r.x = seen.x; r.z = seen.z; r.heard = t; if (!seen.still) r.moved = t;
      }
    },
    /** Konuşma: odadaki dinleyenlere hemen geçer. Yavaş hattı olana, arka plandakine ve bunu bilmeyen oyuna gitmez; hızını aşan ve beşinci konuşan sessizce atlanır. */
    voice(r, b) {
      const { room } = r; if (!room?.voice || r.away) return; const t = now(); r.moved = t; if (breaths.take(r.user) || loads.take(r.user, b.length)) return;
      for (const [q, at] of room.talks) if (t - at > BREATH) room.talks.delete(q); if (!room.talks.has(r) && room.talks.size >= TALKERS) return; if (b[1] & END) room.talks.delete(r); else room.talks.set(r, t);
      let out = null; for (const q of room.riders) if (q !== r && q.hears && !q.away && q.link?.free) { if (!out) { out = new Uint8Array(b.length + 1); out[0] = VOICES; out[1] = r.seat; out.set(b.subarray(1), 2); } q.link.bytes(out); }
    },
    /** Oyundan gelen seyrek iletiler. m.t adıdır; dönen değer yok, uymayan Refusal atar. */
    on: {
      quick(r, m) { let best = null; for (const room of rooms.values()) if (room.open && room.map === r.map && room.code !== m.not && room !== r.room && live(room) < SEATS && kin(room, r) < same && (!best || live(room) > live(best))) best = room; enter(r, best || make(r, true, m.hour)); },
      create(r, m) { enter(r, make(r, false, m.hour)); },
      /** again: sunucu yeniden başlamış, odadakiler aynı adla yeniden toplanıyor; ilk gelen odayı açar. */
      join(r, m) { const code = typeof m.code === 'string' ? m.code.toUpperCase() : '', room = CODE.test(code) ? rooms.get(code) : null, wait = codes.take(r.from); if (wait) refuse('slow', 429, { wait }); if (!room && !(m.again === true && CODE.test(code) && !rude(code))) refuse('no_room'); if (room && room.map !== r.map) refuse('map'); if (room?.open && room !== r.room && kin(room, r) >= same) refuse('full'); enter(r, room || make(r, m.open === true, m.hour, code)); },
      leave: r => leave(r),
      wear(r, m) { const w = readWear(m.wear), wait = wears.take(r.user); if (wait) refuse('slow', 429, { wait }); r.wear = w; if (r.room) tell(r.room, { t: 'in', r: face(r) }, r); },
      call(r, m) { if (!Number.isInteger(m.k) || !CALLS[m.k]) refuse('bad'); const room = inside(r), wait = calls.take(r.user); if (wait) refuse('slow', 429, { wait }); tell(room, { t: 'call', s: r.seat, k: m.k }, r); },
      /** Sesleri kısan oyuncuya ses yollanmaz. */
      hear(r, m) { r.hears = m.on === true; },
      /** Oyun arka plana gitti ya da döndü. */
      away(r, m) { const on = m.on === true; if (on === r.away) return; r.away = on; r.fresh = true; if (r.room) tell(r.room, { t: 'in', r: face(r) }, r); },
      race(r, m) {
        const room = inside(r), course = readCourse(m.course); if (room.race && !['done', 'over'].includes(room.race.phase)) refuse('race_on', 409); const wait = offers.take(r.user); if (wait) refuse('slow', 429, { wait });
        room.race = createRace({ room: { tell: x => tell(room, x), present: () => room.riders.filter(q => q.link && !q.away) }, course, by: r, all: m.all === true && !room.open, now: now(), record: scores.record, times });
      },
      'race-in': r => race(r).join(r, now()), 'race-pass': r => race(r).pass(r, now()), 'race-go': r => race(r).go(r, now()), 'race-out': r => race(r).quit(r, now()),
      gate: (r, m) => race(r).gate(r, m.i, m.ms, m.fine ?? 0, now()), end: (r, m) => race(r).end(r, m.ms, m.fine ?? 0, now()),
    },
    /** Odasındakilerin hesapları (kendisi de). */
    mates: user => people.get(user)?.room?.riders.map(r => r.user) || [user],
    renamed(u) { const r = people.get(u.id); if (!r || r.name === u.name) return; r.name = u.name; say(r, { t: 'name', name: u.name }); if (r.room) tell(r.room, { t: 'in', r: face(r) }, r); },
    gone(user, why, more) { const r = people.get(user); if (r) drop(r, why, more); },
    stats() { return { riders: this.live(), rooms: rooms.size }; },
    sweep() { for (const l of [wears, calls, offers, codes, breaths, loads]) l.sweep(); for (const r of people.values()) if (!r.room && now() - r.moved > IDLE) drop(r, 'idle'); },
    close(why) { for (const r of [...people.values()]) drop(r, why); clearTimeout(timer); timer = null; },
  };
  function race(r) { return inside(r).race || refuse('no_race'); }
}
