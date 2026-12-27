"""Kediler ve martı: uzaklık alanından yontulur, tüy deseni boyanır; hayvan_pisir.py pişirir, halk.py kişilerin yanına koyar. Kemikler src/world/life-animals.js ile aynıdır.
Eksenler: +z ön, +y yukarı, +x sol. Birim metre."""
import numpy as np
from hayvan_pisir import gurultu, hexc, kati, kem, smooth, tek, Yuksek
from jf import sdf as S
from jf.insan import unit

A = lambda *v: np.array(v, float)


def zincir(P, r, bas=(1, 1, 1)):
    """Uçları değişen kalınlıkta boğum zinciri (bacak, kuyruk, boyun). bas: kesit basıklığı (eksen başına)."""
    P, r, e = np.asarray(P, float), np.asarray(r, float), np.asarray(bas, float); Q = P / e
    def f(p):
        q = p / e; d = np.full(len(p), 9.)
        for i in range(len(Q) - 1): a, b = Q[i], Q[i + 1]; u = b - a; t = np.clip(((q - a) @ u) / (u @ u), 0, 1); d = np.minimum(d, np.linalg.norm(q - a - t[:, None] * u, axis=1) - (r[i] + (r[i + 1] - r[i]) * t))
        return d
    m = r.max() * e.max(); return S.S(f, P.min(0) - m, P.max(0) + m)
def ayna(P): return np.asarray(P, float) * [-1, 1, 1]
def yakin_kemik(p, kemik, yumusak=.012, n=13):
    """kemik: k -> [(a, b, yarıçap)...] parçaları. En yakın iki kemiğe yumuşak ağırlık."""
    d = np.full((len(p), n), 9.)
    for k, L in kemik.items():
        for a, b, r in L: a, b = np.asarray(a, float), np.asarray(b, float); u = b - a; t = np.clip(((p - a) @ u) / (u @ u), 0, 1); d[:, k] = np.minimum(d[:, k], np.linalg.norm(p - a - t[:, None] * u, axis=1) - r)
    w = np.exp(-(d - d.min(1, keepdims=True)) / np.asarray(yumusak).reshape(-1, 1)); return w / w.sum(1, keepdims=True)


class Iskelet:
    """halk.kur'un beklediği yüz: eksenler ve gövde parçaları."""
    def __init__(s, piv, uzuv): s.p = np.zeros((max(13, len(piv)), 3)); s.p[:len(piv)] = piv; s.uzuv = np.array(uzuv)
    def pivots(s): return s.p
    def eksenler(s): return np.stack([s.p, s.p - [0, .05, 0]], 1)


# ---------------------------------------------------------------- kedi
ON, ARKA = .112, -.150
BO, BK = np.array([0., .285, .200]), 1.18  # başın kökü ve büyütmesi
KEDI_PIV = [A(0, .2, -.13), A(0, .205, .0), A(0, .245, .165), A(0, .224, -.215), A(0, .233, -.310), A(.036, .185, ON), A(-.036, .185, ON), A(.040, .190, ARKA), A(-.040, .190, ARKA), A(.034, .118, ON - .014), A(-.034, .118, ON - .014), A(.043, .118, ARKA + .030), A(-.043, .118, ARKA + .030), A(0, BO[1] + .028 * BK, BO[2] + .0535 * BK), A(0, .241, -.405)]
KEDI_UZUV = [0, 0, 0, 0, 0, 3, 4, 3, 4, 3, 4, 3, 4, 0, 0]  # 13 gözler: uyurken ve kırparken gizlenir, altından boyalı göz kapağı çıkar; 14 kuyruk ucu
# [zemin, çizgi, açık (karın, çene, pati), desen, göz]
TUY = {
    'sarman': dict(ana='#c07a32', cizgi='#8f4a18', acik='#ecd3ab', tur='tekir', goz='#c9a227'),
    'tekir': dict(ana='#8d8069', cizgi='#37312a', acik='#cdbfa6', tur='tekir', goz='#9db04a'),
    'smokin': dict(ana='#1d1b1b', cizgi='#0f0e0e', acik='#f1ede4', tur='smokin', goz='#b5bd3f'),
    'uc_renk': dict(ana='#f0ebe0', cizgi='#c26f26', acik='#f6f2ea', tur='alaca', goz='#c49a2c'),
    'duman': dict(ana='#646a73', cizgi='#4d525b', acik='#7d838c', tur='duz', goz='#d0a02c'),
    'van': dict(ana='#f3efe6', cizgi='#c98240', acik='#f8f5ee', tur='van', goz='#5f9fc4'),
}


