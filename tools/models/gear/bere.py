"""Bere (katlı örgü) ve kep (altı parçalı şapka), üstlerinden geçen gözlük kayışı: kaskc paketine girer (gear/kaskc.py PARTS). Bas haritasından (θ: 0 ön, + sürücünün solu; φ: yükseliş) okunan saçlı deri + pay.
Kare (0..1), JS: src/models/gear/bere.js. kep: üstte tepe (θ boyuna, ön ortada), sol altta siperlik. bere: örgü, yalnız etiketin resmi vardır."""
import numpy as np
import shapely
from scipy.ndimage import gaussian_filter, map_coordinates
from jf import body as B, fast, mesh as M, sdf as S
from jf.soft import SPart
from gear import kabuk as K, yuz
from gear.gozluk import KH, KULAK_DAR

O, sm = np.array([0, 1.655, .043]), K.sm
TEPE, SIPER, ETIKET = (.004, .470, .992, .526), (.004, .004, .455, .390), (.55, .10, .20, .10)  # kepin açılmış tepesi, siperliği; berenin etiketi
SPX, SPZ = .100, (.075, .245)  # siperlik karesinin kapsadığı alan (±x, z)
SIP = [(-.0700, .095), (-.0720, .126), (-.0675, .160), (-.0500, .1930), (-.0260, .2095), (0, .2140), (.0260, .2095), (.0500, .1930), (.0675, .160), (.0720, .126), (.0700, .095)]


class Bas:
    """Saçlı derinin yarıçap haritası (ense çukuru yumuşatılmış; kulak dışarıda)."""
    def __init__(self, Kf):
        self.th = np.linspace(-np.pi, np.pi, 97)[:-1]; self.ph = np.radians(np.linspace(-56, 90, 60)); from gear.koruma import rays, far_hit, fill; I = rays(*Kf.ten); G = np.array([fill(far_hit(I, np.tile(O, (96, 1)), self.d(self.th, np.full(96, p)), .15)) for p in self.ph])
        md = ['nearest', 'wrap']; G = np.maximum(G, gaussian_filter(G, [2, 2.5], mode=md)); self.G = gaussian_filter(G, [1.6, 1.8], mode=md); self.G[-1] = self.G[-1].mean()
    @staticmethod
    def d(t, p): return np.stack([np.cos(p) * np.sin(t), np.sin(p), np.cos(p) * np.cos(t)], 1)
    def r(self, t, p): return map_coordinates(self.G, [np.clip((np.asarray(p) - self.ph[0]) / (self.ph[1] - self.ph[0]), 0, 59), ((np.asarray(t) + np.pi) / (2 * np.pi) * 96) % 96], order=1, mode='grid-wrap')
    def P(self, t, p, off): t, p = np.asarray(t, float), np.asarray(p, float); return O + self.d(t, p) * (self.r(t, p) + off)[:, None]
    def edge(self, t, y, off):
        """Verilen yükseklikteki kenarın yükseliş açısı."""
        p = np.zeros(len(t))
        for _ in range(12): p = np.arcsin(np.clip((y - O[1]) / (self.r(t, p) + off), -.9, .9))
        return p


def izgara(G, closed=True, uv=None):
    """(m sıra × n sütun) nokta ızgarası -> ağ (kapalıysa sütunlar başa döner, dikişte uv için köşe çiftlenir), uv."""
    if closed: G = np.concatenate([G, G[:, :1]], 1)
    m, n = G.shape[:2]; I = np.arange(m * n).reshape(m, n); T = np.concatenate([np.stack([I[:-1, :-1], I[:-1, 1:], I[1:, 1:]], -1).reshape(-1, 3), np.stack([I[:-1, :-1], I[1:, 1:], I[1:, :-1]], -1).reshape(-1, 3)]); V = G.reshape(-1, 3); a = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1); T = T[a > 1e-11]
    Q = np.round(V * 1e6).astype(np.int64); _, i, inv = np.unique(Q, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); N = B.normals(V[i], inv[T])[inv]; return (V, N, T), None if uv is None else np.asarray(uv).reshape(-1, 2)
def disa(m, c=O): v, n, t = m; return m if np.sign(((v - c) * n).sum(1).mean()) > 0 else (v, -n, t[:, ::-1])
def cevre(t, on, yan, arka): a = np.abs(t); return gaussian_filter(np.interp(a, [0, .75, 1.45, 2.1, np.pi], [on, on - (on - yan) * .42, yan, yan - (yan - arka) * .72, arka]), 5, mode='wrap')


