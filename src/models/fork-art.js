/**
 * Çatal bacağının baskısı: her markanın kendi düzeni, kendi yazı tipi. Bacağın önden dışa ve arkaya dönen yüzü açılmış şerit olarak atlasa yatar (livery.js ROW.fork): x bacak boyunca aşağı, y yay boyunca arkaya.
 * Ölçüler metredir: t dingil hizasından yukarı, s bacağın ön çizgisinden dışa doğru yay (çeyrek tur yaklaşık 0.040). Yazı iki yanda da yukarıdan aşağıya okunur.
 * Baskı yalnız paketin 'lowers' malzemesine düşer; bacağın iç yüzü, köprü ve ayak 'leg'dir, orada baskı yoktur (tools/models/jf/catal.py).
 */
import { GLYPH } from './logos.js';
import { MARK } from './marks.js';
import { WORD } from './part-marks.js';

/** İri köşeli rakamlar (yazı tipinden değil, elle): boy 200, en 138. */
const RAKAM = {
  3: 'M10 -200L112 -200L138 -174L138 -114L124 -100L138 -86L138 -26L112 0L26 0L0 -26L0 -62L48 -62L48 -44L90 -44L90 -78L42 -78L42 -122L90 -122L90 -156L48 -156L48 -138L0 -138L0 -190Z',
  4: 'M0 -200L48 -200L48 -112L90 -112L90 -200L138 -200L138 0L90 0L90 -68L18 -68L0 -86Z',
  6: 'M26 -200L112 -200L138 -174L138 -138L110 -138L98 -156L48 -156L48 -124L112 -124L138 -98L138 -26L112 0L26 0L0 -26L0 -174ZM48 -80L48 -44L90 -44L90 -80Z',
  8: 'M26 -200L112 -200L138 -174L138 -116L124 -100L138 -84L138 -26L112 0L26 0L0 -26L0 -84L14 -100L0 -116L0 -174ZM48 -156L48 -122L90 -122L90 -156ZM48 -78L48 -44L90 -44L90 -78Z',
};
/** İki satırlık beyaz künye kutusu: t üst kenarı, b yay üstünde ortası. */
const kutu = (L, t, b) => { L.bar(t - 0.044, t, b - 0.0180, b + 0.0180); for (const [k, y] of [['ROK', t - 0.0210], ['KO', t - 0.0415]]) { const e = L.left ? 1 : -1, q = 0.0180 / CAP, n = glyphs(k), a = 0.0310 / n.w; L.ink(k, '#000', 0, a * e, q, 0, T1 - y, b - e * 0.0155 - L.s0); } };
const T0 = -0.012, T1 = 0.372, WRAP = [-0.006, 0.064], INK = 0.366, CAP = 200, clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

/** Atlasın hangi yarısı: köşenin yanı (x) burada seçer; boya kodu çatal şeridinde yüzün baktığı yana bakmaz (lite-model.js, model-material.js STRIP): yazı bacağın önünde de tam görünür, iç yüzde aynalanmaz.
 * Köşe -> [u, v]. o: ölçü seti, R: baskının yattığı bacak yarıçapı, x0, y0, w, h: şeridin atlastaki yeri (piksel), W, H: atlas. */
export const legUv = (o, R, [x0, y0, w, h], W, H) => (x, y, z) => {
  const [a, b] = o.fork.wrap || WRAP, dy = y - o.S0[0], dz = z - o.S0[1], t = dy * o.up[0] + dz * o.up[1] - (o.fork.usd ? o.a2c - o.fork.usd : 0), f = dy * o.fwd[0] + dz * o.fwd[1] - o.legZ, s = Math.atan2(Math.abs(x) - o.legX, f) * R;
  return [(x < 0 ? 0.5 : 0) + (x0 + 4 + clamp((T1 - t) / (T1 - T0), 0, 1) * (w - 8)) / W, 1 - (y0 + 1.5 + clamp((s - a) / (b - a), 0, 1) * (h - 3)) / H];
};

/** Şeridin en üstündeki mürekkepli köşe: bacağa basılmayan yazı ağları rengini oradan alır. */
export const inkUv = ([x0, y0, w, h], W, H) => [(x0 + 4 + ((T1 - INK) / 2 / (T1 - T0)) * (w - 8)) / W, 1 - (y0 + h / 2) / H];

const PATHS = new Map(), P2 = d => { let p = PATHS.get(d); if (!p) PATHS.set(d, p = new Path2D(d)); return p; };
/** Yazı ya da amblem: hazır çizim (part-marks.js, marks.js), yoksa harf harf. -> { w, list: [[yol, x]] } */
function glyphs(k) { const l = WORD[k] || MARK[k]; if (l) return { w: l[0], list: [[l[1], 0]] }; let x = 0; const list = []; for (const c of String(k).toUpperCase()) { if (c === ' ') { x += CAP * 0.42; continue; } const g = GLYPH[c]; if (g) { list.push([g[1], x]); x += g[0] + CAP * 0.06; } } return { w: x, list }; }

