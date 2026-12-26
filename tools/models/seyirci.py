"""Duran seyircilerin hazır biçimleri: assets/halk.bin + halk.webp'teki kişiler crowd-looks.js'teki duruşlarda dondurulur, dokuları köşe rengine iner, üç kademeye sadeleşir -> assets/seyirci.bin (okuyan: src/world/park-people.js).

  python3 -W ignore tools/models/seyirci.py [önizleme.png]
halk.py --bake'ten ve crowd-looks.js ya da crowd-pose.js değiştikten sonra yeniden çalıştırılır (yarım dakika). Üçgen sayıları 24'ün katına yakın tutulur: sürü (swarm.js) parça parça çizer."""
import json, os, struct, subprocess, sys
import ctypes
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import meshoptimizer as mo
from halk_oku import carpan, durus, oku_paket
from jf.bake import _f, _simp, _u
from jf.insan import oku, normals
from jf.mesh import unit
ROOT = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../..'); YOL = ROOT + '/assets/seyirci.bin'
KADEME = [(1, 384), (2, 168), (2, 72)]; FOTO = [(0, 960), (1, 384), (2, 96)]  # (kaynak kademe, üçgen)

def boya(m, V, img, C, key, n=60):
    """Üçgenlerin dokusunu köşelere dağıtır: her köşe çevresindeki yüzeyin ortalamasını taşır (doğrusal)."""
    g = np.random.default_rng(1); T = m['T']; k = g.integers(0, len(T), len(T) * n); u, v = g.random((2, len(k))); q = u + v > 1; u[q], v[q] = 1 - u[q], 1 - v[q]; b = np.stack([1 - u - v, u, v], 1); a = np.linalg.norm(np.cross(V[T[k, 1]] - V[T[k, 0]], V[T[k, 2]] - V[T[k, 0]]), axis=1)
    c = oku(img, (m['uv'][T[k]] * b[..., None]).sum(1))[:, :3] ** 2.2 * (C[T[k]] * b[..., None]).sum(1); S, W = np.zeros((key.max() + 1, 3)), np.zeros(key.max() + 1)
    for i in range(3): w = b[:, i] ** 3 * a; np.add.at(S, key[T[k, i]], c * w[:, None]); np.add.at(W, key[T[k, i]], w)
    return S / np.maximum(W, 1e-12)[:, None]
def sade(V, N, C, S, T, hedef):
    """Hedef üçgene iner; renk sınırı ve siluet korunur."""
    vf = np.ascontiguousarray(V, np.float32); ext = float((vf.max(0) - vf.min(0)).max()); A = np.ascontiguousarray(np.hstack([N * .012 / ext, np.sqrt(C) * .05 / ext]), np.float32); w = np.ones(6, np.float32); idx = T.astype(np.uint32).reshape(-1); out = np.zeros_like(idx); P = lambda a, t: a.ctypes.data_as(t)
    c = _simp(P(out, _u), P(idx, _u), len(idx), P(vf, _f), len(vf), 12, P(A, _f), 24, P(w, _f), 6, None, hedef * 3, 1e9, 0, None); t = out[:c].reshape(-1, 3).astype(int); u, i = np.unique(t, return_inverse=True); return V[u], N[u], C[u], S[u], i.reshape(-1, 3)
def ayir(V, N, S, T, kay, renk):
    """Sade ağın rengi: her üçgen, altındaki asıl yüzeyin rengini alır; köşede yalnız birbirine yakın renkler harmanlanır, gömlekle pantolonun sınırı keskin kalır."""
    b = np.array([[1, 1, 1], [4, 1, 1], [1, 4, 1], [1, 1, 4], [2, 2, .4], [2, .4, 2], [.4, 2, 2]]); b /= b.sum(1, keepdims=True); p = np.einsum('kj,tjc->tkc', b, V[T]).reshape(-1, 3); n = np.einsum('kj,tjc->tkc', b, N[T]).reshape(-1, 3); _, i = kay.query(np.hstack([p, n * .03])); c = np.median(renk[i].reshape(len(T), len(b), 3), axis=1); a = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1); G = [[] for _ in V]; out = T.copy()
    for t in np.argsort(-a):
        for k in range(3):
            L = G[T[t, k]]; g = next((g for g in L if np.abs(np.sqrt(g[0] / g[1]) - np.sqrt(c[t])).max() < .20), None)
            if g is None: g = [np.zeros(3), 0., 0]; L.append(g)
            g[0] = g[0] + c[t] * a[t]; g[1] += a[t]; out[t, k] = -1 - next(i for i, h in enumerate(L) if h is g)
    at = np.cumsum([0] + [len(L) for L in G]); u = np.repeat(np.arange(len(V)), np.diff(at)); C = np.array([g[0] / max(g[1], 1e-12) for L in G for g in L]); return V[u], N[u], C, S[u], at[T] - out - 1
