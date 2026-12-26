"""Magma frenleri: M7 Pro. Kol ve kaliper çerçeveleri fren_ortak.py'de."""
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
    mill(p, fine, 'brake', .45, far=far, err=(.07, .4, .85, 2.8), nw=.3, hide=tube_in(BORE), mid=minus(far, mouth))
    turned(p, [(5.2, -3), (5.2, -.6), (4.0, .2), (4.7, 1.1), (3.4, 2.0), (1.8, 2.8)], (6.6, .4, 30.0), X, 'rubber', 14, [(5.2, -3), (4.7, 1.1), (1.8, 2.8)])  # piston ağzının körüğü
    pivot(p, P7, 8.15, -7.8, r=3.7, ring='ano'); a = np.array([-54.2, 5.9, 28.6]); u = M.unit((-.045, 1, 0))
    turned(p, [(4.6, -.3), (4.6, 1.5), (4.1, 2.0), (3.0, 2.0), (2.7, 1.5), (0, 1.5)], a, u, 'brakeC', 20, [(4.6, -.3), (4.3, 2.0), (0, 2.0)], far=[(4.8, 0), (4.8, 2.4), (0, 2.4)]); p.add(star(a, u, 2.5, 1.6), 'dark', L0); p.add(facing(a, u, 2.2, 6, 2.1), 'dark', L1)
    hose_end(p, (-71.3, .4, 28.3), (-1, 0, 0), 4.9); return p


def m7_print(p, flip):
    f = m7_shell(); text(p, 'genis', 'MAGMA', 4.7, (-25, 9, 29.6), (1, 0, 0), (0, 0, -1), on=f, far=.7, flip=flip)


def m7_blade():
    """Tek parmaklık kısa kol: dövme gövde, üstte ve altta boşaltılmış cep, ucu ileri kıvrık; önünde elle dönen renkli erişim tekeri."""
    p = M.Part('m7.blade'); p.opt = {'scale': .5}; x, z = P7
    path = [(x, z), (14, 44), (26, 49.4), (38, 54.2), (50, 57.0), (60, 57.0), (69, 55.6), (77, 56.2), (83.5, 60.6)]
    plan = ribbon(path, [(0, 11), (.12, 10.6), (.3, 9.4), (.5, 7.4), (.72, 6.4), (.93, 6.8), (1, 6.6)], [disc(x, z, 6.0), hull(disc(x, z, 5.0), disc(1.6, 32.2, 2.8)), disc(83.2, 60.4, 3.4)], 6, 1.6)
    front = fil([(-8, -4.7), (8, -4.7, 20), (32, -4.6, 40), (54, -6.4, 40), (92, -6.1, 5.8), (92, 6.1, 5.8), (54, 6.4, 40), (32, 4.6, 40), (8, 4.7, 20), (-8, 4.7)])
    body = meet(prism(plan, -9, 9, 'y'), prism(front, 20, 80, 'z'), c=1.2)
    pocket = ribbon([(17, 45.6), (28, 50.3), (39, 54.4), (48, 56.6)], [(0, 4.4), (.5, 4.4), (1, 2.4)], tip=1)
    cuts = [prism(pocket, e * 2.6, e * 9, 'y') for e in (1, -1)]
    mill(p, minus(minus(body, *cuts, c=.5), cyl((x, -20, z), (x, 20, z), 2.9)), 'lever', .45, far=body, err=(.06, .3, .85, 2.2), mid=minus(body, *cuts))
    n = M.unit((-.38, 0, 1)); a = np.array([13.4, 0, 47.4]); p.add(rod(a - n * 2, a + n * 1.4, 2.8, seg=10, c=.2), 'bolt', L0); dial(p, a + n * .9, n, 4.6, 3.9, 11, far=True); p.add(star(a + n * 4.8, n, 2.0, .06), 'dark', L0)
    p.add(rod((2.0, .4, 30.2), (-3, .4, 30.0), 1.8, seg=8, c=.2), 'bolt', L01); return p


