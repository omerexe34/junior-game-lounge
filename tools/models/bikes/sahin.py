"""Trax Recess: iniş ve park kadrosu, alüminyum, 29/27.5. Yüksek ana mil (maşa kuleyi iki yandan sarar, avara dişli milin üstünde), sele borusunun önünde dik duran yay,
üst borunun kemeri ve onu sele borusuna bağlayan perde. Bütün çizgiler aslının yandan fotoğrafından okunup orta göbeğe göre (z, y) mm yazıldı (jf/olcu.py); pahlar, dikişler ve ağızlar oradaki yerinde."""
import numpy as np
import shapely
from jf import sdf as S, mesh as M, frame as F, hidro as H, hidroform as Q, olcu as U
from jf.frame import X
from jf.hidroform import V, collars, cups, fil, post_ears, races

ID = 'sahin'; K = U.Olcu(ID, uy=[((470, 580), (495, 582)), ((0, -15), (0, -3)), ((48, 60), (48, 62)), ((25, 250), (25, 250)), ((-43, 90), (-43, 93)), ((230, 455), (232, 460)), ((280, 330), (284, 330)), ((-445, -1), (-440, 9))]); o = K.o; b, h = o.b, o.h
L = o.head; HALF = .0415; HR0, HR1 = .0290, .0262; ax = o.axR; P1, P3, P4, P5, P6 = o.P1, o.P3, o.P4, o.P5, o.P6; J = o.d['idler']; p = K.p

# ---------------------------------------------------------------- ön üçgen: (z, y) mm, fotoğraftaki kenarlar
TT = K.boru([(20, 345), (58, 368), (100, 381), (150, 412), (200, 450), (250, 487), (300, 523), (350, 560), (398, 586), (440, 600), (476, 609)],
            [(44, 304), (72, 326), (100, 349), (150, 384), (200, 418), (250, 451), (300, 482), (350, 513), (395, 542), (440, 562), (490, 572)], [(0, 30), (.25, 34), (.75, 37), (1, 44)], [(0, 2.6), (.6, 3.0), (1, 2.6)])
DT = K.boru([(20, 44), (50, 45), (80, 51), (115, 71), (148, 102), (180, 147), (211, 200), (256, 298), (306, 400), (345, 474), (376, 525), (412, 556), (462, 566)],
            [(20, -20), (55, -6), (83, 4), (128, 25), (168, 54), (202, 100), (229, 150), (259, 200), (312, 300), (366, 400), (397, 452), (424, 488), (470, 508)], [(0, 58), (.18, 50), (.5, 50), (.8, 48), (1, 52)], [(0, 2.8), (.3, 3.2), (.85, 3.2), (1, 2.6)])
STU = K.yol([(16, 312), (-43, 429)], 36.4, e=2.0)                                                     # sele borusunun üst parçası: düz, yuvarlak
STL = K.yol([(18, 322), (27, 268), (11, 200, 160), (-9, 122, 120), (-8, 40), (-2, -8)], 39, [(0, 34), (.35, 40), (1, 46)], e=3.0)  # salıncağın arkasından göbeğe inen dövme direk
WEB = S.slab(K.yz((-12, 392, 1), (0, 383, 18), (24, 374, 30), (62, 372, 30), (100, 384, 1), (92, 350, 1), (40, 310, 4), (12, 318, 4)), -.0085, .0085, .0035)   # sele borusu ile üst boru arasındaki perde
HT, HB = H.kafa(o, HR0, HR1, [.0252, .0246, .0240], .012, .011)
GUS = S.slab(K.yz((375, 520, 14), (398, 556, 6), (452, 575, 1), (452, 545, 1), (405, 535, 8)), -.0165, .0165, .005)
BBS = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0245, round_=.001); PB = S.union(S.cyl(X(P1, -.0262), X(P1, .0262), .0205, round_=.001), S.slab(K.zarf((-43, 92, 17), (-12, 118, 22), (-10, 62, 22)), -.0205, .0205, .005), k=.006)
MB = S.cyl(X(P4, -.0218), X(P4, .0218), .0185, round_=.001)
ear = K.zarf((P6[2] * 1e3 - o.bb[2] * 1e3, P6[1] * 1e3 - o.bb[1] * 1e3, 14.5), (72, 44, 12), (30, 40, 14)); EAR = S.slab(ear, .0152, .0218, .0014)
TAB = S.union(S.slab(fil([K.zarf((74, 40, 12), (20, 30, 14)), K.zarf((66, 47, 7), (28, 47, 7))], .006), -.0200, .0200, .003))
SDIR = M.unit(p(-43, 429) - p(16, 312)); TOP = p(-43, 429)
_all = S.union(TT, DT, STU, STL, WEB, HB, GUS, BBS, PB, MB, TAB, k=.0055); _far = S.union(TT, DT, STU, STL, WEB, HT, BBS, PB, k=.004)


