"""Nordin amortisörleri: TTZ22 (çift borulu, sarı yaylı) ve TTZ Air. İkisi de köşeli freze işi: pahlı blok baş, iki kollu açık köprü, altın kapaklı hazne, mavi teker ile siyah üç kollu mandal, mil gözünde altın teker. Çerçeve ve ortak parçalar shocks_ortak.py'de."""
from parts.shocks_ortak import *

NZ = 42.5  # hazne ekseni
PIG, CAN = {'ttz': (46.0, NZ), 'ttza': (46.0, NZ)}, {'ttza': 79.0}
SEAT = {'ttz': (55.0, 33.0, 162.5)}
SPR = dict(L=162.5, R=21.9, r=4.15, turns=7.2, phase=0.89)
RP = 15.2


# ---------------------------------------------------------------- blok baş ve hazne
def head(barrel, w=10.0):
    """Tek bloktan frezelenmiş baş: yandan çokgen, köşeleri pahlı; hazne yuvası sekiz yüzlü bloktur, ayar pabucuna iner."""
    side = Polygon([(-8.5, 8), (-13.6, 15), (-13.6, 33), (13.6, 33), (13.6, 15), (8.5, 8)]); block = meet(prism(side, -13.8, 13.8, c=1.8), barrel, c=1.2)
    oct_ = Polygon([(-9.4, NZ - 17.2), (9.4, NZ - 17.2), (15.6, NZ - 9), (15.6, NZ + 9), (9.4, NZ + 17.2), (-9.4, NZ + 17.2), (-15.6, NZ + 9), (-15.6, NZ - 9)]); sock = prism(oct_, -5.0, 23.6, 'y', c=1.6)
    arms = many(Polygon([(4, -3.4), (NZ - 12, -4.6), (NZ - 12, 3.2), (4, 8.4)]), Polygon([(8, 20.0), (NZ - 12, 12.6), (NZ - 12, 21.8), (8, 31.0)])); web = prism(arms, -w, w, c=1.6)
    pad = prism(outer(hull(rect(-7.6, NZ - 14.6, 7.6, NZ + 14.6)), 3), -8.0, -4, 'y', c=1.0); return add(add(eye(), prism(hull(disc(0, 0, 10.6), rect(-10, 9, 10, 15)), -9.4, 9.4, c=1.6)), block, sock, web, pad)


def ears(): return [prism(outer(rect(NZ - 7.4, y, NZ + 7.4, y + 2.2), 1.0), e * 14.2, e * 30) for y in (5.2, 9.2, 13.2) for e in (1, -1)]  # yuvanın yan yüzündeki soğutma yivleri


def build(p, f):
    cut = [eye_hole(), *ears()]; mill(p, minus(f, *cut, c=.55), 'shock', .5, far=f, err=(.42, .9, 1.3, 2.6), nw=1.0, mid=minus(f, cut[0])); bushing(p)
    # hazne: siyah boru, oluklu altın kapak
    rounds(p, [*rings(RP, (23.4, 34, 57)), (RP - .7, 57.6), (RP - .7, 58.6)], [(RP + .1, 23.4), (RP + .1, 45), (RP + .1, 58.4)], 'ano', NZ, (36, 20, 12, 7))
    fins = [q for y in (61.6, 64.6, 67.6) for q in ((RP + .5, y - .5), (RP - .9, y - .1), (RP - .9, y + .9), (RP + .5, y + 1.3))]
    rounds(p, [(RP - .7, 58.4), (RP + .5, 58.9), *fins, (RP + .5, 70.6), (RP - .7, 71.8), (9.0, 72.2), (8.4, 71.0), (5.2, 71.0), (5.2, 74.4), (4.6, 75.0), (0, 75.0)], [(RP + .4, 58.2), (RP + .4, 70.8), (RP - 1.4, 72.2), (0, 72.2)], 'shockC', NZ, (36, 20, 12, 7), lo1=[(RP - .7, 58.4), (RP + .5, 58.9), (RP + .5, 63.6), (RP - .8, 64.0), (RP - .8, 65.4), (RP + .5, 65.8), (RP + .5, 70.8), (RP - 1, 72.2), (0, 72.2)])
    # ayarlar: içte mavi tırtıllı teker, dışta siyah üç kollu mandal
    knob(p, (0, -8.0, NZ - 7.6), -Y, 6.8, 7.4, 'dialB', 16, None, .7, 2.0); star3 = outer(inner(many(disc(0, NZ + 7.4, 5.2), *[hull(disc(0, NZ + 7.4, 3.0), disc(8.0 * np.sin(a), NZ + 7.4 + 8.0 * np.cos(a), 2.3)) for a in np.radians([0, 120, 240])]), 2.6), .7)
    p.add(lathe([(5.4, -.4), (5.4, .9)], (0, -8.0, NZ + 7.4), -Y, 18), 'dark', L0); lev = prism(star3, -14.2, -8.7, 'y', c=.8); mill(p, lev, 'ano', .45, err=(.08, .4, .9, 2.4), mid=lev); p.add(facing((0, -14.2, NZ + 7.4), -Y, 3.0, 12, .06), 'shockC', L0); p.add(facing((0, -14.2, NZ + 7.4), -Y, 3.0, 6, .1), 'shockC', L1)


