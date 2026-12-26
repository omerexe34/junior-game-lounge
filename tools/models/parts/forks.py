"""Çatallar: döküm magnezyum alt bacaklar, taçlar, keçeler, ayar düğmeleri. Altı çatalın her biri ayrı biçimdedir.
Çerçeve: x sol, y direksiyon ekseni boyunca yukarı, z ileri. Alt bacakta y=0 dingil hizası; taçta kafa borusunun alt ucu, üst taçta üst ucu.
Alt bacak ağzı tam sıkışmada tacın altına `PAY` kadar kala durur; köprü lastiğin `R + 14 mm` üstünden geçer ve o anda tacın önündedir."""

import json, os, sys
import numpy as np
import shapely
from scipy import sparse
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
from jf import bake, sdf as S, mesh as M, frame as F

# FORKS (src/models/bike-spec.js) ile aynı ölçüler. R: çatalın takıldığı en büyük teker, Rs: en küçüğü (tam sıkışma boşluğu ona göre)
DIM = {
    'dh40': dict(r=0.020, X=0.0785, Z=0.030, rake=0.052, hub=0.055, gap=0.022, R=0.374, Rs=0.374),
    'dh38': dict(r=0.019, X=0.0775, Z=0.028, rake=0.050, hub=0.055, gap=0.024, R=0.352, Rs=0.352),
    'en38': dict(r=0.019, X=0.0705, Z=0.020, rake=0.046, hub=0.055, gap=0.030, R=0.374, Rs=0.352),
    'tr36': dict(r=0.018, X=0.0690, Z=0.019, rake=0.046, hub=0.055, gap=0.030, R=0.374, Rs=0.370),
    'dj34': dict(r=0.017, X=0.0655, Z=0.018, rake=0.044, hub=0.050, gap=0.034, R=0.338, Rs=0.310),
    'xc32': dict(r=0.016, X=0.0635, Z=0.015, rake=0.044, hub=0.050, gap=0.034, R=0.352, Rs=0.352),
}
CAL = 2.39  # ön kaliper: dingilden +z'den +y'ye açı (bacağın arkası)
POST = 0.0815  # kulak oturma yüzünün dingile uzaklığı (203 mm disk)
WIPER, PAY = 0.0066, 0.0030  # keçe boyu, tam sıkışmada taçla arada kalan boşluk
H = {'lowers': 0.0013, 'crown': 0.0009}  # örnekleme adımı


class Dim:
    """Bir çatalın ölçüleri; türetilenler: S0 ağız yüksekliği, U köprü altı."""

    def __init__(s, id, low, wiper=WIPER):
        s.__dict__.update(DIM[id])
        s.id = id
        s.low = low  # low: tacın iç boru yuvasının alt ucu (taç çerçevesi, eksi)
        s.S0 = round(s.Rs + s.gap + low - wiper - PAY, 4)
        s.U = s.R + 0.014


D40, D38, E38 = Dim('dh40', -0.0370), Dim('dh38', -0.0360), Dim('en38', -0.0440)
T36, J34, X32 = Dim('tr36', -0.0440), Dim('dj34', -0.0360), Dim('xc32', -0.0440, 0.0132)
FORK = {d.id: d for d in (D40, D38, E38, T36, J34, X32)}


# ---------------------------------------------------------------- ayrıntı düzeyleri
def lv(a, b):
    """Yalnız a..b düzeylerinde görünen ağın keep kodu; ortak tabloda yoksa sona eklenir."""
    for k, v in bake.KEEP.items():
        if v == (a, b):
            return k
    k = len(bake.KEEP)
    bake.KEEP[k] = (a, b)
    return k


MID, FAR, PLAY = lv(2, 2), lv(1, 3), lv(1, 2)  # sıra sabit kalmalı: kodlar önbelleğe yazılır
NEAR, HIGH, LAST = 2, 1, 5


# düzey başına sadeleştirme eşiği çarpanı (bütçe: 20 bin / 7 bin / 2.4 bin / 1 bin; çift taçta parça çok, eşik yüksek)
LOD = {'dh40': (1.45, 1.20, 1.70, 1.20), 'dh38': (1.45, 1.20, 1.60, 1.20)}


def harden(v, n, t, angle, near=0.0):
    """Normalleri yüz alanıyla ağırlıklı yeniler: düz işlenmiş yüz düz, pah keskin parlar. angle: bundan dik komşu yüz sayılmaz;
    near: özgün normal yüze bu kadar yakınsa (yumuşak yüzey) olduğu gibi kalır. -> köşeleri ayrılmış ağ, özgün köşe numaraları"""
    G = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    A = np.linalg.norm(G, axis=1)
    G = G / np.maximum(A, 1e-15)[:, None]
    c, f = t.reshape(-1), np.repeat(np.arange(len(t)), 3)
    _, at = np.unique(np.round(v * 1e5).astype(np.int64), axis=0, return_inverse=True)
    at = at.reshape(-1)[c]
    o = np.argsort(at, kind='stable')
    N = np.zeros((len(c), 3))
    for i in np.split(o, np.nonzero(np.diff(at[o]))[0] + 1):  # bir köşede buluşan yüzler
        g, w = G[f[i]], A[f[i]]
        q = M.unit((g @ g.T > np.cos(np.radians(angle))) @ (g * w[:, None]) + 1e-15)
        if near:
            keep = (n[c[i]] * g).sum(1) > np.cos(np.radians(near))
            q[keep] = n[c[i]][keep]
        left = np.argsort(-w)
        while len(left):  # birbirine çok yakın olanlar tek normal paylaşır: köşe sayısı şişmesin
            m = q[left] @ q[left[0]] > 0.985
            q[left[m]] = q[left[0]]
            left = left[~m]
        N[i] = q
    return v[c], N, np.arange(len(c)).reshape(-1, 3), c


class Model(M.Part):
    """Dört düzeyin ağını kendi kuran parça: her düzey kendi eşiğiyle sadeleşir, SDF gövdelerinin normalleri sonra yenilenir.
    Özgün normaller bırakılsa uzakta pahın eğik normali düz yüze yayılır, frezelenmiş parça erimiş görünür."""

    def __init__(s, name, lod=(1.15, 1.05, 1.15, 0.95)):
        super().__init__(name)
        s.lod, s.bodies = LOD.get(name.split('.')[0], lod), []

    def cast(s, mesh, mat, keep=0, crease=(36, 40, 40, 45)):
        """SDF'ten çıkan gövdeyi ekler. crease: düzey başına kırım açısı."""
        a = s.nv
        s.add(mesh, mat, keep)
        s.bodies.append((a, s.nv, crease))

    def done(s):
        """-> düzeyleri ayrılmış Part. Paketleyicinin kendi sadeleştirmesi küçük `scale` ile neredeyse boşa döner."""
        v, n, t, m, k = s.arrays()
        b = np.zeros(len(v), int)
        for i, q in enumerate(s.bodies):
            b[q[0] : q[1]] = i + 1
        v, n, m, k, t = bake.weld_verts(v, n, m, k + 32 * b, t)
        t, b, k = bake.orient(v, n, t), k // 32, k % 32
        out = M.Part(s.name)
        out.opt = {'scale': 0.1}
        for L, keep in enumerate((NEAR, 6, MID, LAST)):
            e, w = bake.LEVELS[L]
            r = bake.simplify(v, n, t[bake.kept(k, L)[t[:, 0]]], e * s.lod[L], w * s.lod[L])
            for i in np.unique(b[r[:, 0]]):
                u, j = np.unique(r[b[r[:, 0]] == i], return_inverse=True)
                x = v[u], n[u], j.reshape(-1, 3)
                if i:
                    *x, q = harden(*x, s.bodies[i - 1][2][L], 0 if L else 24)
                    u = u[q]
                out.add(x, m[u], keep)
        return out


def stable(R, err):
    """Sadeleştirmenin bozamayacağı en büyük düzgün çokgen (kısa halkada ölçülen hata gerçek sapmanın 0.28'ine iner)."""
    n = np.arange(24, 3, -1)
    ok = 0.56 * R * np.sin(np.pi / n) * np.sin(2 * np.pi / n) > err
    return int(n[ok][0]) if ok.any() else 4


class Low:
    """Oyunda görünen sade torna karşılığı; n: 1., 2. ve 3. düzeydeki dilim sayısı. Uzakta köşe eksilip silindir çarpılmasın."""

    def __init__(s, profile, a=(0, 0, 0), axis=(0, 1, 0), n=12):
        R = max(q[0] for q in profile)
        s.n = (n, min(n, stable(R, 0.0016)), min(n, stable(R, 0.0042)))
        s.mesh = lambda k: M.lathe(profile, a, axis, k, crease=30)


