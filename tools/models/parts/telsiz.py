"""Telsiz grubun kolu. crank_tel: eni boyunca neredeyse eşit, düz yanaklı geniş kol; göbeğin önünde siyah gömme kapak. Çerçeve parts/drive.py ile aynıdır. Aktarıcısı: parts/aktarici_st.py (trans)."""
import numpy as np
import shapely
import shapely.affinity
from jf import bake, frame as F, mesh as M, sdf as S
from parts import drive as D

UX = D.UX; D.FACE['crank_tel'] = .0865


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


PARTS = {'crank_tel': crank}
def OCCLUDERS(P): return {n: bake.Occluder([P[n]]) for n in P}
META = {'crank_tel': {'face': D.FACE['crank_tel']}}
