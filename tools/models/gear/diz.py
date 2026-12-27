"""Dizlikler. sert: diz kapağı + kaval plakası + kayışlar; yumusak: örgü kılıf + köpük petekler; dirsek: takımın dirsekliği. Pantolonun (alt 'diz') ya da çıplak bacağın üstüne giyilir.
Bacak yüzeyi (y, θ) ızgarasında yarıçap olarak okunur (θ = 0 ön, + dış yan); her parça bu düzlemde çokgen olarak çizilip yüzeyin üstüne kaldırılır. Kapak 'knee', plaka 'shin' kemiğiyle taşınır.
Kare (0..1): sol yarı diz kapağı (u ±75 mm, y .43...58), sağ yarı kaval plakası (u ±60 mm, y .17...45). JS: src/models/gear/diz.js."""
import numpy as np
import shapely
from scipy.ndimage import gaussian_filter, map_coordinates
from jf import bake, body as B, fast, mesh as M, sdf as S
from jf.soft import SPart

sm = lambda t: (lambda q: q * q * (3 - 2 * q))(np.clip(t, 0, 1))
RO = .062  # u = θ · RO
bake.FIXED |= {5, 7}  # uzak düzeyin kendi kayışları sadeleşmez
KAPAK, KAVAL = (.075, .420, .590), (.062, .165, .455)


class Leg:
    """Sol bacağın yarıçap haritası."""
    def __init__(self, H):
        R = H.rig; self.H = H; self.ys = np.linspace(.10, .74, 97); self.n = 96; self.th = np.arange(self.n) / self.n * 2 * np.pi - np.pi; h, k, f = R.pos('thigh', 0), R.pos('shin', 0), R.pos('foot', 0); self.K = np.array([f, k + [0, 0, -.006], h]); from trimesh import Trimesh; from trimesh.ray.ray_pyembree import RayMeshIntersector as RI
        F = H.F; m = (H.region[F].max(1) < 250) & (H.V[F].mean(1)[:, 0] > .012) & (H.V[F].mean(1)[:, 1] < .80); I = RI(Trimesh(H.V, B.tri(F[m]), process=False), scale_to_box=False); G = np.zeros((len(self.ys), self.n))
        for i, y in enumerate(self.ys): c = self.c(np.array([y]))[0]; d = np.stack([np.sin(self.th), 0 * self.th, np.cos(self.th)], 1); loc, ir, _ = I.intersects_location(np.tile(c, (self.n, 1)), d, multiple_hits=True); r = np.full(self.n, np.nan); q = np.linalg.norm(loc - c, axis=1); [r.__setitem__(j, np.nanmax([r[j], v])) for j, v in zip(ir, q) if v < .13]; k_ = np.isnan(r); r[k_] = np.interp(np.where(k_)[0], np.where(~k_)[0], r[~k_], period=self.n) if k_.any() else r[k_]; G[i] = np.minimum(r, .105)
        self.G = gaussian_filter(G, [1.2, 1.6], mode=['nearest', 'wrap'])
    def c(self, y): return np.stack([np.interp(y, self.K[:, 1], self.K[:, 0]), y, np.interp(y, self.K[:, 1], self.K[:, 2])], 1)
    def r(self, y, t): return map_coordinates(self.G, [(np.asarray(y) - self.ys[0]) / (self.ys[1] - self.ys[0]), ((np.asarray(t) + np.pi) / (2 * np.pi) * self.n) % self.n], order=1, mode='grid-wrap')
    def P(self, u, y, off): t = np.asarray(u) / RO; r = self.r(y, t) + off; return self.c(np.asarray(y, float)) + np.stack([np.sin(t) * r, 0 * t, np.cos(t) * r], 1)
def cloth_w(H):
    """Pantolon kalıbının ağırlıkları: f(köşe) -> yoğun ağırlık."""
    from gear import pantolon as P; from jf import cloth as C; from scipy.spatial import cKDTree; Hb = C.base(H); X, F, _, _ = P.pattern(Hb, P.MODEL['dh']); w = C.weights(Hb, X, 30, F); T = cKDTree(X)
    def f(v): d, i = T.query(v, k=6); k = 1 / np.maximum(d, 2e-3) ** 2; k /= k.sum(1, keepdims=True); return np.einsum('ij,ijk->ik', k, w[i])
    return f
