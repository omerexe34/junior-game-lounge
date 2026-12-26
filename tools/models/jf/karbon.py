"""Karbon kadro araçları: kalıp boru, yüzeyi izleyen kaplama, kablo kapağı, bilezikler, ağı bölme ve süpürme işleri."""
import numpy as np
import shapely
from scipy.spatial import cKDTree
from . import bake, frame as F, mesh as M, sdf as S
from .frame import X


class Shell(S.Tube):
    """Kalıp karbon boru. Üst (−Y) ve alt (+Y) yarının yüksekliği ve üssü ayrıdır; `facets` yol boyunca açılıp kaybolan
    düz yüzeylerdir, karakter çizgileri onların kenarlarında doğar.
    facets: [(açı°, uzaklık, k)]: açı 0 yan (+x), 90 alt (+Y), −90 üst; uzaklık merkezden (m), k kenar yumuşaklığı.
    Ölçüler sayı ya da [(t, değer)] olabilir. sym: kesit x'te simetrik (yüzeyler iki yana birden uygulanır)."""

    def __init__(self, points, w, top, bot=None, et=2.5, eb=None, facets=(), n=96, sym=True, up=None):
        self.HA, self.HB = S.spread(top, n), S.spread(top if bot is None else bot, n)
        super().__init__(points, w, self.HA + self.HB, et, n, False, up)
        self.EA, self.EB, self.sym = self.E, self.E if eb is None else S.spread(eb, n), sym
        self._A, self._D, self._tree = self.C[:-1], np.diff(self.C, axis=0), cKDTree(self.C); self._L2 = (self._D ** 2).sum(1)
        self.length = np.sqrt(self._L2).sum()
        rad = lambda a: np.radians(S.spread(a, n)); self.fac = [(np.cos(rad(a)), np.sin(rad(a)), S.spread(d, n), k) for a, d, k in facets]
        r = np.maximum(self.W, np.maximum(self.HA, self.HB))[:, None]; self.lo, self.hi = (self.C - r).min(0), (self.C + r).max(0); self.fn = self._fn

    def _near(self, q):
        """En yakın hat parçası ve üzerindeki oran (en yakın örnek noktanın iki yanındaki parçalar)."""
        n = self.n; j = self._tree.query(q)[1]; best, bi, bt = np.full(len(q), 1e9), np.zeros(len(q), int), np.zeros(len(q))
        for s in (-1, 0):
            i = np.clip(j + s, 0, n - 2); r = q - self._A[i]; t = np.clip((r * self._D[i]).sum(1) / self._L2[i], 0, 1)
            e = ((r - t[:, None] * self._D[i]) ** 2).sum(1); m = e < best; best[m] = e[m]; bi[m] = i[m]; bt[m] = t[m]
        return bi, bt

    def local(self, q):
        """Noktaların boru çerçevesi: parça, oran, yanal u, dikey v, eksenel fark."""
        i, t = self._near(q); k = t[:, None]; mix = lambda a: a[i] * (1 - k) + a[i + 1] * k; r = q - self._A[i] - k * self._D[i]
        return i, t, (r * mix(self.X)).sum(1), (r * mix(self.Y)).sum(1), (r * mix(self.T)).sum(1)

    def _sec(self, i, k, u, v):
        """Kesit uzaklığı: iki yarım süper elips + düz yüzeyler."""
        mix = lambda a: a[i] * (1 - k) + a[i + 1] * k; w, up = mix(self.W), v < 0
        h_, e = np.where(up, mix(self.HA), mix(self.HB)), np.where(up, mix(self.EA), mix(self.EB)); a, c = np.abs(u) / w + 1e-9, np.abs(v) / h_ + 1e-9
        g = (a ** e + c ** e) ** (1 / e); d = (g - 1) / np.maximum(np.hypot((a / g) ** (e - 1) / w, (c / g) ** (e - 1) / h_), 1e-6)
        d = np.maximum(d, -np.minimum(w, h_)); uu = np.abs(u) if self.sym else u
        for cs, sn, r, kk in self.fac: d = -S.smin(-d, mix(r) - uu * mix(cs) - v * mix(sn), kk)
        return d

    def _fn(self, p):
        out = np.empty(len(p))
        for s in range(0, len(p), 150000):
            i, t, u, v, a = self.local(p[s:s + 150000]); d = self._sec(i, t, u, v)
            e = np.where((i == 0) & (t <= 0) | (i == self.n - 2) & (t >= 1), np.abs(a), 0)  # uçtan taşma
            out[s:s + 150000] = np.where(e > 0, np.hypot(np.maximum(d, 0), e), d)
        return out

    def surf(self, t, ang, off=0.0):
        """Yüzey noktası (kesitte açı yönünde ikiye bölerek arar)."""
        i = min(int(t * (self.n - 1)), self.n - 2); k = np.array([t * (self.n - 1) - i]); c, _, x, y, _, _ = self.at(t); cs, sn = np.cos(ang), np.sin(ang)
        lo, hi = 0.0, 0.2
        for _ in range(32): m = (lo + hi) / 2; lo, hi = (m, hi) if self._sec(np.array([i]), k, np.array([m * cs]), np.array([m * sn]))[0] < 0 else (lo, m)
        return c + (x * cs + y * sn) * (lo + off)


