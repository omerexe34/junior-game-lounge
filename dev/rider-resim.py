"""rider-resim.mjs'nin çizeri: köşeleri hazır ağları derinlik tamponuyla doldurur, lite-model.js'in kumaş ve takım ışığına yakın gölgeler. mode: '' | 'normal' | 'ag' (üçgen kenarları)."""
import json, sys
import numpy as np
from numba import njit
from PIL import Image
base, out = sys.argv[1:3]; J = json.load(open(base + '.json')); raw = np.memmap(base + '.bin', np.uint8, 'r'); TY = {'Float32Array': np.float32, 'Uint8Array': np.uint8, 'Uint32Array': np.uint32, 'Uint8ClampedArray': np.uint8}
def arr(q): o, n, t = q; d = np.dtype(TY[t]); return np.frombuffer(raw[o:o + n * d.itemsize].tobytes(), d)
def unit(a): return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)


@njit(cache=True)
def dol(X, Y, Z, I, W, H, zb, tb, bb, k0, tek):
    for t in range(len(I)):
        a, b, c = I[t]
        if Z[a] <= .01 or Z[b] <= .01 or Z[c] <= .01: continue
        x0, x1 = max(0, int(min(X[a], X[b], X[c]))), min(W - 1, int(max(X[a], X[b], X[c])) + 1); y0, y1 = max(0, int(min(Y[a], Y[b], Y[c]))), min(H - 1, int(max(Y[a], Y[b], Y[c])) + 1); d = (X[b] - X[a]) * (Y[c] - Y[a]) - (X[c] - X[a]) * (Y[b] - Y[a])
        if abs(d) < 1e-9 or (tek[t] and d > 0): continue  # kumaş tek yüzlüdür
        ia, ib, ic = 1 / Z[a], 1 / Z[b], 1 / Z[c]
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                px, py = x + .5, y + .5; u = ((px - X[a]) * (Y[c] - Y[a]) - (X[c] - X[a]) * (py - Y[a])) / d; v = ((X[b] - X[a]) * (py - Y[a]) - (px - X[a]) * (Y[b] - Y[a])) / d; w = 1 - u - v
                if u < 0 or v < 0 or w < 0: continue
                q = w * ia + u * ib + v * ic
                if q > zb[y, x]: zb[y, x] = q; tb[y, x] = t + k0; bb[y, x, 0] = u * ib / q; bb[y, x, 1] = v * ic / q


def view(e, a, fov, w, h):
    f = unit(np.subtract(a, e)); r = unit(np.cross(f, [0, 1, 0])); u = np.cross(r, f); s = h / 2 / np.tan(np.radians(fov) / 2); return lambda P: (lambda d: (w / 2 + d @ r / np.maximum(d @ f, 1e-6) * s, h / 2 - d @ u / np.maximum(d @ f, 1e-6) * s, d @ f))(P - e)
def oku(T, uv, tile=False):
    """Çift doğrusal okuma; v aşağıdan."""
    im, h, w = T; x = uv[:, 0] * w - .5; y = (1 - uv[:, 1]) * h - .5; x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = (x - x0)[:, None], (y - y0)[:, None]; g = lambda a, b: im[np.clip(b, 0, h - 1), np.clip(a, 0, w - 1)]; return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy
def tex(q, srgb=True):
    if not q: return None
    a = arr(q['d']).reshape(q['h'], q['w'], 4).astype(np.float32) / 255; a = a.copy(); a[..., :3] = a[..., :3] ** 2.2 if srgb else a[..., :3]; return a, q['h'], q['w']
def pkout(c): c = np.minimum(np.sqrt(np.maximum(c, 0)), 1.2327); c = c * (.9 + c * (.35 - .25 * c)); return np.clip(c, 0, 1)


