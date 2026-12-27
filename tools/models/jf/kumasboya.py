"""Giysi, ten ve ayakkabı karoları: renksiz (boyası yuvadan gelir) ya da kendi rengiyle. Kumaşta birkaç yumuşak kırışık, dikiş ve kenar çizgisi; gürültü yoktur.
Karo düzeni bütün üst giysilerde aynıdır: u 0,5 önün ortası, v 0,36-1 gövde (etekten omuza), v 0,30-0 kol (omuzdan uca), v 0,31-0,35 yaka bandı. Altta v 0,84-1 kalça, altı bacak. Tende v 1-0 kol ya da bacak (yukarıdan aşağı), el v < 0,40."""
import numpy as np
from scipy.ndimage import gaussian_filter
from .orgu import smooth
hexs = lambda h: np.array([int(h[i:i + 2], 16) / 255. for i in (1, 3, 5)])
def _uv(w, h): return np.meshgrid((np.arange(w) + .5) / w, 1 - (np.arange(h) + .5) / h)
def _hat(d, k, y): return smooth(k + y, max(k - y, 0), np.abs(d))
def _kiris(u, v, L):
    """Kırışıklar: (u0, v0, u1, v1, genişlik, güç); bir yanı ışıklı, öbür yanı koyu yumuşak çizgi."""
    s = np.zeros_like(u)
    for a, b, c, d, g, k in L:
        x, y = c - a, d - b; l = np.hypot(x, y); t = np.clip(((u - a) * x + (v - b) * y) / l ** 2, 0, 1); n = ((u - a) * y - (v - b) * x) / l + .012 * np.sin(t * 5 + a * 40); s += k * np.sin(np.pi * t) ** .7 * (n / g) * np.exp(-(n / g) ** 2) * 1.6 * (np.hypot(u - a - t * x, v - b - t * y) < g * 4)
    return s
def ust(w=256, h=256, tur='tisort', renk=None, renk2='#ffffff', tohum=0):
    """tur: tisort, cizgili, gomlek, yelek, forma, hirka. renk verilirse karo kendi rengindedir (yuva 0)."""
    u, v = _uv(w, h); g = np.random.default_rng(tohum); C = np.ones((h, w, 3)) if renk is None else np.tile(hexs(renk), (h, w, 1)); govde = v > .355; kol = v < .305; B = hexs(renk2) if renk is not None else np.array([.42] * 3); boya = lambda C, r, a: C * (1 - a[..., None]) + np.asarray(r) * a[..., None]
    if tur == 'cizgili': y = np.where(govde, (v - .36) * 15, v * 15); C = boya(C, B, smooth(.42, .48, np.abs(y % 1 - .5) * 2) * smooth(.98, .92, np.abs(y % 1 - .5) * 2 * .0 + .5) * (govde | kol))
    if tur == 'forma': C = boya(C, B, smooth(.004, -.004, np.abs(u - .5) * .30 + .70 - v) * govde * smooth(.30, .29, np.abs(u - .5))); C = boya(C, B, kol * smooth(.075, .068, v)); C = boya(C, B, kol * 0. + govde * _hat(v - .52, .018, .003))
    if tur == 'yelek': C = boya(C, [.88, .90, .86], govde * np.maximum(_hat(v - .60, .020, .003), _hat(np.abs(u - .5) - .115, .012, .003) * (v > .60)))
    if tur in DESEN: C = DESEN[tur](C, u, v, boya, renk2)
    sh = np.ones((h, w)); K = [(.30 + a, .80, .40 + b, .66, .022, .055) for a, b in ((0, 0), (-.02, -.03))] + [(1 - .30 - a, .80, .60 - b, .66, .022, .055) for a, b in ((0, 0), (-.02, -.03))] + [(.36, .50, .46, .47, .018, .05), (.64, .49, .54, .455, .018, .05), (.42, .425, .54, .41, .016, .04), (.27, .58, .33, .52, .018, .05), (.73, .58, .67, .52, .018, .05), (.05, .62, .18, .58, .02, .05), (.95, .62, .82, .58, .02, .05), (.03, .50, .15, .47, .02, .05), (.97, .50, .85, .47, .02, .05)] + [(.10, .20, .34, .15, .020, .055), (.62, .22, .90, .16, .020, .055), (.40, .11, .62, .08, .018, .05)]
    sh += _kiris(u, v, K) + .010 * gaussian_filter(g.normal(size=(h, w)), (9, 9), mode='wrap') / .022; sh -= .10 * _hat(v - .372, .0015, .0025) * govde + .10 * kol * _hat(v - .022, .0018, .0025) + .10 * kol * smooth(.285, .30, v)
    if tur in ('gomlek', 'hirka', 'cicek', 'dikey', 'kare', 'cicek2'):
        sh -= .16 * _hat(u - .515, .0008, .0018) * govde + .05 * _hat(u - .485, .0008, .0018) * govde; C = np.array(C)
        for y in np.linspace(.42, .90, 6): r = np.hypot((u - .5) * w, (v - y) * h); C = boya(C, [.96, .95, .92] if tur != 'hirka' else [.25, .2, .16], smooth(2.6, 1.8, r)); sh -= .15 * smooth(1.2, .4, np.abs(r - 2.8)) * (r < 5)
        for x in ((.335, .345), ): m = (np.abs(u - .60) < .045) & (np.abs(v - .775) < .040); e = _hat(np.maximum(np.abs(u - .60) / .045, np.abs(v - .775) / .040) - 1, .02, .03); sh -= .11 * e
    if tur in ('tisort', 'forma', 'cizgili'): sh -= .05 * smooth(.31, .33, v) * smooth(.36, .345, v)
    return np.clip(C * sh[..., None] * .97, 0, 1)
