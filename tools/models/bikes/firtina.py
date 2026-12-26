"""DR Monday: karbon yarış kadrosu. Üst boru, kafa borusundan arka kollara tek düz çizgi; derin, düz yanaklı alt boru; yay kadronun açıklığında durur,
kısa beyaz salıncak onu alttan iter; alt borunun altında köşeli siyah zırh. 29/27.5, 200 mm.
Ölçüler o.* içinden, konumlar b(y, z, x) ile orta göbeğe göre verilir."""
import numpy as np
import shapely
from jf import sdf as S, mesh as M, frame as F, kadro as K
from jf.frame import X

ID = 'firtina'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6; L = o.head; HALF = 0.0415; HR0, HR1 = 0.0295, 0.0268

# ---------------------------------------------------------------- borular
# Alt boru: önü düz iner, zırhın hizasında geriye kıvrılıp göbeğe varır; yanları düz, köşeleri dar pahlı
DT_S, DT_U, DT_R = [(0, .0270), (.16, .0288), (.6, .0300), (.8, .0320), (1, .0385)], [(0, .024), (.16, .0205), (1, .0195)], [(0, .030), (.16, .0265), (.30, .0335), (.44, .0360), (.60, .0315), (.72, .0245), (.84, .0165), (.93, .0215), (1, .0290)]
DT = K.Facet([b(.6000, .4675), b(.5030, .4117), b(.4220, .3700), b(.3392, .3245), b(.2559, .2760), b(.1930, .2335), b(.1223, .1773), b(.0700, .1350), b(.0260, .0800), b(-.0040, .0130)],
             [(0, DT_S), (90, DT_U), (-90, DT_R), K.bevel(52, DT_S, DT_U, .0045), K.bevel(-52, DT_S, DT_R, .0060)], n=112, k=0.0055)
# Üst boru: başta kafa borusunun boyunca yükselir, arkaya doğru incelir; sele direğinin içinde biter
TT_S, TT_U, TT_R = [(0, .0245), (.2, .0228), (.6, .0190), (1, .0165)], [(0, .031), (.2, .0265), (.6, .0205), (1, .0150)], [(0, .031), (.2, .0245), (.6, .0190), (1, .0150)]
TT = K.Facet([h(0.080, -0.004), b(0.566, 0.424), b(0.436, 0.259), b(0.3133, 0.0978), b(0.242, 0.004)], [(0, TT_S), (90, TT_U), (-90, TT_R), K.bevel(48, TT_S, TT_U, .0050), K.bevel(-48, TT_S, TT_R, .0050)], n=96, k=0.0055, flat=False)
# Sele direği: aşağıda dik, üst borunun üstünde sele borusunun eğimine yatar
ST = S.Tube([b(0.006, -0.006), b(0.085, -0.0055), b(0.180, -0.0015), b(0.262, 0.0085), b(0.318, 0.0105), b(0.360, 0.0040), b(0.3945, -0.0113)],
            [(0, .070), (.18, .050), (.45, .040), (.7, .040), (1, .0405)], [(0, .054), (.2, .044), (.45, .034), (.68, .037), (1, .0405)], [(0, 3.6), (.45, 3.2), (.75, 2.4), (1, 2)], n=96)


