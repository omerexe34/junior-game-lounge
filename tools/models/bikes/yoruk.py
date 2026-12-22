"""Yörük: sert kullanıma göre kurulmuş 29 inç hardtail (150 mm çatal). Köşeli hidroform borular, boğazda dövme takviye, lastiğe yer açan kırık sele borusu,
CNC işlenmiş orta göbek yokesi, solu yüksek sağı alçak kısa maşalar, vurgu renkli sürgülü dropoutlar, içten geçen kablolar."""
import numpy as np
import shapely
from jf import sdf as S, mesh as M, frame as F
from jf.frame import X
from bikes.marti import Hidro, boru, bukum, kati, kaynak, kafa, halka_dikis, kablo_agzi, agiz_yeri, koruma, cep, silu, pencere, suluk, rozet, yumusat, yarik
from bikes.marti import gobek_kapak, kulak_yuzu, kur, HALF

ID = 'yoruk'; o = F.load(ID); b, h = o.b, o.h; L = o.head; ax = o.axR
dr = lambda y, z, x=0.0: ax + np.array([x, y, z])  # dingile göre nokta
R0, R1, RM = 0.0292, 0.0250, (.0272, .0262, .0232)
UST = b(.42, -.11); DIR = M.unit(np.array([0, .155, -.055])); st = lambda y, z=0.0, x=0.0: UST + DIR * ((y - .42) / DIR[1]) + np.array([x, 0, z])

DT = Hidro([h(.037), h(.0355, -.052), h(.0262, -.098), b(.405, .315), b(.225, .180), b(.095, .080), b(.012, .014)],
    [(0, .050), (.13, .054), (.5, .060), (.85, .068), (1, .070)], [(0, .0285), (.15, .0275), (.5, .0245), (1, .0220)],
    [(0, .0285), (.15, .0275), (.5, .0265), (1, .0225)], eu=[(0, 2.2), (.2, 2.8), (1, 3.4)], ea=[(0, 2.2), (.2, 3.0), (1, 3.8)],
    tap=[(0, 0), (.3, -.10), (1, 0)], kir=[(0, 2), (.10, 1.8), (.25, 1.46), (.8, 1.46), (1, 1.6)], n=160)
TT = Hidro([h(L - .024), h(L - .028, -.050), b(.522, .270), b(.412, .070), b(.352, -.044), st(.3370, .0040)],
    [(0, .044), (.15, .043), (.5, .041), (.92, .034), (1, .031)], [(0, .0205), (.15, .0180), (.6, .0150), (1, .0155)],
    [(0, .0205), (.15, .0200), (.6, .0185), (1, .0165)], eu=[(0, 2.1), (.2, 3.0), (.85, 3.0), (1, 2.3)], ea=[(0, 2.1), (.2, 2.6), (1, 2.3)],
    tap=[(0, 0), (.25, .20), (.8, .18), (1, 0)], kir=[(0, 2), (.12, 1.8), (.25, 1.5), (.8, 1.5), (.95, 1.9), (1, 2)], n=150)
ST = boru([b(.004, .0020), b(.050, .0062), b(.095, .0030), st(.150), st(.20), st(.30), st(.4240)],
    [(0, .046), (.15, .040), (.35, .0350), (.90, .0350), (.94, .0368), (1, .0368)],
    [(0, .036), (.2, .034), (.35, .0350), (.90, .0350), (.94, .0368), (1, .0368)], [(0, 2.8), (.3, 2.0), (1, 2.0)], n=150)
SHELL = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0222, round_=.0014)
XS, XA, XB, XH = .0740, .0775, .0830, .0895  # sürgünün iç yüzü, kadro levhasının iç ve dış yüzü, aktarıcı kulağının dış yüzü
KAL = .30
UA, UB = M.unit(np.array([.643, .766])), M.unit(np.array([-.105, .9945]))  # dropout kolları: üst ve alt maşa yönü
A, B = (lambda r, x=0.0: dr(*(UA * r), x)), (lambda r, x=0.0: dr(*(UB * r), x))
XM = (XA + XB) / 2
SS = boru(bukum([b(.2870, -.0650, .0170), b(.2580, -.1135, .0480), b(.1722, -.2750, .0610), A(.140, XM), A(.114, XM)], [.075, .11, .06], 150),
    [(0, .0170), (.22, .0150), (.8, .0140), (.93, .0125), (.98, .0110), (1, .0080)],
    [(0, .0215), (.25, .0225), (.75, .0215), (.93, .0190), (.98, .0168), (1, .0130)], [(0, 2.4), (.3, 3.0), (1, 2.8)], n=360, flat=False)
