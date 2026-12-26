"""Ravine Zeno: sert patika hardtaili (alüminyum, 29 teker, 150 mm çatal). Üst boru kafadan sele borusuna cetvelle çizilmiş gibi iner, sırtı düz ve kenarı keskindir;
üst maşalar bir basamak aşağıda aynı eğimi sürdürür. Ön üçgen tek kabartma gövde (jf/kabartma.py), arka üçgen dövme yoke ve hidroform kollar (jf/hidro.py)."""
import numpy as np
import shapely
from jf import hidroform as K, sdf as S, mesh as M, frame as F
from jf.hidro import Kesit, X, HALF, agiz_yeri, gobek_kapak, kablo_agzi, kati, kaynak, kulak_yuzu, kur, rozet, yumusat, zincir_koruma
from jf.hidroform import V, field, poly, hull
from jf.kabartma import Relief as R

ID = 'yoruk'; o = F.load(ID); b, h = o.b, o.h; L = o.head; ax = o.axR; B2 = o.bb[1:]
dr = lambda y, z, x=0.0: ax + V(x, y, z)  # dingile göre nokta
H = lambda d, f=0.0: h(d, f)[1:]; Y = lambda y, z: B2 + V(y, z); p2 = lambda p: (p[1], p[2])
HR0, HR1 = .0287, .0254; DIR = M.unit(V(0, .3480, -.0872)); st = lambda s, z=0.0, x=0.0: o.bb + DIR * s + V(x, 0, z)  # sele borusu ekseninde s metre
STR, SU, SK = .0181, .3680, .3420  # sele borusunun yarıçapı, ağzı, üst boru sırtının ekseni kestiği yer

# ---------------------------------------------------------------- ön üçgen
T0, T1 = H(L - .0035, -.016), st(SK)[1:]; TU = M.unit(T0 - T1); TN = V(TU[1], -TU[0]) * (1 if TU[1] > 0 else -1)  # üst borunun sırt çizgisi, yukarı bakan dik
tt = lambda s, d=0.0: T1 + TU * s - TN * d; TL = np.linalg.norm(T0 - T1); TD = lambda s: .0355 + (.0520 - .0355) * s / TL  # s: sele borusundan öne, d: sırttan aşağı
D1 = H(.0035, -.0585); _u = M.unit(D1 - B2); D2 = B2 - V(_u[1], -_u[0]) * .0262; DU = M.unit(D1 - D2); DN = V(DU[1], -DU[0]); dt = lambda s, d=0.0: D2 + DU * s + DN * d; DL = np.linalg.norm(D1 - D2)  # alt borunun karnı; d: karından içeri
DD = lambda s: .0700 + .0100 * s / DL
SN = V(-DIR[2], DIR[1]); se = lambda s, d=0.0: B2 + DIR[1:] * s + SN * d  # sele borusu, d: öne


def side():
    """Ön üçgenin yan silueti: üst borunun sırtı ve alt borunun karnı düz iki çizgi, arada tek pencere."""
    out = poly((*H(L - .003), 0), (*T0, .002), (*tt(.020), .004), (*se(SK + .012, STR), .004), (*se(SK, 0), 0), (*se(SK - .06, -STR), .02), (*se(.110, -STR), .10), (*se(.040, -.0225), .03), (*se(-.012, -.0262), .024),
               (*(B2 - DU * .012 - DN * .0262), .024), (*dt(.06), 0), (*D1, .040), (*H(.0050, -.024), .012), (*H(.001, -.018), 0), (*H(.001), 0))
    a, c = tt(.03, TD(.03)), tt(TL, TD(TL)); e, g = dt(.05, DD(.05)), dt(DL, DD(DL)); q, r = se(.08, STR), se(.30, STR)
    win = poly((*K.meet((a, c), (q, r)), .013), (*K.meet((a, c), (e, g)), .015), (*K.meet((e, g), (q, r)), .017))
    head = poly((*H(.0005, HR0), 0), (*H(L - .0005, HR1), 0), (*H(L - .0005, -HR1), 0), (*H(.0005, -HR0), 0)); mast = poly((*se(SU, -STR), 0), (*se(SU, STR), 0), (*se(.10, STR), 0), (*se(.10, -STR), 0))
    return K.fil([out.difference(win), head, mast], .009)


