"""Kalıp gövdeler: yan silueti çokgenle çizilen, eni yere göre değişen hidroform/dövme/karbon katılar ve kadro ayrıntıları.

Gövdenin sırt çizgileri siluetin kenarına koşut gider: düz sırt, pah, sonra hafif içbükey yanak. Borular birbirine tek kalıptan
çıkmış gibi geçer; gerçek kadroda ışığı tutan çizgi budur. Düzlem hep yz (y yukarı, z ileri), kalınlık x yönündedir.
"""
import numpy as np
import shapely
from scipy.ndimage import map_coordinates, spline_filter
from . import bake, fast, sdf as S, mesh as M, frame as F
from .frame import X

V = lambda *q: np.array(q, float)


# ---------------------------------------------------------------- yz çizimi
def rounded(pts, closed=True, seg=5):
    """[(y, z[, r])] -> köşeleri r yarıçaplı yayla dönen nokta dizisi (seg derecede bir nokta)."""
    P, R, n, out = [V(p[0], p[1]) for p in pts], [p[2] if len(p) > 2 else 0 for p in pts], len(pts), []
    for i in range(n):
        if R[i] <= 0 or (not closed and i in (0, n - 1)): out.append(P[i]); continue
        a, b, c = P[i - 1], P[i], P[(i + 1) % n]; u, v = a - b, c - b; lu, lv = np.hypot(*u), np.hypot(*v); u, v = u / lu, v / lv; half = np.arccos(np.clip(u @ v, -1, 1)) / 2
        t = min(R[i] / np.tan(half), lu * .499, lv * .499); r = t * np.tan(half); C = b + M.unit(u + v) * (r / np.sin(half)); p, q = b + u * t - C, b + v * t - C
        a0 = np.arctan2(p[0], p[1]); d = (np.arctan2(q[0], q[1]) - a0 + np.pi) % (2 * np.pi) - np.pi
        for k in np.linspace(0, 1, max(int(abs(np.degrees(d)) / seg) + 1, 2) + 1): out.append(C + r * V(np.sin(a0 + d * k), np.cos(a0 + d * k)))
    return np.array(out)


def poly(*pts, o=(0, 0)): return shapely.Polygon(rounded(pts) + V(*o))
def off(p, q, d): """p-q doğrusunu d kadar üste kaydırır (ileri giden doğruda)."""; p, q = V(*p), V(*q); v = M.unit(q - p); n = V(v[1], -v[0]); return p + n * d, q + n * d
def meet(a, c):
    """İki doğrunun (ikişer nokta) kesişimi."""
    (p, q), (g, k) = ([V(*w) for w in d] for d in (a, c)); r, s = q - p, k - g; t = ((g - p)[0] * s[1] - (g - p)[1] * s[0]) / (r[0] * s[1] - r[1] * s[0]); return p + r * t
def on(a, z): """Doğrunun (iki nokta) z'deki yüksekliği."""; (p, q) = a; return p[0] + (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1])
def hull(*c, n=28): """[(y, z, r)] dairelerinin dışbükey zarfı."""; return shapely.unary_union([shapely.Point(p[0], p[1]).buffer(p[2], quad_segs=n) for p in c]).convex_hull
def chain(*c, n=28): return shapely.unary_union([hull(a, b, n=n) for a, b in zip(c, c[1:])])
def scoop(poly, p, q, rp, rq, sag, side):
    """p-q kenarını büyük bir yayla sag kadar içbükeyleştirir (frezelenmiş kol görünüşü). side: kenarın +y'ye göre yanı."""
    a, c = np.asarray(p)[-2:], np.asarray(q)[-2:]; d = M.unit(c - a); n = V(d[1], -d[0]) * side; a, c = a + n * rp, c + n * rq
    m, L = (a + c) / 2, np.linalg.norm(c - a) * .84; R = (L * L / 4 + sag * sag) / (2 * sag)
    return poly.difference(shapely.Point(*(m + n * (R - sag))).buffer(R, quad_segs=400))


def fil(parts, r, r2=0.0):
    """Parçaları birleştirir, yalnız iç köşeleri r ile doldurur (ince kollar silinmez); r2: dış köşe yuvarlaması."""
    q = shapely.unary_union(parts).buffer(r, quad_segs=12).buffer(-r, quad_segs=12); return q.buffer(-r2).buffer(r2, quad_segs=12) if r2 else q


