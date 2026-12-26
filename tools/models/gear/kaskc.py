"""Açık kasklar: hiz (köşeli yarış kabuğu), onsoz (petekli), mahalle (sade kabuk) ve üstlerinden geçen gözlük kayışları; bere ve kep. Hepsi 'head' kemiğine bağlı (docs/MODELLER.md "Kask").
Kabuk ve siperlik işaretli alanla yontulur (jf/heykel.py): kütle, üstüne düz yüzler, kanallar, pencereler; boya sınırı ağdan bölünür. Her düzey kendi alanından çıkar: uzakta ayrıntı silinir, silüet ve büyük çizgiler kalır.
Oturuş: ön kenar kaşın üç parmak üstünde (y 1.6885; gözlük çerçevesi 1.685), kenar kulağın üstünden geçer, ensede iner. Kabuk boyalı keskin kenarla biter; köpük ve yastık içeridedir.
Kare (0..1), JS: src/models/gear/kaskc.js. Sol alt köşe boş kalır: resimsiz köşeler oradan saydam okur."""
import numpy as np
import shapely
from scipy.interpolate import PchipInterpolator
from jf import heykel as Y
from jf.soft import SPart
from gear import kabuk as K, yuz
from gear.gozluk import KH, KULAK

# ---------------------------------------------------------------- ortak araç
def pch(L): q = np.array(sorted(L), float); g = PchipInterpolator(q[:, 0], q[:, 1]); return lambda z: g(np.clip(z, q[0, 0], q[-1, 0]))
def ara(z, a, b): return Y.yumrampa(z, a, b)
def kutle(profil, c, w, kesit, keskin=()):
    """Kabuk kütlesi: yandan silüet [(z, y)] c çevresinde ışınsal okunur; kesit(X, R) enine biçimi verir (X = x / w, R = silüete oran; 1: yüzey). Kesitteki kırık, alından enseye inen çizgi olur."""
    P = np.asarray(profil, float); q = Y.cizgi(np.vstack([P, P[:1]]), keskin=keskin)[:-1] - c; a, r = np.arctan2(q[:, 1], q[:, 0]), np.hypot(q[:, 0], q[:, 1]); o = np.argsort(a); a, r = a[o], r[o]; T = np.linspace(-np.pi, np.pi, 7201); tab = np.interp(T, np.r_[a[-1] - 2 * np.pi, a, a[0] + 2 * np.pi], np.r_[r[-1], r, r[0]])
    def f(p): dz, dy, x = p[:, 2] - c[0], p[:, 1] - c[1], np.abs(p[:, 0]); r = np.hypot(dz, dy); g = kesit(x / w, r / np.interp(np.arctan2(dy, dz), T, tab)); return np.sqrt(x * x + r * r) * (1 - 1 / np.maximum(g, 1e-3))
    return f
def omuz(m, uc, yan, r=.012):
    """Yuvarlak kubbe, uc'tan yan'a düz omuz yüzü: aradaki kırık, kabuğun ana çizgisidir."""
    (x0, r0), (x1, r1) = uc, yan; D = x0 * r1 - x1 * r0; a, b = (r1 - r0) / D, (x0 - x1) / D; return lambda X, R: Y.kes((X ** m + R ** m) ** (1 / m) - 1, a * X + b * R - 1, r=r) + 1
def ust_y(f, z, x, pay):
    """Yüzeyin (x, z) üstündeki yüksekliği: f = pay."""
    z, x = np.broadcast_arrays(np.atleast_1d(np.asarray(z, float)), np.asarray(x, float)); a, b = np.full(z.shape, 1.672), np.full(z.shape, 1.81)
    for _ in range(40): y = (a + b) / 2; d = f(np.column_stack([x, y, z])) < pay; a, b = np.where(d, y, a), np.where(d, b, y)
    return (a + b) / 2
def cok(yon, L, r=.0025): G = [Y.cokgen(yon, q, r=r) for q in L]; return lambda p: np.min([g(p) for g in G], 0)
en_az = lambda *a: np.min(a, 0)
class Yazi:
    """Kabuğun üstünde yazı karesi: ortası c, yukarısı 'yukari', en x boy (m); atlastaki yeri KARE[kare], altındaki boya mat. orta: x = 0'ı aşan tek kare, yoksa iki yanda ayrı okunur (ikisi de düz). f yoksa yüz yukarı bakar."""
    def __init__(s, f, c, yukari, en, boy, kare, mat, orta=False):
        c = np.array([c], float); s.orta = orta; n = np.array([0, 1., 0])
        if f: n = Y.birim(Y._egim(f, c, 1e-3))[0]; c = c - f(c)[:, None] * n
        if orta: c[0, 0] = n[0] = 0; n = Y.birim(n)
        g = np.array(yukari, float); g = Y.birim(g - n * (g @ n)); s.c, s.n, s.g, s.e, s.en, s.boy, s.kare, s.mat = c[0], n, g, np.cross(g, n), en, boy, KARE[kare], mat
    def yer(s, p): q = p - s.c; return q @ s.e, q @ s.g, q @ s.n
    def alan(s, p): u, v, w = s.yer(np.column_stack([np.abs(p[:, 0]), p[:, 1:]])); return en_cok(np.abs(u) - s.en / 2, np.abs(v) - s.boy / 2, np.abs(w) - .02)
    def uv(s, p):
        q = p if s.orta else np.column_stack([np.abs(p[:, 0]), p[:, 1:]]); u, v, _ = s.yer(q); u = u / s.en; u = u if s.orta else np.where(p[:, 0] > 0, u, -u); x, y, w, h = s.kare; return np.stack([x + np.clip(u + .5, 0, 1) * w, y + np.clip(v / s.boy + .5, 0, 1) * h], 1)
en_cok = lambda *a: np.max(a, 0)
KAL = .0032  # siperlik kalınlığı
BOS = (.006, .006)  # resimsiz köşelerin baktığı saydam yer
AGIR = {'ic': .03, 'kara': .45, 'yuva': .7}  # sadeleşirken önemi az etiketler: üçgen dış yüze kalsın


