// The stick figure of 尋找 in 貨架 (rack.html). MAN.still = the small one that stands beside what was found, points at it and
// stamps on it (the CSS in rack.html moves it).
// MAN.haul = the forklift that brings a pallet to the user, under the window of a product and under 下貨單.
// MAN.play = the run, one of four, never the same twice in a row. Each begins with the 品名: it bursts in, its strokes fly apart
// and join up as the figure. Then
//  0 it leaps out of the screen, comes down on the top beam so that the rack jolts and its numbers jump, runs, flips down, skids
//  1 it climbs down a ladder, slips and lies there   2 it comes down on a snowboard like a falling leaf, turns once round, crashes
//  3 it drives a forklift along the beam the goods stand on, lifts the pallet and drops it back
// and in the end it stamps the goods flat, twice (after a fall: gets up furious first). What moves on the page is only drawn
// (translate, transform, taken off again by stop). Every frame depends only on the time and on where things are just then, so
// the page may scroll, resize or draw itself anew underneath.
const MAN=(()=>{
const RED="hsl(357,82%,50%)",DARK="hsl(357,85%,28%)",FONT='"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif',PI=Math.PI;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,k)=>a+(b-a)*k,part=(t,a,b)=>clamp((t-a)/(b-a),0,1);
const soft=k=>k*k*(3-2*k),out=k=>1-Math.pow(1-k,3),back=k=>1+2.7*Math.pow(k-1,3)+1.7*Math.pow(k-1,2);
const rnd=n=>{const x=Math.sin(n*127.1+3.7)*43758.5453;return x-Math.floor(x)};

// ---------- the body ----------
// Measured in its own height: x forwards, y up from the ground. A pose says where hip, feet and hands are (hands from the
// shoulder); knees and elbows follow, and a limb that has to reach further gets longer. tall = squash and stretch, turn = head over heels, spin = round the upright axis.
const POSE={hip:[0,.4],lean:0,fa:[.09,0],fb:[-.09,0],ha:[.13,-.26],hb:[-.13,-.26],nod:0,tall:1,turn:0,spin:0};
const pose=o=>Object.assign({},POSE,o);
const blend=(a,b,k)=>{const o={};for(const n in a)o[n]=Array.isArray(a[n])?a[n].map((v,i)=>mix(v,b[n][i],k)):mix(a[n],b[n],k);return o};
function limb(a,b,l,side){   // from a to b over a joint, as a curve
 const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||.001,h=d<2*l?Math.sqrt(l*l-d*d/4):0;
 const c=[(a[0]+b[0])/2-dy/d*h*side*1.5,(a[1]+b[1])/2+dx/d*h*side*1.5],P=[];
 for(let i=0;i<=8;i++){const k=i/8,q=1-k;P.push([q*q*a[0]+2*q*k*c[0]+k*k*b[0],q*q*a[1]+2*q*k*c[1]+k*k*b[1]])}
 return P}
// → lines on the screen: head, spine, arms, legs. at = the ground under it, size in px, dir 1 = looks to the right
function body(p,at,size,dir){
 const hip=p.hip,s=Math.sin(p.lean),c=Math.cos(p.lean),neck=[hip[0]+.3*s,hip[1]+.3*c],sh=[hip[0]+.25*s,hip[1]+.25*c],n=p.lean*.6+p.nod,hd=[neck[0]+.13*Math.sin(n),neck[1]+.13*Math.cos(n)];
 const ring=[];for(let i=0;i<=16;i++)ring.push([hd[0],hd[1]+.13*Math.cos(i*PI/8+PI),.13*Math.sin(i*PI/8+PI)]);
 const ct=Math.cos(p.turn),st=Math.sin(p.turn),cs=Math.cos(p.spin),mid=hip[1],put=q=>{const x=(q[0]*cs+(q[2]||0))/Math.sqrt(p.tall),y=q[1]*p.tall-mid;return [at[0]+dir*size*(x*ct+y*st),at[1]-size*(mid+y*ct-x*st)]};
 const arm=h=>limb(sh,[sh[0]+h[0],sh[1]+h[1]],.17,h[0]>=0?1:-1);
 return {lines:[ring,[hip,[(hip[0]+neck[0])/2-.02*c,(hip[1]+neck[1])/2],neck],arm(p.hb),limb(hip,p.fb,.21,-1),limb(hip,p.fa,.21,-1),arm(p.ha)].map(l=>l.map(put)),head:put(hd),shoulder:put(sh),up:p.turn*dir,feet:[put(p.fb),put(p.fa)],cs,size,dir}}
const run=u=>{   // u counts double steps
 const foot=w=>{w-=Math.floor(w);if(w<.4){return [mix(.3,-.32,w/.4),0]}const k=(w-.4)/.6;return [mix(-.32,.3,soft(k)),.27*Math.sin(PI*Math.pow(k,.8))]};
 const a=Math.cos(2*PI*u-.6),hop=Math.abs(Math.sin(2*PI*u+.6));
 return pose({hip:[0,.34+.07*hop],lean:.42,fa:foot(u),fb:foot(u+.5),ha:[-.24*a+.05,-.1-.06*a*a+(a<0?.12:0)],hb:[.24*a+.05,-.1-.06*a*a+(a>0?.12:0)],nod:-.3,tall:.96+.1*hop})};
const CROUCH=pose({hip:[-.06,.2],lean:.75,fa:[.1,0],fb:[-.1,0],ha:[-.26,.06],hb:[-.3,-.02],tall:.86});
const LEAP=pose({hip:[0,.45],lean:.25,fa:[.2,.2],fb:[-.32,.12],ha:[.2,.3],hb:[-.24,.16],tall:1.12});
const FALL=pose({hip:[0,.36],lean:.05,fa:[.24,.16],fb:[-.24,.16],ha:[.3,.26],hb:[-.3,.26],nod:.1,tall:1.12});
const SLAM=pose({hip:[0,.15],lean:.35,fa:[.3,0],fb:[-.3,0],ha:[.28,-.24],hb:[-.36,.1],nod:-.2,tall:.72});
const STOMP=pose({hip:[0,.29],lean:.12,fa:[.13,0],fb:[-.13,0],ha:[.22,-.2],hb:[-.22,-.2],nod:.25,tall:.82});   // both feet on the goods
const FLAT=pose({fa:[.2,.02],fb:[-.1,-.02],ha:[.24,.2],hb:[-.22,.16]});   // lies there, with turn = a quarter
const FURY=pose({hip:[0,.4],lean:.1,fa:[.17,0],fb:[-.17,0],ha:[.25,.13],hb:[-.23,.13],nod:.15,tall:1.04});
const RIDE=pose({hip:[0,.27],lean:.12,fa:[.23,0],fb:[-.23,0],ha:[.31,.06],hb:[-.31,.1],tall:.94});
const SIT=pose({hip:[0,.12],lean:.12,fa:[.3,.02],fb:[.24,.02],ha:[.24,-.08],hb:[.2,-.12],nod:.1});
const climb=u=>{const a=Math.sin(2*PI*u);return pose({hip:[-.02,.36],lean:.04,fa:[.1,.09+.09*a],fb:[-.08,.09-.09*a],ha:[.12,.19-.1*a],hb:[-.09,.19+.1*a],nod:-.1})};
const TUCK=pose({hip:[0,.34],lean:.7,fa:[.16,.16],fb:[.04,.14],ha:[.2,-.12],hb:[.16,-.16],nod:.3,tall:.86});
const SKID=pose({hip:[-.2,.27],lean:-.6,fa:[.26,0],fb:[.14,0],ha:[.3,.12],hb:[-.3,.14],nod:.5,tall:.9});
const cheer=pose({hip:[0,.42],fa:[.16,0],fb:[-.16,0],ha:[.26,.22],hb:[-.26,.22],tall:1.05});

// ---------- the letters ----------
// Drawn once: a picture of each for the shaking, and its strokes (the middle line of what is black, thinned, then followed)
function thin(a,w,h){
 const N=[-w,-w+1,1,w+1,w,w-1,-1,-w-1];
 for(let more=true;more;){more=false;
  for(let step=0;step<2;step++){const del=[];
   for(let y=1;y<h-1;y++)for(let i=y*w+1,e=i+w-2;i<e;i++){if(!a[i])continue;
    let b=0,c=0;for(let k=0;k<8;k++){const v=a[i+N[k]];b+=v;if(!v&&a[i+N[(k+1)%8]])c++}
    if(b<2||b>6||c!==1)continue;
    const n=a[i-w],r=a[i+1],s=a[i+w],l=a[i-1];if(step?n*r*l||n*s*l:n*r*s||r*s*l)continue;
    del.push(i)}
   if(del.length)more=true;for(const i of del)a[i]=0}}}
function follow(a,w){
 const N=[-w,1,w,-1,-w+1,w+1,w-1,-w-1],near=i=>N.map(d=>i+d).filter(j=>a[j]),seen=new Set(),L=[],on=[];
 a.forEach((v,i)=>{if(v)on.push(i)});const node=new Set(on.filter(i=>near(i).length!==2));
 const walk=(i,j)=>{const P=[i];let was=i;for(;;){P.push(j);seen.add(j);if(node.has(j))break;const n=near(j).find(k=>k!==was&&!seen.has(k)&&!(N.indexOf(k-was)>=0))||near(j).find(k=>k!==was&&(!seen.has(k)||node.has(k)));if(n===undefined)break;was=j;j=n}return P};
 for(const i of node)for(const j of near(i))if(!seen.has(j)||node.has(j)&&j>i)L.push(walk(i,j));
 for(const i of on)if(!seen.has(i)&&!node.has(i)){seen.add(i);L.push(walk(i,near(i)[0]))}
 return joined(L.map(P=>P.map(i=>[i%w,Math.floor(i/w)])))}
// Where lines meet, the two that go straight on are one stroke, as it is written; what is left of the thinning is dropped
function joined(L){
 const dir=(P,end)=>{const Q=end?P:P.slice().reverse(),b=Q[Q.length-1],a=Q[Math.max(0,Q.length-7)],d=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [(b[0]-a[0])/d,(b[1]-a[1])/d,b]};   // outwards
 const E=[];L.forEach((P,i)=>{if(P.length>3)for(const e of [0,1])E.push({i,e,d:dir(P,e)})});
 const C=[];for(let m=0;m<E.length;m++)for(let n=m+1;n<E.length;n++){const a=E[m],b=E[n];if(a.i===b.i||Math.abs(a.d[2][0]-b.d[2][0])>2||Math.abs(a.d[2][1]-b.d[2][1])>2)continue;const c=-(a.d[0]*b.d[0]+a.d[1]*b.d[1]);if(c>.72)C.push([c,a,b])}
 for(const [,a,b] of C.sort((x,y)=>y[0]-x[0])){if(a.off||b.off)continue;let A=L[a.i],B=L[b.i];if(A===B)continue;a.off=b.off=true;
  const pa=a.d[2],pb=b.d[2];if(A[A.length-1]!==pa)A=A.slice().reverse();if(B[0]!==pb)B=B.slice().reverse();const J=A.concat(B),was=[L[a.i],L[b.i]];L.forEach((P,i)=>{if(was.indexOf(P)>=0)L[i]=J})}
 L=Array.from(new Set(L));
 return L.filter(P=>P.length>3||L.length<3)}
const lenOf=P=>{let n=0;for(let i=1;i<P.length;i++)n+=Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);return n};
function along(P,a,b,n){   // n points, evenly from a to b (0 to 1) of a line
 const D=[0];for(let i=1;i<P.length;i++)D.push(D[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]));
 const all=D[D.length-1]||1,R=[];for(let k=0,i=1;k<n;k++){const d=all*mix(a,b,k/(n-1));while(i<P.length-1&&D[i]<d)i++;const q=D[i]===D[i-1]?0:clamp((d-D[i-1])/(D[i]-D[i-1]),0,1);R.push([mix(P[i-1][0],P[i][0],q),mix(P[i-1][1],P[i][1],q)])}
 return R}
