"""Kasabalıların tanımları: beden, giysi, saç ve eşyalar. Her işlev (Beden, [Yuksek], bilgi) döner. bilgi: renk (önizleme renkleri), butce (grup -> üçgen)."""
import numpy as np
from halk import *
import halk_esya as E

UN = 'expression/units/caucasian/'
ACIK = {'eyes/l-eye-scale-incr': .4, 'eyes/r-eye-scale-incr': .4}  # göz biraz iri: telefonda bakışı okunur
def gul(k=.35, kas=0.): return {**ACIK, UN + 'mouth-corner-puller': min(1., k * 1.4), UN + 'eye-left-slit': k * .2, UN + 'eye-right-slit': k * .2, UN + 'eyebrows-left-up': kas + .15, UN + 'eyebrows-right-up': kas + .15, UN + 'mouth-compression': k * .2}
def yuz(**k): return {n.replace('__', '/').replace('_', '-'): v for n, v in k.items()}
def cift(n, v): return {n.replace('*', 'l'): v, n.replace('*', 'r'): v}
TR = (('caucasian', .86), ('asian', .09), ('african', .05))

def parca(b, f, plan, gri_=True, k=.93, tur='_solid'):
    """plan: parça no -> Yuksek alanları (img verilmezse giysinin gri dokusu)."""
    ad = f.replace('shoes_', 'outfit_'); im = None
    def sec(c, y):
        nonlocal im; o = plan.get(c)
        if o is None: return None
        if 'img' not in o:
            if im is None:
                try: a = doku(ad, tur)
                except FileNotFoundError: a = doku(ad)
                im = gri(a, k) if gri_ else a
            o = {**o, 'img': im}
        return o
    return giy(b, f, sec)
def ayakboya(Y, sol, renk, taban, bag, deri):
    """Elle boyanan ayakkabı: yerden 1.5-2 cm taban şeridi, üstünde koyu birleşme çizgisi, gövde rengi, spor ayakkabıda burun ve topuk parçası, dört bağcık, koyu ağız."""
    V = np.vstack([g.V for g in Y if np.sign(g.V[:, 0].mean()) == sol]); lo, hi = V.min(0), V.max(0); L = hi[2] - lo[2]; cx = np.median(V[V[:, 2] > lo[2] + .5 * L][:, 0]); c, tb, bg = hexc(renk), hexc(taban), hexc(bag); h = .013 if deri else .021
    def f(p, n, uv, rgb):
        y, z, x = p[:, 1] - lo[1], (p[:, 2] - lo[2]) / L, p[:, 0] - cx; k = lambda m: m[:, None]; o = np.tile(c, (len(p), 1)) * (1 + .10 * n[:, 1:2])
        if not deri: o = np.where(k((z > .86) & (y < .055) | (z < .16) & (y < .060)), np.clip(o * .80 + .02, 0, 1), o); o = np.where(k((np.abs(z - .52 + .9 * (y - .04)) < .035) & (np.abs(n[:, 0]) > .5) & (y > h)), tb, o)  # burun, topuk ve yan şerit
        ust = (n[:, 1] > .30) & (z > .44) & (z < .76) & (np.abs(x) < .024); o = np.where(k(ust), o * .80, o); o = np.where(k(ust & (np.sin((z - .44) / .32 * 4 * 2 * np.pi) > .15) & (np.abs(x) < .021)), bg, o)
        o = np.where(k(y < h), tb, o); o = o * k(1 - .38 * np.exp(-((y - h - .001) / .0032) ** 2)); return np.where(k((n[:, 1] < -.6) & (y < .01)), .25, o) * k(np.clip(.82 + 6 * y, .82, 1))
    return f
