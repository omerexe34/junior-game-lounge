"""Ravine Zeno: sert patika hardtaili (alüminyum, 29 teker, 150 mm çatal). Yumuşak köşeli borular; sele borusuna geniş kavisle akan üst boru, onun yanağına kaynayan üst maşalar,
üst borunun altından dört klipsle giden arka fren hortumu. Kenarlar aslının yandan fotoğrafından okundu: orta göbeğe göre (z, y) mm (jf/olcu.py)."""
import numpy as np
import shapely
from jf import sdf as S, mesh as M, frame as F, hidroform as Q, olcu as U
from jf.hidro import X, HALF, Kesit, boru, gobek_kapak, kafa, kati, kaynak, koruma, kulak_yuzu, kur, rozet, suluk, yumusat, zincir_koruma
from jf.hidroform import V

ID = 'yoruk'; _gob, _kaf, _din, _sel = ((25, -8), (0, 0)), ((485, 570), (485, 570)), ((-424, 52), (-427, 52)), ((-75, 352), (-88, 352)); K, KT, KA = (U.Olcu(ID, uy=q, afin=3) for q in ([_gob, _kaf, _din], [_gob, _kaf, _sel], [_gob, _din, _sel])); o = K.o; p = K.p
b, h = o.b, o.h; L = o.head; ax = o.axR; dr = lambda y, z, x=0.0: ax + V(x, y, z)  # dingile göre nokta
R0, R1, RM = .0290, .0262, (.0280, .0264, .0252); DIR = M.unit(V(0, .3570, -.0895)); st = lambda s, z=0.0, x=0.0: o.bb + DIR * s + V(x, 0, z); SU = .4130

TT = KT.boru([(-40, 346), (-5, 357), (30, 377), (67, 397), (137, 435), (208, 473), (278, 510), (349, 548), (420, 585), (455, 602), (488, 614)],
            [(-28, 318), (0, 334), (50, 359), (100, 383), (150, 407), (200, 431), (250, 456), (300, 482), (340, 505), (375, 528), (420, 552), (500, 578)], [(0, 34), (.2, 33), (.6, 34), (.85, 38), (1, 42)], [(0, 2.2), (.4, 2.5), (.85, 2.5), (1, 2.2)])
DT = K.boru([(24, 14), (50, 58), (87, 114), (125, 173), (165, 231), (204, 289), (243, 347), (281, 407), (320, 465), (340, 494), (358, 520), (380, 543), (412, 561), (452, 576), (490, 588)],
            [(60, -18), (84, 22), (105, 55), (145, 112), (186, 169), (226, 227), (267, 284), (307, 341), (348, 398), (388, 455), (407, 481), (427, 504), (452, 524), (480, 537), (510, 545)], [(0, 58), (.2, 53), (.6, 51), (.85, 50), (1, 50)], [(0, 2.4), (.3, 2.6), (.85, 2.6), (1, 2.3)], n=150)
