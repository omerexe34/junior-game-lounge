"""Santa Luz Drifter: 170 mm karbon enduro, 29/27.5. Amortisör alçakta yatar: orta göbeğin üstündeki kısa alt kol onu sele borusunun dibindeki
tünelden öne, alt borunun sırtındaki kulağa iter. Kafadan sele kümesine tek düz üst hat, aşağıda dizi gibi genişleyen dip, dikmeli tek parça arka üçgen;
kaynak yoktur, bütün yüzler birbirine akar. Gövde yandan çizilir, jf/kalip.py çizimi üç boyutlu kalıba çevirir (örnek: ida.py)."""
import numpy as np
import shapely
from scipy.spatial import cKDTree
from jf import sdf as S, mesh as M, frame as F, kalip as K
from jf.frame import X
from jf.karbon import bottom, collar, cover, cups, gland, occluders, part, peel, slab, split, swept, tyre_env, washer

ID = 'kackar'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6; L = o.head; HALF, HR0, HR1 = .0365, .0292, .0250
ax = o.axR; d_ = lambda y, z, x=0.0: ax + np.array([x, y, z])  # dingile göre nokta
SHOCK = M.unit(P6 - P5); NORM = np.array([0, SHOCK[2], -SHOCK[1]]); END = o.sweep[-1]  # amortisör ekseni (arkadan öne) ve üst yanı
sk = lambda a, n=0.0: P6 - SHOCK * a + NORM * n  # ön gözden geriye a, eksenden yukarı n

# ---------------------------------------------------------------- yandan çizim: ana gövde
T0, TS = (.6065, .4500), .4640; top = lambda z: T0[0] - TS * (T0[1] - z)  # üst borunun sırtı
UPST = M.unit(b(.402, -.0723) - b(.300, -.0460)); TOP = b(.4020, -.0723); st = lambda y: -.0460 - (y - .300) * .2578  # sele borusunun ekseni ve ağzı
TT_AX = [b(top(.440), .440), b(top(.30), .30), b(top(.14), .14), b(top(.02), .02), b(top(-.062), -.062)]
DT_AX = [h(.032, -.026), b(.4150, .3900), b(.2950, .2940), b(.1560, .1830), b(.0760, .1120), b(.0250, .0600), b(.0000, .0120)]
MAST_AX = [TOP, b(.300, -.0460), b(.235, -.0270), b(.170, -.0060), b(.110, .0040), b(.050, .0020), b(.0, .0)]
TT = K.band(TT_AX, 0.0, [(0, .066), (.25, .054), (.6, .0425), (1, .0385)])
DT = K.band(DT_AX, [(0, .044), (.2, .0410), (.5, .0370), (.8, .0350), (1, .0290)], [(0, .046), (.2, .0420), (.5, .0390), (.8, .0370), (1, .0300)])
MAST = K.band(MAST_AX, [(0, .0186), (.25, .0190), (.42, .0225), (.6, .0330), (.75, .0400), (.9, .0350), (1, .0290)], [(0, .0186), (.25, .0190), (.42, .0215), (.6, .0300), (.75, .0420), (.9, .0420), (1, .0290)])
HEAD = K.poly(h(-.001, -.031), h(-.001, .004), h(L + .001, .004), h(L + .001, -.027))
EAR = K.hull((P6, .0150), (b(.128, .150), .010), (b(.196, .222), .006))
BODY = K.fill(K.fill(K.join(TT, DT, MAST, HEAD, K.hull((o.bb, .0305), (b(.028, .040), .032))), .030).union(EAR), .014)

# ---------------------------------------------------------------- arka üçgen
SS = K.band([b(.2860, -.1160), b(.2560, -.1600), b(.1880, -.2330), b(.1150, -.3120), b(.0520, -.3860), b(.0120, -.4400)], [(0, .0155), (.2, .0170), (.6, .0140), (1, .0170)], [(0, .0165), (.2, .0190), (.6, .0140), (1, .0180)])
CS = K.band([b(.0360, -.0430), b(.0250, -.0800), b(.0120, -.1500), b(.0050, -.2400), b(.0040, -.3500), b(.0100, -.4400)], [(0, .0150), (.18, .0240), (.6, .0200), (1, .0175)], [(0, .0170), (.18, .0230), (.6, .0195), (1, .0180)])
UP = K.band([b(.2720, -.1340), b(.2200, -.1330), b(.1500, -.1100), b(.0800, -.0790), P2], [(0, .0150), (.3, .0150), (.6, .0135), (1, .0175)], [(0, .0150), (.3, .0140), (.6, .0130), (1, .0165)])
REAR = K.fill(K.join(K.soft(K.fill(K.join(SS.difference(shapely.box(*b(.2, -.125)[1:], *b(.5, .1)[1:])), UP, K.disc(P3, .0190)), .020), .010), CS, K.hull((ax, .0225), (b(.040, -.412), .0150)), K.disc(P2, .0190)), .020)
ROCK = K.fill(K.chain((P3, .0140), (P3 * .5 + P4 * .5 + [0, .002, 0], .0140), (P4, .0178)), .05)

