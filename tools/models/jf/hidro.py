"""Hidroform hardtail takımı: düz yüzlü borular, takviye, dikiş, kablo ağzı, koruma lastiği, dropout ve kelepçe parçaları.
marti, yoruk, keci, cakal ve taklaci kadroları bunlarla kurulur."""
import numpy as np
import shapely
from scipy.spatial import cKDTree
from . import sdf as S, mesh as M, frame as F, bake
from .frame import X

HK = 1.0  # örnekleme çarpanı: taslak bakışta büyütülür, pakette hep 1


def kati(f, h, half=False):
    """SDF -> ağ; adımı taslak çarpanıyla büyütür."""
    return M.solid(f, h * HK, half=half)


def hafif(f, k=1.0):
    """Parçayı vitrin hatasının k katıyla önden sadeleştirir. BAKE ölçeği bütün düzeyleri birlikte inceltir; bu sayede vitrin bütçede kalırken
    `BAKE = {'scale': 0.8}` telefon düzeylerini daha ayrıntılı bırakır."""
    v, n, t, m, kp = f.arrays(); v, n, m, kp, t = bake.weld_verts(v, n, m, kp, t); e, w = bake.LEVELS[0]
    r = bake.simplify(v, n, t, e * k, w * k); u, inv = np.unique(r, return_inverse=True)
    g = M.Part(f.name); g.V, g.N, g.T, g.M, g.K, g.nv = [v[u]], [n[u]], [inv.reshape(-1, 3)], [m[u]], [kp[u]], len(u); return g


class Hidro(S.S):
    """Üst ve alt yarısı ayrı biçimlenen hidroform boru (yönler `Tube` ile aynı: önden arkaya giden boruda +Y alt yüzdür).

    w: genişlik. ust/alt: merkez çizgisinden üst ve alt yüze uzaklık. eu/ea: üst ve alt yarının köşe üssü.
    up: genişlik ekseni (verilmezse +x; yol x yönüne dönüyorsa gerekir). tap: + ise üst yüz geniş, alt yüz dar. kir: köşe kırma (1 baklava kesit ... 2 kırık
    yok): boru üstünde keskin ışık çizgisi bırakır.
    """

    def __init__(self, points, w, ust, alt=None, eu=2.4, ea=None, tap=0.0, kir=2.0, n=96, flat=True, up=None):
        C = S.curve(points, n); sp = lambda v: S.spread(v, n)
        W, A = sp(w) / 2, sp(ust); B = A if alt is None else sp(alt); EU = sp(eu); EA = EU if ea is None else sp(ea); TP, KR = sp(tap), sp(kir)
        T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
        Xa = np.tile(np.array([1.0, 0, 0]) if up is None else np.asarray(up, float), (n, 1))
        Xa -= (Xa * T).sum(1)[:, None] * T; Xa /= np.linalg.norm(Xa, axis=1)[:, None]; Ya = np.cross(T, Xa)
        self.C, self.T, self.X, self.Y, self.W, self.A, self.B, self.n = C, T, Xa, Ya, W, A, B, n; self.par = (W, A, B, EU, EA, TP, KR)
        P0, D = C[:-1], np.diff(C, axis=0); L2 = (D * D).sum(1); rm = max((W * (1 + np.abs(TP))).max(), A.max(), B.max())
        lo, hi = S._box_of(C, rm); agac = cKDTree(C); ara = rm + .034 + np.sqrt(L2.max())

        def fn(p):
            # eksenden uzak noktada kesit hesaplanmaz
            uz, j = agac.query(p, distance_upper_bound=ara); out = np.full(len(p), .034); yakin = np.where(np.isfinite(uz))[0]
            for s in range(0, len(yakin), 200000):
                sec = yakin[s:s + 200000]; q, js = p[sec], j[sec]; best = np.full(len(q), 1e9); bi = np.zeros(len(q), int); bt = np.zeros(len(q))
                for k in (-1, 0):
                    i = np.clip(js + k, 0, n - 2); r = q - P0[i]; t = np.clip((r * D[i]).sum(1) / L2[i], 0, 1); e2 = ((r - t[:, None] * D[i]) ** 2).sum(1)
                    m = e2 < best; best[m] = e2[m]; bi[m] = i[m]; bt[m] = t[m]
                k = bt[:, None]; x = Xa[bi] * (1 - k) + Xa[bi + 1] * k; y = Ya[bi] * (1 - k) + Ya[bi + 1] * k; r = q - P0[bi] - k * D[bi]
                d = self._kesit((r * x).sum(1), (r * y).sum(1), *[a[bi] * (1 - bt) + a[bi + 1] * bt for a in self.par])
                if flat: d = np.maximum(d, np.maximum(-((q - C[0]) @ T[0]), (q - C[-1]) @ T[-1]))
                else:
                    ax = (r * (T[bi] * (1 - k) + T[bi + 1] * k)).sum(1)
                    d = np.where(np.abs(ax) > 1e-5, np.hypot(np.maximum(d, 0), ax) + np.minimum(d, 0) * (np.abs(ax) < 1e-3), d)
                out[sec] = d
            return out
        super().__init__(fn, lo, hi)

    @staticmethod
    def _kesit(u, v, W, A, B, EU, EA, TP, KR):
        """Kesit düzleminde yaklaşık uzaklık."""
        alt = v > 0; H = np.where(alt, B, A); e = np.where(alt, EA, EU); q = np.clip(v / H, -1, 1); wv = W * (1 - TP * q)
        a, b = np.abs(u) / wv + 1e-9, np.abs(v) / H + 1e-9
        g = (a ** e + b ** e) ** (1 / e); ga, gb = (a / g) ** (e - 1), (b / g) ** (e - 1); du = ga / wv
        dv = np.where(alt, 1, -1) * gb / H + ga * a * TP / (H * (1 - TP * q))
        d = np.maximum((g - 1) / np.maximum(np.hypot(du, dv), 1e-6), -np.minimum(W, H))
        if np.min(KR) < 1.999: d = -S.smin(-d, -(a + b - KR) / np.hypot(1 / wv, 1 / H), 0.0028)
        return d

    def _ara(self, a, t): i = min(int(t * (self.n - 1)), self.n - 2); k = t * (self.n - 1) - i; return a[i] * (1 - k) + a[i + 1] * k

    def at(self, t): return tuple(self._ara(a, t) for a in (self.C, self.T, self.X, self.Y, self.W, self.B))

    def surf(self, t, ang, off=0.0):
        """Yüzey noktası (0 = sol, 90° = alt/arka, -90° = üst/ön); kesit merkezinden ışınla aranır."""
        par = [np.array([self._ara(a, t)]) for a in self.par]; cs, sn = np.cos(ang), np.sin(ang); lo, hi = 0.0, 0.08
        for _ in range(36):
            m = (lo + hi) / 2
            if self._kesit(np.array([m * cs]), np.array([m * sn]), *par)[0] < 0: lo = m
            else: hi = m
        return self._ara(self.C, t) + (self._ara(self.X, t) * cs + self._ara(self.Y, t) * sn) * (lo + off)


