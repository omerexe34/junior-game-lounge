"""DR Dirt Crush: slopestyle kadrosu (26 inç, 100/100 mm). Dış çizgiler yandan çekilmiş fotoğraftan okundu (z, y mm, göbeğe göre).
Kimliği: salıncağı yoktur. Tek parça arka kol göbeğin üstünde döner; üst kollar lastiğin önünde kemer yapıp birleşir, kemerin alnındaki göz amortisörü doğrudan iter.
Amortisör sele borusunun yarığından geçip üst borudan sarkan üçgen pencereli kulağa bağlanır. Sele borusu dipte öne kıvrılır, alt boru kafanın altında dirsek yapar; fren hortumu alt borunun sırtında kelepçelerle iner."""
import numpy as np
import shapely
from jf import sdf as S, mesh as M, frame as F
from jf.hidro import *  # noqa: F401,F403
from jf.hidro import X, Kesit

ID = 'taklaci'; o = F.load(ID); b, h = o.b, o.h; P1, P5, P6 = o.P1, o.P5, o.P6; L = o.head; ax = o.axR
dr = lambda y, z, x=0.0: ax + np.array([x, y, z])  # dingile göre nokta
# Kamera göbekten yüksekteydi: orta düzlem 5 mm, sağ kol 9-12 mm alçak görünür
q = lambda z, y, x=0.0: b((y + np.interp(z, [100, 420], [5, 0])) / 1000, z / 1000, x)
a_ = lambda z, y, x=0.0: b((y + np.interp(z, [-400, -100, 0], [12, 9, 6])) / 1000, z / 1000, x)
R0, R1, RM = .0276, .0252, (.0264, .0252, .0242)
DIR = M.unit(np.array([0, .948, -.319])); ST0 = q(-21, 240); st = lambda s: ST0 + DIR * s; SU = .1130  # sele borusunun üst yarısı düzdür; SU: ağzı
_kes = lambda p, d: h(np.linalg.solve(np.array([[o.up[1], -d[1]], [o.up[2], -d[2]]]), (p - h(0))[1:])[0])  # p + d doğrusunun kafa borusu eksenini kestiği yer

# ================================================================ borular
ST = boru([q(12, -2), q(17, 30), q(17.5, 80), q(14, 125), q(4, 163), q(-9, 203), st(0), st(.055), st(SU)], [(0, .062), (.12, .046), (.34, .0370), (.48, .0390), (.565, .0512), (.70, .0516), (.80, .0512), (.90, .0345), (1, .0322)],
    [(0, .040), (.25, .0350), (.55, .0368), (.80, .0365), (.93, .0335), (1, .0322)], [(0, 2.8), (.45, 2.5), (.565, 6), (.80, 6), (.9, 2), (1, 2)], n=120)
_t0, _t1 = q(325, 484), q(409, 531); TT = boru([q(-38, 281), q(0, 303), q(94, 356), q(209, 420), _t0, _t1, _kes(_t1, _t1 - _t0)], [(0, .0330), (.35, .0350), (.70, .0400), (1, .0450)], [(0, .0350), (.25, .0375), (.45, .0420), (.75, .0445), (1, .0470)], [(0, 2.5), (1, 2.5)], n=110)
DT = boru([q(0, -2), q(50, 42), q(113, 120), q(201, 225), q(277, 318), q(335, 390), q(369, 429), q(405, 463), h(.034, -.010)], [(0, .056), (.12, .050), (.40, .0465), (.75, .0480), (1, .0470)],
    [(0, .050), (.10, .054), (.20, .0465), (.50, .0440), (.72, .0480), (.86, .0530), (1, .0560)], [(0, 2.7), (.5, 2.4), (1, 2.5)], n=150)
SHELL = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0222, round_=.0014)
YOL = F.hull2([(q(-52, 228), .0215), (q(12, 250), .0225)])  # amortisörün geçtiği yarık (sıkışınca kolun gözü de içeri girer)

