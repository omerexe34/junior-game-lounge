"""Şahin FR: tek taçlı park/freeride kadrosu. Altıgen hidroform alt boru, kavisli üst boru, çapraz yaylı amortisör, tek parça dövme salıncak, kanat üst kollar.
Yardımcılar (Hydro, prism, lay ...) kartal.py'dedir; onlar değişirse bu modülün önbelleğini de sil."""
import numpy as np
import shapely
from jf import frame as F, mesh as M, sdf as S
from jf.frame import X
from bikes.kartal import Hydro, Tol, badge, fillet, girth, guard, largest, lay, leave, outline, prism, spot, stitch, swept

ID = 'sahin'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6; L = o.head; HALF = 0.0415; HR0, HR1 = 0.0290, 0.0248
TURN = {k: o.sweep[-1][k] for k in ('arm', 'stay', 'rock')}  # tam sıkışmada dönüşler (rad)
mid = lambda p, q, t=0.5, dy=0.0, dz=0.0: p + (q - p) * t + np.array([0, dy, dz])
DR = lambda y, z, x=0.0: o.axR + np.array([x, y, z])  # arka dingile göre nokta


def hexa(crest, top, low, v0=0.0, a=32.0, c=30.0):
    """Altıgen kesit düzlemleri: yanlarda sırt çizgisi (crest: yarı genişlik, v0: sırtın yüksekliği), üst ve alt düz. a, c: üst/alt yan yüz eğimi (derece)."""
    t = np.linspace(0, 1, 33); W, V = S.spread(crest, 33), S.spread(v0, 33); A, C_ = np.radians(a), np.radians(c); z = lambda q: list(zip(t, q))
    return [(a, z(W * np.cos(A) + V * np.sin(A))), (-c, z(W * np.cos(C_) - V * np.sin(C_))), (90, top), (-90, low)]


# ---------------------------------------------------------------- borular
DT = Hydro([h(.037, 0), h(.031, -.052), b(.400, .392), b(.2655, .3000), b(.1540, .2050), b(.0650, .1035), b(-.002, -.002)],
           hexa([(0, .0300), (.15, .0320), (.4, .0360), (.7, .0395), (1, .0412)], [(0, .035), (.15, .0335), (.4, .0285), (.7, .0262), (1, .0240)],
                [(0, .036), (.15, .0340), (.4, .0305), (.7, .0285), (.93, .0247), (1, .0240)], [(0, .006), (.3, .005), (.7, -.004), (1, -.006)], 36, 34),
           r=[(0, .012), (.2, .0072), (1, .0068)], n=128)
TT = Hydro([h(L - .0240, 0), h(L - .0275, -.058), b(.500, .300), b(.4375, .160), b(.4035, .050), b(.3880, -.025), b(.3820, -.064)],
           hexa([(0, .0245), (.2, .0244), (.6, .0216), (1, .0182)], *[[(0, .0240), (.2, .0205), (.6, .0165), (1, .0165)]] * 2, [(0, .003), (.5, .001), (1, 0)], 34, 34),
           r=[(0, .008), (.25, .0058), (1, .0056)], n=112, crown=.11)
ST = S.Tube([b(.012, -.007), b(.090, -.0155), b(.185, -.0235), b(.265, -.0365), b(.310, -.0472), b(.4460, -.0786)],
            [(0, .050), (.2, .044), (.45, .0380), (.6, .0368), (1, .0368)], [(0, .038), (.2, .034), (.45, .0360), (.6, .0368), (1, .0368)],
            [(0, 3), (.3, 2.6), (.6, 2), (1, 2)], n=90)
PORT_T, PORT_A = .150, 40  # kablo girişlerinin alt borudaki yeri (boy, derece)
d6 = M.unit(DT.at(.70)[0] - DT.at(.60)[0]); n6 = np.array([0, abs(d6[2]), -abs(d6[1])])  # P6'nın altında alt borunun yönü ve dışa (amortisöre) bakan normali


