"""Dartmoon Wasp: çıplak gri alüminyum freeride hardtaili. Üst boru kafadan hafif kemerle iner, selenin önünde kırılıp sele borusuna yatık girer; alt boru boynunda ve göbeğin
önünde kırılır, arası dümdüzdür; sele borusu göbekten dik çıkıp geriye yatar. Üst maşa üst borunun doğrultusunda iner ve sele borusunu iki yandan geçer. Dikişler iri ve açıktadır,
vites kablosu sağdan, fren hortumu soldan kelepçelerle dışarıdan gider, sağ alt maşaya siyah lastik sarılıdır. Ölçüler oyuncunun fotoğrafından çözülmüştür."""
import numpy as np
import shapely
from shapely import affinity
from jf import bake, hidroform as K, sdf as S, mesh as M, frame as F
from jf.hidro import X, HALF, Hidro, bukum, gobek_kapak, hat, hortum, cikis, kabartma, kati, kaynak, kilavuz, kulak_yuzu, kur, yumusat, kafa
from jf.hidroform import V
from jf.kabartma import CODE
from parts import drive as D
from bikes.kaya import _yaz, _sik, sele

ID = 'ari'; o = F.load(ID); b, h = o.b, o.h; L = o.head; ax = o.axR; CX = o.chainX
HR0, HR1 = .0290, .0262; STR = .0166; ST1 = b(.391, -.116); DIR = M.unit(ST1 - b(.235, -.0510)); SU = .185; st = lambda s: ST1 + DIR * (s - SU)
dr = lambda y, z, x=0.0: ax + V(x, y, z)  # dingile göre nokta

# ---------------------------------------------------------------- ön üçgen (noktalar göbeğe göre [y, z])
KAFA, KAFAT = kafa(o, HR0, HR1, (.0268, .0250, .0248), .0150, .0110)
ALT = Hidro(bukum([h(.040, .006), b(.5260, .3740), b(.0480, .1330), b(.0040, .0120)], [.095, .055], 170), [(0, .050), (.14, .056), (.60, .058), (.84, .060), (1, .070)], [(0, .0305), (.16, .0312), (.45, .0318), (.70, .0308), (.86, .0275), (1, .0225)], eu=2.75, tap=-.06, kir=1.56, n=170)  # kafadan göbeğe
UST = Hidro(S.curve([h(.0680, -.006), b(.5480, .3520), b(.4640, .2500), b(.3800, .1500), b(.3230, .0830), b(.3060, .0520), b(.2980, .0140), b(.2850, -.0320), b(.2740, -.0740)], 150), [(0, .046), (.30, .042), (.72, .044), (1, .034)], [(0, .0262), (.10, .0243), (.45, .0232), (.68, .0215), (.85, .0190), (1, .0172)], eu=2.8, tap=.08, kir=1.56, n=150)  # kafadan sele borusuna
SELE = Hidro(bukum([ST1, b(.105, .0030), b(.0, .0030)], [.100], 140), [(0, 2 * STR), (.62, 2 * STR), (.90, .0400), (1, .0420)], [(0, STR), (.62, STR), (.90, .0190), (1, .0190)], eu=2.0, n=140)
GOBEK = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0235, round_=.0014)
KUTU = S.slab(yumusat(shapely.Polygon([b(y, z)[1:] for y, z in ((.3740, -.0960), (.3700, -.0860), (.3235, -.0160), (.3060, -.0160), (.2850, -.0620))]), .002, .004), -.0130, .0130, .0022)  # sele borusuyla üst boru arasındaki kapalı köşe takviyesi
LASTIK = S.cyl(X(ax, -.0370), X(ax, .0370), o.Rr + .0060, round_=.020)


def cift(pts, *a, **k):
    """Sol kol ile aynası."""
    s = Hidro([b(y, z, x) for y, z, x in pts], *a, flat=False, **k); g = S.S(lambda p: s.fn(p * [-1, 1, 1]), s.lo * [0, 1, 1] - [s.hi[0], 0, 0], s.hi * [0, 1, 1] - [s.lo[0], 0, 0]); return s, g


