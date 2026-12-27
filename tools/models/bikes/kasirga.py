"""Santa Luz V12: 208 mm karbon iniş yarışçısı, 29/27.5. Oyuncunun fotoğrafından ölçülerek çizildi: dış hat ile iki pencerenin kenarı, mafsallar ve
boruların kalınlığı resimden okunan noktalardır (orta göbeğe göre [y, z], metre); gövdenin çizgisi değişecekse önce o noktalar değişir.
Öne dik inen ince üst boru dirsekte yataylaşıp kısa dik sele borusuna döner, altında ince uzun pencere durur. Yaylı amortisör açıklıkta, alttan ve arkadan alt kolun
ittiği gözünden dik dikmenin kulağına yatar; üst kol pencerenin altından arka üçgenin omzuna iner. Gövde yandan çizilir, jf/kalip.py kalıba çevirir (örnek: kackar.py)."""
import numpy as np
import shapely
from jf import sdf as S, mesh as M, frame as F, kalip as K
from jf.frame import X
from jf.karbon import bottom, collar, cover, cups, gland, occluders, part, peel, slab, split, swept, tyre_env, washer

ID = 'kasirga'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6; L = o.head; HALF, HR0, HR1 = .0365, .0292, .0250
ax = o.axR; d_ = lambda y, z, x=0.0: ax + np.array([x, y, z])  # dingile göre nokta
SHOCK = M.unit(P6 - P5); NORM = np.array([0, SHOCK[2], -SHOCK[1]]); END = o.sweep[-1]  # amortisör ekseni (arkadan öne) ve üst yanı
sk = lambda a, n=0.0: P6 - SHOCK * a + NORM * n  # ön gözden geriye a, eksenden yukarı n


def trace(*items, r=.0035):
    """Fotoğraftan okunan hat: tek nokta köşedir, liste o noktalardan geçen düzgün eğri."""
    ps = []
    for i in items: ps += [tuple(q) for q in K.curve2([b(*p) for p in i], 12 * len(i))] if isinstance(i, list) else [K.pt(b(*i))]
    return K.soft(shapely.Polygon(ps).buffer(0), r)


# ---------------------------------------------------------------- yandan çizim: ana gövde
UPST = M.unit(b(.455, -.0557) - b(.400, -.0305)); TOP = b(.4550, -.0557)  # sele borusunun ekseni ve ağzı
OUTER = trace(K.pt(h(L + .001, -.024) - [0, *o.bb[1:]]), [(.622, .444), (.606, .4215), (.580, .3905), (.528, .3290), (.472, .2700), (.4330, .2250), (.4080, .1960), (.3960, .1740), (.3910, .1500), (.3890, .1100), (.3860, .0600), (.3835, .0280), (.3870, .0080), (.3980, -.0080), (.4230, -.0205), (.4600, -.0375)],
              (.4470, -.0725), [(.4350, -.0670), (.4000, -.0520), (.3640, -.0370), (.3450, -.0260), (.3370, -.0120), (.3330, .0050), (.3270, .0350), (.3210, .0750), (.3135, .1150), (.3060, .1390), (.2930, .1520), (.2700, .1575), (.2300, .1580), (.2000, .1555), (.1810, .1480), (.1400, .1070), (.0980, .0640), (.0820, .0440), (.0800, .0200)],
              (.0560, -.0040), (.0300, -.0220), (-.0300, -.0100), (-.0290, .0140), [(-.0060, .0420), (.0300, .0820), (.0800, .1320), (.1190, .1660), (.1600, .1950), (.2160, .2385), (.2900, .2940), (.3700, .3540), (.4300, .3990), (.4760, .4330), (.5030, .4540), (.5190, .4730), (.5270, .4950)], K.pt(h(-.001, .004) - [0, *o.bb[1:]]), K.pt(h(L + .001, .004) - [0, *o.bb[1:]]))
