"""Trax Recess kadrosunun kullandığı eski yardımcılar (Hydro, prism, lay ...). Değişirse sahin.py önbelleğini de sil; o kadro yenilenince bu dosya gider."""
import numpy as np
import shapely
import shapely.affinity
from scipy.spatial import cKDTree
from . import bake, frame as F, mesh as M, sdf as S
from .frame import X


# ================================================================ yardımcılar
class Tol(float):
    """BAKE['scale'] yerine geçer: düzey başına (yüzey sapması, normal ağırlığı), mm.
    Ortak eşiklerde normal ağırlığı düşük: parlak düzlüklerde yansıma buruşuyor. Ağırlık büyüyünce daha az üçgenle pürüzsüz kalıyor."""

    def __new__(cls, *pairs):
        q = super().__new__(cls, 1.0); q.to = {a: b * 1e-3 for old, new in zip(bake.LEVELS, pairs) for a, b in zip(old, new)}; return q

    def __rmul__(self, v): return self.to.get(v, v)


def smin_v(a, b, k):
    """S.smin'in nokta başına değişen k'li hali."""
    h = np.maximum(k - np.abs(a - b), 0) / np.maximum(k, 1e-9); return np.minimum(a, b) - h * h * h * k / 6


class Hydro(S.S):
    """Köşeli hidroform boru: kesit, yarı düzlemlerin yumuşak kesişimidir; köşe çizgileri boru boyunca akar.

    planes: [(açı, uzaklık)]; açı derece, 0 yan (+x ve aynası), 90 üst, -90 alt. Açı, uzaklık ve r yol boyunca değişebilir (sayı ya da [(t, değer)]).
    r: köşe yumuşaklığı (dik köşede gerçek yarıçapın ~1.75 katı). Önden arkaya çizilen boruda yerel Y yukarı bakar (S.Tube'un tersi).
    crown: yüzlerin bombe yarıçapı; tam düz yüz vernikte titrek parlar.
    swage: (orta v, yarı yükseklik, derinlik) yan yüzde boydan boya preslenmiş çukur bant."""

    def __init__(self, points, planes, r=0.010, n=96, crown=0.15, swage=None):
        A = np.array([np.radians(S.spread(a, n)) for a, _ in planes]); D = np.array([S.spread(d, n) for _, d in planes])
        self._set(S.curve(points, n), A, D, S.spread(r, n), 0.0, 0.5 / crown, None if swage is None else np.array([S.spread(q, n) for q in swage]))

    def _set(self, C, A, D, K, cap, bow, sw):
        n = len(C); T = M.unit(np.gradient(C, axis=0)); X_ = np.tile([1.0, 0, 0], (n, 1)); X_ = M.unit(X_ - (X_ * T).sum(1)[:, None] * T)
        self.C, self.T, self.X, self.Y, self.n = C, T, X_, np.cross(X_, T), n; self.A, self.D, self.K, self.cap, self.bow, self.sw = A, D, K, cap, bow, sw
        self.tree = cKDTree(C); self.d = np.diff(C, axis=0); self.L2 = (self.d ** 2).sum(1); R = D.max() * 1.25; super().__init__(self._fn, C.min(0) - R, C.max(0) + R)

    def part(self, t0, t1, grow=0.0, r=None, cap=0.0012):
        """Aynı yolun t0..t1 dilimi; grow kadar kalın, uçları pahlı: borunun girdiği frezeli yuvalar için."""
        i, j = int(round(t0 * (self.n - 1))), int(round(t1 * (self.n - 1))) + 1; q = Hydro.__new__(Hydro); K = self.K[i:j] if r is None else np.full(j - i, r)
        q._set(self.C[i:j], self.A[:, i:j], self.D[:, i:j] + grow, K, cap, self.bow, None); return q

    def flip(self):
        """x aynası (sağ taraf)."""
        q = Hydro.__new__(Hydro); q._set(self.C * [-1, 1, 1], self.A, self.D, self.K, self.cap, self.bow, self.sw); return q

    def _near(self, p):
        """En yakın parça ve içindeki oran."""
        j = self.tree.query(p)[1]; i0, i1 = np.maximum(j - 1, 0), np.minimum(j, self.n - 2); out = []
        for i in (i0, i1):
            q = p - self.C[i]; t = np.clip((q * self.d[i]).sum(1) / self.L2[i], 0, 1); out.append((((q - t[:, None] * self.d[i]) ** 2).sum(1), t))
        m = out[1][0] < out[0][0]; return np.where(m, i1, i0), np.where(m, out[1][1], out[0][1])

    def section(self, u, v, i, f):
        """Yerel (u, v) noktasının kesite uzaklığı."""
        mix = lambda a: a[i] * (1 - f) + a[i + 1] * f; k, u, d = mix(self.K), np.abs(u), None
        for A, D in zip(self.A, self.D):
            a, e = mix(A), mix(D); c, s = np.cos(a), np.sin(a)
            if self.sw is not None and abs(A).max() < 0.02: e = e - mix(self.sw[2]) * np.clip((mix(self.sw[1]) - np.abs(v - mix(self.sw[0]))) / 0.0030 + 0.5, 0, 1)
            g = v * s - e + self.bow * (v * c - u * s) ** 2
            if abs(np.cos(A)).max() > 0.03: g = -smin_v(-(g + u * c), -(g - u * c), k)  # eğik yüz ve aynası
            d = g if d is None else -smin_v(-d, -g, k)
        return d

    def _fn(self, p):
        out = np.empty(len(p))
        for s in range(0, len(p), 200000):
            q = p[s:s + 200000]; i, f = self._near(q); k = f[:, None]; mix = lambda a: a[i] * (1 - k) + a[i + 1] * k; r = q - mix(self.C)
            d = self.section((r * mix(self.X)).sum(1), (r * mix(self.Y)).sum(1), i, f)
            for e in (-((q - self.C[0]) @ self.T[0]), (q - self.C[-1]) @ self.T[-1]): d = -S.smin(-d, -e, self.cap)
            out[s:s + 200000] = d
        return out

    def _t(self, t): i = min(int(t * (self.n - 1)), self.n - 2); return i, t * (self.n - 1) - i
    def at(self, t):
        """F.port ile uyumlu: merkez, teğet, yan, yukarı."""
        i, f = self._t(t); m = lambda a: a[i] * (1 - f) + a[i + 1] * f; return m(self.C), m(self.T), m(self.X), m(self.Y), 0, 0

    def loop(self, t, ang):
        """t kesitinin çevresinde, ang (rad) doğrultularındaki yüzey noktaları ve dış normalleri."""
        ang = np.atleast_1d(np.asarray(ang, float)); m = len(ang); i, f = self._t(t); c, _, x, y, _, _ = self.at(t); cs, sn = np.cos(ang), np.sin(ang)
        i, f = np.full(m, i), np.full(m, f); lo, hi = np.zeros(m), np.full(m, 0.12)
        for _ in range(40): r = (lo + hi) / 2; ins = self.section(cs * r, sn * r, i, f) < 0; lo, hi = np.where(ins, r, lo), np.where(ins, hi, r)
        e = 1e-4; q = lambda a, b: self.section(a, b, i, f); u, v = cs * lo, sn * lo; nu, nv = q(u + e, v) - q(u - e, v), q(u, v + e) - q(u, v - e)
        return c + u[:, None] * x + v[:, None] * y, M.unit(nu[:, None] * x + nv[:, None] * y)

    def surf(self, t, ang, off=0.0): P, N = self.loop(t, ang); return P[0] + N[0] * off


