"""Tam kasklar (siper, zirve, karbon) ve gözlük kayışları. Hepsi 'head' kemiğine bağlı, bağlama uzayında (docs/MODELLER.md).
Dış yüzey: başa göre ölçülü gövde + çene barı + enseyi dolanan etek; üstüne 2-4 mm'lik basamaklarla yükselen paneller (aralarındaki oluk gözlük kayışının yolu). Ağ yan resimde üçgenlenip yüzeye indirilir, yönler deliksiz yüzeyden okunur: hava delikleri parlamayı bozmaz. Her ayrıntı düzeyinin ağı ayrı kurulur (KABUK).
İçi: vizör kenarından yüze inen dolgu (alın bandı, yanak pedleri), açıklıkta lastik fitil, altta boyun yastığı. Üstte ayrı siperlik.
Yan resim uzayı (a ileri, b yukarı; birim daire): O'dan bakan eş uzaklıklı izdüşüm. Hem paneller hem boya bu uzayda çizilir; x = 0 düzlemi r = .928 çemberidir.
Resim karesi (0..1): üstte iki daire (sol, sağ yan), sol altta siperlik, sağ altta kayış. JS karşılığı: src/models/gear/kask.js."""
import numpy as np
import shapely
from scipy.interpolate import PchipInterpolator
from scipy.spatial import Delaunay, cKDTree
from jf import bake, fast, mesh as M, sdf as S, soft
from jf.soft import SPart

O = np.array([0, 1.650, .045]); SPAN = np.radians(97); RC = np.pi / 2 / SPAN  # RC: x = 0 düzleminin resimdeki yarıçapı
DISK = ((.25, .75), (.75, .75)); RAD = .245
SIPER = (.010, .010, .440, .460); SU, SZ = .186, (.030, .306)  # siperlik karesi ve kapsadığı açılım (±SU enine, SZ boyuna)
KAYIS = (.480, .400, .510, .045)
VIZ = [(0, 1.698), (.050, 1.697), (.084, 1.689), (.103, 1.671), (.108, 1.642), (.104, 1.612), (.086, 1.592), (.050, 1.5835), (0, 1.582)]  # vizör açıklığı, önden (x, y), sol yarı
VIDA = np.array([.105, 1.6015, -.030])  # yan vida: yanak panelinin düz yüzünde
EGIM = .0195  # kaburga eğiminin yan resimdeki eni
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
YANAK = [(.655, -.352), (.52, -.318), (.32, -.281), (.17, -.233), (0, -.206), (-.20, -.176), (-.45, -.146), (-.70, -.118), (-.55, -.215), (-.30, -.300), (-.05, -.362), (.20, -.410), (.45, -.452), (.60, -.500), (.665, -.44)]
KANAT = [(.14, .325), (-.04, .250), (-.38, .258), (-.590, .300), (-.610, .360), (-.560, .440), (-.30, .455), (-.02, .505), (.10, .47)]  # arka kenarı egzoz deliğine koşut: yazı deliksiz yüzeyde kalır
KANAT2 = [(.16, .335), (-.06, .246), (-.42, .246), (-.590, .290), (-.605, .345), (-.555, .418), (-.22, .440), (.10, .455)]
YELKEN = [(-.02, .575), (-.30, .535), (-.62, .508), (-.84, .522), (-.80, .582), (-.52, .616), (-.22, .640)]  # karbonda kanadın üstündeki ikinci bıçak
MODEL = {
    'siper': {'panel': [(TAC, .0022, .040)], 'sirt': 0, 'gaga': 0, 'ledge': .001, 'on': .262, 'cene': .199, 'delik': 'az', 'h': .0018},
    'zirve': {'panel': [(TAC, .0036, .015), (YANAK, .0032, .015), (KANAT, .0028, .013)], 'sirt': .0034, 'gaga': .0045, 'ledge': .0045, 'on': .290, 'cene': .206, 'delik': 'cift', 'h': .0017},
    'karbon': {'panel': [(TAC, .0038, .013), (YANAK, .0036, .013), (KANAT2, .0032, .011), (YELKEN, .0032, .011)], 'sirt': .0042, 'gaga': .0065, 'ledge': .0065, 'on': .288, 'cene': .209, 'delik': 'cok', 'h': .0017}}


def bar(o):
    """Alt etek: çene ucundan enseye. -> yol noktaları (sol), yükseklik, kalınlık."""
    z = o['cene']; P = [(0, 1.546, z), (.036, 1.5475, z - .009), (.068, 1.550, z - .032), (.099, 1.560, .112), (.1065, 1.573, .045), (.1035, 1.584, -.010), (.085, 1.593, -.060), (.045, 1.598, -.0905), (0, 1.600, -.0985)]; return np.array(P), np.array([.077, .078, .080, .082, .088, .078, .064, .057, .055]), np.array([.027, .027, .025, .025, .024, .022, .020, .019, .019])
def body(o):
    A = S.ellipsoid((0, 1.664, .036), (.1165, .1205, .136)); B = S.ellipsoid((0, 1.614, .008), (.1045, .086, .1055)); P, h, w = bar(o); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; L = s[-1]; e = .036; P2 = np.vstack([P[1] * [-1, 1, 1], P, P[-2] * [-1, 1, 1]]); t = (np.r_[-s[1], s, 2 * L - s[-2]] + s[1]) / (2 * L - s[-2] + s[1])
    skirt = S.Tube(P2, w=np.c_[t, np.r_[h[1], h, h[-2]]], h=np.c_[t, np.r_[w[1], w, w[-2]]], e=2.7, n=360, up=(0, 1, 0), flat=False); return S.union(S.union(A, B, k=.03), skirt, k=.022)
def ridge(o, g):
    """Sırt kaburgasının yan resimdeki çokgeni: yanı orta çizgiye koşut (egzoz deliklerine değmez), uçları tepe panelinin kenarından içeride. g: panelsiz yüzey"""
    t = np.radians(np.linspace(20, 170, 200)); u = np.stack([np.cos(t), np.sin(t)], 1); lo, hi = np.full(200, .70), np.full(200, RC)
    for _ in range(22): r = (lo + hi) / 2; p = lift(g, u * r[:, None], 30); k = p[:, 0] > .0135 + .0058 * sm((.12 - p[:, 2]) / .2); lo, hi = np.where(k, r, lo), np.where(k, hi, r)
    return Poly(np.vstack([u * lo[:, None], u[::-1] * 1.2])).intersection(Poly(o['panel'][0][0]).buffer(-.042))
