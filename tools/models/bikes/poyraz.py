"""Poyraz Enduro: ince hidroform alüminyum kadro, 170/160 mm, mullet, Horst mafsallı arka üçgen.
Kimliği: keskin sırt çizgili ince borular, amortisörü altına alan alçak üst boru, dik ve düz sele borusu, önünde pencereli
mafsal yuvası, tek parça kafes salıncak, lastiğin üstünde Y biçimli dövme üst kol çatalı.
Dosyanın ilk yarısındaki yardımcılar (Hydro, scoop, drops, clamp ...) başka kadrolarda da kullanılır (bkz. taklaci.py)."""
import numpy as np
import shapely
from jf import bake, sdf as S, mesh as M, frame as F
from jf.frame import X

ID = 'poyraz'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6
L = o.head; HALF = .0415; HR0, HR1 = .0283, .0245; V = lambda *q: np.array(q, float)
polar = lambda c, a, r: c + V(0, np.sin(a), np.cos(a)) * r  # yz düzleminde c'den a açısında (+z'den +y'ye) r uzaktaki nokta


# ---------------------------------------------------------------- yardımcılar: katılar
def solid(f, h=.0015, half=False, err=.00032):
    """Katıyı ağa çevirip 0.3 mm payla ön sadeleştirir: gözle seçilmez, vitrin düzeyini ve paket boyunu yarıya indirir."""
    v, n, t = M.solid(f, h, half); r = bake.simplify(v, n, t, err, .0018); u, i = np.unique(r, return_inverse=True)
    return v[u], n[u], i.reshape(-1, 3)


class Hydro(S.Tube):
    """Hidroform boru: kesiti düzlemlerle kurulur (keskin çizgiler), `crisp` 0'a indikçe kaynak ucundaki yuvarlağa döner.
    planes: [(açı°, u, v)]: normali kesitte bu açıda duran ve (u*W, v*H) noktasından geçen yüz; 90° = +Y yönü. u, v sayı ya da profil."""

    def __init__(self, points, w, h, planes, crisp=1.0, r=.0012, e=2.2, n=96, flat=True):
        super().__init__(points, w, h, e, n, flat); self.crisp, self.r, self.pl = S.spread(crisp, n), S.spread(r, n), []
        for a, u, v in planes:
            c, s = np.cos(np.radians(a)), np.sin(np.radians(a)); self.pl.append((c, s, S.spread(u, n) * self.W * c + S.spread(v, n) * self.H * s))
        self.fn = self._fn

    def _uv(self, q):
        """Noktanın yol üzerindeki sırası (kesirli) ve kesit düzlemindeki yeri."""
        C, n = self.C, self.n; A, D = C[:-1], np.diff(C, axis=0); L2 = (D * D).sum(1)
        j = ((q[:, None, :] - C[None, ::4, :]) ** 2).sum(2).argmin(1) * 4; best, bi, bt = np.full(len(q), 1e9), np.zeros(len(q), int), np.zeros(len(q))
        for k in range(-4, 4):
            i = np.clip(j + k, 0, n - 2); r = q - A[i]; t = np.clip((r * D[i]).sum(1) / L2[i], 0, 1); d = ((r - t[:, None] * D[i]) ** 2).sum(1)
            m = d < best; best[m] = d[m]; bi[m] = i[m]; bt[m] = t[m]
        k = bt[:, None]; r = q - A[bi] - k * D[bi]; x = self.X[bi] * (1 - k) + self.X[bi + 1] * k; y = self.Y[bi] * (1 - k) + self.Y[bi + 1] * k
        return bi, bt, (r * x).sum(1), (r * y).sum(1)

    def _fn(self, p):
        out = np.empty(len(p)); C, T = self.C, self.T
        for s in range(0, len(p), 200000):
            q = p[s:s + 200000]; i, t, u, v = self._uv(q); mix = lambda a: a[i] * (1 - t) + a[i + 1] * t; c, r, d = mix(self.crisp), mix(self.r), None; u = np.abs(u)
            for ca, sa, off in self.pl:
                f = u * ca + v * sa - mix(off)
                if d is None: d = f; continue
                g = np.maximum(r - np.abs(d - f), 0) / r; d = np.maximum(d, f) + g * g * g * r / 6
            m = c < .999
            if m.any():  # yuvarlak uç: üstel elips kesit
                w, h, e = mix(self.W)[m], mix(self.H)[m], mix(self.E)[m]; a, b_ = u[m] / w + 1e-9, np.abs(v[m]) / h + 1e-9; g = (a ** e + b_ ** e) ** (1 / e)
                k = np.hypot((a / g) ** (e - 1) / w, (b_ / g) ** (e - 1) / h); f = np.maximum((g - 1) / np.maximum(k, 1e-6), -np.minimum(w, h))
                d[m] = f * (1 - c[m]) + d[m] * c[m]
            out[s:s + 200000] = np.maximum(d, np.maximum(-((q - C[0]) @ T[0]), (q - C[-1]) @ T[-1]))
        return out

    def surf(self, t, ang, off=0.0):
        c, _, x, y, _, _ = self.at(t); i = min(int(t * (self.n - 1)), self.n - 1); p = super().surf(t, ang); cs, sn = np.cos(ang), np.sin(ang)
        g = min(f[i] / max(abs(cs) * ca + sn * sa, 1e-6) for ca, sa, f in self.pl if abs(cs) * ca + sn * sa > 1e-3)
        return c + (x * cs + y * sn) * (g * self.crisp[i] + np.linalg.norm(p - c) * (1 - self.crisp[i]) + off)


