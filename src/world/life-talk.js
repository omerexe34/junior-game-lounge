import * as THREE from 'three';
import { rng, clamp, damp } from '../core/math.js';
/** Laf balonları. Kümeler: olay -> ses tipi. 'her' herkese uyar. Aynı söz kolay kolay tekrarlanmaz. */
export const LINES = {
  yakin: {
    her: ['Hop hop hop!', 'Dikkat etsene!', 'Yavaş yahu!', 'Az kaldı!', 'Zilin yok mu senin?'],
    teyze: ['Yavaş be evladım!', 'Annen biliyor mu?', 'Ay ödüm koptu!', 'Terlik geliyor bak!', 'Düşeceksin yavrum!', 'Tövbe tövbe!', 'Kaskını tak bari!'],
    amca: ['Bu sokakta çocuk var!', 'Yavaş aslanım, yavaş!', 'Frenin yok mu be?', 'Merdivenden mi indin sen?', 'Az daha çarpıyordun!', 'Yol senin mi delikanlı?'],
    dede: ['Bizim zamanımızda yürürdük!', 'Bastonumu yedirtme bana!', 'Acelen ne evlat?', 'Kalbime inecek!'],
    cocuk: ['Oha!', 'Çok hızlısın abi!', 'Bir daha yap!', 'Ben de bineyim mi?', 'Uçtu resmen!'],
    genc: ['Oha, sıyırdı!', 'Kanka yavaş!', 'Story atacaktım!', 'Deli misin sen?'],
    turist: ['Oh là là!', 'Mamma mia!', 'Whoa, careful!', 'Çok hızlı! Çok!'],
    simitci: ['Simitlere dikkat!', 'Tabla gidiyordu!', 'Simitçi var, yavaş!'],
  },
  alkis: {
    her: ['Helal!', 'Bravo!', 'İşte bu!', 'Süpersin!'], teyze: ['Maşallah!', 'Aferin evladıma!', 'Nazar değmesin!'], amca: ['Helal olsun aslanım!', 'Vay be!', 'Koçum benim!'], dede: ['Gençliğimi hatırladım!', 'Aferin evlat!'],
    cocuk: ['Vaaay!', 'Bana da öğret!', 'Bir daha, bir daha!'], genc: ['Efsane!', 'Yok artık!', 'Bunu çektim!'], turist: ['Bravo! Bravissimo!', 'Amazing!', 'Çok güzel!'], simitci: ['Bu inişe simit benden!', 'Helal be usta!'],
  },
  kaza: {
    her: ['Geçmiş olsun!', 'İyi misin?', 'Ah, acıdı mı?'], teyze: ['Amanın! İyi misin yavrum?', 'Ah canım, dizin mi?', 'Dedim ben sana!'], amca: ['Kalk aslanım, bir şey yok!', 'Kask hayat kurtarır.'], dede: ['Ah evlat ah!', 'Kemik sağlam mı?'], cocuk: ['Uf! Çok acıdı mı?', 'Kan var mı?'], genc: ['Eyvah, bisiklet sağlam mı?'], turist: ['Oh no!', 'You OK?'], simitci: ['Gel bir çay iç, geçer.'],
  },
  selam: {
    her: ['Kolay gelsin!', 'Merhaba!', 'Hava ne güzel.'], teyze: ['Aç mısın evladım?', 'Üstün ince, üşütürsün.', 'Kimlerdensin sen?'], amca: ['Kaç para bu bisiklet?', 'Lastiğin inmiş gibi.', 'Gel çay içelim.'], dede: ['Benim de bisikletim vardı.', 'Otur iki lafın belini kıralım.'], cocuk: ['Abi kaç basıyor bu?', 'Ön kaldırsana!', 'Bir tur versene!'], genc: ['Fren hidrolik mi?', 'Tepeden indin mi hiç?'], turist: ['Deniz nerede?', 'Foto? One photo?'], simitci: ['Taze simit! Sıcak sıcak!', 'Simit var, çıtır çıtır!'],
  },
  kornaci: { her: ['Yol ver be kardeşim!', 'Kenara çek de geçelim!', 'Yolun ortasında durulur mu?', 'Servis bekliyor!'] },
};
export const lineCount = () => Object.values(LINES).reduce((n, g) => n + Object.values(g).reduce((m, l) => m + l.length, 0), 0);

