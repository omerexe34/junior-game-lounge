"""DR Ibex: 170/160 mm enduro, 29/27.5, hidroform alüminyum, dört mafsallı arka üçgen.
Kimliği: kafa borusundan sele kümesine tek düz çizgi inen üst boru, hemen altında ona koşut yatan amortisör, sele borusunu iki
yandan saran çatal (yoke) ile önünden dolanan dövme salıncak, 82 mm derin keskin sırtlı alt boru, kauçuk zırhlı dip."""
import numpy as np
import shapely
from jf import bake, hidroform as K, sdf as S, mesh as M, frame as F, marka
from jf.frame import X
from jf.kabartma import Relief as R
from jf.hidroform import V, _val, badge, bead, clamp, collars, crisp, cups, drops, fil, fillet, inset, post_ears, races, scoop, solid  # noqa: F401 (taklaci.py buradan alır)

ID = 'poyraz'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6
L = o.head; HALF = .0415; HR0, HR1 = .0287, .0252; B2 = o.bb[1:]; ax = o.axR
r2 = lambda p: p[1:] - B2  # araç noktası -> orta göbeğe göre (y, z)
H = lambda d, f=0.0: r2(h(d, f)); poly = lambda *q: K.poly(*q, o=B2); hull = lambda *q: K.hull(*[(p[0] + B2[0], p[1] + B2[1], p[2]) for p in q]); chain = lambda *q: K.chain(*[(p[0] + B2[0], p[1] + B2[1], p[2]) for p in q])
field = lambda *q: K.field(*[(p[0] + B2[0], p[1] + B2[1], p[2]) for p in q])

# ---------------------------------------------------------------- çizgiler
SL = .364; st = lambda y, d=0.0: .044 - SL * y + d * np.hypot(1, SL); sp = lambda y: b(y, st(y)); SDIR = M.unit(V(0, 1, -SL))  # sele borusu: BB'nin önünden geçer, lastiğe yer açar
T0 = H(L - .003, -.018); TAN = np.tan(np.radians(26)); top = lambda z, d=0.0: T0[0] - TAN * (T0[1] - z) - d  # üst borunun sırtı
D1, D2, D3 = H(.004, -.060), V(.060, .106), V(-.031, .010); UP = (K.off(D2, D1, .066)[0], K.off(D2, D1, .078)[1]); up = lambda z: K.on(UP, z)  # alt borunun alt kenarı, üst kenarı
SA = M.unit(P6 - P5); SN = V(0, SA[2], -SA[1]); YL = .120; sa = lambda t, n=0.0: P5 + SA * t + SN * n  # amortisör ekseni; YL: çatalın boyu
FOOT = K.fil([K.hull((*P6[1:], .0145), (*b(top(.142, .036), .142)[1:], .005), (*b(top(.194, .037), .194)[1:], .006))], .006)  # amortisör ayağı: üst borudan sarkan üçgen


def side():
    """Ana gövdenin yan silueti: kafa borusu, üst boru, sele borusu ve alt boru tek dış çizgi; ortada pencere. Üst boru amortisörün üstünde incelir: hava kutusu dipte de boruya değmez."""
    out = poly((*H(L - .003, .0), 0), (*T0, .003), (top(-.080), -.080, .02), (.345, st(.345, -.006), .004), (.300, st(.300, -.006), .02), (.262, st(.262, -.020), .03), (.170, st(.170, -.0215), .10),
               (.075, -.020, .03), (.028, -.0265, .02), (-.022, -.022, .022), (*D3, .045), (*D2, .30), (*D1, .045), (*H(.006, -.024), .012), (*H(.001, -.018), 0), (*H(.001, .0), 0))
    head = poly((*H(.0005, HR0), 0), (*H(L - .0005, HR1), 0), (*H(L - .0005, -HR1), 0), (*H(.0005, -HR0), 0)); mast = poly((.3745, st(.3745, -.0181), 0), (.3745, st(.3745, .0181), 0), (.20, st(.20, .0181), 0), (.20, st(.20, -.0181), 0))
    win = poly((top(-.064, .0270), -.064, .012), (top(.128, .0310), .128, .03), (top(.186, .0525), .186, .03), (*K.meet(((top(-.064, .040), -.064), (top(.30, .058), .30)), UP), .013), (up(.086), .086, .05), (.092, .037, .014), (.140, st(.140, .0225), .030), (.262, st(.262, .0195), .05), (.300, st(.300, .010), .02))
    web = FOOT.difference(K.hull((*(P6 - SA * .030)[1:], .0235), (*P6[1:], .0165), (*(P6 + SA * .004)[1:], .0165)))  # göz çevresi boş: iki yanını kulaklar örter
    return K.fil([out.difference(win), web, head, mast], .010)


