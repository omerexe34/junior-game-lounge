"""Keçi: 26 inç krom-molibden çelik dirt jump kadrosu. İnce yuvarlak borular, çok alçak üst boru, tek borudan bükülmüş kemerli üst maşa,
boğazda delikli çift takviye levhası, lazer kesim yatay dropout ve zincir gergisi, ince TIG dikişleri. Tek vites, tek (arka) fren."""
import numpy as np
import shapely
from jf import sdf as S, mesh as M, frame as F
from jf.frame import X
from bikes.marti import boru, bukum, kati, kafa, dik, hat, hortum, giris, cikis, kilavuz, rozet, yumusat, yarik, silu, gobek_kapak, kulak_yuzu, kur, HALF

ID = 'keci'; o = F.load(ID); b, h = o.b, o.h; L = o.head; ax = o.axR
dr = lambda y, z, x=0.0: ax + np.array([x, y, z])  # dingile göre nokta
R0, R1, RM = .0252, .0240, (.0222, .0216, .0212)
UST = b(.288, .0064 - .3056 * .288); DIR = M.unit(np.array([0, .25, -.0764])); st = lambda y, z=0.0, x=0.0: UST + DIR * ((y - .288) / DIR[1]) + np.array([x, 0, z])

DT = boru(bukum([h(.0315), h(.0150, -.100), b(.006, .010)], .11, 150), [(0, .0400), (.12, .0381), (1, .0381)], n=150)
TT = boru([h(L - .0255), st(.2440)], [(0, .0349), (.7, .0349), (.95, .0310), (1, .0300)], n=90)
ST = boru([st(-.004), st(.2865)], [(0, .0318), (.84, .0318), (.88, .0345), (1, .0345)], n=70)
SHELL = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0205, round_=.0012)

XA, XB = .0675, .0745; XM = .0710  # 7 mm lazer kesim dropout levhası
KAL = 1.26  # kaliper üst maşanın üstünde: yatay dropoutlu çelik kadronun alışıldık yeri
VS = np.array([.5750, .8181])  # dingilden kemere giden doğrultu (y, z)
VC = M.unit(np.array([-.0560, .998]))  # alt maşa doğrultusu
A, B = (lambda r, x=0.0: dr(*(VS * r), x)), (lambda r, x=0.0: dr(*(VC * r), x))
_n = np.array([0, VS[1], -VS[0]])  # kemer düzleminin üst normali
_KEMER = bukum([A(.3590, -.004), A(.3590, .0530), A(.0760, XM)], .0480, 260)
SS = boru(_KEMER, [(0, .0170), (.86, .0162), (.965, .0140), (1, .0100)], n=420, flat=False, up=_n)  # tek boru: sele borusunun arkasında kemer yapar, dropout'a iner
_t = lambda s_: float(np.argmin(np.abs((SS.C - ax) @ np.array([0, *VS]) - s_) + 9 * (SS.C[:, 0] < .03))) / (SS.n - 1)  # dingilden s_ uzaklıktaki yol oranı
_CS = [b(-.0010, -.004, .0245), b(.0002, -.028, .0332), b(.0014, -.0475, .0392), b(.0022, -.0585, .0412), b(.0028, -.0665, .0437), b(.0042, -.086, .0470),
    b(.0065, -.125, .0485), b(.0095, -.180, .0494), b(.0125, -.235, .0560), dr(-.0062, .112, .0668), dr(-.0044, .078, XM)]
_CK = ([(0, .0222), (.08, .0170), (.145, .0108), (.19, .0110), (.33, .0188), (.60, .0205), (.92, .0180), (.97, .0150), (1, .0105)],
    [(0, .0222), (.08, .0262), (.17, .0290), (.33, .0240), (.60, .0215), (.92, .0190), (.97, .0165), (1, .0120)], [(0, 2.0), (.17, 2.6), (.4, 2.0), (1, 2.0)])
CS = boru(_CS, *_CK, n=320, flat=False)


