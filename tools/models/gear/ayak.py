"""Ayakkabılar (spor, bez, flat, dh) ve çorap. Çift; sol ayak modellenir, sağ aynası. Ağırlık: foot + toe (parmak kökünden bükülür), bilekli modelde üstte shin.
Kalıp: boyuna kesitli ayak + bilek gövdesi; üstünde basamaklı paneller, bağcık açıklığı, dolgulu ağız; altında ayrı taban.
Resim uzayı (z, θ): z topuktan buruna, θ ayağın uzun ekseni çevresinde açı (0 üst, + dış yan, - iç yan). Kare (0..1): sol yarı saya, sağ alt çeyrek taban altı. JS: src/models/gear/ayak.js."""
import functools
import numpy as np
import shapely
from scipy.spatial import cKDTree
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
SAFT = ([(.1735, .030, -.0350), (.1762, .080, -.0205), (.1752, .125, -.0160)], [(0, .078), (.4, .0835), (.7, .0840), (1, .088)], [(0, .100), (.4, .1255), (.7, .1250), (1, .118)])  # bilek gövdesi: yol, en, boy
FINCAN = [(0, .0820), (.018, .0810), (.036, .0735), (.052, .0590), (.066, .0430), (.078, .0300), (.0845, .0205)]  # topuk fincanının üst kenarı: (topuğun çevresinde yay, yükseklik), yarısı
# yaka: (öndeki, yandaki, arkadaki yükseklik); taban: (kalınlık alt, üst), taşma; panel: (çokgen, yükseklik); saft: varsa kendi bilek gövdesi
MODEL = {
    'spor': {'yaka': (.108, .080, .112), 'taban': (-.012, .0150), 'tas': .0062, 'kama': .006, 'panel': [(BURUN, .0012), (TOPUK, .0016), (KUSGOZU, .0016)], 'sira': 6, 'burun': 0},
    'bez': {'yaka': (.106, .077, .100), 'taban': (-.012, .0165), 'tas': .0066, 'kama': 0, 'panel': [(BURUN, .0024), (KUSGOZU, .0009)], 'sira': 6, 'burun': .002},
    'flat': {'yaka': (.110, .084, .108), 'taban': (-.012, .0140), 'tas': .0060, 'kama': 0, 'panel': [(BURUN, .0017), (TOPUK, .0017), (KUSGOZU, .0017)], 'sira': 6, 'burun': .002},
    'dh': {'yaka': (.142, .127, .147), 'saft': ([(.1735, .030, -.0350), (.1755, .080, -.0235), (.1752, .120, -.0190)], [(0, .078), (.4, .0815), (.7, .0790), (1, .078)], [(0, .100), (.4, .117), (.7, .109), (1, .104)]), 'taban': (-.012, .0125), 'tas': .0060, 'kama': 0, 'panel': [(BURUN, .0026), (TOPUK, .0028), (KUSGOZU, .0018)], 'sira': 4, 'burun': .003}}