def dok(p, keep, is_, hedef, h, aci=20, ada=9e-6, dikis=.6):
    """Bir düzeyi kurar. is_: alan, kutu (alt, üst köşe), kes (boya sınırları), boya [(ad, koşul(c, n))], at (atılacak yüzün koşulu(c, n)), mal {ad: (malzeme, uv işlevi ya da None)}. hedef: iki yarının toplam üçgeni. ada: bundan küçük boya parçası komşusuna katılır (m2). dikis: boya sınırının ve açık kenarın yerinde durma gücü."""
    f = is_['alan']; v, t = Y.kontur(f, *is_['kutu'], h); m = np.zeros(len(t), int)
    for g in is_['kes']: v, t, m = Y.bol(v, t, g, m)
    ad = list(is_['mal']); c = v[t].mean(1); gn = Y.birim(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])); n = Y.birim(Y._egim(f, c, 3e-4)); k = (n * gn).sum(1) < .3; n[k] = gn[k]
    for a, kosul in is_['boya']: m[kosul(c, n)] = ad.index(a)
    w = np.clip(Y.gorunen(v, t, (), 40) / .35, .10, 1) * np.array([AGIR.get(a, 1) for a in ad])[m]; k = ~is_['at'](c, n) if 'at' in is_ else np.ones(len(t), bool)  # az görünen yüz sadeleşirken az sayılır
    v2, t2 = Y.derle(v, t[k]); V, T, M = Y.sade(v2, t2, Y.ada(v2, t2, m[k], ada), hedef // 2, w[k], dikis); P, N = Y.yonler(V, T, v, t, n, aci=aci); X, N, T, M = Y.ayna(P, N, np.arange(len(P)).reshape(-1, 3), np.repeat(M, 3))
    for i, a in enumerate(ad):
        q = M[T[:, 0]] == i
        if not q.any(): continue
        u, j = np.unique(T[q], return_inverse=True); mat, uv = is_['mal'][a]; p.add((X[u], N[u], j.reshape(-1, 3)), mat, keep, w='head', uv=np.tile(BOS, (len(u), 1)) if uv is None else uv(X[u]))


class Levha:
    """İnce parça (siperlik, güneşlik): kesiti z boyunca değişen yüz. Kesit, ortadan kenara raylardır (t = 0, 1, 2...), rayların arası düzdür. Kenar, pencere ve kat (t, z) düzleminde çokgen olarak kesilir: köşeler tam yerinde, kenarlar düz durur.
    z: dizi, P: [z][ray] -> (x, y); yumusak: iki yanı ortak yön alan raylar; kal: kalınlık."""
    def __init__(s, z, P, yumusak=(), kal=KAL): s.z, s.P, s.R, s.yumusak, s.kal = np.asarray(z, float), np.asarray(P, float), len(P[0]) - 1, set(yumusak) | {0, len(P[0]) - 1}, kal
    def S(s, t, z):
        t, z = np.broadcast_arrays(np.asarray(t, float), np.asarray(z, float)); u = np.interp(z, s.z, np.arange(len(s.z))); i = np.minimum(u.astype(int), len(s.z) - 2); f = (u - i)[..., None]; j = np.clip(t.astype(int), 0, s.R - 1); g = (t - j)[..., None]; q = lambda k: s.P[i, k] * (1 - f) + s.P[i + 1, k] * f; xy = q(j) * (1 - g) + q(j + 1) * g; return np.stack([xy[..., 0], xy[..., 1], z], -1)
    def yandan(s, z, y): Q = s.S(np.linspace(0, s.R, 40 * s.R + 1), z)[:, 1]; return np.interp(-y, np.maximum.accumulate(-Q), np.linspace(0, s.R, 40 * s.R + 1))
    def ustten(s, x, z): return np.interp(x, np.maximum.accumulate(s.S(np.linspace(0, s.R, 40 * s.R + 1), z)[:, 0]), np.linspace(0, s.R, 40 * s.R + 1))
    def cizgi(s, yon, q, adim=.006):
        """Yandan (z, y) ya da üstten (|x|, z) çizilmiş çokgen -> (t, z)."""
        q = np.asarray(q, float); L = [a + (b - a) * k / m for a, b in zip(q, np.roll(q, -1, 0)) for m in [max(1, int(np.linalg.norm(b - a) / adim))] for k in range(m)]; return shapely.Polygon([(s.yandan(a, b), a) if yon == 'yan' else (s.ustten(a, b), b) for a, b in L]).buffer(0)
    def arka(s, a, b):
        """Kökteki kenar: yandan (z, y) a-b doğrusu. -> bu doğrunun önünde kalan bölge."""
        t = np.linspace(0, s.R, 12 * s.R + 1); z = np.linspace(s.z[0], s.z[-1], 900); Q = s.S(t[:, None], z[None]); g = z[None] - a[0] - (Q[..., 1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1]); k = np.argmax(g > 0, 1); return shapely.Polygon([*zip(t, z[k]), (s.R, 9), (0, 9)]).simplify(4e-4)
    def _yon(s, t0, t1, z, d=.006): a, b = s.S(t0 + 1e-6, z), s.S(t1 - 1e-6, z); m = lambda t: s.S(t, np.minimum(z + d, s.z[-1])) - s.S(t, np.maximum(z - d, s.z[0])); return Y.birim(np.cross(m((t0 + t1) / 2), b - a))
    def kur(s, p, keep, bolge, ray, dur, ust='shellE', alt='plastic', yazi=None, duvar=True):
        """bolge: (t, z) çokgeni; ray, dur: yüzün bölündüğü t ve z değerleri (uzak düzeyde seyrek)."""
        import mapbox_earcut as ME
        ray = [k for k in ray]; serit = list(zip(ray[:-1], ray[1:])); dur = [s.z[0], *dur, s.z[-1]]; V, N, O, T, M, A = [], [], [], [], [], []
        yon = lambda t, z, k: (lambda n: Y.birim(n + (s._yon(*serit[k - 1], z) if abs(t - ray[k]) < 1e-6 and k and ray[k] in s.yumusak else s._yon(*serit[k + 1], z) if abs(t - ray[k + 1]) < 1e-6 and k + 1 < len(serit) and ray[k + 1] in s.yumusak else 0 * n)))(s._yon(*serit[k], z))
        ort = lambda t, z: Y.birim(np.sum([s._yon(*q, z) for q in serit if q[0] - 1e-6 <= t <= q[1] + 1e-6], 0))
        for m, B in ((0, bolge if yazi is None else bolge.difference(yazi[0])), (1, None if yazi is None else bolge.intersection(yazi[0]))):
            if B is None: continue
            for k, (a, b) in enumerate(serit):
                for z0, z1 in zip(dur[:-1], dur[1:]):
                    for g in shapely.get_parts(B.intersection(shapely.box(a, z0, b, z1))):
                        if g.geom_type != 'Polygon' or g.area < 1e-9: continue
                        q = [np.array(shapely.remove_repeated_points(h, 1e-7).coords)[:-1] for h in (g.exterior, *g.interiors)]; Q = np.vstack(q); t = ME.triangulate_float64(Q * [1, 60], np.cumsum([len(h) for h in q]).astype(np.uint32)).reshape(-1, 3); X = s.S(Q[:, 0], Q[:, 1]); n = np.array([yon(u, w, k) for u, w in Q])
                        f = np.cross(X[t[:, 1]] - X[t[:, 0]], X[t[:, 2]] - X[t[:, 0]]); t = np.where((f @ n.mean(0) < 0)[:, None], t[:, ::-1], t); T.append(t + sum(map(len, V))); V.append(X); N.append(n); O.append(X - np.array([ort(u, w) for u, w in Q]) * s.kal); M.append(np.full(len(X), m)); A.append(Q)
        V, N, O, T, M, A = map(np.concatenate, (V, N, O, T, M, A)); parts = []
        for m in np.unique(M): q = M[T[:, 0]] == m; parts.append((V, N, T[q], ust, None if m == 0 else yazi[1]))
        if alt: parts.append((O, -N, T[:, ::-1], alt, None))
        if duvar:
            _, i = np.unique(np.round(A * [1e4, 1e6]).astype(np.int64), axis=0, return_inverse=True); i = i.reshape(-1); E = np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); say = {}
            for a, b in E: say.setdefault((min(i[a], i[b]), max(i[a], i[b])), []).append((a, b))
            for (a, b), in (v for v in say.values() if len(v) == 1):
                if A[a, 0] < 1e-6 and A[b, 0] < 1e-6 or np.linalg.norm(V[a] - V[b]) < 1e-6: continue
                n = Y.birim(np.cross(V[b] - V[a], N[a] + N[b])); parts.append((np.array([V[a], V[b], O[b], O[a]]), np.tile(n, (4, 1)), np.array([(0, 2, 1), (0, 3, 2)]), ust, None))
        for i in (1, -1):
            for v, n, t, mat, uv in parts: u, j = np.unique(t, return_inverse=True); w = v[u] * [i, 1, 1]; p.add((w, n[u] * [i, 1, 1], j.reshape(-1, 3)[:, ::i]), mat, keep, w='head', uv=np.tile(BOS, (len(u), 1)) if uv is None else uv(w))


