"""DR Ibex: 170/160 mm enduro, 29/27.5, hidroform alüminyum, dört mafsallı arka üçgen.
Kimliği: kafa borusundan sele kümesine tek düz çizgi inen üst boru, hemen altında ona koşut yatan amortisör, sele borusunu iki
yandan saran çatal (yoke) ile önünden dolanan dövme salıncak, 82 mm derin keskin sırtlı alt boru, kauçuk zırhlı dip."""
import numpy as np
import shapely
from jf import hidroform as K, sdf as S, mesh as M, frame as F
from jf.frame import X
from jf.hidroform import V, badge, bead, clamp, collars, crisp, cups, drops, fil, fillet, inset, post_ears, races, scoop, solid  # noqa: F401 (taklaci.py buradan alır)

ID = 'poyraz'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6
L = o.head; HALF = .0415; HR0, HR1 = .0287, .0252; B2 = o.bb[1:]; ax = o.axR
r2 = lambda p: p[1:] - B2  # araç noktası -> orta göbeğe göre (y, z)
H = lambda d, f=0.0: r2(h(d, f)); poly = lambda *q: K.poly(*q, o=B2); hull = lambda *q: K.hull(*[(p[0] + B2[0], p[1] + B2[1], p[2]) for p in q]); chain = lambda *q: K.chain(*[(p[0] + B2[0], p[1] + B2[1], p[2]) for p in q])
field = lambda *q: K.field(*[(p[0] + B2[0], p[1] + B2[1], p[2]) for p in q])

# ---------------------------------------------------------------- çizgiler
SL = .364; st = lambda y, d=0.0: .040 - SL * y + d * np.hypot(1, SL); sp = lambda y: b(y, st(y)); SDIR = M.unit(V(0, 1, -SL))  # sele borusu: BB'nin önünden geçer, lastiğe yer açar
T0 = H(L - .003, -.018); TAN = np.tan(np.radians(26)); top = lambda z, d=0.0: T0[0] - TAN * (T0[1] - z) - d  # üst borunun sırtı
D1, D2, D3 = H(.004, -.060), V(.056, .108), V(-.034, .010); UP = K.off(D2, D1, .083); up = lambda z: K.on(UP, z)  # alt borunun alt kenarı, üst kenarı
SA = M.unit(P6 - P5); SN = V(0, SA[2], -SA[1]); YL = .120; sa = lambda t, n=0.0: P5 + SA * t + SN * n  # amortisör ekseni; YL: çatalın boyu


def side():
    """Ana gövdenin yan silueti: dış çizgi eksi pencere."""
    out = poly((*H(L - .003, .004), 0), (*T0, .003), (top(-.080), -.080, .02), (.345, st(.345, -.006), .004), (.300, st(.300, -.006), .02), (.262, st(.262, -.020), .03), (.170, st(.170, -.0215), .10),
               (.075, -.020, .03), (.028, -.0265, .02), (-.022, -.022, .022), (*D3, .045), (*D2, .30), (*D1, .045), (*H(.006, -.024), .012), (*H(.001, -.018), 0), (*H(.001, .004), 0))
    win = poly((top(-.064, .040), -.064, .012), (*K.meet(((top(-.064, .040), -.064), (top(.30, .058), .30)), UP), .013), (up(.116), .116, .06), (.150, .078, .022), (.175, st(.175, .024), .08), (.262, st(.262, .0195), .05), (.300, st(.300, .010), .02))
    return out.difference(win)


# yarı en: kafada geniş, üst boru belde ince; orta göbekte yayvan, ana milde kollara yer bırakacak kadar dar
W = field((.60, .47, .0268), (.52, .45, .0275), (.55, .33, .0232), (.50, .22, .0212), (.45, .12, .0200), (.40, .02, .0190), (.36, -.07, .0186), (.43, .40, .0290), (.33, .31, .0296), (.23, .235, .0300), (.14, .165, .0315), (.07, .105, .0335), (.00, .040, .0350), (-.02, .0, .0350),
          (.052, .014, .0258), (.052, -.012, .0258), (.080, .012, .0258), (.052, .038, .0268), (.115, .03, .0262), (.150, .010, .0235), (.190, -.03, .0215), (.250, -.05, .0200), (.300, -.07, .0186))
