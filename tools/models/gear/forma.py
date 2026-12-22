"""Forma (uzun ve kısa kollu): gövdeden çıkarılan kutu kesim kalıp, sürüş duruşunda serilir. Örnek modül: öteki giysiler aynı akışı izler.
Atlas (formanın kendi karesi 0..1): ön ve arka pano üstte, kollar altta (u: omuzdan bileğe), en altta fitilli yaka/manşet şeridi."""
import numpy as np
from jf import body as B, cloth as C, pbd, mesh as M
from jf.soft import SPart

ON, SIRT, KOL_L, KOL_R = 0, 1, 2, 3; ATLAS = 'forma'; SIZE = 1024
BOX = {ON: (.004, .352, .492, .644), SIRT: (.504, .352, .492, .644), KOL_L: (.004, .022, .492, .326), KOL_R: (.504, .022, .492, .326)}; OLCEK = .70  # metre -> atlas
RIB = (.003, .015)  # fitilli şeridin atlastaki düşey aralığı
N = 1  # bölme sayısı (1: hızlı önizleme)
BOYUN = ((0, 1.40, .004), (0, 1.56, .040), .083); ETEK = (.900, .862)  # boyun deliği (eksen altı, üstü, yarıçap), etek yüksekliği (ön, arka)


def arm_tube(R, s): return C.Tube([R.pos('arm', s), R.pos('fore', s), R.pos('hand', s)], (0, 0, 1))
def arm_w(H, W=None): W = H.W if W is None else W; R = H.rig; return np.stack([sum(W[:, R(n, s)] for n in ('arm', 'elbow', 'fore', 'twist', 'hand')) + W[:, [R(f'f{i}{k}', s) for i in range(4) for k in 'abc'] + [R('t' + k, s) for k in 'abc']].sum(1) + .5 * W[:, R('shoulder', s)] for s in (0, 1)], 1)
def neck(P):
    """Boyun deliğine işaretli uzaklık (eksi: deliğin içi)."""
    a, b, r = np.array(BOYUN[0]), np.array(BOYUN[1]), BOYUN[2]; d = B.unit(b - a); v = P - a; h = v @ d; q = v - h[:, None] * d; ang = np.arctan2(q[:, 0], q[:, 2]); k = r + .012 * np.cos(ang) - .004 * np.cos(2 * ang); return np.where(h > -.05, np.linalg.norm(q, axis=1) - k, 1.0)
def side(P): return P[:, 2] - .022 + .032 * B.smooth(1.25, 1.45, P[:, 1])
def armhole(s): return lambda P: P[:, 0] * (1 - 2 * s) - .160 - (P[:, 1] - 1.38) * .10


def pattern(H, cuff):
    """Kalıp: gövde + bolluk, kutu kesim, düzgün kenarlar. cuff: omuzdan kol ağzına uzunluk (m). -> X, F, kol eksenleri"""
    R, V = H.rig, H.V; W = H.W[H.F].mean(1); c = V[H.F].mean(1); aw = arm_w(H); af = arm_w(H, W); tubes = [arm_tube(R, s) for s in (0, 1)]; y0 = ETEK[1] + (ETEK[0] - ETEK[1]) * B.smooth(-.08, .13, c[:, 2]); m = (H.region[H.F].max(1) < 250) & (neck(c) > 0) & (c[:, 1] > y0 - .004) & (W[:, R('head')] < .5)
    for s in (0, 1): m &= ~((af[:, s] > .5) & (tubes[s].to(c)[0] > cuff))
    m = C.biggest(H.F, m)
    y = V[:, 1]; ease = .012 + .020 * B.smooth(1.44, 1.22, y); a = aw.max(1); ease = ease * (1 - a) + .023 * a; ease = .006 + (ease - .006) * B.smooth(.0, .075, neck(V)); X, F, u = C.shell(H, m, ease, 26); a = aw[u]; tb = C.Tube([(0, 1.33, .030), (0, ETEK[1] - .01, .030)], (0, 0, 1)); X = C.boxy(X, tb, np.clip(1 - a.max(1) * 1.6, 0, 1), 0, 1.33 - ETEK[1], .9, flare=.006)
    for s in (0, 1): X = C.boxy(X, tubes[s], B.smooth(.45, .95, a[:, s]), .06, cuff, .85)
    X = C.spread(C.relax(X, F, 8, .5, keep=.5), F)
    for L in C.loops(F):
        q = X[L].mean(0); s = 0 if q[0] > 0 else 1; C.curve_smooth(X, L, 5)
        if abs(q[0]) > .15: t = tubes[s]; X = C.hemline(X, F, L, t.at(np.array([cuff]))[0], t.d[-1] if cuff > t.l[0] else t.d[0])
        elif q[1] > 1.2:
            for _ in range(4): N = B.normals(X, B.tri(F))[L]; P = X[L] - BOYUN[0]; d = B.unit(np.subtract(BOYUN[1], BOYUN[0])); g = B.unit(P - (P @ d)[:, None] * d); g = B.unit(g - N * (g * N).sum(1)[:, None]); X = X + C.diffuse(F, len(X), L, g * -np.clip(neck(X[L]), -.02, .02)[:, None], 6)
        else: a_, b_ = np.array([0, ETEK[0], .13]), np.array([0, ETEK[1], -.08]); d = b_ - a_; X = C.hemline(X, F, L, a_, np.array([0, -d[2], d[1]]), axis=(0, 1, 0))
        C.curve_smooth(X, L, 3)
    pid = panels(H, X, F, tubes)[0]; X = C.snap(X, F, pid, {(ON, SIRT): side, (ON, KOL_L): armhole(0), (SIRT, KOL_L): armhole(0), (ON, KOL_R): armhole(1), (SIRT, KOL_R): armhole(1)}); return X, F, tubes, pid


