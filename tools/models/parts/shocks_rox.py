"""Rox amortisörleri, oyuncunun fotoğrafındaki dört gövde ve küçük kardeşi: Hover (altın kovan, siyah kuşak, mandal), Hover X (yanında hazne), Hover X2 (altın boru öbür uçtaki basamaklı kutuya girer), DHZ2 (yaylı), Hover SL (slopestyle: kısa, haznesiz).
Ölçüler fotoğraftan, gözden göze 210 mm'ye göre: boyu bisiklet verir, fark yalnız milde görünür. Çerçeve ve ortak parçalar shocks_ortak.py'de."""
from parts.shocks_ortak import *
import functools
from shapely.geometry import LineString

material('dialR', ('#d3203a', .28, .7, 0)); material('printO', ('#f0641e', .45, 0, 0)); material('ghost', ('#3d3f45', .5, .3, 0))
RZ, RR = 41.6, 15.7  # X2 başının haznesi: ekseni, yarıçapı
XZ, XR = 40.6, 14.9  # Hover X'inki
SEAT0, SEAT1, SLEN = 62.0, 30.0, 156.0  # DHZ2: yay tablaları kendi gözlerinden, yayın modellenen boyu
PIG, CAN = {'dhz2': (69.6, RZ), 'hx2': (69.6, RZ), 'hx': (74.4, XZ)}, {'hov': 67.4, 'hx': 67.4, 'hsl': 62.0}  # baskının ortası: haznede (y, z), kovanda y
SPR = dict(L=SLEN, R=20.0, r=3.95, turns=6.35, phase=.6)


# Kaplamalı borunun ışığı: yanı bütün göğü tek düz renge toplar; fotoğraftaki boyuna iki ışık şeridi ve kararan kenar, gölge baytında çevre boyunca pişer. Bisiklete hep yandan bakıldığı için iki yan (±x) aynıdır.
def bronze(r0, r1, y0, y1, v, n):
    r = np.hypot(v[:, 0], v[:, 2]) / MM; y = v[:, 1] / MM; m = (r > r0) & (r < r1) & (y > y0) & (y < y1) & (np.abs(n[:, 1]) < .5); s = n[:, 2] / np.maximum(np.hypot(n[:, 0], n[:, 2]), 1e-6)
    return np.where(m, .40 + .66 * np.exp(-((s + .40) / .20) ** 2) + .5 * np.exp(-((s - .62) / .13) ** 2) - .12 * np.clip((np.abs(s) - .8) / .2, 0, 1), 1.0).clip(0, 1)


# ---------------------------------------------------------------- ortak baş ve düğmeler
def big_dial(p, y, z, x, mat, r=11.6):
    """Haznenin başında yana bakan iri ayar: eloksal tabak, beyaz yazı halkası, ortada gümüş somun. İki yanda da durur; bisiklet hangi yanı gösterirse göstersin görünür."""
    for e in (1, -1):
        a, u = np.array([e * x, y, z]), np.array([e, 0, 0.]); L = lambda q, m, n, c, k: p.add(lathe(q, a, u, n, c), m, k)
        L([(r - .8, -.4), (r, .4), (r, 2.6), (r - 1.0, 3.6), (6.6, 3.9), (6.0, 3.2), (5.0, 3.2)], mat, 32, 26, L0); L([(5.2, 3.0), (5.2, 4.5), (4.6, 5.1), (2.7, 5.1), (2.7, 3.4)], 'alloy', 24, 26, L0); L([(2.8, 3.5), (0, 3.5)], 'dark', 12, 26, L0)
        L([(r, -.4), (r, 2.8), (r - 1.0, 3.7), (5.2, 3.8)], mat, 18, 34, L1); L([(5.2, 3.6), (4.9, 5.0), (2.6, 5.1)], 'alloy', 12, 40, L1); L([(2.6, 5.0), (0, 5.0)], 'dark', 8, 40, L1)
        L([(r, -.4), (r - .4, 3.7), (4.6, 3.9)], mat, 11, 50, L2); L([(4.6, 3.9), (0, 5.0)], 'alloy', 6, 60, L2); L([(r, -.4), (r - .6, 3.7), (0, 4.2)], mat, 7, 60, L3)
        sec = lambda t0, t1: Polygon([(z + e * q * np.sin(t), y + q * np.cos(t)) for q, d in ((9.9, 1), (8.2, -1)) for t in (np.linspace(t0, t1, 5)[::d])])
        w = [sec(t, t + d) for t, d in ((-1.0, .2), (-.72, .2), (-.44, .1), (-.26, .2), (.02, .2), (.3, .2), (.58, .1), (2.3, .2), (2.58, .2), (2.86, .2), (3.14, .1), (3.32, .2))]; X0 = sorted((e * (x + 3.62), e * (x + 3.95))); [mill(p, prism(g, *X0), 'label', .4, keep=1, err=(.05, .4, .9, 2)) for g in w]


