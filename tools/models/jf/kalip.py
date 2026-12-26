"""Kalıp: yandan çizilen biçimden üç boyutlu gövde. Çizim (yz çokgeni) dış hattı tam olarak belirler; genişliği `ridge` ile verilen sırt çizgileri,
kenarları pah kırar. Böylece borular, birleşimler ve pencerelerin çevresi tek kalıptan çıkmış gibi kesintisiz akar, çizgiler keskin kalır.
Çizim araçları (2 boyut) metre cinsinden (y, z) çiftleriyle çalışır; yollar önden arkaya ya da yukarıdan aşağıya verilir."""
import numpy as np
import shapely
from scipy.ndimage import map_coordinates, spline_filter
from scipy.spatial import cKDTree
from . import sdf as S

Q = 28  # yaylarda çeyrek dairedeki kiriş sayısı


# ---------------------------------------------------------------- çizim
def pt(p): return tuple(np.asarray(p, float)[-2:])
def disc(p, r): return shapely.Point(*pt(p)).buffer(r, quad_segs=Q)
def join(*ps): return shapely.unary_union([p for p in ps if p is not None])
def hull(*cs): """(nokta, yarıçap) dairelerini saran dışbükey zarf."""; return join(*[disc(p, r) for p, r in cs]).convex_hull
def chain(*cs): """Ardışık dairelerin zarfları."""; return join(*[hull(a, b) for a, b in zip(cs, cs[1:])])
def poly(*ps, r=0.0): """Çokgen; r: köşe yuvarlaması."""; P = shapely.Polygon([pt(p) for p in ps]).buffer(0); return P.buffer(-r, quad_segs=Q).buffer(r, quad_segs=Q) if r else P
def fill(P, r): """İç köşeleri r ile doldurur."""; return P.buffer(r, quad_segs=Q).buffer(-r, quad_segs=Q)
def soft(P, r): """İç ve dış köşeleri r ile yuvarlar."""; return P.buffer(r, quad_segs=Q).buffer(-2 * r, quad_segs=Q).buffer(r, quad_segs=Q)
def curve2(ps, n=160): return S.curve([(0, *pt(p)) for p in ps], n)[:, 1:]


def _normals(C):
    T = np.gradient(C, axis=0); T /= np.maximum(np.linalg.norm(T, axis=1), 1e-12)[:, None]; return np.stack([-T[:, 1], T[:, 0]], 1)  # önden arkaya giden yolda yukarı


def band(ps, up, dn=None, n=160):
    """Yol boyunca şerit: up yolun üst (arka) yanındaki, dn alt (ön) yanındaki yarı kalınlık; sayı, liste ya da [(t, değer)]."""
    C = curve2(ps, n); N = _normals(C); a, b = S.spread(up, n)[:, None], S.spread(up if dn is None else dn, n)[:, None]
    P = shapely.Polygon(np.vstack([C + N * a, (C - N * b)[::-1]])); return P if P.is_valid else P.buffer(0)


# ---------------------------------------------------------------- ızgara
def _edge(P, q):
    """q noktalarının çokgen kenarına uzaklığı."""
    best = np.full(len(q), 1e9)
    for ring in [r for g in (P.geoms if hasattr(P, 'geoms') else [P]) for r in (g.exterior, *g.interiors)]:
        C = shapely.get_coordinates(ring.segmentize(.0015))[:-1]; n = len(C); j = cKDTree(C).query(q, workers=2)[1]
        for a, b in ((j - 1, j), (j, (j + 1) % n)):
            A, D = C[a], C[b] - C[a]; t = np.clip(((q - A) * D).sum(1) / np.maximum((D * D).sum(1), 1e-18), 0, 1)[:, None]; best = np.minimum(best, np.linalg.norm(q - A - t * D, axis=1))
    return best


class Grid:
    """yz düzleminde kübik ara değerli örnek ızgarası. fn(Y, Z) -> değer; box: (y0, z0, y1, z1)."""

    def __init__(self, box, g, fn):
        y0, z0, y1, z1 = box; self.A, self.g = np.array([y0, z0]), g; self.N = np.ceil((np.array([y1, z1]) - self.A) / g).astype(int) + 1
        Y, Z = np.meshgrid(y0 + np.arange(self.N[0]) * g, z0 + np.arange(self.N[1]) * g, indexing='ij'); self.v = np.asarray(fn(Y.ravel(), Z.ravel()), float).reshape(self.N); self.c = spline_filter(self.v, 3)

    def __call__(self, y, z):
        q = np.stack([(y - self.A[0]) / self.g, (z - self.A[1]) / self.g]); return map_coordinates(self.c, np.clip(q, 0, (self.N - 1)[:, None]), order=3, prefilter=False, mode='nearest')


