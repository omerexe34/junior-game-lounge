"""Doku parçalarını kare atlasa dizer. Parça kutusuyla değil kendi kenarıyla oturur (alt ve üst çizgisi, dört dönüş); büyükler ufuk çizgisinin en az boşluk bırakan yerine, küçükler arada kalan boşluklara konur.
Hazır dizici binlerce küçük parçada atlasın yarısından çoğunu boş bırakıyordu."""
import numpy as np
from numpy.lib.stride_tricks import sliding_window_view
from scipy.ndimage import minimum_filter1d, maximum_filter1d


def _duzle(p):
    """Parçayı en dar kutusuna döndürür."""
    a = np.deg2rad(np.arange(0, 90, 3)); c, s = np.cos(a), np.sin(a); x, y = p[:, :1] * c - p[:, 1:] * s, p[:, :1] * s + p[:, 1:] * c; i = (np.ptp(x, 0) * np.ptp(y, 0)).argmin(); return np.stack([x[:, i], y[:, i]], 1)


def _cizgi(p, e, pay):
    """Sütun başına alt ve üst sınır (nokta), pay kadar şişkin."""
    a, b = p[e[:, 0]], p[e[:, 1]]; n = max(2, int(np.ceil(np.abs(b - a).max() * 3)) + 1); q = (a[:, None] + (b - a)[:, None] * np.linspace(0, 1, n)[:, None]).reshape(-1, 2); x = np.floor(q[:, 0]).astype(int); w, h = x.max() + 1, int(np.ceil(q[:, 1].max())); lo, hi = np.full(w, h), np.zeros(w, int); np.minimum.at(lo, x, np.floor(q[:, 1]).astype(int)); np.maximum.at(hi, x, np.ceil(q[:, 1]).astype(int))
    lo, hi = np.pad(lo, pay, constant_values=h), np.pad(hi, pay); return np.maximum(minimum_filter1d(lo, 2 * pay + 1), 0), maximum_filter1d(hi, 2 * pay + 1) + 2 * pay


def _dene(P, E, en, pay):
    """-> (en alçak yükseklik, parça başına (dönüş, x, y)) ya da sığmazsa yükseklik en'i aşar."""
    don = [lambda q: q, lambda q: np.stack([-q[:, 1], q[:, 0]], 1), lambda q: -q, lambda q: np.stack([q[:, 1], -q[:, 0]], 1)]; S = np.zeros(en, int); dolu = np.zeros((en * 2, en), bool); boy = [np.ptp(p, 0) for p in P]; yer = [None] * len(P); kucuk = []
    for i in sorted(range(len(P)), key=lambda i: -boy[i].max()):
        if boy[i].max() < 26: kucuk.append(i); continue
        best = None
        for d in range(4):
            q = don[d](P[i]); q = q - q.min(0); lo, hi = _cizgi(q, E[i], pay); w = len(lo)
            if w > en: continue
            y = (sliding_window_view(S, w) - lo).max(1); y = np.maximum(y, 0); bos = y + lo.mean() - sliding_window_view(S, w).mean(1); puan = y + .5 * hi.max() + .9 * bos; x = puan.argmin()
            if best is None or puan[x] < best[0]: best = (puan[x], d, x, y[x], lo, hi)
        _, d, x, y, lo, hi = best; yer[i] = (d, x, y); S[x:x + len(lo)] = y + hi
        for j in range(len(lo)): dolu[y + lo[j]:y + hi[j], x + j] = True
        if S.max() > en * 1.6: return S.max(), yer
    kutu = {}
    for i in kucuk: w, h = np.ceil(boy[i]).astype(int) + 2 * pay + 1; d = int(h > w); kutu.setdefault((max(w, h), min(w, h)), []).append((i, d))
    for (w, h), L in sorted(kutu.items(), key=lambda k: -k[0][0] * k[0][1]):
        I = np.zeros((dolu.shape[0] + 1, en + 1), np.int32); np.cumsum(np.cumsum(dolu, 0, dtype=np.int32), 1, out=I[1:, 1:]); bos = (I[h:, w:] - I[:-h, w:] - I[h:, :-w] + I[:-h, :-w]) == 0; r, c = np.nonzero(bos); k = 0; n = len(r)
        for i, d in L:
            while k < n and dolu[r[k], c[k]:c[k] + w].any() | dolu[r[k] + h - 1, c[k]:c[k] + w].any(): k += 1
            y, x = r[k], c[k]; yer[i] = (d, x, y); dolu[y:y + h, x:x + w] = True; k += 1
    return np.nonzero(dolu.any(1))[0].max() + 1, yer


def diz(P, E, en=2048, texel=200., pay=1):
    """P: parça başına (n, 2) köşe (m), E: kenar çiftleri. -> (parça başına (n, 2) nokta konumu, metre başına nokta). texel üst sınırdır; sığana dek düşer."""
    P = [_duzle(p) for p in P]; don = [lambda q: q, lambda q: np.stack([-q[:, 1], q[:, 0]], 1), lambda q: -q, lambda q: np.stack([q[:, 1], -q[:, 0]], 1)]; t, son = texel, None
    for tur in range(9):
        h, yer = _dene([p * t for p in P], E, en, pay); print(f'  dizgi {t:.0f} px/m: yükseklik {h}', flush=True)
        if h <= en: son = (t, yer)
        if h <= en and (h > en * .975 or t >= texel) or tur > 5 and son: break
        t = min(texel, t * np.clip((en * .992 / h) ** .55, .7, 1.25))
    t, yer = son; out = []
    for p, (d, x, y) in zip(P, yer): q = don[d](p * t); out.append(q - q.min(0) + [x + pay, y + pay])
    return out, t