def ring(L, y0, y1, off, t0=-np.pi, t1=np.pi, n=36, bulge=.0008, thick=None, closed=False, sade=False):
    """Bacağı saran bant (t0..t1 arası; tam tur kapalı). off: tenden uzaklık."""
    full = t1 - t0 > 2 * np.pi - 1e-6; T = np.linspace(t0, t1, n + 1)[: n if full else n + 1]; w = y1 - y0; R = [(0, off - (thick or .0016)), (.02, off), (.5, off + bulge), (.98, off), (1, off - (thick or .0016))] + ([(0, off - (thick or .0016))] if closed else []); R = [(0, off - thick), (.10, off), (.90, off), (1, off - thick)] if sade else R; G = np.array([L.P(T * RO, np.full(len(T), y0 + w * a), o) for a, o in R]); m, k = G.shape[:2]; I = np.arange(m * k).reshape(m, k); J = np.roll(I, -1, 1) if full else I[:, 1:]; A = I if full else I[:, :-1]; F = np.concatenate([np.stack([A[:-1], J[:-1], J[1:]], -1).reshape(-1, 3), np.stack([A[:-1], J[1:], A[1:]], -1).reshape(-1, 3)]); V = G.reshape(-1, 3); q = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); o = V[F].mean(1) - L.c(V[F].mean(1)[:, 1]); inner = np.tile(np.repeat(np.arange(m - 1), A.shape[1]), 2) == (m - 2 if closed else m); bad = ((q * o).sum(1) < 0) ^ inner; F[bad] = F[bad][:, ::-1]; return (V, B.normals(V, F), F), np.stack([np.tile(T * RO, m), V[:, 1]], 1)
def plate(L, pts, off, t, res=.0065, holes=(), wrap=3):
    C = S.curve([(u, y, 0) for u, y in pts], 120)[:, :2]; q = [(-u, y) for u, y in C[::-1] if u > 1e-6]; P = shapely.Polygon(list(C) + q).buffer(0)
    for h in holes: P = P.difference(h)
    a, b, rim, Q = fast.sheet(P, lambda q: L.P(q[:, 0], q[:, 1], off(q[:, 0], q[:, 1])), t, res, wrap); return (a, b, rim, Q) if (a[1] * (a[0] - L.c(a[0][:, 1]))).sum(1).mean() > 0 else (b, a, rim, Q)
def uvK(u, y): return np.stack([.25 + u / KAPAK[0] * .25, (y - KAPAK[1]) / (KAPAK[2] - KAPAK[1])], 1)
def uvS(u, y): return np.stack([.75 + u / KAVAL[0] * .25, (y - KAVAL[1]) / (KAVAL[2] - KAVAL[1])], 1)


def turn(q): return np.stack([np.where(q[:, 0] < .5, .5, 1.5) - q[:, 0], q[:, 1]], 1)  # sağ bacakta yazı ters okunmasın