def outer(o):
    """Dış yüzey: pürüzsüz gövde (ızgaradan) + basamaklı paneller."""
    base = fast.grid(body(o), .003, half=True); L = [(fast.flat(Poly(p).buffer(-.008).buffer(.016).buffer(-.008), .004, .2), h, w) for p, h, w in o['panel']]; mid = chin(o)[0]; mouth = fast.flat(mid.buffer(.0075), .001, .02) if mid is not None else None; rib = ridge(o, base) if o['sirt'] else None; spine = rib and fast.flat(rib, .004, .2)
    def fn(p):
        d = base.fn(p); a, b = disk2(p); x = np.abs(p[:, 0]); t0 = L[0][0](a, b)
        for i, (D, h, w) in enumerate(L): t = t0 if i == 0 else D(a, b); d = d - h * sm(-t / w)
        if rib: d = d - o['sirt'] * sm(-spine(a, b) / EGIM)
        d = d - o['ledge'] * sm(-t0 / .02) * sm(1 + t0 / .17) * sm((-.42 - a) / .30)  # ensede küçük basamak
        if o['gaga']: k = sm((.150 - p[:, 1] + 1.45) / .012) * sm((p[:, 2] - .10) / .05); d = d - o['gaga'] * np.maximum(1 - x / .040, 0) * k
        if mouth is not None: d = d - .0022 * sm(-mouth(x, p[:, 1]) / .0030) * sm((p[:, 2] - .13) / .02)
        return d
    f = S.S(fn, base.lo - .012, base.hi + .012); f.rib = rib; return f


def blade(L, W, k=.4): c = W * 2 * k; return [(-L, -W), (L - c, -W), (L, W), (-L + c, W)]
def seat(f, p, n=6):
    """Noktayı yüzeye indirir -> (nokta, normal)."""
    p = np.array(p, float)[None]
    for _ in range(n): g = S.grad(f, p, 6e-4); p = p - (f(p, 1.0) / np.maximum((g * g).sum(1), .05))[:, None] * g
    return p[0], M.unit(S.grad(f, p, 2.5e-3)[0])
def hole(f, p, pts, fwd, dep=.018, r=.0016):
    """Yüzeye dik oyuk. pts: (ileri, yan) düzleminde kesit."""
    c, u = seat(f, p); a = np.asarray(fwd, float); a = M.unit(a - u * (a @ u)); s = np.cross(u, a); P = Poly(pts).buffer(0); P = P.buffer(-r).buffer(r); D = fast.flat(P, .0006, .012); fn = lambda q: np.maximum(D((q - c) @ a, (q - c) @ s), np.abs((q - c) @ u) - dep); R = np.max(np.linalg.norm(np.array(pts), axis=1)); e = np.abs(a) * R + np.abs(s) * R + np.abs(u) * dep; h = S.S(fn, c - e, c + e); h.iz = (c, a, s, np.asarray(pts, float)); return h
def lekeler(p, f, holes, mat, keep=5, L=None, uv=(.5, .5)):
    """Uzak düzeyde deliklerin yerine koyu çokgenler (gerçek oyuk o düzeyde yalnız gölge lekesi bırakır). L: o düzeyde çizilen kabuğun düz yüzlerine oturur (kuramsal yüzeye konsa yandan havada durur)."""
    if L is not None: v, n, t, m, k = p.arrays()[:5]; r = soft._simplify(v, n, p.soft()[0], t[bake.kept(k, L)[t[:, 0]]], L, p.opt['scale'][L]); I = bake.Occluder([(v, n, r[m[r[:, 0]] == soft.MID['shell']])]).I
    for h in holes:
        c, a, s, P = h.iz; P = P[np.linspace(0, len(P), 9)[:-1].astype(int)] if len(P) > 9 else P; q = np.vstack([c, c + P[:, :1] * a + P[:, 1:] * s]); r = [seat(f, x) for x in q]; v = np.array([x + n * .0011 for x, n in r]); n = np.array([n for _, n in r]); k = len(P); t = np.array([[0, 1 + i, 1 + (i + 1) % k] for i in range(k)]); g = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); b = (g * n[0]).sum(1) < 0; t[b] = t[b][:, ::-1]
        if L is not None:
            def yer(x): z, i, _ = I.intersects_location(x + n[0] * .02, np.tile(-n[0], (len(x), 1)), multiple_hits=False); y = x.copy(); y[i] = z; return y
            v = yer(v); e = np.array([(i, j, 5 - i - j) for i in range(6) for j in range(6 - i)]) / 5; x = np.einsum('kj,ijd->ikd', e, v[t]).reshape(-1, 3); v = v + n[0] * (.0008 + max(0, ((yer(x) - x) @ n[0]).max()))  # iki yüzün sırtına denk gelen yama sırtın altında kalmaz
        p.both((v, n, t), mat, keep, w='head', uv=np.tile(uv, (len(v), 1)))
def vent(f, a, b, deg, pts):
    """Yan resimdeki (a, b) noktasında, deg yönüne bakan oyuk."""
    t = np.radians(deg); p, q = lift(f, np.array([[a, b], [a + .02 * np.cos(t), b + .02 * np.sin(t)]])); return hole(f, p, pts, q - p)
def vents(o, f):
    d = o['delik']
    if d == 'az': return [hole(f, (.034, 1.78, .055), blade(.028, .0060, .2), (0, 0, -1)), hole(f, (.032, 1.742, .150), blade(.017, .0066, .3), (1, -.1, 0)), hole(f, (.042, 1.720, -.088), blade(.019, .0080, .3), (0, 1, 0)), hole(f, (.073, 1.727, .118), blade(.014, .0062, .3), (1, -.4, -.5))]
    V = [hole(f, (.0315, 1.785, .062), blade(.034, .0062, .7), (.06, 0, -1)), hole(f, (.0375, 1.744, .150), blade(.0180, .0072, .5), (1, -.12, 0)), hole(f, (.0765, 1.727, .118), blade(.0150, .0068, .5), (1, -.45, -.5)), hole(f, (.0370, 1.722, -.090), blade(.0230, .0088, .6), (-.10, 1, 0)), hole(f, (.030, 1.622, -.105), blade(.0150, .0055, .4), (1, .22, 0)), hole(f, (.112, 1.592, .018), blade(.0170, .0058, .8), (0, .16, -1))]
    return V + ([vent(f, -.244, .548, -175, blade(.026, .0060, .8))] if d == 'cift' else [vent(f, -.27, .712, -176, blade(.026, .0056, .8)), vent(f, -.36, .486, -176, blade(.024, .0050, .8)), hole(f, (.108, 1.577, .062), blade(.0150, .0050, .8), (0, .16, -1))])
