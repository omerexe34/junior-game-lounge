"""Sırt çantası, bel çantası ve boyunluk. sirt: küçük enduro çantası (hortum ve göğüs kayışı; bel kayışı yok: bol formanın üstünde havada kalıyordu), bel: kemerli bel çantası (matarası yanında), boyun: omuzlara oturan boyunluk.
Hepsi formanın üstüne giyilir; alt 'zirh': altında göğüslük (boyunlukta ayrıca çanta askısı) varken bir kat dışarıda durur. Bel kemerinin altında kumaşı oyun sıkar: meta.bel, gövdenin o yükseklikteki yarıçapları (rider-build.js).
Amblem kendi karesindedir (0..1); gerisi düz renktir. JS: src/models/gear/canta.js."""
import numpy as np
import shapely
from scipy.ndimage import gaussian_filter
from jf import body as B, fast, mesh as M, sdf as S
from jf.soft import SPart
from gear.koruma import Govde, Omuz, RO, levha, poly, shape, sm

KAYNAK = ('gear/koruma.py',)
Poly = shapely.Polygon
KAY = .017  # 'zirh': altındaki plakalar için ek uzaklık


class Topla:
    """add(ağ, malzeme, ağırlık, keep, uv, both) çağrılarını biriktirir; iki uzaklıkla kurulup alt biçim çıkarılır."""
    def __init__(self): self.L = []
    def __call__(self, m, mat, w='chest', keep=0, uv=None, both=False): self.L.append((m, mat, w, keep, uv, both))
def parca(ad, R, kur, opt):
    p = SPart(ad, R); p.opt = {'floor': .16, 'alone': True, **opt}; a, b = Topla(), Topla(); kur(a, 0.); kur(b, KAY)
    for (m, mat, w, k, uv, both), (m2, *_) in zip(a.L, b.L):
        w = np.tile(w, (len(m[0]), 1)) if isinstance(w, np.ndarray) and w.ndim == 1 else w; (p.both if both else p.add)(m, mat, k, w=w, uv=uv, alt={'zirh': (m2[0], m2[1])})
    return p


def yuz(f, x, y, z0=-.34, z1=-.05):
    """Kütlenin arkaya bakan yüzü: (x, y) doğrultusunda en arkadaki z ve oradaki normal."""
    z = np.linspace(z0, z1, 291); d = f(np.stack([np.full(291, x), np.full(291, y), z], 1)); i = int(np.argmax(d < 0)); q = np.array([x, y, z[i] if (d < 0).any() else np.nan]); return q
def boyunca(f, P, n=40, d=.0006, z0=-.34):
    """Yüzeyde (x, y) çizgisini izleyen yol."""
    C = S.curve([(x, y, 0) for x, y in P], n)[:, :2]; return np.array([yuz(f, x, y, z0) - [0, 0, d] for x, y in C])
def otur(f, P, d=0.):
    """Noktaları kütlenin yüzünden d uzaklığa oturtur -> (yer, normal)."""
    P = np.array(P, float)
    for _ in range(12): g = S.grad(f, P); P -= ((f(P) - d) / np.maximum((g * g).sum(1), .2))[:, None] * g
    return P, M.unit(S.grad(f, P))
def seritle(f, P, w, t, d): Q, n = otur(f, S.curve(P, 18), d); return M.sweep(Q, 1, section=SERIT(w, t), up=n[0])
SERIT = lambda w, t: [(-t / 2, -w / 2), (t / 2, -w / 2), (t / 2, w / 2), (-t / 2, w / 2)]
def kayma(m, d): return (m[0] + np.array([0, 0, -d]), m[1], m[2])
def amblem(f, c, w, h, d=.0014):
    """Yüzeye oturan yumuşak köşeli dikdörtgen amblem; uv karenin tamamı. Arkadan bakana göre düz."""
    P = shapely.box(-w + .004, -h + .004, w - .004, h - .004).buffer(.004); y0 = [yuz(f, c[0], c[1] + e) for e in (-h * .8, h * .8)]; z = lambda u, v: y0[0][2] + (y0[1][2] - y0[0][2]) * (v + h * .8) / (h * 1.6)
    lift = lambda q: np.stack([c[0] - q[:, 0], c[1] + q[:, 1], z(q[:, 0], q[:, 1]) - d], 1); a, b, rim, Q = fast.sheet(P, lift, .0018, .012, 2)
    if a[1][:, 2].mean() > 0: a = b
    return a, rim, np.stack([(Q[:, 0] + w) / (2 * w), (Q[:, 1] + h) / (2 * h)], 1)