def panels(H, X, F, tubes, pid=None):
    """-> yüz başına pano ve kol açısı (kol alttan açılır)."""
    c = X[F].mean(1); ang = np.full(len(F), np.nan)
    if pid is None:
        a = arm_w(H, C.weights(H, X))[F].mean(1); pid = np.where(side(c) > 0, ON, SIRT)
        for s in (0, 1): pid[(a[:, s] > .3) & (armhole(s)(c) > 0)] = KOL_L + s
    for s in (0, 1): m = pid == KOL_L + s; an = tubes[s].to(c)[1]; x, y = (e[0] for e in tubes[s].frame(np.array([.15]))); low = np.arctan2(-y[1], -x[1]); ang[m] = np.arctan2(np.sin(an - low - np.pi), np.cos(an - low - np.pi))[m]
    return pid, ang


def jersey(H, cuff, name, n=N, frames=30):
    H = C.base(H); R = H.rig; X, F, tubes, pid = pattern(H, cuff); X, F = C.subdivide(X, F, n=n); pid = np.tile(pid, 4 ** n) if n else pid; w = C.weights(H, X, 40, F); P = R.poses['atak']; bv, bt = B.skin(H.V, H.W, P), B.tri(H.F); start = C.Surface(bv, bt).push(B.skin(X, w, P), .004); a = arm_w(H, w).max(1); t = np.max([tubes[s].to(X)[0] * (arm_w(H, w)[:, s] > .5) for s in (0, 1)], 0)
    scale = np.ones(len(X)); gk = np.zeros(len(X))
    for L in C.loops(F):
        q = X[L].mean(0); d = C.cKDTree(X[L]).query(X)[0]; near = B.smooth(.016, .004, d)
        if q[1] > 1.3 and abs(q[0]) < .1: gk = np.maximum(gk, near * .4)  # yaka yerinde durur
        elif abs(q[0]) > .15 and cuff > .3: scale -= near * .16  # lastikli manşet
    x = np.abs(X[:, 0]); scale -= .13 * B.smooth(1.36, 1.42, X[:, 1]) * B.smooth(.085, .12, x) * B.smooth(.25, .19, x)  # kol kalkınca omuz üstünde kumaş birikmesin
    Y = pbd.drape(X, start, F, (bv, bt), frames=frames, sub=30, gravity=6.0, scale=scale, goal=start, goal_k=gk, gap=.0040 + .0085 * B.smooth(1.02, .94, X[:, 1]), log=10); Y = C.relax(Y, F, 3, .5, keep=.6); Y = C.unfold(Y, F, 4, body=C.Surface(bv, bt), gap=.003 + .0085 * B.smooth(1.02, .94, X[:, 1])); v = B.unskin(Y, w, P); return finish(H, name, X, v, F, w, tubes, pid)


