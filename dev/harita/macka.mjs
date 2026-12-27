// Maçka'nın atlayışları gerçek fizikle: node --import ./tools/node-assets.mjs dev/harita/macka.mjs [uc|in]
// uc: çıplak kenardan 6..12 m/s ile kendi zıplayışıyla uçar (usta kuralları, yardımsız), nereye (merdivenin başından m) ve ne sertlikte iner.
// insan [tohum] [uzun,yarim,uzun]: insan eli (tepki, titreme, geç ya da erken bırakma) ile kaç kişiden kaçı bütün kolları aşar; sözcükler üç merdivende Zıpla'nın basılı kaldığı süre (BAS). biri: herhangi bir transfer, kaza: düşen. DUZEY=kolay,normal+,pro5: + en iyi bisiklet, 5 bütün beceriler en üstte.
// bisiklet: dükkândaki her bisiklet kusursuz sürüşle dudağa kaç m/s ile gelir, uzun, yarım, kısa basışla bütün kolları kaç m payla aşar.
// in: üç düzeyde sürücü sokaktan meydana iner; transferler, dudaktaki hızlar, zincir, süre. Z=1: zıpla düğmesine dudakta kendisi basar.
import { makeWorld, rider, DEFAULT_LOADOUT, PRO_LOADOUT } from '../../tests/feel-world.mjs';
import { ITEMS } from '../../src/data/catalog.js';
import { rng } from '../../src/core/math.js';
import { createGame, follower, novice, DT } from '../../tests/feel-bots.mjs';
import { AXIS, FOOT_Z, MACKA_STAIRS, STREET, part, surfY } from '../../src/world/macka-plan.js';
import { MACKA_TRANSFERS } from '../../src/world/macka-data.js';
const what = process.argv[1]?.endsWith('macka.mjs') && !process.argv[1].includes('test') ? process.argv[2] || 'uc' : ''; export const W = makeWorld(); const KEN = MACKA_STAIRS.map(s => s.z);
/** Dudaktan 0.5 sn önce basılı tutulur, kenarda bırakılır. */
export const zipla = (z, v) => KEN.some(k => z > k - v * 0.52 && z < k - Math.max(0.25, v * 0.035));
if (what === 'uc') for (const t of MACKA_TRANSFERS) for (const [name, lo] of [['başlangıç', DEFAULT_LOADOUT], ['usta', PRO_LOADOUT]]) {
  const out = []; for (const v of [7, 8, 9, 10, 11, 12, 13, 14, 15]) {
    const r = rider(W.ground, lo), z = t.at[1] - v * 0.6; r.ph.place(t.at[0], W.ground.height(t.at[0], z, surfY(z) + 0.6) + 0.02, z, 0, v); let hit = null;
    r.run(4, (p, s) => { hit ||= r.ev.find(e => e.k === 'land' && e.airTime > 0.3); return !(hit || r.crash()) || s < 0.1 ? { jump: zipla(p.pos.z, v) } : false; });
    const c = r.crash(), e = hit || c; out.push(`${v}:${e?.pos ? (e.pos.z - t.at[1]).toFixed(1) : '?'}${c ? 'KAZA' : ''}${hit?.impact ? '/' + (+hit.impact).toFixed(1) : ''}`);
  } console.log(t.id.padEnd(8), name.padEnd(9), out.join('  '));
}
if (what === 'in') for (const [name, level, lo] of [['acemi', 'kolay', DEFAULT_LOADOUT], ['kolay', 'kolay', DEFAULT_LOADOUT], ['normal', 'normal', DEFAULT_LOADOUT], ['usta', 'pro', DEFAULT_LOADOUT], ['usta+', 'pro', PRO_LOADOUT]]) for (const dx of [0, -3.1, 3]) {
  const rows = []; for (let k = 0; k < (name === 'acemi' ? 4 : 1); k++) {
    const g = createGame(W, { level, lo }), P = g.P, f = follower([[AXIS + 0.4, STREET.z1 - 3], [AXIS + dx * 0.4, part('kapi').z1], [AXIS + dx, part('meydan').z1], [AXIS + dx, FOOT_Z + 6]], 6), bot = name === 'acemi' ? novice(g, f, { seed: 40 + k * 17 }) : null; g.ph.place(AXIS + dx * 0.4, STREET.y, STREET.z1 - 4, 0, 5); let t = 0; const top = [0, 0, 0];
    for (; t < 60 && P.pos.z < FOOT_Z - 4; t += DT) { KEN.forEach((k, i) => { if (!top[i] && P.pos.z > k - 0.8) top[i] = P.speed; }); g.frame(bot ? bot() : { pedal: true, moveY: 1, jump: !!process.env.Z && zipla(P.pos.z, P.speed), steer: Math.max(-1, Math.min(1, (AXIS + dx * (P.pos.z < part('meydan').z0 ? 0.4 : 1) - P.pos.x) * 0.5 - Math.sin(P.yaw) * 2.5)) }); }
    const J = g.log.filter(e => e.k === 'land' && e.airTime > 0.3).map(e => `${Math.round(e.pos.z)}/${(+e.impact).toFixed(0)}`).join(' ');
    rows.push(`${t.toFixed(1)}s v${top.map(v => v.toFixed(1)).join(',')} [${g.log.filter(e => e.k === 'transfer').map(e => (e.id || '').replace('macka', '')).join(' ')}] ${J} z${Math.max(0, ...g.log.filter(e => e.k === 'chain' && e.phase === 'link').map(e => e.n))} kaza ${g.log.filter(e => e.k === 'crash').map(e => Math.round(e.pos?.z ?? P.pos.z))}`);
  } console.log(name, 'x' + dx, rows.join(' | '));
}

