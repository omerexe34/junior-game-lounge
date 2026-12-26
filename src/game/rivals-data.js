import { clamp, wrap } from '../core/math.js';
import { fromBase64, inflate } from '../models/inflate.js';
import { pack, unpack } from '../core/paket.js';
import { TRICKS } from '../net/codec.js';
import data from '../../assets/yaris.bin';

/**
 * Rakiplerin gerçek inişleri (yazan: dev/rakip.mjs, assets/yaris.bin). Her yarışta altından yavaşa doğru birkaç iniş vardır; saniyede HZ örnek, örnekler arası yumuşatılır.
 * Saat ilk takta sıfırdır: ondan öncesi yuvarlanarak gelişin, son takın geçildiği andan (time) sonrası kaçışın kaydıdır.
 * Sütunlar ikinci farkıyla durur: hareket düzgündür, kalan sayılar küçüktür, deflate onları on katına yakın sıkıştırır.
 */
export const HZ = 10;
/** Sütun: [ad, sayının katı, sarar mı (açı)]. */
export const COLS = [['x', 50], ['y', 50], ['z', 50], ['yaw', 80, 1], ['pitch', 80, 1], ['lean', 50], ['steer', 40], ['crouch', 10], ['manual', 10], ['spin', 30, 1], ['k', 10], ['trick', 1], ['flags', 1], ['left', 4], ['right', 4]];
const PLAIN = new Set(['trick', 'flags', 'left', 'right', 'k', 'crouch', 'manual']); // basamaklı olanlar: birinci fark daha kısa
export const FLAG = { air: 1, pedal: 2, brake: 4, stairs: 8, skid: 16 };

/** İnişler -> bayt. rides: [{ id, gate: takın zamanları (sn), start: ilk örneğin saati (sn), mark: dünyanın izi, rows: [{ x, y, ... }] }]. deflate: ham deflate (node). */
export function encode(rides, deflate) {
  const heads = [], bodies = []; for (const r of rides) {
    const n = r.rows.length, A = new Int16Array(n * COLS.length), first = []; COLS.forEach(([name, f, turns], c) => {
      let a = 0, b = 0, yaw = 0; for (let i = 0; i < n; i++) { let v = r.rows[i][name]; if (turns) v = yaw = i ? yaw + wrap(v - yaw) : v; let q = Math.round(v * f); if (!i) { first.push(q); a = q; b = 0; q = 0; } else { const d = q - a; a = q; if (PLAIN.has(name)) q = d; else { q = d - b; b = d; } } A[c * n + i] = q; }
    }); const [head, body] = pack(A, { way: 0 }); heads.push({ id: r.id, gate: r.gate.map(v => Math.round(v * 100)), start: r.start, first, n, head }); bodies.push(body);
  }
  const text = new TextEncoder().encode(JSON.stringify({ mark: rides.mark, rides: heads })), raw = new Uint8Array(4 + text.length + bodies.reduce((s, b) => s + b.length, 0)); new DataView(raw.buffer).setUint32(0, text.length, true); raw.set(text, 4); let o = 4 + text.length; for (const b of bodies) { raw.set(b, o); o += b.length; }
  const z = deflate(raw), out = new Uint8Array(4 + z.length); new DataView(out.buffer).setUint32(0, raw.length, true); out.set(z, 4); return out;
}