ST = boru([st(-.004), st(.040), st(SU)], [(0, .044), (.2, .0384), (1, .0372)], n=80); SHELL = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0232, round_=.0014)
PERDE = S.slab(KT.yz((-92, 380, 1), (-78, 390, 3), (-56, 361, 34), (-6, 357, 30), (6, 346, 1), (-20, 330, 1), (-70, 330, 1)), -.0125, .0125, .0055)  # sele borusu ile üst boru arasındaki yumuşak kavis
KAL = .30; XA, XB, XM = .0742, .0826, .0784  # arka kaliper açısı; dropoutun iç, dış ve orta düzlemi
SS = KA.yol([(-404, 82), (-350, 119), (-200, 214), (-50, 311), (-16, 334)], [(0, 20), (.2, 22), (.85, 22), (1, 21)], [(0, 9), (.12, 13), (.7, 14), (1, 13)], x=[(0, 78.2), (.10, 76.5), (.38, 63), (.58, 51.5), (.71, 43.5), (.81, 29.5), (.88, 19), (1, 15.0)], e=2.4, n=220, flat=False)
_CS = lambda w, d: [(0, -d), (w * .52, -d), (w * .95, -d * .70), (w, -d * .10), (w * .84, d * .66), (w * .48, d), (0, d)]; _KK = [.002, .005, .004, .003, .004, .005]
def _cs(e, q): return Kesit([p(z, y, e * x) for z, y, x in q], [(0, _CS(7.2, 18.5)), (.2, _CS(7.2, 17.5)), (.5, _CS(7.6, 14.5)), (.82, _CS(6.6, 13.0)), (1, _CS(5.6, 10))], k=_KK, n=220, flat=False)
CSL = _cs(1, [(-14, -8, 40), (-46, -4, 43), (-80, 0, 44.6), (-140, 10, 50), (-215, 21, 59), (-300, 33, 71.5), (-352, 41, 78.2), (-392, 48, 78.4)]); CSR = _cs(-1, [(-14, -8, 39.2), (-46, -4, 41.3), (-80, 0, 42.4), (-140, 10, 49.2), (-215, 21, 58.5), (-300, 33, 71.5), (-352, 41, 78.2), (-392, 48, 78.4)])
LASTIK = S.cyl(X(ax, -.0355), X(ax, .0355), o.Rr + .0070, round_=.020); AYNA = S.cyl(X(o.bb, -.0486), X(o.bb, -.070), .0745, round_=.002)  # lastiğin ve aynakol dişlisinin payı
YOKE = yumusat(shapely.Polygon([b(y, z)[1:] for y, z in ((.0190, -.004), (.0200, -.030), (.0195, -.058), (-.0205, -.058), (-.0215, -.030), (-.0190, -.004))]), .004, .010)
_SAG = lambda f: S.S(lambda q: f.fn(q * [-1, 1, 1]), f.lo * [0, 1, 1] - [f.hi[0], 0, 0], f.hi * [0, 1, 1] - [f.lo[0], 0, 0])


def govde(f):
    """Ön üçgen ve üst maşalar (bakışık), tek katı."""
    HT, HTs = kafa(o, R0, R1, RM, .015, .012); g = S.union(S.union(HTs, DT, TT, k=.0055), S.union(TT, ST, PERDE, k=.010), S.union(DT, ST, SHELL, k=.007), k=.003); g = S.union(g, SS, k=.0040)
    bilezik = S.cut(S.cyl(st(SU - .0135), st(SU + .03), .0330), S.cyl(st(SU - .03), st(SU + .05), .0186))  # kavis sele kelepçesinin altında biter
    delik = [bilezik, S.cyl(X(o.bb, -.06), X(o.bb, .06), .0180), S.cyl(st(SU - .05), st(SU + .04), .0158), S.cyl(h(-.02), h(L + .02), .0195)]
    f.add(kati(S.cut(g, *delik, k=.0006), .0018, half=True), 'paint'); U.dikis(f, [(DT, HT), (TT, HT), (DT, TT), (TT, ST, lambda c: c[1] < p(0, 330)[1]), (DT, SHELL), (ST, SHELL)], r=.0028, pitch=.0041)
    w = kaynak(SS, S.union(TT, ST, PERDE, k=.004), r=.0022, pitch=.0038, keep=lambda c: c[0] > .003 and c[2] > p(-100, 0)[2], dalga=.38)
    if w: f.add(w, 'weld', 2); f.add(M.mirror(w), 'weld', 2)


def _dropout():
    """Dövme dropout: dingil çevresinde yuvarlak baş, iki maşaya açılan kısa kollar; dış yüzünde siyah plakanın oturduğu yuva."""
    P = lambda z, y, r: (p(z, y), r); dis = yumusat(shapely.unary_union([F.hull2([(ax, .0195), P(-398, 84, .0115)]), F.hull2([(ax, .0190), P(-386, 47, .0110)]), F.hull2([P(-404, 74, .009), P(-396, 54, .010), (ax, .012)])]), .010, .003)
    return S.slab(dis, XA, XB, .0014), S.slab(F.hull2([(ax, .0140), P(-406, 66, .0050), P(-396, 46, .0040), P(-404, 44, .0050)]), XB - .0022, .1, .0010)


