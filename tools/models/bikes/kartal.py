"""Ravine Newton: 200/190 mm freeride ve yokuş aşağı, 29/27.5, hidroform alüminyum, dört mafsallı arka üçgen.
Kimliği: üst boru, yay ve üst kollar birbirine koşut üç çizgi; kafa borusundan orta göbeğe dümdüz inen 84 mm derin alt boru; ortada dövme kule ile
sele direğini iki yandan saran siyah salıncak; zincir kolu ve dip baştan sona siyah, boyalı gövde onların üstünde durur."""
import numpy as np
import shapely
from jf import bake, hidroform as K, sdf as S, mesh as M, frame as F, marka
from jf.frame import X
from jf.kabartma import Relief as R
from jf.hidroform import V, _val, collars, cups, fil, post_ears, races, solid

ID = 'kartal'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6
L = o.head; HALF = .0415; HR0, HR1 = .0300, .0268; B2 = o.bb[1:]; ax = o.axR
r2 = lambda p: p[1:] - B2  # araç noktası -> orta göbeğe göre (y, z)
H = lambda d, f=0.0: r2(h(d, f)); poly = lambda *q: K.poly(*q, o=B2); hull = lambda *q: K.hull(*[(p[0] + B2[0], p[1] + B2[1], p[2]) for p in q]); chain = lambda *q: K.chain(*[(p[0] + B2[0], p[1] + B2[1], p[2]) for p in q])
field = lambda *q: K.field(*[(p[0] + B2[0], p[1] + B2[1], p[2]) for p in q]); p2 = lambda p: (p[1], p[2])

# ---------------------------------------------------------------- çizgiler
MAST = lambda y: np.interp(y, [.05, .20, .27, .33, .41], [-.0060, -.0330, -.0410, -.0560, -.0860])  # sele direğinin ekseni: lastiğin önünde dik, üstte seleye yatar
SDIR = M.unit(V(0, .08, -.030)); sp = lambda y: b(y, MAST(.41) - (y - .41) * .375)
T0 = H(L - .003, -.020); TAN = np.tan(np.radians(25.5)); top = lambda z, d=0.0: T0[0] - TAN * (T0[1] - z) - d  # üst borunun sırtı
D1, D2, D3 = H(.003, -.060), V(.066, .118), V(-.036, .016); UP = K.off(D2, D1, .084); up = lambda z: K.on(UP, z)  # alt borunun alt ve üst kenarı
_dl = np.linalg.norm(D1 - D2); _du = M.unit(D1 - D2); _dn = V(_du[1], -_du[0]); at_dt = lambda t, n: D2 + _du * t + _dn * n  # alt boru: boy (m, dipten) ve alt kenardan yükseklik
E0, E1, E2 = V(-.036, .017), at_dt(.030, .0245), at_dt(_dl - .100, .0245)  # karnın gerçek çizgisi: göbekten dik kalkar, ortada 60 mm kalır, kafaya köşebentle yaslanır
SA = M.unit(P6 - P5); SN = V(0, SA[2], -SA[1]); sa = lambda t, n=0.0: P5 + SA * t + SN * n  # amortisör ekseni; SN aşağı-öne bakar


def side():
    """Ana gövdenin yan silueti: kafa, üst boru, sele direği, dip ve alt boru tek dış çizgi; ön pencere ile kulenin üçgen boşluğu içinde."""
    out = poly((*H(L - .003, .0), 0), (*T0, .003), (top(-.052), -.052, .030), (.408, MAST(.408) + .0165, .002), (.404, MAST(.404) - .0190, .002), (.345, -.0820, .05), (.270, -.0590, .05), (.200, -.0520, .05), (.110, -.0400, .05), (.060, -.0290, .03),
               (.028, -.0290, .02), (-.022, -.0240, .022), (*E0, .040), (*E1, .20), (*E2, .10), (*D1, .045), (*H(.006, -.026), .012), (*H(.001, -.020), 0), (*H(.001, .0), 0))
    head = poly((*H(.0005, HR0), 0), (*H(L - .0005, HR1), 0), (*H(L - .0005, -HR1), 0), (*H(.0005, -HR0), 0))
    win = poly((top(-.030, .037), -.030, .016), (*K.meet(((top(-.030, .037), -.030), (top(.36, .047), .36)), UP), .016), (up(.128), .128, .030), (.250, .112, .012), (.2540, .060, .012), (.2150, .012, .030), (.215, -.014, .014), (.300, -.0250, .05))
    gap = poly((.190, -.0125, .007), (.197, .1060, .007), (.088, .0140, .007), (.094, -.0040, .007))
    foot = fil([K.hull((*P6[1:], .0150), (*b(up(.222) - .02, .222)[1:], .005), (*b(up(.140) - .02, .140)[1:], .006))], .003); eye = K.hull((*P6[1:], .0180), (*(P6 - SA * .030)[1:], .0250))
    return K.fil([out.difference(win).difference(gap), foot.difference(eye), head], .008), foot


