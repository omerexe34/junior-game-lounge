import { clamp } from '../core/math.js';
import { courseOf } from '../net/codec.js';
import { loadoutOf } from '../net/wear.js';

/**
 * Odadaki arkadaşlarla yarış: sunucunun yarışını (docs/ONLINE.md "Yarış") oyundaki yarışa bağlar. Ekranlar yalnız offer, join, pass, go ve net.race'i kullanır; gerisi buradadır:
 * sayım başlayınca katılanlar başlangıçta yan yana dizilir, ışıklar sunucunun saatiyle yanar, sıra ve kapı farkı arkadaşlara göre yazılır, biten listesi ötekiler geldikçe yenilenir.
 *
 * Yarışın göstergesi (missions-modes.js raceRun, hud.js, kart.js) yanındakilerin kim olduğunu bilmez; rivals.js ile bu dosya aynı biçimi verir:
 *   on, racing, place, of          sürüyor mu, sıra yazılsın mı, sıra, kaç kişi
 *   begin(item, how, p)            yarış alındı
 *   update(dt, p, run)             her kare; run: { phase, time, gate }
 *   gap(k, time)                   k. kapıda en yakın öndekine (yoksa arkadakine) fark: { name, s } ya da null
 *   end(time)                      bitiş; sonuç listesi [{ id, name, bike, time (sn, null: yolda), you, out }]. time yoksa: bırakıldı
 *   left()                         yalnız arkadaşlarda: yeşile kalan sn (eksi: başlayalı geçen). Saat ondan okunur, telefon beklese de herkes için aynıdır
 * Kaydı oynayan rakipler bu yarışa girmez: her telefon onları kendi oyuncusuna göre sürdüğü için sıraları iki telefonda aynı olmazdı.
 */
const ROWS = [0, 1.35, -1.35, 2.7, -2.7, 4, -4], BACK = 2.3; // m: çizginin gerisinde yan yana, sığmayan bir sıra arkaya

