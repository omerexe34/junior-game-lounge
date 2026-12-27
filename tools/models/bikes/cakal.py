"""Aspire Jackal 24: 24 inç teker için sokak ve trial kadrosu (hidroform alüminyum). Selesi yok denecek kadar alçaktır; üst borunun sırtı kafadan iner, ortada
yatışır ve üst maşada arka dingile kadar hiç kırılmadan sürer. Alt boru kafanın altında dizini kırıp göbeğe düz iner; iki borunun arası kafaya kadar açık, uzun bir pencere.
Ön üçgen tek kabartma gövde, arka üçgen tek parça iki dövme kol (jf/kabartma.py); yatay yarıklı dropout, freze zincir gergisi, tek vites."""
import copy
import numpy as np
import shapely
from shapely import affinity
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree
from jf import fast, hidroform as K, sdf as S, mesh as M, frame as F
from jf.hidro import X, HALF, dik, gobek_kapak, kabartma, kati, kaynak, kulak_yuzu, kur, yumusat
from jf.hidroform import V, field, poly
from jf.kabartma import Relief as R

ID = 'cakal'; o = F.load(ID); b, h = o.b, o.h; L = o.head; ax = o.axR; B2 = o.bb[1:]
dr = lambda y, z, x=0.0: ax + V(x, y, z)  # dingile göre nokta
H = lambda d, f=0.0: h(d, f)[1:]; bb2 = lambda y, z: b(y, z)[1:]
HR0, HR1 = .0262, .0250; DIR = M.unit(V(0, .188, -.0480)); st = lambda s, z=0.0, x=0.0: o.bb + DIR * s + V(x, 0, z)  # sele borusu ekseninde s metre
STR, SU, SK = .0176, .2040, .1710  # sele borusunun yarıçapı, ağzı, üst boru sırtının ekseni kestiği yer


class Yol:
    """Düzlemde eğri çizgi: noktanın yandan uzaklığı (d, + üst yan) ve boyuna yeri (s). Borunun kırımları ve kenarları bu çizgiye koşut gider."""
    def __init__(self, *q):
        P = K.rounded(q, closed=False, seg=.4); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; self.L = s[-1]
        n = 900; self.s = np.linspace(0, self.L, n); self.P = np.column_stack([np.interp(self.s, s, P[:, i]) for i in (0, 1)]); T = np.gradient(self.P, self.s, axis=0)
        k = np.ones(31) / 31; T = np.column_stack([np.convolve(np.pad(T[:, i], 15, mode='edge'), k, 'valid') for i in (0, 1)]); self.T = T / np.linalg.norm(T, axis=1)[:, None]; self.K = cKDTree(self.P)
    def yan(self, y, z):
        q = np.column_stack([np.ravel(y), np.ravel(z)]); i = self.K.query(q)[1]; v = q - self.P[i]; T = self.T[i]
        return (v[:, 0] * T[:, 1] - v[:, 1] * T[:, 0]).reshape(np.shape(y)), (self.s[i] + (v * T).sum(1)).reshape(np.shape(y))
    def at(self, s, d=0.0):
        c = np.clip(s, 0, self.L); p, T = (V(*(np.interp(c, self.s, a[:, i]) for i in (0, 1))) for a in (self.P, self.T)); return p + T * (s - c) + V(T[1], -T[0]) * d


# ---------------------------------------------------------------- ön üçgen
UST = Yol(st(SK)[1:], (*bb2(.2490, .0870), .85), H(L - .0035, -.016)); tt = lambda s, d=0.0: UST.at(s, -d); TL = UST.L  # üst borunun sırtı; s: sele borusundan öne, d: sırttan aşağı
TD = lambda s: np.interp(s, [0, .06, .30, .52], [.0320, .0360, .0375, .0395])
ALT = Yol(bb2(-.0165, .0205), (*H(.0050, -.0760), .60), H(.0090, -.0080)); dt = lambda s, d=0.0: ALT.at(s, d); DL = ALT.L  # alt borunun karnı; d: karından içeri
DD = lambda s: np.interp(s, [0, .10, .30, .52], [.0500, .0435, .0415, .0425])
SN = V(-DIR[2], DIR[1]); se = lambda s, d=0.0: B2 + DIR[1:] * s + SN * d  # sele borusu, d: öne