def bicim(q, K, img, kad, hedef):
    P = []; k = 0
    for i, p in enumerate(q['kisi']):
        m = K[p['ad']]['kad'][kad]; V, N = durus(m, p['m']); _, ilk, key = np.unique(np.round(m['V'] * 2e4).astype(int), axis=0, return_index=True, return_inverse=True); key = key.reshape(-1); C = boya(m, V, img, carpan(m, p['renk'], K[p['ad']]['renk'], kad), key); n = np.zeros((len(ilk), 3)); np.add.at(n, key, N)
        kol = ((m['B'] == 4) | (m['B'] == 6)) * np.stack([1 - m['w'], m['w']], 1); s = np.zeros(len(ilk)); uz = np.maximum(0, -(m['V'][:, 1] - K[p['ad']]['piv'][4][1])); s = np.maximum.reduceat((kol.sum(1) * np.clip(uz * .11, 0, .05) + .010 * np.clip(m['V'][:, 1] - .9, 0, .6))[np.argsort(key, kind='stable')], np.concatenate([[0], np.cumsum(np.bincount(key))[:-1]]))  # rüzgâr dalgası: eller belirgin, gövde hafif
        T = key[m['T']]; T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]; pay = hedef if len(q['kisi']) < 2 else round(hedef * (.62, .38)[i]); n = unit(n); v2, n2, _, s2, t2 = sade(V[ilk], n, C, s, T, pay); g = np.random.default_rng(2); o = g.integers(0, len(T), 30000); w = g.dirichlet([1, 1, 1], len(o))[..., None]; P.append((*ayir(v2, n2, s2, t2, cKDTree(np.hstack([(V[ilk][T[o]] * w).sum(1), (n[T[o]] * w).sum(1) * .03])), (C[T[o]] * w).sum(1)), k)); k += len(P[-1][0])
    V, N, C, S = [np.concatenate([p[i] for p in P]) for i in range(4)]; return V, N, C, S, np.concatenate([p[4] + p[5] for p in P])
def main():
    import zopfli.zlib as Z
    j = ROOT + '/.preview/poz.json'; os.makedirs(ROOT + '/.preview', exist_ok=True); subprocess.run(['node', '--import', './tools/node-assets.mjs', 'tools/models/poz.mjs', ROOT + '/assets/halk.bin', j], cwd=ROOT, check=True); K = oku_paket(ROOT + '/assets/halk.bin'); img = np.asarray(Image.open(ROOT + '/assets/halk.webp').convert('RGB'), np.float32) / 255; Q = json.load(open(j)); raw, head, at, G = [], [], 0, []
    def yaz(x, wide):
        nonlocal at; d = np.diff(np.concatenate([[0], np.asarray(x).astype(np.int64)])); b = (lambda z: np.concatenate([z & 255, z >> 8]))(((d << 1) ^ (d >> 63)) & 0xffff) if wide else d & 255; raw.append(b.astype(np.uint8).tobytes()); at += len(raw[-1])
    for i, q in enumerate(Q):
        kad = []; G.append([])
        for s, h in FOTO if i == len(Q) - 1 else KADEME:
            V, N, C, S, T = bicim(q, K, img, s, h); t = np.ascontiguousarray(T.reshape(-1), np.uint32); o = np.zeros_like(t); mo.optimize_vertex_cache(o, t, len(t), len(V)); u, f = np.unique(o, return_index=True); sira = u[np.argsort(f)]; yer = np.zeros(len(V), int); yer[sira] = np.arange(len(sira)); V, N, C, S, T = V[sira], N[sira], C[sira], S[sira], yer[o]
            kad.append([at, len(V), len(T)]); G[-1].append((V, N, C, T.reshape(-1, 3))); [yaz(np.round(V[:, c] * 4000), 1) for c in range(3)]; [yaz(np.round(N[:, c] * 127), 0) for c in range(3)]; [yaz(np.round(np.sqrt(np.clip(C[:, c], 0, 1)) * 255), 0) for c in range(3)]; yaz(np.round(np.clip(S, 0, .06) * 4000), 0); yaz(T, 1)
        head.append(kad)
    raw = b''.join(raw); h = json.dumps({'boyut': len(raw), 'kad': head}, separators=(',', ':')).encode(); z = Z.compress(raw, numiterations=8)[2:-4]; open(YOL, 'wb').write(struct.pack('<I', len(h)) + h + z); print(f'{len(Q)} biçim, üçgen {[k[2] // 3 for k in head[0]]}, seyirci.bin {(len(h) + len(z)) / 1024:.0f} KB (ham {len(raw) / 1024:.0f})')
    if len(sys.argv) > 1:
        from jf.bak import resimle
        out = []; r = [np.sin(.35) * 6, 0, np.cos(.35) * 6]
        for k in range(3): out.append(np.hstack([(resimle([dict(V=g[k][0], N=g[k][1], T=g[k][3], renk=g[k][2])], (np.array(r) + [0, 1.4, 0], [0, 1.02, 0], 23.5), (100, 190)) * 255).astype(np.uint8) for g in G]))
        n = 17 * 100; w = out[0].shape[1]; pad = lambda a: np.hstack([a, np.zeros((a.shape[0], n - a.shape[1], 3), np.uint8)]); Image.fromarray(np.vstack([pad(o[:, x:x + n]) for x in range(0, w, n) for o in out])).save(sys.argv[1])
if __name__ == '__main__': main()
