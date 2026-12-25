import { h } from './dom.js';

const INK = '#14202b', LIME = '#fbf7ee';
/** Alttan uzanan başparmak; ucu (24, 6)'da. */
const THUMB = `<svg viewBox="0 0 48 60" aria-hidden="true"><path d="M8 62V22a16 17 0 0 1 32 0v40" fill="${LIME}" stroke="${INK}" stroke-width="3"/>`
  + `<path d="M16 21a8 9 0 0 1 16 0v5c0 3-16 3-16 0z" fill="#e7c9ae" stroke="${INK}" stroke-width="2"/></svg>`;

/**
 * İlk sürüşün sessiz dersleri. Ne zaman gösterileceğine görevler karar verir (s.lesson: 'steer' | 'hop' | 'trick' | null); burada parmağın
 * yapacağı şey yazısız çizilir ve oyuncu onu ilk kez gerçekten yapınca haber verilir: bus 'lesson' { id, done }.
 */
export function createHints(ctx) {
  const el = h('div.ghost', { 'aria-hidden': 'true', hidden: true }, h('u'), h('span', { svg: THUMB })), did = new Set(); let L = null, now = null;
  const tell = id => ctx.bus.emit('lesson', { id, done: true }), done = id => { if (!did.has(id)) { did.add(id); tell(id); } };
  ctx.bus.on('jump', e => { if (!e.auto) done('hop'); }); // yardımın kendi zıplaması sayılmaz

  function put() {
    if (!L || !now) return; const A = L.arrows, p = now !== 'steer' ? L.sets.ride.find(q => q.id === 'jump') : A ? { x: L.mid, y: A[0].y, r: A[0].r } : L.stick;
    el.style.cssText = `left:${Math.round(p.x)}px;top:${Math.round(p.y)}px;--r:${p.r}px;--d:${A ? Math.round((A[1].x - A[0].x) / 2) : 30}px`;
  }
  return {
    el,
    /** L: padLayout sonucu. */
    place(l) { L = l; put(); },
    /** Her kare, dokunmatik olmasa da: dersi klavyeyle yapan da geçer. */
    update(s) {
      const id = s.lesson || null, I = ctx.input?.state;
      if (id !== now) { now = id; el.hidden = !id; if (id) { el.dataset.id = id; put(); if (did.has(id)) tell(id); } }
      if (!I || s.mode !== 'ride') return; if (Math.abs(I.steer) > 0.3) done('steer'); if (I.trick && s.airborne) done('trick');
    },
    /** Ayarlardan istenince dersler baştan ('ders:' anahtarları game/lessons.js'indir). */
    reset() { did.clear(); const D = ctx.store.data.done; for (const k in D) if (k.startsWith('ders:')) delete D[k]; ctx.store.touch(); },
  };
}
