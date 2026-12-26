"""Trax Recess: 180 mm park ve yarış kadrosu, 29/27.5, düz çekme alüminyum borular. Kimliği: ana mil ile avara dişli orta göbeğin 103 mm üstünde, zincir
onların üstünden geçer; sele borusunun önünde dik duran yay; sele borusunu iki yandan saran büyük siyah iki parçalı salıncak; dingille aynı eksende dönen üst kol.
Ana gövde üç düz borunun kabartmasıdır (tubes): her borunun yanağı boydan boya bir sırttan iki yana kırılır, buluştukları yerde gönye çizgisi kendiliğinden çıkar."""
import numpy as np
import shapely
from jf import bake, fast, hidroform as K, sdf as S, mesh as M, frame as F, marka
from jf.frame import X
from jf.kabartma import Relief as R
from jf.hidroform import V, _val, collars, cups, fil, post_ears, races, solid

ID = 'sahin'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6
L = o.head; HALF = .0415; HR0, HR1 = .0300, .0268; B2 = o.bb[1:]; ax = o.axR; J = o.d['idler']
r2 = lambda p: p[1:] - B2  # araç noktası -> orta göbeğe göre (y, z)
H = lambda d, f=0.0: r2(h(d, f)); sh = lambda q: (q[0] + B2[0], q[1] + B2[1], *q[2:]); poly = lambda *q: K.poly(*q, o=B2); hull = lambda *q: K.hull(*map(sh, q)); chain = lambda *q: K.chain(*map(sh, q)); field = lambda *q: K.field(*map(sh, q)); p2 = lambda p: (p[1], p[2])
_1, _3, _4, _5, _6, _a = (r2(q) for q in (P1, P3, P4, P5, P6, ax))

# ---------------------------------------------------------------- çizgiler
_s0, _s1 = (V(*o.d['st'][i]) for i in (0, 1)); SL = (_s1 - _s0)[1] / (_s1 - _s0)[0]; MAST = lambda y: _s0[1] - B2[1] + (y + B2[0] - _s0[0]) * SL  # sele borusunun düz ekseni
SDIR = M.unit(V(0, 1, SL)); sp = lambda y: b(y, MAST(y)); TOP = .402  # borunun ağzı
T0, T1 = H(L - .002, -.018), V(.392, MAST(.392)); _t = M.unit(T0 - T1); TN = V(_t[1], -_t[0]); tt = lambda s, n=0.0: T1 + _t * s + TN * n  # üst borunun sırtı
D1, D2 = H(.002, -.058), V(-.034, .012); DEEP = .078; _d = M.unit(D1 - D2); DN = V(_d[1], -_d[0]); dt = lambda s, n=0.0: D2 + _d * s + DN * n  # alt borunun alt kenarı: dipten s, yukarı n
TL, DL = np.linalg.norm(T0 - T1), np.linalg.norm(D1 - D2); KINK = .132; belly = lambda s: np.interp(s, [0, KINK, DL - .105, DL], [0, .0200, .0190, 0]); bt = lambda s, n=0.0: dt(s, belly(s) + n)  # karın: göbekten dik kalkar, dirsekte kırılır, kafada takviye gibi yeniden derinleşir
SA = M.unit(_5 - _6); SN = V(-SA[1], SA[0]); sa = lambda t, n=0.0: _6 + SA * t + SN * n  # amortisör: dipten yukarı, SN öne


def tubes(*T):
    """Düz borular: (p, q, yarı boy, yarı en, üst eğim, alt eğim); yarı boy ve en [p, q] uçlarında. -> (borunun yarı eni, sırt çizgileri)"""
    G = []
    for p, q, hd, w, a, c in T:
        p, q = V(*p) + B2, V(*q) + B2; u = M.unit(q - p); l = np.linalg.norm(q - p)
        def g(y, z, p=p, u=u, l=l, hd=hd, w=w, a=a, c=c):
            t = ((y - p[0]) * u[0] + (z - p[1]) * u[1]) / l; n = (y - p[0]) * u[1] - (z - p[1]) * u[0]; k = np.clip(t, 0, 1)
            return w[0] + (w[1] - w[0]) * k - np.where(n > 0, n * a, -n * c) - .75 * np.maximum(np.abs(n) - (hd[0] + (hd[1] - hd[0]) * k) + .008, 0) - .5 * np.maximum(np.abs(t - .5) - .5, 0) * l
        G.append((g, shapely.LineString([p, q])))
    return G


