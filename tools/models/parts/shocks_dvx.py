"""DVX amortisörleri: Jaden X (yaylı) ve Topas (havalı). Döküm gibi yumuşak baş, keseli iri hazne (kapağı bombeli, ortasında yeşil supap başlığı), üç durumlu uzun mandal; yeşil ayarlar ve halkalar. Çerçeve ve ortak parçalar shocks_ortak.py'de."""
from parts.shocks_ortak import *

DZ, DR = 45.6, 16.6  # hazne ekseni ve yarıçapı
PIG, CAN = {'jad': (47.0, DZ), 'top': (47.0, DZ)}, {'top': 73.0}
SEAT = {'jad': (56.0, 33.0, 160.0)}
SPR = dict(L=160.0, R=21.5, r=4.6, turns=6.4, phase=4.52)


def head(body, hi):
    """Yuvarlak omuzlu baş: gövdeden hazneye geniş kavisle akan, ortası oluklu tek kol."""
    neck = prism(hull(disc(0, 0, 10.8), rect(-13.4, 13, 13.4, 17)), -9.4, 9.4, c=2.6); arm = prism(inner(many(Polygon([(0, 5), (DZ, -3), (DZ, 17.0), (0, hi)]), rect(-4, 3, 9, hi + 3), rect(DZ - 9, -5, DZ, 22)), 9), -10.0, 10.0, c=3.4)
    f = add(add(eye(), neck, k=2.4), add(lathed(body), cyl((0, -5.0, DZ), (0, 24.0, DZ), 17.2, c=2.8)), arm, k=3.4); pad = prism(hull(disc(0, DZ - 7.6, 8.6), disc(0, DZ + 7.6, 8.6)), -7.6, -3, 'y', c=1.3); return add(f, pad)


def build(p, f):
    dent = [prism(outer(Polygon([(16.0, 11.0), (30.0, 6.0), (30.0, 9.6), (16.0, 16.4)]), 1.7), e * 7.4, e * 20) for e in (1, -1)]; cast(p, f, [eye_hole(), *dent], 3)
    for z, h in ((-7.6, 6.4), (7.6, 4.6)): knob(p, (0, -7.6, DZ + z), -Y, 7.4, h, 'dialB', 8, None, 1.2, 2.2)
    # kese haznesi: ağızda dar bilezik, bombeli kapak, iri yeşil supap başlığı
    p.add(lathe([(16.0, 23.8), (16.0, 24.6), (15.0, 24.8)], (0, 0, DZ), Y, 26), 'dark', L0); lever(p, (0, 28.6, DZ), 16.4, 4.0, 25.0, (.64, .77), 'dialB')
    rounds(p, [(DR - .8, 28.2), (DR, 29.0), *rings(DR, (30, 46, 63.0)), (DR + .7, 63.8), (DR + .7, 67.0), (DR - .2, 69.8), (DR - 3.0, 72.4), (DR - 6.4, 73.8), (7.6, 74.0)], [(DR, 28.2), (DR, 48), (DR + .5, 64), (DR + .4, 67.4), (DR - 3.4, 72.6), (0, 74)], 'shock', DZ, (36, 20, 13, 8), crease=34)
    knob(p, (0, 74.0, DZ), Y, 6.4, 5.6, 'shockC', 12, None, .6, 0)


def jad_body():
    """Jaden X: kalın gövde, uçta yeşil halka, altı geniş çentikli bilezik."""
    p = M.Part('jad.body'); p.opt = {'scale': .5}; build(p, head([(12.6, 5), (14.4, 12), (17.6, 17), (18.4, 20.4), (18.4, 36)], 30.0))
    rounds(p, [*threads(17.0, 35.4, 47.0, 2.3, 1.0), *rings(16.5, (47.0, 76, 106)), (16.5, 107), (15.9, 107.4), (15.9, 108.2)], [(16.7, 35), (16.7, 80), (16.7, 121.0), (6.5, 122)], 'ano', 0, (26, 14, 10, 6), crease=30, lo1=[*rings(16.7, (35, 60, 108))])
    rounds(p, [(15.9, 108.0), (17.2, 108.4), (17.2, 113.6), (16.4, 114.2)], [(17.2, 107.8), (17.2, 114.2)], 'shockC', 0, (34, 18, 10, 0), keep=3); rounds(p, [(16.4, 114.0), (16.9, 114.4), (16.9, 120.0), (15.4, 121.6), (8.6, 121.8)], None, 'ano', 0, (32, 16, 0, 0), keep=2); p.add(lathe([(10.4, 121.4), (10.0, 123.8), (7.6, 124.6), (6.8, 122)], O, Y, 28), 'rubber', L0)
    collar(p, 16.6, 46.4, SEAT['jad'][0], 'ano', 8, 2.2, .34, 23.8, 25.2); return p