def peg(a, b, r, n=10, r1=None, closed=False):
    """Sade silindir; yalnız b ucu kapalı (closed: ikisi de)."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    L = np.linalg.norm(b - a)
    r1 = r if r1 is None else r1
    return Low([(0, 0)] * closed + [(r, 0), (r1, L), (0, L)], a, b - a, n)


def swap(p, hi, lo, mat, far=FAR, both=False):
    """Vitrinde ayrıntılı ağ, oyunda sade karşılığı (far: hangi düzeylerde)."""
    add = p.both if both else p.add
    add(hi, mat, NEAR)
    for n, keep in zip(lo.n, {FAR: (6, MID, LAST), PLAY: (6, MID)}.get(far, (far,))):
        add(lo.mesh(n), mat, keep)


def screw(p, c, axis, r, h=None, kind='cap', mat='steel', both=False, far=PLAY, hexr=None):
    """Cıvata: vitrinde alyan yuvalı, oyunda sekizgen baş (far=None ise yok)."""
    w, c = M.unit(axis), np.asarray(c, float)
    hi = M.bolt(c, w, r, h=h, hexr=hexr, kind=kind, seg=18 if r > 0.004 else 14)
    if far is None:
        (p.both if both else p.add)(hi, mat, NEAR)
        return
    swap(p, hi, peg(c - w * 0.0004, c + w * (h or r * {'cap': 1.1, 'dome': 0.62, 'flat': 0.1}[kind]), r, 8), mat, far, both)


# ---------------------------------------------------------------- yardımcı katılar
class Flat:
    """Çokgenin ızgaraya alınmış işaretli uzaklığı; nokta başına maliyeti çokgenin inceliğinden bağımsızdır."""

    def __init__(self, poly, step=0.0004, pad=0.016):
        P = poly if hasattr(poly, 'geom_type') else shapely.Polygon(poly)
        shapely.prepare(P)
        a, b, c, d = P.bounds
        self.poly, self.b, self.s = P, P.bounds, step
        self.o = np.array([a - pad, b - pad])
        self.n = np.array([(c - a + 2 * pad) / step, (d - b + 2 * pad) / step]).astype(int) + 2
        U, V = np.meshgrid(*[self.o[i] + np.arange(self.n[i]) * step for i in (0, 1)], indexing='ij')
        q = shapely.points(U.ravel(), V.ravel())
        e = shapely.distance(P.boundary, q)
        self.g = np.where(shapely.contains(P, q), -e, e).reshape(self.n)

    def __call__(self, u, v):
        a, b = (u - self.o[0]) / self.s, (v - self.o[1]) / self.s
        ca, cb = np.clip(a, 0, self.n[0] - 1.001), np.clip(b, 0, self.n[1] - 1.001)
        i, j = ca.astype(int), cb.astype(int)
        p, q = ca - i, cb - j
        g = self.g
        d = (g[i, j] * (1 - q) + g[i, j + 1] * q) * (1 - p) + (g[i + 1, j] * (1 - q) + g[i + 1, j + 1] * q) * p
        return d + np.hypot(a - ca, b - cb) * self.s


AXES = {'z': (0, 1, 2), 'y': (0, 2, 1), 'x': (1, 2, 0)}


def smax(a, b, k):
    return -S.smin(-a, -b, k)


def prism(poly, lo, hi, axis='z', r=0.0, c=None, k=0.0010):
    """Çokgeni axis boyunca uzatır: 'z' (x, y), 'y' (x, z), 'x' (y, z). lo/hi sayı ya da (u, v) işlevi: eğik ve bombeli yüzler.
    r: yuvarlak kenar; c: (alt, üst) 45 derece pah, k: pah kenarlarının yumuşaklığı."""
    A = Flat(poly)
    iu, iv, iw = AXES[axis]
    f = lambda q: q if callable(q) else (lambda u, v: q)
    lo_, hi_ = f(lo), f(hi)
    a, b, c_, d = A.b
    G = [np.ravel(q) for q in np.meshgrid(np.linspace(a, c_, 40), np.linspace(b, d, 40))]
    w0, w1 = np.min(lo_(*G)), np.max(hi_(*G))

    def fn(p):
        u, v, w = p[:, iu], p[:, iv], p[:, iw]
        l, h = lo_(u, v), hi_(u, v)
        x = A(u, v)
        if c is not None:
            t, g = w - h, l - w
            e = smax(smax(x, t, k), g, k)
            for q, m in ((t, c[1]), (g, c[0])):
                if m:
                    e = smax(e, (x + q + m) * 0.7071, k)
            return e
        x, y = x + r, np.abs(w - (l + h) / 2) - (h - l) / 2 + r
        return np.minimum(np.maximum(x, y), 0) + np.hypot(np.maximum(x, 0), np.maximum(y, 0)) - r

    L, U = np.zeros(3), np.zeros(3)
    L[[iu, iv, iw]] = a, b, w0
    U[[iu, iv, iw]] = c_, d, w1
    return S.S(fn, L, U)


def turn(profile, a=(0, 0, 0), axis=(0, 1, 0), step=0.0002):
    """Torna katısı (SDF). profile: [(yarıçap, boy)] kapalı kesit; eksen üstündeki noktalar r=0."""
    P = shapely.Polygon(profile)
    P = shapely.union_all([P, shapely.affinity.scale(P, -1, 1, origin=(0, 0))]).buffer(1e-7)
    A = Flat(P, step, 0.008)
    a = np.asarray(a, float)
    w = M.unit(axis)
    R = max(q[0] for q in profile)
    h = [q[1] for q in profile]

    def fn(p):
        q = p - a
        t = q @ w
        return A(np.linalg.norm(q - t[:, None] * w, axis=1), t)

    lo, hi = S._box_of([a + w * min(h), a + w * max(h)], R)
    return S.S(fn, lo, hi)


def column(x, ys, W, D, Z, e=2.0, r=0.0015):
    """Dikey bacak: kesiti y boyunca değişen süperelips. W, D: [(y, tam ölçü)] yanal ve ileri; e: üs [(y, değer)]; r: uç yuvarlaması."""
    y0, y1 = ys
    t = np.linspace(y0, y1, 400)
    on = lambda v: np.full(400, float(v)) if np.isscalar(v) else F.lerp_z(v)(t)
    w, h, E = on(W) / 2, on(D) / 2, on(e)
    m = max(w.max(), h.max())
    at = lambda a, y: np.interp(y, t, a)

    def fn(p):
        y = p[:, 1]
        a, b, k = at(w, y), at(h, y), at(E, y)
        u, v = np.abs(p[:, 0] - x) / a + 1e-9, np.abs(p[:, 2] - Z) / b + 1e-9
        s = (u**k + v**k) ** (1 / k)
        d = (s - 1) / np.maximum(np.hypot((u / s) ** (k - 1) / a, (v / s) ** (k - 1) / b), 1e-6)
        d = np.maximum(d, -np.minimum(a, b)) + r
        c = np.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2 + r
        return np.minimum(np.maximum(d, c), 0) + np.hypot(np.maximum(d, 0), np.maximum(c, 0)) - r

    return S.S(fn, [x - m, y0, Z - m], [x + m, y1, Z + m])


def spline(pts, n=90):
    """Düzlemde yumuşak eğri: [(u, v)] -> (n, 2)."""
    return S.curve([(u, v, 0) for u, v in pts], n)[:, :2]


def both(poly):
    """Yarım çokgeni u=0'da aynasıyla birleştirir."""
    return shapely.union_all([poly.buffer(1e-5), shapely.affinity.scale(poly, -1, 1, origin=(0, 0)).buffer(1e-5)])


def absx(f, m=0.2):
    """Kesme takımını iki yana kopyalar."""
    return S.S(lambda q: f.fn(np.column_stack([np.abs(q[:, 0]), q[:, 1:]])), [-m] * 3, [m] * 3)


# ---------------------------------------------------------------- düğmeler ve kapaklar
UP = np.array([[0, 1, 0], [1, 0, 0], [0, 0, 1]], float)  # plate(): kalınlık +y


def disc_y(poly, y0, y1, o, bevel=0.0005):
    return M.plate(poly, y0, y1, bevel=bevel, R=UP.T, o=o, crease=50, res=0.0002)


def knurl(r, n=24, depth=0.0006):
    """Tırtıklı düğme çevresi (levha çokgeni)."""
    a = np.arange(n * 4) / (n * 4) * 2 * np.pi
    q = np.where((np.arange(n * 4) % 4) < 2, r, r - depth)
    return np.stack([np.cos(a) * q, np.sin(a) * q], 1)


def dial(p, o, y0, y1, r, mat, n=24, depth=0.0007, far=FAR, seg=12):
    """Tırtıklı ayar düğmesi; y1 görünen yüz (aşağı bakan düğmede y1 < y0)."""
    o = np.asarray(o, float)
    lo = peg(o + [0, y0, 0], o + [0, y1, 0], r - depth * 0.2, seg, closed=True)
    swap(p, disc_y(knurl(r, n, depth), min(y0, y1), max(y0, y1), o, 0.0006), lo, mat, far)


def cap_damper(p, d, y, x=-1, c0='ano', c1='anoC', r1=0.0126):
    """Amortisör bacağının üst kapağı: çentikli somun, dış halka (hızlı sıkışma) ve iç düğme (yavaş sıkışma)."""
    o = np.array([x * d.X, y, d.Z])
    r = d.r
    a = np.arange(64) / 64 * 2 * np.pi
    n = np.where(np.arange(64) % 8 < 2, r - 0.0022, r - 0.0002)
    swap(p, disc_y(np.stack([np.cos(a) * n, np.sin(a) * n], 1), -0.0006, 0.0024, o), peg(o - [0, 0.0006, 0], o + [0, 0.0024, 0], r - 0.0004, 12), c0)
    dial(p, o, 0.0022, 0.0064, r1, c1, 22, seg=11)
    dial(p, o, 0.0062, 0.0094, r1 * 0.66, c0, 14, 0.0006, PLAY, 8)
    screw(p, o + [0, 0.0093, 0], (0, 1, 0), 0.0036, 0.0003, 'flat', far=None, hexr=0.0016)


def cap_air(p, d, y, x=1, c0='ano', c1='ano', r1=0.0112):
    """Hava bacağının üst kapağı: anahtar ağızlı somun ve supap kapağı."""
    o = np.array([x * d.X, y, d.Z])
    r = d.r
    a = np.arange(8) / 8 * 2 * np.pi + np.pi / 8
    hi = M.lathe([(r - 0.0002, -0.0006), (r - 0.0002, 0.0012), (r - 0.0010, 0.0020), (r1 + 0.0004, 0.0020)], o, (0, 1, 0), 40)
    swap(p, hi, peg(o - [0, 0.0006, 0], o + [0, 0.0020, 0], r - 0.0002, 12), c0)
    swap(
        p,
        disc_y(np.stack([np.cos(a), np.sin(a)], 1) * (r - 0.0022), 0.0018, 0.0044, o),
        peg(o + [0, 0.0018, 0], o + [0, 0.0044, 0], r - 0.0022, 8),
        c0,
        PLAY,
    )
    dial(p, o, 0.0042, 0.0082, r1, c1, 18, 0.0006, seg=10)
    p.add(M.lathe([(r1 * 0.62, 0.0083), (r1 * 0.58, 0.0076), (0, 0.0076)], o, (0, 1, 0), 20), 'dark', NEAR)


def steer_cap(p, y, r=0.0168):
    """Direksiyon borusunun ön yükleme kapağı."""
    hi = M.lathe([(r, -0.0006), (r, 0.0014), (r - 0.0010, 0.0026), (0.0070, 0.0032), (0.0052, 0.0024)], (0, y, 0), (0, 1, 0), 36)
    swap(p, hi, peg((0, y - 0.0006, 0), (0, y + 0.0026, 0), r, 12), 'ano')
    screw(p, (0, y + 0.0018, 0), (0, 1, 0), 0.0054, 0.0010, 'flat', far=None, hexr=0.0027)


def bumper(p, d, y0, y1, t=0.0046):
    """Kadroya çarpan taç takozu: boruya geçen, iki ucu incelen, ortası yivli kauçuk bilezik."""
    r, h = d.r, y1 - y0
    k = [(-0.0002, 0), (0.5, 0), (1, 0.16), (1, 0.38), (0.72, 0.43), (1, 0.48), (1, 0.68), (0.72, 0.73), (1, 0.78), (1, 0.84), (0.5, 1), (-0.0002, 1)]
    o, w = (d.X, y0, d.Z), (0, 1, 0)
    f = lambda q: [(r + max(a, 0) * t if a > 0 else r - 0.0002, b * h) for a, b in q]
    swap(p, M.lathe(f(k), o, w, 28, crease=35), Low(f([(0.4, 0), (1, 0.2), (1, 0.8), (0.4, 1), (-0.1, 1)]), o, w, 10), 'rubber', PLAY, True)


# ---------------------------------------------------------------- alt bacakta ortak ayrıntılar
U_ = np.array([0, np.sin(CAL), np.cos(CAL)])
T_ = np.array([0, np.cos(CAL), -np.sin(CAL)])  # kaliper yönü ve teğeti


def post_x(d):
    return F.rotor_x(d.hub) + F.POST_X


def post_at(d, e, k=0.0):
    return np.array([post_x(d), 0, d.rake]) + U_ * (POST - k) + T_ * 0.037 * e


def brake_mount(d, r=0.0081, leg=(0.010, 0.016, 0.0100), up=(0.050, 0.024, 0.012)):
    """Sol bacağın arkasındaki 203 mm'lik kulaklar: iki silindirik ayak ve bacağa inen gergi levhası. -> (katı, delik takımları)"""
    a, b = post_at(d, 1, 0.017), post_at(d, -1, 0.017)
    c = np.array([[0, *leg[:2]], [0, *up[:2]]])
    x = post_x(d)
    arms = [[(a, 0.0086), (c[0], leg[2])], [(b, 0.0086), (c[1], up[2])], [(c[0], leg[2]), (c[1], up[2])], [(a, 0.0060), (b, 0.0060)]]
    k = shapely.Polygon(F.soften(shapely.unary_union([F.hull2(q) for q in arms]), 0.004).exterior)
    win = k.buffer(-0.0116).intersection(shapely.box(-1, -1, 1, d.Z - 0.010)).buffer(-0.001).buffer(0.004)  # hafifletme penceresi
    web = prism(k.difference(win), x - r + 0.0012, d.X - 0.006, 'x', 0.0024)
    feet = [S.cyl(post_at(d, e, 0.024), post_at(d, e), r, round_=0.0009) for e in (1, -1)]
    flat = S.box((x - 0.0070 + 0.05, 0.05, 0), (0.05, 0.2, 0.2))  # diske bakan yan düz: dönen perçinlere 1.3 mm kalır
    return S.inter(S.union(web, *feet, k=0.005), flat, k=0.0008), [S.cyl(post_at(d, e, 0.014), post_at(d, e, -0.01), 0.0026) for e in (1, -1)]


