"""Ayrıntı düzeyleri, köşe gölgesi (AO) ve ikili paket (.bin; sıkıştıran: pak.py)."""
import json, struct
import numpy as np
import ctypes
import meshoptimizer as mo
from meshoptimizer._loader import lib as _lib
import trimesh
from trimesh.ray.ray_pyembree import RayMeshIntersector
from .mesh import MATS, Part, unit
from . import pak

_sz, _u, _f = ctypes.c_size_t, ctypes.POINTER(ctypes.c_uint), ctypes.POINTER(ctypes.c_float); _simp = _lib.meshopt_simplifyWithAttributes
_simp.argtypes = [_u, _u, _sz, _f, _sz, _sz, _f, _sz, _f, _sz, ctypes.c_void_p, _sz, ctypes.c_float, ctypes.c_uint, _f]; _simp.restype = _sz

# Düzeyler: 0 vitrin, 1 oyun yüksek, 2 oyun orta (telefon), 3 oyun düşük / uzak. (konum hatası m, normal ağırlığı m)
LEVELS = [(0.00026, 0.0021), (0.00045, 0.0026), (0.0012, 0.0034), (0.0032, 0.0040)]
# keep işareti -> (ilk, son) düzey: 0 hepsi, 1: 0-1, 2: yalnız 0, 3: 0-2, 4: 2-3 (delikli yakın ağın sade karşılığı), 5: yalnız 3, 6: yalnız 1, 7: yalnız 2, 8: 1-3. Aynı ağ iki işaretle eklenmez: üst üste binen köşeler sadeleşmeyi kilitler
KEEP = {0: (0, 3), 1: (0, 1), 2: (0, 0), 3: (0, 2), 4: (2, 3), 5: (3, 3), 6: (1, 1), 7: (2, 2), 8: (1, 3)}
def kept(k, L): return np.array([a <= L <= b for a, b in KEEP.values()])[k]
FIXED = set()  # bu kodlardaki ağ zaten o düzey için kurulmuştur, sadeleştirilmez (kabartma.py)


def weld_verts(v, n, m, k, t):
    """Aynı konum+normal+malzemeli köşeleri birleştirir."""
    q = np.column_stack([np.round(v * 2e5), np.round(n * 60), m, k]).astype(np.int64); _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); t = inv.reshape(-1)[t]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]; return v[first], n[first], m[first], k[first], t


