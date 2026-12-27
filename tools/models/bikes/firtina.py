"""DR Monday: karbon yarış kadrosu. Üst boru, kafa borusundan arka kollara tek düz çizgi; derin, düz yanaklı alt boru; yay kadronun açıklığında durur,
kısa beyaz salıncak onu alttan iter; alt borunun altında köşeli siyah zırh. 29/27.5, 200 mm.
Ölçüler o.* içinden, konumlar b(y, z, x) ile orta göbeğe göre verilir."""
import numpy as np
import shapely
from jf import sdf as S, mesh as M, frame as F, kadro as K, kalip as Q
from jf.frame import X
from jf.karbon import cover, peel, slab

ID = 'firtina'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6; L = o.head; HALF = 0.0415; HR0, HR1 = 0.0295, 0.0268

# ---------------------------------------------------------------- yandan çizim (fotoğraftan, z,y mm; göbek hizası 6 mm alçak görünür)
def _p(t): return [b((y + np.interp(y, [200, 500], [6, 2])) / 1000, z / 1000) for z, y in (map(float, q.split(',')) for q in t.split())]
UP = M.unit(np.array([0, .883, -.469])); TOP = _p('-17,377')[0]  # sele borusunun ekseni ve ağzı
DIS = _p('-34,366 -19,334 -9,298 -5,260 -8,227 -14,189 -25,114 -33,68 -37,30 -34,-8 -19,-31 4,-36 44,-26 92,-7 121,14 143,43 186,102 232,164 290,258 340,339 382,408 419,468 442,505 459,521 477,532 490,560 470,630 440,633 423,619 402,600 361,566 300,521 200,439 100,360 80,345 61,339 38,341 21,349 9,364 -1,384')
PENCERE = _p('360,519 300,470 200,393 100,320 61,285 40,258 30,231 23,193 20,177 13,102 12,76 26,58 50,53 77,58 98,77 115,97 125,114 165,162 177,187 207,231 236,276 269,331 282,350 298,377 340,447 377,506 383,516 378,526 368,526')
HEAD = Q.poly(h(-.001, -.030), h(-.001, .0290), h(L + .001, .0263), h(L + .001, -.028)); EAR = F.soften(Q.fill(Q.join(Q.hull((P6, .0130), (_p('240,300')[0], .0100)), Q.poly(*_p('200,295 232,309 257,321 272,334 262,300 236,266 212,271'))), .004), .003)
BODY = Q.fill(Q.join(Q.poly(*DIS, r=.004).difference(Q.poly(*PENCERE, r=.007)), HEAD, Q.disc(o.bb, .0330), Q.hull((P1, .0195), (o.bb, .030))), .011)
DT_AX = [h(.034, -.020), *_p('419,505 361,447 318,376 262,287 205,198 155,125 120,70 85,24 40,0 0,-4')]; TT_AX = [h(.088, -.004), *_p('423,588 361,543 300,496 200,416 100,340 48,303 12,262')]
W = Q.widest(Q.ridge(DT_AX, [(0, .0290), (.2, .0296), (.6, .0306), (.80, .0335), (.93, .0400), (1, .0405)], [(0, .34), (.75, .30), (1, .12)], [(0, .13), (1, .10)], .0045),
             Q.ridge(TT_AX, [(0, .0262), (.25, .0238), (.7, .0200), (1, .0190)], .46, .15, .0032),
             Q.ridge([TOP, *_p('3,330 14,265 7,190 -5,110 -9,50 0,-4')], [(0, .0206), (.3, .0196), (.62, .0215), (.85, .0370), (1, .0405)], .10, .10, .004), k=.006)
SLOT = _p('448,540 478,569')  # kafanın yanındaki kablo ağzı