GOVDE = [(0, 1.401), (.052, 1.400), (.086, 1.386), (.104, 1.340), (.114, 1.260), (.116, 1.180), (.107, 1.118), (.086, 1.092), (0, 1.088)]
CEP = [(0, 1.288), (.058, 1.286), (.084, 1.272), (.092, 1.220), (.092, 1.160), (.084, 1.122), (.062, 1.108), (0, 1.106)]
UST = [(0, 1.384), (.046, 1.383), (.070, 1.370), (.080, 1.336), (.078, 1.314), (.060, 1.306), (0, 1.306)]
def sirt(H):
    G, Om, R = Govde(H), Omuz(H), H.rig; K = G.back()
    egik = lambda y: np.interp(y, [1.08, 1.18, 1.27, 1.36, 1.42], [-.084, -.098, -.108, -.110, -.096])  # sırtın eğrisi: çantanın iç yüzü
    def kutle(P, a, b, r):  # sırt eğrisine göre bükülmüş, dışı bombeli kalıp
        Q = shape(P, .004); f = fast.prism(Q, -b, -a, 'z', r); g = lambda p: f(np.stack([p[:, 0], p[:, 1], p[:, 2] - egik(p[:, 1]) + 1.9 * p[:, 0] ** 2 * -1], 1)); lo, hi = f.lo.copy(), f.hi.copy(); lo[2] -= .135; hi[2] += .0; return S.S(g, lo, hi)
    ana = kutle(GOVDE, 0, .070, .024); cep = kutle(CEP, .040, .097, .017); ust = kutle(UST, .040, .086, .014)
    dik = S.cut(ana, *[S.S(lambda p, y=y: np.hypot(p[:, 1] - y - .10 * p[:, 0] ** 2, np.minimum(p[:, 2] - egik(p[:, 1]) + .069, 0)) - .0016, ana.lo, ana.hi) for y in (1.297,)], k=.001)
    M0 = [M.solid(dik, .0030), M.solid(cep, .0028), M.solid(ust, .0028)]; hepsi = S.union(ana, cep, ust)
    arka = M.solid(kutle([(u * .86, 1.245 + (y - 1.245) * .90) for u, y in GOVDE], -.012, .004, .006), .0036)
    fer = [boyunca(cep, [(-.070, 1.232), (-.060, 1.262), (-.030, 1.268), (0, 1.269), (.030, 1.268), (.060, 1.262), (.070, 1.232)]), boyunca(ust, [(-.058, 1.330), (-.044, 1.361), (0, 1.366), (.044, 1.361), (.058, 1.330)]), otur(ana, S.curve([(1.12 * x, y + .012 * (y > 1.38), egik(y) - .046) for x, y in [(.112, 1.190), (.112, 1.270), (.103, 1.345), (.080, 1.392), (.040, 1.404), (0, 1.405), (-.040, 1.404), (-.080, 1.392), (-.103, 1.345), (-.112, 1.270), (-.112, 1.190)]], 70), .0002)[0]]
    am = amblem(cep, (0, 1.190), .044, .0185); chest = 'chest'; up = lambda P, w, t, mat_up=(0, 0, 1): M.sweep(P, 1, section=SERIT(w, t), up=mat_up)
    def kur(add, d):
        k = d * 1.15; [add(kayma(m, k), a, chest) for m, a in zip(M0, ('canvas', 'canvas', 'leather'))]; add(kayma(arka, k), 'mesh', chest, 3)
        for P, mat in zip(fer, ('dark', 'dark', 'dark')): add(kayma(M.sweep(P, .0021, 6), k), mat, chest, 1)
        for f, x, y in ((cep, .071, 1.228), (ust, .059, 1.327)):  # fermuar çekecekleri
            q = yuz(f, x, y); add(kayma(M.solid(S.box(q + [0, -.011, -.003], (.0042, .0135, .0022), r=.0018), .0016), k), 'leather', chest, 2)
        a, rim, uv = am; add(kayma(a, k), 'label', chest, 0, uv); add(kayma(rim, k), 'dark', chest, 1)
        for y, y2 in ((1.300, 1.292), (1.150, 1.140)):  # yan sıkıştırma kayışları
            P = [yuz(hepsi, .066, y2), yuz(hepsi, .088, (y + y2) / 2), [.119, y, egik(y) - .060], [.121, y, egik(y) - .040], [.121, y, egik(y) - .012]]; add(kayma(seritle(hepsi, P, .0145, .0018, .0008), k), 'strap', chest, 1, None, True); c, n = otur(hepsi, [[.114, y, egik(y) - .064]], .0020); n = n[0]; e = np.array([0, 1., 0]); add(kayma(M.rot(M.solid(S.box((0, 0, 0), (.0085, .0105, .0026), r=.0018), .0016), np.stack([np.cross(e, n), e, n], 1), c[0]), k), 'buckle', chest, 1, None, True)
        add(kayma(M.sweep(S.curve([(-.020, 1.398, egik(1.4) - .012), (-.014, 1.416, egik(1.4) - .016), (0, 1.4205, egik(1.4) - .018), (.014, 1.416, egik(1.4) - .016), (.020, 1.398, egik(1.4) - .012)], 16), 1, section=SERIT(.013, .0026), up=(0, 1, .2)), k), 'strap', chest, 1)
        # omuz askısı: köpüklü kısım omzun üstünden göğse iner, sonra ince kayış koltuk altından çantanın dibine
        L = .30; hw = lambda s: 1 - .10 * np.exp(-((s - .5) / .22) ** 2); T = type('L', (), {'P': staticmethod(lambda u, w, o: Om.P(np.asarray(u) / L, w * hw(np.asarray(u) / L) - .004, o))}); of = .0165 + d
        levha(add, T, poly([(.012, -.0215), (.93 * L, -.0235), (.93 * L, .0235), (.012, .0215)], .004), lambda u, w: of + .0014 * np.cos(w / .0235 * np.pi / 2), .0090, 'mesh', res=.0090, wrap=4, both=True, back='mesh'); levha(add, T, shapely.box(.030, -.0110, .255, .0110), of + .0058, .0018, 'leather', res=.0100, wrap=2, both=True, kaldir=.0012)
        yol = shapely.LineString([(.0868, 1.372), (.0920, 1.335), (.1020, 1.296)]).buffer(.0185, cap_style='round'); levha(add, G, yol, of - .0006, .0085, 'mesh', res=.0090, wrap=4, both=True, back='mesh')
        ince = S.curve([(.1010, 1.300, 0), (.1130, 1.258, 0), (.1380, 1.205, 0), (.1850, 1.160, 0), (.2500, 1.132, 0), (.3150, 1.126, 0), (.3560, 1.126, 0)], 40)[:, :2]; levha(add, G, shapely.LineString(ince).buffer(.0068, cap_style='flat'), lambda u, y: of - .003 + .004 * np.exp(-((u - .101) / .02) ** 2), .0020, 'strap', res=.0090, wrap=2, both=True, kaldir=.0030)
        # göğüs kayışı ve tokası
        levha(add, G, shapely.box(-.082, 1.3060, .082, 1.3180), of + .0050, .0020, 'strap', res=.0090, wrap=2, kaldir=.0030); c = G.P(np.array([0.]), np.array([1.312]), of + .0075)[0]; add(M.move(M.solid(S.union(S.box((-.010, 0, 0), (.0110, .0098, .0040), r=.0026), S.box((.0120, 0, 0), (.0095, .0080, .0034), r=.0022), k=.001), .0016), c), 'buckle', chest, 1)
        # su hortumu: sağ omuzdan aşağı, askının üstünde; ucunda ağızlık
        P = np.array([[.030, 1.396, egik(1.396) - .020 - k], [.056, 1.408, egik(1.40) - .014 - k], *Om.P(np.array([.80, .62, .50, .38, .24, .12]), np.full(6, -.004), of + .0110), *G.P(np.array([.0890, .0900]), np.array([1.330, 1.290]), of + .0110)]); C = S.curve(P, 60); add(M.mirror(M.sweep(C, .0046, 8)), 'rubber', chest, 1); add(M.mirror(M.sweep(C[::4], .0052, 5)), 'rubber', chest, 4); e = M.unit(C[-1] - C[-4]); add(M.mirror(M.rod(C[-1] - e * .002, C[-1] + e * .020, .0066, .0060, 14)), 'leather', chest, 3); add(M.mirror(M.rod(C[-1] + e * .019, C[-1] + e * .033, .0046, .0052, 12)), 'label', chest, 1)
    return parca('sirt', R, kur, {'scale': [3.4, 2.6, 1.7, 1.35]})


