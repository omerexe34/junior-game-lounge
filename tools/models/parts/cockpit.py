"""Kokpit: gidon boğazları, elcikler, fren kolları, kumandalar, seleler ve dropper boğazı (sözleşme: docs/MODELLER.md).

Eksenler: +x bisikletin solu (kumandalarda dışarı), +y yukarı, +z ileri. Bu dosyada ölçüler milimetredir; yardımcılar metreye çevirir.
Katılar `mill` ile ağa çevrilir: her düzey kendi sadeliğinde, pah ve delik kenarları keskin; normaller katının kendisinden okunur.
"""
import os
import numba
import numpy as np
import shapely
import shapely.affinity
from scipy.interpolate import PchipInterpolator
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from shapely.geometry import Point, Polygon, box as rect
from shapely.ops import unary_union
from jf import bake, sdf as S, mesh as M

MM = 1e-3
TASLAK = float(os.environ.get('KOKPIT_H', 1))  # yalnız önizleme betiği kullanır: örnekleme adımını büyütür
L0, L1, L3, L23, L01, L012 = 2, 6, 5, 4, 1, 3  # keep işaretleri: yalnız 0, yalnız 1, yalnız 3, 2-3, 0-1, 0-2
L2 = next((k for k, v in bake.KEEP.items() if v == (2, 2)), None)  # yalnız 2: ortak listede yoksa bu süreç için eklenir
if L2 is None: L2 = len(bake.KEEP); bake.KEEP[L2] = (2, 2)


# ---------------------------------------------------------------- mm ile çalışan katılar
def v3(p): return np.asarray(p, float) * MM


def _edge(a, b, c, q):
    """İki yüzeyin kesişimi (a, b uzaklık); kenarda c kadar pah ya da q yarıçaplı yuvarlama."""
    if q:
        a, b = a + q, b + q
        return np.minimum(np.maximum(a, b), 0) + np.hypot(np.maximum(a, 0), np.maximum(b, 0)) - q
    d = np.maximum(a, b); return np.maximum(d, (a + b + c) * .70710678) if c else d


def cyl(a, b, r, r1=None, c=0.0, q=0.0):
    """Silindir ya da koni. c: uç pahı, q: uç yuvarlaması."""
    a, b, r, r1, c, q = v3(a), v3(b), r * MM, (r if r1 is None else r1) * MM, c * MM, q * MM
    L = np.linalg.norm(b - a); w = (b - a) / L
    def fn(p):
        d = p - a; t = d @ w; rad = np.linalg.norm(d - t[:, None] * w, axis=1)
        return _edge(rad - r - (r1 - r) * np.clip(t / L, 0, 1), np.abs(t - L / 2) - L / 2, c, q)
    lo, hi = S._box_of([a, b], max(r, r1)); return S.S(fn, lo, hi)


def box(c, half, q=0.0, R=None): return S.box(v3(c), v3(half), R, q * MM)
def ball(c, r): return S.sphere(v3(c), r * MM)


@numba.njit(fastmath=True, cache=True)
def _nearest(u, v, ax, ay, dx, dy, il):
    """(u, v) noktalarının kenar parçalarına en kısa uzaklığı."""
    out = np.empty(len(u))
    for i in range(len(u)):
        m = 1e18
        for j in range(len(ax)):
            x, y = u[i] - ax[j], v[i] - ay[j]
            t = min(max((x * dx[j] + y * dy[j]) * il[j], 0.0), 1.0)
            x -= t * dx[j]
            y -= t * dy[j]
            m = min(m, x * x + y * y)
        out[i] = np.sqrt(m)
    return out


def outline(P):
    """Çizimin (shapely, m) içinde eksi olan uzaklık işlevi. shapely.distance bütün üretimin beşte dördünü yiyordu; bu altı kat hızlı, sonuç aynı."""
    P = shapely.simplify(P, 4e-6)
    shapely.prepare(P)
    R = [np.array(r.coords) for g in getattr(P, 'geoms', [P]) for r in (g.exterior, *g.interiors)]
    a, d = np.vstack([r[:-1] for r in R]), np.vstack([np.diff(r, axis=0) for r in R])
    k = (*a.T.copy(), *d.T.copy(), 1 / np.maximum((d * d).sum(1), 1e-24))
    def fn(u, v):
        q = _nearest(u, v, *k)
        return np.where(shapely.contains_xy(P, u, v), -q, q)
    return fn


AX = {'x': (0, 2, 1), 'y': (1, 0, 2), 'z': (2, 0, 1)}


def prism(poly, t0, t1, ax='x', c=0.0, q=0.0):
    """Çizimi kalınlaştırır. Çizim eksenleri (yatay, dikey): 'x' yandan (z, y), 'y' üstten (x, z), 'z' önden (x, y)."""
    P = shapely.affinity.scale(poly if hasattr(poly, 'geom_type') else Polygon(poly), MM, MM, origin=(0, 0))
    w, u, v = AX[ax]
    m, hw, c, q = (t0 + t1) / 2 * MM, abs(t1 - t0) / 2 * MM, c * MM, q * MM
    F = outline(P)
    lo, hi = np.zeros(3), np.zeros(3)
    lo[[u, v]], hi[[u, v]] = P.bounds[:2], P.bounds[2:]
    lo[w], hi[w] = m - hw, m + hw
    return S.S(lambda p: _edge(F(p[:, u], p[:, v]), np.abs(p[:, w] - m) - hw, c, q), lo, hi)


def turn(ax=0.0, ay=0.0, az=0.0):
    """Derece cinsinden x, y, z çevresinde sırayla dönüş."""
    a, b, c = np.radians([ax, ay, az])
    X = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    Y = np.array([[np.cos(b), 0, np.sin(b)], [0, 1, 0], [-np.sin(b), 0, np.cos(b)]])
    Z = np.array([[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]])
    return Z @ Y @ X


def place(f, o=(0, 0, 0), R=None):
    """Katıyı taşır/döndürür. R: sütunları yerel eksenlerin dünyadaki yönleri."""
    o = v3(o); R = np.eye(3) if R is None else np.asarray(R, float)
    K = np.array([[a, b, c] for a in (f.lo[0], f.hi[0]) for b in (f.lo[1], f.hi[1]) for c in (f.lo[2], f.hi[2])]) @ R.T + o
    return S.S(lambda p: f((p - o) @ R), K.min(0), K.max(0))


def meet(a, b, c=0.0, q=0.0):
    """Kesişim; kutusu iki kutunun ortağıdır."""
    c, q = c * MM, q * MM
    return S.S(lambda p: _edge(a(p, 1.0), b(p, 1.0), c, q), np.maximum(a.lo, b.lo), np.minimum(a.hi, b.hi))


def minus(a, *tools, c=0.0):
    """Talaş kaldırma: delik ve cep ağızlarında c kadar pah kalır."""
    c = c * MM
    def fn(p):
        d = a(p)
        for t in tools: d = _edge(d, -t(p), c, 0)
        return d
    return S.S(fn, a.lo, a.hi)


def add(*f, k=0.0): return S.union(*f, k=k * MM)
def lr(f): """x=0'da aynasıyla birlikte."""; return f.mirror()


# ---------------------------------------------------------------- çizim (mm, shapely)
def fil(pts, step=4.0):
    """Köşeleri yuvarlatılmış çokgen: [(u, v[, yarıçap])]."""
    P = [np.array(p[:2], float) for p in pts]; R = [p[2] if len(p) > 2 else 0 for p in pts]; n = len(P)
    out = []
    for i in range(n):
        a, b, c = P[i - 1], P[i], P[(i + 1) % n]; u, w = M.unit(a - b), M.unit(c - b)
        h = np.arccos(np.clip(u @ w, -1, 1)) / 2
        if R[i] <= 0 or h > 1.565: out.append(b); continue
        t = min(R[i] / np.tan(h), np.linalg.norm(a - b) * .499, np.linalg.norm(c - b) * .499)
        r = t * np.tan(h); o = b + M.unit(u + w) * r / np.sin(h); s, e = b + u * t - o, b + w * t - o
        g = np.arctan2(s[0] * e[1] - s[1] * e[0], s @ e); k = max(int(abs(np.degrees(g)) / step), 1)
        for j in range(k + 1):
            q = g * j / k
            out.append(o + [s[0] * np.cos(q) - s[1] * np.sin(q), s[0] * np.sin(q) + s[1] * np.cos(q)])
    return Polygon(out)


def disc(x, y, r): return Point(x, y).buffer(r, quad_segs=24)
def hull(*g): return unary_union(g).convex_hull
def inner(g, r): """İçbükey köşelere freze yarıçapı."""; return g.buffer(r, quad_segs=16).buffer(-r, quad_segs=16)
def outer(g, r): """Dışbükey köşeleri yuvarlar."""; return g.buffer(-r, quad_segs=16).buffer(r, quad_segs=16)
def twin(g): return unary_union([g, shapely.affinity.scale(g, -1, 1, origin=(0, 0))])
def both_sides(zones): return [q for z in zones for q in (z, shapely.affinity.scale(z, -1, 1, origin=(0, 0)))]


# ---------------------------------------------------------------- ağ
def _grad(f, p, e=3e-5):
    k = np.array([[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]], float)
    return M.unit(sum(k[i] * f(p + k[i] * e, 1.0)[:, None] for i in range(4)))


