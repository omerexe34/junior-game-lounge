"""Kediler ve kuşlar: yontulur (hayvan.py), jf/pisir.py ile sadeleşir ve pişer -> tools/models/human/hayvan.bin ve .webp. halk.py bunları kişilerin yanına olduğu gibi koyar; insanlar bu yoldan geçmez.

  python3 tools/models/hayvan_pisir.py [--yalniz marti,kedi_kara] [--jobs 4] [--son]      (biçim assets/halk.bin'inkidir; --yalniz ise .preview/halk/hayvan'a yazar)"""
import json, os, struct, sys, time
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from skimage.measure import marching_cubes
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from jf import pisir as P
from jf.insan import normals, KEMIK
from jf.pisir import Yuksek

ROOT = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../..'); OUT = ROOT + '/.preview/halk'
kem = lambda **w: np.array([w.get(k, 0.) for k in KEMIK])
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
hexc = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255.

def yumusat(V, T, it=6, k=.5, sabit=None):
    from scipy.sparse import coo_matrix, diags
    n = len(V); i = np.concatenate([T[:, 0], T[:, 1], T[:, 1], T[:, 2], T[:, 2], T[:, 0]]); j = np.concatenate([T[:, 1], T[:, 0], T[:, 2], T[:, 1], T[:, 0], T[:, 2]]); A = coo_matrix((np.ones(len(i)), (i, j)), shape=(n, n)).tocsr(); A.data[:] = 1; L = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A; V = V.copy()
    for s in range(it):
        for q in (k, -k * .92): D = (L @ V - V) * q; V = V + (D if sabit is None else D * ~sabit[:, None])
    return V
def yuzey(D, lo, h, seviye=0., it=4):
    """Hacim -> yumuşatılmış ağ (V, N, T); dışarısı artı."""
    D = np.pad(D, 1, constant_values=D.max() + h); v, t, _, _ = marching_cubes(D.astype(np.float32), seviye, spacing=(h,) * 3); v = v + lo - h; t = t[:, ::-1]; g = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); c = v[t].mean(1)
    if (g * (c - v.mean(0))).sum() < 0: t = t[:, ::-1]
    v = yumusat(v, t, it); return v, normals(v, t), t
def kati(f, h=.003, it=2):
    """jf.sdf katısı -> ağ."""
    lo = f.lo - 3 * h; n = np.ceil((f.hi - lo) / h).astype(int) + 4; g = np.stack(np.meshgrid(*[lo[i] + np.arange(n[i]) * h for i in range(3)], indexing='ij'), -1).reshape(-1, 3); return yuzey(np.concatenate([f.fn(g[k:k + 200000]) for k in range(0, len(g), 200000)]).reshape(n), lo, h, 0., it)
def tek(mesh, w, grup, renk, **k): v, n, t = mesh; return Yuksek(v, t, w, grup, hexc(renk) if isinstance(renk, str) else renk, N=n, **k)
_G = np.random.default_rng(77).random((24, 24, 24))
def gurultu(p, f, s=0.): return map_coordinates(_G, (np.asarray(p) * f + s).T, order=1, mode='grid-wrap') * 2 - 1
rx = lambda a: np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
ry = lambda a: np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])
rz = lambda a: np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])


OLCEK = {'tum': 1.25, 'kedi': 2.0, 'kanat': 1.0, 'kapali': 1.3, 'goz': 1.8, 'orgu': 1.1}  # doku yoğunluğu
DERIN = {'kedi': .006, 'kanat': .004, 'kapali': .004, 'goz': .004, 'orgu': .006}  # ışının başladığı yükseklik (m)
BUTCE = {'goz': 40, 'orgu': 200}  # yakın kademe, üçgen; ötekiler hayvanın kendi kaydında (hayvan.py)
UZAK = [(780, .50, .008), (240, .26, .012)]  # orta ve uzak kademe: üçgen, doku yoğunluğu payı, kabuk aralığı (m)

