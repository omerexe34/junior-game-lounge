"""Yarışın seyircileri: on beden (halk_kisi.py ile aynı kurallar). Hepsi gülümser ya da bağırır; elindeki eşya ön kola bağlıdır. Hangi renkle, hangi tavırla durdukları: src/world/crowd-looks.js."""
import numpy as np
from halk import *
from halk_kisi import ACIK, ayakkabi, dele, dipte, gul, parca, sapkali, ustten, ustune, yuzacik, UN, UZUN
import halk_esya as E
from jf import insan as I, mesh as M

def sevinc(ac=.35, kas=.35): return {**ACIK, UN + 'mouth-open': ac, UN + 'mouth-corner-puller': 1., UN + 'mouth-part-later': .15 + ac, UN + 'eyebrows-left-up': kas, UN + 'eyebrows-right-up': kas, UN + 'eye-left-slit': .1, UN + 'eye-right-slit': .1}
def takim(b, f, ust, alt, tur='_solid'):
    """Hazır takımın üst ve alt parçaları (bele göre ayrılır) -> (üst, alt, örtülen köşeler)."""
    bel = b.pivots()[0][1] + .02; im = gri(doku(f, tur)); al = gri(doku(f, '_dye'), .85) if tur == '_solid' else im
    G, d = giy(b, f, lambda c, y: {'grup': 'ust', 'img': im, 'slot': UST, **ust} if y > bel else {'grup': 'alt', 'img': al, 'slot': ALT, **alt})
    u = [g for g in G if g.grup == 'ust']; a = [g for g in G if g.grup == 'alt']; return u, a, d

# ---- forma desenleri: zemin beyazdır, ana rengi köşe verir
def reglan(b, renk, yaka=True):
    """Kolları ayrı renk forma."""
    x = b.pivots()[3][0] - .012; c = hexc(renk); y = b.joint('neck01')[1] - .035
    def f(p, n, uv, rgb): m = np.abs(p[:, 0]) > x - .55 * np.clip(p[:, 1] - b.pivots()[3][1] + .02, -.3, .1); m |= yaka & (p[:, 1] > y) & (np.abs(p[:, 0]) < .085); return np.where(m[:, None], c * rgb.mean(1, keepdims=True) / .93, rgb)
    return f
def kusak(b, renkler, y0=-.10, h=.045):
    """Göğüste yatay kuşaklar."""
    y = b.pivots()[3][1] + y0; C = np.array([hexc(r) for r in renkler])
    def f(p, n, uv, rgb): i = np.floor((y - p[:, 1]) / h).astype(int); m = (i >= 0) & (i < len(C)); return np.where(m[:, None], C[np.clip(i, 0, len(C) - 1)] * rgb.mean(1, keepdims=True) / .93, rgb)
    return f
def simsek(b, renk, boy=.10):
    """Göğüste baskı: eğik üç basamak ve üstünde teker."""
    c = b.pivots()[3] * [0, 1, 0] + [0, -.13 * boy / .10, 0]; r = hexc(renk)
    def f(p, n, uv, rgb):
        x, y = -(p[:, 0] - c[0]) / boy, (p[:, 1] - c[1]) / boy; q = np.hypot(x - .15, y - .55); m = (np.abs(q - .34) < .075) | (q < .07); s = np.floor(x * 2 + 2); m |= (np.abs(x) < 1) & (y < -.05 - .22 * (s - 1)) & (y > -.32 - .22 * (s - 1)); m &= n[:, 2] > .25
        return np.where(m[:, None], r, rgb)
    return f

# ---- eldekiler
def _elde(b, s):
    e = '.LR'[s + 1]; j = lambda n: b.joint(n + '.' + e); a = unit(j('finger3-1') - j('wrist')); u = j('finger2-1') - j('finger5-1'); u = unit(u - a * (u @ a)); n = np.cross(a, u); n = unit(n) * np.sign(n[0]) * (2 * s - 1); return j('finger3-1') + a * .012 + n * .022, a, u, n, kem(foreR=1) if s else kem(foreL=1)
