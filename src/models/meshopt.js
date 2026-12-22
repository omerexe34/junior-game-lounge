/**
 * meshoptimizer köşe/dizin çözücüsü (wasm'sız). Kaynak: Jasper St. Pierre'in başvuru çözücüsü,
 * Copyright (C) 2016-2026 Arseny Kapoulkine, MIT lisansı (https://github.com/zeux/meshoptimizer).
 */
const dezig = v => (v >>> 1) ^ -(v & 1);
const MODES = [[0, 2, 4, 8], [0, 1, 2, 4], [1, 2, 4, 8]];

/** count köşeyi (köşe başına stride bayt) out'a açar. */
export function decodeVertices(out, count, stride, src) {
  const version = src[0] & 15, block = Math.min((0x2000 / stride) & ~15, 256), deltas = new Uint8Array(block * stride);
  const tail = version ? stride + stride / 4 : stride, end = src.length - tail, last = src.slice(end, end + stride), channels = version ? src.slice(end + stride, end + tail) : null;
  let s = 1;
  for (let base = 0; base < count; base += block) {
    const n = Math.min(count - base, block), groups = (n + 15) >>> 4, header = (groups + 3) >>> 2, control = s; if (version) s += stride / 4; deltas.fill(0);
    for (let b = 0; b < stride; b++) {
      const at = b * n, mode = version ? (src[control + (b >>> 2)] >>> ((b & 3) << 1)) & 3 : 0; if (mode === 2) continue;
      if (mode === 3) { deltas.set(src.subarray(s, s + n), at); s += n; continue; }
      const head = s, M = MODES[version ? mode + 1 : 0]; s += header;
      for (let g = 0; g < groups; g++) {
        const bits = M[(src[head + (g >>> 2)] >>> ((g & 3) << 1)) & 3]; let o = at + (g << 4), p = s;
        if (bits === 0) continue; if (bits === 8) { for (let k = 0; k < 16 && o < deltas.length; k++) deltas[o++] = src[s + k]; s += 16; continue; }
        s += bits * 2; const mask = (1 << bits) - 1, per = 8 / bits;
        for (let k = 0; k < 16; k++) { const q = k % per, shift = bits === 1 ? q : 8 - bits - q * bits; let d = (src[p + ((k / per) | 0)] >>> shift) & mask; if (d === mask) d = src[s++]; if (o < deltas.length) deltas[o] = d; o++; }
      }
    }
    for (let e = 0; e < n; e++) for (let g = 0; g < stride; g += 4) {
      const mode = version ? channels[g >>> 2] & 3 : 0, at = (base + e) * stride + g;
      if (mode === 0) for (let b = 0; b < 4; b++) out[at + b] = last[g + b] = last[g + b] + dezig(deltas[(g + b) * n + e]);
      else if (mode === 1) for (let b = 0; b < 4; b += 2) { const v = (last[g + b] + (last[g + b + 1] << 8) + dezig(deltas[(g + b) * n + e] + (deltas[(g + b + 1) * n + e] << 8))) & 65535; out[at + b] = last[g + b] = v; out[at + b + 1] = last[g + b + 1] = v >>> 8; }
      else { const D = k => deltas[(g + k) * n + e] << (8 * k), d = D(0) | D(1) | D(2) | D(3), rot = channels[g >>> 2] >>> 4, v = (last[g] | (last[g + 1] << 8) | (last[g + 2] << 16) | (last[g + 3] << 24)) ^ (rot ? (d >>> rot) | (d << (32 - rot)) : d); for (let b = 0; b < 4; b++) out[at + b] = last[g + b] = v >>> (8 * b); }
    }
  }
  return out;
}

/** Üçgen dizinlerini açar (count = üçgen x 3). */
export function decodeTriangles(out, count, src) {
  const tris = count / 3, aux = src.length - 16, edge = new Uint32Array(32), vert = new Uint32Array(16); let code = 1, data = 1 + tris, eo = 0, vo = 0, next = 0, last = 0, o = 0;
  const leb = () => { let n = 0; for (let i = 0; ; i += 7) { const b = src[data++]; n |= (b & 127) << i; if (b < 128) return n; } }, far = () => (last += dezig(leb()));
  const V = n => vert[(vo - 1 - n) & 15], pushV = v => { vert[vo] = v; vo = (vo + 1) & 15; }, pushE = (a, b) => { edge[eo] = a; edge[eo + 1] = b; eo = (eo + 2) & 31; };
  for (let i = 0; i < tris; i++) {
    const c0 = src[code++], hi = c0 >>> 4, lo = c0 & 15; let a, b, c;
    if (hi < 15) {
      a = edge[(eo - 1 - hi * 2) & 31]; b = edge[(eo - 2 - hi * 2) & 31];
      if (lo > 0 && lo < 13) c = V(lo); else { c = lo === 0 ? next++ : lo === 13 ? --last : lo === 14 ? ++last : far(); pushV(c); }
      pushE(b, c); pushE(c, a);
    } else {
      let e; if (lo < 14) { e = src[aux + lo]; a = next++; } else { e = src[data++]; if (e === 0) next = 0; a = lo === 14 ? next++ : far(); }
      const z = e >>> 4, w = e & 15, long = lo >= 14; b = z === 0 ? next++ : z === 15 && long ? far() : V(z - 1); c = w === 0 ? next++ : w === 15 && long ? far() : V(w - 1);
      pushV(a); if (z === 0 || (z === 15 && long)) pushV(b); if (w === 0 || (w === 15 && long)) pushV(c); pushE(a, b); pushE(b, c); pushE(c, a);
    }
    out[o++] = a; out[o++] = b; out[o++] = c;
  }
  return out;
}