def chin(o):
    """Çene ağzı (file) ve yanındaki yarıkların yerleri."""
    z = o['cene']; mid = mirror_poly([(0, 1.5625), (.022, 1.5618), (.031, 1.5560), (.0275, 1.5370), (.018, 1.5325), (0, 1.5315)]) if o['delik'] != 'az' else None; n = {'az': 3, 'cift': 3, 'cok': 4}[o['delik']]; return mid, [((.0525 + (.0125 if n == 3 else .0113) * i) if mid is not None else (.012 + .0145 * i), 1.5480 + .0008 * i, .0118 - .0011 * i) for i in range(n)]


def visor(o, g0):
    """Siperlik: ortası sırtlı ince kabuk; yan kolları kabuğu izleyerek vidalara iner. -> yakın ve uzak ağlar (üst, alt, kenar, düzlemdeki yerler), yükseklik işlevi, enine açılım."""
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
    return fast.sheet(poly, lift, .0030, .0055, 2), fast.sheet(Poly(poly.exterior).simplify(.0045), lift, .0030, .048, 1), lift, toU  # (u, z) düzleminde normal aşağı bakar: ilk ağ alt yüz


def halves(p, m, mat, uv, keep=0):
    """Simetrik ağı ortadan ikiye ayırıp her yana kendi uv'sini verir."""
    v, n, t = m; f = (v[t][:, :, 0] > -1e-6).all(1) & (v[t][:, :, 0].max(1) > 1e-6); u, i = np.unique(t[f], return_inverse=True); h = (v[u], n[u], i.reshape(-1, 3)); mt = mat if isinstance(mat, str) else mat[u]; p.add(h, mt, keep, w='head', uv=uv(h[0], 0)); g = M.mirror(h); p.add(g, mt, keep, w='head', uv=uv(g[0], 1))
def pick(m, k): v, n, t = m; t = t[k]; u, i = np.unique(t, return_inverse=True); return v[u], n[u], i.reshape(-1, 3)
def roll(o, a):
    """Boyun yastığı: kaskın alt kenarını içeriden dolanan halka. a: açı (0 sol, 90° ön). -> merkez çizgisi, yarıçap"""
    B, h, _ = bar(o); i = np.argsort(B[:, 2]); q = np.sin(a); z = .052 + q * np.where(q > 0, .1264, .1158); r = .0062 + .0040 * sm((.10 - z) / .12); return np.stack([.0806 * np.cos(a), np.interp(z, B[i, 2], (B[:, 1] - h / 2)[i]) + r * .55, z], 1), r


# ---------------------------------------------------------------- kabuk ağı
# Sol yarı, yan resim düzleminde üçgenlenir: basamak kenarları, deliklerin ağzı ve bölge sınırı üçgen kenarına oturur, aralar düzgün noktayla dolar. Sonra yüzeye kaldırılır; yönler deliksiz f'den okunur.
def rays(q):
    """(a, b) -> O'dan çıkan yön (disk2'nin tersi)."""
    r = np.hypot(q[:, 0], q[:, 1]); s = np.where(r > 1e-9, np.sin(r * SPAN) / np.maximum(r, 1e-9), SPAN); return np.stack([np.cos(r * SPAN), q[:, 1] * s, q[:, 0] * s], 1)
def march(f, o, d, t, n=70):
    """Işını dıştan içe ilk yüzeye indirir."""
    t = np.full(len(d), t)
    for _ in range(n): v = f(o + d * t[:, None], 1.0); t = t - np.clip(v, -.002, .02) * np.where(v > 0, .7, 1.0)
    return o + d * t[:, None]
def lift(f, q, n=70): p = march(f, O, rays(q), .27, n); p[np.hypot(q[:, 0], q[:, 1]) > RC - 1e-7, 0] = 0; return p
def onz(f, xy): p = -march(f, np.c_[xy, 0 * xy[:, 0]], np.tile([0, 0, 1.], (len(xy), 1)), .33, 90); return -p  # önden bakan (x, y) -> yüzey
def flat2(p): return np.stack(disk2(p), 1)
def dirs(f, p, e=6e-4): n = M.unit(S.grad(f, p, e)); n[np.abs(p[:, 0]) < 1e-7, 0] = 0; return M.unit(n)
def settle(f, p, n=8):
    """En yakın yüzey noktası."""
    p = np.array(p, float); mid = np.abs(p[:, 0]) < 1e-7
    for _ in range(n): g = S.grad(f, p, 8e-4); d = (f(p, 1.0) / np.maximum((g * g).sum(1), .05))[:, None] * g; p = p - d * np.minimum(1, .004 / np.maximum(np.linalg.norm(d, axis=1), 1e-9))[:, None]
    p[mid, 0] = 0; return p
def fine(L, h=.004): s = np.r_[0, np.cumsum(np.hypot(*np.diff(L, axis=0).T))]; u = np.unique(np.r_[np.arange(0, s[-1], h), s]); return np.stack([np.interp(u, s, L[:, i]) for i in (0, 1)], 1)
def even(f, L, step, corner=28):
    """(a, b) çizgisini yüzeydeki boyuna göre eşit aralıklar. Köşeler yerinde kalır, dönemeçte aralık daralır (parça başına en çok 30-60 derece)."""
    d = np.diff(L, axis=0); k = np.r_[0, np.degrees(np.abs(np.angle(np.exp(1j * np.diff(np.arctan2(d[:, 1], d[:, 0])))))), 0]; c = np.r_[0, np.where(k > corner)[0], len(L) - 1]; k[k > corner] = 0
    u = np.r_[0, np.cumsum(np.maximum(np.linalg.norm(np.diff(lift(f, L), axis=0), axis=1) / step, (k[:-1] + k[1:]) / 2 / np.clip(step * 5e3, 30, 60)))]; t = np.r_[np.concatenate([np.linspace(u[i], u[j], max(int(round(u[j] - u[i])), 1) + 1)[:-1] for i, j in zip(c[:-1], c[1:])]), u[-1]]; return np.stack([np.interp(t, u, L[:, i]) for i in (0, 1)], 1)