def flama(b, s=1, boy=.56):
    """Sapı yumrukta duran yarış flaması: gövdesi boyanır (EK), ucu damalıdır."""
    c, a, u, n, w = _elde(b, s); d = unit(u * .78 + a * .62); e = unit(np.cross(n, d)); e = e if e @ u < 0 else -e; P0, P1 = c - d * .07, c + d * boy; L, H = .40, .25; X = []; T = []; nx, ny = 11, 5
    for i in range(nx):
        for k in range(ny): x = i / (nx - 1); X.append(P1 - d * (H * k / (ny - 1) + .01 + x * .05) + e * (x * L) + n * (.030 * np.sin(x * 7.5 + k * .35) * min(1, x * 2.2)))
    for i in range(nx - 1):
        for k in range(ny - 1): q = i * ny + k; T += [[q, q + ny, q + 1], [q + 1, q + ny, q + ny + 1]]
    X, T = np.array(X), np.array(T); N = normals(X, T); f = lambda p, nn, uv, rgb: np.where(((np.floor(((p - P1) @ e) / (L / 8)) + np.floor(((P1 - p) @ d) / .0625)) % 2 > 0)[:, None], hexc('#15181c'), hexc('#ffffff')); uc = X[T].mean(1) @ e > P1 @ e + L * .7; out = [tek(M.rod(P0, P1, .0085, .0075, seg=6), w, 'ince', '#e9dcc0', parlak=.1)]
    for q, o in ((~uc, dict(slot=EK)), (uc, dict(boya=f))):  # ucu damalı, gövdesi boyanır
        for y in (1, -1): out.append(tek((X + N * .001 * y, N * y, T[q][:, ::y]), w, 'flama', '#ffffff', parlak=.1, **o))
    return out
def can(b, s=1):
    """İnek çanı: sapı yumrukta, ağzı serçe parmağın altında."""
    c, a, u, n, w = _elde(b, s); d = -u; o = c + d * .055; prof = [(.0, 0), (.026, .002), (.034, .012), (.046, .085), (.050, .092), (.044, .090), (.030, .02), (.0, .016)]; return [tek(M.lathe(prof, o, d, 12), w, 'elde', '#f0b428', slot=EK, parlak=.75, boya=lambda p, nn, uv, rgb: np.ones((len(p), 3)) * np.where(np.abs((p - o) @ d - .072) < .005, .62, 1.)[:, None]), tek(M.rod(c - d * .045, o + d * .004, .012, .012, seg=6), w, 'ince', '#4a2f1c', parlak=.2), tek(M.rod(o + d * .05, o + d * .108, .007, .011, seg=6), w, 'ince', '#3a3d42', parlak=.5)]
def objektif(b):
    """Yüzün önünde duran gövde ve uzun beyaz mercek (başla birlikte döner)."""
    e = b.joint('eye.L'); c = np.array([0, e[1] - .012, e[2] + .062]); h = kem(head=1); g = kati(S.union(_kutu(c, [.072, .048, .034], .012), _kutu(c + [0, .050, -.004], [.026, .020, .026], .008), k=.008), .004, 1); v, n, t = g
    return [tek(g, h, 'kamera', '#1b1c1f', parlak=.4), tek(M.lathe([(.036, 0), (.040, .02), (.040, .10), (.046, .12), (.046, .22), (.056, .25), (.056, .30), (.050, .302), (.0, .285)], c + [0, -.004, .030], [0, 0, 1], 14), h, 'kamera', '#efece4', parlak=.5, boya=lambda p, nn, uv, rgb: (lambda z: np.where(((z > .275) | (np.abs(z - .11) < .010) | (np.abs(z - .06) < .012))[:, None], hexc('#1a1b1e'), hexc('#f0ede6')))(p[:, 2] - c[2] - .030))]
