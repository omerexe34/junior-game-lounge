"""Skott Rambler: 200 mm alüminyum iniş bisikleti, iki teker de 29. Kimliği: baştan sona düz sıcak sarı; selenin önünde bükülüp sele borusuna yatan ince üst boru, dibinde göbeğe kıvrılan
kalın alt boru, dibe doğru açılan sele borusunun önünde dimdik siyah yay, boruyu iki yandan saran sarı salıncak, üst borunun doğrultusunu dingile taşıyan üst maşa, öne doğru derinleşen
yassı zincir kolu. Kenar çizgileri oyuncunun fotoğrafından çözüldü: kamera iki tekerin elipsinden bulundu, noktalar bisikletin düzlemine indirildi (docs/devir/gorev-birebir.md).
Ana gövde yandan çizilir (orta göbeğe göre [y, z], metre), jf/kalip.py hidroform kalıba çevirir; kollar jf/kabartma.py ile levhadan frezelenir. Dingil üst maşadadır (P2 zincir kolunun ucu)."""
import numpy as np
import shapely
import shapely.affinity
from jf import bake, hidroform as K, kalip as Q, marka, mesh as M, frame as F, sdf as S
from jf.frame import X
from jf.kabartma import Relief as R
from jf.hidroform import V, collars, cups, fil, post_ears, races, solid

ID = 'lodos'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6
L = o.head; HALF = .0415; HR0, HR1 = .0300, .0268; B2 = o.bb[1:]; ax = o.axR; CAL = .31
r2 = lambda p: p[1:] - B2; H = lambda d, f=0.0: tuple(r2(h(d, f))); p2 = lambda p: (p[1], p[2]); w_ = lambda pts: [tuple(np.array(p) + B2) for p in pts]
poly = lambda *q: K.poly(*q, o=B2); sh = lambda q: (q[0] + B2[0], q[1] + B2[1], *q[2:]); field = lambda *q: K.field(*map(sh, q)); hull = lambda *q: K.hull(*map(sh, q)); chain = lambda *q: K.chain(*map(sh, q))
_1, _2, _3, _4, _5, _6, _a = (tuple(r2(q)) for q in (P1, P2, P3, P4, P5, P6, ax)); SHOCK = M.unit(P5 - P6)  # amortisörün ekseni, dipten tepeye

# ---------------------------------------------------------------- ana gövde: boruların ekseni ile yarı derinliği
# fotoğraftan okunan kenarlar: her borunun üst ve alt çizgisi
TTU = [(.3440, .0010), (.3500, .0520), (.3650, .0960), (.3955, .1300), (.4273, .1650), (.4575, .2000), (.4860, .2330), (.5132, .2649), (.5405, .2990), (.5680, .3350), (.5945, .3730), H(L - .0010, -.024)]
TTL = [(.2990, .0100), (.3130, .0650), (.3390, .1130), (.3680, .1484), (.3965, .1846), (.4240, .2200), (.4520, .2560), (.4800, .2900), (.5080, .3266), (.5370, .3650), (.5700, .4400)]
DTU = [(.5700, .3900), (.5086, .3500), (.4266, .3089), (.3487, .2650), (.2717, .2210), (.2080, .1870), (.1485, .1550), (.1140, .1290), (.0900, .1000), (.0750, .0700), (.0690, .0560)]
DTL = [H(.0010, -.020), (.5080, .4150), (.4540, .3830), (.3520, .3250), (.2470, .2670), (.1540, .2090), (.0960, .1750), (.0550, .1450), (.0320, .1060), (.0100, .0560), (-.0180, .0140)]
STL = [(.3980, -.0510), (.3830, -.0460), (.3110, -.0130), (.2060, .0110), (.1480, .0035), (.1130, -.0060), (.0950, -.0270), (.0880, -.0400)]
STR = [(.4040, -.0185), (.3920, -.0140), (.3460, .0060), (.2600, .0400), (.2120, .0450), (.1310, .0420), (.0670, .0360), (.0400, .0420)]
TT, DT, ST = ([tuple((np.array(a) + b) / 2) for a, b in zip(Q.curve2(P, 40), Q.curve2(R_, 40))][2:-1:4] for P, R_ in ((TTU, TTL), (DTU, DTL), (STL, STR)))  # eksenler
UP = M.unit(V(.0702, -.0297)); sp = lambda y: b(y, -.0337 - (y - .4002) * .0297 / .0702); TOP = .4010  # sele borusunun ekseni ve ağzı


