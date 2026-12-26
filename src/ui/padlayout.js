import { clamp } from '../core/math.js';

/**
 * Dokunmatik kumandanın yerleşimi: saf hesap, DOM'a dokunmaz. Oyun, parmak takibi ve ayarlardaki önizleme aynı sonucu kullanır.
 * Ölçüler CSS pikseli. Yerler köşeye göre verilir: [kenardan, alttan, yarıçap, kenar]; kenar 'x' / 'y' o yanda ekranın bitimine
 * kadar basılabildiğini söyler. hand 'sol' olunca her şey aynalanır.
 * 'basit'te ekran iki yarımdır: bir yarının her yeri çubuk (parmağın indiği yerde belirir), öbür yarının her yeri aynı tek eylemdir;
 * büyük disk o eylemin yalnız resmidir. Öbür diskler (fren, tek teker, havadaki hareketler) üstüne basan parmağındır. 'klasik'te her düğme öyledir.
 * own: oyuncunun kendi yerleri (readOwn). Kesir olarak saklanır; ekran değişince yeniden sığdırılır ve hiçbir disk ötekinin üstüne düşmez.
 */
export const REACH = 62;    // çubukta tam kırma mesafesi: 45'te birkaç milimetrelik oynama savuruyordu
export const MARGIN = 14;   // düğme çevresindeki görünmez pay
export const TOP = 56;      // üstteki bu şerit göstergelerin ve duraklat düğmesinindir: oraya değen parmak zıplatmaz
export const EYE = 0.42;    // ekranın üstten bu payı bakışındır: oraya inen parmak kamerayı çevirir (diskin üstü disktir, havada zıpla yarısı harekettir)

const STICK = [112, 104, 46], KNOB = 20; // el rahat dururken başparmağın değdiği yer
const ARROWS = { outer: [64, 72, 46], inner: [168, 72, 46] }, PEDAL = [116, 158, 36]; // pedal: okların üstünde, aynı başparmak iter
const DISC = [92, 88, 44, 'xy'], TEKER = [188, 58, 36, 'y'], BRAKE = [80, 188, 32, 'x'], WHIP = [178, 152, 32, ''], TEKER2 = [240, 112, 34, '']; // tek teker diski aynı başparmağın yayında, zıpla diskine kayarak geçilecek kadar yakın; havada da yerindedir. Frenin yerine havada Superman gelir (yukarı kaydırmanın hareketi), boş kalan köşeye Tailwhip
const PADS = {
  basit: { ride: { jump: DISC, teker: TEKER, brake: BRAKE }, air: { jump: DISC, teker: TEKER, superman: BRAKE, tailwhip: WHIP }, walk: { jump: DISC, mount: [198, 56, 37, 'y'] }, crash: { jump: DISC } },
  klasik: {
    ride: { pedal: [70, 70, 52, 'xy'], brake: [178, 60, 40, 'y'], jump: [142, 164, 44, ''], teker: TEKER2 },
    air: { tailwhip: [61, 61, 41, 'xy'], barspin: [153, 67, 41, 'y'], superman: [67, 153, 41, 'x'], tabletop: [159, 159, 41, ''], teker: TEKER2 },
    walk: { pedal: [70, 70, 52, 'xy'], mount: [178, 60, 40, 'y'], jump: [142, 164, 44, ''] },
    crash: { jump: [70, 70, 52, 'xy'] },
  },
};
/** Dik ekranda yan yana sığmaz: tek teker diski öbürlerinin üstüne çıkar, fren onun yerine iner. */
const TALL = { basit: [92, 180, 36, 'x'], klasik: [142, 252, 38, ''] }, LOW = [172, 62, 30, 'y'], SIDE = [176, 152, 30, ''];
function padsOf({ w, h, controls = 'basit' }) {
  const id = PADS[controls] ? controls : 'basit', P = PADS[id]; if (w >= h) return P;
  const teker = TALL[id]; return id === 'basit' ? { ...P, ride: { jump: DISC, teker, brake: LOW }, air: { jump: DISC, teker, superman: SIDE, tailwhip: LOW } } : { ...P, ride: { ...P.ride, teker }, air: { ...P.air, teker } };
}
const NONE = { l: 0, r: 0, t: 0, b: 0 };
const far = (list, i) => Math.max(...list.map(p => p[i] + p[2]));

/** Oyuncunun yerleri: { basit: { jump: [x, y, boy] }, klasik: {…} }. x: diskin kendi kenarından, y: alttan, güvenli ekranın kesri; boy: 1 olağan. Bozuk yazı boş sayılır. */
export const SIZE = [0.7, 1.6];
export function readOwn(text) {
  const out = {}; let raw; try { raw = JSON.parse(text || '{}'); } catch { return out; }
  for (const kind in PADS) for (const id in raw?.[kind] || {}) { const q = raw[kind][id]; if (Array.isArray(q) && q.length === 3 && q.every(Number.isFinite)) (out[kind] ||= {})[id] = [clamp(q[0], 0, 1), clamp(q[1], 0, 1), clamp(q[2], ...SIZE)]; }
  return out;
}
const AIR = 8; // px: elle konan iki disk arasında kalan en az boşluk
/** p'nin box içinde ve list'teki disklerden ayrı duran en yakın yeri. Sığacak yer yoksa kutunun içinde kalır. */
export function freeSpot(p, list, box, air = AIR) {
  const fit = (x, y) => [clamp(x, box.x0 + p.r, Math.max(box.x0 + p.r, box.x1 - p.r)), clamp(y, box.y0 + p.r, Math.max(box.y0 + p.r, box.y1 - p.r))], ok = ([x, y]) => list.every(q => Math.hypot(q.x - x, q.y - y) >= q.r + p.r + air), at = fit(p.x, p.y);
  if (ok(at)) return at; for (let d = 3; d < 900; d += 4) { let best = null, bd = 1e9; for (let a = 0; a < 48; a++) { const c = fit(p.x + Math.cos(a / 48 * Math.PI * 2) * d, p.y + Math.sin(a / 48 * Math.PI * 2) * d), l = Math.hypot(c[0] - p.x, c[1] - p.y); if (l < bd && ok(c)) { bd = l; best = c; } } if (best) return best; }
  return at;
}

