"""Taklacı SS: slopestyle kadrosu, 100/100 mm, 26 inç, tek mil.
Kimliği: kafadan sele borusuna dümdüz inen alçak üst boru, hemen altına saklanan kısa amortisör, delikli köşe levhaları,
dirseğinden amortisörü iten yuvarlak delikli salıncak, ince üst kollar ve zincir gergili, arkaya açık yatay dropout."""
import numpy as np
import shapely
from jf import sdf as S, mesh as M, frame as F
from jf.frame import X
from bikes.poyraz import V, badge, bead, clamp, collars, crisp, cups, drops, fil, fillet, inset, post_ears, races, scoop, solid

HELPERS = 2  # build.py önbelleği yalnız bu dosyayı izler: poyraz.py'deki yardımcılar değişince artır
ID = 'taklaci'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6
L = o.head; HALF = .0365; HR0, HR1 = .0272, .0240; AX = o.axR
line = lambda a, c, *k: [a + (c - a) * q for q in k]
dr = lambda y, z, x=0.0: AX + V(x, y, z)  # arka dingile göre nokta
poly = lambda *q: shapely.Polygon([b(*p)[1:] for p in q])  # orta göbeğe göre (y, z) köşeleri

# ---------------------------------------------------------------- borular
st = lambda y: b(y, .0250 - .25 * y); SDIR = M.unit(V(0, 1, -.25)); SEAT = shapely.LineString([st(0)[1:], st(.34)[1:]])  # düz sele borusunun ekseni (76 derece)
A, B = h(L - .0200), st(.3185); Q, E = h(.0215, -.093), b(.002, .005)  # Q: gidon tam tur dönerken taç bu bükümün altından geçer
_w = [(0, .0365), (.3, .0340), (1, .0315)]; TT = S.Tube(line(A, B, 0, .33, .66, 1), _w, _w, 2.1, n=80)
DT = S.Tube([h(.0420), h(.0345, -.045), Q] + line(Q, E, .16, .5, .82, 1), [(0, .044), (.15, .046), (.8, .049), (1, .047)],
            [(0, .044), (.15, .0455), (.8, .0440), (1, .042)], 2.15, n=100)
_w = [(0, .037), (.25, .0355), (.5, .0349), (.93, .0349), (.95, .0360), (1, .0360)]; ST = S.Tube([st(.020), st(.12), st(.22), st(.3395)], _w, _w, 2.0, n=96)
tt = lambda z: A + (B - A) * ((A[2] - b(0, z)[2]) / (A[2] - B[2])); dt = lambda z: Q + (E - Q) * ((Q[2] - b(0, z)[2]) / (Q[2] - E[2]))  # verilen z'de boru ekseni


def foot(p, tube, x, z0, z1, side, r=.0022):
    """x düzlemindeki ince levhanın boruyla birleştiği kenar boyunca dikiş. side: levha borunun altında (+1) ya da üstünde (-1)."""
    z = tube.C[:, 2] - o.bb[2]; i = np.where((z > z0) & (z < z1))[0]; T, q = tube.T[i], -side * np.sqrt(np.maximum(1 - (x / tube.W[i]) ** 2, 0)) * tube.H[i]
    up = np.stack([np.zeros(len(i)), -T[:, 2], T[:, 1]], 1); C = tube.C[i] + up * q[:, None] + V(x, 0, 0)
    p.add(drops(C, V(np.sign(x), 0, 0) - side * up, r, .0029), 'weld', 2)


