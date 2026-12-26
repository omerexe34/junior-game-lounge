"""Ravine Zeno: sert patika hardtaili (alüminyum, 29 teker, 150 mm çatal). Üst boru kafadan sele borusuna cetvelle çizilmiş gibi iner, sırtı düz ve kenarı keskindir;
üst maşalar bir basamak aşağıda aynı eğimi sürdürür. Ön üçgen tek kabartma gövde (jf/kabartma.py), arka üçgen dövme yoke ve hidroform kollar (jf/hidro.py)."""
import copy
import numpy as np
import shapely
from scipy.interpolate import PchipInterpolator
from jf import fast, hidroform as K, sdf as S, mesh as M, frame as F
from jf.hidro import X, HALF, gobek_kapak, kati, kaynak, kulak_yuzu, kur, rozet, yumusat
from jf.hidroform import V, field, poly, hull
from jf.kabartma import Relief as R

ID = 'yoruk'; o = F.load(ID); b, h = o.b, o.h; L = o.head; ax = o.axR; B2 = o.bb[1:]
dr = lambda y, z, x=0.0: ax + V(x, y, z)  # dingile göre nokta
H = lambda d, f=0.0: h(d, f)[1:]
HR0, HR1 = .0287, .0254; DIR = M.unit(V(0, .3480, -.0872)); st = lambda s, z=0.0, x=0.0: o.bb + DIR * s + V(x, 0, z)  # sele borusu ekseninde s metre
STR, SU, SK = .0181, .3680, .3420  # sele borusunun yarıçapı, ağzı, üst boru sırtının ekseni kestiği yer

# ---------------------------------------------------------------- ön üçgen
T0, T1 = H(L - .0035, -.016), st(SK)[1:]; TU = M.unit(T0 - T1); TN = V(TU[1], -TU[0]) * (1 if TU[1] > 0 else -1)  # üst borunun sırt çizgisi, yukarı bakan dik
tt = lambda s, d=0.0: T1 + TU * s - TN * d; TL = np.linalg.norm(T0 - T1); TD = lambda s: .0340 + (.0430 - .0340) * s / TL  # s: sele borusundan öne, d: sırttan aşağı
D1 = H(.0035, -.0585); _u = M.unit(D1 - B2); D2 = B2 - V(_u[1], -_u[0]) * .0262; DU = M.unit(D1 - D2); DN = V(DU[1], -DU[0]); dt = lambda s, d=0.0: D2 + DU * s + DN * d; DL = np.linalg.norm(D1 - D2)  # alt borunun karnı; d: karından içeri
DD = lambda s: .0700 + .0080 * s / DL; _yum = lambda t: (lambda k: k * k * (3 - 2 * k))(np.clip(t, 0, 1)); BE = lambda s: .0190 * _yum((s + .015) / .175) * _yum((DL + .010 - s) / .150)  # karnın bükümü: göbekten dik kalkar, ortada 57 mm kalır, kafada yeniden derinleşir
SN = V(-DIR[2], DIR[1]); se = lambda s, d=0.0: B2 + DIR[1:] * s + SN * d  # sele borusu, d: öne


def side():
    """Ön üçgenin yan silueti: üst borunun sırtı ve alt borunun karnı düz iki çizgi, arada tek pencere."""
    out = poly((*H(L - .003), 0), (*T0, .002), (*tt(.020), .004), (*se(SK + .012, STR), .004), (*se(SK, 0), 0), (*se(SK - .06, -STR), .02), (*se(.110, -STR), .10), (*se(.040, -.0225), .03), (*se(-.012, -.0262), .024),
               (*(B2 - DU * .012 - DN * .0262), .024), *[(*dt(s, BE(s)), 0) for s in np.linspace(.05, DL - .02, 26)], (*D1, .040), (*H(.0050, -.024), .012), (*H(.001, -.018), 0), (*H(.001), 0))
    a, c = tt(.03, TD(.03)), tt(TL, TD(TL)); e, g = dt(.05, DD(.05)), dt(DL, DD(DL)); q, r = se(.08, STR), se(.30, STR)
    win = poly((*K.meet((a, c), (q, r)), .013), (*K.meet((a, c), (e, g)), .015), (*K.meet((e, g), (q, r)), .017))
    head = poly((*H(.0005, HR0), 0), (*H(L - .0005, HR1), 0), (*H(L - .0005, -HR1), 0), (*H(.0005, -HR0), 0)); mast = poly((*se(SU, -STR), 0), (*se(SU, STR), 0), (*se(.10, STR), 0), (*se(.10, -STR), 0))
    return K.fil([out.difference(win), head, mast], .009)


