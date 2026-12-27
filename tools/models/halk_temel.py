"""Şehirdeki insanların yeni temeli: elle dizilmiş örgü, dört kademe, temiz yüz boyası (jf/orgu, kisi, sac, yuzboya, kumasboya, insanyap).
  python3 -W ignore tools/models/halk_temel.py [ad ...] [--cik .preview/halk/temel]      (ortam: TEN, bkz. docs/MODELLER.md)
Altı örnek kişiyi halk.bin biçiminde yazar; halk_bak.py --paket ile her duruşta görülür. Bütün halkı pişirecek olan, KISILER'i büyütüp paketle(yol, I, im) çağırır."""
import json, os, struct, sys, time
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from jf import kumasboya as KB, sac as SC
from jf.insanyap import Insan
ROOT = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../..')

ERKEK, KADIN = dict(sex=1, age=.5, muscle=.6, weight=.45, height=.6, prop=.7, bas=1.03, parmak=.45), dict(sex=0, age=.45, muscle=.45, weight=.42, height=.5, prop=.8, bas=1.05, parmak=.45)
KISILER = {
    'adam': dict(beden=dict(ERKEK, boy=1.79), yuz=dict(kirpik=.3, dudak='#b8786a', golge=.45, kaskal=1.4, gulus=1.35, allik=.5), sac='yan', karo=dict(ust='tisort', alt='kot', ayak='beyaz'), ust=dict(), alt=dict(), renk={1: '#d8432f', 2: '#46618a', 4: '#4a2f1c', 5: '#dba583'}),
    'kadin': dict(beden=dict(KADIN, boy=1.67), yuz=dict(kirpik=1., dudak='#b95a56', goz='#4d3420', kas='#2c1a12', kaskal=.8, gulus=1.35, allik=.75, gozkat=1.06), sac='topuz', kupe=1, karo=dict(ust='cizgili', alt='sort', ayak='mavi'), ust=dict(etek=.955), alt=dict(tur='sort', boy=.42), renk={1: '#f2f0e8', 2: '#2f8f86', 4: '#2c1b14', 5: '#c68a64'}),
    'dede': dict(beden=dict(ERKEK, boy=1.70, age=.93, muscle=.42, weight=.60), yuz=dict(kirpik=.1, dudak='#b27a6c', goz='#4a5a60', kas='#b9b4ac', kaskal=1.35, yas=1., gulus=1.2, allik=.75, sakal='#cfcac2', sakaltip='biyik'), sac='kisa', baslik='kasket', gozluk='yuvarlak', karo=dict(ust='gomlek', alt='kumas', ayak='deri'), ust=dict(kol='yarim', etek=.93, bol=.004), alt=dict(bol=.004), renk={1: '#8fb7d6', 2: '#8b7355', 3: '#4c5a48', 4: '#cdc8c0', 5: '#dca88a'}),
    'kiz': dict(beden=dict(sex=.2, age=.19, muscle=.45, weight=.45, height=.5, boy=1.22, prop=.6, bas=1.0, parmak=.45), yuz=dict(kirpik=.8, dudak='#cf736c', goz='#3f6c86', kas='#8a5c34', kaskal=.75, gulus=1.3, disli=.55, allik=1., cil=.5, dudakkal=.85, gozkat=1.16), sac='kahkul', kuyruk='cift', karo=dict(ust='tisort', alt='etek', ayak='pembe'), ust=dict(etek=.97), alt=dict(tur='etek', boy=.55), renk={1: '#f6c437', 2: '#ea5f8d', 4: '#b27838', 5: '#efc0a2'}),
    'sakalli': dict(beden=dict(ERKEK, boy=1.83, weight=.60, muscle=.66), yuz=dict(kirpik=.3, dudak='#a8695a', kas='#231610', kaskal=1.3, gulus=1.1, sakal='#2a1a12', goz='#3a2416'), sakalkalin=.006, sac='kivircik', sackaro='kiv', karo=dict(ust='gomlek', alt='sort', ayak='siyah'), ust=dict(bol=.003), alt=dict(tur='sort', boy=.80, bol=.004), renk={1: '#2f7d5b', 2: '#c9ad82', 4: '#2a1a12', 5: '#a9714e'}),
    'uzunsac': dict(beden=dict(KADIN, boy=1.71), yuz=dict(kirpik=1., dudak='#c4605c', goz='#4c6a4a', kas='#6b4424', kaskal=.8, gulus=1.3, allik=.65, gozkat=1.05), sac='uzun', karo=dict(ust='tisort', alt='kot', ayak='beyaz'), ust=dict(kol='uzun', etek=.95), alt=dict(), renk={1: '#7a5cc0', 2: '#39424f', 4: '#8a4f26', 5: '#ebbd9f'}),
}
KARO = {'ust:tisort': (256, 224, lambda: KB.ust(256, 224)), 'ust:cizgili': (256, 224, lambda: KB.ust(256, 224, 'cizgili')), 'ust:gomlek': (256, 224, lambda: KB.ust(256, 224, 'gomlek')), 'alt:kot': (128, 192, lambda: KB.alt(128, 192)), 'alt:kumas': (128, 192, lambda: KB.alt(128, 192, 'kumas')), 'alt:sort': (128, 128, lambda: KB.alt(128, 128, 'sort')), 'alt:etek': (128, 128, lambda: KB.alt(128, 128, 'etek')), 'ten': (96, 192, KB.ten), 'sac:duz': (192, 128, lambda: SC.boya(192, 128)), 'sac:kiv': (192, 128, lambda: SC.boya(192, 128, 'kiv')), 'baslik': (96, 96, KB.baslik), 'cerceve': (8, 8, lambda: KB.duz('#2a2622')), 'cam': (32, 32, KB.cam), 'altin': (8, 8, lambda: KB.duz('#e8bf5a'))} | {
    'ayak:' + a: (128, 96, (lambda k: lambda: KB.ayak(**k))(k)) for a, k in dict(beyaz=dict(), mavi=dict(renk='#3f78b8'), siyah=dict(renk='#2b2c30', bag='#e8e6e0'), pembe=dict(renk='#e66a94'), deri=dict(renk='#6b4630', taban='#2c211a', tur='deri', corap='#4b4a48')).items()}
