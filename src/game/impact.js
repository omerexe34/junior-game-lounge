/**
 * Yere çarpışın ağırlığı: düşüşün enerjisiyle büyür. v: yüzeye dik çarpma hızı (m/s). 0,4 m'den 0,18; 0,8 m'den 0,33; 1,5 m'den 0,55; 3 m'den 1; en çok 1,2.
 * Süspansiyon (wheels.js), kamera, ses (audio/shots.js), toz (fx.js) ve titreşim (ui/haptics.js) aynı ölçeği kullanır: büyük iniş her duyuda birden büyüktür.
 */
export const heft = v => Math.pow(Math.min(1.12, Math.max(0, v || 0) / 8.5), 1.7);
