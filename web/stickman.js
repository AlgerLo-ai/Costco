// The stick figure of 尋找 in 貨架 (rack.html). MAN.still = the small one that stands beside what was found, points at it and
// stamps on it; MAN.beat = where in its 2.1 s it is just now, n = a little different for each.
// MAN.play = the run: the 品名 bursts in, its strokes fly apart and join up as the figure, which hops
// on the number of the rack, comes down on the top beam so that the rack jolts and its numbers jump, runs along the beam, flips
// down to the pallet, skids past it, turns and stamps the goods flat, twice. The jolt and the flat letters are only drawn (translate, transform, taken off again by stop). Every frame depends only on the time and on where things are just then,
// so the page may scroll, resize or draw itself anew underneath.
const MAN=(()=>{
const RED="hsl(357,82%,50%)",DARK="hsl(357,85%,28%)",FONT='"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif',PI=Math.PI;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,k)=>a+(b-a)*k,part=(t,a,b)=>clamp((t-a)/(b-a),0,1);
const soft=k=>k*k*(3-2*k),out=k=>1-Math.pow(1-k,3),back=k=>1+2.7*Math.pow(k-1,3)+1.7*Math.pow(k-1,2);
const rnd=n=>{const x=Math.sin(n*127.1+3.7)*43758.5453;return x-Math.floor(x)};

// ---------- the body ----------
// Measured in its own height: x forwards, y up from the ground. A pose says where hip, feet and hands are (hands from the
// shoulder); knees and elbows follow, and a limb that has to reach further gets longer. tall = squash and stretch.
const POSE={hip:[0,.4],lean:0,fa:[.09,0],fb:[-.09,0],ha:[.13,-.26],hb:[-.13,-.26],nod:0,tall:1,turn:0};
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
 const ring=[];for(let i=0;i<=16;i++)ring.push([hd[0]+.13*Math.sin(i*PI/8+PI),hd[1]+.13*Math.cos(i*PI/8+PI)]);
 const ct=Math.cos(p.turn),st=Math.sin(p.turn),mid=hip[1],put=q=>{const x=(q[0])/Math.sqrt(p.tall),y=q[1]*p.tall-mid;return [at[0]+dir*size*(x*ct+y*st),at[1]-size*(mid+y*ct-x*st)]};
 const arm=h=>limb(sh,[sh[0]+h[0],sh[1]+h[1]],.17,h[0]>=0?1:-1);
 return {lines:[ring,[hip,[(hip[0]+neck[0])/2-.02*c,(hip[1]+neck[1])/2],neck],arm(p.hb),limb(hip,p.fb,.21,-1),limb(hip,p.fa,.21,-1),arm(p.ha)].map(l=>l.map(put)),head:put(hd),shoulder:put(sh),up:p.turn*dir,size,dir}}
const run=u=>{   // u counts double steps
 const foot=w=>{w-=Math.floor(w);if(w<.4){return [mix(.3,-.32,w/.4),0]}const k=(w-.4)/.6;return [mix(-.32,.3,soft(k)),.27*Math.sin(PI*Math.pow(k,.8))]};
 const a=Math.cos(2*PI*u-.6),hop=Math.abs(Math.sin(2*PI*u+.6));
 return pose({hip:[0,.34+.07*hop],lean:.42,fa:foot(u),fb:foot(u+.5),ha:[-.24*a+.05,-.1-.06*a*a+(a<0?.12:0)],hb:[.24*a+.05,-.1-.06*a*a+(a>0?.12:0)],nod:-.3,tall:.96+.1*hop})};
const CROUCH=pose({hip:[-.06,.2],lean:.75,fa:[.1,0],fb:[-.1,0],ha:[-.26,.06],hb:[-.3,-.02],tall:.86});
const LEAP=pose({hip:[0,.45],lean:.25,fa:[.2,.2],fb:[-.32,.12],ha:[.2,.3],hb:[-.24,.16],tall:1.12});
const STEP=pose({hip:[-.02,.3],lean:.3,fa:[.02,0],fb:[-.24,.2],ha:[-.24,.12],hb:[.26,.16],tall:.8});
const FALL=pose({hip:[0,.36],lean:.05,fa:[.24,.16],fb:[-.24,.16],ha:[.3,.26],hb:[-.3,.26],nod:.1,tall:1.12});
const SLAM=pose({hip:[0,.15],lean:.35,fa:[.3,0],fb:[-.3,0],ha:[.28,-.24],hb:[-.36,.1],nod:-.2,tall:.72});
const STOMP=pose({hip:[0,.29],lean:.12,fa:[.13,0],fb:[-.13,0],ha:[.22,-.2],hb:[-.22,-.2],nod:.25,tall:.82});   // both feet on the goods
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