def frame():
    """Ana kadro: tek parça karbon gövde, salıncak ayakları, amortisör kulakları, zırh."""
    f = M.Part('frame'); HT, HTs = F.head_tube(o, HR0, HR1, 0.0022); shell = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), 0.0250, round_=0.0018)
    hub1 = S.cyl(X(P1, -0.0262), X(P1, 0.0262), 0.0182, round_=0.0014)
    # P4 ayağı: alt borunun arka yüzüne gömülü göbek; P6 kulakları: boruya yayılarak binen iki levha, arasında amortisörün gözü
    foot = S.union(S.cyl(X(P4, -.0322), X(P4, .0322), 0.0205, round_=.0025), S.slab(F.hull2([(P4, .0165), (b(.222, .243), .010), (b(.146, .205), .014), (b(.098, .160), .008)]), -0.0268, 0.0268, 0.006), k=0.010)
    ear = S.slab(F.soften(F.hull2([(P6, .0130), (b(.352, .318), .006), (b(.250, .262), .008)]), .004), -0.0235, 0.0235, 0.004); slot = S.slab(F.hull2([(P6, .0190), (P6 + [0, .012, -.030], .0190)]).union(F.disc2(P6, .0215)), -0.0152, 0.0152, 0.002)
    top = S.union(S.union(HTs, DT, TT, k=0.012), ear, k=0.012); low = S.union(DT, ST, shell, hub1, k=0.016)
    core = S.union(S.union(top, low, k=0.002), S.union(ST, TT, k=0.045), k=0.002); core = S.union(core, foot, k=0.010)
    sel = b(.398, -.0135); d = M.unit(np.array([0, .841, -.5407])); bores = [S.cyl(X(o.bb, -.06), X(o.bb, .06), 0.0195), S.cyl(X(P1, -.05), X(P1, .05), 0.0098), S.cyl(X(P4, -.05), X(P4, .05), 0.0090), S.cyl(X(P6, -.05), X(P6, .05), 0.0050), slot, S.cyl(sel - d * .022, sel + d * .03, 0.0158), S.cyl(h(-.02), h(L + .02), 0.0195)]
    f.add(M.solid(S.cut(core, *bores, k=0.0008), 0.0017, half=True), 'paint')
    F.headset(f, o, HR0, HR1, 'ano'); F.bb_cups(f, o, HALF); F.seat_clamp(f, sel - d * .009, sel + d * .0045, 0.0188, 'ano')
    # Zırh: alt yüzü örter, dirsekten sonra yanaklara da çıkar; köşeli, siyah
    z = K.poly((.1735, .2340), (.1735, .2560), (.0505, .1580), (.0030, .0985), (-.0315, .0300), (-.0315, .0040), (-.0060, .0010), (.0240, .0150), (.0330, .0560), (.0560, .1290), (.0980, .1665), (.1560, .2130)); z = shapely.Polygon([(o.bb[1] + y, o.bb[2] + q) for y, q in z.exterior.coords])
    f.add(M.solid(S.inter(K.guard(F.soften(z, .0020), 0.0355, S.union(DT, shell, k=.016), r=.0045), S.union(DT.grow(.0062), S.cyl(X(o.bb, -.0345), X(o.bb, .0345), 0.0312, round_=.003), k=.012), k=.004), 0.0015, half=True), 'rubber')
    for a in (24, 156): F.port(f, DT, 0.150, np.radians(-a), 'rubber')
    for e in (1, -1): f.add(M.bolt(X(P6, e * 0.0235), (e, 0, 0), 0.0066, kind='dome'), 'steel', 1)
    f.add(M.rod(X(P6, -.0225), X(P6, .0225), 0.0049, seg=16), 'steel', 1); return f


# Alt kol: göbeğin arkasında yüksek, dingile dek düz ve ince; dingilden 12 cm önce kaliperin ve dişlilerin yanından geçecek kadar açılır
CS_PATH = [X(P1, 0.0338), b(0.034, -0.022, 0.0385), b(0.014, -0.068, 0.0425), b(-0.001, -0.128, 0.0462), b(-0.004, -0.206, 0.0572), b(-0.0035, -0.268, 0.0796), b(-0.003, -0.318, 0.0856), X(P2, 0.0842)]
CS_W, CS_T, CS_B = [(0, .0063), (.10, .0068), (.42, .0085), (.56, .0080), (.72, .0058), (1, .0058)], [(0, .018), (.10, .024), (.22, .024), (.42, .0190), (.72, .0190), (1, .0165)], [(0, .018), (.10, .020), (.22, .021), (.42, .0205), (.72, .0190), (1, .0165)]
chain_stay = lambda path: K.Facet(path, [(0, CS_W), (180, CS_W), (90, CS_B), (-90, CS_T)], n=100, k=0.005, sym=False, flat=False)


