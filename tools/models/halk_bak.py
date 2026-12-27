"""Pişmiş kasabalıları istenen duruşta tarayıcısız çizer: python3 -W ignore tools/models/halk_bak.py <çıktı.png> beden:tavır:t:q[:çocuk] ... [--paket .preview/halk/halk] [--kad 0] [--yuz] [--don 25] [--en 6]"""
import json, os, subprocess, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from halk_oku import carpan, durus, oku_paket
from jf.bak import resimle
ROOT = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../..')
ad_ = lambda q: q['kisi'][0]['ad']
def main():
    a = sys.argv[1:]; opt = lambda n, d: a[a.index('--' + n) + 1] if '--' + n in a else d; yol, kad = opt('paket', ROOT + '/assets/halk'), int(opt('kad', 0)); ask = [x for x in a[1:] if ':' in x]; j = ROOT + '/.preview/poz.json'
    subprocess.run(['node', '--import', './tools/node-assets.mjs', 'tools/models/poz.mjs', yol + '.bin', j, *ask], cwd=ROOT, check=True); K = oku_paket(yol + '.bin'); img = np.asarray(Image.open(yol + '.webp').convert('RGB'), np.float32) / 255; out = []; d = np.radians(float(opt('don', 20)))
    for q in json.load(open(j)):
        L = []
        for k in q['kisi']: m = K[k['ad']]['kad'][min(kad, len(K[k['ad']]['kad']) - 1)]; V, N = durus(m, k['m']); L.append(dict(V=V, N=N, T=m['T'], **({} if m['boya'] is not None else dict(uv=m['uv'], img=img)), renk=carpan(m, k['renk'], K[k['ad']]['renk'])))
        if q.get('esya'): e, h = q['esya'], q['esya']['h']; c, n = np.cos(h['yaw']), np.sin(h['yaw']); R = np.array([[c, 0, n], [0, 1, 0], [-n, 0, c]]); f = lambda k: np.array(e[k], float).reshape(-1, 3); L.append(dict(V=f('p') @ R.T * h['s'] + [h['x'], h['y'], h['z']], N=f('n') @ R.T, T=np.array(e['i']).reshape(-1, 3), renk=f('c')))
        h = K[q['kisi'][0]['ad']]['boy']; T = max(l['V'][:, 1].max() for l in L); r = lambda s: [np.sin(d) * s, 0, np.cos(d) * s]
        if '--yuz' in a: b = np.asarray(q['kisi'][-1]['m']).reshape(-1, 16)[2]; e = K[q['kisi'][-1]['ad']]['boy'] * .93; p = b[12:15] + b[4:7] * e; kam = (p + r(2.2) + [0, .05, 0], p, 9.5); boy = (420, 420)
        elif h < .6: kam = (np.array(r(1.5)) + [0, .75, 0], [0, .11, 0], 26 if ad_(q)[0] == 'k' else 15); boy = (420, 320)
        else: kam = (np.array(r(6.)) + [0, 1.35, 0], [0, max(T, 1.75) / 2, 0], 21 * max(T, 1.75) / 1.8); boy = (230, 380)
        out.append((resimle(L, kam, boy) * 255).astype(np.uint8))
    n = int(opt('en', 6)); z = np.zeros_like(out[0]); Image.fromarray(np.vstack([np.hstack(out[i:i + n] + [z] * (n - len(out[i:i + n])) if len(out) > n else out) for i in range(0, len(out), n)])).save(a[0], quality=90)
if __name__ == '__main__': main()