export class Ride {
  constructor(h, A) {
    this.id = h.id; this.n = h.n; this.start = h.start; this.gate = h.gate.map(v => v / 100); this.time = this.gate[this.gate.length - 1]; this.end = this.start + (h.n - 1) / HZ;
    COLS.forEach(([name, f], c) => { const v = this[name] = new Float32Array(h.n); let a = h.first[c], b = 0; for (let i = 0; i < h.n; i++) { const d = A[c * h.n + i]; if (i) a += PLAIN.has(name) ? d : b += d; v[i] = a / f; } });
  }
  /** t anındaki hâl (yarış saati, sn). o: net/remotes.js'in gösterdiği durumla aynı alanlar; hızlar rate katıdır. */
  at(t, o, rate = 1) {
    const q = clamp((t - this.start) * HZ, 0, this.n - 1.001), i = Math.floor(q), s = q - i, h = 1 / HZ, s2 = s * s, s3 = s2 * s, k = Math.min(this.n - 1, i + 1), j = Math.max(0, i - 1), l = Math.min(this.n - 1, i + 2), d = (6 * s2 - 6 * s) / h, e0 = 3 * s2 - 4 * s + 1, e1 = 3 * s2 - 2 * s, b0 = s3 - 2 * s2 + s, b1 = s3 - s2, p1 = 3 * s2 - 2 * s3;
    const fl = this.flags, f = fl[i] | 0, g = fl[k] | 0, dead = (f ^ g) & 1; // havalanma ve iniş anında eğim iki yandan ayrı alınır: teker basamağa girmesin
    for (const c of 'xyz') { const v = this[c], a = v[i], b = v[k], m = b - a, m0 = dead && !(f & 1) ? m : (b - v[j]) / 2, m1 = dead && f & 1 ? m : (v[l] - a) / 2; o[c] = a + p1 * m + b0 * m0 + b1 * m1; o['v' + c] = (d * (a - b) + (e0 * m0 + e1 * m1) / h) * rate; }
    const mix = v => v[i] + (v[k] - v[i]) * s; o.yaw = wrap(mix(this.yaw)); o.pitch = wrap(mix(this.pitch)); o.lean = mix(this.lean); o.steer = mix(this.steer); o.crouch = mix(this.crouch); o.manual = mix(this.manual); o.spin = wrap(mix(this.spin));
    const now = s < 0.5 ? f : g, T = this.trick[k] || this.trick[i]; o.air = !!(now & 1); o.pedal = !!(now & 2); o.brake = !!(now & 4); o.stairs = !!(now & 8); o.skid = !!(now & 16); o.trick = TRICKS[T] || null; o.k = o.trick ? (this.trick[i] === T ? this.k[i] : 0) * (1 - s) + (this.trick[k] === T ? this.k[k] : 0) * s : 0; return o;
  }
}

let book = null, bytes = null; const load = () => (bytes ||= fromBase64(data));
/** Ham kayıttan kitap. Bir yarışın inişleri ilk istendiğinde çözülür: hepsi birden zayıf telefonda takılma olurdu. */
function open(raw) {
  const n = new DataView(raw.buffer, raw.byteOffset).getUint32(0, true), { mark, rides: H } = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + n))), of = {}, heads = {}; let at = 4 + n;
  for (const h of H) { (heads[h.id] ||= []).push([h, at]); at += h.head[1] * h.head[5]; } // sayı adedi × sayı başına bayt
  for (const [id, L] of Object.entries(heads)) { let done = null; Object.defineProperty(of, id, { enumerable: true, get: () => (done ||= L.map(([h, o]) => new Ride(h, unpack(h.head, raw, o)[0])).sort((a, b) => a.time - b.time)) }); }
  return book = { mark, of };
}
const size = () => new DataView(load().buffer, load().byteOffset).getUint32(0, true);
/** Bütün inişler: { mark, of: id -> [Ride], hızlıdan yavaşa }. */
export const rides = () => book || (size() ? open(inflate(load().subarray(4), size())) : book = { mark: '', of: {} });
/** Yarıştan önce, boş zamanda: tarayıcının kendi çözücüsü ayrı iş parçacığında açar, sürüş takılmaz. Yoksa (eski WebView) ilk yarışta rides() açar. */
export async function warm() {
  if (book || !size()) return; try { const u = new Uint8Array(await new Response(new Blob([load().subarray(4)]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); book || open(u); } catch { /* ilk yarışta */ }
}
