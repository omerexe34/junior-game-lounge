/**
 * Taşıtlar (yazan: tools/models/arac.py, assets/arac.bin): park edenler de trafiktekiler de aynı üç kademeli modeli kullanır.
 * Simetrik parçaların yarısı saklıdır, aynası burada kurulur; tekerlek bir kez saklanır, dingillere kopyalanır.
 */
import { Color } from 'three';
import { fromBase64, inflate } from '../models/inflate.js';
import data from '../../assets/arac.bin';

let K = null; const _c = new Color();
/** Arşivin baytları. İşçiye işle birlikte gider (kit-gather.js); işçi feed ile kendi kopyasını kurar. */
let bytes = null; export const archive = () => (bytes ||= fromBase64(data)), feed = b => { bytes = b; };
function open() {
  if (K) return K; const b = archive(), n = new DataView(b.buffer, b.byteOffset).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), raw = inflate(b.subarray(4 + n), J.boyut); K = {};
  const mats = Object.entries(J.malzeme).map(([ad, [hex, gloss, tint, glow]]) => { _c.set(hex); return { ad, rgb: [_c.r, _c.g, _c.b], gloss, tint, glow }; });
  const block = ([at, nv, ni]) => {
    let o = at; const wide = (n, T) => { const r = new T(n); let v = 0; for (let k = 0; k < n; k++) { const d = raw[o + k] | raw[o + n + k] << 8; v += (d >> 1) ^ -(d & 1); r[k] = v; } o += n * 2; return r; }, thin = T => { const r = new T(nv); let v = 0; for (let k = 0; k < nv; k++) r[k] = v += raw[o + k]; o += nv; return r; };
    return { nv, p: [wide(nv, Int16Array), wide(nv, Int16Array), wide(nv, Int16Array)], n: [thin(Int8Array), thin(Int8Array), thin(Int8Array)], m: thin(Uint8Array), s: thin(Uint8Array), i: wide(ni, Uint16Array) };
  };
  for (const { ad, kad, dingil, ...bilgi } of J.arac) K[ad] = { ...bilgi, mats, dingil, kad: kad.map(o => ({ sim: o.sim && block(o.sim), tek: o.tek && block(o.tek), teker: o.teker && block(o.teker) })) };
  return K;
}
/** Modelin parçaları: [{ kaynak öbek, ayna mı, kayma, kemik }]. Kemik 0 gövde, 1.. tekerlekler (sol ön, sağ ön, sol arka, sağ arka). */
function pieces(q) {
  const L = []; if (q.sim) L.push([q.sim, 1, 0, 0, 0, 0], [q.sim, -1, 0, 0, 0, 0]); if (q.tek) L.push([q.tek, 1, 0, 0, 0, 0]); return L;
}
const wheels = (a, q) => (q.teker ? a.dingil.flatMap(([x, y, z], k) => (x ? [[q.teker, 1, x, y, z, 1 + k * 2], [q.teker, -1, -x, y, z, 2 + k * 2]] : [[q.teker, 1, 0, y, z, 1 + k * 2], [q.teker, -1, 0, y, z, 1 + k * 2]])) : []);
/** Dingiller: [x, y, z] kemik sırasıyla (sol ön, sağ ön, sol arka, sağ arka) ve tekerlek yarıçapı. */
export const axles = id => { const a = open()[id]; return { r: a.r, at: a.dingil.flatMap(([x, y, z]) => (x ? [[x, y, z], [-x, y, z]] : [[0, y, z]])) }; };
/** Taşıtı kitin yontma tezgâhına ekler. lod 0 yakın, 1 orta, 2 uzak. Boya örnek rengidir (tint). live: trafikteki araç; [ilk köşe, kemik] sınırları buraya yazılır, farlar ışır. */
export function parkCar(S, id, lod = 0, live = null) {
  const a = open()[id], q = a.kad[lod], B = S.buf;
  for (const [g, s, x, y, z, bone] of [...pieces(q), ...wheels(a, q)]) {
    const base = B.p.length / 3; let was = -1, M = null; live?.push([base, bone]);
    for (let v = 0; v < g.nv; v++) { if (g.m[v] !== was) { M = a.mats[was = g.m[v]]; S.rgb = M.rgb; S.fx = [M.gloss, M.tint, live ? M.glow : 0, 0]; } S.v(g.p[0][v] / 4000 * s + x, g.p[1][v] / 4000 + y, g.p[2][v] / 4000 + z, g.n[0][v] / 127 * s, g.n[1][v] / 127, g.n[2][v] / 127, 0, 0, g.s[v] / 255); }
    for (let k = 0; k < g.i.length; k += 3) s > 0 ? B.i.push(base + g.i[k], base + g.i[k + 1], base + g.i[k + 2]) : B.i.push(base + g.i[k], base + g.i[k + 2], base + g.i[k + 1]);
  }
  return S;
}