def frame():
    """Ana kadro: üç düz boru, orta düğüm, salıncak braketi, amortisör kulakları, kafa köşesi levhası."""
    f = M.Part('frame'); HT, _ = F.head_tube(o, HR0, HR1, .0016); shell = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0224, round_=.0012)
    hub = S.cyl(X(P1, -.0256), X(P1, .0256), .0165, round_=.0010)
    knot = S.slab(fil([F.hull2([(P1, .0150), (o.bb, .0185), (b(.034, .046), .0090)])], .004), -.0200, .0200, .0040)
    # salıncak braketi: sele borusundan öne çıkan, iki yanı boşaltılmış I kesit
    fin = fil([F.hull2([(P4, .0150), (st(.2240), .0110)]), F.hull2([(P4, .0150), (st(.1080), .0130)])], .006)
    pock = inset(fin, .0042, .0028, F.disc2(P4, .0172), SEAT.buffer(.0195))
    web = S.cut(S.slab(fin, -.0125, .0125, .0014), S.slab(pock, .0050, .03, .0010), S.slab(pock, -.03, -.0050, .0010), k=.0008)
    web = S.union(web, S.cyl(X(P4, -.0185), X(P4, .0185), .0152, round_=.0008), k=.0020)
    core = S.union(S.union(S.union(HT, DT, TT, k=.005), S.union(ST, TT, k=.004)), S.union(DT, ST, shell, hub, knot, k=.007), S.union(web, ST, k=.0040), k=.002)
    bores = [S.cyl(X(p, -.06), X(p, .06), r) for p, r in ((o.bb, .0190), (P1, .0095), (P4, .0085))] + [S.cyl(X(P1, .0257), X(P1, .07), .0190)]
    bores += [S.cyl(st(.300), st(.36), .0137), S.cyl(h(-.02), h(L + .02), .0185)]; f.add(solid(S.cut(core, *bores, k=.0005), .0018, half=True), 'paint')
    for a, c in ((HT, DT), (HT, TT), (ST, TT), (shell, DT), (shell, ST)): fillet(f, a, c)
    collars(f, o, HR0, HR1); F.headset(f, o, HR0, HR1, 'anoC'); cups(f, o, HALF, .0212); clamp(f, st(.3290), st(.3402), .0180, .0038, side=-1)
    races(f, P4, .0183, .0189, .0138); F.port(f, *PORT['rear'], 'rubber'); badge(f, o, HT, .056, shapely.Point(0, 0).buffer(.0098, quad_segs=16), SPIN)
    # kafa köşesi: iki boru arasında delikli levha
    c = [tt(.4180), tt(.3060), dt(.3380), dt(.3780)]; gus = scoop(shapely.Polygon([q[1:] for q in c]).buffer(.004), c[1], c[2], .004, .004, .0110, -1)
    f.add(M.plate(gus.difference(shapely.union(F.disc2(b(.4525, .3500), .0098), F.disc2(b(.4668, .3745), .0058))), -.0036, .0036, .0009), 'paint')
    # amortisör kulakları: üst borunun iki yanına oturan delikli CNC levhalar
    n, w = M.unit(V(0, -(B - A)[2], (B - A)[1])), M.unit(A - B); u0, u1 = tt(.2030) - V(0, .0030, 0), tt(.1120) - V(0, .0030, 0)
    ear = F.hull2([(P6, .0124), (u0, .0050), (u1, .0050)]); ear = scoop(scoop(ear, P6, u0, .0124, .0050, .0045, -1), P6, u1, .0124, .0050, .0070, 1)
    ear = ear.difference(shapely.unary_union([F.disc2(P6 + n * i + w * k, r) for i, k, r in ((.0252, .0010, .0068), (.0276, .0195, .0053), (.0298, .0330, .0039))]))
    for e in (1, -1):
        f.add(M.plate(ear, *sorted((e * .0151, e * .0212)), .0010), 'paint')
        f.add(M.bolt(X(P6, e * .0211), (e, 0, 0), .0078, h=.0026, kind='dome', seg=16), 'steel', 3)
        # levha dikişleri: kulakların üst kenarı ve köşe levhasının iki borudaki izi
        C = np.array([tt(q) - n * .0030 + V(e * .0182, 0, 0) for q in np.linspace(.2000, .1150, 60)])
        f.add(drops(C, np.tile(V(e * .6, .8 * n[1], .8 * n[2]), (60, 1)), .0024, .0029), 'weld', 2)
        foot(f, TT, e * .0040, .3050, .4050, 1); foot(f, DT, e * .0040, .3380, .3950, -1)
    return f