def bere(H):
    """Katlı örgü bere: alında saç sınırının altında, kulakların üst yarısını örter, ensede iner; tepeye yakın oturur."""
    S0 = Bas(yuz.Kafa(yuz.biciml(H))); p = SPart('bere', H.rig); p.opt = {'ilk': 1, 'scale': [.6, 1.0, .8, .8], 'floor': .34, 'calm': 2, 'alone': True}; R0 = .095; cuff = .054
    for keep, n, prof, ss in ((1, 72, [(.018, .0014), (.002, .0020), (-.0014, .0048), (-.0006, .0086), (.0040, .0108), (.018, .0116), (.036, .0118), (.0505, .0112), (.0545, .0094), (.0550, .0062)], [.0480, .0590, .0680, .0770, .0860, .0950, .1060, .1170, .1270, .1350, .1400]),
                              (7, 30, [(.004, .0020), (-.0010, .0070), (.0060, .0112), (.0480, .0116), (.0550, .0066)], [.0500, .0650, .0790, .0920, .1090, .1260, .1400]), (5, 16, [(0, .0060), (.012, .0120), (.0500, .0120)], [.0480, .0900, .1150, .1400])):
        t = np.linspace(-np.pi, np.pi, n + 1)[:-1]; pe = S0.edge(t, np.interp(t, *(lambda u: (u, cevre(u, 1.6880, 1.6420, 1.6080)))(np.linspace(-np.pi, np.pi, 97)[:-1]), period=2 * np.pi), .008); L = .5 * np.pi * R0 * .92
        def off(q):  # gövde: arkaya doğru bollaşır, tepede büzgü
            k = sm((q - np.radians(24)) / np.radians(60)); b = .5 - .5 * np.cos(t); fold = sm((q - np.radians(52)) / np.radians(26)); return .0064 + .0090 * k + .0070 * b * np.exp(-((q - np.radians(58)) / .42) ** 2) + (.0018 * fold * np.cos(9 * t) * (1 - sm((q - np.radians(82)) / np.radians(8))) if keep == 1 else 0)
        def row(s, o): k = np.clip((s - cuff) / (L - cuff), 0, 1); q = pe + s / R0 if s < cuff else (pe + cuff / R0) * (1 - k) + np.pi / 2 * k; return S0.P(t, q, off(q) if callable(o) else o)
        uv = lambda ss: np.stack([np.tile(np.r_[t, np.pi] * R0 + .4, (len(ss), 1)), np.tile(np.asarray(ss)[:, None], (1, n + 1))], -1); add = lambda m, mat, u: p.add(disa(m), mat, keep, w='head', uv=u, flex=0)
        m, u = izgara(np.array([row(max(s, -.002), o) for s, o in prof]), uv=uv([s for s, _ in prof])); add(m, 'knit', u); ss = np.array(ss); G = np.array([row(min(s, L), off) for s in ss]); G[-1] = G[-1].mean(0); U = uv(ss)
        m, u = izgara(G, uv=U); add(m, 'knit', u)
        if keep == 5: continue
        T0 = np.radians(38); pt = np.interp(T0, t, pe); lift = lambda q: S0.P(T0 + q[:, 0] / R0, pt + q[:, 1] / R0, .0130); a, b, rim, q = fast.sheet(shapely.box(-.018, .016, .018, .036).buffer(-.001).buffer(.001), lift, .0012, .009 if keep == 1 else .018, 2); x, y, w, h = ETIKET  # örgü etiket
        p.add(disa(a if ((a[1] * (a[0] - O)).sum(1).mean() > 0) else b), 'label', keep, w='head', uv=np.stack([x + (q[:, 0] + .018) / .036 * w, y + (q[:, 1] - .016) / .020 * h], 1)); keep == 1 and p.add(rim, 'label', 1, w='head', uv=np.tile([x + .004, y + .004], (len(rim[0]), 1)))
    return p


