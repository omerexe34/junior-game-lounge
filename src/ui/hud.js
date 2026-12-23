import { wrap } from '../core/math.js';
import { h, icon, text, cls, quickTap, replay, num, tl, dist, clock, writer, toggler, shower, styler } from './dom.js';
import { levelProgress } from '../game/store.js';
import { unlocksAt, MEDAL_NAME } from './worldinfo.js';
import { createMinimap } from './minimap.js';

const RING = 2 * Math.PI * 45;
const LANDING = { perfect: 'Jilet gibi indin', sketchy: 'Ucuz atlattın' };
const AGAIN = 90000; // ms: aynı mahallenin adı bu süre içinde bir daha yazılmaz
const SLOW = 95; // ms: yazılar saniyede en çok on kez değişir; göz daha hızlısını okuyamaz, telefon da boşuna boyamaz
const DIGITS = Array.from({ length: 200 }, (_, i) => String(i)), ANGLES = Array.from({ length: 120 }, (_, i) => `rotate(${i * 3}deg)`);
const digits = v => DIGITS[v] || String(v), comma = v => (v / 10).toFixed(1).replace('.', ','), percent = v => v + '%', scaleX = v => `scaleX(${v / 100})`;
const minutes = s => Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60);

/**
 * Oyun sırasındaki göstergeler. Ortası boştur: köşe levhaları, üstte hedef, altta istem düğmesi.
 * update() her karede çağrılır: değer değişmedikçe DOM'a dokunmaz, yerleşim okumaz, bellek harcamaz (bkz. dom.js writer/toggler/shower/styler).
 */