TT = (tt(-.01, -.0165), tt(TL + .02, -.0220), (.0165, .0220), (.0195, .0265), .16, .34); DT0 = (dt(-.02, .036), dt(KINK + .012, .0505), (.036, .0285), (.0325, .0330), .15, .34); DT = (dt(KINK - .012, .0475), dt(DL + .03, .0455), (.0290, .0350), (.0335, .0330), .15, .34); ST = ((.090, MAST(.090)), (TOP, MAST(TOP)), (.0180, .0180), (.0172, .0182), .06, .06)
TUBES = tubes(TT, DT0, DT, ST); TOWER = fil([hull((*_1, .0235), (.010, -.002, .0300)), hull((*_1, .0235), (.150, MAST(.150), .0170)), hull((*_1, .0200), (*_6, .0190))], .022)
_tw = fast.flat(TOWER, .001, .03); tower = lambda y, z: .0252 - .60 * np.maximum(_tw(y, z) + .003, 0)
NODE = fil([hull((*_4, .0215), (.375, MAST(.375), .010)), hull((*_4, .0215), (.225, MAST(.225), .010))], .03); _nd = fast.flat(NODE, .001, .03); node = lambda y, z: .0186 - .75 * np.maximum(_nd(y, z) + .003, 0)
FULL = lambda y, z: np.maximum.reduce([g(y, z) for g, _ in TUBES] + [tower(y, z), node(y, z)])


def side():
    """Ana gövdenin yan silueti: üç düz boru, ortada kocaman üçgen pencere, dipte göbek ile ana mili tutan dövme kule; amortisörün gözü alt borunun sırtındaki yuvada."""
    out = poly((*H(L - .002, .0), 0), (*T0, .003), (*tt(.012), .004), (TOP - .0005, MAST(TOP) + .0182, .001), (TOP - .0005, MAST(TOP) - .0182, .001), (.105, MAST(.105) - .0185, .010), (.020, -.0300, .028), (-.026, -.0230, .026), (*dt(0), .040), (*bt(KINK), .030), (*bt(DL - .105), .060), (*D1, .030), (*H(.0045, -.026), .010), (*H(.001, -.020), 0), (*H(.001, .0), 0))
    head = poly((*H(.0005, HR0), 0), (*H(L - .0005, HR1), 0), (*H(L - .0005, -HR1), 0), (*H(.0005, -HR0), 0))
    lo, up = [tt(s, -.033 - .011 * s / TL) for s in (0, TL)], [dt(s, DEEP) for s in (0, DL)]; front = K.meet(lo, up); rear = [(y, MAST(y) + .0180) for y in (.15, .36)]
    win = poly((*front, .020), (*dt(.215, DEEP), .030), (*sa(.028, .0365), .010), (*sa(.021, .019), .008), (*sa(.024, -.017), .010), (.176, MAST(.176) + .0180, .020), (.250, MAST(.250) + .0180, .02), (*(K.meet(lo, rear) + V(0, .002)), .016))
    foot = fil([hull((*_6, .0155), (*(dt(.110, .052)), .010)), hull((*_6, .0155), (.082, .020, .012))], .02); eye = hull((*_6, .0180), (*sa(.04), .022))
    return K.fil([out.difference(win).difference(eye), NODE, foot.difference(eye), head], .006), foot


BODY_SHAPE, FOOT = side()
_su = M.unit(_a - _3); _sn = V(-_su[1], _su[0]); ss = lambda t, n=0.0: tuple(_3 + (_a - _3) * t + _sn * n)  # üst kol: t boyu, n yukarı
_cu = M.unit(_a - _1); _cn = V(-_cu[1], _cu[0]); cs = lambda t, n=0.0: tuple(_1 + (_a - _1) * t + _cn * n)
CSP = fil([hull((*_1, .0250), (*cs(.16, -.004), .0240)), hull((*cs(.16, -.004), .0240), (*cs(.88, -.0050), .0138)), hull((*cs(.86, -.0050), .0138), (*_a, .0215))], .03)
SSP = fil([hull((*_3, .0170), (*ss(.12, .001), .0190)), hull((*ss(.12, .001), .0190), (*ss(.88, .0), .0145)), hull((*ss(.86, .0), .0145), (*_a, .0205))], .03)
RKP = fil([hull((*_4, .0280), (*_5, .0185)), hull((*_4, .0280), (*_3, .0180)), hull((*_5, .0180), (.353, -.052, .0110)), hull((.353, -.052, .0110), (*_3, .0175)), hull((*_4, .0280), (.266, -.080, .0100), (*_3, .0175))], .02)
CC = lambda y, z: np.clip(.0138 - .017 * (y - B2[0] - .25) + .026 * (z - B2[1] - .21), .0050, .0142); CD = lambda y, z: CC(y, z) / .68  # pah: düz boruda düz yüz kalsın diye yere göre doğrusal


