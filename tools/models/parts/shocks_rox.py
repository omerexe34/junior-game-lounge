"""Rox amortisörleri: DHZ2 (yaylı, iki çift düğme), Hover X2 (geniş hava kutusu, iki düğme), Hover X (ince, tek düğme ve mandal). Çerçeve ve ortak parçalar shocks_ortak.py'de."""
from parts.shocks_ortak import *

RZ = 44.0  # hazne ekseni
SEAT0, SEAT1, SLEN = 54.0, 29.5, 164.0  # DHZ2: yay tablaları kendi gözlerinden, yayın modellenen boyu
PIG, CAN = {'dhz2': (44.6, RZ), 'hx2': (50.0, 44.0), 'hx': (41.0, 41.0)}, {'hx2': 81.4, 'hx': 77.6}  # baskının ortası: haznede (y, z), hava kutusunda y
SPR = dict(L=SLEN, R=22.4, r=4.85, turns=7.0, phase=.6)


# ---------------------------------------------------------------- DHZ2
def dhz2_head():
    """Tek parçadan işlenmiş baş: göz, yana doğru düzleşen boyun, gövde bileziği, haznenin yuvası ve ikisini bağlayan üçgen pencereli köprü."""
    barrel = add(cyl((0, 13, 0), (0, 36, 0), 17.6, c=1.6), cyl((0, 5, 0), (0, 15, 0), 12.0, 17.0), k=1.5); barrel = meet(barrel, box((0, 20, 0), (14.3, 40, 40)), c=1.5)
    neck = prism(hull(disc(0, 0, 10.6), rect(-14.5, 13, 14.5, 18)), -9.4, 9.4, c=1.9)
    sock = cyl((0, -6.5, RZ), (0, 24.0, RZ), 17.0, c=1.7)
    web = prism(inner(many(hull(disc(4, 4.0, 4.4), disc(RZ - 6, -2.0, 3.8)), hull(disc(6, 25.5, 5.2), disc(RZ - 6, 18.4, 4.6)), rect(24.5, -3, RZ, 20)), 2.4), -10.6, 10.6, c=2.0)
    head = add(add(eye(), neck, k=1.2), add(barrel, sock), web, k=1.6)
    pad = prism(hull(disc(0, RZ - 7.6, 7.9), disc(0, RZ + 7.6, 7.9)), -8.6, -5, 'y', c=.9)
    return add(head, pad)


