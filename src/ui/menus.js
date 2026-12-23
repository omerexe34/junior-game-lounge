import { h, icon, text, cls, tl, num } from './dom.js';
import { RIDER } from './icons.js';
import { createPiggy } from './kumbara.js';
import { levelProgress } from '../game/store.js';

/** Boyalı oyun adı tabelası. */
export const nameSign = () => h('div.namesign', { role: 'img', 'aria-label': 'Junior Freeride' },
  h('span.n1', { 'aria-hidden': 'true' }, 'Junior'), h('span.n2', { 'aria-hidden': 'true' }, 'Freeride'),
  h('span.rider', { svg: `<svg viewBox="-2 -4 90 78" aria-hidden="true">${RIDER}</svg>` }),
  h('span.steps', { svg: '<svg viewBox="0 0 60 50" preserveAspectRatio="none" aria-hidden="true">'
    + '<path d="M0 0h10v10h10v10h10v10h10v10h20v10H0z" fill="currentColor"/></svg>' }));

/** Yükleme ekranı. index.html'deki #loading ile aynı düzen; oyun içi yeniden yüklemelerde kullanılır. */
export function createLoading() {
  const bar = h('i.loadbar'), label = h('p'), rider = h('span', { svg: `<svg class="lrider" viewBox="-2 -4 90 78" aria-hidden="true">${RIDER}</svg>` });
  const el = h('div.loading', { role: 'status', hidden: true }, h('div.lwrap', null, h('h1', null, h('b', null, 'Junior'), ' Freeride'),
    h('div.stairs', null, h('div.stairshape', null, bar), rider), label));
  let timer = 0;
  return {
    el,
    /** p: 0..1; p>=1 ya da null ekranı kapatır. */
    set(p, t) {
      clearTimeout(timer);
      if (p == null || p >= 1) { if (!el.hidden) { cls(el, 'gone', true); timer = setTimeout(() => { el.hidden = true; }, 420); } return; }
      el.hidden = false; cls(el, 'gone', false); if (t) text(label, t); bar.style.transform = `scaleX(${p})`;
    },
  };
}

/** Direkteki ok tabela. sub: altındaki küçük söz, sonradan yazılır. */
const arrow = (ctx, c, label, ic, fn, focus, sub) => ctx.btn('arrow.' + c + (sub ? '.iki' : ''), h('span', null, icon(ic), h('b.oad', null, label, sub)), fn, { 'data-focus': focus });

export function createTitle(ctx) {
  const hint = h('p.keyhint'), exit = ctx.btn('btn.exit', [icon('exit'), 'Çık'], () => ctx.native?.exit?.()), where = h('small');
  const el = h('section.screen.title', { 'aria-label': 'Başlık ekranı' }, h('div.post', null, nameSign(), arrow(ctx, 'yellow', 'Oyna', 'play', () => ctx.ride(), true, where),
    arrow(ctx, 'blue', 'Garaj', 'garage', () => ctx.open('garage')), arrow(ctx, 'blue', 'Ayarlar', 'gear', () => ctx.open('settings'))), exit, hint);
  function open() {
    exit.hidden = !ctx.native?.present; // tarayıcı sekmesini oyun kapatamaz
    text(where, ctx.act('where') || ''); hint.hidden = ctx.touch && innerHeight <= innerWidth; // dokunmatikte öğretilecek şey sürerken gösterilir (game/lessons.js)
    hint.replaceChildren(...(ctx.touch ? ['Telefonu yan çevir.'] : [h('kbd', null, 'A'), h('kbd', null, 'D'), ' yön ', h('kbd', null, 'Boşluk'), ' zıpla ', h('kbd', null, 'Esc'), ' mola']));
  }
  return { el, open, resize: open };
}

/** Mola: başlıktaki direğin oyun içi hâli. Üç büyük iş ok tabelalarda, gerisi altta küçük yuvarlak düğmelerde; yanda para ve kumbara. */
export function createPause(ctx) {
  const lvl = h('b'), money = h('b.mpara'), bar = h('i'), piggy = createPiggy(), run = h('div.mgorev'), line = h('small'), dots = h('div.mdugme');
  const el = h('section.screen.mola', { role: 'dialog', 'aria-label': 'Mola' }, h('div.post', null, arrow(ctx, 'yellow', 'Devam', 'play', () => ctx.leave(), true),
    arrow(ctx, 'blue', 'Yukarı çık', 'summit', () => ctx.act('liftList'), false, line), arrow(ctx, 'blue', 'Garaj', 'garage', () => ctx.act('garage'))),
  h('div.myan', null, run, h('div.mplaka', null, money, h('span', null, 'Seviye ', lvl), h('div.bar', null, bar)), piggy.el), dots);
  const dot = (ic, label, fn, c = '') => ctx.btn('nokta' + c, [h('span', null, icon(ic)), label], fn);
  function open() {
    const d = ctx.store.data, M = ctx.missions, s = ctx.hud || {}, o = s.objective, on = !!(M?.active && o), walking = s.mode === 'walk', ride = fn => () => ctx.leave(() => { fn(); ctx.act('resume'); }), l = M?.nextLine?.();
    text(lvl, num(d.level)); text(money, tl(d.money)); bar.style.width = levelProgress(d) * 100 + '%'; piggy.show(M?.piggy); text(line, l ? `${l.name}, ${l.drop} m` : '');
    run.hidden = !on; if (on) run.replaceChildren(h('b', null, o.title), h('span', null, o.sub || ''));
    dots.replaceChildren(...[
      dot('map', 'Harita', () => ctx.open('map')), dot('list', 'Görevler', () => ctx.open('missions')), dot('gear', 'Ayarlar', () => ctx.open('settings')), on && dot('close', 'Bırak', ride(() => ctx.act('abortMission')), '.kirmizi'),
      dot('respawn', 'Yola dön', ride(() => ctx.act('respawn'))), dot('flag', 'İşaret', ride(() => ctx.act('setMarker'))),
      dot(walking ? 'bike' : 'walk', walking ? 'Bin' : 'Yürü', ride(() => (walking ? setTimeout(() => ctx.input?.press?.('dismount')) : ctx.getOff()))), dot('home', 'Ana ekran', () => ctx.act('title')),
    ].filter(Boolean));
  }
  return { el, open };
}
