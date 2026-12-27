import { clamp } from '../core/math.js';
import { heights, route } from './pafta.js';
import { h, shower } from './dom.js';

const W = 152, H = 22, STEPS = 13, X0 = 7, Y0 = 8.5, DROP = 9.5; // çizim alanı (svg birimi), basamak sayısı, çizginin başı ve boyu
const NEAR = 4; // parça: en yakın yer bir önceki yerin çevresinde aranır, kendi üstünden geçen hatta uç atlamaz

/**
 * Yarışta hattın neresinde olunduğu: hattın kendi inişi basamak basamak çizilir, geçilen yer beyaz, oyuncu sarı uçtur.
 * Yarış başlayınca bir kez çizilir; sonra yalnız uç bir birim ilerleyince iki değer yazılır, arama bellek harcamaz.
 */
export function createTrack(ctx) {
  const el = h('div.hat', { hidden: true, 'aria-hidden': 'true' }), show = shower(el); let id = '', R = null, sum = null, i = 0, was = -1, done = null, tip = null; const ys = new Float32Array(STEPS), run = new Float32Array(STEPS + 1);
  function build(k) {
    id = k; R = route(k); const Y = heights(k); if (!R || !Y) { R = null; return; }
    const n = R.length / 2, top = Y[0], low = Math.min(...Y), w = (W - 2 * X0) / STEPS; sum = new Float32Array(n); for (let j = 1; j < n; j++) sum[j] = sum[j - 1] + Math.hypot(R[j * 2] - R[j * 2 - 2], R[j * 2 + 1] - R[j * 2 - 1]);
    let d = ''; for (let j = 0; j < STEPS; j++) { ys[j] = Y0 + DROP * (top - Y[Math.round((j + 0.5) / STEPS * (Y.length - 1))]) / (top - low || 1); run[j + 1] = run[j] + w + (j ? Math.abs(ys[j] - ys[j - 1]) : 0); d += (j ? 'V' + ys[j].toFixed(1) : `M${X0} ${ys[0].toFixed(1)}`) + 'H' + (X0 + (j + 1) * w).toFixed(1); }
    const all = Math.ceil(run[STEPS]); el.innerHTML = `<svg viewBox="0 0 ${W} ${H}"><path class="yol" d="${d}"/><path class="gecti" d="${d}" stroke-dasharray="${all} ${all}" stroke-dashoffset="${all}"/><path class="uc" d="M-5.5-8.5h11L0 0z"/></svg>`;
    [, done, tip] = el.firstChild.children; done._all = all; i = 0; was = -1;
  }
  return {
    el,
    update(s) {
      const a = ctx.missions?.active, on = !!a && a.kind === 'race' && s.objective?.time != null; if (on && a.id !== id) build(a.id); if (!on) { id = ''; return show(false); } show(!!R); if (!R) return;
      const p = s.player, n = sum.length; let b = 1e9, k = i, at = 0;
      for (let j = Math.max(0, i - NEAR), e = Math.min(n - 1, i + NEAR); j < e; j++) {
        const x = R[j * 2], z = R[j * 2 + 1], dx = R[j * 2 + 2] - x, dz = R[j * 2 + 3] - z, f = clamp(((p.x - x) * dx + (p.z - z) * dz) / (dx * dx + dz * dz || 1), 0, 1), q = (x + dx * f - p.x) ** 2 + (z + dz * f - p.z) ** 2;
        if (q < b) { b = q; k = j; at = sum[j] + (sum[j + 1] - sum[j]) * f; }
      }
      i = k;
      const x = Math.round(at / sum[n - 1] * (W - 2 * X0)); if (x === was) return; was = x; const w = (W - 2 * X0) / STEPS, j = Math.min(STEPS - 1, Math.floor(x / w)), len = run[j] + (j ? Math.abs(ys[j] - ys[j - 1]) : 0) + x - j * w;
      done.style.strokeDashoffset = done._all - len; tip.style.transform = `translate(${X0 + x}px,${ys[j] - 1.5}px)`;
    },
  };
}
