"""Kartal FR: çift taçlı çatal için kırılmaz freeride kadrosu. Yatık yaylı amortisör, dövme sele düğümü, kutu kesitli salıncak kolu, 27.5/27.5.
Şahin de buradaki yardımcıları kullanır (Hydro, prism, lay ...): değişirse onun önbelleğini de sil."""
import numpy as np
import shapely
import shapely.affinity
from scipy.spatial import cKDTree
from jf import bake, frame as F, mesh as M, sdf as S
from jf.frame import X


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


# ================================================================ ölçüler ve borular
ID = 'kartal'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6; L = o.head; HALF = 0.0415; HR0, HR1 = 0.0300, 0.0275
TURN = {k: o.sweep[-1][k] for k in ('arm', 'stay', 'rock')}  # tam sıkışmada dönüşler (rad)
mid = lambda p, q, t=0.5, dy=0.0, dz=0.0: p + (q - p) * t + np.array([0, dy, dz])
yz = lambda *q: shapely.Polygon([(o.bb[1] + y, o.bb[2] + z) for y, z in q])
DR = lambda y, z, x=0.0: o.axR + np.array([x, y, z])  # arka dingile göre nokta
DT = Hydro([h(0.037, 0.0), h(0.029, -0.052), b(0.436, 0.366), b(0.2855, 0.2833), b(0.173, 0.181), b(0.081, 0.087), b(-0.002, -0.002)],
           [(0, [(0, .0265), (.14, .0275), (.35, .0325), (.7, .0365), (1, .0395)]), (90, [(0, .037), (.15, .036), (.4, .0325), (.7, .0295), (1, .0245)]),
            (-90, [(0, .037), (.15, .0365), (.4, .0325), (.7, .029), (.93, .0247), (1, .0240)]), (45, [(0, .038), (.15, .0375), (.4, .0365), (.7, .0385), (1, .040)]),
            (-40, [(0, .040), (.15, .0385), (.4, .0385), (.7, .0415), (1, .0425)])], r=[(0, .012), (.2, .008), (1, .008)], n=128,
           swage=([(0, .001), (.2, .002), (.5, -.001), (1, -.002)], [(0, .000), (.13, .0005), (.30, .0085), (.62, .0125), (.84, .0110), (.93, .001), (1, .000)],
                  [(0, 0), (.13, 0), (.24, .0024), (.80, .0026), (.92, 0), (1, 0)]))
TT = Hydro([h(L - 0.0245, 0.0), h(L - 0.0275, -0.062), b(0.497, 0.243), b(0.422, 0.075), b(0.379, -0.020), b(0.366, -0.049)],
           [(0, [(0, .0235), (.2, .0225), (.6, .0195), (1, .0178)]), (90, [(0, .0245), (.2, .0225), (.6, .0185), (1, .0175)]),
            (-90, [(0, .027), (.2, .0245), (.6, .019), (1, .0175)]), (45, [(0, .0275), (.2, .0262), (.6, .0215), (1, .0205)]),
            (-45, [(0, .030), (.2, .0280), (.6, .0225), (1, .0205)])], r=.0065, crown=.12)
ST = S.Tube([b(0.226, -0.0128), b(0.250, -0.0176), b(0.280, -0.0250), b(0.340, -0.0400), b(0.4300, -0.0625)], .0370, n=56)


