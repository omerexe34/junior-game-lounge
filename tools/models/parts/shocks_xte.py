"""XTE Storica: siyah beyaz yarış amortisörü. Boydan boya dişli ince gövde, delikleri açılmış talaşlı kafes köprü, kısa hazne; parlak alüminyum bilezik ve tabla, beyaz yay, haznede beyaz levha. Çerçeve ve ortak parçalar shocks_ortak.py'de."""
from parts.shocks_ortak import *

XZ, XR = 43.0, 14.4  # hazne ekseni ve yarıçapı
PIG = {'sto': (37.0, XZ)}
SEAT = {'sto': (55.0, 33.0, 160.0)}
SPR = dict(L=160.0, R=22.0, r=4.0, turns=7.2, phase=0.49)


def sto_head():
    """Tek kütükten: sekizgen gövde bloğu, yuvarlak hazne yuvası, arada üç delikli kafes; bütün kenarlar keskin pahlı."""
    a = 14.0; q = 7.2; block = meet(prism(Polygon([(-a, -q), (-q, -a), (q, -a), (a, -q), (a, q), (q, a), (-q, a), (-a, q)]), 14.0, 34.0, 'y', c=1.0), prism(Polygon([(-20, 34), (20, 34), (20, 19), (12, 9), (-12, 9), (-20, 19)]), -20, 20), c=.8)
    neck = prism(Polygon([(-10.2, 3), (10.2, 3), (12.4, 17), (-12.4, 17)]), -9.4, 9.4, c=1.2); web = many(Polygon([(5, 1.5), (XZ, -5.0), (XZ, 18.0), (5, 31.5)]))
    for x, y, r in ((23.6, 19.0, 4.3), (22.6, 7.2, 2.9), (31.6, 12.6, 0)): web = web.difference(disc(x, y, r)) if r else web
    return add(add(eye(), neck, k=.8), block, prism(web, -8.6, 8.6, c=1.1), cyl((0, -7.0, XZ), (0, 17.6, XZ), 15.8, c=1.2), k=.7)


def sto_body():
    p = M.Part('sto.body'); p.opt = {'scale': .5}; f = sto_head(); cut = [eye_hole(), *[prism(outer(Polygon([(-8.6, 20.5), (8.6, 20.5), (8.6, 29.0), (-8.6, 29.0)]), 1.6), e * 12.8, e * 20) for e in (1, -1)], groove(14.4, 7.6, 9.0, XZ), groove(14.4, 11.0, 12.4, XZ)]; cast(p, f, cut, 3)
    # ayarlar: ortada iri altıgen hızlı sıkışma, içinde kırmızı yavaş sıkışma; yanda siyah kilit mandalı
    p.add(lathe([(13.6, -6.4), (13.6, -7.4), (12.2, -8.0)], (0, 0, XZ), Y, 24), 'dark', L0); hexa = outer(Polygon([(10.6 * np.cos(t), XZ + 10.6 * np.sin(t)) for t in np.arange(6) * np.pi / 3]), 1.4); f = prism(hexa, -12.6, -7.6, 'y', c=.8); mill(p, f, 'dialB', .45, err=(.08, .4, .9, 2.4), mid=f)
    p.add(lathe([(6.6, -12.4), (6.6, -13.0)], (0, 0, XZ), Y, 20), 'dark', L0); knob(p, (0, -12.8, XZ), -Y, 5.9, 5.0, 'shockC', 10, None, .7, 1.8); lever(p, (0, 21.4, XZ), 14.8, 3.2, 22.5, (.6, .8), 'ano')
    # kısa hazne: düz boru, basamaklı parlak kapak
    rounds(p, [*rings(XR, (21.2, 36, 49.6)), (XR - .6, 50.2), (XR - .6, 51.0)], [(XR + .1, 21.2), (XR + .1, 36), (XR + .1, 51.0)], 'ano', XZ, (34, 18, 12, 7))
    rounds(p, [(XR - .6, 50.8), (XR + .4, 51.2), (XR + .4, 55.4), (XR - .8, 56.8), (9.4, 57.2), (8.8, 56.0), (5.2, 56.0), (5.2, 59.4), (4.6, 60.0), (0, 60.0)], [(XR + .3, 50.6), (XR + .3, 55.4), (XR - 1.4, 57.2), (0, 57.2)], 'dialB', XZ, (34, 18, 12, 7))
    # gövde borusu boydan boya dişlidir; uçta parlak somun
    rounds(p, [*threads(16.8, 34.0, 100.0, 2.75, 1.0), (16.0, 100.4), (16.0, 108.6)], [(16.5, 34), (16.5, 80), (16.5, 109)], 'ano', 0, (24, 13, 10, 6), crease=24, lo1=[*threads(16.7, 34.0, 100.0, 5.5, .9), (16.2, 100.4), (16.2, 108.8)])
    rounds(p, [(15.8, 108.6), (16.9, 109.0), (16.9, 119.4), (15.6, 121.0), (8.6, 121.0)], [(16.9, 108.6), (16.9, 120.8), (6.4, 121)], 'dialB', 0, (32, 16, 10, 6), crease=30); p.add(lathe([(10.4, 120.6), (10.0, 123.0), (7.6, 123.8), (6.8, 121)], O, Y, 28), 'rubber', L0)
    collar(p, 16.8, 48.0, SEAT['sto'][0], 'dialB', 30, .9, .5, 22.8, 25.0, 'dialB'); return p


def sto_shaft(): return coil_side('sto', 1, 33.0, 6, 21, [(11.6, 36.5), (12.4, 38.6), (12.4, 43.4), (11.4, 44.8), (9.0, 45.6), (7.1, 45.8)], [(12.2, 36.5), (12.2, 43.4), (6.8, 45.8)], (45.6, 47.8, 9.4), 'dialB', n=26)
def sto_spring(): p = M.Part('sto.spring'); p.opt = {'scale': .5}; coil(p, **SPR, near=(25, 8, 13, 6)); return p


def sto_wire():
    p = M.Part('sto.yazi'); p.opt = {'scale': .3}; ph = SPR['phase']
    for left in (0, 1): coil_print(p, word('xte', 'STORICA', 5.0, .02), 5.0, at=side_turn(ph, 3, left), **SPR); coil_print(p, word('dar', '450-65', 5.2, .08), 5.2, at=side_turn(ph, 4, left), **SPR)
    return p


def sto_pig():
    """Hazneyi saran beyaz levha, içinde siyah marka ve kırmızı çizgi; levha telefonda da kalır."""
    p = M.Part('sto.yazih'); p.opt = {'scale': .06}; y, z = PIG['sto']; big = fit(word('xte', 'XTE', 12.6, -.02), 21.5)
    for s in (1, -1):
        wrap(p, rect(-11.6, -13.2, 11.6, 13.2), XR, y, s * 88, 'label', z, True, .10); wrap(p, big, XR, y, s * 78, 'dark', z, True, .24); wrap(p, fit(word('xte', 'STORICA', 4.4, .03), 21), XR, y, s * 118, 'dark', z, True, .24); wrap(p, rect(-10.7, -.6, 10.7, .6), XR, y, s * 106, 'shockC', z, lift=.24)
    return p


KIND = {'sto': 'coil'}
PARTS = {'sto.body': sto_body, 'sto.shaft': sto_shaft, 'sto.spring': sto_spring, 'sto.yazi': sto_wire, 'sto.yazih': sto_pig}
SCENE, OCCLUDERS, META = shop(KIND, SEAT, PIG)