# Alt maşalar bakışık değil: sol yüksek ve etli, sağ alçak ve aynakolla lastik arasından geçen ince-yüksek kesit.
_K = ([(0, .0165), (.55, .0160), (.90, .0125), (.98, .0108), (1, .0080)], [(0, 3.0), (.5, 2.7), (1, 2.6)])
CSL = boru([b(.0120, -.090, .0497), b(.0165, -.140, .0508), b(.0225, -.188, .0517), b(.0285, -.225, .0562), b(.0350, -.268, .0705), B(.134, XM - .0010),
    B(.114, XM)], _K[0], [(0, .0290), (.5, .0240), (.9, .0195), (.98, .0170), (1, .0130)], _K[1], n=320, flat=False)
CSR = boru([b(-.0040, -.090, -.0475), b(-.0045, -.140, -.0502), b(.0025, -.188, -.0514), b(.0125, -.225, -.0562), b(.0275, -.268, -.0705),
    B(.134, -XM + .0010), B(.114, -XM)], _K[0], [(0, .0330), (.5, .0260), (.9, .0200), (.98, .0170), (1, .0130)], _K[1], n=320, flat=False)
YL = boru([b(.0050, -.012, .0290), b(.0065, -.030, .0385), b(.0085, -.053, .0468), b(.0105, -.075, .0486), b(.0122, -.097, .0498)],
    [(0, .024), (.45, .0180), (1, .0175)], [(0, .036), (.5, .034), (1, .030)], [(0, 4.5), (.8, 4.0), (1, 3.0)], n=90, flat=False)
YR = boru([b(-.0010, -.012, -.0300), b(-.0025, -.030, -.0392), b(-.0040, -.052, -.0443), b(-.0040, -.072, -.0454), b(-.0040, -.097, -.0478)],
    [(0, .020), (.35, .0115), (.7, .0110), (1, .0160)], [(0, .038), (.4, .042), (.75, .040), (1, .034)], [(0, 4.5), (.8, 4.0), (1, 3.0)], n=90, flat=False)


# Kablo ağızları: sol önde arka fren + sele borusu, sağ önde aktarıcı; arkada fren sol alt maşadan, aktarıcı sağ maşanın ucundan çıkar.
AGIZ = [((DT, .150, -6), dict(cift=True)), ((DT, .150, 186), dict(r=.0022)), ((CSL, .56, -72), dict(one=False, egim=20)),
    ((CSR, .80, -104), dict(one=False, r=.0022, egim=20))]


def govde(f):
    """Ön üçgen ve düşük bağlanan üst maşalar (bakışık)."""
    HT, HTs = kafa(o, R0, R1, RM, .015, .013); yz = lambda *P: shapely.Polygon([q[1:] for q in P]); sd, stt, ss = silu(DT), silu(TT), silu(ST)
    levha = shapely.unary_union([sd, stt]).buffer(.0225, quad_segs=24).buffer(-.0225, quad_segs=24).intersection(shapely.box(-9, h(.03)[2] - .16, 9, 9)).buffer(.0004)
    # boğaz takviyesi: arka kenarı içbükey, pencereli levha
    bogaz = S.cut(S.slab(levha, -.0040, .0040, .0022), S.slab(pencere(levha, (sd, stt), .0085, .0060, .0040), -.02, .02), k=.0030)
    # uzun sele borusunu tutan küçük takviye
    sirt = yumusat(yz(st(.335), st(.398), st(.398, .017), TT.surf(.865, -np.pi / 2), TT.at(.865)[0]), .012)
    kus = S.cut(S.slab(sirt, -.0036, .0036, .0020), S.slab(pencere(sirt.union(ss).union(stt), (ss, stt), .0070, .0055, .0032), -.02, .02), k=.0028)
    on = S.union(HTs, DT, TT, bogaz, k=.005); orta = S.union(S.union(TT, ST, kus, k=.004), S.union(DT, ST, SHELL, k=.007), S.union(SS, ST, k=.0045))
    delik = [S.cyl(X(o.bb, -.06), X(o.bb, .06), .0180), S.cyl(st(.392), st(.45), .0158), S.cyl(h(-.02), h(L + .02), .0195)]
    f.add(kati(S.cut(S.union(on, orta), *delik, k=.0006), .0018, half=True), 'paint')