# Kesitler: her boru iki keskin kırımlı düz yanak. Sırttaki pah ışığı alır, karındaki gölgede kalır; yazı ikisinin arasındaki düz yüzde durur.
_yan = lambda y, z, a, n, u: ((y - a[0]) * n[0] + (z - a[1]) * n[1], (y - a[0]) * u[0] + (z - a[1]) * u[1])  # a noktasından dik (n) ve boyuna (u) uzaklık
_ust = lambda v: np.maximum(v, 0); PT, PB, PD = .0095, .0070, .0125  # pah yükseklikleri: üst borunun sırtı, altı, alt boru
TW = lambda s: np.interp(s, [0, .16, .42, .60], [.0190, .0196, .0238, .0270]); DW = lambda s: np.interp(s, [0, .20, .68], [.0345, .0322, .0300])
SW = lambda s: np.interp(s, [0, .05, .10, .26], [.0365, .0325, .0250, .0120])
KE = M.unit(H(L) - H(0)); _kafa = lambda y, z: .9 * _ust((z - H(0)[1]) * KE[0] - (y - H(0)[0]) * KE[1] - .0020)  # borular kafa borusunun ekseninde biter: önü yuvarlak kalır
def _tt(y, z): d, s = _yan(y, z, T1, -TN, TU); return TW(s) - .85 * _ust(PT - d) - .09 * _ust(d - PT) - .85 * _ust(d - TD(s) + PB) - .8 * _ust(d - TD(s)) - 1.2 * _ust(.004 - s) - _kafa(y, z)
def _dt(y, z): d, s = _yan(y, z, D2, DN, DU); e = PD + BE(s); return DW(s) - .80 * _ust(e - d) - .05 * _ust(d - e) - .80 * _ust(d - DD(s) + PD) - .8 * _ust(d - DD(s)) - _kafa(y, z)
def _st(y, z): d, s = _yan(y, z, B2, SN, DIR[1:]); return SW(s) - .75 * _ust(np.abs(d) - .0100)
def _perde(y, z): return .0080 - _kafa(y, z) - 1.2 * _ust(-.0040 - _yan(y, z, B2, SN, DIR[1:])[0])  # boruların arasını dolduran perde; kafanın önünde ve sele borusunun ensesinde yer açar
def _tum(y, z): return np.maximum.reduce([_tt(y, z), _dt(y, z), _st(y, z), _perde(y, z)])
_ciz = lambda f, *q: shapely.LineString([f(*k) for k in q])
_f = lambda t, a, c: field(*[(*tt(s, .02), t) for s in (0, .2, .4)], *[(*dt(s, .04), t) for s in (.1, .3, .5)], (*se(0), c), (*se(.2), a), (*H(.06), t)); _fd, _fc = _f(.0020, .0060, .0080), _f(.0009, .0024, .0040)
PORT = {'rear': (dt(DL - .050, .050), 1), 'drop': (dt(DL - .064, .059), -1), 'gear': (dt(DL - .050, .043), -1)}  # hortumların gövdeye girdiği yerler: kafanın hemen arkası, yazının önü
ZIRH = shapely.Polygon([dt(-.020, -.02), dt(-.004, .010), *[dt(s, .0138 + BE(s)) for s in np.linspace(.012, .268, 14)], dt(.284, .004 + BE(.284)), dt(.288, BE(.288) - .02)]).buffer(-.003).buffer(.003)  # alt borunun karnındaki kauçuğun yeri
_halka = [shapely.Point(*q).buffer(c, quad_segs=3).exterior for q, _ in PORT.values() for c in (.0135, .0170)] + [ZIRH.buffer(c).exterior for c in (.0005, .0050)]  # ağzın ve kauçuğun gölgesi komşu köşelere yayılmasın
YAN = side(); BODY_D = fast.flat(YAN, .001, .03)
BODY = (R(YAN, _perde, .0016).add(_tt, _ciz(tt, (.0, PT), (TL, PT)), *[_ciz(tt, *[(s, TD(s) - k) for s in (.0, TL)]) for k in (PB,)]).add(_dt, _ciz(dt, *[(s, PD + BE(s)) for s in np.linspace(0, DL, 22)]), _ciz(dt, *[(s, DD(s) - PD) for s in (.0, DL)])).add(_st).cut(_tum, *_halka[:-2], to=1).cut(_tum, *_halka[-2:], to=2)
        .cut(lambda y, z: _tum(y, z) - _fc(y, z) * (1 + BODY_D(y, z) / _fd(y, z))).tube(H(0), H(L), HR0, .006, HR1).tube(se(.10), se(SU), STR, .005).boss(B2, .0245, HALF, to=3))
