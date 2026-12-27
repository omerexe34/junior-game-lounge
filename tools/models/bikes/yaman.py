"""Commensal FRX: 180 mm alüminyum freeride, iki teker de 29. Oyuncunun fotoğrafından ölçüldü: kameranın yeri iki jantın elipsinden çözüldü, borular ile
mafsallar o kameradan kadronun düzlemine geri izdüşürüldü (orta göbeğe göre [y, z], metre); çizgi değişecekse önce o noktalar değişir.
Kimliği: dümdüz ince üst boru, dirsekli sele direği, tacın altından göbeğe inip dipte öne kıvrılan alt boru, sırtında iki siyah koruma; yatık havalı amortisör,
siyah salıncak, dingile dek dümdüz uzanan üst kol, siyah kılıflı alçak zincir kolu. Dingil zincir kolundadır, üst kol onun kulağına bağlanır."""
import numpy as np
import shapely
import shapely.affinity
from jf import bake, hidroform as K, kalip as Q, marka, mesh as M, frame as F, sdf as S
from jf.frame import X
from jf.kabartma import Relief as R
import marks as yazilar
from parts import cockpit as C, disk as D
from jf.hidroform import V, _val, collars, cups, fil, post_ears, races, solid

ID = 'yaman'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6
L = o.head; HALF = .0415; HR0, HR1 = .0300, .0268; B2 = o.bb[1:]; ax = o.axR; CAL = 1.58
HB, HT_ = .0115, .0085; oh = F.load(ID); oh.h0, oh.h1, oh.head = h(HB), h(L + HT_), L + HT_ - HB  # boyalı kafa borusu fotoğraftaki gibi tacın üstünde başlar, üst tacın altına kadar çıkar
r2 = lambda p: p[1:] - B2; H = lambda d, f=0.0: tuple(r2(h(d, f))); p2 = lambda p: (p[1], p[2])
poly = lambda *q: K.poly(*q, o=B2); field = lambda *q: K.field(*[(p[0] + B2[0], p[1] + B2[1], p[2]) for p in q]); hull = lambda *q: K.hull(*[(p[0] + B2[0], p[1] + B2[1], p[2]) for p in q])
chain = lambda *q: K.chain(*[(p[0] + B2[0], p[1] + B2[1], p[2]) for p in q]); w_ = lambda pts: [tuple(np.array(p) + B2) for p in pts]

# ---------------------------------------------------------------- ana gövde: boruların ekseni ile yarı derinliği
TT = [(.6030, .4790), (.5660, .4200), (.5045, .3180), (.4144, .1725), (.3280, .0364), (.3050, .0010)]
DT = [H(.020, .0), (.5180, .4540), (.4770, .4085), (.4020, .3535), (.3320, .3030), (.2210, .2240), (.1555, .1765), (.1060, .1365), (.0640, .0960), (.0290, .0540), (.0, .0)]
ST = [(.4445, -.0565), (.4200, -.0445), (.3950, -.0325), (.3600, -.0140), (.3300, -.0010), (.3000, .0040), (.2500, .0015), (.2000, -.0050), (.1100, -.0160), (.0600, -.0170), (.0, -.0040)]
UP = V(.8987, -.4386); sp = lambda y: b(y, -.0565 - (y - .4445) * UP[1] / -UP[0])  # sele borusunun ekseni
DTB = Q.band(w_(DT), [(0, .030), (.12, .0230), (.25, .0208), (.6, .0206), (.78, .0204), (.9, .0218), (1, .0250)])


def side():
    """Gövdenin yan çizimi: kafa, üç boru ve mafsal ayakları; amortisörün gözüne oturan iki kulak ayrı plakadır."""
    tubes = [Q.band(w_(TT), [(0, .0270), (.16, .0218), (.45, .0184), (.75, .0172), (.93, .0166), (1, .0168)]), DTB, Q.band(w_(ST), [(0, .0186), (.12, .0200), (.25, .0214), (.5, .0222), (.75, .0225), (1, .0255)])]
    head = poly((*H(HB + .0005, HR0), 0), (*H(L + HT_ - .0005, HR1), 0), (*H(L + HT_ - .0005, -HR1), 0), (*H(HB + .0005, -HR0), 0)); knot = hull((.310, .0050, .0190), (.349, .0170, .0130), (.372, -.0170, .0180))
    ear = fil([K.hull((*P6[1:], .0125), (*(b(.348, .292)[1:]), .0060), (*(b(.236, .2170)[1:]), .0070))], .004); eye = K.hull((*P6[1:], .0170), (*(P6 + (P5 - P6) * .12)[1:], .0230))
    boyun = hull((.5450, .4350, .0120), (.5620, .4740, .0210))  # pencerenin ön ucu burada biter, hortum ağızları bu dolu yanaktadır
    foot = K.hull((*P4[1:], .0200), (*(b(.196, .194)[1:]), .0120), (*(b(.132, .150)[1:]), .0100))
    return K.fil([*tubes, head, knot, boyun, ear, foot, K.hull((*P1[1:], .0225)), hull((0, 0, .0245), (.030, -.010, .024))], .0060), eye


