"""Fırtına DH: hidroform alüminyum yarış kadrosu. Dik yaylı amortisör, Horst mafsallı arka üçgen, 29/27.5.
Öteki kadrolar için örnek dosyadır: ölçüler o.* içinden, konumlar b(y, z, x) ile orta göbeğe göre verilir."""
import numpy as np
import shapely
from jf import sdf as S, mesh as M, frame as F
from jf.frame import X

ID = 'firtina'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6; L = o.head; HALF = 0.0415; HR0, HR1 = 0.0292, 0.0252

# ---------------------------------------------------------------- borular
DT = S.Tube([h(0.036, 0.0), h(0.030, -0.055), b(0.408, 0.362), b(0.255, 0.232), b(0.115, 0.112), b(0.018, 0.026)], [(0, .048), (.12, .053), (.45, .060), (.8, .066), (1, .074)], [(0, .062), (.12, .062), (.45, .057), (.8, .052), (1, .046)], [(0, 2.3), (.15, 2.7), (.6, 3.1), (1, 3.0)], n=96)
TT = S.Tube([h(L - 0.022, 0.0), h(L - 0.026, -0.06), b(0.545, 0.30), b(0.448, 0.10), b(0.392, -0.015), b(0.378, -0.056)], [(0, .046), (.2, .043), (.6, .036), (1, .033)], [(0, .046), (.2, .041), (.55, .034), (1, .034)], [(0, 2.2), (.3, 2.8), (1, 2.6)], n=96)
ST = S.Tube([b(0.012, -0.004), b(0.09, -0.0125), b(0.20, -0.020), b(0.31, -0.036), b(0.43, -0.0688)], [(0, .052), (.22, .044), (.5, .038), (1, .0368)], [(0, .040), (.25, .034), (.5, .036), (1, .0368)], [(0, 3), (.4, 2.4), (.7, 2), (1, 2)], n=80)