def _kedi_yuzey():
    """Ortak kedi gövdesi: (ağ, ağırlık)."""
    g = [S.ellipsoid((0, .194, -.148), (.052, .062, .082)), S.ellipsoid((0, .189, -.040), (.052, .061, .125)), S.ellipsoid((0, .188, .085), (.052, .067, .088)), zincir([(0, .208, .110), (0, .248, .165), (0, .288, .203)], [.054, .046, .040])]
    for s in (1, -1):
        m = lambda P: np.asarray(P, float) * [s, 1, 1]
        g += [S.ellipsoid(m((.030, .180, .105)), (.024, .048, .038)), S.ellipsoid(m((.034, .172, -.142)), (.027, .056, .048))]
    on = [zincir(np.array([(.036, .170, ON + .004), (.034, .118, ON - .014), (.0325, .050, ON - .002), (.0325, .018, ON + .004)]) * [s, 1, 1], [.0215, .0150, .0118, .0125]) for s in (1, -1)]
    ar = [zincir(np.array([(.040, .165, ARKA + .006), (.043, .118, ARKA + .032), (.040, .074, ARKA - .040), (.037, .022, ARKA - .012)]) * [s, 1, 1], [.034, .0205, .0112, .0118]) for s in (1, -1)]
    pat = []
    for s in (1, -1):
        for x, z in ((.0325, ON + .018), (.037, ARKA + .006)):
            pat.append(S.union(S.ellipsoid((s * x, .0135, z - .004), (.0158, .0135, .021)), *[S.ellipsoid((s * x + d, .0095, z + .014 - abs(d) * .35), (.0056, .0092, .0095)) for d in (-.0115, -.0038, .0038, .0115)], k=.004))
    ky = zincir(S.curve([(0, .222, -.205), (0, .230, -.260), (0, .236, -.345), (0, .243, -.430), (0, .250, -.500)], 12), np.interp(np.linspace(0, 1, 12), [0, .12, .8, 1], [.0185, .0150, .0128, .0070]))
    q = lambda y, z: (BO[1] + (y - BO[1]) * BK, BO[2] + (z - BO[2]) * BK)  # baş, kökü çevresinde BK kat
    e_ = lambda x, y, z, a, b, c: S.ellipsoid((x * BK, *q(y, z)), A(a, b, c) * BK)
    bas = [e_(0, .309, .222, .0415, .0385, .043), e_(0, .300, .245, .030, .025, .030), e_(0, .2955, .268, .0165, .0125, .0165), e_(0, .286, .262, .0105, .0085, .0115)]
    for s in (1, -1): bas += [e_(s * .0235, .294, .238, .0215, .0205, .022), e_(s * .0072, .2935, .2745, .0088, .0078, .0088), e_(s * .030, .291, .216, .0165, .0215, .018)]
    ku = []
    for s in (1, -1):
        t, ta = A(s * .0395 * BK, *q(.3795, .2120)), A(s * .0265 * BK, *q(.334, .2130))
        def f(p, t=t, ta=ta, s=s): u = t - ta; L = np.linalg.norm(u); e1 = u / L; e0 = unit(np.cross(e1, A(-s * .32, 0, 1))); e2 = np.cross(e0, e1); q = p - ta; h = np.clip(q @ e1 / L, 0, 1); x, y, z = q @ e0, q @ e1, q @ e2; w = .0250 * (1 - h) ** .72 + .0026; return (np.sqrt((x / w) ** 2 + (z / (.0095 * (1 - h) + .0024)) ** 2) - 1) * np.minimum(w, .0095 * (1 - h) + .0024) + np.maximum(np.abs(y - L / 2) - L / 2, 0)
        kn = S.S(f, np.minimum(t, ta) - .03, np.maximum(t, ta) + .03); ku.append(S.cut(kn, S.ellipsoid(ta + (t - ta) * .42 + A(s * .003, 0, .0125), (.0150, .022, .0105)), k=.002))
    govde = S.union(*g, k=.030); alt = S.union(*on, *ar, k=.004); f = S.union(S.union(govde, alt, k=.022), *pat, k=.010); kafa = S.union(S.union(*bas, k=.012), *ku, k=.008); f = S.union(S.union(f, kafa, k=.020), ky, k=.016)
    m = kati(f, .0034, 2); V = m[0]; kb = {0: [((0, .195, -.185), (0, .195, -.075), .055)], 1: [((0, .195, .0), (0, .200, .115), .055), ((0, .21, .12), (0, .245, .16), .035)], 2: [((0, .278, .205), (0, .305, .260), .040), ((.034, .345, .215), (.046, .395, .215), .014), ((-.034, .345, .215), (-.046, .395, .215), .014)], 3: [((0, .224, -.225), (0, .233, -.306), .015)], 4: [((0, .233, -.314), (0, .241, -.401), .013)], 14: [((0, .241, -.409), (0, .250, -.500), .011)]}
    for i, s in enumerate((1, -1)): kb[5 + i] = [((s * .036, .165, ON), (s * .034, .122, ON - .012), .018)]; kb[9 + i] = [((s * .034, .112, ON - .013), (s * .0325, .02, ON + .004), .012), ((s * .0325, .014, ON), (s * .0325, .012, ON + .03), .012)]; kb[7 + i] = [((s * .040, .165, ARKA), (s * .043, .124, ARKA + .026), .028)]; kb[11 + i] = [((s * .043, .112, ARKA + .024), (s * .040, .076, ARKA - .038), .013), ((s * .040, .07, ARKA - .038), (s * .037, .02, ARKA - .01), .011), ((s * .037, .013, ARKA - .01), (s * .037, .012, ARKA + .02), .012)]
    return m, yakin_kemik(V, kb, np.where(V[:, 2] < -.2, .022, .012 + .030 * smooth(.13, .17, V[:, 1]) * smooth(.10, .03, np.abs(V[:, 2] + .02))), 15)  # kuyruk ve sırt geniş kıvrılır