def place(f, R, c):
    """Yerel eksende kurulan katıyı yerine koyar. R satırları yerel eksenlerin araç çerçevesindeki yönleri."""
    R, c = np.asarray(R, float), np.asarray(c, float)
    q = np.array([[i, j, k] for i in (f.lo[0], f.hi[0]) for j in (f.lo[1], f.hi[1]) for k in (f.lo[2], f.hi[2])]) @ R + c
    return S.S(lambda p: f.fn((p - c) @ R.T), q.min(0), q.max(0))


def leaf(poly, cx, hw, x0, x1, r=.0012):
    """Kalınlığı ve ekseni yere göre değişen levha (dövme dropout). cx(y, z): orta düzlem, hw(y, z): yarı kalınlık."""
    shapely.prepare(poly); B = poly.boundary; y0, z0, y1, z1 = poly.bounds

    def fn(p):
        y, z = p[:, 1], p[:, 2]; q = shapely.points(y, z); d = shapely.distance(B, q); d = np.where(shapely.contains(poly, q), -d, d) + r
        e = np.abs(p[:, 0] - cx(y, z)) - hw(y, z) + r; return np.minimum(np.maximum(d, e), 0) + np.hypot(np.maximum(d, 0), np.maximum(e, 0)) - r
    return S.S(fn, [x0, y0, z0], [x1, y1, z1])


def guard(tube, t0, t1, a0, a1, off=.0022, rib=0.0, n=0, vee=0.0):
    """Hydro boruya oturan kalıp lastik: a0..a1 (derece) kesitinde, uçları V biçimli (vee), isteğe bağlı n enine kaburga (rib yüksekliği)."""
    A0, A1 = np.radians(a0), np.radians(a1); mid, half = (A0 + A1) / 2, (A1 - A0) / 2; C, m = tube.C, tube.n; L = np.linalg.norm(np.diff(C, axis=0), axis=1).sum()

    def fn(p):
        out = np.empty(len(p))
        for s in range(0, len(p), 100000):
            q = p[s:s + 100000]; i, t, u, v = tube._uv(q); x = (i + t) / (m - 1); ex = np.maximum(-((q - C[0]) @ tube.T[0]), (q - C[-1]) @ tube.T[-1])
            da = np.abs((np.arctan2(v, u) - mid + np.pi) % (2 * np.pi) - np.pi); k = np.clip((x - t0) / (t1 - t0), 0, 1); o_ = off
            if n:
                w = np.abs((k * n) % 1 - .5) * 2; wall = np.clip((w - .42) * 5, 0, 1) * np.clip((half * .93 - da) * 8, 0, 1)
                o_ = off + rib * wall * (k > .5 / n) * (k < 1 - .5 / n)
            d = np.abs(tube.fn(q) - o_ * .45) - o_ * .55; g = np.maximum(t0 + vee * da / half - x, x - t1 + vee * da / half) * L; r = off * .55
            a, c = np.maximum(np.maximum((da - half) * np.maximum(np.hypot(u, v), 1e-4), g), ex) + r, d + r
            out[s:s + 100000] = np.minimum(np.maximum(a, c), 0) + np.hypot(np.maximum(a, 0), np.maximum(c, 0)) - r
        return out
    return S.S(fn, tube.lo - off - rib, tube.hi + off + rib)