def frame(sdf=False):
    """Ana kadro: borular, dövme sele düğümü (salıncak mili üstünde), alt düğüm, amortisör çatalı, kafa takviyeleri."""
    f = M.Part('frame'); HTs = F.head_tube(o, HR0, HR1, 0.0010)[1]; shell = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), 0.0250, round_=0.0014)
    # dövme sele düğümü: arkada sele borusu ayağı, önde salıncak miline çıkan dikme, ortası boş
    top = b(.232, -.0142); legs = [F.chain2([(top, .0195), (b(.165, -.0085), .0170), (b(.085, -.006), .0185), (b(.02, -.002), .022)]),
                                   F.chain2([(top, .0180), (mid(top, P4, .5, .003), .0145), (P4, .0200)]),
                                   F.chain2([(P4, .0200), (b(.140, .0530), .0140), (b(.075, .0430), .0170), (b(.045, .030), .020)])]
    spine = fillet(shapely.unary_union(legs), .010); knot = prism(spine, -.0190, .0190, .0025); lane = yz((.094, -.1), (.196, -.1), (.196, .1), (.094, .1))
    pocket = prism(fillet(spine.buffer(-.0058).intersection(lane).difference(F.disc2(P4, .0225)), .0001, .0030), .0130, .03, .0008)
    boss4 = S.cyl(X(P4, -.0225), X(P4, .0225), .0190, round_=.0012); boss1 = S.cyl(X(P1, -.0266), X(P1, .0266), .0185, round_=.0012)
    base = [F.hull2([(P1, .0200), q]) for q in ((o.bb, .0235), (b(.064, .044), .0170), (b(.058, -.004), .0190))] + [F.hull2([(b(.058, -.004), .0190), (o.bb, .0235)])]
    foot = prism(fillet(shapely.unary_union(base), .008), -.0258, .0258, .0022); c0, c1 = b(.226, -.0127), b(.2570, -.0194); collar = S.cyl(c0, c1, .0208, round_=.0012)
    ears = prism(fillet(F.hull2([(P6, .0140), (b(.300, .2905), .010), (b(.232, .2265), .010)]), .002), -.0228, .0228, .0016)
    way = [(P6 + [0, dy, dz], r) for dy, dz, r in ((-.0060, 0, .0150), (-.0040, -.09, .0190), (.05, -.09, .0190), (.05, 0, .0150))]  # amortisörün girdiği boşluk
    slot = prism(F.hull2([(P6, .0150), (P6 + [0, .05, .004], .0150)]).union(F.hull2(way)), -.0148, .0148, .0015)
    # kafa takviyesi: iki borunun arasını dolduran, arkası yay biçimli, pencereli kutu
    sil = outline(DT, .02, .62).union(outline(TT, .02, .75)); full = fillet(sil, .040)
    bay = largest(full.difference(sil.buffer(.0002)).intersection(F.disc2(DT.at(.17)[0], .115)))
    gus = S.cut(prism(bay.buffer(.012).intersection(full), -.0165, .0165, .0025), prism(fillet(bay.buffer(-.0100), .0001, .0045), -.03, .03), k=.0025)
    strut = prism(fillet(yz((.408, .034), (.396, .030), (.375, -.045), (.375, -.060), (.4215, -.066), (.4215, -.044)), .012), -.0050, .0050, .0015)
    up = S.union(S.union(HTs, DT, TT, k=.0045), gus, k=.004); up = S.union(up, S.union(ST, TT, k=.0045), strut, k=.003)
    low = S.union(S.union(S.cut(knot, pocket, pocket.mirror(), k=.001), boss4, k=.002), S.union(foot, boss1, k=.001), k=.004)
    low = S.union(low, S.union(DT, shell, k=.006), k=.005)
    core = S.union(up, low, S.union(collar, ST, k=.0015), k=.003); core = S.union(core, S.cut(ears, slot, k=.0008), k=.005)
    relief = prism(F.chain2([(P1, .0222), (b(.047, -.008), .0198), (b(.049, -.060), .0190)]), .0270, .070, .0010)  # alt kolun ağzının gömüldüğü frezeli yuva
    bores = [S.cyl(X(p, -.06), X(p, .06), r) for p, r in ((o.bb, .0195), (P1, .0098), (P4, .0095), (P6, .0050))]
    body = S.cut(core, *bores, slot, S.cyl(b(.32, -.0350), b(.45, -.0675), .0158), S.cyl(h(-.02), h(L + .02), .0215), relief.mirror(), k=.0006)
    if sdf: return body
    f.add(M.solid(body, .0019, half=True), 'paint'); y = lambda c: c[1] - o.bb[1]
    lay(f, stitch(HTs, DT), stitch(HTs, TT), stitch(ST, TT, lambda c: abs(c[0]) > .006 or y(c) < .37), hoop(c1 - M.unit(c1 - c0) * .0004, c1 - c0, .0196),
        stitch(DT, gus, lambda c: abs(c[0]) > .010), stitch(TT, gus, lambda c: abs(c[0]) > .010), stitch(DT, ears), stitch(DT, knot, lambda c: y(c) > .083),
        stitch(DT, shell, lambda c: y(c) < 0 and abs(c[0]) < .034))
    F.headset(f, o, HR0, HR1, 'anoC'); F.bb_cups(f, o, HALF); F.seat_clamp(f, b(.4180, -.0595), b(.4320, -.0630), .0187)
    guard(f, DT, .60, .915, -148, -32, .0032); guard(f, DT, .205, .315, -140, -40, .0028, .0014, .0110)
    for t in (.625, .892): q, n = DT.loop(t, -np.pi / 2); f.add(M.bolt(q[0] + n[0] * .0030, n[0], .0042, kind='dome'), 'steel', 2)
    for t in (.40, .53): q, n = TT.loop(t, -np.pi / 2); f.add(M.bolt(q[0], n[0], .0042, kind='dome'), 'steel', 2)  # alet/matara tutucu cıvataları
    for a in (8, 172): gland(f, DT, .155, np.radians(a))
    for a in np.radians((-100, -25, 50)):  # zincir kılavuzu tırnakları (sağ)
        d = np.array([0, np.sin(a), np.cos(a)]); q = o.bb + d * .028
        f.add(M.plate(F.hull2([(q, .0052), (o.bb + d * .0196, .009)]).difference(F.disc2(q, .0024)), -HALF, -HALF + .0045, .0005), 'paint', 1)
    f.add(M.bolt(X(P6, .0228), (1, 0, 0), .0078, kind='dome'), 'steel', 1); f.add(M.hexa(X(P6, -.0228), (-1, 0, 0), .0075, .0050), 'steel', 1)
    f.add(M.rod(X(P6, -.0228), X(P6, .0228), .0049, seg=16), 'steel', 1); shield = [(17, -9), (17, 9), (4, 11), (-10, 7), (-18, 0), (-10, -7), (4, -11)]
    badge(f, o, .0280, shield, [(-12, 0), (0, -8.6), (9, -8.2), (3.5, -2.8), (12.5, 0), (3.5, 2.8), (9, 8.2), (0, 8.6)], L * .54); return f


