"""Uzakta duran seyircinin biçimi: aynı insanın aynı halkalarından daha az satır ve sütun, dokusuz (rengi köşesinde). Sadeleştirici yoktur: bütçeye sığan en iyi seçki parça parça yükseltilir (TARIF, YUKSELT).
Göz, kaş ve ağız ayrı küçük levhalardır: yüz bu uzaklıkta da okunur. Dondurup paketleyen: seyirci.py."""
import numpy as np
from scipy.spatial import cKDTree
from .kisi import BS, tum
from .mesh import unit
from .orgu import Izgara
from .sac import SATIR

lin = lambda h: np.array([int(h[i:i + 2], 16) / 255. for i in (1, 3, 5)]) ** 2.2
BUTCE = {'s_foto': (960, 384, 96), 's_baba': (238, 96, 72), 's_bebe': (146, 72, 26)}  # çocuk babasının omzundadır: ikisi bir biçimdir
OLAGAN = (384, 168, 72)
def halka(p, i, R, C):
    """Seçilen satır ve sütunlardan üçgenler; sütun başa kapanır. R'deki -1 satırı tek noktada (son satırın ilk köşesi) toplanır."""
    G = [[i[r][c] for c in C] + [i[r][C[0]]] if r >= 0 else [i[-1][0]] * (len(C) + 1) for r in R]; T = Izgara(G, np.zeros((len(G), len(C) + 1, 2)), ayna=0).ucgen()[0]; return T[:, ::-1] if p.ters else T
def _uzak(I, p, sade=False, otur=False):
    """En uzak biçim (72 üçgeni geçmez): dört köşe baş ve saç, altı köşe gövde, üç köşe kol ve bacak, koni el, ayak. sade: gövdenin üstü de açık kalır; otur: pantolonun dizi vardır, paçası sivrilir."""
    g, i = p.grup, p.g.id; n = len(i); dort = [0, 4, 9, 14]
    if g == 'bas': return halka(p, i, [BS['boyunalt'] if not I.kim.get('acik') else 0, BS['alin']], dort)
    if g == ('baslik' if I.kim.get('baslik') else 'sac') and p.kad[3] or (g == 'sac' and I.kim.get('baslik') and I.kim['sac'] == 'uzun'):
        if g == 'sac' and I.kim.get('baslik'): return None
        a, b = p.kad[3][0][0], SATIR.index('ust'); T = halka(p, i, [a, b], dort); q = [i[b][c] for c in dort]; K = np.array([[q[0], q[1], q[2]], [q[0], q[2], q[3]]]); return np.concatenate([T, _yukari(I, K)])
    if g == 'ust' and i.shape[1] == 13: T = p.g.ucgen([1, 9], [0, 2, 4, 6, 8, 10, 12], at=p.at(3))[0]; T = T[:, ::-1] if p.ters else T; return T if sade else np.concatenate([T, _kapak(I, i)])
    if g == 'ust': return halka(p, i, [0, n - 2], [0, 3, 5])
    if g == 'kol': return halka(p, i, [0, n - 1], [0, 3, 5])
    if g == 'alt' and i.shape[1] == 13 and I.altur == 'etek': return ucgen(I, p, ([0, 4], tum([0, 3, 6], 6)), 3)
    if g == 'alt' and i.shape[1] == 9: return halka(p, i, [0, 4, -1] if otur and n == 10 else [0, n - 2], [1, 4, 7])
    if g == 'bacak': return halka(p, i, [0, -1 if sade or I.altur == 'etek' else n - 1], [1, 4, 7])
    if g == 'ayak': T = Izgara([[i[1][c] for c in (0, 3, 7, 10)], [i[4][5]] * 4], np.zeros((2, 4, 2)), ayna=5).ucgen()[0]; return T[:, ::-1] if p.ters else T
    return None
