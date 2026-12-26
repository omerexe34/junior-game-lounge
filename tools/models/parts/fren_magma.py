"""Magma frenleri: M7 Pro (Raceline aynı kalıbın bütün sarısıdır), M5 (gövdesi M7'ninki; kolu ve kaliperi kendisinin), Gustaf Pro. Kol ve kaliper çerçeveleri fren_ortak.py'de."""
from parts.fren_ortak import *

LIBS = ('jf/freze.py', 'parts/fren_ortak.py')
P7, H7 = (4.0, 41.0), (9.0, 16.4, 23.6)  # M7: kolun mafsalı (x, z), kaliperde hortum başlığının oturduğu yer


def m7_shell():
    """M7 ana silindirinin dış biçimi: tek parça kompozit kabuk; mafsal kulağı ile gövde aynı düz üst yüzde birleşir, içeriye doğru incelir."""
    x, z = P7; path = [(10, .4, 31.0), (-8, .4, 30.4), (-26, .4, 29.6), (-46, .4, 28.8), (-62, .4, 28.4), (-71.5, .4, 28.3)]
    shell = loft(path, [(0, 15), (.16, 22), (.38, 22), (.66, 17.6), (.86, 13.8), (1, 10.6)], [(0, 17), (.2, 21), (.5, 20.4), (.76, 16), (.9, 12.8), (1, 10.6)], e=[(0, 3.4), (.7, 3), (.9, 2.3), (1, 2)])
    ear = prism(inner(many(disc(x, z, 6.7), hull(disc(x, z, 6.0), rect(-15, 25, 5, 33))), 7), -14, 14, 'y')
    side = fil([(14, -7.8, 2), (14, 7.6, 2), (3, 8.2, 20), (-16, 9.6, 50), (-46, 7.9, 60), (-73, 4.6), (-73, -4.4), (-46, -6.9, 60), (-14, -8.6, 50), (2, -7.8, 20)])
    return meet(add(shell, ear, k=1.0), prism(side, 0, 70, 'z'), c=1.1)


def m7_body():
    """M7 ana silindiri: gidona paralel kompozit gövde, iki vidalı ayrı kelepçe, içeride hortum somunu, üstünde renkli dolum vidası."""
    p = M.Part('m7.body'); p.opt = {'scale': .5}; x, z = P7; front = clamp2(p)
    neck = prism(fil([(6, -12.5, 3), (14, -8.6, 5), (24, -7.4), (24, 7.4), (14, 8.6, 5), (6, 12.5, 3)]), -5.6, 6.6, c=.9)
    body = add(add(m7_shell(), neck, k=1.6), front, k=1.0); gap = prism(fil([(-8.5, 33.0, 3), (20, 33.0), (20, 60), (-8.5, 60)]), -5.0, 5.0, 'y')
    far = minus(body, bore(), gap); mouth = cyl((5, .4, 30.0), (30, .4, 30.0), 5.4); line = prism(ribbon([(-6, 21.4), (-24, 20.2), (-46, 21.6), (-62, 23.4)], [(0, .9), (1, .7)], tip=.1), 5, 20, 'y')
    fine = minus(minus(far, mouth, cyl((x, -20, z), (x, 20, z), 3.0), c=.5), cyl((-54, 5.9, 28.6), (-54.9, 20, 28.6), 4.9))
    mill(p, fine, 'brake', .45, far=far, err=(.11, .45, .85, 2.8), nw=.4, hide=tube_in(BORE), mid=minus(far, mouth))
    turned(p, [(5.2, -3), (5.2, -.6), (4.0, .2), (4.7, 1.1), (3.4, 2.0), (1.8, 2.8)], (6.6, .4, 30.0), X, 'rubber', 14, [(5.2, -3), (4.7, 1.1), (1.8, 2.8)])  # piston ağzının körüğü
    pivot(p, P7, 8.15, -7.8, r=3.7, ring='ano'); a = np.array([-54.2, 5.9, 28.6]); u = M.unit((-.045, 1, 0))
    turned(p, [(4.6, -.3), (4.6, 1.5), (4.1, 2.0), (3.0, 2.0), (2.7, 1.5), (0, 1.5)], a, u, 'brakeC', 20, [(4.6, -.3), (4.3, 2.0), (0, 2.0)], far=[(4.8, 0), (4.8, 2.4), (0, 2.4)]); p.add(star(a, u, 2.5, 1.6), 'dark', L0); p.add(facing(a, u, 2.2, 6, 2.1), 'dark', L1)
    hose_end(p, (-71.3, .4, 28.3), (-1, 0, 0), 4.9); return p


