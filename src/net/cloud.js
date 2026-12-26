/**
 * Bulut kaydı: hesabı olan oyuncunun ilerlemesi hesabıyla gelir. Bir telefonda oynanıyorsa oradaki yenidir, sessizce yollanır; öbür telefonda ilerlenmişse o alınır;
 * ikisinde birden ilerlenmişse oyuncuya bir kez sorulur (bus 'net' { what: 'conflict', phone, cloud }: iki yanın parası ve sürüş süresi).
 * rev: sunucudaki kaydın en son görülen sürümü, mark: o sırada telefondakinin özeti, then: o andaki para, deneyim, eşya sayısı ve süre. Ayarlar aygıta, kimlik kutusu telefona aittir: ikisi de gitmez.
 */
const EVERY = 240, LATER = 45, SMALL = 60; // sn: ilerleyen kaydın yollanma arası; olmayan yanıttan sonra yeniden deneme; kazançsız bu kadar sürüş ilerleme sayılmaz, uğruna soru sorulmaz
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return s.length + '.' + (h >>> 0).toString(36); };

export function createCloud({ store, bus, account }) {
  const { data } = store, { api } = account; let busy = false, due = 3, first = true, asked = null, fetched = null, sure = false; // asked: cevabı beklenen çakışma; fetched: alınmış, sakin bir an bekleyen kayıt; sure: oyuncu onu kendisi seçti
  const own = () => { const { settings, net, level, ...save } = data; return save; }, member = () => !!account.me.token && !account.me.guest, tell = more => bus.emit('net', { what: 'cloud', ...more });
  const sum = () => [data.money, data.xp, data.owned.length, Math.round(data.stats.time)], fresh = () => !(data.stats.time > SMALL) && !Object.keys(data.done).length;
  /** then'den bu yana kaybolsa oyuncunun arayacağı bir şey oldu mu. */
  const grown = (then, now = sum()) => !Array.isArray(then) || then.some((v, i) => (i < 3 ? v !== now[i] : now[i] - v > SMALL));
  const seal = (rev, text, then) => { Object.assign(data.net, { rev, mark: hash(text), then }); store.touch(); };

  const send = (base, save) => api('PUT', '/api/save', `{"base":${base},"save":${save}}`, { text: true });
  async function put(base) {
    const text = JSON.stringify(own()), then = sum(), { id } = account.me; let r = await send(base, text); if (r.error === 'big') r = await send(base, JSON.stringify({ ...own(), ghosts: {} })); if (account.me.id !== id) return false; // yoldayken başka hesaba girildi
    if (r.ok) seal(r.rev, text, then); else if (r.error === 'conflict') return meet(r.save || null); else expired(r); return r.ok;
  }
  const expired = r => { if (r.error === 'auth') account.expire(); };
  /** Sunucudaki kaydı alır; oyuncu sürerken eldeki değişmez, sakin bir an (menü) beklenir. */
  async function take(chosen = false) { const { id } = account.me, r = await api('GET', '/api/save'); if (account.me.id !== id) return false; if (r.ok) { fetched = r; sure = chosen; } else expired(r); return r.ok; }
  function settle() {
    const r = fetched; fetched = null; if (!sure && !fresh() && grown(data.net.then)) return ask(r); // beklerken ilerledi
    store.adopt(r.save); seal(r.rev, JSON.stringify(own()), sum()); store.save(); tell({ taken: true });
  }
  function ask(head) { if (asked) return; asked = { rev: head.rev, money: head.money, time: head.time }; bus.emit('net', { what: 'conflict', phone: { money: data.money, time: Math.round(data.stats.time) }, cloud: asked }); }
  /** head: sunucudaki kaydın { rev, money, time } bilgisi ya da null. */
  async function meet(head) { const n = data.net; if (!head) return put(0); if (head.rev === n.rev) return n.mark === hash(JSON.stringify(own())) || put(head.rev); if (fresh() || !grown(n.then)) return take(); ask(head); return true; }

  async function sync() {
    if (busy || asked || fetched || !member()) return; busy = true; const id = account.me.id; let ok = false; try {
      if (!first && data.net.rev && data.net.mark !== hash(JSON.stringify(own()))) ok = await put(data.net.rev); // ilerleyen telefon sormadan yazar; başkası yazmışsa yanıtı çakışmadır
      else { const r = await api('GET', '/api/me'); if (account.me.id !== id) return; if (r.ok) { account.card(r); first = false; ok = member() && await meet(r.save); } else expired(r); }
    } finally { busy = false; due = ok ? EVERY : LATER; } if (ok) tell({});
  }
  bus.on('net', e => { if (e.what === 'sign') { asked = fetched = null; first = true; due = 0; } }); bus.on('result', () => { due = Math.min(due, 5); });
  globalThis.document?.addEventListener?.('visibilitychange', () => { if (document.visibilityState === 'hidden' && data.net?.mark) sync(); });

  return {
    sync, get asked() { return asked; }, get waiting() { return !!fetched; },
    /** Çakışmanın cevabı. 'phone': telefondaki kalır, buluta yazılır; 'cloud': buluttaki alınır. Dönen: oldu mu; olmadıysa soru durur. */
    async choose(side) { const head = asked; if (!head || busy) return !head; asked = null; busy = true; const ok = side === 'phone' ? await put(head.rev) : await take(true); busy = false; if (!ok && !asked && member()) asked = head; return ok; },
    /** Her karede; calm: menüde, oyun duruyor. Kaydı yazıya çevirmek birkaç ms sürer: sürüşte ancak menüye hiç uğranmadıysa yapılır. */
    update(dt, calm) { if (calm && fetched) settle(); if ((due -= dt) <= (calm ? 0 : -EVERY)) { due = EVERY; sync(); } },
  };
}
