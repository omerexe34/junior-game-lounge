/**
 * MP4 yazan ve film okuyan küçük modül (kitaplık yok).
 * Neden: tarayıcının kaydedicisi PARÇALI mp4 (moof, süresiz) ya da webm yazar; telefon galerileri ve mesajlaşma uygulamaları bunları açmaz. Buradan her zaman sıradan bir mp4 çıkar:
 * ftyp + tek moov (süreleri tam) + mdat, bu sırayla. Resim H.264 (avc1), ses AAC-LC (mp4a).
 *   createMp4(o)   → { video(bayt, anahtar mı, an, süre), audio(bayt), bytes, end() → Blob }
 *   readFilm(blob) → { box: 'mp4'|'webm'|'', plain, video, audio }; izlerin örnekleri dosyadaki yerleriyle (o, n) gelir, film belleğe açılmaz
 * Hiçbir şey ekrana ya da oyuna bağlı değildir: node'da da çalışır (tests/mp4.test.mjs).
 */
const enc = new TextEncoder(), u8 = (...b) => Uint8Array.from(b), u16 = n => u8(n >> 8 & 255, n & 255), u32 = n => u8(n / 16777216 & 255, n >> 16 & 255, n >> 8 & 255, n & 255), u64 = n => cat([u32(Math.floor(n / 4294967296)), u32(n >>> 0)]);
export function cat(list) { let n = 0; for (const b of list) n += b.length; const out = new Uint8Array(n); n = 0; for (const b of list) { out.set(b, n); n += b.length; } return out; }
const box = (name, ...body) => { const b = cat(body); return cat([u32(b.length + 8), enc.encode(name), b]); }, full = (name, v, flags, ...body) => box(name, u32(v * 16777216 + flags), ...body);
/** Sayı dizisi, dört baytlık: uzun filmin tabloları on binlerce sayıdır. */
const table = a => { const b = new Uint8Array(a.length * 4), v = new DataView(b.buffer); for (let i = 0; i < a.length; i++) v.setUint32(i * 4, a[i]); return b; };
const MATRIX = cat([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].map(u32)), PART = 4e6, MOV = 1000, EPOCH = 2082844800; // EPOCH: mp4 yılları 1904'ten sayar

/** Art arda gelen eşit değerleri [kaç tane, değer] diye toplar (stts, ctts). */
function runs(a) { const out = []; for (const v of a) if (out.length && out[out.length - 1] === v) out[out.length - 2]++; else out.push(1, v); return out; }

/**
 * w, h: resmin boyu (çift). scale: saniyedeki zaman birimi. avcC: H.264 başlığı. color: [renk uzayı, eğri, matris, tam aralık mı] (nclx sayıları). at: çekildiği an (ms).
 * audio: { rate, channels, asc (AAC başlığı), delay (kodlayıcının baştaki boş örnekleri), start (sesin resme göre başlangıcı, sn) } ya da null.
 * Örnekler geldikleri sırayla mdat'a girer: resim ve sesi yarım saniyelik dilimlerle sırayla ver.
 */
