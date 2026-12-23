import { clamp } from '../core/math.js';

/**
 * Dokunmatik düğmelerin yeri: saf hesap, DOM'a dokunmaz. Oyun, parmak takibi ve ayarlardaki önizleme aynı sonucu kullanır.
 * Ölçüler CSS pikseli. Düğmeler köşeye göre verilir: [kenardan, alttan, yarıçap, kenar]; kenar 'x' / 'y' o yanda
 * ekranın bitimine kadar basılabildiğini söyler. hand 'sol' olunca her şey aynalanır.
 */
export const REACH = 45;    // çubukta tam kırma mesafesi
export const MARGIN = 14;   // düğme çevresindeki görünmez pay
const TOP = 104, DIAL = 128; // yatay telefonda üst göstergelere ayrılan yükseklik; DIAL: hız levhasının durduğu sol yanda

const STICK = [98, 96, 56], KNOB = 26;
const ARROWS = { outer: [64, 72, 46], inner: [168, 72, 46] };
const PADS = {
  basit: {
    ride: { jump: [80, 78, 50, 'xy'], brake: [180, 52, 36, 'y'] },
    air: { trick: [80, 80, 60, 'xy'] },
    walk: { jump: [80, 78, 50, 'xy'], mount: [180, 52, 36, 'y'] },
    crash: { jump: [80, 78, 50, 'xy'] },
  },
  klasik: {
    ride: { pedal: [70, 70, 52, 'xy'], brake: [178, 60, 40, 'y'], jump: [142, 164, 44, ''] },
    air: { tailwhip: [61, 61, 41, 'xy'], barspin: [153, 67, 41, 'y'], superman: [67, 153, 41, 'x'], tabletop: [159, 159, 41, ''] },
    walk: { pedal: [70, 70, 52, 'xy'], mount: [178, 60, 40, 'y'], jump: [142, 164, 44, ''] },
    crash: { jump: [70, 70, 52, 'xy'] },
  },
};
const NONE = { l: 0, r: 0, t: 0, b: 0 };
const far = (list, i) => Math.max(...list.map(p => p[i] + p[2]));

/** Ayardaki boy, ekrana sığan en büyük boyla sınırlanır: düğmeler üst üste ya da göstergelerin üstüne binmez. */
export function padScale({ w, h, safe = NONE, controls = 'basit', steerBy = 'cubuk', scale = 1, hand = 'sag' }) {
  const all = Object.values(PADS[controls] || PADS.basit).flatMap(s => Object.values(s));
  const steer = steerBy === 'tus' ? [STICK, ...Object.values(ARROWS)] : [STICK];
  const across = far(all, 0) + far(steer, 0), up = Math.max(far(all, 1), STICK[1] + STICK[2]);
  return clamp(scale, 0.6, Math.max(0.6, Math.min((w - safe.l - safe.r - 12) / across, (h - safe.b - (h < 480 ? (hand === 'sol' && controls === 'klasik' ? DIAL : TOP) : h * 0.4)) / up)));
}

export function padLayout(o) {
  const { w, h, safe = NONE, controls = 'basit', steerBy = 'cubuk', hand = 'sag' } = o, k = padScale(o), right = hand !== 'sol';
  const put = ([x, y, r], onRight) => ({ x: Math.round(onRight ? w - safe.r - x * k : safe.l + x * k), y: Math.round(h - safe.b - y * k), r: Math.round(r * k) });
  const sets = {}; let inner = 0;
  for (const [mode, set] of Object.entries(PADS[controls] || PADS.basit)) {
    sets[mode] = Object.entries(set).map(([id, p]) => ({ id, ...put(p, right), edge: p[3] }));
    for (const p of Object.values(set)) inner = Math.max(inner, (p[0] + p[2]) * k + MARGIN);
  }
  const stick = { ...put(STICK, !right), knob: Math.round(KNOB * k) };
  let arrows = null, mid = 0;
  if (steerBy === 'tus') { // aynalanınca da soldaki düğme sola çevirir
    const a = { ...put(ARROWS.outer, !right), edge: 'xy' }, b = { ...put(ARROWS.inner, !right), edge: 'y' }, [l, r] = right ? [a, b] : [b, a];
    arrows = [{ id: 'left', ...l }, { id: 'right', ...r }]; mid = (l.x + r.x) / 2;
  }
  const wide = Math.min(w * 0.46, w - inner - (right ? safe.r : safe.l)), y0 = h < 480 ? Math.min(TOP + 6, stick.y - stick.r) : h * 0.42;
  const steer = arrows || [stick], acts = Object.values(sets).flat(), end = l => Math.max(...l.map(p => p.x + p.r)), start = l => Math.min(...l.map(p => p.x - p.r));
  return {
    w, h, safe, k, right, reach: REACH * k, sets, stick, arrows, mid,
    gap: right ? [end(steer), start(acts)] : [end(acts), start(steer)], // iki başparmak arasında boş kalan aralık
    zone: right ? { x0: 0, x1: wide, y0, y1: h } : { x0: w - wide, x1: w, y0, y1: h },
  };
}

/** (x,y)'nin bastığı düğme ya da null. Ekranın kenarına bakan yanda kenara kadar, öbür yanlarda margin kadar pay vardır. */
export function hitPad(list, x, y, right, margin = MARGIN) {
  let best = null, bd = margin;
  for (let i = 0; i < list.length; i++) {
    const p = list[i]; let dx = x - p.x, dy = y - p.y;
    if (p.edge.includes('x') && (right ? dx > 0 : dx < 0)) dx = 0;
    if (p.edge.includes('y') && dy > 0) dy = 0;
    const d = Math.hypot(dx, dy) - p.r; if (d < bd) { bd = d; best = p; }
  }
  return best;
}
