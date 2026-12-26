import { clamp, sat } from '../core/math.js';

/**
 * Yanındaki sürücülerin sesi (yarıştaki rakip ya da birlikte sürülen arkadaş): en yakın iki kişinin lastiği ve cırcırı, sağdan ya da soldan. Arkadan gelen de duyulur: yaklaştığı sesten anlaşılır.
 * list: game/others.js'in listesi, kişi başına { d: uzaklık (m), r.track.view: yeri, hızı }.
 */
const FAR = 17; // m: bundan uzaktaki duyulmaz
export function createCompany(M) {
  const { ctx } = M, ear = () => { const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain(); pan.connect(M.bus.ride); const L = (n, o) => { const l = M.loop(n, 'ride', o); l.out.disconnect(); l.out.connect(pan); return l; }; return { pan, tire: L('stone.a', { type: 'lowpass', f: 2600 }), hub: L('ratchet', { type: 'highpass', f: 1500, q: 0.6 }), who: null, g: 0 }; };
  let ears = null;
  return {
    update(dt, list, camera, on) {
      if (!list?.length) { if (ears) for (const e of ears) if (e.g) { e.g = 0; e.tire.set(0, 1, 0, 0.1); e.hub.set(0, 1, 0, 0.1); } return; } ears ||= [ear(), ear()]; const m = camera.matrixWorld.elements; let a = null, b = null;
      if (on) for (const q of list) { const v = q.r?.track.view; if (!v || v.hidden || q.d > FAR || v.mode !== 'ride') continue; if (!a || q.d < a.d) { b = a; a = q; } else if (!b || q.d < b.d) b = q; }
      if (ears[0].who === b && b || ears[1].who === a && a) { const c = a; a = b; b = c; } // aynı kişi aynı kulakta kalsın
      ears.forEach((e, i) => {
        const q = i ? b : a; e.who = q; if (!q) { if (e.g) { e.g = 0; e.tire.set(0, 1, 2600, 0.12); e.hub.set(0, 1, 0, 0.12); } return; }
        const v = q.r.track.view, sp = Math.hypot(v.vx, v.vz), near = sat(1 - q.d / FAR), dx = v.x - m[12], dy = v.y - m[13], dz = v.z - m[14], d = Math.hypot(dx, dy, dz) || 1, g = e.g = near * near * sat(q.r.track.shown); e.pan.pan?.setTargetAtTime(clamp((dx * m[0] + dy * m[1] + dz * m[2]) / d * 1.1, -0.9, 0.9), ctx.currentTime, 0.06);
        e.tire.set(v.air ? 0 : g * 0.42 * sat(sp / 9), clamp(sp / 7, 0.4, 1.9), 900 + sp * 260, 0.06); e.hub.set(!v.pedal && sp > 0.5 ? g * (v.air ? 0.2 : 0.13) : 0, clamp(sp / 24, 0.05, 1), 0, 0.05);
      });
    },
  };
}