class Plan:
    """Düzlemdeki noktalar (Q) ve üçgen kenarı olması istenen çizgiler (L: ad -> nokta sıraları)."""
    def __init__(self, bare): self.Q, self.L, self.bare = [], {}, bare  # bare: içine iç nokta konmayan yer (vida başının altı kararıp yüzeye leke yayar)
    def add(self, name, q, closed=False): k = len(self.Q); self.Q += [tuple(x) for x in np.asarray(q, float)]; self.L[name] = list(range(k, k + len(q))) + ([k] if closed else [])
    def weld(self, tol=1e-5):
        Q = np.array(self.Q); m = np.arange(len(Q))
        for i, j in sorted(cKDTree(Q).query_pairs(tol)): m[j] = m[i]
        u, inv = np.unique(m, return_inverse=True); self.Q = [self.Q[i] for i in u]
        for k, v in self.L.items(): v = [int(inv[i]) for i in v]; self.L[k] = v[:1] + [b for a, b in zip(v[:-1], v[1:]) if a != b]
    def halve(self, bad):
        """bad(a, b) dediği kenarları ortadan böler (sınır çemberindekiler çemberde kalır). -> bölünen sayısı"""
        Q = np.array(self.Q); done = {}
        for k, v in self.L.items():
            out = v[:1]
            for a, b in zip(v[:-1], v[1:]):
                e = (min(a, b), max(a, b))
                if e not in done: done[e] = len(self.Q) if bad(Q, a, b) else None; c = (Q[a] + Q[b]) / 2; self.Q += [] if done[e] is None else [tuple(c / np.hypot(*c) * RC if min(np.hypot(*Q[a]), np.hypot(*Q[b])) > RC - 1e-6 else c)]
                out += [b] if done[e] is None else [done[e], b]
            self.L[k] = out
        return len(self.Q) - len(Q)
    def mesh(self, D, step, off=None):
        """Sınırları koruyan Delaunay: kurulmayan sınır kenarı bölünür, kurulana dek. off(Q, T): ortasına nokta eklenecek üçgenler (yüzeyin yönü orada ara değerden sapıyor)."""
        x0, y0, x1, y1 = D.bounds; gx, gy = np.meshgrid(np.arange(x0, x1, step), np.arange(y0, y1, step * .87)); gx[1::2] += step / 2; g = np.stack([gx.ravel(), gy.ravel()], 1); shapely.prepare(D); g = g[shapely.contains(D, shapely.points(g))]; E = shapely.MultiLineString([np.array(self.Q)[v] for v in self.L.values() if len(v) > 1]); shapely.prepare(E); g = g[(shapely.distance(E, shapely.points(g)) > step * .62) & ~shapely.contains(self.bare, shapely.points(g))]; self.Q += [tuple(x) for x in g]
        for _ in range(4 if off else 0): Q = np.array(self.Q); T = Delaunay(Q).simplices; T = T[shapely.contains(D, shapely.points(Q[T].mean(1)))]; g = Q[off(Q, T)].mean(1); self.Q += [tuple(x) for x in g[~shapely.contains(self.bare, shapely.points(g))]]
        for _ in range(12):
            T = Delaunay(np.array(self.Q)).simplices; E = {(min(a, b), max(a, b)) for t in T.tolist() for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0]))}
            if not self.halve(lambda Q, a, b: (min(a, b), max(a, b)) not in E and np.linalg.norm(Q[a] - Q[b]) > 1e-4): break
        Q = np.array(self.Q); T = T[shapely.contains(D, shapely.points(Q[T].mean(1)))]; a, b = Q[T[:, 1]] - Q[T[:, 0]], Q[T[:, 2]] - Q[T[:, 0]]; c = a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]; T[c > 0] = T[c > 0][:, ::-1]; way = lambda t: ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])); E = {e for t in T[np.abs(c) > 1e-9].tolist() for e in way(t)}
        for i in np.where(np.abs(c) <= 1e-9)[0]:  # doğru üstündeki üç nokta: sarımı komşusundan (atılırsa kaldırılan yüzeyde kıl payı çatlak kalır)
            if any(e in E for e in way(T[i].tolist())): T[i] = T[i][::-1]
            E |= set(way(T[i].tolist()))
        return Q, T


def rows(q, by, closed=True):
    """q çizgisinin yana kaydırılmış eşleri (by: sola uzaklıklar). Noktalar karşılıklı kalır: sıraların arası düzgün dörtgenlerle dolar. Köşeler açıortayda yürür; sivri uçta karşı kenara fazla yaklaşan nokta atılır."""
    d = np.diff(np.vstack([q, q[:1]]) if closed else q, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]; a, b = (np.roll(d, 1, 0), d) if closed else (np.vstack([d[:1], d]), np.vstack([d, d[-1:]])); m = a + b; m = np.stack([-m[:, 1], m[:, 0]], 1); m /= np.maximum((m * m).sum(1) / 2, .4)[:, None]; E = (shapely.LinearRing if closed else shapely.LineString)(q); R = [(lambda r: r[shapely.distance(E, shapely.points(r)) > abs(k) * .96])(q + m * k) if k else q for k in by]; return [np.vstack([r, r[:1]]) for r in R] if closed else R
def steps(o, f, mid, ks, rib, step):
    """Basamakların sıraları: paneller (ks: 0 dış ayak .. 1 üst kenar; tepeninki ensedeki ikinci basamağı da aşar), sırt kaburgası, ağız dudağı."""
    L = []; ring = lambda P: even(f, fine(np.array(shapely.geometry.polygon.orient(P.buffer(-.008).buffer(.016, 2).buffer(-.008, 2)).exterior.coords)), step)[:-1]
    for i, (p, _, w) in enumerate(o['panel']): L += rows(ring(Poly(p)), [max(w * k, .0225 if i == 0 and k > 1 and o['sirt'] else -1) for k in ks])
    if rib and f.rib: L += rows(ring(f.rib), [EGIM * k for k in rib])
    return L + ([flat2(onz(f, r)) for r in rows(half(mid.buffer(.0060))[1:-1], (-.0021, 0, .0021), False)] if mid is not None and rib else [])
def half(P):
    """Simetrik çokgenin sol yarısının çizgisi, üst ortadan alt ortaya."""
    q = np.array(P.exterior.coords)[:-1]; q = q[q[:, 0] > 1e-4]; c = P.centroid.y; q = q[np.argsort(np.arctan2(q[:, 0], q[:, 1] - c))]; return np.vstack([[0, P.bounds[3]], q, [0, P.bounds[1]]])
def mouth_of(f, h, r, seg, cut):
    """Deliğin yüzeydeki ağzı: köşeleri yuvarlak, r kadar dışa alınmış halka; cut: düz kenarın bölünme boyu. -> noktalar, dışa yön"""
    c, a, s, pts = h.iz; C = np.array(Poly(pts).buffer(-.0024).buffer(.0024 + r, quad_segs=seg).exterior.coords); C = np.vstack([np.linspace(p, q, max(int(np.ceil(np.linalg.norm(q - p) / cut)), 1) + 1)[:-1] for p, q in zip(C[:-1], C[1:])]); u = np.cross(a, s); u = u if f((c + u * .004)[None], 1.0)[0] > 0 else -u; p = c + C[:, :1] * a + C[:, 1:] * s
    for _ in range(9): g = S.grad(f, p, 8e-4); p = p - u * (f(p, 1.0) / np.where(np.abs(g @ u) < .3, .3, g @ u))[:, None]
    return p, u
