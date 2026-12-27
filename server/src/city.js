import { BESIDE, DOT, DOTS, HEAD, RATE, SEATS, SIZE, STATES, put16, put32 } from '../../src/net/codec.js';
import { createRace } from './race.js';
import { refuse } from './refusal.js';

const CELL = 32, REACH = 256, RINGS = REACH / CELL, GONE = 330; // m: ızgaranın gözü; bu uzaklığa dek çevresi görülür, bundan ötede bırakılır. Ötekiler haritada noktadır
const SCAN = 96, ADD = 5, STICK = 0.72; // bir bakışta en çok bu kadar kişiye bakılır, en çok bu kadar yeni kişi alınır; yanında olan, biraz daha yakın olana yerini vermez (titremesin)
const CLOSE = 8, FAR = 120, FRIENDS = 8; // en yakın CLOSE kişinin her durumu gider, ötekilerin üçte biri, FAR ötesinin dörtte biri; arkadaşlar uzakta da görülür
const LOOK = RATE, CHART = 3 * RATE, HEAR = 60; // vuruş: çevreye ve haritaya bakma arası (sürücüler bunlara yayılır); m: hazır söz bu kadar yakına gider
const START = 90, NEAR = 60; // m: yarışa hattın başındakiler ve önerenin yanındakiler çağrılır

/**
 * Açık şehir: tek haritada SEATS'ten çok daha fazla kişi. Kimseye herkes yollanmaz: her telefonun BESIDE yeri vardır, orada o an çevresindekiler durur (arkadaşlar ve birlikte yarışılanlar önce).
 * Yerler telefona özeldir: aynı sürücü iki telefonda iki ayrı yerdedir, kendisi hep 0'dır. Öbürleri üç saniyede bir haritaya nokta olarak gider.
 * İş sürücü sayısıyla düz orantılıdır: herkes ızgaradaki gözünde durur, kişi başına SCAN'den çok karşılaştırma yapılmaz. Telefon başına inen de sınırlıdır: en çok 8 x 12 + 16 x 4 durum/sn.
 * Sürücünün buradaki alanları: n şehirdeki sayısı, view yer -> sürücü, slots sürücü -> yer, pace yer -> kaç vuruşta bir, fans onu gören -> onun yeri, unseen yer -> daha hiç durumu gitmedi, news bir sonraki vuruşta gidecek değişiklikler, cell ızgaradaki gözü.
 */