def x2_head(p):
    """X2 ailesinin başı: göz, basamaklı bilezik, iki iri düğmeyi taşıyan yassı köprü, altında kendi başına duran hazne."""
    neck = prism(hull(disc(0, 0, 10.6), rect(-14.5, 13, 14.5, 18)), -9.4, 9.4, c=1.9); ring = lathed([(12.4, 6), (15.2, 12), (17.2, 15.4), (17.2, 25)])
    web = prism(inner(many(hull(disc(7, 8, 6), disc(31, -1.5, 5.4)), hull(disc(8, 27, 6), disc(31, 29.5, 5.4)), rect(8, 4, 34, 28)), 3), -8.8, 8.8, c=2.2)
    plate = prism(hull(disc(40.5, 3.4, 12.1), disc(40.9, 27.2, 12.1)), -9.4, 9.4, c=1.0); f = add(add(eye(), neck, k=1.2), add(ring, web, k=1.6), plate, cyl((0, 26, RZ), (0, 43, RZ), 11.6), k=1.0)
    cut = [prism(outer(Polygon([(18.6, 7), (25.4, 4.4), (25.4, 24.6), (18.6, 24.6)]), 2.0), e * 7.0, e * 20) for e in (1, -1)]; cast(p, f, [eye_hole(), *cut])
    rounds(p, [(16.8, 24.6), (18.1, 25.2), (18.1, 32.6), (17.0, 33.4), (17.0, 37.2), (15.4, 38.0)], [(17.8, 24.6), (17.8, 33.0), (17.0, 38.0), (14.8, 38.0)], 'shock', 0, (38, 20, 12, 7))
    big_dial(p, 3.4, 40.5, 9.4, 'dialB'); big_dial(p, 27.4, 40.9, 9.4, 'dialR')
    r = RR; rounds(p, [(11.5, 41.6), (14.2, 42.0), (r - .4, 43.6), (r, 46.0), *rings(r, (52, 60)), (r - .45, 60.3), (r - .45, 61.0), *rings(r, (61.3, 74, 87.4)), (r - .7, 88.0), (r - .7, 89.0), (r + .1, 89.5), (r + .1, 93.6), (r - 1.2, 95.4), (9.6, 96.0), (9.0, 95.0), (5.2, 95.0), (5.2, 97.0), (4.6, 97.6), (0, 97.6)],
           [(11.5, 41.6), (r - .4, 43.2), (r, 46), (r, 70), (r, 93.8), (r - 2, 96), (0, 96)], 'shock', RZ, (36, 20, 12, 7), lo1=[(11.5, 41.6), (14.8, 42.2), (r, 45.6), *rings(r, (60, 87.6)), (r - .7, 88.4), (r, 89.4), (r, 93.8), (r - 1.4, 95.8), (0, 96)])


def chaikin(q, k=2):
    for _ in range(k): q = [q[0], *[(a[0] * (1 - t) + b[0] * t, a[1] * (1 - t) + b[1] * t) for a, b in zip(q, q[1:]) for t in (.25, .75)], q[-1]]
    return q