def side():
    """Ön üçgenin yan silueti."""
    up, dn = [tt(s) for s in np.linspace(TL, .0, 60)], [dt(s) for s in np.linspace(.03, DL, 60)]
    out = shapely.Polygon([H(L - .003), *up, se(SK + .008, 0), se(SK - .02, -STR), se(.105, -STR), se(.040, -.0215), se(-.012, -.0250), B2 - V(.0245, .004), *dn, H(.0050, -.024), H(.001, -.018), H(.001)]).buffer(0)
    ust = shapely.Polygon([tt(s, TD(s)) for s in np.linspace(-.02, TL, 60)] + [tt(TL, -.2), tt(-.02, -.2)]); alt = shapely.Polygon([dt(s, DD(s)) for s in np.linspace(-.03, DL, 60)] + [dt(DL, -.2), dt(-.03, -.2)])
    win = K.inset(out.difference(ust).difference(alt).difference(shapely.Polygon([se(-.1, STR), se(.4, STR), se(.4, -.1), se(-.1, -.1)])).difference(shapely.Polygon([H(-.1, -.0560), H(.3, -.0470), H(.3, .1), H(-.1, .1)])), .0001, .0050)
    if hasattr(win, 'geoms'): win = max(win.geoms, key=lambda g: g.area)
    head = poly((*H(.0005, HR0), 0), (*H(L - .0005, HR1), 0), (*H(L - .0005, -HR1), 0), (*H(.0005, -HR0), 0)); mast = poly((*se(SU, -STR), 0), (*se(SU, STR), 0), (*se(.10, STR), 0), (*se(.10, -STR), 0))
    bilezik = shapely.Polygon([se(SU - .0118, STR), se(SU + .02, STR), se(SU + .02, STR + .011), se(SU - .0118, STR + .011)])  # sırtın yumuşak kavisi sele kelepçesinin altında biter
    return K.fil([out, head, mast], .009).difference(win).difference(bilezik), win


YAN, PEN = side()


# Kesitler: her boru iki keskin kırımlı düz yanak. Sırttaki pah ışığı alır, karındaki gölgede kalır; yazı ikisinin arasındaki düz yüzde durur.
_ust = lambda v: np.maximum(v, 0); PT, PB, PD = .0100, .0085, .0122  # pah yükseklikleri: üst borunun sırtı, altı, alt boru
TW = lambda s: np.interp(s, [0, .14, .38, .54], [.0172, .0182, .0222, .0255]); DW = lambda s: np.interp(s, [0, .16, .53], [.0335, .0285, .0275]); SW = lambda s: np.interp(s, [0, .045, .090, .170], [.0365, .0310, .0220, .0125])
KE = M.unit(H(L) - H(0)); _kafa = lambda y, z: .9 * _ust((z - H(0)[1]) * KE[0] - (y - H(0)[0]) * KE[1] - .0020)  # borular kafa borusunun ekseninde biter: önü yuvarlak kalır
def _tt(y, z): d, s = UST.yan(y, z); d = -d; return TW(s) - .70 * _ust(PT - d) - .10 * _ust(d - PT) - .70 * _ust(d - TD(s) + PB) - .8 * _ust(d - TD(s)) - 1.2 * _ust(.004 - s) - _kafa(y, z)
def _dt(y, z): d, s = ALT.yan(y, z); return DW(s) - .66 * _ust(PD - d) - .07 * _ust(d - PD) - .66 * _ust(d - DD(s) + PD) - .8 * _ust(d - DD(s)) - _kafa(y, z)
_se = lambda y, z: ((y - B2[0]) * SN[0] + (z - B2[1]) * SN[1], (y - B2[0]) * DIR[1] + (z - B2[1]) * DIR[2])
def _st(y, z): d, s = _se(y, z); return SW(s) - .75 * _ust(np.abs(d) - .0095)
def _perde(y, z): return .0150 - _kafa(y, z) - 1.2 * _ust(-.0040 - _se(y, z)[0])  # iki borunun boğazını kapatan, yanaklardan içeri çekik perde
def _tum(y, z): return np.maximum.reduce([_tt(y, z), _dt(y, z), _st(y, z), _perde(y, z)])
_ciz = lambda f, a, c, k, n=60: shapely.LineString([f(s, k(s)) for s in np.linspace(a, c, n)])
_f = lambda t, a, c: field(*[(*tt(s, .015), t) for s in (0, .2, .4)], *[(*dt(s, .03), t) for s in (.1, .3, .5)], (*se(0), c), (*se(.12), a), (*H(.06), t)); _fd, _fc = _f(.0020, .0050, .0080), _f(.0009, .0022, .0040)
PORT = {'rear': (dt(.5180, .0235), 1)}  # hortumun gövdeye girdiği yer: kafanın hemen arkası
_halka = [shapely.Point(*q).buffer(c, quad_segs=3).exterior for q, _ in PORT.values() for c in (.0135, .0170)]
_on = lambda f, a, c, L: [_ciz(f, .34, L, lambda s: c(s) - .004)] + [shapely.LineString([f(s, a(s) + .001), f(s, c(s))]) for s in (.36, .41, .45)]  # pencerenin ucundaki gölge yanağa yayılmasın
def _bogaz(y, z): d, u = _se(y, z); return np.where((u > SU - .0120) & (d < STR + .012), np.sqrt(np.maximum(STR ** 2 - d * d, 1e-8)), .2)  # kelepçenin sardığı yer düz borudur
BODY_D = fast.flat(YAN, .001, .03)
BODY = (R(YAN, _perde, .0016).add(_tt, _ciz(tt, 0, TL, lambda s: PT), _ciz(tt, 0, TL, lambda s: TD(s) - PB), *_on(tt, lambda s: PT, lambda s: TD(s) - PB, TL)).add(_dt, _ciz(dt, 0, DL, lambda s: PD), _ciz(dt, 0, DL, lambda s: DD(s) - PD), *_on(dt, lambda s: PD, lambda s: DD(s) - PD, DL - .04)).add(_st).cut(_tum, *_halka, to=1)
        .cut(lambda y, z: _tum(y, z) - _fc(y, z) * (1 + BODY_D(y, z) / _fd(y, z))).tube(H(0), H(L), HR0, .006, HR1).tube(se(.08), se(SU), STR, .005).cut(_bogaz, shapely.LineString([se(SU - .0120, -STR), se(SU - .0120, STR)])).boss(B2, .0240, HALF, to=3))
