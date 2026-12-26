/**
 * Oyunun bütün fotoğraflarının kadrajları (tools/cekim.mjs). Yeni bir hat, meydan ya da mil eklenince buraya kadrajı yazılır; haritadan kalkan atlanır.
 * Sahne (biri): atla: transfer kimliği · hat: yarış hattı, yol: [x, z] durulacak yer (ya da k: hattın kaçta kaçı) · yer: [x, z, yön, hız] · dur: [x, z, yön].
 *   el: o sıradaki girdi (hareket, yatma), at: havada kaçıncı saniyede durulacağı, t: yerde kaç saniye. kilik: bisiklet ve giysi, saat: ışık.
 * c, kamera: a: sürücünün yönüne göre açı (0 önü, 90 solu, 180 arkası), r: uzaklık, h: sürücüden yüksekliği, fov, x ve y: sürücünün karedeki yeri (0-1), e: eğim (derece).
 */
const MAVI = { bike: 'kartal', paint: 'p_orj', helmet: 'he_dh_yaris', goggles: 'go_mavi', armor: 'ar_yok', pads: 'pa_beyaz', jersey: 'je_junior', pants: 'pt_mavi', gloves: 'gl_kor', shoes: 'sh_dh_beyaz' };
const KOR = { bike: 'kasirga', paint: 'p_orj', helmet: 'he_dh_kor', goggles: 'go_altin', armor: 'ar_yok', pads: 'pa_yok', jersey: 'je_kor', pants: 'pt_dh', gloves: 'gl_siyah', shoes: 'sh_dh' };
const DENIZ = { bike: 'firtina', paint: 'p_orj', helmet: 'he_karbon_deniz', goggles: 'go_buzul', armor: 'ar_yok', pads: 'pa_yok', jersey: 'je_korfez', pants: 'pt_gri', gloves: 'gl_mavi', shoes: 'sh_dh' };
const SOKAK = { bike: 'taklaci', paint: 'p_orj', helmet: 'he_lc_nane', goggles: 'go_yok', armor: 'ar_yok', pads: 'pa_yok', jersey: 'je_cizgi', pants: 'pt_kot', gloves: 'gl_yok', shoes: 'sh_flat' };
const ORMAN = { bike: 'poyraz', paint: 'p_orj', helmet: 'he_tr_cam', goggles: 'go_turuncu', armor: 'ar_yok', pads: 'pa_yok', jersey: 'je_gunbatimi', pants: 'pt_gri', gloves: 'gl_siyah', shoes: 'sh_dh' };

/** Yükleme resimlerinin sürücüsü (oyuncunun isteği, 26 Aralık): en güçlü iniş bisikleti, en iyi parçalar, baştan ayağa tam koruma. */
const GUC = { bike: 'kasirga', paint: 'p_orj', fork: 'ma_rox40', shock: 'am_vivant_yay', brakes: 'br_pro', rotor: 'di_freezer', pedals: 'pe_damga_altin', bar: 'gi_karbon' };
const TAM_BEYAZ = { ...GUC, helmet: 'he_dh_yaris', goggles: 'go_altin', armor: 'ar_beyaz', pads: 'pa_beyaz', jersey: 'je_junior', pants: 'pt_beyaz', gloves: 'gl_beyaz', shoes: 'sh_dh_beyaz' };
const TAM_KOR = { ...GUC, helmet: 'he_dh_kor', goggles: 'go_alev', armor: 'ar_kor', pads: 'pa_sert', jersey: 'je_kor', pants: 'pt_kor', gloves: 'gl_kor', shoes: 'sh_dh' };
const TAM_DENIZ = { ...GUC, helmet: 'he_karbon_deniz', goggles: 'go_mavi', armor: 'ar_pro', pads: 'pa_sert', jersey: 'je_korfez', pants: 'pt_mavi', gloves: 'gl_mavi', shoes: 'sh_dh' };
const TAM_SIYAH = { ...GUC, helmet: 'he_karbon', goggles: 'go_altin', armor: 'ar_zirh', pads: 'pa_sert', jersey: 'je_siyah', pants: 'pt_dh', gloves: 'gl_siyah', shoes: 'sh_dh' };