def _yukari(I, K): V = I.O.V[K]; n = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0])[:, 1]; return np.where((n < 0)[:, None], K[:, ::-1], K)
def _kapak(I, i): return _yukari(I, np.array([[i[9][6], i[9][8], i[9][0]], [i[9][6], i[9][0], i[9][4]]]))  # omuzların arası: boynun çevresi yukarıdan boş görünmez
def tarif(I, k, otur=False):
    """-> parça başına üçgenler. k: 1 orta, 2 uzak, 3 en uzak kademeden başlar; 4 onun kısıtlısı, 5 en sade biçim, 6 onun da üstü açığı, 7 omuzdaki çocuk (baş ve gövde). otur: ayakkabı sadeleşir ki dize halka kalsın."""
    out = []
    for p in I.P:
        if k == 7: t = ucgen(I, p, ([1, 9], [0, 4, 8, 12]), 3) if p.g.id.shape[1] == 13 and p.grup == 'ust' else _uzak(I, p) if p.grup in ('bas', 'baslik') else None
        elif k >= 5: t = _uzak(I, p, k == 6 or otur, otur)
        elif p.grup in ('bp', 'kulak', 'corap', 'kupe', 'yaka') or k == 4 and p.grup == 'sac' and I.kim.get('baslik'): t = None
        elif k == 3 and otur and p.grup == 'ayak': t = _uzak(I, p)
        elif k in (3, 4) and otur and p.g.id.shape == (10, 9) and p.grup == 'alt': t = halka(p, p.g.id, [0, 4, 8], [1, 4, 7])
        elif k == 4 and p.grup == 'kol': t = halka(p, p.g.id, [0, len(p.g.id) - 2], [0, 3, 5])  # kol ucuna dek dolu kalır: kalkan el diken gibi görünmez
        elif k == 4 and p.grup == 'ayak' or k == 4 and p.grup == 'ust' and p.g.id.shape[1] != 13: t = _uzak(I, p)
        else: t = ucgen(I, p, p.kad[2] if p.grup == 'esya' and k > 1 else p.kad[min(k, 3)], min(k, 3))
        if t is not None and len(t) and p.grup == 'ust' and p.g.id.shape[1] == 13 and k in (3, 4): t = np.concatenate([t, _kapak(I, p.g.id)])
        out.append(np.zeros((0, 3), int) if t is None else t)
    return out
def ucgen(I, p, q, k):
    if not q: return np.zeros((0, 3), int)
    T = p.g.ucgen(*q, at=p.at(k))[0]; return T[:, ::-1] if p.ters else T
YUKSELT = ['esya', 'bas', 'gozluk', 'siper', 'baslik', 'topuz', 'sac', 'ayak', 'kol', 'ust', 'alt', 'bacak', 'onluk']
def sec(I, butce, otur=False):
    """-> (parça başına üçgenler, sisirme için kademe, yüz levhalarının sayısı)"""
    gun = I.kim.get('gozluk') == 'gunes'; levha = lambda L: L - (8 if L == 16 else 4) * gun if L else 0
    for k in range(1, 8):
        T = tarif(I, k, otur); L = 16 if k < 3 else 8 if k < 5 or k < 7 and butce > 72 else 0; n = sum(map(len, T)) + levha(L)
        if n <= butce or k == 7: break
    kd = [min(k, 3)] * len(I.P); uz = k >= 5
    for hedef in range(min(k, 4) - 1 if k < 5 else 3, 0, -1):
        for g in YUKSELT:
            j = [i for i, p in enumerate(I.P) if p.grup == g and p.kad[hedef]]
            if not j or k == 7 or (g == 'sac' and I.kim.get('baslik')): continue
            y = [ucgen(I, I.P[i], I.P[i].kad[hedef], hedef) for i in j]; f = sum(map(len, y)) - sum(len(T[i]) for i in j)
            if 0 < f <= butce - n:
                for i, t in zip(j, y): T[i], kd[i] = t, hedef
                if g == 'alt': uz = False
                n += f
    if L == 8 and n + 8 <= butce: L = 16
    return T, kd, L, uz
_karo = {}
def karoresmi(I, ad):
    from halk_kadro import KARO, karolari
    q = karolari(I.kim)[ad]
    if q is None:
        if not hasattr(I, '_yk'): I._yk = I.yuzkaro(160, 160) / 255.
        return I._yk
    if q not in _karo: _karo[q] = np.clip(KARO[q][2](), 0, 1)
    return _karo[q]
