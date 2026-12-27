"""Dört pistonlu yarış frenleri: Faith V4 (bloktan frezelenmiş: sırtta oluklar, kapakta kanallar, iki yanda vidalı piston kapakları ve ortalarında parlak pistonlar) ve Cora (yuvarlak hatlı, dövme, iki renkli İtalyan freni).
Kol ve kaliper çerçeveleri fren_ortak.py'de. brakeC: V4'te kapaklar, ayar tekeri ve hazne kapağı; Cora'da hazne kapağı ve kaliperin dış yarısı."""
from parts.fren_ortak import *

LIBS = ('jf/freze.py', 'parts/fren_ortak.py')
PV, HV = (9.0, 43.0), (10.6, 16.0, 25.0)
PC, HC = (9.0, 42.4), (10.2, 15.4, 24.8)
both = (1, -1)


# ---------------------------------------------------------------- V4: kol
def v4_lid(d=0): return fil([(-3 + d * -1, 18.6 + d, 3), (-3 - d, 37.0 - d, 3), (-50 + d, 37.0 - d, 3), (-50 + d, 18.6 + d, 3)])


def v4_body():
    """Köşeli hazne, altında halkalı silindir; menteşeli kelepçe; kapakta üç frezelenmiş kanal ve dört vida."""
    p = M.Part('v4.body'); p.opt = {'scale': 1.15}; x, z = PV; front = clamp1(p, w=6.4)
    tank = prism(v4_lid(-.4), 1, 12.2, 'y', c=1.1); tube = cyl((9, -2.4, 28.0), (-60, -2.4, 28.0), 8.4, c=1.0)
    ear = prism(inner(many(disc(x, z, 7.0), hull(disc(x, z, 6.2), rect(-10, 24, 9, 32))), 6), -9.4, 7.6, 'y', c=1.0)
    neck = prism(fil([(6, -11.5, 3), (14, -9.8, 5), (24, -10.2), (24, 7.0), (14, 8.6, 5), (6, 12.0, 3)]), -6.4, 6.4, c=.9)
    far = minus(add(add(tank, tube, ear, k=.8), neck, front, k=1.2), bore(), prism(fil([(-18, 34.6, 2), (24, 34.6), (24, 60), (-18, 60)]), -5.9, 4.7, 'y'))
    rings = [minus(cyl((a - .55, -2.4, 28), (a + .55, -2.4, 28), 12), cyl((a - 3, -2.4, 28), (a + 3, -2.4, 28), 7.4)) for a in (-52.6, -55.4, -58.2)]
    grooves = [box((-26.5, y, 37.6), (19, .45, 1.2)) for y in (4.6, 7.2)]
    near = minus(far, *rings, *grooves, cyl((x, -20, z), (x, 20, z), 3.0), c=.2)
    mill(p, near, 'brake', .42, far=far, err=(.13, .42, .85, 2.8), hide=tube_in(BORE), mid=minus(far, cyl((x, -20, z), (x, 20, z), 3.0)))
    lid = prism(v4_lid(.5), 12.7, 15.6, 'y', c=.7); cut = [prism(hull(disc(a, 22.6, 1.0), disc(a + 5.4, 33.0, 1.0)), 14.6, 20, 'y') for a in (-19.5, -14.6, -9.7)]
    mill(p, minus(lid, *cut, c=.25), 'brakeC', .42, far=lid, err=(.1, .4, .9, 3), mid=lid)
    p.add(facing((-26.5, 12.45, 27.8), Y, 6, 6), 'dark', L0)
    for a, b in ((-5.8, 21.4), (-5.8, 34.2), (-47.2, 21.4), (-47.2, 34.2)): turned(p, [(2.0, -1.2), (2.0, .5), (1.6, .9), (0, .9)], (a, 15.4, b), Y, 'alloy', 10, [(2.0, -1), (2.0, .9), (0, .9)], far=[(2.3, -.5), (2.3, 1.2), (0, 1.2)]); p.add(star((a, 15.4, b), Y, 1.05, .98), 'dark', L0)
    turned(p, [(6.4, -3), (6.4, -.4), (5.2, .4), (5.6, 1.3), (3.8, 2.2), (1.9, 2.8)], (9.0, -2.4, 28.0), X, 'rubber', 14, [(6.4, -3), (5.6, 1.3), (1.9, 2.8)])
    pivot(p, PV, 7.7, -9.4, r=4.2, ring='brakeC')
    hose_end(p, (-60.0, -2.4, 28.0), (-1, 0, 0), 5.2); return p


