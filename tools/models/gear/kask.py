"""Tam kasklar (siper, zirve, karbon) ve gözlük kayışları. Hepsi 'head' kemiğine bağlı, bağlama uzayında (docs/MODELLER.md).
Kabuk: başa göre ölçülü gövde + çene barı + enseyi dolanan etek; üstüne 2-4 mm'lik basamaklarla yükselen paneller (aralarındaki oluk gözlük kayışının yolu). Altında köpük ve astar, açıklıklarda lastik fitil, üstte ayrı siperlik.
Yan resim uzayı (a ileri, b yukarı; birim daire): O'dan bakan eş uzaklıklı izdüşüm. Hem paneller hem boya bu uzayda çizilir; x = 0 düzlemi r = .928 çemberidir.
Resim karesi (0..1): üstte iki daire (sol, sağ yan), sol altta siperlik, sağ altta kayış. JS karşılığı: src/models/gear/kask.js."""
import numpy as np
import shapely
from jf import fast, mesh as M, sdf as S
from jf.soft import MID as SMID, SPart

O = np.array([0, 1.650, .045]); SPAN = np.radians(97)
DISK = ((.25, .75), (.75, .75)); RAD = .245
SIPER = (.010, .010, .440, .460); SU, SZ = .186, (.030, .306)  # siperlik karesi ve kapsadığı açılım (±SU enine, SZ boyuna)
KAYIS = (.480, .400, .510, .045)
VIZ = [(0, 1.698), (.050, 1.697), (.084, 1.689), (.103, 1.671), (.108, 1.642), (.104, 1.612), (.086, 1.592), (.050, 1.5835), (0, 1.582)]  # vizör açıklığı, önden (x, y), sol yarı
EAR = np.array([.0950, 1.637, .1130])  # gözlük çerçevesinin kayış kulağı
sm = lambda t: (lambda q: q * q * (3 - 2 * q))(np.clip(t, 0, 1))
Poly = shapely.Polygon


def mirror_poly(p): q = [(-x, y) for x, y in p[::-1] if abs(x) > 1e-9]; return Poly(list(p) + q)
def disk2(p):
    """-> (a, b) yan resim uzayı (sağ yan için x'in işareti atılır)."""
    d = M.unit(p - O); r = np.arccos(np.clip(np.abs(d[:, 0]), 0, 1)) / SPAN; k = r / np.maximum(np.hypot(d[:, 1], d[:, 2]), 1e-9); return d[:, 2] * k, d[:, 1] * k
def disk(v, s):
    """uv: s = 0 sol yan (x > 0), 1 sağ. Dikişte iki yarı da kendi dairesinde kalır."""
    d = M.unit(v - O); x = d[:, 0] * (1 - 2 * s); r = np.arccos(np.clip(x, -1, 1)) / SPAN * RAD; k = r / np.maximum(np.hypot(d[:, 1], d[:, 2]), 1e-9); c = DISK[s]; return np.stack([c[0] + (-1 if s == 0 else 1) * d[:, 2] * k, c[1] + d[:, 1] * k], 1)


TAC = [(.34, .150), (.20, .118), (0, .106), (-.25, .132), (-.50, .164), (-.72, .198), (-1.0, .250), (-1.3, .3), (-1.3, 1.3), (1.3, 1.3), (1.3, .46), (.90, .395), (.68, .325), (.50, .262)]
YANAK = [(.655, -.352), (.52, -.314), (.32, -.268), (.17, -.218), (0, -.200), (-.20, -.176), (-.45, -.146), (-.70, -.118), (-.55, -.215), (-.30, -.300), (-.05, -.362), (.20, -.410), (.45, -.452), (.60, -.500), (.665, -.44)]
KANAT = [(.14, .325), (-.04, .250), (-.40, .262), (-.74, .330), (-.90, .420), (-.62, .452), (-.30, .455), (-.02, .505), (.10, .47)]
KANAT2 = [(.12, .330), (-.10, .238), (-.46, .236), (-.88, .300), (-.95, .385), (-.60, .372), (-.26, .392), (-.42, .470), (-.80, .520), (-.72, .575), (-.30, .560), (.02, .500)]
MODEL = {
    'siper': {'panel': [(TAC, .0022, .040)], 'sirt': 0, 'gaga': 0, 'ledge': .001, 'on': .262, 'cene': .199, 'delik': 'az', 'h': .0018},
    'zirve': {'panel': [(TAC, .0036, .015), (YANAK, .0032, .015), (KANAT, .0028, .013)], 'sirt': .0034, 'gaga': .0045, 'ledge': .0045, 'on': .290, 'cene': .206, 'delik': 'cift', 'h': .0017},
    'karbon': {'panel': [(TAC, .0038, .013), (YANAK, .0036, .013), (KANAT2, .0032, .011)], 'sirt': .0042, 'gaga': .0065, 'ledge': .0065, 'on': .288, 'cene': .209, 'delik': 'cok', 'h': .0017}}


