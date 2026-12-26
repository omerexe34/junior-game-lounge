import { mark } from '../i18n/index.js';
import { PARK, PARK_COLORS } from './park-bikes.js';
import { SUMMIT, LINES } from './mountain-lines.js';
import { PLAZA } from './mountain-field.js';
/** Zirve: ahşap kalkış platformu, seyir terası, dağ kulübesi, servis durağı. Aşağıda parkur bitiş meydanı ve yol kapısı. */
export const LINE_SIGNS = {
  cam: { text: 'Pine Flow', sub: 'Medium', bg: '#1f6fb5' }, sarikiz: { text: 'Blackroot DH', sub: 'Expert', bg: '#1d1f21' }, kaz: { text: 'Wild Goose', sub: 'Freeride', bg: '#c8302a' },
};
const TOP = 167.6, X0 = -8, X1 = 8.5, Z0 = -512, Z1 = -504.5;
/** Ağaçsız kalacak yerler. */
export const SUMMIT_KEEP = [{ x: 0, z: -507, r: 15 }, { x: 13, z: -515, r: 9 }, { x: -14, z: -489, r: 7.5 }, { x: -7, z: -521, r: 6 }, { x: PLAZA.x, z: PLAZA.z, r: 11 }, { x: 0, z: -143, r: 9 }];

/** İki direk ve üst kiriş; tabela önde. (x,z) orta nokta, yaw tabelanın baktığı yön. */
export function timberGate({ W, kit, terr }, { x, z, w, h, yaw = 0, y = null, text, sub = '', bg = '#6b3f24', fg = '#ffe9b0', back = true }) {
  const c = Math.cos(yaw), s = Math.sin(yaw), P = (u, f = 0) => [x + u * c + f * s, z - u * s + f * c], a = P(-w / 2), b = P(w / 2), base = p => y ?? terr(p[0], p[1]), top = Math.max(base(a), base(b)) + h;
  for (const p of [a, b]) { W.post(p[0], p[1], base(p) - 0.6, top + 0.35, 0.17); }
  const A = P(-w / 2 - 0.5), B = P(w / 2 + 0.5); W.log([A[0], top, A[1]], [B[0], top, B[1]], 0.15); W.log([A[0], top - 1.05, A[1]], [B[0], top - 1.05, B[1]], 0.11);
  for (const sg of [-1, 1]) { const p = P(sg * w / 2), q = P(sg * (w / 2 - 0.9)); W.beam([p[0], top - 2, p[1]], [q[0], top - 1.05, q[1]], 0.09, 0.12); }
  const f = P(0, 0.17), g = P(0, -0.17), sw = Math.min(w - 0.7, 4.6); kit.sign({ x: f[0], y: top - 0.52, z: f[1], yaw, w: sw, h: 0.84, wall: true, style: 'shop', text, sub, bg, fg }); if (back) kit.sign({ x: g[0], y: top - 0.52, z: g[1], yaw: yaw + Math.PI, w: sw, h: 0.84, wall: true, style: 'shop', text, sub, bg, fg });
  W.g.addBox({ x, z, w: w + 1, d: 0.3, y0: top - 1.15, y1: top + 0.14, yaw, mat: 'wood', noTop: true });
}
/** Bisiklet askısı: iki çatal ayak üstünde kütük; bisikletler bir o yana bir bu yana seleden asılı. */
export function bikeRack({ W, kit }, x, y, z, yaw, n = 3) {
  const c = Math.cos(yaw), s = Math.sin(yaw), L = n * 0.62 + 0.5, P = (u, w, h) => [x + u * c + w * s, y + h, z - u * s + w * c]; W.log(P(-L / 2 - 0.12, 0, 0.9), P(L / 2 + 0.12, 0, 0.9), 0.055);
  for (const u of [-L / 2, L / 2]) for (const w of [-1, 1]) W.log(P(u, w * 0.42, -0.15), P(u, -w * 0.05, 1.02), 0.045);
  W.g.addBox({ x, z, w: L + 0.24, d: 0.14, y0: y, y1: y + 0.95, yaw, mat: 'wood', noTop: true });
  for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * 0.62, k = i + Math.abs(Math.round(x)); kit.bike({ x: x + u * c, y, z: z - u * s, yaw: yaw + (i % 2 ? Math.PI : 0), hang: 0.955, kind: PARK[k % PARK.length], color: PARK_COLORS[(k * 3) % PARK_COLORS.length] }); }
}