BY = 1.036  # bel kemerinin yüksekliği
def bel(H):
    G, R = Govde(H), H.rig; r0 = lambda y: float(G.back().P(np.array([0.]), np.array([y]), 0)[0][2]); z0 = r0(BY); w = np.zeros(R.n); w[R('spine')] = .75; w[R('pelvis')] = .25
    CB = [(0, 1.088), (.070, 1.087), (.104, 1.076), (.118, 1.050), (.118, 1.014), (.104, .986), (.074, .974), (0, .972)]; CP = [(0, 1.062), (.050, 1.061), (.068, 1.050), (.072, 1.026), (.066, .996), (.048, .984), (0, .983)]
    def kutle(P, a, b, r): f = fast.prism(shape(P, .004), -b, -a, 'z', r); lo, hi = f.lo.copy(), f.hi.copy(); lo[2] += z0 - .02; hi[2] += z0 + .07; return S.S(lambda p: f(np.stack([p[:, 0], p[:, 1], p[:, 2] - z0 - 3.2 * p[:, 0] ** 2 + .06 * (1.03 - p[:, 1])], 1)), lo, hi)
    ana = kutle(CB, .012, .068, .020); cep = kutle(CP, .046, .088, .014); M0 = [M.solid(ana, .0028), M.solid(cep, .0026)]; arka = M.solid(kutle([(u * .9, 1.03 + (y - 1.03) * .86) for u, y in CB], .001, .020, .006), .0034)
    fer = [boyunca(ana, [(-.098, 1.050), (-.078, 1.074), (0, 1.0775), (.078, 1.074), (.098, 1.050)], 40), boyunca(cep, [(-.056, 1.032), (-.044, 1.0500), (0, 1.0525), (.044, 1.0500), (.056, 1.032)], 30)]; am = amblem(cep, (0, 1.012), .036, .0150)
    def kur(add, d):
        k = d * 0; [add(m, a, w) for m, a in zip(M0, ('canvas', 'leather'))]; add(arka, 'mesh', w, 3)
        for P in fer: add(M.sweep(P, .0021, 6), 'dark', w, 1)
        q = yuz(ana, .097, 1.046); add(M.solid(S.box(q + [0, -.011, -.003], (.0042, .0135, .0022), r=.0018), .0016), 'leather', w, 2); a, rim, uv = am; add(a, 'label', w, 0, uv); add(rim, 'dark', w, 1)
        of = .0150; levha(add, G, poly([(.255, BY - .013), (.255, BY + .013), (.330, BY + .030), (.375, BY + .034), (.375, BY - .040), (.330, BY - .030)], .005), of + .0030, .0080, 'mesh', w, res=.0100, wrap=3, both=True); levha(add, G, poly([(.262, BY - .0085), (.262, BY + .0085), (.345, BY + .0110), (.345, BY - .0110)], .002), of + .0082, .0020, 'leather', w, res=.0110, wrap=2, both=True, kaldir=.0014)
        levha(add, G, shapely.box(-.272, BY - .0115, .272, BY + .0115), of + .0016, .0022, 'strap', w, res=.0110, wrap=2, kaldir=.0016); c = G.P(np.array([0.]), np.array([BY]), of + .0050)[0]; add(M.move(M.solid(S.union(S.box((-.013, 0, 0), (.0150, .0155, .0050), r=.0034), S.box((.0155, 0, 0), (.0125, .0130, .0042), r=.0030), k=.001), .0018), c), 'buckle', w, 1)
        # sağ yanda eğik matara: kılıf, gövde, kapak
        b0, dr = np.array([-.106, .974, z0 - .046]), M.unit(np.array([-.20, .96, -.06])); add(M.rod(b0, b0 + dr * .078, .0345, .0350, 26, .004), 'canvas', w); add(M.rod(b0 + dr * .076, b0 + dr * .083, .0358, .0358, 26, .001), 'leather', w, 3); pr = [(0, 0), (0, .029), (.012, .0325), (.110, .0325), (.117, .0290), (.126, .0290), (.133, .0325), (.146, .0325), (.156, .0270)]; add(M.lathe([(r, x) for x, r in pr], b0 + dr * .010, dr, 26), 'plate', w); add(M.lathe([(.0285, .153), (.0285, .168), (.0250, .171), (.0100, .172), (.0090, .186), (0, .187)], b0 + dr * .010, dr, 22), 'plateB', w)
    return parca('bel', R, kur, {'scale': [3.2, 2.5, 1.7, 1.3]})