# ---- üst giysi desenleri: C zemin (beyaz ya da kendi rengi), metre: karonun kumaştaki yeri
def _metre(u, v): kol = v < .305; return np.where(kol, u * .36 + 3, u * .96), np.where(kol, v / .30 * .22 + 3, (v - .36) / .64 * .52)
def _cicek(C, u, v, boya, renk, boy=.030, ara=.082, dal='#6f9a6c', tohum=3):
    """Seyrek, iri, temiz çiçekler: beş yaprak, sarı orta, iki küçük yaprak."""
    x, y = _metre(u, v); g = np.random.default_rng(tohum); P = []
    for i in range(3000):
        q = (g.uniform(0, .96), g.uniform(-.02, .52)) if i % 2 else (g.uniform(3, 3.36), g.uniform(3, 3.22))
        if all(np.hypot(q[0] - p[0], q[1] - p[1]) > ara for p in P): P.append(q)
    for i, (a, b) in enumerate(P):
        for x0 in (0, .96, -.96) if a < 2 else (0,):
            dx, dy = x - a - x0, y - b; r = np.hypot(dx, dy); t = np.arctan2(dy, dx) + i; k = boy * (.62 + .38 * np.abs(np.cos(t * 2.5))) * (.85 + .3 * (i * 7 % 5) / 5) * .5
            for s in (1, -1): lx, ly = dx * np.cos(i) + dy * np.sin(i), -dx * np.sin(i) + dy * np.cos(i); C = boya(C, hexs(dal), smooth(1.05, .9, np.hypot((lx - s * boy * .72) / (boy * .34), ly / (boy * .15))) * .85)
            C = boya(C, hexs(renk[i % len(renk)]), smooth(k + .002, k - .002, r)); C = boya(C, [1., .86, .38], smooth(boy * .15 + .0015, boy * .15 - .0015, r))
    return C
def _simsek(C, u, v, boya, renk):
    """Göğüste baskı: üç basamak ve üstünde teker."""
    x, y = (u - .5) * .96 / .10, ((v - .74) / .64 * .52) / .10; q = np.hypot(x - .15, y - .55); m = smooth(.10, .06, np.abs(q - .36)) + smooth(.10, .07, q); s = np.floor(x * 2 + 2); m = np.maximum(m, (np.abs(x) < 1) * (y < -.05 - .22 * (s - 1)) * (y > -.32 - .22 * (s - 1))); return boya(C, hexs(renk), np.clip(m, 0, 1) * (v > .355))
def _reglan(C, u, v, boya, renk): kol = v < .305; o = np.minimum(np.abs(u - .25), np.abs(u - .75)); return boya(C, hexs(renk), np.maximum(kol * 1., (v > .355) * smooth(.004, -.004, o - .012 - np.clip(v - .80, 0, 1) * .62)))
def _kusak(C, u, v, boya, renkler=('#f6efe0', '#14202b', '#f6efe0')):
    for i, r in enumerate(renkler): C = boya(C, hexs(r), _hat(v - .78 + i * .055, .0265, .002) * (v > .355))
    return C