def idler(f):
    """Ana milin üstündeki avara dişli: 16 dişli siyah halka, pencereli göbek, zinciri tutan kanat."""
    x, r, T, c = -o.chainX, J['r'], 16, P1; arc = lambda r, a0, a1: [V(c[1] + r * np.sin(t), c[2] + r * np.cos(t)) for t in np.radians(np.linspace(a0, a1, 40))]
    def ring(n): th = np.arange(T * n) / (T * n) * 2 * np.pi; k = np.cos(th * T); rr = r + np.where(k > .01, .0034 * np.abs(k) ** .8, -.0036 * np.abs(k) ** .55); return shapely.Polygon(np.stack([c[1] + rr * np.sin(th), c[2] + rr * np.cos(th)], 1)).difference(F.disc2(c, .0246, 6))
    win = shapely.unary_union([F.hull2([(c + [0, .0168 * np.sin(a), .0168 * np.cos(a)], .0038), (c + [0, .0190 * np.sin(a), .0190 * np.cos(a)], .0046)], 3) for a in np.arange(6) / 6 * 2 * np.pi])
    f.add(M.plate(ring(8), x - .0011, x + .0011, .0003), 'steel', 2); f.add(M.plate(ring(4), x - .0011, x + .0011), 'steel', 6); f.add(M.plate(F.disc2(c, .0252, 8).difference(win), x - .0022, x + .0022, .0006), 'ano', 1); f.add(M.rod(X(c, x - .0018), X(c, x + .0018), r + .0008, seg=20), 'ano', 4)
    f.add(M.rod(X(c, -.0405), X(c, x + .0030), .0110, seg=26), 'ano'); f.add(M.rod(X(c, x + .0010), X(c, x - .0064), .0085, seg=22), 'ano', 1); f.add(M.bolt(X(c, x - .0062), (-1, 0, 0), .0076, h=.0022, hexr=.0036, kind='dome', seg=22), 'steel', 0)
    keep = shapely.Polygon(arc(r + .0135, 20, 122) + arc(r + .0010, 20, 122)[::-1]).buffer(-.0016).buffer(.0016).union(fil([F.hull2([(c, .0110), (c + [0, .026, .012], .0065)]), shapely.Polygon(arc(r + .0060, 30, 112) + arc(r + .0015, 30, 112)[::-1])], .006))
    f.add(M.plate(keep, x - .0088, x - .0066, .0006), 'plastic', 3)


def skid(f):
    """Zincir kılavuzu ve darbe kızağı: göbeğin üç kulağına bağlı ince levha, altta geniş naylon taban, arkada makara yuvası."""
    rr, x, c = o.d['ringR'], -o.chainX, o.bb; arc = lambda r, a0, a1: [V(c[1] + r * np.sin(t), c[2] + r * np.cos(t)) for t in np.radians(np.linspace(a0, a1, 40))]
    at = lambda r, a: c + [0, r * np.sin(np.radians(a)), r * np.cos(np.radians(a))]; band = lambda r0, r1, a0, a1: shapely.Polygon(arc(r1, a0, a1) + arc(r0, a0, a1)[::-1]); ears = (-150, -58, 4)
    back = fil([band(.0232, .0325, -158, 12), band(.0300, rr + .0130, -80, -36), band(.0300, rr + .0100, -156, -132), *[F.disc2(at(.0285, a), .0066) for a in ears]], .004).difference(band(.0410, rr, -72, -58).buffer(-.002).buffer(.002)).difference(F.disc2(c, .0232))
    f.add(M.plate(back, x + .0106, x + .0130, .0005), 'ano', 3)
    for a in ears: f.add(M.bolt(X(at(.0285, a), x + .0106), (-1, 0, 0), .0046, h=.0022, kind='dome', seg=14), 'steel', 2); f.add(M.rod(X(at(.0285, a), x + .0128), X(at(.0285, a), -.0355), .0050, seg=14), 'ano', 1)
    f.add(M.plate(band(rr + .0085, rr + .0185, -128, -34).buffer(-.0030).buffer(.0030), x - .0086, x + .0134, .0018), 'plastic', 3)
    lo = fil([K.zarf((-78, -46, 14), (-52, -66, 11)), band(rr + .0040, rr + .0185, -140, -112)], .006); f.add(M.plate(lo, x - .0102, x - .0062, .0014), 'plastic', 3); f.add(M.bolt(X(p(-78, -46), x - .0102), (-1, 0, 0), .0062, h=.0018, kind='dome', seg=18), 'steel', 1)


