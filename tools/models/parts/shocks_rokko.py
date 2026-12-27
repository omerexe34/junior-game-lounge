"""Rokko amortisörleri: Super Duplex (ince dövme gövde, tek eksende iç içe mavi düğme ve mandal) ile Vivant (iri gövde, ayrı iki mavi düğme); her biri yaylı ve havalı. Kırmızı teker mil gözündedir. Çerçeve ve ortak parçalar shocks_ortak.py'de."""
from parts.shocks_ortak import *

SZ, VZ = 41.5, 45.0  # hazne eksenleri: Super Duplex, Vivant
PIG = {'sdc': (44.5, SZ), 'sda': (44.5, SZ), 'vvc': (49.0, VZ), 'vva': (49.0, VZ)}; CAN = {'sda': 78.0}
SEAT = {'sdc': (56.0, 33.0, 160.0), 'vvc': (57.0, 33.0, 158.0)}
SPR = {'sdc': dict(L=160.0, R=21.6, r=4.5, turns=6.6, phase=4.67), 'vvc': dict(L=158.0, R=21.5, r=4.8, turns=6.2, phase=0.89)}


def head(z, r, y0, y1, body, web, w, pocket):
    """Dövme baş: göz, omuz (body kesiti), haznenin yuvası ve aralarındaki dolu köprü. web: köprünün çizimi (z, y); pocket: iki yanında açılan sığ cep."""
    neck = prism(hull(disc(0, 0, 10.8), rect(-13.6, 13, 13.6, 17)), -9.4, 9.4, c=2.4); f = add(add(eye(), neck, k=2.0), add(lathed(body), cyl((0, y0, z), (0, y1, z), r, c=2.2)), prism(web, -w, w, c=2.6), k=2.6)
    return f, [eye_hole(), *[prism(pocket, e * (w - 3.4), e * (w + 5)) for e in (1, -1)]]


# ---------------------------------------------------------------- baş ve ayarlar
def sd_dials(p, y):
    """Super Duplex: mandallı halka, onun ortasında geniş hızlı ve dar yavaş sıkışma düğmesi, hepsi mavi ve tek eksende."""
    p.add(lathe([(12.0, y + .6), (12.0, y - .5), (10.8, y - .9)], (0, 0, SZ), Y, 26), 'dark', L0); lever(p, (0, y - .5, SZ), 10.6, 3.6, 18.5, (-.55, .84)); knob(p, (0, y - 4.4, SZ), -Y, 8.6, 3.6, 'dialB', 12, (5.2, 4.6, 'dialB'), .7, 1.9)


def vv_pad(z, y): return prism(hull(disc(0, z - 8.4, 8.8), disc(0, z + 8.6, 7.4)), y, y + 5, 'y', c=1.1)


def vv_dials(p, y, z=VZ):
    """Vivant: yan yana iri hızlı (altıgen yuvalı) ve küçük yavaş sıkışma düğmesi."""
    knob(p, (0, y, z - 8.4), -Y, 8.3, 5.4, 'dialB', 9, None, 1.1, 2.6); knob(p, (0, y, z + 8.6), -Y, 6.6, 4.2, 'dialB', 14, (4.6, 4.4, 'dialB'), .6)


# ---------------------------------------------------------------- Super Duplex
def sdc_body():
    """Super Duplex yaylı: ince gövde, uzun ince diş, sekiz çentikli bilezik."""
    p = M.Part('sdc.body'); p.opt = {'scale': .5}
    f, cut = head(SZ, 15.6, -6.0, 25.0, [(12.4, 5), (13.6, 12), (16.8, 18), (17.4, 21), (17.4, 36)], bridge(SZ, 3, 1.5, 28, 20), 8.8, outer(Polygon([(19.5, 7.5), (26, 5.6), (26, 17.0), (19.5, 21.0)]), 2.0)); cast(p, f, cut); sd_dials(p, -6.0); tank(p, SZ, 14.6, 24.5, 66)
    rounds(p, [*threads(16.0, 35.4, 47.4, 2.0, .9), *rings(15.6, (47.4, 74, 107)), (15.6, 108), (16.7, 109.4), (16.7, 113.4), (16.1, 114), (16.1, 115), (16.7, 115.6), (16.7, 120.2), (15.4, 121.8), (8.8, 121.8)], [(15.8, 35), (15.8, 80), (16.3, 121), (6.5, 121.8)], 'ano', 0, (26, 14, 10, 6), crease=30, lo1=[*rings(15.8, (35, 58, 108)), (16.7, 109.4), (16.7, 121.2), (6.8, 121.8)])
    p.add(lathe([(10.4, 121.4), (10.0, 123.4), (7.6, 124.0), (7.0, 122)], O, Y, 28), 'rubber', L0); collar(p, 15.9, 46.6, SEAT['sdc'][0], 'ano', 10, 2.6, .42); return p


