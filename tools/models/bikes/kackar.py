"""Kaçkar Karbon: enduro kadrosu. Alt kol, havalı amortisörü sele borusunun dibindeki tünelden öne iter; ince ve yumuşak borular,
teleskopik sele borusuna yer açan uzun dik boru, alt boruda eşya gözü. Karbon araçları ida.py içindedir."""
import numpy as np
import shapely
from jf import sdf as S, mesh as M, frame as F
from jf.frame import X
from bikes.ida import (Shell, bottom, collar, cover, cups, fillet, gland, head_tube, inside, narrow, occluders, part, peel, sector, slab, split, swept,
                       tyre_env, warp, washer)

ID = 'kackar'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6; L = o.head
HALF, HR0, HR1 = 0.0365, 0.0287, 0.0247
ax = o.axR; d_ = lambda y, z, x=0.0: ax + np.array([x, y, z])  # dingile göre nokta
SHOCK = M.unit(P6 - P5)  # amortisör ekseni: alt koldan öndeki kulağa

# ---------------------------------------------------------------- borular
DT = Shell([h(.034, .002), h(.027, -.055), b(.430, .388), b(.298, .287), b(.176, .197), b(.094, .126), b(.045, .062), b(.008, .012)],
           [(0, .050), (.12, .052), (.45, .058), (.8, .064), (1, .066)], [(0, .030), (.14, .030), (.45, .026), (.8, .024), (1, .023)],
           [(0, .032), (.14, .034), (.45, .030), (.8, .028), (1, .024)], 2.5, 2.1,
           [(-40, [(0, .034), (.12, .0252), (.5, .0240), (.85, .0255), (1, .032)], .005)])
TT = Shell([h(.0895, .0), h(.083, -.058), b(.533, .280), b(.461, .090), b(.419, -.020), b(.404, -.0635)],
           [(0, .043), (.2, .041), (.6, .037), (1, .0370)], [(0, .020), (.2, .0170), (.6, .0140), (1, .0140)],
           [(0, .022), (.2, .0185), (.6, .0150), (1, .0160)], 2.6, 2.2,
           [(-48, [(0, .028), (.2, .0205), (.6, .0178), (1, .021)], .004)])
ST = Shell([b(.150, -.0065), b(.220, -.0248), b(.300, -.0457), b(.450, -.085)],
           [(0, .050), (.3, .0420), (.6, .0385), (1, .0372)], [(0, .020), (.3, .0195), (1, .0186)], [(0, .022), (.3, .0200), (1, .0186)],
           [(0, 2.6), (.5, 2.1), (.7, 2), (1, 2)])
UPST = M.unit(b(.450, -.085) - b(.300, -.0457)); TOP = b(.4505, -.0851)  # sele borusunun ekseni ve ağzı

side_ = lambda a, *d: (a, list(zip((0, .3, .62, .8, 1), d)), .004)
CS = Shell([b(.0145, -.068, .0432), b(.007, -.112, .0438), b(.001, -.172, .0440), b(-.002, -.230, .0446), b(-.002, -.278, .0608), b(.000, -.326, .0786),
           b(.002, -.385, .0808), X(ax, .0798)],
           [(0, .0118), (.2, .0125), (.40, .0124), (.58, .0122), (.75, .0108), (1, .0095)], [(0, .0145), (.25, .0160), (.6, .0140), (1, .0150)],
           [(0, .0150), (.25, .0170), (.6, .0140), (1, .0150)], 2.6, sym=False,
           facets=[side_(-22, .012, .0072, .0072, .0062, .011)])
SS = Shell([b(.246, -.165, .0448), b(.206, -.220, .0456), b(.152, -.284, .0590), b(.104, -.340, .0768), b(.050, -.396, .0808), X(ax, .0798)],
           [(0, .0118), (.25, .0124), (.45, .0122), (.68, .0105), (1, .0095)], [(0, .0150), (.2, .0125), (.55, .0108), (.8, .0110), (1, .0150)],
           [(0, .0150), (.2, .0125), (.55, .0108), (.8, .0110), (1, .0150)], 2.6, sym=False,
           facets=[side_(-25, .012, .0070, .0070, .0060, .011)])
