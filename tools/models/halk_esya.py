"""Kasabalıların kaynakta olmayan giysi ve eşyaları: başlıklar, yemeni, şalvar, etek, yelek, önlük, sakal, bıyık, gözlük, çantalar, simit tablası, elde taşınanlar."""
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates, maximum_filter
from scipy.spatial import cKDTree
from halk import *

R = lambda seed: np.random.default_rng(seed)
_G = R(77).random((24, 24, 24))
def gurultu(p, f, s=0.): return map_coordinates(_G, (np.asarray(p) * f + s).T, order=1, mode='grid-wrap') * 2 - 1
rx = lambda a: np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
ry = lambda a: np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])
rz = lambda a: np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])


# ---- renk işlevleri: boya(p, n, uv, rgb) -> rgb
def duz(h): c = hexc(h); return lambda p, n, uv, rgb: np.tile(c, (len(p), 1))
def kirmizi(h): c = hexc(h); return lambda p, n, uv, rgb: np.where((rgb.max(1, keepdims=True) - rgb.min(1, keepdims=True)) > .10, c * (.35 + 1.1 * rgb.max(1, keepdims=True)), rgb)  # renkli dokuyu tek renge çevirir, beyaz parçalar kalır
def cicekli(V, T, zemin, renk, orta='#ffd25a', boy=.016, ara=.036, seed=1, yaprak=5, dal='#6f8a5a'):
    """Kumaşa serpilmiş küçük çiçekler."""
    g = R(seed); p = ornek(V, T, .01, seed); g.shuffle(p); keep = []; tree = None
    for q in p:  # aralıklı seçim
        if not keep or np.min(((np.array(keep) - q) ** 2).sum(1)) > ara ** 2: keep.append(q)
        if len(keep) > 900: break
    C = np.array(keep); tree = cKDTree(C); col = np.array([hexc(c) for c in renk])[g.integers(0, len(renk), len(C))]; ph = g.random(len(C)) * 7; sc = g.uniform(.75, 1.2, len(C)); z, o, dl = hexc(zemin), hexc(orta), hexc(dal)
    def f(p, n, uv, rgb):
        d, i = tree.query(p); e = p - C[i]; t = unit(np.cross(n, [.13, .97, .2])); b = np.cross(n, t); x, y = (e * t).sum(1), (e * b).sum(1); R0 = boy * sc[i]; r = np.hypot(x, y); a = np.arctan2(y, x) + ph[i]; pet = R0 * (.72 + .28 * np.cos(yaprak * a)); c = np.tile(z, (len(p), 1)); w = .0028
        for m, k in ((np.minimum(smooth(-w, w, R0 * 1.5 - r) * smooth(-w, w, r - R0 * .8), smooth(-w, w, R0 * .20 - np.abs(np.sin(a)) * r)), np.tile(dl, (len(p), 1))), (smooth(-w, w, pet - r), col[i]), (smooth(-w, w, R0 * .26 - r), np.tile(o, (len(p), 1)))): c = c * (1 - m[:, None]) + k * m[:, None]
        return c
    return f
def orgu(c, k=260, siddet=.16):
    """Örgü kumaş: yatay sıralar ve düşey ilmek."""
    c = hexc(c) if isinstance(c, str) else np.array(c, float); return lambda p, n, uv, rgb: np.clip(c * (1 - siddet * (.5 + .5 * np.sin(p[:, 1] * k)) * (.6 + .4 * np.sin(np.arctan2(p[:, 0], p[:, 2]) * 46)))[:, None], 0, 1)
def cizgi(renk, zemin, adim=.028, oran=.42, eksen=1): a, b = hexc(renk), hexc(zemin); return lambda p, n, uv, rgb: (lambda m: a * m + b * (1 - m))(smooth(-.0026, .0026, adim * oran / 2 - np.abs((p[:, eksen] / adim) % 1 - .5) * adim)[:, None]) * np.clip(rgb.mean(1, keepdims=True) * 1.05, .6, 1.05)
def lif(c, f=90, s=.25, yon=(1, .12, 1)):
    c = hexc(c) if isinstance(c, str) else np.array(c, float); return lambda p, n, uv, rgb: np.clip(c * (1 + s * gurultu(p * yon, f, 3) + s * .5 * gurultu(p * yon, f * 2.7, 9))[:, None], 0, 1)
def hasirdoku(p, n, uv, rgb): a = np.arctan2(p[:, 0], p[:, 2]); r = np.hypot(p[:, 0], p[:, 2]) + p[:, 1]; k = .80 + .20 * np.sin(r * 620) * np.cos(a * 60 + np.floor(r * 98) * 3.1); return np.clip(np.array([.93, .80, .56]) * k[:, None], 0, 1)


# ---- başlıklar
def _kubbe(k, dx=.010, dy=.0, dz=.010): return k['rx'] + dx, k['rz'] + dz, k['z'], k['y'] + dy
def kasket(b, renk=None):
    """Kasket: öne düşen yayvan tepe, kısa siperlik."""
    k = kafa(b); a, c, z, y = _kubbe(k, .009, .006, .010); h = k['top'] - y + .012; tilt = lambda s: s
    band = S.S(lambda p: np.maximum(np.maximum((np.hypot(p[:, 0] / a, (p[:, 2] - z) / c) - 1) * min(a, c), np.abs(p[:, 1] - y - .008 + (p[:, 2] - z) * .10) - .016), -(np.hypot(p[:, 0] / a, (p[:, 2] - z) / c) - .93) * min(a, c)), [-a, y - .04, z - c], [a, y + .05, z + c])
    q = np.array([0, y + h * .50, z + .012]); A, H, C = a + .021, h * .56, c + .026; crown = S.S(lambda p: (np.sqrt(((p - q) / [A, H, C] @ rx(-.13).T * [1, 1, 1]) ** 2 @ np.ones(3)) - 1) * H * .9, q - [A + .01, H + .03, C + .02], q + [A + .01, H + .03, C + .02])
    crown = S.cut(crown, S.box([0, y - .06, z], [.3, .062, .3]), k=.010); w = a * .80; brim = S.S(lambda p: np.maximum(np.maximum(np.hypot(p[:, 0] / w, (p[:, 2] - z - c * .55) / (c * .80)) * 1. - 1, 0) * .06 + np.abs(p[:, 1] - (y + .010 - np.maximum(p[:, 2] - z - c * .80, 0) * .42 - (p[:, 0] / w) ** 2 * .010)) - .0032, (z + c * .70) - p[:, 2]), [-w - .01, y - .06, z + c * .6], [w + .01, y + .04, z + c * 1.42])
    m = kati(S.union(crown, band, k=.012), .0032, 3); m2 = kati(brim, .0026, 1); f = lif('#ffffff' if renk is None else renk, 160, .16, (1, 1, 1)); btn = kati(S.ellipsoid(q + rx(.13) @ [0, H * .98, -.004], [.009, .005, .009]), .0025); o = dict(slot=EK if renk is None else 0, parlak=.05, boya=f); return [tek(m, kem(head=1), 'baslik', '#ffffff', **o), tek(m2, kem(head=1), 'baslik', '#ffffff', **o), tek(btn, kem(head=1), 'baslik', '#ffffff', **o)]
def kep(b, ters=False, renk=None):
    k = kafa(b); a, c, z, y = _kubbe(k, .008, -.004, .010); h = k['top'] - y + .016; q = np.array([0, y, z]); dome = S.S(lambda p: np.maximum((np.sqrt((((p - q) / [a, h, c]) ** 2).sum(1)) - 1) * a * .9 - .0016 * np.cos(np.arctan2(p[:, 0], p[:, 2] - z) * 6) ** 12, y - .006 - p[:, 1]), [-a - .01, y - .01, z - c - .01], [a + .01, y + h + .01, z + c + .01]); s = -1 if ters else 1; w = a * .82
    brim = S.S(lambda p: np.maximum(np.maximum(np.hypot(p[:, 0] / w, ((p[:, 2] - z) * s - c * .62) / (c * .92)) - 1, 0) * .06 + np.abs(p[:, 1] - (y + .004 - np.maximum((p[:, 2] - z) * s - c * .85, 0) * .16 - (p[:, 0] / w) ** 2 * .016)) - .0030, c * .80 - (p[:, 2] - z) * s), [-w - .01, y - .05, z - c * 1.7], [w + .01, y + .03, z + c * 1.7])
    col = duz('#ffffff' if renk is None else renk)
    def f(p, n, uv, rgb): r = col(p, n, uv, rgb) * (1 - .12 * (np.abs(np.sin(np.arctan2(p[:, 0], p[:, 2] - z) * 3)) < .05))[:, None]; return r
    m = kati(dome, .003, 3); m2 = kati(brim, .0026, 1); o = dict(slot=EK if renk is None else 0, parlak=.08, boya=f); return [tek(m, kem(head=1), 'baslik', '#ffffff', **o), tek(m2, kem(head=1), 'baslik', '#ffffff', **{**o, 'boya': col})]