WIN = trace((.3560, .1975), (.2730, .1975), (.2700, .2140), (.5170, .4030), (.5390, .4050), (.5380, .3860), (.3780, .2090), r=.0055)  # büyük pencere
SLOT = trace((.3600, .0530), (.3450, .0530), (.3280, .1500), (.3300, .1545), (.3580, .1540), (.3640, .1420), r=.0048)  # amortisörün üstündeki ince pencere
BODY = OUTER.union(K.join(K.hull((o.bb, .0305), (b(.028, .040), .032)), K.disc(P1, .0290), K.disc(P4, .0150))); BODY = K.fill(BODY, .010).difference(K.join(WIN, SLOT))
POCKET = trace((.5566, .4080), (.5820, .4410), (.5945, .4615), (.5860, .4680), (.5500, .4320), (.5480, .4160), r=.0030)  # kafanın arkasındaki koyu cep: hortumlar buradan girer
DT_AX = [b(.5900, .4850), b(.4990, .4200), b(.3390, .3000), b(.2587, .2400), b(.1870, .1860), b(.1330, .1360), b(.0830, .0900), b(.0300, .0450), b(.0, .0)]

# ---------------------------------------------------------------- arka üçgen
BEAM = trace([(.2140, .0060), (.2085, -.0150), (.2030, -.0330), (.1900, -.0660), (.1740, -.1050), (.1360, -.2000), (.0960, -.3000), (.0760, -.3600), (.0610, -.4020), (.0360, -.4390)], [(.0260, -.4260), (.0420, -.3900), (.0560, -.3500), (.0730, -.3000), (.0920, -.2500), (.1110, -.2000), (.1290, -.1500), (.1460, -.0980), (.1580, -.0600), (.1620, -.0400)], (.1700, .0060))
UP = K.band([b(.1960, .0040), b(.1700, -.0080), b(.1350, -.0180), b(.0950, -.0330), b(.0560, -.0520), P2], [(0, .0170), (.2, .0190), (.5, .0165), (.8, .0170), (1, .0170)], [(0, .0170), (.2, .0190), (.5, .0165), (.8, .0165), (1, .0170)])
CS = trace([(.0170, -.0700), (.0160, -.1000), (.0140, -.1400), (.0125, -.2000), (.0130, -.3000), (.0160, -.3700), (.0230, -.4100), (.0280, -.4400)], [(-.0140, -.4450), (-.0155, -.4000), (-.0180, -.3500), (-.0215, -.2800), (-.0270, -.2000), (-.0295, -.1400), (-.0290, -.1000), (-.0270, -.0700)])
REAR = K.fill(K.join(K.fill(K.join(BEAM, UP, K.hull((b(.196, .004), .0170), (P3, .0145))), .012), K.fill(K.join(UP, CS, K.disc(P2, .0190)), .020), K.hull((ax, .0225), (b(.040, -.412), .0140))), .009)

# Her boruda tek alçak sırt: yanak düz durur, ışığı kenardaki pah böler (fotoğraftaki açık çizgi odur).
W = K.widest(K.ridge(DT_AX, [(0, .0292), (.12, .0306), (.45, .0325), (.7, .0340), (.85, .0378), (1, .0388)], .10, .10),
             K.ridge([b(.6150, .4520), b(.5550, .3900), b(.4800, .3000), b(.4070, .2170), b(.3800, .1750), b(.3745, .1000), b(.3700, .0300)], [(0, .0285), (.14, .0248), (.4, .0225), (1, .0212)], .16, .10),
             K.ridge([b(.4550, -.0557), b(.4000, -.0305), b(.3640, -.0100), b(.3450, .0300), b(.3300, .1000), b(.3180, .1500)], [(0, .0190), (.4, .0200), (1, .0212)], .06, .06),
             K.ridge([b(.3750, .1780), b(.3000, .1770), b(.2400, .1780), b(.1700, .1800)], [(0, .0212), (.5, .0245), (1, .0310)], .10, .10), k=.0045)
WALL, OUT_ = .0322, .0392  # alt kolun yuvasının iç yüzü ile ana mil göbeğinin dış yüzü (|x|)


def tri(g=0.0):
    """Alt kolun yandan görünüşü: ana mil, arka üçgen ve amortisör gözleri arasında üç köşe; amortisörün geçtiği yer boş."""
    q = lambda a, c: tuple((P5 + SHOCK * a + NORM * c)[1:]); neck = shapely.Polygon([q(.0225, .05), q(.0225, -.0130), q(.0330, -.0178), q(.08, -.0178), q(.08, .05)]).buffer(-.004).buffer(.004)
    return K.fill(K.hull((P1, .0165), (P2, .0146), (P5, .0126)).difference(neck), .010).buffer(g)


