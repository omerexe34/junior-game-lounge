/** Maçka'nın bir kerelik eşyası (kit.sculpt ile konur): büst, dikilitaş, heykel, salıncak, ok tabelası, sokak çalgıcılarının kutusu ve çalgıları. Taban y=0, ön +z. Kimsenin yüzü değildir. */
const TUNC = '#6b5238', KOYU = '#3b3833', BEYAZ = '#ece8df', PI = Math.PI;
/** Beyaz kaide üstünde tunç büst. v: saç, omuz ve sakal değişir. */
export const bust = v => (S, K) => {
  S.at().use('fx').brush('#cfc9bd', { gloss: 0.1 }).box(-0.36, 0.36, 0, 0.14, -0.36, 0.36, 'b').brush(BEYAZ, { gloss: 0.15 }).box(-0.25, 0.25, 0.14, 1.36, -0.25, 0.25, 'bt').brush('#d9d4c8').box(-0.31, 0.31, 1.36, 1.45, -0.31, 0.31).brush('#8d8676', { gloss: 0.4 }).box(-0.15, 0.15, 0.86, 1.04, 0.25, 0.262);
  const Y = 1.45, w = [0.27, 0.3, 0.25, 0.28][v % 4], T = { gloss: 0.55 }; S.brush(TUNC, T).at(0, Y, 0).cyl(0.13, 0.1, 0, 0.08, 10); S.at(0, Y + 0.2, 0).blob(w, 0.17, 0.15, { detail: 1, kb: 0.7 }); S.at(0, Y + 0.33, 0.01).cyl(0.075, 0.065, 0, 0.14, 8); S.at(0, Y + 0.56, 0.015).blob(0.105, 0.14, 0.125, { detail: 1, kb: 0.75 }); S.at(0, Y + 0.54, 0.135).blob(0.02, 0.035, 0.025, { detail: 0 }); S.brush('#54402c', T).at(0, Y + 0.62, -0.02).blob(0.113, 0.1, 0.125, { detail: 1 }); if (v % 2) S.at(0, Y + 0.47, 0.085).blob(0.065, 0.05, 0.05, { detail: 0 });
  S.at(); K.solid(0, 0, 0.6, 0.6, 0, 2, 'stone');
};
export function obelisk(S, K) {
  S.at().use('fx').brush('#cbc6bb').box(-0.42, 0.42, 0, 0.16, -0.42, 0.42, 'b').brush(BEYAZ, { gloss: 0.2 }).at(0, 0, 0, PI / 4).lathe([[0.42, 0.16], [0.3, 1.72], [0, 1.98]], 4, { flat: true }); S.at(0, 0, 0, 0, -0.054).brush('#454a4e').box(-0.15, 0.15, 0.75, 1.35, 0.27, 0.29); S.at(); K.solid(0, 0, 0.7, 0.7, 0, 1.8, 'stone');
}
/** Kolunu göğe kaldırmış koyu tunç kişi, iki kat taş kaidede. */
export function statue(S, K) {
  S.at().use('fx').brush('#aaa396', { gloss: 0.05 }).box(-1.1, 1.1, 0, 0.35, -1.1, 1.1, 'b').brush('#bdb6a8').box(-0.7, 0.7, 0.35, 1.25, -0.7, 0.7, 'b'); const Y = 1.25, B = { gloss: 0.45 }, t = (p, r, k = 7) => S.tube(p.map(([x, y, z]) => [x, y + Y, z]), r, k);
  S.brush(KOYU, B).box(-0.5, 0.5, Y, Y + 0.08, -0.45, 0.45, 'b'); t([[-0.2, 0.05, 0.22], [-0.17, 0.62, 0.16], [-0.1, 1.2, 0]], [0.1, 0.12, 0.17]); t([[0.22, 0.05, -0.18], [0.18, 0.62, -0.06], [0.1, 1.2, 0]], [0.1, 0.12, 0.17]); t([[0, 1.1, 0], [0, 1.5, 0.03], [0.02, 1.95, 0.02]], [0.24, 0.25, 0.27], 9); S.at(0.03, Y + 2.02, 0).blob(0.34, 0.16, 0.17, { detail: 1 }); S.at(); t([[0.04, 2.05, 0.01], [0.06, 2.24, 0.03]], [0.09, 0.08]); S.at(0.07, Y + 2.4, 0.05).blob(0.14, 0.19, 0.16, { detail: 1 }); S.at();
  t([[0.32, 2.06, 0], [0.5, 2.5, 0.05], [0.44, 3.05, 0.1]], [0.1, 0.08, 0.055]); S.at(0.43, Y + 3.12, 0.1).blob(0.07, 0.1, 0.06, { detail: 0 }); S.at(); t([[-0.28, 2.04, 0], [-0.46, 1.66, 0.12], [-0.2, 1.42, 0.3]], [0.1, 0.08, 0.055]);
  S.brush('#46423b', B).at(0, Y, -0.02).extrude([[-0.42, 0.3], [-0.3, 2], [0.32, 2], [0.5, 0.35], [0.1, 0.55]], -0.26, -0.2); S.at(); K.solid(0, 0, 2.2, 2.2, 0, 0.35, 'stone'); K.solid(0, 0, 1.4, 1.4, 0.35, 3.4, 'stone');
}
/** Kırmızı turuncu salıncak: iki çatal ayak, üst boru, iki oturak. */
export function swing(S, K) {
  S.at().use('fx'); for (const s of [-1, 1]) { S.brush(s < 0 ? '#c8442c' : '#d9742c', { gloss: 0.4 }).beam(s * 1.7, 0, 0.8, s * 1.7, 2.35, 0, 0.09).beam(s * 1.7, 0, -0.8, s * 1.7, 2.35, 0, 0.09); K.pole(s * 1.7, 0.6, 0.12, 0, 1.6); K.pole(s * 1.7, -0.6, 0.12, 0, 1.6); }
  S.brush('#d9742c', { gloss: 0.4 }).beam(-1.85, 2.35, 0, 1.85, 2.35, 0, 0.1); for (const x of [-0.75, 0.75]) { S.brush('#5c6064'); for (const e of [-0.2, 0.2]) S.beam(x + e, 2.32, 0, x + e, 0.55, 0.05, 0.014); S.brush('#2f3538').box(x - 0.24, x + 0.24, 0.5, 0.54, -0.07, 0.17); }
}
/** Kahverengi yol tabelası: sözsüz, beyaz ok. */
export function arrow(S, K) {
  S.at().use('fx').brush('#3a3c3b', { gloss: 0.3 }).cyl(0.03, 0.03, 0, 2.25, 6); K.pole(0, 0, 0.05, 0, 2.2); for (const s of [0, PI]) { S.at(0, 1.98, 0, s).brush('#6d4128', { gloss: 0.3 }).box(-0.34, 0.34, -0.17, 0.17, 0.03, 0.05).brush('#f0e9da'); const m = s ? 1 : -1; S.poly([[0.24, 0], [0.06, 0.12], [0.06, 0.045], [-0.24, 0.045], [-0.24, -0.045], [0.06, -0.045], [0.06, -0.12]].map(([x, y]) => [x * m, y]), 0.056); } S.at();
}
/** Çalgıcıların önünde açık duran kutu: kırmızı astar, birkaç bozuk para. */
export function openCase(S) {
  S.at().use('fx').brush('#2b2523', { gloss: 0.2 }).box(-0.45, 0.45, 0, 0.12, -0.18, 0.18, 'bt'); S.brush('#9d2b2a').box(-0.42, 0.42, 0.05, 0.075, -0.15, 0.15, 'b'); S.at(0, 0.12, -0.18, 0, -0.35).brush('#2b2523').box(-0.45, 0.45, 0, 0.36, -0.03, 0).brush('#8a2625').rect(-0.41, 0.41, 0.03, 0.33, 0.004); S.at().brush('#d8b24a', { gloss: 0.8 }); for (let i = 0; i < 9; i++) S.at(-0.32 + (i * 0.23) % 0.64, 0.078, -0.1 + (i * 0.13) % 0.2).cyl(0.018, 0.018, 0, 0.006, 6); S.at();
}
const PIRINC = '#d9a93c', G = { gloss: 0.9 };
/** Çalgılar çalanın ayak yerine göre durur (life-seats.js elleri buraya götürür): ağız 1.55 m, eller 1.2-1.5 m. */
export function trumpet(S) { S.at().use('fx').brush(PIRINC, G).tube([[0, 1.55, 0.17], [0, 1.53, 0.5]], 0.012, 6).tube([[0.03, 1.5, 0.27], [0.03, 1.49, 0.48], [0, 1.53, 0.5]], 0.012, 5); S.at(0, 1.53, 0.5, 0, PI / 2 + 0.05).lathe([[0.013, 0], [0.025, 0.09], [0.075, 0.15]], 10).lathe([[0.075, 0.15], [0.02, 0.08]], 10); S.at(); for (const z of [0.31, 0.35, 0.39]) S.at(0.015, 1.46, z).cyl(0.012, 0.012, 0, 0.1, 5); S.at(); }
export function sax(S) { S.at().use('fx').brush(PIRINC, G).tube([[0, 1.5, 0.15], [0, 1.52, 0.24], [0.02, 1.42, 0.28], [0.05, 0.98, 0.24], [0.06, 0.9, 0.3], [0.06, 0.95, 0.37]], [0.01, 0.014, 0.02, 0.034, 0.042, 0.05], 8, false); S.at(0.06, 0.95, 0.37, 0, 0.25).lathe([[0.05, 0], [0.06, 0.12], [0.095, 0.2]], 10).lathe([[0.095, 0.2], [0.05, 0.05]], 10); S.at(); }
export function drum(S) { S.at(0, 1.05, 0.3, 0, -1.1).use('fx').brush('#a4432f', { gloss: 0.4 }).lathe([[0.19, -0.09], [0.19, 0.09]], 14).brush('#ece4d2').lathe([[0.195, 0.07], [0.195, 0.1], [0, 0.1]], 14); S.at(); }
/** Bebek arabası. */
export function pram(S) {
  S.at().use('fx').brush('#33383c', { gloss: 0.3 }); for (const x of [-0.22, 0.22]) { S.beam(x, 0.12, 0.34, x, 0.62, -0.1, 0.03).beam(x, 0.12, -0.3, x, 0.98, -0.52, 0.03); for (const z of [0.34, -0.3]) { S.at(x, 0.12, z, 0, 0, PI / 2).cyl(0.12, 0.12, -0.02, 0.02, 10, { cap0: true }); S.at(); } }
  S.beam(-0.22, 0.98, -0.52, 0.22, 0.98, -0.52, 0.035); S.brush('#7c3340', { gloss: 0.1 }).box(-0.2, 0.2, 0.42, 0.62, -0.28, 0.38); S.at(0, 0.62, -0.06).blob(0.22, 0.34, 0.26, { detail: 1 }); S.at().brush('#e6ddcc').box(-0.17, 0.17, 0.6, 0.66, 0.02, 0.36); S.at();
}