def bead(a, c, r=.0042, h=.0011):
    """Taşlanmış iki paso dikiş: verilen doğru boyunca gövdenin yüzünü izleyen alçak, yuvarlak sırt."""
    a, c = V(*a) + B2, V(*c) + B2; L_ = np.linalg.norm(c - a); u = (c - a) / L_
    return lambda y, z: _bare.half(y, z) + h - h * (((y - a[0]) * u[1] - (z - a[1]) * u[0]) / r) ** 2 - np.maximum(np.abs((y - a[0]) * u[0] + (z - a[1]) * u[1] - L_ / 2) - L_ / 2, 0) * 2


def carcass():
    """Ana gövde: aralarını ince perde dolduran üç boru, dövme kule ve salıncağın düğümü; kafa ve sele boruları yuvarlak."""
    r = R(BODY_SHAPE, .0100, .0022)
    for g, line in TUBES: r.add(g, line)
    r.add(tower).add(node).cut(lambda y, z: FULL(y, z) - _val(CC, y, z) * (1 + r.D(y, z) / _val(CD, y, z)))
    return r.tube(p2(h(0)), p2(h(L)), HR0, .010, HR1).tube(p2(sp(.360)), p2(sp(TOP)), .0181, .008).boss(p2(o.bb), .0245, HALF, to=3).boss(p2(P1), .0190, .0262).boss(p2(P4), .0185, .0220)


BODY = carcass(); _bare = carcass()
for q in ((H(-.004, -.0340), H(L + .004, -.0312)), (tt(.034, .002), tt(.022, -.038)), (bt(KINK - .004, -.004), dt(KINK + .010, DEEP + .004))): BODY.add(bead(*q), to=1)
_pt = dt(DL - .030, .058); PORT = {'rear': (*_pt, 1), 'gear': (*_pt, -1)}  # hortumların kadroya girdiği yerler (y, z, yan)


def lugs(axis, body, t0, pitch, n_, wide, base, rise, reach):
    """Kauçuk zırhın yanaktaki basamakları: kenara dik, yukarı doğru eriyen keskin sırtlar."""
    a, c = axis; u = M.unit(c - a); n = V(u[1], -u[0])
    def g(y, z): t = (y - a[0]) * u[0] + (z - a[1]) * u[1]; d = (y - a[0]) * n[0] + (z - a[1]) * n[1] - belly(t); e = np.abs((t - t0) - np.round(np.clip((t - t0) / pitch, 0, n_)) * pitch); return body(y, z) + base + rise - np.maximum(e - wide / 2, 0) * 1.1 - np.maximum(d - reach, 0) * .25
    return g


def armour(p, s0, s1, reach, T=.0026, pitch=.0165):
    """Alt borunun karnını saran basamaklı kauçuk: dipten s0 ile s1 arası, yanakta reach yüksekliğe dek."""
    zone = K.poly(*[(*(bt(*q) + B2), r) for *q, r in ((s0, -.02, 0), (s0, reach, .008), (s1 - .012, reach, .008), (s1, reach - .012, .006), (s1 + .010, -.02, 0))]); t0 = s0 + .012; n_ = int((s1 - s0 - .016) / pitch); base = lambda y, z: BODY.half(y, z) + T
    steps = [shapely.Polygon([bt(t + a, d) + B2 for a, d in ((-.0066, .004), (-.0044, -T - .0018), (.0044, -T - .0018), (.0066, .004))]) for t in t0 + np.arange(n_ + 1) * pitch]
    shape = shapely.unary_union([BODY_SHAPE.buffer(T).intersection(zone)] + [q.intersection(zone) for q in steps])
    R(shape, base, .0012).add(lugs((D2 + B2, D1 + B2), BODY.half, t0, pitch, n_, .0088, T, .0018, reach - .010)).put(p, 'rubber', levels=(0, 1), q=2.3)
    for L, d in ((2, .0008), (3, .0040)): R(BODY_SHAPE.buffer(T + d).intersection(zone), lambda y, z: base(y, z) + d, .0012).put(p, 'rubber', levels=(L,), q=1.3)  # en kaba düzeyde boya lastiğin içinden çıkmasın