GOVDE = BODY.sdf()


# ---------------------------------------------------------------- arka üçgen
# Üst maşa, dropout ve alt maşa tek dövme kol: dış yüzünde iki maşayı boydan boya izleyip dingilde buluşan kırım, içi düz. Orta düzlemi dingilden uzaklığa bağlıdır.
KAL = 1.24; XA, XB, XM = .0675, .0759, .0717  # arka kaliper açısı (üst maşanın sırtında); dropoutun iç, dış ve orta düzlemi
A0 = ax[1:]; SJ = .1500; UA = M.unit(st(SJ)[1:] - A0); NA = V(UA[1], -UA[0]); SL_ = np.linalg.norm(st(SJ)[1:] - A0); A = lambda r, d=0.0: A0 + UA * r + NA * d
SH = lambda r: np.interp(r, [.05, .18, SL_], [.0092, .0100, .0140])  # üst maşanın yandan yarı boyu
UB = M.unit(bb2(.0030, -.090) - A0); NB = V(UB[1], -UB[0]); B = lambda r, d=0.0: A0 + UB * r + NB * d
_ss = [A(r, SH(r)) for r in (.03, .18, SL_ - .002)] + [A(r, -SH(r)) for r in (SL_ - .002, .18, .03)]
_cs = [bb2(*q) for q in ((.0205, -.016), (.0215, -.046), (.0170, -.084), (.0160, -.300), (.0170, -.366), (-.0110, -.366), (-.0100, -.300), (-.0120, -.088), (-.0215, -.048), (-.0215, -.016))]
YARIK = K.hull((*dr(0, .0080)[1:], .0054), (*dr(0, -.070)[1:], .0054))  # arkaya açılan yatay dingil yarığı
KOL = K.fil([shapely.Polygon(_ss), shapely.Polygon(_cs), K.hull((*dr(.0015, .004)[1:], .0200), (*dr(0, -.0190)[1:], .0165))], .0125, .0015).difference(shapely.Point(*B2).buffer(.0232, quad_segs=16)).difference(YARIK)
_pc = lambda *q: PchipInterpolator(*np.array(sorted(q)).T, extrapolate=False); _uc = ((0, XM), (.045, XM), (.080, XM)); RMAX = .45
XSS = _pc(*_uc, (.120, .0680), (.160, .0605), (.210, .0535), (.255, .0492), (.290, .0468), (.303, .0440), (.312, .0378), (.321, .0272), (.330, .0178), (.339, .0110), (SL_, .0066), (RMAX, .0060))
XCS = {e: _pc(*_uc, (.125, .0672), (.180, .0580), (.230, .0505 - .0005 * e), (.270, .0462 - .0010 * e), (.300, .0437 - .0020 * e), (.318, .0418 - .0026 * e), (.342, .0390 - .0024 * e), (RMAX, .0380 - .0024 * e)) for e in (0, 1)}
def _orta(e):
    """Kolun orta düzlemi; e: 1 sağ (aynakol dişlisi ile lastiğin arasından geçer)."""
    def f(y, z): dy, dz = y - A0[0], z - A0[1]; r = np.clip(np.hypot(dy, dz), 0, RMAX); t = np.clip((np.degrees(np.arctan2(dy, dz)) - 6) / 12, 0, 1); t = np.where(dz < .02, .5, t * t * (3 - 2 * t)); return XSS(r) * t + XCS[e](r) * (1 - t)
    return f
