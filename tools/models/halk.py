"""Şehrin bütün insanları ve hayvanları -> assets/halk.bin (ağlar) ve assets/halk.webp (tek doku, 2048 x 2048).

  TEN=<ara3d-data>/assets python3 -W ignore tools/models/halk.py [ad ...] [--bake] [--jobs 3]
Kişiler halk_kadro.py'dedir; aynı temel örgüden kurulur (jf/orgu, kisi, sac, insanyap), dört kademesi de elle seçilmiş halkalardır, sadeleştirici çalışmaz. Hazır kişi .preview/halk/parca'da saklanır: tanımı ve kodu değişmeyen yeniden kurulmaz.
Hayvanlar pişmiş gelir: tools/models/human/hayvan.bin/.webp (hayvan_pisir.py yazar). Uzaktaki seyircinin donmuş biçimleri aynı kişilerden seyirci.py ile çıkar. --bake yoksa .preview/halk/halk.* yazılır; bakmak için halk_sayfa.py."""
import hashlib, json, os, pickle, re, struct, sys, time, zlib
import numpy as np
from PIL import Image
BURA = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, BURA)
from halk_kadro import KARO, KISILER, YUZ, karolari
ROOT = os.path.abspath(BURA + '/../..'); PARCA = ROOT + '/.preview/halk/parca'
EN, BOY, PAY, HAYVAN = 2048, 2048, 3, .66  # HAYVAN: hayvanların dokusu atlasa bu ölçekte girer


# ---- kişi: örgü, dört kademe, yüz, donmuş biçim
def _kod(): return b''.join(open(f'{BURA}/jf/{a}.py', 'rb').read() for a in ('insan', 'orgu', 'kisi', 'sac', 'insanyap', 'yuzboya', 'esya', 'donuk'))
def anahtar(ad, kod):
    s = open(BURA + '/halk_kadro.py').read(); m = re.search(rf"^    '{ad}': .*$", s, re.M); return hashlib.sha1(kod + s[:s.index('KISILER = {')].encode() + m.group(0).encode() + str(YUZ).encode()).hexdigest()
def kisi(ad):
    """-> dict: boy, renk, piv, yuz (resim), kad [{V, N, W, uv (karoda), karo, slot, koyu, parlak, T}], donuk. Diskten ya da baştan."""
    yol, k = f'{PARCA}/{ad}.pkl', anahtar(ad, _kod())
    if os.path.exists(yol):
        r = pickle.load(open(yol, 'rb'))
        if r['anahtar'] == k: return r
    from jf.insanyap import Insan
    from jf import donuk
    t = time.time(); kim = KISILER[ad]; i = Insan(kim); r = dict(anahtar=k, ad=ad, boy=i.boy, renk=kim['renk'], piv=i.O.piv, yuz=i.yuzkaro(YUZ, YUZ), kad=[i.kademe(q) for q in range(4)], donuk=donuk.kademeler(i, ad), oturan=donuk.kademeler(i, ad, True)); os.makedirs(PARCA, exist_ok=True); pickle.dump(r, open(yol + '.yeni', 'wb')); os.replace(yol + '.yeni', yol); print(f'{ad}: {time.time() - t:.1f} sn', flush=True); return r


# ---- doku
def yerles(kutu, en, boy):
    """Ufuk çizgisine dizme: {ad: (w, h)} -> {ad: (x, y)}; taşma payı katılmış ölçüyle."""
    ufuk = [(0, 0, en)]; yer = {}
    for ad, (w, h) in sorted(kutu.items(), key=lambda q: (-q[1][1], -q[1][0], q[0])):
        iyi = None
        for i, (x, _, _) in enumerate(ufuk):
            if x + w > en: break
            y = max(b for a, b, c in ufuk if a < x + w and a + c > x)
            if y + h <= boy and (iyi is None or (y + h, x) < iyi[:2]): iyi = (y + h, x, y)
        if iyi is None: raise SystemExit(f'atlasa sığmadı: {ad} {w}x{h}')
        t, x, y = iyi; yer[ad] = (x, y); yeni = []
        for a, b, c in ufuk:
            if a + c <= x or a >= x + w: yeni.append((a, b, c)); continue
            if a < x: yeni.append((a, b, x - a))
            if a + c > x + w: yeni.append((x + w, b, a + c - x - w))
        ufuk = sorted(yeni + [(x, t, w)])
    return yer
