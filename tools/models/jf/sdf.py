"""İşaretli uzaklık alanları ve ağa çevirme.

Bir katı `S` nesnesidir: çağrılınca (N,3) noktaların yaklaşık yüzey uzaklığını (m, içerisi eksi) verir. Birleşimler
yumuşaktır: `union(a, b, k=0.01)` 10 mm'lik kaynak/karbon geçişi bırakır. Kutusu uzaktaki noktalarda gerçek hesap yapılmaz.
"""
import numpy as np
from skimage.measure import marching_cubes

F = np.float32


def _p(v):
    return np.asarray(v, dtype=np.float64)


class S:
    """fn: (N,3) -> (N,), lo/hi: katıyı saran kutu."""

    def __init__(self, fn, lo, hi):
        self.fn, self.lo, self.hi = fn, _p(lo), _p(hi)

    def __call__(self, p, margin=0.03):
        q = np.maximum(np.maximum(self.lo - p, p - self.hi), 0)
        d = np.sqrt((q * q).sum(1))
        near = d < margin
        out = d + margin * 0.5  # uzakta: kutuya uzaklık, güvenli alt sınır değil ama işareti doğru
        if near.any():
            out[near] = self.fn(p[near])
        return out

    # kısayollar
    def __or__(self, o): return union(self, o)
    def __sub__(self, o): return cut(self, o)
    def __and__(self, o): return inter(self, o)
    def grow(self, r): return S(lambda p: self.fn(p) - r, self.lo - r, self.hi + r)
    def move(self, t): t = _p(t); return S(lambda p: self.fn(p - t), self.lo + t, self.hi + t)
    def mirror(self):
        """x=0 düzleminde simetrik kopyasıyla birleştirir."""
        def fn(p): q = p.copy(); q[:, 0] = np.abs(q[:, 0]); return self.fn(q)
        m = max(abs(self.lo[0]), abs(self.hi[0])); return S(fn, [-m, *self.lo[1:]], [m, *self.hi[1:]])


def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * h * k / 6


def union(*parts, k=0.0):
    """Yumuşak birleşim. k: geçiş yarıçapı (m)."""
    parts = [q for q in parts if q is not None]
    lo, hi = np.min([q.lo for q in parts], 0), np.max([q.hi for q in parts], 0)
    def fn(p):
        d = parts[0](p, max(0.03, k * 1.5))
        for q in parts[1:]: d = smin(d, q(p, max(0.03, k * 1.5)), k)
        return d
    return S(fn, lo - k * 0.2, hi + k * 0.2)


def cut(a, *tools, k=0.0):
    """a'dan takımları çıkarır; k: kenar yuvarlaması."""
    def fn(p):
        d = a(p)
        for t in tools: d = -smin(-d, t(p), k)
        return d
    return S(fn, a.lo, a.hi)


def inter(a, *others, k=0.0):
    def fn(p):
        d = a(p)
        for t in others: d = -smin(-d, -t(p, 1e9), k)
        return d
    return S(fn, a.lo, a.hi)


# ---------------------------------------------------------------- ilkel katılar
def sphere(c, r):
    c = _p(c); return S(lambda p: np.linalg.norm(p - c, axis=1) - r, c - r, c + r)


def ellipsoid(c, r):
    c, r = _p(c), _p(r)
    def fn(p):
        q = (p - c) / r; k0 = np.linalg.norm(q, axis=1); k1 = np.linalg.norm(q / r, axis=1); return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
    return S(fn, c - r, c + r)


def frame_of(axis, ref=(0, 0, 1)):
    """axis boyunca z ekseni olan dik çatkı (3x3, satırlar u, v, axis)."""
    w = _p(axis); w = w / np.linalg.norm(w); r = _p(ref)
    if abs(w @ r) > 0.98: r = _p((0, 1, 0)) if abs(w[1]) < 0.9 else _p((1, 0, 0))
    u = np.cross(r, w); u /= np.linalg.norm(u); return np.array([u, np.cross(w, u), w])


def _box_of(pts, r):
    pts = _p(pts); return pts.min(0) - r, pts.max(0) + r