function letters(text,W,mid){
 const C=Array.from(text),cv=()=>document.createElement("canvas"),m=cv().getContext("2d");m.font="900 100px "+FONT;
 // one line, or two when the 品名 is long; the ！ always ends it
 const wide=L=>L.reduce((n,c)=>n+m.measureText(c).width,0),half=Math.ceil(C.length/2),rows=wide(C)>720?[C.slice(0,half),C.slice(half)]:[C];
 const fs=clamp((W-44)/Math.max(...rows.map(wide))*100,18,112),dpr=Math.min(2,devicePixelRatio||1),G=[],S=[],q=54/fs;
 rows.forEach((L,r)=>{let x=(W-wide(L)*fs/100)/2;
  for(const c of L){const w=m.measureText(c).width*fs/100,cx=x+w/2,cy=mid+(r-(rows.length-1)/2)*fs*1.12;x+=w;if(!c.trim())continue;
   const pic=cv(),e=fs*.75+8;pic.width=pic.height=2*e*dpr;const g=pic.getContext("2d");g.scale(dpr,dpr);g.translate(e,e);g.font=`900 ${fs}px ${FONT}`;g.textAlign="center";g.textBaseline="middle";g.lineJoin="round";
   const d=fs*.055;g.strokeStyle="#fff";g.lineWidth=fs*.17;g.strokeText(c,0,0);g.strokeText(c,d,d);g.fillStyle=DARK;for(let i=4;i;i--)g.fillText(c,d*i/4,d*i/4);g.fillStyle=RED;g.fillText(c,0,0);
   G.push({pic,e,cx,cy,c})}});
 let ink=0,length=0,at=0;const o=cv(),z=o.width=o.height=80,k=o.getContext("2d",{willReadFrequently:true});k.font=`900 ${fs*q}px ${FONT}`;k.textAlign="center";k.textBaseline="middle";
 // the strokes of one letter at a time, while the letters shake, so nothing has to wait for them
 const next=()=>{const L=G[at++];if(!L)return false;k.clearRect(0,0,z,z);k.fillText(L.c,z/2,z/2);
  const px=k.getImageData(0,0,z,z).data,a=new Uint8Array(z*z);let n=0;for(let i=0;i<a.length;i++)if(px[i*4+3]>120&&i%z&&i%z<z-1){a[i]=1;n++}
  ink+=n;thin(a,z,z);for(const P of follow(a,z)){const l=lenOf(P);if(l<2)continue;length+=l;S.push({P:P.map(p=>[L.cx+(p[0]+.5-z/2)/q,L.cy+(p[1]+.5-z/2)/q]),l:l/q,c:at-1})}
  return true};
 const me={G,S,fs,next};
 me.ready=()=>{if(me.wide)return;while(next());
 // enough pieces for every part of the body
 while(S.length&&S.length<14){S.sort((a,b)=>b.l-a.l);const s=S.shift();for(const h of [0,.5])S.push({P:along(s.P,h,h+.5,8),l:s.l/2,c:s.c})}
 for(const s of S){s.P=along(s.P,0,1,10);s.y=s.P.reduce((n,p)=>n+p[1],0)/10}
 // the upper strokes become the head, the lower ones the legs; each part gets as many as it is long
 S.sort((a,b)=>a.y-b.y);const share=[.3,.13,.13,.155,.155,.13];let i=0,sum=0;
 share.forEach((v,n)=>{sum+=v;const end=n===5?S.length:Math.max(i+1,Math.round(sum*S.length)),L=S.slice(i,end);L.forEach((s,k)=>{s.on=n;s.a=k/L.length;s.b=(k+1)/L.length});i=end});
 me.wide=clamp(ink/Math.max(1,length)/q,2,fs*.16)};
 return me}