UP = Shell([b(.012, -.068, .0432), b(.062, -.080, .0438), b(.140, -.112, .0442), b(.225, -.155, .0446), b(.292, -.1745, .0440)],
           .0118, [(0, .0150), (.25, .0140), (.6, .0125), (.85, .0130), (1, .0135)], [(0, .0150), (.25, .0130), (.6, .0125), (.85, .0135), (1, .0135)], 2.8,
           sym=False, facets=[(-24, [(0, .013), (.4, .0078), (1, .012)], .003)])
# fren kulağı: dingilden r, teğet yönde t
CAL = .46; cal_ = lambda r, t: ax + np.array([F.rotor_x(o.hub) + F.POST_X, np.sin(CAL) * r + np.cos(CAL) * t, np.cos(CAL) * r - np.sin(CAL) * t])
# hortum çıkışları (ağız, yön)
OUT = {'rear': (b(.0150, -.292, .0660), M.unit(np.array([.30, .10, -.95]))), 'gear': (d_(-.0035, .046, -.0895), M.unit(np.array([-.12, -.24, -.96])))}
# hortum girişleri: altta fren ve vites, üstte (sol) sele kumandası
DIR = M.unit(np.array([.30, .08, .95])); PORT, PORT2 = h(.0500, -.036, .0305), h(.0700, -.036, .0290)


# ---------------------------------------------------------------- ana kadro
def loft(poly, y, w, r):
    """Yandan görünüşü poly olan dolgu; yarı genişliği yükseklikle değişir (y, w: örnekler, orta göbeğe göre). r: kenar yuvarlaklığı."""
    face = slab(poly, -.3, .3); yy = np.linspace(y[0], y[-1], 64)
    ww = np.convolve(np.pad(np.interp(yy, y, w), 6, mode='edge'), np.hanning(15)[1:-1] / np.hanning(15).sum(), 'valid')
    def fn(p):
        a, c = face.fn(p) + r, np.abs(p[:, 0]) - np.interp(p[:, 1] - o.bb[1], yy, ww) + r
        return np.minimum(np.maximum(a, c), 0) + np.hypot(np.maximum(a, 0), np.maximum(c, 0)) - r
    return S.S(fn, [-max(w), *face.lo[1:]], [max(w), *face.hi[1:]])


def tri(g=0.0):
    """Alt kolun yandan görünüşü: ana mil, arka üçgen ve amortisör gözleri arasında üç köşeli çatal."""
    n = np.array([0, SHOCK[2], -SHOCK[1]]); q = lambda a, c: tuple((P5 + SHOCK * a + n * c)[1:])  # amortisör eksenine göre: a boyunca, c dik (yukarı artı)
    neck = shapely.Polygon([q(.0225, .05), q(.0225, -.0130), q(.0330, -.0178), q(.08, -.0178), q(.08, .05)]).buffer(-.004).buffer(.004)
    return fillet(F.hull2([(P1, .0165), (P2, .0146), (P5, .0126)]).difference(neck), .010).buffer(g)


def tunnel():
    """Sele borusunun dibindeki boşluğun yandan görünüşü: amortisörün ve alt kolun bütün hareket boyunca süpürdüğü alan."""
    def bar(q):
        u = M.unit(q - P6); n = np.array([0, -u[2], u[1]]) * .0288
        return [tuple(p[1:]) for p in (P6 + u * .0235 + n, P6 + u * .0235 - n, q - u * .020 - n, q - u * .020 + n)]
    body = shapely.MultiPoint([p for s in o.sweep for p in bar(np.array([0, *s['P5']]))]).convex_hull
    return fillet(shapely.unary_union([body, swept(tri(.0024), P1, 0, o.sweep[-1]['arm'], 9)]), .010)


HOLE = tunnel(); WALL = .0290  # tünel boşluğu ve duvarların iç yüzü (|x|)
_box = lambda y0, z0, y1, z1: shapely.box(o.bb[1] + y0, o.bb[2] + z0, o.bb[1] + y1, o.bb[2] + z1)
ROOM = shapely.unary_union([HOLE, _box(-.05, -.08, .098, .14), _box(.05, .02, .14, .14)])  # iki duvarın arası, altta orta göbeğe kadar


