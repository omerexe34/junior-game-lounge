"""Saç ve başlık: başın çevresinde kapalı, sade hacimler. Saç çizgisi başın halkaları gibi elle verilir (sütun başına yükseklik), bu yüzden alın ve şakak düz bir çizgidir, diş diş olmaz.

Biçim: CIZGI[c] saçın alt ucunun yüksekliği (şablonda m), KALIN[c] = (uçta, ortada, üstte) saçın kalınlığı. Sütunlar başınkilerle aynı açıdadır. Altında kalan kafa derisi çizilmez (ortu)."""
import numpy as np
from .orgu import BAS, GOVDE, Izgara, smooth
from .mesh import unit
from .kisi import cift, rad

ACI = [0, 11, 22, 34, 46, 60, 76, 108, 142, 180]
MERKEZ = np.array([0, 1.655, .035])
# ad: (çizgi, uçtaki kalınlık, ortadaki, üstteki). Tek sayı bütün sütunlaradır.
BICIM = {
    'kisa': dict(cizgi=[1.705, 1.706, 1.708, 1.706, 1.694, 1.670, 1.634, 1.606, 1.588, 1.582], uc=[.003, .003, .003, .003, .003, .002, .002, .003, .004, .004], orta=[.017, .018, .018, .017, .013, .010, .009, .011, .013, .013], ust=.018),
    'yan': dict(cizgi=[1.704, 1.705, 1.708, 1.708, 1.696, 1.670, 1.632, 1.604, 1.584, 1.578], uc=[.005, .005, .005, .004, .003, .003, .003, .004, .005, .005], orta=[.028, .029, .028, .024, .017, .012, .011, .014, .016, .016], ust=.024, ayrik=.009),
    'dolgun': dict(cizgi=[1.700, 1.701, 1.703, 1.702, 1.690, 1.666, 1.630, 1.600, 1.578, 1.570], uc=[.006, .006, .006, .006, .005, .005, .005, .007, .009, .009], orta=[.030, .032, .032, .030, .026, .021, .019, .021, .023, .023], ust=.029),
    'dazlak': dict(cizgi=[1.704, 1.704, 1.703, 1.700, 1.690, 1.670, 1.632, 1.603, 1.584, 1.578], uc=.0015, orta=.004, ust=.004),
    'kivircik': dict(cizgi=[1.704, 1.705, 1.707, 1.706, 1.695, 1.670, 1.632, 1.602, 1.582, 1.576], uc=[.006, .006, .006, .005, .004, .004, .004, .005, .006, .006], orta=[.024, .026, .025, .025, .021, .017, .015, .017, .020, .020], ust=.028, puruz=.0028),
    'afro': dict(cizgi=[1.704, 1.704, 1.703, 1.700, 1.688, 1.668, 1.636, 1.602, 1.580, 1.574], uc=[.026, .026, .026, .026, .026, .026, .026, .030, .032, .032], orta=.056, ust=.056, puruz=.004),
    'kel': dict(cizgi=[1.747, 1.747, 1.746, 1.744, 1.735, 1.700, 1.636, 1.606, 1.588, 1.582], uc=[.0, .0, .0, .0, .002, .005, .006, .007, .008, .008], orta=[.0, .0, .0, .001, .003, .010, .012, .014, .014, .014], ust=.000),
    'topuz': dict(cizgi=[1.712, 1.710, 1.705, 1.696, 1.681, 1.660, 1.630, 1.598, 1.574, 1.566], uc=[.002] * 7 + [.003, .004, .004], orta=[.013, .013, .013, .012, .011, .010, .009, .010, .011, .011], ust=.014),
    'bob': dict(cizgi=[1.684, 1.684, 1.684, 1.684, 1.684, None, None, None, None, None], uc=[.010, .010, .010, .010, .010, .008, .017, .021, .019, .018], orta=[.020, .020, .020, .020, .020, .019, .021, .023, .023, .023], ust=.021, dip=[None] * 5 + [(1.556, .068, .068), (1.548, .077, .046), (1.545, .071, -.002), (1.540, .046, -.046), (1.537, 0, -.060)]),
    'uzun': dict(cizgi=[1.716, 1.710, 1.697, 1.680, 1.662, None, None, None, None, None], uc=[.003, .004, .006, .008, .009, .006, .010, .016, .016, .015], orta=[.010, .015, .019, .021, .020, .017, .018, .021, .021, .020], ust=.019, dip=[None] * 5 + [(1.445, .070, .070), (1.462, .090, .040), (1.428, .092, -.062), (1.350, .058, -.100), (1.330, 0, -.106)], sis=.006, yarik=.006),
    'kahkul': dict(cizgi=[1.679, 1.679, 1.680, 1.681, 1.682, 1.666, 1.632, 1.600, 1.578, 1.570], uc=[.005, .005, .005, .005, .005, .004, .003, .003, .004, .004], orta=[.016, .017, .017, .017, .015, .012, .010, .011, .012, .012], ust=.015, yarik=.003),
    # başlıklar: aynı kubbe, kumaş kalınlığında. siper: önde (uzunluk, en, düşüş) ya da çepeçevre (geniş kenar)
    'kasket': dict(cizgi=[1.694, 1.694, 1.693, 1.691, 1.685, 1.677, 1.665, 1.654, 1.647, 1.644], uc=[.013, .013, .013, .012, .011, .011, .011, .012, .012, .012], orta=[.028, .028, .026, .023, .020, .018, .017, .016, .015, .014], ust=.020, siper=(.066, 5, .016)),
    'bere': dict(cizgi=[1.684, 1.684, 1.684, 1.682, 1.676, 1.666, 1.652, 1.632, 1.620, 1.615], uc=.014, orta=[.025, .025, .024, .023, .022, .021, .021, .021, .020, .019], ust=.028),
    'sapka': dict(cizgi=[1.698, 1.698, 1.697, 1.694, 1.688, 1.680, 1.670, 1.662, 1.656, 1.654], uc=.013, orta=[.023] * 10, ust=.034, siper=(.070, 9, .012)),
    'ortu': dict(cizgi=[1.700, 1.700, 1.698, 1.692, 1.680, None, None, None, None, None], uc=[.007, .007, .007, .007, .008, .006, .010, .016, .016, .016], orta=[.014, .015, .015, .016, .017, .015, .018, .021, .022, .022], ust=.017, onde=1, dip=[None] * 5 + [(1.511, .013, .101), (1.482, .062, .076), (1.445, .108, -.010), (1.420, .080, -.080), (1.400, 0, -.098)], sis=.006),
}
SATIR = ['ic', 'uc', 'alt', 'yan', 'orta', 'ust', 'tepe', 'tac']
KAD = [(None, None), (['ic', 'alt', 'yan', 'ust', 'tac'], [0, 2, 4, 6, 8, 9]), (['uc', 'yan', 'ust', 'tac'], [0, 3, 6, 9]), (['uc', 'ust', 'tac'], [0, 5, 9])]
def _liste(v): return [v] * 10 if np.isscalar(v) else v
def _yon(S, g, a, e): return S.isin(MERKEZ, [g * np.sin(rad(a)) * np.cos(e), np.sin(e), np.cos(rad(a)) * np.cos(e)], 'bas')
def _ucta(S, g, a, y): return S.isin([0, y, .045], [g * np.sin(rad(a)), 0, np.cos(rad(a))], 'bas')
def cizgi(b):
    """Biçimin saç çizgisi: açıdan yüksekliğe (aşağı sarkan saçta kulak üstü)."""
    y = [v if v is not None else 1.60 for v in b['cizgi']]; return lambda aci: np.interp(np.abs(aci), ACI, y)