def bogaz():
    """Boğaz takviyesi (y, z): borular arasını dolduran, arkası içbükey, delikleri kafa borusuna doğru küçülen levha."""
    sd, stt = silu(DT, .0, .6), silu(TT, .0, .6)
    q = shapely.unary_union([sd, stt]).buffer(.0140, quad_segs=24).buffer(-.0140, quad_segs=24)
    a = q.difference(sd.union(stt)); a = max(a.geoms, key=lambda g: g.area) if hasattr(a, 'geoms') else a
    lev = a.buffer(.0125).intersection(q).intersection(shapely.Polygon([h(-.02, -.010)[1:], h(L + .02, -.010)[1:], h(L + .02, -.4)[1:], h(-.02, -.4)[1:]])); hol = []
    for f_, r in ((-.0375, .0040), (-.0535, .0045), (-.0705, .0050), (-.0890, .0055), (-.1085, .0062)):  # delik ekseni: iki borunun ortası
        s_ = np.array([h(d, f_)[1:] for d in np.linspace(.0, L, 120)])
        ic = shapely.contains(a.buffer(.0003), shapely.points(s_))
        hol += [shapely.Point(s_[ic].mean(0)).buffer(r, quad_segs=10)] if ic.any() else []
    return lev.buffer(-.0008).buffer(.0008), hol


def govde(f):
    """Boyalı ana gövde: bütün borular tek katı; çelik kaynağın küçük köşe dolgusu."""
    HT, HTs = kafa(o, R0, R1, RM, .0125, .0115, .003); on = S.union(HTs, DT, TT, k=.0025); orta = S.union(S.union(TT, ST, k=.0025), S.union(DT, ST, SHELL, k=.003))
    sap = S.cyl(st(.2438), A(.3590), .0112, .0090); kopru = S.cyl(b(.0008, -.0330, -.034), b(.0008, -.0330, .034), .0065)
    g = S.union(on, orta, S.union(S.union(sap, SS, k=.0035), ST, k=.003), S.union(CS, SHELL, k=.003), S.union(CS, kopru, k=.0025))
    delik = [S.cyl(X(o.bb, -.06), X(o.bb, .06), .0172), S.cyl(st(.24), st(.31), .0138), S.cyl(h(-.02), h(L + .02), .0180)]
    f.add(kati(S.cut(g, *delik, k=.0006), .0017, half=True), 'paint')


def dropout(sol=False):
    """Yatay dropout levhası (y, z): arkaya açılan yarık, maşa dilleri, hafifletme deliği; solda fren kulağının oturduğu çıkıntı."""
    dis = [F.hull2([(dr(0, -.010), .0168), (dr(0, .016), .0186)]), shapely.box(ax[1] - .0162, ax[2] - .0310, ax[1] + .0162,
        ax[2] - .006).buffer(-.004).buffer(.004), F.chain2([(dr(.004, .018), .0148), (A(.056), .0100), (A(.106), .0062)]),
        F.chain2([(dr(-.002, .018), .0150), (B(.056), .0100), (B(.108), .0066)]), F.hull2([(A(.047), .006), (B(.047), .006), (dr(0, .02), .012)])]
    dis = yumusat(shapely.unary_union(dis + ([F.hull2([(dr(.008, .006), .0130), (dr(.0315, .0060), .0080)])] if sol else [])), .0105, .0022)
    return dis.difference(F.hull2([(dr(0, .0120), .0053), (dr(0, -.06), .0053)])).difference(F.disc2(dr(.0095, .0365), .0046))


def kulak():
    """Fren kulağı levhası: iki silindirik kulağı üst maşaya ve dropout'a bağlar."""
    u, t = np.array([0, np.sin(KAL), np.cos(KAL)]), np.array([0, np.cos(KAL), -np.sin(KAL)])
    c = [ax + u * .0815 + t * .037 * e for e in (1, -1)]; ic = [q - u * .0135 for q in c]
    alt, on = dr(.0310, .0060), A(.0560)  # dropout çıkıntısı ve üst maşa üstündeki dayanak
    dis = shapely.unary_union([F.hull2([(ic[0], .0068), (ic[1], .0068)]), F.hull2([(ic[0], .0068), (alt, .0082)]), F.hull2([(ic[1], .0068), (on, .0078)]),
        F.hull2([(alt, .0080), (on, .0076)])])
    dis = yumusat(dis.buffer(.0001), .0070, .0010)
    bos = shapely.Polygon([q[1:] for q in (ic[0], ic[1], on, alt)]).buffer(-.0094).difference(F.hull2([(c[1], .0102),
        (c[1] - u * .022, .0102)])).buffer(-.0028, quad_segs=10).buffer(.0028, quad_segs=10)
    return dis.difference(bos), c, u