/** Ayardaki boy, ekrana sığan en büyük boyla sınırlanır: düğmeler üst üste ya da üst şeride binmez. */
export function padScale({ w, h, safe = NONE, controls = 'basit', steerBy = 'cubuk', scale = 1 }) {
  const all = Object.values(padsOf({ w, h, controls })).flatMap(s => Object.values(s)), steer = steerBy === 'tus' ? [STICK, ...Object.values(ARROWS), PEDAL] : [STICK];
  const across = far(all, 0) + far(steer, 0), up = Math.max(far(all, 1), far(steer, 1));
  return clamp(scale, 0.6, Math.max(0.6, Math.min((w - safe.l - safe.r - 12) / across, (h - safe.b - (h < 480 ? TOP + safe.t : h * 0.4)) / up)));
}

export function padLayout(o) {
  const { w, h, safe = NONE, controls = 'basit', steerBy = 'cubuk', hand = 'sag', pedal = 'elle', own = {}, strength = 1 } = o, k = padScale(o), right = hand !== 'sol', halves = controls !== 'klasik';
  const mine = own[halves ? 'basit' : 'klasik'] || {}, moved = Object.keys(mine).length > 0, W = w - safe.l - safe.r, H = h - safe.t - safe.b, box = { x0: safe.l + 2, x1: w - safe.r - 2, y0: h < 480 ? safe.t + TOP : h * 0.4, y1: h - safe.b - 2 };
  /** Diskin yeri: oyuncu taşıdıysa onunki. onRight: hangi kenardan ölçülür. */
  const put = (id, [x, y, r, edge = ''], onRight) => {
    const q = mine[id] || (id === 'superman' && mine.brake); if (!q) return { id, x: Math.round(onRight ? w - safe.r - x * k : safe.l + x * k), y: Math.round(h - safe.b - y * k), r: Math.max(22, Math.round(r * k)), edge, side: onRight };
    const R = Math.max(24, Math.round(r * k * q[2])), px = q[0] * W, py = q[1] * H; return { id, x: Math.round(onRight ? w - safe.r - px : safe.l + px), y: Math.round(h - safe.b - py), r: R, edge: (px < R + 26 ? 'x' : '') + (py < R + 26 ? 'y' : ''), side: onRight };
  };
  /** Elle konmuş düzende sıra ile: her disk öncekilerden ayrılır. */
  const settle = list => { if (moved) for (let i = 0; i < list.length; i++) { const p = list[i], [x, y] = freeSpot(p, list.slice(0, i), box); p.x = Math.round(x); p.y = Math.round(y); } return list; };
  const stick = { ...put('stick', STICK, !right), knob: Math.round(KNOB * k) };
  let arrows = null, mid = 0;
  if (steerBy === 'tus') { // aynalanınca da soldaki düğme sola çevirir
    const [l, r] = right ? [ARROWS.outer, ARROWS.inner] : [ARROWS.inner, ARROWS.outer]; arrows = [put('left', [l[0], l[1], l[2], l === ARROWS.outer ? 'xy' : 'y'], !right), put('right', [r[0], r[1], r[2], r === ARROWS.outer ? 'xy' : 'y'], !right)];
    if (halves && pedal !== 'oto') arrows.push(put('pedal', PEDAL, !right)); settle(arrows); mid = (arrows[0].x + arrows[1].x) / 2;
  } else settle([stick]);
  const steer = arrows || [stick], sets = {}; let inner = 0;
  for (const [mode, set] of Object.entries(padsOf(o))) {
    const base = mode === 'walk' ? [stick] : steer; sets[mode] = settle([...base, ...Object.entries(set).map(([id, p]) => put(id, p, right))]).slice(base.length);
    for (const p of Object.values(set)) inner = Math.max(inner, (p[0] + p[2]) * k + MARGIN);
  }
  const wide = halves ? w / 2 : Math.min(w * 0.46, w - inner - (right ? safe.r : safe.l)), y0 = halves || h < 480 ? safe.t + TOP : h * 0.42;
  /** İki başparmak arasında boş kalan aralık: alttaki yazılar ve düğmeler buraya sığar. */
  const between = acts => { let a = safe.l, b = w - safe.r; for (const p of [...steer, ...acts]) if (p.y + p.r > h - safe.b - 150) { if (p.x < w / 2) a = Math.max(a, p.x + p.r); else b = Math.min(b, p.x - p.r); } return b - a < 150 ? [w / 2 - 75, w / 2 + 75] : [a, b]; };
  return {
    w, h, safe, k, right, halves, tilt: steerBy === 'egim', strength, box, reach: REACH * k / strength, sets, stick, arrows, mid, gap: between([...sets.ride, ...sets.air]), gapWalk: between(sets.walk),
    /** Bakış alanının alt sınırı: zıpla yanında ve yön yanında (oyuncunun yukarı taşıdığı çubuğa pay bırakır). */ eye: Math.round(h * EYE), eyeOwn: Math.round(Math.min(h * EYE, ...steer.map(p => p.y - p.r - 16))),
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
