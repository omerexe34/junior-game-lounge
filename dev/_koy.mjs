// arama sonucunu TOP'a yazar: node _koy.mjs dosya
import fs from 'node:fs'; const j=fs.readFileSync(process.argv[2],'utf8').split('\n').find(l=>l.startsWith('{"hx"')),o=JSON.parse(j),p='src/models/trick-shape.js',f=v=>Array.isArray(v)?'['+v.map(f).join(', ')+']':String(+(+v).toFixed(2)); let s=fs.readFileSync(p,'utf8');
const old=s.match(/, mid: .*\n/)[0];s=s.replace(/export const TOP = .*\n/,'export const TOP = { '+Object.entries(o).map(([k,v])=>`${k}: ${f(v)}`).join(', ')+old); fs.writeFileSync(p,s);
