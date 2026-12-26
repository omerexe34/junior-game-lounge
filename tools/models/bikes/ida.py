"""Kubik 220: karbon yarış kadrosu. Üst hat kafa borusundan arka dingile tek düz çizgidir; ana mil yüksektedir, zincir onun üstündeki avara dişliden geçer.
Yay üst hatta koşut, alt borunun sırtındaki oyuğa yatar; orta göbeğin üstünde kısa salıncak, iki yanında itme kolları.
Gövde ve arka çatal yandan çizilir, jf/kalip.py çizimi üç boyutlu kalıba çevirir. Karbon araçları jf/karbon.py'dedir (kackar.py buradan alır)."""
import numpy as np
import shapely
from jf import sdf as S, mesh as M, frame as F, kalip as K
from jf.frame import X
from jf.karbon import (Shell, bottom, collar, cover, cups, fillet, gland, head_tube, inside, narrow, occluders, part, peel, sector, slab, split, swept, tyre_env,  # noqa: F401
                       warp, washer)

ID = 'ida'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6; L = o.head; HALF = .0415; HR0, HR1 = .0296, .0268
ax = o.axR; d_ = lambda y, z, x=0.0: ax + np.array([x, y, z])  # dingile göre nokta
steps = lambda k: [np.array([0, *s[k]]) for s in o.sweep]; END = o.sweep[-1]  # süpürme boyunca bir mafsalın yeri
SHOCK = M.unit(P6 - P5)  # amortisör ekseni, arkadan öne
line = lambda z: .022 + .643 * (z + .438)  # üst hat (göbeğe göre)

# ---------------------------------------------------------------- yandan çizim: ana gövde
TT_AX = [h(.080, -.006), b(line(.375), .375), b(line(.20), .20), b(line(.04), .04), b(line(-.012), -.012)]
DT_AX = [h(.040, -.008), b(.4975, .4215), b(.345, .3285), b(.1950, .2370), b(.1360, .1820), b(.0500, .0790), b(.0020, .0140)]
MAST_AX = [b(.3760, -.0470), b(.3380, -.0282), b(.2980, -.0130), b(.2450, -.0190), b(.1780, -.0350), b(.1100, -.0415), b(.0500, -.0290), b(.0, -.0040)]
TT = K.band(TT_AX, [(0, .0200), (.2, .0190), (1, .0185)], [(0, .040), (.2, .0250), (.7, .0190), (1, .0190)])
DT = K.band(DT_AX, [(0, .050), (.13, .0440), (.55, .0420), (.8, .0400), (1, .0290)], [(0, .046), (.13, .0420), (.55, .0430), (.8, .0410), (1, .0310)])
MAST = K.band(MAST_AX, [(0, .0190), (.25, .0190), (.38, .0200), (.55, .0215), (.8, .0190), (1, .0290)], [(0, .0190), (.25, .0190), (.38, .0200), (.55, .0205), (.8, .0195), (1, .0290)])
HEAD = K.poly(h(-.001, -.030), h(-.001, .004), h(L + .001, .004), h(L + .001, -.0285))
WEB = K.poly(h(.030, -.03), b(.500, .400), b(.452, .336), b(.520, .378), h(.080, -.03))
KNOT = K.hull((o.bb, .0305), (P4, .0195), (b(.066, .092), .026))
EAR = K.hull((P6, .0155), (b(.226, .214), .006), (b(.262, .264), .012))
BODY = K.fill(K.fill(K.join(TT, DT, MAST, HEAD, WEB, KNOT), .028).union(EAR), .012)

W = K.widest(K.ridge([h(.052, .0), b(.500, .414), b(.345, .322), b(.195, .230), b(.130, .172), b(.050, .075), b(.0, .010)], [(0, .0290), (.15, .0295), (.5, .0310), (.75, .0335), (.9, .0370), (1, .0385)], .21, .30, .0008),
             K.ridge([h(.082, .0), b(line(.375), .375), b(line(.20), .20), b(line(.0), .0)], [(0, .0275), (.2, .0238), (.6, .0205), (1, .0195)], .16, .22, .0008),
             K.ridge([b(.3760, -.0470), b(.2980, -.0130), b(.1780, -.0350), b(.1100, -.0415), b(.0600, -.0330)], [(0, .0190), (.4, .0190), (.7, .0200), (1, .0230)], .05, .05), k=.005)