BODY_SHAPE, EYE = side()
W = field((*H(.02, .03), .012), (*H(.09, .03), .012), (*H(.06, .012), .024), (.590, .440, .0265), (.566, .420, .0245), (.5045, .318, .0205), (.4144, .1725, .0200), (.345, .060, .0190), (.310, .005, .0182), (.518, .452, .0290), (.545, .440, .0255), (.560, .465, .0270), (.477, .4085, .0265),
          (.402, .3535, .0250), (.332, .303, .0248), (.221, .224, .0250), (.1555, .1765, .0262), (.106, .1365, .0285), (.064, .096, .0320), (.029, .054, .0350), (0, 0, .0350), (.319, .2548, .0225), (.165, .146, .0215), (.300, .262, .0220),
          (.4445, -.0565, .0165), (.395, -.0325, .0180), (.360, -.014, .0180), (.300, .004, .0172), (.250, .0015, .0165), (.200, -.005, .0162), (.150, -.011, .0165), (.110, -.016, .0185), (.0826, -.0135, .0205), (.050, -.010, .0260))
DENT = poly((.3930, -.0290, .004), (.3480, .0150, .006), (.3250, .0010, .006), (.3560, -.0180, .010))  # sele direğinin dirseğindeki dövme çukur


def shell():
    """Hidroform boruların kaynakla birleştiği gövde: köşeleri yuvarlak, yanakları düz; dikişler taşlanmış."""
    core = Q.body(BODY_SHAPE, W, ((1.7, .0046), (.62, .0125)), k=.0055, crown=5)
    core = S.union(core, S.inter(S.cyl(oh.h(.0012), oh.h(oh.head - .0012), HR0, HR1), S.cyl(oh.h(.0016), oh.h(oh.head - .0016), .06)), k=.011); core = S.union(core, S.cyl(b(*ST[1]), sp(.4440), .0186), k=.008)
    core = S.union(core, S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0245, round_=.0018), S.cyl(X(P1, -.0262), X(P1, .0262), .0215, round_=.0014), S.cyl(X(P4, -.0278), X(P4, .0278), .0185, round_=.0014), k=.007)
    core = S.union(core, S.cyl(X(P6, -.0222), X(P6, .0222), .0122, round_=.0014), k=.008); dent = S.slab(DENT, .0166, .06, .0010); core = S.cut(core, dent, dent.mirror(), k=.0030)
    u = M.unit(P5 - P6); return S.cut(core, S.slab(EYE, -.0163, .0163, .0010), S.cyl(P6 + u * .0165, P6 + u * .0850, .0300, round_=.0060), k=.0014)  # iri gövdeli amortisörlere alt borunun sırtında sığ yatak


BODY = shell()
def surf(y, z, e):
    """Gövdenin yan yüzünde (göbeğe göre) y, z noktası ile normali."""
    x = np.linspace(.07, 0, 700); q = np.column_stack([x, np.full(700, y + B2[0]), np.full(700, z + B2[1])]); c = q[max(int(np.argmax(BODY.fn(q) < 0)) - 1, 0)]; n = M.unit(S.grad(BODY, c[None])[0]); return c * [e, 1, 1], n * [e, 1, 1]


PORT = {'rear': (.5530, .4540, 1), 'gear': (.5530, .4540, -1)}  # hortumların kadroya girdiği yerler (y, z, yan)
def bead(a, c, body, r=.0040, k=.0011):
    """Taşlanmış dikiş: doğru boyunca gövdenin yüzünü izleyen alçak sırt."""
    a, c = V(*a) + B2, V(*c) + B2; L_ = np.linalg.norm(c - a); u = (c - a) / L_
    return lambda y, z: body.half(y, z) + k - k * (((y - a[0]) * u[1] - (z - a[1]) * u[0]) / r) ** 2 - np.maximum(np.abs((y - a[0]) * u[0] + (z - a[1]) * u[1] - L_ / 2) - L_ / 2, 0) * 2


