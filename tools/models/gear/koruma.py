"""Göğüs ve sırt koruması. yelek: yumuşak köpük bloklu; gogus: sert ön/arka kabuk; kol: tam zırhta gogus'e eklenen omuz, üst kol, dirsek ve önkol plakaları. Formanın (alt 'gogus', kollarla 'zirh') üstüne giyilir.
Gövde yüzeyi (y, θ) yarıçap haritasıdır (θ = 0 ön, + sürücünün solu); her parça bu düzlemde çokgen olarak çizilip yüzeyin üstüne kaldırılır. Ön düzlemde u sağa (+x), arka düzlemde v sağa (−x) artar: ikisi de karşıdan bakana göre düz.
Kare (0..1): sol yarı ön (u ±.145, y 1.03..1.43), sağ yarı arka (v ±.145, y .97..1.43); ortadaki ince dikey şerit boştur (düz renk parçalar oradan okur). JS: src/models/gear/koruma.js."""
import numpy as np
import shapely
from scipy.ndimage import gaussian_filter, map_coordinates
from jf import body as B, fast, mesh as M, sdf as S
from jf.soft import SPart

sm = lambda t: (lambda q: q * q * (3 - 2 * q))(np.clip(t, 0, 1))
RO, RA = .145, .055  # gövde ve kol için u = θ · yarıçap
UW = .145; ON, ARKA = (1.03, 1.43), (.97, 1.43); BOS = (.5, .5)
Poly = shapely.Polygon


def rays(V, T): from trimesh import Trimesh; from trimesh.ray.ray_pyembree import RayMeshIntersector as RI; return RI(Trimesh(V, T, process=False), scale_to_box=False)
def far_hit(I, c, d, cap):
    """Işın başına en uzaktaki (cap'ten yakın) vuruş; yoksa nan."""
    loc, ir, _ = I.intersects_location(c, d, multiple_hits=True); r = np.full(len(c), np.nan); q = np.linalg.norm(loc - c[ir], axis=1)
    for j, v in zip(ir, q):
        if v < cap: r[j] = np.nanmax([r[j], v])
    return r
def fill(r):
    k = np.isnan(r)
    if k.any() and not k.all(): r = r.copy(); r[k] = np.interp(np.where(k)[0], np.where(~k)[0], r[~k], period=len(r))
    return r


class Govde:
    """Gövdenin yarıçap haritası (kollar hariç, kas girintileri doldurulmuş)."""
    def __init__(self, H):
        from gear.forma import arm_w
        self.ys = np.linspace(.96, 1.47, 103); self.n = 120; self.th = np.arange(self.n) / self.n * 2 * np.pi - np.pi; F = H.F; a = arm_w(H).max(1)[F].mean(1); m = (H.region[F].max(1) < 250) & (a < .5) & (H.V[F].mean(1)[:, 1] < 1.50); I = rays(H.V, B.tri(F[m])); G = []
        for y in self.ys: c = np.tile(self.c(np.array([y]))[0], (self.n, 1)); d = np.stack([np.sin(self.th), 0 * self.th, np.cos(self.th)], 1); G.append(fill(far_hit(I, c, d, .24)))
        G = np.array(G); md = ['nearest', 'wrap']; K = gaussian_filter(G, [3, 4], mode=md); G = np.maximum(G, K); self.G0 = G; self.G = gaussian_filter(np.maximum(G, gaussian_filter(G, [3, 4], mode=md)), [2.5, 3], mode=md)
    def c(self, y): return np.stack([0 * y, y, np.interp(y, [.95, 1.0, 1.05, 1.2, 1.3, 1.4, 1.45], [.027, .040, .047, .042, .037, .026, .020])], 1)
    def r(self, y, t): return map_coordinates(self.G, [np.clip((np.asarray(y) - self.ys[0]) / (self.ys[1] - self.ys[0]), 0, len(self.ys) - 1), ((np.asarray(t) + np.pi) / (2 * np.pi) * self.n) % self.n], order=1, mode='grid-wrap')
    def P(self, u, y, off): t = np.asarray(u, float) / RO; y = np.asarray(y, float); r = self.r(y, t) + off; return self.c(y) + np.stack([np.sin(t) * r, 0 * t, np.cos(t) * r], 1)
    def back(self): g = self; q = lambda v, y, off: g.P(np.pi * RO + np.asarray(v, float), y, off); return type('Arka', (), {'P': staticmethod(q)})()