def kep(H):
    """Altı parçalı şapka. alt 'ters': gözlükle giyilen ters kep; aynı ağ başın çevresinde yarım tur döner, siperlik enseye iner, alın kenarı gözlük çerçevesinin üstünde kalır.
    2. ve 3. düzey ayrı, seyrek ızgaradır: sadeleştirici alında açıkta kalan kenarı basamaklıyordu."""
    S0 = Bas(yuz.Kafa(yuz.biciml(H))); n = 96; t = np.linspace(-np.pi, np.pi, n + 1); p = SPart('kep', H.rig); p.opt = {'ilk': 1, 'scale': [1.0, 1.2, .05, .05], 'floor': .30, 'calm': 1, 'alone': True}; Poly = shapely.Polygon
    seam = lambda a: np.min([np.abs(np.arctan2(np.sin(a - s), np.cos(a - s))) for s in np.radians([0, 60, 120, 180, -120, -60])], 0)
    def off(k, a, dikis): f = np.exp(-(a / .85) ** 4); g = k * k * (3 - 2 * k); return .0060 + .0120 * g + .0135 * f * np.exp(-((k - .42) / .26) ** 2) + .0045 * (1 - f) * np.exp(-((k - .45) / .3) ** 2) - dikis * np.exp(-(seam(a) * .095 * np.cos(k * 1.45) / .0022) ** 2) * (k < .93)
    # siperlik: tepenin ön kenarından ileri uzanan, yanlara kıvrılan ince levha (kepin kendi uzayında; P düz kepin kenarından çizilir)
    a = np.radians(np.linspace(-66, 66, 45)); out = S.curve([(x, z, 0) for x, z in SIP], 60)[:, :2]; hold = {}; line = lambda c, m: np.stack([np.interp(np.linspace(0, 1, m + 1), np.linspace(0, 1, len(c)), q) for q in np.asarray(c).T], 1)
    def form(tur, on, yan, arka, egim):
        """tur: kepin başın üstünde döndüğü açı; on, yan, arka: kenarın başın önünde, yanında, arkasındaki yüksekliği; egim: siperliğin inişi. -> [(ağ, malzeme, keep, uv)]"""
        h = t + tur; c = np.array([-1, 1, -1]) if tur else np.ones(3); turn = lambda q: (q - [0, 0, O[2]]) * c + [0, 0, O[2]]; L = []
        pe = S0.edge(h[:-1], cevre(np.arctan2(np.sin(h[:-1]), np.cos(h[:-1])), on, yan, arka), .006); pe = np.r_[pe, pe[0]]; x, y, w, hh = TEPE
        for keep, ad, ks, dikis, ast in ((1, 1, np.r_[0, .012, np.linspace(.05, .93, 16), .97, 1], .0011, ((0, .0060), (-.0010, .0040), (.0006, .0020), (.024, .0012))), (7, 3, np.array([0, .15, .3, .45, .6, .75, .89, 1]), 0, ((.0015, .0050), (.024, .0012))), (5, 4, np.array([0, .24, .46, .66, .84, 1]), 0, ())):
            H_, P_, T_ = h[::ad], pe[::ad], t[::ad]; j = len(T_); G = np.array([S0.P(H_, P_ + (np.pi / 2 - P_) * k, off(k, T_, dikis)) for k in ks]); G[-1] = G[-1].mean(0); m, u = izgara(G, False, np.stack([np.tile(x + (T_ / (2 * np.pi) + .5) * w, (len(ks), 1)), np.tile((y + ks * hh)[:, None], (1, j))], -1)); N = m[1]; e = np.arange(len(ks)) * j; N[e] = N[e + j - 1] = M.unit(N[e] + N[e + j - 1])
            L += [(disa(m), 'canvas', keep, u)] + ([(disa(izgara(np.array([S0.P(H_, P_ + s / .098, o) for s, o in ast]), False)[0]), 'liner', keep, None)] if ast else []); hold.setdefault('g', G[-1][0]); top = G[-1][0]
        m = M.solid(S.ellipsoid(hold['g'] + [0, .0006, 0], (.0078, .0042, .0078)), .0020); L.append(((m[0] + top - hold['g'], *m[1:]), 'canvas', 1, np.tile([x + .02, y + hh * .5], (len(m[0]), 1))))
        ex, ey, ez = turn(S0.P(a + tur, np.interp(a, t, pe) + .004, .0044)).T; hold.setdefault('e', np.c_[ex, ez]); z0 = lambda q: np.interp(q, *hold['e'].T); x, y, w, hh = SIPER; uv = lambda q: np.stack([x + (q[:, 0] / SPX + 1) / 2 * w, y + (q[:, 1] - SPZ[0]) / (SPZ[1] - SPZ[0]) * hh], 1); kenar = lambda m: np.tile([x + w / 2, y + hh * .55], (len(m[0]), 1))
        def lift(q): X = np.clip(q[:, 0], ex[0], ex[-1]); d = np.maximum(q[:, 1] - z0(X), 0); return turn(np.stack([q[:, 0], np.interp(X, ex, ey) + .0010 - egim * d - .8 * d * d - 1.9 * q[:, 0] ** 2 * sm(d / .045), q[:, 1] + np.interp(X, ex, ez) - z0(X)], 1))
        a_, b_, rim, q = fast.sheet(Poly(np.vstack([out, hold['e'][::-1]])).buffer(0), lift, .0032, .0070, 3); up, dn = (a_, b_) if a_[1][:, 1].mean() > 0 else (b_, a_); L += [(up, 'canvas', 1, uv(q)), (dn, 'padB', 1, None), (rim, 'canvas', 1, kenar(rim))]
        for keep, m_, ds in ((7, 14, [0, .5, 1]), (5, 10, [0, 1])):
            i, o = line(hold['e'], m_), line(out, m_); Q = np.array([i + (o - i) * d for d in ds]); (V, N, T), _ = izgara(lift(Q.reshape(-1, 2)).reshape(len(ds), -1, 3), False); N, T = (N, T) if N[:, 1].mean() > 0 else (-N, T[:, ::-1]); W = [(V + s * N).reshape(len(ds), -1, 3) for s in (.0016, -.0016)]; tur_ = lambda A: np.vstack([A[:-1, 0], A[-1], A[-2::-1, -1]])
            rim = disa(izgara(np.array([tur_(A) for A in W]), False)[0]); L += [((V + .0016 * N, N, T), 'canvas', keep, uv(Q.reshape(-1, 2))), ((V - .0016 * N, -N, T[:, ::-1]), 'padB', keep, None), (rim, 'canvas', keep, kenar(rim))]
        return L
    for (m, mat, keep, uv), (q, *_) in zip(form(0, 1.6900, 1.6560, 1.6200, .10), form(np.pi, 1.6960, 1.6560, 1.6250, .10)): p.add(m, mat, keep, w='head', uv=uv, alt={'ters': q[:2]})
    return p


