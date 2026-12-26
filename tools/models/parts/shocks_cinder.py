"""Cinder Creek Kitsune, yaylı ve havalı: bütün ayarlar tek blokta. Dolu köprünün ucundaki köşeli bloğun altında dört teker (ikisi gümüş sıkışma, ikisi turuncu geri tepme), bloğun üstünde üç durumlu mandal; haznede tilki başı, hava kutusunda kuyrukları. Çerçeve ve ortak parçalar shocks_ortak.py'de."""
from parts.shocks_ortak import *

KZ, KR = 45.0, 15.2  # hazne ekseni ve yarıçapı
PIG, CAN = {'kit': (47.6, KZ), 'kita': (47.6, KZ)}, {'kita': 78.0}
SEAT = {'kit': (55.0, 33.0, 161.5)}
SPR = dict(L=161.5, R=20.8, r=4.1, turns=6.8, phase=5.97)


# ---------------------------------------------------------------- blok baş
def head(barrel):
    """Gövde yuvası, dolu düz köprü ve ayar bloğu: hepsi aynı düz yüzde, pahlar kesintisiz döner."""
    neck = prism(hull(disc(0, 0, 10.8), rect(-13.4, 13, 13.4, 18)), -9.4, 9.4, c=1.8); web = prism(inner(many(Polygon([(0, 4.5), (KZ - 10, -4.5), (KZ - 10, 17.5), (13, 29.5), (0, 29.5)]), rect(KZ - 17, -7, KZ, 21)), 4), -11.2, 11.2, c=1.5)
    q = [(-9.6, -15.4), (9.6, -15.4), (14.2, -10.4), (14.2, 10.4), (9.6, 15.4), (-9.6, 15.4), (-14.2, 10.4), (-14.2, -10.4)]; block = prism(Polygon([(x, KZ + z) for x, z in q]), -7.6, 20.6, 'y', c=1.5)
    return add(add(eye(), neck, k=1.4), meet(barrel, box((0, 20, 0), (14.4, 40, 40)), c=1.3), web, block, k=1.2)


def build(p, f):
    """Köprünün iki yanında sığ kanal, bloğun yan yüzünde iki yiv; altta dört teker, üstte mandal."""
    chan = [prism(outer(Polygon([(15.5, 9.0), (27.0, 5.6), (27.0, 14.6), (15.5, 20.5)]), 1.6), e * 9.4, e * 20) for e in (1, -1)]; slot = [prism(outer(rect(KZ - 8.6, y, KZ + 8.6, y + 1.9), .9), e * 13.0, e * 20) for y in (12.6, 16.2) for e in (1, -1)]
    cast(p, f, [eye_hole(), *chan, *slot], 3)
    for x, z, m, h in ((1, -1, 'dialB', 4.4), (-1, -1, 'dialB', 6.6), (1, 1, 'shockC', 4.4), (-1, 1, 'shockC', 6.6)): knob(p, (x * 6.9, -7.6, KZ + z * 7.4), -Y, 6.2, h, m, 11, None, .75, 1.8)
    p.add(lathe([(14.2, 20.4), (14.2, 21.0), (13.0, 21.2)], (0, 0, KZ), Y, 26), 'dark', L0); lever(p, (0, 25.2, KZ), 15.4, 4.2, 23.0, (.62, .78), 'dialB'); tank(p, KZ, KR, 25.0, 71.0, (29.0,), 'ano', 'ano')
    rounds(p, [(KR - .7, 65.6), (KR + .5, 66.0), (KR + .5, 67.4), (KR, 67.8)], [(KR + .3, 65.2), (KR + .3, 67.8)], 'shockC', KZ, (34, 18, 12, 0), keep=3)


