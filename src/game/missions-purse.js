import { mark, t } from '../i18n/index.js';
import { comboPay, comboXp, levelGift } from './missions-econ.js';

/**
 * Kese: sürerken kazanılan her şey sessizce kayda geçer (uygulama o anda kapansa da kaybolmaz); yazısı ve sesi sürüş bitince bir kez
 * gelir, ya sonuç kartında ya da oyuncu durunca. Kombolar üst üste toplanmaz: bir inişin yalnız en iyi kombosu ödenir.
 * Kazancın adı (label) içeride İngilizce anahtardır, keseden çevrilmiş çıkar (close).
 */
export function createPurse({ store, bus }) {
  const D = store.data, parts = new Map(); let sum = 0, told = 0, best = 0, comboPaid = 0, level = D.level, seen = D.level, stone = null;
  function put(money, label, n, most) { if (!money) return; store.money(money, label, true); sum += money; const p = parts.get(label); if (p) { p.money += money; p.n = most ? Math.max(p.n, n) : p.n + n; } else parts.set(label, { money, n, most }); }
  /** n: sayılan kazançta 1 ("Altın dişli ×3"), ötekilerde 0. most: n toplanmaz, en büyüğü kalır (zincirin boyu). */
  function add(money, xp, label, n = 0, most = false) { put(money, label, n, most); if (xp) store.xp(xp, true); while (level < D.level) put(levelGift(++level), t('Level {n}', { n: level }), 0); }
  return {
    add,
    /** Yazılan ya da hâlâ açık olan kombo; fatigue: aynı köşede tekrarlananın payı. from: açıkken sayılmış puanı, onun parası (payı düşmeden) ödenmiştir. */
    combo(score, fatigue = 1, from = 0) { if (score > best) best = score; const m = comboPay(score, fatigue) - comboPay(from); if (m > comboPaid) { put(m - comboPaid, mark('Combo'), 0); comboPaid = m; } }, comboXp(score, fatigue) { add(0, comboXp(score, fatigue)); },
    /** Kilometre taşı: birkaçı birden gelirse en değerlisinin adı söylenir, hepsi ödenir. */
    milestone(m) { add(m.money, m.xp, m.name); if (!stone || m.money > stone.money) stone = m; },
    /** Henüz söylenmemiş para; söylendikten sonra oyuncu yola çıkana dek son ödeme. */
    get earned() { return sum || told; }, moved() { told = 0; }, get waiting() { return sum > 0 || level > seen; },
    /** Keseyi boşaltır: { money, parts: [{ label, money }], combo: en iyi kombo, level: varılan yeni seviye ya da 0, mark: kilometre taşı ya da null } */
    close() {
      const bag = { money: sum, parts: [...parts].map(([label, p]) => ({ run: !!p.most, label: p.n > 1 ? `${t(label)} ×${p.n}` : t(label), money: p.money })), combo: best, level: level > seen ? level : 0, mark: stone };
      told = sum; sum = best = comboPaid = 0; seen = level; stone = null; parts.clear(); return bag;
    },
    /** Boşaltılan kesenin sesi ve yazısı: para, seviye, kilometre taşı. */
    tell(bag) {
      if (bag.money) bus.emit('money', { amount: bag.money, total: D.money }); if (bag.level) bus.emit('level', { level: bag.level });
      if (bag.mark) bus.emit('milestone', { id: bag.mark.id, name: bag.mark.name, desc: bag.mark.desc, reward: bag.mark.money });
    },
    /** Sayfa yenilenirse (ui/donus.js): para kayıttadır, yalnız henüz söylenmemişi taşınır. */
    keep: () => [sum, best, comboPaid, seen, [...parts].map(([k, p]) => [k, p.money, p.n, p.most])], load([a, b, c, d, list]) { sum = a; best = b; comboPaid = c; seen = d; for (const [k, money, n, most] of list) parts.set(k, { money, n, most }); },
    /** Kesenin dışından gelen deneyim (hile, geliştirici) de seviye zarfını getirir. */
    sync() { if (level > D.level) level = seen = D.level; add(0, 0); }, reset() { parts.clear(); sum = told = best = comboPaid = 0; level = seen = D.level; stone = null; },
  };
}