def dhz2_body():
    p = M.Part('dhz2.body'); p.opt = {'scale': .5}; f = dhz2_head(); far = f
    dish = [prism(outer(Polygon([(-9.5, 17.8), (9.5, 17.8), (7.0, 30.5), (-7.0, 30.5)]), 2.2), e * 13.2, e * 20) for e in (1, -1)]  # bileziğin düz yanlarındaki freze cebi
    cut = [groove(16.0, y, y + 1.5, RZ) for y in (11.5, 15.0, 18.5)]; web = [prism(outer(Polygon([(17.5, 24.6), (31.5, 19.4), (31.5, 21.4), (17.5, 27.2)]), .9), e * 9.6, e * 20) for e in (1, -1)]
    fine = minus(f, eye_hole(), *dish, *cut, *web, c=.45); mill(p, fine, 'shock', .5, far=far, err=(.36, .75, 1.3, 2.6), nw=.6, mid=minus(f, eye_hole(), *dish, *cut[1:2]))
    bushing(p)
    # hazne: tüp, ince parlak halka, basamaklı kapak, gaz supabının kapağı
    rounds(p, [*rings(15.7, (23.4, 34, 45, 56, 64.6)), (15.2, 65.2), (15.2, 66.2)], [(15.8, 23.5), (15.8, 45), (15.8, 66.2)], 'ano', RZ, (36, 20, 12, 7))
    rounds(p, [(15.2, 66.0), (16.1, 66.4), (16.1, 67.8), (15.4, 68.2)], [(16.0, 65.6), (16.1, 68.0)], 'shockC', RZ, (36, 20, 12, 0), keep=3)
    rounds(p, [(15.4, 68.0), (15.9, 68.4), (15.9, 72.2), (14.9, 73.4), (10.2, 73.8), (9.6, 72.8), (5.6, 72.8), (5.6, 76.4), (5.0, 77.0), (0, 77.0)], [(15.9, 66.2), (15.9, 72.4), (14.4, 73.8), (0, 73.8)], 'ano', RZ, (34, 18, 12, 7))
    # iki düğme çifti: mavi sıkışma, altın geri tepme; hazne başının ucunda yan yana, iki yandan da görünür
    for z, a, b in ((RZ - 7.6, 'dialB', 'dialB'), (RZ + 7.6, 'shockC', 'shockC')): knob(p, (0, -8.6, z), -Y, 7.35, 5.0, a, 15, (5.4, 4.4, b), .75)
    # gövde borusu: üstte diş, ortada düz, ucunda mil yatağı
    rounds(p, [*threads(16.4, 36, 45.6, 1.9), *rings(15.9, (45.6, 58, 75, 95, 113)), (15.9, 114), (16.5, 114.5), (16.5, 121.6), (15.4, 122.8), (8.8, 122.8)], [(16.0, 35.5), (16.0, 80), (16.0, 122.4), (6.5, 122.8)], 'ano', 0, (32, 16, 10, 6), crease=30, lo1=[*rings(16.1, (35.5, 58, 90, 114)), (16.5, 114.6), (16.5, 122.6), (6.8, 122.6)])
    p.add(lathe([(10.4, 122.4), (10.0, 124.2), (7.6, 124.8), (7.0, 123)], O, Y, 28), 'rubber', L0)
    # ön yükleme bileziği: tırtıllı somun, sıkma vidası, yayın oturduğu ince tabla
    teeth = notched(16, 26.0, 1.9, k=3); q = lambda t0, t1: prism(teeth, t0, t1, 'y', c=.5); col = minus(q(45.6, 51.2), cyl((0, 40, 0), (0, 60, 0), 15.6), prism(rect(-.7, 10, .7, 40), 40, 60, 'y')); mill(p, col, 'ano', .5, keep=2, err=(.12, .5, .85, 2.4))
    for n, k in ((26, L1), (12, L2), (7, L3)): p.add(lathe([(15, 45.6), (25.2, 45.8), (25.2, 51), (27.0, 51.6), (27.0, SEAT0), (15.5, SEAT0)], O, Y, n, 40), 'ano', k)
    p.add(lathe([(16, 51.0), (26.4, 51.0), (27.2, 51.7), (27.2, 53.4), (26.7, SEAT0), (17.2, SEAT0), (17.0, 56.6), (16.0, 57)], O, Y, 32, 30), 'ano', L0); screw(p, (4.6, 48.4, 23.2), X, 2.5, mat='steel', far=None, near=False)
    return p


def dhz2_can():
    p = M.Part('dhz2.yazih'); p.opt = {'scale': .3}; big, sm = beside(mark('shard', 8.8), mark('rox', 8.0), gap=2.2), word('rox', 'DHZ2 FACTORY', 4.1, .05)
    for s in (1, -1): wrap(p, fit(big, 38), 15.7, PIG['dhz2'][0], s * 74, 'label', RZ, True); wrap(p, fit(sm, 38), 15.7, PIG['dhz2'][0], s * 109, 'label', RZ)
    return p