BODY_SHAPE, FOOT = side()
CSP = fil([chain((*r2(P1), .0255), (.0400, -.036, .0265), (.0265, -.090, .0262), (.0150, -.165, .0232), (.0060, -.260, .0198), (.0000, -.345, .0165), (*r2(P2), .0148))], .06)
_q3, _qa, _q2 = r2(P3), r2(ax), r2(P2); _su = M.unit(_qa - _q3); _sn = V(-_su[1], _su[0]); ss = lambda t, n=0.0: tuple(_q3 + (_qa - _q3) * t + _sn * n)  # üst kol: t boyu, n yukarı
SSP = fil([hull((*_q3, .0165), (*ss(.12, .001), .0172)), hull((*ss(.12, .001), .0172), (*ss(.48, .006), .0178)), hull((*ss(.48, .006), .0178), (*ss(.86, .001), .0150)), hull((*ss(.86, .001), .0150), (*_qa, .0195)), hull((*_qa, .0175), (*_q2, .0142)), hull((*ss(.84, -.003), .0090), (*_q2, .0128))], .014)
_4, _5, _3 = P4[1:], P5[1:], P3[1:]
_m = _4 * .5 + _3 * .5 + V(-.003, 0)  # alt kenarın içbükey beli
RKP = fil([K.hull((*_4, .0215), (*_5, .0165)), K.hull((*_5, .0165), (*_3, .0160)), K.hull((*_4, .0205), (*_m, .0110)), K.hull((*_m, .0110), (*_3, .0155))], .022)

# yarı en: kafada geniş, üst boru belde ince; kule ile sele direği salıncağın iki plakası arasında kalacak kadar dar, dip yayvan
W = field((*H(.05, .034), .0060), (*H(.05, .016), .0170), (*H(.10, .034), .0060), (*H(.0, .034), .0060), (.61, .45, .0275), (.55, .42, .0300), (.56, .33, .0250), (.50, .19, .0225), (.45, .08, .0208), (.41, -.02, .0194), (.38, -.075, .0180), (.45, .38, .0305), (.36, .325, .0315), (.25, .245, .0315),
          (.36, .20, .0232), (.32, .18, .0262), (.15, .165, .0325), (.08, .11, .0345), (.00, .040, .0350), (-.02, .0, .0350), (.050, .016, .0234), (.050, -.012, .0238), (.080, .014, .0238), (.050, .040, .0245), (.115, .03, .0220), (.120, -.02, .0205), (.225, .084, .0195), (.215, .040, .0180), (.170, .09, .0230), (.215, .115, .0215), (.200, -.034, .0172), (.270, -.041, .0166), (.330, -.058, .0166))
_u = lambda q: field(*[(y, z, v) for (y, z), v in q]); _tt = [(.61, .45), (.53, .26), (.45, .08), (.38, -.07)]; _dt = [(.47, .42), (.36, .325), (.25, .245), (.15, .165), (.05, .09), (-.01, .02)]; _sf = [(.100, .0), (.150, -.02), (.225, .084), (.215, .03), (.27, -.041), (.33, -.058)]; _ft = [(.371, .211), (.34, .19), (.30, .17)]
CD = _u([(q, .0068) for q in _ft] + [(q, .0135) for q in _tt] + [(q, .0180) for q in _dt] + [(q, .0095) for q in _sf]); CC = _u([(q, .0030) for q in _ft] + [(q, .0095) for q in _tt] + [(q, .0125) for q in _dt] + [(q, .0055) for q in _sf])
_tu = V(TAN, 1) / np.hypot(TAN, 1)
def bead(a, c, body, r=.0044, h=.0012):
    """Taşlanmış iki paso dikiş: verilen doğru boyunca gövdenin yüzünü izleyen alçak, yuvarlak sırt."""
    a, c = a + B2, c + B2; L_ = np.linalg.norm(c - a); u = (c - a) / L_
    return lambda y, z: body.half(y, z) + h - h * (((y - a[0]) * u[1] - (z - a[1]) * u[0]) / r) ** 2 - np.maximum(np.abs((y - a[0]) * u[0] + (z - a[1]) * u[1] - L_ / 2) - L_ / 2, 0) * 2