def contour(f, h=0.6, half=False):
    """İkili konturlama: her hücrede yüzey düzlemlerinin en iyi kesişimi köşe olur, kenarlar keskin kalır. h: adım (mm); pah en az 1.6 h olmalı.
    half: x=0'da simetrik katının yalnız sol yarısını örnekler. -> köşeler, üçgenler"""
    h = h * MM * TASLAK
    lo, hi = f.lo - .002 - h * np.array([.37, .41, .29]), f.hi + .002
    B = 10; size = B * h
    grid = lambda d: np.stack(np.meshgrid(*[np.arange(k) for k in d], indexing='ij'), -1).reshape(-1, 3)
    if half: lo[0] = -h / 2
    dim = np.maximum(np.ceil((hi - lo) / size).astype(int), 1)
    I = grid(dim); d = f(lo + (I + .5) * size, 1.0); vol = np.where(d < 0, -1.0, 1.0).reshape(dim)
    J = I[np.abs(d) < size * 1.35]; loc = grid([B + 1] * 3)
    for a in range(3): vol = np.repeat(vol, B, a)
    vol = np.pad(vol, ((0, 1),) * 3, mode='edge'); nc = vol.shape; mul = np.array([nc[1] * nc[2], nc[2], 1])
    for s in range(0, len(J), 300):
        q = (J[s:s + 300, None] * B + loc[None]).reshape(-1, 3)
        vol[q[:, 0], q[:, 1], q[:, 2]] = f(lo + q * h, 1.0)
    neg = vol < 0; P, N, C, quad = [], [], [], []; E = np.eye(3, dtype=int)
    for a in range(3):  # işaret değiştiren ızgara kenarları
        cut = [slice(None)] * 3; nxt = list(cut); cut[a], nxt[a] = slice(0, -1), slice(1, None)
        i = np.argwhere(neg[tuple(cut)] != neg[tuple(nxt)])
        i = i[i[:, 0] > 0] if half and a else i[i[:, 0] >= half]
        e, eb, ec = E[a], E[(a + 1) % 3], E[(a + 2) % 3]
        d0, d1 = vol[tuple(i.T)], vol[tuple((i + e).T)]; ins = d0 < 0
        t0, t1 = np.zeros(len(i)), np.ones(len(i)); t = d0 / (d0 - d1)
        for _ in range(4):
            v = f(lo + (i + t[:, None] * e) * h, 1.0); m = (v < 0) == ins
            t0, d0, t1, d1 = np.where(m, t, t0), np.where(m, v, d0), np.where(m, t1, t), np.where(m, d1, v)
            g = d0 - d1; ok = np.abs(g) > 1e-12
            t = np.where(ok, t0 + (t1 - t0) * d0 / np.where(ok, g, 1), (t0 + t1) / 2)
        p = lo + (i + t[:, None] * e) * h
        ids = np.stack([i - eb - ec, i - ec, i, i - eb], 1) @ mul
        quad.append(np.where(ins[:, None], ids, ids[:, ::-1]))
        P.append(np.repeat(p, 4, 0)); N.append(np.repeat(_grad(f, p), 4, 0)); C.append(ids.reshape(-1))
    P, N = np.vstack(P), np.vstack(N)
    u, inv = np.unique(np.concatenate(C), return_inverse=True)
    k = len(u)
    acc = lambda w: np.stack([np.bincount(inv, w[:, j], minlength=k) for j in range(w.shape[1])], 1)
    mp = acc(P) / np.bincount(inv, minlength=k)[:, None]; r = ((P - mp[inv]) * N).sum(1, keepdims=True)
    A = acc((N[:, :, None] * N[:, None]).reshape(-1, 9)).reshape(-1, 3, 3)
    w, V = np.linalg.eigh(A)
    iw = np.where(w > .08 * w[:, -1:], 1 / np.maximum(w, 1e-9), 0)
    x = mp + np.einsum('nij,nj->ni', V, iw * np.einsum('nji,nj->ni', V, acc(N * r)))
    c0 = lo + np.stack([u // mul[0], u // nc[2] % nc[1], u % nc[2]], 1) * h
    x = np.clip(x, c0 - h * .1, c0 + h * 1.1); mid0 = half & (u < mul[0]); x[mid0, 0] = 0
    for _ in range(2):
        v = f(x, 1.0); bad = np.abs(v) > h * .02
        if bad.any(): x[bad] -= v[bad, None] * _grad(f, x[bad]); x[mid0, 0] = 0
    q = np.searchsorted(u, np.vstack(quad))
    mid = lambda i, j: np.abs(f((x[q[:, i]] + x[q[:, j]]) / 2, 1.0))
    ac = (mid(0, 2) <= mid(1, 3) + h * 1e-4)[:, None]
    T = np.vstack([np.where(ac, q[:, [0, 1, 2]], q[:, [0, 1, 3]]), np.where(ac, q[:, [0, 2, 3]], q[:, [1, 2, 3]])])
    if half:
        m = np.arange(k) + k; m[mid0] = np.where(mid0)[0]
        x, T = np.vstack([x, x * [-1, 1, 1]]), np.vstack([T, m[T][:, ::-1]])
    ar = np.linalg.norm(np.cross(x[T[:, 1]] - x[T[:, 0]], x[T[:, 2]] - x[T[:, 0]]), axis=1); return x, T[ar > 1e-13]


def _comp(a, b, n): return connected_components(coo_matrix((np.ones(len(a)), (a, b)), shape=(n, n)), directed=False)


def shade(x, T, f=None, crease=34, soft_edge=1.7, tol=32):
    """Köşe normalleri: yön, köşenin hemen içinden katının eğiminden okunur; kırık kenarda köşe ayrılır. -> (v, n, t)
    soft_edge (mm): bundan dar dışbükey yüzler (pah) komşu geniş yüzün normalini paylaşır ve yumuşak parlar; 0 ise pahlar da keskin kalır.
    tol (derece): katıdan okunan yön üçgenin yönünden bundan fazla saparsa üçgeninki geçerlidir (leke önlenir)."""
    fn = np.cross(x[T[:, 1]] - x[T[:, 0]], x[T[:, 2]] - x[T[:, 0]])
    ar = np.linalg.norm(fn, axis=1) / 2; m = len(T); c = x[T].mean(1); g = M.unit(fn)
    w = np.repeat(ar, 3); k3 = np.arange(3 * m).reshape(m, 3)
    if f is None: cn = np.repeat(g, 3, 0)
    else:
        cn = _grad(f, (x[T] * .85 + c[:, None] * .15).reshape(-1, 3))
        bad = (cn * np.repeat(g, 3, 0)).sum(1) < np.cos(np.radians(tol))
        cn[bad] = np.repeat(g, 3, 0)[bad]
    E = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
    ca, cb = (np.concatenate([k3[:, (i + j) % 3] for i in range(3)]) for j in (0, 1))
    fl = E[:, 0] > E[:, 1]; a, b = np.where(fl, cb, ca), np.where(fl, ca, cb)
    key = E.min(1) * len(x) + E.max(1); o = np.argsort(key, kind='stable')
    same = key[o][1:] == key[o][:-1]; i, j = o[:-1][same], o[1:][same]
    p, q = np.concatenate([a[i], b[i]]), np.concatenate([a[j], b[j]])
    s = (cn[p] * cn[q]).sum(1) > np.cos(np.radians(crease))
    n, lab = _comp(p[s], q[s], 3 * m); vid = np.zeros(n, int); vid[lab] = T.reshape(-1)
    Nn = np.stack([np.bincount(lab, cn[:, k] * w, minlength=n) for k in range(3)], 1)
    to = np.arange(n); multi = np.bincount(vid, minlength=len(x)) > 1
    if f is not None and soft_edge and multi.any():
        near = np.where(multi[T].any(1))[0]; q, gq = c[near], g[near]
        u = M.unit(np.cross(gq, np.where(np.abs(gq[:, :1]) < .7, [[1., 0, 0]], [[0, 1., 0]])))
        v = np.cross(gq, u); d = soft_edge * .85 * MM; th = np.zeros(len(near), bool)
        for r in range(6):
            k = u * np.cos(r * np.pi / 6) + v * np.sin(r * np.pi / 6)
            th |= (f(q + k * d, 1.0) > .00011) & (f(q - k * d, 1.0) > .00011)
        thin = np.zeros(m); thin[near] = th; wt = np.bincount(lab, w, minlength=n)
        thin = np.bincount(lab, np.repeat(thin, 3) * w, minlength=n) > wt * .5
        un = M.unit(Nn); o = np.argsort(vid, kind='stable')
        for q in np.split(o, np.where(np.diff(vid[o]))[0] + 1):
            if len(q) < 2: continue
            wide = q[~thin[q]]
            for k in q[thin[q]]:  # dar öbek, kendisine en yatık duran geniş yüze katılır; hepsi darsa tek köşe olur
                if len(wide): h = un[wide] @ un[k]; to[k] = wide[h.argmax()] if h.max() > .45 else k
                else: to[k] = q[0]
        N2 = np.zeros_like(Nn); keep = (to == np.arange(n)) | thin[to]
        np.add.at(N2, to[keep], Nn[keep]); Nn = N2
    used, nid = np.unique(to[lab], return_inverse=True); return x[vid[used]], M.unit(Nn[used]), nid.reshape(-1, 3)


def thin_out(x, T, err, n=None, nw=0.0):
    """Biçime bakan sadeleştirme (err mm). n, nw (mm): köpük gibi yumuşak yüzeylerde parlamanın bozulması da hataya sayılır."""
    r = bake.simplify(x, np.zeros_like(x) if n is None else n, T, err * MM, nw * MM)
    u, i = np.unique(r, return_inverse=True)
    return x[u], i.reshape(-1, 3)


def seen(x, T, hide):
    """Bütünüyle `hide` katısının içinde kalan üçgenleri atar."""
    return T if hide is None else T[~((hide(x, 1.0) < 0)[T].all(1) & (hide(x[T].mean(1), 1.0) < 0))]


def tube_in(r, half=60, axis='x', at=(0, 0, 0)):
    """Deliği dolduran boru (gidon, direksiyon borusu): r deliğin yarıçapı."""
    u = np.array({'x': (1., 0, 0), 'y': (0, 1., 0)}[axis]) * half
    return cyl(np.array(at) - u, np.array(at) + u, r + .08)


def mill(p, f, mat, h=0.5, half=False, far=None, err=(.12, .55, .85, 2.8), keep=0, sharp=True, tol=None, nw=0.0, hide=None, mid=None):
    """Katıyı düzey düzey ekler: 0 pahları keskin, 1 pahları yumuşak, 2 ve 3 `far` katısından (yoksa aynı katı) sade ağ.
    keep=1 yalnız yakın düzeyler, 2 yalnız vitrin. sharp=False: döküm ve kauçukta kenarlar 0. düzeyde de yumuşak. tol: `shade` sınırı (köpükte geniş).
    hide: bu katının (gidon, komşu parça) içinde kalan yüzler 0 ve 1. düzeyde atılır; uzakta gidon az köşeli olduğundan deliğin içi görünür, kalır.
    mid: 1. düzeyin katısı (ince pahları olmayan sürüm); yoksa f."""
    if not sharp: nw, tol = nw or .6, tol or 70
    x, T = contour(f, h, half); n = _grad(f, x) if nw else None; a, t = thin_out(x, T, err[0], n, nw)
    t = seen(a, t, hide)
    p.add(shade(a, t, f, 30, 0 if sharp else 1.7, tol or 26), mat, L0)
    if mid is not None:
        f = mid; x, T = contour(f, h, half); n = _grad(f, x) if nw else None
    if keep < 2:
        a, t = thin_out(x, T, err[1], n, nw); t = seen(a, t, hide)
        p.add(shade(a, t, f, 36, 1.7, tol or 32), mat, L1)
    if keep < 1:
        if far is not None: f = far; x, T = contour(f, h * 1.5, half)
        for e, lv, crease, lim in ((err[2], L2, 40, 32), (err[3], L3, 45, 36)):
            a, t = thin_out(x, T, e)
            p.add(shade(a, t, f, crease, 0, tol or lim), mat, lv)
    return p


# ---------------------------------------------------------------- tornalama, vida, mil
def lathe(prof, a, axis, seg=40, crease=30, **kw): return M.lathe(np.asarray(prof, float) * MM, v3(a), axis, seg, crease, **kw)
def rod(a, b, r, r1=None, seg=20, c=0.6): return M.rod(v3(a), v3(b), r * MM, None if r1 is None else r1 * MM, seg, c * MM)


def turned(p, prof, a, axis, mat, seg=18, lo=None, crease=40):
    """Tornalanmış küçük parça: 0. düzeyde tam kesit, 1. düzeyde az köşeli `lo` kesiti (yoksa aynısı)."""
    p.add(lathe(prof, a, axis, seg, crease), mat, L0)
    p.add(lathe(lo or prof, a, axis, max(seg * 5 // 9, 6), 50), mat, L1)


def facing(at, axis, r, seg=8, up=0.0):
    """Eksene dik düz çokgen yüz: uzak düzeylerde vida başı, cam, kapak yerine geçer."""
    F_ = S.frame_of(axis); a = np.arange(seg) / seg * 2 * np.pi; w = M.unit(axis)
    V = v3(at) + w * up * MM + (np.cos(a)[:, None] * F_[0] + np.sin(a)[:, None] * F_[1]) * r * MM
    return V, np.tile(w, (seg, 1)), np.array([(0, i, i + 1) for i in range(1, seg - 1)])


# vida çapı -> baş yarıçapı, yüksekliği, alyan yarıçapı
HEAD = {2.5: (2.25, 1.6, 1.0), 3: (2.75, 2.6, 1.3), 4: (3.5, 3.6, 1.75), 5: (4.25, 4.6, 2.35), 6: (5.0, 5.6, 2.9)}


def screw(p, at, axis, d=5, h=None, mat='steel', kind='cap', far=.6, near=True, tall=False):
    """Alyan başlı vida; at: başın oturduğu nokta. Düzey 1'de az köşeli, yuvası koyu düz yüz; 2'de yalnız `far` mm yukarı alınmış baş yüzü
    (None: hiç). tall: yüzeyden çıkık duran başın yanı da 2. düzeyde kalır."""
    r, hh, hx = HEAD[d]; h = h or hh; p.add(M.bolt(v3(at), axis, r * MM, h * MM, hx * MM, kind, 16), mat, L0)
    if h < 2.8: p.add(facing(at, axis, hx * 1.06, 6, .12), 'dark', L0)  # alçak başta yuva oturma yüzüne kadar iner: altındaki parça görünmesin
    if near:
        p.add(lathe([(r, -.2), (r, h)], at, axis, 8, 40), mat, L1)
        p.add(facing(at, axis, r, 8, h), mat, L1)
        p.add(facing(at, axis, hx * 1.1, 6, h + .06), 'dark', L1)
    if far is not None:
        p.add(facing(at, axis, r, 8, h + far), mat, L2)
        p.add(facing(at, axis, hx, 6, h + far + .15), 'dark', L2)
        if tall: p.add(lathe([(r, -.6), (r, h + far)], at, axis, 8, 40), mat, L2)


def tiny(p, at, axis, r=2.1, h=.6, mat='steel', seg=10, far=False):
    """Küçük kapak vidası: pahlı baş ve koyu yuva; 1. düzeyde iki düz yüz. far: telefon düzeyinde de tek yüz olarak kalır."""
    if far: p.add(facing(at, axis, r * 1.1, 5, h + .5), mat, L2)
    p.add(lathe([(r, -.3), (r, h * .5), (r - .35, h)], at, axis, seg, 50), mat, L0)
    p.add(facing(at, axis, r - .35, seg, h), mat, L0)
    p.add(facing(at, axis, r, 7, h), mat, L1)
    p.add(facing(at, axis, r * .48, 6, h + .05), 'dark', L0)
    p.add(facing(at, axis, r * .5, 4, h + .06), 'dark', L1)


def pin(p, at, axis, r, h0, h1, mat='steel', hexr=0.0, seg=14, far=False):
    """Mil/perçin başı: silindir, pah ve düz tepe; hexr verilirse koyu alyan yuvası. h0..h1: eksen boyunca, at'ten."""
    p.add(lathe([(r, h0), (r, h1 - .4), (r - .5, h1)], at, axis, seg, 40), mat, L0)
    p.add(facing(at, axis, r - .5, seg, h1), mat, L0)
    p.add(lathe([(r, h0), (r, h1)], at, axis, 8, 40), mat, L1); p.add(facing(at, axis, r, 8, h1), mat, L1)
    if hexr: p.add(facing(at, axis, hexr, 6, h1 + .06), 'dark', L01)
    if far: p.add(facing(at, axis, r, 8, h1 + .3), mat, L2); p.add(facing(at, axis, r * .5, 6, h1 + .45), 'dark', L2)


def dial(p, a, axis, r, w, n=8, mat='brakeC', dip=.8):
    """Parmakla çevrilen tırtıllı ayar tekeri: dişli kenar, iki düz yüz; uzakta düz silindir."""
    F_ = S.frame_of(axis); a = np.asarray(a, float); u = M.unit(axis); k = np.arange(n * 4)
    g = k / (n * 4) * 2 * np.pi; rad = np.where(k % 4 < 2, r, r - dip); j = np.roll(k, -1)
    D = np.cos(g)[:, None] * F_[0] + np.sin(g)[:, None] * F_[1]
    Q = a + D * rad[:, None]; e = M.unit(np.cross(Q[j] - Q, u)); e *= np.sign((e * D).sum(1))[:, None]
    m = n * 4
    side = (np.concatenate([Q, Q[j], Q[j] + u * w, Q + u * w]), np.tile(e, (4, 1)),
            np.concatenate([np.stack([k, k + m, k + 2 * m], 1), np.stack([k, k + 2 * m, k + 3 * m], 1)]))
    ends = [(np.vstack([Q + u * t, a + u * t]), np.tile(u * s, (m + 1, 1)), np.stack([k, j, np.full(m, m)], 1)) for s, t in ((1, w), (-1, 0))]
    p.add(M.join(*[M._outward(v * MM, n_, t) for v, n_, t in (side, *ends)]), mat, L0)
    r -= dip * .3
    p.add(lathe([(r, 0), (r, w)], a, axis, 9, 50), mat, L1)
    for s, t in ((1, w), (-1, 0)): p.add(facing(a + u * t, u * s, r, 9), mat, L1)


def hose_end(p, a, axis, r=4.9, mat='ano'):
    """Hortum çıkışı: sıkma somunu, kauçuk körük ve hortumun ilk santimi. a: gövdenin yüzü."""
    a, w = np.asarray(a, float), M.unit(axis)
    p.add(M.hexa(v3(a - w * .4), w, r * MM, .0056), mat, L0)
    p.add(lathe([(r, -.4), (r, 5.2), (3, 5.3)], a, w, 6, 30), mat, L1)
    p.add(lathe([(3.8, 5), (3.8, 6.4), (3.1, 7.2), (3.6, 8.2), (3.0, 9.4), (3.4, 10.6), (2.4, 14.5)], a, w, 12, 60), 'rubber', L0)
    p.add(lathe([(3.8, 5), (3.4, 10.8), (2.4, 14.5)], a, w, 7, 60), 'rubber', L1)
    p.add(lathe([(4.4, -.4), (4.2, 5), (2.6, 14.5)], a, w, 6, 60), mat, L2)


def cable_exit(p, a, axis, mat='ano'):
    """Tel çıkışı: tırtıllı ayar kovanı ve kablo yüksüğü. a: gövdenin yüzü. Kablonun başladığı nokta a + 12.5 mm."""
    a, w = np.asarray(a, float), M.unit(axis); at = lambda t: a + w * t
    p.add(rod(at(-1), at(2), 3.0, seg=12, c=.3), 'steel', L0)
    dial(p, at(1.2), w, 4.3, 5.6, 9, mat, .7)
    turned(p, [(3.5, 6.6), (3.5, 7.6), (2.9, 8.2), (2.9, 11.6), (2.2, 12.6)], a, w, 'plastic', 12, [(3.2, 6.6), (2.9, 11.6), (2.2, 12.6)])
    p.add(lathe([(4.2, -.4), (4.0, 7), (2.2, 12.6)], a, w, 6, 60), mat, L2)


# ---------------------------------------------------------------- gidon boğazları
def top_cap(p, y, r=17.2, mat='anoC', h=4.4):
    """Ön yükleme kapağı ve M6 cıvatası."""
    full = [(r - .5, 0), (r, .5), (r, h * .45), (r - 1.8, h - .3), (r - 2.6, h), (7.2, h), (6.4, h - 1.6), (0, h - 1.6)]
    turned(p, full, (0, y, 0), (0, 1, 0), mat, 40, [(r, 0), (r, h * .45), (r - 2.2, h), (7, h), (6.4, h - 1.5), (4.4, h - 1.6)], 24)
    p.add(lathe([(r, 0), (r, h * .5), (r - 2, h), (0, h)], (0, y, 0), (0, 1, 0), 12, 50), mat, L2)
    p.add(lathe([(r, 0), (r - 1, h), (0, h)], (0, y, 0), (0, 1, 0), 12, 50), mat, L3)
    screw(p, (0, y + h - 1.6, 0), (0, 1, 0), 6, h=1.5, far=.35)
    return y + h


def spacer(p, y0, y1, r=17.2, mat='ano'):
    """Ara pulu. Üst üste geldiklerinden yalnız dış yüz ve pahlar."""
    p.add(lathe([(r - .7, y0 + .02), (r, y0 + .45), (r, y1 - .45), (r - .7, y1 - .02)], (0, 0, 0), (0, 1, 0), 36, 30), mat, L0)
    p.add(lathe([(r, y0), (r, y1 - .4), (r - .9, y1)], (0, 0, 0), (0, 1, 0), 20, 40), mat, L1)
    for seg, lv in ((12, L2), (8, L3)): p.add(lathe([(r, y0), (r, y1)], (0, 0, 0), (0, 1, 0), seg, 50), mat, lv)


def under(p, y1, r=17.2):
    """Boğazın altındaki pullar. JS tek taçlı boğazı yatak kapağından 6 mm yukarıya kurar: ikinci pul o boşluğu doldurur (boşluk kalkarsa kapağın
    içinde kalır)."""
    spacer(p, 0, y1, r); spacer(p, -6.2, .04, r)


def steerer(p, y0, y1, seat, r=14.3):
    """Sıkma yarığından görünen direksiyon borusu şeridi ve yarığın dibini kapatan pul yüzü (seat: alttaki pulun üstü)."""
    a = np.radians([148, 180, 212]); D = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
    V = np.vstack([D * r + [0, y0, 0], D * r + [0, y1, 0]]) * MM
    p.add(M._outward(V, np.vstack([D, D]), np.array([(0, 1, 4), (0, 4, 3), (1, 2, 5), (1, 5, 4)])), 'dark', L01)
    q = v3([(-1.6, seat, -14), (1.6, seat, -14), (1.6, seat, -16.9), (-1.6, seat, -16.9)])
    p.add((q, np.tile([0., 1, 0], (4, 1)), np.array([(0, 1, 2), (0, 2, 3)])), 'dark', L01)


def stem_dm():
    """Çift taç boğazı: taca dört M6 ile oturan tek parça gövde; gidonu 55 derece öne yatık iki ayrı kapak sıkar. Ortadaki boşluktan taç kapağı
    görünür."""
    p = M.Part('stem_dm'); R, zc, yc = 17.5, 50, 22; a = np.radians(55)
    n, s = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)])
    at = lambda k, t: tuple(np.array([zc, yc]) + n * k + s * t)  # (z, y): k bölme düzlemine dik, t boyunca
    side = fil([(-17, .3, .6), (-17, 11.5, 3.5), (5.5, 12.3, 9), (*at(-10.5, 30.2), 4), (*at(-.9, 30.2), 1), (*at(-.9, -30.2), 1), (71, .3, 1)])
    X, Z0, Z1, B = 22.6, -7.5, 14.6, 23.7
    foot = unary_union([disc(X, Z0, 7.8), disc(X, Z1, 7.9), rect(X - 6, Z0, X + 5.6, Z1)])
    arm = Polygon([(X - 7.4, Z1), (X + 7.9, Z1), (28, 32), (28, 84), (11.5, 84), (11.5, 25)])
    plan = twin(inner(unary_union([foot, arm]), 5).difference(disc(0, 0, 15.6)))
    body = meet(prism(side, -40, 40), prism(plan, -1, 60, 'y'), .9)
    web = prism(rect(-12.5, 20.6, 12.5, 30.5), .3, 12.3, 'y', .8)
    body = add(body, minus(web, prism(outer(rect(-8, 23, 8, 28), 1.6), 9, 20, 'y'), c=.8))
    bar = cyl((-40, yc, zc), (40, yc, zc), R + .05)
    wells = [cyl((e * X, 6.2, z), (e * X, 70, z), 5.5) for e in (1, -1) for z in (Z0, Z1)]
    body = minus(minus(body, bar, *wells, c=.8), cyl((0, -5, 0), (0, 4.6, 0), 17.9))
    far = minus(add(meet(prism(side, -40, 40), prism(plan, -1, 60, 'y'), .9), web), bar, wells[1], wells[3])
    mill(p, body, 'stem', .5, True, far, hide=tube_in(R + .05, at=(0, yc, zc)))
    for e in (1, -1):
        for z, up in ((Z0, .9), (Z1, 0)): screw(p, (e * X, 6.2, z), (0, 1, 0), 6, far=up)
    # kapak: yerel çizim (t, k), sonra bölme düzlemine döndürülür
    cap = outer(inner(unary_union([rect(-30.2, .9, 30.2, 11.2), disc(0, 0, 23).intersection(rect(-30, .9, 30, 30))]), 3), 1.4)
    W = np.array([[1, 0, 0], [0, n[1], s[1]], [0, n[0], s[0]]])
    groove = meet(minus(prism(rect(16.6, -40, 22.9, 40), -5, 30, 'y'), cyl((-40, 0, 0), (40, 0, 0), 21.2)), prism(rect(-16.5, 6, 16.5, 40), 0, 40))
    bore = cyl((-40, 0, 0), (40, 0, 0), R + .05)
    solid = prism(cap, 11.5, 28, 'x', .9)
    cuts = [groove, *[cyl((19.75, 6.2, e * B), (19.75, 40, e * B), 4.8) for e in (1, -1)]]
    put = lambda f: place(f, (0, yc, zc), W)
    q = M.Part()
    mill(q, put(minus(solid, bore, *cuts, c=.8)), 'stem', .5, far=put(minus(solid, bore)), hide=tube_in(R + .05, at=(0, yc, zc)),
         mid=put(minus(solid, bore, *cuts)), err=(.12, .4, .85, 2.8))
    p.merge(q); p.merge(q, np.diag([-1., 1, 1]))
    for e in (1, -1):
        for t in (B, -B): z, y = at(6.2, t); screw(p, (e * 19.75, y, z), (0, n[1], n[0]), 5, far=.7)
    return p


def stem_trail():
    """40 mm enduro boğazı: tek kütükten frezelenmiş gövde, H biçimli dört cıvatalı ön kapak, arkada karşılıklı iki sıkma cıvatası."""
    p = M.Part('stem_trail'); R, zc, yc, B, X = 17.5, 40, 22, 22.9, 17.6
    bar = cyl((-40, yc, zc), (40, yc, zc), R + .05)
    ring_ = cyl((0, 2.6, 0), (0, 41, 0), 19.4, c=.9)
    lug = meet(prism(outer(rect(-11.6, -25.6, 11.6, -8), 3), 3.8, 39.8, 'y', .9), cyl((0, 0, 0), (0, 50, 0), 40))
    shell_ = inner(unary_union([disc(zc, yc, 22.3), rect(28.5, yc - 29.6, zc, yc + 29.6)]), 3.5).intersection(rect(0, -20, zc - .9, 70))
    clamp = meet(prism(outer(shell_, .8), -26, 26, 'x', .9), prism(outer(rect(-26, 0, 26, 60), 2.4), -20, 70, 'y'), .9)
    neck = meet(prism(fil([(-2, 4), (22, 1, 9), (30, 0), (30, 44), (22, 43, 9), (-2, 39.6)]), -40, 40),
                prism(fil([(-17.6, -2), (17.6, -2), (16.2, 10, 8), (20, 30), (-20, 30), (-16.2, 10, 8)]), -20, 70, 'y'), .9)
    body = add(add(ring_, lug, k=2.2), neck, clamp, k=2.6)
    gaps = [prism(outer(rect(-9.4, yc + e * 39 - 16.6, 9.4, yc + e * 39 + 16.6), 2.5), 20, 60, 'z') for e in (1, -1)]
    heads = [cyl((e * 7, y, -19.6), (e * 30, y, -19.6), 4.8) for e, y in ((1, 12), (-1, 31.6))]
    core = minus(body, bar, cyl((0, -5, 0), (0, 60, 0), 14.4), c=.8)
    far = minus(core, *gaps)
    fine = minus(minus(core, *gaps, *heads, c=.8), box((0, 22, -24), (.85, 40, 13)))
    full = add(tube_in(R + .05, at=(0, yc, zc)), tube_in(14.4, axis='y'))
    mill(p, fine, 'stem', .5, far=far, hide=full)
    steerer(p, 3, 40.6, 2.72)
    for e, y in ((1, 12), (-1, 31.6)): screw(p, (e * 7, y, -19.6), (e, 0, 0), 5, far=.4)
    # ön kapak
    face = outer(inner(unary_union([rect(zc + .9, yc - 29.6, zc + 11.4, yc + 29.6), disc(zc, yc, 22.6).intersection(rect(zc + .9, -30, 90, 80))]), 3),
                 1.4)
    plate = meet(prism(face, -26, 26, 'x', .9), prism(outer(rect(-26, yc - 29.6, 26, yc + 29.6), 3), 30, 80, 'z'), .9)
    win = [prism(outer(rect(-8.4, yc + e * 24 - 16, 8.4, yc + e * 24 + 16), 3.2), 30, 80, 'z') for e in (1, -1)]
    pocket = prism(outer(rect(-6.4, yc - 4.2, 6.4, yc + 4.2), 1.6), zc + 21.7, 90, 'z')
    plate_far = minus(plate, bar, *win)
    plate = minus(plate, bar, *win, pocket, *[cyl((e * X, yc + g * B, zc + 6.6), (e * X, yc + g * B, 90), 4.8) for e in (1, -1) for g in (1, -1)],
                  c=.8)
    mill(p, plate, 'stem', .5, True, plate_far, hide=full)
    p.add(M.plate(np.array(outer(rect(yc - 3.8, -6, yc + 3.8, 6), 1.3).exterior.coords)[:-1] * MM, 0, .0005, .0002,
                  np.array([[0, 0, 1], [0, 1, 0], [1, 0, 0]]), v3((0, 0, zc + 21.75))), 'anoC', L01)
    for e in (1, -1):
        for g in (1, -1): screw(p, (e * X, yc + g * B, zc + 6.6), (0, 0, 1), 5, far=.7)
    under(p, 2.7, 17.4); spacer(p, 40.9, 46.1); top_cap(p, 46)
    return p


def stem_dj():
    """Dirt jump boğazı: köşeli, kalın bir blok; kalın düz ön kapak, sağdan iki M6 sıkma, yanlarda boşaltma cebi."""
    p = M.Part('stem_dj'); R, zc, yc, B, X = 15.9, 40, 22, 20.8, 17.4; bar = cyl((-40, yc, zc), (40, yc, zc), R + .05)
    side = fil([(-25.5, 3.2), (-25.5, 38.8), (-22.5, 41), (15, 41, 3), (24, 47.6, 3), (zc - .9, 47.6), (zc - .9, -3.6), (24, -3.6, 3), (15, 1.2, 3),
                (-22.5, 1.2)])
    plan = twin(fil([(0, -25.5), (13.5, -25.5), (20.4, -17, 2), (20.4, 17, 4), (25.6, 25, 3), (25.6, 60), (0, 60)]))
    core = minus(meet(prism(side, -40, 40), prism(plan, -20, 70, 'y'), 1.6), bar, cyl((0, -5, 0), (0, 60, 0), 14.4), c=.9)
    pocket = fil([(-9.5, 8.5, 2.5), (9, 8.5, 2.5), (15.5, 14, 2.5), (12, 21, 2.5), (15.5, 28, 2.5), (9, 33.7, 2.5), (-9.5, 33.7, 2.5)])
    cuts = [prism(pocket, e * 17.8, e * 30) for e in (1, -1)]
    heads = [cyl((-8, y, -20), (-40, y, -20), 5.6) for y in (11.6, 30.6)]
    full = add(tube_in(R + .05, at=(0, yc, zc)), tube_in(14.4, axis='y'))
    mill(p, minus(minus(core, *cuts, *heads, c=.9), box((0, 22, -24), (.9, 40, 13))), 'stem', .5, far=minus(core, *cuts), hide=full)
    steerer(p, 2, 40.6, 1.17)
    for y in (11.6, 30.6): screw(p, (-8, y, -20), (-1, 0, 0), 6, far=-.2)
    face = fil([(zc + .9, yc - 25.6), (zc + 10, yc - 25.6, 2), (zc + 21, yc - 12, 3), (zc + 21, yc + 12, 3), (zc + 10, yc + 25.6, 2),
                (zc + .9, yc + 25.6)])
    plate = meet(prism(face, -40, 40),
                 prism(fil([(-25.6, yc - 21), (-21, yc - 25.6), (21, yc - 25.6), (25.6, yc - 21), (25.6, yc + 21), (21, yc + 25.6), (-21, yc + 25.6),
                            (-25.6, yc + 21)]), 30, 90, 'z'), 1.4)
    win = prism(outer(rect(-6.2, yc - 10.5, 6.2, yc + 10.5), 2.5), 30, 90, 'z')
    seat = [cyl((e * X, yc + g * (B - .6), zc + 6.2), (e * X, yc + g * (B - .6), 90), 5.6) for e in (1, -1) for g in (1, -1)]
    mill(p, minus(plate, bar, win, *seat, c=.9), 'stem', .5, True, minus(plate, bar, win), hide=full)
    for e in (1, -1):
        for g in (1, -1): screw(p, (e * X, yc + g * (B - .6), zc + 6.2), (0, 0, 1), 6, far=1.6)
    under(p, 1.15, 17.8); a = np.arange(96) / 96 * 2 * np.pi; r = 17.6 - .9 * (np.cos(a * 12) > .55)
    p.add(M.plate(np.stack([np.cos(a) * r, np.sin(a) * r], 1) * MM, 0, .0052, .0007, np.array([[0, 1, 0], [1, 0, 0], [0, 0, 1]]), v3((0, 41.1, 0)),
                  crease=50), 'anoC', L01)
    p.add(rod((0, 41, 0), (0, 46.3, 0), 17.4, seg=12), 'anoC', L23)
    turned(p, [(9.6, 0), (9.0, 1.2), (0, 1.2)], (0, 46.2, 0), (0, 1, 0), 'anoC', 28)
    screw(p, (0, 47.35, 0), (0, 1, 0), 6, h=2.3, kind='dome', far=.1)
    return p


def stem_basic():
    """Giriş sınıfı dövme boğaz: yuvarlak hatlar, dolu ön kapak, üstünde ara pulları ve plastik kapak."""
    p = M.Part('stem_basic'); R, zc, yc, B, X = 15.9, 50, 22, 20.4, 14.6
    bar = cyl((-40, yc, zc), (40, yc, zc), R + .05)
    ring_ = cyl((0, 4.4, 0), (0, 40, 0), 18.2, q=2.2); lug = box((0, yc, -18.4), (10.5, 15.2, 6.2), 3.4)
    neck = S.Tube([v3(q) for q in ((0, 22, 2), (0, 22, 20), (0, 22, 36))], [.029, .026, .034], [.030, .029, .034], 2.7, n=40)
    shell_ = outer(inner(unary_union([disc(zc, yc, 20.6), rect(zc - 11.5, yc - 25.2, zc, yc + 25.2)]), 4),
                   2.4).intersection(rect(0, -20, zc - .9, 70))
    clamp = meet(prism(shell_, -22.5, 22.5, 'x', q=1.8), prism(outer(rect(-22.5, 0, 22.5, 70), 5), -20, 70, 'y'), q=1.8)
    core = minus(add(add(ring_, lug, k=4), neck, clamp, k=7), bar, cyl((0, -5, 0), (0, 60, 0), 14.4), c=.7)
    gaps = [prism(outer(rect(-6.6, yc + e * 34 - 13, 6.6, yc + e * 34 + 13), 4), 20, 60, 'z') for e in (1, -1)]
    heads = [cyl((-7, y, -18.6), (-40, y, -18.6), 4.8) for y in (13, 31)]
    full = add(tube_in(R + .05, at=(0, yc, zc)), tube_in(14.4, axis='y'))
    mill(p, minus(minus(core, *gaps, *heads, c=.8), box((0, 22, -24), (.85, 40, 13))), 'stem', .55, far=core, sharp=False, hide=full)
    steerer(p, 5, 39.6, 4.52)
    for y in (13, 31): screw(p, (-7, y, -18.6), (-1, 0, 0), 5, far=.2)
    face = outer(inner(unary_union([rect(zc + .9, yc - 25.2, zc + 8.6, yc + 25.2), disc(zc, yc, 20.6).intersection(rect(zc + .9, -30, 90, 80))]), 4),
                 2.4)
    shape = outer(inner(unary_union([*[disc(e * 15.4, yc + g * 18, 7.2) for e in (1, -1) for g in (1, -1)], rect(-22.5, yc - 14, 22.5, yc + 14),
                                     rect(-15, yc - 22, 15, yc + 22)]), 4), 3)
    plate = minus(meet(prism(face, -40, 40), prism(shape, 30, 90, 'z'), q=1.7), bar)
    mill(p, minus(plate, prism(outer(rect(-9, yc - 3.6, 9, yc + 3.6), 3.4), zc + 19.7, 90, 'z'), c=.7), 'stem', .55, True, plate, sharp=False,
         hide=full)
    for e in (1, -1):
        for g in (1, -1):
            p.add(rod((e * X, yc + g * B, zc + 7), (e * X, yc + g * B, zc + 9.2), 5.4, seg=18, c=.4), 'steel', L0)
            screw(p, (e * X, yc + g * B, zc + 8.6), (0, 0, 1), 5, h=3.4, far=.1, tall=True)
    under(p, 4.5); spacer(p, 39.9, 50.1); spacer(p, 50, 55.2, 17, 'alloy')
    top_cap(p, 55.1, 17, 'plastic', 5)
    return p


# ---------------------------------------------------------------- elcikler (eksen +x, avuç yukarı-arkada)
def hoops(xs, r0, r1, w0, w1, seg, a0=0.0, sweep=360.0, tip=True):
    """Kauçuk halkalar: her x'te tabanı w0, tepesi w1 olan çıkıntı (tip=False: tek sivri tepe). a0/sweep: yalnız bir yay için (derece, +y'den +z'ye)."""
    prof = [(r0, -w0 / 2), (r1, -w1 / 2), (r1, w1 / 2), (r0, w0 / 2)] if tip else [(r0, -w0 / 2), (r1, 0), (r0, w0 / 2)]
    full = sweep >= 360
    a = np.radians(a0 + np.arange(seg + (not full)) * sweep / seg)
    D = np.stack([np.zeros_like(a), np.cos(a), np.sin(a)], 1)
    out = []
    P = np.array(prof, float); d = np.diff(P, axis=0); nn = M.unit(np.stack([d[:, 1], -d[:, 0]], 1))
    k = len(a)
    for x in xs:
        for i in range(len(P) - 1):
            q = P[[i, i + 1]]
            V = (D[:, None] * q[None, :, :1] + np.array([1., 0, 0]) * (x + q[None, :, 1:])).reshape(-1, 3)
            N = np.repeat(D * nn[i, 0] + np.array([1., 0, 0]) * nn[i, 1], 2, 0)
            T = []
            for j in range(k if full else k - 1):
                m = (j + 1) % k
                T += [(2 * j, 2 * m, 2 * m + 1), (2 * j, 2 * m + 1, 2 * j + 1)]
            out.append(M._outward(V * MM, N, np.array(T)))
    return M.join(*out)


def pads(cells, r0, r1, taper=.5, fine=True):
    """Waffle takozları. cells: [(x orta, açı orta°, yarım boy mm, yarım açı°, eğim mm)]; tepe taban ölçüsünden `taper` mm dar. r0/r1: taban ve tepe
    yarıçapı ya da x'e bağlı işlev."""
    out = []; X = np.array([1., 0, 0]); dr = lambda a: np.array([0, np.cos(a), np.sin(a)])
    rad = lambda top, x: (r1 if top else r0)(x) if callable(r1) else (r1 if top else r0)
    for x, a, hx, ha, sk in cells:
        a, ha = np.radians(a), np.radians(ha); A = [-ha, 0, ha] if fine else [-ha, ha]; ta = taper / rad(1, x)
        def pt(u, v, top):
            q = x + u * (hx - taper * top) + sk * v / ha
            return X * q + dr(a + v * (1 - ta / ha * top)) * rad(top, q)
        for v0, v1 in zip(A, A[1:]):
            out.append((np.array([pt(u, v, 1) for u, v in ((-1, v0), (1, v0), (1, v1), (-1, v1))]), np.array([dr(a + v) for v in (v0, v0, v1, v1)])))
            for u in (-1, 1):
                q = np.array([pt(u, v0, 0), pt(u, v1, 0), pt(u, v1, 1), pt(u, v0, 1)])
                out.append((q, np.tile(M.unit(X * u + dr(a) * .3), (4, 1))))
        for v in (A[0], A[-1]):
            q = np.array([pt(-1, v, 0), pt(1, v, 0), pt(1, v, 1), pt(-1, v, 1)])
            t = np.cross(X, dr(a + v)) * np.sign(v)
            out.append((q, np.tile(M.unit(t + dr(a) * .3), (4, 1))))
    T = np.array([[0, 1, 2], [0, 2, 3]]); return M.join(*[M._outward(q * MM, n, T) for q, n in out])


def lock_ring(p, x0, x1, r=16.9, ang=132, mat='anoC', closed=False):
    """Elcik kilit bileziği: tek yarık ve teğet M3 cıvata. ang: cıvatanın yeri (+y'den +z'ye derece; önde altta avuca değmez)."""
    a = np.radians(ang); X = np.array([1., 0, 0]); O = (0, 0, 0)
    e, t = np.array([0, np.cos(a), np.sin(a)]), np.array([0, -np.sin(a), np.cos(a)])
    m = X * (x0 + x1) / 2; R = np.stack([X, t, e], 1); seat = e * 13.7 + m + t * 3.2
    far = minus(cyl((x0, 0, 0), (x1, 0, 0), r, c=1.0), cyl((x0 - 1, 0, 0), (x1 - 2.4 if closed else x1 + 1, 0, 0), 11.15))
    slit = box(e * 15 + m, (20, .75, 5.2), R=R.T); head = cyl(seat, seat + t * 12, 3.1)
    mill(p, minus(minus(far, head, c=.8), slit), mat, .5, keep=2, hide=tube_in(11.15, 134))
    screw(p, seat, t, 3, far=None, near=False)
    prof = [(11.2, x0), (r - 1, x0), (r, x0 + 1), (r, x1 - 1), (r - 1, x1), (0 if closed else 11.2, x1)]
    p.add(lathe(prof, O, X, 16, 50), mat, L1); p.add(lathe(prof, O, X, 12, 50), mat, L2)
    p.add(lathe([(r, x0), (r, x1), (14, x1 + .1)] if closed else [(11.2, x0), (r, x0 + .6), (r, x1)], O, X, 8, 60), mat, L3)


def grip_lock():
    """Çift kilitli yarış elciği: başparmakta mantar halkalar, avuçta waffle takozlar, parmak tarafında ince yaylar."""
    p = M.Part('grip_lock'); O, X = (0, 0, 0), (1, 0, 0); R0, R1 = 14.5, 16.5
    lock_ring(p, 0, 12.4)
    lock_ring(p, 117.6, 130, closed=True)
    prof = [(11.3, 12.5), (15.5, 12.5), (15.9, 13.0), (15.9, 14.9), (R0, 16), (R0, 114), (15.9, 115.1), (15.9, 117.0), (15.5, 117.5), (11.3, 117.5)]
    p.add(lathe(prof, O, X, 22), 'grip', L0)
    p.add(lathe([(15.7, 12.4), (15.7, 15), (R0, 16), (R0, 114), (15.7, 115), (15.7, 117.6)], O, X, 13), 'grip', L1)
    p.add(lathe([(15.7, 12.4), (15.7, 117.6)], O, X, 12, 50), 'grip', L2)
    p.add(lathe([(15.7, 12.4), (15.7, 117.6)], O, X, 8, 60), 'grip', L3)
    # mantar halkalar: ince boyunlu, başparmak altında ezilir
    p.add(hoops(18.6 + np.arange(7) * 3.2, R0 - .1, 16.7, 1.8, 1.0, 18), 'grip', L0)
    p.add(hoops(18.9 + np.arange(5) * 4.6, R0 - .1, 16.7, 2.7, 0, 10, tip=False), 'grip', L1)
    cells = lambda nx, nk, w, h: [(43.9 + (i + (k % 2) / 2) * 73.2 / nx, -48 + (k - (nk - 1) / 2) * 178.5 / nk, w, h, .8) for k in range(nk)
                                  for i in range(nx - (k % 2))]
    p.add(pads(cells(12, 7, 2.45, 10.4), R0 - .1, R1, .6, fine=False), 'grip', L0)
    p.add(pads(cells(7, 5, 4.1, 14.4), R0 - .1, R1, .8, fine=False), 'grip', L1)
    # parmak yanı: ince yaylar
    p.add(hoops(42.4 + np.arange(16) * 4.6, R0 - .1, 15.7, 2.2, .9, 6, 60, 138), 'grip', L0)
    p.add(hoops(45 + np.arange(6) * 11.6, R0 - .1, 15.7, 6, 0, 4, 60, 138, tip=False), 'grip', L1)
    cap = [(14.9, 129.4), (14.9, 131.6), (13.5, 133.5), (11.8, 134.5), (9.6, 134.9), (9.0, 134.4), (0, 134.4)]  # gidonun ucu x=134'te biter, tapa onu örter
    p.add(lathe(cap, O, X, 24), 'plastic', L0)
    p.add(lathe([(14.9, 129.9), (14.9, 131.6), (11.9, 134.5), (0, 134.6)], O, X, 12, 40), 'plastic', L1)
    p.add(lathe([(15.4, 129.9), (12, 134.5), (0, 134.6)], O, X, 9, 50), 'plastic', L23)
    return p


def grip_dj():
    """Dirt jump elciği: ince, flanşlı, tek parça kauçuk; sık halkalar, üç düz kuşak ve plastik gidon tapası."""
    p = M.Part('grip_dj'); O, X = (0, 0, 0), (1, 0, 0); R0, R1 = 13.3, 14.9
    prof = [(11.2, 0), (20.4, 0), (21.4, 1.0), (21.4, 2.6), (20.6, 3.5), (16.6, 4.0), (15.2, 5.4), (14.6, 8.6), (R0, 9.4), (R0, 24.4), (14.5, 25.2),
            (14.5, 38.6), (R0, 39.4), (R0, 74.6), (14.5, 75.4), (14.5, 84.6), (R0, 85.4), (R0, 121), (14.6, 122), (15.6, 124.4), (15.6, 129.4),
            (14.8, 130.4), (12, 130.4)]
    p.add(lathe(prof, O, X, 28, 26), 'grip', L0)
    p.add(lathe([(11.2, 0), (21.2, 0), (21.2, 3), (16, 4.2), (14.4, 9), (R0, 9.6), (R0, 24.6), (14.5, 25), (14.5, 39), (R0, 39.5), (R0, 122),
                 (15.6, 124), (15.4, 130.4), (12, 130.4)], O, X, 14, 40), 'grip', L1)
    for q, lv in ((R0 + .2, L2), (14.6, L3)):  # telefonda seyrek halkalar kalır, en alt düzeyde düz boru
        p.add(lathe([(11.2, 0), (21.2, 0), (21.2, 3), (q + .4, 4.6), (q, 8), (q, 122), (15.6, 124), (15.4, 130.6), (12.4, 134.4), (0, 134.6)],
                    O, X, 12, 50), 'grip', lv)
    p.add(hoops(12.5 + np.arange(13) * 8.7, R0 - .2, R1 + .2, 5.4, 0, 8, tip=False), 'grip', L2)
    xs = np.concatenate([11.3 + np.arange(5) * 2.9, 41.3 + np.arange(12) * 2.9, 87.3 + np.arange(12) * 2.9])
    p.add(hoops(xs, R0 - .1, R1, 2.0, .8, 20), 'grip', L0)
    p.add(hoops(np.concatenate([12 + np.arange(3) * 5, 42.5 + np.arange(16) * 5]), R0 - .1, R1, 3.2, 0, 10, tip=False), 'grip', L1)
    for x, w in ((31.9, 4.8), (80, 3.0)):  # düz kuşaklarda iki satır kabartma
        p.add(pads([(x, 60 + 60 * k, w, 21, 0) for k in range(6)], 14.4, 15.1, .4), 'grip', L0)
    p.add(lathe([(12.6, 129.8), (13.9, 130.6), (13.9, 132.6), (12.8, 133.9), (11.4, 134.6), (6, 134.9), (5.2, 134.3), (0, 134.3)], O, X, 26),
          'plastic', L0)
    p.add(lathe([(13.9, 130.2), (13.7, 132.8), (11.4, 134.6), (0, 134.7)], O, X, 12, 50), 'plastic', L1)
    return p


def grip_basic():
    """Giriş elciği: tek parça, kapalı uçlu; parmak yuvası gibi beş boğum, avuçta sığ takozlar."""
    p = M.Part('grip_basic'); O, X = (0, 0, 0), (1, 0, 0); x = np.linspace(7, 121, 58)
    r = 15.7 + .75 * np.cos((x - 18) / 22 * 2 * np.pi) - .5 * ((x - 64) / 57) ** 2
    rr = lambda q: float(np.interp(q, x, r))
    head, tail = [(11.2, 0), (16.7, 0), (17.6, .9), (17.6, 3.4), (16.7, 4.4)], [(15.9, 124), (15.9, 130.6), (14.6, 133.2), (11.4, 134.5), (0, 134.7)]
    p.add(lathe(head + list(zip(r, x)) + tail, O, X, 26, 30), 'grip', L0)
    wave = [(rr(q), q) for q in np.arange(7, 118, 11)]  # yalnız tepe ve çukurlar
    for seg, lv in ((14, L1), (12, L2)): p.add(lathe([(11.2, 0), (17.4, 0), (17.4, 4)] + wave + tail[1:], O, X, seg, 50), 'grip', lv)
    p.add(lathe([(11.2, 0), (17.4, 0), (17.4, 4), (15.8, 6), (15.8, 130.6), (12, 134.4), (0, 134.7)], O, X, 12, 50), 'grip', L3)
    lo, hi = lambda q: rr(q) - .4, lambda q: rr(q) + .9
    p.add(pads([(13.5 + i * 5.85, -45 + (k - 2) * 26, 1.95, 9.5, 0) for k in range(5) for i in range(18)], lo, hi, .45, fine=False), 'grip', L0)
    p.add(pads([(13.5 + i * 8.8, -45 + (k - 1.5) * 32, 2.9, 11.5, 0) for k in range(4) for i in range(12)], lo, hi, .5, fine=False), 'grip', L1)
    p.add(pads([(15 + i * 14.5, -30 + k * 40, 5, 14, 0) for k in (0, -1) for i in range(8)], lo, hi, .8, fine=False), 'grip', L2)
    p.add(M.join(*[hoops([q], rr(q) - .3, rr(q) + .6, 1.9, 0, 7, 65, 130, tip=False) for q in 12 + np.arange(22) * 5]), 'grip', L0)
    return p


# ---------------------------------------------------------------- fren kolları (sol; eksen gidon, +z kolun yönü)
def bar_clamp(p, w=5.5, mat='brake', top=35, lug=(8.6, 16.4), bolt=5, ro=14.5):
    """Menteşeli gidon kelepçesinin arka yarısı: üstte pim, altta cıvata kulağı. top: menteşe açısı (+y'den +z'ye derece). -> gövdeyle birleşecek ön
    yarı"""
    a = np.radians(top); hy, hz = 14.0 * np.cos(a), 14.0 * np.sin(a)
    O = lambda r, c=0: cyl((-w, 0, 0), (w, 0, 0), r, c=c)
    split = Polygon([(hz + .4, hy), (hz + 40, hy + 30), (60, -60), (lug[0] - .5, -60), (lug[0] - .5, -11), (0, 0)])  # ön yarının bölgesi (z, y)
    front = prism(split, -30, 30); knuckle = cyl((-w, hy + .6, hz), (w, hy + .6, hz), 3.5, c=.7)
    ear = prism(fil([(-1, -9), (-1, -14), (lug[0] - 6.2, -20.6, 2), (lug[1], -20.6, 1.6), (lug[1], -9)]), -w, w, c=.9)
    bore = cyl((-30, 0, 0), (30, 0, 0), 11.15); full = add(O(ro, .9), ear, k=.8)
    band = minus(minus(add(full, knuckle), bore, c=.5), front, box((0, hy + .6, hz), (2.1, 5, 5)))
    mill(p, band, mat, .5, hide=tube_in(11.15))
    turned(p, [(0, 0), (1.6, 0), (1.6, 2 * w + .6), (0, 2 * w + .6)], (-w - .3, hy + .6, hz), (1, 0, 0), 'steel', 10)
    screw(p, (0, -16.4, lug[1] - 1.2), (0, 0, 1), bolt, h=3.2, far=.2, tall=True)
    return meet(add(full, box((0, hy + .6, hz), (1.8, 3.2, 3.2), 1.2)), front), bore


def blade_plan(path, width, extra=(), fillet=5, tip=1.2):
    """Kolun üstten görünüşü: yol (x, z), yol boyunca genişlik [(oran, mm)], eklenen göbekler."""
    c = S.curve(np.array([(x, 0, z) for x, z in path], float), 80)
    w = np.interp(np.linspace(0, 1, 80), *zip(*width)) / 2
    d = np.gradient(c, axis=0); n = M.unit(np.stack([-d[:, 2], d[:, 0]], 1)); q = c[:, [0, 2]]
    return outer(inner(unary_union([Polygon(np.vstack([q + n * w[:, None], (q - n * w[:, None])[::-1]])).buffer(0), *extra]), fillet), tip)


def lever_h4_body():
    """Dört pistonlu frenin kolu: gidona dik ana silindir, üstte dört vidalı hazne, menteşeli kelepçe, ısırma noktası ayarı."""
    p = M.Part('lever_h4.body'); clamp, bore = bar_clamp(p)
    tank = meet(prism(fil([(16.5, -4.5, 2), (36.2, -4.5, 2.5), (36.2, 12.4), (16.5, 12.4)]), -40, 9),
                prism(fil([(-39, 17, 3.5), (-27, 16.4, 9), (9, 16.4, 4), (9, 33.2, 3), (-24, 36.2, 6), (-39, 36.2, 5)]), -20, 30, 'y'), 1.1)
    neck = prism(fil([(-5.5, 9), (5.5, 9), (5.5, 12.5, 3), (12.5, 18), (12.5, 22), (-18, 22), (-18, 18), (-5.5, 12.5, 4)]), -8.4, 8.6, 'y', c=1.0)
    barrel = cyl((4.5, 0, 14), (4.5, 0, 35), 8.9, c=1.0); port = cyl((-20, 3, 29.5), (-43, 3, 29.5), 5.7, c=.8)
    eye = lambda y0, y1: prism(inner(unary_union([disc(-14, 42.4, 6.3), hull(disc(-14, 42.4, 5.4), rect(-24, 26, -2, 31))]), 3), y0, y1, 'y', c=.8)
    ears = add(eye(5.3, 9.2), eye(-9.2, -5.3), prism(fil([(-24, 18), (10, 18), (10, 32), (-24, 32)]), -9.2, -4, 'y', c=.8))
    body = add(add(clamp, neck, k=1.2), add(barrel, tank, port, k=.7), ears, k=.7)
    far = minus(body, bore, cyl((4.5, 0, 30), (4.5, 0, 60), 6.1))
    fine = minus(minus(far, cyl((-14, -20, 42.4), (-14, 20, 42.4), 3.2), c=.5), prism(outer(rect(-35.6, 19.2, 5.8, 32.6), 3), 11.6, 20, 'y'))
    mill(p, fine, 'brake', .5, far=minus(add(clamp, neck, barrel, tank, port, ears), bore), hide=tube_in(11.15))
    # hazne kapağı: dört vida, ortada boşaltılmış iki kanal
    plan = fil([(-38.2, 17.9, 3), (-26.8, 17.2, 9), (8.2, 17.2, 3.4), (8.2, 32.5, 2.6), (-24.2, 35.4, 6), (-38.2, 35.4, 4.4)])
    lid = prism(plan, 12.5, 15.4, 'y', c=.9)
    cut = [prism(outer(Polygon([(x0, 22.5), (x0 + 13, 22.5), (x0 + 9.7, 31), (x0 - 3.3, 31)]), 1.4), 14.5, 20, 'y') for x0 in (-26, -10)]
    mill(p, minus(lid, *cut, c=.5), 'brakeC', .5, far=lid, err=(.12, .2, .8, 1.0), mid=minus(lid, *cut))
    for x, z in ((-34, 21.6), (-34, 31.6), (4.2, 21), (4.2, 29)): tiny(p, (x, 15.4, z), (0, 1, 0), 2.0, far=True)
    # mafsal: yatak bileziği ve mil
    for e in (1, -1):
        turned(p, [(4.6, 9.0), (4.6, 9.7), (4.1, 10.1), (2.6, 10.1)], (-14, 0, 42.4), (0, e, 0), 'brakeC' if e > 0 else 'ano', 18,
               [(4.6, 9), (4.4, 10), (2.6, 10.1)])
    screw(p, (-14, 9.3, 42.4), (0, 1, 0), 4, h=1.6, kind='dome', far=.1)
    p.add(facing((-14, -10.05, 42.4), (0, -1, 0), 3.2, 8), 'steel', L01)
    p.add(rod((13, -.4, 24.5), (15.4, -.4, 24.5), 4.2, seg=14, c=.3), 'ano', L0)
    p.add(lathe([(4, 12), (4, 15)], (0, -.4, 24.5), (1, 0, 0), 6, 60), 'ano', L1)
    dial(p, (14.6, -.4, 24.5), (1, 0, 0), 5.6, 4, 9)
    p.add(facing((18.6, -.4, 24.5), (1, 0, 0), 2, 6, .05), 'dark', L01)
    p.add(lathe([(5.9, 34.4), (5.9, 35.2), (4.6, 36), (5.3, 36.9), (4.2, 37.8), (2, 38.4)], (4.5, 0, 0), (0, 0, 1), 14, 60), 'rubber', L0)
    p.add(lathe([(5.9, 34.4), (5.3, 36.6), (2, 38.4)], (4.5, 0, 0), (0, 0, 1), 9, 60), 'rubber', L1)  # toz körüğü
    hose_end(p, (-43, 3, 29.5), (-1, 0, 0)); return p


def lever_h4_blade():
    """Tek parmaklık dövme alüminyum kol: delikli parmak yeri, ucu ileri kıvrık; itme çubuğu ve kavrama ayarı üstünde."""
    p = M.Part('lever_h4.blade')
    path = [(-14, 42.4), (-4, 44.5), (6, 47), (20, 51.5), (36, 56.6), (50, 58.4), (62, 57.8), (72, 56.4), (80, 57.4), (86, 61.5)]
    width = [(0, 11), (.1, 9.6), (.25, 11), (.42, 8.2), (.6, 6.4), (.85, 5.8), (.96, 6.6), (1, 6)]
    plan = blade_plan(path, width, [disc(-14, 42.4, 6.2), disc(86, 61.2, 3.4), disc(5, 45.4, 6.2)])
    front = fil([(-21, -5.1), (12, -5.1, 20), (34, -4.4, 30), (52, -6.2, 30), (90, -6.2, 5), (90, 6.2, 5), (52, 6.2, 30), (34, 4.4, 30),
                 (12, 5.1, 20), (-21, 5.1)])
    body = meet(prism(plan, -9, 9, 'y'), prism(front, 20, 80, 'z'), 1.1)
    holes = [cyl((x, 0, 40), (x, 0, 75), r) for x, r in ((50, 2.5), (59, 2.5), (68, 2.3))]
    slot = prism(fil([(14, -1.9, 1.8), (32, -1.5, 1.4), (32, 1.5, 1.4), (14, 1.9, 1.8)]), 30, 75, 'z')
    mill(p, minus(minus(body, *holes, slot, c=.6), cyl((-14, -20, 42.4), (-14, 20, 42.4), 3.0)), 'lever', .5, far=body, err=(.12, .36, .85, 2.2))
    p.add(lathe([(1.9, 37.2), (1.9, 45)], (4.5, 0, 0), (0, 0, 1), 7, 50), 'steel', L01)
    for e in (1, -1): pin(p, (4.8, 0, 45.4), (0, e, 0), 3.0, 4.6, 6.0)
    dial(p, (4.5, 0, 38.6), (0, 0, 1), 4.6, 2.6, 9); return p


def lever_h2_body():
    """İki pistonlu iz freninin kolu: gidona paralel döküm ana silindir, üstünde küçük hazne, hortum içeriden çıkar."""
    p = M.Part('lever_h2.body'); Y = 1.5; clamp, bore = bar_clamp(p, w=5.2, ro=14.2, lug=(8.4, 15.6), bolt=4)
    barrel = cyl((-49, Y, 27.5), (3.4, Y, 27.5), 7.4, 9.0, q=1.6)
    tank = box((-20.5, 7.6, 28.6), (18, 6.4, 8.8), 4.6); neck = box((-1, .4, 15.5), (6.6, 8.6, 7), 2.2)
    eye = lambda y0, y1: prism(inner(unary_union([disc(9.4, 35, 6.0), hull(disc(9.4, 35, 5), rect(-10, 19.4, 2.4, 33.6))]), 4), y0, y1, 'y', c=.9)
    ears = add(eye(Y + 4.9, Y + 8.3), eye(Y - 8.3, Y - 4.9))
    body = add(add(barrel, tank, k=4), neck, k=3.4); body = add(add(body, clamp, k=1.4), ears, k=1.2)
    cuts = [bore, box((12, Y, 27), (9.6, 4.9, 14)), prism(outer(rect(-35.4, 23, -5.6, 34.2), 4), 12.6, 30, 'y')]
    mill(p, minus(minus(body, *cuts), cyl((9.4, -20, 35), (9.4, 20, 35), 2.6), c=.5), 'brake', .5, far=minus(body, *cuts[:2]), sharp=False,
         hide=tube_in(11.15))
    lid = prism(outer(rect(-36.2, 22.2, -4.8, 35), 4.6), 12.9, 15.0, 'y', c=.8)
    mark = prism(outer(rect(-28, 26.2, -13, 31), 2.1), 13.9, 20, 'y')
    mill(p, minus(lid, mark, c=.4), 'brakeC', .5, far=lid, err=(.06, .2, .6, 1.0), mid=minus(lid, mark))
    for x in (-32.4, -8.6): tiny(p, (x, 15.0, 28.6), (0, 1, 0), 2.0, far=True)
    for e in (1, -1): pin(p, (9.4, Y, 35), (0, e, 0), 3.9, 8.1, 9.4, hexr=1.7 if e > 0 else 0, far=e > 0)
    turned(p, [(5.4, 0), (5.4, .9), (4.1, 1.5), (4.1, 2.1), (4.7, 2.6), (1.8, 3.4)], (2.2, Y, 27.5), (1, 0, 0), 'rubber', 14,
           [(5.4, 0), (4.7, 2.6), (1.8, 3.4)])
    hose_end(p, (-49, Y, 27.5), (-1, 0, 0), 4.7)
    return p


def lever_h2_blade():
    """Bir buçuk parmaklık dövme kol: yuvarlak hatlı, parmak yerinde üç çukur; mafsalın arkasındaki mahmuz pistonu iter."""
    p = M.Part('lever_h2.blade'); Y = 1.5
    path = [(9.4, 35), (15, 39.6), (26, 46), (40, 51.5), (54, 53.8), (66, 53), (75, 53.6), (81.5, 58)]
    plan = blade_plan(path, [(0, 10), (.14, 9.4), (.4, 6.8), (.8, 6), (.95, 6.6), (1, 6)],
                      [disc(9.4, 35, 5.7), hull(disc(9.4, 34, 4.6), disc(8.4, 28, 2.6)), disc(81.6, 57.8, 3.5)])
    front = fil([(-4, Y - 4.7), (18, Y - 4.7, 20), (34, Y - 4.0, 30), (54, Y - 5.8, 30), (86, Y - 5.8, 5.5), (86, Y + 5.8, 5.5), (54, Y + 5.8, 30),
                 (34, Y + 4.0, 30), (18, Y + 4.7, 20), (-4, Y + 4.7)])
    body = meet(prism(plan, -9, 12, 'y'), prism(front, 10, 80, 'z'), q=1.7)
    dents = [ball((x, Y, z - 6.3), 4.4) for x, z in ((49, 53.3), (58, 53.7), (67, 53))]
    groove = prism(fil([(16, Y - 1.5, 1.4), (38, Y - 1.3, 1.2), (38, Y + 1.3, 1.2), (16, Y + 1.5, 1.4)]), 10, 80, 'z')
    groove = meet(groove, prism(shapely.affinity.translate(plan, 0, 6.2), -9, 12, 'y'))
    mill(p, minus(minus(body, *dents, groove, c=.5), cyl((9.4, -20, 35), (9.4, 20, 35), 2.4)), 'lever', .5, far=body, sharp=False,
         err=(.12, .55, .85, 2.2))
    tiny(p, (14.6, Y, 45.0), (-.35, 0, 1), 1.9, .8); return p


def lever_mech_body():
    """Telli fren kolu: dökme gövde, tek cıvatalı kelepçe, içeride tırtıllı tel ayarı; açıktaki tel kola gider."""
    p = M.Part('lever_mech.body'); Y = 0.0; bore = cyl((-30, 0, 0), (30, 0, 0), 11.15)
    lug = prism(fil([(-1, -9), (-1, -15), (2.6, -20.4, 2), (16.2, -20.4, 1.8), (16.2, -8)]), -6, 6, c=.8)
    band = add(cyl((-6, 0, 0), (6, 0, 0), 14.4, c=.9), lug, k=.8)
    arm = prism(inner(outer(Polygon([(-6, 8), (6, 8), (7, 14), (17.6, 15.4), (18, 26.4), (6, 28), (-3, 32), (-7.6, 34), (-7.6, 43.6), (-21, 43.6),
                                     (-21, 33), (-11, 21), (-6, 13)]), 2.6), 4), Y - 7.4, Y + 7.4, 'y', q=1.6)
    slit = box((0, -18, 9.2), (10, 7.5, .6)); gap = box((14.5, Y, 32), (21.5, 4.7, 17.3), 1.0)
    window = prism(outer(Polygon([(-6, 21), (2, 18.4), (2, 26), (-5, 29.4)]), 1.6), -20, 20, 'y')
    nose = cyl((-20, Y, 37.6), (-24.6, Y, 37.6), 5.6, c=.6)
    body = add(add(band, arm, k=1.4), nose, k=.6); far = minus(body, bore, slit, gap)
    mill(p, minus(minus(far, window, cyl((11, -20, 21), (11, 20, 21), 2.4), c=.5), cyl((-30, Y, 37.6), (0, Y, 37.6), 1.6)), 'brake', .5, far=far,
         sharp=False, hide=tube_in(11.15))
    screw(p, (0, -16.2, 15.2), (0, 0, 1), 5, h=3.4, far=.2, tall=True)
    for e in (1, -1): pin(p, (11, Y, 21), (0, e, 0), 3.7, 7.2, 8.6, hexr=1.6 if e > 0 else 0, far=e > 0)
    # tel ayarı: kontra somun, tırtıllı kovan, kablo yüksüğü
    dial(p, (-24.4, Y, 37.6), (-1, 0, 0), 5.8, 2.4, 9, 'ano')
    p.add(lathe([(2.6, 0), (2.6, 4)], (-26, Y, 37.6), (-1, 0, 0), 8, 50), 'alloy', L01)
    dial(p, (-29.2, Y, 37.6), (-1, 0, 0), 5.0, 6.5, 10, 'ano')
    turned(p, [(4.0, 0), (4.0, 1.6), (3.3, 2.2), (3.3, 7), (2.4, 8)], (-35.6, Y, 37.6), (-1, 0, 0), 'plastic', 12, [(3.7, 0), (3.3, 7), (2.4, 8)])
    p.add(lathe([(5, 0), (4.6, 11), (2.4, 19)], (-24.4, Y, 37.6), (-1, 0, 0), 6, 60), 'ano', L2)
    p.add(lathe([(.75, 0), (.75, 35)], (-22, Y, 37.6), (1, 0, 0), 5, 80), 'steel', L01); return p


def lever_mech_blade():
    """İki parmaklık telli kol: dövme alüminyum, ucu toplu; telin topuzu üst yüzdeki yuvada durur."""
    p = M.Part('lever_mech.blade'); Y = 0.0
    path = [(11, 21), (12.4, 30), (17, 39.6), (28, 47.6), (44, 53.4), (62, 56), (80, 55.6), (95, 56.6), (103, 60)]
    plan = blade_plan(path, [(0, 10), (.12, 10.5), (.24, 11), (.45, 8), (.8, 6.8), (1, 7)], [disc(11, 21, 5.6), disc(12.6, 37.4, 6.2)], 6, 2.0)
    front = fil([(-4, Y - 4.4), (20, Y - 4.4, 20), (40, Y - 4.6, 30), (60, Y - 6.2, 30), (112, Y - 6.2), (112, Y + 6.2), (60, Y + 6.2, 30),
                 (40, Y + 4.6, 30), (20, Y + 4.4, 20), (-4, Y + 4.4)])
    body = add(meet(prism(plan, -9, 9, 'y'), prism(front, 0, 80, 'z'), q=2.0), ball((103.4, Y, 60.2), 6.6), k=2.0)
    barrel = cyl((13, Y - 3.2, 37.6), (13, Y + 20, 37.6), 3.6)
    throat = box((6, Y + 5, 37.6), (8, 6, 1.0))
    rib = meet(prism(fil([(26, Y - 2.4, 2.2), (58, Y - 3.2, 2.6), (58, Y + 3.2, 2.6), (26, Y + 2.4, 2.2)]), 10, 80, 'z'),
               prism(shapely.affinity.translate(plan, 0, 6.4), -9, 9, 'y'))
    mill(p, minus(minus(body, barrel, rib, c=.5), throat, cyl((11, -20, 21), (11, 20, 21), 2.4)), 'lever', .5, far=body, sharp=False,
         err=(.12, .55, .85, 2.2))
    pin(p, (13, Y, 37.6), (0, 1, 0), 3.2, -3, 3.6, 'alloy', far=True); return p


# ---------------------------------------------------------------- kumandalar
def thumb_pad(w, h, t=4.6, ribs=5, pitch=2.7):
    """Başparmak pedi (yerel: x boy, y en, -z parmağa bakan yüz): yuvarlak kenarlı, hafif çukur, dişli."""
    f = minus(prism(outer(rect(-w / 2, -h / 2, w / 2, h / 2), h * .4), -t / 2, t / 2, 'z', q=1.5),
              cyl((-60, 0, -t / 2 - 29), (60, 0, -t / 2 - 29), 30.0))
    return minus(f, *[prism(rect(x - .75, -h * .36, x + .75, h * .36), -t / 2 - 3, -t / 2 + 1.5, 'z') for x in (np.arange(ribs) - (ribs - 1) / 2) *
                      pitch], c=.5), f


def shifter():
    """Vites kumandası (sağ): gidon altındaki gövde, başparmak ve parmak kolları, sürücüye bakan gösterge camı, içeride tel ayarı."""
    p = M.Part('shifter'); bore = cyl((-30, 0, 0), (30, 0, 0), 11.15); A = (2, 17)
    plan = fil([(-25, 3.4, 4), (-8.6, 1.6, 3), (3, .4, 14), (18.6, 6, 13), (18.6, 28, 13), (2, 34.4, 12), (-14, 33, 6), (-25, 28.6, 6)])
    lug = prism(fil([(-6, -8), (-6, -14), (18, -14), (18, -9, 4), (9, -4)]), -4.8, 4.8, c=.9)
    band = add(cyl((-4.8, 0, 0), (4.8, 0, 0), 14.4, c=.9), lug, k=.8)
    pod = add(prism(plan, -25.2, -12.2, 'y', q=2.2), band, k=1.4)
    layer = meet(box((27, -23, 17), (24, 2.35, 40)), prism(fil([(4, -10), (60, -10), (60, 60), (12, 60)]), -40, 0, 'y'))
    slit = box((0, -1, -14), (9, .55, 6)); T = turn(-20)
    panel = prism(outer(plan.buffer(-3.6).intersection(rect(-40, 19.5, 40, 60)), 2.4), -13.2, 0, 'y')
    glass = place(prism(outer(rect(-6.8, -3.3, 6.8, 3.3), 2.4), -4, .9, 'z'), (-16.4, -17.8, 2.4), T)
    nut = box((0, 0, -16.6), (4.8, 5.2, 3.2), .8); far = minus(add(pod, nut, k=.8), bore)
    mill(p, minus(minus(far, glass, panel, c=.7), slit, layer), 'plastic', .5, far=minus(far, layer), sharp=False, hide=tube_in(11.15),
         err=(.12, .55, .85, 3.6))
    pin(p, (0, 0, -16.8), (0, 1, 0), 2.7, 4.8, 6.3, hexr=1.4)
    # gösterge: koyu cam, çentikler ve renkli ibre
    n = T @ np.array([0, 0, -1.]); o = np.array([-16.4, -17.8, 2.4]) - n * .5
    q = np.array(outer(rect(-6.8, -3.3, 6.8, 3.3), 2.4).exterior.coords)[:-1:4]
    F3 = lambda u, v, up: o + T @ np.array([u, v, 0.]) + n * up
    pane = lambda P, up: (v3([F3(u, v, up) for u, v in P]), np.tile(n, (len(P), 1)), np.array([(0, i, i + 1) for i in range(1, len(P) - 1)]))
    p.add(M._outward(*pane(q, 0)), 'dark', L012)
    for i in range(7):
        h = 1.5 if i % 3 == 0 else .9
        p.add(M._outward(*pane([(-4.7 + i * 1.57 - .2, 1.9 - h), (-4.7 + i * 1.57 + .2, 1.9 - h), (-4.7 + i * 1.57 + .2, 1.9),
                                (-4.7 + i * 1.57 - .2, 1.9)], .06)), 'label', L01)
    p.add(M._outward(*pane([(-.45, -2.1), (.45, -2.1), (.12, 1.0), (-.12, 1.0)], .1)), 'anoC', L01)
    # alt kapak ve mil somunu
    inset = plan.buffer(-.7)
    mill(p, minus(prism(inset, -28.2, -25.0, 'y', c=.9), prism(outer(Polygon([(-20, 9), (-10.5, 8), (-10.5, 27), (-20, 25)]), 2), -40, -27.2, 'y'),
                  c=.5), 'ano', .55, far=prism(inset, -28.2, -25.0, 'y', c=.9))
    pin(p, (A[0], 0, A[1]), (0, -1, 0), 6.2, 28.0, 29.8, 'anoC', 2.7, 18)
    for x, z in ((-21.6, 5.6), (-21.6, 27), (12.6, 27.4)): tiny(p, (x, -28.2, z), (0, -1, 0), 1.7, .5)
    # başparmak kolu (vites büyütür) ve öndeki bırakma kolu
    arm = prism(inner(unary_union([disc(*A, 9), hull(disc(*A, 6), disc(20, 6, 4.4)), hull(disc(20, 6, 4.4), disc(31, -1.6, 3.4))]), 6), -25.0, -22.6,
                'y', c=.6)
    mill(p, minus(arm, prism(hull(disc(13, 9.6, 1.7), disc(20.5, 5.2, 1.5)), -40, 0, 'y'), c=.4), 'ano', .5, far=arm)
    arm2 = prism(inner(unary_union([disc(*A, 8), hull(disc(*A, 5), disc(24, 24, 3.6)), hull(disc(24, 24, 3.6), disc(29, 25.4, 3))]), 5), -22.4, -20.8,
                 'y', c=.5)
    mill(p, arm2, 'ano', .5)
    for (w, h, o, R, t) in ((23, 12.5, (36.5, -24.6, -4.4), turn(-14, -10, -4), 4.6), (15, 9.5, (33, -21.6, 27.2), turn(-10, 172, 0), 4.0)):
        f, g = thumb_pad(w, h, t, 6 if w > 20 else 4)
        mill(p, place(f, o, R), 'pad', .5, far=place(g, o, R), sharp=False)
    cable_exit(p, (-24.6, -9.9 - 4, 20.6), (-1, 0, 0)); return p


def dropper():
    """Sele borusu kumandası (sol): gidon altında rulmanlı mafsal, geniş başparmak pedi, içeriden giren tel. Kol, fren kelepçesinin kulağının (y
    -20.6) altından geçer."""
    p = M.Part('dropper'); bore = cyl((-30, 0, 0), (30, 0, 0), 11.15); A = (3, 15); X, Z = A
    band = cyl((-4.6, 0, 0), (4.6, 0, 0), 14.2, c=.9)
    ear = prism(fil([(-15.4, -4.6, 1), (-9, -4.6), (-9, 4.6), (-15.4, 4.6, 1), (-19.8, 4.6, 1.6), (-19.8, -4.6, 1.6)]), -4.6, 4.6, c=.8)
    leg = prism(fil([(-4, -10), (-4, -17, 4), (3, -20.4), (24, -20.4), (24, -13.4, 2), (15, -11.6, 6), (9, -6)]), -4.6, 4.6, c=.9)
    plan = unary_union([disc(X, Z, 8.4), rect(-4.6, 4, 4.6, 20), hull(disc(-3, 20, 5), disc(-15, 21, 4.6)), rect(-19, 16, -12, 26)])
    base = prism(inner(outer(plan, 1.4), 4), -20.4, -13.4, 'y', c=.9)
    far = minus(add(add(band, ear, k=.6), add(leg, base, cyl((-20.6, -14, 21), (-11.6, -14, 21), 5.0, c=.8)), k=.8), bore)
    mill(p, minus(minus(far, cyl((-30, -14, 21), (0, -14, 21), 1.9), c=.4), box((0, 0, -18), (9, .55, 6))), 'ano', .5, far=far, hide=tube_in(11.15),
         err=(.12, .55, .85, 3.6))
    screw(p, (0, 3.4, -16.8), (0, 1, 0), 4, h=2.6, far=.2, tall=True)
    # kol: rulmanlı göbek, telin bağlandığı kısa kulak, boşaltılmış kol
    hub = unary_union([disc(X, Z, 7.6), hull(disc(X, Z, 5.6), disc(-6.4, 21.4, 4.2)), hull(disc(X, Z, 6), disc(19, 5, 5)),
                       hull(disc(19, 5, 5), disc(29, -.6, 4))])
    arm = prism(inner(hub, 6), -26.2, -21.2, 'y', c=.9)
    mill(p, minus(arm, prism(hull(disc(12.6, 9.6, 2.2), disc(20.5, 4.6, 2.0)), -40, 0, 'y'), cyl((X, -40, Z), (X, -23.6, Z), 5.0), c=.6), 'ano', .5,
         far=arm)
    f, g = thumb_pad(27, 15, 5.0, 7, 3.0); o, R = (37.5, -24.2, -4.2), turn(-14, -10, -4)
    mill(p, place(f, o, R), 'pad', .5, far=place(g, o, R), sharp=False)
    pin(p, (X, 0, Z), (0, -1, 0), 4.9, 23.6, 24.6, seg=16)
    screw(p, (X, -24.6, Z), (0, -1, 0), 4, h=1.8, kind='dome', far=.2)
    p.add(lathe([(6.6, 20.2), (6.6, 21.4)], (X, 0, Z), (0, -1, 0), 14, 50), 'anoC', L01)
    pin(p, (-6.4, 0, 21.4), (0, 1, 0), 2.6, -21.3, -12.2, seg=10)
    p.add(lathe([(.7, 0), (.7, 6)], (-12, -14, 21), (1, 0, 0), 5, 80), 'steel', L01)
    cable_exit(p, (-20.6, -14, 21), (-1, 0, 0))
    return p


# ---------------------------------------------------------------- seleler
def table(pts):
    """[(z, değer)] -> yumuşak fonksiyon (mm)."""
    z, v = np.array(sorted(pts), float).T; Z = np.linspace(z[0] - 40, z[-1] + 40, 4001)
    Y = PchipInterpolator(z, v)(np.clip(Z, z[0], z[-1])); k = np.hanning(161); k /= k.sum()
    Y = np.convolve(np.pad(Y, 80, mode='edge'), k, 'valid'); return lambda q: np.interp(q, Z, Y)


def loop(pts):
    """Sol yarısı verilen (x, z) noktalarından aynalı, yumuşak kapalı çizgi. İlk ve son nokta x=0'dadır."""
    P = np.array(pts, float); Q = np.vstack([P, (P * [-1, 1])[-2:0:-1]])
    return Polygon(S.curve(np.stack([Q[:, 0], 0 * Q[:, 0], Q[:, 1]], 1), 420, True)[:-1, [0, 2]]).buffer(0)


class Cushion:
    """Sele yastığı: üstten çizgi, boyuna sırt eğrisi, enine bombe, basınç kanalı ve kalınlıktan katı; üst yüzeye iz düşürme."""

    def __init__(s, plan, spine, crown, floor, wing, groove=None, gwidth=None, p=2.4, lean=.28, q=9.0):
        s.plan, s.p, s.lean, s.q = loop(plan), p, lean, q
        s.spine, s.crown, s.floor, s.wing = (table(v) for v in (spine, crown, floor, wing))
        s.groove, s.gw = (table(groove), table(gwidth)) if groove else (None, None)
        z = np.linspace(s.plan.bounds[1] + .2, s.plan.bounds[3] - .2, 120)
        w = [s.plan.intersection(rect(-200, q - .1, 200, q + .1)).bounds[2] for q in z]
        s.wide = table(list(zip(z, np.maximum(w, 14))))

    def top(s, x, z):
        r = np.minimum(np.abs(x) / s.wide(z), 1.15); y = s.spine(z) - s.crown(z) * r ** s.p
        if s.groove: y = y - s.groove(z) * .5 * (1 + np.cos(np.pi * np.clip(np.abs(x) / (s.gw(z) / 2), 0, 1)))
        return y

    def low(s, x, z): return s.floor(z) + s.wing(z) * np.minimum(np.abs(x) / s.wide(z), 1.1) ** 2

    def solid(s, up=0.0, shell=None):
        """up: yüzeyi bu kadar dışarı taşır. shell: (iç payı, üst, alt) verilirse yastık yerine altındaki plastik taban."""
        P = shapely.simplify(s.plan if shell is None else s.plan.buffer(-shell[0], quad_segs=12), .02)
        F = outline(shapely.affinity.scale(P, MM, MM, origin=(0, 0)))
        q, qb = (s.q, 2.5) if shell is None else (1.2, 1.2); lean = s.lean if shell is None else 0.0
        T = (lambda x, z: s.top(x, z) + up) if shell is None else (lambda x, z: s.low(x, z) + shell[1])
        L = lambda x, z: s.low(x, z) - (up if shell is None else shell[2])
        tilt = lambda F, v, x, z: np.sqrt(1 + ((F(x + .4, z) - v) / .4) ** 2 + ((F(x, z + .4) - v) / .4) ** 2)
        def fn(p):
            x, y, z = (p / MM).T; t, l = T(x, z), L(x, z)
            d = F(p[:, 0], p[:, 2]) / MM - up + lean * np.clip(t - y, 0, 40)
            return _edge(_edge((y - t) / tilt(T, t, x, z), d / np.sqrt(1 + lean ** 2), 0, q), (l - y) / tilt(L, l, x, z), 0, qb) * MM
        x0, z0, x1, z1 = P.bounds; zz = np.linspace(z0, z1, 60)
        return S.S(fn, v3((x0 - up, s.floor(zz).min() - 6, z0 - up)), v3((x1 + up, s.spine(zz).max() + 1, z1 + up)))

    def drape(s, f, xz, lift=0.0):
        """Üst yüzeye iz düşümü: (x, z) mm -> konum (mm) ve normal."""
        xz = np.asarray(xz, float); p = np.column_stack([xz[:, 0], s.top(xz[:, 0], xz[:, 1]) + 1.0, xz[:, 1]]) * MM
        for _ in range(24): p[:, 1] -= f(p, 1.0) * .9
        n = _grad(f, p); return p / MM + n * lift, n


def piping(p, C, f, line, w=1.0, h=.75, mat='pad', step=(8.5, 17.0), closed=True):
    """Dikiş fitili: yüzeye oturan ince şerit. line: (x, z) çizgisi (shapely)."""
    for st, lv in zip(step, (L0, L1)):
        k = max(int(line.length / st), 6); u = np.arange(k + (not closed)) / k * line.length
        Q = np.array([line.interpolate(a).coords[0] for a in u])
        P, N = C.drape(f, Q)
        T = M.unit(np.roll(P, -1, 0) - np.roll(P, 1, 0)) if closed else M.unit(np.gradient(P, axis=0))
        X = M.unit(np.cross(N, T))
        prof = [(-w, -.25, -.8), (-w * .5, h, -.35), (w * .5, h, .35), (w, -.25, .8)] if lv == L0 else [(-w * 1.1, -.2, -.6), (0, h, 0),
                (w * 1.1, -.2, .6)]
        m = len(prof)
        V = np.concatenate([P + X * a + N * b for a, b, _ in prof])
        G = np.concatenate([M.unit(X * c + N * (1 - abs(c) * .6)) for *_, c in prof])
        n = len(P); tri = []
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            for a in range(m - 1): tri += [(a * n + i, a * n + j, (a + 1) * n + j), (a * n + i, (a + 1) * n + j, (a + 1) * n + i)]
        p.add(M._outward(V * MM, G, np.array(tri)), mat, lv)


def stitches(p, C, f, line, pitch=5.2, size=(3.4, .9), mat='label'):
    """Fitilin yanındaki makine dikişi: her ilmek yüzeyden azıcık kabarık bir dörtgen."""
    k = int(line.length / pitch); u = (np.arange(k) + .5) * pitch
    g = lambda a: np.array([line.interpolate(t).coords[0] for t in a])
    P0, N = C.drape(f, g(u - size[0] / 2)); P1, N1 = C.drape(f, g(u + size[0] / 2))
    X = M.unit(np.cross(N, P1 - P0)); w = size[1] / 2
    V = np.stack([P0 - X * w, P0 + X * w, P1 + X * w, P1 - X * w], 1).reshape(-1, 3) + np.repeat(N, 4, 0) * .34
    b = np.arange(k)[:, None] * 4
    p.add(M._outward(V * MM, np.repeat(N, 4, 0), np.concatenate([b + [0, 1, 2], b + [0, 2, 3]])), mat, L0)


def emboss(p, C, f, zones, up=.55, mat='pad', h=.9, err=(.2, .5), y=(-60, 40), near=True):
    """Yüzeye yapışık kabartma ya da koruma: yastığın `up` mm büyütülmüşünün çizilen bölgesi; yastığın içinde kalan üçgenler atılır.
    1. düzeyde köpük kabalaştığından kabartma yarım milim yükseltilir, yoksa yer yer gömülür. near=False: yalnız vitrin."""
    region = S.union(*[prism(z, *y, 'y') for z in zones])
    for e, lv, more in zip(err, (L0, L1) if near else (L0,), (0, .5)):
        g = meet(C.solid(up + more), region, .5)
        a, t = thin_out(*contour(g, h), e)
        v, n, q = shade(a, t, g, 40, 0)
        q = q[f(v[q].mean(1), 1.0) > -.00025]
        used, inv = np.unique(q, return_inverse=True)
        p.add((v[used], n[used], inv.reshape(-1, 3)), mat, lv)


def rails(p, pts, r=3.5, mat='steel'):
    """İki sele rayı: burun yuvasından kelepçeye iner, düz gider, arkada açılarak kalkar."""
    for seg, n, lv in ((9, 17, L0), (6, 10, L1), (4, 7, L23)):
        for e in (1, -1): p.add(M.sweep(v3([(e * x, y, z) for x, y, z in pts]), r * MM, seg, n, caps=False), mat, lv)


def seat_head(p, ry, lean, r=16.8, neck=17, mat='post', half=27.5):
    """Çift cıvatalı ray kelepçesi: borunun ucunu saran boyun, alt beşik, üst kelepçe, önde ve arkada dik cıvata. ry: ray ekseni, lean: borunun
    geriye yatması (derece)."""
    a = np.radians(lean); d = np.array([0, np.cos(a), -np.sin(a)]); foot = np.array([0, -45., 0])
    groove = [cyl((e * 22, ry, -40), (e * 22, ry, 40), 3.6) for e in (1, -1)]
    side = fil([(-24, ry - .4), (24, ry - .4), (24, ry - 5.5, 2), (15, ry - 11, 5), (11, ry - 14.5), (-13, ry - 14.5), (-17, ry - 11, 5),
                (-24, ry - 5.5, 2)])
    front = fil([(-half, ry), (half, ry), (half, ry - 5.6, 3), (17, ry - 12, 6), (15, ry - 16), (-15, ry - 16), (-17, ry - 12, 6),
                 (-half, ry - 5.6, 3)])
    cradle = meet(prism(side, -40, 40), prism(front, -30, 30, 'z'), .9)
    stem = meet(cyl(foot - d * neck, foot + d * 6, r, c=1.0), box((0, ry - 24, 0), (40, 22, 40)))
    low = minus(add(cradle, stem, k=2.0), *groove); mill(p, low, mat, .7, True, far=low)
    lid = minus(meet(prism(fil([(-25, ry + .4), (25, ry + .4), (25, ry + 3.4, 1.5), (12, ry + 6.6, 6), (-12, ry + 6.6, 6), (-25, ry + 3.4, 1.5)]),
                           -40, 40), prism(outer(rect(-half + .8, -25, half - .8, 25), 5), -80, 0, 'y'), .8), *groove)
    mill(p, minus(lid, prism(outer(rect(-14, -11, 14, 11), 4), -80, 0, 'y'), c=.6), mat, .7, True, far=lid)
    for e in (1, -1):
        p.add(rod((-6, ry + 3.6, e * 20.4), (6, ry + 3.6, e * 20.4), 3.2, seg=10, c=.4), 'steel', L0)
        screw(p, (0, ry - 6, e * 20.4), (0, -1, 0), 5, far=None)
        p.add(lathe([(2.4, 0), (2.4, 9)], (0, ry - 7, e * 20.4), (0, 1, 0), 7, 60), 'steel', L0)


def saddle_base(p, C, h=1.4, socket=None, extra=None):
    """Yastık ve altındaki plastik taban. socket: ray yuvalarının (x, y, z) uçları [(arka a, arka b, burun)]. -> yastık katısı"""
    f = C.solid(); g = C.solid(shell=(6.0, 2.0, 3.6))
    if socket: a, b, n = socket; g = add(g, lr(cyl(a, b, 5.6, 6.4, q=1.5)), box(n, (15, 4.2, 10), 2.5), k=2.4)
    mill(p, f if extra is None else extra(f), 'saddle', h, True, far=f, err=(.19, .5, 1.0, 2.6), sharp=False, tol=80, nw=.6, hide=g)
    mill(p, g, 'plastic', h, True, err=(.3, .8, 1.6, 3.2), sharp=False, hide=f); return f


def saddle_dh():
    """İniş selesi: dar ve ince, sırtı düz, kuyruğu hafif kalkık; yanlarda dikişli panel, üstte eğik kabartma çizgiler."""
    p = M.Part('saddle_dh')
    plan = [(0, -112), (20, -115), (42, -115), (57, -107), (65.5, -90), (66, -70), (59, -49), (46, -28), (35, -7), (28, 18), (24, 46), (21.5, 76),
            (20, 104), (17.5, 126), (11, 139), (0, 143)]
    spine = [(-115, 9.5), (-96, 6), (-70, 1.8), (-40, -.4), (0, 0), (50, .8), (90, .4), (118, -2.6), (134, -7), (143, -12)]
    C = Cushion(plan, spine, [(-115, 9), (-80, 10), (-40, 8.5), (0, 7), (60, 6), (110, 5.5), (143, 5)],
                [(-115, -13), (-90, -21), (-50, -26), (0, -27), (60, -26), (110, -24.5), (143, -24)],
                [(-115, 8), (-80, 11), (-40, 7), (0, 2), (60, 0), (143, 0)], [(-115, 0), (-60, 0), (-30, 1.6), (40, 1.8), (90, 0), (143, 0)],
                [(-115, 26), (143, 16)])
    f = saddle_base(p, C, socket=((32, -25, -84), (35, -15, -100), (0, -25.4, 106)))
    piping(p, C, f, C.plan.buffer(-9.5, quad_segs=16).exterior)
    stitches(p, C, f, C.plan.buffer(-12.2, quad_segs=16).exterior)
    slash = [Polygon([(9 + 5 * i, -96 + 15 * i), (47 - 4.6 * i, -86 + 15 * i), (46 - 4.6 * i, -80 + 15 * i),
                      (8.4 + 5 * i, -89.6 + 15 * i)]).buffer(-.8).buffer(.8) for i in range(4)]
    emboss(p, C, f, both_sides(slash), .5)
    rails(p, [(8, -24, 108), (13, -28, 88), (20, -36, 52), (22, -38, 28), (22, -38, 0), (22, -38, -34), (25, -35, -58), (32, -25, -84),
              (34, -18, -95)])
    seat_head(p, -38, 6.7)
    return p


def saddle_trail():
    """İz selesi: ortada basınç kanalı, arka köşelerde ve burunda sürtünme korumaları, yanlarda dikiş."""
    p = M.Part('saddle_trail')
    plan = [(0, -117), (18, -122), (40, -124), (57, -118), (68.5, -101), (71, -82), (66, -60), (54, -38), (41, -14), (32.5, 12), (27, 42), (23.5, 72),
            (21.5, 100), (19, 122), (12, 136), (0, 141)]
    spine = [(-124, 7.5), (-100, 5), (-70, 2), (-35, .2), (0, 0), (50, .8), (90, .2), (115, -3), (131, -7.5), (141, -12.5)]
    C = Cushion(plan, spine, [(-124, 8), (-85, 9.5), (-40, 9), (0, 8), (60, 7), (110, 6), (141, 5)],
                [(-124, -15), (-95, -24), (-50, -28.5), (0, -29), (60, -27.5), (110, -25), (141, -24)],
                [(-124, 8), (-80, 11), (-40, 7), (0, 2), (60, 0), (141, 0)],
                [(-124, 1.5), (-112, 2.2), (-88, 4.8), (-30, 5.4), (30, 5.0), (66, 3.4), (90, 0), (141, 0)],
                [(-124, 40), (-60, 34), (0, 27), (60, 21), (141, 16)], 2.6)
    f = saddle_base(p, C, socket=((32, -26, -90), (35, -16, -107), (0, -26, 104)))
    piping(p, C, f, C.plan.buffer(-10, quad_segs=16).exterior)
    stitches(p, C, f, C.plan.buffer(-12.7, quad_segs=16).exterior)
    guard = outer(Polygon([(47, -132), (84, -132), (84, -60), (69, -66), (63.5, -86), (54, -104)]), 3)
    nose = outer(Polygon([(-34, 121), (0, 115), (34, 121), (34, 150), (-34, 150)]), 1.5)
    emboss(p, C, f, [*both_sides([guard]), nose], .7)
    bars = [Polygon([(21 + 3.4 * i, -92 + 13 * i), (46 - 2.2 * i, -84 + 13 * i), (45.6 - 2.2 * i, -79.4 + 13 * i),
                     (20.6 + 3.4 * i, -87 + 13 * i)]).buffer(-.7).buffer(.7) for i in range(4)]
    emboss(p, C, f, both_sides(bars), .45, 'saddle', near=False)
    rails(p, [(8, -25, 106), (13, -29, 86), (20, -37, 52), (22, -39, 28), (22, -39, 0), (22, -39, -34), (25, -36, -60), (32, -26, -90),
              (34, -19, -102)], mat='alloy')
    seat_head(p, -39, 12.5)
    return p


def saddle_dj():
    """Dirt jump selesi: kısa ve kalın köpüklü, raysız; tabandaki dişli yay borunun başına tek cıvatayla sıkılır."""
    p = M.Part('saddle_dj')
    plan = [(0, -104), (22, -106), (42, -103), (56, -92), (63, -74), (62.5, -54), (54, -32), (43, -10), (34, 14), (28.5, 40), (25, 68), (22.5, 92),
            (17.5, 112), (9, 122), (0, 124)]
    spine = [(-106, 12), (-85, 8.8), (-50, 3), (-15, .2), (0, 0), (40, .8), (76, 2.4), (100, 1.4), (115, -3.4), (124, -9)]
    C = Cushion(plan, spine, [(-106, 10), (-70, 12), (-30, 11), (10, 9), (60, 8), (124, 6)],
                [(-106, -16), (-85, -25), (-45, -30), (0, -31), (50, -29.5), (95, -26), (124, -23)],
                [(-106, 5), (-70, 7), (-30, 5), (10, 1), (124, 0)], q=11.0)
    well = cyl((0, -11, 0), (0, 20, 0), 8.2)
    f = saddle_base(p, C, extra=lambda s: minus(s, well, c=1.6))
    piping(p, C, f, C.plan.buffer(-12, quad_segs=16).exterior)
    stitches(p, C, f, C.plan.buffer(-14.8, quad_segs=16).exterior)
    vee = [Polygon([(0, z), (w, z + 11), (w, z + 16), (0, z + 5)]) for z,
           w in ((-86, 36), (-72, 37), (-58, 34), (-44, 28), (28, 14), (42, 12.5), (56, 11))]
    emboss(p, C, f, [unary_union(both_sides([v])).buffer(-.7).buffer(.7) for v in vee], .55)
    turned(p, [(10.2, -1.2), (10.0, .4), (9.2, .9), (7.9, .5), (7.6, -.6), (7.6, -10.8), (0, -10.8)], (0, 0, 0), (0, 1, 0), 'plastic', 24)
    screw(p, (0, -10.8, 0), (0, 1, 0), 6, h=3, kind='dome', far=None)
    # dişli pivot yuvası ve borunun başı
    a = np.radians(np.linspace(222, 318, 45)); r = 25 - 1.1 * (np.arange(45) % 4 > 1)
    arc = [(np.cos(t) * k, -17.5 + np.sin(t) * k) for t, k in zip(a, r)]
    mill(p, meet(prism(Polygon([(-27, -28), *arc, (27, -28)]), -13, 13), prism(outer(rect(-13, -30, 13, 30), 3), -60, 0, 'y'), .8), 'plastic', .6,
         True, far=box((0, -34, 0), (13, 8, 19)))
    t = np.radians(2.4); d = np.array([0, np.cos(t), -np.sin(t)]); foot = np.array([0, -45., 0])
    head = add(cyl(foot - d * 15, foot + d * 3, 16.9, c=1),
               prism(fil([(-21, -36), (21, -36), (21, -43, 3), (14, -50, 5), (-14, -50, 5), (-21, -43, 3)]), -14.4, 14.4, c=.9), k=2.5)
    mill(p, minus(head, cyl((-40, -17.5, 0), (40, -17.5, 0), 25.3)), 'post', .7, True, far=head); return p


def saddle_basic():
    """Giriş selesi: geniş, kalın ve bombeli köpük; üç panelli kapak, arkada iki kauçuk takoz, çelik ray."""
    p = M.Part('saddle_basic')
    plan = [(0, -121), (24, -127), (50, -126), (69, -115), (79, -96), (80, -74), (72, -50), (57, -26), (43, -4), (33, 20), (27, 48), (24, 78),
            (22, 106), (18, 126), (10, 138), (0, 141)]
    spine = [(-127, 6), (-100, 5.5), (-70, 3), (-30, .4), (0, 0), (50, .4), (90, -1), (118, -5), (134, -11), (141, -16)]
    C = Cushion(plan, spine, [(-127, 13), (-90, 15), (-40, 13), (0, 11), (60, 9), (110, 7.5), (141, 6)],
                [(-127, -22), (-95, -31), (-50, -33), (0, -33), (50, -32), (100, -29), (141, -27)],
                [(-127, -2), (-80, -6), (-30, -5), (20, -2), (141, 0)], [(-127, 0), (-104, 0), (-80, 2.6), (-20, 2.8), (30, 0), (141, 0)],
                [(-127, 46), (0, 30), (141, 20)], 2.1, .22, 13.0)
    f = saddle_base(p, C, socket=((29, -33, -70), (29, -33, -84), (0, -30, 100)))
    piping(p, C, f, C.plan.buffer(-15, quad_segs=16).exterior, 1.2, .8, 'saddle')
    stitches(p, C, f, C.plan.buffer(-18, quad_segs=16).exterior, mat='pad')
    split = shapely.LineString([(39, -124), (31, -96), (28, -66), (25, -34), (22.6, -8), (19, 22)]).segmentize(4)
    g = shapely.LineString(S.curve(np.array([(x, 0, z) for x, z in split.coords]), 60)[:, [0, 2]]).intersection(C.plan.buffer(-15.2))
    g = np.array(g.coords)
    for e in (1, -1):
        piping(p, C, f, shapely.LineString(g * [e, 1]), 1.1, .7, 'saddle', closed=False)
        stitches(p, C, f, shapely.LineString((g + [2.6, 0]) * [e, 1]), mat='pad')
    for e in (1, -1):
        turned(p, [(7.5, 0), (9.6, 1.5), (9.6, 4), (8.2, 5.6), (9.6, 7.2), (9.6, 11), (8, 12.4), (0, 12.4)], (e * 29, -37, -78), (0, -1, 0), 'rubber',
               14, [(8.6, 0), (9.6, 11), (0, 12.4)])
        pin(p, (e * 29, -49.4, -78), (0, -1, 0), 7.4, -.4, 1.2)
        pin(p, (e * 29, -50.6, -78), (0, -1, 0), 4.0, 0, 3.0, seg=6)
    rails(p, [(8, -30, 102), (13, -34, 84), (20, -42, 50), (22, -44, 28), (22, -44, 0), (22, -44, -34), (24, -45.4, -56), (28.2, -44.8, -72),
              (29, -44, -82)])
    seat_head(p, -44, 15.6, 14.9)
    return p


# ---------------------------------------------------------------- dropper boğazı
def collar():
    """Dropper boğazı: dış borunun ağzına vidalı bilezik, anahtar yivleri, toz keçesi. y=0 dış borunun üst ucu."""
    p = M.Part('collar'); O, Y = (0, 0, 0), (0, 1, 0)
    turned(p, [(15.75, -17), (17.4, -17), (18, -16.4), (18, -10.6), (17.2, -9.7), (15.75, -9.7)], O, Y, 'ano', 32)
    # anahtar yivli bilezik: sekiz düz diş
    k = np.arange(48); a = k / 48 * 2 * np.pi; r = 18.9 - 1.5 * (k % 8 > 4)
    W = np.array([[0, 1, 0], [1, 0, 0], [0, 0, 1]])
    p.add(M.plate(np.stack([np.cos(a) * r, np.sin(a) * r], 1) * MM, 0, .0102, .0006, W, v3((0, -9.8, 0)), crease=40), 'ano', L0)
    p.add(lathe([(17.2, -9.8), (18.6, -9.6), (18.6, 0), (17.6, .4)], O, Y, 16, 40), 'ano', L1)
    turned(p, [(18.4, .3), (17.6, 1.6), (17.0, 1.6)], O, Y, 'anoC', 32, [(18.4, .3), (17.2, 1.6)])
    wiper = [(17.2, 1.5), (16.6, 3.6), (14.9, 4.2), (14.5, 5.2), (14.6, 6.6), (13.5, 7.4), (13.05, 7.6)]
    turned(p, wiper, O, Y, 'rubber', 28, [(17.2, 1.5), (16.2, 3.8), (14.5, 5), (13.05, 7.6)])
    p.add(lathe([(15.8, -17), (18.2, -16.6), (18.6, 0), (14.6, 4), (13.05, 7.6)], O, Y, 10, 40), 'ano', L23); return p


def collar_cable():
    """İsteğe bağlı dıştan kablo: boğazın önündeki kulaktan çıkar, dış boruya yaslanıp 34 mm aşağıda lastik contadan boruya girer."""
    p = M.Part('collar.cable'); O, Y = (0, 0, 0), (0, 1, 0); bore = cyl((0, -40, 0), (0, 20, 0), 17.9)
    lug = minus(prism(fil([(-6, 12), (6, 12), (4.6, 24.6, 3), (-4.6, 24.6, 3)]), -16.6, -11, 'y', c=.7), bore)
    mill(p, lug, 'ano', .5, keep=1)
    turned(p, [(3.0, 0), (3.0, 1.4), (2.6, 1.9), (2.6, 5.4), (2.1, 6)], (0, -16.4, 21.2), (0, -1, 0), 'plastic', 12, [(3, 0), (2.6, 5.4)])
    path = [(0, -20, 21.2), (0, -25, 21.4), (0, -31, 20.4), (0, -36.5, 16.6), (0, -39.5, 13)]
    for seg, n, lv in ((8, 12, L0), (5, 6, L1), (3, 4, L2)): p.add(M.sweep(v3(path), 2.1 * MM, seg, n, caps=False), 'rubber', lv)
    d = M.unit(np.array([0, -.62, -.78]))
    turned(p, [(4.6, -1.6), (4.6, .4), (3.6, 1.4), (2.2, 1.6)], (0, -36.4, 16.4), -d, 'rubber', 14, [(4.6, -1.6), (4.2, 1), (2.2, 1.6)])
    return p


PARTS = {'stem_dm': stem_dm, 'stem_trail': stem_trail, 'stem_dj': stem_dj, 'stem_basic': stem_basic, 'grip_lock': grip_lock, 'grip_dj': grip_dj,
         'grip_basic': grip_basic, 'lever_h4.body': lever_h4_body, 'lever_h4.blade': lever_h4_blade, 'lever_h2.body': lever_h2_body,
         'lever_h2.blade': lever_h2_blade, 'lever_mech.body': lever_mech_body, 'lever_mech.blade': lever_mech_blade, 'shifter': shifter,
         'dropper': dropper, 'saddle_dh': saddle_dh, 'saddle_trail': saddle_trail, 'saddle_dj': saddle_dj, 'saddle_basic': saddle_basic,
         'collar': collar, 'collar.cable': collar_cable}


# JS'in okuduğu noktalar (metre, parçanın kendi çerçevesi). pull: kolun gidona değmeden dönebildiği açı.
META = {
    'stem_dm': {'clampR': .0175, 'half': .028, 'top': .046}, 'stem_trail': {'clampR': .0175, 'half': .026, 'top': .0504},
    'stem_dj': {'clampR': .0159, 'half': .0256, 'top': .0497}, 'stem_basic': {'clampR': .0159, 'half': .0225, 'top': .0601},
    'lever_h4': {'pivot': [-.014, 0, .0424], 'axis': [0, 1, 0], 'pull': .30, 'hose': [[-.057, .003, .0295], [-1, 0, 0]]},
    'lever_h2': {'pivot': [.0094, .0015, .035], 'axis': [0, 1, 0], 'pull': .32, 'hose': [[-.063, .0015, .0275], [-1, 0, 0]]},
    'lever_mech': {'pivot': [.011, 0, .021], 'axis': [0, 1, 0], 'pull': .30, 'hose': [[-.0432, 0, .0376], [-1, 0, 0]]},
    'shifter': {'cable': [[-.0368, -.0139, .0206], [-1, 0, 0]]}, 'dropper': {'cable': [[-.0328, -.014, .021], [-1, 0, 0]]},
    'grip_lock': {'end': .1349}, 'grip_dj': {'end': .1349, 'flangeR': .0214}, 'grip_basic': {'end': .1347},
    'collar': {'r': .0189, 'bore': .01575, 'wiper': .01305, 'top': .0076},
}


# ---------------------------------------------------------------- önizleme sahnesi: bike-build.js'teki yerleşimin aynısı
SETS = {'dh': ('stem_dm', 'grip_lock', 'lever_h4', True, False, .020), 'trail': ('stem_trail', 'grip_lock', 'lever_h4', True, True, .025),
        'dj': ('stem_dj', 'grip_dj', 'lever_h2', False, False, .060), 'basic': ('stem_basic', 'grip_basic', 'lever_mech', True, False, .020)}


def bar_curve(stem, rise, w=.395):
    s = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(max((x - a) / (b - a), 0), 1))
    x1 = .132 + max(0, rise - .03) * .25
    half = [(x, .022 + rise * s(.034, x1, x) + np.tan(.087) * max(0, x - x1 * .75), stem - np.tan(.14) * max(0, x - .09))
            for x in (0, .018, .034, .055, .078, .102, x1, .165, .22, w - .12, w - .06, w)]
    c = S.curve(half, 400)
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))])
    at = lambda q: np.array([np.interp(d[-1] - q, d, c[:, k]) for k in range(3)])
    return c, at