def hem(o, f, a=60, n=160):
    """Alt eteğin dış yandan dibe a derece dönülmüş çizgisi (yüzeyde), arkadan öne."""
    P, h, w = bar(o); C = S.curve(np.vstack([P[1] * [-1, 1, 1], P, P[-2] * [-1, 1, 1]]), 1200); z = np.where(np.diff(np.sign(C[:, 0])))[0]; C = C[z[0]:z[-1] + 2]; cum = lambda q: np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; s, s0 = cum(C), cum(P); u = np.linspace(0, s[-1], n)[::-1]; X = np.stack([np.interp(u, s, C[:, k]) for k in range(3)], 1); X[[0, -1], 0] = 0; q = np.linspace(0, 1, 400); H, W = (np.interp(u / s[-1], q, S.spread(np.c_[s0 / s0[-1], v], 400)) / 2 for v in (h, w))
    T = np.gradient(X, axis=0); T[:, 1] = 0; T[[0, -1]] = [[1, 0, 0], [-1, 0, 0]]; N = np.cross([0, 1, 0], M.unit(T)); N *= np.sign((N * (X - [0, 0, .05])).sum(1))[:, None]; c, k = np.cos(np.radians(a)) ** (2 / 2.7), np.sin(np.radians(a)) ** (2 / 2.7); return settle(f, X + N * (W * c)[:, None] - np.array([0, 1, 0]) * (H * k)[:, None])


def strip(R, N, closed=False):
    """Nokta sıraları (k, n, 3) -> üçgen şerit; sarım yönlere uyar."""
    R, N = np.asarray(R), np.asarray(N); k, n = R.shape[:2]; I = np.arange(k * n).reshape(k, n); J = np.roll(I, -1, 1) if closed else I[:, 1:]; I = I if closed else I[:, :-1]; T = np.concatenate([np.stack([I[:-1], J[:-1], J[1:]], -1).reshape(-1, 3), np.stack([I[:-1], J[1:], I[1:]], -1).reshape(-1, 3)]); V, N = R.reshape(-1, 3), M.unit(N.reshape(-1, 3)); g = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); T = T[np.linalg.norm(g, axis=1) > 1e-12]; g = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); return V, N, T if (g * N[T].mean(1)).sum() > 0 else T[:, ::-1]
def along(P, closed): return M.unit(np.roll(P, -1, 0) - np.roll(P, 1, 0) if closed else np.gradient(P, axis=0))
def side(p, n, c, closed):
    """Kenarda yüzeye teğet, açıklığa (c) bakan yön."""
    m = np.cross(along(p, closed), n); m = M.unit(m * np.sign(np.median(((c - p) * m).sum(1))))
    if not closed: m[[0, -1], 0] = 0
    return M.unit(m)
def lipped(p, n, w, c, closed, r=.0014, deep=(.0055,), turn=(0, 45, 90)):
    """Yüzey kenarından r yarıçapla dönüp w yönünde inen ağız duvarı. -> sıralar, yönler"""
    m = side(p, n, c, closed); m = M.unit(m - (m * w).sum(1)[:, None] * w); A = [np.radians(a) for a in turn]; return [p + m * (r * np.sin(a)) + w * (r * (1 - np.cos(a))) for a in A] + [p + m * r + w * d for d in deep], [n * np.cos(a) + m * np.sin(a) for a in A] + [m for _ in deep]
def tuck(f, p, n, by, c):
    """Kenardan yüzey boyunca dışarı (alta ve içe) yürüyen sıralar."""
    R, N, m = [p], [n], None
    for d in by: m = side(R[-1], N[-1], c, False) if m is None else (lambda q: q * np.sign((q * m).sum(1))[:, None])(M.unit(np.cross(along(R[-1], False), N[-1]))); q = R[-1] + m * d; q[[0, -1], 0] = 0; R.append(settle(f, q, 6)); N.append(dirs(f, R[-1]))
    return R, N
def lid(p, u): c = p.mean(0); k = len(p); V = np.vstack([p, c]); T = np.array([[i, (i + 1) % k, k] for i in range(k)]); g = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); return V, np.tile(u, (k + 1, 1)), T if (g @ u).sum() > 0 else T[:, ::-1]


def join(e, cut):
    """Orta çizgi yayının noktaları: basamakların yaya değdiği yerler (cut) eklenir, onlara fazla yakın olanlar çıkar. Basamak böylece karşı yarıdakiyle birleşir."""
    a = lambda q: np.arctan2(q[:, 1], q[:, 0]); e = e / np.hypot(*e.T)[:, None] * RC; t, w = ((a(q) - a(e)[0]) % (2 * np.pi) for q in (e, cut)); t[0] = 0; k = (w > 1e-6) & (w < t[-1] - 1e-6); w = w[k]; far = np.array([len(w) == 0 or np.abs(w - x).min() > .007 for x in t]); far[[0, -1]] = True; return np.vstack([e[far], cut[k]])[np.argsort(np.r_[t[far], w])]


