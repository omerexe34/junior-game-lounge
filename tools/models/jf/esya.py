"""İnsanların eldekileri, sırttakileri ve üstlerine giydikleri: az üçgenli, elle kurulmuş biçimler. Yerleri şablon gövdededir (orgu.Sablon): kök köşesi elin, göğsün ya da başın yüzeyindedir, bu yüzden eşya her bedende aynı yerde durur ve o kemikle birlikte döner.
Renkleri 'esya' karosundan gelir (HUCRE: ad -> hücre); yuva verilirse kişinin rengiyle çarpılır. Her işlev Insan nesnesine parçalarını ekler (insanyap.Insan.ekle)."""
import numpy as np
from .mesh import unit
from .orgu import BAS, EL, GOVDE, Izgara
from .kumasboya import HUCRE

rad = np.radians
ON_L, ON_R, GOGUS, BASK = 4, 6, 1, 2
def orta(V, T): return V[np.unique(T)].mean(0)
class Kur:
    """Bir kemiğe bağlı sert parçalar. kok: yüzeydeki kök noktası, bolge: büyüme ölçüsü."""
    def __init__(s, I, kemik, kok, bolge, grup='esya', ag='hep'): s.I, s.S, s.k, s.b, s.g = I, I.S, kemik, bolge, grup; s.h = I.S.yakin(kok, ag)
    def koy(s, p): i = s.S.ekle(s.h, d=tuple(np.asarray(p, float) - s.h[2]), bolge=s.b); s.S.w[i] = np.eye(13)[s.k]; return i
    def uv(s, ad): x0, y0, x1, y1 = HUCRE[ad]; return lambda u, v: (x0 + (x1 - x0) * u, y0 + (y1 - y0) * v)
    def ekle(s, g, kad, renk, yuva=0, parlak=.1, yon=orta): s.I.ekle(s.g, g, kad, 'esya', yuva, parlak, sis=False, yon=yon)
    def kutu(s, c, h, renk, eks=np.eye(3), yuva=0, parlak=.1, kad=2, yuz=None, dar=1.):
        """Keskin köşeli kutu: 12 üçgen. eks: satırları üç eksen, h: yarı boylar, dar: alt yüzün daralması, yuz: {yüz sırası: hücre}. kad: kaç kademede görünür."""
        c, h = np.array(c, float), np.array(h, float)
        for i in range(3):
            for d in (1, -1):
                p, q = np.eye(3)[(i + 1) % 3], np.eye(3)[(i + 2) % 3] * d; m = np.eye(3)[i] * d; K = lambda x, y: (m + p * x + q * y) * h * (lambda z: [z, 1, z])(dar if (m + p * x + q * y)[1] < 0 else 1.); ad = (yuz or {}).get((i, d), renk); f = s.uv(ad)
                s.ekle(Izgara([[s.koy(c + K(x, y) @ eks) for x in (-1, 1)] for y in (-1, 1)], [[f(x, y) for x in (0, 1)] for y in (0, 1)], ayna=0), [(None, None) if k < kad else None for k in range(4)], ad, yuva, parlak, yon=lambda V, T, c=c: s.merkez(V, T, m @ eks))
    def merkez(s, V, T, n): return V[T].mean(1) - n * .01
    def torna(s, o, eks, prof, n, renk, yuva=0, parlak=.1, kad=((None, 1), (None, 2)), basik=1., on=(0, 0, 1)):
        """prof: [(yarıçap, boy)...]. kad: kademe başına (satırlar, sütun adımı) ya da None."""
        e = unit(np.array(eks, float)); f = unit(np.array(on, float) - e * (np.array(on, float) @ e)) if abs(e @ np.array(on, float)) < .95 else unit(np.cross(e, [1, 0, 0])); q = np.cross(e, f); ids = []; f0 = s.uv(renk)
        for r, t in prof:
            if r < 1e-6: i = s.koy(np.array(o) + e * t); ids.append([i] * (n + 1)); continue
            h = [s.koy(np.array(o) + e * t + (f * np.cos(a) * basik + q * np.sin(a)) * r) for a in np.arange(n) * 2 * np.pi / n]; ids.append(h + [h[0]])
        m = len(prof) - 1; g = Izgara(ids, [[f0(i / n, j / m) for i in range(n + 1)] for j in range(m + 1)], ayna=0); K = [None] * 4
        for k, q in enumerate(kad): K[k] = (q[0], list(range(0, n + 1, q[1])) if q[1] > 1 else None) if q else None
        s.ekle(g, K, renk, yuva, parlak)
    def boru(s, P, r, n, renk, yuva=0, parlak=.1, kad=2, uc=False):
        """Yol boyunca boru; r tek sayı ya da nokta başına."""
        P = np.array(P, float); r = np.full(len(P), r) if np.isscalar(r) else np.array(r); ids = []; f0 = s.uv(renk); on = np.array([.3, .2, 1.])
        for j, p in enumerate(P):
            e = unit(P[min(j + 1, len(P) - 1)] - P[max(j - 1, 0)]); f = unit(on - e * (on @ e)); on = f; q = np.cross(e, f); h = [s.koy(p + (f * np.cos(a) + q * np.sin(a)) * r[j]) for a in np.arange(n) * 2 * np.pi / n]; ids.append(h + [h[0]])
        g = Izgara(ids, [[f0(i / n, j / (len(P) - 1)) for i in range(n + 1)] for j in range(len(P))], ayna=0); s.ekle(g, [(None, None) if k < kad else None for k in range(4)], renk, yuva, parlak, yon=lambda V, T: _yakineks(V, T, ids))
    def serit(s, A, B, renk, yuva=0, parlak=.1, kad=2):
        """İki kenarı verilen ince şerit (iki yüzü de çizilir)."""
        f0 = s.uv(renk); n = len(A) - 1; s.ekle(Izgara([[s.koy(p) for p in A], [s.koy(p) for p in B]], [[f0(i / n, v) for i in range(n + 1)] for v in (0, 1)], ayna=0), [(None, None) if k < kad else None for k in range(4)], renk, yuva, parlak)