# ---------------------------------------------------------------- açık kabuğun ortak yanı
KARE = {'arka': (.030, .84, .455, .145), 'yan': (.515, .84, .455, .145), 'siper': (.030, .40, .140, .42)}
YAN_UV, UST_UV = lambda v: np.column_stack([v[:, 2] + .5, v[:, 1] - 1.2]), lambda v: np.column_stack([v[:, 0] + .5, v[:, 2] + .5])  # delikli yüz: metre
class Acik:
    """Alt sınıf verir: yuzey(p, kat) deliksiz dış yüz; oy(t, p, kat) açıklıklar; renk(yz, kat) -> (boya sınırları, yazıdan önceki, sonraki koşullar); MAL bölge -> malzeme; siperlik. kat 0 yakın, 1 orta, 2 uzak: uzakta çukur ve basamak yoktur, renk aynı yerde kalır."""
    SIRT = 0  # ensedeki kabarık sırtın boyu
    CENTIK = [(-.03, 1.6215), (.0150, 1.6215), (.0235, 1.6150), (.0290, 1.5900), (-.03, 1.5900)]
    MAL = {'yuva': ('shellC', None), 'kara': ('dark', None), 'ic': ('liner', None), 'petek': ('petek', YAN_UV), 'petekust': ('petek', UST_UV)}
    def ic(s, keskin, genis=.0835):
        e = Y.cizgi(s.ETEK, keskin=keskin); a, c = Y.cokgen('yan', np.vstack([e, [(.30, e[-1][1]), (.30, 1.40), (-.20, 1.40), (-.20, e[0][1])]]), ham=True), Y.cokgen('on', s.CENTIK, r=.004); s.alti = lambda p: en_az(a(p), np.maximum(c(p), p[:, 2] + .03)); s.bosluk = Y.govde(s.BOSLUK, (.045, 1.665), genis, 2.05)
    def kabuk(s, kat):
        yz = lambda p: s.yuzey(p, kat); y = s.yazi if kat < 2 else {}; kes, once, sonra = s.renk(yz, kat); tavan = lambda p: p[:, 1] - 1.6700 - .22 * p[:, 2]  # uzakta kaskın içinden yalnız kenara yakın halka kalır
        boya = once + [(k, lambda c, n, q=q: (q.alan(c) < 0) & (n @ q.n > .3)) for k, q in y.items()] + sonra + [('ic', lambda c, n: (s.alti(c) < .0004) & (yz(c) < -.0012)), ('ic', lambda c, n: s.bosluk(c) < .0015)]
        return dict(alan=lambda p: en_cok(s.oy(yz(p), p, kat), -s.alti(p), -s.bosluk(p)), kutu=((0, 1.59, -.125), (.12, 1.795, .185)), kes=kes + [lambda p: np.maximum(tavan(p), s.bosluk(p) - .003)] * (kat > 0) + [q.alan for q in y.values()], boya=boya, mal={**s.MAL, **{k: (q.mat, q.uv) for k, q in y.items()}}, **({'at': lambda c, n: (tavan(c) > 0) & (s.bosluk(c) < .0015)} if kat else {}))
    def levha(s, kat, z, yc, xk, xe, ye, sirt, kok, yan, karin=.0044):
        """Siperliğin istasyonları: ortada düzlük, sirt = (x0, x1, x2, h) kabarık çift çizgi, xk'de kat, oradan kenara (xe, ye) hafif bombeli kanat. kok ve yan: orta ve kanadın kabuğun yüzünden ayrıldığı z aralığı."""
        out = []; pay = -KAL / 2 if kat < 2 else .0010; x0, x1, x2, h = sirt  # uzakta kabukta çukur yoktur: levha üste oturur
        for z in z:
            k, e, yt, yb = (float(g(z)) for g in (xk, xe, yc, ye)); wt, wf = 1 - float(ara(z, *kok)), 1 - float(ara(z, *yan)); kh = 0 if kat else h * float(ara(z, .128, .150)); ky = yt - .0030
            L = [(0, yt), (x0, yt), (x1, yt + kh), (x2, yt + kh * .8), (k, ky)] + [(k + (e - k) * t + karin * b * .8, ky + (yb - ky) * t + karin * b * .6) for t, b in ((.25, .5), (.5, 1), (.75, .55), (1., 0))]; P = []
            for i, (x, y) in enumerate(L):
                if i <= 4: P.append((x, y * (1 - wt) + (float(ust_y(s.ust, z, x, pay)[0]) if wt > 0 else y) * wt)); y0 = P[-1][1]
                else: yy = y0 + (yb - y0) * (i - 4) / 4; P.append((x * (1 - wf) + (float(Y.en(s.ust, [z], [yy], pay, b=.13)[0]) if wf > 0 else x) * wf, y * (1 - wf) + yy * wf))
            out.append((z, P))
        return out
    def plaka(s, kat, ist, oy, yazi=None):
        """Siperlik: istasyonlardan ince levha, yandan izi (yuva) içinde, oy(d, p) kesimleriyle."""
        yap = Y.yaprak(ist, KAL if kat < 2 else .0042); y = {'yazi': yazi} if yazi and kat < 2 else {}; dis = lambda c, n: (n * (c - [0, 1.640, .040])).sum(1) < 0  # altta kalan yüz
        return dict(alan=lambda p: oy(Y.kes(yap(p), s.iz(p) + .0007, pah=.0006 if kat < 1 else 0), p), kutu=((0, 1.68, .060), (.115, 1.79, .270)), kes=[k.alan for k in y.values()], boya=[(k, lambda c, n, q=q: (q.alan(c) < 0) & (n @ q.n > .3)) for k, q in y.items()] + [('alt', dis)], mal={'ust': ('shellE', None), 'alt': ('plastic', None), **{k: (q.mat, q.uv) for k, q in y.items()}},
            **({'at': lambda c, n: dis(c, n) | (kat > 1) & ((n * Y.birim(Y._egim(yap, c, 3e-4))).sum(1) < .75)} if kat else {}))
    def ek(s, p):
        """Siperliğin iki yandaki gömülü vidası."""
        c = np.array([[0, s.VIDA[1], s.VIDA[0]]]); c[0, 0] = Y.en(s.ust, [s.VIDA[0]], [s.VIDA[1]], .0002, b=.13)[0]; n = Y.birim(Y._egim(s.ust, c, 1e-3))[0]
        for i in (1, -1): [pul(p, c[0] * [i, 1, 1], n * [i, 1, 1], .0052, k, m) for k, m in ((1, 12), (7, 6))]