class Omuz:
    """Omzun üstünden önden arkaya dolanan yüzey: s = yay (0 ön .. 1 arka), w = enine (metre)."""
    def __init__(self, H, x0=.106, hw=.030):
        from gear.forma import arm_w
        F = H.F; a = arm_w(H).max(1)[F].mean(1); m = (H.region[F].max(1) < 250) & (a < .75) & (H.V[F].mean(1)[:, 1] < 1.52); I = rays(H.V, B.tri(F[m])); self.f = np.radians(np.linspace(-8, 188, 50)); self.w = np.linspace(-hw, hw, 7); G = np.zeros((50, 7)); self.x0 = x0
        for j, w in enumerate(self.w): x = self.x(self.f, w); c = np.stack([x, np.full(50, 1.368), np.full(50, -.010)], 1); d = np.stack([0 * self.f, np.sin(self.f), np.cos(self.f)], 1); r = far_hit(I, c, d, .17); k = np.isnan(r); G[:, j] = np.interp(self.f, self.f[~k], r[~k])
        self.G = gaussian_filter(np.maximum(G, gaussian_filter(G, [2.5, 1.0], mode='nearest')), [2.0, 1.0], mode='nearest')
    def x(self, f, w): return self.x0 + w - .016 * np.abs(np.cos(f)) ** 2
    def P(self, s, w, off):
        f = np.radians(-8 + 196 * np.asarray(s, float)); w = np.asarray(w, float); r = map_coordinates(self.G, [np.asarray(s, float) * 49, (w - self.w[0]) / (self.w[1] - self.w[0])], order=1, mode='nearest') + off; return np.stack([self.x(f, w), 1.368 + np.sin(f) * r, -.010 + np.cos(f) * r], 1)
class Kol:
    """Sol kolun yarıçap haritası: t omuz ekleminden bileğe uzunluk (eksi: omuz üstü), θ = 0 yukarı-dış, + arka (dirsek ucu .5π)."""
    def __init__(self, H):
        from gear.forma import arm_w
        R = H.rig; self.p = np.array([R.pos('arm', 0), R.pos('fore', 0), R.pos('hand', 0)]); d = np.diff(self.p, axis=0); self.l = np.linalg.norm(d, axis=1); self.d = d / self.l[:, None]; F = H.F; a = arm_w(H)[F].mean(1)[:, 0]; c = H.V[F].mean(1); m = (H.region[F].max(1) < 250) & (c[:, 0] > .10) & ((a > .12) | (c[:, 0] > .13)); I = rays(H.V, B.tri(F[m])); self.ts = np.linspace(-.05, .50, 111); self.n = 72; self.th = np.arange(self.n) / self.n * 2 * np.pi - np.pi; G = []
        for t in self.ts: c0, x, y = (e[0] for e in self.frame(np.array([t]))); G.append(fill(far_hit(I, np.tile(c0, (self.n, 1)), np.cos(self.th)[:, None] * x + np.sin(self.th)[:, None] * y, .085 if t > .02 else .075)))
        G = np.array(G); k = np.isnan(G).all(1); G[k] = G[~k][0] if k.any() else 0; md = ['nearest', 'wrap']; self.G = gaussian_filter(np.maximum(G, gaussian_filter(G, [2, 3], mode=md)), [2, 2.5], mode=md)
    def frame(self, t):
        k = sm((t - self.l[0] + .05) / .10)[:, None]; d = M.unit(self.d[0] * (1 - k) + self.d[1] * k); c = np.where((t < self.l[0])[:, None], self.p[0] + self.d[0] * t[:, None], self.p[1] + self.d[1] * (t - self.l[0])[:, None]); up = M.unit(np.array([.64, .77, 0]) - d * (d @ np.array([.64, .77, 0]))[:, None]); s = np.cross(up, d); s *= np.sign(-s[:, 2:3]); return c, up, s
    def P(self, u, t, off): t = np.asarray(t, float); a = np.asarray(u, float) / RA; c, x, y = self.frame(t); r = map_coordinates(self.G, [np.clip((t - self.ts[0]) / (self.ts[1] - self.ts[0]), 0, len(self.ts) - 1), ((a + np.pi) / (2 * np.pi) * self.n) % self.n], order=1, mode='grid-wrap') + off; return c + (x * np.cos(a)[:, None] + y * np.sin(a)[:, None]) * r[:, None]


def shape(pts, round_=.004, n=140, smooth=True):
    """Yarım çizgiden (u ≥ 0) simetrik çokgen. smooth: noktalar eğriyle birleşir."""
    C = S.curve([(u, y, 0) for u, y in pts], n)[:, :2] if smooth else np.array(pts, float); P = Poly(list(C) + [(-u, y) for u, y in C[::-1] if u > 1e-6]).buffer(0); return P.buffer(-round_).buffer(2 * round_).buffer(-round_) if round_ else P
def poly(pts, r=.003, s=1): P = Poly([(u * s, y) for u, y in pts]).buffer(0); return P.buffer(-r).buffer(2 * r).buffer(-r)
def sheet(T, P, off, t, res=.008, wrap=3, pah=()):
    """Yüzeye oturan levha -> dış yüz, iç yüz, kenar, (u, y) değerleri."""
    a, b, rim, Q = fast.sheet(P, lambda q: T.P(q[:, 0], q[:, 1], off(q[:, 0], q[:, 1]) if callable(off) else off), t, res, wrap, pah); c = T.P(np.array([P.centroid.x]), np.array([P.centroid.y]), -.03)[0]; return (a, b, rim, Q) if (a[1] * (a[0] - c)).sum(1).mean() > 0 else (b, a, rim, Q)
