"""Hızlı alanlar: pahalı bir SDF'yi düzenli ızgarada bir kez örnekler, sonra kübik ara değerle okur (yüzey ve normal pürüzsüz kalır)."""
import numpy as np
import shapely
from scipy.ndimage import map_coordinates, spline_filter

from . import sdf as S


def grid(f, h=.003, pad=.014, half=False):
    """S -> aynı katının ızgaradan okunan kopyası. half: x = 0'a göre simetrik (yalnız sol yarı hesaplanır)."""
    lo, hi = f.lo - pad, f.hi + pad; lo = lo.copy()
    if half: lo[0] = -5 * h
    n = np.ceil((hi - lo) / h).astype(int) + 1; g = np.stack(np.meshgrid(*[lo[i] + np.arange(n[i]) * h for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
    d = np.concatenate([f.fn(g[s:s + 150000]) for s in range(0, len(g), 150000)]).reshape(n); c = spline_filter(d, order=3, mode='nearest', output=np.float32)
    def fn(p):
        q = p.copy()
        if half: q[:, 0] = np.abs(q[:, 0])
        return map_coordinates(c, ((q - lo) / h).T, order=3, mode='nearest', prefilter=False, output=np.float64)
    return S.S(fn, f.lo, f.hi)


def flat(poly, h=.001, pad=.03):
    """Çokgenin işaretli uzaklığı: (a, b) -> d, ızgaradan."""
    shapely.prepare(poly); E = poly.boundary; x0, y0, x1, y1 = poly.bounds; lo = np.array([x0 - pad, y0 - pad]); n = np.ceil((np.array([x1 + pad, y1 + pad]) - lo) / h).astype(int) + 1
    a, b = np.meshgrid(lo[0] + np.arange(n[0]) * h, lo[1] + np.arange(n[1]) * h, indexing='ij'); q = shapely.points(a.ravel(), b.ravel()); d = shapely.distance(E, q); d = np.where(shapely.contains(poly, q), -d, d).reshape(n); c = spline_filter(d, order=3, mode='nearest', output=np.float32)
    return lambda u, v: map_coordinates(c, np.stack([(u - lo[0]) / h, (v - lo[1]) / h]), order=3, mode='nearest', prefilter=False, output=np.float64)


def prism(poly, a, b, axis='z', r=0.0, h=.001):
    """Çokgeni a..b arasında bir eksen boyunca uzatır. axis 'z': (x, y) çokgeni, 'y': (x, z) çokgeni, 'x': (z, y) çokgeni. r: kenar yuvarlaması."""
    D = flat(poly, h); i, j, k = {'z': (0, 1, 2), 'y': (0, 2, 1), 'x': (2, 1, 0)}[axis]; b0 = poly.bounds; m, hw = (a + b) / 2, (b - a) / 2
    def fn(p): u, v = D(p[:, i], p[:, j]) + r, np.abs(p[:, k] - m) - hw + r; return np.minimum(np.maximum(u, v), 0) + np.hypot(np.maximum(u, 0), np.maximum(v, 0)) - r
    lo, hi = np.zeros(3), np.zeros(3); lo[[i, j, k]] = b0[0], b0[1], a; hi[[i, j, k]] = b0[2], b0[3], b; return S.S(fn, lo, hi)


def _ring(C, res):
    """Kapalı 2B çizgiyi eşit aralıkla örnekler; keskin köşeler yerinde kalır."""
    C = np.asarray(C, float); C = C[:-1] if np.allclose(C[0], C[-1]) else C; d0 = C - np.roll(C, 1, 0); d1 = np.roll(C, -1, 0) - C; a = np.degrees(np.abs(np.angle(np.exp(1j * (np.arctan2(d1[:, 1], d1[:, 0]) - np.arctan2(d0[:, 1], d0[:, 0])))))); K = np.where(a > 32)[0]
    if len(K) == 0: K = np.array([0])
    out = []
    for i, k in enumerate(K):
        e = K[(i + 1) % len(K)]; idx = [(k + j) % len(C) for j in range(((e - k) % len(C) or len(C)) + 1)]; P = C[idx]; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; n = max(int(round(s[-1] / res)), 1); u = np.linspace(0, s[-1], n + 1)[:-1]; out.append(np.stack([np.interp(u, s, P[:, 0]), np.interp(u, s, P[:, 1])], 1))
    return np.vstack(out)


def sheet(poly, lift, t, res=.004, wrap=4, rings_in=()):
    """Eğri levha. poly: (u, v) düzlemindeki çokgen (delikli olabilir), lift: (n,2) -> (n,3) orta yüzey. rings_in: kenardan bu uzaklıklarda ek köşe sıraları (kenar pahı düzgün gölgelensin). -> üst, alt, kenar ağları ve üst/alt köşelerin (u, v) değerleri."""
    from scipy.spatial import Delaunay
    rings = [_ring(r.coords, res * .8) for r in [poly.exterior, *poly.interiors]]; x0, y0, x1, y1 = poly.bounds; gx, gy = np.meshgrid(np.arange(x0, x1 + res, res), np.arange(y0, y1 + res, res * .87)); gx[1::2] += res / 2; g = np.stack([gx.ravel(), gy.ravel()], 1); inn = poly.buffer(-(max(rings_in, default=0) + res * .55)); shapely.prepare(inn); g = g[shapely.contains(inn, shapely.points(g))]
    for d in rings_in:
        q = poly.buffer(-d); q = [q] if q.geom_type == 'Polygon' else list(q.geoms)
        for a_ in q:
            if a_.area > (res * .8) ** 2: g = np.vstack([g] + [_ring(r.coords, res * .8) for r in [a_.exterior, *a_.interiors]])
    Q = np.vstack(rings + [g]); T = Delaunay(Q).simplices; c = Q[T].mean(1); shapely.prepare(poly); T = T[shapely.contains(poly, shapely.points(c))]; a = Q[T[:, 1]] - Q[T[:, 0]]; b = Q[T[:, 2]] - Q[T[:, 0]]; cr = a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]; T = T[np.abs(cr) > 1e-9]; cr = cr[np.abs(cr) > 1e-9]; T[cr < 0] = T[cr < 0][:, ::-1]
    P = lift(Q); e = 5e-4; du = (lift(Q + [e, 0]) - lift(Q - [e, 0])) / (2 * e); dv = (lift(Q + [0, e]) - lift(Q - [0, e])) / (2 * e); N = np.cross(du, dv); N /= np.linalg.norm(N, axis=1)[:, None]
    top, bot = (P + N * t / 2, N, T), (P - N * t / 2, -N, T[:, ::-1]); V, Nn, F, k0, nv = [], [], [], 0, 0; ph = np.linspace(np.pi / 2, -np.pi / 2, wrap + 1)
    for r in rings:
        n = len(r); i = np.arange(k0, k0 + n); d = np.roll(r, -1, 0) - np.roll(r, 1, 0); m = np.stack([d[:, 1], -d[:, 0]], 1); m /= np.maximum(np.linalg.norm(m, axis=1), 1e-12)[:, None]
        if shapely.contains(poly, shapely.points(r + m * 1e-4)).mean() > .5: m = -m
        E = du[i] * m[:, :1] + dv[i] * m[:, 1:]; E -= (E * N[i]).sum(1)[:, None] * N[i]; E /= np.maximum(np.linalg.norm(E, axis=1), 1e-9)[:, None]
        for h in ph: V.append(P[i] + (E * np.cos(h) * .9 + N[i] * np.sin(h)) * t / 2); Nn.append(E * np.cos(h) + N[i] * np.sin(h))
        j = np.arange(n); j1 = (j + 1) % n
        for q in range(wrap): A, B = nv + q * n, nv + (q + 1) * n; F += [np.stack([A + j, B + j, B + j1], 1), np.stack([A + j, B + j1, A + j1], 1)]
        nv += n * (wrap + 1); k0 += n
    V, Nn, F = np.vstack(V), np.vstack(Nn), np.vstack(F); g = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); bad = (g * Nn[F].mean(1)).sum(1) < 0; F[bad] = F[bad][:, ::-1]; return top, bot, (V, Nn, F), Q


def thin(m, e, nw=.010):
    """Ağı e metre hatayla önceden sadeleştirir (az görünen iç yüzeyler için)."""
    from . import bake
    v, n, t = m; T = bake.simplify(np.asarray(v, float), np.asarray(n, float), np.asarray(t), e, nw); u, i = np.unique(T, return_inverse=True); return v[u], n[u], i.reshape(-1, 3)