# ---------------------------------------------------------------- hiz: kama sırt, omuzdan siperliğe süren kırık, büyük yatık pencereler
class Hiz(Acik):
    """Üst kabuk (UST) alt kabuğun (ALT) üstüne kuşak çizgisinde biner, arkada kanat olur. Yandaki bütün eğik çizgiler (siperliğin arka kenarı, pencere kirişi, kuyruk rengi, kuşağın önü) birbirine koşuttur."""
    C, W, SIRT = (.036, 1.672), .1085, .0032
    UST = [(.1700, 1.6885), (.1738, 1.6965), (.1730, 1.7080), (.1665, 1.7235), (.1560, 1.7375), (.1410, 1.7510), (.1200, 1.7635), (.0930, 1.7735), (.0640, 1.7795), (.0350, 1.7810), (.0080, 1.7785), (-.0200, 1.7710), (-.0480, 1.7595), (-.0740, 1.7450), (-.1000, 1.7270),
           (-.1130, 1.7000), (-.1100, 1.6600), (-.0950, 1.6100), (-.0600, 1.5700), (0, 1.5500), (.0800, 1.5550), (.1350, 1.5900), (.1600, 1.6300), (.1680, 1.6650)]
    ALT = [(.1700, 1.6885), (.1738, 1.6965), (.1730, 1.7080), (.1650, 1.7235), (.1500, 1.7360), (.1200, 1.7520), (.0800, 1.7640), (.0350, 1.7690), (-.0100, 1.7640), (-.0480, 1.7480), (-.0740, 1.7300), (-.0868, 1.7120), (-.0912, 1.6950), (-.0932, 1.6770), (-.0715, 1.6040),
           (-.0590, 1.5750), (0, 1.5500), (.0800, 1.5550), (.1350, 1.5900), (.1600, 1.6300), (.1680, 1.6650)]
    ETEK = [(-.13, 1.6000), (-.0750, 1.6035), (-.0640, 1.6015), (-.0250, 1.6080), (-.0120, 1.6170), (.0100, 1.6420), (.0230, 1.6510), (.0600, 1.6590), (.1700, 1.6885), (.20, 1.6965)]
    KUSAK = [(-.20, 1.7420), (-.1000, 1.7265), (-.0700, 1.7180), (-.0350, 1.7100), (.0100, 1.7035), (.0480, 1.6995), (.0785, 1.6970)], [(.0480, 1.6480), (.0480, 1.50), (-.20, 1.50)]
    YUVA = [(.0770, 1.6960), (.1290, 1.7748), (.170, 1.83), (.32, 1.83), (.32, 1.7425), (.2620, 1.7440), (.2350, 1.7415), (.2050, 1.7350), (.1750, 1.7260), (.1500, 1.7165), (.1250, 1.7070), (.1000, 1.6998)]  # siperliğin yandan izi: kabukta 4.6 mm çukur, levha çukurun ağzıyla bir hizada
    BOSLUK = [(.1500, 1.6950), (.1410, 1.7110), (.1230, 1.7280), (.0950, 1.7390), (.0550, 1.7440), (.0150, 1.7415), (-.0250, 1.7270), (-.0530, 1.7040), (-.0660, 1.6750), (-.0640, 1.6450), (-.0520, 1.6150), (-.0300, 1.5800), (.02, 1.5400), (.09, 1.54), (.14, 1.60), (.152, 1.66)]
    # pencereler: dış iz ve içindeki asıl delik (öne ve yukarı kaçık: basamak yalnız arkada ve altta görünür)
    YAN = [(.0800, 1.7145), (.0600, 1.7135), (.0260, 1.7155), (.0335, 1.7280), (.0530, 1.7530), (.0760, 1.7535), (.1030, 1.7485)], [(.0165, 1.7165), (-.0150, 1.7190), (-.0540, 1.7270), (-.0630, 1.7315), (-.0400, 1.7430), (.0000, 1.7530), (.0420, 1.7545), (.0240, 1.7290)]
    YAN_I = [(.0800, 1.7200), (.0600, 1.7195), (.0400, 1.7215), (.0480, 1.7350), (.0585, 1.7500), (.0750, 1.7510), (.0985, 1.7465)], [(.0145, 1.7220), (-.0150, 1.7255), (-.0420, 1.7330), (-.0300, 1.7430), (.0000, 1.7505), (.0370, 1.7522), (.0215, 1.7330)]
    TEPE = [(.0125, .1190), (.0355, .1110), (.0375, .0610), (.0125, .0710)], [(.0125, .0570), (.0375, .0470), (.0335, -.0290), (.0125, -.0430)]
    TEPE_I = [(.0145, .1160), (.0330, .1085), (.0335, .0710), (.0145, .0800)], [(.0145, .0540), (.0345, .0450), (.0290, -.0140), (.0145, -.0240)]
    ALIN = [(.0060, 1.6990), (.0275, 1.6996), (.0360, 1.7200), (.0095, 1.7215)], [(.0365, 1.6998), (.0690, 1.7010), (.0790, 1.7150), (.0455, 1.7200)]
    ENSE = [(.0080, 1.7500), (.0800, 1.7500), (.0760, 1.7060), (.0620, 1.6920), (.0460, 1.6880), (.0080, 1.6890)],
    YANAK = [(-.0215, 1.6630), (-.0325, 1.6642), (-.0465, 1.6430), (-.0350, 1.6400)], [(-.0410, 1.6650), (-.0545, 1.6660), (-.0675, 1.6475), (-.0540, 1.6448)]  # alt kabukta, kulağın arkasında iki yatık yarık
    OMURGA = [(-.02, 1.7500), (.0078, 1.7500), (.0078, 1.6950), (.0235, 1.6770), (.0150, 1.6260), (-.02, 1.6260)]  # iki egzoz ağzının arasından enseye inen kabarık sırt
    VIDA = (.0945, 1.7070)

    YOL = [(-.10, 1.6790), (-.055, 1.6850), (-.005, 1.6860), (.035, 1.6770), (.072, 1.6600), (.105, 1.6435)]  # gözlük kayışı
    MAL = {'govde': ('shell', None), 'kuyruk': ('shellD', None), 'alt': ('shellB', None), **Acik.MAL}

    def __init__(s):
        k = omuz(2.35, (.50, .952), (.955, .335)); s.ust, s.alt = kutle(s.UST, s.C, s.W, k, keskin=(0,)), kutle(s.ALT, s.C, s.W - .0010, k, keskin=(0, 13, 14)); s.ic((1, 8))
        s.kusak = Y.cokgen('yan', np.vstack([Y.cizgi(s.KUSAK[0]), s.KUSAK[1]]), ham=True); s.yuva, s.iz = Y.cokgen('yan', s.YUVA, ham=True), Y.cokgen('yan', Y.halka(s.YUVA), ham=True); s.kanal = Y.cokgen('ust', [(.0085, .200), (.0400, .200), (.0415, .0500), (.0375, -.0200), (.0290, -.0450), (.0085, -.0580)], r=.002)
        s.yan, s.yan_i, s.tepe, s.tepe_i, s.alin, s.ense, s.yanak = cok('yan', s.YAN), cok('yan', s.YAN_I), cok('ust', s.TEPE), cok('ust', s.TEPE_I), cok('on', s.ALIN), cok('on', s.ENSE), cok('yan', s.YANAK); s.omurga = Y.cokgen('on', s.OMURGA, r=.0015)
        s.kuyruk = lambda p: p[:, 2] - .0212 - (p[:, 1] - 1.716) * .71; s.yazi = {'arka': Yazi(s.ust, (0, 1.7425, -.0800), (0, 1, .4), .060, .0191, 'arka', 'shellD', True), 'yan': Yazi(s.alt, (.106, 1.6850, -.0080), (0, 1, .10), .060, .0191, 'yan', 'shellB')}
    pencere = lambda s, p: en_az(s.yan(p), np.maximum(s.tepe(p), 1.70 - p[:, 1]))
    delik = lambda s, p: en_az(s.yan_i(p), np.maximum(s.tepe_i(p), 1.70 - p[:, 1]))
    agiz = lambda s, p: en_az(np.maximum(s.alin(p), .10 - p[:, 2]), en_cok(s.ense(p), p[:, 2] + .02, s.kusak(p) - .0008), s.yanak(p))
    def yuzey(s, p, kat=0):
        z, y = p[:, 2], p[:, 1]; u = s.ust(p)
        if kat < 2: u = np.maximum(u, -np.maximum(s.yuva(p), -(u + .0046)))
        if kat < 1: u = u + .0032 * np.clip(-np.maximum(s.kanal(p), 1.71 - y) / .0030, 0, 1)
        a = s.alt(p) - (.0026 * np.clip(-np.maximum(s.omurga(p), z + .03) / .0024, 0, 1) if kat < 2 else 0); return np.minimum(np.maximum(u, -s.kusak(p) * .95), a)
    def oy(s, t, p, kat):
        if kat > 1: return t
        if kat: return Y.cikar(t, np.maximum(en_az(s.pencere(p), s.agiz(p)), -(t + .0100)))
        return Y.cikar(Y.cikar(Y.cikar(t, np.maximum(s.pencere(p), -(t + .0068)), pah=.0016), np.maximum(s.agiz(p), -(t + .0150)), pah=.0016), np.maximum(s.delik(p), -(t + .0170)), pah=.0010)
    def renk(s, yz, kat):
        der, der2, delik = lambda p: yz(p) + .0018, lambda p: yz(p) + (.0075 if kat < 1 else .0088), lambda p: en_az(s.pencere(p), s.agiz(p)); once = [('kuyruk', lambda c, n: s.kuyruk(c) < 0), ('alt', lambda c, n: s.kusak(c) < 0)]
        if kat > 1: return [s.kusak, s.kuyruk, delik], once, [('kara', lambda c, n: (delik(c) < 0) & (yz(c) > -.004))]
        return [s.kusak, s.kuyruk, der, der2, s.yuva], once, [('yuva', lambda c, n: (s.yuva(c) < 0) & (s.ust(c) < -.0028) & (c[:, 2] > .05)), ('yuva', lambda c, n: der(c) < 0), ('kara', lambda c, n: der2(c) < 0)]
    def siper(s, kat):
        ist = s.levha(kat, np.r_[np.arange(.066, .150, .007), np.arange(.150, .265, .012)], pch([(.070, 1.7800), (.112, 1.7665), (.125, 1.7622), (.142, 1.7605), (.170, 1.7603), (.200, 1.7585), (.230, 1.7545), (.262, 1.7490)]), pch([(.070, .0540), (.112, .0535), (.135, .0532), (.160, .0535), (.190, .0545), (.220, .0560), (.262, .0585)]),
            pch([(.070, .1040), (.084, .1015), (.100, .0985), (.125, .0935), (.150, .0880), (.175, .0830), (.205, .0780), (.235, .0735), (.262, .0700)]), pch([(.070, 1.6900), (.084, 1.6950), (.100, 1.6985), (.125, 1.7060), (.150, 1.7155), (.175, 1.7250), (.205, 1.7350), (.235, 1.7430), (.262, 1.7460)]), (.0185, .0215, .0330, .0032), (.108, .134), (.115, .158))
        uc = Y.cokgen('ust', [(-.2, -.2), (.2, -.2), (.2, .2000), (.0760, .2260), (.0640, .2470), (.0480, .2560), (0, .2580), (-.2, .2580)], r=.0015); pen = Y.cokgen('yan', [(.1080, 1.7115), (.1290, 1.7430), (.1500, 1.7455), (.1700, 1.7420), (.1500, 1.7270), (.1280, 1.7155)], r=.002); yar = Y.cokgen('ust', [(.0165, .1390), (.0460, .1330), (.0450, .1560), (.0400, .1640), (.0165, .1700)], r=.002)
        def oy(d, p): d = Y.cikar(np.maximum(d, uc(p)), pen(p)); return Y.cikar(d, np.maximum(yar(p), 1.735 - p[:, 1])) if kat < 2 else d
        return s.plaka(kat, ist, oy, Yazi(None, (0, 1.7575, .2000), (0, 0, 1), .0360, .108, 'siper', 'shellE', True))