def shell(p, o, f, g, holes, mid, keep, grid, step, ks, rib, seg, turn, under, bend):
    """Boyalı kabuk. g: yönlerin okunduğu yüzey (uzak düzeyde basamaksız). holes: gerçek delikler, bend: bir üçgende göze alınan yön sapması (derece). -> vizör kenarı (noktalar, yönler), ağız duvarının dibi, alt kıvrımın ucu"""
    arc = lambda a, b, n: np.stack([RC * np.cos(np.linspace(a, b, n)), RC * np.sin(np.linspace(a, b, n))], 1); ang = lambda q: np.arctan2(q[1], q[0])
    def edge(P): P[[0, -1], 0] = 0; q = flat2(P); q[[0, -1]] *= RC / np.hypot(*q[[0, -1]].T)[:, None]; return q
    V, B = edge(onz(f, S.curve([(x, y, 0) for x, y in VIZ], 500)[:, :2])), edge(hem(o, f)); E = [('tepe', arc(ang(V[0]), 2 * np.pi + ang(B[0]), 400), 1.4), ('etek', B, 1)]; G = None if mid is None else edge(onz(f, half(mid.buffer(.0014))))
    E += [('on', arc(ang(B[-1]), ang(V[-1]), 120), .8)] if mid is None else [('on', arc(ang(B[-1]), ang(G[-1]), 60), .8), ('agiz', G[::-1], .7), ('ust', arc(ang(G[0]), ang(V[-1]), 40), .8)]; E += [('vizor', V[::-1], 1)]; P = Plan(shapely.Point(*flat2(VIDA[None])[0]).buffer(.034)); ring, arcs = [], []
    for name, q, k in E:
        arcs.append((name, q, k)) if name in ('tepe', 'on', 'ust') else P.add(name, q := even(f, q, step * k))
        ring.append(q[:-1])  # çemberde bölge sık yayla: kiriş, bölünen noktaları dışarıda bırakır
    D = Poly(np.vstack(ring)); U = {}
    for i, h in enumerate(holes): q, U[f'd{i}'] = mouth_of(f, h, .0014, seg, max(.012, step * 1.4)); q = flat2(q); P.add(f'd{i}', q, True); D = D.difference(Poly(q))
    c = shapely.Point(0, 0); L = shapely.line_merge(shapely.unary_union([shapely.LineString(l) for l in steps(o, f, mid, ks, rib, step)]).intersection(D.buffer(-.0045) | (D & c.buffer(RC + .01, 90) - c.buffer(RC - .007, 90)))); cut = []  # kesişen çizgiler kesiştikleri yerde bölünür
    for i, l in enumerate(s for s in getattr(L, 'geoms', [L]) if s.geom_type == 'LineString' and s.length > .006): q = np.array(l.coords); k = np.hypot(*q.T); k = k > RC - .0015; q[k] *= RC / np.hypot(*q[k].T)[:, None]; cut.append(q[k]); P.add(f'c{i}', q)
    for name, q, k in arcs: P.add(name, join(even(f, q, step * k), np.vstack([np.zeros((0, 2)), *cut])))
    P.weld(); way = lambda q: (lambda x: (x, dirs(g, x, 6e-4 if g is f else 2.5e-3)))(lift(f, q))
    def off(Q, T): a, b, c = Q[T].transpose(1, 0, 2); T = T[np.abs((b - a)[:, 0] * (c - a)[:, 1] - (b - a)[:, 1] * (c - a)[:, 0]) > 9 * step ** 2]; return T[(M.unit(way(Q)[1][T].mean(1)) * way(Q[T].mean(1))[1]).sum(1) < np.cos(np.radians(bend))]  # basamak eğimindeki dar üçgenlere bakılmaz
    Q, T = P.mesh(D, grid / .215, off if bend else None); X, N = way(Q); two = lambda m, mat: [p.add(q, mat, keep, w='head', uv=disk(q[0], s)) for s, q in ((0, m), (1, M.mirror(m)))]; two((X, N, T), 'shell')
    for k, u in U.items(): i = P.L[k][:-1]; w = np.tile(-u, (len(i), 1)); R, Nn = lipped(X[i], N[i], w, X[i].mean(0), True, turn=turn); two(strip(R, Nn, True), 'shell'); two(lid(R[-1], u), 'liner')
    i = P.L['etek']; R, Nn = tuck(f, X[i], N[i], under, np.array([0, 1.45, .05])); two(strip(R, Nn), 'shell'); foot, dip = R[-1], None
    if mid is not None: i = P.L['agiz']; R, Nn = lipped(X[i], N[i], np.tile([0, 0, -1.], (len(i), 1)), np.array([0, mid.centroid.y, .2]), False, deep=(.0130,), turn=turn); two(strip(R, Nn), 'shell'); dip = R[-1]
    i = P.L['vizor'][::-1]; return X[i], N[i], dip, foot


# Vizörün içi: kenardan yüze inen dolgu (alın bandı, yanak pedleri) ve çenede barın iç duvarı ile tabanı. Önden bakıştaki açıya göre (90 üst, 0 yan, -90 çene) ara noktalar; sonuncusu yüzün içinde kalır.
DOLGU = {90: ((0, 1.6965, .1560), (0, 1.6955, .1500), (0, 1.6975, .1440), (0, 1.7040, .1340)), 62: ((.0305, 1.6960, .1530), (.0300, 1.6955, .1475), (.0295, 1.6975, .1410), (.0290, 1.7040, .1290)), 43: ((.0545, 1.6940, .1400), (.0535, 1.6930, .1340), (.0520, 1.6950, .1260), (.0490, 1.7010, .1130)),
         30: ((.0795, 1.6860, .1190), (.0745, 1.6845, .1180), (.0680, 1.6850, .1140), (.0585, 1.6880, .1040)), 15: ((.0985, 1.6680, .0990), (.0900, 1.6680, .1045), (.0780, 1.6685, .1035), (.0625, 1.6690, .0930)), 2: ((.1020, 1.6420, .0890), (.0920, 1.6420, .0975), (.0785, 1.6420, .0975), (.0630, 1.6420, .0860)),
         -10: ((.1005, 1.6220, .0900), (.0910, 1.6220, .1000), (.0775, 1.6215, .1005), (.0625, 1.6210, .0880)), -17: ((.0985, 1.6100, .0935), (.0900, 1.6080, .1040), (.0755, 1.6060, .1050), (.0600, 1.6060, .0920)), -28: ((.0900, 1.5950, .1090), (.0860, 1.5750, .1120), (.0740, 1.5600, .1080), (.0500, 1.5560, .0900)),
         -38: ((.0605, 1.5560, .1590), (.0600, 1.5300, .1480), (.0540, 1.5200, .1200), (.0330, 1.5270, .0880)), -50: ((.0470, 1.5500, .1720), (.0460, 1.5210, .1620), (.0400, 1.5120, .1250), (.0240, 1.5120, .0840)), -90: ((0, 1.5480, .1870), (0, 1.5200, .1780), (0, 1.5120, .1400), (0, 1.5090, .0880))}
def loft(G, eye):
    """(istasyon, sıra, 3) ızgara -> eye noktasına bakan ağ."""
    N = np.cross(np.gradient(G, axis=0), np.gradient(G, axis=1)); k = len(G) // 2; N = N if (N[k] * (eye - G[k])).sum() > 0 else -N; return strip(G.transpose(1, 0, 2), N.transpose(1, 0, 2))
def lining(p, o, rim, n, keep, at, rows):
    """Dolgu: kabuğun altından (vizör kenarının dışından) başlayıp yüze iner, arada boşluk kalmaz. at: istasyon açıları."""
    c = np.array([0, 1.640, .3]); R = rim - side(rim, n, c, False) * .0040 - n * .0040; a = np.degrees(np.arctan2(rim[:, 1] - 1.640, rim[:, 0]))[::-1]; key = sorted(DOLGU); K = np.array([DOLGU[k] for k in key]); K[:, :2, 2] += (o['cene'] - .206) * sm((-28 - np.array(key)) / 12.)[:, None]
    G = np.concatenate([np.stack([np.interp(at, a, R[::-1, k]) for k in range(3)], 1)[:, None], PchipInterpolator(key, K)(at)], 1); G[[0, -1], :, 0] = 0; G = np.array([S.curve(g, rows) for g in G]); p.both(loft(G, c), 'liner', keep, w='head')
