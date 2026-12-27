"""Kubik Scope: her oyuncunun ilk bisikleti, alüminyum hardtail (27.5 teker, 120 mm çatal). İnce, hafif kemerli üst boru; dümdüz inip boyunda bükülen alt boru; üst borunun
çizgisine giren ince üst maşalar; açık dövme dropout. Kenarlar aslının yandan fotoğrafından okundu (jf/olcu.py)."""
import numpy as np
import shapely
from jf import sdf as S, mesh as M, frame as F, olcu as U
from jf.hidro import *  # noqa: F401,F403 (yoruk, keci ve cakal takımı buradan alır)
from jf.hidro import X, Kesit

# ================================================================ Kubik Scope
ID = 'marti'; o = F.load(ID); b, h = o.b, o.h; L = o.head; ax = o.axR
dr = lambda y, z, x=0.0: ax + np.array([x, y, z])  # dingile göre nokta
R0, R1, RM = 0.0288, 0.0262, (.0276, .0262, .0250)  # kafa borusu uçları ve gövdesi (56/44 mm iç yatak)
DIR = M.unit(np.array([0, .342, -.0853])); st = lambda s, z=0.0, x=0.0: o.bb + DIR * s + np.array([x, 0, z])  # sele borusu ekseninde s metre
SU = .3885  # sele borusunun ağzı

# Fotoğraftaki kenarlar, (z, y) mm. Aslının tekeri 29, bizimki 27.5 inçtir: fotoğrafta orta göbek (30, -24)'e düşer, ölçüler buradan bizim göbeğe, kafaya, dingile ve sele düğümüne taşınır (doğru doğru kalır).
_gob, _kaf, _din, _sel = ((30, -24), (0, 0)), ((458, 565), (451, 533)), ((-430, 60), (-421, 58)), ((-68, 345), (-84, 331)); K, KT, KA = (U.Olcu(ID, uy=q, afin=3) for q in ([_gob, _kaf, _din], [_gob, _kaf, _sel], [_gob, _din, _sel])); p = K.p
TT = KT.boru([(-90, 349), (-50, 371), (0, 402), (50, 430), (100, 456), (150, 482), (200, 508), (250, 533), (300, 558), (350, 582), (400, 604), (437, 620), (470, 634)],
            [(-66, 322), (-45, 341), (-20, 361), (4, 377), (50, 405), (100, 431), (150, 455), (200, 479), (250, 502), (300, 525), (350, 547), (400, 567), (440, 588), (482, 607)], [(0, 32), (.14, 33), (.55, 33), (.85, 36), (1, 40)], [(0, 2.2), (.4, 2.7), (.8, 2.7), (1, 2.3)])
DT = K.boru([(16, 4), (48, 42), (93, 109), (132, 168), (170, 226), (209, 285), (248, 344), (286, 402), (326, 460), (349, 495), (374, 527), (398, 552), (424, 576), (446, 592), (474, 606)],
            [(62, -30), (92, 12), (135, 76), (174, 135), (213, 193), (252, 251), (290, 310), (330, 368), (369, 426), (389, 455), (409, 479), (434, 504), (460, 524), (494, 542)], [(0, 58), (.2, 52), (.8, 48), (1, 48)], [(0, 2.4), (.2, 2.7), (.85, 2.7), (1, 2.3)], n=150)
ST = boru([st(-.004), st(.040), st(SU)], [(0, .044), (.2, .0386), (1, .0386)], n=80)
SHELL = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0225, round_=.0014)

KAL = .30; XA, XB, XM = .0742, .0826, .0784  # arka kaliper açısı; dropoutun iç, dış ve orta düzlemi
UB = np.array([-.1132, .9936]); B = lambda r, x=0.0: dr(*(UB * r), x)  # alt maşanın dropouta geldiği yön
# Üst maşa: dropouttan dümdüz kalkan ince boru, sele düğümüne üst borunun uzantısı gibi girer
SS = KA.yol([(-430, 96), (-250, 231), (-78, 347)], [(0, 17), (.5, 16), (1, 17)], [(0, 9), (.15, 12.5), (.8, 13), (1, 14)], x=[(0, 78.0), (.12, 76.5), (.40, 64), (.60, 52), (.76, 42), (.90, 25), (1, 12.5)], e=2.3, n=200, flat=False)
_CS = lambda w, d: [(0, -d), (w * .52, -d), (w * .95, -d * .70), (w, -d * .10), (w * .84, d * .66), (w * .48, d), (0, d)]
CSL = Kesit([b(-.0010, -.028, .0400), b(.0002, -.060, .0432), b(.0025, -.090, .0446), b(.0100, -.150, .0502), b(.0200, -.230, .0590), b(.0295, -.300, .0720), B(.075, XM), B(.040, XM)],
    [(0, _CS(7.6, 23.5)), (.18, _CS(7.4, 23)), (.5, _CS(7.6, 17)), (.85, _CS(6.4, 14)), (1, _CS(5.4, 12.5))], k=[.002, .005, .004, .003, .004, .005], n=220, flat=False)
