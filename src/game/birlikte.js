import { clamp } from '../core/math.js';
import { t } from '../i18n/index.js';
import { courseOf } from '../net/codec.js';
import { apart } from './apart.js';

/**
 * Odadaki arkadaşlarla sürmenin oyun yanı: yan yana durmak, birinin yanına gitmek, odadaki yarış.
 * Yarışın akışı sunucudadır (docs/ONLINE.md "Yarış"); burada sürücü başlangıç yerine konur, görev (missions.together) sunucunun saatiyle başlar, geçilen kapılar yollanır, sıra ve aradaki fark hesaplanır.
 * Ekranlar: propose(hat), race, item(), mine(), table(), points; yarışın soru levhası ui/davet.js, sonucu ui/kart.js.
 *   teleport(yer, sonra) perde o an kapalıysa false döner · awake() ekranları kapatıp sürüşe geçer · riding() oyuncu bisikletin başında mı (başlık filmi değil)
 */
const POINTS = [10, 8, 6, 5, 4, 3], REST = 0.2; // arka arkaya yarışların puanı; sn: sıra bu arayla hesaplanır
export function createTogether({ net, missions, ground, player: P, bus, teleport, awake, riding }) {
  const cup = new Map(), marks = new Map(); let placing = null, link = null, tick = 0, lead = null, runs = 0, counted = 0; // cup: kimlik -> bu odadaki puanı; marks: yer -> hattaki ilerleyişi; placing: başlangıca konacağı yarışın anı; lead: ilk geçtiğim kapı, ardımdakinin farkı beklenir; counted: puanı yazılmış son yarış
  const line = id => missions.lines.find(l => l.id === id) || null, spot = q => (net.room ? apart(ground, q, net.room.seat) : q);
  const mine = () => net.mine(), racers = () => net.race?.riders || [];

  /** Sunucu saydı: başlangıçta yerini al. Ekran açıksa kapanır, perde kapalıysa bir sonraki karede yeniden denenir. */
  function place() {
    const r = net.race, l = r && line(r.id), k = racers().findIndex(q => q.s === net.room?.seat); if (!r || r.at !== placing || r.phase !== 'count' && r.phase !== 'run' || k < 0) { placing = null; return; } if (!riding()) return awake();
    const at = r.at, grid = apart(ground, l.item.at, k); let go = performance.now() + at - net.clock.now(); const left = () => { if (net.race?.at === at && net.race.phase === 'count') go = performance.now() + at - net.clock.now(); return (go - performance.now()) / 1000; }; // kalkıştan sonra kendi saatiyle yürür: sunucunun saati kareden kareye oynar, hat kopabilir
    const on = () => net.race?.at === at, L = {
      at, left, place: k + 1, of: racers().length, back: () => teleport(grid),
      gate(i, fine) { if (!on()) return null; const ms = net.gate(i, Math.round(fine * 1000)); if (!ms) return null; let near = null; for (const [s, g] of passed(i)) if (s !== net.room?.seat && (!near || g > near.ms)) near = { s, ms: g }; lead = near ? null : { i, ms }; return near && { s: (ms - near.ms) / 1000, name: nameOf(near.s) }; },
      finish(fine) { return (on() && net.finish(Math.round(fine * 1000)) || 0) / 1000; },
    };
    teleport(grid, () => { placing = null; link = L; lead = null; missions.together(r.id, L); });
  }
  /** Kapıdan geçiş anları: kapı -> [[yer, ms]]. */
  const gates = new Map(), passed = i => gates.get(i) || [], nameOf = s => racers().find(q => q.s === s)?.name || '';

  /** Hattaki ilerleyiş: geçilen kapı + sonrakine doğru alınan pay. */
  function progress(points, g, at) { const a = points[g], b = points[g + 1]; if (!b) return g; if (!at) return g; const dx = b.x - a.x, dz = b.z - a.z; return g + clamp(((at.x - a.x) * dx + (at.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 0.99); }
  function rank() {
    const r = net.race, act = missions.active; if (!link || r?.at !== link.at || act?.id !== r.id || act.run.phase !== 'run') return; const pts = line(r.id).item.src.points, me = progress(pts, act.run.gate - 1, P.pos); let ahead = 0, of = 1;
    for (const q of r.riders) { if (q.s === net.room?.seat || q.out) continue; of++; if (q.end) { ahead++; continue; } const v = net.riders.get(q.s)?.track; const u = progress(pts, q.g, v?.n ? v.view : null); marks.set(q.s, u); if (u > me) ahead++; }
    link.place = ahead + 1; link.of = of;
  }

  bus.on('net', e => {
    if (e.what === 'room' && !net.room) { cup.clear(); runs = 0; link = null; }
    if (e.what === 'gate') { const l = gates.get(e.i) || []; l.push([e.s, e.ms]); gates.set(e.i, l); if (lead?.i === e.i && e.s !== net.room?.seat) { bus.emit('gap', { s: (lead.ms - e.ms) / 1000, name: nameOf(e.s) }); lead = null; } }
    if (e.what !== 'race') return; const r = e.race, me = mine();
    if (r?.phase === 'count' && me && !me.out && placing !== r.at && link?.at !== r.at && line(r.id)) { placing = r.at; gates.clear(); lead = null; }
    if (r?.phase === 'done' && counted !== r.at) { counted = r.at; runs++; r.riders.forEach((q, i) => { const c = cup.get(q.id) || { name: q.name, n: 0 }; c.name = q.name; c.n += q.end ? POINTS[i] || 2 : 0; cup.set(q.id, c); }); }
  });
  // Tek başına iniş: süre takı geçerken ya da sayım bitince işlemeye başlar
  const solo = () => { const a = missions.active; if (a?.kind === 'race' && !a.run.room) net.scores?.begin(a.id); };
  bus.on('checkpoint', e => { if (e.i === 0) solo(); }); bus.on('countdown', e => { if (e.n === 0) solo(); });
  bus.on('mission', e => { if (e.state === 'start' || !link) return; const q = mine(); if (e.state !== 'win' && net.race?.at === link.at && q && !q.end && !q.out) net.send({ t: 'race-out' }); if (e.state !== 'win') link = null; });

  return {
    spot, line, mine, /** Bu odada bitmiş yarışların puanı (en az iki yarış olunca yazılır). */ points: id => (runs > 1 ? cup.get(id)?.n ?? 0 : null),
    get race() { return net.race; }, get item() { return net.race && line(net.race.id); }, /** Yarış ya da daveti sürüyor: yenisi önerilemez. */ get busy() { return !!net.race && net.race.phase !== 'done'; }, /** Bu yarıştan hâlâ yolda olanlar. */ get still() { return net.race?.phase === 'run' ? net.race.riders.filter(q => !q.end && !q.out).length : 0; },
    propose(id) { const l = line(id); return !!l && net.send({ t: 'race', course: courseOf(l.item.src) }); },
    /** Odadaki yarışın sırası, kart ve oda sayfası için. */
    table() {
      return racers().map(q => { const you = q.s === net.room?.seat, w = you ? null : net.riders.get(q.s)?.wear, p = this.points(q.id); return { you, name: q.name, bike: w?.bike || '', time: q.end ? q.ms / 1000 : null, points: p, seat: q.s, note: q.out ? t('Dropped out') : q.end ? '' : t('On the way') }; });
    },
    /** Arkadaşının az önce geçtiği yere. */
    visit(r) { const q = r?.track.behind(5); if (!q) return false; const v = clamp(r.track.view.speed || 0, 0, 7); if (missions.active) missions.abort(); return teleport({ ...spot(q), v }); },
    update(dt) { if (placing) place(); if ((tick -= dt) <= 0) { tick = REST; rank(); } },
  };
}