def orient(v, n, t):
    """Sarımı köşe normallerine uydurur (öndeki yüz dışa bakar). Karar bağlı ağ başına alan ağırlıklı oyla verilir: komşular tutarlı kalır."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    g = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); vote = (g * n[t].sum(1)).sum(1); e = np.vstack([t[:, [0, 1]], t[:, [1, 2]]]); _, lab = connected_components(coo_matrix((np.ones(len(e), np.int8), (e[:, 0], e[:, 1])), shape=(len(v), len(v))), directed=False)
    c = lab[t[:, 0]]; bad = np.bincount(c, vote, lab.max() + 1)[c] < 0; t = t.copy(); t[bad] = t[bad][:, ::-1]; return t


def simplify(v, n, t, err, nw, also=None):
    # konum yuvarlanır ve -0.0 silinir: meshopt eşit konumu bit bit karşılaştırır, aynalanan iki yarının dikişi yoksa çatlar
    if len(t) == 0: return t
    vf = np.ascontiguousarray(np.round(np.asarray(v, float), 8) + 0.0, np.float32); ext = float((vf.max(0) - vf.min(0)).max()); idx = t.astype(np.uint32).reshape(-1); out = np.zeros_like(idx); w = np.full(3, nw / max(ext, 1e-6), np.float32)
    if also is not None: n = np.hstack([n, also]); w = np.r_[w, np.full(also.shape[1], 1 / max(ext, 1e-6), np.float32)].astype(np.float32)  # köşelerin ikinci yeri (m): sadeleşen ağ o biçimde de bozulmaz
    nf = np.ascontiguousarray(n, np.float32); P = lambda a, T: a.ctypes.data_as(T)
    c = _simp(P(out, _u), P(idx, _u), len(idx), P(vf, _f), len(vf), 12, P(nf, _f), nf.shape[1] * 4, P(w, _f), nf.shape[1], None, 0, err, mo.SIMPLIFY_ERROR_ABSOLUTE | mo.SIMPLIFY_PRUNE, None); return out[:c].reshape(-1, 3).astype(np.int64)


def reduce(v, n, t, k, L, scale=1.0):
    """L düzeyinin üçgenleri: o düzeyde kalan ağlar sadeleşir, düzeye göre kurulmuş olanlar (FIXED) olduğu gibi geçer."""
    t = t[kept(k, L)[t[:, 0]]]; own = np.isin(k[t[:, 0]], list(FIXED)); return np.vstack([t[own], simplify(v, n, t[~own], LEVELS[L][0] * scale, LEVELS[L][1] * scale)])


class Occluder:
    def __init__(self, parts):
        V, T, k = [], [], 0
        for p in parts:
            a = p.arrays() if hasattr(p, 'arrays') else p; v, t = a[0], a[2]; t = t[kept(a[4], 0)[t[:, 0]]] if len(a) > 4 else t  # yalnız uzakta görünen ağ gölge düşürmez
            V.append(v); T.append(t + k); k += len(v)
        self.V, self.T = np.vstack(V), np.vstack(T); self.I = RayMeshIntersector(trimesh.Trimesh(self.V, self.T, process=False), scale_to_box=False)

    def ao(self, p, n, rays=72, reach=0.16, seed=3):
        """Kosinüs ağırlıklı açıklık: 1 açık, 0 kapalı. reach: bu uzaklıktan sonrası sayılmaz."""
        if len(p) == 0: return np.zeros(0)
        g = np.random.default_rng(seed); o = p + n * 6e-4; acc = np.zeros(len(p)); Tn = np.cross(self.V[self.T[:, 1]] - self.V[self.T[:, 0]], self.V[self.T[:, 2]] - self.V[self.T[:, 0]]); A = self.V[self.T[:, 0]]
        for _ in range(rays):
            d = unit(n + unit(g.normal(size=p.shape)) * 0.985); h = self.I.intersects_first(o, d); m = h >= 0; q = h[m]; den = (d[m] * Tn[q]).sum(1); s = ((A[q] - o[m]) * Tn[q]).sum(1) / np.where(np.abs(den) < 1e-18, 1e-18, den); acc[m] += np.clip(1 - s / reach, 0, 1) ** 0.7
        return 1 - acc / rays


def oct_encode(n, bits=11):
    n = unit(n); a = np.abs(n).sum(1, keepdims=True); p = n[:, :2] / a; z = n[:, 2] < 0; f = (1 - np.abs(p[:, ::-1])) * np.where(p >= 0, 1, -1); p[z] = f[z]; q = 2 ** (bits - 1) - 1; return (np.round(p * q) * (32767 // q)).astype(np.int16)


def far_occluders(parts):
    """Uzak düzeylerin gölgeleyicileri: o düzeyde silinen küçük parça (rozet, cıvata, kapak) altındaki boyada leke bırakmaz."""
    return {L: Occluder([q for q in (level(p, L, getattr(p, 'opt', {}).get('scale', 1.0)) for p in parts) if len(q[2])]) for L in (2, 3)}


def encode_part(part, occ=None, levels=(0, 1, 2, 3), rays=72, reach=0.16, ao_floor=0.0, scale=1.0, far=None, shade=None):
    """-> (başlık, [ikili parçalar], özet). scale: küçük parçalarda hata eşiğini daraltır. far: {düzey: Occluder} (far_occluders). shade(v, n): gölgeye çarpan. ao_floor: gölgenin tabanı, sayı ya da {malzeme: sayı}."""
    v, n, t, m, k = part.arrays(); v, n, m, k, t = weld_verts(v, n, m, k, t); t = orient(v, n, t); lo = v.min(0); s = float((v.max(0) - lo).max()) / 65535 or 1e-9; occ = occ or Occluder([part]); head, blobs, info = {'o': lo.round(7).tolist(), 's': s, 'l': []}, [], []; prev = None
    for L in levels:
        r = reduce(v, n, t, k, L, scale)
        if len(r) == 0: head['l'].append(None); info.append(0); continue
        used, inv = np.unique(r, return_inverse=True); r = inv.reshape(-1, 3); ao = ((far or {}).get(L) or occ).ao(v[used], n[used], rays, reach); fl = np.array([ao_floor.get(n_, 0.0) for n_ in MATS])[m[used]] if isinstance(ao_floor, dict) else ao_floor; ao = np.clip(fl + (1 - fl) * ao, 0, 1) * (1 if shade is None else shade(v[used], n[used]))
        raw = np.zeros((len(used), 12), np.uint8); q = np.round((v[used] - lo) / s).clip(0, 65535).astype('<u2'); raw[:, :6] = q.view(np.uint8).reshape(-1, 6); raw[:, 6] = m[used]; raw[:, 7] = np.round(ao * 255); raw[:, 8:12] = oct_encode(n[used]).astype('<i2').view(np.uint8).reshape(-1, 4)
        idx = r.astype(np.uint32).reshape(-1).copy(); out = np.zeros_like(idx); mo.optimize_vertex_cache(out, idx, vertex_count=len(used)); dst = np.zeros_like(raw); nv = mo.optimize_vertex_fetch(dst, out, raw); raw = np.ascontiguousarray(dst[:nv])
        eb, ei = mo.encode_vertex_buffer(raw, nv, 12), mo.encode_index_buffer(out, len(out), nv); head['l'].append([nv, len(eb), len(out), len(ei)]); blobs += [eb, ei]; info.append(len(out) // 3)
    return head, blobs, info


def write(path, parts, occ=None, meta=None, far=None, **kw):
    """parts: ad -> Part. occ: ad -> Occluder ya da hepsi için tek Occluder. far: ad -> far_occluders. Özet satırı basar."""
    J, B, total = {'mats': MATS, 'parts': {}, 'meta': meta or {}}, [], np.zeros(4, int)
    for name, p in parts.items():
        if p.tris == 0: continue
        o = occ.get(name) if isinstance(occ, dict) else occ; h, b, info = encode_part(p, o, far=(far or {}).get(name), **{**kw, **getattr(p, 'opt', {})}); J['parts'][name] = h; B += b; info += [0] * (4 - len(info)); total += info; print(f'  {name:22s} {p.tris:7d} -> ' + ' '.join(f'{i:6d}' for i in info) + f'   {sum(map(len, b)) / 1024:.0f} KB')
    js = json.dumps(J, ensure_ascii=False, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); data = b'JFM1' + struct.pack('<I', len(js)) + js + b''.join(B); data = pak.save(path, data); print(f'{path}: {len(data) / 1024:.0f} KB, üçgen {total.tolist()}'); return data


def level(part, L, scale=1.0):
    """Önizleme için bir ayrıntı düzeyini Part olarak döner."""
    v, n, t, m, k = part.arrays(); v, n, m, k, t = weld_verts(v, n, m, k, t); r = reduce(v, n, t, k, L, scale); u, inv = np.unique(r, return_inverse=True); return v[u], n[u], inv.reshape(-1, 3), m[u]