# ---------------------------------------------------------------- arka
_e = [(0, 3.2), (.25, 3.0), (.45, 2.0), (1, 2.0)]  # öndeki köşeli kesit dişli ile lastik arasından geçer, arkada yuvarlak boru
CS = S.Tube([X(P1, .0325), b(.0500, -.0150, .0348), b(.0415, -.0480, .0402), b(.0345, -.0730, .0430), b(.0280, -.1100, .0468), b(.0205, -.1800, .0537),
             b(.0120, -.2900, .0653), b(.0085, -.3460, .0705)], [(0, .0115), (.12, .0130), (.2, .0112), (.32, .0150), (.5, .0185), (.9, .0185), (1, .0160)],
            [(0, .026), (.12, .029), (.22, .0265), (.34, .0225), (.5, .0190), (.9, .0185), (1, .0170)], _e, n=110)
_k = [*range(0, 109, 4), 109]; _w, _h = [(k / 109, 2 * CS.W[k]) for k in _k], [(k / 109, 2 * CS.H[k]) for k in _k]
CSR = S.Tube([X(p, -p[0]) for p in CS.C[[*range(0, 109, 6), 109]]], _w, _h, _e, n=110)  # sağ kol: lastik koruma
SLOT = F.hull2([(dr(0, .0095), .0061), (dr(0, -.05), .0061)])


def arm():
    """Alt kol: dişli ile lastik arasından geçen delikli köprü, düz yuvarlak borular, yatay yarıklı CNC dropout ve zincir gergisi; dingili taşır."""
    a = M.Part('arm'); eye = S.cyl(X(P1, .0266), X(P1, .0385), .0160, round_=.0010); t = CS.at(1)[1]
    sock = S.cyl(CS.C[-1] - t * .0095, CS.C[-1] + t * .0030, .0094, round_=.0012)
    yoke = S.slab(F.soften(poly((.0665, -.0215), (.0555, -.0600), (.0400, -.0620), (.0370, -.0450), (.0430, -.0235)), .004), -.0400, .0400, .0034)
    d, c = M.unit(V(0, 1, -.2857)), b(.0610, -.0408); holes = [(0, .0092), (.0228, .0074), (-.0228, .0074)]  # köprünün üst yüzüne dik üç delik
    drill = [S.cyl(c + V(x, 0, 0) - d * .05, c + V(x, 0, 0) + d * .05, r + .0006) for x, r in holes[:2]]
    front = S.union(S.cut(S.union(S.union(CS, eye, k=.005), yoke, k=.008), *drill, k=.0012), sock, k=.0008)
    a.add(solid(S.cut(front, S.cyl(X(P1, 0), X(P1, .06), .0112), k=.0006).mirror(), .0015, half=True), 'paint')
    for x, r in holes:  # deliklerin pahlı ağzı ve düzgün iç yüzü
        a.add(M.lathe([(r + .0016, .0002), (r + .0010, .0007), (r + .0004, .0006), (r, .0001), (r, -.0216), (r + .0009, -.0223)], c + V(x, 0, 0), d, 32), 'paint', 1)
    for q in (.268, .974): a.both(bead(CS, q, .0024, .0027), 'weld', 2)
    F.pivot_cap(a, P1, .0383, .0122, 'anoC'); races(a, P1, .0260, .0268, .0132)
    # dropout: P2 milinden dingil yarığına ve alt boruya inen iki bacaklı levha
    out = fil([F.hull2([(dr(.0005, .0790), .0076), (dr(0, .0300), .0140)]), F.hull2([(dr(0, .0300), .0140), (dr(0, -.0260), .0150)]),
               F.hull2([(P2, .0128), (dr(0, -.0040), .0145)]), F.hull2([(P2, .0112), (dr(.0005, .0640), .0085)])], .008)
    out = shapely.Polygon(out.exterior).intersection(shapely.box(-1, AX[2] - .0335, 2, 1)); win = inset(out, .0098, .0036, F.disc2(P2, .0200), SLOT.buffer(.0088))
    out = out.difference(shapely.unary_union([SLOT, win, F.disc2(P2, .0060)]))
    # sol fren ayağı: P2 milinin çevresinden dolaşan tek parça levha
    c, u, t = post_ears(o, META['caliper']); x = c[0][0]
    leg = fil([F.chain2([(c[0] - u * .0105, .0072), (P2 + t * .0135 - u * .0030, .0062), (dr(.0225, .0195), .0066)]),
               F.chain2([(c[1] - u * .0085, .0070), (dr(.0125, .0665), .0074)]), F.chain2([(c[0] - u * .0125, .0052), (P2, .0158), (c[1] - u * .0105, .0052)])], .006)
    a.add(M.plate(leg.difference(F.disc2(P2, .0105)), x - .0030, x + .0078, .0010), 'paint')
    ears = S.union(*[S.cyl(q - u * .0165, q, .0078, round_=.0007) for q in c])
    a.add(solid(S.cut(ears, *[S.cyl(q - u * .012, q + u * .01, .0031) for q in c], k=.0004), .0010), 'paint')
    a.add(solid(F.strip(CSR, .33, .80, -148, -32, .0022), .0013), 'rubber'); F.port(a, *EXIT['rear'], 'rubber', L=.0100, r=.0042)
    for e in (1, -1):
        a.add(M.plate(out, *sorted((e * .0680, e * .0750)), .0009, res=.0015), 'paint'); tug(a, e)
        a.add(M.bolt(X(P2, e * .0682), (-e, 0, 0), .0078, h=.0018, kind='dome', seg=16), 'steel', 2)
    a.add(M.rod(X(AX, -.0795), X(AX, .0795), .0058, seg=16), 'steel'); return a