def v4_print(p, flip): text(p, 'kalin', 'FAITH', 5.6, (-33.6, 15.7, 27.8), (1, 0, 0), (0, 0, -1), far=True, flip=flip, lift=.1)


def blade(p, piv, path, plan, front, holes, cut=(), knob=None, w=.45):
    x, z = piv; body = meet(prism(plan, -9, 9, 'y'), prism(front, 20, 80, 'z'), c=1.3); base = minus(body, *cut, c=.3) if cut else body
    mill(p, minus(base, *holes, cyl((x, -20, z), (x, 20, z), 2.9), c=.35), 'lever', w, far=body, err=(.11, .32, .85, 2.2), mid=minus(base, *holes))
    n = M.unit((-.42, 0, 1)); a = np.array([18.0, -.7, 50.4]); p.add(rod(a - n * 2, a + n * 1.2, 3.2, seg=10, c=.2), 'alloy', L0); dial(p, a + n * .8, n, knob or 5.6, 4.8, 12, far=True); p.add(star(a + n * 5.6, n, 2.2, .06), 'dark', L0)
    p.add(rod((-6.0, -.7, 40.4), (-3, -1.8, 30.0), 1.9, seg=8, c=.2), 'alloy', L01); return p


def v4_blade():
    """Düz yüzlü frezelenmiş ağız: önünde büyükten küçüğe dört delik, üstünde boydan boya hafifletme cebi."""
    p = M.Part('v4.blade'); p.opt = {'scale': 1.15}; x, z = PV
    path = [(x, z), (18, 47.0), (29, 52.2), (40, 56.4), (51, 58.6), (61, 59.0), (70, 58.2), (77, 58.4), (83, 62.0)]
    plan = ribbon(path, [(0, 11.8), (.14, 11.4), (.32, 9.4), (.52, 7.6), (.74, 6.6), (.93, 6.8), (1, 7.0)], [disc(x, z, 6.2), hull(disc(x, z, 5.2), disc(-6, 40.8, 3.4)), disc(82.8, 61.8, 3.9)], 5, 1.6)
    front = fil([(-24, -5.2), (10, -5.4, 20), (30, -5.8, 30), (47, -7.8, 24), (90, -7.8, 6), (90, 7.0, 6), (47, 6.8, 24), (30, 4.2, 30), (10, 3.9, 20), (-24, 3.9)])
    holes = [cyl((a, -.45, 40), (a, -.45, 80), r) for a, r in ((44.5, 2.9), (52.6, 2.9), (60.2, 2.6), (67.2, 2.3))]
    pocket = [prism(ribbon([(17.5, 47.0), (27, 51.6), (36.5, 55.3)], [(0, 5.0), (.6, 4.2), (1, 2.4)], tip=1.1), *t, 'y') for t in ((1.4, 9), (-12, -2.9))]
    return blade(p, PV, path, plan, front, holes, pocket)