def put(B, p, mat, both=False, q=1.6, levels=(0, 1, 2, 3)):
    """Kabartmayı dört düzeyde ekler; oyunun yakın düzeyi vitrinden q kadar kaba kurulur, siluet ve kırım çizgileri aynı kalır."""
    B.put(p, mat, both, (0,), 1.6); B.put(p, mat, both, (1, 2, 3), q)


def pad(p, y0, y1, d0, d1, cutU, cutL):
    """Alt borunun karnındaki siyah koruma: eksenin altında kalan yanağı ve alt yüzü sarar, iki ucu verevdir. y0..y1: üst ve alt ucun yüksekliği, d: yanaktaki kenarın eksene uzaklığı."""
    C = Q.curve2(w_(DT), 240); T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; N = np.column_stack([-T[:, 1], T[:, 0]]); N *= np.sign(N[:, 1:2] - N[:, :1])
    y = C[:, 0] - B2[0]; i = np.flatnonzero((y < y0) & (y > y1)); s = np.linspace(0, 1, len(i)); d = d0 + (d1 - d0) * s; lead = np.maximum(1 - s / cutU, 0) * .016 + np.maximum(1 - (1 - s) / cutL, 0) * .016
    zone = shapely.Polygon(np.vstack([C[i] + N[i] * (d + lead)[:, None], (C[i] + N[i] * .045)[::-1]])).buffer(-.002).buffer(.002); T_ = .0026
    p.add(solid(S.cut(S.inter(BODY.grow(T_), S.slab(zone, -.08, .08, .0008), k=.0022), BODY.grow(-.0010), k=.0004), .0015, half=True), 'rubber')


def frame():
    """Ana kadro: tek kabartma gövde, amortisör kulakları, iki koruma, dipteki açık hortumlar."""
    f = M.Part('frame'); f.add(solid(S.cut(BODY, S.cyl(X(o.bb, -.06), X(o.bb, .06), .0195), S.cyl(sp(.4200), sp(.4700), .0158), S.cyl(h(-.02), h(L + .02), .0200), k=.0006), .0016, half=True), 'paint')
    collars(f, oh, HR0, HR1); F.headset(f, oh, HR0, HR1, 'ano'); f.add(M.lathe([(.0200, -.0060), (HR0 - .0015, -.0060), (HR0 - .0008, -.0050), (HR0 - .0008, HB - .0070), (.0200, HB - .0066)], h(0), o.up, 48), 'ano'); cups(f, o, HALF); races(f, P4, .0277, .0284, .0150)
    pad(f, .4720, .3130, -.0010, .0010, .14, .10); pad(f, .1760, .0060, .0040, .0060, .16, .30)
    for e in (1, -1): f.add(M.bolt(X(P6, e * .0220), (e, 0, 0), .0072, h=.0024, kind='dome', seg=18), 'ano', 3)
    K.clamp(f, sp(.4360), sp(.4480), .0186, .0040, side=-1); d = V(0, *M.unit(V(*DT[2]) - V(*DT[1])))
    for y, z, e in PORT.values(): K.grommet(f, *surf(y, z, e), d, L=.0190, r=.0066)
    for x, e, a in ((.011, .0, 0), (-.012, .006, .004)): f.add(M.sweep(S.curve([b(.1520 - a, .1500 - a, x), b(.1335 - a, .1230 - e, x), b(.1270 - a, .0800 - e, x * 1.5), b(.1080 - a, .0330 - e, x * 2.2), b(.0850, -.0060, x * 2.4)], 26), .0024, 10), 'rubber', 3)
    K.badge(f, oh, S.cyl(oh.h(0), oh.h(oh.head), HR0 + .0013, HR1 + .0013), L * .36, shapely.Polygon([(-.0130, .017), (0, .021), (.0130, .017), (.0130, -.007), (0, -.021), (-.0130, -.007)]).difference(shapely.Polygon([(-.0094, .0140), (0, .0171), (.0094, .0140), (.0094, -.0050), (0, -.0160), (-.0094, -.0050)])),
            shapely.Polygon([(-.0094, .0060), (0, -.0010), (.0094, .0060), (.0094, .0020), (0, -.0055), (-.0094, .0020)]), 'ano', 'ano'); return f


