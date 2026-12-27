"""Dokulu ağların tarayıcısız önizlemesi (embree): güneş, gölge, gök ışığı. Kasabalı ve seyirci pişerken göz denetimi içindir.

  resimle([{V, N, T, uv, img, renk}], (göz, bakılan nokta, dikey açı), (en, boy)) -> (boy, en, 3) sRGB. img yoksa renk (nv, 3) köşe rengidir (doğrusal)."""
import numpy as np
import trimesh
from trimesh.ray.ray_pyembree import RayMeshIntersector
from .insan import oku
from .mesh import unit

GUNES = unit(np.array([-.55, .72, .62]))
def resimle(L, kam, boy=(480, 640), zemin=True, aa=2, golge=True):
    V, N, T, no, k = [], [], [], [], 0
    for i, m in enumerate(L): V.append(m['V']); N.append(m['N']); T.append(m['T'] + k); no.append(np.full(len(m['T']), i)); k += len(m['V'])
    V, N, T, no = map(np.concatenate, (V, N, T, no)); I = RayMeshIntersector(trimesh.Trimesh(V, T, process=False)); g, h, aci = kam; g, h = np.array(g, float), np.array(h, float); w, b = boy[0] * aa, boy[1] * aa
    f = unit(h - g); r = unit(np.cross(f, [0, 1, 0])); u = np.cross(r, f); t = np.tan(np.radians(aci) / 2); x, y = np.meshgrid((np.arange(w) + .5) / w * 2 - 1, 1 - (np.arange(b) + .5) / b * 2); d = unit(f + r * (x.reshape(-1, 1) * t * w / b) + u * (y.reshape(-1, 1) * t)); o = np.tile(g, (len(d), 1))
    out = np.tile(np.array([.50, .66, .74]), (len(d), 1)); yer = np.where((d[:, 1] < 0) & zemin, -g[1] / np.minimum(d[:, 1], -1e-6), 1e9); P, ry, tri = I.intersects_location(o, d, multiple_hits=False); uz = np.full(len(d), 1e9); uz[ry] = np.linalg.norm(P - g, axis=1)
    z = np.where(yer < uz)[0]; z = z[yer[z] < 60]; p = g + d[z] * yer[z][:, None]; out[z] = np.array([.42, .36, .27]) * (.35 + .75 * ~I.intersects_any(p + [0, .002, 0], np.tile(GUNES, (len(p), 1))))[:, None]
    a = V[T[tri]]; v0, v1, v2 = a[:, 1] - a[:, 0], a[:, 2] - a[:, 0], P - a[:, 0]; d00, d01, d11, d20, d21 = [(p * q).sum(1) for p, q in ((v0, v0), (v0, v1), (v1, v1), (v2, v0), (v2, v1))]; q = np.maximum(d00 * d11 - d01 * d01, 1e-18); B = np.stack([np.zeros(len(q)), (d11 * d20 - d01 * d21) / q, (d00 * d21 - d01 * d20) / q], 1); B[:, 0] = 1 - B[:, 1] - B[:, 2]
    n = unit((N[T[tri]] * B[..., None]).sum(1)); gn = unit(np.cross(v0, v1)); ters = (gn * d[ry]).sum(1) > 0; n[ters] *= -1; gn[ters] *= -1; C = np.zeros((len(ry), 3)); k = 0
    for i, m in enumerate(L):
        s = no[tri] == i; t3 = T[tri[s]] - k; k += len(m['V'])
        if m.get('img') is not None: c = oku(m['img'], (m['uv'][t3] * B[s][..., None]).sum(1))[:, :3] ** 2.2; C[s] = c * (m['renk'][t3] * B[s][..., None]).sum(1) if m.get('renk') is not None else c
        else: C[s] = (m['renk'][t3] * B[s][..., None]).sum(1)
    isik = np.clip((n * GUNES).sum(1), 0, 1) * (~I.intersects_any(P + gn * 2e-3, np.tile(GUNES, (len(P), 1))) if golge else 1); C = C * (1 - .45 * ters[:, None]); out[ry] = C * (isik[:, None] * np.array([1.75, 1.55, 1.25]) + (.5 + .5 * n[:, 1:2]) * np.array([.55, .62, .72]) + (.5 - .5 * n[:, 1:2]) * np.array([.32, .27, .2]))
    out = out.reshape(b, w, 3).reshape(b // aa, aa, w // aa, aa, 3).mean((1, 3)); return np.clip(out / (1 + .18 * out), 0, 1) ** (1 / 2.2)
