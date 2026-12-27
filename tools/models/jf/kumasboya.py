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
    sh = np.ones((h, w)); K = [(.30 + a, .80, .40 + b, .66, .022, .055) for a, b in ((0, 0), (-.02, -.03))] + [(1 - .30 - a, .80, .60 - b, .66, .022, .055) for a, b in ((0, 0), (-.02, -.03))] + [(.36, .50, .46, .47, .018, .05), (.64, .49, .54, .455, .018, .05), (.42, .425, .54, .41, .016, .04), (.27, .58, .33, .52, .018, .05), (.73, .58, .67, .52, .018, .05), (.05, .62, .18, .58, .02, .05), (.95, .62, .82, .58, .02, .05), (.03, .50, .15, .47, .02, .05), (.97, .50, .85, .47, .02, .05)] + [(.10, .20, .34, .15, .020, .055), (.62, .22, .90, .16, .020, .055), (.40, .11, .62, .08, .018, .05)]
    sh += _kiris(u, v, K) + .010 * gaussian_filter(g.normal(size=(h, w)), (9, 9), mode='wrap') / .022; sh -= .10 * _hat(v - .372, .0015, .0025) * govde + .10 * kol * _hat(v - .022, .0018, .0025) + .10 * kol * smooth(.285, .30, v)
    if tur in ('gomlek', 'hirka'):
        sh -= .16 * _hat(u - .515, .0008, .0018) * govde + .05 * _hat(u - .485, .0008, .0018) * govde; C = np.array(C)
        for y in np.linspace(.42, .90, 6): r = np.hypot((u - .5) * w, (v - y) * h); C = boya(C, [.96, .95, .92] if tur == 'gomlek' else [.25, .2, .16], smooth(2.6, 1.8, r)); sh -= .15 * smooth(1.2, .4, np.abs(r - 2.8)) * (r < 5)
        for x in ((.335, .345), ): m = (np.abs(u - .60) < .045) & (np.abs(v - .775) < .040); e = _hat(np.maximum(np.abs(u - .60) / .045, np.abs(v - .775) / .040) - 1, .02, .03); sh -= .11 * e
    if tur in ('tisort', 'forma', 'cizgili'): sh -= .05 * smooth(.31, .33, v) * smooth(.36, .345, v)
    return np.clip(C * sh[..., None] * .97, 0, 1)
def alt(w=160, h=224, tur='kot', tohum=1):
    """tur: kot, kumas, sort, etek."""
    u, v = _uv(w, h); g = np.random.default_rng(tohum); sh = np.ones((h, w)); b = v < .84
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
def baslik(w=96, h=96):
    """Kasket, bere, şapka: dilim dikişleri, alt bant."""
    u, v = _uv(w, h); sh = np.ones((h, w)) - .09 * _hat((u * 6) % 1 - .5, .012, .03) * (v > .14) - .12 * _hat(v - .13, .006, .015) - .06 * (v < .02); return np.clip(np.repeat((sh * .97)[..., None], 3, 2), 0, 1)
def duz(renk, w=8, h=8): return np.tile(hexs(renk), (h, w, 1))
def cam(w=32, h=32): u, v = _uv(w, h); a = smooth(.30, .75, v + (u - .5) * .3); return hexs('#15181c') * (1 - a[..., None]) + hexs('#5a6b78') * a[..., None]
