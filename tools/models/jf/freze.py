"""Freze tezgâhı: küçük metal parçalar (fren kolu, kaliper) için milimetre ile çalışan katılar ve keskin kenarlı ağ.

Katılar jf.sdf'nin `S` nesneleridir; buradaki yardımcılar mm alır, metreye çevirir. `mill` bir katıyı her ayrıntı düzeyi için ayrı ayrı ağa çevirir:
yakında pahlar ve delik ağızları keskin, uzakta sade karşılığı. Bu dosyayı kullanan modül kendi içinde LIBS = ('jf/freze.py',) yazar (önbellek anahtarı).
"""
import json, os
import numba
import numpy as np
import shapely
import shapely.affinity
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from shapely.geometry import Point, Polygon, box as rect
from shapely.ops import unary_union
from . import bake, sdf as S, mesh as M

MM = 1e-3
TASLAK = float(os.environ.get('FREZE_H', 1))  # taslak bakışta örnekleme adımını büyütür
L0, L01, L012, L23, L3, L1, L2 = 2, 1, 3, 4, 5, 6, 7  # keep işaretleri (bake.KEEP): yalnız 0, 0-1, 0-2, 2-3, yalnız 3, yalnız 1, yalnız 2
O, X, Y, Z = np.zeros(3), np.array([1., 0, 0]), np.array([0, 1., 0]), np.array([0, 0, 1.])


def material(name, look):
    """Bu paketin kendi malzeme adı (jf.mesh listesinin sonuna eklenir; pakete adıyla yazılır). look: önizleme (renk, pürüz, metal, vernik)."""
    from . import view
    if name not in M.MID: M.MID[name] = len(M.MATS); M.MATS.append(name)
    view.LOOK[name] = look


# ---------------------------------------------------------------- katılar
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
def egg(c, r): return S.ellipsoid(v3(c), v3(r))


def loft(points, w, h=None, e=2.0, up=(0, 0, 1), n=72, flat=True):
    """Yol boyunca kesiti değişen gövde (S.Tube). w: `up` yönündeki en, h: ona ve yola dik kalınlık (mm; sayı ya da [(oran, mm)])."""
    k = lambda v: v if v is None else v * MM if np.isscalar(v) else [(t, q * MM) for t, q in v]
    return S.Tube(v3(points), k(w), k(h), e, n, flat, up)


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
    """Çizimin (shapely, m) içinde eksi olan uzaklık işlevi."""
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


def dome(poly, t0, t1, rise, ax='x', q=0.0, k=1.0):
    """Prizma gibi, ama t1 yüzü ortaya doğru `rise` kadar bombeli (döküm ve dövme yüzler). k: bombenin üssü."""
    P = shapely.affinity.scale(poly if hasattr(poly, 'geom_type') else Polygon(poly), MM, MM, origin=(0, 0))
    w, u, v = AX[ax]; F = outline(P); s = np.sign(t1 - t0); q = q * MM; a0, a1 = t0 * MM, t1 * MM; r = shapely.maximum_inscribed_circle(P).length
    lo, hi = np.zeros(3), np.zeros(3); lo[[u, v]], hi[[u, v]] = P.bounds[:2], P.bounds[2:]; e = sorted([a0, a1 + s * rise * MM]); lo[w], hi[w] = e
    def fn(p):
        d = F(p[:, u], p[:, v]); t = np.clip(-d / r, 0, 1); top = rise * MM * (1 - (1 - t) ** 2) ** k; h = np.maximum(s * (p[:, w] - a1) - top, -s * (p[:, w] - a0)); return _edge(d, h * .92, 0, q)
    return S.S(fn, lo, hi)


def turn(ax=0.0, ay=0.0, az=0.0):
    """Derece cinsinden x, y, z çevresinde sırayla dönüş."""
    a, b, c = np.radians([ax, ay, az])
    A = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    B = np.array([[np.cos(b), 0, np.sin(b)], [0, 1, 0], [-np.sin(b), 0, np.cos(b)]])
    C = np.array([[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]])
    return C @ B @ A


