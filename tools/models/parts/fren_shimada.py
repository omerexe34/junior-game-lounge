"""Shimada frenleri: Saynt. Kol ve kaliper çerçeveleri fren_ortak.py'de."""
from parts.fren_ortak import *

LIBS = ('jf/freze.py', 'parts/fren_ortak.py')
PS, HS = (9.0, 43.5), (10.4, 15.6, 24.6)  # Saynt: kolun mafsalı (x, z), kaliperde hortum başlığının oturduğu yer


# ---------------------------------------------------------------- kol
def saynt_lid(): return fil([(-1.5, 18.8, 4), (-1.5, 35.8, 5), (-40, 36.6, 14), (-57, 32.8, 6), (-60, 26.8, 5), (-56, 20.4, 5), (-30, 17.6, 20)])
def lid_top(): return dome(saynt_lid(), 11.4, 14.6, 1.0, 'y', q=.9)


def saynt_body():
    """Saynt ana silindiri: altta gidona paralel silindir, üstünde uzun hazne ve iki vidalı kapağı; öne uzanan çatal kulakta kol, altında servo kamın kolu görünür."""
    p = M.Part('saynt.body'); p.opt = {'scale': .5}; x, z = PS; front = clamp1(p, w=6.2)
    tank = prism(outer(saynt_lid().buffer(-.5, quad_segs=16), 3), 0, 11.6, 'y', c=.5)
    tube = loft([(9, -1.6, 28.4), (-20, -1.6, 28.4), (-52, -1.0, 28.0), (-67, -.4, 27.6)], [(0, 17.4), (.6, 17.4), (.86, 14.0), (1, 11.0)], [(0, 17.8), (.6, 17.4), (.86, 13.6), (1, 11.0)], e=2.2)
    ear = prism(inner(many(disc(x, z, 6.6), hull(disc(x, z, 6.0), rect(-12, 24, 9, 33)), hull(disc(-9, 36.6, 4.2), rect(-22, 24, 0, 32))), 6), -9.2, 7.4, 'y', c=1.0)
    neck = prism(fil([(6, -11.5, 3), (14, -9.6, 5), (24, -9.4), (24, 8.0), (14, 8.6, 5), (6, 12.0, 3)]), -6.2, 6.2, c=.9)
    body = add(add(tank, tube, ear, k=1.5), neck, front, k=1.4); gap = prism(fil([(-20, 33.8, 2), (24, 33.8), (24, 60), (-20, 60)]), -5.9, 4.6, 'y'); far = minus(body, bore(), gap)
    mouth = cyl((7, -1.6, 28.4), (30, -1.6, 28.4), 6.0); near = minus(far, mouth, cyl((x, -20, z), (x, 20, z), 3.0), c=.5)
    mill(p, near, 'brake', .5, far=add(far, lid_top()), err=(.18, .45, .85, 2.8), nw=.42, hide=tube_in(BORE), mid=minus(far, mouth))
    mill(p, lid_top(), 'brake', .5, err=(.12, .3, 1, 3), keep=1, nw=.34)
    for a, b in ((-5.6, 31.0), (-53.6, 28.0)): turned(p, [(2.7, -1.2), (2.7, .4), (2.3, .7), (1.5, .7), (1.3, .2)], (a, 14.9, b), Y, 'alloy', 12, [(2.6, -1), (2.6, .7), (0, .7)], far=[(2.9, -.5), (2.9, 1.0), (0, 1.0)]); p.add(star((a, 14.9, b), Y, 1.4, .4), 'dark', L0)
    turned(p, [(5.8, -3), (5.8, -.6), (4.4, .2), (5.1, 1.1), (3.6, 2.0), (1.8, 2.8)], (8.8, -1.6, 28.4), X, 'rubber', 14, [(5.8, -3), (5.1, 1.1), (1.8, 2.8)])
    pivot(p, PS, 7.5, -9.2, r=4.0, ring='brakeC'); pin(p, (-9, 7.4, 36.6), Y, 2.6, -.4, .7, 'alloy', hexr=1.3, seg=12, far=True)  # kamın sabit mafsalı
    turned(p, [(3.6, -1), (3.6, 1.4), (3.0, 2.0), (1.8, 2.0)], (-22, 1.0, 36.8), Z, 'alloy', 12, [(3.6, -1), (3.6, 2.0), (0, 2.0)]); p.add(star((-22, 1.0, 36.8), Z, 1.9, 1.8), 'dark', L0)  # serbest boşluk vidası
    hose_end(p, (-66.4, -.4, 27.6), (-1, 0, 0), 5.0); return p


def saynt_print(p, flip):
    f = lid_top(); text(p, 'yatik', 'SAYNT', 6.4, (-29.4, 16, 27.0), (1, 0, 0), (0, 0, -1), on=f, far=True, flip=flip, step=5, lift=.14)


