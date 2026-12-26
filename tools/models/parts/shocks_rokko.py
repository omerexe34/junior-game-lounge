"""Rokko amortisörleri: Super Duplex (ince dövme gövde, tek eksende iç içe mavi düğme ve mandal) ile Vivant (iri gövde, ayrı iki mavi düğme); her biri yaylı ve havalı. Kırmızı teker mil gözündedir. Çerçeve ve ortak parçalar shocks_ortak.py'de."""
from parts.shocks_ortak import *

SZ, VZ = 41.5, 45.0  # hazne eksenleri: Super Duplex, Vivant
PIG = {'sdc': (44.5, SZ), 'sda': (44.5, SZ), 'vvc': (49.0, VZ), 'vva': (49.0, VZ)}; CAN = {'sda': 78.0, 'vva': 72.0}
SEAT = {'sdc': (56.0, 33.0, 160.0), 'vvc': (57.0, 33.0, 158.0)}
SPR = {'sdc': dict(L=160.0, R=22.3, r=4.9, turns=7.2, phase=.9), 'vvc': dict(L=158.0, R=22.4, r=5.4, turns=6.8, phase=3.4)}


def head(z, r, y0, y1, body, web, w, pocket):
    """Dövme baş: göz, omuz (body kesiti), haznenin yuvası ve aralarındaki dolu köprü. web: köprünün çizimi (z, y); pocket: iki yanında açılan sığ cep."""
    neck = prism(hull(disc(0, 0, 10.8), rect(-13.6, 13, 13.6, 17)), -9.4, 9.4, c=2.4); f = add(add(eye(), neck, k=2.0), add(lathed(body), cyl((0, y0, z), (0, y1, z), r, c=2.2)), prism(web, -w, w, c=2.6), k=2.6)
    return f, [eye_hole(), *[prism(pocket, e * (w - 3.4), e * (w + 5)) for e in (1, -1)]]


def bridge(z, lo0, lo1, hi0, hi1, r=8):
    """Köprünün yan çizimi: altı içbükey kavisli, üstü düz iner."""
    return inner(many(Polygon([(0, lo0), (z, lo1), (z, hi1), (0, hi0)]), rect(-4, lo0 - 2, 9, hi0 + 4), rect(z - 7, lo1 - 5, z, hi1 + 5)), r)


def cast(p, f, cut, mid=1): mill(p, minus(f, *cut, c=.5), 'shock', .5, far=f, err=(.5, .9, 1.3, 2.6), nw=1.0, mid=minus(f, *cut[:mid])); bushing(p)


def shoulder(p, prof): """Havalı gövdenin omzu: dövme başın üstüne oturan ayrı torna yüzü, bombesi düzgün parlar."""; rounds(p, prof, [prof[0], prof[2], prof[-2], prof[-1]], 'shock', 0, (40, 22, 14, 8), crease=34)


def tank(p, z, r, y0, y1, belt=None, cap='shock'):
    """Hazne: boru, (varsa) kuşak olukları, yuvarlak omuzlu kapak ve gaz supabı."""
    b = [q for y in (belt or ()) for q in ((r, y - .9), (r - .9, y - .6), (r - .9, y + .6), (r, y + .9))]; rounds(p, [(r, y0), *b, *rings(r, (y0 + 12, (y0 + y1) / 2 + 6, y1 - 6)), (r - .6, y1 - 5.4), (r - .6, y1 - 4.6)], [(r, y0), (r, (y0 + y1) / 2), (r, y1 - 5)], 'shock', z, (36, 20, 12, 7))
    dome_ = [(r - .6, y1 - 4.8), (r, y1 - 4.4), (r, y1 - 1.6), (r - 1.0, y1 + 1.2), (r - 3.4, y1 + 3.2), (r - 6.2, y1 + 4.0), (6.2, y1 + 4.2)]; rounds(p, [*dome_, (6.2, y1 + 3.0), (4.7, y1 + 3.0), (4.7, y1 + 6.4), (4.0, y1 + 7.0), (0, y1 + 7.0)], [(r, y1 - 5), (r, y1 - 1.4), (r - 3.0, y1 + 3.4), (0, y1 + 4.2)], cap, z, (34, 18, 12, 7), crease=34)