def off(ps, ds):
    """Çizginin yukarı kaydırılmışı: noktalar ps, her birinde dik pay ds."""
    P = np.array([K.pt(p) for p in ps]); t = np.gradient(P, axis=0); n = np.stack([t[:, 1], -t[:, 0]], 1) / np.linalg.norm(t, axis=1)[:, None]; return P + n * np.sign(n[:, :1]) * np.asarray(ds)[:, None]


# Her boruda tek net sırt: üstünde göğe bakan dik yüz, altında dik duran yanak. Işığı bölen budur, araya ikinci kırım girmez.
W = K.widest(K.ridge(off([h(.046, .0), *DT_AX[1:]], [.008, .0130, .0140, .0125, .0085, .0040, .0]), [(0, .0292), (.12, .0306), (.45, .0326), (.7, .0345), (.85, .0378), (1, .0388)], [(0, .66), (.62, .66), (.86, .24), (1, .12)], [(0, .07), (1, .07)], .0003),
             K.ridge([h(.092, .0), b(top(.40) - .0175, .40), b(top(.25) - .0150, .25), b(top(.08) - .0135, .08), b(top(-.066) - .0130, -.066)], [(0, .0278), (.25, .0246), (.65, .0214), (1, .0198)], .68, .12, .0003),
             K.ridge([TOP, b(.300, -.0460), b(.250, -.0315), b(.200, -.0140), b(.150, .0020), b(.095, .0060), b(.030, .0010)], [(0, .0188), (.2, .0194), (.30, .0206), (.42, .0264), (.52, .0324), (.61, .0364), (.74, .0390), (1, .0392)], .06, .06), k=.0045)
BELLY = -1; TOPLINE = lambda y, z: top(z - o.bb[2]) - (y - o.bb[1])  # alt borunun karnının yönü; üst hattın altına düşey uzaklık
WALL, OUT_ = .0322, .0392  # tünel duvarının iç yüzü ile ana mil göbeğinin dış yüzü (|x|)


def tri(g=0.0):
    """Alt kolun yandan görünüşü: ana mil, arka üçgen ve amortisör gözleri arasında üç köşe; amortisörün geçtiği yer boş."""
    q = lambda a, c: tuple((P5 + SHOCK * a + NORM * c)[1:]); neck = shapely.Polygon([q(.0225, .05), q(.0225, -.0130), q(.0330, -.0178), q(.08, -.0178), q(.08, .05)]).buffer(-.004).buffer(.004)
    return K.fill(K.hull((P1, .0165), (P2, .0146), (P5, .0126)).difference(neck), .010).buffer(g)


def tunnel():
    """Amortisörün (en kalını yaylı) ve alt kolun bütün hareket boyunca süpürdüğü alan."""
    def bar(q):
        u = M.unit(q - P6); n = np.array([0, -u[2], u[1]]) * .0335; return [tuple(p[1:]) for p in (P6 + u * .074 + n, P6 + u * .074 - n, q - u * .020 - n, q - u * .020 + n)]
    ps = [np.array([0, *s['P5']]) for s in o.sweep]; body = K.join(*[shapely.MultiPoint(bar(p) + bar(q)).convex_hull for p, q in zip(ps, ps[1:])])
    return K.fill(K.join(body, swept(tri(.0024), P1, 0, END['arm'], 9)), .012)


HOLE = tunnel(); _in = K.inset(HOLE, .0012, .16)
def _tun(p): x = np.abs(p[:, 0]); d = .022 * np.clip(x / WALL, 0, 1) ** 3 * np.clip((p - P6) @ NORM / .030, 0, 1) - _in(p[:, 1], p[:, 2]); return -S.smin(WALL - x, -d, .004)
TUN = S.S(_tun, [-WALL, *HOLE.bounds[:2]], [WALL, *HOLE.bounds[2:]])  # tavanı kemerlidir: duvarların ağzı basamaksız kapanır
PORT = h(.060, -.042, .0245); DIR = M.unit(np.array([.42, .10, .90])); CAL = .46  # hortum girişi; arka kaliperin dingil çevresindeki açısı