def dhz2_shaft():
    """Mil gözü: göz, düz yanlı boyun, somun; oluklu yay tablası, altın kaplama mil, sıkışma takozu."""
    p = M.Part('dhz2.shaft'); p.opt = {'scale': .5}
    neck = meet(add(prism(hull(disc(0, 0, 10.8), rect(-11.5, 13, 11.5, 17)), -9.4, 9.4, c=1.2), cyl((0, 10, 0), (0, 21, 0), 12.4, c=1.0), k=1.0), box((0, 10, 0), (11.4, 30, 40)), c=.8); f = add(eye(), neck, k=1.2)
    mill(p, minus(f, eye_hole(), c=.5), 'shock', .5, far=f, err=(.36, .75, 1.3, 2.6), nw=.6); bushing(p)
    # tabla: altı kollu, dibinde iki oluk; yayın ucu omzuna oturur
    cup = cyl((0, 20.6, 0), (0, SEAT1, 0), 27.0, c=1.0); cone = cyl((0, 17, 0), (0, 26.0, 0), 11.5, 35.5); hole = cyl((0, 0, 0), (0, 60, 0), 7.3); slot = prism(rect(-7.2, -40, 7.2, 0), 0, 60, 'y')
    dents = [cyl((22.0 * np.sin(a), 0, 22.0 * np.cos(a)), (22.0 * np.sin(a), 26.4, 22.0 * np.cos(a)), 3.2) for a in np.radians([0, 45, 90, 135, 225, 270, 315])]; spig = cyl((0, 26, 0), (0, 33.2, 0), 16.8, c=.8)
    body = add(meet(cup, cone, c=.5), spig); mill(p, minus(body, hole, slot, *dents, c=.4), 'ano', .5, far=body, err=(.36, .75, 1.3, 2.6), nw=.6, mid=minus(body, hole, slot))
    rounds(p, [*rings(7.0, (18, 47, 54, 84, 112, 119, 124)), (7.0, 134), (0, 134)], [(7.1, 18), (7.1, 80), (7.1, 134), (0, 134)], 'shaft', 0, (30, 16, 8, 5))
    rounds(p, [(12.4, 33), (12.6, 36), (11.2, 37.4), (11.2, 38.2), (12.0, 39.6), (11.8, 41.8), (10.4, 43.2), (10.4, 44), (10.9, 45.2), (10.2, 48.2), (8.8, 49.2), (7.1, 49.4)], [(12.6, 33), (12.0, 41.5), (9.8, 49), (6.8, 49.4)], 'rubber', 0, (30, 14, 9, 0), crease=50, keep=3)
    p.add(lathe([(9.6, 49.2), (9.9, 49.5), (9.9, 50.2), (9.4, 50.6), (7.0, 50.6)], O, Y, 24), 'label', L0); return p


def dhz2_spring(): p = M.Part('dhz2.spring'); p.opt = {'scale': .5}; coil(p, **SPR); return p


def dhz2_print():
    """Yayın baskısı ayrı parçadır: turuncu yayda koyu, siyah yayda açık renk (shock-kit.js)."""
    p = M.Part('dhz2.yazi'); p.opt = {'scale': .3}; g = beside(word('rox', 'ROX SL', 4.7, .06), word('dar', '450x3.00', 5.4, .08), gap=3.0)
    for t in (2.405, 3.905): coil_print(p, g, 5.0, at=t, **SPR)
    return p


# ---------------------------------------------------------------- Hover
def lever(p, a, r, h, reach, dirs):
    """Tırmanma mandalı: haznenin ucunda dönen mavi halka ve yana uzanan parmak. dirs: parmağın (x, z) yönü."""
    x, y, z = a; d = M.unit(np.array([dirs[0], dirs[1]], float)); tip = np.array([x, z]) + d * reach; q = outer(inner(many(disc(x, z, r), hull(disc(*(np.array([x, z]) + d * r * .5), r * .52), disc(*tip, 2.6))), 3), .8)
    f = prism(q, y - h, y, 'y', c=.6); mill(p, f, 'dialB', .45, err=(.08, .4, .9, 2.4), mid=f)


def hover_head(z, r, y0, y1, w0, w1, shoulder, w=10.4):
    """Hover'ın başı: gözden hava kutusuna açılan omuz, pencereli köprü, hazne yuvası. shoulder: omzun kesiti."""
    body = lathed(shoulder); neck = prism(hull(disc(0, 0, 10.6), rect(-13.5, 14, 13.5, 18)), -9.4, 9.4, c=1.8); sock = cyl((0, y0, z), (0, y1, z), r, c=1.6)
    web = prism(inner(many(hull(disc(4, w0 + 5.5, 5.0), disc(z - 6, w0, 4.4)), hull(disc(8, w1 + 5, 5.4), disc(z - 6, w1, 5.4)), rect(26, w0, z, w1)), 2.4), -w, w, c=1.9)
    return add(add(eye(), neck, k=1.2), add(body, sock), web, k=1.6)


