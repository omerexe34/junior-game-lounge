"""Sürücünün görünen teni: baş, eller, kollar, bacaklar, gözler ve kaskın altından görünen saç (CC0 MakeHuman gövdesinden; docs/MODELLER.md). Yüzün biçimi ve boyası: gear/yuz.py. Doku: assets/models/ten.webp; el, kol, bacak ve boyun MakeHuman derisinden dizilir.
Doku üretimi kaynak paketi ister: TEN=<paket>/assets python3 tools/models/gear.py gear.govde --bake"""
import copy, os
import numpy as np
from jf import body as B, cloth as C, mesh as M
from jf.soft import SPart
from gear import yuz

SIZE = 1024
# ada: (kaynak u0, v0, u1, v1) -> (hedef x, y, g, yükseklik) piksel, y aşağı. Baş adasının kendi yerleşimi vardır (yuz.yer: gözde, ağızda sık).
BAS = (2, 2); GOZ, SAC = (622, 836, 186), (812, 836, 210, 186)  # baş adasının sol üst köşesi; göz yaması (x, y, boy); saç tutamları (x, y, g, yükseklik)
MAP = {'el': ((.350, .004, .772, .210), (622, 2, 400, 195)), 'bacakR': ((.095, .125, .345, .530), (622, 200, 198, 320)), 'bacakL': ((.395, .125, .650, .530), (824, 200, 198, 320)), 'kolR': ((.004, .735, .230, .885), (622, 523, 198, 131)), 'kolL': ((.530, .735, .762, .885), (824, 523, 198, 131)), 'boyun': ((.200, .770, .560, .980), (622, 657, 400, 176))}
UV0 = (.632, .140, .999, .828)  # başın kaynak uv'deki kutusu


def place(uv, k):
    if k == 'bas': q = yuz.yer(uv); return np.stack([(BAS[0] + q[:, 0]) / SIZE, 1 - (BAS[1] + q[:, 1]) / SIZE], 1)
    (a, b, c, d), (x, y, w, h) = MAP[k]; uv = np.clip(uv, [a, b], [c, d]) if k == 'boyun' else uv; return np.stack([(x + (uv[:, 0] - a) / (c - a) * w) / SIZE, 1 - (y + (d - uv[:, 1]) / (d - b) * h) / SIZE], 1)
def take(H, m, k, n=0):
    """Maskeli yüzler -> köşe dizileri (uv dikişleri ayrılmış). k: yüz -> uv adası adı."""
    F, T = H.F[m], H.FT[m]; key = F.astype(np.int64) * len(H.UV) + T; u, i = np.unique(key, return_inverse=True); v, t = u // len(H.UV), u % len(H.UV); f = i.reshape(F.shape); return H.V[v], H.N[v], f, H.W[v], place(H.UV[t], k)
def finer(V, N, F, W, U): V, F, N, W, U = C.subdivide(V, F, N, W, U, n=1, k=0); return V + B.unit(N) * 0, B.unit(N), F, W, U
def add(p, d, mat, keep=0): V, N, F, W, U = d; p.add((V, N, B.tri(F)), mat, keep, w=W, uv=U)
def ortulu(p, d, m):
    """m: giysinin derininde kalan köşeler. Yalnız onlardan oluşan yüzler formanın rengindedir (rider-build.js): kumaş uç duruşta kıvrılıp ters dönse bile arkasından ten görünmez."""
    V, N, F, W, U = d; f = B.tri(F); g = m[f].all(1)
    for k, mat in ((~g, 'skin'), (g, 'cloth')): u, i = np.unique(f[k], return_inverse=True); p.add((V[u], N[u], i.reshape(-1, 3)), mat, w=W[u], uv=U[u])