SS = [(.2715, -.0480, .0205), (.2590, -.0740, .0265), (.2440, -.1000, .0355), (.2220, -.1360, .0455), (.1790, -.2050, .0520), (.1430, -.2590, .0560), (.1070, -.3130, .0605), (.0700, -.3680, .0670), (.0380, -.4110, .0715)]
CS = [(.005, -.020, .0330), (.0045, -.055, .0410), (.0045, -.105, .0460), (.0045, -.180, .0520), (.0045, -.270, .0600), (.0045, -.345, .0675), (.0060, -.408, .0712)]
SSL, SSR = cift(SS, [(0, .0180), (.15, .0185), (.75, .0172), (1, .0150)], [(0, .0130), (.15, .0128), (.62, .0121), (.85, .0112), (1, .0090)], eu=2.5, kir=1.70, n=100)
CSL, CSR = cift(CS, [(0, .0170), (.20, .0130), (.42, .0145), (1, .0145)], [(0, .0165), (.25, .0160), (.6, .0140), (1, .0120)], eu=2.8, n=80)
XI, XD = .0742, .0815  # kulağın iç ve dış yüzü
_dr = lambda y, z, r: (ax[1] + y, ax[2] + z, r)
KULAK = yumusat(K.hull(_dr(0, 0, .0150), _dr(.0200, .0160, .0060), _dr(-.0165, .0310, .0085)), .003, .0010)  # üst maşayla alt maşayı mil başında kapatan düz kama
KAL = 1.36  # arka kaliper üst maşanın üstünde


def _bosluk(e):
    """Sağda aynakol dişlisine yer: maşanın yanından alınan sığ ezik."""
    return S.cyl(X(o.bb, -CX - .0035), X(o.bb, -CX + .0055), o.ringR + .0045, round_=.002) if e < 0 else S.box(b(0, 0) - [0, .5, 0], (.001, .001, .001))


def on_ucgen(f):
    kovan = S.cyl(h(-.05), h(L + .05), .0190); f.add(kati(S.union(S.cut(ALT, kovan), S.cut(UST, kovan), SELE, GOBEK, k=.0009), .0019, half=True), 'paint'); f.add(kati(KAFAT, .0019, half=True), 'paint'); f.add(kati(KUTU, .0014, half=True), 'paint')


def arka(f):
    """Maşalar, sacdan kesilmiş kulaklar, iki köprü, maşanın üstünde fren ayağı."""
    ic = S.cyl(st(-.10), st(.12), STR - .003)
    for e, s, c in ((1, SSL, CSL), (-1, SSR, CSR)):
        f.add(kati(S.cut(s, ic), .0017), 'paint'); f.add(kati(S.cut(c, S.cyl(X(o.bb, -.06), X(o.bb, .06), .0190), LASTIK, _bosluk(e), k=.0015), .0017), 'paint')
        f.add(M.plate(KULAK.difference(F.disc2(ax, .0061)), *((XI, XD) if e > 0 else (-XD, -XI)), .0010), 'paint'); f.add(M.ring(X(ax, e * XD), X(ax, e * (XD + .0006)), .0135, .0062, 32, .0002), 'alloy', 1)
    f.add(kati(S.cut(S.cyl(b(.2130, -.1500, -.046), b(.2130, -.1500, .046), .0078), LASTIK), .0012), 'paint'); kop = S.slab(yumusat(shapely.Polygon([b(y, z)[1:] for y, z in ((.014, -.018), (.0145, -.052), (-.0080, -.052), (-.0095, -.018))]), .003, .003), -.043, .043, .002)
    f.add(kati(S.cut(kop, LASTIK, S.cyl(X(o.bb, -.06), X(o.bb, .06), .0190), k=.003), .0016), 'paint')
    f.add(kati(F.post_mount(o, KAL, [X(dr(.0600, .0420), .0700), X(dr(.0260, -.0010), .0745)]), .0013), 'paint'); kulak_yuzu(f, o, KAL)