def put(B, p, mat, both=False, q=1.6, q0=1.6):
    """Kabartmayı dört düzeyde ekler; oyunun yakın düzeyi vitrinden q kadar kaba kurulur, siluet ve kırım çizgileri aynı kalır."""
    B.put(p, mat, both, (0,), q0); B.put(p, mat, both, (1, 2, 3), q)


arc = lambda c, r, a0, a1, n=40: [V(c[1] + r * np.sin(t), c[2] + r * np.cos(t)) for t in np.radians(np.linspace(a0, a1, n))]  # +z'den +y'ye derece


def idler(f):
    """Ana milin üstündeki avara dişli: 16 dişli çelik halka, pencereli siyah göbek, dışında zinciri tutan ince kanat."""
    x, r, T, c = -o.chainX, J['r'], 16, P1
    def ring(n): th = np.arange(T * n) / (T * n) * 2 * np.pi; k = np.cos(th * T); rr = r + np.where(k > .01, .0034 * np.abs(k) ** .8, -.0036 * np.abs(k) ** .55); return shapely.Polygon(np.stack([c[1] + rr * np.sin(th), c[2] + rr * np.cos(th)], 1)).difference(F.disc2(c, .0246, 6))
    win = shapely.unary_union([F.hull2([(c + [0, .0168 * np.sin(a), .0168 * np.cos(a)], .0038), (c + [0, .0190 * np.sin(a), .0190 * np.cos(a)], .0046)], 3) for a in np.arange(6) / 6 * 2 * np.pi])
    f.add(M.plate(ring(8), x - .0011, x + .0011, .0003), 'alloy', 2); f.add(M.plate(ring(4), x - .0011, x + .0011), 'alloy', 6); f.add(M.plate(F.disc2(c, .0252, 8).difference(win), x - .0022, x + .0022, .0006), 'ano', 1); f.add(M.rod(X(c, x - .0018), X(c, x + .0018), r + .0008, seg=20), 'ano', 4)
    f.add(M.rod(X(c, -.0405), X(c, x + .0030), .0110, seg=26), 'ano'); f.add(M.rod(X(c, x + .0010), X(c, x - .0064), .0085, seg=22), 'ano', 1)
    keep = shapely.Polygon(arc(c, r + .0125, 4, 58) + arc(c, r + .0010, 4, 58)[::-1]).buffer(-.0016).buffer(.0016).union(fil([F.hull2([(c, .0110), (c + [0, .016, .026], .0055)]), shapely.Polygon(arc(c, r + .0060, 12, 50) + arc(c, r + .0015, 12, 50)[::-1])], .006))
    f.add(M.plate(keep, x - .0088, x - .0066, .0006), 'ano', 3); f.add(M.bolt(X(c, x - .0088), (-1, 0, 0), .0090, h=.0022, hexr=.0036, kind='dome', seg=22), 'steel', 0)


def skid(f):
    """Aynakolun altını saran naylon kızak, göbeğin kulaklarına bağlı ince siyah levha."""
    rr, x, c = o.d['ringR'], -o.chainX, o.bb; at = lambda r, a: c + [0, r * np.sin(np.radians(a)), r * np.cos(np.radians(a))]; band = lambda r0, r1, a0, a1: shapely.Polygon(arc(c, r1, a0, a1) + arc(c, r0, a0, a1)[::-1])
    ears = (-120, -58, 4); back = fil([band(.0232, .0325, -128, 12), band(.0300, rr + .0130, -76, -36), *[F.disc2(at(.0285, a), .0066) for a in ears]], .004).difference(band(.0410, rr, -68, -58).buffer(-.002).buffer(.002)).difference(F.disc2(c, .0232))
    f.add(M.plate(back, x + .0106, x + .0130, .0005), 'ano', 3)
    for a in ears: f.add(M.bolt(X(at(.0285, a), x + .0106), (-1, 0, 0), .0046, h=.0022, kind='dome', seg=14), 'steel', 2); f.add(M.rod(X(at(.0285, a), x + .0128), X(at(.0285, a), -.0355), .0050, seg=14), 'ano', 1)
    f.add(M.plate(band(rr + .0085, rr + .0170, -88, -28).buffer(-.0030).buffer(.0030), x - .0086, x + .0134, .0018), 'plastic', 3); f.add(M.plate(band(rr + .0040, rr + .0168, -86, -30).buffer(-.0030).buffer(.0030), x - .0092, x - .0062, .0010), 'plastic', 1)


