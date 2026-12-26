import { coins, num, t, tn } from '../i18n/index.js';
import { createRaceButton } from './yarissec.js';
import { h, text } from './dom.js';
import { RIDER } from './icons.js';
import { createPiece } from './parca.js';
import { lineLength } from './pafta.js';
import { wish } from './worldinfo.js';

/** Boyalı oyun adı tabelası. Yükleme ekranında (index.html) aynı yerde aynısı durur: yükleme bitince tabela yerinden oynamaz, altına yollar takılır. */
const nameSign = () => h('div.namesign', { role: 'img', 'aria-label': 'Junior Freeride' },
  h('span.n1', { 'aria-hidden': 'true' }, 'Junior'), h('span.n2', { 'aria-hidden': 'true' }, 'Freeride'),
  h('span.rider', { svg: `<svg viewBox="-2 -4 90 78" aria-hidden="true">${RIDER}</svg>` }),
  h('span.steps', { svg: '<svg viewBox="0 0 60 50" preserveAspectRatio="none" aria-hidden="true">'
    + '<path d="M0 0h10v10h10v10h10v10h10v10h20v10H0z" fill="currentColor"/></svg>' }));

/** Direkteki ok tabela. sub: adın altındaki küçük söz, sonradan yazılır; boşsa yer tutmaz. */
const sign = (ctx, label, fn, { sub, yellow, focus } = {}) => ctx.btn('ok' + (yellow ? '.sari' : ''), [h('i', { 'aria-hidden': 'true' }), h('b', null, label), sub], fn, { 'data-focus': focus });

/** Odadaysa kaç kişi, değilse boş. */
const crowd = ctx => (ctx.net?.room ? tn('{n} rider here|{n} riders here', ctx.net.riders.size + 1) : '');

export function createTitle(ctx) {
  const hint = h('p.keyhint'), exit = ctx.btn('btn', t('Quit'), () => ctx.native?.exit?.()), where = h('small'), room = h('small');
  const el = h('section.screen.title', { 'aria-label': t('Title screen') }, h('div.direk', null, nameSign(), sign(ctx, t('Play'), () => ctx.ride(), { sub: where, yellow: true, focus: true }),
    sign(ctx, t('Online'), () => ctx.open('online'), { sub: room }), sign(ctx, t('Garage'), () => ctx.open('garage'))), h('div.kose', null, ctx.btn('btn', t('Settings'), () => ctx.open('settings')), exit), hint); // direkte üç tabela: dördüncüsü yan tutulan telefona sığmaz
  function open() {
    exit.hidden = !ctx.native?.present; // tarayıcı sekmesini oyun kapatamaz
    text(where, ctx.act('where') || ''); text(room, crowd(ctx)); hint.hidden = ctx.touch && innerHeight <= innerWidth; // dokunmatikte öğretilecek şey sürerken gösterilir (game/lessons.js)
    hint.replaceChildren(...(ctx.touch ? [t('Turn your phone sideways')] : [h('kbd', null, 'A'), h('kbd', null, 'D'), ` ${t('steer')} `, h('kbd', null, t('Space')), ` ${t('hop')} `, h('kbd', null, 'Esc'), ' ' + t('pause')]));
  }
  return { el, open, resize: open };
}

const NEAR = 1.45; // px/m: moladaki harita parçasının ölçeği

/** Mola: başlıktaki direğin oyun içi hâli. Yanında oyuncunun çevresinden kesilmiş harita, altında o an anlamı olan bir iki küçük iş. */
export function createPause(ctx) {
  const task = h('small'), line = h('small'), purse = h('small'), level = h('small'), few = h('div.sadece'), piece = createPiece(), go = createRaceButton(ctx), race = go.btn, tasks = ctx.btn('btn', [t('Challenges'), level], () => ctx.open('missions')), map = ctx.btn('kesik', [piece.el, h('span.plaka', null, t('Map'))], () => ctx.open('map'));
  const el = h('section.screen.mola', { role: 'dialog', 'aria-label': t('Paused') }, h('div.direk', null, sign(ctx, t('Ride on'), () => ctx.leave(), { sub: task, yellow: true, focus: true }), sign(ctx, t('To the top'), () => ctx.act('liftList'), { sub: line }), sign(ctx, t('Garage'), () => ctx.act('garage'), { sub: purse })),
    few, map, h('div.ikili', null, race, ctx.btn('btn', t('Online'), () => ctx.open('online')), tasks, ctx.btn('btn', t('Settings'), () => ctx.open('settings'))));
  /** Cepteki para ve sıradaki bisiklet. */
  const pocket = (money, p) => [coins(money), wish(p)].filter(Boolean).join(', ');
  function draw() {
    const s = ctx.hud, me = s?.player; if (el.hidden || !me) return; const M = ctx.missions, on = M?.active, id = on && lineLength(on.id) ? on.id : M?.nextLine?.()?.id, w = ctx.world || {}, m = ctx.marker;
    piece.draw({ cx: me.x, cz: me.z, s: NEAR, me, on: id, lines: id ? [id] : [], marks: [...(w.shuttleStops || []).map(q => ({ x: q.x, z: q.z, kind: 'durak' })), ...(m ? [{ x: m.x, z: m.z, kind: 'bayrak' }] : [])] }); piece.el.classList.add('cizildi');
  }
  function open() {
    const d = ctx.store.data, M = ctx.missions, s = ctx.hud || {}, on = !!(M?.active && s.objective), l = M?.nextLine?.(), ride = fn => () => ctx.leave(() => { fn(); ctx.act('resume'); }), small = (label, fn) => ctx.btn('btn.bos', label, fn);
    text(task, on ? s.objective.title : ''); text(line, l ? t('{name}, {m} m down', { name: t(l.name), m: l.drop }) : ''); text(purse, pocket(ctx.store.purse, M?.piggy)); text(level, t('Level {n}', { n: num(d.level) })); go.draw(); race.hidden = !(ctx.net?.phase === 'in' && ctx.net.riders.size) || !!ctx.together?.busy; tasks.hidden = !race.hidden; // arkadaşlar buradaysa görevlerin yerinde onlarla yarış durur
    few.replaceChildren(...(on ? [small(t('Give up'), ride(() => ctx.act('abortMission'))), small(t('Back on track'), ride(() => ctx.act('respawn')))]
      : [s.mode === 'walk' ? small(t('Get on'), ride(() => setTimeout(() => ctx.input?.press?.('dismount')))) : s.stuck ? small(t('Back on track'), ride(() => ctx.act('respawn'))) : ctx.trial ? small(t('End test ride'), ride(() => ctx.act('endTry'))) : ctx.marker ? small(t('Back to my flag'), ride(() => ctx.act('gotoMarker'))) : small(t('Walk'), ride(() => ctx.getOff())), ctx.tel?.can() ? small(t('Phone'), ride(() => ctx.tel.open())) : null, small(t('Main menu'), () => ctx.act('title'))].filter(Boolean)));
    piece.el.classList.remove('cizildi'); requestAnimationFrame(() => requestAnimationFrame(draw)); // önce tabelalar görünür, harita bir kare sonra çizilir
  }
  return { el, open, resize: draw };
}
