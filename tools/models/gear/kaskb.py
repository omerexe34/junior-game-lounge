"""Tam yüz kasklar, 2025 kalıpları: d4 (LT Design D5), anayol (Smythe Trunkline), acik (Rox Openframe), transit (Chime Transit).
Kabuk işaretli alanla yontulur (jf/heykel.py): yan silüet + en işlevi = kütle; karakter çizgileri ve omuzlar kütleye eklenir, göz açıklığı, ağız ve hava kanalları çokgenle oyulur. Kabuğun kenarı 3,5 mm'dir, dolgu kenardan en az 8 mm içeride başlar.
Siperlik ayrı, istasyonlardan geçen ince levhadır. Boya sınırları ağın kendisindedir (her düzeyde keskin), yalnız yazılar atlastan okunur."""
import numpy as np
from scipy.interpolate import PchipInterpolator
from gear import kabuk as K
from gear.gozluk import KH, KULAK
from jf import heykel as Y, mesh as M
from jf.soft import SPart

cok, kes, ekle, cikar, cizgi, birim, rmp, sm = Y.cokgen, Y.kes, Y.ekle, Y.cikar, Y.cizgi, Y.birim, Y.rampa, Y.yumrampa
KAYNAK = ('jf/heykel.py', 'gear/kabuk.py', 'gear/gozluk.py')
LV = {1: 1, 2: 7, 3: 5}  # düzey -> SPart keep kodu
IC = {'foam': .03, 'pad': .03, 'dark': .05, 'mesh': .06, 'petek': .08, 'rubber': .5}  # sadeleştirmede payı düşük yüzler: üçgen dış yüze kalsın
yer = lambda *a: np.minimum.reduce(a)


# ---------------------------------------------------------------- kabuk ağı
BAK = {'yan': (2, 1), 'arka': (0, 1), 'on': (0, 1), 'ust': (0, 2)}  # yama bakışı -> düzlem
class Yama:
    """Kabuğun üstünde bir yazı alanı. bak: hangi yandan okunur, c: ortası (düzlemde), w, h: eni ve boyu, aci: derece, uv: atlas karesi (x, y, w, h), kos: işlev(nokta) -> yamanın bulunduğu yüz."""
    def __init__(self, mat, bak, c, w, h, uv, aci=0, kos=None): self.mat, self.bak, self.c, self.w, self.h, self.uv, self.kos = mat, bak, np.array(c, float), w, h, uv, kos; a = np.radians(aci); self.e, self.n = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)])
    def q(self, p): i, j = BAK[self.bak]; x = np.abs(p[:, 0]) if i == 0 else p[:, i]; d = np.column_stack([x, p[:, j]]) - self.c; return d @ self.e, d @ self.n
    def alan(self, p): a, b = self.q(p); d = np.maximum(np.abs(a) - self.w / 2, np.abs(b) - self.h / 2); return d if self.kos is None else np.where(self.kos(p), d, 1.)
    def koy(self, v):
        i, j = BAK[self.bak]; q = v[:, [i, j]] - self.c; a, b = q @ self.e / self.w, q @ self.n / self.h
        if self.bak == 'yan': a = np.where(v[:, 0] > 0, -a, a)  # burnu sağa bakan yüz z ile, öteki yüz z'ye karşı okunur
        if self.bak in ('arka',): a = -a
        x, y, w, h = self.uv; return np.column_stack([x + np.clip(a + .5, 0, 1) * w, y + np.clip(b + .5, 0, 1) * h])
def kabuk(alan, bolme, renk, hedef, h, kutu, engel=(), onem=None, aci=30, yama=()):
    """Alan -> boyalı, sadeleşmiş, aynalanmış ağ. bolme: boya sınırı alanları; renk: [(malzeme, işlev(merkez) -> maske)], sonraki öncekinin üstüne yazar; hedef: yarım ağın üçgen sayısı; onem: işlev(merkez) -> 0..1 sadeleştirme payı; yama: yazı alanları."""
    bolme = [*bolme, *[y.alan for y in yama]]; renk = [*renk, *[(y.mat, lambda c, y=y: y.alan(c) < 0) for y in yama]]
    v, t = Y.kontur(alan, *kutu, h); m = np.zeros(len(t), int)
    for g in bolme: v, t, m = Y.bol(v, t, g, m)
    c = v[t].mean(1); ad = []
    for a, f in renk: ad.append(a); m[f(c)] = len(ad) - 1
    g = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); gn = birim(g); n = birim(Y._egim(alan, c, 3e-4)); b = (n * gn).sum(1) < .3; n[b] = gn[b]
    s = yay(v, t, Y.gorunen(v, t, engel, isin=20, alt=-.97)); k = np.zeros(len(v), bool); k[t[s > .010]] = True; k = k[t].any(1); v0, t0, n0 = v, t, n; v, t, m, s = v, t[k], m[k], s[k]; v, t = Y.derle(v, t)
    w = (.12 + .88 * np.clip(s * 2.2, 0, 1)) * np.array([IC.get(a, 1) for a in ad])[m] * (1 if onem is None else onem(c[k])); v, t, m = Y.sade(v, t, m, hedef, w); V, N = Y.yonler(v, t, v0, t0, n0, aci=aci); return ad, Y.ayna(V, N, np.arange(len(V)).reshape(-1, 3), np.repeat(m, 3))
def yay(v, t, s, tur=5):
    """Görünürlüğü komşu üçgenlere yayar: az ışın alan iç yüz ya bütün kalır ya bütün gider, delik deşik ağ sadeleşmez."""
    k = np.maximum(np.bincount(t.ravel(), minlength=len(v)), 1)
    for _ in range(tur): s = (np.bincount(t.ravel(), np.repeat(s, 3), len(v)) / k)[t].mean(1)
    return s
orgu = lambda v: np.clip(np.column_stack([v[:, 2] + .35 + np.abs(v[:, 0]) * .8, v[:, 1] - 1.40]), 0, 1)  # ızgara ve petek: metre
def ekle_ag(p, ad, ag, keep, uv=None):
    """uv: {malzeme: işlev(köşeler)}"""
    v, n, t, m = ag; uv = uv or {}
    for i, a in enumerate(ad):
        k = m[t[:, 0]] == i
        if k.any(): u, inv = np.unique(t[k], return_inverse=True); q = (v[u], n[u], inv.reshape(-1, 3)); p.add(q, a, keep, 'head', uv=uv[a](q[0]) if a in uv else orgu(q[0]) if a in ('mesh', 'petek') else None)