def tunnel():
    """Amortisörün alt gözü ile alt kolun bütün hareket boyunca süpürdüğü alan."""
    ps = [np.array([0, *s['P5']]) for s in o.sweep]; eye = K.join(*[K.hull((p, .021), (q, .021)) for p, q in zip(ps, ps[1:])])
    return K.fill(K.join(eye, swept(tri(.0024), P1, 0, END['arm'], 9)), .012)


HOLE = tunnel(); _in = K.inset(HOLE, .0012, .16)
TUN = S.S(lambda p: -S.smin(WALL - np.abs(p[:, 0]), _in(p[:, 1], p[:, 2]), .004), [-WALL, *HOLE.bounds[:2]], [WALL, *HOLE.bounds[2:]])
PORT = b(.5775, .4480, .0215); DIR = M.unit(np.array([.40, .52, .75])); CAL = 1.20  # hortum girişi; arka kaliperin dingil çevresindeki açısı: maşanın üstünde


# ---------------------------------------------------------------- ana gövde
def shell():
    """Ön üçgenin tek kalıptan çıkan gövdesi: dolu kurulur, dibi alt kolun döndüğü iki duvara oyulur, amortisörün ön gözüne yarık açılır."""
    core = K.body(BODY, W, ((1.10, .0072), (.42, .0130)), k=.0014, crown=7)
    core = S.union(core, S.inter(S.cyl(h(.0012), h(L - .0012), HR0, HR1), S.cyl(h(.0016), h(L - .0016), .06)), k=.013)
    core = S.union(core, S.cyl(TOP - UPST * .050, TOP, .0187), k=.007); core = S.union(core, S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0262, round_=.0022), k=.008)
    core = S.union(core, S.cyl(X(P4, -.0290), X(P4, .0290), .0150, round_=.0014), k=.010); core = S.union(core, S.cyl(X(P6, -.0270), X(P6, .0270), .0165, round_=.0014), k=.012)
    core = S.cut(core, TUN, k=.0036); core = S.union(core, S.cyl(X(P1, -OUT_), X(P1, OUT_), .0172, round_=.0012), k=.006); core = S.cut(core, S.cyl(X(P1, -WALL), X(P1, WALL), .0185, round_=.001), k=.001)
    pk = slab(POCKET, 0, .2, .0006); near = S.S(lambda p: core.fn(p) + .0030, core.lo, core.hi); pit = S.cut(pk, near, k=.0008); core2 = S.cut(core, pit, pit.mirror(), k=.0012)
    nut = S.cyl(X(P6, .0262), X(P6, .06), .0092, round_=.0008); slot = slab(K.hull((P6, .0165), (sk(.045), .0200)), -.0151, .0151, .0010); return S.cut(core2, slot, S.cyl(sk(.0150), sk(.060), .0300, round_=.006), S.cyl(sk(-.0165, .0460), sk(.060, .0460), .0190, round_=.005), nut, nut.mirror(), k=.0022)


def zone(*ps, r=.004): """Yandan verilen (göbeğe göre) bölge, bütün genişlikte."""; return slab(K.poly(*[b(*p) for p in ps], r=r), -.2, .2)


_pk = K.inset(POCKET, .0006, .02)
def carcass(f, core):
    """Gövdenin ağı: dışı boya, alt kolun yuvası ile kafadaki cebin içi mat siyah."""
    mesh = M.solid(core, .0016, half=True)
    def side(v, n):
        tun = np.maximum(np.abs(TUN(v, 1.0)) - .0012, np.maximum(np.abs(v[:, 0]) - WALL - .0008, v[:, 2] - o.bb[2] - .050)); return np.minimum(tun, np.maximum(-_pk(v[:, 1], v[:, 2]), .004 - np.abs(v[:, 0])))
    raw, skin = split(mesh, side); f.add(skin, 'paint'); f.add(raw, 'plastic'); return f


