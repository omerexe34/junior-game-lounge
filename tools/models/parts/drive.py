"""Aktarma: krank takımları, aynadişliler, zincir kılavuzları, rubleler, arka aktarıcılar, pedallar.
Krank ve kılavuz orta göbeğe, ruble ve aktarıcı arka dingile, pedal krankın dış yüzüne göredir. Aktarma sağda, yani -x'te."""
import math
import sys
import functools
import numpy as np
import shapely
from shapely import affinity as AF
from jf import sdf as S, mesh as M, frame as F, bake

PITCH, ROLLER = 0.0127, 0.00401  # zincir baklası, makara yuvası yarıçapı
toothR = lambda T: PITCH / (2 * math.sin(math.pi / T))
UX = np.array([1., 0, 0])
RIGHT = np.diag([-1., 1, -1])  # sol kolu sağ kola çevirir: y ekseni etrafında yarım tur


# ---------------------------------------------------------------- ayrıntı düzeyleri
def level_code(a, b):
    """Yalnız a..b düzeylerinde görünen ağın `keep` kodu (bake.KEEP); tabloda yoksa sona eklenir."""
    for k, v in bake.KEEP.items():
        if v == (a, b): return k
    k = len(bake.KEEP); bake.KEEP[k] = (a, b); return k


CODE = [level_code(q, q) for q in range(4)]
# Küçük frezeli parçada pişiricinin varsayılan sadeleştirmesi parlak yüzeyi dalgalandırıyor (normal ağırlığı düşük). Bu yüzden her ağ burada,
# düzey başına (konum hatası m, normal ağırlığı m, yumuşak sayılan açı, tek köşede birleşen normallerin açısı) ile inceltilir; `opt` ölçeği pişiricinin ikinci geçişini etkisiz bırakır.
FINE = [(.00010, .0025, 9, 4.5), (.00033, .0030, 11, 12), (.0010, .0034, 26, 30), (.0025, .0036, 38, 40)]


def harden(v, n, t, deg=9.0, err=1e-4, big=.0011, same=4.5):
    """Sadeleşen ağda geniş düz yüzlerin köşesi pah normalini taşıyor ve yüz dalgalı parlıyor. Geniş yüz kendi normaline döner
    (aynı düzlemdeki komşularıyla ortalanır), dar pah yüzü komşu geniş yüzün normaline bağlanır: kenar keskin, yüzey düz görünür.
    same: bir köşede aralarındaki açı bundan (derece) küçük olan normaller tek köşe sayılır; paketin boyunu üçgen değil köşe sayısı belirliyor."""
    P = v[t]; c = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); A = np.linalg.norm(c, axis=1); N = c / np.maximum(A, 1e-18)[:, None]; d = P - np.roll(P, 1, 1); wide = A / np.maximum(np.linalg.norm(d, axis=2).max(1), 1e-12) > big
    # Düz yüz mü, eğri yüz mü? Köşe normalleri gerçekten eğrilikten sapsaydı kenarın kirişi yüzeyden |dp . dn| / 8 kadar ayrılırdı; bu, izin verilen
    # hatadan büyükse sapma pahtan geliyordur. Ortalaması yüz normalinden kayan köşe takımı da pah işaretidir.
    q = n[t]; flat = (np.abs((d * (q - np.roll(q, 1, 1))).sum(2)).max(1) / 8 > 1.15 * err) | ((M.unit(q.sum(1)) * N).sum(1) < math.cos(math.radians(min(3.0, deg / 3)))); lim = np.cos(np.radians(np.where(flat, min(2.0, deg / 4), deg)))
    dev = (q * N[:, None]).sum(2) < lim[:, None]; near = [[] for _ in v]
    for f in np.where(wide)[0]:
        for i in t[f]: near[i].append(f)
    mean = lambda i, f: M.unit(sum(N[h] * A[h] for h in near[i] if N[h] @ N[f] > .95)); out, idx, seen, tol = [], np.empty_like(t), {}, math.cos(math.radians(same))
    for f in range(len(t)):
        for j in range(3):
            i = t[f, j]; q = n[i]
            if wide[f]:
                if dev[f, j]: q = mean(i, f)
            elif near[i]:
                g = max(near[i], key=lambda h: N[h] @ n[i])
                if .6 < N[g] @ n[i] < lim[g]: q = mean(i, g)
            if q @ N[f] < .15 and A[f] > 0: q = N[f]  # yüzüne sırt dönmüş normal: ince kara çizgi bırakır
            have = seen.setdefault(int(i), []); k = next((h for h in have if out[h][1] @ q > tol), None)
            if k is None: k = len(out); have.append(k); out.append((i, q))
            idx[f, j] = k
    return v[[i for i, _ in out]], np.array([q for _, q in out]), idx


def thin(mesh, err, nw, deg=9.0, same=4.5):
    """Verilen hata ve normal ağırlığıyla sadeleştirir, normalleri düzeltir. Önce sarımı normallere uydurur: S.to_mesh üçgenleri içe dönük sarıyor."""
    v, n, t = M._outward(np.asarray(mesh[0], float), M.unit(mesh[1]), np.asarray(mesh[2])); z = np.zeros(len(v)); v, n, _, _, t = bake.weld_verts(v, n, z, z, t)
    solid_ = lambda q: q[np.linalg.norm(np.cross(v[q[:, 1]] - v[q[:, 0]], v[q[:, 2]] - v[q[:, 0]]), axis=1) > 2e-12]  # pahsız levhanın sıfır alanlı yüzleri
    r = solid_(bake.simplify(v, n, solid_(t), err, nw))
    if len(r) == 0: return v[:0], n[:0], r
    u, i = np.unique(r, return_inverse=True); return harden(v[u], n[u], i.reshape(-1, 3), deg, err, same=same)


class Kit(M.Part):
    """Düzeylerini kendi kuran parça. put(ağ, malzeme, '01', far=...): ağ hangi düzeylerde görünür; far: 2 ve 3. düzeyde yerine geçen sade ağ.
    k: 0-1. düzeylerin hata çarpanı, far: 2 ve 3. düzeyinki; put'a verilen k hepsini ezer."""
    def __init__(self, name='', k=1.0, far=(1.0, 1.0)): super().__init__(name); self.k, self.opt = (k, k, *far), {'scale': .005}
    def put(self, mesh, mat, lv='0123', far=None, k=None, R=None, at=(0, 0, 0)):
        for c in lv:
            q = int(c); m = far if far is not None and q > 1 else mesh; e, *a = FINE[q]; m = thin(m, e * (k or self.k[q]), *a)
            if len(m[2]): self.add(M.rot(m, np.eye(3) if R is None else R, at), mat, CODE[q])
        return self

    def fix(self, mesh, mat, *levels, R=None):
        """Zaten seyrek örülmüş ağı yalnız bu düzeylere, sadeleştirmeden ekler."""
        for q in levels: self.add(M.rot(mesh, np.eye(3) if R is None else R), mat, CODE[q])
        return self


# ---------------------------------------------------------------- düzlem (y, z) çizimleri; açılar +z'den +y'ye, derece
def P2(r, deg, o=(0, 0)): a = math.radians(deg); return (o[0] + r * math.sin(a), o[1] + r * math.cos(a))
def disc(y, z, r, n=16): return shapely.Point(y, z).buffer(r, quad_segs=n)
def swing(g, deg, o=(0, 0)): """Çizimi +z'den +y'ye doğru döndürür."""; return AF.rotate(g, -deg, origin=o)
def round_(g, r, r2=None): """Dış köşeleri r, iç köşeleri r2 ile yuvarlar."""; r2 = r if r2 is None else r2; return g.buffer(-r, quad_segs=6).buffer(r + r2, quad_segs=6).buffer(-r2, quad_segs=6)
def sector(r0, r1, a0, a1, n=14, lean=0.0):
    """Halka dilimi; lean: dış kenarın iç kenara göre kayması (derece)."""
    a = np.linspace(a0, a1, n); s = np.linspace(0, 1, 7)[1:-1]; side = lambda b, q: [P2(r0 + (r1 - r0) * t, b + lean * t) for t in q]
    return shapely.Polygon([P2(r0, x) for x in a] + side(a1, s) + [P2(r1, x + lean) for x in a[::-1]] + side(a0, s[::-1])).buffer(0)


NUDGE = 1.2e-5  # ara noktanın kaydırması (m): tam doğru üstünde kalan köşeyi pişirici gereksiz sayıp siler


def dotted(g, step):
    """Uzun düz kenarlara ara nokta koyar: köşe gölgesi, komşu parçanın altında kalan köşeden öteye taşmasın."""
    C = np.array(shapely.segmentize(g, step).exterior.coords)[:-1]; a = np.roll(C, 1, 0); d = M.unit(np.roll(C, -1, 0) - a); n = np.stack([d[:, 1], -d[:, 0]], 1)
    return shapely.Polygon(C + n * (NUDGE * (np.abs(((C - a) * n).sum(1)) < 1e-7))[:, None])


def star(r, n, d):
    """Çevresinde n çentik olan daire (bilezik, ayar kapağı); d: çentiğin yarı genişliği ve derinliği."""
    a, w = math.degrees(d / r), 360 / n; return shapely.Polygon([P2(q, w * k + t) for k in range(n) for q, t in ((r, -a), (r - d * .8, -a * .55), (r - d * .8, a * .55), (r, a), (r, w / 2))])


# ---------------------------------------------------------------- dişler
def tooth(T, h, tip, c=.0005, n=5):
    """+z'ye bakan dişin çevresi, sol makara yatağının dibinden sağınkine. Yan yüz makara dairesine teğettir."""
    R, a = toothR(T), math.pi / T; C = np.array([R * math.sin(a), R * math.cos(a)]); d = np.array([tip / 2, R + h - c]) - C
    b = math.atan2(d[1], d[0]) + math.acos(ROLLER / np.hypot(*d)); e = 1.5 * math.pi - a; q = np.linspace(b, e, n)
    H = np.vstack([[(tip / 2 - c, R + h), (tip / 2, R + h - c)], C + ROLLER * np.stack([np.cos(q), np.sin(q)], 1)]); return np.vstack([H[::-1] * [-1, 1], H])


def gear(T, h=.0031, tips=(.0026,), c=.0005, n=5, low=()):
    """Dişlinin bütün çevresi (çokgen). tips: ardışık dişlerin uç genişliği; dar-geniş dişlide (geniş, dar). low: vites kapısı için kısa bırakılan dişler."""
    out = []
    for k in range(T):
        q = tooth(T, h - (.0013 if k in low else 0), tips[k % len(tips)] * (1.5 if k in low else 1), c, n)[:-1]; a = 2 * math.pi * k / T; out.append(np.stack([q[:, 0] * math.cos(a) + q[:, 1] * math.sin(a), q[:, 1] * math.cos(a) - q[:, 0] * math.sin(a)], 1))
    return shapely.Polygon(np.vstack(out))


def narrow_wide(T, inner, h=.0034, tips=(.0034, .0021), c=.0005, n=4):
    """Dar-geniş dişler: çift sıradakiler dış baklayı dolduran kalın, tekler ince. inner: göbek-kol çizimi (kalın levhaya katılır).
    -> kalın levha çizimi, ince dişler. İnce dişin çevresinde kalın levha basamakla iner: iç bakla levhaları oraya oturur."""
    R, st = toothR(T), 360 / T; w = tooth(T, h, tips[0], c, n); rot = lambda q, d: q @ np.array([[math.cos(math.radians(d)), -math.sin(math.radians(d))], [math.sin(math.radians(d)), math.cos(math.radians(d))]]); out = []
    for k in range(0, T, 2): out += [rot(w, st * k), np.array([P2(R - .0044, st * (k + .53)), P2(R - .0049, st * (k + .62)), P2(R - .0049, st * (k + 1)), P2(R - .0049, st * (k + 1.38)), P2(R - .0044, st * (k + 1.47))])]
    G = gear(T, h, tips, c, n); thick = shapely.Polygon(np.vstack(out)).union(inner)
    thin = [G.intersection(shapely.Polygon([P2(R - .0062, st * (k - .5)), P2(R - .0040, st * (k - .60)), P2(R + .02, st * (k - .60)), P2(R + .02, st * (k + .60)), P2(R - .0040, st * (k + .60)), P2(R - .0062, st * (k + .5))])) for k in range(1, T, 2)]
    return thick, thin


def faces(mesh, keep):
    """Yalnız koşulu sağlayan üçgenler: keep(köşeler (n, 3, 3), yüz normali (n, 3)) -> bool. Başka parçanın içinde kalan yüzleri atmak için."""
    v, n, t = mesh; P = v[t]; return v, n, t[keep(P, M.unit(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])))]
def outside(mesh, r): """x ekseni çevresinde r'den içeride kalan üçgenleri atar."""; return faces(mesh, lambda P, N: (np.hypot(P[:, :, 1], P[:, :, 2]) > r).any(1))
def caps(mesh): """Yalnız x'e bakan yüzler (cep tabanı)."""; return faces(mesh, lambda P, N: np.abs(N[:, 0]) > .5)


def sheet(g, x0, x1, b0=0.0, b1=0.0, back=True, split=None):
    """Levha; M.plate'in az köşeli kardeşi. Çevre noktası başına yüzde ve duvarda birer köşe vardır; pah bu ikisini bağlayan şerittir, normal yüzden
    duvara döndüğü için kenar yuvarlatılmış gibi parlar. x0, b0: dış yüz (-x) ve pahı; x1, b1: iç yüz ve pahı. back=False: iç yüz görünmez, örülmez.
    split: yüzleri bu yarıçapta ikiye bölen çember: krank göbeğinin altındaki koyu köşe gölgesi uzun üçgenlerle dişlere kadar taşmasın."""
    import mapbox_earcut as ec
    V, N, T, at = [], [], [], 0
    for q in getattr(g, 'geoms', [g]):
        q = shapely.geometry.polygon.orient(q, 1.0); loops = []
        for c in (q.exterior, *q.interiors):
            C = np.array(c.coords)[:-1]; C = C[np.linalg.norm(C - np.roll(C, 1, 0), axis=1) > 5e-6]
            d = M.unit(np.roll(C, -1, 0) - C); n1 = np.stack([d[:, 1], -d[:, 0]], 1); n0 = np.roll(n1, 1, 0)
            loops.append((C, M.unit(n0 + n1), (n0 + n1) / np.maximum(1 + (n0 * n1).sum(1), .5)[:, None]))
        ends = np.cumsum([len(c[0]) for c in loops]).astype(np.uint32); m = int(ends[-1]); C, W, I = (np.vstack([c[k] for c in loops]) for k in range(3))
        wall = np.column_stack([np.zeros(m), W]); face = np.tile([1., 0, 0], (m, 1)); step = np.concatenate([np.r_[a + 1:b, a] for a, b in zip([0, *ends[:-1]], ends)]); i = np.arange(m)
        rows = [(x0, C - I * b0, -face), (x0 + b0, C, wall), (x1 - b1, C, wall)] + ([(x1, C - I * b1, face)] if back else [])
        for x, P, Q in rows: V.append(np.column_stack([np.full(m, x), P])); N.append(Q)
        for r in ([0] if b0 else []) + [1] + ([2] if b1 and back else []): u, w = at + r * m + i, at + r * m + step; T += [np.stack([u, w, w + m], 1), np.stack([u, w + m, u + m], 1)]
        span = [np.arange(a, b) for a, b in zip([0, *ends[:-1]], ends)]; at0, at = at, at + len(rows) * m
        for r in [0] + ([3] if back else []):
            x, P, Q = rows[r]; sets = [span]; ids = at0 + r * m + i
            if split:
                S_ = np.array([P2(split, 15 * k) for k in range(24)]); V.append(np.column_stack([np.full(24, x + Q[0, 0] * NUDGE), S_])); N.append(Q[:24] * 0 + Q[0]); ids = np.concatenate([ids, at + np.arange(24)]); P = np.vstack([P, S_]); at += 24
                c = m + np.arange(24); inner = [q for q in span[1:] if np.hypot(*P[q].T).max() < split]; sets = [[span[0], *[q for q in span[1:] if np.hypot(*P[q].T).max() >= split], c], [c, *inner]]
            for w in sets: q = np.concatenate(w); T.append(ids[q[ec.triangulate_float64(P[q].astype(np.float64), np.cumsum([len(k) for k in w]).astype(np.uint32)).reshape(-1, 3).astype(np.int64)]])
    return M._outward(np.vstack(V), np.vstack(N), np.vstack(T))