def m7_print(p, flip):
    f = m7_shell(); text(p, 'genis', 'MAGMA', 4.7, (-25, 9, 29.6), (1, 0, 0), (0, 0, -1), on=f, far=True, flip=flip)


def m7r_print(p, flip):
    f = m7_shell(); text(p, 'yatik', 'RACELINE', 5.0, (-26.5, 9, 28.6), (1, 0, 0), (0, 0, -1), on=f, far=True, flip=flip, step=6)


def m7_blade():
    """Tek parmaklık kısa kol: dövme gövde, üstte ve altta boşaltılmış cep, ucu ileri kıvrık; önünde elle dönen renkli erişim tekeri."""
    p = M.Part('m7.blade'); p.opt = {'scale': .5}; x, z = P7
    path = [(x, z), (14, 44), (26, 49.4), (38, 54.2), (50, 57.0), (60, 57.0), (69, 55.6), (77, 56.2), (83.5, 60.6)]
    plan = ribbon(path, [(0, 11), (.12, 10.6), (.3, 9.4), (.5, 7.4), (.72, 6.4), (.93, 6.8), (1, 6.6)], [disc(x, z, 6.0), hull(disc(x, z, 5.0), disc(1.6, 32.2, 2.8)), disc(83.2, 60.4, 3.4)], 6, 1.6)
    front = fil([(-8, -4.7), (8, -4.7, 20), (32, -4.6, 40), (54, -6.4, 40), (92, -6.1, 5.8), (92, 6.1, 5.8), (54, 6.4, 40), (32, 4.6, 40), (8, 4.7, 20), (-8, 4.7)])
    body = meet(prism(plan, -9, 9, 'y'), prism(front, 20, 80, 'z'), c=1.2)
    pocket = ribbon([(17, 45.6), (28, 50.3), (39, 54.4), (48, 56.6)], [(0, 4.4), (.5, 4.4), (1, 2.4)], tip=1)
    cuts = [prism(pocket, e * 2.6, e * 9, 'y') for e in (1, -1)]
    mill(p, minus(minus(body, *cuts, c=.5), cyl((x, -20, z), (x, 20, z), 2.9)), 'lever', .45, far=body, err=(.08, .32, .85, 2.2), mid=minus(body, *cuts))
    n = M.unit((-.38, 0, 1)); a = np.array([13.4, 0, 47.4]); p.add(rod(a - n * 2, a + n * 1.4, 2.8, seg=10, c=.2), 'alloy', L0); dial(p, a + n * .9, n, 4.6, 3.9, 11, far=True); p.add(star(a + n * 4.8, n, 2.0, .06), 'dark', L0)
    p.add(rod((2.0, .4, 30.2), (-3, .4, 30.0), 1.8, seg=8, c=.2), 'alloy', L01); return p


def m5_blade():
    """M5 kolu: iki parmaklık uzun, düz ağız; yan yüzünde tek uzun oluk, erişim ayarı küçük bir vidadır (teker yoktur)."""
    p = M.Part('m5.blade'); p.opt = {'scale': .5}; x, z = P7
    path = [(x, z), (15, 44.5), (28, 50.4), (42, 55.6), (56, 58.2), (70, 58.6), (82, 57.4), (91, 57.6), (98, 62.0)]
    plan = ribbon(path, [(0, 11), (.12, 10.6), (.3, 9.0), (.5, 7.2), (.72, 6.2), (.94, 6.6), (1, 6.8)], [disc(x, z, 6.0), hull(disc(x, z, 5.0), disc(1.6, 32.2, 2.8)), disc(97.8, 61.8, 3.5)], 6, 1.6)
    front = fil([(-8, -4.7), (8, -4.7, 20), (34, -4.9, 40), (60, -6.9, 40), (106, -6.7, 6.4), (106, 6.7, 6.4), (60, 6.9, 40), (34, 4.9, 40), (8, 4.7, 20), (-8, 4.7)])
    body = meet(prism(plan, -9, 9, 'y'), prism(front, 20, 80, 'z'), c=1.2); groove = loft([(24, 0, 53.6), (40, 0, 60.4), (56, 0, 63.2), (70, 0, 63.4), (82, 0, 62.2)], [(0, 5.4), (1, 5.4)], [(0, 3.4), (.4, 4.6), (1, 3.6)], e=3)
    mill(p, minus(minus(body, groove, c=.4), cyl((x, -20, z), (x, 20, z), 2.9)), 'lever', .45, far=body, err=(.08, .32, .85, 2.2), mid=body)
    n = M.unit((-.38, 0, 1)); screw(p, np.array([13.4, 0, 47.6]) + n * .6, n, 3, h=1.6, far=None, seg=12)
    p.add(rod((2.0, .4, 30.2), (-3, .4, 30.0), 1.8, seg=8, c=.2), 'alloy', L01); return p


