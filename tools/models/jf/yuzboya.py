"""Yüzün boyası: fotoğraf değil, elle çizilmiş gibi temiz biçimler. Her nokta kendi yerinin (metre) önden görünüşüne göre boyanır; bu yüzden iki yarı birbirinin aynasıdır ve çizgi dokunun açılımından etkilenmez.

yuz(O, izgara, isaret, kim, boy) -> (h, w, 3) sRGB karo. isaret: göz, ağız, burun köşelerinin sıra numaraları (isaretler). kim: tanım sözlüğü (KIM'deki anahtarlar).
Biçimin gölgesi (göz çukuru, burun, dudak, çene altı) ayrıntılı gövdeden okunur: sade ağın gösteremediği kıvrım dokuda durur."""
import numpy as np
import trimesh
from scipy.ndimage import gaussian_filter
from trimesh.ray.ray_pyembree import RayMeshIntersector
from .mesh import unit
from .orgu import BAS, smooth

KIM = dict(ten='#d9a183', dudak='#b8665c', allik=.5, goz='#5b3a22', kas='#3a271b', kaskal=1., kasyay=1., kirpik=1., gulus=.5, yas=0., sakal=None, sakaltip='tam', golge=0., cil=0., disli=0., sac=None, sacdip=None, far=0., dudakkal=1., gozkat=1.)
hexs = lambda h: np.array([int(h[i:i + 2], 16) / 255. for i in (1, 3, 5)])
def isaretler(S):
    """Yüzün ölçü noktaları (sol yarı): şablonda seçilir, her bedende kendi yerini bulur."""
    f = lambda x, y: S.ekle(S.isin([x, y, .6], [0, 0, -1]), bolge=BAS)
    return dict(ic=f(.0165, 1.6348), dis=f(.0447, 1.6352), ust=f(.0310, 1.6425), alt=f(.0310, 1.6312), goz=f(.0310, 1.6440), kas=f(.031, 1.655), kok=f(0, 1.640), uc=f(0, 1.602), kanat=f(.0165, 1.600), dip=f(0, 1.5890), agiz=f(.0245, 1.5686), orta=f(0, 1.5672), ustd=f(0, 1.5765), altd=f(0, 1.5575), cene=f(0, 1.5400), yanak=f(.045, 1.606), sak=f(.0675, 1.640), alin=f(0, 1.700))
def ortu(uv, T, w, h):
    """uv üçgenlerini noktaya döker -> üçgen sırası (-1 boş), ağırlıklar. Kenar bir nokta taşar."""
    no = np.full((h, w), -1); ag = np.zeros((h, w, 3)); P = uv[T] * [w, h]; P[..., 1] = h - P[..., 1]
    for i, (a, b, c) in enumerate(P):
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 1; x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1; x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, w), min(y1, h); d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9 or x1 <= x0 or y1 <= y0: continue
        X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); v = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d; t = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d; u = 1 - v - t; e = 1. / max(np.sqrt(abs(d)), 1.) * 1.2; m = np.minimum(np.minimum(u, v), t); ic = (m >= -e); eski = no[y0:y1, x0:x1]; al = ic & ((eski < 0) | (m >= 0)); eski[al] = i; ag[y0:y1, x0:x1][al] = np.stack([u, v, t], -1)[al]
    return no, ag

def _egri(x, y, w): return np.exp(-(x / w[0]) ** 2 - (y / w[1]) ** 2)
def _hat(d, kal, yum): return smooth(kal + yum, np.maximum(kal - yum, 0), np.abs(d))
def _gurultu(p, k, tohum=0):
    g = np.random.default_rng(tohum); s = 0
    for _ in range(6): s = s + np.sin(p @ unit(g.normal(size=p.shape[1])) * k * g.uniform(.6, 1.6) + g.uniform(0, 6.28))
    return s / 6

