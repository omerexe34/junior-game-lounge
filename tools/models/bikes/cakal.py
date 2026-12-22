"""Çakal: 24 inç çelik street/dirt kadrosu. Kısa ve kalın: önde sırt sırta kaynaklı üst ve alt boru, uzun görünen kafa borusu, kesimli kalın takviye levhaları,
borudan çıkma sele kelepçesi, zincir dişlisiyle lastik arasında bükümlü levha yoke, içi pencereli hassas döküm dropout. Tek vites, tek (arka) fren."""
import numpy as np
import shapely
from jf import sdf as S, mesh as M, frame as F
from jf.frame import X
from bikes.marti import boru, bukum, kati, kaynak, kafa, dik, hat, hortum, giris, cikis, kilavuz, rozet, yumusat, silu, gobek_kapak, kulak_yuzu, kur, HALF

ID = 'cakal'; o = F.load(ID); b, h = o.b, o.h; L = o.head; ax = o.axR
dr = lambda y, z, x=0.0: ax + np.array([x, y, z])  # dingile göre nokta
R0, R1, RM = .0246, .0240, (.0222, .0215, .0213)
UST = b(.252, .0078 - .31535 * .252); DIR = M.unit(np.array([0, .215, -.0678])); st = lambda y, z=0.0, x=0.0: UST + DIR * ((y - .252) / DIR[1]) + np.array([x, 0, z])

DT = boru(bukum([h(.0320), h(.0152, -.0985), b(.006, .010)], .085, 150), [(0, .0385), (.25, .0400), (.7, .0430), (1, .0480)],
    [(0, .0385), (.25, .0400), (.7, .0385), (1, .0350)], [(0, 2.0), (.3, 2.1), (1, 2.5)], n=150)
TT = boru([h(.0675), st(.2000)], [(0, .0349), (.7, .0349), (.95, .0318), (1, .0305)], n=90)
ST = boru([st(-.004), st(.2500)], .0318, n=60)
SHELL = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0208, round_=.0012)

XA, XB = .0675, .0752  # döküm dropout gövdesi: iç yüz göbek ucu, dış yüz
KAL = .43
U_, D_ = np.array([.0780, .0300]), np.array([-.0072, .1180])  # üst ve alt maşa yuvası (dingile göre y, z)
_p0, _p1 = np.array([.2120, .0078 - .31535 * .2120]), ax[1:] - o.bb[1:] + U_; _d = M.unit(_p1 - _p0); _len = np.linalg.norm(_p1 - _p0)
_ss = lambda s, x: b(*(_p0 + _d * s), x)
SS = boru([_ss(-.003, .0130), _ss(.018, .0178), _ss(.040, .0290), _ss(.055, .0378), _ss(.071, .0452), _ss(.088, .0482), _ss(.150, .0528), _ss(.235, .0650),
    _ss(_len - .006, .0716)], [(0, .0170), (.3, .0170), (1, .0150)], [(0, .0190), (.3, .0205), (1, .0180)], [(0, 2.2), (.3, 2.8), (1, 2.8)], n=320,
    flat=False)
_yx = F.lerp_z([(-.300, .0485), (-.105, .0483), (-.085, .0470), (-.066, .0444), (-.052, .0413), (-.036, .0346), (-.020, .0285), (.02, .0270)])  # yoke levhasının bükümü
CS = boru([b(.0030, -.0925, .0478), b(.0034, -.125, .0489), b(.0034, -.165, .0493), b(.0034, -.192, .0512), b(.0032, -.222, .0628), b(.0028, -.2480, .0716)],
    [(0, .0200), (.5, .0205), (1, .0170)], [(0, .0270), (.4, .0230), (1, .0195)], [(0, 2.6), (.5, 2.2), (1, 2.4)], n=280, flat=False)


def govde(f):
    """Boyalı ana gövde: borular tek katı."""
    HT, HTs = kafa(o, R0, R1, RM, .0110, .0110, .003); on = S.union(HTs, DT, TT, k=.0025)
    orta = S.union(S.union(TT, ST, k=.0025), S.union(DT, ST, SHELL, k=.003))
    g = S.union(on, orta, S.union(SS, ST, k=.0025), CS)
    delik = [S.cyl(X(o.bb, -.06), X(o.bb, .06), .0174), S.cyl(st(.21), st(.28), .0129), S.cyl(h(-.02), h(L + .02), .0180)]
    f.add(kati(S.cut(g, *delik, k=.0006), .0017, half=True), 'paint')


