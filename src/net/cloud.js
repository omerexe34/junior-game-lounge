/**
 * Bulut kaydı: hesabı olan oyuncunun ilerlemesi hesabıyla gelir. Bir telefonda oynanıyorsa oradaki yenidir, sessizce yollanır; öbür telefonda ilerlenmişse o alınır;
 * ikisinde birden ilerlenmişse oyuncuya bir kez sorulur (bus 'net' { what: 'conflict', phone, cloud }: iki yanın parası ve sürüş süresi).
 * rev: sunucudaki kaydın en son görülen sürümü, mark: o sırada telefondakinin özeti. Ayarlar aygıta, kimlik kutusu telefona aittir: ikisi de gitmez.
 */
const EVERY = 240, LATER = 45; // sn: ilerleyen kaydın yollanma arası; olmayan yanıttan sonra yeniden deneme
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return s.length + '.' + (h >>> 0).toString(36); };

export function createCloud({ store, bus, account }) {
  const { data } = store, { api } = account; let busy = false, due = 3, asked = null, fetched = null; // asked: cevabı beklenen çakışma; fetched: alınmış, sakin bir an bekleyen kayıt
  const own = () => { const { settings, net, level, ...save } = data; return save; }, member = () => !!account.me.token && !account.me.guest;
  const fresh = () => !(data.stats.time > 60) && !Object.keys(data.done).length, tell = more => bus.emit('net', { what: 'cloud', ...more });
  const seal = (rev, text) => { Object.assign(data.net, { rev, mark: hash(text) }); store.touch(); };

  async function put(base) {
    let text = JSON.stringify(own()), r = await api('PUT', '/api/save', `{"base":${base},"save":${text}}`, { text: true }); if (r.error === 'big') { const small = JSON.stringify({ ...own(), ghosts: {} }); r = await api('PUT', '/api/save', `{"base":${base},"save":${small}}`, { text: true }); }
    if (r.ok) seal(r.rev, text); else if (r.error === 'conflict') return meet(r.save); return r.ok;
  }
  /** Sunucudaki kaydı alır; oyuncu sürerken eldeki değişmez, sakin bir an (menü) beklenir. */
  async function take() { const r = await api('GET', '/api/save'); if (r.ok) fetched = r; return r.ok; }
  function settle() { const r = fetched; fetched = null; store.adopt(r.save); seal(r.rev, JSON.stringify(own())); store.save(); tell({ taken: true }); }
  /** head: sunucudaki kaydın { rev, money, time } bilgisi ya da null. */
  async function meet(head) {
    const n = data.net, text = JSON.stringify(own()), dirty = n.mark !== hash(text); if (!head) return put(0); if (head.rev === n.rev) return dirty ? put(head.rev) : true; if (!dirty || fresh()) return take();
    if (!asked) { asked = head; bus.emit('net', { what: 'conflict', phone: { money: data.money, time: data.stats.time }, cloud: head }); } return true;
  }
  async function sync() {
    if (busy || asked || !member()) return; busy = true; const r = await api('GET', '/api/me'); let ok = false;
    if (r.ok) { account.card(r); ok = member() && await meet(r.save); } else if (r.error === 'auth') { account.forget(); bus.emit('net', { what: 'me' }); } busy = false; due = ok ? EVERY : LATER; if (ok) tell({});
  }
  bus.on('net', e => { if (e.what === 'sign') { asked = fetched = null; due = 0; } }); bus.on('result', () => { due = Math.min(due, 5); });
  globalThis.document?.addEventListener?.('visibilitychange', () => { if (document.visibilityState === 'hidden' && data.net?.mark && !asked) sync(); });

  return {
    sync, get asked() { return asked; }, get waiting() { return !!fetched; },
    /** Çakışmanın cevabı. 'phone': telefondaki kalır, buluta yazılır; 'cloud': buluttaki alınır. */
    async choose(side) { const head = asked; if (!head) return true; asked = null; busy = true; const ok = side === 'phone' ? await put(head.rev) : await take(); busy = false; if (!ok && !asked) asked = head; return ok; },
    /** Her karede; calm: menüde, oyun duruyor. */
    update(dt, calm) { if (calm && fetched) settle(); if ((due -= dt) <= 0) { due = EVERY; sync(); } },
  };
}