def sda_body():
    """Super Duplex havalı: düz silindir kutu, yuvarlak omuz, altı düzlüklü keçe başı."""
    p = M.Part('sda.body'); p.opt = {'scale': .5}
    f, cut = head(SZ, 15.6, -6.0, 25.0, [(12.4, 5), (13.4, 11), (15.6, 16), (15.6, 24)], bridge(SZ, 3, 1.5, 28, 20), 8.8, outer(Polygon([(20.4, 7.5), (24.7, 5.8), (24.7, 17.0), (20.4, 19.6)]), 1.8)); cast(p, f, cut); shoulder(p, [(14.6, 15.0), (16.4, 16.2), (18.2, 18.6), (19.6, 21.4), (20.3, 24.6), (20.3, 34.6)]); sd_dials(p, -6.0); tank(p, SZ, 14.6, 24.5, 66); valve(p, 27.4, 16.0)
    rounds(p, [(19.8, 34.4), (19.8, 35.2), (21.5, 35.8), (22.6, 37.4), *rings(22.8, (38.4, 72, 110.4)), (22.0, 111.2), (22.0, 112.4), (22.8, 113.0), (22.8, 115.4)], [(20.3, 34.6), (22.8, 37.4), (22.9, 80), (22.9, 115.6)], 'shock', 0, (38, 22, 15, 8), lo1=[(19.8, 34.4), (21.5, 35.8), (22.8, 38.0), *rings(22.8, (40, 80, 110.6)), (22.0, 111.4), (22.8, 113), (22.8, 115.4)])
    rounds(p, [(22.2, 111.0), (22.5, 111.2), (22.5, 112.4), (22.2, 112.6)], [(23.1, 110.4), (23.1, 113.2)], 'shockC', 0, (38, 22, 15, 0), keep=3)
    nut = minus(prism(outer(Polygon([(24.4 * np.cos(a), 24.4 * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 9)[:-1] + np.pi / 8]).intersection(disc(0, 0, 23.1)), 1.0), 115.2, 123.6, 'y', c=.7), cyl((0, 100, 0), (0, 140, 0), 18.4)); mill(p, nut, 'ano', .5, keep=2, err=(.1, .5, .85, 2.4)); [p.add(lathe([(22.6, 115.2), (22.6, 123), (21.7, 123.8), (17.5, 123.8)], O, Y, n, 40), 'ano', k) for n, k in ((26, L1), (15, L2), (8, L3))]
    p.add(lathe([(19.6, 123.5), (19.2, 125), (18.2, 125.6), (17.8, 123.8)], O, Y, 36), 'rubber', L0); mouth(p, 123.6); return p


# ---------------------------------------------------------------- Vivant
def vv_head(body, hi):
    f, cut = head(VZ, 18.0, -5.6, 27.0, body, bridge(VZ, 2, .5, hi, 22, 6), 9.8, outer(Polygon([(18, 7.5), (28, 5.0), (28, 19.4), (18, 24.5)]), 2.4)); pad = vv_pad(VZ, -8.0); return add(f, pad), cut


def vvc_body():
    """Vivant yaylı: iri dövme baş, kalın gövde borusu, ucunda mavi dip ayarı halkası."""
    p = M.Part('vvc.body'); p.opt = {'scale': .5}; f, cut = vv_head([(12.6, 5), (14.4, 12), (18.4, 17), (19.2, 20), (19.2, 37)], 31); cast(p, f, cut); vv_dials(p, -8.0); tank(p, VZ, 16.8, 26.5, 72.6, (31.0, 34.2))
    rounds(p, [*threads(17.4, 36.4, 48.4, 2.4, 1.1), *rings(16.8, (48.4, 76, 106)), (16.8, 107), (17.4, 107.6), (17.4, 111)], [(17.0, 36), (17.0, 80), (17.0, 122), (6.5, 122.4)], 'ano', 0, (26, 14, 10, 6), crease=30, lo1=[*rings(17.0, (36, 58, 111))])
    ring_ = prism(notched(20, 17.6, .8, .5, 2), 111, 115.4, 'y', c=.5); mill(p, ring_, 'dialB', .45, keep=2, err=(.12, .5, .85, 2.4)); p.add(lathe([(17.0, 111), (17.5, 111.2), (17.5, 115.2), (17.0, 115.4)], O, Y, 18, 40), 'dialB', L1); p.add(lathe([(17.7, 110.4), (17.7, 115.8)], O, Y, 10, 60), 'dialB', L2)
    rounds(p, [(17.2, 115.2), (17.4, 115.6), (17.4, 120.6), (16.0, 122.2), (8.8, 122.2)], None, 'ano', 0, (32, 16, 0, 0), keep=2); p.add(lathe([(10.6, 121.8), (10.2, 124), (7.6, 124.8), (7.0, 122)], O, Y, 28), 'rubber', L0); collar(p, 17.0, 47.0, SEAT['vvc'][0], 'shock', 6, 2.4, .3, 23.8, 25.2); return p