export function createCity({ size, now, say, scores, times }) {
  const riders = [], byN = new Array(size).fill(null), byId = new Map(), cells = new Map(), free = Array.from({ length: size }, (_, i) => size - 1 - i), races = new Set(), found = [], score = new Map(), over = R => ['done', 'over'].includes(R.race.phase);
  const key = v => Math.floor(v / CELL) + 512, card = r => (r.card ||= JSON.stringify({ id: r.id, name: r.name, wear: r.wear, away: r.away, lost: !r.link, n: r.n }).slice(1)), face = (r, s) => `{"s":${s},${card(r)}`;

  function put(r, cell) { if (r.cell === cell) return; lift(r); r.cell = cell; let c = cells.get(cell); if (!c) cells.set(cell, c = []); c.push(r); }
  function lift(r) { if (r.cell < 0) return; const c = cells.get(r.cell), last = c.pop(); if (last !== r) c[c.indexOf(r)] = last; if (!c.length) cells.delete(r.cell); r.cell = -1; }

  /* ---- Kim kimi görür ---- */
  function drop(v, q, silent) { const s = v.slots.get(q); if (!s) return; v.slots.delete(q); v.view[s] = null; q.fans.delete(v); if (!silent) { v.news.in.delete(s); v.news.out.add(s); } }
  function take(v, q) { let s = 1; while (v.view[s]) s++; if (s > BESIDE) return 0; v.view[s] = q; v.slots.set(q, s); v.pace[s] = 1; v.unseen[s] = 1; q.fans.set(v, s); v.news.in.add(s); return s; }
  const first = (v, q) => v.friends.has(q.id) || !!v.race && v.race === q.race && v.race.racing.has(q);
  /** v'nin çevresi. Yakındaki gözlerden halka halka dışarı; yeterince kişi görülünce bir halka daha bakılıp durulur. */
  function look(v) {
    score.clear(); found.length = 0; const add = (q, k = 1) => { if (q === v || score.has(q) || !q.placed) return; const d = Math.hypot(q.x - v.x, q.z - v.z); if (k === 1 && d > REACH) return; q.link || (k *= 1.5); score.set(q, first(v, q) ? d - 1e6 : d * k); found.push(q); };
    for (const q of v.slots.keys()) if (first(v, q) || Math.hypot(q.x - v.x, q.z - v.z) < GONE) add(q, STICK); let mates = 0; for (const id of v.friends) { const q = byId.get(id); if (q && mates < FRIENDS && q !== v) { mates++; add(q, 2); } } if (v.race) for (const q of v.race.racing) add(q, 2);
    const cx = key(v.x), cz = key(v.z); let left = SCAN, last = RINGS; v.turn = v.turn * 7 + 3 & 0xffff;
    for (let r = 0; r <= last && left > 0; r++) { for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j += Math.abs(i) === r ? 1 : 2 * r) { const c = cells.get((cx + i) * 1024 + cz + j); if (c) for (let k = 0, n = Math.min(c.length, left); k < n; k++, left--) add(c[(k + v.turn) % c.length]); } if (last === RINGS && SCAN - left >= BESIDE + 8) last = Math.min(RINGS, r + 1); }
    found.sort((a, b) => score.get(a) - score.get(b)); const keep = new Set(found.slice(0, BESIDE)); let fresh = v.fresh ? BESIDE : ADD, end = found.length - 1; for (const q of [...v.slots.keys()]) if (!score.has(q)) drop(v, q);
    for (const q of keep) if (!v.slots.has(q) && fresh-- > 0) { if (v.slots.size >= BESIDE) { while (!v.slots.has(found[end])) end--; drop(v, found[end]); } take(v, q); } // eskisi, yerine biri gelince gider
    let close = 0; for (const q of found) { const s = v.slots.get(q); if (!s) continue; const d = Math.hypot(q.x - v.x, q.z - v.z), pal = first(v, q); v.pace[s] = d > FAR ? 4 : pal || close < CLOSE ? 1 : 3; if (!pal) close++; }
  }
  /** Yarış arkadaşının yeri: görünmüyorsa uzaktaki bir yabancının yerine hemen konur. */
  function seat(v, q) {
    if (!q) return 0; if (q === v) return 0; let s = v.slots.get(q) || take(v, q); if (s) return s; let worst = null, d = -1; for (const p of v.slots.keys()) if (!first(v, p)) { const e = Math.hypot(p.x - v.x, p.z - v.z); if (e > d) { d = e; worst = p; } } if (!worst) return 200 + q.n % 50; drop(v, worst); return take(v, q);
  }
  function flush(v) {
    const { news } = v; if (!news.in.size && !news.out.size) return; for (const s of news.in) news.out.delete(s); // dolan yer, yeni kartla kendiliğinden boşalır
    v.link?.text(`{"t":"near","out":[${[...news.out]}],"in":[${[...news.in].filter(s => v.view[s]).map(s => face(v.view[s], s))}]}`); news.in.clear(); news.out.clear();
  }
  function changed(r) { r.card = ''; for (const [v, s] of r.fans) v.news.in.add(s); }

  /* ---- Yarış: hattın başındakiler ve önerenin yanındakiler. Aynı anda birkaç yarış sürebilir. ---- */
  function around(x, z, reach, out) { const R = Math.ceil(reach / CELL), cx = key(x), cz = key(z); for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (const q of cells.get((cx + i) * 1024 + cz + j) || []) if (out.size < 200 && Math.hypot(q.x - x, q.z - z) < reach && q.link && !q.away) out.add(q); return out; }
  /** Yarışın sırası herkese kendi yerleriyle gider. */
  function told(v, R, m) {
    if (m.t === 'gate') { const q = byN[m.s]; return q && v.slots.has(q) || q === v ? say(v, { ...m, s: seat(v, q) }) : 0; } if (!m.race) return say(v, m); const own = n => (n >= 0 && byN[n]?.race === R ? seat(v, byN[n]) : 200 + n % 50), race = { ...m.race, by: own(m.race.by), riders: m.race.riders.map(q => ({ ...q, s: own(q.s) })) }; flush(v); say(v, { ...m, race });
  }
  function part(R, q) { R.crew.delete(q); R.racing.delete(q); if (q.race === R) q.race = null; }
  function propose(r, course) {
    if (r.race) { if (r.race.racing.has(r) && !over(r.race)) refuse('race_on', 409); leaveRace(r); }
    const near = around(r.x, r.z, NEAR, around(...course.start, START, new Set())), crew = [...near].filter(q => q !== r && (!q.race || over(q.race))).sort((a, b) => Math.hypot(a.x - r.x, a.z - r.z) - Math.hypot(b.x - r.x, b.z - r.z)).slice(0, SEATS - 1); if (!crew.length) refuse('nobody');
    const R = { crew: new Set([r, ...crew]), racing: new Set([r]), race: null }; for (const q of R.crew) { if (q.race) part(q.race, q); q.race = R; }
    R.race = createRace({
      room: { tell(m) { if (m.race && m.race.phase !== 'open') for (const q of [...R.crew]) if (!R.racing.has(q)) { part(R, q); say(q, { t: 'race', race: null }); } for (const v of [...R.crew]) told(v, R, m); }, present: () => [...R.crew].filter(q => q.link && !q.away) },
      course, by: r, now: now(), record: scores.record, times,
    }); races.add(R); return R;
  }
  const inRace = r => r.race || refuse('no_race');
  function leaveRace(r) { const R = r.race; if (!R) return; part(R, r); R.race.quit(r, now()); }

  /** q'nun bu vuruşta r'ye gidecek durumlarının sayısı. */
  function due(r, q, s, k) { if (!q.beat) return 0; const p = r.pace[s]; if (p === 1 && q.beat === k) return q.many; return r.unseen[s] || p > 1 && (k + s) % p === 0 && q.beat > k - p ? 1 : 0; }

  /** Haritanın noktaları: sayı (2), kaç kişi (2), sonra her sürücü: numarası, x, z (2'şer; 25 cm). Herkese aynı baytlar gider, telefon yanındakileri ayıklar. */
  function chart() {
    let n = 0; for (const r of riders) if (r.placed && r.link && !r.away) n++; const b = new Uint8Array(5 + n * DOT); b[0] = DOTS; put16(b, 1, riders.length); put16(b, 3, n); let o = 5; for (const r of riders) if (r.placed && r.link && !r.away) { put16(b, o, r.n); put16(b, o + 2, Math.round(r.x * 4)); put16(b, o + 4, Math.round(r.z * 4)); o += DOT; } return b;
  }

  return {
    size, riders, races, faces: r => `[${[face(r, 0), ...r.view.flatMap((q, s) => (q ? face(q, s) : []))]}]`, has: id => byId.has(id), changed,
    /** Boş yer yoksa false. */
    join(r) {
      if (!free.length) return false; r.n = free.pop(); byN[r.n] = r; byId.set(r.id, r); Object.assign(r, { seat: r.n, at: riders.length, placed: false, cell: -1, card: '', turn: r.n, view: new Array(BESIDE + 1).fill(null), pace: new Uint8Array(BESIDE + 1), unseen: new Uint8Array(BESIDE + 1), slots: new Map(), fans: new Map(), news: { in: new Set(), out: new Set() }, race: null }); riders.push(r); return true;
    },
    leave(r) {
      leaveRace(r); lift(r); for (const v of [...r.fans.keys()]) drop(v, r); for (const q of [...r.slots.keys()]) drop(r, q, true); byN[r.n] = null; byId.delete(r.id); free.push(r.n); const last = riders.pop(); if (last !== r) { riders[r.at] = last; last.at = r.at; } r.race = null;
    },
    /** Yeni durum geldi. */
    moved(r) { put(r, key(r.x) * 1024 + key(r.z)); if (!r.placed) { r.placed = true; look(r); for (const q of r.slots.keys()) if (!q.slots.has(r)) look(q); } }, // ilk göründüğünde beklenmez: kendisi çevresini, çevresi onu hemen görür
    race: r => { if (!r.race) return null; const { racing, race } = r.race, s = race.state(), own = n => (n >= 0 && racing.has(byN[n]) ? seat(r, byN[n]) : 200 + n % 50); return { ...s, by: own(s.by), riders: s.riders.map(q => ({ ...q, s: own(q.s) })) }; },
    /** Odanın bütünü yollandı: bekleyen haber kalmadı. */ calm(r) { r.news.in.clear(); r.news.out.clear(); },
    call(r, k) { for (const [v, s] of r.fans) if (Math.hypot(v.x - r.x, v.z - r.z) < HEAR && !v.news.in.has(s)) say(v, { t: 'call', s, k }); },
    mates: r => [r.user, ...[...r.slots.keys()].map(q => q.user)],
    beat(k, t) {
      let map = null; for (const r of riders) {
        const turn = r.n + k; if (r.placed && turn % LOOK === 0) look(r); if (!r.link?.open || r.away) continue; flush(r); if (r.fresh || turn % CHART === 0) r.link.bytes(map ||= chart());
        if (r.fresh) r.unseen.fill(1); r.fresh = false; let n = 0; const { view, unseen } = r; for (let s = 1; s <= BESIDE; s++) if (view[s]) n += due(r, view[s], s, k); if (!n) continue; const b = new Uint8Array(HEAD + n * (SIZE + 1)); b[0] = STATES; put32(b, 1, t); b[5] = n; let o = HEAD;
        for (let s = 1; s <= BESIDE; s++) { const q = view[s]; if (!q) continue; const m = due(r, q, s, k); if (!m) continue; for (let i = q.many - m; i < q.many; i++) { b[o] = s; b.set(q.states[i], o + 1); o += SIZE + 1; } if (unseen[s]) { unseen[s] = 0; if (q.link && t - q.heard > 1000) put16(b, o - SIZE, Math.round(t)); } } r.link.bytes(b); // çoktandır duran sürücünün eski saati, onu yeni gören telefona "kopmuş" görünürdü
      }
    },
    step(t) { for (const R of races) { R.race.step(t); if (R.race.phase === 'over') { races.delete(R); for (const q of [...R.crew]) part(R, q); } } },
    on: {
      race: (r, course) => propose(r, course), 'race-in'(r) { const R = inRace(r); if (R.racing.size >= SEATS) refuse('full'); if (R.race.phase === 'open') R.racing.add(r); R.race.join(r, now()); },
      'race-pass'(r) { const R = inRace(r); if (R.racing.has(r)) return; R.race.pass(r, now()); if (r.race === R) part(R, r); say(r, { t: 'race', race: null }); }, 'race-go': r => inRace(r).race.go(r, now()), 'race-out'(r) { const R = inRace(r); R.race.quit(r, now()); if (r.race === R && R.race.phase === 'open') { part(R, r); say(r, { t: 'race', race: null }); } },
      gate: (r, m) => inRace(r).race.gate(r, m.i, m.ms, m.fine ?? 0, now()), end: (r, m) => inRace(r).race.end(r, m.ms, m.fine ?? 0, now()),
    },
  };
}