GOVDE = BODY.sdf()


# ---------------------------------------------------------------- arka üçgen
# Üst maşa, dropout ve alt maşa tek dövme kol: dış yüzünde iki maşayı boydan boya izleyip dingilde buluşan kırım, içi düz. Orta düzlemi dingilden uzaklığa bağlıdır.
KAL = .30; XA, XB, XM = .0742, .0826, .0784  # arka kaliper açısı; dropoutun iç, dış ve orta düzlemi
A0 = ax[1:]; SJ = .2620; UA = M.unit(st(SJ)[1:] - A0); NA = V(UA[1], -UA[0]); SL_ = np.linalg.norm(st(SJ)[1:] - A0); A = lambda r, d=0.0: A0 + UA * r + NA * d; bb2 = lambda y, z: b(y, z)[1:]
SH = lambda r: np.interp(r, [.05, .20, SL_], [.0092, .0104, .0142])  # üst maşanın yandan yarı boyu
UB = M.unit(bb2(.0030, -.100) - A0); NB = V(UB[1], -UB[0]); B = lambda r, d=0.0: A0 + UB * r + NB * d
_ss = [A(r, SH(r)) for r in (.03, .20, SL_ - .002)] + [A(r, -SH(r)) for r in (SL_ - .002, .20, .03)]
_cs = [bb2(*q) for q in ((.0215, -.016), (.0225, -.050), (.0195, -.092), (.0500, -.330), (.0700, -.420), (.0365, -.420), (.0225, -.330), (-.0130, -.100), (-.0225, -.052), (-.0225, -.016))]
KOL = K.fil([shapely.Polygon(_ss), shapely.Polygon(_cs), shapely.Point(*A0).buffer(.0190, quad_segs=16)], .0125, .0015).difference(shapely.Point(*B2).buffer(.0232, quad_segs=16))
_pc = lambda *q: PchipInterpolator(*np.array(sorted(q)).T, extrapolate=False); _uc = ((0, XM), (.045, XM), (.085, XM)); RMAX = .50
XSS = _pc(*_uc, (.125, .0745), (.160, .0670), (.241, .0565), (.318, .0492), (.352, .0468), (.365, .0440), (.374, .0378), (.384, .0272), (.394, .0178), (.404, .0110), (SL_, .0066), (RMAX, .0060))
XCS = {e: _pc(*_uc, (.128, .0715), (.199, .0590 - .0005 * e), (.280, .0500 - .0010 * e), (.342, .0446 - .0022 * e), (.378, .0430 - .0019 * e), (.408, .0400 - .0008 * e), (RMAX, .0395 - .0008 * e)) for e in (0, 1)}
def _orta(e):
    """Kolun orta düzlemi; e: 1 sağ (aynakol dişlisi ile lastiğin arasından geçer)."""
    def f(y, z): dy, dz = y - A0[0], z - A0[1]; r = np.clip(np.hypot(dy, dz), 0, RMAX); t = np.clip((np.degrees(np.arctan2(dy, dz)) - 3) / 16, 0, 1); t = np.where(dz < .02, .5, t * t * (3 - 2 * t)); return XSS(r) * t + XCS[e](r) * (1 - t)
    return f