def bar(o):
    """Alt etek: çene ucundan enseye. -> yol noktaları (sol), yükseklik, kalınlık."""
    z = o['cene']; P = [(0, 1.546, z), (.036, 1.5475, z - .009), (.068, 1.550, z - .032), (.099, 1.560, .112), (.1065, 1.573, .045), (.1035, 1.584, -.010), (.085, 1.593, -.060), (.045, 1.598, -.0905), (0, 1.600, -.0985)]; return np.array(P), np.array([.077, .078, .080, .082, .088, .078, .064, .057, .055]), np.array([.027, .027, .025, .025, .024, .022, .020, .019, .019])
def body(o):
    A = S.ellipsoid((0, 1.664, .036), (.1165, .1205, .136)); B = S.ellipsoid((0, 1.614, .008), (.1045, .086, .1055)); P, h, w = bar(o); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; L = s[-1]; e = .036; P2 = np.vstack([P[1] * [-1, 1, 1], P, P[-2] * [-1, 1, 1]]); t = (np.r_[-s[1], s, 2 * L - s[-2]] + s[1]) / (2 * L - s[-2] + s[1])
    skirt = S.Tube(P2, w=np.c_[t, np.r_[h[1], h, h[-2]]], h=np.c_[t, np.r_[w[1], w, w[-2]]], e=2.7, n=120, up=(0, 1, 0), flat=False); return S.union(S.union(A, B, k=.03), skirt, k=.022)
def outer(o):
    """Dış yüzey: pürüzsüz gövde (ızgaradan) + basamaklı paneller."""
    base = fast.grid(body(o), .003, half=True); L = [(fast.flat(Poly(p).buffer(-.008).buffer(.016).buffer(-.008), .004, .2), h, w) for p, h, w in o['panel']]; mid = chin(o)[0]; mouth = fast.flat(mid.buffer(.0075), .001, .02) if mid is not None else None
    def fn(p):
        d = base.fn(p); a, b = disk2(p); x = np.abs(p[:, 0]); t0 = L[0][0](a, b)
        for i, (D, h, w) in enumerate(L): t = t0 if i == 0 else D(a, b); d = d - h * sm(-t / w)
        if o['sirt']: w = .0135 + .010 * sm((.12 - p[:, 2]) / .2); d = d - o['sirt'] * sm((w - x) / .0042) * sm(-t0 / .10)
        d = d - o['ledge'] * sm(-t0 / .02) * sm(1 + t0 / .17) * sm((-.42 - a) / .30)  # ensede küçük basamak
        if o['gaga']: k = sm((.150 - p[:, 1] + 1.45) / .012) * sm((p[:, 2] - .10) / .05); d = d - o['gaga'] * np.maximum(1 - x / .040, 0) * k
        if mouth is not None: d = d - .0022 * sm(-mouth(x, p[:, 1]) / .0030) * sm((p[:, 2] - .13) / .02)
        return d
    return S.S(fn, base.lo - .012, base.hi + .012)


def blade(L, W, k=.4): c = W * 2 * k; return [(-L, -W), (L - c, -W), (L, W), (-L + c, W)]
def seat(f, p, n=6):
    """Noktayı yüzeye indirir -> (nokta, normal)."""
    p = np.array(p, float)[None]
    for _ in range(n): g = S.grad(f, p, 6e-4); p = p - (f(p, 1.0) / np.maximum((g * g).sum(1), .05))[:, None] * g
    return p[0], M.unit(S.grad(f, p, 2.5e-3)[0])