def frame(sdf=False):
    """Ana kadro: borular, dövme orta göbek yatağı, salıncak düğümü, amortisör çatalı, kafa perdesi, sele borusu köprüsü."""
    f = M.Part('frame'); HTs = F.head_tube(o, HR0, HR1, .0022)[1]; shell = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0248, round_=.0014)
    boss1 = S.cyl(X(P1, -.0266), X(P1, .0266), .0180, round_=.0012); boss4 = S.cyl(X(P4, -.0222), X(P4, .0222), .0172, round_=.0012)
    # döküm yatak ve iki borunun arasını dolduran perde
    fill = fillet(shapely.unary_union([outline(ST, .02, .40), outline(DT, .70, .99), F.disc2(o.bb, .0246), F.disc2(P1, .0195)]), .034)
    cup = prism(fill.intersection(F.hull2([(o.bb, .030), (b(.052, -.020), .034), (P1, .0225)])), -.0256, .0256, .0024)
    foot = S.union(cup, prism(fill.intersection(F.disc2(b(.055, .030), .066)), -.0165, .0165, .0024), k=.003)
    node = [(b(.168, -.0205), .0110), (b(.225, -.0165), .0125), (P4 + [0, -.001, 0], .0172), (b(.305, -.0325), .0125), (b(.372, -.0510), .0110)]
    node = prism(fillet(F.chain2(node), .030), -.0186, .0186, .0040)
    # amortisör ayağı: alt borunun omuzlarına oturan dövme çatal
    q6 = P6 - n6 * (float(DT(P6[None])[0]) + .0090); ear, sole = [(P6, .0138), (P6 - n6 * .020, .0150)], [(q6 + d6 * .042, .0058), (q6 - d6 * .042, .0058)]
    claw = prism(fillet(F.hull2(ear).union(F.hull2(sole)), .018), -.0232, .0232, .0018)
    slot = prism(F.hull2([(P6, .0148), (P6 + n6 * .05 + d6 * .03, .02), (P6 + n6 * .05 - d6 * .03, .02)]), -.0148, .0148, .0015)
    # boğaz: üst ve alt boru arasını dolduran, yüzü oyuk perde
    sil = outline(DT, .02, .60).union(outline(TT, .02, .75)); full = fillet(sil, .034)
    bay = largest(full.difference(sil.buffer(.0002)).intersection(F.disc2(DT.at(.17)[0], .115))); face = fillet(bay.buffer(-.0065), .0001, .004)
    gus = S.cut(prism(bay.buffer(.012).intersection(full), -.0125, .0125, .0025), prism(face, .0085, .02, .0010), prism(face, -.02, -.0085, .0010), k=.001)
    brace = S.Tube([b(.4030, .066), b(.4155, .036), b(.4250, .000), b(.4285, -.034), b(.4265, -.070)], [(0, .020), (.5, .0165), (1, .020)],
                   [(0, .012), (.4, .0100), (1, .0135)], 2.6, n=44, flat=False)  # üst boru - sele borusu köprüsü
    up = S.union(S.union(HTs, DT, TT, k=.0045), gus, k=.004); up = S.union(up, S.union(ST, TT, k=.0045), brace, k=.004)
    low = S.union(S.union(foot, boss1, k=.001), ST, k=.003); low = S.union(low, S.union(DT, shell, k=.006), k=.004)
    low = S.union(low, S.union(node, boss4, k=.0015), k=.005)
    core = S.union(S.union(up, low, k=.003), S.cut(claw, slot, k=.0008), k=.003)
    relief = prism(F.chain2([(P1, .0198), (b(.040, -.012), .0185), (b(.042, -.060), .0185)]), .0270, .070, .0010)  # alt kolun ağzının gömüldüğü frezeli yuva
    bores = [S.cyl(X(p, -.06), X(p, .06), r) for p, r in ((o.bb, .0195), (P1, .0098), (P4, .0092), (P6, .0050))]
    body = S.cut(core, *bores, slot, S.cyl(b(.345, -.0553), b(.47, -.0841), .0158), S.cyl(h(-.02), h(L + .02), .0195), relief.mirror(), k=.0006)
    if sdf: return body
    f.add(M.solid(body, .0019, half=True), 'paint'); y = lambda c: c[1] - o.bb[1]
    lay(f, stitch(HTs, DT), stitch(HTs, TT), stitch(ST, TT, lambda c: abs(c[0]) > .006 or y(c) < .38), stitch(ST, brace), stitch(TT, brace, lambda c: abs(c[0]) > .003),
        stitch(DT, gus, lambda c: abs(c[0]) > .008), stitch(TT, gus, lambda c: abs(c[0]) > .008), stitch(DT, claw), stitch(ST, foot, lambda c: y(c) > .06),
        stitch(DT, shell, lambda c: y(c) < 0 and abs(c[0]) < .034))
    F.headset(f, o, HR0, HR1, 'anoC'); F.bb_cups(f, o, HALF); F.seat_clamp(f, b(.4320, -.0754), b(.4460, -.0786), .0187)
    guard(f, DT, .60, .925, -146, -34, .0030); guard(f, DT, .30, .42, -140, -40, .0028, .0014, .0120)
    for t in (.63, .895): q, n = DT.loop(t, -np.pi / 2); f.add(M.bolt(q[0] + n[0] * .0026, n[0], .0042, kind='dome'), 'steel', 2)
    for t in (.44, .56): q, n = TT.loop(t, -np.pi / 2); f.add(M.bolt(q[0], n[0], .0042, kind='dome'), 'steel', 2)  # alet/matara tutucu cıvataları
    for a in (PORT_A, 180 - PORT_A): F.port(f, DT, PORT_T, np.radians(a))
    for a in np.radians((-100, -25, 50)):  # zincir kılavuzu tırnakları (sağ); üstteki alt kolun gözüne yer açar
        d = np.array([0, np.sin(a), np.cos(a)]); q = o.bb + d * .028; tab = F.hull2([(q, .0052), (o.bb + d * .0196, .009)])
        f.add(M.plate(tab.difference(F.disc2(q, .0024)).difference(F.disc2(P1, .0186)), -HALF, -HALF + .0045, .0005), 'paint', 1)
    f.add(M.bolt(X(P6, .0232), (1, 0, 0), .0078, kind='dome'), 'steel', 1); f.add(M.hexa(X(P6, -.0232), (-1, 0, 0), .0075, .0050), 'steel', 1)
    f.add(M.rod(X(P6, -.0232), X(P6, .0232), .0049, seg=16), 'steel', 1); diamond = [(17, 0), (3, 10), (-3, 10), (-17, 0), (-3, -10), (3, -10)]
    badge(f, o, .0258, diamond, [(11, 0), (-1.5, 7.2), (-7.5, 5.6), (-2.5, 0), (-7.5, -5.6), (-1.5, -7.2)], L * .54); return f