# ---------------------------------------------------------------- ana gövde
def shell():
    """Ön üçgenin tek kalıptan çıkan gövdesi: dolu kurulur, dibi amortisörün geçtiği iki duvara oyulur."""
    near = K.inset(HOLE, .003, .40); fade = lambda lo, hi: lambda y, z: lo + (hi - lo) * (lambda t: t * t * (3 - 2 * t))(np.clip((-near(y, z) - .002) / .060, 0, 1))  # tünel duvarının kenarı dolgun kalır: pah orada söner
    ramp = lambda v, a, c: np.interp(v, [a, c], [0, 1]); D = K.curve2(DT_AX, 300); T_ = cKDTree(D)
    def under(y, z):  # alt yüz: alt borunun karnı ile üst borunun altı geniş pahla içeri döner, gölgede kalıp yanağı inceltir
        q = np.stack([y, z], 1); j = np.clip(T_.query(q)[1], 1, 298); t = D[j + 1] - D[j - 1]; lo = (q[:, 1] - D[j][:, 1]) * t[:, 0] - (q[:, 0] - D[j][:, 0]) * t[:, 1]; lo = lo / np.hypot(*t.T) * np.sign(BELLY)
        return .0195 * np.maximum(ramp(lo, .002, .010) * ramp(j / 299, .97, .80), .66 * ramp(TOPLINE(y, z), .024, .030) * ramp(TOPLINE(y, z), .062, .050) * ramp(z - o.bb[2], -.055, -.015)) * ramp(z - o.bb[2], .420, .385) + 1e-6
    core = K.body(BODY, W, ((1.10, fade(.0040, .0085)), (.60, under)), k=.0014, crown=7); core = S.cut(core, S.cyl(sk(.034), sk(.125), .0355, round_=.014), k=.016)
    core = S.union(core, S.inter(S.cyl(h(.0012), h(L - .0012), HR0, HR1), S.cyl(h(.0016), h(L - .0016), .06)), k=.013)
    core = S.union(core, S.cyl(TOP - UPST * .050, TOP, .0187), k=.007); core = S.union(core, S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0262, round_=.0022), k=.008)
    core = S.union(core, S.cyl(X(P4, -.0218), X(P4, .0218), .0186, round_=.0014), k=.012)
    core = S.cut(core, TUN, k=.0036); core = S.union(core, S.cyl(X(P1, -OUT_), X(P1, OUT_), .0172, round_=.0012), k=.006)
    core = S.cut(core, S.cyl(X(P1, -WALL), X(P1, WALL), .0185, round_=.001), k=.001); ear = slab(EAR, -.0240, .0240, .0036); core = S.union(core, ear, k=.009); ear2 = S.cyl(X(P6, .0252), X(P6, .06), .0118, round_=.001); core = S.cut(core, ear2, ear2.mirror(), k=.0016)
    slot = slab(K.hull((P6, .0155), (P6 + [0, .05, .0], .0155), (sk(.045), .0155)), -.0151, .0151, .0010); return S.cut(core, slot, S.cyl(sk(.0215), sk(.060), .0290, round_=.004), k=.0022)


def zone(*ps, r=.004): """Yandan verilen (göbeğe göre) bölge, bütün genişlikte."""; return slab(K.poly(*[b(*p) for p in ps], r=r), -.2, .2)


def carcass(f, core):
    """Gövdenin ağı: dışı boya, tünelin içi mat siyah."""
    mesh = M.solid(core, .0016, half=True)
    raw, skin = split(mesh, lambda v, n: np.maximum(np.abs(TUN(v, 1.0)) - .0012, np.maximum(np.abs(v[:, 0]) - WALL - .0008, v[:, 2] - o.bb[2] - .050))); f.add(skin, 'paint'); f.add(raw, 'plastic'); return f


