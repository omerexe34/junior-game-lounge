import { rng, sat, TAU } from '../core/math.js';
import { ROOT, root, skeleton, solve } from './life-rig.js';
/**
 * Kasabalılar. Modeller +z'ye bakar, +x soldadır; dinlenme pozunda kollar yanda sarkar.
 * Her kişi ayrı giyinir (kendi köşeleri vardır) ama hepsi tek ağda çizilir.
 */
export const BONES = 11;
const PELVIS = 0, CHEST = 1, HEAD = 2, ARM = [3, 5], FORE = [4, 6], THIGH = [7, 9], SHIN = [8, 10];
const HIP = 0.9, KNEE = 0.49, WAIST = 1.04, SHO = 1.385, ELB = 1.12, NECK = 1.45, HX = 0.088, SX = 0.171;
const mixW = (a, b, y, y0, y1) => (y >= y1 ? a : y <= y0 ? b : [a, b, (y1 - y) / (y1 - y0)]); // yukarıda a, aşağıda b

/** Yatay elips halkaları birleştirir. rings: [y, rx, rz, z kayması, renk] (yukarıdan aşağıya). */
function tubeY(S, x, rings, seg = 10, { gloss = 0.12, caps = true, crease = 1.2 } = {}) {
  const R = rings.map(([y, rx, rz, dz = 0, , dx = 0]) => Array.from({ length: seg }, (_, k) => { const a = k / seg * TAU; return [x + dx + Math.sin(a) * rx, y, dz + Math.cos(a) * rz]; })), n = seg;
  S.at().loft(R, { caps, crease, col: (i, f) => { const r = i < (rings.length - 1) * n ? Math.floor(i / n) : f[0][1] > rings[1][0] ? 0 : rings.length - 2; let c = rings[r][4]; if (typeof c === 'function') c = c(i % n, r); S.brush(c, { gloss }); } });
}
/** Kumaşa serpilmiş küçük çiçekler. rows: tubeY halkaları (yukarıdan aşağıya). */
function flowers(S, rows, n, color, r, size = 0.017) {
  S.at(); for (let k = 0; k < n; k++) {
    const i = Math.floor(r() * (rows.length - 1)), t = r(), A = rows[i], B = rows[i + 1], L = q => (A[q] || 0) + ((B[q] || 0) - (A[q] || 0)) * t, a = r() * TAU, y = A[0] + (B[0] - A[0]) * t, rx = L(1) + 0.0035, rz = L(2) + 0.0035, h = size * r.range(0.75, 1.2), dx = (B[1] - A[1]) / (B[0] - A[0]) * h, w = h / Math.max(rx, rz);
    const p = (da, dy) => [Math.sin(a + da) * (rx + dx * dy), y + dy * h, L(3) + Math.cos(a + da) * (rz + dx * dy)]; S.brush(color, { gloss: 0.1 }).quad(p(-w, 0), p(0, -1), p(w, 0), p(0, 1));
  }
}
/** Üst yarısı dolu kabuk (saç, başlık): y ekseninde dilimli yarım elips; low: alın çizgisinin altına inen pay. */
function shell(S, rx, ry, low, seg = 12, flare = 0) { const P = []; for (let i = 0; i <= 4; i++) { const a = (i / 4) * (Math.PI / 2 + low) - low; P.push([Math.cos(a) + (i === 0 ? flare : 0), Math.sin(a) * ry]); } S.lathe(P.map(([r, y]) => [Math.max(r, 0) * rx, y]), seg) }