def _kare(C, u, v, boya, renk): x, y = _metre(u, v); a, b = _hat(x % .055 - .0275, .010, .002), _hat(y % .055 - .0275, .010, .002); return boya(boya(C, hexs(renk), a * .55), hexs(renk), b * .55)
def _dikey(C, u, v, boya, renk): x, _ = _metre(u, v); return boya(C, hexs(renk), _hat(x % .040 - .020, .0045, .0015))
def _kapsonlu(C, u, v, boya, renk):
    """Kapüşonlu: göğüste ip, önde cep, lastikli etek ve kol ucu."""
    g = v > .355; C = boya(C, [.62] * 3, g * _hat(np.maximum(np.abs(u - .5) / .085, np.abs(v - .475) / .055) - 1, .02, .03) * .8); C = boya(C, [.95, .94, .90], g * _hat(np.abs(u - .5) - .026, .0022, .0012) * (v > .80) * (v < .93)); return C * (1 - .12 * ((v < .395) & g | (v < .035)) * (np.sin(u * 2 * np.pi * 60) > 0))[..., None]
def _tulum(C, u, v, boya, renk):
    """Çizgili kazağın üstünde askılı tulum."""
    y = v * 15; C = boya(C, hexs('#24446e'), smooth(.40, .44, np.abs((v - .36) * 15 % 1 - .5)) * (v > .355) + (v < .305) * smooth(.40, .44, np.abs(y % 1 - .5))); o = np.minimum(np.abs(u - .5), .5 - np.abs(u - .5)); on = np.abs(u - .5) < .25; g = (v > .355) * np.maximum(smooth(.003, -.003, v - .545), np.maximum(on * smooth(.004, -.004, np.abs(u - .5) - .105) * smooth(.003, -.003, v - .775), _hat(o - .085, .016, .002) * (v > .54))); C = boya(C, hexs(renk), g); return boya(C, hexs('#d9b45a'), smooth(1.2, .8, np.hypot((np.abs(u - .5) - .085) * 256, (v - .755) * 224) / 3.2) * on)
def _ceket(C, u, v, boya, renk):
    """Kumaş ceket: yaka dönüşü, gömlek, kravat; önde iki düğme."""
    a = np.abs(u - .5); g = v > .355; V = .055 * np.clip((v - .62) / .30, 0, 1) ** .8; ic = g * (v > .62) * smooth(.002, -.002, a - V); C = boya(C, hexs('#f3efe6'), ic); C = boya(C, hexs(renk), ic * smooth(.002, -.002, a - .011 - .004 * (v < .90))); L = g * (v > .62) * (a < V + .034 * np.clip((v - .60) / .16, 0, 1)) * (1 - ic); C = C * (1 - .13 * L * smooth(.0, .004, a - V))[..., None] * (1 + .10 * g * _hat(a - V - .034 * np.clip((v - .60) / .16, 0, 1), .001, .002) * (v > .63))[..., None]
    C = C * (1 - .45 * g * _hat(u - .505, .0008, .0018) * (v < .62))[..., None]; b = 0
    for y in (.60, .50): b = np.maximum(b, smooth(3., 2., np.hypot((u - .517) * 256, (v - y) * 224)) * g)
    C = boya(C, [.12, .10, .09], b); return C * (1 - .30 * g * _hat(np.maximum(np.abs(a - .125) / .045, np.abs(v - .49) / .012) - 1, .05, .10))[..., None]
def _gorevli(C, u, v, boya, renk):
    """Yarış görevlisinin parlak yeleği: önü fermuarlı, iki enine iki boyuna gümüş şerit; kollar altındaki tişörtün."""
    a = np.minimum(np.abs(u - .5), .5 - np.abs(u - .5)); g = v > .355; C = boya(C, hexs(renk), 1. * (v < .305)); s = g * np.maximum(np.maximum(_hat(v - .455, .017, .002), _hat(v - .62, .017, .002)), _hat(a - .115, .012, .002) * (v > .62)); C = boya(C, [.98, .92, .30], g * np.clip(np.maximum(np.maximum(_hat(v - .455, .028, .002), _hat(v - .62, .028, .002)), _hat(a - .115, .019, .002) * (v > .62)), 0, 1)); C = boya(C, [.86, .88, .90], s); return boya(C, [.25, .25, .27], g * _hat(u - .5, .002, .0015))