def small_cal(p, m5=False):
    """M7 ve M5 kaliperinin ortak gövdesi: tek parça dövme, diskin üstünden kemerler, iki yanda ikişer piston yuvası. m5: yan delikleri ve halkaları olmayan sade biçim, iki yerine tek çift balata."""
    pz, py = 12.7, -1.2; both = (1, -1)
    side = Polygon(np.vstack([arc(116.8, -21.5, 21.5, AXLE), np.array(fil([(21.5, 20.6), (25.5, 18.4, 4), (30.2, 8.5, 5), (30.2, -3.5, 7), (23.5, -14.0, 5), (-23.5, -14.0, 5), (-30.2, -3.5, 7), (-30.2, 8.5, 5), (-25.5, 18.4, 4), (-21.5, 20.6)]).exterior.coords)[:-1]])).convex_hull
    sect = twin(Polygon([(-1, -15), (13.2, -15), (14.6, -12.4), (14.6, 9.8), (8.9, 19.8), (7.4, 23.4), (-1, 23.4)]))
    core = meet(prism(side, -16, 16), prism(sect, -40, 40, 'z'), q=1.3)
    boss = [cyl((e * 6, py, s * pz), (e * 16.7, py, s * pz), 12.6, c=1.6 if m5 else .9) for e in both for s in both]
    seat = cyl((3, 16.4, 23.6), (9.0, 16.4, 23.6), 6.3, c=.6); port = cyl((3, 16.0, -23.4), (11.6, 16.0, -23.4), 4.4, c=.6)
    solid = add(add(core, *boss, k=1.2), foot(), gusset(), seat, port, k=1.4)
    far = minus(solid, slot(), cyl((9.0, 16.4, 23.6), (30, 16.4, 23.6), 6.9))
    if m5:
        near = minus(far, prism(outer(rect(-8.0, -17.5, 8.0, 17.5), 2.6), 8.4, 40, 'y')); cap = [cyl((e * 15.9, py, s * pz), (e * 24, py, s * pz), 9.6) for e in both for s in both]; web = prism(fil([(-3.2, 4, 1), (3.2, 4, 1), (1.6, 13.4, 1), (-1.6, 13.4, 1)]), 13.4, 24)
        mill(p, minus(near, *cap, web, c=.45), 'brake', .5, far=far, err=(.17, .5, 1.0, 2.6), nw=.34, mid=minus(near, *cap))
        for e in both:
            for s in both: p.add(lathe([(8.4, -.4), (8.4, .3), (7.9, .7), (3.4, .7), (3.0, .2), (0, .2)], (e * 15.9, py, s * pz), (e, 0, 0), 18 if e > 0 else 10, 30), 'ano', L0); p.add(lathe([(8.4, -.4), (8.2, .7), (0, .7)], (e * 15.9, py, s * pz), (e, 0, 0), 9, 50), 'ano', L1)
        pads(p, [(-17.0, 17.0)], y1=20.2, top=.8); text(p, 'genis', 'M5', 4.0, (16.7, py, pz), (0, 0, -1), Y, lift=.1); text(p, 'genis', 'M5', 4.0, (16.7, py, -pz), (0, 0, -1), Y, lift=.1)
    else:
        win = [prism(outer(rect(-8.0, s * 11.3 - 8.0, 8.0, s * 11.3 + 8.0), 2.2), 8.4, 40, 'y') for s in both]
        eye = [prism(outer(Polygon([(s * 28.2, 10.2), (s * 23.4, 11.8), (s * 25.8, 5.6), (s * 28.4, 4.2)]), .9), -30, 30) for s in both]
        low = [prism(outer(Polygon([(-5.0, -17), (5.0, -17), (0, -8.8)]), .8), e * 11.4, e * 24) for e in both]
        dish = [cyl((e * 15.4, py, s * pz), (e * 24, py, s * pz), 8.6) for e in both for s in both]; ribs = [box((e * 9.2, -3.2, s * 32.5), (2.7, 5.6, 5.0), 1.2) for e in both for s in both]; near = minus(far, *win)
        mill(p, minus(near, *eye, *low, *dish, *ribs, c=.45), 'brake', .5, far=far, err=(.17, .5, 1.0, 2.6), nw=.34, mid=minus(near, *dish))
        for e in both:
            for s in both: ring(p, (e * 16.7, py, s * pz), e, near=e > 0, seg=24); p.add(lathe([(5.6, 0), (5.2, .6), (0, .6)], (e * 15.4, py, s * pz), (e, 0, 0), 14 if e > 0 else 8, 30), 'brake', L0)
        pads(p, [(-18.6, -4.0), (4.0, 18.6)], y1=20.2)
        for s in both: p.add(rod((-8.4, 16.9, s * 11.3), (8.4, 16.9, s * 11.3), 1.3, seg=6, caps=False), 'alloy', L01)
    screw(p, (11.4, 16.0, -23.4), X, 3, h=1.5, far=None, seg=12); v = M.unit((-5.7, 10, 0)); u = np.array([0, 0, -1.])
    text(p, 'genis', 'MAGMA', 4.4, (12.0, 15.4, 0), u, v, on=solid, far=True, arc=110, lift=.24)
    banjo(p, H7); foot_bolts(p); return p