def kur(ad):
    """Hayvan -> (ayrıntılı parçalar, kabuklar), sade ağlar (kad: kademe), eksenler, bilgi."""
    import hayvan
    t = time.time(); b, parts, info = hayvan.HAYVAN[ad](); P.UZUV = b.uzuv; piv = b.pivots(); bt = {**BUTCE, **info.pop('butce', {})}; eks = b.eksenler(); kh, ky = info.pop('h', 1.), info.pop('yog', 1.); nu = info.pop('uzak', (1., 1.)); L = P.sade(parts, bt, nw={}, eks=eks, piv=None, dolgu=()); KB = {}
    for m in L: m['kad'], m['kat'] = 0, 1.
    renk = {s: hexc(c) for s, c in info.get('renk', {}).items()}
    for k, (n, yog, h) in enumerate(UZAK):
        if info.get('kabuk', True): KB[k + 1] = P.kabuk(parts, h * kh, renk, kapa=.024 * kh); M = P.uzak(KB[k + 1], round(n * nu[k]), piv[2])
        else: M = P.sade(parts, {g: max(12, round(v * (.34, .13)[k])) for g, v in bt.items()}, nw={}, eks=eks)
        for m in M:
            m['kad'], m['kat'] = k + 1, yog * ky; L.append(m)
            if 'renk' in m and m['slot'] in renk: m['renk'] = np.clip(m['renk'] / np.maximum(renk[m['slot']], .02), 0, 1)
            if 'katla' in info: a, b = info['katla']; m['W'][:, b] += m['W'][:, a]; m['W'][:, a] = 0  # uzakta ayrı oynamayan kemik (göz)
    info['boy'] = float(max(p.V[:, 1].max() for p in parts)); info['uzuv'] = P.UZUV; say = lambda k: sum(len(m['T']) for m in L if m['kad'] == k); print(f'{ad:14s} {say(0)}/{say(1)}/{say(2)} üçgen  {time.time() - t:.1f} s', flush=True); return (parts, KB), L, piv, info
def _isci(ads, isin, boru):
    """Hayvanları kurar, ortak açılımı bekler, kendi piksellerini pişirir (boya işlevleri süreçler arasında taşınamaz)."""
    try:
        R = {n: kur(n) for n in ads}; boru.send({n: R[n][1:] for n in ads}); w, h, L = boru.recv(); img, dolu = np.zeros((h, w, 3), np.float32), np.zeros((h, w), bool)
        for n in ads:
            P.UZUV = R[n][3]['uzuv']; P.pisir(R[n][0][0], [m for m in L[n] if 'renk' not in m], w, h, img, dolu, DERIN, rays=isin)
        i = np.where(dolu.ravel())[0]; boru.send((i, img.reshape(-1, 3)[i]))
    except Exception: import traceback; boru.send(traceback.format_exc())
def main():
    import multiprocessing as mp, pickle, hayvan
    a = sys.argv[1:]; opt = lambda n, d=None: a[a.index('--' + n) + 1] if '--' + n in a else d; dosya = OUT + ('/hayvan-az.pkl' if '--yalniz' in a else '/hayvan.pkl')
    if '--son' in a: return bitir(*pickle.load(open(dosya, 'rb')))
    ads = opt('yalniz', ','.join(hayvan.HAYVAN)).split(','); os.makedirs(OUT, exist_ok=True); en, isin, n = int(opt('en', 1024)), int(opt('isin', 40)), min(len(ads), int(opt('jobs', 4))); K = mp.get_context('fork'); W = []
    for i in range(n): x, y = K.Pipe(); q = K.Process(target=_isci, args=(ads[i::n], isin, y)); q.start(); W.append((x, q))
    def al(x):
        r = x.recv()
        if isinstance(r, str): [q.terminate() for _, q in W]; sys.exit(r)
        return r
    R = {}; [R.update(al(x)) for x, _ in W]; w, h, util, tx = P.ac([R[k][0] for k in ads], OLCEK, en, float(opt('texel', 230))); print('atlas', w, h, f'doluluk %{util * 100:.0f}, {tx:.0f} px/m', flush=True); img, dolu = np.zeros((h, w, 3), np.float32), np.zeros((h, w), bool)
    for i, (x, _) in enumerate(W): x.send((w, h, {k: R[k][0] for k in ads[i::n]}))
    for x, q in W: i, c = al(x); img.reshape(-1, 3)[i] = c; dolu.reshape(-1)[i] = True; q.join()
    pickle.dump((ads, R, img, dolu), open(dosya, 'wb')); return bitir(ads, R, img, dolu)
def bitir(ads, R, img, dolu):
    """Pişen dokudan sonrası: dudaklar, orta kademenin dokusu, paket. `--son` yalnız burayı çalıştırır (ışınlar .preview/halk/hayvan.pkl'dendir, dakika sürmez)."""
    for k in ads:
        for m in R[k][0]: P.dudak(m) if m['kumas'] else m.update(koyu=np.ones(len(m['src'])))
    for k in ads: P.yakindan(R[k][0], img, dolu, R[k][1][2])
    img = P.yay(img, dolu); im = Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype(np.uint8)); im.save(OUT + '/atlas.png')
    paketle(ads, R, im); return 0
