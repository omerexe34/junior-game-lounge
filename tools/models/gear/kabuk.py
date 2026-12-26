"""Kask kabuğunun ortak aracı (tam kasklar gear/kask.py, açık kasklar gear/kaskyarim.py; docs/MODELLER.md "Kask").
Govde: O noktasından bakan yöne göre yarıçap; üç çizgiden kurulur (orta profil, yan çizgi, köşelik üsleri), düz yüzler onu keskin kenarla keser.
Kalip: gövde + bölgeler (kendi rengi, istenirse 2-5 mm'lik basamağı olan çokgenler) + hava delikleri + vizör açıklığı + alt kenar. Bölgeler ve delikler gerçek görünüşlerde çizilir ('on', 'yan', 'arka', 'ust'; m) ve yan resme (disk) indirilir.
Ağ yan resimde üçgenlenir: bölge kenarı, kırık çizgisi ve delik ağzı üçgen kenarına oturur; yönler basamaksız gövdeden okunur, basamağın yan yüzü kendi yönünü taşır. Böylece renk sınırı ve kenar her düzeyde keskindir, parlama kırılmaz.
Yan resim uzayı (a ileri, b yukarı; birim daire): O'dan bakan eş uzaklıklı izdüşüm, 1 birim ≈ 21 cm; x = 0 düzlemi r = RC çemberidir. Kayıttaki resim de bu uzaydadır, iki yan aynı daireyi okur."""
import numpy as np
import shapely
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import Delaunay, cKDTree
from skimage.measure import find_contours
from jf import bake, fast, mesh as M, sdf as S
from jf.soft import MID as SPart_MID

O = np.array([0, 1.650, .045]); SPAN = np.radians(97); RC = np.pi / 2 / SPAN; BIR = .215  # BIR: yan resimde 1 birimin yüzeydeki yaklaşık boyu (m)
DISK, RAD = (.25, .75), .245  # resim karesinde yan resim dairesi
TABAN = dict(shell=.50, shellB=.50, shellC=.40, shellD=.50, vida=.5, buckle=.4, velcro=.4)  # boyalı yüz siperlik altında da kirli görünmesin
sm = lambda t: (lambda q: q * q * (3 - 2 * q))(np.clip(t, 0, 1))
Poly, birim = shapely.Polygon, M.unit
aci = lambda q: np.arctan2(q[..., 1], q[..., 0])


def disk2(p): d = birim(p - O); r = np.arccos(np.clip(np.abs(d[:, 0]), 0, 1)) / SPAN; k = r / np.maximum(np.hypot(d[:, 1], d[:, 2]), 1e-9); return d[:, 2] * k, d[:, 1] * k
def flat2(p): return np.stack(disk2(p), 1)
def uv_disk(q): return np.stack([DISK[0] + q[:, 0] * RAD, DISK[1] + q[:, 1] * RAD], 1)
def rays(q): r = np.hypot(q[:, 0], q[:, 1]); s = np.where(r > 1e-9, np.sin(r * SPAN) / np.maximum(r, 1e-9), SPAN); return np.stack([np.cos(r * SPAN), q[:, 1] * s, q[:, 0] * s], 1)
def fine(L, h=.003): L = np.asarray(L, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]; u = np.unique(np.r_[np.arange(0, s[-1], h), s]); return np.stack([np.interp(u, s, L[:, i]) for i in range(L.shape[1])], 1)
def egri(P, n=160): P = np.asarray(P, float); return S.curve(np.c_[P, np.zeros(len(P))] if P.shape[1] == 2 else P, n)[:, :P.shape[1]]
def march(f, o, d, t, n=90):
    """Işını dıştan içe ilk yüzeye indirir."""
    t = np.full(len(d), float(t))
    for _ in range(n): v = f(o + d * t[:, None]); t = t - np.clip(v, -.002, .02) * np.where(v > 0, .7, 1.0)
    return o + d * t[:, None]
def yon(f, p, e=6e-4):
    k = np.array([[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]], float); n = birim(sum(k[i] * f(p + k[i] * e)[:, None] for i in range(4))); n[np.abs(p[:, 0]) < 1e-7, 0] = 0; return birim(n)


class Govde:
    """profil: [(z, y)] orta çizgi, önden alttan tepeye ve ense altına. yan: [(x, y)] önden görünen yan çizgi, alttan tepeye. on, arka: köşelik üssü (2 elips; sayı ya da [(yükseliş açısı, üs)]). duz: [(normal, nokta)] gövdeyi kesen düz yüzler (x >= 0 yarısı). yum: çizgilerin yumuşatılması (derece). ek(d, r): son biçim."""
    def __init__(s, profil, yan, on=2.2, arka=2.2, duz=(), yum=1.5, ek=None):
        P = np.array(profil, float) - [O[2], O[1]]; t = np.unwrap(aci(P)); s.A = np.radians(np.linspace(-90, 270, 1441)); r = PchipInterpolator(t, np.hypot(*P.T))(np.clip(s.A, t[0], t[-1])); r = gaussian_filter1d(r, yum * 4, mode='nearest'); s.prof = CubicSpline(s.A, r)
        Y = np.array(yan, float) - [0, O[1]]; e = aci(Y); Y = np.vstack([Y, (Y * [-1, 1])[-2::-1]]); u = np.unwrap(aci(Y)); q = PchipInterpolator(u, np.hypot(*Y.T))(np.clip(s.A, u[0], u[-1])); q = gaussian_filter1d(q, yum * 4, mode='nearest'); q += (s.prof(np.pi / 2) - np.interp(np.pi / 2, s.A, q)) * np.exp(-((s.A - np.pi / 2) / .5) ** 2); s.yan = CubicSpline(s.A, q)
        us = lambda v: (lambda x: np.full(len(x), float(v))) if np.isscalar(v) else (lambda x, V=np.array(v, float): np.interp(x, np.radians(V[:, 0]), V[:, 1])); s.on, s.arka, s.ek = us(on), us(arka), ek
        s.duz = [(birim(np.array(n, float)), float(birim(np.array(n, float)) @ (np.array(p, float) - O))) for n, p in duz]
    def loft(s, d):
        el = np.arcsin(np.clip(d[:, 1], -1, 1)); c = np.maximum(np.hypot(d[:, 0], d[:, 2]), 1e-9); z, x = d[:, 2] / c, np.abs(d[:, 0]) / c; a = np.where(z >= 0, s.prof(el), s.prof(np.pi - el)); n = np.where(z >= 0, s.on(el), s.arka(el)); n = 2 + (n - 2) * sm((np.radians(80) - el) / .5)
        r = ((np.abs(z) / a) ** n + (x / s.yan(el)) ** n) ** (-1 / n); return r if s.ek is None else s.ek(d, r)
    def hepsi(s, d): x = np.abs(d[:, 0]); return np.stack([s.loft(d)] + [np.where((k := x * n[0] + d[:, 1] * n[1] + d[:, 2] * n[2]) > 1e-3, e / np.maximum(k, 1e-3), 9.) for n, e in s.duz])
    def R(s, d): return s.hepsi(d).min(0)