# ---------------------------------------------------------------- V4: kaliper
def v4_cal():
    """Bloktan frezelenmiş dört pistonlu kaliper: köprüde enine oluklar, her yanda iki vidalı kapak (anahtar delikli) ve ortalarında parlak piston, pencerede balatalar ve pimi."""
    p = M.Part('v4.cal'); p.opt = {'scale': 1.15, 'ao_floor': {'alloy': .75}}; PZ = (13.3, -13.3); R = 12.2
    side = fil([(-27, -14.0, 3), (27, -14.0, 3), (31.0, -8, 4), (31.0, 11.0, 5), (25.0, 20.6, 4), (-25.0, 20.6, 4), (-31.0, 11.0, 5), (-31.0, -8, 4)])
    sect = twin(fil([(-1, -15), (11.4, -15, 1), (14.6, -11.6, 1), (14.6, 10.6, 1.4), (10.4, 20.8, 1), (-1, 20.8)])); core = meet(prism(side, -18, 18), prism(sect, -40, 40, 'z'), c=.9)
    seat = cyl((3, HV[1], HV[2]), HV, 6.6, c=.7); solid = add(core, foot(r=6.2), gusset(), seat, k=.9); far = minus(solid, slot(), cyl(HV, (30, HV[1], HV[2]), 7.0))
    win = prism(outer(rect(-9.6, -17.6, 9.6, 17.6), 2.0), 11.0, 40, 'y'); deep = prism(rect(-6.2, -17.6, 6.2, 17.6), 4, 40, 'y')
    ribs = [box((0, 21.4, e * (20.4 + 2.5 * k)), (30, 1.7, .65)) for e in both for k in range(4)]
    well = [cyl((e * 13.9, -1.0, a), (e * 30, -1.0, a), R) for e in both for a in PZ]
    mill(p, minus(minus(far, win, deep), *ribs, *well, c=.25), 'brake', .45, far=far, err=(.15, .48, 1.0, 2.6), mid=minus(far, win, *well))
    for e in both:
        for a in PZ:
            c, w = (e * 13.9, -1.0, a), (e, 0, 0); near = e > 0
            p.add(lathe([(R - .5, -.2), (R - .5, 2.4), (R - 1.2, 3.1), (7.6, 3.1), (7.0, 2.6), (7.0, .8)], c, w, 26 if near else 16, 32), 'brakeC', L0); p.add(lathe([(R - .5, -.2), (R - .8, 3.0), (7.2, 3.0), (7.0, 1.0)], c, w, 14 if near else 9, 40), 'brakeC', L1)
            p.add(lathe([(7.0, .9), (6.3, 1.0), (6.1, 2.2), (5.4, 2.7), (2.4, 2.7), (2.2, 1.5), (0, 1.5)], c, w, 20 if near else 12, 30), 'alloy', L0); p.add(facing(c, w, 7.1, 10, 1.6), 'alloy', L1)
            for k in range(6 if near else 0): q = k * np.pi / 3 + .3; p.add(facing(np.add(c, (0, 9.3 * np.sin(q), 9.3 * np.cos(q))), w, .95, 7, 3.16), 'dark', L0)
            if near: p.add(facing(c, w, R - .4, 10, 3.2), 'brakeC', L23); p.add(facing(c, w, 6.8, 8, 3.7), 'alloy', L2)
    pads(p, ((-15.6, -.6), (.6, 15.6)), y0=4.6, y1=22.4, x=(3.6, 5.6)); p.add(tab(rect(-15.4, 5, 15.4, 21.6), 3.6, 5.6), 'steel', L1); p.add(tab(rect(-15.4, 5, 15.4, 21.6), -5.6, -3.6), 'steel', L1)
    p.add(rod((-12.4, 17.0, 0), (12.8, 17.0, 0), 1.5, seg=10, caps=False), 'alloy', L01); screw(p, (12.2, 17.0, 0), X, 3, h=1.8, far=None, seg=10)
    text(p, 'koseli', 'V4', 5.6, (13.0, 15.0, 13.4), (0, 0, -1), M.unit((-4.2, 10.2, 0)), 'brakeL', on=solid, far=True, lift=.2)
    turned(p, [(2.6, -2), (2.6, 2.4), (3.2, 3.0), (3.2, 5.8), (2.0, 6.4), (0, 6.4)], (0, 20.0, -28.6), (0, .82, -.57), 'rubber', 10, [(3, -2), (3, 6), (0, 6.4)]); banjo(p, HV); foot_bolts(p); return p


# ---------------------------------------------------------------- Cora: kol
def cora_dome(): return dome(fil([(1, 19.4, 8), (1, 35.6, 8), (-26, 37.4, 20), (-44, 33.6, 8), (-44, 21.4, 8), (-26, 17.8, 20)]), 9.6, 15.2, 1.0, 'y', q=2.2)