def paketle(ads, R, im):
    """hayvan.bin: başlık boyu (u32), başlık (JSON), ham deflate. Kişi ve kademe başına sütun sütun fark kodlu diziler (okuyan: src/world/life-pack.js)."""
    import zopfli.zlib as Z
    yol = OUT + '/hayvan' if '--yalniz' in sys.argv else ROOT + '/tools/models/human/hayvan'
    raw, head = [], []; at = 0
    def yaz(x, kod=None):
        nonlocal at; x = np.asarray(x)
        if kod == 16: d = np.diff(np.concatenate([[0], x.astype(np.int64)])); d = ((d << 1) ^ (d >> 63)) & 0xffff; b = np.concatenate([d & 255, d >> 8]).astype(np.uint8).tobytes()  # zikzak fark, alt baytlar + üst baytlar
        elif kod == 8: b = (np.diff(np.concatenate([[0], x.astype(np.int64)])) & 255).astype(np.uint8).tobytes()
        else: b = x.astype(np.uint8).tobytes()
        raw.append(b); at += len(b)
    for k in ads:
        L, piv, info = R[k]; kad = []; o = at
        for s in range(3):
            V, N, U, B, S, G, T = [], [], [], [], [], [], []; n = 0; renkli = any('renk' in m for m in L if m['kad'] == s)
            for m in [m for m in L if m['kad'] == s]:
                c = m['src']; W = m['W'][c]; i = np.argsort(-W, 1)[:, :2]; w = np.take_along_axis(W, i, 1); w = w[:, 1] / np.maximum(w.sum(1), 1e-9); q = np.round(w * 63).astype(int); j = np.where(q == 0, i[:, 0], i[:, 1]); V.append(m['V'][c]); N.append(m['N'][c]); U.append(renk13(m['renk']) if renkli else m['uv']); B.append(np.stack([i[:, 0] | j << 4, q], 1)); S.append(m['slot'] | np.round(m['koyu'] * 31).astype(int) << 3); G.append(np.full(len(c), round(m['parlak'] * 255))); T.append(m['uvT'] + n); n += len(c)
            V, N, U, B, S, G, T = [np.concatenate(x) for x in (V, N, U, B, S, G, T)]; T, sira = _sirala(T, n); V, N, U, B, S, G = [x[sira] for x in (V, N, U, B, S, G)]
            for c in range(3): yaz(np.round(V[:, c] / (3e-4 if s == 0 else 1.2e-3)) * (1 if s == 0 else 4), 16)
            z = N / np.abs(N).sum(1, keepdims=True); e = z[:, :2].copy(); f = z[:, 2] < 0; e[f] = (1 - np.abs(z[f][:, 1::-1])) * np.where(z[f][:, :2] >= 0, 1, -1)
            for c in range(2): yaz(np.round(e[:, c] * 127) + 127, 8)
            for c in range(2): yaz(U[:, c] if renkli else np.round(np.clip(U[:, 0] if c == 0 else 1 - U[:, 1], 0, 1) * 8191), 16)  # v aşağı doğru (resim sırası)
            yaz(B[:, 0], 8); yaz(B[:, 1], 8); yaz(S, 8); yaz(G, 8); yaz(T.reshape(-1), 16); kad.append([n, len(T) * 3] + [1] * renkli)
        head.append({'ad': k, 'boy': round(info['boy'], 3), 'renk': {str(a): c for a, c in info.get('renk', {}).items()}, 'at': o, 'kad': kad, 'piv': np.round(piv, 4).tolist()})
    raw = b''.join(raw); z = Z.compress(raw, numiterations=8)[2:-4]; h = json.dumps({'boyut': len(raw), 'kisi': head}, separators=(',', ':')).encode(); open(yol + '.bin', 'wb').write(struct.pack('<I', len(h)) + h + z); im.save(yol + '.webp', quality=int(sys.argv[sys.argv.index('--q') + 1]) if '--q' in sys.argv else 93, method=6)
    print(f'{yol}.bin {(4 + len(h) + len(z)) / 1024:.0f} KB (ham {len(raw) / 1024:.0f} KB), .webp {os.path.getsize(yol + ".webp") / 1024:.0f} KB')
def renk13(c):
    """Köşe rengi (sRGB 0..1) iki uv sütununa sığar: u = r'nin 8 biti ve g'nin üst 5 biti, v = g'nin alt 3 biti ve b'nin 8 biti."""
    q = np.round(np.clip(c, 0, 1) * 255).astype(int); return np.stack([q[:, 0] << 5 | q[:, 1] >> 3, (q[:, 1] & 7) << 8 | q[:, 2]], 1)
def _sirala(T, n):
    """Üçgenleri ve köşeleri ekran kartı önbelleğine göre dizer -> (T, yeni köşe sırası)."""
    import meshoptimizer as mo
    t = np.ascontiguousarray(T.reshape(-1), np.uint32); o = np.zeros_like(t); mo.optimize_vertex_cache(o, t, len(t), n); u, first = np.unique(o, return_index=True); sira = u[np.argsort(first)]; yer = np.full(n, -1); yer[sira] = np.arange(len(sira)); assert len(sira) == n, (len(sira), n); return yer[o].reshape(-1, 3), sira


if __name__ == '__main__': sys.exit(main())
