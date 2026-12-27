import { PACKS, ROOMS, STARTER } from '../data/market.js';

export const PRODUCTS = [...PACKS, STARTER, ...ROOMS].map(p => p.id);
const isRoom = id => ROOMS.some(p => p.id === id);
/** App Store'un makbuzuysa (imzalı yazı: başlık.içerik.imza) alışverişin numarası, değilse ''. */
export function dealOf(token) {
  const p = String(token).split('.'); if (p.length !== 3) return ''; try { const d = JSON.parse(atob(p[1].replace(/-/g, '+').replace(/_/g, '/'))).transactionId; return typeof d === 'string' ? d : ''; } catch { return ''; }
}
/**
 * Mağazanın makbuzundan oyunun fişi: SHA-256, base64url. Sunucu da aynısını hesaplar (server/src/purchases.js), aynı alım iki yoldan gelse de bir kez işlenir.
 * Google'da makbuzun kendisinden, Apple'da alışverişin numarasından: Apple aynı alışverişi her seferinde yeniden imzalar, yazısı değişir.
 */
export async function receiptOf(token) {
  const deal = dealOf(token), b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(deal ? 'apple:' + deal : token))); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Kasa: mağazada ödeneni oyunda verir. Ne iki kez verir ne kaybeder; sıra hep aynıdır:
 *   ödendi → sunucu doğrular ve hesaba yazar → Coin verilir ve kaydedilir (store.grant) → mağazaya "verildi" denir (native.shop.done).
 * Arada uygulama ölürse satın alma mağazada bekler, sonraki açılışta restore() onu bulup kaldığı yerden sürer; Coin verilmişse fişi kayıttadır, yalnız mağazaya söylenir.
 * Sunucuya ulaşılamazsa ödeyen beklemez: Coin hemen verilir, makbuz data.net.owed'da durur ve sonra yollanır (kaydı silmek onu silmez). Sunucu "geçersiz" derse bir şey verilmez, mağazaya da söylenmez; Google üç gün içinde parayı geri verir. Apple geri vermez ve alışverişi her açılışta yine gösterir: geri çevrilen fiş data.net.denied'da durur, oyuncunun kimliği değişmedikçe yeniden sorulmaz.
 * Oda geçişini (ROOMS) sunucu verir: o yazmadan mağazaya "verildi" denmez, borç defterine de girmez. Alım mağazada bekler, sunucu bulununca ve her açılışta yeniden sorulur; üç gün sorulamazsa Google parayı geri verir. Sunucuya ulaşılamıyorsa ya da o mağazayı doğrulayamıyorsa ödeme penceresi hiç açılmaz; hangi mağazaya sattığı daha sayfa açılırken bilinir (server.js sells).
 * Hesapta duran alımlar (pull) yeni telefona ve sıfırlanan kayda geri gelir. net(): birlikte sürüş katmanı ya da null. Olay: 'shop' { coins } arkadan gelen Coin, { pass } arkadan gelen oda geçişi, { } fiyatlar geldi. brand: telefonun mağazası, 'google' ya da 'apple'.
 */