FLUTE = shapely.Polygon([at_dt(*q) + B2 for q in ((-.014, .041), (.066, .041), (.080, .064), (.012, .064))]).buffer(-.004).buffer(.004)  # dipteki dövme oluk
VA, VB = V(.519, .347) + B2, H(L * .50, -.036) + B2; VL = shapely.LineString([VA, VB]); _vu = M.unit(VB - VA)  # ön pencerenin köşesinden kafaya giden vadi: üst boru ile alt boru iki ayrı hacim okunur


def valley(y, z):
    t = ((y - VA[0]) * _vu[0] + (z - VA[1]) * _vu[1]) / np.linalg.norm(VB - VA); n = np.abs((y - VA[0]) * _vu[1] - (z - VA[1]) * _vu[0]); return _val(W, y, z) - .0100 + .0055 * np.clip(t, 0, 1.6) + .34 * n + np.maximum(-t, 0) * .2


def carcass():
    """Bütün ana gövde: kabartma levha, kafa ve sele boruları, göbek ve mafsal başları."""
    return R(BODY_SHAPE, W, .0042).ridge(at_dt(-.10, .056) + B2, at_dt(.60, .056) + B2, .07, .15).chamfer(CD, CC).pocket(FLUTE, .0032, 1.0, to=2).cut(valley, VL, to=2).tube(p2(h(0)), p2(h(L)), HR0, .012, HR1).tube(p2(b(.350, MAST(.350))), p2(sp(.410)), .0181, .010).boss(p2(o.bb), .0245, HALF, to=3).boss(p2(P1), .0185, .0262).boss(p2(P4), .0180, .0220)


BODY = carcass(); _bare = carcass()
for q in ((H(-.004, -.0345), H(L + .004, -.0320)), (V(top(.322, .050), .322), V(top(.306, -.006), .306)), (V(.4180, -.0660), V(.3420, -.0370))): BODY.add(bead(*q, _bare), to=1)
_pt = at_dt(np.linalg.norm(D1 - D2) - .020, .060); PORT = {'rear': (*_pt, 1), 'gear': (*_pt, -1)}  # hortumların kadroya girdiği yerler (y, z, yan)


def lugs(axis, body, t0, pitch, n_, wide, base, rise, reach):
    """Kauçuk zırhın yanaktaki basamakları: kenara dik, yukarı doğru eriyen keskin sırtlar."""
    a, c = axis; u = M.unit(c - a); n = V(u[1], -u[0])
    def g(y, z): t = (y - a[0]) * u[0] + (z - a[1]) * u[1]; d = (y - a[0]) * n[0] + (z - a[1]) * n[1]; e = np.abs((t - t0) - np.round(np.clip((t - t0) / pitch, 0, n_)) * pitch); return body(y, z) + base + rise - np.maximum(e - wide / 2, 0) * 1.1 - np.maximum(d - reach, 0) * .25
    return g


def armour(p, axis, zone, t0, pitch, n_, reach, T=.0030, fine=(0, 1)):
    """Alt borunun karnını saran basamaklı kauçuk. axis: kenar doğrusu (iki nokta), zone: kapladığı alan."""
    u = M.unit(axis[1] - axis[0]); n = V(u[1], -u[0]); base = lambda y, z: BODY.half(y, z) + T
    steps = [shapely.Polygon([axis[0] + u * (t + a) + n * d for a, d in ((-.0066, .004), (-.0044, -T - .0018), (.0044, -T - .0018), (.0066, .004))]) for t in t0 + np.arange(n_ + 1) * pitch]
    shape = shapely.unary_union([BODY_SHAPE.buffer(T).intersection(zone)] + [q.intersection(zone) for q in steps])
    R(shape, base, .0012).add(lugs(axis, BODY.half, t0, pitch, n_, .0088, T, .0018, reach)).put(p, 'rubber', levels=fine, q=2.3); R(BODY_SHAPE.buffer(T + .0008).intersection(zone), base, .0012).put(p, 'rubber', levels=[q for q in range(4) if q not in fine], q=1.3)