def taper(mesh, T, tip=.52):
    """Aynadişlinin dişi ucuna doğru incelir (zincire yanaşma payı): uç köşeler orta düzleme çekilir, yüz normali dışa yatar."""
    v, n, t = mesh; r = np.hypot(v[:, 1], v[:, 2]); k = r > toothR(T) + .0018; v, n = v.copy(), n.copy(); v[k, 0] *= tip
    f = k & (np.abs(n[:, 0]) > .5); n[f, 1:] = v[f, 1:] / r[f, None] * .24; return v, M.unit(n), t


def zigzag(T, up=.0024, down=.0030):
    """Uzak düzey için dişli çevresi: diş başına iki nokta."""
    R = toothR(T); return shapely.Polygon([P2(R + (up if k % 2 == 0 else -down), 180 / T * k) for k in range(2 * T)])


# ---------------------------------------------------------------- katı yardımcıları
class Flat:
    """(y, z) çiziminin ızgaraya alınmış işaretli uzaklığı: nokta başına maliyeti çizimin inceliğinden bağımsızdır."""
    def __init__(self, g, step=.0003, pad=.014):
        shapely.prepare(g); a, b, c, d = g.bounds; self.b, self.s, self.o = g.bounds, step, np.array([a - pad, b - pad]); self.n = np.array([(c - a + 2 * pad) / step, (d - b + 2 * pad) / step]).astype(int) + 2
        U, V = np.meshgrid(*[self.o[i] + np.arange(self.n[i]) * step for i in (0, 1)], indexing='ij'); q = shapely.points(U.ravel(), V.ravel()); e = shapely.distance(g.boundary, q); self.g = np.where(shapely.contains(g, q), -e, e).reshape(self.n)

    def __call__(self, y, z):
        a, b = (y - self.o[0]) / self.s, (z - self.o[1]) / self.s; ca, cb = np.clip(a, 0, self.n[0] - 1.001), np.clip(b, 0, self.n[1] - 1.001); i, j = ca.astype(int), cb.astype(int); p, q, g = ca - i, cb - j, self.g
        return (g[i, j] * (1 - q) + g[i, j + 1] * q) * (1 - p) + (g[i + 1, j] * (1 - q) + g[i + 1, j + 1] * q) * p + np.hypot(a - ca, b - cb) * self.s


def smax(a, b, k): return -S.smin(-a, -b, k)
def fun(v): """Sayı ya da [(z, değer)] -> z'nin yumuşak işlevi."""; return (lambda z: v) if np.isscalar(v) else F.lerp_z(v)


def forged(outline, xi, xo, bo=(.0035, 40), bi=(.002, 45), k=.0012, spine=None):
    """Dövme/frezelenmiş gövde: (y, z) çevresi, iç (xi) ve dış (xo) yüz eğrileri z'ye göre. bo, bi: dış ve iç kenar pahı (genişlik, açı).
    spine: (çizim, açı): dış yüz yalnız bu sırtta düzdür, sırttan kenara doğru açı kadar düşer."""
    A = Flat(outline); I, O = fun(xi), fun(xo); wo, wi = fun(bo[0]), fun(bi[0]); sc = lambda d: (math.sin(math.radians(d)), math.cos(math.radians(d))); (so, co), (si, ci) = sc(bo[1]), sc(bi[1]); y0, z0, y1, z1 = outline.bounds; Z = np.linspace(z0, z1, 60)
    if spine: B = Flat(spine[0], pad=.03); ss, cs = sc(spine[1])
    def fn(p):
        a = A(p[:, 1], p[:, 2]); z = p[:, 2]; u = p[:, 0] - O(z); v = I(z) - p[:, 0]; d = smax(a, u, k)
        if spine: e = u * cs + B(p[:, 1], z) * ss; d = smax(d, e, k * .5); u = np.maximum(u, u + B(p[:, 1], z) * ss / cs)
        d = smax(d, u * co + (a + wo(z)) * so, k); return smax(smax(d, v, k), v * ci + (a + wi(z)) * si, k)
    return S.S(fn, [np.min(I(Z)) - .001, y0, z0], [np.max(O(Z)) + .001, y1, z1])


def pocket(outline, xo, depth, draft=12, k=.0012, out=.02):
    """Dış yüzden içeri frezelenen cep takımı: tabanı xo(z) - depth, duvarı draft derece eğik."""
    A = Flat(outline); O = fun(xo); dp = fun(depth); s, c = math.sin(math.radians(draft)), math.cos(math.radians(draft)); y0, z0, y1, z1 = outline.bounds; Z = np.linspace(z0, z1, 40); lo = np.min(O(Z) - dp(Z))
    def fn(p): z = p[:, 2]; t = p[:, 0] - O(z); return smax(A(p[:, 1], z) * c - t * s, -(t + dp(z)), k)
    return S.S(fn, [lo, y0 - out * s, z0 - out * s], [np.max(O(Z)) + out, y1 + out * s, z1 + out * s])


def band(H, z0=None, z1=None, n=120):
    """z boyunca yarı yüksekliği H: [(z, h)] olan simetrik şerit."""
    h = F.lerp_z(H); z = np.linspace(H[0][0] if z0 is None else z0, H[-1][0] if z1 is None else z1, n); return shapely.Polygon(np.vstack([np.stack([h(z), z], 1), np.stack([-h(z), z], 1)[::-1]]))
def fillet(g, r): """Yalnız iç köşeleri yuvarlar."""; return g.buffer(r, quad_segs=16).buffer(-r, quad_segs=16)


# ---------------------------------------------------------------- aynadişliler
def sprocket(name, T, windows, pockets=(), bore=.0205, t=.00195, tn=.00100, cut=.0011, nw=True, coarse=None, hub=.0272):
    """Aynadişli levhası. windows: boşaltmalar, pockets: iki yüzden frezelenen cepler (derinliği t - cut). coarse: uzak düzeylerin boşaltmaları. hub: göbek gölgesinin bittiği yarıçap.
    Dar-geniş basamak yalnız vitrinde; 1. düzey tek levha, 2. düzey zikzak çevre, 3. düzey dişsiz."""
    p = Kit(name); R = toothR(T); cut_out = lambda g, gaps: g.difference(shapely.unary_union(gaps)); far = coarse or windows
    W = [*[q.simplify(.00012) for q in windows], disc(0, 0, bore, 11)]; web = cut_out(disc(0, 0, R - .0052, 28), W); tips = (.0034, .0021) if nw else (.0028,)
    pockets = [q.simplify(.0001) for q in pockets]; thick, thin_ = narrow_wide(T, web, tips=tips, n=4) if nw else (gear(T, .0034, tips, .0005, 4), [])
    p.fix(taper(sheet(cut_out(thick, [*W, *pockets]), -t, t, .0004, split=hub), T), 'ring', 0)
    for q in thin_: p.fix(outside(taper(sheet(q, -tn, tn), T, .62), R - .0050), 'ring', 0)
    for q in pockets: p.fix(caps(sheet(q, -cut, cut)), 'ring', 0)
    p.fix(taper(sheet(cut_out(gear(T, .0034, tips, 0, 2), [*[w.simplify(.0003) for w in windows], disc(0, 0, bore, 5)]), -t, t, split=hub), T), 'ring', 1); p.fix(sheet(cut_out(zigzag(T), [w.simplify(.0016) for w in far]), -t * .85, t * .85, split=hub), 'ring', 2)
    p.fix(sheet(cut_out(shapely.Polygon([P2(R + .001, 20 * k) for k in range(18)]), [w.simplify(.004) for w in far]), -t * .85, t * .85), 'ring', 3); return p


def lockring(p, x0=.0018, x1=.0043, r=.0246, bore=.0204):
    """Doğrudan bağlantının iç taraftan sıkılan kilit bileziği (12 çentik)."""
    g = shapely.Polygon([P2(r - d, 30 * k + e) for k in range(12) for e, d in ((-11, 0), (-5, 0), (-4, .0016), (4, .0016), (5, 0), (11, 0))], [disc(0, 0, bore, 6).exterior.coords])
    p.fix(sheet(g, x0, x1, b1=.0004), 'ano', 0); p.put(M.lathe([(r - .0004, x0), (r - .0004, x1), (bore, x1)], (0, 0, 0), (1, 0, 0), 16), 'ano', '1'); return p


def spokes(n, r0, r1, half, lean=0.0, rad=.0035, turn=0.0):
    """n kollu dişlinin boşaltmaları; half: kolun yarı kalınlığı (m), lean: kolların eğimi (derece)."""
    a0, a1 = math.degrees(half / r0), math.degrees(half / r1); w = 360 / n; out = []
    for k in range(n):
        t = np.linspace(0, 1, 7); L = [P2(r0 + (r1 - r0) * q, turn + w * k + a0 + (a1 - a0) * q + lean * q) for q in t]; Rr = [P2(r0 + (r1 - r0) * q, turn + w * (k + 1) - a0 - (a1 - a0) * q + lean * q) for q in t[::-1]]
        top = [P2(r1, turn + w * k + a1 + lean + (w - 2 * a1) * q) for q in np.linspace(0, 1, 9)[1:-1]]; bot = [P2(r0, turn + w * (k + 1) - a0 - (w - 2 * a0) * q) for q in np.linspace(0, 1, 6)[1:-1]]; out.append(round_(shapely.Polygon(L + top + Rr + bot).buffer(0), rad).simplify(.00009))
    return out


def ring_34():
    """DH aynadişlisi: kilit bilezikli doğrudan bağlantı; altı eğik kol, kolların içi iki yüzden boşaltılmış."""
    T, n, lean = 34, 6, 14; R = toothR(T); w = spokes(n, .0300, R - .0125, .0052, lean); pk = [swing(round_(sector(.0330, R - .0170, -3.3, 3.3, lean=lean * .62), .0014), 60 * k + 1.6) for k in range(n)]
    return lockring(sprocket('ring_34', T, w, pk))


def ring_dolu():
    """Kapalı DH aynası: gövdesi delinmemiş, yalnız cepli dişli; önünde zinciri örten, krankla dönen darbe halkası. Halkanın iç yüzü zincirin yanağından 0,9 mm açıktadır."""
    T = 34; R = toothR(T); n = 8; hole = [swing(round_(sector(.0315, .0370, -9, 9), .0022).simplify(.0001), 45 * k + 8) for k in range(n)]; pk = [swing(round_(sector(.0405, R - .0125, -17, 17), .0030), 45 * k + 8) for k in range(n)]
    p = lockring(sprocket('ring_dolu', T, hole, pk)); ro, ri = .0762, .0525; x0, x1 = -.0084, -.0046; ring_ = disc(0, 0, ro, 20).difference(disc(0, 0, ri, 14))
    ribs = [swing(sector(.0575, .0690, -3.4, 3.4, 2), 10 * k + 1.5) for k in range(36)]; lugs = [P2(.0550, 90 * k + 45) for k in range(4)]; g = round_(shapely.unary_union([ring_, *[disc(*q, .0068) for q in lugs]]), .0020).simplify(.00006)
    p.fix(sheet(g.difference(shapely.unary_union(ribs)), x0, x1, .0008), 'ring', 0); p.fix(sheet(ring_.simplify(.0003), x0 + .0012, x1), 'ring', 0)
    p.fix(sheet(g.simplify(.0004).difference(shapely.unary_union([swing(sector(.0575, .0690, -5, 5, 2), 20 * k + 3) for k in range(18)])), x0, x1), 'ring', 1); p.fix(sheet(ring_.simplify(.0006), x0 + .0012, x1), 'ring', 1)
    p.fix(sheet(ring_.simplify(.0016), x0, x1), 'ring', 2); p.fix(sheet(disc(0, 0, ro, 5), x0, x1), 'ring', 3)
    for y, z in lugs: p.put(M.bolt(np.array([x0, y, z]), -UX, .0040, h=.0008, hexr=.0021, kind='flat', seg=16), 'steel', '01'); p.put(M.rod((x1, y, z), (-.0012, y, z), .0042, seg=9), 'ring', '01')
    return p


def ring_32():
    """Enduro/trail aynadişlisi: doğrudan bağlantı; dört çatal kol arasında iki büyük, bir küçük boşaltma."""
    T = 32; R = toothR(T); w = [swing(round_(sector(.0290, R - .0115, -14, 14, lean=-9), .0032).simplify(.00009), 60 * k + 30) for k in range(6)]; small = [swing(round_(sector(.0440, R - .0118, -5.4, 5.4, lean=-4), .0024).simplify(.00009), 60 * k + 1.0) for k in range(6)]
    pk = [swing(round_(sector(.0268, .0395, -4.6, 4.6, lean=-3), .0013), 60 * k + 4) for k in range(6)]
    return lockring(sprocket('ring_32', T, w + small, pk, coarse=[q.simplify(.0022) for q in w], hub=.0256))


def bolt_drive(p, x=.0026):
    """Sokak/dirt dişlisi: kromoly kolun altındaki kulağa bağlanan sürücü cıvatası (iç yüzde başı görünür) ve mil burcu."""
    hub = lambda c, m: turn([(.0112, .0034), (.0112, -.0046), (.0168 - c, -.0046), *([(.0168, -.0046 + c)] if c else []), *([(.0168, .0034 - c)] if c else [(.0168, -.0046), (.0168, .0034)]), (.0168 - c, .0034), (.0112, .0034)], m)
    p.fix(hub(.0006, 32), 'ring', 0); p.fix(hub(0, 18), 'ring', 1); p.fix(hub(0, 9), 'ring', 2, 3); p.put(M.bolt((x, 0, -.0285), (1, 0, 0), .0066, h=.0034, kind='dome', seg=20), 'steel', '01'); p.fix(M.lathe([(.0084, -.0004), (.0084, .0006), (.0050, .0006)], (x, 0, -.0285), UX, 22), 'steel', 0); return p