def saynt_blade():
    """Bir parmaklık kısa, geniş ağız: dövme, ön yüzünde beş gamze, iç yanında servo kamın yuvası; dipte parmakla dönen altın erişim tekeri."""
    p = M.Part('saynt.blade'); p.opt = {'scale': .5}; x, z = PS
    path = [(x, z), (18, 47.6), (29, 52.8), (40, 57.0), (51, 59.2), (61, 59.2), (70, 58.0), (76.5, 58.4), (82, 62.4)]
    plan = ribbon(path, [(0, 11.6), (.14, 11.4), (.32, 9.6), (.52, 7.4), (.74, 6.2), (.93, 6.6), (1, 6.8)], [disc(x, z, 6.0), hull(disc(x, z, 5.4), disc(-9, 41.4, 3.6)), hull(disc(-9, 41.4, 3.6), disc(-15.5, 38.2, 2.8)), disc(81.8, 62.2, 3.5)], 5, 1.6)
    front = fil([(-24, -5.0), (8, -5.2, 20), (28, -5.4, 30), (47, -8.4, 24), (90, -8.2, 7.6), (90, 7.6, 7.6), (47, 7.4, 24), (28, 4.0, 30), (8, 3.7, 20), (-24, 3.7)])
    body = meet(prism(plan, -9, 9, 'y'), prism(front, 20, 80, 'z'), c=1.3); y0 = -.7
    cam = prism(ribbon([(-14.4, 38.8), (-9, 41.0), (-3.4, 42.2)], [(0, 3.4), (1, 3.4)], tip=1.6), -20, 20, 'y'); pocket = [prism(ribbon([(20, 48.6), (29, 52.7), (38, 56.0)], [(0, 4.6), (.6, 4.2), (1, 2.2)], tip=1), *t, 'y') for t in ((1.6, 9), (-12, -3.0))]
    holes = [cyl((q, y0 + y, w), (q, y0 + y, w + 9), 2.15) for q, y, w in ((48.6, 3.5, 61.1), (48.6, -3.5, 61.1), (55.2, 0, 61.4), (61.8, 3.5, 61.2), (61.8, -3.5, 61.2))]
    base = minus(body, *pocket); mill(p, minus(minus(base, cam, c=.4), *holes, cyl((x, -20, z), (x, 20, z), 2.9), c=.4), 'lever', .45, far=body, err=(.11, .32, .85, 2.2), mid=minus(base, *holes))
    p.add(rod((-8.6, -5.7, 40.9), (-8.6, 4.3, 40.9), 1.7, seg=10, c=.2), 'steel', L01); p.add(rod((-8.6, y0, 40.0), (-3, -1.4, 29.6), 1.9, seg=8, c=.2), 'alloy', L01)  # kamın makarası ve itici mil
    n = M.unit((-.42, 0, 1)); a = np.array([18.0, y0, 51.0]); p.add(rod(a - n * 2, a + n * 1.2, 3.2, seg=10, c=.2), 'alloy', L0); dial(p, a + n * .8, n, 5.0, 4.4, 10, far=True); p.add(star(a + n * 5.2, n, 2.0, .06), 'dark', L0); return p


# ---------------------------------------------------------------- kaliper
def fin_pad(p, e):
    """Kanatlı balata: çelik sırt pencereden çıkar, tepesindeki alüminyum radyatörün kanatları teğet boyunca uzanır (kesit z boyunca çekilir)."""
    comb = [rect(3.4, 17.0, 5.6, 34.6)] + [rect(5.0, y, 5.0 + w, y + 1.3) for y, w in ((21.0, 6.4), (25.1, 8.2), (29.2, 8.0), (33.3, 6.8))]
    # kanat uçları yuvarlak: düz kenar tek ton gri kalır, yuvarlak kenar göğü ve ışığı çizgi olarak taşır
    prof = outer(many(*comb), .6); prof = prof if e > 0 else shapely.affinity.scale(prof, -1, 1, origin=(0, 0)); top = fil([(-15.0, 16), (15.0, 16), (17.8, 24, 2), (15.4, 34.7, 2.4), (-15.4, 34.7, 2.4), (-17.8, 24, 2)])
    v = meet(prism(prof, -20, 20, 'z'), prism(top, -20, 20))
    mill(p, v, 'alloy', .34, err=(.08, .2, .9, 2.2), keep=1); p.add(tab(rect(-15.8, 20.5, 15.8, 34.6), *sorted((e * 3.4, e * 11.4))), 'alloy', L23)
    for y in (23.7, 27.8, 31.9): decal(p, rect(-15.2, -1.1, 15.2, 1.1), (e * 11.7, y, 0), (0, 0, -e), Y, 'dark', keep=L2)  # telefonda kanat araları koyu çizgidir
    g = Polygon([(-16, 4), (16, 4), (16, 14), (13.5, 21), (-13.5, 21), (-16, 14)]); p.add(tab(g, *sorted((e * 3.6, e * 5.5))), 'steel', L01)