def uvF(q): return np.stack([.005 + (np.clip(q[:, 0] / UW, -1, 1) + 1) / 2 * .485, (q[:, 1] - ON[0]) / (ON[1] - ON[0])], 1)
def uvB(q): return np.stack([.510 + (np.clip(q[:, 0] / UW, -1, 1) + 1) / 2 * .485, (q[:, 1] - ARKA[0]) / (ARKA[1] - ARKA[0])], 1)
def flatuv(m): return np.tile(BOS, (len(m[0]), 1))


# ---------------------------------------------------------------- gövde parçaları
GOGUS = [(0, 1.366), (.022, 1.369), (.046, 1.388), (.068, 1.409), (.088, 1.413), (.102, 1.396), (.108, 1.362), (.117, 1.318), (.1290, 1.275), (.1325, 1.228), (.1240, 1.176), (.1040, 1.136), (.064, 1.120), (0, 1.115)]
PANO = [(.0205, 1.3580), (.0450, 1.3700), (.0700, 1.3910), (.0890, 1.3900), (.0960, 1.3560), (.1050, 1.3080), (.1130, 1.2740), (.0900, 1.2560), (.0560, 1.2500), (.0290, 1.2620), (.0215, 1.2900)]  # göğüs panosu, sol
KANAT = [(0, 1.402), (.040, 1.404), (.074, 1.4095), (.094, 1.400), (.109, 1.372), (.116, 1.330), (.112, 1.288), (.094, 1.258), (.066, 1.250), (.040, 1.262), (0, 1.268)]  # kürek kemiği plakası
KOPUK_ON = [(0, 1.372), (.024, 1.376), (.048, 1.396), (.070, 1.418), (.092, 1.421), (.110, 1.400), (.116, 1.362), (.125, 1.318), (.1370, 1.276), (.1400, 1.226), (.1310, 1.170), (.1120, 1.120), (.0990, 1.074), (.0760, 1.050), (0, 1.045)]
KOPUK_ARKA = [(0, 1.414), (.044, 1.416), (.078, 1.420), (.102, 1.408), (.118, 1.374), (.125, 1.328), (.120, 1.280), (.103, 1.245), (.085, 1.200), (.078, 1.120), (.072, 1.040), (.058, .996), (0, .988)]
OMURGA = [(1.366, .040, .036), (1.310, .042, .036), (1.254, .043, .036), (1.198, .042, .036), (1.142, .040, .036), (1.086, .037, .035), (1.032, .033, .034)]  # (orta y, yarı en, yarı boy)


def sirt_w(R, y): k = float(sm((y - 1.01) / .17)); w = np.zeros(R.n); w[R('chest')] = k; w[R('spine')] = 1 - k; return w
def adder(p, R):
    def add(m, mat, w='chest', keep=0, uv=None, both=False):
        w = np.tile(w, (len(m[0]), 1)) if isinstance(w, np.ndarray) and w.ndim == 1 else w; (p.both if both else p.add)(m, mat, keep, w=w, uv=flatuv(m) if uv is None and mat in ('plate', 'plateB') else uv)
    return add
def levha(add, T, P, off, t, mat, w='chest', res=.008, wrap=3, pah=(), uv=None, both=False, back=None, keep=1, far=True, kaldir=.0008):
    """Levha ekler: yakın düzeylere (keep 1: 0-1, 2: yalnız 0) pahlı ve kalın, uzak düzeylere (2-3) aynı çizgiden seyrek bir levha. w: ağırlık ya da köşelerden ağırlık işlevi. back: iç yüzün malzemesi. kaldir: uzak levhanın kumaştan ek uzaklığı."""
    W = lambda m: w(m[0]) if callable(w) else w; a, b, rim, q = sheet(T, P, off, t, res, wrap, pah); add(a, mat, W(a), keep, uv(q) if uv else None, both); add(rim, mat, W(rim), keep, None, both)
    if back: add(b, back, W(b), 2, None, both)
    if not far: return
    f = off if callable(off) else (lambda u, y: off); parts = [P] if P.geom_type == 'Polygon' else list(P.geoms)
    for g in parts:
        g = Poly(g.exterior).simplify(.0016); r = min(max(res * 2.6, .017), (g.area ** .5) * .6); a, b, rim, q = sheet(T, g, lambda u, y: f(u, y) + kaldir, t, r, 1); add(a, mat, W(a), 4, uv(q) if uv else None, both); add(rim, mat, W(rim), 4, None, both)


