import { h } from './dom.js';
import { drawMap, drawPlayer, mark, X0, X1, Z0, Z1 } from './pafta.js';

const EDGE = 26; // px: işaretler kenara bu kadar yaklaşabilir

/** Basılı haritadan kesilmiş parça: molada oyuncunun çevresi, görevlerde bir bölge. Açılınca bir kez çizilir. */
export function createPiece() {
  const el = h('canvas.parca', { 'aria-hidden': 'true' }), g = el.getContext('2d'); let v = null, M = [];
  return {
    el,
    /**
     * o: { cx, cz, s } ya da { box: [x0, z0, x1, z1] } (kutu sığdırılır); marks: [{ x, z, kind, on, done }]; lines, on: çizilecek hatlar; me: oyuncu { x, z, yaw }
     */
    draw(o) {
      const w = el.clientWidth, k = el.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (!w || !k) return; el.width = Math.round(w * d); el.height = Math.round(k * d);
      let { cx, cz, s } = o; if (o.box) { const [a, b, c, e] = o.box; cx = (a + c) / 2; cz = (b + e) / 2; s = Math.min(3.2, (w - EDGE * 2) / Math.max(1, c - a), (k - EDGE * 2) / Math.max(1, e - b)); }
      const fit = (c, lo, hi, half) => (hi - lo < 2 * half ? (lo + hi) / 2 : Math.min(hi - half, Math.max(lo + half, c))); cx = fit(cx, X0, X1, w / 2 / s); cz = fit(cz, Z0, Z1, k / 2 / s); // paftanın dışı görünmesin
      v = { w, h: k, cx, cz, s }; M = o.marks || []; drawMap(g, v, d, o); g.setTransform(d, 0, 0, d, 0, 0);
      for (const top of [false, true]) for (const m of M) if (!!m.on === top) { const [x, y] = at(m); mark(g, m.kind, x, y, m); }
      if (o.me) { const [x, y] = at(o.me); drawPlayer(g, x, y, 12, Math.PI - o.me.yaw); }
    },
    /** Dokunulan yere en yakın işaret. */
    pick(e) { const r = el.getBoundingClientRect(); let best = null, bd = 34; for (const m of M) { const [x, y] = at(m), d = Math.hypot(x - e.clientX + r.left, y - e.clientY + r.top); if (d < bd) { bd = d; best = m; } } return best; },
  };
  function at(p) { return [(p.x - v.cx) * v.s + v.w / 2, (p.z - v.cz) * v.s + v.h / 2]; }
}