def shell():
    """Ön üçgenin kabuğu: borular, orta göbek ile sele borusunu bağlayan tünel duvarları, amortisör kulakları."""
    HT = head_tube(o, HR0, HR1, .0495); neck = Shell([h(.016, -.032), h(.050, -.036), h(.086, -.033)], [(0, .044), (.5, .036), (1, .038)], .024, .026)
    p, q = DT.at(.20)[0], TT.at(.22)[0]; ring = (h(.028, -.04), DT.at(.10)[0], p, (p + q) / 2 + [0, .004, .010], q, TT.at(.10)[0], h(.086, -.04))
    web = slab(F.soften(shapely.Polygon([tuple(k[1:]) for k in ring]), .006), -.0110, .0110, .007)
    front = S.union(S.union(HT, neck, k=.014), S.union(DT, TT, web, k=.018), k=.016)
    bb = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0258, round_=.0022)
    wall = [(.290, -.024), (.235, -.009), (.180, .007), (.140, .026), (.108, .060), (.090, .094), (.040, .054), (-.010, .012), (-.014, -.010), (.010, -.026),
        (.062, -.0335), (.130, -.0385), (.200, -.0445), (.290, -.062)]
    side = fillet(shapely.Polygon([(o.bb[1] + y, o.bb[2] + z) for y, z in wall]), .030).buffer(-.012).buffer(.012)
    house = loft(side, (-.02, .125, .165, .215, .290), (.0365, .0365, .0335, .0245, .0185), .0085)
    house = S.cut(house, slab(ROOM, -WALL, WALL, .0016), k=.003)  # sele borusunun iki duvara ayrılan dibi: önce dolu, sonra içi oyulur
    low = S.union(S.union(ST, house, k=.010), DT, bb, k=.018); core = S.union(front, S.union(ST, TT, k=.020), low, k=.004)
    core = S.union(core, S.cyl(X(P4, -.0216), X(P4, .0216), .0158, round_=.0016), k=.012)
    core = S.union(core, S.cyl(X(P1, -.0376), X(P1, .0376), .0150, round_=.0010), k=.004)
    q = lambda a, c: tuple((P6 - SHOCK * a + np.array([0, -SHOCK[2], SHOCK[1]]) * c)[1:])  # kulağın çizimi: a amortisör boyunca geriye, c dik aşağı
    foot = shapely.Polygon([q(-.0120, .003), q(.0126, .002), q(.0180, .030), q(.0195, .046), q(-.030, .032)])
    ear = shapely.unary_union([F.disc2(P6, .0128), foot, F.chain2([(b(.152, .153), .016), (b(.196, .204), .006)])])
    core = S.union(core, slab(fillet(ear, .035), -.0246, .0246, .0040), k=.010)
    slot = slab(F.hull2([(P6, .0150), (P6 + [0, .05, -.01], .0150), (P6 - SHOCK * .040, .0150)]), -.0149, .0149, .0010)
    spot4 = slab(F.disc2(P4, .0215), .0220, .05); return S.cut(core, slab(HOLE, -WALL, WALL, .0016), slot, S.union(spot4, spot4.mirror()), k=.0030)


GUARD = sector(DT, .60, .925, 34, 146, .006)  # alt boru zırhı
door = (.335, .60, -140, -40, .009); DOOR = sector(DT, *door)  # eşya gözünün kapağı