def valve(p, y, r):
    """Hava supabı: omuzdan geriye eğik çıkan kovan ve tırtıllı kapağı."""
    a, u = np.array([0, y, -r]), M.unit((0, -.42, -1)); p.add(lathe([(5.6, -3), (5.6, 1.4), (5.0, 2.0), (4.2, 2.0)], a, u, 20), 'shock', L0); dial(p, a + u * 2.0, u, 4.5, 6.2, 12, 'ano', .35); p.add(lathe([(5.2, -3), (4.6, 8), (0, 8)], a, u, 6, 50), 'ano', L23)


def air_shaft(name, r, plate, L, neck, knob_=None, ring=66):
    """Havalı amortisörün mil yanı: göz, (varsa) geri tepme tekeri, dip kapağı, altın kaplama gövde ve yol halkası. r: gövdenin, plate: kapağın yarıçapı."""
    p = M.Part(name + '.shaft'); p.opt = {'scale': .5}; flat = meet(add(prism(hull(disc(0, 0, 10.8), rect(-12.5, 11, 12.5, 14)), -9.4, 9.4, c=1.2), cyl((0, 8, 0), (0, 14.4, 0), neck, c=1.0), k=1.0), box((0, 8, 0), (12.6, 30, 40)), c=.8); f = add(eye(), flat, k=1.2)
    mill(p, minus(f, eye_hole(), c=.5), 'shock', .5, far=f, err=(.36, .75, 1.3, 2.6), nw=.6); bushing(p)
    if knob_: teeth = notched(24, neck + 1.0, .7, .5, 2); f = prism(teeth, 14.6, 18.2, 'y', c=.5); mill(p, f, 'shockC', .45, keep=2, err=(.12, .5, .85, 2.4)); [p.add(lathe([(neck - 1, 14.4), (neck + .8, 14.6), (neck + .8, 18.2), (neck - 1, 18.3)], O, Y, n, 40), 'shockC', k) for n, k in ((20, L1), (11, L2), (6, L3))]
    y = 18.4 if knob_ else 14.6; rounds(p, [(neck - 1.5, y - .6), (neck, y), (plate - 1.6, y + 1.6), (plate, y + 2.6), (plate, y + 5.6), (plate - .8, y + 6.4), (r + .4, y + 6.6)], [(neck - 1, y - .4), (plate, y + 2), (plate, y + 6), (r - .4, y + 6.6)], 'ano', 0, (36, 20, 12, 7))
    t = y + 6; rounds(p, [*rings(r, (t, t + 5, ring - 4, ring + 4, 86, 95)), (r, L), (0, L)], [(r + .1, t), (r + .1, 70), (r + .1, L), (0, L)], 'shaft', 0, (38, 20, 13, 7))
    rounds(p, [(r, ring - 1.2), (r + 1.2, ring - .6), (r + 1.2, ring + .6), (r, ring + 1.2)], None, 'rubber', 0, (32, 16, 0, 0), crease=50, keep=2); return p


def can_print(name, R, y, w, word_, h, spread):
    """Hava kutusunun baskısı: iki yanda iri marka, altında dizinin adı ve ince altın satır."""
    p = M.Part(name + '.yazik'); p.opt = {'scale': .3}; big = beside(mark('shard', h * 1.08), mark('rox', h), gap=h * .26)
    for s in (1, -1): wrap(p, fit(big, w), R, y, s * (90 - spread), 'label', 0, True); wrap(p, fit(word('rox', word_, h * .52, .05), w), R, y, s * (90 + spread * .62), 'label', 0); wrap(p, fit(word('rox', 'FACTORY', h * .36, .22), w), R, y, s * (90 + spread * 1.42), 'shockC', 0)
    return p


def pig_print(name, R, text_, h, w, mat):
    """Haznenin iki yanındaki tek satır."""
    p = M.Part(name + '.yazih'); p.opt = {'scale': .3}; y, z = PIG[name]
    for s in (1, -1): wrap(p, fit(word('rox', text_, h, .08), w), R, y, s * 89, mat, z)
    return p


