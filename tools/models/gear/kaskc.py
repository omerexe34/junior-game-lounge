"""Açık kasklar: hiz (köşeli yarış kabuğu), onsoz (petekli), mahalle (sade kabuk) ve üstlerinden geçen gözlük kayışları; bere ve kep. Hepsi 'head' kemiğine bağlı (docs/MODELLER.md "Kask").
Kabuk ve siperlik işaretli alanla yontulur (jf/heykel.py): kütle, üstüne düz yüzler, kanallar, pencereler; boya sınırı ağdan bölünür. Her düzey kendi alanından çıkar: uzakta ayrıntı silinir, silüet ve büyük çizgiler kalır.
Oturuş: ön kenar kaşın üç parmak üstünde (y 1.6885; gözlük çerçevesi 1.685), kenar kulağın üstünden geçer, ensede iner. Kabuk boyalı keskin kenarla biter; köpük ve yastık içeridedir.
Kare (0..1), JS: src/models/gear/kaskc.js. Sol alt köşe boş kalır: resimsiz köşeler oradan saydam okur."""
import numpy as np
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
    """Kabuğun üstünde yazı karesi: ortası c, yukarısı 'yukari', en x boy (m); atlastaki yeri kare. orta: x = 0'ı aşan tek kare, yoksa iki yanda ayrı okunur (ikisi de düz)."""
    def __init__(s, f, c, yukari, en, boy, kare, orta=False):
        c = np.array([c], float); s.orta = orta; n = Y.birim(Y._egim(f, c, 1e-3))[0]; c = c - f(c)[:, None] * n
        if orta: c[0, 0] = n[0] = 0; n = Y.birim(n)
        g = np.array(yukari, float); g = Y.birim(g - n * (g @ n)); s.c, s.n, s.g, s.e, s.en, s.boy, s.kare = c[0], n, g, np.cross(g, n), en, boy, kare
    def yer(s, p): q = p - s.c; return q @ s.e, q @ s.g, q @ s.n
    def alan(s, p): u, v, w = s.yer(np.column_stack([np.abs(p[:, 0]), p[:, 1:]])); return en_cok(np.abs(u) - s.en / 2, np.abs(v) - s.boy / 2, np.abs(w) - .02)
    def uv(s, p):
        q = p if s.orta else np.column_stack([np.abs(p[:, 0]), p[:, 1:]]); u, v, _ = s.yer(q); u = u / s.en; u = u if s.orta else np.where(p[:, 0] > 0, u, -u); x, y, w, h = s.kare; return np.stack([x + np.clip(u + .5, 0, 1) * w, y + np.clip(v / s.boy + .5, 0, 1) * h], 1)
en_cok = lambda *a: np.max(a, 0)
BOS = (.006, .006)  # resimsiz köşelerin baktığı saydam yer
AGIR = {'ic': .03, 'kara': .45, 'yuva': .7}  # sadeleşirken önemi az etiketler: üçgen dış yüze kalsın