def kayislar(H, G, add, w=.0155, omuz='pad', off=.0165, yan=(1.172, 1.262)):
    """Omuz askıları ve yan kayışlar + toka."""
    from gear.forma import cloth_w; cw = cloth_w(H); one = np.eye(H.rig.n)[H.rig('chest')]
    def ucu(v): a = np.abs(np.arctan2(v[:, 0], v[:, 2] - .04)); k = (sm((a - .85) / .30) * sm((2.35 - a) / .30))[:, None]; return cw(v) * k + one * (1 - k)  # kayışın ortası kumaşla, uçları plakayla oynar
    Om = Omuz(H); L = .30; hw = lambda s: 1 - .16 * np.exp(-((s - .5) / .22) ** 2); lift = type('L', (), {'P': staticmethod(lambda s, w, o: Om.P(s, w * hw(s), o))}); T = type('L', (), {'P': staticmethod(lambda u, w, o: lift.P(np.asarray(u) / L, w, o))})
    levha(add, T, shapely.box(.075 * L, -.0235, .925 * L, .0235), lambda u, w: off + .0010 * np.cos(w / .0235 * np.pi / 2), .0080, omuz, res=.0080, wrap=4, both=True, back=omuz); levha(add, T, shapely.box(.030, -.0125, .270, .0125), off + .0056, .0018, 'strap', res=.0085, wrap=2, both=True)
    for s, k in ((.235, 1), (.765, -1)):  # omuzda merdiven toka
        c = lift.P(np.array([s]), np.array([0.]), off + .0085)[0]; t = M.unit(lift.P(np.array([s + .02]), np.array([0.]), off)[0] - lift.P(np.array([s - .02]), np.array([0.]), off)[0]); e = M.unit(lift.P(np.array([s]), np.array([.012]), off)[0] - lift.P(np.array([s]), np.array([-.012]), off)[0]); n = np.cross(e, t); n *= np.sign(n @ (c - [.088, 1.36, -.01])); fr = np.stack([e, t, n], 1)
        f = S.cut(S.box((0, 0, 0), (.0185, .0140, .0026), r=.0016), S.box((0, .0050, 0), (.0135, .0024, .01)), S.box((0, -.0050, 0), (.0135, .0024, .01)), k=.0006); add(M.rot(M.solid(f, .0011), fr, c), 'buckle', 'chest', 1, None, True)
    for y in yan:  # yan kayış: ön plakanın kenarından arka plakanınkine
        u0, u1 = .118, np.pi * RO - (.066 if y < 1.22 else .098); levha(add, G, shapely.box(u0, y - w, u1, y + w), lambda u, v: .0166 + .0010 * np.sin((u - u0) / (u1 - u0) * np.pi), .0022, 'strap', ucu, .0100, 2, both=True, kaldir=.0030)
        uc = .1640; c = G.P(np.array([uc]), np.array([y]), .0200)[0]; e = M.unit(G.P(np.array([uc + .012]), np.array([y]), .018)[0] - G.P(np.array([uc - .012]), np.array([y]), .018)[0]); up = np.array([0, 1.0, 0]); up = M.unit(up - e * (e @ up)); n = np.cross(e, up); n *= np.sign(n @ (c - [0, y, .04])); fr = np.stack([e, up, n], 1); wc = ucu(c[None])[0]
        f = S.union(S.box((-.010, 0, 0), (.0130, w + .0035, .0040), r=.0024), S.box((.0145, 0, .0003), (.0100, w + .0012, .0034), r=.0020), S.box((.004, 0, .0012), (.009, .0052, .0042), r=.0018), k=.0008); f = S.cut(f, S.box((.0185, 0, 0), (.0016, w - .003, .02)), k=.0004); add(M.rot(M.solid(f, .0013), fr, c), 'buckle', wc, 1, None, True); add(M.rot(M.solid(S.box((0, 0, .0012), (.0235, w + .003, .0040), r=.0024), .004), fr, c), 'buckle', wc, 4, None, True)
        levha(add, G, poly([(.1800, y - w + .002), (.2300, y - w + .002), (.2360, y), (.2300, y + w - .002), (.1800, y + w - .002)], .002), .0190, .0016, 'velcro', ucu, .0090, 2, both=True, far=False)


def civata(add, T, L, off, both=True):
    for u, y in L:
        c = T.P(np.array([u]), np.array([y]), off)[0]; n = M.unit(np.cross(T.P(np.array([u + .006]), np.array([y]), off)[0] - c, T.P(np.array([u]), np.array([y + .006]), off)[0] - c)); add(M.bolt(c + n * .0006, n, .0056, kind='dome', seg=16), 'metal', 'chest', 1, None, True)
def slot(u, y, l, w, r): return shapely.affinity.rotate(shapely.box(u - l, y - w, u + l, y + w).buffer(-.0012).buffer(.0012), r, origin=(u, y))
YARIK_ON = [(.092, 1.2320, .0220, .0036, 14), (.088, 1.2130, .0220, .0036, 16), (.082, 1.1940, .0205, .0036, 18), (.074, 1.1755, .0180, .0036, 20)]
YARIK_ARKA = [(.078, 1.3080 - .0165 * i, .0190 - .0020 * i, .0036, -16) for i in range(3)]
ayna = lambda L: [(s * u, y, l, w, s * r) for s in (-1, 1) for u, y, l, w, r in L]