# ---------------------------------------------------------------- onsoz: pürüzsüz, toplu kabuk; yanda petekli uzun bıçak pencere, tepede alından enseye inen iki oluk
class Onsoz(Acik):
    """Keskin yüz yoktur: çizgiler olukların ve pencerelerin kenarlarıdır, hepsi alından çıkıp ensede birbirine yaklaşır. Pencerelerin tabanı renkli petektir; kirişler petekle dış yüz arasında durur."""
    C, W, SIRT = (.036, 1.672), .1075, .0026
    UST = [(.1690, 1.6885), (.1726, 1.6965), (.1718, 1.7080), (.1655, 1.7235), (.1545, 1.7385), (.1385, 1.7525), (.1165, 1.7645), (.0890, 1.7735), (.0590, 1.7780), (.0300, 1.7780), (.0010, 1.7735), (-.0270, 1.7645), (-.0530, 1.7505), (-.0745, 1.7320), (-.0910, 1.7100),
           (-.1000, 1.6880), (-.1020, 1.6600), (-.0940, 1.6100), (-.0600, 1.5700), (0, 1.5500), (.0800, 1.5550), (.1350, 1.5900), (.1600, 1.6300), (.1680, 1.6650)]
    ALT = [(.1690, 1.6885), (.1726, 1.6965), (.1718, 1.7080), (.1655, 1.7235), (.1530, 1.7370), (.1300, 1.7500), (.0890, 1.7610), (.0300, 1.7640), (-.0100, 1.7570), (-.0480, 1.7400), (-.0720, 1.7200), (-.0855, 1.7010), (-.0905, 1.6840), (-.0890, 1.6640), (-.0680, 1.6110),
           (-.0560, 1.5830), (0, 1.5500), (.0800, 1.5550), (.1350, 1.5900), (.1600, 1.6300), (.1680, 1.6650)]
    ETEK = [(-.13, 1.6120), (-.0720, 1.6140), (-.0600, 1.6115), (-.0270, 1.6160), (-.0110, 1.6250), (.0085, 1.6470), (.0225, 1.6550), (.0600, 1.6610), (.1690, 1.6885), (.20, 1.6963)]
    KUSAK = [(-.20, 1.7060), (-.0950, 1.7030), (-.0600, 1.6990), (-.0100, 1.6955), (.0400, 1.6935), (.0800, 1.6920)], [(.0520, 1.6500), (.0520, 1.50), (-.20, 1.50)]
    YUVA = [(.0820, 1.6965), (.1020, 1.7210), (.1200, 1.7480), (.1345, 1.7760), (.170, 1.83), (.32, 1.83), (.32, 1.7480), (.2550, 1.7500), (.2300, 1.7480), (.2020, 1.7400), (.1720, 1.7285), (.1480, 1.7165), (.1240, 1.7055), (.1030, 1.6990)]
    BOSLUK = Hiz.BOSLUK
    BICAK = [(.1080, 1.7450), (.0800, 1.7500), (.0400, 1.7500), (.0000, 1.7435), (-.0350, 1.7310), (-.0700, 1.7110)], [(-.0660, 1.7070), (-.0200, 1.7050), (.0200, 1.7065), (.0600, 1.7085), (.0880, 1.7095)]  # uzun pencerenin üst ve alt kenarı
    KIRIS = [(.0480, 1.6950), (.0570, 1.6950), (.0980, 1.7620), (.0880, 1.7620)], [(-.0080, 1.6900), (.0010, 1.6900), (.0370, 1.7600), (.0270, 1.7600)]
    TEPE = [(.0195, .1200), (.0370, .1130), (.0375, .0760), (.0195, .0830)], [(.0195, .0700), (.0375, .0630), (.0345, .0210), (.0185, .0280)], [(.0182, .0150), (.0335, .0080), (.0270, -.0400), (.0155, -.0460)]
    ALIN = [(.0060, 1.6995), (.0330, 1.7003), (.0375, 1.7185), (.0060, 1.7200)], [(.0425, 1.7008), (.0700, 1.7025), (.0775, 1.7160), (.0475, 1.7185)]
    ENSE = [(.0080, 1.7500), (.0720, 1.7500), (.0680, 1.6960), (.0480, 1.6870), (.0080, 1.6850)],
    YANAK = [(-.0060, 1.6610), (-.0560, 1.6630), (-.0700, 1.6530), (-.0180, 1.6490)],  # alt kabukta bıçağın küçüğü
    OMURGA = [(-.02, 1.7600), (.0110, 1.7600), (.0085, 1.7000), (.0190, 1.6800), (.0130, 1.6300), (-.02, 1.6300)]
    VIDA = (.0985, 1.7070)
    YOL = [(-.10, 1.6790), (-.055, 1.6840), (-.005, 1.6850), (.035, 1.6760), (.072, 1.6600), (.105, 1.6435)]
    MAL = {'govde': ('shell', None), 'sirt': ('shellD', None), 'alt': ('shellB', None), 'kiris': ('shell', None), **Acik.MAL}

    def __init__(s):
        k = lambda X, R: (X ** 2.25 + R ** 2.25) ** (1 / 2.25); s.ust, s.alt = kutle(s.UST, s.C, s.W, k, keskin=(0,)), kutle(s.ALT, s.C, s.W - .0004, k, keskin=(0, 13, 14)); s.ic((1, 8))
        s.kusak = Y.cokgen('yan', np.vstack([Y.cizgi(s.KUSAK[0]), s.KUSAK[1]]), ham=True); s.yuva, s.iz = Y.cokgen('yan', s.YUVA, ham=True), Y.cokgen('yan', Y.halka(s.YUVA), ham=True); s.bicak = Y.cokgen('yan', np.vstack([Y.cizgi(s.BICAK[0]), Y.cizgi(s.BICAK[1])]), r=.0025)
        s.kiris, s.tepe, s.alin, s.ense, s.yanak = cok('yan', s.KIRIS), cok('ust', s.TEPE), cok('on', s.ALIN), cok('on', s.ENSE), cok('yan', s.YANAK); s.omurga = Y.cokgen('on', s.OMURGA, r=.0015)
        s.oluk = Y.cokgen('ust', np.vstack([Y.cizgi([(.0165, .200), (.0165, .100), (.0165, .0500), (.0160, .0100), (.0120, -.0800)]), Y.cizgi([(.0230, -.0800), (.0330, -.0200), (.0395, .0400), (.0405, .1000), (.0400, .200)])]), r=.002)
        s.yazi = {'arka': Yazi(s.ust, (0, 1.7340, -.0850), (0, 1, .4), .024, .0191, 'arka', 'shellD', True), 'yan': Yazi(s.alt, (.106, 1.6790, -.0100), (0, 1, .06), .060, .0191, 'yan', 'shellB')}
    tepeler = lambda s, p: np.maximum(s.tepe(p), 1.70 - p[:, 1])
    agiz = lambda s, p: en_az(np.maximum(s.alin(p), .10 - p[:, 2]), en_cok(s.ense(p), p[:, 2] + .02, s.kusak(p) - .0008), s.yanak(p))
    def yuzey(s, p, kat=0):
        y = p[:, 1]; u = s.ust(p)
        if kat < 2: u = np.maximum(u, -np.maximum(s.yuva(p), -(u + .0046)))
        if kat < 2: u = u + (.0048 if kat < 1 else .0036) * np.clip(-np.maximum(s.oluk(p), 1.70 - y) / .0035, 0, 1)
        a = s.alt(p) - (.0022 * np.clip(-np.maximum(s.omurga(p), p[:, 2] + .03) / .0024, 0, 1) if kat < 2 else 0); return np.minimum(np.maximum(u, -s.kusak(p) * .95), a)
    def oy(s, t, p, kat):
        if kat > 1: return t
        if kat: return Y.cikar(t, np.maximum(en_az(s.bicak(p), s.tepeler(p), s.agiz(p)), -(t + .0070)))
        d = Y.cikar(t, np.maximum(s.bicak(p), -(t + .0024)), pah=.0014); d = Y.cikar(d, en_cok(s.bicak(p) + .0022, -s.kiris(p), -(t + .0090)), pah=.0008)
        return Y.cikar(d, np.maximum(en_az(s.tepeler(p), s.agiz(p)), -(t + .0090)), pah=.0014)
    def renk(s, yz, kat):
        delik = lambda p: en_az(s.bicak(p), s.tepeler(p), s.agiz(p)); once = [('sirt', lambda c, n: (s.oluk_ic(c) < 0)), ('alt', lambda c, n: s.kusak(c) < 0)]; a, b = lambda p: yz(p) + .0016, lambda p: yz(p) + (.0076 if kat < 1 else .0058); taban = lambda c, n: b(c) < 0; ust = lambda c, n: s.tepeler(c) < .002
        if kat > 1: return [s.kusak, s.oluk_ic, delik], once, [('petek', lambda c, n: (delik(c) < 0) & (yz(c) > -.004)), ('petekust', lambda c, n: (s.tepeler(c) < 0) & (yz(c) > -.004))]
        return [s.kusak, s.oluk_ic, a, b, s.yuva], once, [('yuva', lambda c, n: (s.yuva(c) < 0) & (s.ust(c) < -.0028) & (c[:, 2] > .05)), ('yuva', lambda c, n: (a(c) < 0) & ((s.bicak(c) < .001) | (delik(c) < .001))), ('kiris', lambda c, n: (s.bicak(c) < 0) & (s.kiris(c) < .0004) & (yz(c) > -.0034) & ((n * Y.birim(Y._egim(s.ust, c, 1e-3))).sum(1) > .8)), ('petek', taban), ('petekust', lambda c, n: taban(c, n) & ust(c, n))]
    oluk_ic = lambda s, p: np.maximum(np.abs(p[:, 0]) - np.interp(p[:, 2], (-.08, .01, .05, .2), (.0120, .0160, .0165, .0165)), 1.70 - p[:, 1])  # iki oluğun arasındaki sırt
    def siper(s, kat):
        ist = s.levha(kat, np.r_[np.arange(.070, .154, .007), np.arange(.154, .257, .0115)], pch([(.070, 1.7780), (.110, 1.7680), (.126, 1.7650), (.145, 1.7665), (.170, 1.7685), (.200, 1.7675), (.230, 1.7635), (.256, 1.7580)]), pch([(.070, .0560), (.112, .0555), (.140, .0550), (.170, .0550), (.200, .0555), (.256, .0580)]),
            pch([(.070, .1050), (.085, .1025), (.103, .0985), (.125, .0940), (.150, .0885), (.175, .0835), (.205, .0780), (.235, .0730), (.256, .0700)]), pch([(.070, 1.6920), (.085, 1.6960), (.103, 1.6985), (.125, 1.7060), (.150, 1.7175), (.175, 1.7300), (.205, 1.7420), (.235, 1.7510), (.256, 1.7540)]), (.0160, .0195, .0390, .0026), (.112, .138), (.118, .160), karin=.0060)
        uc = Y.cokgen('ust', [(-.2, -.2), (.2, -.2), (.2, .1980), (.0745, .2240), (.0620, .2420), (.0450, .2500), (0, .2520), (-.2, .2520)], r=.0015); yar = Y.cokgen('ust', [(.0195, .1420), (.0385, .1380), (.0370, .1640), (.0195, .1760)], r=.003); pen = Y.cokgen('yan', [(.1180, 1.7170), (.1340, 1.7440), (.1560, 1.7490), (.1700, 1.7470), (.1480, 1.7300)], r=.004)
        def oy(d, p): d = Y.cikar(np.maximum(d, uc(p)), pen(p)); return Y.cikar(d, np.maximum(yar(p), 1.735 - p[:, 1])) if kat < 2 else d
        return s.plaka(kat, ist, oy, Yazi(None, (0, 1.7675, .1960), (0, 0, 1), .0310, .093, 'siper', 'shellE', True))