def side():
    """Gövdenin yan çizimi: kafa, üç boru ve mafsal ayakları. -> gövde, amortisörün alt gözünün yuvası"""
    line = lambda U_, D_: shapely.Polygon(np.vstack([Q.curve2(w_(U_), 90), Q.curve2(w_(D_), 90)[::-1]])).buffer(0); head = poly((*H(.0005, HR0), 0), (*H(L - .0005, HR1), 0), (*H(L - .0005, -HR1), 0), (*H(.0005, -HR0), 0))
    st = shapely.Polygon(w_(STL) + w_(STR)[::-1]).buffer(-.003).buffer(.003).intersection(poly((TOP + .0005, -.2, 0), (TOP + .0005, .2, 0), (-.1, .2, 0), (-.1, -.2, 0)))
    st = shapely.unary_union([st, Q.band(w_([(TOP - .0005, -.0341), (.3700, -.0209), (.3400, -.0085)]), .0184)]); foot = hull((*_1, .0215), (*_6, .0165), (.0200, .0150, .0230)); eye = K.hull((*P6[1:], .0165), (*(P6 + SHOCK * .060)[1:], .0300))
    return K.fil([line(TTU, TTL), line(DTU, DTL), st, head, foot, hull((*_4, .0195)), hull((.5620, .3900, .0150), (.5480, .4200, .0200), (*H(L * .72, -.004), .0220)), hull((*_1, .0225)), hull((0, 0, .0262), (.0300, .0420, .0280))], .0060), eye


BODY_SHAPE, EYE = side()
W = Q.widest(Q.ridge(w_(DT), [(0, .0290), (.14, .0290), (.45, .0290), (.72, .0310), (.90, .0360), (1, .0375)], .17, .10), Q.ridge(w_(TT), [(0, .0190), (.30, .0190), (.80, .0225), (1, .0275)], .10, .17),
             Q.ridge(w_(ST), [(0, .0184), (.3, .0190), (.6, .0190), (.82, .0260), (1, .0330)], .06, .06), Q.ridge(w_([_1, _6]), [(0, .0268), (1, .0262)], .05, .05), k=.0040)


def shell():
    """Hidroform borular ile dövme göbek ve kule tek gövdede: köşeleri pahlı, yanağında boydan boya tek kırım."""
    core = Q.body(BODY_SHAPE, W, ((1.45, .0056), (.52, .0125)), k=.0032, crown=6)
    core = S.union(core, S.inter(S.cyl(h(.0012), h(L - .0012), HR0, HR1), S.cyl(h(.0016), h(L - .0016), .06)), k=.012); core = S.union(core, S.cyl(sp(.3600), sp(TOP - .0010), .0184), k=.008)
    core = S.union(core, S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0250, round_=.0018), S.cyl(X(P1, -.0268), X(P1, .0268), .0225, round_=.0014), S.cyl(X(P4, -.0222), X(P4, .0222), .0190, round_=.0014), k=.007)
    core = S.union(core, S.cyl(X(P6, -.0232), X(P6, .0232), .0135, round_=.0014), k=.009)
    return S.cut(core, S.slab(EYE, -.0163, .0163, .0010), S.cyl(P6 + SHOCK * .0175, P6 + SHOCK * .1950, .0322, round_=.0070), k=.0016)


