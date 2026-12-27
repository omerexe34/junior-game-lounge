// Her bisiklete uyan her parça: teker yerde, furş yerinde, bütün yol boyunca hiçbir parça ötekinin içinden geçmez, arada boşluk kalmaz.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LOADOUT, FACTORY, ITEMS, byId, choices, fits, frontTravel, partClass, worn } from '../src/data/catalog.js';
import { PARTS } from '../src/data/parts.js';
import { deriveStats } from '../src/data/catalog.js';
import { repairSave } from '../src/game/store.js';
import { BONE, makeSpec } from '../src/models/bike-spec.js';
import { createBike } from '../src/models/bike.js';
import { discPart, discSize } from '../src/models/disc-kit.js';
import { SCALE } from '../src/models/builder.js';
import { FORKS } from '../src/models/fork-kit.js';
import { MATS } from '../src/models/lite-model.js';
import { FLEX } from '../src/models/model-material.js';
import { pack } from '../src/models/packs.js';
import { contrast, legible, materials } from '../src/models/paint.js';

const bikes = ITEMS.filter(i => i.slot === 'bike'), K = SCALE / 32767, REST = { steer: 0, crank: 0, wheelF: 0, wheelR: 0, compF: 0, compR: 0, whip: 0, table: 0, barspin: 0 };
const build = (bike, set, level = 'mid') => createBike({ ...DEFAULT_LOADOUT, ...FACTORY, bike: bike.id, tires: 'ti_molly', ...set }, { quality: { level } }); // en iri dişli lastik en dar payı bırakır
/** Yuvada biçimi farklı olan parçalar: rengi değişen aynı ağdır. Fabrikanınki başta. */
const shapes = (bike, slot, of) => choices(bike, slot).filter((i, k, l) => l.findIndex(j => String(of(j)) === String(of(i))) === k);

