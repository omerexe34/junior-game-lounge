import { render } from './audio-engine.js';
export default async function () { for (const [n, s, f, o] of [['bos', 0.5, (t, P) => { P.speed = 0; }], ['parke', 1, (t, P) => { P.speed = 8; }]]) { const t = performance.now(), r = await render(s, f, o); console.log(n, r.pk.toFixed(3), r.rms.toFixed(1), 'bad', r.bad, 'ms', Math.round(performance.now() - t)); } }