# ---------------------------------------------------------------- baş ve ayarlar
def sd_dials(p, y):
    """Super Duplex: mandallı halka, onun ortasında geniş hızlı ve dar yavaş sıkışma düğmesi, hepsi mavi ve tek eksende."""
    p.add(lathe([(12.0, y + .6), (12.0, y - .5), (10.8, y - .9)], (0, 0, SZ), Y, 26), 'dark', L0); lever(p, (0, y - .5, SZ), 10.6, 3.6, 18.5, (-.55, .84)); knob(p, (0, y - 4.4, SZ), -Y, 8.6, 3.6, 'dialB', 14, (5.2, 4.6, 'dialB'), .7, 1.9)


def vv_pad(z, y): return prism(hull(disc(0, z - 8.4, 8.8), disc(0, z + 8.6, 7.4)), y, y + 5, 'y', c=1.1)


def vv_dials(p, y, z=VZ):
    """Vivant: yan yana iri hızlı (altıgen yuvalı) ve küçük yavaş sıkışma düğmesi."""
    knob(p, (0, y, z - 8.4), -Y, 8.3, 5.4, 'dialB', 9, None, 1.1, 2.6); knob(p, (0, y, z + 8.6), -Y, 6.6, 4.2, 'dialB', 14, (4.6, 4.4, 'dialB'), .6)


# ---------------------------------------------------------------- Super Duplex
def sdc_body():
    """Super Duplex yaylı: ince gövde, uzun ince diş, sekiz çentikli bilezik."""
    p = M.Part('sdc.body'); p.opt = {'scale': .5}
    f, cut = head(SZ, 15.6, -6.0, 25.0, [(12.4, 5), (13.6, 12), (16.8, 18), (17.4, 21), (17.4, 36)], bridge(SZ, 3, 1.5, 28, 20), 8.8, outer(Polygon([(19.5, 7.5), (26, 5.6), (26, 17.0), (19.5, 21.0)]), 2.0)); cast(p, f, cut); sd_dials(p, -6.0); tank(p, SZ, 14.6, 24.5, 66)
    rounds(p, [*threads(16.0, 35.4, 47.4, 2.0, .9), *rings(15.6, (47.4, 60, 76, 92, 107)), (15.6, 108), (16.7, 109.4), (16.7, 113.4), (16.1, 114), (16.1, 115), (16.7, 115.6), (16.7, 120.2), (15.4, 121.8), (8.8, 121.8)], [(15.8, 35), (15.8, 80), (16.3, 121), (6.5, 121.8)], 'ano', 0, (26, 14, 10, 6), crease=30, lo1=[*rings(15.8, (35, 58, 88, 108)), (16.7, 109.4), (16.7, 121.2), (6.8, 121.8)])
    p.add(lathe([(10.4, 121.4), (10.0, 123.4), (7.6, 124.0), (7.0, 122)], O, Y, 28), 'rubber', L0); collar(p, 15.9, 46.6, SEAT['sdc'][0], 'ano', 10, 2.6, .42); return p


