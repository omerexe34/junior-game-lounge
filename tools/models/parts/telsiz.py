"""Telsiz grubun parçaları. mech_tel: kulağı dingilin üstünde, gümüş mavi çerçevesi iri siyah kavramaya iner, arkasında takma pil çapraz durur; kablosu yoktur, kafesi geniş
siyah levhadır. crank_tel: eni boyunca neredeyse eşit, düz yanaklı geniş kol; göbeğin önünde siyah gömme kapak. Çerçeve parts/drive.py ile aynıdır: başlangıç dingil, x = 0 zincir düzlemi, −x dışarı."""
import numpy as np
import shapely
import shapely.affinity
from jf import bake, frame as F, mesh as M, sdf as S
from parts import drive as D

J0, J1 = (-.117, .044), (-.212, .003); X3, UX = D.X3, D.UX
D.MECH['mech_tel'] = dict(J0=J0, J1=J1, T=13, drum=.0190, cover='ano'); D.FACE['crank_tel'] = .0865
c = lambda y, z, r: (X3(0, (y, z)), r)
slope = lambda y, z: .0125 * np.clip((-.050 - y) / .055, 0, 1)  # çerçeve kafese doğru içeri iner


def body():
    """Dingil kulağı, çerçevenin ön kolu ve alt köprüsü (gümüş mavi), arkada çapraz pil, altta iri siyah kavrama."""
    p = D.Kit('mech_tel.body', 1.6, (1.0, 1.25)); put = lambda s, mat, lv='0123', d=.0009: p.put(M.solid(s, d), mat, lv)
    front = F.soften(F.chain2([c(0, 0, .0165), c(-.030, .0010, .0125), c(-.056, .0030, .0115), c(-.082, .0200, .0100), c(-.104, .0400, .0125)]), .010)
    rear = F.soften(F.chain2([c(-.0480, -.0040, .0120), c(-.0700, -.0060, .0095), c(-.0920, .0120, .0095), c(-.108, .0330, .0100)]), .008)
    face = S.union(S.slab(front, -.0450, -.0300, .0034), S.slab(rear, -.0420, -.0290, .0028), k=.0022)
    face = S.cut(face, S.slab(F.hull2([c(-.062, .0085, .0032), c(-.083, .0225, .0030)]), -.0600, -.0432, .0008), S.cyl(X3(-.06, (-.0440, .0010)), X3(-.0432, (-.0440, .0010)), .0066, round_=.0004), k=.0007)
    put(F.warp_x(face, slope, pad=.016), 'crank', d=.0008)
    e, f = M.unit(np.array([0, -.62, .78])), M.unit(np.array([0, .78, .62])); q = X3(-.0350, (-.0680, -.0330)); R = np.stack([UX, e, f])  # pil: çerçevenin arkasına çapraz takılır
    put(S.box(q, (.0125, .0330, .0150), R, .0034), 'plastic', d=.0010); put(S.box(q - f * .0165, (.0105, .0270, .0022), R, .0012), 'ano', '01', .0010); p.put(M.rod(q + [-.0121, 0, 0] - e * .020, q + [-.0128, 0, 0] - e * .020, .0026, seg=12), 'alloy', '01')
    put(S.slab(F.soften(F.chain2([c(-.050, .0, .0100), c(-.078, .016, .0090), c(J0[0] + .010, J0[1] - .002, .0110)]), .006), -.0290, -.0215, .0018), 'plastic', '012')
    put(S.cyl(X3(-.0340, J0), X3(-.0086, J0), .0205, round_=.0030), 'plastic', d=.0010); put(S.slab(F.hull2([c(*J0, .0150), c(-.092, .0300, .0105)]), -.0350, -.0120, .0030), 'plastic', '012', .0011)
    x = -.0340; p.put(M.lathe([(.0150, -.001), (.0150, .0006), (.0140, .0014), (.0048, .0014), (.0048, .0004), (0, .0004)], X3(x, J0), -UX, 26), 'ano', '012')
    p.put(M.lathe([(.0058, -.001), (.0058, .0006), (.0048, .0014), (.0026, .0014), (.0026, .0004), (0, .0004)], X3(-.0436, (-.0440, .0010)), -UX, 18), 'steel', '012'); p.put(M.bolt(X3(-.0450, (0, 0)), -UX, .0088, h=.0016, hexr=.0040, kind='flat', seg=22), 'ano', '012'); return p