# ---------------------------------------------------------------- arka üçgen ve salıncak: birbirinin içine giren biçimler
SOCK, B1, B2 = DR(.060, .050), DR(.0290, .0170), DR(.0215, -.0125)  # üst kolun dropout'a girdiği yer, fren kulesinin iki cıvatası
HANG = DR(-.027, .010)  # aktarıcının kulak cıvatası
DROP = fillet(shapely.unary_union([F.hull2([(o.axR, .0215), (SOCK, .0150)]), F.hull2([(o.axR, .0200), (P2, .0145)]), F.hull2([(P2, .0145), (SOCK, .0150)]),
                                   F.hull2([(o.axR, .0200), (B2, .0105)]), F.hull2([(B1, .0120), (B2, .0105)])]), .012)
ROCK = fillet(shapely.unary_union([F.chain2([(P3, .0145), (mid(P3, P4, .22, .003), .0100), (mid(P3, P4, .6, .002), .0105), (P4, .0195)]),
                                   F.chain2([(P3, .0145), (mid(P3, P5, .25, .003), .0088), (mid(P3, P5, .75, .003), .0088), (P5, .0140)]),
                                   F.chain2([(P4, .0195), (mid(P4, P5, .5, 0, -.004), .0110), (P5, .0140)])]), .010)
ARM = Hydro([X(P1, .0369), b(.043, -.028, .0384), b(.0305, -.074, .0434), b(.0210, -.112, .0482), b(.0160, -.155, .0487), b(.0085, -.240, .0600),
             b(.0005, -.325, .0775), X(P2, .0826)],
            [(0, [(0, .0088), (.075, .0088), (.170, .0054), (.225, .0054), (.30, .0092), (.45, .0094), (.65, .0104), (.86, .0096), (1, .0088)]),
             (90, [(0, .018), (.08, .0190), (.25, .0205), (.45, .0205), (.8, .0175), (1, .0145)]),
             (-90, [(0, .018), (.08, .0160), (.25, .0190), (.45, .0205), (.8, .0175), (1, .0145)])], r=.0060, n=140, crown=.25)