# Alt kol: göbeğin üstünden aşar, dişli ile lastik arasından ince geçer, sonra dingile dek düz, derin bir kutu
KAL = 1.30; XA, XB = .0690, .0768  # arka kaliper açısı; dropoutun iç ve dış yüzü
_c = lambda w, d: [(0, -d), (w * .56, -d), (w * .95, -d * .74), (w, -d * .08), (w * .90, d * .72), (w * .56, d), (0, d)]
KS = [X(P1, .0330), b(.0440, -.0240, .0348), b(.0310, -.0520, .0374), b(.0130, -.0800, .0404), a_(-112, -7, .0436), a_(-180, -7, .0516), a_(-250, -6, .0626), a_(-300, -6, .0704), a_(-345, -5, .0730)]
KC = [(0, _c(5.4, 17)), (.10, _c(5.2, 18)), (.18, _c(5.4, 19)), (.30, _c(6.2, 17.5)), (.52, _c(7.6, 16.5)), (.82, _c(6.2, 14.5)), (1, _c(4.4, 14))]; KK = [.002, .005, .0030, .0025, .004, .005]
CS = Kesit(KS, KC, k=KK, n=220, flat=False)
LASTIK = S.cyl(X(ax, -.0325), X(ax, .0325), o.Rr + .0062, round_=.019)  # lastiğin payı
# Üst kol: dropouttan kemere düz çıkar, lastiğin önünde geniş bir yayla döner ve göbeğin üstündeki mile iner
SS = Kesit([a_(-384, 34, .0732), a_(-355, 65, .0730), a_(-300, 94, .0684), a_(-247, 120, .0604), a_(-180, 153, .0482), a_(-140, 171, .0408), a_(-113, 175, .0376), a_(-92, 163, .0362), a_(-72, 136, .0354), a_(-52, 100, .0348), a_(-37, 66, .0342), X(P1, .0332)],
    [(0, _c(4.0, 14)), (.10, _c(5.2, 16.5)), (.40, _c(6.4, 17)), (.62, _c(6.2, 16)), (.75, _c(5.8, 15)), (.92, _c(5.4, 14.5)), (1, _c(5.2, 15))], k=[.002, .005, .0030, .0025, .004, .005], n=260, flat=False)


# Kafa arması: ikiye yarılmış yatık D
DHARF = shapely.Polygon([(-5.2, -6.0), (1.2, -6.0), (4.6, -3.6), (6.4, 2.6), (4.4, 6.0), (-2.2, 6.0)]).difference(shapely.Polygon([(-1.4, -3.0), (.6, -3.0), (2.4, -1.6), (3.2, 1.6), (2.2, 3.0), (.2, 3.0)])).difference(shapely.Polygon([(-9, -1.5), (9, .3), (9, 1.4), (-9, -.4)]))


def frame():
    """Ön üçgen: dikişli hidroform borular, üst borunun altında üçgen pencereli amortisör kulağı, sele borusunda amortisör yarığı."""
    f = M.Part('frame'); HT, HTs = kafa(o, R0, R1, RM, .015, .012); stt = silu(TT)
    mil = S.cyl(X(P1, -.0256), X(P1, .0256), .0182, round_=.0010); dug = yumusat(shapely.unary_union([silu(ST, 0, .22), F.hull2([(P1, .0180), (o.bb, .0200)]), F.hull2([(P1, .0160), (q(14, 74), .0140)])]), .016)
    # amortisör kulağı: üst borunun karnından inen dövme üçgen, ortası pencere, dibi çatal
    dis = shapely.Polygon([p[1:] for p in (q(40, 318), q(50, 307), q(78, 305), q(89, 301), q(93, 290), q(113, 288), q(117, 318), q(124, 342), q(146, 362), q(130, 380), q(60, 345))]); kul = yumusat(dis.union(F.disc2(P6, .0112)), .009, .0025)
    pen = shapely.Polygon([p[1:] for p in (q(71, 326), q(111, 346), q(114, 339), q(106, 320), q(98, 316))]).buffer(-.0022, quad_segs=10).buffer(.0022, quad_segs=10)
    kulak = S.cut(S.union(S.slab(kul, -.0196, .0196, .0024), S.slab(kul.buffer(-.0035), -.0170, .0170, .001), k=.001), S.slab(pen, -.05, .05, .0004), S.slab(shapely.union(F.hull2([(P6, .0142), (P6 + [0, -.03, -.012], .0170)]), F.hull2([(P6, .0142), (P6 + [0, .006, -.030], .0150)])), -.0150, .0150, .001), k=.0014)
    on = S.union(S.union(HTs, DT, k=.008), TT, S.slab(shapely.Polygon([h(.026, -.02)[1:], h(.086, -.02)[1:], h(.080, -.040)[1:], h(.052, -.066)[1:], h(.030, -.040)[1:]]).buffer(-.006).buffer(.006), -.0095, .0095, .004), k=.006)
    govde = S.union(on, S.union(TT, ST, k=.006), S.union(DT, ST, SHELL, S.slab(dug, -.0125, .0125, .006), mil, k=.009), k=.004); govde = S.union(govde, kulak, k=.004)
    # alt kolun çalıştığı cep: yanak burada düz frezelenir
    cepler = yumusat(shapely.unary_union([F.hull2([(P1, .0225), (b(.0440, -.030), .0210)]), F.hull2([(P1, .0225), (b(.0700, -.032), .0200)])]), .006, .004); cp = [S.slab(cepler, *sorted((e * .0260, e * .09)), .0014) for e in (1, -1)]
    delik = [S.slab(YOL, -.0216, .0216, .002), S.cyl(X(o.bb, -.06), X(o.bb, .06), .0180), S.cyl(X(P1, -.06), X(P1, .06), .0100), S.cyl(X(P6, -.06), X(P6, .06), .0042), S.cyl(st(.045), st(SU + .04), .0137), S.cyl(h(-.02), h(L + .02), .0185)]
    f.add(kati(S.cut(govde, *cp, *delik, k=.0012), .0017, half=True), 'paint')
    dik(f, [(ST, TT), (TT, HT, {'r': .0031}), (DT, HT, {'r': .0033}), (DT, ST, {'keep': lambda c: c[1] > o.bb[1] + .030}), (ST, SHELL, {'keep': lambda c: abs(c[0]) < .0345 and np.hypot(*(c - P1)[1:]) > .024}), (DT, SHELL, {'keep': lambda c: abs(c[0]) < .0345}), (TT, S.slab(kul, -.0196, .0196, .0024), {'r': .0024})])
    F.headset(f, o, R0, R1, 'ano'); gobek_kapak(f, o, HALF, .0220); F.seat_clamp(f, st(SU - .0135), st(SU + .0015), .0161, 'ano'); F.bearing(f, P1, .0257, .0270, .0158); rozet(f, o, .0252, DHARF, .058, mat='paintB')
    # fren hortumu: alt borunun sırtında üç kelepçe, dipte sele borusuna girer
    hortum(f, HORT, .0025)
    for t in KLP: kilavuz(f, DT, t, SIRT, yan=1)
    f.add(M.lathe([(.0046, -.002), (.0050, .0006), (.0044, .0022), (.0027, .0026)], GIR, M.unit(HORT[-2] - HORT[-1]), 18), 'rubber', 1)
    for e in (1, -1): f.add(M.bolt(X(P6, e * .0194), (e, 0, 0), .0082, h=.0028, kind='dome', seg=18), 'ano', 3)
    f.add(M.rod(X(P6, -.0198), X(P6, .0198), .0041, seg=14), 'steel', 1); return f


