"""Forma (uzun ve kısa kollu): gövdeden çıkarılan kutu kesim kalıp, sürüş duruşunda serilir. Örnek modül: öteki giysiler aynı akışı izler.
Atlas (formanın kendi karesi 0..1): ön ve arka pano üstte, kollar altta (u: omuzdan bileğe), en altta fitilli yaka/manşet şeridi."""
import numpy as np
from jf import body as B, cloth as C, pbd, mesh as M
from jf.soft import SPart

ON, SIRT, KOL_L, KOL_R = 0, 1, 2, 3; ATLAS = 'forma'; SIZE = 1024
BOX = {ON: (.004, .392, .492, .604), SIRT: (.504, .392, .492, .604), KOL_L: (.004, .022, .492, .360), KOL_R: (.504, .022, .492, .360)}; OLCEK = .70  # metre -> atlas (gövde ile kolların sınırı .387: src/models/gear/forma.js)
KOL = {'uzun': (.555, .023, .023, .85), 'kisa': (.250, .022, .015, .60)}  # kol: omuzdan ağza uzunluk, omuzda ve ağızda bolluk (m), dirseğe dek düz iniş payı
RIB = (.003, .015); ASTAR = (.38, .06, .10, .24)  # fitilli şeridin atlastaki düşey aralığı; kısa kolun astarı (düz renk, kolun kullanmadığı yer)
N = 1  # bölme sayısı (1: hızlı önizleme)
BOYUN = ((0, 1.40, .004), (0, 1.56, .040), .083); ETEK = (.900, .862)  # boyun deliği (eksen altı, üstü, yarıçap), etek yüksekliği (ön, arka)


def arm_tube(R, s): return C.Tube([R.pos('arm', s), R.pos('fore', s), R.pos('hand', s)], (0, 0, 1))
def arm_w(H, W=None): W = H.W if W is None else W; R = H.rig; return np.stack([sum(W[:, R(n, s)] for n in ('arm', 'elbow', 'fore', 'twist', 'hand')) + W[:, [R(f'f{i}{k}', s) for i in range(4) for k in 'abc'] + [R('t' + k, s) for k in 'abc']].sum(1) + .5 * W[:, R('shoulder', s)] for s in (0, 1)], 1)
def neck(P):
    """Boyun deliğine işaretli uzaklık (eksi: deliğin içi)."""
    a, b, r = np.array(BOYUN[0]), np.array(BOYUN[1]), BOYUN[2]; d = B.unit(b - a); v = P - a; h = v @ d; q = v - h[:, None] * d; ang = np.arctan2(q[:, 0], q[:, 2]); co = np.cos(ang); k = r - .003 + .034 * B.smooth(.05, .85, co) - .004 * np.cos(2 * ang) * B.smooth(.3, -.1, co); e = np.linalg.norm(q, axis=1) - k; f = np.where(co > 0, 1.428 + .055 * np.clip(1 - co, 0, .62), 1.462) - P[:, 1]; m = np.maximum(e, f) + .5 * np.maximum(.030 - np.abs(e - f), 0) ** 2 / .060; return np.where(h > -.05, m, 1.0)  # önde ve arkada yüzey silindire koşuttur: orada delik yükseklikle kesilir, yanda yarıçapla
def side(P): return P[:, 2] - np.interp(P[:, 1], [1.05, 1.30, 1.46], [.022, -.020, -.010])  # yan dikiş, üstte omuz dikişi: koltuk altında kolun alt dikişiyle buluşur
def armhole(s): return lambda P: (P[:, 0] * (1 - 2 * s) - .172) * .9876 + (P[:, 1] - 1.478) * .158  # omuz başından koltuk altına düz kesim: dikiş tek düzgün halkadır