def _foto(C, u, v, boya, renk):
    """Fotoğrafçı yeleği: dört cep, açık önünde tişört, kollar tişörtün."""
    a = np.abs(u - .5); g = v > .355; C = boya(C, hexs(renk), 1. * (v < .305)); C = boya(C, hexs(renk), g * smooth(.003, -.003, a - .020 - .05 * np.clip(v - .72, 0, 1))); d = 0
    for y, b in ((.50, .062), (.735, .040)): m = np.maximum(np.abs(a - .125) / .052, np.abs(v - y) / b); d = np.maximum(d, _hat(m - 1, .02, .035)); d = np.maximum(d, (m < 1) * _hat(v - y - b * .5, .002, .003))
    C = C * (1 - .38 * g * d)[..., None]; return boya(C, [.98, .55, .16], g * _hat(v - .865, .006, .0015) * (a > .06) * (a < .2))
def _yerel(C, u, v, boya, renk):
    """Sahil kasabasının bayram yeleği: beyaz gömlek üstünde işlemeli koyu yelek, belde kuşak."""
    a = np.abs(u - .5); g = v > .355; ac = .035 + .045 * np.clip((v - .50) / .4, 0, 1); C = boya(C, hexs('#f7f2e6'), 1. * (v < .305)); ic = g * smooth(.002, -.002, a - ac); C = boya(C, hexs('#f7f2e6'), ic); C = boya(C, hexs(renk), g * _hat(a - ac - .012, .0045, .0015)); k = a - ac - .040; C = boya(C, hexs(renk), g * (a < .23) * smooth(1.15, .85, np.hypot(k * 256, ((v * 14 + .5) % 1 - .5) * 16) / 3.4) * (v > .47)); C = boya(C, hexs('#ffd25a'), g * (a < .23) * smooth(1.2, .8, np.hypot(k * 256, ((v * 14) % 1 - .5) * 16) / 1.9) * (v > .47)); b = g * smooth(.003, -.003, v - .455); return boya(C, hexs(renk) * (1 - .22 * (np.sin(v * 420) > .3))[..., None], b)
def _yerelk(C, u, v, boya, renk):
    """Aynı kasabanın kadın gömleği: beyaz, yakada ve kol ucunda renkli işleme, önde bağcıklı korsaj."""
    a = np.abs(u - .5); g = v > .355; ko = g * smooth(.003, -.003, v - .70 - .05 * np.cos(np.clip(a / .25, 0, 1) * np.pi)); C = boya(C, hexs(renk), ko)
    for y in np.linspace(.47, .68, 5): C = boya(C, hexs('#f7f2e6'), ko * _hat(np.abs(v - y) - (a - .0) * .8 + .008, .0025, .0015) * (a < .030))
    z = np.maximum(_hat(v - .885, .012, .002) * g, _hat(v - .050, .022, .003)); C = boya(C, hexs('#d8452f'), z); return boya(C, hexs('#ffd25a'), z * (np.abs(u * 40 % 1 - .5) < .22))
DESEN = {'cicek': lambda C, u, v, b, r: _cicek(C, u, v, b, ['#1773b8', '#1f8a83', '#5aa0d0'], .062, .125), 'cicek2': lambda C, u, v, b, r: _cicek(C, u, v, b, ['#fff2d0', '#1f8a83', '#d8352f'], .070, .140, tohum=5), 'cicek3': lambda C, u, v, b, r: _cicek(C, u, v, b, ['#c72a78', '#1747a6', '#e2557f'], .054, .112, tohum=8), 'simsek': lambda C, u, v, b, r: _simsek(C, u, v, b, '#14202b'), 'reglan': lambda C, u, v, b, r: _reglan(C, u, v, b, '#f6efe0'), 'reglan2': lambda C, u, v, b, r: _kapsonlu(_reglan(C, u, v, b, '#2a2e36'), u, v, b, r), 'kusak': lambda C, u, v, b, r: _kusak(C, u, v, b),
         'kare': lambda C, u, v, b, r: _kare(C, u, v, b, '#8a2a22'), 'dikey': lambda C, u, v, b, r: _dikey(C, u, v, b, '#5f8fb4'), 'kapsonlu': _kapsonlu, 'tulum': _tulum, 'ceket': _ceket, 'gorevli': _gorevli, 'foto': _foto, 'yerel': _yerel, 'yerelk': _yerelk}