def seam(tube, core, t0, t1, a0, a1, r, w=.0010, step=.007):
    """Kapağın çevresindeki ince lastik conta: sector() ile aynı sınırı izler, kabuğun yüzeyine oturur."""
    A0, A1 = np.radians(a0), np.radians(a1); mid, L_ = (A0 + A1) / 2, tube.length; path = []
    for sa, st, f0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):  # dört köşe yayı: (açı yönü, boy yönü)
        for f in np.radians(np.linspace(f0, f0 + 90, 6)):
            t = (t1 if st > 0 else t0) + (-st * r + r * np.sin(f)) / L_; rr = np.linalg.norm(tube.surf(t, mid + sa * (A1 - A0) / 2) - tube.at(t)[0])
            path.append((t, mid + sa * (A1 - A0) / 2 + (-sa * r + r * np.cos(f)) / rr))
    path = np.array(path + path[:1]); q = [path[0]]
    for a, c in zip(path[:-1], path[1:]):
        n = max(1, int(np.ceil(np.hypot((c[0] - a[0]) * L_, (c[1] - a[1]) * .03) / step))); q += [a + (c - a) * k / n for k in range(1, n + 1)]
    P = np.array([tube.surf(t, a) for t, a in q[:-1]])
    for _ in range(2): n = S.grad(core, P); P = P - n * core(P, 1.0)[:, None]
    return M.sweep(P, w, 6, closed=True)


def carcass(f, core):
    """Kabuğun ağı: dışı boya, tünelin içi çıplak karbon."""
    cut = slab(HOLE, -WALL, WALL, .0016); mesh = M.solid(core, .0016, half=True)
    face = lambda v, n: np.maximum(np.abs(np.abs(v[:, 0]) - WALL) - .0014, (.80 + n[:, 0] * np.sign(v[:, 0])) * .02)  # duvarların iç yüzü
    raw, skin = split(mesh, lambda v, n: np.minimum(np.abs(cut(v, 1.0)) - .0010, np.maximum(face(v, n), v[:, 1] - b(.12, 0)[1]))); f.add(skin, 'paint')
    f.add(raw, 'carbon'); return f


def trim(f, core):
    """Kabuğun üstündekiler: zırh, eşya gözü kapağı ve mandalı, suluk cıvataları, kafa takımı, kablo kapakları, kelepçe."""
    f.add(peel(M.solid(cover(core, GUARD, -.0026, .0020, .0014), .0014, half=True), core), 'rubber')
    f.add(peel(M.solid(cover(core, DOOR, -.0026, .0007, .0006), .0014, half=True), core), 'paint'); f.add(seam(DT, core, *door), 'rubber', 1)
    R = np.stack([o.fwd, o.up, [1, 0, 0]], 1); c = h(L * .54, .025)
    peak = shapely.Polygon([(-.0074, -.0135), (.0050, -.0056), (.0010, -.0024), (.0094, .0038), (-.0074, .0135)]).buffer(-.0004).buffer(.0010, quad_segs=3)
    peak = peak.difference(shapely.LineString([(.0016, -.0110), (.0002, -.0048), (.0030, -.0004), (.0018, .0040), (.0040, .0100)]).buffer(.0006))
    peak = slab(peak, -.02, .02); badge = S.S(lambda p: peak.fn((p - c) @ R), c - .03, c + .03)  # kafa rozeti: karlı iki doruk (çizim: yukarı, yana)
    f.add(peel(M.solid(cover(core, badge, -.001, .0010, .0004), .0007), core), 'alloy')
    F.headset(f, o, HR0, HR1, 'anoC'); cups(f, o, HR0, HR1); bottom(f, o, HALF); collar(f, TOP + UPST * .0012, UPST, .0186)
    for e, q in ((1, PORT), (-1, PORT), (1, PORT2)): gland(f, core, q * [e, 1, 1], DIR * [e, 1, 1])
    for t in (.415, .508):
        c, T, _, Y, _, _ = DT.at(t); p = DT.surf(t, -np.pi / 2)
        f.add(M.lathe([(.0062, -.001), (.0062, .0010), (.0055, .0016), (.0034, .0016)], p, -Y, 20), 'ano', 1)
        f.add(M.bolt(p, -Y, .0040, h=.0030, kind='dome', seg=14), 'steel')
    c, T, _, Y, _, _ = DT.at(.578); p = DT.surf(.578, -np.pi / 2); R = np.stack([[1, 0, 0], -Y, T])  # kapak mandalı
    latch = S.union(S.box(p, (.0140, .0030, .0060), R, .0024), S.box(p - Y * .0028 - T * .004, (.0060, .0022, .0050), R, .0018), k=.002)
    f.add(M.solid(latch, .0009, half=True), 'ano')
    for t in (.46, .545):  # üst borunun altında alet yuvası cıvataları
        c, T, _, Y, _, _ = TT.at(t); f.add(M.bolt(TT.surf(t, np.pi / 2), Y, .0042, h=.0022, kind='dome', seg=14), 'steel', 1)
    F.pivot_cap(f, P1, .0374, .0125, 'anoC')
    for k in range(3):  # zincir kılavuzu tırnakları (sağ)
        t = np.radians(-100 + 75 * k); q = o.bb + np.array([0, np.sin(t), np.cos(t)]) * .028
        f.add(M.plate(F.hull2([(q, .0052), (o.bb + (q - o.bb) * .7, .009)]).difference(F.disc2(q, .0024)), -HALF, -HALF + .0045, .0005), 'paint', 1)
    for e in (1, -1): f.add(M.bolt(X(P6, e * .0246), (e, 0, 0), .0068, kind='dome'), 'anoC')
    f.add(M.rod(X(P6, -.0225), X(P6, .0225), .0049, seg=16), 'steel', 1); return f