YUZ, PAY = 256, 3


def yerles(kutu, en=1536):
    """Raf raf yerleştirme: {ad: (w, h)} -> ({ad: (x, y)}, boy). Her karonun çevresinde PAY noktalık taşma vardır."""
    x = y = raf = 0; yer = {}
    for ad, (w, h) in sorted(kutu.items(), key=lambda q: (-q[1][1], -q[1][0], q[0])):
        w, h = w + 2 * PAY, h + 2 * PAY
        if x + w > en: x, y, raf = 0, y + raf, 0
        yer[ad] = (x + PAY, y + PAY); x += w; raf = max(raf, h)
    return yer, int(np.ceil((y + raf) / 64) * 64)
def karolari(kim): k = kim['karo']; return {'yuz': None, 'sac': 'sac:' + kim.get('sackaro', 'duz'), 'ust': 'ust:' + k['ust'], 'alt': 'alt:' + k['alt'], 'ayak': 'ayak:' + k['ayak'], 'ten': 'ten', 'baslik': 'baslik', 'cerceve': 'cerceve', 'cam': 'cam', 'altin': 'altin'}
def dokula(I, en=1536):
    """-> (resim (h, w, 3) uint8, {kişi: {karo: atlas dikdörtgeni}})"""
    kutu, res = {}, {}
    for a, i in I.items():
        res['yuz:' + a] = i.yuzkaro(YUZ, YUZ); kutu['yuz:' + a] = (YUZ, YUZ)
        for q in {v for v in karolari(i.kim).values() if v}: w, h, f = KARO[q]; kutu[q] = (w, h); res[q] = res[q] if q in res else (np.clip(f(), 0, 1) * 255 + .5).astype(np.uint8)
    yer, boy = yerles(kutu, en); im = np.full((boy, en, 3), 128, np.uint8)
    for q, (x, y) in yer.items(): w, h = kutu[q]; im[y - PAY:y + h + PAY, x - PAY:x + w + PAY] = np.pad(res[q], ((PAY, PAY), (PAY, PAY), (0, 0)), mode='edge')
    dik = lambda q: ((yer[q][0] + .5) / en, 1 - (yer[q][1] + kutu[q][1] - .5) / boy, (yer[q][0] + kutu[q][0] - .5) / en, 1 - (yer[q][1] + .5) / boy); return im, {a: {k: dik(v or 'yuz:' + a) for k, v in karolari(i.kim).items() if (v or 'yuz:' + a) in yer} for a, i in I.items()}