def boyun(H):
    G, R = Govde(H), H.rig; G.G = gaussian_filter(G.G, [7, 5], mode=['nearest', 'wrap']); K = G.back()
    A = np.radians(np.arange(0, 360, 7.5)); f = (1 - np.cos(A)) / 2  # 0 ön, 1 arka
    def halka(d, out=0., up=0.):
        x = (.1035 + out) * np.sin(A); z = np.where(np.cos(A) > 0, .106 + out, .088 + out) * np.cos(A) + .004; y = np.interp(f, [0, .18, .40, .55, .75, 1], [1.4460, 1.4660, 1.5010, 1.5080, 1.4980, 1.4860]) + up + d * np.interp(f, [0, .4, .6, 1], [.45, .62, .62, .45]); return np.stack([x, y, z], 1)
    ust = [(-.019, -.0035), (-.017, .0050), (-.0110, .0085), (.0110, .0085), (.0185, .0040), (.0205, -.0035)]; alt = [(-.0165, -.0135), (-.0205, -.0085), (-.0200, -.0025), (.0200, -.0025), (.0215, -.0075), (.0170, -.0140)]
    def supur(C, sec, mat, add, keep):  # kesit: (dışa, yukarı)
        n = len(C); T = M.unit(np.roll(C, -1, 0) - np.roll(C, 1, 0)); O = np.stack([C[:, 0], 0 * C[:, 0], C[:, 2] - .004], 1); O = M.unit(O - (O * T).sum(1)[:, None] * T); U = np.cross(T, O); U *= np.sign(U[:, 1:2]); s, sn, E = M._crease(sec, True, 40); m = len(s); V = (C[:, None] + s[None, :, :1] * O[:, None] + s[None, :, 1:] * U[:, None]).reshape(-1, 3); N = (sn[None, :, :1] * O[:, None] + sn[None, :, 1:] * U[:, None]).reshape(-1, 3); F = []
        for i in range(n):
            j = (i + 1) % n
            for p, q in E: F += [(i * m + p, i * m + q, j * m + q), (i * m + p, j * m + q, j * m + p)]
        add(M._outward(V, N, np.array(F, int)), mat, 'chest', keep)
    def kur(add, d):
        C = halka(d); supur(C, ust, 'plate', add, 0); supur(C, alt, 'pad', add, 0); dis = halka(d, .0045, .0068); i = (np.degrees(A) > 25) & (np.degrees(A) < 155); L = C[i] + np.array([0, .0092, 0]); add(M.sweep(L, 1, section=SERIT(.0085, .0014), up=(0, 1, 0)), 'plateB', 'chest', 1, None, True)
        for s in (1, -1):  # yan menteşeler ve vidaları
            c = np.array([s * (.1035 + .017), float(np.interp(.5, [.40, .55], [1.5020, 1.5080])) + .001 + d * .62, .004]); add(M.rot(M.bolt((0, 0, 0), (0, 0, 1), .0062, kind='dome', seg=16), np.stack([(0, 0, -s), (0, 1, 0), (s, 0, 0)], 1).astype(float), c), 'metal', 'chest', 1)
        of = .0200 + d; on = shape([(0, 1.436), (.030, 1.434), (.046, 1.420), (.050, 1.392), (.040, 1.346), (.026, 1.318), (0, 1.312)], .004); D = fast.flat(on, .001, .02); g = lambda u, y: of + .0030 * sm(-D(u, y) / .007) + .0020 * np.exp(-(u / .008) ** 2)
        levha(add, G, on, lambda u, y: of - .0065, .0085, 'pad', res=.0095, wrap=3, back='pad'); levha(add, G, on.buffer(-.0020), g, .0034, 'plate', res=.0068, wrap=3, pah=(.0022, .0045, .0068)); levha(add, G, shape([(0, 1.406), (.020, 1.405), (.030, 1.392), (.024, 1.352), (.013, 1.336), (0, 1.333)], .003), lambda u, y: g(u, y) + .0030, .0024, 'plateB', res=.0075, wrap=2, kaldir=.0014)
        ar = shape([(0, 1.486), (.030, 1.484), (.043, 1.462), (.036, 1.412), (.024, 1.360), (.020, 1.290), (.015, 1.262), (0, 1.256)], .004); Da = fast.flat(ar, .001, .02); ga = lambda u, y: of + .0026 * sm(-Da(u, y) / .007) + .012 * sm((y - 1.435) / .05); levha(add, K, ar, lambda u, y: of - .0065 + .012 * sm((y - 1.435) / .05), .0085, 'pad', res=.0095, wrap=3, back='pad'); levha(add, K, ar.buffer(-.0020), ga, .0034, 'plate', res=.0068, wrap=3, pah=(.0022, .0045, .0068))
        P, uv = shapely.box(-.0150, 1.4180, .0150, 1.4460).buffer(.002), None; levha(add, K, P, lambda u, y: ga(u, y) + .0026, .0018, 'label', res=.0100, wrap=2, uv=lambda q: np.stack([np.clip((q[:, 0] + .017) / .034, 0, 1), np.clip((q[:, 1] - 1.416) / .032, 0, 1)], 1))
    return parca('boyun', R, kur, {'scale': [2.8, 2.0, 1.5, 1.2]})


