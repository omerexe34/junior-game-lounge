"""Önizleme için en küçük glTF ikilisi yazıcısı."""
import json, struct
import numpy as np
from PIL import Image
def glb(parts, path):
    """parts: [(V, UV, tri, PIL resmi ya da renk, saydam mı, [normal])] -> glTF ikilisi"""
    import io
    B = bytearray(); J = {'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'materials': [], 'accessors': [], 'bufferViews': [], 'images': [], 'textures': [], 'samplers': [{'magFilter': 9729, 'minFilter': 9987}]}
    def view(b):
        while len(B) % 4: B.append(0)
        J['bufferViews'].append({'buffer': 0, 'byteOffset': len(B), 'byteLength': len(b)}); B.extend(b); return len(J['bufferViews']) - 1
    def acc(a, typ, ct):
        d = {'bufferView': view(a.tobytes()), 'componentType': ct, 'count': len(a) if typ != 'SCALAR' else a.size, 'type': typ}
        if typ == 'VEC3': d['min'] = a.min(0).tolist(); d['max'] = a.max(0).tolist()
        J['accessors'].append(d); return len(J['accessors']) - 1
    for p in parts:
        v, uv, t, img, al = p[:5]
        if not len(t): continue
        m = {'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': .9}, 'doubleSided': bool(al)}
        if al: m['alphaMode'] = 'MASK'; m['alphaCutoff'] = .5
        if isinstance(img, Image.Image): bio = io.BytesIO(); img.save(bio, 'PNG', compress_level=1); J['images'].append({'bufferView': view(bio.getvalue()), 'mimeType': 'image/png'}); J['textures'].append({'source': len(J['images']) - 1, 'sampler': 0}); m['pbrMetallicRoughness']['baseColorTexture'] = {'index': len(J['textures']) - 1}
        else: m['pbrMetallicRoughness']['baseColorFactor'] = list(img)
        J['materials'].append(m); at = {'POSITION': acc(np.asarray(v, np.float32), 'VEC3', 5126)}
        if uv is not None: q = np.asarray(uv, np.float32).copy(); q[:, 1] = 1 - q[:, 1]; at['TEXCOORD_0'] = acc(q, 'VEC2', 5126)
        if len(p) > 5: at['NORMAL'] = acc(np.asarray(p[5], np.float32), 'VEC3', 5126)
        J['meshes'].append({'primitives': [{'attributes': at, 'indices': acc(np.asarray(t, np.uint32).reshape(-1), 'SCALAR', 5125), 'material': len(J['materials']) - 1}]}); J['nodes'].append({'mesh': len(J['meshes']) - 1}); J['scenes'][0]['nodes'].append(len(J['nodes']) - 1)
    if not J['images']:
        for k in ('images', 'textures', 'samplers'): del J[k]
    while len(B) % 4: B.append(0)
    J['buffers'] = [{'byteLength': len(B)}]; j = json.dumps(J).encode(); j += b' ' * (-len(j) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x46546c67, 2, 12 + 8 + len(j) + 8 + len(B)) + struct.pack('<II', len(j), 0x4e4f534a) + j + struct.pack('<II', len(B), 0x004e4942) + bytes(B))