OL, OR = _orta(0), _orta(1); _ORT = lambda y, z: -OR(y, z)
_yan = lambda y, z, n, u: ((y - A0[0]) * n[0] + (z - A0[1]) * n[1], (y - A0[0]) * u[0] + (z - A0[1]) * u[1])
def _dss(y, z): d, r = _yan(y, z, NA, UA); k = d - .12 * SH(r); return .0074 - .42 * _ust(k) - .20 * _ust(-k)
def _dcs(y, z): d, r = _yan(y, z, NB, UB); return .0074 - .34 * _ust(d - .0035) - .16 * _ust(.0035 - d)
CIKIS = {'rear': (A(.190, .0010), 1)}  # hortumun üst maşadan çıktığı yer
_agiz = [shapely.Point(*q).buffer(c, quad_segs=3).exterior for q, _ in CIKIS.values() for c in (.0100, .0125)]
KD = fast.flat(KOL, .001, .03); _uz = lambda y, z: np.hypot(y - A0[0], z - A0[1]); _dolu = lambda y, z, k: np.clip((_uz(y, z) - .034) / .060, 0, 1) * k
UC = K.hull((*A0, .0150), (*dr(0, -.0190)[1:], .0125))  # dingil somununun bastığı işlenmiş düz yüz
_uD = fast.flat(UC, .0006, .012); _yuz_ = lambda y, z: .0042 - 2 * _ust(_uD(y, z)) - (_uD(y, z) > .010)
DIS = (R(KOL, lambda y, z: .0030 + 0 * y, .0012).add(lambda y, z: _dss(y, z) - .0044 + _dolu(y, z, .0044), shapely.LineString([A(r, .12 * SH(r)) for r in (.030, .18, SL_)]))
       .add(lambda y, z: _dcs(y, z) - .0044 + _dolu(y, z, .0044), shapely.LineString([B(.030, .0035), B(.360, .0035)])).add(lambda y, z: _dcs(y, z) - .0044 + _dolu(y, z, .0044), *_agiz, to=1).add(_yuz_, UC.exterior))
IC = R(KOL, lambda y, z: .0036 + _dolu(y, z, .0018), .0012).cut(lambda y, z: .0036 + _dolu(y, z, .0018) - .0020 * (1 + KD(y, z) / .0040), to=1).add(_yuz_, UC.exterior)
SOL, SAG = copy.copy(DIS).at(OL, IC), copy.copy(IC).at(_ORT, DIS)  # sağ kolun dış yüzü eksi x'tedir: iki yüz yer değiştirir
KOLS = [SOL.sdf(), S.S(lambda p, f=copy.copy(DIS).at(OR, IC).sdf(): f.fn(p * [-1, 1, 1]), SOL.sdf().lo * [0, 1, 1] - [.09, 0, 0], SOL.sdf().hi * [0, 1, 1] + [.002, 0, 0])]
LASTIK = S.cyl(X(ax, -.0355), X(ax, .0355), o.Rr + .0070, round_=.020)  # lastiğin ve çamurun payı
YOKE = yumusat(shapely.Polygon([bb2(y, z) for y, z in ((.0180, -.004), (.0190, -.030), (.0185, -.052), (-.0185, -.052), (-.0195, -.030), (-.0180, -.004))]), .004, .008)