def tug(a, e):
    """Zincir gergisi: yarıkta kayan dingil bloğu, arkadan çeken cıvata ve yarığı kapatan başlık. e: yan (+1 sol)."""
    x = e * .0715; bore = F.disc2(AX, .0055); rect = lambda y, z0, z1, r: shapely.box(AX[1] - y, AX[2] + z0, AX[1] + y, AX[2] + z1).buffer(-r).buffer(r)
    a.add(M.plate(rect(.0059, -.0125, .0095, .001).difference(bore), *sorted((e * .0672, e * .0762)), .0004), 'alloy', 1)
    a.add(M.plate(rect(.0122, -.0175, .0140, .004), *sorted((e * .0750, e * .0784)), .0008), 'alloy')
    head = shapely.box(-.0132, -.0046, .0132, .0046).buffer(-.0012).buffer(.0012)
    a.add(M.plate(head, -.0022, .0022, .0007, R=np.stack([V(0, 0, 1), V(0, 1, 0), V(1, 0, 0)], 1), o=dr(0, -.0356, x)), 'anoC')
    a.add(M.rod(dr(0, -.012, x), dr(0, -.037, x), .0026, seg=12), 'steel', 1); a.add(M.bolt(dr(0, -.0376, x), (0, 0, -1), .0044, kind='cap', seg=14), 'steel', 1)
    a.add(M.ring(X(AX, e * .0782), X(AX, e * .0796), .0112, .0058, 24), 'steel', 1)
    a.add(M.bolt(X(AX, e * .0795), (e, 0, 0), .0086, h=.0052, hexr=.0036, kind='cap', seg=20), 'steel', 1)
    a.add(M.rod(X(AX, e * .0780), X(AX, e * .0846), .0090, seg=12), 'steel', 4)  # uzak düzeylerde dingil başı


US = M.unit(P2 - P3); SLEN = np.linalg.norm(P2 - P3); sp = lambda s, x: P3 + US * s + V(x, 0, 0)  # üst kol boyunca nokta
UP = S.Tube([sp(0, .0327), sp(.016, .0385), sp(.032, .0468), sp(.085, .0565), sp(.170, .0682), sp(.245, .0782), sp(.288, .0798), sp(SLEN, .0798)],
            [(0, .0100), (.1, .0130), (.3, .0150), (.80, .0145), (.94, .0081), (1, .0078)], [(0, .0160), (.1, .0160), (.3, .0150), (.85, .0150), (1, .0180)], 2.0, n=96)


