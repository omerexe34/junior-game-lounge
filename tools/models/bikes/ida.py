"""İda Karbon: kalıplanmış karbon yarış DH kadrosu. Tek parça arka üçgen iki kısa kolla asılı, dik yaylı amortisör, 29/29.
Dosyanın ilk bölümü karbon araçlarıdır; kackar.py de oradan alır."""
import numpy as np
import shapely
from scipy.spatial import cKDTree
from jf import bake, sdf as S, mesh as M, frame as F
from jf.frame import X


# ---------------------------------------------------------------- karbon araçları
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


# ---------------------------------------------------------------- ölçüler ve borular
ID = 'ida'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6; L = o.head; HALF = 0.0415; HR0, HR1 = 0.0292, 0.0252
ax = o.axR; d_ = lambda y, z, x=0.0: ax + np.array([x, y, z])  # dingile göre nokta
steps = lambda k: [np.array([0, *s[k]]) for s in o.sweep]  # süpürme boyunca bir mafsalın yeri
SHOCK = M.unit(P5 - P6)  # amortisör ekseni, alttan üste

DT = Shell([h(.040, .002), h(.031, -.052), b(.468, .376), b(.330, .283), b(.185, .180), b(.066, .084), b(.010, .014)],
           [(0, .054), (.12, .060), (.45, .070), (.8, .078), (1, .078)], [(0, .036), (.14, .036), (.45, .030), (.8, .027), (1, .025)],
           [(0, .036), (.14, .040), (.45, .036), (.8, .032), (1, .027)], 2.6, 2.4,
           [(-24, [(0, .034), (.12, .0275), (.45, .0295), (.8, .0330), (1, .037)], .004),
           (26, [(0, .036), (.12, .0290), (.45, .0325), (.8, .0355), (1, .038)], .004)])
TT = Shell([h(.0785, .0), h(.0735, -.058), b(.494, .250), b(.408, .080), b(.374, -.008), b(.369, -.043)],
           [(0, .046), (.2, .046), (.6, .042), (1, .040)], [(0, .024), (.2, .020), (.6, .015), (1, .015)],
           [(0, .026), (.2, .023), (.6, .017), (1, .018)], 2.8, 2.3,
           [(-52, [(0, .030), (.2, .0235), (.6, .0195), (1, .022)], .003), (12, [(0, .028), (.2, .0215), (.6, .0190), (1, .022)], .003)])
ST = Shell([b(.045, .0225), b(.12, .0076), b(.20, -.0088), b(.30, -.0293), b(.43, -.056)],
           [(0, .054), (.3, .044), (.75, .0390), (1, .0368)], [(0, .021), (.3, .0176), (.8, .0176), (1, .0184)],
           [(0, .024), (.3, .0225), (.5, .0205), (.85, .0184), (1, .0184)], [(0, 2.6), (.6, 2.4), (.85, 2), (1, 2)])
DIR = M.unit(np.array([.30, .08, .95])); PORT = h(.0625, -.036, .0302)  # hortum girişinin ağzı (sol) ve dışa bakan yönü
TOP = b(.4305, -.0561); UPST = M.unit(b(.43, -.056) - b(.30, -.0293))  # sele borusunun üst ağzı ve ekseni

# arka kollar: önde dişli ile lastik arasından geçer, dingilden 12 cm önce açılır (kaliper ve ruble kolların içinde kalır)
side_ = lambda a, *d: (a, list(zip((0, .25, .62, .8, 1), d)), .003)  # dış yüzdeki sırt çizgileri
CS = Shell([b(.0205, -.052, .0440), b(.012, -.100, .0444), b(.006, -.175, .0446), b(.004, -.232, .0452), b(.005, -.284, .0615), b(.008, -.336, .0808),
           b(.013, -.392, .0852), X(ax, .0846)],
           [(0, .0125), (.2, .0135), (.40, .0132), (.58, .0128), (.75, .0110), (1, .0100)], [(0, .0165), (.25, .0195), (.6, .0165), (1, .0165)],
           [(0, .0175), (.25, .0215), (.6, .0175), (1, .0165)], 3.0, sym=False,
           facets=[side_(-16, .012, .0074, .0078, .0066, .012), side_(20, .012, .0084, .0088, .0074, .012)])