def vva_body():
    """Vivant havalı: dövme baş, haznesi yanında; altından çıkan ince siyah boru öbür uçtaki kutunun içine girer. Ucu içe daralır: dipte kutunun gözüne sığar."""
    p = M.Part('vva.body'); p.opt = {'scale': .5}; f, cut = vv_head([(12.6, 5), (14.2, 11), (17.2, 15.6), (17.2, 24)], 30); cast(p, f, cut); vv_dials(p, -8.0); tank(p, VZ, 16.8, 26.5, 72.6, (31.0, 34.2)); r = 15.0
    rounds(p, [(16.4, 23.6), (18.0, 24.2), (18.0, 27.0), (17.2, 27.8), (17.2, 28.8), (18.0, 29.4), (18.0, 30.6), (17.2, 31.2), (r, 31.4)], [(16.6, 23.6), (18.0, 25), (18.0, 30.6), (r, 31.4)], 'ano', 0, (34, 18, 12, 7))
    rounds(p, [*rings(r, (31.2, 60, 100, 138.5)), (7, 141.5), (0, 141.5)], [(r, 31.2), (r, 84), (r, 138.5), (7, 141.5), (0, 141.5)], 'shaft', 0, (38, 20, 13, 7)); gauge(p, r, 63, ters=False); return p


# ---------------------------------------------------------------- mil yanı
def vva_shaft():
    """Hava kutusu mil gözüne bağlıdır (aslındaki gibi): çift kırmızı tekerin üstünde dar dip kovanı, basamakla genişleyen iri kutu, ağzında kırmızı halka ve keçe."""
    p = M.Part('vva.shaft'); p.opt = {'scale': .5}; shaft_eye(p, 13.6)
    for i in range(2): rebound(p, 13.6 - .9 * i, 14.6 + 3.0 * i, n=14, h=2.7)
    rounds(p, [(12.4, 20.0), (15.8, 20.8), (18.4, 22.6), (19.4, 24.8), *rings(19.4, (25.6, 33.0)), (18.8, 33.6), (18.8, 34.6), (19.4, 35.2), (19.4, 41.6), (20.4, 42.4), (22.6, 43.8), (24.0, 45.8), (24.4, 48.2)], [(12.6, 20.0), (18.6, 23), (19.4, 25.6), (19.4, 41.8), (24.4, 47.6)], 'ano', 0, (44, 24, 14, 8), crease=30)
    rounds(p, [(24.4, 48.0), *rings(24.6, (49.0, 72, 97.4)), (24.0, 98.6), (23.4, 98.9)], [(24.4, 48.0), (24.6, 70), (24.6, 97.4), (23.4, 98.9)], 'shock', 0, (46, 25, 15, 8))
    rounds(p, [(23.2, 98.7), (23.7, 98.9), (23.7, 101.9), (23.2, 102.1)], [(23.8, 98.8), (23.8, 102.0)], 'shockC', 0, (44, 24, 14, 8), keep=4)
    rounds(p, [(23.4, 101.9), (24.0, 102.2), (24.0, 105.0), (22.6, 107.0), (18.4, 107.6), (18.2, 108.6), (16.8, 109.0)], [(23.8, 102.0), (23.8, 105.2), (15.2, 108.8)], 'ano', 0, (44, 24, 14, 8), crease=30); p.add(lathe([(17.4, 108.6), (17.2, 109.8), (16.2, 110.4), (15.1, 109.8)], O, Y, 36), 'rubber', L0)
    valve(p, 38.0, 18.0)
    for s in (1, -1):
        for g, a, mat, *up in [(fit(word('rox', 'VIVANT', 14.5, .03), 43), 78, 'label'), (mark('rokko', 5.2), 103, 'label'), *plate(7.0, 40, 119)]: wrap(p, moved(shapely.affinity.scale(g, -1, -1, origin=(0, 0)), 0, 0), 24.6, 73.4, s * a, mat, 0, bool(up) and mat != 'label' or a == 78, lift=up[0] if up else .12)
    return p