GOZ_AG = ((2, 28, (1.22, 1.02, .84, .66, .52, .42, .32, .20, .09, 0)), (6, 22, (1.20, .92, .64, .42, .24, 0)), (7, 14, (1.12, .72, .40, 0)), (5, 8, (1.05, .45, 0)))  # keep, dilim, halkaların açısı
def yuz_maskesi(H): c = H.V[H.F].mean(1); uv = H.UV[H.FT]; a, b, _, v1 = UV0; return (H.region[H.F].max(1) < 250) & (uv[..., 0] > a).all(1) & (uv[..., 1] > b).all(1) & (uv[..., 1] < v1).all(1), c
def boyun_maskesi(H):
    """Boynun alt yarısı ve omuz başları (baş adasının dışındaki uv)."""
    R = H.rig; c = H.V[H.F].mean(1); W = H.W[H.F].mean(1); uv = H.UV[H.FT]; r = np.hypot(c[:, 0], c[:, 2]); a, b, u1 = .180, .860, .580; return (H.region[H.F].max(1) < 250) & ~yuz_maskesi(H)[0] & (c[:, 1] > 1.335 + .6 * np.maximum(np.abs(c[:, 0]) - .08, 0)) & (np.abs(c[:, 0]) < .155) & (((uv[..., 1] > .60).all(1) & (uv[..., 0] < .66).all(1) & (c[:, 1] < 1.50) & (W[:, [R('arm', 0), R('arm', 1)]].sum(1) < .3)) | ((uv[..., 0] > a).all(1) & (uv[..., 0] < u1).all(1) & (uv[..., 1] > b).all(1) & (r < .125) & (np.abs(c[:, 0]) < .11)))
def bas(H, name='bas'):
    R = H.rig; isl, _ = yuz_maskesi(H); Y = yuz.biciml(H); c = Y.V[Y.F].mean(1); r = np.hypot(c[:, 0], c[:, 2]); m = isl & (c[:, 1] > 1.36); _, _, E, RG = yuz.yukle()
    e = c - np.where(c[:, :1] > 0, 1, -1) * [1, 0, 0] * E - [0, 1, 1] * E; m &= ~(np.linalg.norm(e, axis=1) < RG * .97); cene = lambda q: q[:, 1] - 1.565 + .030 * B.smooth(.02, .10, q[:, 2]) - .035 * B.smooth(.02, -.07, q[:, 2]); jaw = cene(c); p = SPart(name, R); p.opt = {'scale': [.62, .80, .72, .50] if name == 'bas' else [.70, 1.2, 1.0, .70], 'floor': .55, 'calm': 1, 'alone': True, 'uvw': 1.1}; low = name == 'boyun'
    if low:
        v, n, f, w, t = take(Y, m & (jaw < .022), 'bas'); add(p, (v - n * (.004 * B.smooth(-.010, .008, cene(v)))[:, None], n, f, w, t), 'skin')  # boyun, başın altına girdiği yerde içeride kalır: ikisi titreşmez
        # boyun + omuz başı: yakadan içeri bakınca boşluk görünmesin; forma altında kalan kısım içeri çekilir
        from gear.forma import cloth_w, neck
        m = boyun_maskesi(Y)
        v, n, f, w, t = take(Y, m, 'boyun'); d = neck(v); w = w + (cloth_w(H)(v) - w) * B.smooth(.01, .04, d)[:, None]; ortulu(p, (v - n * (.011 * B.smooth(-.016, .020, d) + .018 * B.smooth(.02, .055, d))[:, None], n, f, w, t), d > .032); return p  # omuz başı formanın ağırlıklarıyla oynar
    A = np.abs(np.arctan2(c[:, 0], c[:, 2] - .028)); m &= (jaw > -.022) & (c[:, 1] < np.interp(A, [0, .8, 1.5, 2.2, 3.2], [1.735, 1.728, 1.705, 1.670, 1.650]))  # tepenin derisi hiçbir başlıkta görünmez
    d = take(Y, m, 'bas'); add(p, d, 'skin'); v, n, t = [np.asarray(a) for a in p.arrays()[:3]]; key = np.unique(np.round(v * 1e5).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1); vw = np.zeros((key.max() + 1, 3)); vw[key] = v
    for L in C.loops(key[t]):  # ağız aralığı: karanlık dolgu
        q = vw[L].mean(0)
        if len(L) > 8 and q[2] > .10 and abs(q[0]) < .008 and q[1] < 1.62: r = vw[L] - [0, 0, .002]; k = len(L); T = np.array([[k, i, (i + 1) % k] for i in range(k)]); o = (np.cross(r[T[:, 1] % k] - q, r[T[:, 2]] - q)[:, 2] < 0); T[o] = T[o][:, ::-1]; p.add((np.vstack([r, q - [0, 0, .003]]), np.tile([0, 0, 1.0], (k + 1, 1)), T), 'dark', w='head')
    at = lambda u, k: np.stack([(k[0] + u[:, 0] * k[2]) / SIZE, 1 - (k[1] + (1 - u[:, 1]) * k[-1]) / SIZE], 1)
    for keep, seg, acilar in GOZ_AG:
        for s in (1, -1): g, u = yuz.goz_ag(E, RG * .998, s, seg, acilar); p.add(g, 'eye', keep, w='head', uv=at(u, GOZ))
    ms = isl & (c[:, 1] > 1.40)
    for keep, n in ((1, 9), (7, 5)): p.both(yuz.kirpik(Y, ms, E, RG, n), 'dark', keep, w='head')
    Kf = yuz.Kafa(Y)
    for keep, sade in ((1, False), (7, True)): g, u = yuz.sac(Kf, sade); p.add(g, 'hair', keep, w=yuz.sac_agirlik(Y, Kf, g[0]), uv=at(np.c_[u[:, 0], 1 - u[:, 1]], SAC))
    return p


