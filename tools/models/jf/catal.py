"""Çatal takımı: döküm magnezyum alt bacak, köprü, taç, keçe, düğme ve dingil araçları. Marka modülleri (parts/forks_*.py) gövdelerini bunlarla kurar.
Çerçeve: x sol, y direksiyon ekseni boyunca yukarı, z ileri. Alt bacakta y=0 dingil hizası; taçta kafa borusunun alt ucu, üst taçta üst ucu.
Alt bacak ağzı tam sıkışmada taç yuvasının altına `PAY` kadar kala durur; köprü lastiğin `R + 14 mm` üstünden geçer ve o anda tacın önündedir."""

import json, os, sys
import numpy as np
import shapely
from numba import njit
from scipy import sparse
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
from . import bake, pak, sdf as S, mesh as M, frame as F, view

# Çatal paketlerinin duyarlığı: 0.08 mm konum, 9 bit normal (dosyanın başlığına yazılır; çatal 90 KB'a sığsın)
pak.STEP[:], pak.NB[:] = [8e-5, 1.4e-4, 2.6e-4, 5e-4], [9, 9, 8, 8]

# Yalnız çatal ve amortisör paketlerinde bulunan malzemeler: alt bacağın baskı taşımayan yüzleri, köprüye oturan plaka, üst kapak, iki düğme rengi, amortisör mili ve onun iki düğmesi
EK = {'leg': ('#1c1d20', 0.4, 0.05, 1), 'plate': ('#4a4d51', 0.42, 0.25, 0), 'cap': ('#1a1b1e', 0.34, 0.75, 0), 'knob': ('#c08a34', 0.3, 0.9, 0), 'knobB': ('#c9352b', 0.3, 0.9, 0), 'shaft': ('#b98a3a', 0.16, 1, 0), 'dial': ('#2f6fd0', 0.3, 0.9, 0), 'dialB': ('#c9352b', 0.3, 0.9, 0)}
for _m in EK:
    if _m not in M.MATS:
        M.MID[_m] = len(M.MATS)
        M.MATS.append(_m)
view.LOOK.update(EK)

