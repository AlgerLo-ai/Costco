// node --test tests/page.test.js   — the built pages in docs/ in a phone-size Chromium with touch, against the real Code.gs
// on a pretend spreadsheet (gs-mock.js). Nothing goes to Google. SHOTS=folder keeps screenshots, PHONE=iPhone or Android runs one of them.
process.env.TZ="Asia/Taipei";
const test=require("node:test"),A=require("node:assert/strict"),fs=require("fs"),path=require("path"),{chromium,devices}=require("playwright"),{make,sampleMvm}=require("./gs-mock.js");
const DOCS=path.join(__dirname,"..","docs"),SITE="https://algerlo-ai.github.io/Costco/",HOUR=36e5,PW="abcd1234";
const PHONES={iPhone:devices["iPhone 15"],Android:devices["Pixel 7"]};
const TYPES={".html":"text/html",".js":"text/javascript"};
const tabs=()=>({"FY27 MVM":sampleMvm(27,{fyStart:new Date(2026,7,31)}),"FY26 MVM":sampleMvm(26,{fyStart:new Date(2025,8,1)}),
 item:{values:[["位置","item","品名","標示","範圍"],["E9","555001","機密甲","",""],["D1","555002","機密乙","",""],["E1","","","MVM",""],["","555003","機密丙","",""]]},"預計排面":{values:[["x"]]}});
let browser;test.before(async()=>{browser=await chromium.launch()});test.after(()=>browser.close());
function server(t){const g=make(t||tabs());g.down=false;g.log=[];return g}
async function device(g,phone){
 const c=await browser.newContext({...PHONES[phone||"iPhone"],defaultBrowserType:undefined,deviceScaleFactor:1});await c.clock.install({time:g.now()});
 const errors=[];
 await c.route("**/*",async r=>{const u=new URL(r.request().url());
  if(u.href.startsWith(SITE)){const f=path.join(DOCS,u.pathname.slice(8)||"index.html");return fs.existsSync(f)?r.fulfill({body:fs.readFileSync(f),contentType:TYPES[path.extname(f)]||"text/plain"}):r.fulfill({status:404})}
  if(u.host==="script.google.com"){if(g.down)return r.abort();const q=r.request();g.log.push({m:q.method(),u:u.href,b:q.postData()});if(g.slow)await new Promise(x=>setTimeout(x,g.slow));
   if(q.method()==="POST")return r.fulfill({contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(g.post(JSON.parse(q.postData())))});
   return r.fulfill({contentType:"text/javascript",body:g.get(Object.fromEntries(u.searchParams))})}
  return r.abort()});
 const p=await c.newPage();p.on("pageerror",e=>errors.push(String(e)));p.errors=errors;
 p.f=n=>p.frames().find(f=>f.url().includes(n));p.tabs=()=>p.$$eval("#tabs button",b=>b.map(x=>x.textContent));
 p.tab=async t=>p.tap(`#tabs button:text-is("${t}")`);
 p.until=async(f,what)=>{for(let i=0;i<120;i++){try{if(await f())return}catch(e){}await new Promise(r=>setTimeout(r,50))}throw Error("not in time: "+what)};
 p.go=async()=>{await p.goto(SITE);await p.waitForSelector("#tabs")};
 p.pass=async ms=>{g.env.shift+=ms;await c.clock.fastForward(ms)};
 p.all=()=>Promise.all(p.frames().map(f=>f.evaluate(()=>document.documentElement.outerHTML)));
 p.shot=async n=>{if(process.env.SHOTS)await p.screenshot({path:path.join(process.env.SHOTS,`${phone||"iPhone"}-${n}.png`)})};
 return p}
function code(g){g.env.alerts.length=0;g.gs.adminCode();return /：([A-Za-z]{5})\n/.exec(g.env.alerts[0])[1]}
const ALL=["MVM","預計排面","純補貨","工作清單","待動排面","貨架","Layout","Layout老闆"],TWO=["MVM","密碼"];
async function join(p,c,pw,pw2){await p.fill("#cd",c);await p.fill("#p1",pw);await p.fill("#p2",pw2||pw);await p.tap("#card .go")}
async function unlock(p,pw){await p.tab("密碼");await p.fill("#p1",pw||PW);await p.tap("#card .go");await p.until(async()=>(await p.tabs()).length===8,"unlock")}
// a server that is locked already, with the admin's password PW (set by a device of its own)
function locked(t){const g=server(t);const r=g.post({action:"lock",op:"join",code:code(g),pw:PW,dev:"f".repeat(32)});A.ok(r.ok);g.tok=r.token;return g}
const mvmText=p=>p.f("mvm.html").evaluate(()=>document.body.innerText);
const pick=(p,fy,v)=>p.f("mvm.html").evaluate(([fy,v])=>{const f=document.getElementById("fy"),k=document.getElementById("pick");f.value=fy;f.dispatchEvent(new Event("change",{bubbles:true}));k.value=[...k.options].find(o=>o.textContent.trim()===v||o.value===v).value;k.dispatchEvent(new Event("change",{bubbles:true}))},[fy,v]);

