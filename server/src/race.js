import { refuse } from './refusal.js';

/** Sürelerin hepsi ms. wait: katılım beklenir, lead: başlama yerine ışınlanıp hazırlanma, after: birinci bitirince ötekilere kalan, show: sonuç durur. */
export const TIMES = { wait: 30e3, lead: 6e3, after: 45e3, show: 60e3, lost: 10e3 };
const LATE = 1500, NEAR = 100; // iki saatin farkına tanınan pay; bitiren sürücünün az önce görüldüğü yer bitişe en çok bu kadar uzaktır (m)

/**
 * Odadaki yarış: önerilir (open), katılanlar toplanır, sunucunun saatiyle başlar (count, at), herkes kendi telefonunda sürer (run), sonuç asılır (done).
 * all: arkadaş odasında soru sorulmaz, odadaki herkes hemen yarıştadır ve sayım başlar. most: en çok katılan; oda daha kalabalıksa önerenin yanındakiler.
 * Kopan, çıkan ya da duran kimse ötekileri bekletmez. room: { tell(ileti), present() bağlı ve oyunda olan sürücüler }, record(user, course, ms) dereceyi listeye yazar.
 */
export function createRace({ room, course, by, all = false, most = Infinity, now, record, times = TIMES }) {
  const riders = [], asked = new Set(); let phase = 'open', until = now + times.wait, at = 0, first = 0; // riders: { s, id, name, user, g kapı, ms, fine, end, out, best, rank }
  const find = r => riders.find(q => q.user === r.user), racing = q => !q.end && !q.out, tell = why => room.tell({ t: 'race', race: phase === 'over' ? null : state(), ...(why && { why }) });
  /** Bitirenler süresine, kalanlar geldiği yere göre. */
  const order = () => [...riders].sort((a, b) => !!b.end - !!a.end || (a.end ? a.ms - b.ms : !!a.out - !!b.out || b.g - a.g || a.ms - b.ms));
  const state = () => ({ id: course.id, phase, by: riders[0]?.s ?? -1, gates: course.n, ...(phase === 'open' ? { until } : { at }), riders: (phase === 'open' || phase === 'count' ? riders : order()).map(({ user, ...q }) => q) });
  function add(r) { riders.push({ s: r.seat, id: r.id, name: r.name, user: r.user, g: 0, ms: 0, fine: 0, end: false, out: '' }); asked.add(r.user); }
  function begin(t) { phase = 'count'; at = Math.round(t + times.lead); tell(); }
  const close = why => { phase = 'over'; tell(why); };
  /** Herkes yanıtladıysa süre beklenmez. */
  const ready = t => { if (phase === 'open' && riders.length > 1 && room.present().every(r => asked.has(r.user))) begin(t); };
  function settle(t) { if (phase !== 'count' && phase !== 'run') return; if (riders.some(racing)) return; phase = 'done'; until = t + times.show; tell(); }
  const running = r => { const q = find(r); return phase === 'run' && q && racing(q) ? q : null; };
  add(by); if (all) { const L = room.present().filter(r => !find(r)); if (L.length >= most) L.sort((a, b) => Math.hypot(a.x - by.x, a.z - by.z) - Math.hypot(b.x - by.x, b.z - by.z)); for (const r of L.slice(0, most - 1)) add(r); begin(now); } else tell();
  return {
    get phase() { return phase; }, state,
    join(r, t) { if (phase !== 'open') refuse('late'); if (!find(r)) { if (riders.length >= most) refuse('full'); add(r); tell(); ready(t); } },
    /** "Şimdi değil": oyuncu katılmıyor, beklenmesin. */
    pass(r, t) { if (phase === 'open' && !find(r)) { asked.add(r.user); if (riders.length === 1 && room.present().every(q => asked.has(q.user))) close('alone'); else ready(t); } },
    /** Öneren beklemeden başlatır; tek başına da başlatabilir. */
    go(r, t) { if (phase !== 'open') refuse('late'); if (riders[0].user !== r.user) refuse('not_yours'); begin(t); },
    /** Yarıştan ya da odadan çıktı. */
    quit(r, t, why = 'left') {
      const i = riders.findIndex(q => q.user === r.user); if (i < 0) { if (phase === 'open') ready(t); return; } if (phase === 'open') { riders.splice(i, 1); if (riders.length) { tell(); ready(t); } else close('left'); return; }
      if (phase !== 'done' && racing(riders[i])) { riders[i].out = why; tell(); settle(t); }
    },
    /** Geçilen kapı. Saate sığmayan ileti sayılmaz: gecikmiş ya da uydurmadır. */
    gate(r, i, ms, fine, t) { const q = running(r); if (!q || !fits(ms, fine, t) || !Number.isInteger(i) || i <= q.g || i >= course.n || ms < Math.max(q.ms, course.reach[i])) return; q.g = i; q.ms = ms; q.fine = fine; room.tell({ t: 'gate', s: q.s, i, ms }); },
    end(r, ms, fine, t) {
      const q = running(r); if (!q) return; const [x, z] = course.finish; if (!fits(ms, fine, t) || ms < course.min || ms < q.ms || t - r.heard < 1000 && Math.hypot(r.x - x, r.z - z) > NEAR) { q.out = 'void'; tell(); return settle(t); }
      q.end = true; q.g = course.n - 1; q.ms = ms; q.fine = fine; first ||= t; const b = record(r.user, course, ms); q.best = b.record; q.rank = b.rank; tell(); settle(t);
    },
    /** Saniyede birkaç kez. */
    step(t) {
      if (phase === 'open' && t >= until) riders.length > 1 ? begin(t) : close('alone'); else if (phase === 'count' && t >= at) { phase = 'run'; tell(); } else if (phase === 'done' && t >= until) phase = 'over';
      if (phase !== 'run') return; const late = t > at + Math.max(course.gold * 4000, course.gold * 1000 + 180e3) || first && t > first + Math.max(times.after, (first - at) / 2), here = new Set(room.present().map(r => r.user)); let gone = false;
      for (const q of riders) { if (here.has(q.user)) q.lost = 0; else q.lost ||= t; if (racing(q) && (late || q.lost && first && t - q.lost > times.lost)) { q.out = late ? 'time' : 'lost'; gone = true; } } if (gone) { tell(); settle(t); }
    },
  };
  /** Süre, başlangıçtan beri geçenden uzun olamaz; ceza saatte geçmez. */
  function fits(ms, fine, t) { return Number.isInteger(ms) && Number.isInteger(fine) && fine >= 0 && fine <= ms && ms - fine <= t - at + LATE; }
}
