"""Kabartma: kadro parçasını yan görünüşünden kuran ağ üretici. Parça, yz çokgeninin her noktasında yarı eni belli bir levhadır; pahlar, cepler,
sırtlar ve göbekler bu yarı eni en küçük / en büyük ile keser. Kesişim çizgileri ağın kenarı olur: çizgiler jilet gibi, yüzler dümdüz kalır ve
dört ayrıntı düzeyi ayrı ayrı kurulur. Izgaradan örneklenen katılarda (sdf.py) aynı çizgi yumuşar, uzak düzeyde kaybolur."""
import numpy as np
import shapely
from . import bake, fast, mesh as M, sdf as S
from .hidroform import V, _val, smax

# düzey başına: yükseklik payı (m), normal payı (derece), en kısa ve en uzun kenar, çizgi sadeleştirmesi
TOL = [(.00014, 12, .0022, .026, .00008), (.0004, 25, .0052, .060, .0003), (.0010, 40, .0130, .150, .0007), (.0026, 65, .0300, .500, .0018)]
CODE = [9, 10, 11, 12]; bake.KEEP.update({9: (0, 0), 10: (1, 1), 11: (2, 2), 12: (3, 3)}); bake.FIXED.update(CODE)


class Relief:
    """poly: yan siluet, w: yarı en (sayı ya da (y, z) işlevi), edge: dış kenar yuvarlaması. Zincirleme kurulur: Relief(p, w).chamfer(d, c).boss(...)
    Her işlemin `to` değeri göründüğü son düzeydir: bir iki milimetrelik göbek ve cep telefonda seçilmez, üçgeni boşa gider."""
    L = 0  # kurulan düzey: iç içe kabartmalar (zırh gövdeyi izler) aynı düzeyi görsün diye sınıfta durur

    def __init__(self, poly, w, edge=.0018):
        self.outline, self.edge = poly, edge; self.D = fast.flat(poly, .001, .03); self.poly = poly.buffer(-edge, quad_segs=6); self.w, self.ops, self.cx, self.inn, self._l = w, [], None, None, {}

    # ---- işlemler: sırayla uygulanır
    def cut(self, g, *lines, to=3): self.ops.append((-1, g, lines, 0, to)); return self
    def add(self, g, *lines, to=3): self.ops.append((1, g, lines, 0, to)); return self
    def blend(self, g, k): """Yumuşak birleşme: k genişliğinde akan geçiş, çizgi bırakmaz."""; self.ops.append((1, g, (), k, 3)); return self
    def chamfer(self, d, c, to=3): """Kenarda c kadar incelen, d içeride yanağa kavuşan pah."""; return self.cut(lambda y, z: _val(self.w, y, z) - _val(c, y, z) * (1 + self.D(y, z) / _val(d, y, z)), to=to)
    def ridge(self, p, q, a, b=None, drop=0.0):
        """p-q çizgisinden üste a, alta b eğimiyle inen yanak: boydan boya tek sırt."""
        p, q = V(*p), V(*q); u = M.unit(q - p); b = a if b is None else b
        def g(y, z): n = (y - p[0]) * u[1] - (z - p[1]) * u[0]; return _val(self.w, y, z) + drop - np.where(n > 0, n * _val(a, y, z), -n * _val(b, y, z))
        return self.cut(g, shapely.LineString([p, q]))
    def boss(self, c, r, h, slope=3.0, to=1):
        """Dövme göbek: r yarıçapında yarı eni h, yanları eğimli."""
        return self.add(lambda y, z: h - np.maximum(np.hypot(y - c[0], z - c[1]) - r, 0) * slope, shapely.Point(*c).buffer(r, quad_segs=20).exterior, to=to)
    def dip(self, c, r, h, slope=3.0, to=1):
        """Göbek yuvası: r içinde yarı en h'yi aşmaz (komşu kolun gireceği boşluk)."""
        return self.cut(lambda y, z: h + np.maximum(np.hypot(y - c[0], z - c[1]) - r, 0) * slope, shapely.Point(*c).buffer(r, quad_segs=20).exterior, to=to)
    def pocket(self, poly, depth, slope=1.6, to=1):
        """Freze cebi: çokgenin içi depth kadar iner, kenarı eğimli."""
        D = fast.flat(poly, .0006, .012); return self.cut(lambda y, z: _val(self.w, y, z) - depth + np.maximum(D(y, z), 0) * slope + (D(y, z) > .010), poly.exterior, to=to)
    def tube(self, p, q, r, k=.008, r1=None):
        """Ekseni düzlemde duran boru (kafa, sele): gövdeye k geçişiyle kaynar. r1: q ucundaki yarıçap."""
        p, q = V(*p), V(*q); L = np.linalg.norm(q - p); u = (q - p) / L; r1 = r if r1 is None else r1
        def g(y, z): d = np.abs((y - p[0]) * u[1] - (z - p[1]) * u[0]); t = np.clip(((y - p[0]) * u[0] + (z - p[1]) * u[1]) / L, 0, 1); R = r + (r1 - r) * t; return np.where(d < R, np.sqrt(np.maximum(R * R - d * d, 0)), (R - d) * 3)
        return self.blend(g, k)

    def half(self, y, z, n=None):
        x = np.broadcast_to(np.asarray(_val(self.w, y, z), float), np.shape(y)).copy()
        for s, g, _, k, to in self.ops[:n]:
            if to < Relief.L: continue
            x = np.minimum(x, g(y, z)) if s < 0 else smax(x, g(y, z), k) if k else np.maximum(x, g(y, z))
        return x

    def sdf(self, side=1):
        """Yaklaşık uzaklık alanı: dikiş, kabuk ve boşluk ölçümü için."""
        inn = self.inn or self; y0, z0, y1, z1 = self.outline.bounds; g = [q.ravel() for q in np.meshgrid(np.linspace(y0, y1, 40), np.linspace(z0, z1, 40))]; m = np.max(self.half(*g)); c = _val(self.cx, *g) if self.cx is not None else np.zeros(1)
        def fn(p): x, y, z = p[:, 0] * side - (0 if self.cx is None else _val(self.cx, p[:, 1], p[:, 2])), p[:, 1], p[:, 2]; return np.maximum(np.where(x > 0, x - self.half(y, z), -x - inn.half(y, z)), self.D(y, z))
        a, b = np.min(c) - m, np.max(c) + m; return S.S(fn, [min(a * side, b * side), y0, z0], [max(a * side, b * side), y1, z1])

    def surf(self, y, z, side=1):
        """Dış yüzün (y, z)'deki noktası ve normali. side: +1 sol, -1 sağ yan."""
        f = lambda a, c: float(self.half(V(a), V(c))[0] + (0 if self.cx is None else np.ravel(_val(self.cx, V(a), V(c)))[0])); e = 4e-4
        return V(f(y, z), y, z) * [side, 1, 1], M.unit(V(1, (f(y - e, z) - f(y + e, z)) / (2 * e), (f(y, z - e) - f(y, z + e)) / (2 * e))) * [side, 1, 1]

    def lines(self, tol, h=.001):
        """Yüzeyin kırıldığı, son yüzeyde görünen çizgiler."""
        from skimage.measure import find_contours
        if (out := self._l.get(Relief.L)) is None:
            y0, z0, y1, z1 = self.poly.bounds; ny, nz = int((y1 - y0) / h) + 5, int((z1 - z0) / h) + 5; Y, Z = np.meshgrid(y0 + (np.arange(ny) - 2) * h, z0 + (np.arange(nz) - 2) * h, indexing='ij'); a, b = Y.ravel(), Z.ravel(); out = self._l[Relief.L] = []
            for i, (_, g, own, k, to) in enumerate(self.ops):
                if k or to < Relief.L: continue
                raw = [np.stack([y0 + (c[:, 0] - 2) * h, z0 + (c[:, 1] - 2) * h], 1) for c in find_contours((self.half(a, b, i) - g(a, b)).reshape(ny, nz), 0.0)] + [np.array(shapely.segmentize(L, .001).coords) for L in own]
                for c in raw:
                    on = np.abs(self.half(*c.T) - g(*c.T)) < 6e-5
                    if len(on) > 2: on[1:-1] |= on[:-2] & on[2:]
                    out += [c[r] for r in np.split(np.arange(len(c)), np.nonzero(np.diff(on))[0] + 1) if on[r[0]] and len(r) > 3]
        return [shapely.LineString(c).simplify(tol) for c in out]

    # ---- ağ
    def at(self, cx, inner=None): """Orta düzlemi cx(y, z) olan kol; inner: iç yüzün kabartması."""; self.cx, self.inn = cx, inner; return self

    def mesh(self, L=0, q=1.0):
        """Bir düzeyin kapalı ağı. q: payların çarpanı (lastik gibi ince çizgisi seçilmeyen parçalar daha kaba kurulur)."""
        Relief.L = L; tol, ang, lmin, lmax, fine = (q * v for v in TOL[L]); inn = self.inn or self; c = self.cx; A = (lambda y, z: self.half(y, z)) if c is None else lambda y, z: _val(c, y, z) + self.half(y, z); B = (lambda y, z: -self.half(y, z)) if c is None else lambda y, z: _val(c, y, z) - inn.half(y, z)
        flat = L == 3; P, T, rings = _plan(self.outline if flat else self.poly, self.lines(fine) + (inn.lines(fine) if self.inn else []), [A] if c is None else [A, B], tol, ang, lmin, lmax, fine); out, edge = [], {}
        for f, e in ((A, 1), (B, -1)): v, n, t, edge[e] = _lift(P, T, f, e, max(.00045, 2.5 * fine)); out.append((v, n, t))
        # kenar: iki yüzün çevresinden dış çizgiye dönen dar şerit ve aradaki düz sırt
        for R in rings:
            C = P[R]; k = len(R); i = np.arange(k); j = (i + 1) % k; d0, d1 = M.unit(C - C[i - 1]), M.unit(C[j] - C); m = M.unit(np.stack([d0[:, 1] + d1[:, 1], -d0[:, 0] - d1[:, 0]], 1)); m = -m if self.D(*(C + m * 3e-4).T).mean() < self.D(*C.T).mean() else m
            if flat: a, b, n = A(*C.T), B(*C.T), np.column_stack([np.zeros(k), m]); out.append(M._outward(np.vstack([np.column_stack([a, C]), np.column_stack([b, C])]), np.vstack([n, n]), np.vstack([np.stack([i, k + i, k + j], 1), np.stack([i, k + j, j], 1)]))); continue  # en uzak düzey: yuvarlatma şeridi yok
            O = C + m * self.edge / np.sqrt(np.maximum((1 + (d0 * d1).sum(1)) / 2, .3))[:, None]; N3 = np.column_stack([np.zeros(k), m]); a, b = A(*C.T), B(*C.T); r = np.minimum(self.edge * .8, (a - b) * .45)
            V_ = np.vstack([np.column_stack([x, q]) for x, q in ((a, C), (a - r, O), (b, C), (b + r, O))]); N_ = np.vstack([edge[1][R], N3, edge[-1][R], N3])
            out.append(M._outward(V_, N_, np.vstack([np.vstack([np.stack([p + i, q + i, q + j], 1), np.stack([p + i, q + j, p + j], 1)]) for p, q in ((0, k), (k, 3 * k), (3 * k, 2 * k))])))
        Relief.L = 0; return M.join(*out)

    def put(self, p, mat, both=False, levels=(0, 1, 2, 3), q=1.0):
        """Dört ayrıntı düzeyini parçaya ekler. both: sağ kolu da ekler."""
        for L in levels: (p.both if both else p.add)(self.mesh(L, q), mat, CODE[L])
        return self