# ---------------------------------------------------------------- arka üçgen ve salıncak
SOCK, HANG = DR(.059, .036), DR(-.027, .010)  # üst kolun dropout'a girdiği yer, aktarıcının kulak cıvatası
BL0, BL1 = .0757, .0853  # alt kol dilinin (Horst) iç ve dış yüzü
DROP = fillet(shapely.unary_union([F.hull2([(o.axR, .0215), (SOCK, .0150)]), F.hull2([(o.axR, .0195), (P2, .0155)]), F.hull2([(P2, .0155), (SOCK, .0140)])]), .014)
ROCK = fillet(F.chain2([(P3, .0140), (mid(P3, P4, .45, .004), .0135), (P4, .0195)]).union(F.chain2([(P4, .0195), (mid(P4, P5, .5, 0, -.006), .0135), (P5, .0150)])), .085)
ROCK = ROCK.difference(F.disc2(b(.3045, .0508), .0500))  # ön kenar yaya yer açar
BLADE = F.chain2([(P2, .0135), (b(-.0030, -.345), .0135), (b(-.0022, -.318), .0140)])
ARM = Hydro([X(P1, .0369), b(.0440, -.022, .0382), b(.0345, -.070, .0430), b(.0205, -.120, .0476), b(.0100, -.172, .0497), b(.0035, -.240, .0600),
             b(-.0025, -.320, .0775), b(-.0035, -.352, .0805)],
            hexa([(0, .0092), (.12, .0088), (.20, .0070), (.27, .0066), (.36, .0074), (.50, .0100), (.75, .0108), (1, .0070)],
                 [(0, .0155), (.10, .0175), (.18, .0190), (.35, .0180), (.7, .0165), (1, .0130)], [(0, .0155), (.12, .0160), (.3, .0190), (.7, .0165), (1, .0130)],
                 0.0, 17, 17), r=.0044, n=140, crown=.16)