def on_sert(H, G, add):
    """Sert ön kabuk: köpük altlık, ana plaka, iki göğüs panosu, göğüs kemiği parçası, iki kademeli karın plakası."""
    levha(add, G, shape(KOPUK_ON), .0180, .0085, 'pad', res=.0110, wrap=4, back='pad')
    ana = shape(GOGUS); D = fast.flat(ana, .0015, .02); PL = fast.flat(poly(PANO, .004), .0012, .05); P = ana
    rel = lambda u, y: .0258 + .0028 * sm(-D(u, y) / .010) + .0036 * np.exp(-(u / .012) ** 2) * sm((1.262 - y) / .02) + .0024 * sm((np.abs(u) - .040) / .012) * sm((1.244 - y) / .012) - .0012 * sm(1 - np.abs(PL(np.abs(u), y)) / .005)
    for h in ayna(YARIK_ON): P = P.difference(slot(*h))
    levha(add, G, P, rel, .0030, 'plate', res=.0062, pah=(.0025, .0050, .0078, .0105), uv=uvF, back='pad')
    for s in (-1, 1):  # göğüs panoları: pahlı, ana plakadan 3,5 mm yüksek
        pn = poly(PANO, .004, s); Dp = fast.flat(pn, .0012, .02); levha(add, G, pn, lambda u, y: rel(u, y) + .0014 + .0034 * sm(-Dp(u, y) / .0060), .0026, 'plate', res=.0062, pah=(.0018, .0036, .0060), uv=uvF); levha(add, G, poly([(.0470, 1.2860), (.0980, 1.3060), (.0950, 1.3240), (.0470, 1.3050)], .0025, s), lambda u, y: rel(u, y) + .0066, .0022, 'plateB', res=.0085)
    kemik = shape([(0, 1.3460), (.0110, 1.3440), (.0145, 1.3340), (.0145, 1.2860), (.0120, 1.2560), (.0075, 1.2360), (0, 1.2290)], .002); Dk = fast.flat(kemik, .001, .02); levha(add, G, kemik, lambda u, y: rel(u, y) + .0010 + .0034 * sm(-Dk(u, y) / .0055), .0026, 'plateB', res=.0056, pah=(.0018, .0036, .0056), kaldir=.0018)
    for k, (y0, y1, w0, w1) in enumerate(((1.132, 1.086, .100, .088), (1.098, 1.054, .088, .072))):  # karın plakaları
        pl = shape([(0, y0), (w0 * .8, y0 + .002), (w0, y0 - .008), (w1 + .004, y1 + .012), (w1 * .86, y1 + .001), (0, y1 - .003)], .004); levha(add, G, pl, lambda u, y: .0238 - .0016 * k + .0030 * np.exp(-(u / .012) ** 2) + .0020 * sm((np.abs(u) - .036) / .012), .0028, 'plate', sirt_w(H.rig, 1.12 - .05 * k), .0080, uv=uvF, back='pad')
    civata(add, G, ((.0800, 1.3990), (.1210, 1.262), (.1130, 1.172)), .0300)


def sirt_y(R):
    def f(v): k = sm((v[:, 1] - 1.01) / .17); w = np.zeros((len(v), R.n)); w[:, R('chest')] = k; w[:, R('spine')] = 1 - k; return w
    return f
def arka_sert(H, G, add):
    """Sırt: köpük altlık, kürek plakası, yedi boğumlu omurga."""
    K = G.back(); R = H.rig; levha(add, K, shape(KOPUK_ARKA), .0180, .0085, 'pad', sirt_y(R), .0110, 4, back='pad')
    P = shape(KANAT); D = fast.flat(P, .0015, .02); rel = lambda u, y: .0252 + .0030 * sm(-D(u, y) / .010) + .0026 * sm((np.abs(u) - .052) / .008) * sm((.104 - np.abs(u)) / .010) * sm((1.385 - y) / .012) * sm((y - 1.272) / .012)
    for h in ayna(YARIK_ARKA): P = P.difference(slot(*h))
    levha(add, K, P, rel, .0030, 'plate', res=.0066, pah=(.0025, .0050, .0078, .0105), uv=uvB, back='pad')
    for s in (-1, 1): levha(add, K, poly([(.0560, 1.3660), (.0990, 1.3510), (.1020, 1.3330), (.0560, 1.3470)], .0025, s), lambda u, y: rel(u, y) + .0030, .0024, 'plateB', res=.0085)
    for i, (y, w, h) in enumerate(OMURGA):  # kiremit gibi: her boğumun altı bir sonrakinin üstüne biner
        W = sirt_w(R, y); seg = shape([(0, y + h - .004), (w * .55, y + h), (w * .92, y + h - .006), (w, y + h * .35), (w * .86, y - h * .42), (w * .50, y - h * .80), (0, y - h - .004)], .003, 90); Ds = fast.flat(seg, .001, .02); up = lambda u, v, y=y, h=h, Ds=Ds: .0306 + .0022 * (y - v) / h + .0034 * sm(-Ds(u, v) / .0065) + .0030 * np.exp(-(u / .0065) ** 2) * sm(-Ds(u, v) / .010)
        levha(add, K, seg, up, .0030, 'plate', W, .0060, pah=(.0020, .0042, .0066), uv=uvB, back='pad')
        for s in (-1, 1): levha(add, K, poly([(.0125, y + .0130), (.0300, y + .0170), (.0275, y - .0020), (.0125, y - .0125)], .0018, s), lambda u, v: up(u, v) + .0030, .0026, 'plateB', W, .0070, 2, kaldir=.0014)
    civata(add, K, ((.0790, 1.4000), (.1030, 1.2700)), .0294)