# ---------------------------------------------------------------- yardımcılar: yz çokgenleri
def scoop(poly, p, q, rp, rq, sag, side):
    """p-q kenarını büyük bir yayla sag kadar içbükeyleştirir (frezelenmiş kol görünüşü). side: kenarın +y'ye göre yanı."""
    a, c = np.asarray(p)[1:], np.asarray(q)[1:]; d = M.unit(c - a); n = V(d[1], -d[0]) * side; a, c = a + n * rp, c + n * rq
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


# ---------------------------------------------------------------- yardımcılar: dikiş, kelepçe, arma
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
    """A ve B borularının birleşim yerindeki köşe dikişi (M.weld'in yarı üçgenli karşılığı); yalnız vitrinde."""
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
    a = np.arange(64) / 64 * 2 * np.pi; rr = np.where((np.arange(64) % 4) < 2, r, r - .0011); poly = np.stack([np.cos(a), np.sin(a)], 1) * rr[:, None]
    for e in (1, -1):
        c = X(o.bb, e * half); p.add(M.plate(poly, 0, w, bevel=.0007, R=np.diag([e, 1, 1]), o=c, crease=50), 'ano', 1)
        p.add(M.rod(c, X(c, e * (half + w)), r - .0003, seg=20), 'ano', 4)
        p.add(M.lathe([(r * .78, w - .0004), (r * .78, w + .0012), (r * .74, w + .0016), (.0125, w + .0016)], c, (e, 0, 0), 28), 'dark', 3)


def races(p, c, x0, x1, ro):
    """Mafsal yatağının iki yanda ince çizgi gibi görünen çelik yüzü (F.bearing'in az üçgenli karşılığı)."""
    for e in (1, -1): p.add(M.lathe([(ro, x0), (ro, x1 - .0003), (ro - .0003, x1), (ro * .55, x1)], c, (e, 0, 0), 28), 'steel', 1)


def boss_bolt(p, tube, t, ang, r=.0052, mat='steel'):
    """Matara / alet yuvası: boruya preslenmiş yüksük ve bombe başlı cıvata."""
    c = tube.surf(t, np.radians(ang)); n = M.unit(S.grad(tube, c[None])[0]); p.add(M.rod(c - n * .001, c + n * .0011, r, seg=20, chamfer=.0005), 'ano', 2)
    p.add(M.bolt(c + n * .0010, n, r * .78, h=.0021, kind='dome', seg=16), mat, 2)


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


# ---------------------------------------------------------------- borular
st = lambda y: b(y, .0250 - .2333 * y); SDIR = M.unit(V(0, 1, -.2333))  # dümdüz sele borusunun ekseni (77 derece): teleskopik boru sonuna kadar girer
_c, _e = h(.0335, -.092), b(.002, .004)
DT = Hydro([h(.0440), h(.0410, -.045), _c, _c + (_e - _c) * .16, _c + (_e - _c) * .5, _e],
           [(0, .046), (.10, .049), (.3, .0515), (.78, .0530), (.89, .0505), (.94, .0478), (1, .0460)], [(0, .050), (.12, .051), (.3, .046), (.8, .0425), (1, .0440)],
           [(9, 1, .12), (-13, 1, .12), (90, 0, 1), (-90, 0, -1), (56, .60, 1), (-54, .52, -1)],
           [(0, 0), (.07, .1), (.17, .85), (.25, 1), (.92, 1), (1, .6)], [(0, .004), (.25, .0012), (.9, .0012), (1, .003)], n=112)
