"""Sürücünün görünen teni: baş, eller, kollar, bacaklar ve gözler (CC0 MakeHuman gövdesinden; docs/MODELLER.md). Doku: assets/models/ten.webp, MakeHuman derisinden yeniden dizilir.
Doku üretimi kaynak paketi ister: TEN=<paket>/assets python3 tools/models/gear.py gear.govde --bake"""
import copy, os
import numpy as np
from jf import body as B, cloth as C, mesh as M
from jf.soft import SPart

SIZE = 1024
# ada: (kaynak u0, v0, u1, v1) -> (hedef x, y, g, yükseklik) piksel, y aşağı
MAP = {'bas': ((.632, .140, .999, .828), (2, 2, 508, 952)), 'el': ((.350, .004, .772, .210), (518, 2, 502, 245)), 'kolR': ((.004, .735, .230, .885), (518, 252, 250, 166)), 'kolL': ((.530, .735, .762, .885), (772, 252, 250, 166)), 'bacakR': ((.095, .125, .345, .530), (518, 424, 250, 405)), 'bacakL': ((.395, .125, .650, .530), (772, 424, 250, 405))}
MAP['boyun'] = ((.200, .770, .560, .980), (706, 836, 316, 184)); GOZ = (520, 836, 180); E0 = np.array([.03035, 1.6408, .12144]); RG = .01635  # göz bebeği yaması (x, y, boy), göz merkezi, yarıçap


SAC = ([0, .55, .85, 1.02, 1.14, 1.30, 1.42, 1.80, 1.96, 2.2, 2.7, 3.15], [1.738, 1.733, 1.714, 1.688, 1.636, 1.632, 1.682, 1.686, 1.624, 1.594, 1.576, 1.572]); KULAK = .0795  # saçın alt sınırı; bundan dışarısı kulaktır


def place(uv, k): (a, b, c, d), (x, y, w, h) = MAP[k]; uv = np.clip(uv, [a, b], [c, d]) if k == 'boyun' else uv; return np.stack([(x + (uv[:, 0] - a) / (c - a) * w) / SIZE, 1 - (y + (d - uv[:, 1]) / (d - b) * h) / SIZE], 1)
def take(H, m, k, n=0):
    """Maskeli yüzler -> köşe dizileri (uv dikişleri ayrılmış). k: yüz -> uv adası adı."""
    F, T = H.F[m], H.FT[m]; key = F.astype(np.int64) * len(H.UV) + T; u, i = np.unique(key, return_inverse=True); v, t = u // len(H.UV), u % len(H.UV); f = i.reshape(F.shape); return H.V[v], H.N[v], f, H.W[v], place(H.UV[t], k)
def finer(V, N, F, W, U): V, F, N, W, U = C.subdivide(V, F, N, W, U, n=1, k=0); return V + B.unit(N) * 0, B.unit(N), F, W, U
def add(p, d, mat, keep=0): V, N, F, W, U = d; p.add((V, N, B.tri(F)), mat, keep, w=W, uv=U)
def ortulu(p, d, m):
    """m: giysinin derininde kalan köşeler. Yalnız onlardan oluşan yüzler formanın rengindedir (rider-build.js): kumaş uç duruşta kıvrılıp ters dönse bile arkasından ten görünmez."""
    V, N, F, W, U = d; f = B.tri(F); g = m[f].all(1)
    for k, mat in ((~g, 'skin'), (g, 'cloth')): u, i = np.unique(f[k], return_inverse=True); p.add((V[u], N[u], i.reshape(-1, 3)), mat, w=W[u], uv=U[u])


def ifade(H):
    """Hafif gülümseyen yüz: ağız köşeleri yukarı ve dışa, yanaklar dolgun, kaşların iç ucu aşağıda. Ham gövdenin donuk bakışı yakından kaygılı duruyordu. Yalnız yer değişir: iskelet, uv ve öteki parçalar aynı."""
    Y = copy.copy(H); P = H.V; d = np.zeros_like(P)
    for s in (1, -1):
        for at, r, go in (((.026, 1.566, .131), (.013, .011, .03), (.0028, .0060, -.0020)), ((.038, 1.590, .112), (.015, .014, .03), (.0022, .0022, .0014)), ((.013, 1.662, .145), (.010, .010, .02), (0, -.0026, 0)), ((.042, 1.664, .128), (.012, .009, .02), (0, .0012, 0))):
            d += np.exp(-(((P - np.array(at) * [s, 1, 1]) / r) ** 2).sum(1))[:, None] * go * np.array([s, 1, 1])
    Y.V = P + d; Y.N = B.normals(Y.V, B.tri(H.F)); return Y