PAD = disc(0, -.0285, .0096, 10)  # sürücü cıvatasının oturduğu dolu yer
def ring_30():
    """Slopestyle dişlisi: beş kalkan pencere, kol uçlarında ikişer delik; sürücü cıvatalı."""
    T = 30; R = toothR(T); w = [round_(sector(.0225, R - .0112, 72 * k - 25, 72 * k + 25), .0072).simplify(.00009).difference(PAD) for k in range(5)]; h = [disc(*P2(.0425, 36 + 72 * k + e), .0032, 5) for k in range(5) for e in (-5.6, 5.6)]
    return bolt_drive(sprocket('ring_30', T, w + h, bore=.0118, t=.0020, coarse=[q.simplify(.0025) for q in w], hub=.0195))


def ring_28():
    """Dirt jump dişlisi: dört kollu haç, kol ucunda delikler; sürücü cıvatalı."""
    T = 28; R = toothR(T); w = [q.difference(PAD) for q in spokes(4, .0215, R - .0110, .0082, 0, .0050)]; h = [disc(*P2(.0430, 90 * k), .0034, 6) for k in range(4)]
    return bolt_drive(sprocket('ring_28', T, w + h, bore=.0118, t=.0020, coarse=[q.simplify(.0025) for q in w], hub=.0195))


def ring_25():
    """Sokak dişlisi: tek sayı diş dar-geniş olamaz; kalın 1/8" dişler, altı oval pencere."""
    T = 25; R = toothR(T); w = [round_(sector(.0225, R - .0108, 60 * k + 11, 60 * k + 49), .0046).simplify(.00009).difference(PAD) for k in range(6)]
    return bolt_drive(sprocket('ring_25', T, w, bore=.0118, t=.0015, nw=False, hub=.0195), .0018)


# ---------------------------------------------------------------- rubleler
def saw(T, up=.0027, down=.0036, w=.0013):
    """Orta düzey için diş başına üç noktalı çevre: düz uç, sivri dip."""
    R = toothR(T); st = 360 / T; d = math.degrees(w / R); return shapely.Polygon([q for k in range(T) for q in (P2(R + up, st * k - d), P2(R + up, st * k + d), P2(R - down, st * (k + .5)))])


def yildiz(n, r0, r1, dip, x, nx=-1):
    """Uzak düzeyin dişli yüzü: çevresi n kaba dişli düz halka (r0 0 ise dolu yelpaze); yandan bakınca torna gibi değil dişli gibi durur."""
    a = np.arange(2 * n) * math.pi / n; r = np.where(np.arange(2 * n) % 2 == 0, r1, r1 - dip); q = lambda r_, b: np.stack([np.full(len(b), x), r_ * np.sin(b), r_ * np.cos(b)], 1); j = np.arange(2 * n); k = (j + 1) % (2 * n)
    if r0: v = np.vstack([q(r, a), q(np.full(n, r0), a[1::2])]); i = np.arange(n); m = 2 * n + i; l = np.roll(m, 1); t = np.vstack([np.stack([2 * i, 2 * i + 1, m], 1), np.stack([2 * i, m, l], 1), np.stack([(2 * i + 2) % (2 * n), m, 2 * i + 1], 1)])
    else: v = np.vstack([q(r, a), [[x, 0, 0]]]); t = np.stack([j, k, np.full(2 * n, 2 * n)], 1)
    return M._outward(v, np.tile([float(nx), 0, 0], (len(v), 1)), t)


def turn(prof, seg, crease=28):
    """x ekseninde torna; prof: [(r, x)], yüzey ilerleme yönünün sağına bakar: x artarken dışa, r artarken -x'e."""
    return M.lathe(prof, (0, 0, 0), (1, 0, 0), seg, crease)


def cassette(name, cogs, gear_, gap, t=.0018, big='cassette', wins=None, spacer='cassette', bore=.0174, tip=.0021, end=.0140, shift=0.0, gates=True, pins=None):
    """Ruble. i. dişli x = -(i - gear_) * gap'te (src/models/bike-spec.js cogX). wins: i -> boşaltmalar. Dişli levhası bir küçük dişlinin altına kadar iner,
    aradaki göbek duvarı kubbeyi kapatır. pins: (adet, yarıçap, açı): en büyük dişli açık taşıyıcıdır, komşusuna duvarla değil perçinlerle bağlanır.
    Uzakta büyük dişli zikzak, ötekiler düz halka."""
    p = Kit(name); up_ = .0022; n = len(cogs); R = [toothR(T) for T in cogs]; X = [-(i - gear_) * gap for i in range(n)]; X[-1] += shift; wins = wins or {}
    for i, T in enumerate(cogs):
        x0, x1 = X[i] - t / 2, X[i] + t / 2; mat = big if i < (2 if n > 8 else 1) else 'cassette'; low = {round(T / 4 * k + e) % T for k in range(4) for e in (0, 1)} if gates and 13 < T else (); inner = bore if i == 0 and wins.get(0) else R[i + 1] - .0074 if i + 1 < n else end
        back = i == 0 or (i == 1 and 0 in wins); g = gear(T, .0030, (tip,), 0, 3 if i < 2 or n < 8 else 2, low).difference(shapely.unary_union([disc(0, 0, inner, 5 if T > 24 else 4), *wins.get(i, [])])); p.fix(sheet(g, x0, x1, .0003 if i == 0 else 0, back=back), mat, 0)
        g = (saw(T) if i < 2 or n < 8 else zigzag(T)).difference(shapely.unary_union([disc(0, 0, inner, 2), *[w.simplify(.0013) for w in (wins.get(i, []) if i == 0 else [])]])); p.fix(sheet(g, x0, x1, back=back), mat, 1)
        if i == 0: p.fix(sheet(zigzag(T).difference(shapely.unary_union([w.simplify(.003) for w in wins.get(0, [])] or [disc(0, 0, inner, 2)])), x0, x1), mat, 2); p.put(turn([(R[0], x1), (bore, x1)], 11), mat, '3', k=.2)
        ring = lambda m, a=0.: turn([(max(inner - a, .010), x0), (R[i], x0), (R[i], x1)], m)
        if i: p.fix(yildiz(16 if i < 3 else 13 if i < 6 else 9, max(inner, .010), R[i] + up_, .0056 if i < 6 else .0044, x0), mat, 2)
        if i % 2 == 0 or i == n - 1 or n < 8: p.put(ring(11 if i == 0 else 9, .010 if n > 8 else 0.), mat, '3', k=.2)
        if i == 0 and pins:
            for lv, m in ((0, 9), (1, 5)): p.fix(M.join(*[M.rod((X[1] + t / 2, *P2(pins[1], 360 / pins[0] * k + pins[2])), (x0, *P2(pins[1], 360 / pins[0] * k + pins[2])), .0028, seg=m, caps=False) for k in range(pins[0])]), 'steel', lv)
        elif i + 1 < n:
            for lv, m in (('0', 26 if T > 24 else 18), ('1', 12)): p.put(turn([(R[i + 1] - .0068, X[i + 1] + t / 2), (R[i + 1] - .0068, x0)], m), spacer, lv, k=.4)
    tips = np.array(R) + tip; p.opt['shade'] = functools.partial(steps, np.array(X), tips, np.append(tips[1:], end + .002)); return p, X


def steps(X, tips, foot, v, n, dark=.14):
    """Dişlinin yanı, önündeki küçük dişlinin tepesine (foot) doğru koyulaşır: basamaklar yandan bakınca birbirine karışmaz."""
    i = np.argmin(np.abs(v[:, :1] - X), 1); q = np.clip((np.hypot(v[:, 1], v[:, 2]) - foot[i]) / (tips[i] - foot[i]), 0, 1); return np.where(np.abs(n[:, 0]) > .5, dark + (1 - dark) * q * q * (3 - 2 * q), 1)


def lock(p, x, r=.0164, bore=.0126, w=.0018, mat='ano'):
    """Ruble bileziği: iç çevresinde anahtar dişleri olan halka; x: iç yüzü."""
    g = disc(0, 0, r, 7).difference(shapely.Polygon([P2(bore + (.0011 if k % 4 in (0, 3) else 0), 9 * (k + .5)) for k in range(40)])); p.fix(sheet(g, x - w, x, .0004), mat, 0); p.put(turn([(bore, x), (bore, x - w), (r, x - w), (r, x)], 14), mat, '1'); return p


def arms(n, r0, r1, half, lean, rad=.0030):
    """Taşıyıcı kollar arasındaki boşluklar."""
    return [q.simplify(.0002) for q in spokes(n, r0, r1, half, lean, rad)]


def cass_12():
    """12'li geniş aralık ruble, 10-52: en büyük dişli siyah alüminyum taşıyıcı, ötekiler tek parça işlenmiş kubbe."""
    R = [toothR(T) for T in (52, 42, 36)]; w = {0: arms(9, .0370, R[0] - .0118, .0042, 22)}
    p, X = cassette('cass_12', [52, 42, 36, 32, 28, 24, 21, 18, 16, 14, 12, 10], 6, .0037, .0016, 'ano', w, end=.0140, shift=.0008, pins=(9, .0790, 16.4)); x = X[-1] - .0008
    for lv, m in (('0', 22), ('1', 11)):
        p.fix(turn([(R[2] - .0060, X[1] + .0006), (.0400, X[1] - .0030), (.0240, X[1] - .0060), (.0174, X[1] - .0060)], m), 'cassette', int(lv)); p.put(turn([(.0212, X[0] + .0006), (.0204, X[0] + .0024), (.0196, X[0] + .0030), (.0174, X[0] + .0030)], m), 'ano', lv, k=.5)  # kubbenin içi, dişli göbek
        p.fix(turn([(.0122, x + .0070), (.0122, x + .0009), (.0126, x + .0005), (.0142, x + .0005)], m), 'steel', int(lv))
    return p


def cass_dh7():
    """DH rublesi, 11-25, yedi vites: tek parça çelik kubbe, kısa; en büyük dişli siyah, kolları iç yandan görünür."""
    R = [toothR(T) for T in (25, 22, 19)]; w = {0: arms(6, .0240, R[0] - .0098, .0040, 16, .0024)}
    p, X = cassette('cass_dh7', [25, 22, 19, 17, 15, 13, 11], 2, .0044, .0019, 'ano', w, end=.0142, tip=.0022, pins=(6, .0382, 13.5)); x = X[-1] - .00095
    for lv, m in (('0', 24), ('1', 14)): p.fix(turn([(R[2] - .0060, X[1] + .0007), (.0240, X[1] - .0006), (.0174, X[1] - .0020)], m), 'cassette', int(lv)); p.put(turn([(.0216, X[0] + .0008), (.0208, X[0] + .0026), (.0174, X[0] + .0026)], m), 'ano', lv, k=.5)
    return lock(p, x, .0168, .0128)


def cass_9():
    """Başlangıç rublesi, 11-34: preslenmiş çelik dişliler, aralarında siyah plastik ara halkalar, en büyük dişlide yuvarlak delikler ve perçinler."""
    cogs = [34, 30, 26, 23, 20, 17, 15, 13, 11]; R = [toothR(T) for T in cogs]; hole = lambda r, m, q, e=0: [disc(*P2(r, 360 / m * k + e), q, 4) for k in range(m)]
    w = {0: hole(.0475, 8, .0078) + hole(.0305, 8, .0048, 22.5)}; p, X = cassette('cass_9', cogs, 5, .0044, .0018, 'cassette', w, 'plastic', end=.0142, tip=.0023)
    p.put(M.join(*[M.lathe([(0, .0008), (.0016, .0007), (.0020, 0)][::-1], (X[0] + .0009, *P2(.0385, 120 * k + 30)), (1, 0, 0), 8) for k in range(3)]), 'steel', '0')
    for lv, m in (('0', 24), ('1', 14)): p.fix(turn([(R[2] - .0060, X[1] + .0006), (.0300, X[1] - .0004), (.0174, X[1] - .0010)], m), 'cassette', int(lv)); p.put(turn([(.0206, X[0] + .0009), (.0206, X[0] + .0022), (.0174, X[0] + .0022)], m), 'steel', lv, k=.5)
    return lock(p, X[-1] - .0009, .0166, .0128, mat='steel')


def single(name, T, r, t=.0024, wins=()):
    """Tek dişli göbek takımı: pahlı kalın dişli, iki yanında ara halkalar, dışta bilezik. r: ara halka yarıçapı (zincirin iç levhasının altında)."""
    p = Kit(name); R = toothR(T); G = gear(T, .0033, (.0026,), .0005, 4).difference(shapely.unary_union([disc(0, 0, .0166, 8), *wins])); p.fix(sheet(G, -t / 2, t / 2, .0003, .0003), 'cassette', 0); p.fix(sheet(gear(T, .0033, (.0026,), 0, 2).difference(disc(0, 0, .0166, 4)), -t / 2, t / 2), 'cassette', 1)
    p.fix(sheet(zigzag(T).difference(disc(0, 0, .0166, 2)), -t / 2, t / 2), 'cassette', 2); p.put(turn([(.0150, -t / 2), (R + .001, -t / 2), (R + .001, t / 2), (.0150, t / 2)], 11), 'cassette', '3', k=.3)
    stack = [(.0014, .0062), (.0062, .0124), (.0124, .0218)] if T > 11 else [(.0014, .0090), (.0090, .0218)]; h = t / 2
    for a, b in stack + [(-.0052, -.0014), (-.0090, -.0052)]: p.fix(turn([(r - .0014, a + .0001), (r - .0004, a + .0001), (r, a + .0005), (r, b - .0005), (r - .0004, b - .0001), (r - .0014, b - .0001)], 24, 50), 'ano', 0)
    for lv, m in (('1', 16), ('2', 10), ('3', 7)): p.put(turn([(r, h), (r, .0216), (.0150, .0216)], m), 'ano', lv, k=.3); p.put(turn([(.0118, -.0122), (r - .0010, -.0122), (r, -.0110), (r, -h)], m), 'ano', lv, k=.3)
    g = disc(0, 0, r - .0004, 7).difference(shapely.Polygon([P2(.0142 + (.0013 if k % 4 in (0, 3) else 0), 11.25 * (k + .5)) for k in range(32)])); p.fix(sheet(g, -.0122, -.0092, .0005), 'alloy', 0); p.put(turn([(.0117, -.0106), (.0156, -.0106)], 20), 'dark', '0'); return p


def cog_14(): """Slopestyle tek dişli, 14 diş."""; return single('cog_14', 14, .0205)
def cog_13(): """Dirt jump tek dişli, 13 diş."""; return single('cog_13', 13, .0199)
def cog_11(): """Sokak tek dişli, 11 diş: sürücüyle tek parça gibi durur, ara halkalar incedir."""; return single('cog_11', 11, .0181)


FACE = {'crank_dh': .0885, 'crank_dolu': .0885, 'crank_trail': .0865, 'crank_dj': .0860, 'crank_basic': .0865}  # kolun pedala bakan dış yüzü (x); JS pedalı buraya koyar