def inset(P, g=.0007, pad=.016):
    """Çizimin kenarından içeri uzaklık (dışarısı eksi)."""
    P = P.simplify(2e-6); shapely.prepare(P); y0, z0, y1, z1 = P.bounds
    def fn(y, z): q = np.stack([y, z], 1); d = _edge(P, q); return np.where(shapely.contains_xy(P, y, z), d, -d)
    return Grid((y0 - pad, z0 - pad, y1 + pad, z1 + pad), g, fn)


def ridge(ps, w, up=.12, dn=.16, soft=.0016, n=240):
    """Sırt çizgisi: yol boyunca yarı genişlik w; çizgiden uzaklaştıkça yüzey üstte up, altta dn eğimiyle içeri yatar. -> fn(y, z)"""
    C = curve2(ps, n); N = _normals(C); tree = cKDTree(C); W, U, D = S.spread(w, n), S.spread(up, n), S.spread(dn, n)
    def fn(y, z):
        q = np.stack([y, z], 1); d, j = tree.query(q, workers=2); jj = np.clip(j, 1, n - 2); side = ((q - C[jj]) * N[jj]).sum(1); T = np.stack([N[jj][:, 1], -N[jj][:, 0]], 1); u = ((q - C[jj]) * T).sum(1); step = np.linalg.norm(C[jj + 1] - C[jj - 1], axis=1) / 2
        x = np.clip(jj + u / step, 0, n - 1); k = np.arange(n); d = np.where((x > 0) & (x < n - 1), np.abs(side), d); h = np.sqrt(d * d + soft * soft) - soft
        return np.interp(x, k, W) - h * np.where(side > 0, np.interp(x, k, U), np.interp(x, k, D))
    return fn


def widest(*fs, k=.004):
    """Sırtların yumuşak en genişi."""
    def fn(y, z):
        d = fs[0](y, z)
        for f in fs[1:]: d = -S.smin(-d, -f(y, z), k)
        return d
    return fn


def _num(v, y, z): return v(y, z) if callable(v) else v


def body(P, width, cut=((1.0, .012),), k=.005, crown=.0, g=.0007):
    """Kalıptan çıkan gövde (x'te simetrik). width: fn(y, z) yarı genişlik; cut: [(eğim, içeri pay)] pahları: kenara payından yakın noktada genişlik eğimi kadar düşer;
    crown: kenar yüzünün bombesi (1/m)."""
    E = inset(P, g); box = (*E.A, *(E.A + (E.N - 1) * g)); W = Grid(box, g * 2, width); cs = [(m, c if not callable(c) else Grid(box, g * 4, c)) for m, c in cut]; top = float(W.v.max())
    def fn(p):
        y, z, x = p[:, 1], p[:, 2], np.abs(p[:, 0]); e = E(y, z); w = W(y, z); d = x - w
        for m, c in cs: d = -S.smin(-d, -(x - w + m * (_num(c, y, z) - e)) / np.hypot(1, m), k)
        return -S.smin(-d, e - crown * x * x, k)
    y0, z0, y1, z1 = P.bounds; r = S.S(fn, [-top, y0, z0], [top, y1, z1]); r.inset, r.width = E, W; return r


def plate(P, inner, outer, cut_in=((1.0, .003),), cut_out=((1.0, .008),), k=.004, g=.0007):
    """Eğik kol (sol yan): iç ve dış yüzü x = inner(y, z) ve outer(y, z) olan, kenarları pahlı kalıp parçası."""
    E = inset(P, g); box = (*E.A, *(E.A + (E.N - 1) * g)); I, O = Grid(box, g * 2, inner), Grid(box, g * 2, outer)
    def slope(G): a, b = np.gradient(G.v, G.g); return Grid(box, g * 2, lambda y, z: np.sqrt(1 + a.ravel() ** 2 + b.ravel() ** 2))
    KI, KO = slope(I), slope(O)
    def fn(p):
        x, y, z = p[:, 0], p[:, 1], p[:, 2]; e = E(y, z); xi, xo = I(y, z), O(y, z); ni, no = KI(y, z), KO(y, z); d = -S.smin(-(x - xo) / no, -(xi - x) / ni, k * .5)
        for m, c in cut_out: d = -S.smin(-d, -(x - xo + m * (c - e)) / np.hypot(no, m), k)
        for m, c in cut_in: d = -S.smin(-d, -(xi - x + m * (c - e)) / np.hypot(ni, m), k)
        return -S.smin(-d, e, k)
    y0, z0, y1, z1 = P.bounds; r = S.S(fn, [float(I.v.min()), y0, z0], [float(O.v.max()), y1, z1]); r.inset, r.inner, r.outer = E, I, O; return r