def sda_body():
    """Super Duplex havalı: düz silindir kutu, yuvarlak omuz, altı düzlüklü keçe başı."""
    p = M.Part('sda.body'); p.opt = {'scale': .5}
    f, cut = head(SZ, 15.6, -6.0, 25.0, [(12.4, 5), (13.4, 11), (15.6, 16), (15.6, 24)], bridge(SZ, 3, 1.5, 28, 20), 8.8, outer(Polygon([(21.5, 7.5), (26, 5.8), (26, 17.0), (21.5, 19.6)]), 1.8)); cast(p, f, cut); shoulder(p, [(14.6, 15.0), (16.4, 16.2), (18.8, 18.6), (20.6, 21.4), (21.4, 24.6), (21.4, 34.6)]); sd_dials(p, -6.0); tank(p, SZ, 14.6, 24.5, 66); valve(p, 27.4, 16.0)
    rounds(p, [(20.8, 34.4), (20.8, 35.2), (22.6, 35.8), (23.8, 37.4), *rings(24.0, (38.4, 56, 80, 100, 110.4)), (23.2, 111.2), (23.2, 112.4), (24.0, 113.0), (24.0, 115.4)], [(21.4, 34.6), (24.0, 37.4), (24.1, 80), (24.1, 115.6)], 'shock', 0, (44, 24, 15, 8), lo1=[(20.8, 34.4), (22.6, 35.8), (24.0, 38.0), *rings(24.0, (40, 80, 110.6)), (23.2, 111.4), (24.0, 113), (24.0, 115.4)])
    rounds(p, [(23.4, 111.0), (23.7, 111.2), (23.7, 112.4), (23.4, 112.6)], [(24.3, 110.4), (24.3, 113.2)], 'shockC', 0, (44, 24, 15, 0), keep=3)
    nut = minus(prism(outer(Polygon([(25.8 * np.cos(a), 25.8 * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 9)[:-1] + np.pi / 8]).intersection(disc(0, 0, 24.4)), 1.0), 115.2, 123.6, 'y', c=.7), cyl((0, 100, 0), (0, 140, 0), 18.4)); mill(p, nut, 'ano', .5, keep=2, err=(.1, .5, .85, 2.4)); [p.add(lathe([(23.8, 115.2), (23.8, 123), (22.8, 123.8), (17.8, 123.8)], O, Y, n, 40), 'ano', k) for n, k in ((26, L1), (15, L2), (8, L3))]
    p.add(lathe([(20.6, 123.5), (20.2, 125), (18.8, 125.6), (18.2, 123.8)], O, Y, 36), 'rubber', L0); return p


# ---------------------------------------------------------------- Vivant
def vv_head(body, hi):
    f, cut = head(VZ, 18.0, -5.6, 27.0, body, bridge(VZ, 2, .5, hi, 22, 6), 9.8, outer(Polygon([(18, 7.5), (28, 5.0), (28, 19.4), (18, 24.5)]), 2.4)); pad = vv_pad(VZ, -8.0); return add(f, pad), cut


def vvc_body():
    """Vivant yaylı: iri dövme baş, kalın gövde borusu, ucunda mavi dip ayarı halkası."""
    p = M.Part('vvc.body'); p.opt = {'scale': .5}; f, cut = vv_head([(12.6, 5), (14.4, 12), (18.4, 17), (19.2, 20), (19.2, 37)], 31); cast(p, f, cut); vv_dials(p, -8.0); tank(p, VZ, 16.8, 26.5, 72.6, (31.0, 34.2))
    rounds(p, [*threads(17.4, 36.4, 48.4, 2.4, 1.1), *rings(16.8, (48.4, 62, 78, 94, 106)), (16.8, 107), (17.4, 107.6), (17.4, 111)], [(17.0, 36), (17.0, 80), (17.0, 122), (6.5, 122.4)], 'ano', 0, (26, 14, 10, 6), crease=30, lo1=[*rings(17.0, (36, 58, 88, 111))])
    ring_ = prism(notched(20, 17.6, .8, .5, 2), 111, 115.4, 'y', c=.5); mill(p, ring_, 'dialB', .45, keep=2, err=(.12, .5, .85, 2.4)); p.add(lathe([(17.0, 111), (17.5, 111.2), (17.5, 115.2), (17.0, 115.4)], O, Y, 18, 40), 'dialB', L1); p.add(lathe([(17.7, 110.4), (17.7, 115.8)], O, Y, 10, 60), 'dialB', L2)
    rounds(p, [(17.2, 115.2), (17.4, 115.6), (17.4, 120.6), (16.0, 122.2), (8.8, 122.2)], None, 'ano', 0, (32, 16, 0, 0), keep=2); p.add(lathe([(10.6, 121.8), (10.2, 124), (7.6, 124.8), (7.0, 122)], O, Y, 28), 'rubber', L0); collar(p, 17.0, 47.0, SEAT['vvc'][0], 'shock', 6, 2.4, .3, 26.4, 27.4); return p