def sert(H):
    L = Leg(H); cw = cloth_w(H); R = H.rig; p = SPart('sert', R); p.opt = {'scale': [2.0, 2.4, 1.6, 1.5], 'floor': .16, 'alone': True}; add = lambda m, mat, w, keep=0, uv=None: p.both(m, mat, keep, w=w, uv=uv); SH, TH = ('shin', 0), ('thigh', 0); K = 'K'; add = lambda m, mat, w, keep=0, uv=None: p.both(m, mat, keep, w=np.tile(.34 * np.eye(R.n)[R('knee', 0)] + .33 * np.eye(R.n)[R('thigh', 0)] + .33 * np.eye(R.n)[R('shin', 0)], (len(m[0]), 1)) if isinstance(w, str) else w, uv=uv, uvr=None if uv is None else turn(uv))
    dome = lambda u, y: .0130 + .0125 * np.exp(-((u / .040) ** 2 + ((y - .508) / .050) ** 2)) + .0018 * sm((np.abs(u) - .026) / .004) * sm((.048 - np.abs(u)) / .004)
    a, b, rim, Q = plate(L, [(0, .5830), (.022, .5820), (.044, .5700), (.0600, .5450), (.0655, .5100), (.0580, .4750), (.0420, .4480), (.0200, .4350), (0, .4330)], dome, .0034, holes=[shapely.box(s * .047 - .0030, .500, s * .047 + .0030, .534).buffer(.0016) for s in (-1, 1)]); add(a, 'plate', K, 0, uvK(*Q.T)); add(b, 'pad', K, 1); add(rim, 'plate', K, 0, uvK(*[np.full(len(rim[0]), .0), np.full(len(rim[0]), .575)]))
    for y0, w in ((.5270, .030), (.5080, .033), (.4890, .030)):  # kapakta üç kabarık bar
        m, _, r2, Q = plate(L, [(0, y0 + .0060), (w * .7, y0 + .0055), (w, y0 + .0010), (w * .9, y0 - .0045), (w * .4, y0 - .0062), (0, y0 - .0066)], lambda u, y: dome(u, y) + .0036, .0026, .0060); add(m, 'plateB', K); add(r2, 'plateB', K)
    ridge = lambda u, y: .0100 + .0075 * np.exp(-(u / .013) ** 2) + .0030 * sm((y - .405) / .03)
    a, b, rim, Q = plate(L, [(0, .4480), (.020, .4465), (.040, .4360), (.0500, .4150), (.0480, .3700), (.0440, .3100), (.0400, .2500), (.0345, .2080), (.0200, .1900), (0, .1870)], ridge, .0032, .0080, holes=[shapely.Polygon([(s * .021, .372), (s * .029, .378), (s * .027, .330), (s * .020, .322)]).buffer(.0014) for s in (-1, 1)] + [shapely.Polygon([(s * .019, .300), (s * .026, .306), (s * .0245, .262), (s * .018, .254)]).buffer(.0014) for s in (-1, 1)]); add(a, 'plate', SH, 0, uvS(*Q.T)); add(b, 'pad', SH, 1); add(rim, 'plate', SH, 0, uvS(*[np.full(len(rim[0]), .0), np.full(len(rim[0]), .43)]))
    # altlık: plakaların kenarından taşan köpük
    for pts, off, w, res in (([(0, .5960), (.030, .5940), (.056, .5800), (.0730, .5480), (.0770, .5080), (.0700, .4700), (.0540, .4420), (.0300, .4270), (0, .4240)], lambda u, y: .0085 + .0060 * np.exp(-((u / .045) ** 2 + ((y - .508) / .055) ** 2)), K, .0100), ([(0, .4400), (.034, .4380), (.0580, .4200), (.0590, .3700), (.0530, .3000), (.0480, .2400), (.0420, .1950), (.0250, .1780), (0, .1750)], lambda u, y: 0 * u + .0068, SH, .0120)): a, b, rim, Q = plate(L, pts, off, .0060, res, wrap=3); add(a, 'pad', w); add(b, 'pad', w, 1); add(rim, 'pad', w)
    for y0, y1, w, m0 in ((.578, .612, TH, .0084), (.412, .444, SH, .0084), (.236, .266, SH, .0078)):  # elastik kayışlar + cırt ucu
        m, q = ring(L, y0, y1, m0, n=34, closed=True); add(m, 'strap', cw(m[0]), 1); m, q = ring(L, y0 + .003, y1 - .003, m0 + .0024, .95, 1.75, 6, .0004); add(m, 'velcro', cw(m[0]), 1)
        for k, n, pay in ((7, 14, .0030), (5, 8, .0045)): m, q = ring(L, y0 + .001, y1 - .001, m0 + pay, *((-np.pi, np.pi, n) if w is TH else (.80, 2 * np.pi - .80, n - 3)), thick=.0075, sade=True); add(m, 'strap', cw(m[0]), k)  # uzak düzeylerin kendi halkası: sadeleşen ince kayışla kumaş birbirinin içinden diş diş çıkıyordu. Baldırdakiler plakanın yanında biter
    for s in (-1, 1): q = L.P(np.array([s * .0565]), np.array([.4420]), .0140)[0]; n = M.unit(q - L.c(np.array([q[1]]))[0]); add(M.bolt(q, n, .0062, kind='dome', seg=14), 'metal', SH, 1)
    return p