def saynt_cal():
    """Saynt kaliperi: iki yarısı üç cıvatayla birleşen geniş gövde, büyük ve küçük pistonların kabartıları, altın bilezikler; tepesinden iki kanatlı balata taşar."""
    p = M.Part('saynt.cal'); p.opt = {'scale': .5, 'ao_floor': {'alloy': .8}}  # ince alüminyum kanatların arası is gibi kararmasın
    both = (1, -1); PZ = ((12.6, 12.4), (-13.0, 11.4))  # pistonların yeri ve kabartı yarıçapı
    side = fil([(-24.5, -14.4, 6), (24.5, -14.4, 6), (30.6, -4, 8), (31.2, 9.5, 6), (26.6, 19.6, 6), (16, 21.8, 10), (-16, 21.8, 10), (-26.6, 19.6, 6), (-31.2, 9.5, 6), (-30.6, -4, 8)])
    sect = twin(Polygon([(-1, -15), (11.8, -15), (14.4, -11), (14.4, 8.0), (11.0, 19.0), (9.2, 22), (-1, 22)]))
    core = meet(prism(side, -18, 18), prism(sect, -40, 40, 'z'), q=2.2); boss = [cyl((e * 6, -1.0, a), (e * 17.0, -1.0, a), r, q=1.8) for e in both for a, r in PZ]
    seat = cyl((3, HS[1], HS[2]), HS, 6.4, c=.7); solid = add(add(core, *boss, k=3.2), foot(r=6.2), gusset(), seat, k=1.6); far = minus(solid, slot(), cyl(HS, (30, HS[1], HS[2]), 7.0))
    win = prism(outer(rect(-11.6, -16.6, 11.6, 16.6), 2.4), 12.6, 40, 'y'); deep = prism(rect(-6.4, -16.6, 6.4, 16.6), 5, 40, 'y'); near = minus(far, win, deep)
    joint = [prism(rect(-40, -20, 40, 40), e * 5.6 - .16, e * 5.6 + .16) for e in both]  # yarıların birleşme çizgisi
    bolts = [(24.2, -8.2), (-24.6, -7.6), (-25.0, 12.6)]; well = [cyl((e * 13.2, b, a), (e * 30, b, a), 4.4) for a, b in bolts for e in both]; rim = [minus(cyl((e * 15.9, -1.0, a), (e * 30, -1.0, a), r - 2.0), cyl((e * 10, -1.0, a), (e * 40, -1.0, a), r - 5.0)) for e in both for a, r in PZ]
    mill(p, minus(near, *well, *rim, c=.4), 'brake', .5, far=far, err=(.17, .5, 1.0, 2.6), nw=.36, mid=minus(near, *well))
    for a, b in bolts:
        screw(p, (13.2, b, a), X, 4, h=2.2, far=.4, seg=13); p.add(facing((-13.6, b, a), -X, 3.6, 8), 'dark', L01)
    for e in both:
        for a, r in PZ:
            c, w = (e * 15.9, -1.0, a), (e, 0, 0); q0, q1 = r - 4.8, r - 2.2
            p.add(lathe([(q1, -.3), (q1, .8), (q1 - .5, 1.2), (q0 + .3, 1.2), (q0, -.3)], c, w, 18 if e > 0 else 10, 40), 'brakeC', L0); p.add(flat_ring(c, w, q0, q1, 12, 1.1), 'brakeC', L1)
            if e > 0: p.add(flat_ring(c, w, q0 - .5, q1 + .3, 10, 1.5), 'brakeC', L23)
    for e in both: fin_pad(p, e)
    p.add(rod((-12.4, 17.4, 0), (12.4, 17.4, 0), 1.6, seg=8, caps=False), 'steel', L01)
    v = M.unit((-3.4, 11, 0)); text(p, 'yatik', 'SAYNT', 5.4, (12.6, 14.2, 3.0), (0, 0, -1), v, 'brakeC', on=solid, far=True, lift=.24)
    turned(p, [(2.6, -2), (2.6, 2.6), (3.2, 3.2), (3.2, 6.4), (2.0, 7.0), (0, 7.0)], (9.8, 17.4, -24.6), (.55, .84, -.2), 'rubber', 10, [(3, -2), (3, 6.6), (0, 7)])  # hava alma ucunun başlığı
    banjo(p, HS); foot_bolts(p); return p


PARTS = {'saynt.body': saynt_body, 'saynt.blade': saynt_blade, 'saynt.cal': saynt_cal, **prints('saynt', saynt_print)}
META = {'saynt': meta((PS[0], 0, PS[1]), (-80.9, -.4, 27.6), banjo_end(HS))}