def yoke():
    """Zincir dişlisiyle lastik arasından geçen bükümlü 7.4 mm levha (sol yan)."""
    dis = yumusat(shapely.unary_union([F.hull2([(b(-.0010, -.006), .0185), (b(.0005, -.046), .0195), (b(.0025, -.088), .0150)]),
        F.hull2([(b(.0025, -.088), .0150), (b(.0030, -.104), .0095)])]), .01, .001)
    goz = F.hull2([(b(.0005, -.0480), .0098), (b(.0024, -.0790), .0072)])
    return F.warp_x(S.slab(dis.difference(goz), -.0037, .0037, .0012), lambda y, z: _yx(z - o.bb[2]), pad=.06)


def kelepce(f):
    """Borudan çıkma sele kelepçesi: kalın yaka, arkada iki kulak, boydan yarık ve enine cıvata. Yoke levhaları da burada."""
    w = DIR; g = M.unit(np.cross([1.0, 0, 0], w)); g = -g if g[2] > 0 else g
    R = np.array([[1.0, 0, 0], w, np.cross([1.0, 0, 0], w)]); a, u = st(.2270), st(.2520); q = st(.2425) + g * .0225
    yaka = S.union(S.cyl(a, u, .0186, round_=.0012), S.cyl(st(.2215), a + w * .002, .0160, .0186, round_=.0008), k=.0015)
    kulak = S.union(S.cyl(q - [.0105, 0, 0], q + [.0105, 0, 0], .0072, round_=.0014), S.box(st(.2395) + g * .0150, (.0105, .0088, .0070), R, .0016), k=.0025)
    kes = [S.cyl(st(.20), st(.27), .0129), S.box(st(.2450) + g * .0200, (.0010, .0200, .0140), R), S.cyl(st(.2262) + g * .010, st(.2262) + g * .030, .0026)]
    f.add(kati(S.cut(S.union(yaka, kulak, k=.003), *kes, k=.0007), .0009, half=True), 'paint')
    f.add(M.bolt(q + [.0100, 0, 0], (1, 0, 0), .0050, h=.0046, kind='cap', seg=20), 'steel', 1)
    f.add(M.rod(q - [.0112, 0, 0], q - [.0098, 0, 0], .0054, seg=20), 'steel', 1)
    f.add(M.rod(q - [.0098, 0, 0], q + [.0098, 0, 0], .0026, seg=10), 'steel', 2)
    m = kati(S.cut(yoke(), S.cyl(X(o.bb, -.06), X(o.bb, .06), .0174), k=.0005), .0011); f.both(m, 'paint')
    kop = S.cyl(b(.0008, -.0335, -.036), b(.0008, -.0335, .036), .0060); f.add(kati(kop, .0015), 'paint', 1)


def _dropout(sol):
    """Hassas döküm dropout: kapalı yarık halkası, iki kol, ağ içinde pencere, maşa yuvaları, arkadan gergi vidası göbeği; solda fren kulakları."""
    P = lambda y, z: dr(y, z); halka = F.hull2([(P(0, -.0130), .0195), (P(0, .0065), .0195)]); u1, d1 = P(*U_), P(*D_)
    alt = F.chain2([(P(-.002, .010), .0165), (P(-.0055, .058), .0110), (d1, .0098)])
    ust = F.chain2([(P(.006, .005), .0155), (P(.044, .0185), .0110), (u1, .0098)])
    ag = F.hull2([(P(.0440, .0185), .0070), (P(-.0055, .0560), .0070), (P(0, .004), .012)])
    dis = yumusat(shapely.unary_union([halka, alt, ust, ag]), .012, .001)
    pen = shapely.Polygon([P(.0365, .0215)[1:], P(-.0010, .0510)[1:], P(.0020, .0290)[1:], P(.0140, .0180)[1:]]).buffer(-.0010).buffer(-.0030).buffer(.0040,
        quad_segs=10)
    kay = lambda y, z: np.interp(np.hypot(y - ax[1], z - ax[2]), [.024, .060], [0, .0016]); g = S.slab(dis, XA, XB, .0018)
    # dökümün ağırlık cepleri
    oyuk = [S.slab(F.chain2([(P(.0330, .0152), .0052), (P(.066, .0260), .0044)]), XB - .0022, .09, .0008),
        S.slab(F.chain2([(P(-.0046, .0455), .0050), (P(-.0062, .098), .0044)]), XB - .0022, .09, .0008)]
    g = F.warp_x(S.cut(g, *oyuk, k=.0016), kay, pad=.004); yuv = []
    for T, t0 in ((SS, .915), (CS, .900)):
        c, t = T.at(t0)[:2]
        yuv.append(S.inter(T.grow(.0021), S.S(lambda p, c=c, t=t: -((p - c) @ t), T.lo - .01, T.hi + .01), k=.0010))
    g = S.union(g, *yuv, k=.0060); yuz = S.slab(F.hull2([(P(0, -.0122), .0142), (P(0, .0060), .0142)]), XA, XB + .0012, .0006)
    vida = S.cyl(P(0, -.024) + [.0722, 0, 0], P(0, -.0385) + [.0722, 0, 0], .0056, round_=.0010)
    g = S.union(g, yuz, vida, k=.0022)
    if sol:
        u, t = np.array([0, np.sin(KAL), np.cos(KAL)]), np.array([0, np.cos(KAL), -np.sin(KAL)])
        g = S.union(g, F.post_mount(o, KAL, [P(.0440, .0230) + [.0660, 0, 0], P(-.0060, .0640) + [.0662, 0, 0]]), k=.0045)
    return S.cut(g, S.slab(pen, .05, .10), S.slab(F.hull2([(P(0, -.0128), .0064), (P(0, .0068), .0064)]), .05, .10), k=.0010)


