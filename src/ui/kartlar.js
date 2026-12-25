/** Üretilmiş dosya: node tools/models/kart.mjs. Dükkân kartlarının resimleri: ürünlerin gerçek modellerinden çekilmiş dizgiler. */
import bisiklet from '../../assets/kart/bisiklet.webp';
import koruma from '../../assets/kart/koruma.webp';
import kiyafet from '../../assets/kart/kiyafet.webp';
export const COLS = 8;
export const DIZGI = {
  bisiklet: { bytes: bisiklet, w: 208, h: 156, ids: 'marti yoruk keci cakal poyraz sahin kartal taklaci firtina kackar ida p_orj p_deniz p_kiremit p_turkuaz p_krem p_zeytin p_limon p_begonvil p_mat p_ham p_altin br_tel br_h2 br_h4 br_pro ti_std ti_kaldirim ti_dirt ti_dh ti_tan ri_siyah ri_gumus ri_turuncu ri_kirmizi ri_beyaz ri_mavi ri_altin'.split(' ') },
  koruma: { bytes: koruma, w: 184, h: 184, ids: 'he_mahalle he_bere he_bere_kor he_sapka he_sapka_siyah he_yarim he_yarim_kor he_yarim_siyah he_ff he_ff2 he_ff_dalga he_ff_limon he_dh he_dh_yaris he_dh_begonvil he_karbon he_karbon_deniz go_seffaf go_turuncu go_mavi go_altin go_begonvil ar_yelek ar_gogus ar_beyaz ar_kor ar_pro ar_zirh ar_zirh_beyaz pa_yumusak pa_sert pa_beyaz'.split(' ') },
  kiyafet: { bytes: kiyafet, w: 184, h: 184, ids: 'je_tisort je_simit je_koyu je_cizgi je_kiremit je_korfez je_kor je_gunbatimi je_zeytin je_begonvil je_emaye je_junior je_siyah pt_junior pt_kot pt_kot_siyah pt_sort pt_sort_mavi pt_dh pt_kor pt_beyaz pt_mavi pt_gri gl_siyah gl_kor gl_beyaz gl_mavi sh_spor sh_bez sh_flat sh_flat_deniz sh_dh sh_dh_beyaz'.split(' ') },
};