def bere(b, renk=None):
    k = kafa(b); a, c, z, y = _kubbe(k, .011, -.010, .013); h = k['top'] - y + .034; q = np.array([0, y, z - .006]); dome = S.S(lambda p: np.maximum((np.sqrt((((p - q) / [a, h, c]) ** 2).sum(1)) - 1) * a * .9, y - .014 - p[:, 1]), [-a - .01, y - .02, z - c - .02], [a + .01, y + h + .01, z + c + .02])
    cuff = S.S(lambda p: np.maximum(np.abs(np.hypot(p[:, 0] / (a + .003), (p[:, 2] - q[2]) / (c + .003)) - 1) * a - .006, np.abs(p[:, 1] - y - .006 + (p[:, 2] - z) * .12) - .024) , [-a - .02, y - .05, z - c - .03], [a + .02, y + .05, z + c + .03])
    def f(p, n, uv, rgb): t = np.arctan2(p[:, 0], p[:, 2] - z); return np.ones((len(p), 3)) * (.98 - .22 * (np.sin(t * 44) > .1) * smooth(.03, .0, np.abs(n[:, 1]) - .75))[:, None]
    m = kati(S.union(dome, cuff, k=.004), .003, 2); return [tek(m, kem(head=1), 'baslik', '#ffffff', slot=EK, parlak=.03, boya=f)]
def takke(b):
    k = kafa(b); a, c, z, y = _kubbe(k, .007, .014, .007); h = k['top'] - y + .012; q = np.array([0, y, z - .010]); dome = S.S(lambda p: np.maximum(((np.abs(p - q) / [a, h, c]) ** 2.6 @ np.ones(3)) ** (1 / 2.6) * a * .9 - a * .9, y - p[:, 1]), [-a - .01, y - .01, z - c - .02], [a + .01, y + h + .01, z + c])
    def f(p, n, uv, rgb): t = np.arctan2(p[:, 0], p[:, 2] - q[2]); v = (p[:, 1] - y) / .012; r = np.ones((len(p), 3)) * [.95, .93, .87]; r[(v < 2.6) & (np.abs(np.sin(t * 18 + np.floor(v) * 1.57)) > .72)] = hexc('#2f7d74'); r[(np.abs(v - 2.8) < .18)] = hexc('#a03a2a'); return r
    return [tek(kati(dome, .003, 2), kem(head=1), 'baslik', '#ffffff', parlak=.05, boya=f)]
def hasir(b, genis=.085, serit=None, egim=.05):
    """Hasır şapka: geniş siperlik, kuşak."""
    k = kafa(b); a, c, z, y = _kubbe(k, .010, .012, .012); h = k['top'] - y + .022; W = genis; T = 48; ring = lambda s, g, yy, wav=0: np.array([[np.sin(t) * (a * s + g), yy + wav * np.cos(2 * t) + (np.cos(t)) * -egim * (a * s + g) * .5, z + np.cos(t) * (c * s + g)] for t in np.linspace(0, 2 * np.pi, T, endpoint=False)])
    L = [ring(1, W, y - .012, .010), ring(1, W * .55, y + .001, .006), ring(1, .006, y + .006), ring(.99, 0, y + .03), ring(.95, 0, y + h * .62), ring(.80, 0, y + h * .90), ring(.45, 0, y + h * .985), ring(.02, 0, y + h * .97)]; under = [ring(1, W, y - .0155, .010), ring(1, W * .55, y - .004, .006), ring(.97, 0, y + .001)]
    def loft(L): V = np.vstack(L); n = len(L); t = np.array([[i * T + j, i * T + (j + 1) % T, (i + 1) * T + j] for i in range(n - 1) for j in range(T)] + [[i * T + (j + 1) % T, (i + 1) * T + (j + 1) % T, (i + 1) * T + j] for i in range(n - 1) for j in range(T)]); return V, normals(V, t), t
    v, n, t = loft(L); vu, nu, tu = loft(under); tu = tu[:, ::-1]; o = dict(parlak=.06); sr = hexc(serit or '#1f4f8a')
    def ust(p, n, uv, rgb): r = hasirdoku(p, n, uv, rgb); d = np.hypot(p[:, 0] / a, (p[:, 2] - z) / c); m = (p[:, 1] > y + .008) & (p[:, 1] < y + .040) & (d < 1.06); r[m] = sr; return r
    return [tek((v, n, t), kem(head=1), 'baslik', '#e6cf9a', boya=ust, **o), tek((vu, -nu, tu), kem(head=1), 'baslik', '#d9c08a', boya=hasirdoku, **o)]


# ---- örtüler: gövde + giysi hacminden sarkan kumaş
def _hacim(b, giysi, kutu, h=.005): return Alan([govde(b)] + [(g.V, g.T) for g in giysi], kutu, h)
def yemeni(b, giysi, zemin='#f1e6cf', cicek=('#c8302a', '#d95f2c', '#1f6f8a'), seed=3, dug=True, omuz=.27, slot=EK, kenar_='#c8302a', desen=True):
    """Başörtüsü: yüzü saran, omza ve sırta üçgen dökülen kumaş."""
    k = kafa(b); e = k['goz']; nk = b.joint('neck01'); chin = b.joint('jaw', 'tail'); lo = np.array([-.24, nk[1] - .30, k['arka'] - .10]); hi = np.array([.24, k['top'] + .06, k['on'] + .07]); h = .005; A = _hacim(b, giysi, (lo, hi), h); P3 = A.pts(); x, y, z = P3[..., 0], P3[..., 1], P3[..., 2]; D = gaussian_filter(A.D, 1.6)
    bun = np.sqrt((x / .070) ** 2 + ((y - k['y'] - .012) / .070) ** 2 + ((z - k['arka'] - .012) / .058) ** 2) * .058 - .058; D = S.smin(D, bun, .05)
    cy = (chin[1] + nk[1]) / 2 - .01; nek = np.maximum(np.hypot(x / 1.02, z - nk[2] - .012) - (.074 + .30 * np.clip(cy + .02 - y, 0, .2)), np.abs(y - cy + .02) - .085); D = S.smin(D, nek, .045) - .0095
    t = np.arctan2(x, z - nk[2]); D = D - .0035 * np.sin(t * 9 + 14 * y) * smooth(k['y'], nk[1], y) - .0022 * gurultu(P3.reshape(-1, 3), 26).reshape(D.shape); v, n, tr = yuzey(D, A.lo, h, 0., 5)
    top, bot = k['y'] + .022, chin[1] - .004; yc, ay = (top + bot) / 2, (top - bot) / 2; oval = np.hypot(v[:, 0] / .066, (v[:, 1] - yc) / ay) - 1; face = np.where(v[:, 2] > nk[2] + .02, oval * .06, .06); back = nk[1] - omuz + np.abs(v[:, 0]) * 1.35; fr = nk[1] - .045 + np.abs(v[:, 0]) * .30; al = np.where(v[:, 2] < nk[2], back, fr); f = np.minimum(np.minimum(face, v[:, 1] - al), .19 - np.abs(v[:, 0])); V, Tn, N, fc = kirp(v, tr, f, n, face)
    ko = V.copy(); V, N, Tn = etek(V, N, Tn, .010)[:3]; w = np.zeros((len(V), 13)); m = smooth(nk[1] - .03, nk[1] + .055, V[:, 1]); w[:, 2], w[:, 1] = m, 1 - m; base = cicekli(ko, kirp(v, tr, f)[1], zemin, cicek, seed=seed, boy=.014, ara=.044) if desen else duz(zemin); kr = hexc(kenar_)
    def boya(p, nn, uv, rgb): c = base(p, nn, uv, rgb); ov = np.hypot(p[:, 0] / .066, (p[:, 1] - yc) / ay) - 1; bk = p[:, 1] - np.where(p[:, 2] < nk[2], nk[1] - omuz + np.abs(p[:, 0]) * 1.35, -9); oy = (p[:, 2] > nk[2] + .02); a = np.arctan2(p[:, 0], p[:, 1] - yc) * 15; m = (oy & (ov < .045 + .05 * (np.sin(a) > .1))) | (bk < .006 + .008 * (np.sin(p[:, 0] * 260) > 0)); c[m] = kr; return c
    out = [tek((V, unit(N), Tn), w, 'baslik', '#ffffff', slot=slot, parlak=.10, boya=boya)]
    if dug: q = np.array([0, chin[1] - .030, nk[2] + .100]); g = S.union(S.sphere(q, .015), *[S.S(lambda p, s=s: (np.sqrt((((p - q) @ rz(s * .42)[:, :] - [0, -.045, .004]) / [.021, .045, .007]) ** 2 @ np.ones(3)) - 1) * .007, q - [.07, .11, .03], q + [.07, .03, .03]) for s in (1, -1)], k=.008); out.append(tek(kati(g, .003, 2), kem(chest=1), 'dugum', '#ffffff', slot=slot, parlak=.1, boya=duz(zemin)))
    return out