def _plan(poly, lines, fs, tol, ang, lmin, lmax, fine):
    """Çokgeni çizgilerle bölerek üçgenler; yüksekliği ya da normali tutmayan kenarı böler. -> noktalar, üçgenler, sınır halkaları (sıralı)"""
    from scipy.spatial import cKDTree
    poly = poly.simplify(fine); shapely.prepare(poly); inn = poly.buffer(-.0004); cut = [q for L in lines for q in shapely.get_parts(L.intersection(inn)) if q.geom_type == 'LineString' and q.length > lmin]
    net = shapely.unary_union([poly.boundary] + cut); net = shapely.set_precision(net, 5e-5); idx, P, seg = {}, [], []
    def vert(p):
        k = (round(p[0] * 2e4), round(p[1] * 2e4))
        if k not in idx: idx[k] = len(P); P.append(np.asarray(p, float))
        return idx[k]
    for g in shapely.get_parts(net):
        c = np.array(g.coords)
        for a, b in zip(c, c[1:]):
            border = poly.boundary.distance(shapely.Point(*(a + b) / 2)) < 1.2e-4; n = max(int(np.ceil(np.linalg.norm(b - a) / lmax)), 1); q = [vert(a + (b - a) * t) for t in np.linspace(0, 1, n + 1)]; seg += [(u, w, border) for u, w in zip(q, q[1:]) if u != w]
    seg = np.array(sorted({(min(a, b), max(a, b), c) for a, b, c in seg}), int); P = np.array(P); y0, z0, y1, z1 = poly.bounds; g = np.stack(np.meshgrid(np.arange(y0, y1, lmax), np.arange(z0, z1, lmax), indexing='ij'), -1).reshape(-1, 2)
    F = g[shapely.contains(poly, shapely.points(g)) & (shapely.distance(net, shapely.points(g)) > lmax * .45)]; cosm = np.cos(np.radians(ang)); near = max(.00045, 2.5 * fine); key = lambda e: e[:, 0] * 10000000 + e[:, 1]
    def halve(P, seg, k): n = len(P) + np.arange(k.sum()); s = seg[k]; out = np.vstack([seg[~k], np.column_stack([s[:, 0], n, s[:, 2]]), np.column_stack([s[:, 1], n, s[:, 2]])]); out[:, :2].sort(1); return np.vstack([P, (P[s[:, 0]] + P[s[:, 1]]) / 2]), out
    for it in range(12):
        T = _cdt(Q := np.vstack([P, F]), seg); T = T[shapely.contains(poly, shapely.points(Q[T].mean(1)))]; a, b = Q[T[:, 1]] - Q[T[:, 0]], Q[T[:, 2]] - Q[T[:, 0]]; T = T[np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]) > 1e-10]
        if it == 11: break
        bad = []
        for f in fs:
            N = _corner(Q, T, f, 1, near); x = f(*Q.T)
            for i, j in ((0, 1), (1, 2), (2, 0)):
                u, w = T[:, i], T[:, j]; m = (Q[u] + Q[w]) / 2; L = np.linalg.norm(Q[u] - Q[w], axis=1); k = (L > lmin) & ((np.abs(f(*m.T) - (x[u] + x[w]) / 2) * (N[:, i, 0] + N[:, j, 0]) / 2 > tol) | ((N[:, i] * N[:, j]).sum(1) < cosm)); bad.append(np.sort(np.stack([u[k], w[k]], 1), 1))
        bad = np.unique(np.vstack(bad), axis=0)
        if not len(bad): break
        free = bad[~np.isin(key(bad), key(seg))]; new = (Q[free[:, 0]] + Q[free[:, 1]]) / 2; P, seg = halve(P, seg, np.isin(key(seg), key(bad)))
        if len(new): new = new[np.unique(np.round(new / (lmin * .7)).astype(int), axis=0, return_index=True)[1]]; F = np.vstack([F, new[(cKDTree(np.vstack([P, F])).query(new)[0] > lmin * .4) & (shapely.distance(net, shapely.points(new)) > lmin * .15)]])
    P = Q
    link, rings = {}, []
    for a, b, c in seg:
        if c: link.setdefault(a, []).append(b); link.setdefault(b, []).append(a)
    while link:
        s = next(iter(link)); r, prev, cur = [s], None, s
        while True:
            nx = [q for q in link.pop(cur, []) if q != prev and (q in link or q == s and len(r) > 2)]
            if not nx or nx[0] == s: break
            prev, cur = cur, nx[0]; r.append(cur)
        if len(r) > 2: rings.append(np.array(r))
    return P, T, rings