def bar_frames(stem, rise, hta=64):
    """-> gidon eğrisi, elcik çerçevesi, kol çerçevesi, kumanda çerçevesi ((R, o): R sütunları yerel eksenler, çatal yerelinde)."""
    c, at = bar_curve(stem, rise); a, h = .42, np.radians(hta)
    up, fwd = (np.sin(h), -np.cos(h)), (np.cos(h), np.sin(h))
    w = (-np.sin(a), np.cos(a)); p, e = at(.134), at(.002)
    x = M.unit(e - p); y = M.unit(np.array([0, 1., 0]) - x * x[1])
    out = [c, (np.stack([x, y, np.cross(x, y)], 1), p)]
    for q in (.164, .192):
        t = M.unit(at(q - .001) - at(q + .001))
        f = np.array([0, w[0] * up[0] + w[1] * up[1], w[0] * fwd[0] + w[1] * fwd[1]])
        f = M.unit(f - t * (f @ t))
        out.append((np.stack([t, np.cross(f, t), f], 1), at(q)))
    return out


def moved(p, R, o, mirror=False):
    v, n, t, m, k = p.arrays(); s = np.array([-1., 1, 1]) if mirror else 1.0; q = M.Part(p.name)
    q.add(((v @ R.T + o) * s, (n @ R.T) * s, t[:, ::-1] if mirror else t), m)
    q.K = [k]
    return q