def cyl(a, b, r, r1=None, round_=0.0):
    """a'dan b'ye silindir ya da (r1 verilirse) koni; round_: uç kenar yuvarlaması."""
    a, b = _p(a), _p(b); L = np.linalg.norm(b - a); w = (b - a) / L; r1 = r if r1 is None else r1; k = round_
    def fn(p):
        q = p - a; t = q @ w; rad = np.linalg.norm(q - t[:, None] * w, axis=1); R = r + (r1 - r) * np.clip(t / L, 0, 1)
        dx, dy = rad - R + k, np.abs(t - L / 2) - L / 2 + k
        return np.minimum(np.maximum(dx, dy), 0) + np.hypot(np.maximum(dx, 0), np.maximum(dy, 0)) - k
    lo, hi = _box_of([a, b], max(r, r1)); return S(fn, lo, hi)


def tube_ring(a, b, ro, ri, round_=0.0):
    """İçi boş silindir (yatak yuvası, kelepçe)."""
    d = _p(b) - _p(a); e = d / np.linalg.norm(d) * 0.01
    return cut(cyl(a, b, ro, round_=round_), cyl(_p(a) - e, _p(b) + e, ri), k=round_)


def box(c, half, R=None, r=0.0):
    """Döndürülebilir yuvarlatılmış kutu. R: 3x3, satırları kutunun eksenleri."""
    c, half = _p(c), _p(half); R = np.eye(3) if R is None else _p(R)
    def fn(p):
        q = np.abs((p - c) @ R.T) - half + r; return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r
    e = np.abs(R.T) @ half; return S(fn, c - e, c + e)


def curve(points, n=64, closed=False):
    """Merkezcil Catmull-Rom; (n,3) örnek ve 0..1 yay parametresi."""
    P = _p(points)
    if len(P) == 2: t = np.linspace(0, 1, n)[:, None]; return P[0] * (1 - t) + P[1] * t
    Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]) if not closed else np.vstack([P[-1], P, P[0], P[1]])
    d = np.maximum(np.linalg.norm(np.diff(Q, axis=0), axis=1), 1e-9) ** 0.5; T = np.concatenate([[0], np.cumsum(d)]); out = []
    m = 24
    for i in range(1, len(Q) - 2):
        t0, t1, t2, t3 = T[i - 1:i + 3]; t = np.linspace(t1, t2, m, endpoint=False)[:, None]
        A1 = (t1 - t) / (t1 - t0) * Q[i - 1] + (t - t0) / (t1 - t0) * Q[i]; A2 = (t2 - t) / (t2 - t1) * Q[i] + (t - t1) / (t2 - t1) * Q[i + 1]; A3 = (t3 - t) / (t3 - t2) * Q[i + 1] + (t - t2) / (t3 - t2) * Q[i + 2]
        B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2; B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3; out.append((t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2)
    C = np.vstack(out + [Q[-2][None]]); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]); u = np.linspace(0, s[-1], n)
    return np.stack([np.interp(u, s, C[:, k]) for k in range(3)], 1)


def spread(v, n):
    """Tek sayı, liste ya da [(t, değer), ...] -> n örnek (yumuşak ara değer)."""
    if np.isscalar(v): return np.full(n, float(v))
    v = _p(v); t = np.linspace(0, 1, n)
    x, y = (v[:, 0], v[:, 1]) if v.ndim == 2 else (np.linspace(0, 1, len(v)), v)
    if len(x) < 3: return np.interp(t, x, y)
    from scipy.interpolate import PchipInterpolator
    return PchipInterpolator(x, y)(t)