def buyut(V):
    """Sadeleşirken ve dokuda yüz iki kat önemlidir; kuyruk yay gibi bükülü ve kalın sayılır, boğumları kalır."""
    k = np.clip((V[:, 2] - .165) / .03, 0, 1) * np.clip((V[:, 1] - .25) / .02, 0, 1); X = BO + (V - BO) * (1 + .9 * k[:, None]); u = np.maximum(-.215 - V[:, 2], 0); m = u > 0; a = u[m] / .11; e = 1 + .5 * np.clip(u[m] / .03, 0, 1); v = (V[m, 1] - np.interp(u[m], [0, .19, .285], [.224, .241, .250])) * e
    X[m] = np.stack([V[m, 0] * e, .224 + .11 * (1 - np.cos(a)) + v * np.cos(a), -.215 - .11 * np.sin(a) + v * np.sin(a)], 1); return X
_KY = None
def kedi(ad):
    """Bir kedi: ortak yüzey, kendi tüyü."""
    global _KY
    _KY = _KY or _kedi_yuzey(); (V, N, T), W = _KY; D = TUY[ad]; ana, ciz, acik = [hexc(D[k]) for k in ('ana', 'cizgi', 'acik')]; tur = D['tur']; siyah = hexc('#26211d')
    def tuy(p, n, uv, rgb):
        k = (np.clip((p[:, 2] - .165) / .03, 0, 1) * np.clip((p[:, 1] - .255) / .02, 0, 1))[:, None]; b_ = BO + (p - BO) / BK; x, y, z = (p * (1 - k) + b_ * k).T; ax = np.abs(x); sac = gurultu(p * [1, 1, .22], 210) * .5 + gurultu(p * [1, .8, .3], 95, 3) * .5; dal = gurultu(p, 26, 7); c = np.tile(ana, (len(p), 1)); K_ = lambda c, m, r: c * (1 - np.clip(m, 0, 1)[:, None]) + r * np.clip(m, 0, 1)[:, None]
        govde = z < .165; bas = (y > .262) & (z > .172); kuy = z < -.232; bac = (y < .125) & ~kuy; karin = smooth(.158, .138, y) * (np.abs(z) < .2) * (ax < .032) + smooth(.16, .20, z) * smooth(.262, .235, y) * smooth(.045, .02, ax)
        if tur == 'tekir':
            b = np.sin(z * 165 + dal * 3.4 + gurultu(p, 11, 23) * 3 + y * 14) * smooth(.135, .185, y) * govde * ~kuy; kes_ = .62 + .38 * smooth(-.3, .25, gurultu(p * [1, 2.2, 1], 21, 5)); c = K_(c, smooth(.30, .95, b) * kes_ * .82, ciz); c = K_(c, smooth(.012, .004, ax) * (y > .2) * govde * ~kuy, ciz)  # sırt çizgisi
            c = K_(c, smooth(.2, .8, np.sin(y * 330 + dal * 2.2)) * bac * (y > .035) * .6, ciz); c = K_(c, smooth(.1, .6, np.sin(z * 170)) * kuy, ciz); c = K_(c, (z < -.478) * 1., ciz)
            c = K_(c, bas * smooth(.35, .8, np.sin(ax * 520 + .6)) * smooth(.322, .333, y) * (z > .19) * (y < .35), ciz); c = K_(c, bas * smooth(.3, .8, np.sin((y + ax * .35) * 420)) * (ax > .026) * (y < .318) * .8, ciz)
        if tur == 'alaca': q = gurultu(p * [1.3, 1, 1], 13, 11); u = gurultu(p, 12, 19); c = K_(c, smooth(.10, .20, q) * (y > .15), ciz); c = K_(c, smooth(.16, .26, u) * (y > .15), siyah); c = K_(c, bas * (x > .006) * (y > .305), ciz); c = K_(c, bas * (x < -.012) * (y > .312), siyah); c = K_(c, kuy * 1., siyah)
        if tur == 'van': c = K_(c, smooth(-.205, -.225, z), ciz); c = K_(c, bas * (y > .322) * (ax > .007), ciz); c = K_(c, smooth(.55, .9, np.sin(z * 120)) * kuy * .35, hexc('#a5622a'))
        if tur == 'smokin': c = K_(c, smooth(.050, .043, y) * ~kuy, acik); c = K_(c, bas * smooth(.012 + (.31 - y) * .5, .006 + (.31 - y) * .5, ax) * (y < .325) * (z > .24), acik); c = K_(c, (z > .13) * smooth(.030, .022, ax) * smooth(.275, .262, y) * (n[:, 2] > .1), acik)
        if tur in ('tekir', 'alaca', 'duz'): c = K_(c, karin * .85, acik); c = K_(c, bas * smooth(.302, .296, y - ax * .15) * (z > .245), acik); c = K_(c, smooth(.030, .022, y) * (tur != 'duz'), acik)
        c = K_(c, bas * (y > .338) * (n[:, 2] > .30) * (ax > .02) * smooth(.380, .362, y), hexc('#d9a593') * (.62 if tur in ('smokin', 'duz') else 1.))  # kulak içi
        u, v = ax - .0190, y - .3130; e = np.hypot(u / 1.12, v); on = bas * (z > .232); c = K_(c, on * smooth(.0165, .0125, e) * .38, acik); c = K_(c, on * smooth(.0018, .0009, np.abs(v + .0022 - (u / .0105) ** 2 * .0036)) * (np.abs(u) < .0094), hexc('#1d1613'))  # kapalı göz çizgisi (göz küresinin altında)
        bur = (z > .276) & (y > .2975); c = K_(c, bur * smooth(.0066, .0052, ax + (.3035 - y) * .7), hexc('#c98079') if tur != 'smokin' else hexc('#4a3a38')); ag = np.abs(y - (.2925 - .0042 * np.sin(np.pi * np.clip(ax / .0125, 0, 1)))); c = K_(c, (z > .262) * smooth(.0012, .0005, np.where(ax < .0125, ag, 9)) + (z > .275) * (y < .299) * (y > .291) * smooth(.0011, .0005, ax), hexc('#4a332c'))
        yan = (z > .262) & (ax > .006) & (ax < .017) & (y > .289) & (y < .298); c = K_(c, yan * (gurultu(p, 420, 5) > .45) * .5, hexc('#5a4a40'))
        return np.clip(c * (1 + .16 * sac + .05 * dal)[:, None], 0, 1)
    P = [Yuksek(V, T, W, 'kedi', A(1, 1, 1), N=N, boya=tuy, parlak=.12, egri=buyut)]; gr = hexc(D['goz'])
    for s in (1, -1):
        c, d = A(s * .0190 * BK, BO[1] + (.3130 - BO[1]) * BK, BO[2] + (.2535 - BO[2]) * BK), unit(A(s * .40, .03, 1)); c = c + d * .0062; g = kati(S.ellipsoid(c, (.0122, .0122, .0122)), .0012, 1)
        def goz(p, n, uv, rgb, c=c, d=d): q = p - c; yan = unit(np.cross(A(0, 1, 0), d)); u = q @ yan; v = q[:, 1]; r = np.hypot(u, v); o = np.tile(gr, (len(p), 1)) * (.80 + .55 * smooth(.001, .008, r))[:, None]; o = np.where((np.hypot(u / .0023, v / .0078) < 1)[:, None], .015, o); o = np.where((r > .0100)[:, None], .03, o); return np.where((np.hypot(u - .0026, v - .0036) < .0017)[:, None], 1., o)
        P.append(tek(g, np.eye(15)[13], 'goz', '#ffffff', boya=goz, parlak=.95, ao=.35, yalniz='ust'))
    return Iskelet(KEDI_PIV, KEDI_UZUV), P, {'butce': {'kedi': 1050, 'goz': 36}, 'uzak': (.42, .5), 'h': .34, 'yog': 1.5, 'katla': (13, 2)}