def place(f, o=(0, 0, 0), R=None):
    """Katıyı taşır/döndürür. R: sütunları yerel eksenlerin dünyadaki yönleri."""
    o = v3(o); R = np.eye(3) if R is None else np.asarray(R, float)
    K = np.array([[a, b, c] for a in (f.lo[0], f.hi[0]) for b in (f.lo[1], f.hi[1]) for c in (f.lo[2], f.hi[2])]) @ R.T + o
    return S.S(lambda p: f((p - o) @ R), K.min(0), K.max(0))


def meet(a, b, c=0.0, q=0.0):
    """Kesişim; kutusu iki kutunun ortağıdır."""
    c, q = c * MM, q * MM
    return S.S(lambda p: _edge(a(p, 1.0), b(p, 1.0), c, q), np.maximum(a.lo, b.lo), np.minimum(a.hi, b.hi))


def minus(a, *tools, c=0.0, q=0.0):
    """Talaş kaldırma: delik ve cep ağızlarında c kadar pah (q: yuvarlama) kalır."""
    c, q = c * MM, q * MM
    def fn(p):
        d = a(p)
        for t in tools: d = _edge(d, -t(p), c, q)
        return d
    return S.S(fn, a.lo, a.hi)


def add(*f, k=0.0): return S.union(*f, k=k * MM)
def soft_cut(a, *tools, k=1.0): return S.cut(a, *tools, k=k * MM)
def lr(f): """x=0'da aynasıyla birlikte."""; return f.mirror()


def zz(f):
    """z=0'da aynasıyla birlikte."""
    def fn(p): q = p.copy(); q[:, 2] = np.abs(q[:, 2]); return f.fn(q)
    m = max(abs(f.lo[2]), abs(f.hi[2])); return S.S(fn, [*f.lo[:2], -m], [*f.hi[:2], m])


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
def many(*g): return unary_union(g)
def inner(g, r): """İçbükey köşelere freze yarıçapı."""; return g.buffer(r, quad_segs=16).buffer(-r, quad_segs=16)
def outer(g, r): """Dışbükey köşeleri yuvarlar."""; return g.buffer(-r, quad_segs=16).buffer(r, quad_segs=16)
def twin(g): return unary_union([g, shapely.affinity.scale(g, -1, 1, origin=(0, 0))])
def moved(g, dx, dy): return shapely.affinity.translate(g, dx, dy)


def ribbon(path, width, extra=(), fillet=5, tip=1.2, n=80):
    """Değişen genişlikte şerit (kolun üstten görünüşü): yol (u, v), yol boyunca genişlik [(oran, mm)], eklenen göbekler."""
    c = S.curve(np.array([(x, 0, z) for x, z in path], float), n)
    w = np.interp(np.linspace(0, 1, n), *zip(*width)) / 2
    d = np.gradient(c, axis=0); q = M.unit(np.stack([-d[:, 2], d[:, 0]], 1)); c = c[:, [0, 2]]
    return outer(inner(unary_union([Polygon(np.vstack([c + q * w[:, None], (c - q * w[:, None])[::-1]])).buffer(0), *extra]), fillet), tip)


def arc(R, z0, z1, y0=0.0, n=9):
    """Merkezi (0, y0) olan R yarıçaplı yayın noktaları, z0'dan z1'e: [(z, y)]."""
    return [(z, y0 + np.sqrt(R * R - z * z)) for z in np.linspace(z0, z1, n)]


# ---------------------------------------------------------------- ağ
def _grad(f, p, e=3e-5):
    k = np.array([[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]], float)
    return M.unit(sum(k[i] * f(p + k[i] * e, 1.0)[:, None] for i in range(4)))


