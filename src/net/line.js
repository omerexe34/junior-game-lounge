import { createClock } from './clock.js';
import { PONG, PROTOCOL } from './codec.js';

/** Yeniden deneme aralıkları (ms). Rastgele pay: sunucu dönünce bütün telefonlar aynı anda kapıya dayanmasın. */
const WAIT = [400, 1000, 2000, 4000, 8000, 15000], SPREAD = 0.3;
const CONNECT = 8000, SILENT = 7000, PROBE = 2500, PING = 5000, BEAT = 500; // ms: kurulmayan ya da tanıtılamayan bağlantı bırakılır; bu kadar susan hat kopmuş sayılır; bu kadar susunca saat sorusuyla yoklanır
const WEAK = 1200, SOUND = 5000; // ms: saat sorusu bu kadar yanıtsız kalan hat tıkalıdır; bu kadar ayakta kalan bağlantı sağlamdır, deneme sayısı sıfırlanır
/** Bu nedenlerle kapanan hat kendiliğinden yeniden kurulmaz: sonuç aynı olurdu ya da iki telefon birbirini atardı. */
const FINAL = new Set(['elsewhere', 'version', 'banned', 'auth', 'bad', 'idle', 'account', 'logout', 'deleted', 'flood', 'day']);

/**
 * Sunucuyla tek WebSocket hattı: kurar, tanıtır, saati ölçer, kopunca aralığı açarak yeniden dener.
 *   url() -> o anki adres (sunucu değişebilir)
 *   hello(back) -> tanıtma iletisinin alanları { map, token, wear }; back: bu hat daha önce kurulmuştu, odadaki yerine dönülür
 *   on: { message(m), states(bayt), state(durum, neden) }
 * Durumlar: 'off' kapalı · 'join' ilk kez bağlanıyor · 'on' açık ve tanıtılmış · 'wait' koptu, yeniden denenecek.
 */
export function createLine({ url, hello, on, clock = createClock(), socket = u => new WebSocket(u), random = Math.random }) {
  let ws = null, state = 'off', met = false, tries = 0, timer = 0, beat = 0, heard = 0, asked = 0, owed = 0, pings = 0, born = 0, why = ''; // owed: yanıtı beklenen ilk saat sorusunun anı
  const now = () => performance.now(), set = (s, reason = '') => { if (s === state && !reason) return; state = s; why = reason; on.state?.(s, reason); };

  function open() {
    clearTimeout(timer); timer = 0; clock.reset(); pings = owed = 0; heard = born = now(); let mine; try { mine = ws = socket(url()); } catch { ws = null; return again(); } mine.binaryType = 'arraybuffer';
    mine.onopen = () => { if (ws !== mine) return; heard = now(); mine.send(JSON.stringify({ t: 'hello', v: PROTOCOL, back: met, ...hello(met) })); probe(); };
    mine.onmessage = e => { if (ws !== mine) return; heard = now(); try { read(e.data); } catch (x) { console.warn('hat', x); if (ws === mine) lost('server'); } }; // sunucunun yerine başka bir şey yanıt veriyor olabilir: oyun düşmez, hat yeniden kurulur
    mine.onclose = () => { if (ws === mine) lost(why); }; mine.onerror = () => {}; // nedeni söylenmez; ardından close gelir
  }
  function read(data) {
    if (typeof data !== 'string') { const b = new Uint8Array(data); if (b[0] !== PONG) on.states?.(b); else if (clock.pong(b)) owed = 0; return; }
    let m; try { m = JSON.parse(data); } catch { return; } if (!m || typeof m.t !== 'string') return;
    if (m.t === 'bye') { why = String(m.why || ''); on.message?.(m); return lost(why); } if (m.t === 'hello') { met = true; set('on'); } on.message?.(m);
  }
  /** Bağlandıktan sonraki ilk saniyede dört, sonra beş saniyede bir ölçüm; hat susunca hemen bir tane: yanıt gelmezse kopmuştur. */
  function probe() { if (ws?.readyState !== 1) return; pings++; asked = now(); owed ||= asked; ws.send(clock.ping()); if (pings < 4) setTimeout(probe, 100); }
  function drop() { const w = ws; ws = null; if (w) { w.onopen = w.onmessage = w.onclose = w.onerror = null; try { w.close(); } catch { /* kurulmadan kapanan soket */ } } }
  function lost(reason) { drop(); if (state === 'off') return; if (FINAL.has(reason)) { met = false; clearInterval(beat); beat = 0; return set('off', reason); } again(reason === 'restart' ? 2500 : 0, reason); }
  function again(least = 0, reason = '') { state = met ? 'wait' : 'join'; why = reason; on.state?.(state, reason); if (state === 'off') return; /* her denemede haber verilir: kaçıncı olduğuna bakan vazgeçer ya da başka sunucu arar */ const w = Math.max(least, WAIT[Math.min(tries++, WAIT.length - 1)]); clearTimeout(timer); timer = setTimeout(open, w * (1 + (random() - 0.5) * SPREAD)); }
  function check() {
    if (!ws) return; const t = now(); if (state !== 'on' && t - born > CONNECT || t - heard > SILENT) return lost(''); if (state === 'on' && t - born > SOUND) tries = 0;
    if (ws.readyState === 1 && t - asked > (t - heard > PROBE ? PROBE / 2 : PING)) probe();
  }
  const weak = () => owed > 0 && now() - owed > WEAK;

  return {
    clock, get state() { return state; }, /** Kaçıncı denemedir kurulamıyor. */ get tries() { return tries; }, /** Bağlı görünüyor ama veri akmıyor. */ get weak() { return state === 'on' && weak(); },
    start() { if (state !== 'off') return; tries = 0; met = false; why = ''; set('join'); beat = setInterval(check, BEAT); open(); },
    stop() { clearTimeout(timer); clearInterval(beat); timer = beat = 0; met = false; drop(); set('off'); },
    /** Saati hemen yeniden ölçer: arka arkaya üç soru. */
    sync() { clock.sharpen(3); if (pings >= 4) { pings = 1; probe(); } },
    /** Ağ geri geldi ya da oyun öne döndü: aralığı beklemeden dener; açık görünen ama ölmüş olabilecek hattı yoklar. */
    poke() { if (state === 'off') return; if (!ws) { tries = 0; open(); } else if (ws.readyState === 1) { heard = Math.max(heard, now() - SILENT + 1500); probe(); } },
    send(m) { if (state !== 'on' || ws?.readyState !== 1) return false; ws.send(JSON.stringify(m)); return true; },
    /** Durum iletisi. Hat tıkalıysa atlanır: geç varan durum kimseye yaramaz, yalnız asıl iletileri geciktirir. */
    bytes(b) { if (state !== 'on' || ws?.readyState !== 1 || ws.bufferedAmount > 1000 || weak()) return false; ws.send(b); return true; },
    /** Konuşma. Bekleyen varsa atlanır: yer önce durumlarındır. */
    voice(b) { if (state !== 'on' || ws?.readyState !== 1 || ws.bufferedAmount > 500 || weak()) return false; ws.send(b); return true; },
  };
}