def inset(poly, w, r, *keep):
    """Kenardan w içeride kalan, köşeleri r yuvarlatılmış pencere; keep: dokunulmayacak bölgeler."""
    q = poly.buffer(-w)
    for k in keep: q = q.difference(k)
    return q.buffer(-r).buffer(r, quad_segs=12)


def crisp(*polys, r=.0005):
    """Sivri köşeleri hafifçe yuvarlanmış çokgenlerin birleşimi."""
    return shapely.unary_union([shapely.Polygon(q).buffer(-r).buffer(r, quad_segs=6) for q in polys])


def field(*pts, h=.004, pad=.06):
    """[(y, z, değer)] -> yere göre yumuşak değişen ölçü (ince levha eğrisi); verilen değerlerin dışına taşmaz."""
    from scipy.interpolate import RBFInterpolator
    P = np.array(pts, float); lo, hi = P[:, :2].min(0) - pad, P[:, :2].max(0) + pad; n = np.ceil((hi - lo) / h).astype(int) + 1
    g = np.stack(np.meshgrid(*[lo[i] + np.arange(n[i]) * h for i in (0, 1)], indexing='ij'), -1).reshape(-1, 2)
    d = np.clip(RBFInterpolator(P[:, :2], P[:, 2], kernel='linear', smoothing=1e-4)(g), P[:, 2].min(), P[:, 2].max()).reshape(n)
    from scipy.ndimage import gaussian_filter
    c = spline_filter(gaussian_filter(d, .010 / h, mode='nearest'), order=3, mode='nearest', output=np.float32)
    return lambda y, z: map_coordinates(c, np.stack([(y - lo[0]) / h, (z - lo[1]) / h]), order=3, mode='nearest', prefilter=False, output=np.float64)


# ---------------------------------------------------------------- katılar
def smax(a, b, k): g = np.maximum(k - np.abs(a - b), 0) / k; return np.maximum(a, b) + g * g * g * k / 6
def _val(v, y, z): return v(y, z) if callable(v) else v


class Body(S.S):
    """Kalıp gövde. poly: yan siluet, w: yarı en, cuts: [(d, c)] pahlar: kenarda w - c olan yarı en, d kadar içeride w olur.
    cx: orta düzlem (kolların açılması), inner: iç yüzün pahları (yoksa aynı), dish: yanağın içbükeyliği (m), r: çizgilerin yuvarlaması.
    Bütün ölçüler sayı ya da (y, z) işlevi olabilir."""

    def __init__(self, poly, w, cuts, cx=0.0, inner=None, dish=0.0, r=.0014, top=.0024):
        self.poly, self.w, self.cuts, self.cx, self.inner, self.dish, self.r, self.top = poly, w, cuts, cx, inner or cuts, dish, r, top; self.D = fast.flat(poly, .001, .03)
        y0, z0, y1, z1 = poly.bounds; g = np.stack(np.meshgrid(np.linspace(y0, y1, 24), np.linspace(z0, z1, 24)), -1).reshape(-1, 2); W, C = np.max(_val(w, g[:, 0], g[:, 1])), _val(cx, g[:, 0], g[:, 1])
        super().__init__(self._fn, [np.min(C) - W, y0, z0], [np.max(C) + W, y1, z1])

    def half(self, y, z, s, cuts):
        """Kenardan s içeride yarı en: yanak ve içbükeyliği."""
        w, q = _val(self.w, y, z), _val(self.dish, y, z); return w - q * (lambda t: t * t * (3 - 2 * t))(np.clip((s - max(np.max(_val(c[0], y, z)) for c in cuts)) / .012, 0, 1)) if np.any(q) else w

    def _side(self, x, y, z, s, cuts):
        w = self.half(y, z, s, cuts); d = x - w
        for a, c in cuts: a, c = _val(a, y, z), _val(c, y, z); d = smax(d, (a * (x - _val(self.w, y, z) + c) - c * s) / np.hypot(a, c), self.r)
        return d

    def _fn(self, p):
        y, z = p[:, 1], p[:, 2]; s = -self.D(y, z); x = p[:, 0] - _val(self.cx, y, z)
        d = self._side(np.abs(x), y, z, s, self.cuts) if self.inner is self.cuts else np.where(x > 0, self._side(x, y, z, s, self.cuts), self._side(-x, y, z, s, self.inner))
        return smax(d, -s, self.top)

    def surf(self, y, z, side=1):
        """Dış yüzün (y, z)'deki noktası ve normali. side: +1 sol, -1 sağ yan."""
        x = np.linspace(self.hi[0] + .002, _val(self.cx, V(y), V(z)) * 1.0 if callable(self.cx) else self.cx, 200).reshape(-1); f = self._fn(np.column_stack([x, np.full(len(x), y), np.full(len(x), z)])); i = max(int(np.argmax(f < 0)), 1); x = x[i - 1] + (x[i] - x[i - 1]) * f[i - 1] / (f[i - 1] - f[i])
        c = V(x, y, z); n = M.unit(S.grad(self, c[None])[0]); return c * [side, 1, 1], n * [side, 1, 1]