def yatak(B):
    """Hazne yatağı: yol boyunca amortisörle inen hazne alt borunun sırtındaki derin oluğa girer; borunun iki yanağı durur, yandan çizgi değişmez. Dükkândaki amortisörlerin haznesi de sığar."""
    izler = []
    for q in o.sweep[2:]:
        e = np.array([0, *q['P5']]); d = M.unit(e - P6); n = V(0, -d[2], d[1]); izler += [S.cyl(e - d * .030 + n * .0425, e - d * .1080 + n * .0425, .0195, round_=.0060), S.cyl(e - d * .060 + n * .0110, e - d * .1270 + n * .0110, .0205, round_=.0080)]
    return S.cut(B, S.union(*izler, k=.010), k=.0050)


BODY = yatak(shell())
def surf(y, z, e):
    """Gövdenin yan yüzünde (göbeğe göre) y, z noktası ile normali."""
    x = np.linspace(.07, 0, 700); q = np.column_stack([x, np.full(700, y + B2[0]), np.full(700, z + B2[1])]); c = q[max(int(np.argmax(BODY.fn(q) < 0)) - 1, 0)]; n = M.unit(S.grad(BODY, c[None])[0]); return c * [e, 1, 1], n * [e, 1, 1]


PORT = {'rear': (.5540, .4200, 1), 'gear': (.5540, .4200, -1)}  # hortumların kadroya girdiği yerler (y, z, yan)


def put(B, p, mat, both=False, q=1.6):
    """Kabartmayı dört düzeyde ekler; oyunun yakın düzeyi vitrinden q kadar kaba kurulur, siluet ve kırım çizgileri aynı kalır."""
    B.put(p, mat, both, (0,), 1.6); B.put(p, mat, both, (1, 2, 3), q)


def pad(p, y0, y1, d0, d1, cut, T=.0028, grip=0.0):
    """Alt borunun karnındaki siyah koruma: alt yüzü ve yanağın alt kenarını sarar, iki ucu verevdir. y0..y1: üst ve alt ucun yüksekliği, d: yanaktaki kenarın borunun alt çizgisine uzaklığı (eksi: içeride), grip: tırnakların boyu."""
    C = Q.curve2(w_(DTL[1:]), 260); T_ = np.gradient(C, axis=0); T_ /= np.linalg.norm(T_, axis=1)[:, None]; N = np.column_stack([-T_[:, 1], T_[:, 0]]); N *= np.sign(N[:, 1:2] - N[:, :1])
    y = C[:, 0] - B2[0]; i = np.flatnonzero((y < y0) & (y > y1)); s = np.linspace(0, 1, len(i)); d = d0 + (d1 - d0) * s; lead = np.maximum(1 - s / cut, 0) * .018 + np.maximum(1 - (1 - s) / cut, 0) * .018
    zone = shapely.Polygon(np.vstack([C[i] + N[i] * (d + lead)[:, None], (C[i] + N[i] * .030)[::-1]])).buffer(-.002).buffer(.002); u = M.unit(C[i[0]] - C[i[-1]])
    def fn(q):
        t = (q[:, 1] * u[0] + q[:, 2] * u[1] - np.abs(q[:, 0]) * .5) / .0150 % 1; return BODY.fn(q) - T - grip * np.clip((.30 - np.abs(t - .5)) / .10, 0, 1)
    p.add(solid(S.cut(S.inter(S.S(fn, BODY.lo - .01, BODY.hi + .01), S.slab(zone, -.08, .08, .0008), k=.0022), BODY.grow(-.0010), k=.0004), .0015, half=True), 'rubber')