def dokula(R, hayvan=None):
    """-> (resim, {kişi: {karo: (x0, y0, x1, y1)}}, hayvanların dikdörtgeni). Dikdörtgenler 0..1, y yukarı."""
    res = {}
    for a, r in R.items():
        res['yuz:' + a] = r['yuz']
        for q in {v for v in karolari(KISILER[a]).values() if v}: res[q] = res[q] if q in res else (np.clip(KARO[q][2](), 0, 1) * 255 + .5).astype(np.uint8)
    if hayvan is not None: res['hayvan'] = np.asarray(hayvan.resize((int(hayvan.width * HAYVAN), int(hayvan.height * HAYVAN)), Image.LANCZOS))
    yer = yerles({q: (v.shape[1] + 2 * PAY, v.shape[0] + 2 * PAY) for q, v in res.items()}, EN, BOY); im = np.full((BOY, EN, 3), 128, np.uint8)
    for q, (x, y) in yer.items(): v = np.pad(res[q], ((PAY, PAY), (PAY, PAY), (0, 0)), mode='edge'); im[y:y + v.shape[0], x:x + v.shape[1]] = v
    def dik(q, b=.5): x, y = yer[q][0] + PAY, yer[q][1] + PAY; h, w = res[q].shape[:2]; return (x + b) / EN, 1 - (y + h - b) / BOY, (x + w - b) / EN, 1 - (y + b) / BOY
    print(f'atlas doluluğu %{100 * sum(v.shape[0] * v.shape[1] for v in res.values()) / EN / BOY:.0f}'); return im, {a: {k: dik(v or 'yuz:' + a) for k, v in karolari(KISILER[a]).items()} for a in R}, dik('hayvan', 0) if hayvan is not None else None


# ---- paket
def _sirala(T, n):
    """Üçgenleri ve köşeleri ekran kartı önbelleğine göre dizer -> (T, yeni köşe sırası)."""
    import meshoptimizer as mo
    t = np.ascontiguousarray(T.reshape(-1), np.uint32); o = np.zeros_like(t); mo.optimize_vertex_cache(o, t, len(t), n); u, first = np.unique(o, return_index=True); sira = u[np.argsort(first)]; yer = np.full(n, -1); yer[sira] = np.arange(len(sira)); return yer[o].reshape(-1, 3), sira
def z16(x): d = np.diff(np.concatenate([[0], np.asarray(x).astype(np.int64)])); d = ((d << 1) ^ (d >> 63)) & 0xffff; return np.concatenate([d & 255, d >> 8]).astype(np.uint8).tobytes()  # zikzak fark, alt baytlar + üst baytlar
def z8(x): return (np.diff(np.concatenate([[0], np.asarray(x).astype(np.int64)])) & 255).astype(np.uint8).tobytes()
def sikistir(yol, raw, head):
    raw = b''.join(raw)
    if '--bake' in sys.argv: import zopfli.zlib as Z; z = Z.compress(raw, numiterations=8)[2:-4]
    else: c = zlib.compressobj(6, zlib.DEFLATED, -15); z = c.compress(raw) + c.flush()
    h = json.dumps({'boyut': len(raw), 'kisi': head}, separators=(',', ':')).encode(); open(yol, 'wb').write(struct.pack('<I', len(h)) + h + z)
