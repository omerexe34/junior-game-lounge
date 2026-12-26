"""Kubik Scope: her oyuncunun ilk bisikleti, sert kullanım için alüminyum hardtail (27.5 teker, 120 mm çatal). Üst boru kafadan arka göbeğe tek düz çizgi,
yanakları kırımlı derin alt boru, sele borusunun iki yanından akan yassı üst maşalar, dövme yoke, lastikle aynakol arasından geçen yüksek alt maşalar."""
import numpy as np
import shapely
from jf import sdf as S, mesh as M, frame as F
from jf.hidro import *  # noqa: F401,F403 (yoruk, keci ve cakal takımı buradan alır)
from jf.hidro import X, Kesit

# ================================================================ Kubik Scope
ID = 'marti'; o = F.load(ID); b, h = o.b, o.h; L = o.head; ax = o.axR
dr = lambda y, z, x=0.0: ax + np.array([x, y, z])  # dingile göre nokta
R0, R1, RM = 0.0288, 0.0262, (.0276, .0262, .0250)  # kafa borusu uçları ve gövdesi (56/44 mm iç yatak)
DIR = M.unit(np.array([0, .342, -.0853])); st = lambda s, z=0.0, x=0.0: o.bb + DIR * s + np.array([x, 0, z])  # sele borusu ekseninde s metre
SK, SU = .288, .334  # üst borunun sele borusuna girdiği yer, borunun ağzı

# Üst boru: tek düz çizgi; üstü düz, yanağın ortasında keskin sırt, altı içe kaçar
TT = Kesit([h(L - .036, .002), st(SK, -.004)],
    [(0, [(0, -23), (14, -23), (19, -17.5), (23.5, -3), (16.5, 17), (10.5, 23), (0, 23)]),
     (.16, [(0, -21.5), (15, -21.5), (20, -16), (25, -3), (16.5, 15.5), (10.5, 21), (0, 21)]),
     (.60, [(0, -19.5), (14.5, -19.5), (18.5, -14.5), (23, -2.5), (14.5, 14), (9, 18.5), (0, 18.5)]),
     (1, [(0, -18.5), (13, -18.5), (17, -14), (20.5, -2.5), (14, 13), (9, 17.5), (0, 17.5)])], k=[.002, .007, .005, .003, .006, .008], n=90)
# Alt boru: kafadan dik çıkar (dönen çatal tacı altından geçer), sonra dümdüz göbeğe iner; yanağın ortasındaki sırt boydan boya ışığı ikiye böler
DT = Kesit([h(.0440, .002), h(.0440, -.040), h(.0365, -.078), b(.4450, .3540), b(.2430, .1826), b(.1030, .0726), b(.0350, .0300), b(-.0020, -.0010)],
    [(0, [(0, -38), (13, -38), (19, -31), (25, -4), (20, 25), (13, 38), (8, 40), (0, 40)]),
     (.16, [(0, -38), (14, -38), (20.5, -31), (28.5, -4), (22, 24), (15, 33.5), (10, 36), (0, 36)]),
     (.30, [(0, -33), (15, -33), (22, -26.5), (31, -3), (24, 23), (17, 30.5), (12, 33), (0, 33)]),
     (.46, [(0, -29.5), (15.5, -29.5), (23, -23.5), (32.5, -2.5), (25, 20.5), (18, 27), (13, 29), (0, 29)]),
     (.74, [(0, -28.5), (16.5, -28.5), (24.5, -22.5), (33.5, -2), (26.5, 20), (19.5, 26.5), (14, 28.5), (0, 28.5)]),
     (.90, [(0, -27.5), (17, -27.5), (26, -21), (34, -2), (28.5, 18.5), (22, 25), (16.5, 27.5), (0, 27.5)]),
     (1, [(0, -21), (18, -21), (27, -16), (33.5, -2), (29, 14), (24, 19), (18, 21), (0, 21)])], k=[.002, .007, .005, .0025, .005, .007, .007], n=150)
ST = boru([st(-.004), st(.070), st(.150), st(SU)], [(0, .050), (.25, .041), (.45, .0372), (.93, .0372), (.95, .0386), (1, .0386)],
    [(0, .046), (.25, .040), (.45, .0372), (.93, .0372), (.95, .0386), (1, .0386)], [(0, 3), (.4, 2), (1, 2)], n=80)
SHELL = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0225, round_=.0014)