# Gövdelerin ölçüleri; src/models/fork-kit.js FORKS ile aynıdır (paketin meta'sına yazılır, tests/parca-takma.test.mjs karşılaştırır).
# r: iç boru yarıçapı, X/Z: bacağın yanal yeri ve direksiyon ekseninden ileri konumu, rake: dingil, hub: göbek yarı genişliği, gap: dipte lastikle taç arası,
# R: gövdenin çizildiği teker, low: taçtaki boru yuvasının alt ucu (taç çerçevesi), cal: ön kaliperin dingilden açısı (+z'den +y'ye)
DIM = {
    'rox40': dict(r=0.020, X=0.0750, Z=0.020, rake=0.052, hub=0.055, gap=0.022, R=0.374, low=-0.0060, cal=2.60),
    'rox38': dict(r=0.019, X=0.0725, Z=0.012, rake=0.046, hub=0.055, gap=0.030, R=0.374, low=-0.0780, cal=2.65, yon=(-60, 172)),
    'rox36': dict(r=0.018, X=0.0700, Z=0.012, rake=0.046, hub=0.055, gap=0.030, R=0.374, low=-0.0755, cal=2.65, yon=(-60, 172)),
    'rox34': dict(r=0.017, X=0.0680, Z=0.012, rake=0.046, hub=0.055, gap=0.030, R=0.374, low=-0.0780, cal=2.65, yon=(-60, 172)),
    'rox36dj': dict(r=0.018, X=0.0700, Z=0.0120, rake=0.044, hub=0.055, gap=0.034, R=0.338, low=-0.0735, cal=2.58, yon=(-60, 172)),
    'baxxer': dict(r=0.019, X=0.0755, Z=0.022, rake=0.050, hub=0.055, gap=0.022, R=0.374, low=-0.0060, cal=2.56),
    'baxxer_dar': dict(r=0.019, X=0.0755, Z=0.022, rake=0.050, hub=0.055, gap=0.022, R=0.374, low=-0.0060, cal=2.56),
    'zek': dict(r=0.019, X=0.0725, Z=0.010, rake=0.044, hub=0.055, gap=0.030, R=0.374, low=-0.0700, cal=2.65, yon=(-125, 118)),
    'lyrix': dict(r=0.0175, X=0.0720, Z=0.010, rake=0.044, hub=0.055, gap=0.030, R=0.374, low=-0.0700, cal=2.65),
    'spike': dict(r=0.0175, X=0.0715, Z=0.010, rake=0.044, hub=0.055, gap=0.030, R=0.374, low=-0.0720, cal=2.65),
    'spikedj': dict(r=0.0175, X=0.0680, Z=0.0100, rake=0.044, hub=0.050, gap=0.034, R=0.338, low=-0.0700, cal=2.60),
    'altin35': dict(r=0.0175, X=0.0685, Z=0.0100, rake=0.044, hub=0.055, gap=0.030, R=0.374, low=-0.0560, cal=2.60),
    'bombard58': dict(r=0.020, X=0.0760, Z=0.022, rake=0.050, hub=0.055, gap=0.022, R=0.374, low=-0.0060, cal=2.56),
    'z1': dict(r=0.018, X=0.0695, Z=0.0120, rake=0.044, hub=0.055, gap=0.030, R=0.374, low=-0.0735, cal=2.65),
    'bombarddj': dict(r=0.018, X=0.0655, Z=0.0120, rake=0.044, hub=0.050, gap=0.034, R=0.338, low=-0.0660, cal=2.58),
    'eldorado': dict(r=0.0185, X=0.0750, Z=0.022, rake=0.050, hub=0.055, gap=0.022, R=0.374, low=-0.0060, cal=2.74),
    'mezzo': dict(r=0.0185, X=0.0695, Z=0.0120, rake=0.044, hub=0.055, gap=0.030, R=0.374, low=-0.0732, cal=2.65),
    'carnival': dict(r=0.017, X=0.0640, Z=0.0120, rake=0.044, hub=0.050, gap=0.034, R=0.338, low=-0.0600, cal=2.58),
    'sunrise34': dict(r=0.017, X=0.0670, Z=0.0120, rake=0.044, hub=0.055, gap=0.030, R=0.374, low=-0.0640, cal=2.65),
    'durolite': dict(r=0.019, X=0.0705, Z=0.0120, rake=0.044, hub=0.055, gap=0.030, R=0.374, low=-0.0735, cal=2.65),
}
POST = 0.0815  # kulak oturma yüzünün dingile uzaklığı (203 mm disk)
WIPER, PAY = 0.0066, 0.0015  # keçe boyu, tam sıkışmada taçla arada kalan boşluk
_K = float(os.environ.get('TASLAK', 1))  # taslakta örnekleme adımı büyür
H = {'lowers': 0.0012 * _K, 'crown': 0.0009 * _K}  # örnekleme adımı


class Dim:
    """Bir çatalın ölçüleri; türetilenler: S0 ağız yüksekliği, U köprü altı."""

    def __init__(s, id, **k):
        s.__dict__.update(dict(wiper=WIPER, cal=2.39, yon=(-34, 172)), **DIM[id])
        s.__dict__.update(k)
        s.id = id
        s.S0 = round(s.R + s.gap + s.low - s.wiper - PAY, 4)
        s.U = s.R + 0.014
        s.u, s.t = np.array([0, np.sin(s.cal), np.cos(s.cal)]), np.array([0, np.cos(s.cal), -np.sin(s.cal)])  # kaliper yönü ve teğeti
        s.cx = F.rotor_x(s.hub) + F.POST_X  # kaliper kulaklarının yanal yeri

    def at(s, y, ang, R, e=1):
        """Bacağın çevresindeki nokta: ang 0 ön, 90 dış, 180 arka."""
        a = np.radians(ang)
        return np.array([e * (s.X + np.sin(a) * R), y, s.Z + np.cos(a) * R])

    def post(s, e, k=0.0):
        return np.array([s.cx, 0, s.rake]) + s.u * (POST - k) + s.t * 0.037 * e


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
LOD = {}