SS = Hydro([X(P3 + [0, .001, .004], .0484), b(.2560, -.200, .0487), b(.2120, -.262, .0522), b(.1520, -.324, .0672), b(.1000, -.371, .0828),
            b(.0660, -.399, .0838), b(.0420, -.416, .0812)],
           hexa([(0, .0080), (.2, .0088), (.45, .0098), (.72, .0082), (.86, .0076), (1, .0056)],
                *[[(0, .0135), (.3, .0155), (.65, .0155), (.86, .0150), (1, .0125)]] * 2, 0.0, 17, 17), r=.0044, n=128, crown=.16)
REAR_T, GEAR_T = .66, .868  # fren hortumu (sol maşa üstü) ve vites kablosu (sağ maşa dışı) çıkışları


def arm(sdf=False):
    """Alt kol: dövme çatal ağız ve mercek kesitli köprü, sırt çizgili maşalar, uçta dropout'un arasına giren frezeli dil."""
    a = M.Part('arm'); eye1 = S.cyl(X(P1, .0273), X(P1, .0465), .0172, round_=.0014); yoke, tube = ARM.part(0, .272, .0009, .0044), ARM.part(.25, 1)
    bridge = S.Tube([b(.0335, -.0545, x) for x in (-.044, -.020, 0, .020, .044)], [(0, .025), (.5, .0165), (1, .025)], [(0, .026), (.5, .0190), (1, .026)], 2.3,
                    n=40, up=(0, 0, 1), flat=False)
    tongue = S.union(prism(BLADE, BL0, BL1, .0010), S.cyl(X(P2, BL0), X(P2, BL1), .0140, round_=.0008), k=.001)
    body = S.union(S.union(S.union(yoke, eye1, k=.004), bridge, k=.008), S.union(tube, tongue, k=.003), k=.0012)
    body = S.cut(body, S.cyl(X(P1, 0), X(P1, .06), .0118), S.cyl(X(P2, .06), X(P2, .10), .0060), k=.0006).mirror()
    if sdf: return body
    a.add(M.solid(body, .0016, half=True), 'paint'); F.pivot_cap(a, P1, .0463, .0135, 'anoC'); F.bearing(a, P1, .0267, .0275, .0150)
    lay(a, girth(ARM, .2745, -98, 98), stitch(tube, prism(BLADE, BL0, BL1), lambda c: c[2] - o.bb[2] > -.356, r=.0034, lift=-.0006), both=True)
    right = ARM.flip(); guard(a, right, .555, .825, -28, 208, .0022, .0014, .0210, .80)
    F.port(a, ARM, REAR_T, np.pi / 2, L=.0095, r=.0040); F.port(a, right, GEAR_T, np.radians(180), L=.0095, r=.0040); return a


