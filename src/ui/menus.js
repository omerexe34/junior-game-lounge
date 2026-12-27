import { coins, num, t, tn } from '../i18n/index.js';
import { createCoinButton } from './coins.js';
import { createRaceButton } from './yarissec.js';
import { byId } from '../data/catalog.js';
import { h, icon, text } from './dom.js';
import { createUpdateSign } from './guncelleme.js';
import { LOGO } from './logo.js';
import { sigdir } from './oge.js';
import { createPiece } from './parca.js';
import { lineLength } from './pafta.js';

/** Asıl iş: başlıkta, molada ve sonuçta hep sağ alt köşede, başparmağın altında duran sarı basamak. */
const main = (ctx, label, fn, sub) => ctx.btn('ok', [h('b', null, label), sub], fn, { 'data-focus': true });
/** Öteki yollar: beyaz levha. sub sonradan yazılır, boşsa yer tutmaz. */
const plate = (ctx, label, fn, sub) => ctx.btn('levha', [h('b', null, label), sub], fn);
/** Sağ üst köşenin küçük işleri: simge, adı yalnız okuyucuya. */
const corner = (ctx, name, label, fn) => ctx.btn('simge', icon(name), fn, { 'aria-label': label });

/** Odadaysa kaç kişi, değilse boş. */
const crowd = ctx => { const n = ctx.net, r = n?.room; return !r ? '' : r.knock ? t('The room is full') : !r.open && n.count <= r.size ? t('{n} of {m} riders', { n: n.count, m: r.size }) : tn('{n} rider here|{n} riders here', n.count); };

/** Hat, meydan ve tek teker yollarından alınan madalyalar. */
const medals = ctx => { const L = (ctx.missions?.list || []).filter(m => /^(race|zone|mile)$/.test(m.kind)); return L.length ? t('{n} of {all} medals', { n: num(L.filter(m => m.medal > 0).length), all: num(L.length) }) : ''; };

/**
 * Başlık: sahne bütün ekrandır. Adı yükleme ekranındaki yerinde (index.html); solda üç levha basamak basamak iner, merdivenin sonunda sarı "Sür": nereye ve kaç metre aşağı.
 */
export function createTitle(ctx) {
  const hint = h('p.keyhint'), exit = corner(ctx, 'kapat', t('Quit'), () => ctx.native?.exit?.()), where = h('small.nereye'), drop = h('small'), bike = h('small'), room = h('small'), got = h('small'), user = corner(ctx, 'kisi', t('Account'), () => ctx.open('account')), coin = createCoinButton(ctx), fresh = createUpdateSign(ctx);
  const ways = [plate(ctx, t('Garage'), () => ctx.open('garage'), bike), plate(ctx, t('Online'), () => ctx.open('online'), room), plate(ctx, t('Challenges'), () => ctx.open('missions'), got)], go = main(ctx, t('Ride'), () => ctx.ride(), [where, drop]);
  const el = h('section.screen.title', { 'aria-label': t('Title screen') }, h('div.marka', { role: 'img', 'aria-label': 'Stepdown', svg: LOGO }), h('div.kose', null, coin.el, user, corner(ctx, 'dunya', t('Language'), () => ctx.open('lang')), corner(ctx, 'ayar', t('Settings'), () => ctx.open('settings')), exit), fresh.el, hint, h('div.yollar', null, ways), go);
  const fit = () => sigdir(...[...ways, go].map(b => b.firstChild), where);
  function open() {
    exit.hidden = !ctx.native?.closes; user.hidden = !ctx.net?.account; // tarayıcı sekmesini oyun kapatamaz
    const to = ctx.act('where') || '', l = ctx.missions?.nextLine?.(); text(where, to); text(drop, l?.drop && to === t(l.name) ? t('{m} m down', { m: l.drop }) : ''); text(bike, byId[ctx.store.data.loadout?.bike]?.name || ''); text(got, medals(ctx));
    coin.draw(); fresh.draw(); text(room, crowd(ctx)); hint.hidden = ctx.touch && innerHeight <= innerWidth; // dokunmatikte öğretilecek şey sürerken gösterilir (game/lessons.js)
    hint.replaceChildren(...(ctx.touch ? [t('Turn your phone sideways')] : [h('kbd', null, 'A'), h('kbd', null, 'D'), ` ${t('steer')} `, h('kbd', null, t('Space')), ` ${t('hop')} `, h('kbd', null, 'Esc'), ' ' + t('pause')])); fit();
  }
  return { el, open, resize: open };
}

