/**
 * Seyirci duruşlarının kemik matrisleri (crowd-pose.js), Python tarafına: node --import ./tools/node-assets.mjs tools/models/poz.mjs <halk.bin> <çıktı.json> [beden:tavır:t:q[:çocuk] ...]
 * Yürüyen kasabalı (life-people.js posePerson): beden:@tavır:evre:yürüyüş payı, tavır boş ya da ACTS'tan bir el duruşu; konus, urk, sicra da olur (örnek amca:@:1.6:1, bey:@kavus:0:0). Yerinde durmaz, gözün önünden evre kadar geçer.
 * Hayvanlar: kedi_tekir:@otur|@yala|@uyku|@yuru|@kos, guvercin:@yem|@dur|@uc.
 * İstek verilmezse crowd-looks.js'teki bütün durağan biçimler yazılır. Matris: 13 x 16, sütun öncelikli, kişi (0, 0, 0)'da +z'ye bakar.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { ACTS, figure, poseFan } from '../../src/world/crowd-pose.js';
import { LOOKS, OLCU, PHOTO, POSES, held } from '../../src/world/crowd-looks.js';
import { PARKTA } from '../../src/world/kit-people.js';
import { Sculpt } from '../../src/world/kit-sculpt.js';
import { TYPES, buildPerson, posePerson } from '../../src/world/life-people.js';
import { buildCat, buildDove, poseCat, poseDove, poseGull } from '../../src/world/life-animals.js';
import { Rig } from '../../src/world/life-rig.js';
const [bin, out, ...ask] = process.argv.slice(2), b = readFileSync(bin), J = JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()), M = Object.fromEntries(J.kisi.map(k => [k.ad, k]));
const want = ask.length ? ask.map(a => { const [body, act, t = 1, q = 0.8, kid] = a.split(':'); return { body, act, t: +t, q: +q, kid }; }) : [...POSES.map(([i, act], n) => ({ ...LOOKS[i], act, t: 1.3 + n * 2.17, q: 0.75 })), { ...PHOTO, t: 1, q: 0 }];
writeFileSync(out, JSON.stringify(want.filter(w => M[w.body]).map(w => {
  if (w.body.startsWith('kedi_') || w.body === 'guvercin') { const cat = w.body !== 'guvercin', D = { ...(cat ? buildCat : buildDove)(new Rig(), 0), base: 0 }, n = 16, m = new Float32Array(n * 16), k = w.act.slice(1), P = { x: 0, y: 0, z: 0, yaw: 0, bank: 0, flap: w.t, phase: w.t, t: w.t, look: 0, walk: +(k === 'yuru'), run: +(k === 'kos'), sleep: +(k === 'uyku'), sit: +(k === 'otur' || k === 'yala'), wash: +(k === 'yala') }; if (cat) poseCat(m, D, P); else if (k === 'uc') poseGull(m, D, P, 0.2, 0, 0); else poseDove(m, D, P, 0.0945, ...(k === 'yem' ? [0.5, 1.4, 0] : [-0.12, 0, 0.5])); return { act: w.act, kisi: [{ ad: w.body, renk: {}, m: [...m] }] }; }
  if (w.act[0] === '@') { const a = w.act.slice(1), T = TYPES[w.body] ? w.body : 'delikanli', D = buildPerson(new Rig(), T, 5), m = new Float32Array(13 * 16); D.fig = figure(Float32Array.from(M[w.body].piv.flat()), M[w.body].boy); D.bones = D.fig.bones; posePerson(m, D, { x: 0, y: 0, z: 0, yaw: 0, phase: w.t, walk: w.q, run: 0, hop: +(a === 'sicra'), arm: a in ACTS ? a : 'cep', armK: +(a in ACTS), q: 0.7, talk: +(a === 'konus'), look: 0, nod: 0, fear: +(a === 'urk'), t: w.t + 1 }); return { act: w.act, kisi: [{ ad: w.body, renk: M[w.body].renk, m: [...m] }] }; }
  const one = (ad, act, seat) => { const m = new Float32Array(13 * 16), D = figure(Float32Array.from(M[ad].piv.flat()), M[ad].boy), P = { x: 0, y: 0, z: 0, yaw: 0, t: w.t, q: w.q, a: act, b: act, mix: 0, look: 0, nod: 0 }; poseFan(m, 0, D, P, seat); return { ad, renk: { ...M[ad].renk, ...w.renk }, m: [...m], D, data: m, base: 0 }; };
  const a = one(w.body, w.act), L = [a]; if (w.kid) L.push(one(w.kid, 'omuz', a)); const tip = POSES.findIndex(([l, t]) => t === w.act && l > 15 && LOOKS[l].body in OLCU), h = ask.length && tip >= 0 && LOOKS[POSES[tip][0]].body === w.body && held({ x: 0, y: 0, z: 0, tip }); let esya; if (h) { const S = new Sculpt(); PARKTA[h.ad].build(S, false); esya = { p: S.buf.p, n: S.buf.n, c: S.buf.c, i: S.buf.i, h }; }
  return { act: w.act, esya, kisi: L.map(({ ad, renk, m }) => ({ ad, renk, m })) };
})));
