// Her hattı oyunun kendi fiziği, yardımı ve acemi sürücüyle iner. node --import ./tools/node-assets.mjs surus.mjs <kök> [düzey] [tohum sayısı] [hatlar]
const root = process.argv[2], level = process.argv[3] || 'kolay', N = +(process.argv[4] || 3), only = (process.argv[5] || '').split(',').filter(Boolean);
const { makeWorld } = await import(root + '/tests/feel-world.mjs'), B = await import(root + '/tests/feel-bots.mjs'), P = await import(root + '/src/world/town-plan.js');
const W = makeWorld(); const { createGame, novice, casual, follower, DT } = B;
const stairAt = (x, y, z) => P.STAIRS.find(s => { const q = Math.min(s.top.z, s.bottom.z), w = Math.max(s.top.z, s.bottom.z), a = Math.min(s.top.x, s.bottom.x), b = Math.max(s.top.x, s.bottom.x); return x > a - s.w / 2 && x < b + s.w / 2 && z > q && z < w && y < s.top.y + 1 && y > s.bottom.y - 1; });
for (const l of P.LINES) { if (only.length && !only.includes(l.id)) continue;
  for (let k = 0; k < N; k++) for (const kind of ['usta', 'acemi']) {
    const g = createGame(W, { level }), T = l.pts, f = follower(T, 7), yaw = Math.atan2(T[1][0] - T[0][0], T[1][1] - T[0][1]); g.ph.place(T[0][0], W.ground.height(T[0][0], T[0][1], 90), T[0][1], yaw, 2);
    const drive = kind === 'usta' ? novice(g, f, { seed: 9 + k, reaction: 0.1, wobble: 4 + k * 3, jumps: false, tricks: false, rescue: false }) : novice(g, f, { seed: 40 + k * 17 }); let t = 0, vmax = 0, air = 0;
    for (; t < 150 && f.s < f.L - 6; t += DT) { g.frame(drive()); vmax = Math.max(vmax, g.P.speed); if (g.P.airborne) air += DT; }
    const c = g.log.filter(e => e.k === 'crash'), land = g.log.filter(e => e.k === 'land'), big = land.filter(e => (e.air ?? e.time ?? 0) > 0.5);
    console.log(l.id, l.name.padEnd(12), kind, k, `${t.toFixed(1)} sn ${f.s >= f.L - 6 ? 'bitti' : 'KALDI @' + g.P.pos.x.toFixed(0) + ',' + g.P.pos.y.toFixed(0) + ',' + g.P.pos.z.toFixed(0)}`, `en hızlı ${vmax.toFixed(1)}`, `hava ${air.toFixed(1)} sn`, `iniş ${land.length} (uzun ${big.length})`, `transfer ${g.count.transfer || 0}`, c.length ? 'DÜŞÜŞ ' + c.map(e => `${e.reason}@${e.pos.x.toFixed(0)},${e.pos.y.toFixed(0)},${e.pos.z.toFixed(0)}`).join(' ') : '');
    if (k === 0 && kind === 'usta' && land[0]) console.log('   ', Object.keys(land[0]).join(' '));
  } }