KAL = .30; XA, XB, XM = .0742, .0826, .0784  # arka kaliper açısı; dropoutun iç, dış ve orta düzlemi
UA, UB = np.array([.5592, .8290]), np.array([-.1132, .9936])  # dropout kolları: üst ve alt maşa yönü
A, B = (lambda r, x=0.0: dr(*(UA * r), x)), (lambda r, x=0.0: dr(*(UB * r), x))
# Üst maşa: üst borunun yanağından başlar, sele borusunun yanından geçip lastiğin iki yanına açılır
SS = Kesit([TT.at(.90)[0] + [.0115, 0, 0], st(SK - .002, .002, .0165), st(SK - .004, -.030, .0215) + [0, -.0185, 0], b(.2205, -.1500, .0405), b(.1660, -.2330, .0530), A(.128, XM - .003), A(.095, XM), A(.045, XM)],
    [(0, [(0, -13), (3, -13), (5.4, -8), (6.4, 0), (4.8, 9), (2.6, 13), (0, 13)]),
     (.25, [(0, -13), (3, -13), (5.6, -8), (6.6, 0), (4.8, 9), (2.6, 13), (0, 13)]),
     (.7, [(0, -11), (3, -11), (5.6, -6.5), (6.4, 0), (4.6, 8), (2.6, 11), (0, 11)]),
     (1, [(0, -9.5), (2.6, -9.5), (4.6, -5.5), (5.0, 0), (3.8, 7), (2.2, 9.5), (0, 9.5)])], k=[.002, .005, .004, .003, .004, .005], n=220, flat=False)
_CS = lambda w, d: [(0, -d), (w * .52, -d), (w * .95, -d * .70), (w, -d * .10), (w * .84, d * .66), (w * .48, d), (0, d)]
CSL = Kesit([b(-.0010, -.028, .0400), b(.0002, -.060, .0432), b(.0025, -.090, .0446), b(.0100, -.150, .0502), b(.0200, -.230, .0590), b(.0295, -.300, .0720), B(.075, XM), B(.040, XM)],
    [(0, _CS(7.6, 23.5)), (.18, _CS(7.4, 23)), (.5, _CS(7.6, 17)), (.85, _CS(6.4, 14)), (1, _CS(5.4, 12.5))], k=[.002, .005, .004, .003, .004, .005], n=220, flat=False)
CSR = Kesit([b(-.0030, -.028, -.0392), b(-.0025, -.060, -.0413), b(.0000, -.090, -.0424), b(.0080, -.150, -.0492), b(.0190, -.230, -.0585), b(.0292, -.300, -.0720), B(.075, -XM), B(.040, -XM)],
    [(0, _CS(6.2, 24)), (.18, _CS(6.2, 23.5)), (.5, _CS(7.4, 17)), (.85, _CS(6.4, 14)), (1, _CS(5.4, 12.5))], k=[.002, .005, .004, .003, .004, .005], n=220, flat=False)
LASTIK = S.cyl(X(ax, -.0355), X(ax, .0355), o.Rr + .0065, round_=.020)  # lastiğin ve çamurun payı
AYNA = S.cyl(X(o.bb, -.0486), X(o.bb, -.070), .0745, round_=.002)  # aynakol dişlisinin payı
YOKE = yumusat(shapely.Polygon([b(y, z)[1:] for y, z in ((.0205, -.004), (.0215, -.030), (.0215, -.062), (-.0225, -.062), (-.0235, -.030), (-.0205, -.004))]), .004, .010)


def kosebent(sd, stt, yay=.043, r=.011, dar=.0080):
    """Boynun arkasındaki köşebent: iki borunun arasını kapatan levha, ortası açık. Uzaktan bakınca da görünen tek işlenmiş ayrıntı budur."""
    z = h(.03)[2]; kose = shapely.unary_union([sd, stt]).buffer(yay, quad_segs=32).buffer(-yay, quad_segs=32); ara = kose.difference(shapely.unary_union([sd, stt])).intersection(shapely.box(-9, -9, 9, z)); ara = max(shapely.get_parts(ara), key=lambda q: q.area)
    ic = ara.buffer(-dar).buffer(-r * .5).buffer(r * .5, quad_segs=12); ic = max(shapely.get_parts(ic), key=lambda q: q.area) if not ic.is_empty else ic
    return kose.intersection(shapely.box(-9, ara.bounds[1] - .004, 9, 9)).difference(ic)


def govde(f):
    """Ön üçgen ve üst maşalar (bakışık), tek katı: geçişler taşlanmış çift dikiş gibi yumuşak."""
    HT, HTs = kafa(o, R0, R1, RM, .015, .012); sd, stt = silu(DT), silu(TT)
    bogaz = kosebent(sd, stt)
    on = S.union(S.union(HTs, DT, TT, k=.012), S.slab(bogaz, -.0070, .0070, .0022), k=.004)
    orta = S.union(S.union(TT, ST, SS, k=.007), S.union(DT, ST, SHELL, k=.012))
    delik = [S.cyl(X(o.bb, -.06), X(o.bb, .06), .0180), S.cyl(st(SU - .05), st(SU + .04), .0158), S.cyl(h(-.02), h(L + .02), .0195)]
    f.add(kati(S.cut(S.union(on, orta), *delik, k=.0006), .0018, half=True), 'paint')