# ---------------------------------------------------------------- alt kol
_a, _q2 = tuple(r2(ax)), tuple(r2(P2))
CSP = fil([chain((*r2(P1), .0215), (.0500, -.0400, .0250), (.0180, -.0750, .0232), (.0045, -.1120, .0215), (.0020, -.2400, .0202), (.0000, -.3600, .0192), (.0010, -.4250, .0195), (*_a, .0195)), hull((*_a, .0195), (*_q2, .0158)), hull((*_q2, .0120), (.0080, -.4130, .0120))], .0150)
CSX = field((*r2(P1), .0342), (.050, -.040, .0372), (.026, -.070, .0420), (.008, -.110, .0462), (.002, -.170, .0520), (.002, -.250, .0650), (.0, -.330, .0775), (.0, -.390, .0832), (*_a, .0832), (*_q2, .0816))
CSW = field((*r2(P1), .0068), (.050, -.040, .0066), (.026, -.070, .0064), (.008, -.110, .0074), (.002, -.170, .0076), (.002, -.250, .0074), (.0, -.330, .0062), (.0, -.390, .0046), (*_a, .0044), (*_q2, .0030))
CS = R(CSP, CSW, .0016).chamfer(.0080, .0034, to=2).boss(p2(ax), .0150, .0056).at(CSX)
LIP = field((.02, -.05, .0010), (.02, -.45, .0010))
ZONE = poly((.050, -.4320, 0), (.0170, -.4180, .002), (.0040, -.3920, .003), (-.0190, -.4060, 0), (-.045, -.4060, 0), (-.045, -.1180, 0), (-.0190, -.1300, 0), (.0010, -.1540, .003), (.0240, -.1050, .003), (.050, -.0950, 0)); PANE = poly((.0090, -.1560, .001), (.0090, -.2410, .001), (-.0140, -.2600, .001), (-.0140, -.1750, .001))
HOSE = b(.0225, -.300, .0725)


def arm():
    """Zincir kolu: boyalı, ortası siyah kılıflı; ana milde iki ağız, sele direğinin arkasında köprü. Dingili, fren ayağını, aktarıcı kulağını ve üst kolun mafsalını taşır."""
    a = M.Part('arm'); put(CS, a, 'paint', True)
    R(poly((.066, -.040, .004), (.058, -.0660, .006), (.028, -.0740, .008), (.006, -.0720, .006), (.010, -.050, .006), (.036, -.040, .006)), .0405, .0024).put(a, 'paint', q=1.5)
    K.pivot(a, P1, .0410, .0170); races(a, P1, .0267, .0274, .0150); K.grommet(a, HOSE, V(0, 1, .02), V(0, .02, -1))
    neg = lambda y, z: -CSX(y, z); T = .0022; base = lambda y, z: CS.half(y, z) + T; top = lambda y, z: base(y, z) - .0010
    def shell(t, *lv, q=1.8): R(CSP.buffer(t).intersection(ZONE), base, .0012).chamfer(.0070, .0030, to=2).pocket(PANE, .0014, 2.0, to=1).at(neg).put(a, 'rubber', levels=lv, q=q)
    shell(T, 0, 1); shell(T + .0012, 2, 3, q=1.0); R(PANE.buffer(-.0010), .001, .0004).at(neg, R(PANE.buffer(-.0010), lambda y, z: CS.half(y, z) + T - .0002, .0004)).put(a, 'paint', levels=(0, 1, 2))
    c, u, t = post_ears(o, CAL); x = c[0][0]; dr = lambda y, z: ax + V(0, y, z)
    ribs = fil([F.hull2([(c[0] - u * .0080, .0068), (P2 + V(0, .002, .004), .0090)]), F.hull2([(c[1] - u * .0070, .0062), (dr(.0300, -.0060), .0080)]), F.hull2([(P2, .0100), (ax, .0140), (dr(.030, -.006), .0080)]), F.chain2([(c[1] - u * .0080, .0050), ((c[0] + c[1]) / 2 - u * .0180, .0052), (c[0] - u * .0110, .0060)])], .0050)
    ears = [S.cyl(q - u * k_, q, .0078, round_=.0007) for q, k_ in zip(c, (.016, .012))]; slab = S.slab(ribs, x - .0066, x + .0085, .0016)
    a.add(solid(S.cut(S.union(slab, *ears, k=.003), *[S.cyl(q - u * .012, q + u * .01, .0031) for q in c], k=.0004), .0012), 'paint')
    a.add(M.rod(X(ax, -.0905), X(ax, .0900), .0060, seg=16), 'steel'); a.add(M.bolt(X(ax, .0888), (1, 0, 0), .0105, h=.0030, hexr=.0036, kind='dome'), 'ano')
    a.add(M.ring(X(ax, -.0915), X(ax, -.0880), .0135, .0070, 32), 'ano'); a.add(M.bolt(X(ax, -.0890), (-1, 0, 0), .0072, h=.0012, hexr=.0036, kind='flat'), 'ano', 1)
    Hn = dr(-.027, .010); a.add(M.plate(F.hull2([(dr(-.012, .003), .0110), (Hn, .0096)]).difference(F.disc2(Hn, .0045)), -(o.hub + .0090), -.0817, .0007), 'ano'); a.add(M.bolt(X(Hn, -.0880), (-1, 0, 0), .0060, kind='cap'), 'steel', 1); return a