def cevre(b, kaynak, y0, y1, bol=.10, kat=.012, pay=.010, n=96, m=60, fk=11, on=0., bas=.008, yasla=False):
    """Bel y0'dan y1'e inen etek: kalça çevresini sarar, aşağı doğru açılır, kıvrımlıdır -> (V, N, T, açı, t). yasla: açılmaz, altındaki giysinin üstüne yatar."""
    P3 = np.vstack([g.V[g.W[:, 3:7].sum(1) < .15] for g in kaynak]); zc = np.median(P3[np.abs(P3[:, 1] - y0) < .05][:, 2]); th = np.linspace(-np.pi, np.pi, n, endpoint=False); ys = np.linspace(y0, y1, m); E = np.zeros((m, n)); ang = np.arctan2(P3[:, 0], P3[:, 2] - zc); r = np.hypot(P3[:, 0], P3[:, 2] - zc)
    for i, y in enumerate(ys):
        q = np.abs(P3[:, 1] - y) < .022
        if not q.any(): E[i] = E[i - 1]; continue
        k = ((ang[q] + np.pi) / (2 * np.pi) * n).astype(int) % n; np.maximum.at(E[i], k, r[q]); z = E[i] == 0; E[i][z] = np.interp(np.where(z)[0], np.where(~z)[0], E[i][~z], period=n) if (~z).any() else 0
    if not yasla:
        for i in range(1, m): E[i] = np.maximum(E[i], E[i - 1] * (1 + bol * (ys[i - 1] - ys[i])))
    if yasla: E = maximum_filter(E, (3, 5), mode=('nearest', 'wrap'))
    E = gaussian_filter(E, (5 if yasla else 1.5, 3), mode=('nearest', 'wrap')); t = np.linspace(0, 1, m)[:, None]; g = R(5); A = kat * smooth(.02, 1, t); E = E + bas + (pay - bas) * smooth(0, .07, t) + A * (np.sin(th * fk + 1.3 * np.sin(th * 2) + t * 1.2) + .5 * np.sin(th * (fk * 2 - 3) + 2)) * .5 + bol * .15 * smooth(0, 1, t) * np.abs(np.sin(th)) ** 2
    V = np.stack([np.sin(th) * E, np.repeat(ys[:, None], n, 1), zc + np.cos(th) * E * (1 + on * t)], -1).reshape(-1, 3); i, j = np.meshgrid(np.arange(m - 1), np.arange(n), indexing='ij'); a, b_, c, d = i * n + j, i * n + (j + 1) % n, (i + 1) * n + j, (i + 1) * n + (j + 1) % n; T = np.concatenate([np.stack([a, c, b_], -1).reshape(-1, 3), np.stack([b_, c, d], -1).reshape(-1, 3)]); N = normals(V, T); return V, N, T, np.tile(th, m), np.repeat(t[:, 0], n)
def etekagirlik(b, V):
    """Etek ve önlük bacakları izler: kalçada gövdeye, aşağıda uyluğa, diz altında baldıra bağlanır; ortadaki şerit iki bacağın ortasında durur (köşe başına iki kemik)."""
    p = b.pivots(); hip, kn = p[7][1], p[8][1]; x, y = V[:, 0], V[:, 1]; w = np.zeros((len(V), 13)); r = np.arange(len(V)); a, s, yan = smooth(hip + .03, hip - .15, y), smooth(kn + .07, kn - .07, y), 1 - np.exp(-np.abs(x) * 38); sol = x > 0; u, d = np.where(sol, 7, 9), np.where(sol, 8, 10); ust = a < .999; orta = ~ust & (yan / 2 < np.abs(s - .5)); kn_ = ~ust & ~orta; q = np.where(s > .5, d, u)
    w[ust, 0] = 1 - (a * yan)[ust]; w[r[ust], u[ust]] = (a * yan)[ust]; w[r[orta], q[orta]] = .5 + yan[orta] / 2; w[r[orta], np.array([0] * 7 + [9, 10, 7, 8])[q[orta]]] = .5 - yan[orta] / 2; w[r[kn_], u[kn_]] = 1 - s[kn_]; w[r[kn_], d[kn_]] = s[kn_]; return w
def etekli(b, kaynak, y0, y1, boya=None, slot=ALT, grup='alt', renk='#ffffff', **k):
    """Beli kuşaklı etek; gömlek içine girer."""
    boya = boya or (lambda p, n, uv, rgb: rgb * (1 - .16 * smooth(y0 - .045, y0 - .012, p[:, 1]))[:, None])
    V, N, T, a, t = cevre(b, kaynak, y0, y1, **k); V, N, T = etek(V, N, T, .02)[:3]; return [tek((V, unit(N), T), etekagirlik(b, V), grup, renk, slot=slot, parlak=.08, boya=boya)]
def salvar(b, kaynak, zemin='#6b6b6b', cicek=('#ffffff', '#ffc9d6', '#ffe08a'), slot=ALT, seed=4, bol=1.):
    """Bol ağlı şalvar: iki bacak ve düşük ağ, belde ve bilekte büzgü."""
    p = b.pivots(); hip, kn, ft = p[7], p[8], p[11]; bel = p[1][1] - .01; W = max(np.abs(np.vstack([g.V for g in kaynak])[:, 0]).max(), .16) * bol; A = Alan([(g.V, g.T) for g in kaynak], ([-W - .16, hip[1] - .05, hip[2] - W - .10], [W + .16, bel + .10, hip[2] + W + .12]), .006, .008)
    def f(q):
        x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]; t = np.clip((hip[1] - y) / (hip[1] - ft[1]), -.3, 1.05); cx = np.interp(t, [-.3, 0, .5, 1], [.055, hip[0] * .92, kn[0] * 1.02, ft[0]]); cz = np.interp(t, [-.3, 0, .5, 1], [hip[2], hip[2], kn[2] - .004, ft[2] - .012]); r = np.interp(t, [-.3, -.1, .08, .3, .55, .80, .93, 1.05], [W * .52, W * .60, W * .66, W * .62, W * .56, W * .47, W * .34, W * .25]); a = np.arctan2(q[:, 0] - np.sign(q[:, 0]) * cx, z - cz)
        r = r + .006 * np.sin(a * 13 + 3 * np.sin(y * 9)) * (smooth(.75, .98, t) + smooth(.02, -.25, t) + .35) + .007 * gurultu(q, 9); d = np.hypot((x - cx) * .98, (z - cz) * .92) - r; c = np.maximum(np.sqrt((x / (W * .98)) ** 2 + ((y - hip[1] - .015) / .20) ** 2 + ((z - hip[2]) / (W * .80)) ** 2) - 1, 0) * .1 + np.minimum(np.sqrt((x / (W * .98)) ** 2 + ((y - hip[1] - .015) / .20) ** 2 + ((z - hip[2]) / (W * .80)) ** 2) - 1, 0) * .1; ag = np.maximum(np.hypot(x / .9, (z - hip[2]) / .9) - W * .55, np.abs(y - hip[1] + .13) - .15); d = S.smin(S.smin(d, c, .06), ag, .09); m = smooth(bel - .17, bel - .05, y); d = d * (1 - m) + (A(q) - .007) * m; return np.maximum(d, np.maximum(y - bel, ft[1] + .012 - y))
    v, n, t = kati(S.S(f, [-W - .14, ft[1] - .02, hip[2] - W - .06], [W + .14, bel + .02, hip[2] + W + .08]), .006, 5); w = np.zeros((len(v), 13)); y = v[:, 1]; s = v[:, 0] > 0; leg = smooth(hip[1] + .05, hip[1] - .22, y) * np.clip(np.abs(v[:, 0]) * 12, .0, 1); leg = np.maximum(leg * .96, 0); sh = smooth(kn[1] + .07, kn[1] - .07, y); i, j = np.where(s, 7, 9), np.where(s, 8, 10); r = np.arange(len(v)); w[:, 0] = 1 - leg; w[r, i] += leg * (1 - sh); w[r, j] += leg * sh
    return [tek((v, n, t), w, 'alt', '#ffffff', slot=slot, parlak=.10, boya=cicekli(v, t, zemin, cicek, seed=seed, boy=.019, ara=.052, dal='#8a8a8a'))]


# ---- gömlek üstüne giyilenler
class _govdesi:
    """Giysinin kolsuz bölümü (disla için)."""
    def __init__(s, g): s.V, s.N, s.W, s.T = g.V, g.N, g.W, g.T[g.W[g.T][:, :, 3:7].sum(2).max(1) < .45]
