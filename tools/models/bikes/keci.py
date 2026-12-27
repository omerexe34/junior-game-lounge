"""Ferrum Billy Goat: 26 inç krom-molibden çelik dirt jump kadrosu, krom kaplı. Baştan sona aynı kalınlıkta, düz, ince yuvarlak borular; çok alçak üst boru ve sele, iki ince üst maşa,
boğazda delikli takviye levhası, alt borunun altında sarma takviye, lazer kesim yatay dropout ve zincir gergisi, ince TIG dikişleri. Tek vites."""
import numpy as np
import shapely
from shapely import affinity
from jf import sdf as S, mesh as M, frame as F
from jf.frame import X
from jf.hidro import HALF, boru, bukum, cikis, dik, giris, gobek_kapak, hat, hortum, kabartma, kafa, kati, kilavuz, kulak_yuzu, kur, silu, yarik, yumusat

ID = 'keci'; o = F.load(ID); b, h = o.b, o.h; L = o.head; ax = o.axR
dr = lambda y, z, x=0.0: ax + np.array([x, y, z])  # dingile göre nokta
R0, R1, RM = .0258, .0246, (.0220, .0214, .0210)
DIR = M.unit(np.array([0, .25, -.0764])); st = lambda y, z=0.0, x=0.0: b(0, .0064) + DIR * (y / DIR[1]) + np.array([x, 0, z])  # sele borusu ekseninde, orta göbekten y yukarıda
SU, SJ, SS_Y = .2600, .2170, .2060  # sele borusunun ağzı, üst borunun ve üst maşaların bağlandığı yükseklik

DT = boru([h(.0335), b(.006, .010)], .0400, n=60)
TT = boru([h(L - .0265), st(SJ)], .0340, n=60)
ST = boru([st(-.004), st(SU - .0005)], .0318, n=40)
ARMA = .0560; KALKAN = shapely.Polygon([(-.0099, .0155), (0, .0170), (.0099, .0155), (.0115, .0085), (.0106, -.0054), (.0058, -.0133), (0, -.0174), (-.0058, -.0133), (-.0106, -.0054), (-.0115, .0085)])
SHELL = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0205, round_=.0012)

XA, XB = .0670, .0750; XM = .0710  # 8 mm lazer kesim dropout levhası
KAL = 1.26  # kaliper üst maşanın üstünde: yatay dropoutlu çelik kadronun alışıldık yeri
_j = (st(SS_Y) - ax)[1:]; RJ = np.linalg.norm(_j); VS = _j / RJ  # dingilden üst maşanın ucuna giden doğrultu (y, z)
VC = M.unit(np.array([-.0560, .998]))  # alt maşa doğrultusu
A, B = (lambda r, x=0.0: dr(*(VS * r), x)), (lambda r, x=0.0: dr(*(VC * r), x))
_n = np.array([0, VS[1], -VS[0]])  # üst maşanın üst normali
_SSP = bukum([A(RJ + .012, .0170), A(.2960, .0470), A(.0760, XM)], [.13], 200)  # düz iner, yalnız lastiğin tepesinde sele borusuna doğru kırılır
SS = boru(_SSP, [(0, .0165), (.55, .0165), (.90, .0132), (.968, .0122), (.982, .0106), (.993, .0070), (1, .0024)], n=260, flat=False, up=_n)
_CS = [b(-.0010, -.004, .0245), b(.0002, -.028, .0332), b(.0014, -.0475, .0392), b(.0022, -.0585, .0412), b(.0028, -.0665, .0437), b(.0042, -.086, .0470),
    b(.0065, -.125, .0485), b(.0095, -.180, .0494), b(.0125, -.235, .0560), dr(-.0062, .112, .0668), dr(-.0044, .078, XM)]
_CK = ([(0, .0222), (.08, .0170), (.145, .0108), (.19, .0110), (.33, .0188), (.60, .0205), (.92, .0180), (.97, .0150), (1, .0105)],
    [(0, .0222), (.08, .0262), (.17, .0290), (.33, .0240), (.60, .0215), (.92, .0190), (.97, .0165), (1, .0120)], [(0, 2.0), (.17, 2.6), (.4, 2.0), (1, 2.0)])