class Flat:
    """Çokgenin ızgaraya alınmış işaretli uzaklığı: ince ayrıntılı levhalarda shapely'den çok hızlıdır."""

    def __init__(self, poly, step=0.0004, pad=0.02):
        P = poly if hasattr(poly, 'geom_type') else shapely.Polygon(poly); shapely.prepare(P); self.poly = P; a, b, c, d = P.bounds
        self.o = np.array([a - pad, b - pad]); self.s = step; self.m = np.ceil(np.array([c - a + 2 * pad, d - b + 2 * pad]) / step).astype(int) + 1
        U, V = np.meshgrid(*[self.o[i] + np.arange(self.m[i]) * step for i in (0, 1)], indexing='ij'); q = shapely.points(U.ravel(), V.ravel())
        e = shapely.distance(P.boundary, q); self.g = np.where(shapely.contains(P, q), -e, e).reshape(self.m)

    def __call__(self, u, v):
        a, b = (u - self.o[0]) / self.s, (v - self.o[1]) / self.s; ca, cb = np.clip(a, 0, self.m[0] - 1.001), np.clip(b, 0, self.m[1] - 1.001)
        i, j = ca.astype(int), cb.astype(int); p, q, g = ca - i, cb - j, self.g; row = lambda i: g[i, j] * (1 - q) + g[i, j + 1] * q
        return row(i) * (1 - p) + row(i + 1) * p + np.hypot(a - ca, b - cb) * self.s