# ---------------------------------------------------------------- çene kayışı ve kadran
def kayislar(p, Kf, on=(62, 1.6700), arka=(134, 1.6300), kulak=(77, 1.5790), en=.0135):
    """Önden ve arkadan inen iki kol kulağın altındaki sürgüde birleşir; tek kayış çenenin altından geçer, yassı mıknatıslı tokası solda."""
    d = K.Dokuma(Kf); at = lambda q, o=.0024: Kf.P(np.radians(q[0]), q[1], o); sr = at(kulak, .0028); A, B_, C = d.yol([at(on), at((70, 1.6250)), sr]), d.yol([at(arka), at((110, 1.5980)), sr]), d.yol([sr, at((62, 1.5550)), np.array([.034, 1.5250, .088]), np.array([0, 1.5105, .0960])], 41)
    for keep, n in ((1, (6, 6, 10)), (7, (4, 4, 6)), (5, (3, 3, 4))): [d.serit(p, q, en, k, keep, orta=o, kal=.0014) for q, k, o in zip((A, B_, C), n, (False, False, True))]
    yer = lambda P: (lambda q: Y.birim(d.S.carry(d.S.N, q[1], q[2]))[0])(d.S.near(P[None])); [K.kutu(p, sr + yer(sr) * .0010, C[4] - A[-5], yer(sr), (.0100, .0175, .0034), 'buckle', k, .0010) for k in (1, 7)]; k = int(len(C) * .60); [K.kutu(p, C[k] + yer(C[k]) * .0010, C[k + 1] - C[k - 1], yer(C[k]), (.0270, .0170, .0052), 'buckle', j, .0022, False) for j in (1, 7)]
