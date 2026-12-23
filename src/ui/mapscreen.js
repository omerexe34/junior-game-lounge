import { clamp } from '../core/math.js';
import { h, icon, add, tl, dist, clock, num, upper } from './dom.js';
import { transferBase } from '../game/missions-econ.js';
import { drawBlip, drawPlayer } from './minimap.js';
import { mapPoints, best, raceMedal, zoneMedal, MEDAL_NAME, activeId, missionId } from './worldinfo.js';

const FILTERS = [['transfer', 'Transfer'], ['race', 'Yarış'], ['score', 'Puan'], ['shuttle', 'Servis']];
const R = { transfer: 9, score: 12, race: 13, shuttle: 13, shop: 14, garage: 14, cafe: 13 };

/** Tam ekran harita: sürükle, tekerle/iki parmakla yakınlaş, işarete dokun, boşa dokununca hedef koy. */
export function createMapScreen(ctx) {
  const cv = h('canvas.bigmap', { tabindex: 0, 'data-focus': true, role: 'application',
    'aria-label': 'Harita. Yön tuşları kaydırır, artı eksi yakınlaştırır, Enter ortadaki işareti seçer.' }), g = cv.getContext('2d');
  const card = h('div.mapcard', { hidden: true, 'aria-live': 'polite' }), hidden = new Set();
  const chips = FILTERS.map(([t, n]) => {
    const b = ctx.btn('chip.' + t, '', () => { hidden.has(t) ? hidden.delete(t) : hidden.add(t); chipText(); dirty = true; });
    b._t2 = t; b._n = n; return b;
  });
  const zoomBtn = (ic, label, fn) => ctx.btn('round', icon(ic), fn, { 'aria-label': label });
  const zoomBtns = h('div.zoombtns', null,
    zoomBtn('plus', 'Yakınlaştır', () => zoomAt(W / 2, H / 2, 1.5)), zoomBtn('minus', 'Uzaklaştır', () => zoomAt(W / 2, H / 2, 1 / 1.5)),
    zoomBtn('bike', 'Beni ortala', () => { center(ctx.hud.player); dirty = true; }));
  const back = ctx.btn('round', icon('back'), () => ctx.back(), { 'aria-label': 'Geri', title: 'Geri (Esc)' });
  const head = h('header.maphead', null, back, h('h2', null, 'Harita'), h('div.chips', null, chips));
  const el = h('section.screen.mapscreen', { role: 'dialog', 'aria-label': 'Harita' }, cv, head, zoomBtns, card);
  let W = 0, H = 0, scale = 1, cx = 0, cz = 0, dirty = true, pts = [], sel = null, keyMode = false, first = true, late = false, lastP = 0;

  const sx = x => W / 2 + (x - cx) * scale, sy = z => H / 2 + (z - cz) * scale;
  const minScale = () => { const m = ctx.map; return Math.min(W / (m.x1 - m.x0), H / (m.z1 - m.z0)); };
  function limit() {
    const m = ctx.map; if (!m) return; scale = clamp(scale, minScale(), 6); cx = inside(cx, m.x0, m.x1, W); cz = inside(cz, m.z0, m.z1, H); dirty = true;
  }
  /** Harita kenarı ekranın ortasına kadar gelmesin; az bir pay kalsın ki kenardaki yer kartın altından çıkabilsin. */
  function inside(c, a, b, size) { const k = Math.min(size / scale * 0.3, (b - a) / 2); return clamp(c, a + k, b - k); }
  function center(p) { if (p) { cx = p.x; cz = p.z; } limit(); }
  /** Harita açılırken iğneler yakınlaştırma düğmelerinin altında kalmasın: birkaç parmak eni içinde en az iğne örten duruşu seçer. */
  function settle() {
    const [x0, y0, x1, y1] = boxOf(zoomBtns), a = cx, b = cz; let low = 1e9, at = [a, b];
    for (const dx of [0, 20, -20, 40, -40, 60, -60]) for (const dy of [0, 24, -24, 48]) {
      cx = a + dx / scale; cz = b + dy / scale; limit(); let n = (Math.abs(dx) + Math.abs(dy)) / 1000;
      for (const p of pts) { const x = sx(p.x), y = sy(p.z); if (x > x0 - 9 && x < x1 + 9 && y > y0 - 9 && y < y1 + 9) n++; } if (n < low) { low = n; at = [cx, cz]; }
    }
    [cx, cz] = at; limit();
  }
  function zoomAt(x, y, k) {
    const wx = cx + (x - W / 2) / scale, wz = cz + (y - H / 2) / scale, s0 = scale; scale *= k; limit();
    if (scale !== s0) { cx = wx - (x - W / 2) / scale; cz = wz - (y - H / 2) / scale; } limit();
  }
  function chipText() {
    for (const b of chips) {
      const l = pts.filter(p => p.type === b._t2), d = l.filter(p => p.done).length;
      b.replaceChildren(icon({ transfer: 'transfer', race: 'race', score: 'star', shuttle: 'bus' }[b._t2]), h('span', null, b._n),
        b._t2 === 'shuttle' ? '' : h('small', null, `${d}/${l.length}`));
      b.setAttribute('aria-pressed', !hidden.has(b._t2));
    }
  }
  function resize() {
    W = cv.clientWidth; H = cv.clientHeight; if (!W) return; const d = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(W * d); cv.height = Math.round(H * d); g.setTransform(d, 0, 0, d, 0, 0); if (ctx.map) limit(); dirty = true;
  }

  // --- Çizim ---
  function label(t, x, y) {
    g.font = '700 13px "Asap Condensed", "Arial Narrow", sans-serif';
    const w = g.measureText(t).width + 16, x0 = Math.round(x - w / 2), y0 = Math.round(y - 11);
    g.fillStyle = '#1747a6'; g.beginPath(); g.roundRect(x0, y0, w, 22, 4); g.fill(); g.lineWidth = 1.3; g.strokeStyle = '#fff'; g.beginPath();
    g.roundRect(x0 + 2.5, y0 + 2.5, w - 5, 17, 2.5); g.stroke();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x0 + w / 2, y0 + 11.8);
  }
  function draw() {
    dirty = false; const m = ctx.map; g.fillStyle = '#e3d7bd'; g.fillRect(0, 0, W, H);
    if (m?.canvas) {
      // Basılı pafta: kâğıt üstünde krem pay ve mavi çerçeve
      const x = sx(m.x0), y = sy(m.z0), w = (m.x1 - m.x0) * scale, d = (m.z1 - m.z0) * scale; g.fillStyle = '#1747a6';
      g.fillRect(x - 11, y - 11, w + 22, d + 22); g.fillStyle = '#fbf7ee'; g.fillRect(x - 8, y - 8, w + 16, d + 16);
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(m.canvas, x, y, w, d);
    }
    const k = clamp(0.62 + scale * 0.22, 0.7, 1.15);
    boxes.length = 0; for (const q of [head, zoomBtns, card]) if (!q.hidden) boxes.push(boxOf(q)); // düğmelerin ve kartın altına ad yazılmaz
    for (const p of pts) if (!hidden.has(p.type)) { const x = sx(p.x), y = sy(p.z); boxes.push([x - 10, y - 10, x + 10, y + 10]); }
    if (scale > 0.55) districts();
    for (const p of pts) {
      if (hidden.has(p.type) || p === sel) continue; drawBlip(g, p.type, sx(p.x), sy(p.z), (R[p.type] || 11) * k, p.done && p.type === 'transfer');
      if (p.done) tick(sx(p.x), sy(p.z), k);
    }
    if (scale > 1.9) names();
    const s = ctx.hud; if (s?.objective?.x != null) drawBlip(g, 'objective', sx(s.objective.x), sy(s.objective.z), 13);
    if (s?.marker) drawBlip(g, 'marker', sx(s.marker.x), sy(s.marker.z), 13);
    if (sel) {
      g.beginPath(); g.arc(sx(sel.x), sy(sel.z), 25, 0, 7); g.lineWidth = 5; g.strokeStyle = '#ffc629'; g.stroke();
      drawBlip(g, sel.type, sx(sel.x), sy(sel.z), 16);
    }
    if (s?.player) drawPlayer(g, sx(s.player.x), sy(s.player.z), 12, Math.PI - s.player.yaw);
    if (keyMode) {
      g.strokeStyle = '#14202b'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(W / 2 - 14, H / 2); g.lineTo(W / 2 + 14, H / 2); g.moveTo(W / 2, H / 2 - 14);
      g.lineTo(W / 2, H / 2 + 14); g.stroke();
    }
  }
  const boxOf = q => [q.offsetLeft, q.offsetTop, q.offsetLeft + q.offsetWidth, q.offsetTop + q.offsetHeight];
  const free = (x0, y0, x1, y1) => !boxes.some(b => x0 < b[2] && x1 > b[0] && y0 < b[3] && y1 > b[1]);
  /** Mahalle tabelaları: her ad bir kez, iğnelerin arasındaki ilk boş yere. */
  let areas = null; const SHIFT = [0, -24, 24, -42, 42];
  function districts() {
    if (!areas) {
      const by = new Map(); for (const z of ctx.world?.zones || []) { if (!by.has(z.name)) by.set(z.name, []); by.get(z.name).push(z); }
      areas = [...by].map(([name, l]) => {
        const mx = l.reduce((a, z) => a + z.x, 0) / l.length, mz = l.reduce((a, z) => a + z.z, 0) / l.length,
          z = l.reduce((a, b) => Math.hypot(b.x - mx, b.z - mz) < Math.hypot(a.x - mx, a.z - mz) ? b : a);
        return { name: upper(name), x: z.x, z: z.z };
      });
    }
    g.font = '700 13px "Asap Condensed", "Arial Narrow", sans-serif';
    for (const a of areas) {
      const x = sx(a.x), w = g.measureText(a.name).width / 2 + 9;
      for (const d of SHIFT) {
        const y = sy(a.z) + d; if (free(x - w, y - 12, x + w, y + 12)) { boxes.push([x - w, y - 12, x + w, y + 12]); label(a.name, x, y); break; }
      }
    }
  }
  /** Nokta adları; üst üste binecek olanlar atlanır, yakınlaştıkça açılır. */
  const boxes = [];
  function names() {
    g.font = '700 14px "Asap Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'top'; g.lineWidth = 4; g.lineJoin = 'round';
    for (const p of pts) {
      if (hidden.has(p.type) || p === sel) continue; const x = sx(p.x), y = sy(p.z) + 15, w = g.measureText(p.name).width / 2;
      if (x < -80 || x > W + 80 || y < 0 || y > H) continue;
      if (!free(x - w, y, x + w, y + 15)) continue; boxes.push([x - w - 3, y, x + w + 3, y + 15]);
      g.strokeStyle = '#fbf7ee'; g.strokeText(p.name, x, y); g.fillStyle = '#14202b'; g.fillText(p.name, x, y);
    }
  }
  function tick(x, y, k) {
    x += 7 * k; y -= 7 * k; g.beginPath(); g.arc(x, y, 5.5 * k, 0, 7); g.fillStyle = '#ffc629'; g.fill(); g.lineWidth = 2 * k; g.strokeStyle = '#14202b';
    g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 2.4 * k, y); g.lineTo(x - 0.5 * k, y + 2 * k); g.lineTo(x + 2.6 * k, y - 1.8 * k); g.stroke();
  }

  // --- Seçim ---
  function pick(x, y) {
    let b = null, bd = ctx.touch ? 30 : 22;
    for (const p of pts) {
      if (hidden.has(p.type)) continue; const d = Math.hypot(sx(p.x) - x, sy(p.z) - y) - (p.type === 'shuttle' ? 3 : 0); if (d < bd) { bd = d; b = p; }
    }
    const m = ctx.hud?.marker; ctx.sfx('click');
    if (m && Math.hypot(sx(m.x) - x, sy(m.z) - y) < bd) {
      select(null); fill('flag', 'İşaretin', 'Sürerken yönünü üstte görürsün.', markerButtons()); return;
    }
    if (b) select(b); else if (sel) select(null); else setWaypoint({ x: cx + (x - W / 2) / scale, z: cz + (y - H / 2) / scale, title: 'İşaretin' });
  }
  const goThere = () => ctx.leave(() => { ctx.waypoint = null; ctx.act('gotoMarker'); ctx.act('resume'); });
  const markerButtons = () => [ctx.btn('btn', 'Kaldır', () => setWaypoint(null)), ctx.btn('btn.yellow', 'Oraya geç', goThere)];
  /** İşaret hem yön hedefi hem de geri dönüş noktasıdır. */
  function setWaypoint(w) {
    if (w && ctx.act('markAt', w.x, w.z, w.y) === false) { select(null); return fill('flag', 'Burası deniz', 'İşareti karaya koy.', []); }
    ctx.waypoint = w; if (!w) ctx.act('clearMarker'); if (ctx.hud) ctx.hud.marker = w; select(null); if (!w) return;
    const own = w.title === 'İşaretin';
    fill('flag', own ? 'İşaret kondu' : w.title, (own ? '' : 'İşaret kondu. ') + 'Sürerken yönünü üstte görürsün.', markerButtons()); reveal(w);
  }
  /** Seçilen yer kartın altında kaldıysa haritayı kaydırır: kartın sağında yer varsa oraya, yoksa üstüne. */
  function reveal(p) {
    const [a, b, c, d] = boxOf(card), x0 = a - 32, y0 = b - 32, x1 = c + 32, y1 = d + 32, x = sx(p.x), y = sy(p.z);
    if (x < x0 || x > x1 || y < y0 || y > y1) return;
    if (W - x1 > 160) cx = p.x - ((x1 + W - 70) / 2 - W / 2) / scale; else cz = p.z - (Math.max(90, (y0 + 70) / 2) - H / 2) / scale; limit();
  }
  function select(p) {
    sel = p; dirty = true; card.hidden = !p; if (!p) return;
    const me = ctx.hud?.player, d = p.data, far = me ? dist(Math.hypot(p.x - me.x, p.z - me.z)) + ' uzakta' : '';
    const mid = missionId(ctx, { score: 'zone', cafe: 'delivery' }[p.type] || p.type, p.id), b = best(ctx, mid), on = activeId(ctx) === mid;
    const medal = m => (m ? ', ' + MEDAL_NAME[m].toLocaleLowerCase('tr-TR') : ''), leave = (k, id) => ctx.leave(() => { ctx.act(k, id); ctx.act('resume'); });
    const go = ctx.btn('btn', 'İşaretle', () => setWaypoint({ x: p.x, y: p.y, z: p.z, title: p.name }));
    const start = (t = 'Başla') => ctx.btn('btn.yellow', on ? 'Sürüyor' : t, () => leave('startMission', mid), { disabled: on });
    if (p.type === 'transfer') {
      fill('transfer', p.name, d.desc, [go, start('Hedef yap')], [p.done ? 'Yapıldı' : 'Ödül ' + tl(transferBase(d)), 'Zorluk ' + d.difficulty + '/5', far]);
    } else if (p.type === 'race') {
      fill('race', p.name, d.desc, [go, start()], [b != null ? `En iyi ${clock(b)}${medal(raceMedal(d, b))}` : 'Altın ' + clock(d.times.gold), far]);
    } else if (p.type === 'score') {
      fill('star', p.name, d.desc || 'Süre bitmeden alanda en çok puanı topla.', [go, start()],
        [b != null ? `En iyi ${num(b)}${medal(zoneMedal(d, b))}` : 'Altın ' + num(d.target.gold), far]);
    } else if (p.type === 'shuttle') {
      fill('bus', p.name, 'Servis bisikletinle seni bu durağa bırakır.', [ctx.btn('btn.yellow', 'Buraya git', () => leave('travel', p.id))], [far]);
    } else if (p.type === 'cafe') fill('simit', p.name, d.desc, [go, start()], [far]);
    else fill(p.type, p.name, p.type === 'shop' ? 'Bisiklet, fren, kask, göğüslük, kıyafet.' : 'Donanımını değiştir.', [go], [far]);
    reveal(p);
  }
  function fill(ic, title, desc, buttons, facts = []) {
    card.hidden = false;
    card.replaceChildren(h('div.cardtop', null, icon(ic), h('h3', null, title)), desc ? h('p', null, desc) : '',
      add(h('div.facts'), facts.filter(Boolean).map(f => h('span', null, f))), h('div.pair', null, buttons));
  }

  // --- Sürükleme ve iki parmak ---
  const ptr = new Map(); let moved = 0, pinch = 0;
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    moved = ptr.size === 1 ? 0 : 99; pinch = 0; keyMode = false; // iki parmak hiçbir zaman dokunuş sayılmaz
  });
  cv.addEventListener('pointermove', e => {
    const p = ptr.get(e.pointerId); if (!p) return; const dx = e.offsetX - p.x, dy = e.offsetY - p.y; p.x = e.offsetX; p.y = e.offsetY;
    moved += Math.abs(dx) + Math.abs(dy);
    if (moved < (e.pointerType === 'mouse' ? 4 : 9)) return; const n = ptr.size; cx -= dx / scale / n; cz -= dy / scale / n;
    if (n === 2) {
      const [a, b] = [...ptr.values()], l = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, l / pinch); pinch = l;
    }
    limit();
  });
  const up = e => {
    if (!ptr.delete(e.pointerId)) return; pinch = 0; if (e.type === 'pointerup' && moved < (e.pointerType === 'mouse' ? 4 : 9)) pick(e.offsetX, e.offsetY);
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.offsetX, e.offsetY, Math.exp(-clamp(e.deltaY, -160, 160) * 0.0022)); }, { passive: false });
  cv.addEventListener('keydown', e => {
    const k = { '+': 1.4, '=': 1.4, '-': 1 / 1.4 }[e.key];
    if (k) { zoomAt(W / 2, H / 2, k); keyMode = true; } else if (e.key === 'Enter') { keyMode = true; pick(W / 2, H / 2); }
    dirty = true;
  });

  return {
    el, resize() { resize(); if (W) draw(); },
    open(focus) {
      resize(); pts = mapPoints(ctx); chipText(); const p = focus?.x != null ? focus : ctx.hud?.player;
      if (first && ctx.map) { first = false; scale = Math.max(minScale(), clamp(Math.min(W, H) / 210, 2, 3.6)); }
      if (focus?.x != null) scale = Math.max(scale, 2.4);
      center(p); if (focus?.x == null) settle(); select(focus?.id ? pts.find(q => q.id === focus.id) || null : null);
      if (W) draw(); // boyu yeni verilen tuval boştur: 30 karede bir sonraki kareye dek düz renk görünmesin
    },
    arrow(dx, dy) { if (document.activeElement !== cv) return false; keyMode = true; cx += dx * 60 / scale; cz += dy * 60 / scale; limit(); return true; },
    esc() { if (sel) { select(null); return true; } return false; },
    update(s) {
      const k = s?.player ? s.player.x + s.player.z * 3 + s.player.yaw : 0; if (k !== lastP) { lastP = k; dirty = true; }
      const wait = !!ctx.map?.busy; if (dirty || wait || late) draw(); late = wait; // resim geç geldiyse bir kez daha çizilir
    },
  };
}