# yuvalar: amortisörün oyuğu, itme kolu ile salıncağın iki yandaki cebi
def rocker2(r=0.0): return K.fill(K.chain((P3, .0135 + r), (P4, .0185 + r), (P5, .0135 + r)), .022)
def link_sweep(g):
    """İtme kolunun boştan sonuna süpürdüğü alan."""
    out = [K.hull((a, .0125 + g), (c, .0125 + g)) for a, c in zip(steps('P2'), steps('P3'))]; return K.join(*[p.union(q).convex_hull for p, q in zip(out, out[1:])])
def rock_sweep(g, n=13): return K.join(*[shapely.affinity.rotate(rocker2(g), np.degrees(a), origin=(P4[1], P4[2])) for a in np.linspace(0, END['rock'], n)])


UPST = M.unit(b(.507, -.1120) - b(.3760, -.0470)); TOP = b(.3760, -.0470)  # sele borusunun üst ağzı ve ekseni
PORT = h(.066, -.040, .0245); DIR = M.unit(np.array([.42, .10, .90]))
CAL = .42  # arka kaliperin dingil çevresindeki açısı
FADE = lambda y, z: y - .35 * z  # boyanın karbona indiği yön (göbeğe göre)


# ---------------------------------------------------------------- ana gövde
def tools():
    """Gövdeden oyulan hacimler: yayın ve haznenin yattığı oyuk, amortisörün iki ucu, kol ve salıncak cepleri."""
    pig = P6 + np.array([0, -SHOCK[2], SHOCK[1]]) * .045; bed = S.union(S.cyl(P5 - SHOCK * .01, P6 - SHOCK * .040, .0345, round_=.008), S.cyl(pig + SHOCK * .020, pig - SHOCK * .082, .0215, round_=.004)); head = S.union(S.cyl(P6 - SHOCK * .012, P6 - SHOCK * .09, .0238, round_=.003), S.cyl(pig + SHOCK * .020, pig - SHOCK * .082, .0196, round_=.004), slab(K.hull((P6, .0165), (P6 - SHOCK * .05, .0165)), -.0149, .0149, .0010))
    tail = slab(K.join(*[K.hull((p, .0165), (p + SHOCK * .05, .024)) for p in steps('P5')]), -.0172, .0172, .002)
    pocket = K.fill(K.join(link_sweep(.0030), rock_sweep(.0030)), .012); return bed, head, tail, S.union(slab(pocket, .0192, .0620, .0012), slab(pocket, -.0620, -.0192, .0012))


def shell():
    """Ön üçgenin tek kalıptan çıkan gövdesi."""
    core = K.body(BODY, W, ((1.05, .0120), (.40, .0205)), k=.0030, crown=9)
    core = S.union(core, S.inter(S.cyl(h(.0012), h(L - .0012), HR0, HR1), S.cyl(h(.0016), h(L - .0016), .06)), k=.012)
    core = S.union(core, S.cyl(TOP - UPST * .050, TOP, .0187), k=.007); core = S.union(core, S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0258, round_=.0022), k=.007)
    bed, head, tail, pocket = tools(); core = S.cut(S.cut(core, bed, k=.005), pocket, tail, k=.0022)
    core = S.union(core, S.cyl(X(P1, -.0258), X(P1, .0258), .0212, round_=.0018), k=.006); core = S.union(core, S.cyl(X(P4, -.0192), X(P4, .0192), .0186, round_=.001), k=.003)
    ear = slab(EAR, -.0236, .0236, .0030); core = S.union(core, ear, k=.007); return S.cut(core, head, k=.0016)


def zone(*ps, r=.004): """Yandan verilen (göbeğe göre) bölge, bütün genişlikte."""; return slab(K.poly(*[b(*p) for p in ps], r=r), -.2, .2)


def carcass(f, core):
    """Gövdenin ağı: dışı boya, oyukların içi ve göbeğin çevresi çıplak karbon."""
    bed, head, tail, pocket = tools(); mesh = M.solid(core, .0017, half=True)
    def raw(v, n): return np.minimum(np.minimum(np.abs(pocket(v, 1.0)), np.abs(tail(v, 1.0))) - .0012, FADE(v[:, 1] - o.bb[1], v[:, 2] - o.bb[2]) - .062)
    a, skin = split(mesh, raw); f.add(skin, 'paint'); f.add(a, 'carbon'); return f


