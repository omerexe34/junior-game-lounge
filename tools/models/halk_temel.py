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

from halk_kadro import KARO, KISILER, YUZ, karolari
PAY = 3


def yerles(kutu, en=2048):
    """Raf raf yerleştirme: {ad: (w, h)} -> ({ad: (x, y)}, boy). Her karonun çevresinde PAY noktalık taşma vardır."""
    x = y = raf = 0; yer = {}
    for ad, (w, h) in sorted(kutu.items(), key=lambda q: (-q[1][1], -q[1][0], q[0])):
        w, h = w + 2 * PAY, h + 2 * PAY
        if x + w > en: x, y, raf = 0, y + raf, 0
        yer[ad] = (x + PAY, y + PAY); x += w; raf = max(raf, h)
    return yer, int(np.ceil((y + raf) / 64) * 64)
def dokula(I, en=2048):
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