SPOR = [('#e9e4d8', '#fbf8f0', '#8a8f96'), ('#2f3b4c', '#f4f0e6', '#f4f0e6'), ('#c8452f', '#f6f1e6', '#fbf7ee'), ('#3f7a6e', '#f4f0e6', '#fbf7ee'), ('#8a8f96', '#ffffff', '#2c3036'), ('#d9a63c', '#fbf7ee', '#4a3a2a')]
def ayakkabi(b, no, ton=1., corap=None, boya=None, renk=None):
    """Ayakkabı (ve istenirse çorap). Çorapsızda bilek teni ayakkabının ağzına kadar kalır. renk: SPOR sırası ya da (gövde, taban, bağcık); 01 ve 04 deri ayakkabıdır."""
    deri = no in ('01', '04'); im = doku('outfit_shoes' + no); Y, d = giy(b, 'shoes_shoes' + no, lambda c, y: {'grup': 'ayak', 'img': np.clip(im * ton, 0, 1), 'parlak': .42 if deri else .16, 'boya': boya} if c < 2 else (None if corap is None else {'grup': 'ayak', 'img': hexc(corap), 'parlak': .05}))
    if boya is None:
        a = renk if isinstance(renk, tuple) else ('#5a3a26' if ton > .75 else '#33241c', '#1d1815', '#1d1512') if deri else SPOR[(int(s_boy(b) * 1000) if renk is None else renk) % len(SPOR)]
        for g in Y[:2]: g.boya = ayakboya(Y[:2], np.sign(g.V[:, 0].mean()), *a, deri)
    if corap is None: d = np.asarray(d, int); V = b.world(b.V[d], b.W[d]); a = b.joint('foot.L'); z = np.vstack([g.V for g in Y]); d = d[V[:, 1] < np.percentile(z[z[:, 2] < a[2] + .02][:, 1], 88) - .012]
    return Y, d
def s_boy(b): return b.joint('head')[1]
def ustten(b, d, y=None):
    """Giysinin sildiği köşelerden yalnız belin üstündekiler (altına şort giyilecekse)."""
    d = np.asarray(d, int); V = b.world(b.V[d], b.W[d]); return d[V[:, 1] > (b.pivots()[8][1] + y if y else b.pivots()[7][1] - .06)]
def sapkali(b, pay=.016, egim=.10):
    """Saçın şapka çizgisi altında kalan bölgesi."""
    k = kafa(b); return lambda p: k['y'] + pay - p[:, 1] - (p[:, 2] - k['z']) * egim
def yuzacik(b, ust=.030, en=.052, sonra=None):
    """Yüzü açık bırakır: göz hizasının ust (m) üstünden aşağısı, önde en (m) yarı eninde kesilir."""
    e = b.joint('eye.L'); h = b.joint('head')
    def f(p): on = smooth(h[2] + .015, h[2] + .045, p[:, 2]); y = e[1] + ust - .5 * np.clip(np.abs(p[:, 0]) - .03, 0, 1) - p[:, 1]; d = np.minimum(y, en - np.abs(p[:, 0])) * 1.; r = -np.where(on > .5, d, -1); return r if sonra is None else np.minimum(r, sonra(p))
    return f
def dipte(b, d):
    """Kafa derisine d (m) kadar yakın saç: at kuyruğu gider, altındaki kalır."""
    V = b.world(b.V[b.used], b.W[b.used]); t = cKDTree(V[V[:, 1] > b.joint('neck01')[1]]); return lambda p: d - t.query(p)[0]
def sok(g, y):
    """Gömleği pantolonun beline sokar: gövdenin y altı kesilir, ucu içeri çekilir; yanda sarkan kollara dokunulmaz."""
    k = g.W[:, 3:7].sum(1) < .5; g.V = g.V - g.N * (.018 * smooth(y + .06, y, g.V[:, 1]) * k)[:, None]; budar(g, np.where(k, g.V[:, 1] - y, 1.)); g.N = normals(g.V, g.T, g.key)
def ustune(a, b, pay=.004):
    """a giysisini b'ye değdiği yerde onun yüzeyinden pay (m) dışarı alır; uzaktaki yeri oynamaz."""
    a.V = a.V + (disla(a.V, a.N, [b], pay) - a.V) * smooth(.05, .03, cKDTree(ornek(b.V, b.T, .01)).query(a.V)[0])[:, None]; a.N = normals(a.V, a.T, a.key)
