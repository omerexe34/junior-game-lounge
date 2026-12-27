import assert from 'node:assert/strict';
import { END, FRAMES, START, VOICE, VOICES, eachFrame, packVoice } from '../src/net/codec.js';
import { createRooms } from '../server/src/rooms.js';
import { game, inside, other, pair } from './online-oyuncu.mjs';
import { online, sleep, until } from './online-yardim.mjs';
import { test } from 'node:test';

const frame = (n = 150, v = 7) => new Uint8Array(n).fill(v), say = (seq = 0, flags = 0, n = 150) => packVoice(seq, Array.from({ length: FRAMES }, () => frame(n)), flags);
/** Sesi bilen telefon; heard: gelen ses iletileri. */
async function rider(s, o) { const p = await s.phone({ hello: false, ...o }); p.heard = []; p.send({ t: 'hello', v: 1, map: 'm1', token: p.user.token, wear: {}, voice: o?.voice ?? true }); p.me = await p.next('hello'); return p; }

test('ses iletisinin biçimi: çerçeveler ve bayraklar geri okunur, bozuğu okunmaz', () => {
  const b = packVoice(65535, [frame(3, 1), frame(300, 2), frame(1, 3)], START | END), got = []; assert.equal(b[0], VOICE); assert.equal(eachFrame(b, 1, (seq, f) => got.push([seq, f.length, f[0]])), 3 | START | END); assert.deepEqual(got, [[65535, 3, 1], [0, 300, 2], [1, 1, 3]]);
  for (let n = 0; n < b.length; n++) assert.equal(eachFrame(b.subarray(0, n), 1), -1, 'yarım ' + n); assert.equal(eachFrame(Uint8Array.of(VOICE, 0, 0, 0), 1), -1); assert.equal(eachFrame(Uint8Array.of(VOICE, 1, 0, 0, 0, 0), 1), -1, 'boş çerçeve'); assert.equal(eachFrame(Uint8Array.of(VOICE, 5, 0, 0, 1, 0, 9), 1), -1, 'bilinmeyen bayrak');
});
online('arkadaş odasında ses herkese geçer; eski oyuna, sesi kısana ve arka plandakine gitmez', async s => {
  const a = await rider(s), b = await rider(s), c = await rider(s), off = await rider(s, { voice: false }), room = await a.create(); assert.equal(room.voice, true); for (const p of [b, c, off]) await p.join(room.code); const eski = await s.phone(); await eski.join(room.code); let odd = 0; eski.ws.on('message', (d, bin) => { odd += bin && d[0] === VOICES; });
  a.raw(say(5, START)); await until(() => b.heard.length === 1 && c.heard.length === 1); assert.equal(b.heard[0][1], a.room.seat); assert.equal(eachFrame(b.heard[0], 2), 3 | START); assert.equal(off.heard.length + odd + a.heard.length, 0);
  b.send({ t: 'away', on: true }); await a.next('in', m => m.r.away); a.raw(say(8)); await until(() => c.heard.length === 2); assert.equal(b.heard.length, 1); b.send({ t: 'away', on: false }); await a.next('in', m => !m.r.away); off.send({ t: 'hear', on: true }); await sleep(60); a.raw(say(11, END)); await until(() => b.heard.length === 2 && off.heard.length === 1);
});
online('açık odada ve başka odada ses duyulmaz', async s => {
  const a = await rider(s), b = await rider(s), c = await rider(s); const open = await a.quick(); assert.equal(open.voice, false); await b.join(open.code); await c.create(); for (let i = 0; i < 5; i++) a.raw(say(i * 3)); await sleep(150); assert.equal(b.heard.length + c.heard.length, 0); assert.equal(a.closed, null);
  await b.create(); await a.join(b.room.code); a.raw(say(0)); await until(() => b.heard.length === 1); assert.equal(c.heard.length, 0);
});
online('aynı anda dört kişi konuşur, susanın sırası boşalır; hızını aşan atlanır, bozuk ses yollayan kapatılır', async s => {
  const L = []; for (let i = 0; i < 6; i++) L.push(await rider(s)); const { code } = await L[0].create(); for (const p of L.slice(1)) await p.join(code);
  for (let i = 0; i < 4; i++) L[i].raw(say(0, START)); await until(() => L[5].heard.length === 4); L[4].raw(say(0, START)); await sleep(80); assert.equal(L[5].heard.length, 4, 'beşinci duyulmaz'); L[0].raw(say(3, END)); await until(() => L[5].heard.length === 5); L[4].raw(say(3)); await until(() => L[5].heard.length === 6, 'boşalan sıra');
  L[5].heard.length = 0; for (let i = 0; i < 200; i++) L[1].raw(say(i * 3, 0, 320)); await sleep(200); assert.ok(L[5].heard.length >= 3 && L[5].heard.length < 14, 'taşkından geçen: ' + L[5].heard.length); assert.equal(L[1].closed, null);
  for (let i = 0; i < 30; i++) L[2].raw(Uint8Array.of(VOICE, 3, 0, 0, 200, 0, 1)); await until(() => L[2].closed); assert.equal(L[2].closed[1], 'bad'); L[3].raw(new Uint8Array(1400).fill(VOICE)); await sleep(50); assert.equal(L[3].closed, null);
}, { room: 12 });