def _edge(P, q):
    """q noktalarının çokgen kenarına uzaklığı: sıklaştırılmış köşelerden en yakını ve iki komşu kenarı."""
    best = np.full(len(q), 1e9)
    for ring in [r for g in (P.geoms if hasattr(P, 'geoms') else [P]) for r in (g.exterior, *g.interiors)]:
        C = shapely.get_coordinates(ring.segmentize(.002))[:-1]; n = len(C); j = cKDTree(C).query(q)[1]
        for a, b_ in ((j - 1, j), (j, (j + 1) % n)):
            A, D = C[a], C[b_] - C[a]; t = np.clip(((q - A) * D).sum(1) / np.maximum((D * D).sum(1), 1e-18), 0, 1)[:, None]
            best = np.minimum(best, np.linalg.norm(q - A - t * D, axis=1))
    return best


def slab(poly, x0, x1, r=0.0, g=0.0005):
    """jf.sdf.slab ile aynı katı; çokgen uzaklığı g adımlı ızgaradan okunur (çok köşeli çizimlerde onlarca kat hızlı)."""
    P = poly if hasattr(poly, 'geom_type') else shapely.Polygon(poly); shapely.prepare(P); y0, z0, y1, z1 = P.bounds; pad = .012
    A = np.array([y0 - pad, z0 - pad]); N = np.ceil((np.array([y1, z1]) + pad - A) / g).astype(int) + 1
    Q = np.stack(np.meshgrid(A[0] + np.arange(N[0]) * g, A[1] + np.arange(N[1]) * g, indexing='ij'), -1).reshape(-1, 2); D = _edge(P, Q)
    D = np.where(shapely.contains_xy(P, Q[:, 0], Q[:, 1]), -D, D).reshape(N); m, hw = (x0 + x1) / 2, (x1 - x0) / 2
    def fn(p):
        q = (p[:, 1:] - A) / g; c = np.clip(q, 0, N - 1.001); i = c.astype(int); u, w = (c - i).T; a, b_ = i.T; far = np.linalg.norm(q - c, axis=1) * g
        d = (D[a, b_] * (1 - w) + D[a, b_ + 1] * w) * (1 - u) + (D[a + 1, b_] * (1 - w) + D[a + 1, b_ + 1] * w) * u + far
        a, b_ = d + r, np.abs(p[:, 0] - m) - hw + r
        return np.minimum(np.maximum(a, b_), 0) + np.hypot(np.maximum(a, 0), np.maximum(b_, 0)) - r
    return S.S(fn, [x0, y0, z0], [x1, y1, z1])