SS = Shell([b(.302, -.176, .0446), b(.268, -.215, .0455), b(.200, -.282, .0540), b(.150, -.329, .0700), b(.108, -.368, .0832), b(.060, -.414, .0854),
           X(ax, .0846)],
           [(0, .0130), (.25, .0140), (.45, .0145), (.68, .0112), (1, .0100)], [(0, .0170), (.2, .0170), (.55, .0130), (.8, .0125), (1, .0165)],
           [(0, .0165), (.2, .0175), (.55, .0130), (.8, .0125), (1, .0165)], 3.0, sym=False,
           facets=[side_(-20, .012, .0076, .0070, .0064, .012), side_(18, .012, .0082, .0074, .0068, .012)])
UP = Shell([b(.300, -.177, .0442), b(.235, -.152, .0442), b(.135, -.101, .0438), b(.055, -.066, .0436), b(.018, -.054, .0436)],
           .0125, [(0, .015), (.3, .0145), (.65, .0155), (1, .0170)], [(0, .015), (.3, .0125), (.65, .0140), (1, .0165)], 3.2, sym=False,
           facets=[(-30, [(0, .013), (.4, .0098), (1, .013)], .0025)])
CAL = .44  # arka kaliperin dingil çevresindeki açısı
# fren kulağı: dingilden r, teğet yönde t
cal_ = lambda r, t: ax + np.array([F.rotor_x(o.hub) + F.POST_X, np.sin(CAL) * r + np.cos(CAL) * t, np.cos(CAL) * r - np.sin(CAL) * t])

# hortum çıkışları (ağız, yön)
OUT = {'rear': (b(.0265, -.300, .0684), M.unit(np.array([.30, .10, -.95]))), 'gear': (d_(-.0045, .044, -.0955), M.unit(np.array([-.14, -.22, -.96])))}
CHIP = shapely.LineString([(ax[1] - .0022, ax[2] - .0055), (ax[1] + .0022, ax[2] + .0055)]).buffer(.0120, quad_segs=10)  # dingil konumunu değiştiren oval takoz


# ---------------------------------------------------------------- ana kadro
def link_path(grow=0.0, tail=True):
    """Alt kolun yandan görünüşü (yz); kadrodaki yuva da aynı çizimin büyütülmüşüdür."""
    q = lambda t, y=0.0: P1 + (P2 - P1) * t + np.array([0, y, 0]); a = F.hull2([(P1, .0182 + grow), (q(.45, -.001), .0118 + grow)])
    return fillet(a.union(F.hull2([(q(.45, -.001), .0118 + grow), (P2, .0142 + grow)])), .030) if tail else a


def tools():
    """Kabuktan oyulan hacimler: amortisör boşluğu, amortisör gözü yarığı, alt kolun iki yandaki yuvası."""
    body = S.cyl(P6 + SHOCK * .0230, P5 + SHOCK * .02, .0343, round_=.006)
    eye = slab(F.hull2([(P6, .0152), *[(P6 + M.unit(q - P6) * .07, .0152) for q in steps('P5')]]), -.0149, .0149, .0010)
    sweep = swept(link_path(.0024), P1, 0, o.sweep[-1]['arm']); return body, eye, S.union(slab(sweep, .0246, .0620, .0010), slab(sweep, -.0620, -.0246, .0010))


def shell():
    """Ön üçgenin tek kalıptan çıkan kabuğu; amortisör beşiği ve alt kol yuvaları dahil."""
    HT = head_tube(o, HR0, HR1, .0510)
    neck = Shell([h(.016, -.034), h(.046, -.038), h(.076, -.036)], [(0, .046), (.5, .039), (1, .040)], .026, .030)  # kafa borusunun arkasındaki derin gövde
    p, q = DT.at(.24)[0], TT.at(.27)[0]; ring = (h(.030, -.04), DT.at(.10)[0], p, (p + q) / 2 + [0, .006, .012], q, TT.at(.10)[0], h(.080, -.04))
    web = slab(F.soften(shapely.Polygon([tuple(k[1:]) for k in ring]), .006), -.0125, .0125, .007)
    front = S.union(S.union(HT, neck, k=.014), S.union(DT, TT, web, k=.018), k=.016)
    bb = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0262, round_=.0022); hub1 = S.cyl(X(P1, -.0256), X(P1, .0256), .0186, round_=.0016)
    knot = slab(F.soften(F.hull2([(o.bb, .0268), (DT.at(.90)[0], .0265), (b(.052, .022), .020)]), .004), -.0365, .0365, .012)  # orta göbeği saran dolgun düğüm
    foot = P6 + SHOCK * .0230; across = np.array([0, -SHOCK[2], SHOCK[1]])  # amortisör beşiğinin tabanı: eksene dik düzlem
    cradle = slab([tuple(q[1:]) for q in (foot - across * .046, foot + across * .050, b(.070, .100), b(.020, .040), b(.045, .010))], -.0318, .0318, .0050)
    low = S.union(S.union(DT, ST, k=.022), S.union(bb, knot, k=.010), cradle, k=.014); core = S.union(front, S.union(ST, TT, k=.020), low, k=.004)
    core = S.union(core, S.cyl(X(P4, -.0222), X(P4, .0222), .0166, round_=.0016), k=.014)
    core = S.union(core, S.cyl(X(P6, -.0334), X(P6, .0334), .0118, round_=.0008), k=.003)
    spot4 = slab(F.disc2(P4, .0225), .0226, .05); body, eye, pocket = tools()
    core = S.cut(S.cut(core, body, k=.005), pocket, eye, S.union(spot4, spot4.mirror()), k=.0030); return S.union(core, S.cut(hub1, eye), k=.003)