CS = boru(_CS, *_CK, n=320, flat=False)


def bogaz():
    """Boğaz takviyesi (y, z): iki borunun arasını dolduran tek levha, arkası içbükey, delikleri kafa borusuna doğru küçülür."""
    sd, stt = silu(DT, .0, .6), silu(TT, .0, .6); q = shapely.unary_union([sd, stt]).buffer(.0185, quad_segs=24).buffer(-.0185, quad_segs=24)
    a = q.difference(sd.union(stt)); a = max(a.geoms, key=lambda g: g.area) if hasattr(a, 'geoms') else a
    lev = a.buffer(.0090).intersection(q).intersection(shapely.Polygon([h(-.02, -.010)[1:], h(L + .02, -.010)[1:], h(L + .02, -.4)[1:], h(-.02, -.4)[1:]])); hol = []
    for f_ in (-.0430, -.0620, -.0840):  # delik ekseni: iki borunun ortası, çapı levhanın o yerdeki enine göre
        s_ = np.array([h(d, f_)[1:] for d in np.linspace(-.03, L, 160)]); ic = shapely.contains(a.buffer(.0003), shapely.points(s_))
        if ic.any(): r = np.linalg.norm(s_[ic][-1] - s_[ic][0]) / 2 - .0052; hol += [shapely.Point(s_[ic].mean(0)).buffer(min(r * .86, .0088), quad_segs=12)] if r > .0025 else []
    return lev.buffer(-.0008).buffer(.0008), [d for d in hol if lev.buffer(-.0030).contains(d)]  # arka kenarı ısıran delik açılmaz


def govde(f):
    """Krom ana gövde: bütün borular tek katı; çelik kaynağın küçük köşe dolgusu."""
    HT, _ = kafa(o, R0, R1, RM, .0140, .0125, .0015); on = S.union(HT, DT, TT, k=.0020); orta = S.union(S.union(TT, ST, k=.0020), S.union(DT, ST, SHELL, k=.0025))
    kopru = S.cyl(b(.0008, -.0330, -.034), b(.0008, -.0330, .034), .0065); ust = S.cyl(A(.3560, -.026), A(.3560, .026), .0056)
    g = S.union(on, orta, S.union(SS, SS.mirror(), ST, k=.0020), S.union(CS, SHELL, k=.003), S.union(CS, kopru, k=.0025), S.union(SS, ust, k=.0015))
    delik = [S.cyl(X(o.bb, -.06), X(o.bb, .06), .0172), S.cyl(st(.21), st(.30), .0138), S.cyl(h(-.02), h(L + .02), .0180)]
    f.add(kati(S.cut(g, *delik, k=.0006), .0016, half=True), 'paint')
    up = h(1) - h(0)  # yatağı taşıyan tornalanmış bilezikler; krom her pürüzü büyütür, o yüzden katıdan değil tornadan çıkar
    for p, e, r, w in ((h(-.0004), 1, R0, .0140), (h(L + .0004), -1, R1, .0125)): f.add(M.lathe([(.0190, 0), (r - .0008, 0), (r, .0008), (r, w - .0030), (r - .0006, w - .0018), (RM[0] - .0006, w)], p, up * e, 56, crease=50), 'paint')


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
    dis = shapely.unary_union([F.hull2([(ic[0], .0056), (ic[1], .0056)]), F.hull2([(ic[0], .0056), (alt, .0064)]), F.hull2([(ic[1], .0056), (on, .0060)])])
    dis = yumusat(dis.buffer(.0001), .0070, .0010)
    bos = shapely.Polygon([q[1:] for q in (ic[0], ic[1], on, alt)]).buffer(-.0068).difference(F.hull2([(c[1], .0102),
        (c[1] - u * .022, .0102)])).buffer(-.0028, quad_segs=10).buffer(.0028, quad_segs=10)
    return dis.difference(bos), c, u