# ---------------------------------------------------------------- siperlik
def siper(ist, kal, malz, satir, sutun=None, delik=(), alt='shellC', aci=26, yama=(), dis=None, bos=.0070, kir=()):
    """İnce levha. ist: (S, C, 3) yarım kesit noktaları, S önden arkaya, C ortadan (x = 0) kanada; satir: örneklenecek istasyon değerleri; sutun: kullanılacak sütunlar; malz: aralık başına malzeme; delik: [(s0, s1, c0, c1)], yama: [(s0, s1, c0, c1, malzeme)], dis: kabuğun alanı (levha ondan en az bos kadar uzakta tutulur), kir: enine kırık çizgili istasyonlar. Kenarın yönleri dışa yatıktır: ince pah gibi ışık alır. -> [(malzeme, ağ)]"""
    P = np.asarray(ist, float); S = np.arange(len(P)); C = np.arange(P.shape[1]) if sutun is None else np.array(sutun); P = P[:, C]; R = np.array(sorted({*satir, *[a for d in (*delik, *yama) for a in d[:2]]})); G = PchipInterpolator(S, P, axis=0)(R); G[:, 0, 0] = 0; nr, nc = G.shape[:2]
    if dis is not None:  # göz ortaları da kabuktan uzak kalır: seyrek düzeyde kabuk levhayı delmez
        for _ in range(4):
            m = (G[:-1, :-1] + G[1:, :-1] + G[:-1, 1:] + G[1:, 1:]) / 4; o = np.zeros((nr, nc))
            for q, idx in ((G, [(0, 0)]), (m, [(0, 0), (1, 0), (0, 1), (1, 1)]), ((G[1:] + G[:-1]) / 2, [(0, 0), (1, 0)]), ((G[:, 1:] + G[:, :-1]) / 2, [(0, 0), (0, 1)])):
                a = np.maximum(bos - dis(q.reshape(-1, 3)).reshape(q.shape[:2]), 0)
                for i, j in idx: o[i:i + a.shape[0], j:j + a.shape[1]] = np.maximum(o[i:i + a.shape[0], j:j + a.shape[1]], a)
            G += birim(G - [0, 1.665, .040])[..., :] * [1, 1, .3] * o[..., None]; G[:, 0, 0] = 0
    e = birim(np.cross(np.diff(G, axis=1)[:-1] + np.diff(G, axis=1)[1:], np.diff(G, axis=0)[:, :-1] + np.diff(G, axis=0)[:, 1:])); e = e if e[..., 1].mean() > 0 else -e; ca = np.cos(np.radians(aci)); kr = np.array([any(abs(x - k) < 1e-9 for k in kir) for x in R])  # göz başına yön
    q = birim(np.concatenate([e[:1], (e[:-1] + e[1:]) / 2, e[-1:]])); on, ar = q.copy(), q.copy(); on[:-1][kr[:-1]] = e[kr[:-1]]; ar[1:][kr[1:]] = e[kr[1:]]  # on: satırın arkasındaki gözün ön kenarı, ar: önündeki gözün arka kenarı
    def yan(q):
        """Sütun aralığının sol ve sağ kenarındaki yön: komşu aralıkla açı küçükse ortak."""
        L, D = q.copy(), q.copy(); bag = ((q[:, :-1] * q[:, 1:]).sum(2) > ca)[..., None]; o = birim(q[:, :-1] + q[:, 1:]); L[:, 1:] = np.where(bag, o, q[:, 1:]); D[:, :-1] = np.where(bag, o, q[:, :-1]); L[:, 0, 0] = 0; L[:, 0] = birim(L[:, 0]); return L, D
    (L1, D1), (L2, D2) = yan(on), yan(ar)
    K = np.concatenate([q[:, :1], birim(q[:, :-1] + q[:, 1:]), q[:, -1:]], 1); K[:, 0, 0] = 0; K = birim(K); A = G - K * kal; var = np.ones((nr - 1, nc - 1), bool); ix = {c: i for i, c in enumerate(C)}
    for s0, s1, c0, c1 in delik:
        if c0 in ix and c1 in ix: var[np.ix_((R[:-1] >= s0 - 1e-9) & (R[1:] <= s1 + 1e-9), (np.arange(nc - 1) >= ix[c0]) & (np.arange(nc - 1) < ix[c1]))] = False
    out = {}
    def koy(m, v, n): V, N = out.setdefault(m, ([], [])); V.append(v); N.append(n)
    def dort(m, v, n):
        v, n = np.array(v), np.array(n); f = np.cross(v[1] - v[0], v[2] - v[0]); i = [0, 1, 2, 0, 2, 3] if (f * n.mean(0)).sum() > 0 else [0, 2, 1, 0, 3, 2]; koy(m, v[i], n[i])
    for r in range(nr - 1):
        for c in range(nc - 1):
            if not var[r, c]: continue
            a = next((x[4] for x in yama if x[0] <= R[r] and R[r + 1] <= x[1] and x[2] <= C[c] and C[c + 1] <= x[3]), malz[C[c]] if isinstance(malz, (list, tuple)) else malz); dort(a, (G[r, c], G[r, c + 1], G[r + 1, c + 1], G[r + 1, c]), (L1[r, c], D1[r, c], D2[r + 1, c], L2[r + 1, c])); dort(alt, (A[r, c], A[r, c + 1], A[r + 1, c + 1], A[r + 1, c]), (-L1[r, c], -D1[r, c], -D2[r + 1, c], -L2[r + 1, c]))
            for dr, dc, i, j in ((-1, 0, (r, c), (r, c + 1)), (1, 0, (r + 1, c), (r + 1, c + 1)), (0, -1, (r, c), (r + 1, c)), (0, 1, (r, c + 1), (r + 1, c + 1))):
                x, y = r + dr, c + dc
                if dc == -1 and c == 0 or 0 <= x < nr - 1 and 0 <= y < nc - 1 and var[x, y]: continue
                d = G[j] - G[i]; w = birim(np.cross(d, K[i] + K[j])); w = w * np.sign((w * ((G[i] + G[j]) / 2 - (G[r, c] + G[r + 1, c + 1] + G[r, c + 1] + G[r + 1, c]) / 4)).sum()); dort(a, (G[i], G[j], A[j], A[i]), (birim(w + .8 * K[i]), birim(w + .8 * K[j]), birim(w - .8 * K[j]), birim(w - .8 * K[i])))
    return [(m, (np.vstack(v), np.vstack(n), np.arange(3 * 0 + sum(map(len, v))).reshape(-1, 3))) for m, (v, n) in out.items()]


# ---------------------------------------------------------------- ortak parçalar
def vida(p, c, n, r, keep=1, mat='vida'):
    """Gömme başlı vida: altı köşe yuvalı, pahlı düğme. n: dışa yön."""
    c, n = np.array(c, float), birim(np.array(n, float)); a = birim(np.cross(n, (0, 1, 0) if abs(n[1]) < .9 else (1, 0, 0))); b = np.cross(n, a); hal = lambda k, q, h: c + n * h + q * (np.cos(np.arange(k) / k * 2 * np.pi)[:, None] * a + np.sin(np.arange(k) / k * 2 * np.pi)[:, None] * b)
    V, N, T = [], [], []
    def serit(A, B, na, nb):
        i = sum(map(len, V)); k = len(A); V.extend([A, B]); N.extend([na, nb]); j = np.arange(k); l = (j + 1) % k; T.extend([np.column_stack([i + j, i + l, i + k + l]), np.column_stack([i + j, i + k + l, i + k + j])])
    k = 12 if keep == 1 else 8; o = birim(hal(k, 1, 0) - c); z = np.tile(n, (k, 1)); D, U = hal(k, r, -.0012), hal(k, r * .84, .0014); serit(D, U, birim(o + .5 * z), birim(o * .5 + z)); I = hal(k, r * .40, .0014); serit(U, I, z, z)
    J = hal(k, r * .36, .0002); i = sum(map(len, V)); V.append(J); N.append(z); koyu = [(i, i + j, i + j + 1) for j in range(1, k - 1)]; v, n_ = np.vstack(V), np.vstack(N); f = np.vstack(T); g = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); q = (g * n_[f[:, 0]]).sum(1) < 0; f[q] = f[q][:, ::-1]
    d = np.array(koyu); g = np.cross(v[d[:, 1]] - v[d[:, 0]], v[d[:, 2]] - v[d[:, 0]]); d = d if (g @ n).sum() > 0 else d[:, ::-1]; p.add((v, n_, f), mat, keep, 'head'); p.add((v, n_, d), 'dark', keep, 'head')
def omuz(s, ust, alt, h1, h2, kir=.0045):
    """Omuz çizgisi kabarması: s çizgiye işaretli uzaklık (yukarısı artı). Yukarıdan yumuşak yükselir, çizgide kırılır, altta dik iner."""
    o = np.interp(s, [-alt, -kir, 0, ust], [0, -1, 1, 0]); return np.where(o > 0, o * h1, o * h2)
def siperlik(p, dis, ist, malz, sat, sut, delik=(), yazi=None, uv=None, yer=None, kir=(), kal=.0030, bos=.0055, alt='shellC'):
    """Siperliği üç düzeyde koyar. sat, sut: düzey başına satırlar ve sütunlar; yazi: üstündeki yazı gözü (s0, s1, c0, c1, malzeme), uv: atlas karesi, yer: (ortası z, boyu (eksi: önden okunur), eni)."""
    for L in (1, 2, 3):
        for a, ag in siper(ist, kal, malz, sat[L - 1], sut[L - 1], delik if L < 3 else (), alt=alt, yama=[yazi] if yazi and L < 3 else (), dis=dis, bos=bos, kir=kir if L < 3 else ()):
            if yazi and a == yazi[4]: v = ag[0]; q = lambda x: np.column_stack([uv[0] + uv[2] * np.clip(x / yer[2] + .5, 0, 1), uv[1] + uv[3] * np.clip((v[:, 2] - yer[0]) / yer[1] + .5, 0, 1)]); p.add(ag, a, LV[L], 'head', uv=q(v[:, 0])); p.add(M.mirror(ag), a, LV[L], 'head', uv=q(-v[:, 0])); continue
            p.both(ag, a, LV[L], 'head')
