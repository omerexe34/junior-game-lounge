import { ITEMS, byId } from '../data/catalog.js';
import { coins, num, t, time, tn, upper } from '../i18n/index.js';
import { h, text, reduced } from './dom.js';
import { hasPhoto, photo, setPhoto } from './foto.js';
import { thumb, warmThumbs } from './thumbs.js';
import { MEDAL_NAME, wish } from './worldinfo.js';

/**
 * Sonuç: hakemin fişi. Koşu bitince üst kenardan kâğıt sarkar: hattın adı, derece, üstüne vurulan madalya damgası, para dökümü, hediye. Sağ altta sıradaki hattın fotoğrafı durur.
 * Damga, madalya ezgisinin son vuruşuna denk düşer (audio/shots.js 'result'); sayım başlarken kesenin sesi çıkar (missions.tell).
 * Hiçbir şey beklenmez: GUARD'dan sonra düğmeler çalışır, sayım bitmeden çıkılabilir. Arkada dünya birkaç saniye daha yaşar (main.js).
 */
const GUARD = 450, HIT = { gold: 0.94, silver: 0.42, bronze: 0.3 }, COUNT = [0.45, 1], ROWS = 4; // ms: sürerken ekrana basan parmak kartı kapatmasın; sn: damganın anı, sayımın en az ve en çok süresi; fişteki en çok satır