def kapalilik(O, S, I, bas, isin=96):
    """Başın her köşesinde göğün görünen payı."""
    if hasattr(O, 'ao'): return O.ao
    d = unit(np.random.default_rng(3).normal(size=(isin, 3))); N = O.Nh[bas]; ao = np.zeros(len(bas))
    for v in d: ao += ~I.intersects_any(O.X[bas] + N * .0015, unit(np.where(((N @ v) > 0)[:, None], v, -v) + N * .6))
    O.ao = np.full(len(O.X), .8); O.ao[bas] = ao / isin; return O.ao
class Yuzey:
    """Karo noktalarının uzaydaki yeri, sade ve ayrıntılı ağdaki dikmesi, kapalılığı. AO bir kez hesaplanır."""
    def __init__(s, O, S, T, uvT, w, h):
        t = np.arange(len(T) * 3).reshape(-1, 3); s.no, ag = ortu(uvT.reshape(-1, 2), t, w, h); s.m = m = s.no >= 0; s.w, s.h = w, h; q = T[s.no[m]]; a = ag[m]; V = O.V; N = unit(_dikme(V, T) + 1e-12); s.P = (V[q] * a[..., None]).sum(1); s.N = unit((N[q] * a[..., None]).sum(1)); X, F = O.X, S.T; bas = np.unique(F[X[F][:, :, 1].min(1) > O.piv[2][1] - .20]); F = F[np.isin(F, bas).all(1)]
        I = RayMeshIntersector(trimesh.Trimesh(X, F, process=False)); o = s.P + s.N * .012; H, r, tr = I.intersects_location(o, -s.N, multiple_hits=False); s.Nh = s.N.copy(); s.Ph = s.P.copy(); from trimesh.triangles import points_to_barycentric as pb; b = pb(X[F[tr]], H); n = unit((O.Nh[F[tr]] * b[..., None]).sum(1)); iyi = (np.linalg.norm(H - s.P[r], axis=1) < .008) & ((n * s.N[r]).sum(1) > .1); s.Nh[r[iyi]] = n[iyi]; s.Ph[r[iyi]] = H[iyi]
        s.ao = np.full(len(s.P), .8); s.ao[r] = (kapalilik(O, S, I, bas)[F[tr]] * b).sum(1)
    def resim(s, C, zemin):
        """Dolu noktalar kenardan dışa yayılır: küçülen dokuda komşu renk sızmaz."""
        im = np.tile(np.asarray(zemin, float), (s.h, s.w, 1)); im[s.m] = C; W = s.m.astype(float); A = im * W[..., None]
        for r in (1.5, 4, 12): b = np.stack([gaussian_filter(A[..., k], r) for k in range(3)], -1) / np.maximum(gaussian_filter(W, r), 1e-5)[..., None]; dol = (W < .5) & (gaussian_filter(W, r) > 1e-3); im[dol] = b[dol]; A[dol] = b[dol]; W[dol] = 1
        return np.clip(im, 0, 1)
def _dikme(V, T):
    from .orgu import dikme
    return dikme(V, T, len(V))