def vva_body():
    """Vivant havalı: başta en geniş, sona doğru basamakla incelen çok büyük hava kutusu."""
    p = M.Part('vva.body'); p.opt = {'scale': .5}; f, cut = vv_head([(12.6, 5), (14.2, 11), (17.4, 15.6), (17.4, 24)], 30); cast(p, f, cut); shoulder(p, [(16.2, 14.4), (18.2, 15.6), (21.2, 18.4), (23.6, 21.8), (24.6, 25.0), (24.6, 32.6)]); vv_dials(p, -8.0); tank(p, VZ, 16.8, 26.5, 72.6, (31.0, 34.2)); valve(p, 26.0, 18.6)
    hi = [(24.0, 32.4), (24.0, 33.2), (25.2, 33.6), (26.8, 35.8), *rings(27.0, (36.8, 56, 78, 98.4)), (26.4, 100.4), (24.6, 103.0), (24.0, 104.6), (24.0, 113.4), (23.4, 114.0), (23.4, 115.0), (24.0, 115.6), (24.0, 121.4), (22.6, 123.4), (18.6, 124.0)]
    rounds(p, hi, [(24.6, 32.6), (27.0, 36.0), (27.1, 70), (27.1, 99.6), (24.1, 104), (24.1, 121.6), (22.4, 124), (18.4, 124)], 'shock', 0, (46, 25, 15, 8), lo1=[(24.0, 32.4), (25.2, 33.6), (27.0, 36.4), *rings(27.0, (40, 70, 98.6)), (24.0, 104), (24.0, 121.4), (22.6, 123.4), (18.4, 124)])
    rounds(p, [(24.0, 105.4), (24.35, 105.6), (24.35, 112.2), (24.0, 112.4)], [(24.6, 105.2), (24.6, 112.6)], 'shockC', 0, (44, 24, 14, 0), keep=3); p.add(lathe([(21.6, 123.6), (21.2, 125.4), (19.6, 126.0), (18.9, 124)], O, Y, 36), 'rubber', L0); return p


# ---------------------------------------------------------------- mil yanı
def coil_side(name, wheels, seat, spokes, arc, prof, lo, band):
    p = M.Part(name + '.shaft'); p.opt = {'scale': .5}; shaft_eye(p, 13.0); y = 14.6
    for i in range(wheels): rebound(p, 13.4 - .9 * i, y + 3.2 * i, h=4.2 if wheels == 1 else 2.8, n=14)
    cup(p, seat, seat - 11.0, 12.4, spokes, arc)
    rounds(p, [*rings(7.0, (18, 47, 56, 84, 112, 119, 124)), (7.0, 134), (0, 134)], [(7.1, 18), (7.1, 80), (7.1, 134), (0, 134)], 'shaft', 0, (30, 16, 8, 5)); bumper(p, prof, lo, band); return p


def sdc_shaft(): return coil_side('sdc', 1, 33.0, 8, 15, [(12.6, 36.5), (13.0, 39.1), (12.2, 41.9), (12.6, 43.9), (11.8, 47.1), (9.2, 48.9), (7.1, 49.1)], [(12.8, 36.5), (12.2, 46.5), (6.8, 49.1)], None)
def vvc_shaft(): return coil_side('vvc', 2, 33.0, 5, 24, [(13.0, 36.6), (13.4, 40), (11.8, 41.6), (11.8, 42.4), (13.0, 44.2), (12.6, 47.0), (11.0, 48.6), (11.0, 49.4), (12.0, 51.0), (11.2, 54.0), (9.0, 55.2), (7.1, 55.4)], [(13.2, 36.6), (12.6, 46), (11.4, 54.4), (6.8, 55.4)], None)


def sda_shaft(): p = air_shaft('sda', 17.8, 21.6, 128, 13.2, True, teeth=16); gauge(p, 17.8, 35); return p
def vva_shaft(): p = air_shaft('vva', 18.2, 22.8, 128, 13.6, True, wheels=2, teeth=14); gauge(p, 18.2, 36.5); return p


# ---------------------------------------------------------------- yay ve baskılar
def spring(name): p = M.Part(name + '.spring'); p.opt = {'scale': .5}; coil(p, **SPR[name], near=(19, 9, 12, 6)); return p