def faset(B, n, derin, z0=-.12, z1=.24):
    """Kütleyi (x, y) düzleminde n yönündeki uzun bir düzlükle keser: uçlarında iki kırık çizgi doğar. derin: işlev(z) -> kesilen derinlik."""
    n = birim(np.array(n, float)); Z = np.linspace(z0, z1, 73); H = np.linspace(1.47, 1.79, 161); z, y = np.meshgrid(Z, H, indexing='ij'); x = Y.en(B, z, y); c = np.where(x > 1e-4, x * n[0] + y * n[1], -1).max(1); return lambda p: np.abs(p[:, 0]) * n[0] + p[:, 1] * n[1] - np.interp(p[:, 2], Z, c) + derin(p[:, 2])
def ayni_yan(alan, L, g):
    """Kabuğun g kadar dışındaki noktalar: L = [(z, y)]."""
    q = np.array(L, float); return np.column_stack([Y.en(alan, q[:, 0], q[:, 1]) + g, q[:, 1], q[:, 0]])


def kask(p, m):
    """Kalıbı üç düzeyde kurar. m: dis (kabuğun dış yüzü), port / etek (göz açıklığı ve alt kesim, yandan), bos (çene çubuğunun arkasındaki boşluk), kanal: [(alan, derinlik, koşul, geometri olduğu son düzey, malzeme)] (sonraki düzeylerde koyu boya), boya: [(malzeme, işlev[, son düzey])], sinir: boya sınırları (alan ya da (alan, son düzey)), yama: yazılar."""
    dis, P, E, bos, kan = m['dis'], m['port'], m['etek'], m['bos'], [(cok_kos(f, k), d, l, a) for f, d, k, l, a in m['kanal']]; kutu = ((0, 1.46, -.13), (.135, 1.81, .26)); hep = lambda c: np.ones(len(c), bool)
    def alan(L):
        def f(q):
            d0 = dis(q); p_, e_ = P(q), E(q); p_ = p_ + (.0050 + .0105 * sm(q[:, 1], 1.655, 1.680) * (q[:, 2] > .09) if L < 3 else 0) * sm(-d0, .0170, .0220); d = d0; o = [kes(g(q), -(d0 + (h(q) if callable(h) else h))) for g, h, l, _ in kan if L <= l]
            if o: d = cikar(d, yer(*o), pah=.0020 if L < 2 else 0)
            if L < 3: d = cikar(d, kes(d0 + .0105, bos(q)))
            d = cikar(cikar(d, p_, pah=.0026), e_, pah=.0022) if L < 2 else cikar(cikar(d, p_), e_)
            if L < 2: d = cikar(cikar(d, kes(d0 + .0052, p_ - .0095)), kes(d0 + .0052, e_ - .0085))
            return d
        return f
    for L, h, hedef in ((1, .0015, m['hedef'][0]), (2, .0022, m['hedef'][1]), (3, .0032, m['hedef'][2])):
        dip = -.0030 if L < 2 else -.0015; boya = [('shell', hep), *[b[:2] for b in m['boya'] if L <= (b[2] if len(b) > 2 else 3)]]; sinir = [b[0] if isinstance(b, tuple) else b for b in m['sinir'] if not isinstance(b, tuple) or L <= b[1]]
        if L < 2: boya += [('rubber', lambda c: (P(c) < .0026) | (E(c) < .0022)), ('foam', lambda c: dis(c) < dip), ('pad', lambda c: (dis(c) < -.0056) & (np.minimum(P(c), E(c)) > .004)), *[(a, lambda c, g=g, a=a: (g(c) < .0005) & (dis(c) < (-.0056 if a == 'mesh' else -.0026))) for g, _, _, a in kan if a]]; sinir += [lambda c: P(c) - .0026, lambda c: E(c) - .0022, lambda c: dis(c) - dip]
        else: boya += [('pad', lambda c: dis(c) < dip), *[('mesh' if a == 'mesh' and L < 3 else 'dark', lambda c, g=g: (g(c) < 0) & (dis(c) > dip)) for g, _, l, a in kan if L > l]]; sinir += [g for g, _, l, _ in kan if L > l]
        ad, ag = kabuk(alan(L), sinir, boya, hedef, h, kutu, onem=None if L != 2 else lambda c: 1 + 3 * (np.abs(P(c)) < .004) + 2 * (np.min([np.abs(g(c)) for g, _, l, _ in kan if L > l], 0) < .003), yama=[y for y in m.get('yama', ()) if L < 3]); ekle_ag(p, ad, ag, LV[L], {y.mat: y.koy for y in m.get('yama', ())})
def cok_kos(f, k): return f if k is None else (lambda q: np.where(k(q), f(q), 1.))
arkada, onde, tepede = (lambda q: q[:, 2] < 0), (lambda q: q[:, 2] > .1), (lambda q: q[:, 1] > 1.69)
def alti(L, ust, alt): return cok('yan', np.vstack([[(.35, ust)], L, [(-.3, alt), (-.3, 1.2), (.35, 1.2)]]), ham=True)