export function createMp4({ w, h, scale = 90000, avcC, color = [1, 1, 1, 0], audio = null, at = Date.now() }) {
  const parts = [], V = { sizes: [], keys: [], pts: [], durs: [], chunks: [] }, A = { sizes: [], chunks: [] }; let hold = [], held = 0, total = 0, last = null;
  const flush = () => { if (held) { parts.push(new Blob(hold)); hold = []; held = 0; } };
  function put(T, b) { if (last !== T) { T.chunks.push([total, 0]); last = T; } T.chunks[T.chunks.length - 1][1]++; T.sizes.push(b.length); hold.push(b); held += b.length; total += b.length; if (held > PART) flush(); }
  const stsc = T => { const out = []; let was = 0; T.chunks.forEach(([, n], i) => { if (n !== was) { out.push(i + 1, n, 1); was = n; } }); return full('stsc', 0, 0, u32(out.length / 3), table(out)); };
  const stco = (T, base, big) => big ? full('co64', 0, 0, u32(T.chunks.length), ...T.chunks.map(c => u64(base + c[0]))) : full('stco', 0, 0, u32(T.chunks.length), table(T.chunks.map(c => base + c[0])));
  const stsz = T => full('stsz', 0, 0, u32(0), u32(T.sizes.length), table(T.sizes)), when = () => u32(Math.round(at / 1000) + EPOCH);
  const track = (id, name, kind, len, media, tscale, tlen, tk, elst, head, stbl) => box('trak', full('tkhd', 0, 3, when(), when(), u32(id), u32(0), u32(len), u32(0), u32(0), u16(0), u16(kind === 'soun' ? 1 : 0), u16(kind === 'soun' ? 256 : 0), u16(0), MATRIX, tk), elst ? box('edts', full('elst', 0, 0, u32(elst.length), ...elst.map(e => cat([u32(e[0]), u32(e[1] >>> 0), u32(0x10000)])))) : u8(),
    box('mdia', full('mdhd', 0, 0, when(), when(), u32(tscale), u32(tlen), u16(0x55c4), u16(0)), full('hdlr', 0, 0, u32(0), enc.encode(kind), u32(0), u32(0), u32(0), enc.encode(name + '\0')), box('minf', head, box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), box('stbl', ...stbl))));
  function moov(base) {
    const big = base + total > 4294967295, vn = V.durs.reduce((n, d) => n + d, 0), vlen = Math.round(vn / scale * MOV), out = []; let len = vlen;
    // Çözme sırası gösterme sırası değilse (B karesi) fark yazılır, en baştaki pay düzenleme listesiyle kesilir
    let t = 0, low = 0; const off = V.pts.map((p, i) => { const d = p - V.pts[0] - t; t += V.durs[i]; low = Math.min(low, d); return d; }), shift = off.some(d => d) ? off.map(d => d - low) : null, ct = shift && runs(shift);
    const avc1 = box('avc1', u32(0), u16(0), u16(1), u32(0), u32(0), u32(0), u32(0), u16(w), u16(h), u32(0x480000), u32(0x480000), u32(0), u16(1), new Uint8Array(32), u16(24), u16(0xffff), box('avcC', avcC), box('colr', enc.encode('nclx'), u16(color[0]), u16(color[1]), u16(color[2]), u8(color[3] ? 128 : 0)), box('pasp', u32(1), u32(1))), st = runs(V.durs), keys = V.keys.flatMap((k, i) => k ? [i + 1] : []);
    out.push(track(1, 'VideoHandler', 'vide', vlen, 0, scale, vn, cat([u32(w * 65536), u32(h * 65536)]), low < 0 ? [[vlen, -low]] : null, full('vmhd', 0, 1, new Uint8Array(8)), [full('stsd', 0, 0, u32(1), avc1), full('stts', 0, 0, u32(st.length / 2), table(st)), ...(ct ? [full('ctts', 0, 0, u32(ct.length / 2), table(ct))] : []), full('stss', 0, 0, u32(keys.length), table(keys)), stsc(V), stsz(V), stco(V, base, big)]));
    if (audio && A.sizes.length) {
      const { rate, channels, asc, delay = 0, start = 0 } = audio, n = A.sizes.length * 1024, skip = Math.max(0, delay - Math.round(Math.min(0, start) * rate)), late = Math.max(0, Math.round(start * MOV)), play = Math.max(1, Math.min(Math.round((n - skip) / rate * MOV), vlen - late || 1)), alen = play + late; len = Math.max(len, alen);
      // play resmin süresiyle sınırlıdır: sonda donmuş kare kalmaz
      const max = Math.max(...splitMax(A.sizes)), rateAvg = Math.round(A.sizes.reduce((q, s) => q + s, 0) * 8 / (n / rate)), dsi = cat([u8(5, asc.length), asc]), dcd = cat([u8(4, 13 + dsi.length, 0x40, 0x15), u8(max >> 16 & 255, max >> 8 & 255, max & 255), u32(rateAvg), u32(rateAvg), dsi]), es = cat([u8(3, 3 + dcd.length + 3), u16(2), u8(0), dcd, u8(6, 1, 2)]);
      const mp4a = box('mp4a', u32(0), u16(0), u16(1), u32(0), u32(0), u16(channels), u16(16), u32(0), u32(rate * 65536), full('esds', 0, 0, es)), edit = late || skip || play < Math.round(n / rate * MOV) ? [...(late ? [[late, -1]] : []), [play, skip]] : null;
      out.push(track(2, 'SoundHandler', 'soun', alen, 0, rate, n, cat([u32(0), u32(0)]), edit, full('smhd', 0, 0, u32(0)), [full('stsd', 0, 0, u32(1), mp4a), full('stts', 0, 0, u32(1), u32(A.sizes.length), u32(1024)), stsc(A), stsz(A), stco(A, base, big)]));
    }
    return box('moov', full('mvhd', 0, 0, when(), when(), u32(MOV), u32(len), u32(0x10000), u16(0x100), u16(0), u32(0), u32(0), MATRIX, new Uint8Array(24), u32(3)), ...out);
  }
  return {
    get bytes() { return total; }, get frames() { return V.sizes.length; },
    /** pts, dur: scale biriminde. */ video(b, key, pts, dur) { V.keys.push(!!key); V.pts.push(pts); V.durs.push(dur); put(V, b); }, audio(b) { put(A, b); },
    end() {
      flush(); const ftyp = box('ftyp', enc.encode('mp42'), u32(0), enc.encode('isommp42avc1')), huge = total + 16 > 4294967295, head = huge ? cat([u32(1), enc.encode('mdat'), u64(total + 16)]) : cat([u32(total + 8), enc.encode('mdat')]);
      let m = moov(0), base = ftyp.length + m.length + head.length; m = moov(base); if (ftyp.length + m.length + head.length !== base) { base = ftyp.length + m.length + head.length; m = moov(base); } // 4 GB sınırını geçen yerler sekiz baytla yazılır
      return new Blob([ftyp, m, head, ...parts], { type: 'video/mp4' });
    },
  };
}
function splitMax(a) { const out = []; for (let i = 0; i < a.length; i += 8192) out.push(Math.max(...a.slice(i, i + 8192))); return out; }