# ---------------------------------------------------------------- martı
MARTI_PIV = [A(0, 0, 0), A(.045, .030, .02), A(.29, .042, .035), A(-.045, .030, .02), A(-.29, .042, .035), A(0, 0, 0)]
def marti():
    """Gümüş martı. Kemikler: 0 gövde, 1-2 sol kanat, 3-4 sağ kanat, 5 kapalı kanatlar ve ayaklar (yalnız tünekte)."""
    ak, gri_, kara, sari = hexc('#f7f5f0'), hexc('#9aa6b0'), hexc('#1c1d20'), hexc('#e8a81e'); K = lambda k: np.eye(13)[k]
    g = S.union(S.ellipsoid((0, -.004, .0), (.060, .062, .135)), S.ellipsoid((0, .006, -.115), (.036, .030, .085)), zincir([(0, .018, .10), (0, .048, .155), (0, .062, .182)], [.043, .031, .029]), S.ellipsoid((0, .066, .192), (.0275, .0265, .034)), k=.035); g = S.union(g, zincir([(0, .066, .215), (0, .064, .242), (0, .058, .262)], [.0125, .0088, .0042], (.8, 1.05, 1)), k=.006)
    kuy = S.S(lambda p: np.maximum(np.maximum(np.abs(p[:, 0]) - (.022 + np.clip(-.15 - p[:, 2], 0, .2) * .36), np.abs(p[:, 1] - .012 - (p[:, 2] + .15) * .05) - .0045), np.maximum(-.292 - p[:, 2] + np.abs(p[:, 0]) * .25, p[:, 2] + .12)), A(-.09, -.01, -.31), A(.09, .03, -.11)); g = S.union(g, kuy, k=.012)
    def tuy(p, n, uv, rgb):
        x, y, z = p.T; c = np.tile(ak, (len(p), 1)); f = lambda c, m, r: c * (1 - np.clip(m, 0, 1)[:, None]) + r * np.clip(m, 0, 1)[:, None]; c = f(c, smooth(.012, .03, y + .010 * gurultu(p, 30)) * smooth(.095, .07, z) * smooth(-.16, -.13, z), gri_); gaga = z > .2215; c = f(c, gaga * 1., sari); c = f(c, gaga * (np.hypot(z - .250, y - .0545) < .0052), hexc('#c8321e')); e = np.hypot(z - .2045, y - .0725); c = f(c, (e < .0068) & (np.abs(x) > .012), hexc('#e8c23a')); c = f(c, (e < .0040) & (np.abs(x) > .012), kara); return np.clip(c * (1 + .05 * gurultu(p * [1, 1, .3], 160))[:, None], 0, 1)
    P = [tek(kati(g, .0038, 2), K(0), 'kedi', '#ffffff', boya=tuy, parlak=.15)]
    for s in (1, -1):
        b = S.union(zincir([(s * .022, -.045, -.018), (s * .025, -.118, -.006), (s * .025, -.166, .002)], [.0085, .0052, .0048]), S.box((s * .025, -.1705, .020), (.0165, .0028, .024), r=.0025), k=.006); P.append(tek(kati(b, .0022, 1), K(5), 'orgu', '#e2a12a', parlak=.2))
    def kanat(s):
        # planform: açıklık boyunca [x, ön z, arka z]; y kamburluğu dirsekte en yüksek
        X = np.array([.035, .10, .20, .29, .38, .47, .56, .64, .70]); on = np.array([.070, .088, .108, .112, .088, .052, .006, -.050, -.106]); ar = np.array([-.085, -.088, -.082, -.076, -.092, -.110, -.128, -.142, -.128]); yk = np.interp(X, [.035, .29, .70], [.028, .046, .036]); n = len(X); m = 6; V, T = [], []
        for yz in (1, -1):
            for i in range(n):
                for j in range(m): t = j / (m - 1); z = on[i] + (ar[i] - on[i]) * t; kal = .0075 * np.sin(np.pi * min(1, t * 1.6 + .12)) * (1 - i / n * .6) if t < .56 else .0012; V.append([s * X[i], yk[i] + .010 * np.sin(np.pi * t) + (kal if yz > 0 else -kal * .4), z])
        q = lambda y, i, j: y * n * m + i * m + j
        for i in range(n - 1):
            for j in range(m - 1): a, b, c, d = q(0, i, j), q(0, i + 1, j), q(0, i + 1, j + 1), q(0, i, j + 1); T += [[a, b, c], [a, c, d]] if s > 0 else [[a, c, b], [a, d, c]]; a, b, c, d = [k + n * m for k in (a, b, c, d)]; T += [[a, c, b], [a, d, c]] if s > 0 else [[a, b, c], [a, c, d]]
        for a, b in [((0, i, 0), (0, i + 1, 0)) for i in range(n - 1)] + [((0, i + 1, m - 1), (0, i, m - 1)) for i in range(n - 1)] + [((0, n - 1, j), (0, n - 1, j + 1)) for j in range(m - 1)] + [((0, 0, j + 1), (0, 0, j)) for j in range(m - 1)]: A_, B_ = q(*a), q(*b); C_, D_ = B_ + n * m, A_ + n * m; T += [[A_, C_, B_], [A_, D_, C_]] if s > 0 else [[A_, B_, C_], [A_, C_, D_]]
        V, T = np.array(V), np.array(T); ax = np.abs(V[:, 0]); w = smooth(.27, .32, ax)[:, None]; W = K(1 if s > 0 else 3) * (1 - w) + K(2 if s > 0 else 4) * w
        def tuy2(p, nn, uv, rgb):
            x, z = np.abs(p[:, 0]), p[:, 2]; o, a = np.interp(x, X, on), np.interp(x, X, ar); t = np.clip((z - o) / (a - o), 0, 1); ust = nn[:, 1] > 0; f = lambda c, m, r: c * (1 - np.clip(m, 0, 1)[:, None]) + r * np.clip(m, 0, 1)[:, None]; c = f(np.tile(ak, (len(p), 1)), ust * smooth(.90, .82, t) * smooth(.0, .06, t), gri_); c = f(c, ust * smooth(.45, .52, t) * (np.abs(((x * 62) % 1) - .5) > .44) * .35, hexc('#6d7780')); u = smooth(.545, .575, x + .05 * t); c = f(c, u, kara); c = f(c, u * (np.hypot((x - .655) / 1., (z - np.interp(.655, X, on) + .040)) < .013), ak); return f(c, ~ust * .06, kara)
        return Yuksek(V, T, W, 'kanat', A(1, 1, 1), boya=tuy2, parlak=.12, ao=.4, yalniz='ust')
    P += [kanat(1), kanat(-1)]
    for s in (1, -1):  # kapalı kanat: sırta yatan uzun damla, ucu kuyruğu geçer
        b = zincir([(s * .050, .020, .085), (s * .058, .012, .0), (s * .040, .012, -.12), (s * .014, .018, -.25), (s * .004, .021, -.315)], [.020, .036, .026, .012, .004], (.42, 1, 1)); kr = lambda p, nn, uv, rgb: np.where((p[:, 2] < -.205)[:, None], kara, np.where((p[:, 1] < -.012 + .008 * np.sin(p[:, 2] * 90))[:, None], ak, gri_)) * (1 + .06 * gurultu(p * [1, 1, .25], 140))[:, None]; P.append(tek(kati(b, .0034, 2), K(5), 'kapali', '#ffffff', boya=kr, parlak=.12, yalniz='ust'))
    return Iskelet(MARTI_PIV, [0, 1, 1, 2, 2, 0] + [0] * 7), P, {'butce': {'kedi': 320, 'orgu': 56, 'kanat': 260, 'kapali': 110}, 'uzak': (.40, .5), 'h': .34, 'yog': 1.2, 'kabuk': False}