# ---------------------------------------------------------------- LT Design D5
def d5(p, H):
    B = Y.govde([(.1980, 1.4600), (.2085, 1.4950), (.2215, 1.5170), (.2385, 1.5570), (.2275, 1.6050), (.2060, 1.6400), (.1930, 1.6750), (.1880, 1.7040), (.1790, 1.7300), (.1520, 1.7510), (.1150, 1.7680), (.0700, 1.7790), (.0250, 1.7825), (-.0150, 1.7775), (-.0520, 1.7610), (-.0820, 1.7330), (-.1000, 1.6980), (-.1085, 1.6560), (-.1070, 1.6250), (-.1000, 1.5920), (-.0890, 1.5600), (-.0720, 1.5200), (-.0450, 1.4750), (.0200, 1.4400), (.1000, 1.4300), (.1700, 1.4380)], (.045, 1.650), lambda p: .1158 - .004 * sm(p[:, 2], .06, .22) - .0145 * sm(-p[:, 1], -1.60, -1.49) * (.45 + .55 * sm(p[:, 2], .02, .14)), lambda p: 2.35 - .62 * sm(p[:, 2], .07, .17) * sm(-p[:, 1], -1.655, -1.595) - .12 * sm(-p[:, 2], 0, .09), keskin=(3, 4))
    port = cok('yan', cizgi([(.35, 1.7020), (.1875, 1.7020), (.1500, 1.7000), (.1120, 1.6930), (.0930, 1.6790), (.0850, 1.6520), (.0865, 1.6190), (.0980, 1.5985), (.1200, 1.5900), (.1600, 1.5870), (.1950, 1.5895), (.2290, 1.5935), (.35, 1.615)], keskin=(1, 11)), ham=True)
    etek = cok('yan', cizgi([(.35, 1.4950), (.2085, 1.4950), (.1700, 1.4955), (.1250, 1.5030), (.0800, 1.5175), (.0400, 1.5295), (.0000, 1.5370), (-.0450, 1.5480), (-.0800, 1.5640), (-.0950, 1.5700), (-.2, 1.5700), (-.2, 1.3), (.35, 1.3)], keskin=(1, 8, 9, 10, 11)), ham=True)
    kanat0 = alti(cizgi([(.1000, 1.6980), (.0600, 1.7020), (.0100, 1.6990), (-.0400, 1.6880), (-.0800, 1.6700), (-.1085, 1.6560)]), 1.6980, 1.6500); kanat = lambda q: kanat0(q + np.column_stack([0 * q[:, 0], .0075 * (1 - rmp(np.abs(q[:, 0]), 0, .034)) * (q[:, 2] < 0), 0 * q[:, 0]]))  # arkada ortası V biçiminde aşağı iner
    yanak = alti(cizgi([(.2370, 1.5600), (.1900, 1.5660), (.1400, 1.5710), (.1000, 1.5760), (.0500, 1.5880), (.0000, 1.6070), (-.0500, 1.6310), (-.0850, 1.6480), (-.1085, 1.6555)]), 1.5520, 1.6600)
    taban = cok('ust', cizgi([(-.2, .3), (.0600, .3), (.0790, .1000), (.0790, .0500), (.0720, .0000), (.0580, -.0500), (.0420, -.0900), (.0330, -.1300), (-.2, -.1300)], keskin=(1, 7)), ham=True); burun = cok_kos(cok('on', [(-.05, 1.62), (.0425, 1.62), (.0465, 1.5720), (.0360, 1.5300), (.0130, 1.4880), (.0130, 1.47), (-.05, 1.47)]), lambda q: q[:, 2] > .15)
    cep = cok('yan', [(.2090, 1.5600), (.0850, 1.5690), (.0600, 1.5590), (.0720, 1.5490), (.1180, 1.5265), (.1920, 1.5230), (.2075, 1.5400)], .004); F = faset(B, (.80, .60), lambda z: .0032 * sm(z, -.115, -.05) * (1 - sm(z, .10, .16)) - .004 * sm(z, .10, .16))
    def dis(p):
        d = B(p); x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; d = np.where(y > 1.69, np.maximum(d, F(p)), d); ar = sm(-z, -.02, .095); ust = sm(y, 1.665, 1.69) * (1 - sm(z, .13, .17))
        d = d - omuz(kanat(p), .030, .050, .0025 + .0045 * ar, .0035 + .0055 * ar) * (1 - sm(z, .075, .105)); d = d - .0040 * (1 - .4 * ar) * np.interp(yanak(p), [-.045, 0, .0040, .03], [0, 1, 0, 0])
        d = d - ust * np.interp(taban(p), [-.018, 0, .0038, .030], [0, .0022, -.0022, 0]); g = np.interp(z, [-.11, -.05, .03, .10], [.80, .95, 1.0, .95]); d = d - ust * np.interp(x / g, [0, .0190, .0225, .0262, .0445, .0480, .0530], [.0028, .0024, .0018, -.0030, -.0030, .0004, 0])
        d = d - .0018 * (1 - rmp(port(p), .0105, .0130)) * sm(z, .06, .08)  # açıklığın çevresinde kabarık çerçeve
        return d - (z > .15) * .0018 * rmp(-burun(p), 0, .0018) + .0036 * rmp(-cep(p), 0, .0036)
    dolu = lambda q: .0022 + .0053 * rmp(np.abs(q[:, 1] - 1.5545), .0022, .0038); kanal = [
        (cok('yan', [(.2020, 1.5545), (.1470, 1.5565), (.1330, 1.5440), (.1450, 1.5325), (.1860, 1.5300), (.2000, 1.5430)], .0015), .03, None, 2, None), (cok('yan', [(.1330, 1.5590), (.0830, 1.5630), (.0700, 1.5570), (.0780, 1.5510), (.1190, 1.5330), (.1240, 1.5420)], .0015), .0085, None, 1, 'mesh'),
        (cok('on', [(-.03, 1.5770), (.0320, 1.5770), (.0375, 1.5700), (.0300, 1.5370), (.0245, 1.5315), (-.03, 1.5315)], .002), dolu, lambda q: q[:, 2] > .15, 1, 'mesh'), (cok('on', [(.0110, 1.7340), (.0420, 1.7300), (.0490, 1.7200), (.0130, 1.7215)], .0015), .012, onde, 1, 'dark'),
        (cok('yan', [(-.0290, 1.6750), (-.0800, 1.6580), (-.0860, 1.6500), (-.0560, 1.6450), (-.0230, 1.6530)], .002), .014, arkada, 1, 'dark'), (cok('on', [(.0400, 1.6060), (.0720, 1.6100), (.0660, 1.5890), (.0420, 1.5850)], .002), .012, arkada, 1, 'dark'), (cok('on', [(.0245, 1.7200), (.0370, 1.7150), (.0325, 1.6830), (.0225, 1.6770)], .002), .012, arkada, 1, 'dark'),
        (cok('ust', [(.0275, .0900), (.0420, .0820), (.0430, .0050), (.0295, -.0020)], .002), .012, tepede, 1, 'dark'), (cok('ust', [(.0290, -.0130), (.0425, -.0080), (.0405, -.0480), (.0285, -.0540)], .002), .012, tepede, 1, 'dark'), (cok('ust', [(.0640, .0050), (.0770, .0230), (.0720, -.0100), (.0585, -.0370)], .002), .012, tepede, 1, 'dark')]
    dis_yuz = lambda q: dis(q) > -.0025; yama = [Yama('label', 'yan', (-.0060, 1.5765), .132, .0225, YAZI[0], -17, dis_yuz), Yama('stitch', 'arka', (0, 1.5890), .064, .0190, YAZI[2], 0, lambda q: dis_yuz(q) & (q[:, 2] < 0))]
    ince = lambda c: (kanat(c) > .0060) & (kanat(c) < .0105) & (c[:, 2] < .085); kesik = cok('yan', [(.0700, 1.72), (.0560, 1.72), (.0060, 1.58), (.0230, 1.58)], ham=True)
    kask(p, dict(dis=dis, port=port, etek=etek, bos=cok('yan', [(.30, 1.64), (.30, 1.42), (.1150, 1.42), (.1250, 1.5250), (.1350, 1.5600), (.1300, 1.64)], .01), kanal=kanal, yama=yama, hedef=(2430, 820, 216),
        sinir=[kanat, yanak, burun, cok_kos(taban, lambda q: (kanat(q) > 0) & (q[:, 1] > 1.66)), cok_kos(kesik, lambda q: (kanat(q) < 0) & (yanak(q) > 0)), (lambda q: kanat(q) - .0060, 2), (lambda q: kanat(q) - .0105, 2)],
        boya=[('shellE', lambda c: (kanat(c) > 0) & (taban(c) > 0)), ('frame', ince, 2), ('shellB', lambda c: (kanat(c) < 0) & (yanak(c) > 0)), ('frameB', lambda c: (kanat(c) < 0) & (yanak(c) > 0) & (kesik(c) < 0)), ('shellD', lambda c: (yanak(c) < 0) & (kanat(c) < 0)), ('shellC', lambda c: burun(c) < 0)]))
    q = ayni_yan(dis, [(.1080, 1.7100), (.1100, 1.7330), (.1080, 1.7560), (.0800, 1.6985), (.0780, 1.7230), (.0800, 1.7500), (.0560, 1.6950), (.0520, 1.7130), (.0600, 1.7420)], .0035)
    ist = [[(0, 1.7858, .3060), (.026, 1.7858, .3060), (.029, 1.7876, .3057), (.034, 1.7876, .3052), (.038, 1.7855, .3047), (.058, 1.7835, .3010), (.0665, 1.7790, .2960), (.0720, 1.7730, .2905), (.0760, 1.7670, .2850)],
           [(0, 1.7900, .291), (.026, 1.7900, .291), (.029, 1.7920, .2908), (.034, 1.7920, .2905), (.038, 1.7893, .290), (.0585, 1.7862, .287), (.0690, 1.7802, .283), (.0750, 1.7730, .279), (.0785, 1.7650, .276)],
           [(0, 1.7903, .245), (.029, 1.7902, .245), (.032, 1.7926, .245), (.038, 1.7924, .245), (.042, 1.7893, .245), (.061, 1.7855, .245), (.0745, 1.7770, .245), (.0815, 1.7670, .245), (.0845, 1.7550, .245)],
           [(0, 1.7893, .180), (.032, 1.7889, .180), (.035, 1.7916, .180), (.042, 1.7912, .180), (.046, 1.7878, .180), (.064, 1.7825, .180), (.0820, 1.7690, .180), (.0905, 1.7530, .180), (.0940, 1.7337, .180)],
           [(0, 1.7873, .125), (.034, 1.7865, .125), (.037, 1.7890, .125), (.045, 1.7880, .125), (.049, 1.7845, .125), (.066, 1.7760, .122), q[2], q[1], q[0]],
           [(0, 1.7852, .094), (.034, 1.7832, .094), (.037, 1.7850, .0935), (.045, 1.7835, .0930), (.049, 1.7802, .0920), (.066, 1.7700, .0880), q[5], q[4], q[3]],
           [(0, 1.7850, .091), (.034, 1.7830, .091), (.037, 1.7848, .0905), (.045, 1.7833, .0900), (.049, 1.7800, .0890), (.066, 1.7690, .0840), q[8], q[7], q[6]]]
    ml = ['plate', 'plateB', 'plateB', 'plateB', 'plate', 'plate', 'shellE', 'shellE']
    siperlik(p, dis, ist, ml, ((0, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6), (0, 1, 2, 3, 4, 5, 6), (0, 3, 6)), (None, (0, 1, 3, 5, 6, 8), (0, 5, 8)), [(3.35, 4.75, 4, 5)], (1.15, 1.95, 0, 1, 'lace'), YAZI[1], (.270, -.042, .056), kir=(1,))
    n = np.array([1, .30, -.05]); c = ayni_yan(dis, [(.0680, 1.7085)], .0070)[0]
    for k in (1, 7): vida(p, c, n, .0066, k); vida(p, c * [-1, 1, 1], n * [-1, 1, 1], .0066, k); vida(p, (0, 1.7864, .1090), (0, 1, -.03), .0062, k)
    return dis, [(-.11, 1.6250), (-.05, 1.6420), (.03, 1.6470), (.10, 1.6435)]