def spring(z): return .011 * sm((z - .125) / .115) ** 1.4
def theta(p): return np.degrees(np.arctan2(p[:, 0] - np.interp(p[:, 2], Z, CX), p[:, 1] - spring(p[:, 2]) - AX))
def outline(m=0.0): return shapely.Polygon(S.curve([(x, z, 0) for x, z in TABAN], 160, True)[:-1, :2]).buffer(0).buffer(m)
def smax(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.maximum(a, b) + h * h * h * k / 6
def last(o):
    """Kalıp: taban çizgisi + üst eğri + bilek gövdesi (ızgaradan). Yanlar yukarı çıktıkça içeri yatar, burun kubbelidir."""
    D = fast.flat(outline(), .001, .05); up = .003 if o['burun'] else 0
    def foot(p):
        x, y, z = p.T; cx = np.interp(z, Z, CX); H0 = np.interp(z, Z, TOP) + up * sm((z - .11) / .05); H = H0 - (7.5 - 2.0 * sm((z - .10) / .08)) * (x - cx) ** 2; lean = .10 * np.maximum(y - .030, 0) + 1.2 * np.maximum(y - .030, 0) ** 2 + .10 * np.maximum(.012 - y, 0); sl = np.interp(z, [0, .06, .12, .2], [.95, .93, .95, .98]); return smax(smax(D(x, z) + lean, (y - H) * sl, .062), -.03 - y, .002) - .0022
    yol, en, boy = o.get('saft', SAFT); shaft = S.Tube([*yol, (.1730, o['yaka'][0] + .05, -.0190)], w=en, h=boy, e=2.25, n=60); return fast.grid(S.union(S.S(foot, [.100, -.03, -.115], [.250, .125, .235]), shaft, k=.030), .003)
@functools.cache
def _agiz(): return fast.flat(shapely.Polygon([(z, t * .001) for z, t in AGIZ]), .0010, .06)
def agiz(p): return _agiz()(p[:, 2], theta(p) * .001)  # bağcık açıklığı: içinde eksi
def collar(o, p):
    """Ağız yüksekliği: önde dil dibi, yanda bilek çukuru, arkada topuk kulağı."""
    f, s, b = o['yaka']; z = p[:, 2]; side = sm(1 - np.abs(z + .018) / .058); base = np.where(z > -.018, f, b); return base * (1 - side) + s * side - (.006 * sm((p[:, 0] - .172) / .03) if o['yaka'][0] > .13 else 0)
def upper(o, g):
    L = [(fast.flat(shapely.Polygon([(z, t * .001) for z, t in P]).buffer(.002).buffer(-.002), .0015, .06), h) for P, h in o['panel']]
    def base(p):
        q = p.copy(); q[:, 1] -= spring(p[:, 2]); d = g.fn(q); t = theta(p) * .001
        for D, h in L: d = d - h * sm(-D(p[:, 2], t) / .0028)
        return d + .0042 * sm(-agiz(p) / .0022) * sm((p[:, 2] - .012) / .02)
    def fn(p):
        d = base(p); y = p[:, 1] - collar(o, p); s = np.maximum(d, -(d + .0050)); s = np.maximum(s, y); roll = np.hypot(d + .0040, (y + .0050) * .8) - .0066 + (.0050 * sm(1.6 - agiz(p) / .003) if o['yaka'][0] > .13 else 0); k = .004; h = np.maximum(k - np.abs(s - roll), 0) / k; return np.maximum(np.minimum(s, roll) - h * h * h * k / 6, .006 - p[:, 1] + spring(p[:, 2]))
    return S.S(fn, [.108, .004, -.108], [.242, o['yaka'][0] + .016, .232]), S.S(base, [.108, .0, -.108], [.242, .20, .232])
def taban_ust(o, z): return o['taban'][1] + o['kama'] * sm((.06 - z) / .12) + (.0065 * sm((z - .160) / .045) if o['burun'] else 0) + .003 * sm((-.05 - z) / .04)  # tabanın üst kenarı
def sole(o, far=False):
    """Taban: dış çizgi boyunca süpürülen basamaklı yan bant + düz alt yüz. -> yan ağ, alt ağ"""
    lo = o['taban'][0]; C = fast._ring(outline(o['tas'] + (.0020 if far else 0)).exterior.coords, .026 if far else .0085); C = C + (0 if not o['burun'] else .0010 * sm((C[:, 1:] - .15) / .04) * M.unit(C - [.172, .10])); n = len(C); d = M.unit(np.roll(C, -1, 0) - np.roll(C, 1, 0)); nn = np.stack([d[:, 1], -d[:, 0]], 1); nn *= np.sign((nn * (C - C.mean(0))).sum(1).mean())
    prof = lambda up: [(-.0052, lo), (-.0012, lo + .0004), (.0004, lo + .0024), (.0010, lo + .0072), (-.0004, lo + .0082), (-.0004, lo + .0094), (.0004, lo + .0104), (-.0004, up - .0062), (-.0014, up - .0054), (-.0004, up - .0046), (-.0008, up - .0014), (-.0024, up - .0001), (-.0110, up - .0003)] if not far else [(-.0010, lo), (.0006, lo + .003), (-.0006, up - .001), (-.0110, up)]
    V, N, T, m = [], [], [], 0
    rows = []
    for i in range(n):
        up = taban_ust(o, C[i, 1]); pts, nor, E = M._crease(np.array(prof(up)), False, 34); rows.append((pts, nor, E))
    E = rows[0][2]; q = len(rows[0][0])
    for i, (pts, nor, _) in enumerate(rows): o2 = C[i] + nn[i] * pts[:, :1]; V.append(np.stack([o2[:, 0], pts[:, 1] + spring(np.full(len(pts), C[i, 1])), o2[:, 1]], 1)); a = nn[i] * nor[:, :1]; N.append(np.stack([a[:, 0], nor[:, 1], a[:, 1]], 1))
    for i in range(n):
        j = (i + 1) % n
        for u, w in E: T += [(i * q + u, i * q + w, j * q + w), (i * q + u, j * q + w, j * q + u)]
    side = M._outward(np.vstack(V), M.unit(np.vstack(N)), np.array(T, int)); P = shapely.Polygon(C - nn * .0052).buffer(0); a, b, _, Q = fast.sheet(P, lambda u: np.stack([u[:, 0], lo + spring(u[:, 1]), u[:, 1]], 1), 1e-5, .034 if far else .014); return side, (a if a[1][:, 1].mean() < 0 else b)


def weights(R, v, high=0.0):
    """high: bilek gövdesinin bacakla dönme payı. Ayağın üstü (bağcık, bant) hep ayakla döner, yoksa bükülen bilekte bağcık deriye batar."""
    W = np.zeros((len(v), R.n)); t = sm((v[:, 2] - .082) / .052) * sm((.085 - v[:, 1]) / .03); s = high * sm((v[:, 1] - .084) / .052) * (1 - sm((v[:, 2] - .026) / .036)); W[:, R('toe', 0)] = t; W[:, R('foot', 0)] = (1 - t) * (1 - s); W[:, R('shin', 0)] = (1 - t) * s; return W
def warp(m, fn, e=2e-4):
    """Ağın fn ile bükülmüş yeri ve normali (alt biçim)."""
    v, n = np.asarray(m[0], float), m[1]; J = np.stack([(fn(v + d) - fn(v - d)) / (2 * e) for d in np.eye(3) * e], -1); return fn(v), M.unit(np.einsum('ikj,ik->ij', np.linalg.inv(J), n))
def paca(p):
    """alt 'paca': bol paçada bilek gövdesi kısalır ve daralır, kumaşın içinde kalır. Ayağın önü oynamaz."""
    e = np.maximum(p[:, 1] - .066, 0); k = 1 - .26 * sm(e / .050); q = np.stack([.1745 + (p[:, 0] - .1745) * k, np.minimum(p[:, 1], .066) + .105 * (1 - np.exp(-e / .105)), -.018 + (p[:, 2] + .018) * np.where(p[:, 2] < -.018, k, 1)], 1); return p + (q - p) * (1 - sm((p[:, 2] - .045) / .035))[:, None]
TO = np.array([.1718, 0, -.030])  # topuğun ekseni
def fincan(u): return np.interp(np.abs(u), *np.array(FINCAN).T)
def yay(p): return np.arctan2(p[:, 0] - TO[0], TO[2] - p[:, 2]) * .045  # topuğun çevresinde yay
def ortulu(c):
    """Fincanın altında kalan deri: hiç görünmez, çizilmez (uzak düzeyde delip çıkmasın)."""
    u = yay(c); return (np.abs(u) < FINCAN[-1][0] - .010) & (c[:, 1] < fincan(u) - .0065)
def uv_top(v): return np.stack([zu(v[:, 2]) * .5, .5 + theta(v) / TR / 2], 1)
def uv_sole(v): return np.stack([.5 + zu(v[:, 2]) * .5, np.clip((v[:, 0] - .105) / .14, 0, 1) * .5], 1)
def split(m, s):
    """Ağı köşe değeri s = 0 çizgisinden keser -> (s < 0 yanı, öbür yan). Üçgenler çizgide bölünür: iki rengin sınırı testere dişi olmaz."""
    v, n, t = m; g = s < 0; k = g[t].sum(1); A, B, C, L = [], [], [], []
    for q, tek in ((t[k == 1], True), (t[k == 2], False)): i = (g[q] == tek).argmax(1); r = np.arange(len(q)); A.append(q[r, i]); B.append(q[r, (i + 1) % 3]); C.append(q[r, (i + 2) % 3]); L.append(np.full(len(q), tek))
    a, b, c, tek = map(np.concatenate, (A, B, C, L)); e = np.sort(np.vstack([np.c_[a, b], np.c_[a, c]]), 1); e, j = np.unique(e, axis=0, return_inverse=True); f = (s[e[:, 0]] / (s[e[:, 0]] - s[e[:, 1]]))[:, None]; j = j.reshape(-1) + len(v); p, q = j[:len(a)], j[len(a):]
    v, n = np.vstack([v, v[e[:, 0]] * (1 - f) + v[e[:, 1]] * f]), np.vstack([n, M.unit(n[e[:, 0]] * (1 - f) + n[e[:, 1]] * f)]); uc, dort = np.c_[a, p, q], np.stack([np.c_[p, b, c], np.c_[p, c, q]], 1); out = []
    for T in (np.vstack([t[k == 3], uc[tek], dort[~tek].reshape(-1, 3)]), np.vstack([t[k == 0], uc[~tek], dort[tek].reshape(-1, 3)])): u, i = np.unique(T, return_inverse=True); out.append((v[u], n[u], i.reshape(-1, 3)))
    return out
def drape(f, pts, off):
    """Noktaları yüzeyin off üstüne oturtur."""
    p = np.array(pts, float)
    for _ in range(8): g = S.grad(f, p, 8e-4); p = p - ((f(p, 1.0) - off) / np.maximum((g * g).sum(1), .1))[:, None] * g
    return p, M.unit(S.grad(f, p, 1.5e-3))
def lace(f, a, b, off, r=.0023, n=6):
    t = np.linspace(0, 1, n)[:, None]; P = a * (1 - t) + b * t; P[:, 1] += .004; P, N = drape(f, P, off); P[0] -= N[0] * .0045; P[-1] -= N[-1] * .0045; return M.sweep(P, 1, section=[(r * np.cos(q) * 1.35, r * np.sin(q) * .62) for q in np.arange(6) / 6 * 2 * np.pi], up=np.cross(P[1] - P[0], N[0]))


def bant(base):
    """Bilek bandı: iç yandan dışa saran cırtlı kayış (31 x 7 köşe). -> ağ, uv"""
    cx = lambda z: np.interp(z, Z, CX)
    th = np.radians(np.linspace(-84, 78, 31)); vv = np.array([-1.0, -1, -.5, 0, .5, 1, 1]); hw = np.interp(np.linspace(0, 1, 31), [0, .82, .93, 1], [.0165, .0165, .0150, .0095]); zc = .064 - .010 * np.sin(th) + .010 * np.cos(th); TT, VV = np.meshgrid(th, vv, indexing='ij'); zz = zc[:, None] + hw[:, None] * VV; o0 = np.stack([cx(zz), np.full(zz.shape, AX), zz], -1).reshape(-1, 3); d = np.stack([np.sin(TT), np.cos(TT), 0 * TT], -1).reshape(-1, 3); q = o0 + d * .15
    for _ in range(70): q -= d * np.clip(base(q, 1.0), -.004, .02)[:, None] * .75
    r = ((q - o0) * d).sum(1).reshape(31, 7); u = np.stack([np.sin(th), np.cos(th)], 1)  # gergin bant: kesitin dış bükey zarfı, bağcık açıklığına çökmez; kenarı deriye iner
    for j in range(1, 6): zarf = shapely.MultiPoint(np.vstack([u * r[:, j:j + 1], [[-.02, -.03], [.02, -.03]]])).convex_hull; r[:, j] = [shapely.LineString([(0, 0), a * .3]).intersection(zarf).length for a in u]
    q = o0 + d * r.reshape(-1, 1); N = M.unit(S.grad(base, q, 4e-3)); lift_ = np.tile([.0004, .0056, .0060, .0060, .0060, .0056, .0004], 31); lift_[-7:] = .0004; q = q + N * lift_[:, None]; mm, nn = 31, 7; N = N.reshape(mm, nn, 3); side = M.unit(np.gradient(q.reshape(mm, nn, 3), axis=1)); N[:, 0] = N[:, 0] * .3 - side[:, 0]; N[:, -1] = N[:, -1] * .3 + side[:, -1]; I = np.arange(mm * nn).reshape(mm, nn); T = np.concatenate([np.stack([I[:-1, :-1], I[1:, :-1], I[1:, 1:]], -1).reshape(-1, 3), np.stack([I[:-1, :-1], I[1:, 1:], I[:-1, 1:]], -1).reshape(-1, 3)]); Nn = M.unit(N.reshape(-1, 3)); g_ = np.cross(q[T[:, 1]] - q[T[:, 0]], q[T[:, 2]] - q[T[:, 0]]); bad = (g_ * Nn[T].mean(1)).sum(1) < 0; T[bad] = T[bad][:, ::-1]; return (q, Nn, T), np.stack([.52 + .46 * np.repeat(np.linspace(0, 1, mm), nn), .62 + .30 * np.tile((vv + 1) / 2, mm)], 1)
def shoe(H, name):
    o = MODEL[name]; R = H.rig; g = last(o); f, base = upper(o, g); high = .92 if o['yaka'][0] > .13 else 0.0; p = SPart(name, R); p.opt = {'scale': [3.0, 3.0, 2.0, 2.1] if high else [3.2, 2.9, 1.9, 1.95], 'floor': .12, 'floors': {'lace': 1}, 'alone': True}; add = lambda m, mat, keep=0, uv=None: p.both(m, mat, keep, w=weights(R, m[0], high), uv=uv, alt={'paca': warp(m, paca)} if high else None)
    m = M.solid(f, .0017); ic, deri = split(m, base(m[0], 1.0) + .0044); ic = split(ic, collar(o, ic[0]) - .030 - ic[0][:, 1])[0]  # iç yüzün yalnız ağza yakın 3 cm'si (astar) çizilir
    deri = split(deri, deri[0][:, 1] - spring(deri[0][:, 2]) - taban_ust(o, deri[0][:, 2]) + .005)[1]  # tabanın ardında kalan deri çizilmez: uzak düzeyde tabanı delmez
    n = deri[1].copy(); t = 1 - sm((deri[0][:, 1] - spring(deri[0][:, 2]) - taban_ust(o, deri[0][:, 2]) - .003) / .018); n[:, 1] += t * (np.maximum(n[:, 1], .06) - n[:, 1]); deri = (deri[0], M.unit(n), deri[2])  # kesik kenarda deri tabanın altına dönmez: aşağı bakan normal uzak düzeyde yanı karartır
    if name == 'dh': k = ~ortulu(deri[0][deri[2]].mean(1)); u, i = np.unique(deri[2][k], return_inverse=True); deri = (deri[0][u], deri[1][u], i.reshape(-1, 3))
    acik = split(deri, np.maximum(agiz(deri[0]) + (.0060 if high else .0035), deri[0][:, 2] - .110))[1]  # dilin altında kalan deri çizilmez; 3. düzeyde dil yok, deri tam (konumu 1 µm kayık: kullanılmayan eş köşe sadeleştirmeyi kilitler)
    pay = .0030 * sm((collar(o, deri[0]) - deri[0][:, 1] - .001) / .007) * (1 - sm((deri[0][:, 2] - .045) / .03)) * (sm((deri[0][:, 1] - fincan(yay(deri[0])) - .002) / .012) if high else 1); deri = (deri[0] + deri[1] * pay[:, None], *deri[1:])  # 3. düzeyde bilek çevresi biraz bol: çorap seyrek deriyi delmez
    if high: kayis, kuv = bant(base); pay_ = .0045 * (1 - sm((cKDTree(kayis[0].reshape(31, 7, 3)[:, 2:5].reshape(-1, 3)).query(deri[0])[0] - .007) / .005)); deri = (deri[0] - deri[1] * pay_[:, None], *deri[1:])  # bandın altı içeride: seyrek deri bandı delmez
    for k, e, q in ((3, 0, acik), (5, 1e-6, deri)): add((q[0] + e, *q[1:]), 'leather', k, uv_top(q[0])); add((ic[0] + e, *ic[1:]), 'liner', k, uv_top(ic[0]))
    for far, kp in ((False, 1), (True, 4)): side, alt = sole(o, far); dis, orta_ = split(side, side[0][:, 1] - spring(side[0][:, 2]) - o['taban'][0] - (.0070 if far else .0088)); add(orta_, 'sole', kp); add(dis, 'soleB', kp, uv_sole(dis[0])); add(alt, 'soleB', kp, uv_sole(alt[0]))
    # dil: açıklığın altından çıkıp ağzın üstüne taşar
    cx = lambda z: np.interp(z, Z, CX); yf = o['yaka'][0]; zt = np.linspace(.138, .038 if not high else .032, 12); P = np.stack([cx(zt), np.interp(zt, Z, TOP) + spring(zt) + .02, zt], 1); P, N = drape(base, P, .0006); P -= N * (.0062 * sm((zt - .116) / .016))[:, None]; tip = P[-1] + M.unit(P[-1] - P[-2])[None] * np.array([[.006], [.012], [.0175 if not high else .030]]); P = np.vstack([P, tip]); w = np.r_[np.linspace(.016, .0240, 12), .0250, .0245, .0200]
    poly = shapely.Polygon(np.r_[np.c_[w, np.arange(15)], np.c_[-w, np.arange(15)][::-1]]).buffer(.0); from scipy.interpolate import CubicSpline as CS; cs = CS(np.arange(15), P); Tn = M.unit(np.gradient(P, axis=0)); Nt = M.unit(np.cross(Tn, [1.0, 0, 0])); Nt *= np.sign(Nt[:, 1:2] + Nt[:, 2:3]); cn = CS(np.arange(15), Nt); bend = lambda q: cs(np.clip(q[:, 1] * 14, 0, 14)) + (q[:, 1:2] * 14 - np.clip(q[:, 1:2] * 14, 0, 14)) * (P[-1] - P[-2]) + np.stack([q[:, 0], 0 * q[:, 0], 0 * q[:, 0]], 1) - M.unit(cn(np.clip(q[:, 1] * 14, 0, 14))) * (13.0 * q[:, :1] ** 2 + 110.0 * (1 - sm((q[:, 1:2] * 14 - (10.4 if high else 8)) / (2.6 if high else 4))) * np.maximum(np.abs(q[:, :1]) - .015, 0) ** 2); pl = shapely.affinity.scale(poly, 1, 1 / 14, origin=(0, 0)); pl2 = pl
    lift = lambda q: bend(np.stack([q[:, 0], q[:, 1] / .115], 1)); a, b, rim, Q = fast.sheet(shapely.affinity.scale(pl2, 1, .115, origin=(0, 0)), lift, .0068, .0062, wrap=4)
    ust = cKDTree(a[0]); b, rim = [(m[0], np.where((m[0][:, 1] < collar(o, m[0]) - .004)[:, None], a[1][ust.query(m[0])[1]], m[1]), *m[2:]) for m in (b, rim)]  # ağzın altında dilin altı ve kenarı üst yüz gibi ışık alır: uzak düzeyde deriden taşan kenar kara durmaz
    q = fast.thin(M.join(a, b, rim), .0006); add(q, 'leatherB', 3, uv_top(q[0]))  # tek ağ: ayrı ayrı sadeleşen yüz ve kenar arasında yarık kalır
    # bağcıklar: çapraz sıralar, düğüm, iki ilmek
    n = o['sira']; zs = np.linspace(.1190, .046 if not high else .0960, n); e = [lambda z, s=s: np.array([cx(z) + s * (.0155 + .0045 * sm((.115 - z) / .06)), np.interp(z, Z, TOP) + spring(z) + .012, z]) for s in (-1, 1)]; off = .0030
    for i in range(n):
        A, C = e[0](zs[i]), e[1](zs[i]); add(lace(base, A, C, off + .0030), 'lace', 1) if i == 0 else None
        if i + 1 < n: add(lace(base, e[0](zs[i]), e[1](zs[i + 1]), off + .0034), 'lace', 1); add(lace(base, e[1](zs[i]), e[0](zs[i + 1]), off + .0052), 'lace', 1)
    def serit(a, b, off, hw=.0028):
        """Oyun düzeyinin bağcığı: üç kesitli yassı şerit (4 üçgen); bağcıksız ayakkabı arkadan ve yandan terlik gibi durur."""
        t = np.array([[0], [.5], [1.]]); P, N = drape(base, a * (1 - t) + b * t + [0, .004, 0], off); P[0] -= N[0] * .0030; P[-1] -= N[-1] * .0030; y = M.unit(np.cross(N, P[-1] - P[0])); v = np.concatenate([P - y * hw, P + y * hw]); T = np.array([(0, 1, 4), (0, 4, 3), (1, 2, 5), (1, 5, 4)]); g = np.cross(v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]]); return v, np.vstack([N, N]), np.where(((g * N[1]).sum(1) < 0)[:, None], T[:, ::-1], T)
    for i in range(n): [add(serit(e[0](zs[i]), e[1](zs[j]), off + .0030 + .0012 * k), 'lace', 7) for k, j in ((0, i), *(((1, i + 1),) if i + 1 < n else ()))]
    for i in range(n):
        for s in (0, 1): q, N = drape(base, e[s](zs[i])[None], .0004); add(M.ring(q[0] - N[0] * .001, q[0] + N[0] * .0013, .0036, .0019, 9, .0005), 'metal' if name != 'bez' else 'lace', 2)
    if name == 'dh': add(kayis, 'strap', 0, kuv)
    return p