def wiper(p, d):
    """Toz keçesi: sac gövde, yay oluğu, borunun üstüne kapanan dudak."""
    r, o, w = d.r, (d.X, d.S0, d.Z), (0, 1, 0)
    hi = [
        (0.0066, -0.0010),
        (0.0066, 0.0012),
        (0.0060, 0.0019),
        (0.0043, 0.0021),
        (0.0036, 0.0036),
        (0.0041, 0.0040),
        (0.0041, 0.0050),
        (0.0034, 0.0053),
        (0.0022, 0.0064),
        (0.0009, WIPER),
        (-0.0004, WIPER),
    ]
    lo = [(0.0066, -0.0010), (0.0064, 0.0018), (0.0042, 0.0042), (0.0012, WIPER), (-0.0004, WIPER)]
    f = lambda q: [(r + a, b) for a, b in q]
    swap(p, M.lathe(f(hi), o, w, 30, crease=40), Low(f(lo), o, w, 16), 'rubber', PLAY, True)
    p.both(M.lathe([(r + 0.0040, 0.0039), (r + 0.0045, 0.0040), (r + 0.0045, 0.0049), (r + 0.0040, 0.0050)], o, w, 30), 'steel', NEAR)  # yay bilezik


def bleeder(p, d, y, ang=180, r=0.0040, mat='ano', out=0.0):
    """Hava boşaltma düğmesi. ang: 0 ön, 180 arka (dışa doğru artar)."""
    a = np.radians(ang)
    n = np.array([np.sin(a), 0, np.cos(a)])
    c = np.array([d.X, y, d.Z]) + n * out
    q = [(1.35, -0.002), (1.35, 0.0006), (1.2, 0.0011), (0.98, 0.0011), (0.95, 0.0004), (0.90, 0.0004), (0.88, 0.0021), (0.70, 0.0027), (0, 0.0029)]
    swap(p, M.lathe([(r * u, v) for u, v in q], c, n, 20, crease=30), peg(c - n * 0.002, c + n * 0.0022, r * 1.2, 8), mat, 6, True)


def axle_ends(p, d, x0, x1, r=0.0100, ri=0.0070, mat='ano', flange=None, xr=None, left=True):
    """İçi boş dingilin iki ucu (göbeğin içindeki orta kısım görünmez). Sağda vidalı uç, solda alyan yuvası."""
    c, xr, hx = (0, 0, d.rake), xr or x1, 0.0046
    end = [(ri + 0.0004, x1), (ri, x1 - 0.0005), (ri, x1 - 0.009), (0, x1 - 0.009)]
    if left:
        swap(p, M.lathe([(r, x0), (r, x1 - 0.0007), (r - 0.0007, x1)] + end, c, (1, 0, 0), 36), peg((x0, 0, d.rake), (x1, 0, d.rake), r, 12), mat)
    q = [(r, xr - 0.0036), (flange, xr - 0.0036), (flange, xr - 0.0008), (flange - 0.0008, xr)] if flange else [(r, xr - 0.0007), (r - 0.0007, xr)]
    lo = [(r, x0), (r, xr - 0.0036), (flange, xr - 0.0036), (flange, xr), (0, xr)] if flange else [(r, x0), (r, xr), (0, xr)]
    swap(p, M.lathe([(r, x0)] + q + [(hx * 1.25, xr)], c, (-1, 0, 0), 36), Low(lo, c, (-1, 0, 0), 12), mat)
    screw(p, (-xr + 0.0002, 0, d.rake), (-1, 0, 0), hx * 1.25, 0.0002, 'flat', mat, far=None, hexr=hx)


def lever_plate(p, d, x, w, pts, mat, keep=3):
    """Yandan görünüşü verilen, dışa bombeli sıkma kolu. pts: [(y, z, yarıçap)] dingilden uca; x: iç yüz, w: kalınlık."""
    k = F.soften(F.chain2([((0, a, b + d.rake), c) for a, b, c in pts]), 0.002)
    L = pts[-1][0]
    p.cast(
        M.solid(
            prism(k, lambda y, z: x + 0.004 * np.clip(y / L, 0, 1) ** 2, lambda y, z: x + w + 0.004 * np.clip(y / L, 0, 1) ** 2, 'x', 0.0014), 0.0009
        ),
        mat,
        keep,
    )


def hose_guide(p, d, y, ang=205, R=0.0255, r=0.0027):
    """Sol bacağa cıvatalı fren hortumu kelepçesi. -> hortumun geçtiği nokta (hose_at ile aynı)"""
    a = np.radians(ang)
    n = np.array([np.sin(a), 0, np.cos(a)])
    t = np.array([n[2], 0, -n[0]])
    c = np.array([d.X, y, d.Z])
    h = hose_at(d, y, ang, R)
    B = np.array([t, [0, 1, 0], n])
    k = np.array([0, 0.0062, 0])
    eye = S.cyl(h - k, h + k, r + 0.0019, round_=0.0008)
    f = S.union(S.box(c + n * (R + 0.0010) + t * 0.0045, (0.0098, 0.0062, 0.0026), B, 0.0018), eye, k=0.0020)
    p.cast(M.solid(S.cut(f, S.cyl(h - 3 * k, h + 3 * k, r), k=0.0004), 0.0008), 'plastic', HIGH)
    screw(p, c + n * (R + 0.0034) + t * 0.0098, n, 0.0030, kind='dome', far=None)


def hose_at(d, y, ang, R):
    a = np.radians(ang)
    return np.array([d.X, y, d.Z]) + np.array([np.sin(a), 0, np.cos(a)]) * (R + 0.0052)


def foot_nut(p, d, y, knob=-1, r=0.0088, mat='anoC'):
    """Bacak altı: solda mil somunu, sağda geri tepme düğmesi."""
    for e in (1, -1):
        o = np.array([e * d.X, y, d.Z])
        q = lambda k: o - [0, k, 0]
        if e == knob:
            dial(p, o, -0.0012, -0.0100, r + 0.0006, mat, 16, 0.0008, PLAY, 9)
            p.add(M.rod(q(0.0014), q(-0.003), r * 0.8, seg=18, caps=False), 'ano', NEAR)
            screw(p, q(0.0100), (0, -1, 0), 0.0030, 0.0002, 'flat', far=None)
        else:
            swap(p, M.hexa(q(0.0034), (0, 1, 0), r, 0.0060), peg(q(-0.0026), q(0.0034), r, 6), 'ano', PLAY)
            screw(p, q(0.0034), (0, -1, 0), 0.0052, 0.0022, far=None)


def arch(outer, inner, back, front, sweep=0.006, r=0.0045, soft=0.004):
    """Köprü: önden görünüş yarım eğrileri (dış, iç), arka ve ön yüzün z'si [(y, z)]; sweep: yanlara doğru geri kavis.
    -> katı, çokgen, arka(y), ön(x, y)"""
    P = F.soften(both(shapely.Polygon(np.vstack([spline(outer), spline(inner)]))), soft)
    bk, fy = F.lerp_z(back), F.lerp_z(front)
    fr = lambda x, y: fy(y) - (x / 0.08) ** 2 * sweep
    return prism(P, lambda x, y: bk(y), fr, 'z', r), P, bk, fr


def hollow(P, bk, fr, y0, ribs, wall=0.0050, skin=0.0058, r=0.0014, rib=0.0022):
    """Köprünün arkasını kaburgalar bırakarak boşaltan takım. ribs: [(x0, y0, x1, y1)] kaburga doğruları (aynalanır); y0 altı dolu kalır."""
    L = [shapely.LineString([(e * a, b), (e * c, d)]).buffer(rib) for a, b, c, d in ribs for e in (1, -1)]
    q = P.buffer(-wall).difference(shapely.unary_union([shapely.box(-0.3, -0.1, 0.3, y0), *L])).buffer(-0.0022).buffer(0.0022)
    return prism(q, lambda x, y: bk(y) - 0.03, lambda x, y: fr(x, y) - skin, 'z', r)


def boot(axle, low, high, x0, x1, r=0.008, soft=0.012):
    """Ayak: bacaktan dingil yuvasına geçen döküm gövde (yan görünüş daireleri, x aralığı). axle/low/high: (y, z, yarıçap)."""
    c = lambda q, k=1.0: ((0, q[0], q[1]), q[2] * k)
    k = shapely.unary_union([F.hull2([c(axle), c(low)]), F.hull2([c(axle, 0.9), c(high)]), F.hull2([c(low), c(high)])])
    return prism(F.soften(k, soft), x0, x1, 'x', r)


def rib(d, ang, y0, y1, R, r0=0.0062):
    """Bacağın sırtında uzanan hava kanalı kabartısı; uçları bacağa gömülür."""
    a = np.radians(ang)
    n = np.array([np.sin(a), 0, np.cos(a)])
    P = lambda y, k: np.array([d.X, y, d.Z]) + n * (R + k)
    q = [P(y0, -0.008), P(y0 + 0.022, -0.0026), P((y0 + y1) / 2, -0.0022), P(y1 - 0.022, -0.0026), P(y1, -0.008)]
    return S.Tube(q, 2 * r0, 2 * r0, 2.0, n=48, flat=False)


def bore(d, r, y, R):
    """Dingil deliği ve ayak altı yuvaları."""
    return [S.cyl((-0.2, 0, d.rake), (0.2, 0, d.rake), r), *[S.cyl((e * d.X, -0.04, d.Z), (e * d.X, y, d.Z), R) for e in (1, -1)]]


def lowers(p, d, rim, body, far, *cuts, k=0.0006):
    """Son kesimler ve ağ. far: en uzak düzeydeki cepsiz, deliksiz biçim (boş köprü sadeleşirken yırtılıyor).
    rim: ağız bileziğinin yarıçapı; keçenin altındaki ince pah vitrinde tornalı halkayla düzgün döner."""
    p.cast(M.solid(S.cut(body, *cuts, k=k), H['lowers']), 'lowers', 3, (36, 42, 56, 56))
    p.cast(M.solid(far, 0.0042), 'lowers', LAST, (62,) * 4)
    lip = [(rim + 0.0001, -0.0028), (rim + 0.0001, -0.0011), (rim - 0.0011, 0.0001)]
    p.both(M.lathe(lip, (d.X, d.S0, d.Z), (0, 1, 0), 30, crease=30), 'lowers', NEAR)


# ---------------------------------------------------------------- taçta ortak ayrıntılar
class Clamp:
    """Çift taç boru kelepçesi: halka, yarıklı kulak, sıkma cıvataları. phi: kulağın yönü (0 ön, 90 dış)."""

    def __init__(s, d, R, y0, y1, phi, ys, reach=0.0100, half=0.0100, rb=0.0045):
        a = np.radians(phi)
        s.n = np.array([np.sin(a), 0, np.cos(a)])
        s.t = -np.array([np.cos(a), 0, -np.sin(a)])
        s.half, s.rb = half, rb
        c = np.array([d.X, 0, d.Z])
        q = c + [0, (y0 + y1) / 2, 0]
        B = np.array([s.n, [0, 1, 0], s.t])
        e = R + reach
        k = (e + d.r + 0.002) / 2
        s.ring = S.cyl(c + [0, y0, 0], c + [0, y1, 0], R, round_=0.0012)
        s.ear = S.box(q + s.n * k, (e - k, (y1 - y0) / 2, half), B, 0.0028)
        s.pos = [c + s.n * (e - 0.0062) + [0, y, 0] for y in ys]
        cuts = [S.cyl(c + [0, y0 - 0.02, 0], c + [0, y1 + 0.02, 0], d.r + 0.00012), S.box(q + s.n * (k + 0.003), (e - k + 0.006, 0.04, 0.0008), B)]
        s.cuts = [absx(f) for f in cuts + [S.cyl(b + s.t * (half - 0.0042), b + s.t * (half + 0.02), rb + 0.0006) for b in s.pos]]

    def bolts(s, p):
        for b in s.pos:
            screw(p, b + s.t * (s.half - 0.0042), s.t, s.rb, 0.0040, both=True)
            p.both(M.rod(b - s.t * 0.003, b + s.t * 0.003, 0.003, seg=8, caps=False), 'steel', NEAR)