def contour(g, n, turn=.62):
    """y'ye göre simetrik çizimin dış çevresini n noktayla (çift) örnekler; turn: noktaların dönüşe (kalanı boya) göre dağıtılan payı. Yarısı örneklenip aynalanır:
    i. ile n-1-i. nokta tam karşılıklıdır (`lid` basamaklı örgüyü buna göre kurar). -> noktalar, dışa bakan normaller."""
    y0, z0, y1, z1 = g.bounds; h = g.intersection(shapely.box(y0 - 1, z0 - 1, 0, z1 + 1)).simplify(4e-6); C = np.array(shapely.geometry.polygon.orient(h, 1.).exterior.coords)[:-1]; k = int(np.argmax(C[:, 1] - 1e3 * (C[:, 0] < -1e-9))); C = np.roll(C, -k, 0)
    e = int(np.argmin(C[:, 1] + 1e3 * (C[:, 0] < -1e-9))); C = C[:e + 1]; E = np.diff(C, axis=0); L = np.linalg.norm(E, axis=1); d = np.stack([E[:, 1], -E[:, 0]], 1) / L[:, None]; N = M.unit(np.vstack([[0, 1], d[:-1] + d[1:], [0, -1]]))  # +z ucundan -z ucuna sol yarı
    A = np.arccos(np.clip((N[1:] * N[:-1]).sum(1), -1, 1)); c = np.concatenate([[0], np.cumsum(L / L.sum() * (1 - turn) + A / A.sum() * turn)]); u = (np.arange(n // 2) + .5) / (n // 2) * c[-1]; f = lambda q: np.stack([np.interp(u, c, q[:, i]) for i in (0, 1)], 1); P, Q = f(C), M.unit(f(N))
    return np.vstack([P, P[::-1] * [-1, 1]]), np.vstack([Q, Q[::-1] * [-1, 1]])


class Rim:
    """Kapalı çevre boyunca halka halka örülen yüzey: kol gövdesi, cep, yatak. Her halka kendi normalini taşır; dar pah şeridi iki yüzün normalini
    birbirine bağladığı için kenar az köşeyle düzgün ve kesintisiz parlar (küp yürütme + sadeleştirmenin kırık parıltısı olmaz)."""
    def __init__(self, g, n, turn=.62): self.C, self.N = contour(g, n, turn); self.V, self.Q, self.T = [], [], []

    def ring(self, d, x, nx, nr, drop=0., join=True):
        """d: çevreden dışa kayma (içeri eksi), x: yükseklik (sayı ya da z'nin işlevi), drop: ondan çıkarılan; (nx, nr): normalin x ve çevre payı. -> halkanın (y, z) noktaları."""
        n = len(self.C); P = self.C + self.N * np.broadcast_to(d, n)[:, None]; z = P[:, 1]; f = x if callable(x) else (lambda q: np.full(len(q), float(x))); k = (f(z + 5e-4) - f(z - 5e-4)) / 1e-3
        self.V.append(np.column_stack([f(z) - drop, P])); self.Q.append(np.column_stack([np.broadcast_to(nx, n), self.N[:, 0] * nr, self.N[:, 1] * nr - nx * k])); b = (len(self.V) - 1) * n; i = np.arange(n); j = (i + 1) % n
        if join and b: self.T += [np.stack([b - n + i, b - n + j, b + j], 1), np.stack([b - n + i, b + j, b + i], 1)]
        return P

    def mesh(self): return M._outward(np.vstack(self.V), M.unit(np.vstack(self.Q)), np.vstack(self.T))


def lid(rings, x, nx):
    """Halkaların arasını kapatan yüz: ilki dış çevre (y'ye göre simetrik), ötekiler delik. x: z'nin işlevi ya da sayı. Deliksiz aralıkta karşılıklı noktalar basamak gibi bağlanır:
    yüz yalnız z boyunca eğri olduğundan uzun çapraz üçgen onu kırardı. Delikli aralıklar olağan üçgenlenir."""
    import mapbox_earcut as ec
    O = rings[0]; n = len(O); m = n // 2; f = x if callable(x) else (lambda q: np.full(len(q), float(x))); P = np.vstack(rings); start = np.cumsum([0] + [len(r) for r in rings]); T, zone, used = [], [], set()
    def close(z):
        """z: ardışık basamaklar; içlerine düşen deliklerle birlikte üçgenlenir."""
        idx = [*range(z[0], z[-1] + 2), *range(n - 2 - z[-1], n - z[0])]; lo, hi = O[z[-1] + 1, 1], O[z[0], 1]; hs = [k for k in range(1, len(rings)) if k not in used and lo < rings[k][:, 1].mean() < hi]; used.update(hs); g = [np.array(idx)] + [np.arange(start[k], start[k + 1]) for k in hs]
        t = ec.triangulate_float64(np.vstack([P[q] for q in g]), np.cumsum([len(q) for q in g]).astype(np.uint32)).reshape(-1, 3).astype(int); T.append(np.concatenate(g)[t])
    for i in range(m - 1):
        lo, hi = sorted((O[i, 1], O[i + 1, 1]))
        if any(r[:, 1].max() > lo - 1e-5 and r[:, 1].min() < hi + 1e-5 for r in rings[1:]): zone.append(i); continue
        if zone: close(zone); zone = []
        T.append(np.array([(i, i + 1, n - 2 - i), (i, n - 2 - i, n - 1 - i)]))
    if zone: close(zone)
    k = (f(P[:, 1] + 5e-4) - f(P[:, 1] - 5e-4)) / 1e-3; return M._outward(np.column_stack([f(P[:, 1]), P]), M.unit(np.column_stack([np.full(len(P), nx), np.zeros(len(P)), -nx * k])), np.vstack(T))


SIDES = (56, 34, 18, 10)  # düzey başına kol çevresindeki nokta sayısı
def arm_loft(q, g, xi, xo, bo, bi, crown=None, open_=(), under=(), pock=None):
    """Krank kolu gövdesi. g: (y, z) çevresi; xi, xo: iç ve dış yüz; bo, bi: dış ve iç kenar pahı. crown: (sırtın kenardan uzaklığı, eğim): dış yüz sırttan kenara doğru düşer (dövme kol).
    open_: dış yüzdeki yuvarlak yuvalar [(z, r, taban x)]; tabanı None olan yerde göbek yükselir, under: iç yüzde açık bırakılan daireler [(z, r)], pock: (çevre, derinlik, duvar eğimi)."""
    e = .0003; c = math.sqrt(.5); r = Rim(g, SIDES[q]); z = r.C[:, 1]; near = q < 2; out = []; top = 0.
    if crown and q < 3:
        w = crown[0](z); t = math.tan(math.radians(crown[1])); nf = math.cos(math.radians(crown[1])), math.sin(math.radians(crown[1])); s = .0005 if q == 0 else 0.
        rim_ = r.ring(-w - s, xo, 1, 0); q == 0 and r.ring(-w + s, xo, *nf, drop=s * t); top = (w - bo) * t; r.ring(-bo, xo, *nf, drop=top)
        if q == 0: r.ring(-bo * .30, xo, .62, .78, drop=top + bo * .28)
    elif q == 0: rim_ = r.ring(-bo - e, xo, 1, 0); r.ring(-bo + e, xo, c, c, drop=e); r.ring(-e, xo, c, c, drop=bo - e)
    else: rim_ = r.ring(-bo, xo, 1, 0)
    r.ring(0, xo, 0, 1, drop=top + bo + (e if q == 0 and not crown else 0)); r.ring(0, xi, 0, 1, drop=-bi - (e if q == 0 else 0))
    if q == 0: r.ring(-e, xi, -c, c, drop=-bi + e); r.ring(-bi + e, xi, -c, c, drop=-e); low = r.ring(-bi - e, xi, -1, 0)
    else: low = r.ring(-bi, xi, -1, 0)
    out.append(r.mesh()); up, down = [rim_], [low]; m = (30, 16)[q] if near else 0; k = e if q == 0 else 0  # vitrinde yuva ağzı da kırık kenarlı
    if near:
        for z0, rad, base in open_:
            h = Rim(disc(0, z0, rad, 24), m)
            if base is None: up.append(h.ring(.0007, xo, 1, 0)); h.ring(0, xo, 0, 1, drop=-.0007)
            else: up.append(h.ring(k, xo, 1, 0)); h.ring(0, xo, 0, -1, drop=k, join=q == 0); h.ring(0, base, 0, -1)
            out.append(h.mesh())
        for z0, rad in under: down.append(Rim(disc(0, z0, rad, 24), m).ring(0, xi, -1, 0))
        if pock:
            g_, dep, a = pock; h = Rim(g_, (44, 22)[q], .72); D = fun(dep)(h.C[:, 1]); s, c_ = math.sin(math.radians(a)), math.cos(math.radians(a)); f = .0009 if q == 0 and np.max(D) > .002 else e; up.append(h.ring(k, xo, 1, 0)); h.ring(0, xo, s, -c_, drop=k, join=q == 0)
            wall = np.maximum(D - f, e * 1.5); h.ring(-wall * s / c_, xo, s, -c_, drop=wall); fl = lambda q_: xo(q_) - fun(dep)(q_); low_ = h.ring(-wall * s / c_ - f * .8, fl, 1, 0, join=q == 0); out += [h.mesh(), lid([low_], fl, 1)]
    return M.join(*out, lid(up, xo, 1), lid(down, xi, -1))


def slit(path, w=.0009, lift=.00012):
    """Kelepçe yarığı: y = 0 düzleminde (x, z) yolu boyunca yüzeye yatan koyu şerit; yarığın dibi zaten görünmez. path yüzeyin dışı solda kalacak yönde verilir."""
    P = np.array(path, float); d = M.unit(P[1:] - P[:-1]); n = np.stack([-d[:, 1], d[:, 0]], 1); V, N, T = [], [], []
    for i in range(len(P) - 1):
        for q in (P[i], P[i + 1]):
            for y in (-w, w): V.append([q[0] + n[i, 0] * lift, y, q[1] + n[i, 1] * lift]); N.append([n[i, 0], 0, n[i, 1]])
        T += [(4 * i, 4 * i + 1, 4 * i + 3), (4 * i, 4 * i + 3, 4 * i + 2)]
    return M._outward(np.array(V), np.array(N), np.array(T))


def eye_end(put, L, x0, xi, face, ro, ri, seg=(28, 13)):
    """Pedal ucu: iki yüzden taşan göbek ve içindeki çelik diş yatağı; uzakta tek göbek. x0: göbeğin iç yüzü, xi: kolun iç yüzü."""
    a = np.array([0, 0, L]); c = .0005
    for lv, m in zip('01', seg):
        k = c if lv == '0' else 0; put(M.lathe([(ro, xi), (ro, face - k), *([(ro - k, face)] if k else []), (ri, face)], a, UX, m), 'crank', lv); put(M.lathe([(ri, x0), (ro, x0), (ro, xi + .0004)], a, UX, m), 'crank', lv)
        put(M.lathe([(ri, face + .0001), (.0073, face + .0001), (.0073, x0 - .0001), (ri, x0 - .0001)], a, UX, m), 'steel', lv)
    for lv, m in (('2', 8), ('3', 6)): put(M.rod(a + UX * x0, a + UX * (face + .0002), ri, seg=m, chamfer=0), 'steel', lv)


def screw(put, q, axis, r, h, hexr, kind, seg):
    """Alyan cıvata: vitrinde yuvalı, 1. düzeyde düz baş ve koyu yuva."""
    q, d = np.asarray(q, float), np.asarray(axis, float); put(M.bolt(q, axis, r, h=h, hexr=hexr, kind=kind, seg=seg), 'steel', '0'); put(M.lathe([(r, 0), (r, h), (hexr, h)], q, d, max(seg // 2, 6)), 'steel', '1'); put(M.lathe([(hexr, h - .0001), (0, h - .0001)], q, d, 6), 'dark', '1')


def pinch(put, xs, y, z, r=.0043, h=.0032):
    """Kelepçe cıvataları: kulağın üst yüzünde havşa halkası içinde silindir başlı alyan."""
    for x in xs:
        q = np.array([x, y, z]); put(M.lathe([(r + .0014, -.0006), (r + .0014, .0006), (r + .0009, .0010), (r + .0002, .0010), (r + .0002, -.0002)], q, (0, 1, 0), 20), 'crank', '0'); put(M.bolt(q - [0, .0006, 0], (0, 1, 0), r, h=h, kind='cap', seg=18), 'steel', '0'); put(M.rod(q - [0, .0006, 0], q + [0, h - .0006, 0], r, seg=9, chamfer=0), 'steel', '1')


def crank_dolu():
    """Geniş kollu DH krankı, 165 mm: kol boyunca 44 mm yüksek, ucuna 25 mm kala incelir; tek uzun sırt, cep yok."""
    return crank_dh('crank_dolu', [(0, .0250), (.012, .0248), (.030, .0236), (.055, .0228), (.085, .0221), (.115, .0211), (.136, .0195), (.152, .0176), (.165, .0168)],
                    [(-.04, .0034), (-.020, .0034), (-.006, .0060), (.020, .0110), (.045, .0142), (.080, .0148), (.115, .0136), (.136, .0100), (.154, .0036), (.165, .0022), (.185, .0022)], False)


def crank_dh(name='crank_dh', H=None, ridge=None, panel=True):
    """DH krankı, 165 mm: içi boş dövme kollar, sırtı kabarık. Sol kol çelik mile iki yan cıvatayla kelepçelenir, sağ kol mile presli."""
    p = Kit(name); L = .165; face = FACE['crank_dh']; at = lambda x, z=0., y=0.: np.array([x, y, z])
    H = H or [(0, .0235), (.012, .0231), (.030, .0209), (.055, .0180), (.085, .0159), (.115, .0149), (.140, .0150), (.154, .0159), (L, .0166)]; base = shapely.unary_union([band(H), disc(0, 0, .0235, 40), disc(0, L, .0166, 40)]); ears = fillet(base.union(round_(shapely.box(-.0150, -.0310, .0150, 0), .0045)), .008)
    xo = fun([(-.04, .0800), (0, .0800), (.04, .0807), (.08, .0826), (.12, .0850), (L, .0873), (L + .02, .0876)]); end = [(.08, .0676), (.12, .0710), (L, .0750), (L + .02, .0756)]; ridge = fun(ridge or [(-.04, .0034), (-.020, .0034), (-.006, .0056), (.020, .0090), (.045, .0108), (.080, .0097), (.115, .0085), (.138, .0064), (.154, .0032), (L, .0022), (L + .02, .0022)])
    panel = panel and round_(band([(.036, .0072), (.050, .0058), (.080, .0042), (.115, .0042), (.137, .0058)]), .0022)
    for side in (1, -1):
        put = lambda mesh, mat, lv='0123', far=None, k=None: p.put(mesh, mat, lv, far, k, R=None if side > 0 else RIGHT); left = side > 0
        xi = fun(([(-.04, .0532), (0, .0532), (.018, .0538), (.045, .0610)] if left else [(-.04, .0590), (0, .0590), (.020, .0592), (.045, .0632)]) + end); seat = .0148 if left else .0150
        for q in range(4): p.fix(arm_loft(q, ears if left else base, xi, xo, .0016, .0026, (ridge, 24), [(0, seat, .0765 if left else .0783), (L, .0130, None)], [(L, .0132), (0, .0124 if left else .0205)], panel and (panel, .0010, 20)), 'crank', q, R=None if left else RIGHT)
        eye_end(put, L, .0742, .0750, face, .0130, .0108)
        if left:
            put(M.lathe([(seat, .0768), (.0090, .0768)], at(0), UX, 22), 'dark', '01'); put(M.plate(star(.0139, 10, .0016), .0768, .0796, .0005, res=0), 'anoC', '0'); put(M.lathe([(.0136, .0768), (.0136, .0796), (0, .0796)], at(0), UX, 15), 'anoC', '1'); p.put(M.rod(at(.0770), at(.0806), .0128, seg=8, chamfer=0), 'anoC', '23'); put(M.plate(star(.0062, 8, .0014), .0795, .0797, 0, res=.0006), 'dark', '0')
            pinch(put, (.0605, .0720), .0150, -.0232); put(slit([(.0800, -.0152), (.0800, -.0288), (.0784, -.0310), (.0558, -.0310), (.0532, -.0284), (.0532, -.0125)]), 'dark', '01'); put(M.rod(at(-.055), at(.070), .0120, seg=26, caps=False), 'steel', '0'); put(M.rod(at(-.055), at(.070), .0120, seg=14, caps=False), 'steel', '1'); p.put(M.rod(at(-.056), at(.056), .0120, seg=7, caps=False), 'steel', '23')
        else:
            put(M.lathe([(.0124, .0532), (.0198, .0532), (.0203, .0537), (.0203, .0594)], at(0), UX, 26), 'crank', '0'); put(M.lathe([(.0124, .0532), (.0203, .0532), (.0203, .0594)], at(0), UX, 15), 'crank', '1'); put(M.lathe([(.0146, .0783), (.0146, .0791), (.0140, .0797), (.0112, .0799), (.0108, .0795), (.0098, .0795), (.0094, .0800), (0, .0804)], at(0), UX, 26), 'ano', '0'); put(M.lathe([(.0146, .0783), (.0146, .0795), (.0110, .0799), (.0096, .0796), (0, .0803)], at(0), UX, 15, 50), 'ano', '1'); p.put(M.rod(at(.0783), at(.0808), .0140, seg=8, chamfer=0), 'ano', '23', R=RIGHT)
    return p


def crank_trail():
    """Trail krankı, 170 mm: CNC işlenmiş ince kollar, dış yüzde uzun oyuk. Kollar mile kendinden sökücülü alyan cıvatayla çekilir, solda yatak boşluğu bileziği."""
    p = Kit('crank_trail'); L = .170; face = FACE['crank_trail']; at = lambda x, z=0., y=0.: np.array([x, y, z])
    H = [(0, .0205), (.012, .0198), (.030, .0172), (.055, .0148), (.085, .0133), (.115, .0127), (.140, .0133), (.156, .0146), (L, .0156)]; base = fillet(shapely.unary_union([band(H), disc(0, 0, .0205, 40), disc(0, L, .0156, 40)]), .006)
    xo = fun([(-.03, .0742), (0, .0742), (.03, .0748), (.07, .0772), (.11, .0804), (.145, .0836), (L, .0852), (L + .02, .0855)]); slot = round_(band([(z, h - .0044) for z, h in H], .0265, .1465), .0034); deep = [(.0265, .0012), (.045, .0036), (.085, .0046), (.125, .0040), (.1465, .0014)]
    for side in (1, -1):
        put = lambda mesh, mat, lv='0123', far=None, k=None: p.put(mesh, mat, lv, far, k, R=None if side > 0 else RIGHT); left = side > 0; r0 = .0528 if left else .0575; xi = fun([(-.03, r0), (0, r0), (.016, r0 + .0006), (.040, .0602), (.075, .0650), (.115, .0690), (.145, .0722), (L, .0742), (L + .02, .0748)])
        for q in range(4): p.fix(arm_loft(q, base, xi, xo, .0022, .0028, None, [(0, .0128, .0712), (L, .0122, None)], [(L, .0124), (0, .0124)], (slot, deep, 14)), 'crank', q, R=None if left else RIGHT)
        eye_end(put, L, .0738, .0742, face, .0122, .0091)
        # mil başı: sökücü kapağı (iki pim delikli halka) ve içinde alyan cıvata
        put(M.lathe([(.0126, .0728), (.0126, .0733), (.0122, .0737), (.0080, .0737), (.0077, .0734), (.0077, .0714)], at(0), UX, 24), 'anoC', '0'); put(M.join(*[M.lathe([(.0010, .0738), (0, .0738)], at(0, 0, e * .0101), UX, 7) for e in (1, -1)]), 'dark', '0'); put(M.lathe([(.0127, .0730), (.0127, .0737), (.0077, .0737)], at(0), UX, 14), 'anoC', '1'); screw(put, at(.0716), UX, .0076, .0010, .0046, 'flat', 22); p.put(M.rod(at(.0712), at(.0749), .0124, seg=8, chamfer=0), 'anoC', '23', R=None if left else RIGHT)
        if left:
            put(M.lathe([(.0121, .0478), (.0166, .0478), (.0172, .0484), (.0172, .0526)], at(0), UX, 22), 'ano', '0'); put(M.lathe([(.0121, .0478), (.0170, .0478), (.0170, .0526)], at(0), UX, 13), 'ano', '1'); put(M.bolt(np.array([.0501, .0125, .0116]), (0, .5, -.866), .0020, h=.0008, kind='cap', seg=10), 'steel', '0')
            put(M.rod(at(-.056), at(.070), .0120, seg=26, caps=False), 'alloy', '0'); put(M.rod(at(-.056), at(.070), .0120, seg=14, caps=False), 'alloy', '1'); p.put(M.rod(at(-.056), at(.056), .0120, seg=7, caps=False), 'alloy', '23')
        else: put(M.lathe([(.0120, .0470), (.0168, .0470), (.0172, .0474), (.0172, .0520)], at(0), UX, 22), 'ano', '0'); put(M.lathe([(.0120, .0518), (.0198, .0518), (.0203, .0523), (.0203, .0592)], at(0), UX, 26), 'crank', '0'); put(M.lathe([(.0120, .0470), (.0171, .0470), (.0171, .0520)], at(0), UX, 12), 'ano', '1'); put(M.lathe([(.0171, .0518), (.0203, .0518), (.0203, .0592)], at(0), UX, 15), 'crank', '1')
    return p


def crank_basic():
    """Başlangıç krankı, 170 mm: dolu dövme kollar, geniş pahlar, göbek ve pedal ucunda kabartma; sol kolda iki kelepçe cıvatası, plastik ayar kapağı."""
    p = Kit('crank_basic'); L = .170; face = FACE['crank_basic']; at = lambda x, z=0., y=0.: np.array([x, y, z])
    H = [(0, .0215), (.014, .0204), (.032, .0172), (.060, .0150), (.095, .0138), (.130, .0135), (.152, .0145), (L, .0158)]; base = fillet(shapely.unary_union([band(H), disc(0, 0, .0215, 40), disc(0, L, .0158, 40)]), .006); ears = fillet(base.union(round_(shapely.box(-.0142, -.0290, .0142, 0), .0042)), .007)
    xo = fun([(-.04, .0752), (0, .0752), (.035, .0756), (.08, .0780), (.13, .0826), (L, .0852), (L + .02, .0856)]); mark = round_(band([(z, h - .0054) for z, h in H], .040, .135), .0030)
    for side in (1, -1):
        put = lambda mesh, mat, lv='0123', far=None, k=None: p.put(mesh, mat, lv, far, k, R=None if side > 0 else RIGHT); left = side > 0; r0 = .0482 if left else .0525; xi = fun([(-.04, r0), (0, r0), (.020, r0 + .0010), (.050, .0600), (.09, .0655), (.13, .0705), (L, .0730), (L + .02, .0735)])
        for q in range(4): p.fix(arm_loft(q, ears if left else base, xi, xo, .0026, .0028, None, [(0, .0175, None), (L, .0120, None)], [(L, .0122), (0, .0124)], (mark, .0011, 25)), 'crank', q, R=None if left else RIGHT)
        eye_end(put, L, .0725, .0730, face, .0120, .0098)
        cap_ = .0138; put(M.lathe([(.0175, .0745), (.0175, .0763), (.0170, .0768), (cap_ + .0004, .0768), (cap_, .0764), (cap_, .0738)], at(0), UX, 28), 'crank', '0'); put(M.lathe([(.0175, .0750), (.0175, .0768), (cap_, .0768), (cap_, .0745)], at(0), UX, 16), 'crank', '1')  # göbek kabartması
        if left:
            put(M.lathe([(cap_ + .0002, .0742), (.0090, .0742)], at(0), UX, 22), 'dark', '01'); put(M.plate(star(.0130, 10, .0015), .0742, .0766, .0005, res=0), 'plastic', '0'); put(M.lathe([(.0127, .0742), (.0127, .0766), (0, .0766)], at(0), UX, 15), 'plastic', '1'); put(M.plate(star(.0058, 8, .0013), .0765, .0767, 0, res=0), 'dark', '0'); p.put(M.rod(at(.0750), at(.0776), .0150, seg=8, chamfer=0), 'plastic', '23'); pinch(put, (.0555, .0672), .0142, -.0218, .0040)
            put(slit([(.0752, -.0182), (.0752, -.0256), (.0720, -.0290), (.0510, -.0290), (.0482, -.0262), (.0482, -.0125)]), 'dark', '01'); put(M.rod(at(-.055), at(.070), .0120, seg=26, caps=False), 'steel', '0'); put(M.rod(at(-.055), at(.070), .0120, seg=14, caps=False), 'steel', '1'); p.put(M.rod(at(-.056), at(.056), .0120, seg=7, caps=False), 'steel', '23')
        else:
            put(M.lathe([(.0137, .0756), (.0137, .0762), (.0130, .0768), (.0106, .0768), (.0102, .0763), (0, .0766)], at(0), UX, 26), 'plastic', '0'); put(M.lathe([(.0137, .0756), (.0137, .0766), (0, .0766)], at(0), UX, 14), 'plastic', '1'); p.put(M.rod(at(.0750), at(.0776), .0150, seg=8, chamfer=0), 'plastic', '23', R=RIGHT); put(M.lathe([(.0124, .0476), (.0198, .0476), (.0203, .0481), (.0203, .0522), (.0254, .0522), (.0262, .0530), (.0262, .0552), (.0254, .0560), (.0200, .0560)], at(0), UX, 30), 'crank', '0'); put(M.lathe([(.0124, .0476), (.0203, .0476), (.0203, .0522), (.0262, .0522), (.0262, .0560), (.0200, .0560)], at(0), UX, 15), 'crank', '1')
    return p


def bead(A, B, r=.0021, pitch=.0024, step=2, n=5, lift=.0003):
    """Boru birleşiminde üst üste binen damlalı TIG dikişi (M.weld'in küçük boru için seyrek örneklisi)."""
    V, Nn, T, b = [], [], [], 0
    for P, closed in M.seam(A, B, .0022):
        for _ in range(4): P = .5 * P + .25 * (np.roll(P, 1, 0) + np.roll(P, -1, 0))
        Q = np.vstack([P, P[:1]]); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]); m = max(int(s[-1] / pitch), 8) * step; u = np.linspace(0, s[-1], m, endpoint=False); C = np.stack([np.interp(u, s, Q[:, i]) for i in range(3)], 1)
        if s[-1] < .03: continue
        t = M.unit(np.roll(C, -1, 0) - np.roll(C, 1, 0)); o = M.unit(M.unit(S.grad(A, C)) + M.unit(S.grad(B, C))); w = M.unit(np.cross(t, o)); a = np.linspace(-.22 * np.pi, 1.22 * np.pi, n); ph = np.arange(m) % step / step
        for i in range(m): k = r * (1 - .30 * ph[i]); c, q = np.cos(a)[:, None], np.sin(a)[:, None]; V.append(C[i] + o[i] * lift + k * (c * w[i] + q * o[i] * .72)); Nn.append(M.unit(c * w[i] + q * o[i] * 1.2 + t[i] * (.42 if ph[i] == 0 else -.42)))
        for i in range(m):
            for j in range(n - 1): p, q = b + i * n + j, b + (i + 1) % m * n + j; T += [(p, p + 1, q + 1), (p, q + 1, q)]
        b += m * n
    return M._outward(np.vstack(V), np.vstack(Nn), np.array(T, int))


def crank_dj():
    """Dirt/sokak krankı, 170 mm: üç parçalı krom-molibden. Boru kollar mil ve pedal göbeklerine kaynaklı; sağ kolda dişliyi süren kulak."""
    p = Kit('crank_dj'); L = .170; face = FACE['crank_dj']; at = lambda x, z=0., y=0.: np.array([x, y, z])
    for side in (1, -1):
        put = lambda mesh, mat, lv='0123', far=None, k=None: p.put(mesh, mat, lv, far, k, R=None if side > 0 else RIGHT); left = side > 0; x0 = .0480 if left else .0528; A, B = at(.0658, .004), at(.0755, L - .004)
        put(M.lathe([(.0112, x0), (.0146, x0), (.0158, x0 + .0012), (.0158, .0768), (.0146, .0780), (.0128, .0780), (.0122, .0775), (.0122, .0744), (.0080, .0744)], at(0), UX, 32), 'crank', '0'); put(M.lathe([(.0112, x0), (.0156, x0), (.0156, .0778), (.0124, .0780), (.0122, .0744), (.0080, .0744)], at(0), UX, 16), 'crank', '1')
        put(M.lathe([(.0073, .0648), (.0116, .0648), (.0126, .0658), (.0126, face - .0010), (.0116, face), (.0073, face), (.0073, .0648)], at(0, L), UX, 28), 'crank', '0'); put(M.lathe([(.0073, .0648), (.0125, .0648), (.0125, face), (.0073, face), (.0073, .0648)], at(0, L), UX, 14), 'crank', '1')
        s_ = float(np.linalg.norm(B - A)); st = (.0105, .0145, .0230, s_ - .0190, s_ - .0125, s_ - .0085)  # göbek ve dikiş gölgesi bu halkalar arasında kalır
        for lv, a, k in ((0, 26, st), (1, 14, st), (2, 8, (st[1], st[4])), (3, 6, (st[1], st[4]))): p.fix(M.lathe([(.0116 + (.0092 - .0116) * t / s_ + NUDGE * (-1) ** j, t) for j, t in enumerate(k)], A, B - A, a), 'crank', lv, R=None if left else RIGHT)
        for lv, a, b in (('2', 9, 8), ('3', 7, 6)): put(M.rod(at(x0), at(.0780), .0156, seg=a, chamfer=0), 'crank', lv); put(M.rod(at(.0650, L), at(face, L), .0124, seg=b, chamfer=0), 'crank', lv)
        hub, eye, tube = S.cyl(at(x0), at(.0780), .0158), S.cyl(at(.0648, L), at(face, L), .0126), S.cyl(at(.0658, .004), at(.0755, L - .004), .0116, .0092)
        put(bead(hub, tube), 'crank', '0', k=2.); put(bead(tube, eye, .0018, .0022), 'crank', '0', k=2.); put(M.lathe([(.0122, .0764), (.0084, .0764)], at(0), UX, 20), 'dark', '01'); screw(put, at(.0750), UX, .0092, .0036, .0050, 'cap', 22); p.put(M.rod(at(.0740), at(.0784), .0100, seg=7), 'steel', '23', R=None if left else RIGHT)
        if left: put(M.rod(at(-.056), at(.060), .0112, seg=24, caps=False), 'steel', '0'); put(M.rod(at(-.056), at(.060), .0112, seg=14, caps=False), 'steel', '1'); p.put(M.rod(at(-.056), at(.056), .0112, seg=7, caps=False), 'steel', '23'); put(M.lathe([(.0112, .0470), (.0140, .0470), (.0140, .0483)], at(0), UX, 20), 'ano', '01')
        else: put(M.lathe([(0, .0526), (.0080, .0526), (.0088, .0534), (.0088, .0640)], at(0, .0285), UX, 20), 'crank', '01'); put(M.plate(F.hull2([(at(0, .0285), .0086), (at(0, .014), .0070)], 6), .0556, .0590, .0008, res=.001), 'crank', '01')  # dişliyi süren kulak
    return p


# ---------------------------------------------------------------- pedallar (çizimler (x, z) düzleminde)
YX = np.array([[0., 1, 0], [1, 0, 0], [0, 0, 1]])  # M.plate: kalınlık y, u = x, v = z


def deck(outline, windows, top, edge=None, k=.0008, cham=.0007, extra=()):
    """Pedal platformu: çevre ve boşaltmalar (x, z)'de, yarı kalınlık top(x, z). edge: ön-arka kenarı kıran pahın |y| + |z| sınırı. extra: eklenen katılar."""
    A = Flat(outline.difference(shapely.unary_union(windows)), step=.0003, pad=.012); x0, z0, x1, z1 = outline.bounds; q = math.sqrt(.5)
    def fn(p):
        a, t = A(p[:, 0], p[:, 2]), np.abs(p[:, 1]) - top(p[:, 0], p[:, 2]); d = smax(smax(a, t, k), (a + t + cham) * q, k * .5)
        return d if edge is None else smax(d, (np.abs(p[:, 1]) + np.abs(p[:, 2]) - edge) * q, k)
    b = S.S(fn, [x0, -.013, z0], [x1, .013, z1]); return S.union(b, *extra, k=.002) if extra else b


def studs(p, pins, top, tip, mat='steel', r=.0017):
    """İki yüzde pimler: vida pim ya da kalıptan çıkma diş. pins: [(x, z)], tip: uç yüksekliği."""
    for lv, seg, prof in (('0', 6, lambda h, b: [(r, b - .0010), (r, h - .0004), (0, h)]), ('1', 4, lambda h, b: [(r, b - .001), (r * .9, h), (0, h)]), ('2', 3, lambda h, b: [(r * 1.4, b - .0005), (0, h)])):
        for e in (1, -1): p.add(M.join(*[M.lathe(prof(tip if np.isscalar(tip) else tip(x, z), float(top(np.array([x]), np.array([z]))[0])), (x, 0, z), (0, e, 0), seg) for x, z in pins]), mat, CODE[int(lv)])
    return p


def axle_end(p, r=.0094, cap=.1062, capmat='anoC', capr=.0078):
    """Pedal mili: krank dişine giren uç (içte alyan yuvası), pul yüzü, keçe; dış uçta dişli kapak."""
    ux = np.array([1., 0, 0]); p.put(M.lathe([(.0071, -.0118), (.0071, .0002), (r, .0002), (r, .0026), (r - .0006, .0032), (r - .0024, .0032)], (0, 0, 0), ux, 24), 'steel', '01'); p.put(M.bolt((-.0118, 0, 0), -ux, .0071, h=.0010, hexr=.0040, kind='flat', seg=18), 'steel', '0'); p.put(M.rod((-.0126, 0, 0), (-.0100, 0, 0), .0066, seg=10), 'steel', '1')
    p.put(M.lathe([(r - .0026, .0030), (r + .0006, .0030), (r + .0006, .0044)], (0, 0, 0), ux, 24), 'dark', '0'); p.put(M.rod((-.0126, 0, 0), (.0060, 0, 0), .0078, seg=6, caps=False), 'steel', '23')
    if cap: p.put(M.lathe([(capr, cap - .0030), (capr, cap - .0006), (capr - .0006, cap), (.0036, cap), (.0036, cap - .0014), (0, cap - .0014)], (0, 0, 0), ux, 24), capmat, '01')
    return p


def pedal_alloy():
    """İnce CNC platform: 100 x 106 mm, ortası çukur (11 -> 15 mm), eğik kaburgalar, ön-arka kenarda frezelenmiş cepler, yüz başına on iki sökülür pim."""
    p = Kit('pedal_alloy', 2.2); out = shapely.Polygon([(.0062, -.0270), (.0165, -.0512), (.0300, -.0530), (.0900, -.0530), (.1058, -.0385), (.1040, 0), (.1058, .0385), (.0900, .0530), (.0300, .0530), (.0165, .0512), (.0062, .0270)]).buffer(-.004, quad_segs=6).buffer(.004, quad_segs=6)
    top = lambda x, z: .0053 + .0022 * np.clip(np.abs(z) / .0450, 0, 1.02) ** 1.7; win = []
    for e in (1, -1):
        for x0, x1, zi in ((.0185, .0385, .0128), (.0445, .0655, .0108), (.0715, .0935, .0092)): win.append(round_(shapely.Polygon([(x0 + .0035, e * zi), (x1 + .0035, e * zi), (x1 - .0035, e * .0405), (x0 - .0035, e * .0405)]).intersection(shapely.box(.0140, -.05, .0965, .05)), .0032))
    body = deck(out, win, top, .0572, cham=.0006, extra=[S.cyl((.0036, 0, 0), (.0400, 0, 0), .0096, .0066, round_=.0008), S.cyl((.0940, 0, 0), (.1052, 0, 0), .0086, round_=.0008)]); cuts = [S.cyl((.1028, 0, 0), (.12, 0, 0), .0072)]
    for e in (1, -1): cuts += [S.box((x, 0, e * .0530), (.0085, .0027, .0036), None, .0022) for x in (.0400, .0620, .0840)]
    p.put(M.solid(S.cut(body, *cuts, k=.0007), .0008), 'pedal', '01'); far = [w.simplify(.0025) for w in win]; flat = out.simplify(.0012)
    p.put(M.plate(flat.difference(shapely.unary_union(far)), -.0066, .0066, 0, R=YX, res=0), 'pedal', '2', k=.3); p.put(M.plate(out.simplify(.004).difference(shapely.unary_union([shapely.box(.016, e * .026 - .0135, .095, e * .026 + .0135) for e in (1, -1)])), -.0066, .0066, 0, R=YX, res=0), 'pedal', '3', k=.3)
    pins = [(x, e * .0462) for e in (1, -1) for x in (.0215, .0445, .0670, .0890)] + [(.1000, .0195), (.1000, -.0195), (.0118, .0225), (.0118, -.0225)]; studs(p, pins, top, lambda x, z: .0128 if abs(z) > .03 else .0117); return axle_end(p, cap=.1050, capr=.0068)


def pedal_comp():
    """Cam elyaflı naylon platform: 104 x 108 mm, kalın gövde, çapraz kaburgalar, yüz başına dokuz çelik pim (tabanı altıgen)."""
    p = Kit('pedal_comp', 2.2); out = shapely.Polygon([(.0060, -.0330), (.0125, -.0500), (.0260, -.0540), (.0860, -.0540), (.1010, -.0480), (.1080, -.0300), (.1080, .0300), (.1010, .0480), (.0860, .0540), (.0260, .0540), (.0125, .0500), (.0060, .0330)]).buffer(-.005, quad_segs=6).buffer(.005, quad_segs=6)
    top = lambda x, z: .0068 + .0018 * np.clip(np.abs(z) / .0450, 0, 1.02) ** 1.6; win = []
    for e in (1, -1):
        zi, zo = e * .0138, e * .0410; tri = [[(.0160, zi), (.0370, zi), (.0160, zo)], [(.0415, zi), (.0605, zi), (.0830, zo), (.0195, zo)], [(.0660, zi), (.0965, zi), (.0965, zo), (.0885, zo)]]; win += [round_(shapely.Polygon(t), .0026) for t in tri]
    ribs = [S.box((.0510, 0, e * .0275), (.0016, .0050, .0150), None, .0008) for e in (1, -1)]; body = deck(out, win, top, .0590, k=.0014, cham=.0008, extra=[S.cyl((.0036, 0, 0), (.0980, 0, 0), .0108, .0088, round_=.0016), *ribs])
    slot = [S.box((x, 0, e * .0545), (.0135, .0032, .0030), None, .0020) for e in (1, -1) for x in (.0370, .0730)]; p.put(M.solid(S.cut(body, *slot, k=.0008), .0009), 'plastic', '01'); far = [w.simplify(.0025) for w in win]
    p.put(M.plate(out.simplify(.0012).difference(shapely.unary_union(far)), -.0078, .0078, 0, R=YX, res=0), 'plastic', '2', k=.3); p.put(M.plate(out.simplify(.004).difference(shapely.unary_union([shapely.box(.017, e * .0275 - .0135, .096, e * .0275 + .0135) for e in (1, -1)])), -.0078, .0078, 0, R=YX, res=0), 'plastic', '3', k=.3)
    pins = [(x, e * .0470) for e in (1, -1) for x in (.0220, .0550, .0880)] + [(.1025, .0190), (.1025, -.0190), (.0115, .0235)]
    for e in (1, -1): p.put(M.join(*[M.hexa((x, e * (float(top(np.array([x]), np.array([z]))[0]) - .0003), z), (0, e, 0), .0032, .0011) for x, z in pins]), 'steel', '0')
    studs(p, pins, top, lambda x, z: .0128 if abs(z) > .03 else .0121, r=.0016); return axle_end(p, cap=None)


def pedal_basic():
    """Reçine başlangıç pedalı: kutu gövde, kalıptan çıkma dişler, ön ve arkada boş reflektör yuvası."""
    p = Kit('pedal_basic', 2.0); out = shapely.Polygon([(.0070, -.0360), (.0120, -.0470), (.0220, -.0500), (.0900, -.0500), (.1000, -.0460), (.1040, -.0360), (.1040, .0360), (.1000, .0460), (.0900, .0500), (.0220, .0500), (.0120, .0470), (.0070, .0360)]).buffer(-.004, quad_segs=5).buffer(.004, quad_segs=5)
    top = lambda x, z: .0098 + .0008 * np.clip(np.abs(z) / .045, 0, 1); win = [round_(shapely.box(x0, min(e * .0125, e * .0385), x1, max(e * .0125, e * .0385)), .0024) for e in (1, -1) for x0, x1 in ((.0165, .0400), (.0445, .0665), (.0710, .0945))]
    body = deck(out, win, top, .0585, k=.0010, cham=.0010, extra=[S.cyl((.0036, 0, 0), (.1010, 0, 0), .0112, round_=.0016)]); refl = [S.box((.0555, 0, e * .0505), (.0260, .0058, .0024), None, .0010) for e in (1, -1)]
    p.put(M.solid(S.cut(body, *refl, k=.0006), .0009), 'plastic', '01'); far = [w.simplify(.002) for w in win]
    for e in (1, -1): p.put(M.move(M.plate(shapely.box(-.0245, -.0046, .0245, .0046), 0, .0002, 0, R=np.array([[0., 1, 0], [0, 0, 1], [1, 0, 0]])), (.0555, 0, e * .0481 - (0 if e > 0 else .0002))), 'dark', '0')
    p.put(M.plate(out.simplify(.0012).difference(shapely.unary_union(far)), -.0100, .0100, 0, R=YX, res=0), 'plastic', '2', k=.3); p.put(M.plate(out.simplify(.004).difference(shapely.unary_union([shapely.box(.017, e * .0255 - .013, .094, e * .0255 + .013) for e in (1, -1)])), -.0100, .0100, 0, R=YX, res=0), 'plastic', '3', k=.3)
    pins = [(x, e * .0442) for e in (1, -1) for x in (.0170, .0290, .0410, .0530, .0650, .0770, .0890)] + [(.0992, z) for z in (-.026, -.013, .013, .026)] + [(.0118, z) for z in (-.026, .026)]
    for lv, seg in (('0', 6), ('1', 4), ('2', 3)): p.add(M.join(*[M.lathe([(.0024, float(top(np.array([x]), np.array([z]))[0]) - .0006), *([(.0013, .0123)] if seg > 3 else []), (0, .0124)], (x, 0, z), (0, e, 0), seg) for x, z in pins for e in (1, -1)]), 'plastic', CODE[int(lv)])
    return axle_end(p, cap=.1048, capmat='plastic', capr=.0085)


# ---------------------------------------------------------------- arka aktarıcılar
X3 = lambda x, q: np.array([x, q[0], q[1]], float)
# J0, J1: makaraların arka dingile göre (y, z) yeri (spec jock0, jock1). H: kulak cıvatası, xh: kulağın sözleşmedeki dış yüzü (-hub - 0.0094, zincir düzlemine göre).
# xs: B mafsalının oturduğu yüz. Kadroların kulak levhası sözleşmeden 6-7 mm dışarıda bitiyor; aradaki burç (r: burc) iki durumda da boşluk bırakmaz.
# B, P: paralelkenar pimlerinin kulak ve kafes yanındaki orta noktası; xb: dış baklanın B pimi, gap: iç-dış bakla aralığı, dx: P ucunun içeri kayması; w: bakla yarı genişliği
MECH = {
    'mech_dh': dict(J0=(-.07258, .014), J1=(-.13458, .042), T=12, H=(-.027, .010), xh=-.0314, xs=-.0375, burc=.0074, B=(-.0345, -.0215), P=(-.0622, -.0060), xb=-.0408, gap=.0128, dx=.0112, w=(.0118, .0104), drum=.0152, cover='ano'),
    'mech_12': dict(J0=(-.10972, .014), J1=(-.19972, .042), T=13, H=(-.027, .010), xh=-.0284, xs=-.0354, burc=.0074, B=(-.0445, -.0225), P=(-.0940, -.0095), xb=-.0378, gap=.0128, dx=.0112, w=(.0132, .0118), drum=.0166, cover='ano'),
    'mech_basic': dict(J0=(-.08355, .014), J1=(-.14555, .042), T=12, H=(-.027, .010), xh=-.0269, xs=-.0325, burc=.0070, B=(-.0370, -.0195), P=(-.0715, -.0060), xb=-.0358, gap=.0122, dx=.0112, w=(.0108, .0096), drum=.0132, cover='plastic')}


def link_frame(m, x0, out=-1):
    """Bakla takımı: B pimi merkezi, P pimi merkezi, çatkı (sütunlar: dış normal, pim ekseni, boy)."""
    b, q = X3(x0, m['B']), X3(x0 + m['dx'], m['P']); l = M.unit(q - b); a = M.unit(np.cross(l, UX)); n = np.cross(a, l)
    if n[0] * out < 0: a = -a; n = -n
    return b, q, np.stack([n, a, l], 1), float(np.linalg.norm(q - b))


def tongue(m, c, x0, half, R2, r=.0044):
    """Mafsal dili: iki pimin arasında kalan, pim ekseni boyunca yuvarlak uçlu blok."""
    a = R2[:, 1]; p0, p1 = X3(x0, c), X3(x0 + m['gap'], c); return S.union(S.cyl(p0 - a * half, p0 + a * half, r, round_=.0005), S.cyl(p1 - a * half, p1 + a * half, r, round_=.0005), S.box((p0 + p1) / 2, (m['gap'] / 2, half, r * .92), np.stack([UX, a, np.cross(UX, a)]), .0005))


LUG = .0046  # bakla kulağının kalınlığı (pim ekseni boyunca)


def stop_at(m):
    """Kablo durağının yeri ve hortumun çıkış yönü: B mafsalının arkası."""
    a = link_frame(m, m['xb'])[2][:, 1]; k = (m['w'][0] - LUG - .0004 + .0010) * (-1 if a[2] > 0 else 1); return X3(m['xb'] + m['gap'] * .42, (m['B'][0] + a[1] * k + .0040, m['B'][1] + a[2] * k - .0030)), M.unit(np.array([-.10, .42, -.90]))



def mech_body(name):
    """Gövde: kulak cıvatası ve B mafsalı, iç-dış bakla, kavramalı P mafsalı, yay, sınır vidaları, kablo ucu."""
    m = MECH[name]; p = Kit(name + '.body', 1.9, (1.0, 1.25)); xb, xs, gap = m['xb'], m['xs'], m['gap']; H, B, P, J = m['H'], m['B'], m['P'], m['J0']; wb, wp = m['w']; basic = name == 'mech_basic'
    b0, q0, R0, L = link_frame(m, xb); b1, q1, R1, _ = link_frame(m, xb + gap, 1); a = R0[:, 1]; hb, hp = wb - LUG - .0004, wp - LUG - .0004; u2 = lambda c, k: (c[0] + a[1] * k, c[1] + a[2] * k)
    # B mafsalı: kulağa oturan silindir, geriye uzanan kol, pim dili
    x0, x1 = xs - .0106, xs - .0002; boss = S.cyl(X3(x0, H), X3(x1, H), .0122, round_=.0012); f = u2(B, hb * .55 if a[2] > 0 else -hb * .55); g = u2(B, -hb * .5 if a[2] > 0 else hb * .5)
    arm = S.slab(F.soften(shapely.unary_union([F.hull2([(X3(0, H), .0098), (X3(0, f), .0074)]), F.hull2([(X3(0, f), .0074), (X3(0, g), .0062)])]), .004), x0 + .0016, min(x1, xb + gap - .0010), .0018); low = S.slab(F.hull2([(X3(0, H), .0066), (X3(0, (H[0] - .0135, H[1] - .0055)), .0050), (X3(0, f), .0060)]), x0 + .0030, x1 - .0010, .0014)
    bk = S.union(boss, arm, low, tongue(m, B, xb, hb, R0), k=.0030); stop, hd = stop_at(m); stub = S.cyl(stop - hd * .0050, stop + hd * .0050, .0042, round_=.0006)
    bk = S.union(bk, stub, k=.0028); bk = S.cut(bk, S.cyl(X3(x0 - .01, H), X3(x0 + .0020, H), .0086, round_=.0003), S.box(X3(x0 + .0008, ((H[0] + f[0]) / 2, (H[1] + f[1]) / 2)), (.0020, .0034, .0070), np.stack([UX, np.cross(UX, M.unit(X3(0, f) - X3(0, H))), M.unit(X3(0, f) - X3(0, H))]), .0016), k=.0006); p.put(M.solid(bk, .0008), 'ano')
    p.put(M.lathe([(.0083, -.0004), (.0083, .0012), (.0074, .0020), (.0058, .0020)], X3(x0 + .0020, H), -UX, 22), 'ano', '01'); p.put(M.bolt(X3(x0 + .0020, H), -UX, .0056, h=.0016, hexr=.0030, kind='flat', seg=18), 'steel', '01'); p.put(M.rod(X3(xs - .0012, H), X3(xs, H), .0131, seg=22, chamfer=.0002), 'steel', '0'); p.put(M.rod(X3(xs - .0010, H), X3(m['xh'], H), m['burc'], seg=16), 'steel', '012')
    # kablo: ayar kovanı ve uç; hortum buradan geriye çıkar
    p.put(M.lathe([(.0030, .0046), (.0036, .0050), (.0036, .0098), (.0028, .0104), (.0028, .0120), (0, .0120)], stop, hd, 12), 'dark', '01')
    # sınır vidaları (B mafsalının dış yüzünde) ve B gerilim vidası
    for k in (-1, 1): c = X3(x0 + .0022, (H[0] - .0135 + k * .0012, H[1] - .0055 + k * .0030)); p.put(M.bolt(c, -UX, .0018, h=.0014, kind='cap', seg=8), 'steel', '0')
    # baklalar: uçlarında iki kulak, arada mafsal dili
    def link(R_, o, th, wb_, wp_, pk, mat):
        H_ = [(-.0044, wb_), (.0060, wb_), (L * .5, (wb_ + wp_) / 2 - .0014), (L - .0060, wp_), (L + .0044, wp_)]; g_ = band(H_).buffer(-.0014, quad_segs=5).buffer(.0014, quad_segs=5); face = [(-.0050, .0026), (.0040, .0040), (L * .5, th), (L - .0040, .0040), (L + .0050, .0026)]
        s_ = S.union(forged(g_, -.0010, face, (.0012, 45), (.0006, 45), .0006), *[S.cyl((0, -w_ + .0002, z), (0, w_ - .0002, z), .0044, round_=.0004) for z, w_ in ((0, wb_), (L, wp_))], k=.0008); cut_ = [S.box((0, 0, z), (.02, w_ - LUG, .0056), None, .0008) for z, w_ in ((-.0004, wb_), (L + .0004, wp_))]
        if pk: cut_.append(pocket(round_(band([(z, h - .0034) for z, h in H_], .0088, L - .0088), .0022), face, .0012, 25, .0005))
        p.put(M.solid(S.cut(s_, *cut_, k=.0004), .0007), mat, R=R_, at=o)
    link(R0, b0, .0050, wb, wp, True, 'alloy' if basic else m.get('bakla', 'ano')); link(R1, b1, .0038, wb - .0002, wp - .0002, False, 'steel' if basic else 'ano')
    for c, w_ in ((b0, wb), (b1, wb), (q0, wp), (q1, wp)):  # pim başları
        for e in (1, -1): p.put(M.lathe([(.0022, -.0006), (.0022, .0003), (0, .0007)], c + a * e * w_, a * e, 8, 40), 'steel', '0')
    c0, c1 = (b0 + b1) / 2 * .80 + (q0 + q1) / 2 * .20, (b0 + b1) / 2 * .16 + (q0 + q1) / 2 * .84; p.put(M.helix(c0, c1, .0038, .00075, 6, 4, 9, False), 'steel', '0', k=1.); p.put(M.rod(c0, c1, .0040, seg=7), 'dark', '1')  # geri çekme yayı
    # P mafsalı ve kavrama kovanı
    x2, x3 = -.0262, -.0086; e = u2(P, hp * .4 if a[2] > 0 else -hp * .4); d = m['drum']; drum = S.cyl(X3(x2, J), X3(x3, J), d, round_=.0011); nk = S.slab(F.soften(F.hull2([(X3(0, P), .0072), (X3(0, e), .0072), (X3(0, J), d * .80)]), .003), max(x2 - .0010, xb + m['dx'] - .0004), x3 - .0020, .0020)
    rib = [S.box(X3((x2 + x3) / 2, (J[0] + (d + .0002) * math.sin(t), J[1] + (d + .0002) * math.cos(t))), (.0056, .0010, .0011), np.stack([UX, np.array([0, math.cos(t), -math.sin(t)]), np.array([0, math.sin(t), math.cos(t)])]), .0004) for t in np.radians([-75, -50, -25, 0, 25])]
    pk = S.union(drum, nk, tongue(m, P, xb + m['dx'], hp, R0), k=.0030); pk = S.cut(pk, *rib, S.cyl(X3(x2 - .01, J), X3(x2 + .0016, J), d - .0026, round_=.0003), k=.0004); p.put(M.solid(pk, .0008), 'plastic' if basic else 'ano')
    p.put(M.lathe([(d - .0028, -.0016), (d - .0028, .0012), (d - .0040, .0022), (d * .52, .0026), (d * .47, .0016), (.0046, .0016), (.0042, .0024), (0, .0024)], X3(x2, J), -UX, 32), m['cover'] if not basic else 'dark', '0123', M.rod(X3(x2 + .001, J), X3(x2 - .0024, J), d - .0030, seg=8))
    if not basic:  # kavrama kolu ve kapak vidaları
        for k in range(3): t = math.radians(120 * k + 40); p.put(M.bolt(X3(x2 - .0020, (J[0] + d * .66 * math.sin(t), J[1] + d * .66 * math.cos(t))), -UX, .0015, h=.0011, kind='dome', seg=7), 'steel', '0')
        t = math.radians(-128); q = lambda r: (J[0] + r * math.sin(t), J[1] + r * math.cos(t)); p.put(M.plate(F.hull2([(X3(0, q(.0)), .0040), (X3(0, q(d * .78)), .0019)], 5), x2 - .0040, x2 - .0018, .0005, res=.0006), m.get('kol', 'anoC'), '01')
    return p


def pulley(p, c, T, holes=6):
    """Makara: ince dişli göbek, delikli gövde, iki yanda yatak kapağı."""
    R = toothR(T); C = X3(0, c); g = gear(T, .0027, (.0022,), 0, 3).difference(shapely.unary_union([disc(*P2(R * .56, 360 / holes * k + 15), R * .135, 2) for k in range(holes)])); p.fix(M.move(sheet(g, -.0012, .0012), C), 'plastic', 0); p.fix(M.move(sheet(saw(T, .0024, .0034, .0011), -.0012, .0012), C), 'plastic', 1)
    p.put(M.lathe([(0, -.0064), (.0042, -.0064), (.0042, -.0040), (.0066, -.0040), (.0066, -.0028), (R * .38, -.0022), (R * .38, .0022), (.0066, .0028), (.0066, .0040), (.0042, .0040), (.0042, .0064), (0, .0064)], C, UX, 15), 'alloy', '0', k=1.); p.put(M.lathe([(.0046, -.0064), (.0062, -.0030), (.0062, .0030), (.0046, .0064)], C, UX, 9), 'alloy', '1', k=.5)
    for e in (1, -1):  # uzakta düz yüzlü ince dişli, ortasında metal başlık: torna edilmiş göbekli disk top gibi duruyordu
        p.fix(M.move(yildiz(11, 0, R + .0026, .0048, e * .0016, e), C), 'plastic', 2); p.fix(M.move(yildiz(3, 0, R + .0010, .0030, e * .0016, e), C), 'plastic', 3); p.fix(M.move(yildiz(3, 0, .0068, .0008, e * .0040, e), C), 'alloy', 2)


def mech_cage(name):
    """Kafes: üst makara ekseninde döner. Dış levha kavramaya bağlı, iç levha dar; ikisi de delikli."""
    m = MECH[name]; p = Kit(name + '.cage', 1.4); J, K = np.array(m['J0']), np.array(m['J1']); d = K - J; L = float(np.hypot(*d)); u = d / L; w = np.array([-u[1], u[0]]); w = w if w[1] < 0 else -w; at = lambda s, t: X3(0, J + u * s + w * t); basic = name == 'mech_basic'; r0 = m['drum'] - .0012
    for e, k0, mid, k1, off in ((-1, r0, .0078, .0092, .0052), (1, .0112, .0064, .0088, .0046)):
        mid, k1 = mid * m.get('kafes', 1), k1 * m.get('kafes', 1)
        chain_ = [(at(0, 0), k0), (at(L * .34, off * .8), mid + .0012), (at(L * .68, off), mid), (at(L, 0), k1)]; g = F.soften(F.chain2(chain_), .006); W = [round_(F.chain2([(at(L * s0, off * k), mid * f), (at(L * s1, off * k), mid * f)]), .0012) for s0, s1, k, f in ((.30, .44, .8, .50), (.56, .74, 1., .46))] if L < .08 else [round_(F.chain2([(at(L * s0, off * k), mid * f), (at(L * s1, off * k), mid * f)]), .0012) for s0, s1, k, f in ((.24, .35, .7, .56), (.46, .58, .95, .52), (.69, .80, .95, .46))]
        x = sorted((e * .0064, e * .0080)); mat = ('steel' if basic else 'alloy') if e > 0 else ('steel' if basic else 'ano')
        b = (.0004, 0) if e < 0 else (0, .0004); p.fix(sheet(dotted(g.simplify(.00006), .008).difference(shapely.unary_union([q.simplify(.00006) for q in W])), *x, *b), mat, 0); p.fix(sheet(dotted(g.simplify(.0003), .010).difference(shapely.unary_union([q.simplify(.0003) for q in W])), *x), mat, 1)
        p.fix(sheet(dotted(g.simplify(.0010), .014).difference(shapely.unary_union([q.simplify(.0012) for q in W])), *x), mat, 2); p.fix(sheet(g.simplify(.0025), *x), mat, 3)
    for c in (J, K): pulley(p, c, m['T'])
    p.put(M.bolt(X3(.0080, J), UX, .0044, h=.0014, hexr=.0021, kind='dome', seg=16), 'steel', '01'); p.put(M.bolt(X3(-.0080, K), -UX, .0044, h=.0016, hexr=.0021, kind='dome', seg=16), 'steel', '01'); p.put(M.lathe([(.0040, -.0002), (.0040, .0008), (.0030, .0012), (0, .0012)], X3(.0080, K), UX, 14), 'steel', '01')
    return p


# ---------------------------------------------------------------- zincir kılavuzları
ISCG = (-100, -25, 50)  # üç kulak cıvatası, 56 mm çember; +z'den +y'ye derece


def guide(name, T, xp, tp, wrap, taco, tab):
    """Zincir kılavuzu. xp, tp: arka levhanın dış yüzü ve kalınlığı; wrap: üst kılavuzun ortası (derece). Levha C biçimindedir: arkası salıncak koluna, üstü ana mafsal
    kapağına (kadrolarda BB'ye göre y 45-64, z 18-34 mm, yarıçap 13.5 mm) açık kalır; üst kola giden kol mafsalın önünden dolanır. taco: alt darbe koruması.
    tab: takozların uzandığı yer (kadro kulağının dış yüzü)."""
    p = Kit(name, 1.5); R = toothR(T); x0, x1 = xp, xp + tp; tipA = wrap - 12.5; rt = R + .0002; pt = lambda r, a: X3(0, P2(r, a)); bolts = [P2(.028, a) for a in ISCG]; rc = R + .0062  # zincirin dış yüzü R + 4.3 mm
    ring_ = sector(.0231, .0334, -116, 48, 40); neck = F.chain2([(pt(.0310, 30), .0080), (X3(0, (.0260, .0425)), .0062), (X3(0, (.0405, .0468)), .0056), (pt(rt, tipA), .0077)], 14); g = [ring_, neck, *[disc(*b, .0058 if b[0] > 0 else .0068) for b in bolts]]
    if taco: g.append(sector(.0300, R + .0135, -84, -44, 24))
    out = F.soften(shapely.unary_union(g), .0040).difference(disc(0, 0, .0231, 20)); win = [round_(F.chain2([(X3(0, (.0265, .0420)), .0026), (X3(0, (.0400, .0466)), .0022)], 8), .0008)]
    if taco: win += [round_(sector(.0405, R + .0010, -81, -65.5, 6), .0028), round_(sector(.0405, R + .0010, -61.5, -47, 6), .0028)]
    hole = shapely.unary_union([q.simplify(.0001) for q in win]); p.fix(sheet(dotted(out.simplify(.00006), .008).difference(hole), x0, x1, .0005), 'ano', 0); p.fix(sheet(dotted(out.simplify(.0003), .010).difference(shapely.unary_union([q.simplify(.0004) for q in win])), x0, x1), 'ano', 1)
    p.fix(sheet(out.simplify(.0011).difference(shapely.unary_union([q.simplify(.0016) for q in win[1:]])), x0, x1), 'ano', 2); p.fix(sheet(out.simplify(.003), x0, x1), 'ano', 3)
    for b in bolts:
        p.put(M.bolt(X3(x0, b), -UX, .0049, h=.0026, hexr=.0023, kind='dome', seg=18), 'steel', '01')
        p.put(M.rod(X3(x1 - .0002, b), X3(tab, b), .0049 if b[0] < 0 or not taco else .0032, seg=14), 'ano', '01')  # kulak takozu; DH'de üsttekinin yanından salıncak geçer
    # üst kılavuz: iki yanak, çatı; dış yanakta aşınmayı gösteren pencere
    a0, a1 = wrap - 14.5, wrap + 13; yo, yi, ye = -.0045, .0046, .0066; rr = rc + .0036; cheek = round_(sector(R - .0072, rr, a0, a1, 16), .0030); deep = round_(sector(R - .0040, rr, a0, a1, 16), .0030); e = .0068
    body = S.union(S.slab(cheek, -e, yo, .0008), S.slab(deep, yi, ye, .0007), S.slab(round_(sector(rc, rr, a0, a1, 16), .0012), -e, ye, .0007), S.cyl(pt(rt, tipA) + UX * .0050, pt(rt, tipA) + UX * x0, .0072, round_=.0004), k=.0014)
    slot = round_(sector(R - .0024, R + .0034, a0 + 6.0, a1 - 5.0, 12), .0024); p.put(M.solid(S.cut(body, S.slab(slot, -.02, -.0040, .0), k=.0006), .0008), 'plastic', '01'); q = pt(rt, tipA)
    p.put(M.plate(sector(R - .0068, rr, a0, a1, 4), -e, yo, 0, res=0), 'plastic', '2', k=.3); p.put(M.plate(sector(rc, rr, a0, a1, 4), yo, ye, 0, res=0), 'plastic', '2', k=.3); p.put(M.plate(sector(R - .0068, rr, a0, a1, 3), -e, ye, 0, res=0), 'plastic', '3', k=.3)
    p.put(M.bolt(np.array([x1, q[1], q[2]]), UX, .0042, h=.0008, hexr=.0020, kind='flat', seg=16), 'steel', '0'); p.put(M.bolt(np.array([-e + .0002, q[1], q[2]]), -UX, .0036, h=.0012, hexr=.0018, kind='dome', seg=14), 'steel', '0')
    if taco:  # kızak: zincirin altını ve dış yanını saran kalın naylon; altında aşınma olukları
        b0, b1 = -91, -39; ri, ro = R + .0092, R + .0172; sk = round_(sector(ri, ro, b0, b1, 30), .0034); lip = round_(sector(R + .0046, ro, b0 + 1, b1 - 1, 30), .0030)
        body = S.union(S.slab(sk, -.0082, x1 + .0002, .0016), S.slab(lip, -.0082, -.0053, .0010), k=.0016); groove = [S.slab(sector(ro - .0011, ro + .01, b0 + 8 + 6.4 * k, b0 + 10 + 6.4 * k, 4), -.0050, x1 - .0035, .0006) for k in range(6)]; seat = S.slab(sector(ri - .01, R + .0136, -86, -42, 24), x0 - .0002, x1 + .01, 0)
        p.put(M.solid(S.cut(body, *groove, seat, k=.0006), .0009), 'plastic', '01'); p.put(M.plate(sector(ri, ro, b0, b1, 8), -.0082, x1, 0, res=0), 'plastic', '2', k=.3); p.put(M.plate(sector(R + .0046, ri, b0, b1, 7), -.0082, -.0053, 0, res=0), 'plastic', '2', k=.3); p.put(M.plate(sector(R + .0060, ro, b0, b1, 4), -.0082, x1, 0, res=0), 'plastic', '3', k=.3)
        for a in (-78, -50): p.put(M.bolt(X3(x1, P2(R + .0112, a)), UX, .0038, h=.0020, hexr=.0019, kind='dome', seg=14), 'steel', '0')
        for a in (-80, -65, -50): p.put(M.bolt(X3(-.0080, P2(R + .0110, a)), -UX, .0034, h=.0010, hexr=.0017, kind='dome', seg=14), 'steel', '0')
    return p


def guide_dolu():
    """Kapalı DH kılavuzu (ring_dolu ile): levhası ve üst kılavuzu guide_dh'ninki, takozu yok. Dışında zincirin üstünü örten geniş kapak ile alt geri kolu saran yanak vardır."""
    T = 34; p = guide('guide_dolu', T, .0106, .0026, 57.0, False, .0150); R = toothR(T)
    arc = lambda f, a: [P2(f(q), q) for q in a]; hump = F.lerp_z([(36, .0835), (52, .0915), (70, .0975), (92, .0985), (112, .0945), (130, .0860), (138, .0815)])
    lid_ = round_(shapely.Polygon(arc(lambda q: float(hump(q)), np.linspace(36, 138, 30)) + arc(lambda q: .0778, np.linspace(138, 36, 20))), .0016); slot = round_(shapely.Polygon(arc(lambda q: float(hump(q)) - .0052, np.linspace(66, 116, 14)) + arc(lambda q: .0838, np.linspace(116, 66, 12))), .0018)
    x0, x1 = -.0100, -.0040; roof = round_(sector(.0790, .0828, 38, 74, 16), .0010); body = S.union(S.slab(lid_, x0, x1, .0012), S.slab(roof, x1 - .001, .0066, .0007), k=.0012)
    p.put(M.solid(S.cut(body, S.slab(slot, -.02, x0 + .0022, 0), k=.0008), .0009), 'plastic', '01'); p.put(M.plate(lid_.simplify(.0009), x0, x1, 0, res=0), 'plastic', '2', k=.3); p.put(M.plate(lid_.simplify(.003), x0, x1, 0, res=0), 'plastic', '3', k=.3)
    a, b, m = (-.0745, -.0300), (-.0800, -.0560), (-.0835, -.0800); foot = F.chain2([(X3(0, a), .0115), (X3(0, b), .0125), (X3(0, m), .0085)], 14); arm = F.chain2([(X3(0, P2(.0290, -108)), .0075), (X3(0, (-.0640, -.0290)), .0060), (X3(0, b), .0080)], 14)
    q = X3(0, b); body = S.union(S.slab(round_(foot, .0020), -.0084, -.0048, .0010), S.cyl(q - UX * .0050, q + UX * .0106, .0060, round_=.0004), k=.0012); p.put(M.solid(body, .0009), 'plastic', '01')
    p.fix(sheet(arm.simplify(.0001), .0106, .0132, .0005), 'ano', 0); p.fix(sheet(arm.simplify(.0004), .0106, .0132), 'ano', 1); p.fix(sheet(arm.simplify(.0012), .0106, .0132), 'ano', 2); p.put(M.plate(foot.simplify(.0010), -.0084, -.0048, 0, res=0), 'plastic', '2', k=.3)
    p.put(M.bolt(q - UX * .0084, -UX, .0046, h=.0012, hexr=.0022, kind='dome', seg=16), 'steel', '01'); return p


def guide_dh(): """DH kılavuzu, 34 diş: üst kılavuz, alt darbe koruması, ISCG levhası (83 mm göbek yüzünün dışında)."""; return guide('guide_dh', 34, .0106, .0026, 57.0, True, .0150)
def guide_trail(): """Enduro/trail kılavuzu, 32 diş: hafif levha ve üst kılavuz; 73 ve 83 mm göbekte de yüzün dışında kalır."""; return guide('guide_trail', 32, .0102, .0026, 57.0, False, .0186)


# Önizleme renkleri oyunun paletiyle aynı (src/models/paint.js); vurgu rengi örnektir
LOOK = {'crank': ('#1b1c1f', .36, .7, 0), 'ring': ('#26282c', .36, .8, 0), 'cassette': ('#a5a9ae', .28, 1, 0), 'pedal': ('#d9861f', .30, .92, 0), 'anoC': ('#d9861f', .30, .92, 0), 'ano': ('#1a1b1e', .38, .65, 0), 'alloy': ('#b9bdc1', .34, 1, 0), 'steel': ('#9a9ea3', .28, 1, 0), 'plastic': ('#1c1d20', .6, 0, 0), 'dark': ('#0b0b0c', .85, 0, 0), 'chain': ('#b7bbc0', .28, 1, 0), 'paint': ('#8a9096', .5, 0, .3)}
GROUND = None
BAKE = {'reach': .07}  # küçük parça: gölge 7 cm'den uzağa bakmaz


def META():
    """face: krankın pedala bakan dış yüzü (x). hose: kablonun aktarıcıya girdiği nokta ve dışarı yönü (dingile göre, x zincir düzleminden)."""
    out = {k: {'face': v} for k, v in FACE.items()}
    for k, m in MECH.items(): q, d = stop_at(m); out[k] = {'hose': [F.vec(q + d * .0118), F.vec(d)]}
    return out


# Hangi parça hangi komşularıyla birlikte duruyor: krank, dişli, zincir hattı, kılavuz, ruble, aktarıcı, pedal, bisiklet
SETS = [('crank_dolu', 'ring_dolu', .0565, 'guide_dolu', 'cass_dh7', 'mech_dh', 'pedal_alloy', .165), ('crank_dh', 'ring_34', .0565, 'guide_dh', 'cass_dh7', 'mech_dh', 'pedal_alloy', .165), ('crank_trail', 'ring_32', .055, 'guide_trail', 'cass_12', 'mech_12', 'pedal_alloy', .170), ('crank_basic', 'ring_32', .050, None, 'cass_9', 'mech_basic', 'pedal_basic', .170),
        ('crank_dj', 'ring_30', .052, None, 'cog_14', None, 'pedal_comp', .170), ('crank_dj', 'ring_28', .050, None, 'cog_13', None, 'pedal_comp', .170), ('crank_dj', 'ring_25', .050, None, 'cog_11', None, 'pedal_comp', .170)]


def OCCLUDERS(P):
    """Köşe gölgesi: birlikte dönen ya da yan yana sabit duranlar birbirini gölgeler. Dönen dişli kılavuza yalnız çember ve göbek olarak görünür."""
    out = {n: [p] for n, p in P.items()}; shell = lambda h, x: M.rod((x - h, 0, 0), (x + h, 0, 0), .0222, seg=20)
    def add(n, o, at=(0, 0, 0)):
        if n in P and len(out[n]) < 5 and o is not None: out[n].append(M.Part('komşu').merge(o, None, at) if hasattr(o, 'arrays') else M.Part('komşu').add(o, 'ring'))
    for crank, ring, cx, guide_, cass, mech, pedal, L in SETS:
        T = 34 if ring == 'ring_dolu' else int(ring[5:]); R = toothR(T); add(crank, P.get(ring), (-cx, 0, 0)); add(crank, shell(.045, 0)); add(ring, P.get(crank), (cx, 0, 0)); add(ring, shell(.045, cx))
        if guide_: add(guide_, M.join(M.ring((-.002, 0, 0), (.002, 0, 0), R, R - .0125, 40), shell(.045, cx)))
        if mech:
            for a, b in (('.body', '.cage'), ('.cage', '.body')): add(mech + a, P.get(mech + b)); add(mech + a, P.get(cass))
    return {n: bake.Occluder(q) for n, q in out.items()}


def SCENE(P):
    """Üstte orta göbek takımları, altında arka takımlar; yan yana her donanım. Düzey verilmediyse yalnız vitrin ağı (`--level 0` ile aynı kümeler)."""
    out = []; full = any(a.startswith('--level') for a in sys.argv)
    for i, (crank, ring, cx, guide_, cass, mech, pedal, L) in enumerate(SETS):
        q = M.Part(crank); o = np.array([0, .16 - .36 * (i // 3), .42 * (1 - i % 3)]); r = o - [0, .17, 0]; e = np.array([0, 0, L])
        for n, at, R in [(crank, o, None), (ring, o - [cx, 0, 0], None), (guide_, o - [cx, 0, 0], None), (pedal, o + [FACE[crank], 0, 0] + e, None), (pedal, o - [FACE[crank], 0, 0] - e, np.diag([-1., 1, 1])), (cass, r - [cx, 0, 0], None)] + [(f'{mech}.{k}', r - [cx, 0, 0], None) for k in ('body', 'cage')]:
            if n in P: q.merge(P[n], R, at)
        if q.nv == 0: continue
        if not full: v, n, t, m, k = q.arrays(); q = M.Part(crank); t = t[bake.kept(k, 0)[t[:, 0]]]; q.V, q.N, q.T, q.M, q.K, q.nv = [v], [n], [t], [m], [k], len(v)
        out.append(q)
    return out


VIEWS = {'sag': ((-1.75, .35, .35), (0, -.08, 0), 34), 'ic': ((1.75, .35, -.35), (0, -.08, 0), 34)}
PARTS = {**{f'{k}.{q}': (lambda k=k, q=q: mech_body(k) if q == 'body' else mech_cage(k)) for k in MECH for q in ('body', 'cage')}, 'guide_dolu': guide_dolu, 'ring_dolu': ring_dolu, 'crank_dolu': crank_dolu, 'guide_dh': guide_dh, 'guide_trail': guide_trail, 'cass_dh7': cass_dh7, 'cass_12': cass_12, 'cass_9': cass_9, 'cog_11': cog_11, 'cog_13': cog_13, 'cog_14': cog_14,
         'ring_25': ring_25, 'ring_28': ring_28, 'ring_30': ring_30, 'ring_32': ring_32, 'ring_34': ring_34, 'crank_dh': crank_dh, 'crank_trail': crank_trail, 'crank_dj': crank_dj, 'crank_basic': crank_basic, 'pedal_alloy': pedal_alloy, 'pedal_comp': pedal_comp, 'pedal_basic': pedal_basic}