def _yakineks(V, T, ids): m = np.array([V[h[:-1]].mean(0) for h in ids]); c = V[T].mean(1); return m[np.argmin(((c[:, None] - m[None]) ** 2).sum(-1), 1)]

def el(I, s):
    """Elin kavrama yeri. s: 0 sol, 1 sağ -> (Kur, orta, aşağı, öne, avucun yönü)"""
    g = -1 if s else 1; m = np.array([g, 1, 1.]); j = lambda n: I.S.B.joint(n + '.L'); a = unit(j('finger3-1') - j('wrist')); u = j('finger2-1') - j('finger5-1'); u = unit(u - a * (u @ a)); n = np.array([-1., 0, 0]); c = j('finger3-1') + a * .012 + n * .020; return Kur(I, ON_R if s else ON_L, j('finger3-1') * m, EL, ag='elR' if s else 'elL'), c * m, a * m, u * m, n * m

# ---------------------------------------------------------------- elde
def telefon(I, s=1):
    K, c, a, u, n = el(I, s); K.kutu(c + a * .016 + n * .001, (.0045, .072, .035), 'siyah', np.stack([n, -a, u]), parlak=.6, kad=3, yuz={(0, 1): 'ekran'})
def file_(I, s=0):
    """Pazar çantası: örgülü çanta, ağzından taşan pırasa ve ekmek."""
    K, c, a, u, n = el(I, s); q = c * [1, 0, 1] + [.012 * np.sign(c[0]), c[1] - .335, 0]; K.torna(q, (0, 1, 0), [(0, -.125), (.105, -.122), (.130, 0), (.118, .125), (.0, .105)], 8, 'orgu', parlak=.12, kad=((None, 1), (None, 2), ([1, 3], 2)), basik=1.25)
    for d in (1, -1): x = np.array([d * .035, 0, 0]); K.boru([q + x + [0, .120, -.085], c + x * .5 + [0, -.09, -.045], c + x * .2 + [0, -.006, 0], c + x * .5 + [0, -.09, .045], q + x + [0, .120, .085]], .0062, 3, 'turkuaz', kad=2)
    K.boru([q + [.0, .08, .055], q + [.012, .20, .075], q + [.03, .285, .110]], [.017, .016, .024], 5, 'pirasa', kad=2); K.boru([q + [0, .08, -.055], q + [.0, .17, -.085], q + [.0, .235, -.110]], [.030, .031, .012], 5, 'ekmek', kad=2)
def top_(I, s=0):
    K, c, a, u, n = el(I, s); c = c + [.045 * np.sign(c[0]), -.075, .045]; t = np.linspace(0, np.pi, 7); K.torna(c, (.3, .9, .2), [(np.sin(x) * .105 if 0 < i < 6 else 0, -np.cos(x) * .105) for i, x in enumerate(t)], 10, 'top', parlak=.35, kad=((None, 1), ([0, 2, 4, 6], 2), ([0, 2, 4, 6], 2)))