def contour(f, h=0.6):
    """İkili konturlama: her hücrede yüzey düzlemlerinin en iyi kesişimi köşe olur, kenarlar keskin kalır. h: adım (mm); pah en az 1.6 h olmalı. -> köşeler, üçgenler"""
    h = h * MM * TASLAK
    lo, hi = f.lo - .002 - h * np.array([.37, .41, .29]), f.hi + .002
    B = 10; size = B * h
    grid = lambda d: np.stack(np.meshgrid(*[np.arange(k) for k in d], indexing='ij'), -1).reshape(-1, 3)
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
    x = np.clip(x, c0 - h * .1, c0 + h * 1.1)
    for _ in range(2):
        v = f(x, 1.0); bad = np.abs(v) > h * .02
        if bad.any(): x[bad] -= v[bad, None] * _grad(f, x[bad])
    q = np.searchsorted(u, np.vstack(quad))
    mid = lambda i, j: np.abs(f((x[q[:, i]] + x[q[:, j]]) / 2, 1.0))
    ac = (mid(0, 2) <= mid(1, 3) + h * 1e-4)[:, None]
    T = np.vstack([np.where(ac, q[:, [0, 1, 2]], q[:, [0, 1, 3]]), np.where(ac, q[:, [0, 2, 3]], q[:, [1, 2, 3]])])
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
    """Biçime bakan sadeleştirme (err mm). n, nw (mm): yumuşak yüzeylerde parlamanın bozulması da hataya sayılır."""
    r = bake.simplify(x, np.zeros_like(x) if n is None else n, T, err * MM, nw * MM)
    u, i = np.unique(r, return_inverse=True)
    return x[u], i.reshape(-1, 3)


def seen(x, T, hide):
    """Bütünüyle `hide` katısının içinde kalan üçgenleri atar."""
    return T if hide is None else T[~((hide(x, 1.0) < 0)[T].all(1) & (hide(x[T].mean(1), 1.0) < 0))]


def tube_in(r, half=60, axis='x', at=(0, 0, 0)):
    """Deliği dolduran boru (gidon): r deliğin yarıçapı."""
    u = np.array({'x': (1., 0, 0), 'y': (0, 1., 0), 'z': (0, 0, 1.)}[axis]) * half
    return cyl(np.array(at) - u, np.array(at) + u, r + .08)


def mill(p, f, mat, h=0.5, far=None, err=(.12, .55, .85, 2.8), keep=0, sharp=True, tol=None, nw=0.0, hide=None, mid=None, scale=1.0):
    """Katıyı düzey düzey ekler: 0 pahları keskin, 1 pahları yumuşak, 2 ve 3 `far` katısından (yoksa aynı katı) sade ağ.
    keep=1 yalnız yakın düzeyler, 2 yalnız vitrin. sharp=False: döküm ve kauçukta kenarlar 0. düzeyde de yumuşak. nw (mm): bombeli yüzde parlama payı.
    hide: bu katının (gidon, komşu parça) içinde kalan yüzler 0 ve 1. düzeyde atılır. mid: 1. düzeyin katısı (ince pahları olmayan sürüm); yoksa f."""
    if not sharp: nw, tol = nw or .6, tol or 70
    x, T = contour(f, h); n = _grad(f, x) if nw else None; a, t = thin_out(x, T, err[0], n, nw)
    t = seen(a, t, hide)
    p.add(shade(a, t, f, 30, 0 if sharp else 1.7, tol or 26), mat, L0)
    if mid is not None: f = mid; x, T = contour(f, h); n = _grad(f, x) if nw else None
    if keep < 2:
        a, t = thin_out(x, T, err[1], n, nw); t = seen(a, t, hide)
        p.add(shade(a, t, f, 36, 1.7, tol or 32), mat, L1)
    if keep < 1:
        if far is not None: f = far; x, T = contour(f, h * 1.5)
        for e, lv, crease, lim in ((err[2], L2, 40, 32), (err[3], L3, 45, 36)):
            a, t = thin_out(x, T, e)
            p.add(shade(a, t, f, crease, 0, tol or lim), mat, lv)
    return p