def wire(name, rate):
    p = M.Part(name + '.yazi'); p.opt = {'scale': .3}; ph = SPR[name]['phase']  # marka bir sarımda, oran bir sonrakinde: ikisi de yandan tam okunur
    for left in (0, 1): coil_print(p, mark('rokko', 5.0), 5.0, at=side_turn(ph, 2, left), **SPR[name]); coil_print(p, word('dar', rate, 5.4, .08), 5.4, at=side_turn(ph, 3, left), **SPR[name])
    return p


def rows(p, R, y, z, lines, far=0):
    """Eksen boyunca okunan satırlar, iki yanda: (çizim, açı, malzeme); far. satır telefonda da kalır."""
    for s in (1, -1):
        for i, (g, a, mat, *up) in enumerate(lines): wrap(p, g, R, y, s * a, mat, z, i == far or bool(up) and mat != 'label', lift=up[0] if up else .12)


def pig_print(name, lines): p = M.Part(name + '.yazih'); p.opt = {'scale': .08}; rows(p, 14.6 if name[0] == 's' else 16.8, *PIG[name], lines); return p


def can_print(name, R, lines): p = M.Part(name + '.yazik'); p.opt = {'scale': .06}; rows(p, R, CAN[name], 0, lines); return p


def plate(h, w, a):
    """Vivant'ın işareti: eğik kırmızı levhada beyaz ULTIMATE; levha telefonda da kalır."""
    g = fit(word('rox', 'ULTIMATE', h * .62, .08), w - h * 1.1); return [(shapely.affinity.skew(rect(-w / 2, -h / 2, w / 2, h / 2), 18, origin=(0, 0)), a, 'shockC', .1), (g, a, 'label', .24)]


W_ = lambda s, h, t=.05: word('ince', s, h, t)
def sd_pig(name): return pig_print(name, [(fit(mark('rokko', 7.2), 34), 68, 'label'), (fit(W_('SUPER DUPLEX', 3.9), 34), 94, 'label'), (fit(W_('ULTIMATE', 3.9, .14), 34), 114, 'shockC')])
def vv_pig(name): return pig_print(name, [(fit(word('rox', 'VIVANT', 8.6, .04), 35), 68, 'label'), (mark('rokko', 3.8), 95, 'label'), *plate(5.4, 34, 115)])
def sda_can(): return can_print('sda', 24.0, [(fit(mark('rokko', 14), 62), 66, 'label'), (fit(W_('SUPER DUPLEX', 6.4), 62), 97, 'label'), (fit(W_('ULTIMATE', 6.0, .16), 62), 116, 'shockC')])
def vva_can(): return can_print('vva', 27.0, [(fit(word('rox', 'VIVANT', 17, .03), 60), 72, 'label'), (mark('rokko', 6.0), 102, 'label'), *plate(8.4, 50, 122)])


KIND = {'sdc': 'coil', 'sda': 'air', 'vvc': 'coil', 'vva': 'air'}
PARTS = {'sdc.body': sdc_body, 'sdc.shaft': sdc_shaft, 'sdc.spring': lambda: spring('sdc'), 'sdc.yazi': lambda: wire('sdc', '450x65'), 'sdc.yazih': lambda: sd_pig('sdc'), 'sda.body': sda_body, 'sda.shaft': sda_shaft, 'sda.yazih': lambda: sd_pig('sda'), 'sda.yazik': sda_can,
         'vvc.body': vvc_body, 'vvc.shaft': vvc_shaft, 'vvc.spring': lambda: spring('vvc'), 'vvc.yazi': lambda: wire('vvc', '500x75'), 'vvc.yazih': lambda: vv_pig('vvc'), 'vva.body': vva_body, 'vva.shaft': vva_shaft, 'vva.yazih': lambda: pig_print('vva', [(mark('rokko', 7.6), 70, 'label'), *plate(5.8, 34, 103)]), 'vva.yazik': vva_can}
SCENE, OCCLUDERS, META = shop(KIND, SEAT, PIG, CAN)
