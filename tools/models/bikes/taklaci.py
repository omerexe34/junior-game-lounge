"""DR Dirt Crush: slopestyle kadrosu (26 inç, 100/100 mm). Üst boru, amortisör ve üst kollar aynı eğimde akar: amortisör üst borunun altında saklanır,
üst kollar sele borusunun iki yanından geçip doğrudan onun gözüne gelir, gözü üst borudan sarkan parlak salıncak taşır. Düz yanaklı derin alt boru,
dövme ana mil yuvası, parlak kızaklı yatay dropout."""
import numpy as np
import shapely
from jf import sdf as S, mesh as M, frame as F
from jf.hidro import *  # noqa: F401,F403
from jf.hidro import X, Kesit

ID = 'taklaci'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6; L = o.head; ax = o.axR
dr = lambda y, z, x=0.0: ax + np.array([x, y, z])  # dingile göre nokta
R0, R1, RM = .0276, .0252, (.0264, .0252, .0242)
st = lambda y, z=0.0, x=0.0: b(y, .005 - .25 * y + z, x); DIR = M.unit(np.array([0, 1, -.25]))  # sele borusunun ekseni
U = M.unit(P6 - P5); V = np.array([0, U[2], -U[1]])  # amortisörün doğrultusu ve ona dik yukarı yön
tz = lambda z: P4 + U * ((o.bb[2] + z - P4[2]) / U[2])  # üst borunun ekseni: P4'ten geçer, amortisöre koşuttur
_k = np.linalg.solve(np.array([[o.up[1], -U[1]], [o.up[2], -U[2]]]), (P4 - h(0))[1:])[0]  # üst boru ekseninin kafa borusunu kestiği yer
SU = .3155  # sele borusunun ağzı

# ================================================================ borular
TT = Kesit([h(_k, .003), tz(.300), tz(.150), tz(.020), tz(-.060)],
    [(0, [(0, -23), (12, -23), (19, -18.5), (24, -9), (24, 7), (18, 18), (11, 22.5), (0, 22.5)]),
     (.30, [(0, -20.5), (12.5, -20.5), (18.5, -16.5), (22.5, -8), (22, 6.5), (16.5, 15.5), (10.5, 20), (0, 20)]),
     (.74, [(0, -18.5), (12, -18.5), (16.5, -15), (19, -8), (18.5, 6), (14.5, 14.5), (9.5, 18.5), (0, 18.5)]),
     (1, [(0, -19), (11, -19), (15, -15.5), (17, -8), (17, 6), (13, 15), (8.5, 18.5), (0, 18.5)])], k=[.002, .005, .003, .003, .003, .005, .006], n=110)
# Alt boru: kafadan dik çıkar (dönen taç altından geçer), sonra dümdüz göbeğe iner; yanak iki kırım arasında düz bir levha gibi
_A, _B = h(.0370, -.0760), b(.0010, .0030); _d = lambda q, n=0.0: _A + (_B - _A) * q + _n * n; _n = M.unit(_A - _B); _n = np.array([0, _n[2], -_n[1]]); _n = _n if _n[1] > 0 else -_n
DT = Kesit([h(.0435, .003), h(.0435, -.038), _A, _d(.20, .006), _d(.50, .0165), _d(.80, .0155), _B],
    [(0, [(0, -36), (12, -36), (20, -30), (25, -18), (25, 14), (19, 31), (11, 38), (0, 38)]),
     (.18, [(0, -37), (12, -37), (22, -31), (28.5, -18), (29, 13), (22, 29), (13, 36.5), (0, 36.5)]),
     (.34, [(0, -31), (12, -31), (22, -25), (30, -13.5), (30.5, 10), (23.5, 24), (13.5, 31), (0, 31)]),
     (.52, [(0, -28), (12, -28), (22, -22), (30.5, -11.5), (31.5, 9), (24.5, 21), (14, 28), (0, 28)]),
     (.80, [(0, -27.5), (12, -27.5), (22, -21.5), (30, -11.5), (31, 9), (25, 20.5), (14, 27.5), (0, 27.5)]),
     (1, [(0, -22), (12, -22), (20, -18), (26, -10), (27, 8), (22, 17), (13, 22), (0, 22)])], k=[.002, .006, .0035, .0028, .0028, .0045, .006], n=150)
ST = boru([st(-.004), st(.080), st(.170), st(.250), st(SU)], [(0, .040), (.30, .0325), (.55, .0310), (.80, .0312), (.90, .0322), (1, .0322)],
    [(0, .050), (.30, .0400), (.55, .0375), (.80, .0345), (.90, .0322), (1, .0322)], [(0, 3), (.45, 2.4), (.85, 2), (1, 2)], n=90)