class Plan:
    """Düzlemdeki noktalar (Q) ve üçgen kenarı olması istenen çizgiler (L: ad -> nokta sıraları)."""
    def __init__(self, bare=None): self.Q, self.L, self.bare = [], {}, bare or Poly()
    def add(self, name, q, closed=False): k = len(self.Q); self.Q += [tuple(x) for x in np.asarray(q, float)]; self.L[name] = list(range(k, k + len(q))) + ([k] if closed else [])
    def weld(self, tol=1e-5):
        Q = np.array(self.Q); m = np.arange(len(Q))
        for i, j in sorted(cKDTree(Q).query_pairs(tol)): m[j] = m[i]
        u, inv = np.unique(m, return_inverse=True); self.Q = [self.Q[i] for i in u]
        for k, v in self.L.items(): v = [int(inv[i]) for i in v]; self.L[k] = v[:1] + [b for a, b in zip(v[:-1], v[1:]) if a != b]
    def halve(self, bad, rim):
        """bad(a, b) dediği kenarları ortadan böler (rim çemberindekiler çemberde kalır). -> bölünen sayısı"""
        Q = np.array(self.Q); done = {}
        for k, v in self.L.items():
            out = v[:1]
            for a, b in zip(v[:-1], v[1:]):
                e = (min(a, b), max(a, b))
                if e not in done: done[e] = len(self.Q) if bad(Q, a, b) else None; c = (Q[a] + Q[b]) / 2; self.Q += [] if done[e] is None else [tuple(c / np.hypot(*c) * rim if rim and min(np.hypot(*Q[a]), np.hypot(*Q[b])) > rim - 1e-6 else c)]
                out += [b] if done[e] is None else [done[e], b]
            self.L[k] = out
        return len(self.Q) - len(Q)
    def mesh(self, D, step, off=None, rim=RC):
        """Sınırları koruyan Delaunay: kurulmayan sınır kenarı bölünür, kurulana dek. off(Q, T): ortasına nokta eklenecek üçgenler (yüzeyin yönü orada ara değerden sapıyor)."""
        x0, y0, x1, y1 = D.bounds; gx, gy = np.meshgrid(np.arange(x0, x1, step), np.arange(y0, y1, step * .87)); gx[1::2] += step / 2; g = np.stack([gx.ravel(), gy.ravel()], 1); shapely.prepare(D); g = g[shapely.contains(D, shapely.points(g))]; E = shapely.MultiLineString([np.array(self.Q)[v] for v in self.L.values() if len(v) > 1]); shapely.prepare(E); g = g[(shapely.distance(E, shapely.points(g)) > step * .62) & ~shapely.contains(self.bare, shapely.points(g))]; self.Q += [tuple(x) for x in g]
        for _ in range(4 if off else 0):
            Q = np.array(self.Q); T = Delaunay(Q).simplices; T = T[shapely.contains(D, shapely.points(Q[T].mean(1)))]; g = Q[off(Q, T)].mean(1)
            if not len(g): break
            self.Q += [tuple(x) for x in g[~shapely.contains(self.bare, shapely.points(g))]]
        for _ in range(12):
            T = Delaunay(np.array(self.Q)).simplices; E = {(min(a, b), max(a, b)) for t in T.tolist() for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0]))}
            if not self.halve(lambda Q, a, b: (min(a, b), max(a, b)) not in E and np.linalg.norm(Q[a] - Q[b]) > 1e-4, rim): break
        Q = np.array(self.Q); T = T[shapely.contains(D, shapely.points(Q[T].mean(1)))]; a, b = Q[T[:, 1]] - Q[T[:, 0]], Q[T[:, 2]] - Q[T[:, 0]]; c = a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]; T[c > 0] = T[c > 0][:, ::-1]; way = lambda t: ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])); E = {e for t in T[np.abs(c) > 1e-9].tolist() for e in way(t)}
        for i in np.where(np.abs(c) <= 1e-9)[0]:  # doğru üstündeki üç nokta: sarımı komşusundan (atılırsa kaldırılan yüzeyde kıl payı çatlak kalır)
            if any(e in E for e in way(T[i].tolist())): T[i] = T[i][::-1]
            E |= set(way(T[i].tolist()))
        return Q, T


# ---------------------------------------------------------------- küçük ağ araçları
def rows(q, by, closed=True):
    """q çizgisinin sola kaydırılmış eşleri. Noktalar karşılıklı kalır: sıraların arası düzgün dörtgenlerle dolar; sivri uçta karşı kenara fazla yaklaşan nokta atılır."""
    d = np.diff(np.vstack([q, q[:1]]) if closed else q, axis=0); d /= np.maximum(np.linalg.norm(d, axis=1), 1e-12)[:, None]; a, b = (np.roll(d, 1, 0), d) if closed else (np.vstack([d[:1], d]), np.vstack([d, d[-1:]])); m = a + b; m = np.stack([-m[:, 1], m[:, 0]], 1); m /= np.maximum((m * m).sum(1) / 2, .4)[:, None]; E = (shapely.LinearRing if closed else shapely.LineString)(q); return [(lambda r: r[shapely.distance(E, shapely.points(r)) > abs(k) * .96])(q + m * k) if k else q for k in by]
def strip(R, N, closed=False):
    """Nokta sıraları (k, n, 3) -> üçgen şerit; sarım yönlere uyar."""
    R, N = np.asarray(R, float), np.asarray(N, float); k, n = R.shape[:2]; I = np.arange(k * n).reshape(k, n); J = np.roll(I, -1, 1) if closed else I[:, 1:]; I = I if closed else I[:, :-1]; T = np.concatenate([np.stack([I[:-1], J[:-1], J[1:]], -1).reshape(-1, 3), np.stack([I[:-1], J[1:], I[1:]], -1).reshape(-1, 3)]); V, N = R.reshape(-1, 3), birim(N.reshape(-1, 3)); g = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); T = T[np.linalg.norm(g, axis=1) > 1e-12]; g = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); return V, N, T if (g * N[T].mean(1)).sum() > 0 else T[:, ::-1]
def along(P, closed): return birim(np.roll(P, -1, 0) - np.roll(P, 1, 0) if closed else np.gradient(P, axis=0))
def side(p, n, c, closed):
    """Kenarda yüzeye teğet, açıklığa (c) bakan yön."""
    m = np.cross(along(p, closed), n); m = birim(m * np.sign(np.median(((c - p) * m).sum(1))))
    if not closed: m[np.abs(p[:, 0]) < 1e-7, 0] = 0
    return birim(m)
def loft(G, eye):
    """(istasyon, sıra, 3) ızgara -> eye noktasına bakan ağ."""
    N = np.cross(np.gradient(G, axis=0), np.gradient(G, axis=1)); k = len(G) // 2; N = N if (N[k] * (eye - G[k])).sum() > 0 else -N; return strip(G.transpose(1, 0, 2), N.transpose(1, 0, 2))
def pick(m, k): v, n, t = m; t = t[k]; u, i = np.unique(t, return_inverse=True); return v[u], n[u], i.reshape(-1, 3)
def yuzler(X, T, grup):
    """Düzgünleme öbeği başına köşe yönleri. -> (v, n, t): köşe öbek sınırında ayrılır, kenar keskin kalır. İkinci dönen: yeni köşenin eski sırası."""
    key = grup[:, None] * (len(X) + 1) + T; u, i = np.unique(key, return_inverse=True); i = i.reshape(-1, 3); o = u % (len(X) + 1); v = X[o]; g = np.cross(v[i[:, 1]] - v[i[:, 0]], v[i[:, 2]] - v[i[:, 0]]); n = np.zeros_like(v); [np.add.at(n, i[:, j], g) for j in range(3)]; return (v, birim(n), i), o
def ucgenle(q):
    """Basit çokgenin üçgenleri (kulak kesme)."""
    import mapbox_earcut as E
    q = np.asarray(q, float); return np.asarray(E.triangulate_float64(q, np.array([len(q)], np.uint32)), int).reshape(-1, 3)