# ---------------------------------------------------------------- Smythe Trunkline
def oluk(yon, L):
    """Uçları sivrilen uzun şerit. L: [(u, v, yarı en)]"""
    P = cizgi([(a, b) for a, b, _ in L]); T = np.array([(a, b) for a, b, _ in L], float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(T, axis=0), axis=1))]; S = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; w = np.interp(S / S[-1], s / s[-1], [c for *_, c in L]); d = birim(np.gradient(P, axis=0)); n = np.column_stack([-d[:, 1], d[:, 0]]); return cok(yon, np.vstack([P + n * w[:, None], (P - n * w[:, None])[::-1]]))
def anayol(p, H):
    B = Y.govde([(.1900, 1.4600), (.2030, 1.4960), (.2200, 1.5190), (.2325, 1.5520), (.2270, 1.5900), (.2080, 1.6300), (.1940, 1.6700), (.1880, 1.7030), (.1780, 1.7290), (.1520, 1.7500), (.1150, 1.7670), (.0700, 1.7780), (.0260, 1.7805), (-.0140, 1.7750), (-.0510, 1.7580), (-.0810, 1.7290), (-.0995, 1.6940), (-.1060, 1.6560), (-.1040, 1.6210), (-.0965, 1.5880), (-.0850, 1.5580), (-.0680, 1.5180), (-.0420, 1.4750), (.0200, 1.4400), (.1000, 1.4300), (.1650, 1.4380)], (.045, 1.650), lambda p: .1152 - .003 * sm(p[:, 2], .06, .22) - .0135 * sm(-p[:, 1], -1.60, -1.49) * (.45 + .55 * sm(p[:, 2], .02, .14)), lambda p: 2.30 - .45 * sm(p[:, 2], .07, .17) * sm(-p[:, 1], -1.655, -1.595) - .08 * sm(-p[:, 2], 0, .09))
    port = cok('yan', cizgi([(.35, 1.7005), (.1870, 1.7005), (.1500, 1.6990), (.1150, 1.6930), (.0945, 1.6800), (.0840, 1.6560), (.0850, 1.6240), (.0975, 1.6000), (.1200, 1.5895), (.1600, 1.5840), (.1950, 1.5850), (.2280, 1.5895), (.35, 1.606)], keskin=(1, 11)), ham=True)
    etek0 = cok('yan', cizgi([(.35, 1.4960), (.2030, 1.4960), (.1700, 1.4960), (.1250, 1.5030), (.0800, 1.5165), (.0400, 1.5300), (.0000, 1.5430), (-.0450, 1.5560), (-.0840, 1.5680), (-.0950, 1.5710), (-.2, 1.5710), (-.2, 1.3), (.35, 1.3)], keskin=(1, 8, 9, 10, 11)), ham=True); etek = lambda q: etek0(q - np.column_stack([0 * q[:, 0], .0170 * (1 - rmp(np.abs(q[:, 0]), .006, .046)) * sm(-q[:, 2], .02, .06), 0 * q[:, 0]]))  # ensede V kesim
    g1, g2, g3 = oluk('ust', [(.0290, .1500, .0060), (.0270, .1000, .0105), (.0250, .0000, .0105), (.0215, -.0900, .0085)]), oluk('ust', [(.0640, .1300, .0050), (.0620, .0900, .0105), (.0560, .0000, .0105), (.0420, -.0850, .0085)]), oluk('yan', [(.0900, 1.7290, .0020), (.0550, 1.7330, .0085), (.0000, 1.7285, .0095), (-.0500, 1.7110, .0085), (-.0950, 1.6850, .0060)])
    r1, r2 = cok('on', [(.0125, 1.7450), (.0305, 1.7420), (.0300, 1.6690), (.0270, 1.6650), (.0150, 1.6650), (.0125, 1.6690)], .001), cok('on', [(.0360, 1.7350), (.0540, 1.7250), (.0525, 1.6680), (.0490, 1.6640), (.0390, 1.6640), (.0360, 1.6690)], .001)
    kanal_ = lambda q: yer(np.where((q[:, 1] > 1.70) & (q[:, 2] > -.078), g1(q), 1.), np.where((q[:, 1] > 1.70) & (q[:, 2] > -.070), g2(q), 1.), np.where(q[:, 2] < -.030, yer(np.where(q[:, 1] < 1.742, r1(q), 1.), np.where(q[:, 1] < 1.732, r2(q), 1.)), 1.), g3(q)); ust_, alt_ = alti(cizgi([(.0920, 1.6820), (.0300, 1.6870), (-.0400, 1.6790), (-.1200, 1.6590)]), 1.6820, 1.6590), alti(cizgi([(.0800, 1.6000), (.0100, 1.6130), (-.0500, 1.6150), (-.1200, 1.6090)]), 1.5900, 1.6090)
    cene = cok('yan', [(.0930, 1.6060), (.0350, 1.5290), (.0150, 1.5000), (.0150, 1.40), (.35, 1.40), (.35, 1.64), (.1120, 1.6400)]); pen = cok('yan', [(.2030, 1.5640), (.1290, 1.5700), (.1040, 1.5490), (.1220, 1.5220), (.1840, 1.5130), (.2010, 1.5300)], .006)
    def dis(p):
        d = B(p); x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; k = kanal_(p); d = d + .0030 * rmp(-k, 0, .0026) - .0012 * np.interp(k, [0, .0010, .0090], [1, 1, 0]) * (y > 1.68) * (1 - sm(z, .12, .16))
        d = d + .0042 * rmp(-ust_(p), 0, .0032) * sm(alt_(p), 0, .032) * (1 - sm(z, .055, .085)); d = d - .0022 * rmp(-cene(p), 0, .0022)
        return d - .0016 * (1 - rmp(port(p), .0095, .0125)) * sm(z, .06, .08) + .0030 * rmp(-pen(p), 0, .0050)
    fin = lambda q, d: np.maximum(np.abs(q[:, 1] - 1.5475) - .0032, d + .0040); agiz = cok('on', [(-.03, 1.5725), (.0370, 1.5705), (.0425, 1.5610), (.0345, 1.5285), (.0275, 1.5210), (-.03, 1.5195)], .003)
    kanal = [(cok('yan', [(.1970, 1.5575), (.1330, 1.5630), (.1130, 1.5480), (.1270, 1.5290), (.1810, 1.5205), (.1950, 1.5330)], .005), .03, None, 2, None), (lambda q: np.maximum(agiz(q), -fin(q, dis(q))), .03, lambda q: q[:, 2] > .15, 2, None),
        *[(oluk('ust', L), .0095, tepede, 1, 'petek') for L in ([(.0268, .0900, .0062), (.0262, .0200, .0066)], [(.0257, .0070, .0066), (.0238, -.0500, .0062)], [(.0612, .0820, .0060), (.0578, .0220, .0066)], [(.0568, .0090, .0066), (.0490, -.0480, .0060)])],
        *[(oluk('yan', L), .0095, None, 1, 'petek') for L in ([(.0420, 1.7325, .0050), (-.0040, 1.7280, .0062)], [(-.0170, 1.7245, .0062), (-.0620, 1.7050, .0050)])],
        *[(cok('on', L, .002), .0095, arkada, 1, 'petek') for L in ([(.0150, 1.7110), (.0290, 1.7080), (.0265, 1.6720), (.0155, 1.6720)], [(.0400, 1.7050), (.0530, 1.6970), (.0490, 1.6700), (.0385, 1.6710)])],
        *[(cok('on', L, .0015), .011, onde, 1, 'petek') for L in ([(.0150, 1.7330), (.0360, 1.7310), (.0390, 1.7190), (.0160, 1.7200)], [(.0480, 1.7270), (.0650, 1.7210), (.0670, 1.7090), (.0500, 1.7150)])]]
    dis_yuz = lambda q: dis(q) > -.0025; yama = [Yama('label', 'yan', (-.0190, 1.5820), .098, .0190, YAZI[0], -14, dis_yuz), Yama('stitch', 'arka', (0, 1.6050), .074, .0100, YAZI[2], 0, lambda q: dis_yuz(q) & (q[:, 2] < 0))]; cizik = lambda c: (cene(c) > 0) & (cene(c) < .0050)
    kask(p, dict(dis=dis, port=port, etek=etek, bos=cok('yan', [(.30, 1.64), (.30, 1.42), (.1150, 1.42), (.1250, 1.5250), (.1350, 1.5600), (.1300, 1.64)], .01), kanal=kanal, yama=yama, hedef=(2620, 890, 236), sinir=[cene, (lambda q: cene(q) - .0050, 2), cok_kos(kanal_, lambda q: q[:, 1] > 1.66)],
        boya=[('shellE', lambda c: (kanal_(c) < 0) & (c[:, 1] > 1.66)), ('frame', cizik, 2), ('shellB', lambda c: cene(c) < 0)]))
    q = ayni_yan(dis, [(.1100, 1.7230), (.1080, 1.7420), (.0780, 1.7120), (.0760, 1.7360), (.0560, 1.7070), (.0500, 1.7250), (.0580, 1.7480)], .0040)
    ist = [[(0, 1.7880, .2930), (.026, 1.7880, .2928), (.030, 1.7862, .2925), (.056, 1.7840, .2900), (.0690, 1.7795, .2850), (.0790, 1.7710, .2740)],
           [(0, 1.7905, .235), (.029, 1.7905, .235), (.033, 1.7882, .235), (.060, 1.7852, .235), (.0800, 1.7740, .235), (.0880, 1.7600, .235)],
           [(0, 1.7895, .175), (.032, 1.7895, .175), (.036, 1.7870, .175), (.064, 1.7820, .175), (.0890, 1.7650, .172), (.0975, 1.7440, .170)],
           [(0, 1.7860, .130), (.034, 1.7860, .130), (.038, 1.7835, .130), (.067, 1.7760, .128), q[1], q[0]],
           [(0, 1.7845, .104), (.034, 1.7845, .104), (.038, 1.7815, .103), (.068, 1.7710, .098), q[3], q[2]],
           [(0, 1.7843, .100), (.034, 1.7843, .100), (.038, 1.7812, .0985), (.069, 1.7680, .090), q[6], q[4]]]
    siperlik(p, dis, ist, ['plate', 'plate', 'plateB', 'plateB', 'plateB'], ((0, .5, 1, 1.5, 2, 2.5, 3, 4, 5), (0, 1, 2, 3, 4, 5), (0, 2, 5)), (None, None, (0, 3, 5)), [(2.55, 3.45, 2, 3)], (.25, .80, 0, 1, 'lace'), YAZI[1], (.2640, -.030, .058))
    n = np.array([1, .35, -.05]); c = ayni_yan(dis, [(.0665, 1.7180)], .0072)[0]
    for k in (1, 7): vida(p, c, n, .0066, k); vida(p, c * [-1, 1, 1], n * [-1, 1, 1], .0066, k)
    return dis, [(-.11, 1.6380), (-.05, 1.6460), (.03, 1.6480), (.10, 1.6435)]