def around(p, poly, R, y, ang, mat, z=0.0, far=False, lift=.12, near=False, turn=False):
    """Yazıyı silindirin çevresi boyunca sarar: göz yukarıdayken düz okunur (turn: göz aşağıdayken)."""
    if turn: poly = shapely.affinity.scale(poly, -1, -1, origin=(0, 0))
    for keep, tol, du, up in ((L0, .05, 2.2, 0), (L1, .2, 4.0, .08), (L2, .3, 5.0, .35))[:1 if near else 3 if far else 2]:
        V, T = dice(poly.simplify(tol) if tol else poly, du, 0); w = np.radians(ang) - V[:, 0] / R; n = np.stack([np.sin(w), 0 * w, np.cos(w)], 1); q = n * (R + lift + up); q[:, 1] = y - V[:, 1]; q[:, 2] += z; p.add(M._outward(q * MM, n, T), mat, keep)


def x2_pig(name, model):
    """Haznenin iki yanı: iri turuncu marka, yanında beyaz adı ve ince turuncu satır."""
    p = M.Part(name + '.yazih'); p.opt = {'scale': .08}; y, z = PIG[name]; big = beside(mark('rox', 10.4), mark('shard', 9.0), gap=1.6)
    rows(p, RR, y, z, [(fit(big, 40), 107, 'printO'), (fit(word('rox', model, 5.6, .04), 34), 72, 'label'), (word('ince', 'FACTORY SERIES', 2.2, .1), 55, 'printO')]); return p


# ---------------------------------------------------------------- DHZ2
def dhz2_body():
    """Yaylı: X2 başı, altında dişli siyah gövde borusu ve ince yay tablası."""
    p = M.Part('dhz2.body'); p.opt = {'scale': .5}; x2_head(p)
    rounds(p, [(15.2, 37.6), *rings(15.2, (38, 50.4)), *threads(15.4, 50.8, 66.0, 1.5), *rings(15.0, (66, 80, 98, 120)), (14.4, 123.0), (13.0, 124.0), (6.6, 124.0)], [(15.2, 37.6), (15.2, 80), (15.0, 122.8), (13, 124), (5, 124.0)], 'ano', 0, (34, 18, 10, 6), crease=30, lo1=[*rings(15.2, (37.6, 60, 90, 121)), (13.4, 124), (6, 124.0)])
    t = SEAT0; rounds(p, [(15.0, t - 6.4), (18.4, t - 6.2), (19.0, t - 5.6), (19.0, t - 3.4), (22.4, t - 2.4), (23.4, t - 1.8), (23.4, t - .5), (22.9, t), (16.4, t), (16.2, t + 2.8), (15.0, t + 3.2)], [(15.0, t - 6.2), (19.0, t - 5.8), (23.4, t - 2.0), (23.4, t), (15, t)], 'ano', 0, (38, 22, 12, 7)); return p


def dhz2_shaft():
    """Mil gözü, ince yay tablası, altın kaplama ince mil, dibinde küçük takoz."""
    p = M.Part('dhz2.shaft'); p.opt = {'scale': .5, 'shade': functools.partial(bronze, 4.9, 5.8, 30, 135)}; shaft_eye(p, 11.6, 21.0, 11.2)
    disc_ = minus(add(meet(cyl((0, 20.6, 0), (0, SEAT1, 0), 23.4, c=.9), cyl((0, 14, 0), (0, 26.6, 0), 11.0, 33.0), c=.5), cyl((0, SEAT1 - 2, 0), (0, SEAT1 + 3.4, 0), 15.6, c=.8)), cyl((0, 0, 0), (0, 60, 0), 5.4)); sl = prism(rect(-5.6, -40, 5.6, 0), 0, 60, 'y')
    mill(p, minus(disc_, sl, c=.4), 'ano', .5, far=disc_, err=(.4, .9, 1.3, 2.6), nw=1.0)
    rounds(p, [(5.5, 18), (5.5, 45), (5.1, 45.6), (5.1, 134), (0, 134)], [(5.6, 18), (5.6, 45), (5.2, 46), (5.2, 134), (0, 134)], 'shaft', 0, (26, 14, 8, 5)); bumper(p, [(10.6, 33), (10.8, 35), (9.6, 37), (10.0, 39), (8.8, 42.6), (7.4, 44), (5.2, 44.2)], [(10.6, 33), (9.6, 41), (5, 44.2)]); return p


def dhz2_spring(): p = M.Part('dhz2.spring'); p.opt = {'scale': .5}; coil(p, **SPR); return p