_kutu = E._kutu


def s_genc():
    b = I.Beden(boy=1.81, sex=1, age=.44, muscle=.58, weight=.42, height=.6, race=(('african', 1.),), omuz=.12, extra={**sevinc(.45), 'head/head-oval': .2})
    U, A, d1 = takim(b, 'outfit_male_casualsuit04', dict(boya=reglan(b, '#ffffff')), {}); U[0].boya = simsek(b, '#14202b'); Y, d2 = ayakkabi(b, '05'); s, _ = sac(b, 'afro01', kes=yuzacik(b, .040, .070)); ustune(U[0], A[0])
    return b, [*ten(b, 'young_african_male', dele(d1, d2), kas='eyebrow012', kasrenk='#17100c', ton=(1.16, 1.10, 1.06)), *U, *A, *Y, *s, *disler(b)], {'butce': SB, 'renk': {UST: '#ffb21c', ALT: '#3d5678', SAC: '#2a201b'}}
def s_kizil():
    b = I.Beden(boy=1.69, sex=0, age=.44, muscle=.55, weight=.44, height=.5, race=(('caucasian', 1.),), extra={**sevinc(.40), 'mouth/mouth-scale-horiz-incr': .2})
    U, A, d1 = takim(b, 'outfit_female_casualsuit02', dict(boya=reglan(b, '#f6efe0')), {}); Y, d2 = ayakkabi(b, '05', corap='#fbf7ee'); s, _ = sac(b, 'long01', kes=yuzacik(b, .040, .058)); ustune(U[0], A[0])
    return b, [*ten(b, 'young_caucasian_female', dele(ustten(b, d1, .30), d2), kas='eyebrow002', kasrenk='#8a4a22', goz='green', ton=(1.06, .98, .95)), *U, *A, *Y, *s, *disler(b)], {'butce': {**SB, 'kol': 340, 'alt': 160, 'sac': 330}, 'renk': {UST: '#1f8a83', ALT: '#5b7ba3', SAC: '#b8501f'}}
def s_baba():
    b = I.Beden(boy=1.80, sex=1, age=.60, muscle=.60, weight=.60, height=.6, race=(('caucasian', .8), ('asian', .2)), extra={**sevinc(.15, .3), 'head/head-square': .3})
    U, A, d1 = takim(b, 'outfit_male_casualsuit04', dict(boya=kusak(b, ['#f6efe0', '#14202b', '#f6efe0'])), {}); H = E.sort(b, A[0]); Y, d2 = ayakkabi(b, '05', corap='#e9e6df'); s, _ = sac(b, 'short01', kes=sapkali(b)); ustune(U[0], H[0])
    return b, [*ten(b, 'middleage_caucasian_male', dele(ustten(b, d1, .085), d2), kas='eyebrow009', boya=E.sakalboya(b, '#3a2618', .85)), *U, *H, *Y, *s, *E.sakal(b, uzun=.009, boy=.006), *E.kep(b), *disler(b)], {'butce': {**SB, 'sac': 90, 'alt': 200, 'kol': 280, 'sakal': 110}, 'renk': {UST: '#d8352f', ALT: '#4a5058', SAC: '#4a3020', EK: '#14202b'}}
def s_bebe():
    b = I.Beden(boy=1.02, sex=.6, age=.10, muscle=.5, weight=.52, height=.5, race=(('caucasian', .8), ('asian', .2)), bas=1.16, adim=.055, extra={**sevinc(.45), 'cheek/l-cheek-volume-incr': .6, 'cheek/r-cheek-volume-incr': .6})
    U, A, d1 = takim(b, 'outfit_male_casualsuit04', dict(boya=E.cizgi('#1747a6', '#ffffff', .040, .42)), {}); H = E.sort(b, A[0], diz=.035); Y, d2 = ayakkabi(b, '06', corap='#f4f1e8'); s, _ = sac(b, 'short01', kes=sapkali(b)); ustune(U[0], H[0])
    return b, [*ten(b, 'young_caucasian_male', dele(ustten(b, d1, .060), d2), kas='eyebrow001', kasguc=.6), *U, *H, *Y, *s, *E.kep(b), *disler(b)], {'butce': {**SB, 'bas': 480, 'ust': 280, 'el': 160, 'sac': 80, 'alt': 160, 'kol': 220, 'ayak': 140, 'baslik': 130}, 'renk': {UST: '#ffffff', ALT: '#c9b48a', SAC: '#8a5a30', EK: '#ffb21c'}}