def m7_cal(): p = M.Part('m7.cal'); p.opt = {'scale': .5}; return small_cal(p)
def m5_cal(): p = M.Part('m5.cal'); p.opt = {'scale': .5}; return small_cal(p, True)


# ---------------------------------------------------------------- Gustaf Pro
HG = (9.6, 22.4, 25.4)  # hortum başlığının oturduğu yer


def gustaf_shell():
    """Gustaf ana silindiri: uzun, köşeli, dayanıklı gövde; hazne kapağı üstte ayrı bir plakadır."""
    x, z = P7; top = fil([(13, 21.4, 3), (13, 37.5, 4), (3, 41.6, 6), (-30, 41.2, 10), (-66, 36.8, 5), (-72, 32.4, 3), (-72, 24.4, 3), (-64, 20.8, 6), (-20, 18.6, 10)])
    side = fil([(14, -9.6, 3), (14, 9.4, 3), (-58, 9.4, 8), (-73, 5.4, 2), (-73, -5.0, 2), (-58, -9.0, 8), (-8, -10.4, 20)])
    ear = prism(inner(many(disc(x, z, 7.6), hull(disc(x, z, 7), rect(-15, 25, 6, 33))), 7), -10.4, 9.4, 'y')
    return add(meet(prism(top, -14, 14, 'y'), prism(side, 0, 70, 'z'), c=1.7), ear, k=1.0)


def gustaf_body():
    p = M.Part('gustaf.body'); p.opt = {'scale': .5}; x, z = P7; front = clamp2(p, w=7.4, ro=15.0, lug=16.4, r=5.2, d=5, h=3.0)
    neck = prism(fil([(6, -13.5, 3), (14, -10.2, 5), (24, -9), (24, 9), (14, 10.2, 5), (6, 13.5, 3)]), -7.4, 7.4, c=.9)
    lid = prism(fil([(0.5, 23.4, 3), (0.5, 37.4, 4), (-30, 37.8, 8), (-54, 35.4, 4), (-58, 30, 5), (-54, 24.4, 4), (-24, 22.0, 10)]), 8.6, 12.0, 'y', c=1.0)
    body = add(add(gustaf_shell(), neck, k=1.6), front, k=1.0); gap = prism(fil([(-9.5, 34.0, 3), (20, 34.0), (20, 60), (-9.5, 60)]), -5.4, 5.4, 'y'); far = add(minus(body, bore(), gap), lid)
    mouth = cyl((5, 0, 28.8), (30, 0, 28.8), 6.2); flute = [prism(ribbon([(-10, y), (-34, y), (-60, y * .86)], [(0, 2.2), (1, 1.6)], tip=.9), 38.6, 60, 'z') for y in (-4.6, 0, 4.6)]
    base = minus(minus(body, bore(), gap), mouth, cyl((x, -20, z), (x, 20, z), 3.2), c=.5)
    mill(p, minus(base, *flute, c=.35), 'brake', .5, far=far, err=(.13, .45, .85, 2.8), nw=.4, hide=tube_in(BORE), mid=base)
    mill(p, lid, 'ano', .5, err=(.08, .3, 1, 3), keep=1); [screw(p, (a, 11.4, b), Y, 2.5, h=1.7, far=.3, seg=11) for a, b in ((-4.6, 30.2), (-51.6, 30.0))]
    turned(p, [(6.0, -3), (6.0, -.6), (4.6, .2), (5.3, 1.1), (3.8, 2.0), (1.8, 2.8)], (13.2, 0, 28.8), X, 'rubber', 14, [(6.0, -3), (5.3, 1.1), (1.8, 2.8)])
    pivot(p, P7, 9.4, -10.4, r=4.2, ring='brakeC'); hose_end(p, (-71.3, .2, 28.3), (-1, 0, 0), 5.2); return p