def tyre_relief(d, gap=0.0014, half=0.040, k=0.046):
    """Tam sıkışmada lastiğin girdiği boşluk (taç çerçevesi): tacın altı buna göre oyulur."""
    cy, R = -(d.R + d.gap), d.R + gap
    fn = lambda q: np.hypot(np.maximum(np.hypot(q[:, 1] - cy, q[:, 2] - d.rake) - (R - k), -k), q[:, 0] * k / half / 1.08) - k
    return S.S(fn, [-0.05, -0.08, -0.07], [0.05, 0.01, 0.09])


def steerer(p, y):
    """Direksiyon borusunun alttan görünen içi."""
    p.add(M.lathe([(0, 0.0060), (0.0150, 0.0060), (0.0150, y)], (0, 0, 0), (0, 1, 0), 24, crease=20), 'dark')


def crown(p, body, half=True):
    """half: gövde sağdan sola simetrik, yalnız bir yarısı örneklenir."""
    p.cast(M.solid(body, H['crown'], half=half), 'crown')


def single_crown(d, R, y0, y1, front, back, top, under, base=0.0285, r=0.0, c=None, k=0.0045, fil=0.007, cuts=()):
    """Tek taç. front/back: üstten görünüşte ön ve arka kenar [(x, z)]; top/under: |x|'e göre üst ve alt yüz.
    Boru yuvaları ve yatak tablası sonradan eklenir, alt lastiğe göre oyulur."""
    X, Z = d.X, d.Z
    side = [(X, Z + R * 0.94), (X + R * 0.5, Z), (X, Z - R * 0.94)]
    arm = both(shapely.Polygon(np.vstack([spline(front, 50), side, spline(back, 50)])))
    rings = [shapely.Point(e * X, Z).buffer(R - 0.0006) for e in (1, -1)]
    plan = F.soften(shapely.unary_union([arm, shapely.Point(0, 0).buffer(base - 0.0006), *rings]), fil)
    T, B = F.lerp_z(top), F.lerp_z(under)
    body = prism(plan, lambda x, z: B(np.abs(x)), lambda x, z: T(np.abs(x)), 'y', r, c, 0.0014)
    sock = turn([(0, y0), (R - 0.0012, y0), (R, y0 + 0.0014), (R, y1 - 0.0022), (R - 0.0022, y1), (0, y1)], (X, 0, Z)).mirror()
    b = base - 0.0022
    seat = turn(
        [(0, -0.0280), (b - 0.0040, -0.0280), (b, -0.0230), (b, -0.0088), (b - 0.0010, -0.0078), (0, -0.0078)]
    )  # başlık yatağının oturduğu yüz
    body = S.cut(S.union(S.union(body, seat, k=k * 0.6), sock, k=k), tyre_relief(d), k=0.0025)
    legs = [S.cyl((e * X, y0 - 0.02, Z), (e * X, y1 - 0.0040, Z), d.r + 0.00012) for e in (1, -1)]
    return S.cut(body, *legs, S.cyl((0, -0.06, 0), (0, 0.02, 0), 0.0150), *cuts, k=0.0007)


# ---------------------------------------------------------------- dh40: Dünya Kupası çift tacı, öne eğik masif köprü
def dh40_lowers():
    """İki cıvatalı yarık dingil kelepçeleri, arkası kaburgalı öne eğik köprü."""
    p = Model('dh40.lowers')
    d = D40
    S0, X, Z, U = d.S0, d.X, d.Z, d.U
    leg = column(
        X,
        (-0.0255, S0),
        [(-0.0255, 0.0355), (0, 0.0405), (0.05, 0.0448), (0.12, 0.0470), (0.22, 0.0486), (0.30, 0.0504), (S0, 0.0512)],
        [(-0.0255, 0.0355), (0, 0.0405), (0.05, 0.0455), (0.12, 0.0480), (0.22, 0.0494), (0.30, 0.0510), (S0, 0.0518)],
        Z,
        [(-0.0255, 2.3), (0.10, 2.25), (0.25, 2.05), (S0, 2)],
        0.003,
    )
    collar = turn([(0, S0 - 0.024), (0.0252, S0 - 0.024), (0.0272, S0 - 0.0195), (0.0272, S0 - 0.0012), (0.0262, S0), (0, S0)], (X, 0, Z))
    foot = boot((0, d.rake, 0.0205), (-0.0045, Z + 0.004, 0.0190), (0.054, Z + 0.003, 0.0180), 0.0558, 0.0994, 0.0095, 0.016)
    ear = prism(shapely.box(-0.0118, d.rake, 0.0118, d.rake + 0.0245).buffer(-0.004).buffer(0.004), 0.0605, 0.0952, 'x', 0.0045)
    # at nalı köprü: bileziğin önünden çıkar, tek kavisle tepeye döner (köşe yok), yüzü geniş ve yumuşak
    A, P, bk, fr = arch(
        [(0.0985, 0.222), (0.0988, 0.255), (0.0962, 0.290), (0.0890, 0.324), (0.0765, 0.356), (0.0590, 0.385), (0.0370, 0.4055), (0.0160, 0.4135), (0, 0.4145)],
        [(0, U), (0.0165, U - 0.0016), (0.0310, U - 0.0095), (0.0420, U - 0.0270), (0.0492, U - 0.056), (0.0548, 0.298), (0.0600, 0.258), (0.0640, 0.222)],
        [(0.222, 0.022), (0.270, 0.031), (0.305, 0.0400), (0.330, 0.0505), (0.3480, 0.0585), (0.3640, 0.0605), (0.4145, 0.0590)],
        [(0.222, 0.0430), (0.250, 0.0510), (0.285, 0.0615), (0.320, 0.0725), (0.350, 0.0805), (0.380, 0.0850), (0.4145, 0.0850)],
        0.0090,
        0.0078,
        0.0060,
    )
    back = hollow(P, bk, fr, 0.342, [(0, 0.3, 0, 0.5), (0.026, 0.374, 0.038, 0.430), (0.040, 0.349, 0.075, 0.379)], skin=0.0085)
    mount, holes = brake_mount(d)
    legs = S.union(S.union(leg, collar, k=0.004), S.union(foot, ear, k=0.005), k=0.012).mirror()
    body = S.union(S.union(legs, S.cut(A, back, k=0.0012), k=0.009), mount, k=0.006)
    slit = S.box((X, 0, d.rake + 0.02), (0.03, 0.00115, 0.020)).mirror()
    bx = [(e * x, d.rake + 0.0172) for e in (1, -1) for x in (0.0690, 0.0868)]
    lowers(
        p,
        d,
        0.0272,
        body,
        S.union(legs, A, mount, k=0.008),
        *bore(d, 0.01008, -0.0238, 0.0116),
        slit,
        *holes,
        *[S.cyl((x, 0.0085, z), (x, 0.03, z), 0.0057) for x, z in bx],
    )
    wiper(p, d)
    axle_ends(p, d, 0.0500, 0.0999, flange=0.0128, xr=0.1024)
    foot_nut(p, d, -0.0238)
    bleeder(p, d, S0 - 0.0125, 180, out=0.0268)
    hose_guide(p, d, *HOSE['dh40'])
    for x, z in bx:
        screw(p, (x, 0.0085, z), (0, 1, 0), 0.0050, 0.0050)
    return p.done()


def dh40_crown():
    """Alt taç: CNC, lastiğe göre oyulmuş kemer, üstte boşaltma cepleri, bacak başına iki cıvata."""
    p = Model('dh40.crown')
    d = D40
    X, Z = d.X, d.Z
    R = d.r + 0.0070
    T, B = -0.0078, -0.0370
    front = spline([(0, 0.0290), (0.018, 0.0285), (0.036, 0.0325), (0.052, 0.0440), (0.0660, 0.0540)], 60)
    back = spline([(0.0640, 0.0100), (0.0480, 0.0055), (0.0330, -0.0060), (0.0200, -0.0195), (0.0090, -0.0262), (0, -0.0275)], 60)
    top = both(shapely.Polygon(np.vstack([front, [(X, Z + 0.0260), (X + 0.010, Z), (X, Z - 0.0200)], back])))
    under = spline([(0.0500, B + 0.0015), (0.0430, B + 0.0080), (0.0330, -0.0232), (0.0200, -0.0216), (0, -0.0214)], 50)
    view = both(
        shapely.Polygon(
            np.vstack(
                [
                    [(0, T), (0.044, T)],
                    spline([(0.048, T + 0.0003), (0.054, -0.0044), (0.060, -0.0034)], 20),
                    [(0.12, -0.0034), (0.12, B), (0.056, B)],
                    under,
                ]
            )
        )
    )
    cl = Clamp(d, R, B, -0.0034, 48, (-0.0112, -0.0288))
    bridge = S.inter(prism(top, B, -0.0030, 'y', 0.0014), prism(view, -0.06, 0.08, 'z', 0.0012), k=0.0016)
    boss = S.cyl((0, -0.0262, 0), (0, T, 0), 0.0265, round_=0.0012)
    pk = F.soften(
        shapely.Polygon(
            [(0.0300, 0.0030), (0.0420, 0.0110), (0.0530, 0.0150), (0.0530, 0.0365), (0.0420, 0.0285), (0.0300, 0.0235), (0.0255, 0.0160)]
        ),
        0.003,
    ).buffer(-0.0012)
    slot = F.soften(
        shapely.Polygon([(0.0100, -0.0122), (0.0420, -0.0122), (0.0475, -0.0190), (0.0440, -0.0205), (0.0330, -0.0175), (0.0100, -0.0172)]), 0.0015
    )
    body = S.union(S.cut(S.union(bridge, boss, k=0.003), tyre_relief(d), k=0.0020), S.union(cl.ring, cl.ear, k=0.0025).mirror(), k=0.0030)
    body = S.cut(
        body,
        prism(both(pk), -0.0205, 0.01, 'y', 0.0008),
        prism(both(slot), 0.0255, 0.08, 'z', 0.0006),
        *cl.cuts,
        S.cyl((0, -0.05, 0), (0, 0.02, 0), 0.0150),
        k=0.0006,
    )
    crown(p, body)
    cl.bolts(p)
    steerer(p, -0.0225)
    bumper(p, d, 0.0004, 0.0330)
    return p.done()