SS = Hydro([X(P3 + [0, .004, .004], .0478), X(P3 + [0, -.026, -.036], .0488), X(mid(P3, SOCK, .45), .0635), X(mid(P3, SOCK, .80), .0800), X(SOCK, .0842)],
           [(0, [(0, .0092), (.5, .0095), (1, .0085)]), *[(e, [(0, .0145), (.3, .0140), (1, .0135)]) for e in (90, -90)]], r=.0060, crown=.25)
EXIT_T = .56  # fren hortumunun sol üst koldan çıktığı yer


def arm(sdf=False):
    """Alt kol: ana milde frezeli çatal ağız ve köprü, arkada kutu kesit maşalar, uçta Horst mafsalı çatalı."""
    a = M.Part('arm'); eye1 = S.cyl(X(P1, .0273), X(P1, .0465), .0195, round_=.0012); eye2 = S.cyl(X(P2, .0732), X(P2, .0920), .0155, round_=.0012)
    yoke, tube, clev = ARM.part(0, .272, .0009, .0042), ARM.part(.25, .87), ARM.part(.845, 1, .0009, .0042); q = b(.0335, -.0565)
    slot = prism(swept(DROP, P2, 0, TURN['stay'] - TURN['arm']), .0780, .0874, .0008); bores = [S.cyl(X(P1, 0), X(P1, .06), .0118), S.cyl(X(P2, .06), X(P2, .10), .0070)]
    def solid(fine=True):  # fine: frezelenmiş cepler (uzak düzeyde yok: sadeleşince lekeye dönüyor)
        root, bridge = yoke, S.box(q, (.046, .0165, .0145), None, .003)
        if fine:
            root = S.cut(yoke, prism(F.chain2([(b(.0425, -.030), .0088), (b(.0345, -.062), .0105)]), .0462, .07, .0010), k=.0022)
            bridge = S.cut(bridge, S.box(q, (.0305, .030, .0068), None, .003), S.box(q + [0, .0165, 0], (.0335, .0035, .0098), None, .002), k=.0012)
        return S.cut(S.union(S.union(S.union(root, eye1, k=.004), bridge, k=.006), tube, S.union(clev, eye2, k=.004), k=.0012), *bores, slot, k=.0006).mirror()
    if sdf: return solid()
    a.add(M.solid(solid(), .0016, half=True), 'paint', 1); a.add(M.solid(solid(False), .0026, half=True), 'paint', 4)
    F.pivot_cap(a, P1, .0463, .0135, 'anoC'); F.pivot_cap(a, P2, .0918, .0105, 'anoC'); F.bearing(a, P1, .0267, .0275, .0150)
    lay(a, girth(ARM, .2745, -98, 98), girth(ARM, .8425), both=True); right = ARM.flip(); guard(a, right, .30, .80, -30, 116, .0020, .0012, .0145)
    F.port(a, right, .905, np.radians(180), L=.0095, r=.0040); return a