def yelek(b, g, boya=None, v=.20, kalin=.007, alt=None, on=True, slot=EK, kol=.34, renk='#ffffff', acik=0., yaka=.024):
    """Yelek: gömleğin gövde kısmından kaldırılmış kumaş; V yaka, kol oyukları, ön kapanışta düğmeli pat. acik: önde açıklığın yarı eni."""
    p = b.pivots(); nk = b.joint('neck01'); V, T, W = g.V, g.key[g.T], g.W; first = np.unique(g.key, return_index=True)[1]; V, N, W = V[first], g.N[first], W[first]; arm = W[:, 3:7].sum(1); gv = _govdesi(g); X = yumusat(V, T, 6); N = normals(X, T); X = disla(X + N * kalin, N, [gv], kalin); X = yumusat(X, T, 2); X = disla(X, N, [gv], kalin * .8); sx, sy = p[3][0], p[3][1]; yan = sx - .006 + .6 * np.clip(sy - .105 - X[:, 1], 0, .2) - np.abs(X[:, 0]); yv = nk[1] - v; ys = nk[1] - .012; hem = p[1][1] - .075 if alt is None else alt; on_ = X[:, 2] > nk[2] - .005
    f1 = np.where(on_ & (X[:, 1] > yv - .1), np.abs(X[:, 0]) - np.maximum(acik, (X[:, 1] - yv) * .36), np.where(X[:, 1] > ys - .05, ys + .006 - X[:, 1] + 0 * X[:, 0], .05)); f = np.minimum(np.minimum(f1, np.minimum(yay(kol - arm, T, 14) * .1, yan)), X[:, 1] - hem)
    if acik: f = np.where(on_, np.minimum(f, np.abs(X[:, 0]) - acik), f)
    q = V - nk; r, ac_, th = np.hypot(q[:, 0], q[:, 2]), np.arctan2(q[:, 0], q[:, 2]), np.radians(np.arange(25, 336, 5)); i = [np.where((r < .11) & (arm < .3) & (np.cos(ac_ - t) > .94), q[:, 1], -9).argmax() for t in th]
    f = np.minimum(f, cKDTree(nk + np.stack([np.sin(th) * r[i], q[i, 1], np.cos(th) * r[i]], 1)).query(X)[0] - yaka)  # gömleğin yakası üstte düzgün bir şerit olarak görünür
    V2, T2, N2, W2 = kirp(X, T, f, N, W); no = parcala(T2); u, i = np.unique(T2[no == np.bincount(no).argmax()], return_inverse=True); T2, V2, N2, W2 = i.reshape(-1, 3), V2[u], N2[u], W2[u]  # gömlek yakasının ucundan kopan kumaş adası atılır
    V2, N2, T2, W2 = etek(V2, unit(N2), T2, kalin + .004, W2); out = [tek((V2, unit(N2), T2), W2, 'yelek', renk, slot=slot, parlak=.06, boya=boya)]
    if not acik:  # ön kapanış: iki yarının birleştiği yeri örten düğmeli pat
        ys = np.linspace(yv + .012, hem - .03, 28); o = np.array([[x, y, 1.] for y in ys for x in (-.022, -.011, .001, .011, .022)]); i = P.isik(V2, T2).intersects_first(o, np.tile([0., 0, -1], (len(o), 1))); a, e, c = V2[T2[i]].transpose(1, 0, 2); m = np.cross(e - a, c - a); z = np.where(i < 0, -9, a[:, 2] + (((a - o) * m)[:, :2].sum(1)) / np.where(np.abs(m[:, 2]) < 1e-9, 1e-9, m[:, 2])).reshape(28, 5).max(1); y = ys[z > -9]; z = gaussian_filter(maximum_filter(z[z > -9], 3), 1.2, mode='nearest'); ys = np.linspace(y[0], y[-1] + .003, 8)
        q = np.stack([0 * ys, ys, np.interp(-ys, -y, z) + .004], 1); d = np.gradient(q, axis=0); n = unit(np.stack([d[:, 0], d[:, 2], -d[:, 1]], 1)); ip = np.linspace(ys[0] - .02, ys[-1] + .03, 5)
        def pat(p, nn, uv, rgb): c = boya(p, nn, uv, rgb) if boya else rgb; return c * np.where(np.hypot(p[:, 0], np.abs(p[:, 1:2] - ip).min(1)) < .0065, .45, .93)[:, None]
        m = _serit(q, n, .013); out.append(tek(m, W[cKDTree(X).query(m[0])[1]], 'ince', renk, slot=slot, parlak=.06, boya=pat))
    return out
def tekkat(g, alt, ara=.05, kalin=.02):
    """Devrik yakanın gövdeye (g'ye ya da alttaki gömleğe) bakan iç yüzünü atar: kumaşın iki yüzü de çizilir; ince çift kat sadeleşince birbirinin içinden çıkıyordu."""
    A = g.V[g.T]; n = unit(np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0])); c = A.mean(1)
    def bak(d, V, T): B = V[T]; m = unit(np.cross(B[:, 1] - B[:, 0], B[:, 2] - B[:, 0])); o = c + d * 5e-4; i = P.isik(V, T).intersects_first(o, d); j = np.maximum(i, 0); k = (d * m[j]).sum(1); return np.where(i < 0, 9., ((B[j, 0] - o) * m[j]).sum(1) / np.where(np.abs(k) < 1e-6, 1e-6, k)), k
    (a, ka), (e, ke), (b, kb) = bak(n, g.V, g.T), bak(n, alt.V, alt.T), bak(-n, g.V, g.T); g.T = g.T[~(((a < ara) & (ka < -.2) | (e < ara) & (ke < -.2)) & (b < kalin) & (kb > .4) & (g.W[g.T][:, :, 3:7].sum(2).max(1) < .02))]
def onluk(b, kaynak, y0, y1, renk='#b3261e', ac_=52, slot=0):
    """Bel önlüğü: önü saran düz kumaş; yan kenarları pantolona yaslanır ve onunla oynar. Oyundaki ağ seyrek ama düzgün bir ızgaradır: adımda ortası bir bacaktan öbürüne yırtılmadan geçer."""
    m, n = 60, 96; V, _, _, a, t = cevre(b, kaynak, y0, y1, bol=.05, kat=.006, pay=.022, fk=7, bas=.013, on=.16); k = smooth(.45, 1, np.abs(a) / (np.radians(ac_) * (1 - .06 * t)))[:, None]; V = (V * (1 - k) + cevre(b, kaynak, y0, y1, bol=0, kat=0, pay=.012, bas=.011, yasla=True)[0] * k).reshape(m, n, 3); alt = [(cKDTree(g.V[on][:, :2]), g.W[on][:, 7:].sum(1), g.V[on][:, 1].min()) for g in kaynak for on in [g.N[:, 2] > .2]]; c = hexc(renk)
    def parca_(u, s, **o):  # u: yandan yana -1..1, s: belden uca 0..1
        U, D = np.meshgrid(u, s); q = [D * (m - 1), (U * np.radians(ac_) * (1 - .06 * D) / np.pi + 1) / 2 * n]; X = np.stack([map_coordinates(V[:, :, i], q, order=1, mode='nearest') for i in range(3)], -1).reshape(-1, 3); w = len(u); i = (np.arange(len(s) - 1)[:, None] * w + np.arange(w - 1)).reshape(-1); T = np.vstack([np.stack([i, i + w, i + 1], 1), np.stack([i + 1, i + w, i + w + 1], 1)]); X, N, T = etek(X, normals(X, T), T, .004)[:3]
        x, r = X[:, 0], np.arange(len(X)); l = np.max([np.where(X[:, 1] > uc, pay[agac.query(np.stack([np.where(x < 0, -1, 1) * np.maximum(np.abs(x), .06), X[:, 1]], 1), 6)[1]].mean(1), 0) for agac, pay, uc in alt], 0); yan = smooth(0, .065, np.abs(x)); W = np.zeros((len(X), 13)); u, d = np.where(x > 0, 7, 9), np.where(x > 0, 9, 7); ust = l < .98; W[r, u] = np.where(ust, l * yan, .5 + yan / 2); W[:, 0] = np.where(ust, 1 - l * yan, 0); W[r[~ust], d[~ust]] = .5 - yan[~ust] / 2
        return tek((X, unit(N), T), W, 'onluk', renk, slot=slot, parlak=.08, boya=boya, **o)
    def boya(p, n, uv, rgb): q = np.abs(np.stack([p[:, 0], p[:, 1] - y0 + .15], 1)) - [.085, .053]; e = np.exp(-((np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0)) / .0055) ** 2); return c * (1 - np.maximum(.42 * e, .28 * smooth(y0 - .026, y0 - .018, p[:, 1])))[:, None]  # cep dikişi ve bel kuşağı
    return [parca_(np.linspace(-1, 1, 41), np.linspace(0, 1, 45), yalniz='pis', ao=.2), parca_([-1, -.62, -.3, -.145, 0, .145, .3, .62, 1], [0, .07, .3, .53, .77, 1], yalniz='ag')]