GUARD, SHUTTLE = sector(DT, .505, .915, 30, 150), sector(DT, .27, .415, 38, 142)  # alt boru zırhı ve kamyonet kasası koruması


def carcass(f, core):
    """Kabuğun ağı: dışı boya, amortisör boşluğu ile kol yuvalarının içi çıplak karbon."""
    cut = S.union(*tools()); mesh = M.solid(core, .0016, half=True)
    raw, skin = split(mesh, lambda v, n: np.maximum(np.abs(cut(v, 1.0)) - .0010, v[:, 1] - b(.17, 0)[1])); f.add(skin, 'paint'); f.add(raw, 'carbon'); return f


def trim(f, core):
    """Kabuğun üstündekiler: zırh, kafa takımı, kablo kapakları, çatal takozları, kelepçe, zincir kılavuzu tırnakları."""
    step = lambda v: np.clip(v, 0, 1) ** 2 * (3 - 2 * np.clip(v, 0, 1))
    def panel(p):  # zırhın ortasındaki yükseltilmiş yüz ve onu bölen V oluklar
        i, t, u, v, _ = DT.local(p); w, u = (i + t) / (DT.n - 1), np.abs(u); gap = step((.0025 - np.abs((w * DT.length + u * .7) % .052 - .026)) / .0016)
        return .0015 * step((.0205 - u) / .0024) * step((w - .53 + u * .6) / .004) * step((.895 - w - u * .6) / .004) * (1 - gap)
    for g, rel in ((GUARD, panel), (SHUTTLE, None)): f.add(peel(M.solid(cover(core, g, -.0026, .0020, .0014, rel), .0012, half=True), core), 'rubber')
    F.headset(f, o, HR0, HR1, 'anoC'); cups(f, o, HR0, HR1); bottom(f, o, HALF); collar(f, TOP + UPST * .0012, UPST, .0184)
    # çatal takozu: tam dönüşte inen borunun yaslandığı oyuk lastik
    R = np.stack([[1, 0, 0], o.up, o.fwd]); pad = lambda x, a, c, r: S.box(h(.031, -.0565, x), (a, c + .0065, c), R, r)
    bump = S.union(cover(core, pad(.032, .02, .0165, .0080), -.002, .0016, .0008),
        S.cut(pad(.0315, .0110, .0125, .0060), S.cyl(h(-.02, -.0578, .0618), h(.09, -.0578, .0618), .0212), k=.0016), k=.0030)
    f.both(peel(M.solid(bump, .0011), core), 'rubber')
    for e in (1, -1): gland(f, core, PORT * [e, 1, 1], DIR * [e, 1, 1])  # hortum girişleri: sol arka fren, sağ vites
    R = np.stack([o.fwd, o.up, [1, 0, 0]], 1); c = h(L * .54, .025)
    kite = slab(shapely.Polygon([(-.0140, 0), (0, .0100), (.0140, 0), (0, -.0100)]).buffer(.0022, quad_segs=4), -.02, .02)
    badge = S.S(lambda p: kite.fn((p - c) @ R), c - .03, c + .03)
    f.add(peel(M.solid(cover(core, badge, -.001, .0009, .0005), .0010, half=True), core), 'anoC')  # kafa rozeti: kilim baklavası
    for k in range(3):  # zincir kılavuzu tırnakları (sağ)
        t = np.radians(-100 + 75 * k); q = o.bb + np.array([0, np.sin(t), np.cos(t)]) * .028
        f.add(M.plate(F.hull2([(q, .0052), (o.bb + (q - o.bb) * .7, .009)]).difference(F.disc2(q, .0024)), -HALF, -HALF + .0045, .0005), 'paint', 1)
    for e in (1, -1): f.add(M.bolt(X(P6, e * .0334), (e, 0, 0), .0072, kind='dome'), 'anoC')
    f.add(M.rod(X(P6, -.0225), X(P6, .0225), .0049, seg=16), 'steel', 1); return f


