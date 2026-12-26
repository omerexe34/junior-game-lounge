"""Duran seyircilerin hazır biçimleri: halk.py'nin bıraktığı kapalı kabuklar (.preview/halk/kabuk-*.pkl, rengi köşesinde) crowd-looks.js'teki duruşlarda dondurulur, üç kademeye sadeleşir -> assets/seyirci.bin (okuyan: src/world/park-people.js).
Üçgenlerin üçte biri başa, onda biri ayakkabıya gider: saç çizgisi, göz kuşağı, kaş, ağız ve taban bu uzaklıkta kişiyi kişi yapan şeylerdir. Üst giysi kendi boyasına bölünmüş saklanır (boya payı 1): rengi yerleştirilen kişiyle gelir.

  python3 -W ignore tools/models/seyirci.py [önizleme.png]
halk.py --bake'ten ve crowd-looks.js ya da crowd-pose.js değiştikten sonra yeniden çalıştırılır (yarım dakika). Üçgen sayıları 24'ün katına yakın tutulur: sürü (swarm.js) parça parça çizer."""
import json, os, pickle, struct, subprocess, sys
import ctypes
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import meshoptimizer as mo
from halk_oku import durus, lin, oku_paket
from jf.bake import _f, _simp, _u
from jf.mesh import unit
ROOT = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../..'); YOL = ROOT + '/assets/seyirci.bin'
KADEME = [384, 168, 72]; FOTO = [960, 384, 96]
BAS = [2.5, 2.1, 1.4]; AYAK = 1.5; UZUV = [.0, .010, .024]  # UZUV: ölçülürken kol ve bacağın şişirilmesi (m), uzak kademede ince bacak silinmesin; sadeleşirken başın ve ayakların büyütülmesi: üçgen oraya toplanır

def sade(X, V, N, C, S, T, hedef):
    """Hedef üçgene iner; renk sınırı ve siluet korunur. X: ölçünün yapıldığı (başı büyütülmüş) yer."""
    vf = np.ascontiguousarray(X, np.float32); ext = float((vf.max(0) - vf.min(0)).max()); A = np.ascontiguousarray(np.hstack([N * .012 / ext, np.sqrt(C) * .085 / ext]), np.float32); w = np.ones(6, np.float32); idx = T.astype(np.uint32).reshape(-1); out = np.zeros_like(idx); P = lambda a, t: a.ctypes.data_as(t)
    c = _simp(P(out, _u), P(idx, _u), len(idx), P(vf, _f), len(vf), 12, P(A, _f), 24, P(w, _f), 6, None, hedef * 3, 1e9, 0, None); t = out[:c].reshape(-1, 3).astype(int); u, i = np.unique(t, return_inverse=True); return V[u], N[u], C[u], S[u], i.reshape(-1, 3)
def ayir(V, N, S, T, kay, renk, yuva):
    """Sade ağın rengi: her üçgen, altındaki asıl yüzeyin rengini alır; köşede yalnız birbirine yakın renkler harmanlanır, gömlekle pantolonun, saçla alnın sınırı keskin kalır. yuva: asıl yüzeyde üst giysi mi (boya payı)."""
    b = np.array([[1, 1, 1], [4, 1, 1], [1, 4, 1], [1, 1, 4], [2, 2, .4], [2, .4, 2], [.4, 2, 2]]); b /= b.sum(1, keepdims=True); p = np.einsum('kj,tjc->tkc', b, V[T]).reshape(-1, 3); n = np.einsum('kj,tjc->tkc', b, N[T]).reshape(-1, 3); _, i = kay.query(np.hstack([p, n * .03])); c = np.median(renk[i].reshape(len(T), len(b), 3), axis=1); y = yuva[i].reshape(len(T), len(b)).mean(1) > .5; a = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1); G = [[] for _ in V]; out = T.copy()
    for t in np.argsort(-a):
        for k in range(3):
            L = G[T[t, k]]; g = next((g for g in L if g[2] == y[t] and np.abs(np.sqrt(g[0] / g[1]) - np.sqrt(c[t])).max() < .15), None)
            if g is None: g = [np.zeros(3), 0., y[t]]; L.append(g)
            g[0] = g[0] + c[t] * a[t]; g[1] += a[t]; out[t, k] = -1 - next(i for i, h in enumerate(L) if h is g)
    at = np.cumsum([0] + [len(L) for L in G]); u = np.repeat(np.arange(len(V)), np.diff(at)); C = np.array([g[0] / max(g[1], 1e-12) for L in G for g in L]); return V[u], N[u], C, S[u], np.array([g[2] for L in G for g in L], float), at[T] - out - 1
