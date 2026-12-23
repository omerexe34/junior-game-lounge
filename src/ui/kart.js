import { h, icon, text, num, tl, clock, reduced } from './dom.js';
import { createPiggy } from './kumbara.js';
import { thumb, warmThumbs } from './thumbs.js';
import { MEDAL_NAME } from './worldinfo.js';

/**
 * Sonuç kartı: her koşunun sonunda. Hattın emaye tabelasına madalya damgası vurulur, fişte para sayılır, tek hediye ve sıradaki bisikletin çubuğu gelir.
 * Damga, madalya ezgisinin son vuruşuna denk düşer (audio/shots.js 'result'); sayım başlarken kesenin sesi çıkar (missions.tell).
 * Hiçbir şey beklenmez: GUARD'dan sonra düğmeler çalışır, sayım bitmeden çıkılabilir. Arkada dünya birkaç saniye daha yaşar (main.js).
 */
const GUARD = 450, HIT = { gold: 0.94, silver: 0.42, bronze: 0.3 }, COUNT = [0.45, 1], ROWS = 4; // ms: sürerken ekrana basan parmak kartı kapatmasın; sn: damganın anı, sayımın en az ve en çok süresi; fişteki en çok satır
const SEAL = '<svg viewBox="0 0 100 118" aria-hidden="true"><path class="kur" d="M24 2h22l10 38H38zM54 2h22L62 40H44z"/><circle class="alt" cx="50" cy="75" r="41"/><circle class="ust" cx="50" cy="71" r="41"/>'
  + '<circle class="ic2" cx="50" cy="71" r="32"/><path class="yil" d="M50 47l7.1 15 16.4 2-12.1 11.3 3.1 16.3L50 83.6 35.5 91.6l3.1-16.3L26.5 64l16.4-2z"/></svg>';
const sign = d => (d < 0 ? '−' : '+'), sec = d => Math.abs(d).toFixed(2).replace('.', ',') + ' sn';