def put(B, p, mat, both=False, q=1.6):
    """Kabartmayı dört düzeyde ekler; oyunun yakın düzeyi vitrinden q kadar kaba kurulur, siluet ve kırım çizgileri aynı kalır."""
    B.put(p, mat, both, (0,), 1.6); B.put(p, mat, both, (1, 2, 3), q)


def frame():
    """Ana kadro: tek kabartma gövde; önde amortisör kulakları, ortada salıncak kulesi, dipte kauçuk zırh."""
    f = M.Part('frame'); put(BODY, f, 'paint', q=1.7)
    R(FOOT, .00330, .0010).chamfer(.0070, .0018, to=1).boss(p2(P6), .0100, .0038).at(lambda y, z: .0183).put(f, 'paint', both=True)  # göze oturan iki kulak
    collars(f, o, HR0, HR1); F.headset(f, o, HR0, HR1, 'ano'); cups(f, o, HALF); races(f, P4, .0219, .0226, .0145)
    ax_ = [B2 + q for q in (E0, E1)]
    armour(f, ax_, poly((-.07, -.024, 0), (-.014, -.020, .010), (.010, .024, .03), (.062, .103, .10), (.138, .184, .006), (.110, .222, .006), (-.07, .11, 0)), .030, .0165, 9, .015, T=.0026)
    for e in (1, -1): f.add(M.bolt(X(P6, e * .0222), (e, 0, 0), .0086, h=.0026, kind='dome', seg=18), 'steel', 3)
    K.clamp(f, sp(.3980), sp(.4115), .0181, .0042, side=-1); d = V(0, *M.unit(D2 - D1))
    for y, z, e in PORT.values(): K.grommet(f, *BODY.surf(*(B2 + V(y, z)), e), d)
    K.badge(f, o, S.cyl(h(0), h(L), HR0 - .0015), L * .50, shapely.Polygon([(-.0125, .021), (.0125, .021), (.0125, -.008), (0, -.021), (-.0125, -.008)]).buffer(.002), shapely.Polygon([(-.0095, .017), (-.0035, .017), (0, .001), (.0035, .017), (.0095, .017), (.0020, -.0150), (-.0020, -.0150)]).buffer(.0004), 'ano', 'alloy')
    return f


# ---------------------------------------------------------------- arka
CSX = field((.050, .016, .0342), (.045, -.022, .0355), (.034, -.050, .0400), (.026, -.085, .0440), (.014, -.150, .0506), (.004, -.235, .0640), (-.001, -.322, .0772), (-.002, -.3665, .0818), (-.003, -.390, .0820))
CSW = field((.050, .016, .0068), (.034, -.050, .0068), (.026, -.085, .0066), (.014, -.150, .0076), (.004, -.235, .0074), (-.001, -.322, .0060), (-.002, -.3665, .0040), (-.003, -.390, .0040))
_cp = fil([chain((.0330, -.062, .0050), (.0200, -.130, .0062), (.0125, -.188, .0050))], .02)
CS = R(CSP, CSW, .0016).chamfer(.0100, .0036, to=2).pocket(_cp, .0022, 1.2).boss(p2(P2), .0122, .0042).at(CSX)
EXIT = {'gear': (.0000, -.318, -1)}; HOSE = b(.0330, -.205, .0585)  # fren hortumu sol kolun sırtından çıkar, kalipere kısa yoldan varır