def frame():
    """Ana kadro: tek kalıptan karbon gövde, salıncak ayakları, amortisör kulakları, zırh, kafanın yanında uzun kablo ağzı."""
    f = M.Part('frame'); shell = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), 0.0250, round_=0.0018); hub1 = S.cyl(X(P1, -0.0262), X(P1, 0.0262), 0.0182, round_=0.0014)
    core = Q.body(BODY, W, ((1.10, .0075), (.42, .0170)), k=.0028, crown=9); core = S.union(core, S.inter(S.cyl(h(.0012), h(L - .0012), HR0, HR1), S.cyl(h(.0016), h(L - .0016), .06)), k=.013)
    foot = S.cyl(X(P4, -.0322), X(P4, .0322), 0.0205, round_=.0025); ear = S.slab(EAR, -0.0235, 0.0235, 0.004); slot = S.slab(F.hull2([(P6, .0190), (P6 + [0, .012, -.030], .0190)]).union(F.disc2(P6, .0215)), -0.0152, 0.0152, 0.002)
    core = S.union(S.union(core, shell, hub1, k=.010), foot, k=.007); core = S.union(core, ear, k=.008)
    bores = [S.cyl(X(o.bb, -.06), X(o.bb, .06), 0.0195), S.cyl(X(P1, -.05), X(P1, .05), 0.0098), S.cyl(X(P4, -.05), X(P4, .05), 0.0090), S.cyl(X(P6, -.05), X(P6, .05), 0.0050), slot, S.cyl(TOP - UP * .0120, TOP + UP * .03, 0.0157), S.cyl(h(-.02), h(L + .02), .0200)]
    core = S.cut(core, *bores, k=0.0010); f.add(M.solid(core, 0.0016, half=True), 'paint')
    F.headset(f, o, HR0, HR1, 'ano'); F.bb_cups(f, o, HALF); F.seat_clamp(f, TOP - UP * .0130, TOP + UP * .0015, 0.0192, 'ano')
    # Zırh: alt borunun karnından dirseğe iner, orada yanaklara döner; köşeli, siyah
    Z = lambda t, r=.003: slab(Q.poly(*_p(t), r=r), -.2, .2)
    f.add(peel(M.solid(cover(core, Z('240,176 224,164 178,112 138,56 122,43 100,38 74,32 54,26 40,10 20,-50 140,-30 260,150'), -.0022, .0046, .0014), .0015, half=True), core), 'rubber')
    f.add(peel(M.solid(cover(core, Z('118,97 152,97 164,106 188,128 176,136 142,131 124,116'), -.0022, .0040, .0012), .0014, half=True), core), 'rubber')
    # kablo ağzı: çukura oturan siyah çerçeve, içinde iki hortumun lastiği
    for e in (1, -1):
        yan = lambda a, c, r0, r1: slab(Q.hull((a, r0), (c, r1)), 0 if e > 0 else -.2, .2 if e > 0 else 0); a, c = SLOT
        f.add(peel(M.solid(cover(core, yan(a, c, .0078, .0090), -.0020, .0018, .0009), .0010), core), 'ano'); f.add(peel(M.solid(cover(core, yan(a * .84 + c * .16, a * .16 + c * .84, .0044, .0050), .0010, .0034, .0009), .0009), core), 'rubber', 1)
    for e in (1, -1): f.add(M.bolt(X(P6, e * 0.0235), (e, 0, 0), 0.0074, kind='dome'), 'ano', 3); f.add(M.bolt(X(P6, e * 0.0252), (e, 0, 0), 0.0036, h=.0012, kind='cap', seg=12), 'steel', 2)
    f.add(M.rod(X(P6, -.0225), X(P6, .0225), 0.0049, seg=16), 'steel', 1); return f


# Alt kol: göbeğin arkasında yüksek, dingile dek düz ve ince; dingilden 12 cm önce kaliperin ve dişlilerin yanından geçecek kadar açılır
CS_PATH = [X(P1, 0.0338), b(0.036, -0.026, 0.0388), b(0.011, -0.074, 0.0425), b(-0.006, -0.128, 0.0462), b(-0.008, -0.206, 0.0572), b(-0.009, -0.268, 0.0796), b(-0.009, -0.318, 0.0856), X(P2, 0.0842)]
CS_W, CS_T, CS_B = [(0, .0063), (.10, .0068), (.42, .0085), (.56, .0080), (.72, .0058), (1, .0058)], [(0, .018), (.08, .0155), (.21, .0265), (.40, .0195), (.72, .0175), (1, .0165)], [(0, .018), (.08, .0155), (.21, .0235), (.40, .0190), (.72, .0180), (1, .0165)]
chain_stay = lambda path: K.Facet(path, [(0, CS_W), (180, CS_W), (90, CS_B), (-90, CS_T)], n=100, k=0.005, sym=False, flat=False)