/** Tek bacağın çizim yüzeyi. ch: '#0f0' yazı rengi, '#f00' ikinci renk. */
/** r: bacak yarıçapı; s = r * 1.57 tam dış yandır. */
class Leg {
  constructor(g, left, r, s0) { this.g = g; this.left = left; this.r = r; this.s0 = s0; }
  ink(k, ch, ...m) { const g = this.g; g.save(); g.transform(...m); g.fillStyle = ch; if (this.fat) { g.strokeStyle = ch; g.lineWidth = this.fat; g.lineJoin = 'round'; for (const [d, dx] of glyphs(k).list) { g.translate(dx, 0); g.stroke(P2(d)); g.translate(-dx, 0); } } if (this.edge) { g.strokeStyle = '#f00'; g.lineWidth = this.edge * 2 * CAP / 0.038; g.lineJoin = 'round'; for (const [d, dx] of glyphs(k).list) { g.translate(dx, 0); g.stroke(P2(d)); g.translate(-dx, 0); } } if (ch === '#000') g.globalCompositeOperation = 'source-over'; /* atlas toplamalı boyanır: oyma harf üstüne yazar */ for (const [d, dx] of glyphs(k).list) { g.translate(dx, 0); g.fill(P2(d)); g.translate(-dx, 0); } g.restore(); }
  /** Bacak boyunca aşağı okunan yazı: t üst ucu, s ortası, h harf boyu; len verilirse o boya sığar (sx en-boy oranı değişir). -> alt ucu */
  down(k, t, s, h, { len = 0, sx = 1, ch = '#0f0' } = {}) { const q = h / CAP, w = glyphs(k).w * q, a = (len ? len / w : sx) * q, e = this.left ? -1 : 1; this.ink(k, ch, a, 0, 0, q * e, T1 - t, s + e * h / 2 - this.s0); return t - w * a / q; }
  /** Bacakta dik duran amblem ya da rakam: t alt kenarı, s ortası. mirror: iki bacakta da öne bakar. */
  up(k, t, s, h, { mirror = false, ch = '#0f0' } = {}) { const q = h / CAP, w = glyphs(k).w * q, e = mirror || !this.left ? -1 : 1; this.ink(k, ch, 0, q * e, q, 0, T1 - t, s - e * w / 2 - this.s0); }
  /** Bacağın önünde dik duran iri rakam, içinden iki eğik çizgi geçer: t alt kenarı, s ortası, h boyu, w eni. */
  digit(k, t, s, h, w, ch = '#0f0') {
    const g = this.g, e = this.left ? 1 : -1, y = h / 200, x = w / 138; g.save(); g.transform(0, x * e, y, 0, T1 - t, s - e * w / 2 - this.s0); g.fillStyle = ch; g.fill(P2(RAKAM[k])); g.globalCompositeOperation = 'source-over'; g.strokeStyle = '#000'; g.lineWidth = 7;
    for (const [a, b, c, d] of [[58, -210, 148, -82], [-8, -76, 60, 10]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); } g.restore();
  }
  /** Üstü öne bakan marka: sağ bacakta aşağı, solda yukarı okunur. t: üst ucu, len: boyu, s: ortası, h: harf boyu. */
  along(k, t, len, s, h, ch = '#0f0') { const w = glyphs(k).w, a = len / w, q = h / CAP, l = this.left; this.ink(k, ch, l ? -a : a, 0, 0, q, T1 - t + (l ? len : 0), s + h / 2 - this.s0); }
  /** Kavisli kuşak: [[t, s]] kapalı yol, köşeleri yuvarlanır. */
  sweep(P, ch = '#0f0') { const g = this.g, q = ([t, s]) => [T1 - t, s - this.s0], m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; g.fillStyle = ch; g.beginPath(); g.moveTo(...q(P[0])); for (let i = 1; i < P.length - 1; i++) g.quadraticCurveTo(...q(P[i]), ...m(q(P[i]), q(P[i + 1]))); g.closePath(); g.fill(); }
  /** Dörtgen; k: alt kenarın öne kayması. */
  bar(t0, t1, s0, s1, { ch = '#0f0', k = 0 } = {}) { const g = this.g, S0 = this.s0; g.fillStyle = ch; g.beginPath(); g.moveTo(T1 - t1, s0 - S0); g.lineTo(T1 - t1, s1 - S0); g.lineTo(T1 - t0 + k, s1 - S0); g.lineTo(T1 - t0, s0 - S0); g.closePath(); g.fill(); }
}

