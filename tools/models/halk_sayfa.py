"""Kasabalıların denetim sayfaları (tarayıcısız, gölgesiz, hızlı: jf/tara.py). Yüz sayfası: kişi başına önden ve üç çeyrek. Beden sayfası: satır başına bir kişi, sütunlarda duruşlar; kademeler yan yana.
  python3 -W ignore tools/models/halk_sayfa.py yuz|beden|kad <çıktı.jpg> [--paket .preview/halk/temel] [--kad 0] [--kisi adam,kadin] [--durus rahat,@:1.6:1,otur,kollar] [--don 0,40] [--px 300]"""
import json, os, subprocess, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from halk_oku import carpan, durus, oku_paket
from jf.tara import tara
from jf.bak import resimle
ROOT = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../..')
DURUS = 'rahat:3:0,@:1.75:1,otur:1.3:0.7,kollar:1.9:0.8'
def main():
    a = sys.argv[1:]; opt = lambda n, d: a[a.index('--' + n) + 1] if '--' + n in a else d; tur, cik = a[0], a[1]; yol = opt('paket', ROOT + '/.preview/halk/temel'); K = oku_paket(yol + '.bin'); img = np.asarray(Image.open(yol + '.webp').convert('RGB'), np.float32) / 255; kisi = opt('kisi', ','.join(K)).split(',')
    dur = opt('durus', 'rahat:3:0' if tur == 'yuz' else DURUS).split(','); don = [np.radians(float(x)) for x in opt('don', '0,42' if tur == 'yuz' else '22').split(',')]; kad = [int(x) for x in opt('kad', '0' if tur != 'kad' else '0,1,2').split(',')]; px = int(opt('px', 420 if tur == 'yuz' else 250)); isin = '--isin' in a
    j = f'{cik}.json'; subprocess.run(['node', '--import', './tools/node-assets.mjs', 'tools/models/poz.mjs', yol + '.bin', j, *[f'{k}:{d}' for k in kisi for d in dur]], cwd=ROOT, check=True); Q = json.load(open(j)); os.remove(j); sat = []
    for i, k in enumerate(kisi):
        s = []
        for n, d in enumerate(dur):
            q = Q[i * len(dur) + n]
            for kd in kad:
                m = K[k]['kad'][min(kd, len(K[k]['kad']) - 1)]; V, N = durus(m, q['kisi'][0]['m']); L = [dict(V=V, N=N, T=m['T'], renk=carpan(m, q['kisi'][0]['renk'], K[k]['renk']), **({} if m['boya'] is not None else dict(uv=m['uv'], img=img)))]
                for w in don:
                    r = lambda s: np.array([np.sin(w) * s, 0, np.cos(w) * s])
                    if tur == 'yuz': b = np.asarray(q['kisi'][0]['m']).reshape(-1, 16)[2]; e = K[k]['boy'] * .915; p = b[12:15] + b[4:7] * e + b[8:11] * .02; kam, boy = (p + r(2.2) + [0, .03, 0], p, 9.8 if K[k]['boy'] > 1.4 else 9.2), (px, int(px * 1.15))
                    else: kam, boy = (r(7.) + [0, 1.5, 0], [0, 1.10, 0], 20.5), (px, int(px * 1.75))
                    s.append(resimle(L, kam, boy) if isin else tara(L, kam, boy, zemin=(.50, .66, .74)))
        sat.append(np.hstack(s))
    if tur == 'yuz' and len(sat) > 3: n = int(opt('en', 3)); sat += [np.zeros_like(sat[0])] * (-len(sat) % n); sat = [np.hstack(sat[i:i + n]) for i in range(0, len(sat), n)]
    Image.fromarray((np.vstack(sat) * 255).astype(np.uint8)).save(cik, quality=92)
if __name__ == '__main__': main()