class Kesit(Hidro):
    """Çokgen kesitli hidroform boru: yanaklar düz, yanak boyunca kayan kırımlar keskin kalır (2025 kadrolarının ışık çizgisi).

    kesit: [(t, [(x, y), ...])] milimetre; sym ise üst orta noktadan (x=0) sağ yandan alt orta noktaya köşeler, değilse bütün çevre (üst kenar +x yönünde).
    Yönler `Hidro` ile aynı: önden arkaya giden boruda +y alt yüzdür. k: köşelerin yumuşaklığı (m); tek sayı ya da kenar başına liste.
    """

    def __init__(self, points, kesit, k=.006, n=120, flat=True, sym=True, up=None):
        ts = [t for t, _ in kesit]; V = np.array([q for _, q in kesit], float) / 1000; m = V.shape[1]
        P = np.stack([np.stack([S.spread(np.column_stack([ts, V[:, i, c]]), n) if len(ts) > 1 else np.full(n, V[0, i, c]) for c in (0, 1)], 1) for i in range(m)], 1)
        super().__init__(points, np.abs(P[..., 0]).max(1) * 2, np.maximum(-P[..., 1].min(1), 1e-4), np.maximum(P[..., 1].max(1), 1e-4), n=n, flat=flat, up=up)
        Q = P if sym else np.concatenate([P, P[:, :1]], 1); d = np.diff(Q, axis=1); N = np.stack([d[..., 1], -d[..., 0]], -1); N /= np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9)
        c = (N * Q[:, :-1]).sum(-1); self.sym, self.kk = sym, [k] * N.shape[1] if np.isscalar(k) else list(k); self.par = tuple(a for i in range(N.shape[1]) for a in (N[:, i, 0], N[:, i, 1], c[:, i]))

    def _kesit(self, u, v, *par):
        if self.sym: u = np.abs(u)
        d = None
        for i, k in enumerate(self.kk):
            e = par[3 * i] * u + par[3 * i + 1] * v - par[3 * i + 2]; d = e if d is None else -S.smin(-d, -e, k)
        return d