W0, H0 = J['cell']; ss = J['ss']; W, H = W0 * ss, H0 * ss; L = unit(np.array(J['sun'], float)); rows = []; SUN = np.array([2.3, 2.05, 1.65]) * .55; SKY = np.array([.50, .58, .70]); YER = np.array([.42, .36, .28])
def ortam(N): k = N[:, 1:2] * .5 + .5; return (YER + (SKY - YER) * k) * .62
def cevre(R): k = np.clip(R[:, 1:2] * 2.2 + .5, 0, 1); return np.array([.22, .20, .17]) + (np.array([.60, .72, .90]) - [.22, .20, .17]) * k
for S in J['scenes']:
    ms = S['meshes']; off = 0; P, N, T, ao, uv, C, Su, fr, I, cl = ([] for _ in range(10))
    for m in ms: p = arr(m['P']).reshape(-1, 3).astype(float); n = len(p); P.append(p); N.append(arr(m['N']).reshape(-1, 3)); T.append(arr(m['T']).reshape(-1, 4)); ao.append(arr(m['ao'])); uv.append(arr(m['uv']).reshape(-1, 2)); C.append(arr(m['C']).reshape(-1, 4) / 255 if 'C' in m else np.zeros((n, 4))); Su.append(arr(m['S']).reshape(-1, 4) / 255 if 'S' in m else np.zeros((n, 4))); fr.append(arr(m['freq'])); I.append(arr(m['I']).reshape(-1, 3).astype(np.int64) + off); cl.append(np.full(len(I[-1]), m['cloth'])); off += n
    P, N, T, ao, uv, C, Su, fr, I, cl = (np.concatenate(a) for a in (P, N, T, ao, uv, C, Su, fr, I, cl)); ws = ms[0]['ws']; MAP, NOR, ART, SKIN = tex(S['map']), tex(S['nor'], False), tex(S['art']), tex(S['skin'])
    if SKIN: SKIN = (SKIN[0][::-1], *SKIN[1:])
    # güneş haritası
    sr = unit(np.cross(L, [0, 1, 0])); su = np.cross(sr, L); c0 = P.mean(0); K = 1400; sc = K / 2.6; sx, sy, sz = K / 2 + (P - c0) @ sr * sc, K / 2 + (P - c0) @ su * sc, 5 - (P - c0) @ L; zs, ts, bs = np.zeros((K, K)), np.full((K, K), -1), np.zeros((K, K, 2)); cam_ = (Su[I[:, 0], 3] < .5); dol(sx, sy, sz, I[cam_], K, K, zs, ts, bs, 0, np.zeros(cam_.sum(), bool)); row = []
    for e, a, fov in S['cams']:
        e = np.array(e, float); X, Y, Z = view(e, np.array(a, float), fov, W, H)(P); G = np.linspace(1, .82, H)[:, None, None] * np.array(J['bg']) * np.ones((H, W, 1)); im = G.copy(); glass = Su[I[:, 0], 3] > .5
        for kat in (I[~glass], I[glass]):
            zb = np.zeros((H, W)) if kat is not None and len(kat) and not glass.all() and (kat is not None) else np.zeros((H, W)); tb, bb = np.full((H, W), -1), np.zeros((H, W, 2))
            if len(kat) == 0: continue
            saydam = bool(Su[kat[0, 0], 3] > .5); dol(X, Y, Z, kat, W, H, zb, tb, bb, 0, cl[~glass] if not saydam else np.zeros(len(kat), bool))
            if saydam: k = (tb >= 0) & (zb > z0); 
            else: k = tb >= 0; z0 = zb
            t = kat[tb[k]]; b = bb[k]; w = np.column_stack([1 - b.sum(1), b]); mix = lambda A: np.einsum('ij,ij...->i...', w, A[t]); p = mix(P); n = unit(mix(N)); vv = unit(e - p); u = mix(uv); o = mix(ao); o = o * o * .35 + o * .65; kum = np.isin(tb[k], np.where(cl[~glass])[0]) if not saydam else np.zeros(len(t), bool)
            nv = (n * vv).sum(1); yuz = np.where(kum, 1, np.sign(nv + 1e-9)); fn = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]); q = p + n * .006 * yuz[:, None]; i, j = (K / 2 + (q - c0) @ sr * sc), (K / 2 + (q - c0) @ su * sc); dz = 5 - (q - c0) @ L; s = np.zeros(len(p))
            for dx in (-1.5, -.5, .5, 1.5):
                for dy in (-1.5, -.5, .5, 1.5): g = zs[np.clip((j + dy).astype(int), 0, K - 1), np.clip((i + dx).astype(int), 0, K - 1)]; s += (g <= 0) | (1 / np.maximum(g, 1e-9) > dz - .006)
            s /= 16; col = np.zeros((len(p), 3)); al = np.ones(len(p))
            if kum.any():
                m = kum; base = oku(MAP, u[m])[:, :3] + .016; nm = oku(NOR, u[m]); tt = (nm[:, :2] * 2 - 1) * 1.8; cav = (.45 + .275 * ws + (.55 - .275 * ws) * nm[:, 2]) ** 2; TT = mix(T)[m]; N_ = n[m]; Tn = TT[:, :3]; B_ = np.cross(N_, Tn) * np.sign(TT[:, 3:4]); f = 1 - .45 * ws; vt = np.stack([Tn @ L, B_ @ L, Tn[:, 1] * .5, B_[:, 1] * .5], 1) * f; q1 = 1 - np.abs(nv[m]); N_ = N_ - (1.8 * np.minimum(nv[m], 0))[:, None] * vv[m]; ndl = N_ @ L
                nl = np.maximum(ndl + (tt * vt[:, :2]).sum(1), 0) * s[m] * (.72 + .28 * o[m]); fuz = q1 * q1 if J['mode'] != 'eski' else q1 * 0
                am = ortam(N_) * o[m][:, None]; g_ = (cav + (tt * vt[:, 2:]).sum(1)); lum = base @ [.3, .59, .11]; col[m] = base * (am * g_[:, None] + SUN * (nl * (.6 + .4 * cav))[:, None]) + np.array([.62, .74, .86]) * .24 * (q1 ** 3 * (.6 + .4 * N_[:, 1]))[:, None] + (base * .5 + .05) * (fuz * .55)[:, None] * (am + SUN * (.35 * nl)[:, None])
            m = ~kum
            if m.any():
                N_ = n[m] * yuz[m][:, None]; cc, sf = mix(C)[m], Su[t[m][:, 0]]; base = C[t[m][:, 0], :3] ** 2; kind = np.round(sf[:, 2] * 31.875).astype(int); met, coat, rough = sf[:, 0], sf[:, 1], C[t[m][:, 0], 3]; a_ = np.zeros(len(base)); um = u[m]; see = sf[:, 3].copy(); see = np.where(kind == 7, C[t[m][:, 0], 3] * 0 + sf[:, 3], see); base = base * (1 - see)[:, None]
                r3 = np.isin(kind, (3, 6)); base[r3] *= oku(SKIN, um[r3])[:, :3] if r3.any() else 1; ra = np.isin(kind, (1, 2, 7))
                if ra.any(): A = oku(ART, um[ra] + np.where(kind[ra] == 7, .05 * (1 - np.abs(nv[m][ra])), 0)[:, None] * [0, 1]); base[ra] = base[ra] * (1 - A[:, 3:4]) + A[:, :3] * A[:, 3:4]; see[ra] *= 1 - A[:, 3]
                pf = np.isin(kind, (4, 5)); fq = fr[t[m][:, 0]] * 2.0; w1 = np.where(kind == 5, .55 + .45 * (np.hypot(*(np.mod(um * fq[:, None], 1) - .5).T) > .32), .8 + .2 * np.sin(um[:, 0] * fq * 6.28)); base[pf] *= w1[pf][:, None]
                nn = np.maximum((N_ * vv[m]).sum(1), 0); q1 = 1 - nn; ndl = N_ @ L; nl = np.maximum(ndl, 0) * s[m] * (.72 + .28 * o[m]); R = 2 * nn[:, None] * N_ - vv[m]; env = cevre(R); d2 = ((R - L) ** 2).sum(1); al_ = np.maximum(rough ** 2, .02); gg = np.minimum(.36 / al_ ** 2, 450); g2 = np.where(coat < .05, gg, 420); s1 = np.exp2(-d2 * gg) * np.minimum(.28 / al_ ** 2, 60); s2 = np.exp2(-d2 * g2) * np.where(coat < .05, np.minimum(.28 / al_ ** 2, 60), 38); kd = 1 - met * .92; F0 = .04 * np.maximum(coat, 1 - met) * o[m]; Fr = ((1 - rough) * .85 * (1 - .4 * met) + .9 * coat) * o[m]
                c_ = base * (ortam(N_) * (o[m] * kd)[:, None] + SUN * (nl * kd)[:, None] + (env + SUN * s1[:, None] * s[m][:, None]) * met[:, None]) + (env + SUN * (s2 * s[m])[:, None]) * (F0 + q1 ** 5 * Fr)[:, None] + np.array([.62, .74, .86]) * .24 * (q1 ** 3 * (.6 + .4 * N_[:, 1]))[:, None]
                if J['mode'] != 'eski': bant = np.clip(1 - np.abs(ndl - .06) / .34, 0, 1); c_ += (base * [.30, .07, .03] * SUN * (bant * bant * s[m] * o[m])[:, None]) * r3[:, None]
                col[m] = c_; al[m] = 1 - see
            C_ = pkout(col)
            if J['mode'] == 'normal': C_ = n * .5 + .5
            if J['mode'] == 'ag': kn = np.minimum(w.min(1) * 14, 1)[:, None]; C_ = C_ * (.35 + .65 * kn)
            im[k] = im[k] * (1 - al[:, None]) + C_ * al[:, None] + (C_ * (1 - al[:, None]) if saydam else 0)
        im = im.reshape(H0, ss, W0, ss, 3).mean((1, 3)); row.append((np.clip(im, 0, 1) * 255).astype(np.uint8))
    rows.append(np.hstack(row))
    if J.get('atlas'): q = S[J['atlas']]; Image.fromarray(arr(q['d']).reshape(q['h'], q['w'], 4)).convert('RGB').save(out.rsplit('.', 1)[0] + '-atlas.png')
Image.fromarray(np.vstack(rows)).save(out, quality=93)
