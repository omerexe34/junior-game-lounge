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
    'kisa': dict(cizgi=[1.712, 1.712, 1.711, 1.707, 1.694, 1.672, 1.634, 1.606, 1.588, 1.582], uc=[.012, .012, .011, .008, .005, .004, .004, .005, .006, .006], orta=[.021, .021, .020, .018, .014, .011, .010, .012, .014, .014], ust=.020),
    'dolgun': dict(cizgi=[1.708, 1.708, 1.708, 1.704, 1.692, 1.668, 1.630, 1.600, 1.578, 1.570], uc=[.018, .018, .018, .016, .012, .008, .008, .010, .012, .012], orta=[.032, .033, .034, .032, .028, .023, .021, .022, .024, .024], ust=.032),
    'dazlak': dict(cizgi=[1.712, 1.712, 1.711, 1.707, 1.694, 1.672, 1.632, 1.603, 1.584, 1.578], uc=.0015, orta=.004, ust=.004),
    'kivircik': dict(cizgi=[1.712, 1.712, 1.711, 1.706, 1.694, 1.672, 1.632, 1.602, 1.582, 1.576], uc=[.016, .016, .016, .014, .012, .010, .010, .012, .013, .013], orta=[.034, .036, .034, .036, .032, .030, .028, .030, .032, .032], ust=.036),
    'afro': dict(cizgi=[1.712, 1.712, 1.711, 1.706, 1.692, 1.670, 1.636, 1.602, 1.580, 1.574], uc=[.030, .030, .030, .030, .030, .030, .030, .034, .036, .036], orta=.062, ust=.060),
    'kel': dict(cizgi=[1.747, 1.747, 1.746, 1.744, 1.735, 1.700, 1.636, 1.606, 1.588, 1.582], uc=[.0, .0, .0, .0, .002, .005, .006, .007, .008, .008], orta=[.0, .0, .0, .001, .003, .010, .012, .014, .014, .014], ust=.000),
    'topuz': dict(cizgi=[1.714, 1.713, 1.710, 1.703, 1.690, 1.668, 1.632, 1.598, 1.574, 1.566], uc=[.006, .006, .006, .005, .004, .004, .004, .004, .005, .005], orta=[.013, .013, .013, .012, .011, .010, .010, .011, .012, .012], ust=.013),
    'bob': dict(cizgi=[1.690, 1.690, 1.690, 1.690, 1.690, None, None, None, None, None], uc=[.012, .012, .012, .012, .012, .010, .020, .024, .022, .020], orta=[.022, .022, .022, .022, .022, .022, .024, .026, .026, .026], ust=.024, dip=[None] * 5 + [(1.553, .073, .066), (1.548, .084, .046), (1.545, .078, -.006), (1.538, .050, -.056), (1.534, 0, -.072)]),
    'uzun': dict(cizgi=[1.716, 1.715, 1.711, 1.702, 1.688, None, None, None, None, None], uc=[.008, .009, .010, .010, .010, .006, .014, .020, .020, .018], orta=[.017, .019, .021, .022, .021, .018, .021, .024, .024, .023], ust=.021, dip=[None] * 5 + [(1.395, .088, .058), (1.375, .122, .030), (1.360, .112, -.066), (1.345, .066, -.104), (1.340, 0, -.108)]),
    'kahkul': dict(cizgi=[1.678, 1.678, 1.678, 1.679, 1.680, 1.668, 1.632, 1.600, 1.578, 1.570], uc=[.008, .008, .008, .008, .008, .006, .005, .005, .006, .006], orta=[.018, .018, .018, .018, .017, .013, .012, .013, .014, .014], ust=.016),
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
    b = BICIM[ad]; uc, orta, ust = _liste(b['uc']), _liste(b['orta']), b['ust']; ids = [[] for _ in SATIR]; V = []; dip = b.get('dip') or [None] * 10; tac = S.isin([0, 1.6, .030], [0, 1, 0], 'bas'); t0 = S.ekle(tac, n=ust * kat, bolge=BAS)
    for c, a in enumerate(ACI):
        q = {k: [] for k in SATIR}; y0 = b['cizgi'][c]
        for g in ((1, -1) if c not in (0, 9) else (1,)):
            h = _ucta(S, g, a, y0 if y0 is not None else 1.640); d = h[2] - MERKEZ; e0 = np.arctan2(d[1], np.hypot(d[0], d[2])); e = lambda p: e0 + (np.pi / 2 - e0) * p; P = [(.36, orta[c]), (.62, orta[c] * .5 + ust * .5), (.83, ust)]
            if dip[c] is None: q['ic'].append(S.ekle(h, n=-.004, bolge=BAS)); k = S.ekle(h, n=uc[c] * kat, d=(0, .001, 0), bolge=BAS); q['uc'].append(k); q['alt'].append(k); q['yan'].append(S.ekle(_yon(S, g, a, e(.16)), n=(uc[c] * .35 + orta[c] * .65) * kat, bolge=BAS))
            else:
                y, x, z = dip[c]; ye = S.yakin([g * x, y, z]); koy = lambda x, y, z: (lambda i: (S.w.__setitem__(i, _bagla(y)), i)[1])(S.ekle(S.yakin([g * x, y, z]), d=tuple(np.array([g * x, y, z]) - S.yakin([g * x, y, z])[2]), bolge=BAS)); ust_ = S.X[S.T[h[0]]].T @ h[1] + S.N[S.T[h[0]]].T @ h[1] * uc[c] * kat; x1, y1, z1 = ust_ * [g, 1, 1]
                q['ic'].append(koy(x * .80, y + .012, z * .80 + .035 * .2)); q['uc'].append(koy(x, y, z)); f = .62 if y > 1.5 else .52; k = np.array([x + (x1 - x) * f, y + (y1 - y) * f, z + (z1 - z) * f]); r = np.array([k[0], 0, k[2] - .02]); k = k + unit(r) * b.get('sis', .010) * (c > 5); q['alt'].append(koy(k[0], k[1], k[2])); q['yan'].append(S.ekle(h, n=(uc[c] * .5 + orta[c] * .5) * kat, bolge=BAS))
            for s, (p, n) in zip(('orta', 'ust', 'tepe'), P): q[s].append(S.ekle(_yon(S, g, a, e(p)), n=n * kat, bolge=BAS))
            q['tac'].append(t0)
        for i, k in enumerate(SATIR): ids[i].append((q[k][0], q[k][-1]))
    U = [0, .055, .11, .165, .22, .28, .34, .40, .45, .5]; V = [0., .02, .16, .34, .52, .72, .87, 1.] if b.get('dip') else [0., .04, .04, .22, .46, .68, .85, 1.]
    return Izgara([cift(s) for s in ids], [[(.5 - U[c], v) for c in range(9, 0, -1)] + [(.5 + U[c], v) for c in range(10)] for v in V]), b