def boru(points, w, h_=None, e=2.0, n=140, flat=True, up=None):
    """`Hidro`nun bakışık hâli: w yanal, h_ dikey tam ölçü (verilmezse yuvarlak boru)."""
    yari = lambda v: v / 2 if np.isscalar(v) else [(t, q / 2) for t, q in v] if np.ndim(v) == 2 else [q / 2 for q in v]
    return Hidro(points, w, yari(w if h_ is None else h_), eu=e, n=n, flat=flat, up=up)


def bukum(P, R, n=120):
    """Düz parçalar ve R yarıçaplı yaylar: boru bükme makinesinden çıkmış gibi. R: tek sayı ya da iç köşe başına liste (m)."""
    P = [np.asarray(p, float) for p in P]; R = [R] * (len(P) - 2) if np.isscalar(R) else list(R); out = [P[0]]
    for i in range(1, len(P) - 1):
        a, b = P[i] - P[i - 1], P[i + 1] - P[i]; la, lb = np.linalg.norm(a), np.linalg.norm(b); a, b = a / la, b / lb; th = np.arccos(np.clip(a @ b, -1, 1))
        if th < 1e-3: continue
        t = min(R[i - 1] * np.tan(th / 2), la * 0.49, lb * 0.49); r = t / np.tan(th / 2); m = M.unit(b - a)
        c = P[i] + m * r / np.cos(th / 2); u = P[i] - a * t - c; w = a * r
        out += [c + u * np.cos(q) + w * np.sin(q) for q in np.linspace(0, th, 14)]
    out.append(P[-1]); C = np.array(out); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]); u = np.linspace(0, s[-1], n)
    return np.stack([np.interp(u, s, C[:, k]) for k in range(3)], 1)


def yumusat(poly, ic, dis=0.0):
    """İç köşeleri `ic`, dış köşeleri `dis` yarıçapıyla yuvarlar; ince kolları yemez."""
    q = poly.buffer(ic, quad_segs=10).buffer(-ic, quad_segs=10); return q.buffer(-dis, quad_segs=10).buffer(dis, quad_segs=10) if dis else q


def silu(tube, t0=0.0, t1=1.0, n=40):
    """Borunun yandan görünen izdüşümü (y, z çokgeni): takviye ve pencere çizerken boru kenarını izlemek için."""
    ts = np.linspace(t0, t1, n); return shapely.Polygon([tube.surf(t, -np.pi / 2)[1:] for t in ts] + [tube.surf(t, np.pi / 2)[1:] for t in ts[::-1]]).buffer(0)


def pencere(levha, borular, kenar, serit, r):
    """Takviye levhasının borulardan `serit`, serbest kenardan `kenar` kadar içeride kalan, köşeleri r yarıçaplı penceresi."""
    q = levha.buffer(-kenar)
    for t in borular: q = q.difference(t.buffer(serit))
    q = q.buffer(-r, quad_segs=12).buffer(r, quad_segs=12); return max(q.geoms, key=lambda g: g.area) if hasattr(q, 'geoms') else q


def boy(tube): return np.linalg.norm(np.diff(tube.C, axis=0), axis=1).sum()


def kafa(o, r0, r1, rm, c0=0.014, c1=0.012, k=0.004):
    """Kafa borusu: ince gövde, uçlarda yatağı taşıyan tornalanmış bilezikler. -> (kaynak için yalın boru, tam biçim)"""
    L = o.head; T = S.Tube([o.h(0), o.h(L * .5), o.h(L)], [(0, 2 * rm[0]), (.5, rm[0] + rm[-1]), (1, 2 * rm[-1])], n=40)
    return T, S.union(T, S.cyl(o.h(-.0004), o.h(c0), r0, round_=.0012), S.cyl(o.h(L - c1), o.h(L + .0004), r1, round_=.0012), k=k)