def rounded(a, b, r):
    """İki uzaklığın kesişimi, kenarı r yarıçaplı."""
    a, b = a + r, b + r; return np.minimum(np.maximum(a, b), 0) + np.hypot(np.maximum(a, 0), np.maximum(b, 0)) - r


def prism(poly, x0, x1, r=0.0):
    """yz çokgeninin x0..x1 arasındaki levhası (r: kenar yuvarlaması)."""
    A = Flat(poly); y0, z0, y1, z1 = A.poly.bounds; m, hw = (x0 + x1) / 2, (x1 - x0) / 2
    return S.S(lambda p: rounded(A(p[:, 1], p[:, 2]), np.abs(p[:, 0] - m) - hw, r), [x0, y0, z0], [x1, y1, z1])


# ---------------------------------------------------------------- kaynak dikişleri: [(eğri, dışa bakan yön, kapalı mı, yarıçap, yükseklik)]
def bead(C, N, closed, r, lift, plain=False):
    """Üst üste binen damlalardan dikiş. plain: uzak düzey için pulsuz fitil."""
    pitch, per, ripple, k = (0.0065, 1, 0.0, 3) if plain else (0.0042, 2, 0.36, 4)
    Q, W = (np.vstack([C, C[:1]]), np.vstack([N, N[:1]])) if closed else (C, N); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))])
    n = max(int(round(s[-1] / pitch)), 6) * per; u = np.linspace(0, s[-1], n, endpoint=not closed)
    P, m = [np.stack([np.interp(u, s, q[:, i]) for i in range(3)], 1) for q in (Q, W)]; m = M.unit(m)
    T = M.unit(np.roll(P, -1, 0) - np.roll(P, 1, 0)) if closed else M.unit(np.gradient(P, axis=0)); w = M.unit(np.cross(T, m)); ph = np.arange(n) % per
    rr = (r * (1 - ripple * ph / per))[:, None, None]; a = np.linspace(-0.12, 1.12, k) * np.pi; cs, sn = np.cos(a)[None, :, None], np.sin(a)[None, :, None]
    V = P[:, None] + m[:, None] * lift + rr * (cs * w[:, None] + 0.66 * sn * m[:, None]); lean = np.zeros(n) if plain else np.where(ph == per - 1, 0.6, -0.25)
    Nn = cs * w[:, None] + 1.3 * sn * m[:, None] - T[:, None] * lean[:, None, None]; i = np.arange(n if closed else n - 1); j = (i + 1) % n
    t = [np.stack([i * k + p, i * k + p + 1, j * k + p + 1, i * k + p, j * k + p + 1, j * k + p], 1).reshape(-1, 3) for p in range(k - 1)]
    return M._outward(V.reshape(-1, 3), M.unit(Nn.reshape(-1, 3)), np.concatenate(t))


def girth(tube, t, a0=0, a1=360, r=0.0034, lift=-0.0010, m=72):
    """Borunun çevresini dolanan dikiş (boru - frezeli uç birleşimi). a0..a1 (derece): lastiğe bakan yüz boş kalabilir."""
    closed = a1 - a0 >= 360
    return [(*tube.loop(t, np.radians(np.linspace(a0, a1, m, endpoint=not closed))), closed, r, lift)]


