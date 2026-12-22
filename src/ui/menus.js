import { h, icon, text, cls, tl, num } from './dom.js';
import { RIDER } from './icons.js';
import { levelProgress, statRows } from '../game/store.js';

/** Boyalı oyun adı tabelası. */
export const nameSign = () => h('div.namesign', { role: 'img', 'aria-label': 'Junior Freeride' },
  h('span.n1', { 'aria-hidden': 'true' }, 'Junior'), h('span.n2', { 'aria-hidden': 'true' }, 'Freeride'),
  h('span.rider', { svg: `<svg viewBox="-2 -4 90 78" aria-hidden="true">${RIDER}</svg>` }),
  h('span.steps', { svg: '<svg viewBox="0 0 60 50" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0h10v10h10v10h10v10h10v10h20v10H0z" fill="currentColor"/></svg>' }));

/** Yükleme ekranı. index.html'deki #loading ile aynı düzen; oyun içi yeniden yüklemelerde kullanılır. */
export function createLoading() {
  const bar = h('i.loadbar'), label = h('p');
  const el = h('div.loading', { role: 'status', hidden: true }, h('div.lwrap', null, h('h1', null, h('b', null, 'Junior'), ' Freeride'),
    h('div.stairs', null, h('div.stairshape', null, bar), h('span', { svg: `<svg class="lrider" viewBox="-2 -4 90 78" aria-hidden="true">${RIDER}</svg>` })), label));
  let timer = 0;
  return {
    el,
    /** p: 0..1; p>=1 ya da null ekranı kapatır. */
    set(p, t) {
      clearTimeout(timer); if (p == null || p >= 1) { if (!el.hidden) { cls(el, 'gone', true); timer = setTimeout(() => { el.hidden = true; }, 420); } return; }
      el.hidden = false; cls(el, 'gone', false); if (t) text(label, t); bar.style.transform = `scaleX(${p})`;
    },
  };
}

export function createTitle(ctx) {
  const arrow = (c, label, ic, fn, focus) => ctx.btn('arrow.' + c, h('span', null, icon(ic), label), fn, { 'data-focus': focus });
  const hint = h('p.keyhint');
  const el = h('section.screen.title', { 'aria-label': 'Başlık ekranı' }, h('div.post', null, nameSign(),
    arrow('yellow', 'Oyna', 'play', () => ctx.leave(() => (ctx.has('play') ? ctx.act('play') : ctx.act('resume'))), true),
    arrow('blue.flip', 'Garaj', 'garage', () => ctx.open('garage')), arrow('blue', 'Ayarlar', 'gear', () => ctx.open('settings'))), hint);
  return {
    el,
    open() {
      hint.replaceChildren(...(ctx.touch ? ['Solda yön, sağda pedal ve zıpla.' + (innerHeight > innerWidth ? ' Telefonu yan tutmak daha rahat.' : '')]
        : [h('kbd', null, 'W'), ' pedal ', h('kbd', null, 'A'), h('kbd', null, 'D'), ' yön ', h('kbd', null, 'Boşluk'), ' basılı tut, bırak: zıpla ', h('kbd', null, 'Esc'), ' tuş listesi']));
    },
  };
}