const SKIN = ['#d9a47c', '#c98f66', '#e2b08c', '#b97f58', '#d39a70'], shade = (c, k) => { const n = parseInt(c.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(v * k))); return '#' + ((f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0'); };

function head(R, b, o, r) {
  const { skin } = o, dark = '#241a16', cy = 1.6;
  R.part(b, (x, y) => mixW(HEAD, CHEST, y, 1.42, 1.5), S => tubeY(S, 0, [[1.53, 0.05, 0.052, 0.0, skin], [1.4, 0.058, 0.06, -0.008, shade(skin, 0.86)], [1.36, 0.075, 0.07, -0.012, shade(skin, 0.86)]], 8, { caps: false }));
  R.part(b, HEAD, S => {
    // Yüz: çeneye doğru daralan halka; burun, kulak, göz, kaş
    tubeY(S, 0, [[1.735, 0.045, 0.055, -0.004, skin], [1.705, 0.085, 0.1, -0.002, skin], [1.64, 0.099, 0.116, 0, skin], [1.575, 0.095, 0.113, 0.004, skin], [1.52, 0.078, 0.096, 0.012, skin], [1.482, 0.044, 0.056, 0.03, shade(skin, 0.9)]], 12);
    S.brush(shade(skin, 0.93)).at(0, 1.587, 0.118, 0, 0.25).blob(0.017, 0.032, 0.022, { detail: 1, kb: 0.85, kt: 1.05 }); for (const s of [1, -1]) S.at(s * 0.1, 1.588, -0.004).blob(0.015, 0.03, 0.02, { detail: 0, kb: 0.8, kt: 1 });
    for (const s of [1, -1]) {
      if (!o.glasses) { S.at(s * 0.038, 1.614, 0.1015, s * 0.28).brush('#fbf7ee', { gloss: 0.5 }).blob(0.0185, 0.013, 0.009, { detail: 0, kb: 1, kt: 1 }); S.at(s * 0.037, 1.613, 0.1065, s * 0.28).brush(dark, { gloss: 0.8 }).blob(0.0095, 0.011, 0.007, { detail: 0, kb: 1, kt: 1 }); }
      S.at(s * 0.039, 1.641, 0.106, s * 0.3, 0, s * (o.brow ?? 0.1)).brush(o.browColor || shade(o.hair, 0.8)).box(-0.021, 0.021, -0.004, 0.005, -0.006, 0.006);
    }
    { const c = o.lips || shade(skin, 0.6), g = o.lips ? 0.0052 : 0.0038; S.at().brush(c, { gloss: 0.25 }).tube([[-0.03, 1.543, 0.0985], [-0.014, 1.5345, 0.1085], [0, 1.532, 0.111], [0.014, 1.5345, 0.1085], [0.03, 1.543, 0.0985]], [g * 0.4, g, g * 1.1, g, g * 0.4], 4, false); }
    if (o.glasses) { for (const s of [1, -1]) S.at(s * 0.042, 1.612, 0.114, s * 0.18).brush(o.glasses, { gloss: 0.95 }).box(-0.03, 0.03, -0.02, 0.018, -0.006, 0.006); S.at().brush('#1b1c1e').box(-0.014, 0.014, 1.612, 1.62, 0.112, 0.12); for (const s of [1, -1]) S.box(s * 0.098 - 0.003, s * 0.098 + 0.003, 1.612, 1.62, -0.01, 0.1); }
    if (o.mustache) for (const s of [1, -1]) S.at(s * 0.021, 1.553, 0.114, s * 0.25, 0, -s * 0.3).brush(o.mustache).blob(0.03, 0.0115, 0.0125, { detail: 0, kb: 0.8, kt: 1 });
    if (o.beard) tubeY(S, 0, [[1.565, 0.0975, 0.1125, 0.007, o.beard], [1.52, 0.088, 0.106, 0.016, o.beard], [1.475, 0.062, 0.074, 0.036, o.beard], [1.44, 0.024, 0.03, 0.056, shade(o.beard, 0.85)]], 10, { gloss: 0.05 });
    o.hat(S, o, r);
  });
}
// ---- başlıklar ve saçlar (hepsi HEAD kemiğinde)
const HAT = {
  short(S, o) { S.at(0, 1.635, -0.014, 0, -0.16, 0, 0.109, 0.115, 0.123).brush(o.hair, { gloss: 0.2 }); shell(S, 1, 1.08, 0.12, 12); S.at(0, 1.6, -0.055, 0, 0, 0, 0.1, 0.075, 0.075).blob(1, 1, 1, { detail: 1, kb: 0.75, kt: 1 }); S.at(0, 1.705, 0.075, 0, 0.35).blob(0.07, 0.026, 0.045, { detail: 1, kb: 0.9, kt: 1.1 }); },
  /** Şapka altından görünen saç: ense ve şakaklar */
  under(S, o) { S.at(0, 1.6, -0.05).brush(o.hair, { gloss: 0.2 }).blob(0.104, 0.07, 0.08, { detail: 1, kb: 0.75, kt: 1 }); for (const s of [1, -1]) S.at(s * 0.096, 1.625, 0.022).blob(0.012, 0.035, 0.028, { detail: 0, kb: 0.8, kt: 1 }); },
  long(S, o) { HAT.short(S, o); S.at(0, 1.53, -0.07).brush(o.hair, { gloss: 0.3 }).blob(0.105, 0.16, 0.055, { detail: 1, kb: 0.7, kt: 1 }); for (const s of [1, -1]) S.at(s * 0.092, 1.55, 0.0).blob(0.022, 0.1, 0.05, { detail: 1, kb: 0.75, kt: 1 }); },
  bun(S, o) { HAT.short(S, o); S.at(0, 1.735, -0.085).brush(o.hair, { gloss: 0.3 }).blob(0.05, 0.05, 0.05, { detail: 1, kb: 0.8, kt: 1.05 }); },
  pigtails(S, o) { HAT.short(S, o); for (const s of [1, -1]) { S.at(s * 0.125, 1.6, -0.03, 0, 0, s * 0.35).brush(o.hair, { gloss: 0.3 }).blob(0.028, 0.075, 0.03, { detail: 1, kb: 0.8, kt: 1 }); S.at(s * 0.112, 1.655, -0.03).brush(o.accent, { gloss: 0.4 }).blob(0.018, 0.016, 0.018, { detail: 0, kb: 1, kt: 1 }); } },
  bald(S, o) { S.at(0, 1.59, -0.045).brush(o.hair).blob(0.106, 0.045, 0.085, { detail: 1, kb: 0.85, kt: 1 }); },
  /** Yemeni: yüzü saran, omza dökülen başörtüsü; alında oyalı kenar, arkada üçgen uç */
  scarf(S, o, r) {
    const c = o.accent, N = 16, rows = [[1.772, 0.022, 0.026, -0.01, 0], [1.755, 0.066, 0.076, -0.01, 0], [1.718, 0.103, 0.117, -0.01, 0], [1.676, 0.119, 0.137, -0.009, 0], [1.664, 0.12, 0.137, -0.009, 0.5], [1.6, 0.121, 0.135, -0.012, 0.74], [1.54, 0.113, 0.126, -0.01, 0.7], [1.503, 0.099, 0.114, -0.002, 0.46], [1.482, 0.089, 0.104, 0.004, 0], [1.44, 0.094, 0.09, -0.008, 0], [1.392, 0.13, 0.108, -0.012, 0]];
    S.at().loft(rows.map(([y, rx, rz, dz, a0]) => Array.from({ length: N + 1 }, (_, k) => { const a = a0 + (TAU - 2 * a0) * k / N; return [Math.sin(a) * rx, y, dz + Math.cos(a) * rz]; })), { closed: false, caps: false, crease: 1.2, col: i => S.brush(i >= N * 7 ? shade(c, 0.9) : c, { gloss: 0.12 }) });
    S.brush(shade(c, 0.82)).tri3([0.1, 1.46, -0.1], [0, 1.2, -0.15], [-0.1, 1.46, -0.1]).tri3([-0.1, 1.46, -0.1], [0, 1.2, -0.15], [0.1, 1.46, -0.1]); flowers(S, rows.slice(1, 4), 12, o.oya, r, 0.012);
    for (let i = 0; i < 9; i++) { const a = -0.72 + i * 0.18; S.at(Math.sin(a) * 0.121, 1.666, -0.009 + Math.cos(a) * 0.139).brush(i % 2 ? o.oya : '#fbf7ee').blob(0.0085, 0.0095, 0.0085, { detail: 0, kb: 1, kt: 1 }); }
  },
  /** Kasket: öne düşen yayvan tepe + siperlik */
  kasket(S, o) { HAT.bald(S, o); S.at(0, 1.683, -0.004, 0, 0.1, 0, 1).brush(shade(o.accent, 0.8)).lathe([[0.112, -0.018], [0.115, 0.014]], 14); S.brush(o.accent).at(0, 1.698, 0.012, 0, 0.16, 0, 1, 1, 1.12).lathe([[0.112, -0.006], [0.138, 0.022], [0.12, 0.046], [0.06, 0.057], [0, 0.058]], 14); S.at(0, 1.681, 0.108, 0, 0.3).brush(shade(o.accent, 0.72)).blob(0.082, 0.009, 0.058, { detail: 1, kb: 0.9, kt: 1 }); },
  takke(S, o) { HAT.bald(S, o); S.at(0, 1.675, -0.008, 0, -0.06, 0, 1).brush('#f1ede2').lathe([[0.108, -0.015], [0.108, 0.035], [0.085, 0.066], [0, 0.074]], 14); S.brush(o.accent).lathe([[0.1095, 0.0], [0.1095, 0.012]], 14); },
  cap(S, o) { HAT.under(S, o); const q = o.back ? Math.PI : 0; S.at(0, 1.665, -0.004, q, 0.06, 0, 1).brush(o.accent, { gloss: 0.15 }).lathe([[0.114, -0.02], [0.115, 0.02], [0.095, 0.062], [0.05, 0.085], [0, 0.09]], 14); S.at(0, 1.657, q ? -0.135 : 0.13, 0, q ? -0.16 : 0.16).brush(shade(o.accent, 0.85)).blob(0.08, 0.009, 0.075, { detail: 1, kb: 0.9, kt: 1 }); },
  straw(S, o) { HAT[o.under || 'short'](S, o); S.at(0, 1.69, -0.01, 0, -0.08).brush('#e4c98b').lathe([[0.232, -0.022], [0.12, 0.006], [0.116, 0.07], [0.09, 0.096], [0, 0.1]], 18).brush('#c9aa68').lathe([[0.12, -0.002], [0.232, -0.026]], 18); S.brush(o.accent).lathe([[0.1225, 0.006], [0.119, 0.034]], 18); },
  beanie(S, o) { S.at(0, 1.65, -0.01, 0, -0.1, 0, 1).brush(shade(o.accent, 0.85)).lathe([[0.117, -0.02], [0.12, 0.0], [0.116, 0.022]], 14).brush(o.accent).lathe([[0.113, 0.02], [0.104, 0.07], [0.06, 0.112], [0, 0.12]], 14); S.at(0, 1.59, -0.045).brush(o.hair).blob(0.106, 0.05, 0.085, { detail: 1, kb: 0.85, kt: 1 }); },
  /** Simitçi: baş yastığı, tabla ve kule kule simit */
  tray(S, o, r) {
    HAT.short(S, o); S.at(0, 1.752, 0).brush('#e9e2d0').lathe([[0.06, -0.018], [0.09, 0.0], [0.06, 0.018]], 12); S.at(0, 1.782, 0).brush('#8d6137').lathe([[0, -0.012], [0.33, -0.012], [0.345, 0.03], [0.33, 0.03], [0.325, 0.004], [0, 0.004]], 20);
    for (let ring = 0; ring < 2; ring++) for (let i = 0; i < (ring ? 1 : 6); i++) { const a = i / 6 * TAU, d = ring ? 0 : 0.2, n = ring ? 5 : 3 + Math.floor(r() * 2); for (let k = 0; k < n; k++) { const P = [], x = Math.sin(a) * d + (r() - 0.5) * 0.015, z = Math.cos(a) * d + (r() - 0.5) * 0.015, y = 1.808 + k * 0.03; for (let j = 0; j <= 7; j++) { const q = j / 7 * TAU; P.push([x + Math.sin(q) * 0.068, y, z + Math.cos(q) * 0.068]); } S.at().brush(['#b5712c', '#c07e34', '#a86425'][k % 3], { gloss: 0.4 }).tube(P, 0.021, 3, false); } }
  },
};

function torso(R, b, o, r) {
  const f = o.fat || 0, bu = o.bust || 0, top = o.top, w = o.wide || 0, hem = o.hem ?? 0.88, s = o.stripe ? (k, i) => (i % 2 ? o.stripe : top) : top;
  const rows = [[1.445, 0.06, 0.062, -0.014, shade(top, 0.9)], [1.425, 0.128 + w, 0.078, -0.014, s], [1.392, 0.176 + w, 0.09, -0.012, s], [1.3, 0.17 + w, 0.112 + bu * 0.6, bu * 0.4, s], [1.22, 0.16 + w + f * 0.3, 0.115 + bu * 0.7 + f * 0.5, bu * 0.35 + f * 0.35, s], [1.13, 0.145 + w * 0.7 + f * 0.7, 0.105 + f, f * 0.6, s], [1.04, 0.148 + w * 0.6 + f * 0.75, 0.108 + f * 0.95, f * 0.55, s], [0.95, 0.16 + w * 0.6 + f * 0.5, 0.118 + f * 0.5, f * 0.2, s], [hem, 0.166 + w * 0.6 + f * 0.4 + (o.flare || 0), 0.124 + f * 0.35 + (o.flare || 0), f * 0.1, shade(top, 0.92)]];
  R.part(b, (x, y) => mixW(CHEST, PELVIS, y, 1.0, 1.16), S => {
    tubeY(S, 0, rows, 12); if (o.floral) flowers(S, rows.slice(1), 34, o.floral, r); const e = 0.006, sc = (i, x = 0) => { const q = rows[i]; return [q[1] + e + x, q[2] + e + x, q[3]]; };
    if (o.vest) { // önü açık yelek: iki yan + sırt
      const N = 12, ring = i => { const [rx, rz, dz] = sc(i); return Array.from({ length: N + 1 }, (_, k) => { const a = 0.42 + (TAU - 0.84) * k / N; return [Math.sin(a) * rx, rows[i][0], dz + Math.cos(a) * rz]; }); }; S.at().loft([2, 3, 4, 5, 6, 7].map(ring), { closed: false, caps: false, crease: 1.2, col: () => S.brush(o.vest, { gloss: 0.1 }) });
    }
    if (o.apron) { const P = [2, 4, 5, 6, 7, 8].map(i => { const [rx, rz, dz] = sc(i), a = i < 4 ? 0.5 : 0.85; return [-a, -a / 2, 0, a / 2, a].map(q => [Math.sin(q) * rx, rows[i][0], dz + Math.cos(q) * rz]); }); S.at().loft(P, { closed: false, caps: false, crease: 1.2, col: () => S.brush(o.apron) }); }
    if (o.belt) { const [rx, rz, dz] = sc(7, 0.01); tubeY(S, 0, [[0.955, rx, rz, dz, o.belt], [0.915, rx, rz, dz, o.belt]], 12, { caps: false }); }
    if (o.buttons) for (let i = 2; i < 7; i++) { const q = rows[i]; S.at(0, q[0], q[3] + q[2] + 0.002).brush(o.buttons).blob(0.007, 0.007, 0.004, { detail: 0, kb: 1, kt: 1 }); }
    if (o.camera) { S.at(0, 1.12, rows[5][3] + rows[5][2] + 0.035).brush('#1d1f22', { gloss: 0.5 }).box(-0.055, 0.055, -0.035, 0.035, -0.025, 0.025); S.at(0, 1.12, rows[5][3] + rows[5][2] + 0.06, 0, Math.PI / 2).brush('#2f3438', { gloss: 0.8 }).cyl(0.028, 0.025, 0, 0.035, 10); S.at().brush('#c8302a'); for (const s of [1, -1]) S.beam(s * 0.05, 1.15, rows[5][3] + rows[5][2] + 0.03, s * 0.075, 1.43, 0.045, 0.018, 0.004); }
    if (o.backpack) { S.at(0, 1.23, -0.19).brush(o.backpack, { gloss: 0.2 }).blob(0.135, 0.175, 0.085, { detail: 1, kb: 0.75, kt: 1.05 }); S.at(0, 1.17, -0.27).brush(shade(o.backpack, 0.8)).blob(0.09, 0.075, 0.035, { detail: 1 }); S.at().brush(shade(o.backpack, 0.7)); const F = (i, x) => { const q = rows[i]; return [x, q[0], q[3] + q[2] * Math.sqrt(Math.max(0, 1 - (x / q[1]) ** 2)) + 0.004]; }; for (const s of [1, -1]) S.tube([[s * 0.1, 1.425, -0.07], [s * 0.1, 1.437, 0.0], F(2, s * 0.108), F(3, s * 0.122), F(4, s * 0.138), [s * (rows[5][1] + 0.006), 1.13, 0.0], [s * 0.12, 1.12, -0.13]], 0.014, 5); }
    if (o.phones) { S.at().brush('#22252a', { gloss: 0.5 }); const P = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * TAU * 0.8 + 0.63; P.push([Math.sin(a) * 0.082, 1.447 + Math.cos(a) * 0.012, -0.008 + Math.cos(a) * 0.08]); } S.tube(P, 0.014, 5); }
    if (o.necklace) { S.at().brush(o.necklace, { gloss: 0.7 }); for (let i = -3; i <= 3; i++) S.at(i * 0.02, 1.4 - (9 - i * i) * 0.005, 0.085 + bu * 0.3 + (9 - i * i) * 0.002).blob(0.0085, 0.0085, 0.0085, { detail: 0, kb: 1, kt: 1 }); }
  });
}

function arms(R, b, o) {
  const t = 1 + (o.fat || 0) * 1.2, sl = o.sleeve ?? 1.0, col = y => (y > sl ? o.sleeveColor || o.top : o.skin); // sl: kolun bittiği yükseklik
  for (const i of [0, 1]) {
    const s = i ? -1 : 1, x = s * (SX + (o.wide || 0)), w = (_, y) => mixW(ARM[i], FORE[i], y, ELB - 0.045, ELB + 0.045);
    R.part(b, w, S => { const ys = [[1.408, 0.02, 0.026], [1.388, 0.041, 0.047], [1.33, 0.046, 0.051], [1.2, 0.043, 0.047], [1.12, 0.039, 0.042], [1.04, 0.037, 0.039], [0.93, 0.031, 0.032], [0.9, 0.027, 0.028]]; tubeY(S, x + s * 0.012, ys.map(([y, rx, rz], k) => { const c = col(y - 0.03), sleeve = y > sl ? 1.12 : 1; return [y, rx * t * sleeve, rz * t * sleeve, 0, c, k < 2 ? -s * (0.022 - k * 0.013) : 0]; }), 8); });
    R.part(b, FORE[i], S => { S.at(x + s * 0.012, 0.845, 0.006, 0, 0, 0).brush(o.skin).blob(0.026, 0.056, 0.038, { detail: 1, kb: 0.85, kt: 1.02 }); S.at(x - s * 0.004, 0.862, 0.036, 0, -0.45).blob(0.012, 0.03, 0.013, { detail: 0, kb: 0.9, kt: 1 }); });
  }
}

function legs(R, b, o, r) {
  const B = o.bottom, c = o.legColor, bare = B === 'shorts', bag = B === 'salvar' ? 1 : 0, end = bare ? 0.47 : B === 'skirt' ? 2 : 0.1;
  for (const i of [0, 1]) {
    const s = i ? -1 : 1, x = s * HX, w = (_, y) => mixW(THIGH[i], SHIN[i], y, KNEE - 0.06, KNEE + 0.06), col = y => (y > end ? c : y < 0.25 && o.socks ? o.socks : o.stocking || o.skin), P = y => (y > end ? 1.1 + bag * 0.5 : 1);
    R.part(b, w, S => tubeY(S, x, [[0.95, 0.07, 0.095], [0.86, 0.083, 0.1], [0.72, 0.076, 0.088], [0.56, 0.06, 0.067], [0.49, 0.056, 0.06], [0.42, 0.054, 0.06], [0.32, 0.053, 0.058], [0.2, 0.046, 0.05], [0.1, 0.04 + bag * 0.005, 0.044 + bag * 0.005]].map(([y, rx, rz]) => { const k = bag && y < 0.2 ? 1.05 : P(y - 0.02); return [y, rx * k, rz * k, 0, col(y - 0.03), bag ? s * 0.02 : 0]; }), 8));
    R.part(b, SHIN[i], S => { // ayakkabı: taban + yuvarlak burun
      const q = o.shoe, h = o.boots ? 0.27 : 0.11; if (o.boots) tubeY(S, x, [[h, 0.062, 0.066, 0, q], [0.1, 0.055, 0.062, 0.004, q]], 8, { gloss: 0.55 }); S.at(x, 0.055, 0.045).brush(q, { gloss: o.boots ? 0.55 : 0.25 }).blob(0.05, 0.05, 0.125, { detail: 1, kb: 0.75, kt: 1.05 }); S.at(x, 0.075, -0.02).blob(0.048, 0.06, 0.066, { detail: 0, kb: 0.8, kt: 1 }); S.at(x, 0, 0.04).brush(o.sole || '#e8e2d4').box(-0.042, 0.042, 0.004, 0.026, -0.1, 0.115);
    });
  }
  if (bag) R.part(b, (x, y) => (y > 0.8 ? PELVIS : [PELVIS, x > 0 ? THIGH[0] : THIGH[1], 0.5]), S => { const rows = [[1.0, 0.16, 0.13, 0, c], [0.88, 0.2, 0.16, 0, c], [0.72, 0.185, 0.15, 0, c], [0.6, 0.11, 0.09, 0, shade(c, 0.85)]]; tubeY(S, 0, rows, 12); flowers(S, rows.slice(1), 16, o.oya || '#fbf7ee', r); });
  if (bare) R.part(b, (x, y) => (y > 0.84 ? PELVIS : [PELVIS, x > 0 ? THIGH[0] : THIGH[1], 0.7]), S => tubeY(S, 0, [[0.98, 0.158, 0.122, 0, c], [0.86, 0.176, 0.13, 0, c], [0.79, 0.14, 0.115, 0, shade(c, 0.9)]], 12));
  if (B === 'skirt') { const h = o.skirt ?? 0.42, fl = o.skirtFlare ?? 0.09, C = (k, i) => (k % 3 ? c : shade(c, 0.86)); R.part(b, (x, y) => (y > 0.86 ? PELVIS : [PELVIS, x > 0 ? THIGH[0] : THIGH[1], Math.min(0.62, Math.max(0, (0.86 - y) * 1.6)) * sat(Math.abs(x) * 9)]), S => { const rows = [0, 0.14, 0.32, 0.52, 0.76, 1].map(t => [0.99 - (0.99 - h) * t, 0.15 + (o.fat || 0) * 0.5 + Math.sin(Math.min(1, t * 2.5) * 1.57) * 0.035 + fl * t, 0.12 + (o.fat || 0) * 0.5 + Math.sin(Math.min(1, t * 2.5) * 1.57) * 0.03 + fl * t * 1.05, 0, C]); tubeY(S, 0, rows, 12); if (o.floral) flowers(S, rows, Math.round(70 * (1 - h)), o.floral, r, 0.021); }); }
}
/** Elde taşınanlar. İ: sol 0, sağ 1. Tutulan yer bilek altı (y 0.82). */
const HELD = {
  file(S, x) { S.at().brush('#3c7a56'); for (const s of [1, -1]) S.beam(x, 0.82, s * 0.02, x, 0.66, s * 0.1, 0.008); S.at(x, 0.52, 0).brush('#4f9468').blob(0.09, 0.17, 0.13, { detail: 1, kb: 0.7, kt: 1 }); S.brush('#d8352f', { gloss: 0.5 }).at(x + 0.02, 0.66, 0.05).blob(0.045, 0.045, 0.045, { detail: 1 }); S.brush('#e8a02c', { gloss: 0.4 }).at(x - 0.02, 0.665, -0.045).blob(0.048, 0.045, 0.048, { detail: 1 }); S.brush('#5d8f3a').at(x, 0.73, -0.02).blob(0.03, 0.1, 0.04, { detail: 1, wob: 0.3 }); },
  baston(S, x) { S.at().brush('#7a4d2b', { gloss: 0.5 }).tube([[x, 0.0, 0.12], [x, 0.82, 0.03], [x, 0.87, 0.0], [x, 0.865, -0.05], [x, 0.83, -0.07]], 0.013, 6); },
  kova(S, x) { S.at(x, 0.5, 0).brush('#1773b8', { gloss: 0.5 }).lathe([[0, 0], [0.09, 0], [0.12, 0.2], [0.112, 0.2], [0.1, 0.12], [0, 0.12]], 12); S.at().brush('#c9ccd0').tube([[x, 0.7, 0.115], [x, 0.8, 0.05], [x, 0.825, 0], [x, 0.8, -0.05], [x, 0.7, -0.115]], 0.006, 4); S.at(x, 0.66, 0.02, 0.6, 0, 1.2).brush('#b9c4cc', { gloss: 0.9 }).blob(0.025, 0.1, 0.04, { detail: 1 }); },
  canta(S, x) { S.at(x, 0.63, 0).brush('#b98a55', { gloss: 0.3 }).box(-0.045, 0.045, -0.1, 0.09, -0.13, 0.13); S.at().tube([[x, 0.71, 0.08], [x, 0.82, 0.02], [x, 0.82, -0.02], [x, 0.71, -0.08]], 0.007, 4); },
  top(S, x) { S.at(x - Math.sign(x) * 0.0, 0.7, 0.03).brush('#f4f1e8', { gloss: 0.4 }).blob(0.105, 0.105, 0.105, { detail: 1, kb: 0.8, kt: 1 }); for (const [a, c] of [[0, 1], [2, -1], [4, 1]]) S.at(x + Math.sin(a) * 0.075, 0.7 + c * 0.05, 0.03 + Math.cos(a) * 0.075).brush('#1b1d1f').blob(0.034, 0.034, 0.034, { detail: 0, kb: 1, kt: 1 }); },
  telefon(S, x) { S.at(x, 0.81, 0.05, 0, 0.3).brush('#17181a', { gloss: 0.9 }).box(-0.004, 0.012, -0.065, 0.065, -0.034, 0.034); },
  tesbih(S, x) { S.at().brush('#8a2f1e', { gloss: 0.8 }); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; S.at(x, 0.755 + Math.cos(a) * 0.062, 0.02 + Math.sin(a) * 0.03).blob(0.01, 0.01, 0.01, { detail: 0, kb: 1, kt: 1 }); } S.at().beam(x, 0.69, 0.02, x, 0.63, 0.02, 0.01); },
};