// ---------- the run ----------
let now=null,cv=null;
const box=e=>e.getBoundingClientRect();
function stop(){if(!now)return;cancelAnimationFrame(now.id);for(const e of now.moved)e.style.translate=e.style.transform="";cv.remove();cv.width=cv.height=0;now=null}
// o: text; chip() = the number of the rack; open() shows that rack and returns how far it has to slide to the pallet; slide(k)
// does that; up(k) scrolls the page to the top beam and down(k) to the pallet; rack() = [what jolts, its top beam, the numbers on
// it], hide(on) takes the numbers away while they are drawn here; goal() = [the pallet, the line of the product];
// view() = [top, bottom] of what can be seen; done()
function play(o,host){
 stop();cv=document.createElement("canvas");host.after(cv);const g=cv.getContext("2d"),me=now={t0:0,W:0,H:0,k:0,moved:new Set()};
 const size=()=>{const d=Math.min(2,devicePixelRatio||1);if(me.W===innerWidth&&me.H===innerHeight)return;me.W=innerWidth;me.H=innerHeight;cv.width=me.W*d;cv.height=me.H*d;me.d=d};
 size();const [top,low]=o.view(),mid=top+(low-top)*.4,A=letters(o.text,me.W,mid),big=clamp((low-top)*.3,90,170),SIZE=clamp(me.W*.185,62,84);
 const T={burst:.58,join:1.08,jump:1.18,step:1.42,off:1.5,slam:1.76,run:1.97};
 const line=(L,w,c)=>{g.beginPath();for(const P of L){g.moveTo(P[0][0],P[0][1]);for(let i=1;i<P.length;i++)g.lineTo(P[i][0],P[i][1])}g.lineWidth=w;g.strokeStyle=c;g.stroke()};
 const wide=s=>Math.max(4,s*.068);
 function man(p,at,s,dir,mood){
  const b=body(p,at,s,dir),w=wide(s),H=b.lines[0];line(b.lines,w+Math.max(4,w*.9),"#fff");
  g.beginPath();H.forEach((q,i)=>g[i?"lineTo":"moveTo"](q[0],q[1]));g.fillStyle="#fff";g.fill();line(b.lines,w,RED);face(b,w,mood);return b}
 function face(b,w,mood){   // looks where it goes; angry when it points
  const s=b.size,r=s*.13;g.save();g.translate(b.head[0],b.head[1]);g.rotate(b.up);g.scale(b.dir,1);g.fillStyle=g.strokeStyle=DARK;
  for(const x of [.12,.62]){g.beginPath();g.arc(r*x,-r*.02,Math.max(.9,r*.15),0,7);g.fill()}
  g.lineWidth=Math.max(1,w*.42);g.beginPath();
  if(mood==="angry"){g.moveTo(-r*.12,-r*.52);g.lineTo(r*.3,-r*.26);g.moveTo(r*.82,-r*.5);g.lineTo(r*.48,-r*.26);g.moveTo(r*.14,r*.52);g.quadraticCurveTo(r*.36,r*.3,r*.6,r*.52);g.stroke()}
  else{g.arc(r*.36,r*.42,r*(mood==="yell"?.27:.17),0,7);g.fill()}
  g.restore()}
 function dust(x,y,age,dir,n,seed){if(age<0||age>.45)return;const k=age/.45;g.fillStyle=`rgba(150,140,130,${.5*(1-k)})`;
  for(let i=0;i<n;i++){const a=rnd(seed+i),b=rnd(seed+i+50);g.beginPath();g.arc(x+dir*(6+a*34)*out(k),y-2-b*20*out(k),(2+4*b)*(1-k*.4),0,7);g.fill()}}
 function streaks(x,y,s,dir,t,ang){g.save();g.translate(x,y);g.rotate(ang);g.strokeStyle="rgba(200,30,40,.45)";g.lineWidth=2;g.beginPath();
  for(let i=0;i<5;i++){const h=-s*(.12+.18*i),a=rnd(i+Math.floor(t*18)*7),l=s*(.25+.5*a);g.moveTo(-dir*s*(.35+.2*a),h);g.lineTo(-dir*(s*(.35+.2*a)+l),h)}g.stroke();g.restore()}
 const once={},shift=(e,v)=>{me.moved.add(e);e.style.translate=v};
 // the numbers on the beam: up from the place where he lands, one after the other outwards, and a little under his feet
 function numbers(L,frame,x0,t,x){const c=me.look=me.look||(s=>({font:s.fontWeight+" "+s.fontSize+" "+FONT,ink:s.color,back:s.backgroundColor}))(getComputedStyle(L[0]));
  g.textAlign="center";g.textBaseline="middle";g.font=c.font;
  L.forEach((e,i)=>{const b=box(e),X=b.left+b.width/2,Y=b.top+b.height/2;if(X<frame.left+20||X>me.W+10)return;
   const far=Math.abs(X-x0),a=t-far*.0011,k=part(a,0,.3),k2=part(a,.3,.44),h=Math.max(8,19-far*.03),y=h*Math.sin(PI*k)+h*.22*Math.sin(PI*k2)+(x===null?0:6*Math.max(0,1-Math.abs(X-x)/26));
   g.save();g.translate(X,Y-y);g.rotate(Math.sin(2*PI*k)*(rnd(i)<.5?-.5:.5));g.fillStyle=c.back;const w=Math.min(b.width,Math.max(18,g.measureText(e.textContent).width+6));g.fillRect(-w/2,-b.height/2,w,b.height);g.fillStyle=c.ink;g.fillText(e.textContent,0,1);g.restore()})}
 function frame(t){
  size();g.setTransform(me.d,0,0,me.d,0,0);g.clearRect(0,0,me.W,me.H);g.lineCap=g.lineJoin="round";
  const veil=t<T.jump?part(t,0,.12):1-part(t,T.jump,T.step);if(veil){g.fillStyle=`rgba(255,255,255,${.74*veil})`;g.fillRect(0,0,me.W,me.H)}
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
  // 3 it is there: a squat, and a leap to the number of the rack, which gives a little
  const chip=()=>{const b=box(o.chip());return [clamp(b.left+b.width/2,20,me.W-20),b.top+b.height*.8]},c=chip(),d0=c[0]<foot[0]?-1:1,LOW=SIZE*.72;
  if(t<T.jump){const k=part(t,T.join,T.jump);man(blend(cheer,CROUCH,k<.3?-.25*Math.sin(k/.3*PI):back(part(k,.3,1))),foot,big,d0,"");return}
  if(t<T.step){const k=part(t,T.jump,T.step),e=mix(k,soft(k),.5),at=[mix(foot[0],c[0],e),mix(foot[1],c[1],e)-Math.sin(PI*k)*Math.min(40,mid*.2)];
   dust(foot[0],foot[1],t-T.jump,1,6,3);dust(foot[0],foot[1],t-T.jump,-1,6,9);
   man(Object.assign(blend(k<.2?blend(CROUCH,LEAP,k/.2):LEAP,STEP,part(k,.7,1)),{turn:-2*PI*soft(part(k,.1,.85))}),at,mix(big,LOW,out(k)),d0,"yell");return}
  if(!once.open){once.open=true;me.dx=o.open()}
  // where it stops, once the rack has slid all the way: right of the pallet, looking back at it; at the edge of the screen on its left
  let cell,mark,ground,F,D;const side=o.goal(),see=()=>{cell=box(side[0]);mark=box(side[1]);ground=cell.bottom+1;const left=me.dx*(1-me.k),r=cell.right-left+SIZE*.27;[F,D]=r<=me.W-10?[r,-1]:[cell.left-left-SIZE*.27,1]};
  see();
  // l = where he comes down on the beam, with enough of it left to run
  if(!me.plan){const need=me.W*.45;let l=c[0]+(F+me.dx>=c[0]?1:-1)*clamp(Math.abs(F+me.dx-c[0])-need,30,me.W*.2);if(Math.abs(F+me.dx-l)<need)l=F+need<me.W-24?F+need:Math.max(24,F-need);
   me.plan={l,go:Math.sign(F+me.dx-l)||1};T.leave=T.run+clamp(.32+Math.abs(F+me.dx-l)/1300,.46,.72);T.land=T.leave+.2;T.turn=T.land+.26;T.end=T.turn+.84}
  const {l,go}=me.plan,[rack,beam,nums]=o.rack(),floor=()=>box(beam).top+2,dip=v=>shift(o.chip(),v?`0 ${v}px`:"");
  if(t<T.off){const k=part(t,T.step,T.off);dip(4*Math.sin(PI*k*.8));man(Object.assign({},STEP,{tall:.8-.16*Math.sin(PI*k)}),[c[0],c[1]+3*Math.sin(PI*k)],LOW,d0,"yell");return}
  // 4 off it, out of sight, and down on the top beam with all his weight
  if(t<T.slam){const k=part(t,T.off,T.slam);dip(-3*Math.sin(PI*part(k,0,.5)));o.up(soft(part(k,0,.6)));const y1=floor(),y=mix(c[1],y1,k)-4*k*(1-k)*SIZE*1.7,x=mix(c[0],l,out(k));
   g.fillStyle=`rgba(60,20,10,${.4*k})`;g.beginPath();g.ellipse(l,y1+1,SIZE*(.1+.36*k),3.5,0,0,7);g.fill();
   if(k>.55){g.strokeStyle="rgba(214,30,42,.5)";g.lineWidth=2.5;g.beginPath();for(const h of [-.3,-.1,.12,.32]){g.moveTo(x+h*SIZE,y-SIZE*1.1);g.lineTo(x+h*SIZE,y-SIZE*1.9)}g.stroke()}
   man(k<.4?LEAP:FALL,[x,y],SIZE,k<.4?(l<c[0]?-1:1):go,"yell");return}
  if(!once.up){once.up=true;dip(0);o.up(1);o.hide(true)}
  const hit=t-T.slam,jolt=(a,h)=>a>=.42?0:h*Math.exp(-a*8)*Math.cos(a*46);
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
  // 7 back in one leap, with both feet on the goods: flat they are; they spring up, he with them, and flat again
  {const a=t-T.turn,H1=.22,H2=.6,q=side[1].firstElementChild,X=q?mark.left+Math.min(q.offsetWidth,mark.width)/2:mark.left+mark.width/2,foot=mark.bottom-mark.height*.18,h=mark.height*.7;
   const flat=u=>u<0?1:u<.04?mix(1,.2,u/.04):u<.14?.2:1-.8*Math.exp(-(u-.14)*13)*Math.cos((u-.14)*32),v=a<H2?flat(a-H1):flat(a-H2);
   if(q){me.moved.add(q);q.style.transform=`scale(${(1+(1-v)*.3).toFixed(3)},${v.toFixed(3)})`}
   const top=foot-h*v,x0=F+go*SIZE*.95,k=part(a,0,H1),k2=part(a,H1+.15,H2),u=a<H2?a-H1:a-H2,z=SIZE*1.1;
   shift(side[0],u>=0&&u<.42?`0 ${jolt(u,3).toFixed(2)}px`:"");
   if(u>=0&&u<.2){const r=part(u,0,.2);g.strokeStyle=RED;g.lineWidth=2.5;g.beginPath();for(const w of [-1,1])for(const e of [-.1,.35,.8]){const c=w*Math.cos(e),n=-Math.sin(e),d=mark.width*.5+4+18*out(r),l=11*(1-r);g.moveTo(X+c*d,foot+n*d*.7);g.lineTo(X+c*(d+l),foot+n*(d+l)*.7)}g.stroke();
    dust(X+8,foot+3,u,1,7,70);dust(X-8,foot+3,u,-1,7,80)}
   if(a<H1)man(blend(k<.25?blend(SKID,CROUCH,k/.25):blend(CROUCH,LEAP,part(k,.25,.45)),FALL,part(k,.5,.8)),[mix(x0,X,soft(k)),mix(ground,foot-h,k)-Math.sin(PI*k)*SIZE*.55],mix(SIZE,z,k),D,"yell");
   else if(k2>0&&k2<1)man(blend(STOMP,FALL,part(k2,0,.3)),[X,Math.min(top,foot-h*mix(v,1,k2))-4*k2*(1-k2)*SIZE*.5],z,D,"yell");
   else man(Object.assign({},STOMP,{tall:.82-.24*Math.exp(-u*16),ha:[.22,-.2-.03*Math.sin(a*150)]}),[X,top],z,D,"angry")}
  if(t>=T.end){stop();o.done()}}
 const tick=ms=>{if(now!==me)return;if(!me.t0)me.t0=ms;me.id=requestAnimationFrame(tick);frame((ms-me.t0)/1000)};
 me.id=requestAnimationFrame(tick)}

// ---------- the one that stands there ----------
// Drawn twice, first wider and white, so it can be read on any colour. It goes on where it was when the page draws itself anew.
// Its body is as narrow as the gap between two 品名; only the arm reaches over.
const ART='<path d="M9.2 18L11.4 28.4"/><path d="M9.2 18L7.4 23.2L7.4 28.2"/><path class="ft" d="M7.4 28.2L4.8 28.4"/><g class="up"><path d="M9 8.2L9.2 18"/><path d="M9 11L12.2 13.5L9.4 16"/><path class="ar" d="M9 11L1.4 10.2"/><g class="hd"><circle cx="9" cy="5" r="3.2"/><path class="br" d="M6.4 3.8L8.4 4.8"/></g></g>';
const beat=n=>-((Date.now()+n*470)%2100)+"ms";
function still(){
 const s=document.createElementNS("http://www.w3.org/2000/svg","svg");s.setAttribute("class","man");s.setAttribute("viewBox","0 0 14 30");s.setAttribute("aria-hidden","true");
 s.innerHTML=`<g class="wh">${ART}</g><g>${ART}</g>`;return s}
return {play,stop,still,beat,get on(){return !!now}}})();