def _dropout():
    dis = yumusat(shapely.unary_union([F.hull2([(ax, .0190), (A(.062), .0118)]), F.hull2([(ax, .0190), (B(.064), .0145)]), F.hull2([(A(.046), .008), (B(.048), .010), (ax, .012)])]), .012, .003)
    return S.slab(dis, XA, XB, .0014), S.slab(F.hull2([(A(.040), .0036), (B(.042), .0046), (dr(.004, .0265), .0030)]), XB - .0030, .1, .0010)


def arka(f):
    """Dövme yoke, alt maşalar ve dropoutlar tek katı; sağ kol aynakolla lastiğin arasından geçer."""
    D, cp = _dropout(); D = S.cut(D, cp, k=.0014); u, t = np.array([0, np.sin(KAL), np.cos(KAL)]), np.array([0, np.cos(KAL), -np.sin(KAL)])
    yoke = S.cut(S.slab(YOKE, -.0474, .0510, .005), LASTIK, k=.004); gobek = S.inter(SHELL.grow(-.0003), S.box(b(0, -.030), (.05, .05, .034)))
    ayak = F.post_mount(o, KAL, [X(A(.074), XA + .003), X(B(.074), XA + .003)])
    sol = S.union(S.union(CSL, D, k=.006), ayak, k=.005); Dr = S.S(lambda p: D.fn(p * [-1, 1, 1]), D.lo * [0, 1, 1] - [XB, 0, 0], D.hi * [0, 1, 1] - [XA, 0, 0])
    g = S.union(S.union(gobek, yoke, k=.008), sol, S.union(CSR, Dr, k=.006), k=.006)
    g = S.cut(g, S.cyl(X(o.bb, -.06), X(o.bb, .06), .0180), AYNA, S.cyl(X(ax, -.1), X(ax, .1), .0061), k=.0008); f.add(kati(g, .0016), 'paint')


# Kablo ağızları: sol önde arka fren + sele borusu, sağ önde aktarıcı; arkada fren sol alt maşanın üstünden, aktarıcı sağ maşanın ucundan çıkar
AGIZ = [((DT, .165, -4), dict(cift=True)), ((DT, .165, 184), dict(r=.0022)), ((CSL, .60, -74), dict(one=False, egim=20)), ((CSR, .80, -104), dict(one=False, r=.0022, egim=20))]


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
    suluk(f, DT, .50, adet=2); suluk(f, TT, .52, 90); rozet(f, o, .0262, KHARF, .060, mat='paintB')
    f.add(koruma(DT, .60, .92, 58, 122, .0028, kol=9), 'rubber'); zincir_koruma(f, CSR, .20, .80, -200, -40)


BORULAR = [kafa(o, R0, R1, RM)[0], DT, TT, ST, SHELL, SS.mirror(), CSL, CSR]
SECTIONS = {'govde': govde, 'arka': arka, 'uclar': uclar, 'donanim': donanim}
SILU = lambda: [TT, DT, ST, SS, CSL]
def frame(): return kur(SECTIONS, BORULAR, HAFIF)


PARTS = {'frame': frame}; HAFIF, BAKE = 1.0, {'scale': 0.8}
KULAK = X(dr(-.027, .010), -.0901)
_A = [agiz_yeri(q[0][0], q[0][1], q[0][2], **q[1]) for q in AGIZ]; _v = lambda q: [F.vec(q[0]), F.vec(q[1])]
META = {'ports': {'rear': _v(_A[0][1]), 'drop': _v(_A[0][0]), 'gear': _v(_A[1][0])}, 'exit': {'rear': ['frame', *_v(_A[2][0])], 'gear': ['frame', *_v(_A[3][0])]},
    'caliper': KAL, 'caliperBone': 'frame', 'hanger': F.vec(KULAK), 'post': {'r': .0155, 'top': F.vec(st(SU)), 'dir': F.vec(DIR)}}
LOOK = {'paint': ('#1f9cf0', .35, 0, 1), 'paintB': ('#ffffff', .4, 0, 1), 'weld': ('#1f9cf0', .5, 0, .6), 'anoC': ('#ffffff', .35, .5, 0)}
VIEWS = lambda: F.side_views(o)