def sac(S, ad, kat=1.):
    """-> (ızgara, biçim). Sarkan saçta (dip) alt uç başın dışında bir noktadır, omza ve sırta iner."""
    b = BICIM[ad]; uc, orta, ust = _liste(b['uc']), _liste(b['orta']), b['ust']; rg = np.random.default_rng(4); ids = [[] for _ in SATIR]; dip = b.get('dip') or [None] * 10; tac = S.isin([0, 1.6, .030], [0, 1, 0], 'bas'); t0 = S.ekle(tac, n=ust * kat, bolge=BAS)
    for c, a in enumerate(ACI):
        q = {k: [] for k in SATIR}; y0 = b['cizgi'][c]
        for g in ((1, -1) if c not in (0, 9) else (1,)):
            h = _ucta(S, g, a, y0 if y0 is not None else 1.640); d = h[2] - MERKEZ; e0 = np.arctan2(d[1], np.hypot(d[0], d[2])); e = lambda p: e0 + (np.pi / 2 - e0) * p; P = [(.36, orta[c]), (.62, orta[c] * .5 + ust * .5), (.83, ust)]
            if dip[c] is None: q['ic'].append(S.ekle(h, n=-.004, bolge=BAS)); k = S.ekle(h, n=uc[c] * kat, d=(0, .001, 0), bolge=BAS); q['uc'].append(k); q['alt'].append(k); q['yan'].append(S.ekle(_yon(S, g, a, e(.16)), n=(uc[c] * .35 + orta[c] * .65) * kat, bolge=BAS))
            else:
                y, x, z = dip[c]; ye = S.yakin([g * x, y, z]); koy = lambda x, y, z: (lambda i: (S.w.__setitem__(i, _bagla(y)), i)[1])(S.ekle(S.yakin([g * x, y, z]), d=tuple(np.array([g * x, y, z]) - S.yakin([g * x, y, z])[2]), bolge=BAS)); ust_ = S.X[S.T[h[0]]].T @ h[1] + S.N[S.T[h[0]]].T @ h[1] * uc[c] * kat; x1, y1, z1 = ust_ * [g, 1, 1]
                q['ic'].append(koy(x * .80, y + .012, z * .80 + .035 * .2)); q['uc'].append(koy(x, y, z)); f = .62 if y > 1.5 else .52; k = np.array([x + (x1 - x) * f, y + (y1 - y) * f, z + (z1 - z) * f]); r = np.array([k[0], 0, k[2] - .02]); k = k + unit(r) * (b.get('sis', .010) * (c > 5) + .013 * b.get('onde', 0) * (c == 5)); q['alt'].append(koy(k[0], k[1], k[2])); q['yan'].append(S.ekle(h, n=(uc[c] * .5 + orta[c] * .5) * kat, bolge=BAS))
            for s, (p, n) in zip(('orta', 'ust', 'tepe'), P): q[s].append(S.ekle(_yon(S, g, a, e(p)), n=(n + (b.get('puruz', 0) * rg.uniform(-1, 1)) + (b.get('ayrik', 0) * np.exp(-((a * g - 24) / 12.) ** 2) * (-1 if s != 'orta' else -.6)) - b.get('yarik', 0) * (c == 0) * (s != 'tepe')) * kat, bolge=BAS))
            q['tac'].append(t0)
        for i, k in enumerate(SATIR): ids[i].append((q[k][0], q[k][-1]))
    U = [0, .036, .072, .110, .150, .195, .245, .325, .412, .5]; V = [0., .02, .16, .34, .52, .72, .87, 1.] if b.get('dip') else [0., .04, .04, .22, .46, .68, .85, 1.]
    return Izgara([cift(s) for s in ids], [[(.5 - U[c], v) for c in range(9, 0, -1)] + [(.5 + U[c], v) for c in range(10)] for v in V]), b