# ---------------------------------------------------------------- birleştirme
# Her düzeyin ayrı ağı var, hepsi kapalıdır (içinden arkası görünmez). keep, üçgen ve kenar aralığı, basamak sıraları (0 ayak .. 1 üst; ilk ve son sıra eğimin dışında: düz yüzeyin yönü bozulmaz), kaburga sıraları, delik köşesinin yayı, dudak açıları, alt kıvrımın adımları, üçgen başına yön sapması (0: bakılmaz).
KABUK = ((2, .0245, .0120, (-.24, .5, 1.24), (-.26, .2, .8, 1.26), 2, (0, 90), (.005, .006, .006, .006), 4.5), (6, .0300, .0170, (-.24, .5, 1.24), (-.26, .2, .8, 1.26), 1, (0, 90), (.010, .013), 8), (7, .0340, .0240, (0, 1), (0, 1), 1, (0, 90), (.010, .013), 0), (5, .0500, .0340, (), (), 1, (0, 90), (.010, .013), 0))
# Vizör fitilinin kesiti: açıklığa ve yüzeye doğru uzaklık, sonra yönü.
FITIL = ([(-.0044, -.0004, -1, .3), (-.0040, .0010, -.7, .7), (-.0018, .0017, 0, 1), (.0006, .0008, .7, .7), (.0008, -.0085, 1, 0)], [(-.0044, -.0004, -.8, .6), (-.0020, .0017, -.2, 1), (.0008, .0006, .8, .6), (.0008, -.0085, 1, 0)], [(-.0048, -.0006, -.7, .7), (.0004, .0026, .3, 1), (.0016, -.0085, 1, .2)], [(-.0056, -.0010, -.7, .7), (.0020, .0032, .3, 1), (.0036, -.0085, 1, .2)])
ACI = [90, 72, 55, 43, 38, 35, 30, 22, 12, 2, -8, -17, -23, -29, -35, -42, -52, -64, -77, -90.], [90, 72, 55, 43, 37, 30, 15, 2, -10, -17, -24, -30, -38, -48, -64, -90.], [90, 55, 36, 15, 0, -17, -28, -38, -52, -90.], [90, 40, 15, -10, -28, -42, -90.]  # dolgunun istasyonları
def helmet(H, name):
    o = MODEL[name]; f = outer(o); base = fast.grid(body(o), .003, half=True); far = base.grow(.0028); mid, slits = chin(o); V = vents(o, f); sl = [hole(f, (x, y, o['cene'] - 3.6 * x * x), blade(L, .0036, .7), (-.30, 1, 0), .016, .0009) for x, y, L in slits]
    p = SPart(name, H.rig); p.opt = {'scale': [(.12, 1), (.12, 1), 1.0, .3], 'floor': .06, 'alone': True, 'own': True}; eye = np.array([0, 1.640, .3])
    for L, (keep, *how) in enumerate(KABUK):
        rim, rn, dip, foot = shell(p, o, far if L == 3 else f, f if L < 2 else base, (V + sl, V + sl, V, [])[L], mid, keep, *how)
        m = side(rim, rn, eye, False); p.both(strip([rim + m * a + rn * b for a, b, _, _ in FITIL[L]], [m * a + rn * b for _, _, a, b in FITIL[L]]), 'rubber', keep, w='head'); lining(p, o, rim, rn, keep, np.array(ACI[L]), (5, 5, 4, 3)[L])
        if dip is not None: q = lid(np.vstack([dip, (dip * [-1, 1, 1])[-2:0:-1]]), np.array([0, 0, 1.])); p.add(q, 'mesh', keep, w='head', uv=np.stack([q[0][:, 0] + .5, q[0][:, 1] - 1.4], 1))  # ağız filesi
        # alttan: kıvrımın ucundan boyun yastığına, yastıktan boyna
        n = (32, 24, 16, 12)[L]; a = np.linspace(0, 2 * np.pi, n, endpoint=False); R, r = roll(o, a); z = foot[:, 2] - .052; ends = roll(o, np.arctan2(z / np.where(z > 0, .1264, .1158), foot[:, 0] / .0806))[0]
        def down(G, closed=False): N = np.cross(np.roll(G, -1, 1) - np.roll(G, 1, 1) if closed else np.gradient(G, axis=1), np.gradient(G, axis=0)); return strip(G, -N * np.sign(N[..., 1:2]), closed)
        def neck(q): c, t = q[:, 0] / .0806, (q[:, 2] - .052) / np.where(q[:, 2] > .052, .1264, .1158); return np.stack([.050 * c, 1.545 - np.where(t > 0, .036 * np.abs(t) ** 1.5, .033 * t), .034 + np.where(t > 0, .054, .048) * t], 1)  # yastığın boyundaki karşılığı
        if L == 3: p.both(down(np.array([foot, neck(ends)])), 'pad', keep, w='head'); continue  # en uzakta kıvrımdan boyna tek şerit
        p.both(down(np.array([foot, ends])), 'pad', keep, w='head'); p.add(M.sweep(R, r, (5, 5, 4)[L], closed=True), 'pad', keep, w='head'); q = neck(R); R = R + [0, .002, 0]; p.add(down(np.array([R, R * .5 + q * .5 - [0, .003, 0], q] if L < 2 else [R, q]), True), 'liner', keep, w='head')
    lekeler(p, f, sl, 'liner', 7, 2); lekeler(p, far, V + sl, 'liner', 5, 3)
    # siperlik, altında iki kaburga; üç vida ve yan vida
    near, blunt, up, toU = visor(o, base); x, y, w, hh = SIPER
    for (bot, top, rm, Q), keep, e in ((near, 2, .0004), (near, 6, .00045), (near, 7, .0012), (blunt, 5, 1e-6)):
        uv = np.stack([x + w / 2 + Q[:, 0] / SU * w / 2, y + (Q[:, 1] - SZ[0]) / (SZ[1] - SZ[0]) * hh], 1)
        for m, mat, q in ((top, 'shellB', uv), (bot, 'plastic', uv), (rm, 'plastic', None)): T = bake.simplify(*m, e, .003); k, i = np.unique(T, return_inverse=True); p.add((m[0][k], m[1][k], i.reshape(-1, 3)), mat, keep, w='head', uv=None if q is None else q[k])
    for u in (.024, .054): z = np.linspace(.112, o['on'] - (.022 if u < .03 else .040), 11); p.both(M.sweep(up(np.c_[np.full(11, u), z]) - [0, .0030, 0], np.r_[.0006, np.full(9, .0017), .0006], 4), 'plastic', 2, w='head')
    def bolt(c, g, r, kind, both=True): [(p.both if both else p.add)(b, 'metal', k, w='head') for b, k in ((M.bolt(c, g, r, kind=kind, seg=10 if r > .007 else 7), 2), (M.lathe([(r, -r * .3), (r, r * .25), (r * .75, r * .42), (0, r * .42)], c, g, 7, crease=30), 6))]
    for u, z, r, k in ((float(toU(.1160)), .0565, .0075, 'pivot'), (0, .120, .0070, 'dome')): q = np.array([[u, z]]); e = 1e-3; g = M.unit(np.cross((up(q + [e, 0]) - up(q - [e, 0]))[0], (up(q + [0, e]) - up(q - [0, e]))[0])); g = g if g[1] > 0 or g[0] > 0 else -g; bolt(up(q)[0] + g * .0014, g, r, k, u > 0)
    c, g = seat(f, VIDA); bolt(c, g, .0042, 'dome')
    L = [(.080, 1.556, .050), (.066, 1.530, .072), (.040, 1.511, .094), (0, 1.5035, .103)]; L = L + [(-a, b, c) for a, b, c in L[-2::-1]]  # çene kayışı: gırtlağın önünden
    for n, keep in ((20, 2), (12, 6)): p.add(M.sweep(L, 1, n=n, section=[(-.0008, -.0085), (.0008, -.0085), (.0008, .0085), (-.0008, .0085)], up=(0, -1, 0)), 'liner', keep, w='head')
    return p