def agiz(p, govde, y, z, d, L_=.0205, w=.0085, yan=(1, -1)):
    """Hortumların gövdeye girdiği eğik oval ağız: yüzeyi izleyen siyah lastik, ortasında koyu yarık."""
    d = M.unit(V(*d)); oval = lambda k, g: K.hull((*(V(y, z) + B2 - d * (L_ - g)), g), (*(V(y, z) + B2 + d * (L_ - g)), g)).buffer(k)
    for e in yan:
        for t, k, mat in ((.0017, 0, 'rubber'), (.0021, -.0036, 'dark')):
            zon = oval(k, w); f = S.S(lambda q, t=t: govde.fn(q) - t, [0, zon.bounds[0] - .004, zon.bounds[1] - .004], [.05, zon.bounds[2] + .004, zon.bounds[3] + .004]); m = solid(S.cut(S.inter(f, S.slab(zon, .004, .06, .0008), k=.0010), govde.grow(-.0008), k=.0003), .0009)
            p.add(m if e > 0 else (m[0] * [-1, 1, 1], m[1] * [-1, 1, 1], m[2][:, ::-1]), mat, 3 if mat == 'rubber' else 2)


def frame():
    """Ana kadro: hidroform gövde, iki parça alt boru koruması, kablo ağızları, kafadaki amblem."""
    f = M.Part('frame'); f.add(solid(S.cut(BODY, S.cyl(X(o.bb, -.06), X(o.bb, .06), .0195), S.cyl(sp(.3750), sp(.4300), .0158), S.cyl(h(-.02), h(L + .02), .0200), k=.0006), .0016, half=True), 'paint')
    collars(f, o, HR0, HR1); F.headset(f, o, HR0, HR1, 'ano'); cups(f, o, HALF); races(f, P4, .0221, .0228, .0150)
    pad(f, .4750, .0230, -.0068, -.0085, .03, .0026)
    for e in (1, -1): f.add(M.bolt(X(P6, e * .0230), (e, 0, 0), .0078, h=.0026, kind='dome', seg=18), 'ano', 3)
    K.clamp(f, sp(TOP - .0130), sp(TOP), .0184, .0040, side=-1)
    agiz(f, BODY, .5540, .4200, (.90, .44))
    s = shapely.Polygon([(.0098, .0135), (-.0070, .0135), (-.0098, .0100), (-.0098, .0016), (-.0070, -.0022), (.0042, -.0022), (.0042, -.0078), (-.0098, -.0078), (-.0098, -.0135), (.0070, -.0135), (.0098, -.0100), (.0098, -.0016), (.0070, .0022), (-.0042, .0022), (-.0042, .0078), (.0098, .0078)])
    K.badge(f, o, S.cyl(h(0), h(L), HR0 - .0015), L * .50, shapely.Polygon([(-.0145, .021), (.0145, .021), (.0145, -.021), (-.0145, -.021)]).buffer(-.004).buffer(.004), s.buffer(-.0004).buffer(.0004), 'ano', 'alloy'); return f


# ---------------------------------------------------------------- alt kol
CSU = [(.0240, -.3560), (.0230, -.3370), (.0275, -.2400), (.0320, -.1420), (.0430, -.0680), (.0620, -.0420), (.0900, -.0200)]; CSD = [(-.0050, -.3780), (-.0140, -.3620), (-.0155, -.2400), (-.0160, -.1420), (-.0190, -.0680), (.0050, -.0370), (.0520, -.0060)]
CSP = K.fil([shapely.Polygon(np.vstack([Q.curve2(w_(CSU), 90), Q.curve2(w_(CSD), 90)[::-1]])).buffer(0), hull((*_1, .0215)), hull((*_2, .0165), (.0050, -.3500, .0170))], .0080)
CSX = field((*_1, .0342), (.045, -.045, .0372), (.012, -.068, .0452), (.008, -.112, .0480), (.006, -.170, .0530), (.005, -.240, .0618), (.005, -.310, .0705), (.007, -.350, .0738), (*_2, .0744))
CSW = field((*_1, .0068), (.045, -.045, .0064), (.012, -.068, .0064), (.008, -.112, .0074), (.006, -.170, .0078), (.005, -.240, .0074), (.005, -.310, .0060), (.007, -.350, .0044), (*_2, .0042))
CS = R(CSP, CSW, .0018).chamfer(.0100, .0036, to=2).boss(p2(P2), .0128, .0040).at(CSX)
EXIT = (.0040, -.3180, -1)