_u = lambda q: field(*[(y, z, v) for (y, z), v in q]); _tt = [(.60, .47), (.50, .22), (.40, .02), (.36, -.07)]; _dt = [(.47, .42), (.33, .31), (.23, .235), (.14, .165), (.05, .09), (-.01, .02)]; _sf = [(.100, .0), (.150, .0), (.216, -.0386), (.30, -.07)]
CD = _u([(q, .0125) for q in _tt] + [(q, .0215) for q in _dt] + [(q, .0110) for q in _sf]); CC = _u([(q, .0085) for q in _tt] + [(q, .0135) for q in _dt] + [(q, .0070) for q in _sf])
DISH = _u([(q, 0) for q in _tt[1:] + _sf] + [(q, .0011) for q in _dt] + [((.56, .43), .0009)])
BODY = K.Body(side(), W, [(CD, CC)], dish=DISH)
PORT = {'rear': (.500, .380, 1), 'gear': (.500, .380, -1), 'drop': (.470, .356, -1)}  # hortumların kadroya girdiği yerler (y, z, yan)


def frame():
    """Ana kadro: tek kalıp gövde + kafa borusu + sele borusu + orta göbek; amortisör kulakları üst borunun altında."""
    f = M.Part('frame'); HT, _ = F.head_tube(o, HR0, HR1, .0016); ST = S.cyl(sp(.165), sp(.3745), .0181, round_=.0008); shell = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0245, round_=.0016)
    # amortisör ayağı: üst borunun altına yapışan iki kulak; göz çevresindeki boşluk salınımda da değmez
    tip = b(top(.240, .046), .240); foot = K.fil([K.hull((*P6[1:], .0142), (*b(top(.150, .038), .150)[1:], .005), (*tip[1:], .005))], .004)
    slot = S.slab(K.hull((*(P6 - SA * .030)[1:], .0235), (*P6[1:], .0165), (*(P6 + SA * .012)[1:], .0160)), -.0151, .0151, .0024)
    ears = S.slab(foot, -.0215, .0215, .0022)
    axl = S.cyl(X(P4, -.0218), X(P4, .0218), .0172, round_=.0012); main = S.cyl(X(P1, -.0262), X(P1, .0262), .0185, round_=.0012)
    core = S.union(S.union(S.union(BODY, HT, k=.009), ST, k=.012), S.union(shell, main, k=.004), k=.009); core = S.union(S.union(core, axl, k=.005), ears, k=.006)
    bores = [S.cyl(X(p, -.06), X(p, .06), r) for p, r in ((o.bb, .0195), (P1, .0098), (P4, .0098), (P6, .0050))] + [slot, S.cyl(X(P1, .0264), X(P1, .07), .0262), S.cyl(sp(.355), sp(.40), .0157), S.cyl(h(-.02), h(L + .02), .0195)]
    f.add(solid(S.cut(core, *bores, k=.0006), .0018, half=True), 'paint'); fillet(f, HT, BODY)
    collars(f, o, HR0, HR1); F.headset(f, o, HR0, HR1, 'anoC'); cups(f, o, HALF); races(f, P4, .0216, .0223, .0140)
    # kauçuk zırh: alt borunun karnı ve orta göbeğin altı; ortasında kabartma basamaklar
    zone = poly((-.07, -.022, 0), (-.012, -.018, .010), (.012, .018, .03), (.070, .092, .10), (.150, .170, .006), (.118, .200, .006), (-.07, .10, 0)); axis = K.off(D2, D1, .0)
    def lug(y, z): a = (y - B2[0]) * .79 + (z - B2[1]) * .61; return .0030 + .0014 * np.clip((np.abs((a / .016) % 1 - .5) - .16) * 9, 0, 1) * np.clip((a - .060) * 90, 0, 1) * np.clip((.176 - a) * 90, 0, 1)
    f.add(solid(K.skin(S.union(BODY, shell, k=.009), zone, lug), .0015, half=True), 'rubber')
    # matara yuvaları, amortisör cıvatası, sele kelepçesi, arma, kablo girişleri
    for z in (.175, .239): c = b(up(z), z); f_ = V(0, *M.unit(V(1, -(UP[1] - UP[0])[0] / (UP[1] - UP[0])[1]))); K.boss(f, c + f_ * .0002, f_)
    for e in (1, -1): f.add(M.bolt(X(P6, e * .0213), (e, 0, 0), .0082, h=.0024, kind='dome', seg=18), 'steel', 3)
    clamp(f, sp(.3640), sp(.3755), .0181, .0042, side=-1); d = M.unit(V(0, D2[0] - D1[0], D2[1] - D1[1]))
    for y, z, e in PORT.values(): K.grommet(f, *BODY.surf(*(B2 + V(y, z)), e), d)
    return f