def sdc_shaft(): return coil_side('sdc', 1, 33.0, 8, 15, [(12.6, 36.5), (13.0, 39.1), (12.2, 41.9), (12.6, 43.9), (11.8, 47.1), (9.2, 48.9), (7.1, 49.1)], [(12.8, 36.5), (12.2, 46.5), (6.8, 49.1)], None)
def vvc_shaft(): return coil_side('vvc', 2, 33.0, 5, 24, [(13.0, 36.6), (13.4, 40), (11.8, 41.6), (11.8, 42.4), (13.0, 44.2), (12.6, 47.0), (11.0, 48.6), (11.0, 49.4), (12.0, 51.0), (11.2, 54.0), (9.0, 55.2), (7.1, 55.4)], [(13.2, 36.6), (12.6, 46), (11.4, 54.4), (6.8, 55.4)], None)


def sda_shaft(): p = air_shaft('sda', 14.4, 18.0, 128, 13.2, True, teeth=16); gauge(p, 14.4, 35); return p


# ---------------------------------------------------------------- yay ve baskılar
def spring(name): p = M.Part(name + '.spring'); p.opt = {'scale': .5}; coil(p, **SPR[name], near=(26, 8, 13, 6)); return p


def wire(name, rate):
    p = M.Part(name + '.yazi'); p.opt = {'scale': .3}; ph = SPR[name]['phase']  # marka bir sarımda, oran bir sonrakinde: ikisi de yandan tam okunur
    for left in (0, 1): coil_print(p, mark('rokko', 5.0), 5.0, at=side_turn(ph, 2, left), **SPR[name]); coil_print(p, word('dar', rate, 5.4, .08), 5.4, at=side_turn(ph, 3, left), **SPR[name])
    return p


def pig_print(name, lines): p = M.Part(name + '.yazih'); p.opt = {'scale': .08}; rows(p, 14.6 if name[0] == 's' else 16.8, *PIG[name], lines); return p


def can_print(name, R, lines): p = M.Part(name + '.yazik'); p.opt = {'scale': .06}; rows(p, R, CAN[name], 0, lines); return p


def plate(h, w, a):
    """Vivant'ın işareti: eğik kırmızı levhada beyaz ULTIMATE; levha telefonda da kalır."""
    g = fit(word('rox', 'ULTIMATE', h * .62, .08), w - h * 1.1); return [(shapely.affinity.skew(rect(-w / 2, -h / 2, w / 2, h / 2), 18, origin=(0, 0)), a, 'shockC', .1), (g, a, 'label', .24)]


W_ = lambda s, h, t=.05: word('ince', s, h, t)
def sd_pig(name): return pig_print(name, [(fit(mark('rokko', 7.2), 34), 68, 'label'), (fit(W_('SUPER DUPLEX', 3.9), 34), 94, 'label'), (fit(W_('ULTIMATE', 3.9, .14), 34), 114, 'shockC')])
def vv_pig(name): return pig_print(name, [(fit(word('rox', 'VIVANT', 8.6, .04), 35), 68, 'label'), (mark('rokko', 3.8), 95, 'label'), *plate(5.4, 34, 115)])
def sda_can(): return can_print('sda', 22.8, [(fit(mark('rokko', 14), 57), 66, 'label'), (fit(W_('SUPER DUPLEX', 6.4), 57), 97, 'label'), (fit(W_('ULTIMATE', 6.0, .16), 57), 116, 'shockC')])


KIND = {'sdc': 'coil', 'sda': 'air', 'vvc': 'coil', 'vva': 'air'}
PARTS = {'sdc.body': sdc_body, 'sdc.shaft': sdc_shaft, 'sdc.spring': lambda: spring('sdc'), 'sdc.yazi': lambda: wire('sdc', '450x65'), 'sdc.yazih': lambda: sd_pig('sdc'), 'sda.body': sda_body, 'sda.shaft': sda_shaft, 'sda.yazih': lambda: sd_pig('sda'), 'sda.yazik': sda_can,
         'vvc.body': vvc_body, 'vvc.shaft': vvc_shaft, 'vvc.spring': lambda: spring('vvc'), 'vvc.yazi': lambda: wire('vvc', '500x75'), 'vvc.yazih': lambda: vv_pig('vvc'), 'vva.body': vva_body, 'vva.shaft': vva_shaft, 'vva.yazih': lambda: pig_print('vva', [(mark('rokko', 7.6), 70, 'label'), *plate(5.8, 34, 103)])}
SCENE, OCCLUDERS, META = shop(KIND, SEAT, PIG, CAN, INTO=('vva',))