export function buildSummit(ctx, W, terr) {
  const { kit } = ctx, T = { W, kit, terr }, y = SUMMIT.y, cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
  // Kalkış platformu; ön kenarda iki, batıda bir iniş, doğuda çıkış rampası
  W.platform({ x: cx, z: cz, w: X1 - X0, d: Z1 - Z0, y: TOP, ground: terr });
  const roll = (from, dx, dz, w) => { const mid = [from[0] + dx * 0.42, TOP - 0.56, from[2] + dz * 0.42], low = [from[0] + dx * 0.8, TOP - 1.38, from[2] + dz * 0.8], end = [from[0] + dx, terr(from[0] + dx, from[2] + dz) + 0.03, from[2] + dz]; W.ramp([from[0], TOP, from[2]], mid, w, { ground: terr }); W.ramp(mid, low, w, { ground: terr }); W.ramp(low, end, w, { ground: terr }); };
  roll([-3, TOP, Z1], 0, 6.6, 2.8); roll([4.5, TOP, Z1], 0, 6.6, 3); roll([X0, TOP, -508], -6.6, 0, 3); W.ramp([18.2, terr(18.2, -508.6) + 0.02, -508.6], [X1, TOP, -508.6], 3.2, { ground: terr, rail: true });
  const R = (a, b) => W.rail([a[0], TOP, a[1]], [b[0], TOP, b[1]], 1); R([X0, Z0 + 0.06], [X1, Z0 + 0.06]); R([X0 + 0.06, Z0], [X0 + 0.06, -509.7]); R([X0 + 0.06, -506.3], [X0 + 0.06, Z1]); R([X1 - 0.06, Z0], [X1 - 0.06, -510.4]); R([X1 - 0.06, -506.8], [X1 - 0.06, Z1]);
  R([X0, Z1 - 0.06], [-4.6, Z1 - 0.06]); R([-1.4, Z1 - 0.06], [2.8, Z1 - 0.06]); R([6.2, Z1 - 0.06], [X1, Z1 - 0.06]);
  timberGate(T, { x: -3, z: Z1 - 0.12, w: 3.9, h: 3.5, y: TOP, text: 'Blackroot DH', sub: 'Expert · 404 m', bg: '#1d1f21', fg: '#ffd84a' }); timberGate(T, { x: 4.5, z: Z1 - 0.12, w: 3.9, h: 3.5, y: TOP, text: 'Wild Goose', sub: 'Freeride · 513 m', bg: '#c8302a', fg: '#fff4d8' }); timberGate(T, { x: X0 + 0.12, z: -508, w: 3.9, h: 3.5, y: TOP, yaw: -Math.PI / 2, text: 'Pine Flow', sub: 'Medium · 1065 m', bg: '#1f6fb5', fg: '#ffffff' });
  kit.bench({ x: 0.7, y: TOP, z: Z0 + 0.55, yaw: 0 }); kit.bench({ x: -4.6, y: TOP, z: Z0 + 0.55, yaw: 0 });
  // Bayraklar ve flamalar
  kit.flag({ x: X0 - 1.6, y: terr(X0 - 1.6, Z0 - 1), z: Z0 - 1, yaw: 0.6, h: 9, s: 1.5 }); const poles = [[X1 + 1.2, Z0 - 0.8, '#ffc629'], [X1 + 1.2, Z1 + 1.4, '#1f6fb5'], [X0 - 1.6, Z1 + 2.2, '#c8302a']]; for (const [px, pz, color] of poles) kit.flag({ x: px, y: terr(px, pz), z: pz, yaw: 0.6, h: 6.2, color });
  kit.bunting({ from: [X0 - 1.6, y + 7.4, Z0 - 1], to: [X1 + 1.2, y + 5.6, Z0 - 0.8], sag: 1 }); kit.bunting({ from: [X1 + 1.2, y + 5.6, Z0 - 0.8], to: [X1 + 1.2, y + 5.6, Z1 + 1.4], sag: 0.7 }); kit.bunting({ from: [X0 - 1.6, y + 5.6, Z1 + 2.2], to: [X0 - 1.6, y + 7.4, Z0 - 1], sag: 0.7 });
  // Servis durağı: yol sonunun kuzeyinde
  kit.shuttleVan({ x: 13.5, y: terr(13.5, -518.6), z: -518.6, yaw: Math.PI / 2, text: 'Shuttle' }); kit.streetSign({ x: 18.6, y: terr(18.6, -514.6), z: -514.6, yaw: 0, text: 'Summit Stop', wall: false }); bikeRack(T, 9.8, terr(9.8, -514.4), -514.4, 0, 4);
  // Seyir terası: güneybatıda, sahanlık yamaçtan taşar
  const vy = y + 0.18; W.platform({ x: -14, z: -489, w: 9, d: 7, y: vy, ground: terr }); for (const [a, b] of [[[-18.5, -492.5], [-18.5, -485.5]], [[-18.5, -485.5], [-9.5, -485.5]], [[-9.5, -485.5], [-9.5, -492.5]]]) W.rail([a[0], vy, a[1]], [b[0], vy, b[1]], 1);
  kit.bench({ x: -16.2, y: vy, z: -487, yaw: 0 }); kit.bench({ x: -12, y: vy, z: -487, yaw: 0 }); kit.sign({ x: -9.62, y: vy + 0.86, z: -489, yaw: -Math.PI / 2, w: 1.7, h: 0.42, style: 'trail', wall: true, text: 'Lookout 166 m', bg: '#ffc629' }); kit.planter({ x: -17.8, y: vy, z: -491.7, yaw: 0 });
  // Dağ kulübesi
  kit.house({ x: -7, z: -521.4, y: terr(-7, -521.4), w: 6.4, d: 5, floors: 1, yaw: 0, seed: 23, wall: 'stoneWall', roof: 'gable', foundation: 2, shop: { sign: 'Summit Café', awning: true, color: '#7c2f34' }, plain: ['back'] });
  kit.cafeTable({ x: -11.8, y: terr(-11.8, -517), z: -517, yaw: 0.3, chairs: 3 }); kit.crate({ x: -3, y: terr(-3, -519), z: -519, yaw: 0.2 }); kit.barrel({ x: -2.6, y: terr(-2.6, -520), z: -520 });
  // Aşağı meydan: bitiş alanı ve kasabaya inen yolun kapısı
  timberGate(T, { x: 0, z: -140.5, w: 9.4, h: 5, yaw: 0, text: 'Mount Cresta Trails', sub: 'Pine Flow · Blackroot DH · Wild Goose', bg: '#2f5a43', fg: '#ffeebf' });
  const fy = (x, z) => terr(x, z); kit.sign({ x: -9.5, y: fy(-9.5, -153.4), z: -153.4, yaw: 0.5, w: 2.6, h: 0.7, style: 'shop', text: 'Finish', sub: 'Slow down, road ahead', bg: '#1d1f21', fg: '#ffd84a' });
  for (const [x, z, c] of [[-8.5, -170.5, '#1f6fb5'], [7.5, -172, '#c8302a'], [-13, -157, '#ffc629']]) kit.flag({ x, y: fy(x, z), z, yaw: 0.4, h: 5.5, color: c }); kit.bench({ x: -11, y: fy(-11, -164.5), z: -164.5, yaw: Math.PI / 2 }); bikeRack(T, -10, fy(-10, -167.6), -167.6, Math.PI / 2, 3);
  // Hat başı ve yol kesişimi tabelaları
  const S = (Tr, s, off, o) => { const p = Tr.point(s, 0, 0), q = Tr.path.at(s), k = Tr.half(s) + off, sg = o.left ? 1 : -1, x = q.x + q.tz * k * sg, z = q.z - q.tx * k * sg; kit.sign({ style: 'trail', x, y: terr(x, z), z, yaw: p.yaw + Math.PI + (o.left ? 0.2 : -0.2), w: 1.3, h: 0.36, ...o }); };
  for (const [Tr, j, text, bg] of [[LINES.kaz, 'dam', mark('Barn'), '#c8302a'], [LINES.kaz, 'yolGap', mark('Road gap'), '#c8302a'], [LINES.kaz, 'kopruDrop', mark('Bridge'), '#c8302a'], [LINES.kaz, 'kutukGap', mark('Log gap'), '#c8302a'], [LINES.sarikiz, 'kayaDrop', mark('Rock'), '#1d1f21'], [LINES.sarikiz, 'kokStep', mark('Roots'), '#1d1f21'], [LINES.sarikiz, 'ahsapDrop', mark('Two metres'), '#1d1f21']]) { const J = Tr.jumps.find(q => q.key === j); S(Tr, J.sA - 9, 2, { text, bg }); }
  for (const [Tr, text, bg, off, L] of [[LINES.cam, 'Pine Flow', '#1f6fb5', 1.1, [30, 365, 665, 865]], [LINES.sarikiz, 'Blackroot DH', '#1d1f21', 2.4, [26, 204, 304]], [LINES.kaz, 'Wild Goose', '#c8302a', 1.6, [24, 212, 412]]]) L.forEach((s, i) => S(Tr, s, off, { text: i ? `${Math.round((Tr.length - s) / 100) * 100} m` : text, bg, left: i === 1 })); // başta hattın adı, sonra bitişe kalan yol
  damHut(T, terr);
}
/** Wild Goose'daki dam: çatı şeridinin altındaki taş ağıl. */
function damHut({ W, kit }, terr) {
  const Tr = LINES.kaz, J = Tr.jumps.find(j => j.key === 'dam'), d = Tr.decks.find(q => q.kind === 'roof'), n = 5, L = (d.s1 - d.s0), hw = d.w / 2 - 0.3;
  for (let i = 0; i < n; i++) { const s = d.s0 + 0.2 + (L - 0.35) * (i + 0.5) / n, o = Tr.path.at(s), yaw = Math.atan2(o.tx, o.tz), low = Math.min(...[-1, 1].map(k => terr(o.x + o.tz * hw * k, o.z - o.tx * hw * k))), top = Math.min(Tr.y(s - (L - 0.35) / n / 2), Tr.y(s + (L - 0.35) / n / 2)) - 0.16, b = { x: o.x, z: o.z, w: hw * 2, d: (L - 0.35) / n, y0: low - 0.8, y1: top, yaw }; W.b.box({ ...b, mat: 'stoneWall' }); W.g.addBox({ ...b, mat: 'stone', noTop: true }); }
  const s = d.s0 + L * 0.5, o = Tr.path.at(s), yaw = Math.atan2(o.tx, o.tz); for (const k of [1, -1]) { const x = o.x + o.tz * (hw + 0.02) * k, z = o.z - o.tx * (hw + 0.02) * k, g = terr(x, z), top = Tr.y(s) - 0.4, a = [x - o.tx * 0.45, z - o.tz * 0.45], b = [x + o.tx * 0.45, z + o.tz * 0.45], h = Math.min(top - g, 1.9); if (h < 1) continue; for (let i = 0; i < 4; i++) { const t = (i + 0.5) / 4; W.beam([a[0] + (b[0] - a[0]) * t, g - 0.1, a[1] + (b[1] - a[1]) * t], [a[0] + (b[0] - a[0]) * t, g + h, a[1] + (b[1] - a[1]) * t], 0.21, 0.07, 'plank', '#6d8fa8'); } W.beam([a[0] - o.tx * 0.1, g + h + 0.06, a[1] - o.tz * 0.1], [b[0] + o.tx * 0.1, g + h + 0.06, b[1] + o.tz * 0.1], 0.14, 0.14, 'wood'); }
  void kit; void J; void yaw;
}