class Tube(S):
    """Kesiti yol boyunca değişen hidroform boru.

    points: yol noktaları. w: x yönündeki (yanal) genişlik, h: yolun düzlemindeki kalınlık (tam ölçü, m); sayı, liste ya da
    [(t, değer)]. e: üs (2 daire/elips, 3-4 köşeleri yuvarlak dikdörtgen). flat: uçlar düz mü (yoksa yuvarlak).
    """

    def __init__(self, points, w, h=None, e=2.0, n=64, flat=True, up=None):
        C = curve(points, n); W = spread(w, n) / 2; H = W if h is None else spread(h, n) / 2; E = spread(e, n)
        T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
        X = np.tile(_p((1, 0, 0)) if up is None else _p(up), (n, 1)); X -= (X * T).sum(1)[:, None] * T; X /= np.linalg.norm(X, axis=1)[:, None]; Y = np.cross(T, X)
        self.C, self.T, self.X, self.Y, self.W, self.H, self.E, self.n = C, T, X, Y, W, H, E, n
        A, D = C[:-1], np.diff(C, axis=0); L2 = (D * D).sum(1); lo, hi = _box_of(C, max(W.max(), H.max()))
        def fn(p):
            out = np.empty(len(p))
            for s in range(0, len(p), 200000):
                q = p[s:s + 200000]; d2 = ((q[:, None, :] - C[None, ::4, :]) ** 2).sum(2); j = d2.argmin(1) * 4  # kaba arama
                best = np.full(len(q), 1e9); bi = np.zeros(len(q), int); bt = np.zeros(len(q))
                for o in range(-4, 4):
                    i = np.clip(j + o, 0, n - 2); r = q - A[i]; t = np.clip((r * D[i]).sum(1) / L2[i], 0, 1); e2 = ((r - t[:, None] * D[i]) ** 2).sum(1); m = e2 < best; best[m] = e2[m]; bi[m] = i[m]; bt[m] = t[m]
                k = bt[:, None]; mix = lambda a: a[bi] * (1 - bt) + a[bi + 1] * bt
                c = A[bi] + k * D[bi]; x = X[bi] * (1 - k) + X[bi + 1] * k; y = Y[bi] * (1 - k) + Y[bi + 1] * k; w_, h_, e_ = mix(W), mix(H), mix(E); r = q - c; u, v = (r * x).sum(1), (r * y).sum(1)
                a, b = np.abs(u) / w_ + 1e-9, np.abs(v) / h_ + 1e-9; g = (a ** e_ + b ** e_) ** (1 / e_)
                gu, gv = (a / g) ** (e_ - 1) / w_, (b / g) ** (e_ - 1) / h_; d = (g - 1) / np.maximum(np.hypot(gu, gv), 1e-6); d = np.maximum(d, -np.minimum(w_, h_))
                if flat:  # uç düzlemleri
                    t0, t1 = (q - C[0]) @ T[0], (q - C[-1]) @ T[-1]; d = np.maximum(d, np.maximum(-t0, t1))
                else:
                    ax = (r * (T[bi] * (1 - k) + T[bi + 1] * k)).sum(1); d = np.where(np.abs(ax) > 1e-5, np.hypot(np.maximum(d, 0), ax) + np.minimum(d, 0) * (np.abs(ax) < 1e-3), d)
                out[s:s + 200000] = d
            return out
        super().__init__(fn, lo, hi)

    def at(self, t):
        """t (0..1) noktasındaki merkez, teğet, yanal ve dikey eksen, yarı ölçüler."""
        i = min(int(t * (self.n - 1)), self.n - 2); k = t * (self.n - 1) - i; m = lambda a: a[i] * (1 - k) + a[i + 1] * k
        return m(self.C), m(self.T), m(self.X), m(self.Y), m(self.W), m(self.H)

    def surf(self, t, ang, off=0.0):
        """Yüzey noktası: ang 0 = sol yan (+x), 90° = +Y yönü."""
        c, T, X, Y, w, h = self.at(t); i = min(int(t * (self.n - 1)), self.n - 1); e = self.E[i]; cs, sn = np.cos(ang), np.sin(ang); g = (np.abs(cs / w) ** e + np.abs(sn / h) ** e) ** (-1 / e)
        return c + X * cs * (g + off) + Y * sn * (g + off)


def slab(poly, x0, x1, r=0.0):
    """yz düzlemindeki çokgenin (shapely ya da [(y,z),...]) x0..x1 kalınlığında levhası; r: kenar yuvarlaması."""
    import shapely
    P = poly if hasattr(poly, 'exterior') or hasattr(poly, 'geoms') else shapely.Polygon(poly); shapely.prepare(P); B = P.boundary; y0, z0, y1, z1 = P.bounds; m, hw = (x0 + x1) / 2, (x1 - x0) / 2
    def fn(p):
        pts = shapely.points(p[:, 1], p[:, 2]); d = shapely.distance(B, pts); d = np.where(shapely.contains(P, pts), -d, d); a, b = d + r, np.abs(p[:, 0] - m) - hw + r
        return np.minimum(np.maximum(a, b), 0) + np.hypot(np.maximum(a, 0), np.maximum(b, 0)) - r
    return S(fn, [x0, y0, z0], [x1, y1, z1])


# ---------------------------------------------------------------- ağa çevirme
def grad(f, p, e=2e-4):
    k = np.array([[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]], float); g = sum(k[i] * f(p + k[i] * e, 1.0)[:, None] for i in range(4)); return g / (4 * e)