def armour(f, core):
    """Alt borunun zırhı: dirseğin altında kalın, köşeli, ortası oluklu lastik; yukarıda taşımalık için ince bir yama."""
    step = lambda v: np.clip(v, 0, 1) ** 2 * (3 - 2 * np.clip(v, 0, 1)); low = curve_low = K.curve2([b(-.030, .000), b(.012, .098), b(.140, .254), b(.200, .291)], 200)
    from scipy.spatial import cKDTree
    T = cKDTree(low); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(low, axis=0), axis=1))])
    def ribs(p):
        d, j = T.query(p[:, 1:]); u = np.abs(p[:, 0]); g = step((.0030 - np.abs((s[j] + u * .55) % .034 - .017)) / .0014); return -.0014 * g * step((.026 - u) / .003) * step((s[j] - .03) / .01) * step((s[-1] - .03 - s[j]) / .01)
    big = zone((-.05, -.004), (-.008, .020), (.028, .095), (.128, .212), (.176, .262), (.196, .310), (.0, .36), (-.08, .06)); f.add(peel(M.solid(cover(core, big, -.0026, .0034, .0014, ribs), .0014, half=True), core), 'rubber')
    small = slab(K.band(DT_AX, -.0325, .070).intersection(shapely.box(*b(.300, 0)[1:], *b(.398, 1)[1:])).buffer(-.006).buffer(.006), -.2, .2); f.add(peel(M.solid(cover(core, small, -.0020, .0016, .0010), .0014, half=True), core), 'rubber')


def taco(f):
    """Alt darbe koruması: zincirin altını ve dış yanını saran naylon kızak, göbeğin kulaklarına bağlı ince levha."""
    R = 34 * .0127 / 2 / np.pi; c = o.bb[1:]; at = lambda r, a: c + r * np.array([np.sin(np.radians(a)), np.cos(np.radians(a))]); x = lambda v: -o.chainX + v
    def sec(r0, r1, a0, a1, r=0.0): t = np.linspace(a0, a1, 48); P = shapely.Polygon([*[at(r1, q) for q in t], *[at(r0, q) for q in t[::-1]]]); return P.buffer(-r).buffer(r) if r else P
    ears = (-118, -64, 2); back = K.soft(K.join(sec(.0232, .0330, -128, 12), sec(.0300, R + .0130, -88, -40), *[K.disc(at(.0285, a), .0066) for a in ears]), .004).difference(K.disc(c, .0232))
    f.add(M.plate(back.difference(K.join(sec(.0410, R + .0005, -83, -66.5, .0028), sec(.0410, R + .0005, -61.5, -45, .0028))), x(.0106), x(.0132), .0005), 'ano')
    for a in ears: f.add(M.bolt(np.array([x(.0106), *at(.0285, a)]), (-1, 0, 0), .0046, h=.0024, kind='dome', seg=16), 'steel', 1); f.add(M.rod(np.array([x(.0130), *at(.0285, a)]), np.array([x(.0190), *at(.0285, a)]), .0050, seg=16), 'ano', 1)
    ri, ro = R + .0088, R + .0176; skid = S.union(slab(sec(ri, ro, -97, -33, .0036), x(-.0084), x(.0136), .0018), slab(sec(R + .0042, ro, -96, -34, .0032), x(-.0084), x(-.0055), .0011), k=.0016)
    cut = [slab(sec(ro - .0012, ro + .01, -88 + 7 * k, -85.6 + 7 * k), x(-.0050), x(.0100), .0006) for k in range(7)]; f.add(M.solid(S.cut(skid, *cut, k=.0006), .0010), 'plastic')
    for a in (-82, -48): f.add(M.bolt(np.array([x(-.0083), *at(R + .0112, a)]), (-1, 0, 0), .0034, h=.0010, kind='dome', seg=14), 'steel', 2)
    return f


def badge(f, core):
    """Kafa borusunun önündeki kabartma amblem: üç yüzü görünen küp."""
    r = .0112; H = [r * np.array([np.cos(np.radians(a)), .98 * np.sin(np.radians(a))]) for a in range(0, 360, 60)]; m = shapely.Polygon(H).difference(shapely.unary_union([shapely.LineString([(0, 0), 1.2 * H[i]]).buffer(.0008) for i in (1, 3, 5)]))
    c = h(L * .50); A = np.stack([o.fwd, o.up, [1, 0, 0]], 1); reg = slab(m, .004, .06); area = S.S(lambda p: reg.fn((p - c) @ A), c - .045, c + .045)
    f.add(peel(M.solid(cover(core, area, -.0012, .0008, .0004), .0007), core), 'label', 1); return f


