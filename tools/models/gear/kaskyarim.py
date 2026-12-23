"""Açık başlıklar: yarim (kabuk kask), bere (katlı örgü), kep (altı parçalı şapka) ve üstlerinden geçen gözlük kayışları. Hepsi 'head' kemiğine bağlı.
Bere ve kep: kafa merkezinden (θ: 0 ön, + sürücünün solu; φ: yükseliş) ışınla okunan saçlı deri yüzeyi + pay. Kask: kask.py ile aynı yöntem (gövde, delik, köpük) ve aynı yan resim daireleri.
Kare (0..1), JS: src/models/gear/kaskyarim.js. yarim: üstte iki daire (kask.py). kep: üstte tepe (θ boyuna, ön ortada), sol altta siperlik. bere: örgü, yalnız etiket kareden. Kayış hepsinde KAYIS."""
import numpy as np
import shapely
from scipy.ndimage import gaussian_filter, map_coordinates
from jf import body as B, cloth as C, fast, mesh as M, sdf as S
from jf.soft import SPart
from gear import kask as K

sm = K.sm; Poly = shapely.Polygon; KAYIS = K.KAYIS
O = np.array([0, 1.672, .043])
TEPE, SIPER, ETIKET = (.004, .470, .992, .526), (.004, .004, .455, .390), (.55, .10, .20, .10)  # kepin açılmış tepesi, siperliği; berenin etiketi
SPX, SPZ = .100, (.075, .245)  # siperlik karesinin kapsadığı alan (±x, z)


class Bas:
    """Saçlı derinin yarıçap haritası (kulak ve ense çukuru yumuşatılmış)."""
    def __init__(self, H):
        self.th = np.linspace(-np.pi, np.pi, 97)[:-1]; self.ph = np.radians(np.linspace(-56, 90, 60)); m = (H.region[H.F].max(1) < 250) & (H.V[H.F].mean(1)[:, 1] > 1.50); from gear.koruma import rays, far_hit, fill; I = rays(H.V, B.tri(H.F[m])); G = []
        for p in self.ph: G.append(fill(far_hit(I, np.tile(O, (96, 1)), self.d(self.th, np.full(96, p)), .15)))
        G = np.array(G); md = ['nearest', 'wrap']; G = np.maximum(G, gaussian_filter(G, [2, 2.5], mode=md)); self.G = gaussian_filter(G, [1.6, 1.8], mode=md); self.G[-1] = self.G[-1].mean()
    @staticmethod
    def d(t, p): return np.stack([np.cos(p) * np.sin(t), np.sin(p), np.cos(p) * np.cos(t)], 1)
    def r(self, t, p): return map_coordinates(self.G, [np.clip((np.asarray(p) - self.ph[0]) / (self.ph[1] - self.ph[0]), 0, 59), ((np.asarray(t) + np.pi) / (2 * np.pi) * 96) % 96], order=1, mode='grid-wrap')
    def P(self, t, p, off): t, p = np.asarray(t, float), np.asarray(p, float); return O + self.d(t, p) * (self.r(t, p) + off)[:, None]
    def edge(self, t, y, off):
        """Verilen yükseklikteki kenarın yükseliş açısı."""
        p = np.zeros(len(t))
        for _ in range(12): p = np.arcsin(np.clip((y - O[1]) / (self.r(t, p) + off), -.9, .9))
        return p


def grid_mesh(G, closed=True, uv=None):
    """(m sıra × n sütun) nokta ızgarası -> ağ (kapalıysa sütunlar başa döner, dikişte uv için köşe çiftlenir), uv."""
    if closed: G = np.concatenate([G, G[:, :1]], 1)
    m, n = G.shape[:2]; I = np.arange(m * n).reshape(m, n); T = np.concatenate([np.stack([I[:-1, :-1], I[:-1, 1:], I[1:, 1:]], -1).reshape(-1, 3), np.stack([I[:-1, :-1], I[1:, 1:], I[1:, :-1]], -1).reshape(-1, 3)]); V = G.reshape(-1, 3); a = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1); T = T[a > 1e-11]
    Q = np.round(V * 1e6).astype(np.int64); _, i, inv = np.unique(Q, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); N = B.normals(V[i], inv[T])[inv]; return (V, N, T), (None if uv is None else (np.concatenate([uv, uv[:, :1] + [[[0, 0]]]], 1) if closed and False else uv).reshape(-1, 2))