def boya(I, p, V, N, T, n=24):
    """Parçanın yakın kademesinden renk: her üçgen altındaki asıl yüzeyin ortanca rengini alır; köşede yalnız yakın renkler harmanlanır. -> (köşe no, renk (doğrusal), T)"""
    k0 = next(k for k in range(4) if p.kad[k]); T0, U0 = I.par[k0][I.P.index(p)]; im = karoresmi(I, p.karo); g = np.random.default_rng(1); A = np.linalg.norm(np.cross(I.O.V[T0[:, 1]] - I.O.V[T0[:, 0]], I.O.V[T0[:, 2]] - I.O.V[T0[:, 0]]), axis=1) + 1e-9; f = g.choice(len(T0), 5000, p=A / A.sum()); b = g.dirichlet([1, 1, 1], 5000); P = (I.O.V[T0[f]] * b[..., None]).sum(1); uv = (U0[f] * b[..., None]).sum(1); a = (I.ao[p.grup][T0[f]] * b).sum(1); a = np.clip((.62 + .48 * a) if p.grup == 'bas' else (.42 + .72 * a), 0, 1)
    h, w = im.shape[:2]; C = im[np.clip(((1 - uv[:, 1]) * h).astype(int), 0, h - 1), np.clip((uv[:, 0] * w).astype(int), 0, w - 1)] ** 2.2 * a[:, None]; bb = np.array([[1, 1, 1], [4, 1, 1], [1, 4, 1], [1, 1, 4], [2, 2, .4], [2, .4, 2], [.4, 2, 2]]); bb /= bb.sum(1, keepdims=True); q = np.einsum('kj,tjc->tkc', bb, V[T]).reshape(-1, 3); _, i = cKDTree(P).query(q, k=n); c = C[i].reshape(len(T), -1, 3); c = np.median(c, 1) if p.grup in ('bas', 'sac') or I.kim['karo']['ust'] == 'gorevli' and p.karo == 'ust' else c.mean(1); ar = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1); G = {}; out = np.zeros(T.shape, int); vi, cl = [], []
    for t in np.argsort(-ar):
        for j in range(3):
            L = G.setdefault(T[t, j], []); s = next((s for s in L if np.abs(np.sqrt(cl[s][0] / cl[s][1]) - np.sqrt(c[t])).max() < {'bas': .6, 'ust': .30, 'sac': .5}.get(p.grup, .20)), None)
            if s is None: s = len(vi); vi.append(T[t, j]); cl.append([np.zeros(3), 0.]); L.append(s)
            cl[s][0] = cl[s][0] + c[t] * ar[t]; cl[s][1] += ar[t]; out[t, j] = s
    vi, cl = np.array(vi, int), np.array([a / max(b, 1e-12) for a, b in cl]); y = I.kim['yuz']
    if p.grup == 'bas' and y.get('sakal') and y.get('sakaltip', 'tam') != 'biyik': m = np.isin(vi, [p.g.id[BS[a]][c] for a in ('ceneici', 'cene', 'cukur') for c in range(4, 15)]); cl[m] = cl[m] * .2 + lin(y['sakal']) * .65  # sakal yüzün boyasındadır; burada çene köşelerinin rengi olur
    return vi, cl, out