def armour(f, core):
    """Alt borunun zırhı: dipte dirseğe dek kalın lastik, yukarıda taşımalık için ayrı yastık; ikisi de yandan siyah şerit görünür."""
    def groove(p): u = np.abs(p[:, 0]); s = (p[:, 1] - o.bb[1]) * .8 + (p[:, 2] - o.bb[2]) * .6 - u * .55; return -.0016 * np.clip((.0024 - np.abs((s % .0115) - .00575)) / .0010, 0, 1) * np.clip((.0215 - u) / .002, 0, 1)  # taşıma yastığının ok dişleri
    low = zone((-.060, -.030), (-.022, -.004), (-.012, .024), (.028, .068), (.078, .118), (.122, .154), (.136, .176), (.100, .220), (-.080, .110)); f.add(peel(M.solid(cover(core, low, -.0026, .0042, .0016, groove), .0014, half=True), core), 'rubber')
    mid = zone((.292, .296), (.306, .3035), (.398, .3725), (.421, .400), (.400, .430), (.260, .330)); f.add(peel(M.solid(cover(core, mid, -.0024, .0036, .0016, groove), .0014, half=True), core), 'rubber')


def badge(f, core):
    """Kafa borusunun önündeki kabartma amblem: ufukta yarım güneş, beş ışın."""
    sun = K.disc((0, 0), .0062).intersection(shapely.box(0, -1, 1, 1)); rays = [shapely.LineString([(r0 * np.sin(a), r0 * np.cos(a)) for r0 in (.0084, .0128)]).buffer(.00085) for a in np.radians([18, 54, 90, 126, 162])]
    m = shapely.unary_union([sun, *rays, shapely.box(-.0032, -.0128, -.0015, .0128)]).buffer(.0002); m = shapely.affinity.translate(m, -.004, 0); c = h(L * .52);
    D = K.inset(m, .0004, .010); area = S.S(lambda p: np.maximum(-D((p - c) @ o.up, p[:, 0]), .010 - (p - c) @ o.fwd), c - .045, c + .045); f.add(peel(M.solid(cover(core, area, -.0012, .0009, .0004), .0006), core), 'alloy', 1)


def frame():
    """Ana kadro."""
    f = part('frame', 1.0); core = shell(); carcass(f, core); armour(f, core); badge(f, core)
    F.headset(f, o, HR0, HR1, 'ano'); cups(f, o, HR0 - .0004, HR1 - .0004); bottom(f, o, HALF); collar(f, TOP + UPST * .0012, UPST, .0186, 'ano'); F.pivot_cap(f, P1, OUT_, .0132, 'ano')
    for e in (1, -1): gland(f, core, PORT * [e, 1, 1], DIR * [e, 1, 1]); f.add(M.bolt(X(P6, e * .0256), (e, 0, 0), .0072, kind='dome'), 'ano')
    f.add(M.rod(X(P6, -.0150), X(P6, .0150), .0049, seg=16), 'steel', 1); return f


# ---------------------------------------------------------------- alt kol
def arm():
    """Alt kol: tünel duvarlarının arasında döner, arka üçgeni ve amortisörün arka gözünü taşır."""
    a = part('arm', 1.25); mid = (P1 + P2 + P5) / 3; hole = K.fill(K.hull(*[(mid + (p - mid) * .42, .0045) for p in (P1, P2, P5)]), .002); plate = S.cut(slab(tri(), .0218, .0282, .0014), slab(hole, 0, .05), k=.0014)
    side = S.union(plate, S.cyl(X(P1, .0170), X(P1, .0306), .0152, round_=.0010), S.cyl(X(P2, .0190), X(P2, .0390), .0142, round_=.0012), S.cyl(X(P5, .0150), X(P5, .0282), .0122, round_=.0008), k=.0020)
    core = S.union(side.mirror(), S.cyl(X(P1, -.027), X(P1, .027), .0108), S.cyl(X(P2, -.030), X(P2, .030), .0110), k=.004); a.add(M.solid(core, .0012, half=True), 'link')
    washer(a, P1, .0302, .0322, .0140); washer(a, P2, .0385, .0412, .0125); a.add(M.rod(X(P5, -.0235), X(P5, .0235), .0049, seg=14), 'steel', 1)
    for e in (1, -1): a.add(M.bolt(X(P5, e * .0282), (e, 0, 0), .0066, kind='flat'), 'steel', 1)
    return a