def hole(f, p, pts, fwd, dep=.018, r=.0016):
    """Yüzeye dik oyuk. pts: (ileri, yan) düzleminde kesit."""
    c, u = seat(f, p); a = np.asarray(fwd, float); a = M.unit(a - u * (a @ u)); s = np.cross(u, a); P = Poly(pts).buffer(0); P = P.buffer(-r).buffer(r); D = fast.flat(P, .0006, .012); fn = lambda q: np.maximum(D((q - c) @ a, (q - c) @ s), np.abs((q - c) @ u) - dep); R = np.max(np.linalg.norm(np.array(pts), axis=1)); e = np.abs(a) * R + np.abs(s) * R + np.abs(u) * dep; h = S.S(fn, c - e, c + e); h.iz = (c, a, s, np.asarray(pts, float)); return h
def lekeler(p, f, holes, mat, uv=(.5, .5)):
    """En uzak düzeyde deliklerin yerine yüzeye yapışık koyu çokgenler (gerçek oyuk o düzeyde yalnız gölge lekesi bırakır)."""
    for h in holes:
        c, a, s, P = h.iz; P = P[np.linspace(0, len(P), 9)[:-1].astype(int)] if len(P) > 9 else P; q = np.vstack([c, c + P[:, :1] * a + P[:, 1:] * s]); r = [seat(f, x) for x in q]; v = np.array([x + n * .0011 for x, n in r]); n = np.array([n for _, n in r]); k = len(P); t = np.array([[0, 1 + i, 1 + (i + 1) % k] for i in range(k)]); g = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); b = (g * n[0]).sum(1) < 0; t[b] = t[b][:, ::-1]; p.both((v, n, t), mat, 5, w='head', uv=np.tile(uv, (len(v), 1)))
def vents(o, f):
    d = o['delik']
    if d == 'az': return [hole(f, (.034, 1.78, .055), blade(.028, .0060, .2), (0, 0, -1)), hole(f, (.032, 1.742, .150), blade(.017, .0066, .3), (1, -.1, 0)), hole(f, (.042, 1.720, -.088), blade(.019, .0080, .3), (0, 1, 0)), hole(f, (.073, 1.727, .118), blade(.014, .0062, .3), (1, -.4, -.5))]
    V = [hole(f, (.0315, 1.785, .062), blade(.034, .0062, .7), (.06, 0, -1)), hole(f, (.0335, 1.744, .150), blade(.0185, .0072, .5), (1, -.12, 0)), hole(f, (.0765, 1.727, .118), blade(.0150, .0068, .5), (1, -.45, -.5)), hole(f, (.0370, 1.722, -.090), blade(.0230, .0088, .6), (-.10, 1, 0)), hole(f, (.066, 1.748, .000), blade(.026, .0060, .8), (-.12, .05, -1)), hole(f, (.030, 1.622, -.105), blade(.0150, .0055, .4), (1, .22, 0)), hole(f, (.112, 1.592, .018), blade(.0170, .0058, .8), (0, .16, -1))]
    if d == 'cok': V += [hole(f, (.080, 1.728, -.036), blade(.018, .0052, .8), (-.35, .06, -1)), hole(f, (.108, 1.577, .062), blade(.0150, .0050, .8), (0, .16, -1)), hole(f, (.072, 1.705, -.068), blade(.013, .0056, .5), (-.45, .7, -.5))]
    return V
def chin(o):
    """Çene ağzı (file) ve yanındaki yarıkların yerleri."""
    z = o['cene']; mid = mirror_poly([(0, 1.5625), (.022, 1.5618), (.031, 1.5560), (.0275, 1.5370), (.018, 1.5325), (0, 1.5315)]) if o['delik'] != 'az' else None; n = {'az': 3, 'cift': 3, 'cok': 4}[o['delik']]; return mid, [((.047 + .0128 * i) if mid is not None else (.012 + .0145 * i), 1.5480 + .0008 * i, .0118 - .0011 * i) for i in range(n)]