SIRT = 90 if DT.surf(.5, np.pi / 2)[1] > DT.surf(.5, -np.pi / 2)[1] else -90; KLP = (.185, .52, .80); GIR = q(34.5, 78)
_h = [DT.surf(t, np.radians(SIRT), .0028 + d) for t, d in ((.875, .001), (.80, 0), (.66, .0022), (.52, 0), (.36, .0022), (.185, 0))] + [GIR]
HORT = np.stack([np.interp(np.linspace(0, 1, 90), np.linspace(0, 1, 900), c) for c in F.curve(_h, 900).T], 1) if hasattr(F, 'curve') else S.Tube(_h, .005, n=90).C


def arm():
    """Arka kol: mil gözü, iki yanda alt ve üst kollar, lastiğin önünde kemer ve amortisör gözü, dropoutlar ve parlak kızaklar; dingili taşır."""
    a = M.Part('arm'); goz = S.cyl(X(P1, .0272), X(P1, .0390), .0186, round_=.0012)
    dis = yumusat(shapely.unary_union([F.hull2([(dr(0, .050), .0150), (dr(-.0005, -.018), .0168)]), F.hull2([(dr(.034, .030), .0125), (dr(.006, .004), .0170)])]), .012, .003); kizak = shapely.box(ax[1] - .0113, ax[2] - .060, ax[1] + .0113, ax[2] + .0225).buffer(-.004).buffer(.004)
    D = S.cut(S.slab(dis, XA, XB, .0014), S.slab(kizak, .06, .09), k=.0008)
    kopru = S.slab(yumusat(shapely.Polygon([b(y, z)[1:] for y, z in ((.0530, -.0350), (.0535, -.0640), (.0070, -.0640), (.0040, -.0330), (.0110, -.0275), (.0320, -.0275))]), .004, .004), -.0400, .0400, .005)
    # kemer: iki üst kolu lastiğin önünde bağlayan dövme köprü ve amortisör gözünü taşıyan iki yanak
    kem = S.slab(yumusat(shapely.Polygon([p[1:] for p in (a_(-146, 186), a_(-112, 196), a_(-98, 200), a_(-80, 190), a_(-68, 160), a_(-76, 142), a_(-96, 172))]), .003, .004), -.0360, .0360, .005)
    yan = F.hull2([(P5, .0112), (a_(-108, 188), .0125)]).union(F.hull2([(P5, .0100), (a_(-86, 176), .0100)])); yan = yumusat(yan, .006); ear = S.slab(yan, .0148, .0204, .0014)
    ayak = F.post_mount(o, KAL, [X(dr(.040, .008), XA + .003), X(dr(.072, .050), XA)])
    govde = S.union(S.union(CS, SS, goz, k=.006), kopru, kem, k=.008); govde = S.union(govde, ear, k=.004); goz5 = S.slab(shapely.union(F.hull2([(P5, .0142), (P5 + [0, .012, .030], .0170)]), F.disc2(P5, .0152)), -.0148, .0148, .001)
    govde = S.cut(S.union(govde, D, k=.005), S.cyl(X(P1, 0), X(P1, .08), .0118), S.cyl(X(P5, 0), X(P5, .05), .0042), goz5, LASTIK, k=.0012)
    a.add(kati(govde.mirror(), .0015, half=True), 'paint'); a.add(kati(ayak, .0013), 'paint'); kulak_yuzu(a, o, KAL)
    yak = lambda c: c[0] > 0; dik(a, [(SS, D, {'r': .0024, 'ayna': 1, 'keep': yak}), (CS, D, {'r': .0024, 'ayna': 1, 'keep': yak}), (SS, S.slab(kem_yuz, -.0360, .0360, .001), {'r': .0024, 'ayna': 1, 'keep': lambda c: c[0] > .0300 and np.hypot(*(c - ax)[1:]) > o.Rr + .012})])
    F.pivot_cap(a, P1, .0388, .0142, 'ano'); zincir_koruma(a, CSR, .34, .84, -200, -40, .0150); kablo_agzi(a, *AGIZ, one=False, egim=20)
    for e in (1, -1): a.add(M.bolt(X(P5, e * .0202), (e, 0, 0), .0082, h=.0028, kind='dome', seg=18), 'ano', 3)
    a.add(M.rod(X(P5, -.0205), X(P5, .0205), .0041, seg=14), 'steel', 1)
    # Parlak kızak: levhanın penceresine gömülü, iki cıvatalı; arkasında zincir gergi vidası
    levha = kizak.buffer(-.0006).intersection(shapely.box(-9, ax[2] - .0245, 9, 9)).difference(F.disc2(ax, .0061)); civata = [dr(0, .0148), dr(0, -.0168)]
    for e in (1, -1):
        a.add(M.plate(levha.difference(shapely.unary_union([F.disc2(c, .0026) for c in civata])), *sorted((e * .0677, e * .0782)), .0010), 'ano'); c = X(ax, e * .0782)
        for p in civata: a.add(M.bolt(X(p, e * .0780), (e, 0, 0), .0042, h=.0016, kind='dome', seg=14), 'steel', 2)
        a.add(M.lathe([(.0112, -.0002), (.0112, .0020), (.0102, .0032), (.0052, .0032), (.0046, -.0010), (0, -.0010)], c, (e, 0, 0), 30), 'ano'); a.add(M.rod(dr(0, -.021, e * .0729), dr(0, -.0355, e * .0729), .0022, seg=10), 'steel', 1); a.add(M.bolt(dr(0, -.0350, e * .0729), (0, 0, -1), .0040, kind='cap', seg=12), 'steel', 1)
    a.add(M.rod(X(ax, -.0800), X(ax, .0800), .0060, seg=18), 'steel'); return a