online('sesi olmayan motorda oyun eskisi gibi: arkadaş odası bilinir, hiçbir şey sorulmaz, ses iletisi gelse de düşmez; susturulan saklanır', async s => {
  const a = await game(s.port), b = await game(s.port); try {
    const code = await pair(a, b); assert.equal(a.net.room.voice, true); assert.deepEqual([a.net.voice.able, a.net.voice.state, a.net.voice.hears], [false, 'none', false]); const c = await rider(s, { map: undefined }); a.net.voice.take(Uint8Array.of(VOICES, 1, 1, 0, 0, 1, 0, 9)); c.drop();
    const r = other(a), hush = () => a.said.filter(e => e.what === 'talk' && !a.net.voice.loud).length; r.talks = true; a.net.voice.mute(r.id, true); assert.equal(other(a).muted, true); assert.equal(hush(), 1, 'sözü kesilince oyunun sesi geri açılır'); r.talks = true; a.net.hide(r.id, true); assert.equal(hush(), 2); a.net.hide(r.id, false); r.talks = true; b.net.leave(); await until(() => !a.net.riders.size); assert.equal(hush(), 3, 'konuşurken gitti'); b.net.enter({ t: 'join', code }); await inside(b); await until(() => a.net.riders.size); assert.equal(other(a).muted, true, 'dönünce de susturulmuş'); a.net.voice.mute(r.id, false); assert.equal(other(a).muted, false); a.net.enter({ t: 'quick' }); await until(() => a.net.room?.open); assert.equal(a.net.room.voice, false);
  } finally { a.stop(); b.stop(); }
});
test('günün hakkı azalınca konuşma kapanır, sürmek sürer; dönünce açılır', async () => {
  let talk = true; const rooms = createRooms({ scores: { record() {} }, talk: () => talk }), got = [], heard = [], join = (id, text) => rooms.hello({ id, pub: 'p' + id, name: 'Ad' + id, pass: null }, { map: 'm', wear: {}, back: false, voice: true }, { text, bytes: b => heard.push(b), open: true, free: true, bye() {} }), a = join(1, () => {}), b = join(2, t => got.push(JSON.parse(t)));
  try { rooms.on.create(a, {}); rooms.on.join(b, { code: a.room.code }); rooms.voice(a, say()); assert.equal(heard.length, 1); talk = false; await until(() => got.some(m => m.t === 'voice' && !m.on)); rooms.voice(a, say()); assert.equal(heard.length, 1); talk = true; await until(() => got.some(m => m.t === 'voice' && m.on)); rooms.voice(a, say()); assert.equal(heard.length, 2); } finally { rooms.close('restart'); }
});