export function createRoomRace({ net, missions, ground, bus, enter }) {
  let me = -1; const passed = new Map(), S = { friends: true, on: false, racing: false, place: 1, of: 1 }; let item = null, P = null, heard = 0, done = null, held = null; // passed: yer -> kapı geçişleri (sn); held: sürülen yarış, bağlantı koparsa saati ve listesi ondan okunur
  const race = () => net.race, lineOf = id => missions.list.find(o => o.id === id && o.kind === 'race') || null;
  const frac = (i, v) => { const a = P[i], b = P[i + 1]; if (!b) return 0; const dx = b.x - a.x, dz = b.z - a.z; return clamp(((v.x - a.x) * dx + (v.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 0.999); };

  /** k. katılanın başlangıç yeri: her telefonda aynı çıkar. */
  function stall(it, k) {
    const { at } = it, s = Math.sin(at.yaw), c = Math.cos(at.yaw), hit = {}; let n = 0; for (let row = 0; row < 6; row++) for (const a of ROWS) {
      const x = at.x + c * a - s * BACK * row, z = at.z - s * a - c * BACK * row, y = ground.height(x, z, at.y + 0.8); if (Math.abs(y - at.y) > 0.9) continue; ground.collide(x, z, 0.4, y + 0.4, y + 1.5, hit); if (hit.hit) continue; if (n++ === k) return { x, y, z, yaw: at.yaw };
    } return at;
  }
  function start(r) {
    const it = lineOf(r.id), k = r.riders.findIndex(q => q.s === net.room.seat); if (!it || k < 0 || heard === r.at) return; heard = r.at; me = net.room.seat; passed.clear(); for (const q of r.riders) passed.set(q.s, [0]); done = null; enter(stall(it, k), () => { if (net.race?.at === r.at && !net.mine?.()?.out) missions.start(r.id, false, S); });
  }
  bus.on('net', e => {
    if (e.what === 'gate') { const a = passed.get(e.s); if (a) a[e.i] = e.ms / 1000; return; } if (e.what !== 'race') return; const r = e.race; if (r) held = r; if (r && r.phase === 'count') start(r); else if (!r && S.on && !S.racing) missions.abort(); // yarış sürerken bağlantı koparsa oyuncu kendi saatiyle bitirir, emeği boşa gitmez
    if (done && r?.id === done.id && r.at === done.at) bus.emit('table', table());
  });
  /** Sonuç listesi; oyuncunun süresi kendi saatininki, sunucuya giden de odur. Hep aynı dizidir: kart, bitişten bir an sonra açılır, o arada gelen arkadaş da listede olsun. */
  function table() {
    const r = race()?.at === done.at ? done.last = race() : done.last, me = done.seat, bike = q => (q.s === me ? '' : loadoutOf(net.riders.get(q.s)?.wear || {}).bike), L = done.list; L.length = 0; for (const q of r?.riders || []) L.push({ id: q.id, name: q.name, bike: bike(q), you: q.s === me, out: !!q.out && q.s !== me, time: q.s === me ? done.time : q.end ? q.ms / 1000 : null });
    if (!L.some(o => o.you)) L.push({ id: '', name: '', bike: '', you: true, out: false, time: done.time }); return L.sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9) || a.out - b.out);
  }

  const left = () => { const r = race() || held; return r?.at ? (r.at - net.clock.now()) / 1000 : 0; };
  return Object.assign(S, {
    left, begin(it) { item = it; P = it.src.points; S.on = true; S.racing = false; S.place = 1; S.of = race()?.riders.length || 1; return true; },
    update(dt, p, run) {
      if (!S.on || run?.item !== item) return; S.racing = run.phase === 'run'; const r = race(); if (!r) { S.place = 0; return; } const i = Math.min(P.length - 1, run.gate), u = i - 1 + frac(i - 1, p.pos); let ahead = 0, of = 0;
      for (const q of r.riders) { if (q.out) continue; of++; if (q.s === net.room?.seat) continue; if (q.end) { ahead++; continue; } const v = net.riders.get(q.s)?.track; if (q.g + (v?.n ? frac(q.g, v.view) : 0) > u) ahead++; } S.place = ahead + 1; S.of = Math.max(of, S.place);
    },
    gap(k, time) {
      const r = race(); let a = null, b = null; net.gate(k, fine(time), Math.round(time * 1000)); if (!r) return null; const me = net.room?.seat; for (const q of r.riders) { if (q.s === me || q.out) continue; const t = passed.get(q.s)?.[k]; if (t != null) { if (!a || t > a.t) a = { t, q }; } else if (!b || q.g > b.g) b = q; }
      if (a) return { name: a.q.name, s: Math.max(0.01, time - a.t) }; const v = b && net.riders.get(b.s)?.track; if (!v?.n) return null; const w = v.view, d = Math.hypot(P[k].x - w.x, P[k].z - w.z); return { name: b.name, s: -clamp(d / Math.max(4, Math.hypot(w.vx, w.vz)), 0.05, 30) }; // arkadaki daha geçmedi: uzaklığını hızına bölen kestirme
    },
    end(time = null) {
      if (!S.on) return null; S.on = S.racing = false; const r = race(); if (time === null) { if (r?.phase === 'count' || r?.phase === 'run') net.send({ t: 'race-out' }); return null; }
      done = { id: item.id, at: held?.at, time, seat: net.room?.seat ?? me, last: r || held, list: Object.assign([], { friends: true }) }; net.finish(fine(time), Math.round(time * 1000)); /* karttaki süre ile ötekilerin gördüğü aynı olsun: başa baş bitişte iki telefon iki kazanan yazmasın */ return table();
    },
    /** Odaya yarış öner; yarış sürüyorsa sunucu neden olmadığını söyler. Arkadaş odasında sorulmaz, herkes hemen çizgidedir (all); açık odada sunucu önce sorar. */
    offer(id) { const it = lineOf(id); if (it) net.send({ t: 'race', course: courseOf(it.src), all: true }); return !!it; }, join: () => net.send({ t: 'race-in' }), pass: () => net.send({ t: 'race-pass' }), go: () => net.send({ t: 'race-go' }),
  });
  /** Kaçan kapıların cezası (ms): yarışın süresi eksi sunucunun saati. */
  function fine(time) { return Math.max(0, Math.round((time + left()) * 1000 / 100) * 100); }
}