def arm():
    """Zincir kolu: siyah, önde 52 mm derin, ana milde iki ağız, sele direğinin arkasında köprü; sağda kaburgalı lastik."""
    a = M.Part('arm'); put(CS, a, 'paint', True)
    R(poly((.058, -.040, .004), (.053, -.0640, .006), (.028, -.0700, .008), (.014, -.0680, .006), (.016, -.050, .006), (.032, -.040, .006)), .0430, .0024).put(a, 'paint', q=1.5)
    K.grommet(a, HOSE, V(0, 1, .09), V(0, .09, -1)); K.pivot(a, P1, .0410, .0158); races(a, P1, .0267, .0274, .0150)
    ln = [V(.0275, -.075) + B2, V(.0010, -.312) + B2]; u = M.unit(ln[1] - ln[0]); n = V(u[1], -u[0]) * -1; n = n if n[0] > 0 else -n; T = .0020; at = lambda t, d: ln[0] + u * t + n * d; Z = np.linalg.norm(ln[1] - ln[0])
    zone = shapely.Polygon([at(-.004, .06), at(-.004, .012), at(.006, -.008), at(Z - .010, -.006), at(Z + .004, .004), at(Z + .004, .06)]).buffer(-.003).buffer(.003)
    edge = lambda t, d: np.array(shapely.LineString([at(t, 0), at(t, .08)]).intersection(CSP).coords[-1]) + n * d
    tops = [shapely.Polygon([at(t + q, .010) for q in (-.0062, .0062)] + [edge(t + q, T + .0026) for q in (.0040, -.0040)]) for t in np.arange(.014, Z - .008, .0175)]
    shape = shapely.unary_union([CSP.buffer(T).intersection(zone)] + tops); neg = lambda y, z: -CSX(y, z); base = lambda y, z: CS.half(y, z) + T
    def ribs(y, z): t = (y - ln[0][0]) * u[0] + (z - ln[0][1]) * u[1] - .014; d = (y - ln[0][0]) * n[0] + (z - ln[0][1]) * n[1]; return base(y, z) + .0015 - np.maximum(np.abs(t - np.round(np.clip(t / .0175, 0, 12)) * .0175) - .0040, 0) - np.maximum(.004 - d, 0) * .5
    R(shape, base, .0010).add(ribs).at(neg).put(a, 'rubber', levels=(0, 1), q=2.4); R(CSP.buffer(T + .0012).intersection(zone), base, .0010).at(neg).put(a, 'rubber', levels=(2, 3)); return a


_s = lambda t, n, v: (*ss(t, n), v)
DSX = field((*_q3, .0358), _s(.10, 0, .0382), _s(.22, 0, .0440), _s(.40, .005, .0540), _s(.60, .004, .0680), _s(.80, .001, .0800), (*_qa, .0843), (*_q2, .0890))
DSW = field((*_q3, .0044), _s(.10, 0, .0050), _s(.22, 0, .0062), _s(.40, .005, .0068), _s(.60, .004, .0062), _s(.80, .001, .0050), (*_qa, .0055), (*_q2, .0027))


def stay():
    """Üst kol: kafa borusundan inen çizgiyi dingile taşıyan iki düz dövme lama, dingilde dropout. Dingili, fren ayağını ve aktarıcı kulağını taşır."""
    s = M.Part('stay'); P = SSP
    shell = lambda: R(P, DSW, .0014).chamfer(.0088, .0032, to=2).boss(p2(P3), .0135, .0045)
    put(shell().boss(p2(ax), .0150, .0060).at(DSX, shell().boss(p2(ax), .0110, .0057).dip(p2(P2), .0170, .0028)), s, 'paint', True)
    c, u, t = post_ears(o, META['caliper']); x = c[0][0]; dr = lambda y, z: ax + V(0, y, z)
    ribs = fil([F.hull2([(c[0] - u * .0100, .0070), (b(*ss(.80, -.004)), .0080)]), F.hull2([(c[1] - u * .0062, .0060), (dr(.0040, .0400), .0070)]), F.chain2([(c[1] - u * .0070, .0045), ((c[0] + c[1]) / 2 - u * .0170, .0046), (c[0] - u * .0120, .0055)])], .0050)
    ears = [S.cyl(q - u * k_, q, .0078, round_=.0007) for q, k_ in zip(c, (.016, .0095))]
    s.add(solid(S.cut(S.union(S.slab(ribs, x - .0066, x + .0090, .0016), *ears, k=.003), *[S.cyl(q - u * .012, q + u * .01, .0031) for q in c], k=.0004), .0012), 'paint')
    K.pivot(s, P2, .0917, .0106); K.pivot(s, P3, .0403, .0122); s.add(M.rod(X(ax, -.0900), X(ax, .0900), .0060, seg=16), 'steel'); s.add(M.bolt(X(ax, .0901), (1, 0, 0), .0105, h=.0030, hexr=.0036, kind='dome'), 'ano')
    s.both(M.rod(X(P2, .0757), X(P2, .0780), .0088, seg=20, chamfer=.0006), 'ano', 1); s.both(M.rod(X(P3, .0275), X(P3, .0320), .0080, seg=20), 'steel', 1)
    Hn = dr(-.027, .010); s.add(M.plate(F.hull2([(dr(-.010, .003), .0112), (Hn, .0098)]).difference(F.disc2(Hn, .0045)), -(o.hub + .0094), -.0817, .0007), 'ano')
    s.add(M.ring(X(ax, -.0919), X(ax, -.0901), .0140, .0058, 32), 'ano', 1); s.add(M.bolt(X(ax, -.0915), (-1, 0, 0), .0092, h=.0016, hexr=.0036, kind='flat'), 'steel'); return s


