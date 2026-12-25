import { advance, finish, WAIT } from '../core/slice.js';
import { createShowroom } from './showroom.js';

const STAY = 60, PART = 2, STEPS = 320; // sn: çıkınca bu kadar bekler, hemen dönen yeniden beklemez. ms: bırakırken kareden alınan süre. ilk kuruluşun yaklaşık adım sayısı

/** Üreteç: sahnede kullanılan geometri, malzeme, doku, iskelet ve ışıkları toplar. Çizim hedefinin dokusu yerine hedefin kendisi alınır: dokuyu atmak onu bırakmaz. */
function* gather(scene, to) {
  const list = [], tex = t => { if (Array.isArray(t)) t.forEach(tex); else if (t?.isTexture) to.add(t.renderTarget || t); }; scene.traverse(o => { list.push(o); }); tex(scene.environment); tex(scene.background);
  const mat = m => { if (!m || to.has(m)) return; to.add(m); for (const k in m) tex(m[k]); for (const U of [m.uniforms, m.uniforms2]) for (const k in U) tex(U[k].value); };
  for (const o of list) { if (o.geometry) to.add(o.geometry); [o.material].flat().forEach(mat); mat(o.customDepthMaterial); if (o.skeleton) to.add(o.skeleton); if (o.isLight) to.add(o); yield; }
}
/** Üreteç: sahnenin ekran kartındaki her şeyini bırakır. keep sahnesinin de kullandığı (sürücünün teni gibi) olduğu gibi kalır. */
export function* clear(scene, keep) {
  const shared = new Set(), own = new Set(); yield* gather(keep, shared); yield* gather(scene, own);
  for (const x of own) if (!shared.has(x)) { x.dispose(); if (x.image?.getContext) x.image.width = x.image.height = 0; yield; }
}

/**
 * Dükkânla garajın arkasındaki oda (showroom.js) ne zaman var, ne zaman yok. Kurulu hâli 45 MB doku ve bir o kadar tuval tutar, çoğu oturumda hiç açılmaz:
 * ilk girişte, dükkânın kendi ekranının arkasında karelere yayılarak kurulur, ne kadarının bittiği orada yazar. Başlıkta ve sürüşte hiçbir parçası
 * hazırlanmaz. Çıkıldıktan STAY saniye sonra yine parça parça bırakılır; programları kalır (core/prewarm.js keepPrograms), ikinci kuruluş derleme beklemez.
 * scene: oyunun sahnesi. progress(0..1). make: testler sahte oda verir.
 */
export function createRoom({ renderer, quality, scene, progress = () => {}, make = createShowroom }) {
  let show = null, job = null, going = null, ready = false, hurry = false, away = 0, n = 0, size = STEPS, W = 1, H = 1; // hurry: ekran kartı beklenmez
  function* counted(it) { for (const w of it) { if (w !== WAIT) n++; yield w; } }
  return {
    /** Kurulmakta olan ya da hazır oda; yoksa null. */ get show() { return show; }, get ready() { return ready; },
    resize(w, h) { W = w; H = h; show?.resize(w, h); },
    /** Dükkân açıkken her karede: en çok ms kadar kurar, hazır olunca true. ms verilmezse tek seferde bitirir (araçlar). */
    work(loadout, ms) {
      away = 0; if (going) { finish(going); going = null; } if (ready) return true; hurry = ms === undefined;
      if (!show) { show = make({ renderer, quality }); show.resize(W, H); show.setLoadout(loadout); job = counted(show.boot(() => hurry)); n = 0; progress(0); if (!hurry) return false; } // önce ekran görünsün, kurulum bir kare sonra başlasın
      if (hurry) finish(job); else if (!advance(job, ms)) { progress(Math.min(0.97, n / size)); return false; }
      job = null; ready = true; size = Math.max(1, n); progress(1); return true;
    },
    /** Dükkân kapalıyken her karede. */
    rest(dt) {
      if (going) { if (advance(going, PART)) going = null; return; }
      if (show && (away += dt) > STAY) { going = clear(show.scene, scene); show = job = null; ready = false; }
    },
  };
}
