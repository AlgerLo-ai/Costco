// The red stick figure of 貨架 (rack.html).
// MAN.still = the small one that stands beside what 尋找 found, points at it and does something about it (the CSS in rack.html moves it).
// MAN.haul = the forklift that brings a pallet to the user, under the window of a product.
// What moves on the page is only drawn (translate, transform, taken off again by stop).
const MAN=(()=>{
const RED="hsl(357,82%,50%)",DARK="hsl(357,85%,28%)",PI=Math.PI;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),part=(t,a,b)=>clamp((t-a)/(b-a),0,1),out=k=>1-Math.pow(1-k,3);
const rnd=n=>{const x=Math.sin(n*127.1+3.7)*43758.5453;return x-Math.floor(x)};

// ---------- the body ----------
// Measured in its own height: x forwards, y up from the ground. The pose says where hip, feet and hands are (hands from the
// shoulder); knees and elbows follow, and a limb that has to reach further gets longer.
const SIT={hip:[0,.12],lean:.12,fa:[.3,.02],fb:[.24,.02],ha:[.24,-.08],hb:[.2,-.12],nod:.1};
function limb(a,b,l,side){   // from a to b over a joint, as a curve
 const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||.001,h=d<2*l?Math.sqrt(l*l-d*d/4):0;
 const c=[(a[0]+b[0])/2-dy/d*h*side*1.5,(a[1]+b[1])/2+dx/d*h*side*1.5],P=[];
 for(let i=0;i<=8;i++){const k=i/8,q=1-k;P.push([q*q*a[0]+2*q*k*c[0]+k*k*b[0],q*q*a[1]+2*q*k*c[1]+k*k*b[1]])}
 return P}
// → lines on the screen: head, spine, arms, legs. at = the ground under it, size in px, dir 1 = looks to the right
function body(p,at,size,dir){
 const hip=p.hip,s=Math.sin(p.lean),c=Math.cos(p.lean),neck=[hip[0]+.3*s,hip[1]+.3*c],sh=[hip[0]+.25*s,hip[1]+.25*c],n=p.lean*.6+p.nod,hd=[neck[0]+.13*Math.sin(n),neck[1]+.13*Math.cos(n)];
 const ring=[];for(let i=0;i<=16;i++)ring.push([hd[0]+.13*Math.sin(i*PI/8+PI),hd[1]+.13*Math.cos(i*PI/8+PI)]);
 const put=q=>[at[0]+dir*size*q[0],at[1]-size*q[1]],arm=h=>limb(sh,[sh[0]+h[0],sh[1]+h[1]],.17,h[0]>=0?1:-1);
 return {lines:[ring,[hip,[(hip[0]+neck[0])/2-.02*c,(hip[1]+neck[1])/2],neck],arm(p.hb),limb(hip,p.fb,.21,-1),limb(hip,p.fa,.21,-1),arm(p.ha)].map(l=>l.map(put)),head:put(hd),size,dir}}

// ---------- what is drawn on the floor ----------
// g = the canvas, SIZE = how tall the figure is
function kit(g,SIZE){
 const line=(L,w,c)=>{g.beginPath();for(const P of L){g.moveTo(P[0][0],P[0][1]);for(let i=1;i<P.length;i++)g.lineTo(P[i][0],P[i][1])}g.lineWidth=w;g.strokeStyle=c;g.stroke()};
 function man(p,at,s,dir,mood){
  const b=body(p,at,s,dir),w=Math.max(4,s*.068),H=b.lines[0];line(b.lines,w+Math.max(4,w*.9),"#fff");
  g.beginPath();H.forEach((q,i)=>g[i?"lineTo":"moveTo"](q[0],q[1]));g.fillStyle="#fff";g.fill();line(b.lines,w,RED);face(b,w,mood)}
 function face(b,w,mood){   // looks where it goes
  const r=b.size*.13;g.save();g.translate(b.head[0],b.head[1]);g.scale(b.dir,1);g.fillStyle=DARK;
  for(const x of [.12,.62]){g.beginPath();g.arc(r*x,-r*.02,Math.max(.9,r*.15),0,7);g.fill()}
  g.beginPath();g.arc(r*.36,r*.42,r*(mood==="yell"?.27:.17),0,7);g.fill();g.restore()}
 function dust(x,y,age,dir,n,seed){if(age<0||age>.45)return;const k=age/.45;g.fillStyle=`rgba(150,140,130,${.5*(1-k)})`;
  for(let i=0;i<n;i++){const a=rnd(seed+i),b=rnd(seed+i+50);g.beginPath();g.arc(x+dir*(6+a*34)*out(k),y-2-b*20*out(k),(2+4*b)*(1-k*.4),0,7);g.fill()}}
 function streaks(x,y,s,dir,t){g.save();g.translate(x,y);g.strokeStyle="rgba(200,30,40,.45)";g.lineWidth=2;g.beginPath();
  for(let i=0;i<5;i++){const h=-s*(.12+.18*i),a=rnd(i+Math.floor(t*18)*7),l=s*(.25+.5*a);g.moveTo(-dir*s*(.35+.2*a),h);g.lineTo(-dir*(s*(.35+.2*a)+l),h)}g.stroke();g.restore()}
 const both=(draw,w,c,halo)=>{g.lineWidth=w+halo;g.strokeStyle="#fff";g.beginPath();draw();g.stroke();g.lineWidth=w;g.strokeStyle=c;g.beginPath();draw();g.stroke()};
 // x = the back of its forks on the ground y, d = where it looks; h = how high the forks are
 function truck(x,y,d,h,tilt,t){const S=SIZE*1.25,P=(u,v)=>[-u*S,-v*S],line=(L,w,c,halo)=>both(()=>L.forEach(([u,v],i)=>g[i?"lineTo":"moveTo"](...P(u,v))),w,c,halo);
  g.save();g.translate(x,y);g.scale(d,1);g.rotate(tilt);
  const shape=()=>{g.beginPath();[[.1,.12],[.1,.34],[.3,.34],[.38,.3],[.62,.3],[.68,.5],[.98,.5],[1.02,.12]].forEach(([u,v],i)=>g[i?"lineTo":"moveTo"](...P(u,v)));g.closePath()};
  line([[.16,.3],[.26,1.08],[.86,1.08],[.94,.48]],S*.045,"#39424d",4);
  shape();g.lineWidth=6;g.strokeStyle="#fff";g.stroke();g.fillStyle="#f2a516";g.fill();g.lineWidth=2;g.strokeStyle="#8a5a00";g.stroke();
  line([[.34,.34],[.3,.52]],S*.04,"#39424d",0);
  line([[.03,.04],[.03,1.0]],S*.075,"#39424d",4);
  both(()=>{const k=h/S;g.moveTo(...P(-.02,.3+k));g.lineTo(...P(-.02,.03+k));g.lineTo(...P(-.56,.03+k))},S*.05,"#39424d",3);
  for(const [u,r] of [[.24,.135],[.84,.12]]){const c=P(u,r);g.beginPath();g.arc(c[0],c[1],r*S,0,7);g.fillStyle="#2b3138";g.fill();g.lineWidth=2;g.strokeStyle="#fff";g.stroke();g.lineWidth=2;g.beginPath();for(let i=0;i<3;i++){const a=x/(r*S)*d+i*PI/3;g.moveTo(c[0]-Math.cos(a)*r*S*.55,c[1]-Math.sin(a)*r*S*.55);g.lineTo(c[0]+Math.cos(a)*r*S*.55,c[1]+Math.sin(a)*r*S*.55)}g.stroke()}
  g.restore()}
 return {man,dust,streaks,truck}}

// ---------- the forklift of the floor (yard in rack.html) ----------
// It brings one pallet, load (an element that stands in its place already), in from the right, puts it down and backs out again,
// half a second in all. at() = the place, on the screen. HAUL: when it stands, when the pallet is down, when it is gone, in the
// time the moves were made for (2.4 s); fast = how much faster it runs.
let now=null,cv=null;
function stop(){if(!now)return;cancelAnimationFrame(now.id);now.load.style.translate=now.load.style.transform="";cv.remove();cv.width=cv.height=0;now=null}
const HAUL={stop:1.05,down:1.35,back:1.5,end:2.4,fast:4.8};
const away=t=>{const k=part(t,HAUL.back,HAUL.end);return k*k*(1.6-.6*k)};   // how far it has backed out, 0 to 1
function haul(o,host){
 stop();cv=document.createElement("canvas");cv.className="haul";host.after(cv);const g=cv.getContext("2d"),me=now={t0:0,load:o.load},d=Math.min(2,devicePixelRatio||1),W=innerWidth,H=innerHeight;
 cv.width=W*d;cv.height=H*d;g.setTransform(d,0,0,d,0,0);g.lineCap=g.lineJoin="round";
 const S=clamp(o.at().height*.6,76,104),SIZE=S/1.25,{man,dust,streaks,truck}=kit(g,SIZE),UP=S*.13;
 const frame=t=>{
  g.clearRect(0,0,W,H);const r=o.at(),ground=r.bottom,far=W-r.left+12,k=part(t,0,HAUL.stop),a=t-HAUL.stop,off=far*Math.pow(1-k,1.8),low=part(t,HAUL.stop+.08,HAUL.down);
  const up=UP*(1-low*low),x=r.right+3+off+(W-r.right+S*.7)*away(t),hit=t-HAUL.down,moving=k<1||t>HAUL.back;
  const rock=a<0?.02*Math.sin(t*38)*(1-k):-.07*Math.exp(-a*9)*Math.cos(a*26);
  o.load.style.translate=t<HAUL.down?`${off.toFixed(1)}px ${(-up+(k<1?Math.sin(t*44)*.8:0)).toFixed(1)}px`:"";
  o.load.style.transform=hit>0&&hit<.3?`scale(${(1+.05*Math.exp(-hit*12)*Math.cos(hit*30)).toFixed(3)},${(1-.09*Math.exp(-hit*12)*Math.cos(hit*30)).toFixed(3)})`:"";
  if(k<1){streaks(x+S*.6,ground,SIZE*.8,-1,t);for(let i=0;i<3;i++)dust(x+S*(.9+.2*i),ground,.08+i*.1,1,3,Math.floor(t*16)*5+i)}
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
return {haul,HAUL,stop,still}})();