def dh40_top():
    """Üst taç: gidon boğazının oturduğu düz göbek, üstte cepler, arkada iki cıvatalı direksiyon kelepçesi."""
    p = Model('dh40.top')
    d = D40
    X, Z = d.X, d.Z
    R = d.r + 0.0068
    Y0, T = 0.0090, TOP['dh40']
    front = spline([(0.0300, 0.0512), (0.0345, 0.0470), (0.0450, 0.0450), (0.0600, 0.0520), (0.0700, 0.0560)], 40)
    back = spline([(0.0640, 0.0105), (0.0480, 0.0080), (0.0330, -0.0010), (0.0215, -0.0150), (0.0120, -0.0205)], 50)
    top = both(
        shapely.Polygon(np.vstack([[(0, 0.0520), (0.0265, 0.0520)], front, [(X, Z + 0.0255), (X + 0.010, Z), (X, Z - 0.0200)], back, [(0, -0.0210)]]))
    )
    cl = Clamp(d, R, Y0, T, 48, (0.0148, 0.0272), rb=0.0042)
    plate = prism(top, 0.0165, T, 'y', 0.0014)
    boss = S.union(
        S.cyl((0, Y0, 0), (0, T, 0), 0.0208, round_=0.0012), S.box((0, (Y0 + T) / 2, -0.0235), (0.0125, 0.0120, 0.0065), None, 0.0025), k=0.002
    )
    pk = F.soften(
        shapely.Polygon([(0.0350, 0.0110), (0.0430, 0.0165), (0.0530, 0.0195), (0.0530, 0.0415), (0.0440, 0.0385), (0.0350, 0.0375)]), 0.003
    ).buffer(-0.0008)
    low = F.soften(shapely.Polygon([(0, 0.0240), (0.0200, 0.0220), (0.0250, 0.0440), (0, 0.0460)]), 0.003)
    body = S.union(S.union(plate, boss, k=0.0030), S.union(cl.ring, cl.ear, k=0.0025).mirror(), k=0.0030)
    by = (0.0150, 0.0268)
    body = S.cut(
        body,
        prism(both(pk), 0.0215, 0.05, 'y', 0.0008),
        prism(both(low), 0, 0.0265, 'y', 0.0008),
        *cl.cuts,
        S.cyl((0, 0, 0), (0, 0.05, 0), 0.01442),
        S.box((0, 0.02, -0.0235), (0.0008, 0.03, 0.012)),
        *[S.cyl((0.0083, y, -0.0245), (0.03, y, -0.0245), 0.0042) for y in by],
        k=0.0006,
    )
    crown(p, body, False)
    cl.bolts(p)
    cap_damper(p, d, T)
    cap_air(p, d, T)
    steer_cap(p, T)
    for y in by:
        screw(p, (0.0083, y, -0.0245), (1, 0, 0), 0.0037, 0.0036)
    return p.done()


# ---------------------------------------------------------------- dh38: önü cepli, omuzları pencereli kafes köprü
def dh38_lowers():
    """Köşeli bacaklar, önü cepli kafes köprü, sağ ayakta tek cıvatalı dingil kelepçesi."""
    p = Model('dh38.lowers')
    d = D38
    S0, X, Z, U = d.S0, d.X, d.Z, d.U
    leg = column(
        X,
        (-0.0250, S0),
        [(-0.0250, 0.0330), (0.01, 0.0390), (0.06, 0.0425), (0.13, 0.0445), (0.22, 0.0460), (0.28, 0.0466), (S0, 0.0466)],
        [(-0.0250, 0.0330), (0.01, 0.0400), (0.06, 0.0445), (0.13, 0.0465), (0.22, 0.0472), (0.28, 0.0472), (S0, 0.0470)],
        Z,
        [(-0.0250, 2.4), (0.10, 2.7), (0.22, 2.5), (0.275, 2), (S0, 2)],
        0.003,
    )
    ring = [
        (0.0238, -0.034),
        (0.0262, -0.029),
        (0.0262, -0.0190),
        (0.0250, -0.0175),
        (0.0250, -0.0125),
        (0.0262, -0.0110),
        (0.0262, -0.0012),
        (0.0252, 0),
    ]
    collar = turn([(0, S0 - 0.034), *[(a, S0 + b) for a, b in ring], (0, S0)], (X, 0, Z))
    foot = boot((0, d.rake, 0.0195), (-0.006, Z + 0.003, 0.0175), (0.046, Z + 0.004, 0.0165), 0.0558, 0.0962, 0.0075, 0.010)
    A, P, bk, fr = arch(
        [
            (0.0970, 0.232),
            (0.0988, 0.265),
            (0.0975, 0.292),
            (0.0880, 0.3180),
            (0.0730, 0.3480),
            (0.0585, 0.3770),
            (0.0440, 0.3915),
            (0.0230, 0.3965),
            (0, 0.3972),
        ],
        [(0, U), (0.0185, U - 0.0005), (0.0312, U - 0.0075), (0.0400, U - 0.0260), (0.0450, 0.312), (0.0510, 0.275), (0.0570, 0.232)],
        [(0.232, 0.024), (0.280, 0.032), (0.310, 0.0440), (0.3304, 0.0550), (0.3450, 0.0580), (0.3972, 0.0570)],
        [(0.232, 0.0440), (0.258, 0.0520), (0.285, 0.0610), (0.318, 0.0715), (0.345, 0.0790), (0.370, 0.0820), (0.3972, 0.0810)],
        0.0060,
        0.0032,
    )
    tri = [shapely.Polygon([(e * 0.0530, 0.3390), (e * 0.0705, 0.3390), (e * 0.0510, 0.3680)]).buffer(-0.0032).buffer(0.0032) for e in (1, -1)]
    win = shapely.unary_union(tri)
    bars = [
        shapely.LineString(np.array([[a * e, b], [c * e, f]])).buffer(0.0021)
        for e in (1, -1)
        for a, b, c, f in ((0.030, 0.366, 0.044, 0.400), (0.045, 0.318, 0.100, 0.330), (0.050, 0.290, 0.100, 0.298))
    ]
    web = [
        shapely.Polygon([(e * 0.025, 0.3605), (e * 0.085, 0.3950), (e * 0.100, 0.3415), (e * 0.025, 0.3265)]) for e in (1, -1)
    ]  # pencerenin çevresi dolu
    q = (
        P.buffer(-0.0052)
        .difference(shapely.unary_union([shapely.box(-0.3, 0, 0.3, 0.268), shapely.box(-0.0170, 0.3, 0.0170, 0.5), *web, *bars]))
        .buffer(-0.0020)
        .buffer(0.0020)
    )
    wall = Z + d.r + 0.0040
    floor = lambda x, y: np.maximum(fr(x, y) - 0.0050, np.where(y < S0 + 0.004, wall, 0))  # cep iç boruya ulaşmaz
    face = prism(q, floor, lambda x, y: fr(x, y) + 0.02, 'z', 0.0010)
    mount, holes = brake_mount(d, up=(0.052, 0.022, 0.013))
    zs = d.rake - 0.010
    legs = S.union(S.union(leg, collar, k=0.003), foot, k=0.010).mirror()
    body = S.cut(S.union(legs, S.cut(A, prism(win, 0, 0.2, 'z'), k=0.0012), k=0.008), face, k=0.0010)
    pinch = [S.box((-X, -0.030, zs), (0.03, 0.0245, 0.00115)), S.cyl((-X, -0.0190, d.rake - 0.04), (-X, -0.0190, d.rake - 0.0195), 0.0054)]
    lowers(p, d, 0.0262, S.union(body, mount, k=0.006), S.union(legs, A, mount, k=0.008), *bore(d, 0.01008, -0.0232, 0.0110), *holes, *pinch)
    screw(p, (-X, -0.0190, d.rake - 0.0197), (0, 0, -1), 0.0047, 0.0046)
    wiper(p, d)
    axle_ends(p, d, 0.0500, 0.0968, mat='anoC')
    foot_nut(p, d, -0.0232, r=0.0082)
    bleeder(p, d, S0 - 0.0070, 150, out=0.0258)
    hose_guide(p, d, *HOSE['dh38'])
    return p.done()


def dh38_crown():
    """Alt taç: dövme, düz önlü; dış yanda öne bakan sıkma cıvataları, içi boş üçgen pencereler."""
    p = Model('dh38.crown')
    d = D38
    X, Z = d.X, d.Z
    R = d.r + 0.0068
    T, B = -0.0078, -0.0360
    front = spline([(0.0140, 0.0268), (0.0300, 0.0305), (0.0480, 0.0420), (0.0640, 0.0520)], 50)
    back = spline([(0.0650, 0.0060), (0.0500, -0.0040), (0.0340, -0.0150), (0.0180, -0.0255), (0, -0.0285)], 60)
    top = both(shapely.Polygon(np.vstack([[(0, 0.0265)], front, [(X, Z + 0.0252), (X + 0.012, Z), (X, Z - 0.0195)], back])))
    under = spline([(0.0500, B + 0.0010), (0.0430, B + 0.0070), (0.0340, -0.0245), (0.0200, -0.0230), (0, -0.0228)], 50)
    view = both(
        shapely.Polygon(
            np.vstack(
                [
                    [(0, T), (0.0300, T)],
                    spline([(0.0340, T - 0.0002), (0.0480, -0.0110), (0.0560, -0.0118)], 24),
                    [(0.12, -0.0118), (0.12, B), (0.0560, B)],
                    under,
                ]
            )
        )
    )
    cl = Clamp(d, R, B, -0.0092, 90, (-0.0155, -0.0297), reach=0.0092, half=0.0105, rb=0.0044)
    bridge = S.inter(prism(top, B, -0.0040, 'y', 0.0020), prism(view, -0.06, 0.08, 'z', 0.0016), k=0.0020)
    boss = S.cyl((0, -0.0275, 0), (0, T, 0), 0.0262, round_=0.0016)
    tri = F.soften(shapely.Polygon([(0.0310, -0.0060), (0.0530, 0.0100), (0.0520, 0.0300), (0.0400, 0.0265), (0.0270, 0.0165)]), 0.004).buffer(
        -0.0014
    )
    body = S.union(S.cut(S.union(bridge, boss, k=0.003), tyre_relief(d), k=0.0020), S.union(cl.ring, cl.ear, k=0.0030).mirror(), k=0.0040)
    crown(p, S.cut(body, prism(both(tri), -0.1, 0.02, 'y', 0.0006), *cl.cuts, S.cyl((0, -0.05, 0), (0, 0.02, 0), 0.0150), k=0.0007))
    cl.bolts(p)
    steerer(p, -0.0245)
    bumper(p, d, -0.0050, 0.0260)
    return p.done()


def dh38_top():
    """Üst taç: üçgen pencereli, bacak başına tek cıvata."""
    p = Model('dh38.top')
    d = D38
    X, Z = d.X, d.Z
    R = d.r + 0.0066
    Y0, T = 0.0090, TOP['dh38']
    front = spline([(0.0280, 0.0490), (0.0400, 0.0440), (0.0560, 0.0465), (0.0680, 0.0515)], 40)
    back = spline([(0.0650, 0.0070), (0.0500, 0.0010), (0.0340, -0.0085), (0.0220, -0.0170), (0.0100, -0.0212), (0, -0.0215)], 50)
    top = both(shapely.Polygon(np.vstack([[(0, 0.0500), (0.0240, 0.0500)], front, [(X, Z + 0.0248), (X + 0.012, Z), (X, Z - 0.0195)], back])))
    cl = Clamp(d, R, Y0, T, 90, (0.0205,), reach=0.0092, half=0.0105, rb=0.0046)
    plate = prism(top, 0.0180, T, 'y', 0.0018)
    boss = S.union(
        S.cyl((0, Y0, 0), (0, T, 0), 0.0205, round_=0.0014), S.box((0, (Y0 + T) / 2, -0.0230), (0.0120, 0.0095, 0.0065), None, 0.0030), k=0.003
    )
    tri = F.soften(shapely.Polygon([(0.0350, 0.0050), (0.0530, 0.0125), (0.0525, 0.0340), (0.0350, 0.0335)]), 0.004).buffer(-0.0010)
    step = F.soften(shapely.Polygon([(0, 0.0180), (0.0220, 0.0160), (0.0225, 0.0440), (0, 0.0440)]), 0.003)
    body = S.union(S.union(plate, boss, k=0.0040), S.union(cl.ring, cl.ear, k=0.0030).mirror(), k=0.0040)
    body = S.cut(
        body,
        prism(both(tri), 0, 0.1, 'y', 0.0006),
        prism(both(step), 0, 0.0265, 'y', 0.0008),
        *cl.cuts,
        S.cyl((0, 0, 0), (0, 0.05, 0), 0.01442),
        S.box((0, 0.02, -0.0240), (0.0008, 0.03, 0.013)),
        S.cyl((0.0080, 0.0205, -0.0240), (0.03, 0.0205, -0.0240), 0.0046),
        k=0.0007,
    )
    crown(p, body, False)
    cl.bolts(p)
    screw(p, (0.0080, 0.0205, -0.0240), (1, 0, 0), 0.0040, 0.0036)
    cap_damper(p, d, T, c1='ano', r1=0.0118)
    cap_air(p, d, T, c1='anoC')
    steer_cap(p, T)
    return p.done()