@njit(fastmath=True)
def _harden(o, at, G, A, n0, ca, cn, N):
    """Aynı noktada buluşan köşelerin normalleri; o: noktaya göre sıralı köşeler, at: noktaları."""
    i, m = 0, len(o)
    while i < m:
        j = i
        while j < m and at[o[j]] == at[o[i]]:
            j += 1
        for a in range(i, j):
            c = o[a]
            x = y = z = 1e-15
            if cn < 1 and n0[c, 0] * G[c, 0] + n0[c, 1] * G[c, 1] + n0[c, 2] * G[c, 2] > cn:
                x, y, z = n0[c]
            else:
                for b in range(i, j):
                    e = o[b]
                    if G[c, 0] * G[e, 0] + G[c, 1] * G[e, 1] + G[c, 2] * G[e, 2] > ca:
                        x += G[e, 0] * A[e]
                        y += G[e, 1] * A[e]
                        z += G[e, 2] * A[e]
            l = (x * x + y * y + z * z) ** 0.5
            N[c, 0], N[c, 1], N[c, 2] = x / l, y / l, z / l
        done = np.zeros(j - i, np.bool_)
        for _ in range(j - i):  # birbirine çok yakın olanlar tek normal paylaşır: köşe sayısı şişmesin
            big, k = -1.0, -1
            for a in range(i, j):
                if not done[a - i] and A[o[a]] > big:
                    big, k = A[o[a]], a
            if k < 0:
                break
            c = o[k]
            for a in range(i, j):
                e = o[a]
                if not done[a - i] and N[c, 0] * N[e, 0] + N[c, 1] * N[e, 1] + N[c, 2] * N[e, 2] > 0.90:
                    N[e, 0], N[e, 1], N[e, 2] = N[c, 0], N[c, 1], N[c, 2]
                    done[a - i] = True
        i = j


def harden(v, n, t, angle, near=0.0):
    """Normalleri yüz alanıyla ağırlıklı yeniler: düz işlenmiş yüz düz, pah keskin parlar. angle: bundan dik komşu yüz sayılmaz;
    near: özgün normal yüze bu kadar yakınsa (yumuşak yüzey) olduğu gibi kalır. Pahlı kenarda geniş açı: alan ağırlığı düz yüzü düz tutar, köşe ikiye bölünmez. -> köşeleri ayrılmış ağ, özgün köşe numaraları"""
    G = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    A = np.linalg.norm(G, axis=1)
    G = G / np.maximum(A, 1e-15)[:, None]
    c, f = t.reshape(-1), np.repeat(np.arange(len(t)), 3)
    _, at = np.unique(np.round(v * 1e5).astype(np.int64), axis=0, return_inverse=True)
    at = at.reshape(-1)[c]
    N = np.zeros((len(c), 3))
    _harden(np.argsort(at, kind='stable'), at, G[f], A[f], np.ascontiguousarray(n[c], np.float64), np.cos(np.radians(angle)), np.cos(np.radians(near)) if near else 2.0, N)
    return v[c], N, np.arange(len(c)).reshape(-1, 3), c


class Model(M.Part):
    """Dört düzeyin ağını kendi kuran parça: her düzey kendi eşiğiyle sadeleşir, SDF gövdelerinin normalleri sonra yenilenir.
    Özgün normaller bırakılsa uzakta pahın eğik normali düz yüze yayılır, frezelenmiş parça erimiş görünür."""

    near = (24, 0, 0, 0)  # düzey başına: özgün normali yüze bu kadar (derece) yakın olan köşe olduğu gibi kalır (0: hepsi yenilenir)

    def __init__(s, name, lod=(2.6, 2.0, 1.75, 1.15)):
        super().__init__(name)
        s.lod, s.bodies, s.print = LOD.get(name.split('.')[0], lod), [], None

    def cast(s, mesh, mat, keep=0, crease=(56, 50, 44, 45)):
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
                    *x, q = harden(*x, s.bodies[i - 1][2][L], s.near[L])
                    u = u[q]
                for q, a in s.stamp(x, m[u]):
                    out.add(q, a, keep)
        return out

    def stamp(s, x, m):
        """'lowers' ağını ikiye ayırır: baskının düştüğü dış yüz 'lowers' kalır, gerisi 'leg' olur (aynı boya, baskısız; atlasta dikiş kalmaz)."""
        v, n, t = x
        if s.print is None or not (m == M.MID['lowers']).any():
            return [(x, m)]
        d, R = s.print
        a, b = np.abs(v[:, 0]) - d.X, v[:, 2] - d.Z
        q = np.degrees(np.arctan2(a, b))
        f = ((q > d.yon[0]) & (q < d.yon[1]) & (np.hypot(a, b) < 1.7 * R))[t].all(1) & (m[t[:, 0]] == M.MID['lowers'])
        out = []
        for g, k in ((f, m), (~f, np.where(m == M.MID['lowers'], M.MID['leg'], m))):
            if g.any():
                u, j = np.unique(t[g], return_inverse=True)
                out.append(((v[u], n[u], j.reshape(-1, 3)), k[u]))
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