# ---------------------------------------------------------------- üst kol
_q3 = r2(P3); _u = M.unit(V(*_q2) - _q3); _n = V(-_u[1], _u[0]); LS = np.linalg.norm(V(*_q2) - _q3); ss = lambda t, n=0.0: tuple(_q3 + _u * t * LS + _n * n)
SSP = fil([chain((*_q3, .0222), (*ss(.10), .0221), (*ss(.24), .0220), (*ss(.60, .001), .0214), (*ss(.90, .001), .0196), (*_q2, .0165))], .02)
_s = lambda t, v: (*ss(t), v)
SSX = field(_s(-.02, .0456), _s(.06, .0456), _s(.16, .0470), _s(.27, .0510), _s(.45, .0620), _s(.65, .0750), _s(.85, .0850), _s(1, .0884))
SSW = field(_s(-.02, .0044), _s(.06, .0048), _s(.16, .0062), _s(.27, .0072), _s(.45, .0076), _s(.65, .0070), _s(.85, .0050), _s(1, .0030))


def stay():
    """Üst kol: salıncaktan dingilin kulağına dümdüz uzanan iki boru, önde ve arkada dövme uç, sele direğinin arkasında köprü."""
    s = M.Part('stay'); mk = lambda: R(SSP, SSW, .0022).chamfer(.0135, .0022, to=2).chamfer(.0070, .0046, to=2).boss(p2(P3), .0145, .0048).boss(p2(P2), .0125, .0034); bare = mk(); G = mk()
    for t in (.145, .905): G.add(bead(ss(t, -.026), ss(t, .026), bare, .0036, .0012), to=1)
    put(G.at(SSX), s, 'paint', True)
    br = S.Tube([b(*ss(.235, .004), 0), b(*ss(.230, .004), .030), b(*ss(.200, .002), .0470)], [(0, .020), (1, .026)], [(0, .0125), (1, .015)], 3.0, n=40, up=(0, 1, 0), flat=False); s.add(solid(br.mirror(), .0014, half=True), 'paint')
    K.pivot(s, P2, .0916, .0112); K.pivot(s, P3, .0502, .0125); s.both(M.rod(X(P3, .0400), X(P3, .0412), .0120, seg=20), 'steel', 1); return s


# ---------------------------------------------------------------- salıncak
_4, _5, _3 = P4[1:], P5[1:], P3[1:]; _w = lambda *q: poly(*[(y, z, r) for y, z, r in q])
RKP = fil([K.hull((*_3, .0150), (*_4, .0150)), K.hull((*_5, .0148), (*_3, .0145)), K.hull((*_5, .0140), (*(_4 * .55 + _3 * .45), .0110))], .016).union(shapely.Point(*_4).buffer(.0185)); RKP = fil([RKP], .006)
WIN = _w((.1745, .0160, .003), (.1745, .1200, .003), (.1520, .1280, .003), (.1520, .0190, .003)).difference(shapely.Point(*_4).buffer(.0200))