def pul(p, c, n, r, keep, m, mat='vida', kal=.0012):
    """Yüzeye gömülü yassı vida başı."""
    ex = Y.birim(np.cross(n, [0, 1., 0])); ey = np.cross(n, ex); a = np.linspace(0, 2 * np.pi, m + 1)[:-1]; o = ex * np.cos(a)[:, None] + ey * np.sin(a)[:, None]; T = np.array([(0, j, j + 1) for j in range(1, m - 1)]); U = c + n * kal + o * r * .84
    if m > 8: p.add(K.strip([c - n * .001 + o * r, U], [o, o + n], True), 'plastic', keep, w='head')
    p.add((U, np.tile(n, (m, 1)), T if np.cross(U[1] - U[0], U[2] - U[0]) @ n > 0 else T[:, ::-1]), mat, keep, w='head')
def kadran(p, c, n, r=.0122):
    """Ensedeki sıkma kadranı: çentikli çevre, renkli kapak."""
    c, n = np.array(c, float), Y.birim(np.array(n, float)); ex = np.array([1., 0, 0]); ey = np.cross(n, ex)
    for keep, m, tir in ((1, 20, .0010), (7, 9, 0)):
        a = np.linspace(0, 2 * np.pi, m + 1)[:-1]; h = lambda rr, z, k=0: c + n * z + (ex * np.cos(a)[:, None] + ey * np.sin(a)[:, None]) * (rr - k * (np.arange(m) % 2))[:, None]; o = ex * np.cos(a)[:, None] + ey * np.sin(a)[:, None]; up = np.tile(n, (m, 1))
        A, B_, D, E = h(r, -.0060, tir), h(r, .0040, tir), h(r * .84, .0054), h(r * .80, .0046); p.add(K.strip([A, B_], [o, o], True), 'plastic', keep, w='head'); p.add(K.strip([B_, D], [o * .5 + up, o * .3 + up], True), 'plastic', keep, w='head'); T = np.array([(0, j, j + 1) for j in range(1, m - 1)]); p.add((E, up, T if np.cross(E[1] - E[0], E[2] - E[0]) @ n > 0 else T[:, ::-1]), 'vida', keep, w='head')


