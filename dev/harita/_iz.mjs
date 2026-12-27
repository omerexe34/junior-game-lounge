import { insan, W } from './macka.mjs'
import { DEFAULT_LOADOUT } from '../../tests/feel-world.mjs'
const r = insan(process.argv[2], DEFAULT_LOADOUT, 1, { s: 0, yan: 0, ara: 0, kay: +process.argv[3] }, ['uzun','yarim','uzun'], (P, jump, t) => { const d = P.pos.z - 22; if (d > -3 && d < 5) console.log(d.toFixed(2), 'j' + +jump, 'ch' + P.charge.toFixed(2), 'gr' + +P.grounded, 'air' + +P.airborne, 'sq' + P.squat.toFixed(2), 'vy' + P.vel.y.toFixed(2), 'y' + (P.pos.y - 27.9).toFixed(2), 'lt' + P.lift.t.toFixed(2), 'k' + P.lift.k.toFixed(2), 'pit' + P.pitch.toFixed(2)) })