# yarı en: kafada geniş, üst boru belde ince; orta göbekte yayvan, ana milde kollara yer bırakacak kadar dar
W = field((*H(.05, .034), .0060), (*H(.05, .016), .0170), (*H(.10, .034), .0060), (*H(.0, .034), .0060), (.60, .47, .0262), (.52, .45, .0275), (.55, .33, .0232), (.50, .22, .0216), (.44, .205, .0216), (.40, .19, .0216), (.45, .12, .0202), (.40, .02, .0190), (.36, -.07, .0186), (.43, .40, .0290), (.33, .31, .0296), (.23, .235, .0300), (.14, .165, .0315), (.07, .105, .0335), (.00, .040, .0350), (-.02, .0, .0350),
          (.052, .014, .0234), (.052, -.012, .0238), (.080, .012, .0238), (.052, .038, .0245), (.115, .03, .0262), (.150, .010, .0235), (.190, -.03, .0205), (.250, -.05, .0190), (.300, -.07, .0180), (.38, -.10, .0170))
_u = lambda q: field(*[(y, z, v) for (y, z), v in q]); _tt = [(.60, .47), (.50, .22), (.40, .02), (.36, -.07)]; _dt = [(.47, .42), (.33, .31), (.23, .235), (.14, .165), (.05, .09), (-.01, .02)]; _sf = [(.100, .0), (.150, .0), (.216, -.0386), (.30, -.07)]
_ft = [(.405, .180), (.425, .190), (.43, .155), (.455, .235)]; CD = _u([(q, .0060) for q in _ft] + [(q, .0125) for q in _tt] + [(q, .0185) for q in _dt] + [(q, .0110) for q in _sf]); CC = _u([(q, .0030) for q in _ft] + [(q, .0085) for q in _tt] + [(q, .0135) for q in _dt] + [(q, .0070) for q in _sf])
p2 = lambda p: (p[1], p[2])
_du = M.unit(D1 - D2); _dn = V(_du[1], -_du[0]); at_dt = lambda t, n: D2 + _du * t + _dn * n  # alt boru: boy (m, dipten) ve alt kenardan yükseklik
_c = K.meet(((top(-.064, .040), -.064), (top(.30, .058), .30)), UP); VA, VB = _c + V(-.004, -.006) + B2, H(L * .52, -.034) + B2; VL = shapely.LineString([VA, VB]); _vu = M.unit(VB - VA)  # pencerenin köşesinden kafaya giden vadi: üst boru ile alt boru iki ayrı hacim okunur


def valley(y, z):
    t = ((y - VA[0]) * _vu[0] + (z - VA[1]) * _vu[1]) / np.linalg.norm(VB - VA); n = np.abs((y - VA[0]) * _vu[1] - (z - VA[1]) * _vu[0]); return _val(W, y, z) - np.interp(t, [-.10, .06, .50, 1.1, 1.6], [-.004, .0006, .0092, .0062, .0030]) + .30 * n  # pencerede sıfırdan başlar, kör uç bırakmaz


RA, RB = at_dt(-.10, .0385) + B2, at_dt(.60, .0445) + B2; _ru = M.unit(RB - RA)  # alt borunun sırtı
def flank(y, z):
    """Alt borunun yanağı sırttan iki yana kırılır: üstü göğe, altı yere bakar. Sırttan uzakta (üst boru, sele borusu) kesmez."""
    n = (y - RA[0]) * _ru[1] - (z - RA[1]) * _ru[0]; return _val(W, y, z) - np.interp(n, [-.045, 0, .034, .090], [.0104, 0, .0040, 0])