# ---------------------------------------------------------------- köprü ve kollar
@njit(fastmath=True)
def _loft(q, C, X, Y, ca, sa, fc, k, t0, c0, t1, c1, out):
    n, nf = len(C), len(ca)
    for i in range(len(q)):
        x, y, z = q[i]
        best, j = 1e18, 0
        for a in range(0, n, 3):
            e = (x - C[a, 0]) ** 2 + (y - C[a, 1]) ** 2 + (z - C[a, 2]) ** 2
            if e < best:
                best, j = e, a
        best, b, t = 1e18, 0, 0.0
        for a in range(max(0, j - 3), min(n - 1, j + 3)):
            dx, dy, dz = C[a + 1, 0] - C[a, 0], C[a + 1, 1] - C[a, 1], C[a + 1, 2] - C[a, 2]
            u = ((x - C[a, 0]) * dx + (y - C[a, 1]) * dy + (z - C[a, 2]) * dz) / (dx * dx + dy * dy + dz * dz)
            u = min(max(u, 0.0), 1.0)
            e = (x - C[a, 0] - u * dx) ** 2 + (y - C[a, 1] - u * dy) ** 2 + (z - C[a, 2] - u * dz) ** 2
            if e < best:
                best, b, t = e, a, u
        w = 1 - t
        rx, ry, rz = x - C[b, 0] * w - C[b + 1, 0] * t, y - C[b, 1] * w - C[b + 1, 1] * t, z - C[b, 2] * w - C[b + 1, 2] * t
        u = rx * (X[b, 0] * w + X[b + 1, 0] * t) + ry * (X[b, 1] * w + X[b + 1, 1] * t) + rz * (X[b, 2] * w + X[b + 1, 2] * t)
        v = rx * (Y[b, 0] * w + Y[b + 1, 0] * t) + ry * (Y[b, 1] * w + Y[b + 1, 1] * t) + rz * (Y[b, 2] * w + Y[b + 1, 2] * t)
        m1, m2 = -1e9, -1e9
        for f in range(nf):
            e = u * ca[f] + v * sa[f] - fc[f, b] * w - fc[f, b + 1] * t
            if e > m1:
                m1, m2 = e, m1
            elif e > m2:
                m2 = e
        h = max(k - (m1 - m2), 0.0) / k
        d = m1 + h * h * h * k / 6
        d = max(d, -(x * t0[0] + y * t0[1] + z * t0[2] - c0), x * t1[0] + y * t1[1] + z * t1[2] - c1)
        out[i] = d