def bas(H, name='bas'):
    R = H.rig; c = H.V[H.F].mean(1); W = H.W[H.F].mean(1); reg = H.region[H.F].max(1); up = W[:, R('head')] + W[:, R('neck')] + W[:, R('lids')]; uv = H.UV[H.FT]; (a, b, u1, v1), _ = MAP['bas']; isl = (uv[..., 0] > a).all(1) & (uv[..., 1] > b).all(1) & (uv[..., 1] < v1).all(1); r = np.hypot(c[:, 0], c[:, 2]); m = (reg < 250) & isl & (c[:, 1] > 1.36)
    n = np.cross(H.V[H.F[:, 1]] - H.V[H.F[:, 0]], H.V[H.F[:, 2]] - H.V[H.F[:, 0]]); e = c - np.where(c[:, :1] > 0, 1, -1) * [1, 0, 0] * E0 - [0, 1, 1] * E0; inn = (np.linalg.norm(e, axis=1) < RG * .97); m &= ~inn; cene = lambda q: q[:, 1] - 1.565 + .030 * B.smooth(.02, .10, q[:, 2]) - .035 * B.smooth(.02, -.07, q[:, 2]); jaw = cene(c); p = SPart(name, R); p.opt = {'scale': [.8, .8, .7, .42], 'floor': .3, 'calm': 1, 'alone': True}; low = name == 'boyun'; v, n, f, w, t = take(H if low else ifade(H), m & ((jaw < .022) if low else (jaw > -.022)), 'bas'); add(p, (v - n * (low * .004 * B.smooth(-.010, .008, cene(v)))[:, None], n, f, w, t), 'skin')  # boyun, başın altına girdiği yerde içeride kalır: ikisi titreşmez
    if low:  # boyun + omuz başı: yakadan içeri bakınca boşluk görünmesin; forma altında kalan kısım içeri çekilir
        from gear.forma import cloth_w, neck
        a, b, u1, v1 = .180, .860, .580, .980; r = np.hypot(c[:, 0], c[:, 2]); m = (reg < 250) & ~isl & (c[:, 1] > 1.335 + .6 * np.maximum(np.abs(c[:, 0]) - .08, 0)) & (np.abs(c[:, 0]) < .155) & (((uv[..., 1] > .60).all(1) & (uv[..., 0] < .66).all(1) & (c[:, 1] < 1.50) & (W[:, [R('arm', 0), R('arm', 1)]].sum(1) < .3)) | ((uv[..., 0] > a).all(1) & (uv[..., 0] < u1).all(1) & (uv[..., 1] > b).all(1) & (r < .125) & (np.abs(c[:, 0]) < .11)))
        v, n, f, w, t = take(H, m, 'boyun'); d = neck(v); w = w + (cloth_w(H)(v) - w) * B.smooth(.01, .04, d)[:, None]; ortulu(p, (v - n * (.011 * B.smooth(-.016, .020, d) + .018 * B.smooth(.02, .055, d))[:, None], n, f, w, t), d > .032); return p  # omuz başı formanın ağırlıklarıyla oynar
    v, n, t = [np.asarray(a) for a in p.arrays()[:3]]; key = np.unique(np.round(v * 1e5).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1); vw = np.zeros((key.max() + 1, 3)); vw[key] = v
    for L in C.loops(key[t]):  # ağız aralığı: karanlık dolgu
        q = vw[L].mean(0)
        if len(L) > 8 and q[2] > .10 and abs(q[0]) < .008 and q[1] < 1.62: r = vw[L] - [0, 0, .002]; k = len(L); T = np.array([[k, i, (i + 1) % k] for i in range(k)]); o = (np.cross(r[T[:, 1] % k] - q, r[T[:, 2]] - q)[:, 2] < 0); T[o] = T[o][:, ::-1]; p.add((np.vstack([r, q - [0, 0, .003]]), np.tile([0, 0, 1.0], (k + 1, 1)), T), 'dark', w='head')
    for s in (1, -1):  # gözler: önü saydam tabaka gibi hafif çıkık küre
        a = np.linspace(1.25, 0, 11); prof = [(RG * np.sin(t), RG * np.cos(t) + .0011 * np.exp(-(t / .42) ** 4)) for t in a]; v, n, t = M.lathe(prof, E0 * [s, 1, 1], B.unit([.045 * s, -.10, 1]), 28); d = v - E0 * [s, 1, 1]; k = np.arccos(np.clip(B.unit(d) @ B.unit([.045 * s, -.10, 1]), -1, 1)); z = B.unit([.045 * s, -.10, 1]); x = B.unit(np.cross([0, 1, 0], z)); y = np.cross(z, x); an = np.arctan2(d @ y, d @ x); r = k / 1.25 * .5; gx, gy, gs = GOZ; p.add((v, n, t), 'eye', M.keep(0) if hasattr(M, 'keep') else 0, w='head', uv=np.stack([(gx + (.5 + r * np.cos(an)) * gs) / SIZE, 1 - (gy + (.5 - r * np.sin(an)) * gs) / SIZE], 1))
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
    R = H.rig; reg = H.region[H.F].max(1); c = H.V[H.F].mean(1); uv = H.UV[H.FT]; p = SPart('kol', R); p.opt = {'floor': .62, 'calm': 6, 'alone': True, 'scale': [1, 1, 1, 1]}; J = jersey(H, 'kisa'); cv = J.extra['v']; n = len(cv); cw = dense(*(a[:n] for a in J.soft()[1:3]), R.n); near = C.cKDTree(cv)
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


