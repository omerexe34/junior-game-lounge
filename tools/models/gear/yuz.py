"""Sürücünün yüzü: biçimi, ten dokusundaki yeri, boyası, kirpikleri ve kaskın altından görünen saçı (docs/MODELLER.md, "Yüz").
Biçim: CC0 MakeHuman başına yaş, göz, burun, ağız biçimleri karıştırılır (human/yuz.npz; üreten: python3 tools/models/gear/yuz.py <paket>/assets).
Boya: dokunun her pikseli önce yüzdeki yerine indirilir (raster), renk o yere göre üç boyutta hesaplanır: kaş, kirpik dibi, dudak, yanak kızarıklığı, çil, saç. Böylece doku yüzün neresinde ne kadar sık olacağını serbestçe seçer: gözde ve ağızda 0,40 mm, ensede 1,2 mm."""
import copy, os, sys
import numpy as np
if __name__ == '__main__': sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree
from jf import body as B, mesh as M

NPZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/human/yuz.npz'
iki = lambda g, k, w: {f'{g}/l-{k}': w, f'{g}/r-{k}': w}
# Biçimlerin karışımı (ad -> pay). 19-20 yaşında, sporcu: göz iri ve açık, burun kısa ve ince, elmacık belirgin, çene net, ağız köşesi hafif yukarıda.
BICIM = {'head/head-age-decr': .30, 'head/head-oval': .25, 'head/head-scale-vert-decr': .22, 'chin/chin-height-decr': .16, 'chin/chin-bones-incr': .30, 'chin/chin-width-decr': .30, 'chin/chin-prominent-incr': .10, 'chin/chin-cleft-incr': .10,
         **iki('cheek', 'cheek-bones-incr', .40), **iki('cheek', 'cheek-inner-decr', .10), **iki('cheek', 'cheek-volume-decr', .12), **iki('eyes', 'eye-scale-incr', .55), **iki('eyes', 'eye-height2-incr', .38), **iki('eyes', 'eye-height1-incr', .16), **iki('eyes', 'eye-height3-incr', .22), **iki('eyes', 'eye-bag-decr', .5), **iki('eyes', 'eye-corner2-up', .15),
         'nose/nose-scale-vert-decr': .26, 'nose/nose-point-up': .20, 'nose/nose-scale-horiz-decr': .34, 'nose/nose-hump-decr': .20, 'nose/nose-volume-decr': .22, 'nose/nose-greek-decr': .15,
         'mouth/mouth-upperlip-height-decr': .12, 'mouth/mouth-lowerlip-height-decr': .06, 'mouth/mouth-upperlip-volume-decr': .15, 'mouth/mouth-angles-up': .30, 'mouth/mouth-scale-horiz-incr': .10, 'mouth/mouth-cupidsbow-incr': .3, 'expression/units/caucasian/mouth-corner-puller': .34, 'eyebrows/eyebrows-trans-down': .15, 'forehead/forehead-nubian-decr': .1}


# ---------------------------------------------------------------- biçim
def goz_uydur(V, EB):
    """Göz yuvarının merkezi (sol) ve yarıçapı: kaynağın yardımcı küresine en küçük kareler."""
    v = V[EB]; x = np.linalg.lstsq(np.c_[2 * v, np.ones(len(v))], (v ** 2).sum(1), rcond=None)[0]; return np.array([abs(x[0]), x[1], x[2]]), float(np.sqrt(x[3] + (x[:3] ** 2).sum()))