UZUN = {'kol': 36}  # uzun kollu: tenin yalnız bilek ucu görünür
def dele(*L): return np.unique(np.concatenate([np.asarray(x, int) for x in L])) if L else ()


def delikanli():
    b = I.Beden(boy=1.80, sex=1, age=.47, muscle=.56, weight=.44, height=.6, race=TR, extra={**gul(.30), 'nose/nose-hump-incr': .2, 'chin/chin-width-incr': .2})
    G, d1 = parca(b, 'outfit_male_casualsuit06', {0: dict(grup='ust', slot=UST), 1: dict(grup='alt', slot=ALT, img=gri(doku('outfit_male_casualsuit06', '_dye'), .8))}); Y, d2 = ayakkabi(b, '05'); s, _ = sac(b, 'short02', kes=yuzacik(b, .036)); ustune(*G)
    return b, [*ten(b, 'young_caucasian_male', dele(d1, d2), kas='eyebrow012', boya=E.sakalboya(b, '#3a2a20', .28)), *G, *Y, *s, *E.kulaklik(b)], {'butce': {'ust': 560}, 'renk': {UST: '#d9532c', ALT: '#3d5678', SAC: '#4a3626'}}

def amca():
    b = I.Beden(boy=1.72, kol=.17, sex=1, age=.74, muscle=.5, weight=.84, height=.5, race=TR, extra={**gul(.45), 'nose/nose-volume-incr': .4, 'nose/nose-hump-incr': .3, 'head/head-round': .3, 'stomach/stomach-pregnant-incr': .25})
    G, d1 = parca(b, 'outfit_male_casualsuit03', {0: dict(grup='ust', slot=UST, boya=E.cizgi('#7fa6c4', '#ffffff', .060, .20, eksen=0)), 1: dict(grup='alt', slot=ALT)}); Y, d2 = ayakkabi(b, '01', .5); s, _ = sac(b, 'short04', kes=sapkali(b)); sok(G[0], G[1].V[:, 1].max() - .035)
    return b, [*ten(b, 'old_caucasian_male', dele(d1, d2), kas='eyebrow009', kasrenk='#5d5750'), *G, *Y, *s, *E.kasket(b), *E.biyik(b)], {'butce': {**UZUN, 'ust': 520, 'sac': 120}, 'renk': {UST: '#eef1ee', ALT: '#6d6350', SAC: '#a19c94', EK: '#6b5a45'}}

def firinci():
    b = I.Beden(boy=1.75, parmak=(1.1, 1.05), sex=1, age=.60, muscle=.55, weight=.56, height=.5, race=TR, extra={**gul(.4), 'nose/nose-hump-incr': .5, 'nose/nose-scale-vert-incr': .3})
    G, d1 = parca(b, 'outfit_male_casualsuit03', {0: dict(grup='ust', slot=UST), 1: dict(grup='alt', slot=ALT)}); Y, d2 = ayakkabi(b, '04'); s, _ = sac(b, 'short04'); bel = b.pivots()[1][1] - .03; ustune(*G)
    return b, [*ten(b, 'middleage_caucasian_male', dele(d1, d2), kas='eyebrow009'), *G, *Y, *s, *E.biyik(b, en=.034, kalin=.0075), *E.onluk(b, [G[1], G[0]], bel, .64), *E.tabla(b)], {'butce': {**UZUN, 'ust': 520, 'sac': 200}, 'renk': {UST: '#f6f2e8', ALT: '#2f3338', SAC: '#3a2a20'}}