def fittings(f, core):
    """Gövdenin üstündekiler: kafa takımı, kablo ağızları, çatal takozu, kelepçe, mafsal cıvataları."""
    F.headset(f, o, HR0, HR1, 'ano'); cups(f, o, HR0 - .0004, HR1 - .0004); bottom(f, o, HALF); collar(f, TOP + UPST * .0012, UPST, .0186, 'ano')
    for e in (1, -1): gland(f, core, PORT * [e, 1, 1], DIR * [e, 1, 1])
    for e in (1, -1): f.add(M.bolt(X(P6, e * .0236), (e, 0, 0), .0072, kind='dome'), 'ano')
    f.add(M.rod(X(P6, -.0150), X(P6, .0150), .0049, seg=16), 'steel', 1); return f


def idler(f):
    """Ana milin üstündeki avara dişli: 15 diş, neon göbek, dışında kapak."""
    x = -o.chainX; r = o.idler['r']; T = 15; th = np.arange(T * 12) / (T * 12) * 2 * np.pi; c = np.cos(th * T); rr = r + np.where(c > 0, .0034 * np.abs(c) ** .8, -.0036 * np.abs(c) ** .55); C = X(P1, 0)
    ring = shapely.Polygon(np.stack([P1[1] + rr * np.sin(th), P1[2] + rr * np.cos(th)], 1)); win = K.join(*[K.hull((P1 + [0, .0165 * np.sin(a), .0165 * np.cos(a)], .0042), (P1 + [0, .0182 * np.sin(a), .0182 * np.cos(a)], .0048)) for a in np.arange(6) / 6 * 2 * np.pi])
    f.add(M.plate(ring.difference(K.disc(P1, .0245)), x - .0011, x + .0011, .0003), 'ano'); f.add(M.plate(K.disc(P1, .0250).difference(win), x - .0022, x + .0022, .0006), 'anoC')
    f.add(M.rod(X(P1, -.0420), X(P1, x - .0040), .0105, seg=28), 'ano'); f.add(M.bolt(X(P1, x - .0040), (-1, 0, 0), .0098, h=.0026, hexr=.0036, kind='dome', seg=28), 'ano')
    f.add(M.ring(X(P1, x + .0036), X(P1, x + .0060), .0135, .0095, 32), 'steel', 1); return f


def frame():
    """Ana kadro."""
    f = part('frame', 1.3); core = shell(); carcass(f, core); armour(f, core); fittings(f, core); taco(f); badge(f, core); return idler(f)


# ---------------------------------------------------------------- arka çatal: tek parça karbon
_z = lambda z: z - o.bb[2]; _y = lambda y: y - o.bb[1]
_flare = F.lerp_z([(-.70, .0893), (-.352, .0893), (-.334, .0878), (-.305, .0790), (-.262, .0608), (-.225, .0522), (-.175, .0496), (-.110, .0484), (-.070, .0468), (.05, .0455)])
_thick = F.lerp_z([(-.70, .0107), (-.350, .0107), (-.30, .0118), (-.22, .0135), (-.12, .0140), (-.08, .0165), (-.04, .0170), (.05, .0170)])
def outer(y, z): u, w = _y(y), _z(z); return _flare(w - .030 * np.clip((u - .03) / .10, 0, 1)) - .0030 * np.clip((u - .10) / .06, 0, 1) * np.clip((w + .13) / .06, 0, 1)
def inner(y, z): return outer(y, z) - _thick(_z(z))
SS = K.band([b(line(-.043) - .001, -.043), b(line(-.16), -.16), b(line(-.30), -.30), b(line(-.395) - .004, -.395), b(.012, -.444)], [(0, .0185), (.25, .0175), (.75, .0145), (1, .017)], [(0, .0215), (.25, .0190), (.75, .0145), (1, .018)])
CS = K.band([b(.0560, -.0480), b(.0290, -.120), b(.0095, -.225), b(.0025, -.345), b(.002, -.438)], [(0, .0270), (.2, .0275), (.62, .0215), (1, .0195)], [(0, .0215), (.2, .0235), (.62, .0190), (1, .0185)])
UP = K.band([b(.2700, -.0480), b(.2250, -.0470), b(.1780, -.0400), b(.1150, -.0560), P2], [(0, .0190), (.3, .0230), (.5, .0280), (.75, .0245), (1, .0215)], [(0, .0190), (.3, .0205), (.5, .0215), (.75, .0185), (1, .0175)])
NOSE = K.soft(K.fill(K.join(SS, UP), .024).intersection(K.poly(b(line(.10) + .0222, .10), b(line(-.2) + .0222, -.2), b(-.1, -.2), b(-.1, .10))), .0165)  # üst köşe yuvarlak: üst boru çizgisi kesilmeden arkaya akar
REAR = K.fill(K.join(NOSE, SS.intersection(shapely.box(-9, -9, 9, b(0, -.11)[2])), CS, UP.intersection(shapely.box(-9, -9, b(.17, 0)[1], 9)), K.hull((ax, .0235), (b(.034, -.408), .0165))), .020)
SEAM = lambda v: np.abs(v[:, 0]) - (inner(v[:, 1], v[:, 2]) + outer(v[:, 1], v[:, 2])) / 2
cal_ = lambda r, t: ax + np.array([F.rotor_x(o.hub) + F.POST_X, np.sin(CAL) * r + np.cos(CAL) * t, np.cos(CAL) * r - np.sin(CAL) * t])  # fren kulağı: dingilden r, teğet yönde t