def _bagla(y):
    """Sarkan saçın ucu gövdeyle, kökü başla döner."""
    k = float(smooth(1.42, 1.58, y)); w = np.zeros(13); w[2] = .35 + .65 * k; w[1] = 1 - w[2]; return w
def kademe(k, b=None):
    r, c = KAD[2 if k == 3 and b and b.get('dip') else k]  # sarkan saç ve örtü en uzakta da alnı ve şakağı açık bırakır
    return ([SATIR.index(x) for x in r] if r else None, sorted({9 - i for i in c} | {9 + i for i in c}) if c else None)
def ortu(b, uv=None, pay=.012):
    """Başın, saçın altında kalan gözleri (kisi.bas ızgarası için at işlevi)."""
    from .kisi import BAS_SATIR
    cz = cizgi(b); ac = [0, 10, 21, 33, 45, 52, 74, 110, 142, 180]; Y = []
    for ad, H in BAS_SATIR:
        s = []
        for c, q in enumerate(H): s.append(Y[-1][c] if q == '=' else (9. if ad == 'tac' else 0. if q == '+' or q[0] in 'uyb' else q[2]))
        Y.append(s)
    return lambda r, r2, c, c2: min(Y[i][abs(j - 9)] - cz(ac[abs(j - 9)]) for i in (r, r2) for j in (c, c2)) > pay
