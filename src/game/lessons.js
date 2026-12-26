/**
 * Yazısız dört ders, her biri bir kez: ileri itip pedal çevirme ('pedal'; bisiklet kendi pedallıyorsa sorulmaz), yön ('steer'), dudakta zıplama ('hop'), basılı tutup havada hareket ('trick'). Kumanda tarafı yalnız resmi çizer (hud.lesson).
 * Son ikisinde zaman ağırlaşır; beklenen dokunuş gelmezse iş kendiliğinden yapılır, oyuncu sonucunu görmüş olur. Bir işi kendi yapan dersini görmez.
 * Ders yalnız sakin anda açılır (duvara sürtmeden, kazadan uzak, önü açık bir dudakta ya da yeni havalanmışken), koşul bozulunca hemen kapanır, sonraya kalır.
 * Girdi hiç engellenmez.
 */
const SLOW = 0.35, WAIT = { lip: 1.2, air: 0.9 }, HOP = 4.7; // ağır çekim oranı, dudakta ve havada dokunuşun beklendiği süre (gerçek sn), kendiliğinden zıplamanın hızı (m/s)
const FIRST = 1, STAIRS = 1, FIRM = 0.25, CALM = 0.5, AFTER = { crash: 2, lesson: 3 }; // çubuk dersinin başı (sn), ondan önce inilmesi gereken merdiven (m), yerde ve duvarsız geçen süre, kazadan ve önceki dersten sonraki ara (sn)
const DROP = 0.5, DEEP = 6, FLY = 7, AIR = 0.75; // dudağın en az ve en çok yüksekliği, önü açık olması gereken uçuş (m), havada açılan dersin istediği uçuş süresi (sn)

export function createLessons({ player: P, ground, store, bus }) {
  const D = store.data, hit = {}, knows = id => !!D.done['ders:' + id]; let now = null, clock = 0, t = 0, k = 1, gap = 0, stairs = 0, firm = 0, calm = 0, flown = false, auto = '', own = false, push = 0; // own: pedal oyuncunun; push: ne kadar pedalladı (sn)
  const stop = wait => { now = null; auto = ''; calm = -wait; }, learn = id => { if (!knows(id)) { D.done['ders:' + id] = 1; store.touch(); } if (now === id) stop(AFTER.lesson); }, start = id => { now = id; t = 0; flown = P.airborne; auto = ''; };
  bus.on('jump', e => { if (!e?.auto || now === 'hop') learn('hop'); }); bus.on('lesson', e => { if (e?.done) learn(e.id); }); // ders açıkken yardım zıplattıysa oyuncu sonucu görmüştür: ders ikinci kez açılmaz
  for (const e of ['crash', 'respawn']) bus.on(e, () => stop(AFTER.crash));

  /** Öndeki dudağa uzaklık (m): düz gelip ya da bir rampaya çıkıp merdiven ya da duvar boyunca düşen ilk yer. Dibi deniz ya da fazla derin olan, önü kapalı olan, rampanın kenarına denk gelen sayılmaz; yoksa 0. */
  function lip(v) {
    const s = P.vel.x / v, c = P.vel.z / v, at = (d, y, q = 0) => ground.height(P.pos.x + s * d + c * q, P.pos.z + c * d - s * q, y + 0.4), most = v * SLOW * WAIT.lip + 0.8; let d = 0.4, y = P.pos.y;
    for (let q = y; Math.abs(q - y) < 0.12; q = at(d += 0.2, y)) { y = q; if (d >= most) return 0; }
    if (d < v * 0.25 || Math.abs(at(d - 0.3, y, 0.6) - y) > 0.2 || Math.abs(at(d - 0.3, y, -0.6) - y) > 0.2) return 0; const low = y - at(d + 1.2, y); if (low < DROP || low > DEEP || at(d + FLY * 0.6, y) < 0.4) return 0;
    for (let q = 1; q <= FLY; q += 1) { ground.collide(P.pos.x + s * (d + q), P.pos.z + c * (d + q), 0.4, y + 0.5, y + 2, hit); if (hit.hit) return 0; } return d;
  }
  /** Açılacak ders: önce zıplama, sonra hareket. Hareket dersi dudakta da (basılı tut: zıpla ve yap) uzun bir uçuşun başında da açılır. */
  function due() {
    const id = knows('hop') ? 'trick' : 'hop', v = Math.hypot(P.vel.x, P.vel.z); if (knows(id)) return null;
    if (P.airborne) return id === 'trick' && P.airTime > 0.08 && P.airTime < 0.3 && P.landing?.t > AIR && !P.trick ? id : null;
    return stairs > STAIRS && firm > FIRM && !P.onStairs && v > 3.5 && v < 12 && (gap = lip(v)) ? id : null;
  }
  return {
    /** Gösterilecek ders ya da null. */
    get now() { return now || (clock > FIRST && P.mode === 'ride' ? own && !knows('pedal') ? 'pedal' : !knows('steer') ? 'steer' : null : null); }, get slow() { return k; },
    begin() { clock = stairs = 0; now = null; auto = ''; k = 1; },
    /** dt gerçek zaman, inp oyuncunun girdisi. free: ders açılabilir mi (rampa ve bitiş kendi ağır çekimini yapar). */
    update(dt, inp, free = true) {
      const ride = P.mode === 'ride'; clock += dt; t += dt; firm = ride && !P.airborne ? firm + dt : 0; calm = P.rub > 0 ? Math.min(calm, 0) : calm + dt; if (P.onStairs && P.vel.y < 0) stairs -= P.vel.y * dt * k;
      own = !inp.auto; if (own && inp.pedal && ride && (push += dt) > 0.4) learn('pedal'); if (Math.abs(inp.steer) > 0.15) learn('steer'); if (P.trick && auto !== 'trick') learn('trick');
      if (now) {
        if (P.airborne && !flown && now === 'hop' && P.airTime < 0.11) auto = 'late'; // tekerler zıplamadan kesildi (rampanın kenarı): zıplama hâlâ geçerliyken yapılır, ders ikinci kez açılmaz
        else if (P.airborne && !flown) { flown = true; t = 0; auto = auto && now === 'trick' ? 'trick' : ''; if (now === 'hop') stop(CALM); }
        const v = Math.hypot(P.vel.x, P.vel.z); gap -= v * dt * k; // kendiliğinden zıplama en geç kenarın ucunda: hızlanan bisiklet dudağı dokunuşu beklerken geçmesin
        if (!ride || P.rub > 0 || flown && !P.airborne || t > WAIT.lip + 1) stop(AFTER.lesson); else if (!auto && (t > (flown ? WAIT.air : WAIT.lip) || !flown && gap < 0.15 + v * 0.05)) auto = flown ? 'trick' : 'hop';
        if (auto === 'trick') { inp.trick = 'oto'; if (P.trick?.k > 0.6) learn('trick'); }
      } else if (free && ride && calm > CALM) { const id = due(); if (id) start(id); }
      const slow = now && !auto; k += ((slow ? SLOW : 1) - k) * Math.min(1, dt * (slow ? 22 : 12));
    },
    /** Yardımın çıktısının üstüne: kendiliğinden zıplama. */
    steer(out) { if (auto === 'hop') out.hop = HOP; else if (auto === 'late') { out.hop = HOP; out.leap = 2; } },
  };
}