def swing(left_only=False):
    """Arka çatalın katısı; fren kulakları yalnız solda."""
    left = K.plate(REAR, inner, outer, ((1.0, .0030),), ((.9, .0072), (.30, .0130)), k=.0036)
    left = S.union(left, S.cyl(X(P1, .0272), X(P1, .0432), .0212, round_=.0018), S.cyl(X(P2, .0368), X(P2, .0476), .0165, round_=.0014), k=.005); left = S.union(left, S.cyl(X(ax, .0785), X(ax, .0895), .0178, round_=.0014), k=.004)
    bridge = [slab(K.hull((b(.1420, -.0722), .0072), (b(.0980, -.0732), .0072)), -.042, .042, .003), slab(K.hull((b(line(-.100) + .002, -.100), .0092), (b(line(-.126) + .002, -.126), .0085)), -.044, .044, .004)]
    body = S.union(left.mirror(), *bridge, k=.012)
    if not left_only: body = S.union(body, *[S.cyl(cal_(.060, t), cal_(.0805, t), .0112, .0082, round_=.0010) for t in (.037, -.037)], k=.006)
    rx = F.rotor_x(o.hub); seats = S.union(S.cyl(X(P1, .0432), X(P1, .07), .0150), S.cyl(X(P2, .0476), X(P2, .07), .0128))
    cuts = [S.cyl(X(P1, -.0272), X(P1, .0272), .0245), S.cyl(X(P2, -.0368), X(P2, .0368), .0172), S.cyl(X(ax, -.0785), X(ax, 0), .0600), S.cyl(X(ax, 0), X(ax, .0785), .0198), S.cyl(X(ax, rx - .0029), X(ax, rx + .0029), .1045), seats.mirror()]
    return S.cut(S.cut(body, tyre_env(o, .0010), k=.0030), *cuts, k=.0022)


def slap(core):
    """Zincir maşasının ve üst kolun zincire bakan yüzündeki lastik: enine çubuklu."""
    C = K.curve2([b(.0530, -.0500), b(.0290, -.120), b(.0095, -.225), b(.0025, -.345), b(.002, -.438)], 200); low = K.band(C[20:176:6], .040, .0015); high = K.band([b(line(-.135), -.135), b(line(-.22), -.22), b(line(-.335), -.335)], -.0045, .030)
    c = lambda q: np.clip(q, 0, 1)
    def ribs(p): t = (p[:, 2] - o.bb[2]) / .0135 % 1; k = c((.30 - np.abs(t - .5)) / .10); return .0024 * k * k * (3 - 2 * k) * c((SEAM(p) + .0040) / .002)
    return [cover(core, slab(low.intersection(shapely.box(*b(-.1, -.36)[1:], *b(.09, -.105)[1:])), -.2, 0), -.0024, .0016, .0012, ribs), cover(core, slab(high, -.2, 0), -.0024, .0018, .0010)]


OUT = {'rear': (b(.0275, -.282, .0640), M.unit(np.array([.16, .40, -.90]))), 'gear': (d_(-.0045, .044, -.0955), M.unit(np.array([-.14, -.22, -.96])))}


