/** Birbirine renk renk uyan giysiler: garajda biri seçilince "Full kit" hepsini birden denetir, eksiklerin tutarını yazar (ui/garaj.js). Önde ayırt eden parça, forma. */
export const KITS = [
  ['je_at_siyah', 'pt_at_siyah', 'gl_df_siyah', 'sh_im_siyah', 'go_kara', 'pa_vk_siyah'],
  ['je_at_kor', 'pt_at_kor', 'gl_df_kor', 'sh_im_kor', 'go_kor', 'pa_vk_kor'],
  ['je_at_limon', 'pt_at_limon', 'gl_df_limon', 'sh_nt_limon', 'go_gumus', 'pa_vk_limon'],
  ['je_at_gumus', 'pt_at_gumus', 'gl_rl_gumus', 'sh_im_gumus', 'go_gumus', 'pa_vk_gumus'],
  ['je_co_mavi', 'pt_at_mavi', 'gl_am_mavi', 'sh_nt_mavi', 'go_mor', 'pa_vk_mavi'],
  ['je_co_mor', 'pt_at_mor', 'gl_rl_mor', 'sh_nt_mor', 'go_mor', 'pa_vk_mor'],
];
/** Ürünün takımı, yoksa undefined. Birkaç takımda geçen parçada giyilenlere en yakın olanı. */
export function kitOf(id, worn = {}) { const on = Object.values(worn), near = k => k.filter(i => on.includes(i)).length; return KITS.filter(k => k.includes(id)).sort((a, b) => near(b) - near(a))[0]; }