def doldur(im, P):
    """Adaların kenarını iç rengiyle dışa taşırır (sadeleşen ağın üçgenleri adanın biraz dışına çıkınca dikişte koyu çizgi görünmesin), kullanılmayan yeri düz renkle kapatır."""
    from PIL import Image, ImageDraw
    from scipy.ndimage import binary_erosion, distance_transform_edt
    m = Image.new('L', im.size); g = ImageDraw.Draw(m)
    for p in P.values():
        t, mat = p.arrays()[2:4]; u = p.soft()[0]; q = np.stack([u[:, 0], 1 - u[:, 1]], 1) * SIZE
        for f in t[mat[t[:, 0]] == 0]: g.polygon([tuple(x) for x in q[f]], fill=255)
    d, i = distance_transform_edt(~binary_erosion(np.array(m) > 0, iterations=2), return_indices=True); a = np.array(im); return Image.fromarray(np.where((d < 16)[..., None], a[tuple(i)], a[-1, 0]))


def dudak(im):
    """Kaynak fotoğrafta dudaklar rujlu gibi durur: kırmızısı ten tonuna çekilir, kendi ışığı ve çizgileri kalır."""
    a = np.asarray(im).astype(float); y, x = np.mgrid[0:SIZE, 0:SIZE]; m = B.smooth(1.25, .75, np.hypot((x - 387) / 26, (y - 480) / 34))[..., None]; g = a @ [.3, .59, .11]
    from PIL import Image
    return Image.fromarray(np.clip(a + (g[..., None] * [1.30, .92, .76] - a) * m * .72, 0, 255).astype(np.uint8))