kem_yuz = shapely.Polygon([p[1:] for p in (a_(-140, 196), a_(-98, 204), a_(-76, 190), a_(-62, 150), a_(-72, 138), a_(-94, 178))])
CSR = Kesit([X(p, -p[0]) for p in ([*CS.C[::12], CS.C[-1]])], KC, k=KK, n=220, flat=False); AGIZ = (CS, .60, -74)  # arka fren hortumu alt kolun üstünden çıkar
PARTS = {'frame': frame, 'arm': arm}; BAKE = {'scale': 1.15}
_a = agiz_yeri(*AGIZ, one=False, egim=20)[0]
META = {'ports': {'rear': [F.vec(HORT[0]), F.vec(M.unit(HORT[0] - HORT[1]))]}, 'exit': {'rear': ['arm', F.vec(_a[0]), F.vec(_a[1])]}, 'caliper': KAL, 'caliperBone': 'arm',
    'post': {'r': .0136, 'top': F.vec(st(SU)), 'dir': F.vec(DIR)}, 'shock': {'body': 'P6', 'pig': 1}}
LOOK = {'paint': ('#17181b', .28, 0, 1), 'paintB': ('#e4602b', .4, 0, 1), 'weld': ('#1c1d20', .45, 0, .6), 'anoC': ('#c8ccd0', .32, .5, 0)}
VIEWS = lambda: F.side_views(o)
