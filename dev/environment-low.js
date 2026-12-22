// Düşük (0-3) ve orta (4-7) kalite karşılaştırması
import run from './environment-view.js';
const MAP = [5, 0, 1, 9];
export default o => { window.__level = o.view < 4 ? 'low' : 'mid'; return run({ ...o, view: MAP[o.view % 4] }); };