# Yarı en: boğazda ve göbekte geniş, belde ince
W = field((*H(.04, .034), .0060), (*H(.04, .016), .0170), (*H(.10, .034), .0060), (*tt(TL - .05, .02), .0262), (*tt(TL * .7, .02), .0236), (*tt(TL * .35, .02), .0212), (*tt(.04, .02), .0196), (*tt(-.02, .02), .0170),
          (*dt(DL - .02, .05), .0280), (*dt(DL * .8, .04), .0300), (*dt(DL * .5, .04), .0302), (*dt(DL * .25, .04), .0318), (*dt(.04, .03), .0350), (*se(.0, .0), .0365), (*se(.07, .0), .0300), (*se(.13), .0220), (*se(.25), .0185), (*se(.36), .0170))


def _yan(q, a, n, u): """(y, z) için a noktasından geçen çizgiye dik (n) ve boyuna (u) uzaklık."""; y, z = q; return (y - a[0]) * n[0] + (z - a[1]) * n[1], (y - a[0]) * u[0] + (z - a[1]) * u[1]
def _sirt(y, z):
    """Üst boru: sırtın kenarından aşağı içeri yatan yanak; borunun altında boğaza bırakır, sınırı ince bir kırım olarak alt boruya iner."""
    d, _ = _yan((y, z), T1, -TN, TU); return W(y, z) - .19 * np.maximum(d - .004, 0) + 1.6 * np.maximum(d - .050, 0)
def _karin(y, z):
    """Alt boru: karından 27 mm yukarıda başlayan, alta doğru içeri yatan yüz: yazının altından boydan boya geçen kırım."""
    d, _ = _yan((y, z), D2, DN, DU); return W(y, z) - .46 * (.0270 - d)


_f = lambda t, a, c: field(*[(*tt(s, .02), t) for s in (0, .2, .4)], *[(*dt(s, .04), a) for s in (.1, .3, .5)], (*se(0), c), (*se(.2), t), (*H(.06), t))
BODY = (R(side(), W, .0020).cut(_sirt).cut(_karin).chamfer(_f(.0040, .0120, .0080), _f(.0022, .0062, .0040)).tube(H(0), H(L), HR0, .010, HR1).tube(se(.10), se(SU), STR, .007).boss(B2, .0245, HALF, to=3))
GOVDE = BODY.sdf()
PORT = {'rear': (dt(DL - .125, .064), 1), 'drop': (dt(DL - .125, .064), -1), 'gear': (dt(DL - .165, .064), -1)}  # hortumların gövdeye girdiği yerler


# ---------------------------------------------------------------- arka üçgen
KAL = .30; XA, XB, XM = .0742, .0826, .0784  # arka kaliper açısı; dropoutun iç, dış ve orta düzlemi
SJ = .2620; _q = M.unit(st(SJ)[1:] - ax[1:] + V(0, 0)); UA, UB = _q, M.unit(V(-.115, .993)); A, B = (lambda r, x=0.0: dr(*(UA * r), x)), (lambda r, x=0.0: dr(*(UB * r), x)); SL_ = np.linalg.norm(st(SJ)[1:] - ax[1:]); ss = lambda t, x: A(SL_ * (1 - t), x)
# Üst maşa: sele borusunun ensesinden tek boyun gibi çıkar, lastiğin önünde ikiye ayrılır; yandan bakınca dümdüz
SS = Kesit([ss(.0, .0080), ss(.045, .0100), ss(.095, .0240), ss(.155, .0410), ss(.235, .0485), ss(.42, .0565), ss(.62, .0660), A(.120, XM - .0030), A(.080, XM), A(.040, XM)],
    [(0, [(0, -14.5), (4, -14.5), (6.4, -10), (7.0, 1), (5.0, 11), (3, 14), (0, 14)]),
     (.25, [(0, -13), (3.6, -13), (6.0, -9), (6.8, 1), (4.8, 10), (2.6, 13), (0, 13)]),
     (.7, [(0, -11), (3, -11), (5.6, -7), (6.2, 1), (4.4, 8.5), (2.6, 11), (0, 11)]),
     (1, [(0, -10), (2.6, -10), (4.6, -6), (5.0, 1), (3.8, 7.5), (2.2, 10), (0, 10)])], k=[.002, .004, .003, .003, .004, .005], n=220, flat=False)