def sector(tube, t0, t1, a0, a1, r=0.004):
    """Borunun t0..t1 boyunda, a0..a1 (derece, 90 = +Y) açı dilimi: kaplamaların sınırı. r: köşe yarıçapı."""
    A0, A1 = np.radians(a0), np.radians(a1); mid, half = (A0 + A1) / 2, (A1 - A0) / 2; C, n = tube.C, tube.n
    R = np.maximum(tube.W, np.maximum(tube.HA, tube.HB)).max() + 0.02
    def fn(p):
        out = np.empty(len(p))
        for s in range(0, len(p), 150000):
            i, t, x, y, _ = tube.local(p[s:s + 150000]); w = (i + t) / (n - 1); da = np.abs((np.arctan2(y, x) - mid + np.pi) % (2 * np.pi) - np.pi) - half
            a, e = da * np.maximum(np.hypot(x, y), 1e-4) + r, np.maximum(np.maximum(t0 - w, w - t1) * tube.length, tube._sec(i, t, x, y) - .0045) + r
            out[s:s + 150000] = np.minimum(np.maximum(a, e), 0) + np.hypot(np.maximum(a, 0), np.maximum(e, 0)) - r
        return out
    j0, j1 = max(int(t0 * n) - 2, 0), min(int(t1 * n) + 2, n); return S.S(fn, C[j0:j1].min(0) - R, C[j0:j1].max(0) + R)


def cover(core, region, lo, hi, r=0.0008, relief=None):
    """Kabuğun yüzeyini izleyen kaplama: yüzeyden lo..hi yükseklikte, region sınırında, kenarları r yuvarlak.
    relief(p): üst yüze eklenen kabartma (m)."""
    def fn(p):
        q = core(p, 1.0); top = hi if relief is None else hi + relief(p); d, a = np.maximum(lo - q, q - top) + r, region(p, 1.0) + r
        return np.minimum(np.maximum(a, d), 0) + np.hypot(np.maximum(a, 0), np.maximum(d, 0)) - r
    return S.S(fn, np.maximum(region.lo, core.lo - hi - .004), np.minimum(region.hi, core.hi + hi + .004))


def peel(mesh, core, deep=0.0005):
    """Kabuğun içinde kalan, hiç görünmeyecek üçgenleri atar."""
    v, n, t = mesh; t = t[(core(v, 1.0) > -deep)[t].any(1)]; u, inv = np.unique(t, return_inverse=True); return v[u], n[u], inv.reshape(-1, 3)


def warp(mesh, off):
    """Bitmiş ağı x yönünde off(y, z) kadar kaydırır (eğik kolların üstüne oturan düz parçalar için)."""
    v, n, t = mesh; v = np.array(v); v[:, 0] += off(v[:, 1], v[:, 2]); return v, n, t


def washer(p, c, x0, x1, r, mat='steel', keep=1):
    """Yatak toz kapağı: iki parçanın arasındaki ince aralıkta yalnız çevresi görünür."""
    for e in (1, -1): p.add(M.rod(X(c, e * x0), X(c, e * x1), r, seg=24, caps=False), mat, keep)
    return p


def bottom(p, o, half, r=0.0222, mat='ano'):
    """Dış yataklı orta göbek kapları: yakında anahtar dişli, uzakta düz silindir."""
    a = np.arange(48) / 48 * 2 * np.pi; poly = np.stack([np.cos(a), np.sin(a)], 1) * np.where(np.arange(48) % 3 < 2, r, r - .0012)[:, None]; w = .0088
    for e in (1, -1):
        c = X(o.bb, e * half); p.add(M.plate(poly, 0, w, bevel=.0007, R=np.eye(3) if e > 0 else np.diag([-1, 1, 1]), o=c, crease=50), mat, 1)
        p.add(M.lathe([(r - .0004, 0), (r - .0004, w - .0010), (r - .0018, w), (.0125, w)], c, (e, 0, 0), 20), mat, 4)
        p.add(M.lathe([(r * .78, w - .001), (r * .78, w + .0014), (.0125, w + .0014)], c, (e, 0, 0), 28), 'dark', 1)
    return p


def cups(p, o, r0, r1, mat='ano'):
    """Kafa borusunun iki ucuna oturan torna yatak yuvaları: karbonun bittiği yeri keskin ve temiz kapatır."""
    L = o.head
    for d, r, e in ((0, r0, 1), (L, r1, -1)):
        q = [(r - .006, -.0006), (r + .0014, -.0006), (r + .0026, .0006), (r + .0026, .0030), (r + .0012, .0042), (r - .006, .0042)]
        p.add(M.lathe([(a, c * e) for a, c in q][::e], o.h(d), o.up, 64, closed=True), mat)
    return p