# ---------------------------------------------------------------- Rox Openframe
def acik(p, H):
    B = Y.govde([(.1900, 1.4600), (.2000, 1.4960), (.2180, 1.5150), (.2320, 1.5500), (.2250, 1.5860), (.2060, 1.6300), (.1930, 1.6720), (.1880, 1.7040), (.1700, 1.7350), (.1200, 1.7640), (.0700, 1.7770), (.0250, 1.7800), (-.0200, 1.7750), (-.0600, 1.7550), (-.0900, 1.7180), (-.1070, 1.6700), (-.1030, 1.6300), (-.0960, 1.5900), (-.0830, 1.5560), (-.0650, 1.5150), (-.0400, 1.4750), (.0200, 1.4400), (.1000, 1.4300), (.1650, 1.4380)], (.045, 1.650), lambda p: .1158 - .003 * sm(p[:, 2], .06, .22) - .0140 * sm(-p[:, 1], -1.60, -1.49) * (.45 + .55 * sm(p[:, 2], .02, .14)), lambda p: 2.50 - .72 * sm(p[:, 2], .07, .17) * sm(-p[:, 1], -1.655, -1.595) - .10 * sm(-p[:, 2], 0, .09), keskin=(3, 4, 7, 8, 13, 15, 17))
    port = cok('yan', [(.35, 1.7010), (.1870, 1.7010), (.1190, 1.6960), (.0880, 1.6700), (.0870, 1.6180), (.1080, 1.5945), (.1500, 1.5850), (.2250, 1.5900), (.35, 1.606)], .007); etek = cok('yan', [(.35, 1.4960), (.2000, 1.4960), (.1500, 1.4985), (.0900, 1.5140), (.0300, 1.5330), (-.0300, 1.5500), (-.0830, 1.5660), (-.2, 1.5710), (-.2, 1.3), (.35, 1.3)], .003)
    kanat = alti(np.array([(.1000, 1.6920), (.0300, 1.6930), (-.0550, 1.6800), (-.1100, 1.6620)]), 1.6920, 1.6600); ense = alti(np.array([(.2350, 1.5700), (.1500, 1.5760), (.0850, 1.5830), (.0300, 1.6040), (-.0500, 1.6170), (-.1100, 1.6090)]), 1.5700, 1.6090); F1, F2 = faset(B, (.80, .60), lambda z: .0050 * sm(z, -.115, -.05) * (1 - sm(z, .10, .16)) - .004 * sm(z, .10, .16)), faset(B, (.965, .262), lambda z: .0022 * sm(z, -.115, -.05) * (1 - sm(z, .08, .12)) - .004 * sm(z, .08, .12))
    t1, t2 = cok('yan', [(.1960, 1.5615), (.1490, 1.5655), (.1650, 1.5265), (.1880, 1.5195), (.1945, 1.5290)], .0025), cok('yan', [(.1370, 1.5665), (.0880, 1.5740), (.0720, 1.5640), (.0930, 1.5420), (.1530, 1.5250)], .0025); cat = cok('yan', [(.1470, 1.5800), (.1350, 1.5800), (.1350, 1.5680), (.1610, 1.5060), (.1720, 1.5060), (.1720, 1.5150), (.1470, 1.5680)])
    def dis(p):
        d = B(p); x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; d = np.where(y > 1.68, np.maximum(np.maximum(d, F1(p)), F2(p)), d); ar = sm(-z, -.02, .095); ust = sm(y, 1.675, 1.70) * (1 - sm(z, .13, .17))
        d = d - omuz(kanat(p), .020, .034, .0012 + .0040 * ar, .0034 + .0040 * ar, .0030) * (1 - sm(z, .075, .105)); d = d - .0034 * np.interp(ense(p), [-.030, 0, .0032, .024], [0, 1, 0, 0]) * (1 - .3 * ar)
        g = np.interp(z, [-.11, -.05, .03, .10], [.78, .94, 1.0, .97]); d = d - ust * np.interp(x / g, [0, .0085, .0110, .0365, .0390, .0455, .0480, .0760], [.0030, .0030, -.0012, -.0012, .0024, .0024, -.0008, 0])
        return d - .0016 * (1 - rmp(port(p), .0080, .0105)) * sm(z, .06, .08) + .0026 * rmp(-yer(t1(p), t2(p)) + .0070, 0, .0030)
    kilit = lambda q, d: np.maximum(np.abs(q[:, 0]) - .0042, d + .0032); agiz = cok('on', [(-.03, 1.5735), (.0340, 1.5725), (.0400, 1.5620), (.0335, 1.5290), (.0265, 1.5205), (-.03, 1.5195)], .002); U, O_, S_ = (lambda L, d=.016: (cok('ust', L, .0025), d, tepede, 1, 'dark')), (lambda L, k, d=.016: (cok('on', L, .0025), d, k, 1, 'dark')), (lambda L, k=None, d=.016: (cok('yan', L, .0025), d, k, 1, 'dark'))
    kanal = [(t1, .03, None, 2, None), (t2, .018, None, 2, 'dark'), (lambda q: np.maximum(agiz(q), -kilit(q, dis(q))), .03, lambda q: q[:, 2] > .15, 2, None),
        U([(.0125, .0950), (.0350, .0920), (.0345, .0420), (.0125, .0360)]), U([(.0125, .0240), (.0345, .0290), (.0320, -.0230), (.0120, -.0300)]), U([(.0500, .0880), (.0700, .0780), (.0720, .0300), (.0490, .0230)]), U([(.0485, .0100), (.0715, .0160), (.0640, -.0310), (.0450, -.0420)]),
        O_([(.0100, 1.7290), (.0290, 1.7250), (.0270, 1.6850), (.0105, 1.6800)], arkada), O_([(.0390, 1.7180), (.0600, 1.7050), (.0560, 1.6790), (.0375, 1.6830)], arkada), O_([(.0120, 1.6000), (.0470, 1.6030), (.0420, 1.5810), (.0120, 1.5770)], arkada, .013), O_([(.0120, 1.7360), (.0390, 1.7340), (.0420, 1.7170), (.0140, 1.7180)], onde), O_([(.0520, 1.7300), (.0700, 1.7230), (.0720, 1.7080), (.0550, 1.7150)], onde),
        S_([(-.0050, 1.6010), (-.0560, 1.6080), (-.0700, 1.5960), (-.0240, 1.5830)], arkada, .013)]
    dis_yuz = lambda q: dis(q) > -.0025; yama = [Yama('label', 'yan', (.0430, 1.5560), .066, .0230, YAZI[1], -17.5, dis_yuz), Yama('stitch', 'arka', (0, 1.6480), .070, .0110, YAZI[2], 0, lambda q: dis_yuz(q) & (q[:, 2] < 0))]
    kask(p, dict(dis=dis, port=port, etek=etek, bos=cok('yan', [(.30, 1.64), (.30, 1.42), (.1150, 1.42), (.1250, 1.5250), (.1350, 1.5600), (.1300, 1.64)], .01), kanal=kanal, yama=yama, hedef=(2640, 890, 236), sinir=[kanat, ense, (cok_kos(cat, lambda q: q[:, 0] != 0), 2)],
        boya=[('shellE', lambda c: (kanat(c) < 0) & (ense(c) > 0)), ('shellB', lambda c: ense(c) < 0), ('frameB', lambda c: (cat(c) < 0) & (ense(c) < .004), 2)]))
    q = ayni_yan(dis, [(.1320, 1.7180), (.1300, 1.7380), (.1080, 1.7060), (.1060, 1.7300), (.0900, 1.7000), (.0860, 1.7200)], .0015)
    ist = [[(0, 1.7815, .2760), (.020, 1.7850, .2755), (.024, 1.7850, .2752), (.052, 1.7800, .2700), (.0640, 1.7740, .2640), (.0710, 1.7665, .2560)],
           [(0, 1.7840, .220), (.024, 1.7880, .220), (.028, 1.7880, .220), (.060, 1.7800, .220), (.0760, 1.7690, .218), (.0820, 1.7560, .216)],
           [(0, 1.7830, .170), (.027, 1.7870, .170), (.031, 1.7870, .170), (.066, 1.7750, .170), (.0880, 1.7560, .170), (.0930, 1.7360, .170)],
           [(0, 1.7800, .130), (.029, 1.7838, .130), (.033, 1.7836, .130), (.069, 1.7680, .130), q[1], q[0]],
           [(0, 1.7795, .1050), (.030, 1.7825, .1045), (.034, 1.7822, .1040), (.070, 1.7630, .1020), q[3], q[2]],
           [(0, 1.7793, .1020), (.030, 1.7822, .1015), (.034, 1.7819, .1010), (.070, 1.7600, .0960), q[5], q[4]]]
    siperlik(p, dis, ist, ['plateB', 'plateB', 'plate', 'plate', 'plate'], ((0, .5, 1, 1.5, 2, 2.5, 3, 4, 5), (0, 1, 2, 3, 4, 5), (0, 2, 5)), (None, None, (0, 3, 5)), [(2.05, 3.55, 2, 3)], (.25, .80, 0, 1, 'lace'), YAZI[3], (.2470, -.030, .040), bos=.0015)
    return dis, [(-.11, 1.6340), (-.05, 1.6440), (.03, 1.6470), (.10, 1.6435)]


