// node --test tests/once.test.js   — web/once.js: which lines of 補貨 are drawn and what stands in which ［
const test=require("node:test"),A=require("node:assert/strict"),fs=require("fs"),path=require("path");
const once=new Function(fs.readFileSync(path.join(__dirname,"..","web","once.js"),"utf8")+";return once")();
// pallets as strings of letters, the text of the list being the letters in order; → what is drawn, and the brackets
const rows=(P,text)=>[...text].flatMap((l,n)=>{const q=P.map((s,k)=>[s,k]).filter(([s])=>s.includes(l));return (q.length?q:[["",-1]]).map(([,k])=>({l,m:l,n,p:k<0?"":"p"+k,i:""}))});
const show=L=>{const b=[];L.forEach((x,k)=>{for(const [f,t] of x.s||[])b.push(L.slice(k+f,k+t+1).map(y=>y.l).join(""))});return L.map(x=>x.l).join("")+" "+b.join()};
const draw=(P,text,over)=>show(once(rows(P,text),over).L);
test("one line for a product on several pallets",()=>{
 A.equal(draw(["A","A","A"],"A"),"A ");A.equal(draw(["A","A","AB"],"AB"),"AB AB");A.equal(draw(["AB","AB"],"AB"),"AB AB","two alike");A.equal(draw(["AB","ABC"],"ABC"),"ABC ABC","one inside the other");
 A.equal(draw([],"ABC"),"ABC ");A.equal(draw(["AC"],"ABC"),"ACB AC")});
test("in two brackets: once, inside both",()=>{
 A.equal(draw(["AX","XB"],"AXB"),"AXB AX,XB");A.equal(draw(["AX","BX"],"ABX"),"AXB AX,XB");A.equal(draw(["AXY","BXY"],"ABXY"),"AXYB AXY,XYB");A.equal(draw(["AX","XY","YB"],"AXYB"),"AXYB AX,XY,YB");
 A.equal(draw(["AX","BY","XY"],"ABXY"),"AXYB AX,XY,YB","a later pallet joins two")});
test("where no order does it, it is written again, and no pallet is lost",()=>{
 A.equal(draw(["AX","BX","CX"],"ABCX"),"AXBCX AX,XB,CX");
 let seed=7;const rnd=n=>(seed=seed*48271%2147483647)%n;
 for(let k=0;k<3000;k++){const text="ABCDEFGH".slice(0,3+rnd(6)),P=Array.from({length:1+rnd(6)},()=>[...text].filter(()=>rnd(3)===0).join("")).filter(Boolean),L=once(rows(P,text)).L,[seen,b]=show(L).split(" "),B=b.split(",").map(s=>[...s].sort().join(""));
  for(const l of text)A.ok(seen.includes(l),l+" of "+P);for(const s of P)A.ok(s.length<2||B.some(x=>[...s].every(l=>x.includes(l))),s+" of "+P+": "+b);for(const x of B)A.ok(!x||P.some(s=>s===x),x+" is no pallet of "+P);
  for(const x of L)for(const s of x.s||[])A.ok(s[2]<2)}});
test("below 新到貨可能翻 only what says something new",()=>{
 const G=once(rows(["A","BC"],"ABC")).all;A.deepEqual(G,[[0],[1,2]]);A.equal(draw(["A","BC","AD"],"ABCD",G),"AD AD")});
test("split: as it was, every pallet with all of its lines",()=>{A.equal(show(once(rows(["AX","BX","X"],"ABX"),[],true).L),"AXBXX AX,BX")});