def arka(f):
    """Dövme yoke, alt maşalar ve dropoutlar tek katı; sağ kol aynakolla lastiğin arasından geçer."""
    D, cp = _dropout(); D = S.cut(D, cp, k=.0008); yoke = S.cut(S.slab(YOKE, -.0474, .0510, .005), LASTIK, k=.004); gobek = S.inter(SHELL.grow(-.0003), S.box(b(0, -.030), (.05, .05, .034)))
    ayak = F.post_mount(o, KAL, [p(-352, 112, (XA + .001) * 1e3), p(-352, 48, (XA + .001) * 1e3)]); sol = S.union(S.union(CSL, D, k=.006), ayak, k=.005)
    g = S.cut(S.union(S.union(gobek, yoke, k=.008), sol, S.union(CSR, _SAG(D), k=.006), k=.006), S.cyl(X(o.bb, -.06), X(o.bb, .06), .0180), AYNA, S.cyl(X(ax, -.1), X(ax, .1), .0061), k=.0008); f.add(kati(g, .0016), 'paint')


def uclar(f):
    """Aktarıcı kulağı, siyah dropout plakaları, boydan boya mil, fren kulaklarının işlenmiş yüzü."""
    km = dr(-.027, .010); P = lambda z, y, r: (p(z, y), r); hang = yumusat(shapely.unary_union([F.disc2(ax, .0142), F.hull2([(ax, .0128), P(-407, 65, .0042), P(-398, 47, .0034), P(-405, 45, .0042)]), F.hull2([(ax, .0115), (dr(-.015, .0060), .0086)]), F.hull2([(dr(-.015, .0060), .0080), (km, .0084)])]), .006).difference(F.disc2(ax, .0061))
    f.add(M.plate(hang.difference(F.disc2(km, .0048)), -.0880, -(XB - .0020), .0008), 'ano'); f.add(M.lathe([(.0076, 0), (.0076, .0068), (.0070, .0074), (.0046, .0074), (.0046, .0030)], X(km, -.0826), (-1, 0, 0), 24), 'ano', 1)
    f.add(M.bolt(X(p(-406, 52), -.0880), (-1, 0, 0), .0042, h=.0018, kind='dome', seg=14), 'steel', 1); f.add(M.rod(X(ax, -.0890), X(ax, XB + .001), .0060, seg=20), 'steel')
    f.add(M.lathe([(.0110, -.0010), (.0110, .0012), (.0102, .0020), (.0046, .0020), (.0040, -.0020), (0, -.0020)], X(ax, XB), (1, 0, 0), 30), 'ano'); f.add(M.lathe([(.0104, -.0004), (.0104, .0010), (.0096, .0017), (.0060, .0017)], X(ax, -.0880), (-1, 0, 0), 28), 'ano'); kulak_yuzu(f, o, KAL)


YUZ = S.union(DT, TT, k=.0055); AGIZ = {'rear': (388, 488, 1), 'gear': (388, 488, -1), 'drop': (420, 524, -1)}
# Dıştan giden arka fren hortumu: boynun içinden çıkar, üst borunun altından, sele borusunun solundan, üst maşanın altından kalipere
_tt = lambda z, d: TT.surf(np.abs(TT.C[:, 2] - p(z, 0)[2]).argmin() / (TT.n - 1), np.radians(-90), d); _ss = lambda z, d: SS.surf(np.abs(SS.C[:, 2] - p(z, 0)[2]).argmin() / (SS.n - 1), np.radians(-90), d)
HOR = [p(358, 512), p(338, 497), _tt(262, .0072), _tt(140, .0072), _tt(22, .0072), p(-34, 303, 8), p(-52, 295, 21.5), p(-80, 280, 24)] + [_ss(z, .0034) for z in (-118, -170, -230, -290)] + [_ss(-322, .0046)]
_cs_ = lambda z, d: CSR.surf(np.abs(CSR.C[:, 2] - p(z, 0)[2]).argmin() / (CSR.n - 1), np.radians(-90), d); VIT = [p(-52, -26, -36), p(-90, -21, -43)] + [_cs_(z, .0034) for z in (-135, -215, -300)] + [p(-352, 24, -80), p(-374, 26, -84)]
YARIK = shapely.unary_union([shapely.Polygon([(-7.4, 6.6), (-3.2, 6.6), (.2, -6.2), (-3.2, -6.2)]), shapely.Polygon([(-1.0, 6.6), (7.4, 6.6), (2.6, -6.2), (1.7, -6.2)])])


