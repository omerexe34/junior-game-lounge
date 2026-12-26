/**
 * Hazır sözlerin çizimleri (sıra net/codec.js CALLS): başın üstündeki levhada ve söz düğmelerinde aynı çizim. Yazı yoktur, her dilde aynıdır.
 * drawCall(g, k, x, y, s): ortası (x, y), kenarı s olan kareye çizer.
 */
const INK = '#14202b', SUN = '#ffc629', TAU = Math.PI * 2;
const ART = [
  g => { // Nice!: başparmak yukarı
    g.beginPath(); g.moveTo(-8, -1); g.lineTo(-1, -17); g.quadraticCurveTo(7, -17, 5, -9); g.lineTo(4, -4); g.lineTo(15, -4); g.quadraticCurveTo(20, -3, 18, 3); g.quadraticCurveTo(19, 6, 17, 8); g.quadraticCurveTo(17, 11, 15, 12); g.quadraticCurveTo(14, 17, 9, 17); g.lineTo(-8, 15); g.closePath(); g.fill(); g.stroke(); g.fillStyle = INK; g.fillRect(-19, -3, 8, 20);
  },
  g => { // Follow me: öndekinin çizgisi ve oku
    g.beginPath(); g.moveTo(1, -16); g.lineTo(20, 0); g.lineTo(1, 16); g.lineTo(1, 7); g.lineTo(-8, 7); g.lineTo(-8, -7); g.lineTo(1, -7); g.closePath(); g.fill(); g.stroke(); g.fillStyle = INK; g.fillRect(-15, -7, 4, 14); g.fillRect(-21, -7, 3, 14);
  },
  g => { // Race?: damalı bayrak
    g.beginPath(); g.moveTo(-13, 20); g.lineTo(-13, -18); g.stroke(); g.fillStyle = '#fff'; g.fillRect(-13, -17, 30, 22); g.fillStyle = INK; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2 === 0) g.fillRect(-13 + i * 7.5, -17 + j * 7.34, 7.5, 7.34); g.strokeRect(-13, -17, 30, 22);
  },
  g => { // Wait: açık el
    g.beginPath(); g.moveTo(-10, 8); g.lineTo(-18, -1); g.quadraticCurveTo(-18, -6, -13, -4); g.lineTo(-9, 0); for (const [x, y] of [[-9, -14], [-3.5, -18], [2, -17], [7.5, -13]]) { g.lineTo(x, y); g.quadraticCurveTo(x + 2.75, y - 4, x + 5.5, y); g.lineTo(x + 5.5, -3); } g.lineTo(13, 8); g.quadraticCurveTo(11, 19, 1, 19); g.quadraticCurveTo(-6, 19, -10, 8); g.closePath(); g.fill(); g.stroke();
  },
  g => { // Again!: başa dönen ok
    g.lineWidth = 12; g.beginPath(); g.arc(0, 1, 12.5, -0.2, TAU * 0.78); g.stroke(); g.lineWidth = 6; g.strokeStyle = SUN; g.beginPath(); g.arc(0, 1, 12.5, -0.15, TAU * 0.78); g.stroke(); g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(-5, -22); g.lineTo(13, -12); g.lineTo(-4, -2); g.closePath(); g.fill(); g.stroke();
  },
  g => { // Sorry: mahcup yüz, alnında ter
    g.beginPath(); g.arc(0, 1, 17, 0, TAU); g.fill(); g.stroke(); g.fillStyle = INK; for (const s of [-1, 1]) { g.beginPath(); g.arc(s * 6, 1, 2.4, 0, TAU); g.fill(); g.beginPath(); g.moveTo(s * 3.5, -7); g.lineTo(s * 9.5, -4.5); g.stroke(); } g.beginPath(); g.moveTo(-6, 11); g.quadraticCurveTo(0, 6.5, 6, 11); g.stroke(); g.fillStyle = '#5fb4e0'; g.lineWidth = 2; g.beginPath(); g.moveTo(17, -18); g.quadraticCurveTo(23, -9, 17, -8); g.quadraticCurveTo(11, -9, 17, -18); g.closePath(); g.fill(); g.stroke();
  },
];
export function drawCall(g, k, x, y, s) { if (!ART[k]) return; g.save(); g.translate(x, y); g.scale(s / 48, s / 48); g.lineJoin = g.lineCap = 'round'; g.lineWidth = 3; g.strokeStyle = INK; g.fillStyle = SUN; ART[k](g); g.restore(); }