def collar(p, a, w, r, mat='anoC', H=.0115):
    """Sele kelepçesi: ince bilezik, arkada yarık ve onu sıkan gömme cıvata. a: bileziğin üst merkezi, w: boru ekseni."""
    back = np.cross([1, 0, 0], w); back = back * -np.sign(back[2]); R = np.stack([[1, 0, 0], w, back]); c = a - w * H / 2
    ring = S.tube_ring(c - w * H / 2, c + w * H / 2, r + .0038, r - .0004, round_=.0009); lug = S.box(c + back * (r + .0040), (.0115, H * .40, .0055), R, .0028)
    f = S.cut(S.union(ring, lug, k=.0030), S.box(c + back * r, (.0008, H, .014), R), S.cyl(c - w * H, c + w * H, r - .0004),
        S.cyl(c + back * (r + .0050) + [.0090, 0, 0], c + back * (r + .0050) + [.02, 0, 0], .0036), k=.0005)
    p.add(M.solid(f, .0008), mat); p.add(M.bolt(c + back * (r + .0050) + [.0088, 0, 0], (1, 0, 0), .0031, h=.0016, kind='cap', seg=14), 'steel', 1); return p


def gland(p, core, q, w, k=1.0, mat='plastic'):
    """Cıvatalı kablo kapağı: yüzeye oturan oval plaka ve w yönüne bakan kaput. q: hortumun girdiği ağız, k: ölçek."""
    q, w = np.asarray(q, float), M.unit(w); n = M.unit(S.grad(core, q[None])[0]); t = M.unit(w - n * (w @ n)); s = np.cross(n, t); c = q - t * .010 * k
    c = c - n * core(c[None], 1.0)[0]; R = np.stack([n, s, t], 1)
    oval = shapely.LineString([(0, -.0085 * k), (0, .0085 * k)]).buffer(.0080 * k, quad_segs=8); reg = slab(oval, -.0055, .02, .0002)
    area = S.S(lambda p_: reg.fn((p_ - c) @ R), c - .03, c + .03); base = cover(core, area, -.002, .0013, .0008)
    d = M.unit(w * .021 + n * .0040); hood = S.cyl(q - d * .021 * k, q, .0042 * k, .0056 * k, round_=.0012)
    f = S.cut(S.union(base, hood, k=.0045), S.cyl(q - d * .0065, q + d * .004, .0034 if k > .9 else .0029), k=.0005)
    p.add(peel(M.solid(f, .0010), core), mat); p.add(M.rod(q - d * .0065, q - d * .0060, .0034, seg=12), 'dark', 1); z = c - t * .0118 * k
    z = z - n * (core(z[None], 1.0)[0] - .0012)
    p.add(M.bolt(z, n, .0021 * k, h=.0008, kind='dome', seg=12), 'steel', 2); return p


def fillet(poly, r):
    """Yalnız iç köşeleri r ile doldurur (ince kolları yemez)."""
    return poly.buffer(r, quad_segs=16).buffer(-r, quad_segs=16)


def split(mesh, g):
    """Ağı g(v, n) = 0 çizgisinden keser: (g<0 yanı, g>=0 yanı). Ortak kenar köşeleri birebir aynıdır, arada çatlak kalmaz."""
    v, n, t = (np.asarray(q) for q in mesh); d = g(v, n); d = np.where(np.abs(d) < 1e-7, 1e-7, d); s = d[t] < 0; k = s.sum(1); V, N, D = [v], [n], len(v)
    out = {True: [t[k == 3]], False: [t[k == 0]]}; cache = {}
    def mid(i, j):
        nonlocal D
        q = (min(i, j), max(i, j))
        if q not in cache:
            w = d[q[0]] / (d[q[0]] - d[q[1]]); V.append((v[q[0]] * (1 - w) + v[q[1]] * w)[None]); N.append((n[q[0]] * (1 - w) + n[q[1]] * w)[None])
            cache[q] = D; D += 1
        return cache[q]
    for f in np.where((k == 1) | (k == 2))[0]:
        a = t[f]; one = s[f] == (k[f] == 1); i = int(np.argmax(one)); p, q, r = (int(x) for x in np.roll(a, -i)); m0, m1 = mid(p, q), mid(p, r)
        side = bool(s[f][i])
        out[side].append(np.array([[p, m0, m1]])); out[not side].append(np.array([[m0, q, r], [m0, r, m1]]))
    V, N = np.vstack(V), np.vstack(N); res = []
    for q in (True, False): T = np.vstack(out[q]); u, inv = np.unique(T, return_inverse=True); res.append((V[u], N[u], inv.reshape(-1, 3)))
    return res