def skin(f, zone, t, r=.0010, sink=.0006):
    """Katıya giydirilen kalıp lastik/karbon kabuk: zone çokgeninin içinde t kalınlığında (sayı ya da (y, z) işlevi)."""
    D = fast.flat(zone, .001, .03); y0, z0, y1, z1 = zone.bounds; m = np.max(t(*[g.ravel() for g in np.meshgrid(np.linspace(y0, y1, 60), np.linspace(z0, z1, 60))])) if callable(t) else t

    def fn(p): a = f.fn(p); h = _val(t, p[:, 1], p[:, 2]); return smax(smax(a - h, -a - sink, r), D(p[:, 1], p[:, 2]), r)
    lo, hi = f.lo - m, f.hi + m; return S.S(fn, [lo[0], max(lo[1], y0), max(lo[2], z0)], [hi[0], min(hi[1], y1), min(hi[2], z1)])


def solid(f, h=.0015, half=False, err=.00032):
    """Katıyı ağa çevirip 0.3 mm payla ön sadeleştirir: gözle seçilmez, vitrin düzeyini ve paket boyunu yarıya indirir."""
    v, n, t = M.solid(f, h, half); r = bake.simplify(v, n, t, err, .0018); u, i = np.unique(r, return_inverse=True); return v[u], n[u], i.reshape(-1, 3)


def place(f, R, c):
    """Yerel eksende kurulan katıyı yerine koyar. R satırları yerel eksenlerin araç çerçevesindeki yönleri."""
    R, c = np.asarray(R, float), np.asarray(c, float); q = np.array([[i, j, k] for i in (f.lo[0], f.hi[0]) for j in (f.lo[1], f.hi[1]) for k in (f.lo[2], f.hi[2])]) @ R + c
    return S.S(lambda p: f.fn((p - c) @ R.T), q.min(0), q.max(0))


# ---------------------------------------------------------------- dikiş, kelepçe, yatak, arma
def drops(C, N0, r=.0028, pitch=.0031, lift=.0003, ripple=.32, closed=False, rise=.42):
    """Verilen çizgi boyunca üst üste binen damlalardan TIG dikişi. N0: yüzey normali (nokta başına), rise: damla yüksekliği / r."""
    C, N0 = np.asarray(C, float), np.asarray(N0, float); Q, G = (np.vstack([a, a[:1]]) if closed else a for a in (C, N0)); K = 3
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]); n = max(int(s[-1] / pitch), 4) * K
    u = np.linspace(0, s[-1], n, endpoint=not closed); at = lambda a: np.stack([np.interp(u, s, a[:, i]) for i in range(3)], 1); C, N0 = at(Q), M.unit(at(G))
    T = M.unit(np.roll(C, -1, 0) - np.roll(C, 1, 0) if closed else np.gradient(C, axis=0)); N0 = M.unit(N0 - (N0 * T).sum(1)[:, None] * T); W = np.cross(T, N0)
    i = np.arange(n); ph = (i % K) / K; rr = r * (1 - ripple * ph ** 1.5); rr = rr if closed else rr * np.clip(np.minimum(i, i[::-1]) / 4 + .35, 0, 1)
    q = np.linspace(-.2 * np.pi, 1.2 * np.pi, 5); cs, sn = np.cos(q)[None, :, None], np.sin(q)[None, :, None]; k = len(q); tri = []
    P = C[:, None] + N0[:, None] * lift + rr[:, None, None] * (cs * W[:, None] + sn * N0[:, None] * rise)
    N = cs * W[:, None] + sn * N0[:, None] * 1.5 - T[:, None] * np.where(i % K == K - 1, .5, -.18)[:, None, None]
    for i in range(n if closed else n - 1):
        j = (i + 1) % n; tri += [g for m in range(k - 1) for g in ((i * k + m, i * k + m + 1, j * k + m + 1), (i * k + m, j * k + m + 1, j * k + m))]
    return M._outward(P.reshape(-1, 3), M.unit(N.reshape(-1, 3)), np.array(tri, int))