# ---------------------------------------------------------------- arka
CSP = lambda: K.fil([chain((*r2(P1), .0250), (.0415, -.036, .0262), (.0275, -.090, .0262), (.0155, -.165, .0232), (.0060, -.260, .0195), (.0000, -.345, .0160), (*r2(P2), .0142))], .06)
CSX = field((.052, .014, .0342), (.045, -.022, .0355), (.034, -.050, .0400), (.026, -.085, .0440), (.014, -.150, .0502), (.004, -.235, .0605), (-.001, -.322, .0724), (-.002, -.3665, .0774), (-.003, -.392, .0776))
CSW = field((.052, .014, .0068), (.034, -.050, .0066), (.026, -.085, .0064), (.014, -.150, .0072), (.004, -.235, .0070), (-.001, -.322, .0056), (-.002, -.3665, .0037), (-.003, -.392, .0037))
EXIT = {'rear': (.0245, -.205, 1), 'gear': (.0000, -.318, -1)}


def arm():
    """Zincir kolu: önde 52 mm derin, ana milde iki ağız, sele borusunun arkasında köprü; sağda kaburgalı lastik."""
    a = M.Part('arm'); CS = K.Body(CSP(), CSW, [(.0085, .0034)], cx=CSX, r=.0010, top=.0020)
    eye1, eye2 = S.cyl(X(P1, .0272), X(P1, .0410), .0205, round_=.0014), S.cyl(X(P2, .0737), X(P2, .0813), .0138, round_=.0010)
    web = S.slab(poly((.062, -.036, .006), (.058, -.062, .008), (.030, -.0700, .008), (.0135, -.0690, .006), (.0130, -.052, .008), (.0215, -.034, .006)), -.0445, .0445, .0040); pocket = S.box(b(.036, -.0500), (.0262, .040, .0100), None, .006)
    body = S.union(S.union(S.union(CS, eye1, k=.006), S.cut(web, pocket, k=.0020), k=.010), eye2, k=.004)
    body = S.cut(body, S.cyl(X(P1, 0), X(P1, .06), .0118), S.cyl(X(P2, .06), X(P2, .10), .0070), k=.0006); a.add(solid(body.mirror(), .0016, half=True), 'paint')
    K.pivot(a, P1, .0410, .0158); races(a, P1, .0267, .0274, .0150)
    # zincir koruması: sağ kolun üstünü, dış yüzünü ve altını saran kaburgalı kalıp
    R = K.Body(CSP(), CSW, [(.0085, .0034)], cx=lambda y, z: -CSX(y, z), r=.0010, top=.0020)
    zone = poly((.090, -.052, .004), (.072, -.066, .006), (.05, -.30, .006), (.040, -.312, 0), (-.05, -.312, 0), (-.05, -.074, 0), (.010, -.060, .006))
    rib = lambda y, z: .0022 + .0024 * np.clip((np.abs(((z - B2[1]) / .0195) % 1 - .5) * 2 - .30) * 4, 0, 1) * np.clip((y - B2[0] - (.0275 - .093 * (-(z - B2[1]) - .09))) * 220 + 1.2, 0, 1) * np.clip((z - B2[1] + .300) * 120, 0, 1) * np.clip((-.078 - z + B2[1]) * 120, 0, 1)
    a.add(solid(K.skin(R, zone, rib), .0013), 'rubber', 1); a.add(solid(K.skin(R, zone, .0032), .0020), 'rubber', 4); return a


DSX = field((*r2(P3), .0392), (.262, -.190, .0400), (.225, -.228, .0445), (.170, -.283, .0540), (.110, -.343, .0670), (.062, -.390, .0765), (.009, -.438, .0797), (-.003, -.390, .0828))
DSW = field((*r2(P3), .0042), (.262, -.190, .0046), (.225, -.228, .0058), (.170, -.283, .0062), (.110, -.343, .0056), (.062, -.390, .0044), (.009, -.438, .0055), (-.003, -.390, .0034))