def frame():
    """Ana kadro."""
    core = shell(); return trim(carcass(part('frame', 1.35), core), core)


# ---------------------------------------------------------------- alt kol
ARM_X = F.lerp_z([(P2[2] - .02, .0300), (P2[2] + .012, .0300), (P1[2] - .020, .0335), (P1[2] + .02, .0335)])  # alt kol yan levhasının orta düzlemi
ARM_IN = link_path().buffer(-.0042).difference(F.disc2(P1, .0165)).difference(F.disc2(P2, .0128)).buffer(-.001).buffer(.001)  # yan yüzdeki hafifletme cebi


def link():
    """Alt kolun katısı."""
    q = lambda t, y=0.0: P1 + (P2 - P1) * t + np.array([0, y, 0]); plate = slab(link_path(), -.0062, .0062, .0014)
    side = F.warp_x(S.cut(plate, slab(ARM_IN, .0028, .03, .0008), k=.0010), lambda y, z: ARM_X(z), pad=.045)
    bridge = S.inter(slab(F.soften(F.hull2([(q(.70), .0088), (q(.87, -.001), .0092)]), .002), -.031, .031, .002), S.box(q(.78), (.0305, .05, .05), None, .003))
    return S.union(side.mirror(), S.cut(bridge, slab(F.hull2([(q(.755), .0040), (q(.82), .0040)]), -.0190, .0190, .003), k=.001), k=.004)


def arm():
    """Alt kol: P1-P2 arasında H biçimli tek parça CNC alüminyum; orta göbek kovanının üstünden, sele borusunun iki yanından geçer."""
    a = part('arm', 1.25); a.add(M.solid(link(), .0012, half=True), 'link')
    a.both(warp(M.plate(ARM_IN.buffer(-.0007), .0020, .0038, .0004), lambda y, z: ARM_X(z)), 'carbon', 1)
    F.pivot_cap(a, P1, .0397, .0125, 'anoC'); washer(a, P1, .0250, .0278, .0150); washer(a, P2, .0355, .0382, .0125); return a


