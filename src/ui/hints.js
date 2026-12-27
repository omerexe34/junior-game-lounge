import { t } from '../i18n/index.js';
import { h } from './dom.js';

/** Ekranın köşesinden uzanan başparmak; ucu (30, 4)'te. */
const THUMB = `<svg viewBox="0 0 60 150" aria-hidden="true"><path d="M13 152C13 104 8 86 9 64c.4-13 3-22 3-34C12 12 20 4 30 4s18 8 18 26c0 12 3.5 21 3.5 36 0 21-3.5 38-1.5 86z" fill="#e2b28a" stroke="#14202b" stroke-width="2.6"/>`
  + `<path d="M20.5 27C20.5 14 25 11 30 11s9.5 3 9.5 16c0 7-3 9.5-9.5 9.5s-9.5-2.5-9.5-9.5z" fill="#f8e6d8" stroke="#14202b80" stroke-width="1.6"/><path d="M18 64c6 3 18 3 24 0M21 70c5 2 13 2 18 0" fill="none" stroke="#14202b70" stroke-width="2" stroke-linecap="round"/></svg>`;

/**
 * İlk sürüşün sessiz dersleri. Ne zaman gösterileceğine game/lessons.js karar verir (s.lesson: 'pedal' | 'steer' | 'hop' | 'trick' | 'teker' | 'stoppie' | null); burada parmağın
 * yapacağı şey yazısız çizilir (yalnız çifte çekişin kısa bir sözü vardır) ve oyuncu onu ilk kez gerçekten yapınca haber verilir: bus 'lesson' { id, done }.
 */
export function createHints(ctx) {
  const el = h('div.ghost', { 'aria-hidden': 'true', hidden: true }, h('u'), h('span', null, h('i', { svg: THUMB })), h('b')), word = el.lastChild, did = new Set(); let L = null, now = null;
  const tell = id => ctx.bus.emit('lesson', { id, done: true }), done = id => { if (!did.has(id)) { did.add(id); tell(id); } };
  ctx.bus.on('jump', e => { if (!e.auto) done('hop'); }); // yardımın kendi zıplaması sayılmaz

  function put() {
    if (!L || !now) return; const A = L.arrows, own = id => L.sets.ride.find(q => q.id === id), p = now === 'stoppie' ? A ? { x: L.mid, y: A[0].y - 20, r: A[0].r } : L.stick : now === 'pedal' ? A?.[2] || own('pedal') || L.stick : now !== 'steer' ? own(now === 'teker' ? 'teker' : 'jump') : A ? { x: L.mid, y: A[0].y, r: A[0].r } : L.stick;
    el.style.cssText = `left:${Math.round(p.x)}px;top:${Math.round(p.y)}px;--r:${p.r}px;--d:${A ? Math.round((A[1].x - A[0].x) / 2) : 30}px;--a:${p.x < L.w / 2 ? 34 : -34}deg`; // parmak kendi köşesinden gelir
  }
  return {
    el,
    /** L: padLayout sonucu. */
    place(l) { L = l; put(); },
    /** Her kare, dokunmatik olmasa da: dersi klavyeyle yapan da geçer. */
    update(s) {
      const id = s.lesson || null, I = ctx.input?.state;
      if (id !== now) { now = id; el.hidden = !id || id === 'steer' && L?.tilt; /* eğerek dönende parmağın işi yok */ if (id) { el.dataset.id = id; word.textContent = id === 'stoppie' ? t('Pull back twice and hold') : ''; put(); if (did.has(id)) tell(id); } }
      if (!I || s.mode !== 'ride') return; if (Math.abs(I.steer) > 0.3) done('steer'); if (I.trick && s.airborne) done('trick');
    },
    /** Ayarlardan istenince dersler baştan ('ders:' anahtarları game/lessons.js'indir). */
    reset() { did.clear(); const D = ctx.store.data.done; for (const k in D) if (k.startsWith('ders:')) delete D[k]; ctx.store.touch(); },
  };
}