def _cdt(P, seg):
    """Kısıtlı Delaunay: verilen parçalar üçgen kenarı olarak kalır; eksik parça, onu kesen köşegenler çevrilerek geri getirilir. İnce şeritler bölünmez."""
    from scipy.spatial import Delaunay
    T = [list(map(int, t)) for t in Delaunay(P).simplices]; Q = [(float(a), float(b)) for a, b in P]; E = {}; ed = lambda a, b: (a, b) if a < b else (b, a)
    def o(a, b, c): (ay, az), (by, bz), (cy, cz) = Q[a], Q[b], Q[c]; return (by - ay) * (cz - az) - (bz - az) * (cy - ay)
    def cross(a, b, p, q): return len({a, b, p, q}) == 4 and o(a, b, p) * o(a, b, q) < 0 and o(p, q, a) * o(p, q, b) < 0
    def link(i, t, on):
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): (E.setdefault(ed(a, b), set()).add if on else E[ed(a, b)].discard)(i)
    for i, t in enumerate(T): link(i, t, True)
    def flip(p, q):
        """p-q köşegenini çevirir; dörtgen dışbükey değilse None."""
        two = tuple(E[ed(p, q)])
        if len(two) != 2: return None
        r, s = (next(v for v in T[i] if v != p and v != q) for i in two)
        if not cross(r, s, p, q): return None
        for i, t in zip(two, ([r, s, p], [r, s, q])): link(i, T[i], False); T[i] = t; link(i, t, True)
        del E[ed(p, q)]; return ed(r, s)
    keep = {ed(int(a), int(b)) for a, b in seg[:, :2]}
    for a, b in keep:
        if E.get((a, b)): continue
        K = np.array([e for e, v in E.items() if v]); A, B = P[a], P[b]; d = B - A; s0, s1 = ((P[K[:, i], 0] - A[0]) * d[1] - (P[K[:, i], 1] - A[1]) * d[0] for i in (0, 1)); e = P[K[:, 1]] - P[K[:, 0]]; t0, t1 = ((C[0] - P[K[:, 0], 0]) * e[:, 1] - (C[1] - P[K[:, 0], 1]) * e[:, 0] for C in (A, B))
        cut = [tuple(map(int, k)) for k in K[(s0 * s1 < 0) & (t0 * t1 < 0)] if a not in k and b not in k]; n = 0
        while cut and n < 4000:
            n += 1; k = cut.pop(0); new = flip(*k)
            if new is None: cut.append(k)
            elif new != (a, b) and cross(a, b, *new): cut.append(new)
    # bozulan üçgenler: çizgi olmayan köşegenler en geniş açıya göre yeniden seçilir
    for _ in range(6):
        n = 0
        for (p, q), two in list(E.items()):
            if len(two) != 2 or (p, q) in keep or E.get((p, q)) is not two: continue
            r, s = (next(v for v in T[i] if v != p and v != q) for i in two); u = lambda c: ((Q[p][0] - Q[c][0]) * (Q[q][0] - Q[c][0]) + (Q[p][1] - Q[c][1]) * (Q[q][1] - Q[c][1])) / max(abs(o(c, p, q)), 1e-15)
            if u(r) + u(s) < -1e-6 and flip(p, q): n += 1
        if not n: break
    return np.array(T, np.int64)


