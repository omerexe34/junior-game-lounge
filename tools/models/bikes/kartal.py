"""Ravine Newton: park kadrosu, alüminyum, 29/27.5. Dingil üst maşada (Horst); üst maşanın iki kolu sele borusunu yandan geçip hava amortisörünün alt gözüne varır,
küçük gümüş salıncak onları taşır. Çizgiler aslının yandan fotoğrafından okundu: orta göbeğe göre (z, y) mm (jf/olcu.py)."""
import numpy as np
import shapely
from jf import sdf as S, mesh as M, frame as F, hidro as H, hidroform as Q, olcu as U
from jf.frame import X
from jf.hidroform import V, collars, cups, fil, post_ears, races

ID = 'kartal'; K = U.Olcu(ID); o = K.o; b, h = o.b, o.h; p, y = K.p, K.yz
L = o.head; HALF = .0415; HR0, HR1 = .0296, .0266; ax = o.axR; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6

# ---------------------------------------------------------------- ön üçgen: (z, y) mm, fotoğraftaki kenarlar
TT = K.boru([(-14, 296), (26, 325), (93, 371), (158, 417), (223, 464), (288, 510), (353, 558), (400, 591), (440, 618), (470, 634)],
            [(2, 274), (42, 301), (109, 346), (175, 389), (242, 434), (310, 478), (360, 511), (412, 546), (455, 577), (486, 602)], [(0, 27), (.3, 31), (.8, 35), (1, 42)], [(0, 2.6), (.6, 3.0), (1, 2.6)])
DT = K.boru([(-4, 29), (60, 33), (108, 40), (136, 53), (155, 74), (168, 100), (184, 133), (201, 168), (219, 202), (236, 236), (253, 269), (275, 314), (299, 359), (318, 396), (340, 444), (357, 475), (376, 510), (402, 542), (442, 568), (478, 584)],
            [(-4, -23), (60, -20), (112, -15), (152, -2), (180, 22), (206, 80), (222, 111), (238, 143), (256, 173), (273, 203), (290, 234), (307, 265), (324, 295), (340, 326), (355, 358), (371, 389), (387, 421), (404, 451), (420, 482), (438, 506), (464, 528), (496, 540)],
            [(0, 60), (.2, 52), (.55, 50), (.85, 48), (1, 52)], [(0, 2.8), (.3, 3.4), (.85, 3.2), (1, 2.6)])
STU = K.yol([(1, 176), (-12, 226), (-62, 402)], 36.6, 36.0, e=2.1)                                                       # sele borusu: yuvarlak, üst kollar yanından geçer
STL = S.union(S.slab(y((-14, 206, 8), (-7, 158, 60), (-5, 112, 80), (-13, 60, 60), (-22, 4, 8), (43, 2, 8), (43, 100, 60), (47, 152, 40), (30, 200, 20), (12, 214, 8)), -.0168, .0168, .0062))   # dövme direk
LUG = S.slab(y((20, 176, 10), (40, 122, 5), (48, 122, 5), (53, 158, 30), (64, 178, 14), (62, 200, 13), (44, 206, 12), (26, 200, 8)), -.0205, .0205, .0045)                                  # salıncak kulesi, direğe kaynaklı
WEB = S.slab(y((-46, 386, 4), (-36, 385, 5), (-22, 352, 30), (-2, 316, 14), (22, 312, 4), (4, 292, 6), (-26, 292, 6)).difference(y((-33, 362, 3), (-15, 326, 5), (-8, 312, 3), (-19, 311, 4), (-27, 330, 6))), -.0078, .0078, .0028)
HT, HB = H.kafa(o, HR0, HR1, [.0254, .0248, .0242], .012, .011)
GUS = S.slab(y((384, 528, 12), (404, 560, 12), (456, 602, 4), (470, 570, 4), (430, 540, 10)), -.0160, .0160, .005)
BBS = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0245, round_=.001); PB = S.cyl(X(P1, -.0262), X(P1, .0262), .0195, round_=.001); MB = S.cyl(X(P4, -.0218), X(P4, .0218), .0172, round_=.001)
_tab = K.zarf((265, 340, 12.5), (307, 374, 7), (289, 322, 7)); TABW = K.zarf((285, 350, 3.6), (298, 357, 3.2), (290, 338, 3.4))
EAR = S.slab(fil([_tab, y((286, 330, 4), (318, 386, 4), (322, 376, 4), (296, 318, 4))], .008).difference(TABW), .0152, .0212, .0014)       # amortisörün üst gözünü tutan dövme kulaklar, içi boş üçgen
TABB = S.slab(y((290, 326, 4), (312, 372, 4), (330, 384, 3), (300, 316, 3)), -.0170, .0170, .003)
SDIR = M.unit(p(-62, 402) - p(-12, 226)); TOP = p(-62, 402)
_all = S.union(TT, DT, STU, STL, LUG, WEB, HB, GUS, BBS, PB, MB, TABB, k=.0045); _far = S.union(TT, DT, STU, STL, LUG, WEB, HT, BBS, PB, k=.004)
PORT = {}