def cage():
    """Kafes: dışta kavramadan alt makaraya kadar geniş siyah levha, altta öne ve arkaya uzanan iki tırnaklı halka; içte dar levha."""
    p = D.Kit('mech_tel.cage', 1.4); T = 13; J, K = np.array(J0), np.array(J1); u = (K - J) / np.linalg.norm(K - J); w = np.array([u[1], -u[0]]); at = lambda s, t: X3(0, J + u * s * np.linalg.norm(K - J) + w * t)  # t: arkaya +
    out = F.soften(shapely.unary_union([F.chain2([(at(0, 0), .0185), (at(.30, -.0010), .0118), (at(.72, -.0015), .0100), (at(1, 0), .0185)]), F.chain2([(at(1, .0050), .0130), (at(.93, .0270), .0085), (at(.88, .0370), .0060)]), F.chain2([(at(1, 0), .0130), (at(1.10, -.0230), .0065)])]), .007)
    win = [D.round_(shapely.Point(*X3(0, K)[1:]).buffer(.0142).difference(shapely.Point(*X3(0, K)[1:]).buffer(.0075)).difference(F.hull2([(at(.6, 0), .0030), (at(1.4, 0), .0030)])), .0012), F.hull2([(at(.950, .0225), .0032), (at(.905, .0320), .0022)])]
    inn = F.soften(F.chain2([(at(0, 0), .0112), (at(.35, .0040), .0070), (at(.68, .0040), .0064), (at(1, 0), .0095)]), .006); iw = [F.hull2([(at(.38, .0040), .0034), (at(.62, .0040), .0030)])]
    for e, g, W, mat in ((-1, out, win, 'ano'), (1, inn, iw, 'steel')):
        x = sorted((e * .0064, e * .0086)); cut = lambda t: shapely.unary_union([q.simplify(t) for q in W]); b = (.0006, 0) if e < 0 else (0, .0004)
        for q, (a, d, h) in enumerate(((.00006, .008, .00006), (.0003, .010, .0003), (.0010, .014, .0012))): p.fix(D.sheet(D.dotted(g.simplify(a), d).difference(cut(h)), *x, *(b if not q else ())), mat, q)
        p.fix(D.sheet(g.simplify(.0025), *x), mat, 3)
    for q in (J, K): D.pulley(p, q, T)
    p.put(M.bolt(X3(.0080, J), UX, .0044, h=.0014, hexr=.0021, kind='dome', seg=16), 'steel', '01'); p.put(M.bolt(X3(-.0086, K), -UX, .0052, h=.0016, hexr=.0023, kind='dome', seg=16), 'steel', '01'); p.put(M.lathe([(.0040, -.0002), (.0040, .0008), (.0030, .0012), (0, .0012)], X3(.0080, K), UX, 14), 'steel', '01')
    return p


