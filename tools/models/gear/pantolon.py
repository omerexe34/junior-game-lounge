"""Pantolonlar: kot, diz altı şort ve DH pantolonu. Forma ile aynı akış: gövdeden kalıp, sürüş duruşunda serilen kumaş, dört pano (ön/arka × sol/sağ).
Atlas (pantolonun kendi karesi 0..1): dört sütun, sırayla ön sol, ön sağ, arka sol, arka sağ; en altta lastikli paça şeridi. META: boya ve kabartmanın ortak çizgileri (uv)."""
import numpy as np
from scipy.interpolate import LinearNDInterpolator
from jf import body as B, cloth as C, pbd
from jf.soft import SPart

ON_L, ON_R, AR_L, AR_R = 0, 1, 2, 3; SIZE = 1024; OLCEK = .70  # metre -> atlas
BOX = {k: (x, .024, w, .972) for k, (x, w) in enumerate(((.003, .267), (.273, .267), (.543, .225), (.772, .225)))}; RIB = (.003, .018); N = 1
BEL = (.955, 1.035)  # bel yüksekliği (ön, arka): öne eğilince forma yukarı kayar, arkası onun altında kalacak kadar yüksektir
MODEL = {  # paça yüksekliği ve bolluklar (m): kalça, üst bacak, diz, baldır, paça
    'jean': {'hem': .076, 'ease': (.010, .017, .017, .023, .038), 'slack': .92, 'flare': .006},
    'sort': {'hem': .455, 'ease': (.012, .026, .036, .036, .036), 'slack': .95, 'flare': .010},
    'dh': {'hem': .118, 'ease': (.009, .015, .016, .013, .007), 'slack': .35, 'flare': 0.0}}


def leg(R, s): return C.Tube([R.pos('thigh', s), R.pos('shin', s), R.pos('foot', s)], (0, 0, 1))
def leg_w(H, W=None): W = H.W if W is None else W; R = H.rig; return np.stack([sum(W[:, R(n, s)] for n in ('thigh', 'knee', 'shin', 'foot', 'toe')) + .5 * W[:, R('hip', s)] for s in (0, 1)], 1)
def yan(P): return P[:, 2] - np.interp(P[:, 1], [.089, .503, .80, .925, 1.0], [-.014, .000, .000, -.004, -.004])  # yan dikiş: ön/arka ayrımı
def orta(P): return P[:, 0]


def pattern(H, o):
    R, V = H.rig, H.V; c = V[H.F].mean(1); W = H.W[H.F].mean(1); arm = W[:, [R(n, s) for n in ('arm', 'fore', 'twist', 'hand', 'elbow') for s in (0, 1)]].sum(1); y0 = BEL[1] + (BEL[0] - BEL[1]) * B.smooth(-.08, .10, c[:, 2]); m = np.isin(H.region[H.F].max(1), (2, 3, 7, 8, 9)) & (c[:, 1] < y0 + .004) & (c[:, 1] > o['hem']) & (arm < .2); m = C.biggest(H.F, m)
    e = o['ease']; ease = np.interp(V[:, 1], [.09, .30, .50, .74, .88, .95, .985], [e[4], e[3], e[2], e[1], e[0], .006, .004]); lw = leg_w(H); X, F, u = C.shell(H, m, ease, 24); L = lw[u]; tubes = [leg(R, s) for s in (0, 1)]
    for s in (0, 1): X = C.boxy(X, tubes[s], B.smooth(.55, .95, L[:, s]), .13, tubes[s].s0[-1] - (o['hem'] - .089) * (1 if o['hem'] < .5 else 1.0), o['slack'], flare=o['flare'])
    X = C.spread(C.relax(X, F, 8, .5, keep=.5), F)
    for K in C.loops(F):
        q = X[K].mean(0); C.curve_smooth(X, K, 5)
        if q[1] > .9: a, b = np.array([0, BEL[0], .10]), np.array([0, BEL[1], -.08]); d = b - a; X = C.hemline(X, F, K, a, np.array([0, -d[2], d[1]]) * -1, axis=(0, 1, 0))
        else: s = 0 if q[0] > 0 else 1; t = tubes[s]; k = -1; d = t.d[k]; p = t.p[k] + d * ((o['hem'] - t.p[k][1]) / d[1]); X = C.hemline(X, F, K, p, d)
        C.curve_smooth(X, K, 3)
    pid = panels(X, F); X = C.snap(X, F, pid, {(ON_L, ON_R): orta, (AR_L, AR_R): orta, (ON_L, AR_L): yan, (ON_R, AR_R): yan}); return X, F, tubes, pid
