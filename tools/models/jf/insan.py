"""Kasabalıların bedeni: CC0 MakeHuman gövdesi, biçim sürgüleri, kıyafet/saç vekil ağları ve doğal duruş.

Kaynak paket (npm: ara3d-data@1.4.0, assets/) depoda değildir: TEN=<paket>/assets. Kaynak birimi desimetre, +y yukarı, +z ön, +x sol.
Beden(...) sürgülerden gövdeyi kurar; giy(...) vekil ağı ona oturtur; duruş kolları yana indirir, ayakları birleştirir ve metreye çevirir.
"""
import gzip, json, os, struct
import numpy as np
from PIL import Image
from .mesh import unit

SRC = os.environ.get('TEN', '')
_T = {'Uint32Array': np.uint32, 'Uint16Array': np.uint16, 'Uint8Array': np.uint8, 'Float32Array': np.float32, 'Int16Array': np.int16, 'Int32Array': np.int32, 'Int8Array': np.int8}
# Oyunun kemikleri (src/world/life-people.js ile aynı sıra). Sol +x.
KEMIK = ['pelvis', 'chest', 'head', 'armL', 'foreL', 'armR', 'foreR', 'thighL', 'shinL', 'thighR', 'shinR', 'footL', 'footR']


def pack(name):
    b = gzip.open(f'{SRC}/{name}').read(); n = struct.unpack('<I', b[4:8])[0]; h = json.loads(b[8:8 + n]); o = 8 + n; o += (4 - o % 4) % 4
    return h['meta'], {a['name']: np.frombuffer(b, _T[a['type']], a['length'], o + a['offset']).copy() for a in h['arrays']}


class _Kaynak:
    """base.pack ve targets.pack ilk gerektiğinde okunur."""
    def __init__(s):
        s.M, A = pack('base.pack'); s.T, s.D = pack('targets.pack'); s.V = A['positions'].reshape(-1, 3).astype(float); s.n = len(s.V); s.F, s.FT, s.UV = A['faceVerts'].reshape(-1, 4).astype(int), A['faceUVs'].reshape(-1, 4).astype(int), A['uvs'].reshape(-1, 2).astype(float); s.region = A['regions']
        s.xyz = [s.D[k + 'lo'].astype(np.int64) | s.D[k + 'hi'].astype(np.int64) << 8 for k in 'xyz']; s.bone = [b['name'] for b in s.M['bones']]; s.up = [s.bone.index(b['parent']) if b['parent'] else -1 for b in s.M['bones']]
        W = np.zeros((s.n, len(s.bone))); np.add.at(W, (np.repeat(np.arange(s.n), np.diff(A['wOff'])), A['wBone']), A['wVal']); s.W = W / np.maximum(W.sum(1, keepdims=True), 1e-9); s.cat = json.load(open(f'{SRC}/catalog.json'))
    def target(s, name):
        a, n, q = s.T['targets'][name]; i = np.cumsum(s.D['idx'][a:a + n].astype(int)); return i, np.stack([((np.cumsum(c[a:a + n]) + 32768) & 65535) - 32768 for c in s.xyz], 1) * q  # sıra ve değerler fark kodlu
_K = None
def K():
    global _K
    if _K is None: _K = _Kaynak()
    return _K


