/** Maçka üçlüsünün film şeridi: aynı hızla gelen iki sürücü yandan üst üste çizilir; üst satır basılı tutup kenarda bırakan, alt satır kısa basan. Tarayıcı istemez.
 *  node --import ./tools/node-assets.mjs dev/harita/macka-serit.mjs <çıktı.png> [üçlü 0|2] [düzey] [bisiklet] */
import { Scene, Vector3 } from 'three'; import { createAvatar } from '../../src/game/avatar.js'; import { DEFAULT_LOADOUT } from '../../src/data/catalog.js'; import { createGame, DT } from '../../tests/feel-bots.mjs';
import { AXIS, MACKA_STAIRS, PARTS, surfY } from '../../src/world/macka-plan.js'; import { W, BAS } from './macka.mjs'; import { Kare, bikeMesh, riderMesh } from '../serit-ciz.mjs';
const [, , out, no = '0', level = 'normal', bike = DEFAULT_LOADOUT.bike] = process.argv, st = MACKA_STAIRS[+no], z0 = st.z - 5, z1 = st.bottom.z + 7, w = 2000, h = 680, F = new Kare(w, h * 2), lo = { ...DEFAULT_LOADOUT, bike };
const kesit = (() => { const p = [], I = [], X = AXIS + 0.12; const kat = (z, y) => { const n = p.length / 3; p.push(X, y, z, X, y - 40, z, X + 4, y, z); return n; }; let q = null; const dik = (z, y) => { const n = kat(z, y); if (q !== null) I.push(q, n, q + 1, n, n + 1, q + 1, q, q + 2, n, n, q + 2, n + 2); q = n; };
  return { p, I, dik }; })();
for (const p of PARTS) { if (p.z1 < z0 - 12 || p.z0 > z1 + 12) continue; const n = p.steps, m = n || 60; for (let i = 0; i < m; i++) { const a = p.z0 + (p.z1 - p.z0) * i / m, b = p.z0 + (p.z1 - p.z0) * (i + 1) / m; if (n) { const y = p.yTop - (p.yTop - p.yBot) * (i + 1) / n; kesit.dik(a + 0.001, y); kesit.dik(b, y); } else { kesit.dik(a + 0.001, surfY(a + 0.002)); kesit.dik(b, surfY(b - 0.002)); } } }
for (const [row, bas] of [[0, 'uzun'], [1, 'kisa']]) {
  const g = createGame(W, { level, lo }), P = g.P, A = createAvatar({ scene: new Scene(), ground: g.ground, quality: { level: 'low' }, player: P, loadout: lo, cam: { yaw: 0 }, fx: { scrape() {} }, isDemo: () => false }), mid = (z0 + z1) / 2, cam = [new Vector3(AXIS - 60, surfY(mid) + 1.7, mid), new Vector3(AXIS, surfY(mid) + 0.8, mid)];
  F.look([0, h * row, w, h], ...cam, Math.atan((z1 - z0) / 2 / 60 * h / w) * 2 * 180 / Math.PI); F.mesh(new Float32Array(kesit.p), kesit.I, () => [0.74, 0.4, 0.3]);
  g.ph.place(AXIS, surfY(st.z - 36), st.z - 36, 0, +no ? 13.4 : 11.6); let next = z0 + 0.5, t = 0; for (; t < 9 && P.pos.z < z1 - 0.5; t += DT) {
    const due = (st.z - P.pos.z) / Math.max(1, P.speed); g.frame({ pedal: true, moveY: 1, jump: due > 0 && due < BAS[bas], steer: Math.max(-1, Math.min(1, (AXIS - P.pos.x) * 0.35 - Math.sin(P.yaw) * 2.5)) }); A.pose(DT);
    if (P.pos.z < next) continue; next += 2.05; A.vf.updateMatrixWorld(true); F.mesh(...bikeMesh(A.bike, A.vf.matrixWorld)); for (const q of riderMesh(A.rider, A.rider.group.matrixWorld)) F.mesh(...q);
  }
  console.log(bas, g.log.filter(e => ['transfer', 'crash', 'land'].includes(e.k)).map(e => `${e.k} ${e.id || ''} ${e.airTime ? e.airTime.toFixed(2) + ' sn' : ''}`).join(' | '));
} F.save(out);