export function createTill({ native, store, bus, net = () => null, digest = receiptOf, brand = /Android/.test(globalThis.navigator?.userAgent || '') ? 'google' : 'apple' }) {
  const { shop } = native || {}, { data } = store, running = new Map(), mine = new Set() /* düğmeyle alınanlar: yanıtı oyuncuya düğme söyler */, account = () => { const n = net(); return n?.address ? n.account : null; }, box = () => (data.net ||= {});
  const owed = () => (Array.isArray(data.net?.owed) ? data.net.owed : []), seen = receipt => data.market.seen.includes(receipt);

  /** 'ok' sunucu yazdı · 'later' şimdi sorulamadı · 'odd' bu makbuzu hiç yazmayacak ama sahte de demedi (deneme alışverişi, anlamadığı istek): Coin verilir, yeniden yollanmaz · 'wait' para daha ödenmedi · 'no' geçersiz ya da başka hesabın */
  async function check(id, token) {
    const a = account(); if (!a || a.me.out) return 'later'; if (!a.me.token && !(await a.guest()).ok) return 'later';
    const r = await a.purchase(id, token, dealOf(token) ? 'apple' : ''); if (r.ok) return 'ok'; if (r.error === 'auth') a.expire(); return r.error === 'pending' ? 'wait' : r.error === 'used' || r.error === 'unpaid' ? 'no' : ['test', 'bad', 'big'].includes(r.error) ? 'odd' : 'later';
  }
  const finish = p => shop.done(p.token, p.id === STARTER.id);
  async function work(p) {
    if (!p.paid) return { wait: true }; const receipt = await digest(p.token); if (seen(receipt)) { if (!p.done) finish(p); return {}; }
    const who = () => account()?.me.id || '', apple = !!dealOf(p.token); if (apple && who() && data.net.denied?.[receipt] === who()) return { no: true }; const how = await check(p.id, p.token); if (how === 'wait') return { wait: true };
    if (isRoom(p.id) && (how === 'later' || how === 'odd')) return { later: true }; // eski sunucu bu ürünü tanımaz, deneme alışverişini yazmaz: geçiş yoktur, alım mağazada bekler
    if (how === 'no') { if (apple) { box().denied = Object.fromEntries([...Object.entries(data.net.denied || {}).filter(([r]) => r !== receipt), [receipt, who()]].slice(-50)); store.save(); } return { no: true }; }
    const n = seen(receipt) ? 0 : store.grant(p.id, receipt); if (!seen(receipt)) return { no: true }; // bu sürümün tanımadığı ürün
    if (how === 'later') box().owed = [...owed().filter(o => o.token !== p.token), { id: p.id, token: p.token }]; if (!store.save()) return isRoom(p.id) ? { pass: account()?.pass } : { coins: n }; // telefon yazamadı: mağazaya söylenmez, satın alma sonra yeniden gelir
    if (!p.done) finish(p); return isRoom(p.id) ? { pass: account()?.pass } : { coins: n };
  }
  /** Aynı satın alma hem pencereden hem mağazanın listesinden gelir: tek iştir. */
  function settle(p) { let w = running.get(p.token); if (!w) running.set(p.token, w = work(p).finally(() => running.delete(p.token))); return w; }
  const tell = coins => { if (coins) bus.emit('shop', { coins }); };

  /** Mağazanın bekleyen satın almaları. */
  async function restore() { for (const p of shop?.owned() || []) if (!running.has(p.token)) { const { coins, pass } = await settle(p); if (!mine.has(p.token)) { tell(coins); if (pass) bus.emit('shop', { pass }); } } }
  /** Sunucuya daha söylenmemiş makbuzlar gider, hesapta olup bu kayda girmemiş alımlar gelir. Oyuncunun kimliği yoksa istek çıkmaz. */
  let pulling = null; const pull = () => (pulling ||= sync().finally(() => { pulling = null; }));
  async function sync() {
    if (!shop || !account()) return;
    for (const o of owed()) { const how = await check(o.id, o.token); if (how === 'later') return; if (how !== 'wait') { box().owed = owed().filter(q => q.token !== o.token); if (!data.net.owed.length) delete data.net.owed; store.save(); } }
    if (!account().me.token) return; const r = await account().purchases(); if (!r.ok || !Array.isArray(r.list)) return; let n = 0; for (const q of r.list) n += store.grant(q.id, q.receipt); tell(n);
  }
  const again = () => { restore(); pull(); };
  if (shop) { shop.on(() => { bus.emit('shop', {}); restore(); }); bus.on('net', e => { if (e.what === 'sign') pull(); if ((e.what === 'sign' || e.what === 'server') && shop.owned().some(p => isRoom(p.id))) restore(); }); /* sunucuyu bekleyen geçiş, sunucu bulununca */ bus.on('reset', again); }

  /** Geçiş satılabilir mi: '' evet, yoksa neden (words.js): sunucu yok, susuyor ya da bu mağazanın makbuzunu doğrulayamıyor. */
  async function closed() {
    const a = account(); if (!a) return 'closed'; if (a.me.out) return 'auth'; if (!a.me.token) { const r = await a.guest(); if (!r.ok) return r.error; } const r = await a.purchases(); if (!r.ok) return r.error; return r.pass && r.sells?.includes(brand) ? '' : 'shop';
  }
  return {
    open: !!shop, brand, get prices() { return shop ? native.prices() : {}; }, pull,
    /** Açılışta (ağ katmanı hazırken) ve uygulama öne gelince: mağazaya sorar, yanıtı restore'u çağırır. */
    start() { shop?.refresh(PRODUCTS); pull(); }, resume() { shop?.refresh(PRODUCTS); },
    /** Oyuncu düğmeye bastı. → { coins } verildi · { pass } oda geçişi işliyor (account.pass) · { later } ödendi, sunucu bulununca geçiş gelecek · { closed: neden } geçiş şimdi satılamıyor, ödeme penceresi açılmadı · { wait } ödeme sonra yapılacak · { no } geçersiz · {} vazgeçti; mağaza açılamadıysa atar. */
    async buy(id) { if (shop && isRoom(id)) { const why = await closed(); if (why) return { closed: why }; } const p = await native.buy(id, net()?.account?.me.id || ''); if (p?.receipt) mine.add(p.receipt); return p?.receipt ? settle({ id, token: p.receipt, paid: true }) : p?.wait ? { wait: true } : {}; },
  };
}