SHELL = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0222, round_=.0014)

# Alt kol: göbeğin üstünden aşar, dişli ile lastik arasından yüksek ve ince geçer, dingile doğru alçalır
KAL = .44; XA, XB = .0690, .0768  # arka kaliper açısı; dropoutun iç ve dış yüzü
_c = lambda w, d: [(0, -d), (w * .50, -d), (w * .94, -d * .68), (w, -d * .08), (w * .86, d * .66), (w * .50, d), (0, d)]
CS = Kesit([X(P1, .0326), b(.0445, .0020, .0334), b(.0385, -.0290, .0374), b(.0270, -.0600, .0398), b(.0165, -.1050, .0432), b(.0108, -.1750, .0515), b(.0090, -.2450, .0625), b(.0095, -.2950, .0708), b(.0100, -.3350, .0730)],
    [(0, _c(5.4, 17)), (.13, _c(5.2, 17)), (.22, _c(5.4, 21)), (.32, _c(5.6, 20.5)), (.52, _c(7.6, 15.5)), (.82, _c(6.2, 13.5)), (1, _c(4.4, 13))], k=[.002, .005, .0035, .003, .004, .005], n=220, flat=False)
LASTIK = S.cyl(X(ax, -.0325), X(ax, .0325), o.Rr + .0062, round_=.019)  # lastiğin payı
SL = np.linalg.norm(P2 - P3); _s = M.unit(P2 - P3); sp = lambda s, x, y=0.0: P3 + _s * s + np.array([x, y, 0])
# Üst kol: amortisörün gözünden sele borusunun yanından düz geçer, sonra lastiğin iki yanına açılıp dropoutun dışına oturur
SS = Kesit([sp(0, .0203), sp(.030, .0203), sp(.058, .0210), sp(.085, .0275), sp(.118, .0385), sp(.165, .0480), sp(.225, .0600), sp(.285, .0715), sp(.330, .0782), sp(.365, .0808), sp(SL, .0808)],
    [(0, _c(3.5, 13.5)), (.12, _c(3.5, 14)), (.25, _c(4.6, 14.5)), (.45, _c(6.2, 13.5)), (.75, _c(5.8, 11.5)), (1, _c(3.9, 10.5))], k=[.002, .005, .0035, .003, .004, .005], n=240, flat=False)


# Kafa arması: ikiye yarılmış yatık D
DHARF = shapely.Polygon([(-5.2, -6.0), (1.2, -6.0), (4.6, -3.6), (6.4, 2.6), (4.4, 6.0), (-2.2, 6.0)]).difference(shapely.Polygon([(-1.4, -3.0), (.6, -3.0), (2.4, -1.6), (3.2, 1.6), (2.2, 3.0), (.2, 3.0)])).difference(shapely.Polygon([(-9, -1.5), (9, .3), (9, 1.4), (-9, -.4)]))