def ttz_body():
    """TTZ22: kalın çift boru, altın ön yükleme bileziği, ucunda altın halka."""
    p = M.Part('ttz.body'); p.opt = {'scale': .5}; build(p, head(cyl((0, 5, 0), (0, 36, 0), 18.0, c=1.4)))
    rounds(p, [*threads(17.2, 32.4, 46.4, 2.0, .85), *rings(16.8, (46.4, 74, 108)), (16.2, 108.6), (16.2, 109.6)], [(17.0, 32), (17.0, 80), (17.0, 109.4)], 'ano', 0, (26, 14, 10, 6), crease=30, lo1=[*rings(17.0, (32, 58, 109))])
    rounds(p, [(16.2, 109.4), (17.2, 109.8), (17.2, 113.0), (16.4, 113.6)], [(17.3, 109), (17.3, 113.6)], 'shockC', 0, (34, 18, 10, 0), keep=3); rounds(p, [(16.4, 113.4), (17.0, 113.8), (17.0, 120.4), (15.4, 121.8), (8.4, 121.8)], [(17.0, 109), (17.0, 121.8), (6, 121.8)], 'ano', 0, (34, 18, 10, 6)); p.add(lathe([(10.2, 121.4), (9.8, 123.6), (7.2, 124.2), (6.4, 122)], O, Y, 28), 'rubber', L0)
    collar(p, 17.2, 44.4, SEAT['ttz'][0], 'shockC', 18, 1.1, .5, 23.2, 25.0); return p


def ttza_body():
    """TTZ Air: gövdeye altın halkayla vidalanan düz kutu, ucunda anahtar delikli altın bilezik."""
    p = M.Part('ttza.body'); p.opt = {'scale': .5}; f = head(cyl((0, 5, 0), (0, 36, 0), 18.0, c=1.4)); f = add(f, cyl((0, 25.0, 0), (0, 36, 0), 21.0, c=2.2)); build(p, f); valve(p, 28.0, 17.2, 'shockC')
    rounds(p, [(19.0, 35.6), (19.0, 36.4), (21.6, 36.8), (22.9, 38.2), (22.9, 41.4), (22.3, 42.0)], [(19.5, 35.8), (23.1, 37.6), (23.1, 42.2)], 'shockC', 0, (44, 24, 15, 8), lo1=[(19.0, 35.6), (21.6, 36.8), (23.0, 38.2), (23.0, 42.0)])
    rounds(p, [(22.3, 41.8), (23.4, 42.4), *rings(23.4, (43.4, 76, 110.8)), (22.7, 111.8), (22.7, 112.8)], [(23.4, 42.0), (23.4, 80), (23.4, 112.8)], 'ano', 0, (44, 24, 15, 8), lo1=[(22.7, 41.8), *rings(23.4, (42.6, 80, 111.4)), (22.7, 112.6)])
    f = minus(cyl((0, 112.6, 0), (0, 123.0, 0), 23.2, c=1.4), cyl((0, 100, 0), (0, 140, 0), 18.6), *[cyl((np.sin(a) * 19.6, 117.6, np.cos(a) * 19.6), (np.sin(a) * 40, 117.6, np.cos(a) * 40), 2.0) for a in np.arange(6) * np.pi / 3 + .5]); mill(p, f, 'shockC', .5, keep=2, err=(.1, .5, .85, 2.4)); [p.add(lathe([(22.9, 112.6), (23.2, 113.6), (23.2, 121.8), (22.1, 123.0), (17.5, 123.0)], O, Y, n, 40), 'shockC', k) for n, k in ((26, L1), (15, L2), (8, L3))]
    p.add(lathe([(19.9, 122.7), (19.5, 124.6), (18.3, 125.2), (17.9, 123)], O, Y, 36), 'rubber', L0); mouth(p, 122.8); return p


