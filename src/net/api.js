/**
 * Sunucunun HTTP yanı (docs/ONLINE.md). Hiçbir çağrı atmaz: yanıt { ok: true, … } ya da { ok: false, error: neden, … } olur; ağ yoksa ya da sunucu susuyorsa neden 'net'tir.
 * base(): sunucunun o anki kökü; token(): o anki belirteç; adreste değil başlıkta gider.
 */
const PATIENCE = 12000; // ms: parola özeti sunucuda sırayla hesaplanır, birkaç saniye sürebilir
export function createApi({ base, token = () => '', fetch = (...a) => globalThis.fetch(...a) }) {
  return async function call(method, path, body, { as = token(), wait = PATIENCE, text = false } = {}) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), wait); try {
      const r = await fetch(base() + path, { method, signal: stop.signal, cache: 'no-store', credentials: 'omit', headers: { ...(as && { authorization: 'Bearer ' + as }), ...(body !== undefined && { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : text ? body : JSON.stringify(body) }), m = await r.json(); if (!m || typeof m !== 'object') return { ok: false, error: 'server' };
      return r.ok ? { ...m, ok: true } : { ...m, ok: false, error: typeof m.error === 'string' ? m.error : 'server' };
    } catch { return { ok: false, error: 'net' }; } finally { clearTimeout(timer); }
  };
}