def stay(sdf=False):
    """Üst parça: kanat gibi kavisli üst kol, ucu yassılıp dövme dropout'a akar; Horst çatalı ve fren ayakları dropout'la tek parça."""
    s = M.Part('stay'); ax = o.axR; eye3 = S.cyl(X(P3, .0414), X(P3, .0544), .0142, round_=.0012)
    lands = shapely.unary_union([F.disc2(ax, .0235), F.disc2(P2, .0205), F.hull2([(SOCK, .0215), (DR(.085, .055), .0215)])])
    pocket = prism(largest(fillet(DROP.buffer(-.0062).difference(lands), .0001, .0035)), .0838, .10, .0012)
    drop = S.union(prism(DROP, .0741, .0868, .0014), S.cyl(X(P2, .0703), X(P2, .0907), .0152, round_=.0012), k=.0015)
    wing = S.union(S.union(SS, eye3, k=.005), drop, k=.007)
    gap = prism(swept(BLADE.union(F.disc2(P2, .0142)), P2, 0, TURN['arm'] - TURN['stay'], .0012), BL0 - .0004, BL1 + .0004, .0006)
    bores = [S.cyl(X(ax, .06), X(ax, .10), .0062), S.cyl(X(P2, .06), X(P2, .10), .0056), S.cyl(X(P3, .03), X(P3, .06), .0066), S.cyl(X(P3, .02), X(P3, .0414), .0150)]
    A = META['caliper']; u, t = np.array([0, np.sin(A), np.cos(A)]), np.array([0, np.cos(A), -np.sin(A)]); px = F.rotor_x(o.hub) + F.POST_X
    c1, c2 = [ax + u * .0815 + t * .037 * e for e in (1, -1)]; threads = [S.cyl(X(c - u * .012, px), X(c + u * .01, px), .0028) for c in (c1, c2)]
    root = [(DR(.052, .030), .0120), (DR(.012, .040), .0110)]; web = [F.hull2(q) for q in ([(c1 - u * .0115, .0070), root[0]], [(c2 - u * .0115, .0070), root[1]], root)]
    post = prism(fillet(shapely.unary_union(web), .010), px - .0055, .0748, .0016)
    post = S.union(post, *[S.cyl(X(c - u * .018, px), X(c, px), .0080, round_=.0010) for c in (c1, c2)], k=.003)
    hang = S.cyl(X(HANG, .06), X(HANG, .0905), .0100)  # sağda aktarıcı kulağının burcu için yuva
    def solid(left, fine=True):  # fine: dropout'un dış yüzündeki cep (uzak düzeyde yok)
        one = S.cut(wing, pocket, k=.0012) if fine else wing
        return S.cut(S.union(one, post, k=.003), gap, *bores, *threads, k=.0006) if left else S.cut(one, gap, *bores, hang, k=.0006)
    if sdf: q, g = solid(True), solid(False); return S.union(q, S.S(lambda p: g(p * [-1, 1, 1]), q.lo - [.2, 0, 0], q.hi))
    for step, fine, keep in ((.0014, True, 1), (.0024, False, 4)):
        s.add(M.solid(solid(True, fine), step), 'paint', keep); s.add(M.mirror(M.solid(solid(False, fine), step)), 'paint', keep)
    F.pivot_cap(s, P3, .0542, .0108, 'anoC'); F.pivot_cap(s, P2, .0905, .0108, 'anoC'); lay(s, girth(SS, .105), girth(SS, .800), both=True)
    s.add(M.rod(X(ax, -.0855), X(ax, .0885), .0060, seg=20), 'steel', 1); s.add(M.ring(X(ax, .0862), X(ax, .0877), .0168, .0062, 40, .0003), 'alloy', 1)
    s.add(M.bolt(X(ax, .0876), (1, 0, 0), .0112, h=.0042, hexr=.0036, kind='dome', seg=28), 'ano')
    s.add(M.plate(fillet(F.hull2([(ax, .0130), (HANG, .0080)]), .002).difference(F.disc2(ax, .0061)), -.0895, -.0827, .0007), 'ano')
    s.add(M.ring(X(ax, -.0917), X(ax, -.0893), .0108, .0045, 28), 'ano', 1); s.add(M.bolt(X(HANG, -.0895), (-1, 0, 0), .0055, kind='cap'), 'steel', 1); return s