# ---------------------------------------------------------------- arka üçgen: tek parça karbon
_z = lambda z: z - o.bb[2]; _y = lambda y: y - o.bb[1]
_flare = F.lerp_z([(-.70, .0850), (-.370, .0850), (-.345, .0830), (-.310, .0745), (-.265, .0600), (-.225, .0530), (-.175, .0505), (-.110, .0498), (-.050, .0500), (.0, .0480), (.030, .0452), (.10, .0450)])
_thick = F.lerp_z([(-.70, .0106), (-.330, .0106), (-.29, .0116), (-.22, .0132), (-.13, .0128), (-.085, .0096), (-.05, .0090), (.05, .0090)])
def outer(y, z): return _flare(_z(z))
def inner(y, z): return outer(y, z) - _thick(_z(z))
SEAM = lambda v: np.abs(v[:, 0]) - (inner(v[:, 1], v[:, 2]) + outer(v[:, 1], v[:, 2])) / 2
cal_ = lambda r, t: ax + np.array([F.rotor_x(o.hub) + F.POST_X, np.sin(CAL) * r + np.cos(CAL) * t, np.cos(CAL) * r - np.sin(CAL) * t])  # fren kulağı: dingilden r, teğet yönde t


WEB = slab(K.hull((b(.1480, -.0520), .0060), (b(.0560, -.0660), .0080)), -.044, .044, .003)  # iki dikmeyi lastiğin önünde bağlayan siyah perde


def swing(left_only=False):
    """Arka üçgenin katısı; dikmeleri lastiğin önünde perde bağlar, fren kulakları yalnız solda, maşanın üstünde."""
    left = K.plate(REAR, inner, outer, ((1.0, .0030),), ((.9, .0060), (.30, .0110)), k=.0030); left = S.union(left, S.cyl(X(P2, .0412), X(P2, .0504), .0166, round_=.0014), S.cyl(X(P3, .0350), X(P3, .0440), .0145, round_=.0014), k=.005)
    left = S.union(left, S.cyl(X(ax, .0742), X(ax, .0852), .0178, round_=.0014), k=.004); body = S.union(left.mirror(), WEB, k=.012)
    if not left_only: body = S.union(body, *[S.cyl(cal_(.046, t * .72), cal_(.0805, t), .0120, .0082, round_=.0010) for t in (.037, -.037)], k=.010)
    rx = F.rotor_x(o.hub); seats = S.cyl(X(P2, .0504), X(P2, .07), .0130)
    cuts = [S.cyl(X(P2, -.0412), X(P2, .0412), .0168), S.cyl(X(P3, .0440), X(P3, .07), .0180), S.cyl(X(ax, -.0742), X(ax, 0), .1090), S.cyl(X(ax, 0), X(ax, .0742), .0190), S.cyl(X(ax, rx - .0029), X(ax, rx + .0029), .1045), seats.mirror()]
    return S.cut(S.cut(body, tyre_env(o, .0010), k=.0030), *cuts, k=.0022)


def slap():
    """Zincir maşasını saran siyah koruyucu: üst kenarında zincire bakan dişler; omuzda da çamura karşı ince siyah şerit."""
    core = swing(True); c = lambda q: np.clip(q, 0, 1); side = slab(K.poly(b(.05, -.120), b(.05, -.362), b(-.05, -.372), b(-.05, -.128), r=.003).difference(BEAM.buffer(.004)), -.2, 0)
    def ribs(p): t = (p[:, 2] - o.bb[2]) / .0195 % 1; k = c((.16 - np.abs(t - .5)) / .06); return .0036 * k * k * (3 - 2 * k) * c((p[:, 1] - o.bb[1] - .006) / .004)
    fin = K.poly(b(.186, -.100), b(.224, -.016), b(.208, -.010), b(.170, -.095), r=.0015); fin = slab(fin, -.0490, .0490)
    return [(cover(core, side, -.0024, .0016, .0012, ribs), 1), (cover(core, side, -.0024, .0042, .0010), 4), (cover(core, fin, -.0024, .0022, .0009), 3)]


OUT = {'rear': (b(.0740, -.352, .0850), M.unit(np.array([.25, .55, -.80]))), 'gear': (d_(-.0045, .044, -.0905), M.unit(np.array([-.14, -.22, -.96])))}