// ---------- what is drawn in the runs and on the floor ----------
// g = the canvas, SIZE = how tall the figure is
function kit(g,SIZE){
 const line=(L,w,c)=>{g.beginPath();for(const P of L){g.moveTo(P[0][0],P[0][1]);for(let i=1;i<P.length;i++)g.lineTo(P[i][0],P[i][1])}g.lineWidth=w;g.strokeStyle=c;g.stroke()};
 const wide=s=>Math.max(4,s*.068);
 function man(p,at,s,dir,mood){
  const b=body(p,at,s,dir),w=wide(s),H=b.lines[0];line(b.lines,w+Math.max(4,w*.9),"#fff");
  g.beginPath();H.forEach((q,i)=>g[i?"lineTo":"moveTo"](q[0],q[1]));g.fillStyle="#fff";g.fill();line(b.lines,w,RED);face(b,w,mood);return b}
 function face(b,w,mood){   // looks where it goes; angry when it points
  const s=b.size,r=s*.13;if(b.cs<.2)return;g.save();g.translate(b.head[0],b.head[1]);g.rotate(b.up);g.scale(b.dir*b.cs,1);g.fillStyle=g.strokeStyle=DARK;
  for(const x of [.12,.62]){g.beginPath();g.arc(r*x,-r*.02,Math.max(.9,r*.15),0,7);g.fill()}
  g.lineWidth=Math.max(1,w*.42);g.beginPath();
  if(mood==="angry"){g.moveTo(-r*.12,-r*.52);g.lineTo(r*.3,-r*.26);g.moveTo(r*.82,-r*.5);g.lineTo(r*.48,-r*.26);g.moveTo(r*.14,r*.52);g.quadraticCurveTo(r*.36,r*.3,r*.6,r*.52);g.stroke()}
  else{g.arc(r*.36,r*.42,r*(mood==="yell"?.27:.17),0,7);g.fill()}
  g.restore()}
 function dust(x,y,age,dir,n,seed){if(age<0||age>.45)return;const k=age/.45;g.fillStyle=`rgba(150,140,130,${.5*(1-k)})`;
  for(let i=0;i<n;i++){const a=rnd(seed+i),b=rnd(seed+i+50);g.beginPath();g.arc(x+dir*(6+a*34)*out(k),y-2-b*20*out(k),(2+4*b)*(1-k*.4),0,7);g.fill()}}
 function streaks(x,y,s,dir,t,ang){g.save();g.translate(x,y);g.rotate(ang);g.strokeStyle="rgba(200,30,40,.45)";g.lineWidth=2;g.beginPath();
  for(let i=0;i<5;i++){const h=-s*(.12+.18*i),a=rnd(i+Math.floor(t*18)*7),l=s*(.25+.5*a);g.moveTo(-dir*s*(.35+.2*a),h);g.lineTo(-dir*(s*(.35+.2*a)+l),h)}g.stroke();g.restore()}
 const both=(draw,w,c,halo)=>{g.lineWidth=w+halo;g.strokeStyle="#fff";g.beginPath();draw();g.stroke();g.lineWidth=w;g.strokeStyle=c;g.beginPath();draw();g.stroke()};
 // x = the back of its forks on the ground y, d = where it looks; h = how high the forks are; returns the seat
 function truck(x,y,d,h,tilt,t){const S=SIZE*1.25,P=(u,v)=>[-u*S,-v*S],line=(L,w,c,halo)=>both(()=>L.forEach(([u,v],i)=>g[i?"lineTo":"moveTo"](...P(u,v))),w,c,halo);
  g.save();g.translate(x,y);g.scale(d,1);g.rotate(tilt);
  const shape=()=>{g.beginPath();[[.1,.12],[.1,.34],[.3,.34],[.38,.3],[.62,.3],[.68,.5],[.98,.5],[1.02,.12]].forEach(([u,v],i)=>g[i?"lineTo":"moveTo"](...P(u,v)));g.closePath()};
  line([[.16,.3],[.26,1.08],[.86,1.08],[.94,.48]],S*.045,"#39424d",4);
  shape();g.lineWidth=6;g.strokeStyle="#fff";g.stroke();g.fillStyle="#f2a516";g.fill();g.lineWidth=2;g.strokeStyle="#8a5a00";g.stroke();
  line([[.34,.34],[.3,.52]],S*.04,"#39424d",0);
  line([[.03,.04],[.03,1.0]],S*.075,"#39424d",4);
  both(()=>{const k=h/S;g.moveTo(...P(-.02,.3+k));g.lineTo(...P(-.02,.03+k));g.lineTo(...P(-.56,.03+k))},S*.05,"#39424d",3);
  for(const [u,r] of [[.24,.135],[.84,.12]]){const c=P(u,r);g.beginPath();g.arc(c[0],c[1],r*S,0,7);g.fillStyle="#2b3138";g.fill();g.lineWidth=2;g.strokeStyle="#fff";g.stroke();g.lineWidth=2;g.beginPath();for(let i=0;i<3;i++){const a=x/(r*S)*d+i*PI/3;g.moveTo(c[0]-Math.cos(a)*r*S*.55,c[1]-Math.sin(a)*r*S*.55);g.lineTo(c[0]+Math.cos(a)*r*S*.55,c[1]+Math.sin(a)*r*S*.55)}g.stroke()}
  g.restore();const u=-.56*S*d,v=-.36*S;return [x+u*Math.cos(tilt)-v*Math.sin(tilt)*d,y+u*Math.sin(tilt)*d+v]}
 return {line,wide,man,dust,streaks,both,truck}}