def uclar(f):
    """Lazer kesim dropoutlar, solda fren kulakları, iki yanda zincir gergisi ve somunlu mil."""
    f.add(M.plate(dropout(True), XA, XB, .0006, res=.0018), 'paint')
    f.add(M.mirror(M.plate(dropout(), XA, XB, .0006, res=.0018)), 'paint'); dis, c, u = kulak()
    xk = F.rotor_x(o.hub) + F.POST_X
    f.add(M.plate(dis, .0612, .0670, .0006, res=.0018), 'paint')
    for q in c: f.add(M.rod(X(q, xk) - u * .0190, X(q, xk), .0078, seg=28, chamfer=.0008), 'paint')
    kulak_yuzu(f, o, KAL)
    goz = shapely.unary_union([F.disc2(ax, .0118), F.hull2([(ax, .0070), (dr(0, -.0190), .0058)])]).difference(F.disc2(ax, .0051))
    kafa_ = shapely.box(ax[1] - .0135, ax[2] - .0385, ax[1] + .0135, ax[2] - .0315).buffer(-.0015).buffer(.0015)
    for e in (1, -1):
        # göz + dropout'un arkasına yaslanan takoz
        s = lambda m: m if e > 0 else M.mirror(m); f.add(s(M.plate(goz, XB + .0004, XB + .0036, .0005)), 'ano')
        f.add(s(M.plate(kafa_, XA + .0004, XB + .0062, .0009)), 'ano')
        v = lambda z, x=XB + .0022: X(dr(0, z), e * x)
        f.add(M.rod(v(-.017), v(-.0475), .0022, seg=12, chamfer=.0005), 'steel')
        f.add(M.hexa(v(-.0385), (0, 0, -1), .0046, .0040), 'steel', 1)
        f.add(M.ring(v(-.0380), v(-.0387), .0052, .0022, 20, .0002), 'steel', 2)
        f.add(M.ring(X(ax, e * (XB + .0036)), X(ax, e * (XB + .0054)), .0098, .0050, 32, .0003), 'steel')
        f.add(M.hexa(X(ax, e * (XB + .0054)), (e, 0, 0), .0096, .0078), 'steel')
        f.add(M.rod(X(ax, e * XA * .98), X(ax, e * (XB + .0162)), .0049, seg=20), 'steel')


def dikisler(f):
    """İnce çelik TIG dikişleri."""
    HT, _ = kafa(o, R0, R1, RM, .0140, .0125, .0015); D = S.slab(dropout(), XA, XB, .0006); LV = S.slab(bogaz()[0], -.0030, .0030, .0004)
    K = S.slab(kulak()[0], .0612, .0670, .0008); arka = lambda c: c[2] < o.bb[2] + .003; yan = lambda c: c[0] > .0025
    uc = lambda T: (lambda q: lambda c: yan(c) and c[2] > q)(bogaz()[0].intersection(silu(T, .0, .6).buffer(.0015)).bounds[1] + .0090)  # dikiş levhanın sivri ucuna varmadan biter
    dik(f, [(HT, DT, dict(lod=1)), (HT, TT, dict(lod=1)), (ST, TT, dict(lod=1)), (SHELL, DT, dict(keep=lambda c: c[2] > o.bb[2] - .003)),
        (SHELL, ST, dict(keep=arka)), (SHELL, CS, dict(ayna=1)), (ST, SS, dict(ayna=1, r=.0018, minlen=.012)), (HT, LV, dict(ayna=1, r=.0014, minlen=.01, keep=yan)),
        (SS, D, dict(ayna=1, r=.0018)), (CS, D, dict(ayna=1, r=.0018)), (DT, LV, dict(ayna=1, r=.0014, keep=uc(DT))), (TT, LV, dict(ayna=1, r=.0014, keep=uc(TT))),
        (SS, K, dict(r=.0017, keep=lambda c: c[0] < .0685))], r=.0025, pitch=.0027)


_daire = lambda P: F.chain2([(np.array([0, *p[:2]]), p[2]) for p in P], 6)
# geriye kıvrık boynuzlu keçi başı
KECI = shapely.unary_union([shapely.Polygon([(-2.9, 2.0), (2.9, 2.0), (2.3, -2.2), (1.3, -5.6), (0, -6.6), (-1.3, -5.6), (-2.3, -2.2)]),
    shapely.Polygon([(-1.1, -6.2), (1.1, -6.2), (0, -10.4)])] + [g for e in (1, -1)
    for g in (_daire([(e * 1.5, 2.0, 1.25), (e * 2.3, 5.2, 1.1), (e * 4.2, 7.7, .95), (e * 6.6, 8.3, .8), (e * 8.3, 7.0, .6)]),
    _daire([(e * 2.6, 1.2, .9), (e * 4.6, .2, .85), (e * 6.2, -1.3, .45)]))])