def kollar(f):
    """İki dövme kol: dört ayrıntı düzeyi ayrı kurulur, kırımlar telefonda da jilet gibi kalır."""
    SOL.put(f, 'paint'); SAG.put(f, 'paint'); e, g, u = .0012, .3205, SL_ - .0165  # ensede iki kolun arasını dolduran perde
    R(shapely.Polygon([A(g, SH(g) - e), A(u, SH(SL_) - e), A(u, e - SH(SL_)), A(g, e - SH(g))]), lambda y, z: np.maximum(XSS(np.clip(_uz(y, z), 0, RMAX)) - .0064, .0015), .0008).put(f, 'paint')


def arka(f):
    """Göbek yuvası, iki kolun arasındaki köprü ve sele borusuna atılan dikiş."""
    gobek = S.inter(S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0238, round_=.0014), S.box(b(0, -.030), (.05, .05, .034)))
    yoke = S.cut(S.union(gobek, S.slab(YOKE, -.0360, .0385, .004), k=.006), LASTIK, S.cyl(X(o.bb, -.06), X(o.bb, .06), .0180), k=.003)
    f.add(kati(yoke, .0018), 'paint')
    w = kaynak(GOVDE, S.union(*KOLS), r=.0022, pitch=.0030, lift=.0002, dalga=.26, keep=lambda c: c[1] > o.bb[1] + .08)
    if w: f.add(w, 'weld', 2)
    # boruların kafaya, göbeğe ve sele borusuna kavuştuğu yerde açık TIG dikişi
    dik(f, [(GOVDE, S.cyl(h(-.010), h(L + .010), HR0 + .0050, HR1 + .0050), {'lod': 1, 'minlen': .04}), (GOVDE, S.cyl(X(o.bb, -.045), X(o.bb, .045), .0305), {'lod': 1, 'keep': lambda c: abs(c[0]) < .0325 and c[1] > o.bb[1] - .004}),
            (GOVDE, S.cyl(st(.05), st(SU + .01), STR + .0055), {'lod': 1, 'keep': lambda c: st((c[1] - o.bb[1]) / DIR[1])[2] < c[2] and st(.112)[1] < c[1] < st(SK)[1] + .004})], r=.0021, pitch=.0029)


def _yuz(q, e): p, n = (SOL if e > 0 else copy.copy(DIS).at(OR, IC)).surf(*q); return p * [e, 1, 1], n * [e, 1, 1]


def fren(f):
    """Üst maşanın sırtında yükselen fren ayağı: tek levha, ortası boşaltılmış, uçlarında iki silindir kulak."""
    u, t = V(0, np.sin(KAL), np.cos(KAL)), V(0, np.cos(KAL), -np.sin(KAL)); c = [ax + u * .0815 + t * .037 * e for e in (1, -1)]; ic = [q - u * .0135 for q in c]; alt, on = X([0, *A(.030, .004)], 0), X([0, *A(.088, .002)], 0)
    dis = shapely.unary_union([F.hull2([(ic[0], .0074), (ic[1], .0074)]), F.hull2([(ic[0], .0074), (alt, .0110)]), F.hull2([(ic[1], .0074), (on, .0088)])]); dis = yumusat(dis, .0080, .0010)
    bos = shapely.Polygon([q[1:] for q in (ic[0], ic[1], on, alt)]).buffer(-.0100).difference(F.hull2([(c[1], .0102), (c[1] - u * .022, .0102)])).buffer(-.0028, quad_segs=10).buffer(.0028, quad_segs=10)
    xk = F.rotor_x(o.hub) + F.POST_X; f.add(M.plate(dis.difference(bos), .0608, .0692, .0014, res=.0018), 'paint')
    for q in c: f.add(M.rod(X(q, xk) - u * .0190, X(q, xk), .0080, seg=28, chamfer=.0008), 'paint')
    kulak_yuzu(f, o, KAL)


