// Kırılmanın film şeritleri, oyuncunun kamerasından; tek açılışta birçok kaza.
// DIZI="ad derece parca tohum hız bisiklet x,y,z,yaw kamera;..." ADIM=0.1 KARE=9 KLASOR=yol node tools/play.mjs dev/kirilma-film.mjs --size 844x390 --touch --q mid --url x.html   Kareler KLASOR/ad-00.jpg ...
// DUZEY=kolay|normal|pro. GERCEK=1: kaza oyundaki gibi biter, kaç saniye sonra kalktığı yazılır (yoksa şerit uzun sürsün diye tutulur).
// parça 0 ön, 1 arka, 2 yan, 3 düz (game/kirik-derece.js); kamera: - oyuncununki, sayı: bisiklete yandan o kadar metreden bakar. Sondaki alanlar yazılmayabilir.
import { writeFileSync } from 'node:fs';
const E = process.env, n = (k, d) => (E[k] == null ? d : +E[k]);
export default async function (h) {
  await h.start(); await h.eval(level => { __game.store.data.settings.assist = level; }, E.DUZEY || 'normal'); let worn = '';
  for (const line of (E.DIZI || 'kaza 2 0 1').split(';')) {
    const [name, grade, part, seed, v = '8', bike = '-', at = '0,59.8,-43,0', cam = '-'] = line.trim().split(/\s+/);
    if (bike !== '-' && bike !== worn) await h.eval(id => { const g = __game; g.store.data.loadout = { ...g.store.data.loadout, bike: id }; if (!g.store.data.owned.includes(id)) g.store.data.owned.push(id); g.avatar.dress(g.store.data.loadout); }, worn = bike);
    await h.eval(() => { const g = __game; if (g.P.mode === 'crash') { g.avatar.endCrash(); g.ph.respawn(1); } }); await h.go(...at.split(',').map(Number), +v); await h.sim(n('ONCE', 0.35), { pedal: true });
    await h.eval(([grade, part, seed]) => { const g = __game, P = g.P; P.pos.y += 0.4; const off = g.avatar.startCrash; g.avatar.startCrash = m => { P.hurt.grade = grade; P.hurt.seed = seed; off(m); }; g.ph.crash('Landed too hard', 30, 0, 'land', part, 0); g.avatar.startCrash = off; }, [+grade, +part, +seed]);
    let sec = 0; for (let i = 0; i < n('KARE', 9); i++) {
      const q = await h.eval(([s, real]) => { const g = __game; let k = 0; for (; k < Math.round(s * 60) && g.P.mode === 'crash'; k++) { if (!real) g.P.crashT = Math.min(g.P.crashT, 0.35); g.frame(1 / 60); } return [k / 60, g.P.mode, +g.avatar.broken.t.toFixed(2), +g.avatar.heavy.lost.toFixed(2)]; }, [n('ADIM', 0.1), !!E.GERCEK]); sec += q[0]; if (q[1] !== 'crash') { h.log(name, 'kalktı', sec.toFixed(2), 'sn'); break; } h.log(name, i, sec.toFixed(2), 'görülen', q[2], 'ağırlaşmaya giden', q[3]);
      const file = `${E.KLASOR || '.'}/${name}-${String(i).padStart(2, '0')}.jpg`, url = await h.eval(d => { const g = __game, C = g.camera, p = g.P.pos; if (d) { C.position.set(p.x + d, p.y + d * 0.5, p.z + d * 0.4); C.lookAt(p.x, p.y + 0.3, p.z); C.updateMatrixWorld(); } g.lampOn(g.world.env, g.P.pos, C); g.renderer.render(g.scene, C); g.lampOff(); return g.renderer.domElement.toDataURL('image/jpeg', 0.92); }, cam === '-' ? 0 : +cam);
      writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
    }
    h.log(name, JSON.stringify(await h.eval(() => { const b = __game.avatar.broken; return { grade: b.grade, lead: b.lead?.name, on: b.pieces.filter(p => p.on).map(p => p.name + ' ' + p.pos.distanceTo(__game.P.pos).toFixed(1)), calls: __game.renderer.info.render.calls, prog: __game.renderer.info.programs.length }; })));
  }
}
