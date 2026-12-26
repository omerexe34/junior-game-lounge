// Bir noktadaki katıyı kim koydu? node ... kim.mjs <kök> x z [yarıçap]
const root = process.argv[2], X = +process.argv[3], Z = +process.argv[4], Rr = +(process.argv[5] || 0.6);
const { Ground } = await import(root + '/src/core/ground.js');
for (const k of ['addBox', 'addProfile', 'addCylinder']) { const f = Ground.prototype[k]; Ground.prototype[k] = function (o) { if (Math.abs(o.x - X) < Rr && Math.abs(o.z - Z) < Rr) console.log(k, JSON.stringify(o).slice(0, 200), new Error().stack.split('\n').slice(2, 8).map(l => l.trim().replace(/^at /, '').replace(/file:\/\/.*\/src\//, '')).join(' < ')); return f.call(this, o); }; }
const { buildHeadless } = await import(root + '/dev/town-headless.mjs'), { createKit } = await import(root + '/src/world/kit.js'); buildHeadless(createKit);