def s_anne():
    b = I.Beden(boy=1.64, parmak=(.5, .45), sex=0, age=.60, muscle=.5, weight=.50, height=.5, race=(('asian', 1.),), extra=sevinc(.15, .3))
    U, A, d1 = takim(b, 'outfit_female_casualsuit01', dict(boya=E.cizgi('#1c3f73', '#ffffff', .034, .36)), {}); Y, d2 = ayakkabi(b, '05'); s, _ = sac(b, 'toigo_blunt_bob_with_bangs'); ustune(U[0], A[0])
    return b, [*ten(b, 'middleage_asian_female', dele(d1, d2), kas='eyebrow006', kasrenk='#1d1512'), *U, *A, *Y, *s, *E.telefon(b), *disler(b)], {'butce': {**SB, 'sac': 280, 'kol': 260, 'elde': 12}, 'renk': {UST: '#fbf7ee', ALT: '#c25a3a', SAC: '#231814'}}
def s_dayi():
    b = I.Beden(boy=1.74, kol=.16, parmak=(.6, 1.5), sex=1, age=.76, muscle=.5, weight=.90, height=.5, race=(('caucasian', .6), ('african', .4)), extra={**sevinc(.35), 'stomach/stomach-pregnant-incr': .35, 'head/head-round': .4, 'nose/nose-volume-incr': .3})
    U, A, d1 = takim(b, 'outfit_male_casualsuit04', {}, {}); g = U[0]; g.boya = E.cicekli(g.V, g.T, '#ffffff', ['#ffb21c', '#f6efe0', '#1f8a83'], seed=11, boy=.030, ara=.075, dal='#2f6350'); H = E.sort(b, A[0]); Y, d2 = ayakkabi(b, '01', .8, corap='#f4f1e8'); s, _ = sac(b, 'short04', kes=sapkali(b, .02)); ustune(g, H[0])
    return b, [*ten(b, 'middleage_african_male', dele(ustten(b, d1, .085), d2), kas='eyebrow009', kasrenk='#3a322c', ton=(1.25, 1.18, 1.12)), *U, *H, *Y, *s, *E.hasir(b, genis=.075, serit='#c8302a'), *can(b), *E.biyik(b, en=.032, kalin=.0075, renk='#5a5048'), *disler(b)], {'butce': {**SB, 'sac': 90, 'alt': 220, 'kol': 300, 'elde': 90, 'biyik': 40}, 'renk': {UST: '#ff8f6b', ALT: '#e0d3b4', SAC: '#5a5048', EK: '#f0b428'}}
def s_nine():
    b = I.Beden(boy=1.60, kol=.15, parmak=(.6, 1.5), sex=0, age=.86, muscle=.5, weight=.58, height=.5, race=(('caucasian', 1.),), extra={**sevinc(.30), 'head/head-round': .3, 'cheek/l-cheek-volume-incr': .3, 'cheek/r-cheek-volume-incr': .3})
    G, d1 = parca(b, 'outfit_male_casualsuit03', {0: dict(grup='ust', slot=UST), 1: dict(grup='alt', slot=ALT)}); Y, d2 = ayakkabi(b, '05'); s, _ = sac(b, 'bob02', kes=yuzacik(b, .036, .060)); ustune(*G)
    return b, [*ten(b, 'old_caucasian_female', dele(d1, d2), kas='eyebrow001', kasrenk='#8a8078', goz='lightblue'), *G, *Y, *s, *E.gozluk(b, cerceve='#c8302a', seffaf=True, yuvarlak=1), *flama(b), *disler(b)], {'butce': {**SB, **UZUN, 'sac': 220, 'gozluk': 80}, 'renk': {UST: '#e86aa6', ALT: '#f0e8da', SAC: '#e8e4da', EK: '#1747a6'}}