def panels(X, F): c = X[F].mean(1); return np.where(yan(c) > 0, 0, 2) + (c[:, 0] < 0)


def boots(H):
    """Paçanın üstüne düştüğü ayakkabı payı: bilek ve ayak, ayakkabı ağzı ve dili kadar şişirilir."""
    N = B.normals(H.V, B.tri(H.F)); y = H.V[:, 1]; k = B.smooth(.158, .118, y) * (H.W[:, [H.rig(n, s) for n in ('shin', 'foot', 'toe') for s in (0, 1)]].sum(1) > .5); return H.V + N * (k * (.0205 + .0085 * np.maximum(N[:, 2], 0)))[:, None]


def esle(v, X, F, w, k, n=120):
    """Kumaşı kendi yüzeyinde kaydırır: örgü kalıptaki boylarına döner, biçim değişmez. Paça yumuşatılırken yalnız kenar yer değiştirir; bu adım olmadan bant, dikiş ve baskı dalgalanır. k: köşe başına 0..1. -> v, w"""
    S = C.Surface(v, B.tri(F)); E = np.unique(np.sort(np.vstack([F[:, [i, (i + 1) % 4]] for i in range(4)] + [F[:, [0, 2]], F[:, [1, 3]]]), 1), axis=0); a, b = E.T; L = np.linalg.norm(X[a] - X[b], axis=1); val = np.bincount(E.ravel(), minlength=len(v)); K = [K for K in C.loops(F) if k[K].max() > 0]; Y = v.copy()
    for _ in range(n):
        d = Y[b] - Y[a]; l = np.maximum(np.linalg.norm(d, axis=1), 1e-6); f = d * ((l - L) / l * .5)[:, None]; D = np.stack([np.bincount(a, f[:, i], len(v)) - np.bincount(b, f[:, i], len(v)) for i in range(3)], 1); Y = S.near(Y + D * (k * 1.6 / val)[:, None])[0]
        for q in K:  # kenar köşeleri kenar çizgisinin üstünde kayar
            A = v[q]; B_ = np.roll(A, -1, 0) - A; t = np.clip(((Y[q][:, None] - A) * B_).sum(2) / np.maximum((B_ ** 2).sum(1), 1e-12), 0, 1); Z = A + B_ * t[..., None]; j = np.linalg.norm(Y[q][:, None] - Z, axis=2).argmin(1); Y[q] = Z[np.arange(len(q)), j]
    _, t, bar, _ = S.near(Y); w = S.carry(w, t, bar); return Y, w / w.sum(1, keepdims=True)