def frame():
    """Ana kadro: borular, dövme alt düğüm, salıncak yuvası, amortisör kulakları."""
    f = M.Part('frame'); HT, HTs = F.head_tube(o, HR0, HR1, 0.0018); shell = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), 0.0246, round_=0.0016)
    hub1 = S.cyl(X(P1, -0.0262), X(P1, 0.0262), 0.0178, round_=0.0014)
    knot = S.inter(S.slab(F.soften(F.hull2([(P1, .0165), (o.bb, .021), (b(.072, .072), .012), (P6, .013)]), .004), -0.024, 0.024, 0.004), S.box(b(.05, .03), (.03, .09, .09), None, .01))
    ears = S.slab(F.hull2([(P6, .0138), (b(.052, .064), .020), (b(.058, .036), .012)]), -0.0225, 0.0225, 0.0022); slot = S.box(P6 + np.array([0, .012, .002]), (0.0150, 0.0275, 0.030), None, 0.002)
    boss4 = S.union(S.cyl(X(P4, -0.0205), X(P4, 0.0205), 0.0165, round_=0.0014), S.slab(F.hull2([(P4, .0135), (b(.262, -.030), .016), (b(.312, -.036), .013)]), -0.0175, 0.0175, 0.004), k=0.004)
    # kafa takviyesi: iki borunun arasını kapatan, arkası oyuk levha
    d, t = [DT.at(q)[0] for q in (.05, .20)], [TT.at(q)[0] for q in (.05, .24)]; m = (d[1] + t[1]) / 2 + (HTs.lo + HTs.hi - d[1] - t[1]) * [0, .10, .10]
    gus = S.slab(F.soften(shapely.Polygon([q[1:] for q in (d[0], d[1], m, t[1], t[0])]), .004), -0.0065, 0.0065, 0.003)
    top = S.union(S.union(HTs, DT, TT, gus, k=0.007), S.union(ST, TT, k=0.006)); low = S.union(DT, ST, shell, hub1, knot, k=0.011)
    core = S.union(top, low, S.union(boss4, ST, k=0.009), k=0.004); core = S.union(core, S.cut(ears, slot, k=0.0008), k=0.006)
    bores = [S.cyl(X(o.bb, -.06), X(o.bb, .06), 0.0195), S.cyl(X(P1, -.05), X(P1, .05), 0.0098), S.cyl(X(P4, -.05), X(P4, .05), 0.0088), S.cyl(X(P6, -.05), X(P6, .05), 0.0050), slot, S.cyl(b(0.33, -0.0416), b(0.45, -0.0743), 0.0158), S.cyl(h(-.02), h(L + .02), 0.0195)]
    f.add(M.solid(S.cut(core, *bores, k=0.0006), 0.0019, half=True), 'paint')
    for A, B, kw in ((HTs, DT, {}), (HTs, TT, {}), (ST, TT, {}), (DT, shell, dict(keep=lambda c: c[1] < o.bb[1] + 0.004 or c[2] > o.bb[2] + 0.02))):
        w = M.weld(A, B, r=0.0030, **kw)
        if w: f.add(w, 'weld', 2)
    F.headset(f, o, HR0, HR1, 'anoC'); F.bb_cups(f, o, HALF); F.seat_clamp(f, b(0.4205, -0.0662), b(0.4335, -0.0697), 0.0186)
    f.add(M.solid(F.strip(DT, 0.50, 0.93, 28, 152, 0.0026), 0.0016), 'rubber')
    for a in (22, 158): F.port(f, DT, 0.17, np.radians(-a), 'rubber')
    for k in range(3):  # zincir kılavuzu tırnakları (sağ)
        t = np.radians(-100 + 75 * k); q = o.bb + np.array([0, np.sin(t), np.cos(t)]) * 0.028; f.add(M.plate(F.hull2([(q, .0052), (o.bb + (q - o.bb) * .7, .009)]).difference(F.disc2(q, .0024)), -HALF, -HALF + 0.0045, 0.0005), 'paint', 1)
    for e in (1, -1): f.add(M.bolt(X(P6, e * 0.0225), (e, 0, 0), 0.0062, kind='dome'), 'steel', 1)
    f.add(M.rod(X(P6, -.0225), X(P6, .0225), 0.0049, seg=16), 'steel', 1); return f


# Kollar dingilden 11-12 cm önce dışa açılır: kaliper (diskin iki yanına 17 mm) iç yüzlerinin arasında kalır
CS_PATH = [X(P1, 0.0335), b(0.036, -0.020, 0.0385), b(0.020, -0.066, 0.0425), b(0.010, -0.130, 0.0465), b(0.004, -0.206, 0.0570), b(0.002, -0.268, 0.0798), b(0.000, -0.318, 0.0860), X(P2, 0.0842)]
CS_W, CS_H, CS_E = [(0, .0125), (.10, .0135), (.22, .0140), (.42, .0185), (.56, .0170), (.72, .0118), (1, .0118)], [(0, .036), (.10, .044), (.22, .046), (.42, .036), (.72, .030), (1, .032)], [(0, 3.4), (.3, 3.6), (.6, 3.0), (1, 3.2)]