def dhz2_print():
    """Yayın baskısı ayrı parçadır: turuncu yayda koyu, siyah yayda açık renk (shock-kit.js)."""
    p = M.Part('dhz2.yazi'); p.opt = {'scale': .3}
    for left in (0, 1): coil_print(p, word('dar', '450 x 2.75', 4.9, .08), 4.9, at=side_turn(SPR['phase'], 2, left), **SPR); coil_print(p, word('rox', 'ROX SL', 4.3, .06), 4.3, at=side_turn(SPR['phase'], 3, left), **SPR)
    return p


# ---------------------------------------------------------------- Hover ve Hover X
def cap_print(p, k, d):
    for s in (90, -90): around(p, word('ince', 'REBOUND   SLOW FAST', 1.6, .1), 24.4 * k, 35 - d * .4, s, 'label', near=True)


def sleeve(p, k=1.0, d=0.0):
    """Hover ailesinin kovanı: siyah kapak, altın kovan, üstüne sarılı koyu etiket, hayalet harfli parlak kuşak, altın dudak ve keçe. k: yarıçap, d: kısalan boy."""
    cap_print(p, k, d); q = lambda a: [(r * k if r > 14.4 else r, y - (d if y > 60 else d * .4 if y > 30 else 0)) for r, y in a]
    R = lambda hi, lo, mat, seg, lo1=None, keep=4: rounds(p, q(hi), q(lo) if lo else None, mat, 0, seg, crease=30, keep=keep, lo1=lo1 and q(lo1))
    R([(15.0, 14.2), (18.4, 15.6), (21.8, 18.0), (23.6, 21.2), (24.4, 25.0), *rings(24.4, (25.4, 36, 42.4)), (23.6, 44.0), (22.0, 44.4)], [(15.6, 14.2), (22.4, 18.8), (24.5, 25.4), (24.5, 43.4), (21.8, 44.4)], 'shock', (42, 22, 14, 8))
    R([(21.8, 44.0), (22.5, 44.8), (22.5, 46.4), (21.9, 47.4), (21.9, 52.4)], [(22.2, 44.0), (22.2, 52.4)], 'shaft', (42, 22, 14, 8)); R([(21.9, 52.0), (22.2, 52.1), *rings(22.2, (53, 67, 81.6)), (21.9, 81.8)], [(22.2, 52.2), (22.2, 81.8)], 'ano', (42, 22, 14, 8))
    R([(21.9, 81.4), (21.9, 85.0), (22.6, 86.4), (23.7, 87.0), (23.7, 88.4)], [(22.1, 81.6), (22.2, 85.4), (23.8, 88.2)], 'shaft', (42, 22, 14, 8))
    R([(23.2, 88.2), (24.0, 88.8), (24.0, 92.0), (24.3, 92.4), *rings(24.3, (93, 100, 109.0)), (24.0, 109.4), *rings(24.0, (110, 124.6)), (23.0, 126.4), (20.0, 126.6)], [(24.2, 88.0), (24.2, 106), (24.2, 125), (19.0, 126.6)], 'ano', (44, 24, 14, 8), [(23.4, 88.2), (24.2, 89.2), *rings(24.2, (98, 110, 124.6)), (23.0, 126.4), (20.0, 126.6)])
    R([(20.4, 126.4), (20.4, 127.6), (18.6, 128.8), (18.6, 130.4), (17.0, 131.6)], [(20.2, 126.4), (18.4, 130.2), (16.0, 131.6)], 'shaft', (38, 20, 12, 0), keep=3); R([(16.4, 131.4), (16.4, 133.0), (15.2, 134.0), (14.0, 134.0)], [(17.4, 126.6), (15.4, 134.0), (13.4, 134.0)], 'rubber', (34, 18, 11, 7))


def air_valve(p, y, r):
    """Hava supabı: kapağın yanında gümüş göbekli küçük kovan."""
    u = M.unit((.86, 0, .52)); a = u * (r - 1.2) + [0, y, 0]; p.add(lathe([(4.6, -2), (4.6, 1.6), (4.0, 2.3), (2.6, 2.3)], a, u, 20), 'shock', L0); p.add(lathe([(2.7, 1.4), (2.7, 2.8), (2.2, 3.2), (0, 3.2)], a, u, 14), 'alloy', L0); p.add(lathe([(4.6, -2), (4.4, 2.2), (0, 2.6)], a, u, 8, 50), 'shock', L1)


