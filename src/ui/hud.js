import { wrap } from '../core/math.js';
import { h, icon, text, cls, quickTap, replay, num, tl, dist, clock } from './dom.js';
import { levelProgress } from '../game/store.js';
import { unlocksAt } from './worldinfo.js';
import { createMinimap } from './minimap.js';

const RING = 2 * Math.PI * 45, MEDAL = { gold: 'Altın', silver: 'Gümüş', bronze: 'Bronz' };
const LANDING = { perfect: 'Jilet gibi indin', sketchy: 'Ucuz atlattın' };

/** Oyun sırasındaki göstergeler. Ortası boştur: köşe levhaları + altta kombo + üstte görev. */
export function createHud(ctx) {
  const { bus } = ctx;
  // Harita ve hız levhası. Hız, trafik levhasıdır; kırmızı halka zıplama gücüyle sarıya döner.
  const mini = createMinimap(ctx), speed = h('b'), ring = h('span', { svg: `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45"/><circle class="c" cx="50" cy="50" r="45" stroke-dasharray="0 ${RING}" transform="rotate(-90 50 50)"/></svg>` }), arc = ring.querySelector('.c');
  const disc = h('div.speed', null, ring, speed, h('small', null, 'km/sa')), cluster = h('div.cluster', null, h('div.mini', null, mini.el), disc);
  // Plaka: soldaki mavi şeritte seviye, beyazda para
  const lvl = h('b'), money = h('span.money'), delta = h('span.delta'), xp = h('i'), plate = h('div.plate', null, h('span.band', null, h('small', null, 'SV'), lvl), money, h('span.xp', null, xp), delta);
  // Görev levhası
  const oArrow = h('span.oarrow', null, icon('up')), oTitle = h('b'), oSub = h('span'), oDist = h('small'), oTime = h('span.otime'), oBar = h('i'), oBarBox = h('span.obar', null, oBar), oStep = h('small.ostep');
  let skipT = 0; const oSkip = ctx.btn('oskip', 'Geç', () => { if (performance.now() < skipT) { skipT = 0; ctx.missions?.skipTutorial?.(); toast({ text: 'Öğretici kapandı', sub: 'Tuşlar ve hedefler mola ekranında' }); } else { skipT = performance.now() + 4000; } }, { hidden: true, tabindex: -1, 'aria-label': 'Öğreticiyi geç' });
  const obj = h('div.objective', { hidden: true }, h('span.oway', null, oArrow, oDist), h('span.otext', null, h('span.ohead', null, oTitle, oStep), oSub), oTime, oSkip, oBarBox);
  const banners = h('div.banners', { 'aria-live': 'polite' }), toasts = h('div.toasts', { 'aria-live': 'polite' });
  // Kombo
  const cAir = h('span.cair'), cItems = h('span.citems'), cPts = h('b'), cMul = h('span.cmul'), cState = h('span.cstate'), combo = h('div.combo', { hidden: true }, cAir, cItems, h('span.crow', null, cPts, cMul, cState));
  const countN = h('b'), count = h('div.count', { hidden: true, 'aria-live': 'assertive' }, countN), cBar = h('i'), cBox = h('span.clife', null, cBar); combo.append(cBox); let countT = 0;
  // Etkileşim: dokunmatikte düğmenin kendisidir
  const pKey = h('kbd', null, 'E'), pText = h('span'), prompt = h('button.prompt', { type: 'button', tabindex: -1, hidden: true, onclick: () => ctx.input?.press?.(prompt._act || 'interact') }, pKey, pText);
  const topmid = (quickTap(prompt), quickTap(oSkip), h('div.topmid', null, obj, banners)), el = h('div.hud', null, cluster, plate, topmid, count, toasts, combo, h('div.botmid', null, prompt));

  let comboHold = 0, comboLive = false, lastZone = null, shownMoney = null, mode = '';
  const queue = []; let bannerT = 0, shown = null, busy = false;

  function toast({ text: t, sub, kind = 'info' }) {
    if (!t) return; for (const k of toasts.children) if (k._key === t + (sub || '')) { replay(k, 'bump'); clearTimeout(k._t); k._t = setTimeout(() => k.remove(), 3200); return; }
    const k = h('div.toast.' + kind, null, h('b', null, t), sub && h('span', null, sub)); k._key = t + (sub || ''); toasts.prepend(k); while (toasts.children.length > (innerHeight < 480 ? (innerWidth < 760 ? 1 : 2) : innerWidth < 640 ? 2 : 3)) toasts.lastChild.remove(); k._t = setTimeout(() => k.remove(), 3200);
  }
  /**
   * Üstten inen tabela. Hedef kutusunun yerine geçer, sırayla gösterilir; böylece ekran ortasına inmez.
   * Mahalle adı en sona kalır, görevdeyken hiç çıkmaz ve yenisi gelince eskisi beklemeden değişir.
   */
  const dropZones = () => { for (let i = queue.length; i--;) if (queue[i].kind === 'zone') queue.splice(i, 1); if (shown?.kind === 'zone') bannerT = 0; };
  function banner(o) { if (o.kind === 'zone') { if (busy) return; dropZones(); queue.push(o); } else { if (shown?.kind === 'zone') bannerT = 0; if (o.kind === 'level') { const j = queue.findIndex(q => q.kind === 'level'); if (j >= 0) queue.splice(j, 1); } /* art arda gelen seviyelerin sonuncusu yeter */ const i = queue.findIndex(q => q.kind === 'zone'); o.kind.startsWith('win') ? queue.unshift(o) : i < 0 ? queue.push(o) : queue.splice(i, 0, o); } /* görev sonucu, onun getirdiği seviyeden önce */ if (queue.length > 4) queue.pop(); }
  function nextBanner(now) {
    if (now < bannerT || !count.hidden) return; const o = shown = queue.shift() || null; cls(topmid, 'swap', !!o); if (!o) { if (banners.firstChild) banners.replaceChildren(); return; }
    const time = o.kind === 'zone' ? 2300 : 3000; bannerT = now + time;
    banners.replaceChildren(h('div.banner.' + o.kind, { style: `--t:${time}ms` }, o.over && h('small', null, o.over), h('b', null, o.text), o.sub && h('span', null, o.sub)));
  }
  /** Görev biter bitmez gelen aynı başlıklı bildirimi ayrı gösterme, tabelanın alt satırına kat. */
  let lastRes = null; bus.on('respawn', e => { if (e?.travel) dropZones(); });
  bus.on('toast', e => { if (lastRes && e.text === lastRes.text && performance.now() - lastRes.at < 60) { if (e.sub) lastRes.sub = [lastRes.sub, e.sub].filter(Boolean).join('\n'); return; } toast(e); });
  const result = o => { o.at = performance.now(); lastRes = o; banner(o); };
  bus.on('countdown', e => { count.hidden = !(e.n >= 0); text(countN, e.n ? String(e.n) : 'Bas!'); replay(countN, 'pop'); clearTimeout(countT); countT = setTimeout(() => { count.hidden = true; }, e.n ? 1100 : 700); });
  bus.on('transfer', e => banner({ kind: 'transfer', over: e.first === false ? 'Transfer' : 'Yeni transfer', text: e.name, sub: e.reward ? '+' + tl(e.reward) : '' }));
  bus.on('mission', e => {
    if (e.state === 'win') result({ kind: 'win ' + (e.medal || ''), over: e.medal ? MEDAL[e.medal] + ' madalya' : 'Tamam', text: e.name, sub: [e.time ? clock(e.time) : '', e.reward ? '+' + tl(e.reward) : ''].filter(Boolean).join('\u2003') });
    if (e.state === 'fail') result({ kind: 'fail', over: 'Olmadı', text: e.name, sub: '' });
  });
  bus.on('level', e => banner({ kind: 'level', over: 'Seviye atladın', text: 'Seviye ' + e.level, sub: unlocksAt(e.level).length ? 'Dükkânda yeni: ' + unlocksAt(e.level).slice(0, 2).join(', ') : '' }));
  bus.on('money', e => { if (!e.amount) return; text(delta, (e.amount > 0 ? '+' : '−') + tl(Math.abs(e.amount))); cls(delta, 'minus', e.amount < 0); replay(delta, 'go'); });
  bus.on('land', e => { if (comboLive && LANDING[e.quality]) { text(cAir, LANDING[e.quality]); cAir._hold = performance.now() + 900; } });
  bus.on('combo', e => {
    if (e.state === 'add') return; const now = performance.now(); writeCombo(e); comboHold = now + 1700; comboLive = false; text(cAir, ''); cls(cBox, 'on', false);
    if (e.state === 'bank' && !e.total) { comboHold = 0; return; }
    text(cState, e.state === 'bank' ? 'Yazıldı' : 'Kaçtı'); combo.hidden = false; combo.classList.remove('bank', 'lost'); replay(combo, e.state === 'bank' ? 'bank' : 'lost');
    if (e.state === 'bank') { text(cPts, '+' + num(e.total)); cMul.hidden = true; }
  });

  let itemsKey = '';
  /** Son hareketleri yan yana yazar, sığmayanı kırpar. list: [{name}] ya da [ad]. */
  function writeItems(list, extra) {
    const n = list.length, m = extra ? extra.length : 0, key = n + '|' + (n ? list[n - 1].name : '') + '|' + (m ? extra.join() : ''); if (key === itemsKey) return; itemsKey = key;
    const all = list.map(i => i.name).concat(extra || []), room = ctx.touch || innerWidth < 800 ? 30 : 64; let k = all.length, len = 0; while (k > 0 && all.length - k < 4 && (k === all.length || len + all[k - 1].length + 3 <= room)) len += all[--k].length + 3; // sığan son hareketler
    text(cItems, (k ? '… + ' : '') + all.slice(k).join(' + ')); if (all.length) replay(cItems, 'pop');
  }
  function writeCombo(c, live) {
    writeItems(c.items || [], live); text(cPts, c.total ? num(c.total) : ''); cMul.hidden = !(c.mult > 1); if (c.mult > 1) text(cMul, '×' + (Number.isInteger(c.mult) ? c.mult : c.mult.toFixed(1).replace('.', ',')));
  }
  const NONE = { items: [], total: 0, mult: 1 };
  function paintCombo(s, now) {
    const c = s.combo, has = !!c && c.items?.length > 0, air = !s.grounded && s.mode === 'ride' && s.airTime > 0.35;
    if (has || air) {
      if (!comboLive) { comboLive = true; comboHold = 0; combo.classList.remove('bank', 'lost'); text(cState, ''); itemsKey = ''; }
      combo.hidden = false; writeCombo(has ? c : NONE, air ? s.live : null);
      if (air) text(cAir, s.airTime.toFixed(1).replace('.', ',') + ' sn hava'); else if (!(cAir._hold > now)) text(cAir, '');
      const k = has && !air && c.lifeK != null ? Math.round(c.lifeK * 50) * 2 : 0; if (cBar._k !== k) { cBar._k = k; cBar.style.width = k + '%'; cls(cBox, 'on', k > 0); }
    } else if (comboLive) { comboLive = false; if (!comboHold) combo.hidden = true; }
    else if (comboHold && now > comboHold) { comboHold = 0; combo.hidden = true; }
  }
  function paintObjective(s) {
    let o = s.objective; const w = ctx.waypoint; if (w && (!o || o.kind === 'goal' || o.kind === 'tutorial')) o = w; if (w && !w.sub) w.sub = 'Haritada sen koydun'; obj.hidden = !o; if (!o) return;
    const goal = o.kind === 'goal' && o.note, tut = o.kind === 'tutorial'; text(oTitle, goal || o.title || ''); text(oStep, tut && o.step || ''); oSkip.hidden = !tut; if (tut) { const sure = performance.now() < skipT; text(oSkip, sure ? 'Hepsini geç?' : 'Geç'); cls(oSkip, 'sure', sure); } text(oSub, o.sub || ''); oSub.hidden = !o.sub; oTime.hidden = o.time == null; if (o.time != null) { text(oTime, clock(o.time)); }
    oBarBox.hidden = o.progress == null; if (o.progress != null) { const v = Math.round(o.progress * 200) / 2; if (oBar._v !== v) { oBar._v = v; oBar.style.width = v + '%'; } }
    const here = o.x != null; cls(obj, 'noway', !here); if (!here) return;
    const dx = o.x - s.player.x, dz = o.z - s.player.z, d = Math.hypot(dx, dz), a = Math.round(-wrap(Math.atan2(dx, dz) - (s.camYaw ?? s.player.yaw)) * 57.3 / 3) * 3;
    if (oArrow._a !== a) { oArrow._a = a; oArrow.style.transform = `rotate(${a}deg)`; }
    text(oDist, dist(d > 100 ? Math.round(d / 5) * 5 : d)); if (o === w && d < 6) ctx.waypoint = null;
  }
  function paintPrompt(s) {
    let t = s.prompt && (s.prompt.text ?? s.prompt), key = 'E', a = 'interact'; if (s.mode === 'crash') { t = 'Kalk'; key = 'R'; a = 'respawn'; }
    prompt.hidden = !t; if (t) { text(pText, t); text(pKey, key); prompt._act = a; }
  }

  let plateK = 0, plateW = 0;
  return {
    el, toast, banner,
    resize() { mini.resize(); plateW = 0; },
    update(s) {
      const now = performance.now(); busy = s.objective?.time != null; cls(topmid, 'busy', busy); if (mode !== s.mode) { mode = s.mode; el.dataset.mode = mode || ''; }
      text(speed, String(Math.round(Math.abs(s.speed || 0)))); const c = Math.round((s.charge || 0) * 40) / 40; if (arc._c !== c) { arc._c = c; arc.style.strokeDasharray = `${c * RING} ${RING}`; cls(disc, 'full', c >= 0.98); }
      if (shownMoney == null) shownMoney = s.money; if (shownMoney !== s.money) { const d = s.money - shownMoney; shownMoney = Math.abs(d) < 2 ? s.money : shownMoney + d * 0.14; } text(money, tl(shownMoney)); text(lvl, String(s.level || 1)); const pk = money._t.length * 100 + lvl._t.length; if (plateK !== pk || !plateW) { plateK = pk; plateW = plate.offsetWidth; el.style.setProperty('--pw', plateW + 'px'); }
      const x = Math.round((s.xpK || levelProgress(ctx.store.data)) * 200) / 2; if (xp._v !== x) { xp._v = x; xp.style.width = x + '%'; }
      if (s.zone && s.zone !== lastZone) { const name = s.zone.name || s.zone; if (name !== lastZone) { lastZone = name; banner({ kind: 'zone', text: name, sub: 'Rakım ' + Math.max(0, Math.round(s.player.y)) + ' m' }); } }
      mini.draw(s, now); paintObjective(s); paintPrompt(s); paintCombo(s, now); nextBanner(now);
    },
  };
}