def paketle(yol, R, im, yer, hayvan=None, hyer=None, kalite=90):
    """Başlık boyu (u32), başlık (JSON), ham deflate. Kişi ve kademe başına sütun sütun fark kodlu diziler (okuyan: src/world/life-pack.js). hayvan: hayvan.bin'in yolu."""
    raw, head = [], []; at = 0
    def yaz(b): nonlocal at; raw.append(bytes(b)); at += len(b)
    for a, r in R.items():
        o, kad = at, []
        for k, m in enumerate(r['kad']):
            q = np.array([yer[a][x] for x in m['karo']]); uv = q[:, :2] + (q[:, 2:] - q[:, :2]) * m['uv']; T, s = _sirala(m['T'], len(m['V'])); m = {x: v[s] for x, v in {**m, 'uv': uv}.items() if x not in ('T', 'karo')}; W = m['W']; j = np.argsort(-W, 1)[:, :2]; w = np.take_along_axis(W, j, 1); w = w[:, 1] / np.maximum(w.sum(1), 1e-9); w = np.round(w * 63).astype(int); j2 = np.where(w == 0, j[:, 0], j[:, 1])
            for c in range(3): yaz(z16(np.round(m['V'][:, c] / (3e-4 if k == 0 else 1.2e-3)) * (1 if k == 0 else 4)))
            N = m['N']; z = N / np.abs(N).sum(1, keepdims=True); e = z[:, :2].copy(); f = z[:, 2] < 0; e[f] = (1 - np.abs(z[f][:, 1::-1])) * np.where(z[f][:, :2] >= 0, 1, -1); [yaz(z8(np.round(e[:, c] * 127) + 127)) for c in range(2)]
            yaz(z16(np.round(np.clip(m['uv'][:, 0], 0, 1) * 8191))); yaz(z16(np.round((1 - np.clip(m['uv'][:, 1], 0, 1)) * 8191))); yaz(z8(j[:, 0] | j2 << 4)); yaz(z8(w)); yaz(z8(m['slot'] | np.round(m['koyu'] * 31).astype(int) << 3)); yaz(z8(np.round(m['parlak'] * 255))); yaz(z16(T.reshape(-1))); kad.append([len(W), len(T) * 3])
        head.append({'ad': a, 'boy': round(r['boy'], 3), 'renk': {str(x): c for x, c in r['renk'].items()}, 'at': o, 'kad': kad, 'piv': np.round(r['piv'], 4).tolist()})
    kisiler = list(head)
    if hayvan:
        b = open(hayvan, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; J = json.loads(b[4:4 + n]); H = np.frombuffer(zlib.decompress(b[4 + n:], -15), np.uint8); x0, y0, x1, y1 = hyer
        for k in J['kisi']:
            p, o = k['at'], at
            for nv, ni, *rk in k['kad']:
                yaz(H[p:p + nv * 8]); p += nv * 8
                if rk: yaz(H[p:p + nv * 4])
                else:
                    for c in range(2): z = H[p + c * 2 * nv:p + (c + 1) * 2 * nv]; z = z[:nv].astype(int) | z[nv:].astype(int) << 8; v = np.cumsum((z >> 1) ^ -(z & 1)) / 8191; yaz(z16(np.round((x0 + (x1 - x0) * v if c == 0 else (1 - y1) + (y1 - y0) * v) * 8191)))
                yaz(H[p + nv * 4:p + nv * 8 + ni * 2]); p += nv * 8 + ni * 2
            head.append({**k, 'at': o})
    sikistir(yol + '.bin', raw, head); Image.fromarray(im).save(yol + '.webp', quality=kalite, method=6); U = np.array([[q[1] // 3 for q in k['kad']] for k in kisiler])
    for k, u in zip(kisiler, U): print(f"{k['ad']:10s} {k['boy']:.2f} m  üçgen {u.tolist()}")
    print(f'{len(kisiler)} kişi, üçgen ortalaması {U.mean(0).round().astype(int).tolist()}, en çoğu {U.max(0).tolist()}; {yol}.bin {os.path.getsize(yol + ".bin") / 1024:.0f} KB (ham {at / 1024:.0f}), .webp {os.path.getsize(yol + ".webp") / 1024:.0f} KB')


def main():
    import multiprocessing as mp
    a = sys.argv[1:]; opt = lambda n, d: a[a.index('--' + n) + 1] if '--' + n in a else d; ads = [x for x in a if x in KISILER] or list(KISILER); n = int(opt('jobs', 3))
    from jf.insanyap import sablon; kod = _kod(); eksik = [x for x in ads if not os.path.exists(f'{PARCA}/{x}.pkl') or pickle.load(open(f'{PARCA}/{x}.pkl', 'rb'))['anahtar'] != anahtar(x, kod)]
    if len(eksik) > 1:
        sablon()
        with mp.get_context('fork').Pool(min(n, len(eksik))) as P: [None for _ in P.imap_unordered(_kur, eksik, chunksize=1)]
    R = {x: kisi(x) for x in ads}; bake = '--bake' in a; h = BURA + '/human/hayvan'; tam = len(ads) == len(KISILER); im, yer, hy = dokula(R, Image.open(h + '.webp').convert('RGB') if tam else None); paketle(ROOT + ('/assets/halk' if bake else '/.preview/halk/halk'), R, im, yer, h + '.bin' if tam else None, hy)
def _kur(x): kisi(x)
if __name__ == '__main__': main()