def arka(f):
    """CNC yoke ve alt maşalar: tek katı, bakışık değil. Yoke orta göbeğe kaynaklı; ortası boşaltılmış, sol kolunda freze cebi var."""
    blok = S.cut(S.box(b(.0015, -.030, -.0010), (.0385, .0185, .0190), None, .0045), S.cyl(b(-.05, -.0905), b(.05, -.0905), .0435), k=.0025)
    bosluk = S.union(S.cyl(b(-.05, -.0335, .0130), b(.05, -.0335, .0130), .0052), S.cyl(b(-.05, -.0335, -.0130), b(.05, -.0335, -.0130), .0052),
        S.box(b(0, -.0335), (.0130, .05, .0052)))
    cp = cep(F.chain2([(b(.0072, -.036), .0078), (b(.0100, -.062), .0088), (b(.0116, -.083), .0068)]), YL, .0032)
    ust = cep(F.chain2([(b(-.0030, -.040), .0110), (b(-.0040, -.074), .0100)]), YR, .0018, -1)
    yoke = S.cut(S.union(blok, YL, YR, k=.004), bosluk, cp, ust, k=.0018); gobek = S.inter(SHELL.grow(-.0003), S.box(b(0, -.030), (.05, .05, .034)))
    f.add(kati(S.cut(S.union(yoke, gobek, k=.004), S.cyl(X(o.bb, -.06), X(o.bb, .06), .0180), k=.0006), .0011), 'paint')
    for q in (CSL, CSR): f.add(kati(q, .0017), 'paint')  # ek yeri kaynak halkasının altında kalır