# ---------------------------------------------------------------- Chime Transit
def transit(p, H):
    B = Y.govde([(.1980, 1.4600), (.2090, 1.4940), (.2230, 1.5170), (.2365, 1.5560), (.2260, 1.6050), (.2060, 1.6400), (.1935, 1.6750), (.1885, 1.7040), (.1790, 1.7300), (.1520, 1.7510), (.1150, 1.7680), (.0700, 1.7795), (.0250, 1.7825), (-.0150, 1.7770), (-.0520, 1.7600), (-.0820, 1.7310), (-.1010, 1.6940), (-.1075, 1.6560), (-.1050, 1.6200), (-.0980, 1.5880), (-.0870, 1.5580), (-.0700, 1.5180), (-.0450, 1.4750), (.0200, 1.4400), (.1000, 1.4300), (.1700, 1.4380)], (.045, 1.650), lambda p: .1156 - .004 * sm(p[:, 2], .06, .22) - .0140 * sm(-p[:, 1], -1.60, -1.49) * (.45 + .55 * sm(p[:, 2], .02, .14)), lambda p: 2.35 - .58 * sm(p[:, 2], .07, .17) * sm(-p[:, 1], -1.655, -1.595) - .10 * sm(-p[:, 2], 0, .09), keskin=(3, 4))
    port = cok('yan', cizgi([(.35, 1.7015), (.1875, 1.7015), (.1500, 1.6995), (.1130, 1.6930), (.0935, 1.6790), (.0850, 1.6540), (.0860, 1.6210), (.0980, 1.5990), (.1200, 1.5900), (.1600, 1.5860), (.1950, 1.5885), (.2280, 1.5930), (.35, 1.613)], keskin=(1, 11)), ham=True); etek = cok('yan', cizgi([(.35, 1.4940), (.2090, 1.4940), (.1700, 1.4945), (.1250, 1.5020), (.0800, 1.5160), (.0400, 1.5290), (.0000, 1.5400), (-.0450, 1.5520), (-.0840, 1.5650), (-.0950, 1.5700), (-.2, 1.5700), (-.2, 1.3), (.35, 1.3)], keskin=(1, 8, 9, 10, 11)), ham=True)
    kanat = alti(cizgi([(.0980, 1.6860), (.0550, 1.6990), (.0100, 1.7050), (-.0400, 1.7020), (-.0850, 1.6880), (-.1200, 1.6720)]), 1.6800, 1.6700); alt = alti(cizgi([(.2380, 1.5560), (.1800, 1.5600), (.1300, 1.5630), (.0800, 1.5720), (.0200, 1.5920), (-.0400, 1.6060), (-.1200, 1.6120)]), 1.5520, 1.6120); burun = cok_kos(cok('on', [(-.05, 1.62), (.0400, 1.62), (.0440, 1.5720), (.0330, 1.5280), (.0230, 1.47), (-.05, 1.47)]), lambda q: q[:, 2] > .15); F = faset(B, (.80, .60), lambda z: .0026 * sm(z, -.115, -.05) * (1 - sm(z, .10, .16)) - .004 * sm(z, .10, .16)); ek = cok('yan', [(.2060, 1.5600), (.1230, 1.5680), (.1080, 1.5550), (.1300, 1.5300), (.1880, 1.5240), (.2030, 1.5400)], .004)
    def dis(p):
        d = B(p); x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; d = np.where(y > 1.69, np.maximum(d, F(p)), d); ar = sm(-z, -.02, .095); ust = sm(y, 1.675, 1.70) * (1 - sm(z, .13, .17))
        d = d - omuz(kanat(p), .032, .060, .0022 + .0030 * ar, .0034 + .0026 * ar) * (1 - sm(z, .070, .100)); d = d - .0034 * (1 - .4 * ar) * np.interp(alt(p), [-.040, 0, .0036, .03], [0, 1, 0, 0])
        g = np.interp(z, [-.11, -.05, .03, .10], [.86, .96, 1.0, .97]); d = d - ust * np.interp(x / g, [0, .0150, .0180, .0480, .0520, .0700], [.0024, .0020, -.0014, -.0014, .0010, 0])
        return d - .0016 * (1 - rmp(port(p), .0100, .0125)) * sm(z, .06, .08) - (z > .15) * .0018 * rmp(-burun(p), 0, .0018) + .0030 * rmp(-ek(p), 0, .0034)
    dolu = lambda q: .0026 + .0042 * rmp(np.abs(np.abs(q[:, 0]) - .0125), .0014, .0030)
    kanal = [(cok('on', [(-.03, 1.5760), (.0290, 1.5760), (.0345, 1.5690), (.0280, 1.5350), (.0225, 1.5300), (-.03, 1.5300)], .002), dolu, lambda q: q[:, 2] > .15, 1, 'mesh'), (cok('yan', [(.1975, 1.5545), (.1340, 1.5610), (.1200, 1.5520), (.1370, 1.5360), (.1840, 1.5305), (.1960, 1.5420)], .002), .0068, None, 1, 'mesh'),
        (cok('on', [(-.03, 1.7340), (.0130, 1.7335), (.0110, 1.7195), (-.03, 1.7190)], .0015), .012, onde, 1, 'dark'), (cok('on', [(.0330, 1.7300), (.0600, 1.7230), (.0630, 1.7110), (.0350, 1.7175)], .0015), .012, onde, 1, 'dark'),
        (cok('ust', [(.0230, .0880), (.0400, .0820), (.0400, .0080), (.0250, .0000)], .003), .012, tepede, 1, 'dark'), (cok('ust', [(.0250, -.0140), (.0395, -.0080), (.0370, -.0540), (.0250, -.0620)], .003), .012, tepede, 1, 'dark'), (cok('on', [(.0170, 1.7120), (.0400, 1.7050), (.0360, 1.6810), (.0170, 1.6770)], .003), .012, arkada, 1, 'dark'), (cok('on', [(.0420, 1.5980), (.0680, 1.6000), (.0620, 1.5810), (.0430, 1.5780)], .002), .012, arkada, 1, 'dark')]
    dis_yuz = lambda q: dis(q) > -.0025; yama = [Yama('label', 'yan', (.0200, 1.5600), .108, .0250, YAZI[0], -16.5, dis_yuz), Yama('stitch', 'arka', (0, 1.5880), .070, .0120, YAZI[2], 0, lambda q: dis_yuz(q) & (q[:, 2] < 0))]; cizik = lambda c: (alt(c) > .0045) & (alt(c) < .0085)
    kask(p, dict(dis=dis, port=port, etek=etek, bos=cok('yan', [(.30, 1.64), (.30, 1.42), (.1150, 1.42), (.1250, 1.5250), (.1350, 1.5600), (.1300, 1.64)], .01), kanal=kanal, yama=yama, hedef=(2560, 890, 236), sinir=[kanat, alt, burun, (lambda q: alt(q) - .0045, 2), (lambda q: alt(q) - .0085, 2)],
        boya=[('shellE', lambda c: (kanat(c) < 0) & (alt(c) > 0)), ('frame', cizik, 2), ('shellB', lambda c: alt(c) < 0), ('shellC', lambda c: burun(c) < 0)]))
    q = ayni_yan(dis, [(.1080, 1.7120), (.1080, 1.7380), (.0780, 1.7020), (.0770, 1.7300), (.0560, 1.6980), (.0510, 1.7160), (.0600, 1.7420)], .0035)
    ist = [[(0, 1.7900, .3000), (.040, 1.7895, .2990), (.0620, 1.7860, .2950), (.0720, 1.7780, .2880), (.0780, 1.7690, .2780)],
           [(0, 1.7920, .235), (.043, 1.7915, .235), (.0650, 1.7870, .235), (.0810, 1.7730, .235), (.0870, 1.7570, .235)],
           [(0, 1.7905, .175), (.046, 1.7895, .175), (.0670, 1.7840, .175), (.0880, 1.7630, .174), (.0950, 1.7370, .172)],
           [(0, 1.7875, .125), (.048, 1.7860, .125), (.0690, 1.7780, .124), q[1], q[0]],
           [(0, 1.7855, .094), (.049, 1.7815, .0935), (.0700, 1.7720, .0890), q[3], q[2]],
           [(0, 1.7853, .091), (.049, 1.7812, .0905), (.0700, 1.7705, .0850), q[6], q[4]]]
    siperlik(p, dis, ist, ['plate', 'plate', 'plate', 'plateB'], ((0, .5, 1, 1.5, 2, 2.5, 3, 4, 5), (0, 1, 2, 3, 4, 5), (0, 2, 5)), (None, None, (0, 2, 4)), [(3.15, 3.85, 1, 2)], (.35, .95, 0, 1, 'lace'), YAZI[1], (.2570, -.036, .084))
    n = np.array([1, .30, -.05]); c = ayni_yan(dis, [(.0680, 1.7110)], .0068)[0]
    for k in (1, 7): vida(p, c, n, .0066, k); vida(p, c * [-1, 1, 1], n * [-1, 1, 1], .0066, k)
    return dis, [(-.11, 1.6440), (-.05, 1.6490), (.03, 1.6500), (.10, 1.6435)]