def uclar(f):
    """Döküm dropoutlar, iri başlı mil cıvataları, gergi vidaları, fren kulağı yüzleri."""
    f.add(kati(_dropout(True), .0011), 'paint'); f.add(M.mirror(kati(_dropout(False), .0011)), 'paint')
    kulak_yuzu(f, o, KAL)
    for e in (1, -1):
        x = XB + .0012; f.add(M.ring(X(ax, e * x), X(ax, e * (x + .0018)), .0128, .0052, 36, .0005), 'alloy')
        f.add(M.bolt(X(ax, e * (x + .0018)), (e, 0, 0), .0098, h=.0056, hexr=.0042, kind='dome', seg=28), 'ano')
        f.add(M.rod(X(ax, e * .0640), X(ax, e * x), .0060, seg=20), 'steel')
        v = X(dr(0, -.0385), e * .0722); f.add(M.hexa(v, (0, 0, -1), .0050, .0032), 'steel', 1)
        f.add(M.bolt(v - [0, 0, .0032], (0, 0, -1), .0036, h=.0042, kind='cap', seg=16), 'steel', 1)
        f.add(M.rod(X(dr(0, -.0070), e * .0722), X(dr(0, -.0300), e * .0722), .0024, seg=10), 'steel', 2)


def takviye():
    """Levha takviyelerin (y, z) çizimi: üst boruyla kafa borusu arasında yüzgeç, iki borunun ayrıldığı çatalda kesimli büyük levha. -> [(dolu levha, pencereler)]"""
    sd, stt = silu(DT, .0, .75), silu(TT, .0, .75)
    q = shapely.unary_union([sd, stt]).buffer(.0200, quad_segs=24).buffer(-.0200, quad_segs=24)
    a = q.difference(sd.union(stt)); a = max(a.geoms, key=lambda g: g.area) if hasattr(a, 'geoms') else a
    a = a.intersection(shapely.Polygon([h(-.05, -.080)[1:], h(L, -.080)[1:], h(L, -.4)[1:], h(-.05, -.4)[1:]]))
    buyuk = a.buffer(.0085).intersection(q).buffer(-.0010).buffer(.0010); c = np.array(a.exterior.coords)
    i = c[:, 1].argmin(); e = (TT.T[60] + DT.T[90])[1:]; e /= np.linalg.norm(e); n_ = np.array([-e[1], e[0]])
    ic = a.buffer(-.0052).difference(shapely.LineString([c[i], c[i]]).buffer(1e-4))
    m = np.array(ic.centroid.coords[0]) if not ic.is_empty else c.mean(0)
    ic = a.buffer(-.0052).difference(shapely.LineString([m - e * .004 - n_ * .03 - e * .012, m - e * .004 + n_ * .03 + e * .012]).buffer(.0028))
    pen = [g for g in (ic.buffer(-.0024, quad_segs=10).buffer(.0024, quad_segs=10).geoms if hasattr(ic, 'geoms') else [ic]) if g.area > 2e-5]
    k = h(.0820, -.0215)[1:]; p0, p2 = h(.0985, -.0215)[1:], TT.surf(.240, -np.pi / 2)[1:]; p1 = (p0 + p2) * .40 + k * .20
    bez = [(1 - w) ** 2 * p0 + 2 * w * (1 - w) * p1 + w * w * p2 for w in np.linspace(0, 1, 16)]
    yuz = shapely.Polygon([h(.0985, -.0120)[1:], *bez, TT.at(.240)[0][1:] * .4 + TT.surf(.240, -np.pi / 2)[1:] * .6, TT.at(.03)[0][1:],
        h(.075, -.0120)[1:]]).buffer(0)
    return [(yuz, [F.disc2(h(.0850, -.0345), .0038), F.disc2(h(.0800, -.0485), .0030)]), (buyuk, pen)]