# ---------------------------------------------------------------- kalıp
GOZ = {'yan': (lambda p: np.stack([0 * p[:, 0], p[:, 1], p[:, 0]], 1), (1., 0, 0), .20), 'on': (lambda p: np.stack([p[:, 0], p[:, 1], 0 * p[:, 0]], 1), (0, 0, 1.), .33), 'arka': (lambda p: np.stack([p[:, 0], p[:, 1], 0 * p[:, 0]], 1), (0, 0, -1.), .20), 'ust': (lambda p: np.stack([p[:, 0], 0 * p[:, 0] + 1.6, p[:, 1]], 1), (0, 1., 0), .30)}
class Kalip:
    """bolge: [{p: [(görünüş, noktalar)], r: köşe yuvarlaması, h: basamak, w: basamağın eni (m), mat, dik: yan yüzün malzemesi, uzun: orta çizgide uzun yaydan kapanır}]. delik: [{p, r, dep: derinlik, taban: malzeme, kare: tabanın resim karesi, lv: son gerçek oyuk düzeyi}]. yazi: [{c: (a, b), aci, en, boy, kare, mat}] yan resimde dönük dikdörtgen: kendi sık resim karesini okur."""
    def __init__(s, govde, bolge=(), delik=(), yazi=(), port=None, etek=None, mat='shell', ic=None):
        s.g, s.port, s.mat, s.ic = govde, port, mat, ic; s.etek = (lambda z, E=np.array(sorted(etek)): PchipInterpolator(E[:, 0], E[:, 1])(np.clip(z, E[0, 0], E[-1, 0]))) if etek is not None else None; s.f0 = lambda p: (lambda v, l: l - s.g.R(v / l[:, None]))(p - O, np.linalg.norm(p - O, axis=1)); s.bolge, s.delik = [], []
        s.fl = lambda p: (lambda v, l: l - s.g.loft(v / l[:, None]))(p - O, np.linalg.norm(p - O, axis=1))
        for b in bolge: b = dict(b, P=s.cokgen(b['p'], b.get('r', .004), b.get('uzun'))); b['D'] = fast.flat(b['P'], .004, .2) if b.get('h') else None; s.bolge.append(b)
        for d in delik: s.delik.append(dict(d, P=s.cokgen(d['p'], d.get('r', .003))))
        s.yazi = [dict(y, P=s.dik(y)) for y in yazi]
    def dik(s, y): c, t = np.array(y['c'], float), np.radians(y.get('aci', 0)); e, u = np.array([np.cos(t), np.sin(t)]), np.array([-np.sin(t), np.cos(t)]); a, b = y['en'] / BIR / 2, y['boy'] / BIR / 2; return Poly([c - e * a - u * b, c + e * a - u * b, c + e * a + u * b, c - e * a + u * b])
    def iz(s, goz, pts):
        if goz == 'disk': return fine(pts, .012)
        P = fine(pts); o, d, t = GOZ[goz]; q = flat2(march(s.f0, o(P), np.tile(d, (len(P), 1)), t)); k = np.abs(P[:, 0]) < 1e-7 if goz != 'yan' else np.zeros(len(P), bool); q[k] *= (RC / np.hypot(*q[k].T))[:, None]; return q
    def cokgen(s, L, r, uzun=False):
        if len(L) == 1 and L[0][0] != 'disk' and (L[0][0] == 'yan' or max(abs(L[0][1][0][0]), abs(L[0][1][-1][0])) > 1e-7): L = [(L[0][0], [*L[0][1], L[0][1][0]])]  # kapanan kenar da görünüşte düzdür
        q = np.vstack([s.iz(g, p) for g, p in L]); r = r / BIR
        if min(np.hypot(*q[0]), np.hypot(*q[-1])) > RC - .012:  # orta çizgiyi aşar: çemberin dışından kapanır
            a, b = aci(q[-1]), aci(q[0]); w = (b - a + np.pi) % (2 * np.pi) - np.pi; w = w - np.sign(w) * 2 * np.pi if uzun else w; t = a + np.linspace(0, 1, 40) * w; q = np.vstack([q, np.stack([np.cos(t), np.sin(t)], 1) * RC * 1.3])
        P = Poly(q).buffer(0); P = P.buffer(-r, quad_segs=6).buffer(2 * r, quad_segs=6).buffer(-r, quad_segs=6) if r else P; return max(P.geoms, key=lambda g: g.area) if hasattr(P, 'geoms') else P
    def H(s, q): h = np.zeros(len(q)); [np.add(h, b['h'] * np.clip(-b['D'](q[:, 0], q[:, 1]) / (b.get('w', .003) / BIR), 0, 1), out=h) for b in s.bolge if b.get('h')]; return h
    def X(s, q, h=True): d = rays(q); p = O + d * (s.g.R(d) + (s.H(q) if h else 0))[:, None]; p[np.hypot(*q.T) > RC - 1e-7, 0] = 0; return p
    def f(s, p): v = p - O; l = np.linalg.norm(v, axis=1); return l - s.g.R(v / l[:, None]) - s.H(flat2(p))
    def dibi(s, n=170):
        """Alt kenar: yüzeyde yüksekliği etek(z) olan çizgi, arkadan öne (yan resimde)."""
        A = np.linspace(np.pi, 0, n); lo, hi = np.full(n, np.radians(-78.)), np.full(n, np.radians(42.)); at = lambda e: (lambda d: O + d * s.g.R(d)[:, None])(np.stack([np.sin(A) * np.cos(e), np.sin(e), np.cos(A) * np.cos(e)], 1))
        for _ in range(40): m = (lo + hi) / 2; p = at(m); k = p[:, 1] > s.etek(p[:, 2]); hi, lo = np.where(k, m, hi), np.where(k, lo, m)
        p = at(hi); p[[0, -1], 0] = 0; q = flat2(p); q[[0, -1]] *= (RC / np.hypot(*q[[0, -1]].T))[:, None]; return q
    def even(s, L, step, corner=28):
        """Yan resim çizgisini yüzeydeki boyuna göre eşit aralıklar. Köşeler yerinde kalır, dönemeçte aralık daralır."""
        d = np.diff(L, axis=0); k = np.r_[0, np.degrees(np.abs(np.angle(np.exp(1j * np.diff(np.arctan2(d[:, 1], d[:, 0])))))), 0]; c = np.unique(np.r_[0, np.where(k > corner)[0], len(L) - 1]); k[k > corner] = 0
        u = np.r_[0, np.cumsum(np.maximum(np.linalg.norm(np.diff(s.X(L, False), axis=0), axis=1) / step, (k[:-1] + k[1:]) / 2 / np.clip(step * 4e3, 26, 60)))]; t = np.r_[np.concatenate([np.linspace(u[i], u[j], max(int(round(u[j] - u[i])), 1) + 1)[:-1] for i, j in zip(c[:-1], c[1:])]), u[-1]]; return np.stack([np.interp(t, u, L[:, i]) for i in (0, 1)], 1)
    def cizgi(s, P, step):
        """Çokgenin kenarı -> [(nokta sırası, kapalı mı)]; orta çizgiyi aşan çokgende yalnız çemberin içinde kalan yay."""
        P = shapely.geometry.polygon.orient(P); q = np.array(P.exterior.coords)[:-1]; ic = np.hypot(*q.T) < RC - 1e-6
        if ic.all(): q = s.even(np.vstack([q, q[:1]]), step)[:-1]; return [(q, True)]
        L = shapely.line_merge(shapely.LineString(np.vstack([q, q[:1]])).intersection(shapely.Point(0, 0).buffer(RC, 180))); out = []
        for l in getattr(L, 'geoms', [L]):
            c = np.array(l.coords)
            if l.geom_type == 'LineString' and l.length > .01: c[[0, -1]] *= (RC / np.hypot(*c[[0, -1]].T))[:, None]; out.append((s.even(c, step), False))
        return out

    def kur(s, p, keep, lv, uzak=False):
        """Boyalı kabuğu ekler. lv: adim (kenar aralığı, m), ic (iç nokta aralığı), bend (derece), duzey, basamak (sıra var mı), ag (delik ağzının aralığı), dudak (pah dönüşleri), kir (kırık çizgileri). -> vizör kenarı (nokta, yön), alt kenar (nokta, yön)"""
        st, L = lv['adim'], lv['duzey']; bas = lv.get('basamak', True); yay = lambda a, b, n=300: np.stack([RC * np.cos(np.linspace(a, b, n)), RC * np.sin(np.linspace(a, b, n))], 1); pl = Plan(); B = s.dibi(); arcs = []
        if s.port is not None: P = march(s.f0, *(lambda v: (np.c_[v, 0 * v[:, 0]], np.tile([0, 0, 1.], (len(v), 1))))(egri(s.port, 400)), .33); P[[0, -1], 0] = 0; V = flat2(P); V[[0, -1]] *= (RC / np.hypot(*V[[0, -1]].T))[:, None]; a0, a1, b0, b1 = aci(V[0]), aci(V[-1]), aci(B[0]) % (2 * np.pi), aci(B[-1]); ring = [yay(a0, b0)[:-1], B[:-1], yay(b1, a1)[:-1], V[::-1][:-1]]; arcs = [(a0, b0, 1.5), (b1, a1, .9)]; pl.add('vizor', s.even(V[::-1], st))
        else: b0, b1 = aci(B[0]) % (2 * np.pi), aci(B[-1]); ring = [yay(b1, b0)[:-1], B[:-1]]; arcs = [(b1, b0, 1.3)]
        pl.add('etek', s.even(B, st)); D = Poly(np.vstack(ring)).buffer(0); oyuk = []
        cz, son, duzd = [], [], []
        for i, d in enumerate(s.delik):
            if L > d.get('son', 3): continue
            for q, kap in s.cizgi(d['P'], lv['ag'] * d.get('ag', 1)):
                if L > d.get('lv', 1): cz.append(np.vstack([q, q[:1]]) if kap else q); duzd.append((q, kap, d)); continue
                oyuk.append((f'd{len(oyuk)}', d)); pl.add(oyuk[-1][0], q, kap); D = D.difference(Poly(q) if kap else s._kapat(q))
                if not kap: x, y = np.sort(aci(q[[0, -1]]) % (2 * np.pi)); x, y = (x, y) if y - x < np.pi else (y - 2 * np.pi, x); arcs = [z for a, b, k in arcs for z in (lambda o: [(a, x + o[0], k), (y + o[0], b, k)] if o else [(a, b, k)])([w for w in (0, 2 * np.pi, -2 * np.pi) if a < x + w < b])]
        # bölge kenarları: basamaklıda ayak ve üst sıra, düzde tek sıra
        for b in s.bolge:
            if L > b.get('son', 3): son.append(None); continue
            w = b.get('w', .003) / BIR; two = bas and b.get('h'); R0, R1 = [], []
            for q, kap in s.cizgi(b['P'], st * b.get('adim', 1)):
                r = rows(q, [0, w] if two else [w / 2 if b.get('h') else 0], kap)
                if not kap: r = [np.vstack([x[0] / np.hypot(*x[0]) * RC, x[1:-1], x[-1] / np.hypot(*x[-1]) * RC]) for x in r]
                R0.append((r[0], kap)); R1.append((r[-1], kap)); cz += [np.vstack([x, x[:1]]) if kap else x for x in r]
            son.append((R0, R1 if two else R0))
        for y in s.yazi:
            if L <= y.get('son', 2): cz.append(s.even(np.array(y['P'].exterior.coords), st * 1.6))
        if lv.get('kir', True) and s.g.duz:  # düz yüzlerin kırık çizgileri
            g = np.linspace(-RC, RC, 360); A, Bb = np.meshgrid(g, g, indexing='ij'); q = np.stack([A.ravel(), Bb.ravel()], 1); K = s.g.hepsi(rays(q)); w = K.argmin(0)
            for i in range(1, len(K)):
                for c in find_contours((K[i] - np.delete(K, i, 0).min(0)).reshape(A.shape), 0):
                    c = np.stack([np.interp(c[:, j], np.arange(360), g) for j in (0, 1)], 1); c = c[np.hypot(*c.T) < RC - .002]
                    if len(c) > 12: c = np.stack([gaussian_filter1d(c[:, j], 2, mode='nearest') for j in (0, 1)], 1); e = [x / np.hypot(*x) * RC for x in (c[0], c[-1])]; c = np.vstack([e[0]] * int(np.hypot(*c[0]) > RC - .02) + [c] + [e[1]] * int(np.hypot(*c[-1]) > RC - .02)); cz.append(s.even(c, st))
        c0 = shapely.Point(0, 0); W = shapely.line_merge(shapely.unary_union([shapely.LineString(l) for l in cz if len(l) > 1]).intersection(D.buffer(-.0045) | (D & c0.buffer(RC + .01, 90) - c0.buffer(RC - .007, 90)))) if cz else None; cut = [np.zeros((0, 2))]
        for i, l in enumerate(x for x in getattr(W, 'geoms', [W]) if x is not None and x.geom_type == 'LineString' and x.length > .006): q = np.array(l.coords); k = np.hypot(*q.T) > RC - .0015; q[k] *= (RC / np.hypot(*q[k].T))[:, None]; cut.append(q[k]); pl.add(f'c{i}', q)
        cut = np.vstack(cut)
        for i, (a, b, k) in enumerate(arcs):  # orta çizgi: çizgilerin çembere değdiği yerler noktadır
            e = s.even(yay(a, b), st * k); t = (aci(e) - a) % (2 * np.pi); t[0] = 0; w = (aci(cut) - a) % (2 * np.pi); m = (w > 1e-6) & (w < t[-1] - 1e-6); w = w[m]; far = np.array([len(w) == 0 or np.abs(w - x).min() > .008 for x in t]); far[[0, -1]] = True; pl.add(f'orta{i}', np.vstack([e[far], cut[m]])[np.argsort(np.r_[t[far], w])])
        pl.weld(); norm = lambda q: yon(s.f0, s.X(q, False)); egr = lambda q: yon(s.fl, s.X(q, False))
        def off(Q, T): a, b, c = Q[T].transpose(1, 0, 2); T = T[np.abs((b - a)[:, 0] * (c - a)[:, 1] - (b - a)[:, 1] * (c - a)[:, 0]) > .5 * (lv['ic'] / BIR) ** 2]; T = T[s.g.hepsi(rays(Q[T].mean(1))).argmin(0) == 0]; return T[(birim(egr(Q)[T].mean(1)) * egr(Q[T].mean(1))).sum(1) < np.cos(np.radians(lv['bend']))]
        Q, T = pl.mesh(D, lv['ic'] / BIR, off if lv.get('bend') else None); X = s.X(Q, bas); c = Q[T].mean(1); pt = shapely.points(c)
        # öbek: 0 gövde, 1.. düz yüz, 100+i basamağın yanı
        grup = s.g.hepsi(rays(c)).argmin(0) if s.g.duz else np.zeros(len(T), int); mat = np.full(len(T), s.mat, object); karo = np.full(len(T), -1)
        def icinde(R):
            k = np.zeros(len(c), bool)
            for q, kap in R: P = Poly(q) if kap else s._kapat(q); shapely.prepare(P); k |= shapely.contains(P, pt)
            return k
        for i, (b, R) in enumerate(zip(s.bolge, son)):
            if R is None: continue
            a, u = icinde(R[0]), icinde(R[1]) if R[1] is not R[0] else None; mat[a] = b.get('mat', s.mat)
            if u is not None: k = a & ~u; grup[k] = 100 + i; mat[k] = b.get('dik') or mat[k]
        for i, y in enumerate(s.yazi):
            if L <= y.get('son', 2): shapely.prepare(y['P']); k = shapely.contains(y['P'], pt); karo[k] = i
        for i, (q, kap, d) in enumerate(duzd):  # uzak düzeyde delik düz koyu yama (petekliyse petek resmi)
            k = icinde([(q, kap)]); pet = d.get('taban') == 'petek'; mat[k] = 'petek' if pet else d.get('uzak', 'liner'); karo[k] = 1000 + i if pet else -1
        N0 = {0: yon(s.fl, s.X(Q, False))} if s.g.duz else {0: norm(Q)}; [N0.__setitem__(i + 1, np.tile(n, (len(Q), 1))) for i, (n, _) in enumerate(s.g.duz)]
        for m in dict.fromkeys(mat):
            for y in dict.fromkeys(karo[mat == m]):
                k = (mat == m) & (karo == y); (v, n, t), o = yuzler(X, T[k], grup[k]); gg = np.zeros(len(v), int); gg[t.ravel()] = np.repeat(grup[k], 3)
                for j, nn in N0.items(): w = gg == j; n[w] = nn[o[w]]
                n[np.abs(v[:, 0]) < 1e-7, 0] = 0; n = birim(n); uv = [uv_disk(Q[o])] * 2 if y < 0 else s._kare(s.yazi[y] if y < 1000 else dict(c=duzd[y - 1000][0].mean(0), en=.10, boy=.05, kare=duzd[y - 1000][2]['kare']), Q[o]); p.add((v, n, t), m, keep, w='head', uv=uv[0]); g = M.mirror((v, n, t)); p.add(g, m, keep, w='head', uv=uv[1])
        for ad, d in oyuk: s._oyuk(p, pl.L[ad], d, Q, X, norm(Q), keep, lv)
        if s.ic:  # içi görünen çene barı: aynı ağın içe alınmış eşi
            I = s.cokgen(s.ic['p'], 0); shapely.prepare(I); k = shapely.contains(I, pt); Xi = X - rays(Q) * s.ic['kal']; Xi[np.hypot(*Q.T) > RC - 1e-7, 0] = 0; (v, n, t), _ = yuzler(Xi, T[k][:, ::-1], np.zeros(k.sum(), int)); n[np.abs(v[:, 0]) < 1e-7, 0] = 0; p.both((v, birim(n), t), s.ic.get('mat', 'liner'), keep, w='head')
        N = norm(Q); e = pl.L['etek']; r = (X[e], N[e]); return ((X[pl.L['vizor'][::-1]], N[pl.L['vizor'][::-1]]) if s.port is not None else None), r
    def _kapat(s, q): a, b = aci(q[-1]), aci(q[0]); w = (b - a + np.pi) % (2 * np.pi) - np.pi; t = a + np.linspace(0, 1, 40) * w; return Poly(np.vstack([q, np.stack([np.cos(t), np.sin(t)], 1) * RC * 1.3])).buffer(0)
    def _kare(s, y, q):
        """Yazı karesinin uv'si (sol, sağ yan): yazı iki yanda da soldan sağa okunur."""
        c, t = np.array(y['c'], float), np.radians(y.get('aci', 0)); a = ((q - c) @ [np.cos(t), np.sin(t)]) / (y['en'] / BIR) + .5; b = ((q - c) @ [-np.sin(t), np.cos(t)]) / (y['boy'] / BIR) + .5; x, yy, w, h = y['kare']; f = lambda u: np.stack([x + w * np.clip(u, 0, 1), yy + h * np.clip(b, 0, 1)], 1); return [f(1 - a), f(a)]
    def _oyuk(s, p, L, d, Q, X, N, keep, lv):
        kap = L[0] == L[-1]; i = L[:-1] if kap else L; x, n = X[i], N[i]; c = x.mean(0) * ([1, 1, 1] if kap else [0, 1, 1]); w = -birim(n * .6 + birim(n.mean(0) * ([1, 1, 1] if kap else [0, 1, 1])) * .4); w = birim(w + np.array(d.get('egim', (0, 0, 0)), float)); m = side(x, n, c, kap); m = birim(m - (m * w).sum(1)[:, None] * w); r = d.get('pah', .0016); A = [np.radians(a) for a in lv['dudak']]; dep = d.get('dep', .013); dar = d.get('dar', .0)
        R = [x + m * (r * np.sin(a)) + w * (r * (1 - np.cos(a))) for a in A] + [x + m * (r + dar) + w * dep]; Nn = [n * np.cos(a) + m * np.sin(a) for a in A] + [m]; two = lambda g, mt, uv=None: [p.add(q, mt, keep, w='head', uv=uv) for q in (g, M.mirror(g))]
        if d.get('taban') == 'yok': Xi = X[i] - rays(Q[i]) * s.ic['kal']; Xi[np.abs(x[:, 0]) < 1e-7, 0] = 0; R[-1] = Xi
        k = len(A); two(strip(R[:k], Nn[:k], kap), d.get('agiz', s.mat), None) if k > 1 else None; two(strip(R[k - 1:] if k > 1 else [x, R[-1]], [m, m], kap), d.get('duvar', 'liner'))
        if d.get('taban') == 'yok': return
        q = Q[i]; T = ucgenle(q); v = R[-1]; g = np.cross(v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]]); T = T[np.linalg.norm(g, axis=1) > 1e-10]; g = np.cross(v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]]); T = np.where(((g * -w[T].mean(1)).sum(1) < 0)[:, None], T[:, ::-1], T); tb = d.get('taban', 'liner'); uv = None
        if tb in ('mesh', 'petek'): e = birim(np.cross([0, 1, 0], -w.mean(0))); u = np.cross(-w.mean(0), e); uv = np.stack([(v - c) @ e, (v - c) @ u], 1); uv = uv + .5 if tb == 'mesh' else np.array(d['kare'][:2]) + np.clip(uv / np.array([.10, .05]) + .5, 0, 1) * np.array(d['kare'][2:])
        two((v, -w, T), tb, uv)