def teyze():
    b = I.Beden(boy=1.60, parmak=(1.5, 1.05), sex=0, age=.78, muscle=.45, weight=.74, kol=.20, height=.5, race=(('caucasian', 1.),), extra={**gul(.55), 'head/head-round': .4, 'nose/nose-volume-incr': .2, 'cheek/l-cheek-volume-incr': .4, 'cheek/r-cheek-volume-incr': .4})
    G, d1 = parca(b, 'outfit_male_casualsuit03', {0: dict(grup='ust', slot=UST), 1: dict(grup='alt', slot=ALT)}); g = G[0]; g.boya = E.cicekli(g.V, g.T, '#ffffff', ['#1773b8', '#1f8a83', '#7fb4d8'], seed=3, boy=.030, ara=.082, dal='#7fae8a'); Y, d2 = ayakkabi(b, '05'); s, _ = sac(b, 'toigo_curled_under_bob', kes=sapkali(b, .02)); ustune(*G)
    return b, [*ten(b, 'old_caucasian_female', dele(d1, d2), kas='eyebrow001', kasrenk='#8a7f74', goz='grey'), *G, *Y, *s, *E.hasir(b, genis=.095, serit='#1f8a83'), *E.file_(b)], {'butce': {**UZUN, 'ust': 520, 'sac': 170}, 'renk': {UST: '#fbf7ee', ALT: '#c9d2cf', SAC: '#d8d0c2', EK: '#fff3df'}}

def cocuk():
    b = I.Beden(boy=1.36, sex=1, age=.17, muscle=.5, weight=.46, height=.5, race=TR, bas=1.09, adim=.070, extra={**gul(.55, .2), 'cheek/l-cheek-volume-incr': .4, 'cheek/r-cheek-volume-incr': .4})
    G, d1 = parca(b, 'outfit_male_casualsuit06', {0: dict(grup='ust', slot=UST, boya=E.cizgi('#c8302a', '#ffffff', .060, .42)), 1: dict(grup='alt')}); H = E.sort(b, G[1]); Y, d2 = ayakkabi(b, '06', corap='#f4f1e8'); s, _ = sac(b, 'short01', kes=sapkali(b)); ustune(G[0], H[0])
    return b, [*ten(b, 'young_caucasian_male', dele(ustten(b, d1, .075), d2), kas='eyebrow001', kasguc=.7), G[0], *H, *Y, *s, *E.kep(b), *E.top_(b)], {'butce': {'ust': 480, 'sac': 120, 'alt': 260, 'kol': 340}, 'renk': {UST: '#fff3d0', ALT: '#3a5a86', SAC: '#5a3a22', EK: '#1773b8'}}

def turist():
    b = I.Beden(boy=1.82, kol=.15, sex=1, age=.62, muscle=.45, weight=.78, height=.6, extra={**gul(.45), 'head/head-square': .3, 'stomach/stomach-pregnant-incr': .2})
    G, d1 = parca(b, 'outfit_male_casualsuit06', {0: dict(grup='ust', slot=UST), 1: dict(grup='alt')}); g = G[0]; g.boya = E.cicekli(g.V, g.T, '#ffffff', ['#e0722c', '#1f8a83', '#d8352f'], seed=5, boy=.036, ara=.089, dal='#4f8a5a'); H = E.sort(b, G[1]); Y, d2 = ayakkabi(b, '01', .95, corap='#f4f1e8'); s, _ = sac(b, 'short01', kes=sapkali(b, .02)); ustune(g, H[0])
    return b, [*ten(b, 'middleage_caucasian_male', dele(ustten(b, d1, .085), d2), kas='eyebrow004', kasrenk='#8a6a45', ton=(1.05, .93, .90)), g, *H, *Y, *s, *E.hasir(b), *E.gozluk(b), *E.kamera(b, g), *E.sirtcanta(b, g)], {'butce': {'ust': 480, 'sac': 110, 'alt': 260, 'kol': 340, 'kamera': 100}, 'renk': {UST: '#fbf3dc', ALT: '#cbbb96', SAC: '#c79a5a', EK: '#1747a6'}}