def yuz(Y, O, isr, kim, kulak=None):
    """Y: Yuzey. kulak: hangi noktalar kulak karosunda. -> nokta renkleri (n, 3) sRGB."""
    k = {**KIM, **kim}; L = {a: O.V[i] for a, i in isr.items()}; x, y, z = Y.P.T; X = np.abs(x); on = smooth(.0, .35, Y.N[:, 2]) * smooth(-.02, .02, z - (L['goz'][2] - .10)); olc = (L['dis'][0] - L['ic'][0]) / .0282; ten = hexs(k['ten']); C = np.tile(ten, (len(x), 1)); kar = lambda C, r, a: C * (1 - a[:, None]) + np.asarray(r) * a[:, None]; koyu = 1 - ten.mean(); mul = lambda C, r, a: C * (1 - a[:, None] * (1 - np.asarray(r)))
    B = np.stack([X, y, z], 1); C *= 1 + .018 * _gurultu(B, 90, 1)[:, None] + .010 * _gurultu(B, 260, 2)[:, None]
    # --- tenin sıcaklığı: yanak, burun, kulak, göz çevresi
    ex, ey = (L['ic'][0] + L['dis'][0]) / 2, (L['ust'][1] + L['alt'][1]) / 2; by = L['agiz'][1]; al = k['allik']; sicak = np.array([1.03, .80, .78]); C = mul(C, sicak, al * .75 * on * _egri(X - ex * 1.22, y - (ey * .47 + by * .53), (.019 * olc, .015 * olc))); C = mul(C, [1.03, .84, .82], (.25 + .3 * al) * on * _egri(x, y - L['uc'][1], (.014, .012))); C = mul(C, [.93, .84, .84], .55 * on * _egri(X - ex * .92, y - ey - .001, (.021 * olc, .0135 * olc))); C = mul(C, [1.02, .92, .90], .4 * on * _egri(x, y - L['cene'][1] - .004, (.016, .010)))
    if k['cil']: C = mul(C, [.86, .70, .60], k['cil'] * on * smooth(.42, .62, _gurultu(B * [1, 1, .2], 900, 7) + .2 * _gurultu(B, 300, 8)) * _egri(X - .018, y - L['uc'][1] - .012, (.026, .014)))
    if kulak is not None: C[kulak] = C[kulak] * [1.02, .88, .85]
    # --- saç dibi, sakal gölgesi
    yo = L['agiz']; sakal = _sakal(X, y, z, L, k, B)
    if k['golge']: C = mul(C, [.80, .80, .84], k['golge'] * .55 * sakal[1])
    # --- biçim gölgesi: ayrıntılı gövdenin ışığı / sade ağın ışığı, kapalılık
    isk = lambda N: .56 + .44 * np.clip(N @ unit(np.array([0, .62, .78])), 0, 1); s = np.clip(isk(Y.Nh) / isk(Y.N), .72, 1.18); kose = np.clip(1.6 * _egri(X - L['agiz'][0], y - L['agiz'][1], (.0085, .0065)), 0, 1) * on  # ağız köşesi boyayla çizilir: gülüş yukarı kayınca gövdenin kendi köşesi altta leke kalmasın
    s = s * (1 - kose) + kose; C *= (s ** .9)[:, None]; ao = np.clip(Y.ao / .80, 0, 1); ao = ao * (1 - kose) + kose * np.maximum(ao, .92); g = 1 - ao; C *= np.stack([1 - .42 * g, 1 - .58 * g, 1 - .62 * g], 1)
    # --- çene altı: yüz boyundan ayrılır
    t = np.clip((L['cene'][2] - z) / (L['cene'][2] - L['sak'][2] + 1e-9), 0, 1); yj = L['cene'][1] - .010 + (L['kanat'][1] - .012 - L['cene'][1]) * t ** 1.6; d = yj - y; C = mul(C, [.70, .60, .57], .62 * smooth(-.002, .010, d) * (1 - .75 * smooth(.020, .085, d)) * smooth(L['sak'][2] - .045, L['sak'][2] + .012, z))
    # --- yaş çizgileri
    if k['yas']:
        a = k['yas'] * on; ciz = lambda d, w=.0009: _hat(d, w * .4, w); nl = X - (L['kanat'][0] + .001 + (L['kanat'][1] - y) * .42); m1 = ciz(nl, .0022) * smooth(by - .010, by + .004, y) * smooth(L['kanat'][1] + .004, L['kanat'][1] - .002, y); C = mul(C, [.72, .62, .58], a * .55 * m1)
        for i in range(3): yy = L['kas'][1] + .017 + i * .0085; C = mul(C, [.80, .72, .68], a * .42 * ciz(y - yy - .0018 * np.cos(X * 60) - .0006 * _gurultu(B, 200, i), .0011) * smooth(.040, .026, X))
        for i in range(3): C = mul(C, [.78, .68, .65], a * .45 * ciz((y - ey) - (i - 1) * (.002 + (X - L['dis'][0]) * .45), .0009) * smooth(L['dis'][0] + .003, L['dis'][0] + .005, X) * smooth(L['dis'][0] + .017, L['dis'][0] + .010, X))
        C = mul(C, [.80, .70, .70], a * .5 * ciz(y - (L['alt'][1] - .0065 - .0035 * np.sin(np.clip((X - L['ic'][0]) / .026, 0, 1) * np.pi)), .0017) * smooth(L['ic'][0] - .002, L['ic'][0] + .004, X) * smooth(L['dis'][0] + .002, L['dis'][0] - .004, X))
    # --- burun delikleri
    C = mul(C, [.30, .20, .18], .85 * smooth(1.25, .55, np.hypot((X - .0068) / .0042, (y - L['dip'][1] - .0042 - (X - .0068) * .25) / .0021)) * on)
    # --- ağız
    C = _agiz(C, x, X, y, L, k, on, kar, mul)
    # --- sakal ve bıyık
    if k['sakal']: h = hexs(k['sakal']); st = 1 + .22 * _gurultu(np.stack([X * 1., y * .25, z * .6], 1), 1500, 4) + .10 * _gurultu(B, 700, 5); C = kar(C, np.clip(h * st[:, None], 0, 1), sakal[0])
    # --- göz
    C = _goz(C, x, X, y, L, k, on, kar, mul, olc)
    # --- kaş
    h = hexs(k['kas']); i0, i1 = L['ic'][0] - .0035, L['dis'][0] + .0045; t = np.clip((X - i0) / (i1 - i0), -.2, 1.2); yk = L['kas'][1] + .0005 + k['kasyay'] * .0042 * np.sin((.13 + .75 * np.clip(t, 0, 1) ** 1.15) * np.pi) - .0018; kl = .0027 * k['kaskal'] * (1 - .62 * np.clip(t, 0, 1) ** 1.7) * smooth(-.06, .12, t); d = (y - yk); tel = .5 + .5 * np.sin((X * 1.0 - d * (.5 + t * 1.6)) * 5200 + 2 * _gurultu(B, 500, 9)); a = smooth(kl * 1.35 + .0006, kl * .55, np.abs(d)) * smooth(-.05, .05, t) * smooth(1.06, .95, t); C = kar(C, h * 1., np.clip(a * (.68 + .30 * tel), 0, .96) * on)
    # --- saç dibi: saçın altındaki baş ve hattın yumuşak geçişi
    if k['sac'] and k['sacdip'] is not None: d = k['sacdip'](Y.P); C = kar(C, hexs(k['sac']) * .85, smooth(-.004, .004, d + .0035 * _gurultu(np.stack([np.arctan2(Y.P[:, 0], Y.P[:, 2]) * .09, y * .05], 1), 2600, 11)) * .85 * (1 if kulak is None else ~kulak))
    return np.clip(C, 0, 1)