def flip_out(m, c=O):
    v, n, t = m; s = np.sign(((v - c) * n).sum(1).mean()); return m if s > 0 else (v, -n, t[:, ::-1])
def ycurve(t, on, yan, arka): a = np.abs(t); return np.interp(a, [0, .75, 1.45, 2.1, np.pi], [on, on - (on - yan) * .42, yan, yan - (yan - arka) * .72, arka])
def smooth_y(y, k=5): return gaussian_filter(y, k, mode='wrap')


def bere(H):
    S0 = Bas(H); n = 84; t = np.linspace(-np.pi, np.pi, n + 1)[:-1]; pe = S0.edge(t, smooth_y(ycurve(t, 1.6860, 1.6530, 1.6120)), .008); p = SPart('bere', H.rig); p.opt = {'scale': [1.2, 1.1, 1.0, 1.0], 'floor': .34, 'calm': 2, 'alone': True}; R0 = .098; cuff = .056
    def row(s, off):  # s: kenardan boylam boyunca metre
        q = pe + s / R0 if s < cuff else None; k = np.clip((s - cuff) / (.5 * np.pi * R0 * .92 - cuff), 0, 1); q = q if q is not None else (pe + cuff / R0) * (1 - k) + np.pi / 2 * k; return S0.P(t, q, off(q) if callable(off) else off)
    uv = lambda ss: np.stack([np.tile(np.r_[t, np.pi] * R0 + .4, (len(ss), 1)), np.tile(np.asarray(ss)[:, None], (1, n + 1))], -1)
    # katlı kıvrım: iç yüzden başlar, altta döner, dıştan yukarı çıkar, üstte bereye oturur
    prof = [(.018, .0014), (.004, .0016), (-.0014, .0040), (-.0010, .0080), (.0030, .0104), (.014, .0112), (.028, .0114), (.042, .0114), (.0530, .0108), (.0566, .0090), (.0570, .0060)]; m, u = grid_mesh(np.array([row(max(s, -.002), o) for s, o in prof]), uv=uv([s for s, _ in prof])); add = lambda m, mat, u, kp=0: p.add(flip_out(m), mat, kp, w='head', uv=u, flex=0); add(m, 'knit', u)
    def off(q):  # gövde: arkaya doğru bollaşır, tepede büzgü
        k = sm((q - np.radians(24)) / np.radians(60)); b = .5 - .5 * np.cos(t); fold = sm((q - np.radians(52)) / np.radians(26)); return .0062 + .0105 * k + .0120 * b * np.exp(-((q - np.radians(58)) / .42) ** 2) + .0016 * fold * np.cos(9 * t) * (1 - sm((q - np.radians(82)) / np.radians(8)))
    ss = [.0500, .0600, .0660, .0660, .0730, .0730, .0790, .0790, .0860, .0860, .0950, .1040, .1130, .1220, .1300, .1370, .1420]; L = .5 * np.pi * R0 * .92; ss = np.array(ss); G = np.array([row(min(s, L), off) for s in ss]); G[-1] = G[-1].mean(0); U = uv(ss)
    for a, b, mat in ((0, 3, 'knit'), (3, 5, 'knitB'), (5, 7, 'knit'), (7, 9, 'knitB'), (9, 17, 'knit')): m, u = grid_mesh(G[a:b], uv=U[a:b]); add(m, mat, u)
    # örgü etiket
    T0 = np.radians(38); lift = lambda q: S0.P(T0 + q[:, 0] / R0, np.interp(T0, t, pe) + q[:, 1] / R0, .0128); a, b, rim, q = fast.sheet(shapely.box(-.018, .019, .018, .037).buffer(-.001).buffer(.001), lift, .0010, .006, 2); x, y, w, h = ETIKET; p.add(flip_out(a if ((a[1] * (a[0] - O)).sum(1).mean() > 0) else b), 'label', 0, w='head', uv=np.stack([x + (q[:, 0] + .018) / .036 * w, y + (q[:, 1] - .019) / .018 * h], 1)); p.add(rim, 'label', 1, w='head', uv=np.tile([x + .004, y + .004], (len(rim[0]), 1))); return p