def macro(sex=1., age=.5, muscle=.5, weight=.5, height=.5, prop=.6, race=(('caucasian', .92), ('asian', .08))):
    """MakeHuman'ın ana sürgüleri -> {biçim: ağırlık}. age: 0.1875 çocuk (12), 0.5 genç (25), 1 yaşlı (90)."""
    a = {'child': np.clip((.5 - age) / .3125, 0, 1), 'old': max(0, (age - .5) * 2)}; a['young'] = 1 - a['child'] - a['old']; two = lambda n, lo, hi, x: {'average' + n: 1 - abs(x - .5) * 2, (hi if x > .5 else lo) + n: abs(x - .5) * 2}; out = {}
    def put(k, v):
        if v > 1e-4: out[k] = out.get(k, 0) + v
    for g, gv in (('male', sex), ('female', 1 - sex)):
        for ak, av in a.items():
            for r, rv in race: put(f'macrodetails/{r}-{g}-{ak}', gv * av * rv)
            for mk, mv in two('muscle', 'min', 'max', muscle).items():
                for wk, wv in two('weight', 'min', 'max', weight).items():
                    x = gv * av * mv * wv; put(f'macrodetails/universal-{g}-{ak}-{mk}-{wk}', x); put(f'macrodetails/height/{g}-{ak}-{mk}-{wk}-' + ('maxheight' if height > .5 else 'minheight'), x * abs(height - .5) * 2)
                    put(f'macrodetails/proportions/{g}-{ak}-{mk}-{wk}-' + ('idealproportions' if prop > .5 else 'uncommonproportions'), x * abs(prop - .5) * 2)
    return out


def rotm(axis, a):
    x, y, z = unit(np.asarray(axis, float)); c, s = np.cos(a), np.sin(a); return np.array([[c + x * x * (1 - c), x * y * (1 - c) - z * s, x * z * (1 - c) + y * s], [y * x * (1 - c) + z * s, c + y * y * (1 - c), y * z * (1 - c) - x * s], [z * x * (1 - c) - y * s, z * y * (1 - c) + x * s, c + z * z * (1 - c)]])
def between(a, b):
    """a doğrultusunu b'ye götüren en kısa dönüş."""
    a, b = unit(np.asarray(a, float)), unit(np.asarray(b, float)); v = np.cross(a, b); s = np.linalg.norm(v); return np.eye(3) if s < 1e-9 else rotm(v / s, np.arctan2(s, a @ b))
def split(F, FT, nuv):
    """(köşe, uv) çiftlerini ayırır, dörtgenleri üçler -> köşe sırası, uv sırası, üçgenler."""
    key = F.astype(np.int64) * nuv + FT; u, i = np.unique(key, return_inverse=True); f = i.reshape(F.shape); t = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]) if f.shape[1] == 4 else f
    return u // nuv, u % nuv, t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
def normals(V, T, key=None):
    """Alan ağırlıklı köşe normalleri; key: aynı yerdeki köşeleri birleştiren sıra (dikişte kırılmaz)."""
    g = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); k = np.arange(len(V)) if key is None else key; N = np.zeros((k.max() + 1, 3))
    for c in range(3): np.add.at(N, k[T[:, c]], g)
    return unit(N)[k]


class Vekil:
    """Gövdeye bağlı ağ: her köşesi gövdenin üç köşesine bağlıdır."""
    def __init__(s, file):
        s.m, a = pack('proxies/' + file + '.pack'); g = lambda k, w: a[k].reshape(-1, w); s.r, s.w, s.o, s.uv, s.dele = g('refs', 3).astype(int), g('weights', 3).astype(float), g('offsets', 3).astype(float), g('uvs', 2).astype(float), a['deleteVerts'].astype(int)
        n = a['faceSizes'].astype(int); k = np.concatenate([[0], np.cumsum(n)]); q = lambda x: np.array([x[i:i + 4] if c == 4 else np.append(x[i:i + 3], x[i + 2]) for i, c in zip(k, n)]).astype(int); s.F, s.FT = q(a['faceVerts']), q(a['faceUVs'])
    def at(s, V):
        sc = np.array([1. if q is None else abs(V[q[0], ax] - V[q[1], ax]) / q[2] for ax, q in enumerate(s.m['scale'])]); return np.einsum('vk,vkj->vj', s.w, V[s.r]) + s.o * sc
    def weights(s, W): w = np.clip(np.einsum('vk,vkb->vb', s.w, W[s.r]), 0, None); return w / np.maximum(w.sum(1, keepdims=True), 1e-9)