def dikis(f):
    """Açıkta duran yatık TIG dikişleri: telefonda da borunun dibinde ince bir ışık halkası."""
    for A, B, kw in ((ALT, KAFA, {}), (UST, KAFA, {}), (UST, ALT, {}), (UST, SELE, {}), (ALT, GOBEK, {}), (SELE, GOBEK, {}), (SELE, ALT, {}), (KUTU, SELE, {}), (KUTU, UST, {}), (SSL, SELE, {'k': 1}), (SSL, UST, {'k': 1}), (CSL, GOBEK, {'k': 1})):
        w = kaynak(A, B, r=.0037, pitch=.0046, lift=.0004, dalga=.38)
        if w: f.add(w, 'weld', 1); kw.get('k') and f.add(M.mirror(w), 'weld', 1)


def uclar(f):
    """Aktarıcı kulağı ve boydan boya mil."""
    km = dr(-.027, .010); hang = yumusat(shapely.unary_union([F.disc2(ax, .0140), F.hull2([(ax, .0115), (dr(-.015, .0060), .0086)]), F.hull2([(dr(-.015, .0060), .0080), (km, .0084)])]), .006).difference(F.disc2(ax, .0061))
    f.add(M.plate(hang.difference(F.disc2(km, .0048)), -.0880, -(XD + .0004), .0008), 'ano'); f.add(M.lathe([(.0076, 0), (.0076, .0068), (.0070, .0074), (.0046, .0074), (.0046, .0030)], X(km, -.0826), (-1, 0, 0), 24), 'ano', 1)
    f.add(M.rod(X(ax, -.0888), X(ax, XD + .001), .0060, seg=20), 'steel'); f.add(M.lathe([(.0104, -.0004), (.0104, .0010), (.0096, .0017), (.0060, .0017)], X(ax, -.0880), (-1, 0, 0), 28), 'ano')
    f.add(M.lathe([(.0110, -.0010), (.0110, .0042), (.0098, .0056), (.0046, .0056), (.0040, .0010), (0, .0010)], X(ax, XD), (1, 0, 0), 30), 'ano')


SARGI = Hidro([b(y, z, -x) for y, z, x in ((.0045, -.074, .0432), (.0045, -.105, .0460), (.0045, -.180, .0520), (.0045, -.270, .0600), (.0045, -.345, .0675), (.0058, -.394, .0707))], [(0, .0170), (.5, .0186), (1, .0186)], [(0, .0184), (.5, .0178), (1, .0150)], eu=2.6, n=90, flat=False)


def sargi(f):
    """Sağ alt maşaya sıkıca sarılmış eski iç lastik: sık, düzgün bindirmeler. Düzeyler ayrı ızgaradan kurulur."""
    LB = float(np.linalg.norm(np.diff(SARGI.C, axis=0), axis=1).sum())
    def yuz(t, a, d):
        s = t * LB; k = np.mod(s / .0092 - .16 * np.sin(a + .4), 1); uc = np.clip(np.minimum(t, 1 - t) / .012, 0, 1); return SARGI.surf(t, a, (.0011 * (1 - k) * np.clip(k / .10, 0, 1) * d + .0004 * np.sin(s * 95 + a) - .0002) * uc - .0030 * (1 - uc))
    for kod, m_, n_, d in zip(CODE, (210, 120, 14, 8), (20, 14, 10, 7), (1, .8, 0, 0)):
        P = np.array([[yuz(t, a, d) for a in np.arange(n_) / n_ * 2 * np.pi] for t in np.linspace(0, 1, m_)]); T = np.gradient(P, axis=0); Q = np.roll(P, -1, 1) - np.roll(P, 1, 1); N = np.cross(T, Q); N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-12
        if (N * (P - P.mean(1, keepdims=True))).sum() < 0: N = -N
        i, j = (g.ravel() for g in np.meshgrid(np.arange(m_ - 1), np.arange(n_), indexing='ij')); j2 = (j + 1) % n_; q = lambda a, c: a * n_ + c; t = np.concatenate([np.stack([q(i, j), q(i + 1, j), q(i + 1, j2)], 1), np.stack([q(i, j), q(i + 1, j2), q(i, j2)], 1)])
        P, N = P.reshape(-1, 3), N.reshape(-1, 3); e = np.einsum('ij,ij->i', np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]), N[t[:, 0]]).sum(); f.add((P, N, t if e > 0 else t[:, ::-1]), 'rubber', kod)