export function createHud(ctx) {
  const { bus } = ctx, press = a => ctx.input?.press?.(a);

  // --- Harita ve hız levhası. Hız, trafik levhasıdır; klavyede kırmızı halka zıplama gücüyle sarıya döner (dokunmatikte düğme dolar) ---
  const mini = createMinimap(ctx), speedB = h('b'), setSpeed = writer(speedB, digits);
  const ring = h('span', { svg: `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45"/>`
    + `<circle class="c" cx="50" cy="50" r="45" stroke-dasharray="0 ${RING}" transform="rotate(-90 50 50)"/></svg>` });
  const disc = h('div.speed', null, ring, speedB, h('small', null, 'km/sa')),
    setArc = styler(ring.querySelector('.c'), 'strokeDasharray', v => `${v / 40 * RING} ${RING}`), setFull = toggler(disc, 'full');
  const miniBtn = quickTap(ctx.btn('mini', mini.el, () => press('map'), { 'aria-label': 'Haritayı aç', tabindex: -1 })),
    cluster = h('div.cluster', null, miniBtn, disc);

  // --- Sağ üst: dokunmatikte iki düğme; altında plaka (soldaki mavi şeritte seviye, beyazda para) ya da deneme sürüşü ---
  const quick = quickTap(ctx.btn('mini-btn.quick', icon('sign'), () => ctx.open('quick'), { 'aria-label': 'Hızlı git', tabindex: -1 }));
  const pause = quickTap(ctx.btn('mini-btn', icon('pause'), () => press('pause'), { 'aria-label': 'Mola', tabindex: -1 }));
  const lvlB = h('b'), setLevel = writer(lvlB), moneyB = h('span.money'), setMoney = writer(moneyB, tl), xp = h('i'), setXp = styler(xp, 'transform', scaleX),
    delta = h('span.delta');
  const plate = h('div.plate', null, h('span.band', null, h('small', null, 'SV'), lvlB), moneyB, h('span.xp', null, xp), delta);
  const leftB = h('b'), setLeft = writer(leftB, minutes);
  const trial = h('div.trial', { hidden: true }, icon('clock'), leftB,
    quickTap(ctx.btn('tend', 'Bitir', () => ctx.act('endTry'), { 'aria-label': 'Deneme sürüşünü bitir', tabindex: -1 })));
  const corner = h('div.corner', null, h('div.cbtns', null, quick, pause), plate, trial), setTrying = toggler(corner, 'trying'), showTrial = shower(trial);

  // --- Hedef levhası ve ipucu ---
  const oArrow = h('span.oarrow', null, icon('up')), setTurn = styler(oArrow, 'transform', i => ANGLES[i]), oTitle = h('b'), setTitle = writer(oTitle),
    oStep = h('small.ostep'), setStep = writer(oStep);
  const oSub = h('span.osub'), setSub = writer(oSub), showSub = shower(oSub), oDist = h('small'), setDist = writer(oDist, dist);
  const oTime = h('span.otime'), setTime = writer(oTime, v => clock(v / 10)), showTime = shower(oTime), oBar = h('i'),
    setBar = styler(oBar, 'transform', scaleX), oBarBox = h('span.obar', null, oBar), showBar = shower(oBarBox);
  let skipT = 0; const oSkip = quickTap(ctx.btn('oskip', '', skipTutorial, { hidden: true, tabindex: -1, 'aria-label': 'Öğreticiyi geç' }));
  const setSkip = writer(oSkip), showSkip = shower(oSkip), setSure = toggler(oSkip, 'sure');
  const obj = h('div.objective', { hidden: true }, h('span.oway', null, oArrow, oDist), h('span.otext', null, h('span.ohead', null, oTitle, oStep), oSub),
    oTime, oSkip, oBarBox), showObj = shower(obj), setNoWay = toggler(obj, 'noway');
  const hintIcon = h('span.hic'), hintText = h('span'), hintBox = h('div.hint', { hidden: true, 'aria-live': 'polite' }, hintIcon, hintText);
  const banners = h('div.banners', { 'aria-live': 'polite' }), topmid = h('div.topmid', null, obj, banners, hintBox), setBusy = toggler(topmid, 'busy'),
    setSwap = toggler(topmid, 'swap');
  const toasts = h('div.toasts', { 'aria-live': 'polite' }), setLow = toggler(toasts, 'low'); let aside = 0;

  // --- Kombo ve geri sayım ---
  const cAir = h('span.cair'), setAir = writer(cAir), cItems = h('span.citems'), cPts = h('b'), setPts = writer(cPts), cMul = h('span.cmul'),
    setMul = writer(cMul, v => '×' + (Number.isInteger(v) ? v : v.toFixed(1).replace('.', ',')));
  const showMul = shower(cMul), cState = h('span.cstate'), setState = writer(cState), cBar = h('i'), setLife = styler(cBar, 'transform', scaleX),
    cBox = h('span.clife', null, cBar), showLife = toggler(cBox, 'on');
  const combo = h('div.combo', { hidden: true }, cAir, cItems, h('span.crow', null, cPts, cMul, cState), cBox), showCombo = shower(combo), veilCombo = toggler(combo, 'veil');
  const countN = h('b'), count = h('div.count', { hidden: true, 'aria-live': 'assertive' }, countN); let countT = 0;

  // --- Etkileşim: dokunmatikte düğmenin kendisidir ---
  const pKey = h('kbd'), setKey = writer(pKey), pText = h('span'), setPrompt = writer(pText); let promptAct = 'interact';
  const prompt = quickTap(h('button.prompt', { type: 'button', tabindex: -1, hidden: true, onclick: () => press(promptAct) }, pKey, pText)),
    showPrompt = shower(prompt);
  const el = h('div.hud', null, cluster, topmid, corner, toasts, combo, count, h('div.botmid', null, prompt));

  function skipTutorial() {
    if (performance.now() >= skipT) { skipT = performance.now() + 4000; return; }
    skipT = 0; ctx.missions?.skipTutorial?.(); toast({ text: 'Öğretici kapandı', sub: 'Hedefler mola ekranında' });
  }

  // --- Bildirimler: olaylarla gelir ---
  // resimli ipucunun üstüne binmesin
  const roomForToasts = () => (ctx.touch && ctx.hints?.busy ? 1 : innerHeight < 480 ? (innerWidth < 760 ? 1 : 2) : innerWidth < 640 ? 1 : 3);
  function toast({ text: t, sub, kind = 'info' }) {
    if (!t) return; const key = t + (sub || ''), stay = k => { clearTimeout(k._t); k._t = setTimeout(() => k.remove(), 3200); };
    for (const k of toasts.children) if (k._key === key) { replay(k, 'bump'); stay(k); return; }
    const k = h('div.toast.' + kind, null, h('b', null, t), sub && h('span', null, sub)); k._key = key; toasts.prepend(k); stay(k);
    fewer();
  }
  function fewer() { while (toasts.children.length > roomForToasts()) toasts.lastChild.remove(); }
  /**
   * Üstten inen tabela. Hedef kutusunun yerine geçer, sırayla gösterilir; böylece ekran ortasına inmez.
   * Mahalle adı en sona kalır, görevdeyken ve öğreticide hiç çıkmaz, aynısı AGAIN ms içinde yinelenmez, yenisi gelince eskisi beklemeden değişir.
   */
  const queue = []; let bannerT = 0, shown = null, busy = false, empty = true;
  function dropZones() { for (let i = queue.length; i--;) if (queue[i].kind === 'zone') queue.splice(i, 1); if (shown?.kind === 'zone') bannerT = 0; }
  function banner(o) {
    if (o.kind === 'zone') { if (busy) return; dropZones(); queue.push(o); return; }
    if (shown?.kind === 'zone') bannerT = 0;
    // art arda gelen seviyelerin sonuncusu yeter
    if (o.kind === 'level') { const j = queue.findIndex(q => q.kind === 'level'); if (j >= 0) queue.splice(j, 1); }
    const i = queue.findIndex(q => q.kind === 'zone');
    if (o.kind.startsWith('win')) queue.unshift(o); else if (i < 0) queue.push(o); else queue.splice(i, 0, o); // görev sonucu, onun getirdiği seviyeden önce
    if (queue.length > 4) queue.pop();
  }
  function nextBanner(now) {
    if (!count.hidden) { if (shown?.kind === 'zone') { shown = null; bannerT = 0; empty = true; setSwap(false); banners.replaceChildren(); } return; }
    if (now < bannerT || (empty && !queue.length)) return;
    const o = shown = queue.shift() || null; empty = !o; setSwap(!!o); if (!o) { banners.replaceChildren(); return; }
    const time = o.kind === 'zone' ? 2300 : 3000; bannerT = now + time;
    banners.replaceChildren(h('div.banner.' + o.kind, { style: `--t:${time}ms` }, o.over && h('small', null, o.over), h('b', null, o.text),
      o.sub && h('span', null, o.sub)));
  }
  bus.on('respawn', e => { if (e?.travel) dropZones(); });
  /** Görev biter bitmez gelen aynı başlıklı bildirimi ayrı gösterme, tabelanın alt satırına kat. */
  let last = null; const result = o => { o.at = performance.now(); last = o; banner(o); };
  bus.on('toast', e => {
    if (!last || e.text !== last.text || performance.now() - last.at >= 60) return toast(e);
    if (e.sub) last.sub = [last.sub, e.sub].filter(Boolean).join('\n');
  });
  bus.on('countdown', e => {
    count.hidden = !(e.n >= 0); text(countN, e.n ? String(e.n) : 'Bas!'); replay(countN, 'pop'); clearTimeout(countT);
    countT = setTimeout(() => { count.hidden = true; }, e.n ? 1100 : 700);
  });
  bus.on('transfer', e => banner({ kind: 'transfer', over: e.first === false ? 'Transfer' : 'Yeni transfer', text: e.name,
    sub: e.reward ? '+' + tl(e.reward) : '' }));
  bus.on('mission', e => {
    if (e.state === 'win') result({ kind: 'win ' + (e.medal || ''), over: e.medal ? MEDAL_NAME[e.medal] + ' madalya' : 'Tamam', text: e.name,
      sub: [e.time ? clock(e.time) : '', e.reward ? '+' + tl(e.reward) : ''].filter(Boolean).join('\u2003') });
    if (e.state === 'fail') result({ kind: 'fail', over: 'Olmadı', text: e.name, sub: '' });
  });
  bus.on('level', e => {
    const l = unlocksAt(e.level);
    banner({ kind: 'level', over: 'Seviye atladın', text: 'Seviye ' + e.level, sub: l.length ? 'Dükkânda yeni: ' + l.slice(0, 2).join(', ') : '' });
  });
  bus.on('money', e => {
    if (!e.amount) return; text(delta, (e.amount > 0 ? '+' : '−') + tl(Math.abs(e.amount))); cls(delta, 'minus', e.amount < 0); replay(delta, 'go');
  });

  // --- Kombo ---
  let live = false, hold = 0, airHold = 0, n0 = -1, last0 = '', live0 = [];
  bus.on('land', e => { if (live && LANDING[e.quality]) { setAir(LANDING[e.quality]); airHold = performance.now() + 900; } });
  bus.on('stairs', e => { if (e.phase === 'end' && e.n >= 10 && live) { setAir(e.n + ' basamak'); airHold = performance.now() + 900; } });
  bus.on('combo', e => {
    if (e.state === 'add') return; writeCombo(e.items || [], null, e.total, e.mult); live = false; setAir(''); showLife(false); const bank = e.state === 'bank';
    if (bank && !e.total) { hold = 0; return; } hold = performance.now() + 1700;
    setState(bank ? 'Yazıldı' : 'Kaçtı'); showCombo(true); combo.classList.remove('bank', 'lost'); replay(combo, bank ? 'bank' : 'lost');
    if (bank) { setPts('+' + num(e.total)); showMul(false); }
  });
  const sameList = (a, b) => {
    const n = a ? a.length : 0; if (n !== b.length) return false; for (let i = 0; i < n; i++) if (a[i] !== b[i]) return false; return true;
  };
  /** Son hareketleri yan yana yazar, sığmayanı kırpar. items: [{name}], extra: havadaki hareketlerin adları. */
  function writeItems(items, extra) {
    const n = items.length, end = n ? items[n - 1].name : ''; if (n === n0 && end === last0 && sameList(extra, live0)) return; n0 = n; last0 = end;
    live0 = extra ? extra.slice() : [];
    const all = items.map(i => i.name).concat(live0), room = ctx.touch || innerWidth < 800 ? 30 : 64; let k = all.length, len = 0;
    while (k > 0 && all.length - k < 4 && (k === all.length || len + all[k - 1].length + 3 <= room)) len += all[--k].length + 3;
    text(cItems, (k ? '… + ' : '') + all.slice(k).join(' + ')); if (all.length) replay(cItems, 'pop');
  }
  let pts0 = -1;
  function writeCombo(items, extra, total, mult) {
    writeItems(items, extra); if (total !== pts0) { pts0 = total; setPts(total ? num(total) : ''); } showMul(mult > 1); if (mult > 1) setMul(mult);
  }
  const NONE = [];
  function paintCombo(s, now, slow) {
    const c = s.combo, has = !!c && !!c.items && c.items.length > 0, air = !s.grounded && s.mode === 'ride' && s.airTime > 0.35, down = !air && s.mode === 'ride' && s.steps > 4;
    if (has || air || down) {
      if (!live) { live = true; hold = 0; combo.classList.remove('bank', 'lost'); setState(''); n0 = -1; pts0 = -1; }
      showCombo(true); writeCombo(has ? c.items : NONE, air ? s.live : null, has ? c.total : 0, has ? c.mult : 1);
      if (air) { if (slow) setAir(comma(Math.round(s.airTime * 10)) + ' sn hava'); } else if (down) { if (slow) setAir(s.steps + ' basamak'); } else if (now > airHold) setAir('');
      const k = has && !air && c.lifeK != null ? Math.round(c.lifeK * 25) * 4 : 0; setLife(k); showLife(k > 0);
    } else if (live) { live = false; if (!hold) showCombo(false); }
    else if (hold && now > hold) { hold = 0; showCombo(false); }
  }

  // --- Her karede bakılanlar ---
  function paintObjective(s, now, slow) {
    let o = s.objective; const w = ctx.waypoint; if (w && (!o || o.kind === 'goal' || o.kind === 'tutorial')) o = w; showObj(!!o); if (!o) return;
    if (slow) {
      const tut = o.kind === 'tutorial', sub = o === w && !o.sub ? 'Haritada sen koydun' : o.sub;
      setTitle(o.title || ''); setStep(tut && o.step || ''); setSub(sub || ''); showSub(!!sub);
      showSkip(tut); if (tut) { const sure = now < skipT; setSkip(sure ? 'Hepsini geç?' : 'Geç'); setSure(sure); }
      showTime(o.time != null); if (o.time != null) setTime(Math.round(o.time * 10)); showBar(o.progress != null);
      if (o.progress != null) setBar(Math.round(o.progress * 50) * 2);
    }
    const here = o.x != null; setNoWay(!here); if (!here) return;
    const dx = o.x - s.player.x, dz = o.z - s.player.z, w2 = s.way, on = w2 && o.time == null && Math.hypot(w2.tx - o.x, w2.tz - o.z) < 4, // yol çiziliyse ok da onu gösterir, yoksa hedefi
      a = Math.round(-wrap((on ? Math.atan2(w2.x - s.player.x, w2.z - s.player.z) : Math.atan2(dx, dz)) - (s.camYaw ?? s.player.yaw)) * 57.2958 / 3);
    setTurn((a + 120) % 120);
    if (slow) { const d = Math.hypot(dx, dz); setDist(d > 100 ? Math.round(d / 5) * 5 : Math.round(d)); if (o === w && d < 6) ctx.waypoint = null; }
  }
  function paintPrompt(s) {
    let t = s.prompt ? s.prompt.text ?? s.prompt : null, key = 'E'; promptAct = 'interact';
    if (s.mode === 'crash') { t = ctx.touch ? null : 'Kalk'; key = 'R'; promptAct = 'respawn'; } // dokunmatikte kalkmanın kendi büyük düğmesi var
    else if (!t && s.stuck && s.mode === 'ride') { t = 'Yola dön'; key = 'R'; promptAct = 'respawn'; }
    showPrompt(!!t); if (t) { setPrompt(t); setKey(key); }
  }
  let hintNow = null;
  function paintHint(s) {
    const t = s.hint && s.hint.text || null; if (t === hintNow) return; hintNow = t; hintBox.hidden = !t; if (!t) return;
    hintText.textContent = t; hintIcon.replaceChildren(icon(s.hint.icon || 'bulb')); replay(hintBox, 'in');
  }
  /** Para, sayaç gibi akar; akış bitince yazı da durur. */
  let money = null;
  function paintMoney(s) {
    if (money == null) money = s.money; if (money === s.money) return; const d = s.money - money; money = Math.abs(d) < 3 ? s.money : money + d * 0.4;
  }

  let mode = '', slowT = -1e9, zone0 = null; const named = new Map();
  return {
    el, toast, banner, resize() { mini.resize(); },
    update(s) {
      const now = performance.now(), slow = now - slowT >= SLOW; busy = s.objective?.time != null || s.objective?.kind === 'tutorial'; setBusy(busy);
      if (mode !== s.mode) { mode = s.mode; el.dataset.mode = mode || ''; }
      if (slow) {
        slowT = now; setSpeed(Math.round(Math.abs(s.speed || 0))); paintMoney(s); setMoney(Math.round(money || 0)); setLevel(s.level || 1);
        setXp(Math.round((s.xpK || levelProgress(ctx.store.data)) * 100));
        const t = s.trial; showTrial(!!t); setTrying(!!t); if (t) setLeft(Math.max(0, Math.ceil(t.left)));
        if (s.zone && s.zone !== zone0) { zone0 = s.zone; if (!(now - named.get(zone0) < AGAIN)) { if (!busy) named.set(zone0, now); banner({ kind: 'zone', text: s.zone, sub: 'Rakım ' + Math.max(0, Math.round(s.player.y)) + ' m' }); } }
        paintPrompt(s); paintHint(s);
      }
      if (!ctx.touch) { const c = Math.round((s.charge || 0) * 40); setArc(c); setFull(c >= 39); } else { veilCombo(!!ctx.hints?.overCombo); const a = ctx.hints?.aside || 0; if (a !== aside) { aside = a; toasts.style.right = a ? `calc(${a + 8}px - var(--m))` : ''; fewer(); } setLow(!!a && busy && !!shown); }
      mini.draw(s, now); paintObjective(s, now, slow); paintCombo(s, now, slow); nextBanner(now);
    },
  };
}