def stay():
    """Üst kol: kafes gibi iki düz lama, dingilde dövme dropout. Dingili, fren ayağını ve aktarıcı kulağını taşır."""
    s = M.Part('stay'); q3, qa, q2 = r2(P3), r2(ax), r2(P2); k = lambda t, n=0.0: (q3[0] + (qa[0] - q3[0]) * t - n * .734, q3[1] + (qa[1] - q3[1]) * t + n * .679)
    P = K.fil([hull((*q3, .0148), (*k(.16), .0158)), hull((*k(.16), .0158), (*k(.80), .0126)), hull((*k(.80), .0126), (*qa, .0190)), hull((*qa, .0175), (*q2, .0138)), hull((*k(.80, -.004), .0100), (*q2, .0125))], .014)
    hole = K.inset(hull((*k(.80, -.002), .006), (.030, -.402, .006), (.020, -.420, .004)), .0, .003)
    P = P.difference(hull((.052, -.384, .0052), (.026, -.402, .0058), (.030, -.412, .0040)))
    B = K.Body(P, DSW, [(.0070, .0026)], cx=DSX, r=.0010, top=.0016)
    barrel = S.cyl(X(P3, .0352), X(P3, .0434), .0142, round_=.0010); axb = S.union(S.cyl(X(ax, .0780), X(ax, .0858), .0165, round_=.0014), S.cyl(X(ax, .0741), X(ax, .080), .0120, round_=.0005)); cheek = S.cyl(X(P2, .0818), X(P2, .0872), .0138, round_=.0010)
    gap = S.slab(K.hull((*P2[1:], .0170), (*(P2 + V(0, -.004, .040))[1:], .0170)), .055, .0817)
    body = S.union(S.union(S.union(B, barrel, k=.004), axb, k=.003), cheek, k=.003)
    body = S.cut(body, gap, S.cyl(X(ax, .06), X(ax, .10), .0062), S.cyl(X(P2, .06), X(P2, .10), .0055), S.cyl(X(P3, .02), X(P3, .06), .0070), k=.0006); s.add(solid(body.mirror(), .0014, half=True), 'paint')
    # sol fren ayağı: iki kulak ve dropout'a bağlayan ağ
    c, u, t = post_ears(o, META['caliper']); x = c[0][0]; dr = lambda y, z: ax + V(0, y, z)
    ribs = fil([F.hull2([(c[0] - u * .0100, .0070), (dr(.0650, .0420), .0085)]), F.hull2([(c[1] - u * .0062, .0060), (dr(.0200, .0440), .0060)]), F.chain2([(c[1] - u * .0070, .0045), ((c[0] + c[1]) / 2 - u * .0170, .0046), (c[0] - u * .0120, .0055)])], .0050)
    ears = [S.cyl(q - u * k_, q, .0078, round_=.0007) for q, k_ in zip(c, (.016, .0095))]
    s.add(solid(S.cut(S.union(S.slab(ribs, x - .0066, x + .0090, .0016), *ears, k=.003), *[S.cyl(q - u * .012, q + u * .01, .0031) for q in c], k=.0004), .0012), 'paint')
    # miller: Horst kapağı, üst mafsal, dingil
    K.pivot(s, P2, .0872, .0106); K.pivot(s, P3, .0434, .0112); s.add(M.rod(X(ax, -.0855), X(ax, .0855), .0060, seg=16), 'steel'); s.add(M.bolt(X(ax, .0856), (1, 0, 0), .0105, h=.0030, hexr=.0036, kind='dome'), 'ano')
    s.both(M.rod(X(P2, .0712), X(P2, .0735), .0088, seg=20, chamfer=.0006), 'ano', 1)
    # aktarıcı kulağı: sağ dropout'un altından çıkan değiştirilebilir dil; aktarıcı dış yüzüne (göbek + 9.4 mm) oturur
    Hn = dr(-.027, .010); s.add(M.plate(F.hull2([(dr(-.010, .003), .0112), (Hn, .0098)]).difference(F.disc2(Hn, .0045)), -(o.hub + .0094), -.0772, .0007), 'ano')
    s.add(M.ring(X(ax, -.0874), X(ax, -.0856), .0140, .0058, 32), 'ano', 1); s.add(M.bolt(X(ax, -.0870), (-1, 0, 0), .0092, h=.0016, hexr=.0036, kind='flat'), 'steel'); return s


NOSE = b(.247, -.004); RKX = field((*r2(P4), .0264), (.205, -.020, .0262), (.247, -.004, .0262), (.236, -.080, .0282), (*r2(P5), .0324), (.262, -.146, .0322), (*r2(P3), .0302), (.290, -.180, .0302))


