/** Sınamaların arka kapısı: tests/online-yardim.mjs sunucunun içine buradan bakar (yol: 'rooms.stats'). Yüklenen sunucuda kapalıdır (isci.js TRY). */
export const peek = r => ({ user: r.user, id: r.id, map: r.map, code: r.room?.code, seat: r.seat, live: !!r.link });
export async function backdoor(it, { path, args }) {
  if (path === 'errors') return Response.json({ value: it.errors }); if (path === 'people') return Response.json({ value: [...it.core.rooms.people.values()].map(peek) }); let at = it.core, of = null; for (const k of path.split('.')) { of = at; at = at[k]; }
  try { return Response.json({ value: (typeof at === 'function' ? await at.apply(of, args) : at) ?? null }); } catch (e) { return Response.json({ error: e.message }); }
}