# ---------------------------------------------------------------- arka üçgen
def swing(left_only=False):
    """Arka üçgenin katısı. İki yan aynı kalıp ölçüsünde; fren kulakları yalnız solda."""
    eye2 = S.cyl(X(P2, .0376), X(P2, .0498), .0162, round_=.0016); eye3 = S.cyl(X(P3, .0382), X(P3, .0508), .0158, round_=.0016)
    hub = S.cyl(X(ax, .0785), X(ax, .0890), .0178, round_=.0016)
    drop = slab(F.soften(F.hull2([(ax, .0185), (d_(.036, .036), .0165), (d_(-.007, .054), .0165)]), .003), .0800, .0892, .0022)
    fan = slab(F.soften(F.hull2([(b(.262, -.205), .014), (b(.268, -.168), .012), (P3, .014)]), .004), .0392, .0496, .0030)
    foot = slab(F.soften(F.hull2([(b(.022, -.060), .015), (b(.070, -.074), .012), (b(.012, -.108), .013)]), .004), .0384, .0490, .0030)
    def arc(p):
        a, c = np.abs(np.hypot(p[:, 1] - ax[1], p[:, 2] - ax[2]) - .3888) - .0010, np.abs(p[:, 1] - o.bb[1] - .076) - .0225 - 6.5 * p[:, 0] ** 2
        return np.minimum(np.maximum(a, c), 0) + np.hypot(np.maximum(a, 0), np.maximum(c, 0)) - .0035
    ring_ = S.S(arc, [-.046, o.bb[1] + .035, o.bb[2] - .085], [.046, o.bb[1] + .125, o.bb[2] - .045])
    yoke = S.inter(ring_, S.box(b(.080, -.065), (.0440, .06, .05)), k=.002)
    left = S.union(S.union(CS, SS, UP, k=.016), S.union(eye2, foot, k=.010), S.union(eye3, fan, k=.008), k=.014)
    left = S.union(left, S.union(hub, drop, k=.004), k=.010)
    s = o.sweep[-1]; body = S.union(left.mirror(), yoke, k=.014)
    if not left_only:  # fren kulakları: kaliper kolların arasına oturur, kulaklar kolların iç yüzünden çıkar
        body = S.union(body, *[S.cyl(cal_(.062, t), cal_(.0805, t), .0108, .0082, round_=.0010) for t in (.037, -.037)], k=.007)
    # dış sınır: sağda ön dişli ile zincirin geçtiği düzlem, geride dropout'a doğru açılır
    slim = narrow(o, -.092, .060)
    lim = lambda p: .0514 + np.clip(p[:, 1] - b(.20, 0)[1], 0, .2) * .10 + np.clip(b(0, -.225)[2] - p[:, 2], 0, .3) ** 2 * 8 - slim(p) - np.abs(p[:, 0])
    outer = S.S(lim, b(-.06, -.52, -.16), b(.40, .03, .16))
    a2 = s['arm'] - s['stay']; a3 = s['rock'] - s['stay']  # komşu parçaların arka üçgene göre dönüşü
    slot2 = slab(swept(link_path(.0022), P2, 0, a2), -.0380, .0380)
    slot3 = slab(swept(F.hull2([(P3, .0162), (P3 + (P4 - P3) * .4, .0180)]), P3, 0, a3), -.0387, .0387)
    # mafsal kapağı ve takoz yuvaları
    rx = F.rotor_x(o.hub); seats = S.union(S.cyl(X(P2, .0498), X(P2, .07), .0136), S.cyl(X(P3, .0508), X(P3, .07), .0130), slab(CHIP.buffer(.0006), .0886, .10))
    cuts = [S.cyl(X(P2, -.0380), X(P2, .0380), .0172), slot2, slot3, S.cyl(X(ax, -.0785), X(ax, 0), .0600), S.cyl(X(ax, 0), X(ax, .0785), .0198),
        S.cyl(X(ax, rx - .0029), X(ax, rx + .0029), .1045), seats.mirror()]
    return S.cut(S.cut(body, tyre_env(o, .0010), outer, k=.0030), *cuts, k=.0026)


PAD = sector(CS, .13, .80, -112, 62)  # sağ zincir maşasını saran lastik


def rib(p):
    """Zincirin vurduğu üst yüzde enine lastik çubuklar (dış yanakta yok: derin çöküşte zincir oradan geçer)."""
    i, t, u, v, _ = CS.local(p); w = (i + t) / (CS.n - 1); c = lambda q: np.clip(q, 0, 1); k = c((.29 - np.abs((w * CS.length / .0140) % 1 - .5)) / .10)
    ends = c((w - .30) / .01) * c((.77 - w) / .01); top = c((-v - .006) / .004) * c((.0030 - u) / .002 + np.clip((w - .62) / .03, 0, 9))
    return .0026 * k * k * (3 - 2 * k) * ends * top


def guard(rel=None):
    """Zincirliğin katısı (sol eşinin üstünde kurulur, sağa aynalanır)."""
    return cover(swing(True), PAD, -.0026, .0014 if rel else .0024, .0012, rel)  # düz olanı sade düzeylerindir: altındaki maşa da sadeleşir, kenarı ona gömülmesin


def stay():
    """Tek parça karbon arka üçgen: zincir maşası, sele maşası ve ön dikme aynı kalıptan; lastiğin önünde iki yanı bağlayan köprü."""
    s = part('stay', 1.5); core = swing(); raw, skin = split(M.solid(core, .0016), inside((CS, SS, UP))); s.add(skin, 'paint'); s.add(raw, 'carbon')
    for rel, keep in ((rib, 2), (None, 8)): s.add(M.mirror(peel(M.solid(guard(rel), .0012 if rel else .0018), core.mirror())), 'rubber', keep)
    F.pivot_cap(s, P2, .0498, .0118, 'anoC'); F.pivot_cap(s, P3, .0510, .0112, 'anoC')
    for e in (1, -1): s.add(M.plate(CHIP, *sorted((e * .0884, e * .0902)), .0006), 'anoC')
    s.add(M.rod(X(ax, -.0950), X(ax, .0925), .0060, seg=20), 'steel'); s.add(M.bolt(X(ax, .0900), (1, 0, 0), .0088, h=.0034, hexr=.0034, kind='dome'), 'ano')
    for e, k in ((1, 'rear'), (-1, 'gear')): gland(s, core, *OUT[k], .78)  # hortum çıkışları: solda kalipere, sağda aktarıcıya
    hang = F.soften(F.hull2([(ax, .0125), (d_(-.027, .010), .0078)]), .002).difference(F.disc2(ax, .0061)); s.add(M.plate(hang, -.0940, -.0872, .0007), 'ano')
    s.add(M.bolt(X(d_(-.027, .010), -.0940), (-1, 0, 0), .0055, kind='cap'), 'steel', 1); return s