def part(name, scale=1.0):
    """Boş parça; scale: pişirmedeki sadeleştirme eşiği (üçgen bütçesine göre)."""
    p = M.Part(name); p.opt = {'scale': scale}; return p


def occluders(P):
    """Köşe gölgesini yalnız taşıyıcı yüzeyler düşürür: kapak ve kaplamaların altı kararmaz, uzak düzeylerde boyada leke kalmaz."""
    keep = [M.MATS.index(k) for k in ('paint', 'carbon', 'link')]; a = [p.arrays() for p in P.values()]
    occ = bake.Occluder([(v, n, t[np.isin(m[t[:, 0]], keep)], m, k) for v, n, t, m, k in a]); return {n: occ for n in P}


def narrow(o, z0, y1, d=.0014):
    """Zincirlik lastiğinin oturacağı yerde arka kolun dış sınırını d kadar içeri çeken pay (z0'ın gerisi, y1'in altı)."""
    return lambda p: d * np.clip((o.bb[2] + z0 - p[:, 2]) / .012, 0, 1) * np.clip((o.bb[1] + y1 - p[:, 1]) / .02, 0, 1)


def tyre_env(o, g=0.0):
    """Arka lastiğin pay bırakılmış zarfı (araç çerçevesi, boşta); arka üçgenden g kadar büyütülüp oyulur."""
    R, ax = o.Rr - .031, o.axR
    def fn(p):
        r = np.hypot(p[:, 1] - ax[1], p[:, 2] - ax[2]); x = np.abs(p[:, 0])
        return np.where(r > R, np.hypot(np.maximum(r - R, 0), x) - .037, x - .037 + np.clip(R - .03 - r, 0, .02) * .35) - g
    return S.S(fn, ax - [.06, .5, .5], ax + [.06, .5, .5])


def swept(poly, c, a0, a1, n=7):
    """yz çokgeninin c mafsalı çevresinde a0..a1 (rad, +y'den +z'ye) dönerken süpürdüğü alan."""
    return shapely.unary_union([shapely.affinity.rotate(poly, np.degrees(a), origin=(c[1], c[2])) for a in np.linspace(a0, a1, n)])


def inside(tubes, edge=.0024):
    """Arka kolların iç yarısını eksi veren işlev (split için): orası boyasız karbon bırakılır."""
    def g(v, n):
        q = np.array(v); q[:, 0] = np.abs(q[:, 0]); U, D = np.array([T.local(q)[2] for T in tubes]), np.array([T.fn(q) for T in tubes])
        return np.where(D < D.min(0) + .005, U, 1).min(0) + edge  # birleşim yerinde en içteki geçerli: arada ince boya şeridi kalmaz
    return g


def head_tube(o, r0, r1, waist):
    """Karbon kafa borusu: uçlara doğru genişler, uçları torna yuvaların içinde biter. waist: ortadaki çap."""
    L, h = o.head, o.h
    T = S.Tube([h(-.002), h(L * .30), h(L * .62), h(L + .002)], [(0, 2 * r0 + .0032), (.12, 2 * r0 + .0004), (.5, waist), (.86, 2 * r1 + .0002),
        (1, 2 * r1 + .0018)], n=40)
    return S.inter(T, S.cyl(h(.0016), h(L - .0016), .06), k=.0010)