# ---- yüz
def _yuz(b, f, kalin, tit=0.):
    """Yüz teninden f >= 0 bölgesi, dışa kalin(p) kadar kabarmış."""
    k = I.K(); V, uv, T, W, vi = b.ten(); _, key = np.unique(vi, return_inverse=True); key = key.reshape(-1); X = np.zeros((key.max() + 1, 3)); X[key] = V; T = key[T]; N = normals(X, T); m = W[np.unique(key, return_index=True)[1], 2] > .5; T = T[m[T].all(1)]; g = f(X); V2, T2, N2 = kirp(X, T, g, N); h = kalin(V2); V3 = V2 + unit(N2) * h[:, None]
    if tit: V3 = V3 + unit(N2) * (gurultu(V3, 60) * tit)[:, None]
    return (V3, normals(V3, T2), T2)
def _sakalalan(b, biyikli=True, ince=0.):
    """Sakal bölgesi: f(p) > 0 (m). Şakaktan çeneye iner, kulağı ve dudağı açıkta bırakır."""
    ln, lp, jaw, hd = b.joint('oris05'), b.joint('oris01'), b.joint('jaw', 'tail'), b.joint('head'); mid = (ln[1] + lp[1]) / 2
    def f(p):
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; ust = np.where(x < .024, mid + (.0145 if biyikli else -.012), mid + .003 + (np.clip(x - .024, 0, 1) / .044) ** 1.6 * .050) - ince; d = np.minimum(ust - y, y - (jaw[1] - .016 - .25 * np.clip(z - hd[2] - .05, 0, .1))); kul = z - hd[2] - .004 - .022 * smooth(mid - .012, mid + .022, y); d = np.minimum(d, kul); ag = np.hypot(x / .0275, (y - mid + .0015) / .0105) - 1; return np.minimum(d, ag * .012)
    return f, mid, jaw, hd
def sakalboya(b, renk, guc=.92, biyikli=True, ince=0.):
    """Yüz dokusuna boyanan sakal: kenarı kıl kıl erir. guc < 0.8: kirli sakal."""
    f = _sakalalan(b, biyikli, ince)[0]; c = hexc(renk)
    def boya(p, n, uv, rgb): d = f(p) + .0035 * gurultu(p * [1, .45, 1], 420) + .002 * gurultu(p, 190); k = guc * smooth(-.001, .009, d) * (.86 + .14 * gurultu(p * [1, .3, 1], 520)); return rgb * (1 - k[:, None]) + c * k[:, None]
    return boya
def sakal(b, uzun=.010, boy=.0, slot=SAC, renk=None, biyikli=True):
    """Sakal: çene ve yanaktan kabaran kıl; boy: çenede aşağı uzama. Altına aynı renkte sakalboya sürülür."""
    f, mid, jaw, hd = _sakalalan(b, biyikli)
    def kal(p): return uzun * smooth(.0, .016, f(p)) + .0008
    v, n, t = _yuz(b, lambda p: np.minimum(f(p) - .002, np.maximum(np.abs(p[:, 0]) - .027, mid - p[:, 1])), kal, uzun * .22)  # bıyık yalnız boyadır: tenden 1 mm bile kabarmayan şerit, sadeleşen yanaktan kıymık çıkarırdı
    if boy: q = smooth(mid - .012, jaw[1] - .02, v[:, 1]) * smooth(hd[2] + .03, hd[2] + .085, v[:, 2]) * smooth(.055, .0, np.abs(v[:, 0])); v = v + np.stack([-v[:, 0] * q * .25, -boy * q, boy * .10 * q], 1); n = normals(v, t)
    return [tek((v, n, t), kem(head=1), 'sakal', '#ffffff' if renk is None else renk, slot=slot if renk is None else 0, parlak=.12, boya=lif('#f4f4f4' if renk is None else renk, 150, .30, (1.6, .25, 1.6)))]
def biyik(b, en=.034, kalin=.0080, sark=.35, slot=SAC, renk=None):
    ln = b.joint('oris05'); y0 = ln[1] + .0065; k = I.K(); V = b.world(b.V[b.used], b.W[b.used]); q = V[(np.abs(V[:, 0]) < .006) & (np.abs(V[:, 1] - y0) < .004) & (V[:, 2] > b.joint('head')[2])]; z0 = q[:, 2].max()
    def f(p): x = np.abs(p[:, 0]); s = np.clip(x / en, 0, 1); cy = y0 + .001 - sark * .016 * s ** 1.8; cz = z0 - .0005 - s ** 2 * .0145; r = kalin * (1.02 - .72 * s ** 1.6) * (.86 + .14 * smooth(0, .006, x)); return np.maximum(np.hypot((p[:, 1] - cy) * .92, p[:, 2] - cz) - r, x - en)
    m = kati(S.S(f, [-en - .004, y0 - .03, z0 - .03], [en + .004, y0 + .014, z0 + .012]), .0016, 2); return [tek(m, kem(head=1), 'biyik', '#ffffff' if renk is None else renk, slot=slot if renk is None else 0, parlak=.15, boya=lif('#ededed' if renk is None else renk, 260, .30, (1.3, .7, 1.)))]
def gozluk(b, cam='#1b2430', cerceve='#17181b', seffaf=False, yuvarlak=.0):
    """Gözlük: iki cam, köprü, saplar (doğrudan sade ağ)."""
    e = b.joint('eye.L'); k = kafa(b); V = b.world(b.V[b.used], b.W[b.used]); z = V[(np.abs(V[:, 0]) < .008) & (np.abs(V[:, 1] - e[1] + .004) < .008)][:, 2].max() + .004; out = []; n = 14; a = np.linspace(0, 2 * np.pi, n, endpoint=False); pw = 2. if yuvarlak else 3.2; sx, sy = .0245, .0185 + .003 * bool(yuvarlak); ear = np.array([k['rx'] * .93, e[1] + .004, b.joint('head')[2] - .012]); g = 'gozluk'; y = 'yakin' if seffaf else ''  # tel çerçeve uzakta kara maskeye dönerdi
    for s in (1, -1):
        c = np.array([s * .0325, e[1] - .003, z]); u = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** (2 / pw) * sx; w = np.sign(np.sin(a)) * np.abs(np.sin(a)) ** (2 / pw) * sy; P1 = c + np.stack([u, w, -np.abs(c[0] + u) ** 2 * 3.2 + abs(c[0]) ** 2 * 1.0], 1); C = P1.mean(0) + [0, 0, .003]
        v = np.vstack([C, P1]); t = np.array([[0, i + 1, (i + 1) % n + 1] for i in range(n)]); seffaf or out.append(tek((v, normals(v, t), t), kem(head=1), g, cam, parlak=.92 if not seffaf else .5, ao=.3)); O = P1 + (P1 - C) * [.14, .16, 0] + [0, 0, -.001]; B = P1 + (P1 - C) * [.05, .06, 0] + [0, 0, .0022]; v = np.vstack([P1, B, O]); t = np.array([q for i in range(n) for r in range(2) for q in ([r * n + i, (r + 1) * n + i, (r + 1) * n + (i + 1) % n], [r * n + i, (r + 1) * n + (i + 1) % n, r * n + (i + 1) % n])]); t = t if normals(v, t)[n:2 * n, 2].mean() > 0 else t[:, ::-1]; out.append(tek((v, normals(v, t), t), kem(head=1), g, cerceve, parlak=.6, ao=.3, yalniz=y))
        A0 = np.array([s * .0585, e[1] + .004, z - .0125]); B0 = ear * [s, 1, 1]; out.append(tek(M.rod(A0, B0, .0017, seg=4), kem(head=1), g, cerceve, parlak=.5, ao=.3, yalniz=y))
    out.append(tek(M.rod([-.010, e[1] + .002, z - .0002], [.010, e[1] + .002, z - .0002], .0019, seg=4), kem(head=1), g, cerceve, parlak=.5, ao=.3, yalniz=y)); return out