def cora_body():
    """Dövme gövde: silindirle hazne tek damla biçiminde birleşir, üstünde renkli bombeli kapak; iki vidalı ince kelepçe."""
    p = M.Part('cora.body'); p.opt = {'scale': .5}; x, z = PC; front = clamp2(p, w=5.6)
    drop = loft([(10, -.6, 28.0), (-16, 1.4, 27.8), (-44, 1.0, 27.4), (-63, -.6, 27.2)], [(0, 17.0), (.3, 19.6), (.62, 18.4), (.88, 13.4), (1, 10.6)], [(0, 17.2), (.3, 20.4), (.62, 18.0), (.88, 13.0), (1, 10.6)], e=2.3)
    ear = prism(inner(many(disc(x, z, 6.6), hull(disc(x, z, 6.0), disc(-4, 30, 6))), 6), -8.8, 7.2, 'y', q=1.6); neck = prism(fil([(6, -12.5, 4), (15, -9.0, 6), (24, -8.4), (24, 8.6), (15, 8.8, 6), (6, 12.5, 4)]), -5.6, 5.6, q=1.8)
    far = minus(add(add(drop, ear, k=3.0), neck, front, k=2.0), bore(), prism(fil([(-14, 33.6, 3), (24, 33.6), (24, 60), (-14, 60)]), -5.8, 4.6, 'y')); near = minus(far, cyl((x, -20, z), (x, 20, z), 3.0), cyl((8.6, -.6, 28), (30, -.6, 28), 6.2), c=.5)
    mill(p, near, 'brake', .5, far=far, err=(.18, .45, .85, 2.8), nw=.42, hide=tube_in(BORE), mid=far); mill(p, cora_dome(), 'brakeC', .5, err=(.13, .35, .9, 3), nw=.36)
    for a in (-3.4, -40.0): turned(p, [(2.5, -1.4), (2.5, .3), (2.1, .6), (0, .6)], (a, 14.3, 27.5), Y, 'alloy', 12, [(2.5, -1), (2.5, .6), (0, .6)], far=[(2.8, -.5), (2.8, 1.0), (0, 1.0)]); p.add(star((a, 14.3, 27.5), Y, 1.3, .7), 'dark', L0)
    turned(p, [(6.0, -3), (6.0, -.6), (4.6, .2), (5.2, 1.1), (3.6, 2.0), (1.8, 2.8)], (8.8, -.6, 28.0), X, 'rubber', 14, [(6.0, -3), (5.2, 1.1), (1.8, 2.8)])
    pivot(p, PC, 7.3, -8.8, r=4.0, ring='brakeC'); hose_end(p, (-62.4, -.6, 27.2), (-1, 0, 0), 5.0); return p


def cora_print(p, flip): text(p, 'yatik', 'CORA', 6.6, (-21.6, 17, 27.5), (1, 0, 0), (0, 0, -1), on=cora_dome(), far=True, flip=flip, step=5, lift=.14)


def cora_blade():
    """İnce uzun, sırtı bombeli ağız; ucu geriye kıvrık, ortasında tek uzun yarık."""
    p = M.Part('cora.blade'); p.opt = {'scale': .5}; x, z = PC
    path = [(x, z), (18, 46.2), (29, 51.6), (40, 56.2), (51, 59.0), (62, 59.8), (72, 58.8), (80, 59.2), (87, 63.4)]
    plan = ribbon(path, [(0, 11.4), (.14, 10.8), (.32, 8.6), (.52, 6.8), (.74, 5.8), (.93, 6.2), (1, 6.6)], [disc(x, z, 6.0), hull(disc(x, z, 5.0), disc(-6, 40.2, 3.2)), disc(86.8, 63.2, 3.8)], 6, 1.8)
    front = fil([(-24, -4.8), (10, -5.0, 20), (30, -5.0, 40), (50, -6.8, 40), (94, -6.6, 6.4), (94, 5.8, 6.4), (50, 5.6, 40), (30, 3.6, 40), (10, 3.5, 20), (-24, 3.5)])
    slit = [meet(prism(ribbon([(24, 49.4), (34, 54.0), (45, 57.6)], [(0, 40), (1, 40)]), -20, 20, 'y'), prism(hull(disc(25, -.7, 1.7), disc(44, -.7, 1.7)), 20, 90, 'z'))]
    return blade(p, PC, path, plan, front, slit, (), 5.2)


