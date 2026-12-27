import { clamp } from '../core/math.js';
import { ZONE_PAY, linePay, transferBase } from '../game/missions-econ.js';
import { coins, num, t, time, upper } from '../i18n/index.js';
import { h, cls } from './dom.js';
import { hasPhoto, photo } from './foto.js';
import { drawMap, drawDot, drawMate, drawPlayer, lineLength, mark, route, X0, X1, Z0, Z1 } from './pafta.js';
import { olculer } from './oge.js';
import { best, coin, missionId, places } from './worldinfo.js';

const EDGE = 0.25, MARKS = 1.9, NAMES = 2.5, MOST = 5, HOLD = 450, TAP = 9; // tuvalin ekrandan taşan payı; işaretlerin ve adlarının göründüğü ölçekler, en yakın ölçek (px/m); ms: basılı tutunca işaret konur; px: bundan az kayan parmak dokunuştur
const RANK = { hat: 0, durak: 1, meydan: 2, mil: 2, kapi: 3, koli: 3, gecis: 4 }; // adı önce yazılan
const HALO = '#ffffff', INK = '#14202b';

/**
 * Tam ekran harita: pafta. Uzaktan mahalleler, hatlar ve sıradaki hedef, yaklaşınca işaretler ve adları görünür; hiçbir ad başka bir şeyin üstüne binmez.
 * Tuval ekrandan büyüktür: parmak gezerken yalnız kaydırılır ve ölçeklenir, durunca bir kez yeniden çizilir.
 */