def pants(H0, name, n=None, frames=34):
    n = N if n is None else n; o = MODEL[name]; H = C.base(H0); R = H.rig; X, F, tubes, pid = pattern(H, o); X, F = C.subdivide(X, F, n=n); pid = np.tile(pid, 4 ** n) if n else pid; w = C.weights(H, X, 30, F); P = R.poses['atak']; bv, bt = B.skin(boots(H) if name == 'jean' else H.V, H.W, P), B.tri(H.F); S = C.Surface(bv, bt); start = S.push(B.skin(X, w, P), .004)
    scale = np.ones(len(X)); gk = np.zeros(len(X))
    for K in C.loops(F):
        q = X[K].mean(0); d = C.cKDTree(X[K]).query(X)[0]
        if q[1] > .9: gk = np.maximum(gk, B.smooth(.035, .006, d) * .4)  # kemer yerinde durur
        elif name == 'dh': scale -= B.smooth(.022, .004, d) * .12
        else: gk = np.maximum(gk, B.smooth(.014, .0, d) * .02)
    Y = pbd.drape(X, start, F, (bv, bt), frames=frames, sub=30, gravity=6.0, scale=scale, goal=start, goal_k=gk, gap=.0040, bend=9.0, log=12); Y = C.relax(Y, F, 3, .5, keep=.6); Y = C.unfold(Y, F, 4, body=S); v = B.unskin(Y, w, P); k = B.smooth(.83, .875, v[:, 1] + .03 * B.smooth(.0, -.08, v[:, 2])); g = .013 * B.smooth(.93, .99, v[:, 1]); v = C.clampd(H, v, .002 - g, np.where(k > .01, .0050 - g + (1 - k) * .05, np.nan), F, 4)  # formanın altında kalan kısım gövdeye yakın durur, bel (orada ten çizilmez) biraz da içeride: hiçbir duruşta formadan çıkmaz
    for K in C.loops(F):  # paça kenarı: ayakkabı çarpışmasından kalan dişler düzelir, dalgası kalır
        if v[K][:, 1].mean() < .9: Q = v[K]; [Q := (np.roll(Q, 1, 0) + 2 * Q + np.roll(Q, -1, 0)) / 4 for _ in range(26)]; Q[:, 1] = v[K][:, 1].mean() + (Q[:, 1] - Q[:, 1].mean()) * .6; v = v + C.diffuse(F, len(v), K, Q - v[K], 5)
    if name == 'sort':  # düzelen kenar dizin içine girmesin: paça tenin dışında yumuşar, önü serildiği yerdeki tenin ağırlığıyla oynar (diz bükülünce kumaştan çıkmaz)
        on = B.smooth(-.015, .015, yan(X)); pay = np.where(X[:, 1] < .62, .0035 + .0045 * B.smooth(.53, .47, X[:, 1]), -1); duz = C.Surface(H.V, bt)
        def yumusat(Y, S, k):
            for _ in range(8):
                for K in C.loops(F): Y = Y + C.diffuse(F, len(Y), K, (C.relax_loop(Y[K], 3) - Y[K]) * k[K, None], 5) * (X[K, 1].mean() < .9)
                Y = Y + (S.push(Y, pay) - Y) * k[:, None]
            return Y
        Y = B.skin(yumusat(v, duz, 1 - on), w, P); Y = yumusat(Y, S, on)  # arkası düz, önü bükülü bacakta
        _, t, b, _ = S.near(Y); k = B.smooth(.62, .55, X[:, 1]) * on; w = w + (C.relax(S.carry(H.W, t, b), F, 6, .6) - w) * k[:, None]; w = w / w.sum(1, keepdims=True); v = B.unskin(Y, w, P)
    for K in C.loops(F):  # bel kenarı: gövdeye göre sıkışırken kalan basamaklar düzelir
        if v[K][:, 1].mean() > .9: v = v + C.diffuse(F, len(v), K, C.relax_loop(v[K], 14) - v[K], 4)
    v, w = esle(v, X, F, w, B.smooth(.24, .18, X[:, 1] - o['hem'])); return finish(H, name, o, X, v, F, w, tubes, pid)