# ---------------------------------------------------------------- parçalar
MODEL = {'hiz': Hiz, 'onsoz': Onsoz}
#           düzey: keep, alan sadeliği, ızgara, kabuk üçgeni, siperlik ızgarası, üçgeni
SERI = ((1, 0, .0016, 2640, .0013, 640), (7, 1, .0020, 940, .0016, 300), (5, 2, .0026, 290, .0018, 64))
def kask(H, ad):
    s = MODEL[ad](); p = SPart(ad, H.rig); p.opt = {'ilk': 1, 'scale': .02, 'floor': .06, 'floors': {**K.TABAN, 'shellE': .45, 'liner': .25, 'plastic': .3, 'dark': 0}, 'alone': True, 'own': True}; Kf = yuz.Kafa(yuz.biciml(H))
    for keep, kat, h, n, hs, ns in SERI:
        ada = (6e-6, 2e-5, 6e-5)[kat]; dok(p, keep, s.kabuk(kat), n, h, ada=ada)
        if hasattr(s, 'siper'): dok(p, keep, s.siper(kat), ns, hs, ada=ada, dikis=(.6, 3, 20)[kat])
    if hasattr(s, 'siper'): s.ek(p)
    kayislar(p, Kf); kadran(p, (0, 1.6060, -.0600), (0, -.12, -1)); return p
def kayis(H, ad): p = SPart(ad + '.kayis', H.rig); p.opt = {'ilk': 1, 'scale': [.3, .3, .2, .2], 'floor': .3, 'alone': True, 'own': True}; s = MODEL[ad](); return K.kayis(p, lambda q: s.yuzey(q, 2) - s.SIRT * (1 - Y.yumrampa(np.abs(q[:, 0]), .020, .062)) * (q[:, 2] < 0), s.YOL, KULAK, KH, .0020)  # ensede kabarık sırtın üstünden gerilir
PARTS = {k: (lambda H, k=k: kask(H, k)) for k in MODEL} | {k + '.kayis': (lambda H, k=k: kayis(H, k)) for k in MODEL}
KAYNAK = ('jf/heykel.py', 'gear/kabuk.py', 'gear/gozluk.py', 'gear/yuz.py', 'human/yuz.npz')
META = {'ilk': 1, 'kare': KARE, 'kayis': K.KAYIS}
SKIN = True