FLUTE = shapely.Polygon([at_dt(*q) + B2 for q in ((-.012, .024), (.060, .025), (.070, .044), (.004, .044))]).buffer(-.004).buffer(.004)  # dipteki dövme oluk
BODY = R(side(), W, .0024).cut(flank, shapely.LineString([RA, RB])).chamfer(CD, CC).pocket(FLUTE, .0030, 1.0, to=2).cut(valley, VL, to=2).tube(p2(h(0)), p2(h(L)), HR0, .012, HR1).tube(p2(sp(.17)), p2(sp(.3745)), .0181, .010).boss(p2(o.bb), .0245, HALF, to=3).boss(p2(P1), .0185, .0262).boss(p2(P4), .0172, .0218)
_pt, _pd = at_dt(.553, .060), at_dt(.528, .066); PORT = {'rear': (*_pt, 1), 'gear': (*_pt, -1), 'drop': (*_pd, -1)}  # hortumların kadroya girdiği yerler (y, z, yan)


def put(B, p, mat, both=False, q=1.7):
    """Kabartmayı dört düzeyde ekler; oyunun yakın düzeyi vitrinden q kadar kaba kurulur, siluet ve kırım çizgileri aynı kalır."""
    B.put(p, mat, both, (0,), 1.6); B.put(p, mat, both, (1, 2, 3), q)


def lugs(axis, body, z0, z1, pitch, wide, base, rise, up_, side=1):
    """Kauçuk zırhın yanaktaki basamakları: kenara dik, yukarı doğru eriyen keskin sırtlar."""
    a, c = axis; u = M.unit(c - a); n = V(u[1], -u[0]) * side
    def g(y, z): t = (y - a[0]) * u[0] + (z - a[1]) * u[1]; d = (y - a[0]) * n[0] + (z - a[1]) * n[1]; e = np.abs((t - z0) - np.round(np.clip((t - z0) / pitch, 0, round((z1 - z0) / pitch))) * pitch); return body(y, z) + base + rise - np.maximum(e - wide / 2, 0) * 1.1 - np.maximum(d - up_, 0) * .25
    return g


def frame():
    """Ana kadro: tek kabartma gövde; amortisör kulakları üst borunun altında, dipte kauçuk zırh."""
    f = M.Part('frame'); put(BODY, f, 'paint')
    R(FOOT, .00315, .0010).chamfer(.0058, .0018, to=1).boss(p2(P6), .0098, .0036).at(lambda y, z: .0183).put(f, 'paint', both=True)  # göze oturan iki kulak, gövdeyle aynı yüzde
    collars(f, o, HR0, HR1); F.headset(f, o, HR0, HR1, 'anoC'); cups(f, o, HALF); races(f, P4, .0216, .0223, .0140)
    K.badge(f, o, S.cyl(h(0), h(L), HR0 - .0015), L * .50, shapely.Polygon([(-.0165, .0105), (.0165, .0105), (.0130, -.0110), (-.0130, -.0110)]).buffer(.0018), marka.mark('dr', .0125), 'ano', 'alloy')
    # kauçuk zırh: alt borunun karnı ve orta göbeğin altı; basamakları yanağa kadar çıkar
    zone = poly((-.07, -.022, 0), (-.012, -.018, .010), (.012, .018, .03), (.070, .092, .10), (.150, .170, .006), (.118, .200, .006), (-.07, .10, 0)); axis = [B2 + q for q in (D2, D1)]; T = .0028; u = M.unit(axis[1] - axis[0]); n = V(u[1], -u[0])
    steps = [shapely.Polygon([axis[0] + u * (t + a) + n * d for a, d in ((-.0062, .004), (-.0040, -T - .0016), (.0040, -T - .0016), (.0062, .004))]) for t in np.arange(-.055, .058, .016)]
    shape = shapely.unary_union([side().buffer(T).intersection(zone)] + [q.intersection(zone) for q in steps])
    R(shape, lambda y, z: BODY.half(y, z) + T, .0012).add(lugs(axis, BODY.half, -.055, .057, .016, .0080, T, .0016, .016)).put(f, 'rubber', levels=(0, 1), q=2.3); R(side().buffer(T + .0008).intersection(zone), lambda y, z: BODY.half(y, z) + T, .0012).put(f, 'rubber', levels=(2, 3))
    # matara yuvaları, amortisör cıvatası, sele kelepçesi, kablo girişleri
    for z in (.175, .239): c = b(up(z), z); f_ = V(0, *M.unit(V(1, -(UP[1] - UP[0])[0] / (UP[1] - UP[0])[1]))); K.boss(f, c + f_ * .0002, f_)
    for e in (1, -1): f.add(M.bolt(X(P6, e * .0218), (e, 0, 0), .0082, h=.0024, kind='dome', seg=18), 'steel', 3)
    clamp(f, sp(.3640), sp(.3755), .0181, .0042, side=1); d = M.unit(V(0, D2[0] - D1[0], D2[1] - D1[1]))
    for y, z, e in PORT.values(): K.grommet(f, *BODY.surf(*(B2 + V(y, z)), e), d)
    return f


