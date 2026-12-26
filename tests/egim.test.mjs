// Telefonu eğerek yönlenme: algılayıcıdan yöne giden hesap (ui/tilt.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTilt, leanSteer, wheelAngle } from '../src/ui/tilt.js';

const DEG = 180 / Math.PI;
/** Yatay tutulan telefon: ekran geriye `back` derece yatık, direksiyon gibi `turn` derece sağa çevrili. Sensörün vereceği beta/gamma. */
function held(turn, back, angle) {
  const r = turn / DEG, b = back / DEG, ux = -Math.sin(r) * Math.cos(b), uy = Math.cos(r) * Math.cos(b), uz = Math.sin(b), a = angle / DEG; // yerin yukarısı ekranda, sonra telefonda
  const x = ux * Math.cos(a) + uy * Math.sin(a), y = -ux * Math.sin(a) + uy * Math.cos(a); return [Math.asin(y) * DEG, Math.atan2(-x, uz) * DEG];
}
test('iki yatay yönde ve dik tutuşta da: sağa çevrilen telefon sağa döner, açı sıçramaz', () => {
  for (const angle of [90, 270]) for (const back of [2, 30, 60, 85]) { let was = null; for (let turn = -40; turn <= 40; turn += 2) { const q = wheelAngle(...held(turn, back, angle), angle); if (Math.abs(turn) > 4) assert.equal(Math.sign(q), Math.sign(turn), `${angle} ${back} ${turn}: ${q}`); if (was !== null) assert.ok(q >= was - 1e-6 && q - was < 4, 'sıçrama'); was = q; } }
});
test('sıfır sürüş başlarken alınır; titreme yön vermez, sertlik açıyı kısaltır, seçili değilken susar', () => {
  const on = {}, win = { screen: { orientation: { angle: 90 } }, addEventListener: (k, f) => { on[k] = f; }, removeEventListener: k => { delete on[k]; } }, T = createTilt(win), feed = turn => { const [beta, gamma] = held(turn, 30, 90); on.deviceorientation?.({ beta, gamma }); }, run = () => { let v = 0; for (let i = 0; i < 40; i++) v = T.value(1 / 60, 1); return v; };
  let told = 0; T.probe(() => { told++; }); on.deviceorientation({ beta: null, gamma: null }); assert.equal(told, 0, 'boş veri algılayıcı sayılmaz'); feed(0); assert.equal(told, 1); assert.ok(!on.deviceorientation, 'seçilmediyse dinlemez');
  T.use(true); feed(8); assert.equal(run(), 0, 'yamuk tutuş düzdür'); feed(9); assert.ok(Math.abs(run()) < 0.01); feed(40); assert.ok(run() > 0.95); feed(-30); assert.ok(run() < -0.95); T.level(); assert.equal(run(), 0);
  assert.ok(leanSteer(10, 1.5) > leanSteer(10, 1) && leanSteer(10, 1) > leanSteer(10, 0.6)); T.use(false); assert.equal(run(), 0);
});