def levhalar(I, L, V, T):
    """Göz, kaş, ağız: yüzün hemen önünde dörtgenler. V, T: bu kademenin başı; levhanın her köşesi onun yüzeyine oturur."""
    if not L: return []
    k = I.kim['yuz']; q = {a: I.O.V[i] for a, i in I.isr.items()}; o = []; gz = lin('#f1ece4') * .8; ir = lin(k.get('goz', '#5b3a22')) * .5; dud = lin(k.get('dudak', '#b8665c')) * .8; ks = lin(k.get('kas', '#3a271b')) * .8; ten = lin(I.kim['renk'][5]); A, B, C = V[T].transpose(1, 0, 2); D = (B[:, 0] - A[:, 0]) * (C[:, 1] - A[:, 1]) - (C[:, 0] - A[:, 0]) * (B[:, 1] - A[:, 1])
    def yuzey(x, y):
        with np.errstate(all='ignore'): v = ((x - A[:, 0]) * (C[:, 1] - A[:, 1]) - (C[:, 0] - A[:, 0]) * (y - A[:, 1])) / D; w = ((B[:, 0] - A[:, 0]) * (y - A[:, 1]) - (x - A[:, 0]) * (B[:, 1] - A[:, 1])) / D; z = A[:, 2] * (1 - v - w) + B[:, 2] * v + C[:, 2] * w
        m = (v >= -.02) & (w >= -.02) & (v + w <= 1.02) & (np.abs(D) > 1e-9); return z[m].max() if m.any() else q['dis'][2]
    def ekle(P, c, on=.003):
        o_ = np.mean(P, 0); z = [yuzey(x, y) for x, y in P]; f = max(yuzey(*o_) - np.mean(z), 0); P = np.array([[x, y, a + on + f] for (x, y), a in zip(P, z)]); n = np.cross(P[1] - P[0], P[3] - P[0]); o.append((P if n[2] > 0 else P[::-1], c))
    ic, dis, ust, alt = q['ic'], q['dis'], q['ust'], q['alt']; w = (dis[0] - ic[0]) * 1.12; h = max(ust[1] - alt[1], w * .40) * 1.15; mx, my = (ic[0] + dis[0]) / 2, (ust[1] + alt[1]) / 2; yakin = L > 8
    for s in (1, -1):
        if I.kim.get('gozluk') != 'gunes':
            if yakin: r = h * .56; ekle([(s * (mx - w * .56), my - h * .05), (s * mx, my - h * .60), (s * (mx + w * .56), my + h * .05), (s * mx, my + h * .60)], gz); ekle([(s * (mx + a * r), my + b * r + h * .04) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], ir, .0045)
            else: ekle([(s * (mx + a * w * .40), my + b * h * .50) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], ir * .5 + ten * .10)
        if yakin: y = q['kas'][1] + h * .18; t = h * .19 * k.get('kaskal', 1.); ekle([(s * a, y + b) for a, b in ((mx - w * .60, -t), (mx + w * .62, -t * .6), (mx + w * .62, t * .6), (mx - w * .60, t))], ks)
        kx = q['agiz'][0] * 1.10; dy = max((q['ustd'][1] - q['altd'][1]) * .40, .0045); y = q['orta'][1]; ekle([(0, y - dy), (s * kx, y + dy * .55), (s * kx * .97, y + dy * .95), (0, y + dy * .6)], dud)
    return o
def bicim(I, butce, otur=False):
    """-> {V, N, W, C (doğrusal, yuvasının boyası katılmamış), slot, T}"""
    T, kd, L, uz = sec(I, butce, otur); O = I.O; govde = next(p for p in I.P if p.grup == 'ust' and p.g.id.shape[1] == 13).g.id[1]; bel = O.V[govde][:, 1].max() + .03; X = {a: [] for a in 'VNWCST'}; n = 0
    for p, t, c in zip(I.P, T, kd):
        if not len(t): continue
        V = O.V + I.kay[c]
        if uz and p.grup == 'alt' and p.g.id.shape[1] == 9: V = V.copy(); V[p.g.id[0], 1] = np.maximum(V[p.g.id[0], 1] + .055, bel)  # kalça çizilmez: bacak gömleğin içine uzanır
        if p.grup == 'bas' and not np.isin(p.g.id[BS['cene']], t).any(): V = V.copy(); b = p.g.id[BS['boyunalt'] if not I.kim.get('acik') else 0]; o = V[b].mean(0) * [1, 0, 1]; V[b] = o + (V[b] - o) * [.58, 1, .62]  # çenesiz baş boyna doğru daralır: direk gibi inmez
        v, c, t2 = boya(I, p, V, I.N[p.grup], t); X['V'].append(V[v]); X['N'].append(I.N[p.grup][v]); X['W'].append(O.W[v]); X['C'].append(c); X['S'].append(np.full(len(v), p.yuva)); X['T'].append(t2 + n); n += len(v)
    j = next(i for i, p in enumerate(I.P) if p.grup == 'bas')
    for P, c in levhalar(I, L, O.V + I.kay[kd[j]], T[j]): X['V'].append(P); X['N'].append(unit(P * [6, 0, 0] + [0, .1, 1])); X['W'].append(np.tile(np.eye(13)[2], (4, 1))); X['C'].append(np.tile(c, (4, 1))); X['S'].append(np.zeros(4, int)); X['T'].append(np.array([[0, 1, 2], [0, 2, 3]]) + n); n += 4
    X = {a: np.concatenate(b) for a, b in X.items()}; X['V'][:, 1] = np.maximum(X['V'][:, 1], 0); return dict(V=X['V'], N=X['N'], W=X['W'], C=X['C'], slot=X['S'], T=X['T'])
def kademeler(I, ad='', otur=False): return [bicim(I, b, otur) for b in BUTCE.get(ad, OLAGAN)]