def stay():
    """Tek parça karbon arka üçgen."""
    s = part('stay', 1.55); core = swing(); raw, skin = split(M.solid(core, .0016), lambda v, n: SEAM(v)); s.add(skin, 'paint'); s.add(raw, 'rubber')
    for g, keep in slap(): s.add(peel(M.solid(g, .0013), core), 'rubber', keep)
    F.pivot_cap(s, P2, .0504, .0118, 'ano'); s.add(M.rod(X(ax, -.0905), X(ax, .0880), .0060, seg=20), 'steel'); s.add(M.bolt(X(ax, .0852), (1, 0, 0), .0100, h=.0034, hexr=.0036, kind='dome'), 'ano')
    hang = K.soft(K.hull((ax, .0125), (d_(-.027, .010), .0078)), .002).difference(K.disc(ax, .0061)); s.add(M.plate(hang, -.0905, -.0838, .0007), 'ano'); s.add(M.bolt(X(d_(-.027, .010), -.0905), (-1, 0, 0), .0055, kind='cap'), 'steel', 1)
    for e, k in ((1, 'rear'), (-1, 'gear')): gland(s, core, *OUT[k], .62, 'rubber')
    return s


# ---------------------------------------------------------------- üst kol
def rock():
    """Üst kol: pencerenin altındaki mafsaldan arka üçgenin omzuna dik inen dövme kol; iki yanağında birer uzun pencere vardır, arkası görünür; pencerenin pahı parlak alüminyumdur."""
    r = part('rock', 1.2); mid = lambda t: P4 + (P3 - P4) * t; shape = K.fill(K.join(K.hull((P4, .0152), (mid(.22) + [0, 0, .001], .0100)), K.hull((mid(.15), .0136), (mid(.85), .0134)), K.hull((mid(.80), .0136), (P3, .0150))), .012); x = F.lerp_z([(P4[2], .0362), (P3[2], .0502)])
    y0, y1 = P4[1], P3[1]; fx = lambda y, z: .0502 + (.0362 - .0502) * np.clip((y - y1 - .018) / (y0 - y1 - .036), 0, 1)
    holes = [slab(K.hull((mid(a), .0062), (mid(c), .0062)), -.05, .05) for a, c in ((.30, .70),)]
    side = S.cut(S.union(slab(shape, -.0050, .0050, .0014), S.cyl(X(P3, -.0056), X(P3, .0054), .0138, round_=.0010), S.cyl(X(P4, -.0064), X(P4, .0054), .0146, round_=.0010), k=.0010), *holes, k=.0010)
    r.add(M.solid(F.warp_x(side, fx, pad=.045).mirror(), .0011, half=True), 'link'); par = slab(K.hull((mid(.30), .0084), (mid(.70), .0084)).difference(K.hull((mid(.30), .0061), (mid(.70), .0061))), .0040, .0054, .0004); r.add(M.solid(F.warp_x(par, fx, pad=.045), .0009), 'alloy', 1); q = M.solid(F.warp_x(par, fx, pad=.045), .0009); r.add((q[0] * [-1, 1, 1], q[1] * [-1, 1, 1], q[2][:, ::-1]), 'alloy', 1); F.pivot_cap(r, P4, .0414, .0112, 'ano'); F.pivot_cap(r, P3, .0554, .0108, 'ano'); washer(r, P3, .0436, .0450, .0112); washer(r, P4, .0286, .0300, .0125); return r


PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock}
# ports: hortumların girdiği ağız ve dış yön; exit: arkada çıktığı kemik, ağız, yön; caliper: arka kaliperin açısı; shock: gövde önde (P6), hazne üstte
META = {'ports': {'rear': [F.vec(PORT), F.vec(DIR)], 'gear': [F.vec(PORT * [-1, 1, 1]), F.vec(DIR * [-1, 1, 1])]}, 'exit': {k: ['stay', F.vec(OUT[k][0]), F.vec(OUT[k][1])] for k in ('rear', 'gear')},
        'wide': [[.058, .622, .098], [.050, .495, .086], [.036, .405, .066]],  # ön fren hortumunun geniş yayı, çatal yerelinde
        'caliper': CAL, 'caliperBone': 'stay', 'post': {'r': .0157, 'top': F.vec(TOP + UPST * .0012), 'dir': F.vec(UPST)}, 'shock': {'body': 'P6', 'pig': -1}}
LOOK = {'paint': ('#3f4703', .42, 0, 1), 'paintB': ('#e9ff17', .40, 0, 1), 'anoC': ('#1a1b1e', .32, .85, 0), 'rubber': ('#101113', .8, 0, 0)}
OCCLUDERS = occluders
VIEWS = lambda: F.side_views(o)
