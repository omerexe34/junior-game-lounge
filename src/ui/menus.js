import { h, text, cls, tl, num } from './dom.js';
import { RIDER } from './icons.js';
import { createPiece } from './parca.js';
import { lineLength } from './pafta.js';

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

/** Direkteki ok tabela. sub: adın altındaki küçük söz, sonradan yazılır; boşsa yer tutmaz. */
const sign = (ctx, label, fn, { sub, yellow, focus } = {}) => ctx.btn('ok' + (yellow ? '.sari' : ''), [h('i', { 'aria-hidden': 'true' }), h('b', null, label), sub], fn, { 'data-focus': focus });

export function createTitle(ctx) {
  const hint = h('p.keyhint'), exit = ctx.btn('btn.exit', 'Çık', () => ctx.native?.exit?.()), where = h('small');
  const el = h('section.screen.title', { 'aria-label': 'Başlık ekranı' }, h('div.direk', null, nameSign(), sign(ctx, 'Oyna', () => ctx.ride(), { sub: where, yellow: true, focus: true }),
    sign(ctx, 'Garaj', () => ctx.open('garage')), sign(ctx, 'Ayarlar', () => ctx.open('settings'))), exit, hint);
  function open() {
    exit.hidden = !ctx.native?.present; // tarayıcı sekmesini oyun kapatamaz
    text(where, ctx.act('where') || ''); hint.hidden = ctx.touch && innerHeight <= innerWidth; // dokunmatikte öğretilecek şey sürerken gösterilir (game/lessons.js)
    hint.replaceChildren(...(ctx.touch ? ['Telefonu yan çevir'] : [h('kbd', null, 'A'), h('kbd', null, 'D'), ' yön ', h('kbd', null, 'Boşluk'), ' zıpla ', h('kbd', null, 'Esc'), ' mola']));
  }
  return { el, open, resize: open };
}

const NEAR = 1.45; // px/m: moladaki harita parçasının ölçeği

/** Mola: başlıktaki direğin oyun içi hâli. Yanında oyuncunun çevresinden kesilmiş harita, altında o an anlamı olan bir iki küçük iş. */
export function createPause(ctx) {
  const task = h('small'), line = h('small'), purse = h('small'), level = h('small'), few = h('div.sadece'), piece = createPiece(), map = ctx.btn('kesik', [piece.el, h('span.plaka', null, 'Harita')], () => ctx.open('map'));
  const el = h('section.screen.mola', { role: 'dialog', 'aria-label': 'Mola' }, h('div.direk', null, sign(ctx, 'Devam', () => ctx.leave(), { sub: task, yellow: true, focus: true }), sign(ctx, 'Yukarı çık', () => ctx.act('liftList'), { sub: line }), sign(ctx, 'Garaj', () => ctx.act('garage'), { sub: purse })),
    few, map, h('div.ikili', null, ctx.btn('btn', ['Görevler', level], () => ctx.open('missions')), ctx.btn('btn', 'Ayarlar', () => ctx.open('settings'))));
  /** Cepteki para ve sıradaki bisiklet. */
  const pocket = (money, p) => tl(money) + (!p ? '' : p.left > 0 ? `, ${p.name} için ${tl(p.left)} daha` : p.level ? `, ${p.name} ${p.level}. seviyede` : `, ${p.name} senin olabilir`);
  function draw() {
    const s = ctx.hud, me = s?.player; if (el.hidden || !me) return; const M = ctx.missions, on = M?.active, id = on && lineLength(on.id) ? on.id : M?.nextLine?.()?.id, w = ctx.world || {}, m = ctx.marker;
    piece.draw({ cx: me.x, cz: me.z, s: NEAR, me, on: id, lines: id ? [id] : [], marks: [...(w.shuttleStops || []).map(q => ({ x: q.x, z: q.z, kind: 'durak' })), ...(m ? [{ x: m.x, z: m.z, kind: 'bayrak' }] : [])] }); piece.el.classList.add('cizildi');
  }
  function open() {
    const d = ctx.store.data, M = ctx.missions, s = ctx.hud || {}, on = !!(M?.active && s.objective), l = M?.nextLine?.(), ride = fn => () => ctx.leave(() => { fn(); ctx.act('resume'); }), small = (label, fn) => ctx.btn('btn.bos', label, fn);
    text(task, on ? s.objective.title : ''); text(line, l ? `${l.name}, ${l.drop} m iniş` : ''); text(purse, pocket(d.money, M?.piggy)); text(level, 'Seviye ' + num(d.level));
    few.replaceChildren(...(on ? [small('Bırak', ride(() => ctx.act('abortMission'))), small('Yola dön', ride(() => ctx.act('respawn')))]
      : [s.mode === 'walk' ? small('Bin', ride(() => setTimeout(() => ctx.input?.press?.('dismount')))) : s.stuck ? small('Yola dön', ride(() => ctx.act('respawn'))) : ctx.trial ? small('Denemeyi bitir', ride(() => ctx.act('endTry'))) : small('Yürü', ride(() => ctx.getOff())), small('Ana ekran', () => ctx.act('title'))]));
    piece.el.classList.remove('cizildi'); requestAnimationFrame(() => requestAnimationFrame(draw)); // önce tabelalar görünür, harita bir kare sonra çizilir
  }
  return { el, open, resize: draw };
}