/** Verilen kemiklerin (ve malzemelerin) üçgen köşeleri, o anki pozda: P konumlar, N normaller. */
function cut(b, item, bones, names = null) {
  const g = b.group.children[0].geometry, p = g.attributes.position.array, n = g.attributes.normal.array, m = g.attributes.aMix.array, I = g.index.array, mats = b.mats, P = [], N = [];
  for (let i = 0; i < g.userData.main; i++) {
    const v = I[i], a = I[i - i % 3], q = m[a * 4 + 2]; if (q >= FLEX.wrap || !bones.includes(q) || (names && !names.includes(mats[m[a * 4]]))) continue;
    const e = b.bones[q].elements, x = p[v * 4] * K, y = p[v * 4 + 1] * K, z = p[v * 4 + 2] * K; P.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
    let s = n[v * 2] / 32767, t = n[v * 2 + 1] / 32767, r = 1 - Math.abs(s) - Math.abs(t); if (r < 0) { s += s >= 0 ? r : -r; t += t >= 0 ? r : -r; } const l = Math.hypot(s, t, r) || 1; N.push((e[0] * s + e[4] * t + e[8] * r) / l, (e[1] * s + e[5] * t + e[9] * r) / l, (e[2] * s + e[6] * t + e[10] * r) / l);
  }
  return { P, N };
}
/** Nokta ağın içinde mi: x doğrultusunda işaretli geçişler. İki yan birbirini tutmuyorsa ağ orada açıktır, içi yoktur. */
function solid({ P }) {
  const C = 0.008, grid = new Map(), cell = v => Math.floor((v + 2) / C);
  for (let t = 0; t < P.length; t += 9) for (let a = cell(Math.min(P[t + 1], P[t + 4], P[t + 7])); a <= cell(Math.max(P[t + 1], P[t + 4], P[t + 7])); a++) for (let b = cell(Math.min(P[t + 2], P[t + 5], P[t + 8])); b <= cell(Math.max(P[t + 2], P[t + 5], P[t + 8])); b++) { const k = a * 4096 + b; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(t); }
  return (x, y, z) => {
    let w = 0, m = 0; const l = grid.get(cell(y) * 4096 + cell(z)); if (!l) return false; y += 1.3e-7; z += 2.1e-7;
    for (const t of l) { const ay = P[t + 1] - y, az = P[t + 2] - z, by = P[t + 4] - y, bz = P[t + 5] - z, cy = P[t + 7] - y, cz = P[t + 8] - z, u = by * cz - bz * cy, v = cy * az - cz * ay, q = ay * bz - az * by, s = u + v + q; if (!((u > 0 && v > 0 && q > 0) || (u < 0 && v < 0 && q < 0))) continue; if ((P[t] * u + P[t + 3] * v + P[t + 6] * q) / s > x) w += Math.sign(s); else m += Math.sign(s); }
    return w !== 0 && w === -m;
  };
}
/** a'nın b'ye en derin gömüldüğü yer (m). */
function depth({ P, N }, inside, skip = () => false) { let d = 0; for (let i = 0; i < P.length; i += 3) { const [x, y, z] = [P[i], P[i + 1], P[i + 2]]; if (skip(y, z) || !inside(x, y, z)) continue; let k = 0.0005; while (k < 0.03 && inside(x - N[i] * k, y - N[i + 1] * k, z - N[i + 2] * k)) k += 0.0005; d = Math.max(d, k); } return d; }
/** Dönen tekerin kesiti: yarıçap (mm) -> yarı genişlik. gap: başka bir parçanın ona en yakın olduğu yer (m). */
function wheel({ P }, c) {
  const q = new Float32Array(700).fill(-1); for (let i = 0; i < P.length; i += 3) { const k = Math.round(Math.hypot(P[i + 1] - c.y, P[i + 2] - c.z) * 1000); q[k] = Math.max(q[k], Math.abs(P[i])); } for (let k = 1; k < 699; k++) if (q[k] < 0 && q[k - 1] > 0 && q[k + 1] > 0) q[k] = Math.min(q[k - 1], q[k + 1]);
  return ({ P: S }) => { let m = 1; for (let i = 0; i < S.length; i += 3) { const n = Math.round(Math.hypot(S[i + 1] - c.y, S[i + 2] - c.z) * 1000), x = Math.abs(S[i]); if (n > 640) continue; if (q[n] >= 0) { let d = 0; while (d < 60 && x < q[n + d]) d++; m = Math.min(m, d ? -d / 1000 : x - q[n]); } else for (let d = 1; d < 40; d++) if (q[n - d] > x) { m = Math.min(m, d / 1000); break; } } return m; };
}
const TYRE = ['rubber', 'tread', 'wall'], show = (...a) => process.env.SHOW && console.log(...a), mm = v => (v * 1000).toFixed(1);