def to_mesh(f, h=0.002, half=False, smooth=2, pad=0.004):
    """SDF -> (v, n, tri). h: örnekleme adımı (m). half: x=0'da simetrik katının yalnız sol yarısını örnekler, aynalar."""
    lo, hi = f.lo - pad, f.hi + pad
    if half: lo[0] = -2 * h
    B = 12; size = B * h; dim = np.maximum(np.ceil((hi - lo) / size).astype(int), 1); I = np.stack(np.meshgrid(*[np.arange(d) for d in dim], indexing='ij'), -1).reshape(-1, 3)
    c = lo + (I + 0.5) * size; d = f(c, 1.0); near = np.abs(d) < size * 1.25; N = dim * B + 1
    vol = np.repeat(np.repeat(np.repeat(np.where(d < 0, -1.0, 1.0).reshape(dim).astype(F), B, 0), B, 1), B, 2); vol = np.pad(vol, ((0, 1), (0, 1), (0, 1)), mode='edge'); mask = np.zeros(N, bool)
    g = np.arange(B + 1); loc = np.stack(np.meshgrid(g, g, g, indexing='ij'), -1).reshape(-1, 3); J = I[near]
    for s in range(0, len(J), 400):
        q = J[s:s + 400]; gi = (q[:, None, :] * B + loc[None]).reshape(-1, 3); val = f(lo + gi * h, 1.0); vol[gi[:, 0], gi[:, 1], gi[:, 2]] = val; mask[gi[:, 0], gi[:, 1], gi[:, 2]] = True
    v, t, _, _ = marching_cubes(vol, 0.0, spacing=(h, h, h), mask=mask); v = v.astype(np.float64) + lo; t = t[:, ::-1].astype(np.int64)
    for _ in range(smooth):  # gerçek yüzeye oturt, üçgenleri düzgünleştir
        g = grad(f, v); gg = np.maximum((g * g).sum(1), 0.05); v -= np.clip(f(v, 1.0) / gg, -h, h)[:, None] * g; v = _relax(v, t, g)
    g = grad(f, v); v -= np.clip(f(v, 1.0) / np.maximum((g * g).sum(1), 0.05), -h, h)[:, None] * g; g = grad(f, v, 4e-4); n = g / np.maximum(np.linalg.norm(g, axis=1), 1e-9)[:, None]
    if half: v, n, t = _mirror_half(v, n, t, h)
    return v, n, t


def _relax(v, t, g, w=0.5):
    """Teğet düzlemde Laplace düzgünleştirmesi: üçgen biçimi iyileşir, yüzey yerinde kalır."""
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); acc = np.zeros_like(v); cnt = np.zeros(len(v)); np.add.at(acc, e[:, 0], v[e[:, 1]]); np.add.at(cnt, e[:, 0], 1); np.add.at(acc, e[:, 1], v[e[:, 0]]); np.add.at(cnt, e[:, 1], 1)
    m = acc / np.maximum(cnt, 1)[:, None] - v; n = g / np.maximum(np.linalg.norm(g, axis=1), 1e-9)[:, None]; return v + w * (m - (m * n).sum(1)[:, None] * n)


def _mirror_half(v, n, t, h):
    """x<0 kalan üçgenleri atar, sınırı x=0'a çeker ve aynasıyla birleştirir."""
    t = t[(v[t][:, :, 0] > -h * 0.5).any(1) & (v[t][:, :, 0].mean(1) > -h * 0.15)]; used = np.unique(t); m = np.full(len(v), -1); m[used] = np.arange(len(used)); v, n, t = v[used].copy(), n[used].copy(), m[t]
    e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); u, c = np.unique(e, axis=0, return_counts=True); b = np.unique(u[c == 1]); b = b[np.abs(v[b, 0]) < h * 1.6]; v[b, 0] = 0; n[b, 0] = 0; n[b] /= np.maximum(np.linalg.norm(n[b], axis=1), 1e-9)[:, None]
    neg = v[:, 0] < 0; v[neg, 0] = 0; on = np.zeros(len(v), bool); on[b] = True; k = np.arange(len(v)) + len(v); k[on] = np.where(on)[0]
    V = np.vstack([v, v * [-1, 1, 1]]); Nn = np.vstack([n, n * [-1, 1, 1]]); T = np.vstack([t, k[t][:, ::-1]]); used = np.unique(T); m = np.full(len(V), -1); m[used] = np.arange(len(used)); return V[used], Nn[used], m[T]