/** İnsan eli. Beceri düzeyle artar: s, tuşu kenarda bırakmanın (kolayda basmanın) sapması (sn); yan: yönün titremesi (derece); ara: pedalı bıraktığı zamanın payı. */
export const EL = { kolay: { s: 0.13, yan: 9, ara: 0.22 }, normal: { s: 0.085, yan: 6, ara: 0.1 }, pro: { s: 0.05, yan: 3.5, ara: 0.03 }, tam: { s: 0, yan: 0, ara: 0 } };
/** Zıpla ne kadar basılı kalır (sn): kenardan bu kadar önce basılıp kenarda bırakılır; dudağa koşarken kolayda da düzen budur (assist.js winding). */
export const BAS = { uzun: 0.62, yarim: 0.24, kisa: 0.08 };
/** bas: üç merdivende sırayla nasıl basıldığı (BAS). */
export function insan(level, lo, seed, el = EL[level], bas = ['uzun', 'yarim', 'uzun'], bak = null, skill = null) {
  const R = rng(seed * 7919 + 13), gaus = () => (R() + R() + R() + R() - 2) * 1.73, g = createGame(W, { level, lo, skill }), P = g.P, out = KEN.map(() => ({ v: 0, z: null, crash: false })); g.ph.place(AXIS, STREET.y, STREET.z1 - 4, 0, 4);
  const yol = []; let wob = 0, to = 0, nT = 0, rest = 0, k = 0, off, hold; const el2 = () => { off = gaus() * el.s + (el.kay || 0); hold = Math.max(0.04, BAS[bas[k]] + gaus() * el.s * (bas[k] === 'uzun' ? 1 : 0.6)); }; el2(); for (let t = 0; t < 70 && P.pos.z < FOOT_Z - 4; t += DT) {
    if ((nT -= DT) <= 0) { nT = R.range(0.4, 1); to = R.range(-1, 1) * el.yan / 57.3; rest = R() < el.ara; } wob += (to - wob) * DT * 6; while (k < KEN.length && P.pos.z > KEN[k] + 7) { k++; if (k < KEN.length) el2(); }
    yol.push([P.pos.z, P.pos.y, P.speed]); KEN.forEach((q, i) => { if (!out[i].v && P.pos.z > q - 0.5) out[i].v = P.speed; }); const due = (KEN[k] - P.pos.z) / Math.max(1, P.speed), jump = k < KEN.length && due < hold - off && due > -off;
    g.frame({ pedal: !rest, moveY: 1, jump, steer: Math.max(-1, Math.min(1, (AXIS - P.pos.x) * 0.35 - Math.sin(P.yaw - wob) * 2.5)) }); bak?.(P, jump, t);
  }
  for (const [i, q] of KEN.entries()) { const e = g.log.find(e => e.k === 'land' && e.airTime > 0.5 && Math.abs(e.from?.z - q) < 4), c = g.log.some(e => e.k === 'crash' && (e.pos?.z ?? 0) > q - 1 && e.pos.z < q + 34); Object.assign(out[i], { z: e ? e.pos.z - q : null, crash: c }); } return Object.assign(out, { got: g.log.filter(e => e.k === 'transfer').map(e => e.id), t: g.t, log: g.log, yol });
}
const BOY = MACKA_STAIRS.map(s => s.bottom.z - s.z);
if (what === 'insan') for (const [name, level, lo, us = 0] of [['kolay', 'kolay', DEFAULT_LOADOUT], ['normal', 'normal', DEFAULT_LOADOUT], ['pro', 'pro', DEFAULT_LOADOUT], ['kolay+', 'kolay', PRO_LOADOUT], ['normal+', 'normal', PRO_LOADOUT], ['pro+', 'pro', PRO_LOADOUT], ...['kolay', 'normal', 'pro'].flatMap(l => [[l + '5', l, DEFAULT_LOADOUT, 5], [l + '+5', l, PRO_LOADOUT, 5]])].filter(q => (process.env.DUZEY || 'kolay,normal,pro,pro+').split(',').includes(q[0]))) {
  const n = +process.argv[3] || 40, bas = (process.argv[4] || 'uzun,yarim,uzun').split(','), A = Array.from({ length: n }, (_, k) => insan(level, lo, k + 1, EL[level], bas, null, us ? { hop: us, transfer: us, landing: us, tricks: us } : null)), pay = f => Math.round(100 * A.filter(f).length / n), orta = f => { const L = A.map(f).filter(v => v != null).sort((a, b) => a - b); return L.length ? L[L.length >> 1].toFixed(1) : '-'; };
  console.log(name.padEnd(7), [0, 1, 2].map(i => `m${i + 1}: v ${orta(a => a[i].v)} iniş ${orta(a => a[i].z)}/${BOY[i].toFixed(1)} hepsi %${pay(a => a.got.includes(['macka1', 'macka2a', 'macka3'][i]))} biri %${pay(a => a.got.some(id => id.startsWith('macka' + (i + 1))))} kaza %${pay(a => a[i].crash)}`).join(' | '), `süre ${orta(a => a.t)}`);
}
if (what === 'bisiklet') for (const b of ITEMS.filter(p => p.slot === 'bike' && (!process.argv[3] || process.argv[3].split(',').includes(p.id)))) for (const level of ['kolay', 'normal', 'pro']) for (const bas of ['uzun', 'yarim', 'kisa']) { const r = insan(level, { ...DEFAULT_LOADOUT, bike: b.id }, 1, EL.tam, [bas, bas, bas]); console.log(b.id.padEnd(9), level.padEnd(7), bas.padEnd(6), [0, 1, 2].map(i => `v ${r[i].v.toFixed(1)} pay ${r[i].z == null ? '-' : (r[i].z - BOY[i] + 1.1).toFixed(1)}`).join(' | '), r.got.join(' ')); }
if (what === 'dusen') for (let k = 1; k <= 40; k++) { const r = insan('pro', DEFAULT_LOADOUT, k); r.forEach((o, i) => { if (o.crash) console.log(k, 'm' + (i + 1), 'v', o.v.toFixed(1), 'iniş', o.z?.toFixed(1), o.neden || ''); }); }
