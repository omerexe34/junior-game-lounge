"""Ayakkabılar (spor, bez, flat, dh) ve çorap. Çift; sol ayak modellenir, sağ aynası. Ağırlık: foot + toe (parmak kökünden bükülür), bilekli modelde üstte shin.
Kalıp: boyuna kesitli ayak + bilek gövdesi; üstünde basamaklı paneller, bağcık açıklığı, dolgulu ağız; altında ayrı taban.
Resim uzayı (z, θ): z topuktan buruna, θ ayağın uzun ekseni çevresinde açı (0 üst, + dış yan, - iç yan). Kare (0..1): sol yarı saya, sağ alt çeyrek taban altı. JS: src/models/gear/ayak.js."""
import numpy as np
import shapely
from jf import body as B, fast, mesh as M, sdf as S
from jf.soft import SPart

sm = lambda t: (lambda q: q * q * (3 - 2 * q))(np.clip(t, 0, 1))
TABAN = [(.171, -.0925), (.192, -.0845), (.2065, -.060), (.2135, -.030), (.2165, 0), (.2200, .030), (.2262, .060), (.2312, .090), (.2305, .120), (.2245, .150), (.2125, .178), (.1950, .2010), (.1735, .2150), (.1525, .2155), (.1360, .2035), (.1262, .180), (.1205, .150), (.1192, .120), (.1225, .090), (.1275, .060), (.1305, .030), (.1315, 0), (.1335, -.030), (.1385, -.060), (.1500, -.0845)]  # sayanın tabana oturduğu çizgi (x, z), sol ayak
Z = np.array([-.093, -.082, -.062, -.030, .000, .030, .060, .090, .120, .150, .180, .203, .219])
CX = np.array([.1705, .1710, .1720, .1735, .1735, .1755, .1775, .1770, .1748, .1722, .1690, .1660, .1640])
TOP = np.array([.094, .098, .102, .106, .108, .108, .1035, .0925, .0790, .0690, .0620, .0575, .0540])
ZR, TR = (-.105, .235), 104.0; AX = .010  # resim uzayının sınırları ve eksen yüksekliği
zu = lambda z: (z - ZR[0]) / (ZR[1] - ZR[0])
YAN = lambda *P: [[(z, t) for z, t in P], [(z, -t) for z, t in P[::-1]]]
BURUN = [(.40, -220), (.40, 220), (.134, 220), (.140, 92), (.151, 62), (.163, 28), (.167, 0), (.163, -28), (.151, -62), (.140, -92), (.134, -220)]
TOPUK = [(-.3, -220), (-.3, 220), (.016, 220), (.006, 92), (-.016, 62), (-.036, 36), (-.058, 14), (-.058, -14), (-.036, -36), (-.016, -62), (.006, -92), (.016, -220)]
AGIZ = [(.134, 0), (.131, 7), (.120, 11.5), (.085, 11.5), (.045, 10.8), (-.02, 10), (-.02, -10), (.045, -10.8), (.085, -11.5), (.120, -11.5), (.131, -7)]
KUSGOZU = [(.148, 0), (.144, 13), (.128, 24), (.088, 24), (.046, 22), (.000, 19.5), (.000, 0), (.000, -19.5), (.046, -22), (.088, -24), (.128, -24), (.144, -13)]
# yaka: (öndeki, yandaki, arkadaki yükseklik); taban: (kalınlık alt, üst), taşma; panel: (çokgen, yükseklik)
MODEL = {
    'spor': {'yaka': (.108, .080, .112), 'taban': (-.012, .0165), 'tas': .0062, 'kama': .006, 'panel': [(BURUN, .0012), (TOPUK, .0016), (KUSGOZU, .0016)], 'sira': 6, 'burun': 0},
    'bez': {'yaka': (.106, .077, .100), 'taban': (-.012, .0165), 'tas': .0066, 'kama': 0, 'panel': [(BURUN, .0024), (KUSGOZU, .0009)], 'sira': 6, 'burun': .002},
    'flat': {'yaka': (.110, .084, .108), 'taban': (-.012, .0170), 'tas': .0056, 'kama': 0, 'panel': [(BURUN, .0017), (TOPUK, .0017), (KUSGOZU, .0017)], 'sira': 6, 'burun': .002},
    'dh': {'yaka': (.150, .128, .158), 'taban': (-.012, .0180), 'tas': .0062, 'kama': 0, 'panel': [(BURUN, .0026), (TOPUK, .0028), (KUSGOZU, .0018)], 'sira': 5, 'burun': .003}}