def arm():
    """Alt kol: ana milde çift yataklı ağız, zincir dişlisi ile lastik arasından geçen ince-yüksek kesit, arkada Horst mafsalı."""
    a = M.Part('arm'); CS = S.Tube(CS_PATH, CS_W, CS_H, CS_E, n=96, flat=False); eye1 = S.cyl(X(P1, 0.0272), X(P1, 0.0410), 0.0185, round_=0.0014); eye2 = S.cyl(X(P2, 0.0760), X(P2, 0.0895), 0.0150, round_=0.0012)
    yoke = S.inter(S.slab(F.soften(shapely.Polygon([(o.bb[1] + y, o.bb[2] + z) for y, z in ((.050, -.036), (.044, -.064), (.010, -.072), (-.004, -.060), (.000, -.036), (.020, -.030))]), .006), -0.045, 0.045, 0.004), S.box(b(.02, -.05), (.0445, .05, .05), None, .008))
    body = S.union(S.union(CS, eye1, k=0.010), S.union(CS, eye2, k=0.008), S.cut(yoke, S.box(b(0.022, -0.052), (0.021, 0.013, 0.05), None, 0.005), k=0.002), k=0.010)
    fork = S.box(X(P2, 0.0827), (0.0046, 0.024, 0.0235), None, 0.001)  # dropout kulağının girdiği yarık
    body = S.cut(body, S.cyl(X(P1, 0.0), X(P1, .06), 0.0118), S.cyl(X(P2, .06), X(P2, .10), 0.0070), fork, k=0.0006); a.add(M.solid(body.mirror(), 0.0017, half=True), 'paint')
    F.pivot_cap(a, P1, 0.0408, 0.0128, 'anoC'); F.pivot_cap(a, P2, 0.0893, 0.0100, 'anoC'); F.bearing(a, P1, 0.0266, 0.0276, 0.0135)
    right = S.Tube([X(p, -p[0]) for p in CS_PATH], CS_W, CS_H, CS_E, n=96, flat=False); a.add(M.solid(F.strip(right, 0.24, 0.84, -165, -15, 0.0026), 0.0015), 'rubber'); return a


def stay():
    """Üst parça: üst kollar + dropout. Dingili, fren ayağını ve aktarıcı kulağını taşır."""
    s = M.Part('stay'); ax = o.axR; dr = lambda y, z, x=0.0: ax + np.array([x, y, z])
    SS = S.Tube([X(P3, 0.0465), P3 + [0.0490, -0.030, -0.030], P3 + [0.0545, -0.092, -0.093], P3 + [0.0660, -0.132, -0.135], P3 + [0.0852, -0.170, -0.178], P3 + [0.0868, -0.200, -0.210], dr(0.034, 0.026, 0.0855)], [(0, .0120), (.12, .0150), (.42, .0165), (.62, .0125), (1, .0112)], [(0, .026), (.12, .025), (.5, .024), (.85, .028), (1, .034)], [(0, 3.2), (.4, 2.8), (1, 3.2)], n=90, flat=False)
    dp = F.soften(shapely.unary_union([F.hull2([(ax, .0205), (dr(.036, .026), .0165)]), F.hull2([(ax, .0190), (P2, .0145)]), F.hull2([(P2, .0145), (dr(.036, .026), .0165)])]), .005)
    drop = S.slab(dp, 0.0786, 0.0868, 0.0012); lug = S.cyl(X(P2, 0.0786), X(P2, 0.0868), 0.0138, round_=0.001); axb = S.cyl(X(ax, 0.0750), X(ax, 0.0895), 0.0145, round_=0.0012); eye3 = S.cyl(X(P3, 0.0405), X(P3, 0.0530), 0.0142, round_=0.0014)
    bridge = S.Tube([X(P3 + [0, .004, .014], 0.0), X(P3 + [0, .003, .013], 0.028), X(P3 + [0, -.004, .004], 0.046)], [(0, .020), (1, .024)], [(0, .013), (1, .018)], 2.8, n=40, up=(0, 1, 0), flat=False)
    body = S.union(S.union(SS, drop, axb, k=0.008), S.union(SS, eye3, bridge, k=0.008), lug, k=0.004)
    cuts = [S.cyl(X(ax, .06), X(ax, .10), 0.0062), S.cyl(X(P2, .06), X(P2, .10), 0.0058), S.cyl(X(P3, .03), X(P3, .06), 0.0072), S.slab(F.hull2([(dr(.012, .030), .0045), (dr(.026, .029), .0060)]), .06, .10)]
    s.add(M.solid(S.cut(body, *cuts, k=0.0006).mirror(), 0.0017, half=True), 'paint')
    s.add(M.solid(F.post_mount(o, META['caliper'], [dr(.058, .056, .0838), dr(.004, .052, .0820)]), 0.0013), 'paint')  # sol fren ayağı
    F.pivot_cap(s, P3, 0.0528, 0.0105, 'anoC'); s.add(M.rod(X(ax, -0.0915), X(ax, 0.0905), 0.0060, seg=20), 'steel'); s.add(M.bolt(X(ax, 0.0895), (1, 0, 0), 0.0092, h=0.0032, hexr=0.0034, kind='dome'), 'ano'); s.add(M.ring(X(ax, -0.0920), X(ax, -0.0880), 0.0105, 0.0058, 28), 'ano')
    hang = F.soften(F.hull2([(ax, .0125), (dr(-.027, .010), .0078)]), .002).difference(F.disc2(ax, .0061)); s.add(M.plate(hang, -0.0940, -0.0872, 0.0007), 'ano'); s.add(M.bolt(X(dr(-.027, .010), -0.0940), (-1, 0, 0), 0.0055, kind='cap'), 'steel', 1); return s