TT = Hydro([h(L - .0215), h(L - .0245, -.050), b(.4665, .205), b(.4295, .092), b(.4130, 0), st(.4045)],
           [(0, .043), (.12, .0425), (.45, .0425), (.62, .040), (.85, .0350), (1, .0335)], [(0, .043), (.12, .039), (.4, .032), (.75, .0275), (1, .0270)],
           [(10, 1, -.25), (-16, 1, -.25), (90, 0, 1), (-90, 0, -1), (50, .62, 1), (-56, .50, -1)],
           [(0, 0), (.08, .1), (.2, .9), (.28, 1), (.9, 1), (1, .7)], [(0, .004), (.25, .0012), (.9, .0012), (1, .003)], n=112)
ST = Hydro([st(.036), st(.15), st(.30), st(.4500)], [(0, .049), (.2, .044), (.5, .0364), (.6, .0354), (.95, .0354), (.97, .0364), (1, .0364)],
           [(0, .036), (.25, .0335), (.5, .0354), (.95, .0354), (.97, .0364), (1, .0364)], [(0, 1, 0), (90, 0, 1), (-90, 0, -1), (48, .55, 1), (-48, .55, -1)],
           [(0, .9), (.3, 1), (.46, .5), (.56, 0), (1, 0)], [(0, .002), (.3, .0012), (1, .004)], e=2.0, n=128)
PORT = {'rear': (DT, .185, np.radians(-12)), 'gear': (DT, .185, np.radians(-168)), 'drop': (DT, .235, np.radians(-168))}  # hortumların kadroya girdiği yerler
SHIELD = [(-.0085, .0125), (.0085, .0165), (.0092, -.0050), (0, -.0175), (-.0092, -.0090)]  # eğik kesimli kalkan
PEAKS = [(-.0062, .0085), (.0062, .0114), (-.0062, -.0010)], [(.0064, .0070), (.0064, -.0040), (0, -.0132), (-.0062, -.0070), (-.0062, -.0046)]


def frame():
    """Ana kadro: borular, dövme alt düğüm, pencereli salıncak yuvası, üst borunun altındaki amortisör ayağı."""
    f = M.Part('frame'); HT, _ = F.head_tube(o, HR0, HR1, .0022); shell = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0240, round_=.0016)
    # alt düğüm: ana mil yuvası + orta göbek + iki borunun kökü tek dövme parça
    hub1 = S.cyl(X(P1, -.0262), X(P1, .0262), .0172, round_=.0012)
    knot = F.soften(shapely.union(F.hull2([(P1, .0160), (o.bb, .0205), (b(.040, .036), .014)]), F.hull2([(P1, .0160), (st(.080), .013), (b(.058, .048), .012)])), .014)
    # salıncak yuvası: sele borusundan öne çıkan, altta payandaya uzanan pencereli bıçak
    nose = F.soften(shapely.union(F.hull2([(P4, .0160), (st(.290), .0170)]), F.chain2([(P4, .0160), (b(.212, .0165), .0098), (st(.112), .015)])), .006)
    seat = S.union(S.slab(nose, -.0135, .0135, .0036), S.cyl(X(P4, -.0200), X(P4, .0200), .0162, round_=.0010), k=.0030)
    # amortisör ayağı: üst borunun altından öne yaslanan pencereli iki kulak
    tip = b(.4990, .2820); foot = scoop(F.soften(F.hull2([(P6, .0130), (b(.4530, .1880), .0060), (tip, .0040)]), .004), P6, tip, .0130, .004, .006, -1)
    slot = F.hull2([(P6 + V(0, -.004, -.002), .0150), (P6 + V(0, .024, -.012), .0110), (P6 + V(0, .040, .030), .0040), (P6 + V(0, -.004, .030), .0150)])
    slot = S.slab(slot, -.0151, .0151, .0020); hole = inset(foot, .0085, .0030, F.disc2(P6, .0225), shapely.LineString([q[1:] for q in TT.C]).buffer(.0195))
    ears = S.cut(S.slab(foot, -.0210, .0210, .0016), slot, S.slab(hole, -.03, .03), k=.0008)
    low = S.union(DT, ST, shell, hub1, S.slab(knot, -.0230, .0230, .0050), k=.010); top = S.union(S.union(HT, DT, TT, k=.008), S.union(ST, TT, k=.006))
    core = S.union(S.union(top, low, S.union(seat, ST, k=.0070), k=.003), ears, k=.0050)
    bores = [S.cyl(X(p, -.06), X(p, .06), r) for p, r in ((o.bb, .0195), (P1, .0098), (P4, .0088), (P6, .0050))] + [slot, S.cyl(X(P1, .0263), X(P1, .07), .0202)]
    bores += [S.cyl(st(.432), st(.47), .0157), S.cyl(h(-.02), h(L + .02), .0195)]; f.add(solid(S.cut(core, *bores, k=.0006), .0019, half=True), 'paint')
    for A, B in ((HT, DT), (HT, TT), (ST, TT)): fillet(f, A, B)
    f.add(bead(DT, .860), 'weld', 2); collars(f, o, HR0, HR1); F.headset(f, o, HR0, HR1, 'anoC'); cups(f, o, HALF); races(f, P4, .0198, .0205, .0142)
    # alt boru koruması, matara yuvaları, amortisör cıvatası, sele kelepçesi, arma
    f.add(solid(guard(DT, .70, .945, 30, 150, .0028, vee=.02), .0016), 'rubber')
    for t in (.735, .90): c = DT.surf(t, np.pi / 2, .0026); f.add(M.bolt(c, M.unit(S.grad(DT, c[None])[0]), .0046, h=.0016, kind='dome', seg=14), 'ano', 2)
    for t in (.50, .597): boss_bolt(f, DT, t, -90)
    for e in (1, -1): f.add(M.bolt(X(P6, e * .0208), (e, 0, 0), .0078, h=.0026, kind='dome', seg=16), 'steel', 3)
    clamp(f, st(.4440), st(.4555), .0182, .0040); badge(f, o, HT, .060, crisp(SHIELD, r=.001), crisp(*PEAKS))
    # zincir kılavuzu kulakları (ISCG): orta göbeğin sağ ağzında üç dil
    iscg = [polar(o.bb, a, .0280) for a in np.radians((-100, -25, 50))]; tabs = [F.hull2([(q, .0064), (o.bb + (q - o.bb) * .45, .0100)]) for q in iscg]
    holes = [S.cyl(X(q, -.05), X(q, -.02), r) for q, r in [(o.bb, .0225)] + [(q, .0027) for q in iscg]]
    f.add(solid(S.cut(S.union(*[S.slab(q, -.0366, -.0300, .0008) for q in tabs]), *holes), .0010), 'paint', 1)
    for t in PORT.values(): F.port(f, *t, 'rubber')
    return f