# ---------------------------------------------------------------- kenar, dolgu, yastık
def serit(p, P, m, n, kesit, mat, keep, kap=False, uv=None):
    """Kenar boyunca kesit süpürür. kesit: [(m boyunca, n boyunca, yön m, yön n)]; art arda aynı yerde iki satır keskin kenardır. -> son sıra"""
    R = [P + m * a + n * b for a, b, _, _ in kesit]; N = [m * a + n * b for _, _, a, b in kesit]
    for i in range(len(kesit) - 1):
        if kesit[i][:2] != kesit[i + 1][:2]: p.both(strip([R[i], R[i + 1]], [N[i], N[i + 1]], kap), mat, keep, w='head')
    return R[-1]
def tabla(T, th): T = np.array(sorted(T), float); return PchipInterpolator(T[:, 0], T[:, 1:])(np.clip(th, T[0, 0], T[-1, 0]))
# Vizörün içi, önden bakışta açıya göre (90 üst, 0 yan, -90 çene): yüzde değdiği yer (boyuna eksen çevresinde açı, yükseklik), yastığın sırtı (değme yerinden dışa, öne, yukarı), kenarın içe dönüşü (geri).
DOLGU = [(90, 0, 1.7040, .000, .0130, -.0060, .017), (65, 14, 1.7035, .000, .0125, -.0060, .017), (45, 33, 1.7000, .004, .0110, -.0050, .017), (32, 50, 1.6905, .009, .0100, -.0030, .018), (20, 63, 1.6750, .012, .0110, 0, .020), (8, 70, 1.6550, .013, .0130, 0, .021), (-5, 71, 1.6300, .014, .0150, 0, .021), (-15, 68, 1.6080, .014, .0170, 0, .020), (-25, 61, 1.5890, .014, .0180, 0, .019), (-36, 51, 1.5720, .012, .0180, .002, .018), (-46, 36, 1.5480, .004, .0230, .012, .020), (-60, 20, 1.5400, .001, .0250, .016, .021), (-90, 0, 1.5380, .000, .0260, .018, .022)]
def dolgu(p, rim, n, Kf, keep, at, tablo=DOLGU, sira=2):
    """Vizör kenarından yüze inen astar: alın bandı, yanak yastıkları, çene barının içi. at: istasyon açıları."""
    a = np.degrees(np.arctan2(rim[:, 1] - 1.640, rim[:, 0]))[::-1]; at = np.asarray(at, float); E = np.stack([np.interp(at, a, (rim - n * .0030)[::-1, k]) for k in range(3)], 1); T = tabla(tablo, at); aa = np.radians(T[:, 0]); D = Kf.P(aa, T[:, 1]); o = np.stack([np.sin(aa), 0 * aa, np.cos(aa)], 1); C = D + np.stack([np.sin(aa), 0 * aa, 0 * aa], 1) * T[:, 2:3] + np.stack([0 * aa, T[:, 4], T[:, 3]], 1); W = E * .72 + C * .28; W[:, 2] = np.minimum(E[:, 2] - T[:, 5], W[:, 2]); G = np.stack([E, W, C, D + o * .0005] + ([D - o * .006] if sira > 1 else []), 1); G[[0, -1], :, 0] = 0
    if sira > 1: G = np.array([S.curve(g, 4 * sira + 1) for g in G])
    p.both(loft(G, np.array([0, 1.640, .3])), 'pad', keep, w='head')