PARLAK = {'plateB': .62}  # renkli kakmalar plakaya gömülü: dipteki köşeler kararınca is gibi üçgenler çıkıyordu
def gogus(H): p = SPart('gogus', H.rig); p.opt = {'scale': [2.6, 1.8, 1.4, 1.2], 'floor': .14, 'floors': PARLAK, 'alone': True}; G = Govde(H); add = adder(p, H.rig); on_sert(H, G, add); arka_sert(H, G, add); kayislar(H, G, add); return p


def kollar(H, p, add):
    """Omuz kepi (üç lamel), üst kol plakası, dirsek kapağı, önkol plakası ve kayışları (sol; sağı ayna)."""
    A = Kol(H); R = H.rig; one = lambda *n: (lambda w: [w.__setitem__(R(a, 0), k) for a, k in n] and w)(np.zeros(R.n)); q90 = np.pi / 2 * RA
    def lam(P, off, w, t=.0030, pad=.0075, gap=.0045, accent=None, res=.0066):
        D = fast.flat(P, .0012, .02); f = lambda u, v: off(u, v) + .0026 * sm(-D(u, v) / .0080); levha(add, A, P, f, t, 'plate', w, res, 3, (.0025, .0052, .0082), both=True, back='pad'); levha(add, A, P.buffer(gap), lambda u, v: off(u, v) - .0016 - pad / 2, pad, 'pad', w, .0100, 3, both=True, back='pad')
        if accent is not None: levha(add, A, accent, lambda u, v: f(u, v) + .0022, .0022, 'plateB', w, .0075, 3, both=True, kaldir=.0016)
    band = lambda u0, pts, n=60: Poly(S.curve([(u0 + u, t, 0) for u, t in pts], n, True)[:-1, :2]).buffer(0)
    # omuz: kep + iki lamel, alttaki üsttekinin altına girer
    lam(band(0, [(-.066, .028), (-.052, -.012), (-.026, -.034), (0, -.040), (.026, -.034), (.052, -.012), (.070, .028), (.058, .052), (.030, .062), (0, .065), (-.028, .062), (-.054, .052)]), lambda u, t: .0225 + .0045 * sm((t + .03) / .06), one(('shoulder', .75), ('arm', .25)), accent=band(0, [(-.030, .012), (-.016, -.004), (.016, -.004), (.032, .012), (.024, .030), (0, .036), (-.022, .030)]))
    lam(band(0, [(-.062, .062), (-.034, .052), (0, .050), (.034, .052), (.066, .062), (.058, .088), (.030, .097), (0, .099), (-.028, .097), (-.052, .088)]), lambda u, t: .0215 + .0020 * (t - .05) / .05, one(('shoulder', .45), ('arm', .55)), pad=.0065, gap=.002)
    lam(band(0, [(-.054, .098), (-.030, .087), (0, .085), (.030, .087), (.056, .098), (.048, .122), (.026, .132), (0, .135), (-.022, .132), (-.044, .122)]), lambda u, t: .0195 + .0020 * (t - .08) / .05, one(('shoulder', .2), ('arm', .8)), pad=.0055, gap=.002)
    lam(band(.022, [(-.034, .152), (0, .144), (.034, .152), (.037, .185), (.030, .228), (0, .238), (-.030, .228), (-.036, .185)]), lambda u, t: .0165 + .0030 * np.exp(-((u - .022) / .012) ** 2), one(('arm', 1)), accent=band(.022, [(-.012, .162), (0, .158), (.012, .162), (.010, .206), (0, .214), (-.010, .206)]))
    lam(band(q90, [(-.040, .285), (-.032, .250), (0, .236), (.032, .250), (.040, .285), (.033, .324), (0, .338), (-.033, .324)]), lambda u, t: .0165 + .0110 * np.exp(-(((u - q90) / .030) ** 2 + ((t - .287) / .034) ** 2)), one(('elbow', .5), ('fore', .25), ('arm', .25)), accent=band(q90, [(-.018, .285), (-.013, .266), (0, .260), (.013, .266), (.018, .285), (.013, .306), (0, .312), (-.013, .306)]))
    lam(band(q90 * .72, [(-.032, .352), (0, .342), (.032, .352), (.034, .390), (.027, .462), (0, .476), (-.027, .462), (-.034, .390)]), lambda u, t: .0145 + .0040 * np.exp(-((u - q90 * .72) / .011) ** 2), one(('fore', .7), ('twist', .3)), accent=band(q90 * .72, [(-.011, .366), (0, .361), (.011, .366), (.008, .440), (0, .448), (-.008, .440)]))
    for t, w, wt, o in ((.168, .013, one(('arm', 1)), .0100), (.214, .013, one(('arm', 1)), .0100), (.372, .012, one(('fore', .8), ('twist', .2)), .0088), (.440, .012, one(('fore', .55), ('twist', .45)), .0085)):
        for n, rows, kp in ((32, [(-w, o - .0016), (-w * .94, o), (0, o + .0006), (w * .94, o), (w, o - .0016)], 1), (12, [(-w, o + .0020), (w, o + .0020)], 4)):
            th = np.linspace(-np.pi, np.pi, n + 1)[:-1]; V = np.array([A.P(th * RA, np.full(n, t + a), b) for a, b in rows]); m = len(rows); I = np.arange(m * n).reshape(m, n); J = np.roll(I, -1, 1); F = np.concatenate([np.stack([I[:-1], J[:-1], J[1:]], -1).reshape(-1, 3), np.stack([I[:-1], J[1:], I[1:]], -1).reshape(-1, 3)]); v = V.reshape(-1, 3); c = A.frame(np.array([t]))[0][0]; g = np.cross(v[F[:, 1]] - v[F[:, 0]], v[F[:, 2]] - v[F[:, 0]]); bad = (g * (v[F].mean(1) - c)).sum(1) < 0; F[bad] = F[bad][:, ::-1]; add((v, B.normals(v, F), F), 'strap', wt, kp, None, True)