def frame():
    """Ön üçgen: tek katı gövde; amortisör kulakları üst borudan iner, ana mil yuvası alt borunun yanağına gömülür."""
    f = M.Part('frame'); HT, HTs = kafa(o, R0, R1, RM, .015, .012); sd, stt = silu(DT), silu(TT)
    bogaz = shapely.unary_union([sd, stt]).buffer(.028, quad_segs=24).buffer(-.028, quad_segs=24).intersection(shapely.box(-9, h(.03)[2] - .16, 9, 9))
    on = S.union(HTs, DT, TT, S.slab(bogaz, -.0085, .0085, .004), k=.012)
    # alt düğüm: ana mil yuvası ile iki boru arasındaki iri kavisli dövme
    mil = S.cyl(X(P1, -.0256), X(P1, .0256), .0182, round_=.0010); dug = shapely.unary_union([sd, silu(ST), F.disc2(P1, .0180), F.disc2(o.bb, .0200)]).buffer(.026, quad_segs=24).buffer(-.026, quad_segs=24).intersection(shapely.box(-9, -9, b(.170, 0)[1], b(0, .150)[2]))
    # amortisör kulakları: üst borunun yanağından akarak inen iki dövme yanak
    kz = P6[2] - o.bb[2]; kul = shapely.unary_union([stt, F.hull2([(P6, .0108), (tz(kz + .034), .0100), (tz(kz + .006), .0080)])]).buffer(.030, quad_segs=24).buffer(-.030, quad_segs=24).intersection(shapely.box(-9, P6[2] - .062, 9, P6[2] + .092)).intersection(shapely.Polygon([tz(-.2)[1:], tz(.5)[1:], (0, tz(.5)[2]), (0, tz(-.2)[2])]))
    govde = S.union(on, S.union(TT, ST, k=.012), S.union(DT, ST, SHELL, S.slab(dug, -.0118, .0118, .006), mil, k=.012), S.cyl(X(P4, -.0244), X(P4, .0244), .0172, round_=.0010), k=.004)
    govde = S.union(govde, S.slab(kul, .0149, .0202, .0020), S.slab(kul, -.0202, -.0149, .0020), k=.005)
    # alt kolun çalıştığı cep: yanak burada düz frezelenir, kol yüzeye gömülü durur
    yol = [F.hull2([(P1, .0222), (b(.0440, -.004), .0190)]), F.hull2([(P1, .0222), (b(.0560, -.006), .0190)])]; cepler = shapely.unary_union(yol + [shapely.box(o.bb[1] + .0262, o.bb[2] - .060, o.bb[1] + .074, o.bb[2] - .003)])
    cepler = yumusat(cepler, .006, .004); cp = [S.slab(cepler, *sorted((e * .0258, e * .09)), .0014) for e in (1, -1)]
    delik = [S.cyl(X(o.bb, -.06), X(o.bb, .06), .0180), S.cyl(X(P1, -.06), X(P1, .06), .0100), S.cyl(X(P4, -.06), X(P4, .06), .0090), S.cyl(X(P6, -.06), X(P6, .06), .0042), S.cyl(st(SU - .05), st(SU + .04), .0137), S.cyl(h(-.02), h(L + .02), .0185)]
    f.add(kati(S.cut(govde, *cp, *delik, k=.0010), .0018, half=True), 'paint')
    F.headset(f, o, R0, R1, 'ano'); gobek_kapak(f, o, HALF, .0220); F.seat_clamp(f, st(SU - .0135), st(SU + .0015), .0161, 'ano'); kablo_agzi(f, *AGIZ[0]); F.bearing(f, P1, .0255, .0268, .0158); F.bearing(f, P4, .0243, .0252, .0142); rozet(f, o, .0252, DHARF, .058, mat='paintB')
    for e in (1, -1): f.add(M.bolt(X(P6, e * .0201), (e, 0, 0), .0072, h=.0026, kind='dome', seg=18), 'ano', 3)
    f.add(M.rod(X(P6, -.0205), X(P6, .0205), .0041, seg=14), 'steel', 1); return f


def _kol():
    """Dropout: P2 kulağını, kızak yuvasını ve fren ayağını taşıyan dövme levha."""
    dis = yumusat(shapely.unary_union([F.hull2([(dr(0, .058), .0130), (dr(-.0005, -.018), .0168)]), F.hull2([(P2, .0136), (dr(.004, .004), .0160)]), F.hull2([(P2, .0130), (dr(.004, .052), .0110)])]), .014, .003)
    return dis, shapely.box(ax[1] - .0113, ax[2] - .060, ax[1] + .0113, ax[2] + .0225).buffer(-.004).buffer(.004)


def arm():
    """Alt kol: ana mil gözü, göbeğin üstünden aşan yüksek kollar, yoke köprüsü, dropoutlar ve parlak kızaklar; dingili taşır."""
    a = M.Part('arm'); goz = S.cyl(X(P1, .0272), X(P1, .0384), .0186, round_=.0012); dis, kizak = _kol(); D = S.cut(S.slab(dis, XA, XB, .0014), S.slab(kizak, .06, .09), S.cyl(X(P2, .06), X(P2, .09), .0070), k=.0008)
    kopru = S.cut(S.slab(yumusat(shapely.Polygon([b(y, z)[1:] for y, z in ((.0530, -.0300), (.0535, -.0620), (.0070, -.0620), (.0040, -.0330), (.0110, -.0265), (.0400, -.0265))]), .004, .004), -.0400, .0400, .005), LASTIK, k=.004)
    ayak = F.post_mount(o, KAL, [X(P2 + [0, -.006, .006], XA + .003), X(dr(-.004, .052), XA + .003)])
    govde = S.union(S.union(CS, goz, k=.006), kopru, k=.009); govde = S.cut(S.union(govde, D, k=.007), S.cyl(X(P1, 0), X(P1, .08), .0118), LASTIK, k=.0010)
    a.add(kati(govde.mirror(), .0015, half=True), 'paint'); a.add(kati(ayak, .0013), 'paint'); kulak_yuzu(a, o, KAL)
    F.pivot_cap(a, P1, .0382, .0142, 'ano'); zincir_koruma(a, CSR, .30, .86, -200, -40, .0150); kablo_agzi(a, *AGIZ[1], one=False, egim=20)
    # Parlak kızak: levhanın penceresine gömülü, iki cıvatalı; arkasında zincir gergi vidası
    levha = kizak.buffer(-.0006).intersection(shapely.box(-9, ax[2] - .0245, 9, 9)).difference(F.disc2(ax, .0061)); civata = [dr(0, .0148), dr(0, -.0168)]
    for e in (1, -1):
        a.add(M.plate(levha.difference(shapely.unary_union([F.disc2(c, .0026) for c in civata])), *sorted((e * .0677, e * .0782)), .0010), 'alloy'); c = X(ax, e * .0782)
        for q in civata: a.add(M.bolt(X(q, e * .0780), (e, 0, 0), .0042, h=.0016, kind='dome', seg=14), 'steel', 2)
        a.add(M.lathe([(.0112, -.0002), (.0112, .0020), (.0102, .0032), (.0052, .0032), (.0046, -.0010), (0, -.0010)], c, (e, 0, 0), 30), 'ano'); a.add(M.rod(dr(0, -.021, e * .0729), dr(0, -.0355, e * .0729), .0022, seg=10), 'steel', 1); a.add(M.bolt(dr(0, -.0350, e * .0729), (0, 0, -1), .0040, kind='cap', seg=12), 'steel', 1)
    a.add(M.rod(X(ax, -.0800), X(ax, .0800), .0060, seg=18), 'steel'); return a


