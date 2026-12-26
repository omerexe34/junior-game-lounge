"""assets/halk.bin okuyucusu (src/world/life-pack.js'in Python eşi) ve duruşa sokma. Pişmiş kasabalılardan seyirci biçimleri (seyirci.py) ve önizleme (halk_bak.py) çıkar."""
import json, struct, zlib
import numpy as np
from jf.mesh import unit

lin = lambda h: np.array([int(h[i:i + 2], 16) / 255. for i in (1, 3, 5)]) ** 2.2
def oku_paket(yol):
    """-> {ad: {boy, piv, renk, kad: [{V, N, uv, boya, B (nv, 2 kemik), w, slot, dim, gloss, T}]}}. uv sol alttan; boya: dokusuz (orta, uzak) kademede köşe rengi (sRGB), yoksa None."""
    b = open(yol, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; J = json.loads(b[4:4 + n]); raw = np.frombuffer(zlib.decompress(b[4 + n:], -15), np.uint8); K = {}
    for k in J['kisi']:
        o = k['at']
        def wide(n):
            nonlocal o; z = raw[o:o + n].astype(int) | raw[o + n:o + 2 * n].astype(int) << 8; o += 2 * n; v = np.cumsum((z >> 1) ^ -(z & 1)); return ((v + 32768) & 65535) - 32768
        def byte(n): nonlocal o; v = np.cumsum(raw[o:o + n].astype(int)) & 255; o += n; return v
        kad = []
        for nv, ni, *rk in k['kad']:
            X = np.stack([wide(nv), wide(nv), wide(nv)], 1) * 3e-4; x, y = (byte(nv) - 127) / 127, (byte(nv) - 127) / 127; z = 1 - np.abs(x) - np.abs(y); f = z < 0; x, y = np.where(f, (1 - np.abs(y)) * np.where(x < 0, -1, 1), x), np.where(f, (1 - np.abs(x)) * np.where(y < 0, -1, 1), y)
            u, v, B, w, s, g = wide(nv), wide(nv), byte(nv), byte(nv) / 63, byte(nv), byte(nv) / 255; kad.append(dict(V=X, N=unit(np.stack([x, y, z], 1)), uv=np.stack([u / 8191, 1 - v / 8191], 1), boya=np.stack([u >> 5, (u & 31) << 3 | v >> 8, v & 255], 1) / 255. if rk else None, B=np.stack([B & 15, B >> 4], 1), w=w, slot=s & 7, dim=(s >> 3) / 31, gloss=g, T=(wide(ni) & 65535).reshape(-1, 3)))
        K[k['ad']] = dict(boy=k['boy'], piv=np.array(k['piv']), renk=k.get('renk', {}), kad=kad)
    return K
def durus(m, M):
    """Ağı kemik matrisleriyle (13 x 16, sütun öncelikli) duruşa sokar -> (V, N)."""
    A = np.asarray(M, float).reshape(-1, 4, 4).transpose(0, 2, 1); R = A[m['B'][:, 0]] * (1 - m['w'])[:, None, None] + A[m['B'][:, 1]] * m['w'][:, None, None]; return np.einsum('vij,vj->vi', R[:, :3, :3], m['V']) + R[:, :3, 3], unit(np.einsum('vij,vj->vi', R[:, :3, :3], m['N']))
def carpan(m, renk, own):
    """Köşe başına doğrusal renk çarpanı (life-people.js dye ile aynı). own: modelin kendi renkleri."""
    C = np.ones((8, 3))
    for s in range(1, 5): C[s] = lin(renk.get(str(s), own.get(str(s), '#ffffff')))
    return C[m['slot']] * (m['dim'] ** 2)[:, None] * (1 if m['boya'] is None else m['boya'] ** 2.2)