# ---------------------------------------------------------------- arka
_side = [(8, 1, -.2), (-10, 1, -.2), (90, 0, 1), (-90, 0, -1), (48, .50, 1), (-50, .45, -1)]  # kolların altı yüzlü kesiti
CS = Hydro([X(P1, .0342), b(.042, -.020, .0362), b(.033, -.050, .0405), b(.0225, -.085, .0444), b(.0095, -.150, .0502), b(-.0012, -.235, .0605),
            b(-.0082, -.322, .0724), b(-.0062, -.3665, .0774), X(P2, .0775)],
           [(0, .0130), (.13, .0136), (.25, .0126), (.42, .0145), (.62, .0150), (.80, .0135), (.90, .0104), (.955, .0074), (1, .0074)],
           [(0, .0265), (.10, .0325), (.25, .0335), (.42, .0275), (.62, .0245), (.85, .0225), (1, .0240)], _side, n=128)
_k = [*range(0, 128, 3), 127]; CSR = Hydro([X(p, -p[0]) for p in CS.C[[*range(0, 128, 4), 127]]], [(k / 127, 2 * CS.W[k]) for k in _k],
                                           [(k / 127, 2 * CS.H[k]) for k in _k], _side, n=128)  # sağ kol: lastik koruma ve kablo çıkışı için
EXIT = {'rear': (CS, .585, np.radians(-90)), 'gear': (CSR, .868, np.radians(-172))}  # hortumların arkada çıktığı yerler: solda üstte, sağda dış yüzde


