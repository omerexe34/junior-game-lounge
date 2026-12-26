/**
 * Uzun karelerin içi: tarayıcının örnekleyici profili, verilen zaman aralıklarına bölünür. Küçültülmemiş derlemeyle okunur (adlar "dosya.işlev" olur).
 *   const p = await profile(page); … const parts = await p.stop([{ from, to, ... }]);  // from, to: sayfanın performance.now() anları (ms)
 * Döner: her aralık için { ...aralık, all: örneklenen ms, inside: [[işlev, içindekilerle birlikte ms]], chains: [[çağrı zinciri, ms]] }, uzundan kısaya.
 */
export async function profile(page, { interval = 200 } = {}) {
  const cdp = await page.context().newCDPSession(page), start = new Map(); cdp.on('Debugger.scriptParsed', e => start.set(e.scriptId, e.startLine));
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval }); await cdp.send('Profiler.start');
  // Profilin saati ile sayfanınki, bilinen bir anda koşan bir işlevle eşlenir
  const zero = await page.evaluate(() => { const now = window.__v?.real || performance.now.bind(performance); return (function isaretKoy() { const a = now(); while (now() - a < 12); return a; })(); });
  return {
    async stop(ranges) {
      const { profile: q } = await cdp.send('Profiler.stop'), node = new Map(q.nodes.map(n => [n.id, n])), up = new Map(), at = [], files = new Map(); for (const n of q.nodes) for (const c of n.children || []) up.set(c, n.id); let c = q.startTime; for (const d of q.timeDeltas) at.push(c += d);
      await cdp.send('Debugger.enable').catch(() => {});
      for (const id of new Set(q.nodes.map(n => n.callFrame.scriptId))) { const src = (await cdp.send('Debugger.getScriptSource', { scriptId: id }).catch(() => ({}))).scriptSource; if (!(src?.length > 4e5)) continue; let m = ''; files.set(id, src.split('\n').map(l => { const f = /^\s*\/\/ (?:\S*\/)?(?:src|node_modules)\/(\S+)\.js$/.exec(l); if (f) m = f[1].split('/').pop(); return m; })); }
      const name = i => { const f = node.get(i).callFrame, m = files.get(f.scriptId)?.[f.lineNumber - (start.get(f.scriptId) || 0)]; return (m ? m + '.' : '') + (f.functionName || `?${f.lineNumber}`); }, off = at[q.samples.findIndex(i => name(i).endsWith('isaretKoy'))] / 1000 - zero; await cdp.detach();
      return ranges.map(r => {
        const chains = {}, inside = {}; let all = 0; for (let i = 1; i < q.samples.length; i++) {
          const x = at[i] / 1000 - off; if (x < r.from || x > r.to + 0.3) continue; const chain = []; for (let k = q.samples[i]; k; k = up.get(k)) chain.push(name(k)); const d = q.timeDeltas[i] / 1000, own = chain.filter(n => !/^\(root|^exec|^inPage|^\?|onmessage/.test(n));
          all += d; const key = own.slice(0, 7).join('<'); chains[key] = (chains[key] || 0) + d; for (const n of new Set(own)) inside[n] = (inside[n] || 0) + d;
        }
        const top = o => Object.entries(o).sort((a, b) => b[1] - a[1]); return { ...r, all, chains: top(chains), inside: top(inside) };
      });
    },
  };
}
/** Tek satır: süre, içindekilerle en uzun işlevler. */
export const line = (r, n = 10, by = 'inside') => r[by].slice(0, n).map(e => `${e[1].toFixed(1)} ${e[0]}`).join(' | ');