def kep(H):
    """Altı parçalı şapka. alt 'ters': gözlükle giyilen ters kep; aynı ağ başın çevresinde yarım tur döner, siperlik enseye iner, alın kenarı gözlük çerçevesinin üstünde kalır.
    2. ve 3. düzey ayrı, seyrek ızgaradır: sadeleştirici alında açıkta kalan kenarı basamaklıyordu."""
    S0 = Bas(H); n = 96; t = np.linspace(-np.pi, np.pi, n + 1); p = SPart('kep', H.rig); p.opt = {'scale': [1.3, 1.2, .05, .05], 'floor': .30, 'calm': 1, 'alone': True}
    seam = lambda a: np.min([np.abs(np.arctan2(np.sin(a - s), np.cos(a - s))) for s in np.radians([0, 60, 120, 180, -120, -60])], 0)
    def off(k, a, dikis): f = np.exp(-(a / .85) ** 4); g = k * k * (3 - 2 * k); return .0052 + .0120 * g + .0135 * f * np.exp(-((k - .42) / .26) ** 2) + .0045 * (1 - f) * np.exp(-((k - .45) / .3) ** 2) - dikis * np.exp(-(seam(a) * .095 * np.cos(k * 1.45) / .0022) ** 2) * (k < .93)
    # siperlik: tepenin ön kenarından ileri uzanan, yanlara kıvrılan ince levha (kepin kendi uzayında; P düz kepin kenarından çizilir)
    a = np.radians(np.linspace(-66, 66, 45)); out = S.curve([(x, z, 0) for x, z in SIP], 60)[:, :2]; hold = {}; line = lambda c, m: np.stack([np.interp(np.linspace(0, 1, m + 1), np.linspace(0, 1, len(c)), q) for q in np.asarray(c).T], 1)
    def form(tur, on, yan, arka, egim):
        """tur: kepin başın üstünde döndüğü açı; on, yan, arka: kenarın başın önünde, yanında, arkasındaki yüksekliği; egim: siperliğin inişi. -> [(ağ, malzeme, keep, uv)]"""
        h = t + tur; c = np.array([-1, 1, -1]) if tur else np.ones(3); turn = lambda q: (q - [0, 0, O[2]]) * c + [0, 0, O[2]]; L = []
        pe = S0.edge(h[:-1], smooth_y(ycurve(np.arctan2(np.sin(h[:-1]), np.cos(h[:-1])), on, yan, arka)), .006); pe = np.r_[pe, pe[0]]; x, y, w, hh = TEPE
        for keep, ad, ks, dikis, ast in ((1, 1, np.r_[0, .012, np.linspace(.05, .93, 20), .97, 1], .0011, ((0, .0052), (-.0010, .0036), (.0006, .0020), (.024, .0016))), (7, 3, np.array([0, .15, .3, .45, .6, .75, .89, 1]), 0, ((.0015, .0044), (.024, .0016))), (5, 4, np.array([0, .24, .46, .66, .84, 1]), 0, ())):
            H_, P_, T_ = h[::ad], pe[::ad], t[::ad]; j = len(T_); G = np.array([S0.P(H_, P_ + (np.pi / 2 - P_) * k, off(k, T_, dikis)) for k in ks]); G[-1] = G[-1].mean(0); m, u = grid_mesh(G, False, np.stack([np.tile(x + (T_ / (2 * np.pi) + .5) * w, (len(ks), 1)), np.tile((y + ks * hh)[:, None], (1, j))], -1)); N = m[1]; e = np.arange(len(ks)) * j; N[e] = N[e + j - 1] = M.unit(N[e] + N[e + j - 1])
            L += [(flip_out(m), 'canvas', keep, u)] + ([(flip_out(grid_mesh(np.array([S0.P(H_, P_ + s / .098, o) for s, o in ast]), False)[0]), 'liner', keep, None)] if ast else []); hold.setdefault('g', G[-1][0]); top = G[-1][0]
        m = M.solid(S.ellipsoid(hold['g'] + [0, .0006, 0], (.0078, .0042, .0078)), .0016); L.append(((m[0] + top - hold['g'], *m[1:]), 'canvas', 1, np.tile([x + .02, y + hh * .5], (len(m[0]), 1))))
        ex, ey, ez = turn(S0.P(a + tur, np.interp(a, t, pe) + .004, .0040)).T; hold.setdefault('e', np.c_[ex, ez]); z0 = lambda q: np.interp(q, *hold['e'].T); x, y, w, hh = SIPER; uv = lambda q: np.stack([x + (q[:, 0] / SPX + 1) / 2 * w, y + (q[:, 1] - SPZ[0]) / (SPZ[1] - SPZ[0]) * hh], 1); kenar = lambda m: np.tile([x + w / 2, y + hh * .55], (len(m[0]), 1))
        def lift(q): X = np.clip(q[:, 0], ex[0], ex[-1]); d = np.maximum(q[:, 1] - z0(X), 0); return turn(np.stack([q[:, 0], np.interp(X, ex, ey) + .0010 - egim * d - .8 * d * d - 1.9 * q[:, 0] ** 2 * sm(d / .045), q[:, 1] + np.interp(X, ex, ez) - z0(X)], 1))
        a_, b_, rim, q = fast.sheet(Poly(np.vstack([out, hold['e'][::-1]])).buffer(0), lift, .0032, .0060, 3); up, dn = (a_, b_) if a_[1][:, 1].mean() > 0 else (b_, a_); L += [(up, 'canvas', 1, uv(q)), (dn, 'padB', 1, None), (rim, 'canvas', 1, kenar(rim))]
        for keep, m_, ds in ((7, 14, [0, .5, 1]), (5, 10, [0, 1])):
            i, o = line(hold['e'], m_), line(out, m_); Q = np.array([i + (o - i) * d for d in ds]); (V, N, T), _ = grid_mesh(lift(Q.reshape(-1, 2)).reshape(len(ds), -1, 3), False); N, T = (N, T) if N[:, 1].mean() > 0 else (-N, T[:, ::-1]); W = [(V + s * N).reshape(len(ds), -1, 3) for s in (.0016, -.0016)]; tur_ = lambda A: np.vstack([A[:-1, 0], A[-1], A[-2::-1, -1]])
            rim = flip_out(grid_mesh(np.array([tur_(A) for A in W]), False)[0]); L += [((V + .0016 * N, N, T), 'canvas', keep, uv(Q.reshape(-1, 2))), ((V - .0016 * N, -N, T[:, ::-1]), 'padB', keep, None), (rim, 'canvas', keep, kenar(rim))]
        return L
    for (m, mat, keep, uv), (q, *_) in zip(form(0, 1.6930, 1.6620, 1.6290, .10), form(np.pi, 1.7020, 1.6640, 1.6400, .10)): p.add(m, mat, keep, w='head', uv=uv, alt={'ters': q[:2]})
    return p