def gencK():
    b = I.Beden(boy=1.67, parmak=(1.05, .6), sex=0, age=.46, muscle=.5, weight=.42, height=.5, race=TR, extra={**gul(.45), 'mouth/mouth-lowerlip-volume-incr': .3, 'nose/nose-point-up': .2})
    G, d1 = parca(b, 'outfit_female_casualsuit01', {0: dict(grup='ust', slot=UST), 1: dict(grup='alt', slot=ALT, img=gri(doku('outfit_female_casualsuit01', '_dye'), .8))}); Y, d2 = ayakkabi(b, '05'); s, _ = sac(b, 'ponytail01'); ustune(*G)
    return b, [*ten(b, 'young_caucasian_female', dele(d1, d2), kas='eyebrow002', goz='darkbrown'), *G, *Y, *s, *E.telefon(b)], {'renk': {UST: '#f0c23a', ALT: '#4a648a', SAC: '#6b3f24'}}

def dede():
    b = I.Beden(boy=1.68, parmak=(1.05, 1.5), sex=1, age=.96, muscle=.40, weight=.50, height=.5, race=TR, extra={**gul(.35), 'nose/nose-volume-incr': .5, 'nose/nose-scale-vert-incr': .3, 'ears/l-ear-scale-incr': .4, 'ears/r-ear-scale-incr': .4})
    G, d1 = parca(b, 'outfit_male_casualsuit03', {0: dict(grup='ust', slot=UST), 1: dict(grup='alt', slot=ALT)}); Y, d2 = ayakkabi(b, '01', .6); s, _ = sac(b, 'short04', kes=sapkali(b, .03)); yl = E.yelek(b, G[0], v=.16, acik=.03); sok(G[0], G[1].V[:, 1].max() - .035)
    return b, [*ten(b, 'old_caucasian_male', dele(d1, d2), kas='eyebrow009', kasrenk='#d8d4ca', kasguc=1., boya=E.sakalboya(b, '#dedad0')), *G, *Y, *s, *E.hasir(b, genis=.055, serit='#2f3b4c', egim=.0), *E.sakal(b, uzun=.013, boy=.045), *yl, *E.baston(b)], {'butce': {**UZUN, 'ust': 430, 'sac': 120}, 'renk': {UST: '#d9d2c0', ALT: '#6b665c', SAC: '#f0ede6', EK: '#6d6350'}}

def hanim():
    b = I.Beden(boy=1.64, parmak=(1.5, 1.05), sex=0, age=.62, muscle=.45, weight=.58, height=.5, race=(('caucasian', .5), ('african', .5)), kol=.20, extra=gul(.5))
    G, d1 = parca(b, 'outfit_male_casualsuit03', {0: dict(grup='ust', slot=UST), 1: dict(grup='alt', slot=ALT)}); ust, alt = G; ust.boya = E.cicekli(ust.V, ust.T, '#ffffff', ['#c72a78', '#1747a6', '#c8502b'], seed=8, boy=.030, ara=.082); Y, d2 = ayakkabi(b, '01', .7, corap='#8c6a50'); bel = b.pivots()[1][1] - .04; s, _ = sac(b, 'rehmanpolanski_hair_bun_brown')
    return b, [*ten(b, 'middleage_african_female', dele(ustten(b, d1), d2), kas='eyebrow002', kasrenk='#1d1512', ton=(1.22, 1.16, 1.12)), ust, *E.etekli(b, [ust, alt], bel, .17, bol=.12), *Y, *s, *E.elcanta(b)], {'butce': {'kol': 90, 'ust': 560}, 'renk': {UST: '#f6efe2', ALT: '#d9a63c', SAC: '#241814', EK: '#1f8a83'}}