def arm():
    """Alt kol: ana milde iki ağız, sele borusunun arkasında köprü, dişli ile lastik arasından geçen keskin kenarlı kollar, arkada tek dilli Horst ucu."""
    a = M.Part('arm'); eye1, eye2 = S.cyl(X(P1, .0272), X(P1, .0410), .0166, round_=.0012), S.cyl(X(P2, .0737), X(P2, .0813), .0135, round_=.0010)
    yoke = [(.051, -.036), (.0435, -.062), (.030, -.0705), (.0185, -.0695), (.0160, -.056), (.0205, -.036), (.032, -.031)]
    yoke = S.slab(F.soften(shapely.Polygon([b(*q)[1:] for q in yoke]), .006), -.0445, .0445, .004); pocket = S.box(b(.030, -.0510), (.0262, .040, .0112), None, .006)
    body = S.union(S.union(S.union(CS, eye1, k=.006), S.cut(yoke, pocket, k=.0020), k=.010), eye2, k=.004)
    body = S.cut(body, S.cyl(X(P1, 0), X(P1, .06), .0118), S.cyl(X(P2, .06), X(P2, .10), .0070), k=.0006); a.add(solid(body.mirror(), .0017, half=True), 'paint')
    a.both(bead(CS, .285, .0025, .0028), 'weld', 2); F.pivot_cap(a, P1, .0408, .0128, 'anoC'); races(a, P1, .0267, .0274, .0135)
    for t in EXIT.values(): F.port(a, *t, 'rubber', L=.0095, r=.0034)
    a.add(solid(guard(CSR, .31, .80, -178, -2, .0022, .0020, 11, .015), .0013), 'rubber', 1)  # yakında kaburgalı, uzakta düz lastik
    a.add(solid(guard(CSR, .31, .80, -178, -2, .0030, vee=.015), .0020), 'rubber', 4); return a


# üst kolun dropout ucu, yönü, ona dik (öne-aşağı) yön ve boyu
D0 = o.axR + V(0, .050, -.001); DS = M.unit(D0 - P3); NS = V(0, -DS[2], DS[1]); SLEN = np.linalg.norm(D0 - P3)
sp = lambda s, x, n=0.0: P3 + DS * s + NS * n + V(x, 0, 0)
SS = Hydro([sp(.050, .0432), sp(.080, .0468), sp(.150, .0555), sp(.240, .0680), sp(SLEN - .050, .0767)], [(0, .0112), (.2, .0118), (.7, .0122), (1, .0108)],
           [(0, .0200), (.25, .0205), (.7, .0205), (1, .0225)], [(8, 1, .2), (-10, 1, .2), (90, 0, 1), (-90, 0, -1), (48, .5, 1), (-50, .45, -1)], n=112)