def yumusak(H):
    L = Leg(H); R = H.rig; from gear.eldiven import near_w; p = SPart('yumusak', R); p.opt = {'scale': [1.8, 2.2, 1.5, 1.3], 'floor': .2, 'alone': True}; add = lambda m, mat, w, keep=0, uv=None, alt=None: p.both(m, mat, keep, w=w, uv=uv, alt=alt)
    ys = np.linspace(.345, .628, 15); T = np.linspace(-np.pi, np.pi, 33)[:-1]; G = np.array([L.P(T * RO, np.full(32, y), .0078 + .0026 * np.exp(-((y - .500) / .045) ** 2) * sm((np.abs(T) - .6) / .5)) for y in ys]); m, k = G.shape[:2]; I = np.arange(m * k).reshape(m, k); J = np.roll(I, -1, 1); F = np.concatenate([np.stack([I[:-1], J[:-1], J[1:]], -1).reshape(-1, 3), np.stack([I[:-1], J[1:], I[1:]], -1).reshape(-1, 3)]); V = G.reshape(-1, 3); q = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); o = V[F].mean(1) - L.c(V[F].mean(1)[:, 1]); bad = (q * o).sum(1) < 0; F[bad] = F[bad][:, ::-1]; dar = lambda v: v - B.unit(v - L.c(v[:, 1])) * (.0052 * sm((v[:, 1] - .575) / .030))[:, None]  # alt 'sort': üst kenar tene yaklaşır, şortun paçasını delmez
    W = dar(V); add((V, B.normals(V, F), F), 'knit', near_w(H, V, 5), 0, np.stack([np.tile(T * RO, m), V[:, 1]], 1), {'sort': (W, B.normals(W, F))})
    for y0, y1 in ((.6240, .6480), (.3240, .3480)): m, q = ring(L, y0, y1, .0092, n=32, thick=.0060); add(m, 'knitB', near_w(H, m[0], 5), 0, q, {'sort': (dar(m[0]), m[1])})
    base = lambda u, y: .0100 + .0050 * np.exp(-((u / .046) ** 2 + ((y - .505) / .055) ** 2)); kw = lambda v: near_w(H, v, 5) * 0 + np.eye(R.n)[R('knee', 0)] * (1 - (k := np.abs(v[:, 1] - .505) / .075 * .5).clip(0, 1))[:, None] + (np.where(v[:, 1:2] > .505, np.eye(R.n)[R('thigh', 0)], np.eye(R.n)[R('shin', 0)])) * k.clip(0, 1)[:, None]
    hexa = lambda cx, cy, r, s=1.0: shapely.Polygon([(cx + r * np.cos(a) , cy + r * s * np.sin(a)) for a in np.arange(6) * np.pi / 3 + np.pi / 6]).buffer(-.0030).buffer(.0030)
    for i, (x, y, r) in enumerate([(0, .5050, .0180), (.0325, .5050, .0175), (-.0325, .5050, .0175), (.0163, .5335, .0175), (-.0163, .5335, .0175), (.0163, .4765, .0175), (-.0163, .4765, .0175), (0, .5615, .0165), (.0325, .5610, .0150), (-.0325, .5610, .0150), (0, .4485, .0165), (.0325, .4490, .0150), (-.0325, .4490, .0150), (0, .4205, .0140), (.0480, .5335, .0150), (-.0480, .5335, .0150), (.0480, .4765, .0150), (-.0480, .4765, .0150)]):
        P = hexa(x, y, r); a, b, rim, Q = fast.sheet(P, lambda q: L.P(q[:, 0], q[:, 1], base(q[:, 0], q[:, 1]) + .0016 * (1 - ((q[:, 0] - x) ** 2 + (q[:, 1] - y) ** 2) / r ** 2)), .0066, .0062, 3); a, b2 = (a, b) if (a[1] * (a[0] - L.c(a[0][:, 1]))).sum(1).mean() > 0 else (b, a); mt = 'padB' if i in (0, 3, 4, 5, 6) else 'pad'; add(a, mt, kw(a[0])); add(rim, mt, kw(rim[0])); add(b2, 'pad', kw(b2[0]), 1)
    return p


