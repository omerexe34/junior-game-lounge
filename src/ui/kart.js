import { ITEMS } from '../data/catalog.js';
import { h, text, num, tl, clock, reduced } from './dom.js';
import { photo, setPhoto } from './foto.js';
import { thumb, warmThumbs } from './thumbs.js';
import { MEDAL_NAME, wish } from './worldinfo.js';

/**
 * Sonuç: hakemin fişi. Koşu bitince üst kenardan kâğıt sarkar: hattın adı, derece, üstüne vurulan madalya damgası, para dökümü, hediye. Sağ altta sıradaki hattın fotoğrafı durur.
 * Damga, madalya ezgisinin son vuruşuna denk düşer (audio/shots.js 'result'); sayım başlarken kesenin sesi çıkar (missions.tell).
 * Hiçbir şey beklenmez: GUARD'dan sonra düğmeler çalışır, sayım bitmeden çıkılabilir. Arkada dünya birkaç saniye daha yaşar (main.js).
 */
const GUARD = 450, HIT = { gold: 0.94, silver: 0.42, bronze: 0.3 }, COUNT = [0.45, 1], ROWS = 4; // ms: sürerken ekrana basan parmak kartı kapatmasın; sn: damganın anı, sayımın en az ve en çok süresi; fişteki en çok satır
const sec = d => d.toFixed(1).replace('.', ',') + ' sn';

export function createCard(ctx) {
  const name = h('h2'), value = h('b.kdeger'), seal = h('i.damga'), note = h('p'), aim = h('p'), rows = h('div.kdokum'), sum = h('span'), total = h('b'), gift = h('div.khediye'), next = h('p');
  const slip = h('div.fis', null, name, h('div.kderece', null, value, seal), note, aim, rows, h('div.ktoplam', null, sum, total), gift, next);
  let r = null, t0 = 0, told = true, hit = true, open = false, shown = -1;
  const go = fn => () => { if (performance.now() - t0 > GUARD) fn(); }, ready = () => !!ctx.missions?.nextBuy?.ok;
  const again = ctx.btn('btn', 'Bir daha', go(() => ctx.leave(() => ctx.act('startMission', r.id)))), garage = ctx.btn('btn', 'Garaj', go(() => ctx.open(ready() ? 'shop' : 'garage'))), free = ctx.btn('btn', 'Serbest sür', go(() => ctx.leave()));
  const pic = photo(''), upName = h('h3'), drop = h('p'), card = h('div.mkart.resimli', null, pic, h('div', null, upName, drop), ctx.btn('btn.yellow', 'Yukarı çık', go(() => ctx.leave(() => ctx.act('lift', r.up?.id))), { 'data-focus': true }));
  const el = h('section.screen.kart', { role: 'dialog', 'aria-label': 'Sonuç' }, slip, h('div.kson', null, h('div.kkucuk', null, again, garage, free), card));

  /** Derecenin altındaki söz: ilk mi, rekor mu, değilse eldeki rekor. */
  function record(race, v) {
    if (r.fail) return r.score != null ? r.fail : ''; if (v == null) return r.note || ''; if (r.before == null) return race ? 'İlk derecen' : 'İlk puanın'; const d = race ? r.before - v : v - r.before;
    return d <= 0 ? `Rekorun ${race ? clock(r.before) : num(r.before)}` : race && d < 0.05 ? 'Kıl payı yeni rekor' : `Rekorunu ${race ? sec(d) : num(d) + ' puan'} geçtin`;
  }
  /** Yeni seviye, onunla dükkânda açılan malla söylenir. */
  function opened(n) { const it = ITEMS.find(i => i.level === n); return [it && thumb(it.id), h('span', null, 'Seviye ' + n), it && h('b', null, it.name + ' açıldı')].filter(Boolean); }
  function paint() {
    const race = r.kind === 'race', v = race ? r.time : r.score ?? null, m = r.fail ? null : r.medal, word = r.fail && v == null ? r.fail : null, g = r.gift; text(name, r.name);
    text(value, word || (v == null ? 'Teslim edildi' : race ? clock(v) : num(v))); value.classList.toggle('uzun', !!word || v == null); text(note, record(race, v)); text(aim, r.aim ? `${MEDAL_NAME[r.aim.medal]} için ${race ? clock(r.aim.at) : num(r.aim.at)}` : '');
    seal.hidden = !m; seal.className = 'damga para var ' + m; text(seal, m ? MEDAL_NAME[m].toLocaleUpperCase('tr-TR') : '');
    const L = r.parts.length > ROWS ? [...r.parts.slice(0, ROWS - 1), { label: 'Diğer', money: r.parts.slice(ROWS - 1).reduce((n, p) => n + p.money, 0) }] : r.parts, one = L.length === 1;
    rows.replaceChildren(...(one ? [] : L).map(p => h('div', null, h('span', null, p.label), h('b', null, tl(p.money))))); text(sum, one ? L[0].label : 'Toplam'); rows.hidden = total.parentNode.hidden = !r.money;
    gift.hidden = !g; if (g) gift.replaceChildren(...(g.kind === 'item' ? [thumb(g.id), h('span', null, 'Hediye'), h('b', null, g.name)] : g.kind === 'level' ? opened(g.level) : [h('span', null, 'Hedef tamam'), h('b', null, g.name)]));
    card.hidden = !r.up; if (r.up) { setPhoto(pic, r.up.id); text(upName, r.up.name); text(drop, `${r.up.drop} m iniş`); }
  }
  /** Garajdan dönüşte de çağrılır: para ve bisiklet değişmiş olabilir. */
  const money = () => text(next, wish(ctx.missions?.piggy));
  const put = v => { if (v !== shown) { shown = v; text(total, '+' + tl(v)); } }, stage = n => { for (const [c, on] of [['vur', n > 0], ['say', n > 1], ['ver', n > 2]]) slip.classList.toggle(c, on); };
  /** Kesenin sesi ve yazısı bir kez: kart sayım başlamadan kapansa bile. */
  const tell = () => { if (!told) { told = true; ctx.missions?.tell?.(r); } };
  function finish() { hit = true; open = false; put(r.money); stage(3); }
  return {
    el, close() { if (r) { tell(); finish(); } },
    open(result) {
      if (!result) { if (r) money(); return; } r = result; t0 = performance.now(); told = hit = false; open = true; shown = -1; warmThumbs(); paint(); money(); put(0); stage(0); ctx.buzz(12); if (reduced()) { tell(); finish(); }
    },
    update() {
      if (!open) return; const t = (performance.now() - t0) / 1000, at = r.fail ? 0.15 : HIT[r.medal] ?? HIT.silver, dur = Math.min(COUNT[1], COUNT[0] + r.money / 4000), k = Math.min(1, Math.max(0, (t - at - 0.12) / dur));
      if (!hit && t >= at) { hit = true; stage(1); if (!r.fail) ctx.buzz(r.medal === 'gold' ? 45 : 28); } if (k > 0 && !told) { tell(); stage(2); } put(Math.round(r.money * (1 - (1 - k) ** 3))); if (k >= 1) finish();
    },
  };
}