_CS = lambda w, d: [(0, -d), (w * .55, -d), (w, -d * .66), (w * .96, d * .10), (w * .80, d * .72), (w * .46, d), (0, d)]
CSL = Kesit([b(-.0010, -.022, .0400), b(.0004, -.052, .0430), b(.0036, -.088, .0446), b(.0125, -.150, .0500), b(.0245, -.230, .0590), b(.0350, -.300, .0715), B(.078, XM), B(.040, XM)],
    [(0, _CS(7.6, 23)), (.16, _CS(7.4, 22.5)), (.42, _CS(7.4, 17)), (.85, _CS(6.4, 14)), (1, _CS(5.4, 12.5))], k=[.002, .004, .003, .003, .004, .005], n=220, flat=False)
CSR = Kesit([b(-.0030, -.022, -.0392), b(-.0024, -.052, -.0411), b(.0006, -.088, -.0424), b(.0105, -.150, -.0490), b(.0235, -.230, -.0585), b(.0347, -.300, -.0715), B(.078, -XM), B(.040, -XM)],
    [(0, _CS(6.2, 23.5)), (.16, _CS(6.2, 23)), (.42, _CS(7.2, 17)), (.85, _CS(6.4, 14)), (1, _CS(5.4, 12.5))], k=[.002, .004, .003, .003, .004, .005], n=220, flat=False)
LASTIK = S.cyl(X(ax, -.0355), X(ax, .0355), o.Rr + .0070, round_=.020)  # lastiğin ve çamurun payı
AYNA = S.cyl(X(o.bb, -.0486), X(o.bb, -.070), .0745, round_=.002)  # aynakol dişlisinin payı
YOKE = yumusat(shapely.Polygon([b(y, z)[1:] for y, z in ((.0215, -.004), (.0225, -.030), (.0220, -.056), (-.0220, -.056), (-.0235, -.030), (-.0215, -.004))]), .004, .008)


def _dropout():
    """Dövme dropout: iki kola açılan levha, ortasında üçgen boşluk; dış yüzü mil çevresinde alçak."""
    dis = yumusat(shapely.unary_union([F.hull2([(ax, .0195), (A(.070), .0112)]), F.hull2([(ax, .0195), (B(.068), .0142)]), F.hull2([(A(.066), .007), (B(.066), .009)])]), .010, .003)
    goz = shapely.Polygon([(UA * r + UB * q)[[0, 1]] + ax[1:] for r, q in ((.0265, .0150), (.0500, .0085), (.0080, .0480), (.0100, .0300))]).buffer(-.0040).buffer(.0034)
    return S.cut(S.slab(dis, XA, XB, .0014), S.slab(goz, .05, .1), k=.0008)


def ust_masa(f):
    """Üst maşalar: boyundan ayrılan iki kol tek katı, sele borusuna dikişle bağlı."""
    u = S.cut(S.union(SS, S.slab(hull((*ss(.02, 0)[1:], .0115), (*ss(.085, 0)[1:], .0105)), -.0140, .0140, .004), k=.006), S.cyl(st(.15), st(SU), .0150), LASTIK, k=.0010)
    f.add(kati(u, .0015, half=True), 'paint'); w = kaynak(GOVDE, u, r=.0024, pitch=.0032, lift=.0002, dalga=.26)
    if w: f.add(w, 'weld', 2)