def armour(f, core):
    """Alt borunun zırhı: dirseğin altında enine oluklu kalın lastik, yukarıda taşımalık için ince yama."""
    step = lambda v: np.clip(v, 0, 1) ** 2 * (3 - 2 * np.clip(v, 0, 1)); low = K.curve2([b(-.030, .000), b(.000, .070), b(.050, .135), b(.128, .210), b(.182, .253)], 220); T = cKDTree(low); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(low, axis=0), axis=1))])
    def ribs(p):
        d, j = T.query(p[:, 1:]); u = np.abs(p[:, 0]); g = step((.0032 - np.abs((s[j] + u * .55) % .027 - .0135)) / .0014); return -.0015 * g * step((.027 - u) / .003) * step((s[j] - .03) / .01) * step((s[-1] - .022 - s[j]) / .01)
    big = zone((-.05, -.016), (-.012, .012), (.012, .056), (.058, .112), (.118, .168), (.160, .200), (.163, .245), (.09, .34), (-.08, .10)); f.add(peel(M.solid(cover(core, big, -.0026, .0032, .0014, ribs), .0014, half=True), core), 'rubber')
    small = slab(K.band(DT_AX, -.0385, .070).intersection(shapely.box(*b(.300, 0)[1:], *b(.392, 1)[1:])).buffer(-.006).buffer(.006), -.2, .2); f.add(peel(M.solid(cover(core, small, -.0020, .0016, .0010), .0014, half=True), core), 'rubber')


C2 = K.curve2(DT_AX, 400); N2 = np.stack([(lambda t: np.array([-t[1], t[0]]) / np.hypot(*t))(C2[min(i + 1, 399)] - C2[max(i - 1, 0)]) for i in range(400)])
def back(t, d=0.0):
    """Alt borunun sırtında, çizgi boyunca t'deki nokta ve dışa bakan yön."""
    c, n = C2[int(t * 399)], N2[int(t * 399)]; q = shapely.LineString([c, c + n * .09]).intersection(BODY.boundary); q = np.array(shapely.get_coordinates(q)[0]); return np.array([0, *(q + n * d)]), np.array([0, *n])


def box(f, core):
    """Alt borunun sırtındaki eşya gözü: conta payıyla ayrılan kapak, mandalı ve üstündeki matara cıvataları."""
    t0, t1 = .275, .585; ts = np.linspace(t0, t1, 40); mid = [back(t)[0][1:] for t in ts]; nn = [back(t)[1][1:] for t in ts]
    lid = slab(shapely.Polygon([p + n * .02 for p, n in zip(mid, nn)] + [p - n * .012 for p, n in zip(mid, nn)][::-1]).buffer(0), -.0150, .0150, .003)
    f.add(peel(M.solid(cover(core, S.S(lambda p: lid.fn(p) - .0015, lid.lo - .002, lid.hi + .002), -.0026, .0004, .0004), .0012, half=True), core), 'rubber', 1); f.add(peel(M.solid(cover(core, lid, -.0026, .0013, .0008), .0013, half=True), core), 'paint', 3)
    for t in (.375, .485): p, n = back(t, .0012); f.add(M.lathe([(.0070, -.001), (.0070, .0010), (.0062, .0017), (.0036, .0017)], p, n, 20), 'ano', 1); f.add(M.bolt(p + n * .0008, n, .0042, h=.0026, kind='dome', seg=14), 'steel', 1)
    p, n = back(.305, .0012); u = np.array([0, -n[2], n[1]]); R = np.stack([[1, 0, 0], n, u]); f.add(M.solid(S.union(S.box(p, (.0125, .0034, .0062), R, .0022), S.box(p + n * .0030 - u * .003, (.0055, .0022, .0050), R, .0016), k=.002), .0009, half=True), 'ano')


def badge(f, core):
    """Kafa borusunun önündeki kabartma amblem: ufukta yarım güneş, beş ışın."""
    sun = K.disc((0, 0), .0062).intersection(shapely.box(0, -1, 1, 1)); rays = [shapely.LineString([(r0 * np.sin(a), r0 * np.cos(a)) for r0 in (.0084, .0128)]).buffer(.00085) for a in np.radians([18, 54, 90, 126, 162])]
    m = shapely.unary_union([sun, *rays, shapely.box(-.0032, -.0128, -.0015, .0128)]).buffer(.0002); m = shapely.affinity.translate(m, -.004, 0); c = h(L * .52);
    D = K.inset(m, .0004, .010); area = S.S(lambda p: np.maximum(-D((p - c) @ o.up, p[:, 0]), .010 - (p - c) @ o.fwd), c - .045, c + .045); f.add(peel(M.solid(cover(core, area, -.0012, .0009, .0004), .0006), core), 'alloy', 1)