def kol(H): p = SPart('kol', H.rig); kollar(H, p, adder(p, H.rig)); p.opt = {'scale': [2.8, 2.0, 1.4, 1.1], 'floor': .14, 'floors': PARLAK, 'alone': True}; return p


def yelek(H):
    """Yumuşak yelek: örgü taban üstünde köpük bloklar; önde göğüs yastıkları ve karın blokları, arkada omurga blokları."""
    p = SPart('yelek', H.rig); p.opt = {'scale': [2.6, 1.8, 1.4, 1.2], 'floor': .16, 'alone': True}; G = Govde(H); R = H.rig; add = adder(p, R); K = G.back(); w_y = sirt_y(R)
    for T, P in ((G, shape(KOPUK_ON)), (K, shape(KOPUK_ARKA))): levha(add, T, P, .0165, .0055, 'mesh', w_y, .0110, 3, uv=lambda q: q + [.3, -.9], back='pad')
    def blok(T, P, mat, h=.0085, off=.0190, y=None): D = fast.flat(P, .0012, .02); levha(add, T, P, lambda u, v: off + h / 2 + .0022 * sm(-D(u, v) / .008), h, mat, sirt_w(R, P.centroid.y if y is None else y), .0090, 3, (.0028, .0056, .0085))
    for s in (-1, 1):
        blok(G, poly([(.012, 1.352), (.046, 1.374), (.070, 1.396), (.090, 1.392), (.100, 1.350), (.055, 1.318), (.012, 1.318)], .006, s), 'padB'); blok(G, poly([(.012, 1.310), (.053, 1.310), (.101, 1.342), (.112, 1.300), (.122, 1.262), (.060, 1.256), (.012, 1.266)], .006, s), 'pad', y=1.35)
        for i in range(3): y = 1.224 - .054 * i; w = .118 - .010 * i; blok(G, poly([(.010, y + .024), (w * .52, y + .026), (w * .50, y - .022), (.010, y - .022)], .006, s), 'padB' if i == 1 else 'pad'); blok(G, poly([(w * .59, y + .026), (w, y + .022), (w - .008, y - .020), (w * .57, y - .022)], .006, s), 'pad')
        blok(K, poly([(.046, 1.396), (.086, 1.402), (.104, 1.370), (.110, 1.326), (.050, 1.322)], .006, s), 'padB'); blok(K, poly([(.050, 1.312), (.111, 1.316), (.110, 1.284), (.092, 1.250), (.050, 1.248)], .006, s), 'pad')
        for i in range(4): y = 1.206 - .056 * i; w = .082 - .004 * i; blok(K, poly([(.044, y + .024), (w, y + .024), (w - .003, y - .024), (.044, y - .024)], .006, s), 'pad')
    for i, (y, w, h) in enumerate(OMURGA): blok(K, shape([(0, y + .0240), (.030, y + .0240), (.036, y + .010), (.036, y - .012), (.030, y - .0240), (0, y - .0240)], .004, 60), 'padB' if i % 2 == 0 else 'pad', .0105)
    kayislar(H, G, add, .0170, 'pad', .0155); return p


