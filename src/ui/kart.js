import { ITEMS, byId } from '../data/catalog.js';
import { coins, lang, num, t, time, tn } from '../i18n/index.js';
import { h, text, reduced } from './dom.js';
import { sigdir } from './oge.js';
import { thumb, warmThumbs } from './thumbs.js';
import { MEDAL_NAME, coin, wish } from './worldinfo.js';

/**
 * Sonuç: zaman hakeminin çizelgesi. Solda beyaz levha üst kenardan iner: mürekkep takozda dev derece, yanında hattın adı ve süre, altında yarışçılar ya da koşunun dökümü. Sağda koşulan yerin kendisi görünür:
 * madalya ve para üst kenardan sarkar, hediye altına takılır; dipte yollar ve sarı iş. Kamera kart açıkken sürücüyü sağdaki açıklığa alır (main.js yana).
 * Madalya, ezgisinin son vuruşunda iner (audio/shots.js 'result'); sayım başlarken kesenin sesi çıkar (missions.tell).
 * Hiçbir şey beklenmez: GUARD'dan sonra düğmeler çalışır, sayım bitmeden çıkılabilir. Arkada dünya birkaç saniye daha yaşar (main.js).
 */
const GUARD = 450, HIT = { gold: 0.94, silver: 0.42, bronze: 0.3 }, COUNT = [0.45, 1], ROWS = 4, SIDE = 0.27; // ms: sürerken ekrana basan parmak kartı kapatmasın; sn: madalyanın anı, sayımın en az ve en çok süresi; dökümdeki en çok satır; kameranın yana kayması (ekranın payı)
/** Derecenin eki: İngilizcede 1st 2nd 3rd, öteki dillerde yalnız sayı: iri rakamın yanında tek nokta leke gibi durur. */
const suffix = n => (lang() !== 'en' ? '' : n > 3 && n < 21 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

export function createCard(ctx) {
  const rank = h('b'), nth = h('i'), place = h('div.kyer', null, rank, nth), name = h('h2'), value = h('b.kdeger'), aim = h('p'), note = h('p'), board = h('div.ksira.cizelge'), rows = h('div.kdokum'), next = h('p.kkumbara');
  const slip = h('div.fis', null, place, h('div.kbas', null, name, value, h('div.ksoz', null, aim, note)), board, rows, next);
  const seal = h('b'), total = h('span'), prize = h('div.kodul.basamak', null, seal, total), gift = h('div.khediye');
  let r = null, t0 = 0, told = true, hit = true, open = false, shown = -1;
  const go = fn => () => { if (performance.now() - t0 > GUARD) fn(); }, ready = () => !!ctx.missions?.nextBuy?.ok;
  /** Koşu yarım kaldı ya da madalya gelmedi: başparmağın altındaki iş 'Bir daha' olur, sıradaki hat küçük düğmeye geçer. */
  const retry = () => !friends() && (!!r.fail || !r.up || r.kind === 'race' && !r.medal);
  const same = () => (friends() ? offer(r.id) : ctx.leave(() => ctx.act(r.kind === 'race' ? 'lift' : 'startMission', r.id))), up = () => (friends() ? offer(r.up?.id) : ctx.leave(() => ctx.act('lift', r.up?.id)));
  const again = ctx.btn('btn', '', go(() => (retry() ? up() : same()))), garage = ctx.btn('btn', t('Garage'), go(() => ctx.open(ready() ? 'shop' : 'garage'))), free = ctx.btn('btn', t('Free ride'), go(() => ctx.leave()));
  /** Odadaki yarışın kartından herkese yeni yarış önerilir: aynı hat ya da sıradaki. */
  let mates = false; const offer = id => { if (ctx.together?.propose(id)) ctx.leave(); else ctx.toast({ text: t('No connection to the server'), kind: 'bad' }); }, friends = () => !!mates && !!ctx.net?.room && ctx.net.riders.size > 0, rest = h('p.kbekle', { hidden: true });
  const upWord = h('b'), upName = h('small'), upBtn = ctx.btn('ok', [upWord, upName], go(() => (retry() ? same() : up())), { 'data-focus': true });
  const el = h('section.screen.kart', { role: 'dialog', 'aria-label': t('Result') }, slip, h('div.kust', null, prize, gift), h('div.kson', null, h('div.kkucuk.koyu', null, again, garage, free), rest, upBtn));

  const show = v => (r.kind === 'mile' ? t('{m} m', { m: num(v) }) : num(v));
  /** Derecenin altındaki söz: ilk mi, rekor mu. Rekor değilse eldeki en iyi dökümün ilk satırıdır (paint). */
  function record(race, v) {
    if (r.fail) return r.score != null ? r.fail : ''; if (v == null) return r.note || ''; if (r.before == null) return race ? t('Your first time') : t('Your first score'); const d = race ? r.before - v : v - r.before; if (r.kind === 'mile') return d > 0 ? t('New best, {m} m further', { m: num(d) }) : '';
    return d <= 0 ? '' : !race ? tn('New best, {n} point more|New best, {n} points more', d) : d < 0.05 ? t('New best by a hair') : t('New best, {s} s faster', { s: num(d, 1) });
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
  function ranks(L) {
    const me = L.findIndex(o => o.you), S = L.map((o, i) => [o, i]).filter(([, i]) => i < (me < 6 ? 6 : 5) || i === me), best = L[0]?.time; text(rank, me < 0 ? '' : String(me + 1)); text(nth, suffix(me + 1));
    const late = o => (o.time == null ? '' : o.time === best || best == null ? time(o.time) : '+' + num(Math.max(0.1, o.time - best), 1)); // ilk gelenin süresi, ötekilerin farkı
    board.replaceChildren(...S.map(([o, i]) => h(o.you ? 'div.sen' : 'div', null, h('b', null, String(i + 1)), h('span', null, o.you ? t('You') : o.name), h('small', null, points(o) ?? t(byId[o.you ? ctx.store.data.loadout.bike : o.bike]?.name || '')), o.time != null ? h('b', null, late(o)) : h('em', null, o.out ? t('Out') : t('Still riding')))));
    text(aim, me > 0 && L[me - 1].time != null ? t('{s} s behind {name}', { s: num(Math.max(0.1, L[me].time - L[me - 1].time), 1), name: L[me - 1].name }) : t('First across the line'));
  }
  ctx.bus.on('table', L => { if (r?.table?.friends) { r.table = L; ranks(L); crowd(); } }); // arkadaşlar birer birer iner
  const row = (label, value, sign) => h('div', null, sign, h('span', null, label), h('b', null, value));
  function paint() {
    const race = r.kind === 'race', v = race ? r.time : r.score ?? null, m = r.fail ? null : r.medal, word = r.fail && v == null ? r.fail : null, g = r.gift, T = !r.fail && r.table || null, any = x => (race ? time(x) : show(x)), said = record(race, v); text(name, t(r.name));
    text(value, word || (v == null ? t('Delivered') : any(v))); value.classList.toggle('uzun', !!word || v == null); text(note, r.wet && said ? t('{text}, on a wet road', { text: said }) : said); text(aim, ''); slip.classList.toggle('yersiz', !T); place.hidden = board.hidden = !T; if (T) ranks(T);
    mates = !!T?.friends || r.kind === 'race' && ctx.together?.last === r.id;
    const L = shorten(r.parts), beat = !said && r.before != null && v != null, sheet = [beat && row(t('Your best'), any(r.before)), r.aim && row(t(MEDAL_NAME[r.aim.medal]), any(r.aim.at), coin(['bronze', 'silver', 'gold'].indexOf(r.aim.medal) + 1, true)), r.wheelie && row(t('Longest wheelie yet'), t('{m} m', { m: num(r.wheelie) }))].filter(Boolean);
    rows.hidden = !!T; rows.replaceChildren(...sheet, ...L.map(p => row(p.label, coins(p.money)))); // yarışta çizelge vardır, para yalnız sağ üstte toplam durur
    text(seal, m ? t(MEDAL_NAME[m]) : ''); prize.className = 'kodul basamak ' + (m || 'duz'); prize.hidden = !m && !r.money; total.hidden = !r.money;
    gift.hidden = !g; if (g) gift.replaceChildren(...(g.kind === 'item' ? [thumb(g.id), h('span', null, t('Gift')), h('b', null, t(g.name))] : g.kind === 'level' ? opened(g.level) : [h('span', null, t('Goal reached')), h('b', null, t(g.name))]));
    crowd(); fit();
  }
  const fit = () => sigdir(rank, name, value, upWord);
  /** Odadaki yarış bitene dek yenisi önerilemez: sarı işin yerinde kimin beklendiği yazar. */
  function crowd() {
    const wait = friends() && ctx.together.busy, n = wait ? ctx.together.still : 0, re = retry(), line = re ? null : r.up; rest.hidden = !n; if (n) text(rest, tn('{n} rider is still on the way down|{n} riders are still on the way down', n));
    again.hidden = wait || re && !r.up; upBtn.hidden = !re && !r.up || wait; text(again, re ? t('Next line') : t('Again')); text(upWord, friends() ? t('Race this next') : re ? t('Again') : t('To the top')); text(upName, line ? (line.drop ? t('{name}, {m} m down', { name: t(line.name), m: line.drop }) : t(line.name)) : '');
  }
  ctx.bus.on('net', e => { if (mates && !el.hidden && ['race', 'room', 'riders'].includes(e.what)) { if (r.table?.friends) ranks(r.table); crowd(); } });
  /** Garajdan dönüşte de çağrılır: para ve bisiklet değişmiş olabilir. */
  const money = () => text(next, wish(ctx.missions?.piggy));
  const put = v => { if (v !== shown) { shown = v; text(total, '+' + coins(v)); } }, stage = n => { for (const [c, on] of [['vur', n > 0], ['say', n > 1], ['ver', n > 2]]) el.classList.toggle(c, on); };
  /** Kesenin sesi ve yazısı bir kez: kart sayım başlamadan kapansa bile. */
  const tell = () => { if (!told) { told = true; ctx.missions?.tell?.(r); } };
  function finish() { hit = true; open = false; put(r.money); stage(3); }
  return {
    el, resize() { ctx.act('yana', SIDE); fit(); }, close() { ctx.act('yana', 0); if (r) { tell(); finish(); } },
    open(result) {
      ctx.act('yana', SIDE); if (!result) { if (r) money(); return; } r = result; t0 = performance.now(); told = hit = false; open = true; shown = -1; warmThumbs(); paint(); money(); put(0); stage(0); ctx.buzz(12); if (reduced()) { tell(); finish(); }
    },
    update() {
      if (!open) return; const s = (performance.now() - t0) / 1000, at = r.fail ? 0.15 : HIT[r.medal] ?? HIT.silver, dur = Math.min(COUNT[1], COUNT[0] + r.money / 40), k = Math.min(1, Math.max(0, (s - at - 0.12) / dur));
      if (!hit && s >= at) { hit = true; stage(1); if (!r.fail) ctx.buzz(r.medal === 'gold' ? 45 : 28); } if (k > 0 && !told) { tell(); stage(2); } put(Math.ceil(r.money * (1 - (1 - k) ** 3))); if (k >= 1) finish();
    },
  };
}