def arm():
    """Alt kol: ana milde çift yataklı ağız, arkada Horst mafsalı; sağ kolun üstünde zincir şaklamasına karşı siyah lastik."""
    a = M.Part('arm'); CS = chain_stay(CS_PATH); eye1 = S.cyl(X(P1, 0.0272), X(P1, 0.0410), 0.0190, round_=0.0014); eye2 = S.cyl(X(P2, 0.0762), X(P2, 0.0893), 0.0155, round_=0.0012)
    yoke = S.inter(S.slab(F.soften(shapely.Polygon([(o.bb[1] + y, o.bb[2] + z) for y, z in ((.047, -.036), (.040, -.066), (.006, -.074), (-.012, -.060), (-.006, -.036), (.016, -.030))]), .006), -0.045, 0.045, 0.004), S.box(b(.017, -.052), (.0445, .05, .05), None, .008))
    body = S.union(S.union(CS, eye1, k=0.012), S.union(CS, eye2, k=0.008), S.cut(yoke, S.box(b(0.018, -0.054), (0.021, 0.012, 0.05), None, 0.005), k=0.002), k=0.012)
    fork = S.box(X(P2, 0.0827), (0.0046, 0.024, 0.0235), None, 0.001)  # dropout kulağının girdiği yarık
    body = S.cut(body, S.cyl(X(P1, 0.0), X(P1, .06), 0.0118), S.cyl(X(P2, .06), X(P2, .10), 0.0070), fork, k=0.0006); a.add(M.solid(body.mirror(), 0.0016, half=True), 'paint')
    K.cap(a, P1, 0.0408, 0.0132); K.cap(a, P2, 0.0891, 0.0104, t=0.0022); F.bearing(a, P1, 0.0266, 0.0276, 0.0135)
    right = chain_stay([X(p, -p[0]) for p in CS_PATH]); a.add(M.solid(F.strip(right, 0.22, 0.84, -172, -34, 0.0028), 0.0015), 'rubber'); return a


# Üst kol: P3'te sele direğinin iki yanından geçer, tek kavisle dingile iner
SS_PATH = [X(P3, 0.0502), b(.1585, .012, .0500), b(.1575, -.038, .0500), b(.1410, -.092, .0503), b(.1195, -.143, .0520), b(.0975, -.200, .0580), b(.0730, -.266, .0730), b(.0480, -.334, .0828), b(.0260, -.396, .0830), b(.0090, -.440, .0830)]
SS_W, SS_T, SS_B = [(0, .0050), (.14, .0054), (.42, .0072), (.58, .0070), (.75, .0050), (1, .0046)], [(0, .0215), (.14, .0200), (.38, .0215), (.65, .0225), (.85, .0215), (1, .0185)], [(0, .0215), (.14, .0190), (.38, .0215), (.65, .0225), (.85, .0215), (1, .0185)]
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
    s.add(M.solid(F.post_mount(o, META['caliper'], [dr(.056, .070, .0838), dr(.012, .054, .0830)]), 0.0013), 'paint')  # sol fren ayağı
    K.cap(s, P3, 0.0554, 0.0128); s.add(M.rod(X(ax, -0.0915), X(ax, 0.0905), 0.0060, seg=20), 'steel'); s.add(M.bolt(X(ax, 0.0895), (1, 0, 0), 0.0092, h=0.0032, hexr=0.0034, kind='dome'), 'ano'); s.add(M.ring(X(ax, -0.0920), X(ax, -0.0880), 0.0105, 0.0058, 28), 'ano')
    right = seat_stay([X(p, -p[0]) for p in SS_PATH]); s.add(M.solid(F.strip(right, 0.36, 0.86, 28, 158, 0.0026), 0.0015), 'rubber')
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
_p = [DT.surf(0.150, np.radians(a)) for a in (-24, -156)]
# ports: hortumların kadroya girdiği nokta ve dış yön. exit: arkada çıktığı kemik, nokta, yön. caliper: arka kaliperin dingile göre açısı.
META = {'ports': {'rear': [F.vec(_p[0]), [.75, .1, -.4]], 'gear': [F.vec(_p[1]), [-.75, .1, -.4]]}, 'exit': {'rear': ['arm', F.vec(b(.036, -.085, .040)), [0, .1, -1]], 'gear': ['arm', F.vec(b(.010, -.33, -.0855)), [0, 0, -1]]},
        'caliper': 0.26, 'caliperBone': 'stay', 'post': {'r': 0.0157, 'top': F.vec(b(.4015, -.0157)), 'dir': F.vec(M.unit(np.array([0, .841, -.5407])))}, 'shock': {'body': 'P6', 'pig': -1}}
VIEWS = lambda: F.side_views(o)