// ---------- the run ----------
let now=null,cv=null;
const box=e=>e.getBoundingClientRect();
function stop(){if(!now)return;cancelAnimationFrame(now.id);for(const e of now.moved)e.style.translate=e.style.transform="";cv.remove();cv.width=cv.height=0;now=null}
// o: text; open() shows that rack and returns how far it has to slide to the pallet, and the page to scroll; slide(k), scroll(k)
// do that; up(k) scrolls the page to the top beam and down(k) to the pallet; rack() = [what jolts, its top beam, the numbers on
// it], hide(on) takes the numbers away while they are drawn here; goal() = [the pallet, the line of the product];
// view() = [top, bottom] of what can be seen; done()
let last=-1;
function play(o,host){
 stop();cv=document.createElement("canvas");host.after(cv);const g=cv.getContext("2d"),me=now={t0:0,W:0,H:0,k:0,moved:new Set()},n=last=(L=>L[Math.floor(Math.random()*L.length)])([0,1,2,3].filter(i=>i!==last));
 const size=()=>{const d=Math.min(2,devicePixelRatio||1);if(me.W===innerWidth&&me.H===innerHeight)return;me.W=innerWidth;me.H=innerHeight;cv.width=me.W*d;cv.height=me.H*d;me.d=d};
 size();const [top,low]=o.view(),mid=top+(low-top)*.4,A=letters(o.text,me.W,mid),big=clamp((low-top)*.3,90,170),SIZE=clamp(me.W*.185,62,84);
 const T=Object.assign({burst:.5,join:.9,jump:.98},[{slam:1.28,run:1.45},{on:1.2,slip:1.76,hit:1.96,up:2.08,turn:2.44},
  {a:1.14,b:1.41,c:1.66,hit:2.02,up:2.12,turn:2.46},{on:1.24,stop:1.62,lift:1.68,top:1.9,drop:2.1,hit:2.19,turn:2.34}][n]);T.end=T.turn+.66;
 const {line,wide,man,dust,streaks,both,truck}=kit(g,SIZE);
 const once={},shift=(e,v)=>{me.moved.add(e);e.style.translate=v};
 // the numbers on the beam: up from the place where he lands, one after the other outwards, and a little under his feet
 function numbers(L,frame,x0,t,x){if(!L.length)return;const c=me.look=me.look||(s=>({font:s.fontWeight+" "+s.fontSize+" "+FONT,ink:s.color,back:s.backgroundColor}))(getComputedStyle(L[0]));
  g.textAlign="center";g.textBaseline="middle";g.font=c.font;
  L.forEach((e,i)=>{const b=box(e),X=b.left+b.width/2,Y=b.top+b.height/2;if(X<frame.left+20||X>me.W+10)return;
   const far=Math.abs(X-x0),a=t-far*.0011,k=part(a,0,.3),k2=part(a,.3,.44),h=Math.max(8,19-far*.03),y=h*Math.sin(PI*k)+h*.22*Math.sin(PI*k2)+(x===null?0:6*Math.max(0,1-Math.abs(X-x)/26));
   g.save();g.translate(X,Y-y);g.rotate(Math.sin(2*PI*k)*(rnd(i)<.5?-.5:.5));g.fillStyle=c.back;const w=Math.min(b.width,Math.max(18,g.measureText(e.textContent).width+6));g.fillRect(-w/2,-b.height/2,w,b.height);g.fillStyle=c.ink;g.fillText(e.textContent,0,1);g.restore()})}
 // steam out of both ears, and the cross vein of a comic
 function puffs(h,z,b){for(const w of [-1,1])for(let i=0;i<2;i++){const k=(b*3.4+i*.5)%1;g.fillStyle=`rgba(120,120,125,${.75*(1-k)})`;g.beginPath();g.arc(h[0]+w*(z*.17+z*.3*k),h[1]-z*(.05+.16*k),z*(.035+.055*k),0,7);g.fill()}
  const x=h[0],y=h[1]-z*.27,r=z*.075;g.strokeStyle=RED;g.lineWidth=2.2;g.beginPath();for(const [u,v] of [[1,1],[1,-1],[-1,1],[-1,-1]]){g.moveTo(x+u*r*1.5,y+v*r*.45);g.quadraticCurveTo(x+u*r*.45,y+v*r*.45,x+u*r*.45,y+v*r*1.5)}g.stroke()}
 function ladder(x,y0,y1,a,slip){const w=SIZE*.2;g.save();g.globalAlpha=a;
  both(()=>{for(const s of [-1,1]){g.moveTo(x+s*w,y0);g.lineTo(x+s*w,y1)}for(let y=y1-SIZE*.2,i=0;y>y0+4;y-=SIZE*.24,i++){const b=slip&&Math.abs(y-slip)<SIZE*.13;g.moveTo(x-w,y);g.lineTo(x+w*(b?.1:1),y+(b?SIZE*.13:0))}},Math.max(3,SIZE*.05),"#6b7684",4);g.restore()}
 function board(a,b,ends){   // through both feet, its ends bent up
  const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1,u=dx/l,v=dy/l,e=ends*Math.min(1,l/(SIZE*.3)),s=u<0?-1:1,n=[v*s,-u*s],up=e*.45;
  both(()=>{g.moveTo(a[0]-u*e*1.35+n[0]*up,a[1]-v*e*1.35+n[1]*up);g.quadraticCurveTo(a[0]-u*e*.7,a[1]-v*e*.7,a[0],a[1]);g.lineTo(b[0],b[1]);g.quadraticCurveTo(b[0]+u*e*.7,b[1]+v*e*.7,b[0]+u*e*1.35+n[0]*up,b[1]+v*e*1.35+n[1]*up)},SIZE*.085,"#1c6fc4",4)}
 // Runs 1 to 3. z = what frame() knows: the floor beside the pallet, the fall, the stamping
 function tale(t,foot,z){
  if(me.k<1){me.k=soft(part(t,T.jump,T.jump+.34));o.slide(me.k);o.scroll(me.k)}z.see();
  const {cell,ground:low0,F,D}=z.at(),ground=low0+(me.up||0),X=clamp(F,SIZE*.55,me.W-SIZE*.55),leap=part(t,T.jump,T.on||T.a);
  if(t<T.jump+.45){dust(foot[0],foot[1],t-T.jump,1,6,3);dust(foot[0],foot[1],t-T.jump,-1,6,9)}
  const fly=(to,s,p,dir)=>man(blend(blend(CROUCH,LEAP,part(leap,0,.2)),p,part(leap,.7,1)),[mix(foot[0],to[0],soft(leap)),mix(foot[1],to[1],leap)-Math.sin(PI*leap)*SIZE*.7],mix(big,s,out(leap)),dir,"yell");
  if(n===1){const high=Math.min(ground-8,SIZE*2.9),from=clamp(high-SIZE*.75,SIZE*.9,SIZE*1.75),low=SIZE*.8,rail=ground-high*back(part(t,T.jump,T.jump+.17)),gone=part(t,T.up+.02,T.up+.2),rung=ground-SIZE*.92;
   if(gone<1)ladder(X,rail,ground,1-gone,t>=T.slip?rung:0);
   if(t<T.on){fly([X,ground-from],SIZE,climb(0),D);return}
   if(t<T.slip){const u=part(t,T.on,T.slip)*3,i=Math.min(2,Math.floor(u)),k=i+soft(clamp((u-i)*1.5,0,1));man(climb(k/2),[X,ground-mix(from,low,k/3)],SIZE,D,"");return}
   if(t<T.hit){const k=part(t,T.slip,T.hit),p=blend(climb(1.5),FALL,part(k,0,.3)),q=part(k,.25,1);p.turn=-PI/2*soft(q);man(p,[X,mix(ground-low,ground+SIZE*.33,q*q)],SIZE,D,"yell");
    g.strokeStyle=RED;g.lineWidth=3;g.beginPath();for(const w of [-.5,0,.5]){g.moveTo(X+w*SIZE*.5,ground-low-SIZE*1.05);g.lineTo(X+w*SIZE*.8,ground-low-SIZE*1.28)}g.stroke();return}
   if(t<T.turn){z.fell(X,D,-1);return}}
  if(n===2){const s=X>me.W/2?-1:1,A=me.W*.29,y0=Math.min(SIZE*1.2,ground-SIZE*.3),Y=k=>mix(y0,ground,k),L=[[me.W/2+s*A,Y(0)],[me.W/2-s*A,Y(.34)],[me.W/2+s*A*.9,Y(.62)],[X,ground]],C=[T.a,T.b,T.c,T.hit];
   // like a leaf: down in a bow, up a little at each end, always the same edge downhill
   const pos=t=>{const i=t<T.b?0:t<T.c?1:2,k=part(t,C[i],C[i+1]),e=i<2?soft(k):k,w=Math.sign(L[i+1][0]-L[i][0]);
    return {i,k,x:mix(L[i][0],L[i+1][0],e),y:mix(L[i][1],L[i+1][1],i<2?k:k*k)+(i<2?Math.sin(PI*k)*SIZE*.28:-Math.sin(PI*k)*SIZE*.55),tilt:i<2?w*.42*Math.cos(PI*k):0}};
   const ride=(q,p,at,size,dir)=>{const b=body(p,at,size,dir);man(p,at,size,dir,"yell");board(b.feet[0],b.feet[1],size*.22)};
   if(t<T.a){const k=leap,at=[mix(foot[0],L[0][0],soft(k)),mix(foot[1],L[0][1],k)-Math.sin(PI*k)*SIZE*.35],p=blend(CROUCH,RIDE,part(k,0,.4));p.turn=-s*.42*soft(k)*1;ride(0,p,at,mix(big,SIZE,out(k)),1);return}
   if(t<T.hit){const q=pos(t),p=Object.assign({},RIDE);
    const P=[];for(let u=0;u<=.3;u+=.015)if(t-u>T.a&&t-u<T.c)P.push(u);
    for(let i=1;i<P.length;i++){const a=pos(t-P[i-1]),b=pos(t-P[i]);g.strokeStyle=`rgba(120,180,225,${.6*(1-P[i]/.3)})`;g.lineWidth=SIZE*.11*(1-P[i]/.4);g.beginPath();g.moveTo(a.x,a.y+3);g.lineTo(b.x,b.y+3);g.stroke()}
    if(q.i<2){const w=Math.sign(L[q.i+1][0]-L[q.i][0]);g.fillStyle="rgba(140,195,235,.9)";for(let i=0;i<12;i++){const a=(t*3.2+rnd(i))%1,e=rnd(i+30);g.beginPath();g.arc(q.x-w*(SIZE*(.1+.75*a*e)),q.y+4+a*SIZE*(.12+.3*rnd(i+60)),(1.5+3.2*rnd(i+90))*(1-a*.6),0,7);g.fill()}
     p.turn=q.tilt;p.ha=[.31,.06+w*.12];p.hb=[-.31,.1-w*.12]}
    else{const k=part(q.k,.04,.84);p.spin=2*PI*k;p.hip=[0,.27+.06*Math.sin(PI*q.k)];p.ha=[.2,.2];p.hb=[-.2,.2];
     g.strokeStyle="rgba(214,30,42,.55)";g.lineWidth=2.5;for(const h of [.2,.55]){const a=2*PI*k;g.beginPath();g.ellipse(q.x,q.y-SIZE*h,SIZE*.42,SIZE*.1,0,a-2.2,a);g.stroke()}
     if(q.k>.84)p.turn=PI/2*.35*part(q.k,.84,1)}
    ride(q,p,[q.x,q.y-2],SIZE,1);return}
   // the board goes its own way
   const a=t-T.hit;if(a<.42){const c=[X-s*a*SIZE*3.4,ground-SIZE*.2-SIZE*(5*a-11*a*a)],e=-s*a*17,l=SIZE*.23;g.save();g.globalAlpha=1-part(a,.3,.42);board([c[0]-Math.cos(e)*l,c[1]-Math.sin(e)*l],[c[0]+Math.cos(e)*l,c[1]+Math.sin(e)*l],SIZE*.2);g.restore()}
   if(t<T.turn){z.fell(X,1,1);return}}
  if(n===3){const cx=cell.left+cell.width/2-me.dx*(1-me.k),d=cx<me.W/2?-1:1,edge=cx-d*(cell.width/2+4),S=SIZE*1.25,far=d<0?me.W+S*.65:-S*.65,a=t-T.stop;
   const k=part(t,T.jump-.06,T.stop),leave=Math.max(0,t-T.turn-.06),x=mix(far,edge,1-Math.pow(1-k,1.7))-d*leave*leave*SIZE*16;
   const up=t<T.lift?0:t<T.drop?SIZE*.42*back(part(t,T.lift,T.top)):SIZE*.42*(1-Math.pow(part(t,T.drop,T.hit),2)),hold=t>T.lift&&t<T.drop?Math.sin(t*55)*.7:0;
   const tilt=a<0?-d*.03*Math.sin(t*40)*(1-k):d*(.09*Math.exp(-a*11)*Math.cos(a*30)+.02*up/SIZE);
   me.up=up;shift(z.cellEl,up||t>=T.hit&&t<T.turn?`${hold.toFixed(2)}px ${(t<T.hit?-up:z.jolt(t-T.hit,5)).toFixed(2)}px`:"");if(t>=T.hit)z.shiftRack(t-T.hit,5);
   // the load, so it reads as one thing: its frame and a wooden pallet under it
   const wood=a<0?0:1-part(t,T.hit+.05,T.hit+.2);if(wood){const c=z.cellEl.getBoundingClientRect(),y=c.bottom;g.save();g.globalAlpha=wood*part(a,0,.05);g.lineWidth=2.5;g.strokeStyle="#8a5a2b";g.strokeRect(c.left+1,c.top+1,c.width-2,c.height-2);
    g.fillStyle="#fff";g.fillRect(c.left-4,y-11,c.width+8,13);g.fillStyle="#b9804a";g.fillRect(c.left-2,y-9,c.width+4,4);g.fillRect(c.left-2,y-2,c.width+4,2.5);for(const u of [0,.43,.86])g.fillRect(c.left-2+(c.width+4)*u,y-6,(c.width+4)*.14,5);g.restore()}
   if(up){g.fillStyle="rgba(60,20,10,.28)";g.beginPath();g.ellipse(cell.left+cell.width/2,ground+1,cell.width*.46,3,0,0,7);g.fill()}
   if(k<1){streaks(x-d*S*.6,ground,S*.8,d,t,0);for(let i=0;i<3;i++)dust(x-d*S*(1+.2*i),ground,.08+i*.1,-d,3,Math.floor(t*16)*5+i)}
   if(a>=0){dust(x-d*S*.3,ground,a,d,8,300)}
   if(t>=T.hit){dust(cell.left+4,ground,t-T.hit,-1,10,330);dust(cell.right-4,ground,t-T.hit,1,10,360);
    const r=part(t,T.hit,T.hit+.2);if(r<1){g.strokeStyle=RED;g.lineWidth=2.5;g.beginPath();for(const w of [-1,1])for(const e of [.1,.5]){const c=w*Math.cos(e),n=-Math.sin(e),q=cell.width*.5+5+16*out(r),l=11*(1-r),m=cell.left+cell.width/2;g.moveTo(m+c*q,ground+n*q);g.lineTo(m+c*(q+l),ground+n*(q+l))}g.stroke()}}
   const seat=[x-d*S*.56,ground-S*.36],M=SIZE*.92,bump=t<T.on?0:3*Math.exp(-(t-T.on)*14);
   const p=Object.assign({},SIT);if(t>=T.on){p.tall=1-.25*Math.exp(-(t-T.on)*12);if(a>0)p.lean=.12+.3*Math.exp(-a*9);if(up)p.nod=-.45}
   if(t<T.on){truck(x,ground,d,0,tilt,t);fly([seat[0],seat[1]-0],M,SIT,d);return}
   if(t<T.turn){man(p,[seat[0],seat[1]+SIZE*.06+bump],M,d,t<T.lift?"yell":t<T.hit?"":"yell");truck(x,ground+bump*.5,d,up,tilt,t);return}
   truck(x,ground,d,0,-d*.05,t);me.off=me.off||seat}
  z.stamp(t-T.turn,n===3?me.off:[X,ground],n===3?CROUCH:FURY);
  if(t>=T.end){stop();o.done()}}
 function frame(t){
  size();g.setTransform(me.d,0,0,me.d,0,0);g.clearRect(0,0,me.W,me.H);g.lineCap=g.lineJoin="round";
  const veil=t<T.jump?part(t,0,.12):1-part(t,T.jump,T.jump+.22);if(veil){g.fillStyle=`rgba(255,255,255,${.74*veil})`;g.fillRect(0,0,me.W,me.H)}
  // 1 the letters: each bursts in, then all shake, more and more
  const shake=c=>{const f=Math.floor(t*30)+c.i*17,a=A.fs*(.035+.06*part(t,.2,T.burst));return [(rnd(f)-.5)*2*a,(rnd(f+500)-.5)*2*a,(rnd(f+900)-.5)*.34,1+(rnd(f+300)-.5)*.16]};
  A.G.forEach((c,i)=>{c.i=i;c.s=shake(c)});
  if(t<T.burst){if(t>.06)A.next();A.G.forEach((c,i)=>{const d=i*Math.min(.035,.24/A.G.length),k=part(t,d,d+.2);if(!k)return;const z=mix(2.6,1,back(k))*c.s[3];
   g.save();g.globalAlpha=Math.min(1,k*3);g.translate(c.cx+c.s[0],c.cy+c.s[1]);g.rotate(c.s[2]);g.scale(z,z);g.drawImage(c.pic,-c.e,-c.e,2*c.e,2*c.e);g.restore()});return}
  const foot=[me.W/2,mid+big*.5];
  // 2 the strokes themselves fly apart, turn, and join up as the figure
  if(t<T.join){A.ready();
   const k0=part(t,T.burst,T.join),B=body(cheer,foot,big,1),L=A.S.map((s,i)=>{const del=.3*rnd(i),k=clamp((k0*1.02-del)/(1-.3),0,1),e=soft(k),to=along(B.lines[s.on],s.a,s.b,10),c=A.G[s.c];
     const from=k<.02?s.P.map(p=>{const x=p[0]-c.cx,y=p[1]-c.cy,a=c.s[2]*(1-k0),n=Math.cos(a),m=Math.sin(a);return [c.cx+c.s[0]+x*n-y*m,c.cy+c.s[1]+x*m+y*n]}):s.P;
     const mean=P=>[P.reduce((n,p)=>n+p[0],0)/10,P.reduce((n,p)=>n+p[1],0)/10],a=mean(from),b=mean(to),turn=(rnd(i+40)<.5?-1:1)*2*PI*e,n=Math.cos(turn),m=Math.sin(turn),far=Math.sin(PI*e),ang=rnd(i+80)*2*PI,r=A.fs*(.35+.75*rnd(i+120));
     const x=mix(a[0],b[0],e)+Math.cos(ang)*r*far,y=mix(a[1],b[1],e)+Math.sin(ang)*r*far*.8-far*A.fs*.25;
     return to.map((q,j)=>{const u=mix(from[j][0]-a[0],q[0]-b[0],e),v=mix(from[j][1]-a[1],q[1]-b[1],e);return [x+u*n-v*m,y+u*m+v*n]})});
   const w=mix(A.wide,wide(big),soft(k0));line(L,w+7,"#fff");line(L,w,RED);return}
  // 3 it is there: a squat, and up with all it has
  if(t<T.jump){const k=part(t,T.join,T.jump);man(blend(cheer,CROUCH,k<.3?-.25*Math.sin(k/.3*PI):back(part(k,.3,1))),foot,big,1,"");return}
  if(!once.open){once.open=true;[me.dx,me.dy]=o.open()}
  // where it stops, once the rack has slid all the way: right of the pallet, looking back at it; at the edge of the screen on its left
  let cell,mark,ground,F,D;const side=o.goal(),see=()=>{cell=box(side[0]);mark=box(side[1]);ground=cell.bottom+1-(n?me.dy*(1-me.k):0);const left=me.dx*(1-me.k),r=cell.right-left+SIZE*.27;[F,D]=r<=me.W-10?[r,-1]:[cell.left-left-SIZE*.27,1]};
  see();
  const jolt=(a,h)=>a<0||a>=.42?0:h*Math.exp(-a*8)*Math.cos(a*46);
  const shiftRack=(a,h)=>shift(o.rack()[0],a>=0&&a<.42?`0 ${jolt(a,h).toFixed(2)}px`:"");
  // the end: in one leap from there with both feet on the goods: flat they are; they spring up, he with them, and flat again
  const stamp=(a,[x0,y0],was)=>{const H1=.17,H2=.46,q=side[1].firstElementChild,X=q?mark.left+Math.min(q.offsetWidth,mark.width)/2:mark.left+mark.width/2,foot=mark.bottom-mark.height*.18,h=mark.height*.7;
   const flat=u=>u<0?1:u<.04?mix(1,.2,u/.04):u<.12?.2:1-.8*Math.exp(-(u-.12)*15)*Math.cos((u-.12)*36),v=a<H2?flat(a-H1):flat(a-H2);
   if(q){me.moved.add(q);q.style.transform=`scale(${(1+(1-v)*.3).toFixed(3)},${v.toFixed(3)})`}
   const top=foot-h*v,k=part(a,0,H1),k2=part(a,H1+.12,H2),u=a<H2?a-H1:a-H2,z=SIZE*1.1;
   shift(side[0],u>=0&&u<.42?`0 ${jolt(u,3).toFixed(2)}px`:"");
   if(u>=0&&u<.2){const r=part(u,0,.2);g.strokeStyle=RED;g.lineWidth=2.5;g.beginPath();for(const w of [-1,1])for(const e of [-.1,.35,.8]){const c=w*Math.cos(e),n=-Math.sin(e),d=mark.width*.5+4+18*out(r),l=11*(1-r);g.moveTo(X+c*d,foot+n*d*.7);g.lineTo(X+c*(d+l),foot+n*(d+l)*.7)}g.stroke();
    dust(X+8,foot+3,u,1,7,70);dust(X-8,foot+3,u,-1,7,80)}
   if(a<H1)man(blend(k<.25?blend(was,CROUCH,k/.25):blend(CROUCH,LEAP,part(k,.25,.45)),FALL,part(k,.5,.8)),[mix(x0,X,soft(k)),mix(y0,foot-h,k)-Math.sin(PI*k)*SIZE*.55],mix(SIZE,z,k),D,"yell");
   else if(k2>0&&k2<1)man(blend(STOMP,FALL,part(k2,0,.3)),[X,Math.min(top,foot-h*mix(v,1,k2))-4*k2*(1-k2)*SIZE*.5],z,D,"yell");
   else man(Object.assign({},STOMP,{tall:.82-.24*Math.exp(-u*16),ha:[.22,-.2-.03*Math.sin(a*150)]}),[X,top],z,D,"angry")};
  // flat on the floor beside the goods, and up again, furious. dir = where it was looking, way 1 = on its face, -1 = on its back
  const fell=(X,dir,way)=>{const a=t-T.hit,k=part(t,T.up,T.up+.13),b=t-T.up-.1,q=way*PI/2*(1-back(k));shiftRack(a,6);
   if(a<.22){const r=part(a,0,.22);g.strokeStyle=RED;g.lineWidth=3;g.beginPath();for(let i=0;i<7;i++){const e=PI*(i+.5)/7,c=Math.cos(e),n=-Math.sin(e),d=SIZE*(.5+.3*out(r)),l=13*(1-r);g.moveTo(X+c*d,ground+n*d*.8);g.lineTo(X+c*(d+l),ground+n*(d+l)*.8)}g.stroke()}
   dust(X+16,ground,a,1,11,210);dust(X-16,ground,a,-1,11,240);
   const p=blend(FLAT,FURY,soft(k)),shake=b>0?Math.sin(t*75):0,z=SIZE*(1+.2*(b>0?1:0)*back(part(b,0,.1)));
   p.turn=q;if(b>0){p.ha=[.25,.13+.05*shake];p.hb=[-.23,.13-.05*shake]}
   const m=man(p,[X+(b>0?shake*1.5:0),ground+SIZE*.33*(1-k)*(1+.12*Math.exp(-a*20))],z,k<.5?dir:D,b>0?"angry":"yell");
   if(b>0)puffs(m.head,z,b)};
  if(n){tale(t,foot,{see,stamp,fell,jolt,shiftRack,at:()=>({cell,mark,ground,F,D}),cellEl:side[0]});return}
  // l = where he comes down on the beam, with enough of it left to run
  if(!me.plan){const need=me.W*.45;let l=foot[0]+(F+me.dx>=foot[0]?1:-1)*clamp(Math.abs(F+me.dx-foot[0])-need,30,me.W*.2);if(Math.abs(F+me.dx-l)<need)l=F+need<me.W-24?F+need:Math.max(24,F-need);
   me.plan={l,go:Math.sign(F+me.dx-l)||1};T.leave=T.run+clamp(.26+Math.abs(F+me.dx-l)/1700,.36,.56);T.land=T.leave+.18;T.turn=T.land+.2;T.end=T.turn+.66}
  const {l,go}=me.plan,[rack,beam,nums]=o.rack(),floor=()=>box(beam).top+2;
  // 4 out of sight, and down on the top beam with all its weight
  if(t<T.slam){const k=part(t,T.jump,T.slam);o.up(soft(part(k,0,.6)));const y1=floor(),y=mix(foot[1],y1,k)-4*k*(1-k)*((foot[1]+y1)/2+12),x=mix(foot[0],l,soft(k));
   dust(foot[0],foot[1],t-T.jump,1,6,3);dust(foot[0],foot[1],t-T.jump,-1,6,9);
   g.fillStyle=`rgba(60,20,10,${.4*k})`;g.beginPath();g.ellipse(l,y1+1,SIZE*(.1+.36*k),3.5,0,0,7);g.fill();
   if(k>.55){g.strokeStyle="rgba(214,30,42,.5)";g.lineWidth=2.5;g.beginPath();for(const h of [-.3,-.1,.12,.32]){g.moveTo(x+h*SIZE,y-SIZE*1.1);g.lineTo(x+h*SIZE,y-SIZE*1.9)}g.stroke()}
   man(k<.5?blend(CROUCH,LEAP,part(k,0,.15)):FALL,[x,y],mix(big,SIZE,part(k,.1,.5)),k<.5?(l<foot[0]?-1:1):go,"yell");return}
  if(!once.up){once.up=true;o.up(1);o.hide(true)}
  const hit=t-T.slam;
  if(t<T.land)shift(rack,hit<.42?`0 ${jolt(hit,8).toFixed(2)}px`:"");
  const strip=box(beam),over=x=>numbers(nums,{left:Math.max(0,strip.left)},l,hit,x);
  if(t<T.run){const k=part(t,T.slam,T.run),y=floor();over(null);
   g.strokeStyle=RED;g.lineWidth=3;g.beginPath();if(k<.7)for(let i=0;i<7;i++){const a=PI*(i+.5)/7,r=SIZE*(.42+.9*out(k)),q=r+SIZE*.26*(1-k),u=Math.cos(a),v=Math.sin(a)*.8;g.moveTo(l+u*r,y+4+v*r);g.lineTo(l+u*q,y+4+v*q)}g.stroke();
   dust(l+8,y+4,hit,1,10,100);dust(l-8,y+4,hit,-1,10,130);
   man(Object.assign({},SLAM,{tall:.72-.24*Math.exp(-k*5)*Math.cos(k*16),ha:[.28,-.24-.03*Math.sin(k*30)]}),[l,y],SIZE*1.2,go,"yell");return}
  // 5 along the beam, the rack sliding by underneath
  const from=F+go*(SIZE*.35-46);
  if(t<T.leave){const k=part(t,T.run,T.leave),e=mix(k,soft(k),.45),a=t-T.run;o.slide(me.k=e);see();const X=mix(l,from,e),y=floor(),pop=part(k,0,.2),p=run(a*4.6),z=mix(SIZE*1.2,Math.min(SIZE,Math.max(44,y)),out(pop));over(X);
   dust(l,y,a,-go,7,20);for(let i=1;i<4;i++)if(a-i*.11>0)dust(X-go*(8+i*16),y,.1+i*.08,-go,2,Math.floor(a/.11-i)*9);
   streaks(X,y,z,go,t,0);man(pop<1?blend(SLAM,p,pop):p,[X,y],z,go,"yell");return}
  if(!once.off){once.off=true;o.slide(me.k=1);o.hide(false)}
  // 6 a somersault down to the floor of the pallet
  if(t<T.land){const k=part(t,T.leave,T.land),y0=floor(),z0=Math.min(SIZE,Math.max(44,y0));o.down(k);see();const x=mix(from,F+go*SIZE*.35,k),y=mix(y0,ground,k*k)-Math.sin(PI*k)*14*(1-k);
   man(Object.assign(blend(k<.25?blend(run((T.leave-T.run)*4.6),TUCK,k/.25):TUCK,SKID,part(k,.75,1)),{turn:2*PI*soft(k)}),[x,y],mix(z0,SIZE,k),go,"yell");return}
  if(!once.down){once.down=true;o.down(1)}
  shift(rack,t-T.land<.3?`0 ${jolt(t-T.land,3).toFixed(2)}px`:"");see();
  // heels in, past the pallet, and back
  if(t<T.turn){const a=t-T.land,k=part(t,T.land,T.turn),x=F+go*SIZE*(.35+.6*out(k));dust(F+go*SIZE*.35,ground,a,-go,7,40);dust(x+go*14,ground,a*.9,go,9,60);dust(x+go*8,ground,.16+.1*k,go,4,Math.floor(t*30));
   man(Object.assign({},SKID,{tall:.9-.25*Math.exp(-k*7),turn:.06*Math.sin(t*70)}),[x,ground],SIZE,go,"yell");return}
  stamp(t-T.turn,[F+go*SIZE*.95,ground],SKID);
  if(t>=T.end){stop();o.done()}}
 const tick=ms=>{if(now!==me)return;if(!me.t0)me.t0=ms;me.id=requestAnimationFrame(tick);frame((ms-me.t0)/1000)};
 me.id=requestAnimationFrame(tick)}