# ---------------------------------------------------------------- arka
CSP = K.fil([chain((*r2(P1), .0250), (.0415, -.036, .0262), (.0275, -.090, .0262), (.0155, -.165, .0232), (.0060, -.260, .0195), (.0000, -.345, .0160), (*r2(P2), .0142))], .06)
CSX = field((.052, .014, .0342), (.045, -.022, .0355), (.034, -.050, .0400), (.026, -.085, .0440), (.014, -.150, .0502), (.004, -.235, .0605), (-.001, -.322, .0724), (-.002, -.3665, .0774), (-.003, -.392, .0776))
CSW = field((.052, .014, .0068), (.034, -.050, .0068), (.026, -.085, .0066), (.014, -.150, .0074), (.004, -.235, .0072), (-.001, -.322, .0058), (-.002, -.3665, .0038), (-.003, -.392, .0038))
CS = R(CSP, CSW, .0016).chamfer(.0115, .0040, to=2).boss(p2(P2), .0118, .0039).at(CSX)
EXIT = {'rear': (.0245, -.205, 1), 'gear': (.0000, -.318, -1)}


def arm():
    """Zincir kolu: önde 52 mm derin, ana milde iki ağız, sele borusunun arkasında köprü; sağda kaburgalı lastik."""
    a = M.Part('arm'); put(CS, a, 'paintB', True)
    R(poly((.060, -.040, .004), (.055, -.0640, .006), (.030, -.0700, .008), (.016, -.0680, .006), (.018, -.050, .006), (.034, -.040, .006)), .0430, .0024).put(a, 'paintB', q=1.5)
    K.pivot(a, P1, .0410, .0158); races(a, P1, .0267, .0274, .0150)
    # zincir koruması: sağ kolun üstünü ve iki yüzünün üst yarısını saran kaburgalı kalıp
    ln = [V(.0275, -.075) + B2, V(.0010, -.312) + B2]; u = M.unit(ln[1] - ln[0]); n = V(u[1], -u[0]) * -1; n = n if n[0] > 0 else -n; T = .0020; at = lambda t, d: ln[0] + u * t + n * d; Z = np.linalg.norm(ln[1] - ln[0])
    zone = shapely.Polygon([at(-.004, .06), at(-.004, .012), at(.006, -.008), at(Z - .010, -.006), at(Z + .004, .004), at(Z + .004, .06)]).buffer(-.003).buffer(.003)
    tops = [shapely.Polygon([at(t + q, .010) for q in (-.0062, .0062)] + [CSP_top(t + q, u, ln[0], n, T + .0026) for q in (.0040, -.0040)]) for t in np.arange(.014, Z - .008, .0175)]
    shape = shapely.unary_union([CSP.buffer(T).intersection(zone)] + tops); ribs = lambda y, z: (lambda t, d: CS.half(y, z) + T + .0015 - np.maximum(np.abs(t - .014 - np.round(np.clip((t - .014) / .0175, 0, 12)) * .0175) - .0040, 0) * 1.0 - np.maximum(.004 - d, 0) * .5)((y - ln[0][0]) * u[0] + (z - ln[0][1]) * u[1], (y - ln[0][0]) * n[0] + (z - ln[0][1]) * n[1])
    neg = lambda y, z: -CSX(y, z); base = lambda y, z: CS.half(y, z) + T
    R(shape, base, .0010).add(ribs).at(neg).put(a, 'rubber', levels=(0, 1), q=2.4); R(CSP.buffer(T + .0012).intersection(zone), base, .0010).at(neg).put(a, 'rubber', levels=(2, 3)); return a


def CSP_top(t, u, o_, n, d):
    """Zincir kolunun üst kenarında, kol boyunca t'deki noktanın d kadar dışı."""
    q = shapely.LineString([o_ + u * t, o_ + u * t + n * .08]).intersection(CSP); return np.array(q.coords[-1]) + n * d