def uret(src):
    """human/yuz.npz: başın köşelerine eklenecek farklar (metre) ve göz yuvarı. Yalnız BICIM değişince çalıştırılır."""
    os.environ['TEN'] = src
    from jf import insan
    H, K = B.Human(), insan.K(); R = H.rig; d = np.zeros_like(H.V)
    for k, w in BICIM.items(): i, x = K.target(k); d[i] += x * w * H.S
    d *= np.clip(sum(H.W[:, R(k)] for k in ('head', 'neck', 'lids')), 0, 1)[:, None]; e, r = np.array([.03035, 1.6408, .12144]), .01635; EB = np.where((H.region >= 250) & (np.abs(np.linalg.norm(H.V - e, axis=1) - r) < .0012))[0]
    e, r = goz_uydur(H.V + d, EB); i = np.where(np.abs(d).max(1) > 5e-6)[0]; from jf import cloth; c = H.V[H.F].mean(1); u = H.UV[H.FT]; m = (H.region[H.F].max(1) < 250) & (u > [.632, .140]).all((1, 2)) & (u[..., 1] < .828).all(1) & (c[:, 1] > 1.45); L = [l for l in cloth.loops(B.tri(H.F[m])) if np.abs(H.V[l].mean(0) - [0, 1.572, .138]).max() < .015]; np.savez_compressed(NPZ, i=i.astype(np.uint16), d=np.round(d[i] * 1e6 / 5).astype(np.int16), goz=np.r_[e, r], agiz=np.array(L[0], np.uint16)); print('yuz.npz', os.path.getsize(NPZ) // 1024, 'KB', 'köşe', len(i), 'göz', e.round(5), round(r, 5))
def yukle(): D = np.load(NPZ); return D['i'].astype(int), D['d'].astype(float) * 5e-6, D['goz'][:3], float(D['goz'][3])
def D_goz(): return yukle()[2:]
def biciml(H):
    """Yüzü biçimlenmiş gövde kopyası: iskelet, uv, ağırlık aynı; yalnız başın köşeleri yer değiştirir. Küçük bir çarpıklık (bir kaş ve bir ağız köşesi biraz yukarıda) yüzü canlı gösterir."""
    i, d, _, _ = yukle(); Y = copy.copy(H); V = H.V.copy(); V[i] += d; g = lambda at, r: np.exp(-(((V - at) / r) ** 2).sum(1))[:, None]
    V = V + g((.028, 1.664, .14), (.016, .010, .03)) * [0, .0010, 0] + g((.025, 1.571, .135), (.012, .010, .03)) * [.0006, .0003, -.0004]
    E, RG = D_goz(); q = V - np.where(V[:, :1] > 0, 1, -1) * [1, 0, 0] * E - [0, 1, 1] * E; r = np.linalg.norm(q, axis=1); w = .115 * np.exp(-((q[:, 0] / .013) ** 2 + ((q[:, 1] - .0066) / .0036) ** 2 + ((r - RG) / .004) ** 2)) * (q[:, 2] > 0); c, s = np.cos(w), np.sin(w); V[:, 1:] += np.stack([q[:, 1] * c - q[:, 2] * s, q[:, 1] * s + q[:, 2] * c], 1) - q[:, 1:]  # üst kapak yuvarın üstünde biraz iner: bakış sabit ve şaşkın durmaz
    L = np.load(NPZ)['agiz'].astype(int); q = V[L]; k = len(L); a = q[:, 0].argmax(); o = np.roll(np.arange(k), -a); b = q[o][:, 0].argmin(); A, C = o[:b + 1], np.r_[o[b:], o[0]]; at = lambda z, x: np.stack([np.interp(x, q[z[::-1]][:, 0], q[z[::-1]][:, j]) for j in (1, 2)], 1) if q[z[0], 0] > q[z[-1], 0] else np.stack([np.interp(x, q[z][:, 0], q[z][:, j]) for j in (1, 2)], 1)
    go = np.zeros((k, 3)); go[:, 1:] = (at(A, q[:, 0]) + at(C, q[:, 0])) / 2 - q[:, 1:]; d_, j = cKDTree(q).query(V); V = V + go[j] * np.exp(-(d_ / .0024) ** 2)[:, None]  # dudaklar kapanır: yandan bakınca arası görünmez
    Y.V = V; Y.N = B.normals(V, B.tri(H.F)); k = np.exp(-(cKDTree(V[L]).query(V)[0] / .0014) ** 2)[:, None]; Y.N = B.unit(Y.N * (1 - .85 * k) + np.array([0, 0, .85]) * k); return Y  # dudakların iç kenarı öne bakar: aralarındaki çizgi parlamaz


# ---------------------------------------------------------------- dokudaki yer
# Kaynak uv'de baş yan yatar: u tepeden boyuna, v çevrede (yüzün ortası v = .4832). İki eksende ayrı ayrı sıklık (piksel / uv birimi): (yer, sıklık) düğümleri.
SIK_U = ((.632, 520), (.730, 640), (.752, 1500), (.800, 2300), (.815, 2850), (.905, 2850), (.925, 2200), (.960, 1200), (.999, 760))
SIK_V = ((0, 2850), (.056, 2850), (.072, 2200), (.100, 1500), (.135, 1250), (.175, 1150), (.200, 640), (.345, 520)); ORTA = .4832
def _birik(d, lo, hi): x = np.linspace(lo, hi, 2000); y = np.interp(x, *np.array(d).T); s = np.r_[0, np.cumsum((y[1:] + y[:-1]) / 2 * np.diff(x))]; return x, s
_U, _V = _birik(SIK_U, .632, .999), _birik(SIK_V, 0, .345); EN, YARI = float(_U[1][-1]), float(_V[1][-1])
def yer(uv):
    """Kaynak uv -> baş adasındaki piksel (x: tepeden boyuna, y: çevrede; sol üst köşesi 0, 0)."""
    dv = uv[..., 1] - ORTA; return np.stack([np.interp(uv[..., 0], *_U), YARI - np.sign(dv) * np.interp(np.abs(dv), *_V)], -1)


import numba  # noqa: E402
@numba.njit(cache=True)
def _tara(P, w, h, ti, ba):
    for k in range(len(P)):
        x0, y0, x1, y1, x2, y2 = P[k, 0, 0], P[k, 0, 1], P[k, 1, 0], P[k, 1, 1], P[k, 2, 0], P[k, 2, 1]; d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(d) < 1e-9: continue
        for j in range(max(int(min(y0, y1, y2) - .5), 0), min(int(max(y0, y1, y2) + .5) + 1, h)):
            for i in range(max(int(min(x0, x1, x2) - .5), 0), min(int(max(x0, x1, x2) + .5) + 1, w)):
                x, y = i + .5, j + .5; b = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / d; c = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / d; a = 1 - b - c
                if a > -.002 and b > -.002 and c > -.002: ti[j, i] = k; ba[j, i, 0] = a; ba[j, i, 1] = b; ba[j, i, 2] = c
def raster(P, w, h):
    """P: (üçgen, 3, 2) piksel. -> her pikselin üçgeni (-1 boş) ve ağırlıkları."""
    ti, ba = np.full((h, w), -1, np.int32), np.zeros((h, w, 3)); _tara(np.ascontiguousarray(P, np.float64), w, h, ti, ba); return ti, ba


# ---------------------------------------------------------------- boya
def gurultu(p, boy, tohum):
    """Yumuşak üç boyutlu gürültü (-1..1): boy metre."""
    q = p / boy + 40; i = np.floor(q).astype(np.int64); f = q - i; f = f * f * (3 - 2 * f); o = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                n = ((i[:, 0] + a) * 73856093 ^ (i[:, 1] + b) * 19349663 ^ (i[:, 2] + c) * 83492791 ^ tohum * 2654435761) & 0xffffffff; n = (n ^ n >> 13) * 1274126177 & 0xffffffff; o = o + ((n ^ n >> 16) & 0xffff) / 32767.5 * np.abs(1 - a - f[:, 0]) * np.abs(1 - b - f[:, 1]) * np.abs(1 - c - f[:, 2])
    return o - 1
def ornek(T, u):
    """Resimden (h, w, 3) uv ile yumuşak okuma."""
    h, w = T.shape[:2]; x, y = np.clip(u[:, 0] * w - .5, 0, w - 1.001), np.clip((1 - u[:, 1]) * h - .5, 0, h - 1.001); i, j = x.astype(int), y.astype(int); a, b = (x - i)[:, None], (y - j)[:, None]; return (T[j, i] * (1 - a) + T[j, i + 1] * a) * (1 - b) + (T[j + 1, i] * (1 - a) + T[j + 1, i + 1] * a) * b



# Saçın alt sınırı (açı: 0 ön .. pi arka; yükseklik). Alında kaskın altından perçem, şakakta favori, kulağın arkasından enseye.
SAC = ([0, .30, .50, .70, .84, .96, 1.08, 1.20, 1.32, 1.44, 1.62, 1.80, 1.96, 2.2, 2.7, 3.15], [1.7285, 1.7270, 1.7240, 1.7130, 1.6950, 1.6730, 1.6560, 1.6300, 1.6180, 1.6500, 1.6560, 1.6300, 1.6050, 1.5810, 1.5640, 1.5590])
def sac_alti(p): return p[:, 1] - np.interp(np.abs(np.arctan2(p[:, 0], p[:, 2] - .028)), *SAC)  # saç sınırına göre yükseklik (+ saçlı)
KAS = np.array([(.0105, 1.6548, .0034), (.0145, 1.6553, .0050), (.0210, 1.6563, .0056), (.0290, 1.6578, .0054), (.0365, 1.6589, .0046), (.0435, 1.6581, .0034), (.0492, 1.6552, .0020), (.0535, 1.6522, .0008)])  # kaşın orta çizgisi ve yarı kalınlığı (sol; x, y, w)
def kas(a): t = np.linspace(0, 1, len(KAS)); return [PchipInterpolator(t, KAS[:, k])(a) for k in range(3)]


class Doku:
    """Baş adasının pikselleri: yer, yön, kaynak uv. K kat sık kurulur, sonunda küçültülür."""
    def __init__(self, Y, m, K=2, yer=yer, boy=(EN, 2 * YARI)):
        """Y: biçimlenmiş gövde, m: yüz maskesi (dörtgen). yer: kaynak uv -> adadaki piksel, boy: adanın eni ve yüksekliği."""
        self.Y, self.K = Y, K; F, FT = B.tri(Y.F[m]), B.tri(Y.FT[m]); w, h = (int(np.ceil(v)) for v in boy); self.w, self.h = w * K, h * K; P = yer(Y.UV[FT]) * K; self.ti, self.ba = raster(P, self.w, self.h); self.on = self.ti >= 0; q, b = self.ti[self.on], self.ba[self.on][..., None]
        self.p = (Y.V[F[q]] * b).sum(1); self.n = B.unit((Y.N[F[q]] * b).sum(1)); self.uv = (Y.UV[FT[q]] * b).sum(1); g = np.cross(Y.V[F[:, 1]] - Y.V[F[:, 0]], Y.V[F[:, 2]] - Y.V[F[:, 0]]); g = B.unit(g); self.g = g[q] * np.sign((g[q] * self.n).sum(1))[:, None]; self.F, self.V = F, Y.V
        self.yx = np.argwhere(self.on); self.agac = cKDTree(self.p[::2]); self.renk = None
    def piksel(self, q, uzak=.004):
        """Uzaydaki nokta -> dokudaki piksel (x, y); yüzeye uzak olanlar NaN."""
        d, i = self.agac.query(q); o = self.yx[::2][i][:, ::-1] + .5; o[d > uzak] = np.nan; return o
    def isin(self, oteki=()):
        """Ayrıntılı ortam gölgesi: burun altı, göz çukuru, dudak çizgisi, kulak içi (1 açık .. 0 kapalı)."""
        import trimesh
        from trimesh.ray.ray_pyembree import RayMeshIntersector
        V, T = [self.V], [self.F]; k = len(self.V)
        for v, _, t in oteki: V.append(v); T.append(np.asarray(t) + k); k += len(v)
        I = RayMeshIntersector(trimesh.Trimesh(np.vstack(V), np.vstack(T), process=False), scale_to_box=False); s = np.zeros((self.h, self.w), bool); s[::self.K, ::self.K] = True; j = np.where(s[self.on])[0]; o = self.p[j] + self.g[j] * 4e-4; acc = np.zeros(len(j)); r = np.random.default_rng(5)
        for _ in range(56): d = B.unit(self.n[j] + B.unit(r.normal(size=o.shape)) * .985); acc += ~I.intersects_any(o, d)
        from scipy.ndimage import gaussian_filter, zoom
        im, wt = np.zeros((self.h // self.K + 1, self.w // self.K + 1)), np.zeros((self.h // self.K + 1, self.w // self.K + 1)); y, x = (self.yx[j] // self.K).T; im[y, x] = acc / 56; wt[y, x] = 1; im = gaussian_filter(im, .9) / np.maximum(gaussian_filter(wt, .9), 1e-3); y, x = (self.yx / self.K).T
        from scipy.ndimage import map_coordinates
        return np.clip(map_coordinates(im, [y, x], order=1, mode='nearest'), 0, 1)



lerp = lambda a, b, t: a + (b - a) * t
def boya(D, foto, ao, goz, tohum=4):
    """Yüzün rengi (sRGB 0..1; h, w, 3). foto: kaynak deri resmi (0..1): yalnız ince dokusu ve dudak sınırı alınır; ton, kızarıklık ve gölge burada verilir."""
    from PIL import Image, ImageDraw
    from scipy.ndimage import gaussian_filter
    p, n, sm = D.p, D.n, B.smooth; ax = np.abs(p[:, 0]); x, y, z = p.T; E, RG = goz; g = lambda at, r: np.exp(-(((np.c_[ax, y, z] - at) / r) ** 2).sum(1)); rng = np.random.default_rng(tohum)
    ince = np.clip(foto / np.maximum(np.stack([gaussian_filter(foto[..., k], 9, mode='nearest') for k in range(3)], -1), .02), .7, 1.3); t = ornek(ince, D.uv) ** 1.15  # gözenek ve kıl dibi
    kir = ornek(np.stack([gaussian_filter(foto[..., 0] - foto[..., 1], 1.6)] * 3, -1), D.uv)[:, 0]
    C = np.tile([.822, .660, .545], (len(p), 1)).astype(float)
    def carp(k, w): C[:] = C * lerp(1, np.array(k), np.clip(w, 0, 1)[:, None])
    # --- bölgelerin tonu: alın sarıya, yüzün ortası kırmızıya, çene griye çalar
    on = sm(-.02, .07, z); ben = .5 + .5 * gurultu(p, .011, 1); ben2 = .5 + .5 * gurultu(p, .0042, 2)
    carp((1.030, 1.028, 1.0), g((0, 1.708, .13), (.055, .022, .06)) * .9)
    carp((1.055, .845, .800), (g((.046, 1.606, .118), (.021, .017, .035)) * 1.0 + g((0, 1.602, .163), (.014, .012, .02)) * .85 + g((0, 1.625, .155), (.012, .02, .03)) * .35) * (.62 + .5 * ben))
    carp((1.04, .81, .77), sm(.0785, .088, ax) * sm(1.585, 1.60, y) * sm(1.70, 1.67, y) * .9)  # kulak
    carp((1.0, .92, .90), g((0, 1.538, .146), (.018, .012, .03)) * .6); carp((.985, .955, .93), sm(1.545, 1.50, y))
    carp((.92, .85, .86), g((E[0], E[1] + .0088, .14), (.0155, .0050, .03)) * .55); carp((.94, .85, .86), g((E[0] - .002, E[1] - .0125, .136), (.0135, .0042, .03)) * .42); carp((1.02, .80, .78), g((.0145, 1.6385, .135), (.004, .004, .012)) * .75)  # göz kapağı, altı, pınarı
    carp((1.05, 1.045, 1.03), g((.040, 1.624, .125), (.012, .005, .03)) * .55 + g((0, 1.640, .15), (.004, .02, .03)) * .4)  # elmacığın üstündeki ve burun sırtındaki aydınlık
    C *= 1 + (np.c_[ben, ben, ben] - .5) * [.030, .050, .055] + (np.c_[ben2, ben2, ben2] - .5) * [.020, .034, .034]
    # --- çok hafif sakal gölgesi (üst dudak, çene, çene kemiği)
    sak = np.clip(g((.012, 1.5885, .15), (.016, .0052, .03)) * .9 + g((0, 1.540, .14), (.030, .013, .05)) * .75 + sm(.030, .046, ax) * sm(1.592, 1.565, y) * sm(1.515, 1.53, y) * on * .55, 0, 1) * (1 - .9 * g((0, 1.572, .15), (.026, .0085, .04))); carp((.905, .915, .945), sak * .62)
    # --- dudak: sınır kaynak resmin kırmızısından
    kutu = g((0, 1.5725, .15), (.036, .0150, .04)); s0 = np.percentile(kir[kutu > .9], 60) if (kutu > .9).any() else .3; dud = sm(.115, .195, kir) * sm(.35, .75, kutu); ust = sm(1.5715, 1.5745, y); renk = lerp(np.array([.735, .480, .405]), np.array([.655, .410, .350]), ust[:, None]) * (1 + .10 * (ben2 - .5))[:, None]; renk *= lerp(1, 1.10, (g((0, 1.5665, .16), (.012, .0032, .03)))[:, None]); C = lerp(C, renk, (dud * .66)[:, None])
    C *= lerp(1, t, .85)
    # --- çil: burun sırtı ve yanak, birkaç da ben
    N = 120; fx = np.c_[rng.normal(0, .024, N), rng.normal(1.6155, .0085, N)]; fx = fx[np.abs(fx[:, 0]) < .060]; q = np.c_[fx, np.full(len(fx), .16)]
    on_ = D.n[:, 2] > .2; T = cKDTree(p[on_][:, :2]); idx = np.where(on_)[0]; cil = np.zeros(len(p))
    for k, (a, b) in enumerate(fx): r = rng.uniform(.00042, .00095); j = idx[T.query_ball_point([a, b], r * 2.2)]; d = np.hypot(p[j, 0] - a, p[j, 1] - b); cil[j] = np.maximum(cil[j], np.exp(-(d / r) ** 2) * rng.uniform(.25, .75))
    for a, b, r in ((.0415, 1.5905, .0010), (-.0335, 1.5560, .0009), (-.052, 1.628, .0008)): j = idx[T.query_ball_point([a, b], r * 2.2)]; cil[j] = np.maximum(cil[j], np.exp(-(np.hypot(p[j, 0] - a, p[j, 1] - b) / r) ** 3) * 1.7)
    C *= 1 - cil[:, None] * [.13, .235, .30]
    # --- yumuşak gölge: derinin altından geçen ışık koyuluğu kırmızıya boyar
    k = np.clip(ao, .03, 1)[:, None]; C *= k ** np.array([.52, .74, .82])
    im = np.zeros((D.h, D.w, 3)); im[D.on] = C; return im



@numba.njit(cache=True)
def _cizgi(im, L, r0, r1, col, al):
    """Kenarı yumuşak kıllar: L (n, k, 2) piksel çizgisi, dipte r0 uçta r1 yarıçap; renk col, örtme al."""
    h, w = im.shape[:2]
    for i in range(len(L)):
        k = L.shape[1] - 1
        for s in range(k):
            ax, ay, bx, by = L[i, s, 0], L[i, s, 1], L[i, s + 1, 0], L[i, s + 1, 1]
            if not (np.isfinite(ax + ay + bx + by)) or abs(ax - bx) + abs(ay - by) > 60: continue
            dx, dy = bx - ax, by - ay; q = max(dx * dx + dy * dy, 1e-9); R = max(r0[i], r1[i]) + 1
            for y in range(max(int(min(ay, by) - R), 0), min(int(max(ay, by) + R) + 1, h)):
                for x in range(max(int(min(ax, bx) - R), 0), min(int(max(ax, bx) + R) + 1, w)):
                    u = ((x + .5 - ax) * dx + (y + .5 - ay) * dy) / q
                    if (u < 0 and s > 0) or (u > 1 and s < k - 1): continue
                    u = min(max(u, 0), 1); d = np.hypot(x + .5 - ax - u * dx, y + .5 - ay - u * dy); t = (s + u) / k; r = r0[i] + (r1[i] - r0[i]) * t; a = min(max(r + .5 - d, 0), 1) * min(1, r * 2 + .15) * al[i]
                    if a > 0:
                        for c in range(3): im[y, x, c] += (col[i, c] - im[y, x, c]) * a


SACRENGI = np.array([.205, .150, .115]); KASRENGI = np.array([.200, .140, .105])
def agiz_cizgisi(Y, n=12):
    L = np.load(NPZ)['agiz'].astype(int); q = Y.V[np.r_[L, L[0]]]; t = np.linspace(0, 1, n, endpoint=False)[None, :, None]; return (q[:-1, None] * (1 - t) + q[1:, None] * t).reshape(-1, 3)
def tel(D, im, goz, tohum=7):
    """Kıllar ve ince çizgiler: göz kapağının kenarı, kaş, saç dibi ve saç telleri, favori."""
    sm = B.smooth; p, n = D.p, D.n; E, RG = goz; rng = np.random.default_rng(tohum); C = im[D.on]; K = D.K; ax = np.abs(p[:, 0]); q = np.c_[ax, p[:, 1:]] - E; s = np.linalg.norm(q, axis=1) - RG; near = (np.hypot(q[:, 0], q[:, 1]) < .021) & (p[:, 2] > E[2] - .004)
    # --- göz kapağının kenarı: e, yuvara değen kenardan deri boyunca uzaklık (metre; dokuda ölçülür). Üstte kirpik dibi koyu, altta ıslak pembe kenar ve ince çizgi
    from scipy.ndimage import distance_transform_edt
    ic = np.ones((D.h, D.w), bool); ic[D.on] = ~(near & (s < .0003)); e = distance_transform_edt(ic)[D.on] * .00041 / K; e[~near] = 1
    up = sm(-.0010, .0014, q[:, 1] + .10 * np.abs(q[:, 0])); dis = sm(-.006, .012, q[:, 0]); C = lerp(C, [.095, .058, .048], (sm(.0050, .0033, e) * up * .96)[:, None]); C = lerp(C, [.42, .245, .195], (np.exp(-((e - .0062) / .0011) ** 2) * up * .42)[:, None])
    alt = 1 - up; C = lerp(C, [.82, .56, .50], (alt * sm(.0019, .0009, e) * .85)[:, None]); C = lerp(C, [.25, .15, .12], (alt * np.exp(-((e - .0025) / .00055) ** 2) * (.22 + .45 * dis))[:, None])
    # --- dudak çizgisi: iki dudağın değdiği yer koyu, köşelerde biraz daha geniş
    d_ = cKDTree(agiz_cizgisi(D.Y)).query(p, distance_upper_bound=.006)[0]; ko = 1 + 1.1 * sm(.018, .027, ax); C = lerp(C, [.27, .115, .095], (np.exp(-(np.minimum(d_, .006) / (.00085 * ko)) ** 2) * .95)[:, None]); C = lerp(C, C * [.80, .70, .70], (np.exp(-(np.minimum(d_, .006) / (.0024 * ko)) ** 2) * .55)[:, None])
    # --- saç dibi: sınırda seyrelir
    dy = sac_alti(p); yan = sm(.55, 1.0, np.abs(np.arctan2(p[:, 0], p[:, 2] - .028))); ens = sm(1.9, 2.5, np.abs(np.arctan2(p[:, 0], p[:, 2] - .028))); kp = np.hypot((np.abs(D.yx[:, 0] / K - YARI) - 306) / 25, (D.yx[:, 1] / K - 308) / 72); kulak = kp < 1.0; dn = dy + .0022 * gurultu(p, .006, 3) + .0012 * gurultu(p, .0025, 4); k = sm(-.0030 - .004 * ens, .0050 + .010 * yan + .012 * ens, dn) * ~kulak; tint = 1 + .10 * gurultu(p, .010, 5); C = lerp(C, SACRENGI * tint[:, None], (k * .97)[:, None]); im = np.zeros_like(im); im[D.on] = C
    # --- kaş: içte dik, dışa yatan, üstte aşağı altta yukarı taranmış kıllar
    f = np.where((n[:, 2] > .15) & (p[:, 2] > .06))[0]; T = cKDTree(p[f][:, :2]); xy = D.yx[f][:, ::-1] + .5
    def on(q): d, i = T.query(q.reshape(-1, 2)); o = xy[i].copy(); o[d > .002] = np.nan; return o.reshape(*q.shape[:-1], 2)
    for sd in (1, -1):
        yk = .0010 if sd > 0 else 0  # biri biraz yukarıda (biciml ile aynı)
        a = np.linspace(0, 1, 90); x, y, w = kas(a); m = np.stack([x * sd, y + yk], 1); L = np.stack([m[:-1], m[1:]], 1); r = w[:-1] * 2050 * K / 2 * .80; [_cizgi(im, on(L), r * k_, r * k_, np.tile(KASRENGI * 1.35, (len(L), 1)), .13 * sm(.0, .30, a[:-1] + .05) * np.ones(len(L))) for k_ in (1.12, .92, .72, .5)]
        N = 760; a = rng.random(N) ** .95; x, y, w = kas(a); h = rng.uniform(-1.05, 1.05, N); an = np.radians(np.interp(a, [0, .10, .25, .5, .8, 1], [86, 70, 46, 24, 2, -22]) - h * np.interp(a, [0, .2, 1], [8, 26, 20]) + rng.normal(0, 5, N)); l = rng.uniform(.0040, .0068, N) * np.interp(a, [0, .15, .7, 1], [.80, 1, .95, .55]); bend = -h * .18; P = []
        for t in (0, .35, .7, 1): P.append(np.stack([(x + np.cos(an + bend * t) * l * (t - .30)) * sd, y + yk + h * w + np.sin(an + bend * t) * l * (t - .30)], 1))
        c = KASRENGI * rng.uniform(.60, 1.55, N)[:, None]; _cizgi(im, on(np.stack(P, 1)), np.full(N, .62 * K / 2), np.full(N, .22 * K / 2), c, rng.uniform(.42, .82, N) * np.interp(a, [0, .10, .25, 1], [.45, .75, 1, 1]))
    # --- saç telleri: sınırdan taşan ince kıllar ve içeride açıklı koyulu tutamlar
    al = np.where((dy > -.010) & ~kulak & (p[:, 1] > 1.50))[0]; wt = np.exp(-np.maximum(dy[al] - .02, 0) / .03) + .25; j = rng.choice(al, 52000, p=wt / wt.sum()); keep = rng.random(len(j)) < sm(-.008, .010, dy[j]) ** 1.3; j = j[keep]; q, nq = p[j], n[j]; N = len(j); A = np.arctan2(q[:, 0], q[:, 2] - .028)
    w_ = gurultu(q, .012, 6) * .55 + rng.normal(0, .22, N); geri = sm(1.0, .3, np.abs(A)); d = np.stack([np.sin(w_) * np.cos(A), -np.cos(w_), -np.sin(w_) * np.sin(A)], 1); d = B.unit(d - (d * nq).sum(1)[:, None] * nq); l = rng.uniform(.0035, .0085, N)[:, None]; P = np.stack([q - d * l * .5, q, q + d * l * .5], 1); px = D.piksel(P.reshape(-1, 3)).reshape(N, 3, 2); ton = rng.choice([.50, .72, 1.35, 1.75], N, p=[.32, .26, .26, .16]); _cizgi(im, px, np.full(N, .60 * K / 2), np.full(N, .25 * K / 2), SACRENGI * ton[:, None], rng.uniform(.35, .75, N))
    return im



# ---------------------------------------------------------------- göz
IRIS, BEBEK, ACI = .0066, .0025, 1.25  # iris ve göz bebeği yarıçapı (m), dokunun kapladığı açı (radyan; yarıçapı .5)
BAKIS = np.array([-.012, -.035, 1.])  # sol gözün baktığı yön: iki göz bir iki metre ötede birleşir (ayrık bakış boş durur)
def goz_doku(n, tohum=3):
    """Göz yuvarının resmi (n x n, sRGB): iris derinliği, üst kapağın gölgesi, ıslak parıltı. İki göz aynı resmi okur; parıltı ikisinde de aynı yandadır."""
    from PIL import Image
    q = 4; yy, xx = np.mgrid[0:n * q, 0:n * q]; X, Y = (xx + .5) / (n * q) * 2 - 1, 1 - (yy + .5) / (n * q) * 2; X, Y = X * ACI, Y * ACI; r = np.hypot(X, Y); a = np.arctan2(Y, X); sm = B.smooth; R = .01648; ir, pu = IRIS / R, BEBEK / R; rng = np.random.default_rng(tohum)
    ak = np.stack([.885 - .07 * sm(.55, 1.2, r), .865 - .17 * sm(.50, 1.15, r), .845 - .19 * sm(.48, 1.15, r)], -1); dam = np.zeros_like(r)
    for i in range(26): t = rng.uniform(-.5, .5) + (np.pi if i % 2 else 0); w = rng.uniform(.004, .010); d = np.abs(np.angle(np.exp(1j * (a - t - .10 * np.sin(r * rng.uniform(9, 16) + i))))) * r; dam = np.maximum(dam, np.exp(-(d / w) ** 2) * sm(.58, .95, r) * rng.uniform(.15, .5))
    ak *= 1 - dam[..., None] * [.03, .20, .22]
    f = sum(w * np.sin(a * k + p + r * b) for k, p, b, w in ((23, .3, 6, .30), (41, 1.2, -9, .28), (67, 2.2, 5, .22), (97, .7, 0, .20))); t = np.clip((r - pu) / (ir - pu), 0, 1); dip, orta, dis = np.array([.47, .335, .205]), np.array([.345, .235, .150]), np.array([.130, .088, .062])
    iris = lerp(lerp(dip, orta, sm(.12, .42, t + .10 * f)[..., None]), dis, sm(.62, 1.0, t + .05 * f)[..., None]) * (1 + .24 * f[..., None]) * (1.02 - .36 * Y / ir)[..., None]  # ışık üstten girer, irisin alt yarısı parlar
    im = lerp(ak * lerp(1, .72, np.exp(-((r - ir) / .055) ** 2) * .55)[..., None], iris, sm(ir + .022, ir - .018, r)[..., None]); im = lerp(im, [.018, .014, .013], sm(pu + .018, pu - .014, r)[..., None])
    im *= (1 - .60 * sm(.16, .62, Y + .10 * X ** 2))[..., None] * lerp(1, np.array([1, .93, .90]), sm(.15, .5, Y)[..., None])  # üst kapağın gölgesi
    pr = lambda x, y, w, k: sm(1.25, .75, (np.abs((X - x) / w) ** 2.6 + np.abs((Y - y) / (w * 1.15)) ** 2.6) ** (1 / 2.6)) * k; im = lerp(im, [1.0, 1.0, .99], pr(-.105, .098, .060, .97)[..., None]); im = lerp(im, [.95, .93, .88], pr(.120, -.150, .038, .30)[..., None])
    return Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype(np.uint8)).resize((n, n), Image.LANCZOS)
def goz_ag(e, R, s, seg, acilar, saydam=.0010):
    """Görünen göz: önü hafif çıkık küre dilimi. -> ağ ve dokudaki yeri (0..1, y yukarı). acilar: halkaların açısı (büyükten küçüğe)."""
    z = B.unit(BAKIS * [s, 1, 1]); x = B.unit(np.cross([0, 1, 0], z)); y = np.cross(z, x); c = e * [s, 1, 1]; v, n, t = M.lathe([(R * np.sin(k), R * np.cos(k) + saydam * np.exp(-(k / .44) ** 4)) for k in acilar], c, z, seg, crease=180); d = B.unit(v - c); k = np.arccos(np.clip(d @ z, -1, 1)); a = np.arctan2(d @ y, d @ x); r = k / ACI * .5; return (v, n, t), np.stack([.5 + r * np.cos(a), .5 + r * np.sin(a)], 1)
def kapak(Y, m, e, R, n=64):
    """Göz kapağının dış kenarı (sol göz), önden bakınca: açı -> derinin yuvardan ayrıldığı yer (n, 3) ve oradaki yön."""
    import trimesh
    t = B.tri(Y.F[m]); c = Y.V[t].mean(1); t = t[np.linalg.norm(c - e, axis=1) < .030]; I = trimesh.Trimesh(Y.V, t, process=False).ray; an = np.linspace(0, 2 * np.pi, n, endpoint=False); lo, hi = np.zeros(n), np.full(n, .020)
    def at(r): q = np.stack([e[0] + np.cos(an) * r * 1.10, e[1] + np.sin(an) * r, np.full(n, .22)], 1); loc, i, tr = I.intersects_location(q, np.tile([0, 0, -1.], (n, 1)), multiple_hits=False); P, N, ok = np.full((n, 3), np.nan), np.zeros((n, 3)), np.zeros(n, bool); P[i] = loc; N[i] = Y.N[t[tr]].mean(1); ok[i] = np.linalg.norm(loc - e, axis=1) > R; return P, N, ok
    for _ in range(16): r = (lo + hi) / 2; k = at(r)[2]; hi, lo = np.where(k, r, hi), np.where(k, lo, r)
    P, N, _ = at(hi + .00015); return an, P, N
def kirpik(Y, m, e, R, n=9):
    """Üst kirpik: kapağın kenarından öne ve yukarı kıvrılan ince koyu şerit (iki yüzlü). Profilde kirpik ucu, önden kapağın altında net bir çizgi olarak okunur."""
    an, P, _ = kapak(Y, m, e, R, 180); k = (an > np.radians(4)) & (an < np.radians(172)) & ~np.isnan(P[:, 0]); an, P = an[k], P[k]; u = np.linspace(0, 1, n); g = np.linspace(an[0], an[-1], n); P = np.stack([np.interp(g, an, P[:, i]) for i in range(3)], 1); w = np.interp(u, [0, .12, .35, .75, 1], [.0010, .0026, .0023, .0014, .0003])
    out = B.unit(np.stack([.55 * np.cos(g), np.full(n, .10), np.full(n, .95)], 1)); a = P - [0, .0002, .0012]; b = P + out * w[:, None] * .62; c = b + B.unit(out * .55 + [0, .85, 0]) * w[:, None] * .55; G = np.stack([a, b, c]); N = np.stack([np.cross(np.gradient(G[i], axis=0), out) for i in range(3)]); N *= np.sign(N[..., 1:2]); N = B.unit(N)
    I = np.arange(3 * n).reshape(3, n); A, J = I[:-1, :-1], I[:-1, 1:]; C_, E_ = I[1:, :-1], I[1:, 1:]; T = np.concatenate([np.stack([A, J, E_], -1).reshape(-1, 3), np.stack([A, E_, C_], -1).reshape(-1, 3)]); V, N = G.reshape(-1, 3), N.reshape(-1, 3); f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); T = T if (f * N[T].mean(1)).sum() > 0 else T[:, ::-1]
    return np.vstack([V, V - N * 1e-5]), np.vstack([N, -N]), np.vstack([T, T[:, ::-1] + len(V)])



# ---------------------------------------------------------------- saç
class Kafa:
    """Başın kulaksız yüzeyi: (açı, yükseklik) -> y ekseni çevresinde (0, y, ZO)'dan yarıçap. Açı 0 ön, + sürücünün solu. Saç, kayış ve iç dolgular bununla başa oturur."""
    ZO = .028
    def __init__(self, Y):
        import trimesh
        from scipy.ndimage import gaussian_filter
        R = Y.rig; hw = sum(Y.W[:, R(k)] for k in ('head', 'neck', 'lids')); F = Y.F[(Y.region[Y.F].max(1) < 250) & (hw[Y.F].min(1) > .02)]; t = B.tri(F); c = Y.V[t].mean(1); u = Y.UV[np.vstack([Y.FT[(Y.region[Y.F].max(1) < 250) & (hw[Y.F].min(1) > .02)][:, i] for i in ([0, 1, 2], [0, 2, 3])])].mean(1); q = yer(u); t = t[np.hypot((np.abs(q[:, 1] - YARI) - 306) / 25, (q[:, 0] - 308) / 72) > 1.05]  # kulak dışarıda
        self.ten = (Y.V, t); I = trimesh.Trimesh(Y.V, t, process=False).ray; self.a = np.linspace(-np.pi, np.pi, 145)[:-1]; self.y = np.linspace(1.470, 1.7600, 74); A, H = np.meshgrid(self.a, self.y); o = np.stack([0 * A, H, 0 * A + self.ZO], -1).reshape(-1, 3); d = np.stack([np.sin(A), 0 * A, np.cos(A)], -1).reshape(-1, 3); G = np.full(len(o), np.nan); loc, i, _ = I.intersects_location(o + d * .25, -d, multiple_hits=False); G[i] = np.linalg.norm(loc - o[i], axis=1); G = G.reshape(A.shape)
        for r in range(len(G)):
            k = ~np.isnan(G[r])
            if k.sum() > 8 and not k.all(): G[r, ~k] = np.interp(self.a[~k], np.r_[self.a[k] - 2 * np.pi, self.a[k], self.a[k] + 2 * np.pi], np.tile(G[r, k], 3))
        for r in range(1, len(G)): G[r] = np.where(np.isnan(G[r]), G[r - 1], G[r])
        self.G = gaussian_filter(np.nan_to_num(G, nan=.05), [.6, .7], mode=['nearest', 'wrap'])
    def r(self, a, y):
        from scipy.ndimage import map_coordinates
        a, y = np.broadcast_arrays(np.asarray(a, float), np.asarray(y, float)); return map_coordinates(self.G, [np.atleast_1d(np.clip((y - self.y[0]) / (self.y[1] - self.y[0]), 0, 73)), np.atleast_1d(((a + np.pi) / (2 * np.pi) * 144) % 144)], order=1, mode='grid-wrap').reshape(a.shape)
    def P(self, a, y, off=0.0): a, y = np.broadcast_arrays(np.asarray(a, float), np.asarray(y, float)); r = self.r(a, y) + off; return np.stack([np.sin(a) * r, y, self.ZO + np.cos(a) * r], -1)


# Tutam dizileri: (her tutamın kök açısı, kök y, uç açısı, uç y, kabarıklık, uç kabarıklığı). Alında yana taranmış perçem (asimetrik), şakakta favori, kulak arkası, ense.
def tutamlar():
    d = np.radians; L = []
    for i, (a, y1, k) in enumerate(((-34, 1.7060, -6), (-25, 1.6985, -5), (-15, 1.6925, -3), (-4, 1.6880, 2), (7, 1.6850, 7), (18, 1.6845, 11), (29, 1.6865, 14), (39, 1.6900, 13), (48, 1.6930, 10))): L.append(('on', d(a), 1.7400, d(a + k), y1, .0058, .0042 + .0012 * (i % 2)))
    for s in (1, -1):
        for a, y1, k in ((58, 1.6720, 3), (64, 1.6520, 3), (70, 1.6370, 2), (75.5, 1.6260, 0)): L.append(('yan' if s > 0 else 'yanR', d(a) * s, 1.7130, d(a + k) * s, y1, .0042, .0026))
        for a, y1, k in ((106, 1.6180, 4), (115, 1.6000, 3), (124, 1.5860, 2)): L.append(('ark' if s > 0 else 'arkR', d(a) * s, 1.6560, d(a + k) * s, y1, .0048, .0034))
    # ense: eni, boyu ve yatışı birbirini tutmayan tutamlar (eş aralıklı uçlar tarak dişi gibi durur); uçlar boyna yatar, altında kısa kesilmiş saç boyası görünür
    for a, y1, k, h in ((133, 1.5880, 5, .0030), (141, 1.5790, 7, .0036), (152, 1.5835, 3, .0026), (161, 1.5735, 8, .0042), (174, 1.5800, -3, .0028), (184, 1.5715, 6, .0044), (196, 1.5790, -6, .0030), (205, 1.5740, 4, .0040), (217, 1.5825, -7, .0028), (227, 1.5875, -4, .0032)): L.append(('ens', d(a), 1.6300, d(a + k), y1, .0058, h))
    return L
def sac(Kf, sade=False):
    """Kaskın, şapkanın altından taşan saç: her dizi bitişik tutamlardan bir şerit; alt kenarı sivri uçlarla biter. sade: tutam başına üç üçgen (uzak düzey). -> ağ, dokudaki yeri (tutam sırası, dipten uca 0..1)."""
    V, U, T, k = [], [], [], 0; G = {}
    for q in tutamlar(): G.setdefault(q[0], []).append(q)
    for ad, L in G.items():
        L = sorted(L, key=lambda q: q[1]); n = len(L); a = np.array([q[1] for q in L]); b = np.array([q[3] for q in L]); e = lambda z: np.r_[z[0] - (z[1] - z[0]) / 2, (z[1:] + z[:-1]) / 2, z[-1] + (z[-1] - z[-2]) / 2]; ka, kb = e(a), e(b); ya, yb, ha, hb = (np.array([q[i] for q in L]) for i in (2, 4, 5, 6)); yk = np.r_[yb[0], np.maximum(yb[1:], yb[:-1]), yb[-1]]; vad = .56 if ad != 'on' else .62
        for i in range(n):  # tutam: kökte 3, ortada 3, vadide 2+1, uçta 1 nokta
            f = lambda t, w: a[i] + (b[i] - a[i]) * t ** 1.4 + w; at = lambda A, t, h, yu: Kf.P(A, ya[i] + (yu - ya[i]) * t, h); sol, sag = ka[i] - a[i], ka[i + 1] - a[i]; P = []
            rows_ = ((0, 1.0), (.42, 1.0), (vad, .86)) if not sade else ((0, 1.0), (vad, .92)); tb = 1.0
            for t, w in rows_:
                h = ha[i] + (hb[i] - ha[i]) * t; yl, yr = (yk[i] if t < vad else yk[i]), yk[i + 1]
                P += [at(f(t, sol * w), t, h * .80, yb[i] * .5 + yl * .5), *([] if sade else [at(f(t, 0), t, h * 1.22, yb[i])]), at(f(t, sag * w), t, h * .80, yb[i] * .5 + yr * .5)]
            P.append(at(f(1, 0), 1, hb[i], yb[i])); V += P; m = 2 if sade else 3; r = len(rows_); u0 = (i % 6) / 6
            for t, w in rows_: U += [(u0 + .01, t), *([] if sade else [(u0 + .083, t)]), (u0 + .157, t)]
            U.append((u0 + .083, 1.0)); o = k
            for j in range(r - 1): T += [x for c in range(m - 1) for x in ((o + j * m + c, o + (j + 1) * m + c, o + (j + 1) * m + c + 1), (o + j * m + c, o + (j + 1) * m + c + 1, o + j * m + c + 1))]
            T += [(o + (r - 1) * m + c, o + r * m, o + (r - 1) * m + c + 1) for c in range(m - 1)]; k += r * m + 1
    V, U, T = np.array(V), np.array(U), np.array(T); c = np.c_[0 * V[:, 0], V[:, 1], 0 * V[:, 0] + Kf.ZO]; dis = B.unit(V - c); g = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); T = np.where(((g * dis[T].mean(1)).sum(1) < 0)[:, None], T[:, ::-1], T); N = np.zeros_like(V); g = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    for i in range(3): np.add.at(N, T[:, i], g)
    return (V, B.unit(B.unit(N) * .75 + dis * .5), T), U