export function createCard(ctx) {
  const name = h('h2'), value = h('b.kdeger'), seal = h('i.damga'), note = h('p'), aim = h('p'), board = h('div.ksira'), teker = h('p.kteker'), rows = h('div.kdokum'), sum = h('span'), total = h('b'), gift = h('div.khediye'), next = h('p');
  const slip = h('div.fis', null, name, h('div.kderece', null, value, seal), note, aim, teker, board, rows, h('div.ktoplam', null, sum, total), gift, next);
  let r = null, t0 = 0, told = true, hit = true, open = false, shown = -1;
  const go = fn => () => { if (performance.now() - t0 > GUARD) fn(); }, ready = () => !!ctx.missions?.nextBuy?.ok;
  /** Koşu yarım kaldı ya da madalya gelmedi: başparmağın altındaki iş 'Bir daha' olur, sıradaki hat küçük düğmeye geçer. */
  const retry = () => !friends() && (!!r.fail || r.kind === 'race' && !r.medal);
  const same = () => (friends() ? offer(r.id) : ctx.leave(() => ctx.act(r.kind === 'race' ? 'lift' : 'startMission', r.id))), up = () => (friends() ? offer(r.up?.id) : ctx.leave(() => ctx.act('lift', r.up?.id)));
  const again = ctx.btn('btn', '', go(() => (retry() ? up() : same()))), garage = ctx.btn('btn', t('Garage'), go(() => ctx.open(ready() ? 'shop' : 'garage'))), free = ctx.btn('btn', t('Free ride'), go(() => ctx.leave()));
  /** Odadaki yarışın kartından herkese yeni yarış önerilir: aynı hat ya da sıradaki. */
  let mates = false; const offer = id => { if (ctx.together?.propose(id)) ctx.leave(); else ctx.toast({ text: t('No connection to the server'), kind: 'bad' }); }, friends = () => !!mates && !!ctx.net?.room && ctx.net.riders.size > 0, upBtn = ctx.btn('btn.yellow', '', go(() => (retry() ? same() : up())), { 'data-focus': true }), rest = h('p.kbekle', { hidden: true });
  const pic = photo(''), upName = h('h3'), drop = h('p'), card = h('div.mkart.resimli', null, pic, h('div', null, upName, drop), upBtn);
  const el = h('section.screen.kart', { role: 'dialog', 'aria-label': t('Result') }, slip, h('div.kson', null, h('div.kkucuk', null, again, garage, free), rest, card));

  const show = v => (r.kind === 'mile' ? t('{m} m', { m: num(v) }) : num(v));
  /** Derecenin altındaki söz: ilk mi, rekor mu, değilse eldeki rekor. */
  function record(race, v) {
    if (r.fail) return r.score != null ? r.fail : ''; if (v == null) return r.note || ''; if (r.before == null) return race ? t('Your first time') : t('Your first score'); const d = race ? r.before - v : v - r.before; if (r.kind === 'mile') return d > 0 ? t('New best, {m} m further', { m: num(d) }) : t('Your best: {best}', { best: show(r.before) });
    return d <= 0 ? t('Your best: {best}', { best: race ? time(r.before) : num(r.before) }) : !race ? tn('New best, {n} point more|New best, {n} points more', d) : d < 0.05 ? t('New best by a hair') : t('New best, {s} s faster', { s: num(d, 1) });
  }
  /** Yeni seviye, onunla dükkânda açılan malla söylenir. */
  function opened(n) { const it = ITEMS.find(i => i.level === n); return [it && thumb(it.id), h('span', null, t('Level {n}', { n })), it && h('b', null, t('{name} unlocked', { name: t(it.name) }))].filter(Boolean); }
  /** Fişe sığmayan küçük kazançlar tek satırdır; merdivenden merdivene zincirin satırı onların arasında kaybolmaz. */
  function shorten(P) {
    if (P.length <= ROWS) return P; const run = P.find(p => p.run), top = P.filter(p => p !== run).slice(0, ROWS - 1 - !!run), L = run ? [...top, run].sort((a, b) => b.money - a.money) : top;
    return [...L, { label: t('Other'), money: P.reduce((n, p) => n + (L.includes(p) ? 0 : p.money), 0) }];
  }
  /** Altı yarışçı, sırasıyla; oyuncunun satırı işaretlidir. Kalabalık odada ilk beş ile oyuncu; ikinci yarıştan sonra bisikletin yerinde odadaki puan. */
  const points = o => { const p = r?.table?.friends ? ctx.together?.points(o.id || ctx.net?.account.me.id) : null; return p == null ? null : tn('{n} point|{n} points', p); };
  function ranks(L) { const me = L.findIndex(o => o.you), S = L.map((o, i) => [o, i]).filter(([, i]) => i < (me < 6 ? 6 : 5) || i === me); board.replaceChildren(...S.map(([o, i]) => h(o.you ? 'div.sen' : 'div', null, h('b', null, String(i + 1)), h('span', null, o.you ? t('You') : o.name), h('small', null, points(o) ?? t(byId[o.you ? ctx.store.data.loadout.bike : o.bike]?.name || '')), h('span', null, o.time != null ? time(o.time) : o.out ? t('Out') : t('Still riding')))));
    text(aim, me > 0 && L[me - 1].time != null ? t('{s} s behind {name}', { s: num(Math.max(0.1, L[me].time - L[me - 1].time), 1), name: L[me - 1].name }) : t('First across the line')); }
  ctx.bus.on('table', L => { if (r?.table?.friends) { r.table = L; ranks(L); crowd(); } }); // arkadaşlar birer birer iner
  function paint() {
    const race = r.kind === 'race', v = race ? r.time : r.score ?? null, m = r.fail ? null : r.medal, word = r.fail && v == null ? r.fail : null, g = r.gift; text(name, t(r.name));
    text(value, word || (v == null ? t('Delivered') : race ? time(v) : show(v))); value.classList.toggle('uzun', !!word || v == null); const said = record(race, v); text(note, r.wet && said ? t('{text}, on a wet road', { text: said }) : said); text(aim, r.aim ? t('{medal}: {value}', { medal: t(MEDAL_NAME[r.aim.medal]), value: race ? time(r.aim.at) : show(r.aim.at) }) : '');
    teker.hidden = !r.wheelie; text(teker, r.wheelie ? t('Longest wheelie yet: {m} m', { m: num(r.wheelie) }) : '');
    seal.hidden = !m; seal.className = 'damga para var ' + m; text(seal, m ? upper(t(MEDAL_NAME[m])) : '');
    const T = !r.fail && r.table || null; board.hidden = !T; if (T) ranks(T);
    mates = !!T?.friends || r.kind === 'race' && ctx.together?.last === r.id;
    const L = T ? [{ label: t('Total'), money: r.money }] : shorten(r.parts), one = L.length === 1;
    rows.replaceChildren(...(one ? [] : L).map(p => h('div', null, h('span', null, p.label), h('b', null, coins(p.money))))); text(sum, one ? L[0].label : t('Total')); rows.hidden = total.parentNode.hidden = !r.money;
    gift.hidden = !g; if (g) gift.replaceChildren(...(g.kind === 'item' ? [thumb(g.id), h('span', null, t('Gift')), h('b', null, t(g.name))] : g.kind === 'level' ? opened(g.level) : [h('span', null, t('Goal reached')), h('b', null, t(g.name))]));
    crowd(); const line = retry() ? { id: r.id, name: r.name, drop: ctx.missions?.lines?.find(l => l.id === r.id)?.drop } : r.up; if (!line) return; pic.hidden = !hasPhoto(line.id); setPhoto(pic, line.id); text(upName, t(line.name)); text(drop, line.drop ? t('{m} m down', { m: line.drop }) : '');
  }
  /** Odadaki yarış bitene dek yenisi önerilemez: düğmelerin yerinde kimin beklendiği yazar. */
  function crowd() { const wait = friends() && ctx.together.busy, n = wait ? ctx.together.still : 0; rest.hidden = !n; if (n) text(rest, tn('{n} rider is still on the way down|{n} riders are still on the way down', n)); const re = retry(); again.hidden = wait || re && !r.up; card.hidden = !re && !r.up || wait; text(again, re ? t('Next line') : t('Again')); text(upBtn, friends() ? t('Race this next') : re ? t('Again') : t('To the top')); }
  ctx.bus.on('net', e => { if (mates && !el.hidden && ['race', 'room', 'riders'].includes(e.what)) { if (r.table?.friends) ranks(r.table); crowd(); } });
  /** Garajdan dönüşte de çağrılır: para ve bisiklet değişmiş olabilir. */
  const money = () => text(next, wish(ctx.missions?.piggy));
  const put = v => { if (v !== shown) { shown = v; text(total, '+' + coins(v)); } }, stage = n => { for (const [c, on] of [['vur', n > 0], ['say', n > 1], ['ver', n > 2]]) slip.classList.toggle(c, on); };
  /** Kesenin sesi ve yazısı bir kez: kart sayım başlamadan kapansa bile. */
  const tell = () => { if (!told) { told = true; ctx.missions?.tell?.(r); } };
  function finish() { hit = true; open = false; put(r.money); stage(3); }
  return {
    el, close() { if (r) { tell(); finish(); } },
    open(result) {
      if (!result) { if (r) money(); return; } r = result; t0 = performance.now(); told = hit = false; open = true; shown = -1; warmThumbs(); paint(); money(); put(0); stage(0); ctx.buzz(12); if (reduced()) { tell(); finish(); }
    },
    update() {
      if (!open) return; const s = (performance.now() - t0) / 1000, at = r.fail ? 0.15 : HIT[r.medal] ?? HIT.silver, dur = Math.min(COUNT[1], COUNT[0] + r.money / 4000), k = Math.min(1, Math.max(0, (s - at - 0.12) / dur));
      if (!hit && s >= at) { hit = true; stage(1); if (!r.fail) ctx.buzz(r.medal === 'gold' ? 45 : 28); } if (k > 0 && !told) { tell(); stage(2); } put(Math.round(r.money * (1 - (1 - k) ** 3))); if (k >= 1) finish();
    },
  };
}