DSX = field((*r2(P3), .0393), (.262, -.190, .0400), (.225, -.228, .0445), (.170, -.283, .0540), (.110, -.343, .0670), (.062, -.390, .0765), (.009, -.438, .0798), (-.003, -.390, .0845))
DSW = field((*r2(P3), .0041), (.262, -.190, .0046), (.225, -.228, .0058), (.170, -.283, .0062), (.110, -.343, .0056), (.062, -.390, .0046), (.009, -.438, .0055), (-.003, -.390, .0027))


def stay():
    """Üst kol: iki düz dövme lama, dingilde dropout. Dingili, fren ayağını ve aktarıcı kulağını taşır."""
    s = M.Part('stay'); q3, qa, q2 = r2(P3), r2(ax), r2(P2); k = lambda t, n=0.0: (q3[0] + (qa[0] - q3[0]) * t - n * .734, q3[1] + (qa[1] - q3[1]) * t + n * .679)
    P = K.fil([hull((*q3, .0166), (*k(.16, .0035), .0196)), hull((*k(.16, .0035), .0196), (*k(.36, .0060), .0186)), hull((*k(.36, .0060), .0186), (*k(.60, .0045), .0158)), hull((*k(.60, .0045), .0158), (*k(.84, .0005), .0134)), hull((*k(.84, .0005), .0134), (*qa, .0190)), hull((*qa, .0175), (*q2, .0138)), hull((*k(.80, -.004), .0100), (*q2, .0125))], .018).difference(hull((.052, -.384, .0052), (.026, -.402, .0058), (.030, -.412, .0040)))
    oluk = hull((*k(.150, .0045), .0088), (*k(.36, .0068), .0080)).union(hull((*k(.36, .0068), .0080), (*k(.735, .0025), .0042))).buffer(.004).buffer(-.004)
    shell = lambda: R(P, DSW, .0014).chamfer(.0084, .0034, to=2).boss(p2(P3), .0128, .0041)
    shell_ = shell().pocket(oluk, .0020, 1.1, to=2).boss(p2(ax), .0150, .0060).at(DSX, shell().boss(p2(ax), .0110, .0057).dip(p2(P2), .0165, .0028)); put(shell_, s, 'paint', True)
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


RKX = field((*r2(P4), .0267), (.236, -.080, .0288), (*r2(P5), .0327), (.262, -.146, .0322), (*r2(P3), .0305), (.290, -.180, .0305))


def edged(r, P, w, C, holes, bosses):
    """Gümüş dövme parça: freze cepli, mafsal başları göbekli, pahı çepeçevre ışık tutar."""
    f = lambda: R(P, w, .0008).chamfer(.0044, .0024, to=2); g = f()
    for q in holes: g.pocket(q, .0030, 1.4, to=2)
    for c, rad, h_ in bosses: g.boss(c, rad, h_)
    g.at(C, f()); g.put(r, 'steel', True, (0,), 1.8); g.put(r, 'steel', True, (1, 2), 2.2); R(P, w, .0010).at(C).put(r, 'steel', True, (3,), 1.6)


def rock():
    """Salıncak: sele borusunun iki yanında dövme bumerang; amortisör çatalını ortasından iter."""
    r = M.Part('rock'); R3, R4, R5 = .0164, .0226, .0178; q3, q4, q5 = P3[1:], P4[1:], P5[1:]
    out = K.fil([K.hull((*q4, R4), (*q5, R5)), K.hull((*q5, R5), (*q3, R3)), K.hull((*(q4 * .62 + q5 * .38), .0215), (*(q5 + V(.0060, .002)), .0190), (*(q5 * .55 + q3 * .45 + V(.0030, .002)), .0165))], .080)
    cep = K.inset(out, .0072, .0030, shapely.Point(*q4).buffer(.0212), shapely.Point(*q5).buffer(.0158), shapely.Point(*q3).buffer(.0154))
    edged(r, out, .0043, RKX, list(shapely.get_parts(cep)), [(q4, R4 - .0036, .0050), (q5, .0134, .0050), (q3, .0124, .0049)])
    name = marka.mark('ibex', .0112); t = M.unit(q4 - q5); c = q4 * .52 + q5 * .48; x0 = float(np.ravel(RKX(V(c[0]), V(c[1])))[0])
    for e in (1, -1):  # cebin dibinden yükselen freze yazı, iki yanda da kolun boyunca soldan sağa okunur
        d = V(0, *(t if t[1] * e < 0 else -t)); n_ = V(e, 0, 0); r.add(M.plate(name, x0 + .0004, x0 + .0043, bevel=.0004, R=np.stack([n_, d, np.cross(n_, d)], 1), o=X(V(0, *c), 0)), 'ano', 2)
    K.pivot(r, P4, .0317, .0150); K.pivot(r, P5, .0377, .0116); return r