def frame():
    """Ana kadro: düz üst boru, dibi keskin dirsekli alt boru, dövme direk, pencereli sele takviyesi, amortisör kulağı, damla damla kaynak."""
    f = M.Part('frame'); U.koy(f, _all, 'paint', .0019, uzak=_far); U.koy(f, EAR, 'paint', .0013, half=False, both=True)
    U.dikis(f, [(TT, HT), (DT, HT), (STU, TT), (STU, STL, lambda c: c[1] > p(0, 190)[1]), (DT, TT), (LUG, STL), (DT, BBS), (DT, TABB)])
    collars(f, o, HR0, HR1); F.headset(f, o, HR0, HR1, 'ano'); cups(f, o, HALF); races(f, P4, .0219, .0226, .0132)
    f.add(H.koruma(DT, .205, .385, -142, -38, .0044, kol=9), 'rubber', 0); f.add(H.koruma(DT, .690, .845, -142, -38, .0044, kol=9), 'rubber', 0)    # karındaki iki taş koruması
    for e in (1, -1):
        f.add(M.bolt(X(P6, e * .0212), (e, 0, 0), .0082, h=.0026, kind='dome', seg=18), 'steel', 3)
        PORT[e] = U.agiz(f, S.union(DT, TT, GUS, k=.004), 434, 553, o.bb, (-.8, -.6), e)
    Q.clamp(f, TOP - SDIR * .0135, TOP + SDIR * .001, .0184, .0034, side=-1)
    for z, u_ in ((254, 440), (307, 474)):                                                                               # üst borunun altındaki iki alet yuvası
        c = p(z, u_); f.add(M.rod(c + V(0, .004, 0), c - V(0, .0030, -.0018), .0068, seg=18, chamfer=.0006), 'paint', 1); f.add(M.bolt(c - V(0, .0030, -.0018), V(0, -.84, .54), .0046, h=.0022, kind='dome', seg=14), 'steel', 1)
    for z, u_ in ((152, 91), (184, 149)):                                                                                # alt borunun sırtındaki matara cıvataları
        n = V(0, .47, -.88); c = p(z, u_)
        for _ in range(12): c = c - n * float(DT(c[None])[0])                                                             # yuvası borunun yüzüne oturur
        f.add(M.rod(c - n * .006, c + n * .0026, .0072, seg=18, chamfer=.0006), 'paint', 1); f.add(M.bolt(c + n * .0026, n, .0050, h=.0026, kind='dome', seg=14), 'steel', 1)
    Q.badge(f, o, S.cyl(h(0), h(L), .0254), L * .50, shapely.Polygon([(-.0125, .021), (.0125, .021), (.0125, -.008), (0, -.021), (-.0125, -.008)]).buffer(.002), shapely.Polygon([(-.0095, .017), (-.0035, .017), (0, .001), (.0035, .017), (.0095, .017), (.0020, -.0150), (-.0020, -.0150)]).buffer(.0004), 'ano', 'alloy')
    return f


# ---------------------------------------------------------------- arka
CS = K.boru([(-392, 12), (-340, 11), (-250, 13), (-150, 20), (-88, 33), (-46, 56), (-14, 71), (18, 70)], [(-392, -20), (-340, -18), (-250, -21), (-150, -27), (-85, -28), (-44, -14), (-6, 20), (18, 31)],
            [(0, 9), (.12, 11), (.45, 17), (.66, 14.5), (.80, 13), (1, 12.8)], [(0, 3), (.5, 3.4), (1, 3)], x=[(0, 79.3), (.12, 78), (.35, 69), (.55, 58), (.69, 47), (.78, 41), (.88, 37), (1, 36.4)])
SS = K.boru([(-425, 32), (-361, 63), (-288, 97), (-217, 132), (-156, 162), (-106, 183), (-70, 200), (-20, 216), (20, 232), (46, 243), (58, 246)],
            [(-408, 4), (-345, 34), (-274, 65), (-202, 98), (-140, 126), (-88, 149), (-52, 166), (-12, 194), (22, 207), (54, 222), (66, 226)], [(0, 8.5), (.2, 13), (.5, 14), (.68, 12), (.77, 9), (1, 8.4)], [(0, 3), (.5, 3.2), (1, 3)],
            x=[(0, 86.0), (.12, 84.5), (.3, 76.5), (.5, 62), (.62, 50), (.70, 39.5), (.77, 29.5), (.83, 26.2), (1, 25.8)])