def pattern(H, name):
    """Kalıp: gövde + bolluk, kutu kesim, düzgün kenarlar. -> X, F, kol eksenleri"""
    cuff, e0, e1, slack = KOL[name]; R, V = H.rig, H.V; W = H.W[H.F].mean(1); c = V[H.F].mean(1); aw = arm_w(H); af = arm_w(H, W); tubes = [arm_tube(R, s) for s in (0, 1)]; y0 = ETEK[1] + (ETEK[0] - ETEK[1]) * B.smooth(-.08, .13, c[:, 2]); m = (H.region[H.F].max(1) < 250) & (neck(c) > 0) & (c[:, 1] > y0 - .004) & (W[:, R('head')] < .5)
    for s in (0, 1): m &= ~((af[:, s] > .5) & (tubes[s].to(c)[0] > cuff))
    m = C.biggest(H.F, m)
    y = V[:, 1]; ease = .012 + .020 * B.smooth(1.44, 1.22, y); a = aw.max(1); ease = ease * (1 - a) + np.interp(np.min([tubes[s].to(V)[0] + (aw[:, s] < .5) * 9 for s in (0, 1)], 0), [.06, cuff], [e0, e1]) * a; ease = .006 + (ease - .006) * B.smooth(.0, .075, neck(V)); X, F, u = C.shell(H, m, ease, 26); a = aw[u]; tb = C.Tube([(0, 1.33, .030), (0, ETEK[1] - .01, .030)], (0, 0, 1)); X = C.boxy(X, tb, np.clip(1 - a.max(1) * 1.6, 0, 1), 0, 1.33 - ETEK[1], .9, flare=.006)
    for s in (0, 1): X = C.boxy(X, tubes[s], B.smooth(.45, .95, a[:, s]), .06, cuff, slack)
    X = C.spread(C.relax(X, F, 8, .5, keep=.5), F)
    for L in C.loops(F):
        q = X[L].mean(0); s = 0 if q[0] > 0 else 1; C.curve_smooth(X, L, 5)
        if abs(q[0]) > .15:
            t = tubes[s]; X = C.hemline(X, F, L, t.at(np.array([cuff]))[0], t.d[-1] if cuff > t.l[0] else t.d[0])
            if name == 'kisa': S_, a_, r_ = t.to(X); m_ = (np.abs(S_ - cuff + .045) < .012) & (a[:, s] > .5); cs = lambda i: np.c_[np.cos(a_[i]), np.sin(a_[i])]; r0 = r_[m_][C.cKDTree(cs(m_)).query(cs(L), k=4)[1]].mean(1); X = X + C.diffuse(F, len(X), L, t.back(S_[L], a_[L], r0) - X[L], 4)  # kısa kolun ağzı daralmadan düz iner
        elif q[1] > 1.2:
            for _ in range(6): N = B.normals(X, B.tri(F))[L]; P = X[L]; G = np.stack([(neck(P + e) - neck(P - e)) * 500 for e in np.eye(3) * 1e-3], 1); g = G - N * (G * N).sum(1)[:, None]; X = X + C.diffuse(F, len(X), L, -g * (np.clip(neck(P), -.02, .02) / np.maximum((g * g).sum(1), .2))[:, None], 6)
        else: a_, b_ = np.array([0, ETEK[0], .13]), np.array([0, ETEK[1], -.08]); d = b_ - a_; X = C.hemline(X, F, L, a_, np.array([0, -d[2], d[1]]), axis=(0, 1, 0))
        C.curve_smooth(X, L, 3)
    return X, F, tubes