def gustaf_print(p, flip): text(p, 'genis', 'GUSTAF', 4.9, (-28, 12, 30.0), (1, 0, 0), (0, 0, -1), far=True, flip=flip, lift=.12)


def gustaf_blade():
    """İki parmaklık geniş, kalın kol: üst yüzü düz, içi üç uzun pencereyle hafifletilmiş; eldivenle tutulacak kadar yüksek ağız."""
    p = M.Part('gustaf.blade'); p.opt = {'scale': .5}; x, z = P7
    path = [(x, z), (15, 45.0), (28, 50.6), (41, 55.4), (54, 57.8), (67, 58.0), (77, 57.0), (85, 58.2), (91, 63.0)]
    plan = ribbon(path, [(0, 13), (.14, 12.6), (.34, 11.4), (.55, 9.6), (.75, 8.0), (.94, 7.8), (1, 7.6)], [disc(x, z, 6.8), hull(disc(x, z, 5.6), disc(1.4, 31.6, 3.2)), disc(90.6, 62.6, 4.0)], 6, 1.8)
    front = fil([(-9, -5.1), (8, -5.1, 20), (32, -5.4, 40), (54, -8.0, 40), (100, -7.6, 7.2), (100, 7.6, 7.2), (54, 8.0, 40), (32, 5.4, 40), (8, 5.1, 20), (-9, 5.1)])
    body = meet(prism(plan, -9, 9, 'y'), prism(front, 20, 80, 'z'), c=1.4); at = [((22, 48.0), (29, 51.0)), ((35.5, 53.4), (43, 55.8)), ((49, 57.0), (56, 57.9))]
    win = [prism(hull(disc(*a, w), disc(*b, w * .92)), -20, 20, 'y') for (a, b), w in zip(at, (2.6, 2.3, 1.8))]
    mill(p, minus(minus(body, *win, c=.6), cyl((x, -20, z), (x, 20, z), 3.1)), 'lever', .45, far=body, err=(.08, .32, .85, 2.2), mid=minus(body, *win))
    n = M.unit((-.38, 0, 1)); a = np.array([13.8, 0, 49.6]); p.add(rod(a - n * 2, a + n * 1.2, 3.0, seg=10, c=.2), 'alloy', L0); dial(p, a + n * .8, n, 5.0, 4.0, 10, far=True); p.add(star(a + n * 4.8, n, 2.0, .06), 'dark', L0)
    p.add(rod((2.0, 0, 30), (-4, 0, 29), 2.0, seg=8, c=.2), 'alloy', L01); return p