def topuk(H):
    """Botun topuğunu saran yuvarlak kenarlı fincan ve yakanın arkasındaki çekme şeridi. Ayrı parça: her düzeyin kendi seyrek ızgarası var, sadeleştirici kenarı bozmaz; uzak düzeyde altındaki deri delip çıkmasın diye daha kabarıktır."""
    from scipy.interpolate import CubicSpline; from scipy.ndimage import gaussian_filter, map_coordinates
    o = MODEL['dh']; R = H.rig; f, base = upper(o, last(o)); p = SPart('dh.topuk', R); p.opt = {'scale': [.05, .05, .05, .05], 'floor': .30, 'alone': True}; add = lambda m, keep: p.both(m, 'plateB', keep, w=weights(R, m[0], .92), alt={'paca': warp(m, paca)})
    A, Y = np.linspace(-2.2, 2.2, 67), np.linspace(.008, .150, 48); yon = lambda a: np.stack([np.sin(a), 0 * a, -np.cos(a)], 1); aa, yy = (q.ravel() for q in np.meshgrid(A, Y)); r = np.full(len(aa), .13)
    for _ in range(60): r -= np.clip(base(TO + yy[:, None] * [0, 1, 0] + yon(aa) * r[:, None], 1.0), -.004, .02) * .75
    G = r.reshape(48, 67); G = np.maximum(G, gaussian_filter(G, [2.5, 2.5], mode='nearest'))  # topuğun yarıçap haritası
    P = lambda a, y, off: TO + np.asarray(y)[:, None] * [0, 1, 0] + yon(a) * (map_coordinates(G, [(y - Y[0]) / (Y[1] - Y[0]), (a - A[0]) / (A[1] - A[0])], order=1, mode='nearest') + off)[:, None]
    for keep, n, prof in ((2, 22, ((1, -.0010), (1, .0016), (.97, .0033), (.5, .0040), (0, .0036))), (6, 15, ((1, -.0010), (.985, .0030), (.5, .0044), (0, .0036))), (7, 11, ((1, -.0010), (.96, .0040), (.5, .0048), (0, .0038))), (5, 8, ((1, -.0010), (.94, .0052), (0, .0062)))):
        u = np.r_[-1, np.linspace(-.975, .975, n - 1), 1] * FINCAN[-1][0]; dip = np.r_[0, np.ones(n - 1), 0]; K = np.array([P(u / .045, .0150 + (fincan(u) - .0150) * k, np.where(dip, off, -.0010)) for k, off in prof]); m, q = K.shape[:2]; I = np.arange(m * q).reshape(m, q); T = np.concatenate([np.stack([I[:-1, :-1], I[1:, 1:], I[:-1, 1:]], -1).reshape(-1, 3), np.stack([I[:-1, :-1], I[1:, :-1], I[1:, 1:]], -1).reshape(-1, 3)]); v = K.reshape(-1, 3); N = B.normals(v, T); c = v - TO; c[:, 1] = 0; add((v, N, T) if (N * c).sum() > 0 else (v, -N, T[:, ::-1]), keep)
    b = P(np.zeros(2), np.array([.116, .130]), .0014); y1, x1, z1 = o['yaka'][2], b[1, 0], b[1, 2]; L = np.vstack([b, [[x1, y1 + .002, z1 - .0012], [x1, y1 + .0095, z1 + .0030], [x1, y1 + .0030, z1 + .0085], [x1, y1 - .012, z1 + .0080]]]); u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]; yol = CubicSpline(u, L)
    add(M.sweep(yol(np.linspace(0, u[-1], 10)), 1, section=[(-.0066, 0), (-.0054, -.0010), (.0054, -.0010), (.0066, 0), (.0054, .0010), (-.0054, .0010)], up=np.array([1.0, 0, 0])), 1)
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
    """Çorap: ayakkabının içinden baldıra; bacağın kendi yüzeyinden 2,5 mm dışarıda. Lastikli üst bant ayrı halka (renk sınırı keskin). alt 'bot': bilekli ayakkabının içinde kalan altı incelir, deriyi delmez."""
    R = H.rig; F = H.F; leg = H.W[:, [R('shin', 0), R('foot', 0), R('toe', 0)]].sum(1) > .5; from trimesh import Trimesh; from trimesh.ray.ray_pyembree import RayMeshIntersector as RI
    I = RI(Trimesh(H.V, B.tri(F[leg[F].all(1)]), process=False), scale_to_box=False); th = np.linspace(0, 2 * np.pi, 29)[:-1]; p = SPart('corapk' if kisa else 'corap', R); p.opt = {'scale': [1.6, 1.6, 1.2, 1.0], 'floor': .3, 'alone': True}
    def tube(ys, out, mat):
        G, UV = [], []
        for y in ys:
            c = np.array([np.interp(y, [.07, .25], [.172, .168]), y, np.interp(y, [.07, .25], [-.022, -.026])]); d = np.stack([np.cos(th), 0 * th, np.sin(th)], 1); loc, ir, _ = I.intersects_location(c + d * .12, -d, multiple_hits=False); r = np.full(len(th), .035); r[ir] = np.linalg.norm(loc - c, axis=1); r = np.minimum(r, .062); r = np.maximum(r, (r + np.roll(r, 1) + np.roll(r, -1)) / 3); G.append(c + d * (r + out(y))[:, None]); UV.append(np.stack([th * .045, np.full(len(th), y)], 1))
        G = np.array(G); m, n = G.shape[:2]; I2 = np.arange(m * n).reshape(m, n); J = np.roll(I2, -1, 1); T = np.concatenate([np.stack([I2[:-1], J[:-1], J[1:]], -1).reshape(-1, 3), np.stack([I2[:-1], J[1:], I2[1:]], -1).reshape(-1, 3)]); V = G.reshape(-1, 3); q = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); o = V[T].mean(1) - [.170, 0, -.024]; o[:, 1] = 0; bad = (q * o).sum(1) < -1e-12; T[bad] = T[bad][:, ::-1]; N = B.normals(V, T); w = near_w(H, V, 5); c = np.array([.1745, 0, -.018]) + V * [0, 1, 0]; p.both((V, N, T), mat, w=w, uv=np.array(UV).reshape(-1, 2), alt={'bot': (c + (V - c) * (1 - .28 * sm((.124 - V[:, 1:2]) / .018)), N)})
    if kisa: tube(np.linspace(.070, .142, 7), lambda y: .0024, 'knit'); return p
    tube(np.linspace(.070, .218, 14), lambda y: .0032, 'knit'); tube(np.array([.2165, .2180, .224, .232, .240, .2425, .2432]), lambda y: np.interp(y, [.2165, .218, .2425, .2432], [.0026, .0048, .0048, .0010]), 'knitB'); return p


