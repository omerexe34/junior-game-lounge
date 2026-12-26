import { openWorker } from '../core/worker.js';
import code from './crew-worker.js?isci';
import { keep } from './pismis.js';
/** Dünyayı kuran iki işçi (core/worker.js): boyacı dokuları üretir ve eşyaları sürüye dizer, dokumacı araziyi ve yapıları örer. İkisi de açılışın başında açılır, dünya hazır olunca kapanır. */
let crew = null;
export function openCrew() { crew ||= { boyaci: openWorker(code), dokumaci: openWorker(code) }; }
export function closeCrew() { if (!crew) return; crew.boyaci.close(); crew.dokumaci.close(); crew = null; }
/** İşçiler açık mı? Kapalıysa iş beklenmeden, çağıranın içinde yapılır. */
export const hired = () => !!crew;
/** İşi işçiye verir; işçi yoksa ya da susarsa iş burada, work(job) ile yapılır. label: sonucun pişmiş dünyadaki (pismis.js) adı. */
export async function ask(who, name, job, work, { move, label = name } = {}) { return keep(label, (crew ? await crew[who].run(name, job, move) : null) || work(job)); }