def stay():
    """Üst parça: dövme Y çatal + üst kollar + dropout. Dingili, fren ayağını ve aktarıcı kulağını taşır."""
    s = M.Part('stay'); ax = o.axR; dr = lambda y, z: ax + V(0, y, z); barrel = S.cyl(X(P3, -.0238), X(P3, .0238), .0128, round_=.0010)
    # Y çatal: üst kol düzleminde çizilir, iki yüzü boşaltılır
    half = [(0, -.004), (.0225, -.004), (.0230, .0165), (.0300, .0270), (.0425, .0378), (.0490, .0500), (.0500, .0660),
            (.0385, .0660), (.0375, .0520), (.0310, .0400), (.0170, .0300), (0, .0275)]
    Y = fil([shapely.Polygon(half + [(-x, q) for x, q in half[::-1]])], .006, .0030); R = np.stack([NS, V(1, 0, 0), DS])
    dent = inset(Y.intersection(shapely.box(-.05, .0125, .05, .060)), .0042, .0020)
    yoke = S.cut(place(S.slab(Y, -.0100, .0100, .0022), R, P3), place(S.union(S.slab(dent, -.02, -.0080, .0008), S.slab(dent, .0080, .02, .0008)), R, P3), k=.0008)
    # dropout: üst koldan dingile ve Horst miline inen iki bacaklı dövme levha
    q1, q2, q3 = D0 - DS * .058, dr(.0545, .0060), dr(.0235, .0432)
    top = shapely.Polygon([sp(SLEN + k, 0, n)[1:] for k, n in ((-.068, .06), (-.068, -.06), (.2, -.06), (.2, .06))])
    edge = fil([F.hull2([(q1 - DS * .03, .0118), (q1 + DS * .012, .0116), (q2, .0108)]), F.hull2([(q2, .0108), (ax, .0195)]), F.hull2([(ax, .0180), (P2, .0136)]),
                F.chain2([(dr(-.004, .0375), .0105), (q3, .0062), (dr(.0690, .0300), .0085)])], .0060)
    edge = shapely.Polygon(edge.exterior).intersection(top).difference(F.hull2([(dr(.0140, .0225), .0040), (dr(.0135, .0320), .0038), (dr(.0580, .0215), .0052)]))
    w = F.lerp_z([(-.02, 0), (.030, 0), (.085, 1), (.12, 1)]); k = lambda y, z: w((y - ax[1]) * -DS[1] + (z - ax[2]) * -DS[2])
    drop = leaf(edge, lambda y, z: .0800 - .0033 * k(y, z), lambda y, z: .0038 + .0020 * k(y, z), .068, .086, .0014)
    drop = S.cut(drop, S.slab(F.hull2([(D0 - DS * .046, .0050), (D0 - DS * .010 + NS * .001, .0036)]), .0822, .09, .0005), k=.0006)
    axb = S.union(S.cyl(X(ax, .0780), X(ax, .0852), .0150, round_=.0012), S.cyl(X(ax, .0741), X(ax, .080), .0111, round_=.0005))
    cheek = S.slab(F.hull2([(P2, .0136), (P2 + V(0, .004, -.016), .0125)]), .0795, .0862, .0012)
    gap = S.slab(F.hull2([(P2, .0163), (P2 + V(0, -.002, .040), .0163)]), .055, .0818)
    body = S.union(S.union(S.union(yoke, barrel, k=.005), SS, k=.004), S.union(S.union(drop, axb, k=.0015), cheek, k=.003), k=.0012)
    cuts = [gap, S.cyl(X(ax, .06), X(ax, .10), .0062), S.cyl(X(P2, .06), X(P2, .10), .0055), S.cyl(X(P3, -.05), X(P3, .05), .0070)]
    s.add(solid(S.cut(body, *cuts, k=.0006).mirror(), .0012, half=True), 'paint'); [s.both(bead(SS, q, .0023, .0027), 'weld', 2) for q in (.055, .945)]
    # sol fren ayağı: iki kulak ve dropout'a bağlayan ince ağ
    c, u, t = post_ears(o, META['caliper']); x = c[0][0]
    ribs = fil([F.hull2([(c[0] - u * .0100, .0070), (dr(.0670, .0265), .0085)]), F.hull2([(c[1] - u * .0062, .0060), (dr(.0230, .0465), .0048)]),
                F.chain2([(c[1] - u * .0070, .0045), ((c[0] + c[1]) / 2 - u * .0170, .0042), (c[0] - u * .0120, .0055)])], .0050)
    ears = [S.cyl(q - u * k, q, .0078, round_=.0007) for q, k in zip(c, (.016, .0095))]
    s.add(solid(S.cut(S.union(S.slab(ribs, x - .0066, x + .0090, .0016), *ears, k=.003), *[S.cyl(q - u * .012, q + u * .01, .0031) for q in c], k=.0004), .0012), 'paint')
    # miller: Horst kapağı, dingil, iç somunlar
    F.pivot_cap(s, P2, .0860, .0100, 'anoC'); s.add(M.rod(X(ax, -.0855), X(ax, .0855), .0060, seg=16), 'steel')
    s.add(M.bolt(X(ax, .0850), (1, 0, 0), .0098, h=.0030, hexr=.0036, kind='dome'), 'ano')
    s.both(M.rod(X(P2, .0712), X(P2, .0735), .0088, seg=20, chamfer=.0006), 'ano', 1)
    # aktarıcı kulağı: sağ dropout'un altından çıkan değiştirilebilir dil; aktarıcı dış yüzüne (göbek + 9.4 mm) oturur
    H = dr(-.027, .010); s.add(M.plate(F.hull2([(dr(-.010, .003), .0112), (H, .0098)]).difference(F.disc2(H, .0045)), -(o.hub + .0094), -.0772, .0007), 'ano')
    s.add(M.ring(X(ax, -.0866), X(ax, -.0850), .0136, .0058, 32), 'ano', 1); s.add(M.bolt(X(ax, -.0862), (-1, 0, 0), .0092, h=.0016, hexr=.0036, kind='flat'), 'steel')
    return s