def hover_base(w=12.4): return add(eye(), prism(hull(disc(0, 0, 10.8), rect(-w, 12, w, 18)), -9.4, 9.4, c=2.0), lathed([(11.0, 5), (13.0, 11), (14.8, 14.6), (14.8, 22)]), k=1.6)


def hover_top(name, k=1.0, d=0.0):
    """Haznesiz baş: gözün altından öne çıkan kısa boru, ucunda kapağın yanından sarkan mavi mandal ve kırmızı düğme."""
    p = M.Part(name + '.body'); p.opt = {'scale': .5, 'shade': functools.partial(bronze, 21.4 * k, 24.2 * k, 43.5, 88)}; y = 13.0; f = add(hover_base(), cyl((0, y, 4), (0, y, 24.4), 8.0, c=.8), k=2.4); cast(p, f, [eye_hole()]); sleeve(p, k, d); air_valve(p, 28.6, 24.4 * k)
    front = outer(inner(many(disc(0, y, 8.6), hull(disc(0, y + 5, 5.6), disc(1.6, y + 18, 3.6), disc(2.6, y + 29, 3.9))), 3), .8); path = [(26.9, y - 9), (26.9, y + 7), (29.0, y + 13), (29.4, y + 21), (27.8, y + 28), (28.6, y + 35)]
    side = many(LineString(chaikin(path)).buffer(1.7, cap_style=2), LineString(chaikin(path)[4:]).buffer(2.3)); lev = meet(prism(front, 22, 34, 'z', c=.5), prism(side, -14, 14), c=.7); mill(p, lev, 'dialB', .45, err=(.08, .4, .9, 2.4), mid=lev)
    p.add(lathe([(7.0, 24.0), (7.0, 25.4)], (0, y, 0), Z, 18), 'dark', L0); knob(p, (0, y, 28.4), Z, 6.6, 5.6, 'dialR', 8, (4.2, 1.8, 'dialR'), 1.0, 1.6); return p


def hov_body(): return hover_top('hov')
def hsl_body(): return hover_top('hsl', .93, 11.0)


def hx_body():
    """Hover X: aynı kovan; gözden inen köprü yatık başa bağlanır, yanında iri siyah düğme ve çevresinde mavi mandal, altında ince hazne."""
    p = M.Part('hx.body'); p.opt = {'scale': .5, 'shade': functools.partial(bronze, 21.4, 24.2, 43.5, 88)}; y, z = 22.0, 39.6
    web = prism(inner(many(hull(disc(2, -1.0, 9.0), disc(27, 11.5, 5.0)), hull(disc(6, 24, 8), disc(27, 29.5, 5)), rect(6, 6, 32, 30)), 3), -9.0, 9.0, c=2.4); barrel = meet(cyl((0, y, 14), (0, y, 55.6), 15.2, c=1.8), box((0, y, 35), (11.0, 40, 40)), c=1.6)
    f = add(hover_base(), add(web, barrel, k=1.6), cyl((0, y, XZ), (0, 46.4, XZ), 13.4, c=.6), k=1.6); cast(p, f, [eye_hole()]); sleeve(p)
    air_valve(p, 28.6, 24.4)
    for e in (1, -1):
        a, u = np.array([e * 11.0, y, z]), np.array([e, 0, 0.]); q = outer(inner(many(disc(z, y, 11.2), hull(disc(z + .6, y + 6, 6.4), disc(z + 1.2, y + 20, 3.2), disc(z + 1.4, y + 27.5, 2.4))), 3), .8); lev = prism(q, *sorted((e * 10.8, e * 13.2)), c=.6); mill(p, lev, 'dialB', .45, err=(.08, .4, .9, 2.4), mid=lev)
        dial(p, a + u * 2.4, u, 9.4, 3.2, 20, 'ano', .5); p.add(lathe([(7.6, 5.7), (7.2, 5.9), (0, 5.9)], a, u, 24), 'shock', L0); p.add(lathe([(2.0, 5.95), (0, 5.95)], a, u, 10), 'alloy', L0); p.add(lathe([(9.2, 2.2), (9.0, 5.5), (0, 5.8)], a, u, 8, 50), 'ano', L23)
        for t in np.arange(8) * np.pi / 4: c = np.array([e * 16.95, y + 5.2 * np.cos(t), z + 5.2 * np.sin(t)]); p.add(lathe([(.75, -.4), (.75, 0), (0, 0)], c, u, 6), 'label', L0)
    for s in (1, -1): screw(p, (0, y + s * 10.2, 55.6), Z, 2, mat='steel', far=None, near=False)
    m = mark('shard', 9.0); g = prism(shapely.affinity.translate(shapely.affinity.scale(m, 1, -1, origin=(0, 0)), 0, y), 55.5, 55.8, 'z'); mill(p, g, 'label', .4, keep=2, err=(.05, .3, .9, 2))
    r = XR; rounds(p, [(13.2, 45.0), (r - .6, 45.4), (r, 46.6), *rings(r, (48.5, 60, 74, 93.6)), (r - .7, 94.2), (r - .7, 95.2), (r, 95.8), (r, 99.6), (r - 1.2, 101.2), (9.0, 101.8), (8.4, 93.8), (4.8, 93.8), (4.8, 102.4), (0, 102.8)], [(13.0, 45.0), (r, 46.8), (r, 74), (r, 99.8), (r - 1.6, 101.8), (0, 101.8)], 'ano', XZ, (36, 20, 12, 7), lo1=[(13.2, 45.0), (r, 46.8), *rings(r, (70, 93.8)), (r - .7, 94.6), (r, 95.8), (r, 99.8), (r - 1.4, 101.6), (0, 101.8)]); return p