// ---------- the forklift of the floor (yard in rack.html) ----------
// It brings one pallet, load (an element that stands in its place already), in from the right, puts it down and backs out again,
// half a second in all. at() = the place, on the screen. HAUL: when it stands, when the pallet is down, when it is gone, in the
// time the moves were made for (2.4 s); fast = how much faster it runs.
const HAUL={stop:1.05,down:1.35,back:1.5,end:2.4,fast:4.8};
const away=t=>{const k=part(t,HAUL.back,HAUL.end);return k*k*(1.6-.6*k)};   // how far it has backed out, 0 to 1
function haul(o,host){
 stop();cv=document.createElement("canvas");cv.className="haul";host.after(cv);const g=cv.getContext("2d"),me=now={t0:0,moved:new Set([o.load])},d=Math.min(2,devicePixelRatio||1),W=innerWidth,H=innerHeight;
 cv.width=W*d;cv.height=H*d;g.setTransform(d,0,0,d,0,0);g.lineCap=g.lineJoin="round";
 const S=clamp(o.at().height*.6,76,104),SIZE=S/1.25,{man,dust,streaks,truck}=kit(g,SIZE),UP=S*.13;
 const frame=t=>{
  g.clearRect(0,0,W,H);const r=o.at(),ground=r.bottom,far=W-r.left+12,k=part(t,0,HAUL.stop),a=t-HAUL.stop,off=far*Math.pow(1-k,1.8),low=part(t,HAUL.stop+.08,HAUL.down);
  const up=UP*(1-low*low),x=r.right+3+off+(W-r.right+S*.7)*away(t),hit=t-HAUL.down,moving=k<1||t>HAUL.back;
  const rock=a<0?.02*Math.sin(t*38)*(1-k):-.07*Math.exp(-a*9)*Math.cos(a*26);
  o.load.style.translate=t<HAUL.down?`${off.toFixed(1)}px ${(-up+(k<1?Math.sin(t*44)*.8:0)).toFixed(1)}px`:"";
  o.load.style.transform=hit>0&&hit<.3?`scale(${(1+.05*Math.exp(-hit*12)*Math.cos(hit*30)).toFixed(3)},${(1-.09*Math.exp(-hit*12)*Math.cos(hit*30)).toFixed(3)})`:"";
  if(k<1){streaks(x+S*.6,ground,SIZE*.8,-1,t,0);for(let i=0;i<3;i++)dust(x+S*(.9+.2*i),ground,.08+i*.1,1,3,Math.floor(t*16)*5+i)}
  if(a>0)dust(x-S*.2,ground,a,-1,8,300);
  dust(r.left+4,ground,hit,-1,9,330);dust(r.right-4,ground,hit,1,9,360);
  const p=Object.assign({},SIT);if(a>0)p.lean=.12+.3*Math.exp(-a*8);if(t>HAUL.down){p.ha=[.2,.3+.05*Math.sin(t*22)];p.nod=-.1}   // done: it waves
  man(p,[x+S*.56,ground-S*.36+SIZE*.06+(moving?Math.sin(t*40)*.8:0)],SIZE*.92,-1,k<1?"yell":"");truck(x,ground,-1,up+S*.02,rock,t)};
 const tick=ms=>{if(now!==me)return;if(!me.t0)me.t0=ms;const t=(ms-me.t0)/1000*HAUL.fast;if(t>=HAUL.end||!o.load.isConnected){stop();o.done();return}me.id=requestAnimationFrame(tick);frame(t)};
 frame(0);me.id=requestAnimationFrame(tick)}