def hoop(c, axis, R, r=0.0040, lift=-0.0010):
    """Yuvarlak borunun çevresine kaynak halkası."""
    F_ = S.frame_of(axis); a = np.arange(60) / 60 * 2 * np.pi; d = np.cos(a)[:, None] * F_[0] + np.sin(a)[:, None] * F_[1]
    return [(np.asarray(c, float) + d * R, d + F_[2] * 0.8, True, r, lift)]


def stitch(A, B, keep=None, minlen=0.03, r=0.0042, lift=0.0001):
    """İki katının birleşim çizgisi boyunca dikiş; yumuşak geçişin (k) üstünde kalacak kadar yüksek. keep(p) -> bool: görünecek noktalar."""
    out = []
    for P, closed in M.seam(A, B, 0.004):
        if closed:
            for _ in range(4): P = 0.5 * P + 0.25 * (np.roll(P, 1, 0) + np.roll(P, -1, 0))
        m = M.unit(M.unit(S.grad(A, P)) + M.unit(S.grad(B, P))); ok = np.array([keep is None or bool(keep(c)) for c in P]); runs = [(P, m, closed)]
        if not ok.all():  # görünmeyen yerlerde dikişi kes
            idx = np.roll(np.arange(len(P)), -int(np.argmin(ok))) if closed else np.arange(len(P))
            ends = np.where(np.diff(np.concatenate([[0], ok[idx].astype(int), [0]])))[0].reshape(-1, 2)
            runs = [(P[idx[a:b]], m[idx[a:b]], False) for a, b in ends if b - a > 3]
        out += [(q, w, c, r, lift) for q, w, c in runs if np.linalg.norm(np.diff(q, axis=0), axis=1).sum() > minlen]
    return out


def lay(p, *welds, both=False):
    """Dikişleri parçaya işler: vitrinde damla damla, bir altındaki düzeyde düz fitil, uzakta hiç."""
    for w in (q for g in welds for q in g):
        for plain, keep in ((False, 2), (True, 6)): (p.both if both else p.add)(bead(*w, plain), 'weld', keep)


# ---------------------------------------------------------------- koruma lastikleri ve küçük donanım
def pad(tube, t0, t1, a0, a1, th=0.0026, rib=0.0, pitch=0.012, duty=0.62):
    """Boruya yapışan lastik: t0..t1 boyu, a0..a1 (derece, 90 üst) çevresi, th kalınlık. rib: enine tırnak yüksekliği."""
    A0, A1 = np.radians(a0), np.radians(a1); md, hf = (A0 + A1) / 2, (A1 - A0) / 2; Ls = np.linalg.norm(tube.d, axis=1).sum()
    def fn(p):
        i, f = tube._near(p); k = f[:, None]; mix = lambda a: a[i] * (1 - k) + a[i + 1] * k; r = p - mix(tube.C)
        u, v = (r * mix(tube.X)).sum(1), (r * mix(tube.Y)).sum(1); d = tube.section(u, v, i, f); s = (i + f) / (tube.n - 1); h_ = th
        side = (np.abs((np.arctan2(v, u) - md + np.pi) % (2 * np.pi) - np.pi) - hf) * np.maximum(np.hypot(u, v), 1e-4)
        e = np.maximum(side, np.maximum(t0 - s, s - t1) * Ls)
        if rib: w = np.clip((duty - np.abs(((s - t0) * Ls / pitch) % 1 - 0.5) * 2) / 0.42 + 0.5, 0, 1); h_ += rib * w * w * (3 - 2 * w) * np.clip(-e / 0.004, 0, 1)
        return rounded(e, np.maximum(d - h_, -d - 0.0012), th * 0.45)
    return S.S(fn, tube.lo - th - rib, tube.hi + th + rib)


def guard(p, tube, t0, t1, a0, a1, th=0.003, rib=0.0, pitch=0.012, duty=0.62):
    """Lastiği parçaya ekler. Tırnaklı lastiğin uzak düzeyi tırnaksız dış zarfıdır: seyrelen tırnaklar buruşuk duruyor."""
    p.add(M.solid(pad(tube, t0, t1, a0, a1, th, rib, pitch, duty), 0.0016), 'rubber', 1 if rib else 0)
    if rib: p.add(M.solid(pad(tube, t0, t1, a0, a1, th + rib), 0.0024), 'rubber', 4)


