import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Ground } from '../src/core/ground.js';
import { buildTerrain } from '../src/world/terrain.js';
import { makeTexture, STEP, TEXTURE_NAMES } from '../src/world/textures.js';

test('yakın arazi ağı çarpışmayla birebir, uzak ağ hiç yüksekte değil', () => {
  const scene = new THREE.Scene(), ground = new Ground(), tex = new THREE.Texture(), mats = { ground: { albedo: tex, normal: tex, scale: new Float32Array(8), lite: true } };
  const plans = [{ mods: [{ bounds: { x0: -40, x1: 40, z0: -40, z1: 40 }, fn: (x, z, y) => y + Math.sin(x * 0.7) * 2 }], surfaces: [{ bounds: { x0: -5, x1: 5, z0: -40, z1: 40 }, fn: () => 'trail' }] }];
  buildTerrain({ scene, ground, mats, plans, quality: { level: 'high' } }); scene.updateMatrixWorld(true); assert.equal(ground.matFn(0, 0), 'trail'); assert.equal(ground.matFn(0, 100), 'grass');
  let lods = 0; scene.traverse(o => {
    const L = o.userData.lod; if (o.name !== 'arazi' || !L) return; lods++; const A = o.geometry.attributes.position, I = o.geometry.index, [near, ...far] = L.ranges; assert.ok(far.length >= 1);
    const mid = t => { let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { const i = I.getX(t + k); x += A.getX(i) / 3; y += A.getY(i) / 3; z += A.getZ(i) / 3; } return [x, y, z]; };
    for (let t = near[0]; t < near[0] + near[1]; t += 99) { const [x, y, z] = mid(t); assert.ok(Math.abs(ground.terrainY(x, z) - y) < 1e-3); }
    for (const [a, n] of far) { assert.ok(n > 0); for (let i = a; i < a + n; i += 7) { const v = I.getX(i); assert.ok(A.getY(v) < ground.terrainY(A.getX(v), A.getZ(v))); } }
    for (const [a, n] of far) for (let t = a; t < a + n; t += 99) { const [x, y, z] = mid(t); assert.ok(y < ground.terrainY(x, z) + 0.6, 'en uzak ağ zeminden taşıyor'); } // üçgen ortası da belirgin biçimde yükselmez
  }); assert.ok(lods > 20);
});
/** Dokunun algılanan parlaklığı (CIE L*), nokta nokta. */
const lightness = t => { const L = new Float32Array(t.size * t.size), f = v => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; for (let i = 0; i < L.length; i++) L[i] = 116 * Math.cbrt(0.2126 * f(t.albedo[i * 4]) + 0.7152 * f(t.albedo[i * 4 + 1]) + 0.0722 * f(t.albedo[i * 4 + 2])) - 16; return L; };
const spread = a => { const m = a.reduce((s, v) => s + v, 0) / a.length; return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length); };

test('sürülen zeminler sakindir: doku karşıtlığı sürücünün ve işaretlerin önüne geçmez', () => {
  for (const n of ['grass', 'dirt', 'trail', 'sand', 'rock', 'gravel', 'cobble', 'slab', 'brick', 'fan', 'asphalt', 'concrete', 'marble', 'plank', 'metal', 'roofTile']) for (const S of [256, 512]) { const d = spread(lightness(makeTexture(n, S))); assert.ok(d < 7.2, `${n} ${S}: L* sapması ${d.toFixed(1)}`); }
});

test('merdiven dokusu yalnız enine çizgilidir: burun açık, basamağın arkası ve alnın tepesi gölgeli, satır içi düz', () => {
  const S = 256, t = makeTexture('step', S), L = lightness(t), row = v => { const y = Math.min(S - 1, Math.floor(v * S)); return L.subarray(y * S, (y + 1) * S); }, mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  const bands = Object.values(STEP), at = (k, f) => row(STEP[k][0] + (STEP[k][1] - STEP[k][0]) * f); bands.forEach((b, i) => assert.equal(b[0], i ? bands[i - 1][1] : 0, 'bantlar arasında boşluk')); assert.equal(bands.at(-1)[1], 1);
  for (const k of ['ust', 'dolgu']) assert.ok(mean(at('burun', 0.4)) - mean(at(k, 0.5)) > 7 && mean(at(k, 0.2)) - mean(at(k, 0.95)) > 25, `${k}: burun gövdeden, gövde arkadaki gölgeden ayrılmıyor`);
  for (const k of ['boya', 'alin']) assert.ok(mean(at(k, 0.6)) - mean(at(k, 0.96)) > 20, `${k}: alnın tepesinde burnun gölgesi yok`);
  for (const [k, most] of Object.entries({ boya: 5, burun: 6.5, ust: 5, dolgu: 7.2, alin: 5 })) for (const f of [0.1, 0.35, 0.6, 0.9]) assert.ok(spread(at(k, f)) < most, `${k} ${f}: satır içinde benek (${spread(at(k, f)).toFixed(1)})`);
});

test('merdivenin ve döşemenin dokuları açık ve bozdur: rengi köşe verir, uzakta kahverengi yamaca dönmez', () => {
  for (const [n, light] of [['step', 72], ['slab', 82], ['brick', 80], ['fan', 78]]) { const t = makeTexture(n, 256), L = lightness(t), m = [0, 0, 0]; for (let i = 0; i < 256 * 256; i++) for (let k = 0; k < 3; k++) m[k] += t.albedo[i * 4 + k] / 65536; assert.ok(L.reduce((s, v) => s + v, 0) / L.length > light, `${n}: koyu`); assert.ok(m[0] - m[2] < 32, `${n}: sarıya çalıyor (${m.map(Math.round)})`); }
});

test('dokular dikişsiz döşenir', () => {
  for (const n of TEXTURE_NAMES) { const S = 64, t = makeTexture(n, S).albedo; const col = (a, b) => { let s = 0; for (let y = 0; y < S; y++) s += Math.abs(t[(y * S + a) * 4] - t[(y * S + b) * 4]); return s; }; let inner = 0; for (let x = 1; x < S; x++) inner = Math.max(inner, col(x - 1, x)); assert.ok(col(S - 1, 0) <= inner * 1.15, `${n}: kenar ${col(S - 1, 0)}, iç en çok ${inner}`); }
});
