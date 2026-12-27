import { clamp } from '../core/math.js';
import { apart } from './apart.js';
import { createRoomRace } from './race-room.js';

/**
 * Odadaki arkadaşlarla sürmenin oyun yanı: yan yana durmak, birinin yanına gitmek, yarış başlatmak, odanın puanı. Yarışın kendisi race-room.js'te, akışı sunucudadır (docs/ONLINE.md "Yarış").
 *   propose(hat) arkadaş odasında herkesi hemen sayıma alır; yabancıların da olduğu açık odada katılmak ister mi diye sorar
 *   teleport(yer, sonra) perde o an kapalıysa false döner · enter(yer, sonra) hangi ekranda olursa olsun oyuncuyu çizgiye getirir
 */
const POINTS = [10, 8, 6, 5, 4, 3]; // arka arkaya yarışların puanı
export function createTogether({ net, missions, ground, player: P, bus, teleport, enter }) {
  const cup = new Map(), crew = createRoomRace({ net, missions, ground, bus, enter }); let runs = 0, counted = 0, last = '', choice = '', code = ''; // cup: kimlik -> bu odadaki puanı; counted: puanı yazılmış yarışın anı; last: oyuncunun son görevi odadaki yarışsa hattı; choice: düğmenin başlatacağı hat
  const line = id => missions.lines.find(l => l.id === id) || null, spot = q => (net.room ? apart(ground, q, net.room.city ? net.room.n % 15 : net.room.seat) : q), live = () => !!net.race && net.race.phase !== 'done';

  bus.on('net', e => {
    if (e.what === 'room' && net.room?.code !== code) { code = net.room?.code; cup.clear(); runs = 0; choice = last = ''; } // başka odaya doğrudan da geçilir
    if (e.what !== 'race' || !e.race) return; const r = e.race; if (line(r.id)) choice = r.id;
    if (r.phase === 'done' && counted !== r.at) { counted = r.at; runs++; r.riders.forEach((q, i) => cup.set(q.id, (cup.get(q.id) || 0) + (q.end ? POINTS[i] || 2 : 0))); }
  });
  // Tek başına iniş: süre takı geçerken ya da sayım bitince işlemeye başlar
  const solo = () => { const a = missions.active; if (a?.kind === 'race' && !crew.on) net.scores?.begin(a.id); };
  bus.on('checkpoint', e => { if (e.i === 0) solo(); }); bus.on('countdown', e => { if (e.n === 0) solo(); });
  bus.on('mission', e => { if (e.state === 'start') last = net.race?.id === e.id && net.race.phase === 'count' ? e.id : ''; });

  return {
    crew, spot, line, mine: () => net.mine(), /** Bu odada bitmiş yarışların puanı (en az iki yarış olunca yazılır). */ points: id => (runs > 1 ? cup.get(id) ?? 0 : null),
    get last() { return last; }, get race() { return net.race; }, get item() { return net.race && line(net.race.id); }, /** Yarış ya da daveti sürüyor: yenisi başlatılamaz. */ get busy() { return live(); }, /** Bu yarıştan hâlâ yolda olanlar. */ get still() { return net.race?.phase === 'run' ? net.race.riders.filter(q => !q.end && !q.out && q.s !== net.room?.seat).length : 0; },
    /** Yarış düğmesinin hattı: odada son yarışılan, yoksa oyuncunun sıradaki hattı. */ get next() { return line(choice) || missions.nextLine() || missions.lines[0]; },
    propose(id) { return !!line(id) && net.phase === 'in' && crew.offer(id); },
    /** Bu yarışta yokum: başlamadan da sürerken de sessizce çıkar. */
    quit() { net.send({ t: 'race-out' }); if (last && missions.active?.id === last) missions.abort(); },
    /** Arkadaşının az önce geçtiği yere. */
    visit(r) { const q = r?.track.behind(5); if (!q) return false; const v = clamp(r.track.view.speed || 0, 0, 7); if (missions.active) missions.abort(); return teleport({ ...spot(q), v }); },
  };
}