# Dışarıdan giden hatlar: üst borunun iki alt kenarında, üst maşanın karnında. Aynalı maşa için yol solda kurulur, vites kablosu sağa çevrilir.
_ust, _masa = np.linspace(.16, .97, 9), np.linspace(.26, .80, 7); DON = V(-1, 1, 1)
_yol = hat(UST, [(t, 52) for t in _ust], .0052) + hat(SSL, [(t, 100) for t in _masa], .0052)
FREN = S.curve(_yol[:-1] + [SSL.surf(.80, np.radians(60)) + V(.007, -.004, 0)], 90); VITES = S.curve([p * DON for p in _yol + hat(SSL, [(.92, 105)], .0060)], 90)
TU, TM = (.24, .50, .70, .90), (.36, .62)


_yay = lambda r, a, c, n=30: [(o.bb[1] + r * np.sin(t), o.bb[2] + r * np.cos(t)) for t in np.radians(np.linspace(a, c, n))]
TACO = yumusat(shapely.Polygon(_yay(.0735, -108, -12) + _yay(.0480, -12, -108)), .004, .004)  # aynakolun altındaki darbe siperi

BC = [_yay(.0608, a, a, 1)[0] for a in (-88, -32)]
BAG = yumusat(shapely.unary_union([F.disc2(o.bb, .0285), *[K.hull((*o.bb[1:], .0150), (*q, .0075)) for q in BC]]), .006, .002).difference(F.disc2(o.bb, .0222))


def donanim(f):
    """Göbek kapakları, iki dış hat ve kelepçeleri, alt boruda perçin somunlar."""
    gobek_kapak(f, o, HALF, .0218); hortum(f, FREN, .0030); f.add(M.sweep(VITES, .0028, 10, caps=True), 'rubber'); f.add(M.plate(TACO, -CX + .0070, -CX + .0115, .0010), 'plastic')
    f.add(M.plate(BAG, -CX + .0092, -HALF - .0002, .0008), 'ano')                                                    # siperin ayağı: göbeğin ağzına geçen halka ile iki kol, sipere iki cıvatayla
    for q in BC: f.add(M.bolt(X([0, *q], -CX + .0070), (-1, 0, 0), .0042, h=.0018, kind='flat', seg=14), 'steel', 1); g = M.Part('k')
    for t in TU: kilavuz(g, UST, t, 52, r=.0027)
    for t in TM: kilavuz(g, SSL, t, 100, r=.0027)
    f.merge(g); f.merge(g, np.diag([-1., 1, 1]))  # kelepçeler iki yanda aynıdır
    for t in (.56, .66): p = ALT.surf(t, -np.pi / 2); n = M.unit(S.grad(ALT, p[None])[0]); f.add(M.rod(p - n * .002, p + n * .0016, .0058, seg=18, chamfer=.0005), 'alloy', 1); f.add(M.bolt(p + n * .0014, n, .0042, h=.0024, kind='dome', seg=14), 'steel', 1)


SECTIONS = {'govde': on_ucgen, 'arka': arka, 'dikis': dikis, 'uclar': uclar, 'donanim': donanim}; BORULAR = [ALT, UST, SELE, KAFA, GOBEK, SSL, SSR, CSL, CSR]


def karin_yazi(f):
    """Alt borunun karnını baştan sona dolduran siyah ad: göbekten kafaya doğru okunur, yandan bakınca görünmez (fotoğraftaki gibi)."""
    LA = np.r_[0, np.cumsum(np.linalg.norm(np.diff(ALT.C, axis=0), axis=1))]; A = np.radians(np.linspace(30, 150, 61)); Q = np.array([ALT.surf(.5, a) for a in A]); u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]; u -= u[30]
    yer = lambda p: ALT.surf(float(np.interp(ORTA - p[1], LA, np.linspace(0, 1, len(LA)))), float(np.interp(p[2], u, A)))
    for kod, res in ((CODE[0], .0060), (CODE[1], .0120), (CODE[2], .0300)):
        v, n, t = M.plate(_yaz('DARTMOON', .0385, .455, 'koseli'), 0, .0005, bevel=.0001 if kod != CODE[2] else 0, res=.003 if kod != CODE[2] else .012); v, t = _sik(v, t, res); P = np.array([yer(p) for p in v]); N = M.unit(S.grad(ALT, P)); P = P + N * (v[:, :1] + .0004)
        if kod == CODE[2]: o_ = v[t][:, :, 0].min(1) > .0004; t = t[o_]
        e = np.einsum('ij,ij->i', np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]), N[t[:, 0]]).sum(); f.add((P, N, t if e > 0 else t[:, ::-1]), 'dark', kod)