def MAPS(P):
    """Ten dokusu: adalar yeniden dizilir; saç, kaş, kirpik dibi, dudak, iris boyanır."""
    src = os.environ.get('TEN')
    if not src: print('TEN verilmedi: ten.webp yenilenmedi'); return
    from PIL import Image, ImageDraw, ImageFilter
    H = B.Human(); im = Image.open(src + '/textures/skin_young_caucasian_male2.jpg').convert('RGB'); n = im.size[0]; out = Image.new('RGB', (SIZE, SIZE), im.getpixel((n // 2, n // 3)))
    for k, ((a, b, c, d), (x, y, w, h)) in MAP.items(): out.paste(im.crop((round(a * n), round((1 - d) * n), round(c * n), round((1 - b) * n))).resize((w, h), Image.LANCZOS), (x, y))
    out = dudak(out)
    K = 3; big = out.resize((SIZE * K, SIZE * K), Image.LANCZOS); ov = Image.new('RGBA', big.size, (0, 0, 0, 0)); g = ImageDraw.Draw(ov); p = P['bas']; v, nn, t = p.arrays()[:3]; uv, bi, bw, fx, _ = p.soft(); m = p.arrays()[3]; sk = np.isin(np.arange(len(t)), np.where(m[t[:, 0]] == 0)[0]); T = t[sk]; f = (nn[T].mean(1)[:, 2] > .2) & (v[T].mean(1)[:, 2] > .08); T = T[f]; S = C.Surface(v, T)
    def at(q): _, tr, ba, _ = S.near(np.asarray(q, float), 8); u = (uv[T[tr]] * ba[:, :, None]).sum(1); return np.stack([u[:, 0], 1 - u[:, 1]], 1) * SIZE * K
    rng = np.random.default_rng(4); soft = Image.new('RGBA', big.size, (0, 0, 0, 0)); gs_ = ImageDraw.Draw(soft); line = lambda G, q, w, c: [G.line([tuple(a_), tuple(b_)], fill=c, width=w) for a_, b_ in zip(q[:-1], q[1:])]
    brow = lambda a: (.0125 + a * .0415, 1.6560 + .0070 * np.sin(min(1, a * 1.2) * np.pi * .60) - .0052 * max(0, a - .60) / .40, .0043 * (1 - .66 * a ** 1.4) * (.45 + .55 * min(1, a / .10)))
    import trimesh
    ray = trimesh.Trimesh(v, T, process=False).ray
    for s in (1, -1):
        for a in np.linspace(.03, .97, 60): x, y, w = brow(a); z = at([[x * s, y, .16]])[0]; r = w * 1.05e3 * K * .95; gs_.ellipse((z[0] - r, z[1] - r, z[0] + r, z[1] + r), fill=(62, 42, 31, 175))  # kaşın altındaki yumuşak ton
        for i in range(520):  # kaş kılları: içte dik, dışa doğru yatık
            a = rng.random() ** .92; x, y, w = brow(a); h = rng.uniform(-1, 1); an = np.radians(66 - 58 * min(1, a * 2.0) - 30 * max(0, a - .5) - h * 20); l = rng.uniform(.0040, .0068) * (1 - .35 * a); q0 = np.array([x, y + h * w, .16]); q = [q0 + np.array([np.cos(an), np.sin(an), 0]) * l * z for z in (-.35, .15, .65)]; d = rng.integers(0, 34); line(g, at(np.array(q) * [s, 1, 1]), 2, (38 + d, 26 + d, 19 + d, 170))
        e = E0 * [s, 1, 1]; an = np.linspace(0, 2 * np.pi, 120, endpoint=False); lo, hi = np.zeros(len(an)), np.full(len(an), .021)  # kapak kenarı: önden bakınca derinin başladığı yer
        for _ in range(9): r = (lo + hi) / 2; q = np.stack([e[0] + np.cos(an) * r * 1.05, e[1] + np.sin(an) * r, np.full(len(an), .22)], 1); loc, ri, _t = ray.intersects_location(q, np.tile([0, 0, -1.0], (len(q), 1)), multiple_hits=False); hit = np.zeros(len(an), bool); hit[ri] = loc[:, 2] > e[2] + RG * .25; hi = np.where(hit, r, hi); lo = np.where(hit, lo, r)
        r = hi + .0003; q = np.stack([e[0] + np.cos(an) * r * 1.05, e[1] + np.sin(an) * r, np.full(len(an), .22)], 1); loc, ri, _t = ray.intersects_location(q, np.tile([0, 0, -1.0], (len(q), 1)), multiple_hits=False); L = np.full((len(an), 3), np.nan); L[ri] = loc; ok = ~np.isnan(L[:, 0]); L, A = L[ok], an[ok]; z = at(L)
        for i in range(len(z)):
            j = (i + 1) % len(z); up = np.sin(A[i]) > -.12
            if np.linalg.norm(z[i] - z[j]) < 26 * K: line(g, [z[i], z[j]], 5 if up else 3, (40, 25, 20, 225 if up else 90))
    # saç: kısa kesim, yanlarda tene doğru incelir. Kaskın ve şapkanın altından görünen ense ve favori budur: önce dolu bir taban, üstüne tel tel açık ve koyu kıllar. (açı: 0 ön, pi arka; en alt yükseklik)
    ST = t[sk]; HS = C.Surface(v, ST); cr = np.cross(v[ST[:, 1]] - v[ST[:, 0]], v[ST[:, 2]] - v[ST[:, 0]]); ar = np.linalg.norm(cr, axis=1); cf = v[ST].mean(1); ar[(cf[:, 1] < 1.56) | ((np.abs(cf[:, 0]) > KULAK) & (cf[:, 1] < 1.705))] = 0; n_ = 90000; j = rng.choice(len(ST), n_, p=ar / ar.sum()); r1, r2 = np.sqrt(rng.random(n_)), rng.random(n_); K3 = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], 1); q = (v[ST[j]] * K3[:, :, None]).sum(1); px = (uv[ST[j]] * K3[:, :, None]).sum(1); px = np.stack([px[:, 0], 1 - px[:, 1]], 1) * SIZE * K
    nq = B.unit(cr[j]); nq *= np.sign((nq * nn[ST[j, 0]]).sum(1))[:, None]; A = np.abs(np.arctan2(q[:, 0], q[:, 2] - .028)); dy = q[:, 1] - np.interp(A, *SAC); yan = B.smooth(.55, 1.0, A)
    dolu = Image.new('L', big.size, 0); gd = ImageDraw.Draw(dolu); koyu = B.smooth(-.003, .005 + .009 * yan, dy) * 236; o = np.argsort(koyu); r = 3.4 * K
    for (x, y), a in zip(px[o], koyu[o]):
        if a > 2: gd.ellipse((x - r, y - r, x + r, y + r), fill=int(a))
    big.paste(Image.new('RGB', big.size, (47, 34, 26)), (0, 0), dolu.filter(ImageFilter.GaussianBlur(2.2 * K)))
    ok = rng.random(n_) < B.smooth(-.006, .016, dy) ** 1.2; q, nq, A = q[ok], nq[ok], A[ok]; w_ = rng.normal(0, .30, len(q)); d_ = np.stack([np.sin(w_), -np.cos(w_), 0 * w_], 1); d_ = B.unit(d_ - (d_ * nq).sum(1)[:, None] * nq); l_ = rng.uniform(.0035, .0075, len(q))[:, None]
    _, tr, ba, _ = HS.near(np.concatenate([q - d_ * l_ * .5, q + d_ * l_ * .5]), 8); uu = (uv[ST[tr]] * ba[:, :, None]).sum(1); px = np.stack([uu[:, 0], 1 - uu[:, 1]], 1) * SIZE * K; m_ = len(q)
    for i in range(m_):
        if np.linalg.norm(px[i] - px[m_ + i]) < 16 * K: d = int(rng.integers(0, 30)); g.line([tuple(px[i]), tuple(px[m_ + i])], fill=(26 + d // 3, 18 + d // 3, 13 + d // 3, 120) if i % 5 else (92 + d, 67 + d * 3 // 4, 47 + d // 2, 105), width=3)
    soft = soft.filter(ImageFilter.GaussianBlur(5)); big.paste(soft, (0, 0), soft)
    ov = ov.filter(ImageFilter.GaussianBlur(.9)); big.paste(ov, (0, 0), ov); out = doldur(big.resize((SIZE, SIZE), Image.LANCZOS), P); x, y, s = GOZ; q = 4; yy, xx = np.mgrid[0:s * q, 0:s * q]; X, Y = (xx + .5) / (s * q) * 2 - 1, (yy + .5) / (s * q) * 2 - 1; r = np.hypot(X, Y) * 1.25; a = np.arctan2(Y, X); ir, pu = .47, .17; sm = lambda a_, b_, v_: B.smooth(a_, b_, v_); white = np.stack([228 - 26 * sm(.7, 1.25, r), 220 - 52 * sm(.6, 1.25, r), 212 - 60 * sm(.6, 1.25, r)], -1); fib = .5 + .5 * np.sin(a * 46 + 3 * np.sin(a * 9)) * (.6 + .4 * np.sin(a * 17 + 1)); base = np.array([112, 78, 48.]); iris = base * (.62 + .5 * fib[..., None] * sm(pu, ir, r)[..., None] + .35 * np.exp(-((r - .25) / .07) ** 2)[..., None]); iris *= (1 - .62 * sm(ir - .09, ir, r))[..., None]; img = white + (iris - white) * (1 - sm(ir - .02, ir + .02, r))[..., None]; img *= sm(pu - .02, pu + .02, r)[..., None] * .97 + .03; out.paste(Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).resize((s, s), Image.LANCZOS), (x, y)); out.save('assets/models/ten.webp', quality=82, method=6); print('ten.webp', os.path.getsize('assets/models/ten.webp') // 1024, 'KB')