def m7_cal():
    """M7 kaliperi: tek parça dövme gövde, diskin üstünden üç kemer; iki yanda ikişer piston yuvası, çevrelerinde renkli halka. Pencerelerde dört ayrı balata."""
    p = M.Part('m7.cal'); p.opt = {'scale': .5}; pz, py = 12.7, -1.2; both = (1, -1)
    side = Polygon(np.vstack([arc(116.8, -21.5, 21.5, AXLE), np.array(fil([(21.5, 20.6), (25.5, 18.4, 4), (30.2, 8.5, 5), (30.2, -3.5, 7), (23.5, -14.0, 5), (-23.5, -14.0, 5), (-30.2, -3.5, 7), (-30.2, 8.5, 5), (-25.5, 18.4, 4), (-21.5, 20.6)]).exterior.coords)[:-1]])).convex_hull
    sect = twin(Polygon([(-1, -15), (13.2, -15), (14.6, -12.4), (14.6, 9.8), (8.9, 19.8), (7.4, 23.4), (-1, 23.4)]))
    core = meet(prism(side, -16, 16), prism(sect, -40, 40, 'z'), q=1.3)
    boss = [cyl((e * 6, py, s * pz), (e * 16.7, py, s * pz), 12.6, c=.9) for e in both for s in both]
    seat = cyl((3, 16.4, 23.6), (9.0, 16.4, 23.6), 6.3, c=.6); port = cyl((3, 16.0, -23.4), (11.6, 16.0, -23.4), 4.4, c=.6)
    solid = add(add(core, *boss, k=1.2), foot(), gusset(), seat, port, k=1.4)
    win = [prism(outer(rect(-8.0, s * 11.3 - 8.0, 8.0, s * 11.3 + 8.0), 2.2), 8.4, 40, 'y') for s in both]
    eye = [prism(outer(Polygon([(s * 28.2, 10.2), (s * 23.4, 11.8), (s * 25.8, 5.6), (s * 28.4, 4.2)]), .9), -30, 30) for s in both]
    low = [prism(outer(Polygon([(-5.0, -17), (5.0, -17), (0, -8.8)]), .8), e * 11.4, e * 24) for e in both]
    dish = [cyl((e * 15.4, py, s * pz), (e * 24, py, s * pz), 8.6) for e in both for s in both]
    ribs = [box((e * 9.2, -3.2, s * 32.5), (2.7, 5.6, 5.0), 1.2) for e in both for s in both]
    far = minus(solid, slot(), cyl((9.0, 16.4, 23.6), (30, 16.4, 23.6), 6.9)); near = minus(far, *win)
    mill(p, minus(near, *eye, *low, *dish, *ribs, c=.45), 'brake', .5, far=far, err=(.13, .45, 1.0, 2.6), nw=.22, mid=minus(near, *dish))
    for e in both:
        for s in both: ring(p, (e * 16.7, py, s * pz), e, near=e > 0); p.add(lathe([(5.6, 0), (5.2, .6), (0, .6)], (e * 15.4, py, s * pz), (e, 0, 0), 16 if e > 0 else 8, 30), 'brake', L0)
    pads(p, [(-18.6, -4.0), (4.0, 18.6)], y1=20.2)
    for s in both: p.add(rod((-8.4, 16.9, s * 11.3), (8.4, 16.9, s * 11.3), 1.3, seg=6, caps=False), 'bolt', L01)
    screw(p, (11.4, 16.0, -23.4), X, 3, h=1.5, far=None, seg=12); v = M.unit((-5.7, 10, 0)); u = np.array([0, 0, -1.])
    text(p, 'genis', 'MAGMA', 4.4, (12.0, 15.4, 0), u, v, on=solid, far=.7, arc=110)
    banjo(p, H7); foot_bolts(p); return p


PARTS = {'m7.body': m7_body, 'm7.blade': m7_blade, 'm7.cal': m7_cal, **prints('m7', m7_print)}
META = {'m7': meta((P7[0], 0, P7[1]), (-85.8, .4, 28.3), banjo_end(H7))}