# ---------------------------------------------------------------- güvercin
GUV_PIV = [A(0, 0, 0), A(.030, .018, .022), A(.125, .024, .030), A(-.030, .018, .022), A(-.125, .024, .030), A(0, 0, 0), A(0, .022, .058)]
def guvercin():
    """Şehir güvercini (boy 33 cm): dolgun göğüs, küçük baş, kısa gaga. Kemikler martınınki gibidir, 6 başla boyundur (yem gagalar, yürürken başını sallar). Boyası orta grinin çevresinde açık tutulur: kuşun rengi çarpanla gelir (life-animals.js DOVE)."""
    gri_, koyu, kara, yes, mor = hexc('#a9b2c0'), hexc('#7d8798'), hexc('#2b2d33'), hexc('#4f8a76'), hexc('#8a6592'); K = lambda k: np.eye(13)[k]; f = lambda c, m, r: c * (1 - np.clip(m, 0, 1)[:, None]) + r * np.clip(m, 0, 1)[:, None]
    g = S.union(S.ellipsoid((0, .000, .004), (.045, .044, .078)), S.ellipsoid((0, .004, .038), (.041, .043, .044)), S.ellipsoid((0, .000, -.062), (.028, .022, .055)), k=.022); g = S.union(g, zincir([(0, .022, .058), (0, .058, .078), (0, .086, .086)], [.031, .022, .017]), S.ellipsoid((0, .092, .093), (.0165, .0170, .0215)), k=.014); g = S.union(g, zincir([(0, .0905, .110), (0, .0885, .122), (0, .0845, .130)], [.0060, .0042, .0022], (.8, 1, 1)), k=.003)
    kuy = S.S(lambda p: np.maximum(np.maximum(np.abs(p[:, 0]) - (.019 + np.clip(-.09 - p[:, 2], 0, .1) * .16), np.abs(p[:, 1] - .003 - (p[:, 2] + .09) * .10) - .0040), np.maximum(-.188 - p[:, 2], p[:, 2] + .07)), A(-.05, -.03, -.20), A(.05, .03, -.06)); g = S.union(g, kuy, k=.008); V, N, T = kati(g, .0028, 2); w = smooth(.018, .056, V[:, 1] + (V[:, 2] - .058) * .55)[:, None] * (V[:, 2] > .02)[:, None]; W = K(0) * (1 - w) + K(6) * w
    def tuy(p, n, uv, rgb):
        x, y, z = p.T; c = np.tile(gri_, (len(p), 1)); c = f(c, smooth(.058, .078, y), koyu); b = smooth(.020, .040, y + (z - .055) * .5) * smooth(.080, .066, y) * (z > .02); c = f(c, b * .85, yes); c = f(c, b * smooth(-.2, .5, np.sin(y * 190 + x * 60)) * .8, mor); c = f(c, (z < -.155) * (z > -.180) * 1., kara); c = f(c, smooth(-.012, -.034, y) * .3, hexc('#d6dbe2')); gaga = z > .1125; c = f(c, gaga * 1., hexc('#3a3436')); c = f(c, (z > .1085) & (z < .1165) & (y > .0915), hexc('#f0ece6')); e = np.hypot(z - .0985, y - .0965); c = f(c, (e < .0046) & (np.abs(x) > .008), hexc('#e2762a')); c = f(c, (e < .0025) & (np.abs(x) > .008), hexc('#0c0b0b')); return np.clip(c * (1 + .07 * gurultu(p * [1, 1, .4], 260))[:, None], 0, 1)
    P = [Yuksek(V, T, W, 'kedi', A(1, 1, 1), N=N, boya=tuy, parlak=.2)]
    for s in (1, -1): P.append(tek(kati(S.union(zincir([(s * .015, -.034, -.004), (s * .017, -.066, .002), (s * .017, -.090, -.002)], [.0090, .0042, .0036]), S.box((s * .017, -.0925, .012), (.0100, .0020, .017), r=.0018), k=.004), .0016, 1), K(5), 'orgu', '#c4574e', parlak=.2))
    X = np.array([.024, .065, .125, .185, .245, .300, .335]); on = np.array([.046, .060, .068, .058, .030, -.012, -.050]); ar = np.array([-.052, -.056, -.052, -.060, -.076, -.088, -.082]); yk = np.interp(X, [.024, .125, .335], [.018, .026, .020])
    def kanat(s):
        n, m = len(X), 5; V, T = [], []; q = lambda y, i, j: y * n * m + i * m + j
        for yz in (1, -1):
            for i in range(n):
                for j in range(m): t = j / (m - 1); kal = .0045 * np.sin(np.pi * min(1, t * 1.6 + .12)) * (1 - i / n * .6) if t < .56 else .0008; V.append([s * X[i], yk[i] + .006 * np.sin(np.pi * t) + (kal if yz > 0 else -kal * .4), on[i] + (ar[i] - on[i]) * t])
        yuz = lambda a, b, c: T.append([a, b, c] if s > 0 else [a, c, b])
        for i in range(n - 1):
            for j in range(m - 1): a, b, c, d = q(0, i, j), q(0, i + 1, j), q(0, i + 1, j + 1), q(0, i, j + 1); yuz(a, b, c); yuz(a, c, d); a, b, c, d = [k + n * m for k in (a, b, c, d)]; yuz(a, c, b); yuz(a, d, c)
        for a, b in [((i, 0), (i + 1, 0)) for i in range(n - 1)] + [((i + 1, m - 1), (i, m - 1)) for i in range(n - 1)] + [((n - 1, j), (n - 1, j + 1)) for j in range(m - 1)] + [((0, j + 1), (0, j)) for j in range(m - 1)]: a, b = q(0, *a), q(0, *b); yuz(a, b + n * m, b); yuz(a, a + n * m, b + n * m)
        V, T = np.array(V), np.array(T); w = smooth(.112, .138, np.abs(V[:, 0]))[:, None]
        def tuy2(p, nn, uv, rgb):
            x, z = np.abs(p[:, 0]), p[:, 2]; o, a = np.interp(x, X, on), np.interp(x, X, ar); t = np.clip((z - o) / (a - o), 0, 1); c = np.tile(gri_, (len(p), 1)); c = f(c, (nn[:, 1] < 0) * .8, hexc('#e9ecef')); ust = nn[:, 1] > 0
            for u in (.58, .80): c = f(c, ust * (np.abs(t - u) < .055) * (x < .16), kara)
            c = f(c, smooth(.72, .92, t) * smooth(.12, .16, x) * .7 + smooth(.27, .32, x) * .7, koyu * .6); return np.clip(c * (1 - .10 * (np.abs(((x * 90) % 1) - .5) > .42) * (t > .5))[:, None], 0, 1)
        return Yuksek(V, T, K(1 if s > 0 else 3) * (1 - w) + K(2 if s > 0 else 4) * w, 'kanat', A(1, 1, 1), boya=tuy2, parlak=.12, ao=.4, yalniz='ust')
    P += [kanat(1), kanat(-1)]
    for s in (1, -1):  # kapalı kanat: iki koyu şeritli, uçları kuyruğun üstünde çaprazlanır
        def kr(p, nn, uv, rgb):
            c = np.tile(gri_, (len(p), 1)); u = p[:, 2] + .55 * p[:, 1]
            for a, k in ((-.040, .0055), (-.068, .0065)): c = f(c, (np.abs(u - a) < k) * (p[:, 1] < .034), kara)
            return np.clip(f(c, smooth(-.100, -.125, p[:, 2]), koyu * .55) * (1 + .06 * gurultu(p * [1, 1, .3], 220))[:, None], 0, 1)
        P.append(tek(kati(zincir([(s * .034, .016, .048), (s * .041, .008, .002), (s * .030, .010, -.065), (s * .012, .014, -.130), (s * .004, .012, -.158)], [.017, .029, .021, .009, .003], (.42, 1, 1)), .0026, 2), K(5), 'kapali', '#ffffff', boya=kr, parlak=.15, yalniz='ust'))
    return Iskelet(GUV_PIV, [0, 1, 1, 2, 2, 0, 0] + [0] * 6), P, {'butce': {'kedi': 150, 'orgu': 28, 'kanat': 44, 'kapali': 44}, 'uzak': (.46, .5), 'h': .2, 'yog': 1.6, 'kabuk': False}


HAYVAN = {**{'kedi_' + k: (lambda k=k: kedi(k)) for k in TUY}, 'marti': marti, 'guvercin': guvercin}
