/**
 * Yük ölçümü: gerçek sunucuyu ayrı süreçte açar, sahte sürücüleri haritanın gerçek hatlarında sürdürür, sunucunun harcadığını ve bir sürücünün ötekine kaç milisaniyede göründüğünü yazar.
 *   node --import ./tools/node-assets.mjs server/yuk.mjs 100 500 1000 [--sure 20] [--paket sunucu.cjs] [--adres https://localhost:8443] [--sehir hat | meydan]
 * --sehir: herkes tek açık şehirdedir (server/src/city.js); hat: haritanın bütün hatlarına dağılırlar, meydan: hepsi 60 m içinde (en ağır hâl). Yoksa 16 kişilik odalar.
 * Sürücülerin onda yedisi sürer, ikisi durur, biri arka plandadır; kopar, döner, söz yollar, yarışır, kaydını yollar. Ölçülen gecikmeye internet yolu girmez.
 */
import { fork, spawn } from 'node:child_process'; import { mkdtempSync, readFileSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { WebSocket } from 'ws';
import { createClock } from '../src/net/clock.js'; import { HEAD, PONG, PROTOCOL, RATE, SIZE, STATE, STATES, openTime, writeState } from '../src/net/codec.js'; import { rng } from '../src/core/math.js';

const WIRE = { up: 6 + 22 + 40, down: 4 + 22 + 40 }; // her iletinin üstüne binen bayt: WebSocket başlığı + TLS + TCP/IP
const SHORT = { id: 'yuk', gold: 8, pts: [[0, 0], [0, -20], [0, -40], [0, -60]] }; // ölçüm sürerken bitsin diye kısa yarış
const sleep = ms => new Promise(r => setTimeout(r, ms)), q = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))] ?? NaN;
if (process.send) process.once('message', phones); else await main();