def arm():
    """Zincir kolu: ana milde iki ağız, sele borusunun arkasında köprü, dingilin önünde mafsal; sağda kaburgalı lastik."""
    a = M.Part('arm'); put(CS, a, 'paint', True)
    R(poly((.0780, -.0360, .004), (.0560, -.0540, .006), (.0300, -.0600, .008), (.0060, -.0590, .006), (.0120, -.0440, .006), (.0480, -.0330, .006)), .0400, .0024).put(a, 'paint', q=1.5)
    K.pivot(a, P1, .0410, .0165); races(a, P1, .0272, .0279, .0155); T = .0022; neg = lambda y, z: -CSX(y, z); base = lambda y, z: CS.half(y, z) + T
    lift = lambda e: [(y - e, q) for y, q in CSU[1:6]]; zone = shapely.Polygon(np.vstack([Q.curve2(w_(lift(.0065)), 60), Q.curve2(w_(lift(-.0200)), 60)[::-1]])); z = np.arange(-.0720, -.3280, -.0160)
    top = lambda q: max(c[0] for c in shapely.get_coordinates(CSP.intersection(shapely.LineString([(B2[0], B2[1] + q), (B2[0] + .1, B2[1] + q)])))) - B2[0]; teeth = [poly((top(q) - .0050, q - .0062, 0), (top(q) - .0050, q + .0062, 0), (top(q) + T + .0034, q + .0040, .0012), (top(q) + T + .0034, q - .0040, .0012)) for q in z]
    def ribs(y, zz): t = (zz - B2[1] + .0720) / .0160; return base(y, zz) + .0016 - np.maximum(np.abs(t - np.round(np.clip(t, -len(z) + 1, 0))) * .0160 - .0040, 0)
    R(shapely.unary_union([CSP.buffer(T).intersection(zone)] + teeth), base, .0010).add(ribs).at(neg).put(a, 'rubber', levels=(0, 1), q=2.4); R(CSP.buffer(T + .0012).intersection(zone), base, .0010).at(neg).put(a, 'rubber', levels=(2, 3)); return a


# ---------------------------------------------------------------- üst maşa
_q3, _qa = V(*_3), V(*_a); _u = M.unit(_qa - _q3); _n = V(-_u[1], _u[0]); LS = np.linalg.norm(_qa - _q3); ss = lambda t, n=0.0: tuple(_q3 + _u * t * LS + _n * n)  # t boyunca, n yukarı
SSM = [(.2491, -.0698), (.2380, -.0850), (.1520, -.2455), (.1110, -.3140), (.0540, -.4050), (.0290, -.4340)]
SSP = fil([Q.band(w_(SSM), [(0, .0172), (.10, .0182), (.45, .0196), (.80, .0196), (1, .0180)]), hull((*_3, .0168)), hull((*_a, .0190), (.0490, -.4100, .0120)), hull((*_a, .0175), (*_2, .0165)), hull((*_2, .0150), (.0400, -.3900, .0060), (.0480, -.4020, .0050))], .0090)
_s = lambda t, v: (*ss(t), v)
SSX = field(_s(-.02, .0392), _s(.06, .0400), _s(.16, .0442), _s(.28, .0500), _s(.45, .0595), _s(.65, .0720), _s(.80, .0802), _s(.90, .0838), _s(1, .0838), (*_2, .0842)); SSW = field(_s(-.02, .0044), _s(.06, .0048), _s(.16, .0058), _s(.28, .0068), _s(.45, .0072), _s(.65, .0064), _s(.80, .0050), _s(1, .0044), (*_2, .0040))
HOSE = b(*ss(.400, .0165), .0570)