def baston(I, s=1):
    K, c, a, u, n = el(I, s); K.b = GOVDE; x, y, z = c; K.boru([[x * 1.05, .012, z + .10], [x, y - .03, z + .016], [x, y + .010, z - .004], [x, y + .012, z - .045], [x, y - .016, z - .070]], [.0095, .0115, .0125, .0125, .011], 5, 'tahta', parlak=.4, kad=3)
def kova(I, s=0):
    K, c, a, u, n = el(I, s); q = c + [.015 * np.sign(c[0]), -.42, 0]; K.torna(q, (0, 1, 0), [(0, 0), (.092, 0), (.130, .218), (.122, .218), (.0, .16)], 10, 'kova', parlak=.45, kad=((None, 1), (None, 2), ([1, 2], 2))); t = np.linspace(np.pi, 0, 6); K.boru([q + [0, .215 + .19 * np.sin(x), np.cos(x) * .126] for x in t], .0055, 3, 'celik', parlak=.6, kad=2)
    for i in range(2): d = np.array([.030 - .06 * i, 0, .03 - .05 * i]); K.torna(q + d + [0, .13, 0], (.25 - .6 * i, 1, .2), [(0, 0), (.026, .06), (.020, .13), (.006, .155), (.026, .185)], 5, 'balik', parlak=.6, kad=((None, 1),), basik=.5)
def elcanta(I, s=0, renk='deri', yuva=0, boy=1.):
    K, c, a, u, n = el(I, s); q = c + [.010 * np.sign(c[0]), -.245 * boy, 0]; K.torna(q - [0, .095 * boy, 0], (0, 1, 0), [(0, 0), (.150 * boy, .006), (.158 * boy, .10 * boy), (.128 * boy, .185 * boy), (0, .190 * boy)], 8, renk, yuva, .3, kad=((None, 1), (None, 2), ([1, 3], 2)), on=(1, 0, 0), basik=.36); t = np.linspace(np.pi, 0, 5)
    for d in (1, -1): K.boru([q + [d * .026 * (1 - .7 * np.sin(x)), .080 * boy + .170 * boy * np.sin(x), np.cos(x) * .072] for x in t], .0060, 3, renk, yuva, .3, kad=2)
def flama(I, s=1, boy=.58):
    """Sapı yumrukta duran yarış flaması: gövdesi boyanır (EK), ucu damalıdır."""
    K, c, a, u, n = el(I, s); d = unit(u * .80 + a * .60); e = unit(np.cross(n, d)); e = e if e @ u < 0 else -e; K.boru([c - d * .08, c + d * boy], [.0085, .0075], 4, 'tahta', parlak=.2, kad=4); P = c + d * boy; L, H = .42, .27
    for x0, x1, ad, yv, m in ((0, .7, 'beyaz', 3, 3), (.7, 1., 'dama', 0, 1)): X = np.linspace(x0, x1, m + 1); K.serit([P + e * (x * L) + n * (.030 * np.sin(x * 7.5) * min(1, x * 2.2)) - d * .01 for x in X], [P + e * (x * L) + n * (.030 * np.sin(x * 7.5 + 1.2) * min(1, x * 2.2)) - d * H for x in X], ad, yv, .1, kad=4)
def can(I, s=1):
    K, c, a, u, n = el(I, s); d = -u; o = c + d * .055; K.torna(o, d, [(0, 0), (.028, .003), (.046, .080), (.053, .092), (.0, .060)], 8, 'pirinc', parlak=.7, kad=((None, 1), (None, 2), (None, 2))); K.boru([c - d * .045, o + d * .004], .0125, 4, 'tahta', kad=2)
def telsiz(I, s=0):
    K, c, a, u, n = el(I, s); K.kutu(c - a * .012, (.014, .060, .024), 'siyah', np.stack([n, -a, u]), parlak=.3, kad=2); K.boru([c - a * .07 + u * .012, c - a * .16 + u * .012], .005, 3, 'siyah', kad=1)