def _sirala(T, n):
    import meshoptimizer as mo
    t = np.ascontiguousarray(T.reshape(-1), np.uint32); o = np.zeros_like(t); mo.optimize_vertex_cache(o, t, len(t), n); u, first = np.unique(o, return_index=True); sira = u[np.argsort(first)]; yer = np.full(n, -1); yer[sira] = np.arange(len(sira)); return yer[o].reshape(-1, 3), sira
def paketle(yol, I, im, yer, kademe=4, kalite=86):
    """<yol>.bin ve .webp: halk.bin biçimi (okuyan: src/world/life-pack.js), kişi başına dört kademe. Kademe dördünü de taşırsa life-rig.js en uzağı kendi üretmez."""
    raw, head = [], []; at = 0
    def yaz(x, kod=None):
        nonlocal at; x = np.asarray(x)
        if kod == 16: d = np.diff(np.concatenate([[0], x.astype(np.int64)])); d = ((d << 1) ^ (d >> 63)) & 0xffff; b = np.concatenate([d & 255, d >> 8]).astype(np.uint8).tobytes()
        elif kod == 8: b = (np.diff(np.concatenate([[0], x.astype(np.int64)])) & 255).astype(np.uint8).tobytes()
        else: b = x.astype(np.uint8).tobytes()
        raw.append(b); at += len(b)
    for a, i in I.items():
        o, kad = at, []
        for k in range(kademe):
            m = i.kademe(k, yer[a]); T, sira = _sirala(m['T'], len(m['V'])); m = {q: v[sira] for q, v in m.items() if q != 'T'}; W = m['W']; j = np.argsort(-W, 1)[:, :2]; w = np.take_along_axis(W, j, 1); w = w[:, 1] / np.maximum(w.sum(1), 1e-9); q = np.round(w * 63).astype(int); j2 = np.where(q == 0, j[:, 0], j[:, 1])
            for c in range(3): yaz(np.round(m['V'][:, c] / (3e-4 if k == 0 else 1.2e-3)) * (1 if k == 0 else 4), 16)
            N = m['N']; z = N / np.abs(N).sum(1, keepdims=True); e = z[:, :2].copy(); f = z[:, 2] < 0; e[f] = (1 - np.abs(z[f][:, 1::-1])) * np.where(z[f][:, :2] >= 0, 1, -1)
            for c in range(2): yaz(np.round(e[:, c] * 127) + 127, 8)
            for c in range(2): yaz(np.round(np.clip(m['uv'][:, 0] if c == 0 else 1 - m['uv'][:, 1], 0, 1) * 8191), 16)
            yaz(j[:, 0] | j2 << 4, 8); yaz(q, 8); yaz(m['slot'] | np.round(m['koyu'] * 31).astype(int) << 3, 8); yaz(np.round(m['parlak'] * 255), 8); yaz(T.reshape(-1), 16); kad.append([len(W), len(T) * 3])
        head.append({'ad': a, 'boy': round(i.boy, 3), 'renk': {str(x): c for x, c in i.kim['renk'].items()}, 'at': o, 'kad': kad, 'piv': np.round(i.O.piv, 4).tolist()}); print(f"{a:10s} boy {i.boy:.2f}  üçgen", [k[1] // 3 for k in kad], ' köşe', [k[0] for k in kad])
    import zlib
    raw = b''.join(raw); c = zlib.compressobj(9, zlib.DEFLATED, -15); z = c.compress(raw) + c.flush(); h = json.dumps({'boyut': len(raw), 'kisi': head}, separators=(',', ':')).encode(); os.makedirs(os.path.dirname(yol), exist_ok=True); open(yol + '.bin', 'wb').write(struct.pack('<I', len(h)) + h + z); Image.fromarray(im).save(yol + '.webp', quality=kalite, method=6); print(f'{yol}: bin {(4 + len(h) + len(z)) / 1024:.0f} KB, webp {os.path.getsize(yol + ".webp") / 1024:.0f} KB, doku {im.shape[1]}x{im.shape[0]}')
def main():
    a = sys.argv[1:]; yol = a[a.index('--cik') + 1] if '--cik' in a else ROOT + '/.preview/halk/temel'; ad = [x for x in a if x in KISILER] or list(KISILER); t = time.time(); I = {}
    for x in ad: I[x] = Insan(KISILER[x]); print(x, round(time.time() - t, 1), 'sn', flush=True)
    im, yer = dokula(I); paketle(yol, I, im, yer); print(round(time.time() - t, 1), 'sn')
if __name__ == '__main__': main()