def frame():
    """Ana kadro."""
    core = shell(); return trim(carcass(part('frame', 1.2), core), core)


# ---------------------------------------------------------------- alt kol
def link():
    """Alt kolun katısı: tünel duvarlarının arasında dönen dövme çatal."""
    mid = (P1 + P2 + P5) / 3; hole = fillet(F.hull2([(mid + (p - mid) * .42, .0045) for p in (P1, P2, P5)]), .002)
    plate = S.cut(slab(tri(), .0218, .0282, .0014), slab(hole, 0, .05), k=.0014)
    side = S.union(plate, S.cyl(X(P1, .0170), X(P1, .0284), .0150, round_=.0010), S.cyl(X(P2, .0190), X(P2, .0360), .0140, round_=.0012),
        S.cyl(X(P5, .0147), X(P5, .0282), .0122, round_=.0008), k=.0020)
    core = S.union(side.mirror(), S.cyl(X(P1, -.027), X(P1, .027), .0108), S.cyl(X(P2, -.030), X(P2, .030), .0110), k=.004); return core


def arm():
    """Alt kol: ana mil çevresinde döner, arka üçgeni ve amortisörün arka gözünü taşır."""
    a = part('arm', 1.25); a.add(M.solid(link(), .0012, half=True), 'link'); washer(a, P1, .0280, .0300, .0140); washer(a, P2, .0355, .0382, .0125)
    a.add(M.rod(X(P5, -.0235), X(P5, .0235), .0049, seg=14), 'steel', 1)
    for e in (1, -1): a.add(M.bolt(X(P5, e * .0282), (e, 0, 0), .0066, kind='flat'), 'steel', 1)
    return a