CSR = Kesit([b(-.0030, -.028, -.0392), b(-.0025, -.060, -.0413), b(.0000, -.090, -.0424), b(.0080, -.150, -.0492), b(.0190, -.230, -.0585), b(.0292, -.300, -.0720), B(.075, -XM), B(.040, -XM)],
    [(0, _CS(6.2, 24)), (.18, _CS(6.2, 23.5)), (.5, _CS(7.4, 17)), (.85, _CS(6.4, 14)), (1, _CS(5.4, 12.5))], k=[.002, .005, .004, .003, .004, .005], n=220, flat=False)
LASTIK = S.cyl(X(ax, -.0355), X(ax, .0355), o.Rr + .0065, round_=.020)  # lastiğin ve çamurun payı
AYNA = S.cyl(X(o.bb, -.0486), X(o.bb, -.070), .0745, round_=.002)  # aynakol dişlisinin payı
YOKE = yumusat(shapely.Polygon([b(y, z)[1:] for y, z in ((.0205, -.004), (.0215, -.030), (.0215, -.062), (-.0225, -.062), (-.0235, -.030), (-.0205, -.004))]), .004, .010)


def govde(f):
    """Ön üçgen ve üst maşalar (bakışık), tek katı; birleşimlerde dar geçiş, üstünde damla damla kaynak."""
    HT, HTs = kafa(o, R0, R1, RM, .015, .012); on = S.union(HTs, DT, TT, k=.0045); orta = S.union(S.union(TT, ST, SS, k=.0045), S.union(DT, ST, SHELL, k=.007))
    delik = [S.cyl(X(o.bb, -.06), X(o.bb, .06), .0180), S.cyl(st(SU - .05), st(SU + .04), .0158), S.cyl(h(-.02), h(L + .02), .0195)]
    f.add(kati(S.cut(S.union(on, orta), *delik, k=.0006), .0018, half=True), 'paint')
    U.dikis(f, [(DT, HT), (TT, HT), (DT, TT), (TT, ST), (DT, SHELL), (ST, SHELL)], r=.0029, pitch=.0058); w = [kaynak(SS, ST, r=.0024, pitch=.0056, keep=lambda c: c[0] > .004, dalga=.40)]
    for q in w: q and f.add(M.merge([q, M.mirror(q)]) if hasattr(M, 'merge') else q, 'weld', 2)


def _dropout():
    """Dövme dropout: maşaların arasında açık kol; arka kenarı düz, içinde fotoğraftaki yuva."""
    dis = yumusat(shapely.unary_union([F.hull2([(ax, .0190), (p(-436, 80), .0098)]), F.hull2([(p(-436, 80), .0098), (p(-428, 98), .0100)]), F.hull2([(ax, .0190), (B(.064), .0145)]), F.hull2([(p(-428, 84), .008), (B(.040), .011), (ax, .012)])]), .012, .003)
    return S.slab(dis, XA, XB, .0014), S.slab(F.hull2([(p(-428, 82), .0034), (p(-424, 66), .0040), (dr(.004, .0265), .0034)]), XB - .0030, .1, .0010)


def arka(f):
    """Dövme yoke, alt maşalar ve dropoutlar tek katı; sağ kol aynakolla lastiğin arasından geçer."""
    D, cp = _dropout(); D = S.cut(D, cp, k=.0014); u, t = np.array([0, np.sin(KAL), np.cos(KAL)]), np.array([0, np.cos(KAL), -np.sin(KAL)])
    yoke = S.cut(S.slab(YOKE, -.0474, .0510, .005), LASTIK, k=.004); gobek = S.inter(SHELL.grow(-.0003), S.box(b(0, -.030), (.05, .05, .034)))
    ayak = F.post_mount(o, KAL, [X(p(-414, 74), XA + .003), X(B(.074), XA + .003)])
    sol = S.union(S.union(CSL, D, k=.006), ayak, k=.005); Dr = S.S(lambda p: D.fn(p * [-1, 1, 1]), D.lo * [0, 1, 1] - [XB, 0, 0], D.hi * [0, 1, 1] - [XA, 0, 0])
    g = S.union(S.union(gobek, yoke, k=.008), sol, S.union(CSR, Dr, k=.006), k=.006)
    g = S.cut(g, S.cyl(X(o.bb, -.06), X(o.bb, .06), .0180), AYNA, S.cyl(X(ax, -.1), X(ax, .1), .0061), k=.0008); f.add(kati(g, .0016), 'paint')