def dirsek(H):
    """Dirseklik (kısa kollu formayla çıplak kolda görünür): örgü kolluk, dirsek ucunda bombeli kapak, altında kısa önkol plakası, iki kayış. Kol haritası korumanınkidir (koruma.py Kol)."""
    from gear.koruma import Kol, RA, levha; from gear.eldiven import near_w
    A = Kol(H); R = H.rig; p = SPart('dirsek', R); p.opt = {'scale': [2.2, 2.2, 1.5, 1.4], 'floor': .18, 'alone': True}; q90 = np.pi / 2 * RA; one = lambda *n: (lambda w: [w.__setitem__(R(a, 0), k) for a, k in n] and w)(np.zeros(R.n))
    def add(m, mat, w, keep=0, uv=None, both=True): w = np.tile(w, (len(m[0]), 1)) if w.ndim == 1 else w; p.both(m, mat, keep, w=w, uv=uvK(np.full(len(m[0]), .071), np.full(len(m[0]), .500)) if uv is None else uv)
    def tup(ts, outs, mat, keep=0, n=28, w=None):
        th = np.arange(n) / n * 2 * np.pi - np.pi; G = np.array([A.P(th * RA, np.full(n, t), o) for t, o in zip(ts, outs)]); m = len(ts); I = np.arange(m * n).reshape(m, n); J = np.roll(I, -1, 1); F = np.concatenate([np.stack([I[:-1], J[:-1], J[1:]], -1).reshape(-1, 3), np.stack([I[:-1], J[1:], I[1:]], -1).reshape(-1, 3)]); v = G.reshape(-1, 3); c = np.repeat(np.array([A.frame(np.array([t]))[0][0] for t in ts]), n, 0); g = np.cross(v[F[:, 1]] - v[F[:, 0]], v[F[:, 2]] - v[F[:, 0]]); bad = (g * (v[F] - c[F]).mean(1)).sum(1) < 0; F[bad] = F[bad][:, ::-1]
        add((v, B.normals(v, F), F), mat, near_w(H, v, 5) if w is None else w, keep, np.stack([np.tile(th * RA, m), np.repeat(ts, n)], 1))
    tup(np.linspace(.196, .392, 11), [.0036, *[.0042 + .0010 * np.exp(-((t - .29) / .04) ** 2) for t in np.linspace(.2156, .3724, 9)], .0036], 'knit'); tup([.1900, .1905, .2100, .2105], [.0020, .0058, .0058, .0036], 'knitB'); tup([.3810, .3815, .4000, .4005], [.0036, .0056, .0056, .0020], 'knitB')
    band = lambda u0, pts, n=60: shapely.Polygon(S.curve([(u0 + u, t, 0) for u, t in pts], n, True)[:-1, :2]).buffer(0); E, F_ = one(('elbow', .5), ('fore', .25), ('arm', .25)), one(('fore', .8), ('elbow', .2))
    kap = lambda u, t: .0088 + .0105 * np.exp(-(((u - q90) / .030) ** 2 + ((t - .287) / .034) ** 2)); on = lambda u, t: .0082 + .0034 * np.exp(-((u - q90 * .9) / .010) ** 2)
    P1, P2 = band(q90, [(-.039, .285), (-.031, .250), (0, .237), (.031, .250), (.039, .285), (.032, .322), (0, .334), (-.032, .322)]), band(q90 * .9, [(-.027, .346), (0, .338), (.027, .346), (.026, .366), (.018, .384), (0, .389), (-.018, .384), (-.026, .366)])
    for P, f, w in ((P1, kap, E), (P2, on, F_)): D = fast.flat(P, .0012, .02); h = lambda u, t, f=f, D=D: f(u, t) + .0022 * sm(-D(u, t) / .007); levha(add, A, P, h, .0032, 'plate', w, .0062, 3, (.0022, .0048, .0076), both=True, back='pad'); levha(add, A, P.buffer(.0042), lambda u, t, f=f: f(u, t) - .0038, .0050, 'pad', w, .0100, 3, both=True, back='pad')
    levha(add, A, band(q90, [(-.018, .285), (-.013, .267), (0, .261), (.013, .267), (.018, .285), (.013, .304), (0, .310), (-.013, .304)]), lambda u, t: kap(u, t) + .0042, .0022, 'plateB', E, .0060, 3, both=True, kaldir=.0014)
    for t, o in ((.226, .0066), (.352, .0066)): tup([t - .0100, t - .0094, t, t + .0094, t + .0100], [o - .0020, o, o + .0005, o, o - .0020], 'strap')
    return p


PARTS = {'sert': sert, 'yumusak': yumusak, 'dirsek': dirsek}
def META(P): return {'kapak': KAPAK, 'kaval': KAVAL}
WITH = {'gear.pantolon': ['dh']}
VIEWS = {'on': ((.35, .20, .85), (.14, .42, .03), 26, ('knee', 0)), 'yan': ((.85, .15, .20), (.14, .42, .02), 26, ('knee', 0)), 'arka': ((.45, .15, -.75), (.14, .42, .02), 26, ('knee', 0))}
SKIN = True
LOOK = {'plate': ('#1a1c1f', .4, 0, .3), 'plateB': ('#d9532c', .4, 0, .3), 'pad': ('#26292e', .9, 0, 0), 'padB': ('#4d535a', .9, 0, 0), 'strap': ('#17181a', .9, 0, 0), 'velcro': ('#d9532c', .9, 0, 0), 'mesh': ('#1c1e22', .95, 0, 0), 'knit': ('#23262b', .95, 0, 0), 'knitB': ('#4d535a', .95, 0, 0), 'metal': ('#b8bcc0', .3, 1, 0), 'cloth': ('#e8e4da', .85, 0, 0)}
