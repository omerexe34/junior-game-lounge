import { Quaternion } from 'three';
import { clamp, lerp, sat, wrap } from '../core/math.js';

/**
 * Bitişle sonuç kartının arası. Koşu bitince (missions.due) bisiklet kendiliğinden durur, kart birazdan açılır (ready).
 * Denizde biten hatta (yarışın `sea` alanı, world/town-data.js FINALE) son metrelerden başlayarak:
 *   'run'  rampaya geliş: yardım hızı tutar, bisikleti rampanın ortasına alır      'air'  bitişi geçti, uçuyor: ağır çekim ve yan plan
 *   'sea'  suda: yardım da fizik de çalışmaz (yoksa kıyıya ışınlanırdı), sürücü dalıp yüzeye çıkar; kart kapanana dek orada kalır
 * Bitişten sonra denize giden her yol 'sea' olur: rampayı ıskalayan da "denize uçtun" yazısını görmez. Olaylar: 'leap' { sea } uçuş başladı, 'dive' { pos } suya girdi, 'plume' { pos } ardından su yükseldi.
 * main ve tests/feel-bots.mjs her karede aynı sırayla çağırır: update(gerçek dt); step(dt) false dönerse yardım ve fizik adımı yok, yoksa assist.filter'dan sonra steer(çıktı, girdi).
 */
const RUN = 20, WIDE = 12, SPEED = 9, HEAD = 4, FAR = 6, TURN = 6; // m, m, m/s, m: yardımın başladığı uzaklık, yana payı, rampada tutulan en az hız, bakılan nokta; bundan uzaktan dönen (m) dönüşü bu hızla alır (m/s)
const SLOW = 0.4, HELD = 1.1, BACK = 0.3; // ağır çekim oranı, süresi ve hıza dönüşü (gerçek sn)
const PLUME = 0.13; // sn: bisiklet battıktan sonra yükselen ikinci sıçrama
const WAIT = { stop: 0.85, sea: 1, most: 2.4 }, WET = -0.35, REST = -0.95; // kart bu kadar sonra açılır (sn); REST: yüzen sürücünün teker kotu, bel suyun üstünde

export function createFinale({ player: P, bus, missions, store }) {
  const level = new Quaternion(); let phase = '', sea = null, t = 0, vy = 0, result = null; const clear = () => { phase = ''; result = null; t = 0; }; bus.on('respawn', clear);
  /** Dudağa göre yer: along ileri (+ geçti), side yana. */
  const along = () => (P.pos.x - sea.x) * Math.sin(sea.yaw) + (P.pos.z - sea.z) * Math.cos(sea.yaw), side = () => (P.pos.x - sea.x) * Math.cos(sea.yaw) - (P.pos.z - sea.z) * Math.sin(sea.yaw);
  /** Son düzlük: sıradaki kapı bitiş, sürücü rampanın önünde ve ona dönük. */
  function near() {
    const a = missions.active, s = a?.run?.item.src.sea, R = s && a.phase === 'run' ? missions.route() : null; if (!R || R.i < R.points.length - 2 || P.mode !== 'ride') return false;
    sea = s; const d = along(); return d > -RUN && d < 0.2 && Math.abs(side()) < WIDE && Math.abs(P.pos.y - s.y) < 1.6 && Math.cos(P.yaw - s.yaw) > 0.3;
  }
  function finished(r) {
    result = r; t = 0; sea = missions.list.find(i => i.id === r.id)?.src.sea || null; phase = sea && !r.fail && P.mode === 'ride' && Math.abs(side()) < sea.w && Math.abs(along()) < 3 ? 'air' : 'stop'; if (phase === 'air') bus.emit('leap', { sea });
  }
  /** Suya giriş iniş sayılır: havada yapılan hareketler ve uçuşun kendisi puan getirir (tricks.js). */
  function dive() {
    phase = 'sea'; t = 0; vy = Math.max(-9, P.vel.y); const from = P.from.clone(), pos = P.pos.clone();
    P.landInfo = { pos, from, fromYaw: P.fromYaw, airTime: P.airTime, dist: Math.hypot(pos.x - from.x, pos.z - from.z), drop: Math.max(0, from.y - pos.y), impact: 0, limit: 1, spin: P.spin, flip: P.flip, fakie: false, trick: null, quality: 'clean' };
    P.airborne = false; P.speed = 0; P.landing = P.trick = null; bus.emit('dive', { pos });
  }
  return {
    get phase() { return phase; }, get sea() { return sea; },
    get slow() { return phase === 'air' && P.airborne ? lerp(SLOW, 1, Math.max(1 - t / 0.1, sat((t - HELD) / BACK))) : 1; },
    /** Kart açılabilir mi: bisiklet durdu ya da sürücü sudan başını çıkardı. */
    get ready() { return !!missions.due && (phase === 'sea' ? t > WAIT.sea : phase === 'stop' && t > WAIT.stop && (P.grounded && P.mode !== 'crash' || t > WAIT.most)); },
    /** Kart açılıp kapandı, oyuncu olduğu yerde kaldı: main onu sudan çıkarır ya da frenini bırakır. */
    get over() { return !missions.due && (phase === 'sea' || phase === 'stop'); }, clear,
    update(dt) {
      const r = missions.due; if (r && r !== result) finished(r); if (phase === 'air' && t > 0.3 && !P.airborne) { phase = 'stop'; t = 0; } // denize değil başka bir yere indi
      if (phase && phase !== 'run') { if (phase === 'sea' && t < PLUME && t + dt >= PLUME) bus.emit('plume', { pos: P.pos }); t += dt; } else phase = near() ? 'run' : '';
    },
    /** Yardımın çıktısının üstüne yazar. Rampada oyuncunun kırması az da olsa işler; yardımsız kipte rampada yalnızdır. */
    steer(out, inp) {
      if (phase === 'stop') { out.brake = Math.abs(P.speed) > 0.5 ? 1 : 0.5; /* durana tam fren basılı kalırsa bisiklet geri gider */ out.pedal = out.gas = out.manual = out.jump = out.rescue = false; out.push = out.hop = out.pivot = out.nose = 0; out.trick = null; return; }
      if (phase !== 'run' || store.data.settings.assist === 'pro' || P.airborne) return; const s = Math.sin(sea.yaw), c = Math.cos(sea.yaw), d = Math.min(along() + HEAD, 2.5), e = wrap(Math.atan2(sea.x + s * d - P.pos.x, sea.z + c * d - P.pos.z) - P.yaw), sharp = Math.abs(side()) > FAR && Math.abs(e) > 0.5 && P.speed > TURN;
      out.steer = clamp(e * 3 + (inp.steer || 0) * 0.15, -1, 1); out.brake = sharp ? 0.8 : 0; out.pivot = out.hop = out.pitch = out.nose = 0; out.manual = out.gas = out.rescue = false; out.pedal = !sharp; out.push = sharp ? 0 : Math.max(out.push || 0, SPEED);
    },
    step(dt) {
      if ((phase === 'air' || phase === 'stop') && P.pos.y + Math.min(0, P.vel.y) * dt < WET) dive();
      if (phase !== 'sea') return true;
      vy += ((REST - P.pos.y) * 13 - vy * 3) * dt; P.pos.y += vy * dt; const k = Math.exp(-3.2 * dt); P.vel.x *= k; P.vel.z *= k; P.vel.y = 0; P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt; // suyun direnci ve kaldırması
      P.quat.slerp(level.set(0, Math.sin(P.yaw / 2), 0, Math.cos(P.yaw / 2)), 1 - Math.exp(-4 * dt)); P.pitch *= k; P.lean *= k; return false;
    },
  };
}