# Kablo ağızları: sol önde arka fren + sele borusu, sağ önde aktarıcı; arkada fren sol alt maşanın üstünden, aktarıcı sağ maşanın ucundan çıkar
AGIZ = [((DT, .855, 14), dict(cift=True, one=False)), ((DT, .855, 166), dict(r=.0022, one=False)), ((CSL, .60, -74), dict(one=False, egim=20)), ((CSR, .80, -104), dict(one=False, r=.0022, egim=20))]


def uclar(f):
    """Aktarıcı kulağı, boydan boya mil, fren kulaklarının işlenmiş yüzü."""
    km = dr(-.027, .010); hang = yumusat(shapely.unary_union([F.disc2(ax, .0142), F.hull2([(ax, .0115), (dr(-.015, .0060), .0086)]), F.hull2([(dr(-.015, .0060), .0080), (km, .0084)])]), .006).difference(F.disc2(ax, .0061))
    f.add(M.plate(hang.difference(F.disc2(km, .0048)), -.0895, -(XB + .0004), .0008), 'ano')
    f.add(M.lathe([(.0076, 0), (.0076, .0068), (.0070, .0074), (.0046, .0074), (.0046, .0030)], X(km, -.0826), (-1, 0, 0), 24), 'ano', 1)
    f.add(M.rod(X(ax, -.0900), X(ax, XB + .001), .0060, seg=20), 'steel')
    f.add(M.lathe([(.0110, -.0010), (.0110, .0012), (.0102, .0020), (.0046, .0020), (.0040, -.0020), (0, -.0020)], X(ax, XB), (1, 0, 0), 30), 'ano')
    f.add(M.lathe([(.0104, -.0004), (.0104, .0010), (.0096, .0017), (.0060, .0017)], X(ax, -.0895), (-1, 0, 0), 28), 'ano'); kulak_yuzu(f, o, KAL)


# Kafa armasındaki K: gövdesi düz, kolları tek köşeden açılır
KHARF = shapely.unary_union([shapely.box(-4.6, -6.2, -1.6, 6.2), shapely.Polygon([(-.6, 0), (3.2, 6.2), (6.6, 6.2), (2.8, 0), (6.6, -6.2), (3.2, -6.2)])])


def donanim(f):
    """Yatak kapakları, kelepçe, kablo ağızları, koruma lastikleri, matara ve takım gözleri, kafa arması."""
    F.headset(f, o, R0, R1, 'ano'); gobek_kapak(f, o, HALF, .0222); F.seat_clamp(f, st(SU - .0125), st(SU + .0015), .0193, 'ano')
    for q in AGIZ: kablo_agzi(f, *q[0], **q[1])
    suluk(f, DT, .355, 90, adet=2); suluk(f, ST, .46, 90, adet=2); rozet(f, o, .0262, KHARF, .060, mat='paintB')
    f.add(koruma(DT, .10, .34, -122, -58, .0028, kol=9), 'rubber'); zincir_koruma(f, CSR, .20, .80, -200, -40)


BORULAR = [kafa(o, R0, R1, RM)[0], DT, TT, ST, SHELL, SS, CSL, CSR]
SECTIONS = {'govde': govde, 'arka': arka, 'uclar': uclar, 'donanim': donanim}
SILU = lambda: [TT, DT, ST, SS, CSL]
def frame(): return kur(SECTIONS, BORULAR, HAFIF)


PARTS = {'frame': frame}; HAFIF, BAKE = 1.0, {'scale': 0.8}
KULAK = X(dr(-.027, .010), -.0901)
_A = [agiz_yeri(q[0][0], q[0][1], q[0][2], **q[1]) for q in AGIZ]; _v = lambda q: [F.vec(q[0]), F.vec(q[1])]
META = {'ports': {'rear': _v(_A[0][1]), 'drop': _v(_A[0][0]), 'gear': _v(_A[1][0])}, 'exit': {'rear': ['frame', *_v(_A[2][0])], 'gear': ['frame', *_v(_A[3][0])]},
    'caliper': KAL, 'caliperBone': 'frame', 'hanger': F.vec(KULAK), 'post': {'r': .0155, 'top': F.vec(st(SU)), 'dir': F.vec(DIR)}}
LOOK = {'paint': ('#70747a', .35, 0, 1), 'paintB': ('#ffffff', .4, 0, 1), 'weld': ('#70747a', .5, 0, .6), 'anoC': ('#ffffff', .35, .5, 0)}
VIEWS = lambda: F.side_views(o)