def el(H):
    """Eller. Kolun bilekten 5 cm yukarısı da buradadır: eldivensiz elde uzun kolun ağzından bakınca el kopuk durmasın. Kısa kolda, görünen kolun 7 mm altında kalır."""
    R = H.rig; reg = H.region[H.F].max(1); c = H.V[H.F].mean(1); uv = H.UV[H.FT]; p = SPart('el', R); p.opt = {'scale': .8, 'alone': True, 'floor': .3}
    for s, k in ((0, 'kolL'), (1, 'kolR')):
        a, b = R.pos('fore', s), R.pos('hand', s); L = np.linalg.norm(b - a); t = (c - a) @ (b - a) / L; yan = (reg < 250) & (c[:, 0] * (1 - 2 * s) > 0); m = yan & (reg == 6) & (uv[..., 1] < .212).all(1) & (t > L - .012); el = take(H, m, 'el'); add(p, el, 'skin'); (u0, v0, u1, v1), _ = MAP[k]
        V, N, F, W, U = take(H, yan & ~m & (uv > [u0, v0]).all((1, 2)) & (uv < [u1, v1]).all((1, 2)) & (t > L - .055), k); g = C.cKDTree(el[0]).query(V)[0] > 1e-6; add(p, (V - N * (.007 * g)[:, None], N, F, W, U), 'skin')
    return p


def icte(p, d, *sink):
    """Giysinin örttüğü teni içeri çeker (metre): sadeleşen ağda kumaşın içinden ten çıkmaz. d: take çıktısı. sink[0] ana biçim, sonrakiler (ad, işlev): başka kuşanımdaki biçim."""
    V, N, F, W, U = finer(*d); n = B.unit(N); f = B.tri(F); X = [V - n * q(V)[:, None] for q in (sink[0], *(q for _, q in sink[1:]))]; p.add((X[0], N, f), 'skin', w=W, uv=U, alt={a: (x, N) for (a, _), x in zip(sink[1:], X[1:])} or None)