def bicim(q, K, kad, hedef):
    P = []; k = 0
    for i, p in enumerate(q['kisi']):
        m, own, piv, boy = K[p['ad']]['h'], K[p['ad']]['renk'], K[p['ad']]['piv'], K[p['ad']]['boy']; V, N = durus(m, p['m']); C = m['C'] ** 2.2; yuva = m['slot'] == 1
        for s in range(1, 5):  # kabuk kişinin kendi boyasıyla gelir: üst giysi boyasından arınır, öbürleri görünümün rengine döner
            z = m['slot'] == s; o = np.maximum(lin(own.get(str(s), '#ffffff')), 2e-3); C[z] *= (1 if s == 1 else lin(p['renk'].get(str(s), own.get(str(s), '#ffffff')))) / o
        C = np.clip(C, 0, 1); kol = ((m['B'] == 4) | (m['B'] == 6)) * np.stack([1 - m['w'], m['w']], 1); uz = np.maximum(0, piv[4][1] - m['V'][:, 1]); s = kol.sum(1) * np.clip(uz * .11, 0, .05) + .010 * np.clip(m['V'][:, 1] - .9, 0, .6)  # rüzgâr dalgası: eller belirgin, gövde hafif
        b = np.clip((m['V'][:, 1] - piv[2][1] + .02) / .06, 0, 1) * ((m['B'] == 2) * np.stack([1 - m['w'], m['w']], 1)).sum(1); M = np.asarray(p['m'], float).reshape(-1, 4, 4).transpose(0, 2, 1); bas = M[2][:3, :3] @ piv[2] + M[2][:3, 3]; X = V + (V - bas) * ((BAS[kad] - 1) * b)[:, None]
        for f in (11, 12): z = m['B'][:, 0] == f; c = M[f][:3, :3] @ piv[f] + M[f][:3, 3]; X[z] += (V[z] - c) * (AYAK - 1)
        X += N * (UZUV[kad] * (((m['B'] >= 3) & (m['B'] <= 10)) * np.stack([1 - m['w'], m['w']], 1)).sum(1))[:, None]; T = m['T']; pay = hedef if len(q['kisi']) < 2 else round(hedef * (.62, .38)[i]); v2, n2, _, s2, t2 = sade(X, V, N, C, s, T, pay); g = np.random.default_rng(2); o = g.integers(0, len(T), 60000); w = g.dirichlet([1, 1, 1], len(o)); P.append((*ayir(v2, n2, s2, t2, cKDTree(np.hstack([(V[T[o]] * w[..., None]).sum(1), (N[T[o]] * w[..., None]).sum(1) * .03])), (C[T[o]] * w[..., None]).sum(1), (yuva[T[o]] * w).sum(1) > .5), k)); k += len(P[-1][0])
    V, N, C, S, Y = [np.concatenate([p[i] for p in P]) for i in range(5)]; return V, N, C, S, Y, np.concatenate([p[5] + p[6] for p in P])
def main():
    import zopfli.zlib as Z
    j = ROOT + '/.preview/poz.json'; os.makedirs(ROOT + '/.preview', exist_ok=True); subprocess.run(['node', '--import', './tools/node-assets.mjs', 'tools/models/poz.mjs', ROOT + '/assets/halk.bin', j], cwd=ROOT, check=True); K = oku_paket(ROOT + '/assets/halk.bin'); Q = json.load(open(j)); raw, head, at, G = [], [], 0, []
    for a in {p['ad'] for q in Q for p in q['kisi']}: K[a]['h'] = pickle.load(open(f'{ROOT}/.preview/halk/kabuk-{a}.pkl', 'rb'))  # yoksa önce halk.py --bake
    def yaz(x, wide):
        nonlocal at; d = np.diff(np.concatenate([[0], np.asarray(x).astype(np.int64)])); b = (lambda z: np.concatenate([z & 255, z >> 8]))(((d << 1) ^ (d >> 63)) & 0xffff) if wide else d & 255; raw.append(b.astype(np.uint8).tobytes()); at += len(raw[-1])
    for i, q in enumerate(Q):
        kad = []; G.append([])
        for s, h in enumerate(FOTO if i == len(Q) - 1 else KADEME):
            V, N, C, S, Y, T = bicim(q, K, s, h); t = np.ascontiguousarray(T.reshape(-1), np.uint32); o = np.zeros_like(t); mo.optimize_vertex_cache(o, t, len(t), len(V)); u, f = np.unique(o, return_index=True); sira = u[np.argsort(f)]; yer = np.zeros(len(V), int); yer[sira] = np.arange(len(sira)); V, N, C, S, Y, T = V[sira], N[sira], C[sira], S[sira], Y[sira], yer[o]
            kad.append([at, len(V), len(T)]); G[-1].append((V, N, C * np.where(Y[:, None] > .5, lin(q['kisi'][0]['renk'].get('1', K[q['kisi'][0]['ad']]['renk'].get('1', '#ffffff'))), 1), T.reshape(-1, 3))); [yaz(np.round(V[:, c] * 4000), 1) for c in range(3)]; [yaz(np.round(N[:, c] * 127), 0) for c in range(3)]; [yaz(np.round(np.sqrt(np.clip(C[:, c], 0, 1)) * 255), 0) for c in range(3)]; yaz(np.round(np.clip(S, 0, .06) * 2000) + 128 * (Y > .5), 0); yaz(T, 1)  # salınım 7 bit, üstünde boya payı
        head.append(kad)
    raw = b''.join(raw); h = json.dumps({'boyut': len(raw), 'kad': head}, separators=(',', ':')).encode(); z = Z.compress(raw, numiterations=8)[2:-4]; open(YOL, 'wb').write(struct.pack('<I', len(h)) + h + z); print(f'{len(Q)} biçim, üçgen {[k[2] // 3 for k in head[0]]}, seyirci.bin {(len(h) + len(z)) / 1024:.0f} KB (ham {len(raw) / 1024:.0f})')
    if len(sys.argv) > 1:
        from jf.bak import resimle
        out = []; r = [np.sin(.35) * 6, 0, np.cos(.35) * 6]
        for k in range(3): out.append(np.hstack([(resimle([dict(V=g[k][0], N=g[k][1], T=g[k][3], renk=g[k][2])], (np.array(r) + [0, 1.4, 0], [0, 1.02, 0], 23.5), (100, 190)) * 255).astype(np.uint8) for g in G]))
        n = 17 * 100; w = out[0].shape[1]; pad = lambda a: np.hstack([a, np.zeros((a.shape[0], n - a.shape[1], 3), np.uint8)]); Image.fromarray(np.vstack([pad(o[:, x:x + n]) for x in range(0, w, n) for o in out])).save(sys.argv[1])
if __name__ == '__main__': main()