def bead(tube, t, r=.0028, pitch=.0031):
    """Boruyu çevreleyen düz (alın) dikişi."""
    C = np.array([tube.surf(t, q) for q in np.linspace(0, 2 * np.pi, 240, endpoint=False)]); return drops(C, S.grad(tube, C), r, pitch, closed=True)


def fillet(p, A, B, r=.0026, pitch=.0030):
    """A ve B katılarının birleşim yerindeki köşe dikişi (M.weld'in yarı üçgenli karşılığı); yalnız vitrinde."""
    for P, closed in M.seam(A, B):
        for _ in range(3): P = .5 * P + .25 * (np.roll(P, 1, 0) + np.roll(P, -1, 0)) if closed else P
        if np.linalg.norm(np.diff(P, axis=0), axis=1).sum() < .03: continue
        p.add(drops(P, M.unit(S.grad(A, P)) + M.unit(S.grad(B, P)), r, pitch, .0004, .34, closed, .72), 'weld', 2)


def collars(p, o, r0, r1, mat='paint'):
    """Kafa borusunun iki ucundaki yatak yuvası bilezikleri: ince basamak ağ adımında tırtıklandığı için tornalanır."""
    L, e = o.head, .0016; low = [(-.002, -.0006), (e - .0006, -.0006), (e, 0), (e, .0098), (e - .0005, .0106), (-.0012, .0112)]
    top = [(-.0012, -.0106), (e - .0005, -.0100), (e, -.0092), (e, 0), (e - .0006, .0006), (-.002, .0006)]
    for r, y, prof in ((r0, 0, low), (r1, L, top)): p.add(M.lathe([(r + a, y + c) for a, c in prof], o.h(0), o.up, 56), mat)


def cups(p, o, half, r=.0222, w=.0088):
    """Orta göbek kapları: yakında anahtar dişli, uzak düzeylerde düz silindir."""
    a = np.arange(64) / 64 * 2 * np.pi; rr = np.where((np.arange(64) % 4) < 2, r, r - .0011); q = np.stack([np.cos(a), np.sin(a)], 1) * rr[:, None]
    for e in (1, -1):
        c = X(o.bb, e * half); p.add(M.plate(q, 0, w, bevel=.0007, R=np.diag([e, 1, 1]), o=c, crease=50), 'ano', 1)
        p.add(M.rod(c, X(c, e * (half + w)), r - .0003, seg=20), 'ano', 4)
        p.add(M.lathe([(r * .78, w - .0004), (r * .78, w + .0012), (r * .74, w + .0016), (.0125, w + .0016)], c, (e, 0, 0), 28), 'dark', 3)


def races(p, c, x0, x1, ro):
    """Mafsal yatağının iki yanda ince çizgi gibi görünen çelik yüzü (F.bearing'in az üçgenli karşılığı)."""
    for e in (1, -1): p.add(M.lathe([(ro, x0), (ro, x1 - .0003), (ro - .0003, x1), (ro * .55, x1)], c, (e, 0, 0), 28), 'steel', 1)


def pivot(p, c, x, r, mat='ano', both=True, face='steel', h=.0016):
    """Gömme mafsal kapağı: ince pahlı geniş kapak, çevresinde çelik halka, ortasında alyan. x: kolun dış yüzü."""
    for e in ((1, -1) if both else (np.sign(x),)):
        q, d = X(c, e * abs(x)), (e, 0, 0); p.add(M.lathe([(r + .0016, -.0012), (r + .0016, .0003), (r + .0010, .0006), (r + .0002, .0006)], q, d, 36), face, 1)
        p.add(M.lathe([(r, -.0010), (r, h - .0006), (r - .0006, h), (r * .56, h), (r * .50, h - .0009), (r * .34, h - .0009)], q, d, 36), mat); p.add(M.bolt(q + V(e * (h - .0011), 0, 0), d, r * .36, h=.0010, hexr=r * .25, kind='flat', seg=18), face, 1)
        p.add(M.lathe([(r * .36, h - .0009), (0, h - .0009)], q, d, 18), mat, 8)