def s_ergen():
    b = I.Beden(boy=1.66, sex=1, age=.33, muscle=.48, weight=.40, height=.5, race=(('caucasian', .5), ('asian', .5)), bas=1.06, extra=sevinc(.2, .2))
    U, A, d1 = takim(b, 'outfit_male_casualsuit02', dict(boya=reglan(b, '#23262b')), {}); Y, d2 = ayakkabi(b, '05'); s, _ = sac(b, 'short03', kes=sapkali(b, .004)); ustune(U[0], A[0])
    return b, [*ten(b, 'young_asian_male', dele(d1, d2), kas='eyebrow012', kasrenk='#1d1512'), *U, *A, *Y, *s, *E.kep(b, ters=True), *E.kulaklik(b), *disler(b)], {'butce': {**SB, **UZUN, 'sac': 170}, 'renk': {UST: '#7fb4d8', ALT: '#3a3f46', SAC: '#231814', EK: '#d8352f'}}
def s_ergenK():
    b = I.Beden(boy=1.58, sex=0, age=.30, muscle=.5, weight=.42, height=.5, race=(('african', .5), ('caucasian', .5)), bas=1.06, extra=sevinc(.45))
    U, A, d1 = takim(b, 'outfit_female_casualsuit01', dict(boya=simsek(b, '#e2557f', .085)), {}); H = E.sort(b, A[0], diz=.12, genis=1.); Y, d2 = ayakkabi(b, '05', corap='#fbf7ee'); s, _ = sac(b, 'ponytail01'); ustune(U[0], H[0])
    return b, [*ten(b, 'young_african_female', dele(ustten(b, d1, .16), d2), kas='eyebrow002', kasrenk='#1d1512', ton=(1.30, 1.24, 1.18)), *U, *H, *Y, *s, *disler(b)], {'butce': {**SB, 'kol': 320, 'alt': 200}, 'renk': {UST: '#fbf7ee', ALT: '#5b3f8c', SAC: '#3a241a'}}
def s_foto():
    b = I.Beden(boy=1.78, sex=1, age=.55, muscle=.55, weight=.50, height=.5, race=(('caucasian', 1.),), parmak=(.9, .9), extra=gul(.3))
    G, d1 = parca(b, 'outfit_male_casualsuit03', {0: dict(grup='ust', slot=UST), 1: dict(grup='alt', slot=ALT)}); Y, d2 = ayakkabi(b, '05'); s, _ = sac(b, 'short02', kes=yuzacik(b, .036)); y = E.yelek(b, G[0], v=.13); ustune(*G)
    return b, [*ten(b, 'young_caucasian_male', dele(d1, d2), kas='eyebrow012', boya=E.sakalboya(b, '#5a3a22', .8)), *G, *Y, *s, *y, *objektif(b)], {'butce': {**SB, **UZUN, 'kamera': 240, 'yelek': 200}, 'renk': {UST: '#5a6470', ALT: '#2e333b', SAC: '#7a4f2a', EK: '#ff7a1a'}}

SB = {'bas': 640, 'el': 260, 'ust': 460, 'alt': 360, 'sac': 220, 'ayak': 200, 'baslik': 170, 'flama': 160, 'ince': 24}  # seyircinin yakın kademesi
SEYIRCI = {f.__name__: f for f in (s_genc, s_kizil, s_baba, s_bebe, s_anne, s_dayi, s_nine, s_ergen, s_ergenK, s_foto)}
