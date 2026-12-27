"""Fotoğraftan ölçülen boru kadrolar: borunun üst ve alt kenarı, orta göbeğe göre (z, y) milimetre noktalarıyla fotoğraftan okunduğu gibi yazılır;
eksen, derinlik ve eğim onlardan çıkar. Birleşimler gerçek dikiş gibidir: küçük yumuşak geçişin üstünde damla damla kaynak.

`K = Olcu('sahin')` -> `K.p(z, y, x)` nokta, `K.boru(ust, alt, en, e)` kenarlardan hidroform boru, `K.yol(...)` eksenden boru, `K.levha(...)` cepli dövme plaka,
`K.kol(...)` iki yana açılan maşa. `kadro_ag` gövdeyi, `dikis` kaynağı ağa çevirir. Örnek: bikes/sahin.py, bikes/marti.py."""
import numpy as np
import shapely
from . import sdf as S, mesh as M, frame as F, hidro as H, hidroform as Q, bake

V = lambda *q: np.array(q, float)


def egri(pts, n=160):
    """Noktalardan geçen düzgün eğri. Noktanın üçüncü sayısı verilirse orada köşe o yarıçapla (mm) döner: düz - yay - düz."""
    P = [tuple(map(float, p)) for p in pts]
    if any(len(p) > 2 for p in P): A = Q.rounded([(p[1], p[0], *(p[2:3] or (0,))) for p in P], closed=False, seg=3)[:, ::-1]; s = np.r_[0, np.cumsum(np.hypot(*np.diff(A, axis=0).T))]; u = np.linspace(0, s[-1], n); return np.stack([np.interp(u, s, A[:, i]) for i in (0, 1)], 1)
    return S.curve([(0, *p) for p in P], n)[:, 1:]


def orta(ust, alt, n=48):
    """İki kenardan orta çizgi ve eksene dik derinlik (mm)."""
    A, B = egri(ust), egri(alt); C = (A[np.linspace(0, 159, n).round().astype(int)] + B[np.linspace(0, 159, n).round().astype(int)]) / 2
    for _ in range(4):
        T = M.unit(np.gradient(C, axis=0)); N = np.stack([-T[:, 1], T[:, 0]], 1); ends = []
        for E in (A, B):
            L = shapely.LineString(np.vstack([E[0] - (E[1] - E[0]) * 40, E, E[-1] + (E[-1] - E[-2]) * 40])); r = []
            for c, m in zip(C, N):
                g = L.intersection(shapely.LineString([c - m * 90, c + m * 90])); q = [np.array(p.coords[0]) for p in (g.geoms if hasattr(g, 'geoms') else [g]) if p.geom_type == 'Point' and not p.is_empty]
                r.append(min(q, key=lambda p: np.hypot(*(p - c))) if q else np.array([np.nan, np.nan]))
            r = np.array(r); ok = np.isfinite(r[:, 0]); i = np.arange(n); ends.append(np.stack([np.interp(i, i[ok], r[ok, k]) for k in (0, 1)], 1))
        D = (ends[0] + ends[1]) / 2; D[1:-1] = D[1:-1] * .5 + (D[:-2] + D[2:]) * .25; s = np.r_[0, np.cumsum(np.hypot(*np.diff(D, axis=0).T))]; u = np.linspace(0, s[-1], n); h = np.hypot(*(ends[0] - ends[1]).T); C = np.stack([np.interp(u, s, D[:, k]) for k in (0, 1)], 1); h = np.interp(u, s, h)
    return C, h