const W = 512, H = 144, FONT = "700 52px 'Asap Condensed','Arial Narrow','Roboto Condensed','Helvetica Neue',Arial,sans-serif";
/** n adet balon (her biri 1 çizim, yalnız görünürken). Emaye tabela dilinde: krem zemin, mavi kontur. */
export function createTalk({ scene, n = 3 }) {
  let turn = 0; const r = rng(909), recent = [], slots = Array.from({ length: n }, () => {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false })); s.center.set(0.5, 0); s.visible = false; s.renderOrder = 20; s.name = 'balon'; scene.add(s); return { cv, g: cv.getContext('2d'), tex, s, t: 0, max: 0, who: null, w: 1, dy: 2, lift: 0, n: 0 };
  });
  function paint(b, text) {
    const g = b.g; g.clearRect(0, 0, W, H); g.font = FONT; let f = 1; const tw = g.measureText(text).width; if (tw > W - 64) { f = (W - 64) / tw; g.font = FONT.replace('52px', Math.floor(52 * f) + 'px'); } const w = Math.min(tw * f, W - 64) + 48, x = (W - w) / 2, y = 6, h = 92, R = 20;
    g.beginPath(); g.moveTo(x + R, y); g.arcTo(x + w, y, x + w, y + h, R); g.arcTo(x + w, y + h, x, y + h, R); g.lineTo(W / 2 + 20, y + h); g.lineTo(W / 2 - 4, H - 6); g.lineTo(W / 2 - 14, y + h); g.arcTo(x, y + h, x, y, R); g.arcTo(x, y, x + w, y, R); g.closePath(); g.fillStyle = '#fbf7ee'; g.fill(); g.lineWidth = 7; g.lineJoin = 'round'; g.strokeStyle = '#1747a6'; g.stroke();
    g.fillStyle = '#14202b'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W / 2, y + h / 2 + 3); b.w = w / W; b.tex.needsUpdate = true;
  }
  return {
    slots,
    /** who: {x,y,z} (izlenir); top: baş üstü yüksekliği. Yer yoksa en eskisini bırakır ('acil' ise). */
    say(kind, voice, who, top = 1.95, urgent = false) {
      if (slots.some(b => b.t > 0 && b.who === who)) return false; let b = slots.find(q => q.t <= 0); if (!b) { if (!urgent) return false; b = slots.reduce((a, q) => (q.t < a.t ? q : a)); }
      const G = LINES[kind], own = G[voice] || [], set = own.length && (r() < 0.75 || !G.her) ? own : G.her; let text = r.pick(set); for (let i = 0; i < 6 && recent.includes(text); i++) text = r.pick(i < 3 ? set : G.her); recent.push(text); if (recent.length > 9) recent.shift();
      paint(b, text); b.who = who; b.dy = top; b.max = b.t = 1.5 + text.length * 0.045; b.s.visible = true; b.text = text; b.n = ++turn; b.lift = 0; return true;
    },
    update(dt, cam) {
      for (const b of slots) if (b.t > 0) {
        b.t -= dt; const w = b.who, d = Math.hypot(cam.x - w.x, cam.y - w.y, cam.z - w.z); if (b.t <= 0 || d > 45) { b.t = 0; b.s.visible = false; b.who = null; continue; }
        const a = b.max - b.t, pop = a < 0.14 ? 0.5 + a / 0.14 * 0.58 : a < 0.22 ? 1.08 - (a - 0.14) : 1, k = clamp(d * 0.2, 1.15, 4.2) * pop, up = b.dy + Math.min(1, a * 6) * 0.05; let need = 0; b.k = k; b.d = d; b.a = Math.atan2(w.x - cam.x, w.z - cam.z); b.y = w.y + up - cam.y;
        for (const o of slots) if (o.t > 0 && o.n < b.n && o.d) { // önce konuşanın balonunu örtecekse onun üstüne çıkar
          const g = Math.abs(Math.atan2(Math.sin(b.a - o.a), Math.cos(b.a - o.a))), low = o.y + o.lift; if (g < (k * b.w / d + o.k * o.w / o.d) / 2 && b.y / d < (low + o.k * H / W) / o.d && (b.y + k * H / W) / d > low / o.d) need = Math.max(need, Math.min(2.5, (low + o.k * H / W) / o.d * d - b.y));
        }
        b.lift = a < 0.05 ? need : damp(b.lift, need, 8, dt); b.s.position.set(w.x, w.y + up + b.lift, w.z); b.s.scale.set(k, k * H / W, 1); b.s.material.opacity = clamp(b.t / 0.25, 0, 1);
      }
    },
  };
}