def corap(H, kisa=False):
    """Desenli çorap: bacağın yüzeyinden 3 mm dışarıda. ayak.py'deki düz çoraptan ayrıdır çünkü resmi vardır: dikiş bacağın iç yanındadır ve orada köşeler çifttir (u 0 ve 1), u=0,5 tam dış yandır; iki bacakta u ters akar, yazı ikisinde de düz okunur. uv metredir (EN 0,283)."""
    from trimesh import Trimesh; from trimesh.ray.ray_pyembree import RayMeshIntersector as RI; from gear.eldiven import near_w
    R, F = H.rig, H.F; leg = H.W[:, [R('shin', 0), R('foot', 0), R('toe', 0)]].sum(1) > .5; I = RI(Trimesh(H.V, B.tri(F[leg[F].all(1)]), process=False), scale_to_box=False); k = 28; th = np.pi + np.linspace(0, 2 * np.pi, k + 1)[:-1]
    p = SPart('corapk' if kisa else 'corap', R); p.opt = {'scale': [1.6, 1.6, 1.2, 1.0], 'floor': .3, 'alone': True}
    def tube(ys, out, mat):
        G = []
        for y in ys:
            c = np.array([np.interp(y, [.07, .25], [.172, .168]), y, np.interp(y, [.07, .25], [-.022, -.026])]); d = np.stack([np.cos(th), 0 * th, np.sin(th)], 1); loc, ir, _ = I.intersects_location(c + d * .12, -d, multiple_hits=False); r = np.full(k, .035); r[ir] = np.linalg.norm(loc - c, axis=1); r = np.minimum(r, .062); r = np.maximum(r, (r + np.roll(r, 1) + np.roll(r, -1)) / 3); G.append(c + d * (r + out(y))[:, None])
        G = np.array(G); m = len(G); A = np.arange(m * k).reshape(m, k); W = np.hstack([A, A[:, :1]]); D = np.arange(m * (k + 1)).reshape(m, k + 1); quad = lambda I2: np.concatenate([np.stack([I2[:-1, :-1], I2[:-1, 1:], I2[1:, 1:]], -1).reshape(-1, 3), np.stack([I2[:-1, :-1], I2[1:, 1:], I2[1:, :-1]], -1).reshape(-1, 3)])
        V, T, Td = G.reshape(-1, 3), quad(W), quad(D); q = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); o = V[T].mean(1) - [.170, 0, -.024]; o[:, 1] = 0
        if ((q * o).sum(1) < 0).mean() > .5: T, Td = T[:, ::-1], Td[:, ::-1]
        N = B.normals(V, T)[W.ravel()]; V = V[W.ravel()]; u = np.tile(np.arange(k + 1) / k, m); uv = lambda u: np.stack([u * EN, V[:, 1]], 1); c = np.array([.1745, 0, -.018]) + V * [0, 1, 0]
        p.both((V, N, Td), mat, w=near_w(H, V, 5), uv=uv(1 - u), uvr=uv(u), alt={'bot': (c + (V - c) * (1 - .28 * sm((.124 - V[:, 1:2]) / .018)), N)})
    if kisa: tube(np.linspace(.070, .142, 7), lambda y: .0024, 'knit'); return p
    tube(np.linspace(.070, .218, 14), lambda y: .0032, 'knit'); tube(np.array([.2165, .2180, .224, .232, .240, .2425, .2432]), lambda y: np.interp(y, [.2165, .218, .2425, .2432], [.0026, .0048, .0048, .0010]), 'knitB'); return p