/** Yükleme resimleri: 20:9. at: 16:9 ve tablette kırpılırken tutulan yer. Oyunun adı sol üstte, ilerleme sol altta durur: sürücü ortanın sağında. */
export const ACILIS = [
  { atla: 'zip4', at: 0.45, kilik: TAM_SIYAH, saat: 17, at: '70% 50%', c: { a: -45, r: 4.2, h: 0, fov: 40, x: 0.66, y: 0.5 } },
  { atla: 'over3', at: 0.5, kilik: TAM_KOR, saat: 17.5, at: '72% 50%', c: { a: 45, r: 4.2, h: -0.3, fov: 40, x: 0.67, y: 0.5 } },
  { atla: 'macka1', at: 0.5, kilik: TAM_DENIZ, saat: 17, at: '70% 50%', c: { a: -45, r: 4.3, h: 0, fov: 40, x: 0.66, y: 0.5 } },
  { atla: 'high5', at: 0.45, kilik: TAM_BEYAZ, saat: 17, at: '70% 50%', c: { a: 40, r: 4.3, h: -0.3, fov: 40, x: 0.66, y: 0.5 } },
];

/** Hatlar kendi kimliğiyle, meydanlar 'm_' önekiyle: 16:9. */
export const FOTO = {
  tepedenLimana: { atla: 'high3', el: { trick: 'nohander' }, at: 0.6, kilik: MAVI, c: { a: 155, r: 6, h: 1.8, fov: 50, y: 0.42 } },
  gecitler: { atla: 'elbow3', at: 0.4, kilik: KOR, c: { a: 145, r: 6, h: 1.6, fov: 50, y: 0.45 } },
  batiHatti: { atla: 'zip4', el: { trick: 'tabletop' }, at: 0.45, kilik: SOKAK, c: { a: 150, r: 6, h: 1.8, fov: 50, y: 0.45 } },
  macka: { atla: 'macka1', el: { trick: 'nohander' }, at: 0.6, kilik: DENIZ, c: { a: -140, r: 6, h: 1.4, fov: 50, y: 0.42 } },
  dag_slalom: { hat: 'dag_slalom', yol: [273, -57], kilik: ORMAN, c: { a: -20, r: 7, h: 0.8, fov: 42 } },
  dag_cam: { hat: 'dag_cam', yol: [-153, -435], kilik: ORMAN, c: { a: 30, r: 6.5, h: 0.6, fov: 44 } },
  dag_sarikiz: { atla: 'dag_kaya', at: 0.45, kilik: KOR, c: { a: 40, r: 6, h: -0.4, fov: 46 } },
  dag_kaz: { atla: 'dag_yol', el: { trick: 'tabletop' }, at: 0.6, kilik: DENIZ, c: { a: 150, r: 6.5, h: 1.6, fov: 48 } },
  simit: { atla: 'c9', at: 0.4, kilik: SOKAK, c: { a: 40, r: 6, h: 0.4, fov: 46 } },
  disli: { atla: 'c7', at: 0.45, kilik: SOKAK, c: { a: 150, r: 5.5, h: 1.4, fov: 50 } },
  m_cinaralti: { atla: 'c7', el: { trick: 'nohander' }, at: 0.45, kilik: SOKAK, c: { a: 30, r: 7, h: 0.6, fov: 46 } },
  m_saatli: { atla: 'clock', el: { trick: 'tabletop' }, at: 0.35, kilik: KOR, c: { a: 40, r: 6.5, h: 0, fov: 48 } },
  m_kordon: { atla: 'iskele', el: { trick: 'tabletop' }, at: 0.4, kilik: MAVI, c: { a: 60, r: 6.5, h: 0.6, fov: 46 } },
  m_bacanak: { atla: 'roof8', el: { trick: 'nohander' }, at: 0.4, kilik: DENIZ, c: { a: 150, r: 6, h: 1.6, fov: 50 } },
  m_dag_ocak: { atla: 'dag_devgap2', el: { trick: 'superman' }, at: 0.7, kilik: KOR, c: { a: 60, r: 7, h: -0.6, fov: 46 } },
  m_dag_pump: { atla: 'dag_drop3', el: { trick: 'nohander' }, at: 0.5, kilik: SOKAK, c: { a: 50, r: 6.5, h: -0.4, fov: 46 } },
  m_dag_kaz: { atla: 'dag_kutuk', at: 0.4, kilik: ORMAN, c: { a: 40, r: 6, h: 0, fov: 46 } },
  mil_liman: { mil: 'mil_liman', yer: [38, 165.3, 1.57, 7], t: 2.2, el: { manual: true, pedal: true }, kilik: SOKAK, c: { a: 30, r: 5.5, h: 0.2, fov: 42 } },
  mil_tepe: { mil: 'mil_tepe', yer: [161, -189, -1.8, 7], t: 2.2, el: { manual: true, pedal: true }, kilik: MAVI, c: { a: 150, r: 5.5, h: 1, fov: 46 } },
};
