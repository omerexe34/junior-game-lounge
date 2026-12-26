const root = process.argv[2]; const F = await import(root + '/tests/feel-world.mjs'), { rider, rng, makeWorld } = F, W = makeWorld(), { ground, world } = W;
const R = rng(+(process.argv[3] || 4242)), starts = [...world.zones, ...world.transfers.map(t => t.from)].filter(q => q.z > -140), N = +(process.argv[4] || 200); let bad = 0; const why = {};
for (let q = 0; q < N; q++) {
  const s = starts[Math.floor(R() * starts.length)], r = rider(ground), { ph, p } = r, y = ground.height(s.x, s.z, (s.y ?? 80) + 1); ph.place(s.x, y, s.z, R() * 6.28, 0); let steer = 0, n = 0, jump = 0, brake = 0; const tr = []; let hit = false;
  r.run(12, () => { if (--n < 0) { n = 15 + R() * 60; steer = R() < 0.45 ? 0 : R() * 2 - 1; jump = R() < 0.15 ? 14 : 0; brake = R() < 0.12 ? 1 : 0; } jump--;
    const h = ground.height(p.pos.x, p.pos.z, p.pos.y + 1.2); tr.push(`${p.pos.x.toFixed(2)},${p.pos.y.toFixed(2)},${p.pos.z.toFixed(2)} z${h.toFixed(1)} ${p.mode} ${p.grounded ? 'yerde' : 'hava'} v${p.speed.toFixed(1)}`); if (!(p.pos.y > h - 0.9)) { hit = true; return false; } if (p.mode === 'crash') return false; return { pedal: !brake, brake, steer, jump: jump > 0 }; });
  if (hit) { bad++; console.log('##', q, tr.slice(-14).filter((_, i) => i % 2 === 1).join('\n   ')); }
  const c = r.crash(); if (c) why[c.reason] = (why[c.reason] || 0) + 1;
}
console.log('yer altı', bad, '/', N, JSON.stringify(why));