def frame():
    """Ana kadro: üç borulu gövde, amortisörün kulakları, avara dişli, kızak, kauçuk zırh."""
    f = M.Part('frame'); put(BODY, f, 'paint', q=2.1, q0=2.4)
    R(FOOT, .00330, .0010).chamfer(.0070, .0016, to=1).boss(p2(P6), .0100, .0036).at(lambda y, z: .0183).put(f, 'paint', both=True)  # göze oturan iki kulak
    collars(f, o, HR0, HR1); F.headset(f, o, HR0, HR1, 'ano'); cups(f, o, HALF); races(f, P4, .0219, .0226, .0145); idler(f); skid(f)
    armour(f, -.006, .178, .024)
    for e in (1, -1): f.add(M.bolt(X(P6, e * .0220), (e, 0, 0), .0086, h=.0026, kind='dome', seg=18), 'steel', 3)
    K.clamp(f, sp(TOP - .012), sp(TOP + .0015), .0181, .0032, side=-1)
    for y, z, e in PORT.values(): K.grommet(f, *BODY.surf(*(B2 + V(y, z)), e), V(0, *-_d))
    K.badge(f, o, S.cyl(h(0), h(L), HR0 - .0015), L * .50, shapely.Polygon([(0, .024), (.0125, .010), (.0125, -.010), (0, -.024), (-.0125, -.010), (-.0125, .010)]).buffer(.0015), shapely.Polygon([(-.0095, .0125), (.0095, .0125), (.0065, .0065), (.0024, .0065), (.0024, -.0130), (-.0024, -.0130), (-.0024, .0065), (-.0065, .0065)]).buffer(.0003), 'ano', 'alloy')
    return f


# ---------------------------------------------------------------- arka
_c = lambda t, v: (*cs(t), v); _q = lambda t, v: (*ss(t), v)
CSX = field(_c(0, .0342), _c(.06, .0344), _c(.15, .0412), _c(.28, .0510), _c(.50, .0660), _c(.70, .0762), _c(.86, .0815), _c(1, .0838)); CSW = field(_c(0, .0068), _c(.15, .0070), _c(.28, .0078), _c(.50, .0080), _c(.70, .0062), _c(.86, .0044), _c(1, .0042))
HOSE = b(*cs(.52, .0135), .0665)  # fren hortumu sol kolun sırtından çıkar, kalipere kısa yoldan varır
EXIT = {'gear': (*cs(.84), -1)}; CREASE = [V(*cs(t)) + B2 for t in (.04, .90)]