/** Tip tablosu: görünüm + davranış. pose: kol tavrı; voice: replik kümesi. */
export const TYPES = {
  teyze: r => ({ hat: HAT.scarf, accent: r.pick(['#e9dfc6', '#7d3b63', '#2f6a78', '#c8502b']), oya: r.pick(['#d8352f', '#ffc629', '#1f8a83']), top: r.pick(['#5b3f63', '#3e5d55', '#8a4a3c']), sleeve: 0.93, fat: 0.055, bust: 0.05, wide: 0.012, bottom: 'salvar', legColor: r.pick(['#6d2f55', '#2f4f6b', '#6b3a2b']), hem: 0.84, flare: 0.03, shoe: '#3a2b26', scale: r.range(0.91, 0.95), speed: 0.95, held: [r.chance(0.7) ? 'file' : null, null], hair: '#8d8780', browColor: '#6b625a', voice: 'teyze', buttons: '#efe6d2' }),
  hanim: r => ({ hat: HAT.scarf, accent: r.pick(['#1f8a83', '#d9a03c', '#b5447a']), oya: '#fbf7ee', top: r.pick(['#efe6d6', '#9fb7a4', '#d6b1a0']), floral: r.pick(['#c72a78', '#1747a6', '#c8502b']), sleeve: 0.95, bust: 0.04, fat: 0.02, bottom: 'skirt', skirt: 0.2, skirtFlare: 0.1, legColor: r.pick(['#d8c7ae', '#a9bfb1', '#c98f7c']), stocking: '#8c7260', shoe: '#5a3a2e', scale: r.range(0.93, 0.97), speed: 1.05, held: [null, 'canta'], hair: '#3a2a22', lips: '#b04a48', voice: 'teyze' }),
  amca: r => ({ hat: HAT.kasket, accent: r.pick(['#6b6457', '#4a4f57', '#7a5a3c']), hair: r.pick(['#8f8b84', '#5a5550']), mustache: r.pick(['#7f7a73', '#3b332d', '#b8b2a8']), top: r.pick(['#e8e6dd', '#b9cbd6', '#d8c9a4']), vest: r.pick(['#5a4b3c', '#3e4650', '#5d5a44']), sleeve: 0.92, fat: 0.07, wide: 0.012, bottom: 'pants', legColor: r.pick(['#54504a', '#3f4a57', '#6d6049']), belt: '#2b211b', hem: 0.91, shoe: '#2f2622', sole: '#1c1917', scale: r.range(0.97, 1.02), speed: 1.05, held: [null, 'tesbih'], brow: 0.05, voice: 'amca' }),
  dede: r => ({ hat: HAT.takke, accent: r.pick(['#1f8a83', '#a03a2a']), hair: '#e6e2d8', beard: '#ebe7dd', top: r.pick(['#cfc5b0', '#a9b3b5']), vest: r.pick(['#6d6350', '#4d5358']), sleeve: 0.92, fat: 0.03, bottom: 'pants', legColor: '#6b665c', shoe: '#3a2f29', sole: '#1c1917', scale: 0.95, speed: 0.68, hunch: 0.3, held: [null, 'baston'], browColor: '#dedad0', brow: -0.05, voice: 'dede' }),
  cocuk: r => ({ hat: r.chance(0.6) ? HAT.cap : HAT.short, accent: r.pick(['#d8352f', '#1773b8', '#ffc629']), back: r.chance(0.4), hair: r.pick(['#2e211a', '#5a3a22']), top: r.pick(['#f3efe4', '#ffc629', '#1f8a83']), stripe: r.chance(0.6) ? r.pick(['#c8302a', '#1c3f73']) : null, sleeve: 1.22, bottom: 'shorts', legColor: r.pick(['#3a5a86', '#7a6a4c', '#b5472c']), socks: '#f4f1e8', shoe: r.pick(['#d8352f', '#1747a6', '#f0ede4']), scale: r.range(0.68, 0.76), headScale: 1.3, speed: 1.65, held: [r.chance(0.5) ? 'top' : null, null], voice: 'cocuk' }),
  kiz: r => ({ hat: HAT.pigtails, accent: r.pick(['#c72a78', '#ffc629', '#1f8a83']), hair: r.pick(['#3a271c', '#8a5a30', '#1f1714']), top: r.pick(['#e2557f', '#f0d02c', '#6fb7c4']), floral: '#fbf7ee', sleeve: 1.24, bottom: 'skirt', skirt: 0.56, skirtFlare: 0.12, legColor: r.pick(['#e2557f', '#f0d02c', '#6fb7c4']), socks: '#fbf7ee', shoe: '#c8302a', scale: r.range(0.66, 0.73), headScale: 1.3, speed: 1.6, backpack: r.chance(0.5) ? '#1f7a86' : null, lips: '#c4625a', voice: 'cocuk' }),
  turist: r => ({ hat: HAT.straw, accent: r.pick(['#1747a6', '#c8302a']), skin: '#eda98a', hair: '#c79a5a', glasses: '#1b2733', top: r.pick(['#2f9fb0', '#e0722c', '#4f9a5a']), floral: r.pick(['#ffe08a', '#fbf7ee']), sleeve: 1.2, fat: 0.05, bottom: 'shorts', legColor: r.pick(['#d9c9a3', '#8f9aa0']), socks: '#fbf7ee', shoe: '#8a6a48', camera: true, backpack: r.pick(['#c8502b', '#3f6f52']), scale: r.range(1.0, 1.05), speed: 0.9, held: [null, null], voice: 'turist' }),
  turistK: r => ({ hat: HAT.straw, under: 'long', accent: r.pick(['#c72a78', '#1f8a83']), skin: '#eab292', hair: r.pick(['#d8b065', '#8a4a2a']), glasses: '#3a2320', top: r.pick(['#fbf7ee', '#f2c5a8', '#8fc7cf']), floral: r.pick(['#e2557f', '#1773b8']), sleeve: 1.36, bust: 0.045, bottom: 'skirt', skirt: 0.5, skirtFlare: 0.13, legColor: r.pick(['#fbf7ee', '#f2c5a8', '#8fc7cf']), shoe: '#b98a55', sole: '#b98a55', scale: r.range(0.96, 1.0), speed: 0.9, held: [null, 'canta'], lips: '#c8443c', voice: 'turist' }),
  simitci: r => ({ hat: HAT.tray, accent: '#c8302a', hair: '#2b201a', mustache: '#2b201a', top: '#f6f2e8', sleeve: 1.1, apron: '#c8302a', bottom: 'pants', legColor: '#2f3338', belt: '#1c1917', hem: 0.91, shoe: '#22201e', scale: 1.0, speed: 0.95, armUp: 1, held: [null, null], voice: 'simitci', fat: 0.02 }),
  delikanli: r => ({ hat: r.chance(0.5) ? HAT.short : HAT.cap, back: r.chance(0.5), accent: r.pick(['#22252a', '#c8502b', '#1747a6']), hair: r.pick(['#1f1713', '#3b2a1e']), top: r.pick(['#22252a', '#d9532c', '#e9e2d0', '#2f6350']), sleeve: r.chance(0.5) ? 0.92 : 1.2, bottom: 'pants', legColor: r.pick(['#3d5678', '#2a3038', '#8a7f69']), hem: 0.86, shoe: r.pick(['#f0ede4', '#c8302a']), phones: r.chance(0.5), scale: r.range(1.01, 1.06), speed: 1.35, held: [null, r.chance(0.5) ? 'telefon' : null], voice: 'genc' }),
  gencK: r => ({ hat: r.pick([HAT.long, HAT.bun]), accent: '#c72a78', hair: r.pick(['#2a1b14', '#6b3a20', '#8a5a30']), top: r.pick(['#f0ede4', '#c72a78', '#1f8a83', '#ffc629']), sleeve: r.pick([1.24, 0.93]), bust: 0.04, wide: -0.014, bottom: 'pants', legColor: r.pick(['#4a648a', '#23262b', '#e4dcc8']), hem: 0.9, shoe: r.pick(['#fbf7ee', '#d9532c']), scale: r.range(0.94, 0.99), speed: 1.3, held: [null, r.chance(0.6) ? 'telefon' : 'canta'], lips: '#b8423f', voice: 'genc' }),
  balikci: r => ({ hat: HAT.beanie, accent: r.pick(['#1c3f73', '#8a2f1e']), hair: '#6e675f', beard: r.pick(['#8b857b', '#4a4038']), top: '#e9e2d0', stripe: '#1c3f73', sleeve: 0.93, fat: 0.035, bottom: 'pants', legColor: '#4c5a4a', boots: true, shoe: '#e0a020', scale: 1.0, speed: 0.95, held: ['kova', null], voice: 'amca' }),
};
export const CAST = ['simitci', 'teyze', 'amca', 'cocuk', 'turist', 'gencK', 'dede', 'delikanli', 'hanim', 'kiz', 'turistK', 'balikci', 'amca', 'teyze', 'cocuk', 'gencK', 'delikanli', 'amca', 'hanim', 'turist', 'teyze', 'cocuk', 'delikanli', 'turistK', 'amca', 'kiz'];