CSR = Kesit([X(p, -p[0]) for p in ([*CS.C[::12], CS.C[-1]])], [(0, _c(5.4, 17)), (.13, _c(5.2, 17)), (.22, _c(5.4, 21)), (.32, _c(5.6, 20.5)), (.52, _c(7.6, 15.5)), (.82, _c(6.2, 13.5)), (1, _c(4.4, 13))], k=[.002, .005, .0035, .003, .004, .005], n=220, flat=False)


def stay():
    """Üst kol: sele borusunun iki yanından geçen yassı kollar; önde amortisör gözüne, arkada P2 kapağına biter."""
    s = M.Part('stay'); on = S.cyl(X(P3, .0149), X(P3, .0238), .0132, round_=.0010); arka = S.cyl(X(P2, .0774), X(P2, .0850), .0136, round_=.0011)
    g = S.cut(S.union(SS, on, arka, k=.005), S.cyl(X(P3, .0), X(P3, .05), .0050), S.cyl(X(P2, .07), X(P2, .10), .0058), k=.0006); s.add(kati(g.mirror(), .0014, half=True), 'paint')
    F.pivot_cap(s, P2, .0848, .0104, 'ano'); return s


def rock():
    """Salıncak: üst borudan sarkan, amortisörün gözünü taşıyan iki parlak CNC levha."""
    r = M.Part('rock'); d = M.unit(P5 - P4); dis = yumusat(shapely.unary_union([F.disc2(P4, .0202), F.disc2(P5, .0152), F.hull2([(P4, .0160), (P5, .0126)])]), .022)
    cepk = F.hull2([(P4 + d * .0235, .0066), (P5 - d * .0185, .0052)])
    lv = S.cut(S.slab(dis, .0252, .0316, .0013), S.slab(cepk, .0296, .05, .0012), S.cyl(X(P4, 0), X(P4, .05), .0098), S.cyl(X(P5, 0), X(P5, .05), .0050), k=.0006); r.both(kati(lv, .0010), 'alloy')
    F.pivot_cap(r, P4, .0314, .0146, 'ano'); r.add(M.rod(X(P5, -.0318), X(P5, .0318), .0049, seg=14), 'steel', 1)
    for e in (1, -1): r.add(M.bolt(X(P5, e * .0316), (e, 0, 0), .0082, h=.0028, kind='dome', seg=18), 'ano')
    return r


PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock}; SILU = lambda: [TT, DT, ST, CS, SS, F.chain2([(P4, .0202), (P5, .0152)])]
AGIZ = [(DT, .118, -4), (CS, .62, -74)]  # arka fren hortumu: solda alt boruya girer, alt kolun üstünden çıkar
_a = [agiz_yeri(*AGIZ[0])[0], agiz_yeri(*AGIZ[1], one=False, egim=20)[0]]
META = {'ports': {'rear': [F.vec(_a[0][0]), F.vec(_a[0][1])]}, 'exit': {'rear': ['arm', F.vec(_a[1][0]), F.vec(_a[1][1])]}, 'caliper': KAL, 'caliperBone': 'arm',
    'post': {'r': .0136, 'top': F.vec(st(SU)), 'dir': F.vec(DIR)}, 'shock': {'body': 'P6', 'pig': 1}}
LOOK = {'paint': ('#00b2b5', .35, 0, 1), 'paintB': ('#ffffff', .4, 0, 1), 'weld': ('#00b2b5', .5, 0, .6), 'anoC': ('#c8ccd0', .32, .5, 0)}
VIEWS = lambda: F.side_views(o)
