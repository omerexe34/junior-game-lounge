import { openWorker } from '../core/worker.js';
import code from './crew-worker.js?isci';
/** Dünyayı kuran iki işçi (core/worker.js): boyacı dokuları üretir ve eşyaları sürüye dizer, dokumacı araziyi ve yapıları örer. İkisi de açılışın başında açılır, dünya hazır olunca kapanır. */
let crew = null;
export function openCrew() { crew ||= { boyaci: openWorker(code), dokumaci: openWorker(code) }; }
export function closeCrew() { if (!crew) return; crew.boyaci.close(); crew.dokumaci.close(); crew = null; }
/** İşçiler açık mı? Kapalıysa iş beklenmeden, çağıranın içinde yapılır. */
export const hired = () => !!crew;
/** İşi işçiye verir. İşçi yoksa null gelir, işi çağıran yapar. */
export const ask = async (who, name, job, move) => crew ? crew[who].run(name, job, move) : null;