def arm():
    """Zincir kolu: arkada Horst mafsalının çatalı, sele direğinin arkasında köprü, önde ana mil; sağda kat kat lastik zırh, altta hortum klipsleri."""
    a = M.Part('arm'); eye = S.cyl(X(P1, .0300), X(P1, .0425), .0195, round_=.0014); rear = S.cyl(X(P2, .0745), X(P2, .0834), .0140, round_=.0012)
    U.koy(a, S.cut(S.union(CS, eye, rear, k=.006), S.cyl(X(P1, .026), X(P1, .0302), .040), S.cyl(X(ax, .05), X(ax, .10), .0430)), 'paint', .0018, half=False, both=True)
    BR = S.slab(y((-112, 24, 8), (-80, 46, 8), (-50, 52, 8), (-40, 22, 8), (-60, -4, 8), (-108, -16, 8)), -.042, .042, .004); a.add(U.ag(S.cut(BR, S.cyl(X(ax, -.1), X(ax, .1), o.Rr + .009)), .0022), 'paint')
    Q.pivot(a, P1, .0425, .0160, both=False); races(a, P1, .0267, .0274, .0145)
    G = lambda *q, **k: M.mirror(H.koruma(CS, *q, **k))
    a.add(G(.150, .690, 8, 100, .0044, dis=.0020, adim=.030, kol=6), 'rubber', 1); a.add(G(.150, .400, -66, 30, .0030, kol=8), 'rubber', 0)    # sırtta basamaklı zincir lastiği, arkada yan yüzü de örter
    for e in (1, -1):                                                                                                                # köprünün iki yanındaki kaynak halkası: kol iki parçadır
        H.halka_dikis(a, CS, .640, r=.0022, ayna=False) if e > 0 else H.halka_dikis(a, CS, .650, r=.0022, ayna=True)
    zs = (-312, -232, -160); pts = [p(-372, -16, -83), p(-345, -24, -80)] + [V(-1, 1, 1) * CS.surf(np.abs(CS.C[:, 2] - p(z, 0)[2]).argmin() / (CS.n - 1), np.radians(-90), .0034) for z in zs] + [p(-92, -31, -44), p(-70, -22, -36)]
    U.hortum(a, pts, .0024, keep=1)
    for q in pts[2:5]: a.add(M.ring(q - V(0, 0, .0035), q + V(0, 0, .0035), .0044, .0014, 14, .0004), 'ano', 1); a.add(M.rod(q - V(0, .0030, 0), q - V(0, .0078, 0), .0024, seg=8), 'ano', 2)
    return a


def stay():
    """Üst maşa: dingil plakasından salıncağa dümdüz çıkan kollar, sele borusunun iki yanından geçip amortisörün alt gözünü tutar. Dingil, fren ayağı ve aktarıcı kulağı buradadır."""
    s = M.Part('stay'); q = K.zarf; plate = fil([q((-438, 8, 19), (-404, 26, 16)), q((-404, 26, 16), (-365, -5, 13.5)), q((-404, 26, 16), (-372, 44, 14)), q((-438, 8, 14), (-365, -5, 12))], .010)
    body = S.union(SS, S.slab(plate, .0838, .0900, .0018), S.cyl(X(ax, .0790), X(ax, .0915), .0185, round_=.0012), S.cyl(X(P3, .0225), X(P3, .0322), .0150, round_=.0012), S.cyl(X(P5, .0215), X(P5, .0300), .0130, round_=.0012), k=.0050)
    U.koy(s, S.cut(body, S.slab(q((-398, 26, 5), (-378, 14, 5), (-388, 32, 5)), .0885, .1, .0005), k=.001), 'paint', .0018, half=False, both=True)
    c, u, t = post_ears(o, META['caliper']); x = c[0][0]; dr = lambda y_, z: ax + V(0, y_, z)
    ribs = fil([F.hull2([(c[0] - u * .0090, .0068), (p(-352, 62), .0085)]), F.hull2([(c[1] - u * .0062, .0062), (p(-398, 34), .0085)]), F.chain2([(c[1] - u * .0070, .0045), ((c[0] + c[1]) / 2 - u * .0165, .0046), (c[0] - u * .0115, .0055)])], .0050)
    ears = [S.cyl(e - u * k_, e, .0078, round_=.0007) for e, k_ in zip(c, (.016, .0095))]; s.add(Q.solid(S.cut(S.union(S.slab(ribs, x - .0066, x + .0090, .0016), *ears, k=.003), *[S.cyl(e - u * .012, e + u * .01, .0031) for e in c], k=.0004), .0012), 'paint')
    Q.pivot(s, P2, .0900, .0112); s.both(M.rod(X(P5, .0143), X(P5, .0217), .0098, seg=22), 'ano', 3); s.both(M.bolt(X(P5, .0300), (1, 0, 0), .0092, h=.0022, hexr=.0036, kind='flat', seg=20), 'steel', 3); s.both(M.rod(X(P2, .0830), X(P2, .0842), .0100, seg=20), 'ano', 1)
    s.add(M.rod(X(ax, -.0915), X(ax, .0915), .0060, seg=16), 'steel', 1); s.add(M.bolt(X(ax, .0915), (1, 0, 0), .0105, h=.0030, hexr=.0036, kind='dome'), 'ano')
    Hn = dr(-.027, .010); hang = fil([F.hull2([(ax, .0165), (p(-414, 22), .0070)]), F.hull2([(p(-414, 22), .0070), (p(-410, 0), .0062)]), F.hull2([(ax, .0165), (p(-410, 0), .0062)]), F.hull2([(ax, .0120), (Hn, .0098)])], .004).difference(F.disc2(Hn, .0045))
    s.add(M.plate(hang, -.0962, -.0915, .0007), 'alloy', 0); s.add(M.plate(hang, -.0962, -.0915), 'alloy', 8)               # aktarıcı kulağı: fotoğraftaki gümüş plaka
    for z, u_ in ((-414, 22), (-410, 0)): s.add(M.bolt(X(p(z, u_), -.0962), (-1, 0, 0), .0050, h=.0020, kind='dome', seg=14), 'steel', 1)
    s.add(M.lathe([(.0150, -.0010), (.0150, .0010), (.0138, .0026), (.0096, .0026), (.0088, .0012), (.0056, .0012)], X(ax, -.0962), (-1, 0, 0), 32), 'ano'); s.add(M.bolt(X(ax, -.0966), (-1, 0, 0), .0086, h=.0024, hexr=.0038, kind='flat', seg=20), 'steel'); return s


