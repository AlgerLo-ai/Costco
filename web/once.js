// Which lines of a 補貨 list are drawn, and which stand together in a ［ (README 「同一個商品只寫一次」). Pure: no page, no data of its own.
// scripts/build_data.py puts it into the pages that ask for it (ONCE).
// Every line once, however many pallets bring it: A = [{l,i,p,m,n}] (n: which line of the text, p: a pallet it comes from, "" =
// none known), over = the lines of the pallets drawn above. A pallet says nothing new, and is left out, when another one holds
// all of its lines. Pallets with a line in common stand as one block, a bracket each: the lines are put so that every pallet's are next
// to each other, and the one in common stands inside both brackets (at most two beside each other). Only where no order
// does that (one product with others on three pallets) it is written again with the next. The first line of a block
// that has brackets carries them: s = [[first line, last line, how far left]], and w = how many lines the block has.
// split: every pallet stands by itself, with all of its lines, as they were drawn before (純補貨).
function once(A,over=[],split=false){
 const at=new Map(),P=new Map(),B=[];
 A.forEach((x,j)=>{const y=at.get(x.n);if(!y)at.set(x.n,{...x});else if(x.i)y.i=x.i;const p=x.p||"-"+j;P.set(p,(P.get(p)||[]).concat(x.n))});
 const all=[...P.values()],sub=(a,b)=>a.every(n=>b.includes(n)),keep=split?all:all.filter((a,j)=>!over.some(b=>sub(a,b))&&!all.some((b,k)=>k!==j&&sub(a,b)&&(b.length>a.length||k<j)));
 const order=S=>{const F=new Map();S.forEach((a,j)=>a.forEach(n=>{const f=F.get(n);if(f)f[1]=j;else F.set(n,[j,j])}));
  const N=[...F.keys()].sort((a,b)=>F.get(a)[0]-F.get(b)[0]||F.get(a)[1]-F.get(b)[1]||a-b),end=[-1,-1],s=[];
  for(const a of S){const q=a.map(n=>N.indexOf(n)),f=Math.min(...q),t=Math.max(...q),far=end.findIndex(e=>e<f);if(t-f+1!==a.length||far<0)return null;end[far]=t;s.push([f,t,far])}
  return {S,N,s}};
 for(const a of keep){const T=split?[]:B.filter(b=>b.N.some(n=>a.includes(n))),rev=S=>S.slice().reverse();let to=null,used=[];
  for(let x=0;x<T.length&&!to;x++)for(let y=x+1;y<T.length&&!to;y++)for(const p of [T[x].S,rev(T[x].S)])for(const q of [T[y].S,rev(T[y].S)])if(!to&&(to=order([...p,a,...q])))used=[T[x],T[y]];
  for(const b of T)for(let k=b.S.length;k>=0&&!to;k--)if(to=order([...b.S.slice(0,k),a,...b.S.slice(k)]))used=[b];
  for(const b of used)B.splice(B.indexOf(b),1);B.push(to||order([a]))}
 const top=b=>Math.min(...b.N);B.sort((a,b)=>top(a)-top(b));
 return {L:[].concat(...B.map(b=>b.N.map((n,j)=>({...at.get(n),...(!j&&b.N.length>1?{s:b.s,w:b.N.length}:{})})))),all}}