def uclar(f):
    """Lazer kesim dropoutlar, solda fren kulakları, iki yanda zincir gergisi ve somunlu mil."""
    f.add(M.plate(dropout(True), XA, XB, .0006, res=.0018), 'paint')
    f.add(M.mirror(M.plate(dropout(), XA, XB, .0006, res=.0018)), 'paint'); dis, c, u = kulak()
    xk = F.rotor_x(o.hub) + F.POST_X
    f.add(kati(S.union(S.slab(dis, .0604, .0676, .0010), *[S.cyl(X(q, xk) - u * .0170, X(q, xk), .0078, round_=.0008) for q in c], k=.0025), .0010), 'paint')
    kulak_yuzu(f, o, KAL)
    goz = shapely.unary_union([F.disc2(ax, .0118), F.hull2([(ax, .0070), (dr(0, -.0190), .0058)])]).difference(F.disc2(ax, .0051))
    kafa_ = shapely.box(ax[1] - .0135, ax[2] - .0385, ax[1] + .0135, ax[2] - .0315).buffer(-.0015).buffer(.0015)
    for e in (1, -1):
        # göz + dropout'un arkasına yaslanan takoz
        s = lambda m: m if e > 0 else M.mirror(m); f.add(s(M.plate(goz, XB + .0004, XB + .0036, .0005)), 'anoC')
        f.add(s(M.plate(kafa_, XA + .0004, XB + .0062, .0009)), 'anoC')
        v = lambda z, x=XB + .0022: X(dr(0, z), e * x)
        f.add(M.rod(v(-.017), v(-.0475), .0022, seg=12, chamfer=.0005), 'steel')
        f.add(M.hexa(v(-.0385), (0, 0, -1), .0046, .0040), 'steel', 1)
        f.add(M.ring(v(-.0380), v(-.0387), .0052, .0022, 20, .0002), 'steel', 2)
        f.add(M.ring(X(ax, e * (XB + .0036)), X(ax, e * (XB + .0054)), .0098, .0050, 32, .0003), 'steel')
        f.add(M.hexa(X(ax, e * (XB + .0054)), (e, 0, 0), .0096, .0078), 'steel')
        f.add(M.rod(X(ax, e * XA * .98), X(ax, e * (XB + .0162)), .0049, seg=20), 'steel')


def dikisler(f):
    """İnce çelik TIG dikişleri."""
    HT, _ = kafa(o, R0, R1, RM, .0125, .0115, .003); sap = S.cyl(st(.2438), A(.3590), .0112, .0090)
    D = S.slab(dropout(), XA, XB, .0006); lev, _ = bogaz(); LV = S.slab(lev, .0128, .0158, .0004)
    K = S.slab(kulak()[0], .0604, .0676, .0010); arka = lambda c: c[2] < o.bb[2] + .003
    dik(f, [(HT, DT, dict(lod=1)), (HT, TT, dict(lod=1)), (ST, TT, dict(lod=1)), (SHELL, DT, dict(keep=lambda c: c[2] > o.bb[2] - .003)),
        (SHELL, ST, dict(keep=arka)), (SHELL, CS, dict(ayna=1)), (HT, LV, dict(ayna=1, r=.0015, minlen=.01, keep=lambda c: c[0] > .0145)),
        (ST, sap, dict(r=.0019)), (SS, sap, dict(r=.0018, minlen=.012)), (SS, D, dict(ayna=1, r=.0018)), (CS, D, dict(ayna=1, r=.0018)),
        (DT, LV, dict(ayna=1, r=.0015, keep=lambda c: c[0] > .0145)), (TT, LV, dict(ayna=1, r=.0015, keep=lambda c: c[0] > .0145)),
        (SS, K, dict(r=.0017, keep=lambda c: c[0] < .0685))], r=.0021, pitch=.0023)