# ---- taşınanlar
def _kutu(c, h, r, R_=None): return S.box(c, h, R_, r)
def el(b, s=0): e = '.LR'[s + 1]; return b.joint('finger3-1.' + e) * .5 + b.joint('finger3-2.' + e) * .5
def sirtcanta(b, g, renk='#c8502b', renk2='#2c3036'):
    p = b.pivots(); y = (p[1][1] + p[3][1]) / 2 + .03; V = g.V; z = V[(np.abs(V[:, 0]) < .10) & (np.abs(V[:, 1] - y) < .10)][:, 2].min() - .075; c = np.array([0, y, z]); body = S.union(_kutu(c, [.135, .20, .070], .045), _kutu(c + [0, -.06, -.070], [.10, .09, .030], .022), k=.018); lid = _kutu(c + [0, .170, -.016], [.130, .036, .078], .03); m, m2 = kati(body, .005, 2), kati(lid, .005, 2)
    f = lambda q, n, uv, rgb: np.where((np.abs(np.abs(q[:, 0]) - .055) < .010)[:, None] & (q[:, 2] < z)[:, None], hexc(renk2), hexc(renk)); out = [tek(m, kem(chest=1), 'canta', renk, boya=f, parlak=.15), tek(m2, kem(chest=1), 'canta', renk2, parlak=.15)]; return out + _aski(b, g, [.085, .085], y + .17, y - .13, z + .06, renk2)
def _aski(b, g, xs, yt, yb, zb, renk, en=.021):
    """Omuz askıları: çantanın üstünden omzu aşıp göğsün önünden koltuk altına, oradan çantanın dibine; gövde kumaşının üstüne ışınla yatar."""
    out = []; T = g.T[g.W[g.T][:, :, 3:7].sum(2).max(1) < .6]; X = P.isik(g.V, T); fn = unit(np.cross(g.V[T[:, 1]] - g.V[T[:, 0]], g.V[T[:, 2]] - g.V[T[:, 0]])); zc = b.pivots()[1][2]
    def degen(o, d):
        o, d = np.asarray(o, float), unit(np.asarray(d, float)); f = X.intersects_first(o, d); z = f >= 0; q = f[z]; r = ((g.V[T[q, 0]] - o[z]) * fn[q]).sum(1) / (d[z] * fn[q]).sum(1); return o[z] + d[z] * r[:, None], fn[q]
    for s in (1, -1):
        L = []; a = np.linspace(0, 1, 9)[:, None]; L.append(degen(np.array([[s * xs[0], yt + .5, zb + .045]]) * (1 - a) + np.array([[s * (xs[0] + .030), yt + .5, zc + .035]]) * a, np.tile([0, -1., 0], (9, 1))))  # omuz üstü
        ym = (yt + yb) / 2 + .02; yo = L[0][0][-1, 1]; a = np.linspace(.12, 1, 12)[:, None]; q = np.radians(np.interp(a[:, 0], [0, .55, 1], [48, 44, 66])); y = yo + (ym - yo) * a[:, 0]; r = np.stack([s * np.sin(q), 0 * q, np.cos(q)], 1); L.append(degen(np.array([0, 0, zc]) + r * .6 + np.stack([0 * y, y, 0 * y], 1), -r))  # göğüs
        a = np.linspace(0, 1, 12); q = np.radians(66 + 84 * a); y = ym + (yb - ym) * smooth(0, 1, a); r = np.stack([s * np.sin(q), 0 * q, np.cos(q)], 1); L.append(degen(np.array([0, 0, zc]) + r * .6 + np.stack([0 * y, y, 0 * y], 1), -r)); L[-1] = (L[-1][0][1:], L[-1][1][1:])  # koltuk altı
        q = np.vstack([p + n * .006 for p, n in L]); N = np.vstack([n for _, n in L]); q = np.vstack([[s * xs[0], yt, zb], q, [s * xs[1], yb, zb]]); N = np.vstack([N[:1], N, N[-1:]]); N = unit(gaussian_filter(N, (1.5, 0), mode='nearest')); q[1:-1] = gaussian_filter(q, (1.2, 0), mode='nearest')[1:-1] + N[1:-1] * np.linspace(.005, .012, len(q) - 2)[:, None]; u = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]); w = np.linspace(0, u[-1], 22); q = np.stack([np.interp(w, u, c) for c in q.T], 1); N = unit(np.stack([np.interp(w, u, c) for c in N.T], 1)); v, n, t = _serit(q, N, en); o = v + n * .06; i = X.intersects_first(o, -n); m = fn[np.maximum(i, 0)]; h = np.where(i < 0, 9, ((g.V[T[np.maximum(i, 0), 0]] - o) * m).sum(1) / np.minimum(-(n * m).sum(1), -1e-3))
        k = np.clip(.070 - h, 0, .02).reshape(2, -1); v = v + n * np.maximum(k, gaussian_filter(k, (0, 1))).reshape(-1, 1); out.append(tek((v, n, t), kem(chest=1), 'canta', renk, parlak=.12))  # şeridin iki kenarı da kumaşın üstünde: boyuna doğru yükselen omuz iç kenarı örtmesin
    return out
def kamera(b, g):
    p = b.pivots(); y = p[1][1] + .10; V = g.V; z = V[(np.abs(V[:, 0]) < .07) & (np.abs(V[:, 1] - y) < .05)][:, 2].max(); c = np.array([0, y, z + .028]); m = kati(S.union(_kutu(c, [.058, .036, .021], .008), _kutu(c + [0, .040, .002], [.022, .012, .015], .006), k=.006), .0035, 1); L = M.rod(c + [0, -.003, .015], c + [0, -.006, .070], .027, .030, seg=12); cap = M.rod(c + [0, -.006, .0695], c + [0, -.006, .0705], .024, seg=12); out = [tek(m, kem(chest=1), 'kamera', '#1b1c1f', parlak=.4), tek(L, kem(chest=1), 'kamera', '#26282c', parlak=.5), tek(cap, kem(chest=1), 'kamera', '#5b7890', parlak=.95)]; nk = b.joint('neck01'); tr = cKDTree(V)
    for s in (1, -1): q = np.linspace(0, 1, 10)[:, None]; P1 = c + [s * .055, .02, -.012]; P2 = np.array([s * .072, nk[1] - .012, nk[2] - .01]); L = P1 * (1 - q) + P2 * q; d, i = tr.query(L); L = np.where(((L - V[i]) * g.N[i]).sum(1, keepdims=True) < .006, V[i] + g.N[i] * .007, L); out.append(tek(_serit(L, g.N[i], .009), kem(chest=1), 'kamera', '#a02620', parlak=.1))
    return out
def _serit(q, N, en, kal=.002): tg = unit(np.gradient(q, axis=0)); sd = unit(np.cross(tg, N)) * en; v = np.vstack([q - sd, q + sd]); k = len(q); t = np.array([a for i in range(k - 1) for a in ([i, i + 1, k + i], [i + 1, k + i + 1, k + i])]); n = np.vstack([N, N]); t = t if (np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]) * n[t[:, 0]]).sum() > 0 else t[:, ::-1]; return v, n, t
def kulaklik(b, renk='#22252a'):
    nk = b.joint('neck01'); a = np.linspace(.62, 2 * np.pi - .62, 18); P1 = np.stack([np.sin(a) * .078, nk[1] - .006 - np.cos(a) * .022, nk[2] + np.cos(a) * .074], 1); out = [tek(M.sweep(P1, .0075, 6), kem(chest=1), 'kulaklik', renk, parlak=.4)]
    for s in (1, -1): q = P1[0 if s > 0 else -1]; d = unit(np.array([s * .5, .1, .8])); out.append(tek(M.rod(q - d * .012, q + d * .020, .033, .030, seg=12), kem(chest=1), 'kulaklik', renk, parlak=.45, boya=lambda p, n, uv, rgb, q=q, d=d: np.where((((p - q) @ d) > .017)[:, None], hexc('#c8502b'), hexc(renk))))
    return out
def tabla(b):
    """Simitçi: baş yastığı, geniş tabla, halka halka simit kuleleri."""
    k = kafa(b); y = k['top'] + .028; z = k['z']; h = kem(head=1); o = np.array([0, y, z]); pad = M.lathe([(.055, -.030), (.088, -.018), (.090, .0), (.055, .010)], o, [0, 1, 0], 14); tr = M.lathe([(0, .008), (.300, .008), (.345, .012), (.352, .040), (.344, .041), (.335, .018), (.0, .018)], o, [0, 1, 0], 26); out = [tek(pad, h, 'tabla', '#e9e2d0', boya=cizgi('#c8302a', '#efe8d6', .02), parlak=.05), tek(tr, h, 'tabla', '#8a5a33', boya=lif('#93613a', 60, .22, (3, 1, .3)), parlak=.2)]; g = R(4)
    def simit(p, n, uv, rgb): a = np.clip(gurultu(p, 120), -1, 1); c = np.array([.76, .45, .19]) * (1 + .18 * a)[:, None]; s = gurultu(p, 330, 5) > .42; c[s] = [.96, .86, .64]; return np.clip(c, 0, 1)
    for i in range(7):
        a = i / 6 * 2 * np.pi; r = .205 if i < 6 else 0.; n = [3, 2, 4, 3, 2, 4, 5][i]; prof = []
        for j in range(n): prof += [(.088, j * .034 + .002), (.100, j * .034 + .017)]
        prof += [(.086, n * .034), (.058, n * .034 + .003), (.036, n * .034 - .014), (.0, n * .034 - .03)]; c = o + [np.sin(a) * r + g.uniform(-.01, .01), .018, np.cos(a) * r + g.uniform(-.01, .01)]; out.append(tek(M.lathe(prof, c, unit(np.array([g.uniform(-.05, .05), 1, g.uniform(-.05, .05)])), 9, crease=70), h, 'simit', '#c77a35', boya=simit, parlak=.25))
    return out