def alt(t, P): S, a, r = t.to(P); x, y = (e[0] for e in t.frame(np.array([.15]))); a = a - np.arctan2(-y[1], -x[1]); return r * np.sin(a), r * np.cos(a)  # kol altı çizgisine uzaklık; ikincisi > 0: kolun alt yarısı
def kes(T, f, m, rim):
    """Üçgen ağı f = 0 çizgisinden keser (iki ucu da m'de olan kenarlar). Çizgiye 1,2 mm'den yakın köşe çizgide sayılır, açık kenarda (rim) çizgi en yakın köşeye bağlanır. -> üçgenler, yeni köşeler (a, b, t)"""
    f = np.where(np.abs(f) < .0012, 0, f); e, inv = np.unique(np.sort(np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0, return_inverse=True); x = lambda: m[e].all(1) & (f[e[:, 0]] * f[e[:, 1]] < 0)
    k = x() & rim[e].all(1); f[np.where(np.abs(f[e[k, 0]]) < np.abs(f[e[k, 1]]), e[k, 0], e[k, 1])] = 0; k = x(); a, b = e[k].T; no = np.full(len(e), -1); no[k] = len(f) + np.arange(k.sum()); c = no[inv.reshape(-1)].reshape(3, -1).T; n = (c >= 0).sum(1); out = [T[n == 0]]
    for q in range(3):  # q: kesilen tek kenar ya da kesilmeyen tek kenarın karşısındaki köşe
        A, B_, C_ = (T[:, (q + i) % 3] for i in range(3)); i = (n == 1) & (c[:, q] >= 0); p = c[i, q]; out += [np.stack([A[i], p, C_[i]], 1), np.stack([p, B_[i], C_[i]], 1)]; i = (n == 2) & (c[:, (q + 1) % 3] < 0); p, r = c[i, q], c[i, (q + 2) % 3]; out += [np.stack([A[i], p, r], 1), np.stack([p, B_[i], C_[i]], 1), np.stack([p, C_[i], r], 1)]
    i = n == 3; out += [np.stack([T[i, 0], c[i, 0], c[i, 2]], 1), np.stack([c[i, 0], T[i, 1], c[i, 1]], 1), np.stack([c[i, 2], c[i, 1], T[i, 2]], 1), c[i]]; return np.vstack(out), (a, b, f[a] / (f[a] - f[b]))


def yuvarla(P): k = np.abs(np.fft.fftfreq(len(P)) * len(P)); return np.fft.ifft(np.fft.fft(P, axis=0) * np.exp(-(k / 3.2) ** 4)[:, None], axis=0).real  # kapalı eğrinin ince dalgaları silinir, boyu korunur


def ac(v, X, F, S, izin):
    """Serilen kumaşın kendi üstüne katlanıp buruştuğu yeri (yüzü çevresine ters dönen üçgenler) bulur; orada kumaş kalıbın (X) çevresiyle birlikte kaymış hâlini alır, böylece desen de gerilmez. v: bağlama uzayı (orada kalça bükük değildir), S: gövde, izin: dokunulabilen köşeler."""
    T = B.tri(F); L = C.laplace(F, len(v)); lp = np.concatenate(C.loops(F)); hep = np.zeros(len(v))
    for _ in range(3):
        q = B.unit(np.cross(v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]])); k = (q * B.normals(C.relax(v, F, 60, .6), T)[T].mean(1)).sum(1); m = np.zeros(len(v), bool); m[T[k < .25]] = True
        for _ in range(3): m = L @ m.astype(float) > .01
        m &= izin; sab = np.where(~m)[0]; hep[m] = 1; D = v - X
        if not m.any(): break
        for l in C.loops(F):  # kenar kendi eğrisi boyunca gerilir
            P, g = D[l], m[l]
            for _ in range(400): P[g] = (P + (np.roll(P, 1, 0) + np.roll(P, -1, 0)) * 4.5)[g] / 10
            D[l] = P
        d = S.near(v)[3]; d[m] = np.median(d[~m & (L @ m.astype(float) > 0)]); d = C.relax(d[:, None], F, 200, .8, fix=sab)[:, 0]; v = X + C.relax(D, F, 400, .8, fix=np.union1d(sab, lp))
        for _ in range(6): v = v + C.relax(S.push(v, np.where(m, np.maximum(d, .004), -1)) - v, F, 6, .6, fix=sab) * m[:, None]  # çevresi kadar bol durur
    g = np.clip(C.relax(hep[:, None], F, 30, .8) * 3, 0, 1); D = v - X; v = v + (C.relax(D, F, 40, .8, fix=lp) - D) * g  # sınırda kalan kıvrım da yumuşar
    for _ in range(5): v = v + C.relax(S.push(v, np.where(g[:, 0] > .02, .005, -1)) - v, F, 10, .6)
    return v