for(const phone of Object.keys(PHONES).filter(n=>!process.env.PHONE||n===process.env.PHONE)){
test(phone+": first start with the lock off, set the first password, change, invite, lock",async()=>{
 const g=server(),p=await device(g,phone);await p.go();await p.until(async()=>(await p.tabs()).length===8,"open while off");A.deepEqual(await p.tabs(),ALL);await p.shot("off");
 await p.tap("#key");await p.waitForSelector("#cd");
 await join(p,"ABCDE","abc1","abc1");A.equal(await p.textContent(".er"),"要 8–12 位");await join(p,"ABCDE","abcdefgh");A.equal(await p.textContent(".er"),"還少數字");await join(p,"ABCDE","12345678");A.equal(await p.textContent(".er"),"還少英文字母");
 await join(p,"ABCDE","密碼abcd12");A.equal(await p.textContent(".er"),"只能用半形英數字和符號");await join(p,"ABCDE",PW,"abcd1235");A.equal(await p.textContent(".er"),"兩次不一樣");await p.shot("rules");
 await join(p,"ABCDE",PW);await p.until(async()=>/邀請碼錯誤/.test(await p.textContent(".er")),"wrong code");
 await join(p,code(g),PW);await p.until(async()=>await p.isHidden("#lk"),"joined");A.deepEqual(await p.tabs(),ALL);
 await p.tap("#key");await p.waitForSelector("#sls .sl");A.equal((await p.$$("#sls .sl")).length,3);await p.shot("admin");
 await p.tap('[data-add="1"]');await p.fill("#nm","小明");await p.tap("#card .go");await p.waitForSelector(".big");const inv=await p.textContent(".big");A.match(inv,/^[A-Za-z]{5}$/);await p.shot("invite");
 // the colleague, on a phone of their own
 const q=await device(g,phone);await q.go();await q.until(async()=>/27050/.test(await mvmText(q)),"public MVM");A.deepEqual(await q.tabs(),TWO);await q.tab("密碼");await q.shot("locked");await q.tap('[data-v="join"]');await join(q,inv,"mingming1");
 await q.until(async()=>(await q.tabs()).length===8,"colleague in");await q.tap("#key");await q.waitForSelector('#card h2:text-is("小明")');A.equal((await q.$$("#sls .sl")).length,0);
 await q.tap('[data-v="change"]');await q.fill("#p0","nope1234");await q.fill("#p1","newming22");await q.fill("#p2","newming22");await q.tap("#card .go");await q.until(async()=>/舊密碼錯誤/.test(await q.textContent(".er")),"old wrong");
 await q.fill("#p0","mingming1");await q.tap("#card .go");await q.until(async()=>/已更改/.test(await q.textContent("#card")),"changed");await q.tap(".x");A.ok(await q.isHidden("#lk"));
 await q.tab("預計排面");await q.until(async()=>/機密甲/.test(await q.f("layout.html").evaluate(()=>document.body.innerText)),"colleague sees 排面");await q.shot("board");
 // removed by the admin: locked with the next request
 await p.tap('[data-v="me"]');await p.waitForSelector('[data-del="1"]');await p.tap('[data-del="1"]');await p.tap('[data-del="1"]');await p.waitForSelector('[data-add="1"]');
 await q.pass(31000);await q.until(async()=>(await q.tabs()).length===2,"removed colleague is out");A.equal(await q.isVisible("#card #p1"),true);
 await p.tap('[data-do="shut"]');await p.until(async()=>(await p.tabs()).length===2,"locked by hand");
 A.deepEqual(p.errors.concat(q.errors),[]);await p.context().close();await q.context().close()});

test(phone+": locked, nothing locked is in the page, the storage or the requests",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await p.until(async()=>/P5W1W2/.test(await mvmText(p)),"MVM");await p.pass(5000);
 A.deepEqual(await p.tabs(),TWO);A.ok(!await p.isVisible("#key"));await p.shot("mvm-locked");
 const has=async()=>{const s=(await p.all()).join("")+JSON.stringify(await p.evaluate(()=>({...localStorage,...sessionStorage})));A.doesNotMatch(s,/機密|55500/);A.doesNotMatch(s,/27070|27080|27130|品2707/);A.match(s,/27060/)};
 await has();A.equal(p.frames().filter(f=>/layout|rack/.test(f.url())).length,0);
 for(const [v,ok] of [["P4",1],["P5",1],["P6",1],["P7",0],["P13",0]]){await pick(p,"27",v);const t=await mvmText(p);A.equal(/🔒/.test(t),!ok,v);A.equal(new RegExp("270"+v.slice(1)+"0").test(t),!!ok&&v.length===2,v)}
 await pick(p,"26","P13");A.match(await mvmText(p),/261301/);
 A.ok(!await p.f("mvm.html").evaluate(()=>document.body.classList.contains("edit")));
 await pick(p,"27","P7");await p.shot("p7");await p.f("mvm.html").tap('tr[data-lock] td');await p.waitForSelector("#p1");
 // forging what the page stores gives an empty shell only
 await p.evaluate(()=>localStorage.setItem("lock-v1",JSON.stringify({token:"a".repeat(64),until:Date.now()+80000000,name:"x",admin:1})));await p.reload();await p.until(async()=>(await p.tabs()).length===2,"forged token is found out");await has();
 await p.evaluate(()=>localStorage.setItem("lock-v1",JSON.stringify({on:0})));await p.reload();await p.until(async()=>(await p.tabs()).length===2,"forged off is found out");await has();
 for(const f of ["layout.html","rack.html"]){await p.goto(SITE+f);await p.until(()=>p.url()===SITE||p.url().endsWith("index.html"),"back to the start")}
 A.ok(g.log.every(x=>x.m==="POST"&&!/[?]/.test(x.u)),"no request has anything in its address");A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": wrong passwords, the wait, offline",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await p.tab("密碼");const tryIt=async pw=>{await p.fill("#p1",pw);await p.tap("#card .go");await p.until(async()=>await p.textContent(".er")!==""&&!await p.evaluate(()=>false),"answer")};
 g.down=true;await tryIt(PW);A.equal(await p.textContent(".er"),"連不上，請稍後再試");g.down=false;
 for(let i=0;i<2;i++){await p.fill("#p1","wrong"+i);await p.tap("#card .go");await p.until(async()=>/密碼錯誤/.test(await p.textContent(".er"))&&await p.isEnabled("#card .go"),"wrong")}
 await p.fill("#p1","wrong9");await p.tap("#card .go");await p.until(async()=>/10 分鐘/.test(await p.textContent(".er")),"third");A.ok(await p.isDisabled("#card .go"));await p.shot("wait");
 await p.pass(301000);await p.until(async()=>/請 5 分鐘/.test(await p.textContent(".er")),"counts down");await p.reload();await p.tab("密碼");await p.fill("#p1",PW);await p.tap("#card .go");await p.until(async()=>/分鐘後再試/.test(await p.textContent(".er")),"a reload does not help");
 await p.pass(301000);await p.until(()=>p.isEnabled("#card .go"),"over");await p.tap("#card .go");await p.until(async()=>(await p.tabs()).length===8,"in");A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": editing after one unlock, tab order, the end of the day with changes still on their way",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await p.evaluate(()=>localStorage.setItem("shell-order-v1",JSON.stringify(["rack","mvm","work","main","pure","work2","lay","boss"])));await unlock(p);
 A.deepEqual(await p.tabs(),["貨架","MVM","工作清單","預計排面","純補貨","待動排面","Layout","Layout老闆"]);A.ok(!(await p.tabs()).includes("密碼"));
 // MVM: a cell is saved without any password
 const M=p.f("mvm.html");await M.waitForSelector("body.edit");await pick(p,"27","P7");await M.waitForSelector('text=品2707A');A.doesNotMatch(await mvmText(p),/🔒/);await pick(p,"27","P5");
 const reg=await M.evaluate(()=>[...document.querySelectorAll("#tb tr[data-pi]")].findIndex(t=>t.textContent.includes("270501")));const cell=(await (await M.$$("#tb tr[data-pi]"))[reg].$$("td"))[4];await cell.tap();await cell.tap();
 await M.waitForSelector("#ce input");await M.fill("#ce input","950");await p.keyboard.press("Enter");await p.until(()=>g.ss.getSheetByName("FY27 MVM").getDataRange().getDisplayValues().flat().includes("950"),"saved in the sheet");await p.shot("mvm-edit");
 // 排面: seen and changed
 await p.tab("預計排面");const Y=p.f("layout.html");await p.until(async()=>/機密甲/.test(await Y.evaluate(()=>document.body.innerText)),"排面");
 // 貨架: write to rack-v1 the way the page does, then the server has it
 await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack frame");const R=p.f("rack.html");await R.waitForSelector(".c");
 await R.evaluate(()=>{const c=document.querySelector('.c[data-pos="311:A1"]');for(let i=0;i<2;i++)c.dispatchEvent(new MouseEvent("click",{bubbles:true}))});
 if(!await R.isVisible("#fi")){const c=await R.$('.c[data-pos="311:A1"]');await c.tap();await c.tap()}
 await R.waitForSelector("#fi",{state:"visible"});await R.fill("#fi","555001");await R.fill("#fe","2805");await R.fill("#fq","12");await R.press("#fq","Enter");
 await p.until(()=>/555001/.test(JSON.stringify(g.post({action:"rack",op:"get",token:g.tok}))),"pallet on the server");await p.shot("rack");
 // offline, one more pallet, and the day ends
 g.down=true;await R.fill("#fi","555002");await R.fill("#fe","2806");await R.fill("#fq","7");await R.press("#fq","Enter");await p.until(async()=>/555002/.test(await p.evaluate(()=>localStorage.getItem("rack-v1"))),"kept here");
 await p.pass(24*HOUR);await p.until(async()=>(await p.tabs()).length===2,"locked after a day");await p.shot("ended");
 A.equal(await p.evaluate(()=>getComputedStyle(document.getElementById("rack")).visibility),"hidden");A.equal(await R.evaluate(()=>document.documentElement.style.visibility),"hidden");
 const left=await p.evaluate(()=>Object.keys(localStorage));for(const k of ["mvm-live-v1","layout-live-v1","layout-boards-v1","layout-names-v1","rack-names","rack-promos"])A.ok(!left.includes(k),k);A.ok(left.includes("rack-v1"));
 g.down=false;await p.pass(60000);A.doesNotMatch(JSON.stringify(g.gs.lockedRack_(g.SP)),/555002/);
 await p.fill("#p1",PW);await p.tap("#card .go");await p.until(async()=>(await p.tabs()).length===8,"in again");A.equal(await p.textContent("#tabs .on"),"貨架","back where it was");
 await p.until(()=>/555002/.test(JSON.stringify(g.gs.lockedRack_(g.SP))),"the pallet typed offline arrives after unlocking");A.match(JSON.stringify(g.gs.lockedRack_(g.SP)),/555001/);
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 貨架 fills only the number of the rack on screen, whatever item is marked",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}};o.kv["r:402"]={t,v:1};o.kv["n:600001"]={t,v:"甲"};
  for(const c of ["205:A4","402:A1","000:A1"])o.kv["c:"+c]={t,v:[["600001","2809","1"]]};
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.waitForSelector('.rk[data-r="402"]');
 // [filled numbers, numbers with a dot, numbers with a ring, the rack on screen]
 const look=()=>R.evaluate(()=>{const K=[...document.querySelectorAll(".rk")],f=t=>K.filter(t).map(k=>k.dataset.r).sort().join(),s=getComputedStyle;
  return [f(k=>s(k).backgroundColor==="rgb(0, 93, 171)"&&s(k).color==="rgb(255, 255, 255)"),f(k=>s(k,"::after").content!=="none"),f(k=>s(k).boxShadow!=="none"),document.querySelector(".pn.on .c").dataset.pos.slice(0,3)]});
 const go=async(r,dots)=>{await R.tap(`.rk[data-r="${r}"]`);await p.pass(500);A.deepEqual(await look(),[r,dots,"",r])};
 for(const r of ["311","205","402","000"])await go(r,"");
 await go("205","");await R.tap('.c[data-pos="205:A4"] div');await p.pass(500);A.deepEqual(await look(),["205","000,205,402","","205"]);
 for(const r of ["311","402","000","205","311"]){await go(r,"000,205,402");await p.shot("number-"+r)}
 // the window opened and closed, then another rack
 await go("205","000,205,402");await R.evaluate(()=>{const c=document.querySelector('.c[data-pos="205:A4"]');for(let i=0;i<2;i++)c.dispatchEvent(new MouseEvent("click",{bubbles:true}))});A.equal(await R.isVisible("#dim"),true);
 await R.evaluate(()=>document.getElementById("dim").click());await R.tap('.rk[data-r="311"]');await p.pass(500);const l=await look();A.equal(l[0],"311");A.equal(l[2],"");A.equal(l[3],"311");
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 貨架 has a pillar line after every two positions, in the gap and never in the way",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");const R=p.f("rack.html");await R.waitForSelector(".pn.on .c");
 const at=()=>R.evaluate(()=>[...document.querySelectorAll(".pn.on .g")].map(g=>{const C=[...g.querySelectorAll(".c")].map(c=>[+c.dataset.pos.slice(5),c.getBoundingClientRect()]);
  return [...g.querySelectorAll(".pr")].map(l=>{const b=l.getBoundingClientRect(),L=C.filter(c=>c[1].right<=b.left+.01),X=C.filter(c=>c[1].left>=b.right-.01);
   if(L.length+X.length!==C.length)return "over a cell";if(b.top>C[0][1].top||Math.abs(b.bottom-C[C.length-1][1].bottom)>1)return "too short";
   return Math.max(...L.map(c=>c[0]))+"|"+Math.min(...X.map(c=>c[0]))})}));
 A.deepEqual(await at(),[["1|2","3|4","5|6","7|8"]]);
 await R.tap('.rk[data-r="205"]');A.deepEqual(await at(),[["2|3","4|5","6|7","8|9","10|11","12|13","14|15","16|17"]]);
 await R.tap('.rk[data-r="000"]');A.deepEqual(await at(),[[],[]]);
 A.equal(await R.evaluate(()=>getComputedStyle(document.querySelector(".pr")).pointerEvents),"none");A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 貨架 is one row of 18 that slides, A/B/C and the numbers of the racks stay",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}},one=i=>[[String(i),"2809","1"]];for(let i=1;i<=9;i++)o.kv["n:60000"+i]={t,v:"商品"+i};
  Object.assign(o.kv,{"r:402":{t,v:1},"c:205:A1":{t,v:one(600001)},"c:205:A6":{t,v:one(600006)},"c:205:C17":{t,v:one(600007)},"c:402:A9":{t,v:one(600008)},"c:205:B14":{t,v:[1,2,3,4,5,6,7,8,1,2,3,4,5,6,7,8,1,2,3,4,5,6,7,8].map(i=>["60000"+i,"2901","1"])},"m:work:600007":{t,v:"u"}});
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.waitForSelector('.rk[data-r="402"]');await R.tap('.rk[data-r="205"]');
 const cdp=await p.context().newCDPSession(p),off=await (await R.frameElement()).boundingBox(),wait=ms=>new Promise(r=>setTimeout(r,ms));
 const T=(type,...a)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:a.map(([x,y],id)=>({x:x+off.x,y:y+off.y,id}))});
 const look=()=>R.evaluate(()=>{const s=document.querySelector(".pn.on .sw"),q=s.getBoundingClientRect(),b=e=>e.getBoundingClientRect(),C=[...s.querySelectorAll(".c")];
  return {left:s.scrollLeft,see:C.filter(c=>/:A/.test(c.dataset.pos)&&b(c).left>=q.left+20&&b(c).right<=q.right).map(c=>+c.dataset.pos.slice(5)),lv:[...s.querySelectorAll(".lv")].map(e=>b(e).left),
   rows:["A","B","C"].map(l=>[...new Set(C.filter(c=>c.dataset.pos[4]===l).map(c=>Math.round(b(c).height)))]),grids:s.querySelectorAll(".g").length,zone:b(document.getElementById("zone")).top,end:q.bottom,chips:b(document.getElementById("chips")).top,wide:document.getElementById("sc").scrollWidth-document.getElementById("sc").clientWidth}});
 const mid=pos=>R.$eval(`.c[data-pos="${pos}"]`,c=>{const b=c.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]}),kv=async k=>(await p.evaluate(k=>(JSON.parse(localStorage.getItem("rack-v1")).kv[k]||{}).v||null,k));
 const swipe=async(x0,y0,x1,y1)=>{await T("touchStart",[x0,y0]);for(let i=1;i<=8;i++){await T("touchMove",[x0+(x1-x0)*i/8,y0+(y1-y0)*i/8]);await wait(16)}await T("touchEnd");await wait(700)};
 const a=await look();A.equal(a.grids,1);A.deepEqual(a.see,[1,2,3,4,5,6]);A.ok(a.rows.every(h=>h.length===1),"a level has one height");A.ok(a.rows[1][0]>2*a.rows[0][0],"as high as its fullest pallet, out of view too");A.ok(a.zone>=a.end&&a.zone-a.end<4);A.equal(a.wide,0);await p.shot("slide-1");
 // under each level one orange beam along the whole rack, in the gap, untouchable; blue posts; a thick line above 補貨
 const steel=await R.evaluate(()=>{const g=document.querySelector(".pn.on .g"),b=e=>e.getBoundingClientRect(),c=p=>b(g.querySelector(`[data-pos="205:${p}"]`)),s=getComputedStyle,B=[...g.querySelectorAll(".bm")];
  return {n:B.length,ok:["A","B","C"].every((l,k)=>{const q=b(B[k]);return Math.abs(q.height-1)<.1&&q.top>c(l+1).bottom-.1&&q.left<c(l+1).left+.1&&q.right>c(l+18).right-.1&&(k===2||q.bottom<c("ABC"[k+1]+1).top+.1)}),pe:s(B[0]).pointerEvents,beam:s(B[0]).backgroundColor,post:s(g.querySelector(".pr")).backgroundColor,floor:s(document.getElementById("zone")).borderTopWidth}});
 A.deepEqual(steel,{n:3,ok:true,pe:"none",beam:"rgb(249, 116, 21)",post:"rgb(16, 107, 198)",floor:"4px"});
 // a real finger: the rack slides and stops at a position, what is frozen stays, nothing else moves or opens
 await swipe(300,150,120,152);const b=await look();A.ok(b.left>60,"slid "+b.left);A.equal(b.see.length,6);A.ok(b.see[0]>1);A.deepEqual(b.lv,a.lv);A.equal(b.zone,a.zone);A.equal(b.chips,a.chips);A.equal(await R.textContent(".rk.on"),"205");A.ok(await R.isHidden("#dim"));await p.shot("slide-2");
 for(let i=0;i<6;i++)await swipe(330,150,40,150);const c=await look();A.deepEqual(c.see,[13,14,15,16,17,18]);A.equal(c.zone,a.zone);A.equal(await R.textContent(".rk.on"),"205");await p.shot("slide-3");
 await swipe(200,250,202,120);A.ok(await R.$eval("#sc",e=>e.scrollTop)>50,"up and down still scrolls the page");A.equal((await look()).left,c.left);await R.$eval("#sc",e=>{e.scrollTop=0});await wait(100);
 // each rack stays where it was left, through a new drawing too
 await R.tap('.rk[data-r="311"]');A.equal((await look()).left,0);await R.tap('.rk[data-r="205"]');A.equal((await look()).left,c.left);
 await R.tap('.c[data-pos="205:B14"] div');await wait(400);await p.pass(25000);A.equal((await look()).left,c.left);
 // 尋找 brings a position into view: from this rack, from another one
 await R.fill("#find","600006");await wait(300);A.ok((await look()).see.includes(6)||(await look()).see.includes(14));await R.fill("#find","");await R.fill("#find","600001");await wait(300);
 await R.evaluate(()=>{document.querySelector(".pn.on .sw").scrollLeft=0});await wait(200);await R.fill("#find","");await R.fill("#find","600007");await wait(300);A.ok((await look()).see.some(i=>i===14||i===17));
 // a pallet carried to the right edge: the rack slides on under it, and it lands on a position that was not in view
 await R.tap("#fx");await R.evaluate(()=>{document.querySelector(".pn.on .sw").scrollLeft=0;document.getElementById("sc").scrollTop=0});await wait(300);
 const w=await R.evaluate(()=>innerWidth),[x,y]=await mid("205:A1");await T("touchStart",[x,y]);await wait(100);await p.pass(450);await wait(100);A.ok(await R.isVisible("#gh"),"lifted");
 for(let i=1;i<=6;i++)await T("touchMove",[x+(w-12-x)*i/6,y]);for(let i=0;i<60&&(await look()).left<700;i++){await p.pass(60);await wait(20)}await p.shot("slide-drag");
 await T("touchMove",[w/2,y]);await wait(100);const [gx]=await mid("205:A"+(await look()).see[2]);await T("touchMove",[gx,y]);await wait(50);
 const to=await R.evaluate(()=>document.querySelector(".c.over").dataset.pos);A.ok(+to.slice(5)>10,to);await T("touchEnd");await wait(300);A.equal((await kv("c:"+to))[0][0],"600001");A.equal(await kv("c:205:A1"),null);A.equal((await look()).see.length,6);
 // and back to the left. Held at the edge without moving it out: nothing slides
 const [x2,y2]=await mid(to);await T("touchStart",[x2,y2]);await wait(100);await p.pass(450);for(let i=1;i<=6;i++)await T("touchMove",[x2+(30-x2)*i/6,y2]);for(let i=0;i<90&&(await look()).left>0;i++){await p.pass(60);await wait(20)}
 await T("touchMove",[w/2,y2]);await wait(100);const [x3,y3]=await mid("205:A2");await T("touchMove",[x3,y3]);await wait(50);await T("touchEnd");await wait(300);A.equal((await kv("c:205:A2"))[0][0],"600001");
 const [x4,y4]=await mid("205:A6");await T("touchStart",[x4+22,y4]);await wait(100);await p.pass(450);await p.pass(900);A.ok(await R.isVisible("#gh"));A.equal((await look()).left,0);await T("touchEnd");await wait(300);
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": rack data typed offline survives closing the page and a day locked",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1"))||{v:1,kv:{}};o.kv["c:205:B2"]={t,v:[["555003","2809","5"]]};o.rev=t;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t))},g.now());
 await p.goto("about:blank");await p.pass(26*HOUR);await p.go();await p.until(async()=>(await p.tabs()).length===2,"locked");A.match(await p.evaluate(()=>localStorage.getItem("rack-v1")),/555003/);A.doesNotMatch((await p.all()).join(""),/機密|55500/);
 await unlock(p);await p.tab("貨架");await p.pass(3000);await p.until(()=>/555003/.test(JSON.stringify(g.gs.lockedRack_(g.SP))),"sent");A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 缺貨 stands at the very bottom of 補貨, red before yellow, and goes back by itself once it is on a pallet",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");const R=p.f("rack.html");await R.waitForSelector(".c");await p.pass(2000);
 let n=0;const put=o=>p.evaluate(([o,t])=>{const s=JSON.parse(localStorage.getItem("rack-v1"))||{v:1,kv:{}};for(const k in o)s.kv[k]={t,v:o[k]};s.rev=t;localStorage.setItem("rack-v1",JSON.stringify(s));localStorage.setItem("rack-v1-rev",String(t));document.querySelector('iframe[src*="rack"]').contentWindow.dispatchEvent(new StorageEvent("storage",{key:"rack-v1-rev"}))},[o,g.now()+ ++n]),seen=()=>R.$$eval("#list>*",a=>a.map(x=>x.matches(".by")?"#"+x.textContent:x.dataset.key)),is=(v,what)=>p.until(async()=>(await seen()).join()===v,what);
 await put({"c:311:A1":[["555001","2805","12"],["555007","2805","1"]],"c:311:A2":[["555004","2806","3"]]});
 for(const [i,v] of [["555002","u"],["555001","u"],["555005","s"],["555004","s"],["555006","u"]]){await put({["m:work:"+i]:v});await p.pass(50)}
 await is("555001,#同版其他,555007,#待補,555004,#缺貨,555002,555006,555005","order");await R.evaluate(()=>{document.getElementById("sc").scrollTop=1e5});await p.shot("out-of-stock");
 // its OD is typed in its window
 await R.locator('.l[data-key="555002"]').tap();const od=R.locator("#vb textarea");await od.tap();await od.pressSequentially("1228");A.equal(await od.inputValue(),"1228");await od.press("Enter");A.equal(await od.inputValue(),"12/28");A.match(await R.innerText("#vt"),/（缺貨）/);
 await R.evaluate(()=>document.getElementById("vdim").click());A.equal((await seen()).slice(-3).join(),"555002,555006,555005");
 // held and dragged with a finger: onto the heading 缺貨 or, out of stock, onto 同版其他 = nothing; 待補 = yellow, 補貨 = red
 const cdp=await p.context().newCDPSession(p),touch=(type,x,y)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x,y}]});
 const drag=async(key,to)=>{await R.evaluate(()=>{document.getElementById("sc").scrollTop=1e5;document.activeElement.blur()});const a=await R.locator(`.l[data-key="${key}"] .nm`).boundingBox(),x=a.x+15,y=a.y+8;
  await touch("touchStart",x,y);await p.pass(500);const t=await R.locator(to).boundingBox();await touch("touchMove",x,t.y+t.height/2+30);await touch("touchMove",x,t.y+t.height/2);await touch("touchEnd");await p.pass(200)};
 const before="555001,#同版其他,555007,#待補,555004,#缺貨,555002,555006,555005",yel="555001,#同版其他,555007,#待補,555004,#缺貨,555006,555005,555002";
 await drag("555006",'.by[data-s="o"]');A.equal((await seen()).join(),before);await drag("555004",'.by[data-s="x"]');A.equal((await seen()).join(),before);
 await drag("555002",'.by[data-s="w"]');await is(yel,"yellow now");await drag("555002","#drop");await is("555001,#同版其他,555007,#待補,555004,#缺貨,555006,555002,555005","red again");
 // it came in: back in its own place; all in stock = no 缺貨
 await put({"c:311:A3":[["555002","2807","4"],["555006","2807","4"]]});await is("555001,555006,555002,#同版其他,555007,#待補,555004,#缺貨,555005","back up");
 await put({"c:205:A1":[["555005","2807","4"]]});await is("555001,555006,555002,#同版其他,555007,#待補,555005,555004","none left out");
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 清空清單 of 工作清單 takes only what was restocked, in the list, 純補貨 and 貨架; 待動排面 is on its own",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");const R=p.f("rack.html");await R.waitForSelector(".c");await p.pass(2000);
 for(const i of ["555001","555002"]){await R.fill("#need",i);await R.press("#need","Enter")}
 await R.evaluate(()=>{const c=document.querySelector('.c[data-pos="311:A1"]');for(let i=0;i<2;i++)c.dispatchEvent(new MouseEvent("click",{bubbles:true}))});
 await R.waitForSelector("#fi",{state:"visible"});await R.fill("#fi","555001");await R.fill("#fe","2805");await R.fill("#fq","12");await R.press("#fq","Enter");await R.evaluate(()=>document.getElementById("dim").click());
 const rows=()=>R.$$eval("#list .l",a=>a.map(x=>x.querySelector(".nm").textContent+x.querySelector(".tn").textContent));await p.until(async()=>(await rows()).join()==="機密甲,機密乙","rows");
 const note=k=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)||"{}").note||"",k),Y=p.f("layout.html"),is=(v,what)=>p.until(async()=>{await p.pass(1000);return await note("worklist-v1")===v},what);
 await is("機密甲","the one out of stock is not in the list");
 const empty=async t=>{await p.tab(t);await p.pass(500);await Y.waitForSelector("#fc",{state:"visible"});await Y.tap("#fc");const b=Y.locator('dialog[open] button:text-is("清空")');await b.waitFor();await p.shot("clear-"+t);await b.tap()};
 await empty("待動排面");await p.pass(3000);A.equal(await note("worklist-v1"),"機密甲");A.equal((await rows()).length,2);
 await empty("工作清單");await is("","emptied");await p.until(async()=>(await rows()).join()==="機密乙","only the one out of stock is left on 貨架");
 await p.pass(90000);A.deepEqual(await rows(),["機密乙"]);await p.tab("貨架");await p.pass(1000);
 await R.evaluate(()=>{const c=document.querySelector('.c[data-pos="311:A2"]');for(let i=0;i<2;i++)c.dispatchEvent(new MouseEvent("click",{bubbles:true}))});
 await R.waitForSelector("#fi",{state:"visible"});await R.fill("#fi","555002");await R.fill("#fe","2806");await R.fill("#fq","5");await R.press("#fq","Enter");await R.evaluate(()=>document.getElementById("dim").click());await is("機密乙","written once it is there");await p.tab("純補貨");await p.until(async()=>{const t=await Y.evaluate(()=>document.getElementById("stage").innerText);return /機密乙/.test(t)&&!/機密甲/.test(t)},"純補貨 too");await p.shot("pure-cleared");
 // the button on 純補貨 is the one of 工作清單: same question, same effect on all three, and 貨架 can take it back
 const ask=async t=>{await Y.tap("#pbc");await Y.locator("dialog[open]").waitFor();A.match(await Y.locator("dialog[open]").innerText(),/清空純補貨和工作清單？/);await p.shot("pure-ask");await Y.locator(`dialog[open] button:text-is("${t}")`).tap();await p.pass(1000)},
  qty=()=>p.evaluate(()=>{const s=JSON.parse(localStorage.getItem("rack-v1"));return (s.kv||s)["c:311:A2"]||null}),had=JSON.stringify(await qty());A.match(had,/"555002","2806","5"/);
 await Y.waitForSelector("#pbc",{state:"visible"});await p.shot("pure-buttons");A.ok(await Y.isHidden("#fc"));A.ok(await Y.evaluate(()=>[...document.querySelectorAll("#pb button")].every((b,i,a)=>{const r=b.getBoundingClientRect(),q=i&&a[i-1].getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.height<40&&(!i||r.left>=q.right)})),"the three buttons fit in one row");
 await ask("取消");await p.pass(3000);A.equal(await note("worklist-v1"),"機密乙");A.equal(JSON.stringify(await qty()),had);
 await ask("清空");await is("","emptied from 純補貨");await p.until(async()=>{await p.pass(500);return !/機密乙/.test(await Y.evaluate(()=>document.getElementById("stage").innerText))},"補貨 and 下貨單 empty");await p.shot("pure-emptied");await p.until(async()=>!(await rows()).length,"貨架 too");await p.until(async()=>!/"5"/.test(JSON.stringify(await qty())),"數量 blank");
 await p.tab("工作清單");await p.pass(1000);A.ok(!/機密乙/.test(await Y.evaluate(()=>document.getElementById("stage").innerText)));
 await p.tab("貨架");await p.pass(1000);await R.locator('button:visible:text-is("復原")').first().tap();await p.until(async()=>/"555002","2806","5"/.test(JSON.stringify(await qty())),"taken back on 貨架");
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 清空清單 dates that list tomorrow, over the ends of a month and a year; the other list keeps its date",async()=>{
 for(const [at,from,next,shown,slip] of [["2026-12-31T23:30:00+08:00","2026-12-31","2027-01-01","1/1（五）","1/1"],["2027-02-28T08:00:00+08:00","2027-02-28","2027-03-01","3/1（一）","3/1"]]){
  const g=server();g.env.shift=Date.parse(at)-Date.now();const r=g.post({action:"lock",op:"join",code:code(g),pw:PW,dev:"f".repeat(32)});A.ok(r.ok);g.tok=r.token;
  const p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");const R=p.f("rack.html"),Y=p.f("layout.html");await R.waitForSelector(".c");await p.pass(2000);
  const date=k=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)||"{}").date,k),on=()=>Y.evaluate(()=>[...document.querySelectorAll("#stage .wdate b")].map(b=>b.textContent).join()),there=k=>JSON.parse(g.post({action:"work",op:"get",token:g.tok}).lists[k].data).date;
  const slipDate=async()=>{await p.tab("貨架");await p.pass(500);await R.tap("#slip");const t=await R.textContent("#sd");await R.evaluate(()=>document.getElementById("sdim").click());return t};
  const setTo=async d=>{const b=Y.locator("#stage .wdate").first();await b.tap();const i=Y.locator('dialog[open] input[type="date"]');await i.fill(d);await p.pass(500);if(await Y.locator("dialog[open]").count())await Y.locator('dialog[open] button:text-is("確定")').tap();await p.pass(1500)};
  // both lists stand on another day first
  for(const t of ["工作清單","待動排面"]){await p.tab(t);await p.pass(500);await setTo("2026-11-05")}
  A.deepEqual([await date("worklist-v1"),await date("worklist2-v1")],["2026-11-05","2026-11-05"]);
  const empty=async(t,b,ok)=>{await p.tab(t);await p.pass(500);await Y.waitForSelector(b,{state:"visible"});await p.pass(500);await Y.tap(b);await Y.locator("dialog[open]").waitFor();A.ok((await Y.locator("dialog[open]").innerText()).includes(`日期改成明天 ${shown}。`));await p.shot("tomorrow-ask");await Y.locator(`dialog[open] button:text-is("${ok}")`).tap();await p.pass(1500)};
  await empty("工作清單","#fc","取消");A.equal(await date("worklist-v1"),"2026-11-05","取消 changes nothing");
  await empty("工作清單","#fc","清空");A.deepEqual([await date("worklist-v1"),await date("worklist2-v1")],[next,"2026-11-05"]);A.equal(await on(),shown);await p.until(async()=>{await p.pass(500);return there("work")===next},"in the sheet");
  await p.tab("純補貨");await p.until(async()=>await on()===shown+","+slip,"both dates on 純補貨");await p.shot("tomorrow-pure");A.equal(await slipDate(),slip);
  // still changed by hand, and again from 純補貨's own button
  await p.tab("工作清單");await p.pass(500);await setTo(from);A.equal(await date("worklist-v1"),from);A.equal(await slipDate(),from.slice(5).split("-").map(Number).join("/"));
  await empty("純補貨","#pbc","清空");A.equal(await date("worklist-v1"),next);A.equal(await date("worklist2-v1"),"2026-11-05");
  await empty("待動排面","#fc","清空");A.equal(await date("worklist2-v1"),next);await p.until(async()=>{await p.pass(500);return there("work2")===next},"待動排面 in the sheet");
  // another device gets it
  const q=await device(g,phone);await q.go();await unlock(q);await q.tab("純補貨");await q.until(async()=>{await q.pass(1000);return (await q.f("layout.html").evaluate(()=>document.querySelector("#stage .wdate b").textContent))===shown},"other device");
  A.deepEqual(p.errors.concat(q.errors),[]);await q.context().close();await p.context().close()}});