def paca(X, F, uv, m, kenar, tube, side, n=13):
    """Paça kenarının uv'deki izi: kenarın kendisi ve ondan 1.2, 2.8, 4.5 cm yukarısı, iç dikişten yan dikişe n'er nokta. Kumaş açılınca kenar düz kalmaz: bant ve dikiş bu eğrileri izler. m: panonun, kenar: paça ağzının köşeleri."""
    T = B.tri(F); T = T[m[T].all(1)]; k = np.where(m & kenar)[0]; y0 = X[k, 1].mean(); c = [np.interp(y0, tube.p[::-1, 1], tube.p[::-1, i]) for i in (0, 2)]; on = 1 if X[k, 2].mean() > c[1] else -1
    g = np.arctan2((X[:, 2] - c[1]) * on, (X[:, 0] - c[0]) * side); g = np.where(g < -.6 * np.pi, g + 2 * np.pi, g); k = k[np.argsort(-g[k])]; r = []  # g: yan dikişte 0, iç dikişte pi
    E = np.unique(np.sort(np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0); a, b = E.T; h = X[:, 1] - np.interp(-g, -g[k], X[k, 1])  # h: kenardan yükseklik
    for d in (0, .012, .028, .045):
        if d: j = (h[a] - d) * (h[b] - d) < 0; t = ((d - h[a[j]]) / (h[b[j]] - h[a[j]]))[:, None]; mix = lambda z: z[a[j]] * (1 - t) + z[b[j]] * t; P, Q, o = mix(X), mix(uv), np.argsort(-mix(g[:, None])[:, 0])
        else: P, Q, o = X[k], uv[k], slice(None)
        P, Q = P[o], Q[o]; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; s = np.linspace(0, L[-1], n); r.append(np.stack([np.interp(s, L, Q[:, i]) for i in (0, 1)], 1).round(4).tolist())
    return r


def lines(H, name, X2, uv, vp, tubes, F2, kenar):
    """Boya ve kabartma çizgileri: kalıptaki (x, y) noktaları uv'ye çevrilir. x: sol bacak için; sağ aynalanır. ör. arka cep, diz paneli."""
    out = {}; T = {q: C.cKDTree(X2[vp == q][:, :2] * [1, 1]) for q in range(4)}; U = {q: uv[vp == q] for q in range(4)}
    def at(q, pts):
        P = np.array(pts, float); P[:, 0] *= 1 if q in (ON_L, AR_L) else -1; r = LinearNDInterpolator(T[q].data, U[q])(P); m = np.isnan(r[:, 0]); r[m] = U[q][T[q].query(P[m])[1]]; return r.round(4).tolist()
    ax = lambda y: float(np.interp(y, [.089, .503, .925], [tubes[0].p[2][0], tubes[0].p[1][0], tubes[0].p[0][0]]))
    for q, k in ((ON_L, 'onL'), (ON_R, 'onR'), (AR_L, 'arL'), (AR_R, 'arR')):
        ys = np.arange(MODEL[name]['hem'] + .012, .945, .035); r = {'k': OLCEK, 'kutu': BOX[q], 'orta': [[round(float(y), 3)] + at(q, [(ax(y), y)])[0] for y in ys]}; m = vp == q; T_ = B.tri(F2); K = max(C.loops(T_[m[T_].all(1)]), key=len); a, b = K, np.roll(K, -1)
        for nm, f in (('dis', 1), ('ic', -1)):  # yan ve iç dikiş: panonun kenarının her yükseklikteki en dış / en iç kesişimi
            L = []
            for y in ys: j = np.where((X2[a, 1] - y) * (X2[b, 1] - y) <= 0)[0]; t = ((y - X2[a[j], 1]) / np.where(X2[a[j], 1] == X2[b[j], 1], 1, X2[b[j], 1] - X2[a[j], 1]))[:, None]; x = np.abs((X2[a[j]] * (1 - t) + X2[b[j]] * t)[:, 0]) * f; L.append([round(float(y), 3)] + (uv[a[j]] * (1 - t) + uv[b[j]] * t)[x.argmax()].round(4).tolist())
            r[nm] = L
        r['paca'] = paca(X2, F2, uv, m, kenar, tubes[0 if q in (ON_L, AR_L) else 1], 1 if q in (ON_L, AR_L) else -1)
        if q in (ON_L, ON_R): r['cep'] = at(q, [(.098, .945), (.112, .915), (.135, .885), (.160, .865)]); r['fly'] = at(q, [(.030, .945), (.030, .885), (.022, .862), (.004, .850)])
        else: r['cep'] = at(q, [(.045, .905), (.128, .915), (.130, .815), (.088, .785), (.047, .803)])
        out[k] = r
    return out


def finish(H, name, o, X, v, F, w, tubes, pid):
    from gear.forma import kapak, seyrelt
    R = H.rig; T = B.tri(F); hi = B.normals(v, T); lo = B.normals(C.relax(v, F, 60, .6), T); X2, F2, old, vp = C.split(X, F, pid); uv, info = C.unwrap(X2, F2, pid, BOX, {q: ((0, 1, 0), (1 if q < 2 else -1, 0, 0)) for q in range(4)}, OLCEK)
    p = SPart(name, R); p.opt = {'scale': 1.6, 'floor': .40, 'calm': 4}; T2 = B.tri(F2); fl = {'jean': .25, 'sort': .7, 'dh': .3}[name] * np.where(name == 'sort', B.smooth(.75, .47, X[:, 1]), B.smooth(.60, .15, X[:, 1])) + .05; fl = (fl * B.smooth(0, .02, C.cKDTree(X[np.concatenate(C.loops(F))]).query(X)[0]))[old]  # paça ağzı rüzgârda oynamaz (bk. forma.py)
    # dizliğin altında bacağa yaklaşan biçim
    knee, ank = R.pos('shin', 0)[1], R.pos('foot', 0)[1]; k = B.smooth(knee + .185, knee + .145, v[:, 1]) * B.smooth(ank + .06, ank + .10, v[:, 1]); lim = np.where(k > .01, .0040 + (1 - k) * .05, np.nan); va = C.clampd(H, v, .0025, lim, F, 4); na = B.normals(C.relax(va, F, 20, .6), T)
    # yumuşak kılıfın altında tamamen kaybolan biçim (kılıf kumaşı örter; bükülünce kumaş dışarı çıkmaz)
    yy = v[:, 1]; k2 = B.smooth(.647, .628, yy) * B.smooth(.322, .338, yy); lim = np.where(k2 > .01, -.009 + (1 - k2) * .05, np.nan); alt_ = (yy > .20) & (yy < .328); lim[alt_] = np.fmin(lim[alt_], .0030 + (.328 - yy[alt_]) * .22); vb = C.clampd(H, v, None, lim, F, 2); nb = B.normals(C.relax(vb, F, 20, .6), T)
    if name == 'sort':  # şortun paçası dizliğin üstüne toplanır: ikisi birden görünür
        def topla(y1, lo_): q = v.copy(); y = q[:, 1]; k = np.maximum(.665 - y, 0); q[:, 1] = np.where(k > 0, .665 - k * (.665 - y1) / (.665 - o['hem']), y); c = np.where(k > 0, k / (.665 - o['hem']), 0); q = C.relax(q, F, 4, .5, keep=.4); return C.clampd(H, q, np.where(k > 0, .004 + (lo_ - .004) * B.smooth(0, .35, c), .0025), None, F, 3)
        va, vb = topla(.596, .0165), topla(.606, .0150); na, nb = (B.normals(C.relax(q, F, 20, .6), T) for q in (va, vb))
    p.add((v[old], lo[old], T2), 'cloth', w=w[old], uv=uv, flex=fl, alt={'diz': (va[old], na[old]), 'dizy': (vb[old], nb[old])}); src = np.zeros(len(X), int); src[old] = np.arange(len(old))
    for K in C.loops(F):
        if v[K][:, 1].mean() > .9: continue
        if name == 'dh': a, b, t, u, (wl,) = C.band(v, lo, F, K, (H.V, B.tri(H.F)), .022, .0014, .0026, lean=.12, m=64, att=(w,)); p.add((a, b, t), 'cloth', w=wl / wl.sum(1, keepdims=True), uv=np.stack([.004 + u[:, 0] * OLCEK, RIB[0] + (RIB[1] - RIB[0]) * u[:, 1]], 1), alt={'diz': (a, b), 'dizy': (a, b)})
        else:  # şortun astarı huni gibidir: ağızdan doğruca derine iner (ara sıralar sade düzeyde kumaşın üstüne çıkıp çatlak gibi görünüyordu)
            ic, kal = ((3, .0014), np.arange(6)) if name == 'jean' else ((4, .0024), np.r_[0, 1, 6]); a, b, t, (wl, ul) = C.lip(v, lo, F, K, *ic, (w, uv[src])); L2 = [C.lip(*q, F, K, *ic)[:2] for q in ((va, na), (vb, nb))] if name == 'sort' else []; t = np.vstack([seyrelt(t, len(K), kal), kapak([(a, b), *L2], np.arange(len(a) - len(K), len(a)), v[K].mean(0) - a[-len(K):].mean(0), (0, 0, 1))]); p.add((a, b, t), 'cloth', w=wl, uv=ul, alt=dict(zip(('diz', 'dizy'), L2 or [(a, b)] * 2)))
    p.extra = {'meta': lines(H, name, X2, uv, vp, tubes, F2, np.isin(old, np.concatenate([K for K in C.loops(F) if X[K, 1].mean() < .9]))), 'v': v[old], 'T': T2, 'uv': uv, 'hi': hi[old], 'lo': lo[old], 'info': info, 'X': X2, 'pid': vp}; return p


PARTS = {k: (lambda H, k=k: pants(H, k)) for k in MODEL}
def META(P): return {n: p.extra['meta'] for n, p in P.items()}


def MAPS(P):
    """Kırışık haritaları + dikiş kabartması: assets/models/<ad>_n.webp."""
    from PIL import Image, ImageDraw, ImageFilter
    S = SIZE
    for n, p in P.items():
        e = p.extra; q = 2; im = Image.new('L', (S * q, S * q), 0); g = ImageDraw.Draw(im); L = lambda pts, w, c: g.line([(a * S * q, (1 - b) * S * q) for a, b in pts], fill=c, width=int(w * q), joint='curve')
        for k, r in e['meta'].items():
            L([a[1:] for a in r['dis']], 9, 120); L([a[1:] for a in r['ic']], 9, 120)
            if n == 'jean': L(r['cep'] + (r['cep'][:1] if k[0] == 'a' else []), 7, 150)
            if n == 'jean' and k[0] == 'o': L(r['fly'], 5, 110)
        h = np.asarray(im.filter(ImageFilter.GaussianBlur(q * .9)).resize((S, S), Image.LANCZOS), float) / 255
        if n == 'dh':  # dizde ve bel arkasında esnek fitil
            yy, xx = np.mgrid[0:S, 0:S]
            for k in ('onL', 'onR'):
                r = e['meta'][k]; c = np.array([np.interp(.505, [a[0] for a in r['orta']], [a[i] for a in r['orta']]) for i in (1, 2)]); x, y = c[0] * S, (1 - c[1]) * S; dx, dy = (xx - x) / (S * OLCEK * .062), (yy - y) / (S * OLCEK * .088); m = np.clip((1 - np.maximum(np.abs(dx), np.abs(dy))) * 12, 0, 1); h = np.maximum(h, m * (.25 + .30 * np.cos((yy - y) * 2 * np.pi / 7.5)))
        gy, gx = np.gradient(h); C.normal_map(e['v'], e['T'], e['uv'], e['hi'], e['lo'], (S, S), f'assets/models/{n}_n.webp', detail=lambda x, y: (-gx * 2.6, gy * 2.6), quality=80); print(n, {k: i['boy'] for k, i in e['info'].items()})


WITH = {}
VIEWS = {'on': ((1.1, .25, 2.2), (0, .62, 0), 30), 'yan': ((2.4, .15, .1), (0, .62, 0), 30), 'arka': ((-1.0, .35, -2.2), (0, .62, 0), 30), 'diz': ((.7, .1, .9), (.12, .5, .1), 30), 'kalca': ((-.5, .3, -1.1), (0, .85, -.1), 30), 'paca': ((.6, .25, .6), (.15, .2, 0), 30)}