# ---------------------------------------------------------------- parçalar
def yap(f):
    def g(H): p = SPart('kask', H.rig); f(p, H); p.opt.update(ilk=1, scale=.02, floor=.42, floors={'mesh': .75, 'petek': .8}, calm=1); return p
    return g
def kayis(f):
    """Gözlük kayışı: kabuğun üstünden enseye."""
    def g(H): dis, yol = f(SPart('bos', H.rig), None); p = SPart('kayis', H.rig); p.opt = {'ilk': 1, 'scale': [.3, .3, .2, .2], 'floor': .3, 'alone': True, 'own': True}; return K.kayis(p, dis, yol, KULAK, KH, .0020)
    return g
YAZI = ((.01, .82, .98, .17), (.01, .65, .30, .15), (.33, .65, .56, .15), (.01, .50, .48, .12), (.51, .50, .48, .12))  # atlastaki yazı şeritleri (x, y, en, boy); kayış K.KAYIS karesindedir
KALIP = {'d4': d5, 'anayol': anayol, 'acik': acik, 'transit': transit}
PARTS = {**{a: yap(f) for a, f in KALIP.items()}, **{a + '.kayis': kayis(f) for a, f in KALIP.items()}}
META = {'ilk': 1, 'kayis': K.KAYIS, 'yazi': {'d4': {'label': [*YAZI[0], .132, .0225], 'stitch': [*YAZI[2], .064, .019], 'lace': [*YAZI[1], .056, .042]}, 'anayol': {'label': [*YAZI[0], .098, .019], 'stitch': [*YAZI[2], .074, .010], 'lace': [*YAZI[1], .058, .030]},
    'acik': {'label': [*YAZI[1], .066, .023], 'stitch': [*YAZI[2], .070, .011], 'lace': [*YAZI[3], .040, .030]}, 'transit': {'label': [*YAZI[0], .108, .025], 'stitch': [*YAZI[2], .070, .012], 'lace': [*YAZI[1], .084, .036]}}}
