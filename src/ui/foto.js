import { pictureUrl } from '../core/crate.js';
import { h } from './dom.js';
import tepedenLimana from '../../assets/foto/tepedenLimana.webp';
import gecitler from '../../assets/foto/gecitler.webp';
import batiHatti from '../../assets/foto/batiHatti.webp';
import dag_slalom from '../../assets/foto/dag_slalom.webp';
import dag_cam from '../../assets/foto/dag_cam.webp';
import dag_sarikiz from '../../assets/foto/dag_sarikiz.webp';
import dag_kaz from '../../assets/foto/dag_kaz.webp';
import m_cinaralti from '../../assets/foto/m_cinaralti.webp';
import m_saatli from '../../assets/foto/m_saatli.webp';
import m_kordon from '../../assets/foto/m_kordon.webp';
import m_bacanak from '../../assets/foto/m_bacanak.webp';
import m_dag_ocak from '../../assets/foto/m_dag_ocak.webp';
import m_dag_pump from '../../assets/foto/m_dag_pump.webp';
import m_dag_kaz from '../../assets/foto/m_dag_kaz.webp';
import mil_liman from '../../assets/foto/mil_liman.webp';
import mil_tepe from '../../assets/foto/mil_tepe.webp';
import macka from '../../assets/foto/macka.webp';
import disli from '../../assets/foto/disli.webp';

/** Oyunun içinde çekilmiş fotoğraflar (dev/ui-foto.mjs): hatlar kendi kimliğiyle, meydanlar 'm_' önekiyle. */
const RAW = { tepedenLimana, gecitler, batiHatti, dag_slalom, dag_cam, dag_sarikiz, dag_kaz, macka, m_cinaralti, m_saatli, m_kordon, m_bacanak, m_dag_ocak, m_dag_pump, m_dag_kaz, mil_liman, mil_tepe, disli }, url = {};
export const hasPhoto = id => !!RAW[id];
const src = id => (url[id] ||= pictureUrl(RAW[id]));
export const photo = id => h('img.foto', { src: RAW[id] ? src(id) : null, alt: '', draggable: 'false', style: id === 'disli' ? 'object-position:22% 50%' : null }); // dişli karenin solunda: dar kutuda kesilmesin
/** Var olan resmin fotoğrafını değiştirir. */
export function setPhoto(img, id) { if (img._id !== id) { img._id = id; if (RAW[id]) img.src = src(id); } }