def rock():
    """Salıncak: sele borusunun önünden dolanan burunla birleşen iki yanak; dövme, freze cepli tek parça."""
    r = M.Part('rock'); R3, R4, R5 = .0146, .0206, .0168; q3, q4, q5, qn = P3[1:], P4[1:], P5[1:], NOSE[1:]
    out = K.fil([K.hull((*q4, R4), (*q5, R5)), K.hull((*q5, R5), (*q3, R3)), K.hull((*q4, R4), (*qn, .0098))], .022); mid = (q4 + q5) / 2
    pl = K.Body(out, .0044, [(.0040, .0022)], cx=RKX, r=.0007, top=.0010); pads = S.union(*[S.cyl(X(p, x - .0046), X(p, x + .0052), q, round_=.0008) for p, q, x in ((P3, R3 - .0010, .0302), (P4, R4 - .0010, .0264), (P5, R5 - .0012, .0324))])
    well = K.Body(K.fil([K.hull((*(mid + (q4 - q5) * .10), .0085), (*(mid - (q4 - q5) * .06), .0072))], .001), .02, [(.0016, .0016)], cx=lambda y, z: RKX(y, z) + .0216, r=.0006)
    body = S.cut(S.union(pl, pads, k=.0010), *[S.cyl(X(p, .0), X(p, .06), q) for p, q in ((P3, .0075), (P4, .0110), (P5, .0075))], well, k=.0005)
    nose = S.cyl(X(NOSE, -.0270), X(NOSE, .0270), .0088, round_=.002)
    r.add(solid(S.union(body.mirror(), nose, k=.010), .0012, half=True, err=.0002), 'link'); K.pivot(r, P4, .0316, .0150); K.pivot(r, P5, .0376, .0116); return r


def yoke():
    """Amortisör çatalı: sele borusunu iki yandan geçen iki kol, önde tek blok, amortisör gözünü tutan iki yanak."""
    y = M.Part('yoke'); loc = lambda t, n=0.0: sa(t, n)[1:]
    arm_ = K.fil([K.hull((*P5[1:], .0128), (*loc(.050), .0098)), K.hull((*loc(.050), .0098), (*loc(.104), .0112)), K.hull((*loc(.104), .0112), (*loc(YL), .0118))], .02)
    cx = lambda y_, z: .0238 - .0058 * (lambda t: t * t * (3 - 2 * t))(np.clip((((y_ - P5[1]) * SA[1] + (z - P5[2]) * SA[2]) - .086) / .018, 0, 1))
    t = K.Body(arm_, .0033, [(.0036, .0014)], cx=cx, r=.0008, top=.0012); blk = S.slab(shapely.Polygon([loc(.0985, -.0098), loc(.1062, -.0098), loc(.1062, .0098), loc(.0985, .0098)]).buffer(.0004), -.0225, .0225, .0010)
    body = S.cut(S.union(t.mirror(), blk, k=.0040), S.cyl(X(P5, -.05), X(P5, .05), .0062), S.cyl(X(sa(YL), -.05), X(sa(YL), .05), .0050), S.cyl(X(sa(YL), -.0151), X(sa(YL), .0151), .0137), k=.0005)
    y.add(solid(body, .0011, half=True, err=.0002), 'alloy')
    for e in (1, -1): y.add(M.bolt(X(sa(YL), e * .0212), (e, 0, 0), .0078, h=.0022, kind='dome', seg=16), 'steel', 1)
    y.both(M.rod(X(P5, .0205), X(P5, .0290), .0064, seg=16), 'steel', 3); return y


PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock, 'yoke': yoke}
def _s(B, y, z, e): c, n = B.surf(*(B2 + V(y, z)), e); return F.vec(c)
_CS = K.Body(CSP(), CSW, [(.0085, .0034)], cx=CSX)
# ports: hortumun kadroya girdiği nokta ve dış yön; exit: arkada çıktığı kemik, nokta, yön; caliper: arka kaliperin dingile göre açısı;
# post: sele borusu ağzı; shock: gövdenin bağlı olduğu uç, haznenin yanı (+1: alt yan), çatalın boyu (mil gözü P5'ten bu kadar önde)
META = {'ports': {k: [_s(BODY, *q), [q[2] * .75, -.1, .65]] for k, q in PORT.items()}, 'exit': {'rear': ['arm', _s(_CS, *EXIT['rear']), [.30, .42, -.86]], 'gear': ['arm', _s(_CS, *EXIT['gear']), [-.42, -.12, -.90]]},
        'caliper': .52, 'caliperBone': 'stay', 'post': {'r': .0154, 'top': F.vec(sp(.3755)), 'dir': F.vec(SDIR)}, 'shock': {'body': 'P6', 'pig': 1, 'yoke': YL}}
LOOK = {'paint': ('#5a2aa8', .34, .5, 1), 'paintB': ('#c8ccd0', .4, 0, 1), 'weld': ('#5a2aa8', .42, .5, .8), 'anoC': ('#1a1b1e', .32, .85, 0)}
VIEWS = lambda: F.side_views(o)
