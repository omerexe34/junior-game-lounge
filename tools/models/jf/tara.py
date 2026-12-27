"""Çabuk önizleme: derinlik tamponlu tarayıcı (numba). Gölge atmaz; insan örgüsüne ve boyasına bakarken bak.py'nin ışın izlemesinden yüz kat çabuktur.
tara(ağlar, (göz, bakılan, dikey açı), (en, boy)) -> (boy, en, 3) sRGB. ağ: {V, N, T, uv, img, renk} (bak.resimle ile aynı)."""
import numpy as np
from numba import njit
from .mesh import unit
GUNES = unit(np.array([-.55, .72, .62]))

@njit(cache=True, fastmath=True)
def _cek(S, W, N, U, C, T, img, w, h, zb, out, g, tek):
    ih, iw = img.shape[0], img.shape[1]
    for t in range(len(T)):
        a, b, c = T[t]
        if S[a, 2] < .02 or S[b, 2] < .02 or S[c, 2] < .02: continue
        d = (S[b, 0] - S[a, 0]) * (S[c, 1] - S[a, 1]) - (S[c, 0] - S[a, 0]) * (S[b, 1] - S[a, 1])
        if abs(d) < 1e-12: continue
        x0, x1 = max(int(min(S[a, 0], S[b, 0], S[c, 0])), 0), min(int(max(S[a, 0], S[b, 0], S[c, 0])) + 1, w - 1); y0, y1 = max(int(min(S[a, 1], S[b, 1], S[c, 1])), 0), min(int(max(S[a, 1], S[b, 1], S[c, 1])) + 1, h - 1); ters = d > 0
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                px, py = x + .5, y + .5; q = ((px - S[a, 0]) * (S[c, 1] - S[a, 1]) - (S[c, 0] - S[a, 0]) * (py - S[a, 1])) / d; r = ((S[b, 0] - S[a, 0]) * (py - S[a, 1]) - (px - S[a, 0]) * (S[b, 1] - S[a, 1])) / d; p = 1 - q - r
                if p < 0 or q < 0 or r < 0: continue
                p /= S[a, 2]; q /= S[b, 2]; r /= S[c, 2]; z = 1 / (p + q + r)
                if z >= zb[y, x]: continue
                zb[y, x] = z; p *= z; q *= z; r *= z; n0 = p * N[a, 0] + q * N[b, 0] + r * N[c, 0]; n1 = p * N[a, 1] + q * N[b, 1] + r * N[c, 1]; n2 = p * N[a, 2] + q * N[b, 2] + r * N[c, 2]; l = 1 / max((n0 * n0 + n1 * n1 + n2 * n2) ** .5, 1e-9) * (-1 if ters else 1); n0 *= l; n1 *= l; n2 *= l
                gun = max(0., n0 * g[0] + n1 * g[1] + n2 * g[2]); koy = .55 if ters else 1.; u = p * U[a, 0] + q * U[b, 0] + r * U[c, 0]; v = 1 - (p * U[a, 1] + q * U[b, 1] + r * U[c, 1]); fx, fy = u * iw - .5, v * ih - .5; i, j = int(np.floor(fx)), int(np.floor(fy)); fx -= i; fy -= j
                i0, i1, j0, j1 = min(max(i, 0), iw - 1), min(max(i + 1, 0), iw - 1), min(max(j, 0), ih - 1), min(max(j + 1, 0), ih - 1)
                for k in range(3):
                    s = (img[j0, i0, k] * (1 - fx) + img[j0, i1, k] * fx) * (1 - fy) + (img[j1, i0, k] * (1 - fx) + img[j1, i1, k] * fx) * fy; al = s ** 2.2 * (p * C[a, k] + q * C[b, k] + r * C[c, k]) * koy
                    out[y, x, k] = al * (gun * (1.75, 1.55, 1.25)[k] + (.5 + .5 * n1) * (.55, .62, .72)[k] + (.5 - .5 * n1) * (.32, .27, .2)[k])
_BOS = np.ones((1, 1, 3))
def tara(L, kam, boy=(420, 520), aa=3, zemin=(.50, .66, .74)):
    w, h = boy[0] * aa, boy[1] * aa; g, c, a = kam; g, c = np.array(g, float), np.array(c, float); f = unit(c - g); r = unit(np.cross(f, [0, 1, 0])); u = np.cross(r, f); t = h / 2 / np.tan(np.radians(a) / 2); zb = np.full((h, w), 1e9); out = np.tile(np.array(zemin, float), (h, w, 1))
    for m in L:
        V = np.asarray(m['V'], float); d = V - g; z = d @ f; S = np.stack([w / 2 + d @ r / np.maximum(z, 1e-6) * t, h / 2 - d @ u / np.maximum(z, 1e-6) * t, z], 1); img = np.asarray(m['img'], float) if m.get('img') is not None else _BOS
        _cek(S, V, np.asarray(m['N'], float), np.asarray(m['uv'], float) if m.get('uv') is not None else np.zeros((len(V), 2)), np.asarray(m['renk'], float) if m.get('renk') is not None else np.ones((len(V), 3)), np.asarray(m['T'], np.int64), img, w, h, zb, out, GUNES, False)
    out = out.reshape(h // aa, aa, w // aa, aa, 3).mean((1, 3)); return np.clip(out / (1 + .18 * out), 0, 1) ** (1 / 2.2)