def uclar(f):
    """Sürgülü dropout: kadrodaki yarıklı levha, içinde CNC sürgü (solda fren kulakları, sağda aktarıcı kulağı), sıkma cıvataları, gergi vidası, 12 mm mil."""
    dis = yumusat(shapely.unary_union([F.hull2([(ax - np.array([0, *UB]) * .0085, .0202), (ax + np.array([0, *UB]) * .0095, .0215)]),
        F.chain2([(ax, .0215), (A(.050), .0115), (A(.126), .0066)]), F.chain2([(ax, .0215), (B(.052), .0115), (B(.126), .0070)]),
        F.hull2([(A(.050), .008), (B(.052), .008), (ax, .012)])]), .013, .003)
    d = np.array([0, *UB]); pen = F.hull2([(ax - d * .0085, .0140), (ax + d * .0095, .0140)]); civ = (A(.0440), B(.0475))
    yar = [F.hull2([(c - d * .0065, .0034), (c + d * .0065, .0034)]) for c in civ]
    f.both(M.plate(dis.difference(shapely.unary_union([pen, *yar])), XA, XB, .0008, res=.0020), 'paint')
    # sürgü: iç flanş + pencereden geçen göbek
    u, t = np.array([0, np.sin(KAL), np.cos(KAL)]), np.array([0, np.cos(KAL), -np.sin(KAL)]); c = [u * .0815 + t * .037 * e for e in (1, -1)]
    gob = S.union(S.slab(F.hull2([(ax - d * .0030, .0130), (ax + d * .0030, .0130)]), XS, XB + .0004, .0008)); kol = lambda q: F.hull2([(ax, .0170), (q, .0092)])
    ic = yumusat(shapely.unary_union([F.disc2(ax, .0185), kol(civ[0]), kol(civ[1]), F.hull2([(civ[0], .0085), (ax + c[0] * .86, .0080)]),
        F.hull2([(civ[1], .0085), (ax + c[1] * .86, .0080)]), F.hull2([(civ[0], .0070), (civ[1], .0070), (ax, .010)])]), .010, .002)
    del_ = [S.cyl(X(ax, .05), X(ax, .10), .0061)] + [S.cyl(X(q, .05), X(q, .10), .0026) for q in civ]
    sol = S.union(S.union(S.slab(ic, XS, XA - .0003, .0008), gob, k=.0010), F.post_mount(o, KAL,
        [X(ax + c[0] * .78, XS + .0015), X(ax + c[1] * .80, XS + .0015)]), k=.003)
    f.add(kati(S.cut(sol, *del_, k=.0005), .0010), 'anoC')
    mil, oy = F.disc2(ax, .0061), [F.disc2(q, .0026) for q in civ]
    icr = yumusat(shapely.unary_union([F.disc2(ax, .0185), kol(civ[0]), kol(civ[1]), F.hull2([(civ[0], .0070), (civ[1], .0070), (ax, .010)])]), .010,
        .002).difference(shapely.unary_union([mil, *oy]))
    f.add(M.mirror(M.plate(icr, XS, XA - .0003, .0008, res=.0020)), 'anoC')
    f.add(M.mirror(M.plate(F.hull2([(ax - d * .0030, .0130), (ax + d * .0030, .0130)]).difference(mil), XA - .0010, XB + .0004, .0008, res=.0020)), 'anoC')
    km = dr(-.027, .010)
    hang = yumusat(shapely.unary_union([F.disc2(ax, .0128), F.hull2([(ax, .0105), (dr(-.014, .0060), .0082)]),
        F.hull2([(dr(-.014, .0060), .0072), (km, .0080)])]), .005).difference(F.disc2(ax, .0061))
    f.add(M.plate(hang.difference(F.disc2(km, .0048)), -XH, -(XB + .0006), .0008), 'ano')
    f.add(M.lathe([(.0074, 0), (.0074, .0068), (.0069, .0073), (.0046, .0073), (.0046, .0030)], X(km, -(XB + .0002 - .0006)), (-1, 0, 0), 24), 'ano', 1)
    for e in (1, -1):
        for q in civ:
            f.add(M.ring(X(q, e * (XB - .0002)), X(q, e * (XB + .0014)), .0078, .0030, 24, .0003), 'steel', 2)
            f.add(M.lathe([(.0076, 0), (.0076, .0012), (.0030, .0012)], X(q, e * XB), (e, 0, 0), 12), 'steel', 6)
            f.add(M.bolt(X(q, e * (XB + .0014)), (e, 0, 0), .0050, h=.0040, kind='cap', seg=18), 'ano', 1)
        g = X(ax, e * XM) + d * .0440; n = d; f.add(M.rod(g - n * .022, g + n * .0060, .0019, seg=12), 'steel', 2)
        f.add(M.hexa(g + n * .0002, n, .0042, .0032), 'steel', 2)
        f.add(M.bolt(g + n * .0055, n, .0030, h=.0028, kind='cap', seg=14), 'steel', 2)
    f.add(M.rod(X(ax, -.0905), X(ax, XB + .001), .0060, seg=20), 'steel')
    f.add(M.bolt(X(ax, XB + .0004), (1, 0, 0), .0098, h=.0042, hexr=.0034, kind='dome'), 'ano')
    f.add(M.lathe([(.0098, -.0004), (.0098, .0009), (.0090, .0016), (.0058, .0016)], X(ax, -XH), (-1, 0, 0), 26), 'ano')
    kulak_yuzu(f, o, KAL)


def dikisler(f):
    """TIG dikişleri: ön üçgen, sele borusu, yoke, maşa ekleri ve dropout dilleri."""
    HT, _ = kafa(o, R0, R1, RM, .015, .013); on = lambda c: c[2] > o.bb[2] + .004
    lev = S.slab(shapely.unary_union([F.hull2([(A(.08), .0092), (A(.126), .0066)]), F.hull2([(B(.08), .0092), (B(.126), .0070)])]), XA, XB, .0011)
    yoke = S.union(S.box(b(.0015, -.030, -.0010), (.0385, .0185, .0190), None, .0045), YL, YR, k=.004)
    for P, Q, r, kp, lod, ayna in ((HT, DT, .0032, None, 1, 0), (HT, TT, .0030, None, 1, 0), (ST, TT, .0028, None, 2, 0), (SHELL, DT, .0030, on, 2, 0),
            (DT, ST, .0030, None, 2, 0), (SHELL, yoke, .0028, lambda c: abs(c[0]) < .0345, 2, 0), (ST, SS, .0024, None, 2, 1), (SS, lev, .0022, None, 2, 1),
            (CSL, lev, .0022, None, 2, 0), (CSR, S.slab(F.hull2([(B(.08), .0092), (B(.126), .0070)]), -XB, -XA, .0011), .0022, None, 2, 0)):
        w = kaynak(P, Q, r=r, pitch=.0034, keep=kp)
        if w: f.add(w, 'weld', lod); ayna and f.add(M.mirror(w), 'weld', lod)
    halka_dikis(f, CSL, .035, .0026); halka_dikis(f, CSR, .035, .0026)