def frame():
    """Ana kadro."""
    f = part('frame', 1.15); core = shell(); carcass(f, core); armour(f, core); box(f, core); badge(f, core)
    F.headset(f, o, HR0, HR1, 'ano'); cups(f, o, HR0 - .0004, HR1 - .0004); bottom(f, o, HALF); collar(f, TOP + UPST * .0012, UPST, .0186, 'ano'); F.pivot_cap(f, P1, OUT_, .0132, 'ano')
    for e in (1, -1): gland(f, core, PORT * [e, 1, 1], DIR * [e, 1, 1]); f.add(M.bolt(X(P6, e * .0250), (e, 0, 0), .0076, kind='dome'), 'ano')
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
_flare = F.lerp_z([(-.70, .0850), (-.350, .0850), (-.330, .0838), (-.300, .0755), (-.262, .0600), (-.225, .0525), (-.175, .0500), (-.110, .0492), (-.070, .0498), (.05, .0500)])
_thick = F.lerp_z([(-.70, .0106), (-.330, .0106), (-.29, .0116), (-.22, .0132), (-.13, .0128), (-.085, .0096), (-.05, .0090), (.05, .0090)])
def outer(y, z): u, w = _y(y), _z(z); return _flare(w - .030 * np.clip((u - .03) / .10, 0, 1))
def inner(y, z): u, w = _y(y), _z(z); return outer(y, z) - _thick(w)
SEAM = lambda v: np.abs(v[:, 0]) - (inner(v[:, 1], v[:, 2]) + outer(v[:, 1], v[:, 2])) / 2
cal_ = lambda r, t: ax + np.array([F.rotor_x(o.hub) + F.POST_X, np.sin(CAL) * r + np.cos(CAL) * t, np.cos(CAL) * r - np.sin(CAL) * t])  # fren kulağı: dingilden r, teğet yönde t


WEB = slab(K.hull((b(.2400, -.1330), .0084), (b(.1500, -.0985), .0068)), -.044, .044, .003)  # iki dikmeyi lastiğin önünde bağlayan perde: siyahtır, amortisörü çamurdan koruyan kanat gibi durur


def swing(left_only=False):
    """Arka üçgenin katısı; dikmeleri lastiğin önünde geniş bir perde bağlar, fren kulakları yalnız solda."""
    left = K.plate(REAR, inner, outer, ((1.0, .0030),), ((.9, .0068), (.30, .0125)), k=.0034); left = S.union(left, S.cyl(X(P2, .0412), X(P2, .0500), .0166, round_=.0014), S.cyl(X(P3, .0406), X(P3, .0506), .0162, round_=.0014), k=.005)
    left = S.union(left, S.cyl(X(ax, .0742), X(ax, .0852), .0178, round_=.0014), k=.004); body = S.union(left.mirror(), WEB, k=.012)
    if not left_only: body = S.union(body, *[S.cyl(cal_(.060, t), cal_(.0805, t), .0112, .0082, round_=.0010) for t in (.037, -.037)], k=.006)
    rx = F.rotor_x(o.hub); seats = S.union(S.cyl(X(P2, .0500), X(P2, .07), .0130), S.cyl(X(P3, .0506), X(P3, .07), .0125))
    cuts = [S.cyl(X(P2, -.0412), X(P2, .0412), .0168), S.cyl(X(P3, -.0406), X(P3, .0406), .0170), S.cyl(X(ax, -.0742), X(ax, 0), .1090), S.cyl(X(ax, 0), X(ax, .0742), .0190), S.cyl(X(ax, rx - .0029), X(ax, rx + .0029), .1045), seats.mirror()]
    return S.cut(S.cut(body, tyre_env(o, .0010), k=.0030), *cuts, k=.0022)


def slap():
    """Zincir maşasının ve üst kolun zincire bakan yüzündeki kaburgalı lastik."""
    C = K.curve2([b(.0360, -.0430), b(.0250, -.0800), b(.0120, -.1500), b(.0050, -.2400), b(.0040, -.3500), b(.0100, -.4400)], 200); low = K.band(C[22:176:6], .040, .0015); high = K.band([b(.2240, -.1945), b(.1500, -.2740), b(.0800, -.3530)], -.0045, .030); core = swing(True); c = lambda q: np.clip(q, 0, 1)
    def ribs(p): t = (p[:, 2] - o.bb[2]) / .0135 % 1; k = c((.30 - np.abs(t - .5)) / .10); return .0024 * k * k * (3 - 2 * k) * c((SEAM(p) + .0040) / .002)
    side = slab(low.intersection(shapely.box(*b(-.1, -.36)[1:], *b(.09, -.098)[1:])), -.2, 0); up = slab(high, -.2, 0)  # uzak düzeyde (4) kaburgasız ve kalın: altındaki maşa sadeleşince boya dışarı taşmasın
    return [(cover(core, side, -.0024, .0016, .0012, ribs), 1), (cover(core, up, -.0024, .0018, .0010), 1), (cover(core, side, -.0024, .0042, .0010), 4), (cover(core, up, -.0024, .0034, .0010), 4)]


