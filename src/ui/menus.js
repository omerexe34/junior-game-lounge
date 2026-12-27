import { coins, num, t, tn } from '../i18n/index.js';
import { createCoinButton } from './coins.js';
import { createRaceButton } from './yarissec.js';
import { h, icon, text } from './dom.js';
import { createUpdateSign } from './guncelleme.js';
import { LOGO } from './logo.js';
import { createPiece } from './parca.js';
import { lineLength } from './pafta.js';
import { wish } from './worldinfo.js';

/** Asıl iş: başlıkta, molada ve sonuçta hep sağ alt köşede, başparmağın altında duran sarı ok tabela. */
const main = (ctx, label, fn, sub) => ctx.btn('ok', [h('i', { 'aria-hidden': 'true' }), h('b', null, label), sub], fn, { 'data-focus': true });
/** Öteki yollar: emaye levha. sub sonradan yazılır, boşsa yer tutmaz. */
const plate = (ctx, label, fn, sub) => ctx.btn('levha', [h('b', null, label), sub], fn);
/** Sağ üst köşenin küçük işleri: simge, adı yalnız okuyucuya. */
const corner = (ctx, name, label, fn) => ctx.btn('simge', icon(name), fn, { 'aria-label': label });

/** Odadaysa kaç kişi, değilse boş. */
const crowd = ctx => { const n = ctx.net, r = n?.room; return !r ? '' : !r.open && n.count <= r.size ? t('{n} of {m} riders', { n: n.count, m: r.size }) : tn('{n} rider here|{n} riders here', n.count); };

/** Başlık: oyunun adı yükleme ekranındaki yerinde (index.html), altta dört yol; ortası sürücünün ve merdivenindir. */
export function createTitle(ctx) {
  const hint = h('p.keyhint'), exit = corner(ctx, 'kapat', t('Quit'), () => ctx.native?.exit?.()), where = h('small'), room = h('small'), user = corner(ctx, 'kisi', t('Account'), () => ctx.open('account')), coin = createCoinButton(ctx), fresh = createUpdateSign(ctx);
  const el = h('section.screen.title', { 'aria-label': t('Title screen') }, h('div.marka', { role: 'img', 'aria-label': 'Stepdown', svg: LOGO }), h('div.kose', null, coin.el, user, corner(ctx, 'dunya', t('Language'), () => ctx.open('lang')), corner(ctx, 'ayar', t('Settings'), () => ctx.open('settings')), exit), fresh.el, hint,
    h('div.yollar', null, plate(ctx, t('Garage'), () => ctx.open('garage')), plate(ctx, t('Online'), () => ctx.open('online'), room), plate(ctx, t('Challenges'), () => ctx.open('missions'))), main(ctx, t('Ride'), () => ctx.ride(), where));
  function open() {
    exit.hidden = !ctx.native?.closes; user.hidden = !ctx.net?.account; // tarayıcı sekmesini oyun kapatamaz
    text(where, ctx.act('where') || ''); coin.draw(); fresh.draw(); text(room, crowd(ctx)); hint.hidden = ctx.touch && innerHeight <= innerWidth; // dokunmatikte öğretilecek şey sürerken gösterilir (game/lessons.js)
    hint.replaceChildren(...(ctx.touch ? [t('Turn your phone sideways')] : [h('kbd', null, 'A'), h('kbd', null, 'D'), ` ${t('steer')} `, h('kbd', null, t('Space')), ` ${t('hop')} `, h('kbd', null, 'Esc'), ' ' + t('pause')]));
  }
  return { el, open, resize: open };
}

const NEAR = 1.45; // px/m: moladaki harita parçasının ölçeği

/** Mola: solda oyuncunun çevresinden kesilmiş harita, altında o an anlamı olan bir iki küçük iş; sağda yollar, en altta başlıktaki yerinde sarı ok. */
export function createPause(ctx) {
  const task = h('small'), inside = h('small'), line = h('small'), purse = h('small'), level = h('small'), few = h('div.sadece'), piece = createPiece(), go = createRaceButton(ctx), race = go.btn, tasks = plate(ctx, t('Challenges'), () => ctx.open('missions'), level), map = ctx.btn('kesik', [piece.el, h('span.plaka', null, t('Map'))], () => ctx.open('map'));
  const el = h('section.screen.mola', { role: 'dialog', 'aria-label': t('Paused') }, map, few, h('div.kose', null, corner(ctx, 'ev', t('Main menu'), () => ctx.act('title')), corner(ctx, 'ayar', t('Settings'), () => ctx.open('settings'))),
    h('div.yollar', null, plate(ctx, t('To the top'), () => ctx.act('liftList'), line), plate(ctx, t('Garage'), () => ctx.act('garage'), purse), race, tasks, plate(ctx, t('Online'), () => ctx.open('online'), inside)), main(ctx, t('Ride on'), () => ctx.leave(), task));
  /** Cepteki para ve sıradaki bisiklet. */
  const pocket = (money, p) => [coins(money), wish(p)].filter(Boolean).join(', ');
  function draw() {
    const s = ctx.hud, me = s?.player; if (el.hidden || !me) return; const M = ctx.missions, on = M?.active, id = on && lineLength(on.id) ? on.id : M?.nextLine?.()?.id, w = ctx.world || {}, m = ctx.marker;
    piece.draw({ cx: me.x, cz: me.z, s: NEAR, me, on: id, lines: id ? [id] : [], marks: [...(w.shuttleStops || []).map(q => ({ x: q.x, z: q.z, kind: 'durak' })), ...(m ? [{ x: m.x, z: m.z, kind: 'bayrak' }] : [])] }); piece.el.classList.add('cizildi');
  }
  function open() {
    const d = ctx.store.data, M = ctx.missions, s = ctx.hud || {}, on = !!(M?.active && s.objective), l = M?.nextLine?.(), ride = fn => () => ctx.leave(() => { fn(); ctx.act('resume'); }), small = (label, fn) => ctx.btn('btn.bos', label, fn);
    text(task, on ? s.objective.title : ''); text(line, l ? t('{name}, {m} m down', { name: t(l.name), m: l.drop }) : ''); text(purse, pocket(ctx.store.purse, M?.piggy)); text(level, t('Level {n}', { n: num(d.level) })); text(inside, ctx.net?.room?.knock ? t('The room is full') : ''); go.draw(); race.hidden = !(ctx.net?.phase === 'in' && ctx.net.riders.size) || !!ctx.together?.busy; tasks.hidden = !race.hidden; // arkadaşlar buradaysa görevlerin yerinde onlarla yarış durur
    few.replaceChildren(...(on ? [small(t('Give up'), ride(() => ctx.act('abortMission'))), small(t('Back on track'), ride(() => ctx.act('respawn')))]
      : [s.mode === 'walk' ? small(t('Get on'), ride(() => setTimeout(() => ctx.input?.press?.('dismount')))) : s.stuck ? small(t('Back on track'), ride(() => ctx.act('respawn'))) : ctx.trial ? small(t('End test ride'), ride(() => ctx.act('endTry'))) : ctx.marker ? small(t('Back to my flag'), ride(() => ctx.act('gotoMarker'))) : small(t('Walk'), ride(() => ctx.getOff())), ctx.tel?.can() ? small(t('Phone'), ride(() => ctx.tel.open())) : null].filter(Boolean)));
    piece.el.classList.remove('cizildi'); requestAnimationFrame(() => requestAnimationFrame(draw)); // önce levhalar görünür, harita bir kare sonra çizilir
  }
  return { el, open, resize: draw };
}