const NEAR = 1.45; // px/m: moladaki harita parçasının ölçeği

/** Mola: solda kenardan kenara çevrenin haritası, altında o an anlamı olan bir iki küçük iş; sağda beyaz sütunda yollar, dibinde başlıktaki yerinde sarı iş. */
export function createPause(ctx) {
  const task = h('small'), line = h('small'), purse = h('small'), level = h('small'), room = h('small'), few = h('div.sadece'), piece = createPiece(), go = createRaceButton(ctx), race = go.btn, tasks = plate(ctx, t('Challenges'), () => ctx.open('missions'), level), map = ctx.btn('kesik', [piece.el, h('span.plaka', null, t('Map'))], () => ctx.open('map'));
  const ways = [plate(ctx, t('To the top'), () => ctx.act('liftList'), line), plate(ctx, t('Garage'), () => ctx.act('garage'), purse), race, tasks, plate(ctx, t('Online'), () => ctx.open('online'), room)], on = main(ctx, t('Ride on'), () => ctx.leave(), task);
  const el = h('section.screen.mola', { role: 'dialog', 'aria-label': t('Paused') }, map, few, h('div.sutun', null, h('div.kose', null, h('h2', null, t('Paused')), corner(ctx, 'ev', t('Main menu'), () => ctx.act('title')), corner(ctx, 'ayar', t('Settings'), () => ctx.open('settings'))), h('div.yollar', null, ways), on));
  function draw() {
    const s = ctx.hud, me = s?.player; if (el.hidden || !me) return; const M = ctx.missions, on = M?.active, id = on && lineLength(on.id) ? on.id : M?.nextLine?.()?.id, w = ctx.world || {}, m = ctx.marker;
    piece.draw({ cx: me.x, cz: me.z, s: NEAR, me, on: id, lines: id ? [id] : [], marks: [...(w.shuttleStops || []).map(q => ({ x: q.x, z: q.z, kind: 'durak' })), ...(m ? [{ x: m.x, z: m.z, kind: 'bayrak' }] : [])] }); piece.el.classList.add('cizildi');
  }
  function open() {
    const d = ctx.store.data, M = ctx.missions, s = ctx.hud || {}, busy = !!(M?.active && s.objective), l = M?.nextLine?.(), ride = fn => () => ctx.leave(() => { fn(); ctx.act('resume'); }), small = (label, fn) => ctx.btn('btn.bos', label, fn);
    text(task, busy ? s.objective.title : ''); text(line, l ? t(l.name) : ''); text(purse, coins(ctx.store.purse)); text(level, t('Level {n}', { n: num(d.level) })); text(room, crowd(ctx)); go.draw(); race.hidden = !(ctx.net?.phase === 'in' && ctx.net.riders.size) || !!ctx.together?.busy; tasks.hidden = !race.hidden; // arkadaşlar buradaysa görevlerin yerinde onlarla yarış durur
    few.replaceChildren(...(busy ? [small(t('Give up'), ride(() => ctx.act('abortMission'))), small(t('Back on track'), ride(() => ctx.act('respawn')))]
      : [s.mode === 'walk' ? small(t('Get on'), ride(() => setTimeout(() => ctx.input?.press?.('dismount')))) : s.stuck ? small(t('Back on track'), ride(() => ctx.act('respawn'))) : ctx.trial ? small(t('End test ride'), ride(() => ctx.act('endTry'))) : ctx.marker ? small(t('Back to my flag'), ride(() => ctx.act('gotoMarker'))) : small(t('Walk'), ride(() => ctx.getOff())), ctx.tel?.can() ? small(t('Phone'), ride(() => ctx.tel.open())) : null, ctx.tel?.album.list.length ? small(t('My shots'), () => ctx.open('galeri')) : null].filter(Boolean)));
    sigdir(on.firstChild); piece.el.classList.remove('cizildi'); requestAnimationFrame(() => requestAnimationFrame(draw)); // önce levhalar görünür, harita bir kare sonra çizilir
  }
  return { el, open, resize() { sigdir(on.firstChild); draw(); } };
}