def yoke():
    """Amortisör çatalı: sele borusunu iki yandan geçen iki kol, önde tek blok, amortisör gözünü tutan iki yanak."""
    y = M.Part('yoke'); loc = lambda t, n=0.0: sa(t, n)[1:]
    out = K.fil([K.hull((*P5[1:], .0126), (*loc(.034), .0156)), K.hull((*loc(.034), .0156), (*loc(.076), .0156)), K.hull((*loc(.076), .0156), (*loc(YL), .0128))], .03)
    cx = lambda y_, z: .0238 - .0058 * (lambda t: t * t * (3 - 2 * t))(np.clip((((y_ - P5[1]) * SA[1] + (z - P5[2]) * SA[2]) - .086) / .018, 0, 1))
    cep = K.hull((*loc(.028), .0074), (*loc(.074), .0078)); B = R(out, .0033, .0009).chamfer(.0044, .0015, to=2).pocket(cep, .0018, 1.4).boss(p2(P5), .0098, .0036).at(cx, R(out, .0033, .0009).chamfer(.0026, .0009, to=0))
    put(B, y, 'link', True, 2.4); blk = shapely.Polygon([loc(.0975, -.0112), loc(.1062, -.0104), loc(.1062, .0104), loc(.0975, .0112)]).buffer(.0004); R(blk, .0170, .0008).put(y, 'link', q=2)
    for e in (1, -1): y.add(M.bolt(X(sa(YL), e * .0212), (e, 0, 0), .0078, h=.0022, kind='dome', seg=16), 'steel', 1)
    y.both(M.rod(X(P5, .0205), X(P5, .0290), .0064, seg=16), 'steel', 3); return y


def _open(a): """Takoz ile kablo ağzı gölge düşürmez: geniş yüzlerin seyrek köşelerinde avuç içi kadar leke bırakıyorlardı."""; return (*a[:2], a[2][~np.isin(a[3][a[2][:, 0]], [M.MATS.index(q) for q in ('rubber', 'dark')])], *a[3:])
OCCLUDERS = lambda P: dict.fromkeys(P, bake.Occluder([_open(p.arrays()) for p in P.values()]))
def FAR(P): """Uzak düzey kendi ağından gölgelenir: kaba köşe, yakın ağın içinde kalınca kapkara çıkıyordu."""; return dict.fromkeys(P, {L: bake.Occluder([_open(bake.level(p, L)) for p in P.values()]) for L in (2, 3)})
PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock, 'yoke': yoke}
def _s(B, y, z, e): c, n = B.surf(*(B2 + V(y, z)), e); return F.vec(c)
# ports: hortumun kadroya girdiği nokta ve dış yön; exit: arkada çıktığı kemik, nokta, yön; caliper: arka kaliperin dingile göre açısı;
# post: sele borusu ağzı; shock: gövdenin bağlı olduğu uç, haznenin yanı (+1: alt yan), çatalın boyu (mil gözü P5'ten bu kadar önde)
META = {'ports': {k: [_s(BODY, *q), [q[2] * .75, -.1, .65]] for k, q in PORT.items()}, 'exit': {'rear': ['arm', _s(CS, *EXIT['rear']), [.30, .42, -.86]], 'gear': ['arm', _s(CS, *EXIT['gear']), [-.42, -.12, -.90]]},
        'caliper': .38, 'caliperBone': 'stay', 'post': {'r': .0154, 'top': F.vec(sp(.3755)), 'dir': F.vec(SDIR)}, 'shock': {'body': 'P6', 'pig': 1, 'yoke': YL}}
LOOK = {'paint': ('#4a1596', .30, .6, 1), 'paintB': ('#141517', .3, .6, 1), 'weld': ('#5a2aa8', .42, .5, .8), 'anoC': ('#1a1b1e', .32, .85, 0)}
VIEWS = lambda: F.side_views(o)