def stay(sdf=False):
    """Üst parça: kutu kesit üst kollar, dövme dropout; dingil, üstten cıvatalı fren kulesi ve aktarıcı kulağı burada."""
    s = M.Part('stay'); ax = o.axR; r_ = M.unit(P3 - ax); R3 = np.array([[1, 0, 0], r_, [0, r_[2], -r_[1]]]); c3 = P3 + r_ * .0140
    eye3 = S.cyl(X(P3, .0376), X(P3, .0564), .0152, round_=.0012); web = S.box(c3, (.0395, .0065, .0170), R3, .003)
    seat = F.hull2([(ax, .0230), (B1, .0088), (B2, .0088)])  # dingil ve cıvataların düz oturma yüzü
    swing = swept(outline(ARM, .80, 1).union(F.disc2(P2, .0155)), P2, 0, TURN['arm'] - TURN['stay'], .0014); drop = prism(DROP, .0786, .0872, .0010)
    rib = prism(DROP.difference(shapely.unary_union([seat, swing, F.disc2(HANG, .0105)])), .0800, .0902, .0010)
    dip = fillet(DROP.buffer(-.0055).difference(shapely.unary_union([seat.buffer(.0040), F.disc2(P2, .0205), F.disc2(SOCK, .0190)])), .0001, .003)
    slot = prism(swept(ROCK, P3, 0, TURN['rock'] - TURN['stay']).union(F.hull2([(P3, .0157), (P3 + r_ * .03, .0157)])), .0418, .0512, .0008)  # çatal ağız öne açık
    bores = [S.cyl(X(ax, .06), X(ax, .10), .0062), S.cyl(X(P2, .06), X(P2, .10), .0058), S.cyl(X(P3, .03), X(P3, .06), .0070)]
    neck, tube, head = SS.part(.885, 1, .0010, .0042), SS.part(.10, .90), SS.part(0, .135, .0008, .0042)
    def solid(fine=True):  # fine: ceplerin oyukları (uzak düzeyde yok)
        w, r = web, rib
        if fine: w = S.cut(web, S.box(c3 + r_ * .0065, (.0275, .0035, .0105), R3, .003), k=.001); r = S.cut(rib, prism(dip, .0845, .10, .0008), k=.0008)
        front, back = S.union(S.union(head, eye3, k=.004), w, k=.004), S.union(neck, S.union(drop, r, k=.001), k=.008)
        return S.cut(S.union(front, tube, back, k=.0012), slot, *bores, k=.0006).mirror()
    A = META['caliper']; u, t = np.array([0, np.sin(A), np.cos(A)]), np.array([0, np.cos(A), -np.sin(A)]); px = F.rotor_x(o.hub) + F.POST_X
    c1, c2 = [X(ax + u * .0815 + t * .037 * e, px) for e in (1, -1)]; q1, q2 = c1 - u * .0105, c2 - u * .0105
    legs = [F.hull2(q) for q in ([(B2, .0090), (q1, .0068)], [(B1, .0090), (q2, .0068)], [(q1, .0052), (q2, .0052)], [(B2, .0090), (B1, .0090)])]
    tower = prism(fillet(shapely.unary_union(legs), .007).difference(F.disc2(ax, .0125)), px - .0055, .0786, .0010)
    tower = S.union(tower, *[S.cyl(c - u * .020, c, .0075, round_=.0008) for c in (c1, c2)], k=.003)
    tower = S.cut(tower, *[S.cyl(c - u * .012, c + u * .01, .0028) for c in (c1, c2)], k=.0004)
    if sdf: return S.union(solid(), tower)
    s.add(M.solid(solid(), .0016, half=True), 'paint', 1); s.add(M.solid(solid(False), .0026, half=True), 'paint', 4); s.add(M.solid(tower, .0011), 'ano')
    F.pivot_cap(s, P3, .0562, .0105, 'anoC'); F.port(s, SS, EXIT_T, np.pi / 2, L=.0100, r=.0042); lay(s, girth(SS, .137, -124, 124), girth(SS, .883), both=True)
    for q in (B1, B2): s.add(M.bolt(X(q, .0872), (1, 0, 0), .0052, kind='dome'), 'steel', 1)
    s.add(M.rod(X(ax, -.0900), X(ax, .0885), .0060, seg=20), 'steel', 1); s.add(M.bolt(X(ax, .0872), (1, 0, 0), .0110, h=.0042, hexr=.0036, kind='dome', seg=28), 'ano')
    s.add(M.plate(fillet(F.hull2([(ax, .0125), (HANG, .0080)]), .002).difference(F.disc2(ax, .0061)), -.0940, -.0872, .0007), 'ano')
    s.add(M.ring(X(ax, -.0962), X(ax, -.0938), .0105, .0045, 28), 'ano', 1); s.add(M.bolt(X(HANG, -.0940), (-1, 0, 0), .0055, kind='cap'), 'steel', 1); return s