OUT = {'rear': (b(.0300, -.285, .0690), M.unit(np.array([.20, .30, -.93]))), 'gear': (d_(-.0045, .044, -.0905), M.unit(np.array([-.14, -.22, -.96])))}


def stay():
    """Tek parça karbon arka üçgen."""
    s = part('stay', 1.55); core = swing(); raw, skin = split(M.solid(core, .0016), lambda v, n: SEAM(v)); s.add(skin, 'paint'); s.add(raw, 'rubber')
    for g, keep in slap(): s.add(peel(M.solid(g, .0013), core), 'rubber', keep)
    F.pivot_cap(s, P2, .0500, .0118, 'ano'); F.pivot_cap(s, P3, .0506, .0112, 'ano'); s.add(M.rod(X(ax, -.0905), X(ax, .0880), .0060, seg=20), 'steel'); s.add(M.bolt(X(ax, .0852), (1, 0, 0), .0100, h=.0034, hexr=.0036, kind='dome'), 'ano')
    hang = K.soft(K.hull((ax, .0125), (d_(-.027, .010), .0078)), .002).difference(K.disc(ax, .0061)); s.add(M.plate(hang, -.0905, -.0838, .0007), 'ano'); s.add(M.bolt(X(d_(-.027, .010), -.0905), (-1, 0, 0), .0055, kind='cap'), 'steel', 1)
    for e, k in ((1, 'rear'), (-1, 'gear')): gland(s, core, *OUT[k], .62, 'rubber')
    return s


# ---------------------------------------------------------------- salıncak
def rock():
    """Üst kol: sele borusunun iki yanından arka üçgenin tepesine uzanan kısa dövme iki yanak; ortası cepli."""
    r = part('rock', 1.2); x = F.lerp_z([(P3[2] - .02, .0340), (P3[2] + .015, .0340), (P4[2] - .030, .0278), (P4[2] + .02, .0272)]); web = K.fill(K.hull((P3 * .70 + P4 * .30 + [0, .001, 0], .0066), (P3 * .36 + P4 * .64 + [0, .001, 0], .0078)), .001)
    side = S.cut(S.union(slab(ROCK, -.0050, .0050, .0014), S.cyl(X(P3, -.0050), X(P3, .0054), .0136, round_=.0010), S.cyl(X(P4, -.0050), X(P4, .0056), .0172, round_=.0010), k=.0010), slab(web, .0022, .05, .0004), k=.0010)
    r.add(M.solid(F.warp_x(side, lambda y, z: x(z), pad=.045).mirror(), .0011, half=True), 'link'); F.pivot_cap(r, P4, .0328, .0128, 'ano'); washer(r, P3, .0386, .0408, .0112); return r


PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock}
# ports: hortumların girdiği ağız ve dış yön; exit: arkada çıktığı kemik, ağız, yön; caliper: arka kaliperin açısı; shock: gövde önde (P6), hazne üstte
META = {'ports': {'rear': [F.vec(PORT), F.vec(DIR)], 'gear': [F.vec(PORT * [-1, 1, 1]), F.vec(DIR * [-1, 1, 1])], 'drop': [F.vec(h(.078, -.040, -.0240)), F.vec(DIR * [-1, 1, 1])]}, 'exit': {k: ['stay', F.vec(OUT[k][0]), F.vec(OUT[k][1])] for k in ('rear', 'gear')},
        'caliper': CAL, 'caliperBone': 'stay', 'post': {'r': .0157, 'top': F.vec(TOP + UPST * .0012), 'dir': F.vec(UPST)}, 'shock': {'body': 'P6', 'pig': -1}}
LOOK = {'paint': ('#f24630', .30, 0, 1), 'paintB': ('#4a1238', .30, 0, 1), 'anoC': ('#1a1b1e', .32, .85, 0), 'rubber': ('#101113', .8, 0, 0)}
OCCLUDERS = occluders
VIEWS = lambda: F.side_views(o)