def arka(f):
    """Dövme yoke, alt maşalar ve dropoutlar tek katı; sağ kol aynakolla lastiğin arasından geçer."""
    D = _dropout(); yoke = S.cut(S.slab(YOKE, -.0474, .0510, .005), LASTIK, k=.004); gobek = S.inter(S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0243, round_=.0014), S.box(b(0, -.030), (.05, .05, .034)))
    ayak = F.post_mount(o, KAL, [X(A(.074), XA + .003), X(B(.074), XA + .003)]); Dr = S.S(lambda p: D.fn(p * [-1, 1, 1]), D.lo * [0, 1, 1] - [XB, 0, 0], D.hi * [0, 1, 1] - [XA, 0, 0])
    sol = S.union(S.union(CSL, D, k=.006), ayak, k=.005); g = S.union(S.union(gobek, yoke, k=.008), sol, S.union(CSR, Dr, k=.006), k=.006)
    g = S.cut(g, S.cyl(X(o.bb, -.06), X(o.bb, .06), .0180), AYNA, S.cyl(X(ax, -.1), X(ax, .1), .0061), k=.0008); f.add(kati(g, .0016), 'paint')


CIKIS = [((CSL, .60, -74), dict(one=False, egim=20)), ((CSR, .80, -104), dict(one=False, r=.0022, egim=20))]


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
    for q in CIKIS: kablo_agzi(f, *q[0], **q[1])
    rozet(f, o, .0270, YARIK, .060, mat='paintB'); zincir_koruma(f, CSR, .20, .80, -200, -40)


def zirh(f):
    """Alt borunun karnını saran basamaklı kauçuk zırh."""
    T = .0026; zone = shapely.Polygon([dt(-.020, -.02), dt(-.004, .012), dt(.020, .0235), dt(.250, .0235), dt(.275, .010), dt(.281, -.02)]).buffer(-.003).buffer(.003); s = side()
    tak = [shapely.Polygon([dt(t + a, d) for a, d in ((-.0066, .004), (-.0042, -T - .0015), (.0042, -T - .0015), (.0066, .004))]) for t in np.arange(.030, .262, .0165)]
    R(shapely.unary_union([s.buffer(T).intersection(zone)] + [q.intersection(zone) for q in tak]), lambda y, z: BODY.half(y, z) + T, .0011).put(f, 'rubber', levels=(0, 1), q=1.4)
    R(s.buffer(T + .0006).intersection(zone), lambda y, z: BODY.half(y, z) + T, .0011).put(f, 'rubber', levels=(2, 3))


SECTIONS = {'ust_masa': ust_masa, 'arka': arka, 'uclar': uclar, 'donanim': donanim}; BORULAR = [GOVDE, CSL, CSR]


def frame():
    f = M.Part('frame'); BODY.put(f, 'paint'); zirh(f); K.collars(f, o, HR0, HR1); F.headset(f, o, HR0, HR1, 'ano')
    K.clamp(f, st(SU - .0110), st(SU + .0012), STR, .0040, 'ano', side=-1); up = V(0, *DN)
    for s in (.225, .289): K.boss(f, V(0, *dt(s, DD(s) + .0004)), up)
    for q, e in PORT.values(): K.grommet(f, *BODY.surf(*q, e), V(0, *-DU))
    f.merge(kur(SECTIONS, BORULAR, 1.0)); return f


PARTS = {'frame': frame}; BAKE = {'scale': 0.8}
_v = lambda q: [F.vec(q[0]), F.vec(q[1])]; _C = [agiz_yeri(q[0][0], q[0][1], q[0][2], **q[1])[0] for q in CIKIS]; KULAK = X(dr(-.027, .010), -.0901)
META = {'ports': {k: [F.vec(BODY.surf(*q, e)[0]), [e * .75, -.1, .65]] for k, (q, e) in PORT.items()}, 'exit': {'rear': ['frame', *_v(_C[0])], 'gear': ['frame', *_v(_C[1])]},
    'caliper': KAL, 'caliperBone': 'frame', 'hanger': F.vec(KULAK), 'post': {'r': .0155, 'top': F.vec(st(SU)), 'dir': F.vec(DIR)}}
LOOK = {'paint': ('#0a8f5c', .42, 0, .5), 'paintB': ('#f4e7c8', .4, 0, 1), 'weld': ('#0a8f5c', .5, 0, .4), 'anoC': ('#1a1b1e', .32, .85, 0)}
VIEWS = lambda: F.side_views(o)