def rock():
    """Salıncak: sele direğini iki yandan saran siyah dövme plakalar; yanağında uzun cep ile ortasında açık pencere, amortisör gözü tepedeki kulakta."""
    r = M.Part('rock'); C = lambda y, z: np.full(np.shape(y), .0350); acik = RKP.difference(WIN.buffer(-.0048).buffer(.0014)); f = lambda: R(acik, .0050, .0010).chamfer(.0024, .0014, to=2)
    f().pocket(WIN, .0068, 2.4, to=2).boss(_4, .0170, .0062).boss(_5, .0125, .0052).at(C, R(acik, .0046, .0010)).put(r, 'link', True, q=1.8)
    K.pivot(r, P4, .0412, .0155); K.pivot(r, P5, .0402, .0102); r.both(M.rod(X(P5, .0146), X(P5, .0306), .0092, seg=22), 'ano', 3); return r


# ---------------------------------------------------------------- çatalın üstündekiler (araç çerçevesinde, gidon düz)
def bumper():
    """Taçların arasında, iç boruların üstündeki lastik tamponlar: gidon dibe dayanınca kadroyu korur."""
    p = M.Part('bumper')
    for e in (1, -1):
        c = h(.0470, o.legZ) + V(e * o.legX, 0, 0); p.add(M.lathe([(.0200, -.0125), (.0238, -.0118), (.0258, -.0090), (.0258, .0040), (.0236, .0062), (.0236, .0110), (.0202, .0122)], c, o.up, 32), 'rubber')
    return p


def fender():
    """Ön çamurluk: lastiğin sırtını izleyen ince plastik kabuk, önde kalkık, arkada bacakların ardında kıvrılıp genişler; köprüye altı bağla tutunur."""
    p = M.Part('fender'); A = np.radians(np.linspace(o.fend[0], o.fend[1], 40)); s = np.linspace(0, 1, 40); U = np.linspace(-1, 1, 17); T = .0016
    rad = o.R + .0120 + .016 * np.clip((.34 - s) / .34, 0, 1) ** 1.6 + .040 * np.clip((s - .52) / .48, 0, 1) ** 1.5; w = np.interp(s, [0, .05, .16, .36, .52, .80, .94, 1], [.026, .040, .046, .040, .0400, .052, .050, .030])
    arch = lambda u, sag: -sag * np.abs(u) ** 2.2
    def sheet(t):
        G = np.zeros((40, 17, 3))
        for i, a in enumerate(A): d = V(0, np.sin(a), np.cos(a)); G[i] = o.axF + d * (rad[i] + t) + V(1, 0, 0) * (U * w[i])[:, None] + d * arch(U, .0200)[:, None]
        return G
    top, low = sheet(T), sheet(0); n, m = top.shape[:2]; g = np.arange(n * m).reshape(n, m); q = np.stack([g[:-1, :-1], g[1:, :-1], g[1:, 1:], g[:-1, 1:]], -1).reshape(-1, 4); t = np.vstack([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    nr = M.unit(np.cross(np.gradient(top, axis=0), np.gradient(top, axis=1)).reshape(-1, 3)); nr *= np.sign((nr * (top.reshape(-1, 3) - o.axF)).sum(1))[:, None]
    for v, s_ in ((top, 1), (low, -1)):
        v = v.reshape(-1, 3); c = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); f = t if ((c * nr[t[:, 0]]).sum() > 0) == (s_ > 0) else t[:, ::-1]; p.add((v, nr * s_, f), 'plastic')
    rim_ = np.vstack([low[:, 0], low[-1, 1:], low[::-1, -1][1:], low[0, ::-1][1:]]); p.add(M.sweep(rim_, .0011, 5), 'plastic', 1); return p


def kol():
    """Sağ krank kolunun baskısı: kolu baştan başa dolduran, kenarında kesilen iri yazı, pedalın dibinde yatık küçük satırlar. Kolun dış yüzünü (parts/drive.py crank_dolu xo) izler."""
    p = M.Part('kol'); xo = lambda z: np.interp(z, [0, .04, .08, .12, .165], [.0800, .0807, .0826, .0850, .0873]); sc = shapely.affinity
    flat = shapely.Polygon([(.021, -.0098), (.045, -.0132), (.080, -.0138), (.115, -.0126), (.136, -.0090), (.146, -.0050), (.146, .0050), (.136, .0090), (.115, .0126), (.080, .0138), (.045, .0132), (.021, .0098)])
    big = marka.mark('descender', .0235); x0, y0, x1, y1 = big.bounds; big = sc.translate(sc.scale(big, .112 / (x1 - x0), 1, origin=(0, 0)), .025 + .056 - (x0 + x1) / 2 * .112 / (x1 - x0), -(y0 + y1) / 2 - .0022)
    son = shapely.unary_union([sc.translate(sc.rotate(marka.mark('descender', .0052), 38, origin=(0, 0)), .118 + .0072 * i, .0052 * (1 - i)) for i in range(3)]); kes = shapely.Polygon([(.104, .02), (.126, -.02), (.2, -.02), (.2, .02)])
    g = shapely.unary_union([big.difference(kes.buffer(.0012)), son.intersection(kes)]).intersection(flat).buffer(0); v, n, t = M.plate(g, .0, .0007, bevel=.0, R=np.array([[-1, 0, 0], [0, 0, -1], [0, -1, 0]], float), o=np.zeros(3))
    v = v.copy(); v[:, 0] -= xo(-v[:, 2]); c = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); t = t if (c * n[t[:, 0]]).sum() > 0 else t[:, ::-1]; p.add((v + o.bb, n, t), 'alloy', 1); return p