class Loft(S.S):
    """Yol boyunca kayan yarım düzlemlerin kesişimi: yüzleri düz, köşeleri belirli gövde (köprü, kol, dirsek).
    faces: [(açı, uzaklık)]; açı 0 `up` yönü (köprüde ön), 90 yolun dış yanı, 180 arka, -90 iç; uzaklık sayı ya da [(t, değer)].
    half: yol soldan başlar, son noktası x=0'dadır; sağ yarı aynasıdır (t yarım yol boyunca 0..1). k: köşe yumuşaklığı."""

    def __init__(s, pts, faces, k=0.004, up=(0, 0, 1), n=90, half=True):
        P = np.asarray(pts, float)
        if half:
            P = np.vstack([P, P[-2::-1] * [-1, 1, 1]])
        N = 2 * n - 1 if half else n
        C = S.curve(P, N)
        T = np.gradient(C, axis=0)
        T /= np.linalg.norm(T, axis=1)[:, None]
        X = np.tile(np.asarray(up, float), (N, 1))
        X -= (X * T).sum(1)[:, None] * T
        X /= np.linalg.norm(X, axis=1)[:, None]
        Y = np.cross(T, X)
        spread = lambda v: np.r_[S.spread(v, n), S.spread(v, n)[-2::-1]] if half else S.spread(v, n)
        fc = np.stack([spread(c) for _, c in faces])
        e = n + 4 if half else N
        s.half, s.faces, s.k, s.pts, s.up, s.n = half, faces, k, pts, up, n
        s.C, s.T, s.X, s.Y = C[:e], T[:e], X[:e], Y[:e]
        a = np.radians([q[0] for q in faces])
        ca, sa, fc = np.cos(a), np.sin(a), np.ascontiguousarray(fc[:, :e])
        C, X, Y = (np.ascontiguousarray(q) for q in (s.C, s.X, s.Y))
        t0, t1 = T[0], (np.zeros(3) if half else T[-1])
        big = min(fc.max(), 0.06) * 1.45

        def fn(p):
            q = np.ascontiguousarray(np.column_stack([np.abs(p[:, 0]), p[:, 1:]]) if half else p, np.float64)
            out = np.empty(len(q))
            _loft(q, C, X, Y, ca, sa, fc, k, t0, float(t0 @ C[0]), t1, 1.0 if half else float(t1 @ C[-1]), out)
            return out

        lo, hi = S._box_of(C, big)
        if half:
            lo[0], hi[0] = -hi[0], hi[0]
        super().__init__(fn, lo, hi)

    def inner(s, side, front, back=-0.03, k=0.0025):
        """Aynı yolun içine oturan boşaltma takımı: side yan duvar, front ön yüz kalınlığı; arkaya taşar."""
        f = []
        for a, c in s.faces:
            g = np.cos(np.radians(a))
            f.append((a, _less(c, front if g > 0.2 else back if g < -0.2 else side)))
        return Loft(s.pts, f, k, s.up, s.n, s.half)


def _less(c, w):
    return c - w if np.isscalar(c) else [(t, v - w) for t, v in c]


def truss(tool, lines, w=0.0024, lo=-1.0, r=0.0016):
    """Boşaltma takımında kaburga bırakır: lines önden görünüşte [(x0, y0, x1, y1)] (aynalanır); lo altı dolu kalır."""
    L = np.asarray(lines, float).reshape(-1, 4)

    def fn(p):
        x, y = np.abs(p[:, 0]), p[:, 1]
        d = y - lo
        for a, b, c, e in L:
            u, v = c - a, e - b
            t = np.clip(((x - a) * u + (y - b) * v) / (u * u + v * v), 0, 1)
            d = np.minimum(d, np.hypot(x - a - t * u, y - b - t * v) - w / 2)
        return d

    return S.cut(tool, S.S(fn, tool.lo - 0.01, tool.hi + 0.01), k=r)


# ---------------------------------------------------------------- düğmeler ve kapaklar
UP = np.array([[0, 1, 0], [1, 0, 0], [0, 0, 1]], float)  # plate(): kalınlık +y


def disc_y(poly, y0, y1, o, bevel=0.0005):
    return M.plate(poly, y0, y1, bevel=bevel, R=UP.T, o=o, crease=50, res=0.0002)


def knurl(r, n=24, depth=0.0006):
    """Tırtıklı düğme çevresi (levha çokgeni): diş başına iki köşe, testere değil dalga."""
    a = np.arange(n * 2) / (n * 2) * 2 * np.pi
    q = np.where(np.arange(n * 2) % 2, r, r - depth)
    return np.stack([np.cos(a) * q, np.sin(a) * q], 1)


def dial(p, o, y0, y1, r, mat, n=24, depth=0.0007, far=FAR, seg=12):
    """Tırtıklı ayar düğmesi; y1 görünen yüz (aşağı bakan düğmede y1 < y0)."""
    o = np.asarray(o, float)
    lo = peg(o + [0, y0, 0], o + [0, y1, 0], r - depth * 0.2, seg, closed=True)
    swap(p, disc_y(knurl(r, n, depth), min(y0, y1), max(y0, y1), o, 0.0006), lo, mat, far)