def kaynak(A, B, r=0.0028, pitch=0.0030, keep=None, minlen=0.03, lift=0.0004, dalga=0.36, halka=3, kesit=5):
    """`M.weld` ile aynı TIG dikişi, damla başına yarı üçgenle (3 halka, 4 dilim): bütçe tüplere ve dropouta kalsın."""
    out = []; ph = np.arange(halka) / halka; rr = r * (1 - dalga * ph ** 1.4); a = np.linspace(-.22 * np.pi, 1.22 * np.pi, kesit); cs, sn = np.cos(a), np.sin(a)
    for P, kapali in M.seam(A, B):
        for _ in range(3): P = .5 * P + .25 * (np.roll(P, 1, 0) + np.roll(P, -1, 0)) if kapali else P
        Q = np.vstack([P, P[:1]]) if kapali else P; s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))])
        if s[-1] < minlen: continue
        n = max(int(s[-1] / pitch), 4) * halka; u = np.linspace(0, s[-1], n, endpoint=not kapali); C = np.stack([np.interp(u, s, Q[:, i]) for i in range(3)], 1)
        T = M.unit(np.roll(C, -1, 0) - np.roll(C, 1, 0)); m = M.unit(M.unit(S.grad(A, C)) + M.unit(S.grad(B, C)))
        w = M.unit(np.cross(T, m)); R = np.tile(rr, n // halka)[:, None, None]
        eg = np.where(np.arange(n) % halka == halka - 1, .55, -.18)[:, None, None]
        V = C[:, None] + m[:, None] * lift + R * (cs[None, :, None] * w[:, None] + sn[None, :, None] * m[:, None] * .72)
        N = cs[None, :, None] * w[:, None] + sn[None, :, None] * m[:, None] * 1.2 - T[:, None] * eg
        ok = np.ones(n, bool) if keep is None else np.array([bool(keep(c)) for c in C]); i = np.arange(n if kapali else n - 1)
        j = (i + 1) % n; i, j = i[ok[i] & ok[j]], j[ok[i] & ok[j]]
        if not len(i): continue
        q = np.arange(kesit - 1)
        I, J, q = np.repeat(i, kesit - 1) * kesit, np.repeat(j, kesit - 1) * kesit, np.tile(q, len(i))
        tri = np.concatenate([np.stack([I + q, I + q + 1, J + q + 1], 1), np.stack([I + q, J + q + 1, J + q], 1)])
        V, N, T_ = M._outward(V.reshape(-1, 3), M.unit(N.reshape(-1, 3)), tri); us = np.unique(T_); mp = np.full(len(V), -1)
        mp[us] = np.arange(len(us)); out.append((V[us], N[us], mp[T_]))
    return M.join(*out) if out else None


def dik(f, ciftler, r=.0028, pitch=.0030):
    """Toplu dikiş: her öge (A, B, {r, keep, lod, ayna}). ayna: sol yanın dikişini sağa da koyar."""
    for A, B, *kw in ciftler:
        kw = kw[0] if kw else {}; w = kaynak(A, B, r=kw.get('r', r), pitch=kw.get('pitch', pitch), keep=kw.get('keep'), minlen=kw.get('minlen', .03))
        if w: f.add(w, 'weld', kw.get('lod', 2)); kw.get('ayna') and f.add(M.mirror(w), 'weld', kw.get('lod', 2))


def hat(tube, yol, off):
    """Boru yüzeyinde off yüksekliğinde giden hortumun noktaları. yol: [(t, açı derece)]"""
    return [tube.surf(t, np.radians(a), off) for t, a in yol]


def hortum(f, C, r=0.0025, keep=3):
    """Kablo kılıfı / fren hortumu (C: örneklenmiş yol)."""
    f.add(M.sweep(C, r, 8, caps=True), 'hose', keep)


def giris(C): return [F.vec(C[0]), F.vec(M.unit(C[0] - C[1]))]  # hortumun kadroya bağlandığı nokta ve dışarı (gidona) bakan yön
def cikis(C, kemik='frame'): return [kemik, F.vec(C[-1]), F.vec(M.unit(C[-1] - C[-2]))]  # arkada serbest kaldığı nokta ve yön


def yuzey_catki(tube, p):
    """p yüzey noktasında (normal, boru yönü, yan) çatkısı."""
    n = M.unit(S.grad(tube, np.asarray(p)[None])[0]); j = ((tube.C - p) ** 2).sum(1).argmin(); T = tube.T[j]; T = M.unit(T - (T @ n) * n); return n, T, np.cross(n, T)


def kilavuz(f, tube, t, ang, r=0.0025, yan=1, mat='ano', keep=1, civata=True):
    """Kablo kılavuzu: hortumu saran kanal ve yanında tek cıvata (civata=False: çelik kadronun kaynaklı kısa kılavuzu)."""
    p = tube.surf(t, np.radians(ang)); n, T, w = yuzey_catki(tube, p); R = np.stack([T, w, n]); q = p + w * yan * .0044
    g = S.union(S.box(p + n * .0016 + w * yan * .0030, (.0056, .0078, .0024), R, .0014),
        S.cyl(p + n * (r + .0003) - T * .0056, p + n * (r + .0003) + T * .0056, r + .0014, round_=.0008), k=.0015)
    if not civata:
        g = S.union(S.box(p + n * .0012, (.0050, .0026, .0022), R, .0008), S.cyl(p + n * (r + .0003) - T * .0050, p + n * (r + .0003) + T * .0050, r + .0012,
            round_=.0006), k=.0012)
    f.add(kati(g, .0008), mat, keep); civata and f.add(M.bolt(q + w * yan * .0016 + n * .0038, n, .0030, kind='dome', seg=12), 'steel', 2)


def suluk(f, tube, t, ang=-90, keep=1, adet=2):
    """Matara yuvaları: 64 mm arayla perçin somun ve cıvata (adet 3: sürgülü takım)."""
    d = .032 / boy(tube)
    for e in range(-1, adet * 2 - 2, 2):
        p = tube.surf(t + e * d, np.radians(ang)); n = yuzey_catki(tube, p)[0]
        f.add(M.lathe([(.0068, -.0012), (.0068, .0004), (.0060, .0011), (.0030, .0011)], p, n, 20), 'paint', keep)
        f.add(M.bolt(p + n * .0010, n, .0044, h=.0026, kind='dome', seg=16), 'steel', keep)


def halka_dikis(f, tube, t, r=.0024, lod=2, ayna=False):
    """Boruyu t noktasında çevreleyen alın kaynağı (boru - işlenmiş parça eki). Kesit kutusunun yalnız t'deki yüzü dikilir, öbür ucu değil."""
    c, T, x, y, *_ = tube.at(t); kutu = S.box(c + T * .05, (.06, .06, .05), np.array([x, y, T])); w = kaynak(tube, kutu, r=r, keep=lambda p: (p - c) @ T < .02)
    if w: f.add(w, 'weld', lod); ayna and f.add(M.mirror(w), 'weld', lod)


def agiz_yeri(tube, t, ang, r=.0025, one=True, cift=False, egim=26, boyu=.0065):
    """`kablo_agzi` ağızlarının uç noktaları ve yönleri (katı kurmadan): [(nokta, yön)]."""
    p = tube.surf(t, np.radians(ang)); n, T, w = yuzey_catki(tube, p); d = M.unit((-T if one else T) * np.cos(np.radians(egim)) + n * np.sin(np.radians(egim)))
    return [(p + w * e + d * boyu, d) for e in ((-.0047, .0047) if cift else (0,))]


def kablo_agzi(f, tube, t, ang, r=.0025, one=True, cift=False, egim=26, mat='ano', keep=1):
    """İçten geçen kablo için cıvatalı kapak ve eğik ağız. one: ağız boru yoluna ters (öne) bakar. cift: yan yana iki kablo."""
    p = tube.surf(t, np.radians(ang)); n, T, w = yuzey_catki(tube, p); a, b_ = .0165, .0112 if cift else .0072; U = agiz_yeri(tube, t, ang, r, one, cift, egim, 0.0)
    oval = lambda k: S.S(lambda q: np.maximum(np.hypot(np.maximum(np.abs((q - p) @ T) - a + k, 0), (q - p) @ w) - k, np.abs((q - p) @ n) - .012), p - .025, p + .025)
    g = S.inter(tube.grow(.0017), oval(b_), k=.0006)
    g = S.union(g, *[S.cyl(q - d * .006, q + d * .0085, r + .0021, r + .0016, round_=.0006) for q, d in U], k=.0034)
    g = S.cut(g, *[S.cyl(q + d * .0030, q + d * .02, r + .0002) for q, d in U], k=.0003); f.add(kati(g, .0008), mat, keep)
    for e in (1, -1):
        q = p + T * e * (a - (.0050 if cift else .0040)); k = M.unit(S.grad(tube, q[None])[0])
        q = q - k * tube(q[None], 1.0)[0]; f.add(M.bolt(q + k * .0014, k, .0021, h=.0009, kind='dome', seg=8), 'steel', 2)
    for q, d in U: f.add(M.rod(q + d * .0045, q + d * .0051, r + .0002, seg=12, chamfer=.0001), 'dark', keep)


def koruma(tube, t0, t1, a0, a1, off=.0024, dis=0.0, adim=.011, kol=7):
    """Yapışkan lastik koruma (ağ): boru yüzeyine oturan, kenarı pahlı, köşesi yuvarlak örtü. dis > 0: zinciri susturan enine nervürler.
    Katı değil örtüdür: boruya bakan yüzü hiç görünmediği için üretilmez."""
    L_ = boy(tube); s0, s1 = t0 * L_, t1 * L_; mid, half = np.radians(a0 + a1) / 2, np.radians(a1 - a0) / 2; R = .008
    pah = [(0, -.0006), (.0002, off * .55), (off * .5, off)]  # (kenardan içeri, yükseklik)
    uc = pah + [(d, off) for d in (.0030, .0055, .0090)]; satir = [(s0 + d, q, 0) for d, q in uc] + [(s1 - d, q, 0) for d, q in uc]
    if dis:
        for c in np.arange(s0 + .012 + adim * .3, s1 - .012 - adim * .3, adim): satir += [(c + e * adim, off, k) for e, k in ((-.30, 0), (-.22, 1), (.22, 1), (.30, 0))]
    else: satir += [(c, off, 0) for c in np.linspace(s0 + .012, s1 - .012, max(int((s1 - s0) / .022), 2))]
    satir.sort(); V, G = [], []
    for c, hs, nerv in satir:
        d = min(c - s0, s1 - c, R); t = c / L_; rad = np.linalg.norm(tube.surf(t, mid + half) - tube._ara(tube.C, t)); w = half - (R - np.sqrt(R * R - (R - d) ** 2)) / rad
        ic = np.linspace(-1, 1, kol) * (w - off * .5 / rad); sut = [(-w + e / rad, q) for e, q in pah[:2]] + [(q, off) for q in ic] + [(w - e / rad, q) for e, q in pah[1::-1]]
        P = np.array([tube.surf(t, mid + q) for q, _ in sut]); n = M.unit(S.grad(tube, P)); y = np.array([min(q, hs) + nerv * dis * np.clip(q / off, 0, 1) for _, q in sut])
        V.append(P + n * y[:, None]); G.append(n)
    r_, m = len(V), len(V[0]); V, G = np.concatenate(V), np.concatenate(G); i = (np.arange(r_ - 1)[:, None] * m + np.arange(m - 1)).ravel()
    V, _, T = M._outward(V, G, np.concatenate([np.stack([i, i + 1, i + m + 1], 1), np.stack([i, i + m + 1, i + m], 1)])); N = np.zeros_like(V)
    yuz = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    for k in range(3): np.add.at(N, T[:, k], yuz)
    return V, M.unit(N), T


def zincir_koruma(f, tube, t0, t1, a0, a1, adim=.0170):
    """Alt maşanın zincir koruması: yakında nervürlü, telefon düzeylerinde düz ve az daha kalın (sadeleşen nervürün arasından boya görünmesin)."""
    f.add(koruma(tube, t0, t1, a0, a1, .0022, .0014, adim, kol=9), 'rubber', 1); f.add(koruma(tube, t0, t1, a0, a1, .0036, kol=7), 'rubber', 4)


def cep(poly, tube, derin, yan=1):
    """Maşa kolunun dış yanına, yüzeyi izleyen sabit derinlikte freze cebi."""
    i = np.argsort(tube.C[:, 2]); zs, xs = tube.C[i, 2], np.abs(tube.C[i, 0]) + tube.W[i]
    duz = S.slab(poly, -derin, .025, .0008); kay = F.warp_x(duz, lambda y, z: np.interp(z, zs, xs), pad=.07)
    return kay if yan > 0 else S.S(lambda p: kay.fn(p * [-1, 1, 1]), kay.lo * [1, 1, 1], kay.hi)


def gobek_kapak(f, o, half, r=.0222, mat='ano'):
    """Dış yataklı orta göbek kapları: vitrinde anahtar dişli, oyunda (krankın arkasında) düz tornalanmış."""
    w = .0088; a = np.arange(64) / 32 * np.pi; dis = np.stack([np.cos(a), np.sin(a)], 1) * np.where(np.arange(64) % 4 < 2, r, r - .0011)[:, None]
    for e in (1, -1):
        c, u = X(o.bb, e * half), (e, 0, 0); f.add(M.plate(dis, 0, w, bevel=.0007, R=np.diag([e, 1, 1]), o=c, crease=50), mat, 2)
        for seg, kp in ((36, 2), (20, 6), (12, 4)):
            f.add(M.lathe([(r * .78, w), (r * .78, w + .0016), (.0125, w + .0016)], c, u, seg), 'dark', kp)
            if kp != 2: f.add(M.lathe([(r - .0012, 0), (r - .0012, w - .0009), (r - .0021, w - .0001), (r * .7, w - .0001)], c, u, seg), mat, kp)


def kulak_yuzu(f, o, kal):
    """Fren kulaklarının boyasız frezelenmiş oturma yüzü ve cıvata deliği."""
    u, t = np.array([0, np.sin(kal), np.cos(kal)]), np.array([0, np.cos(kal), -np.sin(kal)]); c0 = X(o.axR, F.rotor_x(o.hub) + F.POST_X) + u * .0815
    for e in (1, -1):
        c = c0 + t * .037 * e; f.add(M.ring(c - u * .0004, c + u * .00025, .0070, .0031, 28, .0002), 'alloy', 2)
        f.add(M.rod(c - u * .003, c + u * .0001, .0031, seg=14, chamfer=.0001), 'dark', 2); f.add(M.lathe([(.0066, -.0003), (.0066, .0002), (0, .0002)], c, u, 12), 'alloy', 6)


def kur(bolumler, borular, k):
    """Bölümlerden kadro parçası. Ana gövde dışındakilerin boruların içinde kalan üçgenleri atılır (levha kenarı, kılavuz altı, dikişin dibi):
    hiç görünmezler ama bütçe yerler. Sonra `hafif` ile önden sadeleştirilir."""
    f = M.Part('frame')
    for ad, bolum in bolumler.items():
        g = M.Part(ad); bolum(g)
        if ad != 'govde':
            v, n, t, m, kp = g.arrays(); ic = np.min([q(v) for q in borular], 0) < -.0004; g.V, g.N, g.T, g.M, g.K = [v], [n], [t[~ic[t].all(1)]], [m], [kp]
        f.merge(g)
    return hafif(f, k)


def yuva(f, p, n, r=.0052, h=.0030, keep=1, civata=True):
    """Kaynaklı M5 göz (bagaj, çamurluk): kısa silindir ve bombe başlı cıvata."""
    n = M.unit(n); f.add(M.rod(p - n * .002, p + n * h, r, seg=20, chamfer=.0006), 'paint', keep)
    if civata: f.add(M.bolt(p + n * h, n, r * .78, h=.0022, kind='dome', seg=14), 'steel', 2)


def mil_cabuk(f, ax, xl, xr, yon, keep=1):
    """Hızlı mil: içte 10 mm göbek ucu, solda mandallı kafa, sağda konik somun. xl, xr: sol ve sağ oturma yüzü; yon: kapalı kolun (y, z) yönü."""
    for x0, x1 in ((xl - .0085, xl - .001), (xr + .0085, xr + .001)): f.add(M.rod(X(ax, x0), X(ax, x1), .0049, seg=20), 'steel', keep)
    f.add(M.rod(X(ax, xr - .0125), X(ax, xl + .003), .0025, seg=12), 'steel', 2)
    f.add(M.lathe([(.0078, 0), (.0078, .0036), (.0064, .0088), (.0052, .0104), (.0027, .0104)], X(ax, xr), (-1, 0, 0), 24), 'alloy', keep)
    u = np.array([0, *M.unit(np.array(yon, float))]); v = np.cross([1.0, 0, 0], u); q = X(ax, xl); e = np.array([1.0, 0, 0])
    f.add(M.lathe([(.0088, 0), (.0088, .0022), (.0080, .0030), (.0074, .0036), (.0074, .0098), (.0062, .0112), (0, .0112)], q, e, 28), 'ano', keep)
    kol = S.Tube([q + e * .0082 - u * .003, q + e * .0088 + u * .012, q + e * .0062 + u * .030, q + e * .0040 + u * .046, q + e * .0046 + u * .054],
        [(0, .0068), (.3, .0050), (1, .0030)], [(0, .0085), (.3, .0088), (.75, .0118), (1, .0090)], [(0, 2.5), (1, 3)], n=40, flat=False)
    f.add(kati(S.union(kol, S.cyl(q + e * .0084 - v * .0058, q + e * .0084 + v * .0058, .0050, round_=.0008), k=.002), .0008), 'alloy', keep)


def sele_mandali(f, a, b, r, ric, mat='ano', keep=1):
    """Mandallı sele kelepçesi: arkası yarık, üst dudağı borunun ağzını örten bilezik (ric: dudağın iç yarıçapı), enine mil, sol yandan öne sarılan kol."""
    w = M.unit(b - a); c = (a + b) / 2; g = M.unit(np.cross([1.0, 0, 0], w)); g = -g if g[2] > 0 else g
    e = np.array([1.0, 0, 0]); R = np.array([e, w, np.cross(e, w)]); h_ = np.linalg.norm(b - a) / 2; q = c + g * (r + .0072)
    bil = S.union(S.tube_ring(a, b, r + .0040, r - .0004, .0008), S.tube_ring(b - w * .0018, b, r + .003, ric, .0004),
        S.box(q, (.0095, h_ - .0012, .0062), R, .0016), k=.002)
    f.add(kati(S.cut(bil, S.box(q, (.0009, .03, .010), R)), .0009), mat, 0)
    m = q + g * .0012; f.add(M.rod(m - e * .0150, m + e * .012, .0026, seg=12), 'steel', 2); f.add(M.rod(m - e * .0148, m - e * .0094, .0052, seg=20), 'alloy', keep)
    kam = S.cyl(m + e * .0148 - w * .0052, m + e * .0148 + w * .0052, .0058, round_=.0008); d = lambda t, k: c + (e * np.cos(t) - g * np.sin(t)) * (r + k)
    kol = S.Tube([m + e * .0150, m + e * .0205 - g * .006, d(-.32, .0098), d(.10, .0078), d(.62, .0066), d(.95, .0078)],
        [(0, .0088), (.5, .0096), (1, .0105)], [(0, .0062), (.4, .0040), (1, .0028)], 3.0, n=50, up=w, flat=False)
    f.add(kati(S.union(kam, kol, k=.002), .0008), 'alloy', keep)


def yarik(f, tube, t0, t1, ang=90, w=.0016, keep=2):
    """Sele borusunun arkasındaki sıkışma yarığı: koyu ince şerit ve dibinde gerilme deliği."""
    P = np.array([tube.surf(t, np.radians(ang), .00015) for t in np.linspace(t0, t1, 4)]); n, T, k = yuzey_catki(tube, P[1])
    L_ = np.linalg.norm(P[-1] - P[0])
    poly = shapely.union(shapely.box(0, -w / 2, L_, w / 2), shapely.Point(0, 0).buffer(w * 1.35, quad_segs=6))
    f.add(M.plate(poly, -.0004, .0001, bevel=.00005, R=np.stack([n, T, k], 1), o=P[0]), 'dark', keep)


def kabartma(o, poly, r, z0, z1, d, k=.0003):
    """Kafa borusunun önüne sarılan kabartma: poly (yanal u, eksen boyunca v) [m], r borunun yarıçapı, z0..z1 yüzeyden yükseklik, d: başlık altından uzaklık."""
    shapely.prepare(poly); B = poly.boundary; c = o.h(d)
    def fn(p):
        q = p - c; f_, v = q @ o.fwd, q @ o.up; rad = np.hypot(q[:, 0], f_); u = np.arctan2(q[:, 0], f_) * r
        pt = shapely.points(u, v); e = shapely.distance(B, pt); e = np.where(shapely.contains(poly, pt), -e, e) + k
        w = np.abs(rad - r - (z0 + z1) / 2) - (z1 - z0) / 2 + k
        return np.minimum(np.maximum(e, w), 0) + np.hypot(np.maximum(e, 0), np.maximum(w, 0)) - k
    x0, y0, x1, y1 = poly.bounds; m = max(abs(x0), abs(x1))
    P = np.array([c + o.up * v + o.fwd * f_ + np.array([x, 0, 0]) for v in (y0, y1) for f_ in (r * np.cos(m / r) - .002, r + z1) for x in (-m, m)])
    return S.S(fn, P.min(0), P.max(0))


def rozet(f, o, r, sekil, d, w=.0115, h_=.0155, mat='anoC'):
    """Kafa borusu arması: eloksal kalkan üstünde kabartma simge (özgün çizim). sekil: mm ölçülü çokgen(ler)."""
    from shapely import affinity
    kal = shapely.Polygon([(-w * .86, h_), (0, h_ * 1.10), (w * .86, h_), (w, h_ * .55), (w * .92, -h_ * .35), (w * .50, -h_ * .86), (0, -h_ * 1.12),
        (-w * .50, -h_ * .86), (-w * .92, -h_ * .35), (-w, h_ * .55)]).buffer(-.0016).buffer(.0016)
    ic = kal.buffer(-.0011); f.add(kati(kabartma(o, kal, r, -.0008, .0011, d), .0006), mat, 1)
    f.add(kati(kabartma(o, ic, r, -.0002, .00125, d, .0001), .0006), 'ano', 1)
    f.add(kati(kabartma(o, affinity.scale(sekil, .001, .001, origin=(0, 0)), r, .0004, .0018, d), .0006), mat, 2)


HALF = 0.0365  # 73 mm orta göbek