def gold_eye(name, L, neck=12.4, r=13.7):
    """Hover'ın mili: gözü de altın kaplamadır, 17 mm yukarısında gövdeye basamakla açılır."""
    p = M.Part(name + '.shaft'); p.opt = {'scale': .5, 'shade': functools.partial(bronze, r - 1, r + 1, 17.5, L + 1)}; f = add(eye(), meet(add(prism(hull(disc(0, 0, EYE - .6), rect(-neck + .1, 7, neck - .1, 12)), -HALF, HALF, c=.9), cyl((0, 9.0, 0), (0, 18, 0), neck, c=.6), k=.8), cyl((0, -20, 0), (0, 40, 0), neck)), k=.6)
    mill(p, minus(f, eye_hole(), c=.5), 'shaft', .5, far=f, err=(.3, .8, 1.3, 2.6), nw=.6); bushing(p, face=None)
    rounds(p, [(neck - .4, 16.8), (neck, 17.6), (r - .5, 18.0), (r, 18.7), *rings(r, (20, 40, 70, 100)), (r, L), (0, L)], [(neck, 16.6), (r, 18.4), (r, 70), (r, L), (0, L)], 'shaft', 0, (36, 20, 12, 7))
    for s in (1, -1): around(p, many(moved(word('ince', 'KASHIWA COAT', 1.9, .1), 0, 1.6), moved(word('ince', 'MADE FOR DOWNHILL', 1.3, .08), 0, -1.4)), r, 26.5, s * 90, 'dark', near=True, turn=True)
    return p


def hov_shaft(): return gold_eye('hov', 128)
def hx_shaft(): return gold_eye('hx', 128)
def hsl_shaft(): return gold_eye('hsl', 108, 11.8, 12.9)


def hover_can(name, words, k=1.0, d=0.0):
    """Kovanın baskısı: etikette beyaz adı ve altında iri turuncu marka."""
    p = M.Part(name + '.yazik'); p.opt = {'scale': .08}; y = CAN[name]; R = 22.2 * k; rx = shapely.affinity.scale(fit(mark('rox', 14), 33), 1, 1.38, origin=(0, 0)); x0, y0, x1, y1 = rx.bounds; big = many(moved(rx, 0, 2.2), moved(mark('shard', 5.6), x1 - 4.5, y0 - 1.8)); r = lambda g, w: fit(g, w * k)
    for s in (90, -90):
        around(p, r(word('rox', words, 4.7, .02), 30), R, y - 8.6, s, 'label', far=True); around(p, r(big, 36), R, y + 4.6, s, 'printO', far=True); around(p, word('ince', 'FACTORY SERIES', 1.7, .12), R, y - 12.9, s, 'printO', near=True)
        lines = many(*[rect(-7, 1.9 * i, -7 + w, 1.9 * i + .7) for i, w in enumerate((13, 9, 14, 11, 14, 8, 12, 14, 6))]); around(p, moved(lines, 0, -8), R, y, s - 62, 'label', near=True)
    return p