def rock(sdf=False):
    """Salıncak: sele borusunu saran tek parça dövme; arkada mil borusu, üstte amortisör gözünün arkasını dolanan köprü plakaları bağlar."""
    r = M.Part('rock'); off = F.lerp_z([(o.bb[2] + z, x) for z, x in ((-.20, .0348), (-.140, .0348), (-.122, .0341), (-.066, .0288), (-.050, .0282), (.10, .0282))])
    plate = prism(ROCK, -.0050, .0050, .0022); eyes = shapely.unary_union([F.disc2(P3, .0145), F.disc2(P4, .0195), F.disc2(P5, .0160)])
    dip = prism(fillet(ROCK.buffer(-.0050).difference(eyes), .0001, .003), .0026, .02, .0012)
    pads = [S.cyl(X(p, -.0040), X(p, .0056), q, round_=.0010) for p, q in ((P4, .0172), (P5, .0132))]
    w = M.unit(P5 - P6); a = np.arctan2(w[1], w[2]) + np.radians(np.linspace(-52, 52, 40))  # köprü, yayın ekseninin arkasında 104° dolanır
    arc = lambda q, s: [(P5[1] + q * np.sin(v), P5[2] + q * np.cos(v)) for v in a[::s]]
    saddle = prism(shapely.Polygon(arc(.0152, 1) + arc(.0236, -1)).buffer(.0004), -.0245, .0245, .0022); tube = S.cyl(X(P3, -.0330), X(P3, .0330), .0090)
    inner = S.cyl(X(P5, .0150), X(P5, .0250), .0122, r1=.0135, round_=.0006)
    bores = [S.cyl(X(P5, 0), X(P5, .05), .0050), S.cyl(X(P4, 0), X(P4, .05), .0098), S.cyl(X(P3, -.05), X(P3, .05), .0050)]
    def solid(fine=True):  # fine: plakanın dış yüzündeki sığ oyuk (uzak düzeyde yok)
        pl = F.warp_x(S.union(S.cut(plate, dip, k=.0015) if fine else plate, *pads, k=.0010), lambda y, z: off(z), pad=.05)
        return S.cut(S.union(S.union(pl, saddle, tube, k=.006), inner, k=.002), *bores, k=.0005).mirror()
    if sdf: return solid()
    r.add(M.solid(solid(), .0012, half=True), 'link', 1); r.add(M.solid(solid(False), .0020, half=True), 'link', 4); F.pivot_cap(r, P4, .0336, .0135, 'anoC')
    F.bearing(r, P4, .0223, .0236, .0150); F.bearing(r, P3, .0396, .0412, .0118)
    for e in (1, -1): r.add(M.bolt(X(P5, e * .0336), (e, 0, 0), .0072, kind='dome'), 'steel', 1)
    r.add(M.rod(X(P5, -.032), X(P5, .032), .0049, seg=16), 'steel', 1); r.add(M.rod(X(P3, -.0412), X(P3, .0412), .0048, seg=16), 'steel', 2); return r


PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock}
BAKE = {'scale': Tol((.55, 60), (1.0, 50), (2.4, 40), (5.5, 35))}
LOOK = {'paint': ('#2f8f83', .4, 0, 1), 'paintB': ('#17181a', .4, 0, 1), 'weld': ('#297d72', .5, 0, .6), 'anoC': ('#e0662a', .3, .92, 0),
        'spring': ('#2a2c31', .4, 0, .7)}
META = {'ports': {'rear': spot(DT, PORT_T, PORT_A, .001), 'gear': spot(DT, PORT_T, 180 - PORT_A, .001)},
        'exit': {'rear': leave('arm', ARM, REAR_T, 90, [0, .40, 0]), 'gear': leave('arm', ARM.flip(), GEAR_T, 180, [-.35, 0, 0])},
        'caliper': .60, 'caliperBone': 'stay', 'shock': {'body': 'P6', 'pig': 1},
        'post': {'r': .0157, 'top': F.vec(b(.4460, -.0786)), 'dir': F.vec(M.unit([0, .13, -.030]))}}
VIEWS = lambda: F.side_views(o)
