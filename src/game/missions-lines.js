import { runUp } from './missions-aim.js';

/**
 * Hatlar: oyunun döngüsü "in, yukarı çık, in" bunların üstünde döner. Her hat tepeden başlayan bir yarıştır. Yukarı çıkan oyuncu ilk takın
 * gerisine yuvarlanırken bırakılır (main.js lift); takı geçince süre işler, geri sayım yoktur.
 */
const ORDER = ['tepedenLimana', 'dag_slalom', 'dag_sarikiz', 'batiHatti', 'dag_cam', 'gecitler', 'dag_kaz', 'macka']; // kolaydan zora, kasaba ile dağ dönüşümlü
const ROLL = { back: 7, v: 6.5 }; // ilk taka uzaklık (m) ve bırakılış hızı (m/s)

export function createLineBook({ list, ground, data: D }) {
  const at = id => { const i = ORDER.indexOf(id); return i < 0 ? 99 : i; }, lines = list.filter(i => i.kind === 'race').sort((a, b) => at(a.id) - at(b.id));
  const all = lines.map(item => ({ id: item.id, name: item.name, drop: Math.round(item.src.points[0].y - item.src.points.at(-1).y), item })), byId = new Map(all.map(l => [l.id, l])); let last = '';
  /** Döngüde kaç kez inildi. Yarışın kendi sayacından ayrıdır: eski kayıttaki oyuncu da her hattın ilk iniş ödülünü bir kez alır. */
  const rides = id => D.done['in:' + id] || 0;
  return {
    all, rides, get: id => byId.get(id) || null, total: () => all.reduce((n, l) => n + rides(l.id), 0),
    rode(id) { D.done['in:' + id] = rides(id) + 1; last = id; }, forget() { last = ''; },
    /** Sıradaki hat: inilmemişlerin ilki, sonra madalyası en düşük, en az inilmiş olan. Az önce inilen hat arka arkaya önerilmez. */
    next() {
      const pick = all.filter(l => l.id !== last), list = pick.length ? pick : all, fresh = list.find(l => !rides(l.id)); if (fresh) return fresh;
      return list.reduce((a, b) => (b.item.medal - a.item.medal || rides(b.id) - rides(a.id)) < 0 ? b : a, list[0]) || null;
    },
    /** Hattın başında yuvarlanmaya başlanacak yer { id, x, y, z, yaw, v }: ilk takın gerisi, önü engelsiz. */
    roll(id) { const l = byId.get(id); return l ? (l.start ||= { id, v: ROLL.v, ...runUp(ground, l.item.src.points[0], ROLL.back) }) : null; },
  };
}