class Beden:
    """Bir kişinin gövdesi. boy: metre (ayakkabısız). kol: kolun düşeyden açıklığı (rad), adim: ayak bileğinin orta çizgiden uzaklığı (m), omuz: köprücüğün düşüklüğü (rad), parmak: parmakların büküklüğü (0 düz, 1 rahat el, 1.5 yumruk; tek sayı ya da sol, sağ); parmaklar bitişiktir, başparmak işaret parmağının yanındadır."""
    def __init__(s, boy=1.75, extra=None, kol=.11, adim=.082, parmak=1., bas=1.05, omuz=.16, **kw):
        k = K(); V = k.V.copy(); s.sex = kw.get('sex', .5)
        for n, w in {**macro(**kw), **(extra or {})}.items():
            if n not in k.T['targets']: raise KeyError(n)
            i, d = k.target(n); V[i] += d * w
        s.V, s.W, used = V, k.W, np.unique(k.F); lo, hi = V[used, 1].min(), V[used, 1].max(); s.k = boy / (hi - lo); s.y0 = lo; s.used = used; s._pose(kol, adim, parmak, omuz); s.life = s._life()
        if bas != 1.:  # çocukta baş irice: kafa ağırlığı kadar boyundan büyür
            p = s.J('neck03'); h = [k.bone.index(b) for b in k.bone if s._under(k.bone.index(b), 'head')]; m = np.eye(4); m[:3, :3] *= bas; m[:3, 3] = p - bas * p
            for b in h: s.A[b] = m @ s.A[b]

    def _under(s, b, root):
        k = K(); r = k.bone.index(root)
        while b >= 0:
            if b == r: return True
            b = k.up[b]
        return False
    def j(s, name, end='head'): k = K(); return s.V[k.M['joints'][k.M['bones'][k.bone.index(name)][end]]].mean(0)
    def J(s, name, end='head'): b = K().bone.index(name); return s.A[b, :3, :3] @ s.j(name, end) + s.A[b, :3, 3]
    def _turn(s, name, R, p, k=1.):
        """name ve altındaki kemikleri p çevresinde döndürür."""
        m = np.eye(4); m[:3, :3] = R; m[:3, 3] = p - R @ p
        for b in range(len(s.A)):
            if s._under(b, name): s.A[b] = m @ s.A[b]

    def _pose(s, kol, adim, parmak, omuz):
        s.A = np.tile(np.eye(4), (len(K().bone), 1, 1))
        for e, sg in (('.L', 1), ('.R', -1)):
            # Omuz: dönüşün üçte biri omuz başında, kalanı üst kolda. Dirsek hafif bükük kalır.
            s._turn('clavicle' + e, rotm([0, 0, 1], -sg * omuz), s.J('clavicle' + e)); to = np.array([sg * np.sin(kol), -np.cos(kol), -.02]); a = s.J('upperarm01' + e); d = s.J('lowerarm01' + e) - a; R = between(d, to); ax = np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]]); th = np.arcsin(np.clip(np.linalg.norm(ax) / 2, 0, 1)); s._turn('shoulder01' + e, rotm(ax, th * .3), a)
            a = s.J('upperarm01' + e); s._turn('upperarm01' + e, between(s.J('lowerarm01' + e) - a, to), a); b = s.J('lowerarm01' + e); w = s.J('wrist' + e) - b; s._turn('lowerarm01' + e, between(w, [sg * np.sin(kol * .55), -np.cos(kol * .55), .10]), b)
            pm = parmak if np.isscalar(parmak) else parmak[sg < 0]; c = s.J('wrist' + e); f = s.J('finger3-1' + e) - c; s._turn('wrist' + e, between(f, [sg * .02, -1, .06]), c)
            yon = lambda n: unit(s.J(n, 'tail') - s.J(n)); orta = yon('finger3-1' + e)
            for q in (2, 4, 5): n = f'finger{q}-1{e}'; d = yon(n); s._turn(n, between(d, d * .15 + orta * .85), s.J(n))
            n = 'finger1-1' + e; d = yon(n); s._turn(n, between(d, d * .45 + orta * .55), s.J(n)); n = 'finger1-2' + e; d = yon(n); s._turn(n, between(d, d * .5 + orta * .5), s.J(n))
            for q in range(2, 6):
                for i, g in ((1, .30), (2, .48), (3, .30)):
                    n = f'finger{q}-{i}{e}'; p, t = s.J(n), s.J(n, 'tail'); side = s.J('finger2-1' + e) - s.J('finger5-1' + e); palm = np.cross(side, t - p) * -sg; s._turn(n, rotm(np.cross(t - p, palm), g * pm * (1 + .12 * (q - 2))), p)
            # Bacak: ayaklar birleşir, taban yere paralel kalır, burunlar hafif dışa
            h = s.J('upperleg01' + e); k = s.J('foot' + e); L = np.linalg.norm(k - h); want = adim * 1. / s.k; x = np.clip((sg * want - h[0]) / L, -1, 1); d0 = unit(k - h); d1 = np.array([x, -np.sqrt(1 - x * x - d0[2] ** 2), d0[2]]); R = between(d0, d1); s._turn('upperleg01' + e, R, h)
            k = s.J('foot' + e); t = s.J('toe2-1' + e) - k; yaw = np.arctan2(t[0], t[2]); s._turn('foot' + e, rotm([0, 1, 0], sg * .10 - yaw) @ R.T, k)

    def _life(s):
        """MakeHuman kemiklerinden oyunun 13 kemiğine geçiş (163 x 13)."""
        k = K(); M = np.zeros((len(k.bone), 13)); c = {n: i for i, n in enumerate(KEMIK)}
        for i, n in enumerate(k.bone):
            b, e = (n[:-2], n[-1]) if n[-2:] in ('.L', '.R') else (n, ''); put = lambda **q: [M.__setitem__((i, c[a if a in c else a + e]), v) for a, v in q.items()]
            if b in ('root', 'pelvis', 'spine05'): put(pelvis=1)
            elif b == 'spine04': put(pelvis=.55, chest=.45)
            elif b.startswith('spine') or b in ('breast', 'clavicle'): put(chest=1)
            elif b == 'shoulder01': put(chest=.45, arm=.55)
            elif b.startswith('upperarm'): put(arm=1)
            elif b.startswith(('lowerarm', 'wrist', 'metacarpal', 'finger')): put(fore=1)
            elif b.startswith('upperleg'): put(thigh=1)
            elif b.startswith('lowerleg'): put(shin=1)
            elif b.startswith(('foot', 'toe')): put(foot=1)
            elif b == 'neck01': put(chest=.6, head=.4)
            elif b == 'neck02': put(chest=.25, head=.75)
            else: put(head=1)
        return M

    def kemik(s, W, X):
        """163 kemik ağırlığı -> oyunun 13 kemiği. Omzun üstü gövdede kalır: kol kalkınca kumaş boyna doğru çökmez, yakanın yanı açılmaz; koltuk altı ikisi arasında esner."""
        R, P = W @ s.life, s.pivots()
        for k, g in ((3, 1), (5, -1)): d = (X - P[k]) * [g, 1, 1]; e = (lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))); m = R[:, k] * (1 - e(-.045, .030, d[:, 0])) * e(-.075, .005, d[:, 1]); R[:, k] -= m; R[:, 1] += m
        for u, a, son in ((3, 4, 'wrist.L'), (5, 6, 'wrist.R'), (7, 8, 'foot.L'), (9, 10, 'foot.R')):  # dirsek ve diz 8-9 cm'de yumuşakça döner: bükülünce hortum gibi kırılmaz
            q = P[a]; d = unit(unit(q - P[u]) + unit(s.joint(son) - q)); t = (X - q) @ d; w = np.clip((t + .042) / .084, 0, 1); w = w * w * (3 - 2 * w); z = R[:, u] + R[:, a]; R[:, a] = z * w; R[:, u] = z - R[:, a]
        return R

    def world(s, V, W):
        """Kaynak birimindeki köşeleri duruşa sokar, metreye çevirir (yer henüz 0 değildir)."""
        A = np.einsum('vb,bij->vij', W, s.A); return (np.einsum('vij,vj->vi', A[:, :3, :3], V) + A[:, :3, 3] - [0, s.y0, 0]) * s.k
    def joint(s, name, end='head'): return (s.J(name, end) - [0, s.y0, 0]) * s.k
    def pivots(s):
        """Oyunun kemik eksenleri (m)."""
        m = lambda a, b: (a + b) / 2; hl, hr = s.joint('upperleg01.L'), s.joint('upperleg01.R'); P = [m(hl, hr), s.joint('spine04'), s.joint('neck02')]; P[1] = np.array([0, P[1][1], P[1][2] * .5])
        for e in 'LR': P += [s.joint('upperarm01.' + e), s.joint('lowerarm01.' + e)]
        for e in 'LR': P += [s.joint('upperleg01.' + e), s.joint('lowerleg01.' + e)]
        return np.array(P + [s.joint('foot.L'), s.joint('foot.R')])

    def eksenler(s):
        """Kemik başına (başlangıç, bitiş): giysinin içe bakan yüzleri bu eksenlere göre bulunur."""
        p = s.pivots(); j = s.joint; a = np.array([0, 1., 0]); return np.array([[p[0], p[0] + a], [p[1], p[1] + a], [p[2], p[2] + a], [p[3], p[4]], [p[4], j('wrist.L')], [p[5], p[6]], [p[6], j('wrist.R')], [p[7], p[8]], [p[8], p[11]], [p[9], p[10]], [p[10], p[12]], [p[11], p[11] + a], [p[12], p[12] + a]])
    def ten(s, dele=(), pay=4, ic=.0045, yaka=5):
        """Görünür ten: (V, uv, T, W13, kaynak köşe sırası). dele: giysilerin örttüğü köşeler; kenardan pay (yakada yaka) halka daha bırakılır, her halkada ic (m) kadar içeri çekilir ki aradan boşluk görünmesin."""
        k = K(); bad = np.zeros(k.n, bool); bad[np.asarray(dele, int)] = True; m = ~bad[k.F].any(1); deep = np.zeros(k.n); have = np.zeros(k.n, bool); have[k.F[m]] = True; X = s.world(s.V, s.W); F = k.F; ust = X[:, 1] > s.joint('neck01')[1] - .17
        for i in range(max(pay, yaka)): m2 = have[F].any(1) & (ust[F].all(1) if i >= pay else True); new = np.zeros(k.n, bool); new[F[m2]] = True; new &= ~have; deep[new] = np.where(ust[new], .003, ic) * (i + 1); have |= new; m = m | m2
        X = X - normals(X, np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])) * deep[:, None]; v, t, T = split(F[m], k.FT[m], len(k.UV)); return X[v], k.UV[t], T, s.kemik(s.W[v], X[v]), v
    def giy(s, f):
        """Vekil ağı -> (V, uv, T, W13, vekil köşe sırası)."""
        f = Vekil(f) if isinstance(f, str) else f; W = f.weights(s.W); X = s.world(f.at(s.V), W); v, t, T = split(f.F, f.FT, len(f.uv)); return X[v], f.uv[t], T, s.kemik(W[v], X[v]), v


def resim(name, size=1024, mode='RGB'):
    """Kaynak doku -> (size, size, 3|4) 0..1 dizi (sRGB), satır 0 üstte."""
    return np.asarray(Image.open(f'{SRC}/textures/{name}').convert(mode).resize((size, size), Image.LANCZOS), np.float32) / 255
def oku(img, uv):
    """İki doğrusal örnekleme, uv sol alt köşeden."""
    h, w = img.shape[:2]; x, y = (uv[:, 0] % 1) * w - .5, (1 - uv[:, 1] % 1) * h - .5; i, j = np.floor(x).astype(int), np.floor(y).astype(int); a, b = (x - i)[:, None], (y - j)[:, None]; g = lambda r, c: img[np.clip(r, 0, h - 1), c % w]
    return (g(j, i) * (1 - a) + g(j, i + 1) * a) * (1 - b) + (g(j + 1, i) * (1 - a) + g(j + 1, i + 1) * a) * b
