// The stick figure of 尋找 in 貨架 (rack.html). MAN.still = the small one that stands beside what was found and points at it.
// MAN.play = the run: the 品名 bursts in, its strokes fly apart and join up as the figure, which leaps to the number of the rack,
// slides down from it, runs to the pallet and points. Every frame depends only on the time and on where things are just then,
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
const HANG=pose({hip:[0,.42],lean:0,fa:[.1,.02],fb:[-.05,0],ha:[.06,.36],hb:[-.06,.36],nod:-.35,tall:1.1});
const SLIDE=pose({hip:[0,.12],lean:-.55,fa:[.42,.12],fb:[.38,.02],ha:[-.12,.34],hb:[.16,.33],nod:.35,tall:1});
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
function stop(){if(!now)return;cancelAnimationFrame(now.id);cv.remove();cv.width=cv.height=0;now=null}
// o: text; chip() = the number of the rack; open() shows that rack and returns how far it has to
// slide to the pallet; slide(k) does that, scroll(k) the same for the page; goal() = [the pallet, the line of the product]; view() = [top, bottom] of what can be seen; done()
function play(o,host){
 stop();cv=document.createElement("canvas");host.appendChild(cv);const g=cv.getContext("2d"),me=now={t0:0,W:0,H:0};
 const size=()=>{const d=Math.min(2,devicePixelRatio||1);if(me.W===innerWidth&&me.H===innerHeight)return;me.W=innerWidth;me.H=innerHeight;cv.width=me.W*d;cv.height=me.H*d;me.d=d};
 size();const [top,low]=o.view(),mid=top+(low-top)*.4,A=letters(o.text,me.W,mid),big=clamp((low-top)*.3,90,170),SIZE=clamp(me.W*.185,62,84);
 const T={burst:.66,join:1.22,jump:1.35,grab:1.63,slip:1.78,land:2.2};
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
 const once={};
 function frame(t){
  size();g.setTransform(me.d,0,0,me.d,0,0);g.clearRect(0,0,me.W,me.H);g.lineCap=g.lineJoin="round";
  const veil=t<T.jump?part(t,0,.12):1-part(t,T.jump,T.grab);if(veil){g.fillStyle=`rgba(255,255,255,${.74*veil})`;g.fillRect(0,0,me.W,me.H)}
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
  // 3 it is there: a squat, and a leap to the number of the rack
  const chip=()=>{const b=box(o.chip());return [clamp(b.left+b.width/2,20,me.W-20),b.bottom-3]};
  const hang=s=>s*(.42+.25+.36)*1.1;   // from its feet to its hands
  if(t<T.jump){const k=part(t,T.join,T.jump);man(blend(cheer,CROUCH,k<.35?-.25*Math.sin(k/.35*PI):back(part(k,.35,1))),foot,big,chip()[0]<foot[0]?-1:1,"");return}
  const c=chip(),d0=c[0]<foot[0]?-1:1;
  if(t<T.grab){const k=part(t,T.jump,T.grab),e=mix(k,soft(k),.5),s=mix(big,SIZE,out(k)),y1=c[1]+hang(SIZE),at=[mix(foot[0],c[0],e),mix(foot[1],y1,e)-Math.sin(PI*k)*Math.min(70,mid*.35)];
   dust(foot[0],foot[1],t-T.jump,1,6,3);dust(foot[0],foot[1],t-T.jump,-1,6,9);
   man(Object.assign(blend(k<.2?blend(CROUCH,LEAP,k/.2):LEAP,HANG,part(k,.7,1)),{turn:-2*PI*soft(part(k,.1,.85))}),at,s,d0,"yell");return}
  if(!once.open){once.open=true;me.dx=o.open();me.k=0}
  // where it stops, once the rack has slid all the way: right of the pallet, looking back at it; at the edge of the screen on its left
  let cell,mark,ground,F,D;const side=o.goal(),see=()=>{cell=box(side[0]);mark=box(side[1]);ground=cell.bottom+1;const left=me.dx*(1-me.k),r=cell.right-left+SIZE*.27;[F,D]=r<=me.W-10?[r,-1]:[cell.left-left-SIZE*.27,1]};
  see();
  if(!me.plan){const need=140;let l=c[0]+(F+me.dx>=c[0]?1:-1)*clamp(Math.abs(F+me.dx-c[0])-need,26,me.W*.24);if(Math.abs(F+me.dx-l)<need)l=F+need<me.W-20?F+need:Math.max(20,F-need);
   me.plan={l,go:Math.sign(F+me.dx-l)||1};T.stop=T.land+clamp(.3+Math.abs(F+me.dx-l)/1300,.42,.72);T.turn=T.stop+.2;T.end=T.turn+.56}
  const {l,go}=me.plan,dl=l>=c[0]?1:-1;
  if(t<T.slip){const k=part(t,T.grab,T.slip),y=Math.sin(PI*k);if(!once.pull){once.pull=true;o.chip().animate([{transform:"none"},{transform:"translateY(4px) scale(1.06,.9)"},{transform:"translateY(-2px)"},{transform:"none"}],{duration:420,easing:"ease-out"})}
   man(Object.assign({},HANG,{tall:1.1+.22*y,hip:[.05*Math.sin(k*9),.42],fa:[.1+.16*Math.sin(k*14),.03],fb:[-.05-.14*Math.sin(k*14),0]}),[c[0],c[1]+hang(SIZE)+SIZE*.2*y],SIZE,dl,"yell");return}
  // 4 down in one long curve, feet first
  if(t<T.land){const k=part(t,T.slip,T.land),e=mix(k*k,k,.35);o.scroll(soft(k));see();
   const y0=c[1]+hang(SIZE),y1=ground,q=1-e,P=[c[0],c[0]-dl*14,l],X=e=>(1-e)*(1-e)*P[0]+2*(1-e)*e*P[1]+e*e*P[2],Y=e=>(1-e)*(1-e)*y0+2*(1-e)*e*mix(y0,y1,1.04)+e*e*y1,x=q*q*P[0]+2*q*e*P[1]+e*e*P[2],y=q*q*y0+2*q*e*mix(y0,y1,1.04)+e*e*y1,tx=2*q*(P[1]-P[0])+2*e*(P[2]-P[1]),ty=2*q*(y1-y0);
   const flat=Math.atan2(Math.abs(tx),Math.max(.01,ty))/(PI/2),wob=Math.sin(t*46)*.07;
   // the way it came, as streaks
   for(let i=0;i<4;i++){const a=Math.max(0,e-.34+.05*(i%2)),h=SIZE*(.16+.2*i);g.beginPath();for(let j=0;j<=10;j++){const v=mix(a,Math.max(a,e-.05),j/10),n=soft(part(v,.35,1));g.lineTo(X(v)+dl*(h-SIZE*.45)*(1-n),Y(v)-h*n-SIZE*.5*(1-n))}g.lineWidth=2.5;g.strokeStyle=`rgba(214,30,42,${.5-.08*i})`;g.stroke()}

   if(flat>.6)dust(x-dl*8,y,.12,-dl,5,Math.floor(t*24)*5);
   const s=blend(Object.assign({},HANG,{tall:1.28}),SLIDE,soft(part(flat,.15,.75)));s.ha=[s.ha[0]+wob*2,s.ha[1]+wob];s.hb=[s.hb[0]-wob*2,s.hb[1]-wob];s.tall*=1+.06*Math.sin(t*30);
   man(s,[x,y],SIZE,dl,"yell");return}
  if(!once.down){once.down=true;o.scroll(1);see()}
  // 5 the run, the rack sliding by underneath
  if(t<T.stop){const k=part(t,T.land,T.stop),e=mix(k,soft(k),.45);o.slide(me.k=e);see();const X=mix(l,F+go*SIZE*.35,e),pop=part(k,0,.16),p=run((t-T.land)*4.6);
   dust(l,ground,t-T.land,-go,7,20);for(let i=1;i<4;i++){const a=(t-T.land)-i*.11;if(a>0)dust(X-go*(8+i*16),ground,.1+i*.08,-go,2,Math.floor((t-T.land)/.11-i)*9)}
   streaks(X,ground,SIZE,go,t,0);man(pop<1?blend(blend(SLIDE,CROUCH,part(pop,0,.5)),p,pop):p,[X,ground],SIZE,go,"yell");return}
  if(me.k<1){o.slide(me.k=1);see()}
  // 6 heels in, past the pallet, and back
  if(t<T.turn){const k=part(t,T.stop,T.turn),x=F+go*SIZE*(.35+.3*out(k));dust(x+go*14,ground,(t-T.stop)*.9,go,9,60);dust(x+go*8,ground,.16+.1*k,go,4,Math.floor(t*30));
   man(Object.assign(blend(run((T.stop-T.land)*4.6),SKID,back(part(k,0,.45))),{turn:.05*Math.sin(t*70)}),[x,ground],SIZE,go,"yell");return}
  // 7 it points, and has no time to lose
  {const a=t-T.turn,k=part(a,0,.16),x=mix(F+go*SIZE*.65,F,back(k)),tip=[D<0?mark.right-1:mark.left+1,mark.top+mark.height/2];
   const jab=Math.pow(Math.abs(Math.sin((a-.1)*PI*5.2)),.6),tap=Math.max(0,Math.sin(a*2*PI*5.2)),hop=Math.sin(PI*k);
   const p=blend(SKID,pose({hip:[-.03,.4],lean:-.1+.2*jab,fa:[.15,.07*tap],fb:[-.11,0],hb:[-.03,-.2],nod:.12*jab,tall:1+.03*jab}),back(k));
   // as tall as it takes to point at the line from close by
   const z=mix(SIZE,clamp((ground-tip[1])/.72,SIZE,SIZE*1.6),back(part(a,.04,.24))),s=body(p,[x,ground],z,D).shoulder,reach=[(tip[0]-s[0])*D/z,(s[1]-tip[1])/z],pull=.62+.38*jab;p.ha=blend({v:p.ha},{v:[Math.max(.12,reach[0])*pull,reach[1]*pull/p.tall]},k).v;
   dust(F+go*SIZE*.6,ground,a+.12,go,6,60);man(p,[x,ground-hop*SIZE*.14],z,D,"angry");
   if(a>.1&&!once.hit){once.hit=true;side[0].animate([{transform:"none"},{transform:`translateX(${D*3}px) rotate(${D}deg)`},{transform:`translateX(${-D*2}px)`},{transform:"none"}],{duration:240})}
   if(jab>.75&&a>.1){g.strokeStyle=RED;g.lineWidth=2;g.beginPath();for(const r of [-.75,0,.75]){const u=Math.cos(r)*D,v=Math.sin(r);g.moveTo(tip[0]+u*5,tip[1]+v*5);g.lineTo(tip[0]+u*10,tip[1]+v*10)}g.stroke()}}
  if(t>=T.end){stop();o.done()}}
 const tick=ms=>{if(now!==me)return;if(!me.t0)me.t0=ms;me.id=requestAnimationFrame(tick);frame((ms-me.t0)/1000)};
 me.id=requestAnimationFrame(tick)}

// ---------- the one that stands there ----------
// Drawn twice, first wider and white, so it can be read on any colour. It goes on where it was when the page draws itself anew.
// Its body is as narrow as the gap between two 品名; only the arm reaches over.
const ART='<path d="M9.2 18L11.4 28.4"/><path d="M9.2 18L7.4 23.2L7.4 28.2"/><path class="ft" d="M7.4 28.2L4.8 28.4"/><g class="up"><path d="M9 8.2L9.2 18"/><path d="M9 11L12.2 13.5L9.4 16"/><path class="ar" d="M9 11L1.4 10.2"/><g class="hd"><circle cx="9" cy="5" r="3.2"/><path class="br" d="M6.4 3.8L8.4 4.8"/></g></g>';
function still(n){
 const s=document.createElementNS("http://www.w3.org/2000/svg","svg");s.setAttribute("class","man");s.setAttribute("viewBox","0 0 14 30");s.setAttribute("aria-hidden","true");
 s.innerHTML=`<g class="wh">${ART}</g><g>${ART}</g>`;s.style.setProperty("--d",-((Date.now()+n*370)%2400)+"ms");return s}
return {play,stop,still,get on(){return !!now}}})();