def clamp(p, a, c, r, t, mat='anoC', side=1):
    """Sele kelepçesi. a→c: eksen, r: boru, t: et kalınlığı, side: cıvata yanı (+1 önde: arkada salıncağın yükseldiği kadrolarda)."""
    w = M.unit(c - a); n = V(0, -w[2], w[1]) * side; m = (a + c) / 2; hl = np.linalg.norm(c - a) / 2; R = np.stack([V(1, 0, 0), w, n]); q = m + n * (r + .0062)
    body = S.union(S.cyl(a, c, r + t, round_=.0010), S.box(q, (.0092, hl, .0068), R, .0024), k=.0040)
    cuts = [S.cyl(a - w * .01, c + w * .01, r - .0005), S.box(q, (.0008, .02, .0095), R), S.box(q - n * .008, (.0008, .02, .004), R)]
    p.add(solid(S.cut(body, *cuts, k=.0004), .0010, half=True, err=.00025), mat)
    for e in (1, -1): p.add(M.bolt(q + V(e * .0088, 0, 0) + n * .0010, (e, 0, 0), .0040, h=.0024, kind='cap', seg=14), 'steel', 1)


def badge(p, o, body, d, out, core, mat='alloy', mat2='anoC'):
    """Kafa borusunun önüne oturan yazısız arma. out: dış çizgi, core: kabartma iç parçalar; (u, v) = (sol, yukarı)."""
    prism = lambda q: place(S.slab(q, -.02, .02), np.stack([o.fwd, V(1, 0, 0), o.up]), o.h(d, .034))
    shell = lambda a, c: S.S(lambda x: np.abs(body.fn(x) - (a + c) / 2) - (c - a) / 2, body.lo - .002, body.hi + .002)
    p.add(solid(S.inter(prism(out), shell(-.0006, .0012), k=.0003), .0009, err=.00015), mat, 1)
    p.add(solid(S.inter(prism(core), shell(.0004, .0015), k=.0003), .0008, err=.00015), mat2, 1)


def post_ears(o, a):
    """Arka fren kulakları: kaliper açısından iki oturma noktası ile dışarı (u) ve teğet (t) birim yönleri."""
    x, u, t = F.rotor_x(o.hub) + F.POST_X, V(0, np.sin(a), np.cos(a)), V(0, np.cos(a), -np.sin(a))
    return [o.axR + u * .0815 + t * .037 * e + V(x, 0, 0) for e in (1, -1)], u, t


def grommet(p, c, n, T, L=.0125, r=.0050, mat='rubber'):
    """Gövdenin yüzündeki kablo girişi: oval lastik conta, ortasında koyu ağız. c: yüzey noktası, n: normal, T: kablonun gidiş yönü."""
    n = M.unit(n); T = M.unit(T - (T @ n) * n); R = np.stack([n, T, np.cross(n, T)], 1); th = np.arange(28) / 28 * 2 * np.pi; q = np.stack([np.cos(th) * L, np.sin(th) * r * 1.35], 1)
    if np.linalg.det(R) < 0: R[:, 2] *= -1
    p.add(M.plate(q, -.002, .0016, bevel=.0009, R=R, o=c), mat, 1); p.add(M.plate(q * [.55, .6], .0014, .0019, bevel=.0002, R=R, o=c - T * .002), 'dark', 2)


def boss(p, c, n, r=.0052, mat='steel'):
    """Matara / alet yuvası: gövdeye preslenmiş yüksük ve bombe başlı cıvata."""
    n = M.unit(n); p.add(M.rod(c - n * .001, c + n * .0011, r, seg=20, chamfer=.0005), 'ano', 2); p.add(M.bolt(c + n * .0010, n, r * .78, h=.0021, kind='dome', seg=16), mat, 2)
