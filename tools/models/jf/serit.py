"""Şerit örgüsü: kesiti bir yol boyunca sürüklenen gövdeler (köprü, taç kolu). Köşe çizgileri her düzeyde aynı yerde ve keskindir; SDF ağının sadeleşince buruşan yüzü burada olmaz.
Kesit, sırası her durakta aynı olan köşelerdir; iki köşe arası bir şerittir ve tek normali vardır, köşede dar bir pah iki şeridin normalini birleştirir."""

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.interpolate import PchipInterpolator
from . import mesh as M

DENSE = 281


def track(keys, soft=0.010, odd=(0,), n=DENSE):
    """Anahtar satırlar -> n sık durak. keys: ilk iki sütun yolun önden (x, y) izi, gerisi serbest ölçüler; ilk satır simetri düzlemindedir, odd sütunları orada işaret değiştirir. soft: yumuşatma boyu (m)."""
    K = np.asarray(keys, float)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(K[:, :2], axis=0).T))]
    q = np.linspace(0, s[-1], n)
    y = PchipInterpolator(s, K, axis=0)(q)
    k = soft / (q[1] - q[0])
    if k > 0.1:
        a = 2 * y[-1] - y[-2 : -n - 1 : -1]
        b = y[:0:-1].copy()
        b[:, list(odd)] *= -1
        y = gaussian_filter1d(np.vstack([b, y, a]), k, axis=0)[n - 1 : 2 * n - 1]
        y[0, list(odd)] = 0
    return q, y


def _unit(v):
    l = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.maximum(l, 1e-12), l[..., 0]


class Strip:
    """P: (durak, köşe, 3) sık kesitler, kapalı çokgen. bevel: köşe başına pah (m) ya da tek sayı. mats: şerit başına malzeme ya da tek ad. mirror: x=0'da aynası da vardır, dikiş yumuşak kalır.
    plug: (x, malzeme, pay): ortadan |x|'e kadarki dilim başka malzemedir ve pay kadar içeride durur (kemere oturan plaka); basamağın yüzü kapanır.
    smooth: iki komşu yüzün ortak normal paylaştığı köşeler: pahsız ve dikişsiz, kesit yuvarlak okunur. cap: son durak kapaklıdır."""

    def __init__(s, P, mat, bevel=0.0007, mirror=True, plug=None, smooth=(), cap=False):
        s.P, s.mirror, s.cut, s.smooth, s.cap = P, mirror, None, list(smooth), cap
        n, c = P.shape[:2]
        s.bevel = np.broadcast_to(np.asarray(bevel, float), (c,)).copy()
        s.mats = [mat] * c if isinstance(mat, str) else mat
        Q = np.roll(P, -1, 1)
        d, L = _unit(Q - P)
        t = np.gradient((P + Q) / 2, axis=0)
        N, k = _unit(np.cross(t, d))
        flat = (P - P.mean(1, keepdims=True) + Q - P.mean(1, keepdims=True)) / 2
        N *= np.sign(((N * flat).sum(-1) * L * np.linalg.norm(t, axis=-1)).sum())
        for j in range(c):  # boyu sıfıra inen şeridin normali en yakın dolu durağınkidir
            ok = np.nonzero((L[:, j] > 0.0003) & (k[:, j] > 0))[0]
            if len(ok):
                N[:, j] = N[ok[np.abs(np.arange(n)[:, None] - ok).argmin(1)], j]
        if mirror:
            N[0, :, 0] = 0
            N[0] = _unit(N[0])[0]
        s.N, s.L, s.d = N, L, d
        if plug:
            x, s.inlay, h = plug
            m = np.roll(N, 1, 1) + N
            k = s.cut = int(np.searchsorted(P[:, :, 0].mean(1), x))
            s.low = P - h * m / np.maximum((np.roll(N, 1, 1) * N).sum(-1, keepdims=True) + 1, 0.5)
        turn = np.linalg.norm(np.diff(N, axis=0), axis=-1) * np.minimum(L[1:], 0.02) / 0.02
        s.cost = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P.mean(1), axis=0), axis=-1) / 0.16 + turn.max(1))]

    def mesh(s, count, bevel=True, stop=None):
        """count durakla ağ; bevel: pahlı köşeler (True, False ya da köşe listesi); stop: yolun kesildiği durak (gerisini katı verir). -> [(ağ, malzeme)]"""
        e = len(s.P) - 1 if stop is None else stop
        i = np.unique(np.searchsorted(s.cost, np.linspace(0, s.cost[e], count)).clip(0, e))
        i[0], i[-1] = 0, e
        if s.cut is None:
            return s._skin(s.P, i, bevel, s.mats)
        i[np.abs(i - s.cut).argmin()] = s.cut
        a, b = s.low[s.cut], s.P[s.cut]
        t = _unit(np.cross(b[1] - b[0], b[3] - b[2]))[0]
        t = t if t[0] < 0 else -t  # basamağın yüzü ortaya bakar
        c = len(a)
        j = np.arange(c)
        v = np.vstack([a, b])
        step = v, np.tile(t, (2 * c, 1)), np.vstack([np.stack([j, (j + 1) % c, (j + 1) % c + c], 1), np.stack([j, (j + 1) % c + c, j + c], 1)])
        rim = [(step, s.mats[0])] + ([(M.mirror(step), s.mats[0])] if s.mirror else [])
        return s._skin(s.low, i[i <= s.cut], bevel, [s.inlay] * c) + s._skin(s.P, i[i >= s.cut], bevel, s.mats) + rim

    def _skin(s, P, i, bevel, mats):
        P, N, L, d = P[i], s.N[i], s.L[i], s.d[i]
        c = P.shape[1]
        r = s.bevel * (np.isin(np.arange(c), bevel) if isinstance(bevel, (list, tuple)) else float(bevel))
        r[s.smooth] = 0
        w = np.minimum(r[None], 0.42 * np.minimum(L, np.roll(L, 1, 1)))  # sıfıra inen yüzün köşesinde pah da kapanır
        rn = np.roll(r, -1)
        A = P + d * w[..., None]
        B = np.roll(P, -1, 1) - d * np.roll(w, -1, 1)[..., None]
        m, g = len(i), np.arange(len(i) - 1)
        quad = lambda a, b: np.vstack([np.stack([a[g], b[g], b[g + 1]], 1), np.stack([a[g], b[g + 1], a[g + 1]], 1)])
        out = {}

        def put(a, na, b, nb, mat):
            v, n, t = out.setdefault(mat, ([], [], []))
            o = sum(map(len, v))
            v += [a, b]
            n += [na, nb]
            t.append(quad(o + np.arange(m), o + m + np.arange(m)))

        soft = np.isin(np.arange(c), s.smooth)
        S = _unit(np.roll(N, 1, 1) * np.maximum(np.roll(L, 1, 1), 1e-5)[..., None] + N * np.maximum(L, 1e-5)[..., None])[0]
        for j in range(c):
            k = (j + 1) % c
            put(A[:, j], S[:, j] if soft[j] else N[:, j], B[:, j], S[:, k] if soft[k] else N[:, j], mats[j])
            if rn[j] > 0:
                k = (j + 1) % c
                e = 0.6 * _unit(N[:, j] + N[:, k])[0]  # pahın iki ucu kendine doğru eğilir: arkası dönük yüzün normali kenarda siyah kıl çizmez
                put(B[:, j], _unit(N[:, j] + e)[0], A[:, k], _unit(N[:, k] + e)[0], mats[j])
        if s.cap and i[-1] == len(s.P) - 1:
            q, h = P[-1], np.arange(1, c - 1)
            z = _unit(s.P[-1].mean(0) - s.P[-9].mean(0))[0]
            v, n, t = out.setdefault(mats[0], ([], [], []))
            t.append(sum(map(len, v)) + np.stack([h * 0, h, h + 1], 1))
            v.append(q)
            n.append(np.tile(z, (c, 1)))
        res = []
        for mat, (v, n, t) in out.items():
            v, n, t = np.vstack(v), np.vstack(n), np.vstack(t)
            q = np.linalg.norm(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]), axis=1) > 2e-8
            v, n, t = _weld(v, n, t[q])
            res.append(((v, n, t), mat))
            if s.mirror:
                res.append((M.mirror((v, n, t)), mat))
        return res


