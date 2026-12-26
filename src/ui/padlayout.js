import { clamp } from '../core/math.js';

/**
 * Dokunmatik kumandanın yerleşimi: saf hesap, DOM'a dokunmaz. Oyun, parmak takibi ve ayarlardaki önizleme aynı sonucu kullanır.
 * Ölçüler CSS pikseli. Yerler köşeye göre verilir: [kenardan, alttan, yarıçap, kenar]; kenar 'x' / 'y' o yanda ekranın bitimine
 * kadar basılabildiğini söyler. hand 'sol' olunca her şey aynalanır.
 * 'basit'te ekran iki yarımdır: bir yarının her yeri çubuk (parmağın indiği yerde belirir), öbür yarının her yeri aynı tek eylemdir;
 * disk o eylemin yalnız resmidir. Tek istisna yanındaki tek teker diskidir: ona basan parmak onundur. 'klasik'te parmak, üstüne bastığı düğmenindir.
 */
export const REACH = 62;    // çubukta tam kırma mesafesi: 45'te birkaç milimetrelik oynama savuruyordu
export const MARGIN = 14;   // düğme çevresindeki görünmez pay
export const TOP = 56;      // üstteki bu şerit göstergelerin ve duraklat düğmesinindir: oraya değen parmak zıplatmaz

const STICK = [112, 104, 46], KNOB = 20; // el rahat dururken başparmağın değdiği yer
const ARROWS = { outer: [64, 72, 46], inner: [168, 72, 46] }, PEDAL = [116, 158, 36]; // pedal: okların üstünde, aynı başparmak iter
const DISC = [92, 88, 42, 'xy'], TEKER = [186, 58, 36, 'y'], TEKER2 = [240, 112, 34, '']; // tek teker diski aynı başparmağın yayında, zıpla diskine kayarak geçilecek kadar yakın; havada da yerindedir
const PADS = {
  basit: { ride: { jump: DISC, teker: TEKER }, air: { jump: DISC, teker: TEKER }, walk: { jump: DISC, mount: [198, 56, 37, 'y'] }, crash: { jump: DISC } },
  klasik: {
    ride: { pedal: [70, 70, 52, 'xy'], brake: [178, 60, 40, 'y'], jump: [142, 164, 44, ''], teker: TEKER2 },
    air: { tailwhip: [61, 61, 41, 'xy'], barspin: [153, 67, 41, 'y'], superman: [67, 153, 41, 'x'], tabletop: [159, 159, 41, ''], teker: TEKER2 },
    walk: { pedal: [70, 70, 52, 'xy'], mount: [178, 60, 40, 'y'], jump: [142, 164, 44, ''] },
    crash: { jump: [70, 70, 52, 'xy'] },
  },
};
/** Dik ekranda yan yana sığmaz: tek teker diski öbürlerinin üstüne çıkar. */
const TALL = { basit: [92, 180, 36, 'x'], klasik: [142, 252, 38, ''] };
function padsOf({ w, h, controls = 'basit' }) { const id = PADS[controls] ? controls : 'basit', P = PADS[id]; return w >= h ? P : { ...P, ride: { ...P.ride, teker: TALL[id] }, air: { ...P.air, teker: TALL[id] } }; }
const NONE = { l: 0, r: 0, t: 0, b: 0 };
const far = (list, i) => Math.max(...list.map(p => p[i] + p[2]));

/** Ayardaki boy, ekrana sığan en büyük boyla sınırlanır: düğmeler üst üste ya da üst şeride binmez. */
export function padScale({ w, h, safe = NONE, controls = 'basit', steerBy = 'cubuk', scale = 1 }) {
  const all = Object.values(padsOf({ w, h, controls })).flatMap(s => Object.values(s)), steer = steerBy === 'tus' ? [STICK, ...Object.values(ARROWS), PEDAL] : [STICK];
  const across = far(all, 0) + far(steer, 0), up = Math.max(far(all, 1), far(steer, 1));
  return clamp(scale, 0.6, Math.max(0.6, Math.min((w - safe.l - safe.r - 12) / across, (h - safe.b - (h < 480 ? TOP + safe.t : h * 0.4)) / up)));
}

export function padLayout(o) {
  const { w, h, safe = NONE, controls = 'basit', steerBy = 'cubuk', hand = 'sag', pedal = 'elle' } = o, k = padScale(o), right = hand !== 'sol', halves = controls !== 'klasik';
  const put = ([x, y, r], onRight) => ({ x: Math.round(onRight ? w - safe.r - x * k : safe.l + x * k), y: Math.round(h - safe.b - y * k), r: Math.round(r * k) });
  const sets = {}; let inner = 0;
  for (const [mode, set] of Object.entries(padsOf(o))) {
    sets[mode] = Object.entries(set).map(([id, p]) => ({ id, ...put(p, right), edge: p[3] }));
    for (const p of Object.values(set)) inner = Math.max(inner, (p[0] + p[2]) * k + MARGIN);
  }
  const stick = { ...put(STICK, !right), knob: Math.round(KNOB * k) };
  let arrows = null, mid = 0;
  if (steerBy === 'tus') { // aynalanınca da soldaki düğme sola çevirir
    const a = { ...put(ARROWS.outer, !right), edge: 'xy' }, b = { ...put(ARROWS.inner, !right), edge: 'y' }, [l, r] = right ? [a, b] : [b, a];
    arrows = [{ id: 'left', ...l }, { id: 'right', ...r }]; mid = (l.x + r.x) / 2; if (halves && pedal !== 'oto') arrows.push({ id: 'pedal', ...put(PEDAL, !right), edge: '' });
  }
  const wide = halves ? w / 2 : Math.min(w * 0.46, w - inner - (right ? safe.r : safe.l)), y0 = halves || h < 480 ? safe.t + TOP : h * 0.42;
  const steer = arrows || [stick], end = l => Math.max(...l.map(p => p.x + p.r)), start = l => Math.min(...l.map(p => p.x - p.r));
  const between = acts => (right ? [end(steer), start(acts)] : [end(acts), start(steer)]); // iki başparmak arasında boş kalan aralık
  return {
    w, h, safe, k, right, halves, reach: REACH * k, sets, stick, arrows, mid, gap: between([...sets.ride, ...sets.air]), gapWalk: between(sets.walk),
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