def cap_damper(p, d, y, x=-1, c0='cap', c1='knob', r1=0.0126):
    """Amortisör bacağının üst kapağı: çentikli somun, dış halka (hızlı sıkışma) ve iç düğme (yavaş sıkışma)."""
    o = np.array([x * d.X, y, d.Z])
    r = d.r
    a = np.arange(64) / 64 * 2 * np.pi
    n = np.where(np.arange(64) % 8 < 2, r - 0.0022, r - 0.0002)
    swap(p, disc_y(np.stack([np.cos(a) * n, np.sin(a) * n], 1), -0.0006, 0.0024, o), peg(o - [0, 0.0006, 0], o + [0, 0.0024, 0], r - 0.0004, 12), c0)
    dial(p, o, 0.0022, 0.0064, r1, c1, 22, seg=11)
    dial(p, o, 0.0062, 0.0094, r1 * 0.66, c0, 14, 0.0006, PLAY, 8)
    screw(p, o + [0, 0.0093, 0], (0, 1, 0), 0.0036, 0.0003, 'flat', far=None, hexr=0.0016)


def cap_air(p, d, y, x=1, c0='cap', c1='cap', r1=0.0112):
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
def brake_mount(d, r=0.0081, leg=(0.010, 0.016, 0.0100), up=(0.050, 0.024, 0.012), win=0.0116, soft=0.004, k=0.005, split=False):
    """Sol bacağın arkasındaki 203 mm'lik kulaklar: iki silindirik ayak ve bacağa inen gergi levhası. split: levha yok, her ayak kendi boyunda bacaktan yatay çıkar (leg ve up'ın ilk sayısı ayağa göre kayma). -> (katı, delik takımları)"""
    deep = 0.0105 if split else 0.024
    a, b = d.post(1, deep - 0.007), d.post(-1, deep - 0.007)
    c = np.array([[0, *leg[:2]], [0, *up[:2]]]) + (np.array([[0, a[1], 0], [0, b[1], 0]]) if split else 0)
    x = d.cx
    arms = [[(a, 0.0086), (c[0], leg[2])], [(b, 0.0086), (c[1], up[2])], [(c[0], leg[2]), (c[1], up[2])], [(a, 0.0060), (b, 0.0060)]]
    if split:
        arms, win = [[(a, 0.0074), (c[0], leg[2])], [(b, 0.0074), (c[1], up[2])]], 0
    q = shapely.unary_union([F.hull2(q) for q in arms])
    q = q if split else shapely.Polygon(F.soften(q, soft).exterior)
    if win:
        q = q.difference(q.buffer(-win).intersection(shapely.box(-1, -1, 1, d.Z - 0.010)).buffer(-0.001).buffer(0.004))  # hafifletme penceresi
    web = prism(q, x - r + 0.0012, d.X - 0.006, 'x', 0.0024)
    feet = [S.cyl(d.post(e, deep), d.post(e), r, round_=0.0009) for e in (1, -1)]
    flat = S.box((x - 0.0070 + 0.05, 0.05, 0), (0.05, 0.2, 0.2))  # diske bakan yan düz: dönen perçinlere 1.3 mm kalır
    return S.inter(S.union(web, *feet, k=k), flat, k=0.0008), [S.cyl(d.post(e, 0.014), d.post(e, -0.01), 0.0026) for e in (1, -1)]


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


def foot_nut(p, d, y, knob=-1, r=0.0088, mat='knobB'):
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


def lowers(p, d, rim, body, far, *cuts, k=0.0006, leg=0.0255):
    """Son kesimler ve ağ. leg: baskının yattığı bacak yarıçapı. far: en uzak düzeydeki cepsiz, deliksiz biçim (boş köprü sadeleşirken yırtılıyor).
    rim: ağız bileziğinin yarıçapı; keçenin altındaki ince pah vitrinde tornalı halkayla düzgün döner."""
    p.print = d, leg
    p.cast(M.solid(S.cut(body, *cuts, k=k), H['lowers']), 'lowers', 3, (50, 50, 56, 56))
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