export function createCard(ctx) {
  const name = h('h2'), value = h('b.kdeger'), note = h('span.knot'), aim = h('span.kaim'), seal = h('div.kmadalya', { svg: SEAL }), plate = h('div.ktabela', null, name, value, note, aim, seal);
  const total = h('b.ktoplam'), rows = h('div.ksatir'), slip = h('div.kfis', null, total, rows), gift = h('div.khediye'), piggy = createPiggy();
  let r = null, t0 = 0, told = true, hit = true, open = false, shown = -1, k0 = 0;
  const go = fn => () => { if (performance.now() - t0 > GUARD) fn(); };
  const upName = h('span'), up = ctx.btn('btn.yellow.kyukari', [h('span.kbuyuk', null, icon('summit'), 'Yukarı çık'), upName], go(() => ctx.leave(() => ctx.act('lift', r.up?.id))), { 'data-focus': true });
  const again = ctx.btn('btn', [icon('respawn'), 'Bir daha'], go(() => ctx.leave(() => ctx.act('startMission', r.id)))), garage = ctx.btn('btn', [icon('garage'), 'Garaj'], go(() => ctx.open(ready() ? 'shop' : 'garage')));
  const free = ctx.btn('btn.kserbest', [icon('close'), 'Serbest sür'], go(() => ctx.leave())), ready = () => ctx.missions?.nextBuy?.ok;
  const el = h('section.screen.kart', { role: 'dialog', 'aria-label': 'Sonuç' }, h('div.kust', null, h('div.ksol', null, plate, piggy.el), h('div.ksag', null, slip, gift)), h('div.kalt', null, free, again, garage, up));

  /** Derecenin altındaki söz: ilk mi, rekor mu, değilse eldeki rekor. */
  function record() {
    const race = r.time != null && r.kind === 'race', v = race ? r.time : r.score; if (r.fail || v == null) return r.note || ''; if (r.before == null) return race ? 'İlk derecen' : 'İlk puanın';
    const d = v - r.before; return race ? (d < 0 ? `Yeni rekor: ${sign(d)}${sec(d)}` : `Rekorun ${clock(r.before)}`) : d > 0 ? `Yeni rekor: +${num(d)}` : `Rekorun ${num(r.before)}`;
  }
  function paint() {
    const race = r.kind === 'race', m = r.medal, tag = r.kind === 'delivery' ? 'teslim' : m || 'yok'; text(name, r.name); text(value, r.fail || (race ? clock(r.time) : r.score != null ? num(r.score) : 'Teslim edildi'));
    text(note, record()); text(aim, r.aim ? `${MEDAL_NAME[r.aim.medal]} için ${race ? clock(r.aim.at) : num(r.aim.at)}` : r.points && race ? `En iyi kombo ${num(r.points)}` : ''); plate.classList.toggle('olmadi', !!r.fail);
    seal.className = 'kmadalya ' + tag; seal.setAttribute('aria-label', m ? MEDAL_NAME[m] + ' madalya' : ''); seal.hidden = !!r.fail;
    const L = r.parts.length > ROWS ? [...r.parts.slice(0, ROWS - 1), { label: 'Diğer', money: r.parts.slice(ROWS - 1).reduce((n, p) => n + p.money, 0) }] : r.parts;
    rows.replaceChildren(...L.map(p => h('div', null, h('span', null, p.label), h('b', null, tl(p.money))))); slip.hidden = !r.money;
    const g = r.gift; gift.hidden = !g; if (g) gift.replaceChildren(g.kind === 'item' ? thumb(g.id) : icon(g.kind === 'level' ? 'star' : 'medal'), h('span', null, h('small', null, g.kind === 'item' ? 'Hediye' : g.kind === 'level' ? 'Seviye atladın' : g.name), h('b', null, g.kind === 'level' ? 'Seviye ' + g.level : g.name && g.kind === 'item' ? g.name : g.won)));
    up.hidden = !r.up; if (r.up) text(upName, `${r.up.name}, ${r.up.drop} m iniş`);
  }
  /** Dükkândan dönüşte de çağrılır: para ve bisiklet değişmiş olabilir. */
  function money() { const n = ctx.missions?.piggy; piggy.show(n, told || !n || n.bike !== r.next?.bike ? undefined : k0); garage.classList.toggle('yellow', !!ready()); }
  const put = v => { if (v !== shown) { shown = v; text(total, '+' + tl(v)); } }, stage = n => { for (const [c, on] of [['damga', n > 0], ['fis', n > 1], ['armagan', n > 2]]) el.classList.toggle(c, on); };
  /** Kesenin sesi ve yazısı bir kez: kart sayım başlamadan kapansa bile. */
  const tell = () => { if (!told) { told = true; ctx.missions?.tell?.(r); } };
  function finish() { hit = true; open = false; put(r.money); piggy.fill(1); stage(3); }
  return {
    el, close() { if (r) { tell(); finish(); } },
    open(result) {
      if (!result) { if (r) money(); return; } r = result; t0 = performance.now(); told = hit = false; open = true; shown = -1; k0 = r.next ? Math.max(0, r.next.k - r.money / r.next.price) : 0;
      warmThumbs(); paint(); money(); put(0); stage(0); ctx.buzz(12); if (reduced()) { tell(); finish(); }
    },
    update() {
      if (!open) return; const t = (performance.now() - t0) / 1000, at = r.fail ? 0.15 : HIT[r.medal] ?? HIT.silver, dur = Math.min(COUNT[1], COUNT[0] + r.money / 4000), k = Math.min(1, Math.max(0, (t - at - 0.12) / dur)), e = 1 - (1 - k) ** 3;
      if (!hit && t >= at) { hit = true; stage(1); if (!r.fail) ctx.buzz(r.medal === 'gold' ? 45 : 28); } if (k > 0 && !told) { tell(); stage(2); } put(Math.round(r.money * e)); piggy.fill(e); if (k >= 1) finish();
    },
  };
}