def sele():
    """Fotoğraftaki freeride selesi: dolgun yanaklı, sırtı ortada çukur, burnu tombul ve kalkık; yanağında beyaz ad. Milimetre, sele borusunun kelepçesine göre (parts/cockpit.py çerçevesi)."""
    p = M.Part('sele')
    plan = [(0, -122), (20, -124), (42, -122), (58, -112), (66, -94), (67, -74), (61, -50), (50, -26), (40, 2), (33, 34), (29, 66), (26.5, 96), (23, 122), (15, 140), (0, 146)]
    spine = [(-124, 2), (-108, 5.5), (-82, 4.5), (-48, 1), (-12, 0), (24, 2), (58, 7.5), (90, 11.5), (112, 11), (130, 6), (146, -4)]
    s = C.Cushion(plan, spine, [(-124, 10), (-90, 11), (-50, 12), (0, 12), (60, 11), (110, 10), (146, 8)], [(-124, -10), (-106, -17), (-62, -23), (0, -24), (55, -22), (100, -18), (130, -16), (146, -16)],
                  [(-124, -3), (-90, -8), (-50, -10), (0, -9), (60, -7), (146, -1)], None, None, 2.6, .10, 9)
    f = C.saddle_base(p, s, socket=((31, -25, -70), (34, -16, -90), (0, -18, 110)))
    k = 9.0 / 200; ad = shapely.affinity.scale(yazilar.kare('SGD', 170, 34, .18, 42), k, k, origin=(0, 0)); x0, y0, x1, y1 = ad.bounds; ad = shapely.affinity.rotate(shapely.affinity.translate(ad, -(x0 + x1) / 2, -(y0 + y1) / 2), 3, origin=(0, 0))
    for e in (1, -1):
        g = shapely.unary_union([ad]); g = g if e < 0 else shapely.affinity.scale(g, -1, 1, origin=(0, 0)); g = shapely.affinity.translate(g, 88, -1.5); amb = shapely.Point(-66, -9).buffer(6.4, 8).difference(shapely.box(-68.6, -12.6, -66.8, -7.2)).difference(shapely.box(-65.2, -10.8, -63.4, -5.4))
        for q, m in ((g, 'alloy'), (amb, 'alloy')): p.add(_yanak(f, q, e), m, 1)
    C.rails(p, [(8, -18, 112), (13, -23, 94), (20, -31, 62), (22, -34, 32), (22, -34, 0), (22, -34, -32), (25, -32, -52), (31, -26, -72), (33.5, -19, -87)], mat='ano'); C.seat_head(p, -34, 6.7); return p


def _yanak(f, g, e):
    """Yazıyı selenin yanağına yatırır: çizimdeki her nokta yandan (x) içeri yürütülüp yastığın yüzüne oturur."""
    v, n, t = M.plate(shapely.affinity.scale(g, .001, .001, origin=(0, 0)), .0, .0002, bevel=.0); k = np.unique(t[(n[t][:, :, 0] > .9).all(1)]); at = -np.ones(len(v), int); at[k] = np.arange(len(k)); t = at[t[(n[t][:, :, 0] > .9).all(1)]]
    q = np.stack([np.full(len(k), e * .080), v[k, 2], v[k, 1]], 1)
    for _ in range(60): q[:, 0] -= e * np.clip(np.asarray(f(q)).ravel(), 0, .01) * .8
    d = 2e-4; N = np.stack([np.asarray(f(q + d * a)).ravel() - np.asarray(f(q - d * a)).ravel() for a in np.eye(3)], 1); N = M.unit(N); q = q + N * .0004
    c = np.cross(q[t[:, 1]] - q[t[:, 0]], q[t[:, 2]] - q[t[:, 0]]); t = t if (c * N[t[:, 0]]).sum() > 0 else t[:, ::-1]; return q, N, t