def cockpit_set(P, name, o=(0, 0, 0), hta=64, pull=0.0):
    """Bir gidon takımını araç çerçevesinde kurar: gidon merkezi o noktasında."""
    stem, grip, lev, shift, drop, rise = SETS[name]
    z = .040 if stem in ('stem_trail', 'stem_dj') else .050
    c, G, L, X = bar_frames(z, rise, hta); a = np.radians(90 - hta)
    Rf = np.array([[1, 0, 0], [0, np.cos(a), np.sin(a)], [0, -np.sin(a), np.cos(a)]])
    o = np.array(o, float) - Rf @ np.array([0, .022, z])
    place_ = lambda p, F, mir=False: moved(moved(p, *F), np.eye(3), np.zeros(3), mir)
    out, full = [], []; I = (np.eye(3), np.zeros(3))
    if stem in P: out.append(P[stem])
    for m in (False, True):
        for n, F in ((grip, G), (lev + '.body', L), (lev + '.blade', L), ('shifter' if m else 'dropper', X)):
            if n not in P or (n == 'shifter' and not shift) or (n == 'dropper' and not drop): continue
            q = P[n]
            if n.endswith('.blade') and pull:
                pv = np.array(META[lev]['pivot'])
                Ry = np.array([[np.cos(pull), 0, np.sin(pull)], [0, 1, 0], [-np.sin(pull), 0, np.cos(pull)]])
                q = moved(q, Ry, pv - Ry @ pv)
            out.append(place_(q, F, m))
    x = np.linspace(0, 1, len(c)); C = np.vstack([(c * [-1, 1, 1])[::-1], c[1:]])
    sm = np.clip((np.abs(C[:, 0]) - .034) / .091, 0, 1); r = .0175 - .0064 * sm * sm * (3 - 2 * sm)
    bar = M.Part('gidon'); bar.add(M.sweep(C[::6], list(r[::6]), 24), 'bar'); out.append(bar)
    return [moved(q, Rf, o) for q in out]


