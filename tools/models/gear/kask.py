"""Tam kasklar: rampa (köşeli downhill kaskı), d4, anayol, acik. Hepsi 'head' kemiğine bağlı, bağlama uzayında (docs/MODELLER.md "Kask"); yontma aracı jf/heykel.py, ortak işler gear/kabuk.py.
Her kalıp tarif(lv) işlevidir: kabuk ve siperlik ayrı katı; ayrıntı düzeyle azalır (1 yakın, 2 orta, 3 uzak). Çizgiler yan görünüşte yazılır; F noktaları bir ürün fotoğrafının pikselidir (1 px = 1,05 mm)."""
import numpy as np
from gear import kabuk as K, yuz
from gear.gozluk import KH, KULAK
from jf import heykel as Y, mesh as M
from jf.soft import SPart

YAZI = ((.01, .335, .48, .15), (.01, .175, .48, .15), (.01, .015, .48, .15))  # yazı kareleri
SIPER = (.51, .51, .48, .48); SU, SZ = .125, (.03, .275)  # siperliğin karesi: üstten görünüş, enine ±SU, boyuna SZ
O = .00105
def F(*q): return [((a - 150.8) * O, 1.6925 - (b - 174) * O) for a, b in q]
def Fz(px): return (px - 150.8) * O
def Fy(py): return 1.6925 - (py - 174) * O
def hat(pts):
    """Yan görünüşte çizilen çizgi: z -> y (dışında sabit)."""
    from scipy.interpolate import PchipInterpolator
    q = np.array(F(*pts)); q = q[np.argsort(q[:, 0])]; g = PchipInterpolator(q[:, 0], q[:, 1]); return lambda z: g(np.clip(z, q[0, 0], q[-1, 0]))
def kirik(pts): q = np.array(pts, float); return lambda a: np.interp(a, q[:, 0], q[:, 1])
def sirt(d, off): return -(d + off)  # yüzeyin off altındaki katman: cikar(d, max(bölge, sirt(d, off))) bölgeyi off kadar oyar
BOYA, METRE = lambda v, s: K.uv_disk(K.flat2(v)), lambda v, s: K.MD(v)
UST = lambda v, s: K.ustten_uv(SIPER, v, SU, SZ)
def etiketler(yazi=(), **ek): return {**{k: (k, BOYA) for k in ('shell', 'shellB', 'shellC', 'shellD', 'shellE', 'shellF', 'amblem', 'amblemB')}, **{k: (k, None) for k in ('rubber', 'dark', 'liner', 'vida', 'pad', 'plastic')}, 'mesh': ('mesh', METRE), **{f'yazi{i}': (d['mat'], lambda v, s, d=d: K.yazi_uv(d, v, s)) for i, d in enumerate(yazi)}, **ek}


# ---------------------------------------------------------------- ROX RAMPART
C0, C2 = F((194, 214))[0], F((60, 203))[0]
_a = lambda *q: [((u - 88) * .205, (v - 100) * .205) for u, v in q]  # ROX kaya kıymığı: src/models/marks.js 'shard' ile aynı çizim (200 birim = 41 mm)
AMBLEM_R = [_a((0, 58), (62, 128), (150, 200), (104, 92)), _a((150, 200), (176, 104), (128, 0), (104, 92)), _a((128, 0), (44, 6), (0, 58), (104, 92))]  # üç yüz (mm; ileri, yukarı)
def amblem_yuz(c, bos=.8):
    """Kaya kıymığının yüzleri: yan görünüşte çokgenler (m). Yüzlerin arası bos (mm) kadar açılır; None: tek parça dış çizgi (uzak düzey)."""
    import shapely
    P = [shapely.Polygon(q) for q in AMBLEM_R]; P = [shapely.unary_union(P)] if bos is None else [q.buffer(-bos, join_style='mitre') for q in P]; return [np.array(q.exterior.coords)[:-1] * 1e-3 + c for q in P]
def amblem(c, bos=.8): G = [Y.cokgen('yan', q, ham=True) for q in amblem_yuz(c, bos)]; return lambda p: np.minimum.reduce([g(p) for g in G])
def yazili(yazi, lv):
    """Kalıbın yazı kareleri: bu düzeyde görünenler için (kesme çizgileri, boya kuralları)."""
    L = [(i, d) for i, d in enumerate(yazi) if lv <= d.get('lv', 2)]; return [lambda p, d=d: K.yazi_icinde(d, p) for _, d in L], [(f'yazi{i}', lambda p, n, d=d: (K.yazi_icinde(d, p) < 0) & d.get('kosul', lambda p: True)(p)) for i, d in L]