def kit_body():
    """Kitsune yaylı: kalın çift boru, turuncu halkalı uç, ince çok dişli bilezik."""
    p = M.Part('kit.body'); p.opt = {'scale': .5}; build(p, head(add(cyl((0, 13, 0), (0, 36, 0), 18.4, c=1.6), cyl((0, 5, 0), (0, 15, 0), 12.2, 17.6), k=1.2)))
    rounds(p, [*threads(17.2, 35.4, 46.4, 2.2, .9), *rings(16.8, (46.4, 76, 107)), (16.0, 107.8), (16.0, 109.0), (16.7, 109.6), (16.7, 120.4), (15.6, 121.8), (8.6, 121.8)], [(17.0, 35), (17.0, 80), (17.0, 121.4), (6.5, 121.8)], 'ano', 0, (26, 14, 10, 6), crease=30, lo1=[*rings(17.0, (35, 60, 107)), (17.0, 109.4), (17.0, 121.0), (6.8, 121.8)])
    rounds(p, [(16.0, 110.6), (16.9, 111.0), (16.9, 114.0), (16.4, 114.4)], [(17.4, 110.6), (17.4, 114.4)], 'shockC', 0, (34, 18, 10, 0), keep=3); p.add(lathe([(10.4, 121.4), (10.0, 123.6), (7.6, 124.2), (6.8, 122)], O, Y, 28), 'rubber', L0)
    collar(p, 17.0, 48.0, SEAT['kit'][0], 'ano', 24, 1.1, .42, 22.8, 25.0); return p


def kita_body():
    """Kitsune havalı: omuzdan sonra hafif fıçı biçimli kutu, uçta turuncu yarıklı bilezik."""
    p = M.Part('kita.body'); p.opt = {'scale': .5}; build(p, head(lathed([(12.4, 5), (13.8, 11), (17.0, 16), (17.0, 30)]))); shoulder(p, [(15.6, 14.4), (17.1, 15.4), (18.1, 18.0), (19.9, 21.6), (20.5, 24.8), (20.5, 33.4)]); valve(p, 27.0, 17.4, 'shockC')
    body = [(23.9 - 1.7 * ((y - 70) / 34) ** 2, y) for y in (38, 48, 59, 70, 81, 92, 103)]
    rounds(p, [(19.9, 33.2), (19.9, 34.2), (21.2, 34.8), *body, (21.2, 105.8), (21.2, 107.0), (21.7, 107.6), (21.7, 113.4)], [(20.5, 33.4), *body[::3], (21.7, 105.8), (21.7, 113.6)], 'ano', 0, (44, 24, 15, 8), lo1=[(19.9, 33.2), (21.2, 34.8), *body[::2], (21.2, 106.4), (21.7, 108), (21.7, 113.4)])
    rounds(p, [(21.4, 113.2), (22.4, 113.6), (22.4, 116.6), (21.7, 117.0)], [(22.3, 113.2), (22.3, 117.0)], 'shockC', 0, (42, 24, 15, 0), keep=3)
    nut = minus(prism(notched(8, 22.2, 1.5, .42, 4), 116.6, 122.6, 'y', c=.6), cyl((0, 100, 0), (0, 140, 0), 18.6)); mill(p, nut, 'ano', .5, keep=2, err=(.1, .5, .85, 2.4)); [p.add(lathe([(21.5, 116.6), (21.5, 122), (20.5, 122.8), (17.4, 122.8)], O, Y, n, 40), 'ano', k) for n, k in ((26, L1), (15, L2), (8, L3))]
    p.add(lathe([(19.0, 122.5), (18.6, 124.4), (17.7, 125.0), (17.5, 122.8)], O, Y, 36), 'rubber', L0); mouth(p, 122.6); return p


# ---------------------------------------------------------------- mil yanı, yay, baskı
def kit_shaft(): return coil_side('kit', 1, 33.0, 3, 42, [(12.8, 36.5), (13.2, 39), (13.2, 41), (11.2, 44.0), (12.0, 46.4), (11.0, 49.4), (9.0, 50.6), (7.1, 50.8)], [(13.0, 36.5), (12.0, 46.5), (6.8, 50.8)], n=20)
def kita_shaft(): p = air_shaft('kita', 14.2, 18.0, 128, 13.2, True, teeth=20); gauge(p, 14.2, 36); return p
def kit_spring(): p = M.Part('kit.spring'); p.opt = {'scale': .5}; coil(p, **SPR, near=(26, 8, 13, 6)); return p


