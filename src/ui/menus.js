import { h, icon, text, cls, tl, num } from './dom.js';
import { RIDER } from './icons.js';
import { levelProgress, statRows } from '../game/store.js';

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

export function createTitle(ctx) {
  const arrow = (c, label, ic, fn, focus) => ctx.btn('arrow.' + c, h('span', null, icon(ic), label), fn, { 'data-focus': focus });
  const hint = h('p.keyhint'), exit = ctx.btn('btn.exit', [icon('exit'), 'Çık'], () => ctx.native?.exit?.());
  const el = h('section.screen.title', { 'aria-label': 'Başlık ekranı' }, h('div.post', null, nameSign(),
    arrow('yellow', 'Oyna', 'play', () => ctx.ride(), true), arrow('blue', 'Garaj', 'garage', () => ctx.open('garage')),
    arrow('blue', 'Ayarlar', 'gear', () => ctx.open('settings'))), exit, hint);
  const touchHint = () => (innerHeight > innerWidth ? 'Telefonu yan çevir.'
    : (ctx.store.data.settings.hand === 'sol' ? 'Sağda yön, solda ' : 'Solda yön, sağda ') + (ctx.store.data.settings.controls === 'klasik' ? 'pedal ve zıpla.' : 'zıpla. Pedal kendiliğinden.'));
  function open() {
    exit.hidden = !ctx.native?.present; // tarayıcı sekmesini oyun kapatamaz
    hint.replaceChildren(...(ctx.touch ? [touchHint()] : [h('kbd', null, 'W'), ' pedal ', h('kbd', null, 'A'), h('kbd', null, 'D'), ' yön ',
      h('kbd', null, 'Boşluk'), ' basılı tut, bırak: zıpla ', h('kbd', null, 'Esc'), ' tuş listesi']));
  }
  return { el, open, resize: open };
}

export function createPause(ctx) {
  const lvl = h('b'), money = h('b'), bar = h('i'), stats = h('dl.stats'), mission = h('div.pmission');
  const row = (label, ic, fn, c = '', focus) => ctx.btn('row' + c, [icon(ic), h('span', null, label)], fn, { 'data-focus': focus });
  const el = ctx.frame('pause', 'Mola', 'pause', h('div.body.split', null,
    h('nav.menu', null,
      row('Sür', 'play', () => ctx.leave(), '.yellow', true), row('Hızlı git', 'sign', () => ctx.open('quick')),
      row('Harita', 'map', () => ctx.open('map')), row('Görevler', 'list', () => ctx.open('missions')),
      row('Garaj', 'garage', () => ctx.open('garage')), row('Kontroller', 'hand', () => ctx.open('settings', 'keys')),
      row('Ayarlar', 'gear', () => ctx.open('settings')), row('Ana ekran', 'home', () => ctx.act('title'))),
    h('div.side.scroll', null, mission, h('div.lvl', null, h('span', null, 'Seviye ', lvl), h('span', null, money), h('div.bar', null, bar)), stats)));
  function open() {
    const d = ctx.store.data, o = ctx.hud?.objective; text(lvl, num(d.level)); text(money, tl(d.money)); bar.style.width = levelProgress(d) * 100 + '%';
    stats.replaceChildren(...statRows(d).map(r => h('div', null, h('dt', null, r.label), h('dd', null, r.value))));
    const run = ctx.missions?.active, tut = !run && ctx.missions?.tutorial; mission.hidden = !(tut || o && run); if (mission.hidden) return;
    const note = (title, sub) => h('span', null, h('b', null, title), sub);
    if (tut) {
      mission.replaceChildren(note(`Öğretici ${tut.i + 1}/${tut.n}: ${tut.title}`, tut.text),
        ctx.btn('btn', 'Geç', () => { ctx.missions.skipTutorial(); open(); }, { 'aria-label': 'Öğreticiyi geç' }));
    } else {
      const drop = () => ctx.leave(() => { ctx.act('abortMission'); ctx.act('resume'); });
      mission.replaceChildren(note(o.title, o.sub || ''), ctx.btn('btn.red', 'Bırak', drop));
    }
  }
  return { el, open };
}