OL, OR = _orta(0), _orta(1); _ORT = lambda y, z: -OR(y, z)
def _dss(y, z): d, r = _yan(y, z, A0, NA, UA); k = d - .12 * SH(r); return .0074 - .42 * _ust(k) - .20 * _ust(-k)
def _dcs(y, z): d, r = _yan(y, z, A0, NB, UB); return .0074 - .34 * _ust(d - .0035) - .16 * _ust(.0035 - d)
CIKIS = {'rear': (B(.250, .0045), 1), 'gear': (B(.148, -.004), -1)}  # hortumların alt maşadan çıktığı yer: solda dış yüzün üstü, sağda zincir korumasının arkası
_agiz = [shapely.Point(*q).buffer(c, quad_segs=3).exterior for q, _ in CIKIS.values() for c in (.0100, .0125)]
KD = fast.flat(KOL, .001, .03); _uz = lambda y, z: np.hypot(y - A0[0], z - A0[1]); _dolu = lambda y, z, k: np.clip((_uz(y, z) - .030) / .060, 0, 1) * k
DIS = R(KOL, lambda y, z: .0032 + 0 * y, .0012).add(lambda y, z: _dss(y, z) - .0042 + _dolu(y, z, .0042), shapely.LineString([A(r, .12 * SH(r)) for r in (.030, .20, SL_)])).add(lambda y, z: _dcs(y, z) - .0042 + _dolu(y, z, .0042), shapely.LineString([B(.030, .0035), B(.420, .0035)])).add(lambda y, z: _dcs(y, z) - .0042 + _dolu(y, z, .0042), *_agiz, to=1).boss(A0, .0132, .0042, 2.0, to=3)
IC = R(KOL, lambda y, z: .0036 + _dolu(y, z, .0018), .0012).cut(lambda y, z: .0036 + _dolu(y, z, .0018) - .0020 * (1 + KD(y, z) / .0040), to=1).boss(A0, .0132, .0042, 2.0, to=3)
SOL, SAG = copy.copy(DIS).at(OL, IC), copy.copy(IC).at(_ORT, DIS)  # sağ kolun dış yüzü eksi x'tedir: iki yüz yer değiştirir
KOLS = [SOL.sdf(), S.S(lambda p, f=copy.copy(DIS).at(OR, IC).sdf(): f.fn(p * [-1, 1, 1]), SOL.sdf().lo * [0, 1, 1] - [.09, 0, 0], SOL.sdf().hi * [0, 1, 1] + [.002, 0, 0])]
LASTIK = S.cyl(X(ax, -.0355), X(ax, .0355), o.Rr + .0070, round_=.020)  # lastiğin ve çamurun payı
YOKE = yumusat(shapely.Polygon([bb2(y, z) for y, z in ((.0190, -.004), (.0200, -.030), (.0195, -.054), (-.0195, -.054), (-.0205, -.030), (-.0190, -.004))]), .004, .008)