def jersey(H, name, n=N, frames=30):
    H = C.base(H); R = H.rig; cuff = KOL[name][0]; X, F, tubes = pattern(H, name); F0 = F; X, F = C.subdivide(X, F, n=n); w = C.weights(H, X, 40, F); P = R.poses['atak']; bt = B.tri(H.F); a = arm_w(H, w).max(1); t = np.max([tubes[s].to(X)[0] * (arm_w(H, w)[:, s] > .5) for s in (0, 1)], 0)
    scale = np.ones(len(X)); gk = np.zeros(len(X))
    for L in C.loops(F):
        q = X[L].mean(0); d = C.cKDTree(X[L]).query(X)[0]; near = B.smooth(.016, .004, d)
        if q[1] > 1.3 and abs(q[0]) < .1: gk = np.maximum(gk, near * .4)  # yaka yerinde durur
        elif abs(q[0]) > .15 and cuff > .3: scale -= near * .16  # lastikli manşet
    agiz = [L for L in C.loops(F) if abs(X[L][:, 0].mean()) > .15] if name == 'kisa' else []; x = np.abs(X[:, 0]); scale -= .13 * B.smooth(1.36, 1.42, X[:, 1]) * B.smooth(.085, .12, x) * B.smooth(.25, .19, x)  # kol kalkınca omuz üstünde kumaş birikmesin
    kol_ = np.linalg.norm(np.stack([x - .165, X[:, 1] - 1.315, X[:, 2] + .015], 1), axis=1); sakin = np.maximum(B.smooth(.105, .03, neck(X)), B.smooth(.105, .045, kol_)) * .92  # ense ve koltuk altı: biriken kumaşın kırık katları açılır
    def lay(P, frames, pay=0.0):  # kumaşı verilen duruşta serer -> bağlama uzayı
        bv = B.skin(H.V, H.W, P); S = C.Surface(bv, bt); start = S.push(B.skin(X, w, P), .004); low = .0085 * B.smooth(1.02, .94, X[:, 1]); Y = pbd.drape(X, start, F, (bv, bt), frames=frames, sub=30, gravity=6.0, scale=scale, goal=start, goal_k=gk, gap=.0040 + pay + low, log=10); Y = C.unfold(C.relax(Y, F, 3, .5, keep=.6), F, 4, body=S, gap=.003 + pay + low)
        for _ in range(3): Y = S.push(Y + (C.relax(Y, F, 16, .6) - Y) * sakin[:, None], .003 + pay + low)
        for L in agiz: Y = S.push(Y + C.diffuse(F, len(Y), L, yuvarla(Y[L]) - Y[L], 6), .003 + pay + .0022 * B.smooth(.055, .03, C.cKDTree(X[L]).query(X)[0]))  # kısa kolun ağzı: sarkan kumaşın sivri katı yuvarlanır, dirsek bükülünce ten çıkmasın diye biraz bol durur
        return ac(B.unskin(Y, w, P), X, F, C.Surface(H.V, bt), X[:, 1] < 1.12)  # etek: bükülen kalçada kumaş toplanıyordu
    v, vs = lay(P, frames), lay(R.poses['dur'], frames, .0025); return finish(H, name, X, v, F, w, tubes, vs, F0)


def kapak(bic, K, yon, bas):
    """Astarın iç ağzını 8 mm daha derine indirir (sadeleşen düzeylerde kumaşın üstüne çıkmaz) ve kendi köşeleriyle kapatır: kol ağzından, etekten ya da paçadan bakınca içi boş giysinin arkası görünmez. bic: biçimlerin (V, N) çiftleri (ilki esas, V yerinde değişir), K: halka, yon: ağza bakan yön, bas: şeridin başladığı uç (yön). -> üçgenler"""
    for v, N in bic: v[K] += N[K] * .008
    v = bic[0][0]; K = np.roll(K, -int((v[K] @ np.asarray(bas, float)).argmax())); i, j, T = 0, len(K) - 1, []; d = lambda a, b: np.linalg.norm(v[K[a]] - v[K[b]])
    while j - i > 1:
        if d(i + 1, j) < d(i, j - 1): T.append((K[i], K[i + 1], K[j])); i += 1
        else: T.append((K[i], K[j - 1], K[j])); j -= 1
    T = np.array(T); n = np.cross(v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]]); T = T[np.abs(n).sum(1) > 1e-10]; return T if n.sum(0) @ yon > 0 else T[:, ::-1]