def kol(H):
    """Kısa kolda görünen kol ve koltuk altı (kol ağzından bakınca boşluk kalmaz). Örtülü kısım içeri çekilir ve serilmiş formanın ağırlıklarıyla oynar: hiçbir duruşta kumaştan çıkmaz."""
    from gear.forma import arm_tube, armhole, jersey
    from jf.soft import dense
    R = H.rig; reg = H.region[H.F].max(1); c = H.V[H.F].mean(1); uv = H.UV[H.FT]; p = SPart('kol', R); p.opt = {'floor': .62, 'calm': 6, 'alone': True, 'scale': [1, 1, .8, 1], 'poz': 'comel'}; J = jersey(H, 'kisa'); cv = J.extra['v']; n = len(cv); cw = dense(*(a[:n] for a in J.soft()[1:3]), R.n); near = C.cKDTree(cv)
    for s, k in ((0, 'kolL'), (1, 'kolR')):
        (a, b, u1, v1), _ = MAP[k]; tb = arm_tube(R, s); S, d = R.pos('arm', s), B.unit(R.pos('fore', s) - R.pos('arm', s)); q = 1 - 2 * s; t = (c - S) @ d; m = (reg < 250) & (c[:, 0] * q > .19) & (uv[..., 0] > a).all(1) & (uv[..., 0] < u1).all(1) & (uv[..., 1] > b).all(1) & (uv[..., 1] < v1).all(1) & (t > .06)
        g = m | (reg < 250) & (np.linalg.norm(c - [.178 * q, 1.295, -.022], axis=1) < .088) & (t < .13); V, N, F, W, U = take(H, g, k); kl = np.zeros(len(V), bool); kl[F[m[g]]] = True; U[~kl] = U[kl][C.cKDTree(V[kl]).query(V[~kl])[1]]  # koltuk altının rengi kolun en yakın köşesinden
        V, N, F, W, U = finer(V, N, F, W, U); t, a, _ = tb.to(V); L = [tb.to(x) for x in J.extra['agiz'][s]]; h = np.min([np.interp(a, *(z[np.argsort(l[1])] for z in (l[1], l[0])), period=2 * np.pi) for l in L], 0) - .002; k = B.smooth(h, h - .024, t)  # h: kol ağzının o yöndeki yeri (sürüşte ve ayakta, hangisi yukarıdaysa)
        e, i = near.query(V, k=6); e = 1 / np.maximum(e, 4e-3) ** 2; W = W + ((cw[i] * e[..., None]).sum(1) / e.sum(1)[:, None] - W) * B.smooth(0, .5, k)[:, None]; ortulu(p, (V - N * (.013 * k + .036 * B.smooth(.005, -.03, armhole(s)(V)))[:, None], N, F, W, U), t < h - .055)
    return p


def bacak(H):
    """Şortta görünen bacak. Paça .455'te, dizlik varsa .60'ta (gear/pantolon.py); çorap .243'e kadar çıkar. 'diz': sert dizlikle, 'dizy': yumuşak dizlikle (kılıfın altı da örtülü)."""
    R = H.rig; reg = H.region[H.F].max(1); c = H.V[H.F].mean(1); uv = H.UV[H.FT]; p = SPart('bacak', R); p.opt = {'floor': .3, 'alone': True, 'scale': [1, 1, .9, .9]}; ust = lambda y, d=.012: lambda v: d * B.smooth(y, y + .035, v[:, 1]); alt = lambda v: .008 * B.smooth(.222, .200, v[:, 1])
    for s, k in ((0, 'bacakL'), (1, 'bacakR')):
        (a, b, u1, v1), _ = MAP[k]; m = (reg < 250) & (c[:, 0] * (1 - 2 * s) > 0) & (c[:, 1] < .70) & (c[:, 1] > .12) & (uv[..., 0] > a).all(1) & (uv[..., 0] < u1).all(1) & (uv[..., 1] > b).all(1) & (uv[..., 1] < v1).all(1)
        icte(p, take(H, m, k), lambda v: np.maximum(ust(.468, .020)(v), alt(v)), ('diz', lambda v: np.maximum(ust(.625)(v), alt(v))), ('dizy', lambda v: np.maximum(ust(.340, .034)(v), alt(v))))
    return p


PARTS = {'bas': lambda H: bas(H), 'boyun': lambda H: bas(H, 'boyun'), 'el': el, 'kol': kol, 'bacak': bacak}
VIEWS = {'yuz': ((.16, .02, .62), (0, 1.63, .06), 26, 'head'), 'profil': ((.62, .02, .1), (0, 1.62, .04), 26, 'head'), 'el': ((.25, .30, .30), (.62, 1.02, .05), 24, ('hand', 0))}
SKIN = False
KAYNAK = ('gear/yuz.py', 'human/yuz.npz')


