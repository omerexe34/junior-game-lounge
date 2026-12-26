import { steady60 } from './device.js';
import { measureRefresh } from './refresh.js';
import { canHandOver, createStage, needsHandOver } from './stage.js';
/**
 * Bu telefonun önceki oturumlardan bilinenleri ve oyunun tuvalinin açılışı. Bilinenler kayıttan (store.js) ayrı durur: kayıt başka telefona taşınınca onun temposunu götürmesin.
 * { gpu, hz, surum, level, tempo: pacer.memo, every: son sürüşte bir karenin süresi (ms), try: devir yolunun kaç açılıştır denendiği, flat: devir yolu bu telefonda çalışmıyor }
 */
const KEY = 'jf-telefon', V = 1, G = globalThis;
const storage = () => { try { return G.localStorage || null; } catch { return null; } };
export function readPhone(store = storage()) { try { const m = JSON.parse(store.getItem(KEY)); return m?.v === V ? m : {}; } catch { return {}; } }
/** Yazabildiyse true: depo kapalıysa (gizli sekme) yazılana güvenip sayfa yenilenmemeli. */
export function writePhone(m, store = storage()) { try { store.setItem(KEY, JSON.stringify({ ...m, v: V })); return store.getItem(KEY) !== null; } catch { return false; } }

/** Kenar yumuşatması pahalı olan kartlar: Adreno 4xx ve 5xx onu bellekten geçirerek çözer. Orada yumuşatma yerine biraz daha netlik verilir. */
export const smoothEdges = card => !/adreno[^\d]*[45]\d\d/i.test(card);

/**
 * Tuvali açar. query: ?q= araçların ve resimlerin sayfasıdır (ölçü yok, netlik sabit; &tempo=1 ile gerçek tempo). ?resim=1|0 devir yolunu zorlar.
 * Döner: { stage, tools, hz, memo, ... }.
 */
export async function openPhone({ canvas, quality, query, touch, version = '', store = storage(), measure = measureRefresh }) {
  const tools = query.has('q') && !query.has('tempo'), known = readPhone(store), card = quality.gpu || known.gpu || '', force = query.get('resim'), same = known.surum === version && known.level === quality.level;
  const hz = tools ? 60 : known.hz || await measure({ count: 7, limit: 260 }), want = force ? force === '1' : !tools && !known.flat && (known.try || 0) < 2 && needsHandOver({ touch, sure: steady60(card), hz, every: known.every, cpu: same ? Object.values(known.tempo?.cpu || {}).reduce((a, b) => a + b, 0) : 0 });
  const stage = createStage({ canvas, handOver: want && canHandOver(), antialias: touch ? smoothEdges(card) : quality.level !== 'low' });
  const save = more => writePhone(Object.assign(known, more), store); if (stage.late && !tools) save({ try: (known.try || 0) + 1 }); // açılış yarıda kalırsa bir dahaki sefer bilinir
  return {
    stage, tools, hz, /** Sürüm ya da kademe değiştiyse ölçülen kat sayı eskimiştir. */ memo: same ? known.tempo || null : null,
    /** Başlık ekranı göründü: bu yol çalışıyor. */ opened() { if (stage.late && !tools) save({ try: 0 }); },
    /** Devredilen resim boş çıktı: bir daha denenmez. Yazılabildiyse sayfa doğrudan yolla baştan açılmalıdır (true). */ flat() { return save({ flat: true, try: 0 }) && !!readPhone(store).flat; },
    /** Oturumda öğrenilenler. */ save(pacer, gpu) { if (!tools) save({ gpu, surum: version, level: quality.level, hz: pacer.state.hz, every: Math.round(pacer.every * 10) / 10, tempo: pacer.memo }); },
  };
}