ORTA = .330  # yazının ortası: kafadan boru boyunca


def kafa_yazi(f):
    """Kafa borusunun iki yanına ikişer satır sarılan ad."""
    for e in (-1, 1):
        for i, w in enumerate(('DART', 'MOON')): g = affinity.translate(affinity.rotate(_yaz(w, .0150, .0610, 'dar'), 90, origin=(0, 0)), e * .0225 + (i - .5) * .0188, 0); f.add(kati(kabartma(o, g, .0257, -.0015, .0010, .0520, .0001), .00055), 'dark', 1)


def frame():
    f = M.Part('frame'); f.merge(kur(SECTIONS, BORULAR, 1.0)); sargi(f); karin_yazi(f); kafa_yazi(f)
    f.add(M.lathe([(.0165, L + .0006), (HR1, L + .0006), (HR1 - .0008, L + .004), (HR1 - .0055, L + .0078), (.0165, L + .0078)], o.h(0), o.up, 56), 'ano')
    f.add(M.lathe([(.0200, -.0078), (HR0 - .0018, -.0078), (HR0 - .0004, -.0068), (HR0 + .0012, .0002), (HR0 + .0012, .0070), (HR0 + .0004, .0078), (.0240, .0082)], o.h(0), o.up, 56), 'ano')
    K.clamp(f, st(SU - .0125), st(SU + .0010), STR, .0044, 'link', side=-1); return f


def ayna():
    """32 diş: ince dış çember, göbekten kıvrılıp çıkan altı ince kol, kolların arası bomboş."""
    R = D.toothR(32); w = D.spokes(6, .0290, R - .0088, .0033, 24, .0030); return D.lockring(D.sprocket('ring_ari', 32, w, (), coarse=[q.simplify(.0018) for q in w], hub=.0256))


# İri gövdeli iniş aktarıcısı: dış baklası parlak gümüş, kavrama kovanı kalın, kolu çelik. Makaraların yeri mech_dh ile aynıdır.
D.MECH['mech_ari'] = {**D.MECH['mech_dh'], 'w': (.0150, .0132), 'drum': .0172, 'B': (-.0345, -.0245), 'P': (-.0640, -.0095), 'bakla': 'alloy', 'kol': 'steel', 'kafes': 1.55}
PARTS = {'frame': frame, 'sele': lambda: sele(True), 'ring_ari': ayna, 'mech_ari.body': lambda: D.mech_body('mech_ari'), 'mech_ari.cage': lambda: D.mech_cage('mech_ari')}; BAKE = {'scale': 0.8}
_agiz = lambda C: [F.vec(C[0]), F.vec(M.unit(C[0] - C[1]) + V(0, 0, .25))]
_dur, _yon = D.stop_at(D.MECH['mech_ari'])
META = {'mech_ari': {'hose': [F.vec(_dur + _yon * .0118), F.vec(_yon)]}, 'ports': {'rear': _agiz(FREN), 'gear': _agiz(VITES)}, 'exit': {'rear': cikis(FREN), 'gear': cikis(VITES)}, 'caliper': KAL, 'caliperBone': 'frame', 'hanger': F.vec(X(dr(-.027, .010), -.0901)), 'post': {'r': .0154, 'top': F.vec(st(SU)), 'dir': F.vec(DIR)}}
OCCLUDERS = lambda P: {n: bake.Occluder([P[n]]) for n in P}
FAR = lambda P: {n: bake.far_occluders([P[n]]) for n in P}
LOOK = {'paint': ('#85888b', .3, .9, .3), 'weld': ('#7c7f82', .36, .9, .1), 'link': ('#8d2f94', .32, .85, 0)}
VIEWS = lambda: F.side_views(o)