# ---------------------------------------------------------------- en38: basamaklı köprü, hava kanallı bacak, pahlı dövme taç
def en38_lowers():
    """Bacak sırtında hava kanalları, basamaklı köprü, sağ ayakta kendi yerini bulan dingil kelepçesi."""
    p = Model('en38.lowers')
    d = E38
    S0, X, Z, U = d.S0, d.X, d.Z, d.U
    leg = column(
        X,
        (-0.0230, S0),
        [(-0.0230, 0.0310), (0.01, 0.0370), (0.06, 0.0415), (0.13, 0.0440), (0.22, 0.0458), (0.28, 0.0476), (S0, 0.0486)],
        [(-0.0230, 0.0310), (0.01, 0.0380), (0.06, 0.0430), (0.13, 0.0455), (0.22, 0.0468), (0.28, 0.0480), (S0, 0.0488)],
        Z,
        [(-0.0230, 2.3), (0.10, 2.3), (0.25, 2.1), (S0, 2)],
        0.003,
    )
    collar = turn([(0, S0 - 0.021), (0.0240, S0 - 0.021), (0.0258, S0 - 0.0165), (0.0258, S0 - 0.0012), (0.0248, S0), (0, S0)], (X, 0, Z))
    foot = boot((0, d.rake, 0.0165), (-0.005, Z + 0.003, 0.0165), (0.050, Z + 0.003, 0.0165), 0.0558, 0.0905, 0.0080, 0.014)
    A, P, bk, fr = arch(
        [
            (0.0885, 0.228),
            (0.0900, 0.262),
            (0.0880, 0.294),
            (0.0805, 0.3200),
            (0.0725, 0.3420),
            (0.0690, 0.3620),
            (0.0630, 0.3850),
            (0.0500, 0.4035),
            (0.0330, 0.4100),
            (0, 0.4112),
        ],
        [
            (0, U),
            (0.0200, U - 0.0004),
            (0.0330, U - 0.0065),
            (0.0408, U - 0.0230),
            (0.0440, 0.335),
            (0.0455, 0.300),
            (0.0500, 0.262),
            (0.0540, 0.228),
        ],
        [(0.228, 0.016), (0.280, 0.025), (0.306, 0.0370), (0.3284, 0.0480), (0.3450, 0.0510), (0.4112, 0.0505)],
        [(0.228, 0.0350), (0.255, 0.0430), (0.285, 0.0530), (0.318, 0.0640), (0.345, 0.0705), (0.375, 0.0735), (0.4112, 0.0730)],
        0.0050,
        0.0034,
    )
    step = P.buffer(-0.0068).intersection(shapely.box(-0.3, 0.262, 0.3, 0.5)).buffer(-0.003).buffer(0.003)
    up = prism(step, lambda x, y: fr(x, y) - 0.006, lambda x, y: fr(x, y) + 0.0030, 'z', 0.0016)
    back = hollow(
        P, bk, fr, 0.334, [(0, 0.3, 0, 0.5), (0.020, 0.372, 0.024, 0.430), (0.036, 0.360, 0.052, 0.420), (0.036, 0.345, 0.090, 0.362)], skin=0.0040
    )
    mount, holes = brake_mount(d, leg=(0.008, 0.010, 0.0095), up=(0.048, 0.016, 0.012))
    ch = S.union(rib(d, 158, 0.070, 0.312, 0.0232), rib(d, 158, 0.070, 0.312, 0.0232).mirror())
    legs = S.union(S.union(leg, collar, k=0.003), foot, k=0.011).mirror()
    body = S.union(legs, S.cut(S.union(A, up, k=0.0012), back, k=0.0012), k=0.008)
    ear = prism(F.hull2([((0, 0, d.rake), 0.0155), ((0, -0.0145, d.rake), 0.0085)]), -0.0898, -0.0564, 'x', 0.0045)
    xe = -0.0743
    body = S.union(S.union(S.union(body, ch, k=0.004), mount, k=0.006), ear, k=0.004)
    pinch = [S.box((xe, -0.030, d.rake), (0.03, 0.0290, 0.00115)), S.cyl((xe, -0.0140, d.rake - 0.04), (xe, -0.0140, d.rake - 0.0070), 0.0046)]
    lowers(p, d, 0.0258, body, S.union(legs, A, mount, k=0.008), *bore(d, 0.00758, -0.0214, 0.0108), *holes, *pinch)
    screw(p, (xe, -0.0140, d.rake - 0.0072), (0, 0, -1), 0.0040, 0.0040)
    wiper(p, d)
    axle_ends(p, d, 0.0460, 0.0912, r=0.0075, ri=0.0050)
    foot_nut(p, d, -0.0214, r=0.0080)
    bleeder(p, d, S0 - 0.0088, 180, out=0.0254)
    hose_guide(p, d, *HOSE['en38'])
    return p.done()


def en38_crown():
    """Dövme taç: ön üst kenarda geniş pah, bacaklara doğru derinleşen kollar."""
    p = Model('en38.crown')
    d = E38
    X = d.X
    y0, y1 = -0.0440, -0.0090
    body = single_crown(
        d,
        0.0264,
        y0,
        y1,
        [(0, 0.0290), (0.020, 0.0296), (0.040, 0.0360), (0.058, 0.0438)],
        [(0.060, -0.0050), (0.046, -0.0085), (0.030, -0.0180), (0.014, -0.0268), (0, -0.0285)],
        [(0, -0.0084), (0.026, -0.0086), (0.042, -0.0112), (0.056, -0.0122), (X, -0.0122)],
        [(0, -0.0300), (0.024, -0.0306), (0.036, -0.0340), (0.046, -0.0395), (0.053, -0.0430), (X, -0.0432)],
        c=(0.0020, 0.0100),
    )
    crown(p, body)
    steerer(p, -0.0285)
    cap_damper(p, d, y1 + 0.0002, r1=0.0122)
    cap_air(p, d, y1 + 0.0002)
    return p.done()


# ---------------------------------------------------------------- tr36: yuvarlak kemer köprü
def tr36_lowers():
    """Yuvarlak kemer köprü, solda mandallı dingil."""
    p = Model('tr36.lowers')
    d = T36
    S0, X, Z, U = d.S0, d.X, d.Z, d.U
    leg = column(
        X,
        (-0.0225, S0),
        [(-0.0225, 0.0300), (0.01, 0.0355), (0.06, 0.0395), (0.13, 0.0418), (0.22, 0.0435), (0.30, 0.0452), (S0, 0.0462)],
        [(-0.0225, 0.0300), (0.01, 0.0360), (0.06, 0.0402), (0.13, 0.0425), (0.22, 0.0440), (0.30, 0.0454), (S0, 0.0464)],
        Z,
        2.05,
        0.003,
    )
    collar = turn([(0, S0 - 0.017), (0.0229, S0 - 0.017), (0.0246, S0 - 0.0140), (0.0246, S0 - 0.0012), (0.0236, S0), (0, S0)], (X, 0, Z))
    foot = boot((0, d.rake, 0.0160), (-0.005, Z + 0.003, 0.0158), (0.044, Z + 0.003, 0.0155), 0.0558, 0.0885, 0.0080, 0.014)
    A, P, bk, fr = arch(
        [(0.0835, 0.262), (0.0850, 0.300), (0.0815, 0.335), (0.0725, 0.366), (0.0590, 0.391), (0.0420, 0.4050), (0.0220, 0.4105), (0, 0.4120)],
        [(0, U), (0.0150, U - 0.0012), (0.0290, U - 0.0090), (0.0385, U - 0.0260), (0.0430, 0.330), (0.0465, 0.295), (0.0510, 0.262)],
        [(0.262, 0.018), (0.305, 0.0280), (0.330, 0.0400), (0.3464, 0.0460), (0.3620, 0.0480), (0.4120, 0.0470)],
        [(0.262, 0.0350), (0.290, 0.0430), (0.320, 0.0540), (0.350, 0.0640), (0.380, 0.0690), (0.4120, 0.0690)],
        0.0070,
        0.0060,
    )
    back = hollow(P, bk, fr, 0.350, [(0, 0.3, 0, 0.5), (0.021, 0.370, 0.030, 0.430), (0.036, 0.352, 0.070, 0.395)])
    mount, holes = brake_mount(d, leg=(0.008, 0.009, 0.0095), up=(0.046, 0.015, 0.0115))
    legs = S.union(S.union(leg, collar, k=0.003), foot, k=0.011).mirror()
    body = S.union(S.union(legs, S.cut(A, back, k=0.0012), k=0.010), mount, k=0.006)
    lowers(p, d, 0.0246, body, S.union(legs, A, mount, k=0.008), *bore(d, 0.00758, -0.0210, 0.0104), *holes)
    wiper(p, d)
    axle_ends(p, d, 0.0460, 0.0892, r=0.0075, ri=0.0050, left=False)
    p.add(
        M.lathe(
            [(0.0075, 0.046), (0.0075, 0.0890), (0.0112, 0.0890), (0.0112, 0.0952), (0.0100, 0.0964), (0, 0.0966)],
            (0, 0, d.rake),
            (1, 0, 0),
            28,
            crease=30,
        ),
        'ano',
    )
    screw(p, (0.0965, 0, d.rake), (1, 0, 0), 0.0040, 0.0006, 'dome', far=None)
    lever_plate(p, d, 0.0905, 0.0046, [(0, 0, 0.0092), (0.022, -0.0060, 0.0072), (0.056, -0.0160, 0.0056)], 'ano')
    foot_nut(p, d, -0.0210, r=0.0076)
    hose_guide(p, d, *HOSE['tr36'])
    return p.done()


def tr36_crown():
    """Yuvarlak hatlı dövme taç: bütün kenarlar tek yarıçapla döner."""
    p = Model('tr36.crown')
    d = T36
    X = d.X
    y0, y1 = -0.0440, -0.0095
    body = single_crown(
        d,
        0.0250,
        y0,
        y1,
        [(0, 0.0268), (0.020, 0.0272), (0.040, 0.0335), (0.057, 0.0415)],
        [(0.058, -0.0035), (0.044, -0.0075), (0.030, -0.0165), (0.014, -0.0262), (0, -0.0278)],
        [(0, -0.0082), (0.024, -0.0086), (0.040, -0.0125), (0.054, -0.0150), (X, -0.0150)],
        [(0, -0.0302), (0.022, -0.0308), (0.034, -0.0335), (0.045, -0.0385), (0.053, -0.0415), (X, -0.0415)],
        r=0.0078,
        k=0.007,
        fil=0.010,
    )
    crown(p, body)
    steerer(p, -0.0285)
    cap_damper(p, d, y1 + 0.0002, r1=0.0114)
    cap_air(p, d, y1 + 0.0002, r1=0.0104)
    return p.done()