def kayis(H, ad):
    p = SPart(ad + '.kayis', H.rig); p.opt = {'ilk': 1, 'scale': [.3, .3, .2, .2], 'floor': .3, 'alone': True, 'own': True}
    from gear.koruma import rays, far_hit; q = (bere if ad == 'bere' else kep)(H); v, n, t, m, k = q.arrays()[:5]; v = q.soft()[-1]['ters'][0] if ad == 'kep' else v; from jf.soft import MID; T = t[(k[t[:, 0]] == 1) & (m[t[:, 0]] != MID['label'])]; hv, ht = yuz.Kafa(yuz.biciml(H)).ten; I = rays(np.vstack([v, hv]), np.vstack([T, ht + len(v)])); a, y, e = np.radians(np.linspace(-180, 180, 181)), np.linspace(1.585, 1.735, 61), .02
    A, Y = np.meshgrid(a, y, indexing='ij'); d = np.stack([np.sin(A), 0 * A, np.cos(A)], -1).reshape(-1, 3); G = far_hit(I, np.stack([0 * A, Y, 0 * A + e], -1).reshape(-1, 3), d, .17).reshape(A.shape); G = gaussian_filter(np.maximum(G, gaussian_filter(np.nan_to_num(G, nan=.08), [1.5, 2], mode=['wrap', 'nearest'])), [1, 1.5], mode=['wrap', 'nearest'])  # siperlik yüksekte kalır: kayış altından geçer
    f = lambda P: np.hypot(P[:, 0], P[:, 2] - e) - map_coordinates(G, [(np.arctan2(P[:, 0], P[:, 2] - e) + np.pi) / (2 * np.pi) * 180, np.clip((P[:, 1] - y[0]) / (y[1] - y[0]), 0, 60)], order=1, mode='nearest')
    return K.kayis(p, f, [(-.08, 1.6620), (-.04, 1.6650), (.02, 1.6640), (.07, 1.6530), (.097, 1.6435)], KULAK_DAR, KH, .0020)


PARTS = {'bere': bere, 'kep': kep, **{k + '.kayis': (lambda H, k=k: kayis(H, k)) for k in ('bere', 'kep')}}
META = {'sip': [[round(float(a), 4), round(float(b), 4)] for a, b in S.curve([(x, z, 0) for x, z in SIP], 40)[:, :2]], 'tepe': TEPE, 'kepsiper': SIPER, 'spx': SPX, 'spz': SPZ, 'etiket': ETIKET}