def file_(b, s=0):
    """Pazar çantası: hasır örgülü çizgili çanta, ağzından taşan pırasa, maydanoz ve ekmek."""
    c = el(b, s); q = c + [0, -.315, .0]; w = kem(foreR=1) if s else kem(foreL=1); H = np.array([.062, .125, .155]); o = 'elde'
    def g(p): t = np.clip((p[:, 1] - q[1]) / H[1], -1, 1); return np.maximum((np.sqrt(np.maximum(np.abs(p[:, 0] - q[0]) - H[0] * (.55 - .18 * t) , 0) ** 2 + np.maximum(np.abs(p[:, 2] - q[2]) - H[2] * (.74 + .06 * t), 0) ** 2) - .034 + .004 * gurultu(p, 14)), np.abs(p[:, 1] - q[1]) - H[1])
    k = hexc('#d9552c'), hexc('#f3e6c8'), hexc('#2b7d78')
    def f(p, n, uv, rgb): v = (p[:, 1] - q[1] + H[1]) / (2 * H[1]); i = np.array([0, 0, 1, 2, 1, 0, 0, 1, 2, 2, 1, 0, 0])[np.clip((v * 13).astype(int), 0, 12)]; r = np.array(k)[i] * (.90 + .10 * np.sign(np.sin(p[:, 1] * 420) * np.sin((p[:, 0] + p[:, 2]) * 420)))[:, None]; r[(n[:, 1] > .8)] = [.16, .13, .11]; return r
    out = [tek(kati(S.S(g, q - H - .05, q + H + .05), .005, 2), w, o, '#d9552c', boya=f, parlak=.2)]; y = q[1] + H[1] - .02
    for i, (z, dx, dz, r, L, r1, col, uc) in enumerate([(.060, .01, .05, .016, .15, .020, '#eef0dd', '#3f7d3a'), (.030, -.02, .03, .015, .17, .022, '#eef0dd', '#4a8a3c'), (-.055, .015, -.05, .030, .13, .026, '#c98a45', '#d9a05a'), (-.005, 0, -.01, .030, .075, .050, '#4f8f3a', '#5fa346')]):
        A0 = np.array([q[0], y, q[2] + z]); B0 = A0 + [dx, L, dz]; ka, kb = hexc(col), hexc(uc); m = M.lathe([(0, 0), (r, .002), (r * 1.02, L * .5), (r1, L * .9), (r1 * .5, L), (0, L * 1.02)], A0, B0 - A0, 7, crease=80); out.append(tek(m, w, o, col, parlak=.15, boya=lambda p, n, uv, rgb, y=y, L=L, ka=ka, kb=kb: (lambda t: (ka * (1 - t) + kb * t) * (1 + .22 * gurultu(p * [1, .2, 1], 90))[:, None])(smooth(.35, .8, (p[:, 1] - y) / L)[:, None])))
    for d in (1, -1): han = np.array([q + [d * .028, H[1] - .01, -.075], c + [d * .018, -.10, -.045], c + [d * .006, -.012, 0], c + [d * .018, -.10, .045], q + [d * .028, H[1] - .01, .075]]); out.append(tek(M.sweep(S.curve(han, 7), .0060, 3), w, 'ince', '#2b7d78'))
    return out
def baston(b, s=1):
    c = el(b, s); w = kem(foreR=1) if s else kem(foreL=1); x = c[0] * 1.02; y = c[1] + .004; P1 = np.array([[x, .03, c[2] + .10], [x, y * .5, c[2] + .055], [x, y - .03, c[2] + .014], [x, y + .012, c[2] - .004], [x, y + .014, c[2] - .045], [x, y - .012, c[2] - .072]]); return [tek(M.sweep(S.curve(P1, 14), .0115, 6), w, 'elde', '#6d4526', boya=lif('#7a4d2b', 40, .25, (1, .2, 1)), parlak=.45)]
def kova(b, s=0):
    c = el(b, s); w = kem(foreR=1) if s else kem(foreL=1); q = c + [0, -.40, .0]; prof = [(0, 0), (.092, 0), (.128, .215), (.134, .222), (.124, .222), (.112, .15), (0, .15)]; m = M.lathe(prof, q, [0, 1, 0], 16); a = np.cos(np.linspace(np.pi, 0, 8)); han = np.stack([a * 0, .222 + .172 * np.sqrt(np.clip(1 - a ** 2, 0, 1)), a * .128], 1) + q; g = R(3); out = [tek(m, w, 'elde', '#1773b8', parlak=.5, boya=lambda p, n, uv, rgb: np.where((np.abs(p[:, 1] - q[1] - .15) < .004)[:, None], np.array([.45, .62, .66]), np.tile(hexc('#1c78bd'), (len(p), 1)))), tek(M.sweep(han, .0050, 3), w, 'ince', '#c3c8cc', parlak=.7)]
    for i in range(3): a = i * 2.1; f = S.S(lambda p, a=a: (np.sqrt((((p - q - [np.sin(a) * .035, .205, np.cos(a) * .04]) @ rz(.5 + i * .3) @ ry(a) / [.020, .100, .038]) ** 2).sum(1)) - 1) * .018, q + [-.12, .08, -.12], q + [.12, .33, .12]); out.append(tek(kati(f, .005, 1), w, 'elde', '#9fb0b8', parlak=.75, boya=lif('#a9bcc6', 40, .3)))
    return out
def elcanta(b, s=0, renk='#8a5a35', slot=0, boy=1.):
    c = el(b, s) + [.012 * (1 - 2 * s), 0, 0]; w = kem(foreR=1) if s else kem(foreL=1); q = c + [0, -.235 * boy, .0]; m = kati(S.S(lambda p: _kutu(q, [.045 * boy, .095 * boy, .130 * boy], .028).fn((p - q) * [1 + .8 * np.clip((p[:, 1] - q[1]) * 1, -.1, .1).mean(), 1, 1] + q), q - [.07 * boy, .12 * boy, .16 * boy], q + [.07 * boy, .12 * boy, .16 * boy]), .0045, 2); a = np.cos(np.linspace(np.pi, 0, 7)); out = [tek(m, w, 'elde', renk, slot=slot, parlak=.35, boya=lambda p, n, uv, rgb: np.where(((np.abs(p[:, 1] - q[1] - .045 * boy) < .003) | (np.abs(np.abs(p[:, 2] - q[2]) - .10 * boy) < .003))[:, None], hexc(renk) * .6, hexc(renk)))]
    for d in (1, -1): han = np.stack([d * .02 * boy * (1 - .7 * np.sqrt(np.clip(1 - a ** 2, 0, 1))), .085 * boy + .148 * boy * np.sqrt(np.clip(1 - a ** 2, 0, 1)), a * .075], 1) + q; out.append(tek(M.sweep(han, .0058, 3), w, 'ince', renk, slot=slot, parlak=.35))
    return out
def top_(b, s=0):
    """Futbol topu: elde, gövdeye yaslı."""
    c = el(b, s) + [.03 * (1 - 2 * s), -.055, .045]; w = kem(foreR=1) if s else kem(foreL=1); f = (1 + 5 ** .5) / 2; ico = unit(np.array([[0, a, b_ * f] for a in (1, -1) for b_ in (1, -1)] + [[a, b_ * f, 0] for a in (1, -1) for b_ in (1, -1)] + [[b_ * f, 0, a] for a in (1, -1) for b_ in (1, -1)])); v, n, t = M.lathe([(np.sin(a) * .105, -np.cos(a) * .105) for a in np.linspace(.01, np.pi - .01, 11)], c, [.3, .9, .2], 16)
    def g(p, n, uv, rgb): d = unit(p - c) @ ico.T; m = d.max(1); return np.where((m > .925)[:, None], hexc('#1c1d20'), np.where((np.sort(d, 1)[:, -1] - np.sort(d, 1)[:, -2] < .03)[:, None], hexc('#b9b7b0'), hexc('#f3f0e8')))
    return [tek((v, n, t), w, 'elde', '#f4f1e8', boya=g, parlak=.4)]