def _corner(P, T, f, side, near=.00045):
    """Üçgen köşelerinin yüzey normalleri: her köşe kendi üçgeninin içinden okunur, çizginin iki yanı karışmaz."""
    c = P[T].mean(1); out = np.empty((len(T), 3, 3)); e = 1.0e-4
    for k in range(3): p = P[T[:, k]]; d = c - p; L = np.maximum(np.linalg.norm(d, axis=1), 1e-9); y, z = (p + d * np.minimum(near / L, .6)[:, None]).T; gy, gz = (f(y + e, z) - f(y - e, z)) / (2 * e), (f(y, z + e) - f(y, z - e)) / (2 * e); out[:, k] = M.unit(np.column_stack([np.ones(len(y)), -gy, -gz])) * side
    return out


def _lift(P, T, f, side, inner, near=6):
    """Düzlem ağını x = f(y, z) yüzeyine kaldırır; normali ayrışan köşe çoğalır. -> köşeler, normaller, üçgenler, nokta başına ortalama normal"""
    N = _corner(P, T, f, side, inner); x = f(*P.T); vid = T.ravel(); g = N.reshape(-1, 3); order = np.argsort(vid, kind='stable'); lim = np.cos(np.radians(near)); src, nor, tri, mean = [], [], np.empty(len(vid), int), np.zeros((len(P), 3))
    for grp in np.split(order, np.nonzero(np.diff(vid[order]))[0] + 1):
        left = grp; mean[vid[grp[0]]] = g[grp].sum(0)
        while len(left): k = g[left] @ g[left[0]] > lim; same = left[k]; left = left[~k]; tri[same] = len(src); src.append(vid[same[0]]); nor.append(g[same].sum(0))
    src = np.array(src); v, n, t = M._outward(np.column_stack([x[src], P[src]]), M.unit(np.array(nor)), tri.reshape(-1, 3)); return v, n, t, M.unit(mean)