# ---------------------------------------------------------------- tornalama, vida, mil
def lathe(prof, a, axis, seg=40, crease=30, **kw): return M.lathe(np.asarray(prof, float) * MM, v3(a), axis, seg, crease, **kw)
def rod(a, b, r, r1=None, seg=20, c=0.6, caps=True): return M.rod(v3(a), v3(b), r * MM, None if r1 is None else r1 * MM, seg, c * MM, caps)


def turned(p, prof, a, axis, mat, seg=18, lo=None, crease=40, far=None):
    """Tornalanmış küçük parça: 0. düzeyde tam kesit, 1. düzeyde az köşeli `lo` kesiti (yoksa aynısı), istenirse 2. düzeyde `far` kesiti."""
    p.add(lathe(prof, a, axis, seg, crease), mat, L0)
    p.add(lathe(lo or prof, a, axis, max(seg * 5 // 9, 6), 50), mat, L1)
    if far: p.add(lathe(far, a, axis, max(seg // 3, 6), 50), mat, L2)


def spin(axis): """Eksene dik iki yön ve eksen (3x3, satırlar)."""; return S.frame_of(axis)


def facing(at, axis, r, seg=8, up=0.0, a0=0.0):
    """Eksene dik düz çokgen yüz: uzak düzeylerde vida başı, cam, kapak yerine geçer."""
    F_ = spin(axis); a = np.arange(seg) / seg * 2 * np.pi + a0; w = M.unit(axis)
    V = v3(at) + w * up * MM + (np.cos(a)[:, None] * F_[0] + np.sin(a)[:, None] * F_[1]) * r * MM
    return V, np.tile(w, (seg, 1)), np.array([(0, i, i + 1) for i in range(1, seg - 1)])


def star(at, axis, r, up=0.0):
    """Altı kollu yıldız yuva (torx): başın yüzünde koyu, düz yıldız."""
    F_ = spin(axis); w = M.unit(axis); a = np.arange(12) / 12 * 2 * np.pi; q = np.where(np.arange(12) % 2 == 0, r, r * .70); c = v3(at) + w * up * MM
    V = np.vstack([c, c + (np.cos(a)[:, None] * F_[0] + np.sin(a)[:, None] * F_[1]) * q[:, None] * MM]); return V, np.tile(w, (13, 1)), np.array([(0, i + 1, (i + 1) % 12 + 1) for i in range(12)])


def flat_ring(at, axis, r0, r1, seg=16, up=0.0):
    """Düz halka (r0 iç, r1 dış): uzak düzeylerin piston halkası, pul."""
    F_ = spin(axis); w = M.unit(axis); a = np.arange(seg) / seg * 2 * np.pi; D = np.cos(a)[:, None] * F_[0] + np.sin(a)[:, None] * F_[1]; c = v3(at) + w * up * MM
    V = np.vstack([c + D * r0 * MM, c + D * r1 * MM]); T = [q for i in range(seg) for j in [(i + 1) % seg] for q in ((i, seg + i, seg + j), (i, seg + j, j))]; return M._outward(V, np.tile(w, (2 * seg, 1)), np.array(T))


# vida çapı -> baş yarıçapı, yüksekliği, yuva yarıçapı
HEAD = {2: (1.9, 1.2, 1.05), 2.5: (2.25, 1.6, 1.25), 3: (2.75, 2.4, 1.6), 4: (3.5, 3.4, 2.1), 5: (4.25, 4.2, 2.6), 6: (5.0, 5.2, 3.1)}


def screw(p, at, axis, d=5, h=None, mat='alloy', far=.5, tall=False, r=None, washer=0.0, seg=15, hexa=False, near=True):
    """Silindir başlı vida: pahlı baş, başın yüzüne gömülü yıldız (hexa: altıgen) yuva. at: başın oturduğu nokta. washer: altındaki pulun yarıçapı.
    far (mm): 2. düzeyde bu kadar yukarı alınmış baş yüzü (None: hiç); tall: orada başın yanı da kalır."""
    R, hh, s = HEAD[d]; k = (r or R) / R; R, h, s = R * k, h or hh, s * k; w = M.unit(axis); at = np.asarray(at, float)
    if washer: p.add(lathe([(R * .7, 0), (washer, 0), (washer, .75), (washer - .3, 1.05), (R * .7, 1.05)], at, w, seg, 30), mat, L0); p.add(lathe([(washer, -.1), (washer, 1.05), (R * .8, 1.05)], at, w, 9, 40), mat, L1); at = at + w * 1.05
    c = min(R * .16, .6); p.add(lathe([(R, -.2), (R, h - c), (R - c, h), (s * 1.12, h), (s * 1.0, h - .9)], at, w, seg, 26), mat, L0)
    p.add(facing(at, w, s * 1.08, 8, h - .85), mat, L0); hole = facing(at, w, s, 6, h - .8) if hexa else star(at, w, s, h - .8); p.add(hole, 'dark', L0)
    if near: p.add(lathe([(R, -.2), (R, h)], at, w, 9, 40), mat, L1); p.add(facing(at, w, R, 9, h), mat, L1); p.add(facing(at, w, s, 6, h + .08), 'dark', L1)
    if far is not None:
        p.add(facing(at, w, R, 7, h + far), mat, L2); p.add(facing(at, w, s, 6, h + far + .2), 'dark', L2)
        if tall: p.add(lathe([(R, -.6), (R, h + far)], at, w, 7, 40), mat, L2)


def rivet(p, at, axis, r=2.1, h=.6, mat='alloy', seg=10, far=False, hole=.5):
    """Küçük düz vida ya da perçin: pahlı baş, koyu yuva (hole: yarıçapa oranı, 0 ise yok). far: telefon düzeyinde de tek yüz olarak kalır."""
    if far: p.add(facing(at, axis, r * 1.1, 6, h + .5), mat, L2)
    p.add(lathe([(r, -.3), (r, h - .3), (r - .3, h)], at, axis, seg, 50), mat, L0); p.add(facing(at, axis, r - .3, seg, h), mat, L0)
    p.add(facing(at, axis, r, 7, h), mat, L1)
    if hole: p.add(star(at, axis, r * hole, h + .05) if hole > .3 else facing(at, axis, r * hole, 6, h + .05), 'dark', L0); p.add(facing(at, axis, r * hole, 4, h + .08), 'dark', L1)


def pin(p, at, axis, r, h0, h1, mat='alloy', hexr=0.0, seg=16, far=False):
    """Mil başı: silindir, pah ve düz tepe; hexr verilirse koyu yuva. h0..h1: eksen boyunca, at'ten."""
    p.add(lathe([(r, h0), (r, h1 - .4), (r - .5, h1)], at, axis, seg, 40), mat, L0); p.add(facing(at, axis, r - .5, seg, h1), mat, L0)
    p.add(lathe([(r, h0), (r, h1)], at, axis, 8, 40), mat, L1); p.add(facing(at, axis, r, 8, h1), mat, L1)
    if hexr: p.add(star(at, axis, hexr, h1 + .06), 'dark', L0); p.add(facing(at, axis, hexr, 6, h1 + .08), 'dark', L1)
    if far: p.add(facing(at, axis, r, 7, h1 + .3), mat, L2); p.add(facing(at, axis, r * .5, 6, h1 + .45), 'dark', L2)


def dial(p, a, axis, r, w, n=10, mat='brakeC', dip=.6, far=False, cap=0.0):
    """Parmakla çevrilen tırtıllı ayar tekeri: dişli kenar, pahlı iki yüz; uzakta düz silindir. cap: tepesindeki düz göbeğin yarıçapı (koyu)."""
    F_ = spin(axis); a = np.asarray(a, float); u = M.unit(axis); k = np.arange(n * 4); m = n * 4
    g = k / m * 2 * np.pi; rad = np.where(k % 4 < 2, r, r - dip); j = np.roll(k, -1); c = min(.4, w * .2)
    D = np.cos(g)[:, None] * F_[0] + np.sin(g)[:, None] * F_[1]
    Q = a + D * rad[:, None]; I = a + D * (rad - c)[:, None]; e = M.unit(np.cross(Q[j] - Q, u)); e *= np.sign((e * D).sum(1))[:, None]
    quad = np.concatenate([np.stack([k, k + m, k + 2 * m], 1), np.stack([k, k + 2 * m, k + 3 * m], 1)]); out = []
    for A, B, s in ((Q + u * c, Q + u * (w - c), 0), (Q + u * (w - c), I + u * w, 1), (I, Q + u * c, -1)): nn = M.unit(e + u * s); out.append((np.concatenate([A, A[j], B[j], B]), np.tile(nn, (4, 1)), quad))
    out += [(np.vstack([I + u * t, a + u * t]), np.tile(u * s, (m + 1, 1)), np.stack([k, j, np.full(m, m)], 1)) for s, t in ((1, w), (-1, 0))]
    p.add(M.join(*[M._outward(v * MM, n_, t) for v, n_, t in out]), mat, L0); q = r - dip * .3
    p.add(lathe([(q, 0), (q, w)], a, axis, 10, 50), mat, L1)
    for s, t in ((1, w), (-1, 0)): p.add(facing(a + u * t, u * s, q, 10), mat, L1)
    if cap: p.add(facing(a + u * w, u, cap, 10, .05), 'dark', L01)
    if far: p.add(lathe([(r, -.2), (r, w)], a, axis, 6, 50), mat, L2); p.add(facing(a + u * w, u, r, 6), mat, L2)


def hose_end(p, a, axis, r=4.9, nut=5.6, mat='ano', boot=True):
    """Hortum çıkışı: altıgen sıkma somunu, kauçuk körük ve hortumun ilk santimi. a: gövdenin yüzü (hortum a + 14.5 mm'de başlar)."""
    a, w = np.asarray(a, float), M.unit(axis)
    p.add(M.hexa(v3(a - w * .4), w, r * MM, nut * MM), mat, L0)
    p.add(lathe([(r * .95, -.4), (r * .95, nut - .4), (3, nut - .3)], a, w, 6, 30), mat, L1); n = nut - .6
    p.add(lathe([(3.8, n), (3.8, n + 1.4), (3.1, n + 2.2), (3.6, n + 3.2), (3.0, n + 4.4), (3.4, n + 5.6), (2.4, 14.5)] if boot else [(3.6, n), (3.6, n + 1.6), (3.0, n + 2.2), (3.0, n + 7), (2.5, 14.5)], a, w, 12, 60), 'rubber', L0)
    p.add(lathe([(3.8, n), (3.4, n + 5.8), (2.4, 14.5)], a, w, 7, 60), 'rubber', L1)
    p.add(lathe([(r * .9, -.4), (r * .86, nut - .5), (2.6, 14.5)], a, w, 6, 60), mat, L2)


def strip(p, points, r, mat='hose', seg=10, n=20, keep=L01):
    """Kısa boru ya da hortum parçası (mm)."""
    p.add(M.sweep(v3(points), r * MM, seg, n=n), mat, keep)


# ---------------------------------------------------------------- yazı
_HARF = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'harf.json'), encoding='utf8'))


KERN = {'AY': -.17, 'YA': -.17, 'YN': -.03, 'TA': -.08, 'AT': -.08}  # harf çifti -> boşluk düzeltmesi (boya oranı)


def word(font, text, h, track=0.06, slant=0.0):
    """Yazının çokgeni: boy h mm, ortalanmış. track: harf arası (boya oranı)."""
    x, out = 0.0, []
    for i, c in enumerate(text):
        if c == ' ': x += .36; continue
        if i: x += KERN.get(text[i - 1:i + 1], 0)
        w, polys = _HARF[font][c]
        out += [Polygon([(a + x, b) for a, b in r[0]], [[(a + x, b) for a, b in q] for q in r[1:]]) for r in polys]; x += w + track
    g = unary_union(out); x0, y0, x1, y1 = g.bounds; g = shapely.affinity.translate(g, -(x0 + x1) / 2, -.5)
    if slant: g = shapely.affinity.skew(g, slant, origin=(0, 0))
    return shapely.affinity.scale(g, h, h, origin=(0, 0))


def decal(p, poly, at, u, v, mat='brakeL', on=None, lift=.1, keep=L0, tol=0.0, step=None):
    """Düz baskı: çokgeni at noktasına, u okuma yönü ve v yukarı yönüyle yapıştırır. on: üstüne indirileceği katı (yüzey bombeliyse her köşe normal boyunca o yüzeye iner).
    step (mm): bombeli yüzde üçgenleri böler."""
    import mapbox_earcut as ec
    u, v = M.unit(u), M.unit(v); w = np.cross(u, v); at = np.asarray(at, float); V, T, k = [], [], 0; poly = poly.simplify(tol) if tol else poly
    if step: x0, y0, x1, y1 = poly.bounds; poly = unary_union([poly]).intersection(shapely.MultiPolygon([rect(a + 1e-4, y0, min(a + step, x1) - 1e-4, y1) for a in np.arange(x0, x1, step)]))
    for g in shapely.get_parts(poly):
        if g.geom_type != 'Polygon' or g.area < 1e-3: continue
        R = [np.array(r.coords)[:-1] for r in (g.exterior, *g.interiors)]; F_ = np.vstack(R); t = ec.triangulate_float64(F_.astype(np.float64), np.cumsum([len(r) for r in R]).astype(np.uint32)).reshape(-1, 3).astype(np.int64); V.append(F_); T.append(t + k); k += len(F_)
    F_, T = np.vstack(V), np.vstack(T); P = v3(at + F_[:, :1] * u + F_[:, 1:] * v); n = np.tile(w, (len(P), 1))
    if on is not None:
        Q = P + w * 4e-3; t = np.zeros(len(Q))
        for _ in range(40): t += np.clip(on(Q - w * t[:, None], 1.0), -1e-3, 2e-3) * .9
        P = Q - w * t[:, None]; n = _grad(on, P)
    p.add(M._outward(P + n * lift * MM, n, T), mat, keep); return p


def bend(poly, R):
    """Düz yazıyı R yarıçaplı yaya oturtur (merkez aşağıda; eksi R'de yukarıda)."""
    return shapely.transform(poly.segmentize(1.2), lambda c: np.column_stack([(R + c[:, 1]) * np.sin(c[:, 0] / R), (R + c[:, 1]) * np.cos(c[:, 0] / R) - R]))


def text(p, font, s, h, at, u, v, mat='brakeL', on=None, track=.06, slant=0.0, far=None, lift=.1, step=None, arc=0.0, flip=False):
    """Küçük yazı: 0. düzeyde harfler, 1. düzeyde sadeleşmiş harfler; far verilirse 2. düzeyde her harfin yerinde o boyda bir kutucuk (düz şerit uzaktan yazı değil, yarık gibi durur).
    arc: yayın yarıçapı. flip: aynalanacak parça için ters yazı (JS aynalayınca doğru okunur)."""
    g = word(font, s, h, track, slant); g = bend(g, arc) if arc else g; g = shapely.affinity.scale(g, -1, 1, origin=(0, 0)) if flip else g; decal(p, g, at, u, v, mat, on, lift, L0, step=step); decal(p, g, at, u, v, mat, on, lift + .06, L1, h * .05, step)
    if far:
        B = [unary_union([q]).bounds for q in shapely.get_parts(g)]; B = [b for b in B if b[3] - b[1] > h * .6]  # harfin içindeki ada parçaları sayılmaz
        decal(p, shapely.MultiPolygon([rect(a + (c - a) * .13, (b + d) / 2 - (d - b) * far / 2, c - (c - a) * .13, (b + d) / 2 + (d - b) * far / 2) for a, b, c, d in B]), at, u, v, mat, on, lift + .7, L2)