def doldur(im, P):
    """Adaların kenarını iç rengiyle dışa taşırır (sadeleşen ağın üçgenleri adanın biraz dışına çıkınca dikişte koyu çizgi görünmesin), kullanılmayan yeri düz renkle kapatır."""
    from PIL import Image, ImageDraw
    from scipy.ndimage import binary_erosion, distance_transform_edt
    m = Image.new('L', im.size); g = ImageDraw.Draw(m)
    for p in P.values():
        t, mat = p.arrays()[2:4]; u = p.soft()[0]; q = np.stack([u[:, 0], 1 - u[:, 1]], 1) * SIZE
        for f in t[mat[t[:, 0]] == 0]: g.polygon([tuple(x) for x in q[f]], fill=255)
    d, i = distance_transform_edt(~binary_erosion(np.array(m) > 0, iterations=2), return_indices=True); a = np.array(im); return Image.fromarray(np.where((d < 16)[..., None], a[tuple(i)], a[-1, 0]))


def eklem(im, P, R):
    """Kol, el ve bacağın tek düze tonunu yerinden boyar: eklemlerde hafif kızarıklık, dizin arkası ve dirsek içi koyulur; kask kamerasında hep görünen ön kolla elin üstünde kas, bilek kemiği, kiriş, damar, ince tüy, parmak arası ve tırnak vardır."""
    a = np.asarray(im).astype(np.float32) / 255; sm = B.smooth; el = B.unit; rng = np.random.default_rng(7)
    def cizgi(x, L):
        """Noktaların kırık çizgiye uzaklığı ve en yakın yerin çizgideki payı."""
        L = np.asarray(L, float); d = np.full(len(x), 9.); t = np.zeros(len(x))
        for i, (p, q) in enumerate(zip(L[:-1], L[1:])): k = np.clip(((x - p) @ (q - p)) / ((q - p) @ (q - p)), 0, 1); e = np.linalg.norm(x - p - k[:, None] * (q - p), axis=1); g = e < d; d[g], t[g] = e[g], (i + k[g]) / (len(L) - 1)
        return d, t
    for p in P.values():
        v, n, t, mat = p.arrays()[:4]; u = p.soft()[0]; f = t[mat[t[:, 0]] == 0]; q = np.stack([u[:, 0], 1 - u[:, 1]], 1) * SIZE; ti, ba = yuz.raster(q[f], SIZE, SIZE); on = ti >= 0; b = ba[on][..., None]; x = (v[f[ti[on]]] * b).sum(1); m = el((n[f[ti[on]]] * b).sum(1)); C = np.ones((len(x), 3))
        def carp(k, w): C[:] *= 1 + (np.array(k) - 1) * np.clip(w, 0, 1)[:, None]
        for s in (0, 1):
            y = x[:, 0] * (1 - 2 * s) > 0; d = lambda o, r: np.exp(-(np.linalg.norm(x - o, axis=1) / r) ** 2) * y; arka = sm(-.1, .7, -m[:, 2]); on_ = sm(-.1, .7, m[:, 2])
            e, h, k, ay = R.pos('fore', s), R.pos('hand', s), R.pos('shin', s), R.pos('foot', s); g = np.linalg.norm(x - (e + h) / 2, axis=1) < .24
            carp((1.01, .92, .89), d(e - [0, 0, .035], .036) * arka); carp((1.03, 1.04, 1.05), (sm(.0, .8, m[:, 2]) * y * g * (np.linalg.norm(x - h, axis=1) > .05)) * .7); carp((.96, .90, .88), d(e + [0, 0, .035], .020) * .7)
            carp((1.02, .89, .85), d(k + [0, 0, .05], .050) * on_); carp((.95, .89, .87), d(k - [0, 0, .05], .040) * arka * .7); carp((1.02, .93, .90), d(ay + [0, .04, 0], .06) * .6)
            # elin kendi eksenleri: ileri (boğumlara), yan (başparmak yanı), ust (elin üstü)
            K = [R.pos(f'f{i}a', s) for i in range(4)]; ileri = el((K[1] + K[2]) / 2 - h); yan = el((K[0] - K[3]) - ((K[0] - K[3]) @ ileri) * ileri); ust = np.cross(ileri, yan); ust = ust if ust[1] > 0 else -ust; us = sm(.0, .6, m @ ust); ek = el(h - e); L = np.linalg.norm(h - e); al = (x - e) @ ek; qd = x - e - al[:, None] * ek; kol = y & g & (al > -.02) & (al < L + .03); yer = lambda t_, aci, r: e + ek * L * t_ + (ust * np.cos(np.radians(aci)) + yan * np.sin(np.radians(aci))) * r  # ön kolun üstünde yer: boyuna pay, elin üstünden başparmağa açı, yarıçap
            hat = lambda Q, w: (lambda z: np.exp(-(z[0] / w) ** 2) * sm(0, .12, z[1]) * sm(1, .85, z[1]))(cizgi(x, Q))
            yariT = np.interp(al / L, [0, .3, .7, 1], [.046, .046, .034, .027]); ac = np.degrees(np.arctan2(qd @ yan, qd @ ust))
            # kaslar: başparmak yanındaki uzun kasın iki yanında çukur, üstlerinde ışık alan sırt
            carp((.84, .80, .78), hat([yer(.02, 62, .046), yer(.35, 40, .044), yer(.70, 48, .034), yer(.95, 58, .027)], .0085) * kol); carp((1.08, 1.08, 1.07), hat([yer(.0, 90, .047), yer(.35, 72, .045), yer(.75, 78, .033)], .012) * kol); carp((1.07, 1.07, 1.06), hat([yer(.05, 12, .046), yer(.40, 8, .044), yer(.75, 14, .033)], .011) * kol); carp((.88, .85, .83), hat([yer(.10, -28, .046), yer(.55, -18, .040), yer(.90, -12, .029)], .008) * kol)
            # bilek kemiği: küçük parmak yanında yuvarlak tümsek, altında gölge
            t_ = h - ek * .012 - yan * .021 + ust * .014; carp((.82, .78, .76), d(t_ - ek * .009 - yan * .003, .0125)); carp((1.17, 1.16, 1.14), d(t_ + ust * .002, .0085))
            carp((.90, .86, .84), hat([h + ust * .02 - yan * .026 + ileri * .004, h + ust * .021 + ileri * .001, h + ust * .02 + yan * .026 + ileri * .004], .0022) * y)
            # damarlar: ön kolda iki, elin üstünde üç ince iz
            for Q in ([yer(.05, 34, .046), yer(.22, 24, .046), yer(.42, 36, .043), yer(.62, 22, .038), yer(.84, 30, .031), yer(1.02, 26, .026)], [yer(.18, 84, .046), yer(.40, 96, .043), yer(.60, 82, .038), yer(.80, 88, .031), yer(1.0, 74, .026)], [yer(.42, 36, .043), yer(.58, 58, .038), yer(.80, 88, .031)]): carp((.84, .90, .93), hat(Q, .0024) * kol); carp((1.05, 1.05, 1.05), hat([z + yan * .0040 for z in Q], .0024) * kol)
            for i, j in ((0, 1), (1, 2), (2, 3)): o = (K[i] + K[j]) / 2 + ust * .012; carp((.86, .91, .94), hat([h + ust * .019 + yan * (.010 - .010 * i), (h + o) / 2 + ust * .006 + yan * .003, o], .0021) * us * y)
            for i in range(4):  # parmağa giden kiriş: ışıklı sırt, iki yanında gölge; parmak araları koyu
                o = K[i] + ust * .012; Q = [h + ust * .02 + yan * (.007 - .005 * i), o]; carp((.90, .87, .85), hat(Q, .0060) * us * y * .8); carp((1.14, 1.13, 1.12), hat(Q, .0025) * us * y)
                U = [K[i], R.pos(f'f{i}b', s), R.pos(f'f{i}c', s)]; uc = U[2] + el(U[2] - U[1]) * .024; z, tz = cizgi(x, [*U, uc]); carp((.66, .56, .52), (z < .0125) * y * sm(.45, .95, np.abs(m @ yan)) * sm(.05, .25, tz) * .75)
                c = U[2] + el(uc - U[2]) * .015; carp((1.05, .98, .99), (np.abs((x - c) @ el(uc - U[2])) < .0055) * (np.abs((x - c) @ yan) < .0048) * (m @ ust > .35) * y * (z < .0125))
                for j, r in (('a', .0125), ('b', .0085), ('c', .0065)): o = R.pos(f'f{i}{j}', s); carp((1.01, .90, .87), d(o, r * 1.25) * sm(-.1, .6, m[:, 1]) * .8); carp((.80, .72, .69), np.exp(-(((x - o) @ el(R.pos(f'f{i}b', s) - R.pos(f'f{i}a', s))) / .0013) ** 2) * d(o, r) * sm(.1, .6, m[:, 1]) * (j != 'a') * .8)  # boğumun kızarıklığı ve deri kıvrımı
            # ince tüy: ön kolun üst ve dış yüzünde, hafif eğik kısa çizgiler
            i, j = np.floor(al / .011 + ac * yariT * .35).astype(int) % 97, np.floor(ac * np.pi / 180 * yariT / .0021).astype(int) % 101; carp((.80, .77, .74), (rng.random((97, 101)) < .34)[i, j] * kol * sm(-120, -70, ac) * sm(150, 95, ac) * sm(-.0, .05, al) * sm(L + .01, L - .02, al) * .62)
        a[on] *= C
    from PIL import Image
    return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))