/* ---------------- H.264 ---------------- */
/** Ek B akışındaki (00 00 01) birimler. */
export function units(b) {
  const at = []; for (let i = 0; i + 2 < b.length; i++) if (b[i + 2] > 1) i += 2; else if (b[i] === 0 && b[i + 1] === 0 && b[i + 2] === 1) { at.push(i); i += 2; }
  return at.map((s, i) => { let e = i + 1 < at.length ? at[i + 1] : b.length; while (e > s + 3 && b[e - 1] === 0) e--; return b.subarray(s + 3, e); }).filter(u => u.length);
}
/** Birimler boylarıyla mı dizili? Boyların toplamı baytlara tam oturur. */
const sized = b => { let i = 0; while (i + 4 <= b.length) i += 4 + num(b, i); return i === b.length; };
/** Ek B mi? Boyu 256 ile 511 arasında olan birim de 00 00 01 ile başlar: boylar tutuyorsa Ek B değildir. */
export const annexB = b => b.length > 4 && b[0] === 0 && b[1] === 0 && (b[2] === 1 || b[2] === 0 && b[3] === 1) && !sized(b);
/** Birimler mp4'teki gibi: önlerinde boyları. SPS, PPS ve ayraçlar başlıkta olduğu için atılır. */
export const lengthed = list => cat(list.filter(u => ![7, 8, 9].includes(u[0] & 31)).flatMap(u => [u32(u.length), u]));
/** SPS'in içi: profil, boy. */
export function readSps(sps) {
  const r = []; for (let i = 1; i < sps.length; i++) if (!(sps[i] === 3 && sps[i - 1] === 0 && sps[i - 2] === 0)) r.push(sps[i]);
  let p = 24; const bit = () => r[p >> 3] >> (7 - (p++ & 7)) & 1, bits = n => { let v = 0; while (n--) v = v * 2 + bit(); return v; }, ue = () => { let z = 0; while (!bit() && z < 32) z++; return 2 ** z - 1 + bits(z); }, se = () => { const v = ue(); return v & 1 ? (v + 1) / 2 : -v / 2; };
  const profile = r[0], level = r[2]; let chroma = 1, depth = 0; ue();
  if ([100, 110, 122, 244, 44, 83, 86, 118, 128].includes(profile)) { chroma = ue(); if (chroma === 3) bit(); depth = ue(); ue(); bit(); if (bit()) for (let i = 0; i < (chroma === 3 ? 12 : 8); i++) if (bit()) { let l = 8, n = 8; for (let k = 0; k < (i < 6 ? 16 : 64); k++) { if (n) n = (l + se() + 256) % 256; l = n || l; } } }
  ue(); const poc = ue(); if (poc === 0) ue(); else if (poc === 1) { bit(); se(); se(); for (let i = ue(); i > 0; i--) se(); } ue(); bit(); const mw = ue() + 1, mh = ue() + 1, frame = bit(); if (!frame) bit(); bit(); let l = 0, rr = 0, t = 0, b = 0; if (bit()) { l = ue(); rr = ue(); t = ue(); b = ue(); }
  const cx = chroma === 0 || chroma === 3 ? 1 : 2, cy = (chroma === 1 ? 2 : 1) * (2 - frame); return { profile, level, chroma, depth, w: mw * 16 - (l + rr) * cx, h: (2 - frame) * mh * 16 - (t + b) * cy };
}
/**
 * H.264 başlığının (avcC) söylediği renkler: [renk uzayı, eğri, matris, tam aralık mı]; söylemiyorsa null. Kutudaki renk (colr) buna uymalıdır: telefonun kaydedicisi tam aralık yazıp kutuya hiçbir şey koymayabilir,
 * iki yer farklı söylerse galerilerin kimi filmi soluk, kimi koyu gösterir.
 */