/** Marka -> düzen. up: kemerin yanındaki işaretlerin kayması (küçük tekerde bacak kısalır), w: { model, line: serinin adı, travel, ch: numaranın rengi (bike-spec.js no2: ikinci renk) }, o: FORKS satırı */
const ART = {
  rox(L, w, up, o) {
    if (w.line === 'cut') { // Freeride baskısı: kemer hizasında siyah kama, boyaya gömük koyu gri sayı ile kıvrımlar, altında bacağı dolduran marka
      L.bar(0.262, 0.300, 0.0120, 0.0330, { k: 0.020 }); L.up('40v', 0.177, 0.0385, 0.0250, { ch: '#f00' }); L.bar(0.066, 0.140, 0.0560, 0.0585, { ch: '#f00', k: 0.010 }); L.bar(0.084, 0.122, 0.0600, 0.0618, { ch: '#f00', k: 0.008 });
      L.down('roxv', 0.174, 0.0320, 0.0410, { len: 0.110 }); return;
    }
    if (o.dual) { L.up('shard', 0.262 + up, 0.022, 0.044, { mirror: true }); const e = L.down('roxv', 0.214, 0.034, 0.0375, { sx: 1.08 }); L.down(w.model + 'v', 0.257 + up, 0.032, 0.0200, { ch: w.ch }); L.down(w.line, e - 0.007, 0.034, 0.0078); return; }
    if (o.wrap) { // Oyuncunun fotoğrafındaki düzen: önde bacak başına bir rakam, altta dış yanda dev marka, önünde kuşak, ince çizgi ve küçük seri adı
      const k = L.r / 0.0235, d = String(w.model)[L.left ? 1 : 0], T = 0.166 + up * 0.4; L.digit(d, 0.2185 + up, 0, 0.0480, 0.0345 * k, w.ch);
      L.along('roxv', T, 0.103, 0.0215 * k, 0.0400 * k); L.sweep([[T + 0.018, 0.0085], [T + 0.0165, 0.0015], [T + 0.006, -0.0110], [T - 0.018, -0.0230], [T - 0.034, -0.0230], [T - 0.030, -0.0215], [T - 0.004, -0.0085], [T + 0.0080, 0.0030], [T + 0.018, 0.0085]]);
      L.bar(T - 0.098, T - 0.030, -0.0108, -0.0094); L.fat = 9; L.along(w.line, T - 0.034, w.line.length > 3 ? 0.064 : 0.017, -0.0162, 0.0066); L.fat = 0; return;
    }
    // Tek taçlıda bacak incedir: yazı bacağın genişliğine göre küçülür; boru kalınlığı ile seri markanın altında yan yana durur
    const k = o.r / 0.019, m = 0.036 * k, t = (o.kind === 'dirt' ? 0.232 : 0.250) + up; L.up('shard', t, m * 0.72, 0.036 * k, { mirror: true });
    const e = L.down('roxv', t - 0.012, m, 0.0350 * k, { sx: 1.02 }), n = L.down(w.model + 'v', e - 0.007, m, 0.0210 * k); L.down(w.line, n - 0.004, m, 0.0075 * k);
  },
  /** Kalın model adı, ucunda iki satırlık künye: üstte marka, altında seri. Uzun ad, künye dingilin üstünde kalacak kadar daralır. */
  rokko(L, w, up, o) {
    if (o.wrap && w.line === 'plus') { // gri bacakta siyah yazı: üstte iki satırlık kutu, altında bacağın dış yüzünü dolduran dev model adı aşağı iner
      const t = 0.290 + up, b = 0.0260; L.bar(t - 0.040, t, b - 0.0165, b + 0.0165); for (const [k, y] of [['ROK', t - 0.0190], ['KO', t - 0.0375]]) { const e = L.left ? 1 : -1, n = glyphs(k); L.ink(k, '#000', 0, 0.0285 / n.w * e, 0.0165 / CAP, 0, T1 - y, b - e * 0.01425 - L.s0); }
      L.edge = 0.0020; L.down(w.model, t - 0.047, b, 0.0380, { len: 0.206 }); L.edge = 0; return;
    }
    if (o.wrap) { // Oyuncunun fotoğrafındaki düzen: dev model adı bacağın iç yüzünde, dışarıda yalnız altta iki satırlık beyaz kutu
      const s = -0.0325 * L.r / 0.0245, t = 0.1040, b = 0.0195; if (L.left) L.ink(w.model, '#0f0', 0.132 / glyphs(w.model).w, 0, 0, -0.0290 / CAP, T1 - 0.268 - up, s - 0.0145 - L.s0);
      kutu(L, t, b);
      L.bar(INK, T1, -1, 1); return; // köprü kolundaki seri adının mürekkebi (zek.yazi)
    }
    if (w.model === 'spike' && w.line !== 'silver') { // Spike: kutu yukarıda, altından ayağa kadar dev model adı; önünde küçük seri adı
      const j = o.kind === 'dirt', t = (j ? 0.238 : 0.274) + up, b = L.r * 1.30; kutu(L, t, b); L.along(w.model, t - 0.050, j ? 0.150 : 0.146, b, 0.0330); L.fat = 9; L.along(w.line, t - 0.120, w.line.length > 4 ? 0.052 : 0.014, b - 0.0222, 0.0064); L.fat = 0; return;
    }
    const c = L.r * 1.14, k = L.left ? -1 : 1, t = 0.254 + up; if (w.line === 'silver') return void L.down('rokkos', 0.222 + up, c, 0.0250, { len: 0.140 }); /* sade seri: bacakta yalnız marka */ const sx = w.model.length > 3 ? 0.86 : 1.16, e = L.down(w.model, t, c, 0.0320, { len: Math.min(glyphs(w.model).w * 0.00016 * sx, t - 0.110) }) - 0.007; L.down('rokkos', e, c - k * 0.0060, 0.0128, { len: 0.056 }); L.down(w.line, e, c + k * 0.0088, 0.0072, w.line.length > 4 ? { len: 0.056 } : {});
  },
  /** Önce iri model adı, altında aile adı, onun arkasında ince marka: beyaz yazı, boydan boya. */
  marzano(L, w, up, o) { const k = L.r / 0.0235, c = L.r * 1.20, d = L.left ? -1 : 1, e = L.down(w.model, (o.kind === 'dirt' ? 0.226 : 0.250) + up, c, 0.0400 * k, { sx: 1.05 }) - 0.009, n = L.down('bombard', e, c - d * 0.0055 * k, 0.0205 * k, { len: e - 0.058 }); L.down('marzano', e, c + d * 0.0128 * k, 0.0078 * k, { len: (e - n) * 0.62 }); },
  /** Dar uzun marka, onun altında seyrek model adı; ters çatalda model adı kalın borunun boyunca iner. */
  manitoba(L, w, up, o) {
    const c = L.r * 1.18, d = L.left ? -1 : 1, k = L.r / 0.0225;
    if (o.usd) { const e = L.down(w.model, 0.286, c, 0.0310, { len: 0.200 }) - 0.008; L.down('manitoba', e, c - d * 0.0062, 0.0090, { len: 0.050 }); L.down(w.line, e, c + d * 0.0072, 0.0090); return; }
    const j = o.kind === 'dirt', t = (j ? 0.246 : 0.264) + up * 0.6, e = L.down(w.model, t, c, 0.0270 * k, { len: w.model.length > 5 ? 0.138 : 0.118 }) - 0.007; L.down('manitoba', e, c - d * 0.0070 * k, 0.0098 * k, { len: 0.058 }); L.down(w.line, e, c + d * 0.0066 * k, 0.0098 * k);
  },
  /** Yuvarlak, geniş harfler: 34'te marka büyük, sayı ucunda; Durolite'te model büyük, marka altında ince. */
  sunrise(L, w, up) {
    const c = L.r * 1.18, d = L.left ? -1 : 1, k = L.r / 0.0225, t = 0.252 + up;
    if (w.model === 'durolite') { const e = L.down('durolite', t, c - d * 0.0030, 0.0250 * k, { len: 0.142 }) - 0.006; L.down(w.line, e, c - d * 0.0030, 0.0250 * k); L.down('sunrise', t, c + d * 0.0148 * k, 0.0074 * k, { len: 0.062 }); return; }
    const e = L.down('sunrise', t, c, 0.0230 * k, { len: 0.112 }) - 0.007; L.down(w.model, e, c, 0.0280 * k);
  },
};
const MAKER = b => b.replace(/^forks_/, '');

/** Bir yarıyı çizer; g: atlasın çizim yüzeyi, box: şeridin yeri (piksel). */
export function paintLeg(g, left, [x0, y0, w, h], o, text) {
  const fn = ART[MAKER(o.fork.pack)] || ART.rox, [model, line, travel] = text.split(' '), [s0, s1] = o.fork.wrap || WRAP; g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip(); g.translate(x0 + 4, y0 + 1.5); g.scale((w - 8) / (T1 - T0), (h - 3) / (s1 - s0)); fn(new Leg(g, left, o.fork.r + 0.0055, s0), { model, line, travel, ch: o.no2 ? '#f00' : '#0f0' }, o.legs, o.fork); g.restore();
}