def hx2_body():
    """Hover X2: basamaklı geniş hava kutusu, pencereli köprünün ucunda uzun hazne, haznenin başında mavi ve altın düğme."""
    p = M.Part('hx2.body'); p.opt = {'scale': .5}; z = 44.0
    f = hover_head(z, 16.6, -4.5, 26, 0, 20.5, [(12.4, 5), (13.4, 13), (15.4, 17.5), (20.6, 23.4), (21.6, 25.4), (21.6, 36)]); pad = prism(hull(disc(0, z - 7.4, 7.8), disc(0, z + 7.4, 7.8)), -6.4, -3, 'y', c=.9); f = add(f, pad)
    cut = [groove(15.6, y, y + 1.5, z) for y in (14, 17.5, 21)]
    mill(p, minus(f, eye_hole(), *cut, c=.45), 'shock', .5, far=f, err=(.36, .75, 1.3, 2.6), nw=.6, mid=minus(f, eye_hole(), *cut[1:2])); bushing(p)
    rounds(p, [*rings(15.4, (25.4, 40, 58, 74)), (14.9, 74.6), (14.9, 75.6)], [(15.5, 25.5), (15.5, 50), (15.5, 75.6)], 'ano', z, (36, 20, 12, 7)); rounds(p, [(14.9, 75.4), (15.8, 75.8), (15.8, 77.2), (15.1, 77.6)], [(15.8, 75.0), (15.9, 77.4)], 'shockC', z, (36, 20, 12, 0), keep=3)
    rounds(p, [(15.1, 77.4), (15.6, 77.8), (15.6, 81.4), (14.6, 82.6), (9.8, 83), (9.2, 82), (5.4, 82), (5.4, 85.2), (4.8, 85.8), (0, 85.8)], [(15.6, 75.6), (15.6, 81.6), (14, 83), (0, 83)], 'ano', z, (34, 18, 12, 7))
    knob(p, (0, -6.4, z - 7.4), -Y, 7.15, 5.0, 'dialB', 15, (5.3, 4.2, 'dialB'), .75); knob(p, (0, -6.4, z + 7.4), -Y, 7.15, 5.0, 'shockC', 15, (5.3, 4.2, 'shockC'), .75); valve(p, 28.6, 16.6)
    # kutu: dar boğaz, pahlı basamak, geniş gövde, uçta anahtar çentikli bilezik ve toz keçesi
    rounds(p, [(20.8, 35.6), (20.8, 36.6), (22.2, 37.2), (22.2, 43.0), (22.8, 44.0), (26.5, 48.6), *rings(26.6, (49.4, 62, 84, 106, 113.2)), (25.8, 114.0), (25.8, 115.4), (26.6, 116.2), (26.6, 119.6)], [(21.6, 35.8), (22.3, 43.4), (26.7, 48.8), (26.7, 84), (26.7, 120)], 'ano', 0, (44, 24, 15, 8), lo1=[(20.8, 35.6), (22.2, 37.2), (22.2, 43.4), (26.6, 48.8), *rings(26.6, (50, 84, 113.4)), (25.8, 114.2), (26.6, 116), (26.6, 119.6)])
    rounds(p, [(24.9, 46.2), (25.6, 46.6), (26.75, 48.2), (26.75, 49.6), (26.5, 49.8)], [(24.9, 46.4), (27.0, 48.4), (27.0, 50.6)], 'shockC', 0, (44, 24, 15, 0), keep=3)
    nut = minus(prism(notched(12, 26.6, 1.6, .5, 3), 119.6, 124.6, 'y', c=.6), cyl((0, 100, 0), (0, 140, 0), 20.4)); mill(p, nut, 'shock', .5, keep=2, err=(.1, .5, .85, 2.4)); end = [(26.0, 119.4), (26.0, 124), (24, 125), (20.0, 125)]; [p.add(lathe(end, O, Y, n, 40), 'shock', k) for n, k in ((28, L1), (15, L2), (8, L3))]
    p.add(lathe([(25.4, 124.4), (25.0, 126), (23.6, 127), (20.2, 127)], O, Y, 34), 'shock', L0); p.add(lathe([(23.2, 126.9), (22.8, 128.2), (21.0, 128.8), (20.3, 127)], O, Y, 36), 'rubber', L0)
    return p