class Olcu:
    def __init__(self, id, uy=(), afin=0):
        """uy: fotoğraftaki yer -> bizdeki yer çiftleri ((z, y), (z', y')): kafa borusu ya da göbek birkaç mm kaymışsa ölçüler oraya kadar yumuşakça taşınır.
        afin: ilk kaç çift doğrusal taşımayı belirler (en az 3; tekeri ya da duruşu farklı bisiklette düz borular düz kalsın diye), kalan fark yumuşakça dağılır."""
        self.o = F.load(id); self.uy = [(V(*a), V(*b)) for a, b in uy]; self.A = None
        if afin: k = self.uy[:afin]; self.A = np.linalg.lstsq(np.array([[*a, 1] for a, _ in k]), np.array([b for _, b in k]), rcond=None)[0]; self.uy = [(self._a(a[None])[0], b) for a, b in self.uy]
    def _a(self, P): return np.column_stack([P, np.ones(len(P))]) @ self.A
    def kay(self, P):
        P = np.atleast_2d(np.asarray(P, float))
        if not self.uy: return P
        if self.A is not None: P = self._a(P)
        A = np.array([a for a, _ in self.uy]); D = np.array([b - a for a, b in self.uy]); w = 1 / (((P[:, None] - A[None]) ** 2).sum(2) + 900.); return P + (w[:, :, None] * D[None]).sum(1) / w.sum(1)[:, None]
    def p(self, z, y, x=0.0): return self.o.bb + V(x, y, z) / 1000
    def P(self, C, x=0.0): return self.o.bb + np.column_stack([np.broadcast_to(x, len(C)), C[:, 1], C[:, 0]]) / 1000
    def yz(self, *pts): """(z, y[, r]) mm -> araç çerçevesinde (y, z) çokgeni."""; return shapely.Polygon(Q.rounded([(p[1] / 1000 + self.o.bb[1], p[0] / 1000 + self.o.bb[2], *(q / 1000 for q in p[2:])) for p in pts]))
    def daire(self, z, y, r): return shapely.Point(y / 1000 + self.o.bb[1], z / 1000 + self.o.bb[2]).buffer(r / 1000, quad_segs=20)
    def zarf(self, *c): return shapely.unary_union([self.daire(*q) for q in c]).convex_hull
    def boru(self, ust, alt, en, e=2.4, kir=2.0, n=140, flat=True, x=0.0, up=None):
        """Kenarlardan boru. en: yanal genişlik mm (sayı | [(t, mm)]); e: kesitin köşeliliği; x: kolun orta düzlemi mm ([(t, x)])."""
        C, h = orta(ust, alt); C = self.kay(C); t = np.linspace(0, 1, len(C)); X = np.full(len(C), float(x)) if np.isscalar(x) else S.spread(x, len(C))
        return H.Hidro(self.P(C, X), en / 1000 if np.isscalar(en) else [(a, b / 1000) for a, b in en], np.column_stack([t, h / 2000]), eu=e, kir=kir, n=n, flat=flat, up=up)
    def yol(self, pts, h, en=None, e=2.4, kir=2.0, n=120, flat=True, x=0.0, up=None):
        """Eksen noktalarından boru (h: derinlik mm)."""
        C = self.kay(egri(pts, 64)); mm = lambda v: v / 1000 if np.isscalar(v) else [(a, b / 1000) for a, b in v]; half = lambda v: v / 2000 if np.isscalar(v) else [(a, b / 2000) for a, b in v]; X = float(x) if np.isscalar(x) else S.spread(x, 64)
        return H.Hidro(self.P(C, X), mm(h if en is None else en), half(h), eu=e, kir=kir, n=n, flat=flat, up=up)
    def cember(self, z, y, r, x0, x1, round_=1.0): return S.cyl(self.p(z, y, x0), self.p(z, y, x1), r / 1000, round_=round_ / 1000)


def levha(poly, x0, x1, r=.0016, cep=(), derin=.0025, kr=.0012, goz=(), delik=()):
    """Dövme plaka: kenarı r ile yuvarlak; cep: dış yüzde (x1) derin kadar oyulan çokgenler; goz: [(nokta, yarıçap, dış yüz x)] mafsal göbekleri; delik: boydan boya."""
    f = S.slab(poly, x0, x1, r)
    if goz: f = S.union(f, *[S.cyl(F.X(c, x0 if len(q) < 1 else q[0]), F.X(c, xo), rr, round_=.0012) for c, rr, xo, *q in goz], k=.003)
    if len(cep): f = S.cut(f, *[S.slab(c, x1 - derin, x1 + .02, .0004) for c in cep], k=kr)
    if len(delik): f = S.cut(f, *[S.slab(c, x0 - .01, x1 + .01) for c in delik], k=.0008)
    return f