def boya(w=192, h=160, tur='duz', tohum=0):
    """Saçın karosu: renksiz (boyası yuvadan gelir). Tutamlar tel boyunca koyulup açılır, uçta koyudur, tepeye yakın yumuşak parıltı taşır; kıvırcıkta küçük lüleler."""
    from scipy.ndimage import gaussian_filter
    g = np.random.default_rng(tohum); y = (1 - (np.arange(h) + .5) / h)[:, None]; bir = lambda a: a / a.std()
    if tur == 'duz':
        tel = bir(gaussian_filter(g.normal(size=(h, w)), (40, .8), mode='wrap')); tut = bir(gaussian_filter(g.normal(size=(h, w)), (46, 2.6), mode='wrap')); L = .74 + .085 * tel + .10 * np.tanh(tut); L = L + (.20 * np.exp(-((y - .64 - .02 * tut) / .085) ** 2) + .07 * np.exp(-((y - .40) / .07) ** 2)) * (1 + .45 * tel)
    else: a = bir(gaussian_filter(g.normal(size=(h, w)), 2.6, mode='wrap')); L = .70 + .20 * np.tanh(a * 1.3) + .05 * bir(gaussian_filter(g.normal(size=(h, w)), .8, mode='wrap'))
    L = L * (.70 + .30 * smooth(0, .22, y)); return np.clip(np.repeat(L[..., None], 3, 2), .12, 1)
def dip(S, O, b):
    """-> p noktasının saç çizgisinden yukarıda oluşu (m): boyada saç dibi yumuşasın. Çizgi, bu bedendeki yerine alın ölçüsüyle taşınır."""
    A, B = S.B, O.B; y = lambda q, n, e='head': q.joint(n, e)[1]; cz = cizgi(b); a0, b0 = y(A, 'eye.L') , y(B, 'eye.L') - O.y0; k = O.olcu[1]; zc = B.joint('head')[2] - A.joint('head')[2]
    return lambda P: P[:, 1] - (b0 + (cz(np.degrees(np.arctan2(np.abs(P[:, 0]), P[:, 2] - .045 * k - zc))) - a0) * k)