/** Sahte telefonlar (ayrı süreçte: sunucunun işlemcisiyle karışmasın). */
async function phones({ n, first, base, seconds, warm, lines, city }) {
  const r = rng(first + 1), http = async (method, path, token, body, i) => { const x = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.${i >> 8}.${i & 255}.1`, ...(token && { authorization: 'Bearer ' + token }) }, body: body && JSON.stringify(body) }), t = await x.text(); stats.http[x.status] = (stats.http[x.status] || 0) + 1; return JSON.parse(t); };
  const stats = { http: {}, down: 0, up: 0, inN: 0, outN: 0, states: 0, delays: [], drops: 0, races: 0, no: {} }, save = { v: 7, money: 5000, stats: { time: 900 }, ghosts: 'x'.repeat(40000) }; let measuring = false, over = false, awayAt = 0;
  const all = await Promise.all(Array.from({ length: n }, async (_, k) => { await sleep(k * 3); const i = first + k; return { i, user: await http('POST', '/api/guest', null, null, i), clock: createClock(), line: r.pick(lines), s: r() * 200, v: 6 + r() * 6, at: [r() * 60 - 30, r() * 60 - 30], ring: 2 + r() * 6, next: performance.now() + r() * 1000, mode: r() < 0.7 ? 'ride' : r() < 0.67 ? 'still' : 'away', buf: new Uint8Array(SIZE + 1), ws: null, race: null }; }));
  const send = (p, m) => { if (p.ws?.readyState !== 1) return; p.ws.send(m); if (measuring) { stats.up += m.length + WIRE.up; stats.outN++; } }, json = (p, m) => send(p, JSON.stringify(m));
  function join(p, back) {
    const ws = p.ws = new WebSocket(base.replace(/^http/, 'ws') + '/ride', { headers: { 'x-forwarded-for': `10.${p.i >> 8}.${p.i & 255}.1` }, perMessageDeflate: false }); p.clock.reset(); ws.on('error', () => {}); ws.on('close', () => { if (p.ws === ws) p.ws = null; });
    ws.on('open', () => { json(p, { t: 'hello', v: PROTOCOL, map: 'm1', token: p.user.token, back, ...(city && { city: true, sky: true }), wear: { bike: 'dere', helmet: 'full', paint: ['#1747a6', '#ffffff'], fork: 2, tyre: 'x3' } }); if (!back) json(p, { t: 'quick' }); for (let k = 0; k < 4; k++) setTimeout(() => send(p, p.clock.ping()), k * 100); if (p.mode === 'away') json(p, { t: 'away', on: true }); });
    ws.on('message', (d, binary) => {
      if (measuring) { stats.down += d.length + WIRE.down; stats.inN++; } if (!binary) { const m = JSON.parse(d.toString()); if (m.t === 'no') stats.no[m.why] = (stats.no[m.why] || 0) + 1; if (m.t === 'race') race(p, m.race); if (m.t === 'room') { race(p, m.race); if (m.race?.phase === 'run' && p.end) json(p, p.end); } return; } if (d[0] === PONG) return p.clock.pong(new Uint8Array(d));
      if (d[0] === STATES && measuring && p.clock.ready) { const now = p.clock.now(); stats.states += d[5]; for (let k = 0, o = HEAD + 1; k < d[5]; k++, o += SIZE + 1) if (!(d[o + 22] & 128) && stats.delays.length < 4e5 && (k + stats.inN) % 4 === 0) stats.delays.push(now - openTime(d[o] | d[o + 1] << 8, now)); }
    });
  }
  function race(p, x) {
    const was = p.race; p.race = x; if (!x || x.phase === was?.phase) return; if (x.phase === 'open') { p.end = null; json(p, { t: r.chance(0.7) ? 'race-in' : 'race-pass' }); } if (x.phase === 'done') stats.races++;
    if (x.phase === 'run' && x.riders.some(q => q.id === p.user.id)) for (const i of [1, 2, 3]) setTimeout(() => json(p, i < 3 ? { t: 'gate', i, ms: i * 2500 } : p.end = { t: 'end', ms: 7500 }), i * 2500 + r() * 200); // o sıra kopuksa sonucu dönünce yollar
  }
  function step(p, t) { // yarım kalan her iş kendi sıklığında
    p.next = t + 1000 / RATE; if (!p.ws || !p.clock.ready) return; if (p.mode === 'still') p.next = t + 2000; if (p.mode === 'away') return; if (p.mode === 'ride') p.s = (p.s + p.v / RATE) % p.line.length;
    const P = p.line.points; let k = 1; while (k < P.length - 1 && P[k].s < p.s) k++; const A = P[k - 1], B = P[k], f = (p.s - A.s) / (B.s - A.s || 1), yaw = Math.atan2(B.x - A.x, B.z - A.z), go = p.mode === 'ride' ? p.v : 0, square = city === 'meydan', turn = p.s / p.ring, x = p.x = square ? p.at[0] + Math.sin(turn) * p.ring : A.x + (B.x - A.x) * f, z = p.z = square ? p.at[1] + Math.cos(turn) * p.ring : A.z + (B.z - A.z) * f;
    p.buf[0] = STATE; writeState({ t: p.clock.now(), x, y: A.y + (B.y - A.y) * f, z, vx: Math.sin(yaw) * go, vy: 0, vz: Math.cos(yaw) * go, yaw, pitch: 0.4, lean: 0, steer: 0, crouch: 0.5, manual: 0, mode: 'ride', stairs: true, still: !go }, p.buf, 1); send(p, p.buf.slice());
  }
  for (const p of all) { join(p, false); await sleep(4); }
  const timers = [setInterval(() => { const t = performance.now(); for (const p of all) if (t >= p.next) step(p, t); }, 5), setInterval(() => { // saniyede bir: seyrek işler
    for (const p of all) {
      if (!p.ws) continue; if (r.chance(1 / 5)) send(p, p.clock.ping()); if (r.chance(1 / 30)) json(p, { t: 'call', k: 0 }); if (r.chance(1 / 180)) { p.ws.terminate(); p.ws = null; stats.drops++; setTimeout(() => over || join(p, true), 1000 + r() * 3000); continue; }
      if (r.chance(1 / 500)) json(p, { t: 'race', course: city ? { ...SHORT, pts: SHORT.pts.map(([x, z]) => [Math.round(p.x || 0) + x, Math.round(p.z || 0) + z]) } : SHORT }); if (r.chance(1 / 60)) http('PUT', '/api/save', p.user.token, { base: p.rev || 0, save }, p.i).then(x => { p.rev = x.rev || p.rev; }).catch(() => {}); if (r.chance(1 / 60)) http('POST', '/api/board', p.user.token, { course: p.line.course }, p.i).catch(() => {});
      if (r.chance(1 / 60)) http('POST', '/api/ride', p.user.token, { course: p.line.course }, p.i).then(async x => { await sleep(500); await http('POST', '/api/ride/end', p.user.token, { ride: x.ride, ms: 60000, fine: 59000 }, p.i); }).catch(() => {});
    }
  }, 1000)];
  await sleep(warm * 1000); process.send('ready'); measuring = true; const cpu = process.cpuUsage(); await sleep(seconds * 1000); measuring = false; over = true; const c = process.cpuUsage(cpu); timers.forEach(clearInterval); stats.cpu = (c.user + c.system) / seconds / 1e4; stats.alive = all.filter(p => p.ws?.readyState === 1).length; for (const p of all) p.ws?.terminate(); process.send(stats, () => process.exit(0));
}

async function main() {
  const arg = (name, d) => { const i = process.argv.indexOf('--' + name); return i < 0 ? d : process.argv.splice(i, 2)[1]; }, seconds = +arg('sure', 20), pack = arg('paket', fileURLToPath(new URL('./src/main.js', import.meta.url))), far = arg('adres', ''), city = arg('sehir', ''), sizes = process.argv.slice(2).map(Number); if (!sizes.length) sizes.push(100, 500, 1000);
  const { makeWorld } = await import('../tests/feel-world.mjs'), { courseOf } = await import('../src/net/codec.js'), lines = makeWorld().world.races.map(race => { let s = 0; const P = race.points; return { course: courseOf(race), points: P.map((p, i) => ({ x: p.x, y: p.y, z: p.z, s: i ? s += Math.hypot(p.x - P[i - 1].x, p.y - P[i - 1].y, p.z - P[i - 1].z) : 0 })), length: s }; });
  console.log('| Sürücü | Oda | İşlemci (tek çekirdeğin) | Bellek | Telefon başına inen / çıkan | Toplam ağ | Görünme gecikmesi p50 / p95 / p99 | Takılma p99 |\n|---|---|---|---|---|---|---|---|');
  for (const n of sizes) {
    const dir = mkdtempSync(join(tmpdir(), 'yuk-')), port = 20000 + Math.floor(Math.random() * 20000), child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', pack], { env: { ...process.env, JF_PORT: port, JF_DB: join(dir, 'yuk.db'), ...(city && { JF_CITY: Math.max(300, ...sizes) }) }, stdio: ['ignore', 'ignore', 'inherit'] }), base = far || `http://127.0.0.1:${port}`; for (let i = 0; i < 100; i++) try { await fetch(base + '/health'); break; } catch { await sleep(100); }
    const ticks = () => { const f = readFileSync(`/proc/${child.pid}/stat`, 'utf8').split(') ')[1].split(' '); return +f[11] + +f[12]; }, warm = 4 + n / 100, parts = n > 500 ? 2 : 1; let ready = 0, c0 = 0, t0 = 0;
    const got = await Promise.all(Array.from({ length: parts }, (_, k) => new Promise((ok, no) => { const p = fork(fileURLToPath(import.meta.url), [], { execArgv: [] }); p.send({ n: n / parts, first: k * n / parts, base, seconds, warm, lines, city }); p.on('message', m => { if (m === 'ready') { if (++ready === 1) { c0 = ticks(); t0 = performance.now(); } } else { m.server ??= [ticks() - c0, performance.now() - t0]; ok(m); } }); p.on('exit', code => code && no(new Error('telefonlar düştü'))); })));
    const h = await (await fetch(base + '/health')).json(), rss = +/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${child.pid}/status`, 'utf8'))[1] / 1024, sum = k => got.reduce((a, g) => a + g[k], 0), delays = got.flatMap(g => g.delays).sort((a, b) => a - b), [c, ms] = got[0].server, kb = v => (v / 1024 / seconds / n).toFixed(1), mbit = (sum('down') + sum('up')) * 8 / 1e6 / seconds;
    console.log(`| ${n} | ${h.rooms ?? Math.ceil(n / 16)} | %${(c / ms * 1000).toFixed(0)} | ${rss.toFixed(0)} MB | ${kb(sum('down'))} / ${kb(sum('up'))} KB/sn | ${mbit.toFixed(1)} Mbit/sn | ${[0.5, 0.95, 0.99].map(p => q(delays, p).toFixed(0)).join(' / ')} ms | ${h.lag} ms |`);
    console.error(`  ileti/sn ${Math.round(sum('inN') / seconds)} giden, ${Math.round(sum('outN') / seconds)} gelen; ${(sum('states') / Math.max(1, sum('inN'))).toFixed(1)} durum/ileti; bağlı ${sum('alive')}/${n}, kopup dönen ${sum('drops')}, yarış sonucu ${sum('races')}; http ${JSON.stringify(got.map(g => g.http))}; geri çevrilen ${JSON.stringify(got.map(g => g.no))}; telefonların işlemcisi %${got.map(g => g.cpu.toFixed(0)).join(' %')}`);
    child.kill('SIGTERM'); await new Promise(ok => child.once('exit', ok)); rmSync(dir, { recursive: true, force: true });
  }
}