def gland(p, tube, t, ang, L=0.030, W=0.0135):
    """Kablo girişi: iki küçük cıvatalı alüminyum kapak, ortasında lastik burç."""
    (c,), (n,) = tube.loop(t, ang); T = tube.at(t)[1]; w = M.unit(np.cross(n, T)); R = np.stack([n, T, w], 1); a = np.arange(40) / 40 * 2 * np.pi
    slot = shapely.LineString([(W / 2 - L / 2, 0), (L / 2 - W / 2, 0)]).buffer(W / 2, quad_segs=8); p.add(M.plate(slot, -0.0030, 0.0018, 0.0006, R=R, o=c), 'ano', 1)
    for e in (1, -1): p.add(M.bolt(c + T * e * (L / 2 - W / 2 - .0004) + n * .0016, n, 0.0026, kind='dome', seg=12), 'steel', 2)
    g = np.stack([np.cos(a) * 0.0070, np.sin(a) * 0.0046], 1); p.add(M.plate(g, 0.0014, 0.0040, 0.0012, R=R, o=c - T * .001), 'rubber', 1)


def badge(p, o, R, base, glyph, d):
    """Kafa borusunun önüne sarılan arma: siyah zemin, üstünde eloksal kabartma. Çokgenler (eksen boyunca, çevre) mm; d: alt uçtan ortasına."""
    c = o.h(d, R)
    for poly, t0, t1, mat in ((base, -.0006, .0013, 'ano'), (glyph, .0006, .0024, 'anoC')):
        A = Flat(shapely.Polygon(np.array(poly, float) * 1e-3).buffer(.0006, quad_segs=6), .0002, .004)
        def fn(q, A=A, m=(t0 + t1) / 2, hw=(t1 - t0) / 2):
            q = q - o.h(d); z, x = q @ o.fwd, q[:, 0]; return rounded(A(q @ o.up, np.arctan2(x, z) * R), np.abs(np.hypot(x, z) - R - m) - hw, .0004)
        p.add(M.solid(S.S(fn, c - [.018, .024, .022], c + [.018, .024, .018]), .0007), mat, 1)


# ---------------------------------------------------------------- yandan görünüş çokgenleri
def fillet(poly, r, out=0.0):
    """İç köşeleri r ile doldurur; out verilirse dış köşeleri de yuvarlar. F.soften'dan farkı: ince kolları yemez."""
    g = poly.buffer(r, quad_segs=12).buffer(-r, quad_segs=12); return g.buffer(-out, quad_segs=8).buffer(out, quad_segs=8) if out else g


def outline(tube, t0=0.0, t1=1.0, n=40):
    """Borunun yandan siluetinin t0..t1 parçası."""
    T = np.linspace(t0, t1, n); return shapely.Polygon([tube.surf(t, np.pi / 2)[1:] for t in T] + [tube.surf(t, -np.pi / 2)[1:] for t in T[::-1]]).buffer(0)


def swept(poly, pivot, a0, a1, grow=0.0011, reach=0.07, n=7):
    """Çokgenin pivot çevresinde a0..a1 (rad, Rx) dönerken taradığı alan: karşı parçadaki yarığın biçimi."""
    p = (pivot[1], pivot[2]); g = poly.intersection(shapely.Point(p).buffer(reach))
    return shapely.unary_union([shapely.affinity.rotate(g, a, origin=p, use_radians=True) for a in np.linspace(a0, a1, n)]).buffer(grow)


def largest(g):
    """Parçalı alanın en büyük parçası."""
    return max(g.geoms, key=lambda q: q.area) if hasattr(g, 'geoms') else g
def spot(tube, t, a, off):
    """Kablo girişi/çıkışı: borunun yüzeyindeki nokta ve dış normal, META için."""
    q, n = tube.loop(t, np.radians(a)); return [F.vec(q[0] + n[0] * off), F.vec(n[0])]


def leave(bone, tube, t, a, bend):
    """Kabloyu bırakan delik: [kemik, nokta, çıkış yönü]; bend: borunun yönüne eklenen eğim."""
    return [bone, spot(tube, t, a, .001)[0], F.vec(M.unit(tube.at(t)[1] + bend))]