def rock():
    """Küçük gümüş salıncak: sele direğinin önündeki kuleden üst maşaya uzanan dövme bağ; yüzünde iki üçgen cep."""
    r = M.Part('rock'); out = fil([K.zarf((-40, 185, 16.5), (4, 192, 11), (4, 181, 11)), y((-30, 200, 6), (30, 199, 10), (52, 202, 8), (64, 180, 14), (58, 168, 9), (0, 172, 40), (-30, 171, 6))], .006)
    cep = [y((-17, 192, 2), (25, 190, 3), (-9, 178, 2), (-19, 178, 2)), y((31, 188, 2), (37, 188, 3), (33, 176, 3), (2, 178, 2))]
    g = lambda c, k: S.cut(S.union(S.slab(out, .0334, .0402, .0018), S.cyl(X(P4, .0236), X(P4, .0414), .0128, round_=.0012), S.cyl(X(P3, .0326), X(P3, .0414), .0152, round_=.0012), k=.0024), *([S.slab(q, .0376, .06, .0006) for q in cep] if c else []), k=k)
    U.koy(r, g(True, .0010), 'link', .0012, half=False, both=True, uzak=g(False, .0008)); Q.pivot(r, P4, .0414, .0112); Q.pivot(r, P3, .0414, .0126); return r


PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock}; OCCLUDERS = U.golgeler; FAR = U.uzak_golge
def _port(e): c, n = U.yuzde(S.union(DT, TT, GUS, k=.004), 434, 553, o.bb, e); return [F.vec(c + n * .0012), F.vec(V(e * .72, .10, .62))]
# ports: hortumun kadroya girdiği nokta ve dış yön; exit: arkada çıktığı kemik, nokta, yön; caliper: arka kaliperin dingile göre açısı; post: sele borusu ağzı; shock: gövdenin bağlı olduğu uç, haznenin yanı (−1: üst yan)
META = {'caliper': .30, 'caliperBone': 'stay', 'post': {'r': .0154, 'top': F.vec(TOP + SDIR * .001), 'dir': F.vec(SDIR)}, 'shock': {'body': 'P6', 'pig': -1}}
META |= {'ports': {'rear': _port(1), 'gear': _port(-1)}, 'exit': {'rear': ['arm', F.vec(p(-222, 18, 69)), [.20, .45, -.87]], 'gear': ['arm', F.vec(p(-372, -16, -83)), [-.42, -.12, -.90]]}}
LOOK = {'paint': ('#141518', .22, 0, 1), 'paintB': ('#d9dbe0', .4, 0, 1), 'weld': ('#141517', .3, 0, .8), 'anoC': ('#1a1b1e', .32, .85, 0), 'link': ('#b4b8c0', .34, .9, 0)}
VIEWS = lambda: F.side_views(o)