def _sakal(X, y, z, L, k, B):
    """-> (sakalın örtüsü, tıraş gölgesinin örtüsü). Üst çizgi favoriden yanağın altına yayla iner, bıyık dudağın çevresinde sakala kavuşur."""
    by, kx, sx = L['agiz'][1], L['agiz'][0], L['sak'][0]; t = np.clip((X - kx) / (sx - kx), 0, 1.3); yan = by - .001 + (L['sak'][1] - by - .010) * t ** 1.75; n = .0011 * _gurultu(B, 800, 3); alt = L['cene'][1] - .026 + np.clip(X - .012, 0, 1) * .62; m = smooth(.0030, -.0030, y - yan + n) * smooth(alt - .006, alt + .006, y + n) * smooth(L['goz'][2] - .100, L['goz'][2] - .088, z) * smooth(sx + .012, sx + .006, X + n)
    on_ = z > L['goz'][2] - .06; oy = (L['altd'][1] + L['ustd'][1]) / 2; dud = np.hypot(X / (kx + .0002), (y - oy) / ((L['ustd'][1] - L['altd'][1]) / 2 + .0004)); m = m * smooth(1.0, 1.10, dud + n * 20); bu = L['ustd'][1] + .0082 - .10 * np.clip(X - .010, 0, 1) - .55 * np.clip(X - kx + .003, 0, 1); biy = on_ * smooth(.0016, -.0012, y - bu + n) * smooth(1.0, 1.10, dud + n * 20) * smooth(by - .012, by - .004, y) * smooth(kx + .0085, kx + .0045, X) * (1 - .30 * smooth(.0022, .0006, X) * smooth(L['ustd'][1] + .001, L['ustd'][1] + .003, y))
    tip = k['sakaltip']; tam = np.maximum(m, biy)
    if tip == 'keci': tam = np.maximum(m * smooth(kx + .006, kx + .002, X + n), biy)
    if tip == 'biyik': tam = biy * smooth(by - .0055, by + .0015, y)  # uçları ağzın köşesinde biter, çeneye inmez
    return np.clip(tam, 0, 1) * .96, np.maximum(m, biy * .8)