export function createPause(ctx) {
  const lvl = h('b'), money = h('b'), bar = h('i'), stats = h('dl.stats'), mission = h('div.pmission');
  const row = (label, ic, fn, c = '', focus) => ctx.btn('row' + c, [icon(ic), h('span', null, label)], fn, { 'data-focus': focus });
  const flag = row('Buraya işaret koy', 'flag', () => ctx.leave(() => { ctx.act('setMarker'); ctx.act('resume'); })), home = row('İşarete dön', 'goto', () => ctx.leave(() => { ctx.act('gotoMarker'); ctx.act('resume'); }));
  const el = ctx.frame('pause', 'Mola', 'pause', h('div.body.split', null,
    h('nav.menu', null, row('Sür', 'play', () => ctx.leave(), '.yellow', true), row('Harita', 'map', () => ctx.open('map')), row('Görevler', 'list', () => ctx.open('missions')),
      row('Garaj', 'garage', () => ctx.open('garage')), row('Ayarlar', 'gear', () => ctx.open('settings')), row('Tuşlar', 'keys', () => ctx.open('settings', 'keys')),
      flag, home, row('Son sağlam yere dön', 'respawn', () => ctx.leave(() => { ctx.act('respawn'); ctx.act('resume'); }))),
    h('div.side.scroll', null, mission, h('div.lvl', null, h('span', null, 'Seviye ', lvl), h('span', null, money), h('div.bar', null, bar)), stats)));
  return {
    el,
    open() {
      const d = ctx.store.data, o = ctx.hud?.objective; text(lvl, num(d.level)); text(money, tl(d.money)); bar.style.width = levelProgress(d) * 100 + '%';
      stats.replaceChildren(...statRows(d).map(r => h('div', null, h('dt', null, r.label), h('dd', null, r.value))));
      home.hidden = !ctx.hud?.marker;
      const tut = !ctx.missions?.active && ctx.missions?.tutorial; mission.hidden = !(tut || o && ctx.missions?.active);
      if (tut) return mission.replaceChildren(h('span', null, h('b', null, `Öğretici ${tut.i + 1}/${tut.n}: ${tut.title}`), tut.text), ctx.btn('btn', 'Geç', () => { ctx.missions.skipTutorial(); this.open(); }, { 'aria-label': 'Öğreticiyi geç' }));
      if (!mission.hidden) mission.replaceChildren(h('span', null, h('b', null, o.title), o.sub || ''), ctx.btn('btn.red', 'Bırak', () => ctx.leave(() => { ctx.act('abortMission'); ctx.act('resume'); })));
    },
  };
}

const KEYS = [
  ['Yerde', [['W ↑', 'Pedal'], ['S ↓', 'Fren'], ['A D ← →', 'Yön'], ['Boşluk', 'Basılı tut, bırak: zıpla'], ['Shift', 'Çömel, pompala'], ['Q', 'Ön tekeri kaldır'], ['F', 'Bisikletten in, bin'], ['E', 'Gir, al, konuş']]],
  ['Havada', [['W S', 'Öne, arkaya takla'], ['A D', 'Spin'], ['J', 'Tailwhip'], ['K', 'Barspin'], ['L', 'Superman'], ['U', 'Ellersiz'], ['I', 'Can-can'], ['O', 'Tabletop'], ['P', 'X-up'], ['N', 'Ayaksız']]],
  ['Gezerken', [['R', 'Kalk, geri dön'], ['T', 'İşaret koy'], ['G', 'İşarete dön'], ['C', 'Kamera'], ['M', 'Harita'], ['Tab', 'Görevler'], ['B', 'Zil'], ['Esc', 'Mola']]],
];
const TOUCH_KEYS = [
  ['Yerde', [['Sol başparmak', 'Yön; aşağı çekince pompa'], ['Pedal', 'Basılı tut'], ['Fren', 'Yavaşla, dur'], ['Zıpla', 'Basılı tut, bırak'], ['Sağ boşluk', 'Sürükle: etrafa bak']]],
  ['Havada', [['Sol başparmak', 'Yana spin, yukarı aşağı takla'], ['Sağ düğmeler', 'Hareket; inmeden bırak']]],
];
const CAMS = [[0, 'Takip'], [1, 'Yakın'], [2, 'Geniş'], [3, 'Kask']];
const QUALITY = [['auto', 'Otomatik'], ['low', 'Düşük'], ['mid', 'Orta'], ['high', 'Yüksek']];