/** Bir kişiyi iskelete ekler. */
export function buildPerson(R, type, seed) {
  R.begin(); const r = rng(seed * 977 + 13), o = { skin: r.pick(SKIN), hair: '#3a2a20', shoe: '#333', held: [null, null], ...TYPES[type](r) }, b = R.alloc(BONES);
  legs(R, b, o, r); torso(R, b, o, r); arms(R, b, o); head(R, b, o, r); o.held.forEach((h, i) => h && R.part(b, FORE[i], S => HELD[h](S, (i ? -1 : 1) * (SX + (o.wide || 0) + 0.012))));
  const x = SX + (o.wide || 0), list = [[0, 0, 0, 0]]; list[CHEST] = [PELVIS, 0, WAIST, 0]; list[HEAD] = [CHEST, 0, NECK, -0.01];
  for (let i = 0; i < 2; i++) { const s = i ? -1 : 1; list[ARM[i]] = [CHEST, s * x, SHO, 0]; list[FORE[i]] = [ARM[i], s * (x + 0.012), ELB, 0]; list[THIGH[i]] = [PELVIS, s * HX, HIP, 0]; list[SHIN[i]] = [THIGH[i], s * HX, KNEE, 0]; }
  return { type, id: R.end(), base: b, bones: skeleton(list), scale: o.scale, headScale: o.headScale || 1, hunch: o.hunch || 0, armUp: o.armUp || 0, held: o.held, speed: o.speed, voice: o.voice, skirt: o.bottom === 'skirt' ? 1 : 0, wide: o.wide || 0, fat: o.fat || 0 };
}

