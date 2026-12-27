/**
 * Duran seyirciler ve fotoğrafçı (yazan: tools/models/seyirci.py, assets/seyirci.bin): kasabalılarla aynı temel insanın elle seçilmiş az halkalı, dondurulmuş duruşları, rengi köşede; üst giysinin boyası yerleştirilen kişiyle gelir (crowd-looks.js dyeOf, sürünün örnek rengi). Biçim sırası crowd-looks.js POSES, en sonda fotoğrafçı.
 * Yakındakinin yerini dokulu ve hareketli canlısı alır (life-fans.js).
 */
import { fromBase64, inflate } from '../models/inflate.js';
import data from '../../assets/seyirci.bin';

let K = null;
/** Arşivin baytları. İşçiye işle birlikte gider (kit-gather.js); işçi feed ile kendi kopyasını kurar. */
let bytes = null; export const archive = () => (bytes ||= fromBase64(data)), feed = b => { bytes = b; };
function open() { if (K) return K; const b = archive(), n = new DataView(b.buffer, b.byteOffset).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))); return (K = { kad: J.kad, raw: inflate(b.subarray(4 + n), J.boyut) }); }
/** Kişiyi yontma tezgâhına ekler. i: biçim (-1 fotoğrafçı), lod 0 yakın, 1 orta, 2 uzak. */
export function parkPerson(S, i, lod = 0) {
  const { kad, raw } = open(), [at, nv, ni] = kad.at(i)[lod]; let o = at; S.brush('#ffffff', { gloss: 0.08 });
  const wide = n => { const r = new Int16Array(n); let v = 0; for (let k = 0; k < n; k++) { const d = raw[o + k] | raw[o + n + k] << 8; v += (d >> 1) ^ -(d & 1); r[k] = v; } o += n * 2; return r; }, thin = T => { const r = new T(nv); let v = 0; for (let k = 0; k < nv; k++) r[k] = v += raw[o + k]; o += nv; return r; };
  const P = [wide(nv), wide(nv), wide(nv)], N = [thin(Int8Array), thin(Int8Array), thin(Int8Array)], C = [thin(Uint8Array), thin(Uint8Array), thin(Uint8Array)], w = thin(Uint8Array), I = wide(ni), base = S.buf.p.length / 3;
  for (let v = 0; v < nv; v++) { S.rgb = [0, 1, 2].map(c => (C[c][v] / 255) ** 2); S.fx = [0.08, w[v] >> 7, 0, (w[v] & 127) / 2000]; S.v(P[0][v] / 4000, P[1][v] / 4000, P[2][v] / 4000, N[0][v] / 127, N[1][v] / 127, N[2][v] / 127); }
  for (let k = 0; k < ni; k++) S.buf.i.push(base + I[k]); return S;
}