_r = {}
RAMPA_YAZI = (dict(c=F((234.5, 283.5))[0], aci=-17, en=.0215, boy=.0067, kare=YAZI[2], mat='label', ne='model', lv=1), dict(yon='arka', c=(0, 1.7105), en=.0480, boy=.0150, kare=YAZI[1], mat='shell', ne='marka'))
def rampa_govde():
    if _r: return _r['f']
    P = F((186, 87), (150, 89.5), (120, 98), (98, 110), (82, 124), (72, 139), (62, 165), (45, 205), (50, 225), (55, 243), (60, 262), (72, 295), (100, 335), (150, 365), (200, 378), (250, 370), (285, 335), (298, 290), (302, 240), (300, 200), (294, 165), (282, 135), (262, 110), (230, 93))
    a, b = Y.govde(P, C0, .1180, 2.35, keskin=(7,)), Y.govde(P[:6] + F((60, 168), (48, 205), (50, 228)) + P[9:], C0, .1180, 2.35)  # ensedeki kırık yana doğru sönüyor
    c = Y.govde(F((361, 261), (383, 283), (363, 313), (372, 352), (362, 374), (300, 440), (200, 470), (60, 420), (-20, 300), (-40, 203), (0, 120), (60, 100), (200, 110), (300, 150), (345, 215)), C2, .1205, 2.3, keskin=(0, 1, 2, 3))
    def f(p): k = Y.yumrampa(p[:, 2], Fz(50), Fz(105)); return Y.yumusak(a(p) * (1 - k) + b(p) * k, np.maximum(c(p), Fz(175) - p[:, 2]), .010)
    _r.update(f=f, cene=c); return f
def egik(f, q, aci):
    """Fotoğraf noktalarını kabuğun üstüne indirir, aci derece dönmüş bakışın noktaları olarak verir (heykel.don ile okunur)."""
    q = np.array(F(*q)); t = np.radians(aci); return np.stack([Y.en(f, q[:, 0], q[:, 1]) * np.sin(t) + q[:, 0] * np.cos(t), q[:, 1]], 1)
def ustu(a, b):
    """a -> b doğrusunun üstünde kalan yükseklik (iki boyutta; m)."""
    a, b = np.array(a), np.array(b); e = (b - a) / np.hypot(*(b - a)); e = e if e[0] > 0 else -e; return lambda p: (p[:, 1] - a[1]) * e[0] - (p[:, 2] - a[0]) * e[1]