def ag(f, h=.0019, half=True, err=.00030):
    """Katı -> ön sadeleştirilmiş ağ."""
    return Q.solid(f, h, half=half, err=err)


def koy(p, f, mat, h=.0019, half=True, both=False, uzak=None, keep=0):
    """Gövdeyi parçaya ekler. uzak: 2-3. düzeyde kullanılacak yalın katı (verilmezse aynı ağ sadeleşir)."""
    m = ag(f, h, half); add = p.both if both else p.add
    if uzak is None: add(m, mat, keep)
    else: add(m, mat, 1); add(ag(uzak, .0030, half, .0006), mat, 4)


def dikis(p, ciftler, r=.0027, pitch=.0040, yakin=True):
    """Boruların birleşimindeki kaynak: vitrinde damla damla, oyunun yakın düzeyinde iri damla (yakin), uzakta yok. ciftler: (A, B[, keep(nokta)])."""
    for A, B, *kw in ciftler:
        k = kw[0] if kw else None; w = H.kaynak(A, B, r=r, pitch=pitch, keep=k, lift=.0005, dalga=.42)
        if w: p.add(w, 'weld', 2)
        if yakin:
            w = H.kaynak(A, B, r=r, pitch=pitch * 1.9, keep=k, lift=.0004, dalga=.30, halka=2, kesit=4)
            if w: p.add(w, 'weld', 6)


def yuzde(tube, z, y, bb, yan=1):
    """Yandan (z, y) mm'de görünen yüz noktası, normali: yazı, ağız, cıvata oturtmak için. yan: +1 sol, -1 sağ."""
    x = np.linspace(.06, 0, 400); q = np.column_stack([x, np.full(400, bb[1] + y / 1000), np.full(400, bb[2] + z / 1000)]); f = tube(q, 1.0); i = max(int(np.argmax(f < 0)), 1); c = q[i] * [yan, 1, 1]; n = M.unit(S.grad(tube, q[i][None])[0]) * [yan, 1, 1]; return c, n


def agiz(p, tube, z, y, bb, yon, yan, L=.0125, r=.0048):
    """Kadronun yanındaki hortum ağzı: oval lastik conta. yon: hortumun içeride gittiği yön (z, y). -> (nokta, normal)"""
    c, n = yuzde(tube, z, y, bb, yan); Q.grommet(p, c, n, V(0, yon[1], yon[0]), L, r); return c, n


def hortum(p, pts, r=.0025, keep=3, n=60): """Kadroya bağlı hortum: araç çerçevesinde noktalar."""; p.add(M.sweep(S.curve(pts, n), r, 8, caps=True), 'hose', keep)


def kelepce(p, c, T, r=.0025, mat='ano'):
    """Hortumu boruya tutan küçük klips."""
    T = M.unit(T); p.add(M.ring(c - T * .0035, c + T * .0035, r + .0017, r * .6, 14, .0004), mat, 1)


ACIK = lambda a: (*a[:2], a[2][~np.isin(a[3][a[2][:, 0]], [M.MATS.index(q) for q in ('rubber', 'dark', 'hose', 'steel')])], *a[3:])
def golgeler(P): """Conta, hortum ve cıvata geniş boyalı yüzde gölge lekesi bırakmaz."""; return dict.fromkeys(P, bake.Occluder([ACIK(p.arrays()) for p in P.values()]))
def uzak_golge(P): return dict.fromkeys(P, {L: bake.Occluder([ACIK(bake.level(p, L)) for p in P.values()]) for L in (2, 3)})