def arm():
    """Zincir kolu: kuleyi iki yandan saran çatal ağız, sele borusunun arkasında köprü, dingile dek dümdüz inen iki derin kol; sağda kaburgalı lastik."""
    a = M.Part('arm'); CS = R(CSP, CSW, .0016).ridge(*CREASE, .10, .10).chamfer(.0085, .0030, to=2).at(CSX); put(CS, a, 'paint', True)
    R(poly((*cs(.105, .020), .005), (*cs(.150, .019), .006), (*cs(.166, -.004), .008), (*cs(.150, -.024), .006), (*cs(.105, -.022), .006), (*cs(.118, -.002), .010)), .0390, .0024).put(a, 'paint', q=1.5)  # köprü
    K.grommet(a, HOSE, V(0, *_cn), V(0, *_cu)); K.pivot(a, P1, .0410, .0165, both=False); races(a, P1, .0267, .0274, .0150)
    T = .0022; Z = np.linalg.norm(_a - _1); at = lambda t, d: V(*cs(t / Z)) + _cn * d + B2; t0, t1 = .062, .372
    zone = shapely.Polygon([at(t0 + .006, .06), at(t0 + .006, .012), at(t0 + .018, -.004), at(t1 - .012, -.003), at(t1, .004), at(t1, .06)]).buffer(-.003).buffer(.003); edge = lambda t, d: np.array(shapely.LineString([at(t, 0), at(t, .08)]).intersection(CSP).coords[-1]) + _cn * d
    k = np.arange(t0 + .018, t1 - .006, .0175); tops = [shapely.Polygon([at(t + q, .008) for q in (-.0062, .0062)] + [edge(t + q, T + .0032) for q in (.0040, -.0040)]) for t in k]
    shape = shapely.unary_union([CSP.buffer(T).intersection(zone)] + tops); neg = lambda y, z: -CSX(y, z); base = lambda y, z: CS.half(y, z) + T
    def ribs(y, z): v = np.stack([y, z], -1) - B2 - _1; t = v @ _cu - k[0]; d = v @ _cn; return base(y, z) + .0016 - np.maximum(np.abs(t - np.round(np.clip(t / .0175, 0, len(k) - 1)) * .0175) - .0040, 0) - np.maximum(.004 - d, 0) * .5
    R(shape, base, .0010).add(ribs).at(neg).put(a, 'rubber', levels=(0, 1), q=2.4); R(CSP.buffer(T + .0012).intersection(zone), base, .0010).at(neg).put(a, 'rubber', levels=(2, 3))
    dr = lambda y, z: ax + V(0, y, z); Hn = dr(-.027, .010); a.add(M.plate(F.hull2([(dr(-.010, .003), .0112), (Hn, .0098)]).difference(F.disc2(Hn, .0045)), -(o.hub + .0094), -.0817, .0007), 'ano'); return a


DSX = field(_q(0, .0385), _q(.10, .0395), _q(.22, .0445), _q(.40, .0560), _q(.60, .0705), _q(.80, .0835), _q(.90, .0895), _q(1, .0925)); DSW = field(_q(0, .0046), _q(.10, .0052), _q(.22, .0064), _q(.40, .0070), _q(.60, .0064), _q(.80, .0052), _q(1, .0044))


def stay():
    """Üst kol: salıncaktan dingile dümdüz inen iki lama. Dingille aynı eksende döner (iri siyah kapak); fren ayağını taşır, fren bu yüzden sıkışmayı kilitlemez."""
    s = M.Part('stay'); line = [V(*ss(t)) + B2 for t in (.05, .90)]
    shell = lambda: R(SSP, DSW, .0014).ridge(*line, .12, .12).chamfer(.0075, .0028, to=2)
    put(shell().boss(p2(P3), .0135, .0050).boss(p2(ax), .0165, .0052).at(DSX, shell()), s, 'paint', True)
    c, u, t = post_ears(o, META['caliper']); x = c[0][0]
    ribs = fil([F.hull2([(c[0] - u * .0100, .0070), (b(*ss(.80, .002)), .0080)]), F.hull2([(c[1] - u * .0050, .0062), (b(*ss(.87, .0)), .0080)]), F.chain2([(c[1] - u * .0080, .0045), ((c[0] + c[1]) / 2 - u * .0190, .0046), (c[0] - u * .0120, .0055)])], .0050)
    ears = [S.cyl(q - u * k_, q, .0078, round_=.0007) for q, k_ in zip(c, (.016, .0095))]
    s.add(solid(S.cut(S.union(S.slab(ribs, x - .0066, x + .0140, .0016), *ears, k=.003), *[S.cyl(q - u * .012, q + u * .01, .0031) for q in c], k=.0004), .0012), 'paint')
    K.pivot(s, P3, .0433, .0122); s.both(M.rod(X(P3, .0305), X(P3, .0345), .0080, seg=20), 'steel', 1); s.add(M.rod(X(ax, -.0950), X(ax, .0950), .0060, seg=16), 'steel', 1)
    for e in (1, -1): s.add(M.lathe([(.0158, -.0010), (.0158, .0010), (.0146, .0024), (.0100, .0024), (.0092, .0012), (.0060, .0012)], X(ax, e * .0976), (e, 0, 0), 36), 'ano'); s.add(M.bolt(X(ax, e * .0980), (e, 0, 0), .0092, h=.0022, hexr=.0036, kind='dome' if e > 0 else 'flat', seg=20), 'steel')
    return s


RKX = field((*_4, .0242), (*_5, .0242), (*_3, .0262), (.352, -.05, .0244))


