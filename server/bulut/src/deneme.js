/** Sınamaların arka kapısı: tests/online-yardim.mjs sunucunun içine buradan bakar (yol: 'rooms.stats'). Yüklenen pakete girmez (isci.js TRY). */
export async function backdoor(it, { path, args }) {
  if (path === 'errors') return Response.json({ value: it.errors }); let at = it.core, of = null; for (const k of path.split('.')) { of = at; at = at[k]; }
  try { return Response.json({ value: (typeof at === 'function' ? await at.apply(of, args) : at) ?? null }); } catch (e) { return Response.json({ error: e.message }); }
}