def rock():
    """Salıncak: kulenin iki yanında siyah dövme üçgen; içi baştan sona boşaltılmış, mafsal başları göbekli."""
    r = M.Part('rock'); win = K.inset(RKP, .0078, .0030, shapely.Point(*_4).buffer(.0205), shapely.Point(*_5).buffer(.0160), shapely.Point(*_3).buffer(.0160))
    C = lambda y, z: np.full(np.shape(y), .0242); core = RKP.buffer(-.0036)
    R(RKP.difference(RKP.buffer(-.0062)), .0044, .0006).chamfer(.0044, .0026).at(C).put(r, 'alloy', both=True, levels=(0, 1, 2), q=2.0)  # çıplak frezelenmiş pah: siyah gövdenin çevresinde tek parlak çizgi
    f = lambda: R(core, .0047, .0004); g = lambda: f().pocket(win, .0036, 1.4).boss(_4, .0178, .0052).boss(_5, .0130, .0052).boss(_3, .0128, .0050).at(C, f())
    g().put(r, 'link', True, (0,), 2.2); g().put(r, 'link', True, (1, 2), 2.6); R(RKP, .0044, .0010).at(C).put(r, 'link', True, (3,), 1.6)
    name = marka.mark('newton', .0110); c = (P4 + P3) / 2 + V(0, .0060, .002)
    for e in (1, -1): r.add(M.plate(name, .0245, .0284, bevel=.0004, R=np.array([[e, 0, 0], [0, 0, 1], [0, -e, 0]], float), o=X(c, 0)), 'alloy', 2)  # cebin dibinden yükselen freze yazı
    K.pivot(r, P4, .0294, .0150); K.pivot(r, P5, .0294, .0110); r.both(M.rod(X(P5, .0143), X(P5, .0202), .0100, seg=22), 'ano', 3); return r


PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock}
def _open(a): """Takoz ile kablo ağzı gölge düşürmez: geniş yüzlerin seyrek köşelerinde avuç içi kadar leke bırakıyorlardı."""; return (*a[:2], a[2][~np.isin(a[3][a[2][:, 0]], [M.MATS.index(q) for q in ('rubber', 'dark')])], *a[3:])
OCCLUDERS = lambda P: dict.fromkeys(P, bake.Occluder([_open(p.arrays()) for p in P.values()]))
def FAR(P): """Uzak düzey kendi ağından gölgelenir: kaba köşe, yakın ağın içinde kalınca kapkara çıkıyordu."""; return dict.fromkeys(P, {L: bake.Occluder([_open(bake.level(p, L)) for p in P.values()]) for L in (2, 3)})
def _p(B, y, z, e): return F.vec(B.surf(*(B2 + V(y, z)), e)[0])
# ports: hortumun kadroya girdiği nokta ve dış yön; exit: arkada çıktığı kemik, nokta, yön; caliper: arka kaliperin dingile göre açısı; post: sele borusu ağzı; shock: gövdenin bağlı olduğu uç, haznenin yanı (−1: üst yan)
META = {'ports': {k: [_p(BODY, *q), [q[2] * .75, -.1, .65]] for k, q in PORT.items()}, 'exit': {'rear': ['arm', F.vec(HOSE), [.10, .22, -.97]], 'gear': ['arm', _p(CS, *EXIT['gear']), [-.42, -.12, -.90]]},
        'caliper': .30, 'caliperBone': 'stay', 'post': {'r': .0154, 'top': F.vec(sp(.4115)), 'dir': F.vec(SDIR)}, 'shock': {'body': 'P6', 'pig': -1}}
LOOK = {'paint': ('#c20f1c', .34, .5, 1), 'paintB': ('#141517', .4, 0, 1), 'weld': ('#a80d18', .42, .5, .8), 'anoC': ('#1a1b1e', .32, .85, 0)}
VIEWS = lambda: F.side_views(o)