# ---------------------------------------------------------------- dj34: kısa bacak, dar ve düz köprü
def dj34_lowers():
    """Kısa bacaklar, önü yivli köprü, ayak başına tek cıvatalı 20 mm dingil kelepçesi."""
    p = Model('dj34.lowers')
    d = J34
    S0, X, Z, U = d.S0, d.X, d.Z, d.U
    leg = column(
        X,
        (-0.0225, S0),
        [(-0.0225, 0.0300), (0.01, 0.0350), (0.06, 0.0385), (0.13, 0.0402), (0.22, 0.0418), (0.27, 0.0430), (S0, 0.0436)],
        [(-0.0225, 0.0300), (0.01, 0.0355), (0.06, 0.0390), (0.13, 0.0408), (0.22, 0.0422), (0.27, 0.0432), (S0, 0.0438)],
        Z,
        2.1,
        0.003,
    )
    collar = turn([(0, S0 - 0.019), (0.0216, S0 - 0.019), (0.0233, S0 - 0.0160), (0.0233, S0 - 0.0012), (0.0223, S0), (0, S0)], (X, 0, Z))
    foot = boot((0, d.rake, 0.0180), (-0.005, Z + 0.003, 0.0158), (0.040, Z + 0.003, 0.0150), 0.0508, 0.0835, 0.0080, 0.012)
    ear = prism(shapely.box(-0.0100, d.rake, 0.0100, d.rake + 0.0215).buffer(-0.004).buffer(0.004), 0.0560, 0.0770, 'x', 0.0040)
    A, P, bk, fr = arch(
        [
            (0.0800, 0.205),
            (0.0815, 0.240),
            (0.0795, 0.272),
            (0.0735, 0.3000),
            (0.0650, 0.3300),
            (0.0560, 0.3560),
            (0.0420, 0.3720),
            (0.0240, 0.3765),
            (0, 0.3770),
        ],
        [
            (0, U),
            (0.0200, U - 0.0004),
            (0.0325, U - 0.0070),
            (0.0400, U - 0.0230),
            (0.0425, 0.305),
            (0.0440, 0.270),
            (0.0480, 0.238),
            (0.0520, 0.205),
        ],
        [(0.205, 0.015), (0.250, 0.0230), (0.278, 0.0350), (0.2984, 0.0425), (0.3150, 0.0450), (0.3770, 0.0440)],
        [(0.205, 0.0330), (0.232, 0.0400), (0.262, 0.0490), (0.295, 0.0580), (0.325, 0.0630), (0.355, 0.0650), (0.3770, 0.0645)],
        0.0060,
        0.0050,
    )
    groove = (
        P.buffer(-0.0070)
        .intersection(shapely.box(-0.3, 0.245, 0.3, 0.5))
        .difference(shapely.box(-0.013, 0.3, 0.013, 0.5))
        .buffer(-0.002)
        .buffer(0.002)
    )
    g = prism(groove, lambda x, y: fr(x, y) - 0.0024, lambda x, y: fr(x, y) + 0.02, 'z', 0.0014)
    back = hollow(P, bk, fr, 0.304, [(0, 0.3, 0, 0.5), (0.024, 0.340, 0.030, 0.400), (0.036, 0.325, 0.075, 0.345)], skin=0.0078)
    mount, holes = brake_mount(d, leg=(0.007, 0.008, 0.0090), up=(0.044, 0.014, 0.0110))
    legs = S.union(S.union(leg, collar, k=0.003), S.union(foot, ear, k=0.004), k=0.010).mirror()
    body = S.union(S.union(legs, S.cut(A, back, g, k=0.0018), k=0.008), mount, k=0.006)
    bx = [(e * 0.0665, d.rake + 0.0150) for e in (1, -1)]
    slit = S.box((0.0672, 0, d.rake + 0.02), (0.03, 0.00115, 0.020)).mirror()
    lowers(
        p,
        d,
        0.0233,
        body,
        S.union(legs, A, mount, k=0.008),
        *bore(d, 0.01008, -0.0210, 0.0104),
        slit,
        *holes,
        *[S.cyl((x, 0.0070, z), (x, 0.03, z), 0.0056) for x, z in bx],
    )
    wiper(p, d)
    axle_ends(p, d, 0.0450, 0.0842)
    foot_nut(p, d, -0.0210, r=0.0076)
    hose_guide(p, d, *HOSE['dj34'])
    for x, z in bx:
        screw(p, (x, 0.0070, z), (0, 1, 0), 0.0049, 0.0048)
    return p.done()


def dj34_crown():
    """CNC taç: düz üst yüz, kollarda üstten açılmış üçgen cepler, keskin küçük pahlar."""
    p = Model('dj34.crown')
    d = J34
    X = d.X
    y0, y1 = -0.0360, -0.0080
    tri = F.soften(shapely.Polygon([(0.0300, 0.0040), (0.0420, 0.0085), (0.0420, 0.0315), (0.0300, 0.0245)]), 0.003).buffer(-0.0006)
    body = single_crown(
        d,
        0.0240,
        y0,
        y1,
        [(0, 0.0280), (0.018, 0.0280), (0.036, 0.0322), (0.054, 0.0400)],
        [(0.055, -0.0040), (0.042, -0.0060), (0.026, -0.0190), (0.012, -0.0272), (0, -0.0280)],
        [(0, -0.0080), (0.026, -0.0082), (0.040, -0.0100), (X, -0.0100)],
        [(0, -0.0318), (0.024, -0.0320), (0.036, -0.0332), (0.046, -0.0348), (X, -0.0350)],
        c=(0.0016, 0.0016),
        k=0.0022,
        fil=0.005,
        cuts=[prism(both(tri), -0.0245, 0.02, 'y', 0.0008)],
    )
    crown(p, body)
    steerer(p, -0.0315)
    cap_damper(p, d, y1 + 0.0002, r1=0.0110, c1='ano')
    cap_air(p, d, y1 + 0.0002, r1=0.0100, c1='anoC')
    return p.done()


# ---------------------------------------------------------------- xc32: giriş düzeyi yaylı çatal
def xc32_lowers():
    """Sade bacaklar, arkası boş ince köprü, uzun kauçuk körük, çabuk sökülen mil."""
    p = Model('xc32.lowers')
    d = X32
    S0, X, Z, U, r = d.S0, d.X, d.Z, d.U, d.r
    leg = column(
        X,
        (-0.0215, S0),
        [(-0.0215, 0.0290), (0.02, 0.0345), (0.08, 0.0375), (0.20, 0.0388), (S0, 0.0400)],
        [(-0.0215, 0.0290), (0.02, 0.0350), (0.08, 0.0378), (0.20, 0.0390), (S0, 0.0400)],
        Z,
        2.0,
        0.003,
    )
    collar = turn([(0, S0 - 0.030), (0.0200, S0 - 0.030), (0.0216, S0 - 0.0270), (0.0216, S0 - 0.0012), (0.0206, S0), (0, S0)], (X, 0, Z))
    foot = boot((0, d.rake, 0.0150), (-0.005, Z + 0.003, 0.0150), (0.040, Z + 0.002, 0.0140), 0.0508, 0.0790, 0.0070, 0.012)
    A, P, bk, fr = arch(
        [(0.0760, 0.262), (0.0775, 0.292), (0.0745, 0.322), (0.0660, 0.350), (0.0530, 0.3740), (0.0360, 0.3865), (0.0180, 0.3905), (0, 0.3915)],
        [(0, U), (0.0160, U - 0.0010), (0.0290, U - 0.0085), (0.0370, U - 0.0260), (0.0410, 0.312), (0.0445, 0.285), (0.0480, 0.262)],
        [(0.262, 0.016), (0.298, 0.0240), (0.320, 0.0340), (0.3324, 0.0400), (0.3480, 0.0420), (0.3915, 0.0415)],
        [(0.262, 0.0300), (0.288, 0.0370), (0.315, 0.0460), (0.340, 0.0530), (0.365, 0.0570), (0.3915, 0.0565)],
        0.0060,
        0.0035,
    )
    back = hollow(
        P, bk, fr, 0.336, [(0, 0.3, 0, 0.5), (0.020, 0.355, 0.026, 0.410), (0.034, 0.338, 0.064, 0.376)], skin=0.0035, wall=0.0034, rib=0.0016
    )
    mount, holes = brake_mount(d, leg=(0.007, 0.006, 0.0085), up=(0.044, 0.012, 0.0105))
    legs = S.union(S.union(leg, collar, k=0.002), foot, k=0.009).mirror()
    body = S.union(S.union(legs, S.cut(A, back, k=0.0010), k=0.007), mount, k=0.005)
    lowers(p, d, 0.0216, body, S.union(legs, A, mount, k=0.008), *bore(d, 0.0056, -0.0200, 0.0098), *holes)
    foot_nut(p, d, -0.0200, knob=0, r=0.0074)
    hose_guide(p, d, *HOSE['xc32'])
    f = lambda q: [(r + a, b) for a, b in q]
    o, w = (X, S0, Z), (0, 1, 0)
    hi = [
        (0.0050, -0.0010),
        (0.0056, 0.0010),
        (0.0056, 0.0028),
        (0.0040, 0.0040),
        (0.0050, 0.0056),
        (0.0036, 0.0072),
        (0.0044, 0.0088),
        (0.0028, 0.0104),
        (0.0032, 0.0120),
        (0.0010, 0.0132),
        (-0.0004, 0.0132),
    ]
    swap(
        p,
        M.lathe(f(hi), o, w, 30, crease=45),
        Low(f([(0.0056, -0.0010), (0.0056, 0.0028), (0.0030, 0.0110), (0.0010, 0.0132), (-0.0004, 0.0132)]), o, w, 14),
        'rubber',
        PLAY,
        True,
    )
    # mil: solda mandal, sağda tırtıklı somun
    ax = (0, 0, d.rake)
    p.add(
        M.lathe(
            [(0.0096, 0.0788), (0.0096, 0.0806), (0.0080, 0.0812), (0.0080, 0.0880), (0.0070, 0.0892), (0, 0.0894)], ax, (1, 0, 0), 24, crease=30
        ),
        'alloy',
    )
    lever_plate(p, d, 0.0835, 0.0044, [(0, 0, 0.0078), (0.020, -0.0070, 0.0062), (0.050, -0.0150, 0.0050)], 'alloy')
    p.add(
        M.lathe(
            [(0.0094, 0.0788), (0.0094, 0.0804), (0.0086, 0.0810), (0.0070, 0.0890), (0.0050, 0.0900), (0.0050, 0.0915), (0, 0.0917)],
            ax,
            (-1, 0, 0),
            24,
            crease=30,
        ),
        'alloy',
    )
    return p.done()


def xc32_crown():
    """Döküm taç: yuvarlak kenarlı, arkası kaburgalı; solda ön yükleme düğmesi, sağda kilit kolu."""
    p = Model('xc32.crown')
    d = X32
    X, Z = d.X, d.Z
    y0, y1 = -0.0440, -0.0100
    q = [
        [(0.0270, -0.030), (0.0360, -0.030), (0.0360, 0.0020), (0.0270, -0.0040)],
        [(0.0385, -0.030), (0.0450, -0.030), (0.0450, 0.0060), (0.0385, 0.0035)],
    ]
    body = single_crown(
        d,
        0.0218,
        y0,
        y1,
        [(0, 0.0262), (0.018, 0.0262), (0.034, 0.0290), (0.051, 0.0345)],
        [(0.052, -0.0045), (0.040, -0.0075), (0.026, -0.0165), (0.012, -0.0258), (0, -0.0268)],
        [(0, -0.0084), (0.024, -0.0088), (0.038, -0.0118), (0.050, -0.0130), (X, -0.0130)],
        [(0, -0.0332), (0.022, -0.0334), (0.034, -0.0350), (0.043, -0.0385), (0.049, -0.0405), (X, -0.0405)],
        base=0.0275,
        r=0.0045,
        k=0.004,
        fil=0.006,
        cuts=[prism(both(F.soften(shapely.Polygon(a), 0.0015)), -0.0296, -0.0150, 'y', 0.0010) for a in q],
    )
    crown(p, body)
    steerer(p, -0.0315)
    o = np.array([X, y1, Z])
    a = np.arange(60) / 60 * 2 * np.pi
    k = 0.0142 - 0.0011 * (np.cos(a * 10) < -0.2)
    swap(p, disc_y(np.stack([np.cos(a), np.sin(a)], 1) * k[:, None], 0.0006, 0.0098, o, 0.0014), peg(o, o + [0, 0.0098, 0], 0.0140, 12), 'plastic')
    p.add(M.lathe([(0.0150, -0.0004), (0.0150, 0.0008), (0.0138, 0.0012)], o, (0, 1, 0), 28), 'ano', HIGH)
    p.add(M.lathe([(0.0060, 0.0099), (0, 0.0100)], o, (0, 1, 0), 16), 'alloy', NEAR)
    o = o * [-1, 1, 1]
    p.add(
        M.lathe(
            [(0.0150, -0.0004), (0.0150, 0.0022), (0.0140, 0.0030), (0.0112, 0.0030), (0.0112, 0.0078), (0.0102, 0.0088), (0, 0.0090)],
            o,
            (0, 1, 0),
            28,
            crease=30,
        ),
        'plastic',
    )
    tab = F.soften(shapely.unary_union([shapely.Point(0, 0).buffer(0.0104), shapely.Point(-0.0040, 0.0170).buffer(0.0036)]).convex_hull, 0.001)
    p.add(disc_y(tab, 0.0040, 0.0072, o, 0.0008), 'anoC', 3)
    return p.done()