HOSE = .0026
def _alt(z, d): """Üst borunun karnında, z'deki hortum noktası (fotoğraftaki gibi borunun altından gider)."""; i = np.abs(TT.C[:, 2] - p(z, 0)[2]).argmin(); t = i / (TT.n - 1); return TT.surf(t, np.radians(-90), .0016) + V(d, 0, 0), TT.at(t)[1]


def frame():
    """Ana kadro: kemerli üst boru, S bükümlü alt boru, dövme direk, perde, kafa ve göbek yuvaları, dikişler, dıştan giden hortumlar."""
    f = M.Part('frame'); U.koy(f, _all, 'paint', .0019, uzak=_far); U.koy(f, EAR, 'paint', .0012, half=False, both=True)
    U.dikis(f, [(TT, HT), (DT, HT), (STU, WEB), (TT, WEB, lambda c: c[2] > p(50, 0)[2]), (STU, STL), (DT, TT)])
    collars(f, o, HR0, HR1); F.headset(f, o, HR0, HR1, 'ano'); cups(f, o, HALF); races(f, P4, .0219, .0226, .0145); idler(f); skid(f)
    f.add(H.koruma(DT, .335, .600, -140, -40, .0052, kol=9), 'rubber', 0); f.add(H.koruma(DT, .612, .815, -140, -40, .0060, kol=9), 'rubber', 0)   # alt borunun karnında iki parça taş koruması
    for e in (1, -1):
        f.add(M.bolt(X(P6, e * .0218), (e, 0, 0), .0086, h=.0026, kind='dome', seg=18), 'steel', 3); f.add(M.bolt(X(p(66, 44), e * .0200), (e, 0, 0), .0052, h=.0024, kind='dome', seg=16), 'steel', 1)
    Q.clamp(f, TOP - SDIR * .0125, TOP + SDIR * .001, .0182, .0032, side=-1)
    for d in (-.0045, .0045):   # iki hortum üst borunun karnından gider, perdenin altından salıncağın arkasına iner
        q = [_alt(z, d)[0] for z in (395, 360, 325, 290, 255, 220, 185, 150, 115)] + [p(84, 326, d * 1.3e3), p(66, 317, d * 1.6e3), p(48, 306, 21.5 * np.sign(d))]; U.hortum(f, q, .0024, keep=1)
    for z in (330, 235, 145): c, T = _alt(z, 0); U.koy(f, S.union(S.box(c + V(0, .0006, 0), (.0092, .0022, .0050), np.stack([V(1, 0, 0), np.cross(V(1, 0, 0), T), T]), .0012)), 'ano', .0012, keep=1)
    for e in (1, -1): PORT[e] = U.agiz(f, S.union(TT, GUS, DT, k=.004), 424, 566, o.bb, (-.9, -.4), e)
    Q.badge(f, o, S.cyl(h(0), h(L), .0252), L * .52, shapely.Polygon([(0, .024), (.0125, .010), (.0125, -.010), (0, -.024), (-.0125, -.010), (-.0125, .010)]).buffer(.0015), shapely.Polygon([(-.0095, .0125), (.0095, .0125), (.0065, .0065), (.0024, .0065), (.0024, -.0130), (-.0024, -.0130), (-.0024, .0065), (-.0065, .0065)]).buffer(.0003), 'ano', 'alloy')
    return f


# ---------------------------------------------------------------- arka
CS = K.boru([(-440, 28), (-405, 26), (-370, 30), (-302, 47), (-206, 70), (-143, 84), (-93, 99), (-62, 118), (-30, 133), (-8, 134)], [(-440, -18), (-405, -16), (-352, -5), (-227, 16), (-122, 33), (-84, 43), (-60, 59), (-32, 80), (-4, 101)],
            [(0, 11), (.15, 12), (.55, 17), (.72, 18), (.85, 13.5), (1, 13)], [(0, 3), (.5, 3.4), (1, 3)], x=[(0, 82.5), (.15, 80.5), (.35, 74), (.55, 64), (.70, 53), (.80, 43.5), (.88, 37.5), (1, 36.5)], up=None)