export function avcColor(avcC) {
  const n = avcC[6] << 8 | avcC[7], b = []; for (let i = 8, z = 0; i < 8 + n && i < avcC.length; i++) { if (z >= 2 && avcC[i] === 3) { z = 0; continue; } z = avcC[i] ? 0 : z + 1; b.push(avcC[i]); }
  let p = 8; const bit = () => (p >= b.length * 8 ? NaN : b[p >> 3] >> (7 - (p++ & 7)) & 1), u = k => { let v = 0; while (k--) v = v * 2 + bit(); return v; }, ue = () => { let k = 0; while (bit() === 0 && k < 32) k++; return 2 ** k - 1 + u(k); }, se = () => { const v = ue(); return v & 1 ? (v + 1) / 2 : -v / 2; };
  const profile = u(8); u(16); ue(); if ([100, 110, 122, 244, 44, 83, 86, 118, 128].includes(profile)) { const c = ue(); if (c === 3) u(1); ue(); ue(); u(1); if (u(1)) for (let i = 0; i < (c === 3 ? 12 : 8); i++) if (u(1)) { let last = 8, next = 8; for (let k = 0; k < (i < 6 ? 16 : 64); k++) { if (next) next = (last + se() + 256) % 256; last = next || last; } } }
  ue(); const order = ue(); if (order === 0) ue(); else if (order === 1) { u(1); se(); se(); for (let i = ue(); i > 0; i--) se(); } ue(); u(1); ue(); ue(); if (!u(1)) u(1); u(1); if (u(1)) { ue(); ue(); ue(); ue(); } if (!u(1)) return null;
  if (u(1) && u(8) === 255) u(32); if (u(1)) u(1); if (!u(1)) return null; u(3); const full = u(1), said = u(1), c = said ? [u(8), u(8), u(8)] : [2, 2, 2]; return Number.isNaN(full) || c.some(Number.isNaN) ? null : [...c, full];
}
/** SPS ve PPS'ten mp4 başlığı. */
export function avcConfig(sps, pps) { const s = readSps(sps), high = [100, 110, 122, 144].includes(s.profile); return cat([u8(1, sps[1], sps[2], sps[3], 0xff, 0xe1), u16(sps.length), sps, u8(1), u16(pps.length), pps, ...(high ? [u8(0xfc | s.chroma, 0xf8 | s.depth, 0xf8, 0)] : [])]); }