def uclar(f):
    """Freze zincir gergisi (mile geçen göz, dropoutun arkasına yaslanan takoz, çekme vidası), somunlu mil."""
    goz = shapely.unary_union([F.disc2(ax, .0122), F.hull2([(ax, .0076), (dr(0, -.0250), .0062)])]).difference(F.disc2(ax, .0051)); tak = shapely.box(ax[1] - .0140, ax[2] - .0435, ax[1] + .0140, ax[2] - .0360).buffer(-.0020).buffer(.0020)
    for e in (1, -1):
        s = lambda m: m if e > 0 else M.mirror(m); f.add(s(M.plate(goz, XB + .0004, XB + .0038, .0006)), 'ano'); f.add(s(M.plate(tak, XA + .0002, XB + .0050, .0011)), 'ano'); v = lambda z, x=XB + .0021: X(dr(0, z), e * x)
        f.add(M.rod(v(-.022), v(-.0530), .0022, seg=12, chamfer=.0005), 'steel'); f.add(M.hexa(v(-.0435), (0, 0, -1), .0046, .0040), 'steel', 1)
        f.add(M.ring(X(ax, e * (XB + .0038)), X(ax, e * (XB + .0056)), .0102, .0050, 32, .0003), 'steel'); f.add(M.hexa(X(ax, e * (XB + .0056)), (e, 0, 0), .0096, .0074), 'steel'); f.add(M.rod(X(ax, e * XA * .98), X(ax, e * (XB + .0155)), .0049, seg=20), 'steel')


# sivri kulaklı çakal başı
ARMA = .0580; KALKAN = shapely.Polygon([(-.0108, .0150), (0, .0128), (.0108, .0150), (.0118, .0020), (.0070, -.0100), (0, -.0158), (-.0070, -.0100), (-.0118, .0020)]).buffer(-.0010).buffer(.0010)
CAKAL = shapely.unary_union([shapely.Polygon([(0, 3.2), (e * 2.0, 3.6), (e * 6.4, 11.8), (e * 7.9, 3.0), (e * 6.6, -1.6), (e * 2.6, -6.0), (e * 1.7, -10.6), (0, -11.8)]) for e in (1, -1)]).difference(shapely.unary_union(
    [shapely.Polygon([(e * 1.7, -2.6), (e * 5.6, .9), (e * 5.0, -1.5), (e * 2.7, -3.3)]) for e in (1, -1)] + [shapely.Polygon([(-1.7, -10.8), (1.7, -10.8), (.9, -8.9), (-.9, -8.9)])]))


def donanim(f):
    """Orta göbek kapakları, hortum çıkışı, arma."""
    gobek_kapak(f, o, HALF, .0218)
    for q, e in CIKIS.values(): K.grommet(f, *_yuz(q, e), V(0, *-UA), L=.0095, r=.0038)
    kat = lambda g, z0, z1, mat, on_: f.add(kati(kabartma(o, g, HR1 - .0002, z0, z1, ARMA, .0002), .00042), mat, on_)  # kafa arması: siyah kalkan, içinde boya renginde çakal başı
    kat(KALKAN, -.0010, .0018, 'ano', 0); kat(affinity.scale(CAKAL, .00100, .00100, origin=(0, 0)).buffer(.0002), .0012, .0026, 'paint', 1)


SECTIONS = {'arka': arka, 'fren': fren, 'uclar': uclar, 'donanim': donanim}; BORULAR = [GOVDE]


def frame():
    f = M.Part('frame'); BODY.put(f, 'paint'); kollar(f); K.collars(f, o, HR0, HR1); F.headset(f, o, HR0, HR1, 'ano')
    K.clamp(f, st(SU - .0110), st(SU + .0012), STR, .0040, 'ano', side=-1)
    for q, e in PORT.values(): K.grommet(f, *BODY.surf(*q, e), V(0, *(dt(.5) - dt(.53))))
    f.merge(kur(SECTIONS, BORULAR, 1.0)); return f


PARTS = {'frame': frame}; BAKE = {'scale': 0.8}
_v = lambda q: [F.vec(q[0]), F.vec(q[1])]; _C = {k: (lambda p, n: (p + n * .0022, V(0, *(NA * .55 - UA)) + n * .25))(*_yuz(*q)) for k, q in CIKIS.items()}
META = {'ports': {k: [F.vec(BODY.surf(*q, e)[0]), [e * .75, -.1, .65]] for k, (q, e) in PORT.items()}, 'exit': {'rear': ['frame', *_v(_C['rear'])]},
    'caliper': KAL, 'caliperBone': 'frame', 'post': {'r': .0136, 'top': F.vec(st(SU)), 'dir': F.vec(DIR)}}
LOOK = {'paint': ('#ffce0a', .3, 0, 1), 'paintB': ('#17181a', .4, 0, 1), 'weld': ('#ffc400', .5, 0, .6), 'anoC': ('#17181a', .32, .85, 0)}
VIEWS = lambda: F.side_views(o)