def dok(p, keep, is_, hedef, h, aci=20, ada=9e-6):
    """Bir düzeyi kurar. is_: alan, kutu (alt, üst köşe), kes (boya sınırları), boya [(ad, koşul(c, n))], at (atılacak yüzün koşulu(c, n)), mal {ad: (malzeme, uv işlevi ya da None)}. hedef: iki yarının toplam üçgeni. ada: bundan küçük boya parçası komşusuna katılır (m2)."""
    f = is_['alan']; v, t = Y.kontur(f, *is_['kutu'], h); m = np.zeros(len(t), int)
    for g in is_['kes']: v, t, m = Y.bol(v, t, g, m)
    ad = list(is_['mal']); c = v[t].mean(1); gn = Y.birim(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])); n = Y.birim(Y._egim(f, c, 3e-4)); k = (n * gn).sum(1) < .3; n[k] = gn[k]
    for a, kosul in is_['boya']: m[kosul(c, n)] = ad.index(a)
    w = np.clip(Y.gorunen(v, t, (), 40) / .35, .10, 1) * np.array([AGIR.get(a, 1) for a in ad])[m]; k = ~is_['at'](c, n) if 'at' in is_ else np.ones(len(t), bool)  # az görünen yüz sadeleşirken az sayılır
    v2, t2 = Y.derle(v, t[k]); V, T, M = Y.sade(v2, t2, Y.ada(v2, t2, m[k], ada), hedef // 2, w[k]); P, N = Y.yonler(V, T, v, t, n, aci=aci); X, N, T, M = Y.ayna(P, N, np.arange(len(P)).reshape(-1, 3), np.repeat(M, 3))
    for i, a in enumerate(ad):
        q = M[T[:, 0]] == i
        if not q.any(): continue
        u, j = np.unique(T[q], return_inverse=True); mat, uv = is_['mal'][a]; p.add((X[u], N[u], j.reshape(-1, 3)), mat, keep, w='head', uv=np.tile(BOS, (len(u), 1)) if uv is None else uv(X[u]))


# ---------------------------------------------------------------- hiz: kama sırt, omuzdan siperliğe süren kırık, büyük yatık pencereler
KARE = {'arka': (.030, .84, .455, .145), 'yan': (.515, .84, .455, .145), 'kucuk': (.200, .765, .455, .060), 'siper': (.030, .40, .140, .42)}
KAL = .0034  # siperlik kalınlığı
class Hiz:
    """Üst kabuk (UST) alt kabuğun (ALT) üstüne kuşak çizgisinde biner, arkada kanat olur. Yandaki bütün eğik çizgiler (siperliğin arka kenarı, pencere kirişi, kuyruk rengi, kuşağın önü) birbirine koşuttur."""
    C, W = (.036, 1.672), .1085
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

    def __init__(s):
        k = omuz(2.35, (.50, .952), (.955, .335)); s.ust, s.alt = kutle(s.UST, s.C, s.W, k, keskin=(0,)), kutle(s.ALT, s.C, s.W - .0010, k, keskin=(0, 13, 14)); e = Y.cizgi(s.ETEK, keskin=(1, 8)); s.etek = Y.cokgen('yan', np.vstack([e, [(.30, 1.6965), (.30, 1.40), (-.20, 1.40), (-.20, 1.6000)]]), ham=True)
        s.kusak = Y.cokgen('yan', np.vstack([Y.cizgi(s.KUSAK[0]), s.KUSAK[1]]), ham=True); s.yuva, s.iz = Y.cokgen('yan', s.YUVA, ham=True), Y.cokgen('yan', Y.halka(s.YUVA), ham=True); s.bosluk = Y.govde(s.BOSLUK, (.045, 1.665), .0835, 2.05); s.kanal = Y.cokgen('ust', [(.0085, .200), (.0400, .200), (.0415, .0500), (.0375, -.0200), (.0290, -.0450), (.0085, -.0580)], r=.002)
        s.yan, s.yan_i, s.tepe, s.tepe_i, s.alin, s.ense = cok('yan', s.YAN), cok('yan', s.YAN_I), cok('ust', s.TEPE), cok('ust', s.TEPE_I), cok('on', s.ALIN), cok('on', s.ENSE); s.yanak, s.omurga = cok('yan', s.YANAK), Y.cokgen('on', s.OMURGA, r=.0015); s.centik = Y.cokgen('on', [(-.03, 1.6215), (.0150, 1.6215), (.0235, 1.6150), (.0290, 1.5900), (-.03, 1.5900)], r=.004)
        s.kuyruk = lambda p: p[:, 2] - .0212 - (p[:, 1] - 1.716) * .71; s.yazi = {'arka': Yazi(s.ust, (0, 1.7425, -.0800), (0, 1, .4), .060, .0191, KARE['arka'], True), 'yan': Yazi(s.alt, (.106, 1.6850, -.0080), (0, 1, .10), .060, .0191, KARE['yan'])}
    pencere = lambda s, p: en_az(s.yan(p), np.maximum(s.tepe(p), 1.70 - p[:, 1]))
    delik = lambda s, p: en_az(s.yan_i(p), np.maximum(s.tepe_i(p), 1.70 - p[:, 1]))
    agiz = lambda s, p: en_az(np.maximum(s.alin(p), .10 - p[:, 2]), en_cok(s.ense(p), p[:, 2] + .02, s.kusak(p) - .0008), s.yanak(p))
    def yuzey(s, p, kat=0):
        """Delik açılmadan önceki dış yüz."""
        z, y = p[:, 2], p[:, 1]; u = s.ust(p)
        if kat < 2: u = np.maximum(u, -np.maximum(s.yuva(p), -(u + .0046)))
        if kat < 1: u = u + .0032 * np.clip(-np.maximum(s.kanal(p), 1.71 - y) / .0030, 0, 1)
        a = s.alt(p) - (.0026 * np.clip(-np.maximum(s.omurga(p), z + .03) / .0024, 0, 1) if kat < 2 else 0); return np.minimum(np.maximum(u, -s.kusak(p) * .95), a)
    def kabuk(s, kat):
        yz = lambda p: s.yuzey(p, kat); taban = (.0170, .0100, 0)[kat]
        def alan(p):
            t = yz(p); d = t
            if kat < 1: d = Y.cikar(d, np.maximum(s.pencere(p), -(t + .0068)), pah=.0016); d = Y.cikar(d, np.maximum(s.agiz(p), -(t + .0150)), pah=.0016); d = Y.cikar(d, np.maximum(s.delik(p), -(t + taban)), pah=.0010)
            elif kat < 2: d = Y.cikar(d, np.maximum(en_az(s.pencere(p), s.agiz(p)), -(t + taban)))
            return en_cok(d, -s.etek(p), -np.maximum(s.centik(p), p[:, 2] + .03), -s.bosluk(p))
        der = lambda p: yz(p) + .0018; der2 = lambda p: yz(p) + (.0075 if kat < 1 else .0088); alti = lambda p: en_az(s.etek(p), np.maximum(s.centik(p), p[:, 2] + .03)); y = s.yazi if kat < 2 else {}; bos = None
        boya = [('kuyruk', lambda c, n: s.kuyruk(c) < 0), ('alt', lambda c, n: s.kusak(c) < 0)] + [(k, lambda c, n, q=q: (q.alan(c) < 0) & (n @ q.n * (1 if q.orta else 1) > .3)) for k, q in y.items()]
        if kat < 2: boya += [('yuva', lambda c, n: (s.yuva(c) < 0) & (s.ust(c) < -.0028) & (c[:, 2] > .05)), ('yuva', lambda c, n: der(c) < 0), ('kara', lambda c, n: der2(c) < 0)]
        else: boya += [('kara', lambda c, n: (en_az(s.pencere(c), s.agiz(c)) < 0) & (yz(c) > -.004))]
        boya += [('ic', lambda c, n: (alti(c) < .0004) & (yz(c) < -.0012)), ('ic', lambda c, n: s.bosluk(c) < .0015)]; tavan = lambda p: p[:, 1] - 1.6700 - .22 * p[:, 2]  # uzakta kaskın içinden yalnız kenara yakın halka kalır
        return dict(alan=alan, **({'at': lambda c, n: (tavan(c) > 0) & (s.bosluk(c) < .0015)} if kat else {}), kutu=((0, 1.59, -.125), (.12, 1.795, .185)), kes=[s.kusak, s.kuyruk] + [lambda p: np.maximum(tavan(p), s.bosluk(p) - .003)] * (kat > 0) + ([der, der2, s.yuva] if kat < 2 else [lambda p: en_az(s.pencere(p), s.agiz(p))]) + [q.alan for q in y.values()], boya=boya, mal={'govde': ('shell', bos), 'kuyruk': ('shellD', bos), 'alt': ('shellB', bos), 'yuva': ('shellC', bos), 'kara': ('dark', bos), 'ic': ('liner', bos), **{k: ({'arka': 'shellD', 'yan': 'shellB'}[k], q.uv) for k, q in y.items()}})
    # ---- siperlik: z istasyonlarında kesit; kökte kabuğun yüzünü sürdürür, sonra düzleşir. Omuz kırığı siperliğin katına, kanallar köküne bağlanır
    def istasyon(s, kat):
        yc = pch([(.070, 1.7800), (.112, 1.7665), (.125, 1.7622), (.142, 1.7605), (.170, 1.7603), (.200, 1.7585), (.230, 1.7545), (.262, 1.7490)]); xk = pch([(.070, .0540), (.112, .0535), (.135, .0532), (.160, .0535), (.190, .0545), (.220, .0560), (.262, .0585)])
        xe = pch([(.070, .1040), (.084, .1015), (.100, .0985), (.125, .0935), (.150, .0880), (.175, .0830), (.205, .0780), (.235, .0735), (.262, .0700)]); ye = pch([(.070, 1.6900), (.084, 1.6950), (.100, 1.6985), (.125, 1.7060), (.150, 1.7155), (.175, 1.7250), (.205, 1.7350), (.235, 1.7430), (.262, 1.7460)]); pay = -KAL / 2 if kat < 2 else .0010; out = []  # uzakta kabukta çukur yoktur: levha üste oturur
        for z in np.r_[np.arange(.066, .150, .007), np.arange(.150, .265, .012)]:
            k, e, yt, yb = float(xk(z)), float(xe(z)), float(yc(z)), float(ye(z)); wt, wf = 1 - float(ara(z, .108, .134)), 1 - float(ara(z, .115, .158)); kh = 0 if kat else .0032 * float(ara(z, .128, .150)); ky = yt - .0030
            L = [(0, yt), (.0185, yt), (.0215, yt + kh), (.0330, yt + kh * .8), (k, ky)] + [(k + (e - k) * t + b * .8, ky + (yb - ky) * t + b * .6) for t, b in ((.25, .0022), (.5, .0044), (.75, .0024), (1., 0))]; P = []
            for i, (x, y) in enumerate(L):
                if i <= 4: P.append((x, y * (1 - wt) + (float(ust_y(s.ust, z, x, pay)[0]) if wt > 0 else y) * wt)); y0 = P[-1][1]
                else: yy = y0 + (yb - y0) * (i - 4) / 4; P.append((x * (1 - wf) + (float(Y.en(s.ust, [z], [yy], pay, b=.13)[0]) if wf > 0 else x) * wf, y * (1 - wf) + yy * wf))
            out.append((z, P))
        return out
    def siper(s, kat):
        yap = Y.yaprak(s.istasyon(kat), KAL if kat < 2 else .0042); uc = Y.cokgen('ust', [(-.2, -.2), (.2, -.2), (.2, .2000), (.0760, .2260), (.0640, .2470), (.0480, .2560), (0, .2580), (-.2, .2580)], r=.0015); pen = Y.cokgen('yan', [(.1080, 1.7115), (.1290, 1.7430), (.1500, 1.7455), (.1700, 1.7420), (.1500, 1.7270), (.1280, 1.7155)], r=.002); yar = Y.cokgen('ust', [(.0165, .1390), (.0460, .1330), (.0450, .1560), (.0400, .1640), (.0165, .1700)], r=.002)
        def alan(p):
            d = Y.kes(yap(p), s.iz(p) + .0007, pah=.0006 if kat < 1 else 0); d = np.maximum(d, uc(p)); d = Y.cikar(d, pen(p))
            if kat < 2: d = Y.cikar(d, np.maximum(yar(p), 1.735 - p[:, 1]))
            return d
        q = Yazi(lambda p: p[:, 1] - 1.7575, (0, 1.7575, .2000), (0, 0, 1), .0360, .108, KARE['siper'], True); q.n = np.array([0, 1., 0]); y = {'yazi': q} if kat < 2 else {}
        dis = lambda c, n: (n * (c - [0, 1.640, .040])).sum(1) < 0  # altta kalan yüz
        return dict(alan=alan, **({'at': lambda c, n: dis(c, n) | (kat > 1) & ((n * Y.birim(Y._egim(yap, c, 3e-4))).sum(1) < .75)} if kat else {}), kutu=((0, 1.68, .060), (.115, 1.79, .270)), kes=[k.alan for k in y.values()], boya=[('yazi', lambda c, n: (q.alan(c) < 0) & (n[:, 1] > .3))] * bool(y) + [('alt', dis)], mal={'ust': ('shellE', None), 'yazi': ('shellE', q.uv), 'alt': ('plastic', None)})
    def ek(s, p):
        c = np.array([[0, s.VIDA[1], s.VIDA[0]]]); c[0, 0] = Y.en(s.ust, [s.VIDA[0]], [s.VIDA[1]], .0002, b=.13)[0]; n = Y.birim(Y._egim(s.ust, c, 1e-3))[0]
        for i in (1, -1): [pul(p, c[0] * [i, 1, 1], n * [i, 1, 1], .0052, k, m) for k, m in ((1, 12), (7, 6))]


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
MODEL = {'hiz': Hiz}
#           düzey: keep, alan sadeliği, ızgara, kabuk üçgeni, siperlik ızgarası, üçgeni
SERI = ((1, 0, .0016, 2640, .0013, 640), (7, 1, .0020, 940, .0016, 300), (5, 2, .0026, 290, .0018, 64))
def kask(H, ad):
    s = MODEL[ad](); p = SPart(ad, H.rig); p.opt = {'ilk': 1, 'scale': .02, 'floor': .06, 'floors': {**K.TABAN, 'shellE': .45, 'liner': .25, 'plastic': .3, 'dark': 0}, 'alone': True, 'own': True}; Kf = yuz.Kafa(yuz.biciml(H))
    for keep, kat, h, n, hs, ns in SERI:
        ada = (6e-6, 2e-5, 6e-5)[kat]; dok(p, keep, s.kabuk(kat), n, h, ada=ada)
        if hasattr(s, 'siper'): dok(p, keep, s.siper(kat), ns, hs, ada=ada)
    if hasattr(s, 'ek'): s.ek(p)
    kayislar(p, Kf); kadran(p, (0, 1.6060, -.0600), (0, -.12, -1)); return p
def kayis(H, ad): p = SPart(ad + '.kayis', H.rig); p.opt = {'ilk': 1, 'scale': [.3, .3, .2, .2], 'floor': .3, 'alone': True, 'own': True}; s = MODEL[ad](); return K.kayis(p, lambda q: s.yuzey(q, 2), s.YOL, KULAK, KH, .0020)
Hiz.YOL = [(-.10, 1.6790), (-.055, 1.6850), (-.005, 1.6860), (.035, 1.6770), (.072, 1.6600), (.105, 1.6435)]
PARTS = {k: (lambda H, k=k: kask(H, k)) for k in MODEL} | {k + '.kayis': (lambda H, k=k: kayis(H, k)) for k in MODEL}
KAYNAK = ('jf/heykel.py', 'gear/kabuk.py', 'gear/gozluk.py', 'gear/yuz.py', 'human/yuz.npz')
META = {'ilk': 1, 'kare': KARE, 'kayis': K.KAYIS}
SKIN = True