SS = K.boru([(-444, 50), (-393, 79), (-310, 131), (-227, 184), (-143, 231), (-95, 256), (-56, 275)], [(-440, 14), (-412, 30), (-352, 67), (-289, 105), (-185, 171), (-102, 223), (-52, 248)], [(0, 9.5), (.25, 13), (.7, 14), (.88, 11), (1, 9.5)], [(0, 3), (.5, 3.2), (1, 2.8)],
            x=[(0, 92.5), (.12, 90), (.35, 79.5), (.6, 64), (.8, 49), (.9, 42), (1, 38.6)])


def arm():
    """Zincir kolu: önde kuleyi iki yandan saran kesik ağız, sele borusunun arkasında köprü, geride derin kollar; sağda kat kat lastik zırh."""
    a = M.Part('arm'); tip = S.cyl(X(ax, .0775), X(ax, .0885), .0210, round_=.0014); eye = S.cyl(X(P1, .0300), X(P1, .0428), .0205, round_=.0014); body = S.union(CS, tip, eye, k=.006)
    U.koy(a, S.cut(body, S.cyl(X(P1, .026), X(P1, .0302), .040)), 'paint', .0018, half=False, both=True)
    BR = S.slab(K.yz((-128, 80, 8), (-92, 96, 8), (-76, 70, 8), (-88, 48, 8), (-126, 42, 10)), -.045, .045, .004); a.add(U.ag(S.cut(BR, S.cyl(X(ax, -.1), X(ax, .1), o.Rr + .009)), .0022), 'paint')   # köprü, lastiğin önünde oyuk
    Q.pivot(a, P1, .0428, .0170, both=False); races(a, P1, .0267, .0274, .0150)
    G = lambda *q, **k: M.mirror(H.koruma(CS, *q, **k))
    a.add(G(.185, .715, -72, 80, .0030, kol=9), 'rubber', 0); a.add(G(.20, .70, 58, 100, .0062, dis=.0022, adim=.034, kol=5), 'rubber', 1)   # yan yüzü saran levha, sırtında zinciri susturan basamaklar
    g = S.slab(K.yz((-66, 116, 6), (-28, 138, 5), (-6, 141, 4), (-8, 122, 8), (-40, 112, 8)), -.0480, -.0310, .003); a.add(U.ag(g, .0016, half=False), 'rubber', 1)   # avaranın önündeki lastik siper
    dr = lambda y, z: ax + V(0, y, z); Hn = dr(-.027, .010); a.add(M.plate(F.hull2([(dr(-.010, .003), .0112), (Hn, .0098)]).difference(F.disc2(Hn, .0045)), -(o.hub + .0094), -.0817, .0007), 'ano'); return a


def stay():
    """Üst kol: salıncaktan dingile dümdüz inen derin kol, dingille aynı eksende döner; ucunda iki yanı saran yuvarlak kulak, solda fren ayağı."""
    s = M.Part('stay'); tip = S.cyl(X(ax, .0893), X(ax, .0968), .0195, round_=.0012); eye = S.cyl(X(P3, .0338), X(P3, .0430), .0160, round_=.0012); U.koy(s, S.union(SS, tip, S.slab(K.zarf((-440, 9, 21), (-416, 36, 17)), .0885, .0962, .002), eye, k=.007), 'paint', .0018, half=False, both=True)
    c, u, t = post_ears(o, META['caliper']); x = c[0][0]; root = [p(-372, 92, 0), p(-432, 52, 0)]
    ribs = fil([F.hull2([(c[0] - u * .0080, .0070), (root[0], .0085)]), F.hull2([(c[1] - u * .0050, .0066), (root[1], .0090)]), F.chain2([(c[1] - u * .0080, .0045), ((c[0] + c[1]) / 2 - u * .0170, .0046), (c[0] - u * .0120, .0055)])], .0060)
    ears = [S.cyl(q - u * .013, q, .0078, round_=.0007) for q in c]; s.add(Q.solid(S.cut(S.union(S.slab(ribs, x - .0066, x + .0150, .0016), *ears, k=.003), *[S.cyl(q - u * .012, q + u * .01, .0031) for q in c], k=.0004), .0012), 'paint')
    Q.pivot(s, P3, .0430, .0125); s.both(M.rod(X(P3, .0305), X(P3, .0345), .0080, seg=20), 'steel', 1); s.add(M.rod(X(ax, -.0950), X(ax, .0950), .0060, seg=16), 'steel', 1)
    for e in (1, -1): s.add(M.lathe([(.0172, -.0010), (.0172, .0010), (.0160, .0026), (.0108, .0026), (.0098, .0012), (.0060, .0012)], X(ax, e * .0968), (e, 0, 0), 36), 'ano'); s.add(M.bolt(X(ax, e * .0972), (e, 0, 0), .0096, h=.0024, hexr=.0038, kind='dome' if e > 0 else 'flat', seg=20), 'steel')
    s.add(M.ring(X(ax, .0966), X(ax, .0972), .0186, .0174, 36, .0002), 'steel', 2); return s