# ---------------------------------------------------------------- başta, boyunda, göğüste, sırtta
def _bas(I): return Kur(I, BASK, (0, 1.66, .15), BAS, ag='bas')
def _gogus(I): return Kur(I, GOGUS, (0, 1.25, .14), GOVDE, ag='govde')
def tabla(I, y=1.795):
    """Fırıncının başındaki tepsi: yastık, geniş tabla, yuvarlak ekmekler."""
    K = _bas(I); o = np.array([0, y, .030]); K.torna(o, (0, 1, 0), [(.060, -.036), (.092, -.018), (.060, .006)], 8, 'beyaz', kad=((None, 1), (None, 2))); K.torna(o, (0, 1, 0), [(0, .006), (.300, .006), (.350, .040), (.338, .040), (.300, .018), (0, .018)], 16, 'tepsi', parlak=.2, kad=((None, 1), ([0, 1, 2, 4, 5], 2), ([1, 2, 5], 4), ([1, 2, 5], 4)))
    for i in range(7): a = i / 6 * 2 * np.pi; r = .205 if i < 6 else 0; K.torna(o + [np.sin(a) * r, .018, np.cos(a) * r], (0, 1, 0), [(.080, 0), (.090, .024), (.055, .056), (0, .066)], 7 if i else 8, 'somun', parlak=.15, kad=((None, 1), ([0, 2, 3], 2) if i else ([0, 2, 3], 2), ([0, 3], 2)))
def kulaklik(I):
    K = _gogus(I); a = np.linspace(.75, 2 * np.pi - .75, 8); nk = I.S.B.joint('neck01'); P = np.stack([np.sin(a) * .078, nk[1] - .002 - np.cos(a) * .026, nk[2] + .004 + np.cos(a) * .078], 1); K.boru(P, .0085, 4, 'siyah', parlak=.4, kad=2)
    for s, q in ((1, P[0]), (-1, P[-1])): d = unit(np.array([s * .45, .1, .85])); K.torna(q - d * .012, d, [(.026, 0), (.034, .010), (.032, .030), (0, .034)], 7, 'kirmizi', parlak=.4, kad=((None, 1), ([1, 2, 3], 7)) if False else ((None, 1),))
def objektif(I):
    """Yüzün önünde duran gövde ve uzun beyaz mercek; başla döner."""
    K = _bas(I); e = I.S.B.joint('eye.L'); c = np.array([0, e[1] - .012, e[2] + .066]); K.kutu(c, (.070, .046, .032), 'siyah', parlak=.35, kad=3); K.kutu(c + [0, .056, -.004], (.026, .014, .026), 'siyah', parlak=.35, kad=2); K.torna(c + [0, -.004, .030], (0, 0, 1), [(.038, 0), (.041, .10), (.048, .12), (.048, .22), (.058, .25), (.058, .30), (0, .290)], 10, 'mercek', parlak=.45, kad=((None, 1), ([0, 2, 5, 6], 2), ([0, 5, 6], 2)))
def kamera(I, y=1.135, z=.165):
    K = _gogus(I); c = np.array([0, y, z + .014]); K.kutu(c, (.058, .036, .020), 'siyah', parlak=.35, kad=3); K.torna(c + [0, -.003, .018], (0, 0, 1), [(.029, 0), (.031, .045), (.024, .045), (0, .038)], 8, 'cam', parlak=.6, kad=((None, 1), (None, 2)))
    for s in (1, -1): A = np.array([[s * .055, y + .02, z], [s * .070, 1.30, z + .004], [s * .080, 1.42, .098], [s * .078, 1.490, .020]]); K.serit(A - [.009, 0, 0], A + [.009, 0, 0], 'kirmizi', kad=2)
def sirtcanta(I, renk='turuncu', renk2='lacivert', arka=-.062):
    K = _gogus(I); c = np.array([0, 1.225, arka - .055]); n = 8; A = np.arange(n) * 2 * np.pi / n + np.pi / n; h = lambda y, a, b: [(np.sign(np.sin(t)) * abs(np.sin(t)) ** .6 * a, y, np.sign(np.cos(t)) * abs(np.cos(t)) ** .6 * b) for t in A]; R = [h(-.20, .10, .045), h(-.19, .130, .068), h(.10, .132, .066), h(.17, .120, .056), h(.205, .07, .03)]; f0 = K.uv(renk); f1 = K.uv(renk2); ids = [[K.koy(c + np.array(p)) for p in r] for r in R]
    for a, b, f in ((0, 3, f0), (2, 5, f1)):
        g = Izgara([r + [r[0]] for r in ids[a:b]], [[f(i / n, j / 2) for i in range(n + 1)] for j in range(b - a)], ayna=0); K.ekle(g, [(None, None), (None, [0, 2, 4, 6, 8]), (None, [0, 2, 4, 6, 8]), None], '', parlak=.12)
    K.kutu(c + [0, -.075, -.078], (.090, .075, .022), renk2, parlak=.12, kad=2)
    for s in (1, -1): X = np.array([[s * .085, 1.41, arka + .01], [s * .092, 1.462, .012], [s * .095, 1.40, .108], [s * .108, 1.28, .150], [s * .140, 1.17, .115], [s * .150, 1.12, arka + .04]]); K.serit(X - [.019, 0, 0], X + [.019, 0, 0], renk2, kad=2)