def disk():
    """Fotoğraftaki 203 mm disk: tek parça parlak çelik, geniş halkasında çapraz dizili yuvarlak delikler, geriye yatık sekiz kol."""
    p = M.Part('disk'); Ro, w = 101.5, 17.0
    for l in range(4):
        e = (84, 56, 32, 14)[l]; core = D.circle(Ro - w, e); T = 2 * np.pi; A = np.radians
        arms = [D.stroke(D.arc_path(26, a, Ro - w + 3, a - A(38), (9, 5, 3, 2)[l]), 9.0, 6.4, 1 if l > 1 else 3) for a in np.arange(8) * T / 8]; web = D.U([D.circle(33, (48, 24, 14, 6)[l])], arms, [D.circle(Ro, e).difference(core)])
        if l < 2: web = D.fillet(web, 3.0, (4, 1)[l]).difference(D.circle(D.BORE, (32, 10)[l])).simplify((0, .16)[l])
        spot = [(3.6, -5.6), (7.2, -2.6), (10.8, .4), (14.0, 3.4), (4.2, 3.2), (8.4, 6.6), (13.2, -6.4)]; dot = lambda r, n: [D.disc(D.P2(Ro, -a, q), r, n) for a, q in spot]
        D.ring(p, web, core, D.around(dot(1.75, (8, 5)[min(l, 1)]), 20) if l < 2 else [], Ro, w, l, D.around(dot(2.0, (5, 4, 4, 3)[l]) if l < 3 else [D.disc(D.P2(Ro, -8, 0), 5, 4)], 20 if l < 3 else 10), 14); D.bolts(p, D.HT, l)
    return p


BAKE = {'scale': 1.25}
PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock, 'bumper': bumper, 'fender': fender, 'kol': kol, 'sele': sele, 'disk': disk}
def _open(a): """Lastik ve koyu parçalar geniş beyaz yüzde leke bırakmasın diye gölgeye katılmaz."""; return (*a[:2], a[2][~np.isin(a[3][a[2][:, 0]], [M.MATS.index(q) for q in ('rubber', 'dark')])], *a[3:])
OWN = lambda P: {n: D.Shade(P[n]) if n == 'disk' else bake.Occluder([P[n]]) for n in ('sele', 'disk') if n in P}  # kendi çerçevesinde duran parçalar kadrodan gölge almaz
OCCLUDERS = lambda P: {**dict.fromkeys(P, bake.Occluder([_open(p.arrays()) for n, p in P.items() if n not in ('sele', 'disk')])), **OWN(P)}
class Acik:
    """Uzak düzeyin seyrek köşesinde gölge bütün boruya yayılır, beyaz boya is tutmuş gibi durur: gölge hafifletilir."""
    def __init__(self, parts): self.all = bake.Occluder(parts)
    def ao(self, *a): return .62 + .38 * self.all.ao(*a)


def FAR(P): return {**dict.fromkeys(P, {L_: Acik([_open(bake.level(p, L_)) for n, p in P.items() if n not in ('sele', 'disk')]) for L_ in (2, 3)}), **{n: {L_: q for L_ in (2, 3)} for n, q in OWN(P).items()}}
def _p(B, y, z, e): return F.vec(B.surf(*(B2 + V(y, z)), e)[0])
META = {'ports': {k: [F.vec(surf(*q)[0]), [q[2] * .70, .30, .62]] for k, q in PORT.items()}, 'exit': {'rear': ['arm', F.vec(HOSE), [.0, .55, -.60]], 'gear': ['arm', _p(CS, -.004, -.405, -1), [-.45, -.45, -.60]]},
        'caliper': CAL, 'caliperBone': 'arm', 'post': {'r': .0157, 'top': F.vec(sp(.4480)), 'dir': F.vec(V(0, *UP))}, 'shock': {'body': 'P6', 'pig': -1}}
LOOK = {'paint': ('#e8edf1', .32, 0, 1), 'paintB': ('#141517', .4, 0, 1), 'weld': ('#e8edf1', .42, 0, .8), 'anoC': ('#1a1b1e', .32, .85, 0)}
VIEWS = lambda: F.side_views(o)