def _agiz(C, x, X, y, L, k, on, kar, mul):
    kx, by, g = L['agiz'][0] * (1 + .10 * k['gulus']), L['orta'][1], k['gulus']; t = np.clip(X / kx, 0, 1.3); ym = by + (-.0004 + .0052 * g) * t ** 2.0 - .0010 * np.exp(-(t / .28) ** 2) * (1 - g * .5); d = k['dudakkal']; ust = ym + d * (L['ustd'][1] - by) * .90 * np.clip(1 - t ** 1.9, 0, 1) * (1 + .16 * np.exp(-((t - .30) / .18) ** 2) - .14 * np.exp(-(t / .13) ** 2)); alt = ym - d * (by - L['altd'][1]) * .88 * np.clip(1 - t ** 2.4, 0, 1) ** .8; ic = smooth(1.04, .96, t) * on; r = hexs(k['dudak'])
    u = ic * smooth(ust + .0008, ust - .0008, y) * smooth(ym - .0005, ym + .0003, y); a = ic * smooth(alt - .0008, alt + .0010, y) * smooth(ym + .0005, ym - .0003, y); C = kar(C, r * .86, u * .85); C = kar(C, r * (1.0 + .16 * np.exp(-((y - (alt * .55 + ym * .45)) / .0022) ** 2) * np.exp(-(X / .011) ** 2))[:, None], a * .85)
    if k['disli']:  # açık gülüş: dişler tek beyaz kuşak, altında dudak
        ac = k['disli'] * .0085; da = ym - ac * np.clip(1 - (t / .92) ** 2.6, 0, 1); m = smooth(.95, .88, t) * on * smooth(da - .0006, da + .0006, y) * smooth(ym + .0006, ym - .0002, y); C = kar(C, [.30, .10, .10], m); dis = m * smooth(ym - ac * .72 - .0006, ym - ac * .72 + .0004, y) * smooth(.86, .74, t); C = kar(C, np.array([.95, .93, .88]) * (1 - .22 * t[:, None] ** 3), dis); al2 = smooth(da + .0005, da - .0003, y) * smooth(da - .0062 * np.clip(1 - t ** 2.2, 0, 1) - .0006, da - .0062 * np.clip(1 - t ** 2.2, 0, 1) + .0006, y) * ic; C = kar(C, r * 1.04, al2 * .9)
    else: C = mul(C, [.36, .22, .22], ic * smooth(1.02, .90, t) * _hat(y - ym, .00045, .0007) * .92)
    C = mul(C, [.66, .55, .52], on * (.30 + .18 * min(g, 1.)) * _egri(X - kx * 1.03, y - ym - .0002, (.0028, .0024))); return mul(C, [.80, .72, .70], .40 * on * _egri(X, y - alt + .0036, (.013, .0030)))