def astar(v, N, F, F0, L, X):
    """Kısa kolun astarı: ağızdan bakınca kumaşın içi görünür. Dış yüzle aynı ağız halkasından başlar (sadeleşince arası açılmaz), koltuk altında kol evinin 5, omuz başında 1 cm ötesine dek gider, orada 1 cm derine iner (sadeleşen düzeylerde dış yüzü kesmez) ve kapanır. F0: bölünmemiş ağ. -> V, N, tri, köşelerin asıl numarası"""
    n, n0 = len(L), F0.max() + 1; a, b, t, _ = C.lip(v, N, F, L, 1, .0012); t = t[(t < 2 * n).all(1)]; s = 0 if v[L][:, 0].mean() > 0 else 1; _, e, ne = C.edges(F0); e = e.reshape(4, -1).T; ev = armhole(s)(X); k = ((ev > -.05 + .04 * B.smooth(1.33, 1.41, X[:, 1])) & (X[:, 1] > np.where(np.abs(X[:, 0]) < .2, 1.225, 0)))[F0].all(1); T = []
    for i in range(4):  # ağızdaki dörtgenler, kenarın orta köşesini de alır (N = 1)
        A, B_, C_, D = (F0[:, (i + j) % 4] for j in range(4)); m = k & (ne[e[:, i]] == 1) & np.isin(A, L); o = n0 + e[:, i]; T += [np.stack(q, 1)[m] for q in ((o, B_, C_), (o, C_, D), (o, D, A))]; k = k & ~m
    T += [F0[k][:, [0, 1, 2]], F0[k][:, [0, 2, 3]]]; T = np.vstack(T); _, T, i = C.compact(v, T); g = np.unique(np.concatenate(C.loops(T))); z = C.relax(v[i], T, 12, .6, fix=g); q = B.normals(z, T); no = np.full(len(v), -1); no[L] = n + np.arange(n); m = no[i] < 0; new = np.where(m, 2 * n + np.cumsum(m) - 1, no[i]); z -= q * (.0025 + .0100 * B.smooth(.03, -.02, ev[i]))[:, None]; K = max((K for K in C.loops(T) if m[K].all()), key=len); kap = kapak([(z, -q)], K, v[L].mean(0) - z[K].mean(0), (0, 1, 0))
    return np.vstack([a[:2 * n], z[m]]), np.vstack([b[:2 * n], -q[m]]), np.vstack([t, new[T][:, ::-1], new[kap]]), np.r_[L, L, i[m]]