def stay():
    """Üst maşa: üst borunun çizgisini dingile taşıyan iki dövme kol, arkada üçgen dropout. Dingili, fren ayağını ve aktarıcı kulağını taşır."""
    s = M.Part('stay'); line = [V(*ss(t, .002)) + B2 for t in (.06, .84)]; mk = lambda: R(SSP, SSW, .0016).ridge(*line, .10, .10).chamfer(.0075, .0032, to=2).boss(p2(P3), .0140, .0048)
    put(mk().boss(p2(ax), .0155, .0056).at(SSX, mk().dip(p2(P2), .0175, .0026)), s, 'paint', True)
    br = S.Tube([b(*ss(.205, .003), 0), b(*ss(.200, .003), .028), b(*ss(.185, .001), .0440)], [(0, .020), (1, .026)], [(0, .0115), (1, .015)], 3.0, n=40, up=(0, 1, 0), flat=False); s.add(solid(br.mirror(), .0014, half=True), 'paint')
    c, u, t = post_ears(o, CAL); x = c[0][0]; dr = lambda y, z: ax + V(0, y, z)
    ribs = fil([F.hull2([(c[0] - u * .0100, .0070), (b(*ss(.75, -.002)), .0085)]), F.hull2([(c[1] - u * .0062, .0060), (dr(.0060, .0330), .0080)]), F.chain2([(c[1] - u * .0070, .0045), ((c[0] + c[1]) / 2 - u * .0170, .0048), (c[0] - u * .0120, .0055)])], .0050)
    ears = [S.cyl(q - u * k_, q, .0078, round_=.0007) for q, k_ in zip(c, (.016, .0095))]
    s.add(solid(S.cut(S.union(S.slab(ribs, x - .0066, x + .0105, .0016), *ears, k=.003), *[S.cyl(q - u * .012, q + u * .01, .0031) for q in c], k=.0004), .0012), 'paint')
    K.pivot(s, P2, .0882, .0108); K.pivot(s, P3, .0442, .0125); s.both(M.rod(X(P3, .0318), X(P3, .0350), .0110, seg=20), 'steel', 1); s.both(M.rod(X(P2, .0784), X(P2, .0804), .0092, seg=20), 'ano', 1); K.grommet(s, HOSE, V(.10, *_n), V(0, *_u))
    s.add(M.rod(X(ax, -.0905), X(ax, .0900), .0060, seg=16), 'steel'); s.add(M.bolt(X(ax, .0892), (1, 0, 0), .0105, h=.0030, hexr=.0036, kind='dome'), 'ano')
    s.add(M.ring(X(ax, -.0915), X(ax, -.0880), .0135, .0070, 32), 'ano'); s.add(M.bolt(X(ax, -.0890), (-1, 0, 0), .0072, h=.0012, hexr=.0036, kind='flat'), 'ano', 1)
    Hn = dr(-.027, .010); s.add(M.plate(F.hull2([(dr(-.012, .003), .0110), (Hn, .0096)]).difference(F.disc2(Hn, .0045)), -(o.hub + .0090), -.0817, .0007), 'ano'); s.add(M.bolt(X(Hn, -.0880), (-1, 0, 0), .0060, kind='cap'), 'steel', 1); return s


# ---------------------------------------------------------------- salıncak
_m = lambda t: tuple(V(*_4) + (V(*_3) - V(*_4)) * t); RKX = .0284
RKP = fil([poly((.2750, -.0640, .004), (.2840, -.0090, .02), (.2935, .0860, .004), (.2620, .0960, .004), (.2510, .0720, .006), (.2410, .0480, .010), (.2160, .0320, .010), (.2180, .0140, .010), (.2290, -.0050, .02), (.2340, -.0500, .004)), hull((*_3, .0168)), hull((*_4, .0200)), hull((*_5, .0162))], .0080)