def finish(H, name, X, v, F, w, tubes, pid):
    """Dikişler, uv, kenar kıvrımları, zırh altı/üstü biçimleri. extra: normal haritası için ayrıntılı ağ."""
    R = H.rig; T = B.tri(F); hi = B.normals(v, T); lo = B.normals(C.relax(v, F, 60, .6), T); pid, ang = panels(H, X, F, tubes, pid); X2, F2, old, vp = C.split(X, F, pid, ang); arm = lambda s: B.unit(R.pos('hand', s) - R.pos('arm', s)); uv, info = C.unwrap(X2, F2, pid, BOX, {ON: ((0, 1, 0), (1, 0, 0)), SIRT: ((0, 1, 0), (-1, 0, 0)), KOL_L: ((0, 0, -1), arm(0)), KOL_R: ((0, 0, 1), arm(1))}, OLCEK)
    p = SPart(name, R); p.opt = {'scale': 1.6, 'floor': .42, 'calm': 4}; v2, n2, w2, h2 = v[old], lo[old], w[old], hi[old]; T2 = B.tri(F2); y = X[:, 1]; fl = (B.smooth(1.25, .95, y) * .8 + .25)[old]
    from gear.koruma import ezilen; Z = {k: ezilen(H, k == 'zirh') for k in ('gogus', 'zirh')}; ZV = {k: v + C.relax(f(v, w) - v, F, 2, .5) for k, f in Z.items()}; ZN = {k: B.normals(C.relax(q, F, 40, .6), T) for k, q in ZV.items()}  # göğüslüğün ve zırhın altında ezilen biçimler
    p.add((v2, n2, T2), 'cloth', w=w2, uv=uv, flex=fl, alt={k: (ZV[k][old], ZN[k][old]) for k in Z})
    N = lo; src = np.zeros(len(X), int); src[old] = np.arange(len(old))
    for L in C.loops(F):
        if v[L][:, 1].mean() > 1.3 and abs(v[L][:, 0].mean()) < .1:  # yaka: fitilli şerit
            a, b, t, u, (wl,) = C.band(v, N, F, L, (H.V, B.tri(H.F)), .017, .0014, .0030, att=(w,)); p.add((a, b, t), 'cloth', w=wl / wl.sum(1, keepdims=True), uv=np.stack([.004 + u[:, 0] * OLCEK, RIB[0] + (RIB[1] - RIB[0]) * u[:, 1]], 1), alt={k: (f(a, wl / wl.sum(1, keepdims=True)), b) for k, f in Z.items()})
        else: a, b, t, (wl, ul, fx) = C.lip(v, N, F, L, 4, .0012, (w, uv[src], fl[src] * .6)); p.add((a, b, t), 'cloth', w=wl, uv=ul, flex=fx, alt={k: (f(a, wl), b) for k, f in Z.items()})
    line = lambda m, a: (lambda i: [uv[i[a[i].argmin()]].round(5).tolist(), uv[i[a[i].argmax()]].round(5).tolist()])(np.where(m)[0]); pano = {}
    for q, k in ((ON, 'on'), (SIRT, 'sirt')): a, b = line((vp == q) & (np.abs(X2[:, 0]) < .006), -X2[:, 1]); pano[k] = {'orta': [a, b], 'k': OLCEK}
    for s, k in ((0, 'kolL'), (1, 'kolR')): t, an, _ = tubes[s].to(X2); x_, y_ = (e[0] for e in tubes[s].frame(np.array([.15]))); top = np.arctan2(y_[1], x_[1]); d = np.abs(np.arctan2(np.sin(an - top), np.cos(an - top))); a, b = line((vp == KOL_L + s) & (d < .12) & (t > .0), t); pano[k] = {'orta': [a, b], 'k': OLCEK}
    p.extra = {'pano': pano, 'v': v2, 'T': T2, 'uv': uv, 'hi': h2, 'lo': n2, 'info': info, 'X': X2, 'pid': vp}; return p


def cloth_w(H):
    """Formanın ağırlıkları: f(köşe) -> yoğun ağırlık (üstüne oturan kayışlar kumaşla birlikte oynasın)."""
    Hb = C.base(H); X, F, _, _ = pattern(Hb, .555); w = C.weights(Hb, X, 40, F); T = C.cKDTree(X)
    def f(v): d, i = T.query(v, k=8); k = 1 / np.maximum(d, 4e-3) ** 2; k /= k.sum(1, keepdims=True); return np.einsum('ij,ijk->ik', k, w[i])
    return f


PARTS = {'uzun': lambda H: jersey(H, .555, 'uzun'), 'kisa': lambda H: jersey(H, .235, 'kisa')}
def META(P): return {n: p.extra['pano'] for n, p in P.items()}


def MAPS(P):
    """Kırışık haritaları: assets/models/<ad>_n.webp (1024 kare). Ayrıntı: fitilli şerit ve ince örgü."""
    def detail(x, y):
        v = 1 - (y + .5) / SIZE; rib = (v < .0185); return np.where(rib, .35 * np.sin(x * 2 * np.pi / 5), .0), np.zeros(x.shape)
    for n, p in P.items(): e = p.extra; C.normal_map(e['v'], e['T'], e['uv'], e['hi'], e['lo'], (SIZE, SIZE), f'assets/models/{n}_n.webp', detail=detail, quality=80); print(n, e['info'])


VIEWS = {'yakin': ((.9, .9, 1.2), (0, 1.2, .1), 30), 'on': ((1.1, .55, 2.5), None, 28), 'yan': ((2.7, .35, .2), None, 28), 'arka': ((-1.1, .75, -2.5), None, 28), 'yaka': ((.35, .45, .8), (0, 1.36, .22), 26), 'yaka2': ((-.4, .75, -.5), (0, 1.36, .22), 26), 'kol': ((1.0, .1, .5), (.45, 1.15, .35), 26)}