def B_ends(m, n): return np.repeat(sm(np.minimum(np.arange(m), np.arange(m)[::-1]) / 8), n)  # kayışın uçları çerçevede kalır
def strap(H, name):
    """Gözlük kayışı: çerçevenin kulağından vizör fitilinin üstünden aşıp oluk boyunca enseye. Her düzeyin ayrı ağı var: kaba kabuğun köşeleri kayışı delmesin."""
    f = outer(MODEL[name]); p = SPart(name + '.kayis', H.rig); p.opt = {'scale': [.8, .8, .2, .2], 'floor': .3, 'alone': True, 'own': True}; hw = .0190; x, y, w, hh = KAYIS
    V = onz(f, S.curve([(a, b, 0) for a, b in VIZ], 400)[:, :2]); V = V[(V[:, 0] > .098) & (np.abs(V[:, 1] - 1.64) < .04)][::-1]; a = np.radians(np.linspace(0, 125, 260)); d = np.stack([np.sin(a), 0 * a, -np.cos(a)], 1)
    def row(e, up, n, tr):
        """Enseden (x = 0) sol kulağa giden kenar çizgisi: kabuğun üstünde, fitilde biraz daha yüksek, oradan düz çerçeveye."""
        h = 1.640 + .021 * np.clip((.07 + .10 * np.cos(a)) / .19, 0, 1) + e * hw; q = march(f, np.stack([0 * a, h, 0 * a + .02], 1), d, .17); z = np.interp(h, V[:, 1], V[:, 2]); k = q[:, 2] < z; q, z = q[k], z[k]; g = dirs(f, q, 2.5e-3); q = q + g * (up + tr * sm((q[:, 2] - z + .014) / .009))[:, None]; L = np.vstack([q, q[-1] + [0, 0, .0055], EAR + [0, e * hw * .92, 0]]); L[0, 0] = 0; u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]; t = np.r_[np.linspace(0, u[-3], n - 2), u[-2:]]; return np.stack([np.interp(t, u, L[:, j]) for j in range(3)], 1)
    for keep, n, e, up, tr in ((1, 30, np.linspace(-1, 1, 5), (.0030, .0023, .0015, .0014, .0014), .0020), (7, 15, [-1, 1], (.0056, .0036), .0020), (5, 9, [-1, 1], (.0098, .0070), .0040)):  # uzakta alt kenar daha açık: kaba üçgenler oluğu doldurur
        G = np.stack([row(k, u, n, tr) for k, u in zip(e, up)], 1); G = np.concatenate([(G * [-1, 1, 1])[:0:-1], G]); m = len(G); c = M.unit(np.cross(np.gradient(G, axis=0), np.gradient(G, axis=1))); c *= np.sign((c * (G - [0, 1.65, .03])).sum(2, keepdims=True)); v = np.linspace(0, 1, len(e))
        if keep != 5: G = np.concatenate([G[:, :1] - c[:, :1] * (up[0] + .0002), G, G[:, -1:] - c[:, -1:] * (up[-1] + .0002)], 1); c = np.concatenate([c[:, :1] * .4 - [0, .8, 0], c, c[:, -1:] * .4 + [0, .8, 0]], 1); v = np.r_[0, v, 1]
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(G[:, len(v) // 2], axis=0), axis=1))]; p.add(strip(G, c), 'strap', keep, w='head', uv=np.stack([x + w * (1 - np.repeat(L / L[-1], len(v))), y + hh * np.tile(v, m)], 1))
    return p


def META(P): return {'kare': {'daire': DISK, 'r': RAD, 'siper': SIPER, 'su': SU, 'sz': SZ, 'kayis': KAYIS}, **{k: {'panel': [[[round(float(v), 3) for v in q] for q in p] for p, _, _ in o['panel']], 'on': o['on']} for k, o in MODEL.items()}}
PARTS = {**{k: (lambda H, k=k: helmet(H, k)) for k in MODEL}, **{k + '.kayis': (lambda H, k=k: strap(H, k)) for k in MODEL}}
VIEWS = {'on': ((.55, .12, .85), (0, 1.645, .05), 24, 'head'), 'yan': ((1.0, .05, .02), (0, 1.645, .07), 26, 'head'), 'arka': ((-.6, .35, -.75), (0, 1.65, .03), 24, 'head'), 'cephe': ((0, .02, 1.0), (0, 1.64, .05), 24, 'head'), 'alt': ((.35, -.75, .55), (0, 1.60, .06), 24, 'head'), 'ust': ((.25, .95, -.25), (0, 1.66, .07), 26, 'head')}
SKIN = True
LOOK = {'shell': ('#1f6f8f', .25, 0, .8), 'shellB': ('#d9532c', .28, 0, .8), 'liner': ('#33363c', .95, 0, 0), 'rubber': ('#0c0c0e', .7, 0, 0), 'mesh': ('#24262a', .6, 0, 0), 'plastic': ('#141518', .55, 0, 0), 'pad': ('#1c1e22', .9, 0, 0), 'strap': ('#d8d4c8', .8, 0, 0)}