def arm():
    """Alt kol: ana milde çift yataklı ağız, arkada Horst mafsalı; sağ kolun üstünde zincir şaklamasına karşı siyah lastik."""
    a = M.Part('arm'); CS = chain_stay(CS_PATH); eye1 = S.cyl(X(P1, 0.0272), X(P1, 0.0410), 0.0190, round_=0.0014); eye2 = S.cyl(X(P2, 0.0762), X(P2, 0.0908), 0.0177, round_=0.0014)  # ucu borunun boyunda yuvarlak biter
    yoke = S.inter(S.slab(F.soften(shapely.Polygon([(o.bb[1] + y, o.bb[2] + z) for y, z in ((.047, -.036), (.040, -.066), (.006, -.074), (-.012, -.060), (-.006, -.036), (.016, -.030))]), .006), -0.045, 0.045, 0.004), S.box(b(.017, -.052), (.0445, .05, .05), None, .008))
    body = S.union(S.union(CS, eye1, k=0.012), S.union(CS, eye2, k=0.003), S.cut(yoke, S.box(b(0.018, -0.054), (0.021, 0.012, 0.05), None, 0.005), k=0.002), k=0.012)
    fork = S.box(X(P2, 0.0827) - [0, 0, .0030], (0.0046, 0.024, 0.0205), None, 0.001)  # dropout kulağının girdiği yarık
    body = S.cut(body, S.cyl(X(P1, 0.0), X(P1, .06), 0.0118), S.cyl(X(P2, .06), X(P2, .10), 0.0070), fork, k=0.0006); a.add(M.solid(body.mirror(), 0.0016, half=True), 'paint')
    K.cap(a, P1, 0.0408, 0.0132); K.cap(a, P2, 0.0909, 0.0108, t=0.0022); F.bearing(a, P1, 0.0266, 0.0276, 0.0135)
    right = chain_stay([X(p, -p[0]) for p in CS_PATH]); a.add(M.solid(F.strip(right, 0.22, 0.84, -172, -34, 0.0028), 0.0015), 'rubber'); return a


# Üst kol: P3'te sele direğinin iki yanından geçer, tek kavisle dingile iner
SS_PATH = [X(P3, 0.0502), b(.1605, .012, .0500), b(.1535, -.038, .0500), b(.1390, -.092, .0503), b(.1195, -.143, .0520), b(.0975, -.200, .0580), b(.0730, -.266, .0730), b(.0480, -.334, .0828), b(.0260, -.396, .0830), b(.0090, -.440, .0830)]
SS_W, SS_T, SS_B = [(0, .0050), (.14, .0054), (.42, .0072), (.58, .0070), (.75, .0050), (1, .0046)], [(0, .0215), (.12, .0215), (.22, .0190), (.34, .0162), (.55, .0184), (.80, .0204), (1, .0185)], [(0, .0215), (.12, .0215), (.22, .0190), (.34, .0162), (.55, .0184), (.80, .0204), (1, .0185)]
seat_stay = lambda path: K.Facet(path, [(0, SS_W), (180, SS_W), (90, SS_B), (-90, SS_T)], n=100, k=0.005, sym=False, flat=False)


