import * as THREE from 'three';
import { rng, clamp, damp } from '../core/math.js';
import { t } from '../i18n/index.js';
/** Laf balonları. Kümeler: olay -> ses tipi. 'her' herkese uyar. Aynı söz kolay kolay tekrarlanmaz. Söz kısa tutulur (30 harfi geçmez): balon tek satırdır, uzun yazı küçülür. */
export const LINES = {
  yakin: { // bisiklet üstüne gelirken: uyarı
    her: ['Whoa, whoa, whoa!', 'Watch it!', 'Slow down!'],
    teyze: ['Slow down, dear!', 'Careful, sweetheart!', 'Good heavens!'],
    amca: ['Easy, champ, easy!'],
    dede: ['Mind my stick!'],
    cocuk: ['Whoa!'],
    genc: ['Easy there!'],
    turist: ['Oh là là!', 'Mamma mia!', 'Whoa, careful!'],
    esnaf: ['Mind the bread!', 'Not through my shop!', 'Coming through, slow down!'],
  },
  gecti: { // bisiklet geçince ardından: yorum
    her: ['That was close!', 'No bell on that thing?'],
    teyze: ['Does your mother know?', 'You scared me to death!', 'You’ll break something!', 'At least wear a helmet!'],
    amca: ['Kids play on this street!', 'No brakes on that?', 'Did you come down the stairs?', 'You nearly hit me!', 'Is this your road?'],
    dede: ['We used to walk!', 'What’s the hurry, kid?', 'My poor old heart!'],
    cocuk: ['You’re so fast!', 'Do it again!', 'Can I have a go?', 'That was flying!'],
    genc: ['Whoa, so close!', 'I was filming that!', 'Are you crazy?'],
    turist: ['So fast! So fast!'],
  },
  alkis: {
    her: ['Nice one!', 'Bravo!', 'That’s it!', 'Brilliant!'], teyze: ['Well done, dear!', 'Wonderful!', 'What a jump!'], amca: ['Good on you, champ!', 'Would you look at that!', 'That’s the way!'], dede: ['I feel young again!', 'Well done, kid!'],
    cocuk: ['Wooow!', 'Teach me that!', 'Again, again!'], genc: ['Legendary!', 'No way!', 'Got it on video!'], turist: ['Bravo! Bravissimo!', 'Amazing!', 'So beautiful!'], esnaf: ['Free roll for that landing!', 'Masterful!'],
  },
  kaza: {
    her: ['Are you all right?', 'Ouch, does it hurt?', 'Take it easy!'], teyze: ['Oh dear! Are you hurt?', 'Poor thing, is it your knee?', 'I told you so!'], amca: ['Up you get, champ!', 'Helmets save lives.'], dede: ['Oh, my dear kid!', 'Any broken bones?'], cocuk: ['Ouch! Did it hurt a lot?', 'Is there blood?'], genc: ['Is the bike OK?'], turist: ['Oh no!', 'You OK?'], esnaf: ['Sit down, have some water.'],
  },
  selam: {
    her: ['Have a good ride!', 'Hello!', 'Lovely day today.'], teyze: ['Have you eaten, dear?', 'You’ll catch a cold.', 'Are you new here?'], amca: ['How much is a bike like that?', 'That tyre looks flat.', 'Come, have a coffee.'], dede: ['I had a bike once too.', 'Sit down, let’s talk.'], cocuk: ['How fast does it go?', 'Do a wheelie!', 'Can I ride it?'], genc: ['Hydraulic brakes?', 'Ever ridden from the top?'], turist: ['Where is the sea?', 'Photo? One photo?'], esnaf: ['Fresh bread, still warm!', 'Rolls, crispy rolls!'],
  },
  kornaci: { her: ['Let me through!', 'Move over, please!', 'Don’t stop in the road!', 'The shuttle is waiting!'] },
};
export const lineCount = () => Object.values(LINES).reduce((n, g) => n + Object.values(g).reduce((m, l) => m + l.length, 0), 0);