test(phone+": 雜物 without an item: typed, kept, and restocked like any other product",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");const R=p.f("rack.html"),Y=p.f("layout.html");await R.waitForSelector(".c");await p.pass(2000);
 const open=pos=>R.evaluate(s=>{const c=document.querySelector(`.c[data-pos="${s}"]`);for(let i=0;i<2;i++)c.dispatchEvent(new MouseEvent("click",{bubbles:true}))},pos),shut=()=>R.evaluate(()=>document.getElementById("dim").click());
 const kv=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("rack-v1")).kv),at=async k=>((await kv())[k]||{}).v||null,names=pos=>R.$$eval(`.c[data-pos="${pos}"] div`,a=>a.map(x=>x.textContent).join());
 const good=async(i,e,q)=>{await R.fill("#fi",i);await R.fill("#fe",e);await R.fill("#fq",q);await R.tap("#fa")},sundry=async(n,q)=>{await R.tap("#fs");A.equal(await R.evaluate(()=>document.activeElement.id),"fo");A.equal(await R.getAttribute("#fo","inputmode"),null);await R.fill("#fo",n);if(q)await R.fill("#fq",q);await p.shot("sundry-typing");await R.tap("#fa")};
 const list=()=>R.$$eval("#list .l,#list .by",a=>a.map(x=>x.matches(".by")?x.textContent:x.querySelector(".nm").textContent).join()),framed=()=>R.$$eval(".c.dn",a=>a.map(c=>c.dataset.pos).join()),note=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("worklist-v1")||"{}").note||"");
 await open("311:A1");A.equal(await R.isVisible("#fi"),true);A.equal(await R.getAttribute("#fi","inputmode"),"numeric");
 await good("555001","2805","12");await R.tap("#fs");await R.tap("#fa");A.match(await R.getAttribute("#fo","class"),/bad/,"no name");await R.tap("#fs");A.equal(await R.isVisible("#fi"),true,"back to the item");
 await sundry(" 膠膜 ","3");A.equal(await R.isVisible("#fi"),true,"the item field again");A.equal(await R.isVisible("#fo"),false);await good("555002","2806","5");
 A.equal(await names("311:A1"),"機密甲,膠膜,機密乙");const id=(await at("c:311:A1"))[1][0];A.match(id,/^0\d{5}$/);A.equal(await at("n:"+id),"膠膜");
 A.ok(!(await R.textContent("#bl")).includes(id),"its number is not shown");A.equal((await R.$$("#bl .d")).length,3,"a circle too");await p.shot("sundry");
 // the same name elsewhere is the same thing; 復原 takes only the row
 await shut();await open("311:A2");await sundry("膠膜");A.equal((await at("c:311:A2"))[0][0],id);await R.tap("#undo2");A.equal(await at("c:311:A2"),null);A.equal(await names("311:A1"),"機密甲,膠膜,機密乙");await sundry("空箱");await shut();
 // the server has it, and a second device shows it
 await p.until(async()=>{await p.pass(1000);return /膠膜/.test(JSON.stringify(g.gs.lockedRack_(g.SP)))&&/空箱/.test(JSON.stringify(g.gs.lockedRack_(g.SP)))},"on the server");
 const q=await device(g,phone);await q.go();await unlock(q);await q.tab("貨架");await q.until(()=>q.f("rack.html"),"rack 2");await q.until(async()=>{await q.pass(1000);return await q.f("rack.html").$$eval('.c[data-pos="311:A1"] div',a=>a.map(x=>x.textContent).join())==="機密甲,膠膜,機密乙"},"other device");await q.context().close();
 // red: its pallet comes down; written by its name alone, also without any 效期
 await open("311:A3");await sundry("膠膜");await R.tap("#bl .dt");await R.tap("#bl .dt");await shut();await p.until(async()=>await list()==="膠膜,同版其他,機密甲,機密乙","red");A.equal((await framed()).split(",").length,1,"one of the two pallets");
 A.ok(!(await R.textContent("#list")).includes(id));await p.until(async()=>{await p.pass(1000);return await note()==="膠膜"},"in 工作清單");
 await open("311:A3");await R.tap("#bl .dt");await shut();await p.until(async()=>await list()==="","mark off");await p.until(async()=>{await p.pass(1000);return await note()===""},"out again");
 // 補 of the whole pallet, 下貨單, yellow, 取消 with the question
 await open("311:A1");await R.tap("#take");await R.tap('#mn button:text-is("整版都補")');await shut();await p.until(async()=>await list()==="機密甲,膠膜,機密乙","whole pallet");await p.shot("sundry-list");
 await open("311:A2");await R.tap("#bl .dt");await R.tap("#bl .dt");await shut();A.equal(await framed(),"311:A1,311:A2");await R.tap("#slip");A.ok((await R.$$eval("#sl .x >> nth=1 >> div",a=>a.map(x=>x.textContent).join()))==="2,,空箱,311,A2");A.ok(!(await R.textContent("#sl")).includes(id));await R.evaluate(()=>document.getElementById("sdim").click());
 await open("311:A2");await R.tap("#take");A.equal(await R.textContent("#ms"),"空箱 沒補到 請確認");await R.tap("#mn button");await R.tap("#bl .dt");await shut();A.equal(await framed(),"311:A1");
 // 收發: red by itself. A numbered product of the same name stays another one
 await R.tap('.rk:text-is("收發")');await open("000:A1");await sundry("機密丙");await good("555003","2807","9");await shut();A.equal(await framed(),"311:A1,000:A1");
 await p.until(async()=>{await p.pass(1000);return (await note()).split("\n").sort().join()===["機密甲","膠膜","機密乙","機密丙","機密丙（雜物）"].sort().join()},"five lines");
 await p.tab("純補貨");await p.until(async()=>{const t=await Y.evaluate(()=>document.getElementById("stage").innerText);return /膠膜/.test(t)&&/機密丙（雜物）/.test(t)&&!t.includes(id)},"純補貨");await p.shot("sundry-pure");
 // 清空清單: as for any other product
 await p.tab("工作清單");await p.pass(500);await Y.waitForSelector("#fc",{state:"visible"});await Y.tap("#fc");await Y.locator('dialog[open] button:text-is("清空")').tap();
 await p.until(async()=>{await p.pass(1000);const a=await at("c:311:A1");return a&&a[0][2]===""},"cleared");await p.pass(90000);
 A.deepEqual(await at("c:311:A1"),[["555001","2805",""],[id,"",""],["555002","2806",""]]);A.equal(await at("c:000:A1"),null);A.equal(await framed(),"");A.equal(await list(),"");A.equal(await note(),"");
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 補 of a pallet with only yellow on it asks nothing; with no colour it asks",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}};
  Object.assign(o.kv,{"n:600001":{t,v:"鈣鎂鋅"},"n:600002":{t,v:"葉黃素"},"n:600003":{t,v:"魚油"},"n:600004":{t,v:"口罩"},"n:600005":{t,v:"藻油"},"c:311:C9":{t,v:[["600001","2812","60"],["600002","2808","460"]]},"c:311:C8":{t,v:[["600002","2809","5"],["600003","2809","6"]]},"c:311:C7":{t,v:[["600001","2901","5"],["600005","2809","6"]]},"m:work:600001":{t,v:"s"}});
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.waitForSelector("#list .l");
 const open=pos=>R.evaluate(s=>{const c=document.querySelector(`.c[data-pos="${s}"]`);for(let i=0;i<2;i++)c.dispatchEvent(new MouseEvent("click",{bubbles:true}))},pos),shut=()=>R.evaluate(()=>document.getElementById("dim").click());
 // the list as it is read: the products, with the headings of its parts between them
 const list=()=>R.$$eval("#list .l,#list .by",a=>a.map(x=>x.matches(".by")?x.textContent:x.querySelector(".nm").textContent).join()),is=(v,what)=>p.until(async()=>await list()===v,what);
 const note=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("worklist-v1")||"{}").note||""),mark=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("rack-v1")).kv["m:work:600001"].v),framed=()=>R.$$eval(".c.dn",a=>a.map(c=>c.dataset.pos).join());
 await is("待補,鈣鎂鋅","waits");A.equal(await framed(),"");
 await open("311:C9");await R.tap("#take");A.equal(await R.isVisible("#mdim"),false,"asks nothing");await is("鈣鎂鋅,同版其他,葉黃素","yellow is restocked, the rest is not");A.equal(await framed(),"311:C9");A.equal(await mark(),"s","stays yellow");
 await p.until(async()=>{await p.pass(1000);return await note()==="鈣鎂鋅"},"in 工作清單");await p.shot("yellow");
 await R.tap("#take");await is("待補,鈣鎂鋅","取消 = as before");A.equal(await framed(),"");A.equal(await mark(),"s");A.equal(await R.isVisible("#mdim"),false);
 await R.tap("#take");await is("鈣鎂鋅,同版其他,葉黃素","again");await R.tap("#undo2");await is("待補,鈣鎂鋅","復原 too");await shut();
 // its earliest 效期 is on another pallet: that one is still not brought down for it
 await open("311:C7");await R.tap("#take");A.equal(await R.isVisible("#mdim"),false);await is("同版其他,藻油,待補,鈣鎂鋅","waits for the earlier one");A.equal(await framed(),"311:C7");await R.tap("#take");await shut();
 await open("311:C8");await R.tap("#take");await R.waitForSelector("#mdim",{state:"visible"});A.equal(await R.textContent("#ms"),"這版沒有點紅、點黃的商品");await p.shot("no-colour");await R.tap('#mn button:text-is("只下這版")');A.equal(await framed(),"311:C8");
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 補貨, several 現場效期 or OD: all seen while typing, the cursor stays where it is put",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}};
  Object.assign(o.kv,{"n:600001":{t,v:"NV葉黃素"},"n:600002":{t,v:"善存菌"},"n:600003":{t,v:"魚油"},"c:311:A1":{t,v:[["600001","2801","5"],["600002","2805","240"]]},"m:work:600001":{t,v:"u"},"m:work:600002":{t:t+1,v:"u"},"m:work:600003":{t:t+2,v:"u"},
   "p:work:001:A0":{t,v:{600001:["0001","2801","2901","2903"]}}});o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.waitForSelector("#list .l");await R.$eval("#list",e=>e.scrollIntoView());
 const line=i=>R.locator(`#list .l[data-key="${i}"]`),kept=()=>p.evaluate(()=>(JSON.parse(localStorage.getItem("rack-v1")).kv["p:work:001:A0"].v||{})[600001]);
 const F=R.locator("#vb textarea"),open=async i=>{await R.evaluate(()=>document.getElementById("vdim").click());await line(i).tap();await F.tap();await p.pass(50);await wait()},val=()=>F.inputValue(),at=()=>F.evaluate(f=>f.selectionStart),to=n=>F.evaluate((f,n)=>f.setSelectionRange(n,n),n),key=async(k,n=1)=>{while(n--)await p.keyboard.press(k)},wait=()=>new Promise(r=>setTimeout(r,60));
 const whole=f=>f.evaluate(e=>e.scrollHeight<=e.clientHeight+1&&e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth);
 await open(600001);A.equal(await val(),"2801、2901、2903");A.equal(await at(),14,"opens behind the last one");A.ok(await whole(F),"all three seen");await p.shot("dates-open");
 // a tap on the first date puts the cursor there, and it stays
 const b=await F.boundingBox();await p.touchscreen.tap(b.x+18,b.y+18);await p.pass(500);await wait();A.ok(await at()<=4,"cursor in the first date: "+await at());await p.touchscreen.tap(b.x+(b.height<50?130:18),b.y+b.height-16);await p.pass(500);await wait();A.ok(await at()>=10,"and in the last one: "+await at());
 // the first is replaced: nothing else changes, the cursor goes on from there
 await to(4);await key("Backspace",4);A.equal(await val(),"、2901、2903");A.equal(await at(),0);A.deepEqual(await kept(),["2901","2903"]);await p.keyboard.type("2802");A.equal(await val(),"2802、2901、2903");A.equal(await at(),4);A.deepEqual(await kept(),["2802","2901","2903"]);
 // one more in between, behind a date and before one
 await p.keyboard.type("2805");A.equal(await val(),"2802、2805、2901、2903");A.equal(await at(),9);A.ok(await whole(F),"four seen");await to(0);await p.keyboard.type("2712");A.equal(await val(),"2712、2802、2805、2901、2903");A.equal(await at(),4);
 // a 「、」 deleted comes back, the cursor is before it: deleting just goes on
 await to(10);await key("Backspace");A.equal(await val(),"2712、2802、2805、2901、2903");A.equal(await at(),9);await key("Backspace",4);A.equal(await val(),"2712、、2805、2901、2903");A.equal(await at(),5);A.deepEqual(await kept(),["2712","2805","2901","2903"]);
 // at the end as before; a month alone
 await key("Control+End");await p.keyboard.type("05");A.equal(await val(),"2712、2805、2901、2903、05");A.ok(await whole(F));await key("Enter");await p.pass(100);A.equal(await val(),(await kept()).map(e=>e[4]?e.slice(2,4):e).join("、"));await p.shot("dates-five");
 // one that is typed from nothing: one line until it does not fit
 await open(600002);await p.keyboard.type("280429");A.equal(await val(),"2804、29");A.equal(await F.evaluate(f=>f.offsetHeight),40);await p.keyboard.type("01");A.equal(await val(),"2804、2901");A.ok(await whole(F));await p.shot("dates-two");
 // OD the same
 const O=F;await open(600003);await p.keyboard.type("122801050110");A.equal(await O.inputValue(),"1228、0105、0110");A.ok(await whole(O));await p.shot("od-open");
 const o=await O.boundingBox();await p.touchscreen.tap(o.x+18,o.y+18);await p.pass(500);await wait();A.ok(await O.evaluate(f=>f.selectionStart)<=4);await O.evaluate(f=>f.setSelectionRange(4,4));await key("Backspace",4);await p.keyboard.type("1230");A.equal(await O.inputValue(),"1230、0105、0110");A.equal(await O.evaluate(f=>f.selectionStart),4);await key("Enter");await p.pass(100);A.equal(await val(),"12/30、1/5、1/10");await p.shot("dates-done");
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 補貨 is four 品名 a row on one line each; a tap opens item, places, 效期, 數量 and 現場效期 with the day it was typed",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}};
  [["600001","鈣鎂鋅"],["600002","葉黃素"],["600003","魚油"],["600004","口罩"],["600005","琥金薑黃膠囊"],["600006","KS UCII"],["012345","膠膜"]].forEach(([i,v])=>{o.kv["n:"+i]={t,v}});
  Object.assign(o.kv,{"c:311:C9":{t,v:[["600001","2904","126"],["600002","2808","460"],["600001","2812","60"]]},"c:205:A10":{t,v:[["600001","2811","300"],["600002","2809","7"]]},"c:205:B18":{t,v:[["600001","3001",""]]},"c:311:C8":{t,v:[["600003","2809","6"]]},"c:311:C7":{t,v:[["600005","2901","5"],["600006","2901","5"],["012345","",""]]}});
  ["600001","600005","600006","012345","600004"].forEach((i,n)=>{o.kv["m:work:"+i]={t:t+n,v:"u"}});o.kv["m:work:600003"]={t,v:"s"};
  // from before: 「上次」, without a day; and a 效期 left over from 待動排面 is no day
  o.kv["p:work:001:A0"]={t,v:{600001:["0001","2810","2904"]}};o.kv["p:work:005:A0"]={t,v:{600005:["2801"]}};o.kv["p:work2:001:A0"]={t,v:{600001:["2801"]}};
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 let R;const start=async()=>{await p.go();await p.tab("貨架");await p.pass(3000);R=p.f("rack.html");await R.waitForSelector("#list .l");await R.$eval("#zone",e=>e.scrollIntoView())};await start();
 const L=i=>R.locator(`#list .l[data-key="${i}"]`),text=i=>L(i).textContent(),kv=k=>p.evaluate(k=>(JSON.parse(localStorage.getItem("rack-v1")).kv[k]||{}).v,k),body=async()=>(await R.locator("#vb").innerText()).split(/\s+/).filter(Boolean).join(),shut=()=>R.locator("#vdim").tap({position:{x:20,y:500}});
 A.equal(await R.$("#inf"),null);
 const fits=async w=>{const B=await R.$$eval("#list .l",a=>a.map(l=>{const r=l.getBoundingClientRect(),m=l.querySelector(".nm"),q=l.querySelector(".tn").getBoundingClientRect();return {k:l.dataset.key,x:Math.round(r.x),y:r.y,h:r.height,over:m.scrollWidth-m.clientWidth,right:q.width?q.right-r.right:0,s:parseFloat(getComputedStyle(l).fontSize)}}));
  A.equal(new Set(B.map(b=>b.x)).size,4,"four columns");A.ok(B.every(b=>b.h===B[0].h&&b.over<=0&&b.right<8),w+": one line, nothing cut "+JSON.stringify(B));return B};
 let B=await fits("phone");A.equal(B.find(b=>b.k==="600006").s,16);A.ok(B.find(b=>b.k==="600005").s<16,"smaller by itself");
 A.deepEqual(await Promise.all([600001,600005,600006,600003,600004,600002].map(text)),["鈣鎂鋅（翻）","琥金薑黃膠囊（大翻）","KS UCII","魚油","口罩","葉黃素"].map(x=>x));await p.shot("four");
 const size=p.viewportSize();await p.setViewportSize({width:360,height:size.height});await p.pass(200);await p.until(async()=>await fits("360"),"360");await p.shot("four-360");
 // the window: the pallet that comes down first, a line for each place, no keyboard by itself, no made-up day
 await L(600001).tap();await R.waitForSelector("#vdim",{state:"visible"});await p.shot("window-360");await p.setViewportSize(size);await p.pass(200);await p.shot("window");
 A.equal(await R.innerText("#vi"),"600001");A.equal(await R.innerText("#vt"),"鈣鎂鋅（翻）");A.equal(await body(),"貨架,205,A10,2811,300,311,C9,2812,60,2904,126,205,B18,3001,—,現場效期");
 A.equal(await R.evaluate(()=>new Set([...document.querySelectorAll("#vp .pl")].map(e=>e.getBoundingClientRect().y)).size),3);A.ok(await R.$$eval("#vp .eq",a=>a.every(e=>e.offsetHeight<45&&e.scrollWidth<=e.clientWidth)),"one line each");
 A.equal(await R.inputValue("#vb textarea"),"2810、2904");A.equal(await R.evaluate(()=>document.activeElement.tagName),"BODY");
 // typed anew: today is the day; 復原 brings both back
 const day=await p.evaluate(()=>{const d=new Date();return [d.getMonth()+1,d.getDate()]}),md=day.map(n=>String(n).padStart(2,"0")).join("");
 await R.tap("#vb textarea");await R.fill("#vb textarea","2810");await p.until(async()=>(await kv("p:work:001:A0"))[600001].join()==="2810","kept");A.deepEqual(await kv("p:work2:001:A0"),{600001:[md]});A.equal(await R.innerText("#vt"),"鈣鎂鋅（大翻）");A.match(await body(),new RegExp(`現場效期,（${day.join("/")}盤）$`));await p.shot("window-day");
 await R.press("#vb textarea","Enter");A.equal(await R.isVisible("#vdim"),true);A.equal(await R.evaluate(()=>document.activeElement.tagName),"BODY");
 await shut();A.equal(await R.isVisible("#vdim"),false);A.equal(await text(600001),"鈣鎂鋅（大翻）");
 await R.tap("#undo");A.deepEqual((await kv("p:work:001:A0"))[600001].slice(-2),["2810","2904"]);A.deepEqual(await kv("p:work2:001:A0"),{600001:["2801"]});
 // emptied: no 效期, no day
 await L(600005).tap();await R.fill("#vb textarea","2802");A.match(await body(),/盤/);await R.fill("#vb textarea","");A.doesNotMatch(await body(),/盤/);A.equal(await kv("p:work2:005:A0"),null);await R.fill("#vb textarea","2803");await shut();
 // the other parts, 雜物 without an item, and OD for what is out of stock
 for(const [i,b] of [["600002","貨架,205,A10,2809,7,311,C9,2808,460,現場效期"],["600003","貨架,311,C8,2809,6,現場效期"],["012345","貨架,311,C7,—,—,現場效期"]]){await L(i).tap();A.equal(await body(),b);await shut()}
 await L(600004).tap();A.equal(await R.innerText("#vt"),"口罩（缺貨）");A.equal(await body(),"OD");await R.tap("#vb textarea");await R.fill("#vb textarea","105");await p.shot("window-od");await shut();await L(600004).tap();A.equal(await R.inputValue("#vb textarea"),"1/5");await shut();
 // a long press still picks the line up, and opens nothing
 const b=await L(600002).boundingBox(),c=await p.context().newCDPSession(p),at=(t,y)=>c.send("Input.dispatchTouchEvent",{type:t,touchPoints:t==="touchEnd"?[]:[{x:b.x+30,y}]});
 await at("touchStart",b.y+15);await p.pass(500);await p.until(()=>R.isVisible("#gh"),"picked up");await at("touchEnd");await p.pass(100);A.equal(await R.isVisible("#vdim"),false);A.equal(await R.isVisible("#gh"),false);
 // the day stays: another day, the page opened anew
 await p.pass(26*HOUR);await start().catch(()=>{});if((await p.tabs()).length===8){await L(600005).tap();A.match(await body(),new RegExp(`（${day.join("/")}盤）$`))}
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": same 效期: of the pallets with one item only, C first, then the smaller 數量; the others as before",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 const blank=await p.evaluate(()=>localStorage.getItem("rack-v1"));let n=0;const X="600001",Y="600002",Z="600003";
 const slip=R=>R.evaluate(()=>{document.getElementById("slip").click();const v=[...document.querySelectorAll("#sl .x")].map(x=>[...x.children].map(y=>y.textContent)).filter(x=>x[3]).map(x=>x[3]+":"+x[4]).join();document.getElementById("sdim").click();return v});
 // the racks as given and what is marked; which pallets come down
 const downs=async(pals,want,what,marks)=>{const t=g.now()-9e5+(++n)*1000;
  await p.evaluate(([b,pals,marks,t])=>{const o=JSON.parse(b||"null")||{v:1,kv:{}},was=JSON.parse(localStorage.getItem("rack-v1")||"{}").kv||{};for(const k in was)if(/^[cmp]:/.test(k))o.kv[k]={t,v:null};
   for(const i of ["600001","600002","600003"])o.kv["n:"+i]={t,v:"品"+i};for(const k in pals)o.kv["c:"+k]={t,v:pals[k]};for(const k in marks)o.kv["m:work:"+k]={t,v:marks[k]};
   o.rev=Date.now()+t%1e6;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(o.rev))},[blank,pals,marks||{[X]:"u"},t]);
  await p.go();await p.tab("貨架");const R=p.f("rack.html");await R.waitForSelector("#list .l");
  A.equal(await slip(R),want,what);
  A.equal(await R.$$eval(".c.dn",a=>a.map(c=>c.dataset.pos).sort().join()),want.split(",").sort().join(),what+", frames")};
 await downs({"311:A1":[[X,"2805","50"]],"311:B2":[[X,"2805","9"]]},"311:B2","smaller 數量, as a number");
 await downs({"311:A1":[[X,"2805","5"]],"311:C2":[[X,"2805","50"]]},"311:C2","C before 數量");
 await downs({"311:C1":[[X,"2805","50"]],"311:C2":[[X,"2805","9"]]},"311:C2","both on C");
 await downs({"311:A1":[[X,"2804","50"]],"311:C2":[[X,"2805","1"]]},"311:A1","earlier 效期 before C");
 await downs({"311:C1":[[X,"","1"]],"311:A2":[[X,"2905","50"]]},"311:A2","written 效期 before none");
 await downs({"311:C1":[[X,"","1"]],"311:A2":[[X,"2805","50",1]]},"311:A2","only the month is written too");
 await downs({"311:C1":[[X,"","1"],[Y,"2801","1"]],"311:A2":[[X,"2905","50"],[Y,"2901","1"]]},"311:A2","also with several items");
 await downs({"311:A1":[[X,"2805",""]],"311:A2":[[X,"2805","90"]]},"311:A2","數量 not written = last");
 await downs({"311:A1":[[X,"2805","5"],[X,"2805","6"]],"311:A2":[[X,"2805","9"]]},"311:A2","two rows count together");
 await downs({"311:A1":[[X,"2805","50"],[Y,"2805","1"]],"311:C2":[[X,"2805","5"],[Y,"2806","1"]]},"311:A1","several items on both: as before");
 await downs({"311:A1":[[X,"2805","50"],[Y,"2805","1"]],"311:C2":[[X,"2805","5"]]},"311:A1","one against several: as before");
 await downs({"311:A1":[[X,"2805","5"]],"311:A2":[[X,"2805","50"],[Y,"2805","1"]]},"311:A2","fewest pallets still first",{[X]:"u",[Y]:"u"});
 await downs({"311:A1":[[X,"2805","50"]],"205:C3":[[X,"2805","9"]],"311:B4":[[Y,"2805","7"]],"311:C5":[[Y,"2805","8"]]},"311:C5,205:C3","two items, two racks",{[X]:"u",[Y]:"u"});
 await downs({"311:A1":[[X,"2805","50"]],"311:A2":[[X,"2805","5"]],"311:A3":[[Z,"2805","5"]]},"311:A3","yellow brings none down",{[X]:"s",[Z]:"u"});
 // 補 by hand keeps the pallet that was chosen by hand
 await downs({"311:A1":[[X,"2805","50"]],"311:A2":[[X,"2805","5"]]},"311:A2","before 補");const R=p.f("rack.html");
 await R.evaluate(()=>{const c=document.querySelector('.c[data-pos="311:A2"]');for(let i=0;i<2;i++)c.dispatchEvent(new MouseEvent("click",{bubbles:true}))});await R.tap("#take");await R.tap("#mn button");await R.evaluate(()=>document.getElementById("dim").click());
 await R.evaluate(()=>{const c=document.querySelector('.c[data-pos="311:A1"]');for(let i=0;i<2;i++)c.dispatchEvent(new MouseEvent("click",{bubbles:true}))});await R.tap("#take");
 A.equal(await slip(R),"311:A1","by hand");
 A.deepEqual(p.errors,[]);await p.context().close()});
}