/* ---------------- Okuma ---------------- */
/** Dosyayı pencere pencere okur. */
export function reader(blob, win = 1 << 20) {
  let at = 0, buf = new Uint8Array(0);
  return async (o, n) => { n = Math.min(n, blob.size - o); if (n <= 0) return new Uint8Array(0); if (o < at || o + n > at + buf.length) { at = o; buf = new Uint8Array(await blob.slice(o, o + Math.max(n, win)).arrayBuffer()); } return buf.subarray(o - at, o - at + n); };
}
const num = (b, o, n = 4) => { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + b[o + i]; return v; }, name4 = (b, o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
/** Bir kutunun içindekiler: [ad, başı, sonu]. */
function* inside(b, o, end) { while (o + 8 <= end) { let n = num(b, o), h = 8; if (n === 1) { n = num(b, o + 8, 8); h = 16; } else if (n === 0) n = end - o; if (n < h) return; yield [name4(b, o + 4), o + h, Math.min(end, o + n)]; o += n; } }
const find = (b, o, end, path) => { for (const name of path) { let hit = null; for (const q of inside(b, o, end)) if (q[0] === name) { hit = q; break; } if (!hit) return null; [, o, end] = hit; } return [o, end]; };

function entry(b, o, end) { // stsd'nin ilk kaydı
  const [name, s, e] = inside(b, o + 8, end).next().value, out = { name };
  if (name === 'avc1' || name === 'avc3' || name === 'vp09' || name === 'av01' || name === 'hvc1' || name === 'hev1' || name === 'encv') { out.w = num(b, s + 24, 2); out.h = num(b, s + 26, 2); for (const [k, p, q] of inside(b, s + 78, e)) { if (k === 'avcC') out.config = b.slice(p, q); if (k === 'colr' && name4(b, p) === 'nclx') out.color = [num(b, p + 4, 2), num(b, p + 6, 2), num(b, p + 8, 2), b[p + 10] >> 7]; } }
  else { out.channels = num(b, s + 16, 2); out.rate = num(b, s + 24, 2); for (const [k, p, q] of inside(b, s + 28, e)) { if (k === 'dOps') { const d = b.slice(p, q); out.config = cat([enc.encode('OpusHead'), u8(1, d[1]), u8(d[3], d[2]), u8(d[7], d[6], d[5], d[4]), u8(d[9], d[8]), d.subarray(10)]); } if (k === 'esds') { let i = p + 4; const skip = () => { while (b[i++] & 128); }; if (b[i++] === 3) { skip(); i += 3; if (b[i++] === 4) { skip(); i += 13; if (b[i++] === 5) { let n = 0, c; do { c = b[i++]; n = n << 7 | c & 127; } while (c & 128); out.config = b.slice(i, i + n); } } } } } }
  return out;
}
const CODEC = { avc1: 'avc', avc3: 'avc', vp08: 'vp8', vp09: 'vp9', av01: 'av1', mp4a: 'aac', Opus: 'opus', hvc1: 'hevc', hev1: 'hevc' };

async function readMp4(blob) {
  const read = reader(blob), tracks = new Map(); let plain = true, moovAt = -1, mdatAt = -1;
  for (let o = 0; o + 8 <= blob.size;) {
    const h = await read(o, 16); let n = num(h, 0), head = 8; const name = name4(h, 4); if (n === 1) { n = num(h, 8, 8); head = 16; } else if (n === 0) n = blob.size - o; if (n < head) break; // yarım kalmış dosyanın son kutusu
    if (name === 'mdat') { if (mdatAt < 0) mdatAt = o; }
    if (name === 'moov' && o + n <= blob.size) {
      moovAt = o; const b = (await read(o + head, n - head)).slice(); for (const [k, s, e] of inside(b, 0, b.length)) {
        if (k === 'mvex') { plain = false; for (const [q, p] of inside(b, s, e)) if (q === 'trex') { const T = tracks.get(num(b, p + 4)); if (T) T.def = { dur: num(b, p + 12), size: num(b, p + 16), flags: num(b, p + 20) }; } }
        if (k !== 'trak') continue; const tk = find(b, s, e, ['tkhd']), md = find(b, s, e, ['mdia', 'mdhd']), hd = find(b, s, e, ['mdia', 'hdlr']), sb = find(b, s, e, ['mdia', 'minf', 'stbl']); if (!tk || !md || !sb) continue;
        const T = { id: num(b, tk[0] + (b[tk[0]] ? 20 : 12)), scale: num(b, md[0] + (b[md[0]] ? 20 : 12)), kind: name4(b, hd[0] + 8), samples: [], next: 0, def: {}, shift: 0 }; tracks.set(T.id, T); const el = find(b, s, e, ['edts', 'elst']); if (el && !b[el[0]]) for (let i = 0, c = num(b, el[0] + 4); i < c; i++) { const len = num(b, el[0] + 8 + i * 12), mt = num(b, el[0] + 12 + i * 12); if (mt === 0xffffffff) T.shift += len / 1000; else T.shift -= mt / T.scale; }
        const at = {}; for (const [q, p, z] of inside(b, ...sb)) at[q] = [p, z]; Object.assign(T, entry(b, ...at.stsd)); T.codec = CODEC[T.name] || T.name; const sz = at.stsz && num(b, at.stsz[0] + 8), all = at.stsz && num(b, at.stsz[0] + 4), co = at.stco || at.co64; if (!sz) continue;
        const w = at.co64 ? 8 : 4, cn = num(b, co[0] + 4), sn = num(b, at.stsc[0] + 4), keys = at.stss && new Set(Array.from({ length: num(b, at.stss[0] + 4) }, (_, i) => num(b, at.stss[0] + 8 + i * 4))); let i = 0, r = 0; for (let c = 1; c <= cn && i < sz; c++) { while (r + 1 < sn && num(b, at.stsc[0] + 8 + (r + 1) * 12) <= c) r++; let o2 = num(b, co[0] + 8 + (c - 1) * w, w); for (let q = num(b, at.stsc[0] + 12 + r * 12); q > 0 && i < sz; q--, i++) { const n2 = all || num(b, at.stsz[0] + 12 + i * 4); T.samples.push({ o: o2, n: n2, key: !keys || keys.has(i + 1), t: 0, d: 0 }); o2 += n2; } }
        i = 0; let t = 0; for (let k2 = 0, c = num(b, at.stts[0] + 4); k2 < c; k2++) for (let q = num(b, at.stts[0] + 8 + k2 * 8), d = num(b, at.stts[0] + 12 + k2 * 8); q > 0 && i < sz; q--, i++) { T.samples[i].t = t / T.scale; T.samples[i].d = d / T.scale; t += d; } if (at.ctts) { i = 0; for (let k2 = 0, c = num(b, at.ctts[0] + 4); k2 < c; k2++) for (let q = num(b, at.ctts[0] + 8 + k2 * 8), d = num(b, at.ctts[0] + 12 + k2 * 8) | 0; q > 0 && i < sz; q--, i++) T.samples[i].t += d / T.scale; }
      }
    }
    if (name === 'moof' && o + n <= blob.size) {
      plain = false; const b = (await read(o + head, n - head)).slice(); for (const [k, s, e] of inside(b, 0, b.length)) if (k === 'traf') {
        const tf = find(b, s, e, ['tfhd']); if (!tf) continue; let p = tf[0] + 4; const fl = num(b, tf[0]) & 0xffffff, T = tracks.get(num(b, p)); p += 4; if (!T) continue; let base = o, dur = T.def.dur, size = T.def.size, flags = T.def.flags; if (fl & 1) { base = num(b, p, 8); p += 8; } if (fl & 2) p += 4; if (fl & 8) { dur = num(b, p); p += 4; } if (fl & 16) { size = num(b, p); p += 4; } if (fl & 32) flags = num(b, p);
        const td = find(b, s, e, ['tfdt']); if (td) T.next = b[td[0]] ? num(b, td[0] + 4, 8) : num(b, td[0] + 4); let at = base;
        for (const [q, s2] of inside(b, s, e)) if (q === 'trun') { const f = num(b, s2) & 0xffffff, c = num(b, s2 + 4); let i = s2 + 8, first = null; if (f & 1) { at = base + (num(b, i) | 0); i += 4; } if (f & 4) { first = num(b, i); i += 4; } for (let j = 0; j < c; j++) { let d = dur, n2 = size, g = j || first == null ? flags : first, ct = 0; if (f & 256) { d = num(b, i); i += 4; } if (f & 512) { n2 = num(b, i); i += 4; } if (f & 1024) { g = num(b, i); i += 4; } if (f & 2048) { ct = num(b, i) | 0; i += 4; } if (at + n2 <= blob.size) T.samples.push({ o: at, n: n2, key: !(g & 0x10000), t: (T.next + ct) / T.scale, d: d / T.scale }); T.next += d; at += n2; } }
      }
    }
    o += n;
  }
  const T = [...tracks.values()].filter(q => q.samples.length); for (const q of T) if (q.shift) for (const s of q.samples) s.t += q.shift;
  return { box: 'mp4', plain: plain && moovAt >= 0 && moovAt < mdatAt, video: T.find(q => q.kind === 'vide') || null, audio: T.find(q => q.kind === 'soun') || null };
}

const WEBM = { V_VP8: 'vp8', V_VP9: 'vp9', V_AV1: 'av1', 'V_MPEG4/ISO/AVC': 'avc', A_OPUS: 'opus', A_VORBIS: 'vorbis', A_AAC: 'aac' }, INTO = new Set([0x18538067, 0x1654ae6b, 0xae, 0xe0, 0xe1, 0x1f43b675, 0xa0]); // Segment, Tracks, TrackEntry, Video, Audio, Cluster, BlockGroup
async function readWebm(blob) {
  const read = reader(blob), T = []; let cur = null, tick = 1e6, at = 0, o = 0;
  const vint = (b, i, keep) => { const l = Math.clz32(b[i]) - 23; let v = keep ? b[i] : b[i] & (1 << (8 - l)) - 1, ones = !keep && v === (1 << (8 - l)) - 1; for (let k = 1; k < l; k++) { ones &&= b[i + k] === 255; v = v * 256 + b[i + k]; } return [ones ? -1 : v, l]; };
  while (o < blob.size) {
    const h = await read(o, 12); if (h.length < 2 || !h[0]) break; const [id, a] = vint(h, 0, true); if (a > 4 || !h[a]) break; const [n, b] = vint(h, a); o += a + b; if (id === 0xae) T.push(cur = { samples: [], scale: 1000 }); if (INTO.has(id)) continue; if (n < 0) break; // boyu bilinmeyen yalnız kapsayıcılardır
    if (id === 0xa3 || id === 0xa1) { const p = await read(o, 4), [tr] = vint(p, 0), q = T.find(z => z.id === tr); if (q && o + n <= blob.size) q.samples.push({ o: o + 4, n: n - 4, key: id === 0xa1 || !!(p[3] & 128), t: (at + ((p[1] << 8 | p[2]) << 16 >> 16)) * tick / 1e9, d: 0 }); }
    else if (n <= 65536 && [0x2ad7b1, 0xe7, 0xd7, 0x83, 0x86, 0x63a2, 0xb0, 0xba, 0xb5, 0x9f, 0xfb].includes(id)) { const p = await read(o, n), v = () => num(p, 0, n); if (id === 0x2ad7b1) tick = v(); else if (id === 0xe7) at = v(); else if (id === 0xfb) { const q = cur && T.map(z => z.samples[z.samples.length - 1]).filter(Boolean).sort((x, y) => y.o - x.o)[0]; if (q) q.key = false; } else if (cur) { if (id === 0xd7) cur.id = v(); else if (id === 0x83) cur.kind = v() === 1 ? 'vide' : 'soun'; else if (id === 0x86) { cur.name = String.fromCharCode(...p).replace(/\0+$/, ''); cur.codec = WEBM[cur.name] || cur.name; } else if (id === 0x63a2) cur.config = p.slice(); else if (id === 0xb0) cur.w = v(); else if (id === 0xba) cur.h = v(); else if (id === 0x9f) cur.channels = v(); else if (id === 0xb5) cur.rate = new DataView(p.buffer, p.byteOffset, n)[n === 4 ? 'getFloat32' : 'getFloat64'](0); } }
    o += n;
  }
  for (const q of T) q.samples.forEach((s, i, L) => { s.d = L[i + 1] ? L[i + 1].t - s.t : i ? L[i - 1].d : 0.033; }); const L = T.filter(q => q.samples.length); return { box: 'webm', plain: false, video: L.find(q => q.kind === 'vide') || null, audio: L.find(q => q.kind === 'soun') || null };
}

/** Filmin izleri; tanınmayan dosyada box ''. */
export async function readFilm(blob) {
  const h = new Uint8Array(await blob.slice(0, 12).arrayBuffer()), none = { box: '', plain: false, video: null, audio: null }; if (h.length < 12) return none;
  return name4(h, 4) === 'ftyp' || name4(h, 4) === 'styp' ? readMp4(blob) : h[0] === 0x1a && h[1] === 0x45 && h[2] === 0xdf && h[3] === 0xa3 ? readWebm(blob) : none;
}