const ANG = new Float32Array(BONES * 3);
/** Kemik k'nın açıları. Küçük ve hep aynı biçimde çağrılır: motor yerine açar, çöp üretmez. */
const turn = (k, x, y, z) => { const j = k * 3; ANG[j] = x; ANG[j + 1] = y; ANG[j + 2] = z; };
/**
 * Poz. P: { x,y,z,yaw, phase (yürüyüş evresi rad), walk 0..1 (adım genliği), run 0..1, hop 0..1 (sıçrama: kollar havada), clap 0..1, wave 0..1, point 0..1 (el sallayıp azarlama),
 *           talk 0..1, look (baş yaw), nod (baş eğimi), t (sn), fear 0..1 }
 */
export function posePerson(out, D, P) {
  const w = P.walk, t = P.t, s = Math.sin(P.phase), c = Math.cos(P.phase), A = (0.42 + 0.22 * P.run) * w * (D.skirt ? 0.72 : 1), calm = 1 - w, br = Math.sin(t * 1.7 + D.base) * 0.012;
  const hop = P.hop, sway = calm * Math.sin(t * 0.55 + D.base) * 0.025, bob = Math.abs(c) * 0.028 * w * (1 + P.run) - 0.018 * w - hop * 0.02, lean = 0.03 * w + 0.12 * P.run * w + D.hunch * 0.35;
  ROOT[0] = P.x; ROOT[1] = P.y + bob * D.scale; ROOT[2] = P.z; ROOT[3] = P.yaw + s * 0.07 * w; ROOT[4] = 0; ROOT[5] = sway + c * 0.02 * w; ROOT[6] = ROOT[7] = ROOT[8] = D.scale; root(out, D.base * 16);
  turn(CHEST, lean + D.hunch * 0.6 + br + P.clap * 0.06 * Math.sin(t * 9) - hop * 0.12 + P.fear * 0.1, -s * 0.16 * w + P.talk * Math.sin(t * 1.9) * 0.08, -sway * 1.4);
  if (D.armUp) turn(HEAD, -lean - br, P.look * 0.7, 0); else turn(HEAD, P.nod - lean * 0.7 - D.hunch * 0.45 + P.talk * Math.sin(t * 5.1) * 0.05, P.look, sway * 0.8);
  for (let i = 0; i < 2; i++) {
    const sd = i ? -1 : 1, q = i ? s : -s, carry = D.held[i], still = carry && carry !== 'telefon' ? 0.35 : 1, tray = D.armUp && !i; // tray: simit tablasını tutan kol
    // Bacak: q>0 öne savrulur (rx eksi); diz arkadan öne geçerken bükülür
    const lift = Math.max(0, i ? c : -c) * w, knee = 0.1 * w + lift * (0.75 + 0.6 * P.run) + hop * (i ? 1.15 : 0.7), crouch = P.fear * 0.12;
    turn(THIGH[i], -q * A - lift * 0.18 - hop * (i ? 0.85 : 0.25) - crouch, 0, sd * (0.015 + hop * 0.16 + D.fat * 0.3)); turn(SHIN[i], knee + crouch * 2, 0, 0);
    // Kol: yürüyüş sallanışı, üstüne tavırlar karışır
    let ax = (i ? 1 : -1) * -s * (0.42 + 0.3 * P.run) * w * still + 0.04 + D.hunch * -0.1, az = sd * (0.09 + D.fat * 1.6 + D.skirt * 0.04), ay = 0, fx = -0.16 - 0.1 * w - P.run * w * 1.1 * still, fz = 0;
    if (carry === 'telefon' && P.run < 0.3) { ax = ax * 0.2 - 0.5 * calm - 0.1; fx = -0.4 - 1.35 * calm; ay = -sd * 0.25 * calm; }
    if (carry === 'baston') { ax = -0.22 - s * 0.3 * w; fx = -0.3; }
    if (carry === 'tesbih') { fx = -0.95 * calm - 0.2; ay = -sd * 0.3 * calm; }
    if (tray) { ax = -0.35; az = sd * 2.3; fx = 0; fz = sd * 0.62; } else if (D.armUp && w < 0.3) { ax = -0.1; fx = -0.35; }
    if (P.talk > 0.01 && !tray) { const k = P.talk * (0.55 + 0.45 * Math.sin(t * 2.3 + i * 2.2 + D.base)); ax += (-0.42 - ax) * k; fx += (-1.25 + Math.sin(t * 6 + i) * 0.22 - fx) * k; ay += sd * 0.35 * k; }
    if (P.clap > 0.01 && !tray) {
      const k = P.clap, q2 = 0.5 + 0.5 * Math.sin(t * 19); ax += (-0.95 - ax) * k; az += (sd * 0.12 - az) * k; ay += (-sd * (0.42 + q2 * 0.24) - ay) * k; fx += (-0.98 - fx) * k; fz += (-sd * (0.52 - q2 * 0.5) - fz) * k;
    }
    if (P.point > 0.01 && i) { const k = P.point; ax += (-1.75 + Math.sin(t * 11) * 0.12 - ax) * k; fx += (-0.75 + Math.sin(t * 11) * 0.38 - fx) * k; az += (-0.12 - az) * k; }
    if (P.wave > 0.01 && i) { const k = P.wave; ax += (-0.25 - ax) * k; az += (-2.35 - az) * k; fz += (-0.35 + Math.sin(t * 9) * 0.42 - fz) * k; fx -= fx * k; }
    if (hop > 0.01 && !tray) { ax += (-0.55 - ax) * hop; az += (sd * 2.0 - az) * hop; fx += (-0.4 - fx) * hop; fz += (sd * 0.5 - fz) * hop; }
    if (P.fear > 0.01 && !tray) { const k = P.fear; ax += (-1.35 - ax) * k; ay += (-sd * 0.35 - ay) * k; fx += (-1.95 - fx) * k; az += (sd * 0.12 - az) * k; }
    turn(ARM[i], ax, ay, az); turn(FORE[i], fx, 0, fz);
  }
  solve(out, D.base, D.bones, ANG);
  if (D.headScale !== 1) { // çocukta baş irice: boyun ekseninden büyütülür
    const h = (D.base + HEAD) * 16, k = D.headScale;
    for (let r = 0; r < 3; r++) { out[h + 12 + r] += out[h + 4 + r] * NECK * (1 - k); out[h + r] *= k; out[h + 4 + r] *= k; out[h + 8 + r] *= k; }
  }
}
