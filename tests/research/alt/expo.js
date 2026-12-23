const fs=require('fs');const {sim,stats,iso}=require('/tmp/research/rot/bt.js');const out={};
for(const lv of ['low','mid','high'])for(const lag of [0,2,3,4,5]){const r=sim({lv},Date.UTC(2017,0,1),undefined,{lag});out[lv+lag]=r.eq.map(([t,v])=>[iso(t),v]);const e=r.eq.filter(x=>x[0]>=Date.UTC(2018,8,1));const s=stats(e);console.log(lv,lag,s.cagr.toFixed(1),s.dd.toFixed(0),e.length&&iso(e[e.length-1][0]))}
fs.writeFileSync('/tmp/research/alt/rot_eq.json',JSON.stringify(out));