def META(P): return {'z': ZR, 't': TR, 'panel': {k: [[[round(float(z), 4), t] for z, t in q] for q, _ in o['panel']] for k, o in MODEL.items()}, 'agiz': AGIZ, 'taban': [.105, .14]}
PARTS = {**{k: (lambda H, k=k: shoe(H, k)) for k in MODEL}, 'dh.topuk': topuk, **{k + '.bag': (lambda H, k=k: bag(H, k)) for k in MODEL if MODEL[k]['yaka'][0] <= .13}, 'corap': corap, 'corapk': lambda H: corap(H, True)}
VIEWS = {'dis': ((.62, .22, .30), (.17, .06, .06), 26, ('foot', 0)), 'on': ((.30, .35, .55), (.17, .05, .07), 26, ('foot', 0)), 'arka': ((.30, .25, -.55), (.17, .07, .04), 26, ('foot', 0))}
SKIN = False
LOOK = {'leather': ('#2a2d33', .7, 0, 0), 'leatherB': ('#3a3e45', .8, 0, 0), 'liner': ('#1a1b1e', .95, 0, 0), 'sole': ('#b98a55', .75, 0, 0), 'soleB': ('#a07445', .8, 0, 0), 'lace': ('#e6e1d6', .85, 0, 0), 'metal': ('#b8bcc0', .3, 1, 0), 'strap': ('#d9532c', .8, 0, 0), 'knit': ('#e8e4da', .9, 0, 0), 'knitB': ('#d9532c', .9, 0, 0)}