def ezilen(H, kol=False):
    """Korumanın altında ezilen forma: konumun düzgün bir işlevi (v -> v2). Plakanın altında kumaş içeri çekilir, askı ve kayış çevresinde bastırılır, dışında serbest kalır."""
    from gear.forma import arm_w
    G = Govde(H); Om = Omuz(H); A = Kol(H); DF, DB = fast.flat(shape(KOPUK_ON), .002, .16), fast.flat(shape(KOPUK_ARKA), .002, .16)
    def f(v, w):
        v = np.array(v, float); a = arm_w(H, w).max(1); x, y, z = v.T
        # gövde: yarıçapa göre
        c = G.c(y); q = v - c; q[:, 1] = 0; r = np.linalg.norm(q, axis=1); t = np.arctan2(q[:, 0], q[:, 2]); u = t * RO; b = (np.arctan2(np.sin(t - np.pi), np.cos(t - np.pi))) * RO; e = r - G.r(np.clip(y, G.ys[0], G.ys[-1]), t); d = np.minimum(np.where(np.abs(t) < 1.75, DF(u, y), 9), np.where(np.abs(t) > 1.40, DB(b, y), 9)); lim = np.where(d < 0, .0095 - .0215 * sm(-d / .028), .0095 + .42 * d)
        for ys in (1.172, 1.262): k = np.maximum(np.abs(y - ys) - .0165, 0); lim = np.where(np.abs(np.abs(t) - 1.55) < .95, np.minimum(lim, .0125 + .48 * k), lim)
        lim = np.maximum(lim, -.003 - .04 * sm((y - 1.03) / .05)) + .6 * np.maximum(a - .35, 0) + .5 * np.maximum(y - 1.425, 0)  # belde kumaş pantolonun altına inmez
        D = q / np.maximum(r, 1e-6)[:, None] * np.minimum(lim - e, 0)[:, None]; v = v + D
        # omuz askısı
        sg = np.sign(v[:, 0]); X = np.abs(v[:, 0]); p = np.stack([v[:, 1] - 1.368, v[:, 2] + .010], 1); fi = np.arctan2(p[:, 0], p[:, 1]); R_ = np.linalg.norm(p, axis=1); s = (np.degrees(fi) + 8) / 196; ww = X - Om.x(fi, 0); r0 = map_coordinates(Om.G, [np.clip(s, 0, 1) * 49, np.clip((ww - Om.w[0]) / (Om.w[1] - Om.w[0]), 0, 6)], order=1, mode='nearest'); lim = .0100 + .55 * np.maximum(np.abs(ww) - .0225, 0) + .25 * np.maximum(np.abs(s - .5) - .42, 0) + 9 * (v[:, 1] < 1.36); m = np.minimum(lim - (R_ - r0), 0); v[:, 1:] += p / np.maximum(R_, 1e-6)[:, None] * m[:, None]
        if kol:  # kolun tamamı bacağa yaklaşır gibi: plakaların altında tene yakın
            for i in (0, 1):
                q = v * [1 - 2 * i, 1, 1]; k = (q - A.p[0]) @ A.d[0]; k2 = A.l[0] + (q - A.p[1]) @ A.d[1]; t = np.where(k < A.l[0], k, np.maximum(k2, A.l[0])); c, xx, yy = A.frame(t); g = q - c; aa = np.arctan2((g * yy).sum(1), (g * xx).sum(1)); rr = np.linalg.norm(g, axis=1); r0 = map_coordinates(A.G, [np.clip((t - A.ts[0]) / (A.ts[1] - A.ts[0]), 0, len(A.ts) - 1), ((aa + np.pi) / (2 * np.pi) * A.n) % A.n], order=1, mode='grid-wrap'); wa = arm_w(H, w)[:, i]; lim = .0070 + .6 * np.maximum(t - .468, 0) + .8 * np.maximum(.030 - t, 0) + .10 * (1 - sm((wa - .55) / .35)); m = np.minimum(lim - (rr - r0), 0) * (wa > .3); q = q + g / np.maximum(rr, 1e-6)[:, None] * m[:, None]; v = np.where((wa > .3)[:, None], q * [1 - 2 * i, 1, 1], v)
        return v
    return f


PARTS = {'yelek': yelek, 'gogus': gogus, 'kol': kol}
def META(P): r = lambda L: [[round(float(a), 4), round(float(b), 4)] for a, b in L]; return {'uw': UW, 'on': ON, 'arka': ARKA, 'gogus': r(GOGUS), 'pano': r(PANO), 'kanat': r(KANAT), 'omurga': r([(a, b) for a, b, _ in OMURGA]), 'yarik': [[[round(float(a), 4) for a in q] for q in ayna(L)] for L in (YARIK_ON, YARIK_ARKA)]}
WITH = {'gear.forma': ['uzun']}
VIEWS = {'on': ((.55, .10, 1.25), (0, 1.24, .02), 26, 'chest'), 'arka': ((-.55, .15, -1.25), (0, 1.22, .02), 26, 'chest'), 'yan': ((1.3, .10, .10), (.05, 1.24, .02), 28, 'chest'), 'omuz': ((.75, .75, .35), (.08, 1.36, .0), 26, 'chest')}
LOOK = {'plate': ('#1d2024', .4, 0, .3), 'plateB': ('#d9532c', .4, 0, .3), 'pad': ('#26292e', .92, 0, 0), 'padB': ('#5a6068', .9, 0, 0), 'strap': ('#17181a', .9, 0, 0), 'velcro': ('#2c2f34', .95, 0, 0), 'mesh': ('#1c1e22', .95, 0, 0), 'buckle': ('#101113', .5, 0, 0), 'metal': ('#b8bcc0', .3, 1, 0), 'cloth': ('#e8e4da', .85, 0, 0)}