def hx_body():
    """Hover X: düz, ince hava kutusu, kısa ve ince hazne, ucunda mavi mandal ile tek düğme."""
    p = M.Part('hx.body'); p.opt = {'scale': .5}; z = 41.0
    f = hover_head(z, 14.6, -3.0, 24, 1.5, 19, [(12.2, 5), (13.2, 12), (15.0, 16), (20.6, 22.5), (21.4, 24.5), (21.4, 34)], 9.6); cut = [groove(13.7, y, y + 1.4, z) for y in (16, 19.5)]
    mill(p, minus(f, eye_hole(), *cut, c=.45), 'shock', .5, far=f, err=(.36, .75, 1.3, 2.6), nw=.6, mid=minus(f, eye_hole(), *cut[:1])); bushing(p)
    rounds(p, [*rings(13.4, (23.4, 34, 48, 58)), (12.9, 58.6), (12.9, 59.4), (13.6, 59.8), (13.6, 63.2), (12.4, 64.6), (8.4, 65), (7.8, 64), (4.8, 64), (4.8, 67), (4.2, 67.6), (0, 67.6)], [(13.5, 23.5), (13.5, 45), (13.5, 63.6), (12, 65), (0, 65)], 'shock', z, (34, 18, 11, 7))
    p.add(lathe([(9.6, -3.4), (9.6, -2.6), (12.4, -2.4)], (0, 0, z), Y, 24), 'dark', L0); lever(p, (0, -3.6, z), 9.4, 3.8, 16.5, (-.75, .66)); knob(p, (0, -7.4, z), -Y, 6.2, 4.6, 'ano', 13, (4.4, 2.6, 'dialB')); valve(p, 27.2, 15.8)
    rounds(p, [(20.6, 33.6), (20.6, 34.4), (22.2, 35.2), (22.2, 38.2), (21.6, 38.8), (21.6, 40.2), (23.6, 41.4), *rings(23.8, (42.2, 58, 80, 102, 112.4)), (23.0, 113.2), (23.0, 114.8), (23.8, 115.6), (23.8, 119)], [(21.4, 33.8), (23.8, 41.6), (23.9, 80), (23.9, 119)], 'ano', 0, (42, 24, 14, 8), lo1=[(20.6, 33.6), (22.2, 35.2), (22.2, 39.4), (23.8, 41.8), *rings(23.8, (44, 80, 112.6)), (23.0, 113.4), (23.8, 115.4), (23.8, 119)])
    rounds(p, [(21.6, 38.7), (22.0, 38.9), (22.0, 40.2), (21.6, 40.4)], None, 'shockC', 0, (42, 24, 0, 0), keep=2)
    rounds(p, [(23.8, 118.8), (23.8, 122.4), (22.6, 123.6), (20, 124.2), (17.2, 124.2)], [(23.8, 118.8), (22.6, 124), (16.6, 124.2)], 'shock', 0, (36, 20, 13, 8)); p.add(lathe([(19.6, 124.1), (19.2, 125.6), (17.6, 126.2), (16.8, 124.4)], O, Y, 36), 'rubber', L0)
    return p


def hx2_shaft(): return air_shaft('hx2', 20.0, 24.8, 128, 13.8)
def hx_shaft(): return air_shaft('hx', 16.4, 20.6, 128, 13.0, True)


def hx2_can(): return can_print('hx2', 26.6, CAN['hx2'], 60, 'HOVER X2', 14, 24)
def hx_can(): return can_print('hx', 23.8, CAN['hx'], 60, 'HOVER X', 12.6, 24)
def hx2_pig(): return pig_print('hx2', 15.4, 'HOVER X2', 5.0, 42, 'label')
def hx_pig(): return pig_print('hx', 13.4, 'FACTORY', 4.4, 30, 'shockC')


KIND = {'dhz2': 'coil', 'hx2': 'air', 'hx': 'air'}
PARTS = {'dhz2.body': dhz2_body, 'dhz2.shaft': dhz2_shaft, 'dhz2.spring': dhz2_spring, 'dhz2.yazi': dhz2_print, 'dhz2.yazih': dhz2_can, 'hx2.body': hx2_body, 'hx2.shaft': hx2_shaft, 'hx2.yazih': hx2_pig, 'hx2.yazik': hx2_can,
         'hx.body': hx_body, 'hx.shaft': hx_shaft, 'hx.yazih': hx_pig, 'hx.yazik': hx_can}
SCENE, OCCLUDERS, META = shop(KIND, {'dhz2': (SEAT0, SEAT1, SLEN)}, PIG, CAN)