def cora_cal():
    """İki yarılı dövme kaliper: dış yarısı renkli, iç yarısı gövde renginde; piston kubbeleri bir sekiz çizer, dört cıvata birleştirir."""
    p = M.Part('cora.cal'); p.opt = {'scale': .5, 'ao_floor': {'alloy': .75}}; PZ = ((13.0, 11.8), (-13.0, 11.8))
    side = fil([(-22, -14.2, 7), (22, -14.2, 7), (30.4, -5, 10), (30.4, 8.0, 9), (22, 20.4, 9), (0, 17.6, 14), (-22, 20.4, 9), (-30.4, 8.0, 9), (-30.4, -5, 10)])
    sect = twin(Polygon([(-1, -15), (11.2, -15), (13.8, -10), (13.8, 7.0), (10.4, 18.0), (8.0, 22), (-1, 22)])); core = meet(prism(side, -18, 18), prism(sect, -40, 40, 'z'), q=3.0)
    boss = [cyl((e * 5, -1.0, a), (e * 16.6, -1.0, a), r, q=2.8) for e in both for a, r in PZ]; seat = cyl((3, HC[1], HC[2]), HC, 6.4, c=.7)
    solid = add(add(core, *boss, k=4.0), foot(r=6.2), gusset(), seat, k=2.0); far = minus(solid, slot(), cyl(HC, (30, HC[1], HC[2]), 7.0)); win = prism(outer(rect(-9.8, -16.0, 9.8, 16.0), 4), 11.6, 40, 'y'); deep = prism(rect(-6.2, -16.0, 6.2, 16.0), 4, 40, 'y')
    bolts = [(24.6, -8.6), (-24.6, -8.6), (24.0, 11.4), (-24.0, 11.4)]; well = [cyl((e * 12.2, b, a), (e * 30, b, a), 4.3) for a, b in bolts for e in both]; dish = [cyl((e * 15.6, -1.0, a), (e * 30, -1.0, a), r - 4.4, q=.8) for e in both for a, r in PZ]
    near = minus(minus(far, win, deep), *well, *dish, c=.45); mid = minus(far, win, *well); half = lambda s, e: meet(s, box((e * 20.6, 0, 0), (20.6 - .1, 60, 60)), c=.3)
    for e, mat in ((1, 'brakeC'), (-1, 'brake')): mill(p, half(near, e), mat, .5, far=half(far, e), err=(.17, .5, 1.0, 2.6), nw=.36, mid=half(mid, e))
    for a, b in bolts: screw(p, (12.2, b, a), X, 4, h=2.4, far=.4, seg=13); p.add(facing((-12.6, b, a), -X, 3.6, 8), 'dark', L01)
    for e in both:
        for a, r in PZ: c = (e * 15.6, -1.0, a); p.add(lathe([(r - 4.5, .1), (r - 5.4, .5), (3.2, .5), (3.0, -.2), (0, -.2)], c, (e, 0, 0), 20 if e > 0 else 12, 30), 'alloy', L0); p.add(facing(c, (e, 0, 0), r - 4.5, 10, .4), 'alloy', L1); p.add(facing(c, (e, 0, 0), r - 4.6, 8, 1.3), 'alloy', L2) if e > 0 else None
    pads(p, ((-14.4, -.6), (.6, 14.4)), y0=4.6, y1=20.6, x=(3.6, 5.6)); [p.add(tab(rect(-14.2, 5, 14.2, 20), *sorted((e * 3.6, e * 5.6))), 'steel', L1) for e in both]
    p.add(rod((-11.8, 15.4, 0), (11.8, 15.4, 0), 1.6, seg=10, caps=False), 'alloy', L01)
    text(p, 'yatik', 'CORA 4', 4.6, (12.0, 13.4, 0), (0, 0, -1), M.unit((-3.4, 11, 0)), 'brakeL', on=solid, far=True, lift=.22)
    turned(p, [(2.6, -2), (2.6, 2.4), (3.2, 3.0), (3.2, 5.8), (2.0, 6.4), (0, 6.4)], (0, 17.6, -25.4), (0, .84, -.5), 'rubber', 10, [(3, -2), (3, 6), (0, 6.4)]); banjo(p, HC); foot_bolts(p); return p


PARTS = {'v4.body': v4_body, 'v4.blade': v4_blade, 'v4.cal': v4_cal, **prints('v4', v4_print), 'cora.body': cora_body, 'cora.blade': cora_blade, 'cora.cal': cora_cal, **prints('cora', cora_print)}
META = {'v4': meta((PV[0], 0, PV[1]), (-74.5, -2.4, 28.0), banjo_end(HV)), 'cora': meta((PC[0], 0, PC[1]), (-76.9, -.6, 27.2), banjo_end(HC))}