def SCENE(P):
    """Dört takım alt alta, seleler ve boğaz önlerinde sıralı; eksik parça atlanır."""
    out = []
    for i, k in enumerate(SETS): out += cockpit_set(P, k, (0, -.30 * i, 0))
    for i, k in enumerate(('saddle_dh', 'saddle_trail', 'saddle_dj', 'saddle_basic', 'collar')):
        if k in P: out.append(moved(P[k], np.eye(3), np.array([-.40 + .20 * i, .04, .55])))
    return out


GROUND = None


VIEWS = {'goz': ((0, .55, -.34), (0, .02, .02), 50), 'on': ((.75, .35, .95), (0, -.02, 0), 38), 'alt': ((-.5, -.75, -.55), (0, -.02, 0), 40),
         'sele': ((-.75, .75, 1.55), (0, .02, .55), 34)}


BAKE = {'scale': .7}


def OCCLUDERS(P):
    """Köşe gölgesi: her parça yalnız araçta yanında duranlardan gölge alır (gidon, taç, sele borusu)."""
    def rods(*L):
        q = M.Part('komsu')
        [q.add(rod(a, b, r, seg=20, c=.01), 'bar') for a, b, r in L]
        return q
    out = {}
    for n, p in P.items():
        q = [p]
        if n.startswith('stem'):
            r, z = META[n]['clampR'] / MM, 40 if n in ('stem_trail', 'stem_dj') else 50
            q.append(rods(((-60, 22, z), (60, 22, z), r), ((0, -30, 0), (0, -.6, 0), 21)))
        elif n.startswith('grip'): q.append(rods(((-40, 0, 0), (128, 0, 0), 11.0)))
        elif n.startswith(('lever', 'shifter', 'dropper')):
            q.append(rods(((-60, 0, 0), (60, 0, 0), 11.0)))
            q += [P[m] for m in P if m != n and m.split('.')[0] == n.split('.')[0]]
        elif n.startswith('saddle'): q.append(rods(((0, -160, 0), (0, -58, 0), 14)))
        elif n.startswith('collar'): q.append(rods(((0, -60, 0), (0, -1, 0), 15.6), ((0, -2, 0), (0, 80, 0), 13)))
        out[n] = bake.Occluder(q)
    return out


def CTX(name):
    """Önizleme için komşu parçalar: [(ağ, malzeme)]."""
    if name.startswith('stem'):
        r, z = META[name]['clampR'] / MM, 40 if name in ('stem_trail', 'stem_dj') else 50
        q = [(rod((-75, 22, z), (75, 22, z), r, seg=64), 'bar')]
        if name != 'stem_dm': q.append((lathe([(16.5, -13.2), (24.5, -13.2), (23.7, -9.8), (19, -6), (15, -6)], (0, 0, 0), (0, 1, 0), 48), 'ano'))
        return q
    if name.startswith(('lever', 'shifter', 'dropper')): return [(rod((-75, 0, 0), (75, 0, 0), 11, seg=48), 'bar')]
    if name.startswith('collar'):
        return [(rod((0, -70, 0), (0, 0, 0), 15.7, seg=48), 'post'), (rod((0, 0, 0), (0, 45, 0), 13.1, seg=48), 'stanchion')]
    return []