# ---------------------------------------------------------------- arka üçgen
def swing(left_only=False):
    """Arka üçgenin katısı. İki yan aynı kalıp ölçüsünde; fren kulakları yalnız solda."""
    eye2 = S.cyl(X(P2, .0376), X(P2, .0488), .0155, round_=.0016); eye3 = S.cyl(X(P3, .0382), X(P3, .0500), .0150, round_=.0016)
    hub = S.cyl(X(ax, .0740), X(ax, .0846), .0175, round_=.0016)
    foot = slab(F.soften(F.hull2([(b(.016, -.076), .013), (b(.058, -.084), .010), (b(.010, -.112), .012)]), .004), .0386, .0484, .0040)
    knee = slab(F.soften(F.hull2([(b(.228, -.160), .012), (b(.202, -.150), .009), (b(.212, -.206), .009)]), .004), .0392, .0488, .0040)
    tail = slab(F.soften(F.hull2([(ax, .0170), (d_(.0405, .0390), .0088), (d_(-.003, .058), .0125)]), .003), .0755, .0842, .0034)
    def arc(p):
        a, c = np.abs(np.hypot(p[:, 1] - ax[1], p[:, 2] - ax[2]) - .3630) - .0004, np.abs(p[:, 1] - o.bb[1] - .122) - .0215 - 7.5 * p[:, 0] ** 2
        return np.minimum(np.maximum(a, c), 0) + np.hypot(np.maximum(a, 0), np.maximum(c, 0)) - .0030
    yoke = S.inter(S.S(arc, b(.08, -.12, -.044), b(.17, -.07, .044)), S.box(b(.123, -.095), (.0410, .06, .06)), k=.002)
    left = S.union(S.union(CS, SS, UP, k=.018), S.union(eye2, foot, k=.010), S.union(eye3, knee, k=.008), k=.014)
    left = S.union(left, S.union(hub, tail, k=.004), k=.012)
    s = o.sweep[-1]; body = S.union(left.mirror(), yoke, k=.008)
    if not left_only: body = S.union(body, *[S.cyl(cal_(.062, t), cal_(.0805, t), .0104, .0080, round_=.0010) for t in (.037, -.037)], k=.007)
    # sağda ön dişli ile zincirin geçtiği düzlem
    slim = narrow(o, -.112, .060)
    lim = lambda p: .0504 + np.clip(p[:, 1] - b(.20, 0)[1], 0, .2) * .10 + np.clip(b(0, -.222)[2] - p[:, 2], 0, .3) ** 2 * 8 - slim(p) - np.abs(p[:, 0])
    outer = S.S(lim, b(-.06, -.52, -.16), b(.40, .03, .16))
    slot2 = slab(swept(tri(.0022), P2, 0, s['arm'] - s['stay']), -.0380, .0380)
    slot3 = slab(swept(F.hull2([(P3, .0162), (P3 + (P4 - P3) * .4, .0170)]), P3, 0, s['rock'] - s['stay']), -.0387, .0387)
    rx = F.rotor_x(o.hub)
    seats = S.union(S.cyl(X(P2, .0488), X(P2, .07), .0130), S.cyl(X(P3, .0498), X(P3, .07), .0125), S.cyl(X(ax, .0836), X(ax, .10), .0150))
    cuts = [S.cyl(X(P2, -.0380), X(P2, .0380), .0165), slot2, slot3, S.cyl(X(ax, -.0740), X(ax, 0), .0600), S.cyl(X(ax, 0), X(ax, .0740), .0188),
        S.cyl(X(ax, rx - .0029), X(ax, rx + .0029), .1045), seats.mirror()]
    return S.cut(S.cut(body, tyre_env(o, .0010), outer, k=.0030), *cuts, k=.0026)


PAD = sector(CS, .15, .71, -128, 58)  # sağ zincir maşasını saran lastik


def fin(p):
    """Zincirin vurduğu üst yüzde geriye yatık lastik yüzgeçler (dış yanakta yok: derin çöküşte zincir oradan geçer)."""
    i, t, u, v, _ = CS.local(p); w = (i + t) / (CS.n - 1); k = (w * CS.length / .0215) % 1
    c = lambda q: np.clip(q, 0, 1); ends = c((w - .24) / .01) * c((.69 - w) / .01); top = c((-v - .004) / .005) * c((.0030 - u) / .002 + np.clip((w - .62) / .03, 0, 9))
    return .0034 * c((k - .10) / .62) * c((1 - k) / .10) * ends * top


def guard(rel=None):
    """Zincirliğin katısı (sol eşinin üstünde kurulur, sağa aynalanır)."""
    return cover(swing(True), PAD, -.0026, .0014 if rel else .0024, .0012, rel)  # düz olanı sade düzeylerindir: altındaki maşa da sadeleşir, kenarı ona gömülmesin