def kiz():
    b = I.Beden(boy=1.24, sex=0, age=.12, muscle=.5, weight=.46, height=.5, race=TR, bas=1.10, adim=.062, extra={**gul(.6, .2), 'cheek/l-cheek-volume-incr': .5, 'cheek/r-cheek-volume-incr': .5})
    G, d1 = parca(b, 'outfit_wdg_mycenaean_tunic', {0: dict(grup='ust', slot=UST)}); g = G[0]; g.boya = E.cicekli(g.V, g.T, '#ffffff', ['#fff6a8', '#ff9ec0', '#9fd8ff'], orta='#e2557f', seed=6, boy=.030, ara=.082, dal='#8fd0a0'); Y, d2 = ayakkabi(b, '06', corap='#fbf7ee', boya=E.kirmizi('#d8352f')); h = b.joint('head'); e = b.joint('eye.L'); dip = dipte(b, .030); s, _ = sac(b, 'ponytail01', kes=lambda p: np.minimum(np.maximum(p[:, 2] - h[2] + .072, dip(p)), p[:, 1] - e[1] + .075))
    return b, [*ten(b, 'young_caucasian_female', dele(d1, d2), kas='eyebrow001', kasguc=.7), *G, *Y, *s, *E.orguler(b)], {'butce': {'kol': 330}, 'renk': {UST: '#f0b23a', SAC: '#7a5030', EK: '#e2557f'}}

def turistK():
    b = I.Beden(boy=1.66, parmak=(1.05, 1.5), sex=0, age=.52, muscle=.5, weight=.42, height=.5, race=(('asian', 1.),), extra=gul(.5))
    G, d1 = parca(b, 'outfit_toigo_halter_dress_midi', {0: dict(grup='ust', slot=UST)}); g = G[0]; g.boya = E.cicekli(g.V, g.T, '#ffffff', ['#1773b8', '#e2557f', '#1f8a83'], seed=9, boy=.036, ara=.094, dal='#7fae8a'); Y, d2 = ayakkabi(b, '01', 1.1); s, _ = sac(b, 'culturalibre_hair_01', kes=sapkali(b, .02))
    return b, [*ten(b, 'young_asian_female', dele(d1, d2), kas='eyebrow006'), *G, *Y, *s, *E.hasir(b, genis=.10, serit='#c72a78'), *E.gozluk(b, cam='#3a2320', yuvarlak=1), *E.elcanta(b, 1, renk='#b98a55')], {'butce': {'sac': 220, 'kol': 340}, 'renk': {UST: '#fbf7ee', SAC: '#2a1d16'}}

def balikci():
    b = I.Beden(boy=1.77, kol=.14, parmak=(1.5, 1.05), sex=1, age=.68, muscle=.62, weight=.70, height=.5, race=TR, extra={**gul(.3), 'nose/nose-volume-incr': .4, 'head/head-square': .3})
    G, d1 = parca(b, 'outfit_male_worksuit01', {0: dict(grup='ust', slot=UST, boya=E.cizgi('#1c3f73', '#ffffff', .060, .38)), 2: dict(grup='alt', slot=ALT, img=gri(doku('outfit_male_worksuit01'), .8))}); Y, d2 = ayakkabi(b, '05'); s, _ = sac(b, 'short04', kes=sapkali(b, .0)); C = E.cizme(b, Y); y0 = min(g.V[:, 1].min() for g in Y); E.kes_alt(b, G[-1], y0 + .27); ustune(G[-1], G[0], .003)
    return b, [*ten(b, 'middleage_caucasian_male', dele(d1, d2), kas='eyebrow009', ton=(1.02, .95, .92), boya=E.sakalboya(b, '#7d776d')), *G, *C, *s, *E.bere(b), *E.sakal(b, uzun=.010, boy=.012), *E.kova(b)], {'butce': {'ust': 430, 'alt': 480, 'sac': 100, 'ayak': 240}, 'renk': {UST: '#f4efe2', ALT: '#4f6058', SAC: '#8b857b', EK: '#c8502b'}}