# koçboynuzu kilim motifi
KOC = shapely.unary_union([shapely.LineString([(0, -5.2), (0, 2.6), (e * 1.4, 5.4), (e * 4.2, 6.4), (e * 6.9, 5.0), (e * 7.4, 2.2), (e * 5.7, .5),
    (e * 3.9, 1.3), (e * 4.1, 3.1)]).buffer(.72, quad_segs=6) for e in (1, -1)] + [shapely.Polygon([(0, -10.2), (2.5, -7.4), (0, -4.6), (-2.5, -7.4)])])


def donanim(f):
    """Kapaklar, koruma lastikleri, kelepçe, matara yuvaları, zincir kılavuzu kulakları."""
    F.headset(f, o, R0, R1, 'anoC'); gobek_kapak(f, o, HALF, .0222); F.seat_clamp(f, st(.4080), st(.4215), .0184); yarik(f, ST, .875, .905)
    for q in AGIZ: kablo_agzi(f, *q[0], **q[1])
    suluk(f, DT, .47, adet=3); suluk(f, TT, .50, 90); rozet(f, o, .0252, KOC, .062)
    f.add(koruma(DT, .50, .935, 36, 144, .0026, kol=9), 'rubber'); f.add(koruma(CSR, .05, .74, -128, -38, .0020, .0014, .0190), 'rubber')
    for k in range(3):  # zincir kılavuzu kulakları (sağ)
        t = np.radians(-104 + 74 * k); q = o.bb + np.array([0, np.sin(t), np.cos(t)]) * .0275
        f.add(M.plate(F.hull2([(q, .0052), (o.bb + (q - o.bb) * .7, .009)]).difference(F.disc2(q, .0024)), -HALF, -HALF + .0045, .0005), 'paint', 2)


BORULAR = [kafa(o, R0, R1, RM)[0], DT, TT, ST, SHELL, SS.mirror(), CSL, CSR]
SECTIONS = {'govde': govde, 'arka': arka, 'uclar': uclar, 'dikisler': dikisler, 'donanim': donanim}


def frame(): return kur(SECTIONS, BORULAR, HAFIF)


PARTS = {'frame': frame}; HAFIF, BAKE = 1.00, {'scale': 0.87}  # vitrin ön sadeleştirmesi, bütün düzeylerin hata ölçeği
_A = [agiz_yeri(q[0][0], q[0][1], q[0][2], **q[1]) for q in AGIZ]; _v = lambda q: [F.vec(q[0]), F.vec(q[1])]
KULAK = X(dr(-.027, .010), -XH - .0006)  # aktarıcı cıvatasının oturduğu dış yüz
META = {'ports': {'rear': _v(_A[0][1]), 'drop': _v(_A[0][0]), 'gear': _v(_A[1][0])},
    'exit': {'rear': ['frame', *_v(_A[2][0])], 'gear': ['frame', *_v(_A[3][0])]}, 'caliper': KAL, 'caliperBone': 'frame', 'hanger': F.vec(KULAK),
    'post': {'r': .0158, 'top': F.vec(st(.4240)), 'dir': F.vec(DIR)}}
LOOK = {'paint': ('#57633f', .4, 0, 1), 'paintB': ('#e08a2e', .4, 0, 1), 'weld': ('#57633f', .5, 0, .6), 'anoC': ('#e08a2e', .32, .85, 0)}
VIEWS = lambda: F.side_views(o)