def rock():
    """İki parçalı salıncak: sele borusunun iki yanında kocaman siyah dövme plaka, kenarında çıplak frezelenmiş pah, iki derin cebi ve arkadakinde freze yazı; önde ve arkada iki plakayı saplama bağlar."""
    r = M.Part('rock'); a4, a5, a3 = (q + B2 for q in (_4, _5, _3)); near = lambda q, d: shapely.Point(*q).buffer(d)
    rear = K.inset(RKP, .0075, .0030, near(a4, .0245), near(a3, .0200), poly((.42, -.036, 0), (.42, .1, 0), (.2, .1, 0), (.2, -.036, 0))); front = max(shapely.get_parts(K.inset(RKP, .0066, .0026, near(a4, .0232), near(a5, .0172), rear.buffer(.0050), near(a3, .0168))), key=lambda q: q.area)
    core = RKP.buffer(-.0017); rim = R(RKP.difference(core.buffer(-.0028)), .0044, .0006).chamfer(.0030, .0022).at(RKX); rim.put(r, 'alloy', True, (0,), 2.6); rim.put(r, 'alloy', True, (1,), 4.0)
    f = lambda: R(core, .0047, .0004); g = lambda: f().pocket(front, .0036, 1.4).pocket(rear, .0036, 1.4).boss(a4, .0205, .0056).boss(a5, .0135, .0054).boss(a3, .0130, .0052).at(RKX, f())
    g().put(r, 'link', True, (0,), 2.2); g().put(r, 'link', True, (1,), 3.4); R(RKP, .0050, .0010).boss(a4, .0205, .0056, to=2).at(RKX).put(r, 'link', True, (2, 3), 1.8)
    name = marka.mark('recess', .0074); c = shapely.box(*rear.bounds).centroid; q = M.unit((P4 - P3)[1:])
    for e in (1, -1): r.add(M.plate(name, .0250, .0292, bevel=.0004, R=np.array([[e, 0, 0], [0, -e * q[0], -e * q[1]], [0, q[1], -q[0]]], float).T, o=V(0, c.x, c.y)), 'alloy', 2)  # cebin dibinden yükselen freze yazı
    K.pivot(r, P4, .0298, .0172); K.pivot(r, P5, .0296, .0114); r.both(M.rod(X(P5, .0143), X(P5, .0202), .0100, seg=22), 'ano', 3); return r


PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock}
def _open(a): """Takoz ile kablo ağzı gölge düşürmez: geniş yüzlerin seyrek köşelerinde avuç içi kadar leke bırakıyorlardı."""; return (*a[:2], a[2][~np.isin(a[3][a[2][:, 0]], [M.MATS.index(q) for q in ('rubber', 'dark')])], *a[3:])
OCCLUDERS = lambda P: dict.fromkeys(P, bake.Occluder([_open(p.arrays()) for p in P.values()]))
def FAR(P): """Uzak düzey kendi ağından gölgelenir: kaba köşe, yakın ağın içinde kalınca kapkara çıkıyordu."""; return dict.fromkeys(P, {L: bake.Occluder([_open(bake.level(p, L)) for p in P.values()]) for L in (2, 3)})
def _p(B, y, z, e): return F.vec(B.surf(*(B2 + V(y, z)), e)[0])
# ports: hortumun kadroya girdiği nokta ve dış yön; exit: arkada çıktığı kemik, nokta, yön; caliper: arka kaliperin dingile göre açısı; post: sele borusu ağzı; shock: gövdenin bağlı olduğu uç, haznenin yanı (+1: öne)
META = {'ports': {k: [_p(BODY, *q), [q[2] * .75, -.1, .65]] for k, q in PORT.items()}, 'exit': {'rear': ['arm', F.vec(HOSE), [.10, .30, -.95]], 'gear': ['arm', _p(R(CSP, CSW, .0016).at(CSX), *EXIT['gear']), [-.42, -.12, -.90]]},
        'caliper': .88, 'caliperBone': 'stay', 'post': {'r': .0154, 'top': F.vec(sp(TOP + .0015)), 'dir': F.vec(SDIR)}, 'shock': {'body': 'P5', 'pig': 1}}
LOOK = {'paint': ('#b4e600', .42, 0, .6), 'paintB': ('#141517', .4, 0, 1), 'weld': ('#a6d400', .42, 0, .8), 'anoC': ('#1a1b1e', .32, .85, 0)}
VIEWS = lambda: F.side_views(o)
