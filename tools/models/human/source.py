"""MakeHuman kaynaklı CC0 gövdeden (npm: ara3d-data@1.4.0, assets/) sürücünün ham verisini çıkarır: tools/models/human/govde.npz.
Yalnız kaynak değişince çalıştırılır: python3 -I tools/models/human/source.py <paket>/assets
İçerik: yüz yüz ağ, uv, kemik ağırlıkları, eklemler, seçilmiş biçimler uygulanmış köşeler (metre, +y yukarı, +z ön, +x sol) ve kaş/kirpik/göz/saç ağları."""
import gzip, json, os, struct, sys
import numpy as np

SRC = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__))
TYPES = {'Uint32Array': np.uint32, 'Uint16Array': np.uint16, 'Uint8Array': np.uint8, 'Float32Array': np.float32, 'Int16Array': np.int16, 'Int32Array': np.int32, 'Int8Array': np.int8}


def pack(name):
    b = gzip.open(f'{SRC}/{name}').read(); n = struct.unpack('<I', b[4:8])[0]; h = json.loads(b[8:8 + n]); o = 8 + n; o += (4 - o % 4) % 4
    return h['meta'], {a['name']: np.frombuffer(b, TYPES[a['type']], a['length'], o + a['offset']).copy() for a in h['arrays']}


def main():
    M, A = pack('base.pack'); T, D = pack('targets.pack'); V0 = A['positions'].reshape(-1, 3).astype(np.float64); xyz = [D[k + 'lo'].astype(np.int64) | D[k + 'hi'].astype(np.int64) << 8 for k in 'xyz']

    def target(name):
        s, n, q = T['targets'][name]; i = np.cumsum(D['idx'][s:s + n].astype(int)); return i, np.stack([((np.cumsum(c[s:s + n]) + 32768) & 65535) - 32768 for c in xyz], 1) * q  # sıra ve değerler fark kodlu
    # Genç, atletik, orta boy erkek. Kas/kilo köşeleri arasında ağırlıklı karışım (MakeHuman'ın kendi yöntemi).
    mus, wei, tall, ideal = 0.74, 0.44, 0.40, 0.70
    def corners(prefix, suffix=''):
        out = {}; m = {'averagemuscle': 1 - abs(mus - .5) * 2, ('maxmuscle' if mus > .5 else 'minmuscle'): abs(mus - .5) * 2}; w = {'averageweight': 1 - abs(wei - .5) * 2, ('maxweight' if wei > .5 else 'minweight'): abs(wei - .5) * 2}
        for a, x in m.items():
            for b, y in w.items(): out[f'{prefix}-{a}-{b}{suffix}'] = x * y
        return out
    W = {'macrodetails/caucasian-male-young': .80, 'macrodetails/asian-male-young': .12, 'macrodetails/african-male-young': .08}
    W |= corners('macrodetails/universal-male-young')
    W |= {k: v * abs(tall - .5) * 2 for k, v in corners('macrodetails/height/male-young', '-maxheight' if tall > .5 else '-minheight').items()} | {k: v * ideal for k, v in corners('macrodetails/proportions/male-young', '-idealproportions').items()}
    W |= {'chin/chin-width-incr': .15, 'chin/chin-prominent-incr': .2, 'neck/neck-scale-horiz-incr': .15}
    V = V0.copy()
    for k, w in W.items():
        if w and k in T['targets']: i, d = target(k); V[i] += d * w
        elif w: print('yok', k)
    # Kapalı göz, sıkılmış ağız gibi ifadeler (yüz görünür olduğunda oyun kullanır)
    names = ['expression/units/caucasian/eye-left-closure', 'expression/units/caucasian/eye-right-closure', 'expression/units/caucasian/mouth-corner-puller']; print([k for k in T['targets'] if 'clos' in k or 'smile' in k or 'corner' in k][:20])
    bones = [b['name'] for b in M['bones']]; J = {k: V[v].mean(0) for k, v in M['joints'].items()}; head = np.array([J[b['head']] for b in M['bones']]); tail = np.array([J[b['tail']] for b in M['bones']])
    np.savez_compressed(f'{HERE}/govde.npz', V=V.astype(np.float32), F=A['faceVerts'].reshape(-1, 4), FT=A['faceUVs'].reshape(-1, 4), UV=A['uvs'].reshape(-1, 2), wOff=A['wOff'], wBone=A['wBone'], wVal=A['wVal'], region=A['regions'], bones=np.array(bones), parent=np.array([b['parent'] or '' for b in M['bones']]), head=head, tail=tail)
    print('boy', V[A['faceVerts']].max(0), V[A['faceVerts']].min(0), 'yüz', len(A['faceVerts']) // 4); print({k: M[k] for k in M if k not in ('joints', 'bones')})
    for n in ('upperarm01.L', 'lowerarm01.L', 'wrist.L', 'upperleg01.L', 'lowerleg01.L', 'foot.L', 'neck01', 'head', 'spine01', 'spine03', 'spine05', 'root', 'clavicle.L', 'eye.L'): i = bones.index(n); print(n, head[i].round(3), tail[i].round(3))


main()
