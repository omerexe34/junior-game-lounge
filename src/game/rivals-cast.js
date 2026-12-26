import { mark } from '../i18n/index.js';

/**
 * Beş rakip: her yarışta aynı yüzler, oyuncu onları tanır. Adları uydurmadır, çevrilmez. wear: katalogdaki donanım (net/wear.js gibi yalnız yuvalar); seat: ad levhasının rengi (other-tags.js SEAT_COLOR);
 * like: seçtiği iniş biçimi (dev/rakip.mjs) air zıplar, clean düzgün iner, wild savrulur; falls: sıkışınca düşebilir. say: tek kısa söz, yarış sayfası ve kupa için.
 */
export const CAST = {
  juno: { id: 'juno', name: 'Juno', no: 12, seat: 0, like: 'clean', falls: false, say: mark('Never touches the brakes'), wear: { bike: 'firtina', paint2: 'c2_mavi', helmet: 'he_d5_beyaz', goggles: 'go_mavi', armor: 'ar_beyaz', pads: 'pa_beyaz', jersey: 'je_korfez', pants: 'pt_beyaz', gloves: 'gl_beyaz', shoes: 'sh_dh_beyaz' } },
  dex: { id: 'dex', name: 'Dex', no: 88, seat: 3, like: 'air', falls: true, say: mark('Jumps everything'), wear: { bike: 'kartal', paint: 'p_sinyal', paint2: 'c2_siyah', tires: 'ti_dh', helmet: 'he_dh_kor', goggles: 'go_turuncu', armor: 'ar_kor', pads: 'pa_sert', jersey: 'je_kor', pants: 'pt_kor', gloves: 'gl_kor', shoes: 'sh_dh' } },
  moss: { id: 'moss', name: 'Moss', no: 31, seat: 2, like: 'clean', falls: false, say: mark('Quiet, and always there'), wear: { bike: 'kackar', paint: 'p_orman', helmet: 'he_tr_cam', goggles: 'go_limon', armor: 'ar_yok', pads: 'pa_sert', jersey: 'je_zeytin', pants: 'pt_gri', gloves: 'gl_siyah', shoes: 'sh_flat' } },
  zola: { id: 'zola', name: 'Zola', no: 5, seat: 6, like: 'wild', falls: true, say: mark('Wild, loses it in the corners'), wear: { bike: 'sahin', paint: 'p_begonvil', paint2: 'c2_turkuaz', helmet: 'he_vg_mor', goggles: 'go_begonvil', armor: 'ar_pro', pads: 'pa_yumusak', jersey: 'je_begonvil', pants: 'pt_dh', gloves: 'gl_beyaz', shoes: 'sh_dh' } },
  kit: { id: 'kit', name: 'Kit', no: 44, seat: 9, like: 'air', falls: true, say: mark('Youngest, on a hardtail'), wear: { bike: 'marti', paint: 'p_limon', helmet: 'he_lc_siyah', goggles: 'go_seffaf', armor: 'ar_yok', pads: 'pa_yumusak', jersey: 'je_junior', pants: 'pt_kot', gloves: 'gl_yok', shoes: 'sh_bez' } },
};
/** Yarışın güçlüden zayıfa sırası: herkesin iyi olduğu bir hat vardır. */
const ORDER = {
  tepedenLimana: ['juno', 'dex', 'zola', 'moss', 'kit'], gecitler: ['moss', 'juno', 'dex', 'kit', 'zola'], batiHatti: ['dex', 'zola', 'juno', 'kit', 'moss'],
  dag_cam: ['juno', 'moss', 'dex', 'zola', 'kit'], dag_sarikiz: ['zola', 'juno', 'moss', 'dex', 'kit'], dag_kaz: ['dex', 'juno', 'zola', 'moss', 'kit'], dag_slalom: ['kit', 'moss', 'dex', 'juno', 'zola'],
};
/** n: kaç rakip (düşük ayarda 3): madalya sürelerini taşıyan ilk üçü hep vardır. */
export const field = (race, n = 5) => (ORDER[race] || ORDER.tepedenLimana).slice(0, n).map(id => CAST[id]);
