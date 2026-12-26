import { lerp, rng } from '../core/math.js';
import { mark } from '../i18n/index.js';
import { TOWER, KONT, pitY } from './mountain-park-plan.js';
import { timberGate, bikeRack } from './mountain-summit.js';
/** Bike park donanımı: kapı, kalkış kulesi, konteyner transferi, taş bloklar, ocak vinci, buluşma alanı. */
export const KONTEYNER = { x: KONT.x, top: KONT.top, from: { z: -76 }, to: { z: -66.2 } };
export const PARK_KEEP = [{ x: 170, z: -58, r: 11 }, { x: 207, z: -98, r: 5 }, { x: 207, z: -82, r: 8 }, { x: 207, z: -62, r: 8 }, { x: 238, z: -113, r: 8 }, { x: 226, z: -119, r: 6 }, { x: 168, z: -77, r: 12 }, { x: 144, z: -45, r: 8 }];
const YEL = ['#f0d79c', '#e6c886', '#f5e2b4', '#dcbc78'];

export function buildPark(ctx, W, terr) {
  const { kit, batch, ground } = ctx, T = { W, kit, terr }, r = rng(4242);
  timberGate(T, { x: 144.5, z: -45, w: 9.6, h: 5, yaw: -Math.PI / 2, text: 'The Quarry', sub: 'Helmet on, wait your turn', bg: '#c78a1e', fg: '#23201a' });
  // Kalkış kulesi: The Big Line
  const ty = TOWER.y, z = -113.1; W.platform({ x: 244, z, w: 5, d: 2.3, y: ty, ground: terr }); W.ramp([228.6, terr(228.6, z) + 0.02, z], [241.5, ty, z], 2.2, { ground: terr, rail: true });
  W.rail([241.5, ty, z - 1.1], [246.5, ty, z - 1.1], 1); W.rail([246.44, ty, z - 1.15], [246.44, ty, z + 1.15], 1); W.rail([241.5, ty, z + 1.1], [242.4, ty, z + 1.1], 1); W.rail([245.6, ty, z + 1.1], [246.5, ty, z + 1.1], 1);
  const G = (x, text, sub, bg, z = -108.4, w = 4.2) => timberGate(T, { x, z, w, h: 3.4, yaw: Math.PI, text, sub, bg, fg: '#fff4d8' }); G(257, mark('Middle Line'), mark('5 jumps'), '#1f6fb5'); G(272.7, mark('Slalom'), mark('Berms · race'), '#2f8a4a', -104.6, 9.6); // yarışın bez takı kapının 3,4 m gerisinde
  W.post(242.1, -111.95, ty - 0.1, ty + 3.6, 0.12); W.post(245.9, -111.95, ty - 0.1, ty + 3.6, 0.12); W.log([241.7, ty + 3.5, -111.95], [246.3, ty + 3.5, -111.95], 0.11); kit.sign({ x: 244, y: ty + 2.95, z: -112.1, yaw: Math.PI, w: 3.2, h: 0.7, wall: true, style: 'shop', text: 'The Big Line', sub: 'Giant jumps', bg: '#1d1f21', fg: '#ffd84a' }); kit.sign({ x: 244, y: ty + 2.95, z: -111.8, yaw: 0, w: 3.2, h: 0.7, wall: true, style: 'shop', text: 'The Big Line', sub: 'Giant jumps', bg: '#1d1f21', fg: '#ffd84a' });
  // Drop, konteyner ve gösteri rampası tabelaları
  for (const [x, text, bg] of [[181.6, mark('Drop 1 m'), '#2f8a4a'], [188.6, mark('Drop 2 m'), '#1f6fb5'], [195.4, mark('Drop 3.5 m'), '#1d1f21'], [204.6, mark('Containers'), '#c8302a'], [212.6, mark('Mega Ramp'), '#1d1f21']]) kit.sign({ x, y: terr(x, -108.2), z: -108.2, yaw: Math.PI, w: 1.3, h: 0.36, style: 'trail', text, bg });
  containers(ctx, W, terr);
  // Ocak artığı taş bloklar ve ahşap vinç
  const block = (x, zz, y, w, d, h, yaw) => { batch.box({ x, z: zz, w, d, y0: y, y1: y + h, yaw, mat: 'rock', color: YEL[r.int(0, 3)] }); ground.addBox({ x, z: zz, w, d, y0: y, y1: y + h, yaw, mat: 'stone' }); };
  for (const [x, zz, n] of [[164.5, -80, 3], [168, -82.4, 2], [172.6, -81, 3], [164, -74.6, 2], [221.6, -36, 2], [222.4, -28.4, 3], [165, -65.6, 1]]) { let y = terr(x, zz) - 0.15; for (let i = 0; i < n; i++) { const h = r.range(0.75, 1.05); block(x + r.range(-0.15, 0.15), zz + r.range(-0.15, 0.15), y, lerp(2.4, 1.5, i / 3), lerp(1.7, 1.2, i / 3), h, r.range(-0.2, 0.2)); y += h; } if (n > 1) block(x + 2.1, zz + 0.4, terr(x + 2.1, zz + 0.4) - 0.1, 1.1, 1.2, 0.8, r.range(-0.4, 0.4)); }
  derrick(W, terr, 172, -75.4);
  // Buluşma alanı
  const g = (x, zz) => terr(x, zz); kit.kiosk({ x: 169, y: g(169, -61.5), z: -61.5, yaw: 0, sign: 'Quarry Kiosk', sub: 'Toasties · Drinks · Tubes', color: '#c78a1e' }); kit.shuttleVan({ x: 176.6, y: g(176.6, -61), z: -61, yaw: Math.PI / 2, text: 'Park Shuttle' }); kit.streetSign({ x: 172.6, y: g(172.6, -56), z: -56, yaw: Math.PI, text: 'Quarry Stop', wall: false });
  kit.cafeTable({ x: 166.4, y: g(166.4, -58), z: -58, yaw: 0.4, umbrella: true, seed: 5 }); kit.cafeTable({ x: 170, y: g(170, -56.8), z: -56.8, yaw: 1, chairs: 3, seed: 6 }); bikeRack(T, 163.6, g(163.6, -61.2), -61.2, Math.PI / 2, 4); kit.bin({ x: 167, y: g(167, -61.4), z: -61.4 });
  kit.billboard({ x: 218.4, y: g(218.4, -6.4), z: -6.4, yaw: Math.PI, w: 6, h: 2.8, text: 'Flying is free, landing is up to you', sub: 'The Bike Shop, Market' });
  for (const [x, zz, c] of [[162.4, -53.6, '#c8302a'], [179.4, -57, '#ffc629'], [250.6, -110.4, '#1f6fb5'], [263.6, -110.4, '#2f8a4a'], [211.4, -106, '#c8302a']]) kit.flag({ x, y: g(x, zz), z: zz, yaw: 0.5, h: 5.6, color: c }); kit.bunting({ from: [250.6, g(250.6, -110.4) + 5.2, -110.4], to: [263.6, g(263.6, -110.4) + 5.2, -110.4], sag: 0.7 });
  // Seyirci tribünü: sıraların batısında üç basamak
  for (let i = 0; i < 3; i++) { const x = 236.6 - i * 0.9, zz = -36, gy = Math.max(terr(236.6, -39), terr(236.6, -33), terr(234.8, -36)) + 0.35 + i * 0.4; W.platform({ x, z: zz, w: 0.86, d: 8, y: gy, ground: terr, thick: 0.12, brace: false }); }
}
/** Konteynerden konteynere: ahşap iniş, üst üste dört konteyner, boşluk, tek konteyner, toprak iniş. */
function containers({ kit, batch, ground }, W, terr) {
  const x = KONTEYNER.x, b = pitY(-82), top = b + 5.18, C = ['#2b6f8f', '#c8502b', '#d9a02c', '#3f7a5c', '#8a2f34']; let k = 0;
  for (const zz of [-85.1, -79.03]) for (const l of [0, 1]) kit.container({ x, y: b + l * 2.59 + 0.0, z: zz, yaw: 0, color: C[k++], text: ['SCALARA FREIGHT', 'HARBOUR LINES', 'OLIVE COAST', 'CRESTA CARGO'][k - 1] });
  for (const s of [-1, 1]) W.rail([x + s * 1.24, top, -88], [x + s * 1.24, top, -79.5], 0.9);
  // Karşı konteyner: taş kaide üstünde
  const zB = -69.1, base = 1.45, yB = pitY(zB) + base; batch.box({ x, z: zB, w: 2.8, d: 6.4, y0: pitY(zB) - 0.6, y1: yB, mat: 'stoneWall', top: 'rock', color: '#f0d79c', topColor: '#f0d79c' }); ground.addBox({ x, z: zB, w: 2.8, d: 6.4, y0: pitY(zB) - 0.6, y1: yB, mat: 'stone' }); kit.container({ x, y: yB, z: zB, yaw: 0, color: C[4], text: 'HOP OVER' });
  dirtWedge({ batch, ground }, x, -65.9, -50.4, yB + 2.59 - 0.1, z => pitY(z) + 0.02, 3.4, terr);
}
/** z boyunca alçalan toprak iniş; çizim ve çarpışma aynı ağ. */
function dirtWedge({ batch, ground }, x, z0, z1, y0, floor, w, terr) {
  const P = [], U = [], I = [], n = 16, us = [-1.75, -1.05, -0.95, -0.5, 0, 0.5, 0.95, 1.05, 1.75], h0 = y0 - floor(z0), m = us.length;
  const drop = t => { const q = 0.72; return t < q ? 1 - t / q * 0.86 : 0.14 * (1 - (t - q) / (1 - q)) ** 2; };
  for (let i = 0; i <= n; i++) { const t = i / n, z = lerp(z0, z1, t), y = floor(z) + h0 * drop(t); us.forEach((u, k) => { const e = Math.abs(u) > 1.2, px = x + u * w / 2; P.push(px, e ? terr(px, z) - 0.25 : y - (Math.abs(u) > 1 ? 0.12 : 0) + 0.05 * u * u, z); U.push(px, z); }); if (i) for (let k = 0; k < m - 1; k++) { const a = (i - 1) * m + k, b = a + m; I.push(a, b, b + 1, a, b + 1, a + 1); } }
  const back = P.length / 3; for (let k = 0; k < m; k++) { const px = P[k * 3]; P.push(px, P[k * 3 + 1], z0, px, terr(px, z0) - 0.6, z0); U.push(px, P[k * 3 + 1], px, terr(px, z0) - 0.6); if (k) { const q = back + k * 2; I.push(q - 2, q, q - 1, q, q + 1, q - 1); } } // arka yüz ilk kesitle aynı köşeleri kullanır
  batch.surface(P, I, U, 'dirt', '#fff'); ground.addSurface(P, I, 'dirt', 'konteyner-inis');
}
/** Eski ocak vinci: direk, payandalar, bom ve taş blok. */
function derrick(W, terr, x, z) {
  const y = terr(x, z), H = 9.5, tip = [x + 5.2, y + 7.4, z + 2.4]; W.log([x, y - 0.5, z], [x, y + H, z], 0.2, 'wood', '#b99870'); W.g.addCylinder({ x, z, r: 0.24, y0: y - 0.5, y1: y + H, mat: 'wood', noTop: true }); W.log([x, y + 0.9, z], tip, 0.14, 'wood', '#b99870');
  for (const [a, b] of [[-3.4, -2.2], [-3, 3.2]]) { const g = terr(x + a, z + b); W.log([x + a, g - 0.3, z + b], [x, y + H * 0.82, z], 0.11, 'wood', '#a88962'); W.g.addCylinder({ x: x + a, z: z + b, r: 0.16, y0: g - 0.3, y1: g + 1.6, mat: 'wood', noTop: true }); }
  W.beam([x, y + H - 0.2, z], tip, 0.03, 0.03, 'metal', '#5a5f62'); W.beam(tip, [tip[0], y + 3.2, tip[2]], 0.03, 0.03, 'metal', '#5a5f62'); W.b.box({ x: tip[0], z: tip[2], w: 1.5, d: 1.1, y0: y + 2.3, y1: y + 3.2, yaw: 0.4, mat: 'rock', color: YEL[0], bottom: true }); W.g.addBox({ x: tip[0], z: tip[2], w: 1.5, d: 1.1, y0: y + 2.3, y1: y + 3.2, yaw: 0.4, mat: 'stone' });
}
export const parkSpot = () => { const x = 172.5, z = -53.6; return { x, z, yaw: Math.PI }; };