def rock():
    """Salıncak: önde amortisörü, arkada üst kolları tutan iki boşaltılmış CNC plaka."""
    r = M.Part('rock'); off = F.lerp_z([(P3[2] - .02, 0.0345), (P3[2] + .02, 0.0345), (P4[2] - .035, 0.0285), (P4[2] + .012, 0.0265), (P5[2] - .010, 0.0192), (P5[2] + .02, 0.0192)])
    q = lambda t, y: P4 + (P3 - P4) * t + np.array([0, y, 0]); shape = F.soften(shapely.unary_union([F.chain2([(P3, .0135), (q(.52, .010), .0145), (P4, .0195)]), F.chain2([(P4, .0195), (P4 + (P5 - P4) * .5 + [0, .003, -.002], .0150), (P5, .0130)])]), .012)
    holes = [F.hull2([(q(.30, .004), .0062), (q(.46, .008), .0058)]), F.hull2([(q(.62, .007), .0056), (q(.80, .003), .0046)])]
    plate = S.slab(shape, -0.0042, 0.0042, 0.0012); shallow = S.slab(shape.buffer(-.0042), 0.0024, 0.02, 0.0006); pads = S.union(*[S.cyl(X(p, -.0042), X(p, .0050), rr, round_=.0008) for p, rr in ((P3, .0132), (P4, .0185), (P5, .0125))])
    pl = S.union(S.cut(plate, shallow, *[S.slab(g, -.02, .02) for g in holes], k=0.0007), pads, k=0.0008); pl = S.cut(pl, *[S.cyl(X(p, -.02), X(p, .02), rr) for p, rr in ((P3, .0068), (P4, .0105), (P5, .0050))], k=0.0005)
    r.both(M.solid(F.warp_x(pl, lambda y, z: off(z), pad=0.045), 0.0011), 'link'); F.pivot_cap(r, P4, 0.0312, 0.0125, 'anoC')
    for e in (1, -1): r.add(M.bolt(X(P5, e * 0.0242), (e, 0, 0), 0.0065, kind='dome'), 'steel', 1); r.add(M.rod(X(P3, e * .034), X(P3, e * .046), 0.0066, seg=16), 'steel', 1)
    r.add(M.rod(X(P5, -.024), X(P5, .024), 0.0049, seg=16), 'steel', 1); return r


PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock}
_p = [DT.surf(0.17, np.radians(a)) for a in (-22, -158)]
# ports: hortumların kadroya girdiği nokta ve dış yön. exit: arkada çıktığı kemik, nokta, yön. caliper: arka kaliperin dingile göre açısı.
META = {'ports': {'rear': [F.vec(_p[0]), [.75, -.1, .65]], 'gear': [F.vec(_p[1]), [-.75, -.1, .65]]}, 'exit': {'rear': ['arm', F.vec(b(.040, -.085, .040)), [0, .1, -1]], 'gear': ['arm', F.vec(b(.012, -.33, -.0855)), [0, 0, -1]]},
        'caliper': 0.26, 'caliperBone': 'stay', 'post': {'r': 0.0157, 'top': F.vec(b(0.4335, -0.0697)), 'dir': F.vec(M.unit(np.array([0, .12, -.0327])))}, 'shock': {'body': 'P6', 'pig': -1}}
VIEWS = lambda: F.side_views(o)