def kollar(f):
    """İki dövme kol: dört ayrıntı düzeyi ayrı kurulur, kırımlar telefonda da jilet gibi kalır."""
    SOL.put(f, 'paint'); SAG.put(f, 'paint'); e, g, u = .0012, .3835, SL_ - .0175  # ensede iki kolun arasını dolduran perde: köşeleri kolların içine gömülmez, yoksa gölgesi kararır
    R(shapely.Polygon([A(g, SH(g) - e), A(u, SH(SL_) - e), A(u, e - SH(SL_)), A(g, e - SH(g))]), lambda y, z: np.maximum(XSS(np.clip(_uz(y, z), 0, RMAX)) - .0064, .0015), .0008).put(f, 'paint')


def arka(f):
    """Göbek yuvası, iki kolun arasındaki köprüler, fren kulakları ve sele borusuna atılan dikiş."""
    gobek = S.inter(S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0243, round_=.0014), S.box(b(0, -.030), (.05, .05, .034)))
    yoke = S.cut(S.union(gobek, S.slab(YOKE, -.0385, .0400, .004), k=.006), LASTIK, S.cyl(X(o.bb, -.06), X(o.bb, .06), .0180), k=.003)
    f.add(kati(yoke, .0018), 'paint')
    f.add(kati(F.post_mount(o, KAL, [X([0, *A(.066, -.002)], XA + .004), X([0, *B(.066, .002)], XA + .004)]), .0014), 'paint')
    w = kaynak(GOVDE, S.union(*KOLS), r=.0024, pitch=.0032, lift=.0002, dalga=.26, keep=lambda c: c[1] > o.bb[1] + .10)
    if w: f.add(w, 'weld', 2)


def _yuz(q, e): p, n = (SOL if e > 0 else copy.copy(DIS).at(OR, IC)).surf(*q); return p * [e, 1, 1], n * [e, 1, 1]


def uclar(f):
    """Aktarıcı kulağı, boydan boya mil, fren kulaklarının işlenmiş yüzü."""
    km = dr(-.027, .010); hang = yumusat(shapely.unary_union([F.disc2(ax, .0142), F.hull2([(ax, .0115), (dr(-.015, .0060), .0086)]), F.hull2([(dr(-.015, .0060), .0080), (km, .0084)])]), .006).difference(F.disc2(ax, .0061))
    f.add(M.plate(hang.difference(F.disc2(km, .0048)), -.0895, -(XB + .0004), .0008), 'ano')
    f.add(M.lathe([(.0076, 0), (.0076, .0068), (.0070, .0074), (.0046, .0074), (.0046, .0030)], X(km, -.0826), (-1, 0, 0), 24), 'ano', 1)
    f.add(M.rod(X(ax, -.0900), X(ax, XB + .001), .0060, seg=20), 'steel')
    f.add(M.lathe([(.0110, -.0010), (.0110, .0012), (.0102, .0020), (.0046, .0020), (.0040, -.0020), (0, -.0020)], X(ax, XB), (1, 0, 0), 30), 'ano')
    f.add(M.lathe([(.0104, -.0004), (.0104, .0010), (.0096, .0017), (.0060, .0017)], X(ax, -.0895), (-1, 0, 0), 28), 'ano'); kulak_yuzu(f, o, KAL)


# Kafa armasındaki yarık: iki yamaç arasında dik inen boğaz
YARIK = shapely.unary_union([shapely.Polygon([(-7.4, 6.6), (-3.2, 6.6), (.2, -6.2), (-3.2, -6.2)]), shapely.Polygon([(-1.0, 6.6), (7.4, 6.6), (2.6, -6.2), (1.7, -6.2)])])


def donanim(f):
    """Kelepçe, göbek kapakları, matara yuvaları, hortum çıkışları, arma."""
    gobek_kapak(f, o, HALF, .0222)
    for q, e in CIKIS.values(): K.grommet(f, *_yuz(q, e), V(0, *-UB), L=.0095, r=.0038)
    rozet(f, o, .0284, YARIK, .060, mat='paintB')