def siper(S, g, b):
    """Kasketin siperi ya da şapkanın geniş kenarı: kubbenin alt ucundan dışa, üstü ve altı olan ince bir dil. g: sac() ızgarası."""
    boy, c0, dus = b['siper']; tam = c0 == 9; C = list(range(0, 19)) if tam else list(range(9 - c0 + 1, 9 + c0)); R = [[], [], [], []]; uv = [[], [], [], []]
    kac = {}
    for i, c in enumerate(C):
        k = abs(c - 9); isa = 1 if c >= 9 else -1; j = g.id[1][c]; x = np.sin(rad(ACI[k])) * isa; z = np.cos(rad(ACI[k])); f = 1. if tam else np.sqrt(max(1 - (k / (c0 - .35)) ** 2.4, 0)); u = i / (len(C) - 1)
        if tam and i == len(C) - 1: q = [r[0] for r in R]
        else:
            d = np.array([x * boy * (1 if tam else .30), -dus * (1 if tam else (.25 + 1.0 * (k / c0) ** 2)), z * boy]) * f; q = [S.kopya(j, d=(0, .001, 0)), S.kopya(j, d=tuple(d + [0, .001, 0])), S.kopya(j, d=tuple(d * .985 + [0, -.0035, 0])), S.kopya(j, n=-.004, d=(0, -.0025, 0))]
        for r, a, w, v in zip(R, q, uv, (.02, .10, .10, .02)): r.append(a); w.append((u, v))
    return Izgara(R, uv, ayna=len(C) // 2)
def siper_kad(b, k):
    n = 19 if b['siper'][1] == 9 else 2 * b['siper'][1] - 1; o = n // 2; return [(None, None), ([0, 1, 2, 3], sorted({0, o, n - 1} | {o + i for i in (-6, -3, 3, 6, 2, -2) if 0 < o + i < n - 1 and (n > 10) == (abs(i) != 2)})), ([0, 1], [0, o // 2, o, o + (o + 1) // 2, n - 1]), ([0, 1], [0, o // 2, o, o + (o + 1) // 2, n - 1] if n == 19 else [0, o, n - 1])][k]
def kuyruk(S, yol, yar, n=6):
    """Bağlanmış saç: yol boyunca (şablonda m) yarıçapı değişen kapalı boru; başla döner, ucu tek noktadır."""
    yol = np.array(yol, float); ids, uv = [], []; kok = S.yakin(yol[0], 'bas')
    for j, (p, r) in enumerate(zip(yol, yar)):
        e = unit(yol[min(j + 1, len(yol) - 1)] - yol[max(j - 1, 0)]); f = unit(np.array([0, 0, 1.]) - e * e[2]); q = np.cross(e, f)
        if r == 0: k = S.ekle(kok, d=tuple(p - kok[2]), bolge=BAS); h = [k] * n
        else: h = [S.ekle(kok, d=tuple(p + (f * np.cos(a) + q * np.sin(a)) * r - kok[2]), bolge=BAS) for a in np.arange(n) * 2 * np.pi / n]
        ids.append(h + [h[0]]); uv.append([(.15 + .5 * i / n, .95 - .9 * j / (len(yol) - 1)) for i in range(n + 1)])
    return Izgara(ids, uv, ayna=0)
ATKUYRUK = [((0, 1.712, -.068), (0, 1.722, -.092), (0, 1.690, -.128), (0, 1.600, -.132), (0, 1.500, -.112)), (.012, .017, .027, .022, 0)]
CIFTKUYRUK = lambda g: [((g * .056, 1.664, -.024), (g * .084, 1.668, -.030), (g * .112, 1.632, -.030), (g * .116, 1.560, -.018), (g * .104, 1.480, .004)), (.010, .014, .024, .020, 0)]
def kupe(S, g, r=.0050):
    b = S.isin([g * .3, 1.5975, .0545], [-g, 0, 0]); P = b[2]; m = P + [g * .002, -.004, 0]; k = [S.ekle(b, d=tuple(m + np.array(d) * r - P), bolge=BAS) for d in ((0, 1, 0), (1, 0, 0), (0, 0, 1), (-1, 0, 0), (0, 0, -1), (0, -1, 0))]
    return Izgara([[k[0]] * 5, k[1:5] + [k[1]], [k[5]] * 5], [[(.5, .5)] * 5] * 3, ayna=0)
def topuz(S, y=1.735, z=-.050, r=.034):
    """Tepenin arkasında toplanmış saç: küçük kapalı küre."""
    b = S.yakin([0, y, z], 'bas'); P = b[2]; m = P + unit(P - MERKEZ) * r * .82; ids = []; uv = []
    for j, e in enumerate((-90, -40, 5, 50, 90)):
        t = S.ekle(b, d=tuple(m + [0, np.sin(rad(e)) * r, 0] - P), bolge=BAS) if abs(e) == 90 else None; q = []
        for i in range(8): a = rad(i * 45); q.append(t if t is not None else S.ekle(b, d=tuple(m + np.array([np.sin(a) * np.cos(rad(e)), np.sin(rad(e)), np.cos(a) * np.cos(rad(e))]) * r - P), bolge=BAS))
        ids.append(q + [q[0]]); uv.append([(i / 8, .1 + .2 * j) for i in range(9)])
    return Izgara(ids, uv, ayna=0)
def gozluk(S, tur='yuvarlak'):
    """Çerçeve ve saplar: her camda kapalı ince halka, burnun üstünde köprü. -> (çerçeve ızgaraları, cam ızgaraları)"""
    cer, cam = [], []; rx, ry, us = {'yuvarlak': (.0225, .0205, 2.2), 'kose': (.0245, .0180, 3.6), 'gunes': (.0275, .0215, 3.0)}[tur]; on = np.mean([S.isin([x, 1.640, .6], [0, 0, -1])[2][2] for x in (.015, .045)]); mer = np.array([.0335, 1.6365, on + .0095])  # göz yuvası boştur: ölçü iki yanından alınır
    def nokta(p): h = S.yakin([np.sign(p[0]) * min(abs(p[0]), .06) if abs(p[0]) > 1e-6 else 0, p[1], .12], 'bas') if p[2] > .1 else S.yakin(p, 'bas'); return S.ekle(h, d=tuple(np.array(p) - h[2]), bolge=BAS)
    for g in (1, -1):
        A = [rad(a) for a in range(0, 360, 36)]; e = lambda k, dz: [nokta(np.array([g * (mer[0] + (rx + k) * np.sign(np.cos(a)) * abs(np.cos(a)) ** (2 / us)), mer[1] + (ry + k) * np.sign(np.sin(a)) * abs(np.sin(a)) ** (2 / us), mer[2] - dz - .0060 * np.cos(a)])) for a in A]
        ic, dis = e(0, 0), e(.0032, 0); kap = lambda q: (q + [q[0]])[::g]; cer.append(Izgara([kap(dis), kap(ic)], [[(.1 + .08 * i, v) for i in range(11)] for v in (.6, .4)], ayna=0)); o = nokta(np.array([g * mer[0], mer[1], mer[2] + .0008])); cam.append(Izgara([kap(ic), [o] * 11], [[(.5 + .4 * np.cos(a), .5 + .4 * np.sin(a)) for a in A + [0]], [(.5, .5)] * 11], ayna=0))
        x = mer[0] + rx + .002; kul = S.isin([.2, 1.648, .030], [-1, 0, 0], 'bas')[2][0] + .004; y = mer[1] + ry * .45; q = [[nokta(np.array([g * x, y + s, mer[2] - .0065])), nokta(np.array([g * kul, y + s * .8 + .002, .098])), nokta(np.array([g * kul, y + s * .7 + .002, .040]))] for s in (.0028, -.0022)]; cer.append(Izgara([r[::g] for r in q], [[(.2, v), (.5, v), (.9, v)] for v in (.6, .4)], ayna=0))
    p = [[nokta(np.array([sx * (mer[0] - rx - .001), mer[1] + .004 + s, mer[2] + .0068])) for sx in (-1, 1)] for s in (.0018, -.0018)]; cer.append(Izgara(p, [[(.3, v), (.7, v)] for v in (.6, .4)], ayna=0)); return cer, cam
