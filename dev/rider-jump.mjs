// node dev/rider-jump.mjs [hareket] : kare başına en çok kayan kemik; ikinci argüman 0/1 kol ayrıntısı
import { createRider } from '../src/models/rider.js'; import { createBike } from '../src/models/bike.js'; import { PRO_LOADOUT } from '../src/data/catalog.js'; import { B } from '../src/models/rider-rig.js';
const N = Object.keys(B), nm = i => (i < 34 ? N[i] : N[i - 28] + 'R'), f = v => v.toArray().map(x => x.toFixed(2)).join(' ');
for (const id of process.argv[2] ? [process.argv[2]] : ['barspin', 'tailwhip', 'nohander', 'superman', 'cancan', 'nofoot', 'tabletop', 'xup', 'onehand', 'whip']) {
  const r = createRider(PRO_LOADOUT, { lod: 1 }), b = createBike(PRO_LOADOUT, { lod: 1 }); b.update({ dt: 0 }); const p = { dt: 1 / 60, mode: 'ride', bike: b, crouch: 0, fore: 0, grounded: true, speed: 8 }; for (let i = 0; i < 30; i++) r.update(p); let prev = r.rig.pos.map(v => v.clone()), top = [];
  for (let i = 0; i < 80; i++) {
    const k = i < 40 ? Math.min(1, i / 11) : Math.max(0, 1 - (i - 40) / 11), spin = Math.min(1, i / 40) * Math.PI * 2; b.update({ barspin: id === 'barspin' ? spin % (Math.PI * 2) : id === 'xup' ? k * 2 : 0, whip: id === 'tailwhip' ? spin % (Math.PI * 2) : 0, table: id === 'tabletop' ? k * 1.25 : 0 });
    r.update({ ...p, grounded: false, airTime: 0.5, trick: k ? { id, k } : null }); const d = r.rig.pos.map((v, j) => [v.distanceTo(prev[j]), j]).sort((a, c) => c[0] - a[0])[0]; top.push([d[0], i, nm(d[1])]); prev = r.rig.pos.map(v => v.clone());
    if (process.argv[3]) { const J = r.rig.J, s = +process.argv[3] - 1; if (i < 16) console.log(i, 'S', f(J.S[s]), 'E', f(J.E[s]), 'W', f(J.W[s]), 'pole', f(J.armPole[s]), 'gol', f(r.pose.gw[s]), 'SW', J.S[s].distanceTo(J.W[s]).toFixed(2)); }
  }
  console.log(id, top.sort((a, c) => c[0] - a[0]).slice(0, 4).map(q => `${q[2]}@${q[1]} ${q[0].toFixed(2)}`).join('  '));
}