export function createSettings(ctx) {
  const get = k => ctx.store.data.settings[k], set = (k, v) => ctx.store.setting(k, v), sync = [];
  const line = (label, ctl, out) => h('div.set', null, h('span.lab', null, label, out), ctl);
  function slider(k, label, min, max, step, show) {
    const out = h('output'), inp = h('input', { type: 'range', min, max, step, 'aria-label': label });
    const paint = () => { const v = +inp.value; text(out, show(v)); inp.style.setProperty('--p', (v - min) / (max - min) * 100 + '%'); };
    inp.addEventListener('input', () => { set(k, +inp.value); paint(); }); inp.addEventListener('change', () => ctx.sfx('click'));
    sync.push(() => { inp.value = k === 'hour' ? Math.min(max, Math.max(min, Math.round((ctx.world?.env?.hour ?? get(k)) * 2) / 2)) : get(k); paint(); }); return line(label, inp, out); // saat akar: kaydırıcı o anı gösterir
  }
  function choice(k, label, list) {
    const bs = list.map(([v, t]) => ctx.btn('seg', t, () => { set(k, v); paint(); })), paint = () => bs.forEach((b, i) => b.setAttribute('aria-pressed', get(k) === list[i][0]));
    sync.push(paint); return line(label, h('div.segs', { role: 'group', 'aria-label': label }, bs));
  }
  const pct = v => (v ? '%' + Math.round(v * 100) : 'Kapalı'), hour = v => `${Math.floor(v)}:${v % 1 ? '30' : '00'}`;
  const resetBox = h('div.set.reset');
  function resetStep(sure) {
    resetBox.replaceChildren(...(sure
      ? [h('span.lab', null, 'Para, bisikletler ve rekorlar silinecek. Emin misin?'), h('div.pair', null, ctx.btn('btn.red', 'Evet, sil', () => { ctx.store.reset(); resetStep(false); ctx.bus.emit('toast', { text: 'Kayıt sıfırlandı', kind: 'info' }); }), ctx.btn('btn', 'Vazgeç', () => resetStep(false), { 'data-keep': true }))]
      : [h('span.lab', null, 'Kayıt'), ctx.btn('btn.quiet', 'Kaydı sıfırla', () => { resetStep(true); resetBox.querySelector('[data-keep]').focus(); })]));
  }
  const game = h('div.pane', null, slider('sound', 'Ses', 0, 1, 0.05, pct), slider('music', 'Müzik', 0, 1, 0.05, pct), slider('hour', 'Günün saati', 5, 23, 0.5, hour),
    choice('quality', 'Görüntü kalitesi', QUALITY), choice('cam', 'Kamera', CAMS), slider('sens', 'Kamera hassasiyeti', 0.2, 3, 0.1, v => v.toFixed(1).replace('.', ',') + '×'), choice('invert', 'Kamera dikey ekseni', [[false, 'Düz'], [true, 'Ters']]), resetBox);
  const keys = h('div.pane.keys'), body = h('div.body.scroll', null, game, keys);
  const tabs = [['game', 'Ayarlar'], ['keys', 'Tuşlar']].map(([id, t]) => ctx.btn('tab', t, () => show(id), { role: 'tab' }));
  function show(id) { game.hidden = id !== 'game'; keys.hidden = id !== 'keys'; tabs.forEach((b, i) => b.setAttribute('aria-selected', (i === 0) === (id === 'game'))); body.scrollTop = 0; }
  const el = ctx.frame('settings', 'Ayarlar', 'gear', h('div.fill', null, h('div.tabs', { role: 'tablist' }, tabs), body));
  return {
    el,
    open(tab) {
      sync.forEach(f => f()); resetStep(false); text(tabs[1], ctx.touch ? 'Dokunmatik' : 'Tuşlar');
      keys.replaceChildren(...(ctx.touch ? TOUCH_KEYS : KEYS).map(([t, list]) => h('div', null, h('h3', null, t), h('dl', null, list.map(([k, v]) => h('div', null, h('dt', null, ctx.touch ? h('b', null, k) : k.split(' ').map(x => h('kbd', null, x))), h('dd', null, v)))))));
      show(tab === 'keys' ? 'keys' : 'game');
    },
  };
}