def rock(sdf=False):
    """Salıncak: üç mafsalı kafes gibi bağlayan iki kalın plaka, önde plakaları birleştiren dövme köprü."""
    r = M.Part('rock'); off = F.lerp_z([(o.bb[2] + z, x) for z, x in ((-.20, .0465), (-.142, .0465), (-.126, .0448), (-.066, .0300), (-.048, .0275), (.10, .0275))])
    plate = prism(ROCK, -.0044, .0044, .0010); eyes = shapely.unary_union([F.disc2(P3, .0145), F.disc2(P4, .0205), F.disc2(P5, .0145)])
    shallow = prism(ROCK.buffer(-.0036).difference(eyes), .0022, .02, .0006)
    pads = [S.cyl(X(p, -.0040), X(p, .0055), q, round_=.0008) for p, q in ((P4, .0180), (P5, .0130))]
    bores = [S.cyl(X(p, -.02), X(p, .02), q) for p, q in ((P3, .0070), (P4, .0100), (P5, .0050))]
    w = M.unit(P4 - P5); brace = S.box(mid(P5, P4, .56), (.028, .0105, .0068), np.array([[1, 0, 0], w, np.cross([1, 0, 0], w)]), .003)
    inner = S.cyl(X(P5, .0145), X(P5, .0260), .0110, r1=.0125, round_=.0006)
    def solid(fine=True):  # fine: plakanın dış yüzündeki sığ cep (uzak düzeyde yok)
        pl = S.cut(S.union(S.cut(plate, shallow, k=.0006) if fine else plate, *pads, k=.0008), *bores, k=.0005)
        pl = F.warp_x(pl, lambda y, z: off(z), pad=.05)  # plakalar arkaya doğru açılır
        return S.cut(S.union(S.union(pl, brace, k=.007), inner, k=.002), S.cyl(X(P5, 0), X(P5, .05), .0050), k=.0005).mirror()
    if sdf: return solid()
    r.add(M.solid(solid(), .0011, half=True), 'link', 1); r.add(M.solid(solid(False), .0020, half=True), 'link', 4)
    F.pivot_cap(r, P4, .0330, .0130, 'anoC'); F.bearing(r, P4, .0224, .0236, .0150); r.add(M.rod(X(P5, -.032), X(P5, .032), .0049, seg=16), 'steel', 1)
    for e in (1, -1):
        r.add(M.bolt(X(P5, e * .0330), (e, 0, 0), .0070, kind='dome'), 'steel', 1); r.add(M.rod(X(P3, e * .0378), X(P3, e * .0565), .0068, seg=16), 'steel', 1)
    return r


PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock}
BAKE = {'scale': Tol((.55, 60), (1.0, 50), (2.4, 40), (5.5, 35))}
LOOK = {'paint': ('#d6402b', .4, 0, 1), 'paintB': ('#17181a', .4, 0, 1), 'weld': ('#b93726', .5, 0, .6), 'anoC': ('#c8ccd0', .3, .92, 0),
        'spring': ('#e9e6dc', .4, 0, .7)}


def spot(tube, t, a, off):
    """Kablo girişi/çıkışı: borunun yüzeyindeki nokta ve dış normal, META için."""
    q, n = tube.loop(t, np.radians(a)); return [F.vec(q[0] + n[0] * off), F.vec(n[0])]


def leave(bone, tube, t, a, bend):
    """Kabloyu bırakan delik: [kemik, nokta, çıkış yönü]; bend: borunun yönüne eklenen eğim."""
    return [bone, spot(tube, t, a, .001)[0], F.vec(M.unit(tube.at(t)[1] + bend))]


META = {'ports': {'rear': spot(DT, .155, 8, .003), 'gear': spot(DT, .155, 172, .003)},
        'exit': {'rear': leave('stay', SS, EXIT_T, 90, [0, .25, .05]), 'gear': leave('arm', ARM.flip(), .905, 180, [-.35, 0, 0])},
        'caliper': 1.62, 'caliperBone': 'stay', 'shock': {'body': 'P6', 'pig': -1},
        'post': {'r': .0157, 'top': F.vec(b(.4300, -.0625)), 'dir': F.vec(M.unit([0, .12, -.030]))}}
VIEWS = lambda: F.side_views(o)