# ---------------------------------------------------------------- mil yanı, yay, baskı
def ttz_shaft():
    p = M.Part('ttz.shaft'); p.opt = {'scale': .5}; shaft_eye(p, 12.6); rebound(p, 13.2, 14.6, n=16, h=4.6); cup(p, SEAT['ttz'][1], SEAT['ttz'][1] - 7.2, 13.0, 4, 30)
    rounds(p, [*rings(6.2, (18, 49, 60, 118)), (6.2, 134), (0, 134)], [(6.4, 18), (6.4, 80), (6.4, 134), (0, 134)], 'shaft', 0, (30, 16, 8, 5)); bumper(p, [(11.8, 36), (12.6, 38.4), (12.6, 43.0), (11.0, 46.4), (8.6, 48.0), (6.3, 48.2)], [(12.4, 36), (12.4, 43), (6, 48.2)], (48.0, 49.6, 9.0)); return p


def ttza_shaft(): p = air_shaft('ttza', 14.4, 18.2, 128, 13.2, True, teeth=18); gauge(p, 14.4, 35); return p
def ttz_spring(): p = M.Part('ttz.spring'); p.opt = {'scale': .5}; coil(p, **SPR, near=(25, 8, 13, 6)); return p


def ttz_wire():
    p = M.Part('ttz.yazi'); p.opt = {'scale': .3}; ph = SPR['phase']
    for left in (0, 1): coil_print(p, mark('nordin', 4.6), 4.6, at=side_turn(ph, 3, left), **SPR); coil_print(p, word('dar', '457x68', 5.0, .08), 5.0, at=side_turn(ph, 4, left), **SPR)
    return p


def rows(p, R, y, z, lines):
    for s in (1, -1):
        for g, a, mat, far in lines: wrap(p, g, R, y, s * a, mat, z, far)


def flash(h, w):
    """İki eğik şerit: mavi ve altın, yazının önünde."""
    return [moved(shapely.affinity.skew(rect(-w / 2, -h / 2, w / 2, h / 2), 18, origin=(0, 0)), x, 0) for x in (0, w * 1.55)]


def signed(h, w, big, a, x, far=True):
    """Marka ve önündeki iki renkli şerit: aynı satırda üç renk."""
    g = mark(big, h); x0, _, x1, _ = g.bounds; k = min(1, w / (x1 - x0 + h * 1.0)); f = lambda q, d: shapely.affinity.scale(moved(q, d, 0), k, k, origin=(0, 0)); s0, s1 = flash(h * .98, h * .27); L = x0 - h * .42
    return [(f(g, x + h * .36), a, 'label', far), (f(s0, x + L - h * .06), a, 'dialB', far), (f(s1, x + L - h * .06), a, 'shockC', far)]


def pig(name, model):
    p = M.Part(name + '.yazih'); p.opt = {'scale': .08}; rows(p, RP, 41.0, NZ, [*signed(5.0, 30, 'nordin', 72, 0), (fit(word('yatik', model, 6.6, .05), 28), 103, 'shockC', False)]); return p


def ttza_can():
    p = M.Part('ttza.yazik'); p.opt = {'scale': .06}; rows(p, 23.4, 77.0, 0, [*signed(12.6, 62, 'nordin', 72, 0), (moved(word('yatik', 'TTZ', 11.0, .05), -5, 0).union(moved(word('yatik', 'AIR', 6.6, .08), 20, -2.2)), 107, 'shockC', False)]); return p


KIND = {'ttz': 'coil', 'ttza': 'air'}
PARTS = {'ttz.body': ttz_body, 'ttz.shaft': ttz_shaft, 'ttz.spring': ttz_spring, 'ttz.yazi': ttz_wire, 'ttz.yazih': lambda: pig('ttz', 'TTZ22'), 'ttza.body': ttza_body, 'ttza.shaft': ttza_shaft, 'ttza.yazih': lambda: pig('ttza', 'TTZ'), 'ttza.yazik': ttza_can}
SCENE, OCCLUDERS, META = shop(KIND, SEAT, PIG, CAN)