def _weld(v, n, t):
    _, f, inv = np.unique(np.column_stack([np.round(v * 2e6), np.round(n * 200)]).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    t = inv.reshape(-1)[t]
    u, j = np.unique(t, return_inverse=True)
    return v[f][u], n[f][u], j.reshape(-1, 3)


# Düzey başına durak sayısı: vitrin, oyunda yüksek, orta, düşük
COUNT = (32, 15, 10, 5)


def bridge(keys, shape, soft=0.010, mat='leg', bevel=0.0008, plug=None, **k):
    """Köprünün yarısı. keys satırı: (dış x, dış y, iç x, iç y, ön z, arka z, serbest ölçüler...), ortadan bacağın içindeki köke.
    shape(w, a) -> [(kenardan içten dışa uzaklık u, z)] köşeler; w: genişlik, a: anahtar sütunlarının durak değerleri (a[4] ön, a[5] arka). 15. sütun varsa kesitin geriye doğru eğimidir: arkadaki köprü lastiğin yuvarlağını izler."""
    _, y = track(keys, soft, odd=(0, 2))
    a = y.T
    O, I = y[:, :2], y[:, 2:4]
    w = np.linalg.norm(O - I, axis=1)
    e = (O - I) / w[:, None]
    q = shape(w, a)
    P = np.stack([np.column_stack([I + e * (np.broadcast_to(u, w.shape))[:, None], np.broadcast_to(z, w.shape)]) for u, z in q], 1)
    if len(a) > 14:
        P[:, :, 1] += a[14][:, None] * (P[:, :, 2] - a[4][:, None])
    q = Strip(P, mat, bevel, plug=plug, **k)
    q.keys = a  # tektac.py kemer: aynı kesitlerin katısı
    return q


def arm(keys, shape, soft=0.006, mat='crown', bevel=0.0009):
    """Taç kolunun yarısı. keys satırı: (x, ön z, arka z, üst y, alt y, serbest ölçüler...); shape(a) -> [(z, y)] köşeler."""
    K = np.asarray(keys, float)
    _, y = track(np.column_stack([K[:, :1], K[:, :1] * 0, K[:, 1:]]), soft, odd=(0,))
    a = np.delete(y, 1, 1).T
    P = np.stack([np.column_stack([a[0], np.broadcast_to(h, a[0].shape), np.broadcast_to(z, a[0].shape)]) for z, h in shape(a)], 1)
    return Strip(P, mat, bevel)