KENAR = [(.200, 1.6970), (.155, 1.6950), (.120, 1.6860), (.090, 1.6720), (.062, 1.6625), (.022, 1.6600), (.004, 1.6480), (-.012, 1.6240), (-.030, 1.6050), (-.056, 1.5975), (-.200, 1.5960)]  # kaskın alt kenarı (z, y)
def kabuk():
    A = S.ellipsoid((0, 1.6690, .0400), (.1050, .1235, .1330)); Bk = S.ellipsoid((0, 1.6420, .0080), (.0985, .0900, .1080)); return S.union(A, Bk, k=.03)
def yarim(H):
    f = fast.grid(kabuk(), .003, half=True); p = SPart('yarim', H.rig); p.opt = {'scale': [2.4, 2.2, 1.7, 1.2], 'floor': .10, 'alone': True}; E = S.curve([(z, y, 0) for z, y in KENAR], 90)[:, :2]; keep = Poly(np.vstack([E, [(-.2, 1.9), (.2, 1.9)]])).buffer(0); Pz = lambda d=0: fast.prism(keep.buffer(-d) if d else keep, -.2, .2, 'x')
    cap = lambda L, W: [(L * c + (W * np.cos(a) if True else 0) * 1.0, W * np.sin(a)) for c, A0 in ((1 - W / L, -np.pi / 2), (-(1 - W / L), np.pi / 2)) for a in A0 + np.linspace(0, np.pi, 8)]
    V = [K.hole(f, q, cap(L, W), fw, .020, .0012) for q, L, W, fw in (((.0300, 1.79, .098), .0165, .0072, (0, 0, 1)), ((.0320, 1.80, .046), .0165, .0076, (0, 0, 1)), ((.0300, 1.79, -.008), .0165, .0072, (0, 0, 1)), ((.0720, 1.755, .078), .0135, .0066, (-.15, 0, 1)), ((.0730, 1.755, .022), .0135, .0066, (.10, 0, 1)), ((.0300, 1.7300, .165), .0110, .0070, (1, 0, 0)), ((.0330, 1.7050, -.085), .0120, .0072, (0, 1, 0)), ((.0330, 1.6560, -.098), .0110, .0068, (0, 1, 0)))]; holes = [v.mirror() for v in V]
    hull = S.S(lambda q: (lambda d: np.maximum(d, -(d + .0034)))(f.fn(q)), f.lo, f.hi); shell = S.cut(S.inter(hull, Pz(), k=.0008), *holes, k=.0016); m = M.solid(shell, .0018, half=True); d = f(m[0][m[2]].mean(1), 1.0) < -.0030; K.halves(p, K.pick(m, ~d), 'shell', K.disk, 3); m = M.solid(S.inter(hull, Pz(), k=.0008), .0030, half=True); K.halves(p, K.pick(m, f(m[0][m[2]].mean(1), 1.0) > -.0028), 'shell', K.disk, 5); K.lekeler(p, f, V, 'foam')
    cav = S.union(S.ellipsoid((0, 1.6640, .0430), (.0800, .0935, .1090)), S.ellipsoid((0, 1.6200, .0430), (.0820, .0800, .1080)), k=.02); core = S.cut(S.inter(f.grow(-.0032), Pz(.0016), k=.002), cav, *[S.S(lambda q, v=v: v.fn(q) + .0006, v.lo, v.hi) for v in holes], k=.0012); m = M.solid(core, .0028, half=True); p.add(fast.thin(m, .0014), 'foam', 3, w='head'); m = M.solid(S.cut(S.inter(f.grow(-.0050), Pz(.0030)), S.ellipsoid((0, 1.6500, .0430), (.0760, .0900, .1050))), .009, half=True); p.add(fast.thin(m, .0030, .012), 'foam', 5, w='head')
    # kenar fitili
    zz, yy = E[(E[:, 0] < .176) & (E[:, 0] > -.101)].T; xs = []
    for z, y in zip(zz, yy):
        x = np.linspace(0, .12, 241); d = f(np.stack([x, np.full(241, y), np.full(241, z)], 1), 1.0); k = np.where((d[:-1] < 0) & (d[1:] >= 0))[0]; xs.append(x[k[-1]] - d[k[-1]] / (d[k[-1] + 1] - d[k[-1]]) * (x[1] - x[0]) if len(k) else np.nan)
    xs = np.array(xs); g = ~np.isnan(xs); L = np.stack([xs[g], yy[g], zz[g]], 1); L = np.vstack([L, (L * [-1, 1, 1])[::-1]]); L = L[np.r_[True, np.linalg.norm(np.diff(L, axis=0), axis=1) > .002]]; L = S.curve(L, 150, True)[:-1]; c = np.array([0, 1.7, .04]); L = L + M.unit(c - L) * .0012; p.add(M.sweep(L, .0030, 6, closed=True), 'rubber', w='head')
    # kayışlar: şakak ve ense kolları, kulak altı sürgüsü, çene
    Sf = C.Surface(H.V, B.tri(H.F[H.region[H.F].max(1) < 250])); fit = lambda Q, g=.0030: Sf.push(np.array(Q, float), g); sl = np.array([.0850, 1.5900, .0420])
    def web(Q, w=.0075, n=22): Q = S.curve(Q, n); Q = fit(Q); Q = S.curve(Q[::3] if len(Q[::3]) > 3 else Q, n); Q = fit(Q, .0026); nn = Sf.near(Q); N = M.unit(Q - nn[0]); return M.sweep(Q, 1, n=n, section=[(-.0008, -w), (.0008, -w), (.0008, w), (-.0008, w)], up=np.cross(M.unit(np.gradient(Q, axis=0)), N)[n // 2])
    for Q in ([(.0830, 1.6700, .0880), (.0790, 1.6380, .0740), (.0790, 1.6120, .0580), tuple(sl)], [(.0800, 1.6350, -.0120), (.0830, 1.6150, .0080), (.0850, 1.6020, .0260), tuple(sl)]): p.both(web(Q, .0062), 'velcro', 0, w='head')
    C2 = [tuple(sl), (.0720, 1.5600, .0560), (.0520, 1.5300, .0740), (.0260, 1.5130, .0880), (0, 1.5080, .0930)]; p.both(web(C2, .0070), 'velcro', 0, w='head'); q = fit([sl], .0045)[0]; p.both(M.solid(S.box(q, (.0040, .0075, .0095), r=.0020), .0014), 'buckle', 1, w='head'); q = fit([(.0400, 1.5200, .0810)], .0050)[0]; p.add(M.solid(S.box(q, (.0125, .0050, .0095), r=.0022), .0015), 'buckle', 1, w='head')
    for q in ((.095, 1.6900, .0900), (.095, 1.6550, -.0180)): c, g = K.seat(f, q); p.both(M.bolt(c, g, .0050, kind='dome', seg=16), 'metal', 1, w='head')
    return p


def kayis(H, name):
    """Gözlük kayışı: başlığın dış yüzünü (yoksa başı) ışınla izler. Uv ve kesit kask.strap ile aynı."""
    from gear.koruma import rays, far_hit; b = {'yarim': yarim, 'bere': bere, 'kep': kep}[name](H); v, n, t, m, k = b.arrays()[:5]; v = b.soft()[-1]['ters'][0] if name == 'kep' else v; from jf.soft import MID; skip = np.isin(m, [MID[a] for a in ('velcro', 'buckle', 'metal', 'label')]) | (k > 3); T = t[~skip[t].any(1)]; hv = H.V; ht = B.tri(H.F[(H.region[H.F].max(1) < 250)]); V = np.vstack([v, hv]); T = np.vstack([T, ht + len(v)])
    I = rays(V, T); th = np.linspace(-1, 1, 57) * np.radians(122); s = np.linspace(-1, 1, 5); hw = .0190; G = np.zeros((57, 5, 3)); R_ = np.zeros((57, 5)); Dv = np.zeros((57, 5, 3)); Q0 = np.zeros((57, 5, 3))
    for i, a in enumerate(th):
        d = np.array([np.sin(a), 0, -np.cos(a)]); z0 = .02 - .10 * np.cos(a); y = s * hw + (1.640 + .034 * sm((.080 - z0) / .10) if name == 'kep' else 1.640 + (.018 if name == 'yarim' else .012) * np.clip((.09 - z0) / .19, 0, 1) + .021 * np.exp(-((z0 - .012) / .056) ** 2)); Q0[i] = np.stack([0 * y, y, 0 * y + .02], 1); Dv[i] = d; r = far_hit(I, Q0[i], np.tile(d, (5, 1)), .16); R_[i] = np.where(np.isnan(r), .09, r)
    R_ = np.maximum(R_, gaussian_filter(R_, [1.5, .8], mode='nearest')); R_ = gaussian_filter(np.maximum(R_, gaussian_filter(R_, [1.5, .8], mode='nearest')), [1.0, .5], mode='nearest'); G = Q0 + Dv * (R_ + .0016)[..., None]; g = M.unit(Dv + 0)
    for i in range(57): k = K.sm((abs(th[i]) - np.radians(100)) / np.radians(22)); E = K.EAR * [np.sign(th[i]), 1, 1] + np.outer(s, [0, hw * .92, 0]); G[i] = G[i] * (1 - k) + E * k
    G = np.concatenate([G[:, :1] - g[:, :1] * .0016, G, G[:, -1:] - g[:, -1:] * .0016], 1); m, n = G.shape[:2]; du, dv = np.gradient(G, axis=0), np.gradient(G, axis=1); N = M.unit(np.cross(du, dv)); N *= np.sign((N * (G - [0, 1.65, .03])).sum(2, keepdims=True)); N[:, 0], N[:, -1] = N[:, 1] * .4 + [0, -.8, 0], N[:, -2] * .4 + [0, .8, 0]
    I = np.arange(m * n).reshape(m, n); t = np.concatenate([np.stack([I[:-1, :-1], I[1:, :-1], I[1:, 1:]], -1).reshape(-1, 3), np.stack([I[:-1, :-1], I[1:, 1:], I[:-1, 1:]], -1).reshape(-1, 3)]); v, N = G.reshape(-1, 3), M.unit(N.reshape(-1, 3)); q = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); bad = (q * N[t].mean(1)).sum(1) < 0; t[bad] = t[bad][:, ::-1]
    x, y, w, hh = KAYIS; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(G[:, n // 2], axis=0), axis=1))]; uu = np.repeat(L / L[-1], n); vv = np.tile(np.r_[0, (s + 1) / 2, 1], m); p = SPart(name + '.kayis', H.rig); p.opt = {'scale': .8, 'floor': .3, 'alone': True}; uv = np.stack([x + w * (1 - uu), y + hh * vv], 1); p.add((v, N, t), 'strap', 3, w='head', uv=uv); p.add((v + N * .0030 * K.B_ends(m, n)[:, None], N, t), 'strap', 5, w='head', uv=uv); return p


SIP = [(-.0730, .098), (-.0750, .130), (-.0705, .166), (-.0520, .2010), (-.0270, .2190), (0, .2240), (.0270, .2190), (.0520, .2010), (.0705, .166), (.0750, .130), (.0730, .098)]
def META(P): return {'sip': [[round(float(a), 4), round(float(b), 4)] for a, b in S.curve([(x, z, 0) for x, z in SIP], 40)[:, :2]], 'daire': K.DISK, 'r': K.RAD, 'kayis': KAYIS, 'tepe': TEPE, 'siper': SIPER, 'spx': SPX, 'spz': SPZ, 'etiket': ETIKET}
PARTS = {'yarim': yarim, 'bere': bere, 'kep': kep, **{k + '.kayis': (lambda H, k=k: kayis(H, k)) for k in ('yarim', 'bere', 'kep')}}
VIEWS = {**{k: v for k, v in K.VIEWS.items() if k in ('on', 'yan', 'arka', 'cephe')}}
SKIN = True
LOOK = {'shell': ('#ece6d6', .3, 0, .6), 'foam': ('#1a1b1e', .9, 0, 0), 'rubber': ('#0c0c0e', .7, 0, 0), 'strap': ('#17181a', .9, 0, 0), 'buckle': ('#101113', .5, 0, 0), 'metal': ('#b8bcc0', .3, 1, 0), 'knit': ('#33475b', .95, 0, 0), 'knitB': ('#e9e2d0', .95, 0, 0), 'label': ('#e9e2d0', .8, 0, 0), 'canvas': ('#1747a6', .9, 0, 0), 'padB': ('#0d2a63', .9, 0, 0), 'liner': ('#1d1e21', .95, 0, 0)}