# ---------------------------------------------------------------- modül bağlantısı
def wire(parts, bodies):
    """Marka modülünün build.py'ye verdikleri. bodies: gövde -> dict(d: Dim, bike: önizlemede ölçüsü alınan bisiklet, hose: (y, açı, bacak yarıçapı),
    top: üst tacın üst yüzü, leg: iç borunun üst ucu (çift taçta üst taç, tekte taç çerçevesi)). -> META, OCCLUDERS, SCENE"""

    def sizes():
        return json.load(open(os.path.join(F.ROOT, '.preview/models/spec.json')))

    def META():
        """Alt bacak çerçevesinde sealTop (ağız), caliper (açı), post (kaliper oturma yüzünün dingile uzaklığı), guide (hortumun geçtiği nokta);
        topY: boğazın oturduğu yüz, legTop: iç borunun üst ucu, dim: gövdenin ölçüleri (fork-kit.js ile karşılaştırılır)."""
        out = {}
        for id, b in bodies.items():
            d = b['d']
            q = out[id] = {'sealTop': d.S0, 'caliper': d.cal, 'post': POST, 'low': d.low, 'legTop': b['leg'], 'leg': b.get('print', 0.0255), 'dim': [d.r, d.X, d.Z, d.rake, d.hub, d.gap, d.R]}
            if 'hose' in b:
                q['guide'] = F.vec(hose_at(d, *b['hose']))
            if 'top' in b:
                q['topY'] = b['top']
            q.update(b.get('meta', {}))
        return out

    def OCCLUDERS(P):
        """Gölge: her parça kendi çerçevesinde, iç borular ve kafa borusuyla birlikte (öbür parçalar bu çerçevede yerinde durmaz)."""
        out = {}
        for n, p in P.items():
            id, part = n.split('.')
            d = bodies[id]['d']
            q = M.Part()
            ys = {'lowers': (d.S0 - 0.02, d.S0 + 0.10), 'crown': (-0.12, -0.012), 'top': (-0.08, 0.030)}[part.replace('yazi', 'lowers')]
            q.both(M.rod((d.X, ys[0], d.Z), (d.X, ys[1], d.Z), d.r - 0.0002, seg=24), 'stanchion')
            if part in ('crown', 'top'):
                y = (0.0002, 0.09) if part == 'crown' else (-0.09, 0.0076)
                q.add(M.rod((0, y[0], 0), (0, y[1], 0), 0.0265, seg=24), 'paint')
            out[n] = Shade(p, [p, q], p.opt['scale'])
        return out

    def SCENE(P):
        """Yan yana dizilmiş çatallar: parçalar gerçek yerlerinde, iç borular çizilmiş."""
        J = sizes()
        ids = list(dict.fromkeys(n.split('.')[0] for n in P))
        out = []
        for i, id in enumerate(ids):
            b = bodies[id]
            d, j = b['d'], J[b['bike']]
            x = (i - (len(ids) - 1) / 2) * -0.34
            y = {'lowers': 0, 'yazi': 0, 'crown': j['a2c'], 'top': j['a2c'] + j['head']}
            q = M.Part()
            for n, p in P.items():
                if n.startswith(id + '.'):
                    q.merge(shown(p), None, (x, y[n.split('.')[1]], 0))
            t = M.Part()
            t.both(M.rod((d.X, d.S0 - 0.05, d.Z), (d.X, (y['top'] if 'top' in b else y['crown']) + b['leg'], d.Z), d.r, seg=48), 'stanchion')
            q.merge(t, None, (x, 0, 0))
            out.append(q)
        return out

    return META, OCCLUDERS, SCENE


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


VIEWS = {
    'on': ((0.75, 0.85, 3.0), (0, 0.36, 0.03), 38),
    'arka': ((-0.9, 0.80, -2.9), (0, 0.36, 0.03), 38),
    'taclar': ((0.5, 1.10, 1.5), (0, 0.56, 0.03), 46),
    'alt': ((0.6, -0.55, 2.6), (0, 0.33, 0.03), 40),
}