// ---------- the one that stands there ----------
// Drawn twice, first wider and white, so it can be read on any colour. 
// Its body is as narrow as the gap between two 品名; only the arm reaches over.
// p0 to p5 are its legs: standing, squatting (a1), kicking and holding the sore foot (a2, with its arms and the pain over its head), half up and
// pushing (a1). h1 and h2 are both arms, from the shoulder at 0 0, for the lifting; sw1 its sweat.
const ART='<g class="p0"><path d="M9.2 18L11.4 28.4"/><path d="M9.2 18L7.4 23.2L7.4 28.2"/><path class="ft" d="M7.4 28.2L4.8 28.4"/></g><path class="p1" d="M9.2 23L4.6 23.4L6.6 28.4M9.2 23L6.8 25.2L11 28.4"/><path class="p2" d="M9.2 18L11 28.4M9.2 18L1 13.6L1.8 11"/>'
 +'<g class="up"><path d="M9 8.2L9.2 18"/><path class="hp" d="M9 11L12.2 13.5L9.4 16"/><path class="ar" d="M9 11L1.4 10.2"/><g class="hd"><circle cx="9" cy="5" r="3.2"/><path class="br" d="M6.4 3.8L8.4 4.8"/></g></g>'
 +'<path class="p3" d="M9.2 18L10 28.4M9.2 18L3.4 16.4L5.6 22.6M9 11L4.4 14L5.4 21M5 -.6L3.4 -2.6M8.4 -1.4L8.4 -4M12 -.6L13.6 -2.6"/>'
 +'<path class="p4" d="M9.2 21L5 23.6L6.4 28.4M9.2 21L8.6 24.8L12 28.4"/><path class="p5" d="M9.2 18L4.4 21.6L4.4 28.4M9.2 18L16 28.4"/><path class="h2" d="M0 0L-10 0"/><path class="h1" d="M0 0L-10 0"/><path class="sw1" d="M14.6 6L16.8 5M14.6 9.4L17 10"/>';
function still(){
 const s=document.createElementNS("http://www.w3.org/2000/svg","svg");s.setAttribute("class","man");s.setAttribute("viewBox","0 0 14 30");s.setAttribute("aria-hidden","true");
 s.innerHTML=`<g class="wh">${ART}</g><g>${ART}</g>`;return s}
return {play,haul,HAUL,stop,still,get on(){return !!now}}})();