def sac_agirlik(Y, Kf, v):
    """Tutamların kemik ağırlığı altındaki derinin ağırlığıdır: baş geriye yatınca ense saçı boyundan ayrılıp havada kalmaz."""
    from scipy.spatial import cKDTree
    u = np.unique(Kf.ten[1]); d, i = cKDTree(Y.V[u]).query(v, k=6); w = 1 / (d + .002) ** 2; W = (Y.W[u[i]] * w[..., None]).sum(1); return W / W.sum(1, keepdims=True)
def sac_doku(w, h, tohum=11):
    """Tutamların resmi: 6 tutam yan yana, dipten (üst) uca; ortası açık, kenarları koyu teller."""
    from PIL import Image
    K = 3; rng = np.random.default_rng(tohum); im = np.zeros((h * K, w * K, 3)); x = (np.arange(w * K) + .5) / (w * K) * 6; y = (np.arange(h * K) + .5) / (h * K); u = x % 1; im[:] = (SACRENGI * np.array([1.02, 1.0, .98]))[None, None] * (.62 + .66 * np.exp(-((u - .5) / .30) ** 2))[None, :, None] * (.80 + .30 * y)[:, None, None]; n = 900; a = rng.random(n) * w * K; L = np.zeros((n, 5, 2)); t = np.linspace(0, 1, 5); y0 = rng.uniform(-.2, .75, n); l = rng.uniform(.3, .8, n); m = (np.floor(a / (w * K) * 6) + .5) / 6 * w * K
    for i, q in enumerate(t): yy = y0 + l * q; L[:, i, 0] = a + (m - a) * .55 * np.clip(yy, 0, 1) ** 2; L[:, i, 1] = yy * h * K
    ton = rng.choice([.45, .70, 1.45, 2.0], n, p=[.30, .24, .28, .18]); _cizgi(im, L, np.full(n, .55 * K), np.full(n, .25 * K), SACRENGI * ton[:, None], rng.uniform(.35, .7, n)); return Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype(np.uint8)).resize((w, h), Image.LANCZOS)


if __name__ == '__main__':
    uret(sys.argv[1])