def garson():
    b = I.Beden(boy=1.78, sex=1, age=.52, muscle=.58, weight=.48, height=.5, race=TR, extra={**gul(.4), 'nose/nose-hump-incr': .4})
    G, d1 = parca(b, 'outfit_male_casualsuit03', {0: dict(grup='ust', slot=UST), 1: dict(grup='alt', slot=ALT)}); Y, d2 = ayakkabi(b, '04'); s, _ = sac(b, 'short01'); bel = b.pivots()[1][1] - .03; ustune(*G)
    return b, [*ten(b, 'young_caucasian_male', dele(d1, d2), kas='eyebrow009', boya=E.sakalboya(b, '#2c1f17', .88)), *G, *Y, *s, *E.onluk(b, [G[1], G[0]], bel, .62, renk='#7a2320')], {'butce': {**UZUN, 'ust': 560}, 'renk': {UST: '#f2f0ea', ALT: '#24272c', SAC: '#3a281c'}}

def gencK2():
    b = I.Beden(boy=1.70, sex=0, age=.45, muscle=.58, weight=.40, height=.5, race=(('caucasian', .5), ('african', .5)), extra=gul(.5))
    G, d1 = parca(b, 'outfit_female_casualsuit01', {0: dict(grup='ust', slot=UST), 1: dict(grup='alt')}); H = E.sort(b, G[1], diz=.15, genis=1.0); Y, d2 = ayakkabi(b, '05', corap='#fbf7ee'); s, _ = sac(b, 'rehmanpolanski_hair_bun_brown'); ustune(G[0], H[0])
    return b, [*ten(b, 'young_african_female', dele(ustten(b, d1, .18), d2), kas='eyebrow002', ton=(1.15, 1.10, 1.06)), G[0], *H, *Y, *s], {'butce': {'kol': 360, 'alt': 240}, 'renk': {UST: '#2f9fb0', ALT: '#5b7ba3', SAC: '#2a1b14'}}

def bey():
    b = I.Beden(boy=1.74, sex=1, age=.80, muscle=.45, weight=.62, height=.5, race=TR, extra={**gul(.3), 'nose/nose-hump-incr': .4})
    G, d1 = parca(b, 'outfit_male_elegantsuit01', {0: dict(grup='alt', slot=ALT), 1: dict(grup='ust', slot=0)}, gri_=False, tur=''); G[0].img = gri(G[0].img, .85); a = G[1].img[..., :3]; y = (a @ np.float32([.3, .59, .11]))[..., None]; koyu = smooth(.34, .22, y); G[1].img = a * (1 - koyu) + hexc('#3a4250').astype(np.float32) * np.clip(.62 + .38 * y / max(float(np.median(y[y < .3])), .02), .5, 1.35) * koyu; Y, d2 = ayakkabi(b, '04'); s, _ = sac(b, 'short04')
    return b, [*ten(b, 'old_caucasian_male', dele(d1, d2), kas='eyebrow004', kasrenk='#8a847a'), *G, *Y, *s, *E.gozluk(b, cerceve='#3a2a1c', seffaf=True)], {'butce': {**UZUN}, 'renk': {ALT: '#3a4250', SAC: '#c9c5bc'}}

def memur():
    b = I.Beden(boy=1.68, kol=.17, parmak=(1.05, 1.5), sex=0, age=.56, muscle=.5, weight=.50, height=.5, race=TR, extra=gul(.4))
    G, d1 = parca(b, 'outfit_toigo_female_suit', {1: dict(grup='alt', slot=ALT), 2: dict(grup='ust', slot=0, img=hexc('#f4efe4')), 5: dict(grup='ust', slot=UST)}); Y, d2 = ayakkabi(b, '04'); s, _ = sac(b, 'bob01', kes=yuzacik(b, .038, .064), dar=.93, kapat=.007); E.tekkat(G[-1], G[-2])
    return b, [*ten(b, 'middleage_caucasian_female', dele(d1, d2), kas='eyebrow002', yaka=9), *G, *Y, *s, *E.elcanta(b, 1, renk='#5b2f2a')], {'butce': {'kol': 200}, 'renk': {UST: '#3f5f73', ALT: '#3f5f73', SAC: '#7a4a2a'}}


KISI = {f.__name__: f for f in (firinci, teyze, amca, cocuk, turist, gencK, dede, delikanli, hanim, kiz, turistK, balikci, garson, gencK2, bey, memur)}
