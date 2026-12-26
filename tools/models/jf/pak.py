"""Sıkı model paketi (.bin, JFM2). Okuyan: src/models/pack.js

bake.py ve soft.py ara biçimi (JFM1: 16 bit konum, 12/24 baytlık köşeler) üretir; save() bunu düzeye göre yeterli duyarlığa indirir,
köşeleri üçgen sırasında komşularından tahmin eder ve artıkları kanal kanal deflate ile sıkıştırır (yaklaşık yarı boy).

dosya:  'JFM2' u32 | başlık boyu u32 | başlık (deflate JSON) | düzey 0 kanalları | düzey 1 ... (her kanal ayrı deflate)
başlık: mats, meta, step (düzey başına konum adımı, m), nb (normal biti), aq (gölge adımı), parts: ad -> {o, s, x?, alt?, l: [[köşe, indis, indis baytı] ya da null]}, lv: düzey -> kanal boyları
kanallar: indis | konum alt, üst bayt | normal alt, üst | gölge | malzeme | derili parçalarda: uv alt, üst | kemik+ağırlık+dalga | alt konum alt, üst | alt normal | ikiz alt, üst
ikiz: keskin kenarda aynı noktada duran köşelerin ikincisi konumunu k köşe öncesinden alır (0: yok, derili parçada hep 0); artığı 0 yazılır"""
import json, struct, zlib
import numpy as np
import ctypes
from numba import njit
import meshoptimizer as mo

STEP, NB, AQ, UVS = [4e-5, 7e-5, 1.5e-4, 4e-4], [10, 10, 9, 8], [6, 6, 8, 8], 3
WINDOW = 32  # tahmin için geriye bakılan üçgen sayısı


def _deflate(b):
    c = zlib.compressobj(9, zlib.DEFLATED, -15, 9); r = c.compress(bytes(b)) + c.flush(); return r


@njit(cache=True)
def _predict(idx, A, near, npar):
    """A: köşe x kanal tamsayı. İlk npar kanal paralelkenarla (a + b - c), sonraki near kanal komşu ortalamasıyla, kalanı tek komşudan tahmin edilir. -> artıklar (A - tahmin)"""
    nv, nc = A.shape; R = np.zeros_like(A); nxt = 0
    for t in range(0, len(idx), 3):
        for c in range(3):
            v = idx[t + c]
            if v != nxt: continue
            a, b, q = idx[t + (c + 1) % 3], idx[t + (c + 2) % 3], -1; a = a if a < nxt else -1; b = b if b < nxt else -1
            if a >= 0 and b >= 0:
                r = t - 3
                while r >= 0 and r >= t - 3 * WINDOW:
                    x, y, z = idx[r], idx[r + 1], idx[r + 2]
                    if (x == a or y == a or z == a) and (x == b or y == b or z == b): q = x if x != a and x != b else (y if y != a and y != b else z); break
                    r -= 3
            one = a if a >= 0 else (b if b >= 0 else v - 1)
            for k in range(nc):
                if one < 0: p = 0
                elif k < npar and q >= 0: p = A[a, k] + A[b, k] - A[q, k]
                elif k < npar + near and a >= 0 and b >= 0: p = (A[a, k] + A[b, k]) >> 1
                else: p = A[one, k]
                R[v, k] = A[v, k] - p
            nxt += 1
    assert nxt == nv; return R


def _twins(P):
    """Her köşe için aynı konumdaki en yakın önceki köşeye uzaklık; yoksa 0."""
    last, out = {}, np.zeros(len(P), np.int64)
    for v, p in enumerate(map(tuple, P.tolist())):
        u = last.get(p); last[p] = v
        if u is not None and v - u < 65536: out[v] = v - u
    return out


def _zig(r): r = ((r.astype(np.int64) + 32768) & 65535) - 32768; u = np.where(r < 0, -2 * r - 1, 2 * r); return (u & 255).astype(np.uint8), (u >> 8).astype(np.uint8)
def _first(idx, nv):
    """Köşeleri ilk geçiş sırasına dizer (okuyucu yeni köşeyi 'sıradaki' diye tanır)."""
    seq = idx[np.sort(np.unique(idx, return_index=True)[1])]; order = np.zeros(nv, np.int64) - 1; order[seq] = np.arange(len(seq)); return order[idx], seq


def read1(data):
    """JFM1 -> (başlık, {ad: [düzey: (ham köşe u8, indis, [alt u8])]})"""
    n, = struct.unpack_from('<I', data, 4); J = json.loads(data[8:8 + n]); at = 8 + n; out = {}
    for name, p in J['parts'].items():
        st = 24 if p.get('x') else 12; L = []
        for l in p['l']:
            if not l: L.append(None); continue
            nv, vl, ni, il = l[:4]; raw = np.frombuffer(np.asarray(mo.decode_vertex_buffer(nv, st, data[at:at + vl])).tobytes(), np.uint8)[:nv * st].reshape(nv, st); at += vl; idx = np.asarray(mo.decode_index_buffer(ni, 4, data[at:at + il])).astype(np.uint32).reshape(-1)[:ni]; at += il; alts = []
            for k in l[4:]: alts.append(np.frombuffer(np.asarray(mo.decode_vertex_buffer(nv, 8, data[at:at + k])).tobytes(), np.uint8)[:nv * 8].reshape(nv, 8)); at += k
            L.append((raw, idx, alts))
        out[name] = L
    return J, out