# ---------------------------------------------------------------- salıncak
ROCK_X = F.lerp_z([(P3[2] - .02, .0300), (P3[2] + .03, .0300), (P4[2] - .02, .0292), (P4[2] + .030, .0294), (P5[2] - .006, .0202),
    (P5[2] + .02, .0198)])  # yan levhanın orta düzlemi
_m34, _m45 = (P3 + P4) / 2 + [0, -.002, 0], (P4 + P5) / 2 + [0, .003, -.003]
ROCK = fillet(shapely.unary_union([F.chain2([(P3, .0140), (_m34, .0150), (P4, .0200)]), F.chain2([(P4, .0200), (_m45, .0140), (P5, .0130)])]), .030)
_q = lambda t, y, r: (P3 + (P4 - P3) * t + [0, y, 0], r)
WIN = [F.hull2([_q(.24, -.001, .0065), _q(.42, -.002, .0072)]), F.hull2([_q(.57, -.002, .0072), _q(.72, -.001, .0070)])]  # arka koldaki pencereler
INLAY = F.chain2([(P4, .0152), (_m45, .0092), (P5, .0082)]).difference(F.disc2(P4, .0204)).difference(F.disc2(P5, .0140))
INLAY = INLAY.buffer(-.001).buffer(.001)  # ön koldaki karbon levha


def rocker():
    """Salıncağın katısı: kollar sele borusunun yanından geçer, borunun önüne varınca amortisör gözüne doğru toplanır."""
    plate = slab(ROCK, -.0052, .0052, .0014); shallow = slab(ROCK.buffer(-.0046), .0026, .02, .0008)
    pads = S.union(*[S.cyl(X(p, -.0052), X(p, .0060), q, round_=.0010) for p, q in ((P3, .0135), (P4, .0190), (P5, .0128))])
    side = F.warp_x(S.union(S.cut(plate, shallow, *[slab(g, -.02, .02) for g in WIN], k=.0010), pads, k=.0008), lambda y, z: ROCK_X(z), pad=.045)
    return S.union(side.mirror(), S.cyl(X(P3, -.0374), X(P3, .0374), .0138, round_=.0016), k=.006)


def rock():
    """Salıncak: sele borusunu saran tek parça bumerang; arkada geniş yatak kovanı, önde amortisör çatalı."""
    r = part('rock', 1.35); r.add(M.solid(rocker(), .0012, half=True), 'link'); F.pivot_cap(r, P4, .0342, .0128, 'anoC')
    r.both(warp(M.plate(INLAY, .0020, .0034, .0004), lambda y, z: ROCK_X(z)), 'carbon', 1)
    for e in (1, -1): r.add(M.bolt(X(P5, e * .0256), (e, 0, 0), .0065, kind='dome'), 'steel', 1)
    washer(r, P3, .0368, .0390, .0112); r.add(M.rod(X(P5, -.024), X(P5, .024), .0049, seg=16), 'steel', 1); return r


PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock}
# ports: hortumların girdiği ağız ve dış yön; exit: arkada çıktığı kemik, ağız, yön; caliper: arka kaliperin açısı; shock: gövde üstte, hazne önde
META = {'ports': {'rear': [F.vec(PORT), F.vec(DIR)], 'gear': [F.vec(PORT * [-1, 1, 1]), F.vec(DIR * [-1, 1, 1])]},
        'exit': {k: ['stay', F.vec(OUT[k][0]), F.vec(OUT[k][1])] for k in ('rear', 'gear')},
        'caliper': CAL, 'caliperBone': 'stay', 'post': {'r': .0157, 'top': F.vec(TOP + UPST * .0012), 'dir': F.vec(UPST)}, 'shock': {'body': 'P5', 'pig': 1}}
LOOK = {'paint': ('#e9e8e2', .32, 0, 1), 'paintB': ('#1747a6', .32, 0, 1), 'anoC': ('#1f5fd0', .3, .85, 0)}
OCCLUDERS = occluders
VIEWS = lambda: F.side_views(o)