def stay():
    """Tek parça karbon arka üçgen: sele maşası ön dikmeye tepeden 6 cm aşağıda bağlanır, dikme öne eğilip salıncağa uzanır."""
    s = part('stay', 1.3); core = swing(); raw, skin = split(M.solid(core, .0016), inside((CS, SS, UP))); s.add(skin, 'paint'); s.add(raw, 'carbon')
    for rel, keep in ((fin, 2), (None, 8)): s.add(M.mirror(peel(M.solid(guard(rel), .0012 if rel else .0018), core.mirror())), 'rubber', keep)
    F.pivot_cap(s, P2, .0486, .0114, 'anoC'); F.pivot_cap(s, P3, .0498, .0108, 'anoC')
    s.add(M.rod(X(ax, -.0900), X(ax, .0850), .0060, seg=20), 'steel')
    cap = [(.0142, -.0005), (.0142, .0014), (.0130, .0024), (.0078, .0030), (.0066, .0024), (.0040, .0020), (0, .0020)]
    s.add(M.lathe(cap, X(ax, .0836), (1, 0, 0), 28), 'ano')
    hang = F.disc2(ax, .0146).union(F.soften(F.hull2([(ax, .0110), (d_(-.027, .010), .0078)]), .002)).difference(F.disc2(ax, .0061))
    s.add(M.plate(hang, -.0905, -.0836, .0008), 'ano')  # evrensel aktarıcı kulağı
    s.add(M.bolt(X(d_(-.027, .010), -.0905), (-1, 0, 0), .0055, kind='cap'), 'steel', 1)
    for e, k in ((1, 'rear'), (-1, 'gear')): gland(s, core, *OUT[k], .78)
    return s


# ---------------------------------------------------------------- salıncak
ROCK_X = F.lerp_z([(P3[2] - .02, .0300), (P3[2] + .02, .0300), (P4[2] - .030, .0268), (P4[2] + .02, .0266)])  # yan levhanın orta düzlemi
_q = lambda t, y: P3 + (P4 - P3) * t + np.array([0, y, 0])
ROCK = fillet(F.chain2([(P3, .0138), (_q(.30, .004), .0112), (_q(.62, .005), .0116), (P4, .0172)]), .040)
INLAY = F.chain2([(_q(.05, 0), .0072), (_q(.30, .004), .0066), (_q(.62, .005), .0070), (_q(.95, 0), .0080)])
INLAY = INLAY.difference(F.disc2(P4, .0180)).difference(F.disc2(P3, .0142)).buffer(-.001).buffer(.001)  # kolun yüzündeki karbon levha


def rocker():
    """Salıncağın katısı: kemerli iki kol, arkada iki yanı bağlayan yatak kovanı."""
    plate = slab(ROCK, -.0044, .0044, .0016)
    pads = S.union(S.cyl(X(P3, -.0044), X(P3, .0054), .0134, round_=.0010), S.cyl(X(P4, -.0044), X(P4, .0054), .0166, round_=.0010))
    side = F.warp_x(S.union(plate, pads, k=.0010), lambda y, z: ROCK_X(z), pad=.045)
    return S.union(side.mirror(), S.cyl(X(P3, -.0374), X(P3, .0374), .0124, round_=.0016), k=.006)


def rock():
    """Salıncak: sele borusunun iki yanından arka üçgenin tepesine uzanan dövme kol."""
    r = part('rock', 1.2); r.add(M.solid(rocker(), .0012, half=True), 'link'); F.pivot_cap(r, P4, .0318, .0122, 'anoC')
    r.both(warp(M.plate(INLAY, .0038, .0052, .0005), lambda y, z: ROCK_X(z)), 'carbon', 3); washer(r, P3, .0368, .0390, .0112); return r


PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock}
META = {'ports': {'rear': [F.vec(PORT), F.vec(DIR)], 'gear': [F.vec(PORT * [-1, 1, 1]), F.vec(DIR * [-1, 1, 1])], 'drop': [F.vec(PORT2), F.vec(DIR)]},
        'exit': {k: ['stay', F.vec(OUT[k][0]), F.vec(OUT[k][1])] for k in ('rear', 'gear')},
        'caliper': CAL, 'caliperBone': 'stay', 'post': {'r': .0157, 'top': F.vec(TOP + UPST * .0012), 'dir': F.vec(UPST)}, 'shock': {'body': 'P6', 'pig': -1}}
LOOK = {'paint': ('#2f6650', .34, 0, 1), 'paintB': ('#e9dfc4', .34, 0, 1), 'anoC': ('#c8ccd0', .3, .85, 0)}
OCCLUDERS = occluders
VIEWS = lambda: F.side_views(o)