export function createMapScreen(ctx) {
  const cv = h('canvas', { tabindex: 0, 'data-focus': true, role: 'application', 'aria-label': t('Map. Arrow keys move it, plus and minus zoom, Enter picks what is in the middle.') }), g = cv.getContext('2d');
  const crowd = h('canvas', { hidden: true, 'aria-hidden': 'true' }), cg = crowd.getContext('2d'); let crowded = 0.5; // birlikte sürenler: ayrı ve ekran boyunda, pafta yeniden çizilmeden akarlar
  const head = h('header.ust', null, ctx.btn('geri', h('span', null, t('Map')), () => ctx.back(), { 'aria-label': t('Back'), 'data-sfx': 'close' })), card = h('div.mkart', { hidden: true, 'aria-live': 'polite' }), cross = h('i.arti', { hidden: true });
  const lost = ctx.btn('btn.bos.neredeyim', t('Where am I'), () => { const p = ctx.hud.player; glide(p.x, p.z); }, { hidden: true }), el = h('section.screen.harita', { role: 'dialog', 'aria-label': t('Map') }, cv, crowd, head, lost, card, cross);
  let W = 0, H = 0, cw = 0, ch = 0, s = 0, cx = 0, cz = 0, drawn = null, pts = [], sel = null, rem = 16, vx = 0, vz = 0, to = null, last = 0; // drawn: tuvaldeki çizimin ortası ve ölçeği
  const X = x => cw / 2 + (x - drawn.cx) * drawn.s, Y = z => ch / 2 + (z - drawn.cz) * drawn.s; // tuvaldeki yer
  const low = () => Math.min(W / (X1 - X0 + 24), H / (Z1 - Z0 + 24)), inside = (c, a, b, size) => { const k = Math.min(size / s * 0.42, (b - a) / 2); return clamp(c, a + k, b - k); };

  /** Kaydırma ve yakınlaşma: çizim yerinde durur, tuval oynatılır. Payı biterse ya da ölçek çok değişirse yeniden çizilir. */
  function move(settled) {
    s = clamp(s, low(), MOST); cx = inside(cx, X0, X1, W); cz = inside(cz, Z0, Z1, H); const k = drawn ? s / drawn.s : 0, dx = drawn ? (drawn.cx - cx) * s : 0, dy = drawn ? (drawn.cz - cz) * s : 0;
    const spare = Math.abs(dx) > (cw * k - W) / 2 || Math.abs(dy) > (ch * k - H) / 2; if (!drawn || spare || (settled && Math.abs(k - 1) > 0.002) || k > 2.2 || k < 0.6) return draw();
    cv.style.transform = `translate(${(W - cw * k) / 2 + dx}px,${(H - ch * k) / 2 + dy}px) scale(${k})`; const p = ctx.hud?.player; if (p) { const x = Math.abs(p.x - cx) * s, y = Math.abs(p.z - cz) * s, off = x > W / 2 || y > H / 2; if (lost.hidden === off) lost.hidden = !off; } friends(true);
  }
  /** Arkadaşların okları ve adları; harita ya da biri kıpırdadıysa çizilir. */
  function friends(moved) {
    const list = ctx.hud?.others || [], dots = ctx.hud?.dots || [], any = list.length + dots.length > 0, d = Math.min(3, devicePixelRatio || 1), k = rem / 16; if (crowd.hidden === any) crowd.hidden = !any; if (!any) return;
    let sum = 0.5; for (const q of list) sum += Math.round(q.x * s) + Math.round(q.z * s) * 1.37 + Math.round(q.yaw * 8) * 0.071; for (const q of dots) sum += Math.round(q.x * s) + Math.round(q.z * s) * 1.37; if (sum === crowded && !moved) return; crowded = sum;
    const w = Math.round(W * d), hh = Math.round(H * d); if (crowd.width !== w || crowd.height !== hh) { crowd.width = w; crowd.height = hh; crowd.style.width = W + 'px'; crowd.style.height = H + 'px'; } cg.setTransform(d, 0, 0, d, 0, 0); cg.clearRect(0, 0, W, H);
    cg.font = `700 ${(rem * 0.92).toFixed(1)}px "Sofia", "Arial Narrow", sans-serif`; cg.textBaseline = 'middle'; cg.lineJoin = 'round'; cg.lineWidth = rem * 0.28; cg.strokeStyle = HALO;
    for (const q of dots) { const x = W / 2 + (q.x - cx) * s, y = H / 2 + (q.z - cz) * s; if (x > -9 && y > -9 && x < W + 9 && y < H + 9) drawDot(cg, x, y, 3.6 * k); }
    const put = []; for (const q of list) { const x = W / 2 + (q.x - cx) * s, y = H / 2 + (q.z - cz) * s; drawMate(cg, x, y, 10 * k, Math.PI - q.yaw, q.color); if (put.some(([a, b]) => Math.abs(a - x) < 6 * rem && Math.abs(b - y) < rem)) continue; put.push([x, y]); cg.strokeText(q.name, x + 13 * k, y); cg.fillStyle = q.color; cg.fillText(q.name, x + 13 * k, y); } // sıkışıkta yalnız ok kalır, yaklaşınca adı çıkar
  }
  function zoomAt(x, y, k) { const wx = cx + (x - W / 2) / s, wz = cz + (y - H / 2) / s; s = clamp(s * k, low(), MOST); cx = wx - (x - W / 2) / s; cz = wz - (y - H / 2) / s; }
  function glide(x, z) { to = [x, z]; vx = vz = 0; }
  function resize() {
    W = el.clientWidth; H = el.clientHeight; if (!W) return; const d = Math.min(3, devicePixelRatio || 1); rem = parseFloat(getComputedStyle(document.documentElement).fontSize); cw = Math.round(W * (1 + 2 * EDGE)); ch = Math.round(H * (1 + 2 * EDGE));
    cv.width = Math.round(cw * d); cv.height = Math.round(ch * d); cv.style.width = cw + 'px'; cv.style.height = ch + 'px'; drawn = null;
  }

  // --- Çizim ---
  const taken = [], hits = (a, b, c, d) => taken.some(q => a < q[2] && c > q[0] && b < q[3] && d > q[1]), take = (x, y, r) => taken.push([x - r, y - r, x + r, y + r]);
  const over = q => { if (q.hidden) return; const r = q.getBoundingClientRect(), o = el.getBoundingClientRect(), a = (cw - W) / 2 - o.left, b = (ch - H) / 2 - o.top; taken.push([r.left + a - 4, r.top + b - 4, r.right + a + 4, r.bottom + b + 4]); };
  /** Adı işaretin çevresindeki ilk boş yere yazar; yer yoksa yazmaz. r: işaretin yarıçapı. gap: harf arası (mahalle adları). levha: hattın adı, koyu yatık levhada beyaz; 'sari' seçili olanınki. */
  function label(name, x, y, r, font, color, gap = 0, levha = '') {
    g.font = font; const size = parseFloat(/([\d.]+)px/.exec(font)[1]), w = g.measureText(name).width + gap * (name.length - 1), k = size * (levha ? 0.72 : 0.62); if (levha) r += size * 0.4;
    const at = r ? [[x + r + 4, y], [x - r - 4 - w, y], [x - w / 2, y + r + k + 2], [x - w / 2, y - r - k - 2]] : [0, -1.7, 1.7].map(f => [Math.abs(x - cw / 2) < W / 2 ? clamp(x - w / 2, (cw - W) / 2 + 8, (cw + W) / 2 - w - 8) : x - w / 2, y + f * size]); // ekranın kenarındaki mahallenin adı yarım kalmaz
    const free = at.find(([a, b]) => !hits(a - 3, b - k, a + w + 3, b + k)); if (!free) return false; let [a, b] = free; taken.push([a - 3, b - k, a + w + 3, b + k]);
    if (levha) { const e = size * 0.4, u = k * 0.24; g.beginPath(); g.moveTo(a - e + u, b - k); g.lineTo(a + w + e + u, b - k); g.lineTo(a + w + e - u, b + k); g.lineTo(a - e - u, b + k); g.closePath(); g.fillStyle = levha === 'sari' ? '#ffc629' : INK; g.fill(); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = levha === 'sari' ? INK : '#fff'; g.fillText(name, a, b + size * 0.06); return true; }
    g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = size * 0.3; g.strokeStyle = HALO; g.fillStyle = color; if (!gap) { g.strokeText(name, a, b); g.fillText(name, a, b); return true; }
    for (const c of name) { g.strokeText(c, a, b); a += g.measureText(c).width + gap; } a = free[0]; for (const c of name) { g.fillText(c, a, b); a += g.measureText(c).width + gap; } return true;
  }
  /** Hattın adı: başında, orası doluysa ya da ekranda değilse yolun üstünde boş bulunan ilk yerde. */
  function along(p, k, font) { const r = route(p.id), n = r.length / 2; for (const f of [0, 0.12, 0.24, 0.36, 0.5, 0.64, 0.78]) { const i = Math.floor(f * (n - 1)) * 2, x = X(r[i]), y = Y(r[i + 1]); if (Math.abs(x - cw / 2) < W / 2 - 20 && Math.abs(y - ch / 2) < H / 2 - 12 && label(t(p.name), x, y, 6 * k, font, INK, 0, 'ink')) return; } }
  /** Bu ölçekte görünen işaretler. Seçili olan hep görünür. */
  const shown = () => pts.filter(p => p === sel || p.kind === 'hat' || p.kind === 'durak' || s >= MARKS);
  function draw() {
    if (!W) return; const d = cv.width / cw, k = rem / 16, S = ctx.hud, me = S?.player, on = sel?.kind === 'hat' ? sel.id : null, list = shown(), font = (n, f = '"Sofia", "Arial Narrow", sans-serif') => `700 ${(rem * n).toFixed(1)}px ${f}`, big = font(1.2, '"Sofia Dar", sans-serif'), small = font(0.92);
    drawn = { cx, cz, s }; drawMap(g, { w: cw, h: ch, cx, cz, s }, d, { lines: pts.filter(p => p.kind === 'hat').map(p => p.id), on }); g.setTransform(d, 0, 0, d, 0, 0);
    taken.length = 0; for (const q of [head, card]) over(q); if (me) take(X(me.x), Y(me.z), 15 * k); for (const p of list) take(X(p.x), Y(p.z), (p.kind === 'hat' ? 5 : 8) * k);
    const put = (kind, p, o) => { g.save(); g.translate(X(p.x), Y(p.z)); g.scale(k, k); mark(g, kind, 0, 0, o); g.restore(); }, goal = S?.objective?.x != null && S.objective;
    for (const p of list) if (p !== sel && p.kind === 'hat') { g.beginPath(); g.rect(X(p.x) - 4.5 * k, Y(p.z) - 4.5 * k, 9 * k, 9 * k); g.lineWidth = 3.5 * k; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = INK; g.fill(); } else if (p !== sel) put(p.kind, p, p);
    if (sel) { if (sel.kind === 'hat') put('bayrak', sel, { on: true }); else if (sel.kind) put(sel.kind, sel, { on: true, done: sel.done }); } if (S?.marker && sel !== S.marker) put('bayrak', S.marker, { on: true }); if (goal) put('bayrak', goal, { on: true });
    if (S?.marker) label(t('Your flag'), X(S.marker.x), Y(S.marker.z), 13 * k, small, INK); if (sel?.name) label(t(sel.name), X(sel.x), Y(sel.z), 13 * k, big, INK, 0, 'sari'); if (goal && !list.some(p => Math.hypot(p.x - goal.x, p.z - goal.z) < 9)) label(goal.title, X(goal.x), Y(goal.z), 13 * k, small, INK);
    for (const p of list) if (p.kind === 'hat' && p !== sel) along(p, k, big); for (const a of areas()) label(a.name, X(a.x), Y(a.z), 0, small, '#53616d', rem * 0.1);
    if (s >= NAMES) for (const p of [...list].sort((a, b) => RANK[a.kind] - RANK[b.kind])) if (p.kind !== 'hat' && p !== sel) label(t(p.name), X(p.x), Y(p.z), 9 * k, small, INK);
    if (me) drawPlayer(g, X(me.x), Y(me.z), 13 * k, Math.PI - me.yaw); move();
  }
  /** Mahalle adları: aynı adın dairelerinden ortadaki. */
  let named = null; const areas = () => (named ||= [...(ctx.world?.zones || []).reduce((m, z) => m.set(z.name, [...(m.get(z.name) || []), z]), new Map())].map(([name, l]) => {
    const mx = l.reduce((a, z) => a + z.x, 0) / l.length, mz = l.reduce((a, z) => a + z.z, 0) / l.length, z = l.reduce((a, b) => (Math.hypot(b.x - mx, b.z - mz) < Math.hypot(a.x - mx, a.z - mz) ? b : a)); return { name: upper(t(name)), x: z.x, z: z.z };
  }));

  // --- Seçim: bir kart, bir düğme ---
  function pick(x, y) {
    const wx = cx + (x - W / 2) / s, wz = cz + (y - H / 2) / s, far = p => Math.hypot(p.x - wx, p.z - wz) * s, m = ctx.marker, me = ctx.hud?.player; let b = null, bd = 30; ctx.sfx('click');
    for (const p of shown()) { const d = far(p); if (d < bd) { bd = d; b = p; } } if (m && far(m) < bd) return select(m); if (me && far(me) < Math.min(bd, 22)) return select(me);
    if (!b) { bd = 14; for (const p of pts) if (p.kind === 'hat') { const r = route(p.id); for (let i = 0; i < r.length; i += 2) { const d = Math.hypot(r[i] - wx, r[i + 1] - wz) * s; if (d < bd) { bd = d; b = p; } } } }
    select(b);
  }
  const go = (label, fn) => ctx.btn('btn.yellow', label, () => ctx.ride(fn));
  /** İşaret: basılı tutulan yere konur, "Git" oraya götürür. */
  function drop(x, y) { const wx = cx + (x - W / 2) / s, wz = cz + (y - H / 2) / s; if (ctx.act('markAt', wx, wz) === false) return; ctx.buzz(20); if (ctx.hud) ctx.hud.marker = ctx.marker; select(ctx.marker); }
  function unmark() { ctx.act('clearMarker'); if (ctx.hud) ctx.hud.marker = null; select(null); }
  function select(p) {
    sel = p; card.hidden = !p; if (p) card.replaceChildren(...content(p).filter(Boolean)); cls(card, 'resimli', !!card.querySelector('.foto')); draw(); if (!p) return;
    const x = (p.x - cx) * s + W / 2, y = (p.z - cz) * s + H / 2, r = card.getBoundingClientRect(), o = el.getBoundingClientRect(), top = r.top - o.top; // kartın altında ya da kenarda kalan boş yere gelir; hattın kendisi aşağı uzadığı için kartın üstünde de duramaz
    if ((x > r.left - o.left - 30 && (y > top - 30 || card.classList.contains('resimli') && r.width < W * 0.6)) || x < 40 || x > W - 40 || y < 60 || y > H - 30) glide(p.x + (r.width < W * 0.6 ? r.width * 0.5 / s : 0), p.z + H * 0.1 / s);
  }
  function content(p) {
    const body = (name, ...l) => h('div', null, h('h3', null, name), l.filter(Boolean).map(s => (typeof s === 'string' ? h('p', null, s) : s))), d = p.data, start = id => () => ctx.act('startMission', id);
    if (p === ctx.marker) return [body(t('Your flag')), ctx.btn('btn', t('Remove'), unmark), go(t('Go there'), () => ctx.act('gotoMarker'))]; if (p === ctx.hud?.player) return [body(t('You are here')), ctx.btn('btn', t('Plant a flag'), () => { ctx.act('setMarker'); if (ctx.hud) ctx.hud.marker = ctx.marker; select(ctx.marker); })];
    if (p.kind === 'hat') { const l = (ctx.missions?.lines || []).find(q => q.id === p.id), b = best(ctx, p.id); return [photo(p.id), body(t(p.name), olculer([[t('Drop'), num(l?.drop ?? 0), t('m')], [t('Length'), num(lineLength(p.id)), t('m')]]), b == null ? t('First time: {money}', { money: coins(linePay(0, 0, 0).money) }) : h('p.rekor', null, l?.item.medal ? coin(l.item.medal, true) : null, time(b))), go(t('To the top'), () => ctx.act('lift', p.id))]; }
    if (p.kind === 'meydan') { const id = missionId(ctx, 'zone', p.id), b = best(ctx, id); return [hasPhoto('m_' + p.id) && photo('m_' + p.id), body(t(p.name), t('Most points in 60 seconds'), b == null ? t('First time: {money}', { money: coins(ZONE_PAY.money[1]) }) : h('p.rekor', null, p.medal ? coin(p.medal, true) : null, num(b))), go(t('Go there'), start(id))]; }
    if (p.kind === 'mil') { const b = best(ctx, p.id), m = t('{m} m', { m: num(b || 0) }); return [hasPhoto(p.id) && photo(p.id), body(t(p.name), t('Ride it on the back wheel'), b == null ? t('First time: {money}', { money: coins(ZONE_PAY.money[1]) }) : h('p.rekor', null, p.medal ? coin(p.medal, true) : null, m)), go(t('Go there'), start(p.id))]; }
    if (p.kind === 'gecis') return [body(t(p.name), t(d.desc), p.done ? t('Landed') : t('First time: {money}', { money: coins(transferBase(d)) })), go(t('Go there'), () => ctx.act('gotoTransfer', missionId(ctx, 'transfer', p.id)))];
    if (p.kind === 'durak') return [body(t(p.name), t('Shuttle stop')), go(t('Go there'), () => ctx.act('travel', p.id))]; if (p.kind === 'koli') return [body(t(p.name), t('Take the parcels to the doors')), go(t('Go there'), start(p.id))];
    return [body(t(p.name)), ctx.btn('btn.yellow', t('Go in'), () => ctx.open(p.id))];
  }

  // --- Parmak, fare, tuş ---
  const ptr = new Map(); let moved = 0, pinch = 0, hold = 0, when = 0;
  const at = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId); const [x, y] = at(e); ptr.set(e.pointerId, { x, y }); moved = ptr.size === 1 ? 0 : 99; pinch = 0; to = null; vx = vz = 0; cross.hidden = true; clearTimeout(hold); // iki parmak hiçbir zaman dokunuş sayılmaz
    if (ptr.size === 1) hold = setTimeout(() => { if (ptr.size === 1 && moved < TAP) { moved = 99; drop(x, y); } }, HOLD);
  });
  cv.addEventListener('pointermove', e => {
    const p = ptr.get(e.pointerId); if (!p) return; const [x, y] = at(e), dx = x - p.x, dy = y - p.y, n = ptr.size, now = performance.now(); p.x = x; p.y = y; moved += Math.abs(dx) + Math.abs(dy); if (moved < TAP) return; clearTimeout(hold);
    cx -= dx / s / n; cz -= dy / s / n; const dt = Math.max(8, now - when) / 1000; when = now; vx = vx * 0.6 - dx / s / dt * 0.4; vz = vz * 0.6 - dy / s / dt * 0.4;
    if (n === 2) { vx = vz = 0; const [a, b] = [...ptr.values()], l = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, l / pinch); pinch = l; } move();
  });
  const up = e => { if (!ptr.delete(e.pointerId)) return; pinch = 0; clearTimeout(hold); if (e.type === 'pointerup' && moved < TAP) return pick(...at(e)); if (performance.now() - when > 60) vx = vz = 0; if (!ptr.size) move(!vx && !vz); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(...at(e), Math.exp(-clamp(e.deltaY, -160, 160) * 0.0022)); move(true); }, { passive: false });
  cv.addEventListener('keydown', e => { const k = { '+': 1.4, '=': 1.4, '-': 1 / 1.4 }[e.key]; if (k) { zoomAt(W / 2, H / 2, k); move(true); } else if (e.key === 'Enter') pick(W / 2, H / 2); else return; cross.hidden = false; });

  return {
    el, resize() { resize(); draw(); },
    /** o: seçili açılacak yer { id, x, z }. */
    open(o) {
      resize(); if (!W) return; pts = places(ctx); sel = null; card.hidden = lost.hidden = cross.hidden = true; to = null; vx = vz = 0; const me = ctx.hud?.player;
      s = clamp(W / 500, 1.35, 2.6); const p = o?.x != null ? o : me || { x: 0, z: 0 }, q = o?.id && pts.find(k => k.id === o.id); cx = p.x; cz = p.z; if (q) select(q); else move();
    },
    arrow(dx, dy) { if (document.activeElement !== cv) return false; cross.hidden = false; to = null; cx += dx * 60 / s; cz += dy * 60 / s; move(); return true; },
    esc() { if (!sel) return false; select(null); return true; },
    /** Parmak kalkınca süzülür, seçilen yere kayar. Duran haritada iş yoktur. */
    update() {
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; friends(); if (to) { const k = 1 - Math.exp(-dt * 13); cx += (to[0] - cx) * k; cz += (to[1] - cz) * k; const near = Math.hypot(to[0] - cx, to[1] - cz) * s < 0.6; if (near) to = null; return move(near); }
      if (ptr.size || !vx && !vz) return; cx += vx * dt; cz += vz * dt; const k = Math.exp(-dt * 5); vx *= k; vz *= k; if (Math.hypot(vx, vz) * s < 14) vx = vz = 0; move(!vx);
    },
  };
}