def crank():
    """170 mm karbon kol: göbekten pedala neredeyse eşit kalın, geniş pahlı; dış yüzde mil başından çıkan siyah gömme kapak, üstünde grubun açık renk işareti."""
    p = D.Kit('crank_tel'); L = .170; face = D.FACE['crank_tel']; at = lambda x, z=0., y=0.: np.array([x, y, z])
    H = [(0, .0225), (.014, .0220), (.032, .0200), (.055, .0184), (.085, .0176), (.115, .0172), (.140, .0168), (.156, .0166), (L, .0166)]; base = D.fillet(shapely.unary_union([D.band(H), D.disc(0, 0, .0225, 40), D.disc(0, L, .0166, 40)]), .008)
    xo = D.fun([(-.03, .0742), (0, .0742), (.03, .0750), (.07, .0776), (.11, .0808), (.145, .0838), (L, .0852), (L + .02, .0855)]); cap = D.round_(D.band([(.0165, .0088), (.030, .0098), (.066, .0098), (.078, .0080)]), .0024)
    for side in (1, -1):
        left = side > 0; T = None if left else D.RIGHT; put = lambda mesh, mat, lv='0123', far=None, k=None: p.put(mesh, mat, lv, far, k, R=T); r0 = .0528 if left else .0575; xi = D.fun([(-.03, r0), (0, r0), (.016, r0 + .0006), (.040, .0602), (.075, .0650), (.115, .0690), (.145, .0722), (L, .0742), (L + .02, .0748)])
        for q in range(4): p.fix(D.arm_loft(q, base, xi, xo, .0036, .0030, None, [(0, .0136, .0712), (L, .0122, None)], [(L, .0124), (0, .0124)], (cap, .0012, 20)), 'crank', q, R=T)
        D.eye_end(put, L, .0738, .0742, face, .0122, .0091)
        # gömme kapak ve işaret: kolun eğimini izler
        tilt = lambda y, z, h: xo(np.asarray(z, float)) + h
        def flat(g, h, d):
            m = shapely.constrained_delaunay_triangles(g.segmentize(d)); V, F_ = [], []
            for t in m.geoms: k = len(V); a = np.array(t.exterior.coords)[:3]; a = a if (a[1] - a[0])[0] * (a[2] - a[0])[1] > (a[1] - a[0])[1] * (a[2] - a[0])[0] else a[::-1]; V += [(float(tilt(y, z, h)), y, z) for y, z in a]; F_.append((k, k + 1, k + 2))
            return M._outward(np.array(V), np.tile(M.unit(np.array([1., 0, -.036])), (len(V), 1)), np.array(F_, int))
        put(flat(cap.buffer(.0004), -.0004, .02), 'plastic', '0123')
        bar = lambda a, b, r=.0011: F.hull2([(np.array([0, *a]), r), (np.array([0, *b]), r)]); s_ = shapely.unary_union([bar((-.0036, -.0070), (.0036, -.0014)), bar((.0036, -.0070), (-.0036, -.0014)), bar((-.0036, .0030), (.0036, .0030)), bar((.0036, .0030), (.0018, .0010))])  # X1; kol öne bakarken okunur
        s_ = shapely.affinity.translate(s_, 0, .057)
        for h in getattr(s_, 'geoms', [s_]): put(flat(h, -.0001, .02), 'label', '01')
        put(M.lathe([(.0134, .0728), (.0134, .0735), (.0128, .0740), (.0080, .0740), (.0077, .0734), (.0077, .0714)], at(0), UX, 24), 'anoC', '0'); put(M.lathe([(.0135, .0730), (.0135, .0740), (.0077, .0740)], at(0), UX, 14), 'anoC', '1'); D.screw(put, at(.0716), UX, .0076, .0010, .0046, 'flat', 22)
        for q, n in (('0', 26), ('1', 14), ('23', 7)):
            if left: p.put(M.rod(at(-.056), at(.070 if q < '2' else .056), .0120, seg=n, caps=False), 'alloy', q)
        r1, x0 = (.0172, .0478) if left else (.0203, .0518)
        for q, n in (('0', 26), ('1', 14)): put(M.lathe([(.0121, x0), (r1 - .0005, x0), (r1, x0 + .0005), (r1, .0592 if not left else .0526)], at(0), UX, n), 'ano' if left else 'crank', q)
    return p


PARTS = {'mech_tel.body': body, 'mech_tel.cage': cage, 'crank_tel': crank}
def OCCLUDERS(P): return {n: bake.Occluder(list(P.values()) if n[0] == 'm' else [P[n]]) for n in P}
META = {'crank_tel': {'face': D.FACE['crank_tel']}}
VIEWS = {'sag': ((-.75, .1, .12), (0, -.09, 0), 24), 'ic': ((.75, .15, -.3), (0, -.09, 0), 24)}