def dugum(I, yuva=3):
    """Başörtüsünün çene altındaki düğümü ve iki ucu."""
    K = _bas(I); K.torna([0, 1.508, .108], (0, 0, 1), [(.012, -.010), (.015, .004), (0, .012)], 6, 'kurdele', yuva, kad=((None, 1), (None, 2)))
    for s in (1, -1): K.serit([[s * .003, 1.510, .112], [s * .010, 1.472, .124], [s * .020, 1.440, .134]], [[s * .014, 1.514, .106], [s * .036, 1.476, .116], [s * .050, 1.448, .124]], 'kurdele', yuva, kad=2)
def kravat(I): K = _gogus(I); K.serit([[-.012, 1.43, .102], [-.024, 1.18, .158]], [[.012, 1.43, .102], [.024, 1.18, .158]], 'kirmizi', kad=2)
def kart(I):
    """Boyun askılı görevli kartı."""
    K = _gogus(I); K.kutu([0, 1.155, .176], (.030, .042, .002), 'beyaz', kad=2)
    for s in (1, -1): A = np.array([[s * .006, 1.195, .176], [s * .045, 1.33, .158], [s * .068, 1.455, .085]]); K.serit(A - [.006, 0, 0], A + [.006, 0, 0], 'lacivert', kad=1)
def fular(I, yuva=3):
    """Boyunda bağlı fular: iki halka ve önde uçları."""
    K = _gogus(I); a = np.arange(9) * np.pi / 4; nk = I.S.B.joint('neck01'); P = np.stack([np.sin(a) * .074, nk[1] - .012 - np.cos(a) * .024, nk[2] + .008 + np.cos(a) * .074], 1); K.boru(P, .017, 4, 'beyaz', yuva, kad=2)
    for s in (1, -1): K.serit([[s * .010, 1.455, .105], [s * .030, 1.36, .148]], [[s * .036, 1.455, .100], [s * .075, 1.345, .142]], 'beyaz', yuva, kad=2)
def onluk(I, boy=.56, gogus=True, renk='beyaz', yuva=0, ust=.0):
    """Önlük: belden aşağısı bacakların önünde bir örtü (iki bacağı da izler), üstü göğüs parçası; arkada bağı."""
    S = I.S; f0 = Kur(I, GOGUS, (0, 1.25, .14), GOVDE).uv(renk); A = [-80, -52, -24, 0, 24, 52, 80]; on = lambda y, a: S.isin([0, y, .01], [np.sin(rad(a)) * 1.35, 0, np.cos(rad(a))], 'govde'); L, V = [], []
    for y, k in ([(1.355, .42), (1.22, .55)] if gogus else []) + [(1.055, 1.), (.93, 1.05), (.76, 1.05), (boy, 1.05)]:
        h = []
        for a in A:
            if y > .9: i = S.ekle(on(y, a * k), n=.032 + ust if y > 1.1 else .036 + ust); h.append(i); continue
            t = (.93 - y) / .40; p = np.array([np.sin(rad(a * k)) * (.196 + .03 * t), y, .016 + np.cos(rad(a * k)) * (.150 + .035 * t)]); b = S.yakin(p); i = S.ekle(b, d=tuple(p - b[2])); s_ = .5 + .5 * np.clip(1.7 * np.sin(rad(a)), -1, 1); w = np.zeros(13); q = min(1, t * 2.2); w[0], w[7], w[9] = 1 - q, q * s_, q * (1 - s_); S.w[i] = w; h.append(i)
        L.append(h); V.append(y)
    n = len(L); g = Izgara(L, [[f0(i / 6, (y - boy) / (V[0] - boy)) for i in range(7)] for y in V]); O = n - 4; I.ekle('onluk', g, [(None, None), ([0, O, n - 2, n - 1] if gogus else [0, 2, 3], [0, 2, 4, 6]), ([0, O, n - 1] if gogus else [0, 3], [0, 3, 6]), None], 'esya', yuva, .05, sis=False, yon=lambda V, T: V[T].mean(1) * [1, 1, 0] - [0, 0, .3])
    if gogus:
        K = _gogus(I)
        for s in (1, -1): X = np.array([[s * .075, 1.355, .150], [s * .072, 1.455, .100], [s * .055, 1.505, .015]]); K.serit(X - [.010, 0, 0], X + [.010, 0, 0], renk, yuva, kad=2)