# ---- eşyanın karosu: 32 noktalık hücreler
HUCRE_AD = ['siyah', 'beyaz', 'turkuaz', 'pirasa', 'tahta', 'celik', 'pirinc', 'deri', 'kirmizi', 'turuncu', 'lacivert', 'ekran', 'orgu', 'ekmek', 'top', 'kova', 'balik', 'dama', 'tepsi', 'somun', 'mercek', 'cam', 'hasir', 'kurdele']
HUCRE = {a: ((i % 6 + .06) / 6, 1 - (i // 6 + .94) / 4, (i % 6 + .94) / 6, 1 - (i // 6 + .06) / 4) for i, a in enumerate(HUCRE_AD)}
def esya(w=192, h=128):
    u, v = _uv(32, 32); D = lambda r: np.tile(hexs(r), (32, 32, 1)); kar = lambda C, r, a: C * (1 - np.clip(a, 0, 1)[..., None]) + hexs(r) * np.clip(a, 0, 1)[..., None]; T = {a: D(r) for a, r in dict(siyah='#202225', beyaz='#fbf9f3', turkuaz='#2b7d78', pirasa='#eef0dd', tahta='#7d5330', celik='#c3c8cc', pirinc='#ffffff', deri='#8a5a35', kirmizi='#c23b2a', turuncu='#d9622c', lacivert='#2c3a52', ekran='#1a1b1e', orgu='#e9d3a0', ekmek='#c98a45', top='#f5f2ea', kova='#1c78bd', balik='#a9bcc6', dama='#ffffff', tepsi='#96633c', somun='#c9843f', mercek='#f0ede6', cam='#26282c', hasir='#e6cf98', kurdele='#ffffff').items()}
    T['pirasa'] = kar(T['pirasa'], '#4a8a3c', smooth(.35, .85, v)); T['ekran'] = kar(T['ekran'], '#8fc0d8', smooth(.46, .42, np.abs(u - .5)) * smooth(.46, .43, np.abs(v - .5))); T['orgu'] = kar(kar(T['orgu'], '#d9552c', _hat(v - .60, .10, .02)), '#2b7d78', _hat(v - .30, .07, .02)) * (.93 + .07 * np.sign(np.sin(u * 50) * np.sin(v * 50)))[..., None]; T['ekmek'] = kar(T['ekmek'], '#f0d8a0', _hat((v * 4) % 1 - .5, .08, .06) * (np.abs(u - .5) < .3)); t = np.hypot(((u * 5 + .5 * (v > .5)) % 1 - .5) * 1.15, (np.abs(v - .5) - .17) * 3.2); T['top'] = kar(T['top'], '#1c1d20', smooth(.36, .28, t) + (v < .07) + (v > .93)); T['kova'] = kar(T['kova'], '#dfe8ec', _hat(v - .45, .03, .02)); T['kova'][v > .76] = hexs('#6f98a8'); T['balik'] = kar(T['balik'], '#5f7480', smooth(.55, .8, u)); T['dama'] = kar(T['dama'], '#15181c', ((np.floor(u * 3) + np.floor(v * 4)) % 2) * 1.); T['tepsi'] *= (.94 + .06 * np.sin(u * 60))[..., None]
    T['somun'] = kar(T['somun'], '#f3dca8', _hat((u * 7) % 1 - .5, .09, .07) * (v > .4) * (v < .9)); T['mercek'] = kar(T['mercek'], '#1a1b1e', _hat(v - .20, .03, .01) + _hat(v - .52, .03, .01) + (v > .80)); T['cam'] = kar(T['cam'], '#7fa8c0', smooth(.72, .85, v)); T['hasir'] = T['hasir'] * (.94 + .06 * np.sign(np.sin(u * 100) * np.sin(v * 80)))[..., None]
    im = np.zeros((h, w, 3))
    for i, a in enumerate(HUCRE_AD): im[(i // 6) * 32:(i // 6 + 1) * 32, (i % 6) * 32:(i % 6 + 1) * 32] = T[a]
    return np.clip(im, 0, 1)
def _etekli(f):
    """Desenli etek: pileleri ve ucunun dikişi aynıdır, zemini f boyar."""
    def g(u, v):
        boya = lambda C, r, a: C * (1 - np.clip(a, 0, 1)[..., None]) + np.asarray(r) * np.clip(a, 0, 1)[..., None]; C = f(np.ones(u.shape + (3,)), u, v, boya); sh = 1 + .050 * np.sin(u * 2 * np.pi * 9) * smooth(1., .5, v) - .09 * _hat(v - .035, .002, .004); return np.clip(C * sh[..., None] * .97, 0, 1)
    return g
def _etekcicek(renk, boy, ara, tohum): return _etekli(lambda C, u, v, boya: _cicek(C, u, .36 + v * .64, boya, renk, boy, ara, tohum=tohum))
def _uclu(C, u, v, boya):
    """Kasabanın bayram eteği: ucunda üç renkli kuşak ve baklava işleme."""
    for a, b, r in ((.07, .022, '#d8452f'), (.13, .010, '#ffd25a'), (.215, .030, '#2f7d8a'), (.30, .010, '#ffd25a')): C = boya(C, hexs(r), _hat(v - a, b, .004))
    return boya(C, hexs('#f7f2e6'), (np.abs(u * 24 % 1 - .5) * .05 + np.abs(v - .215) < .020) * 1.)
ALTDESEN = {'etekcicek': _etekcicek(['#1773b8', '#1f8a83', '#5aa0d0'], .062, .125, 3), 'etekcicek2': _etekcicek(['#fff2d0', '#1f8a83', '#d8352f'], .070, .140, 5), 'etekcicek3': _etekcicek(['#c72a78', '#1747a6', '#e2557f'], .054, .112, 8), 'etekyerel': _etekli(_uclu), 'etekbant': _etekli(lambda C, u, v, boya: boya(boya(C, [.55, .55, .6], _hat(v - .10, .020, .004)), [.55, .55, .6], _hat(v - .19, .010, .004)))}
def alt(w=160, h=224, tur='kot', tohum=1):
    """tur: kot, kumas, sort, etek."""
    u, v = _uv(w, h); g = np.random.default_rng(tohum); sh = np.ones((h, w)); b = v < .84
    if tur in ALTDESEN: return ALTDESEN[tur](u, v)
    if tur == 'etek': sh += .055 * np.sin(u * 2 * np.pi * 9) * smooth(1., .5, v) + .03 * np.sin(u * 2 * np.pi * 14 + 1) * smooth(.8, .2, v); sh -= .10 * _hat(v - .035, .002, .004); return np.clip(np.repeat((sh * .97)[..., None], 3, 2), 0, 1)
    if tur == 'kot': on = np.exp(-((u - .28) / .13) ** 2) * b; sh += .13 * on * np.exp(-((v - .60) / .16) ** 2) + .09 * on * np.exp(-((v - .42) / .06) ** 2) - .05; sh += .02 * np.sin((u * w * .7 + v * h) * 1.6)
    K = [(.12, .46, .44, .44, .018, .07), (.10, .41, .42, .395, .016, .07), (.60, .47, .95, .445, .018, .08), (.58, .42, .92, .41, .016, .07), (.15, .10, .5, .07, .018, .07), (.55, .12, .95, .08, .018, .07), (.10, .82, .35, .74, .02, .06), (.55, .80, .85, .76, .02, .05)] if tur != 'sort' else [(.10, .70, .38, .58, .03, .05), (.58, .70, .88, .60, .03, .05), (.2, .3, .5, .26, .03, .05)]
    sh += _kiris(u, v, K) * b + .010 * gaussian_filter(g.normal(size=(h, w)), 8, mode='wrap') / .025; sh -= .13 * b * _hat(u - .52, .0012, .0035) + .10 * _hat(v - .016, .0015, .003) + .10 * (~b) * _hat(np.abs(np.abs(u - .5) - .12) + (v - .84) * .3 - .03, .0015, .004); sh -= .10 * (~b) * _hat(u - .5, .0015, .004); return np.clip(np.repeat((sh * .96)[..., None], 3, 2), 0, 1)
def ten(w=96, h=192):
    """Kol, el ve bacağın teni (rengi yuva 5'ten): eklemler ılık, parmak araları çizgi."""
    u, v = _uv(w, h); C = np.ones((h, w, 3)); a = u / .8; C *= (1 - .05 * np.exp(-((v - .70) / .035) ** 2) * (np.abs(a - .75) < .2))[..., None]; el = v < .40; q = 1 - v / .40; par = smooth(.52, .60, q) * el * (u < .80)
    for x in (.30, .50, .70) : pass
    for x in (.125 * .9, .0, -.125 * .9):
        for o in (.0, .5, 1.): C *= 1 - par[..., None] * (np.array([.34, .46, .50]) * (_hat(a - o - x, .004, .018))[..., None])
    C *= 1 - (el * smooth(.45, .55, q) * .10)[..., None] * [.2, 1, 1]; t = el * smooth(.90, .93, q) * smooth(.99, .96, q) * (np.abs(a - .5) < .19) * (np.abs(((a - .5) / .125 + .5) % 1 - .5) < .30); C = C * (1 - .5 * t[..., None]) + np.array([1.08, .98, .96]) * .5 * t[..., None]; return np.clip(C * .97, 0, 1)
def ayak(w=128, h=96, renk='#e9e6df', taban='#f7f5ef', bag='#ffffff', corap='#f3f1ec', tur='spor'):
    """v 0-0,3 taban, üstü saya. u (karonun 0-0,6'sı): 0 topuk, 0,3 burun. Sağdaki şerit çoraptır."""
    u, v = _uv(w, h); a = u / .60; r, t = hexs(renk), hexs(taban); C = np.where((v < .30)[..., None], t, r) * np.ones((h, w, 1)); s = v >= .30; C *= (1 - .35 * _hat(v - .30, .006, .016))[..., None]; bur = np.exp(-((a - .5) / .16) ** 2)
    if tur == 'spor':
        C = np.where((s & (np.abs(a - .5) < .20) & (v < .55))[..., None], r * .93 + .05, C)
        for y in (.66, .75, .84, .92): m = _hat(v - y, .012, .012) * (np.abs(a - .5) < .11) * s; C = C * (1 - m[..., None]) + hexs(bag) * m[..., None]
        y = smooth(.03, .0, np.abs(np.abs(a - .5) - .27 - (v - .6) * .25)) * s * (v > .36) * (v < .80); C = C * (1 - y[..., None] * .8) + hexs(bag) * y[..., None] * .8
    if tur == 'deri': C = C * (1 + .20 * bur * s * np.exp(-((v - .48) / .09) ** 2))[..., None]; C *= (1 - .3 * _hat(np.abs(a - .5) - .16 - (v - .6) * .1, .006, .012) * s * (v > .5))[..., None]
    C[(v < .12)] *= .45; C = np.where((u > .605)[..., None], hexs(corap), C); return np.clip(C, 0, 1)
def hasir(w=96, h=96):
    """Hasır şapka: örgü sıraları, koyu kurdele (kendi renginde)."""
    u, v = _uv(w, h); C = hexs('#e3c98c') * (1 + .06 * np.sin(v * 2 * np.pi * 16) + .05 * np.sign(np.sin(u * 2 * np.pi * 24) * np.sin(v * 2 * np.pi * 16)))[..., None]; m = (v > .12) & (v < .30); return np.where(m[..., None], hexs('#2f4a66') * (1 - .1 * _hat(v - .21, .01, .02))[..., None], C)
def ortu(w=96, h=96):
    """Başörtüsü: yuvanın renginde, kenarında ince işleme, seyrek nokta."""
    u, v = _uv(w, h); C = np.ones((h, w, 3)) * (1 - .07 * np.sin(u * 2 * np.pi * 5 + v * 4) * smooth(.9, .3, v))[..., None]; r = np.hypot((u * 14 + .5 * (np.floor(v * 9) % 2)) % 1 - .5, ((v * 9) % 1 - .5) * 1.2); C = C * (1 - .30 * smooth(.20, .12, r) * (v > .16))[..., None]; return np.clip(C * (1 - .28 * _hat(v - .10, .018, .01))[..., None], 0, 1)
def baslik(w=96, h=96):
    """Kasket, bere, şapka: dilim dikişleri, alt bant."""
    u, v = _uv(w, h); sh = np.ones((h, w)) - .09 * _hat((u * 6) % 1 - .5, .012, .03) * (v > .14) - .12 * _hat(v - .13, .006, .015) - .06 * (v < .02); return np.clip(np.repeat((sh * .97)[..., None], 3, 2), 0, 1)
def duz(renk, w=8, h=8): return np.tile(hexs(renk), (h, w, 1))
def cam(w=32, h=32): u, v = _uv(w, h); a = smooth(.30, .75, v + (u - .5) * .3); return hexs('#15181c') * (1 - a[..., None]) + hexs('#5a6b78') * a[..., None]