def stay():
    """Üst kol: P2 ile salıncak arasındaki iki ince boru ve lastiğin üstündeki bağ."""
    s = M.Part('stay'); e3, e2 = S.cyl(X(P3, .0277), X(P3, .0377), .0120, round_=.0009), S.cyl(X(P2, .0759), X(P2, .0838), .0122, round_=.0009)
    body = S.union(S.union(UP, S.cyl(sp(.0225, -.0440), sp(.0225, .0440), .0056), k=.003), e3, e2, k=.004)
    s.add(solid(S.cut(body, S.cyl(X(P3, .02), X(P3, .05), .0065), S.cyl(X(P2, .07), X(P2, .10), .0055), k=.0005).mirror(), .0012, half=True), 'paint')
    F.pivot_cap(s, P3, .0375, .0095, 'anoC'); F.pivot_cap(s, P2, .0836, .0095, 'anoC'); return s


def rock():
    """Salıncak: dirseğinden amortisörü iten, büyükten küçüğe yuvarlak delikli iki düz CNC levha."""
    r = M.Part('rock'); e4, e3 = P4 - P5, P3 - P5; out = fil([F.chain2([(P4, .0165), (P5, .0150), (P3, .0125)])], .045)
    holes = [F.disc2(P5 + e * k, q) for e, k, q in ((e4, .36, .0074), (e4, .60, .0062), (e3, .36, .0074), (e3, .59, .0062), (e3, .78, .0050))]
    holes.append(F.disc2(P5 + M.unit(M.unit(e4) + M.unit(e3)) * .0262, .0088))  # dirsekte en büyük delik
    pl = S.cut(S.slab(out, .0190, .0262, .0011), *[S.slab(q, .01, .04) for q in holes], *[S.slab(q.buffer(.0016), .0252, .04, .0004) for q in holes], k=.0004)
    pads = S.union(*[S.cyl(X(p, .0200), X(p, e), q, round_=.0007) for p, q, e in ((P4, .0158, .0272), (P3, .0120, .0270), (P5, .0118, .0272))])
    pl = S.union(S.union(pl, pads, k=.0006), S.cyl(X(P5, .0150), X(P5, .021), .0098, round_=.0006), k=.0010)
    bores = [S.cyl(X(p, 0), X(p, .05), q) for p, q in ((P4, .0095), (P3, .0065), (P5, .0050))]
    r.both(solid(S.cut(pl, *bores, k=.0005), .0011), 'link'); F.pivot_cap(r, P4, .0270, .0122, 'anoC')
    r.add(M.rod(X(P3, -.0192), X(P3, .0192), .0085, seg=20), 'ano'); r.add(M.rod(X(P5, -.0265), X(P5, .0265), .0049, seg=14), 'steel', 1)
    for e in (1, -1): r.add(M.bolt(X(P5, e * .0272), (e, 0, 0), .0074, kind='dome', seg=16), 'steel', 1)
    return r


PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock}
PORT, EXIT = {'rear': (DT, .185, np.radians(-14))}, {'rear': (CS, .600, np.radians(-90))}  # arka fren hortumu: alt boruya girer, sol kolun üstünden çıkar
_disc = lambda x, y, r: shapely.Point(x, y).buffer(r, quad_segs=16)
SPIN = shapely.union(crisp(_disc(0, 0, .0074).difference(_disc(.0032, .0016, .0062)).exterior, r=.0003), _disc(.0032, .0016, .0030))  # arma: hilal ve top
_v = lambda q: F.vec(q[0].surf(q[1], q[2]))
# anahtarların anlamı poyraz.py'de; tek vitesli olduğu için yalnız arka fren hortumu var
META = {'ports': {'rear': [_v(PORT['rear']), [.75, -.1, .65]]}, 'exit': {'rear': ['arm', _v(EXIT['rear']), [0, .42, -.91]]}, 'caliper': .75, 'caliperBone': 'arm',
        'post': {'r': .0136, 'top': F.vec(st(.3400)), 'dir': F.vec(SDIR)}, 'shock': {'body': 'P6', 'pig': -1}}
LOOK = {'paint': ('#12a0a8', .36, 0, 1), 'paintB': ('#fbf7ee', .4, 0, 1), 'weld': ('#12a0a8', .5, 0, .6), 'anoC': ('#fbf7ee', .32, .5, 0)}
VIEWS = lambda: F.side_views(o)
