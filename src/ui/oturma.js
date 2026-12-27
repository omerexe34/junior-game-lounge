import { num, t } from '../i18n/index.js';
import { h, icon, mover, quickTap, shower, toggler, writer } from './dom.js';

/**
 * Bankta otururken ekran (durum: game/oturma.js, ctx.seat). Göstergeler çekilir, dünya kalır: solda çubuğun yerinde kalkma, ortada izleme, sağda alkış, telefon, yakınlık.
 * Bir parmak bakar, iki parmak yaklaştırır, dokunulan sürücü izlenir; izlerken yana atılan parmak sıradakine geçer.
 */
const TAP = 10, QUICK = 280, FLICK = 60, REST = 3500, ZOOMS = [1, 2, 4]; // px, ms: dokunma sayılan; px: sıradakine geçiren atış; ms: elin dinlendiği, düğmelerin soluklaştığı süre

export function createSeatView(ctx) {
  const seat = () => ctx.seat, tap = (sel, label, fn, name, sfx) => quickTap(ctx.btn(sel, label, fn, { 'aria-label': name, tabindex: -1, 'data-sfx': sfx }));
  const glass = h('div.vdokun'), up = tap('vizle.kalk', [icon('yon'), h('span', null, t('Stand up'))], () => seat().stand(), t('Stand up'));
  const said = h('span'), setSaid = writer(said), main = tap('vizle.seyret', said, () => seat().watch(), null), setHot = toggler(main, 'on');
  const clap = tap('vdug', icon('alkis'), () => { seat().clap(); ctx.buzz(14); }, t('Applaud'), 'none'), phone = tap('vdug', icon('telefon'), () => ctx.tel.open(), t('Take out your phone')), zoomT = h('b'), setZoom = writer(zoomT, v => num(v / 10, 1) + 'x'), zoom = tap('vdug', zoomT, () => { const E = seat().eye, i = ZOOMS.findIndex(z => z > E.want * 1.15); E.pick(ZOOMS[i < 0 ? 0 : i]); }, t('Zoom'));
  const who = h('span'), setWho = writer(who), tag = h('b.vad', { hidden: true }, who), showTag = shower(tag), moveTag = mover(tag), hint = h('div.vsoz', { 'aria-live': 'polite', hidden: true }), setHint = writer(hint), showHint = shower(hint);
  const el = h('div.vizor', { hidden: true }, glass, tag, hint, up, main, h('div.vyan', null, zoom, phone, clap)), show = shower(el), setIn = toggler(el, 'acik'), setCalm = toggler(el, 'dingin');

  let hintTo = 0, touched = 0; const tell = (s, ms = 2800, top = false) => { setHint(s); hint.classList.toggle('ust', top); showHint(true); hintTo = performance.now() + ms; };
  ctx.bus.on('sit', e => {
    if (e.what === 'none') tell(t('Nobody rides here now')); else if (e.what === 'only') tell(t('No other rider near here'));
    else if (e.what === 'down') touched = performance.now(); else if (e.what === 'follow') { const D = ctx.store.data.done; if (ctx.touch && !D.bank_ipucu && seat().many > 1) { D.bank_ipucu = 1; ctx.store.touch(); tell(t('Swipe for the next rider'), 4000, true); } }
  });
  ctx.bus.on('toast', e => { if (seat()?.seated && e?.text) tell(e.text); });

  // --- Parmaklar ---
  const down = new Map(), spread = () => { const [a, b] = [...down.values()]; return Math.hypot(a.x - b.x, a.y - b.y); }; let far = 0, at = 0, moved = 0, side = 0, two = false;
  glass.addEventListener('pointerdown', e => { if (e.button) return; touched = performance.now(); try { glass.setPointerCapture(e.pointerId); } catch { /* bitmiş dokunuş */ } if (!down.size) { at = touched; moved = side = 0; two = false; } down.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (down.size === 2) { two = true; far = spread(); } });
  glass.addEventListener('pointermove', e => {
    const p = down.get(e.pointerId), S = seat(); if (!p || !S?.seated) return; touched = performance.now(); const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy); side += dx; if (down.size === 2) { const d = spread(); if (far > 20 && d > 20) S.pinch(d / far); far = d; return; }
    if (!two && moved >= TAP && !S.following) S.turn(dx / innerHeight, dy / innerHeight);
  });
  const lift = e => {
    if (!down.delete(e.pointerId) || down.size) return; const S = seat(), ms = performance.now() - at; if (e.type !== 'pointerup' || two || !S?.seated) return;
    if (moved < TAP) { if (ms < QUICK && S.tap(e.clientX, e.clientY)) ctx.buzz(12); } else if (S.following && Math.abs(side) > FLICK && Math.abs(side) > moved * 0.55) { S.next(side < 0 ? 1 : -1); ctx.buzz(12); }
  };
  glass.addEventListener('pointerup', lift); glass.addEventListener('pointercancel', lift); glass.addEventListener('wheel', e => seat()?.pinch(Math.exp(-e.deltaY * 0.0012)), { passive: true });
  // Kalkma düğmesi çubuğun yerindedir: oradan itilen parmak da kaldırır
  let from = null; up.addEventListener('pointerdown', e => { from = [e.clientX, e.clientY]; }); up.addEventListener('pointermove', e => { if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 22) { from = null; seat().stand(); } });
  addEventListener('keydown', e => { const S = seat(); if (!S?.seated || ctx.tel?.up || ctx.host.dataset.screen || e.repeat) return; const k = { KeyQ: () => S.watch(), KeyC: () => S.clap(), ArrowRight: () => S.following && S.next(1), ArrowLeft: () => S.following && S.next(-1) }[e.code]; if (k) { e.preventDefault(); e.stopImmediatePropagation(); k(); } }, true);

  const m = { on: false, side: 0, x: 0.5, y: 0.5, s: 0.5 };
  return {
    el, /** Oturuyor ve telefon elinde değil. */ get on() { return !!seat()?.seated && !ctx.tel?.up; },
    update(on) {
      show(on); setIn(on); if (!on) { if (down.size) down.clear(); return; } const S = seat(), now = performance.now(), F = S.following, o = S.target; setCalm(now - touched > REST);
      setHot(S.watching); setSaid(F ? (o.name ? t('Following {name}', { name: o.name }) : t('Following')) : S.watching ? t('One moment') : t('Watch')); setZoom(Math.round(S.eye.zoom * 10));
      const tagged = F && S.seen && !!o.name && o.kind !== 'rider' && /* sürücünün adını others.js zaten yazar */ ctx.tel.mark(o, m).on; showTag(tagged); if (tagged) { setWho(o.name); moveTag(m.x, m.y - m.s * 0.6); }
      if (hintTo && now > hintTo) { hintTo = 0; showHint(false); }
    },
    resize() { down.clear(); },
  };
}