def yastik(p, U, n, Kf, keep, r=.0085, ic=.012, yuk=.004, dik=.020, acik=False):
    """Boyun yastığı: alt kenarın içini dolanan rulo (yalnız yakında) ve ondan başa çıkan astar. U: alt fitilin iç sırası (arkadan öne), n: yüzey yönü. acik: rulo çenede birleşmez."""
    if keep != 1: k = np.unique(np.r_[np.arange(0, len(U), 2 if keep == 7 else 3), len(U) - 1]); U, n = U[k], n[k]
    orta = [0] if acik else [0, -1]; h = n * [1, 0, 1]; h[orta, 0] = 0; h = birim(h); C = U - h * ic + [0, yuk, 0]; C[orta, 0] = 0; q = C - h * r * .6 + [0, r * .5, 0] if keep == 1 else C; a = np.arctan2(q[:, 0], q[:, 2] - Kf.ZO); T = Kf.P(a, q[:, 1] + dik, .0005); T[orta, 0] = 0; yon_ = lambda k: np.tile([0, -1., 0], (k, len(U), 1))
    if keep == 1: F = np.vstack([C[::-1], (C * [-1, 1, 1])[1:]]) if acik else np.vstack([C, (C * [-1, 1, 1])[-2:0:-1]]); p.add(M.sweep(F, r, 7, closed=not acik, up=(0, 1, 0)), 'pad', keep, w='head')
    R = [q, q * .45 + T * .55 + [0, .002, 0], T] if keep == 1 else [q, T]; p.both(strip([U + [0, .001, 0], C], yon_(2)), 'liner', keep, w='head'); p.both(strip(R, yon_(len(R))), 'liner', keep, w='head'); return C