def spring(z): return .011 * sm((z - .125) / .115) ** 1.4
def theta(p): return np.degrees(np.arctan2(p[:, 0] - np.interp(p[:, 2], Z, CX), p[:, 1] - spring(p[:, 2]) - AX))
def outline(m=0.0): return shapely.Polygon(S.curve([(x, z, 0) for x, z in TABAN], 160, True)[:-1, :2]).buffer(0).buffer(m)
def smax(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.maximum(a, b) + h * h * h * k / 6
def last(o):
    """Kalıp: taban çizgisi + üst eğri + bilek gövdesi (ızgaradan). Yanlar yukarı çıktıkça içeri yatar, burun kubbelidir."""
    D = fast.flat(outline(), .001, .05); up = .003 if o['burun'] else 0
    def foot(p):
        x, y, z = p.T; cx = np.interp(z, Z, CX); H0 = np.interp(z, Z, TOP) + up * sm((z - .11) / .05); H = H0 - (7.5 - 2.0 * sm((z - .10) / .08)) * (x - cx) ** 2; lean = .10 * np.maximum(y - .030, 0) + 1.2 * np.maximum(y - .030, 0) ** 2 + .10 * np.maximum(.012 - y, 0); sl = np.interp(z, [0, .06, .12, .2], [.95, .93, .95, .98]); return smax(smax(D(x, z) + lean, (y - H) * sl, .062), -.03 - y, .002) - .0022
    top = o['yaka'][0] + .03; shaft = S.Tube([(.1735, .030, -.0350), (.1762, .080, -.0205), (.1752, .125, -.0160), (.1730, top + .02, -.0190)], w=[(0, .078), (.4, .0835), (.7, .0840), (1, .088)], h=[(0, .100), (.4, .1255), (.7, .1250), (1, .118)], e=2.25, n=60); return fast.grid(S.union(S.S(foot, [.100, -.03, -.115], [.250, .125, .235]), shaft, k=.030), .003)
def collar(o, p):
    """Ağız yüksekliği: önde dil dibi, yanda bilek çukuru, arkada topuk kulağı."""
    f, s, b = o['yaka']; z = p[:, 2]; side = sm(1 - np.abs(z + .018) / .058); base = np.where(z > -.018, f, b); return base * (1 - side) + s * side - (.006 * sm((p[:, 0] - .172) / .03) if o['yaka'][0] > .13 else 0)
def upper(o, g):
    L = [(fast.flat(shapely.Polygon([(z, t * .001) for z, t in P]).buffer(.002).buffer(-.002), .0015, .06), h) for P, h in o['panel']]; TH = fast.flat(shapely.Polygon([(z, t * .001) for z, t in AGIZ]), .0010, .06)
    def base(p):
        q = p.copy(); q[:, 1] -= spring(p[:, 2]); d = g.fn(q); t = theta(p) * .001
        for D, h in L: d = d - h * sm(-D(p[:, 2], t) / .0028)
        return d + .0042 * sm(-TH(p[:, 2], t) / .0022) * sm((p[:, 2] - .012) / .02)
    def fn(p):
        d = base(p); y = p[:, 1] - collar(o, p); s = np.maximum(d, -(d + .0050)); s = np.maximum(s, y); roll = np.hypot(d + .0040, (y + .0050) * .8) - .0066; k = .004; h = np.maximum(k - np.abs(s - roll), 0) / k; return np.maximum(np.minimum(s, roll) - h * h * h * k / 6, .006 - p[:, 1] + spring(p[:, 2]))
    return S.S(fn, [.108, .004, -.108], [.242, o['yaka'][0] + .016, .232]), S.S(base, [.108, .0, -.108], [.242, .20, .232])
def sole(o, far=False):
    """Taban: dış çizgi boyunca süpürülen basamaklı yan bant + düz alt yüz. -> yan ağ, alt ağ"""
    lo, hi = o['taban']; k = o['kama']; C = fast._ring(outline(o['tas']).exterior.coords, .026 if far else .0085); C = C + (0 if not o['burun'] else .0010 * sm((C[:, 1:] - .15) / .04) * M.unit(C - [.172, .10])); n = len(C); d = M.unit(np.roll(C, -1, 0) - np.roll(C, 1, 0)); nn = np.stack([d[:, 1], -d[:, 0]], 1); nn *= np.sign((nn * (C - C.mean(0))).sum(1).mean())
    prof = lambda up: [(-.0052, lo), (-.0012, lo + .0004), (.0004, lo + .0024), (.0010, lo + .0072), (-.0004, lo + .0082), (-.0004, lo + .0094), (.0004, lo + .0104), (-.0004, up - .0062), (-.0014, up - .0054), (-.0004, up - .0046), (-.0008, up - .0014), (-.0024, up - .0001), (-.0110, up - .0003)] if not far else [(-.0010, lo), (.0006, lo + .003), (-.0006, up - .001), (-.0110, up)]
    V, N, T, m = [], [], [], 0
    rows = []
    for i in range(n):
        z = C[i, 1]; up = hi + k * sm((.06 - z) / .12) + (.0065 * sm((z - .160) / .045) if o['burun'] else 0) + .003 * sm((-.05 - z) / .04); pts, nor, E = M._crease(np.array(prof(up)), False, 34); rows.append((pts, nor, E))
    E = rows[0][2]; q = len(rows[0][0])
    for i, (pts, nor, _) in enumerate(rows): o2 = C[i] + nn[i] * pts[:, :1]; V.append(np.stack([o2[:, 0], pts[:, 1] + spring(np.full(len(pts), C[i, 1])), o2[:, 1]], 1)); a = nn[i] * nor[:, :1]; N.append(np.stack([a[:, 0], nor[:, 1], a[:, 1]], 1))
    for i in range(n):
        j = (i + 1) % n
        for u, w in E: T += [(i * q + u, i * q + w, j * q + w), (i * q + u, j * q + w, j * q + u)]
    side = M._outward(np.vstack(V), M.unit(np.vstack(N)), np.array(T, int)); P = shapely.Polygon(C - nn * .0052).buffer(0); a, b, _, Q = fast.sheet(P, lambda u: np.stack([u[:, 0], lo + spring(u[:, 1]), u[:, 1]], 1), 1e-5, .034 if far else .014); return side, (a if a[1][:, 1].mean() < 0 else b)


def weights(R, v, high=0.0):
    W = np.zeros((len(v), R.n)); t = sm((v[:, 2] - .082) / .052) * sm((.085 - v[:, 1]) / .03); s = high * sm((v[:, 1] - .088) / .07); W[:, R('toe', 0)] = t; W[:, R('foot', 0)] = (1 - t) * (1 - s); W[:, R('shin', 0)] = (1 - t) * s; return W
def uv_top(v): return np.stack([zu(v[:, 2]) * .5, .5 + theta(v) / TR / 2], 1)
def uv_sole(v): return np.stack([.5 + zu(v[:, 2]) * .5, np.clip((v[:, 0] - .105) / .14, 0, 1) * .5], 1)
def drape(f, pts, off):
    """Noktaları yüzeyin off üstüne oturtur."""
    p = np.array(pts, float)
    for _ in range(8): g = S.grad(f, p, 8e-4); p = p - ((f(p, 1.0) - off) / np.maximum((g * g).sum(1), .1))[:, None] * g
    return p, M.unit(S.grad(f, p, 1.5e-3))
def lace(f, a, b, off, r=.0023, n=6):
    t = np.linspace(0, 1, n)[:, None]; P = a * (1 - t) + b * t; P[:, 1] += .004; P, N = drape(f, P, off); P[0] -= N[0] * .0045; P[-1] -= N[-1] * .0045; return M.sweep(P, 1, section=[(r * np.cos(q) * 1.35, r * np.sin(q) * .62) for q in np.arange(6) / 6 * 2 * np.pi], up=np.cross(P[1] - P[0], N[0]))


def shoe(H, name):
    o = MODEL[name]; R = H.rig; g = last(o); f, base = upper(o, g); high = .55 if o['yaka'][0] > .13 else 0.0; p = SPart(name, R); p.opt = {'scale': [3.4, 3.2, 2.4, 2.4], 'floor': .12, 'alone': True}; add = lambda m, mat, keep=0, uv=None, w=None: p.both(m, mat, keep, w=weights(R, m[0], high) if w is None else w, uv=uv)
    m = M.solid(f, .0017); c = m[0][m[2]].mean(1); d = base(c, 1.0); keep = (d > -.0044) | (c[:, 1] > collar(o, c) - .030); v, n, t = m; u, i = np.unique(t[keep], return_inverse=True); m = (v[u], n[u], i.reshape(-1, 3)); c = m[0][m[2]].mean(1); inn = base(c, 1.0) < -.0044
    for k, mat in ((~inn, 'leather'), (inn, 'liner')): u, i = np.unique(m[2][k], return_inverse=True); q = (m[0][u], m[1][u], i.reshape(-1, 3)); q = q if mat == 'leather' else fast.thin(q, .0020); add(q, mat, 0 if mat == 'leather' else 3, uv_top(q[0]))
    
    for far, kp in ((False, 1), (True, 4)): side, alt = sole(o, far); add(side, 'sole', kp); add(alt, 'soleB', kp, uv_sole(alt[0]))
    # dil: açıklığın altından çıkıp ağzın üstüne taşar
    cx = lambda z: np.interp(z, Z, CX); yf = o['yaka'][0]; zt = np.linspace(.138, .038 if not high else .032, 12); P = np.stack([cx(zt), np.interp(zt, Z, TOP) + spring(zt) + .02, zt], 1); P, N = drape(base, P, .0006); P -= N * (.0062 * sm((zt - .116) / .016))[:, None]; tip = P[-1] + M.unit(P[-1] - P[-2])[None] * np.array([[.006], [.012], [.0175 if not high else .030]]); P = np.vstack([P, tip]); w = np.r_[np.linspace(.016, .0240, 12), .0250, .0245, .0200]
    poly = shapely.Polygon(np.r_[np.c_[w, np.arange(15)], np.c_[-w, np.arange(15)][::-1]]).buffer(.0); from scipy.interpolate import CubicSpline as CS; cs = CS(np.arange(15), P); Tn = M.unit(np.gradient(P, axis=0)); Nt = M.unit(np.cross(Tn, [1.0, 0, 0])); Nt *= np.sign(Nt[:, 1:2] + Nt[:, 2:3]); cn = CS(np.arange(15), Nt); bend = lambda q: cs(np.clip(q[:, 1] * 14, 0, 14)) + (q[:, 1:2] * 14 - np.clip(q[:, 1:2] * 14, 0, 14)) * (P[-1] - P[-2]) + np.stack([q[:, 0], 0 * q[:, 0], 0 * q[:, 0]], 1) - M.unit(cn(np.clip(q[:, 1] * 14, 0, 14))) * (13.0 * q[:, :1] ** 2); pl = shapely.affinity.scale(poly, 1, 1 / 14, origin=(0, 0)); pl2 = pl
    lift = lambda q: bend(np.stack([q[:, 0], q[:, 1] / .115], 1)); a, b, rim, Q = fast.sheet(shapely.affinity.scale(pl2, 1, .115, origin=(0, 0)), lift, .0068, .0062, wrap=4)
    for q in (a, b, rim): q = fast.thin(q, .0006); add(q, 'leatherB', 3, uv_top(q[0]))
    # bağcıklar: çapraz sıralar, düğüm, iki ilmek
    n = o['sira']; zs = np.linspace(.1190, .046 if not high else .078, n); e = [lambda z, s=s: np.array([cx(z) + s * (.0155 + .0045 * sm((.115 - z) / .06)), np.interp(z, Z, TOP) + spring(z) + .012, z]) for s in (-1, 1)]; off = .0030
    for i in range(n):
        A, C = e[0](zs[i]), e[1](zs[i]); add(lace(base, A, C, off + .0030), 'lace', 1) if i == 0 else None
        if i + 1 < n: add(lace(base, e[0](zs[i]), e[1](zs[i + 1]), off + .0034), 'lace', 1); add(lace(base, e[1](zs[i]), e[0](zs[i + 1]), off + .0052), 'lace', 1)
    for i in range(n):
        for s in (0, 1): q, N = drape(base, e[s](zs[i])[None], .0004); add(M.ring(q[0] - N[0] * .001, q[0] + N[0] * .0013, .0036, .0019, 9, .0005), 'metal' if name != 'bez' else 'lace', 2)
    if name == 'dh':  # bilek bandı: iç yandan dışa saran cırtlı kayış
        th = np.radians(np.linspace(-84, 78, 31)); vv = np.array([-1.0, -1, -.5, 0, .5, 1, 1]); hw = np.interp(np.linspace(0, 1, 31), [0, .82, .93, 1], [.0165, .0165, .0150, .0095]); zc = .064 - .010 * np.sin(th) + .010 * np.cos(th); TT, VV = np.meshgrid(th, vv, indexing='ij'); zz = zc[:, None] + hw[:, None] * VV; o0 = np.stack([cx(zz), np.full(zz.shape, AX), zz], -1).reshape(-1, 3); d = np.stack([np.sin(TT), np.cos(TT), 0 * TT], -1).reshape(-1, 3); q = o0 + d * .15
        for _ in range(70): q -= d * np.clip(base(q, 1.0), -.004, .02)[:, None] * .75
        N = M.unit(S.grad(base, q, 4e-3)); lift_ = np.tile([.0004, .0056, .0060, .0060, .0060, .0056, .0004], 31); lift_[-7:] = .0004; q = q + N * lift_[:, None]; mm, nn = 31, 7; N = N.reshape(mm, nn, 3); side = M.unit(np.gradient(q.reshape(mm, nn, 3), axis=1)); N[:, 0] = N[:, 0] * .3 - side[:, 0]; N[:, -1] = N[:, -1] * .3 + side[:, -1]; I = np.arange(mm * nn).reshape(mm, nn); T = np.concatenate([np.stack([I[:-1, :-1], I[1:, :-1], I[1:, 1:]], -1).reshape(-1, 3), np.stack([I[:-1, :-1], I[1:, 1:], I[:-1, 1:]], -1).reshape(-1, 3)]); Nn = M.unit(N.reshape(-1, 3)); g_ = np.cross(q[T[:, 1]] - q[T[:, 0]], q[T[:, 2]] - q[T[:, 0]]); bad = (g_ * Nn[T].mean(1)).sum(1) < 0; T[bad] = T[bad][:, ::-1]; add((q, Nn, T), 'strap', 0, np.stack([.52 + .46 * np.repeat(np.linspace(0, 1, mm), nn), .62 + .30 * np.tile((vv + 1) / 2, mm)], 1))
    return p


def bag(H, name):
    """Bağcığın düğümü ve ilmekleri: ayrı parça. Yalnız şortla takılır; uzun paçada paçanın altında kalır, yoksa kumaşı delerdi."""
    o = MODEL[name]; R = H.rig; f, base = upper(o, last(o)); p = SPart(name + '.bag', R); p.opt = {'scale': [3.4, 3.2, 2.4, 2.4], 'floor': .12, 'alone': True}; add = lambda m, mat, keep: p.both(m, mat, keep, w=weights(R, m[0], 0.0))
    cx = lambda z: np.interp(z, Z, CX); zs = [.046]
    k, N = drape(base, np.array([[cx(zs[-1]), np.interp(zs[-1], Z, TOP) + .012, zs[-1]]]), .0075); k, N = k[0], N[0]; add(M.solid(S.ellipsoid(k, (.0052, .0036, .0045)), .0012), 'lace', 1); fw = M.unit(np.array([0, -.25, 1.0]) - N * (np.array([0, -.25, 1.0]) @ N))
    for s in (-1, 1):
      out = np.array([s, 0, 0.]); L = [k, k + out * .012 + N * .006 + fw * .003, k + out * .026 + N * .002 + fw * .012, k + out * .031 - N * .006 + fw * .024, k + out * .022 - N * .004 + fw * .023, k + out * .010 + N * .001 + fw * .010, k]; add(M.sweep(S.curve(L, 13), .0017, 5), 'lace', 1); L = [k, k + out * .008 + N * .003 + fw * .012, k + out * .016 - N * .006 + fw * .028, k + out * .019 - N * .012 + fw * .040]; add(M.sweep(S.curve(L, 6), .0017, 5), 'lace', 1)
    return p


def near_w(H, v, k=5): from gear.eldiven import near_w as f; return f(H, v, k)
def corap(H, kisa=False):
    """Çorap: ayakkabının içinden baldıra; bacağın kendi yüzeyinden 2,5 mm dışarıda. Lastikli üst bant ayrı halka (renk sınırı keskin)."""
    R = H.rig; F = H.F; leg = H.W[:, [R('shin', 0), R('foot', 0), R('toe', 0)]].sum(1) > .5; from trimesh import Trimesh; from trimesh.ray.ray_pyembree import RayMeshIntersector as RI
    I = RI(Trimesh(H.V, B.tri(F[leg[F].all(1)]), process=False), scale_to_box=False); th = np.linspace(0, 2 * np.pi, 29)[:-1]; p = SPart('corapk' if kisa else 'corap', R); p.opt = {'scale': [1.6, 1.6, 1.2, 1.0], 'floor': .3, 'alone': True}
    def tube(ys, out, mat):
        G, UV = [], []
        for y in ys:
            c = np.array([np.interp(y, [.07, .25], [.172, .168]), y, np.interp(y, [.07, .25], [-.022, -.026])]); d = np.stack([np.cos(th), 0 * th, np.sin(th)], 1); loc, ir, _ = I.intersects_location(c + d * .12, -d, multiple_hits=False); r = np.full(len(th), .035); r[ir] = np.linalg.norm(loc - c, axis=1); r = np.minimum(r, .062); r = np.maximum(r, (r + np.roll(r, 1) + np.roll(r, -1)) / 3); G.append(c + d * (r + out(y))[:, None]); UV.append(np.stack([th * .045, np.full(len(th), y)], 1))
        G = np.array(G); m, n = G.shape[:2]; I2 = np.arange(m * n).reshape(m, n); J = np.roll(I2, -1, 1); T = np.concatenate([np.stack([I2[:-1], J[:-1], J[1:]], -1).reshape(-1, 3), np.stack([I2[:-1], J[1:], I2[1:]], -1).reshape(-1, 3)]); V = G.reshape(-1, 3); q = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); o = V[T].mean(1) - [.170, 0, -.024]; o[:, 1] = 0; bad = (q * o).sum(1) < -1e-12; T[bad] = T[bad][:, ::-1]; N = B.normals(V, T); w = near_w(H, V, 5); p.both((V, N, T), mat, w=w, uv=np.array(UV).reshape(-1, 2))
    if kisa: tube(np.linspace(.070, .142, 7), lambda y: .0024, 'knit'); return p
    tube(np.linspace(.070, .218, 14), lambda y: .0032, 'knit'); tube(np.array([.2165, .2180, .224, .232, .240, .2425, .2432]), lambda y: np.interp(y, [.2165, .218, .2425, .2432], [.0026, .0048, .0048, .0010]), 'knitB'); return p