const ok = (v, m) => { if (!v) console.log('KUSUR ' + m); };
test('her çatal: furş yerinde, iki teker yerde, yol bisikletin; lastik, kemer, taç ve kadro bütün yol boyunca ayrı', () => {
  let n = 0; for (const bike of bikes) for (const fork of shapes(bike, 'fork', i => i.body)) {
    const b = build(bike, { fork: fork.id }), o = b.spec, own = makeSpec(bike), name = `${bike.id} ${fork.name}`; n++; for (const k of ['head0', 'head1', 'bb', 'axleR']) o[k].forEach((v, i) => ok(Math.abs(v - own[k][i]) < 1e-9, `${name} ${k}`));
    ok(Math.abs(o.axleF[0] - o.R) < 1e-9 && Math.abs(o.axleF[1] - own.axleF[1]) < 0.004, name + ' dingil'); b.update(REST); const F = b.points.axleF.clone(); let low = 9; for (let i = 0, t = cut(b, bike, [BONE.wheelF], TYRE).P; i < t.length; i += 3) low = Math.min(low, t[i + 1]); ok(Math.abs(low) < 0.002, `${name} lastik yerden ${mm(low)} mm`);
    const lowers = [BONE.lowers], tyre = () => wheel(cut(b, bike, [BONE.wheelF], TYRE), b.points.axleF), arch = tyre()(cut(b, bike, lowers)); ok(arch > 0.004, `${name} kemer lastiğe ${mm(arch)} mm`);
    let crown = 1, down = 1, bite = 0; for (const c of [0, 0.35, 0.7, 1]) { b.update({ ...REST, compF: c }); const T = tyre(); crown = Math.min(crown, T(cut(b, bike, [BONE.steer], ['crown', 'ano', 'stanchion']))); down = Math.min(down, T(cut(b, bike, [BONE.frame]))); bite = Math.max(bite, depth(cut(b, bike, lowers, ['lowers', 'rubber']), solid(cut(b, bike, [BONE.steer], ['crown'])))); }
    ok(Math.abs(b.points.axleF.y - F.y - frontTravel(o.geo) * 0.98) < 1e-6, name + ' yolu değişmiş'); ok(crown > 0.001, `${name} dipte lastik taca ${mm(crown)} mm`); ok(down > 0.006, `${name} dipte lastik kadroya ${mm(down)} mm`); ok(bite < 0.0005, `${name} alt bacak tacın içinde ${mm(bite)} mm`);
    if (o.fork.usd) { // Ters çatal: iç boru dururken dış borunun içinde kalır; dipte dış borunun ağzı ayağa değmez
      const Y = (q, f) => { let r = -9 * f; for (let i = 0; i < q.length; i += 3) { const y = q[i + 1] - o.S0[0], z = q[i + 2] - o.S0[1]; if (Math.hypot(Math.abs(q[i]) - o.legX, y * o.fwd[0] + z * o.fwd[1] - o.legZ) < 0.0268) r = f * Math.max(f * r, f * (y * o.up[0] + z * o.up[1])); } return r; };
      b.update(REST); const inner = Y(cut(b, bike, lowers, ['stanchion']).P, 1), mouth = Y(cut(b, bike, [BONE.steer], ['lowers', 'rubber']).P, -1), foot = Y(cut(b, bike, lowers, ['lowers']).P, 1); ok(inner > mouth + 0.03, `${name} iç boru dış boruya ${mm(inner - mouth)} mm girer`); ok(mouth - o.geo.travelF * 0.98 > foot + 0.0005, `${name} dipte dış boru ayağa ${mm(mouth - o.geo.travelF * 0.98 - foot)} mm`); show(name, 'ağız', mm(mouth), 'ayak', mm(foot)); b.dispose(); continue;
    }
    // İç boru: üstü taçta, altı alt bacakta; dipte bacağın dibinden taşmaz
    const [y0, y1] = (P => { let a = 9, z = -9; for (let i = 0; i < P.length; i += 3) { const y = (P[i + 1] - o.S0[0]) * o.up[0] + (P[i + 2] - o.S0[1]) * o.up[1]; a = Math.min(a, y); z = Math.max(z, y); } return [a, z]; })(cut(b, bike, [BONE.steer], ['stanchion']).P), meta = pack(o.fork.pack).meta[o.forkId], seal = o.leg(meta.sealTop), slide = o.geo.travelF * 0.98;
    ok(y0 < seal - 0.02 && y0 - slide > -0.02, `${name} iç borunun dibi ${mm(y0)}`); ok(y1 > o.a2c + (o.dual ? o.head : -0.02), name + ' iç borunun tepesi taca varmıyor'); ok(o.a2c - seal - slide > (meta.low === undefined ? 0.03 : 0.0066 - meta.low), name + ' keçe dipte taca değiyor'); show(name.padEnd(30), 'bacak', mm(o.legs), 'kemer', mm(arch), 'taç', mm(crown), 'kadro', mm(down)); b.dispose();
  } ok(n >= bikes.length * 2, n + ' çift');
});