def kit_wire():
    p = M.Part('kit.yazi'); p.opt = {'scale': .3}; ph = SPR['phase']
    for left in (0, 1): coil_print(p, word('tilki', 'KITSUNE', 4.0, .04), 4.0, at=side_turn(ph, 2, left), **SPR); coil_print(p, word('dar', '450x65', 5.2, .08), 5.2, at=side_turn(ph, 3, left), **SPR)
    return p


def fox(h):
    """Tilki başı: iki kulak, alın ve burna inen yanaklar; aradaki boşluklar yüzü çizer. -> (turuncu yüz, beyaz yanaklar)"""
    f = Polygon([(-5, 5.4), (-2.3, 2.6), (0, 2.0), (2.3, 2.6), (5, 5.4), (4.5, -.2), (2.0, -1.9), (0, -5.2), (-2.0, -1.9), (-4.5, -.2)]); eyes = twin(Polygon([(1.1, .1), (3.1, 1.3), (2.6, .1), (1.6, -.4)])); ch = twin(Polygon([(4.7, -1.2), (2.5, -2.6), (1.0, -5.2), (3.3, -3.9)]))
    return [shapely.affinity.scale(q, h / 10.6, h / 10.6, origin=(0, 0)) for q in (f.difference(eyes), ch)]


def tails(L, h):
    """Üç kuyruk: aynı kökten çıkıp açılan, ucu sivri kıvrımlar. -> uzun olanlar turuncu, ortadaki açık renk"""
    out = []
    for k, (l, a, w) in enumerate(((1.0, .50, .20), (.80, .10, .15), (.62, -.30, .13))):
        t = np.linspace(0, 1, 26); x = t * L * l; y = h * (a * np.sin(t * np.pi * .86) + (a * .5 - .16) * t ** 2); d = M.unit(np.stack([np.gradient(x), np.gradient(y)], 1)); n = np.stack([-d[:, 1], d[:, 0]], 1); r = (h * w * np.sin(np.pi * np.clip(t * .80 + .2, 0, 1)) ** .9)[:, None]
        c = np.stack([x, y], 1); out.append(Polygon(np.vstack([c + n * r, (c - n * r)[::-1]])).buffer(0))
    return out


def sign(p, R, y, z, h, w, spread, small=0):
    """Tilki, yanında adı, altında (small boyunda) markası: iki yanda."""
    f, ch = fox(h * 1.75); T = fit(word('tilki', 'KITSUNE', h, .02), w - h * 2.1); a, _, b, _ = T.bounds; full = (b - a) + h * 2.1; dx = -full / 2 + h * .8
    for s in (1, -1):
        for g, mat in ((f, 'shockC'), (ch, 'label')): wrap(p, moved(g, dx, 0), R, y, s * (90 - spread), mat, z, True)
        wrap(p, moved(T, full / 2 - b, 0), R, y, s * (90 - spread), 'label', z, True)
        if small: wrap(p, fit(word('ince', 'CINDER CREEK', small, .16), w), R, y, s * (90 + spread * 1.1), 'label', z)


def pig(name): p = M.Part(name + '.yazih'); p.opt = {'scale': .08}; sign(p, KR, *PIG[name], 4.4, 35, 13, 2.7); return p


def kita_can():
    """Kutunun baskısı: kuyruklar boydan boya, üstünde tilki ve adı; yandan ikisi birlikte görünür."""
    p = M.Part('kita.yazik'); p.opt = {'scale': .06}; R = 23.9; y = CAN['kita']; sign(p, R, y, 0, 7.6, 60, 23)
    for s in (1, -1):
        for g, m in zip(tails(58, 17), ('shockC', 'label', 'shockC')): wrap(p, moved(g, -29, 0), R, y, s * 110, m, 0, True)
    return p


KIND = {'kit': 'coil', 'kita': 'air'}
PARTS = {'kit.body': kit_body, 'kit.shaft': kit_shaft, 'kit.spring': kit_spring, 'kit.yazi': kit_wire, 'kit.yazih': lambda: pig('kit'), 'kita.body': kita_body, 'kita.shaft': kita_shaft, 'kita.yazih': lambda: pig('kita'), 'kita.yazik': kita_can}
SCENE, OCCLUDERS, META = shop(KIND, SEAT, PIG, CAN)