# ---------------------------------------------------------------- siperlik
SU, SR = .185, .110  # resim karesinin yarı eni (m) ve açının metreye çarpanı (u = açı x SR)
def siperlik(p, s, v, keep, adim, ic, alt=True, kare=(.51, .51, .48, .48), kat=2):
    """Siperlik: kabuğun z0'daki kesiti öne uzatılır, geride kabuğu izleyerek kollara iner. Düzlemi (açı, z): açı 0 tepe, 90 yan. v: dis [(açı, z)] ön ortadan arka ortaya kenar; kiris [([(z, açı)], yükseklik)] kırık çizgileri ve oradaki yükseklik (sirt: ortadaki); kenar: dış kenardaki yükseklik; yuk [(z, dy)], yas [(z, k)] yassılık, gen [(z, k)] en; bolge [{p: [(açı, z)], mat}]; delik [[(açı, z)]]; kal: kalınlık."""
    Y0, z0 = v.get('eksen', 1.690), v['z0']; fz = np.linspace(.0, z0, 60); fa = np.radians(np.linspace(0, 125, 90)); A, Z = np.meshgrid(fa, fz, indexing='ij'); o = np.stack([0 * A, 0 * A + Y0, Z], -1).reshape(-1, 3); d = np.stack([np.sin(A), np.cos(A), 0 * A], -1).reshape(-1, 3); g = np.linalg.norm(march(s.f, o, d, .20) - o, axis=1).reshape(A.shape); from scipy.interpolate import RectBivariateSpline; G = RectBivariateSpline(fa, fz, g, s=2e-6)
    ip = lambda L, x: PchipInterpolator(*np.array(L, float).T)(np.clip(x, L[0][0], L[-1][0])) if len(L) > 1 else np.full(len(x), float(L[0][1])); yuk, yas, gen = v.get('yuk', [(0, 0)]), v.get('yas', [(0, 1)]), v.get('gen', [(0, 1)]); kir = v.get('kiris', []); dis = np.array(v['dis'], float); D0 = egri(np.c_[np.radians(dis[:, 0]) * SR, dis[:, 1]], 400) if v.get('yumusak', True) else fine(np.c_[np.radians(dis[:, 0]) * SR, dis[:, 1]]); D0[[0, -1], 0] = 0
    def H(a, z):
        if not kir: return np.full(len(a), v.get('sirt', 0.))
        K = np.stack([np.zeros(len(a))] + [np.radians(np.interp(z, *np.array(L, float).T)) for L, _ in kir] + [np.full(len(a), np.radians(120))], 1); h = np.array([v.get('sirt', 0.)] + [h for _, h in kir] + [v.get('kenar', 0.)]); j = np.clip((K <= a[:, None] + 1e-9).sum(1) - 1, 0, len(h) - 2); i = np.arange(len(a)); t = np.clip((a - K[i, j]) / np.maximum(K[i, j + 1] - K[i, j], 1e-6), 0, 1); f = h[j] * (1 - t) + h[j + 1] * t; return f * sm((z - v.get('hz', .085)) / .03)
    def L3(q, off=0):
        a, z = np.abs(q[:, 0]) / SR, q[:, 1]; r = G(np.clip(a, 0, fa[-1]), np.clip(z, 0, z0), grid=False) + v.get('ac', .0035) + H(a, z); x, y = np.sin(a) * r, np.cos(a) * r; top = G(0 * a, np.clip(z, 0, z0), grid=False); k = ip(yas, z); y = top - (top - y) * k; return np.stack([x * ip(gen, z), Y0 + y + ip(yuk, z), z], 1)
    alan = Poly(np.vstack([D0, [[-.02, D0[-1, 1]], [-.02, D0[0, 1]]]])).buffer(0); hol = [Poly(np.array([(np.radians(a) * SR, z) for a, z in h])).buffer(-.0016).buffer(.0016, quad_segs=3) for h in v.get('delik', [])]; D = Poly(np.vstack([D0, D0[:1]])).buffer(0); say = lambda q: np.stack([np.zeros(len(q))] + [np.degrees(q[:, 0] / SR) > np.interp(q[:, 1], *np.array(L, float).T) for L, _ in kir], 0).sum(0).astype(int)
    def duz(L, st, k=26):  # kenarı uzunluğa ve dönüşe göre böler
        P = L3(L); u = np.linalg.norm(np.diff(P, axis=0), axis=1) / st; d = np.diff(L, axis=0); t = np.degrees(np.abs(np.angle(np.exp(1j * np.diff(np.arctan2(d[:, 1], d[:, 0])))))) / k; t = np.r_[t[:1] * 0, t]; w = np.r_[0, np.cumsum(np.maximum(u, t))]; q = np.linspace(0, w[-1], max(int(round(w[-1])), 2) + 1); return np.stack([np.interp(q, w, L[:, i]) for i in (0, 1)], 1)
    E = duz(D0, adim); Dk = Poly(np.vstack([E, E[:1]])).buffer(0); halka = []
    for h in hol: c = duz(np.array(h.exterior.coords), adim * .8, 50)[:-1]; halka.append(c); Dk = Dk.difference(Poly(c))
    def ag(ic, bol):
        pl = Plan(); pl.add('dis', E); [pl.add(f'h{i}', c, True) for i, c in enumerate(halka)]; C = [np.array([(np.radians(a) * SR, z) for z, a in fine(L, 1.5)]) for L, _ in kir]; C += [np.vstack([q := np.array([(np.radians(a) * SR, z) for a, z in b['p']]), q[:1]]) for b in bol]
        W = shapely.line_merge(shapely.unary_union([shapely.LineString(fine(c)) for c in C]).intersection(Dk.buffer(-.0012) | (Dk & shapely.box(-.001, 0, .0012, .5)))) if C else None; orta = []
        for i, l in enumerate(x for x in getattr(W, 'geoms', [W]) if x is not None and x.geom_type == 'LineString' and x.length > .004): q = duz(np.array(l.coords), adim * 1.25); k = q[:, 0] < .0016; q[k, 0] = 0; orta += list(q[k, 1]); pl.add(f'c{i}', q)
        z = np.unique(np.r_[np.linspace(E[0, 1], E[-1, 1], max(int(abs(E[0, 1] - E[-1, 1]) / adim / 1.3), 2) + 1), orta]); z = z[np.r_[True, np.diff(z) > .003]]; z[-1] = max(E[0, 1], E[-1, 1]); pl.add('orta', np.stack([0 * z, z], 1)); pl.weld(); Q, T = pl.mesh(Dk, ic, rim=0); X = L3(Q); X[Q[:, 0] < 1e-9, 0] = 0; g = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]); T = T[:, ::-1] if g[:, 1].sum() < 0 else T; return Q, T, X, pl
    Q, T, X, pl = ag(ic, v.get('bolge', [])); c = Q[T].mean(1); gr = say(c); (V, N, t), o_ = yuzler(X, T, gr); mat = np.full(len(T), v.get('mat', 'shellB'), object); pt = shapely.points(c)
    for b in v.get('bolge', []): mat[shapely.contains(Poly([(np.radians(a) * SR, z) for a, z in b['p']]).buffer(0), pt)] = b['mat']
    if not v.get('sivri'): N[V[:, 0] < 1e-9, 0] = 0; N = birim(N)
    x, y, w, h = kare; zz = v.get('sz', (.03, .27)); uvf = lambda q, k: np.stack([x + w * (.5 + k * q[:, 0] / SU / 2), y + h * np.clip((q[:, 1] - zz[0]) / (zz[1] - zz[0]), 0, 1)], 1)
    for m in dict.fromkeys(mat): k = mat == m; u, i = np.unique(t[k], return_inverse=True); a = (V[u], N[u], i.reshape(-1, 3)); p.add(a, m, keep, w='head', uv=uvf(Q[o_[u]], 1)); p.add(M.mirror(a), m, keep, w='head', uv=uvf(Q[o_[u]], -1))
    # alt yüz ve kenar
    n0 = np.zeros_like(X); g = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]); [np.add.at(n0, T[:, j], g) for j in range(3)]; n0[Q[:, 0] < 1e-9, 0] = 0; n0 = birim(n0); kal = v.get('kal', .0028); kk = lambda q: kal * (.45 + .55 * sm(shapely.distance(D.boundary, shapely.points(q)) / .012))
    for ad, L in pl.L.items():
        if ad != 'dis' and ad[0] != 'h': continue
        kap = L[0] == L[-1]; i = L[:-1] if kap else L; a, n, th = X[i], n0[i], (.0024 if v.get('kal', .0028) < .004 else kal * .8); c0 = (Q[i].mean(0) if kap else np.array([.02, .12])); e = Q[i] - c0; q = Q[i] + (np.array([e[:, 0], e[:, 1]]).T / np.linalg.norm(e, axis=1)[:, None]) * 1e-3 * (-1 if kap else 1); mm = side(a, n, L3(np.maximum(q, [0, 0])), kap); b = a - n * th
        if not kap: mm = np.where((mm * 1.0)[:, 2:] * 0 + 1 > 0, side(a, n, np.array([0, 1.70, .5]), False) if False else mm, mm)
        p.both(strip([a, a + mm * th * .3 - n * th * .5, b], [n * .5 + mm, mm, mm - n * .5], kap), 'shellC' if v.get('biye') else 'plastic', keep, w='head') if kat > 1 else p.both(strip([a, b], [mm, mm], kap), 'plastic', keep, w='head')
    if alt: b = X - n0 * np.where(np.isin(np.arange(len(X)), sum([pl.L[k] for k in pl.L if k == 'dis' or k[0] == 'h'], [])), .0024 if kal < .004 else kal * .8, kal)[:, None]; (V, N, t), _ = yuzler(b, T[:, ::-1], gr); N[V[:, 0] < 1e-9, 0] = 0; p.both((V, birim(N), t), 'plastic', keep, w='head')
    return L3
def vida(p, c, n, r, keep=(1, 7), mat='vida', kind='pivot', orta=False):
    ek = p.add if orta else p.both
    for k in keep: ek(M.bolt(c, n, r, kind=kind, seg=12 if r > .006 else 8) if k == 1 else M.lathe([(r, -r * .3), (r, r * .28), (r * .7, r * .42), (0, r * .42)], c, n, 8, crease=30), mat, k, w='head')


# ---------------------------------------------------------------- delik biçimleri (görünüş düzleminde)
def oval(x, y, L, W, deg=0, n=10):
    """İki ucu yuvarlak yarık: merkez, boy, en, dönme."""
    t = np.linspace(-np.pi / 2, np.pi / 2, n); r = W / 2; q = np.vstack([np.c_[L / 2 - r + r * np.cos(t), r * np.sin(t)], np.c_[-L / 2 + r - r * np.cos(t), -r * np.sin(t)]]); a = np.radians(deg); return [(x + u * np.cos(a) - v * np.sin(a), y + u * np.sin(a) + v * np.cos(a)) for u, v in q]