def rock():
    """Salıncak: sele borusunu iki yandan saran kalın sarı plaka; yanağı düz, kenarı yuvarlak pahlı, üç mafsalı iri siyah kapaklı."""
    r = M.Part('rock'); C = lambda y, z: np.full(np.shape(y), RKX);
    mk = lambda: R(RKP, .0058, .0018).chamfer(.0060, .0042, to=2); mk().boss(_4 + B2, .0178, .0066).boss(_5 + B2, .0130, .0064).boss(_3 + B2, .0130, .0060).at(C, mk()).put(r, 'paint', True, (0, 1), 1.8); mk().boss(_4 + B2, .0178, .0072, to=2).at(C).put(r, 'paint', True, (2, 3), 1.8)
    K.pivot(r, P4, .0350, .0155); K.pivot(r, P5, .0348, .0112); r.both(M.rod(X(P5, .0146), X(P5, .0230), .0098, seg=22), 'ano', 3); return r


BAKE = {'scale': 1.1}
def kol():
    """Sağ krank kolunun açık renk iri baskısı; kolun dış yüzünü (parts/drive.py crank_dolu xo) izler."""
    p = M.Part('kol'); xo = lambda z: np.interp(z, [0, .04, .08, .12, .165], [.0800, .0807, .0826, .0850, .0873]); g = marka.mark('x2', .0200); x0, y0, x1, y1 = g.bounds
    g = shapely.affinity.translate(shapely.affinity.scale(g, .058 / (x1 - x0), 1, origin=(0, 0)), .098 - (x0 + x1) / 2 * .058 / (x1 - x0), -(y0 + y1) / 2); g = g.intersection(shapely.box(.03, -.0125, .15, .0125)).buffer(0)
    v, n, t = M.plate(g, .0, .0007, bevel=.0, R=np.array([[-1, 0, 0], [0, 0, -1], [0, -1, 0]], float), o=np.zeros(3)); v = v.copy(); v[:, 0] -= xo(-v[:, 2]); c = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    p.add((v + o.bb, n, t if (c * n[t[:, 0]]).sum() > 0 else t[:, ::-1]), 'alloy', 1); return p


PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock, 'kol': kol}
def _open(a): """Lastik ve koyu parçalar sarı yüzde leke bırakmasın diye gölgeye katılmaz."""; return (*a[:2], a[2][~np.isin(a[3][a[2][:, 0]], [M.MATS.index(q) for q in ('rubber', 'dark')])], *a[3:])
OCCLUDERS = lambda P: dict.fromkeys(P, bake.Occluder([_open(p.arrays()) for p in P.values()]))
def FAR(P): """Uzak düzey kendi ağından gölgelenir: kaba köşe yakın ağın içinde kalınca kapkara çıkıyordu."""; return dict.fromkeys(P, {L_: bake.Occluder([_open(bake.level(p, L_)) for p in P.values()]) for L_ in (2, 3)})
def _p(B, y, z, e): return F.vec(B.surf(*(B2 + V(y, z)), e)[0])
TASLAK = lambda: [(BODY_SHAPE, lambda y, z: y * 0, (255, 0, 0, 255)), (CSP, lambda y, z: -CSX(y, z), (0, 0, 255, 255)), (SSP, lambda y, z: -SSX(y, z), (0, 120, 0, 255)), (RKP, lambda y, z: y * 0 - RKX, (120, 0, 160, 255))]  # fotoğrafın üstüne düşürülen çizgiler
META = {'ports': {k: [F.vec(surf(*q)[0]), [q[2] * .70, .15, .65]] for k, q in PORT.items()}, 'exit': {'rear': ['stay', F.vec(HOSE), F.vec([.12, _n[0] * .5 + _u[0], _n[1] * .5 + _u[1]])], 'gear': ['arm', _p(CS, *EXIT), [-.42, -.14, -.90]]},
        'caliper': CAL, 'caliperBone': 'stay', 'post': {'r': .0154, 'top': F.vec(sp(.4010)), 'dir': F.vec(V(0, *UP))}, 'shock': {'body': 'P5', 'pig': 1}}
LOOK = {'paint': ('#f0a800', .34, 0, 1), 'paintB': ('#141517', .4, 0, 1), 'weld': ('#d89600', .42, 0, .8), 'anoC': ('#1a1b1e', .32, .85, 0)}
VIEWS = lambda: F.side_views(o)