def top_body():
    """Topas: iki çaplı kutu; geniş alt yarı, yeşil geçiş halkası, ince üst yarı."""
    p = M.Part('top.body'); p.opt = {'scale': .5}; build(p, head([(12.6, 5), (14.2, 11), (17.0, 15.6), (17.0, 24)], 27.0)); shoulder(p, [(15.8, 14.6), (17.3, 15.8), (19.0, 18.6), (21.0, 22.0), (21.8, 25.2), (21.8, 33.0)]); valve(p, 27.2, 18.0, 'shockC')
    rounds(p, [(21.2, 32.8), (21.2, 33.6), (22.5, 34.0), (23.8, 36.0), *rings(24.0, (37.0, 66, 95.6)), (23.4, 97.4), (22.1, 98.6)], [(21.8, 33.0), (24.0, 36.2), (24.1, 66), (24.1, 96.6), (22.3, 98.8)], 'ano', 0, (46, 25, 15, 8), lo1=[(21.2, 32.8), (22.5, 34.0), (24.0, 36.6), *rings(24.0, (40, 66, 96)), (22.2, 98.6)])
    rounds(p, [(22.0, 98.4), (22.5, 98.8), (22.5, 102.8), (22.0, 103.2)], [(22.5, 98.4), (22.5, 103.2)], 'shockC', 0, (44, 24, 15, 0), keep=3)
    rounds(p, [(21.0, 103.0), (21.6, 103.4), *rings(21.6, (104.4, 116.0)), (21.0, 116.6), (21.0, 117.4), (21.6, 118.0), (21.6, 121.8), (20.3, 123.4), (17.6, 123.8)], [(21.6, 98), (21.6, 121.8), (20.1, 123.8), (17.5, 123.8)], 'ano', 0, (42, 24, 15, 8), lo1=[(21.0, 103.0), *rings(21.6, (103.6, 121.8)), (20.3, 123.4), (17.5, 123.8)])
    p.add(lathe([(19.2, 123.5), (18.8, 125.4), (17.9, 126.0), (17.6, 123.8)], O, Y, 36), 'rubber', L0); mouth(p, 123.6); return p


# ---------------------------------------------------------------- mil yanı, yay, baskı
def jad_shaft(): return coil_side('jad', 1, 33.0, 4, 31, [(13.0, 36.5), (13.6, 39.6), (12.0, 42.0), (13.0, 44.6), (12.2, 48.4), (9.8, 50.4), (7.1, 50.8)], [(13.2, 36.5), (12.6, 47), (6.8, 50.8)], n=12)
def top_shaft(): p = air_shaft('top', 14.4, 18.2, 128, 13.4, True, teeth=12); gauge(p, 14.4, 35.5); return p
def jad_spring(): p = M.Part('jad.spring'); p.opt = {'scale': .5}; coil(p, **SPR, near=(26, 8, 13, 6)); return p


def jad_wire():
    p = M.Part('jad.yazi'); p.opt = {'scale': .3}; ph = SPR['phase']
    for left in (0, 1): coil_print(p, word('kare', 'DVX', 5.6, .06), 5.6, at=side_turn(ph, 2, left), **SPR); coil_print(p, word('dar', '450x70', 5.4, .08), 5.4, at=side_turn(ph, 3, left), **SPR)
    return p


K_ = lambda s, h, t=.05: shapely.affinity.skew(word('kare', s, h, t), 10, origin=(0, 0))
def pig(name, model): p = M.Part(name + '.yazih'); p.opt = {'scale': .08}; rows(p, DR, *PIG[name], [(fit(K_('DVX', 12.4, .04), 31), 74, 'label'), (fit(K_(model, 5.8, .08), 31), 112, 'shockC')]); return p
def top_can(): p = M.Part('top.yazik'); p.opt = {'scale': .06}; rows(p, 24.0, CAN['top'], 0, [(fit(K_('DVX', 21, .03), 54), 74, 'label'), (fit(K_('TOPAS', 9.6, .1), 54), 114, 'shockC', .12)]); return p


KIND = {'jad': 'coil', 'top': 'air'}
PARTS = {'jad.body': jad_body, 'jad.shaft': jad_shaft, 'jad.spring': jad_spring, 'jad.yazi': jad_wire, 'jad.yazih': lambda: pig('jad', 'JADEN X'), 'top.body': top_body, 'top.shaft': top_shaft, 'top.yazih': lambda: pig('top', 'TOPAS'), 'top.yazik': top_can}
SCENE, OCCLUDERS, META = shop(KIND, SEAT, PIG, CAN)