_daire = lambda P: F.chain2([(np.array([0, *p[:2]]), p[2]) for p in P], 6)
# geriye kıvrık boynuzlu keçi başı
KECI = shapely.unary_union([shapely.Polygon([(-2.9, 2.0), (2.9, 2.0), (2.3, -2.2), (1.3, -5.6), (0, -6.6), (-1.3, -5.6), (-2.3, -2.2)]),
    shapely.Polygon([(-1.1, -6.2), (1.1, -6.2), (0, -10.4)])] + [g for e in (1, -1)
    for g in (_daire([(e * 1.5, 2.0, 1.25), (e * 2.3, 5.2, 1.1), (e * 4.2, 7.7, .95), (e * 6.6, 8.3, .8), (e * 8.3, 7.0, .6)]),
    _daire([(e * 2.6, 1.2, .9), (e * 4.6, .2, .85), (e * 6.2, -1.3, .45)]))])
_i0, _i1 = [int(np.argmax(((_KEMER - ax) @ np.array([0, *VS]) < q) & (_KEMER[:, 0] > .045))) for q in (.236, .150)]
# önde takviye levhasının dışından, arkada kemerin üstünden
FREN = S.curve([TT.surf(.050, np.radians(2), .0070)] + hat(TT, [(.095, -4), (.20, -2), (.29, 26), (.40, 50), (.80, 54), (.90, 38), (.955, 14)], .0027)
    + [st(.2500, -.004, .0196), A(.3470, .0318) + _n * .0118, A(.3160, .0444) + _n * .0113, A(.2760, .0530) + _n * .0110]
    + list(_KEMER[_i0:_i1:12] + _n * .0110), 130)


def donanim(f):
    """Yatak kapakları, orta göbek, kelepçe, boğaz levhaları, arka fren hortumu ve arma."""
    F.headset(f, o, R0, R1, 'ano'); gobek_kapak(f, o, HALF, .0208); F.seat_clamp(f, st(.2705), st(.2840), .0173)
    yarik(f, ST, .845, .91); f.add(M.ring(st(.2838), st(.2892), .01745, .0137, 48, .0006), 'paint')
    lev, hol = bogaz(); f.both(M.plate(lev.difference(shapely.unary_union(hol)), .0128, .0158, .0005, res=.0018), 'paint')
    hortum(f, FREN, .0025); rozet(f, o, .0214, KECI, .058)
    for T, t, a in ((TT, .165, -3), (TT, .47, 51), (TT, .79, 54), (SS, _t(.240), 0), (SS, _t(.174), 0)): kilavuz(f, T, t, a, .0025, mat='paint', civata=False)


BORULAR = [kafa(o, R0, R1, RM)[0], DT, TT, ST, SHELL, SS.mirror(), CS.mirror()]
SECTIONS = {'govde': govde, 'uclar': uclar, 'dikisler': dikisler, 'donanim': donanim}


def frame(): return kur(SECTIONS, BORULAR, HAFIF)


PARTS = {'frame': frame}; HAFIF, BAKE = 0.82, {'scale': 0.69}  # vitrin ön sadeleştirmesi, bütün düzeylerin hata ölçeği
META = {'ports': {'rear': giris(FREN)}, 'exit': {'rear': cikis(FREN)}, 'caliper': KAL, 'caliperBone': 'frame',
    'post': {'r': .0136, 'top': F.vec(st(.288)), 'dir': F.vec(DIR)}}
LOOK = {'paint': ('#e8e2d2', .4, 0, 1), 'paintB': ('#d9532c', .4, 0, 1), 'weld': ('#e8e2d2', .5, 0, .6), 'anoC': ('#d9532c', .32, .85, 0)}
VIEWS = lambda: F.side_views(o)