def visor(o, g0):
    """Siperlik: ortası sırtlı ince kabuk; yan kolları kabuğu izleyerek vidalara iner. -> ağlar, uv, yükseklik işlevi."""
    zf = o['on']; low = o['delik'] == 'az'; up = 1.7930 if o['sirt'] else 1.7885; rid = .5 if low else 1.0; clear = .0050 + o['panel'][0][1] + (o['panel'][2][1] if len(o['panel']) > 2 else 0)
    X = np.linspace(0, .15, 400); Y = lambda a: -4.2 * a * a - 26 * np.maximum(a - .080, 0) ** 2; arc = np.r_[0, np.cumsum(np.hypot(np.diff(X), np.diff(Y(X))))]; toU = lambda x: np.sign(x) * np.interp(np.abs(x), X, arc); toX = lambda u: np.sign(u) * np.interp(np.abs(u), arc, X)
    P = [(0, zf), (.030, zf - .0015), (.058, zf - .010), (.077, zf - .028), (.086, zf - .060), (.0925, .170), (.1000, .134), (.1100, .102), (.1190, .076), (.1225, .056), (.1195, .041), (.1120, .0375), (.1010, .053), (.0900, .077), (.0660, .094), (.0350, .0995), (0, .1010)] if not low else [(0, zf), (.036, zf - .003), (.066, zf - .015), (.083, zf - .038), (.0885, .180), (.0960, .140), (.1080, .102), (.1185, .076), (.1225, .056), (.1195, .041), (.1120, .0375), (.1010, .053), (.0900, .077), (.0660, .094), (.0350, .0995), (0, .1010)]
    C = S.curve([(x, z, 0) for x, z in P], 160)[:, :2]; poly = mirror_poly([(float(toU(x)), z) for x, z in C])
    if not low:
        for q in ([blade(.021, .0052, .6)] if o['delik'] == 'cift' else [blade(.026, .0050, .8), blade(.014, .0040, .6)]):
            c = (.043, .158) if len(q) and q[2][0] > .018 else (.062, .196); H = [(c[0] + s - .10 * (l), c[1] + l) for l, s in q]; H = Poly(H).buffer(-.0014).buffer(.0014)
            for k in (1, -1): poly = poly.difference(shapely.affinity.scale(H, k, 1, origin=(0, 0)))
    def lift(q):
        x, z = toX(q[:, 0]), q[:, 1]; a = np.abs(x); u = z - .10; y = up - .0045 * np.exp(-((z - .108) / .03) ** 2) - .020 * u + .22 * np.maximum(u, 0) ** 2 + Y(a) - .0022 * sm((z - zf + .012) / .012) + rid * (.0042 * np.exp(-(a / .012) ** 2) - .0030 * np.exp(-((a - .038) / .011) ** 2) + .0030 * np.exp(-((a - .064) / .008) ** 2)); p = np.stack([x, y, z], 1)
        for _ in range(3): d = g0(p, 1.0); g = S.grad(g0, p, 1e-3); s = clear - d; h = np.where(s > -.006, (s + np.sqrt(s * s + .0016 ** 2)) / 2, 0); p = p + M.unit(g) * h[:, None] * .7
        return p
    bot, top, rim, Q = fast.sheet(poly, lift, .0030, .0042); return top, bot, rim, Q, lift, toU  # (u, z) düzleminde normal aşağı bakar


def halves(p, m, mat, uv, keep=0):
    """Simetrik ağı ortadan ikiye ayırıp her yana kendi uv'sini verir."""
    v, n, t = m; f = (v[t][:, :, 0] > -1e-6).all(1) & (v[t][:, :, 0].max(1) > 1e-6); u, i = np.unique(t[f], return_inverse=True); h = (v[u], n[u], i.reshape(-1, 3)); mt = mat if isinstance(mat, str) else mat[u]; p.add(h, mt, keep, w='head', uv=uv(h[0], 0)); g = M.mirror(h); p.add(g, mt, keep, w='head', uv=uv(g[0], 1))
def pick(m, k): v, n, t = m; t = t[k]; u, i = np.unique(t, return_inverse=True); return v[u], n[u], i.reshape(-1, 3)
def throat_ring(k=1.0, n=72): a = np.linspace(0, 2 * np.pi, n, endpoint=False); return np.stack([.0835 * np.cos(a) * k, .052 + .1 * np.sin(a) * np.where(np.sin(a) > 0, 1.31, 1.20) * k], 1)