_i0, _i1 = [int(np.argmax((_SSP - ax) @ np.array([0, *VS]) < q)) for q in (.335, .200)]
# üst borunun sol altından, sele borusunun yanından üst maşanın sırtına
FREN = S.curve([TT.surf(.050, np.radians(2), .0070)] + hat(TT, [(.095, -2), (.20, 14), (.40, 30), (.80, 30), (.93, 6)], .0027) + [st(SJ + .004, .004, .0205)]
    + list(_SSP[_i0:_i1:10] + _n * .0104), 130)


def arma(f):
    """Kafa borusu arması: turuncu çerçeve ve keçi başı, siyah zemin."""
    kat = lambda g, z0, z1, mat, on_: f.add(kati(kabartma(o, g, RM[1], z0, z1, ARMA, .0002), .00042), mat, on_)
    kat(KALKAN, -.0010, .0020, 'anoC', 1); kat(KALKAN.buffer(-.0012), .0012, .0022, 'ano', 1); kat(affinity.scale(KECI, .00108, .00108, origin=(0, 0)).buffer(.0002), .0016, .0029, 'anoC', 2)


def donanim(f):
    """Yatak kapakları, orta göbek, kelepçe, takviyeler, arka fren hortumu ve arma."""
    F.headset(f, o, R0, R1, 'ano'); gobek_kapak(f, o, HALF, .0208); F.seat_clamp(f, st(SU - .0135), st(SU + .0005), .0165); f.add(M.ring(st(SU - .002), st(SU + .0028), .0166, .0137, 40, .0006), 'ano')
    lev, hol = bogaz(); f.add(M.plate(lev.difference(shapely.unary_union(hol)), -.0030, .0030, .0007, res=.0018), 'paint')
    _, T, *_ = DT.at(.1); n = np.array([0, T[2], -T[1]]); n = n * np.sign(-n[1]); q = lambda s, d: (DT.C[0] + T * s + n * d)[1:]  # alt borunun karnını saran takviye: yandan verev kesik
    sar = S.cut(S.inter(DT.grow(.0026), S.slab(shapely.Polygon([q(.010, .0010), q(.076, .0010), q(.132, .0170), q(.138, .03), q(.0, .03)]).buffer(-.002).buffer(.002), -.03, .03)), DT.grow(-.0006), k=.0004)
    f.add(kati(sar, .0011), 'paint')
    hortum(f, FREN, .0025); arma(f)
    for T, t, a in ((TT, .20, 14), (TT, .50, 30), (TT, .80, 30)): kilavuz(f, T, t, a, .0025, mat='ano', civata=False)


BORULAR = [kafa(o, R0, R1, RM)[0], DT, TT, ST, SHELL, SS, SS.mirror(), CS.mirror()]
SECTIONS = {'govde': govde, 'uclar': uclar, 'dikisler': dikisler, 'donanim': donanim}


def frame(): return kur(SECTIONS, BORULAR, HAFIF)


PARTS = {'frame': frame}; HAFIF, BAKE = 0.82, {'scale': 0.69}  # vitrin ön sadeleştirmesi, bütün düzeylerin hata ölçeği
META = {'ports': {'rear': giris(FREN)}, 'exit': {'rear': cikis(FREN)}, 'caliper': KAL, 'caliperBone': 'frame',
    'post': {'r': .0136, 'top': F.vec(st(SU + .0028)), 'dir': F.vec(DIR)}}
LOOK = {'paint': ('#dfe3e6', .08, 1, 0), 'paintB': ('#f2560a', .4, 0, 1), 'weld': ('#c8ccd0', .14, 1, 0), 'anoC': ('#1a1b1e', .32, .85, 0)}
VIEWS = lambda: F.side_views(o)
