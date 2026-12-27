"""Duran seyircilerin hazır biçimleri: halk.py'nin kişi önbelleğindeki sade biçimler (jf/donuk.py; .preview/halk/parca/*.pkl) crowd-looks.js'teki duruşlarda dondurulur -> assets/seyirci.bin (okuyan: src/world/park-people.js).
Üst giysi kendi boyasına bölünmüş saklanır (boya payı 1): rengi yerleştirilen kişiyle gelir. Üçgen sayıları 24'ün katını geçmez: sürü (swarm.js) parça parça çizer.

  python3 -W ignore tools/models/seyirci.py [önizleme.png]
halk.py --bake'ten ve crowd-looks.js ya da crowd-pose.js değiştikten sonra yeniden çalıştırılır (yarım dakika)."""
import json, os, struct, subprocess, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from halk import _sirala, kisi, z8, z16
from halk_oku import lin
from jf.mesh import unit
ROOT = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../..'); YOL = ROOT + '/assets/seyirci.bin'

OTURAN = {'otur', 'otur2', 'otur3', 'oku', 'telefonla', 'sohbet', 'sohbetS', 'saril', 'yaslan', 'arkalan'}  # dizi bükük duranlar: life-fans.js SEAT
def bicim(q, K, kad):
    """Bir duruş, bir kademe -> (V, N, C doğrusal, salınım, üst giysi mi, T). Çocuk babasının omzundaysa ikisi tek biçimdir."""
    P, k = [], 0
    for p in q['kisi']:
        r = K[p['ad']]; m = r['oturan' if q['act'] in OTURAN else 'donuk'][kad]; A = np.asarray(p['m'], float).reshape(-1, 4, 4).transpose(0, 2, 1); W = m['W']; j = np.argsort(-W, 1)[:, :2]; w = np.take_along_axis(W, j, 1); w = w / w.sum(1, keepdims=True); R = (A[j] * w[..., None, None]).sum(1); V = np.einsum('vij,vj->vi', R[:, :3, :3], m['V']) + R[:, :3, 3]; N = unit(np.einsum('vij,vj->vi', R[:, :3, :3], m['N'])); C = m['C'].copy()
        for s in range(2, 6): C[m['slot'] == s] *= lin(p['renk'].get(str(s), r['renk'].get(s, '#ffffff')))
        s = W[:, [4, 6]].sum(1) * np.clip(np.maximum(0, r['piv'][4][1] - m['V'][:, 1]) * .11, 0, .05) + .010 * np.clip(m['V'][:, 1] - .9, 0, .6)  # rüzgâr dalgası: eller belirgin, gövde hafif
        P.append((V, N, np.clip(C, 0, 1), s, m['slot'] == 1, m['T'] + k)); k += len(V)
    return [np.concatenate([p[i] for p in P]) for i in range(6)]
def main():
    import zopfli.zlib as Z
    j = ROOT + '/.preview/poz.json'; os.makedirs(ROOT + '/.preview', exist_ok=True); subprocess.run(['node', '--import', './tools/node-assets.mjs', 'tools/models/poz.mjs', ROOT + '/assets/halk.bin', j], cwd=ROOT, check=True); Q = json.load(open(j)); K = {a: kisi(a) for a in sorted({p['ad'] for q in Q for p in q['kisi']})}; raw, head, at, G = [], [], 0, []
    def yaz(b): nonlocal at; raw.append(b); at += len(b)
    for q in Q:
        kad = []; G.append([])
        for s in range(3):
            V, N, C, S, Y, T = bicim(q, K, s); T, o = _sirala(T, len(V)); V, N, C, S, Y = V[o], N[o], C[o], S[o], Y[o]; kad.append([at, len(V), T.size]); G[-1].append((V, N, C * np.where(Y[:, None], lin(q['kisi'][0]['renk'].get('1', '#ffffff')), 1), T))
            [yaz(z16(np.round(V[:, c] * 4000))) for c in range(3)]; [yaz(z8(np.round(N[:, c] * 127))) for c in range(3)]; [yaz(z8(np.round(np.sqrt(C[:, c]) * 255))) for c in range(3)]; yaz(z8(np.round(np.clip(S, 0, .06) * 2000) + 128 * Y)); yaz(z16(T.reshape(-1)))  # salınım 7 bit, üstünde boya payı
        head.append(kad)
    raw = b''.join(raw); h = json.dumps({'boyut': len(raw), 'kad': head}, separators=(',', ':')).encode(); z = Z.compress(raw, numiterations=8)[2:-4]; open(YOL, 'wb').write(struct.pack('<I', len(h)) + h + z); U = np.array([[k[2] // 3 for k in b] for b in head]); print(f'{len(Q)} biçim, üçgen ortalaması {U.mean(0).round().astype(int).tolist()}, en çoğu {U[:-1].max(0).tolist()}, fotoğrafçı {U[-1].tolist()}, seyirci.bin {(len(h) + len(z)) / 1024:.0f} KB (ham {len(raw) / 1024:.0f})')
    if len(sys.argv) > 1:
        from jf.tara import tara
        out = []; r = [np.sin(.35) * 6, 0, np.cos(.35) * 6]
        for k in range(3): out.append(np.hstack([(tara([dict(V=g[k][0], N=g[k][1], T=g[k][3], renk=g[k][2])], (np.array(r) + [0, 1.4, 0], [0, 1.02, 0], 23.5), (110, 200)) * 255).astype(np.uint8) for g in G]))
        n = 17 * 110; w = out[0].shape[1]; pad = lambda a: np.hstack([a, np.zeros((a.shape[0], n - a.shape[1], 3), np.uint8)]); Image.fromarray(np.vstack([pad(o[:, x:x + n]) for x in range(0, w, n) for o in out])).save(sys.argv[1])
if __name__ == '__main__': main()