def telefon(b, s=1):
    """Telefon parmakların üstünde yatar: arkası avuca, ekranı dışarı bakar."""
    e = '.LR'[s + 1]; j = lambda n: b.joint(n + '.' + e); a = unit(j('finger3-2') - j('wrist')); u = unit(j('finger2-1') - j('finger5-1')); n = np.cross(a, u); n = unit(n) * np.sign(n[0]) * (2 * s - 1); u = np.cross(n, a); A = np.stack([n, a, u]); c = j('finger3-1') + a * .022 + n * .021; w = kem(foreR=1) if s else kem(foreL=1); H = np.array([.0045, .072, .035]); V, N, T = [], [], []
    for i in range(3):
        for d in (1, -1): p, q = np.eye(3)[(i + 1) % 3], np.eye(3)[(i + 2) % 3] * d; m = np.eye(3)[i] * d; k = len(V); V += [c + (H * (m + p * x + q * y)) @ A for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; N += [m @ A] * 4; T += [[k, k + 1, k + 2], [k, k + 2, k + 3]]
    return [tek((np.array(V), np.array(N), np.array(T)), w, 'elde', '#17181b', parlak=.8, boya=lambda p, nn, uv, rgb: np.where((nn @ n > .7)[:, None] & (np.abs((p - c) @ u) < .031)[:, None] & (np.abs((p - c) @ a) < .066)[:, None], hexc('#6fa0b8'), hexc('#1a1b1e')))]
def tesbih(b, s=1):
    c = el(b, s) + [0, -.02, .02]; w = kem(foreR=1) if s else kem(foreL=1); a = np.linspace(0, 2 * np.pi, 17); P1 = c + np.stack([a * 0 + .012 * (1 - 2 * s), -.075 + np.cos(a) * .072, np.sin(a) * .030], 1); return [tek(M.sweep(P1[:-1], .0062, 4, closed=True), w, 'elde', '#8a2f1e', parlak=.8, boya=lambda p, n, uv, rgb: np.where((np.abs((np.arctan2(p[:, 2] - c[2], p[:, 1] - c[1] + .075) * 13 / np.pi) % 1 - .5) < .16)[:, None], hexc('#3d120a'), hexc('#a33a22'))), tek(M.rod(P1[8], P1[8] + [0, -.055, 0], .006, .010, seg=5), w, 'elde', '#7d2718')]


def sort(b, g, diz=.055, genis=1.05, slot=ALT, boya=None):
    """Pantolondan kesilmiş diz üstü şort; paça biraz açılır. diz: diz ekleminden yukarı pay (m)."""
    p = b.pivots(); y1 = p[8][1] + diz; V, T, W = g.V, g.key[g.T], g.W; first = np.unique(g.key, return_index=True)[1]; V, W, uv = V[first].copy(), W[first], g.uv[first]; k = smooth(p[7][1], y1, V[:, 1]); s = np.sign(V[:, 0]); cx, cz = s * np.interp(V[:, 1], [y1, p[7][1]], [abs(p[8][0]), abs(p[7][0])]), np.interp(V[:, 1], [y1, p[7][1]], [p[8][2], p[7][2]]); e = 1 + (genis - 1 + .10) * k * smooth(.05, .7, np.abs(V[:, 0] / cx)); V[:, 0] = cx + (V[:, 0] - cx) * e; V[:, 2] = cz + (V[:, 2] - cz) * e; N = normals(V, T); V2, T2, N2, W2 = kirp(V, T, V[:, 1] - y1, N, W); V2, N2, T2, W2 = etek(V2, unit(N2), T2, .014, W2); r = tek((V2, unit(N2), T2), W2, 'alt', '#ffffff', slot=slot, parlak=.08, boya=boya); return [r]

def cizme(b, Y, boy=.30, renk='#e0a21c', taban='#3a3226'):
    """Lastik çizme: ayakkabı biçiminden şişirilmiş gövde + baldır borusu."""
    p = b.pivots(); y0 = min(g.V[:, 1].min() for g in Y); out = []
    for i, s in ((11, 1), (12, -1)):
        G = [(g.V, g.T) for g in Y if np.sign(g.V[:, 0].mean()) == s]; A0 = p[i]; V = np.vstack([g[0] for g in G]); lo, hi = V.min(0) - .03, np.maximum(V.max(0) + .03, [A0[0] + .08, y0 + boy + .02, A0[2] + .08]); lo = np.minimum(lo, [A0[0] - .08, y0 - .03, A0[2] - .08]); A = Alan(G, (lo, hi), .004, .006); sh = p[8 if s > 0 else 10]
        def f(q, A=A, A0=A0, sh=sh): t = np.clip((q[:, 1] - A0[1]) / (sh[1] - A0[1]), 0, 1); cx, cz = A0[0] + (sh[0] - A0[0]) * t, A0[2] + (sh[2] - A0[2]) * t - .004; r = .050 + .020 * smooth(0, .55, t); tb = np.maximum(np.hypot(q[:, 0] - cx, q[:, 2] - cz) - r - .004 * smooth(y0 + boy - .02, y0 + boy - .012, q[:, 1]), A0[1] - .02 - q[:, 1]); ic = np.maximum(-(np.hypot(q[:, 0] - cx, q[:, 2] - cz) - r + .006), y0 + boy - .04 - q[:, 1]); return np.maximum(np.maximum(S.smin(A(q) - .005, tb, .035), q[:, 1] - y0 - boy), np.where(q[:, 1] > y0 + boy - .04, ic, -1))
        m = kati(S.S(f, lo, hi), .004, 3); w = np.zeros((len(m[0]), 13)); k = smooth(A0[1] - .01, A0[1] + .05, m[0][:, 1]); w[:, 8 if s > 0 else 10] = k; w[:, i] = 1 - k; out.append(tek(m, w, 'ayak', renk, parlak=.5, boya=lambda q, n, uv, rgb: np.where((q[:, 1] < y0 + .016)[:, None], hexc(taban), hexc(renk))))
    return out
def kes_alt(b, g, y, r=.056, gec=.10):
    """Pantolonu y yüksekliğinden düz keser; paça çizmenin içine girecek kadar (yarıçap r) daralır."""
    p = b.pivots(); V = g.V.copy(); s = np.where(V[:, 0] > 0, 0, 1); hi, lo = np.array([p[8], p[10]])[s], np.array([p[11], p[12]])[s]; t = np.clip((hi[:, 1] - V[:, 1]) / (hi[:, 1] - lo[:, 1]), 0, 1)[:, None]; c = hi * (1 - t) + lo * t; d = (V - c)[:, [0, 2]]; q = np.linalg.norm(d, axis=1); m = smooth(y + gec + .04, y + .04, V[:, 1]); k = 1 - m * (1 - np.minimum(1, r / np.maximum(q, 1e-6))); V[:, 0], V[:, 2] = c[:, 0] + d[:, 0] * k, c[:, 2] + d[:, 1] * k; V[:, 1] += 0
    g.V = V; budar(g, V[:, 1] - y); g.N = normals(g.V, g.T, g.key); return g

def orguler(b, slot=SAC, kurdele=EK, boy=.17):
    """İki yandan sarkan saç örgüsü ve ucunda kurdele."""
    e, h, nk = b.joint('eye.L'), b.joint('head'), b.joint('neck01'); k = e[0] / .0325; out = []; y0 = e[1] - .008; pt = []
    for s in (1, -1):
        A = np.array([[s * .068 * k, y0 + .012, h[2] - .020], [s * .086 * k, y0 - .018, h[2] - .012], [s * .088 * k, y0 - boy * .55, h[2] + .012], [s * .074 * k, y0 - boy, h[2] + .040]]); q = S.curve(A, 11); r = np.interp(np.linspace(0, 1, 11), [0, .15, .8, 1], [.017, .0195, .016, .012]) * k
        def f(p, q=q, r=r):
            d = np.full(len(p), 9.)
            for i in range(11): c = q[i] + [0, 0, (-1) ** i * .0045 * k]; d = np.minimum(d, np.sqrt((((p - c) / [1, .82, 1.05]) ** 2).sum(1)) - r[i])
            return d
        m = kati(S.S(f, q.min(0) - .04, q.max(0) + .04), .0032, 1); out.append(tek(m, kem(head=1), 'orgu', '#ffffff', slot=slot, parlak=.25, boya=lambda p, n, uv, rgb: np.ones((len(p), 3)) * (.80 + .22 * np.sin(p[:, 1] * 330 + np.abs(p[:, 0]) * 200) + .14 * gurultu(p * [1, .5, 1], 260))[:, None]))
        t = q[-1]; kr = S.union(*[S.ellipsoid(t + [d * .013 * k, .002, .006], np.array([.013, .009, .006]) * k) for d in (1, -1)], S.sphere(t + [0, .002, .009], .006 * k), k=.004); out.append(tek(kati(kr, .0028, 1), kem(head=1), 'orgu', '#ffffff', slot=kurdele, parlak=.3)); uc = M.rod(t, t + [s * -.006, -.040 * k, .010], .011 * k, .004, seg=6); out.append(tek(uc, kem(head=1), 'orgu', '#e0e0e0', slot=slot, parlak=.25))
    return out