BLADE = 48  # arka köşedeki yarıkların bakış açısı
def rampa(lv):
    kutle = rampa_govde(); cene = _r['cene']; h = (.00125, .0020, .0032)[lv - 1]; pah = lambda v: v if v >= 1.2 * h else 0.; yakin, orta = np.bool_(lv == 1), lv == 2; B = lambda q, r=.0008, r2=None: Y.cokgen('yan', F(*q), r if yakin else 0, r2 if yakin else None)  # uzakta yarıklar oyuk değil düz koyu yüzdür; ortada sade ağa kazınır (oy)
    dam_y = hat([(88, 104.5), (100, 99), (112, 95), (130, 90.5), (150, 86.5), (170, 84), (186, 83), (213, 83), (225, 85.5), (240, 90), (255, 96), (264, 101), (300, 125)]); ken_y = hat([(88, 105.5), (110, 104), (140, 100), (160, 98), (180, 96.5), (210, 97), (224, 99.5), (264, 115), (300, 140)]); ken_x = kirik([(Fz(88), .048), (Fz(112), .056), (Fz(150), .064), (Fz(186), .066), (Fz(224), .060), (Fz(264), .050)])
    alt = B([(-100, 268), (56, 268), (67, 282), (80, 297), (95, 306), (108, 311), (140, 319), (166, 324), (200, 330.5), (240, 339), (280, 349), (330, 361), (358, 367.5), (420, 382), (420, 700), (-100, 700)], 0); kanat = B([(40, 117), (88, 117), (95, 122), (112, 130), (126, 140), (150, 190), (40, 190)], 0)
    port_d = B([(241, 206), (243.5, 197), (250, 190.5), (262, 185.5), (296, 173.5), (326, 160.5), (332, 150), (460, 140), (460, 262), (361, 262), (340, 277), (327, 284), (318, 284), (300, 277), (253, 259), (246, 250), (243.5, 240), (242, 220)], .001, .002)
    port_i = B([(242.5, 206), (245, 197.5), (251.5, 192), (263, 187), (297, 175), (327, 162), (333, 150), (460, 140), (460, 259), (354, 259.5), (335, 266.5), (313, 273), (290, 265), (254, 250), (248, 243), (245, 235), (243.5, 218)], .001, .002)
    ic0 = Y.govde([(.045, 1.757), (-.04, 1.735), (-.078, 1.66), (-.066, 1.58), (-.05, 1.45), (.05, 1.40), (.13, 1.45), (.150, 1.56), (.156, 1.655), (.151, 1.688), (.130, 1.700), (.108, 1.732)], (.045, 1.640), .0965, 2.3); bosluk = lambda p: np.minimum(ic0(p), np.maximum(cene(p) + .021, .10 - p[:, 2]))  # alında raf yapar: alın pedi deriyi dik keser
    # arka köşedeki iki yarık: içine doğru derinleşen kepçe yarığın orta çizgisinde biter, dış dudak keskin kalır
    U, A = egik(kutle, [(64, 181.5), (78, 185.5), (87.5, 175), (104, 159), (119.5, 145), (112, 143), (104, 146.5), (92, 153.5), (80.5, 163), (71, 172)], BLADE), egik(kutle, [(63, 228), (71, 230.5), (79, 242.5), (93, 257), (108, 270.5), (97, 269), (87, 262), (73.5, 250), (67, 241.5)], BLADE); yarik = lambda q, r=.0008: Y.don(Y.cokgen('yan', q, r if yakin else 0), BLADE); ust_yarik, alt_yarik = yarik(U), yarik(A)
    ust_kepce = yarik(np.vstack([egik(kutle, [(50, 178), (71, 179), (83, 171), (98, 156.5), (115, 144.5), (122, 143), (121, 138.5), (104, 137), (88, 143), (72, 156), (52, 168)], BLADE), [[-.10, Fy(160)], [-.10, Fy(178)]]]), .002); alt_kepce = yarik(np.vstack([egik(kutle, [(52, 228), (67, 230), (76, 246), (90, 259.5), (107, 270), (112, 277), (98, 277), (80, 268), (66, 254), (52, 240)], BLADE), [[-.10, Fy(245)], [-.10, Fy(228)]]]), .002)
    l_e = (A[4] - A[0]) / np.hypot(*(A[4] - A[0])); l_ust, l_alt = Y.don(ustu(U[8], U[5]), BLADE), Y.don(ustu(A[0], A[4]), BLADE); l_boy = Y.don(lambda p: (p[:, 2] - A[0][0]) * l_e[0] + (p[:, 1] - A[0][1]) * l_e[1], BLADE); l_uc = float((A[4] - A[0]) @ l_e) + .005; ense = Y.cokgen('on', [(-.1, 1.6040), (.0120, 1.6034), (.0252, 1.5992), (.0368, 1.5940), (.0476, 1.5860), (.0565, 1.5760), (.0620, 1.5660), (.0690, 1.5602), (.0755, 1.5560), (.0800, 1.5470), (.0800, 1.40), (-.1, 1.40)], .002 if yakin else 0)
    # yanak: filenin çerçevesi yüzle bir, köşe açıklığı dışarıdan içeri eğimli tekne; burun köşesinde öne bakan düz yüz
    file_p, kose_cp, kose_p = [(195.2, 274.3), (205, 271.5), (227, 272.5), (255, 282), (280, 293), (295, 299), (273, 309.5), (248, 313), (218.5, 307.5), (207.5, 294)], [(246, 324.5), (300, 303), (316, 303.5), (331, 307), (343, 319.5), (354, 350)], [(288.5, 323.5), (314, 308.8), (327.5, 310.8), (337.5, 322), (341, 331), (338, 336), (301.5, 331.5)]; FILE_, KOSE_C, KOSE = F(*file_p), F(*kose_cp), F(*kose_p); file_, kose_c, kose = B(file_p), B(kose_cp, 0), B(kose_p); BURUN = egik(kutle, [(340, 292.5), (350, 285), (364.5, 278.5), (368, 280.5), (351.5, 299)], -38); burun = Y.don(Y.cokgen('yan', BURUN, .0008 if yakin else 0), -38)
    L_a = kirik([(Fz(a), Fy(b)) for a, b in ((180, 258.5), (194, 262.7), (250, 277.8), (301, 293), (343, 306.5), (364.3, 312.4), (420, 312.4))]); y_a = lambda p: (p[:, 1] - L_a(p[:, 2])) * .961; blok = B([(311, 270), (323.5, 287), (352.7, 302.5), (364.3, 312.4), (460, 312.4), (460, 180), (311, 180)], 0); q0, n0 = np.array([.0441, 1.5807, .2281]), np.array([.646, -.422, .635]); on_yuz = lambda p: (np.abs(p[:, 0]) - q0[0]) * n0[0] + (p[:, 1] - q0[1]) * n0[1] + (p[:, 2] - q0[2]) * n0[2]
    pen_p = [(208, 130), (262, 127), (272, 130), (231, 153), (201, 148)]; PEN_IC, pen_ic = F(*pen_p), B(pen_p); ALIN = [(-.02, 1.7270), (.0145, 1.7270), (.0180, 1.7440), (-.02, 1.7440)], [(.0230, 1.7268), (.0490, 1.7255), (.0590, 1.7420), (.0268, 1.7438)]; alin = [Y.cokgen('on', q, .0012 if yakin else 0) for q in ALIN]; alin_ = lambda p: np.where(p[:, 2] > .13, np.minimum(alin[0](p), alin[1](p)), 1.)
    AGIZ, EGZOZ = [(-.02, 1.5722), (.0225, 1.5722), (.0285, 1.5670), (.0265, 1.5450), (.0205, 1.5395), (-.02, 1.5395)], [(.0045, 1.7520), (.0290, 1.7508), (.0330, 1.7430), (.0275, 1.7345), (.0070, 1.7345)]; agiz, egzoz = Y.cokgen('on', AGIZ, .0015 if yakin else 0), Y.cokgen('on', EGZOZ, .0015 if yakin else 0)
    ayrim = B([(183, 60), (180, 97), (177, 120), (174, 145), (172.5, 180), (171.5, 205), (170.5, 220), (169, 250), (168, 275), (167, 300), (166, 340), (-200, 340), (-200, 60)], 0)  # iki rengin dik sınırı (içerisi arka yarı)
    kas = Y.govde(F((200, 60), (140, 50), (60, 60), (-20, 203), (60, 300), (200, 300), (290, 240), (318, 185), (326, 160.5), (329, 149.5), (313, 126), (285, 104), (250, 84)), C2, .1200, 2.25, keskin=(8, 9, 10)); serit, kas_ag = B([(218, 177.5), (246, 170), (270, 161.5), (300, 153.5), (313, 151), (345, 148.5), (345, 155), (326, 161), (296, 174), (262, 186), (250, 191), (243, 198), (236, 200)], .0006), B([(240, 172), (250, 120), (284, 118), (297, 152), (270, 161.5)]); kas_b = B([(240, 172), (250, 120), (300, 100), (345, 100), (345, 149.5), (329, 149.5), (313, 151), (300, 153.5), (270, 161.5)])
    sirt_ = lambda x: Y.yumrampa(x, .014, .034)  # kepçeler ensenin orta omurgasında söner
    def kabuk(p):
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; d = kutle(p); xe = ken_x(z); dy, ky = dam_y(z), ken_y(z); dam = (y - dy - (ky - dy) * np.clip(x / xe, 0, 1.6)) * .97  # tepe düzlüğü ve arkaya taşan kanat
        kn = Y.kes(np.maximum(dam, Fz(91) - .0036 * (x / .047) ** 2 - z), x - xe - np.clip(ky - y, 0, .05) * .55, pah=pah(.0018)); kn = np.maximum.reduce([kn, -kanat(p), z - Fz(262), Fy(150) - y]); d = np.maximum(Y.yumusak(d, kn, .006), dam)
        om = np.maximum(np.maximum(dam - .0034, x - .0235), np.maximum(Fz(186) - z, z - Fz(270))); d = np.minimum(d, np.maximum(om, d - .02)); yk = y_a(p); on = z > .05
        # çene kolu: file ile köşe açıklığının üstünden çentiğe inen çizgi; üstü içeri kırılır, burun bloğu öne taşar
        sol_ = 1 - Y.yumrampa(y, 1.625, 1.655); d = np.where(on & (y < 1.66), np.minimum(np.maximum(Y.kirma(d, yk, 13 * Y.yumrampa(z, Fz(196), Fz(244)) * sol_), Y.kirma(d, yk - .0042, 30 * Y.yumrampa(z, Fz(226), Fz(268)) * sol_)), np.where(yk > 0, Y.kirma(d, blok(p), 52), 9.)), d); d = np.where((z > .16) & (yk > 0), np.maximum(d, on_yuz(p) + .0016 * np.clip(yk / .012, 0, 1)), d); t = d
        if yakin:
            s = sirt_(x); d = np.where(z < 0, Y.cikar(d, np.maximum(ust_kepce(p), sirt(t, .0058 * s * np.clip(1 - np.maximum(l_ust(p), 0) / .0145, 0, 1)))), d); d = np.where(z < 0, Y.cikar(d, np.maximum(alt_kepce(p), sirt(t, .0046 * s * np.clip(1 + np.minimum(l_alt(p), 0) / .0115, 0, 1) * np.clip((l_uc - l_boy(p)) / .013, 0, 1)))), d)
            d = np.where(z < 0, Y.cikar(Y.cikar(d, np.maximum(ust_yarik(p), sirt(t, .016))), np.maximum(alt_yarik(p), sirt(t, .014))), d); d = np.where(z < -.02, Y.cikar(d, np.maximum(egzoz(p), sirt(t, .020)), pah=pah(.0016)), d)
        k = kas(p); d = np.minimum(d, np.maximum(np.maximum(k + np.where(kas_ag(p) < 0, .0045, .0012), kas_b(p) - .002), .060 - z)); d = np.minimum(d, np.maximum(Y.kes(np.maximum(k, sirt(k, .007)), serit(p), pah=pah(.0016)), Fz(214) - z)); t = d
        if yakin: d = np.where(on, Y.cikar(Y.cikar(d, np.maximum(alin_(p), sirt(t, .010))), np.maximum(pen_ic(p), sirt(t, .010))), d)
        if yakin: d = np.where(on, Y.cikar(Y.cikar(d, np.maximum(file_(p), sirt(t, .0034))), np.maximum(kose_c(p), sirt(t, np.clip(-.75 * kose_c(p), 0, .011)))), d)
        if yakin: d = np.where(z > .09, Y.cikar(d, np.maximum(kose(p), kose(p + np.clip(-t, 0, .03)[:, None] * [0, -.5, .25]))), d); d = np.where(z > .15, Y.cikar(d, np.maximum(burun(p), sirt(t, .013)), pah=pah(.0016)), d)
        if yakin: d = np.where(z > .15, Y.cikar(d, np.maximum(agiz(p), sirt(t, .013)), pah=.0022), d)
        d = np.where(z < -.02, np.minimum(d, Y.kes(t - .0016, ense(p), r=.0016)), d); d = Y.cikar(d, alt(p), pah=pah(.0018))
        d = np.where(on, Y.cikar(d, np.maximum(port_d(p), sirt(kutle(p), .0018)), pah=pah(.0016)), d) if yakin else d; d = np.where(on, Y.cikar(d, port_i(p) if lv < 3 else port_d(p), pah=pah(.0016)), d); return Y.cikar(d, bosluk(p), pah=pah(.0018))
    am = amblem(F((130, 258.5))[0], bos=.8 if lv < 3 else None); bant = lambda p: np.abs(ayrim(p) + 11 * O) - 4.2 * O; ykes, yrenk = yazili(RAMPA_YAZI, lv); etk = etiketler(RAMPA_YAZI); arka = lambda g: lambda p: np.where(p[:, 2] < -.02, g(p), 1.); en_ = lambda g, z0: lambda p: np.where(p[:, 2] > z0, g(p), 1.); ense_, egz, agz, brn = arka(ense), arka(egzoz), en_(agiz, .15), en_(burun, .15)
    kas_mesh = lambda p, n: (kas_ag(p) < .0025) & (p[:, 2] > .07) & (np.abs(kas(p) + .0045) < .0012) & (kutle(p) > -.001)
    renk = [('shellB', lambda p, n: ayrim(p) > 0), ('shellD', lambda p, n: (bant(p) < 0) & (lv < 3)), ('shellF', lambda p, n: (np.abs(p[:, 0]) < .0240) & (p[:, 2] > Fz(185)) & (p[:, 1] > dam_y(p[:, 2]) - .0075) & (p[:, 2] < Fz(268)) & (ayrim(p) > 0)), ('amblem', lambda p, n: am(p) < 0), *yrenk,
            ('shellC', lambda p, n: (kose_c(p) < 0) & (p[:, 2] > .09)), ('dark', lambda p, n: Y.icinde(lambda q: np.minimum(ust_yarik(q), alt_yarik(q)))(p, n) & (p[:, 2] < 0)), ('dark', Y.icinde(egz)), ('dark', lambda p, n: Y.icinde(lambda q: np.minimum(alin_(q), np.where(q[:, 2] < .14, pen_ic(q), 1.)))(p, n) & (p[:, 2] > .05) & (p[:, 1] > 1.70)), ('dark', Y.icinde(brn)),
            ('mesh', kas_mesh), ('mesh', lambda p, n: Y.icinde(file_)(p, n) & (p[:, 2] > .03) & (yazi0(p) if yakin else True)), ('mesh', Y.icinde(agz)),
            ('rubber', lambda p, n: ense_(p) < .0004), ('rubber', lambda p, n: Y.icinde(port_d)(p, n) & (p[:, 2] > .05) & ((kutle(p) < 0) & (cene(p) < -.0008) | ~yakin)), ('rubber', lambda p, n: alt(p) < .0021), ('liner', lambda p, n: bosluk(p) < .0018)]
    yazi0 = lambda p: K.yazi_icinde(RAMPA_YAZI[0], p) > 0
    if lv == 3: renk.append(('dark', lambda p, n: (kose(p) < 0) & (p[:, 2] > .09)))
    if orta:  # sınırı kavisli büyük bölgeler ağda kalır; köşeli küçük işaretlerin hepsi sadeleştirmeden sonra kesin çizgiyle kazınır
        renk = [q for q in renk if q[0] not in ('shellD', 'shellF', 'amblem', 'yazi1', 'shellC', 'dark', 'mesh')] + [('mesh', kas_mesh)]
        bak = lambda a: (lambda t: (lambda p: np.stack([np.abs(p[:, 0]) * np.sin(t) + p[:, 2] * np.cos(t), p[:, 1]], 1), np.array([np.cos(t), 0, -np.sin(t)])))(np.radians(a)); (kose_iz, kose_n), (bur_iz, bur_n) = bak(BLADE), bak(-38); kose_k, bur_k = lambda c, n: (c[:, 2] < 0) & (n @ kose_n > .2), lambda c, n: (c[:, 2] > .15) & (n @ bur_n > .2)
        yk, onk, ark, usk = lambda z0, z1: lambda c, n: (n[:, 0] > .15) & (c[:, 2] > z0) & (c[:, 2] < z1) & (kutle(c) > -.009), lambda z0: lambda c, n: (n[:, 2] > .15) & (c[:, 2] > z0), lambda c, n: (n[:, 2] < -.12) & (c[:, 2] < -.03), lambda c, n: (n[:, 1] > .3) & (c[:, 1] > dam_y(c[:, 2]) - .0075) & (ayrim(c) > 0)
        A_ = [(183, 60), (180, 97), (177, 120), (174, 145), (172.5, 180), (171.5, 205), (170.5, 220), (169, 250), (168, 275), (167, 300), (166, 340)]; serit_c = F(*[(a - 6.8, b) for a, b in A_], *[(a - 15.2, b) for a, b in A_[::-1]]); kare = lambda d: [np.array(d['c']) + np.array([[np.cos(t), np.sin(t)], [-np.sin(t), np.cos(t)]]).T @ [i * d['en'] / 2, j * d['boy'] / 2] for t in [np.radians(d.get('aci', 0))] for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        oy = [('shellD', 'yan', serit_c, lambda c, n: (kutle(c) > -.004) & (n[:, 0] + n[:, 1] > .05)), ('shellF', 'ust', [(-.01, Fz(186)), (.0235, Fz(186)), (.0235, Fz(268)), (-.01, Fz(268))], usk), *[('amblem', 'yan', q, yk(-.1, .05)) for q in amblem_yuz(F((130, 258.5))[0])], ('yazi1', 'on', kare(RAMPA_YAZI[1]), ark), ('dark', 'on', EGZOZ, ark), ('dark', kose_iz, U, kose_k), ('dark', kose_iz, A, kose_k),
              ('mesh', 'yan', FILE_, yk(.03, .2)), ('yazi0', 'yan', kare(RAMPA_YAZI[0]), yk(.03, .2)), ('shellC', 'yan', KOSE_C, yk(.09, .3)), ('dark', 'yan', KOSE, yk(.09, .3)), ('dark', bur_iz, BURUN, bur_k), ('mesh', 'on', AGIZ, onk(.15)), *[('dark', 'on', q, onk(.10)) for q in ALIN], ('dark', 'yan', PEN_IC, yk(.05, .2))]
    else: oy = ()
    kes = [ayrim, lambda p: bosluk(p) - .0018, lambda p: alt(p) - .0021, port_d, ense_] + ([] if orta else [am, *ykes]) + ([bant] if yakin else []) + ([egz, ust_yarik, alt_yarik, file_, agz, kose_c, pen_ic, alin_, kose, brn] if lv == 3 else [])
    return [dict(f=kabuk, kutu=((0, 1.48, -.125), (.135, 1.80, .255)), h=h, hedef=(4300, 1160, 500)[lv - 1], renk=renk, kes=kes, etiket=etk, aci=14, oy=oy, ozel=None if yakin else (lambda p: 1 + 2 * (np.abs(port_i(p)) < .004) + 4 * ((p[:, 2] < Fz(112)) & (p[:, 1] > Fy(140)))) if orta else lambda p: 1 + 4 * (am(p) < .003) + 3 * (np.abs(port_i(p)) < .004)), rampa_siper(lv, kutle)]


def rampa_siper(lv, kutle):
    """Uzun siperlik: iki yandan milden gelen kollar, ortada arkası açık yükseltilmiş plaka, iki yanında yarık."""
    h = (.00115, .0018, .0018)[lv - 1]; uzak = lv == 3; B = lambda q, r=.0008: Y.cokgen('yan', F(*q), 0 if uzak else r)
    yp = kirik([(170, 86), (246, 85.5), (300, 84), (340, 82), (372, 81), (410, 81)]); y2 = kirik([(170, 100), (270, 100), (310, 97), (335, 91.5), (360, 86.5), (385, 83.5), (410, 83)]); y1 = kirik([(170, 118), (207, 117), (240, 115), (285, 111), (330, 108.5), (355, 106), (370, 100.5), (385, 93), (402, 87.5), (410, 86.5)]); yb = kirik([(170, 182), (229, 179), (250, 161), (262, 154), (275, 147), (283, 141), (296, 135), (313, 131), (340, 124), (360, 118), (369, 114), (380, 108), (390, 101), (402, 94), (410, 92)])
    x1 = kirik([(230, 97), (250, 96), (285, 90), (330, 78), (360, 66.5), (380, 57), (402, 46), (410, 44)]); xb = kirik([(230, 117), (250, 112.5), (262, 109.5), (285, 101), (313, 91), (340, 80.5), (369, 66), (385, 57), (402, 47), (410, 45)]); x2 = kirik([(224, 68), (250, 68), (285, 64.5), (330, 58), (360, 50), (385, 42), (402, 35), (410, 33)]); x0 = kirik([(224, 34), (300, 34), (340, 32), (402, 25), (410, 24)]); ist = []
    for a in (172, 186, 200, 212, 224, 236, 250, 264, 285, 306, 330, 350, 368, 385, 402, 410):
        ym = [y1(a) + (yb(a) - y1(a)) * k for k in (.33, .66)]; q = [(0, yp(a)), (x0(a), yp(a) + 1.2), (x2(a), y2(a)), (x1(a), y1(a)), (x1(a) + (xb(a) - x1(a)) * .36, ym[0]), (x1(a) + (xb(a) - x1(a)) * .70, ym[1]), (xb(a), yb(a))]; q = [(u / 1e3, Fy(v)) for u, v in q]; w = Y.yumrampa(262 - a, 0, 40)
        if w > 0: q[2:] = [(u * (1 - w) + float(Y.en(kutle, [Fz(a)], [v], .0031)[0]) * w, v) for u, v in q[2:]]  # kollar kabuğun üstüne oturur
        ist.append((Fz(a), q))
    ana = Y.yaprak(ist, .0034 if lv == 1 else .0042); kanat = Y.yaprak([(Fz(a), [(x0(a) / 1e3 - .0004, Fy(yp(a) + 1.4)), (x0(a) / 1e3 + .0012, Fy(yp(a) + 1.2 + b))]) for a, b in ((240, 1), (250, 4), (270, 11), (290, 11), (310, 10), (332, 3), (345, 1))], .0032)
    dis = B([(224, 98), (243, 97.5), (243, 70), (430, 60), (430, 76), (402, 89.5), (390, 97.5), (380, 103.5), (369, 109.5), (340, 119.5), (313, 127), (296, 131), (283, 137), (275, 143), (250, 157), (229, 172), (215, 176.5), (200, 174.5), (190, 171), (180.5, 160), (177, 155.5), (180, 150), (193, 134), (207, 117)]); pen = B([(213, 129), (263, 126), (272, 129), (231, 154.5), (204, 149)], .0015)
    yar = Y.cokgen('ust', [(x0(228) / 1e3 + .0025, Fz(200)), (x2(228) / 1e3 - .004, Fz(200)), (x2(270) / 1e3 - .004, Fz(270)), (x2(312) / 1e3 - .004, Fz(312)), (x2(325) / 1e3 - .007, Fz(325)), (x0(330) / 1e3 + .007, Fz(334)), (x0(322) / 1e3 + .0025, Fz(326))], .002); arka = Y.cokgen('ust', [(-.05, Fz(246.5)), (.018, Fz(246.5)), (.040, Fz(262)), (.040, Fz(200)), (-.05, Fz(200))]); uc = Y.cokgen('ust', [(-.2, -.2), (.2, -.2), (.2, Fz(360)), (.0800, Fz(376)), (.0600, Fz(391)), (.0460, Fz(398)), (.0300, Fz(401.5)), (.012, Fz(403.2)), (-.2, Fz(403.2))])  # uçta köşeyi yan çizgi keser, ön kenar düze yakın
    def f(p):
        y, z = p[:, 1], p[:, 2]; d = np.minimum(ana(p), np.maximum(kanat(p), np.maximum(Fz(248) - z, z - Fz(338)))) if lv < 3 else ana(p); d = Y.kes(d, dis(p)); d = np.maximum(np.maximum(d, -np.where(y > Fy(97), arka(p), 1)), uc(p)); d = np.maximum(d, -np.where(y > Fy(108), yar(p), 1)); return d if uzak else Y.cikar(d, pen(p))
    plaka = lambda p: np.maximum(np.abs(p[:, 0]) - x0((p[:, 2]) / O + 150.8) / 1e3 - .0022, Fy(100) - p[:, 1]); E = {k: (k, UST) for k in ('shellE', 'shellF')}; E['plastic'] = ('plastic', None)
    return dict(f=f, kutu=((0, 1.66, .02), (.13, 1.80, .275)), h=h, hedef=(1300, 520, 140)[lv - 1], renk=[('shellE', lambda p, n: p[:, 1] > 0), ('shellF', lambda p, n: plaka(p) < 0), ('plastic', lambda p, n: (ana.yan(p) < 0) & (p[:, 2] > Fz(232)))], kes=[plaka, ana.yan], etiket=E, aci=16)

def rampa_ek(p):
    """Tornalık parçalar: siperliğin mili ve yanaktaki yuva (dar halka, içi koyu)."""
    f = rampa_govde(); yer = lambda q, pay: (lambda z, y: np.array([Y.en(f, z, y, pay)[()], y, z]))(*F(q)[0])
    c = yer((211, 160), .0054); n = Y.birim(Y._egim(f, c[None], 1e-3))[0]; [p.both(M.bolt(c, n, .0082, kind='pivot', seg=14) if k == 1 else M.lathe([(.0080, -.002), (.0080, .0018), (.0060, .0022), (0, .0022)], c, n, 8, crease=30), 'vida', k, w='head') for k in (1, 7)]
    c = yer((207, 247), 0.); n = Y.birim(Y._egim(f, c[None], 1e-3))[0]; p.both(M.lathe([(.0062, -.0006), (.0060, .0005), (.0046, .0005), (.0044, .0002)], c, n, 14, crease=30), 'shellC', 1, w='head'); p.both(M.lathe([(.0044, .0002), (0, .0002)], c, n, 14), 'dark', 1, w='head')


def basi(H):
    """Baş (ense ve boyunla): orta ve uzak düzeyde kaskın içini kapatır."""
    v, t = yuz.Kafa(yuz.biciml(H)).ten; return v, t[(v[t][:, :, 1] > 1.42).all(1) & (np.abs(v[t][:, :, 0]) < .16).all(1)]
def kask(H, ad): p = SPart(ad, H.rig); p.opt = {'ilk': 1, 'scale': [(1e-3, 1e-3)] * 4, 'floor': .06, 'floors': K.TABAN, 'calm': 1, 'dikissiz': True, 'alone': True, 'own': True}; p = K.kur(p, MODEL[ad], basi(H)); EK[ad](p); return p
def kayis(H, ad): p = SPart(ad + '.kayis', H.rig); p.opt = {'ilk': 1, 'scale': [.3, .3, .2, .2], 'floor': .3, 'alone': True, 'own': True}; f, yol = KAYIS_YOL[ad]; return K.kayis(p, f(), yol, KULAK, KH, .0020)
MODEL = {'rampa': rampa}; EK = {'rampa': rampa_ek}; YAZILAR = {'rampa': RAMPA_YAZI}; KAYIS_YOL = {'rampa': (rampa_govde, [(-.11, 1.6640), (-.05, 1.6620), (.03, 1.6530), (.10, 1.6435)])}
def yazilar(M): return {k: [[*[round(float(q), 4) for q in d['kare']], d['en'], d['boy'], d['ne'], d['mat']] for d in L] for k, L in M.items()}  # resmi çizen (src/models/gear/kask.js) için: kare, gerçek boyu, ne yazılacağı, altındaki bölge
PARTS = {**{k: (lambda H, k=k: kask(H, k)) for k in MODEL}, **{k + '.kayis': (lambda H, k=k: kayis(H, k)) for k in MODEL}}
KAYNAK = ('gear/kabuk.py', 'gear/gozluk.py', 'gear/yuz.py', 'human/yuz.npz', 'jf/heykel.py')
def META(P): return {'ilk': 1, 'daire': K.DISK, 'r': K.RAD, 'siper': SIPER, 'olcu': {k: [SU, *SZ] for k in MODEL}, 'kayis': K.KAYIS, 'yazi': yazilar(YAZILAR), 'uc': {'rampa': .263}}
SKIN = True
_g = lambda *e: (e, (0, 1.645, .070), 6.2, 'head')
VIEWS = {'yan': _g(-4, 0, 0), 'on': _g(-2.3, .5, 3.2), 'cephe': _g(0, .1, 4), 'arka': _g(-2.1, .85, -3.2), 'sirt': _g(0, .5, -4), 'ust': _g(0, 4, -.01)}