def gustaf_cal():
    """Gustaf kaliperi: iki elin arasına zor sığan tek parça gövde. Büyük piston kapakları gövdeye vidalı, omuzunda soğutma kanalları, tepesinde balataların bütünüyle göründüğü tek uzun pencere."""
    p = M.Part('gustaf.cal'); p.opt = {'scale': .5}; pz, py = 14.2, .6; both = (1, -1)
    side = fil([(-22.5, -14.6, 4), (22.5, -14.6, 4), (28.0, -9, 5), (31.6, 7.5, 5), (31.0, 25.5, 5), (24.5, 31.0, 6), (-24.5, 31.0, 6), (-31.0, 25.5, 5), (-31.6, 7.5, 5), (-28.0, -9, 5)])
    sect = twin(Polygon([(-1, -15), (14.2, -15), (16.2, -12.0), (16.2, 14.6), (10.6, 27.6), (8.6, 31.2), (-1, 31.2)]))
    core = meet(prism(side, -18, 18), prism(sect, -40, 40, 'z'), q=1.5); boss = [cyl((e * 6, py, s * pz), (e * 17.2, py, s * pz), 14.0, c=1.0) for e in both for s in both]
    seat = cyl((3, HG[1], HG[2]), (HG[0], HG[1], HG[2]), 6.4, c=.6); port = cyl((3, 22.6, -25.0), (12.4, 22.6, -25.0), 4.6, c=.6)
    solid = add(add(core, *boss, k=1.0), foot(r=6.4, w=4.8), gusset(y1=6.5, x=(3.0, 11.6)), seat, port, k=1.5); far = minus(solid, slot(), cyl(HG, (30, HG[1], HG[2]), 7.0))
    win = prism(outer(rect(-8.6, -18.4, 8.6, 18.4), 2.6), 8.4, 50, 'y'); near = minus(far, win)
    fins = [prism(rect(-60, y - 1.15, 60, y + 1.15), e * 12.6, e * 30, c=0) for y in (15.4, 19.4, 23.4) for e in both]  # omuzdaki yatay kanallar (yazının altında kesilir)
    side_cut = prism(many(rect(-60, -40, -19.5, 40), rect(19.5, -40, 60, 40)), -40, 40); fins = [meet(f, side_cut) if i % 2 == 0 else f for i, f in enumerate(fins)]  # iç yanda yazı yoktur, kanallar boydan boya
    low = [prism(outer(Polygon([(-5.6, -18), (5.6, -18), (0, -8.6)]), .8), e * 12, e * 24) for e in both]
    well = [cyl((e * 16.0, py, s * pz), (e * 24, py, s * pz), 11.4) for e in both for s in both]; ribs = [box((e * 9.8, -1.8, s * 33.6), (3.0, 7.0, 5.0), 1.2) for e in both for s in both]
    mill(p, minus(near, *well, *fins, *low, *ribs, c=.45), 'brake', .5, far=far, err=(.17, .5, 1.0, 2.6), nw=.36, mid=minus(near, *well))
    for e in both:
        for s in both:
            c = np.array([e * 16.0, py, s * pz]); w = (e, 0, 0); n = 20 if e > 0 else 12
            p.add(lathe([(11.2, -.5), (11.2, 1.4), (10.5, 2.1), (8.6, 2.1), (8.0, 1.5), (0, 1.5)], c, w, n, 30), 'ano', L0); p.add(lathe([(11.2, -.5), (11.0, 2.1), (0, 2.1)], c, w, 10, 50), 'ano', L1)
            if e > 0: p.add(lathe([(8.0, 1.4), (7.8, 2.3), (6.3, 2.3), (6.1, 1.4)], c, w, 18, 40), 'brakeC', L0); p.add(flat_ring(c, w, 5.9, 8.2, 10, 2.3), 'brakeC', L1); p.add(flat_ring(c, w, 5.6, 8.6, 9, 2.0), 'brakeC', L23); p.add(star(c, w, 3.0, 1.6), 'dark', L0)
    pads(p, [(-17.6, -1.2), (1.2, 17.6)], y1=29.4, top=.82, x=(3.7, 6.0), hole=1.6); p.add(rod((-9.4, 25.4, 0), (9.4, 25.4, 0), 1.7, seg=8, caps=False), 'alloy', L01)
    screw(p, (12.2, 22.6, -25.0), X, 3, h=1.5, far=None, seg=12); v = M.unit((-5.6, 13, 0)); text(p, 'genis', 'GUSTAF', 5.0, (13.2, 21.2, -1.0), (0, 0, -1), v, on=solid, far=True, lift=.24)
    banjo(p, HG); foot_bolts(p); return p


PARTS = {'m7.body': m7_body, 'm7.blade': m7_blade, 'm7.cal': m7_cal, **prints('m7', m7_print), **prints('m7r', m7r_print), 'm5.blade': m5_blade, 'm5.cal': m5_cal, 'gustaf.body': gustaf_body, 'gustaf.blade': gustaf_blade, 'gustaf.cal': gustaf_cal, **prints('gustaf', gustaf_print)}
META = {'m7': meta((P7[0], 0, P7[1]), (-85.8, .4, 28.3), banjo_end(H7)), 'm5': meta((P7[0], 0, P7[1]), (-85.8, .4, 28.3), banjo_end(H7)), 'gustaf': meta((P7[0], 0, P7[1]), (-85.8, .2, 28.3), banjo_end(HG))}