def dikisler(f):
    """Çelik TIG dikişleri: borular, takviye levhaları, yoke ve döküm yuvaların ağzı."""
    HT, _ = kafa(o, R0, R1, RM, .0110, .0110, .003); T = [S.slab(q, -.0030, .0030, .0004) for q, _ in takviye()]
    arka = lambda c: c[2] < o.bb[2] + .003; sol = lambda c: c[0] > .0015
    dik(f, [(HT, DT, dict(lod=1)), (HT, TT, dict(lod=1)), (ST, TT, dict(lod=1)), (SHELL, DT, dict(keep=lambda c: c[2] > o.bb[2] - .003)),
        (SHELL, ST, dict(keep=arka)), (ST, SS, dict(ayna=1)), (TT, T[0], dict(r=.0018, keep=sol, ayna=1)),
        (HT, T[0], dict(r=.0018, keep=sol, ayna=1, minlen=.012)), (TT, T[1], dict(r=.0018, keep=sol, ayna=1)), (DT, T[1], dict(r=.0018, keep=sol, ayna=1)),
        (CS, yoke(), dict(r=.0019, ayna=1)), (SHELL, yoke(), dict(r=.0020, ayna=1, keep=lambda c: c[0] < .0350))], r=.0022, pitch=.0024)
    for tb, t0 in ((SS, .908), (CS, .888)):
        c, t, x, y, *_ = tb.at(t0)
        w = kaynak(tb, S.box(c + t * .05, (.05, .05, .05), np.array([x, y, t])), r=.0019, pitch=.0024); f.add(w, 'weld', 2)
        f.add(M.mirror(w), 'weld', 2)


# sivri kulaklı çakal başı
CAKAL = shapely.unary_union([shapely.Polygon([(e * 1.4, 2.6), (e * 5.0, 10.6), (e * 7.3, 2.6), (e * 6.3, -.8), (e * 3.3, -4.6), (e * 1.5, -9.6), (0, -10.6),
    (0, 1.6)]) for e in (1, -1)]).buffer(.05).difference(shapely.unary_union([shapely.Polygon([(e * 1.5, -1.6), (e * 4.7, .6), (e * 4.0, -1.6)])
    for e in (1, -1)] + [shapely.Polygon([(e * 3.1, 3.6), (e * 4.9, 7.8), (e * 5.7, 3.4)]) for e in (1, -1)]))
FREN = S.curve([TT.surf(.050, np.radians(-4), .0070)] + hat(TT, [(.105, -10), (.26, -8), (.40, 26), (.52, 46), (.80, 54), (.90, 50), (.95, 36)], .0027)
    + [st(.1875, .0010, .0190), st(.1850, -.0150, .0215)] + hat(SS, [(.125, 66), (.20, 44), (.34, 26), (.50, 22), (.64, 22)], .0027), 130)


def donanim(f):
    """Yatak kapakları, orta göbek, takviye levhaları, arka fren hortumu ve arma."""
    F.headset(f, o, R0, R1, 'ano'); gobek_kapak(f, o, HALF, .0212); hortum(f, FREN, .0025); rozet(f, o, .0216, CAKAL, .056, mat='alloy')
    for q, pen in takviye(): f.add(M.plate(q.difference(shapely.unary_union(pen)), -.0030, .0030, .0007, res=.0018), 'paint')
    for T, t, a in ((TT, .20, -9), (TT, .50, 43), (TT, .79, 54), (SS, .36, 26), (SS, .56, 22)): kilavuz(f, T, t, a, .0025, 1)


BORULAR = [kafa(o, R0, R1, RM)[0], DT, TT, ST, SHELL, SS.mirror(), CS.mirror()]
SECTIONS = {'govde': govde, 'kelepce': kelepce, 'uclar': uclar, 'dikisler': dikisler, 'donanim': donanim}


def frame(): return kur(SECTIONS, BORULAR, HAFIF)


PARTS = {'frame': frame}; HAFIF, BAKE = 0.90, {'scale': 0.71}  # vitrin ön sadeleştirmesi, bütün düzeylerin hata ölçeği
META = {'ports': {'rear': giris(FREN)}, 'exit': {'rear': cikis(FREN)}, 'caliper': KAL, 'caliperBone': 'frame',
    'post': {'r': .0127, 'top': F.vec(st(.252)), 'dir': F.vec(DIR)}}
LOOK = {'paint': ('#e0b21c', .4, 0, 1), 'paintB': ('#17181a', .4, 0, 1), 'weld': ('#e0b21c', .5, 0, .6), 'anoC': ('#17181a', .32, .85, 0)}
VIEWS = lambda: F.side_views(o)