def donanim(f):
    """Yatak kapakları, kelepçe, hortum yuvaları ve klipsleri, matara yuvaları, zincir lastiği, arma."""
    F.headset(f, o, R0, R1, 'ano'); gobek_kapak(f, o, HALF, .0222); F.seat_clamp(f, st(SU - .0125), st(SU + .0015), .0189, 'ano')
    for z, y, e in AGIZ.values(): U.agiz(f, YUZ, z, y, o.bb, (-.62, -.78), e, L=.0145, r=.0042)
    suluk(f, DT, .352, 90, adet=2); rozet(f, o, .0264, YARIK, .060, mat='paintB'); zincir_koruma(f, CSR, .22, .80, -200, -40)


def hortumlar(f):
    """Hortumlar borunun içinden geçmez, içeride kalan ucu ayıklanmaz: ayrı eklenir."""
    U.hortum(f, HOR, .0025, keep=1, n=110); U.hortum(f, VIT, .0023, keep=1, n=60)
    for z in (262, 140, 22):
        q = _tt(z, .0072); T = M.unit(_tt(z + 4, .0072) - _tt(z - 4, .0072)); n = M.unit(np.cross(T, [1, 0, 0])); n = n if n[1] > 0 else -n
        f.add(U.ag(S.union(S.box(q + n * .0052, (.0036, .0050, .0085), np.stack([V(1, 0, 0), n, T]), .0014), S.cyl(q - T * .0046, q + T * .0046, .0042, round_=.0012), k=.002), .0010), 'paint', 1)
    for z in (-135, -300): q = _cs_(z, .0034); f.add(U.ag(S.union(S.box(q + V(0, .0022, 0), (.0034, .0040, .0075), None, .0012), S.cyl(q - V(0, 0, .0042), q + V(0, 0, .0042), .0040, round_=.0011), k=.002), .0010, half=False), 'paint', 1)


SECTIONS = {'govde': govde, 'arka': arka, 'uclar': uclar, 'donanim': donanim}; BORULAR = [kafa(o, R0, R1, RM)[0], DT, TT, ST, SHELL, SS, CSL, CSR]
def frame(): f = kur(SECTIONS, BORULAR, 1.0); hortumlar(f); return f


PARTS = {'frame': frame}; BAKE = {'scale': 0.8}; KULAK = X(dr(-.027, .010), -.0886)
def _port(z, y, e): c, n = U.yuzde(YUZ, z, y, o.bb, e); return [F.vec(c + n * .0012), F.vec(V(e * .62, .30, .70))]
_uc = lambda a, c: F.vec(M.unit(a - c))
META = {'ports': {k: _port(*q) for k, q in AGIZ.items()}, 'exit': {'rear': ['frame', F.vec(HOR[-1]), _uc(HOR[-1], HOR[-2])], 'gear': ['frame', F.vec(VIT[-1]), _uc(VIT[-1], VIT[-2])]},
    'caliper': KAL, 'caliperBone': 'frame', 'hanger': F.vec(KULAK), 'post': {'r': .0155, 'top': F.vec(st(SU)), 'dir': F.vec(DIR)}}
LOOK = {'paint': ('#9aa583', .42, 0, .4), 'paintB': ('#3a4038', .4, 0, 1), 'weld': ('#9aa583', .5, 0, .3), 'anoC': ('#1a1b1e', .32, .85, 0)}
VIEWS = lambda: F.side_views(o)