EN = .283
PARTS = {'sirt': sirt, 'bel': bel, 'boyun': boyun, 'corap': corap, 'corapk': lambda H: corap(H, True)}
def META(P):
    H = B.Human(); G = Govde(H); ys = [.955, .985, 1.015, 1.045, 1.075, 1.105]; t = np.linspace(-np.pi, np.pi, 25)[:-1]; return {'bel': {'y': [ys[0], ys[1] - ys[0]], 'c': [round(float(v), 4) for v in G.c(np.array(ys))[:, 2]], 'r': [[round(float(v), 4) for v in G.r(np.full(24, y), t)] for y in ys]}}
WITH = {'gear.forma': ['uzun']}
VIEWS = {'arka': ((-.50, .22, -1.25), (0, 1.22, -.02), 26, 'chest'), 'on': ((.50, .15, 1.25), (0, 1.24, .02), 26, 'chest'), 'yan': ((1.3, .10, -.10), (.03, 1.24, -.02), 28, 'chest'), 'ust': ((-.45, .75, -.75), (0, 1.36, -.02), 24, 'chest')}
LOOK = {'canvas': ('#24272c', .85, 0, 0), 'leather': ('#e8641c', .8, 0, 0), 'label': ('#efece3', .5, 0, 0), 'mesh': ('#17181b', .95, 0, 0), 'strap': ('#0f1012', .9, 0, 0), 'plate': ('#1d2024', .4, 0, .3), 'plateB': ('#d9532c', .4, 0, .3), 'pad': ('#2b2e33', .92, 0, 0), 'rubber': ('#3a6ea8', .5, 0, .3), 'dark': ('#050506', .9, 0, 0), 'knit': ('#ece7db', .95, 0, 0), 'knitB': ('#c8502b', .95, 0, 0), 'cloth': ('#c9cdd2', .85, 0, 0)}
