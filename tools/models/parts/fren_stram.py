"""Stram frenleri: Guild. Kaliperi ortak fren paketindeki cal_h4'tür; burada yalnız kolu vardır (çerçeve: fren_ortak.py)."""
from parts.fren_ortak import *

LIBS = ('jf/freze.py', 'parts/fren_ortak.py')
PG = (10.0, 41.0)  # kolun mafsalı (x, z)


def yan(): return fil([(-4, 18.0, 4), (-4, 36.4, 6), (-30, 37.4, 14), (-64, 35.4, 5), (-71, 31.0, 4), (-69, 22.6, 4), (-34, 18.2, 18)])
def kapak(): return dome(yan(), -1.4, 2.6, 1.2, 'y', q=.9)


def guild_body():
    """Gidonun altından boğaza doğru uzanan, ucu incelen uzun ana silindir; üstü düz kapaklı, yazısı kapakta. Kolun kulağı kısa ve kalındır."""
    p = M.Part('guild.body'); p.opt = {'scale': .5}; x, z = PG; front = clamp1(p, w=6.0)
    tube = loft([(12, -8.0, 27.4), (-24, -9.6, 28.0), (-60, -11.4, 28.2), (-80, -12.4, 28.2)], [(0, 17.6), (.55, 18.0), (.82, 15.0), (1, 10.6)], [(0, 18.8), (.55, 19.4), (.82, 15.6), (1, 10.6)], e=2.5)
    tank = prism(outer(yan().buffer(-.4, quad_segs=16), 3), -10, -1.2, 'y', c=.6)
    ear = prism(inner(many(disc(x, z, 7.0), hull(disc(x, z, 6.2), rect(-10, 22, 11, 31)), hull(disc(-8, 33.6, 5.0), rect(-24, 22, 2, 30))), 7), -11.0, 5.0, 'y', c=1.2)
    neck = prism(fil([(6, -11.0, 3), (14, -10.6, 5), (23, -13.0), (23, 3.0), (14, 6.6, 5), (6, 11.4, 3)]), -6.0, 6.0, c=.9)
    body = add(add(tube, tank, ear, k=2.0), neck, front, k=1.6); gap = prism(fil([(-4, 33.4, 2), (26, 33.4), (26, 60), (-4, 60)]), -7.6, 2.4, 'y'); far = minus(body, bore(), gap)
    mill(p, minus(far, cyl((x, -20, z), (x, 20, z), 3.0), c=.5), 'brake', .5, far=add(far, kapak()), err=(.16, .42, .85, 2.8), nw=.45, hide=tube_in(BORE), mid=far)
    mill(p, kapak(), 'brake', .5, err=(.12, .3, 1, 3), keep=1, nw=.4)
    for a, b in ((-9.4, 27.4), (-64.6, 28.6)): turned(p, [(2.6, -1.2), (2.6, .4), (2.2, .7), (1.4, .7), (1.2, .2)], (a, 2.8, b), Y, 'brakeC', 12, [(2.5, -1), (2.5, .7), (0, .7)], far=[(2.8, -.5), (2.8, .9), (0, .9)]); p.add(star((a, 2.8, b), Y, 1.4, .4), 'dark', L0)
    pivot(p, PG, 5.1, -11.0, r=4.2, ring='brakeC')
    turned(p, [(6.6, -4), (6.6, 2.0), (5.9, 2.8), (5.9, 7.0), (5.2, 7.8), (3.6, 13.0), (2.6, 13.6)], (-79, -12.4, 28.2), -X, 'rubber', 16, [(6.6, -4), (6.0, 7.0), (2.6, 13.6)], far=[(6.4, -4), (5.8, 7), (2.6, 13.4)])
    hose_end(p, (-79.4, -12.4, 28.2), (-1, 0, 0), 5.0); return p


def guild_print(p, flip):
    f = kapak(); text(p, 'koseli', 'GUILD', 8.4, (-40.0, 4, 29.6), (1, 0, 0), (0, 0, -1), on=f, far=True, flip=flip, step=5, lift=.16)


def guild_blade():
    """Uzun, ince, iki kıvrımlı ağız: dipte kalın, parmakta ince, ucu dışa kancalı ve yuvarlak; kancanın ucu taşa sürtüp parlamıştır."""
    p = M.Part('guild.blade'); p.opt = {'scale': .5}; x, z = PG
    path = [(x, z), (17, 45.6), (27, 51.6), (38, 56.6), (50, 59.6), (62, 60.0), (73, 59.4), (82, 60.6), (90, 65.0), (95, 70.4)]
    plan = ribbon(path, [(0, 13.0), (.12, 12.4), (.30, 9.4), (.50, 7.0), (.74, 6.0), (.92, 6.6), (1, 7.4)], [disc(x, z, 6.8), hull(disc(x, z, 6.0), disc(-3, 38.6, 3.8)), disc(95, 70.4, 4.2)], 5, 1.6)
    front = fil([(-20, -7.0), (10, -7.2, 20), (30, -7.6, 30), (52, -10.0, 24), (104, -9.6, 7.2), (104, 4.8, 7.2), (52, 4.6, 24), (30, 1.8, 30), (10, 1.6, 20), (-20, 1.6)])
    body = meet(prism(plan, -9, 9, 'y'), prism(front, 20, 90, 'z'), c=1.5); ince = prism(ribbon([(20, 47.6), (30, 53.0), (41, 57.2)], [(0, 5.0), (.6, 4.2), (1, 2.0)], tip=1), -.4, 9, 'y')
    mill(p, minus(body, ince, cyl((x, -20, z), (x, 20, z), 3.0), c=.4), 'lever', .45, far=body, err=(.11, .32, .85, 2.2), mid=body)
    n = M.unit((-.42, 0, 1)); a = np.array([17.0, -2.7, 49.0]); p.add(rod(a - n * 2, a + n * 1.0, 3.0, seg=10, c=.2), 'alloy', L0); dial(p, a + n * .6, n, 5.2, 4.6, 10, far=True); return p


PARTS = {'guild.body': guild_body, 'guild.blade': guild_blade, **prints('guild', guild_print)}
META = {'guild': meta((PG[0], 0, PG[1]), (-93.0, -12.4, 28.2), (0, 0, 0))}