def _goz(C, x, X, y, L, k, on, kar, mul, olc):
    """Göz: kapaklar iki yay, içinde ak, iris, bebek, ışık; üst kirpik koyu kalın hat, alt kirpik ince."""
    gk = k['gozkat']; kx = 1.17 * gk; olc = olc * gk; mx = (L['ic'][0] + L['dis'][0]) / 2; w = (L['dis'][0] - L['ic'][0]) / 2 * kx; t = (X - mx) / w; cy = (L['ic'][1] + L['dis'][1]) / 2 + (X - mx) * .055; bu, ba = .0072 * olc * (1 - .16 * k['yas']) * (1 - .10 * k['gulus']),   .0051 * olc * (1 - .10 * k['gulus']); a = np.clip(1 - np.abs(t) ** 2.15, 0, 1); yay = lambda p: a ** p; u = cy + bu * np.clip(1 - np.abs(t + .06 - .10 * t * t) ** 2.3, 0, 1) ** .72 * (np.abs(t) < 1.2); l = cy - ba * np.clip(1 - np.abs(t - .10) ** 2.1, 0, 1) ** .85; ic = smooth(1.02, .97, np.abs(t)) * on
    kap = on * smooth(1.25, .9, np.abs(t)); C = mul(C, [.86, .76, .74] if not k['far'] else hexs(k['farrenk']) * 1.1, (.38 + .5 * k['far']) * kap * smooth(-.0002, .0008, y - u) * smooth(.0058, .0022, y - u)); C = mul(C, [.62, .50, .47], .60 * kap * _hat(y - u - .0030 * olc - .0004, .0003, .0009) * smooth(1.12, .8, np.abs(t)))  # kapağın üst kıvrımı
    m = ic * smooth(-.0004, .0004, u - y) * smooth(-.0004, .0004, y - l); ak = np.array([.925, .905, .880]) * (1 - .30 * np.exp(-np.clip(u - y, 0, 1) / .0016) - .20 * np.abs(np.clip(t, -1, 1)) ** 5)[:, None]; C = kar(C, ak, m); C = kar(C, [.80, .50, .46], m * _egri(t + .93, (y - cy) / .004, (.12, 1)) * .8)
    r = np.hypot(X - mx + .0002, y - (cy + .0008 * olc)); R = .0064 * olc; iris = hexs(k['goz']); f = np.clip(r / R, 0, 1); ang = np.arctan2(y - cy, X - mx); ir = iris * (.80 + .55 * np.clip((cy - y) / R + .15, 0, 1))[:, None] * (1 + .10 * np.sin(ang * 23))[:, None] * (1 - .60 * smooth(.72, 1., f))[:, None]; C = kar(C, np.clip(ir, 0, 1), m * smooth(R + .0004, R - .0004, r)); C = kar(C, [.025, .02, .02], m * smooth(R * .46 + .0004, R * .46 - .0004, r)); C = C * (1 - (m * smooth(R + .0004, R - .0004, r) * .45 * smooth(.0022, .0002, u - y))[:, None])
    for dx, dy, rr, a_ in ((-.0021, .0022, .00115, .95), (.0020, -.0020, .0008, .35)): C = kar(C, [1, 1, 1], m * a_ * smooth(rr + .0004, rr - .0004, np.hypot(x - np.sign(x) * mx - dx * olc, y - cy - .0008 - dy * olc)))
    kk = k['kirpik']; kal = (.00075 + .0006 * kk) * smooth(-1.05, -.55, t) * (1 + .35 * smooth(.2, 1., t)); C = kar(C, [.10, .065, .055], on * smooth(1.10 + .06 * kk, 1.0, np.abs(t)) * _hat(y - u - kal * .3, kal, .00055) * min(1, .78 + .2 * kk)); C = kar(C, [.30, .18, .15], ic * _hat(y - l, .0002, .0006) * (.42 + .25 * kk) * smooth(-.9, .1, t)); return C