def helmet(H, name):
    o = MODEL[name]; h = o['h']; f = outer(o); P = mirror_poly([tuple(q) for q in S.curve([(x, y, 0) for x, y in VIZ], 80)[:, :2]]); eye = fast.prism(P, .045, .32); mid, slits = chin(o); V = vents(o, f); p = SPart(name, H.rig); p.opt = {'scale': [2.7, 2.3, 1.9, 1.55], 'floor': .06, 'alone': True}
    sl = [hole(f, (x, y, o['cene'] - 3.6 * x * x), blade(L, .0036, .7), (-.30, 1, 0), .016, .0009) for x, y, L in slits]; holes = [v.mirror() for v in V + sl]; mouth = fast.prism(mid, o['cene'] - .018, .32) if mid is not None else None; every = holes + ([mouth] if mouth is not None else [])
    cav = S.union(S.ellipsoid((0, 1.664, .038), (.0915, .0955, .1105)), S.ellipsoid((0, 1.600, .046), (.0835, .090, .100)), k=.02); throat = fast.prism(Poly(throat_ring()), 1.40, 1.615, 'y'); inside = fast.grid(S.union(cav, throat, k=.012), .003, .02, half=True); inside.lo[1] = 1.40
    hull = S.S(lambda q: (lambda d: np.maximum(d, -(d + .0060)))(f.fn(q)), f.lo, f.hi); shell = S.cut(S.cut(hull, inside), eye, *every, k=.0022); m = M.solid(shell, h, half=True); c = m[0][m[2]].mean(1); nn = M.unit(m[1][m[2]].mean(1)); rad = M.unit(np.c_[c[:, 0], np.zeros(len(c)), c[:, 2] - .05]); deep = f(c, 1.0) < -.0056; inner = ((nn * rad).sum(1) < -.10) & (c[:, 1] < 1.60) & (f(c, 1.0) > -.0008)
    halves(p, pick(m, ~deep & ~inner), 'shell', disk, 3); sade = M.solid(S.cut(S.cut(hull, inside), eye, k=.0022), h * 1.6, half=True); c5 = sade[0][sade[2]].mean(1); n5 = M.unit(sade[1][sade[2]].mean(1)); halves(p, pick(sade, (f(c5, 1.0) > -.0052) & ~(((n5 * M.unit(np.c_[c5[:, 0], np.zeros(len(c5)), c5[:, 2] - .05])).sum(1) < -.10) & (c5[:, 1] < 1.60))), 'shell', disk, 5); lekeler(p, f, V + sl, 'liner'); p.add(fast.thin(pick(m, ~deep & inner), .0012), 'liner', w='head', uv=None)
    # köpük: yalnız deliklerden, vizörden ve alttan görünen yüzeyler
    core = S.cut(S.cut(f.grow(-.0056), inside), fast.prism(P.buffer(.0016), .03, .32), k=.004); sink = [S.S(lambda q, v=v: v.fn(q) + .0006, v.lo, v.hi) for v in every]; m = M.solid(S.cut(core, *sink, k=.001), .0026, half=True); c = m[0][m[2]].mean(1); d = f(c, 1.0); near = np.min([v(c, .02) for v in every], 0) < .0025; keep = (d < -.0066) | near; v, n, t = m = fast.thin(pick(m, keep), .0015); mm = np.where(f(v, 1.0) < -.017, SMID['liner'], SMID['foam']).astype(np.uint8); p.add(m, mm, 1, w='head', uv=np.stack([v[:, 2] * .8 + .3, v[:, 1] - 1.4], 1)); core = M.solid(S.cut(S.union(S.ellipsoid((0, 1.663, .034), (.108, .112, .124)), S.ellipsoid((0, 1.606, .020), (.095, .075, .098)), k=.02), S.box((0, 1.50, .05), (.2, .045, .2))), .008, half=True); p.add(fast.thin(core, .0030, .012), 'liner', 4, w='head')  # uzak düzeylerde köpüğün yerine koyu iç hacim
    band = lambda D, q: S.cut(S.inter(f.grow(.0012), D), q, f.grow(-.0062), k=.0008)
    p.add(fast.thin(M.solid(S.cut(band(fast.prism(P.buffer(.0040), .045, .32), fast.prism(P.buffer(-.0004), .03, .34)), inside), .0016, half=True), .0005), 'rubber', w='head')
    p.add(fast.thin(M.solid(S.cut(S.ellipsoid((.0800, 1.583, .070), (.0165, .046, .058)).mirror(), fast.prism(P.buffer(.0035), .03, .32), k=.004), .0028, half=True), .0015), 'liner', 1, w='head')
    if mid is not None:  # ağız filesi: yüzeyin 5 mm gerisinde
        q = mid.buffer(.0045); zc = o['cene'] + o['gaga']; lift = lambda u: np.stack([u[:, 0], u[:, 1], zc - .0105 - 3.2 * u[:, 0] ** 2 - .1 * np.abs(u[:, 0])], 1); top = fast.sheet(q, lift, .001, .006)[0]; p.add(top, 'mesh', w='head', uv=np.stack([top[0][:, 0] + .5, top[0][:, 1] - 1.4], 1))
    # siperlik, iki kaburga, üç vida
    top, bot, rim, Q, lift, toU = visor(o, fast.grid(body(o), .003, half=True)); x, y, w, hh = SIPER; uv = lambda q: np.stack([x + w / 2 + q[:, 0] / SU * w / 2, y + (q[:, 1] - SZ[0]) / (SZ[1] - SZ[0]) * hh], 1); p.add(top, 'shellB', w='head', uv=uv(Q)); p.add(bot, 'plastic', w='head', uv=uv(Q)); p.add(rim, 'plastic', w='head')
    for u in (.024, .054): z = np.linspace(.112, o['on'] - (.022 if u < .03 else .040), 24); L = lift(np.c_[np.full(24, u), z]) - [0, .0030, 0]; p.both(M.sweep(L, np.r_[.0006, np.full(22, .0017), .0006], 6), 'plastic', 1, w='head')
    for u, z, r, k in ((float(toU(.1160)), .0565, .0075, 'pivot'), (0, .120, .0070, 'dome')):
        q = np.array([[u, z]]); e = 1e-3; c = lift(q)[0]; g = np.cross((lift(q + [e, 0]) - lift(q - [e, 0]))[0], (lift(q + [0, e]) - lift(q - [0, e]))[0]); g = M.unit(g); g = g if g[1] > 0 or g[0] > 0 else -g; b = M.bolt(c + g * .0014, g, r, kind=k, seg=20); (p.both if u else p.add)(b, 'metal', 1, w='head')
    c, g = seat(f, (.105, 1.585, -.008)); p.both(M.bolt(c, g, .0042, kind='dome', seg=16), 'metal', 1, w='head')
    # boyun yastığı (alt kenarın iç çevresi) ve çene kayışı
    B, bh, _ = bar(o); order = np.argsort(B[:, 2]); T = throat_ring(.965, 64); ye = np.interp(T[:, 1], B[order, 2], (B[:, 1] - bh / 2)[order]); r = .0062 + .0040 * sm((.10 - T[:, 1]) / .12); p.add(M.sweep(np.stack([T[:, 0], ye + r * .55, T[:, 1]], 1), r, 8, closed=True), 'pad', w='head')
    L = [(.080, 1.556, .046), (.064, 1.519, .055), (.034, 1.4965, .066), (0, 1.4925, .070)]; L = L + [(-a, b, c) for a, b, c in L[-2::-1]]; p.add(M.sweep(L, 1, n=36, section=[(-.0008, -.0085), (.0008, -.0085), (.0008, .0085), (-.0008, .0085)], up=(0, -1, 0)), 'liner', 1, w='head'); return p