def kama(P0, P1, w0, w1, egik=0.0):
    """İki nokta arasında eni değişen yarık; egik: uçların eğimi (m)."""
    a, b = np.array(P0, float), np.array(P1, float); e = birim(b - a); n = np.array([-e[1], e[0]]); return [tuple(a + n * w0 / 2 - e * egik), tuple(b + n * w1 / 2 - e * egik), tuple(b - n * w1 / 2 + e * egik), tuple(a - n * w0 / 2 + e * egik)]


# ---------------------------------------------------------------- gözlük kayışı
KAYIS = (.51, .355, .48, .105)  # resim karesinde yarım kayış: iki yan aynı resmi okur, yazı ikisinde de düz
def kayis(p, f, yol, uc, hw, kat, seri=((1, 27, 5), (7, 15, 3), (5, 9, 2)), pay=(.0026, .0042, .0062), eksen=.02):
    """Gergin kayış: kolun ucundan (uc) enseye, kabuğun üstünden. Her sıranın yatay kesiti kabuğun ve kol ucunun dışbükey örtüsüdür: çukura girmez, havada da sallanmaz. yol: [(z, orta çizginin yüksekliği)] arkadan öne. kat: kenar kalınlığı."""
    a = np.radians(np.linspace(0, 128, 240)); d = np.stack([np.sin(a), 0 * a, -np.cos(a)], 1); Z, Y = np.array(yol, float).T; mer = lambda z: PchipInterpolator(Z, Y)(np.clip(z, Z[0], Z[-1])); x, y, w, h = KAYIS
    for i, (keep, n, m) in enumerate(seri):
        G = []
        for e in np.linspace(-1, 1, m):
            hh = np.full(len(a), mer(-.09))
            for _ in range(3): q = march(f, np.stack([0 * a, hh + e * hw, 0 * a + eksen], 1), d, .17); hh = mer(q[:, 2])
            r = np.linalg.norm(q[:, [0, 2]] - [0, eksen], axis=1); k = q[:, 2] < uc[2] - .004; r = np.maximum(r, gaussian_filter1d(r, 5)); g = np.stack([d[:, 0] * (r + pay[i]), d[:, 2] * (r + pay[i]) + eksen], 1)[k]; g = np.vstack([g, [uc[0], uc[2]]]); C = np.array(shapely.MultiPoint(np.vstack([g, g * [-1, 1]])).convex_hull.exterior.coords)[:-1]; C = C[(C[:, 0] >= -1e-9) & (C[:, 1] <= uc[2] + 1e-9)]; C = C[np.argsort(np.arctan2(C[:, 0], -(C[:, 1] - eksen)))]; C[0, 0] = 0; C = fine(C, .002); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; t = np.linspace(0, s[-1], n); P = np.stack([np.interp(t, s, C[:, j]) for j in (0, 1)], 1); yy = mer(P[:, 1]) + e * hw; b = sm((P[:, 1] - uc[2] + .03) / .03); G.append(np.stack([P[:, 0], yy * (1 - b) + (uc[1] + e * hw) * b, P[:, 1]], 1))
        G = np.stack(G, 1); c = np.cross(np.gradient(G, axis=0), np.gradient(G, axis=1)); c *= np.sign((c * (G - [0, 1.65, eksen])).sum(2, keepdims=True)); c[0, :, 0] = 0; c = birim(c); v = np.linspace(0, 1, m); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(G[:, m // 2], axis=0), axis=1))]; u = 1 - s / s[-1]; L = [(strip(G.transpose(1, 0, 2), c.transpose(1, 0, 2)), np.stack([np.tile(u, m), np.repeat(v, n)], 1))]
        if keep != 5:
            for j, k in ((0, -1), (m - 1, 1)): L.append((strip([G[:, j], G[:, j] - c[:, j] * kat], np.tile([0, float(k), 0], (2, n, 1))), np.stack([np.tile(u, 2), np.full(2 * n, float(j > 0))], 1)))
        for q, t in L: p.add(q, 'strap', keep, w='head', uv=np.stack([x + w * t[:, 0], y + h * t[:, 1]], 1)); p.add(M.mirror(q), 'strap', keep, w='head', uv=np.stack([x + w * (1 - t[:, 0]), y + h * t[:, 1]], 1))
    return p


# ---------------------------------------------------------------- açık kask: kenar, çene kayışı, kadran
def dudak(p, E, En, Kf, keep, i, kesit=None, kal=.026, dik=(.016, .040)):
    """Açık kaskın alt kenarı: kabuğun koyu biyesi, köpüğün alt yüzü, başa değen yastık. E: kenar (arkadan öne). kal: köpüğün eni; dik: yastığın yüksekliği (önde, arkada). Dört yüz birbirine kapalıdır: kabukla baş arasından ışık geçmez."""
    kesit = kesit or ([(-.0050, -.0002, -1, .3), (-.0044, .0012, -.4, .9), (.0004, .0014, .3, 1), (.0024, -.0002, .9, .4), (.0026, -.0046, 1, -.2)], [(-.0050, -.0002, -.5, .9), (.0010, .0014, .5, .9), (.0026, -.0046, 1, 0)], [(-.0050, .0006, -.2, 1), (.0026, -.0040, .8, .4)])[i]
    m = side(E, En, E + [0, -.1, 0], False); U = serit(p, E, m, En, kesit, 'rubber', keep); a = np.arctan2(U[:, 0], U[:, 2] - Kf.ZO); y = U[:, 1]; d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); r = np.hypot(U[:, 0], U[:, 2] - Kf.ZO); g = np.minimum(np.maximum(r - Kf.r(a, y + .004) - .0085, .004), kal); C = U - d * g[:, None] + np.array([0, .0035, 0]); h = dik[0] + (dik[1] - dik[0]) * sm((np.abs(np.degrees(a)) - 70) / 80); D = Kf.P(a, y + h, .0006); K_ = C * .45 + D * .55 + d * .0035; q = [U, C, K_, D]; [x.__setitem__(([0, -1], 0), 0) for x in q[1:]]
    if keep != 1: k = np.unique(np.r_[np.arange(0, len(U), 2), len(U) - 1]); U, C, K_, D, d = U[k], C[k], K_[k], D[k], d[k]
    up = np.tile([0, -1., 0], (len(U), 1)); p.both(strip([U, C], [up, up]), 'foam', keep, w='head'); p.both(strip([C, K_, D], [up - d * .8, up * .6 - d * .8, up * .8 - d * .6]) if keep == 1 else strip([C, D], [up * .7 - d * .8] * 2), 'pad', keep, w='head')
class Dokuma:
    """Başa gergin oturan dokuma kayış. yol: iki ucu sabit nokta sırası; arası yüzeyin üstünde en kısa yola çekilir."""
    def __init__(s, Kf): from jf import cloth as C; s.S = C.Surface(*Kf.ten)
    def yol(s, P, n=33, pay=.0022, tur=90):
        P = np.array(P, float); Q = fine(P, .001); t = np.linspace(0, len(Q) - 1, n); Q = np.stack([np.interp(t, np.arange(len(Q)), Q[:, i]) for i in range(3)], 1); a, b = Q[0].copy(), Q[-1].copy()
        for _ in range(tur): Q[1:-1] = Q[1:-1] * .3 + (Q[:-2] + Q[2:]) * .35; Q = s.S.push(Q, pay); Q[0], Q[-1] = a, b
        return Q
    def serit(s, p, Q, en, n, keep, mat='velcro', kal=.0016, pay=.0020, orta=False):
        """orta: son nokta x = 0'dadır, öteki yarıyla birleşir."""
        t = np.linspace(0, len(Q) - 1, n); Q = np.stack([np.interp(t, np.arange(len(Q)), Q[:, i]) for i in range(3)], 1); q, tr, b, _ = s.S.near(Q); N = birim(s.S.carry(s.S.N, tr, b)); T = birim(np.gradient(Q, axis=0)); N = birim(N - (N * T).sum(1)[:, None] * T); W = birim(np.cross(T, N)); 
        if orta: W[-1, 0] = N[-1, 0] = 0; W, N = birim(W), birim(N)
        A, B_ = (s.S.push(Q + W * k * en / 2, pay) for k in (-1, 1)); C = s.S.push(Q, pay) + N * .0004
        if orta: A[-1, 0] = B_[-1, 0] = C[-1, 0] = 0
        p.both(strip([A + N * kal, C + N * kal, B_ + N * kal], [N - W * .25, N, N + W * .25]), mat, keep, w='head')
        if keep == 1: [p.both(strip([e + N * kal, e - N * .0006], [W * k, W * k]), mat, keep, w='head') for e, k in ((A, -1), (B_, 1))]
        return Q, N, W, T
def kutu(p, c, ex, ez, ol, mat, keep, pah=.0012, yan=True):
    """Pahlı kutu: ex boyuna, ez dışa bakan yön; ol: (boy, en, yükseklik)."""
    ez = birim(np.array(ez, float)); ex = birim(np.array(ex, float) - ez * (np.array(ex, float) @ ez)); ey = np.cross(ez, ex); a, b, h = ol[0] / 2, ol[1] / 2, ol[2]; f = lambda i, j, k, z: c + ex * i * (a - k) + ey * j * (b - k) + ez * z; ust = [f(i, j, pah, h) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; orta = [f(i, j, 0, h - pah) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; alt = [f(i, j, 0, 0) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; V, T = [], []
    for q in [ust] + [[orta[i], orta[(i + 1) % 4], ust[(i + 1) % 4], ust[i]] for i in range(4)] + [[alt[i], alt[(i + 1) % 4], orta[(i + 1) % 4], orta[i]] for i in range(4)]: k = len(V); V += q; T += [(k, k + 1, k + 2), (k, k + 2, k + 3)]
    V, T = np.array(V), np.array(T); g = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); o = V[T].mean(1) - (c + ez * h * .3); T = np.where(((g * o).sum(1) < 0)[:, None], T[:, ::-1], T); g = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); N = np.zeros_like(V); [np.add.at(N, T[:, i], g) for i in range(3)]; (p.both if yan else p.add)((V, birim(N), T), mat, keep, w='head')
def cene_kayisi(p, Kf, on=(58, 1.6900), arka=(130, 1.6420), kulak=(75.5, 1.5800), cene=(0, 1.5105, .0960), en=.0150):
    """Çene kayışı: önden ve arkadan inen iki kol kulağın altındaki sürgüde birleşir, tek kayış çenenin altından geçer; tokası solda. Yerler (açı, yükseklik)."""
    d = Dokuma(Kf); at = lambda q, o=.0026: Kf.P(np.radians(q[0]), q[1], o); sr = at(kulak, .0030); A, B_, C = d.yol([at(on), at((66, 1.6300)), sr]), d.yol([at(arka), at((108, 1.6000)), sr]), d.yol([sr, at((60, 1.5560)), np.array([.034, 1.5250, .088]), np.array(cene)], 41)
    for keep, n in ((1, (9, 9, 13)), (7, (5, 5, 7)), (5, (3, 3, 4))): [d.serit(p, q, en, k, keep, orta=o) for q, k, o in zip((A, B_, C), n, (False, False, True))]
    q, tr, b, _ = d.S.near(sr[None]); N = birim(d.S.carry(d.S.N, tr, b))[0]; e = birim(C[4] - A[-5]); [kutu(p, sr + N * .0012, e, N, (.0150, .0200, .0042), 'buckle', k) for k in (1, 7)]
    k = int(len(C) * .62); q, tr, b, _ = d.S.near(C[k:k + 1]); N = birim(d.S.carry(d.S.N, tr, b))[0]; e = birim(C[k + 1] - C[k - 1]); [kutu(p, C[k] + N * .0012, e, N, (.0300, .0190, .0068), 'buckle', j, .0018, False) for j in (1, 7)]; kutu(p, C[k] + N * .0075, e, N, (.0110, .0100, .0016), 'vida', 1, .0006, False)
def kadran(p, Kf, y=1.5840, r=.0135, pay=.0095):
    """Ensedeki sıkma kadranı ve iki kolu."""
    c = Kf.P(np.pi, y, pay)[()]; c[0] = 0; n = birim(np.array([0, -.22, -1.])); t = np.linspace(0, 2 * np.pi, 25)[:-1]; ex, ey = np.array([1., 0, 0]), np.cross(n, [1., 0, 0])
    halka = lambda rr, h, m=24, tir=0.: np.stack([c + n * h + (ex * np.cos(a) + ey * np.sin(a)) * (rr - tir * (i % 2)) for i, a in enumerate(np.linspace(0, 2 * np.pi, m + 1)[:-1])]); dis = lambda P: birim(P - c - n * ((P - c) @ n)[:, None])
    for keep, m, tir in ((1, 24, .0011), (7, 10, 0)):
        a, b, i = halka(r, -.004, m, tir), halka(r, .0052, m, tir), halka(r * .80, .0066, m); q = halka(r * .52, .0058, m); up = np.tile(n, (m, 1)); p.add(strip([a, b], [dis(a), dis(b)], True), 'plastic', keep, w='head'); p.add(strip([b, i], [dis(b) * .5 + up, dis(i) * .3 + up], True), 'plastic', keep, w='head'); p.add(strip([i, q], [up - dis(i) * .3, up], True), 'vida', keep, w='head'); T = np.array([(0, j, j + 1) for j in range(1, m - 1)]); g = np.cross(q[1] - q[0], q[2] - q[0]) @ n; p.add((q, up, T if g > 0 else T[:, ::-1]), 'vida', keep, w='head')
    aa = np.radians(np.linspace(172, 118, 7)); yy = np.linspace(y, y + .034, 7); G = [Kf.P(aa, yy + k * .0055, .0075) for k in (1, -1)]; o = np.stack([np.sin(aa), 0 * aa, np.cos(aa)], 1); [p.both(strip(G, [o, o]) if k == 1 else strip([g_[::2] for g_ in G], [o[::2], o[::2]]), 'plastic', k, w='head') for k in (1, 7)]


# ---------------------------------------------------------------- yontulan kask (jf/heykel.py)
SEVIYE = ((1, 1), (7, 2), (5, 3))  # keep işareti, düzey (1 yakın, 2 orta, 3 uzak): her düzey kendi alanından ayrı yontulur
MD = lambda v: np.stack([np.clip((v[:, 2] + .15) * 2, 0, 1), np.clip((v[:, 1] - 1.4) * 2, 0, 1)], 1)  # delikli yüz: uv yarım metredir
def _yazi(d, p):
    """Yazı karesinin kendi eksenlerinde yeri (-.5..5). d: dict(c, en, boy, kare, aci, yon). yon 'yan': c = (z, y), iki yanda da düz okunur; 'arka', 'on': c = (0, y), kaskı ortadan geçer. aci: yazının öne giden ucu kaç derece kalkık."""
    t = np.radians(d.get('aci', 0)); q = np.stack([p[:, 2] if d.get('yon', 'yan') == 'yan' else p[:, 0], p[:, 1]], 1) - d['c']; return q @ [np.cos(t), np.sin(t)] / d['en'], q @ [-np.sin(t), np.cos(t)] / d['boy']
def yazi_uv(d, v, sag): a, b = _yazi(d, v); x, y, w, h = d['kare']; a = np.where(sag, a, -a) if d.get('yon', 'yan') == 'yan' else -a if d['yon'] == 'arka' else a; return np.stack([x + w * np.clip(.5 + a, 0, 1), y + h * np.clip(.5 + b, 0, 1)], 1)
def yazi_icinde(d, p): a, b = _yazi(d, p); s = {'yan': 1, 'arka': p[:, 2] < 0, 'on': p[:, 2] > .05}[d.get('yon', 'yan')]; return np.where(s, np.maximum((np.abs(a) - .5) * d['en'], (np.abs(b) - .5) * d['boy']), 1)
def ustten_uv(kare, v, su, sz): x, y, w, h = kare; return np.stack([x + w * np.clip(.5 + v[:, 0] / su / 2, 0, 1), y + h * np.clip((v[:, 2] - sz[0]) / (sz[1] - sz[0]), 0, 1)], 1)
def kur(p, tarif, bas=None, keep=SEVIYE):
    """tarif(lv) -> [dict(f, kutu, h, hedef, renk, kes, etiket: {ad: (malzeme, uv(v, sag) ya da None)}, aci, dar)]. Her katı kendi üçgen payıyla yontulur ve parçaya eklenir. bas: (köşe, üçgen); orta ve uzak düzeyde başın arkasında kalan iç yüz atılır."""
    from jf import heykel as Y
    for k, lv in keep:
        for s in tarif(lv):
            ad = list(s['etiket']); v, n, t, m = Y.yont(s['f'], *s['kutu'], s['h'], s['hedef'], s.get('renk', ()), s.get('kes', ()), ad, aci=s.get('aci', 32), dar=s.get('dar', 0.), ozel=s.get("ozel"), engel=(bas,) if bas is not None and lv > 1 else ()); u = np.zeros((len(v), 2)); sag = np.zeros(len(v), bool); sag[t.ravel()] = np.repeat(v[t][:, :, 0].mean(1) < 0, 3); mat = np.array([SPart_MID[s['etiket'][a][0]] for a in ad], np.uint8)[m]
            for i, a in enumerate(ad):
                g = s['etiket'][a][1]; q = m == i
                if g is not None and q.any(): u[q] = g(v[q], sag[q])
            p.add((v, n, t), mat, k, w='head', uv=u)
    return p