const W = 512, H = 144, FONT = "700 52px 'Asap Condensed','Arial Narrow','Roboto Condensed','Helvetica Neue',Arial,sans-serif";
/** Yazı telefonda (yüksekliği 390 nokta) en az 13 nokta görünsün: balonun dünyadaki eni uzaklıkla büyür. FAR: sözün görüldüğü en uzak yer (m); tezahürat stadın karşısından da okunur. */
const FAR = 14.5, FARALL = 24, POINTS = 13 / 390, LETTER = 52 / W, NEAR = new Set(['alkis', 'kaza']);
/** n adet balon (her biri 1 çizim, yalnız görünürken). Emaye tabela dilinde: krem zemin, mavi kontur. */
export function createTalk({ scene, n = 3 }) {
  let turn = 0; const r = rng(909), recent = [], slots = Array.from({ length: n }, () => {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false })); s.center.set(0.5, 0); s.visible = false; s.renderOrder = 20; s.name = 'balon'; scene.add(s); return { cv, g: cv.getContext('2d'), tex, s, t: 0, max: 0, who: null, w: 1, f: 1, far: FAR, dy: 2, lift: 0, n: 0 };
  });
  function paint(b, text) {
    const g = b.g; g.clearRect(0, 0, W, H); g.font = FONT; let f = 1; const tw = g.measureText(text).width; if (tw > W - 64) { f = (W - 64) / tw; g.font = FONT.replace('52px', Math.floor(52 * f) + 'px'); } const w = Math.min(tw * f, W - 64) + 48, x = (W - w) / 2, y = 6, h = 92, R = 20;
    g.beginPath(); g.moveTo(x + R, y); g.arcTo(x + w, y, x + w, y + h, R); g.arcTo(x + w, y + h, x, y + h, R); g.lineTo(W / 2 + 20, y + h); g.lineTo(W / 2 - 4, H - 6); g.lineTo(W / 2 - 14, y + h); g.arcTo(x, y + h, x, y, R); g.arcTo(x, y, x + w, y, R); g.closePath(); g.fillStyle = '#fbf7ee'; g.fill(); g.lineWidth = 7; g.lineJoin = 'round'; g.strokeStyle = '#1747a6'; g.stroke();
    g.fillStyle = '#14202b'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W / 2, y + h / 2 + 3); b.w = w / W; b.f = f; b.tex.needsUpdate = true;
  }
  return {
    slots, eye: null, fast: false, // eye: kameranın yeri; fast: sürücü hızlıyken ekranda tek balon olur

    /** who: {x,y,z} (izlenir); top: baş üstü yüksekliği. Yer yoksa en eskisini bırakır ('acil' ise). */
    say(kind, voice, who, top = 1.95, urgent = false) {
      if (slots.some(b => b.t > 0 && b.who === who)) return false; const e = this.eye; if (e && Math.hypot(e.x - who.x, e.y - who.y, e.z - who.z) > (NEAR.has(kind) ? FARALL : FAR)) return false;
      if (this.fast && slots.some(b => b.t > 0.3)) return false; let b = slots.find(q => q.t <= 0); if (!b) { if (!urgent) return false; b = slots.reduce((a, q) => (q.t < a.t ? q : a)); }
      const G = LINES[kind], own = G[voice] || [], set = own.length && (r() < 0.75 || !G.her) ? own : G.her; let text = r.pick(set); for (let i = 0; i < 6 && recent.includes(text); i++) text = r.pick(i < 3 ? set : G.her); recent.push(text); if (recent.length > 9) recent.shift();
      const said = t(text); paint(b, said); b.who = who; b.dy = top; b.max = b.t = 1.5 + said.length * 0.045; b.s.visible = true; b.text = said; b.far = NEAR.has(kind) ? FARALL : FAR; b.n = ++turn; b.lift = 0; return true;
    },
    update(dt, cam, fov = 60) {
      this.eye = cam; const size = POINTS * 2 * Math.tan(fov * Math.PI / 360) / LETTER;
      for (const b of slots) if (b.t > 0) {
        b.t -= dt; const w = b.who, d = Math.hypot(cam.x - w.x, cam.y - w.y, cam.z - w.z); if (b.t <= 0 || d > b.far + 6) { b.t = 0; b.s.visible = false; b.who = null; continue; }
        const a = b.max - b.t, pop = a < 0.14 ? 0.5 + a / 0.14 * 0.58 : a < 0.22 ? 1.08 - (a - 0.14) : 1, k = clamp(d * size / b.f, 1.1, 6.5), up = b.dy + Math.min(1, a * 6) * 0.05; let need = 0; b.k = k; b.d = d; b.a = Math.atan2(w.x - cam.x, w.z - cam.z); b.y = w.y + up - cam.y;
        for (const o of slots) if (o.t > 0 && o.n < b.n && o.d) { // önce konuşanın balonunu örtecekse onun üstüne çıkar
          const g = Math.abs(Math.atan2(Math.sin(b.a - o.a), Math.cos(b.a - o.a))), low = o.y + o.lift; if (g < (k * b.w / d + o.k * o.w / o.d) / 2 && b.y / d < (low + o.k * H / W) / o.d && (b.y + k * H / W) / d > low / o.d) need = Math.max(need, Math.min(2.5, (low + o.k * H / W) / o.d * d - b.y));
        }
        b.lift = a < 0.05 ? need : damp(b.lift, need, 8, dt); b.s.position.set(w.x, w.y + up + b.lift, w.z); b.s.scale.set(k * pop, k * pop * H / W, 1); b.s.material.opacity = clamp(b.t / 0.25, 0, 1);
      }
    },
  };
}
