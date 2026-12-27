import { EVEN, SKILLS, skillById, skillOf } from '../data/skills.js';
import { t } from '../i18n/index.js';

/**
 * Beceriler sürüşte: fiziğin okuduğu P.rules.skill'i yazar ve yapılan işi çubuğa sayar.
 * Kaza ve düşüş sayılmaz; durduğu yerde zıplayan, aynı düzlükte seken de çubuk doldurmaz. Arkadaşlarla yarışta herkes aynı beceriyle sürer (EVEN), çubuk yine dolar.
 */
const MOVING = 2, APART = 1, DROP = 1; // m/s: bundan yavaş zıplayan sayılmaz; sn: iki sayılan zıplayışın arası; m: (uçuşun tepesinden) bundan alçağa iniş, iniş becerisine sayılmaz
export function createBeceri({ store, bus, player: P, now = () => performance.now() / 1000 }) {
  const S = P.rules.skill = {}; let even = false, hop = false, hopT = -9;
  const write = () => { for (const { id } of SKILLS) S[id] = even ? EVEN : skillOf(store, id); };
  const count = (id, n) => { if (store.practise(id, Math.min(n, skillById[id].most))) bus.emit('toast', { text: t('{skill}, level {n}', { skill: t(skillById[id].name), n: skillOf(store, id) }), sub: t('You learned it by riding'), kind: 'good' }); };
  bus.on('skill', write); bus.on('reset', write);
  bus.on('mission', e => { const f = e.state === 'start' && !!e.friends; if (f !== even) { even = f; write(); } });
  bus.on('wheelie', e => { if (e.phase === 'end' && e.how !== 'crash' && e.how !== 'off' && e.m >= 3) count('wheelie', e.m); });
  bus.on('stoppie', e => { if (e.phase === 'end' && e.how !== 'crash' && e.m >= 1) count('stoppie', e.m); });
  bus.on('jump', e => { hop = !e.auto && Math.abs(P.speed) > MOVING; });
  bus.on('crash', () => { hop = false; });
  bus.on('transfer', () => count('transfer', 1));
  bus.on('land', e => {
    const was = hop, at = now(); hop = false; if (e.quality === 'crash') return;
    if (was && at - hopT > APART) { hopT = at; count('hop', 1); } if (e.tricks?.length) count('tricks', 1);
    if (e.drop > DROP && e.quality === 'perfect') count('landing', 1);
  });
  write(); return { /** Yarışta herkesle eşit mi. */ get even() { return even; } };
}
