import { insan, W } from './macka.mjs'
import { DEFAULT_LOADOUT, PRO_LOADOUT } from '../../tests/feel-world.mjs'
import { MACKA_STAIRS } from '../../src/world/macka-plan.js'
const B = MACKA_STAIRS.map(s => s.bottom.z - s.z), lv = (process.argv[2] || 'pro').split(','), bikes = (process.argv[3] || '').split(',')
for (const b of bikes) for (const l of lv) for (const o of (process.argv[4] || '-0.16,-0.08,0,0.08,0.16').split(',').map(Number)) {
  const el = { get s() { return 0 }, yan: 0, ara: 0 }, lo = b ? { ...DEFAULT_LOADOUT, bike: b } : DEFAULT_LOADOUT
  // off: dudaktan o sn önce (+) ya da sonra (-) bırakır
  const r = insan(l, lo, 1, { s: 0, yan: 0, ara: 0, kay: o }, process.argv[5]?.split(','))
  const T = r.log.filter(e => e.k === 'takeoff' && MACKA_STAIRS.some(s => Math.abs(e.pos.z - s.z) < 4))
  console.log((b || 'ilk').padEnd(8), l.padEnd(6), String(o).padStart(5), r.map((x, i) => { const t = T.find(e => Math.abs(e.pos.z - MACKA_STAIRS[i].z) < 4); return `v${x.v.toFixed(1)} z${t ? (t.pos.z - MACKA_STAIRS[i].z).toFixed(1) : '?'} vy${t?.vel?.y.toFixed(1)} pay${x.z == null ? '-' : (x.z - B[i]).toFixed(1)}` }).join(' | '), r.got.join(' '))
}