def _bagla(y):
    """Sarkan saçın ucu gövdeyle, kökü başla döner."""
    k = float(smooth(1.42, 1.58, y)); w = np.zeros(13); w[2] = .35 + .65 * k; w[1] = 1 - w[2]; return w
def kademe(k):
    r, c = KAD[k]; return ([SATIR.index(x) for x in r] if r else None, sorted({9 - i for i in c} | {9 + i for i in c}) if c else None)
def ortu(b, uv=None, pay=.012):
    """Başın, saçın altında kalan gözleri (kisi.bas ızgarası için at işlevi)."""
    from .kisi import BAS_SATIR
    cz = cizgi(b); ac = [0, 10, 21, 33, 45, 52, 74, 110, 142, 180]; Y = []
    for ad, H in BAS_SATIR:
        s = []
        for c, q in enumerate(H): s.append(Y[-1][c] if q == '=' else (9. if ad == 'tac' else 0. if q == '+' or q[0] in 'uyb' else q[2]))
        Y.append(s)
    return lambda r, r2, c, c2: min(Y[i][abs(j - 9)] - cz(ac[abs(j - 9)]) for i in (r, r2) for j in (c, c2)) > pay
def boya(w=128, h=192, tur='duz', tohum=0):
    """Saçın karosu: renksiz (boyası yuvadan gelir), tel boyunca ince çizgi, uçta koyu, tepeye yakın yumuşak parıltı."""
    g = np.random.default_rng(tohum); from scipy.ndimage import gaussian_filter, gaussian_filter1d; y = 1 - (np.arange(h) + .5) / h; n = gaussian_filter1d(g.normal(size=(h, w * 2)), 1.0, 1, mode='wrap')[:, ::2]
    if tur == 'duz': n = gaussian_filter(np.tile(g.normal(size=(1, w)), (h, 1)) + g.normal(size=(h, w)) * .5, (26, .9), mode='wrap'); n = n / n.std(); L = .80 + .075 * n
    else: n = gaussian_filter(g.normal(size=(h, w)), (3.2, 2.6), mode='wrap'); n = n / n.std(); L = .78 + .12 * np.tanh(n * 1.1)
    if tur == 'duz': L = L + (.17 * np.exp(-((y - .66) / .10) ** 2))[:, None] * (1 + .30 * n)
    L *= (.72 + .28 * smooth(0, .20, y))[:, None]; return np.clip(np.repeat(L[..., None], 3, 2), 0, 1)