def arm():
    """Arka çatal."""
    s = part('arm', 1.45); core = swing(); raw, skin = split(M.solid(core, .0016), lambda v, n: SEAM(v)); s.add(skin, 'paint'); s.add(raw, 'carbon')
    for g in slap(swing(True)): s.add(peel(M.solid(g, .0013), core), 'rubber')
    F.pivot_cap(s, P1, .0432, .0142, 'anoC', both=False); F.pivot_cap(s, P2, .0476, .0118, 'ano')
    s.add(M.rod(X(ax, -.0950), X(ax, .0925), .0060, seg=20), 'steel'); s.add(M.bolt(X(ax, .0895), (1, 0, 0), .0100, h=.0036, hexr=.0036, kind='dome'), 'ano')
    gland(s, core, OUT['rear'][0], OUT['rear'][1], .62, 'rubber')
    hang = K.soft(K.hull((ax, .0125), (d_(-.027, .010), .0078)), .002).difference(K.disc(ax, .0061)); s.add(M.plate(hang, -.0940, -.0872, .0007), 'ano'); s.add(M.bolt(X(d_(-.027, .010), -.0940), (-1, 0, 0), .0055, kind='cap'), 'steel', 1); return s


# ---------------------------------------------------------------- itme kolları ve salıncak
def stay():
    """Çatalı salıncağa bağlayan iki kısa kol."""
    r = part('stay', 1.2); shape = K.fill(K.chain((P2, .0125), ((P2 + P3) / 2, .0092), (P3, .0125)), .05); w = S.cut(slab(shape, .0285, .0350, .0012), slab(shape.buffer(-.0036).difference(K.disc(P2, .0128)).difference(K.disc(P3, .0128)).buffer(-.0008).buffer(.0008), .0334, .05, .0006), k=.0008)
    r.both(M.solid(w, .0011), 'link'); [r.add(M.rod(X(p, e * .0270), X(p, e * .0372), .0062, seg=16), 'steel', 1) for p in (P2, P3) for e in (1, -1)]; F.pivot_cap(r, P3, .0350, .0098, 'ano', t=.0016); return r


def rock():
    """Salıncak: orta göbeğin üstünde kısa, iki yanaklı tek parça."""
    r = part('rock', 1.2); shape = rocker2(); web = shape.buffer(-.0040).difference(K.disc(P4, .0168)).difference(K.disc(P5, .0118)).difference(K.disc(P3, .0118)).buffer(-.001).buffer(.001)
    side = S.cut(slab(shape, .0204, .0272, .0014), slab(web, .0252, .05, .0006), S.cyl(X(P4, 0), X(P4, .05), .0100), k=.0008); m = P4 + (P5 - P4) * .56; tie = S.cyl(X(m, -.022), X(m, .022), .0078, round_=.001)
    r.add(M.solid(S.union(side.mirror(), tie, k=.003), .0011, half=True), 'link'); F.pivot_cap(r, P4, .0268, .0128, 'anoC')
    for e in (1, -1): r.add(M.bolt(X(P5, e * .0272), (e, 0, 0), .0068, kind='dome'), 'ano')
    r.add(M.rod(X(P5, -.0210), X(P5, .0210), .0049, seg=16), 'steel', 1); return r


PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock}
# ports: hortumların girdiği ağız ve dış yön; exit: arkada çıktığı kemik, ağız, yön; caliper: arka kaliperin açısı; shock: gövde önde (P6), hazne üstte
META = {'ports': {'rear': [F.vec(PORT), F.vec(DIR)], 'gear': [F.vec(PORT * [-1, 1, 1]), F.vec(DIR * [-1, 1, 1])]}, 'exit': {k: ['arm', F.vec(OUT[k][0]), F.vec(OUT[k][1])] for k in ('rear', 'gear')},
        'caliper': CAL, 'caliperBone': 'arm', 'post': {'r': .0157, 'top': F.vec(TOP + UPST * .0012), 'dir': F.vec(UPST)}, 'shock': {'body': 'P6', 'pig': -1}}
LOOK = {'paint': ('#1557f2', .42, 0, 1), 'paintB': ('#17181c', .42, 0, 1), 'anoC': ('#d7f23a', .4, 0, .6), 'rubber': ('#101113', .8, 0, 0)}
OCCLUDERS = occluders
VIEWS = lambda: F.side_views(o)