def zirh(f):
    """Alt borunun karnını saran basamaklı kauçuk zırh."""
    T = .0026; zone, s = ZIRH, YAN
    tak = [shapely.Polygon([dt(t + a, d + BE(t)) for a, d in ((-.0066, .004), (-.0042, -T - .0015), (.0042, -T - .0015), (.0066, .004))]) for t in np.arange(.030, .262, .0165)]
    R(shapely.unary_union([s.buffer(T).intersection(zone)] + [q.intersection(zone) for q in tak]), lambda y, z: BODY.half(y, z) + T, .0011).put(f, 'rubber', levels=(0, 1), q=1.4)
    R(s.buffer(T + .0006).intersection(zone), lambda y, z: BODY.half(y, z) + T, .0011).put(f, 'rubber', levels=(2, 3))


def koruma(f):
    """Sağ alt maşanın sırtını saran kaburgalı kauçuk: zincir boyaya vurmaz."""
    T = .0022; zone = shapely.Polygon([B(.170, .0010), B(.182, -.0045), B(.352, -.0045), B(.366, .0020), B(.366, .040), B(.170, .040)]).buffer(-.002).buffer(.002)
    kab = lambda y, z: DIS.half(y, z) + T + .0012 * np.clip((.0044 - np.abs(np.mod(_yan(y, z, A0, NB, UB)[1], .0135) - .00675)) / .0016, 0, 1); ic = R(KOL.buffer(T), lambda y, z: IC.half(y, z) + T, .0008)
    for g, lv, q in ((lambda y, z: DIS.half(y, z) + T, (2, 3), 1.0), (kab, (0, 1), 1.5)): R(KOL.buffer(T).intersection(zone), lambda y, z: IC.half(y, z) + T, .0010).at(_ORT, R(KOL.buffer(T).intersection(zone), g, .0010)).put(f, 'rubber', levels=lv, q=q)


SECTIONS = {'arka': arka, 'uclar': uclar, 'donanim': donanim}; BORULAR = [GOVDE]


def frame():
    f = M.Part('frame'); BODY.put(f, 'paint'); kollar(f); zirh(f); koruma(f); K.collars(f, o, HR0, HR1); F.headset(f, o, HR0, HR1, 'ano')
    K.clamp(f, st(SU - .0110), st(SU + .0012), STR, .0040, 'ano', side=-1); up = V(0, *DN)
    for s in (.225, .289): K.boss(f, V(0, *dt(s, DD(s) + .0004)), up)
    for q, e in PORT.values(): K.grommet(f, *BODY.surf(*q, e), V(0, *-DU))
    f.merge(kur(SECTIONS, BORULAR, 1.0)); return f


PARTS = {'frame': frame}; BAKE = {'scale': 0.8}
_v = lambda q: [F.vec(q[0]), F.vec(q[1])]; _C = {k: (lambda p, n: (p + n * .0022, V(0, *(NB * .45 - UB)) + n * .12) if k == 'rear' else (p + n * .0022, V(0, *-UB) + n * .35))(*_yuz(*q)) for k, q in CIKIS.items()}; KULAK = X(dr(-.027, .010), -.0901)
META = {'ports': {k: [F.vec(BODY.surf(*q, e)[0]), [e * .75, -.1, .65]] for k, (q, e) in PORT.items()}, 'exit': {'rear': ['frame', *_v(_C['rear'])], 'gear': ['frame', *_v(_C['gear'])]},
    'caliper': KAL, 'caliperBone': 'frame', 'hanger': F.vec(KULAK), 'post': {'r': .0155, 'top': F.vec(st(SU)), 'dir': F.vec(DIR)}}
LOOK = {'paint': ('#009a60', .42, .5, .4), 'paintB': ('#f3e3bb', .4, 0, 1), 'weld': ('#009a60', .5, .5, .3), 'anoC': ('#1a1b1e', .32, .85, 0)}
VIEWS = lambda: F.side_views(o)
