/**
 * Sayfadaki veri kutusunu okur ve siler. Derleme, model paketlerini ve resimleri betiğe değil kendi <script type="text/plain"> kutularına koyar
 * (tools/build.mjs): betik 2 MB kalır, 14 MB'lık yazı bellekte hem kaynak hem dizgi olarak durmaz.
 */
export function crate(id) { const e = document.getElementById(id), t = e.textContent; e.remove(); return t; }