def B_ends(m, n): return np.repeat(sm(np.minimum(np.arange(m), np.arange(m)[::-1]) / 8), n)  # kayışın uçları çerçevede kalır
def strap(H, name):
    """Gözlük kayışı: çerçevenin kulağından oluk boyunca enseye. Yapısal ağ: boyuna 57, enine 7 nokta."""
    f = outer(MODEL[name]); th = np.linspace(-1, 1, 57) * np.radians(122); Vv, Nn, UV = [], [], []; s = np.linspace(-1, 1, 5); hw = .0190; cols = []
    for a in th:
        d = np.array([np.sin(a), 0, -np.cos(a)]); row = []
        for e in s:
            z0 = .02 - .10 * np.cos(a); y = 1.640 + .018 * np.clip((.09 - z0) / .19, 0, 1) + e * hw; r = .17; q = np.array([0, y, .02])
            for _ in range(40): r -= max(float(f((q + d * r)[None], 1.0)[0]), -.004) * .85
            row.append(q + d * r)
        cols.append(row)
    G = np.array(cols); flatG = G.reshape(-1, 3); g = M.unit(S.grad(f, flatG, 2.5e-3)); G = (flatG + g * .0014).reshape(G.shape); g = g.reshape(G.shape)
    for i in range(len(th)):  # kulağa doğru kabuktan ayrılıp çerçeveye iner
        k = sm((abs(th[i]) - np.radians(100)) / np.radians(22)); E = EAR * [np.sign(th[i]), 1, 1] + np.outer(s, [0, hw * .92, 0]); G[i] = G[i] * (1 - k) + E * k
    G = np.concatenate([G[:, :1] - g[:, :1] * .0016, G, G[:, -1:] - g[:, -1:] * .0016], 1); m, n = G.shape[:2]; du, dv = np.gradient(G, axis=0), np.gradient(G, axis=1); N = M.unit(np.cross(du, dv)); N *= np.sign((N * (G - [0, 1.65, .03])).sum(2, keepdims=True)); N[:, 0], N[:, -1] = N[:, 1] * .4 + [0, -.8, 0], N[:, -2] * .4 + [0, .8, 0]
    I = np.arange(m * n).reshape(m, n); t = np.concatenate([np.stack([I[:-1, :-1], I[1:, :-1], I[1:, 1:]], -1).reshape(-1, 3), np.stack([I[:-1, :-1], I[1:, 1:], I[:-1, 1:]], -1).reshape(-1, 3)]); v, N = G.reshape(-1, 3), M.unit(N.reshape(-1, 3)); q = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); bad = (q * N[t].mean(1)).sum(1) < 0; t[bad] = t[bad][:, ::-1]
    x, y, w, hh = KAYIS; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(G[:, n // 2], axis=0), axis=1))]; uu = np.repeat(L / L[-1], n); vv = np.tile(np.r_[0, (s + 1) / 2, 1], m); p = SPart(name + '.kayis', H.rig); p.opt = {'scale': .8, 'floor': .3, 'alone': True}; uv = np.stack([x + w * (1 - uu), y + hh * vv], 1); p.add((v, N, t), 'strap', 3, w='head', uv=uv); p.add((v + N * .0034 * B_ends(len(th), n)[:, None], N, t), 'strap', 5, w='head', uv=uv); return p


def META(P): return {'kare': {'daire': DISK, 'r': RAD, 'siper': SIPER, 'su': SU, 'sz': SZ, 'kayis': KAYIS}, **{k: {'panel': [[[round(float(v), 3) for v in q] for q in p] for p, _, _ in o['panel']], 'on': o['on']} for k, o in MODEL.items()}}
PARTS = {**{k: (lambda H, k=k: helmet(H, k)) for k in MODEL}, **{k + '.kayis': (lambda H, k=k: strap(H, k)) for k in MODEL}}
VIEWS = {'on': ((.55, .12, .85), (0, 1.645, .05), 24, 'head'), 'yan': ((1.0, .05, .02), (0, 1.645, .07), 26, 'head'), 'arka': ((-.6, .35, -.75), (0, 1.65, .03), 24, 'head'), 'cephe': ((0, .02, 1.0), (0, 1.64, .05), 24, 'head'), 'alt': ((.35, -.75, .55), (0, 1.60, .06), 24, 'head'), 'ust': ((.25, .95, -.25), (0, 1.66, .07), 26, 'head')}
SKIN = True
LOOK = {'shell': ('#1f6f8f', .25, 0, .8), 'shellB': ('#d9532c', .28, 0, .8), 'foam': ('#1a1b1e', .9, 0, 0), 'liner': ('#33363c', .95, 0, 0), 'rubber': ('#0c0c0e', .7, 0, 0), 'mesh': ('#24262a', .6, 0, 0), 'plastic': ('#141518', .55, 0, 0), 'pad': ('#1c1e22', .9, 0, 0), 'strap': ('#d8d4c8', .8, 0, 0)}
