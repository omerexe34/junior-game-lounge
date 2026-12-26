/** Üretilmiş dosya: node tools/models/kart.mjs. Dükkân kartlarının resimleri: ürünlerin gerçek modellerinden çekilmiş dizgiler. */
import bisiklet from '../../assets/kart/bisiklet.webp';
import fork from '../../assets/kart/fork.webp';
import shock from '../../assets/kart/shock.webp';
import brakes from '../../assets/kart/brakes.webp';
import rotor from '../../assets/kart/rotor.webp';
import tires from '../../assets/kart/tires.webp';
import rims from '../../assets/kart/rims.webp';
import hub from '../../assets/kart/hub.webp';
import bar from '../../assets/kart/bar.webp';
import grips from '../../assets/kart/grips.webp';
import saddle from '../../assets/kart/saddle.webp';
import pedals from '../../assets/kart/pedals.webp';
import koruma from '../../assets/kart/koruma.webp';
import kiyafet from '../../assets/kart/kiyafet.webp';
export const COLS = 8;
export const DIZGI = {
  bisiklet: { bytes: bisiklet, w: 208, h: 156, ids: 'marti yoruk kaya ari keci cakal sahin kartal poyraz taklaci firtina kackar kasirga boran devran yaman ida'.split(' ') },
  fork: { bytes: fork, w: 176, h: 132, ids: 'ma_rox40 ma_rox40_kor ma_rox40_ak ma_rox40_sade ma_welter ma_baxxer ma_welter_ay ma_58 ma_58_kara ma_eldorado ma_eldorado_kir ma_nordin ma_rox38 ma_rox38_kor ma_rox38_orman ma_rox38_sade ma_zek_kirmizi ma_zek ma_okapi ma_zek_beyaz ma_zek_sel ma_mezzo ma_mezzo_ak ma_durolite ma_durolite_mavi ma_bombard ma_z1_kara ma_rox36 ma_rox36_kor ma_rox36_mavi ma_rox36_sade ma_sonnet ma_lyrix ma_lyrix_yesil ma_lyrix_sel ma_35gold ma_35gold_kir ma_rox34 ma_rox34_ak ma_rox34_ritim ma_sunrise ma_sunrise_kara ma_lance ma_spike_gumus ma_spike_sel ma_carnival ma_carnival_kara ma_rox_dj ma_rox_dj_kara ma_rox_dj_ak ma_bombard_dj ma_bombard_dj_kara ma_lance_dj ma_spikedj ma_orj.altin35 ma_orj.rox36 ma_orj.zek ma_orj.rox36dj ma_orj.spikedj ma_orj.baxxer ma_orj.rox40 ma_orj.rox38 ma_orj.baxxer_dar'.split(' ') },
  shock: { bytes: shock, w: 176, h: 132, ids: 'am_super_yay am_super_yay_siyah am_vivant_yay am_vivant_yay_kirmizi am_rox_yay am_rox_dhz2_siyah am_bombard_cr am_jaden am_kitsune am_typhoon am_storica am_nordin am_topas am_kitsune_hava am_super_hava am_vivant_hava am_nordin_hava am_rox_hover am_rox_hx am_rox_hava am_rox_mini am_orj.sdc am_orj.vvc am_orj.hx2 am_orj.hsl am_orj.dhz2 am_orj.sda'.split(' ') },
  brakes: { bytes: brakes, w: 176, h: 132, ids: 'br_tel br_h2 br_m5 br_guild br_h4 br_cipher br_trq br_magma br_m7r br_gustaf br_pro br_pro_gumus br_pro_mor'.split(' ') },
  rotor: { bytes: rotor, w: 176, h: 132, ids: 'di_freezer di_storma di_wave di_wave_kirmizi di_wave_mavi di_wave_yesil di_faith di_faith_gumus di_faith_mavi di_faith_kirmizi di_faith_kor di_faith_mor di_orj.factory di_faith_gumus.factory'.split(' ') },
  tires: { bytes: tires, w: 176, h: 132, ids: 'ti_std ti_kaldirim ti_kaldirim_s ti_dirt ti_krypta_beyaz ti_hawk ti_dh ti_kendo ti_spear ti_spear_sari ti_tacky ti_tan ti_molly_turuncu ti_molly'.split(' ') },
  rims: { bytes: rims, w: 176, h: 132, ids: 'ri_siyah ri_gumus ri_turuncu ri_kirmizi ri_beyaz ri_mavi ri_altin ri_synth ri_orj'.split(' ') },
  hub: { bytes: hub, w: 176, h: 132, ids: 'hu_18 hu_24 hu_faith4_siyah hu_faith4_gumus hu_faith4_kirmizi hu_faith4_mavi hu_faith4_mor hu_faith4_turuncu hu_faith5_siyah hu_faith5_gumus hu_faith5_kirmizi hu_faith5_mavi hu_faith5_mor hu_faith5_turuncu hu_dt18 hu_dt36 hu_dt54 hu_hadlow hu_profila_siyah hu_profila_altin hu_kris_siyah hu_kris_kirmizi hu_kris_turkuaz hu_kris_altin hu_hydro_siyah hu_hydro_turuncu hu_hydro_mor hu_hydro_yesil hu_oniks'.split(' ') },
  bar: { bytes: bar, w: 176, h: 132, ids: 'gi_ham gi_mor gi_kalin_siyah gi_kalin_altin gi_kalin_kor gi_yuksek gi_koprulu gi_karbon gi_orj.stem_trail gi_orj.stem_dj gi_orj.stem_dm'.split(' ') },
  grips: { bytes: grips, w: 176, h: 132, ids: 'el_siyah el_gri el_kor el_kirmizi el_mavi el_turkuaz el_pembe el_sakiz el_beyaz el_orj.grip_lock el_orj.grip_dj'.split(' ') },
  saddle: { bytes: saddle, w: 176, h: 132, ids: 'se_siyah se_kirmizi se_mavi se_beyaz se_kor se_deri se_orj.saddle_trail se_orj.saddle_dj se_orj.saddle_dh'.split(' ') },
  pedals: { bytes: pedals, w: 176, h: 132, ids: 'pe_siyah pe_yesil pe_pembe pe_kor pe_beyaz pe_damga_siyah pe_damga_kirmizi pe_damga_mavi pe_damga_mor pe_damga_altin pe_orj.pedal_comp pe_orj.pedal_alloy'.split(' ') },
  koruma: { bytes: koruma, w: 184, h: 184, ids: 'he_transit he_mahalle he_bere he_bere_kor he_sapka he_sapka_siyah he_lc_siyah he_lc_nane he_lc_mercan he_lc_leylak he_yarim he_yarim_kor he_yarim_siyah he_hiz_beyaz he_hiz_yaris he_vg_gece he_vg_beyaz he_vg_kor he_vg_mor he_transit_gece he_transit_kor he_transit_retro he_ff he_ff2 he_tr_cam he_tr_alev he_of_grafit he_of_buz he_of_kum he_of_volt he_d5_beyaz he_ff_dalga he_d5_gece he_ff_limon he_dh he_dh_kor he_dh_yaris he_dh_begonvil he_karbon he_karbon_deniz go_seffaf go_turuncu go_limon go_begonvil go_duman go_buzul go_yanardag go_acik go_mavi go_altin go_alev ca_mini ca_hero12 ca_osmo ca_hero13 ca_ace ar_yelek ar_gogus ar_beyaz ar_kor ar_pro ar_zirh ar_zirh_beyaz pa_yumusak pa_sert pa_beyaz'.split(' ') },
  kiyafet: { bytes: kiyafet, w: 184, h: 184, ids: 'je_tisort je_simit je_koyu je_cizgi je_kiremit je_korfez je_kor je_gunbatimi je_zeytin je_begonvil je_emaye je_junior je_siyah pt_junior pt_kot pt_kot_siyah pt_sort pt_sort_mavi pt_dh pt_kor pt_beyaz pt_mavi pt_gri gl_siyah gl_kor gl_beyaz gl_mavi sh_spor sh_bez sh_flat sh_flat_deniz sh_dh sh_dh_beyaz'.split(' ') },
};