def MAPS(P):
    """Ten dokusu: baş ve göz yuz.py'nin boyası; el, kol, bacak, boyun kaynak deriden dizilir ve yüzün tonuna çekilir."""
    src = os.environ.get('TEN')
    if not src: print('TEN verilmedi: ten.webp yenilenmedi'); return
    from PIL import Image
    H = B.Human(); Y = yuz.biciml(H); isl, c = yuz_maskesi(H); E, RG = yuz.yukle()[2:]; foto = Image.open(src + '/textures/skin_young_caucasian_male2.jpg').convert('RGB'); n = foto.size[0]; f = np.asarray(foto).astype(np.float32) / 255
    D = yuz.Doku(Y, isl & (c[:, 1] > 1.40), 2); g = M.lathe([(RG * np.sin(t), RG * np.cos(t)) for t in np.linspace(1.35, 0, 12)], E, [0, 0, 1.], 24); im = yuz.tel(D, yuz.boya(D, f, D.isin([g, M.mirror(g)]), (E, RG)), (E, RG)); ton = np.median(im[D.on][D.p[D.on.sum() // 2 * 0:, 1] < 1.53], 0)
    from scipy.ndimage import distance_transform_edt
    dolu = lambda D, im: im[tuple(distance_transform_edt(~D.on, return_distances=False, return_indices=True))]; to = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)); out = Image.new('RGB', (SIZE, SIZE), tuple(int(v * 255) for v in ton))
    for k, ((a, b, u1, v1), (x, y, w, h)) in MAP.items():
        if k == 'boyun':  # boyun da yüz gibi yerinden boyanır: iki adanın dikişinde ton tutar
            yr = lambda uv: (place(uv.reshape(-1, 2), k) * [SIZE, -SIZE] + [-x, SIZE - y]).reshape(uv.shape); D2 = yuz.Doku(Y, boyun_maskesi(Y), 2, yr, (w, h)); out.paste(to(dolu(D2, yuz.boya(D2, f, np.ones(D2.on.sum()), (E, RG)))).resize((w, h), Image.LANCZOS), (x, y)); continue
        q = f[round((1 - v1) * n):round((1 - b) * n), round(a * n):round(u1 * n)]; q = q * lerp3(ton / np.median(q.reshape(-1, 3), 0), .8); q = sakin(q) if k[:2] in ('ko', 'el') else q; out.paste(to(q).resize((w, h), Image.LANCZOS), (x, y))
    out = eklem(out, {k: v for k, v in P.items() if k not in ('bas', 'boyun')}, H.rig); out = doldur(out, {k: v for k, v in P.items() if k not in ('bas', 'boyun')}); out.paste(to(dolu(D, im)).resize((D.w // 2, D.h // 2), Image.LANCZOS), BAS); x, y, s = GOZ; out.paste(yuz.goz_doku(s), (x, y)); x, y, w, h = SAC; out.paste(yuz.sac_doku(w, h), (x, y)); out.save('assets/models/ten.webp', quality=86, method=6); print('ten.webp', os.path.getsize('assets/models/ten.webp') // 1024, 'KB')
def lerp3(k, t): return 1 + (k - 1) * t
def sakin(q, k=.35): L = q.mean(2, keepdims=True) + 1e-4; r = q / L; o = np.median(r.reshape(-1, 3), 0); return L * (o + (r - o) * k)  # kaynak derideki kırmızı lekeler (dirsek, ön kolun kenarı) solar, açıklığı değişmez