# ---------------------------------------------------------------- tablolar
TOP = {'dh40': 0.0330, 'dh38': 0.0320}  # üst tacın üst yüzü (gidon boğazı buna oturur)
HOSE = {  # hortum kelepçesi: y, açı (0 ön, 180 arka), oradaki bacak yarıçapı
    'dh40': (0.205, 212, 0.0242),
    'dh38': (0.200, 215, 0.0232),
    'en38': (0.215, 218, 0.0236),
    'tr36': (0.230, 218, 0.0224),
    'dj34': (0.190, 218, 0.0212),
    'xc32': (0.215, 218, 0.0196),
}
PARTS = {
    'dh40.lowers': dh40_lowers,
    'dh40.crown': dh40_crown,
    'dh40.top': dh40_top,
    'dh38.lowers': dh38_lowers,
    'dh38.crown': dh38_crown,
    'dh38.top': dh38_top,
    'en38.lowers': en38_lowers,
    'en38.crown': en38_crown,
    'tr36.lowers': tr36_lowers,
    'tr36.crown': tr36_crown,
    'dj34.lowers': dj34_lowers,
    'dj34.crown': dj34_crown,
    'xc32.lowers': xc32_lowers,
    'xc32.crown': xc32_crown,
}
SHOW = {'dh40': 'firtina', 'dh38': 'kartal', 'en38': 'poyraz', 'tr36': 'yoruk', 'dj34': 'keci', 'xc32': 'marti'}  # önizlemede ölçüsü alınan bisiklet


def spec():
    """Bisiklet ölçüleri; çatal tablosu bike-spec.js'ten koptuysa uyarır."""
    J = json.load(open(os.path.join(F.ROOT, '.preview/models/spec.json')))
    for id, b in SHOW.items():
        f, d = J[b]['fork'], DIM[id]
        bad = [
            k
            for k, v in (('r', f['r']), ('X', f['legX']), ('Z', f['legZ']), ('rake', f['rake']), ('hub', f['hub']), ('gap', f['gap']))
            if abs(v - d[k]) > 1e-6
        ]
        if bad:
            print(f'UYARI: {id} ölçüleri bike-spec.js ile uyuşmuyor: {bad}')
    return J


def META():
    """Alt bacak çerçevesinde sealTop (ağız), post (kaliper oturma yüzünün dingile uzaklığı), guide (hortumun geçtiği nokta);
    kafa borusu üst ucundan topY (boğazın oturduğu yüz) ve legTop (iç borunun üst ucu)."""
    spec()
    out = {k: {'sealTop': d.S0, 'caliper': CAL, 'post': POST, 'guide': F.vec(hose_at(d, *HOSE[k]))} for k, d in FORK.items()}
    for k, t in TOP.items():
        out[k].update(topY=t, legTop=round(t - 0.0010, 4))
    return out


class Shade(bake.Occluder):
    """Köşe gölgesi: köşede değil, üçgenlerin yüzünde örneklenir ve köşelere en küçük karelerle dağıtılır.
    Seyrek ağda keçenin altında kalan tek köşe bütün bacağı karartmaz; başka parçanın içinde kalan örnekler sayılmaz.
    bake.encode_part düzeyleri sırayla sorar; üçgenler aynı sadeleştirme yinelenerek bulunur."""

    def __init__(s, part, parts, scale):
        super().__init__(parts)
        s.N = np.vstack([p.arrays()[1] for p in parts])
        s.part, s.scale, s.L = part, scale, 0

    def level(s):
        """Sıradaki dolu düzeyin ağı; köşe sırası encode_part ile aynıdır."""
        if s.L == 0:
            v, n, t, m, k = s.part.arrays()
            v, n, m, k, t = bake.weld_verts(v, n, m, k, t)
            s.m = v, n, bake.orient(v, n, t), k
        v, n, t, k = s.m
        for L in range(s.L, 4):
            e, w = bake.LEVELS[L]
            r = bake.simplify(v, n, t[bake.kept(k, L)[t[:, 0]]], e * s.scale, w * s.scale)
            if len(r):
                s.L = L + 1
                u, i = np.unique(r, return_inverse=True)
                return v[u], n[u], i.reshape(-1, 3)

    def cast(s, p, n, rays, reach, seed):
        """-> (açıklık, arka yüze çarpan ışın oranı; 0.35'ten çoğu nokta bir katının içinde demektir)"""
        g = np.random.default_rng(seed)
        o, acc, back = p + n * 6e-4, np.zeros(len(p)), np.zeros(len(p))
        A = s.V[s.T[:, 0]]
        G = np.cross(s.V[s.T[:, 1]] - A, s.V[s.T[:, 2]] - A)
        for _ in range(rays):
            d = M.unit(n + M.unit(g.normal(size=p.shape)) * 0.985)
            h = s.I.intersects_first(o, d)
            m = h >= 0
            q = h[m]
            e = (d[m] * G[q]).sum(1)
            r = ((A[q] - o[m]) * G[q]).sum(1) / np.where(np.abs(e) < 1e-18, 1e-18, e)
            acc[m] += np.clip(1 - r / reach, 0, 1) ** 0.7
            back[m] += (d[m] * s.N[s.T[q]].sum(1)).sum(1) > 0
        return 1 - acc / rays, back / rays

    def ao(s, p, n, rays=72, reach=0.16, seed=3):
        v, vn, t = s.level()
        assert len(v) == len(p) and np.abs(v - p).max() < 1e-9
        area = np.linalg.norm(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]), axis=1) / 2
        k = np.clip(np.ceil(area / 0.003**2), 1, 30).astype(int)
        f = np.repeat(np.arange(len(t)), k)
        i = np.arange(len(f)) - np.repeat(np.cumsum(k) - k, k) + 0.5
        a, b = i * 0.7548777 % 1, i * 0.5698403 % 1  # üçgene düzgün yayılan dizi
        a, b = np.where(a + b > 1, 1 - a, a), np.where(a + b > 1, 1 - b, b)
        a[k[f] == 1] = b[k[f] == 1] = 1 / 3
        w = np.stack([1 - a - b, a, b], 1)
        q, m = (v[t[f]] * w[..., None]).sum(1), M.unit((vn[t[f]] * w[..., None]).sum(1))
        val, back = s.cast(q, m, rays * 2 // 3, reach, seed)
        for up in (0.0015, 0.0030, 0.0048):  # sade ağ yer yer gerçek yüzeyin altından geçer: dışarı çıkana dek kaldırılır
            j = np.nonzero(back > 0.35)[0]
            if len(j):
                val[j], back[j] = s.cast(q[j] + m[j] * up, m[j], rays // 2, reach, seed)
        g = np.where(back > 0.35, 0, area[f] / k[f])
        N = len(v)
        B = sparse.csr_matrix((w.ravel(), (np.repeat(np.arange(len(f)), 3), t[f].ravel())), shape=(len(f), N))
        E = np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
        J = sparse.csr_matrix((np.ones(2 * len(E)), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(N, N))
        J.data[:] = 1
        z = cKDTree(v).query_pairs(3e-5, output_type='ndarray')  # kaynaşmamış ama üst üste duran köşeler aynı değeri alır
        z = z[(vn[z[:, 0]] * vn[z[:, 1]]).sum(1) > 0.9]
        J = J + sparse.csr_matrix((np.full(2 * len(z), 1e4), (np.r_[z[:, 0], z[:, 1]], np.r_[z[:, 1], z[:, 0]])), shape=(N, N))
        d, u = B.T @ g, area.sum() / N
        # örneğe uyum + kendi çevresinin ortalaması + komşuyla yumuşaklık; hiç görünmeyen parçada köşenin kendi değeri
        Q = B.T @ sparse.diags(g) @ B + sparse.diags(d * 0.1 + u * 1e-5) + (sparse.diags(np.asarray(J.sum(1)).ravel()) - J) * (u * 0.004)
        y = B.T @ (g * val) * 1.1 + u * 1e-5 * super().ao(p, n, rays // 2, reach, seed)
        return np.clip(spsolve(Q.tocsc(), y), 0, 1)


def OCCLUDERS(P):
    """Gölge: her parça kendi çerçevesinde, iç borular ve kafa borusuyla birlikte (öbür parçalar bu çerçevede yerinde durmaz)."""
    out = {}
    for n, p in P.items():
        id, part = n.split('.')
        d = FORK[id]
        q = M.Part()
        ys = {'lowers': (d.S0 - 0.02, d.S0 + 0.10), 'crown': (-0.12, -0.012), 'top': (-0.08, 0.030)}[part]
        q.both(M.rod((d.X, ys[0], d.Z), (d.X, ys[1], d.Z), d.r - 0.0002, seg=24), 'stanchion')
        if part != 'lowers':
            y = (0.0002, 0.09) if part == 'crown' else (-0.09, 0.0076)
            q.add(M.rod((0, y[0], 0), (0, y[1], 0), 0.0265, seg=24), 'paint')
        out[n] = Shade(p, [p, q], p.opt['scale'])
    return out


def ready(part, L, scale=1.0):
    """bake.level'in önizlemedeki karşılığı: düzeyler hazır olduğundan ikinci kez sadeleştirmez, yalnız seçer."""
    v, n, t, m, k = part.arrays()
    u, i = np.unique(t[bake.kept(k, L)[t[:, 0]]], return_inverse=True)
    return v[u], n[u], i.reshape(-1, 3), m[u]


def shown(o):
    """Düzeysiz önizlemede yalnız vitrin ağı görünür; --level N'de seçimi bake.level yapar."""
    bake.level = ready
    if '--level' in sys.argv:
        return o
    q = M.Part(o.name)
    v, n, t, m = ready(o, 0)
    q.add((v, n, t), m)
    return q


def SCENE(P):
    """Yan yana dizilmiş çatallar: parçalar gerçek yerlerinde, iç borular çizilmiş."""
    J = spec()
    ids = list(dict.fromkeys(n.split('.')[0] for n in P))
    out = []
    for i, id in enumerate(ids):
        d, j = FORK[id], J[SHOW[id]]
        x = (i - (len(ids) - 1) / 2) * -0.34
        y = {'lowers': 0, 'crown': j['a2c'], 'top': j['a2c'] + j['head']}
        q = M.Part()
        for n, p in P.items():
            if n.startswith(id + '.'):
                q.merge(shown(p), None, (x, y[n.split('.')[1]], 0))
        t = M.Part()
        t.both(M.rod((d.X, d.S0 - 0.05, d.Z), (d.X, y['top'] + TOP[id] - 0.001 if id in TOP else y['crown'] - 0.012, d.Z), d.r, seg=48), 'stanchion')
        q.merge(t, None, (x, 0, 0))
        out.append(q)
    return out


GROUND = None
VIEWS = {
    'on': ((0.75, 0.85, 3.0), (0, 0.36, 0.03), 38),
    'arka': ((-0.9, 0.80, -2.9), (0, 0.36, 0.03), 38),
    'taclar': ((0.5, 1.10, 1.5), (0, 0.56, 0.03), 46),
    'alt': ((0.6, -0.55, 2.6), (0, 0.33, 0.03), 40),
}