def rock():
    """Salıncak: üst kol çatalını, kadro milini ve amortisörü bağlayan tek parça CNC kafes."""
    r = M.Part('rock'); R3, R4, R5 = .0138, .0188, .0130; off = F.lerp_z([(P3[2] - .02, .0293), (P3[2] + .01, .0292), (P3[2] + .09, .0254), (P4[2] + .03, .0252)])
    out = scoop(F.hull2([(P3, R3), (P4, R4), (P5, R5)], 48), P3, P4, R3, R4, .0060, -1)
    out = F.soften(scoop(scoop(out, P4, P5, R4, R5, .0032, -1), P3, P5, R3, R5, .0095, 1), .004)
    win = F.hull2([(b(.3050, -.0020), .0060), (b(.3390, -.0220), .0050), (b(.3090, -.0890), .0052)]).intersection(out.buffer(-.0078))
    tail = F.hull2([(b(.3085, -.1060), .0068), (b(.3080, -.1440), .0066)])
    rim = S.slab(out.buffer(-.0032).difference(win.buffer(.0028)).buffer(-.0010).buffer(.0010), .0030, .02, .0006)  # dış yüzde kenar boyunca frezelenmiş kademe
    pads = S.union(*[S.cyl(X(p, -.0045), X(p, .0054), q, round_=.0008) for p, q in ((P3, .0134), (P4, .0183), (P5, .0124))])
    pl = S.union(S.cut(S.slab(out, -.0045, .0045, .0010), rim, S.slab(win, -.02, .02), S.slab(tail, .0008, .02, .0010), k=.0007), pads, k=.0008)
    pl = S.union(pl, S.cyl(X(P5, -.0101), X(P5, 0), .0105, round_=.0008), k=.002)
    pl = S.cut(pl, *[S.cyl(X(p, -.02), X(p, .02), q) for p, q in ((P3, .0070), (P4, .0100), (P5, .0050))], k=.0005)
    side = F.warp_x(pl, lambda y, z: off(z), pad=.045); web = S.slab(F.hull2([(b(.3120, .0145), .0048), (b(.3285, .0052), .0046)]), -.024, .024, .003)
    r.add(solid(S.union(side.mirror(), web, k=.007), .0012, half=True, err=.0002), 'link')
    F.pivot_cap(r, P4, .0304, .0130, 'anoC'); F.pivot_cap(r, P3, .0344, .0100, 'anoC'); r.add(M.rod(X(P5, -.0300), X(P5, .0300), .0049, seg=14), 'steel', 1)
    for e in (1, -1): r.add(M.bolt(X(P5, e * .0306), (e, 0, 0), .0072, kind='dome', seg=16), 'steel', 1)
    return r


PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock}
_v = lambda q: F.vec(q[0].surf(q[1], q[2])); _in = {'rear': [.75, -.1, .65], 'gear': [-.75, -.1, .65], 'drop': [-.75, -.1, .65]}
# ports: hortumun kadroya girdiği nokta ve dış yön; exit: arkada çıktığı kemik, nokta, yön; caliper: arka kaliperin dingile göre açısı;
# post: sele borusu ağzı; shock: amortisör gövdesinin bağlı olduğu uç ve haznenin yanı (+1: eksenin +z'ye dönük, yani alt yanı)
META = {'ports': {k: [_v(q), _in[k]] for k, q in PORT.items()},
        'exit': {'rear': ['arm', _v(EXIT['rear']), [0, .42, -.91]], 'gear': ['arm', _v(EXIT['gear']), [-.42, -.12, -.90]]},
        'caliper': .52, 'caliperBone': 'stay', 'post': {'r': .0154, 'top': F.vec(st(.4555)), 'dir': F.vec(SDIR)}, 'shock': {'body': 'P6', 'pig': 1}}
LOOK = {'paint': ('#1f8a83', .36, 0, 1), 'paintB': ('#f2c230', .4, 0, 1), 'weld': ('#1f8a83', .5, 0, .6), 'anoC': ('#f2c230', .32, .85, 0)}
VIEWS = lambda: F.side_views(o)