def pack(data):
    """JFM1 baytları -> JFM2 baytları"""
    J, P = read1(data); nl = max((len(l) for l in P.values()), default=0); H = {'mats': J['mats'], 'meta': J['meta'], 'step': STEP, 'nb': NB, 'aq': AQ, 'parts': {}, 'lv': []}; body = b''
    for name, p in J['parts'].items(): H['parts'][name] = {'o': p['o'], 's': p['s'], **({'x': 1, 'alt': p.get('alt', [])} if p.get('x') else {}), 'l': []}
    for L in range(nl):
        ch = [[] for _ in range(14)]
        for name, lv in P.items():
            p, h = J['parts'][name], H['parts'][name]
            if L >= len(lv): continue
            if lv[L] is None: h['l'].append(None); continue
            raw, idx, alts = lv[L]; idx, seq = _first(idx.astype(np.int64), len(raw)); raw = raw[seq]; nv = len(raw); soft = bool(p.get('x')); u16, i16 = np.ascontiguousarray(raw).view('<u2').astype(np.int64), np.ascontiguousarray(raw).view('<i2').astype(np.int64); k = p['s'] / max(p['s'], STEP[L]); nq = (1 << (NB[L] - 1)) - 1
            cols = [np.round(u16[:, 0:3] * k), np.round(i16[:, 4:6] / 32767 * nq)]; npar = 3
            if soft: cols = [cols[0], u16[:, 6:8] >> UVS, cols[1]]; npar = 5
            cols += [np.round(raw[:, 7:8] / AQ[L]), raw[:, 6:7]] + ([raw[:, 16:24]] if soft else []); A = np.column_stack(cols).astype(np.int64); R = _predict(idx, A, 2, npar)
            tw = _twins(A[:, :3]) if not soft else np.zeros(nv, np.int64); R[tw > 0, :3] = 0; ch[13].append(np.stack([tw & 255, tw >> 8]).astype(np.uint8).tobytes()); eb = bytes(mo.encode_index_buffer(idx.astype(np.uint32), len(idx), nv)); h['l'].append([nv, len(idx), len(eb)]); ch[0].append(eb); pos, rest = R[:, :3], R[:, npar:]; lo, hi = _zig(pos.T); ch[1].append(lo.tobytes()); ch[2].append(hi.tobytes()); lo, hi = _zig(rest[:, :2].T); ch[3].append(lo.tobytes()); ch[4].append(hi.tobytes()); ch[5].append((rest[:, 2] & 255).astype(np.uint8).tobytes()); ch[6].append((rest[:, 3] & 255).astype(np.uint8).tobytes())
            if soft:
                lo, hi = _zig(R[:, 3:5].T); ch[7].append(lo.tobytes()); ch[8].append(hi.tobytes()); ch[9].append((rest[:, 4:12].T & 255).astype(np.uint8).tobytes())
                for a in alts:
                    a = np.ascontiguousarray(a[seq]); d, nn = a.view('<i2')[:, :3].astype(np.int64), a.view(np.int8)[:, 6:8].astype(np.int64); B = np.column_stack([np.round(d / 4), np.round(nn / 2).clip(-63, 63)]).astype(np.int64); Q = _predict(idx, B, 5, 0); lo, hi = _zig(Q[:, :3].T); ch[10].append(lo.tobytes()); ch[11].append(hi.tobytes()); ch[12].append((Q[:, 3:].T & 255).astype(np.uint8).tobytes())
        sizes = []
        for i, c in enumerate(ch): z = b''.join(c); z = z if i < 13 or any(z) else b''; z = _deflate(z) if z else b''; sizes.append(len(z)); body += z
        while sizes and sizes[-1] == 0: sizes.pop()
        H['lv'].append(sizes)
    hd = _deflate(json.dumps(H, ensure_ascii=False, separators=(',', ':')).encode()); return b'JFM2' + struct.pack('<I', len(hd)) + hd + body


def save(path, data1):
    data = pack(data1); open(path, 'wb').write(data); return data


if __name__ == '__main__':  # python3 -m jf.pak eski.bin [yeni.bin]
    import sys
    a = open(sys.argv[1], 'rb').read(); b = pack(a); print(sys.argv[1], len(a), '->', len(b)); open(sys.argv[2], 'wb').write(b) if len(sys.argv) > 2 else None