def META(P): return {'z': ZR, 't': TR, 'panel': {k: [[[round(float(z), 4), t] for z, t in q] for q, _ in o['panel']] for k, o in MODEL.items()}, 'agiz': AGIZ, 'taban': [.105, .14]}
PARTS = {**{k: (lambda H, k=k: shoe(H, k)) for k in MODEL}, **{k + '.bag': (lambda H, k=k: bag(H, k)) for k in MODEL if MODEL[k]['yaka'][0] <= .13}, 'corap': corap, 'corapk': lambda H: corap(H, True)}
VIEWS = {'dis': ((.62, .22, .30), (.17, .06, .06), 26, ('foot', 0)), 'on': ((.30, .35, .55), (.17, .05, .07), 26, ('foot', 0)), 'arka': ((.30, .25, -.55), (.17, .07, .04), 26, ('foot', 0))}
SKIN = False
LOOK = {'leather': ('#2a2d33', .7, 0, 0), 'leatherB': ('#3a3e45', .8, 0, 0), 'liner': ('#1a1b1e', .95, 0, 0), 'sole': ('#b98a55', .75, 0, 0), 'soleB': ('#a07445', .8, 0, 0), 'lace': ('#e6e1d6', .85, 0, 0), 'metal': ('#b8bcc0', .3, 1, 0), 'strap': ('#d9532c', .8, 0, 0), 'knit': ('#e8e4da', .9, 0, 0), 'knitB': ('#d9532c', .9, 0, 0)}