def hover_band(name, k=1.0, d=0.0):
    """Kuşağın hayalet harfleri ayrı baskıdır: göz aşağıdayken kendi ortasında döner, kapağın üstüne düşmez."""
    p = M.Part(name + '.yazib'); p.opt = {'scale': .08}; B = 24.3 * k; r = lambda g, w: fit(g, w * k)
    for s in (90, -90):
        around(p, r(shapely.affinity.scale(word('rox', 'EVO', 15, .02), .92, 1.25, origin=(0, 0)), 60), B, 105.5 - d, s - 8, 'ghost', lift=.1, far=True); around(p, moved(many(*[rect(0, 2.1 * i, w, 2.1 * i + .9) for i, w in enumerate((12, 15, 9, 14, 11, 15))]), 0, -6), B, 105.5 - d, s - 82, 'ghost', near=True)
    return p


def hov_band(): return hover_band('hov')
def hx_band(): return hover_band('hx')
def hsl_band(): return hover_band('hsl', .93, 11.0)


def hov_can(): return hover_can('hov', 'HOVER')
def hx_can(): return hover_can('hx', 'HOVER X')
def hsl_can(): return hover_can('hsl', 'HOVER SL', .93, 11.0)


def hx_pig():
    """Hazne: boydan boya tonu tonuna marka, dış yanında ince beyaz çizim ve satırlar."""
    p = M.Part('hx.yazih'); p.opt = {'scale': .08}; y, z = PIG['hx']; rows(p, XR, y, z, [(fit(mark('rox', 17), 46), 104, 'ghost', .12), (fit(word('rox', 'HOVER X', 4.6, .04), 40), 52, 'label'), (word('ince', 'FACTORY SERIES', 2.0, .1), 36, 'label')], far=9); return p


# ---------------------------------------------------------------- Hover X2
def hx2_body():
    """X2 başı ve öbür uçtaki kutunun içine giren altın boru. Ucu içe daralır: dipte kutunun gözüne sığar."""
    p = M.Part('hx2.body'); p.opt = {'scale': .5, 'shade': functools.partial(bronze, 14.4, 15.6, 38.6, 142)}; x2_head(p); r = 15.2
    rounds(p, [(r - .5, 37.6), (r - .5, 39.2), (r, 39.8), (r, 139), (7, 141.5), (0, 141.5)], [(r - .5, 38.6), (r, 39.6), (r, 84), (r, 139), (7, 141.5), (0, 141.5)], 'shaft', 0, (38, 20, 13, 7))
    for s in (1, -1): around(p, many(moved(word('ince', 'KASHIWA COAT', 1.9, .1), 0, 1.6), moved(word('ince', 'MADE FOR DOWNHILL', 1.3, .08), 0, -1.4)), r, 47, s * 100, 'dark', near=True)
    return p