def seyrelt(t, n, kal):
    """Kıvrımın n köşelik sıralarından yalnız kal'dakiler kalır (ötekiler sıradaki kalana çöker): astar derine inse de üçgeni artmaz."""
    r = kal[np.searchsorted(kal, t // n)]; return (r * n + t % n)[r.min(1) < r.max(1)]


def serit(n, k): j = (np.arange(n - 1)[:, None] * k + np.arange(k - 1)).ravel(); return np.vstack([np.stack([j, j + 1, k + j], 1), np.stack([j + 1, k + j + 1, k + j], 1)])  # n sıra x k köşe (sıranın sonu başıyla aynı yerdedir)


def yakaici(H, p, N, dip):
    """Yakanın içi: şeridin (C.band) iç yüzünden tenin altına inen huni. Ten yakanın altında içeri çekilidir (govde.py, boyun); huni olmayınca önden bakınca boynun iki yanında giysinin arkası görünüyordu. Şeride yaslanır ama ayrı parçadır: şeride ya da kumaşa bağlansa sade düzeyde yakanın biçimi bozuluyordu.
    p, N: şeridin iç yüzünün orta sırası ve normali, dip: şeridin dibindeki sıra. -> V, N, tri, huninin ucunun kumaştaki yeri"""
    k, S, p = len(p), C.Surface(H.V, B.tri(H.F)), p + N * .0004; x = dip + B.unit(dip - p) * .025; q, i, c, _ = S.near(x); v = np.vstack([p, q - B.unit(S.carry(S.N, i, c)) * (.017 + .018 * B.smooth(.02, .055, neck(q)))[:, None]])
    t = serit(2, k); n = B.normals(v, t); n[k - 1::k] = n[::k]; g = (n[:k] * N).sum() > 0; return v, n if g else -n, t if g else t[:, ::-1], x


def finish(H, name, X, v, F, w, tubes, vs, F0):
    """Dikişler, uv, kenar kıvrımları, zırh altı biçimleri (gogus, zirh) ve ayakta duruş (dur, durg, durz: oyunda duruşa göre karışır). extra: normal haritası için ayrıntılı ağ."""
    R = H.rig; T = B.tri(F); lo = B.normals(C.relax(v, F, 60, .6), T); fl = B.smooth(1.25, .95, X[:, 1]) * .8 + .25; p = SPart(name, R); p.opt = {'scale': [1.6, 1.6, 1.6, 1.3 if name == 'kisa' else 1.5], 'floor': .42, 'calm': 4, 'morph': ['dur']}
    from gear.koruma import ezilen; Z = {k: ezilen(H, k == 'zirh') for k in ('gogus', 'zirh')}; press = lambda f, v: v + C.relax(f(v, w) - v, F, 2, .5); SH = {'dur': vs}  # göğüslüğün ve zırhın altında ezilen biçimler, bir de bunların ayaktaki hâli
    for k, f in Z.items(): SH[k] = press(f, v); SH['dur' + k[0]] = press(f, vs)
    SN = {k: B.normals(C.relax(q, F, 7 if k[:3] == 'dur' else 40, .6), T) for k, q in SH.items()}; los = B.normals(C.relax(vs, F, 60, .6), T)
    # panolar: bitmiş ağ dikiş çizgilerinden kesilir (kalıpta köşe kaydırmak kolun dibinde kumaşı buruşturuyordu)
    A = {'X': X, 'v': v, 'hi': B.normals(v, T), 'lo': lo, 'w': w, 'fl': fl[:, None], **{('S', k): q for k, q in SH.items()}, **{('N', k): q for k, q in SN.items()}}; e, _, ne = C.edges(F); rim = np.zeros(len(X), bool); rim[e[ne == 1]] = True; t = T; ev = lambda s: armhole(s)(A['X']); g = lambda: np.maximum(ev(0), ev(1)) < .0013
    for f, m in ((lambda: ev(0), None), (lambda: ev(1), None), (lambda: side(A['X']), g), *((lambda s=s: alt(tubes[s], A['X'])[0], lambda s=s: (ev(s) > -.0013) & (alt(tubes[s], A['X'])[1] > 0)) for s in (0, 1))):
        n = len(rim); t, (a, b, k) = kes(t, f(), np.ones(n, bool) if m is None else m(), rim); rim = np.r_[rim, np.zeros(len(a), bool)]; A = {q: np.concatenate([z, z[a] * (1 - k[:, None]) + z[b] * k[:, None]]) for q, z in A.items()}
    q = A['X']; d = np.minimum(np.min([np.abs(ev(s)) for s in (0, 1)], 0), np.where(g(), np.abs(side(q)), 9))
    for s in (0, 1): x, y = alt(tubes[s], q); d = np.minimum(d, np.where((ev(s) > -.0013) & (y > 0), np.abs(x), 9))
    A['fl'] = A['fl'] * B.smooth(0, .02, np.minimum(d, C.cKDTree(X[np.concatenate(C.loops(F))]).query(q)[0]))[:, None]  # dikiş ve ağızlar rüzgârda oynamaz: iki yanın (ağızda kumaşla astarın) normali ayrı olduğundan dalgada arası açılıyordu
    c = A['X'][t].mean(1); pid = np.where(side(c) > 0, ON, SIRT); ang = np.full(len(t), np.nan)
    for s in (0, 1): m = armhole(s)(c) > 0; pid[m] = KOL_L + s; x, y = alt(tubes[s], c[m]); ang[m] = np.arctan2(-x, -y)
    X2, T2, old, vp = C.split(A['X'], t, pid, ang); arm = lambda s: B.unit(R.pos('hand', s) - R.pos('arm', s)); uv, info = C.unwrap(X2, T2, pid, BOX, {ON: ((0, 1, 0), (1, 0, 0)), SIRT: ((0, 1, 0), (-1, 0, 0)), KOL_L: ((0, 0, -1), arm(0)), KOL_R: ((0, 0, 1), arm(1))}, OLCEK); q = lambda k: A[k][old]; v2, n2, h2 = q('v'), B.unit(q('lo')), B.unit(q('hi'))
    def edge(a, n, wl, a2, n2): return {'dur': (a2, n2), **{k: (f(a, wl), n) for k, f in Z.items()}, **{'dur' + k[0]: (f(a2, wl), n2) for k, f in Z.items()}}
    p.add((v2, n2, T2), 'cloth', w=q('w'), uv=uv, flex=q('fl')[:, 0], alt={k: (q(('S', k)), B.unit(q(('N', k)))) for k in SH}); N = lo; src = np.zeros(len(A['X']), int); src[old] = np.arange(len(old)); src = src[:len(X)]
    for L in C.loops(F):
        if v[L][:, 1].mean() > 1.3 and abs(v[L][:, 0].mean()) < .1:  # yaka: fitilli şerit
            a, b, _, u, (wl,) = C.band(v, N, F, L, (H.V, B.tri(H.F)), .017, .0014, .0030, att=(w,)); k = 97; e = B.unit(a[:k] - a[k:2 * k]); a, b, u, wl = np.vstack([a[:k] - b[:k] * .0045 + e * .0015, a]), np.vstack([B.unit(b[:k] + e), b]), np.vstack([u[:k], u]), np.vstack([wl[:k], wl])  # ilk sıra kumaşın altına girer: şeridin dibinde aralık kalmaz
            wl = wl / wl.sum(1, keepdims=True); d_, i_ = C.cKDTree(v[L]).query(a, k=6); k_ = 1 / np.maximum(d_, 2e-3); D = ((vs[L] - v[L])[i_] * k_[..., None]).sum(1) / k_.sum(1)[:, None]; u = np.stack([.004 + u[:, 0] * OLCEK, RIB[0] + (RIB[1] - RIB[0]) * u[:, 1]], 1); p.add((a, b, serit(12, k)), 'cloth', 1, w=wl, uv=u, alt=edge(a, b, wl, a + D, b))
            q = (np.array([0, 1, 5, 7, 11])[:, None] * k + np.arange(0, k, 4)).ravel(); p.add((a[q], b[q], serit(5, k // 4 + 1)), 'cloth', 4, w=wl[q], uv=u[q], alt=edge(a[q], b[q], wl[q], (a + D)[q], b[q]))  # uzak düzeylerde az köşeli düzgün eşi: ayrıntılı şerit sadeleşince eğri büğrü kalıyordu
            r = np.arange(-291, -194, 2) + len(a); c, n, t, x = yakaici(H, a[r], b[r], a[r + 194]); m = len(r); i_ = np.r_[L[C.cKDTree(v[L]).query(c[:m])[1]], C.cKDTree(v).query(x)[1]]; wl = np.vstack([wl[r], w[i_[m:]]]); p.add((c, n, t), 'cloth', w=wl, uv=uv[src[i_]], alt=edge(c, n, wl, np.vstack([c[:m] + D[r], c[m:]]), n))  # köşelerin yarısı yeter
        elif name == 'kisa' and abs(v[L][:, 0].mean()) > .15: a, b, t, i = astar(v, N, F, F0, L, X); a2, b2 = astar(vs, los, F, F0, L, X)[:2]; l_, c_, _ = tubes[0 if v[L][:, 0].mean() > 0 else 1].to(X[i]); p.add((a, b, t), 'cloth', w=w[i], uv=ASTAR[:2] + np.stack([np.clip(l_ / .27, 0, 1), np.abs(c_) / np.pi], 1) * ASTAR[2:], alt=edge(a, b, w[i], a2, b2))
        else:
            kal, ic = (np.r_[:5, 6, 10], (8, .0022)) if v[L][:, 1].mean() > 1.05 else (np.arange(7), (4, .0012))  # uzun kolun astarı derindir: eldivensiz bilekte kolun içi boş görünmez. Astar yaka renginde tek düzdür: kapağın köşeleri önlü arkalı dizilir, ağzın kendi uv'siyle deseni boydan boya çizgi çizgi gösterirdi
            a, b, t, (wl,) = C.lip(v, N, F, L, *ic, (w,)); a2, b2 = C.lip(vs, los, F, L, *ic)[:2]; ul = np.tile((.5, sum(RIB) / 2), (len(a), 1)); t = np.vstack([seyrelt(t, len(L), kal), kapak([(a, b), (a2, b2)], np.arange(len(a) - len(L), len(a)), v[L].mean(0) - a[-len(L):].mean(0), (0, 0, 1))]); p.add((a, b, t), 'cloth', w=wl, uv=ul, alt=edge(a, b, wl, a2, b2))
    p.extra = {'pano': raylar(X2, uv, old, vp, tubes), 'v': v2, 'T': T2, 'uv': uv, 'hi': h2, 'lo': n2, 'info': info, 'X': X2, 'pid': vp, 'agiz': [[q[L] for q in (v, vs)] for L in sorted((L for L in C.loops(F) if abs(v[L][:, 0].mean()) > .15), key=lambda L: -v[L][:, 0].mean())]}; return p  # agiz: kol ağızları (sol, sağ), sürüşte ve ayakta


def raylar(X, uv, old, vp, tubes):
    """Boyanın kılavuz çizgileri: [ölçü, u, v] dizileri. Desen iki panoda aynı ölçüden geçince dikişte buluşur.
    k0, orta, k1: kenarlar ve orta çizgi (gövde: sol, sağ, ölçü yükseklik; kol: ön, arka, ölçü omuzdan uzaklık). e0, e1: o kenarın kol evi yayı (ölçü koltuk altına uzaklık)."""
    var = np.zeros((old.max() + 1, 4), bool); var[old, vp] = True; y = X[:, 1]; out = {k: {'k': OLCEK} for k in ('on', 'sirt', 'kolL', 'kolR')}
    def ray(i, a, at): i = i[np.argsort(a[i])]; return [[round(float(q), 3), *(round(float(np.interp(q, a[i], uv[i, c])), 4) for c in (0, 1))] for q in at]
    for s in (0, 1):
        I = np.where(vp == KOL_L + s)[0]; t, *_ = tubes[s].to(X); a, b = alt(tubes[s], X); r = out['kolR' if s else 'kolL']; L = t[I].max(); d2 = I[np.bincount(old[I])[old[I]] == 2]; d2 = d2[np.lexsort((uv[d2, 1], old[d2]))]; yan = (d2[::2], d2[1::2])[::-1 if s else 1]  # kol altı dikişinin ön ve arka kopyası
        o = I[(np.abs(a[I]) < .009) & (b[I] < 0)]; r['orta'] = ray(o, t, [t[o].min(), *np.arange(.04, L - .02, .05), L]); J = X[yan[0][t[yan[0]].argmin()]]; d = np.linalg.norm(X - J, axis=1); at = np.arange(0, .13, .02)
        for k, q in ((0, ON), (1, SIRT)):
            r[f'k{k}'] = ray(yan[k], t, [t[yan[k]].min(), *np.arange(.13, L - .02, .05), L]); ev = I[var[old[I], q] & (~np.isin(I, d2) | np.isin(I, yan[k]))]; r[f'e{k}'] = ray(ev, d, at)
            G = np.where(vp == q)[0]; g = out[('on', 'sirt')[k]]; ys = G[var[old[G], 1 - q] & (X[G, 0] * (1 - 2 * s) > .1) & (y[G] < 1.34)]; ev = G[var[old[G], KOL_L + s]]; top = y[ys].max(); g[f'k{s}'] = ray(np.r_[ys, ev[y[ev] > top + .002]], y, [y[ys].min(), *np.arange(.92, 1.27, .05), top, 1.34, 1.38, 1.42, 1.46]); g[f'e{s}'] = ray(ev, d, at)
    for q, k in ((ON, 'on'), (SIRT, 'sirt')): o = np.where((vp == q) & (np.abs(X[:, 0]) < .006))[0]; out[k]['orta'] = ray(o, y, [y[o].min(), *np.arange(.95, y[o].max() - .02, .06), y[o].max()])
    return out


def cloth_w(H):
    """Formanın ağırlıkları: f(köşe) -> yoğun ağırlık (üstüne oturan kayışlar kumaşla birlikte oynasın)."""
    Hb = C.base(H); X, F, _ = pattern(Hb, 'uzun'); w = C.weights(Hb, X, 40, F); T = C.cKDTree(X)
    def f(v): d, i = T.query(v, k=8); k = 1 / np.maximum(d, 4e-3) ** 2; k /= k.sum(1, keepdims=True); return np.einsum('ij,ijk->ik', k, w[i])
    return f


PARTS = {k: (lambda H, k=k: jersey(H, k)) for k in KOL}
def META(P): return {n: p.extra['pano'] for n, p in P.items()}


def MAPS(P):
    """Kırışık haritaları: assets/models/<ad>_n.webp (1024 kare). Ayrıntı: fitilli şerit ve ince örgü."""
    def detail(x, y):
        v = 1 - (y + .5) / SIZE; rib = (v < .0185); return np.where(rib, .35 * np.sin(x * 2 * np.pi / 5), .0), np.zeros(x.shape)
    for n, p in P.items(): e = p.extra; C.normal_map(e['v'], e['T'], e['uv'], e['hi'], e['lo'], (SIZE, SIZE), f'assets/models/{n}_n.webp', detail=detail, quality=80); print(n, e['info'])


VIEWS = {'yakin': ((.9, .9, 1.2), (0, 1.2, .1), 30), 'on': ((1.1, .55, 2.5), None, 28), 'yan': ((2.7, .35, .2), None, 28), 'arka': ((-1.1, .75, -2.5), None, 28), 'yaka': ((.35, .45, .8), (0, 1.36, .22), 26), 'yaka2': ((-.4, .75, -.5), (0, 1.36, .22), 26), 'ense': ((-.25, .55, -.8), (0, 1.44, -.02), 22), 'gerdan': ((.25, .45, .8), (0, 1.44, .02), 22), 'kol': ((1.0, .1, .5), (.45, 1.15, .35), 26)}
