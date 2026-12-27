// İş parçacığının işlemci zamanı. Makine başka işlerle doluyken duvar saati anlamsızdır: aynı iş 13 ms de sürer 40 ms de.
// Tarayıcının iz kaydındaki işaretler (performance.mark) yalnız bu iş parçacığının harcadığı süreyi de ("tts") taşır; ölçü ondan kurulur.
// Sayfadaki kod işaretleri koyar:  jf:f0 kare başı, jf:f1 kare sonu, jf:d0 / jf:d1 çizim çağrısının başı ve sonu.

/** Sayfada çalışır: g.renderer.render çağrılarını işaretler, kareyi saran __kare(fn) işlevini kurar. */
export const markFrames = () => {
  const R = __game.renderer, render = R.render, M = performance; let n = 0;
  R.render = (...a) => { M.mark('jf:d0'); render.apply(R, a); M.mark('jf:d1'); };
  window.__kare = fn => { if (++n % 100 === 0) M.clearMarks(); M.mark('jf:f0'); const v = fn(); M.mark('jf:f1'); return v; };
};

/**
 * fn sayfada koşarken iz tutar. Dönen: { value, frames: [{ js, draw, gc, wall, path }] } (ms).
 * js: çizim dışındaki süre · gc: çöp toplama payı · path: stacks açıksa karenin en ağır işlev zinciri ("a > b > c 71 ms").
 */
export async function traced(page, fn, arg, { stacks = false } = {}) {
  const cdp = await page.context().newCDPSession(page), ev = [], prof = [], cats = ['blink.user_timing', 'devtools.timeline', 'v8'];
  if (stacks) cats.push('disabled-by-default-v8.cpu_profiler');
  cdp.on('Tracing.dataCollected', d => {
    for (const e of d.value) if (e.name.startsWith('jf:') || e.name === 'MinorGC' || e.name === 'MajorGC') ev.push(e); else if (e.name === 'Profile' || e.name === 'ProfileChunk') prof.push(e);
  });
  await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: cats, recordMode: 'recordContinuously' } });
  const value = await page.evaluate(fn, arg), done = new Promise(r => cdp.once('Tracing.tracingComplete', r));
  await cdp.send('Tracing.end'); await done; await cdp.detach();
  const frames = toFrames(ev); if (stacks) addPaths(frames, prof, ev); return { value, frames };
}

/** İz olaylarını karelere dizer. */
export function toFrames(ev) {
  const own = ev.find(e => e.name === 'jf:f0'), out = []; if (!own) return out;
  const L = ev.filter(e => e.pid === own.pid && e.tid === own.tid).sort((a, b) => a.ts - b.ts); let f = null, d0 = 0, o0 = 0, a0 = 0;
  for (const e of L) {
    if (e.name === 'jf:f0') f = { js: 0, draw: 0, oteki: 0, ag: 0, gc: 0, wall: 0, a: e.tts, ts: e.ts };
    else if (!f) continue;
    else if (e.name === 'jf:d0') d0 = e.tts; else if (e.name === 'jf:d1') f.draw += (e.tts - d0) / 1000;
    else if (e.name === 'jf:a0') a0 = e.tts; else if (e.name === 'jf:a1') f.ag += (e.tts - a0) / 1000;
    else if (e.name === 'jf:o0') o0 = e.tts; else if (e.name === 'jf:o1') f.oteki += (e.tts - o0) / 1000;
    else if (e.name === 'jf:f1') { f.end = e.ts; f.wall = (e.ts - f.ts) / 1000; f.js = (e.tts - f.a) / 1000 - f.draw; out.push(f); f = null; }
    else f.gc += (e.tdur ?? e.dur ?? 0) / 1000;
  }
  return out;
}

/** Örnekleyicinin yığınlarını karelere dağıtır: her karede sürenin yarısından çoğunu taşıyan zincir izlenir. */
function addPaths(frames, prof, ev) {
  const own = ev.find(e => e.name === 'jf:f0'), nodes = new Map(), S = []; let t = 0;
  const mine = new Set(prof.filter(p => p.name === 'Profile' && p.pid === own?.pid && p.tid === own.tid).map(p => p.id)); // işçilerin örnekleri de aynı süreçtedir, düğüm numaraları çakışır
  for (const e of prof.filter(p => p.pid === own?.pid && mine.has(p.id)).sort((a, b) => a.ts - b.ts)) {
    const d = e.args.data || {}, c = d.cpuProfile || {}; if (d.startTime) t = d.startTime;
    for (const n of c.nodes || []) nodes.set(n.id, { name: n.callFrame.functionName || '(adsız)', up: n.parent });
    (c.samples || []).forEach((id, i) => { t += d.timeDeltas[i]; S.push([t, id]); });
  }
  let k = 0; S.sort((a, b) => a[0] - b[0]);
  for (const f of frames) {
    while (k < S.length && S[k][0] < f.ts) k++; const root = { n: 0, kids: new Map() };
    for (let i = k; i < S.length && S[i][0] <= f.end; i++) {
      const chain = []; for (let q = nodes.get(S[i][1]); q; q = nodes.get(q.up)) chain.push(q.name);
      let at = root; at.n++; for (const name of chain.reverse()) { let c = at.kids.get(name); if (!c) at.kids.set(name, c = { n: 0, kids: new Map() }); c.n++; at = c; }
    }
    const names = []; let at = root; for (;;) { let best = null, who = ''; for (const [n, c] of at.kids) if (!best || c.n > best.n) { best = c; who = n; } if (!best || best.n < root.n * 0.45) break; names.push(who); at = best; }
    const cut = names.findIndex(n => n === 'frame'), tail = names.slice(cut + 1).slice(-5); if (tail.length) f.path = `${tail.join(' > ')} %${Math.round(at.n / root.n * 100)}`;
  }
}

/** Dizinin özeti: ortalama, yüzdelikler, en büyük. */
export function summary(list) {
  const a = [...list].sort((x, y) => x - y), q = k => a[Math.min(a.length - 1, Math.floor(a.length * k))].toFixed(2);
  return `ort ${(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2)} p50 ${q(0.5)} p95 ${q(0.95)} p99 ${q(0.99)} en çok ${a[a.length - 1].toFixed(2)}`;
}
