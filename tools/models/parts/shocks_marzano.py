"""Marzano Bombard CR: sade, sağlam yaylı. Kalın döküm baş, hazneye inen dolu kol ve üstünde tek kaburga, tek iri sıkışma düğmesi, kısa yuvarlak hazne, kırmızı yay. Çerçeve ve ortak parçalar shocks_ortak.py'de."""
from parts.shocks_ortak import *

MZ, MR = 43.6, 15.4  # hazne ekseni ve yarıçapı
PIG = {'bcr': (42.6, MZ)}
SEAT = {'bcr': (56.0, 33.0, 160.0)}
SPR = dict(L=160.0, R=21.4, r=4.7, turns=6.0, phase=6.12)


def bcr_body():
    p = M.Part('bcr.body'); p.opt = {'scale': .5}
    neck = prism(hull(disc(0, 0, 10.8), rect(-13.8, 13, 13.8, 18)), -9.4, 9.4, c=2.0); q = inner(many(Polygon([(0, 4), (MZ, 0), (MZ, 18), (0, 33)]), rect(-4, 3, 10, 34), rect(MZ - 8, -4, MZ, 22)), 7); web = prism(q, -6.4, 6.4, c=1.6); rib = prism(inner(q.difference(outer(Polygon([(15.6, 6.4), (27.4, 4.6), (27.4, 18.6), (15.6, 24.6)]), 2.4)), 1.0), -10.4, 10.4, c=1.6)
    f = add(add(eye(), neck, k=1.8), add(lathed([(12.4, 5), (14.0, 11), (18.6, 16.6), (19.4, 19), (19.4, 37), (18.6, 37.8)]), cyl((0, -6.6, MZ), (0, 26, MZ), 16.6, c=2.0)), web, rib, k=1.8); flats = [prism(outer(rect(-9.6, 21.4, 9.6, 34), 2.2), e * 17.4, e * 26) for e in (1, -1)]; cast(p, f, [eye_hole(), *flats], 3)
    p.add(lathe([(11.6, -6.2), (11.6, -7.2), (10.4, -7.6)], (0, 0, MZ), Y, 24), 'dark', L0); knob(p, (0, -7.2, MZ), -Y, 10.0, 6.4, 'dialB', 10, (6.0, 2.6, 'dialB'), 1.3, 2.2); tank(p, MZ, MR, 25.6, 60.0, (29.2, 32.6))
    rounds(p, [*threads(17.0, 37.4, 49.0, 2.4, 1.1), *rings(16.4, (49.0, 76, 110)), (17.2, 111.4), (17.2, 119.6), (15.8, 121.6), (8.6, 121.8)], [(16.7, 37), (16.7, 80), (17.0, 121.0), (6.5, 121.8)], 'ano', 0, (26, 14, 10, 6), crease=30, lo1=[*rings(16.7, (37, 60, 110)), (17.2, 111.4), (17.2, 121), (6.8, 121.8)])
    p.add(lathe([(10.4, 121.4), (10.0, 123.8), (7.6, 124.6), (6.8, 122)], O, Y, 28), 'rubber', L0); collar(p, 16.6, 46.4, SEAT['bcr'][0], 'ano', 12, 1.7, .5, 23.6, 25.2); return p


def bcr_shaft(): return coil_side('bcr', 1, 33.0, 6, 20, [(13.2, 36.5), (13.6, 41.0), (12.4, 45.6), (9.8, 48.4), (7.1, 49.0)], [(13.4, 36.5), (12.6, 45), (6.8, 49.0)], n=9)
def bcr_spring(): p = M.Part('bcr.spring'); p.opt = {'scale': .5}; coil(p, **SPR, near=(26, 8, 13, 6)); return p


def bcr_wire():
    p = M.Part('bcr.yazi'); p.opt = {'scale': .3}; ph = SPR['phase']
    for left in (0, 1): coil_print(p, fit(mark('marzano', 5.4), 30), 5.4, at=side_turn(ph, 2, left), **SPR); coil_print(p, word('dar', '450x65', 5.4, .08), 5.4, at=side_turn(ph, 3, left), **SPR)
    return p


def bcr_pig():
    """Kırmızı eğik levhada CR, yanında beyaz BOMBARD, altında marka."""
    p = M.Part('bcr.yazih'); p.opt = {'scale': .08}; cr = shapely.affinity.skew(word('dar', 'CR', 6.6, .06), 0); tag = shapely.affinity.skew(rect(-6.4, -4.6, 6.4, 4.6), 14, origin=(0, 0)); big = fit(mark('marzano', 7.6), 32)
    rows(p, MR, *PIG['bcr'], [(big, 72, 'label'), (moved(fit(mark('bombard', 5.6), 18.5), -6.6, 0), 104, 'label'), (moved(tag, 10.4, 0), 104, 'shockC', .1), (moved(cr, 10.4, 0), 104, 'label', .24)]); return p


KIND = {'bcr': 'coil'}
PARTS = {'bcr.body': bcr_body, 'bcr.shaft': bcr_shaft, 'bcr.spring': bcr_spring, 'bcr.yazi': bcr_wire, 'bcr.yazih': bcr_pig}
SCENE, OCCLUDERS, META = shop(KIND, SEAT, PIG)