def rock():
    """Dövme salıncak: arkada maşa, ortada direk, önde amortisör. Dış yüzünde kenarı izleyen derin cep, arkada boydan boya pencere, altta amortisöre dönen omuz."""
    r = M.Part('rock'); y = K.yz; out = y((-74, 262, 16), (-60, 283, 10), (-8, 300, 60), (42, 314, 60), (76, 317, 24), (106, 306, 16), (110, 294, 13), (97, 283, 12), (74, 276, 10), (54, 262, 12), (47, 246, 14), (30, 238, 14), (17, 247, 16), (-8, 253, 40), (-38, 249, 14), (-60, 244, 16))
    win = y((-31, 286, 4), (-13, 291, 4), (-10, 264, 4), (-24, 263, 4)); cep = y((-6, 291, 4), (38, 304, 40), (74, 308, 12), (86, 301, 5), (62, 281, 6), (44, 273, 12), (33, 277, 8), (16, 268, 10), (-4, 264, 4))
    g = lambda c, k: S.cut(S.union(S.slab(out, .0192, .0300, .0022), *[S.cyl(X(q, .0170), X(q, xo), rr, round_=.0012) for q, rr, xo in ((P4, .0185, .0312), (P3, .0150, .0318), (P5, .0138, .0312))], k=.0025), S.slab(win, 0, .1, .0004), *([S.slab(cep, .0262, .05, .0006)] if c else []), k=k)
    U.koy(r, g(True, .0012), 'link', .0014, half=False, both=True, uzak=g(False, .0008)); Q.pivot(r, P4, .0312, .0148); Q.pivot(r, P5, .0310, .0108); r.both(M.rod(X(P5, .0143), X(P5, .0202), .0100, seg=22), 'ano', 3)
    r.add(U.ag(S.slab(y((-30, 262, 6), (4, 274, 8), (6, 262, 6), (-26, 254, 6)), -.0200, .0200, .003), .0020), 'link', 0); return r   # iki plakayı bağlayan kutu


PORT = {}; PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock}; OCCLUDERS = U.golgeler; FAR = U.uzak_golge
def _port(e): c, n = U.yuzde(S.union(TT, GUS, DT, k=.004), 424, 566, o.bb, e); return [F.vec(c + n * .0012), F.vec(V(e * .72, .10, .62))]
# ports: hortumun kadroya girdiği nokta ve dış yön; exit: arkada çıktığı kemik, nokta, yön; caliper: arka kaliperin dingile göre açısı; post: sele borusu ağzı; shock: gövdenin bağlı olduğu uç, haznenin yanı (+1: öne)
META = {'caliper': 1.30, 'caliperBone': 'stay', 'post': {'r': .0154, 'top': F.vec(TOP + SDIR * .001), 'dir': F.vec(SDIR)}, 'shock': {'body': 'P5', 'pig': 1}}
META |= {'ports': {'rear': _port(1), 'gear': _port(-1)}, 'exit': {'rear': ['stay', F.vec(p(-330, 128, 84)), [.35, .60, -.72]], 'gear': ['arm', F.vec(p(-372, 12, -86)), [-.42, -.12, -.90]]}}
LOOK = {'paint': ('#17181a', .22, 0, 1), 'paintB': ('#d9dbe0', .4, 0, 1), 'weld': ('#141517', .3, 0, .8), 'anoC': ('#1a1b1e', .32, .85, 0)}
VIEWS = lambda: F.side_views(o)