def stay():
    """Üst parça: üst kollar + dropout. Dingili, fren ayağını ve aktarıcı kulağını taşır; köprü sele direği ile teker arasındadır."""
    s = M.Part('stay'); ax = o.axR; dr = lambda y, z, x=0.0: ax + np.array([x, y, z]); SS = seat_stay(SS_PATH)
    dp = F.hull2([(ax, .0205), (P2, .0150), (b(.0390, -.352), .0205)])
    drop = S.slab(dp, 0.0786, 0.0870, 0.0014); lug = S.cyl(X(P2, 0.0786), X(P2, 0.0868), 0.0138, round_=0.001); axb = S.cyl(X(ax, 0.0750), X(ax, 0.0895), 0.0145, round_=0.0012); eye3 = S.cyl(X(P3, 0.0450), X(P3, 0.0556), 0.0225, round_=0.0018)
    bridge = S.Tube([b(.1500, -.0985, 0.0), b(.1495, -.0975, 0.030), b(.1430, -.088, 0.0475)], [(0, .022), (1, .030)], [(0, .0135), (1, .016)], 3.0, n=40, up=(0, 1, 0), flat=False)
    body = S.union(S.union(SS, drop, k=0.012), S.union(drop, axb, k=0.006), S.union(SS, eye3, k=0.010), S.union(SS, bridge, k=0.016), lug, k=0.003)
    cuts = [S.cyl(X(ax, .06), X(ax, .10), 0.0062), S.cyl(X(P2, .06), X(P2, .10), 0.0058), S.cyl(X(P3, .03), X(P3, .06), 0.0072)]
    body = S.cut(body, F.caliper_room(o, META['caliper']), k=0.0025)  # kaliper kolun iç yüzündeki yuvaya oturur
    s.add(M.solid(S.cut(body, *cuts, k=0.0006).mirror(), 0.0016, half=True), 'paint')
    s.add(M.solid(F.post_mount(o, META['caliper'], [dr(.056, .070, .0815), dr(.012, .054, .0795)]), 0.0013), 'paint')  # sol fren ayağı
    K.cap(s, P3, 0.0554, 0.0128); s.add(M.rod(X(ax, -0.0915), X(ax, 0.0905), 0.0060, seg=20), 'steel'); s.add(M.bolt(X(ax, 0.0895), (1, 0, 0), 0.0092, h=0.0032, hexr=0.0034, kind='dome'), 'ano'); s.add(M.ring(X(ax, -0.0920), X(ax, -0.0880), 0.0105, 0.0058, 28), 'ano')
    right = seat_stay([X(p, -p[0]) for p in SS_PATH]); s.add(M.solid(F.strip(right, 0.24, 0.52, 28, 158, 0.0040), 0.0015), 'rubber')
    hang = F.soften(F.hull2([(ax, .0125), (dr(-.027, .010), .0078)]), .002).difference(F.disc2(ax, .0061)); s.add(M.plate(hang, -0.0940, -0.0872, 0.0007), 'ano'); s.add(M.bolt(X(dr(-.027, .010), -0.0940), (-1, 0, 0), 0.0055, kind='cap'), 'steel', 1); return s


def rock():
    """Salıncak: P3 ile P4 arasında gövde renginde iki kalın plaka, yayın iki yanından geçer; alt uçları amortisörün gözüne yaklaşıp onu alttan iter."""
    r = M.Part('rock'); y0, y1 = P5[1] + .014, P3[1] - .026; t_ = lambda y: np.clip((y - y0) / (y1 - y0), 0, 1); off = lambda y: 0.0192 + (0.0405 - 0.0192) * t_(y) ** 2 * (3 - 2 * t_(y))
    main = F.chain2([(P3, .0225), (P3 + (P4 - P3) * .5 + [0, -.001, 0], .0235), (P4, .0215)]); tail = F.hull2([(P3 + [0, -.004, .004], .0150), (P5, .0128)]); shape = F.soften(main.union(tail), .010)
    plate = S.slab(shape, -0.0042, 0.0042, 0.0014); pl = S.cut(plate, *[S.cyl(X(p, -.02), X(p, .02), q) for p, q in ((P3, .0068), (P4, .0105), (P5, .0050))], k=0.0005)
    r.both(M.solid(F.warp_x(pl, lambda y, z: off(y), pad=0.045), 0.0013), 'paint'); K.cap(r, P4, 0.0446, 0.0140)
    for e in (1, -1): r.add(M.bolt(X(P5, e * 0.0234), (e, 0, 0), 0.0068, kind='dome'), 'ano', 1); r.add(M.rod(X(P3, e * .034), X(P3, e * .047), 0.0066, seg=16), 'steel', 1); r.add(M.rod(X(P4, e * .030), X(P4, e * .040), 0.0100, seg=20), 'steel', 1)
    r.add(M.rod(X(P5, -.0235), X(P5, .0235), 0.0049, seg=16), 'steel', 1); return r


PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock}
_m = (SLOT[0] + SLOT[1]) / 2; _a = [_m + [.0300, 0, 0], _m - [.0300, 0, 0]]
# ports: hortumların kadroya girdiği nokta ve dış yön. exit: arkada çıktığı kemik, nokta, yön. caliper: arka kaliperin dingile göre açısı.
META = {'ports': {'rear': [F.vec(_a[0]), [.55, .30, .78]], 'gear': [F.vec(_a[1]), [-.55, .30, .78]]}, 'exit': {'rear': ['arm', F.vec(b(.036, -.085, .040)), [0, .1, -1]], 'gear': ['arm', F.vec(b(.010, -.33, -.0855)), [0, 0, -1]]},
        'caliper': 0.26, 'caliperBone': 'stay', 'post': {'r': 0.0157, 'top': F.vec(TOP + UP * .0012), 'dir': F.vec(UP)}, 'shock': {'body': 'P6', 'pig': -1}}
VIEWS = lambda: F.side_views(o)