def hx2_shaft():
    """Hava kutusu mil gözüne bağlıdır: gözden açılan koni, dar alt kat, basamakla genişleyen üst kat, ağzında keçe, omzunda supap yuvası."""
    p = M.Part('hx2.shaft'); p.opt = {'scale': .5}; f = add(eye(), prism(hull(disc(0, 0, 10.8), rect(-13.6, 12, 13.6, 17)), -9.4, 9.4, c=1.6), lathed([(10.6, 5), (13.6, 11), (16.2, 15), (16.2, 22)]), k=1.4); cast(p, f, [eye_hole()])
    rounds(p, [(15.4, 13.8), (17.4, 14.6), (20.2, 18.4), (21.4, 21.4), (21.6, 24.0), *rings(21.6, (25, 34, 43.0)), (22.0, 44.0), (24.6, 46.6), (25.2, 48.0), *rings(25.2, (49, 55.6)), (24.6, 56.2)], [(15.6, 13.8), (20.8, 19.2), (21.6, 24), (21.6, 43.4), (25.3, 47.6), (25.3, 56.4)], 'shock', 0, (46, 25, 15, 8), lo1=[(15.4, 13.8), (18.0, 15.2), (21.2, 20.8), *rings(21.6, (24.4, 43.4)), (25.2, 47.4), (25.2, 55.8), (24.6, 56.2)])
    rounds(p, [(24.6, 56.0), (24.6, 56.8), (25.1, 57.2), *rings(25.1, (58, 72, 88, 101.0)), (24.6, 103.6), (22.6, 105.6), (18.6, 106.4), (18.4, 107.6), (16.6, 107.8)], [(25.2, 56.2), (25.2, 78), (25.2, 102.4), (22.4, 106), (15.4, 107.6)], 'ano', 0, (46, 25, 15, 8), lo1=[(24.6, 56.0), *rings(25.1, (57, 78, 101)), (24.4, 104.2), (22.4, 106), (15.8, 107.6)])
    p.add(lathe([(17.4, 107.4), (17.2, 109.0), (16.2, 109.8), (15.3, 109.0)], O, Y, 36), 'rubber', L0)
    # supap yuvası: omuzdan taşan iki kulaklı küçük blok, ortasında siyah kapak
    a = np.radians(140); d = np.array([np.sin(a), np.cos(a)]); t = np.array([d[1], -d[0]]); at_ = lambda u, v: d * u + t * v
    rib = lambda v, w, R1, y0, y1: prism(outer(Polygon([at_(20, v - w), at_(R1, v - w), at_(R1, v + w), at_(20, v + w)]), .8), y0, y1, 'y', c=1.0); peg_ = lambda u, v, r, y0, y1: cyl((at_(u, v)[0], y0, at_(u, v)[1]), (at_(u, v)[0], y1, at_(u, v)[1]), r, c=.5)
    b = add(rib(0, 7.0, 25.9, 84, 105.0), rib(-5.2, 1.7, 27.9, 80, 107.4), rib(5.2, 1.7, 27.9, 80, 107.4), peg_(23.6, 0, 3.5, 88, 111.0), k=.7); mill(p, minus(b, peg_(23.6, 0, 1.5, 109.6, 120)), 'shock', .4, err=(.15, .5, 1.0, 2.4), mid=b); mill(p, peg_(24.0, 0, 2.4, 96, 111.8), 'steel', .4, keep=1)
    for s in (1, -1):
        for g, x, k in ((fit(mark('rox', 20), 38), 5, 1), (word('rox', 'EVO', 7.5, .05), -14, 0)): wrap(p, shapely.affinity.scale(moved(g, 0, x), -1, -1, origin=(0, 0)), 25.1, 80, s * 90, 'ghost', 0, bool(k))
    return p


KIND = {'dhz2': 'coil', 'hx2': 'air', 'hx': 'air', 'hov': 'air', 'hsl': 'mini'}
PARTS = {'dhz2.body': dhz2_body, 'dhz2.shaft': dhz2_shaft, 'dhz2.spring': dhz2_spring, 'dhz2.yazi': dhz2_print, 'dhz2.yazih': lambda: x2_pig('dhz2', 'DHZ2'), 'hx2.body': hx2_body, 'hx2.shaft': hx2_shaft, 'hx2.yazih': lambda: x2_pig('hx2', 'HOVER X2'),
         'hx.body': hx_body, 'hx.shaft': hx_shaft, 'hx.yazih': hx_pig, 'hx.yazik': hx_can, 'hx.yazib': hx_band, 'hov.body': hov_body, 'hov.shaft': hov_shaft, 'hov.yazik': hov_can, 'hov.yazib': hov_band,
         'hsl.body': hsl_body, 'hsl.shaft': hsl_shaft, 'hsl.yazik': hsl_can, 'hsl.yazib': hsl_band}
SCENE, OCCLUDERS, META = shop(KIND, {'dhz2': (SEAT0, SEAT1, SLEN)}, PIG, CAN, CAN, ('hx2',))
for k in CAN: META[k]['yazib'] = [round((105.5 - (11.0 if k == 'hsl' else 0)) * MM, 5), 0, 1]
