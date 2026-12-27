/**
 * Hazır sözlerin çizimleri (sıra net/codec.js CALLS): başın üstündeki levhada ve söz düğmelerinde aynı çizim. Yazı yoktur, her dilde aynıdır.
 * Beyaz dolgu, mürekkep kenar, düz çizgi: hem koyu düğmede hem beyaz levhada okunur. drawCall(g, k, x, y, s): ortası (x, y), kenarı s olan kareye çizer.
 */
const INK = '#14202b', TAU = Math.PI * 2;
const poly = (g, ...p) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); }, solid = (g, ...p) => { poly(g, ...p); g.stroke(); g.fill(); }, dark = (g, ...p) => { poly(g, ...p); g.fillStyle = INK; g.fill(); };
const ART = [
  g => { solid(g, -8, -3, -1, -19, 6, -17, 5, -5, 19, -5, 16, 17, -8, 17); dark(g, 7, 1, 16.6, 1, 16.3, 3.4, 7, 3.4); dark(g, 7, 7, 15.8, 7, 15.5, 9.4, 7, 9.4); g.fillStyle = '#fff'; solid(g, -20, -3, -12, -3, -12, 17, -20, 17); }, // Nice!: başparmak yukarı
  g => { solid(g, 1, -16, 21, 0, 1, 16, 1, 7, -8, 7, -8, -7, 1, -7); solid(g, -16, -7, -12, -7, -12, 7, -16, 7); solid(g, -22, -7, -19, -7, -19, 7, -22, 7); }, // Follow me: öndekinin çizgisi ve oku
  g => { // Race?: damalı bayrak
    solid(g, -16, -19, -12, -19, -12, 20, -16, 20); solid(g, -12, -17, 19, -17, 15, 5, -12, 5); g.fillStyle = INK; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2 === 0) { const x = -12 + i * 7 - j * 0.6, y = -17 + j * 7.34; poly(g, x, y, x + 7, y, x + 6.4, y + 7.34, x - 0.6, y + 7.34); g.fill(); }
  },
  g => { solid(g, -10, 9, -19, -2, -15, -6, -9, -1, -9, -16, -4, -16, -4, -20, 1.5, -20, 1.5, -18, 7, -18, 7, -14, 12.5, -14, 12.5, 9, 7, 19, -4, 19); g.fillStyle = INK; for (const x of [-4.6, 0.9, 6.4]) g.fillRect(x, -13, 1.6, 12); }, // Wait: açık el
  g => { g.lineCap = 'butt'; for (const [w, c] of [[11, INK], [6, '#fff']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.arc(0, 2, 13, -0.25 * (w > 6 ? 1.4 : 1), TAU * 0.76); g.stroke(); } g.lineWidth = 3; g.strokeStyle = INK; solid(g, -4, -23, 14, -11, -4, 1); }, // Again!: başa dönen ok
  g => { g.beginPath(); g.arc(0, -13, 6.5, 0, TAU); g.stroke(); g.fill(); solid(g, -7, -4, 7, -4, 18, 9, 14, 13, 7, 7, 7, 20, -7, 20, -7, 7, -14, 13, -18, 9); }, // Sorry: iki kolu açık duran
];
export function drawCall(g, k, x, y, s) { if (!ART[k]) return; g.save(); g.translate(x, y); g.scale(s / 48, s / 48); g.lineJoin = 'miter'; g.lineWidth = 4; g.strokeStyle = INK; g.fillStyle = '#fff'; ART[k](g); g.restore(); }
