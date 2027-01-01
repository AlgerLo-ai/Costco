// npm test (or PHONE=iPhone node --test --test-name-pattern="…" tests/page.js for some of them)   — the built pages in docs/ in a phone-size Chromium with touch, against the real Code.gs
// on a pretend spreadsheet (gs-mock.js). Nothing goes to Google. SHOTS=folder keeps screenshots, PHONE=iPhone or Android runs one of them.
process.env.TZ="Asia/Taipei";
const all=require("node:test"),A=require("node:assert/strict"),fs=require("fs"),path=require("path"),{chromium,devices}=require("playwright"),{make,sampleMvm}=require("./gs-mock.js");
// four files run a share of these tests each, side by side (page.iPhone.0.test.js …): PHONE = that phone, PART = every other test
let nth=0;const test=(...a)=>process.env.PART&&nth++%2!==+process.env.PART?0:all(...a);test.before=all.before;test.after=all.after;
const DOCS=path.join(__dirname,"..","docs"),SITE="https://algerlo-ai.github.io/Costco/",HOUR=36e5,PW="abcd1234";
const PHONES={iPhone:devices["iPhone 15"],Android:devices["Pixel 7"]};
const TYPES={".html":"text/html",".js":"text/javascript"};
const tabs=()=>({"FY27 MVM":sampleMvm(27,{fyStart:new Date(2026,7,31)}),"FY26 MVM":sampleMvm(26,{fyStart:new Date(2025,8,1)}),
 item:{values:[["位置","item","品名","標示","範圍"],["E9","555001","機密甲","",""],["D1","555002","機密乙","",""],["E1","","","MVM",""],["","555003","機密丙","",""]]},"預計排面":{values:[["x"]]}});
const unzip=b=>{const o={};for(let i=b.readUInt32LE(b.length-6),n=b.readUInt16LE(b.length-12);n--;){const m=b.readUInt16LE(i+10),z=b.readUInt32LE(i+20),k=b.readUInt16LE(i+28),at=b.readUInt32LE(i+42),name=b.toString("utf8",i+46,i+46+k),d=b.subarray(at+30+k,at+30+k+z);o[name]=(m?require("zlib").inflateRawSync(d):d).toString("utf8");i+=46+k}return o};
let browser;test.before(async()=>{browser=await chromium.launch()});test.after(()=>browser.close());
function server(t){const g=make(t||tabs());g.down=false;g.log=[];return g}
async function device(g,phone){
 const c=await browser.newContext({...PHONES[phone||"iPhone"],defaultBrowserType:undefined,deviceScaleFactor:1});await c.clock.install({time:g.now()});
 const errors=[],p0={newer:""};
 await c.route("**/*",async r=>{const u=new URL(r.request().url());
  if(u.href.startsWith(SITE)){if(p0.newer&&/^\/Costco\/(index\.html)?$/.test(u.pathname))return r.fulfill({body:fs.readFileSync(path.join(DOCS,"index.html"),"utf8").replace(/data-v="[0-9a-f]+"/,`data-v="${p0.newer}"`),contentType:"text/html"});const f=path.join(DOCS,u.pathname.slice(8)||"index.html");return fs.existsSync(f)?r.fulfill({body:fs.readFileSync(f),contentType:TYPES[path.extname(f)]||"text/plain"}):r.fulfill({status:404})}
  if(u.host==="script.google.com"){if(g.down)return r.abort();const q=r.request();g.log.push({m:q.method(),u:u.href,b:q.postData()});if(g.slow)await new Promise(x=>setTimeout(x,g.slow));
   if(q.method()==="POST")return r.fulfill({contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(g.post(JSON.parse(q.postData())))});
   return r.fulfill({contentType:"text/javascript",body:g.get(Object.fromEntries(u.searchParams))})}
  return r.abort()});
 const p=await c.newPage();p.on("pageerror",e=>errors.push(String(e)));p.errors=errors;p.site=p0;
 p.f=n=>p.frames().find(f=>f.url().includes(n));p.tabs=()=>p.$$eval("#tabs button",b=>b.map(x=>x.textContent));
 // 貨架 starts with 速記 for the 管理者: put away here, the tests that want it open it (tab0 leaves it)
 p.tab0=t=>p.tap(`#tabs button:text-is("${t}")`);
 p.off=async()=>{for(let i=0;i<200;i++){try{const R=p.f("rack.html");if(R&&await R.evaluate(()=>document.readyState==="complete"&&!!document.querySelector("#grid .c"))){if(await R.isVisible("#sk")){await R.evaluate(()=>document.getElementById("skx").click());await p.waitForSelector("#bar",{state:"visible"})}return}}catch(e){}await new Promise(r=>setTimeout(r,25))}};
 p.tab=async t=>{if(await p.evaluate(()=>(document.querySelector("#tabs .on")||{}).textContent)==="貨架")await p.off();await p.tab0(t==="純補貨"?"貨架":t);if(/貨架|純補貨/.test(t))await p.off();if(t==="純補貨")await p.tap("#ex")};   // 純補貨 is no tab: 匯出 on 貨架 shows it
 p.until=async(f,what)=>{for(let i=0;i<120;i++){try{if(await f())return}catch(e){}await new Promise(r=>setTimeout(r,50))}throw Error("not in time: "+what)};
 p.go=async()=>{await p.goto(SITE);await p.waitForSelector("#tabs",{state:"attached"});if(await p.evaluate(()=>(document.querySelector("#tabs .on")||{}).textContent)==="貨架")await p.off()};
 p.pass=async ms=>{g.env.shift+=ms;await c.clock.fastForward(ms)};
 p.all=()=>Promise.all(p.frames().map(f=>f.evaluate(()=>document.documentElement.outerHTML)));
 p.shot=async n=>{if(process.env.SHOTS)await p.screenshot({path:path.join(process.env.SHOTS,`${phone||"iPhone"}-${n}.png`)})};
 return p}
// a finger held on a, taken to b
async function holdTo(p,Y,a,b){const at=q=>Y.evaluate(q=>{const e=document.querySelector(q),r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]},q),A1=await at(a),B1=await at(b),ev=(t,x,y,q)=>Y.evaluate(([t,x,y,q])=>(q?document.querySelector(q):window).dispatchEvent(new PointerEvent(t,{bubbles:true,clientX:x,clientY:y,pointerId:7,pointerType:"touch",isPrimary:true})),[t,x,y,q]);
 await ev("pointerdown",...A1,a);await p.pass(450);await ev("pointermove",...B1);await p.shot("held");await ev("pointerup",...B1);await p.pass(600)}
function code(g){g.env.alerts.length=0;g.gs.adminCode();return /：([A-Za-z]{5})\n/.exec(g.env.alerts[0])[1]}
const ALL=["MVM","預計排面","工作清單","待動排面","貨架","Layout","Code"],TWO=["MVM","密碼"];
async function join(p,c,pw,pw2){await p.fill("#cd",c);await p.fill("#p1",pw);await p.fill("#p2",pw2||pw);await p.tap("#card .go")}
async function unlock(p,pw){await p.tab("密碼");await p.fill("#p1",pw||PW);await p.tap("#card .go");await p.until(async()=>(await p.tabs()).length===7,"unlock")}
// a server that is locked already, with the admin's password PW (set by a device of its own)
function locked(t){const g=server(t);const r=g.post({action:"lock",op:"join",code:code(g),pw:PW,dev:"f".repeat(32)});A.ok(r.ok);g.tok=r.token;return g}
// a slider of 字體大小 set to v, the way a finger does it: input while it moves, change when it is let go
const slide=async(Y,k,v)=>{await Y.$eval(`#pt input[data-f="${k}"]`,(e,v)=>{e.value=v;e.dispatchEvent(new Event("input",{bubbles:true}));e.dispatchEvent(new Event("change",{bubbles:true}))},v)};
// the brackets of 補貨 on 工作清單 or 純補貨, each with the lines it stands beside (two may share one)
const brackets=Y=>Y.$$eval("#stage .wrb .pg",a=>[].concat(...a.map(q=>{const L=[...q.querySelectorAll(".ln")];if(!q.classList.contains("ov"))return [L.map(l=>l.textContent)];
 const out=[],open={};for(const l of L)for(const b of l.querySelectorAll(".pb")){const k=b.classList.contains("far");if(b.classList.contains("a"))out.push(open[k]=[]);open[k].push(l.textContent)}return out})));
// the same for 補貨 on 貨架, with the grey others (*) of its pallets
const rackPals=(R,q='#list .l:is([data-s="a"],[data-s="o"])')=>R.$$eval(q,a=>{const out=[],open={};for(const l of a)for(const k of ["p","g"])if(l.classList.contains(k+"b")){if(l.classList.contains(k+"a"))out.push(open[k]=[]);open[k].push((l.classList.contains("o")?"*":"")+l.querySelector(".nm").textContent)}return out});
const bare=a=>a.map(x=>x.map(l=>l.replace(/（.*）/,"")).join()).join(" / ");
const mvmText=p=>p.f("mvm.html").evaluate(()=>document.body.innerText);
const pick=(p,fy,v)=>p.f("mvm.html").evaluate(([fy,v])=>{const f=document.getElementById("fy"),k=document.getElementById("pick");f.value=fy;f.dispatchEvent(new Event("change",{bubbles:true}));k.value=[...k.options].find(o=>o.textContent.trim()===v||o.value===v).value;k.dispatchEvent(new Event("change",{bubbles:true}))},[fy,v]);

for(const phone of Object.keys(PHONES).filter(n=>!process.env.PHONE||n===process.env.PHONE)){
const slipUp=R=>R.$eval("#sdim",e=>!e.hidden),slipAt=R=>R.$$eval("#sl .x",a=>a.map(x=>x.dataset.pos).join());   // 下貨單 is there (it fades out, so it can be seen a little longer); its pallets
test(phone+": first start with the lock off, set the first password, change, invite, lock",async()=>{
 const g=server(),p=await device(g,phone);await p.go();await p.until(async()=>(await p.tabs()).length===7,"open while off");A.deepEqual(await p.tabs(),ALL);await p.shot("off");await p.until(async()=>!await p.$("#op"),"開頭畫面 goes");
 await p.tap("#key");await p.waitForSelector("#cd");
 await join(p,"ABCDE","abc1","abc1");A.equal(await p.textContent(".er"),"要 8–12 位");await join(p,"ABCDE","abcdefgh");A.equal(await p.textContent(".er"),"還少數字");await join(p,"ABCDE","12345678");A.equal(await p.textContent(".er"),"還少英文字母");
 await join(p,"ABCDE","密碼abcd12");A.equal(await p.textContent(".er"),"只能用半形英數字和符號");await join(p,"ABCDE",PW,"abcd1235");A.equal(await p.textContent(".er"),"兩次不一樣");await p.shot("rules");
 await join(p,"ABCDE",PW);await p.until(async()=>/邀請碼錯誤/.test(await p.textContent(".er")),"wrong code");
 await join(p,code(g),PW);await p.until(async()=>await p.isHidden("#lk"),"joined");A.deepEqual(await p.tabs(),ALL);
 await p.tap("#key");await p.waitForSelector("#sls .sl");A.equal((await p.$$("#sls .sl")).length,4);await p.shot("admin");
 await p.tap('[data-add="1"]');await p.fill("#nm","小明");await p.tap("#card .go");await p.waitForSelector(".big");const inv=await p.textContent(".big");A.match(inv,/^[A-Za-z]{5}$/);await p.shot("invite");
 // the colleague, on a phone of their own
 const q=await device(g,phone);await q.go();await q.until(async()=>/27050/.test(await mvmText(q)),"public MVM");A.deepEqual(await q.tabs(),TWO);await q.tab("密碼");await q.shot("locked");await q.tap('[data-v="join"]');await join(q,inv,"mingming1");
 await q.until(async()=>(await q.tabs()).length===7,"colleague in");await q.tap("#key");await q.waitForSelector('#card h2:text-is("小明")');A.equal((await q.$$("#sls .sl")).length,0);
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
 await p.pass(301000);await p.until(()=>p.isEnabled("#card .go"),"over");await p.tap("#card .go");await p.until(async()=>(await p.tabs()).length===7,"in");A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": editing after one unlock, tab order, the end of the day with changes still on their way",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await p.evaluate(()=>localStorage.setItem("shell-order-v1",JSON.stringify(["rack","mvm","work","main","pure","work2","lay","boss"])));await unlock(p);
 A.deepEqual(await p.tabs(),["貨架","MVM","工作清單","預計排面","待動排面","Layout","Code"]);A.ok(!(await p.tabs()).includes("密碼"));
 // MVM: a cell is saved without any password
 const M=p.f("mvm.html");await M.waitForSelector("body.edit");await pick(p,"27","P7");await M.waitForSelector('text=品2707A');A.doesNotMatch(await mvmText(p),/🔒/);await pick(p,"27","P5");
 const reg=await M.evaluate(()=>[...document.querySelectorAll("#tb tr[data-pi]")].findIndex(t=>t.textContent.includes("270501")));const cell=(await (await M.$$("#tb tr[data-pi]"))[reg].$$("td"))[4];await cell.tap();await cell.tap();
 await M.waitForSelector("#ce input");await M.fill("#ce input","950");await p.keyboard.press("Enter");await p.until(()=>g.ss.getSheetByName("FY27 MVM").getDataRange().getDisplayValues().flat().includes("950"),"saved in the sheet");await p.shot("mvm-edit");
 // 排面: seen and changed
 await p.tab("預計排面");const Y=p.f("layout.html");await p.until(async()=>/機密甲/.test(await Y.evaluate(()=>document.body.innerText)),"排面");
 // 貨架: write to rack-v1 the way the page does, then the server has it
 await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack frame");const R=p.f("rack.html");await R.waitForSelector(".c");
 await R.evaluate(()=>{const c=document.querySelector('.c[data-pos="311:A1"]');c.dispatchEvent(new MouseEvent("click",{bubbles:true}))});await p.pass(400);
 if(!await R.isVisible("#fi")){const c=await R.$('.c[data-pos="311:A1"]');await c.tap();await c.tap()}
 await R.waitForSelector("#fi",{state:"visible"});await R.fill("#fi","555001");await R.fill("#fe","2805");await R.fill("#fq","12");await R.press("#fq","Enter");
 await p.until(()=>/555001/.test(JSON.stringify(g.post({action:"rack",op:"get",token:g.tok}))),"pallet on the server");await p.shot("rack");
 // offline, one more pallet, and the day ends
 g.down=true;await R.fill("#fi","555002");await R.fill("#fe","2806");await R.fill("#fq","7");await R.press("#fq","Enter");await p.until(async()=>/555002/.test(await p.evaluate(()=>localStorage.getItem("rack-v1"))),"kept here");
 await p.pass(24*HOUR);await p.until(async()=>(await p.tabs()).length===2,"locked after a day");await p.shot("ended");
 A.equal(await p.evaluate(()=>getComputedStyle(document.getElementById("rack")).visibility),"hidden");A.equal(await R.evaluate(()=>document.documentElement.style.visibility),"hidden");
 const left=await p.evaluate(()=>Object.keys(localStorage));for(const k of ["mvm-live-v1","layout-live-v1","layout-boards-v1","layout-names-v1","rack-names","rack-promos"])A.ok(!left.includes(k),k);A.ok(left.includes("rack-v1"));
 g.down=false;await p.pass(60000);A.doesNotMatch(JSON.stringify(g.gs.lockedRack_(g.SP)),/555002/);
 await p.fill("#p1",PW);await p.tap("#card .go");await p.until(async()=>(await p.tabs()).length===7,"in again");A.equal(await p.textContent("#tabs .on"),"貨架","back where it was");
 await p.until(()=>/555002/.test(JSON.stringify(g.gs.lockedRack_(g.SP))),"the pallet typed offline arrives after unlocking");A.match(JSON.stringify(g.gs.lockedRack_(g.SP)),/555001/);
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 貨架 fills only the number of the rack on screen, whatever item is marked",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}};o.kv["r:402"]={t,v:1};o.kv["n:600001"]={t,v:"甲"};
  for(const c of ["205:A4","402:A1","000:A1"])o.kv["c:"+c]={t,v:[["600001","2809","1"]]};
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.waitForSelector('.rk[data-r="402"]');
 // [filled numbers, numbers with a stick figure, numbers with a ring, the rack on screen]
 const look=()=>R.evaluate(()=>{const K=[...document.querySelectorAll(".rk")],f=t=>K.filter(t).map(k=>k.dataset.r).sort().join(),s=getComputedStyle;
  return [f(k=>s(k).backgroundColor==="rgb(71, 103, 138)"&&s(k).color==="rgb(255, 255, 255)"),f(k=>k.querySelector(".man")),f(k=>s(k).boxShadow!=="none"),document.querySelector(".pn.on .c").dataset.pos.slice(0,3)]});
 const go=async(r,dots)=>{await R.tap(`.rk[data-r="${r}"]`);await p.pass(500);A.deepEqual(await look(),[r,dots,"",r])};
 for(const r of ["311","205","402","000"])await go(r,"");
 await go("205","");await R.fill("#find",await R.$eval('.c[data-pos="205:A4"] div',d=>d.dataset.i));await found(p,R);await R.tap('.rk[data-r="205"]');await p.pass(500);A.deepEqual(await look(),["205","000,205,402","","205"]);
 for(const r of ["311","402","000","205","311"]){await go(r,"000,205,402");await p.shot("number-"+r)}
 // the window opened and closed, then another rack
 await go("205","000,205,402");for(let i=0;i<2;i++){A.equal(await R.isVisible("#dim"),false);await R.evaluate(()=>{const c=document.querySelector('.c[data-pos="205:A4"]');c.dispatchEvent(new MouseEvent("click",{bubbles:true}))});await p.pass(400)}A.equal(await R.isVisible("#dim"),true);
 await R.evaluate(()=>document.getElementById("dim").click());await R.tap('.rk[data-r="311"]');await p.pass(500);const l=await look();A.equal(l[0],"311");A.equal(l[2],"");A.equal(l[3],"311");
 A.deepEqual(p.errors,[]);await p.context().close()});

// a stick figure runs to what was found: wait for the window, and close it
const found=async(p,R)=>{await p.until(async()=>{await p.pass(400);return await R.isVisible("#vdim")},"the window of what was found");const t=await R.evaluate(()=>document.querySelector("#vdim .box").innerText);await R.evaluate(()=>document.getElementById("vdim").click());A.equal(await R.isVisible("#vdim"),false);return t};
test(phone+": 貨架 marks the item found with a red stick figure beside its name, never in the way, until 清除",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}},x=n=>[String(600000+n),"2809","1"];
  ["薑黃膠囊","水梨","蔘精","枇杷糖漿","威德睡眠"].forEach((n,i)=>o.kv["n:"+(600001+i)]={t,v:n});
  o.kv["c:205:A3"]={t,v:[x(1),x(2),x(3),x(4)]};o.kv["c:205:A4"]={t,v:[x(5),x(1),x(4),x(1)]};o.kv["c:205:B2"]={t,v:[x(4),x(3)]};o.kv["c:311:A1"]={t,v:[["600003","2810","1"]]};
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.tap('.rk[data-r="205"]');await R.waitForSelector('.pn.on .c[data-pos="205:A3"] div');
 const at=()=>R.evaluate(()=>[...document.querySelectorAll(".pn.on .c,.pn.on .c div")].map(e=>{const b=e.getBoundingClientRect();return [b.left,b.top,b.width,b.height].map(Math.round).join()})),was=await at();
 // each marked pallet: [place, it stands beside the marked line, how much its body covers of the names next door, does it move, can it be touched]
 const clock=k=>R.evaluate(k=>{for(const a of document.getAnimations()){a.pause();a.currentTime=2000*k+a.effect.getTiming().delay}},k);
 // a0, the jumping: with 0 it is the first of the two that are not the last one
 await R.evaluate(()=>{Math.random=()=>0});
 const men=async()=>(await clock(.62),R.evaluate(()=>[...document.querySelectorAll(".pn.on .c.hit")].map(c=>{const m=c.querySelectorAll(".man"),l=c.querySelector(".sel").getBoundingClientRect(),h=m[0].querySelector(".hd").getBoundingClientRect(),n=c.nextElementSibling.querySelector("div"),s=getComputedStyle;
  return [c.dataset.pos,m.length===1&&h.top<l.bottom&&h.bottom>l.top-4&&h.left>l.right-8,!n||h.right<=n.getBoundingClientRect().left+2,s(m[0].querySelector(".ft")).animationName,s(c.querySelector(".sel")).animationName,s(m[0]).pointerEvents]})));
 // over one round: how flat the letters are, and how far his feet are from the top of them and from their middle
 const squash=k=>clock(k).then(()=>R.evaluate(()=>[...document.querySelectorAll(".pn.on .c.hit")].map(c=>{const l=c.querySelector(".sel").getBoundingClientRect(),q=c.querySelector(".sq").getBoundingClientRect(),m=c.querySelector(".man").getBoundingClientRect();
  return {tall:q.height/l.height,up:q.top-m.bottom,side:Math.abs((m.left+m.right)/2-(q.left+Math.min(q.width,l.width*1.22)/2))}})));
 const seek=async()=>{await R.fill("#find","600003");await found(p,R);await p.pass(500);await new Promise(r=>setTimeout(r,300))};await seek();if(!await R.$(".c.a0")){await clr(R);await seek()}   // the pallet was nudged
 A.deepEqual(await men(),[["205:A3",true,true,"stamp","glow","none"],["205:B2",true,true,"stamp","glow","none"]]);
 A.deepEqual(await at(),was,"nothing moves");await p.shot("found");
 for(const k of [.18,.38]){for(const x of await squash(k)){A.ok(x.tall<.3,"flat");A.ok(Math.abs(x.up)<6&&x.side<6,JSON.stringify(x))}A.deepEqual(await at(),was,"the pallet keeps its size");if(k<.2)await p.shot("squashed")}
 for(const k of [0,.1,.29,.49,.6,.8])for(const x of await squash(k))A.ok(x.tall>.75,"readable at "+k);
 // while the pallets jiggle nobody stamps
 await R.evaluate(()=>document.body.classList.add("jig"));A.deepEqual(await R.evaluate(()=>[".sq",".man",".man .ft"].map(q=>getComputedStyle(document.querySelector(".pn.on "+q)).animationName)),["none","none","none"]);await R.evaluate(()=>document.body.classList.remove("jig"));
 A.deepEqual(await R.evaluate(()=>[...document.querySelectorAll(".rk.has")].map(b=>b.dataset.r).sort()),["205","311"]);
 await p.emulateMedia({reducedMotion:"reduce"});A.deepEqual((await men()).map(x=>x.slice(3,5)),[["none","none"],["none","none"]]);A.equal(await R.evaluate(()=>document.getAnimations().length),0);await p.shot("found-still");
 // no motion: straight to the window
 await clr(R);await R.fill("#find","600003");A.ok(await R.isVisible("#vdim"));A.equal(await R.$("canvas"),null);await R.evaluate(()=>document.getElementById("vdim").click());await p.emulateMedia({reducedMotion:"no-preference"});
 await clr(R);await p.pass(500);A.deepEqual(await men(),[]);A.equal(await R.evaluate(()=>document.querySelectorAll(".rk.has,.man").length),0);
 // on two pallets side by side; slid under A/B/C the figure stays behind the letters
 await R.evaluate(()=>{Math.random=()=>.99});await R.fill("#find",await R.$eval('.c[data-pos="205:A3"] div:nth-child(1)',d=>d.dataset.i));await found(p,R);await p.pass(500);A.deepEqual((await men()).map(x=>x[0]+x[1]),["205:A3true","205:A4true"]);await p.shot("tapped");
 A.ok(await R.evaluate(()=>+getComputedStyle(document.querySelector(".pn.on .lv")).zIndex>+getComputedStyle(document.querySelector(".pn.on .c.hit .man")).zIndex));
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 貨架: what the figures do is done three times, only in sight and with no window open",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}};o.kv["n:600001"]={t,v:"蔘精"};o.kv["n:600002"]={t,v:"水梨"};for(const c of ["205:A3","205:A17"])o.kv["c:"+c]={t,v:[["600001","2809","1"],["600002","2809","1"]]};
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.tap('.rk[data-r="205"]');await R.waitForSelector('.pn.on .c[data-pos="205:A3"] div');
 const go=()=>R.evaluate(()=>[...document.querySelectorAll(".c.go")].map(c=>c.dataset.pos.slice(4)).join()),live=()=>R.evaluate(()=>document.getAnimations().filter(a=>a.playState==="running").length),is=(v,m)=>p.until(async()=>(await go())===v,m),seek=async()=>{await clr(R);await R.fill("#find","600001");await p.pass(400);A.ok(await R.isVisible("#vdim"));A.equal(await live0(),0,"not under the window");await R.evaluate(()=>document.getElementById("vdim").click());await p.pass(100)},live0=()=>R.evaluate(()=>document.querySelectorAll(".c.go,.rk.go").length);
 const slide=x=>R.evaluate(x=>{document.querySelector(".pn.on .sw").scrollLeft=x},x),dim=v=>R.evaluate(v=>{document.getElementById("mdim").hidden=v},v),marks=()=>R.evaluate(()=>document.querySelectorAll(".c.hit,.man,.has").length);
 // what each figure does, from now on; and one round done at once
 await R.evaluate(()=>{window.did=[];document.addEventListener("animationstart",e=>{if(e.animationName==="tick"){const h=e.target.closest(".c,.rk");did.push((h.dataset.pos||h.dataset.r).slice(4)+[...h.classList].find(c=>/^a\d$/.test(c)))}})});
 const did=q=>R.evaluate(q=>{const a=did.filter(x=>x.startsWith(q)&&x!=="a0").map(x=>x.slice(q.length));return a},q),skip=()=>R.evaluate(()=>document.getAnimations().filter(a=>a.playState==="running").forEach(a=>{a.currentTime=a.effect.getComputedTiming().endTime-1})),end=async()=>{let n=0;await p.until(async()=>{await skip();n=await live()===0&&!await R.$(".st.go")?n+1:0;await new Promise(r=>setTimeout(r,40));return n>2},"it ends")};
 const shut=()=>R.evaluate(()=>document.getElementById("dim").click());
 // 尋找 starts it: three rounds, each one of the three and not twice the same in a row; then it is over
 await R.evaluate(()=>{did.length=0});await seek();await is("A3","only what is seen");A.ok(await live()>0);await end();let D=await did("A3");A.equal(D.length,3);const one=async m=>{const a=await R.evaluate(()=>did.map(x=>x.slice(-2)));A.ok(/^a[012]$/.test(a[0])&&a.every(x=>x===a[0]),m+" "+a);return a[0]};await one("all the same");A.deepEqual(await R.evaluate(()=>[...document.querySelectorAll(".st,.c.go,.rk.go")].map(e=>e.className)),[]);A.equal(await R.evaluate(()=>document.querySelectorAll(".c.hit .man").length),2);
 A.deepEqual(await R.evaluate(()=>{const c=document.querySelector('.c[data-pos="205:A3"]'),s=getComputedStyle,q=s(c.querySelector(".sq")),m=s(c.querySelector(".man"));return [q.transform,q.translate,q.rotate,m.translate]}),["none","none","none","none"]);
 await dim(false);await dim(true);await new Promise(r=>setTimeout(r,200));A.equal(await live(),0,"nothing is added later");A.equal((await did("A17")).length,0);
 // another rack and back: three rounds again, of another action
 {await R.evaluate(()=>{did.length=0});await R.tap('.rk[data-r="311"]');await p.until(()=>R.evaluate(()=>did.length>0),"311");await p.pass(500);await end();await R.evaluate(()=>{did.length=0});const h=()=>one("one rack");await R.tap('.rk[data-r="205"]');await is("A3","205");await end();const x=await h();A.equal((await did("A3")).length,3);await R.evaluate(()=>{did.length=0});await R.tap('.rk[data-r="311"]');await p.until(()=>R.evaluate(()=>did.length>0),"311");await end();A.notEqual(await h(),x,"another action")}
 await R.tap('.rk[data-r="205"]');await is("A3","205 again");await end();
 // a tap on an empty place ends it, and opens nothing
 await p.pass(1000);await R.evaluate(()=>document.querySelector('.c[data-pos="205:A5"]').scrollIntoView({inline:"nearest"}));await R.tap('.c[data-pos="205:A5"]');A.equal(await R.isVisible("#dim"),false);await p.pass(1000);A.equal(await R.$$eval(".c.hit,.man",a=>a.length),0);A.equal(await live(),0);
 // found again it starts again; a window stops it where it is, and it goes on after it
 await seek();await is("A3","again");await dim(false);await is("","window");A.equal(await live(),0,"nothing moves under a window");A.ok(await R.$(".c.st"));await dim(true);await is("A3","goes on");A.ok(await live()>0);
 // 尋找: what is out of sight stands still, and has its three rounds once when it is seen
 await R.evaluate(()=>{did.length=0});await p.pass(500);await seek();await is("A3","after the window");await R.evaluate(()=>{did.length=0});
 await slide(1e5);await is("A17","slid there");await end();A.equal((await did("A17")).length,3);await slide(0);await is("A3","and back");await end();await one("also what comes later");await slide(1e5);await new Promise(r=>setTimeout(r,300));A.equal(await live(),0);await slide(0);
 await clr(R);A.equal(await live(),0);A.equal(await R.evaluate(()=>document.querySelectorAll(".st,.c.go,.rk.go,.man").length),0);A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 尋找 in 貨架: the window at once, the pallet to take in view behind it, a forklift brings it; nothing else moves",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}},x=(n,e,q)=>[String(n),e,q||"1"];
  Object.entries({600001:"蔘精",600002:"KS超級無敵維他命咀嚼錠",600003:"水",600004:"龜鹿",600005:"沒貨",60000:"短",600006:"口罩"}).forEach(([k,v])=>o.kv["n:"+k]={t,v});
  Object.entries({"311:A1":[x(600001,"2809",50)],"205:A15":[x(600001,"2808",50)],"205:C15":[x(600001,"2808",90)],"311:B2":[x(600002,"2809")],"000:A5":[x(600003,"2809")],"205:A18":[x(600004,"2801")],
   "311:A9":[x(600006,"2809"),x(600004,"2901")],"311:C3":[x(600006,"2809",5)]}).forEach(([k,v])=>o.kv["c:"+k]={t,v});o.kv["m:work:600004"]={t,v:"u"};
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.waitForSelector('.pn.on .c[data-pos="311:A1"] div');
 const on=()=>R.evaluate(()=>document.querySelector(".pn.on .c").dataset.pos.slice(0,3)),seen=q=>R.evaluate(q=>{const b=document.querySelector(`.c[data-pos="${q}"]`).getBoundingClientRect();return b.left>=0&&b.right<=innerWidth&&b.top>=0&&b.bottom<=innerHeight},q),trucks=()=>R.evaluate(()=>[document.querySelectorAll("canvas").length,document.querySelectorAll("canvas.haul").length].join()),shut=()=>R.evaluate(()=>document.getElementById("vdim").click());
 // to the earliest 效期 and there level C, on the other rack; the keyboard goes, and nothing is written
 const kv=()=>p.evaluate(()=>localStorage.getItem("rack-v1")),k0=await kv();
 await R.tap("#find");await p.pass(50);await new Promise(r=>setTimeout(r,100));   // what is in the field is selected first
 await R.locator("#find").pressSequentially("600001");A.equal(await R.inputValue("#find"),"600001");A.ok(await R.isVisible("#vdim"),"at once");A.equal(await trucks(),"1,1");A.equal(await R.evaluate(()=>document.activeElement.id),"");A.equal(await on(),"205");
 A.match(await found(p,R),/600001\s*蔘精\s*補貨\s*待補\s*貨架\s*205 A15\s*2808\s*50\s*205 C15\s*2808\s*90\s*311 A1\s*2809\s*50\s*現場效期/);A.equal(await trucks(),"0,0");A.equal(await on(),"205");A.ok(await seen("205:C15"));A.equal(await kv(),k0);
 A.deepEqual(await R.$$eval(".c.hit",a=>a.map(c=>c.dataset.pos).sort()),["205:A15","205:C15","311:A1"]);
 // a tap ends the forklift, not the window; a second one closes it; nothing on the rack is moved, whenever that is
 const places=()=>R.evaluate(()=>JSON.stringify([...document.querySelectorAll('[data-r],.sw,.pn.on .c,.pn.on .h')].map(e=>{const b=e.getBoundingClientRect(),s=e.closest(".sw,#rks")?e.closest(".sw,#rks").scrollLeft:0;return [b.left+(e.matches(".sw")?0:s),b.top,b.width,b.height].map(Math.round)}))+document.querySelectorAll('[style*="translate"],[style*="transform"]').length);
 await clr(R);await R.tap('.rk[data-r="205"]');await p.pass(300);const still=await places();
 await R.tap('.rk[data-r="311"]');await R.fill("#find","600001");A.ok(await R.isVisible("#vdim"));await R.tap("#vdim .yd",{position:{x:4,y:20}});A.equal(await trucks(),"0,0");A.ok(await R.isVisible("#vdim"));A.ok(await seen("205:C15"));await p.shot("found-window");await R.tap("#vdim .yd",{position:{x:4,y:20}});A.equal(await R.isVisible("#vdim"),false);A.equal(await R.$$eval(".c.hit",a=>a.length),3);
 await clr(R);for(const ms of [0,100,300,700]){await R.fill("#find","600001");await p.pass(ms);await R.evaluate(()=>{document.getElementById("vdim").click();const d=document.getElementById("vdim");if(!d.hidden)d.click();document.getElementById("fc").click()});A.equal(await R.isVisible("#vdim"),false);A.equal(await trucks(),"0,0");A.equal(await R.$(".c.hit"),null);A.equal(await R.inputValue("#find"),"");await p.pass(1000);A.equal(await R.isVisible("#vdim"),false);A.equal(await places(),still,"all in place after "+ms)}
 // also when the page was scrolled down to the list
 await R.evaluate(()=>{document.getElementById("zone").style.minHeight="900px";document.getElementById("sc").scrollTop=400});await R.fill("#find","600001");await found(p,R);A.ok(await seen("205:C15"));await R.evaluate(()=>{document.getElementById("zone").style.minHeight=""});await clr(R);
 await R.fill("#find","600002");A.match(await found(p,R),/超級無敵/);A.equal(await on(),"311");
 // 收發, the last position, the pallet that comes down already
 await R.fill("#find","600003");A.match(await found(p,R),/收發\s*2809/);A.equal(await on(),"000");await R.fill("#find","600004");A.match(await found(p,R),/龜鹿/);A.ok(await seen("205:A18"));await p.shot("run-last");
 await R.fill("#find","600006");await found(p,R);A.ok(await seen("311:C3"),"level C");
 // on no rack: the window at once, which says so; a number that is part of a longer one waits for Enter
 await R.fill("#find","600005");A.equal(await trucks(),"0,0");A.match(await R.evaluate(()=>document.querySelector("#vdim .box").innerText),/600005\s*沒貨\s*補貨\s*待補\s*貨架\s*沒有/);await p.shot("run-none");await shut();
 await R.fill("#find","60000");await p.pass(500);A.equal(await R.isVisible("#vdim"),false);await R.press("#find","Enter");A.ok(await R.isVisible("#vdim"));await shut();
 // 現場效期 can be typed there, for a product that is in no list
 await R.fill("#find","600002");await R.fill("#vb .qy input","2805");await shut();await R.fill("#find","");await R.fill("#find","600002");A.equal(await R.inputValue("#vb .qy input"),"2805");A.match(await R.textContent("#vb .ck"),/盤/);await shut();
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 貨架 has a post at both ends and after every two positions, in the gap and never in the way",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");const R=p.f("rack.html");await R.waitForSelector(".pn.on .c");
 const at=()=>R.evaluate(()=>[...document.querySelectorAll(".pn.on .g")].map(g=>{const C=[...g.querySelectorAll(".c")].map(c=>[+c.dataset.pos.slice(5),c.getBoundingClientRect()]);
  return [...g.querySelectorAll(".pr")].map(l=>{const b=l.getBoundingClientRect(),L=C.filter(c=>c[1].right<=b.left+.01),X=C.filter(c=>c[1].left>=b.right-.01);
   if(L.length+X.length!==C.length)return "over a cell";if(b.top>C[0][1].top-9||Math.abs(b.bottom-document.getElementById("zk").getBoundingClientRect().top)>1)return "too short";
   return Math.max(0,...L.map(c=>c[0]))+"|"+Math.min(99,...X.map(c=>c[0]))})}));
 A.deepEqual(await at(),[["0|1","1|2","3|4","5|6","7|8","9|99"]]);
 await R.tap('.rk[data-r="205"]');A.deepEqual(await at(),[["0|1","2|3","4|5","6|7","8|9","10|11","12|13","14|15","16|17","18|99"]]);
 await R.tap('.rk[data-r="000"]');A.deepEqual(await at(),[[]]);
 A.equal(await R.evaluate(()=>getComputedStyle(document.querySelector(".pr")).pointerEvents),"none");A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": from the edge of the screen to the rack before or after, and out of 直式, 橫式, OTC and 速記; from anywhere else 1–18 slide as ever",async()=>{
 const g=locked(),{p,R,T,wait}=await otcPage(g),W=p.viewportSize().width,on=()=>R.evaluate(()=>[(document.querySelector(".rk.on")||{textContent:"OTC"}).textContent,...["ex","ey"].filter(i=>document.getElementById(i).classList.contains("on"))].join());
 const swipe=async(a,b,y=120,y2=y)=>{await T("touchStart",a,y);for(let i=1;i<=8;i++){await T("touchMove",a+(b-a)*i/8,y+(y2-y)*i/8);await wait(16)}await T("touchEnd");await p.pass(500);await wait(350)},back=(y,y2)=>swipe(5,200,y,y2),next=()=>swipe(W-5,W-200),left=()=>R.$eval(".pn.on .sw",async e=>{for(let x=-1,n=0;n<5;n=x===e.scrollLeft?n+1:0){x=e.scrollLeft;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))}return e.scrollLeft}),was=await p.evaluate(()=>localStorage.getItem("rack-v1"));
 await R.tap('.rk[data-r="311"]');await p.pass(400);await back();A.equal(await on(),"311","nothing before it");await next();A.equal(await on(),"205");A.equal(await left(),0,"the rack did not slide with it");
 // in the middle, and just inside the edge, the rack slides; up and down from the edge the page does; a short pull goes back
 await swipe(300,100);A.ok(await left()>60);A.equal(await on(),"205");const x=await left();await swipe(30,230);A.ok(await left()<x,"30 is not the edge");A.equal(await on(),"205");await swipe(300,100);
 const y=await left();await swipe(5,40);A.equal(await on(),"205");A.equal(await R.$eval("#grid",e=>e.style.transform),"");await swipe(5,60,300,120);A.equal(await on(),"205");{const z=await left();A.ok(Math.abs(z-y)<2,z+" "+y)};await R.$eval("#sc",e=>{e.scrollTop=0});
 await back();A.equal(await on(),"311","also when 205 has slid");await next();{const z=await left();A.ok(Math.abs(z-y)<2,z+" "+y)};await next();A.equal(await on(),"收發");await next();A.equal(await on(),"收發","the last one");await back();await back();A.equal(await on(),"311");
 for(const v of ["ex","ey"]){await R.tap("#"+v);await p.pass(500);await next();A.equal(await on(),"205,"+v);await back();A.equal(await on(),"311,"+v);await back();A.equal(await on(),"311")}
 // OTC: back is the rack it was opened from, out of a large door, the right cabinet and 補貨 below as well; a short pull changes nothing
 const see=()=>R.evaluate(()=>{const w=document.querySelector(".ow");return [!!document.querySelector(".odr.zo"),w.scrollLeft>50]+""}),otc=async()=>{await R.tap("#otc");await p.pass(500);await wait(100)};
 await otc();await R.evaluate(()=>document.querySelector('.osh[data-n="1"]').click());await p.pass(500);A.equal(await see(),"true,false");await swipe(5,40);A.equal(await on(),"OTC");A.equal(await see(),"true,false");await back();A.equal(await on(),"311");
 await otc();if(await R.$(".odr.zo")){await R.evaluate(()=>document.querySelector(".odr.zo")&&leaveArea());await p.pass(300)}
 await R.evaluate(()=>{const w=document.querySelector(".ow");w.scrollTo({left:w.scrollWidth,behavior:"instant"})});await wait(100);await swipe(5,40);await wait(400);A.equal(await on(),"OTC");A.equal(await see(),"false,true","still the right cabinet");await back();A.equal(await on(),"311");
 await otc();{const y=await R.$eval("#zk",e=>e.getBoundingClientRect().top+8);await back(Math.min(y,p.viewportSize().height-90))}A.equal(await on(),"311");
 // 速記: back from its first page only; with a window open nothing happens
 await R.tap("#skb");await p.pass(500);const G=()=>R.$eval("#skg",e=>Math.round(e.scrollLeft/e.clientWidth));await swipe(W-60,60,300);await wait(500);A.equal(await G(),1);await swipe(100,340,300);await wait(500);A.equal(await G(),0);A.ok(await R.isVisible("#sk"));await swipe(150,340,300);A.ok(await R.isVisible("#sk"),"in the middle nothing");await swipe(W-60,60,300);await wait(500);A.equal(await G(),1);await back(300);A.equal(await R.isVisible("#sk"),false,"from any of its pages");A.equal(await on(),"311");
 await R.tap('.c[data-pos="311:C5"]');await p.pass(500);await next();A.equal(await on(),"311");A.ok(await R.isVisible("#dim"));
 A.equal(await p.evaluate(()=>localStorage.getItem("rack-v1")),was,"nothing was changed");A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 新增特價 is folded away, its button alone opens and closes it, a 特價 pressed long opens it",async()=>{
 const g=locked(),p=await device(g);await p.go();const M=p.f("mvm.html"),vis=()=>M.isVisible("#add");A.equal(await M.isVisible("#af"),false,"locked");await unlock(p);await p.tab("MVM");await p.pass(4000);
 A.ok(await M.isVisible("#af"));A.equal(await vis(),false);await p.shot("mvm-folded");await M.tap("#af");A.ok(await vis());await p.shot("mvm-open");await M.fill("#ai","270501");await M.tap("#ac");await M.tap("#tb td");await p.pass(600);A.ok(await vis(),"nothing else closes it");
 await p.evaluate(()=>location.reload());await p.pass(4000);await p.until(async()=>{await p.pass(500);const m=p.f("mvm.html");return m&&await m.isVisible("#add")},"still open when loaded anew");const N=p.f("mvm.html");await N.tap("#af");A.equal(await N.isVisible("#add"),false);
 const b=await N.locator("#tb td.nm").first().boundingBox();await p.mouse.move(b.x+20,b.y+8);await p.mouse.down();await p.pass(1200);await p.mouse.up();await p.pass(300);A.ok(await N.isVisible("#add"));A.ok(await N.$("#add.editing"));await N.tap("#af");A.equal(await N.isVisible("#add"),false);A.equal(await N.$("#add.editing"),null);
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": from the edge to the tab before or after: MVM, 補貨 below the racks and 速記; the pages follow the finger, a short pull goes back",async()=>{
 const g=locked(),{p,R,wait}=await otcPage(g),W=p.viewportSize().width,cd=await p.context().newCDPSession(p),T=(type,...a)=>cd.send("Input.dispatchTouchEvent",{type,touchPoints:a.map(([x,y])=>({x,y}))}),tab=()=>p.textContent("#tabs .on");
 const at=()=>p.evaluate(()=>["mvm","lay","rack"].map(i=>{const e=document.getElementById(i),r=e.getBoundingClientRect();return getComputedStyle(e).visibility==="visible"?Math.round(r.left):null})),plain=()=>p.evaluate(()=>[...document.querySelectorAll("iframe")].every(e=>!e.style.transform&&!e.style.zIndex&&!e.classList.contains("pk")));
 const drag=async(a,b,y)=>{await T("touchStart",[a,y]);for(let i=1;i<=8;i++){await T("touchMove",[a+(b-a)*i/8,y]);await wait(20)}},end=async()=>{await T("touchEnd");await p.pass(400);await wait(250);A.ok(await plain())};
 await p.evaluate(()=>localStorage.setItem("shell-order-v1",JSON.stringify(["mvm","rack","work","work2","main","lay","code"])));await p.go();await p.tab("MVM");await p.pass(4000);
 // on: the next page over this one, just where the finger is
 await drag(W-4,W-204,400);{const [m,l,r]=await at();A.equal(l,null);A.ok(Math.abs(r-(W-200))<=2,"under the finger "+r);A.ok(Math.abs(m+60)<=2,"a third as far "+m)}await p.shot("edge-next");await end();A.equal(await tab(),"貨架");
 // back from below the racks; the page goes with the finger and the one before lies under it
 const Q=p.f("rack.html"),low=async()=>{const b=await Q.locator("#zone").boundingBox();return Math.min(b.y+40,p.viewportSize().height-12)};if(await Q.isVisible("#sk"))await Q.tap("#skx");await p.pass(400);
 let y=await low();await drag(4,44,y);await end();A.equal(await tab(),"貨架","a short pull");await drag(4,204,y);{const [m,l,r]=await at();A.equal(l,null);A.ok(Math.abs(r-200)<=2,"with the finger "+r);A.ok(m<0&&m>-W/3)}await p.shot("edge-back");await end();A.equal(await tab(),"MVM");
 await drag(4,204,400);await end();A.equal(await tab(),"MVM","nothing before it");await drag(200,20,400);await end();A.equal(await tab(),"MVM","not from the middle");
 await drag(W-4,W-204,400);await end();await drag(W-4,W-204,y);await end();A.equal(await tab(),"工作清單");
 // 速記: on is the tab after, back is 貨架
 await p.tab("貨架");await Q.tap("#skb");await p.pass(500);await drag(W-4,W-204,400);await p.shot("edge-short");await end();A.equal(await tab(),"工作清單");await p.tap('#tabs [data-t="rack"]');await p.pass(400);A.ok(await Q.isVisible("#sk"));await drag(4,204,400);await end();A.equal(await tab(),"貨架");A.equal(await Q.isVisible("#sk"),false);
 // the sheet of 匯出: back is 貨架, as 返回; on, nothing
 {const Y=p.f("layout.html"),up=()=>p.$eval("#lay",e=>e.classList.contains("on"));await p.tap("#ex");await p.pass(1500);await Y.waitForSelector("#stage.pure");A.ok(await up());await drag(W-4,W-204,300);await end();A.ok(await up());await drag(4,44,300);await end();A.ok(await up());await drag(4,204,300);await p.shot("edge-sheet");await end();A.equal(await up(),false);A.equal(await tab(),"貨架");A.ok(await Q.isVisible("#grid"))}

 // two racks side by side, each with its 補貨; 收發 is empty here, and back from it is 205 also below the line, where the other racks go to MVM
 await Q.tap('.rk[data-r="311"]');await p.pass(400);const top=(await Q.locator("#grid").boundingBox()).y+40,two=()=>Q.evaluate(()=>{const r=[".old","#sc"].map(q=>document.querySelector(q).getBoundingClientRect());if(r[0].top!==r[1].top||r[0].height!==r[1].height)throw Error("not side by side");return r.map(x=>Math.round(x.left))});await drag(W-4,W-204,top);await p.shot("edge-rack");{const [a,b]=await two();A.ok(Math.abs(a+60)<=2&&Math.abs(b-(W-200))<=2,a+" "+b)}await end();A.equal(await Q.textContent(".rk.on"),"205");A.equal(await Q.$(".old"),null);
 await Q.tap("#ex");await p.pass(400);await drag(W-4,W-204,top);await p.shot("edge-recv");await end();A.equal(await Q.textContent(".rk.on"),"收發");
 await drag(4,44,500);await end();A.equal(await Q.textContent(".rk.on"),"收發");await drag(4,204,500);await p.shot("edge-recv-back");{const [a,b]=await two();A.ok(Math.abs(a-200)<=2&&b<0,a+" "+b)}await end();A.equal(await tab(),"貨架");A.equal(await Q.textContent(".rk.on"),"205");A.ok(await Q.$eval("#ex",e=>e.classList.contains("on")));
 await Q.tap('.rk[data-r="000"]');await p.pass(400);await drag(W-4,W-204,500);await end();A.equal(await tab(),"工作清單");
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": from the edge through 工作清單, 待動排面, 預計排面, Layout and Code and back; in the middle the map is dragged as ever",async()=>{
 const g=locked();for(const [b,s,i,n] of [["lay","A2","600002","水梨"]])A.ok(g.post({action:"layout2",b,op:"add",slot:s,item:i,name:n,token:g.tok}).ok);
 const p=await device(g,phone),wait=ms=>new Promise(r=>setTimeout(r,ms));await p.go();await unlock(p);await p.evaluate(()=>localStorage.setItem("shell-order-v1",JSON.stringify(["mvm","rack","work","work2","main","lay","code"])));await p.go();await p.tab("工作清單");await p.pass(5000);
 const Y=p.f("layout.html"),W=p.viewportSize().width,cd=await p.context().newCDPSession(p),T=(type,...a)=>cd.send("Input.dispatchTouchEvent",{type,touchPoints:a.map(([x,y])=>({x,y}))}),tab=()=>p.textContent("#tabs .on"),cam=()=>Y.$eval("#stage",e=>e.style.transform);
 const drag=async(a,b,y=330)=>{await T("touchStart",[a,y]);for(let i=1;i<=8;i++){await T("touchMove",[a+(b-a)*i/8,y]);await wait(20)}},end=async()=>{await T("touchEnd");await p.pass(400);await wait(250);A.equal(await Y.$("#old"),null);A.ok(await Y.evaluate(()=>["vp","fe","fc","fu","fk","st"].every(i=>{const s=document.getElementById(i).style;return !s.transform&&!s.zIndex&&!s.boxShadow&&!s.transition})))},next=async()=>{await drag(W-10,W-210);await end()},back=async()=>{await drag(4,204);await end()};
 // in the middle the map moves and the tab stays
 const c0=await cam();await drag(200,120);await T("touchEnd");await p.pass(300);A.notEqual(await cam(),c0);A.equal(await tab(),"工作清單");const c1=await cam();
 // both tabs at once, just at the finger; a short pull goes back to the same map and nothing was told to anyone
 await drag(W-10,W-210);A.equal(await tab(),"工作清單");const at=await Y.evaluate(()=>["old","vp"].map(i=>Math.round(document.getElementById(i).getBoundingClientRect().left)));A.ok(Math.abs(at[1]-(W-200))<=2&&Math.abs(at[0]+60)<=2,String(at));await p.shot("edge-plan");
 for(let x=W-210;x<=W-30;x+=45){await T("touchMove",[x,330]);await wait(20)}await end();A.equal(await tab(),"工作清單");A.equal(await cam(),c1);await p.pass(1000);A.equal(await tab(),"工作清單");
 for(const t of ["待動排面","預計排面","Layout","Code"]){await next();A.equal(await tab(),t);if(t==="Layout")A.match(await Y.textContent('.s[data-slot="A2"]'),/水梨/)}
 A.ok(await p.f("rack.html").isVisible("#cd"));await next();A.equal(await tab(),"Code","the last one");
 for(const t of ["Layout","預計排面","待動排面","工作清單"]){await back();A.equal(await tab(),t)}A.equal(await cam(),c1);await back();A.equal(await tab(),"貨架");A.equal(await p.f("rack.html").isVisible("#cd"),false);
 // not while a window is open; a tap at the edge is a tap
 await p.tab("預計排面");await p.pass(600);await Y.evaluate(()=>document.getElementById("quad").showModal());await p.pass(300);await next();A.equal(await tab(),"預計排面");
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 貨架 is one row of 18 that slides, A/B/C and the numbers of the racks stay",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}},one=i=>[[String(i),"2809","1"]];for(let i=1;i<=9;i++)o.kv["n:60000"+i]={t,v:"商品"+i};
  Object.assign(o.kv,{"r:402":{t,v:1},"c:205:A1":{t,v:one(600001)},"c:205:A6":{t,v:one(600006)},"c:205:C17":{t,v:one(600007)},"c:402:A9":{t,v:one(600008)},"c:205:B14":{t,v:[1,2,3,4,5,6,7,8,1,2,3,4,5,6,7,8,1,2,3,4,5,6,7,8].map(i=>["60000"+i,"2901","1"])},"m:work:600007":{t,v:"u"}});
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.waitForSelector('.rk[data-r="402"]');await R.tap('.rk[data-r="205"]');
 const cdp=await p.context().newCDPSession(p),off=await (await R.frameElement()).boundingBox(),wait=ms=>new Promise(r=>setTimeout(r,ms));
 const T=(type,...a)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:a.map(([x,y],id)=>({x:x+off.x,y:y+off.y,id}))});
 const look=()=>R.evaluate(()=>{const s=document.querySelector(".pn.on .sw"),q=s.getBoundingClientRect(),b=e=>e.getBoundingClientRect(),C=[...s.querySelectorAll(".c")];
  return {left:s.scrollLeft,see:C.filter(c=>/:A/.test(c.dataset.pos)&&b(c).left>=q.left+25&&b(c).right<=q.right).map(c=>+c.dataset.pos.slice(5)),lv:[...s.querySelectorAll(".lv")].map(e=>b(e).left),
   rows:["A","B","C"].map(l=>[...new Set(C.filter(c=>c.dataset.pos[4]===l).map(c=>Math.round(b(c).height)))]),grids:s.querySelectorAll(".g").length,zone:b(document.getElementById("zk")).top,end:q.bottom,chips:b(document.getElementById("chips")).top,wide:document.getElementById("sc").scrollWidth-document.getElementById("sc").clientWidth}});
 const mid=pos=>R.$eval(`.c[data-pos="${pos}"]`,c=>{const b=c.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]}),kv=async k=>(await p.evaluate(k=>(JSON.parse(localStorage.getItem("rack-v1")).kv[k]||{}).v||null,k));
 const swipe=async(x0,y0,x1,y1)=>{await T("touchStart",[x0,y0]);for(let i=1;i<=8;i++){await T("touchMove",[x0+(x1-x0)*i/8,y0+(y1-y0)*i/8]);await wait(16)}await T("touchEnd");await wait(700)};
 const a=await look();A.equal(a.grids,1);A.deepEqual(a.see,[1,2,3,4,5,6]);A.ok(a.rows.every(h=>h.length===1),"a level has one height");A.ok(a.rows[1][0]>2*a.rows[0][0],"as high as its fullest pallet, out of view too");await p.shot("slide-1");A.ok(a.zone>=a.end&&a.zone-a.end<4);A.equal(a.wide,0);
 // an orange beam along the whole rack at the top and right under the pallets of each level, in front of the green posts, behind the cells and their frames
 const steel=await R.evaluate(()=>{const g=document.querySelector(".pn.on .g"),b=e=>e.getBoundingClientRect(),c=p=>b(g.querySelector(`[data-pos="205:${p}"]`)),s=getComputedStyle,T=g.querySelector(".bm.t"),B=[...g.querySelectorAll(".bm:not(.t)")],P=g.querySelector(".pr"),near=(x,y)=>Math.abs(x-y)<.1;
  return {n:B.length,under:["A","B","C"].every((l,k)=>{const q=b(B[k]);return near(q.height,4)&&near(q.top,c(l+1).bottom)&&q.left<c(l+1).left&&q.right>c(l+18).right&&(k===2||q.bottom+3<c("ABC"[k+1]+1).top)}),
   top:b(T).bottom+2.9<c("A1").top,ends:near(b(P).right+1,c("A1").left)&&near(b(g.querySelector(".pr.z")).left-1,c("A18").right),numbers:[...g.querySelectorAll(".h")].every(h=>b(h).top>=b(T).top&&b(h).bottom<=b(T).bottom&&h.scrollWidth<=h.clientWidth),pe:[T,B[0],P].map(e=>s(e).pointerEvents).join(),z:+s(P).zIndex<+s(B[0]).zIndex&&+s(B[0]).zIndex<0,floor:s(document.getElementById("zk")).borderTopWidth,
   name:[...g.querySelectorAll(".c div")].every(d=>b(d).width<=b(d.parentNode).width-2)}});
 // a pallet that comes down: pale red all over, no black frame; the others are not
 // 待補 is yellow everywhere, darker on pale red; the item marked is white on the blue of the page, its colour a line under it
 A.deepEqual(await R.evaluate(()=>{const t=document.createElement("div"),c=h=>{t.innerHTML=h;return getComputedStyle(t.querySelector("#q"))};document.querySelector(".pn.on").append(t);
  const S=k=>{const s=c(`<div class="c hit"><div class="${k} sel" id="q"></div></div>`);return [s.color,s.backgroundColor,(s.backgroundImage.match(/rgb\([^)]*\)/)||[""])[0]].join("|")};
  const o=[c('<div class="c"><div class="s" id="q"></div></div>').color,c('<div class="c dn"><div class="s" id="q"></div></div>').color,c('<i class="d s" id="q"></i>').backgroundColor,S(""),S("u"),S("s"),c('<div class="c dn hit" id="q"></div>').boxShadow];t.remove();return o}),
  ["rgb(17, 17, 17)","rgb(17, 17, 17)","rgb(240, 180, 0)","rgb(255, 255, 255)|rgb(71, 103, 138)|","rgb(255, 255, 255)|rgb(71, 103, 138)|rgb(232, 23, 33)","rgb(255, 255, 255)|rgb(71, 103, 138)|rgb(255, 198, 26)","none"]);
 A.deepEqual(await R.evaluate(()=>["C17","A6"].map(x=>{const s=getComputedStyle(document.querySelector(`[data-pos="205:${x}"]`));return [s.backgroundColor,s.borderTopColor]})),[["rgb(255, 240, 240)","rgb(239, 180, 183)"],["rgb(251, 250, 245)","rgb(220, 222, 227)"]]);
 A.deepEqual(steel,{n:3,under:true,top:true,ends:true,numbers:true,pe:"none,none,none",z:true,floor:"4px",name:true});
 // a real finger: the rack slides and stops at a position, what is frozen stays, nothing else moves or opens
 await swipe(300,150,120,152);const b=await look();A.ok(b.left>60,"slid "+b.left);A.equal(b.see.length,6);A.ok(b.see[0]>1);A.deepEqual(b.lv,a.lv);A.equal(b.zone,a.zone);A.equal(b.chips,a.chips);A.equal(await R.textContent(".rk.on"),"205");A.ok(await R.isHidden("#dim"));await p.shot("slide-2");
 for(let i=0;i<6;i++)await swipe(330,150,40,150);const c=await look();A.deepEqual(c.see,[13,14,15,16,17,18]);A.equal(c.zone,a.zone);A.equal(await R.textContent(".rk.on"),"205");await p.shot("slide-3");
 await swipe(200,250,202,120);A.ok(await R.$eval("#sc",e=>e.scrollTop)>50,"up and down still scrolls the page");A.equal((await look()).left,c.left);await R.$eval("#sc",e=>{e.scrollTop=0});await wait(100);
 // each rack stays where it was left, through a new drawing too
 await R.tap('.rk[data-r="311"]');A.equal((await look()).left,0);await R.tap('.rk[data-r="205"]');A.equal((await look()).left,c.left);
 await R.tap('.c[data-pos="205:B14"] div');await wait(400);await p.pass(500);await R.evaluate(()=>document.getElementById("dim").click());await p.pass(25000);A.equal((await look()).left,c.left);
 // 尋找 brings a position into view: from this rack, from another one
 await R.fill("#find","600006");await found(p,R);await wait(300);A.ok((await look()).see.includes(6)||(await look()).see.includes(14));await R.fill("#find","");await R.fill("#find","600001");await found(p,R);await wait(300);
 await R.evaluate(()=>{document.querySelector(".pn.on .sw").scrollLeft=0});await wait(200);await R.fill("#find","");await R.fill("#find","600007");await found(p,R);await wait(300);A.ok((await look()).see.some(i=>i===14||i===17));
 // a pallet carried to the right edge: the rack slides on under it, and it lands on a position that was not in view
 await clr(R);await R.evaluate(()=>{document.querySelector(".pn.on .sw").scrollLeft=0;document.getElementById("sc").scrollTop=0});await wait(300);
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

test(phone+": 缺貨 with an OD is red from the day before, over midnight and the turn of the year",async()=>{
 const g=locked(),p=await device(g,phone);
 g.env.shift+=new Date(2026,11,30,23,50)-g.now();await p.context().clock.setSystemTime(g.now());
 await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");const R=p.f("rack.html");await R.waitForSelector(".c");await p.pass(2000);
 let n=0;const put=o=>p.evaluate(([o,t])=>{const s=JSON.parse(localStorage.getItem("rack-v1"))||{v:1,kv:{}};for(const k in o)s.kv[k]={t,v:o[k]};s.rev=t;localStorage.setItem("rack-v1",JSON.stringify(s));localStorage.setItem("rack-v1-rev",String(t));document.querySelector('iframe[src*="rack"]').contentWindow.dispatchEvent(new StorageEvent("storage",{key:"rack-v1-rev"}))},[o,g.now()+ ++n]);
 const red=()=>R.$$eval("#list .l",a=>a.filter(x=>getComputedStyle(x.querySelector(".nm")).color==="rgb(232, 23, 33)").map(x=>x.dataset.key).join()),is=(v,what)=>p.until(async()=>await red()===v,what);
 for(const [i,v] of [["555001","u"],["555002","u"],["555003","s"],["555004","u"],["555005","u"],["555006","u"]]){await put({["m:work:"+i]:v});await p.pass(50)}
 await p.until(async()=>(await R.$$("#list .l")).length===6,"six");A.equal(await red(),"");
 const od=async(i,t)=>{await R.locator(`.l[data-key="${i}"]`).tap();await R.fill("#vb textarea",t);await R.press("#vb textarea","Enter");await R.evaluate(()=>document.getElementById("vdim").click())};
 await od("555001","1231");await od("555002","0101");await od("555003","0102");await od("555004","01150102");await od("555005","1229");   // 555006 has none
 A.equal(await red(),"555005,555001","tomorrow, and one that is over");
 const all=()=>R.$$eval("#list .l",a=>a.map(x=>x.dataset.key).join()),late=()=>p.f("rack.html").$$eval("#list .l",a=>a.filter(x=>/未到/.test(getComputedStyle(x,"::after").content)).map(x=>x.dataset.key).join()),num=()=>p.$$eval("#tabs button i",a=>a.map(i=>i.parentNode.textContent+i.dataset.n).join());
 A.equal(await all(),"555005,555001,555002,555004,555003,555006","the first OD first, none last");A.equal(await late(),"555005");await p.until(async()=>await num()==="貨架2","on the tab");await p.shot("od-red");
 await p.pass(11*60000);await is("555005,555001,555002","12/31, by itself");A.equal(await late(),"555005","not on the day itself");await p.until(async()=>await num()==="貨架3","three");
 await p.pass(24*HOUR-60000*30);A.equal(new Date(g.now()).getDate(),31);if((await p.tabs()).length===2)await unlock(p);await p.tab("貨架");
 await p.pass(40*60000);if((await p.tabs()).length===2){await unlock(p);await p.tab("貨架")}
 const Q=p.f("rack.html"),red2=()=>Q.$$eval("#list .l.due",a=>a.map(x=>x.dataset.key).join());await p.until(async()=>await red2()==="555005,555001,555002,555004,555003","1/1/2027");A.equal(await late(),"555005,555001");await p.shot("od-late");
 // on another tab, also when the page is opened there; not while locked
 await p.tab("MVM");A.equal(await num(),"貨架5");await p.shot("od-tab");await p.reload();await p.pass(2000);await p.until(async()=>{await p.pass(500);return await num()==="貨架5"},"貨架 never opened");
 const lk=await p.evaluate(()=>localStorage.getItem("lock-v1"));await p.evaluate(()=>{localStorage.setItem("lock-v1","{}");dispatchEvent(new StorageEvent("storage",{key:"lock-v1"}))});await p.until(async()=>(await p.tabs()).length===2,"locked");A.equal(await num(),"");
 await p.evaluate(v=>{localStorage.setItem("lock-v1",v);dispatchEvent(new StorageEvent("storage",{key:"lock-v1"}))},lk);await p.until(async()=>await num()==="貨架5","unlocked");await p.tab("貨架");
 // it came in
 await put({"c:311:A3":[["555001","2807","4"]]});const Q2=p.f("rack.html");await p.until(async()=>await Q2.$$eval("#list .l.due",a=>a.map(x=>x.dataset.key).join())==="555005,555002,555004,555003","on a pallet: black again");await p.until(async()=>await num()==="貨架4","one less");
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 貨架 with single taps only, as someone new would: anywhere on a pallet opens it, a name there the product; 補 and 取消 there",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}},x=(n,e)=>[String(600000+n),e||"2809","5"];
  ["蔘精","水梨","魚油","口罩","藻油","維骨力","鈣粉","沒貨"].forEach((n,i)=>o.kv["n:"+(600001+i)]={t,v:n});
  Object.entries({"311:A1":[x(1),x(2)],"311:A2":[x(3),x(4),x(5),x(2,"2901"),x(7)],"311:B1":[x(1,"2901")],"000:A1":[x(6)]}).forEach(([k,v])=>o.kv["c:"+k]={t,v});Object.assign(o.kv,{"p:work:000:A1":{t,v:1},"m:work:600007":{t,v:"s"}});
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.waitForSelector("#list .l");
 const list=()=>R.$$eval("#list>*",a=>a.map(x=>x.matches(".by")?"#"+x.textContent:(x.dataset.s==="o"?"*":"")+x.querySelector(".nm").textContent).join()),is=async(v,w)=>A.equal(await list(),v,w),down=()=>R.$$eval(".c.dn",a=>a.map(c=>c.dataset.pos).sort().join());
 const kv=()=>p.evaluate(()=>{const k=JSON.parse(localStorage.getItem("rack-v1")).kv;return JSON.stringify(Object.keys(k).filter(x=>/^[mp]:/.test(x)&&k[x].v).sort().map(x=>[x,k[x].v]))}),state=()=>R.$$eval("#want .on",a=>a.map(b=>b.textContent).join()),press=async t=>{const on=await state();if(t==="取消")A.notEqual(on,"");else A.notEqual(on,t+(t==="補"?"貨":""));await R.tap(t==="取消"?"#want .on":`#want [data-w="${t==="補"?"a":"w"}"]`);A.equal(await state(),t==="取消"?"":t==="補"?"補貨":t);A.equal(await R.isVisible("#vdim"),true,"stays open")};
 const aim=()=>R.$$eval("#bl .aim",a=>a.map(e=>e.textContent).join()),shows=async(pos,w)=>{A.deepEqual([await R.isVisible("#dim"),await R.isVisible("#vdim")],[true,false],w);A.equal(await R.innerText("#bt"),pos.replace(":"," "))},bare=async w=>{A.deepEqual([await R.isVisible("#dim"),await R.isVisible("#vdim"),await R.$$eval(".c.hit,.man,.has",a=>a.length),await R.innerText("#fx")],[false,false,0,"尋找"],w)},out=()=>R.evaluate(()=>document.getElementById("dim").click()),
  name=async(pos,n)=>{await R.tap(`.c[data-pos="${pos}"] div:has-text("${n}")`);await shows(pos,"the pallet, at once");A.equal(await aim(),n,"what the finger was on is blue");await p.pass(500);await R.tap(`#bl .nm:text-is("${n}")`);A.deepEqual([await R.isVisible("#dim"),await R.isVisible("#vdim")],[false,true]);A.equal(await R.innerText("#vt"),n);await p.pass(3000)},shut=async()=>{await p.until(async()=>!await R.$(".yd.busy"),"the forklift is gone");await R.tap("#vdim .yd",{position:{x:4,y:12}});A.equal(await R.isVisible("#vdim"),false)},start="維骨力,#待補,鈣粉",size0=p.viewportSize(),k0=await kv(),ask=async(q,b)=>{A.equal(await R.innerText("#ms"),q+" 是否整版取消");await p.shot("ask-pallet");await R.tap(`#mn button:text-is("${b}")`);A.equal(await R.isVisible("#mdim"),false,"one question")};await is(start);
 // where is it: the window says so; closed again it leaves its pallet as it was, and that one the rack
 await name("311:A1","蔘精");A.match(await R.innerText("#vp"),/311 A1[^]*311 B1/);await p.shot("tap-product");
 {const b=await R.$eval("#want",e=>{const r=e.getBoundingClientRect(),q=e.closest(".box").getBoundingClientRect();return [r.width,r.height,q.right-r.right,r.top-q.top]});A.ok(b[0]>=120&&b[1]>=40&&b[2]>=8&&b[3]>=4,"a large button "+b)}
 // 補: into the list at once, the pallet comes down; 取消: as before, and no pallet is left behind
 await press("補");await is("維骨力,蔘精,*水梨,#待補,鈣粉","補");A.equal(await down(),"000:A1,311:A1");await p.shot("tap-restock");await press("取消");await is("維骨力,*蔘精,*水梨,#待補,鈣粉","grey at once");await ask("311 A1","整版取消");await is(start,"取消");A.equal(await down(),"000:A1");A.equal(await kv(),k0,"nothing left behind");
 await shut();await shows("311:A1","back in the pallet");A.equal(await aim(),"蔘精");await p.shot("tap-aim");await p.pass(500);await out();await bare("nothing is left");
 // 待補 that waits: 補 makes it red and its pallet comes down
 const back7=await rackAsNow(p,R);await R.locator('#list .l[data-key="600007"]').tap();await p.pass(3000);await press("補");A.match(await kv(),/"m:work:600007","u"/);A.equal(await down(),"000:A1,311:A2");await press("取消");await ask("311 A2","整版取消");A.doesNotMatch(await kv(),/m:work:600007/);A.equal(await down(),"000:A1");await R.evaluate(()=>document.getElementById("vdim").click());await R.tap("#undo");A.match(await kv(),/"m:work:600007","u"/,"one step");A.equal(await down(),"000:A1,311:A2");await p.pass(400);await R.tap("#undo");A.doesNotMatch(await kv(),/m:work:600007/,"both parts again");A.equal(await down(),"000:A1");await back7();A.equal(await kv(),k0);
 // 待補 waits and brings no pallet down; the other button changes it, the same one takes it back, 復原 goes back one step
 await name("311:A1","蔘精");await press("待補");await is("維骨力,#待補,鈣粉,蔘精","waits");A.equal(await down(),"000:A1");await p.shot("two-wait");await press("補");await is("維骨力,蔘精,*水梨,#待補,鈣粉","changed");A.equal(await down(),"000:A1,311:A1");await p.shot("two-restock");
 await press("待補");await is("維骨力,#待補,鈣粉,蔘精","back to 待補");A.equal(await down(),"000:A1","its pallet stays up");A.equal(await R.isVisible("#mdim"),false);await press("取消");await is(start,"taken back");A.equal(await kv(),k0);
 // on a pallet that comes down for another product 待補 comes along, and is 待補 all the same; taken back it is grey there
 await press("補");await shut();await p.pass(500);await R.tap('#bl .nm:text-is("水梨")');await p.pass(500);A.equal(await state(),"");await press("待補");await is("維骨力,蔘精,水梨,#待補,鈣粉","comes along");A.equal(await state(),"待補");A.equal(await down(),"000:A1,311:A1");await press("取消");await is("維骨力,蔘精,*水梨,#待補,鈣粉","grey");await shut();await p.pass(500);await R.tap('#bl .nm:text-is("蔘精")');await p.pass(500);await press("取消");await ask("311 A1","整版取消");A.equal(await kv(),k0);
 // a long name wraps, the buttons stay whole
 {const t=await R.innerText("#vt");for(const w of [360,393]){await p.setViewportSize({width:w,height:700});await R.evaluate(()=>{document.getElementById("vt").textContent="善存葉黃素加強錠大包裝（新到貨可能翻）"});const q=await R.evaluate(()=>{const b=e=>e.getBoundingClientRect(),h=b(document.querySelector("#vdim .hd")),t=b(document.getElementById("vt")),x=b(document.querySelector("#vdim .box")),L=[...document.querySelectorAll("#want button")].map(b);return [L.every(r=>r.width===60&&r.height===42&&r.right<=x.right-8&&r.bottom<=h.bottom+1&&r.left>=t.right),L[0].top===L[1].top,t.bottom<=h.bottom+1]});A.deepEqual(q,[true,true,true],w);if(w===360)await p.shot("two-long")}await R.evaluate(t=>{document.getElementById("vt").textContent=t},t)}
 await p.setViewportSize(size0);await shut();await p.pass(500);await out();await p.pass(500);
 // wherever the finger comes down, the edges and the last bit of a full pallet too; a quick second tap changes nothing
 for(const [pos,x,y] of [["311:A1",.5,.06],["311:A1",.02,.3],["311:A1",.5,.95],["311:A2",.5,.5],["311:A2",.97,.97],["311:A2",.03,.7]]){const b=await R.locator(`.c[data-pos="${pos}"]`).boundingBox(),q=[b.x+b.width*x,b.y+b.height*y];await p.touchscreen.tap(...q);await R.waitForSelector("#dim",{state:"visible"});await shows(pos);if(y===.95)A.equal(await aim(),"","blank");await p.pass(100);await p.touchscreen.tap(...q);await new Promise(r=>setTimeout(r,100));await shows(pos,"a second tap");await p.pass(500);await out();await bare(pos+" "+[x,y])}
 await R.tap('.c[data-pos="311:A1"]');await p.pass(500);await p.shot("tap-pallet");
 // the name: anywhere on it or its item number; a quick second tap closes nothing, neither going in nor coming back
 for(const q of [".n",".nm"]){const b=await R.locator(`#bl .l >> nth=1 >> ${q}`).boundingBox(),at=[b.x+b.width/2,b.y+b.height/2];await p.touchscreen.tap(...at);await R.waitForSelector("#vdim",{state:"visible"});A.equal(await R.innerText("#vt"),"水梨");await p.pass(100);await p.touchscreen.tap(...at);await new Promise(r=>setTimeout(r,100));A.ok(await R.isVisible("#vdim"));await p.pass(3000);
  await p.until(async()=>!await R.$(".yd.busy"),"the forklift is gone");const y=await R.locator("#vdim .yd").boundingBox(),o=[y.x+4,y.y+12];await p.touchscreen.tap(...o);await R.waitForSelector("#dim",{state:"visible"});await shows("311:A1");await p.pass(100);await p.touchscreen.tap(...o);await new Promise(r=>setTimeout(r,100));await shows("311:A1");await p.pass(500)}
 // while a number is typed a tap on a name only ends that, and what is half typed below lights 新增 first
 await R.locator('#bl [data-f="q"]').first().tap();await R.fill("#bl input","6");await R.tap('#bl .nm:text-is("水梨")');await shows("311:A1","ends the typing");A.equal(await R.$("#bl input"),null);A.match(await p.evaluate(()=>localStorage.getItem("rack-v1")),/"600001","2809","6"/);
 await R.fill("#fi","6000");await R.tap('#bl .nm:text-is("水梨")');await shows("311:A1","half typed");A.ok(await R.$("#fa.wait"));await R.fill("#fi","");
 // one tap on 效期 or 數量 changes it
 await R.locator('#bl [data-f="q"]').first().tap();await R.fill("#bl input","8");await R.press("#bl input","Enter");A.match(await p.evaluate(()=>localStorage.getItem("rack-v1")),/"600001","2809","8"/);await R.evaluate(()=>document.getElementById("dim").click());
 await R.tap('.c[data-pos="311:C3"]');A.ok(await R.isVisible("#dim"));A.equal(await R.evaluate(()=>document.activeElement.id),"fi");await p.pass(500);await R.evaluate(()=>document.getElementById("dim").click());
 // a full pallet: its product, then a pallet on the floor; the name there of the window below only closes the pallet
 await name("311:A2","魚油");await R.tap('#vdim .ld[data-pos="311:A2"]');A.ok(await R.isVisible("#dim"));A.equal(await R.innerText("#bt"),"311 A2");await p.pass(500);await R.tap('#bl .nm:text-is("魚油")');A.deepEqual([await R.isVisible("#dim"),await R.isVisible("#vdim")],[false,true]);await p.pass(500);await shut();await shows("311:A2");await p.pass(500);await out();await bare("the full one");
 // from the list the window closes to the list; from there into a pallet and to another product, back to that pallet. 下貨單 is there again too
 await R.locator('#list .l[data-key="600006"]').tap();await p.pass(3000);await R.evaluate(()=>document.getElementById("vdim").click());await bare("the list");
 await R.locator('#list .l[data-key="600007"]').tap();await p.pass(3000);await R.tap('#vdim .ld[data-pos="311:A2"]');await p.pass(500);await R.tap('#bl .nm:text-is("口罩")');A.equal(await R.innerText("#vt"),"口罩");await p.pass(3000);await R.evaluate(()=>document.getElementById("vdim").click());await shows("311:A2");await p.pass(500);await out();await bare("and out");
 await R.tap("#slip");await p.pass(3000);await R.tap('#sl .x[data-pos="000:A1"]');await p.pass(500);await R.tap('#bl .nm:text-is("維骨力")');A.deepEqual([await slipUp(R),await R.innerText("#vt")],[false,"維骨力"]);await p.pass(3000);await R.evaluate(()=>document.getElementById("vdim").click());A.ok(await slipUp(R));A.equal(await R.isVisible("#dim"),true);await p.pass(500);await out();A.ok(await slipUp(R));await p.pass(500);await R.evaluate(()=>document.getElementById("sdim").click());await bare("下貨單");
 // while 尋找 marks something a tap on what is blank only ends that: the rest of a pallet, an empty place, beside the rack; the next one opens. A pallet of names opens, and the marks stay
 const seek=async()=>{await R.fill("#find","600001");await p.pass(300);await p.pass(3000);await R.evaluate(()=>document.getElementById("vdim").click());A.equal(await R.isVisible("#dim"),false);A.equal(await R.$$eval(".c.hit",a=>a.length),2);await p.pass(500)};
 await seek();await R.tap('.c[data-pos="311:A1"] div:has-text("水梨")');await shows("311:A1");await p.pass(500);await R.tap('#bl .nm:text-is("水梨")');await p.pass(3000);await shut();await p.pass(500);await out();A.equal(await R.$$eval(".c.hit",a=>a.length),2);A.equal(await R.inputValue("#find"),"600001");await p.pass(500);
 for(const q of ["c","e","o"]){await R.evaluate(()=>{document.getElementById("sc").scrollTop=0});if(!await R.$(".c.hit"))await seek();A.ok(await R.$(".c.hit"));
  const b=await R.locator(`.c[data-pos="${q==="e"?"311:B3":"311:A1"}"]`).boundingBox(),l=await R.locator("#zone").boundingBox(),at=q==="o"?[l.x+l.width-60,l.y+l.height-8]:[b.x+b.width/2,b.y+b.height-6];await p.touchscreen.tap(...at);await p.until(async()=>!await R.$(".c.hit,.man"),"gone "+q);A.equal(await R.isVisible("#dim"),false);A.equal(await R.innerText("#fx"),"尋找");
  await p.touchscreen.tap(...at);await new Promise(r=>setTimeout(r,100));A.equal(await R.isVisible("#dim"),false,"a quick second tap opens nothing");await p.pass(500);if(q!=="o"){await p.touchscreen.tap(...at);await R.waitForSelector("#dim",{state:"visible"});await p.pass(500);await R.evaluate(()=>document.getElementById("dim").click())}}
 // sliding the rack leaves it
 await seek();await R.evaluate(()=>{document.querySelector(".pn.on .sw").scrollLeft=80});await p.pass(300);A.ok(await R.$(".c.hit"));await R.evaluate(()=>{document.querySelector(".pn.on .sw").scrollLeft=0});await clr(R);await name("311:A2","魚油");
 // from the pallet that comes down already, though another has an earlier 效期; the pallet stays for the others
 await press("補");const one=await list(),d1=await down();await shut();await p.pass(500);await out();await p.pass(500);
 await R.locator('#list .l[data-key="600002"]').tap();await p.pass(400);A.ok(await R.isVisible("#vdim"));await p.pass(3000);await press("補");A.equal(await down(),d1);A.ok(!(await list()).includes("*水梨"));await press("取消");A.equal(await list(),one);A.equal(await down(),d1);await R.evaluate(()=>document.getElementById("vdim").click());
 // 收發: 取消, and 補 again, from there. 缺貨: into the list and out of it
 await R.locator('#list .l[data-key="600006"]').tap();await p.pass(3000);const k1=await kv();await press("取消");A.ok(!(await list()).includes("維骨力"));await press("補");A.ok((await list()).includes("維骨力"));A.equal(await kv(),k1);await R.evaluate(()=>document.getElementById("vdim").click());
 await R.fill("#find","600008");await p.pass(300);A.ok(await R.isVisible("#vdim"));await press("補");A.match(await list(),/#缺貨,沒貨$/);await press("取消");A.ok(!(await list()).includes("沒貨"));await R.evaluate(()=>document.getElementById("vdim").click());await clr(R);
 // a rack added by mistake: a tap on its number offers to take it away
 await R.tap("#plus");await R.fill("#newr","777");A.equal(await R.$eval(".rk.on",b=>b.textContent),"777");await R.tap('.rk[data-r="777"]');await R.tap('#mn button:text-is("移除")');A.equal(await R.$('.rk[data-r="777"]'),null);await R.tap("#undo");A.ok(await R.$('.rk[data-r="777"]'));
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 補貨 and the others of its pallets are one: 要補 black, the others grey behind them; two taps turn one into the other, one opens the window",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}};
  [["600001","鈣鎂鋅"],["600002","葉黃素"],["600003","魚油"],["600004","口罩"],["600005","藻油"],["600006","維骨力"],["600007","鈣粉"]].forEach(([i,v])=>{o.kv["n:"+i]={t,v}});
  Object.assign(o.kv,{"c:311:A1":{t,v:[["600002","2809","5"],["600001","2808","60"],["600003","2809","6"]]},"c:311:A2":{t,v:[["600004","2809","5"],["600005","2809","6"]]},"c:311:A3":{t,v:[["600002","2801","5"]]},"c:311:A4":{t,v:[["600007","2809","5"]]},"c:000:A1":{t,v:[["600006","2809","5"]]},"m:work:600001":{t,v:"u"},"m:work:600004":{t:t+1,v:"u"},"m:work:600007":{t:t+2,v:"s"},"p:work:000:A1":{t,v:1}});
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.waitForSelector("#list .l");
 // what the list says: * grey, # a heading
 const list=()=>R.$$eval("#list>*",a=>a.map(x=>x.matches(".by")?"#"+x.textContent:(x.dataset.s==="o"?"*":"")+x.querySelector(".nm").textContent).join()),is=(v,what)=>p.until(async()=>await list()===v,what);
 const kv=k=>p.evaluate(k=>(JSON.parse(localStorage.getItem("rack-v1")).kv[k]||{}).v??null,k),down=()=>R.$$eval(".c.dn",a=>a.map(c=>c.dataset.pos).sort().join()),note=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("worklist-v1")||"{}").note||"");
 const two=async i=>{const l=R.locator(`#list .l[data-key="${i}"]`);await l.dblclick();await p.pass(400);A.equal(await R.isVisible("#vdim"),false,"no window")},grey=i=>R.$eval(`#list .l[data-key="${i}"] .nm`,e=>getComputedStyle(e).color);
 const start="維骨力,鈣鎂鋅,*葉黃素,*魚油,口罩,*藻油,#待補,鈣粉",at0="000:A1,311:A1,311:A2";const back=await rackAsNow(p,R);await is(start,"one part");A.equal(await down(),at0);A.notEqual(await grey(600002),await grey(600001));
 A.deepEqual(await R.$$eval("#list .l",a=>a.map(l=>(l.classList.contains("pa")?"[":"")+l.dataset.key.slice(-1)+(l.classList.contains("pz")?"]":""))),["6","[1","2","3]","[4","5]","7"]);await p.shot("one-part");
 // grey to 要補: red on the rack, in the lists, from this very pallet and no other, though A3 is earlier
 await two(600002);await p.until(async()=>!(await list()).includes("*葉黃素"),"要補");A.equal((await list()).split(",").sort().join(),start.replace("*葉黃素","葉黃素").split(",").sort().join());A.equal(await down(),at0);A.equal(await kv("m:work:600002"),"n");
 await p.until(async()=>{await p.pass(1000);return /葉黃素/.test(await note())},"in 工作清單");await p.shot("one-part-black");
 // and back
 await two(600002);await is(start,"grey again");A.equal(await kv("m:work:600002"),null);A.equal(await down(),at0);await p.until(async()=>{await p.pass(1000);return !/葉黃素/.test(await note())},"out of 工作清單");
 // the last one of a pallet: it is asked whether the pallet stays up. Yes: one 復原 brings all of it back
 const ask=async(q,b)=>{A.equal(await R.innerText("#ms"),q+" 是否整版取消");await R.tap(`#mn button:text-is("${b}")`);A.equal(await R.isVisible("#mdim"),false,"nothing else is asked")};
 await two(600004);await ask("311 A2","整版取消");A.equal(await down(),"000:A1,311:A1");A.ok(!/口罩|藻油/.test(await list()));await R.tap("#undo");await is(start,"one step");A.equal(await down(),at0);
 // no: nothing vanishes, the pallet still comes down, in its place in the list
 await two(600004);await ask("311 A2","保留");await p.until(async()=>(await list()).includes("*口罩"),"all grey");A.equal(await down(),at0);A.ok((await list()).includes("*藻油"));A.ok(!/口罩/.test((await list()).replace("*口罩","")));
 await R.tap("#slip");A.ok((await slipAt(R)).includes("311:A2"),"下貨單");await R.evaluate(()=>document.getElementById("sdim").click());
 await two(600001);await ask("311 A1","保留");await p.until(async()=>(await list()).includes("*鈣鎂鋅"),"grey too");A.equal(await down(),at0);A.match(await list(),/^維骨力,(\*(鈣鎂鋅|葉黃素|魚油),){3}\*(口罩|藻油),\*(口罩|藻油),#待補,鈣粉$/,"every pallet in its place");await p.shot("one-part-grey");
 // 復原 is one step; the same button does it again and takes it back again. The step before stays
 const grey1=await list();await R.tap("#undo");await p.until(async()=>!(await list()).includes("*鈣鎂鋅"),"undone");A.ok((await list()).includes("*口罩"));A.equal(await R.textContent("#undo"),"取消\n復原");
 await p.pass(400);await R.tap("#undo");await is(grey1,"done again");A.equal(await R.textContent("#undo"),"復原");await p.pass(400);await R.tap("#undo");await p.until(async()=>!(await list()).includes("*鈣鎂鋅"),"undone again");A.ok((await list()).includes("*口罩"));
 await back();await is(start,"as at the start");A.equal(await down(),at0);
 // in 收發 too, and nothing is asked: the pallet comes down all the same
 await two(600006);await is(start.replace("維骨力","*維骨力"),"收發 grey");A.equal(await down(),at0);await two(600006);await is(start,"收發 again");A.equal(await down(),at0);
 // 待補 waits for a pallet: two taps change nothing
 for(const i of ["600007"]){await R.locator(`#list .l[data-key="${i}"]`).tap();A.equal(await R.isVisible("#vdim"),true,"at once");await R.evaluate(()=>document.getElementById("vdim").click());await p.pass(600);await is(start,i)}
 // one tap: the window, a moment later; two quick ones on two products are not a double tap
 await R.locator('#list .l[data-key="600002"]').tap();await R.waitForSelector("#vdim",{state:"visible"});A.equal(await R.innerText("#vi"),"600002");await R.evaluate(()=>document.getElementById("vdim").click());await p.pass(600);
 await R.evaluate(()=>{for(const i of ["600002","600003"])document.querySelector(`#list .l[data-key="${i}"]`).click()});await R.waitForSelector("#vdim",{state:"visible"});A.equal(await R.innerText("#vi"),"600003");await R.evaluate(()=>document.getElementById("vdim").click());A.equal(await list(),start);
 // two pallets come down for it: one question, one step back
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")),v=["00000","600001","00000"];Object.assign(o.kv,{"c:311:A5":{t,v:[["600001","2808","1"]]},"p:work:311:A1":{t,v},"p:work:311:A5":{t,v}});o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now());
 await p.go();await p.tab("貨架");await p.pass(3000);const S=p.f("rack.html");await S.waitForSelector("#list .l");const dn=()=>S.$$eval(".c.dn",a=>a.map(c=>c.dataset.pos).sort().join());A.equal(await dn(),at0+",311:A5");
 A.equal(await S.$$eval('#list .l[data-key="600001"]',L=>L.map(l=>l.dataset.pos).join()),"311:A1","one line");await S.locator('#list .l[data-key="600001"]').last().dblclick();await p.pass(400);A.equal(await S.innerText("#ms"),"311 A1、311 A5 是否整版取消");await S.tap('#mn button:text-is("整版取消")');A.equal(await dn(),"000:A1,311:A2");await S.tap("#undo");A.equal(await dn(),at0+",311:A5");
 // 沒補到: off the list, or still on it. After 取消 of a pallet, with one 復原 for both; the question stands a little above the middle
 const kept=()=>S.$$eval("#list .l:not(.o)",a=>a.map(l=>l.dataset.key.slice(-1)).sort().join("")),press=t=>S.tap(`#mdim button:text-is("${t}")`),take=async pos=>{await S.evaluate(s=>document.querySelector(`.c[data-pos="${s}"]`).click(),pos);await p.pass(400);await S.tap("#take")};
 A.equal(await kept(),"1467");await take("311:A2");A.equal(await S.innerText("#ms"),"600004 口罩 沒補到 請確認");await p.shot("ask-missed");
 A.ok(await S.$eval("#mdim .box",b=>{const r=b.getBoundingClientRect();return Math.abs((r.top+r.bottom)/2-innerHeight*.4)<2}),"at 40%");
 await press("還是要補");A.equal(await kept(),"1467");A.equal(await dn(),"000:A1,311:A1,311:A5");await S.tap("#undo2");A.equal(await dn(),at0+",311:A5");await S.tap("#take");await press("不補了");A.equal(await kept(),"167");await S.tap("#undo2");A.equal(await kept(),"1467");A.equal(await dn(),at0+",311:A5","one step");
 // several of them, when 下貨單 opens: a button each
 await S.evaluate(()=>document.getElementById("dim").click());await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")),n={t:t+5e3,v:"n"},x={t:t+5e3,v:null};Object.assign(o.kv,{"m:work:600001":n,"m:work:600002":n,"m:work:600004":n,"p:work:311:A1":x,"p:work:311:A2":x,"p:work:311:A5":x});o.rev=t+9e3;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+9e3))},g.now());
 await p.go();await p.tab("貨架");await p.pass(3000);await p.f("rack.html").waitForSelector("#list .l");const V=p.f("rack.html"),rows=()=>V.$$eval("#ms .mr div",a=>a.map(x=>x.textContent.slice(5,6)).join(""));
 await V.tap("#slip");A.equal((await rows()).split("").sort().join(""),"124");await p.shot("ask-several");await V.locator(".mr",{hasText:"葉黃素"}).locator("button").tap();A.equal((await rows()).split("").sort().join(""),"14");await V.tap('#mn button:text-is("還是要補")');A.equal(await V.isVisible("#mdim"),false);A.equal(await V.$$eval("#list .l",a=>a.map(l=>l.dataset.key.slice(-1)).sort().join("")),"1467");
 await V.evaluate(()=>document.getElementById("sdim").click());await V.tap("#slip");for(let i=0;i<2;i++)await V.locator(".mr button").first().tap();A.equal(await V.isVisible("#mdim"),false,"none left");
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 缺貨 stands at the very bottom of 補貨, red before 待補, and goes back by itself once it is on a pallet",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");const R=p.f("rack.html");await R.waitForSelector(".c");await p.pass(2000);
 let n=0;const put=o=>p.evaluate(([o,t])=>{const s=JSON.parse(localStorage.getItem("rack-v1"))||{v:1,kv:{}};for(const k in o)s.kv[k]={t,v:o[k]};s.rev=t;localStorage.setItem("rack-v1",JSON.stringify(s));localStorage.setItem("rack-v1-rev",String(t));document.querySelector('iframe[src*="rack"]').contentWindow.dispatchEvent(new StorageEvent("storage",{key:"rack-v1-rev"}))},[o,g.now()+ ++n]),seen=()=>R.$$eval("#list>*",a=>a.map(x=>x.matches(".by")?"#"+x.textContent:x.dataset.key)),is=(v,what)=>p.until(async()=>(await seen()).join()===v,what);
 await put({"c:311:A1":[["555001","2805","12"],["555007","2805","1"]],"c:311:A2":[["555004","2806","3"]]});
 for(const [i,v] of [["555002","u"],["555001","u"],["555005","s"],["555004","s"],["555006","u"]]){await put({["m:work:"+i]:v});await p.pass(50)}
 await is("555001,555007,#待補,555004,#缺貨,555002,555006,555005","order");await R.evaluate(()=>{document.getElementById("sc").scrollTop=1e5});await p.shot("out-of-stock");
 // its OD is typed in its window
 await R.locator('.l[data-key="555002"]').tap();const od=R.locator("#vb textarea");await od.tap();await od.pressSequentially("1228");A.equal(await od.inputValue(),"1228");await od.press("Enter");A.equal(await od.inputValue(),"12/28");A.match(await R.innerText("#vt"),/（缺貨）/);
 await R.evaluate(()=>document.getElementById("vdim").click());A.equal((await seen()).slice(-3).join(),"555002,555006,555005");
 const small=R.locator('.l[data-key="555002"] .tn');A.equal(await small.textContent(),"12/28");A.deepEqual(await small.evaluate(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect(),l=e.parentNode.getBoundingClientRect(),m=e.previousSibling.getBoundingClientRect();return [s.color,s.fontSize,r.left===l.left,r.bottom<l.bottom,r.top>m.bottom-4]}),["rgb(123, 130, 142)","11px",true,true,true]);A.equal(await R.locator('.l[data-key="555006"] .tn').textContent(),"");
 // held and dragged with a finger: onto the heading 缺貨 or, out of stock, onto the others of a pallet = nothing; 待補 = 待補, 補貨 = red
 const cdp=await p.context().newCDPSession(p),touch=(type,x,y)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x,y}]});
 const drag=async(key,to)=>{await R.evaluate(k=>{const s=document.getElementById("sc"),l=document.querySelector(`.l[data-key="${k}"]`);s.scrollTop=1e5;document.activeElement.blur();if(l.getBoundingClientRect().top<s.getBoundingClientRect().top)l.scrollIntoView({block:"center"})},key);const a=await R.locator(`.l[data-key="${key}"] .nm`).boundingBox(),x=a.x+15,y=a.y+8;
  await touch("touchStart",x,y);await p.pass(500);const t=await R.locator(to).boundingBox();const tx=/#ob/.test(to)?t.x+t.width/2:x;await touch("touchMove",x,y-70);await touch("touchMove",tx,t.y+t.height/2+30);await touch("touchMove",tx,t.y+t.height/2);await touch("touchEnd");await p.pass(200)};
 const before="555001,555007,#待補,555004,#缺貨,555002,555006,555005",yellow=()=>R.$eval('.l[data-key="555002"]',l=>l.dataset.s);   // 555002 has an OD, so it stays the first

 // the bays stand at the bottom, always in the same places, without what the product is already. Let go near where it was held, or back there = nothing;
 // held where they come up, the finger has to leave them first
 const F=await R.evaluate(()=>frameElement.getBoundingClientRect().top),spots=new Set(),over=()=>R.$$eval("#ob .over",e=>e.map(e=>e.dataset.k).join());
 for(const [key,can] of [["555001","待補,不補"],["555007","補貨,待補"],["555004","補貨,不補"],["555002","待補,不補"]])for(const at of ["low","high","mid"]){
  await R.evaluate(([k,at])=>{const z=document.getElementById("zone"),s=document.getElementById("sc");z.style.paddingTop=z.style.paddingBottom="900px";const l=document.querySelector(`.l[data-key="${k}"]`).getBoundingClientRect(),r=s.getBoundingClientRect();s.scrollTop+=l.top-(at==="low"?innerHeight-70:at==="high"?r.top+document.getElementById("zk").offsetHeight+4:(r.top+innerHeight)/2)},[key,at]);
  const a=await R.locator(`.l[data-key="${key}"] .nm`).boundingBox(),x=a.x+15,y=a.y+8,was=(await seen()).join(),what=key+" "+at;await touch("touchStart",x,y);await p.pass(500);
  const B=await R.$$eval("#ob .bay",e=>e.map(e=>{const r=e.getBoundingClientRect();return [e.textContent,getComputedStyle(e).visibility==="visible",r.left,r.right,r.top,r.bottom]}));spots.add(JSON.stringify(B.map(b=>[b[0]].concat(b.slice(2)))));A.equal(B.filter(b=>b[1]).map(b=>b[0]).join(),can,what);
  if(key==="555002"||key==="555007")await p.shot("bays-"+key.slice(-1)+"-"+at);const [,,l,r,t,b]=B.find(b=>b[1]),mx=(l+r)/2,my=F+(t+b)/2;
  if(at==="low"){A.ok(y>=F+t&&y<=F+b,"under the finger "+[y,F,t,b,what]);A.ok(await R.$("#ob.off"));for(const q of B){await touch("touchMove",(q[2]+q[3])/2,my);A.equal(await over(),"",what)}await touch("touchEnd");await p.pass(200);A.equal((await seen()).join(),was,what+" let go there");await touch("touchStart",x,y);await p.pass(500)}
  await touch("touchMove",x,y-50);await p.pass(50);A.equal(await over(),"",what);await touch("touchMove",x,Math.min(y,F+t)-90);await touch("touchMove",mx,my);await p.pass(50);A.equal((await over()).length>0,true,what);A.equal(await R.$("#ob.off"),null);
  await touch("touchMove",x+15,at==="low"?y-56:y+30);await touch("touchEnd");await p.pass(200);A.equal((await seen()).join(),was,what);A.equal(await R.isVisible("#ob"),false)}
 A.equal(spots.size,1,"always the same places");
 await R.evaluate(()=>{const z=document.getElementById("zone");z.style.paddingTop="";z.style.paddingBottom="260px"});   // the lines stand higher, with the bars below them, not over the headings
 await drag("555006",'.l[data-key="555007"]');A.equal((await seen()).join(),before);await drag("555004",'.by[data-s="x"]');A.equal((await seen()).join(),before);
 await drag("555002",'.by[data-s="w"]');await p.until(async()=>await yellow()==="w","待補 now");A.equal((await seen()).join(),before);await drag("555002",'#ob [data-k="a"]');await p.until(async()=>await yellow()==="a","red again");A.equal((await seen()).join(),before);
 // grey onto 待補: restocked with its pallet, as 待補; onto 不補: grey again
 const seven=()=>p.evaluate(()=>(JSON.parse(localStorage.getItem("rack-v1")).kv["m:work:555007"]||{}).v||""),part=()=>R.$eval('.l[data-key="555007"]',l=>l.dataset.s);
 await drag("555007",'#ob [data-k="w"]');A.deepEqual([await seven(),await part()],["s","a"]);await drag("555007",'#ob [data-k="out"]');A.deepEqual([await seven(),await part()],["","o"]);A.equal((await seen()).join(),before);
 // it came in: back in its own place; all in stock = no 缺貨
 await put({"c:311:A3":[["555002","2807","4"],["555006","2807","4"]]});await is("555001,555007,555006,555002,#待補,555004,#缺貨,555005","back up");
 await put({"c:205:A1":[["555005","2807","4"]]});await is("555001,555007,555006,555002,#待補,555005,555004","none left out");
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 清空清單 of 工作清單 takes only what was restocked, in the list, 純補貨 and 貨架; 待動排面 is on its own",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");const R=p.f("rack.html");await R.waitForSelector(".c");await p.pass(2000);
 for(const i of ["555001","555002"]){await need(R,i)}
 await R.evaluate(()=>{const c=document.querySelector('.c[data-pos="311:A1"]');c.dispatchEvent(new MouseEvent("click",{bubbles:true}))});await p.pass(400);
 await R.waitForSelector("#fi",{state:"visible"});await R.fill("#fi","555001");await R.fill("#fe","2805");await R.fill("#fq","12");await R.press("#fq","Enter");await R.evaluate(()=>document.getElementById("dim").click());
 const rows=()=>R.$$eval("#list .l",a=>a.map(x=>x.querySelector(".nm").textContent+x.querySelector(".tn").textContent));await p.until(async()=>(await rows()).join()==="機密甲,機密乙","rows");
 const note=k=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)||"{}").note||"",k),Y=p.f("layout.html"),is=(v,what)=>p.until(async()=>{await p.pass(1000);return await note("worklist-v1")===v},what);
 await is("機密甲","the one out of stock is not in the list");
 const empty=async t=>{await p.tab(t);await p.pass(500);await Y.waitForSelector("#fc",{state:"visible"});await Y.tap("#fc");const b=Y.locator('dialog[open] button:text-is("清空")');await b.waitFor();await p.shot("clear-"+t);await b.tap()};
 await empty("待動排面");await p.pass(3000);A.equal(await note("worklist-v1"),"機密甲");A.equal((await rows()).length,2);
 await empty("工作清單");await is("","emptied");await p.until(async()=>(await rows()).join()==="機密乙","only the one out of stock is left on 貨架");
 await p.pass(90000);A.deepEqual(await rows(),["機密乙"]);await p.tab("貨架");await p.pass(1000);
 await R.evaluate(()=>{const c=document.querySelector('.c[data-pos="311:A2"]');c.dispatchEvent(new MouseEvent("click",{bubbles:true}))});await p.pass(400);
 await R.waitForSelector("#fi",{state:"visible"});await R.fill("#fi","555002");await R.fill("#fe","2806");await R.fill("#fq","5");await R.press("#fq","Enter");await R.evaluate(()=>document.getElementById("dim").click());await is("機密乙","written once it is there");await p.tab("純補貨");await p.until(async()=>{const t=await Y.evaluate(()=>document.getElementById("stage").innerText);return /機密乙/.test(t)&&!/機密甲/.test(t)},"純補貨 too");await p.shot("pure-cleared");
 // the button on 純補貨 is the one of 工作清單: same question, same effect on all three, and 貨架 can take it back
 const ask=async t=>{await Y.tap("#pbc");await Y.locator("dialog[open]").waitFor();A.match(await Y.locator("dialog[open]").innerText(),/^清空清單？/);await p.shot("pure-ask");await Y.locator(`dialog[open] button:text-is("${t}")`).tap();await p.pass(1000)},
  qty=()=>p.evaluate(()=>{const s=JSON.parse(localStorage.getItem("rack-v1"));return (s.kv||s)["c:311:A2"]||null}),had=JSON.stringify(await qty());A.match(had,/"555002","2806","5"/);
 await Y.waitForSelector("#pbc",{state:"visible"});await p.shot("pure-buttons");A.ok(await Y.isHidden("#fc"));A.ok(await Y.evaluate(()=>[...document.querySelectorAll("#pb button")].every((b,i,a)=>{const r=b.getBoundingClientRect(),q=i&&a[i-1].getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.height<40&&(!i||r.left>=q.right)})),"the three buttons fit in one row");
 await ask("取消");await p.pass(3000);A.equal(await note("worklist-v1"),"機密乙");A.equal(JSON.stringify(await qty()),had);
 await ask("清空");await is("","emptied from 純補貨");await p.until(async()=>{await p.pass(500);return !/機密乙/.test(await Y.evaluate(()=>document.getElementById("stage").innerText))},"補貨 and 下貨單 empty");await p.shot("pure-emptied");await p.until(async()=>!(await rows()).length,"貨架 too");await p.until(async()=>!/"5"/.test(JSON.stringify(await qty())),"數量 blank");
 await p.tab("工作清單");await p.pass(1000);A.ok(!/機密乙/.test(await Y.evaluate(()=>document.getElementById("stage").innerText)));
 await p.tab("貨架");await p.pass(1000);await R.locator('button:visible:text-is("復原")').first().tap();await p.until(async()=>/"555002","2806","5"/.test(JSON.stringify(await qty())),"taken back on 貨架");
 // 取消復原 blanks it again; both ways are still there after the page was opened anew
 const press=async t=>{await p.pass(400);const b=p.f("rack.html").locator("#undo");await p.until(async()=>(await b.isVisible())&&(await b.textContent()).replace("\n","")===t,t);await b.tap()},full=async()=>/"555002","2806","5"/.test(JSON.stringify(await qty()));
 await press("取消復原");await p.until(async()=>!await full(),"blank again");await press("復原");await p.until(full,"back again");
 await p.go();await p.tab("貨架");await p.pass(3000);await press("取消復原");await p.until(async()=>!await full(),"after a reload");await p.go();await p.tab("貨架");await p.pass(3000);await press("復原");await p.until(full,"and back");
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 清空清單 takes every 待確認 and 標記 off and makes the pallets of today 待確認; twice, with nothing left to clear, changes nothing; 復原 brings all back",async()=>{
 const g=locked();{const d=new Date(g.now()+24*HOUR);d.setHours(20,0,0,0);g.env.shift+=d-g.now()}
 const p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 // A1 and A2 framed before today ("1" = by an older copy of the page), A1 comes down again, A3 comes down, A4 has a plain name key beside it
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}};[1,2,3,4].forEach(n=>{o.kv["n:60000"+n]={t,v:"商品"+n};o.kv["c:311:A"+n]={t,v:[["60000"+n,"2809","5"]]}});
  Object.assign(o.kv,{"c:205:B12":{t,v:[["600004","2901","7"]]},"n:0311101":{t,v:"1"},"n:0311102":{t,v:"1"},"n:0205212":{t,v:"0102"},"n:0311402":{t,v:"0102"},"n:012345":{t,v:"膠膜"},"m:work:600001":{t,v:"u"},"m:work:600003":{t,v:"u"}});
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-24*HOUR);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html"),Y=p.f("layout.html");await R.waitForSelector("#list .l");
 const frames=()=>R.evaluate(()=>[".c.qb",".c.ck"].map(q=>[...document.querySelectorAll(q)].map(c=>c.dataset.pos).sort().join()).join("|")),qty=()=>p.evaluate(()=>{const k=JSON.parse(localStorage.getItem("rack-v1")).kv;return [1,2,3,4].map(n=>k["c:311:A"+n].v[0][2]).join()+"|"+k["c:205:B12"].v[0][2]+"|"+k["n:012345"].v});
 const empty=async()=>{await p.tab("工作清單");await p.pass(500);await Y.waitForSelector("#fc",{state:"visible"});await Y.tap("#fc");const b=Y.locator('dialog[open] button:text-is("清空")');await b.waitFor();A.equal((await Y.locator("dialog[open]").innerText()).replace(/\s+/g," ").trim(),"清空清單？ 取消 清空");await b.tap();await p.pass(3000);await p.tab("貨架");await p.pass(1000)};
 const is=(v,w)=>p.until(async()=>{await p.pass(500);return await frames()===v},w),onServer=k=>{const x=JSON.parse(JSON.stringify(g.gs.lockedRack_(g.SP).kv))[k];return x&&x[1]};
 const was="311:A2|205:B12,311:A1,311:A2",q0="5,5,5,5|7|膠膜";A.equal(await frames(),was);
 await empty();await is("311:A1,311:A3|","only today's");A.equal(await qty(),",5,,5|7|膠膜");
 const note=()=>p.evaluate(()=>{const k=JSON.parse(localStorage.getItem("rack-v1")).kv;return ["01","02","03"].map(n=>(k["n:03118"+n]||{}).v||"").join("|")});A.equal(await note(),"600001,2809,5||600003,2809,5","速記 still knows the 數量");
 await R.tap("#undo");A.equal(await frames(),was);A.equal(await qty(),q0,"one step back");A.equal(await note(),"||");
 // cleared again after 復原 (the red marks are not part of it), then twice more by mistake; one framed by hand since stays too
 for(const i of ["600001","600003"]){await need(R,i)}await empty();await is("311:A1,311:A3|","again");
 await R.tap('.c[data-pos="311:A4"]');await p.pass(400);A.equal(await R.innerText("#chk"),"標記");A.equal(await R.isVisible("#cfm"),false);await R.tap("#chk");await R.evaluate(()=>document.getElementById("dim").click());const now="311:A1,311:A3|311:A4";A.equal(await frames(),now);
 for(let i=0;i<2;i++){await empty();await p.pass(65000);A.equal(await frames(),now,"by mistake")}
 await p.until(async()=>{await p.pass(1000);return onServer("n:0311403")&&onServer("n:0311102")===null},"synced");
 // the same day, something to clear again: all from before goes, 復原 brings it back
 const N=R,fr=frames;await need(N,"600002");await p.pass(1500);await empty();await is("311:A2|","all from before gone");
 await N.tap("#undo");A.equal(await fr(),now);await p.pass(500);await N.tap("#undo");A.equal(await fr(),"311:A2|","取消復原");await p.pass(500);await N.tap("#undo");A.equal(await fr(),now);
 // checked: one tap in its window; 復原 of that; moved, the blue goes along
 const look=q=>N.$eval(q,e=>[getComputedStyle(e).backgroundColor,getComputedStyle(e.querySelector("div")).color].join());A.equal(await look('.c[data-pos="311:A1"]'),"rgb(229, 235, 240),rgb(54, 83, 107)");
 await N.tap('.c[data-pos="311:A1"]');await p.pass(400);A.equal(await N.innerText("#cfm"),"確認");A.ok(await N.evaluate(()=>{const r=[...document.querySelectorAll("#dim .hd button")].filter(e=>e.offsetWidth).map(e=>e.getBoundingClientRect()),b=document.querySelector("#dim .box").getBoundingClientRect();return r.every((x,i)=>x.right<=b.right-6&&x.height<40&&(!i||x.left>=r[i-1].right))}),"the buttons fit in one row");await p.shot("confirm");
 await N.tap("#cfm");A.equal(await N.isVisible("#cfm"),false);await N.evaluate(()=>document.getElementById("dim").click());A.equal(await fr(),"311:A3|311:A4");A.equal(await note(),"||600003,2809,5");await p.pass(500);await N.tap("#undo");A.equal(await fr(),now);
 // wanted again: red counts, and the names are not grey
 await need(N,"600001");A.equal((await look('.c[data-pos="311:A1"]')).slice(0,18),"rgb(255, 240, 240)");A.equal(await fr(),now);
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": a 清空清單 from before the rule of 2026-12-29 takes no marks and nothing out of 收發 when the new page opens; the next one does",async()=>{
 const g=locked();g.env.shift+=new Date(2026,11,29,1,0)-g.now();const p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}};Object.assign(o.kv,{"c:311:A1":{t,v:[["555001","2809","5"]]},"c:311:A2":{t,v:[["555002","2809","5"]]},"n:0311101":{t,v:"1"},"m:work:555002":{t,v:"u"},"c:000:B01":{t,v:[["555003","2809",""]]},"p:work:000:B01":{t,v:["555003"]}});
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html"),Y=p.f("layout.html");await R.waitForSelector("#list .l");
 const frames=()=>R.evaluate(()=>[".c.qb",".c.ck"].map(q=>[...document.querySelectorAll(q)].map(c=>c.dataset.pos).sort().join()).join("|")),empty=async()=>{await p.tab("工作清單");await p.pass(500);await Y.waitForSelector("#fc",{state:"visible"});await Y.tap("#fc");await Y.locator('dialog[open] button:text-is("清空")').tap();await p.pass(3000);await p.tab("貨架");await p.pass(1000)};
 const recv=()=>p.evaluate(()=>!!JSON.parse(localStorage.getItem("rack-v1")).kv["c:000:B01"].v);
 await empty();await p.until(async()=>{await p.pass(300);return await frames()==="311:A2|311:A1"},"before it");A.equal(await recv(),true);await p.pass(40*60000);A.equal(await frames(),"311:A2|311:A1","nothing goes by itself");A.equal(await recv(),true);
 await empty();await p.until(async()=>{await p.pass(300);return await frames()==="|"},"after it");A.equal(await recv(),false);A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 清空清單 empties all of 收發, restocked or not, in every row; the racks keep their pallets; one 復原 brings all of it back, one more takes it away again",async()=>{
 const g=locked();{const d=new Date(g.now()+24*HOUR);d.setHours(20,0,0,0);g.env.shift+=d-g.now()}
 const p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 // 收發: 2排前 restocked; the others cancelled by hand, with 6 waiting (待補) and 8 on a rack too; ?排 twice, RTV前, 廁所前. 311 A1 comes down, 205 B3 does not
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}},x=(n,q)=>["60000"+n,"2809",q||""];for(let i=1;i<=9;i++)o.kv["n:60000"+i]={t,v:"商品"+i};
  Object.entries({"000:A21":[x(1)],"000:C24":[x(2),x(8)],"000:B80":[x(6)],"000:B01":[x(3)],"000:C01":[x(4)],"000:A1":[x(5)],"000:A95":[x(7)],"311:A1":[x(9,"5")],"205:B3":[x(8,"7"),x(1,"4")]}).forEach(([k,v])=>{o.kv["c:"+k]={t,v};
   if(k.startsWith("000"))o.kv["p:work:"+k]={t,v:k==="000:A21"?1:v.map(e=>e[0])}});
  Object.assign(o.kv,{"m:work:600006":{t,v:"s"},"m:work:600008":{t,v:"s"}});
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html"),Y=p.f("layout.html");await R.waitForSelector("#list .l");
 const all=()=>p.evaluate(()=>{const k=JSON.parse(localStorage.getItem("rack-v1")).kv;return JSON.stringify(Object.keys(k).filter(x=>k[x].v!==null).sort().map(x=>[x,k[x].v]))}),recv=s=>(s.match(/c:000:\w+/g)||[]).join(),note=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("worklist-v1")||"{}").note||"");
 await need(R,"600009");
 await p.until(async()=>{await p.pass(1000);return /商品1/.test(await note())&&/商品9/.test(await note())},"in the list");
 const was=await all(),n0=await note();A.equal(recv(was).split(",").length,7);
 const empty=async()=>{await p.tab("工作清單");await p.pass(500);await Y.waitForSelector("#fc",{state:"visible"});await Y.tap("#fc");const b=Y.locator('dialog[open] button:text-is("清空")');await b.waitFor();const t=await Y.locator("dialog[open]").innerText();await b.tap();await p.pass(3000);await p.tab("貨架");await p.pass(1000);return t};
 A.match(await empty(),/收發 7 版也會清掉/);await p.until(async()=>{await p.pass(500);return recv(await all())===""},"empty");
 const gone=await all();A.doesNotMatch(gone,/:000:/);A.match(gone,/\["c:205:B3",\[\["600008","2809","7"\],\["600001","2809","4"\]\]\]/);A.match(gone,/\["c:311:A1",\[\["600009","2809",""\]\]\]/);A.match(gone,/m:work:600008/,"waits for the rack");A.doesNotMatch(gone,/m:work:60000[69]/);
 await p.until(async()=>{await p.pass(1000);return await note()===""},"the list too");await R.tap('.rk[data-r="000"]');await p.pass(500);await p.shot("recv-emptied");
 await R.tap("#undo");A.equal(await all(),was,"all of it back");await p.until(async()=>{await p.pass(1000);return await note()===n0},"in the list again");await p.shot("recv-back");
 await p.pass(1000);await R.tap("#undo");A.equal(await all(),gone,"取消復原");await p.until(async()=>{await p.pass(1000);return await note()===""},"and out of it");
 // by mistake once more, with nothing left to take: 復原 still knows the first one, on this device after a reload too
 await empty();A.equal(await all(),gone);await p.go();await p.tab("貨架");await p.pass(3000);const N=p.f("rack.html");await N.waitForSelector("#undo:not([hidden])");await N.tap("#undo");A.equal(await all(),was,"after a reload");
 await p.until(async()=>{await p.pass(1000);const k=g.gs.lockedRack_(g.SP).kv;return ["A21","C24","B80","B01","C01","A1","A95"].every(x=>k["c:000:"+x]&&k["c:000:"+x][1])},"on the server");await p.pass(90000);A.equal(await all(),was,"and it stays");
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 清空清單 dates that list tomorrow, over the ends of a month and a year; the other list keeps its date",async()=>{
 for(const [at,from,next,shown,slip] of [["2026-12-31T23:30:00+08:00","2026-12-31","2027-01-01","1/1（五）","1/1"],["2027-02-28T08:00:00+08:00","2027-02-28","2027-03-01","3/1（一）","3/1"]]){
  const g=server();g.env.shift=Date.parse(at)-Date.now();const r=g.post({action:"lock",op:"join",code:code(g),pw:PW,dev:"f".repeat(32)});A.ok(r.ok);g.tok=r.token;
  const p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");const R=p.f("rack.html"),Y=p.f("layout.html");await R.waitForSelector(".c");await p.pass(2000);
  const date=k=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)||"{}").date,k),on=()=>Y.evaluate(()=>[...document.querySelectorAll("#stage .wdate b")].map(b=>b.textContent).join()),there=k=>JSON.parse(g.post({action:"work",op:"get",token:g.tok}).lists[k].data).date;
  const slipDate=async()=>{await p.tab("純補貨");await p.until(async()=>{await p.pass(500);return (await on()).includes(",")},"純補貨");return (await on()).split(",")[1]};
  const setTo=async d=>{const b=Y.locator("#stage .wdate").first();await b.tap();const i=Y.locator('dialog[open] input[type="date"]');await i.fill(d);await p.pass(500);if(await Y.locator("dialog[open]").count())await Y.locator('dialog[open] button:text-is("確定")').tap();await p.pass(1500)};
  // both lists stand on another day first
  for(const t of ["工作清單","待動排面"]){await p.tab(t);await p.pass(500);await setTo("2026-11-05")}
  A.deepEqual([await date("worklist-v1"),await date("worklist2-v1")],["2026-11-05","2026-11-05"]);
  const empty=async(t,b,ok)=>{await p.tab(t);await p.pass(500);await Y.waitForSelector(b,{state:"visible"});await p.pass(500);await Y.tap(b);await Y.locator("dialog[open]").waitFor();A.match(await Y.locator("dialog[open]").innerText(),t==="待動排面"?/清空待動排面？/:/清空清單？/);await p.shot("tomorrow-ask");await Y.locator(`dialog[open] button:text-is("${ok}")`).tap();await p.pass(1500)};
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
 const open=async pos=>{await R.evaluate(s=>{const c=document.querySelector(`.c[data-pos="${s}"]`);c.dispatchEvent(new MouseEvent("click",{bubbles:true}))},pos);await p.pass(400)},shut=()=>R.evaluate(()=>document.getElementById("dim").click());
 const kv=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("rack-v1")).kv),at=async k=>((await kv())[k]||{}).v||null,names=pos=>R.$$eval(`.c[data-pos="${pos}"] div`,a=>a.map(x=>x.textContent).join());
 const good=async(i,e,q)=>{await R.fill("#fi",i);await R.fill("#fe",e);if(q)await R.fill("#fq",q);await R.tap("#fa")},sundry=async(n,q)=>{await R.tap("#fs");A.equal(await R.evaluate(()=>document.activeElement.id),"fo");A.equal(await R.getAttribute("#fo","inputmode"),null);await R.fill("#fo",n);if(q)await R.fill("#fq",q);await p.shot("sundry-typing");await R.tap("#fa")};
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
 await open("311:A3");await sundry("膠膜");await R.tap("#bl .dt");await R.tap("#bl .dt");await shut();await p.until(async()=>await list()==="膠膜,機密甲,機密乙","red");A.equal((await framed()).split(",").length,1,"one of the two pallets");
 A.ok(!(await R.textContent("#list")).includes(id));await p.until(async()=>{await p.pass(1000);return await note()==="膠膜"},"in 工作清單");
 await open("311:A3");await R.tap("#bl .dt");await shut();await p.until(async()=>await list()==="","mark off");await p.until(async()=>{await p.pass(1000);return await note()===""},"out again");
 // 補 of the whole pallet, 下貨單, 待補, 取消 with the question
 await open("311:A1");await R.tap("#take");await R.tap('#mn button:text-is("整版都補")');await shut();await p.until(async()=>await list()==="機密甲,膠膜,機密乙","whole pallet");await p.shot("sundry-list");
 await open("311:A2");await R.tap("#bl .dt");await R.tap("#bl .dt");await shut();A.equal(await framed(),"311:A1,311:A2");await R.tap("#slip");A.equal(await R.$eval("#sl .x:nth-child(2)",x=>[...x.children].map(c=>c.textContent).join()),"2,,空箱,311,A2");A.ok(!(await R.textContent("#sdim")).includes(id));await R.evaluate(()=>document.getElementById("sdim").click());
 await open("311:A2");await R.tap("#take");A.equal(await R.textContent("#ms"),"空箱 沒補到 請確認");await R.tap(`#mn button:text-is("還是要補")`);await R.tap("#bl .dt");await shut();A.equal(await framed(),"311:A1");
 // 收發: red by itself. A numbered product of the same name stays another one
 await R.tap('.rk:text-is("收發")');await R.tap("#radd");await p.pass(400);await R.tap('#rw button:text-is("2")');await R.tap('#zw button:text-is("前")');await p.pass(500);A.equal(await R.isVisible("#fs"),false,"no 雜物 there; what is on a pallet stays one");await R.evaluate(()=>document.getElementById("fs").click());await R.fill("#fo","機密丙");await R.tap("#fa");await good("555003","2807");await shut();A.equal(await framed(),"311:A1,000:A21");
 await p.until(async()=>{await p.pass(1000);return (await note()).split("\n").sort().join()===["機密甲","膠膜","機密乙","機密丙","機密丙（雜物）"].sort().join()},"five lines");
 await p.tab("純補貨");await p.until(async()=>{const t=await Y.evaluate(()=>document.getElementById("stage").innerText);return /膠膜/.test(t)&&/機密丙（雜物）/.test(t)&&!t.includes(id)},"純補貨");await p.shot("sundry-pure");
 // 清空清單: as for any other product
 await p.tab("工作清單");await p.pass(500);await Y.waitForSelector("#fc",{state:"visible"});await Y.tap("#fc");await Y.locator('dialog[open] button:text-is("清空")').tap();
 await p.until(async()=>{await p.pass(1000);const a=await at("c:311:A1");return a&&a[0][2]===""},"cleared");await p.pass(90000);
 A.deepEqual(await at("c:311:A1"),[["555001","2805",""],[id,"",""],["555002","2806",""]]);A.equal(await at("c:000:A21"),null);A.equal(await framed(),"");A.equal(await list(),"");A.equal(await note(),"");
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 補 of a pallet with only 待補 on it asks nothing; with no colour it asks",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}};
  Object.assign(o.kv,{"n:600001":{t,v:"鈣鎂鋅"},"n:600002":{t,v:"葉黃素"},"n:600003":{t,v:"魚油"},"n:600004":{t,v:"口罩"},"n:600005":{t,v:"藻油"},"c:311:C9":{t,v:[["600001","2812","60"],["600002","2808","460"]]},"c:311:C8":{t,v:[["600002","2809","5"],["600003","2809","6"]]},"c:311:C7":{t,v:[["600001","2901","5"],["600005","2809","6"]]},"m:work:600001":{t,v:"s"}});
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.waitForSelector("#list .l");
 const open=async pos=>{await R.evaluate(s=>{const c=document.querySelector(`.c[data-pos="${s}"]`);c.dispatchEvent(new MouseEvent("click",{bubbles:true}))},pos);await p.pass(400)},shut=()=>R.evaluate(()=>document.getElementById("dim").click());
 // the list as it is read: the products, with the headings of its parts between them
 const list=()=>R.$$eval("#list .l,#list .by",a=>a.map(x=>x.matches(".by")?x.textContent:x.querySelector(".nm").textContent).join()),is=(v,what)=>p.until(async()=>await list()===v,what);
 const note=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("worklist-v1")||"{}").note||""),mark=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("rack-v1")).kv["m:work:600001"].v),framed=()=>R.$$eval(".c.dn",a=>a.map(c=>c.dataset.pos).join());
 await is("待補,鈣鎂鋅","waits");A.equal(await framed(),"");
 await open("311:C9");await R.tap("#take");A.equal(await R.isVisible("#mdim"),false,"asks nothing");await is("鈣鎂鋅,葉黃素","待補 is restocked, the rest is not");A.equal(await framed(),"311:C9");A.equal(await mark(),"s","stays yellow");
 await p.until(async()=>{await p.pass(1000);return await note()==="鈣鎂鋅"},"in 工作清單");await p.shot("yellow");
 await R.tap("#take");await is("待補,鈣鎂鋅","取消 = as before");A.equal(await framed(),"");A.equal(await mark(),"s");A.equal(await R.isVisible("#mdim"),false);
 await R.tap("#take");await is("鈣鎂鋅,葉黃素","again");await R.tap("#undo2");await is("待補,鈣鎂鋅","復原 too");await shut();
 // its earliest 效期 is on another pallet: that one is still not brought down for it, but it is restocked from the one that comes
 await open("311:C7");await R.tap("#take");A.equal(await R.isVisible("#mdim"),false);await is("鈣鎂鋅,藻油","comes along");A.equal(await framed(),"311:C7");await R.tap("#take");await shut();
 await open("311:C8");await R.tap("#take");await R.waitForSelector("#mdim",{state:"visible"});A.equal(await R.textContent("#ms"),"這板沒有要補、待補的商品");await p.shot("no-colour");await R.tap('#mn button:text-is("只下這板")');A.equal(await framed(),"311:C8");
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 補貨, several OD: all seen while typing, the cursor stays where it is put",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}};
  Object.assign(o.kv,{"n:600001":{t,v:"NV葉黃素"},"n:600002":{t,v:"善存菌"},"n:600003":{t,v:"魚油"},"c:311:A1":{t,v:[["600001","2801","5"],["600002","2805","240"]]},"m:work:600001":{t,v:"u"},"m:work:600002":{t:t+1,v:"u"},"m:work:600003":{t:t+2,v:"u"},
   "p:work:001:A0":{t,v:{600001:["0001","2801","2901","2903"]}}});o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.waitForSelector("#list .l");await R.$eval("#list",e=>e.scrollIntoView());
 const line=i=>R.locator(`#list .l[data-key="${i}"]`),kept=()=>p.evaluate(()=>(JSON.parse(localStorage.getItem("rack-v1")).kv["p:work:001:A0"].v||{})[600001]);
 const F=R.locator("#vb textarea"),open=async i=>{await R.evaluate(()=>document.getElementById("vdim").click());await line(i).tap();await F.tap();await p.pass(50);await wait()},val=()=>F.inputValue(),at=()=>F.evaluate(f=>f.selectionStart),to=n=>F.evaluate((f,n)=>f.setSelectionRange(n,n),n),key=async(k,n=1)=>{while(n--)await p.keyboard.press(k)},wait=()=>new Promise(r=>setTimeout(r,60));
 const whole=f=>f.evaluate(e=>e.scrollHeight<=e.clientHeight+1&&e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth);
 const O=F;await open(600003);await p.keyboard.type("122801050110");A.equal(await O.inputValue(),"1228、0105、0110");A.ok(await whole(O));await p.shot("od-open");
 const o=await O.boundingBox();await p.touchscreen.tap(o.x+18,o.y+18);await p.pass(500);await wait();A.ok(await O.evaluate(f=>f.selectionStart)<=4);await O.evaluate(f=>f.setSelectionRange(4,4));await key("Backspace",4);await p.keyboard.type("1230");A.equal(await O.inputValue(),"1230、0105、0110");A.equal(await O.evaluate(f=>f.selectionStart),4);await key("Enter");await p.pass(100);A.equal(await val(),"12/30、1/5、1/10");
 // one more in between, and a 「、」 deleted comes back
 await F.tap();await p.pass(50);await wait();await to(4);await p.keyboard.type("0102");A.equal(await val(),"1230、0102、0105、0110");A.equal(await at(),9);A.ok(await whole(F));await to(10);await key("Backspace");A.equal(await val(),"1230、0102、0105、0110");A.equal(await at(),9);await key("Enter");await p.pass(100);
 // 現場效期: three on file, a line for each; one typed over leaves the others; ＋ = one more, 0 = gone; a wrong month is not kept
 {const L=()=>R.$$eval("#vb .qy input",e=>e.map(x=>x.value).join()),I=n=>R.locator("#vb .qy input").nth(n),foc=()=>R.evaluate(()=>document.activeElement.placeholder);
  await R.evaluate(()=>document.getElementById("vdim").click());await line(600001).tap();await p.pass(300);A.equal(await L(),"2801,,2901,,2903,");await I(0).tap();await p.keyboard.type("2802");A.equal(await foc(),"數量");A.deepEqual(await kept(),["2802","2901","2903"]);await p.keyboard.type("24");await p.shot("floor-lines");
  await R.tap("#vb .add");A.equal(await foc(),"效期");await R.tap("#vb .add");await p.keyboard.type("05");A.equal(await foc(),"數量");await p.keyboard.type("7");await key("Enter");await p.pass(100);await wait();A.equal((await kept()).length,4);A.match(await L(),/2802,24/);A.match(await L(),/05,7/);
  const n=(await L()).split(",").indexOf("2901");await I(n+1).fill("0");await I(n+1).press("Enter");await p.pass(100);await wait();A.doesNotMatch(await L(),/2901/);A.equal((await kept()).length,3);
  const m=(await L()).split(",").indexOf("2903");await I(m).fill("2913");A.ok(await R.$("#vb .qy .bad"));await I(m).press("Enter");await p.pass(100);await wait();A.match(await L(),/2903/);A.ok((await kept()).includes("2903"))}await p.shot("dates-done");
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 補貨 is 品名 only in four columns, on one line each; a tap opens item, places, 效期, 數量 and 現場效期 with the day it was typed",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}};
  [["600001","鈣鎂鋅"],["600002","葉黃素"],["600003","魚油"],["600004","口罩"],["600005","琥金薑黃膠囊"],["600006","KS UCII"],["012345","KS超級無敵維他命咀嚼錠"]].forEach(([i,v])=>{o.kv["n:"+i]={t,v}});
  Object.assign(o.kv,{"c:311:C9":{t,v:[["600001","2904","126"],["600002","2808","460"],["600001","2812","60"]]},"c:205:A10":{t,v:[["600001","2811","300"],["600002","2809","7"]]},"c:205:B18":{t,v:[["600001","3001",""]]},"c:311:C8":{t,v:[["600003","2809","6"]]},"c:311:C7":{t,v:[["600005","2901","5"],["600006","2901","5"],["012345","",""]]}});
  ["600001","600005","600006","012345","600004"].forEach((i,n)=>{o.kv["m:work:"+i]={t:t+n,v:"u"}});o.kv["m:work:600003"]={t,v:"s"};
  // from before: 「上次」, without a day; and a 效期 left over from 待動排面 is no day
  o.kv["p:work:001:A0"]={t,v:{600001:["0001","2810","2904"]}};o.kv["p:work:005:A0"]={t,v:{600005:["2801"]}};o.kv["p:work2:001:A0"]={t,v:{600001:["2801"]}};
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 let R;const start=async()=>{await p.go();await p.tab("貨架");await p.pass(3000);R=p.f("rack.html");await R.waitForSelector("#list .l");await R.$eval("#zone",e=>e.scrollIntoView())};await start();
 const L=i=>R.locator(`#list .l[data-key="${i}"]`),text=i=>L(i).textContent(),kv=k=>p.evaluate(k=>(JSON.parse(localStorage.getItem("rack-v1")).kv[k]||{}).v,k),body=async()=>(await R.locator("#vb").innerText()).split(/\s+/).filter(Boolean).join(),shut=()=>R.evaluate(()=>document.getElementById("vdim").click());
 A.equal(await R.$("#inf"),null);
 const fits=async w=>{const B=await R.$$eval("#list .l",a=>a.map(l=>{const r=l.getBoundingClientRect(),m=l.querySelector(".nm"),q=l.querySelector(".tn").getBoundingClientRect();return {k:l.dataset.key,x:Math.round(r.x),y:r.y,h:r.height,over:m.scrollWidth-m.clientWidth,tag:q.width?[q.right-r.right,r.bottom-q.bottom,q.top-m.getBoundingClientRect().bottom+(m.offsetHeight-parseFloat(getComputedStyle(m).fontSize))/2]:null,s:parseFloat(getComputedStyle(l).fontSize)}}));
  const W=await R.$eval("#list",e=>{const r=e.getBoundingClientRect();return [r.left,(r.width+3)/4]});A.ok(B.every(b=>{const c=(b.x-9-W[0])/W[1];return Math.abs(c-Math.round(c))<.05&&c<3.1}),"four columns");A.ok(B.every(b=>b.h===B[0].h&&b.over<=0),w+": one line, nothing cut "+JSON.stringify(B));A.ok(B.filter(b=>b.tag).length===2&&B.every(b=>!b.tag||Math.abs(b.tag[0])<.5&&b.tag[1]>=1&&b.tag[2]>=0),"翻 under the name, above the line "+JSON.stringify(B));return B};
 let B=await fits("phone");A.equal(B.find(b=>b.k==="600006").s,16);A.ok(B.find(b=>b.k==="600005").s<16,"smaller by itself");
 A.deepEqual(await Promise.all([600001,600005,600006,600003,600004,600002].map(text)),["鈣鎂鋅翻","琥金薑黃膠囊大翻","KS UCII","魚油","口罩","葉黃素"].map(x=>x));await p.shot("four");
 const size=p.viewportSize();await p.setViewportSize({width:360,height:size.height});await p.pass(200);await p.until(async()=>await fits("360"),"360");await p.shot("four-360");
 // the window: the pallet that comes down first, a line for each place, no keyboard by itself, no made-up day
 await L(600001).tap();await R.waitForSelector("#vdim",{state:"visible"});await p.shot("window-360");await p.setViewportSize(size);await p.pass(200);await p.shot("window");
 A.equal(await R.innerText("#vi"),"600001");A.equal(await R.innerText("#vt"),"鈣鎂鋅（翻）");A.equal(await body(),"貨架,205,A10,2811,300,311,C9,2812,60,2904,126,205,B18,3001,現場效期,＋");
 A.equal(await R.evaluate(()=>new Set([...document.querySelectorAll("#vp .pl")].map(e=>e.getBoundingClientRect().y)).size),3);A.ok(await R.$$eval("#vp .eq",a=>a.every(e=>e.offsetHeight<45&&e.scrollWidth<=e.clientWidth)),"one line each");
 const fl=()=>R.$$eval("#vb .qy input",e=>e.map(x=>x.value).join());A.equal(await fl(),"2810,,2904,");A.ok(await R.$$eval("#vb .fr>div",a=>a.every(l=>Math.abs(l.children[0].getBoundingClientRect().top-l.children[1].getBoundingClientRect().top)<1)&&a[1].offsetTop>a[0].offsetTop),"one 效期 a line, 數量 beside it");A.equal(await R.evaluate(()=>document.activeElement.tagName),"BODY");
 // typed anew: today is the day; 復原 brings both back
 const day=await p.evaluate(()=>{const d=new Date();return [d.getMonth()+1,d.getDate()]}),md=day.map(n=>String(n).padStart(2,"0")).join("");
 await R.locator("#vb .qy input").nth(2).fill("");A.deepEqual((await kv("p:work:001:A0"))[600001].slice(-2),["2810","2904"],"not yet");await p.keyboard.press("Enter");await p.until(async()=>(await kv("p:work:001:A0"))[600001].join()==="2810","kept");A.deepEqual(await kv("p:work2:001:A0"),{600001:[md]});A.equal(await R.innerText("#vt"),"鈣鎂鋅（大翻）");await p.pass(100);A.equal(await fl(),"2810,");A.match(await body(),new RegExp(`現場效期,（${day.join("/")}盤）,＋$`));
 {const [k,c]=await R.$$eval("#vb .qy .k,#vb .qy .ck",e=>e.map(x=>x.getBoundingClientRect().top));A.ok(c>k+15,"the day under the heading")}await p.shot("window-day");
 A.equal(await R.isVisible("#vdim"),true);A.equal(await R.evaluate(()=>document.activeElement.tagName),"BODY");
 await shut();A.equal(await R.isVisible("#vdim"),false);A.equal(await text(600001),"鈣鎂鋅大翻");
 await R.tap("#undo");A.deepEqual((await kv("p:work:001:A0"))[600001].slice(-2),["2810","2904"]);A.deepEqual(await kv("p:work2:001:A0"),{600001:["2801"]});
 // emptied: no 效期, no day
 await L(600005).tap();await R.waitForSelector("#vdim",{state:"visible"});await R.fill("#vb .qy input","2802");A.equal(await R.evaluate(()=>document.activeElement.placeholder),"數量","on to 數量");A.match(await body(),/盤/);await R.fill("#vb .qy input","");await p.keyboard.press("Enter");await p.pass(100);A.doesNotMatch(await body(),/盤/);A.equal(await kv("p:work2:005:A0"),null);await R.fill("#vb .qy input","2803");await shut();
 // the other parts, 雜物 without an item, and OD for what is out of stock
 for(const [i,b] of [["600002","貨架,205,A10,2809,7,311,C9,2808,460,現場效期,＋"],["600003","貨架,311,C8,2809,6,現場效期,＋"],["012345","貨架,311,C7,—,現場效期,＋"]]){await L(i).tap();await R.waitForSelector("#vdim",{state:"visible"});A.equal(await body(),b);await shut()}
 await L(600004).tap();A.equal(await R.innerText("#vt"),"口罩（缺貨）");A.equal(await body(),"OD");await R.tap("#vb textarea");await R.fill("#vb textarea","105");await p.shot("window-od");await shut();await L(600004).tap();A.equal(await R.inputValue("#vb textarea"),"1/5");await shut();
 // a long press still picks the line up, and opens nothing
 const b=await L(600002).boundingBox(),c=await p.context().newCDPSession(p),at=(t,y)=>c.send("Input.dispatchTouchEvent",{type:t,touchPoints:t==="touchEnd"?[]:[{x:b.x+30,y}]});
 await at("touchStart",b.y+15);await p.pass(500);await p.until(()=>R.isVisible("#gh"),"picked up");await at("touchEnd");await p.pass(100);A.equal(await R.isVisible("#vdim"),false);A.equal(await R.isVisible("#gh"),false);
 // the day stays: another day, the page opened anew
 await p.pass(26*HOUR);await start().catch(()=>{});if((await p.tabs()).length===7){await L(600005).tap();await R.waitForSelector("#vdim",{state:"visible"});A.match(await body(),new RegExp(`（${day.join("/")}盤）$`))}
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": the sheet of 匯出 has a second form: the whole of 工作清單 above the 下貨單; one button, kept on the device, nothing cut off or moved there",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);
 await p.evaluate(t=>{const nm=["甲葉黃素","乙益生菌","丙魚油錠","丁維他命C","戊鈣片","己薑黃","庚蔓越莓","辛口罩","壬酵素","癸人參精","子挺力","丑止痛錠"],o={v:1,kv:{}};
  nm.forEach((n,k)=>{const i=600001+k,c="c:"+(k%3?"311:":"205:")+"A"+(1+(k>>1));o.kv["n:"+i]={t,v:n};o.kv["m:work:"+i]={t:t+k,v:"u"};(o.kv[c]=o.kv[c]||{t,v:[]}).v.push([String(i),"2805","9"])});
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99));
  localStorage.setItem("worklist-v1",JSON.stringify({date:"2026-12-30",note:nm.join("\n"),pos:{},fs:{},boxes:[{id:"T1",x:640,y:20,t:"請處理",to:"D3"}],ts:t+9e4,
   rows:[{slot:"W1",item:"",name:"甲葉黃素 共4個效期含現場約1800\n同批號 不同效期 可併板 分左右放\n\n其餘批號正常販售(大翻,都寫批號)",note:true},{slot:"H5",item:"600010",name:"癸人參精"},{slot:"B2",item:"600011",name:"子挺力"},{slot:"B2",item:"600002",name:"乙益生菌"},{slot:"E3",item:"600005",name:"戊鈣片"}],
   free:[{id:"RB",ux:0,uy:0,uw:4,uh:12,rb:true},{id:"W1",ux:4,uy:0,uw:4,uh:2,name:"",label:false}]}))},g.now()-60000);
 await p.go();await p.tab("純補貨");await p.pass(2500);let Y=p.f("layout.html");const kept=()=>p.evaluate(()=>{const {ts,...L}=JSON.parse(localStorage.getItem("worklist-v1"));return JSON.stringify(L)}),is=()=>Y.$eval("#stage",e=>e.classList.contains("map"));
 A.equal(await is(),false,"the large letters first");A.equal(await Y.textContent("#pbv"),"地圖");const buttons=()=>Y.evaluate(()=>{const b=["px","pbv","pbc","pbf","pbm"].map(i=>document.getElementById(i).getBoundingClientRect()).filter(r=>r.width);return b.every((x,i)=>x.left>=0&&x.right<=innerWidth&&(!i||x.left>=b[i-1].right))});A.ok(await buttons());const was=await kept();
 await Y.tap("#pbv");await p.pass(300);A.equal(await is(),true);A.equal(await Y.textContent("#pbv"),"大字");A.ok(await buttons());A.equal(await Y.isVisible("#pbm"),false);await p.shot("sheet-map");A.deepEqual(await Y.$$eval("#stage .s:not(.lbl,.f-mvm,.f-pay,.f-opt)",a=>[...new Set(a.map(e=>getComputedStyle(e).backgroundColor))]),["rgb(255, 255, 255)"],"the paper is white");
 const look=()=>Y.evaluate(()=>{const st=document.getElementById("stage"),q=s=>[...st.querySelectorAll(s)],sz=e=>parseFloat(getComputedStyle(e).fontSize),f=q(".fx.sh")[0],bad=q(".s").filter(e=>e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1).map(e=>e.textContent);
  return {w:st.offsetWidth,h:st.offsetHeight,bad,low:Math.max(...q(".s,.rack").map(e=>e.offsetTop+e.offsetHeight)),form:f.offsetTop,right:Math.max(...q(".s,.rack,.fx").map(e=>e.offsetLeft+e.offsetWidth)),note:sz(q(".wrb .ls")[0]),ins:sz(q(".s.ins .p")[0]),names:q(".s:not(.ins):not(.wrb) .p").map(sz),rows:q(".fx.sc.nm").length,text:st.textContent,arrow:q(".arw").length}});
 const L=await look();A.deepEqual([L.w,L.h,L.bad],[1000,1435,[]]);A.ok(L.low<=L.form&&L.right<=1000,JSON.stringify(L));A.ok(L.note>=15&&L.ins>=14&&L.names.every(n=>n>=11),"large enough on paper (.2 mm each): "+JSON.stringify([L.note,L.ins,L.names]));A.equal(L.rows,14);A.equal(L.arrow,1);A.match(L.text,/癸人參精/);A.match(L.text,/藥局下貨單/);
 // a bay is neither opened nor picked up, a text box not dragged
 const cd=await p.context().newCDPSession(p),press=async(sel,has)=>{const b=await Y.locator(sel,has?{hasText:has}:{}).first().boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2,t=(type,x,y)=>cd.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x,y}]});await t("touchStart",x,y);await p.pass(700);for(let k=1;k<6;k++)await t("touchMove",x+8*k,y+8*k);await t("touchEnd");await p.pass(300)};
 await press("#stage .s",/癸人參精/);await press("#stage .tbox");await Y.locator("#stage .s",{hasText:"600010"}).tap();await p.pass(300);A.equal(await Y.$$eval("dialog[open],.ghost",a=>a.length),0);A.equal(await kept(),was,"nothing changed");
 // 補貨 and 排面指示 are, and stay in the same places of 工作清單
 await Y.tap("#stage .s.ins");await Y.waitForSelector("#insd[open]");await Y.fill("#inst","改過");await Y.tap("#insc");await Y.tap("#stage .wrb");await Y.waitForSelector("#rbd[open]");await Y.fill("#rbt",Array.from({length:32},(x,k)=>"長清單第"+(k+1)).join("\n"));await Y.tap("#rbc");await p.pass(500);
 const M=await look();A.deepEqual(M.bad,[]);A.ok(M.note>=11,"a long list: "+M.note);A.match(M.text,/改過/);await p.shot("sheet-map-long");A.deepEqual(JSON.parse(await kept()).free.map(b=>[b.id,b.uw,b.uh]),[["RB",4,12],["W1",4,2]]);
 // the size of the form alone
 await Y.tap("#pbf");A.deepEqual(await Y.$$eval("#pt .rw b",a=>a.map(b=>b.textContent)),["下貨單"]);await Y.tap("#pt [data-x]");
 // kept; 工作清單 is as it was, and the other form comes back
 await p.go();await p.tab("純補貨");await p.pass(1500);Y=p.f("layout.html");A.equal(await is(),true,"as left");await p.tab("工作清單");await p.pass(800);A.equal(await Y.$eval("#stage",e=>e.offsetWidth+" "+e.className.includes("map")),"1500 false");A.ok(await Y.$('#stage .s[data-slot="H5"]'));
 await p.tab("純補貨");await p.pass(500);await Y.tap("#pbv");await p.pass(300);A.equal(await is(),false);A.ok(await Y.$("#stage .cl"));A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 純補貨 keeps the products of one pallet together, in one bracket",async()=>{
 const g=locked(),p=await device(g,phone),nm=["NV葉黃素","KS 鈣","甘胺酸鎂","MF五合一","口罩","Schiff磷蝦油","機密菌","WN 鐵","善存菌","益節UCII","28D","大麥若葉"],id=k=>String(600001+k),at=["311:A1","311:B2","205:A10","311:B2","205:A9","311:B2","205:A9","205:A10","205:A18","311:A8","311:A7","205:B16"];
 await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(([t,nm,at])=>{const kv={},c={};nm.forEach((n,k)=>{const i=String(600001+k);kv["n:"+i]={t,v:n};kv["m:work:"+i]={t:t+k,v:"u"};(c["c:"+at[k]]=c["c:"+at[k]]||[]).push([i,"2801","9"])});for(const k in c)kv[k]={t,v:c[k]};
  const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}};Object.assign(o.kv,kv);o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},[g.now()-60000,nm,at]);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.waitForSelector("#list .l");await need(R,"600099");
 await p.tab("純補貨");const Y=p.f("layout.html");await p.until(async()=>{await p.pass(1000);return (await Y.$$("#stage .pg")).length===3},"brackets");
 const G=await Y.$$eval("#stage .pg",a=>a.map(x=>[...x.querySelectorAll(".ln")].map(l=>l.textContent)));A.deepEqual(G,[["KS 鈣","MF五合一","Schiff磷蝦油"],["甘胺酸鎂","WN 鐵"],["口罩","機密菌"]]);
 A.ok(await Y.$$eval("#stage .pg",a=>a.every(x=>new Set([...x.querySelectorAll(".ln")].map(l=>Math.round(l.getBoundingClientRect().left))).size===1)),"each in one column");
 A.equal(await Y.$$eval("#stage .wrb .ln",a=>a.length),12);A.equal(new Set(await Y.$$eval("#stage .wrb .ln",a=>a.map(l=>Math.round(l.getBoundingClientRect().left)))).size,3,"names line up in columns, four at most");
 await p.shot("pure-pallets");
 // as wide as the sheet
 A.equal(await Y.$eval("#stage .wrb",d=>d.style.width),"1000px");A.ok(await Y.$eval("#stage .wrb .ls",e=>parseFloat(e.style.fontSize))>=24);
 // 排面指示, typed with the buttons
 A.equal(await Y.textContent("#stage .iph"),"＋ 排面指示");await Y.tap("#stage .iph");await Y.waitForSelector("#insd[open]");const key=k=>Y.tap(`#insk [data-k="${k}"]`),type=t=>p.keyboard.type(t),nl=()=>p.keyboard.press("Enter");
 await key("t");await type("Code Date");await p.keyboard.press("End");await nl();await key("▲");await type("檢查 #684654 KSC");await nl();await key("n");await type("酬前那板襯裙裡的3層要檢查");await nl();await type("貨架那板有27缶");await nl();await key("0");await type("是否混到 #684655 KSC");await nl();await type("若有請挑出來、並回報，若無可直接補掉");await nl();
 await key("▲");await type("28D 和善存菌互換");await nl();await type("車上OTC收掉、藥袋暫留");await nl();await nl();await Y.tap("#insc");
 A.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem("worklist-v1")).rows.filter(r=>r.note).map(r=>r.name).join("#")),"*Code Date*\n▲ 檢查 #684654 KSC\n① 酬前那板襯裙裡的3層要檢查\n② 貨架那板有27缶\n是否混到 #684655 KSC\n若有請挑出來、並回報，若無可直接補掉\n▲ 28D 和善存菌互換\n▲ 車上OTC收掉、藥袋暫留");
 A.deepEqual(await Y.$$eval("#stage .pins .il",a=>a.map(x=>x.classList[1])),["it","ib","is","is","ix","ix","ib","ib"]);A.ok(await Y.evaluate(()=>{const a=document.querySelector("#stage .pins").getBoundingClientRect(),b=document.querySelector("#stage .wrb").getBoundingClientRect(),w=document.querySelector("#stage .wrb"),c=document.querySelector("#stage .fx.sh").getBoundingClientRect();return a.bottom<=b.top&&w.scrollHeight<=w.clientHeight+1&&b.bottom<=c.top+1}),"nothing overlaps");
 await p.shot("pure-ins");
 // the line is dragged: both parts are as wide as it says, and it is kept; a second finger or a tap changes nothing
 const drag=async(dx,end)=>{const b=await Y.locator(".pgr i").boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2,cd=await p.context().newCDPSession(p),t=(type,X)=>cd.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x:X,y}]});
  await t("touchStart",x);for(let k=1;k<=8;k++){await t("touchMove",x+dx*k/8);await p.pass(20)}if(end)await p.shot(end);await t("touchEnd");await p.pass(50)};
 const wide=()=>Y.$$eval("#stage .pins,#stage .wrb",a=>a.map(e=>parseFloat(e.style.width))),whole=await Y.$eval("#stage",e=>e.getBoundingClientRect().width),fz=()=>Y.$eval("#stage .wrb .ls",e=>parseFloat(e.style.fontSize));
 A.deepEqual(await wide(),[988,1000]);const f6=await fz();await drag(-whole*.2,"pure-drag");A.deepEqual(await wide(),[788,800]);A.equal(JSON.parse(await p.evaluate(()=>localStorage.getItem("worklist-v1"))).fs.pv,800);A.equal(await Y.$$eval("#stage .wrb .cl",a=>a.length),3,"fewer columns");
 await drag(-whole*.4);A.deepEqual(await wide(),[388,400]);A.ok(await fz()<=f6);A.ok(await Y.$eval("#stage .wrb",w=>w.scrollHeight<=w.clientHeight+1&&w.scrollWidth<=w.clientWidth+1));await p.shot("pure-narrow");await drag(-whole*.5);A.deepEqual(await wide(),[288,300]);await drag(whole);A.deepEqual(await wide(),[988,1000]);await drag(-3);A.deepEqual(await wide(),[988,1000]);A.equal(await Y.$$eval("dialog[open]",a=>a.length),0);
 await Y.tap("#pbf");await Y.tap('#pt button[data-f="pv"]');A.deepEqual(await wide(),[988,1000]);await Y.tap("#pt [data-x]");
 // 字體大小 and 標註 of this page
 const size=()=>Y.$eval("#stage .wrb .ls",e=>parseFloat(e.style.fontSize)),line=t=>Y.locator(`#stage .wrb .ln:has-text("${t}")`),kept=k=>p.evaluate(k=>JSON.parse(localStorage.getItem("worklist-v1"))[k],k),s0=await size();
 await Y.tap("#pbf");await slide(Y,"pr",s0-4);A.equal(await size(),s0-4);A.equal((await kept("fs")).pr,s0-4);await p.shot("pure-size");
 await slide(Y,"pr",60);const big=await size();A.ok(big>=s0);A.equal(+await Y.inputValue('#pt input[data-f="pr"]'),big,"back to what fits");A.equal((await kept("fs")).pr,big);A.ok(await Y.$eval("#stage .wrb",d=>d.scrollHeight<=d.clientHeight+1),"still fits");
 await Y.tap('#pt button[data-f="pr"]');A.equal(await size(),s0);await slide(Y,"ps",30);A.equal(await Y.$eval("#stage .fx.sc",e=>e.style.fontSize),"30px");await Y.tap("#pt [data-x]");
 await Y.tap("#pbm");await line("口罩").tap();await Y.tap('#pt [data-p="y"]');await line("口罩").tap();await line("28D").tap();await Y.tap('#pt [data-p="r"]');await line("WN 鐵").tap();await Y.tap('#pt [data-p="u"]');await line("善存菌").tap();await Y.locator('.pins .il:has-text("互換")').tap();await Y.tap('#pt [data-p="s"]');await line("NV葉黃素").tap();
 await Y.tap('#pt [data-p="b"]');await line("28D").tap();await line("28D").tap();A.deepEqual(await kept("mk"),{600005:"by",600011:"y",600008:"r",600009:"u",600001:"s","!▲ 28D 和善存菌互換":"u"});A.equal(await line("NV葉黃素").textContent(),"NV葉黃素★");A.equal(await Y.$$eval("dialog[open]",a=>a.length),0);await p.shot("pure-marks");await Y.tap("#pt [data-x]");
 A.equal(new Set(await Y.$$eval("#stage .wrb .ln",a=>a.map(l=>Math.round(l.getBoundingClientRect().left)))).size,3,"names still line up");
 await line("28D").tap();await Y.waitForSelector("#rbd[open]");A.doesNotMatch(await Y.inputValue("#rbt"),/★/);await Y.tap("#rbc");A.equal((await kept("mk"))[600011],"y");
await p.tab("工作清單");await p.until(()=>Y.$$eval("#stage .mk",a=>!a.length),"工作清單 drawn without the marks");await p.pass(500);await p.shot("list-pallets");A.equal(await Y.$$eval("#stage .mk",a=>a.length),0);A.equal(await Y.$$eval("#stage .pins",a=>a.length),0);A.equal(await Y.isVisible("#pb"),false);await Y.tap(".fsb");await Y.tap("#fsy");A.equal((await kept("fs")).ps,30,"the other dialog leaves them alone");A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 排面指示 on the sheet is the text box of the free area in 工作清單: the same on both, typed on either, flush left; nothing with products, no label, none of 待動排面",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);const long="維骨力 共4板\n同批號 不同效期 可併板 分左右放\n\n其餘正常販售（大翻）";
 // as the page kept it before: a text of its own (ins) beside a box drawn in 工作清單
 await p.evaluate(([t,long])=>{const L={date:"2026-12-30",note:"葉黃素\n鈣\n鎂",pos:{},fs:{},boxes:[],ts:t};
  localStorage.setItem("worklist-v1",JSON.stringify({...L,ins:"*Code Date*\n▲ 舊的指示",rows:[{slot:"W1",item:"",name:long,note:true},{slot:"W2",item:"600001",name:"鐵"},{slot:"W2",item:"",name:"鐵的備註",note:true,of:"600001"}],
   free:[{id:"RB",ux:0,uy:0,uw:4,uh:12,name:"",label:false,rb:true},{id:"W1",ux:4,uy:0,uw:4,uh:4,name:"",label:false},{id:"W2",ux:4,uy:4,uw:1,uh:3,name:"",label:false},{id:"W3",ux:5,uy:4,uw:1,uh:1,name:"201",label:true},{id:"W4",ux:6,uy:4,uw:1,uh:1,name:"",label:false}]}));
  localStorage.setItem("worklist2-v1",JSON.stringify({...L,rows:[{slot:"W1",item:"",name:"待動的字",note:true}],free:[{id:"RB",ux:0,uy:0,uw:4,uh:12,rb:true},{id:"W1",ux:4,uy:0,uw:4,uh:4,name:"",label:false}]}))},[g.now()+5000,long]);
 await p.go();await p.tab("工作清單");await p.pass(1500);let Y=p.f("layout.html");const kept=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("worklist-v1"))),txt=sel=>Y.$$eval(sel,a=>a.map(e=>[...e.querySelectorAll(".il")].map(l=>l.textContent).join("\n")));
 A.deepEqual(await txt("#stage .s.ins"),[long,"Code Date\n▲舊的指示"]);
 A.ok(await Y.$$eval("#stage .s.ins",a=>a.every(e=>{const L=[...e.querySelectorAll(".il:not(.it):not(.ib)")];return L.every(l=>getComputedStyle(l).textAlign==="left"&&Math.abs(l.getBoundingClientRect().left-L[0].getBoundingClientRect().left)<1)&&e.scrollHeight<=e.clientHeight+1})),"flush left, all of it there");
 A.equal(await Y.$eval('#stage .s[data-slot="W2"]',e=>e.classList.contains("ins")),false);await p.shot("ins-list");
 const sheet=async()=>{await p.tab("純補貨");await p.pass(800);return txt("#stage .pi")};
 A.deepEqual(await sheet(),[long,"Code Date\n▲舊的指示"]);
 const fits=()=>Y.evaluate(()=>{const q=document.querySelector("#stage .pins").getBoundingClientRect(),w=document.querySelector("#stage .wrb"),b=w.getBoundingClientRect(),f=document.querySelector("#stage .fx.sh").getBoundingClientRect(),d=document.querySelector("#stage .wdate").getBoundingClientRect();return d.bottom<=q.top+1&&q.bottom<=b.top+1&&b.bottom<=f.top+1&&w.scrollHeight<=w.clientHeight+1&&[...document.querySelectorAll("#stage .pi")].every(e=>e.getBoundingClientRect().bottom<=q.bottom+1)});
 A.ok(await fits());await p.shot("ins-sheet");
 // changed on the sheet: the same box of 工作清單, and a new one beside the others
 await Y.tap('#stage .pi[data-slot="W1"]');await Y.waitForSelector("#insd[open]");A.equal(await Y.inputValue("#inst"),long);await Y.fill("#inst","改過\n第二行");await Y.tap("#insc");
 await Y.tap("#stage .iph");A.equal(await Y.inputValue("#inst"),"");await Y.fill("#inst","在匯出寫的");await Y.tap("#insc");await p.pass(300);A.equal((await txt("#stage .pi")).length,3);A.ok(await fits());await p.shot("ins-sheet-3");
 await Y.tap("#stage .iph");await Y.tap("#insc");A.equal((await txt("#stage .pi")).length,3,"nothing typed, nothing there");
 await p.tab("工作清單");await p.pass(800);A.deepEqual((await txt("#stage .s.ins")).sort(),["Code Date\n▲舊的指示","在匯出寫的","改過\n第二行"].sort());await p.shot("ins-list-3");
 {const L=await kept();A.equal(L.ins,undefined);A.deepEqual(L.rows.filter(r=>r.slot==="W2").map(r=>r.name),["鐵","鐵的備註"]);const F=L.free;A.ok(F.every((a,i)=>F.every((b,j)=>i===j||a.ux+a.uw<=b.ux||b.ux+b.uw<=a.ux||a.uy+a.uh<=b.uy||b.uy+b.uh<=a.uy)),"none on another");A.ok(F.every(b=>b.ux+b.uw<=8&&b.uy+b.uh<=12))}
 // changed in 工作清單: the sheet too
 await Y.tap('#stage .s[data-slot="W1"]');await Y.waitForSelector("#quad[open]");await Y.tap("#ql li .nm");await Y.waitForSelector("#f_t");await Y.fill("#f_t","在清單改的");await Y.tap("#dy");await p.pass(300);await Y.tap("#qc");
 A.ok((await sheet()).includes("在清單改的"));
 // emptied on the sheet: gone on both
 await Y.tap('#stage .pi:has-text("在匯出寫的")');await Y.fill("#inst","");await Y.tap("#insc");await p.pass(300);A.equal((await txt("#stage .pi")).length,2);A.equal((await kept()).free.length,6);
 // 補貨 takes the whole free area: the first one gets half of it
 await p.tab("工作清單");await Y.tap("#fc");await Y.waitForSelector("#dlg[open]");await Y.tap("#dy");await p.pass(800);A.deepEqual((await kept()).rows,[]);A.deepEqual(await sheet(),[]);
 await p.evaluate(()=>{const L=JSON.parse(localStorage.getItem("worklist-v1"));L.free=[{id:"RB",ux:0,uy:0,uw:8,uh:12,name:"",label:false,rb:true}];L.ts+=9e5;localStorage.setItem("worklist-v1",JSON.stringify(L))});await p.go();await p.tab("工作清單");await p.pass(1500);Y=p.f("layout.html");A.deepEqual(await sheet(),[]);
 await Y.tap("#stage .iph");await Y.fill("#inst","一\n二");await Y.tap("#insc");await p.pass(300);A.deepEqual((await kept()).free.map(b=>[b.id,b.ux,b.uw,b.uh]),[["RB",0,4,12],["W1",4,4,2]]);
 A.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem("worklist2-v1")).rows[0].name),"待動的字");
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": a product stands with every pallet that comes down with it, 待補 too, also when an earlier 效期 stays up; the lines are one product, the same in 工作清單 and 純補貨",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 const N={600001:"小善存",600002:"善存女",600003:"新寶",600004:"NV鈣",600005:"銀寶男",600006:"藍魚"};let n=0;
 const put=kv=>p.evaluate(([kv,t])=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}};for(const k in kv)o.kv[k]={t,v:kv[k]};o.rev=t;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t));document.querySelector('iframe[src*="rack"]').contentWindow.dispatchEvent(new StorageEvent("storage",{key:"rack-v1-rev"}))},[kv,g.now()-60000+ ++n]);
 const kv={"c:205:A7":[["600001","2812","9"],["600002","2809","9"],["600003","2809","9"],["600004","2811","9"],["600005","2810","9"]],"c:205:A8":[["600006","2809","9"],["600004","2812","9"],["600001","2901","9"]],"c:205:B3":[["600001","2806","9"],["600005","2808","9"]]};
 for(const i in N)kv["n:"+i]=N[i];await put(kv);for(const [i,v] of [[1,"s"],[2,"s"],[3,"u"],[6,"u"]])await put({["m:work:60000"+i]:v});
 // what the button 待補 wrote for a while to hold a product back means nothing any more
 {const b=600001%6000;await put({[`p:work:${String(b%1000).padStart(3,"0")}:${"ABC"[Math.floor(b/1000)%3]}${b<3000?"0":"00"}`]:{600001:["0000"]}})}
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html"),Y=()=>p.f("layout.html");await R.waitForSelector("#list .l");
 const own=()=>p.evaluate(()=>{const k=JSON.parse(localStorage.getItem("rack-v1")).kv;return k["m:work:600001"].v}),down=()=>R.$$eval(".c.dn",a=>a.map(c=>c.dataset.pos).sort().join()),
  list=()=>R.$$eval("#list .l,#list .by",a=>a.map(l=>l.matches(".by")?"#"+l.textContent:(l.classList.contains("o")?"*":"")+l.querySelector(".nm").textContent+(t=>t&&"("+t+")")(l.querySelector(".tn").textContent.replace(/,?併/,""))).join(" ")).then(async v=>v+" | "+bare(await rackPals(R)));
 const same=async(v,w)=>{for(let k=0;k<40;k++){await p.pass(200);if(await list()===v)break}A.equal(await list(),v,w)};
 const start="新寶 善存女 *銀寶男 小善存 *NV鈣 藍魚 | 新寶,善存女,*銀寶男,小善存,*NV鈣 / 小善存,*NV鈣,藍魚";await same(start,"once, in both ［");A.equal(await down(),"205:A7,205:A8","待補 brings none down");await p.shot("two-pallets");
 // 工作清單 has one line of text for it and draws it once, inside the brackets of both pallets; so does 純補貨
 const drawn=async()=>bare(await brackets(Y())),note=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("worklist-v1")||"{}").note||"");
 await need(R,"600099");await R.locator('#list .l[data-key="600099"]').tap();await p.pass(500);await R.locator("#want .on").tap();await R.evaluate(()=>document.getElementById("vdim").click());
 await p.until(async()=>{await p.pass(500);return (await note()).includes("小善存")},"written");A.equal((await note()).split("\n").filter(l=>l.startsWith("小善存")).length,1);
 for(const t of ["工作清單","純補貨"]){await p.tab(t);await p.until(async()=>{await p.pass(500);return (await drawn()).split(" / ").length===2},t);A.equal(await drawn(),"新寶,善存女,小善存 / 小善存,藍魚",t);A.equal(await Y().$$eval("#stage .wrb .ln",a=>a.filter(l=>/^小善存/.test(l.textContent)).length),1);await p.shot("two-pallets-"+(t==="純補貨"?"pure":"list"))}
 await p.tab("貨架");await p.pass(500);await same(start,"the same order");
 // 現場效期 of one is that of the other
 await R.locator('#list .l[data-key="600001"]').last().tap();await p.pass(500);A.equal(await R.$$eval("#want .on",a=>a.map(b=>b.textContent).join()),"待補");await R.fill("#vb .qy input","2812");await R.evaluate(()=>{document.activeElement.blur();document.getElementById("vdim").click()});await same(start.replace("小善存","小善存(翻)"),"翻");
 await R.tap("#undo");await same(start,"復原");await p.pass(500);
 // two taps: grey for both pallets, and back
 const twice=async(i,k)=>{await R.locator(`#list .l[data-key="${i}"]`).nth(k).dblclick();await p.pass(500)};
 await twice(600004,0);await same("新寶 善存女 *銀寶男 NV鈣 小善存 藍魚 | 新寶,善存女,*銀寶男,NV鈣,小善存 / NV鈣,小善存,藍魚","restocked");A.equal(await down(),"205:A7,205:A8");await twice(600004,0);await same(start,"both grey");
 await twice(600001,0);await same("新寶 善存女 *銀寶男 *小善存 *NV鈣 藍魚 | 新寶,善存女,*銀寶男,*小善存,*NV鈣 / *小善存,*NV鈣,藍魚","taken off both");await R.tap("#undo");await same(start,"復原 brings it back");A.equal(await own(),"s");await p.pass(500);
 // the button 補貨 restocks it from the pallets that come down already, 待補 changes that back: no other pallet either way
 const press=async t=>{await R.tap(`#want button:text-is("${t}")`);await p.pass(500)};await R.locator('#list .l[data-key="600001"]').first().tap();await p.pass(3000);
 await press("補貨");A.equal(await own(),"n");A.equal(await down(),"205:A7,205:A8");await press("待補");A.equal(await own(),"s");A.equal(bare(await rackPals(R)).split("小善存").length,3,"still with both");A.equal(await down(),"205:A7,205:A8");
 // held and dragged to 不補: grey, still inside both ［; both pallets still come down; 復原
 await R.evaluate(()=>document.getElementById("vdim").click());await p.pass(500);await same(start,"as before");
 {const cd=await p.context().newCDPSession(p),t=(type,x,y)=>cd.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x,y}]}),l=await R.locator('#list .l[data-key="600001"] .nm').boundingBox(),x=l.x+15,y=l.y+8;
  await t("touchStart",x,y);await p.pass(500);await p.shot("once-held");const b=await R.locator('#ob [data-k="out"]').boundingBox(),u=b.x+b.width/2,v=b.y+b.height/2;await t("touchMove",x,y-70);await t("touchMove",u,v-20);await t("touchMove",u,v);await t("touchEnd");await p.pass(500)}
 await same("新寶 善存女 *銀寶男 *小善存 *NV鈣 藍魚 | 新寶,善存女,*銀寶男,*小善存,*NV鈣 / *小善存,*NV鈣,藍魚","dragged to 不補");A.equal(await down(),"205:A7,205:A8");await R.tap("#undo");await same(start,"復原");
 // two full pallets with one in common are more than a column holds: the ［ go on in the next one, everything once
 await put({"c:205:A7":kv["c:205:A7"].concat([1,2,3].map(k=>["60001"+k,"2809","1"])),"c:205:A8":kv["c:205:A8"].concat([4,5,6,7].map(k=>["60001"+k,"2809","1"]))});for(let k=0;k<20&&(await R.$$("#list .l")).length!==13;k++)await p.pass(200);
 const K=await R.$$eval("#list .l",a=>a.map(l=>l.dataset.key));A.equal(K.length,13);A.equal(new Set(K).size,13);await p.shot("once-long");
 A.ok(await R.$$eval("#list .l",a=>{const x=l=>Math.round(l.getBoundingClientRect().left),y=l=>l.getBoundingClientRect().top;return a.every(l=>["p","g"].every(k=>{if(!l.classList.contains(k+"b"))return true;const up=a.find(m=>x(m)===x(l)&&Math.abs(m.getBoundingClientRect().bottom-y(l))<1);return l.classList.contains(k+"a")||up&&up.classList.contains(k+"b")&&!up.classList.contains(k+"z")}))}),"no ［ is open at its top, no gaps");
 await R.evaluate(()=>document.getElementById("vdim").click());A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 補貨 and 待補 one right after the other: the list has what is pressed last; pressed anew, a line deleted there by hand comes back",async()=>{
 const g=server();g.env.shift=Date.parse("2026-12-29T09:00:00+08:00")-Date.now();   // what brings lost lines back ran until noon of that day only
 const r=g.post({action:"lock",op:"join",code:code(g),pw:PW,dev:"f".repeat(32)});A.ok(r.ok);g.tok=r.token;const p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}};
  Object.assign(o.kv,{"n:600001":{t,v:"小善存"},"n:600002":{t,v:"新寶"},"c:205:A7":{t,v:[["600001","2806","48"],["600002","2809","9"]]},"c:205:B3":{t,v:[["600001","2806","96"],["600003","2809","9"]]},"p:work:205:A7":{t,v:["00000"]},"p:work:205:B3":{t,v:["00000"]}});
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.waitForSelector("#list .l");await need(R,"600002",true);
 const note=()=>p.evaluate(()=>(JSON.parse(localStorage.getItem("worklist-v1")||"{}").note||"").replace(/（併）/g,"")),has=async(v,w)=>{await p.until(async()=>{await p.pass(700);return await note()===v},w);for(let k=0;k<6;k++)await p.pass(700);A.equal(await note(),v,w)};
 await has("新寶","written");await R.locator('#list .l[data-key="600001"]').first().tap();await p.pass(3000);
 const press=(...L)=>R.evaluate(L=>{for(const t of L)[...document.querySelectorAll("#want button")].find(b=>b.textContent===t).click()},L);
 await press("補貨");await has("新寶\n小善存","restocked");await press("補貨","補貨");await has("新寶\n小善存","off and on again");await press("補貨");await has("新寶","off");await press("補貨","補貨","補貨");await has("新寶\n小善存","on, off, on");
 // deleted by hand in 純補貨: it stays away whatever else changes, until it is asked for again
 await R.evaluate(()=>document.getElementById("vdim").click());await p.tab("純補貨");const Y=p.f("layout.html");await Y.tap("#stage .wrb .ln");await Y.waitForSelector("#rbd[open]");await Y.fill("#rbt","新寶");await Y.tap("#rbc");await p.pass(500);A.equal(await note(),"新寶");
 await p.tab("貨架");await need(R,"600003");await has("新寶\n600003","stays away");await need(R,"600001",true);await has("新寶\n600003\n小善存","typed anew");const Bs=bare(await brackets(Y));A.ok(["新寶,小善存 / 600003,小善存","新寶,小善存 / 小善存,600003"].includes(Bs),Bs);
 // and also when the page is loaded anew
 for(const v of [6,8]){await p.evaluate(v=>{localStorage.setItem("rack-lines-v",v);const o=JSON.parse(localStorage.getItem("worklist-v1"));o.note=o.note.replace(/\n小善存（併）/,"");localStorage.setItem("worklist-v1",JSON.stringify(o))},v);await p.go();await p.tab("貨架");await has("新寶\n600003","loaded anew "+v)}
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 併 behind what two pallets that come down hold, 翻,併 with both; taken off and put on again in its window, 復原 too; the same in 工作清單 and 純補貨, once behind a line typed by hand",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}},N={600001:"小善存",600002:"新寶",600003:"挺立鈣",600004:"銀寶男",600005:"虎標頸肩舒"};for(const i in N)o.kv["n:"+i]={t,v:N[i]};
  Object.assign(o.kv,{"c:205:A7":{t,v:[["600001","2806","48"],["600002","2809","9"],["600004","2809","9"],["600005","2809","9"]]},"c:205:B3":{t,v:[["600001","2806","96"],["600003","2809","9"],["600004","2809","9"],["600005","2809","9"]]},"c:205:C1":{t,v:[["600002","2901","1"]]},"m:work:600002":{t,v:"u"},"m:work:600003":{t:t+1,v:"u"}});
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html"),Y=()=>p.f("layout.html");await R.waitForSelector("#list .l");
 const tags=()=>R.$$eval("#list .l",a=>a.map(l=>l.querySelector(".nm").textContent+":"+l.querySelector(".tn").textContent).join(" ")),same=async(v,w)=>{for(let k=0;k<30&&await tags()!==v;k++)await p.pass(200);A.equal(await tags(),v,w)},note=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("worklist-v1")||"{}").note||""),
  has=async(v,w)=>{for(let k=0;k<20&&await note()!==v;k++)await p.pass(700);A.equal(await note(),v,w)},title=()=>R.innerText("#vt"),chip=()=>R.$eval("#join",e=>e.textContent),shut=async()=>{await R.evaluate(()=>document.getElementById("vdim").click());await p.pass(500)},open=async i=>{await R.locator(`#list .l[data-key="${i}"]`).first().tap();await p.pass(3000)};
 await need(R,"600001",true);
 await same("新寶: 小善存:併 銀寶男:併 虎標頸肩舒:併 挺立鈣:","a pallet that stays up does not count, grey ones have it too");await has("新寶\n挺立鈣\n小善存（併）","in the text");await p.shot("join-list");
 A.ok(await R.$$eval("#list .l",L=>L.every(l=>{const n=l.querySelector(".nm").getBoundingClientRect(),t=l.querySelector(".tn").getBoundingClientRect(),r=l.getBoundingClientRect();return n.height<26&&(!t.width||t.top>=n.bottom-4&&t.bottom<=r.bottom&&t.right<=r.right+1)})),"the names keep their line");
 await open(600001);A.equal(await chip(),"併✕");await R.fill("#vb .qy input","2805");await R.evaluate(()=>document.activeElement.blur());A.match(await title(),/^小善存（大翻）/);await p.shot("join-window");await shut();
 await same("新寶: 小善存:大翻,併 銀寶男:併 虎標頸肩舒:併 挺立鈣:","both");await has("新寶\n挺立鈣\n小善存（大翻,併）","both in the text");
 for(const t of ["工作清單","純補貨"]){await p.tab(t);await p.pass(1500);A.deepEqual((await brackets(Y())).map(a=>a.join("|")),["新寶|小善存（大翻,併）","小善存（大翻,併）|挺立鈣"],t);await p.shot("join-"+(t==="純補貨"?"pure":"work"))}
 // off: only 併 goes. A 現場效期 typed later does not bring it back
 await p.tab("貨架");await open(600001);const down=await R.$$eval(".c.dn",a=>a.map(c=>c.dataset.pos).join());await R.tap("#join");await p.pass(300);A.equal(await chip(),"＋併");await p.shot("join-off");A.equal(await R.$$eval("#want .on",a=>a.map(b=>b.textContent).join()),"補貨");
 await R.fill("#vb .qy input","2805");await R.tap("#vb .add");await p.keyboard.type("2806");await R.evaluate(()=>document.activeElement.blur());await shut();const off="新寶: 小善存:翻 銀寶男:併 虎標頸肩舒:併 挺立鈣:";await same(off,"off");await has("新寶\n挺立鈣\n小善存（翻）","off in the text");A.equal(await R.$$eval(".c.dn",a=>a.map(c=>c.dataset.pos).join()),down);
 await open(600001);await R.tap("#join");await p.pass(400);A.equal(await chip(),"併✕","on again");await R.tap("#join");await p.pass(400);await shut();await R.tap("#undo");await same(off.replaceAll("小善存:翻","小善存:翻,併"),"復原");await has("新寶\n挺立鈣\n小善存（翻,併）","復原 in the text");
 await open(600004);A.equal(await chip(),"併✕");await R.tap("#join");await p.pass(400);await shut();await same(off.replaceAll("小善存:翻","小善存:翻,併").replaceAll("銀寶男:併","銀寶男:"),"grey");await open(600002);A.equal(await R.$("#join"),null);await shut();
 // the user had typed it behind the name already: it does not stand there twice, other words stay
 await p.tab("純補貨");await Y().tap("#stage .wrb .ln");await Y().waitForSelector("#rbd[open]");await Y().fill("#rbt","新寶\n挺立鈣 (1)\n小善存 (翻,併) 2箱");await Y().tap("#rbc");await p.pass(500);await p.tab("貨架");await open(600001);await R.tap("#join");await p.pass(400);await shut();await has("新寶\n挺立鈣 (1)\n小善存（翻） 2箱","typed by hand, 併 taken off");await open(600001);await R.tap("#join");await p.pass(400);await shut();await has("新寶\n挺立鈣 (1)\n小善存（翻,併） 2箱","and on again");
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": what lies in 收發 has the ［ of its pallet too, in 貨架, 工作清單 and 純補貨; a product on two pallets there stands with both",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}},N={600001:"口罩",600002:"鐵",600003:"磷蝦油",600004:"菌",600005:"葉黃素",600006:"鎂"};for(const i in N)o.kv["n:"+i]={t,v:N[i]};
  Object.assign(o.kv,{"c:000:A11":{t,v:[["600001","",""],["600002","",""],["600003","",""]]},"c:000:A21":{t,v:[["600004","",""]]},"c:000:A31":{t,v:[["600002","",""],["600006","",""]]},"c:205:A7":{t,v:[["600005","2809","9"],["600001","2809","9"]]},"p:work:000:A11":{t,v:1},"p:work:000:A21":{t,v:1},"p:work:000:A31":{t,v:1},"m:work:600005":{t:t+1,v:"u"}});
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html"),Y=()=>p.f("layout.html");await R.waitForSelector("#list .l");
 const rack=async()=>(await R.$$eval("#list .l",a=>a.map(l=>l.querySelector(".nm").textContent).join(" ")))+" | "+bare(await rackPals(R)),
  list=async()=>(await Y().$$eval("#stage .wrb .ln",a=>a.map(l=>l.textContent.replace(/（.*）/,"")).join(" ")))+" | "+bare(await brackets(Y()));
 const all=async(v,once,pure,w)=>{for(let k=0;k<30&&await rack()!==v;k++)await p.pass(300);A.equal(await rack(),v,w);for(const t of ["工作清單","純補貨"]){const v1=t==="純補貨"?pure:once;await p.tab(t);await p.pass(1500);for(let k=0;k<10&&await list()!==v1;k++)await p.pass(700);A.equal(await list(),v1,w+" "+t);
   A.ok(await Y().$$eval("#stage .grp",a=>a.every(e=>{const r=e.getBoundingClientRect(),s=e.closest(".wrb").getBoundingClientRect();return [...e.querySelectorAll(".pb")].every(b=>b.getBoundingClientRect().left>=s.left)&&r.right<=s.right+1})),"inside the sheet");await p.shot("recv-"+(t==="純補貨"?"pure":"work")+w)}
  await p.tab("貨架");await p.pass(800);await p.shot("recv-rack"+w)};
 // one alone on its pallet has none; the red one on a rack stands there as well
 await need(R,"600005",true);await all("葉黃素 口罩 磷蝦油 鐵 鎂 菌 | 葉黃素,口罩 / 口罩,磷蝦油,鐵 / 鐵,鎂","口罩 磷蝦油 鐵 鎂 菌 葉黃素 口罩 | 口罩,磷蝦油,鐵 / 鐵,鎂 / 葉黃素,口罩","葉黃素 口罩 磷蝦油 鐵 鎂 菌 | 葉黃素,口罩 / 口罩,磷蝦油,鐵 / 鐵,鎂","1");
 A.equal(await Y().$$eval("#stage .grp .ln",a=>a.length),5,"新到貨");A.equal(await Y().$eval("#stage .grp .gn",e=>e.textContent),"新到貨","not 可能翻");A.equal(await Y().$eval("#stage .grp .gb",e=>getComputedStyle(e).display!=="none"),true);A.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem("worklist-v1")).note.split("\n").map(l=>l.replace(/（.*）/,"")).sort().join()),["口罩","鐵","磷蝦油","菌","鎂","葉黃素"].sort().join(),"one line each in the text");
 // two taps: grey, still in the ［ of its pallet; two more: as before
 const n0=await rack(),l3='#list .l[data-key="600003"]';await R.locator(l3).dblclick();await p.pass(800);A.equal(await R.$eval(l3,e=>e.dataset.s),"o");A.equal(await R.$$eval("#list .l",a=>a.length),6);await R.locator(l3).dblclick();await p.pass(800);A.equal(await R.$eval(l3,e=>e.dataset.s),"a");const set=t=>t.split(/ [|/] | |,/).sort().join();await p.until(async()=>{await p.pass(500);return set(await rack())===set(n0)},"as before");
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 工作清單 writes a product once: alone on three pallets, alone and with others, in two brackets, on 收發 and a rack; told apart by item, not by name",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}},N={600001:"蘋果",600002:"香蕉",600003:"芒果",600004:"葡萄",600005:"西瓜",600006:"鳳梨",600007:"木瓜",600008:"蘋果"},R=(...a)=>({t,v:a.map(i=>[String(600000+i),"2809","9"])});
  for(const i in N)o.kv["n:"+i]={t,v:N[i]};
  // 1: alone twice and with 2; 3: alone three times; 4 with 5, 5 with 6; 7: 收發 and alone on a rack; 8 has the name of 1
  Object.assign(o.kv,{"c:205:A7":R(1),"c:205:A8":R(1),"c:205:A9":R(2,1),"c:205:B1":R(3),"c:205:B2":R(3),"c:205:B3":R(3),"c:205:B4":R(4,5),"c:205:B5":R(5,6),"c:000:A11":{t,v:[["600007","",""]]},"c:205:B6":R(7),"c:205:B7":R(8)});
  for(const k of ["205:A7","205:A8","205:A9","205:B1","205:B2","205:B3","205:B4","205:B5","000:A11","205:B6","205:B7"])o.kv["p:work:"+k]={t,v:1};
  for(let i=1;i<9;i++)o.kv["m:work:60000"+i]={t:t+i,v:"u"};
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html"),Y=p.f("layout.html");await R.waitForSelector("#list .l");A.deepEqual(await R.$$eval("#list .l",a=>a.map(l=>l.dataset.key.slice(-1)).sort().join("")),"12345678","貨架 too");A.equal(bare(await rackPals(R)),"蘋果,香蕉 / 葡萄,西瓜 / 西瓜,鳳梨");A.equal(new Set(await R.$$eval("#list .l",a=>a.map(l=>Math.round(l.getBoundingClientRect().height)))).size,1,"lines of one height");await R.$eval("#zone",e=>e.scrollIntoView());await p.shot("once-rack");
 A.ok(await R.evaluate(()=>{const L=[...document.querySelectorAll("#list .l")].map(l=>l.getBoundingClientRect()),F=[...document.querySelectorAll("#list .gb")].map(l=>l.getBoundingClientRect());return F.length===2&&F.every(f=>f.left>=13&&L.every(r=>Math.abs(r.top-f.top)>2||r.left>=f.left||r.right<=f.left-13))}),"the outer ［ touches no other column");
 await need(R,"600099");await p.tab("工作清單");await p.pass(1500);
 const list=()=>Y.$$eval("#stage .wrb .ln",a=>a.map(l=>l.textContent.replace(/（.*）/,"")).join(" "));let v="";for(let k=0;k<20&&(v=await list()).split(" ").length!==10;k++)await p.pass(700);await p.shot("once");
 A.equal(v,"木瓜 蘋果 600001 香蕉 芒果 葡萄 西瓜 鳳梨 蘋果 600008","each once");
 A.equal(bare(await brackets(Y)),"蘋果 600001,香蕉 / 葡萄,西瓜 / 西瓜,鳳梨");A.equal(await Y.$$eval("#stage .grp .ln",a=>a.map(l=>l.textContent.replace(/（.*）/,"")).join()),"木瓜","still 新到貨");A.deepEqual(await Y.$eval("#stage .grp",e=>[getComputedStyle(e.querySelector(".gb")).display,e.querySelector(".gn").textContent]),["none","新到貨"],"one alone has no bracket");await p.shot("fresh-one");
 A.ok(await Y.$$eval("#stage .wrb .pb",a=>a.every(b=>b.getBoundingClientRect().left>=b.closest(".wrb").getBoundingClientRect().left)),"inside the sheet");
 A.ok(await Y.$$eval("#stage .wrb .ov .pb",a=>a.length===4&&a.every(b=>{const r=b.getBoundingClientRect(),l=b.parentNode.getBoundingClientRect();return r.height>4&&r.top>=l.top-1&&r.bottom<=l.bottom+2})),"each piece beside its line");
 A.match(await Y.$eval("#stage .wrb",e=>e.textContent),/西瓜（併）/);
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 補貨 in 貨架 has the order of 工作清單 and 純補貨: 收發 first, one pallet together, and follows what is changed there",async()=>{
 const g=locked(),p=await device(g,phone),nm=["葉黃素","鈣","鎂","五合一","口罩","磷蝦油","菌","鐵"],at=["311:A1","311:B2","205:A10","311:B2","000:A1","311:B2","205:A10","000:A2"];
 await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);let n=0;
 const put=kv=>p.evaluate(([kv,t])=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}};for(const k in kv)o.kv[k]={t,v:kv[k]};o.rev=t;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t));document.querySelector('iframe[src*="rack"]').contentWindow.dispatchEvent(new StorageEvent("storage",{key:"rack-v1-rev"}))},[kv,g.now()-60000+ ++n]);
 const kv={};nm.forEach((v,k)=>{const i=String(600001+k);kv["n:"+i]=v;(kv["c:"+at[k]]=kv["c:"+at[k]]||[]).push([i,at[k][0]==="0"?"":"2801","9"])});kv["p:work:000:A1"]=kv["p:work:000:A2"]=1;await put(kv);
 for(const [k,v] of [[0,"u"],[1,"u"],[2,"u"],[3,"s"],[5,"u"],[6,"s"]])await put({["m:work:"+(600001+k)]:v});
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.waitForSelector("#list .l");
 const seen=()=>R.$$eval('#list .l[data-s="a"]:not(.no)',a=>a.map(x=>x.querySelector(".nm").textContent)),Y=()=>p.f("layout.html"),list=()=>Y().$$eval("#stage .wrb .ln",a=>a.map(x=>x.textContent.replace(/（(大?翻|新到貨)）/,"")).filter(Boolean));
 const first=["口罩","鐵","葉黃素","鈣","磷蝦油","五合一","鎂","菌"];await p.until(async()=>(await seen()).join()===first.join(),"收發 first, pallets together");
 // one more line, so this device writes the list
 await need(R,"600001");await need(R,"600099");
 const same=async what=>{await p.tab("工作清單");await p.until(async()=>{await p.pass(500);return (await list()).length===8},"list");const a=await list();await p.tab("純補貨");await p.pass(500);A.deepEqual(await list(),a);
  await p.tab("貨架");await p.until(async()=>{await p.pass(500);return (await seen()).join()===a.join()},what+": "+a+" / "+await seen());return a};
 await same("as listed");await p.shot("rack-as-listed");
 // down one column, then the next; ［ round the products of one pallet, which stay in one column, not round 新到貨
 const cols=s=>R.$$eval(`#list .l:is([data-s="${s}"]${s==="a"?',[data-s="o"]':""}):not(.no)`,a=>{const X=[];for(const l of a){const x=Math.round(l.getBoundingClientRect().left);let c=X.find(c=>c.x===x);if(!c)X.push(c={x,y:-1,t:""});const y=l.getBoundingClientRect().top;if(y<=c.y)c.t+="!";c.y=y;c.t+=(l.classList.contains("pa")?"[":"")+l.querySelector(".nm").textContent+(l.classList.contains("pz")?"]":" ")}return X.map(c=>c.t)});
 A.deepEqual(await cols("a"),["口罩 鐵 葉黃素 ","[鈣 磷蝦油 五合一]","[鎂 菌]"]);
 await put({"c:311:A1":[["600001","2801","9"],["700001","2801","1"],["700002","2801","1"]],"c:311:C1":[["700003","2801","1"],["700004","2801","1"]],"c:311:C2":Array.from({length:8},(x,k)=>[String(700011+k),"2801","1"]),"m:work:700003":"s","m:work:700004":"s","n:700003":"待一","n:700004":"待二"});
 await p.until(async()=>(await cols("w")).join()==="[待一 待二]","待補");A.deepEqual(await cols("a"),["口罩 鐵 ","[葉黃素 700001 700002]","[鈣 磷蝦油 五合一]","[鎂 菌]"]);
 await put({"p:work:311:C2":1});await p.until(async()=>(await cols("a")).join().includes("700018"),"a long pallet");const long=(await cols("a")).join();A.equal((long.match(/70001\d/g)||[]).length,8);A.equal((long.match(/\[/g)||[]).length,6,long);A.ok(!long.includes("!"));await p.shot("rack-brackets");
 await put({"p:work:311:C2":null,"c:311:C2":null,"m:work:700003":null,"m:work:700004":null});await p.until(async()=>(await seen()).length===8,"as before");
 // out of the bracket 新到貨 in the list, and an order of its own typed there
 await p.tab("工作清單");await p.pass(500);const el=Y().locator('#stage .grp .ln:has-text("口罩")'),b=await el.boundingBox(),w=await Y().locator("#stage .wrb").boundingBox(),cd=await p.context().newCDPSession(p),t=(type,x,y)=>cd.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x,y}]});
 await t("touchStart",b.x+b.width/2,b.y+b.height/2);await p.pass(600);await t("touchMove",w.x+w.width/2,w.y+w.height+40);await t("touchMove",w.x+w.width/2,w.y+w.height+60);await t("touchEnd");
 await p.until(async()=>!(await Y().$$eval("#stage .grp .ln",a=>a.map(x=>x.textContent))).includes("口罩"),"out of the bracket");const c=await same("dragged out");A.equal(c[0],"鐵");A.ok(c.indexOf("口罩")>0);
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 補貨 of 純補貨 is 34 unless changed, also where another size or width was set for the sheet as it was before; smaller only when it does not fit",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("純補貨");await p.until(()=>p.f("layout.html"),"layout");await p.pass(2000);
 const put=(note,fs)=>p.evaluate(([note,fs,t])=>{const o={...JSON.parse(localStorage.getItem("worklist-v1")||"{}"),rows:[],note,fs,ts:t};localStorage.setItem("worklist-v1",JSON.stringify(o))},[note,fs,g.now()]);
 const Y=()=>p.f("layout.html"),px=()=>Y().$eval("#stage .wrb .ls",e=>parseFloat(e.style.fontSize)),fits=()=>Y().$eval("#stage .wrb",d=>d.scrollHeight<=d.clientHeight+1&&d.scrollWidth<=d.clientWidth+1),lines=n=>Array.from({length:n},(x,i)=>"商品"+i).join("\n");
 const show=async n=>{await p.go();await p.tab("純補貨");await p.until(async()=>(await Y().$$("#stage .wrb .ln")).length===n,"lines "+n)};
 await put(lines(1),{pb:28,pz:20,pw:480,ps:26});await show(1);A.equal(await px(),34);A.equal(await Y().$eval("#stage .wrb",d=>d.style.width),"1000px");A.equal(await Y().$eval("#stage .fx.sc",e=>e.style.fontSize),"26px");
 await Y().tap("#pbf");const row=()=>Y().$eval("#pt .rw .n",e=>e.textContent);A.equal(await row(),"34");A.ok(await Y().$('#pt [data-f="pr"].on'));await p.shot("pure-26");
 await slide(Y(),"pr",28);A.equal(await px(),28);await p.pass(3000);await show(1);A.equal(await px(),28,"a size chosen from now on is kept");
 await Y().tap("#pbf");await Y().tap('#pt button[data-f="pr"]');A.equal(await px(),34);A.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem("worklist-v1")).fs),{pz:20,pw:480,ps:26});await p.pass(3000);
 await put(lines(12),{});await show(12);A.equal(await px(),34);A.ok(await fits());
 await put(lines(100),{});await show(100);const f=await px();A.ok(f<34&&f>=9,"smaller: "+f);A.ok(await fits());await p.shot("pure-100");A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 補貨 of 純補貨 on paper: four columns at most, a name too long for its column is smaller by itself; nothing is cut off or under the handle",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 const N="益節UCII,琥金薑黃一二三,善存菌一二三,口罩,維骨力,樂慕爾久,愛克痰,仁山,甘堅,視舒坦,落建液,尼古清,若元錠,蔓越膠囊,甘胺鋅,KS UCII (Fence),銀暢,酒精棉,中將湯,KS成人一二三四,KS年長一二三四,AD,保能痔,NM 葉黃素,正官庄禮袋,鈣粉".split(","),at="A1 A1 A2 A3 A4 A4 A5 A5 A6 A6 A7 A7 A7 A8 A8 A9 A9 A9 B1 B2 B2 B3 B3 B4 B4 B5".split(" ");
 await p.evaluate(([t,N,at])=>{const kv={},c={};N.forEach((n,k)=>{const i=String(600001+k),q="c:311:"+at[k];kv["n:"+i]={t,v:n};kv["m:work:"+i]={t:t+k,v:"u"};(c[q]=c[q]||[]).push([i,"2801","9"])});for(const k in c)kv[k]={t,v:c[k]};
  const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}};Object.assign(o.kv,kv);o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},[g.now()-60000,N,at]);
 await p.go();await p.tab("貨架");await p.pass(3000);await p.f("rack.html").waitForSelector("#list .l");await need(p.f("rack.html"),"600099");
 await p.tab("純補貨");await p.until(async()=>{await p.pass(1000);return (await p.f("layout.html").$$("#stage .pg")).length>=9},"pallets");
 const put=pw=>p.evaluate(([pw,t])=>{const o={...JSON.parse(localStorage.getItem("worklist-v1")||"{}"),ins:"*標題*",fs:{pr:28,ps:26,pv:pw},ts:t};localStorage.setItem("worklist-v1",JSON.stringify(o))},[pw,g.now()]);
 for(const pw of [300,350,400,460,600,800,930,940,1000]){await put(pw);await p.go();await p.tab("純補貨");const Y=p.f("layout.html");await p.until(async()=>{await p.pass(500);return (await Y.$$("#stage .wrb .ln")).length===26&&(await Y.$$("#stage .pg")).length>=9&&(await Y.$eval("#stage .wrb",d=>d.style.width))===pw+"px"},"lines "+pw);
  // Safari on the iPhone must not set the size by itself; that can't be seen in Chromium, so the rule is looked up
  A.equal(await Y.evaluate(()=>getComputedStyle(document.documentElement).webkitTextSizeAdjust),"100%");
  const m=await Y.evaluate(()=>{const S=document.querySelector("#stage"),k=S.getBoundingClientRect().width/S.offsetWidth,w=document.querySelector("#stage .wrb"),b=w.getBoundingClientRect(),h=document.querySelector(".pgr i").getBoundingClientRect(),L=[...w.querySelectorAll(".ln")].map(l=>{return {r:l.firstElementChild.getBoundingClientRect(),q:l.getBoundingClientRect(),f:parseFloat(getComputedStyle(l).fontSize)}});
   return {f:L.map(l=>l.f),cols:w.querySelectorAll(".cl").length,cut:L.filter(l=>l.r.right>l.q.right+1||l.r.right>b.right+1||l.r.bottom>b.bottom+1).length,under:L.filter(l=>l.r.right>h.left&&l.r.left<h.right&&l.r.bottom>h.top&&l.r.top<h.bottom).length,out:h.right>S.getBoundingClientRect().right+1}});
  await Y.tap("#pbf");const says=await Y.evaluate(()=>+[...document.querySelectorAll("#pt .rw")].find(r=>r.textContent.startsWith("補貨")).querySelector(".n").textContent);await Y.tap("#pt [data-x]");
  A.ok(m.f.every(f=>f===says),`${pw}: ${says} / ${m.f}`);A.ok(m.cols<=4,"columns "+m.cols);
  A.equal(m.cut,0,pw+" cut");A.equal(m.under,0,pw+" under the handle");A.equal(m.out,false,pw+" handle off the sheet");if(pw>=800)A.equal(says,28);if([350,460,1000].includes(pw))await p.shot("pure-w"+pw)}
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": the text of one bay of 工作清單 has a size of its own: Aa in its window, a slider, 自動, 復原; it moves with the text and goes with it",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);
 const n=(slot,name,of)=>({slot,item:"",name,note:true,...(of?{of}:{})}),L0={date:"2026-12-29",rows:[n("W1","甲乙丙 共4板\n「打包下架」\n回報 效期 數量"),{slot:"F16",item:"600002",name:"乙乙乙"},n("F16","翻","600002"),{slot:"F17",item:"600003",name:"丙丙丙"},n("F17","翻","600003"),{slot:"E9",item:"600009",name:"壬"},{slot:"E9",item:"600008",name:"很長很長的一個品名在這裡"}],note:"維骨力",pos:{E9:"排位 2/3 |600009||600008|"},fs:{p:14},boxes:[],
  free:[{id:"RB",ux:0,uy:0,uw:4,uh:12,name:"",label:false,rb:true},{id:"W1",ux:4,uy:0,uw:4,uh:5,name:"",label:false},{id:"W2",ux:4,uy:6,uw:2,uh:2,name:"Fence",label:true}],ts:g.now()-1000};
 await p.evaluate(l=>{for(const k of ["worklist-v1","worklist2-v1"])localStorage.setItem(k,JSON.stringify(l))},L0);await p.go();await p.tab("工作清單");const Y=p.f("layout.html");await Y.waitForSelector('.s[data-slot="F16"]');await p.pass(2500);
 const calm=async()=>{for(let a="",b;;a=b){b=JSON.stringify(await (await Y.$("#stage")).boundingBox());if(a===b)return;await new Promise(r=>setTimeout(r,80))}};
 const bay=s=>`.s[data-slot="${s}"]`,hit=async s=>{await calm();const b=await (await Y.$(bay(s))).boundingBox();await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);await p.pass(700);await calm()};
 const px=(s,q=".p")=>Y.$$eval(bay(s)+" "+q,a=>a.map(e=>Math.round(parseFloat(getComputedStyle(e).fontSize)*10)/10)),at=async(k="worklist-v1")=>(await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),k)).fs.at;
 const set=async v=>{await Y.$eval("#pt input",(e,v)=>{e.value=v;e.dispatchEvent(new Event("input",{bubbles:true}));e.dispatchEvent(new Event("change",{bubbles:true}))},v);await p.pass(500)},shown=()=>Y.textContent("#pt .n");
 const near=s=>Y.evaluate(s=>{const v=document.getElementById("vp"),b=document.querySelector(`.s[data-slot="${s}"]`).getBoundingClientRect(),t=document.getElementById("pt").getBoundingClientRect();return b.left>=0&&b.right<=v.clientWidth&&b.top>=0&&b.bottom<=t.top},s);
 await Y.evaluate(()=>{const b=document.querySelector('.gname[data-rack="F"]').getBoundingClientRect(),v=document.getElementById("vp"),e=(t,x)=>v.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerId:9,isPrimary:true,pointerType:"touch",clientX:x,clientY:300}));e("pointerdown",300);e("pointermove",300-b.left+20);e("pointerup",300-b.left+20)});await calm();
 const cam=()=>Y.$eval("#stage",e=>e.style.transform),c0=await cam();A.deepEqual(await px("F16"),await px("F17"));const other=await px("F17"),w1=await px("W1");
 await hit("F16");await p.shot("size-window");await Y.tap("#qz");await p.pass(700);await calm();A.equal(await Y.isVisible("#quad"),false);A.equal(await near("F16"),true);A.equal(await Y.isVisible("#fc"),false);
 A.equal(await shown(),"14");await p.shot("size-start");await set(18);
 const f=await px("F16"),big=+await shown();A.ok(big>14&&big<=18,"larger "+big);A.ok(f[0]>other[0]);A.deepEqual(await px("F17"),other,"the others stay");A.ok((await at()).F16>1);await p.shot("size-large");
 // more than fits goes back to what does
 await set(48);const m=+await shown();A.ok(m<48);A.equal(+await Y.inputValue("#pt input"),m);A.equal(await Y.$eval(bay("F16"),d=>d.scrollHeight<=d.clientHeight+1&&d.scrollWidth<=d.clientWidth+1),true);
 await set(10);A.equal((await px("F16"))[0],10);
 // the next bay is tapped; the red text in the free area
 await set(12);await hit("F17");A.equal(await shown(),"14");A.equal(await near("F17"),true);
 await Y.tap('#pt [data-z="x"]');await p.pass(700);await calm();A.equal(await cam(),c0,"the map is back");A.equal(await Y.isVisible("#pt"),false);
 await Y.evaluate(()=>{const v=document.getElementById("vp"),e=(t,x)=>v.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerId:9,isPrimary:true,pointerType:"touch",clientX:x,clientY:300}));e("pointerdown",10);e("pointermove",190);e("pointerup",190)});await calm();
 await hit("W1");await Y.tap("#qz");await p.pass(700);await calm();A.equal(await shown(),"16");await set(24);A.ok((await px("W1"))[0]>w1[0]);await p.shot("size-note");
 // 自動, 復原 and 取消復原
 await Y.tap('#pt [data-z="0"]');A.deepEqual(await px("W1"),w1);A.equal((await at()).W1,undefined);A.equal(await shown(),"16");await set(22);const w2=await px("W1");await Y.tap('#pt [data-z="x"]');await p.pass(700);await calm();
 await Y.tap("#fu");A.deepEqual(await px("W1"),w1);await p.pass(400);await Y.tap("#fu");A.deepEqual(await px("W1"),w2);
 A.ok((await at()).F16<1);
 // it goes where the text goes, and away with it; the other list has none; the server has it
 const was=await at();await p.pass(3000);p.setDefaultTimeout(5000);const sent=g.log.filter(x=>x.b&&/"op":"put","k":"work"/.test(x.b)).map(x=>JSON.parse(x.b)).pop();A.deepEqual(JSON.parse(Buffer.from(sent.d,"base64").toString("utf8")).fs.at,was,"sent");A.equal(await at("worklist2-v1"),undefined);
 await p.go();await p.tab("工作清單");const Z=p.f("layout.html");await Z.waitForSelector(bay("W1"));await p.pass(1500);A.deepEqual(await at(),was,"kept");A.deepEqual(await Z.$$eval(bay("W1")+" .p",a=>a.map(e=>Math.round(parseFloat(getComputedStyle(e).fontSize)*10)/10)),w2);
 const still=async()=>{for(let a="",b;;a=b){b=JSON.stringify(await (await Z.$("#stage")).boundingBox());if(a===b)return;await new Promise(r=>setTimeout(r,120))}};
 const tapBay=async s=>{await still();const b=await (await Z.$(bay(s))).boundingBox();const W=p.viewportSize().width;
  if(b.x<0||b.x+b.width>W){const d=W/2-b.x-b.width/2;await Z.evaluate(d=>{const v=document.getElementById("vp");const x=d<0?innerWidth-5:5;const e=(t,x)=>v.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerId:9,isPrimary:true,pointerType:"touch",clientX:x,clientY:300}));e("pointerdown",x);e("pointermove",x+d);e("pointerup",x+d)},d);await new Promise(r=>setTimeout(r,500))}
  await still();const c=await (await Z.$(bay(s))).boundingBox();await p.touchscreen.tap(c.x+c.width/2,c.y+c.height/2);await p.pass(700)};
 // (the buttons at the bottom lie over F16 on the whole map: the rack comes closer first)
 await Z.evaluate(()=>{const b=document.querySelector('.gname[data-rack="F"]').getBoundingClientRect(),v=document.getElementById("vp"),e=(t,x)=>v.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerId:9,isPrimary:true,pointerType:"touch",clientX:x,clientY:300}));e("pointerdown",300);e("pointermove",300-b.left+20);e("pointerup",300-b.left+20)});await new Promise(r=>setTimeout(r,500));
 {const b=await (await Z.$('.gname[data-rack="F"]')).boundingBox();await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);await p.pass(700);await new Promise(r=>setTimeout(r,700))}
 await tapBay("F16");await Z.tap("#qmv");await p.pass(600);await tapBay("F3");let a=await at();A.equal(a.F3,was.F16);A.equal(a.F16,undefined);
 await tapBay("F3");for(let i=0;i<2&&await Z.isVisible("#ql .x");i++)await Z.tap("#ql .x");A.equal((await at()).F3,undefined,"gone with the text");await Z.tap("#qc");await p.pass(700);
 await tapBay("E9");await Z.tap("#qz");await p.pass(700);await new Promise(r=>setTimeout(r,600));const e0=await Z.$$eval(bay("E9")+" .c[data-k]",a=>a.map(e=>parseFloat(getComputedStyle(e).fontSize)));
 await Z.$eval("#pt input",e=>{e.value=20;e.dispatchEvent(new Event("input",{bubbles:true}));e.dispatchEvent(new Event("change",{bubbles:true}))});const e1=await Z.$$eval(bay("E9")+" .c[data-k]",a=>a.map(e=>parseFloat(getComputedStyle(e).fontSize)));A.ok(e1[0]>e0[0],"the short name of E9 "+e0+" → "+e1);await p.shot("size-places");
 await Z.tap('#pt [data-z="x"]');await p.pass(700);await new Promise(r=>setTimeout(r,600));
 await tapBay("W2");await Z.tap("#qz");await p.pass(700);await Z.$eval("#pt input",e=>{e.value=30;e.dispatchEvent(new Event("input",{bubbles:true}));e.dispatchEvent(new Event("change",{bubbles:true}))});A.ok(await Z.$eval(bay("W2")+" .bn",e=>parseFloat(getComputedStyle(e).fontSize))>16,"a label");await p.shot("size-label");
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 工作清單 with single taps: a bay opens at once, 移動, 復原, the places of E9, what stands on 預計排面; the boards as before",async()=>{
 const T=tabs();T.item.values.push(["B1","555004","機密丁","",""],["E9","555003","機密丙","",""]);const g=locked(T),p=await device(g,phone);await p.go();await unlock(p);
 const free=[{id:"RB",ux:0,uy:0,uw:4,uh:12,name:"",label:false,rb:true}],L0={date:"2026-12-29",rows:[{slot:"B2",item:"600002",name:"乙"},{slot:"B2",item:"",name:"5月",note:true,of:"600002"},{slot:"E9",item:"600009",name:"壬"}],note:"維骨力\n手寫 2箱",pos:{E9:"排位 2/3 |600009|||"},fs:{},boxes:[{id:"T1",x:250,y:30,t:"請處理",to:"D1"}],free,ts:g.now()-1000};
 await p.evaluate(l=>{for(const k of ["worklist-v1","worklist2-v1"])localStorage.setItem(k,JSON.stringify(l))},L0);await p.go();await p.tab("工作清單");const Y=p.f("layout.html");await Y.waitForSelector('.s[data-slot="B2"]');await p.pass(2500);
 const at=async q=>{const b=await (await Y.waitForSelector(q)).boundingBox();return [b.x+b.width/2,b.y+b.height/2]};
 const calm=async()=>{for(let a="",b;;a=b){b=JSON.stringify(await (await Y.$("#stage")).boundingBox());if(a===b)return;await new Promise(r=>setTimeout(r,80))}};   // the map glides in real time
 const hit=async(q,n=1)=>{await calm();const a=await at(q);for(let i=0;i<n;i++){await p.touchscreen.tap(...a);await p.pass(60)}await p.pass(600)};
 const page=async(t,has)=>{await p.tab(t);await p.until(async()=>{await p.pass(200);return await Y.evaluate(h=>!!document.querySelector(h),has[0])===has[1]},t);await p.pass(600)};   // the page inside follows a moment later
 const raw=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("worklist-v1")));
 const rows=async(s,k="worklist-v1")=>(await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),k)).rows.filter(r=>r.slot===s).map(r=>r.item||r.name).join();
 const open=()=>Y.evaluate(()=>document.getElementById("quad").open),bay=()=>Y.$eval("#qt",e=>e.textContent.split(" ")[0]),focus=()=>Y.evaluate(()=>document.activeElement.id),shut=async()=>{await Y.tap("#qc");await p.pass(800)};
 A.equal(await Y.isVisible("#fu"),false);
 // one tap; someone used to two gets the same; the cursor is ready only where there is nothing yet, and stays there
 await hit('.s[data-slot="B2"]');A.equal(await open(),true);A.equal(await bay(),"B2");A.notEqual(await focus(),"qi");await p.shot("work-tap");await shut();A.equal(await open(),false);
 await hit('.s[data-slot="B2"]',2);A.equal(await open(),true,"a double tap leaves it open");await shut();
 await hit('.s[data-slot="B3"]',2);A.equal(await bay(),"B3");A.equal(await focus(),"qi");await Y.fill("#qi","555001");A.equal(await Y.inputValue("#qm"),"機密甲");const keys=h=>p.evaluate(h=>{const v=window.realVV=window.realVV||visualViewport;Object.defineProperty(window,"visualViewport",{configurable:true,value:h?{height:h,offsetTop:0}:v});v.dispatchEvent(new Event("resize"))},h);
 // added: the window stays for the next one, above the keyboard; 關閉 closes it
 await keys(390);await Y.tap("#qa");await p.pass(800);A.equal(await open(),true);A.equal(await focus(),"qi");A.equal(await Y.inputValue("#qi")+await Y.inputValue("#qm"),"");A.equal(await rows("B3"),"555001");
 {const [q,f]=await Y.evaluate(()=>["quad","qf"].map(i=>document.getElementById(i).getBoundingClientRect())),y=await p.$eval("iframe.on",e=>e.getBoundingClientRect().top);A.ok(q.top>=0&&q.bottom+y<=390&&f.bottom<=q.bottom,"above the keyboard");}
 await p.shot("add-stays");await keys(0);A.equal(await Y.$eval("#quad",q=>q.style.maxHeight),"");await shut();A.equal(await open(),false);
 // 復原 on the floor, then nothing is left to take back
 A.equal(await Y.isVisible("#fu"),true);await p.shot("work-undo");const w0=await Y.$eval("#fu",b=>[b.offsetWidth,b.offsetHeight]+"");A.equal(await Y.textContent("#fu"),"復原");await Y.tap("#fu");A.equal(await rows("B3"),"");A.equal(await Y.textContent("#fu"),"取消\n復原");A.equal(await Y.$eval("#fu",b=>[b.offsetWidth,b.offsetHeight]+""),w0,"the button keeps its size");await p.shot("work-redo");
 await Y.tap("#fu");A.equal(await rows("B3"),"","a quick second tap is not one");await p.pass(400);await Y.tap("#fu");A.equal(await rows("B3"),"555001","取消復原");A.equal(await Y.textContent("#fu"),"復原");await p.pass(400);await Y.tap("#fu");A.equal(await rows("B3"),"");
 // × and its 復原 in the window, the 備註 comes back too
 await hit('.s[data-slot="B2"]');await Y.tap("#ql .x");A.equal(await rows("B2"),"");const q0=await Y.$eval("#qu",b=>[b.offsetWidth,b.offsetHeight]+"");await Y.tap("#qu");A.equal(await rows("B2"),"600002,5月");A.equal(await Y.textContent("#qu"),"取消\n復原");A.equal(await Y.$eval("#qu",b=>[b.offsetWidth,b.offsetHeight]+""),q0);await p.shot("work-redo-window");await p.pass(400);await Y.tap("#qu");A.equal(await rows("B2"),"");await p.pass(400);await Y.tap("#qu");A.equal(await rows("B2"),"600002,5月");
 // 移動: the next bay tapped; 取消; onto 補貨
 await Y.tap("#qmv");await p.pass(600);A.match(await Y.textContent("#mvt"),/^乙/);await p.shot("work-move");await Y.tap("#mvx");A.equal(await rows("B2"),"600002,5月");
 await hit('.s[data-slot="B2"]');await Y.tap("#qmv");await p.pass(600);await hit('.s[data-slot="B4"]');A.equal(await open(),false);A.equal(await rows("B4"),"600002,5月");A.equal(await rows("B2"),"");
 await hit('.s[data-slot="B4"]');await Y.tap("#qmv");await p.pass(600);await hit(".wrb .ls");A.match((await raw()).note,/^維骨力\n手寫 2箱\n乙/);A.equal(await rows("B4"),"");
 await Y.tap("#fu");A.equal((await raw()).note,L0.note);A.equal(await rows("B4"),"600002,5月");await p.pass(400);await Y.tap("#fu");A.equal(await rows("B4"),"");A.match((await raw()).note,/乙/,"both places again");await p.pass(400);await Y.tap("#fu");
 await hit('.s[data-slot="B4"]');await Y.tap("#qmv");await p.pass(600);await hit('.s[data-slot="B2"]');A.equal(await rows("B2"),"600002,5月");A.equal(await Y.textContent("#fu"),"復原","a new step");
 // what 預計排面 has in the bay
 await hit('.s[data-slot="B1"]');A.deepEqual(await Y.$$eval("#qo button",b=>b.map(x=>x.textContent)),["＋ 機密丁"]);await p.shot("work-chip");await Y.tap("#qo button");A.equal(await rows("B1"),"555004");A.equal(await Y.isVisible("#qo"),false);await Y.tap("#qu");A.equal(await rows("B1"),"");await shut();
 // the 陳列方式 box: one tap
 await hit(".tbox");A.equal(await Y.isVisible("#dlg"),true);A.equal(await Y.inputValue("#f_t"),"請處理");await Y.tap("#dn");await p.pass(600);
 // E9: the first empty place is ready; one after another; a tap on a product = its card and ◀ ▶, which can be pressed again
 const cells=async()=>/ ([^ ]*)$/.exec((await raw()).pos.E9)[1];
 await reach(p,Y,"E9");await hit('.s[data-slot="E9"]');A.equal(await bay(),"E9");await p.shot("work-e9");
 A.equal(await Y.isVisible("#qf"),true);A.equal((await Y.$$("#qw .tip")).length,0);await Y.fill("#qi","555002");await Y.tap("#qa");A.equal(await cells(),"555002|600009|||");A.equal(await open(),true);A.equal(await Y.inputValue("#qi"),"");
 await Y.fill("#qi","600007");await Y.fill("#qm","庚");await Y.tap("#qa");A.equal(await cells(),"555002|600009|600007||");
 await p.pass(600);await hit('#qs .c[data-i="0"]');A.equal((await Y.$$("#ql li:not(.fl)")).length,1);await p.shot("work-e9-card");
 A.equal(await Y.locator(".mvbar").count(),0);await holdTo(p,Y,'#qs .c[data-i="0"]','#qs .c[data-i="2"]');A.equal(await cells(),"600007|600009|555002||");await holdTo(p,Y,'#qs .c[data-i="0"]','#qs .c[data-i="1"]');A.equal(await cells(),"600009|600007|555002||");await hit('#qs .c[data-i="2"]');await Y.tap("#ql .x");A.equal(await cells(),"600009|600007|||");
 await Y.tap("#qu");A.equal(await cells(),"600009|600007|555002||","one step only");await p.pass(400);
 for(const c of ["555002","600007"]){await hit(`#qs .c[data-i="${(await cells()).split("|").indexOf(c)}"]`);await Y.tap("#ql .x")}
 await hit('#qs .c[data-i="4"]');A.equal(await focus(),"qi");await Y.tap("#qo button");A.match(await cells(),/^600009\|\|\|\|55500[13]$/);await Y.tap("#qu");await shut();
 // another device changed the same thing since: that is not taken back
 await p.pass(3000);await reach(p,Y,"B3");await hit('.s[data-slot="B3"]');await Y.fill("#qi","555001");await Y.tap("#qa");await shut();await p.pass(5000);A.equal(await Y.isVisible("#fu"),true);
 const o={...await raw(),ts:g.now()};o.rows=o.rows.concat({slot:"B5",item:"600005",name:"戊"});A.ok(g.post({action:"work",op:"put",k:"work",ts:o.ts,id:"abcdefgh",i:0,n:1,d:Buffer.from(JSON.stringify(o)).toString("base64"),token:g.tok}).ok);
 await p.until(async()=>{await p.pass(5000);return await rows("B5")==="600005"},"the other device's list");A.equal(await Y.isVisible("#fu"),false);A.equal(await rows("B3"),"555001");
 // 待動排面 is the same and on its own; 預計排面 opens with one tap as well
 await page("待動排面",['.s[data-slot="B3"] .p',false]);await hit(`.s[data-slot="B2"]`);A.equal(await open(),true);console.log("W2",JSON.stringify(await p.evaluate(()=>JSON.parse(localStorage.getItem("worklist2-v1")).rows)),"SEEN",await Y.$$eval(".s:not(.wrb) .p",a=>a.map(x=>x.parentNode.dataset.slot+x.textContent).join()));A.equal(await bay(),"B2");await Y.tap("#ql .x");A.equal(await rows("B2","worklist2-v1"),"");await shut();A.equal(await rows("B2"),"600002,5月");await Y.tap("#fu");A.equal(await rows("B2","worklist2-v1"),"600002,5月");
 await page("預計排面",[".wrb",false]);A.equal(await Y.isVisible("#fu"),false);await reach(p,Y,"D1");await hit('.s[data-slot="D1"]');A.equal(await open(),true);A.equal(await Y.isVisible("#qmv"),false);A.equal(await Y.isVisible("#qo"),false);
 await Y.fill("#qi","555001");await Y.tap("#qa");await p.pass(800);A.equal(await open(),true);A.match(await Y.textContent("#ql"),/555001/);A.equal(await Y.inputValue("#qi"),"");await p.shot("add-stays-board");await shut();
 // 清空清單 cannot be taken back, nor what was done before it
 await page("待動排面",['.s[data-slot="B3"] .p',false]);await hit('.s[data-slot="B2"]');await Y.tap("#ql .x");await shut();A.equal(await Y.isVisible("#fu"),true);await Y.tap("#fc");await Y.tap("#dy");await p.pass(600);A.equal(await rows("E9","worklist2-v1"),"");A.equal(await Y.isVisible("#fu"),false);
 // the phone on its side: bays too small for a finger, the first tap brings the rack closer
 await page("工作清單",[".wrb",true]);await p.setViewportSize({width:700,height:330});await p.pass(800);await new Promise(r=>setTimeout(r,300));await calm();
 const o0=await (await (await Y.frameElement()).boundingBox()),fl=await Y.evaluate(()=>{for(let y=40;y<innerHeight-60;y+=6)for(let x=20;x<innerWidth-20;x+=6)if([[0,0],[5,0],[-5,0],[0,5],[0,-5]].every(d=>document.elementFromPoint(x+d[0],y+d[1])===document.getElementById("stage")))return [x,y]});
 const b=async()=>(await (await Y.$('.s[data-slot="E11"]')).boundingBox()).height;await p.touchscreen.tap(o0.x+fl[0],o0.y+fl[1]);await p.until(async()=>await b()<16,"all of the map");
 await hit('.s[data-slot="E11"]');A.equal(await open(),false);await p.until(async()=>await b()>22,"closer");await hit('.s[data-slot="E11"]');A.equal(await open(),true);A.equal(await bay(),"E11");
 A.deepEqual(p.errors,[]);await p.context().close()});

// what is on the racks now; calling the result puts all of it back in one go (復原 takes back the last step only)
const rackAsNow=async(p,R)=>{const was=await p.evaluate(()=>localStorage.getItem("rack-v1"));return async()=>{await p.evaluate(was=>{const a=JSON.parse(was).kv,o=JSON.parse(localStorage.getItem("rack-v1")),t=Math.max(Date.now(),...Object.values(o.kv).map(x=>x.t));
  Object.keys(o.kv).sort((x,y)=>(a[x]?a[x].t:0)-(a[y]?a[y].t:0)).forEach((k,i)=>{const v=a[k]?a[k].v:null;if(JSON.stringify(v)!==JSON.stringify(o.kv[k].v))o.kv[k]={t:t+1+i,v}});
  o.rev=t+9999;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(o.rev))},was);
 await R.evaluate(()=>dispatchEvent(new StorageEvent("storage",{key:"rack-v1-rev"})));await p.pass(400)}};

// slides the map sideways until this bay is on the screen
const reach=async(p,Y,slot)=>{for(let i=0;i<12;i++){const b=await (await Y.$(`.s[data-slot="${slot}"]`)).boundingBox(),W=p.viewportSize().width;if(b.x>=0&&b.x+b.width<=W)return;const d=Math.max(-250,Math.min(250,W/2-b.x-b.width/2));
 await Y.evaluate(d=>{const v=document.getElementById("vp"),e=(t,x)=>v.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerId:9,isPrimary:true,pointerType:"touch",clientX:x,clientY:200}));e("pointerdown",200);e("pointermove",200+d/2);e("pointermove",200+d);e("pointerup",200+d)},d);await p.pass(500)}throw Error("not reached "+slot)};

// ---- 速記: the sheet with every rack. put = pallets and names as another device had saved them, before the page opens
async function sheetOf(g,phone,kv,ago=60000){
 const p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(([t,kv])=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}};for(const k in kv)o.kv[k]={t,v:kv[k]};o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},[g.now()-ago,kv]);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.waitForSelector(".pn.on .c div");
 p.R=R;p.val=k=>p.evaluate(k=>(JSON.parse(localStorage.getItem("rack-v1")).kv[k]||{}).v||null,k);p.at=async q=>((await p.val("c:"+q))||[]).map(x=>[x[0].slice(-2),x[1],x[2],x[3]].filter(x=>x!==undefined).join("/")).join();
 // 新增 in 速記: the pallet's window with item, 效期, 數量; closed again beside it
 p.put=async(at,i,e="",q="")=>{await R.waitForSelector("#dim:not([hidden])");A.equal((await R.textContent("#bt")).replace(/\s+/g," ").trim(),at);A.equal(await R.evaluate(()=>document.activeElement.id),"fi","ready to type");await R.fill("#fi",i);if(e)await R.fill("#fe",e);if(q)await R.fill("#fq",q);await R.tap("#fa");await p.pass(200);await R.evaluate(()=>document.getElementById("dim").click());await p.pass(300);A.equal(await R.isVisible("#dim"),false);A.equal(await R.isVisible("#sk"),true)};
 p.kc=(q,i)=>R.locator(`.kc[data-p="${q}"][data-i="${i}"]`);p.pl=q=>R.locator(`[data-pl="${q}"]`);p.keys=async(...K)=>{for(const k of K)await R.tap(`#skp [data-k="${k}"]`)};
 p.blank=async()=>{const [x,y]=await R.$eval("#skg",e=>{const r=e.getBoundingClientRect(),k=[...e.children].find(s=>Math.abs(s.getBoundingClientRect().left-r.left)<3)||e,l=k.lastElementChild;return [r.left+r.width/2,Math.min(r.bottom-8,(l?l.getBoundingClientRect().bottom:r.top)+20)]}),b=await p.$eval("#rack",e=>{const r=e.getBoundingClientRect();return [r.left,r.top]});await p.touchscreen.tap(b[0]+x,b[1]+y);await p.pass(250)};
 /* 0 = ✓, tapped; 1 = 補, lit from now on */p.pen=async k=>{const b=R.locator("#skw button").nth(k?2:0);if(!k||!await b.evaluate(e=>e.classList.contains("on")))await b.tap()};p.rack=async k=>{await R.locator("#skn button").nth(k).tap();for(let a=-1,b;(b=await R.$eval("#skg",e=>e.scrollLeft/e.clientWidth))!==k||a!==b;a=b)await new Promise(r=>setTimeout(r,60));await p.pass(400)};
 p.sign=async(q,i)=>(await p.kc(q,i).locator("svg").evaluateAll(a=>a.map(x=>x.classList.contains("f")?"♾":"✓"))).join("");return p}
// × in the field on top. need: an item typed with the button behind the field on 補貨, which then is 尋找 again as after loading
const clr=async R=>{if(await R.isVisible("#fc"))await R.tap("#fc")},mode=async(R,m)=>{for(let k=0;k<3&&await R.textContent("#fx")!==m;k++)await R.tap("#fx")},
 need=async(R,i,open)=>{await R.evaluate(()=>{const b=document.getElementById("fx");while(b.textContent!=="補貨")b.click()});await R.fill("#find",i);if(!open)await R.press("#find","Enter");await R.evaluate(()=>{const b=document.getElementById("fx");while(b.textContent!=="尋找")b.click();const c=document.getElementById("fc");if(!c.hidden)c.click()})};
// 改 lit, or no button lit: whatever was before
const chgOn=async R=>{if(!await R.$eval("#sk",e=>e.classList.contains("chg")&&!e.classList.contains("itm")))await R.locator("#skw button").nth(1).tap()},plain=async R=>{const b=R.locator("#skw .on");if(await R.locator("#sk.itm").count())await chgOn(R);if(await b.count())await b.tap()};
const GOODS={"n:600001":"甲葉黃素","n:600002":"乙魚油","n:600003":"丙鈣","n:600004":"丁維C","n:600005":"戊口罩"};
test(phone+": 速記 beside 311: ✓ and ♾ for each 效期, only ✓ on the smallest one says something about the others; short names go to every device",async()=>{
 const g=locked(),p=await sheetOf(g,phone,{...GOODS,"c:311:A1":[["600001","2802","30",1],["600002","2811","5"]],"c:311:B2":[["600001","2806","40",1]],"c:311:C3":[["600001","2811","9",1]],"c:205:A3":[["600002","2811","6"],["600002","2901","7"]],"c:205:B1":[["600003","",""]],"c:000:A21":[["600005","",""]],"m:work:600001":"u"}),R=p.R;
 A.equal(await R.isVisible("#sk"),false);const row=()=>R.evaluate(()=>{const q=e=>e.getBoundingClientRect(),b=["skb","ey","ex","tight","otc","slip"].map(i=>document.getElementById(i)),r=b.map(q),c=getComputedStyle;return {x:r.map(a=>[a.left,a.right]),y:r.slice(2).map(a=>[a.top,a.height].join()),f:[0,5].map(k=>[c(b[k]).fontSize,c(b[k]).fontWeight,c(b[k]).color,c(b[k]).border,c(b[k]).borderRadius].join()),end:q(document.querySelector("#zk")).right,top:document.querySelector("#chips #skb"),in:innerWidth}});
 for(const w of [375,0]){const v=p.viewportSize();if(w)await p.setViewportSize({width:w,height:v.height});await p.pass(300);const r=await row();A.equal(r.top,null);A.equal(new Set(r.y).size,1,"one row, one height "+r.y);A.equal(r.f[0],r.f[1],"looks like 下貨單");for(let k=2;k<6;k++)A.ok(r.x[k][0]-r.x[k-1][1]>=2,"no overlap "+JSON.stringify(r.x));A.ok(r.x[3][0]-r.x[2][1]>=2&&r.x[5][1]<=r.in-5,"at the right "+JSON.stringify(r.x));if(w){await p.shot("sheet-button");await p.setViewportSize(v)}}
 // with 下貨單 open, with OTC open and with the list scrolled it can still be tapped; ‹ leads back there
 for(const b of ["#otc"]){await R.tap(b);await p.pass(800);await R.tap("#skb");await p.pass(300);A.equal(await R.evaluate(()=>!!document.elementFromPoint(innerWidth/2,innerHeight/2).closest("#sk")),true,b);await R.tap("#skx");await p.pass(500);await R.tap(b);await p.pass(800)}
 await R.tap("#skb");await p.pass(300);A.equal(await R.isVisible("#sk"),true);await p.shot("sheet");await p.pen(0);
 A.deepEqual(await R.$$eval("#skn button",b=>b.map(x=>x.textContent)),["311","205","收發"]);
 const floor=async(i="600001")=>p.evaluate(i=>Object.entries(JSON.parse(localStorage.getItem("rack-v1")).kv).filter(([k,x])=>/^p:work:\d+:[ABC]0/.test(k)&&x.v).flatMap(([k,x])=>x.v[i]||[]).filter(e=>e.slice(0,2)!=="00"&&+e.slice(2,4)<13).join(),i),
  note=()=>R.$eval('#list .l[data-key="600001"] .tn',e=>e.textContent),tap=async(q,i,low)=>{const c=p.kc(q,i),b=await c.boundingBox();await c.tap({position:{x:b.width/2,y:low?b.height-6:6}});await p.pass(300)},all=async(i,...Q)=>{let s="";for(const q of Q)s+=await p.sign(q,i)||"_";return s},A6=()=>all("600001","311:A1","311:B2","311:C3");
 // 02, 06 and 11 on the racks. ✓ on the smallest: the other two are ♾ by themselves
 await tap("311:A1","600001");A.equal(await A6(),"✓♾♾");A.equal(await floor(),"2802m");A.equal(await note(),"","02 comes down, as on the floor");
 // the others by hand, over what came by itself
 await tap("311:C3","600001");A.equal(await A6(),"✓♾✓");await tap("311:C3","600001");A.equal(await A6(),"✓♾_");await tap("311:C3","600001");A.equal(await A6(),"✓♾♾");
 // ♾ on the smallest: all are newer; blank again: all blank
 await tap("311:A1","600001");A.equal(await A6(),"♾♾♾");A.equal(await note(),"大翻");A.equal(await floor(),"");await tap("311:A1","600001");A.equal(await A6(),"___");
 // ✓ on 06: nothing is said about the other two, not in 補貨 either; one tap more makes one of them ♾
 await tap("311:B2","600001");A.equal(await A6(),"_✓_");A.equal(await floor(),"2806m");A.equal(await note(),"");A.equal(await p.at("311:A1"),"01/2802/30/1,02/2811/5","what is kept stays as typed");
 await tap("311:A1","600001");A.equal(await A6(),"♾✓_");A.equal(await note(),"大翻");
 await R.tap("#sku");await p.pass(500);A.equal(await A6(),"_✓_","復原");A.match(await R.textContent("#sku"),/取消/);
 // the pallet that comes down has the ring
 A.equal(await R.locator(".kp i.dwn").evaluateAll(e=>e.map(x=>x.dataset.pl).join()),"311:A1");
 // two 效期 on one pallet: the upper and the lower half; goods without any
 await p.rack(1);await tap("205:A3","600002",true);A.equal(await all("600002","311:A1","205:A3"),"_✓");A.equal(await floor("600002"),"2901");await tap("205:A3","600002");A.equal(await all("600002","311:A1","205:A3"),"♾♾✓","2811 on both pallets");
 await p.rack(1);await tap("205:B1","600003");A.equal(await p.sign("205:B1","600003"),"✓");A.equal(await p.at("205:B1"),"03//");
 // held: the product's window, its 速記 there; on the server, so on every device
 {const b=await p.kc("205:B1","600003").boundingBox(),c=await p.context().newCDPSession(p),T=(t,q)=>c.send("Input.dispatchTouchEvent",{type:t,touchPoints:q});await T("touchStart",[{x:b.x+10,y:b.y+20}]);await p.pass(600);await T("touchEnd",[]);await p.pass(400)}
 A.equal(await R.isVisible("#vdim"),true);A.equal(await p.sign("205:B1","600003"),"✓","holding ticks nothing");await R.fill("#vb .short","鈣");await R.press("#vb .short","Enter");await p.pass(300);await p.shot("sheet-window");await R.evaluate(()=>document.getElementById("vdim").click());await p.pass(500);
 A.match(await p.kc("205:B1","600003").textContent(),/^鈣/);A.equal(await p.val("n:0000703"),null,"not with the racks, which others read");A.doesNotMatch(await R.textContent("#zone"),/鈣/);
 await p.until(()=>g.ss.getSheetByName("item").getDataRange().getDisplayValues().some(r=>r[1]==="600003"&&r[5]==="鈣"),"on the server");
 // still ticked after opening the page anew, and the sheet is open; the racks are the ones from before behind it
 await p.go();await p.until(()=>p.f("rack.html"),"rack");await p.pass(3000);const Q=p.f("rack.html");await Q.tap("#skb");await Q.waitForSelector("#sk .kc");await Q.locator("#skw button").nth(0).tap();A.equal(await Q.locator('.kc[data-p="311:A1"][data-i="600002"] svg.f').count(),1);A.equal(await Q.locator('.kc[data-p="205:A3"][data-i="600002"] svg').count(),2);
 await Q.tap("#skx");await p.pass(300);A.equal(await Q.isVisible("#sk"),false);await Q.tap('.c[data-pos="311:A1"]');await p.pass(500);A.equal(await Q.isVisible("#dim"),true);
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 速記 is only there with the admin's password; its short names stand nowhere else",async()=>{
 const g=locked(),inv=g.post({action:"lock",op:"invite",at:1,name:"小明",token:g.tok}).code;A.ok(g.post({action:"lock",op:"join",code:inv,pw:"ming1234",dev:"e".repeat(32)}).ok);
 const p=await sheetOf(g,phone,{...GOODS,"n:0000701":"600001=葉","c:311:A1":[["600001","2802","30"],["600002","2811","5"]]}),R=p.R;
 await need(R,"600001");await p.pass(500);await R.tap("#skb");await p.pass(300);A.match(await p.kc("311:A1","600001").textContent(),/^葉$/);await p.pen(0);A.equal(await p.kc("311:A1","600001").textContent(),"2802葉30");await p.shot("sheet-admin");
 // 貨架, 補貨, the window of the product, 下貨單 and 工作清單 keep the 品名
 const plain=async R=>{const t=await R.evaluate(()=>[...document.querySelectorAll("#grid,#list,#dim,#vdim,#sdim,#sc")].map(x=>x.textContent).join(" "));A.match(t,/甲葉黃素/);A.doesNotMatch(t.replace(/甲葉黃素/g,""),/葉/)};
 await R.tap("#skx");await p.pass(300);await plain(R);await R.locator('#list .l[data-key="600001"]').first().tap();await p.pass(3000);await plain(R);A.equal(await R.locator(".short").count(),0);await R.evaluate(()=>document.getElementById("vdim").click());await p.pass(500);
 await R.tap("#slip");await p.pass(500);await plain(R);await R.evaluate(()=>document.getElementById("sdim").click());await p.pass(4000);
 await p.tab("工作清單");await p.until(async()=>{await p.pass(700);return /^甲葉黃素/.test(await p.evaluate(()=>(JSON.parse(localStorage.getItem("worklist-v1")||"{}")||{}).note||""))},"工作清單 has the 品名");await p.tab("貨架");
 // the sheet is open when the device is locked and a colleague comes: gone, and it stays away after loading anew
 await R.tap("#skb");await p.pass(300);await p.evaluate(()=>LOCK.shut());await p.until(async()=>(await p.tabs()).length===2,"locked");await unlock(p,"ming1234");await p.tab("貨架");await p.pass(1500);
 const Q=()=>p.f("rack.html");await p.until(async()=>(await Q().$$(".pn.on .c div")).length>=2,"racks");A.equal(await Q().isVisible("#sk"),false);A.equal(await Q().isVisible("#skb"),false);A.equal(await Q().isVisible("#fx"),true,"all else is there");await plain(Q());
 await p.go();await p.tab("貨架");await p.pass(2000);await p.until(async()=>(await Q().$$(".pn.on .c div")).length>=2,"racks again");A.equal(await Q().isVisible("#skb"),false);A.equal(await Q().isVisible("#sk"),false);await p.shot("sheet-colleague");
 // and the admin again on the same device
 await p.evaluate(()=>LOCK.shut());await p.until(async()=>(await p.tabs()).length===2,"locked again");await unlock(p);await p.tab("貨架");await p.pass(1500);await p.until(()=>Q().isVisible("#skb"),"back for the admin");
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 商品 in 速記: 速記, 品名 and item changed where they stand, new ones, 復原; the same in the item tab, on the racks and in the lists",async()=>{
 const g=locked(),t=g.now()-60000,ok=r=>{A.ok(r.ok,JSON.stringify(r));return r},tab=()=>g.ss.getSheetByName("item").getDataRange().getDisplayValues(),row=i=>tab().filter(r=>r[1]===i).map(r=>[r[0],r[2],r[5]||""].join("/")).join();
 for(const [i,n] of [["600001","甲葉黃素"],["600002","乙魚油"],["600003","丙鈣"]])ok(g.post({action:"endcap",item:i,name:n,token:g.tok}));ok(g.post({action:"layout",op:"add",slot:"A1",item:"600001",name:"甲葉黃素",token:g.tok}));
 // 速記 of the day before it had its column: it moves there
 const p=await sheetOf(g,phone,{"n:0000701":"600001=葉","c:311:A1":[["600001","2802","30"],["600002","2811","5"]]}),R=p.R;await need(R,"600001");await p.pass(3000);
 await R.tap("#skb");await p.pass(1000);await p.until(()=>/葉/.test(row("600001")),"moved to the tab");await p.until(()=>{const k=g.gs.lockedRack_(g.SP).kv["n:0000701"];return k&&k[1]===null},"and gone from the racks' data");
 await chgOn(R);await R.tap("#skz");await p.pass(1000);const L=async()=>R.$$eval("#skt>div:not(.new)",d=>d.map(e=>[...e.children].map(b=>b.textContent).join("/"))),cell=(i,k)=>R.locator(`#skt>div[data-i="${i}"] button`).nth(k),inp=R.locator("#skt>div:not(.new) input");
 A.deepEqual((await L()).slice(0,2),["葉/甲葉黃素/600001","/乙魚油/600002"]);A.ok((await L()).includes("/丙鈣/600003"));await p.shot("items");A.equal(await R.evaluate(()=>document.querySelector("#skt").scrollWidth<=innerWidth),true);
 // 速記 one after the other with Enter
 await cell("600001",0).tap();A.equal(await inp.inputValue(),"葉");await inp.fill("葉黃");await inp.press("Enter");A.equal(await R.evaluate(()=>document.activeElement.closest("[data-i]").dataset.i),"600002");await inp.fill("魚");await p.shot("items-type");await inp.evaluate(e=>e.blur());
 await p.until(()=>/葉黃/.test(row("600001"))&&/魚/.test(row("600002")),"in the tab");await R.tap("#sku");await p.pass(600);await p.until(()=>row("600002")==="/乙魚油/","復原");A.match(await R.textContent("#sku"),/取消/);await R.tap("#sku");await p.until(()=>/魚$/.test(row("600002")),"取消復原");
 // 品名: the tab, 預計排面, the racks and the line in 補貨
 await cell("600001",1).tap();await inp.fill("甲新名");await inp.evaluate(e=>e.blur());await p.until(()=>/甲新名/.test(row("600001"))&&!/甲葉黃素/.test(row("600001")),"品名");
 // item: a number that is taken is refused; another one goes everywhere
 await cell("600001",2).tap();await inp.fill("600002");await inp.evaluate(e=>e.blur());await R.waitForSelector("#mdim:not([hidden])");A.match(await R.innerText("#mdim"),/600002 是 乙魚油[\s\S]*沒有改/);await R.tap("#mn button");A.ok((await L()).includes("葉黃/甲新名/600001"));
 await cell("600001",2).tap();await inp.fill("600009");await inp.evaluate(e=>e.blur());await R.waitForSelector("#mdim:not([hidden])");{const x=await R.innerText("#mdim");A.match(x,/600001 → 600009[\s\S]*甲新名[\s\S]*貨架 1 版，排面 A1/)}await p.shot("items-number");
 const go=async f=>{await f();for(let n=0;n<8;n++){await p.pass(700);await new Promise(r=>setTimeout(r,60))}};await go(()=>R.locator("#mn button").first().tap());
 await p.until(async()=>{await p.pass(500);return (await L()).includes("葉黃/甲新名/600009")},"the new number");A.equal(row("600001"),"");A.match(row("600009"),/甲新名\/葉黃/);A.match(await p.at("311:A1"),/^09\/2802\/30/);A.equal(await p.val("m:work:600001"),null);A.equal(await p.val("m:work:600009"),"u");
 await go(()=>R.tap("#sku"));await p.until(async()=>{await p.pass(500);return (await L()).includes("葉黃/甲新名/600001")},"復原 of the number");A.equal(row("600009"),"");A.match(await p.at("311:A1"),/^01\/2802\/30/);
 // a new product, and one whose number is there already
 const N=R.locator("#skt .new input"),plus=R.locator("#skt .new button");await N.nth(1).fill("重複的");await N.nth(2).fill("600003");A.equal(await plus.isDisabled(),true);await N.nth(0).fill("新");await N.nth(1).fill("新貨");await N.nth(2).fill("600020");await plus.tap();await p.until(()=>row("600020")==="/新貨/新","new in the tab");A.equal(tab().filter(r=>r[1]==="600020").length,1);A.equal((await L())[0],"新/新貨/600020");
 // the field on top finds in the list; typed in the sheet by hand it is here after coming back
 await R.fill("#skq","魚");A.deepEqual(await L(),["魚/乙魚油/600002"]);await R.fill("#skq","");
 {const v=tab(),r=v.findIndex(x=>x[1]==="600003");g.ss.getSheetByName("item").getRange(r+1,6).setValue("鈣")}await R.tap("#skx");await R.tap("#skb");await p.pass(500);await p.until(async()=>{await p.pass(300);return (await L().catch(()=>[])).length===0||(await chgOn(R),await R.tap("#skz"),(await L()).includes("鈣/丙鈣/600003"))},"from the sheet");
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 商品: a line pushed to the left shows 刪除; what is used stays and says where, the rest goes with its 速記 and comes back with 復原",async()=>{
 const g=locked(),ok=r=>{A.ok(r.ok,JSON.stringify(r));return r},tab=()=>g.ss.getSheetByName("item").getDataRange().getDisplayValues(),row=i=>tab().filter(r=>r[1]===i).map(r=>[r[0],r[2],r[5]||""].join("/")).join();
 for(const [i,n] of [["600001","甲"],["600002","乙"],["600003","丙"],["600004","丁"]])ok(g.post({action:"endcap",item:i,name:n,token:g.tok}));ok(g.post({action:"layout",op:"add",slot:"A1",item:"600002",name:"乙",token:g.tok}));ok(g.post({action:"items",op:"short",item:"600003",v:"丙短",token:g.tok}));
 const p=await sheetOf(g,phone,{"c:311:A1":[["600001","2802","30"]],"c:000:A1":[["600001","2802",""]]}),R=p.R;await R.tap("#skb");await p.pass(1000);await chgOn(R);await R.tap("#skz");await p.pass(1000);
 const line=i=>R.locator(`#skt>div[data-i="${i}"]`),c=await p.context().newCDPSession(p),has=i=>line(i).count(),x=i=>line(i).evaluate(e=>parseFloat(e.style.getPropertyValue("--x"))||0);
 const push=async(i,dx,dy=0)=>{const b=await line(i).boundingBox(),X=b.x+b.width*.7,Y=b.y+b.height/2,T=(type,k)=>c.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x:X+dx*k/8,y:Y+dy*k/8}]});await T("touchStart",0);for(let k=1;k<=8;k++){await T("touchMove",k);await new Promise(r=>setTimeout(r,16))}await T("touchEnd");await new Promise(r=>setTimeout(r,300))};
 const go=async(f,done,why)=>{await f();await p.until(async()=>{await p.pass(500);return done()},why)};
 // a little, or up and down: nothing. Then a tap covers it again and opens nothing
 await push("600003",-25);A.equal(await x("600003"),0);await push("600003",-5,-60);A.equal(await x("600003"),0);await R.$eval("#skt",e=>{e.scrollTop=0});await p.pass(100);await push("600003",-120);A.equal(await x("600003"),-84);await p.shot("items-delete");A.equal(await R.locator("#skt>div:not(.new) input").count(),0);
 await line("600004").locator("button").first().tap();A.equal(await x("600003"),0);A.equal(await R.locator("#skt>div:not(.new) input").count(),0);A.ok(row("600003"));
 // used: it stays
 for(const [i,t] of [["600001",/甲 還在用[\s\S]*貨架 311 A1[\s\S]*收發/],["600002",/乙 還在用[\s\S]*排面／Layout A1/]]){await push(i,-120);await go(()=>line(i).locator(".del").tap(),()=>R.isVisible("#mdim"),"told");A.match(await R.innerText("#mdim"),t);if(i==="600001")await p.shot("items-used");await R.tap("#mn button");A.ok(row(i));A.equal(await has(i),1)}
 // not used: gone in the tab with its 速記; 復原 and 取消復原
 const others=()=>JSON.stringify(tab().filter(r=>r[1]!=="600003")),was=others();
 await push("600003",-120);await go(()=>line("600003").locator(".del").tap(),async()=>!row("600003")&&!await has("600003"),"gone");A.equal(others(),was);await p.pass(1000);A.equal(await has("600003"),0);
 await go(()=>R.tap("#sku"),()=>row("600003")==="/丙/丙短","back with its 速記");A.equal(await has("600003"),1);A.match(await R.textContent("#sku"),/取消/);await p.pass(1500);
 await go(()=>R.tap("#sku"),async()=>!row("600003")&&!await has("600003"),"gone again");await go(()=>R.tap("#sku"),()=>row("600003")==="/丙/丙短","and back");A.equal(others(),was);
 // the cells of a line that was pushed still open
 await p.pass(1500);await line("600003").locator("button").first().tap();A.equal(await R.locator("#skt>div:not(.new) input").inputValue(),"丙短");
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 改貨: a tap on nothing puts the keypad away and keeps what was typed; a product or a pallet brings it back",async()=>{
 const g=locked(),p=await sheetOf(g,phone,{...GOODS,"c:311:A1":[["600001","2804","30"]]}),R=p.R;await R.tap("#skb");await p.pass(300);await chgOn(R);await p.pass(200);
 const pad=()=>R.isVisible("#skk"),high=()=>R.$eval("#skg",e=>e.clientHeight),lit=()=>R.locator("#skg .sel").count();
 // the sheet first; a tap on nothing brings the keypad, another puts it away
 A.equal(await pad(),false);const h=await high();await p.shot("sheet-nokeys");await p.blank();A.equal(await pad(),true);A.ok(await high()<h-150);await p.shot("sheet-keys-blank");await p.blank();A.equal(await pad(),false);
 // with something chosen: one tap for both, what was typed is kept
 await p.kc("311:A1","600001").tap();await p.pass(200);A.equal(await pad(),true);await p.keys("4","5");await p.blank();A.equal(await lit(),0);A.equal(await pad(),false,"one tap");A.equal(await p.at("311:A1"),"01/2804/45");
 await p.pl("311:A1").tap();await p.pass(200);A.equal(await pad(),true);await p.blank();A.equal(await lit(),0);await R.tap("#sku");await p.pass(500);A.equal(await p.at("311:A1"),"01/2804/30");
 // a place that never had anything: keyed, and its window comes by itself; a taken one is chosen
 if(!await pad())await p.blank();A.equal(await R.locator("#skk .off").count(),12,"nothing to type yet but A B C");A.equal(await R.locator("#skl .new.off").count(),1);await p.keys("new");A.equal(await R.isVisible("#dim"),false,"no place yet");await p.keys("C","7");A.match(await R.textContent("#skl"),/311 C7/);await p.keys("go");await p.pass(200);await p.shot("sheet-add");await p.put("311 C7","600002","2811","6");A.equal(await p.at("311:C7"),"02/2811/6");
 await p.blank();await p.keys("A","1","go");await p.pass(200);A.equal(await R.$eval("#skg .kp.sel",e=>e.dataset.q),"311:A1");await p.keys("new");await p.shot("sheet-add-more");await p.put("311 A1","600003");A.equal(await p.at("311:A1"),"01/2804/30,03//");A.equal(await pad(),false);
 await R.tap("#skq");A.equal(await R.isVisible("#skr"),true);await R.evaluate(()=>document.querySelector("#skr").click());A.equal(await R.isVisible("#skr"),false);A.equal(await R.evaluate(()=>document.activeElement.tagName),"BODY");
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 速記 opens below the tabs; its button gives it the whole screen; clear of the notch and the bar at the foot",async()=>{
 const g=locked(),p=await sheetOf(g,phone,{...GOODS,"c:311:A1":[["600001","2804","30"]]});let R=p.R;const c=await p.context().newCDPSession(p),top=()=>p.$eval("#rack",e=>e.getBoundingClientRect().top),H=await p.evaluate(()=>innerHeight);
 await c.send("Emulation.setSafeAreaInsetsOverride",{insets:{top:47,topMax:47,bottom:34,bottomMax:34}});await p.pass(100);A.equal(await top(),97);A.equal(await p.isVisible("#bar"),true);
 await R.tap("#skb");await p.pass(500);A.equal(await R.isVisible("#sk"),true);A.equal(await top(),97);A.equal(await p.isVisible("#bar"),true);await R.tap("#skm");await p.pass(300);await p.until(async()=>await top()===47,"whole");A.equal(await p.isVisible("#bar"),false);A.equal(await p.$eval("#rack",e=>e.getBoundingClientRect().bottom),H);await p.shot("sheet-full");
 {const look=()=>R.evaluate(()=>[document.querySelector("#sk header"),...document.querySelectorAll("#skx,#skq,#sku,#skw button")].map(e=>{const c=getComputedStyle(e),r=e.getBoundingClientRect();return [e.className==="on"?"":c.backgroundColor+c.color,r.x,r.y,r.width,r.height].join()}));const L=[];for(const k of [0,1,2]){await R.locator("#skw button").nth(k).tap();await p.pass(200);L.push((await look()).map(x=>x.split(",").slice(-4).join()).join("|"));A.equal(await R.$eval("#skw .on",e=>getComputedStyle(e).backgroundColor+getComputedStyle(e).color),"rgb(71, 103, 138)rgb(255, 255, 255)");A.equal(await R.locator("#skw .on").count(),1)}A.equal(L[1],L[0],"one head for all three");A.equal(L[2],L[0])}
 await chgOn(R);await p.pass(300);await p.blank();{const b=await R.locator('#skk [data-k="0"]').boundingBox();A.ok(H-b.y-b.height>=22&&H-b.y-b.height<40,"keys above the bar: "+(H-b.y-b.height))}await p.shot("sheet-full-keys");
 // the button beside 復原: the tabs come back with 速記 still there, and go again; what stands on the sheet stays the same
 {const put=()=>R.$$eval("#sk header>*,.kc",e=>e.map(e=>{const r=e.getBoundingClientRect();return [r.left,r.width].join()}).join("|")),was=await put();await R.tap("#skm");await p.until(()=>p.isVisible("#bar"),"tabs");A.equal(await R.isVisible("#sk"),true);A.equal(await R.getAttribute("#skm","aria-pressed"),"false");await p.pass(300);A.equal(await put(),was);await p.shot("sheet-tabs");
  await p.tab0("MVM");await p.pass(300);await p.tab0("貨架");await p.pass(300);A.equal(await R.isVisible("#sk"),true);A.equal(await p.isVisible("#bar"),true);await R.tap("#skm");await p.until(async()=>!await p.isVisible("#bar"),"whole again");A.equal(await top(),47)}
 for(const w of [360,375]){const v=p.viewportSize();await p.setViewportSize({width:w,height:v.height});await p.pass(300);A.ok(await R.evaluate(()=>{const B=[...document.querySelectorAll("#skx,#skq,#sku,#skm,#skw button")].map(e=>e.getBoundingClientRect());return B[1].width>=56&&B.every((b,i)=>b.right<=innerWidth-4&&(!i||b.left>=B[i-1].right&&Math.abs(b.top+b.height/2-B[1].top-B[1].height/2)<2))}),"one row at "+w);await p.shot("sheet-head-"+w);await p.setViewportSize(v)}
 // loaded anew: below the tabs again; locked: the bar is there with the card
 await p.reload();await p.pass(3000);await p.until(()=>p.f("rack.html"),"rack");R=p.f("rack.html");await R.waitForSelector("#sk:not([hidden])");await p.pass(500);A.equal(await p.isVisible("#bar"),true);A.equal(await R.getAttribute("#skm","aria-pressed"),"false");await R.tap("#skm");await p.until(async()=>!await p.isVisible("#bar"),"whole");
 await R.tap("#skx");await p.until(()=>p.isVisible("#bar"),"tabs again");A.ok(await p.isVisible('#tabs .on'));A.equal(await R.isVisible("#sk"),false);
 await R.tap("#skb");await p.until(async()=>!await p.isVisible("#bar"),"whole");await p.evaluate(()=>LOCK.shut());await p.until(()=>p.isVisible("#bar"),"locked");A.equal(await p.isVisible("#lk"),true);
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 改貨 after 清空清單: yesterday's goods are grey; a tap = still here with its 數量, moved and typed only where it changed; 沒變 for a whole pallet",async()=>{
 const g=locked(),N={"n:600001":"甲","n:600002":"乙","n:600003":"丙","n:600004":"丁","n:600005":"戊","n:600006":"己","n:600007":"庚"};
 const p=await sheetOf(g,phone,{...N,"c:311:A1":[["600001","2802",""],["600002","2803",""],["600003","2804",""]],"n:0311401":"1228","n:0311801":"600001,2802,10|600002,2803,20|600003,2804,30",
  "c:311:A2":[["600004","2805",""],["600005","2806",""],["600006","2807",""]],"n:0311402":"1228","n:0311802":"600004,2805,40|600005,2806,50|600006,2807,60",
  "c:311:B3":[["600007","2808",""],["600001","2901",""]],"n:0311503":"1228","n:0311903":"600007,2808,70|600001,2901,80","c:311:B4":[["600002","2809","5"]],"c:311:B5":[["600007","2811",""]],"n:0311505":"1228"}),R=p.R;
 await R.tap("#skb");await p.pass(300);await chgOn(R);await p.pass(300);A.equal(await R.isVisible("#mdim"),false);let n=0;
 const grey=()=>R.$$eval("#skg .kc.g",b=>b.map(x=>x.dataset.p.slice(4)+x.dataset.i.slice(-1)).sort().join()),tap=async(q,i)=>{n++;await p.kc("311:"+q,"60000"+i).tap()},to=async q=>{n++;await p.pl("311:"+q).tap()},type=async d=>{n+=d.length;await p.keys(...d)};
 A.equal(await grey(),"A11,A12,A13,A24,A25,A26,B31,B35,B37,B57".replace("B35,",""));A.match(await p.kc("311:A1","600002").textContent(),/2803.*20/);await p.shot("again-grey");
 // abc + def → aef + bcd: a has another 效期 and 數量, e c d another 數量, b f as they were
 await tap("A1",1);A.equal(await p.at("311:A1"),"01/2802/10,02/2803/,03/2804/");await R.locator("#skl .f").first().tap();n++;await type("290111");
 await tap("A2",5);await to("A1");await type("51");await tap("A2",6);await to("A1");await p.shot("again-moved");
 await tap("A1",2);await to("A2");await tap("A1",3);await to("A2");await type("31");await tap("A2",4);await type("41");await p.keys("go");await p.pass(200);
 A.equal(await p.at("311:A1"),"01/2901/11,05/2806/51,06/2807/60");A.equal(await p.at("311:A2"),"04/2805/41,02/2803/20,03/2804/31");A.ok(n<=30,"taps: "+n);
 A.equal(await grey(),"B31,B37,B57");const num=q=>p.pl("311:"+q).textContent();A.deepEqual([await num("A1"),await num("A2"),await num("B4")],["","","B4"],"no number until one is written");
 // A1 is what lies in B2 today, and A2 lies where it was
 await to("A1");await p.keys("B","2","go");await p.pass(200);A.equal(await p.at("311:B2"),"01/2901/11,05/2806/51,06/2807/60");A.equal(await num("B2"),"B2");await to("A2");await p.keys("A","2","go");await p.pass(200);A.equal(await num("A2"),"A2");for(const k of ["n:0311401","n:0311801","n:0311402","n:0311802","n:0311502"])A.equal(await p.val(k),null,k);await p.shot("again-done");
 // the tap, the way and the 數量 of one product are one step
 await R.tap("#sku");await p.pass(500);await R.tap("#sku");await p.pass(500);
 // 沒變: the whole pallet, then the next grey one; what never had a note keeps no 數量
 await to("B3");A.match(await R.textContent("#skl"),/沒變/);await p.shot("again-same");await R.tap("#skl .same");await p.pass(200);A.equal(await p.at("311:B3"),"07/2808/70,01/2901/80");A.equal(await p.val("n:0311503"),null);A.equal(await grey(),"B57");A.equal(await R.$eval("#skg .kp.sel [data-pl]",e=>e.dataset.pl),"311:B5");
 await R.tap("#sku");await p.pass(500);A.equal(await p.at("311:B3"),"07/2808/,01/2901/");A.equal(await grey(),"B31,B37,B57");await R.tap("#sku");await p.pass(500);A.equal(await grey(),"B57");
 await to("B4");A.doesNotMatch(await R.textContent("#skl"),/沒變/);await to("B4");await tap("B5",7);await p.keys("9","go");await p.pass(200);A.equal(await p.at("311:B5"),"07/2811/9");A.equal(await grey(),"");A.equal(await p.at("311:B4"),"02/2809/5");
 // moved and wiped as one step each; back again
 await tap("B3",7);await to("B4");await p.pass(100);A.equal(await p.at("311:B4"),"02/2809/5,07/2808/70");await to("B4");A.match(await R.textContent("#skl"),/B4/);A.equal(await p.at("311:B4"),"02/2809/5,07/2808/70","a number tapped next is a pallet, nothing moves");
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 改貨 after days away asks once whether all is to be checked; then every pallet is grey with its 數量",async()=>{
 const g=locked(),day=864e5,p=await sheetOf(g,phone,{...GOODS,"c:311:A1":[["600001","2804","30"]],"c:205:B2":[["600002","2811","5"]]},4*day),R=p.R;
 const Q=R;await Q.tap("#skb");await p.pass(300);await chgOn(Q);await Q.waitForSelector("#mdim:not([hidden])");A.match(await Q.innerText("#mdim"),/全部核對[\s\S]*3 天沒動過/);await p.shot("again-away");
 await Q.locator("#mn button").first().tap();await p.pass(300);A.equal(await Q.locator("#skg .kc.g").count(),2);A.equal(await p.at("311:A1"),"01/2804/30");
 await Q.locator('[data-pl="311:A1"]').tap();await Q.tap("#skl .same");await p.pass(200);A.equal(await Q.locator("#skg .kc.g").count(),1);A.equal(await p.at("311:A1"),"01/2804/30");
 await plain(Q);await chgOn(Q);await p.pass(300);A.equal(await Q.isVisible("#mdim"),false,"once");
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 速記: 補: a tap on a pallet's number rings it as 補 on 貨架 does, again takes it off; a product only changes its colour",async()=>{
 const g=locked(),p=await sheetOf(g,phone,{...GOODS,"c:311:A1":[["600001","2804","30"],["600002","2811","5"]],"c:311:A2":[["600003","2807","9"],["600005","2808","3"]],"c:205:B2":[["600004","2809","2"]],"m:work:600002":"s"}),R=p.R;await R.tap("#skb");await p.pass(300);
 A.equal(await R.locator("#skn button").count(),3);await p.pen(2);A.doesNotMatch(await R.innerText("#sk"),/排法/);{const w=await R.$$eval("#skn button",b=>b.map(x=>x.offsetWidth));A.ok(w[0]>=46&&w[2]>=46,String(w))}
 const ring=()=>R.$$eval("#skg .dwn",e=>e.map(x=>x.dataset.pl).join());A.equal(await ring(),"");
 // something 待補 on it: that is what is restocked
 await p.pl("311:A1").tap();await p.pass(300);A.equal(await R.isVisible("#mdim"),false);A.equal(await ring(),"311:A1");await p.shot("sheet-ring");await p.pl("311:A1").tap();await p.pass(300);A.equal(await ring(),"");
 await R.tap("#sku");await p.pass(500);A.equal(await ring(),"311:A1","復原");await R.tap("#sku");await p.pass(500);A.equal(await ring(),"");
 // nothing on it is marked: not asked, it only comes down
 const col=()=>R.$$eval("#skg .kc",e=>e.map(x=>+x.classList.contains("r")+2*x.classList.contains("y")).join("")),c0=await col();
 await p.pl("311:A2").tap();await p.pass(300);A.equal(await R.isVisible("#mdim"),false);A.equal(await ring(),"311:A2");A.deepEqual(await p.val("p:work:311:A2"),["00000"]);
 await p.pl("311:A2").tap();await p.pass(300);A.equal(await ring(),"");await p.pl("311:A2").tap();await p.pass(300);A.equal(await ring(),"311:A2");A.equal(await col(),c0,"no colour changes");
 // a product leaves the ring alone: red and black again
 for(let k=0;k<3;k++){await p.kc("311:A2","600003").tap();await p.pass(400);if(await R.isVisible("#mdim"))await R.locator('#mn button:text-is("保留")').tap();A.equal(await ring(),"311:A2",String(k))}
 await R.tap("#skx");await p.pass(500);A.equal(await R.locator('.c[data-pos="311:A2"]').evaluate(e=>e.classList.contains("dn")),true);A.match(await R.innerText("#list"),/丙鈣/);
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 速記 in 打勾: with neither button lit nothing changes; ✓♾ only ticks; red, yellow, black one tap each; a tap between two does nothing",async()=>{
 const g=locked(),p=await sheetOf(g,phone,{...GOODS,"c:311:A1":[["600001","2804","30"],["600002","2811","5"]],"c:311:A2":[["600003","2807","9"],["600001","2901","4"]],"c:000:A1":[["600004","2809",""]],"p:work:000:A1":1}),R=p.R;await R.tap("#skb");await p.pass(300);
 const lit=()=>R.$$eval("#skw button",b=>b.map(x=>+x.classList.contains("on")).join("")),kv=()=>p.evaluate(()=>JSON.stringify(Object.entries(JSON.parse(localStorage.getItem("rack-v1")).kv).filter(x=>x[1].v!=null).map(([k,x])=>[k,x.v]).sort())),was=await kv();
 const col=(q="311:A1",i="600001")=>p.kc(q,i).evaluate(e=>e.classList.contains("r")?"r":e.classList.contains("y")?"y":""),ring=()=>R.$$eval("#skg .dwn",e=>e.map(x=>x.dataset.pl).join()),hold=async l=>{const b=await l.boundingBox(),c=await p.context().newCDPSession(p),T=(t,q)=>c.send("Input.dispatchTouchEvent",{type:t,touchPoints:q});await T("touchStart",[{x:b.x+10,y:b.y+20}]);await p.pass(600);await T("touchEnd",[]);await p.pass(400)};
 // only looking: product, number, held, 復原, and what is found has no ＋
 A.equal(await lit(),"000");await p.shot("pen-none");await p.kc("311:A1","600001").tap();await p.pl("311:A1").tap();await hold(p.kc("311:A1","600002"));A.equal(await R.isVisible("#vdim"),false);A.equal(await R.isVisible("#mdim"),false);A.equal(await R.isDisabled("#sku"),true);
 await R.fill("#skq","600001");A.equal(await R.locator("#skr .l").count()>0||(await R.innerText("#skr")).length>0,true);A.equal(await R.locator("#skr .a").count(),0);await R.fill("#skq","");await R.tap("#sku");A.equal(await kv(),was,"nothing changed");A.equal(await R.isVisible("#skg"),true);
 // sizes on the phone: the three buttons, their distance from the names of the racks, products and numbers beside each other
 {const b=await R.evaluate(()=>{const q=s=>[...document.querySelectorAll(s)].map(e=>e.getBoundingClientRect()),w=q("#skw button"),n=q("#skn button"),h=["skx","skq","sku"].map(i=>document.getElementById(i).getBoundingClientRect());return {w:w.map(r=>[r.width,r.height,r.right]),order:[...h,...w].every((b,i,L)=>!i||b.left>=L[i-1].right-1&&Math.abs(b.top+b.height/2-h[1].top-h[1].height/2)<1),find:h[1].width,gap:Math.min(w[0].left-h[2].right+10,n[0].top-w[0].bottom+14),between:Math.min(w[1].left-w[0].right,w[2].left-w[1].right),kc:[[36,40]],pl:q("#skg .kp>i[data-pl]").map(r=>[r.width,r.height]),in:innerWidth}});
  for(const [w,h,x] of b.w)A.ok(w>=42&&h>=40&&x<=b.in,JSON.stringify(b.w));A.ok(b.order,"‹ 尋找 復原 ✓ 改 補, one row");A.ok(b.find>=60,"尋找 "+b.find);A.deepEqual(await R.$$eval("#skw button",b=>b.map(x=>x.textContent)),["","改","補"]);A.ok(b.gap>=16&&b.between>=8,b.gap+" "+b.between);for(const [w,h] of b.kc)A.ok(w>=36&&h>=40,"product "+w+"x"+h);for(const [w,h] of b.pl)A.ok(w>=26&&h>=40,"number "+w+"x"+h)}
 // ✓♾: products only
 await p.pen(0);A.equal(await lit(),"100");await p.shot("pen-tick");await p.pl("311:A1").tap();await p.pass(300);A.equal(await kv(),was);A.equal(await R.isVisible("#mdim"),false);
 await p.kc("311:A1","600001").tap();await p.pass(300);A.equal(await p.sign("311:A1","600001"),"✓");A.equal(await col(),"");await R.tap("#sku");await p.pass(500);A.equal(await p.sign("311:A1","600001"),"");
 // red and yellow: the other one goes out; never a ✓
 await p.pen(1);A.equal(await lit(),"001");for(const [w,h] of await R.$$eval("#skg .kc",e=>e.map(x=>[x.offsetWidth,x.offsetHeight])))A.ok(w>=33&&h>=40,"product "+w+"x"+h);
 {const b=await p.kc("311:A1","600001").boundingBox(),c=await p.kc("311:A1","600002").boundingBox();const k=await kv();await p.touchscreen.tap((b.x+b.width+c.x)/2,b.y+20);await p.touchscreen.tap(b.x+b.width/2,b.y);await p.pass(300);A.equal(await kv(),k,"between two")}
 const look=()=>p.kc("311:A1","600001").locator("b").evaluate(b=>{const c=getComputedStyle(b);return [c.color,c.backgroundColor].join()}),wide=()=>R.$$eval("#skg .kc",e=>e.map(b=>{const r=b.getBoundingClientRect();return [r.left,r.top,r.width].join()}).join(" ")),w0=await wide(),INK="rgb(17, 17, 17),";
 for(const x of ["r","y","","r"]){await p.kc("311:A1","600001").tap();await p.pass(400);A.equal(await col(),x);A.equal(await look(),INK+{r:"rgb(255, 196, 199)",y:"rgb(255, 227, 122)","":"rgba(0, 0, 0, 0)"}[x],"black on its colour");A.equal(await wide(),w0,"nothing moves");if(x==="r"){A.equal(await p.val("m:work:600001"),"u");A.equal(await ring(),"311:A1","its earliest pallet comes down, as on 貨架");await p.shot("pen-red")}if(x==="y"){A.equal(await p.val("m:work:600001"),"s");A.equal(await ring(),"");await p.shot("pen-yellow")}A.equal(await p.sign("311:A1","600001"),"")}
 // on a pallet that has the ring too, tapped quickly one after the other, near the edge of the name as well
 {await p.pen(2);await p.pl("311:A2").tap();await p.pass(300);await p.pen(1);const c=p.kc("311:A2","600003"),b=await c.boundingBox();for(const x of ["r","y","","r"]){await p.touchscreen.tap(b.x+(x?4:b.width-4),b.y+(x?5:35));A.equal(await col("311:A2","600003"),x);if(await R.isVisible("#mdim")){await R.locator('#mn button:text-is("保留")').tap()}A.match(await ring(),/311:A2/)}
  await p.kc("311:A2","600003").tap();await p.pass(300);await p.kc("311:A2","600003").tap();await p.pass(300);if(await R.isVisible("#mdim"))await R.locator('#mn button:text-is("保留")').tap();await p.pen(2);await p.pl("311:A2").tap();await p.pass(300);await p.pen(1)}
 // one step back, and again
 await p.kc("311:A1","600001").tap();await p.pass(400);A.equal(await col(),"y");await R.tap("#sku");await p.pass(500);A.equal(await col(),"r","復原");await R.tap("#sku");await p.pass(500);A.equal(await col(),"y","取消復原");
 // the lit one tapped again, another mode, and opening anew: nothing is lit
 await R.locator("#skw button").nth(2).tap();A.equal(await lit(),"000");const k=await kv();await p.kc("311:A1","600001").tap();await p.pass(300);A.equal(await kv(),k);
 await p.pen(1);const at=()=>R.$eval("#skg",e=>e.getBoundingClientRect().top),y=await at();const nm=()=>R.$$eval("#skn button",b=>b.map(x=>[x.getBoundingClientRect().left,x.offsetWidth].join()).join(" ")),n0=await nm();A.equal(await R.isVisible("#ska button"),false);await chgOn(R);await p.pass(200);A.equal(await at(),y,"nothing jumps");A.equal(await nm(),n0,"nor do the names");A.equal(await lit(),"010");A.equal(await R.isVisible("#ska button"),true);await p.pen(1);A.equal(await lit(),"001","from 改 straight to 補");A.equal(await R.isVisible("#ska button"),false);await chgOn(R);await plain(R);A.equal(await lit(),"000");
 await p.pen(0);await R.tap("#skx");await p.pass(300);await R.tap("#skb");await p.pass(300);A.equal(await lit(),"000");
 // 收發: restocked, only comes down, stays up
 await p.pen(1);await p.rack(2);A.equal(await col("000:A1","600004"),"r");for(const [c,o] of [["",1],["",0],["r",1],["",1]]){await p.kc("000:A1","600004").tap();await p.pass(400);A.equal(await col("000:A1","600004"),c);A.equal(await p.kc("000:A1","600004").evaluate(b=>b.classList.contains("o")),!!o,"ring")}
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 速記: a red line under what comes down from another pallet, the ground only where it comes down or nothing does; nothing moves",async()=>{
 const g=locked(),p=await sheetOf(g,phone,{...GOODS,"c:311:A1":[["600001","2801","5"],["600005","2809","5"]],"c:311:B5":[["600001","2809","5"],["600005","2809","5"]],"c:205:A3":[["600001","2811","5"]],"c:311:A5":[["600002","2809","5"]],"c:000:A21":[["600002","2812",""]],"c:311:A4":[["600003","2809","5"]],"c:311:C1":[["600004","2809","5"]],
  "p:work:000:A21":1,"m:work:600001":"u","m:work:600003":"n","m:work:600004":"s"}),R=p.R;
 if(await R.isVisible("#mdim"))await R.evaluate(()=>document.getElementById("mdim").click());
 const at=(q,i)=>p.kc(q,"60000"+i).evaluate(b=>["fr","r","y"].filter(c=>b.classList.contains(c)).join("")),box=()=>R.$$eval("#skg .kc",a=>a.map(b=>{const r=b.getBoundingClientRect();return [r.left,r.top,r.width,r.height].join()}).join(" ")),
  all=async o=>{for(const k in o)A.equal(await at(k.slice(0,-1),k.slice(-1)),o[k],k)},tap=async(q,i)=>{await p.kc(q,"60000"+i).tap();await p.pass(500);if(await R.isVisible("#mdim"))await R.evaluate(()=>document.getElementById("mdim").click())};
 await R.tap("#skb");await p.pass(300);
 await all({"311:A11":"r","311:A15":"","311:B51":"fr","311:B55":"","205:A31":"fr","311:A52":"fr","311:A43":"r","311:C14":"y","000:A212":"r"});await p.shot("sheet-line");
 // looked for: blue in every place, the ring still there, a dot on the other rack
 await tap("311:A1",1);A.equal(await p.kc("311:B5","600001").evaluate(b=>getComputedStyle(b).backgroundColor),"rgb(71, 103, 138)");A.equal(await R.$eval('[data-pl="311:A1"]',e=>e.matches(".dwn")),true);await p.shot("sheet-line-found");await p.blank();
 // 紅黃: every tap shows, and nothing moves
 await p.pen(1);const b0=await box();for(const x of ["y","","fr"]){await tap("311:B5",1);A.equal(await at("311:B5",1),x);A.equal(await box(),b0,"nothing moves")}
 for(const x of ["","fr"]){await tap("311:A5",2);A.equal(await at("311:A5",2),x);A.equal(await box(),b0)}
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": a pallet comes down though nothing on it is restocked: in 收發 and on a rack, by the circle in its window and in 速記; 取消 keeps it up",async()=>{
 const g=locked(),p=await sheetOf(g,phone,{...GOODS,"n:600006":"己鐵","c:000:A21":[["600001","2808",""]],"c:000:A31":[["600002","2809",""],["600003","2809",""]],"c:000:A41":[["600001","2901",""]],"c:311:A1":[["600004","2809","5"]],"c:311:A2":[["600005","2809","5"],["600006","2809","5"]],
  "p:work:000:A21":1,"p:work:000:A31":1,"p:work:000:A41":1,"m:work:600004":"u"}),R=p.R,all="000:A21,000:A31,000:A41";
 const down=()=>R.$$eval(".c.dn",a=>a.map(c=>c.dataset.pos).sort().join()),list=()=>R.$$eval("#list .l",a=>a.map(l=>(l.dataset.s==="o"?"*":"")+l.dataset.key.slice(-1)).sort().join("")),
  note=async()=>{for(let k=0;k<8;k++)await p.pass(700);return p.evaluate(()=>(JSON.parse(localStorage.getItem("worklist-v1")).note.match(/60000\d|甲葉黃素|乙魚油|丙鈣|丁維C|戊口罩|己鐵/g)||[]).filter((x,k,a)=>a.indexOf(x)===k).sort().join())},
  slip=async()=>{await R.tap("#slip");await p.pass(400);const s=await slipAt(R);await R.evaluate(()=>document.getElementById("sdim").click());await p.pass(700);return s},
  open=async q=>{await R.evaluate(q=>document.querySelector(`.rk[data-r="${q.slice(0,3)}"]`).click(),q);await p.pass(500);await R.tap(`.c[data-pos="${q}"]`);await p.pass(600);A.equal(await R.isVisible("#take"),true,q)},shut=async()=>{await R.evaluate(()=>document.getElementById("dim").click());await p.pass(500)},
  dot=async k=>{await R.locator("#bl .dt").nth(k).tap();await p.pass(500);A.equal(await R.isVisible("#mdim"),false,"nothing is asked")},dots=()=>R.$$eval("#bl .d",a=>a.map(d=>d.className.slice(2)||"-").join("")),take=()=>R.textContent("#take");
 A.equal(await down(),all+",311:A1");A.equal(await list(),"1234");
 // 收發, two goods: one off, then the other; the pallet stays, on 下貨單 too
 await open("000:A31");A.equal(await dots(),"uu");await dot(0);A.equal(await take(),"取消");await dot(await dots()==="-u"?1:0);A.equal(await dots(),"--");A.equal(await take(),"取消","still comes down");await p.shot("down-not-restocked");await shut();
 A.equal(await list(),"*2*314");A.ok((await slip()).includes("000:A31"));A.equal(await down(),all+",311:A1");A.ok(!/乙魚油|丙鈣/.test(await note()),"not in 工作清單");
 // one back on: only that one; 復原; what is put there anew is red by itself, the rest stays as it is
 await open("000:A31");await dot(0);A.deepEqual(await p.val("p:work:000:A31"),["600003"]);await R.tap("#undo2");await p.pass(500);A.deepEqual(await p.val("p:work:000:A31"),["00000"]);
 await R.fill("#fi","600006");await R.fill("#fe","2809");await R.tap("#fa");await p.pass(600);A.deepEqual(await p.val("p:work:000:A31"),["600002","600003"]);await R.tap("#undo2");await p.pass(500);
 // 取消 = it stays there, 下這板 = all of it
 await R.tap("#take");await p.pass(500);A.equal(await take(),"下這板");A.equal(await down(),"000:A21,000:A41,311:A1");A.equal(await list(),"14");await R.tap("#take");await p.pass(500);A.equal(await dots(),"uu");A.equal(await p.val("p:work:000:A31"),1);await shut();
 // the same product on two pallets: only this one
 await open("000:A21");await dot(0);A.equal(await take(),"取消");A.deepEqual(await p.val("p:work:000:A21"),["00000"]);A.equal(await p.val("p:work:000:A41"),1);await shut();A.ok((await list()).includes("1")&&!(await list()).includes("*1"));A.equal(await down(),all+",311:A1");await R.tap("#undo");await p.pass(500);
 // a rack: red → off leaves it coming down, its goods grey; 取消 sends it back
 await open("311:A1");await dot(0);A.equal(await dots(),"-");A.equal(await take(),"取消");A.equal(await p.val("m:work:600004"),null);await shut();A.ok((await list()).includes("*4"));A.ok((await slip()).includes("311:A1"));A.ok(!/丁維C/.test(await note()));
 await open("311:A1");await R.tap("#take");await p.pass(500);A.equal(await take(),"下這板");await shut();A.equal(await down(),all);A.ok(!(await list()).includes("4"));
 // 速記: 補 = restocked, only comes down, stays up; the other pallet with the same product is not touched, nothing moves
 await R.tap("#skb");await p.pass(300);await p.rack(2);const look=async(q,i)=>p.kc(q,i).evaluate(b=>(b.classList.contains("r")?"r":"-")+(b.classList.contains("o")?"o":"")),box=()=>R.$$eval('#skg .kc[data-p^="000"]',a=>a.map(b=>{const r=b.getBoundingClientRect();return [r.left,r.top,r.width].join()}).join(" ")),tap=async(q,i)=>{await p.kc(q,i).tap();await p.pass(400);A.equal(await R.isVisible("#mdim"),false)};
 await tap("000:A21","600001");A.equal(await look("000:A21","600001"),"ro","only looking");const b0=await box(),see=async(a,d,i="600001",q="000:A21")=>{await tap(q,i);A.equal(await look(q,i),a);A.equal(await look("000:A41","600001"),"ro");A.equal(await box(),b0,"nothing moves");A.equal(await down(),d)};
 await p.pen(1);await see("-o",all);await see("-","000:A31,000:A41");await p.shot("sheet-recv-ring");await see("ro",all);
 // two on a pallet: each its own colour, one ring for both
 await see("-o",all,"600002","000:A31");await see("ro",all,"600002","000:A31");await see("-o",all,"600002","000:A31");await see("-o",all,"600003","000:A31");await see("-","000:A21,000:A41","600003","000:A31");A.equal(await look("000:A31","600002"),"-");await R.tap("#sku");await p.pass(500);A.equal(await look("000:A31","600002")+await look("000:A31","600003"),"-o-o","復原");
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 筆記: the user's own text, on the server for the admin alone, untouched by 清空清單; 現場效期 stays, green in 打勾",async()=>{
 const g=locked(),ck=d=>String(d.getMonth()+1).padStart(2,"0")+String(d.getDate()).padStart(2,"0"),day=n=>ck(new Date(g.now()-n*864e5)),K=n=>`${String((600000+n)%6000).padStart(3,"0")}`,NOTE="n:0000700";
 const p=await sheetOf(g,phone,{...GOODS,"c:311:A1":[["600001","2804","30"],["600002","2811","5"]],"c:311:A2":[["600001","2901","4"]],"c:311:A3":[["600003","2807","9"],["600003","2809","8"]],[`p:work:${K(2)}:A0`]:{600002:["2801"]},[`p:work2:${K(2)}:A0`]:{600002:[day(5)]},[`p:work:${K(3)}:A0`]:{600003:["2706"]},[`p:work2:${K(3)}:A0`]:{600003:[day(0)]}}),R=p.R,floor=()=>p.evaluate(()=>JSON.stringify(Object.entries(JSON.parse(localStorage.getItem("rack-v1")).kv).filter(([k,x])=>/^p:work2?:\d+:[ABC]0/.test(k)&&x.v).sort())),was=await floor();
 await R.tap("#skb");await p.pass(300);const green=(q,i)=>p.kc(q,i).locator(".fl").allTextContents().then(x=>x.join()),text=()=>R.inputValue("#skf");
 A.equal(await R.isVisible("#skz"),false);await chgOn(R);await p.pass(200);{const z=await R.locator("#skz").boundingBox(),w=await R.locator("#ska").boundingBox();A.ok(z.width>=44&&z.height>=34&&z.x>=w.x+w.width-1,JSON.stringify([z,w]))}await p.shot("goods-door");await R.tap("#skz");await p.pass(200);A.equal(await R.isVisible("#skt"),true);A.equal(await R.isVisible("#skz"),false);await plain(R);await p.pass(200);A.equal(await R.isVisible("#skt"),false);A.equal(await R.locator("#skg .fl").count(),0,"only looking: names alone");await p.pen(0);A.equal(await green("311:A1","600002"),"2801");A.equal(await green("311:A3","600003"),"2706");A.equal(await p.sign("311:A3","600003"),"♾♾");await p.shot("floor-green-two");
 await p.kc("311:A1","600001").tap();await p.pass(300);A.equal(await green("311:A1","600001"),"");A.equal(await green("311:A2","600001"),"2804");await p.shot("floor-green");const now=await floor();
 // the lower half of 收發. Empty at first, and typed on the phone's keyboard: letters large enough that the iPhone does not zoom
 await p.pen(0);await p.rack(2);A.equal(await text(),"");{const b=await R.evaluate(()=>{const q=s=>document.querySelector(s).getBoundingClientRect(),g=q("#skg"),f=q("#skf"),t=q(".rt");return [f.top-g.top,g.height,f.bottom-g.bottom,f.left-g.left,f.width-g.width,t.bottom-f.top]});A.ok(Math.abs(b[0]/b[1]-.5)<.03&&Math.abs(b[2])<1&&Math.abs(b[3])<1&&Math.abs(b[4])<3&&Math.abs(b[5])<1,"lower half "+b)}A.equal(await R.isVisible("#skp"),false);await p.shot("notes-half");await R.tap("#skf");A.equal(await R.isVisible(".rt"),false,"the whole page while it is typed");await R.fill("#skf","訂 3 箱\n問小陳 | 效期=");A.equal(await R.$eval("#skf",e=>parseFloat(getComputedStyle(e).fontSize)>=16&&e.clientHeight>300),true);await p.pass(1500);await p.shot("notes");
 await p.until(()=>/訂 3 箱/.test(JSON.stringify(g.gs.lockedRack_(g.SP))),"on the server");A.equal(g.gs.rack_({op:"get",who:2}).kv[NOTE],undefined);A.match(g.gs.rack_({op:"get",who:1}).kv[NOTE][1],/訂 3 箱/);
 // 復原: the text before this typing, and back; typing goes on after another device has written on the racks
 A.equal(await R.isDisabled("#sku"),false);await R.tap("#sku");await p.pass(300);A.equal(await text(),"");A.match(await R.textContent("#sku"),/取消/);await R.tap("#sku");await p.pass(300);A.match(await text(),/^訂 3 箱\n問小陳/);
 await R.tap("#skf");await R.fill("#skf","訂 3 箱\n問小陳\n205");await p.rack(0);A.equal(await R.isVisible(".rt"),true);await p.rack(2);A.equal(await text(),"訂 3 箱\n問小陳\n205","left at once: kept");
 // found from here: shown on the racks
 await R.tap("#skq");await R.fill("#skq","丙鈣");A.equal(await R.locator("#skr .a").count(),0);await R.locator("#skr .r").first().tap();await p.pass(300);A.equal(await p.kc("311:A3","600003").evaluate(e=>e.classList.contains("hit")),true);
 A.equal(await floor(),now);A.notEqual(now,was);
 // the 速記 of old are moved into their column without it; there after opening anew
 await p.until(()=>/205/.test((g.gs.lockedRack_(g.SP).kv[NOTE]||[])[1]),"on the server");await p.go();await p.until(()=>p.f("rack.html"),"rack");await p.pass(3000);const Q=p.f("rack.html");await Q.tap("#skb");await Q.waitForSelector("#sk:not([hidden])");A.equal(await Q.inputValue("#skf"),"訂 3 箱\n問小陳\n205");
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 效期: a line for each pallet with 效期, 現場效期, 數量 and on how many pallets a product lies; a tap opens its window",async()=>{
 const g=locked(),p=await sheetOf(g,phone,{"n:600001":"甲葉黃素","n:600002":"乙魚油","n:600003":"丙鈣","c:311:A1":[["600001","2804","30"],["600002","2811","5"]],"c:311:A9":[["600003","2807","9"]],"c:311:C2":[["600001","2901","4"]],"c:205:B3":[["600001","2902","7"],["600003","2903","8"]],"c:000:A22":[["600002","2805",""]],"m:work:600003":"u"}),R=p.R;
 const line=q=>R.$eval(`.pn.on .xr[data-pos="${q}"]`,e=>[e.querySelector(".xn").textContent,...[...e.querySelectorAll(".xi")].map(x=>[x.querySelector("i").textContent,x.querySelector("b").textContent,...[...x.querySelectorAll("u,em")].map(y=>y.textContent),x.querySelector("span").lastChild.textContent].join("/"))].join(" ")),all=()=>p.evaluate(()=>JSON.stringify(Object.entries(JSON.parse(localStorage.getItem("rack-v1")).kv).filter(x=>x[1].v!=null).map(([k,x])=>[k,x.v]).sort())),was=await all();
 A.equal(await R.isVisible(".xl"),false);await R.tap("#ex");await p.pass(300);await p.shot("exp");A.equal(await R.isVisible(".pn.on .sw"),false);A.equal(await R.getAttribute("#ex","aria-pressed"),"true");
 A.ok(await R.$$eval(".pn.on .xr",a=>{const X=[[],[]];for(const r of a)r.querySelectorAll(".xi").forEach((x,k)=>{if(k<2){const s=x.querySelector("span"),t=document.createRange();t.selectNodeContents(s.lastChild);X[k].push(s.querySelector("em").getBoundingClientRect().left,t.getBoundingClientRect().left)}});return X.every(c=>Math.max(...c)-Math.min(...c)<1)}),"效期 and 數量 from one line");
 A.equal(await line("311:A1"),"1 3\n板/甲葉黃素/2804/30 2\n板/乙魚油/收發/2811/5");A.match(await line("311:A9"),/^9 2\n板\/丙鈣\//);A.deepEqual(await R.$$eval(".pn.on .xb",b=>b.map(x=>x.textContent)),["A","C"],"no level without goods");
 A.ok(await R.$$eval(".pn.on .xr",a=>a.every(e=>{const b=e.getBoundingClientRect();return b.height>=36&&b.left>=0&&b.right<=innerWidth})));
 A.ok(await R.evaluate(()=>{const B=[...document.querySelectorAll("#zk>button")].filter(e=>e.offsetWidth&&getComputedStyle(e).visibility==="visible").map(e=>e.getBoundingClientRect());return B[B.length-1].right>innerWidth-14}),"the buttons to the right");
 await R.tap('.xr[data-pos="311:A1"] .xi:nth-child(2)');await p.pass(300);A.equal((await R.innerText("#bt")).trim(),"311 A1");A.equal(await R.$eval("#bl .aim",e=>e.textContent),"乙魚油");await p.pass(300);await R.evaluate(()=>document.getElementById("dim").click());await p.pass(400);
 await R.tap('.rk[data-r="205"]');await p.pass(300);A.match(await line("205:B3"),/3\n板\/甲葉黃素\/2902\/7/);await R.tap('.rk[data-r="000"]');await p.pass(300);await p.shot("exp-recv");A.match(await line("000:A22"),/2\n板\/乙魚油\/2805\//);
 await R.fill("#find","600003");await found(p,R);await R.evaluate(()=>document.getElementById("vdim").click());await p.pass(300);A.ok(await R.$(".pn.on .xi.sel"));await clr(R);
 A.equal(await all(),was);await R.tap("#ex");await p.pass(300);A.equal(await R.isVisible(".pn.on .sw"),true);A.equal(await R.isVisible(".xl"),false);A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": the place in the head of a pallet's window is typed over: rack, place; a pallet that stands there changes places, 復原 brings both back",async()=>{
 const g=locked(),p=await sheetOf(g,phone,{"n:600001":"甲葉黃素","n:600002":"乙魚油","c:311:A1":[["600002","2811","1"]],"c:205:A18":[["600001","2903","30"]],"c:205:B2":[["600002","2811","5"]],"c:000:A22":[["600002","2805",""]]}),R=p.R,
  title=async()=>(await R.innerText("#bt")).trim(),c=q=>R.evaluate(q=>{const x=JSON.parse(localStorage.getItem("rack-v1")).kv["c:"+q];return x&&x.v?x.v.map(y=>y[0]).join():""},q),
  type=async(k,v,key="Enter")=>{if(!await R.locator("#bt input").count()){const b=await R.locator("#bt").boundingBox();await R.locator("#bt").tap({position:{x:k?b.width-8:8,y:b.height/2}})}A.equal(await R.evaluate(()=>[...document.querySelectorAll("#bt input")].indexOf(document.activeElement)),k);await R.locator("#bt input").nth(k).fill(v);if(key)await R.locator("#bt input").nth(k).press(key);await p.pass(500)};
 await R.tap('.rk[data-r="205"]');await R.tap("#ex");await p.pass(300);await R.tap('.xr[data-pos="205:A18"]');await p.pass(400);A.equal(await title(),"205 A18");
 await type(1,"A19");A.equal(await R.locator("#bt .bad").count(),2,"there is no A19");await p.shot("place");await R.locator("#bl").tap({position:{x:300,y:5}});await R.evaluate(()=>document.activeElement.blur());await p.pass(400);A.equal(await title(),"205 A18","as before");A.equal(await c("205:A18"),"600001");
 await type(1,"b5");A.equal(await title(),"205 B5");A.equal(await c("205:B5"),"600001");A.equal(await c("205:A18"),"");A.match(await R.innerText("#bl"),/甲葉黃素/);
 await R.tap("#undo2");await p.pass(500);A.equal(await title(),"205 A18");A.equal(await c("205:A18"),"600001");A.match(await R.innerText("#bl"),/甲葉黃素/);await R.tap("#undo2");await p.pass(500);A.equal(await title(),"205 B5");
 await type(1,"B2");A.equal(await title(),"205 B2");A.equal(await c("205:B2")+"/"+await c("205:B5"),"600001/600002","they change places");
 await type(0,"311");A.equal(await title(),"311 B2");A.equal(await c("311:B2"),"600001");await R.evaluate(()=>document.getElementById("dim").click());await p.pass(400);A.ok(await R.isVisible('.pn.on .xr[data-pos="311:B2"]'));
 // out of 收發: both, or all in the first field; left without Enter counts too
 await R.tap('.rk[data-r="000"]');await p.pass(300);await R.tap('.xr[data-pos="000:A22"]');await p.pass(400);await type(0,"205C3","");await R.evaluate(()=>document.activeElement.blur());await p.pass(500);A.equal(await title(),"205 C3");A.equal(await c("205:C3")+"/"+await c("000:A22"),"600002/");
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 尋找 in 速記 shows what fits below each other as their windows do, without one: places or 沒有, 現場效期, 補貨 待補; a place leads there",async()=>{
 const g=locked(),p=await sheetOf(g,phone,{"n:147001":"甲葉黃素","n:147002":"乙魚油","n:600003":"丙鈣","c:311:A1":[["600003","2811","1"]],"c:205:A18":[["147001","2904","120"],["147001","2906","504"]],"c:205:B2":[["147001","2901",""]]}),R=p.R,n=i=>R.locator(`.sr[data-i="${i}"]`),kv=k=>R.evaluate(k=>{const x=JSON.parse(localStorage.getItem("rack-v1")).kv[k];return x?x.v:null},k);
 await R.evaluate(()=>{if(document.getElementById("sk").hidden)document.getElementById("skb").click()});await p.pass(300);await R.tap("#skq");await R.fill("#skq","147");await p.pass(200);
 A.deepEqual(await R.$$eval(".sr",e=>e.map(x=>x.dataset.i)),["147001","147002"]);A.deepEqual(await n("147001").locator(".pp").allInnerTexts().then(a=>a.map(t=>t.replace(/\s+/g," ").trim())),["205 B2 2901","205 A18 2904 120 2906 504"]);A.match(await n("147002").innerText(),/沒有/);A.equal(await R.isVisible("#vdim"),false);
 await n("147001").locator(".qy input").first().fill("2811");await p.pass(300);A.match(await n("147001").innerText(),/盤）/);await R.evaluate(()=>document.activeElement.blur());await p.shot("find-cards");
 A.ok(await R.$$eval(".sr",e=>e.every(x=>x.scrollWidth<=innerWidth&&[...x.querySelectorAll("button,textarea,input")].every(b=>b.getBoundingClientRect().right<=innerWidth-8))));
 const w=n("147001").locator(".two button");await w.nth(1).tap();await p.pass(300);A.equal(await kv("m:work:147001"),"s");A.equal(await w.nth(1).getAttribute("aria-pressed"),"true");await w.nth(1).tap();await p.pass(300);A.equal(await w.nth(1).getAttribute("aria-pressed"),"false");
 // nowhere, and wanted: 缺貨, with its OD, as in its window
 const z=n("147002").locator(".two button");await z.first().tap();await p.pass(300);A.match(await n("147002").innerText(),/（缺貨）[^]*OD/);await z.first().tap();await p.pass(300);A.match(await n("147002").innerText(),/現場效期/);
 await R.press("#skq","Enter");A.equal(await R.locator(".sr").count(),2);await n("147001").locator(".pp").nth(1).tap();await p.pass(300);A.equal(await R.isVisible("#skr"),false);A.ok(await R.$('#skg .kp[data-q="205:A18"] .kc.hit'));
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 預計排面 and Layout: one tap opens a bay and chooses a product, on nothing = none; held it changes places; MVM 付費 光學 for one product or place, or the whole bay",async()=>{
 const g=locked(),p=await device(g,phone);for(const [i,n] of [["600001","甲"],["600002","乙"],["600003","丙"]])A.ok(g.post({action:"layout",op:"add",slot:"D5",item:i,name:n,token:g.tok}).ok);for(const [i,n] of [["600004","丁"],["600005","戊"]])A.ok(g.post({action:"layout",op:"add",slot:"G4",item:i,name:n,token:g.tok}).ok);
 A.ok(g.post({action:"layout",op:"pos",slot:"D5",pos:"排位 4 600001|600002|600003|",token:g.tok}).ok);A.ok(g.post({action:"layout",op:"flag",slot:"D5",flag:"MVM",token:g.tok}).ok);
 await p.go();await unlock(p);await p.tab("預計排面");await p.until(()=>p.f("layout.html"),"layout");const Y=p.f("layout.html");await Y.waitForSelector('.s[data-slot="D5"] .c');await p.pass(1500);
 const pos=b=>{const r=g.post({action:"layout",token:g.tok}),L=b?r.boards[b]:r.layout;return L},row=(s,b)=>(pos(b).find(x=>x[0]===s&&/^排位/.test(x[3]))||[])[3]||"",bay=(s,b)=>(pos(b).find(x=>x[0]===s&&!x[1]&&/^(MVM|付費|光學)$/.test(x[3]))||[])[3]||"",on=()=>Y.$$eval("#qt .on",e=>e.map(x=>x.textContent).join()),
  btn=async f=>{await Y.tap(`#qt button[data-f="${f}"]`);await p.pass(600)},cell=async i=>{await p.pass(600);await Y.tap(`#qs .c[data-i="${i}"]`);await p.pass(300)},saved=async(f,w)=>p.until(async()=>{await p.pass(300);return f()},w);
 await reach(p,Y,"D5");await Y.tap('.s[data-slot="D5"]');await p.pass(700);A.equal(await Y.isVisible("#quad"),true,"one tap");A.equal(await on(),"MVM");A.equal(await Y.isVisible("#ql"),false);
 await cell(1);A.match(await Y.innerText("#ql"),/600002\s*乙/);await p.shot("one-chosen");await btn("付費");await saved(()=>row("D5")==="排位 4 600001|600002|600003| ##600001=MVM|600002=付費|600003=MVM|@3=MVM"&&bay("D5")==="","one of them: "+row("D5"));A.equal(await on(),"付費");
 A.deepEqual(await Y.$$eval('.s[data-slot="D5"] .c',e=>e.map(x=>/f-\w+/.exec(x.className)[0])),["f-mvm","f-pay","f-mvm","f-mvm"]);
 // on nothing: none is chosen; an empty place can be 光學
 await Y.locator("#qp").tap({position:{x:3,y:3}});await p.pass(300);A.equal(await Y.locator("#qs .sel").count(),0);A.equal(await Y.isVisible("#ql"),false);A.equal(await on(),"");
 await cell(3);await btn("光學");await saved(()=>/@3=光學/.test(row("D5")),"光學");A.match(await Y.innerText('#qs .c[data-i="3"]'),/光學/);await p.shot("one-coloured");
 await p.pass(600);await holdTo(p,Y,'#qs .c[data-i="1"]','#qs .c[data-i="3"]');await saved(()=>row("D5").startsWith("排位 4 600001||600003|600002 ##")&&/@1=光學/.test(row("D5"))&&/600002=付費/.test(row("D5")),"held: "+row("D5"));
 A.equal(row("D5","lay"),"","Layout is on its own");await Y.locator("#qp").tap({position:{x:3,y:3}});await btn("MVM");await saved(()=>bay("D5")==="MVM"&&!/##/.test(row("D5")),"the whole bay again");await Y.tap("#qc");await p.pass(700);await p.shot("one-map");
 // two cards
 await reach(p,Y,"G4");await Y.tap('.s[data-slot="G4"]');await p.pass(700);await Y.locator("#ql li[data-q]").nth(1).tap();await btn("付費");await saved(()=>row("G4")==="排位 0 ##600005=付費"&&!bay("G4"),"a card: "+row("G4"));await p.shot("one-card");A.equal(await Y.locator('.s[data-slot="G4"] .p.f-pay').count(),1);
 await Y.locator("#ql li[data-q]").nth(1).locator(".x").tap();await Y.tap("#dy");await saved(()=>row("G4")==="排位 0","gone with its product");
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 現場效期 with 數量 beside each product on 預計排面, the same in 貨架; Code adds up 貨架 and 現場, in the page and the spreadsheet",async()=>{
 const g=locked();for(const [i,n] of [["600004","丁"],["600005","戊"]])A.ok(g.post({action:"layout",op:"add",slot:"G4",item:i,name:n,token:g.tok}).ok);
 const p=await sheetOf(g,phone,{"n:600004":"丁","n:600005":"戊","c:311:A1":[["600004","2904","120"],["600005","2811","5"]],"c:205:B2":[["600004","2906","500"],["600004","2904",""]],"c:000:A22":[["600005","2805",""]]}),R=p.R;await p.tab("預計排面");await p.until(()=>p.f("layout.html"),"layout");const Y=p.f("layout.html");await p.pass(2500);await Y.waitForSelector('.s[data-slot="G4"] .p');
 await reach(p,Y,"G4");await Y.tap('.s[data-slot="G4"]');await p.pass(700);await Y.waitForSelector(".fl");const row=i=>Y.locator(`.fl[data-fl="${i}"] input`),vals=i=>row(i).evaluateAll(e=>e.map(x=>x.value).join()),kvs=()=>R.evaluate(()=>JSON.parse(localStorage.getItem("rack-v1")).kv),
  floor=async i=>{const kv=await kvs(),of=t=>Object.keys(kv).filter(k=>k.startsWith(t)&&kv[k].v&&kv[k].v[i]).flatMap(k=>kv[k].v[i]);return of("p:work:").join()+"/"+of("p:work2:").slice(1).join()},type=async(i,n,v,key)=>{await row(i).nth(n).fill(v);if(key){await row(i).nth(n).press("Enter");await p.pass(500)}};
 const plus=i=>Y.locator(`.fl[data-fl="${i}"] .add`).tap();A.equal(await vals("600004"),"");await plus("600004");A.equal(await Y.evaluate(()=>document.activeElement.placeholder),"效期");await plus("600004");A.equal(await vals("600004"),",","one empty line at a time");await type("600004",0,"2904");A.equal(await Y.evaluate(()=>document.activeElement.placeholder),"數量","on to 數量");await type("600004",1,"24",1);await p.until(async()=>await vals("600004")==="2904,24","a new line: "+await vals("600004"));
 await type("600004",1,"25");await plus("600004");await type("600004",2,"2902");await type("600004",3,"6",1);A.equal(await vals("600004"),"2902,6,2904,25");A.equal(await floor("600004"),"2902,2904/2902=6,2904=25");await p.shot("floor");
 await type("600004",3,"30",1);A.equal(await floor("600004"),"2902,2904/2902=6,2904=30","one alone");await type("600004",1,"0",1);A.equal(await floor("600004"),"2904/2904=30","0 = gone");
 A.ok(await Y.$$eval("#quad input,#quad li",e=>e.filter(x=>x.offsetWidth).every(x=>x.getBoundingClientRect().right<=innerWidth)));await Y.tap("#qc");await p.pass(600);
 // in 貨架
 await p.tab("貨架");await p.pass(500);await R.fill("#find","600004");await p.until(async()=>{await p.pass(400);return R.isVisible("#vdim")},"its window");await p.pass(1500);{const q=R.locator("#vb .qy input").nth(1);A.equal(await q.inputValue(),"30");await p.shot("floor-rack");await q.fill("31");await q.press("Enter")}await p.pass(500);A.equal(await floor("600004"),"2904/2904=31");await R.evaluate(()=>document.getElementById("vdim").click());await p.pass(300);
 // Code
 await p.tab("Code");await p.until(()=>R.isVisible("#cd"),"Code");const table=()=>R.$$eval("#cd tbody tr",a=>a.map(r=>[...r.children].map(c=>c.textContent).join()));A.deepEqual(await table(),["600004,丁,🈶,2904,🈶",",,,2906,500","600005,戊,🈶,2805,🈶",",,,2811,5"]);await p.shot("code");
 await R.fill("#cd input","戊");A.equal((await table()).length,2);await R.fill("#cd input","");
 const sh=()=>{const s=g.ss.getSheetByName("Code");return s?s.getDataRange().getValues().map(r=>r.slice(0,5).join()):[]};await p.until(async()=>{await p.pass(1500);return sh()[1]==="600004,丁,🈶,2904,🈶"},"the same in the spreadsheet");A.deepEqual(sh().slice(0,5),["Item,商品名,總數,效期,數量",...await table()]);
 // every 數量 known: added up
 A.ok(g.post({action:"rack",op:"put",token:g.tok,d:Buffer.from(JSON.stringify({"c:205:B2":[g.now()+5000,[["600004","2906","500"],["600004","2904","10"]]]})).toString("base64")}).ok);A.deepEqual(sh().slice(1,3),["600004,丁,661,2904,161",",,,2906,500"]);await p.until(async()=>{await p.pass(10000);return (await table())[0]==="600004,丁,661,2904,161"},"sums");await p.shot("code-sum");
 await p.tab("貨架");await p.until(async()=>!await R.isVisible("#cd"),"貨架 again");A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": the 管理者 starts 貨架 with 速記, others with the racks; the same buttons in every view, right under the rack",async()=>{
 const kv={"n:600001":"甲葉黃素","c:311:A1":[["600001","2801","5"]]};for(let n=1;n<=18;n++)for(const l of "ABC")kv[`c:205:${l}${n}`]=[1,2,3,4,5,6,7,8].map(k=>["60000"+k,"280"+k,"5"]);for(let k=1;k<=8;k++){kv["n:60000"+k]="品"+k;kv["m:work:60000"+k]="u"}
 const g=locked(),p=await sheetOf(g,phone,kv),R=p.R,row=()=>R.evaluate(()=>{const b=e=>document.getElementById(e).getBoundingClientRect();return getComputedStyle(document.getElementById("zk")).position==="static"&&(!b("grid").height||Math.abs(b("zk").top-b("grid").bottom)<4)&&Math.abs(b("zk").bottom-b("zone").top)<4&&[...document.querySelectorAll("#zk button")].filter(e=>e.offsetWidth).map(e=>e.textContent).join()}),all="速記,直式,橫式,縮排,OTC,下貨單";
 await R.tap('.rk[data-r="205"]');await p.pass(300);A.equal(await row(),all);await R.tap("#ex");await p.pass(400);A.ok(await R.evaluate(()=>document.getElementById("sc").scrollHeight>2*innerHeight));A.equal(await row(),all);await p.shot("row-foot");
 for(const b of ["#otc","#ey","#otc","#ex","#otc","#tight"]){await R.tap(b);await p.pass(400);A.equal((await row()).replace("展開","縮排"),all,b)}A.equal(await R.getAttribute("#ex","aria-pressed"),"false");A.equal(await R.getAttribute("#tight","aria-pressed"),"true");await R.tap("#tight");await R.tap("#ex");await R.tap("#ex");
 // anew: 速記 by itself, the racks behind it as ever; put away it stays away until the next time
 await p.goto(SITE);await p.waitForSelector("#tabs",{state:"attached"});await p.until(async()=>{await p.pass(200);return await p.f("rack.html").isVisible("#sk")},"速記");const Q=p.f("rack.html");A.equal(await Q.getAttribute("#ex","aria-pressed"),"false");await Q.tap("#skx");await p.waitForSelector("#bar");await p.tab0("MVM");await p.tab0("Code");await p.until(()=>Q.isVisible("#cd"),"Code");await p.tab0("貨架");await p.pass(300);A.equal(await Q.isVisible("#sk"),false);
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 直效期: the same upright beside 效期, one or the other; every name whole, slid to what is found, a tap opens the window",async()=>{
 const g=locked(),kv={"n:600001":"甲葉黃素","n:600002":"虎標頸肩舒","n:600003":"六個字的品名"};for(const n of [1,3,4,6,9,10,11,12,17])kv["c:205:A"+n]=[["600001","2804","30"],["600002","2811","120"]];Object.assign(kv,{"c:205:B3":[["600003","2902","1200"]],"c:205:C17":[["600003","2903","8"]],"c:311:A2":[["600001","2805","6"]],"c:000:A22":[["600002","2805",""]],"c:000:A21":[["600001","2806",""]],"m:work:600003":"u"});
 const p=await sheetOf(g,phone,kv),R=p.R,all=()=>p.evaluate(()=>JSON.stringify(Object.entries(JSON.parse(localStorage.getItem("rack-v1")).kv).filter(x=>x[1].v!=null).map(([k,x])=>[k,x.v]).sort())),was=await all(),on=()=>R.$$eval("#ex,#ey",b=>b.sort((x,y)=>x.id<y.id?-1:1).map(x=>x.getAttribute("aria-pressed")).join());
 await R.tap('.rk[data-r="205"]');await R.tap("#ex");await p.pass(300);A.equal(await on(),"true,false");await R.tap("#ey");await p.pass(300);A.equal(await on(),"false,true");await p.shot("tall");
 A.equal(await R.isVisible(".pn.on .sw"),false);A.deepEqual(await R.$$eval(".pn.on .xw>.xv0",e=>e.map(x=>x.textContent)),["A","B","C"]);
 A.deepEqual(await R.$eval('.pn.on .xr[data-pos="205:A1"] .xi',e=>[...e.children].map(x=>x.textContent)),["11\n板","甲葉黃素","收發","280430"]);
 A.deepEqual(await R.$$eval(".pn.on .xb b",e=>e.map(x=>x.textContent).join()),"1,3,4,6,9,10,11,12,17,3,17");
 A.ok(await R.evaluate(()=>{const b=e=>e.getBoundingClientRect(),X=document.querySelector(".pn.on .xl"),H=[...X.querySelectorAll(".xb b")],C=[...X.querySelectorAll(".xr")];return C.every((c,i)=>Math.abs(b(H[i]).left+b(H[i]).right-b(c).left-b(c).right)<3)&&[...X.querySelectorAll(".xi b,.xi span")].every(e=>e.scrollWidth<=e.clientWidth+1)&&X.scrollWidth>X.clientWidth&&document.getElementById("sc").scrollWidth<=innerWidth}),"numbers above their pallets, nothing cut, only the rack slides");
 // found far to the right: slid there, and it stays there when the window is closed
 await R.fill("#find","600003");await found(p,R);await R.evaluate(()=>document.getElementById("vdim").click());await p.pass(300);A.ok(await R.$$eval(".pn.on .xi.sel",e=>e.some(x=>{const r=x.getBoundingClientRect();return r.left>=18&&r.right<=innerWidth})));await clr(R);
 await R.evaluate(()=>{document.querySelector(".pn.on .xl").scrollLeft=9999});const at=await R.$eval(".pn.on .xl",e=>e.scrollLeft);A.ok(at>100);await R.tap('.pn.on .xr[data-pos="205:A17"] .xi:nth-child(2)');await p.pass(300);A.equal((await R.innerText("#bt")).trim(),"205 A17");A.equal(await R.$eval("#bl .aim",e=>e.textContent),"虎標頸肩舒");await p.pass(300);await R.evaluate(()=>document.getElementById("dim").click());await p.pass(400);A.equal(await R.$eval(".pn.on .xl",e=>e.scrollLeft),at);
 await R.tap('.rk[data-r="000"]');await p.pass(300);await p.shot("tall-recv");A.deepEqual(await R.$$eval(".pn.on .xr",a=>a.map(e=>[!!e.querySelector(".xn").textContent,e.getBoundingClientRect().right<=innerWidth])),[[true,true],[true,true]]);
 for(const w of [360,375]){const v=p.viewportSize();await p.setViewportSize({width:w,height:v.height});await R.tap('.rk[data-r="205"]');await p.pass(300);A.ok(await R.evaluate(()=>{const B=[...document.querySelectorAll("#zk>*")].map(e=>e.getBoundingClientRect()).filter(b=>b.width);return B.every((b,i)=>b.right<=innerWidth-4&&b.height<40&&(!i||b.left>=B[i-1].right+1))}),"one row at "+w+await R.$$eval("#zk>*",e=>e.map(x=>x.textContent+Math.round(x.getBoundingClientRect().left)+"-"+Math.round(x.getBoundingClientRect().right)).join(" ")));if(w===360)await p.shot("tall-360");await p.setViewportSize(v)}
 A.equal(await all(),was);A.equal(await p.evaluate(()=>localStorage.getItem("rack-exl")),null,"not kept");await R.tap("#ey");await p.pass(300);A.equal(await on(),"false,false");A.equal(await R.isVisible(".pn.on .sw"),true);A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 縮排: only what holds something, each level under its own numbers; 展開 brings the rack back as it was",async()=>{
 const g=locked(),kv={};for(let k=1;k<10;k++)kv["n:70000"+k]="品名"+k;const L=(...K)=>K.map(k=>["70000"+k,"28"+String(k).padStart(2,"0"),String(k*12)]);
 for(const n of [1,3,4,9,10,11,14,17])kv["c:205:A"+n]=L(n%8+1,(n+2)%8+1);for(const n of [3,6,18])kv["c:205:B"+n]=L(1,2,3,4,5);kv["c:205:A17"]=L(9);kv["c:205:C12"]=L(6);kv["c:311:A2"]=L(7);kv["c:311:C5"]=L(8);kv["m:work:700007"]="u";
 const p=await sheetOf(g,phone,kv),R=p.R;await R.tap('.rk[data-r="205"]');await p.pass(400);
 const see=()=>R.evaluate(()=>{const G=document.querySelector(".pn.on .g"),b=e=>e.getBoundingClientRect(),C=[...G.querySelectorAll(".c")].filter(c=>c.offsetWidth),H=[...G.querySelectorAll(".h")].filter(h=>h.offsetWidth);
  return {at:C.map(c=>c.dataset.pos.slice(4)).join(),named:C.every(c=>H.some(h=>h.textContent===c.dataset.pos.slice(5)&&Math.abs((b(h).left+b(h).right-b(c).left-b(c).right)/2)<1&&b(h).bottom<=b(c).top+4)),n:H.length,heavy:H.every(h=>+getComputedStyle(h).fontWeight>=800),whole:H.every(h=>h.scrollWidth<=h.clientWidth),lv:[...G.querySelectorAll(".lv")].filter(e=>e.offsetWidth).map(e=>e.textContent).join(),posts:[...G.querySelectorAll(".pr")].filter(e=>e.offsetWidth).length,over:H.some(h=>C.some(c=>b(h).bottom>b(c).top+1&&b(h).top<b(c).bottom-1&&b(h).left<b(c).right&&b(h).right>b(c).left)),h:b(G).height,w:G.offsetWidth,left:G.parentNode.scrollLeft}});
 const kept=()=>p.evaluate(()=>JSON.stringify(Object.entries(JSON.parse(localStorage.getItem("rack-v1")).kv).filter(x=>x[1].v!=null).map(([k,x])=>[k,x.v]).sort())),was=await kept(),a=await see();
 A.equal(a.at.split(",").length,54);A.equal(a.n,18);A.equal(a.lv,"A,B,C");A.equal(await R.innerText("#tight"),"縮排");
 await R.tap("#tight");await p.pass(400);const b=await see();A.equal(b.at,"A1,A3,A4,A9,A10,A11,A14,A17,B3,B6,B18,C12");A.ok(b.named,"every pallet right under its number");A.equal(b.n,12);A.ok(b.heavy&&b.whole&&!b.over,JSON.stringify(b));A.equal(b.lv,"A,B,C");A.equal(b.posts,0);A.ok(b.w<a.w);A.equal(await R.innerText("#tight"),"展開");await p.shot("tight");
 // a pallet opens as always; one that is emptied is gone, and is there again when something is put on it
 await R.tap('.c[data-pos="205:C12"]');await p.pass(400);A.match(await R.innerText("#bt"),/205 C12/);await R.evaluate(()=>document.getElementById("dim").click());await p.pass(500);A.equal(await R.isVisible("#dim"),false);
 let n=0;const put=o=>p.evaluate(([o,t])=>{const s=JSON.parse(localStorage.getItem("rack-v1"));for(const k in o)s.kv[k]={t,v:o[k]};s.rev=t;localStorage.setItem("rack-v1",JSON.stringify(s));localStorage.setItem("rack-v1-rev",String(t));document.querySelector('iframe[src*="rack"]').contentWindow.dispatchEvent(new StorageEvent("storage",{key:"rack-v1-rev"}))},[o,g.now()+ ++n]);
 await put({"c:205:C12":null});await p.until(async()=>(await see()).lv==="A,B","an empty level is gone");await put({"c:205:C12":L(6)});await p.until(async()=>(await see()).at===b.at,"back again");A.equal(await kept(),was);
 // found while it is tight: slid to the pallet, whatever its number is
 await R.fill("#find","700009");await found(p,R);await p.pass(500);A.ok(await R.$eval('.c[data-pos="205:A17"]',c=>{const r=c.getBoundingClientRect();return c.classList.contains("hit")&&r.left>=0&&r.right<=innerWidth}),"in view");await p.shot("tight-found");await clr(R);await p.pass(300);
 await R.tap('.rk[data-r="311"]');await p.pass(400);A.equal((await see()).at,"A2,C5");await p.shot("tight-311");await R.tap('.rk[data-r="000"]');await p.pass(400);A.equal(await R.isDisabled("#tight"),true);await R.tap("#otc");await p.pass(500);await R.tap("#ey");await p.pass(500);A.equal(await R.isVisible(".pn.on .xt"),true,"from OTC to the racks, upright");await R.tap("#ey");
 for(const w of [360,375]){const v=p.viewportSize();await p.setViewportSize({width:w,height:v.height});await R.tap('.rk[data-r="205"]');await p.pass(400);A.ok(await R.evaluate(()=>{const B=[...document.querySelectorAll("#zk>*")].map(e=>e.getBoundingClientRect()).filter(b=>b.width);return B.every((b,i)=>b.right<=innerWidth-4&&Math.abs(b.top+b.height/2-B[1].top-B[1].height/2)<2&&(i<3||b.left>=B[i-1].right+2))}),"one row at "+w);if(w===360)await p.shot("tight-360");await p.setViewportSize(v)}
 await R.tap('.rk[data-r="205"]');await p.pass(300);await R.tap("#tight");await p.pass(400);const c=await see();A.deepEqual({...c,left:0},{...a,left:0},"exactly as before");A.equal(await kept(),was);A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 速記 only looking: number and 速記 alone, a pallet on one line; a tapped product is marked on every rack, on the tabs too, and nothing changes; with ✓♾ eight on a line and the same pallet stays at the top",async()=>{
 const g=locked(),W=["B6B12","NM綜","銀男","小善","善女","克Zn","新","善男","28D","咀C","膠生","口"],I=k=>String(600101+k),kv={};W.forEach((w,k)=>{kv["n:"+I(k)]="品"+w;});kv["n:0010701"]="600101=B6B12";W.forEach((w,k)=>kv[`n:0001${7}${String(k+1).padStart(2,"0")}`]=I(k)+"="+w);delete kv["n:0010701"];
 const L=(...K)=>K.map((k,j)=>[I(k),"28"+String(j%12+1).padStart(2,"0"),String([108,48,60,72,170,252,24,1080][j%8])]);
 Object.assign(kv,{"c:311:A1":L(...W.keys()),"c:311:B2":L(1,2,6,11),"c:205:B14":L(2,3,4,5,6,7),"c:205:A3":L(9,6,3,11,8,2,10,4),"c:000:A21":L(6)});for(let n=4;n<19;n++)kv["c:205:C"+n]=L(n%12,(n+3)%12);
 const p=await sheetOf(g,phone,kv),R=p.R;await R.tap("#skb");await p.pass(600);if(p.viewportSize().width!==375){await p.setViewportSize({width:375,height:700});await p.pass(400)}
 const all=()=>p.evaluate(()=>JSON.stringify(Object.entries(JSON.parse(localStorage.getItem("rack-v1")).kv).filter(x=>x[1].v!=null).map(([k,x])=>[k,x.v]).sort())),was=await all(),rows=q=>R.$$eval(`.kp[data-q="${q}"] .kl`,e=>e.map(x=>x.children.length).join()),size=k=>R.$eval(`#skg section:nth-child(${k})`,e=>parseFloat(getComputedStyle(e.querySelector(".kc b")).fontSize)),has=()=>R.$$eval("#skn .has",e=>e.map(x=>x.textContent).join()),hit=()=>R.$$eval("#skg .hit",e=>e.map(x=>x.dataset.p).sort().join());
 const inside=()=>R.$$eval("#skg section",S=>S.every(s=>[...s.querySelectorAll(".kc")].every(b=>b.getBoundingClientRect().right<=s.getBoundingClientRect().right+.5)));
 A.equal(await R.locator("#skg .ex").count(),0);A.equal(await R.textContent('.kp[data-q="205:B14"]'),"B14銀男小善善女克Zn新善男");await p.until(async()=>await rows("311:A1")==="12","twelve on one line");A.ok(await inside());A.ok(await size(1)>=12.5,"311 "+await size(1));A.equal(await size(2),17);await p.shot("look-long");
 // the letters of one pallet are close to each other and to its number, the next pallet is well apart; in every mode
 const gaps=()=>R.$eval("#skg section:nth-child(2)",s=>{const K=[...s.querySelectorAll(".kp")].map(k=>{const t=[...k.querySelectorAll(".kc b")].map(b=>{const r=document.createRange();r.selectNodeContents(b);const q=r.getBoundingClientRect();return [q.left,q.right,q.top]}),n=k.firstChild,r=document.createRange();r.selectNodeContents(n);const q=r.getBoundingClientRect();return {t,n:[q.left,q.right,q.top]}});let nr=0,pr=0,far=1e9;
  K.forEach((k,j)=>{nr=Math.max(nr,k.t[0][0]-k.n[1]);k.t.forEach((x,i)=>{if(i&&Math.abs(x[2]-k.t[i-1][2])<9)pr=Math.max(pr,x[0]-k.t[i-1][1])});const m=K[j+1];if(m&&Math.abs(m.n[2]-k.n[2])<9)far=Math.min(far,m.n[0]-k.t[k.t.length-1][1])});return [nr,pr,far].map(Math.round)});
 {const [n,q,far]=await gaps();A.ok(n<=17&&q<=8&&far>=20,[n,q,far].join());
  // with 紅黃 lit the sheet stands exactly as before; the goods and the second column begin at one place each
  const where=()=>R.$$eval("#skg .kp>i,#skg .kc",e=>e.map(x=>{const r=x.getBoundingClientRect();return [r.left,r.top,r.width].map(v=>Math.round(v*2)/2).join()}).join(" ")),a=await where();await p.pen(1);await p.pass(200);A.equal(await where(),a,"the same with 補");await R.locator("#skw button").nth(2).tap();await p.pass(200)}
 const straight=async w=>{for(const [sec,X,N] of await R.$$eval("#skg section",S=>S.filter(s=>s.querySelector(".kp>i")).map((s,k)=>{const l=s.getBoundingClientRect().left,K=[...s.querySelectorAll(".kp")];return [k,[...new Set(K.map(e=>Math.round(e.getBoundingClientRect().left-l)))],[...new Set(K.filter(e=>e.querySelector(".kc")).map(e=>Math.round(e.querySelector(".kc").getBoundingClientRect().left-e.getBoundingClientRect().left)))]]}))){A.ok(X.length<=2,w+sec+" columns "+X);A.equal(N.length,1,w+sec+" goods "+N)}};await straight("look");
 await p.kc("311:B2",I(6)).tap();await p.pass(200);A.equal(await hit(),"000:A21,205:A3,205:B14,"+(await hit()).split(",").slice(3).join());A.equal(await has(),"311,205,收發");await p.shot("look-marked");
 await p.blank();A.equal(await hit(),"");A.equal(await has(),"");await p.kc("311:B2",I(1)).tap();await p.pass(200);A.equal(await has(),"311,205");await p.blank();A.equal(await hit(),"");A.equal(await all(),was);
 // 效期 and 數量: eight on the line, the same size for the whole rack; the pallet at the top stays there
 await p.rack(1);A.equal(await rows("205:A3"),"8");await R.$eval("#skg section:nth-child(2)",s=>{const e=s.querySelector('[data-q="205:C15"]');s.scrollTop+=e.getBoundingClientRect().top-s.getBoundingClientRect().top});await p.pass(300);const at=()=>R.$eval('[data-q="205:C15"]',e=>Math.round(e.getBoundingClientRect().top)),y=await at();
 await p.pen(0);await p.pass(300);if(await R.$eval("#skg section:nth-child(2)",s=>s.scrollTop<s.scrollHeight-s.clientHeight-2))A.ok(Math.abs(await at()-y)<=2,"stays "+y+" "+await at());await R.$eval("#skg section:nth-child(2)",s=>s.scrollTop=0);await p.pass(300);A.equal(await rows("205:A3"),"8");A.equal(await rows("205:B14"),"6");A.ok(await size(2)>=13,"205 "+await size(2));A.ok(await inside());await straight("dated");await p.shot("tick-eight");console.log(phone,"sizes",await size(1),await size(2));
 {const b=await R.evaluate(()=>[...document.querySelectorAll("#skg section:nth-child(2) .kc")].map(e=>{const r=e.getBoundingClientRect(),q=s=>{const x=e.querySelector(s);return x&&x.getBoundingClientRect()},n=q("b"),d=q(".ex");return [r.width,r.height,d.bottom<=n.top+3&&Math.abs(d.right-r.right)<6]}));for(const [w,h,over] of b)A.ok(w>=29&&h>=40&&over,w+"x"+h+" "+over)}
 A.equal(await rows("311:A1"),"8,4");
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 速記 in two columns: short pallets side by side, a long one alone on its line; red rings change nothing",async()=>{
 const g=locked(),kv={},A0="甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉".split(""),I=k=>String(600201+k);A0.forEach((w,k)=>{kv["n:"+I(k)]="品"+w;kv["n:00027"+String(k+1).padStart(2,"0")]=I(k)+"="+w});kv["n:0002721"]="600221=甲乙丙";kv["n:600221"]="長名";kv["n:0002722"]="600222=EXYF";kv["n:600222"]="英文";
 const L=(...K)=>K.map(k=>[I(k),"2811","9"]);Object.assign(kv,{"c:311:A1":L(20),"c:311:B1":L(0),"c:311:C1":L(21,20),"c:311:A2":L(1),"c:311:B2":L(20,2,21,3,4,5),"c:311:C2":L(6,7,8,9,21,20),"c:311:A3":L(10),"c:311:B3":L(11,12,13,14,15,16),"c:311:C3":L(21,20),"c:311:A4":L(17,18,19,21,20),"c:311:B4":L(10),"c:311:A5":L(21),"c:311:B5":L(21,5,6),"c:311:A6":L(7),"c:311:B6":L(8,9,1,2,3),"p:work:311:A1":1,"p:work:311:C3":1});
 const p=await sheetOf(g,phone,kv),R=p.R;await p.setViewportSize({width:375,height:700});await R.tap("#skb");await p.pass(600);await p.shot("two-look");
 const at=()=>R.$$eval("#skg section:first-child .kp",e=>e.map(x=>{const r=x.getBoundingClientRect();return [x.dataset.q.slice(4),Math.round(r.left),Math.round(r.top)]})),P=Object.fromEntries((await at()).map(x=>[x[0],x]));A.equal(P.A1[2],P.B1[2]);A.equal(P.B1[1],P.A2[1]);A.ok(P.B1[1]>P.A1[1]+150);A.equal(P.C2[1],P.A1[1]);A.ok(Object.values(P).every(x=>x[0]==="C2"||x[2]!==P.C2[2]),"C2 alone");
 const a=JSON.stringify(await at());await p.pen(1);await p.pass(200);A.equal(JSON.stringify(await at()),a);await p.shot("two-colours");await p.pen(0);await p.pass(300);await p.shot("two-tick");await chgOn(R);await p.pass(300);await p.shot("two-chg");await p.rack(2);await p.shot("two-recv");
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 改貨: a place that is keyed takes the racks along: another one is a tap beside it, or on the tabs, and the place stays",async()=>{
 const g=locked(),p=await sheetOf(g,phone,{...GOODS,"r:204":1,"c:311:A1":[["600001","2804","30"]],"c:205:A4":[["600004","3005","72"],["600002","2811","5"]],"c:205:B2":[["600003","2807","9"]]}),R=p.R,rk=()=>R.$$eval("#skl .rk",e=>e.map(x=>x.textContent+(x.classList.contains("on")?"*":"")).join()),to=async t=>{await R.locator("#skl .rk",{hasText:t}).tap();await p.pass(300)},tab=()=>R.textContent("#skn .on");
 if(p.viewportSize().width!==375)await p.setViewportSize({width:375,height:700});await R.tap("#skb");await p.pass(300);await chgOn(R);await p.rack(1);
 // as in the user's recording: Fe on 205 A4, C 3 keyed; 311 is a tap beside it
 await p.kc("205:A4","600004").tap();A.equal(await rk(),"");A.equal(await R.isVisible("#skl .new"),true);await p.keys("C","3");A.equal(await rk(),"311,205 C3*,收發,204");await p.shot("where-205");
 {const b=await R.$$eval("#skl .rk",e=>e.map(x=>{const r=x.getBoundingClientRect();return [r.left,r.right,r.height]}));b.forEach(([l,x,h],k)=>{A.ok(x-l>=44&&h>=40&&x<=375,JSON.stringify(b));if(k)A.ok(l-b[k-1][1]>=4,"apart")})}
 await to("311");A.equal(await rk(),"311 C3*,205,收發,204");A.equal(await tab(),"311");A.equal(await R.isVisible("#skk"),true);await p.shot("where-311");
 // by the tabs and by 收發 and back: still C3; a place the rack does not have is red and → does nothing
 await p.rack(2);A.equal(await rk(),"311,205,收發*,204");await p.keys("back");await p.rack(3);A.equal(await rk(),"311,205,收發,204 C3*");await p.keys("back","1","8");A.equal(await rk(),"311,205,收發,204 C18*");await to("311");A.equal(await R.locator("#skl .rk.bad").count(),1);await p.keys("go");A.equal(await p.at("205:A4"),"04/3005/72,02/2811/5");await p.keys("back","back","3");
 await p.keys("go");await p.pass(300);A.equal(await p.at("311:C3"),"04/3005/72");A.equal(await p.at("205:A4"),"02/2811/5");A.equal(await tab(),"311");A.equal(await rk(),"");await R.tap("#sku");await p.pass(500);A.equal(await p.at("205:A4"),"04/3005/72,02/2811/5","復原");A.equal(await p.at("311:C3"),"");
 // a whole pallet the same way
 await p.rack(1);await p.pl("205:B2").tap();A.equal(await rk(),"");await p.keys("B","7");await to("311");await p.keys("go");await p.pass(300);A.equal(await p.at("311:B7"),"03/2807/9");A.equal(await p.at("205:B2"),"");
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 速記: what is marked stays marked and where it is when ✓ 改 補 are tapped; tapped again = the window of its pallet",async()=>{
 const g=locked(),kv={...GOODS};for(let n=1;n<=18;n++)for(const l of "ABC")kv[`c:205:${l}${n}`]=[["60000"+(n%4+1),"28"+String(n%12+1).padStart(2,"0"),String(n)],["600005","2901","7"]];kv["c:311:A1"]=[["600001","2804","30"]];
 const p=await sheetOf(g,phone,kv),R=p.R;await R.tap("#skb");await p.pass(300);await p.rack(1);await R.$eval("#skg section:nth-child(2)",s=>{s.scrollTop=400});await new Promise(r=>setTimeout(r,200));await p.pass(400);   // a tap while it rolls is none
 const q=await R.$$eval("#skg section:nth-child(2) .kp",a=>a.find(e=>e.getBoundingClientRect().top>330).dataset.q),i=await R.$eval(`.kp[data-q="${q}"] .kc`,e=>e.dataset.i),top=()=>p.kc(q,i).evaluate(e=>e.getBoundingClientRect().top),on=()=>p.kc(q,i).evaluate(e=>e.classList.contains("hit"));
 await p.kc(q,i).tap();await p.pass(300);const y=await top();A.ok(await on());
 for(const [k,w] of [[0,"✓"],[2,"補"],[1,"改"],[0,"✓ from 改"],[0,"off"]]){await R.locator("#skw button").nth(k).tap();await p.pass(300);A.ok(await on(),w+" marked");A.ok(Math.abs(await top()-y)<=22,w+" stays "+y+" "+await top());if(k===0)await p.shot("marked-tick")}
 A.equal(await R.locator("#skw .on").count(),0);await p.pass(300);await p.kc(q,i).tap();await p.pass(300);A.equal((await R.innerText("#bt")).trim(),q.replace(":"," "));A.equal(await R.$$eval("#bl .aim",a=>a.length),1);await p.shot("marked-window");
 await R.evaluate(()=>document.getElementById("dim").click());await p.pass(300);A.ok(await on(),"and back");await p.blank();A.equal(await R.locator("#skg .hit").count(),0);
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": a pallet's window comes down again when the phone pushes the page up for its keyboard: its place, the fields and 新增 in sight",async()=>{
 const g=locked(),N=[1,2,3,4,5,6].map(k=>["60000"+k,"2804","3"+k]),p=await sheetOf(g,phone,{...GOODS,"n:600006":"己","c:205:B6":N,"c:311:A1":[["600001","2804","30"]]}),R=p.R,H=await p.evaluate(()=>innerHeight);
 const keys=(h,o)=>p.evaluate(([h,o])=>{const v=window.realVV=window.realVV||visualViewport;Object.defineProperty(window,"visualViewport",{configurable:true,value:h?{height:h,offsetTop:o}:v});v.dispatchEvent(new Event("resize"));v.dispatchEvent(new Event("scroll"))},[h,o]);
 const seen=async(h,o,w)=>{const f=await p.$eval("#rack",e=>e.getBoundingClientRect().top),B=await R.evaluate(()=>["bt","fi","fe","fa"].map(i=>{const b=document.getElementById(i).getBoundingClientRect();return [i,b.top,b.bottom]}));for(const [i,t,b] of B)A.ok(t+f>=o&&b+f<=o+h,w+" "+i+" "+(t+f)+"-"+(b+f)+" in "+o+"-"+(o+h))};
 await R.tap("#skb");await p.pass(300);await chgOn(R);await p.rack(1);await p.pl("205:B6").tap();await p.keys("new");await p.pass(200);A.equal((await R.innerText("#bt")).trim(),"205 B6");const was=await R.$eval("#dim .box",e=>e.getBoundingClientRect().top);
 for(const o of [240,90,0]){await keys(H-336,o);await p.pass(100);await seen(H-336,o,"速記 "+o);if(o===240)await p.shot("keys-pushed")}
 await keys(0);await p.pass(100);A.equal(await R.$eval("#dim .box",e=>e.getBoundingClientRect().top),was,"where it was");await R.evaluate(()=>document.getElementById("dim").click());await R.tap("#skx");await p.pass(400);
 await R.tap('.rk[data-r="205"]');await p.pass(300);await R.evaluate(()=>openBox("205:B6")).catch(()=>{});if(!await R.isVisible("#dim"))await R.tap('.c[data-pos="205:B6"]');await p.pass(300);await R.tap("#fi");await keys(H-336,200);await p.pass(100);await seen(H-336,200,"貨架");await keys(0);
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 改貨: another rack typed by its number, before A B C or after it; one or two digits stay a place on this rack",async()=>{
 const g=locked(),p=await sheetOf(g,phone,{...GOODS,"r:204":1,"c:311:A4":[["600001","2804","30"],["600002","2811","5"]],"c:205:B12":[["600003","2807","9"]],"c:000:A21":[["600004","2809",""]]}),R=p.R,tab=()=>R.textContent("#skn .on"),line=()=>R.textContent("#skl");
 await R.tap("#skb");await p.pass(300);await chgOn(R);await p.pl("311:A4").tap();
 await p.keys("2","0");A.match(await line(),/→20/);await p.shot("rack-half");await p.keys("go");A.equal(await p.at("311:A4"),"01/2804/30,02/2811/5","half a number is no place");await p.keys("5");await p.pass(200);A.equal(await tab(),"205");A.match(await line(),/205/);await p.shot("rack-typed");
 await p.keys("A","1","go");await p.pass(200);A.equal(await p.at("205:A1"),"01/2804/30,02/2811/5");A.equal(await p.at("311:A4"),"");
 // 205 B12 → 311: a place after it; then 10 to 18 on the own rack, no rack in between
 await p.pl("205:B12").tap();await p.keys("3","1","1","C","2","go");await p.pass(200);A.equal(await p.at("311:C2"),"03/2807/9");A.equal(await tab(),"311");
 await p.rack(1);await p.pl("205:A1").tap();await p.keys("1","8");A.match(await line(),/A18/);await p.keys("go");await p.pass(200);A.equal(await p.at("205:A18"),"01/2804/30,02/2811/5");
 // back takes a digit; a product: A first, as digits are its 數量
 await p.pl("205:A18").tap();await p.keys("2","0","back","back","7","go");await p.pass(200);A.equal(await p.at("205:A7"),"01/2804/30,02/2811/5");
 await p.kc("205:A7","600002").tap();await p.keys("B","2","0","4","9","go");await p.pass(200);A.equal(await p.at("204:B9"),"02/2811/5");A.equal(await tab(),"204");await p.blank();
 // out of 收發 as well
 await p.rack(2);await p.kc("000:A21","600004").tap();await p.rack(0);await p.keys("C","8","go");await p.pass(300);A.equal(await p.at("311:C8"),"04/2809/");
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 改貨: after 清空清單 the pallets that came down have no number; written, 沒變, or wiped by hand; a wiped one is in nobody's way",async()=>{
 const g=locked(),p=await sheetOf(g,phone,{...GOODS,"c:311:A1":[["600001","2804",""],["600002","2811",""]],"n:0311401":"1229","n:0311801":"600001,2804,30|600002,2811,5","c:311:B1":[["600003","2807","9"]],"c:205:A3":[["600004","2809","2"]],"c:205:B4":[["600005","2901","7"]]}),R=p.R,num=q=>p.pl(q).textContent();
 await R.tap("#skb");await p.pass(300);A.equal(await num("311:A1"),"");A.equal(await num("311:B1"),"B1");await p.shot("no-number");await chgOn(R);await p.pass(300);
 // another pallet into the place it had: that is the pallet of A1 now, and no 重複
 await p.pl("311:B1").tap();await p.keys("A","1");A.doesNotMatch(await R.textContent("#skl"),/重複/);await p.keys("go");await p.pass(300);A.equal(await p.at("311:A1"),"03/2807/9");A.equal(await p.at("311:A41"),"01/2804/,02/2811/");A.equal(await num("311:A1")+"|"+await num("311:A41"),"A1|");A.equal(await R.locator("#skg .du").count(),0);A.equal(await R.locator("#skg .kc.g").count(),2);await p.shot("no-number-beside");
 // its number written: the goods stay grey, they are still to be seen
 await p.pl("311:A41").tap();await p.keys("B","1","go");await p.pass(300);A.equal(await num("311:B1"),"B1");A.equal(await p.at("311:B1"),"01/2804/,02/2811/");A.equal(await R.locator("#skg .kc.g").count(),2);await p.pl("311:B1").tap();await R.tap("#skl .same");await p.pass(200);A.equal(await p.at("311:B1"),"01/2804/30,02/2811/5");A.equal(await R.locator("#skg .kc.g").count(),0);
 // 擦掉: the number, its goods stay as they are, light blue on 貨架; 復原; again = the goods
 await p.rack(1);await p.pl("205:A3").tap();await p.keys("wipe");await p.pass(300);A.equal(await num("205:A3"),"");A.equal(await p.at("205:A3"),"04/2809/2");A.equal(await R.locator("#skg .kc.g").count(),0);await p.shot("number-wiped");
 await R.tap("#sku");await p.pass(500);A.equal(await num("205:A3"),"A3");await R.tap("#sku");await p.pass(500);A.equal(await num("205:A3"),"");
 await R.tap("#skx");await p.pass(400);await R.tap('.rk[data-r="205"]');await p.pass(300);A.equal(await R.locator('.c[data-pos="205:A3"]').evaluate(e=>e.classList.contains("qb")),true);await R.tap("#skb");await p.pass(300);await chgOn(R);
 await p.pl("205:A3").tap();await p.keys("C","9","go");await p.pass(300);A.equal(await p.at("205:C9"),"04/2809/2");A.equal(await num("205:C9"),"C9");A.equal(await p.val("n:0205609"),null);
 await p.pl("205:B4").tap();await p.keys("wipe","wipe");await p.pass(300);A.equal(await p.at("205:B4"),"");
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 改貨: ＋ beside the racks adds one; what is chosen goes to the rack that is turned to",async()=>{
 const g=locked(),p=await sheetOf(g,phone,{...GOODS,"c:311:A1":[["600001","2804","30"],["600002","2811","5"]],"c:205:A3":[["600004","2809","2"]]}),R=p.R,tabs=()=>R.$$eval("#skn button",b=>b.map(x=>x.textContent).join());await R.tap("#skb");await p.pass(300);A.equal(await R.isVisible("#ska"),false,"not while looking");
 await chgOn(R);await p.pass(200);{const b=await R.evaluate(()=>[document.querySelector("#skn").getBoundingClientRect().right,...["left","right","height"].map(k=>document.querySelector("#ska button").getBoundingClientRect()[k]),innerWidth]);A.ok(b[1]>=b[0]-1&&b[2]<=b[4]&&b[3]>=34,String(b))}
 await R.tap("#ska button");await R.type("#ska input","204");await p.pass(300);A.equal(await tabs(),"311,205,收發,204");A.equal(await p.val("r:204"),1);A.equal(await R.textContent("#skn .on"),"204");await p.shot("rack-added");
 // the first product there: a tap on nothing, the place, the product
 await p.blank();await p.keys("B","1","2","go");await p.put("204 B12","600005","07","8");A.equal(await R.textContent("#skn .on"),"204");A.equal(await p.at("204:B12"),"05/2807/8/1".replace("2807",(await p.at("204:B12")).split("/")[1]));
 // a product, its 數量 typed, and a pallet: turned to another rack they stay chosen
 await p.rack(0);await p.kc("311:A1","600002").tap();await p.keys("7");await p.rack(3);A.match(await R.textContent("#skl"),/乙魚油.*→.*204/);A.equal(await R.isVisible("#skk"),true);await p.shot("carry-on");await p.keys("B","1","2","go");await p.pass(300);A.match(await p.at("204:B12"),/,02\/2811\/7$/);A.equal(await p.at("311:A1"),"01/2804/30");await R.tap("#sku");await p.pass(500);A.equal(await p.at("311:A1"),"01/2804/30,02/2811/5","one step");
 await p.rack(0);await p.pl("311:A1").tap();await p.rack(1);await p.keys("C","1","8","go");await p.pass(300);A.equal(await p.at("205:C18"),"01/2804/30,02/2811/5");A.equal(await p.at("311:A1"),"");
 // back on its own rack: its fields again
 await p.kc("205:A3","600004").tap();await p.rack(0);A.equal(await R.locator("#skl .f").count(),0);await p.rack(1);A.equal(await R.locator("#skl .f").count(),2);await p.blank();
 // in 收發 what is added lies there at once; an empty rack goes with a tap on its name
 await p.rack(2);if(!await R.isVisible("#skk"))await p.blank();await p.keys("new");await R.waitForSelector("#dim:not([hidden])");await R.fill("#fi","600003");await R.tap("#fa");await p.pass(200);await R.evaluate(()=>document.getElementById("dim").click());await p.pass(300);A.equal(await p.at("000:A1"),"03//");
 await R.tap("#ska button");await R.type("#ska input","299");await p.pass(300);await R.locator("#skn .on").tap();await R.waitForSelector("#mdim:not([hidden])");await R.tap("#mn button");await p.pass(300);A.equal(await tabs(),"311,205,收發,204");
 await R.tap("#skx");await p.pass(500);A.match(await R.textContent("#chips"),/204/);
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 速記 with the Apps Script from before its column: kept with the racks, a number cannot be changed",async()=>{
 const g=locked(),post=g.post;g.post=q=>q.action==="items"?{ok:false,error:"不支援的動作"}:post(q);
 const p=await sheetOf(g,phone,{...GOODS,"c:311:A1":[["600001","2802","30"]]}),R=p.R;await R.tap("#skb");await p.pass(500);await chgOn(R);await R.tap("#skz");await p.pass(500);
 await R.locator('#skt>div[data-i="600001"] button').nth(0).tap();await R.locator("#skt>div:not(.new) input").fill("葉");await R.locator("#skt>div:not(.new) input").evaluate(e=>e.blur());await p.pass(500);A.equal(await p.val("n:0000701"),"600001=葉");
 // a file with 速記: fills in what is blank, and nothing else changes
 {const was=await p.at("311:A1");await R.setInputFiles("#file",{name:"s.txt",mimeType:"text/plain",buffer:Buffer.from(JSON.stringify({app:"costco-short",short:{600001:"別",600002:"魚",1600002:"丑"}}))});await R.waitForSelector("#mdim:not([hidden])");A.match(await R.innerText("#mdim"),/放進 2 個/);await R.tap("#mn button");A.equal(await p.at("311:A1"),was);A.equal(await p.val("n:0000701"),"600001=葉");A.equal(await p.val("n:0000702"),"600002=魚|1600002=丑")}
 A.equal(await R.locator('#skt>div[data-i="600001"] button').nth(2).isDisabled(),true);
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 速記 改貨: 數量, 效期, 擦掉, moving, whole pallets; A B C and the digits on one keypad; 重複 keeps both; 復原",async()=>{
 const g=locked(),p=await sheetOf(g,phone,{...GOODS,"c:311:A1":[["600001","2804","30"],["600002","2811","5"]],"c:311:A2":[["600003","2807","9"]],"c:205:A3":[["600004","2809","2"]],"n:0311101":"1228","m:work:600002":"u"}),R=p.R;
 await R.tap("#skb");await p.pass(300);await chgOn(R);await p.pass(200);await p.blank();A.equal(await R.isVisible("#skk"),true);
 {const k=await R.$$eval("#skp button",b=>b.map(x=>{const r=x.getBoundingClientRect();return [x.dataset.k,r.width,r.height,r.right<=innerWidth&&r.bottom<=innerHeight]}));for(const [n,w,h,inn] of k){A.ok(inn,n);A.ok(w>=50&&h>=40,n+" "+w+"x"+h)}A.equal(k.map(x=>x[0]).sort().join(),"0,1,2,3,4,5,6,7,8,9,A,B,C,back,go,new,wipe")}
 await p.kc("311:A1","600001").tap();await p.keys("4","5");await p.shot("sheet-change");{const b=await R.evaluate(()=>["#skl .nm","#skl .f","#skl .f:last-child","#skl .new","#skl .kx"].map(q=>{const r=document.querySelector(q).getBoundingClientRect();return [r.left,r.right,r.top]}));A.ok(b[1][0]-b[0][1]<=8&&b[3][0]>b[2][1]&&b[4][0]-b[3][1]>=8&&b[4][1]<=p.viewportSize().width&&Math.abs(b[3][2]-b[1][2])<3,JSON.stringify(b))}await p.keys("go");await p.pass(200);A.equal(await p.at("311:A1"),"01/2804/45,02/2811/5");
 // 效期: a wrong one is not kept, a month alone is
 await p.kc("311:A1","600001").tap();await R.locator("#skl .f").first().tap();await p.keys("2","9","1","3","go");A.equal(await R.locator("#skl .bad").count(),1);await p.keys("back","2","6","go");await p.pass(200);A.equal(await p.at("311:A1"),"01/2912/6,02/2811/5");
 await R.tap("#sku");await p.pass(500);A.equal(await p.at("311:A1"),"01/2804/45,02/2811/5","one step for both");await R.tap("#sku");await p.pass(500);A.equal(await p.at("311:A1"),"01/2912/6,02/2811/5");
 // 擦掉, and back; a product to another pallet with a tap on its number; by keys to an empty place of the other rack
 await p.kc("311:A1","600001").tap();await p.keys("wipe");await p.pass(200);A.equal(await p.at("311:A1"),"02/2811/5");await R.tap("#sku");await p.pass(500);A.equal(await p.at("311:A1"),"01/2912/6,02/2811/5");
 await p.kc("311:A1","600001").tap();await p.pl("311:A2").tap();await p.pass(200);A.equal(await p.at("311:A2"),"03/2807/9,01/2912/6");A.equal(await p.at("311:A1"),"02/2811/5");
 await p.kc("311:A2","600001").tap();await p.keys("7");await p.rack(1);await p.keys("C","1","8","go");await p.pass(200);A.equal(await p.at("205:C18"),"01/2912/7");A.equal(await p.at("311:A2"),"03/2807/9");await R.tap("#sku");await p.pass(500);A.equal(await p.at("311:A2"),"03/2807/9,01/2912/6","the number and the move are one step");await p.rack(0);
 // a whole pallet into a taken place: both stay, both are pallets on the lists, its frame goes along
 await p.pl("311:A1").tap();await p.keys("A","2");A.match(await R.textContent("#skl"),/重複/);await p.keys("go");await p.pass(200);A.equal(await p.at("311:A1"),"");A.equal(await p.at("311:A2"),"03/2807/9,01/2912/6");A.equal(await p.at("311:A42"),"02/2811/5");A.equal(await p.val("n:0311142"),"1228");
 A.equal(await R.locator("#skg .du").count(),2);A.equal(await p.pl("311:A42").evaluate(e=>e.classList.contains("dwn")),true);await p.shot("sheet-twice");
 await R.tap("#skx");await p.pass(300);A.equal(await R.locator('.c[data-pos="311:A2"]').evaluate(e=>e.classList.contains("tw")),true);await R.tap('.c[data-pos="311:A2"]');await p.pass(500);A.equal(await R.textContent("#twin"),"重複 1/2");await R.tap("#twin");await p.pass(300);A.match(await R.innerText("#bl"),/乙魚油/);await p.shot("twin-window");await R.evaluate(()=>document.getElementById("dim").click());await p.pass(500);
 await R.tap("#slip");await p.pass(500);{const s=await R.innerText("#sdim");A.match(s,/乙魚油\s*311\s*A2/)}await R.evaluate(()=>document.getElementById("sdim").click());await p.pass(4000);
 await R.fill("#find","600002");A.match(await found(p,R),/乙魚油[\s\S]*311 A2/);await clr(R);
 // the server has both; with the first one gone the other is the pallet of that place
 await p.until(()=>/c:311:A42/.test(JSON.stringify(g.gs.lockedRack_(g.SP))),"on the server");
 await R.tap("#skb");await p.pass(300);await chgOn(R);await p.pl("311:A2").tap();await p.keys("wipe");await p.pass(200);A.equal(await p.at("311:A2"),"03/2807/9,01/2912/6","the number first");A.equal(await p.pl("311:A2").textContent(),"");A.equal(await R.locator("#skg .du").count(),0);await p.keys("wipe");await p.pass(200);A.equal(await p.at("311:A2"),"02/2811/5");A.equal(await p.at("311:A42"),"");A.equal(await p.val("n:0311102"),"1228");A.equal(await R.locator("#skg .du").count(),0);
 await R.tap("#sku");await p.pass(500);A.equal(await p.at("311:A42"),"02/2811/5");await p.pl("311:A2").tap();await R.tap("#skl .same");await p.pass(200);A.equal(await p.at("311:A2"),"03/2807/9,01/2912/6");
 await p.pl("311:A42").tap();await p.rack(1);await p.keys("B","5","go");await p.pass(200);A.equal(await p.at("205:B5"),"02/2811/5");await p.rack(0);A.equal(await R.locator("#skg .du").count(),0);
 // added in the window of the pallet that is chosen, or of a place that is keyed; 尋找 only finds
 await p.pl("311:A2").tap();await p.keys("new");await p.put("311 A2","600005","07","8");A.equal(await p.at("311:A2"),"03/2807/9,01/2912/6,05/2807/8/1");
 await R.tap("#sku");await p.pass(500);A.equal(await p.at("311:A2"),"03/2807/9,01/2912/6","adding is one step");
 await R.fill("#skq","口罩");A.equal(await R.locator("#skr .sr").count(),1);await R.tap("#sku");await p.blank();await p.keys("C","4","go");await p.put("311 C4","600005");A.equal(await p.at("311:C4"),"05//");
 // into 收發: restocked by itself, as ever
 await p.pl("311:C4").tap();await p.rack(2);await p.keys("go");await p.pass(200);A.equal(await p.at("000:A1"),"05//");A.equal(await p.val("p:work:000:A1"),1);
 // 打勾 changes no pallet; what another device changed meanwhile is not written over
 await p.rack(1);await p.kc("205:A3","600004").tap();await p.keys("8");
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1"));o.kv["c:205:A3"]={t,v:[["600004","2809","99"]]};o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(o.rev))},g.now()+5000);await R.evaluate(()=>dispatchEvent(new StorageEvent("storage",{key:"rack-v1-rev"})));await p.pass(200);
 await p.keys("go");await p.pass(200);A.equal(await p.at("205:A3"),"04/2809/99");A.match(await R.textContent("#skl"),/沒有存/);
 await p.rack(0);await plain(R);await p.pen(0);const was=await p.at("311:A2");await p.pl("311:A2").tap();await p.kc("311:A2","600003").tap();await p.pass(200);A.equal(await p.at("311:A2"),was);
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 貨架: 復原 keeps one step, the same button takes it back (取消復原), never over what another device changed",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}};["甲","乙","丙"].forEach((n,i)=>o.kv["n:60000"+(i+1)]={t,v:n});
  o.kv["c:205:A3"]={t,v:[["600001","2809","1"],["600002","2809","2"]]};o.kv["c:205:A4"]={t,v:[["600003","2810","3"]]};o.kv["m:work:600003"]={t,v:"u"};
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.tap('.rk[data-r="205"]');await R.waitForSelector('.pn.on .c[data-pos="205:A3"] div');
 const has=pos=>p.evaluate(k=>((JSON.parse(localStorage.getItem("rack-v1")).kv[k]||{}).v||[]).map(x=>x[0].slice(-1)+"/"+x[2]).join(),"c:"+pos),row=()=>R.$$eval("#chips>*",a=>a.map(e=>{const r=e.getBoundingClientRect();return [e.id,r.x,r.width,r.height].join()}).join(" ")),
  open=async pos=>{await R.tap(`.c[data-pos="${pos}"]`);await p.pass(500);A.equal(await R.isVisible("#dim"),true)},shut=async()=>{await R.evaluate(()=>document.getElementById("dim").click());await p.pass(500)},num=async(k,v)=>{await R.locator("#bl .l").nth(k).locator('[data-f="q"]').tap();await R.fill("#bl input",v)},
  go=async(b="#undo2")=>{await p.pass(400);await R.tap(b)},says=async t=>{for(const b of ["#undo","#undo2"])A.equal((await R.textContent(b)).replace("\n",""),t)};
 A.equal(await R.isVisible("#undo"),false);const free=await row();
 // two changes: only the last one goes back, and comes again, as often as wanted
 await open("205:A3");await num(0,"11");await R.press("#bl input","Enter");await p.pass(1000);await num(1,"22");await R.press("#bl input","Enter");await p.pass(1000);A.equal(await has("205:A3"),"1/11,2/22");await says("復原");
 const size=()=>R.$eval("#undo2",b=>{const r=b.getBoundingClientRect();return [r.x,r.width,r.height].join()}),z=await size();
 for(let i=0;i<2;i++){await go();A.equal(await has("205:A3"),"1/11,2/2");await says("取消復原");A.equal(await size(),z,"the button stays as it is");if(!i)await p.shot("redo-window");await go();A.equal(await has("205:A3"),"1/11,2/22");await says("復原")}
 await R.tap("#undo2");A.equal(await has("205:A3"),"1/11,2/22","a quick second tap is not one");
 // the row above the rack stays in its place, also while it jiggles
 await shut();A.equal(await row(),free);await go("#undo");await says("取消復原");A.equal(await row(),free);await p.shot("redo-row");
 // something new while it says 取消復原: that is the step now
 await open("205:A3");await num(0,"33");await R.press("#bl input","Enter");await p.pass(1000);await says("復原");await go();A.equal(await has("205:A3"),"1/11,2/2");await says("取消復原");
 // still being typed when 取消復原 is tapped: what was typed stays
 await p.pass(1000);await num(1,"44");await go();await p.pass(300);A.equal(await has("205:A3"),"1/11,2/44");await says("復原");await shut();
 // another device changed that very pallet since: the button is gone, and what they typed stays
 await open("205:A4");await num(0,"55");await R.press("#bl input","Enter");await p.pass(1000);await go();A.equal(await has("205:A4"),"3/3");await says("取消復原");await shut();
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1"));o.kv["c:205:A4"]={t,v:[["600003","2810","99"]]};o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(o.rev))},g.now()+5000);
 await R.evaluate(()=>dispatchEvent(new StorageEvent("storage",{key:"rack-v1-rev"})));await p.pass(300);A.equal(await R.isVisible("#undo"),false);A.equal(await has("205:A4"),"3/99");A.equal(await row(),free);
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": a 品名 on the map stays on one line, smaller when it is too long; only one too long for that turns",async()=>{
 const T=tabs();T.item.values.push(["B1","555011","正官庄活氣力","",""]);const g=locked(T),p=await device(g,phone);await p.go();await unlock(p);
 const x=(slot,item,name)=>({slot,item,name}),l={date:"2026-12-29",rows:[x("E19","600001","KS 藍魚"),{slot:"E19",item:"",name:"野魚補到端架",note:true},x("E3","600004","挺立UCII 關鍵"),x("E4","600005","KS 藍魚"),x("E4","600006","海凍"),x("B1","600011","正官庄活氣力"),x("D1","600008","葡勝納香草口味不甜")],note:"",pos:{},fs:{},boxes:[],free:[{id:"RB",ux:0,uy:0,uw:4,uh:12,name:"",label:false,rb:true}],ts:g.now()-1000};
 await p.evaluate(l=>localStorage.setItem("worklist-v1",JSON.stringify(l)),l);await p.go();
 // a name's lines and whether it is cut off
 const Y=()=>p.f("layout.html"),names=()=>Y().$$eval("#stage .s em",a=>a.map(e=>{const r=document.createRange();r.selectNodeContents(e);const h=e.getBoundingClientRect().height/parseFloat(getComputedStyle(e).fontSize),k=document.getElementById("stage").getBoundingClientRect().width/1500;return [e.closest(".s").dataset.slot+" "+e.textContent,Math.round(h/k/1.25),e.scrollWidth<=e.clientWidth+1]}));
 await p.tab("工作清單");await p.until(async()=>{await p.pass(300);return (await names()).length===6},"drawn");await p.shot("names");
 for(const [n,lines,whole] of await names()){A.ok(whole,n);A.equal(lines,/^D1 /.test(n)?2:1,n)}
 await p.tab("預計排面");await p.until(async()=>{await p.pass(300);return (await names()).some(n=>n[0]==="B1 正官庄活氣力")},"預計排面");for(const [n,lines,whole] of await names()){A.ok(whole,n);A.equal(lines,1,n)}
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": no 全貌 button; a tap on the empty floor shows everything again, also after zooming with two fingers",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("預計排面");const Y=p.f("layout.html");await p.until(async()=>/機密甲/.test(await Y.evaluate(()=>document.body.innerText)),"排面");
 A.equal(await p.evaluate(()=>[...document.querySelectorAll("#tr button")].filter(b=>b.offsetWidth).length),2);A.doesNotMatch((await p.all()).join(""),/>全貌</);await p.pass(1000);await p.shot("no-all");
 // the scale the floor plan is drawn at; a point of the paper with nothing on it (null: none)
 const s=()=>Y.evaluate(()=>document.getElementById("stage").getBoundingClientRect().width/document.getElementById("stage").offsetWidth);
 const floor=async()=>{const at=await Y.evaluate(()=>{for(let y=innerHeight-20;y>70;y-=9)for(let x=12;x<innerWidth-12;x+=9){const e=document.elementFromPoint(x,y);if(e&&/^(stage|vp)$/.test(e.id))return {x,y}}return null});
  if(at)await p.touchscreen.tap(at.x,at.y+await p.evaluate(()=>document.getElementById("lay").getBoundingClientRect().top));return !!at};
 for(const t of ["預計排面","工作清單","純補貨","Layout"]){await p.tab(t);await p.until(()=>Y.evaluate(w=>document.getElementById("stage").offsetWidth===w,t==="純補貨"?1000:1500),t+" drawn");await new Promise(r=>setTimeout(r,300));const whole=await s();
  await Y.evaluate(()=>{const ev=(t,id,x)=>document.getElementById("vp").dispatchEvent(new PointerEvent(t,{pointerId:id,isPrimary:id===1,pointerType:"touch",clientX:x,clientY:300,bubbles:true}));ev("pointerdown",1,180);ev("pointerdown",2,220);ev("pointermove",1,165);ev("pointermove",2,235);ev("pointerup",1,165);ev("pointerup",2,235)});
  A.ok(await s()>whole*1.4,t+" zoomed in");A.ok(await floor(),t+" has floor to tap");await p.until(async()=>{await p.pass(100);return Math.abs(await s()-whole)<1e-3},t+" whole again");if(t==="工作清單")await p.shot("list")}
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 貨架: a product that comes down says so on its other pallets, and from where; red without the fill = nothing comes down yet",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 const put=kv=>p.evaluate(([t,kv])=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}};for(const k in kv)o.kv[k]={t,v:kv[k]};o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},[g.now()-60000,kv]);
 const x=(n,e)=>["60000"+n,e||"2809","5"],only=n=>["00000","60000"+n,"00000"];
 await put({"n:600001":"魚油","n:600002":"葉黃素","n:600003":"紗布","n:600004":"善存","n:600005":"鈣片","n:600006":"挺立","n:600007":"口罩",
  "c:311:A1":[x(1,"2801"),x(7)],"c:311:B5":[x(1),x(7)],"c:205:A3":[x(1),x(2)],"c:205:A1":[x(2,"2801")],"c:311:B1":[x(2),x(1),x(6)],"c:311:A2":[x(3)],"c:311:C2":[x(3)],"c:311:C4":[x(3)],"c:311:A5":[x(4)],"c:000:A21":[["600004","2812",""]],
  "c:311:A4":[x(5)],"c:205:A2":[x(5)],"c:311:C6":[x(6)],"p:work:000:A21":1,"p:work:311:A2":only(3),"p:work:311:C2":only(3),
  "m:work:600001":"u","m:work:600002":"u","m:work:600003":"u","m:work:600005":"n","m:work:600006":"s","n:0311501":"1228","n:0311304":"1228"});
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.waitForSelector("#list .l");
 if(await R.isVisible("#mdim"))await R.evaluate(()=>document.getElementById("mdim").click());
 const at=pos=>R.$$eval(`.c[data-pos="${pos}"]>div`,a=>(a[0].parentNode.matches(".dn")?"!":"")+a.map(d=>d.textContent+(d.matches(".u")?"r":d.matches(".s")?"y":"")+(d.dataset.from?`(${d.dataset.from})`:"")).join());
 const is=async o=>{for(const k in o)A.equal(await at(k),o[k],k)};
 await is({"311:A1":"!魚油r,口罩","311:B5":"魚油(A1),口罩","205:A3":"魚油(311 A1),葉黃素(A1)","205:A1":"!葉黃素r","311:B1":"葉黃素(205 A1),魚油(A1),挺立y","311:A2":"!紗布r","311:C2":"!紗布r","311:C4":"紗布(2板)","311:A5":"善存(收發)","311:A4":"鈣片r","205:A2":"鈣片r","311:C6":"挺立y"});
 // every place is seen whole, below its name, in red, inside its pallet
 A.ok(await R.$$eval(".pn.on [data-from]",a=>a.length>4&&a.every(d=>{const s=getComputedStyle(d,"::after"),c=document.createElement("canvas").getContext("2d"),b=d.getBoundingClientRect(),q=d.parentNode.getBoundingClientRect();c.font="700 11px "+s.fontFamily;return s.color==="rgb(232, 23, 33)"&&c.measureText(d.dataset.from).width<=b.width&&b.height>=30&&b.bottom<=q.bottom})),"places");
 await p.shot("from");
 // found: white on the blue, and the figure stands beside its own line
 await R.fill("#find","600001");await found(p,R);await p.pass(500);A.ok(await R.$$eval('.pn.on .c.hit[data-pos="311:B1"]',([c])=>{const l=c.querySelector(".sel").getBoundingClientRect(),m=c.querySelector(".man"),t=parseFloat(getComputedStyle(m).top)+c.getBoundingClientRect().top;return Math.abs(t-l.top)<6}),"figure");await p.shot("from-found");await clr(R);await p.pass(500);
 // the window has what comes down first; that pallet cancelled: red everywhere, no fill, nothing written
 await R.locator('#list .l[data-key="600001"]').tap();await p.pass(500);A.equal(await R.textContent("#vp .pl"),"311 A1");await R.evaluate(()=>document.getElementById("vdim").click());await p.pass(500);
 await R.locator('.c[data-pos="311:A1"]').tap();await p.pass(400);await R.tap("#take");await p.pass(400);await R.evaluate(()=>{for(const d of ["mdim","dim"])if(!document.getElementById(d).hidden)document.getElementById(d).click()});await p.pass(400);
 await is({"311:A1":"魚油r,口罩","311:B5":"魚油r,口罩","205:A3":"魚油r,葉黃素(A1)"});await R.tap("#undo");await p.pass(400);await is({"311:A1":"!魚油r,口罩","311:B5":"魚油(A1),口罩"});
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 貨架 shows every pallet by colour, red, then 待補, the rest in black, and keeps the order underneath",async()=>{
 const T=tabs(),k=Math.floor((Date.now()-new Date(2026,7,31))/(28*24*HOUR))+1,P="27"+String(k).padStart(2,"0"),B=P+"01",I=P+"03",M=T["FY27 MVM"];
 M.values.forEach((row,y)=>row.forEach((c,x)=>{if(c===I)M.colors[y+","+(x-1)]="#7030a0"}));   // one special of this P is IRC
 const g=locked(T),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 const X=["600001","600002",I,B,"600003","600004","600005"],N=["甲","乙","紫","藍","黃","丙","紅"],L=X.map((i,n)=>[i,"280"+(n+1),String(n+1)]);
 await p.evaluate(([t,X,N,L])=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}};X.forEach((i,n)=>{o.kv["n:"+i]={t,v:N[n]}});
  Object.assign(o.kv,{"n:600006":{t,v:"丁"},"n:600007":{t,v:"戊"},"n:600008":{t,v:"己"},"c:000:A1":{t,v:[["600007","2809","1"],["600008","2809","2"]]},"c:311:A1":{t,v:L},"c:311:A2":{t,v:[["600006","2809","1"],["600003","2809","2"]]},"m:work:600003":{t,v:"s"},"m:work:600005":{t,v:"u"}});
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},[g.now()-60000,X,N,L]);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.waitForSelector("#list .l");
 const cell=pos=>R.$$eval(`.c[data-pos="${pos}"]>*`,a=>a.map(x=>x.textContent).join("")),rows=(b="#bl")=>R.$$eval(b+" .l .nm",a=>a.map(x=>x.textContent).join("")),
  kept=pos=>p.evaluate(k=>JSON.parse(localStorage.getItem("rack-v1")).kv[k].v,"c:"+pos),names=async pos=>(await kept(pos)).map(x=>x[0]==="600006"?"丁":N[X.indexOf(x[0])]).join("");
 const open=async pos=>{await R.evaluate(s=>{const c=document.querySelector(`.c[data-pos="${s}"]`);c.dispatchEvent(new MouseEvent("click",{bubbles:true}))},pos);await p.pass(400)},shut=()=>R.evaluate(()=>document.getElementById("dim").click());
 await p.until(async()=>await cell("311:A1")==="紅黃甲乙紫藍丙","by colour");A.equal(await R.$$eval('.c[data-pos="311:A1"]>*',a=>new Set(a.slice(2).map(x=>getComputedStyle(x).color)).size),1,"MVM and IRC look like the others");A.equal(await cell("311:A2"),"黃丁");A.deepEqual(await kept("311:A1"),L,"kept as it was");await p.shot("by-colour");
 // the window: the same order; it stays while circles are tapped (黃, 紅), and follows when it is opened again
 await open("311:A1");A.equal(await rows(),"紅黃甲乙紫藍丙");const dot=n=>R.locator("#bl .l",{hasText:n}).locator(".dt").tap();
 await dot("乙");A.equal(await rows(),"紅黃甲乙紫藍丙");await dot("乙");A.equal(await rows(),"紅黃甲乙紫藍丙");await shut();A.equal(await cell("311:A1"),"乙紅黃甲紫藍丙");
 await open("311:A1");A.equal(await rows(),"乙紅黃甲紫藍丙");await dot("乙");await shut();A.equal(await cell("311:A1"),"紅黃甲乙紫藍丙","back in its place");A.deepEqual(await kept("311:A1"),L);
 // 數量 typed goes to the product of that row
 await open("311:A1");await R.evaluate(()=>{const q=document.querySelector('#bl .l [data-f="q"]');q.dispatchEvent(new MouseEvent("click",{bubbles:true}))});await R.fill("#bl input","77");await R.press("#bl input","Enter");L[6][2]="77";A.deepEqual(await kept("311:A1"),L);
 // held and dragged, with real touches
 const cdp=await p.context().newCDPSession(p),touch=(type,...a)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:a.map(([x,y],id)=>({x,y,id}))}),mid=async s=>{const b=await R.locator(s).first().boundingBox();return [b.x+b.width*.4,b.y+b.height/2]},row=(n,b="#bl")=>mid(`${b} .l:has(.nm:text-is("${n}"))`);
 const drag=async(n,to)=>{await R.locator(`#bl .l:has(.nm:text-is("${n}"))`).evaluate(e=>e.scrollIntoView({block:"nearest"}));const a=await row(n);await touch("touchStart",a);await p.pass(500);const z=await to();await touch("touchMove",[z[0],(a[1]+z[1])/2]);await touch("touchMove",z);await p.shot("drag-"+n);await touch("touchEnd");await p.pass(100)};
 await drag("丙",()=>row("甲"));A.equal(await rows(),"紅黃丙甲乙紫藍");A.equal(await names("311:A1"),"丙甲乙紫黃藍紅","only the ones without colour change places");
 await drag("乙",()=>row("紅"));A.equal(await rows(),"紅黃乙丙甲紫藍","as far up as its colour goes");A.equal(await names("311:A1"),"乙丙甲紫黃藍紅");
 const before=JSON.stringify(await kept("311:A1"));await drag("黃",()=>row("甲"));A.equal(await rows(),"紅黃乙丙甲紫藍");A.equal(JSON.stringify(await kept("311:A1")),before,"alone in its colour: nothing changes");
 await drag("藍",()=>mid("#drop"));A.equal(await rows(),"紅黃乙丙甲紫");A.equal(await names("311:A1"),"乙丙甲紫黃紅","the right one is deleted");
 // two fingers: 紫 into the other pallet
 const a=await row("紫"),o=[a[0],a[1]+2];await touch("touchStart",a);await p.pass(500);const two=async q=>{await touch("touchStart",o,q);await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[{x:q[0],y:q[1],id:1}]});await p.pass(600);await new Promise(r=>setTimeout(r,350))};
 const bar=await R.locator("#drop").boundingBox();await two([a[0],bar.y-25]);await two(await mid('.c[data-pos="311:A2"]'));A.equal(await rows("#cl"),"黃丁");await touch("touchMove",await row("丁","#cl"));await touch("touchEnd");await p.pass(100);
 A.equal(await rows(),"黃紫丁");A.equal(await names("311:A2"),"紫丁黃");A.equal(await names("311:A1"),"乙丙甲黃紅");await shut();A.equal(await cell("311:A2"),"黃紫丁");
 // into 收發, where everything is red: it lands on the row where it is let go
 await open("311:A2");await new Promise(r=>setTimeout(r,350));const b=await row("丁");await touch("touchStart",b);await p.pass(500);o.splice(0,2,...b);const bar2=await R.locator("#drop").boundingBox();await two([b[0],bar2.y-25]);await two(await mid('#chips .rk[data-r="000"]'));await two(await mid('.c[data-pos="000:A1"]'));
 await touch("touchMove",await row("己","#cl"));await touch("touchEnd");await p.pass(100);A.equal(await rows(),"戊丁己");await shut();A.equal(await cell("000:A1"),"戊丁己");
 // a new product is added at the end, in sight; every change arrives on the server
 await open("311:A1");await R.fill("#fi","555003");await R.fill("#fe","2809");await R.fill("#fq","3");await R.press("#fq","Enter");A.equal(await rows(),"紅黃乙丙甲機密丙");await shut();
 await p.pass(3000);await p.until(async()=>JSON.stringify(g.gs.lockedRack_(g.SP)).includes(JSON.stringify(await kept("311:A1"))),"on the server");
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 收發: 1排 to 8排, RTV前 and 廁所前 beside each other, 前 中 後 below each other, any number of pallets; no 數量, no 雜物; what was there before stays",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}};["善存菌","咳消","欣表飛鳴","若元錠","28D","魚油","口罩"].forEach((n,i)=>{o.kv["n:"+(600001+i)]={t,v:n}});o.kv["n:012345"]={t,v:"膠膜"};
  // an old place, 2排 as it was first (two), a ninth row, a rack
  Object.entries({"000:A3":[["600001","2807","48"],["600002","2809",""]],"000:B20":[["600003","2809",""]],"000:B21":[["012345","",""]],"000:B90":[["600005","2809",""]],"311:A1":[["600007","2809","5"]]}).forEach(([k,v])=>{o.kv["c:"+k]={t,v};if(k[0]==="0")o.kv["p:work:"+k]={t,v:1}});
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.waitForSelector("#list .l");await R.tap('.rk:text-is("收發")');
 const kv=()=>p.evaluate(()=>{const k=JSON.parse(localStorage.getItem("rack-v1")).kv,o={};for(const x in k)if(/^[cp]:/.test(x)&&k[x].v)o[x]=k[x].v;return o}),
  // the columns from left to right, in each its pallets from the number at the bottom upwards with the 前 中 後 they stand beside; "_" = an empty place
  cols=()=>R.evaluate(()=>{const P=document.querySelector(".pn.on"),C=[...P.querySelectorAll(".c")],V=[...P.querySelectorAll(".lv")];return Object.fromEntries([...P.querySelectorAll(".h")].sort((a,b)=>a.offsetLeft-b.offsetLeft).map(h=>[h.textContent,C.filter(c=>Math.abs(c.offsetLeft-h.offsetLeft)<3).sort((a,b)=>b.offsetTop+b.offsetHeight-a.offsetTop-a.offsetHeight).map(c=>{const l=V.find(l=>c.offsetTop>=l.offsetTop-(l.matches(".up")?45:5)&&c.offsetTop<l.offsetTop+l.offsetHeight);return (/^\d排$/.test(h.textContent)&&l?l.textContent:"")+([...c.children].map(d=>d.textContent).join("+")||"_")}).join()]))}),
  at=(...L)=>L.join(),real=ms=>new Promise(r=>setTimeout(r,ms)),open=async s=>{const c=R.locator(`#grid .c[data-pos="${s}"]`);await c.scrollIntoViewIfNeeded();await c.tap();await p.pass(400);await real(350)},shut=async()=>{await R.evaluate(()=>document.getElementById("dim").click());await p.pass(400)},title=()=>R.innerText("#bt"),hit=async t=>{await R.tap(`:is(#rw,#zw) button:text-is("${t}")`);await p.pass(500)},on=()=>R.$$eval("#rw .on,#zw .on",a=>a.map(b=>b.textContent).join());
 let c=await cols();const plus=async()=>{await R.tap("#radd");await p.pass(400);await real(350)};
 // what is empty has no frame, and the names are whole
 A.deepEqual(await R.$$eval(".pn.on .c.nw",a=>[a.length,a.every(e=>!e.children.length&&e.offsetHeight>=26&&getComputedStyle(e).borderTopWidth==="0px"&&getComputedStyle(e).backgroundColor==="rgba(0, 0, 0, 0)")]),[0,true]);A.ok(await R.$$eval(".pn.on .c div",a=>a.every(e=>e.scrollWidth<=e.clientWidth&&Math.abs(e.offsetHeight-a[0].offsetHeight)<2)),"whole names");
 // only the rows and parts where something stands
 A.deepEqual(c,{"?排":"善存菌+咳消,28D","2排":"欣表飛鳴,膠膜"});A.equal(await R.$(".pn.on .lv"),null);
 // the old place: no 數量 to see, still kept, no 雜物; 前 中 後 only once it has a row
 await open("000:A3");A.equal(await title(),"收發");for(const s of ["#fq","#fs"])A.equal(await R.isVisible(s),false,s);A.equal(await R.$("#bl [data-f=q]"),null);A.ok(!(await R.innerText("#bl")).includes("48"));A.equal(await on(),"");A.ok(await R.isDisabled('#zw button:text-is("前")'));
 await hit(2);A.equal(await title(),"收發 2排");await hit("前");A.equal(await title(),"收發 2排前");A.equal(await on(),"2,前");let K=await kv();A.deepEqual(K["c:000:A21"],[["600001","2807","48"],["600002","2809",""]]);A.equal(K["c:000:A3"],undefined);A.equal(K["p:work:000:A21"],1);A.equal(K["p:work:000:A3"],undefined);await p.shot("recv-window");
 // 復原 and 取消復原 take the window along; the same one again = none; another row keeps it, RTV前 has none
 await R.tap("#undo2");A.equal(await title(),"收發 2排");await p.pass(500);await R.tap("#undo2");A.equal(await title(),"收發 2排前");A.equal((await R.$$("#bl .l")).length,2);await p.pass(500);await hit("前");A.equal(await title(),"收發 2排");await hit("後");await hit(3);A.equal(await title(),"收發 3排後");await hit("RTV前");A.equal(await title(),"RTV前");A.equal(await on(),"RTV前");A.ok(await R.isDisabled('#zw button:text-is("中")'));await hit("廁所前");A.equal(await title(),"廁所前");await hit(2);A.equal(await title(),"收發 2排");await hit("中");await shut();
 c=await cols();A.equal(c["?排"],"28D");A.equal(c["2排"],at("中善存菌+咳消","中_","欣表飛鳴","膠膜"));
 await open("000:B21");A.match(await R.innerText("#bl"),/膠膜/);await hit("後");await shut();await open("000:B20");await hit("前");await shut();await open("000:B90");await hit("廁所前");await shut();
 // 效期 typed there keeps the 數量 of before
 await open("000:A27");await R.tap("#bl .l [data-f=e]");await R.fill("#bl input","2808");await R.press("#bl input","Enter");A.deepEqual((await kv())["c:000:A27"][0],["600001","2808","48"]);await shut();
 c=await cols();A.deepEqual(Object.keys(c),["2排","廁所前"],"no ?排 any more");
 // 後 中 前 from top to bottom, the numbers below them, one floor for all
 A.deepEqual(await R.evaluate(()=>{const P=document.querySelector(".pn.on"),V=[...P.querySelectorAll(".lv")].sort((a,b)=>a.offsetTop-b.offsetTop),b=Math.max(...[...P.querySelectorAll(".c")].map(e=>e.offsetTop+e.offsetHeight));return [V.map(e=>e.textContent).join(""),[...P.querySelectorAll(".h")].every(h=>h.offsetTop>=b-9),P.querySelectorAll(".aisle").length]}),["後中前",true,1]);
 // ＋ stands in the same column as they do, above them, beside no pallet, big enough for a finger
 A.deepEqual(await R.evaluate(()=>{const b=e=>e.getBoundingClientRect(),P=document.querySelector(".pn.on"),a=b(document.getElementById("radd")),V=[...P.querySelectorAll(".lv")].map(b),C=[...P.querySelectorAll(".c:not(.nw)")].map(b);return [V.every(v=>Math.abs(v.left-a.left)<1&&Math.abs(v.width-a.width)<1&&v.top>=a.bottom),C.every(c=>c.left>=a.right),a.width>=34&&a.height>=36]}),[true,true,true]);
 A.equal(c["2排"],"前欣表飛鳴,前_,中善存菌+咳消,中_,後膠膜,後_");A.equal(c["廁所前"],"28D,_");
 // more of them in one place, until it is full; Enter behind 效期 adds
 for(const k of [2,3,4,5,6]){await open("000:A2"+k);A.equal(await title(),"收發 2排前");await R.fill("#fi","600004");await R.fill("#fe","2809");await R.press("#fe","Enter");await shut()}
 A.equal((await cols())["2排"],"前欣表飛鳴,前若元錠,前若元錠,前若元錠,前若元錠,前若元錠,中善存菌+咳消,中_,後膠膜,後_");await open("000:A27");A.ok(await R.isDisabled('#zw button:text-is("前")'));await shut();
 for(const k of [1,2]){if(k===1){await plus();await hit("RTV前")}else await open("000:B02");A.equal(await title(),"RTV前");await R.fill("#fi","600006");await R.fill("#fe","09");await R.tap("#fa");await shut()}
 A.equal((await cols())["RTV前"],"魚油,魚油,_");await p.shot("recv-right");
 // the one ＋: item first or row first, both do; without a row it stands in ?排, 復原 takes it back
 A.equal(await R.$$eval(".pn.on button",a=>a.length),1);
 await plus();A.equal(await title(),"收發");await p.shot("recv-plus");await R.fill("#fi","600007");await hit(4);A.equal(await R.inputValue("#fi"),"600007");await hit("前");A.equal(await title(),"收發 4排前");await R.fill("#fe","2809");await R.tap("#fa");await shut();A.equal((await cols())["4排"],"前口罩,前_,中_,後_");await R.tap("#undo");await p.pass(500);A.equal((await cols())["4排"],undefined);
 // these few columns need no sliding
 const strip=x=>R.evaluate(x=>{const s=document.querySelector(".pn.on .sw");s.scrollLeft=x;return [s.scrollWidth>s.clientWidth,Math.round(document.querySelector(".pn.on .lv").getBoundingClientRect().left)]},x),l0=await strip(0);await p.shot("recv-cols");A.deepEqual(await strip(150),l0);A.equal(l0[0],false);await strip(0);await real(300);
 // held and dragged to another place, then to a rack: there it has its 數量 again and no row
 const cdp=await p.context().newCDPSession(p),touch=(type,...a)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:a.map(([x,y],id)=>({x,y,id}))}),mid=async s=>{const b=await R.locator(s).first().boundingBox();return [b.x+b.width/2,b.y+b.height/2]},still=async()=>{if(await R.isVisible("#ok"))await R.tap("#ok");await p.pass(500)};
 let to;const drag=async(a,b)=>{const f=await mid(a);await touch("touchStart",f);await p.pass(500);to=await mid(b);await touch("touchMove",[to[0]+30,to[1]+10]);await touch("touchMove",to)},end=async()=>{await touch("touchEnd");await p.pass(600)};
 // over a blank place: one frame, where the finger is
 await drag('.c[data-pos="000:A27"]','.c[data-pos="000:C24"]');A.deepEqual(await R.$$eval(".pn.on .c.nw",a=>a.filter(e=>getComputedStyle(e,"::before").content!=="none").map(e=>e.dataset.pos)),["000:C24"]);await p.shot("recv-drag");await end();
 A.equal((await cols())["2排"].split(",").slice(-3).join(),"後膠膜,後善存菌+咳消,後_");await still();await R.tap("#undo");await p.pass(600);
 // on ＋: its window, for a row that is not there; it stays where it was until one is chosen
 await drag('.c[data-pos="000:A27"]',"#radd");A.ok(await R.$("#radd.over"));await end();await real(350);A.equal(await title(),"收發 2排中");await hit(3);await hit("前");A.equal(await title(),"收發 3排前");await shut();await still();
 A.equal((await cols())["3排"],"前善存菌+咳消,前_,後_","and no 中 any more");
 // so does one product out of a window: a new pallet, 復原 puts it back
 {const k0=await kv();await open("000:A31");const f=await mid('#bl .l:has-text("咳消") .nm');await touch("touchStart",f);await p.pass(500);const b=await R.locator("#dim .box").boundingBox(),o=[f[0],b.y+b.height+70];await touch("touchMove",[o[0],o[1]-10]);await touch("touchMove",o);await p.pass(700);await real(350);to=await mid("#radd");await touch("touchMove",[to[0]+30,to[1]+4]);await touch("touchMove",to);A.ok(await R.$("#radd.over"));await end();await real(350);
  A.equal(await title(),"收發");A.match(await R.innerText("#bl"),/咳消/);await hit("RTV前");await shut();await still();c=await cols();A.equal(c["3排"],"前善存菌,前_,後_");A.equal(c["RTV前"],"魚油,魚油,咳消,_");
  await open("000:B03");await R.evaluate(()=>document.getElementById("undo2").click());await p.pass(500);await shut();await R.evaluate(()=>0);
  await open("000:A1");const h=await mid("#bl .l .nm");await touch("touchStart",h);await p.pass(500);const b2=await R.locator("#dim .box").boundingBox(),o2=[h[0],b2.y+b2.height+70];await touch("touchMove",[o2[0],o2[1]-10]);await touch("touchMove",o2);await p.pass(700);await real(350);to=await mid('.c[data-pos="000:A31"]');await touch("touchMove",[to[0]+30,to[1]+4]);await touch("touchMove",to);await end();await still();A.deepEqual((await kv())["c:000:A31"],k0["c:000:A31"])}
 // so does a pallet from a rack
 {await R.tap('.rk:text-is("311")');await p.pass(500);await real(300);const k0=await kv(),f=await mid('.c[data-pos="311:A1"]');await touch("touchStart",f);await p.pass(500);const k=await mid('#chips .rk[data-r="000"]');await touch("touchMove",[k[0],k[1]+20]);await touch("touchMove",k);await p.pass(500);await real(400);to=await mid("#radd");await touch("touchMove",[to[0]+20,to[1]]);await touch("touchMove",to);await end();await real(350);
  A.equal(await title(),"收發");A.match(await R.innerText("#bl"),/口罩/);await hit(8);await shut();await still();A.equal((await cols())["8排"],"前_,後_,口罩");A.equal((await kv())["c:311:A1"],undefined);
  await open("000:B80");await R.evaluate(()=>document.getElementById("undo2").click());await p.pass(500);await shut();const s=await mid('.c[data-pos="000:A1"]');await touch("touchStart",s);await p.pass(500);const r=await mid('#chips .rk[data-r="311"]');await touch("touchMove",[r[0],r[1]+20]);await touch("touchMove",r);await p.pass(500);await real(400);to=await mid('.c[data-pos="311:A1"]');await touch("touchMove",[to[0],to[1]-8]);await touch("touchMove",to);await end();await still();A.deepEqual((await kv())["c:311:A1"],k0["c:311:A1"]);await R.tap('.rk:text-is("收發")');await p.pass(500);await real(300)}
 // to 後, which may lie at the lower edge: held there it comes up, and takes the pallet
 const h=await mid('.c[data-pos="000:A31"]');await touch("touchStart",h);await p.pass(500);to=await mid('.c[data-pos="000:C33"]');await touch("touchMove",[to[0]+30,to[1]-30]);await touch("touchMove",to);
 for(let y=-1;y!==to[1];){y=to[1];await p.pass(600);to=await mid('.c[data-pos="000:C33"]');await touch("touchMove",to)}
 await touch("touchEnd");await p.pass(600);A.equal((await cols())["3排"],"前_,後善存菌+咳消,後_");await still();await R.tap("#undo");await p.pass(600);A.equal((await cols())["3排"],"前善存菌+咳消,前_,後_");await R.evaluate(()=>{document.getElementById("sc").scrollTop=0});
 // 下貨單 in their order, nothing cut off; the product's window
 await R.tap("#slip");await p.pass(3000);A.equal((await R.$$eval("#sl .x",a=>a.slice(0,11).map(x=>x.lastChild.textContent))).join(),"2排前,2排前,2排前,2排前,2排前,2排前,2排後,3排前,RTV前,RTV前,廁所前");A.ok(await R.$$eval("#sl .x>div",a=>a.every(e=>e.scrollWidth<=e.clientWidth+1)),"nothing cut off");await p.shot("recv-slip");await R.evaluate(()=>document.getElementById("sdim").click());
 await R.locator('#list .l[data-key="600001"]').tap();await p.pass(3000);A.match(await R.innerText("#vp"),/收發 3排前\s*2808/);A.ok(!(await R.innerText("#vp")).includes("48"));await R.evaluate(()=>document.getElementById("vdim").click());await p.pass(500);
 // 尋找 slides to the last column
 await R.fill("#find","600005");await found(p,R);await R.evaluate(()=>document.getElementById("vdim").click());A.ok(await R.evaluate(()=>{const b=document.querySelector(".pn.on .c.hit").getBoundingClientRect();return b.left>=0&&b.right<=innerWidth+1}));await clr(R);await strip(0);await real(300);
 const a=await mid('.c[data-pos="000:A31"]');await touch("touchStart",a);await p.pass(500);const k=await mid('#chips .rk[data-r="311"]');await touch("touchMove",[k[0],k[1]+20]);await touch("touchMove",k);await p.pass(500);await real(400);const b=await mid('.c[data-pos="311:A2"]');await touch("touchMove",[b[0],b[1]-8]);await touch("touchMove",b);await touch("touchEnd");await p.pass(600);
 K=await kv();A.deepEqual(K["c:311:A2"],[["600001","2808","48"],["600002","2809",""]]);A.equal(K["c:000:A31"],undefined);A.equal(K["p:work:311:A2"],undefined);await still();await open("311:A2");A.equal(await title(),"311 A2");for(const s of ["#rw","#zw"])A.equal(await R.isVisible(s),false);for(const s of ["#fq","#fs"])A.ok(await R.isVisible(s));A.match(await R.innerText("#bl"),/48/);await shut();
 // ＋ and no row chosen: it stands in ?排, and goes to its row from there
 await R.tap('.rk:text-is("收發")');await p.pass(500);await plus();await R.fill("#fi","600007");await R.fill("#fe","2809");await R.tap("#fa");await p.pass(500);A.equal((await cols())["?排"],"口罩");await hit(4);await hit("前");await shut();c=await cols();A.equal(c["?排"],undefined);A.equal(c["4排"],"前口罩,前_,後_");A.equal(c["3排"],undefined);
 // the server keeps it, another device shows it; 清空清單 empties 收發
 await p.pass(10000);   // the clocks of the two frames differ by some seconds here: what was put there has to be older than the clearing
 await p.until(async()=>{await p.pass(1000);return /000:B02/.test(JSON.stringify(g.gs.lockedRack_(g.SP)))},"on the server");
 const q=await device(g,phone);await q.go();await unlock(q);await q.tab("貨架");await q.until(()=>q.f("rack.html"),"rack 2");await q.until(async()=>{await q.pass(1000);return (await q.f("rack.html").$$eval('.c[data-pos^="000:B0"]',a=>a.map(x=>x.textContent).filter(Boolean).join()))==="魚油,魚油"},"other device");A.deepEqual(q.errors,[]);await q.context().close();
 await p.tab("工作清單");await p.pass(500);const Y=p.f("layout.html");await Y.waitForSelector("#fc",{state:"visible"});await Y.tap("#fc");await Y.locator('dialog[open] button:text-is("清空")').tap();
 await p.until(async()=>{await p.pass(1000);return !Object.keys(await kv()).some(k=>/:000:/.test(k))},"cleared");A.deepEqual((await kv())["c:311:A1"],[["600007","2809","5"]]);await p.tab("貨架");await p.pass(800);A.deepEqual(await cols(),{},"only ＋ is left");A.ok(await R.isVisible("#radd"));
 A.deepEqual(p.errors,[]);await p.context().close()});

// ---------- held and moved as on the iPhone home screen ----------
// a rack with five products on 205:A2, two on A4, one on B3; pos() of what is kept, real touches with several fingers
async function moving(phone,opt){
 const g=locked(),p=await device(g,phone);if(opt&&opt.calm)await p.emulateMedia({reducedMotion:"reduce"});await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 const N={600001:"甲品",600002:"乙品",600003:"丙品",600004:"丁品",600005:"戊品",600006:"己品",600007:"庚品",600008:"辛品"};
 await p.evaluate(([t,N])=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}},x=(n,e)=>[String(600000+n),e||"280"+n,String(n)];for(const i in N)o.kv["n:"+i]={t,v:N[i]};
  Object.assign(o.kv,{"c:205:A2":{t,v:[x(1),x(2),x(3),x(4),["600005","2812","5",1]]},"c:205:A4":{t,v:[x(6),x(7)]},"c:205:B3":{t,v:[x(8)]},"m:work:600003":{t,v:"u"}});
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},[g.now()-60000,N]);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.tap('.rk[data-r="205"]');await R.waitForSelector('.pn.on .c[data-pos="205:A2"] div');await p.pass(500);
 const cdp=await p.context().newCDPSession(p),off=await (await R.frameElement()).boundingBox(),wait=ms=>new Promise(r=>setTimeout(r,ms));
 const m={g,p,R,wait,F:{},
  send(type,only){return cdp.send("Input.dispatchTouchEvent",{type,touchPoints:(only||Object.values(m.F)).map(f=>({x:f.x+off.x,y:f.y+off.y,id:f.id}))})},
  async press(id,[x,y]){m.F[id]={id,x,y};await m.send("touchStart")},
  async to(id,[x,y],n){const f=m.F[id],x0=f.x,y0=f.y;n=n||6;for(let i=1;i<=n;i++){f.x=x0+(x-x0)*i/n;f.y=y0+(y-y0)*i/n;await m.send("touchMove");await wait(16)}},
  async lift(id){const f=m.F[id];delete m.F[id];await m.send("touchEnd",Object.keys(m.F).length?[f]:[]);if(opt&&opt.film)await opt.film(m,0);await p.pass(100)},
  async tap(id,q){await m.press(id,q);await wait(30);await m.lift(id)},
  async hold(id,q){await m.press(id,q);await p.pass(450);await wait(60)},
  mid:s=>R.$eval(s,c=>{const b=c.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]}),
  cell:pos=>m.mid(`.c[data-pos="205:${pos}"]`),row:async(n,b)=>R.locator(`${b||"#bl"} .l:has(.nm:text-is("${n}"))`).first().evaluate(c=>{const b=c.getBoundingClientRect();return [b.left+b.width*.45,b.top+b.height*.35]}),
  dot:n=>R.locator(`#bl .l:has(.nm:text-is("${n}")) .d`).evaluate(c=>{const b=c.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]}),
  kept:async pos=>((await p.evaluate(k=>(JSON.parse(localStorage.getItem("rack-v1")).kv[k]||{}).v||null,"c:205:"+pos))||[]),
  names:async pos=>(await m.kept(pos)).map(x=>N[x[0]][0]).join(""),
  all:async()=>p.evaluate(()=>{const k=JSON.parse(localStorage.getItem("rack-v1")).kv;return Object.keys(k).filter(c=>/^c:/.test(c)&&k[c].v).flatMap(c=>k[c].v.map(x=>JSON.stringify(x))).sort()}),
  see:b=>R.$$eval((b||"#bl")+" .l .nm",a=>a.map(x=>x.textContent[0]).join("")),
  jig:()=>R.evaluate(()=>document.body.classList.contains("jig")),badge:()=>R.evaluate(()=>{const n=document.querySelector(".pile .n");return n&&!n.hidden?n.textContent:""}),
  open:async pos=>{await R.evaluate(s=>{const c=document.querySelector(`.c[data-pos="205:${s}"]`);c.dispatchEvent(new MouseEvent("click",{bubbles:true}))},pos);await p.pass(400);await wait(330)},
  empty:async()=>{const [x]=await m.cell("A2"),b=await R.$eval("#dim .box",b=>b.getBoundingClientRect().bottom);return [x,b+20]},   // beside the window, below it
  head:()=>m.mid("#bt"),   // out of the window for the finger that holds: its head, above the labels
  end:async()=>{await wait(400);A.equal(await R.$$eval(".air",a=>a.length),0,"nothing left over the page");A.equal(await R.isVisible("#gh"),false);A.deepEqual(p.errors,[]);await p.context().close()}};
 return m}

test(phone+": 貨架 like the iPhone: a long press makes the pallets jiggle, the same press moves one; ✓ or a tap beside them ends it",async()=>{
 const m=await moving(phone),{p,R,wait}=m,all=await m.all();
 const turn=()=>R.$$eval('.pn.on .c[data-pos="205:A2"],.pn.on .c[data-pos="205:A4"],.pn.on .c[data-pos="205:A5"]',a=>a.map(c=>getComputedStyle(c).animationName));
 A.deepEqual(await turn(),["none","none","none"]);await m.hold(1,await m.cell("A2"));A.ok(await m.jig());A.deepEqual(await turn(),["none","jig","none"],"what is held and empty places stay still");
 A.ok(await R.isVisible("#ok"));A.equal(await R.isVisible("#find"),false);await wait(450);
 const tick=()=>R.$eval("#ok",o=>{const b=o.getBoundingClientRect(),u=document.getElementById("undo").getBoundingClientRect();return [Math.round(innerWidth-b.right),b.width>=54,u.right<=b.left]}),end=await tick();A.deepEqual(end,[8,true,true],"✓ at the right end");
 // it is the pallet itself that follows the finger, as far as the finger goes, a little larger
 const g0=await R.$eval("#gh .c",c=>{const b=c.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2,b.width/c.offsetWidth]});await wait(300);
 const a=await m.cell("A4");await m.to(1,a);const g1=await R.$eval("#gh .c",c=>{const b=c.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2,b.width/c.offsetWidth]});
 A.ok(Math.abs(g1[2]-1.12)<.01,"larger "+g1[2]);A.ok(Math.abs(g1[0]-a[0])<6&&Math.abs(g1[1]-a[1])<6,g0+" "+g1);A.equal(await R.$eval(".c.over",c=>c.dataset.pos),"205:A4");await p.shot("jig-pallet");
 // occupied: the two change places, the others stay
 await m.lift(1);A.equal(await m.names("A4"),"甲乙丙丁戊");A.equal(await m.names("A2"),"己庚");A.equal(await m.names("B3"),"辛");A.ok(await m.jig(),"goes on");await wait(400);A.deepEqual(await tick(),end,"it stays there when 復原 comes");await p.shot("tick");
 await R.tap("#undo");A.equal(await m.names("A2"),"甲乙丙丁戊");A.deepEqual(await m.all(),all);A.ok(await m.jig());
 // while it goes on: the rack slides under a quick finger, a tap opens a pallet (a double tap too), a tap beside ends it
 const [x,y]=await m.cell("B3");await m.press(1,[x+90,y]);await m.to(1,[x-90,y],8);await m.lift(1);await wait(600);A.ok(await R.$eval(".pn.on .sw",s=>s.scrollLeft)>80,"slides");A.equal(await R.isVisible("#gh"),false);await R.$eval(".pn.on .sw",s=>{s.scrollLeft=0});await wait(200);
 await m.tap(1,await m.cell("A4"));await p.pass(50);await m.tap(1,await m.cell("A4"));await wait(350);A.ok(await R.isVisible("#dim"));A.equal(await m.see(),"己庚");await p.pass(500);
 await m.tap(1,await m.empty());A.equal(await R.isVisible("#dim"),false);A.ok(await m.jig());await p.pass(500);
 await m.tap(1,await m.cell("A5"));A.equal(await m.jig(),false,"an empty place");A.equal(await R.isVisible("#dim"),false);A.ok(await R.isVisible("#find"));
 await p.pass(600);await m.hold(1,await m.cell("A2"));await m.lift(1);A.ok(await m.jig());A.deepEqual(await m.all(),all);await wait(350);await R.tap("#ok");A.equal(await m.jig(),false);
 // a tap on a product opens its pallet again, and marks nothing
 await p.pass(600);await R.tap('.c[data-pos="205:B3"] div');A.ok(await R.isVisible("#dim"));A.equal(await R.isVisible("#vdim"),false);A.equal(await R.$(".c.hit"),null);
 await m.end()});

test(phone+": 貨架 like the iPhone: other fingers put more products on the pile, all go into another pallet at once, one step back",async()=>{
 const m=await moving(phone),{p,R,wait}=m,all=await m.all();
 await m.open("A2");A.equal(await m.see(),"丙甲乙丁戊");await m.hold(1,await m.row("甲品"));A.ok(await m.jig());
 const e=await m.empty();await m.to(1,[e[0]+40,e[1]+60]);A.equal(await m.badge(),"");
 await m.tap(2,await m.row("丙品"));await wait(350);A.equal(await m.badge(),"2");A.equal(await m.see("#cl"),"乙丁戊","the gap closes");
 await wait(700);A.equal(await R.isVisible("#cdim"),true,"stays open for the next one");
 await m.tap(2,await m.row("戊品","#cl"));await wait(350);A.equal(await m.badge(),"3");A.equal(await m.see("#cl"),"乙丁");A.equal(await R.$eval("#gh .card:nth-last-child(2) b",b=>b.textContent),"戊品","the last one on top");await p.shot("pile");
 A.deepEqual(await m.all(),all,"nothing has changed yet");
 // out of this pallet, one more from another one, into a third
 await m.tap(2,e);await wait(350);A.equal(await R.isVisible("#cdim"),false);A.equal(await m.badge(),"3");await p.shot("pile-out");
 await m.tap(2,await m.cell("A4"));await wait(350);A.equal(await m.see("#cl"),"己庚");await m.tap(2,await m.row("庚品","#cl"));await wait(350);A.equal(await m.badge(),"4");
 await m.tap(2,[e[0],await R.$eval("#cdim .box",b=>b.getBoundingClientRect().bottom+16)]);await wait(300);await m.tap(2,await m.cell("B3"));await wait(350);A.equal(await m.see("#cl"),"辛");
 const [x,y]=await m.row("辛品","#cl");await m.to(1,[x,y-8]);await wait(300);await p.shot("pile-in");await m.lift(1);
 A.ok(await R.isVisible("#dim"),"stays open");A.equal(await m.see(),"丙甲戊庚辛","where it was let go, red first");A.equal(await m.names("A2"),"乙丁");A.equal(await m.names("A4"),"己");
 A.deepEqual(await m.all(),all,"each exactly once, with its 效期 and 數量, a month alone too");await p.pass(3000);await p.until(async()=>{await p.pass(500);return JSON.stringify(m.g.gs.lockedRack_(m.g.SP)).includes(JSON.stringify(await m.kept("B3")))},"on the server");
 await wait(400);await p.shot("pile-dropped");await R.tap("#undo2");A.equal(await m.names("A2"),"甲乙丙丁戊");A.equal(await m.names("A4"),"己庚");A.equal(await m.names("B3"),"辛");A.deepEqual(await m.all(),all);
 await m.end()});

test(phone+": 貨架 like the iPhone: one finger alone takes a product out of the window and into another; let go nowhere = back",async()=>{
 const m=await moving(phone),{p,R,wait}=m,all=await m.all();
 await m.open("A2");await m.hold(1,await m.row("乙品"));const e=await m.head();await m.to(1,e);A.ok(await R.isVisible("#dim"));A.equal(await R.$eval("#dim",d=>d.classList.contains("away")),false);
 await p.pass(600);await wait(300);A.ok(await R.$eval("#dim",d=>d.classList.contains("away")),"out of it after a moment");
 await m.to(1,await m.cell("A4"));A.equal(await R.$eval(".c.over",c=>c.dataset.pos),"205:A4");await p.pass(900);await wait(350);A.ok(await R.isVisible("#cdim"),"opens");
 await m.lift(1);A.equal(await m.names("A4"),"己庚乙","let go at once: the last one");A.equal(await m.names("A2"),"甲丙丁戊");A.deepEqual(await m.all(),all);
 // straight onto a pallet, without opening it
 await wait(400);await p.pass(500);await m.hold(1,await m.row("乙品"));await m.to(1,await m.head());await p.pass(600);await m.to(1,await m.cell("B3"));await m.lift(1);A.equal(await m.names("B3"),"辛乙");A.equal(await R.isVisible("#dim"),false);A.deepEqual(await m.all(),all);
 // nowhere, and the phone taking the touch away
 await p.pass(500);await wait(400);await m.tap(1,await m.cell("A2"));await p.pass(400);await wait(350);const was=JSON.stringify(await m.all());await m.hold(1,await m.row("甲品"));await m.tap(2,await m.row("丁品"));await wait(300);await m.to(1,[(await m.cell("A5"))[0],(await R.$eval("#cdim .box",b=>b.getBoundingClientRect().bottom))+30]);await m.lift(1);A.equal(await m.names("A2"),"甲丙丁戊");A.equal(JSON.stringify(await m.all()),was);
 await wait(400);await p.pass(400);await m.tap(1,await m.cell("A2"));await p.pass(400);await wait(350);await m.hold(1,await m.row("甲品"));await m.tap(2,await m.row("丁品"));m.F={};await m.send("touchCancel",[]);await p.pass(100);A.equal(JSON.stringify(await m.all()),was);A.equal(await m.names("A2"),"甲丙丁戊");
 await m.end()});

test(phone+": 下這板 / 取消 on the head of a pallet's window: as wide in both states, everything on one line",async()=>{
 const m=await moving(phone),{p,R}=m;await p.setViewportSize({width:375,height:762});
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")),x=[["600006","2809","1"]];Object.assign(o.kv,{"c:205:B18":{t,v:x},"c:000:C43":{t,v:x},"c:000:C01":{t,v:x}});o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},m.g.now()-1000);
 await p.go();await p.tab("貨架");await p.pass(3000);const S=p.f("rack.html"),one=()=>S.evaluate(()=>{const h=document.querySelector("#dim .hd"),B=[...h.querySelectorAll("#bt,button")].filter(b=>b.offsetWidth).map(b=>b.getBoundingClientRect()),r=h.getBoundingClientRect();return B.every((b,i)=>b.left>=r.left-1&&b.right<=r.right+1&&b.height<40&&(!i||b.left>=B[i-1].right))});
 for(const pos of ["205:B18","000:C43","000:C01"]){await S.tap(`.rk[data-r="${pos.slice(0,3)}"]`);await p.pass(500);await S.evaluate(q=>document.querySelector(`.c[data-pos="${q}"]`).dispatchEvent(new MouseEvent("click",{bubbles:true})),pos);await p.pass(500);
  const seen=new Set(),W=new Set();for(let i=0;i<3;i++){seen.add(await S.innerText("#take"));W.add(await S.$eval("#take",b=>b.offsetWidth+"x"+b.offsetHeight));for(const all of [false,true]){await S.evaluate(all=>{document.getElementById("cfm").hidden=!all;document.getElementById("undo2").hidden=false},all);A.ok(await one(),pos+" "+all)}
   if(pos==="205:B18"){await S.evaluate(()=>{const t=document.getElementById("twin");t.textContent="重複 1/2";t.hidden=false;t.parentNode.classList.add("tight")});A.ok(await one(),"with 重複 too");if(i===0)await p.shot("take-all");await S.evaluate(()=>{const t=document.getElementById("twin");t.hidden=true;t.parentNode.classList.remove("tight")})}
   if(i===0)await p.shot("take-"+pos.replace(":","-"));await S.tap("#take");await p.pass(400);if(await S.isVisible("#mdim")){A.match(await S.innerText("#mdim"),/這板沒有要補|沒補到/);await S.locator("#mn button").last().tap();await p.pass(400)}}
  A.deepEqual([...seen].sort(),["下這板","取消"].sort(),pos);A.equal(W.size,1,[...W].join());await S.evaluate(()=>document.getElementById("dim").click());await p.pass(500)}
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": the window of a pallet looks like its paper labels: two beside each other, 效期 as 29年7月, all in sight or slid to; dragging goes across and down",async()=>{
 const m=await moving(phone),{p,R,wait}=m,all=await m.all();await m.open("A2");
 const text=()=>R.$$eval("#bl .l",a=>a.map(l=>[".nm",".n",'[data-f="e"]','[data-f="q"]'].map(q=>l.querySelector(q).textContent).join(" "))),box=()=>R.$$eval("#bl .l",a=>a.map(l=>[l.offsetLeft,l.offsetTop,l.offsetWidth,l.offsetHeight]));
 A.deepEqual((await text()).filter(t=>/^[甲戊]/.test(t)),["甲品 600001 28年1月 1","戊品 600005 12月 5"],"a month alone has no year");
 const B=await box();for(let i=2;i<B.length;i++){A.equal(B[i][0],B[i-2][0]);A.ok(B[i][1]>=B[i-2][1]+B[i-2][3],"below, not over it")}A.equal(B[0][1],B[1][1]);A.ok(B[1][0]>B[0][0]+B[0][2]);A.equal(new Set(B.map(b=>b[2]+"x"+b[3])).size,1);A.ok(await R.$eval("#bl",b=>b.scrollWidth<=b.clientWidth));
 A.ok(await R.$eval("#bl .l",l=>{const e=l.querySelector("[data-f=e]").getBoundingClientRect(),q=l.querySelector("[data-f=q]").getBoundingClientRect();return e.top===q.top&&e.right<=q.left}),"效期 and 數量 on one line, side by side");
 for(const q of ["e","q"]){const h=await R.$eval(`#bl [data-f="${q}"]`,e=>[e.offsetWidth,e.offsetHeight]);A.ok(h[0]>=(q==='e'?80:62)&&h[1]>=38,h.join())}
 // 丙 is red and stays first; 甲 from beside it to the place of 丁 (left to right, then down), and to the left again
 const at=n=>R.locator(`#bl .l:has(.nm:text-is("${n}"))`).evaluate(c=>{const b=c.getBoundingClientRect();return [b.left+b.width*.45,b.top+b.height/2]});
 A.equal(await m.see(),"丙甲乙丁戊");const d=await at("丁品"),b=await at("乙品");await m.hold(1,await at("甲品"));await m.to(1,d);await wait(350);
 const now=await R.$$eval("#bl .l:not(.src)",a=>a.map(l=>{const b=l.getBoundingClientRect();return [l.querySelector(".nm").textContent[0],Math.round(b.left/20),Math.round(b.top/20)]}).sort((x,y)=>x[2]-y[2]||x[1]-y[1]).map(x=>x[0]).join(""));A.equal(now,"丙乙丁戊","they make room");await p.shot("labels-drag");
 await m.lift(1);A.equal(await m.see(),"丙乙丁甲戊");A.deepEqual(await m.all(),all);await wait(400);await p.pass(400);await R.tap("#undo2");A.equal(await m.see(),"丙甲乙丁戊");await p.pass(400);
 // more than fit: they slide, and none is squeezed; what is typed on the last one is in sight
 await R.evaluate(()=>document.getElementById("dim").click());await p.pass(400);await m.open("A2");
 for(let i=0;i<7;i++){await R.fill("#fi","60000"+(1+i));await R.fill("#fe","30"+(i>4?"12":"0"+(1+i)));await R.fill("#fq","1080");await R.press("#fq","Enter");await p.pass(300)}
 A.deepEqual([...new Set((await box()).map(b=>b[3]))],[B[0][3]]);A.ok(await R.$eval("#bl",b=>b.scrollHeight>b.clientHeight));A.deepEqual(await R.$$eval("#bl .v",a=>a.filter(v=>v.scrollWidth>v.clientWidth).map(v=>v.textContent)),[],"29年12月 and 1080 fit");
 await R.locator('#bl [data-f="q"]').last().tap();const v=p.viewportSize();await p.setViewportSize({width:v.width,height:480});await wait(300);
 A.ok(await R.evaluate(()=>{const b=document.getElementById("bl").getBoundingClientRect(),i=document.querySelector("#bl input").getBoundingClientRect();return i.top>=b.top-1&&i.bottom<=b.bottom+1}),"in sight above the keyboard");
 await R.press("#bl input","Enter");await p.pass(400);
 // 新增: a line of its own, the lowest, large and in sight while the keyboard is there; the cursor is back in item, one product after the other
 await R.tap("#fi");for(const [i,q] of [["600006","11"],["600007","22"]]){await p.keyboard.type(i);A.equal(await R.evaluate(()=>document.activeElement.id),"fe");await p.keyboard.type("3008");A.equal(await R.evaluate(()=>document.activeElement.id),"fq");await p.keyboard.type(q);
  const G=await R.evaluate(()=>["fa","fi","fe","fq"].map(k=>{const b=document.getElementById(k).getBoundingClientRect();return [b.left,b.top,b.right,b.bottom]}).concat([[innerHeight]])),[a,f,e,n]=G;
  A.ok(a[3]-a[1]>=54&&a[2]-a[0]>300&&a[3]<=G[4][0],"large and in sight "+a);A.ok(a[1]>f[3]&&a[1]>n[3]&&f[1]===e[1]&&e[1]===n[1]&&e[0]>=f[2]&&n[0]>=e[2],"below the three fields");
  await R.tap("#fa");A.deepEqual(await R.evaluate(()=>[document.activeElement.id,document.getElementById("fi").value]),["fi",""],"ready for the next one");A.deepEqual((await m.kept("A2")).at(-1),[i,"3008",q]);
  A.ok(await R.evaluate(()=>{const b=document.getElementById("bl").getBoundingClientRect(),L=[...document.querySelectorAll("#bl .l")],l=L.find(l=>+l.dataset.n===L.length-1).getBoundingClientRect();return l.bottom<=b.bottom+1&&l.bottom>b.top}),"the new one is seen");await p.pass(300)}
 await p.shot("add-keyboard");await p.setViewportSize(v);await R.evaluate(()=>document.activeElement.blur());await p.shot("labels-many");await m.end()});

test(phone+": 貨架 like the iPhone: − takes a row off, 復原 brings it back, a field ends the jiggling",async()=>{
 const m=await moving(phone),{p,R,wait}=m,all=await m.all();
 await m.open("A2");await m.hold(1,await m.row("丁品"));await m.lift(1);await wait(400);A.ok(await m.jig());A.equal(await m.names("A2"),"甲乙丙丁戊");await p.shot("minus");
 const minus=async n=>{await m.tap(1,await m.dot(n))};
 await minus("乙品");A.equal(await m.names("A2"),"甲丙丁戊");A.equal(await m.see(),"丙甲丁戊");A.equal(await p.evaluate(()=>(JSON.parse(localStorage.getItem("rack-v1")).kv["m:work:600002"]||{}).v||null),null,"no mark");
 await wait(400);await R.tap("#undo2");A.deepEqual(await m.all(),all);await wait(300);await R.tap("#fi");A.equal(await m.jig(),false);await R.evaluate(()=>document.activeElement.blur());
 await R.locator('#bl .l:has(.nm:text-is("乙品")) .dt').tap();A.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem("rack-v1")).kv["m:work:600002"].v),"s","the circle again");A.deepEqual(await m.all(),all);
 await m.end()});

test(phone+": 貨架 like the iPhone: one − after the other, to the last row, and on in the next pallet; only ✓ or a tap beside ends it",async()=>{
 const m=await moving(phone),{p,R,wait}=m,go=async s=>{A.ok(await m.jig(),s);A.ok(await R.isVisible("#ok"),s)};
 const minus=async n=>{await m.tap(1,await m.dot(n));await go("after "+n);await wait(330)};
 // as in his recording: held on the rack, opened, one after the other
 await m.hold(1,await m.cell("A4"));await m.lift(1);await wait(350);await p.pass(400);await m.tap(1,await m.cell("A4"));await p.pass(400);await wait(350);A.equal(await m.see(),"己庚");
 await minus("己品");A.equal(await m.see(),"庚");A.match(await R.$eval("#bl .l .d",d=>getComputedStyle(d).backgroundImage),/gradient/,"still −");await p.shot("minus-next");await minus("庚品");A.equal(await m.see(),"");A.ok(await R.isVisible("#dim"));
 // back on the rack and into the next one
 await m.tap(1,await m.empty());A.equal(await R.isVisible("#dim"),false);await go("closed");await p.shot("minus-rack");await p.pass(500);await wait(300);
 await m.tap(1,await m.cell("A2"));await p.pass(400);await wait(350);for(const n of ["乙品","丁品","丙品"])await minus(n);A.equal(await m.names("A2"),"甲戊");
 // 復原, and a product or a whole pallet dragged onto 刪除: it goes on too
 await R.tap("#undo2");await go("復原");A.equal(await m.names("A2"),"甲丙戊");await wait(300);await p.pass(400);
 await m.hold(1,await m.row("戊品"));await m.to(1,await m.mid("#drop"));await m.lift(1);A.equal(await m.names("A2"),"甲丙");await go("dropped");await wait(350);await p.pass(400);
 await m.tap(1,await m.empty());await p.pass(500);await wait(300);await m.hold(1,await m.cell("B3"));await m.to(1,await m.mid("#del"));await m.lift(1);A.equal(await m.names("B3"),"");await go("pallet");await wait(350);await p.pass(500);
 await R.tap("#ok");A.equal(await m.jig(),false);await m.end()});

test(phone+": 貨架: a finger that stays on a 效期 being typed picks nothing up; a touch that never ends leaves nothing in the air; 效期 can be tapped while it jiggles",async()=>{
 const m=await moving(phone),{p,R,wait}=m,all=await m.all(),still=async s=>{A.equal(await R.isVisible("#gh"),false,s);A.equal(await R.isVisible("#drop"),false,s);A.deepEqual(await R.$$eval(".src,#bl.sort",a=>a.map(e=>e.className)),[],s);A.deepEqual(await m.all(),all,s)};
 const cellOf=(n,f)=>R.locator(`#bl .l:has(.nm:text-is("${n}")) [data-f="${f}"]`).evaluate(c=>{const b=c.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]}),field=()=>R.evaluate(()=>{const a=document.activeElement;return a.closest("#bl")?a.value:null});
 // as in his recording: 效期 tapped, then a finger that stays beside the field, on its row, on the one below, on the field itself
 await m.open("A2");await m.tap(1,await cellOf("乙品","e"));await p.pass(400);A.equal(await field(),"2802");
 const [x,y]=await m.mid("#bl input"),h=await R.$eval("#bl .l",l=>l.offsetHeight);
 for(const q of [[x,y-h/2+2],[x,y+h/2-2],[x-60,y],[x,y+h],[x,y]]){await m.press(1,q);await p.pass(900);await wait(60);await still("held at "+q);A.equal(await m.jig(),false);await m.to(1,[q[0]+30,q[1]+4]);await m.lift(1);A.equal(await field(),"2802","still typing");await p.pass(400)}
 await p.shot("typing");await R.fill("#bl input","2901");await R.press("#bl input","Enter");A.equal((await m.kept("A2"))[1][1],"2901");await p.pass(1500);await R.tap("#undo2");await p.pass(400);A.deepEqual(await m.all(),all);
 // the end of the touch never comes: the finger's pointer, the window, or the next touch says it
 await R.evaluate(()=>{window.mute=true;for(const n of ["touchend","touchcancel"])addEventListener(n,e=>{if(window.mute)e.stopImmediatePropagation()},true)});
 const hold=async()=>{await wait(350);await p.pass(500);await m.hold(1,await m.row("丁品"));A.ok(await R.isVisible("#gh"));A.ok(await R.isVisible("#drop"))};
 await hold();await m.lift(1);await p.pass(200);await wait(350);await still("the pointer is up");A.equal(await R.$$eval(".air",a=>a.length),0);
 await R.evaluate(()=>{addEventListener("pointerup",e=>{if(window.mute)e.stopImmediatePropagation()},true)});   // later than the page's own: only the timer is left to see
 await hold();await R.evaluate(()=>dispatchEvent(new Event("blur")));await wait(350);await still("the window lost the focus");await m.lift(1);
 await hold();await R.evaluate(()=>{Object.defineProperty(document,"hidden",{value:true,configurable:true});document.dispatchEvent(new Event("visibilitychange"));delete document.hidden});await wait(350);await still("in the background");await R.evaluate(()=>{window.mute=false});await m.lift(1);await p.pass(400);A.equal(await R.isVisible("#vdim"),false,"no tap when the finger goes");
 // while it jiggles: 效期 and 數量 open at once
 await hold();await m.lift(1);await wait(400);await p.pass(400);A.ok(await m.jig());await m.tap(1,await cellOf("甲品","e"));A.equal(await field(),"2801");A.equal(await m.jig(),false);await p.pass(400);await R.fill("#bl input","2902");await R.press("#bl input","Enter");A.equal((await m.kept("A2"))[0][1],"2902");await p.pass(1500);
 await hold();await m.lift(1);await wait(400);await p.pass(400);await m.tap(1,await cellOf("甲品","q"));A.equal(await field(),"1");await R.press("#bl input","Enter");await m.end()});

test(phone+": 貨架, the floor: a pallet held, another finger on the grey: back on the racks with it in the hand, to any place of any rack",async()=>{
 const m=await moving(phone),{p,R,wait}=m,all=await m.all(),kv=async k=>p.evaluate(k=>(JSON.parse(localStorage.getItem("rack-v1")).kv["c:"+k]||{}).v||null,k),a2=await kv("205:A2"),on=()=>R.$eval(".rk.on",b=>b.dataset.r),place=pos=>m.mid(`.pn.on .c[data-pos="${pos}"]`);
 const floor=async()=>{await wait(350);await p.pass(500);if(await m.jig())await R.tap("#ok");await p.pass(500);await R.tap('#list .l[data-key="600003"]');await p.pass(900);await wait(200);A.ok(await R.isVisible("#vdim .ld"))};
 const grey=w=>R.$eval(`#${w} .yd`,e=>{const r=e.getBoundingClientRect();return [r.left+8,r.top+20]}),up=async w=>{await m.press(1,await m.mid(`#${w} .ld[data-pos="205:A2"]`));await p.pass(300);await wait(60);A.ok(await R.isVisible(`#${w} .bays`))};
 const away=async w=>{await m.tap(2,await grey(w));await wait(60);A.equal(await R.isVisible("#"+w),false,"closed");A.equal(await R.evaluate(()=>document.body.classList.contains("under")),false);A.ok(await R.isVisible("#gh .sg"),"still in the hand");A.ok(await m.jig());A.deepEqual(await m.all(),all,"nothing is saved yet")};
 const done=async()=>{await wait(400);await p.pass(200);A.equal(await R.isVisible("#gh"),false);A.equal(await R.$$eval(".held,.src,.over",a=>a.length),0);A.equal(await R.isVisible("#drop"),false)};
 // only the grey does it: not the window, not the pallet's way out of it
 await R.tap('.rk[data-r="311"]');await floor();await up("vdim");await m.tap(2,await m.mid("#vi"));A.ok(await R.isVisible("#vdim"));const [x,y]=await grey("vdim");await m.to(1,[x+20,y+30]);await p.pass(1500);A.ok(await R.isVisible("#vdim"));A.ok(await R.isVisible("#vdim .bays"));
 // back on the rack that was open; let go at once: nothing
 await away("vdim");A.equal(await on(),"311");await p.shot("floor-rack");await m.lift(1);await done();A.deepEqual(await m.all(),all);A.equal(JSON.stringify(await kv("205:A2")),JSON.stringify(a2));A.equal(await R.isVisible("#dim"),false);A.equal(await R.isVisible("#vdim"),false);
 // the finger moves, the pallet hangs above it; onto an empty place of the rack that is there
 await floor();await up("vdim");await away("vdim");let q=await place("311:B5");A.equal(await kv("311:B5"),null);await m.to(1,q);A.deepEqual(await R.$$eval(".c.over",a=>a.map(c=>c.dataset.pos)),["311:B5"]);
 {const g=await R.$eval("#gh .sg",e=>{const b=e.getBoundingClientRect();return [b.left+b.width/2,b.bottom]});A.ok(Math.abs(g[0]-q[0])<8&&g[1]<q[1],"above the finger")}await p.shot("floor-over");
 await m.lift(1);await done();A.deepEqual(await kv("311:B5"),a2);A.equal(await kv("205:A2"),null);A.deepEqual(await m.all(),all);A.ok(await m.jig(),"goes on");await R.tap("#undo");A.deepEqual(await kv("205:A2"),a2);A.equal(await kv("311:B5"),null);
 // the other finger chooses the rack; occupied = the two change places
 const b3=await kv("205:B3");await floor();await up("vdim");await away("vdim");await m.tap(2,await m.mid('.rk[data-r="205"]'));await wait(60);A.equal(await on(),"205");await m.to(1,await place("205:B3"));await m.lift(1);await done();A.deepEqual([await kv("205:B3"),await kv("205:A2")],[a2,b3]);await R.tap("#undo");A.deepEqual([await kv("205:A2"),await kv("205:B3")],[a2,b3]);
 // one held on a rack's number opens it
 await R.tap('.rk[data-r="311"]');await wait(350);await p.pass(500);await R.tap("#ok");await p.pass(500);await floor();await up("vdim");await away("vdim");await m.to(1,await m.mid('.rk[data-r="205"]'));await p.pass(500);await wait(60);A.equal(await on(),"205");await m.to(1,await place("205:C2"));await m.lift(1);await done();A.deepEqual(await kv("205:C2"),a2);A.equal(await kv("205:A2"),null);await R.tap("#undo");A.deepEqual(await m.all(),all);A.deepEqual(await kv("205:A2"),a2);
 // taken away by the phone, nothing changes
 await wait(350);await p.pass(500);await R.tap("#ok");await p.pass(500);await floor();await up("vdim");await away("vdim");await m.tap(2,await m.mid('.rk[data-r="205"]'));await wait(60);A.equal(await on(),"205");await m.to(1,await place("205:B3"));m.F={};await m.send("touchCancel",[]);await done();A.deepEqual(await m.all(),all);A.deepEqual(await kv("205:A2"),a2);
 await p.pass(500);await R.tap("#ok");await m.end()});

test(phone+": 貨架 like the iPhone: what another device changes while a pile is held is neither lost nor doubled",async()=>{
 const m=await moving(phone),{p,R,wait}=m;await p.pass(3000);await p.until(async()=>{await p.pass(500);return /600008/.test(JSON.stringify(m.g.gs.lockedRack_(m.g.SP)))},"on the server");
 const other=async kv=>{const t=m.g.now()+5;for(const k in kv)kv[k]=[t,kv[k]];A.ok(m.g.post({action:"rack",op:"put",token:m.g.tok,d:Buffer.from(JSON.stringify(kv)).toString("base64")}).ok);await p.until(async()=>{await p.pass(5000);return (await p.evaluate(k=>JSON.parse(localStorage.getItem("rack-v1")).kv[k].t,Object.keys(kv)[0]))===t},"came in")};
 await m.open("A2");await m.hold(1,await m.row("甲品"));await m.tap(2,await m.row("乙品"));await wait(300);await m.tap(2,await m.row("丁品","#cl"));await wait(300);A.equal(await m.badge(),"3");
 // elsewhere: 乙 is gone from A2, 甲 has another 數量, one more 戊 came; A4 has a new first product
 const y=n=>[String(600000+n),"280"+n,String(n)];await other({"c:205:A2":[["600001","2801","9"],y(3),y(4),["600005","2812","5",1],["600005","2811","1"]],"c:205:A4":[["600002","2802","2"],y(6),y(7)]});
 A.equal(await m.badge(),"3","still held");A.equal((await m.kept("A4")).length,3);const b=await R.$eval("#cdim .box",b=>b.getBoundingClientRect().bottom+16);await m.tap(2,[(await m.cell("A2"))[0],b]);await wait(300);await m.tap(2,await m.cell("A4"));await wait(350);A.equal(await m.see("#cl"),"乙己庚");await m.to(1,await m.row("庚品","#cl"));await wait(300);A.ok(await R.isVisible("#gh.in .pile"));await m.lift(1);
 A.deepEqual(await m.kept("A2"),[["600001","2801","9"],y(3),["600005","2812","5",1],["600005","2811","1"]],"what was changed there stays");A.deepEqual((await m.kept("A4")).map(x=>x[0]).sort(),["600002","600004","600006","600007"]);
 A.equal((await m.all()).filter(x=>/600002/.test(x)).length,1);await m.end()});

test(phone+": 貨架 like the iPhone: the search and its figures go first, the same press goes on; a swipe slides, and rests at a position",async()=>{
 const m=await moving(phone),{p,R,wait}=m;
 const left=()=>R.evaluate(()=>[document.querySelectorAll(".man,.sel,.hit,.has").length,document.getElementById("find").value].join());
 // the finger on the very line that is marked, found by its item
 await R.fill("#find","600003");await p.until(async()=>{await p.pass(400);return await R.isVisible("#vdim")},"found");await R.evaluate(()=>document.getElementById("vdim").click());await p.pass(600);A.notEqual((await left())[0],"0");
 await m.hold(1,await m.mid('.c[data-pos="205:A2"] .sel'));A.equal(await left(),"0,");A.ok(await m.jig());
 await m.to(1,await m.cell("A4"));A.equal(await R.$eval(".c.over",c=>c.dataset.pos),"205:A4");await m.lift(1);A.equal(await m.names("A4"),"甲乙丙丁戊","the drag went on");await wait(400);
 // swiped while it jiggles: it moves with the finger, never by a whole position at once, and comes to rest at one
 A.equal(await R.$eval(".pn.on .sw",s=>getComputedStyle(s).scrollSnapType),"none");const [x,y]=await m.cell("B3"),step=(await m.cell("A3"))[0]-(await m.cell("A2"))[0],at=()=>R.$eval(".pn.on .sw",s=>s.scrollLeft);
 await R.evaluate(()=>{const s=document.querySelector(".pn.on .sw");window.L=[];(function f(){L.push(s.scrollLeft);if(L.length<400)requestAnimationFrame(f)})()});
 await m.press(1,[x+90,y]);await m.to(1,[x+5,y],40);await wait(300);const held=await at();A.ok(held>40);await wait(300);A.ok(Math.abs(await at()-held)<1,"waits for the finger");await m.lift(1);
 for(let i=0;i<8;i++){await p.pass(150);await wait(100)}const e=await at();A.ok(Math.abs(e/step-Math.round(e/step))<.04,"at a position: "+e/step);
 await m.tap(1,await m.cell("C5"));A.equal(await m.jig(),false);await wait(300);A.equal(await left(),"0,","does not come back");A.ok(Math.abs(await at()-e)<2);
 // a single tap leaves no mark
 await p.pass(600);await m.tap(1,await m.mid('.c[data-pos="205:B3"] div'));await p.pass(400);await R.evaluate(()=>document.getElementById("dim").click());A.equal(await left(),"0,");await p.pass(600);await m.hold(1,await m.cell("A4"));A.equal(await left(),"0,");await m.lift(1);
 await m.end()});

test(phone+": 貨架 like the iPhone, with 減少動態效果: the same moves, nothing jiggles or flies",async()=>{
 const m=await moving(phone,{calm:true}),{p,R}=m,all=await m.all();await m.hold(1,await m.cell("A2"));A.ok(await m.jig());A.equal(await R.$eval('.c[data-pos="205:A4"]',c=>getComputedStyle(c).animationName),"none");
 await m.to(1,await m.cell("A4"));await m.lift(1);A.equal(await R.$$eval(".air",a=>a.length),0);A.equal(await m.names("A4"),"甲乙丙丁戊");
 await p.pass(400);await m.tap(1,await m.cell("A4"));await p.pass(400);await m.hold(1,await m.row("甲品"));await m.tap(2,await m.row("戊品"));A.equal(await m.badge(),"2");await m.tap(2,[20,await R.$eval("#cdim .box",b=>b.getBoundingClientRect().bottom+16)]);await m.to(1,await m.cell("B3"));await m.lift(1);A.equal(await m.names("B3"),"辛甲戊");A.deepEqual(await m.all(),all);await m.end()});

// ---------- finding an item by its 品名 ----------
const NAMED=[["145212","善存菌"],["600011","機密菌"],["600012","KS 菌"],["600013","兒童菌"],["600014","好菌"],["600015","乙種菌"],["600016","葉黃素"],["600017","葉黃素"],["271301","晚菌"]];
function named(){const T=tabs();NAMED.forEach(([i,n])=>T.item.values.push(["",i,n,"",""]));
 const M=T["FY27 MVM"].values;M.forEach(r=>r.forEach((v,x)=>{if(v==="270501"){r[x]="145212";r[x+1]="善存益生菌 -260"}}));return T}
test(phone+": 貨架 one field finds by 品名 and by item; the button behind it: 尋找, 補貨, 待補",async()=>{
 const g=locked(named()),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}};Object.assign(o.kv,{"n:085937":{t,v:"菌膜"},"c:205:B3":{t,v:[["600013","2809","1"]]},"c:311:A3":{t,v:[["600012","2809","1"]]},"c:311:C5":{t,v:[["600012","2810","1"],["085937","",""]]}});
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.waitForSelector('.c[data-pos="311:A3"] div');await p.until(async()=>{await p.pass(500);return /菌/.test(await R.textContent('.c[data-pos="311:A3"]'))},"names");
 const list=()=>R.$$eval("#pop:not([hidden]) div",a=>a.map(l=>[l.querySelector("b").textContent,...[...l.querySelectorAll("span")].map(s=>s.textContent)].join("|"))),act=()=>R.evaluate(()=>document.activeElement.getAttribute("aria-label")),tapLine=i=>R.tap(`#pop [data-i="${i}"]`);
 const inside=async()=>{const [b,h,f]=await R.evaluate(()=>[document.getElementById("pop").getBoundingClientRect().toJSON(),[innerWidth,innerHeight],document.activeElement.getBoundingClientRect().toJSON()]);A.ok(b.left>=0&&b.right<=h[0]&&b.top>=0&&b.bottom<=h[1],"in the screen");A.ok(b.bottom<=f.top||b.top>=f.bottom,"not over the field");return b};
 await p.shot("name-0");await R.tap("#find");A.equal(await act(),"品名或 item");A.equal(await R.getAttribute("#find","inputmode"),null,"names and numbers");
 const y0=(await R.locator("#grid").boundingBox()).y,F="#find",btn=()=>R.$eval("#fx",e=>[e.textContent,getComputedStyle(e).backgroundColor].join());A.equal(await btn(),"尋找,rgb(236, 239, 243)");A.equal(await R.$("#need,#nb,#nc"),null,"nothing to type in below");
 await R.fill(F,"菌");const L=await list();
 A.deepEqual(L.slice(0,3).sort(),["KS 菌|600012|311 A3 +1","兒童菌|600013|205 B3","菌膜||311 C5"].sort(),"on a rack first");A.equal(L.length,8);A.ok(L.includes("善存菌|145212|—"));A.ok(L.slice(3).every(x=>x.endsWith("|—")));
 const b=await inside();A.ok(b.height<=44*5.5,"scrolls after about five");A.ok(await R.evaluate(()=>{const e=document.getElementById("pop");return e.scrollHeight>e.clientHeight}));A.equal((await R.locator("#grid").boundingBox()).y,y0,"the grid is not pushed");await p.shot("name-list");
 await R.fill(F,"葉黃");A.deepEqual(await list(),["葉黃素|600016|—","葉黃素|600017|—"],"the same name twice, both listed");
 await R.fill(F,"葉ㄏㄨ");A.equal((await list()).length,2,"while bopomofo is typed the list stays");await R.fill(F,"益生");A.deepEqual(await list(),["善存菌善存益生菌|145212|—"],"by the longer name in MVM");
 await R.fill(F,"ks菌");A.equal((await list()).length,1);await R.fill(F,"沒有");A.deepEqual(await list(),[]);A.match(await R.getAttribute(F,"class"),/bad/);
 // a tap marks its places, as the number does, on whichever rack
 await R.fill(F,"菌");await tapLine("600013");await found(p,R);await p.pass(500);A.equal(await R.inputValue("#find"),"600013");A.deepEqual(await R.$$eval(".pn.on .c.hit",a=>a.map(c=>c.dataset.pos)),["205:B3"]);A.deepEqual(await list(),[]);A.equal(await R.isVisible("#fc"),true);await p.shot("name-found");
 await clr(R);A.equal(await R.isVisible("#fc"),false);A.equal(await R.$(".c.hit"),null);A.equal(await R.inputValue("#find"),"");
 // 雜物 has no number: its name stays in the field, and its number is not shown
 await clr(R);await R.fill(F,"菌膜");await R.press(F,"Enter");A.match(await found(p,R),/菌膜/);await p.pass(500);A.equal(await R.inputValue(F),"菌膜");A.deepEqual(await R.$$eval(".pn.on .c.hit",a=>a.map(c=>c.dataset.pos)),["311:C5"]);await R.tap('.rk[data-r="205"]');await R.tap('.rk[data-r="311"]');A.ok(await R.$(".pn.on .c.hit"));await clr(R);A.equal(await R.$(".c.hit"),null);A.equal(await R.isVisible("#find"),true);
 await clr(R);await R.fill(F,"葉黃");await tapLine("600017");A.match(await found(p,R),/600017[^]*沒有/);A.equal(await R.inputValue("#find"),"600017","on no rack: the number is there to read");await clr(R);
 // a 品名 that begins with digits, and the number of another
 await R.fill(F,"6001");A.deepEqual(await list(),[]);await R.fill(F,"600012");await found(p,R);await p.pass(300);A.equal((await R.$$(".c.hit")).length,2);await clr(R);
 // a pallet's window
 const open=async pos=>{await R.evaluate(s=>{const c=document.querySelector(`.c[data-pos="${s}"]`);c.dispatchEvent(new MouseEvent("click",{bubbles:true}))},pos);await p.pass(400)},kv=async k=>p.evaluate(k=>(JSON.parse(localStorage.getItem("rack-v1")).kv[k]||{}).v,k);
 await open("311:A1");A.equal(await act(),"item","typing a number at once, as before");A.equal(await R.$("#fb"),null);await p.shot("name-window");
 const at=q=>R.locator(q).boundingBox(),b1=await at("#fs"),b2=await at("#fi");A.ok(Math.abs(b1.x-b2.x)<1&&Math.abs(b1.width-b2.width)<1&&b1.y+b1.height<=b2.y,"雜物 right above item");
 await R.fill("#fi","145212");A.equal(await R.textContent("#fn"),"善存菌");A.equal(await R.isVisible("#fs"),false);A.ok(Math.abs((await at("#fi")).y-b2.y)<1,"nothing moves");await R.fill("#fe","2805");await R.fill("#fq","6");await R.tap("#fa");A.deepEqual(await kv("c:311:A1"),[["145212","2805","6"]]);
 await R.tap("#fs");await p.shot("sundry-on");await R.fill("#fo","菌膜");await R.tap("#fa");A.deepEqual((await kv("c:311:A1"))[1].slice(0,1),["085937"]);await R.evaluate(()=>document.getElementById("dim").click());
 // 補貨: on the list at once, by 品名 or item, empty again for the next one; its place is marked, no window. 尋找 only finds
 await R.tap("#fx");A.equal(await btn(),"補貨,rgb(230, 0, 18)");await p.shot("mode-red");await R.fill(F,"兒童");await inside();await p.shot("name-need");await tapLine("600013");await p.pass(300);A.equal(await kv("m:work:600013"),"u");A.equal(await R.inputValue(F),"");A.equal(await R.isVisible("#vdim"),false);A.deepEqual(await R.$$eval(".pn.on .c.hit",a=>a.map(c=>c.dataset.pos)),["205:B3"],"found as well");
 await R.locator(F).pressSequentially("600014");A.equal(await kv("m:work:600014"),"u","by number");A.equal(await R.inputValue(F),"");A.equal(await act(),"品名或 item","ready for the next");
 await R.tap("#fx");A.equal(await btn(),"待補,rgb(255, 198, 26)");await p.shot("mode-yellow");await R.fill(F,"KS");await tapLine("600012");await p.pass(200);A.equal(await kv("m:work:600012"),"s","待補");
 await R.tap("#fx");A.equal((await btn()).slice(0,2),"尋找");await clr(R);await R.fill(F,"600016");await found(p,R);A.equal(await kv("m:work:600016"),undefined,"尋找 marks nothing");await R.evaluate(()=>document.getElementById("vdim").click());await clr(R);
 for(const h of [330,400]){await p.setViewportSize({width:390,height:h});await p.pass(300);await R.fill(F,"菌");await inside();await p.shot("kb-need-"+h);await clr(R)}   // as little room as over a keyboard
 for(const s of [390,360]){await p.setViewportSize({width:s,height:660});await p.pass(300);A.ok(await R.evaluate(()=>[...document.querySelectorAll("#chips>*,#zk>*")].every(e=>{const b=e.getBoundingClientRect();return !b.width||b.right<=innerWidth})),"fits "+s);A.ok(await R.evaluate(()=>{const b=[...document.querySelectorAll("#zk>*")].filter(e=>e.offsetWidth).map(e=>e.getBoundingClientRect().top+e.offsetHeight/2);return Math.max(...b)-Math.min(...b)<8}),"one row "+s)}
 await p.shot("name-360");A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": MVM, ⓧ empties the search: only while something is typed, whole list back, keyboard stays",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await p.until(async()=>/P5W1W2/.test(await mvmText(p)),"MVM");await p.setViewportSize({width:375,height:640});const M=p.f("mvm.html");
 const tb=()=>M.textContent("#tb"),before=await tb();A.ok(!await M.isVisible("#qx"),"nothing typed");await p.shot("qx-0");
 await M.tap("#q");await p.keyboard.type("益生菌");A.ok(await M.isVisible("#qx"));A.notEqual(await tb(),before);await p.shot("qx-1");
 for(const w of [375,360]){await p.setViewportSize({width:w,height:640});const [x,t,q]=await M.evaluate(()=>["qx","td0","q"].map(i=>{const b=document.getElementById(i).getBoundingClientRect();return {l:b.left,r:b.right,w:b.width,h:b.height}}));
  A.ok(x.w>=44&&x.h>=44,"easy to hit");A.ok(x.r+6<=t.l,"apart from 今天起");A.ok(x.l>q.l+150,"room to type")}
 await M.evaluate(()=>{window.blurs=0;document.getElementById("q").addEventListener("blur",()=>window.blurs++)});
 await M.tap("#qx");A.equal(await M.inputValue("#q"),"");A.equal(await tb(),before,"the whole period again");A.ok(!await M.isVisible("#qx"));
 A.equal(await M.evaluate(()=>document.activeElement.id),"q");A.equal(await M.evaluate(()=>window.blurs),0,"the keyboard never left");
 await p.keyboard.type("27050");A.equal(await M.inputValue("#q"),"27050");A.ok(await M.isVisible("#qx"));
 await M.evaluate(()=>document.getElementById("q").dispatchEvent(new CompositionEvent("compositionstart",{bubbles:true})));await M.tap("#qx");A.equal(await M.inputValue("#q"),"");A.equal(await M.evaluate(()=>document.activeElement.id),"q","also half-typed 注音");
 await M.tap("#td0");A.ok(await M.evaluate(()=>document.getElementById("td0").classList.contains("on")));A.ok(!await M.isVisible("#qx"));
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": MVM lists what fits in the item tab apart from the specials, and only while unlocked",async()=>{
 const g=locked(named()),p=await device(g,phone);await p.go();await p.until(async()=>/P5W1W2/.test(await mvmText(p)),"MVM");const M=()=>p.f("mvm.html"),items=()=>M().$$eval("#all:not([hidden]) p",a=>a.map(x=>[...x.children].map(c=>c.textContent).join(" ")));
 // locked: specials only, and nothing of the item tab is asked for or kept
 await M().fill("#q","菌");await p.pass(3000);A.deepEqual(await items(),[]);A.match(await M().textContent("#tb"),/善存益生菌/);const all=async()=>(await p.all()).join("")+JSON.stringify(await p.evaluate(()=>({...localStorage,...sessionStorage})));A.doesNotMatch(await all(),/機密菌|乙種菌|600011/);A.ok(!g.log.some(x=>/"layout"/.test(x.b||"")));
 A.equal(g.post({action:"layout"}).locked,true,"the script refuses it too");
 await unlock(p);await p.tab("MVM");await M().waitForSelector("body.edit");await M().fill("#q","");await M().fill("#q","菌");await p.until(async()=>(await items()).length===7,"items");A.ok((await items()).includes("機密菌 600011"));
 const T=await M().textContent("#tb");A.match(T,/善存益生菌/);A.doesNotMatch(T,/機密菌/,"never among the specials");await p.shot("mvm-items");
 const [a,t]=await M().evaluate(()=>[document.getElementById("all").getBoundingClientRect().bottom,document.querySelector(".scroll").getBoundingClientRect().top]);A.ok(a<=t,"a block of its own");
 await M().fill("#q","葉黃");A.deepEqual(await items(),["葉黃素 600016","葉黃素 600017"]);A.match(await M().textContent("#tb"),/找不到/);await M().fill("#q","益生");A.deepEqual(await items(),["善存菌 145212"]);await M().fill("#q","600011");A.deepEqual(await items(),["機密菌 600011"]);
 await M().fill("#q","");A.deepEqual(await items(),[]);await M().fill("#q","菌");await M().tap("#td0");A.deepEqual(await items(),[]);await M().tap("#td0");await M().fill("#q","菌");A.equal((await items()).length,7);
 // 貨架 leaves its copy of the names; locking takes everything away
 await p.tab("貨架");await p.until(async()=>{await p.pass(500);return /機密菌/.test(await p.evaluate(()=>localStorage.getItem("rack-names")||""))},"copy");await p.tab("MVM");
 await p.tap("#key");await p.tap('[data-do="shut"]');await p.until(async()=>(await p.tabs()).length===2,"locked");await p.until(async()=>(await items()).length===0,"gone at once");
 A.doesNotMatch(await M().evaluate(()=>document.documentElement.outerHTML),/機密菌|600011/);A.equal(await p.evaluate(()=>localStorage.getItem("rack-names")),null);
 await p.reload();await p.until(async()=>/P5W1W2/.test(await mvmText(p)),"MVM again");await M().fill("#q","菌");await p.pass(3000);A.deepEqual(await items(),[]);A.doesNotMatch(await all(),/機密菌|600011/);
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 貨架, the floor: a forklift brings every pallet of a product, and those of 下貨單; one is dragged to 補貨, 待補 or 不補",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}},c=(k,v)=>{o.kv["c:"+k]={t,v}};
  [["600001","口罩"],["600002","善存菌"],["600003","鈣粉"],["600004","西洋蔘片"],["600005","魚油"],["600006","AD"],["600007","中將湯"]].forEach(([i,v])=>{o.kv["n:"+i]={t,v}});
  c("311:C8",[["600001","3109","120"]]);c("311:B1",[["600001","3109","130"]]);c("205:A12",[["600001","3110","240"],["600002","2801","5"]]);
  c("311:A2",[["600003","2809","5"]]);c("311:A3",[["600005","2809","5"]]);c("311:A4",[["600006","2809","5"]]);c("311:A5",[["600007","2809","5"]]);
  ["600001","600003","600004","600006","600007"].forEach((i,n)=>{o.kv["m:work:"+i]={t:t+n,v:"u"}});o.kv["m:work:600005"]={t,v:"s"};
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},g.now()-60000);
 await p.go();await p.tab("貨架");await p.pass(3000);const R=p.f("rack.html");await R.waitForSelector("#list .l");
 const goods=()=>R.evaluate(()=>{const k=JSON.parse(localStorage.getItem("rack-v1")).kv;return JSON.stringify(Object.keys(k).filter(x=>x[0]==="c").sort().map(x=>[x,k[x].v]))}),before=await goods();
 const down=()=>R.$$eval(".c.dn",a=>a.map(c=>c.dataset.pos).sort().join()),signs=w=>R.$$eval(`#${w} .ld`,a=>a.map(e=>[...e.querySelector(".sg").children].map(x=>x.textContent).join(" ")+(e.classList.contains("dn")?"*":"")).join()),truck=()=>R.evaluate(()=>document.querySelectorAll("canvas.haul").length);
 const run=async ms=>{for(let i=0;i<ms;i+=50)await p.clock.runFor(50)},tap=async i=>{await R.tap(`#list .l[data-key="${i}"]`);await run(350)},shut=()=>R.evaluate(()=>document.getElementById("vdim").click()),lines=()=>R.$$eval('#list .l[data-s="a"]:not(.no)',a=>a.map(l=>l.dataset.key).sort().join());
 const cd=await p.context().newCDPSession(p),top=await p.evaluate(()=>[...document.querySelectorAll("iframe")].find(f=>f.src.includes("rack")).getBoundingClientRect().top),at=(type,x,y)=>cd.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x,y:y+top}]});
 const mid=q=>R.$eval(q,e=>{const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]});
 const drag=async(w,pos,bay,shot)=>{const [x,y]=await mid(`#${w} .ld[data-pos="${pos}"]`),up=y=>at("touchMove",x,y);await at("touchStart",x,y);await up(y+8);await up(y+16);A.equal(await R.isVisible(`#${w} .bays`),true);const [u,v]=await mid(`#${w} .bay.${bay}`);for(let i=1;i<=6;i++)await at("touchMove",x+(u-x)*i/6,y+(v-y)*i/6);
  A.equal(await R.$$eval(`#${w} .bay.over`,a=>a.map(b=>b.dataset.k).join()),bay==="out"?"out":bay);if(shot)await p.shot(shot);await at("touchEnd");await run(500);await R.evaluate(()=>new Promise(r=>r()))};
 const wait3=()=>new Promise(r=>setTimeout(r,450));
 A.equal(await down(),"311:A2,311:A4,311:A5,311:C8");
 // every pallet stands there with its sign after half a second; the forklift is gone by itself
 await tap(600001);A.equal(await truck(),1);await run(200);await p.shot("floor-run");A.equal(await truck(),1);await run(400);A.equal(await truck(),0);await p.shot("floor");
 A.equal(await signs("vdim"),"311 C8*,311 B1,205 A12");A.equal(await R.isVisible("#vdim .bays"),false,"only while one is dragged");
 // the floor is no higher than the pallets need, 補貨 begins right under it, in sight and working
 const edge=w=>R.evaluate(w=>{const d=document.getElementById(w),b=d.getBoundingClientRect().bottom,L=[...d.querySelectorAll(".ld")].map(e=>e.getBoundingClientRect()),x=d.querySelector(".box").getBoundingClientRect().bottom,z=document.getElementById("sc").getBoundingClientRect().top;
  return [Math.abs(b-z)<1.5,Math.min(...L.map(r=>r.top))-x<=16,b-Math.max(...L.map(r=>r.bottom))<=16,b<innerHeight*.8]},w);A.deepEqual(await edge("vdim"),[true,true,true,true]);
 A.ok(await R.$$eval("#vdim .ld",a=>a.every(e=>{const r=e.getBoundingClientRect(),b={top:e.closest(".dim").getBoundingClientRect().bottom-4},w=e.closest(".dim").querySelector(".box").getBoundingClientRect(),s=getComputedStyle(e);return s.opacity==="1"&&!e.style.transform&&r.left>=0&&r.right<=innerWidth&&r.top>=w.bottom&&r.bottom<=b.top&&[...e.querySelectorAll(".sg,.tg")].every(x=>x.scrollWidth<=x.clientWidth+1)})),"all in sight, nothing cut");
 // each lists what is on it as its place on the rack does: the same lines, colours, fill and dashes; the product of the window marked
 const load=(w,pos)=>R.$eval(`#${w} .ld[data-pos="${pos}"]`,e=>[...e.querySelectorAll(".tg")].map(t=>t.textContent+":"+t.className.slice(3)).join()),rgb=(q,k)=>R.$eval(q,(e,k)=>getComputedStyle(e)[k],k);
 A.equal(await load("vdim","205:A12"),"口罩: me,善存菌:","black: it comes down from 311 C8");A.equal(await load("vdim","311:C8"),"口罩:u me");A.equal(await rgb('#vdim .ld[data-pos="311:C8"] .gd',"backgroundColor"),"rgb(255, 240, 240)");A.equal(await rgb('#vdim .ld[data-pos="311:B1"] .gd',"backgroundColor"),"rgb(251, 250, 245)");
 // a tap opens the pallet's own window over it; closed again the floor shows what was changed, no second run. The second tap of two does not close it
 {const back4=await rackAsNow(p,R),open=async(w,pos)=>{await R.tap(w==="sdim"?`#sl .x[data-pos="${pos}"]`:`#${w} .ld[data-pos="${pos}"]`);await R.evaluate(()=>document.getElementById("dim").click());A.equal(await R.isVisible("#dim"),true);await run(500)},close=()=>R.evaluate(()=>document.getElementById("dim").click());
  await open("vdim","205:A12");A.equal(await R.textContent("#bt"),"205 A12");await p.shot("floor-open");await R.tap("#chk");await R.tap("#take");await R.tap('#bl .l:nth-child(2) .dt');await close();
  A.equal(await R.isVisible("#vdim"),true);A.equal(await truck(),0);A.equal(await signs("vdim"),"311 C8*,311 B1,205 A12*");A.equal(await load("vdim","205:A12"),"口罩:u me,善存菌:s");A.match(await rgb('#vdim .ld[data-pos="205:A12"] .gd',"borderTopStyle"),/dashed/);
  // held a little long without moving: a tap too. Off the list in there: the window stays
  const [x,y]=await mid('#vdim .ld[data-pos="205:A12"]');await at("touchStart",x,y);await run(400);await at("touchEnd");await run(500);A.equal(await R.isVisible("#dim"),true);A.equal(await R.isVisible("#gh"),false);
  await R.tap('#bl .l:nth-child(1) .dt');await close();A.equal(await R.isVisible("#vdim"),true);A.equal((await signs("vdim")).split(",").length,3);await shut();await back4();A.equal(await down(),"311:A2,311:A4,311:A5,311:C8");A.equal(await goods(),before);
  await R.tap("#slip");await run(700);await open("sdim","311:A4");A.equal(await R.textContent("#bt"),"311 A4");await close();A.equal(await slipUp(R),true);A.equal(await truck(),0);await R.evaluate(()=>document.getElementById("sdim").click());await tap(600001);await run(700)}
 // 補貨 under the floor works: another product, 下貨單 and back, the window changes; dragged out and back again nothing happens
 await tap(600003);A.equal(await signs("vdim"),"311 A2*");await R.tap("#slip");A.equal(await R.isVisible("#vdim"),false);A.equal(await slipUp(R),true);await run(700);{const [x,y]=await mid("#slip");await at("touchStart",x,y);await at("touchEnd")}await run(50);A.equal(await slipUp(R),false,"the button takes it off again");await run(400);await tap(600001);A.equal(await slipUp(R),false);await run(700);A.equal(await signs("vdim"),"311 C8*,311 B1,205 A12");
 {const [x,y]=await mid('#vdim .ld[data-pos="311:B1"]');await at("touchStart",x,y);await at("touchMove",x+80,y+40);await at("touchMove",x,y);await at("touchEnd");await run(400);A.equal(await R.isVisible("#dim"),false);A.equal(await R.isVisible("#vdim"),true)}
 // only the list slides: the head stays under the floor, the rack does not show; the page is back where it was afterwards
 {await shut();const at0=await R.$eval("#sc",s=>s.scrollTop=30);const was=await R.$eval("#zone",e=>e.getBoundingClientRect().top);await tap(600001);await run(600);
  const see=()=>R.evaluate(()=>{const t=q=>document.querySelector(q).getBoundingClientRect().top;return [t("#sc"),t("#ex"),document.elementFromPoint(innerWidth/2,innerHeight-5).closest("#grid")===null,getComputedStyle(document.getElementById("grid")).visibility]}),a=await see();
  await R.evaluate(()=>{const l=document.getElementById("list");l.style.paddingBottom="900px";document.getElementById("sc").scrollTop=400});A.ok(await R.$eval("#sc",s=>s.scrollTop)===400);A.deepEqual(await see(),a);A.equal(a[3],"hidden");A.ok(Math.abs(a[0]-await R.$eval("#vdim",e=>e.getBoundingClientRect().bottom))<1);
  await R.evaluate(()=>{document.getElementById("list").style.paddingBottom=""});await shut();A.equal(await R.$eval("#zone",e=>e.getBoundingClientRect().top),was);await R.$eval("#sc",s=>{s.scrollTop=0});await tap(600001);await run(600)}
 // a short drag, or one let go on the floor, does nothing
 {const [x,y]=await mid('#vdim .ld[data-pos="311:B1"]');await at("touchStart",x,y);await at("touchMove",x+30,y+20);await at("touchEnd");await run(400);A.equal(await R.isVisible("#vdim"),true);A.equal(await down(),"311:A2,311:A4,311:A5,311:C8");A.equal(await R.isVisible("#gh"),false)}
 // 補貨: beside the one that came down already; in the list it stands with each of them
 await drag("vdim","205:A12","a","floor-drag");A.equal(await down(),"205:A12,311:A2,311:A4,311:A5,311:C8");await drag("vdim","311:B1","a");A.equal(await down(),"205:A12,311:A2,311:A4,311:A5,311:B1,311:C8");A.equal(await signs("vdim"),"311 C8*,311 B1*,205 A12*");A.equal(await lines(),"600001,600003,600006,600007");
 // 不補: only that one stays up; it keeps its place on the floor, white, and can be put on 補貨 again; no question as long as another one brings the product
 await drag("vdim","311:C8","out");A.equal(await down(),"205:A12,311:A2,311:A4,311:A5,311:B1");A.equal(await signs("vdim"),"311 C8,311 B1*,205 A12*");A.equal(await rgb('#vdim .ld[data-pos="311:C8"] .gd',"backgroundColor"),"rgb(251, 250, 245)");A.equal(await R.isVisible("#mdim"),false);
 await drag("vdim","311:C8","a");A.equal(await signs("vdim"),"311 C8*,311 B1*,205 A12*");await drag("vdim","311:C8","out");A.equal(await signs("vdim"),"311 C8,311 B1*,205 A12*");await p.shot("floor-two");
 // a tap beside the pallets closes; opened anew all of them are there; a tap during the run ends it, the window stays
 await R.tap("#vdim .yd",{position:{x:4,y:4}});A.equal(await R.isVisible("#vdim"),false);await run(200);await tap(600001);await run(150);await R.tap("#vdim .yd",{position:{x:4,y:4}});A.equal(await truck(),0);A.equal(await R.isVisible("#vdim"),true);A.equal((await signs("vdim")).split(",").sort().join(),"205 A12*,311 B1*,311 C8");
 // 待補: only that pallet while another one comes down (the product stays 要補); with the last one the product is 待補. Back to 補貨 from there: exactly the one that was dragged
 await drag("vdim","311:C8","w");A.equal(await down(),"205:A12,311:A2,311:A4,311:A5,311:B1","one that does not come down anyway");
 await drag("vdim","311:B1","w");A.equal(await down(),"205:A12,311:A2,311:A4,311:A5");A.equal(await lines(),"600001,600003,600006,600007");A.equal(await R.$$eval("#vdim .bay.now",a=>a.length),0);
 await drag("vdim","205:A12","w");A.equal(await down(),"311:A2,311:A4,311:A5");A.equal(await R.$$eval('#list .l[data-s="w"]',a=>a.map(l=>l.dataset.key).sort().join()),"600001,600005");A.equal(await R.$$eval("#vdim .bay.now",a=>a.length),1);
 await drag("vdim","205:A12","a");A.equal(await down(),"205:A12,311:A2,311:A4,311:A5");A.equal(await lines(),"600001,600003,600006,600007");
 // 下貨單: the paper form over the page, only the lines with a pallet; no forklift, nothing asked about 缺貨. It comes up in .3s and can be used at once
 const form=()=>R.$$eval("#sl .x",a=>a.map(x=>[...x.children].map(y=>y.textContent).join())),fade=()=>R.$eval("#sdim",e=>{const s=getComputedStyle(e);return [s.transitionDuration.split(",")[0],s.visibility,s.pointerEvents]});
 await shut();await R.tap("#slip");A.equal(await R.isVisible("#mdim"),false);A.equal(await truck(),0);A.equal(await R.$$eval("#sdim .ld",a=>a.length),0);A.deepEqual(await fade(),["0.3s","visible","auto"]);await wait3();await p.shot("floor-slip");
 A.deepEqual(await form(),["1,600003,鈣粉,311,A2","2,600006,AD,311,A4","3,600007,中將湯,311,A5","4,600001,口罩,205,A12"]);A.equal(await R.getAttribute("#slip","aria-pressed"),"true");
 A.ok(await R.$eval("#sdim .box",b=>{const r=b.getBoundingClientRect(),q=document.getElementById("slip").getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&(r.bottom<=q.top||r.top>=q.bottom)}),"its button stays in sight");
 // a tap beside it hides it, and what is under it is not touched; it fades as long, and is out of the way at once
 {const [x,y]=[20,await R.$eval("#sdim .box",b=>{const r=b.getBoundingClientRect();return r.top>40?r.top/2:(r.bottom+innerHeight)/2})];await at("touchStart",x,y);await at("touchEnd");await run(50);A.equal(await slipUp(R),false);A.equal((await fade())[2],"none");A.equal(await R.isVisible("#dim"),false);await run(400);await wait3();A.equal(await R.isVisible("#sdim"),false)}
 // a tap on a line opens that pallet; what is changed there shows on it afterwards
 await R.tap("#slip");await R.tap('#sl .x[data-pos="311:A4"]');A.equal(await R.textContent("#bt"),"311 A4");await run(500);await R.tap("#take");A.equal(await R.textContent("#ms"),"600006 AD 沒補到 請確認");await R.tap(`#mn button:text-is("還是要補")`);await R.evaluate(()=>document.getElementById("dim").click());A.equal(await slipAt(R),"311:A2,311:A5,205:A12");await run(400);
 // only now it is asked for again, 缺貨 never
 await R.evaluate(()=>document.getElementById("sdim").click());A.equal(await slipUp(R),false);await R.tap("#slip");A.equal(await R.textContent("#ms"),"600006 AD 沒補到 請確認");await R.tap(`#mn button:text-is("還是要補")`);await R.evaluate(()=>document.getElementById("sdim").click());A.equal(await truck(),0);
 // what is on the pallets was never touched; 復原 goes back step by step
 A.equal(await goods(),before);await R.tap("#undo");A.equal(await down(),"205:A12,311:A2,311:A4,311:A5");
 // ten products on one pallet: every name in sight, under a product and under 下貨單
 for(const [w,go] of [["vdim",()=>tap(600007)]]){
  await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1"));o.kv["c:311:A5"]={t,v:[["600007","2809","5"],...Array.from({length:9},(_,i)=>["60001"+i,"2809","5"])]};for(let i=0;i<9;i++)o.kv["n:60001"+i]={t,v:"正官庄禮袋"+i};o.rev=t+199;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(o.rev))},g.now());
  await R.evaluate(()=>dispatchEvent(new StorageEvent("storage",{key:"rack-v1-rev"})));await p.pass(300);await go();await run(700);if(await R.isVisible("#mdim"))await R.tap("#mn button");await p.shot("floor-ten-"+w);
  A.deepEqual(await R.$eval(`#${w} .ld[data-pos="311:A5"]`,e=>{const b=e.querySelector(".gd").getBoundingClientRect(),T=[...e.querySelectorAll(".tg,.nm")];return [T.length,T.every(t=>t.scrollWidth<=t.clientWidth+1&&t.getBoundingClientRect().bottom<=b.bottom+1)]}),[10,true]);await R.evaluate(w=>document.getElementById(w).click(),w)}
 // out of stock: no floor; 減少動態效果: no forklift, the pallets are there
 await tap(600004);A.equal(await R.isVisible("#vdim .yd"),false);await shut();await p.emulateMedia({reducedMotion:"reduce"});await tap(600001);A.equal(await truck(),0);A.equal((await signs("vdim")).split(",").length,3);
 // a pallet with another product to restock comes down all the same, only the one dragged is 待補
 await shut();await R.evaluate(()=>{const b=document.getElementById("fx"),n=document.getElementById("find");b.click();n.value="600002";n.dispatchEvent(new Event("input",{bubbles:true}));b.click();b.click();document.getElementById("fc").click()});await tap(600001);A.equal(await signs("vdim"),"205 A12*,311 B1,311 C8");
 await drag("vdim","311:C8","a");await drag("vdim","205:A12","w");A.equal(await down(),"205:A12,311:A2,311:A4,311:A5,311:C8","needed for 善存菌");A.equal(await lines(),"600001,600002,600003,600006,600007");
 await drag("vdim","311:C8","w");A.equal(await down(),"205:A12,311:A2,311:A4,311:A5","the other one still brings it");A.equal(await lines(),"600001,600002,600003,600006,600007");
 await drag("vdim","205:A12","w");A.equal(await down(),"205:A12,311:A2,311:A4,311:A5");A.equal(await lines(),"600002,600003,600006,600007");A.equal(await R.$$eval('#list .l[data-s="w"]',a=>a.map(l=>l.dataset.key).sort().join()),"600001,600005");
 await drag("vdim","205:A12","a");A.equal(await lines(),"600001,600002,600003,600006,600007");
 // the last one on 不補: asked about, and off the list or not, window and pallet stay
 await shut();await tap(600003);await drag("vdim","311:A2","out");A.equal(await R.textContent("#ms"),"600003 鈣粉 沒補到 請確認");await R.tap('#mn button:text-is("還是要補")');A.equal(await signs("vdim"),"311 A2");
 await drag("vdim","311:A2","a");A.equal(await signs("vdim"),"311 A2*");await drag("vdim","311:A2","out");await R.tap('#mn button:text-is("不補了")');A.equal(await R.isVisible("#vdim"),true);A.equal(await signs("vdim"),"311 A2");A.equal((await lines()).includes("600003"),false);await drag("vdim","311:A2","a");A.equal((await lines()).includes("600003"),true);
 // it is one row in 純補貨 for each pallet too
 await shut();await tap(600001);await drag("vdim","311:C8","a");await shut();await p.pass(1500);await p.tab("純補貨");await p.pass(1500);const Y=p.f("layout.html");await p.until(async()=>{await p.pass(300);const t=await Y.evaluate(()=>[...document.querySelectorAll("#stage .fx.sc")].map(e=>e.textContent).join());return /600001,口罩,311,C8/.test(t)&&/600002,善存菌．口罩,205,A12|600001,口罩．善存菌,205,A12/.test(t)},"both in 純補貨");
 // more of them
 await p.evaluate(t=>{const o=JSON.parse(localStorage.getItem("rack-v1"));for(let i=1;i<5;i++){o.kv["c:311:B"+(i+4)]={t,v:[["60002"+i,"2809","5"]]};o.kv["n:60002"+i]={t,v:"貨"+i};o.kv["m:work:60002"+i]={t,v:"u"}}o.rev=t+299;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(o.rev))},g.now());
 await p.tab("貨架");await R.evaluate(()=>dispatchEvent(new StorageEvent("storage",{key:"rack-v1-rev"})));await p.pass(500);await R.tap("#slip");await run(700);if(await R.isVisible("#mdim"))await R.tap("#mn button");await p.shot("floor-many");
 A.ok((await slipAt(R)).split(",").length>4);A.ok(await R.$eval("#sdim .box",b=>b.getBoundingClientRect().bottom<=innerHeight-30&&b.getBoundingClientRect().top>=30),"always room beside it");
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": same 效期: of the pallets with one item only, C first, then the smaller 數量; the others as before",async()=>{
 const g=locked(),p=await device(g,phone);await p.go();await unlock(p);await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");await p.f("rack.html").waitForSelector(".c");await p.pass(2000);
 const blank=await p.evaluate(()=>localStorage.getItem("rack-v1"));let n=0;const X="600001",Y="600002",Z="600003";
 const slip=R=>R.evaluate(()=>{document.getElementById("slip").click();const v=[...document.querySelectorAll("#sl .x")].map(e=>e.dataset.pos).join();document.getElementById("sdim").click();return v});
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
 await downs({"311:A1":[[X,"2805","50"]],"311:A2":[[X,"2805","5"]],"311:A3":[[Z,"2805","5"]]},"311:A3","待補 brings none down",{[X]:"s",[Z]:"u"});
 // 補 by hand keeps the pallet that was chosen by hand
 await downs({"311:A1":[[X,"2805","50"]],"311:A2":[[X,"2805","5"]]},"311:A2","before 補");const R=p.f("rack.html");
 await R.evaluate(()=>{const c=document.querySelector('.c[data-pos="311:A2"]');c.dispatchEvent(new MouseEvent("click",{bubbles:true}))});await p.pass(400);await R.tap("#take");await R.tap("#mn button");await R.evaluate(()=>document.getElementById("dim").click());
 await R.evaluate(()=>{const c=document.querySelector('.c[data-pos="311:A1"]');c.dispatchEvent(new MouseEvent("click",{bubbles:true}))});await p.pass(400);await R.tap("#take");
 A.equal(await slip(R),"311:A1","by hand");
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 匯出, locked only PDF and JPG, unlocked also Excel: one file with every tab",async()=>{
 const g=locked(),p=await device(g,phone);
 await p.context().addInitScript(()=>{const put=async f=>{top.saved={name:f.name,type:f.type,b:Array.from(new Uint8Array(await f.arrayBuffer()))}};
  if(/iPhone/.test(navigator.userAgent)){navigator.canShare=()=>true;navigator.share=async d=>{if(!navigator.userActivation.isActive)throw new DOMException("","NotAllowedError");await put(d.files[0])}}
  else{const c=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(!this.download)return c.call(this);const n=this.download;fetch(this.href).then(r=>r.blob()).then(b=>put(new File([b],n,{type:b.type})))}}});
 const ask=async f=>{await p.tap("#ex");await f.waitForSelector("dialog[open] .ch");return f.$$eval("dialog[open] .ch",b=>b.map(x=>x.textContent))};
 const file=async()=>{await p.until(()=>p.evaluate(()=>!!window.saved),"saved");const s=await p.evaluate(()=>{const s=window.saved;delete window.saved;return s});return {...s,z:unzip(Buffer.from(s.b))}};
 await p.go();const M=p.f("mvm.html");await p.until(async()=>/P5W1W2/.test(await mvmText(p)),"MVM");
 // locked: no Excel, and nothing is gathered
 A.deepEqual(await ask(M),["PDF","JPG"]);await p.shot("export-locked");await p.pass(3000);A.doesNotMatch(await M.evaluate(()=>document.body.innerText),/Excel/);A.equal(p.frames().filter(f=>/layout|rack/.test(f.url())).length,0);await M.tap("dialog[open] #dn");
 // what is on the server: a list and a pallet
 const b64=o=>Buffer.from(JSON.stringify(o)).toString("base64"),t=g.now()-1000;
 A.ok(g.post({action:"rack",op:"put",token:g.tok,d:b64({"c:311:A2":[t,[["555001","2805","12"],["555002","2806","3",1]]],"c:311:A4":[t,[["555009","2805","1"],["555002","2901","4"]]],"m:work:555009":[t,"u"],"m:work:555002":[t,"s"],"c:205:C18":[t,[["555003","","7"]]],"c:001:A9":[t,[["555001","",""],["00000","",""],["555003","",""],["555010","",""]]],"c:205:B9":[t,[["555010","2905",""]]],"m:work:555001":[t,"u"]})}).ok);
 A.ok(g.post({action:"work",op:"put",token:g.tok,k:"work",ts:t,id:"abcd1234",i:0,n:1,d:b64({date:"2026-12-28",rows:[{slot:"D1",item:"555002",name:"機密乙"},{slot:"W1",item:"",name:"指示甲\n▲ 指示乙",note:true}],free:[{id:"RB",ux:0,uy:0,uw:4,uh:12,rb:true},{id:"W1",ux:4,uy:0,uw:4,uh:4,name:"",label:false}],note:"手寫一行",ts:t})}).ok);
 // from MVM right after unlocking: 貨架 was never open
 await unlock(p);await p.tab("MVM");await p.until(()=>M.evaluate(()=>document.body.classList.contains("edit")),"unlocked MVM");
 A.deepEqual(await ask(M),["PDF","JPG","Excel"]);await p.shot("export-open");await p.pass(1500);await M.tap('dialog[open] .ch:text-is("Excel")');
 const again=async()=>{if(await p.evaluate(()=>!!window.saved))return true;const b=await M.$('dialog[open] .ch:text-is("Excel")');if(!b||(await M.$$("dialog[open] .ch")).length>1)return false;await b.tap();return true};
 await p.until(again,"the file, or the question once more");
 const f=await file(),z=f.z;A.match(f.name,/^藥局專用_\d{4}-\d\d-\d\d\.xlsx$/);if(process.env.SHOTS)fs.writeFileSync(path.join(process.env.SHOTS,phone+".xlsx"),Buffer.from(f.b));
 const names=[...z["xl/workbook.xml"].matchAll(/<sheet name="([^"]+)"/g)].map(m=>m[1]);
 A.deepEqual(names,["FY27 MVM","FY26 MVM","預計排面","工作清單","待動排面","純補貨","貨架","OTC","Layout","Code","清單","貨架明細"]);
 const T=z["xl/sharedStrings.xml"].match(/<si>.*?<\/si>/gs),of=n=>z[`xl/worksheets/sheet${names.indexOf(n)+1}.xml`].replace(/ t="s"><v>(\d+)<\/v>/g,(m,i)=>">"+T[i]);
 for(const [n,re] of [["FY27 MVM",/<v>271301<\/v>/],["FY27 MVM",/P13W3W4/],["FY26 MVM",/<v>260101<\/v>/],["預計排面",/機密甲/],["純補貨",/手寫一行/],["純補貨",/藥局下貨單/],["純補貨",/指示甲\s*<\/t>[\s\S]*指示乙/],["工作清單",/指示甲\s*<\/t>[\s\S]*指示乙/],["純補貨",/機密甲/],["工作清單",/機密乙/],["貨架",/機密丙/],["貨架",/E81721/],["Layout",/機密甲/],["清單",/<v>555001<\/v>/],["OTC",/<v>555003<\/v>/],["OTC",/<v>12<\/v>/],["OTC",/<v>555010<\/v>[\s\S]*>🈶</],["貨架明細",/>2805</],["貨架明細",/要補/]])A.match(of(n),re,n);
 A.equal((of("FY27 MVM").match(/<v>270501<\/v>/g)||[]).length,1,"each special once");A.doesNotMatch(of("待動排面"),/機密/);
 A.equal((of("貨架").match(/<v>555002<\/v>/g)||[]).length,1,"待補 once, with both places");A.match(of("貨架"),/>311 A2\n311 A4</);
 // the pages are as they were
 A.equal(await p.textContent("#tabs .on"),"MVM");A.equal(await p.textContent("#ex"),"匯出");A.equal(await M.$("#exp"),null);
 // from the floor plan and 貨架: the same file. PDF and JPG are still those of the tab
 await p.tab("工作清單");const Y=p.f("layout.html");await p.until(()=>Y.evaluate(()=>/手寫一行/.test(document.getElementById("stage").textContent)),"the list is drawn");const before=await Y.evaluate(()=>document.getElementById("stage").innerHTML);A.deepEqual(await ask(Y),["PDF","JPG","Excel"]);await p.pass(1500);
 await p.until(async()=>{if(await p.evaluate(()=>!!window.saved))return true;const b=await Y.$('dialog[open] .ch:text-is("Excel")');if(b)await b.tap().catch(()=>{});return false},"file from the floor plan");
 A.deepEqual(Object.keys((await file()).z).length,Object.keys(z).length);A.ok(await Y.evaluate(()=>document.getElementById("stage").innerHTML)===before,"the floor plan is as it was");A.equal(await p.textContent("#tabs .on"),"工作清單");
 await ask(Y);await Y.tap('dialog[open] .ch:text-is("JPG")');await p.until(()=>p.evaluate(()=>!!window.saved),"JPG");A.match(await p.evaluate(()=>{const n=window.saved.name;delete window.saved;return n}),/^藥局工作清單_.*\.jpg$/);
 await p.tab("純補貨");await p.pass(500);A.deepEqual(await ask(Y),["PDF","JPG","Excel","備份／還原"]);await p.shot("export-rack");await p.pass(1500);
 await p.until(async()=>{if(await p.evaluate(()=>!!window.saved))return true;const b=await Y.$('dialog[open] .ch:text-is("Excel")');if(b)await b.tap().catch(()=>{});return false},"file from 貨架");await file();
 await p.pass(500);await ask(Y);await Y.tap('dialog[open] .ch:text-is("PDF")');await p.until(()=>p.evaluate(()=>!!window.saved),"PDF");A.match(await p.evaluate(()=>{const n=window.saved.name;delete window.saved;return n}),/^藥局純補貨_.*\.pdf$/);
 // offline: said, and nothing half is written; PDF is still there
 await p.tab("MVM");g.down=true;await ask(M);await M.tap('dialog[open] .ch:text-is("Excel")');for(let i=0;i<10;i++){await p.pass(5000);await new Promise(r=>setTimeout(r,60))}
 await p.until(async()=>/連不上/.test(await M.textContent("dialog[open]")),"offline");await M.tap("dialog[open] #dy");g.down=false;A.ok(!await p.evaluate(()=>window.saved));
 // locked while the question is open: Excel goes
 await ask(M);await p.evaluate(()=>LOCK.shut());await p.until(async()=>(await p.tabs()).length===2,"locked");A.equal(await M.$$eval("dialog[open] .ch",b=>b.filter(x=>x.textContent==="Excel").length),0);
 await p.until(async()=>!await M.$("dialog[open]"),"closed");A.deepEqual(await ask(M),["PDF","JPG"]);
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 匯出 on 貨架 shows 純補貨, which is no tab: back, the sizes with a slider, 備份／還原, a phone that stood on the old tab",async()=>{
 const g=locked();A.ok(g.post({action:"rack",op:"put",token:g.tok,d:Buffer.from(JSON.stringify({"n:600001":[1,"新寶"],"c:311:A2":[1,[["600001","2805","12"]]],"m:work:600001":[1,"u"]})).toString("base64")}).ok);
 A.ok(g.post({action:"work",op:"put",token:g.tok,k:"work",ts:g.now()-1000,id:"abcd1234",i:0,n:1,d:Buffer.from(JSON.stringify({date:"2026-12-29",rows:[],note:"新寶\n手寫一行",ts:g.now()-1000})).toString("base64")}).ok);
 const p=await device(g,phone);await p.go();await unlock(p);
 // the order of the tabs as that phone has it, 純補貨 among them, and the tab it stood on
 await p.evaluate(()=>{localStorage.setItem("shell-order-v1",JSON.stringify(["pure","rack","work","mvm","main","work2","lay","boss"]));sessionStorage.setItem("shell-tab-v1","pure")});await p.go();
 A.deepEqual(await p.tabs(),["貨架","工作清單","MVM","預計排面","待動排面","Layout","Code"]);A.equal(await p.textContent("#tabs .on"),"貨架");
 await p.until(()=>p.f("rack.html").$(".c"),"rack");const R=p.f("rack.html"),Y=p.f("layout.html"),on=()=>p.$$eval("iframe.on",f=>f.map(x=>x.id).join()),stage=()=>Y.evaluate(()=>document.getElementById("stage").innerText);
 await p.pass(3000);A.equal(await on(),"rack");await p.tap("#ex");await p.until(async()=>{await p.pass(500);return /新寶[\s\S]*藥局下貨單[\s\S]*600001[\s\S]*A2/.test(await stage())},"補貨 above, 下貨單 below");
 A.equal(await on(),"lay");A.equal(await p.textContent("#tabs .on"),"貨架");A.equal(await R.isVisible("#mdim"),false);await p.pass(500);await p.shot("sheet");
 // the whole sheet is there, and no button lies on another
 A.ok(await Y.evaluate(()=>{const s=document.getElementById("stage").getBoundingClientRect(),b=["px","pbv","pbc","pbf","pbm"].map(i=>document.getElementById(i).getBoundingClientRect());return s.left>=0&&s.right<=innerWidth&&s.top>=0&&b.every((x,i)=>x.left>=0&&x.right<=innerWidth&&x.bottom<=innerHeight&&(!i||x.left>=b[i-1].right))}));
 // a real finger on the slider
 await Y.tap("#pbf");await p.shot("sheet-slider");const b=await Y.locator('#pt input[data-f="ps"]').boundingBox(),size=()=>Y.$eval("#stage .fx.sc",e=>parseFloat(e.style.fontSize)),was=await size();await p.touchscreen.tap(b.x+b.width*.25,b.y+b.height/2);await p.until(async()=>await size()<was,"smaller");
 const fs1=await p.evaluate(()=>JSON.parse(localStorage.getItem("worklist-v1")).fs);A.equal(fs1.ps,await size());A.equal(fs1.pz,undefined);A.ok(await Y.evaluate(()=>[...document.querySelectorAll("#pt .rw")].every(r=>r.getBoundingClientRect().height<50)),"one row each");
 // 返回, the tab itself, another tab: each puts it away; it opens anew without the sliders, with the size kept
 await Y.tap("#pt [data-x]");await Y.tap("#px");await p.until(async()=>await on()==="rack","back");await p.tap("#ex");await p.until(async()=>await on()==="lay"&&await Y.isVisible("#px"),"again");A.equal(await size(),fs1.ps);await Y.tap("#pbf");
 await p.tab("貨架");await p.until(async()=>await on()==="rack","the tab");await p.tap("#ex");await p.until(async()=>await Y.isVisible("#px")&&!await Y.isVisible("#pt"),"no sliders");
 await p.tab("工作清單");await p.until(()=>Y.evaluate(()=>document.getElementById("stage").offsetWidth===1500&&!document.body.classList.contains("pure")),"工作清單");A.equal(await Y.isVisible("#px"),false);await p.tab("MVM");A.equal(await on(),"mvm");
 // with a pallet open too: 備份／還原 is 貨架's own question, over it
 await p.tab("貨架");await R.evaluate(()=>document.querySelector('.c[data-pos="311:A2"]').click());A.equal(await R.isVisible("#dim"),true);await p.tap("#ex");await p.until(()=>Y.isVisible("#px"),"sheet");await p.tap("#ex");await Y.waitForSelector("dialog[open] .ch");await Y.tap('dialog[open] .ch:text-is("備份／還原")');
 await R.waitForSelector("#mn button");A.equal(await on(),"rack");A.deepEqual(await R.$$eval("#mn button",b=>b.map(x=>x.textContent)),["備份","還原"]);A.match(await R.textContent("#ms"),/311：1 版/);await p.shot("backup");
 const [file]=await Promise.all([p.waitForEvent("filechooser"),R.tap('#mn button:text-is("還原")')]);A.ok(file);
 // locked while it is open: gone, and after unlocking 貨架 is there
 await p.tap("#ex");await p.until(()=>Y.isVisible("#px"),"sheet");await p.evaluate(()=>LOCK.shut());await p.until(async()=>(await p.tabs()).length===2,"locked");A.equal(await on(),"");await p.fill("#p1",PW);await p.tap("#card .go");await p.until(async()=>await on()==="rack","貨架");
 A.deepEqual(p.errors,[]);await p.context().close()});
// ---- 只能看. What its tabs do not show is called 機密 (or 5550xx) on the server, what they show 6000xx
const VIEWT=["MVM","工作清單","Layout"],b64v=o=>Buffer.from(JSON.stringify(o)).toString("base64"),PLAIN="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAFoAAACWAQAAAAB2+aJgAAAAF0lEQVR4nGNgGAWjYBSMglEwCkbB4AIAB54AAZHFt7YAAAAASUVORK5CYII=";
function viewServer(){const g=locked(),t=g.now()-60000,ok=r=>A.ok(r.ok,JSON.stringify(r)),it=g.ss.getSheetByName("item"),N={600001:"薑黃",600002:"水梨",600003:"蔘精",600004:"枇杷糖漿"};
 it.getRange(it.getLastRow()+1,1,4,3).setValues(Object.entries(N).map(([i,n])=>["",i,n]));
 ok(g.post({action:"rack",op:"put",token:g.tok,d:b64v({"c:311:A2":[t,[["600001","2805","12"],["600002","2806","3"]]],"c:311:B3":[t,[["600002","2901","48"]]],"c:205:C18":[t,[["600003","2803","7"]]],"r:402":[t,1],"m:work:600001":[t,"u"],"m:work:600003":[t,"s"],"m:work:600004":[t,"u"],
  "m:work2:555002":[t,"u"],"c:001:A1":[t,[["600001","",""],["00000","",""]]]})}));
 ok(g.post({action:"rack",op:"put",token:g.tok,d:b64v({"p:work:001:A0":[t,{600001:["2801"]}],"p:work2:001:A0":[t,{600001:["1224"],555001:["2805"]}]})}));
 ok(g.post({action:"otc",op:"put",item:"600001",t,d:PLAIN,token:g.tok}));
 const wk=(k,name,note)=>ok(g.post({action:"work",op:"put",token:g.tok,k,ts:t,id:"abcd1234",i:0,n:1,d:b64v({date:"2026-12-28",rows:[{slot:"D1",item:"600002",name},{slot:"E1",item:"600003",name:"蔘精"}],note,ts:t})}));wk("work","水梨","手寫一行");wk("work2","機密乙","機密清單");
 const c=g.post({action:"lock",op:"invite",at:4,name:"小華",token:g.tok}).code;ok(g.post({action:"lock",op:"join",code:c,pw:"look1234",dev:"e".repeat(32)}));
 ok(g.post({action:"layout",token:g.tok}));   // Layout is made from 排面 the first time it is read
 g.state=()=>JSON.stringify([g.ss.getSheets().map(s=>[s.getName(),s.getDataRange().getDisplayValues()]),Object.keys(g.SP._m).filter(k=>!/^lock/.test(k)).sort().map(k=>[k,g.SP._m[k]])]);
 g.asked=()=>g.log.map(x=>JSON.parse(x.b)).filter(x=>x.action&&x.action!=="lock");return g}
async function look(p,pw){await p.tab("密碼");await p.fill("#p1",pw||"look1234");await p.tap("#card .go");await p.until(async()=>(await p.tabs()).length===3,"unlocked, 只能看")}
const readsOnly=L=>{for(const x of L)A.ok(x.action==="mvm"||x.action==="layout"&&!x.op||["work","rack","otc"].includes(x.action)&&x.op==="get","only reading: "+JSON.stringify(x))};
// every element of a page a finger could type in or that reads as a button to change something
const controls=f=>f.evaluate(()=>[...document.querySelectorAll("input,textarea,button,.ops,.omi,.opd.no,.pgr,[contenteditable]")].filter(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility==="visible"&&s.display!=="none"}).map(e=>e.id||e.className||e.textContent));
async function finger(p){const c=await p.context().newCDPSession(p),T=(type,...a)=>c.send("Input.dispatchTouchEvent",{type,touchPoints:a.map(([x,y])=>({x,y}))}),wait=ms=>new Promise(r=>setTimeout(r,ms));
 const mid=async(f,e)=>{const h=typeof e==="string"?await f.waitForSelector(e):e;await h.scrollIntoViewIfNeeded();const b=await h.boundingBox();return [b.x+b.width/2,b.y+b.height/2]};
 return {mid,async drag([x,y],[a,b]){await T("touchStart",[x,y]);await wait(60);await p.pass(700);await wait(60);for(let i=1;i<=6;i++){await T("touchMove",[x+(a-x)*i/6,y+(b-y)*i/6]);await wait(15)}await p.pass(200);await T("touchEnd");await wait(60);await p.pass(500);await wait(700)}}}   // the next tap would only stop what still slides
test(phone+": 只能看: three tabs, everything can be looked up, nothing can be changed",async()=>{
 const g=viewServer(),was=g.state(),p=await device(g,phone);await p.go();await look(p);A.deepEqual(await p.tabs(),VIEWT);await p.pass(4000);const F=await finger(p);
 A.equal(await p.textContent("#tabs .on"),"MVM");
 // its card: name, 只能看, own password and lock, no places
 await p.tap("#key");await p.waitForSelector("#card h2 small");A.equal(await p.textContent("#card h2"),"小華 只能看");await p.pass(1000);A.equal((await p.$$("#sls .sl")).length,0);await p.shot("view-card");await p.tap(".x");
 // MVM: all periods, no editing
 const M=p.f("mvm.html");await pick(p,"27","P7");await M.waitForSelector("text=品2707A");A.ok(!await M.evaluate(()=>document.body.classList.contains("edit")));await pick(p,"27","P5");
 {const c=await M.$("#tb tr[data-pi] td:nth-child(3)");for(let i=0;i<2;i++)await c.tap();await p.pass(600);A.equal(await M.$("#ce input"),null);await F.drag(await F.mid(M,c),[200,500]);A.equal(await M.$("#ce input"),null)}await p.shot("view-mvm");
 // 工作清單 and 純補貨
 const Y=p.f("layout.html"),stage=()=>Y.evaluate(()=>document.getElementById("stage").textContent);
 await p.tab("工作清單");await p.until(async()=>/手寫一行/.test(await stage()),"工作清單");await p.pass(1500);await p.shot("view-work");A.deepEqual(await controls(Y),[]);A.match(await stage(),/水梨/);
 const same=await stage();
 for(const s of await Y.$$(".wdate,.wrb,[data-slot]")){const b=await s.boundingBox();if(!b||b.x<0||b.y<60||b.x+b.width>390)continue;const x=b.x+b.width/2,y=b.y+Math.min(b.height/2,30);await p.touchscreen.tap(x,y);await p.touchscreen.tap(x,y);await p.pass(500);A.deepEqual((await controls(Y)).filter(c=>!/^(qc|qz)$/.test(c)),[],"after two taps on "+await s.evaluate(e=>e.className.baseVal||e.className));
  await Y.evaluate(()=>document.querySelectorAll("dialog[open]").forEach(d=>d.close()))}
 for(const q of [".wdate",".wrb"]){const e=await Y.$(q);if(e&&await e.isVisible())await F.drag(await F.mid(Y,e),[200,400])}
 A.equal(await stage(),same,"the list is as it was");
 // nothing went out but questions, nothing waits here, nothing of 貨架 or the other tabs is anywhere
 await p.pass(130000);await new Promise(r=>setTimeout(r,500));readsOnly(g.asked());A.ok(!g.asked().some(x=>x.action==="otc"));A.equal(g.state(),was);A.equal(g.held(),false);
 const kept=await p.evaluate(()=>({...localStorage,...sessionStorage}));A.doesNotMatch((await p.all()).join(""),/機密清單/);A.doesNotMatch(JSON.stringify(kept),/機密清單|311:A2|205:C18|[^\d]2805/);for(const k in kept)A.ok(/^(op$|lock-|mvm-|shell-|rack-(names|promos|view|cur)$|worklist-view$|layout-(view|names)|view-v1$|book)/.test(k),"kept: "+k);
 // the day ends: all of it is gone
 await p.pass(24*HOUR);await p.until(async()=>(await p.tabs()).length===2,"locked");A.ok(!await p.evaluate(()=>["rack-view","worklist-view","rack-names"].some(k=>localStorage.getItem(k))));
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": 只能看: in Layout only 現場效期 and 數量 can be typed, also while the network is gone",async()=>{
 const g=viewServer();A.ok(g.post({action:"layout2",b:"lay",op:"add",slot:"A1",item:"600001",name:"薑黃",token:g.tok}).ok);
 const p=await device(g,phone);await p.go();await look(p);await p.tab("Layout");const Y=p.f("layout.html");await p.pass(4000);await p.until(async()=>/薑黃/.test(await Y.textContent('.s[data-slot="A1"]')),"drawn");A.deepEqual(await controls(Y),[]);
 const lay=()=>JSON.stringify(g.post({action:"layout",token:g.tok}).boards.lay),was=lay(),F=await finger(p),kv=()=>g.post({action:"rack",op:"get",token:g.tok}).kv,racks=()=>JSON.stringify(Object.entries(kv()).filter(x=>!/:A0$/.test(x[0]))),before=racks();
 await reach(p,Y,"A1");await F.drag(await F.mid(Y,'.s[data-slot="A1"]'),[250,500]);A.equal((await Y.$$(".ghost")).length,0);
 await reach(p,Y,"A1");await Y.tap('.s[data-slot="A1"]');await p.pass(700);await Y.waitForSelector("#ql .fl input");
 A.deepEqual(await Y.$$eval("#ql .fl input",a=>a.map(x=>x.value)),["2801",""]);for(const q of ["#qi","#ql .x","#qt [data-f]","#qp","#fe"])A.equal(await Y.isVisible(q),false,q);await p.shot("view-layout");
 await Y.fill("#ql .fl input:nth-of-type(2)","6");await Y.tap("#ql .add");await Y.fill("#ql .fl input:nth-of-type(3)","2903");await Y.fill("#ql .fl input:nth-of-type(4)","8");g.down=true;await Y.evaluate(()=>document.activeElement.blur());await p.pass(3000);
 await p.reload();await p.waitForSelector("#tabs",{state:"attached"});g.down=false;await p.pass(3000);await p.until(async()=>{await p.pass(2000);return /2903=8/.test(JSON.stringify(kv()["p:work2:001:A0"]))},"it arrives");
 A.deepEqual(kv()["p:work:001:A0"][1],{600001:["2801","2903"]});A.match(JSON.stringify(kv()["p:work2:001:A0"][1][600001]),/2801=6.*2903=8/);A.equal(lay(),was);A.equal(racks(),before);A.equal(await p.evaluate(()=>localStorage.getItem("rack-floor-own")),"{}");
 A.deepEqual(p.errors,[]);await p.context().close()});
test(phone+": 只能看: Excel holds its tabs only",async()=>{
 const g=viewServer(),p=await device(g,phone);
 await p.context().addInitScript(()=>{const put=async f=>{top.saved=Array.from(new Uint8Array(await f.arrayBuffer()))};
  if(/iPhone/.test(navigator.userAgent)){navigator.canShare=()=>true;navigator.share=d=>put(d.files[0])}else{const c=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(!this.download)return c.call(this);fetch(this.href).then(r=>r.blob()).then(put)}}});
 await p.go();await look(p);await p.tab("工作清單");await p.pass(4000);const Y=p.f("layout.html");await p.tap("#ex");await Y.waitForSelector("dialog[open] .ch");A.deepEqual(await Y.$$eval("dialog[open] .ch",b=>b.map(x=>x.textContent)),["PDF","JPG","Excel"]);await p.pass(1500);
 await p.until(async()=>{if(await p.evaluate(()=>!!window.saved))return true;const b=await Y.$('dialog[open] .ch:text-is("Excel")');if(b)await b.tap().catch(()=>{});return false},"the file");
 const z=unzip(Buffer.from(await p.evaluate(()=>window.saved))),all=Object.values(z).join("");
 A.deepEqual([...z["xl/workbook.xml"].matchAll(/<sheet name="([^"]+)"/g)].map(m=>m[1]),["FY27 MVM","FY26 MVM","工作清單","Layout","清單"]);A.doesNotMatch(all,/機密清單|2805/);for(const re of [/手寫一行/,/水梨/,/P13W3W4/])A.match(all,re);
 readsOnly(g.asked());A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": the admin invites one who may only look; both kinds on one device, one after the other",async()=>{
 const g=viewServer(),p=await device(g,phone);await p.go();await unlock(p);await p.tap("#key");await p.waitForSelector("#sls h3");A.deepEqual(await p.$$eval("#sls h3",h=>h.map(x=>x.textContent)),["可修改","只能看"]);A.deepEqual(await p.$$eval("#sls .sl span",h=>h.map(x=>x.textContent)),["空位","空位","空位","小華","空位"]);await p.shot("view-admin");
 await p.tap('[data-add="5"]');A.match(await p.textContent("#card h2"),/只能看/);await p.fill("#nm","小美");await p.tap("#card .go");await p.waitForSelector(".big");const inv=await p.textContent(".big");await p.shot("view-invite");await p.tap(".x");
 // full: a pallet typed without a network, and the device is handed on, locked by hand
 await p.tab("貨架");await p.until(()=>p.f("rack.html"),"rack");let R=p.f("rack.html");await p.until(async()=>(await R.$$(".pn.on .c div")).length>=3,"racks");await p.pass(3000);
 g.down=true;await R.tap('.c[data-pos="311:A5"]');await p.pass(500);await R.waitForSelector("#fi",{state:"visible"});await R.fill("#fi","600004");await R.fill("#fe","2809");await R.fill("#fq","9");await R.press("#fq","Enter");await p.until(async()=>/2809/.test(await p.evaluate(()=>localStorage.getItem("rack-v1"))),"kept");await R.evaluate(()=>document.getElementById("dim").click());await p.pass(3000);await new Promise(r=>setTimeout(r,500));
 const kept=()=>p.evaluate(()=>["rack-v1","worklist-v1","worklist-v2","rack-synced"].map(k=>localStorage.getItem(k))),mine=await kept();await p.evaluate(()=>LOCK.shut());await p.until(async()=>(await p.tabs()).length===2,"locked");g.down=false;const was=g.state();
 // 只能看 on it: a password of one's own, its tabs, and not the pallet that waits here
 g.log.length=0;await p.tab("密碼").catch(()=>{});await p.tap('[data-v="join"]');await join(p,inv,"meimei12");await p.until(async()=>(await p.tabs()).length===3,"in, 只能看");A.deepEqual(await p.tabs(),VIEWT);
 const racks=async()=>{try{R=p.f("rack.html");return (await R.$$(".pn.on .c div")).length>=3}catch(e){return false}};await p.pass(3000);await p.shot("view-switched");
 for(const t of ["工作清單","Layout","MVM"]){await p.tab(t);await p.pass(31000)}await p.reload();await p.waitForSelector("#tabs",{state:"attached"});A.deepEqual(await p.tabs(),VIEWT);await p.pass(30000);await new Promise(r=>setTimeout(r,500));
 readsOnly(g.asked());A.equal(g.state(),was,"what waits is not sent by one who may only look");A.deepEqual(await kept(),mine,"and it stays");
 // back: the pallet goes up now, everything can be changed
 await p.tap("#key");await p.tap('[data-do="shut"]');await p.until(async()=>(await p.tabs()).length===2,"locked again");await p.tab("密碼").catch(()=>{});await p.fill("#p1",PW);await p.tap("#card .go");await p.until(async()=>(await p.tabs()).length===7,"full again");A.deepEqual(await p.tabs(),ALL);
 await p.tab("貨架");await p.until(racks,"racks, full");await p.until(()=>/2809/.test(JSON.stringify(g.gs.lockedRack_(g.SP))),"the pallet arrives");A.equal(await R.isVisible("#fx"),true);await p.tab("預計排面");await p.until(async()=>/機密甲/.test(await p.f("layout.html").evaluate(()=>document.body.innerText)),"排面 is there again");
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": with the Apps Script from before 只能看 everything is as it was",async()=>{
 const g=locked(),p=await device(g,phone),post=g.post;g.post=q=>{const r=post(q);if(r&&typeof r==="object"){delete r.view;if(Array.isArray(r.slots))r.slots=r.slots.slice(0,4)}return r};
 await p.go();await unlock(p);A.deepEqual(await p.tabs(),ALL);await p.tap("#key");await p.waitForSelector("#sls .sl");A.equal((await p.$$("#sls .sl")).length,3);A.equal((await p.$$("#sls h3")).length,0);A.doesNotMatch(await p.textContent("#card"),/只能看/);A.deepEqual(p.errors,[]);await p.context().close()});
// a rack with made-up products, and a plain picture for each of them (w x h points)
const OTCN={600001:"甲一",600002:"乙二",600003:"丙三",600004:"丁四",600005:"戊五",600006:"己六"};
async function otcPage(g,more){const p=await device(g,phone);await p.go();if((await p.tabs()).length<7)await unlock(p);await p.tab("貨架");await p.until(async()=>!!await p.f("rack.html").$(".c"),"rack");
 await p.evaluate(([t,N,M])=>{const o=JSON.parse(localStorage.getItem("rack-v1")||"null")||{v:1,kv:{}},x=(i,e,q)=>[String(i),e,q];for(const i in N)o.kv["n:"+i]={t,v:N[i]};
  Object.entries({"311:C5":[x(600001,"2809","120"),x(600006,"2809","5")],"205:A12":[x(600001,"2901","30")],"205:B1":[x(600002,"2901","48"),x(600002,"2905","")]}).forEach(([k,v])=>o.kv["c:"+k]={t,v});
  for(const k in M)o.kv[k]={t,v:M[k]};
  o.rev=t+99;localStorage.setItem("rack-v1",JSON.stringify(o));localStorage.setItem("rack-v1-rev",String(t+99))},[g.now()-60000,OTCN,more||{}]);
 await p.go();await p.tab("貨架");await p.until(async()=>(await p.f("rack.html").$$(".c div")).length>3,"goods");const R=p.f("rack.html");
 const cd=await p.context().newCDPSession(p),off=await (await R.frameElement()).boundingBox(),T=(type,x,y)=>cd.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x:x+off.x,y:y+off.y}]});
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),rect=s=>R.locator(s).first().evaluate(e=>{const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2,r.width,r.height]});
 const hold=async s=>{const [x,y]=await rect(s);await T("touchStart",x,y);await p.pass(500);await wait(60);return [x,y]},go=async(a,b)=>{for(let k=1;k<=6;k++)await T("touchMove",a[0]+(b[0]-a[0])*k/6,a[1]+(b[1]-a[1])*k/6)};
 const at=n=>R.evaluate(n=>Array.from(document.querySelectorAll(`.osh[data-n="${n}"] .opd`),e=>e.dataset.i),n),tag=i=>R.evaluate(i=>{const e=document.querySelector(`.opd[data-i="${i}"] .otg`);return [e.textContent,e.className.replace("otg","").trim()]},i);
 // the door with shelf n large (0: the whole cabinet), then the window of its first or k-th empty place
 const area=async n=>{await p.pass(500);await R.evaluate(()=>{if(document.body.classList.contains("jig"))document.getElementById("ok").click()});await p.pass(500);await R.evaluate(n=>{const s=n&&document.querySelector(`.osh[data-n="${n}"]`),b=document.querySelector(".zo .bk");if(b&&!(s&&s.closest(".odr.zo")))setTimeout(()=>b.click(),0)},n);await wait(30);await p.pass(500);
  await R.evaluate(n=>{const s=n&&document.querySelector(`.osh[data-n="${n}"]`);if(s&&!s.closest(".odr.zo"))s.click()},n);await p.pass(500);await wait(260);A.equal(await R.$$eval(".odr.zo",e=>e.length),n?1:0)};
 const add=async(n,k)=>{await area(n);await R.locator(`.osh[data-n="${n}"] :is(.ops,.opd.no)`+(k===undefined?"":`[data-k="${k}"]`)).first().tap();await R.waitForSelector("#adim",{state:"visible"});await p.pass(500)},shut=async()=>{await p.pass(500);await R.evaluate(()=>document.getElementById("adim").click());await p.pass(500)};
 return {p,R,T,wait,rect,hold,go,at,tag,area,add,shut}}
const otcFile=async p=>p.evaluate(()=>{const pic=(w,h,c)=>{const v=document.createElement("canvas");v.width=w;v.height=h;const g=v.getContext("2d");g.fillStyle=c;g.fillRect(0,0,w,h);return v.toDataURL("image/jpeg",.8)};
 return JSON.stringify({app:"costco-otc",v:1,shelves:{1:["600001","00000","600002"],2:["600003"],9:["600004","600005"]},pics:{600001:pic(140,190,"#a33"),600002:pic(230,150,"#3a3"),600004:pic(120,180,"#33a"),600005:pic(130,120,"#aa3")}})});
const otcIn=async(p,R)=>{await R.setInputFiles("#file",{name:"otc.txt",mimeType:"text/plain",buffer:Buffer.from(await otcFile(p))});await p.until(async()=>(await R.$$(".opd img")).length===4,"contents in")};

test(phone+": 貨架: rows of one product stand together, the earliest 效期 first; the forklift runs only for the first window, what was looked at last is blue; from OTC the list leads to the pallet",async()=>{
 const far="205:B14",x=(n,e)=>[String(600000+n),e,"5"],g=locked(),{p,R,wait}=await otcPage(g,{["c:"+far]:[x(6,"2809"),x(5,"2907"),x(4,"2903"),x(5,""),x(5,"2904"),x(3,"2712"),x(4,"2803")],"c:205:B1":[x(2,"2901")],"m:work:600005":"s","m:work:600002":"s","m:work:600009":"s","n:600009":"沒貨"}),store=pos=>p.evaluate(k=>JSON.parse(localStorage.getItem("rack-v1")).kv["c:"+k].v,pos);
 await p.pass(3000);
 const was=await store(far),cell=()=>R.$$eval(`.c[data-pos="${far}"] div`,a=>a.map(d=>d.dataset.i.slice(5)).join("")),rows=()=>R.$$eval("#bl .l",a=>a.map(l=>l.querySelector(".n").textContent.slice(5)+":"+[...l.querySelectorAll(".v:not(.v+.v) b")].map(b=>b.textContent.padStart(2,"0")).join("").padStart(1,"—")).join()),aim=()=>R.$$eval("#bl .aim",a=>a.map(e=>e.textContent).join()),shut=w=>R.evaluate(w=>document.getElementById(w).click(),w),truck=()=>R.evaluate(()=>!!document.querySelector(".yd.busy"));
 // 待補 first as ever; the rows of one product together where the first of them is kept, no 效期 last; what is kept stays
 A.equal(await cell(),"5556443");A.deepEqual(await store(far),was);
 // OTC: a product of the list leads to its pallet on the rack, and there the page stays when the window is closed
 await R.tap("#otc");A.equal(await R.isVisible(".ow"),true);await R.locator('#list .l[data-key="600005"]').tap();await R.waitForSelector("#vdim",{state:"visible"});A.equal(await truck(),true,"the first window");await p.shot("five-otc");await p.pass(2000);await p.until(async()=>!await truck(),"gone");
 A.equal(await R.textContent(".rk.on"),"205");await shut("vdim");const see=()=>R.evaluate(f=>{const r=document.querySelector(`.c[data-pos="${f}"]`).getBoundingClientRect(),s=document.getElementById("sc").getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=s.top&&r.bottom<=innerHeight},far);A.equal(await see(),true);A.equal(await R.isVisible(".ow"),false);A.equal(await R.$(".c.hit"),null);await p.shot("five-rack");await p.pass(500);
 // what is on no rack stays with OTC; from one window to another product no forklift
 await R.tap("#otc");await R.locator('#list .l[data-key="600009"]').tap();await R.waitForSelector("#vdim",{state:"visible"});await shut("vdim");A.equal(await R.isVisible(".ow"),true);await p.pass(500);
 await R.locator('#list .l[data-key="600002"]').tap();await R.waitForSelector("#vdim",{state:"visible"});await p.pass(2000);await p.until(async()=>!await truck(),"gone");
 await R.locator('#list .l[data-key="600005"]').tap();await p.pass(400);A.equal(await R.innerText("#vi"),"600005");A.equal(await truck(),false,"from one window to another");await shut("vdim");await p.pass(500);A.equal(await R.isVisible(".ow"),false);
 // rack, pallet, product, back: no forklift, and the row last looked at is blue
 await R.evaluate(f=>document.querySelector(`.c[data-pos="${f}"]`).scrollIntoView({inline:"center",block:"nearest"}),far);await wait(300);await R.tap(`.c[data-pos="${far}"] div[data-i="600006"]`);await p.pass(500);A.equal(await aim(),"己六");A.equal(await rows(),"5:2904,5:2907,5:—,6:2809,4:2803,4:2903,3:2712");
 await R.tap('#bl .nm:text-is("丙三")');A.equal(await truck(),false);A.ok(await R.isVisible(`#vdim .ld[data-pos="${far}"]`));await p.pass(500);
 await shut("vdim");A.equal(await aim(),"丙三");await p.pass(500);await R.locator('#bl .nm:text-is("丁四")').first().tap();A.equal(await truck(),false);await p.pass(500);await shut("vdim");A.equal(await aim(),"丁四,丁四");await p.pass(500);await p.shot("five-rows");
 // a pallet opened from the floor has that product blue too
 await R.locator('#bl .nm:text-is("丁四")').first().tap();await p.pass(500);await R.tap(`#vdim .ld[data-pos="${far}"]`);A.equal(await aim(),"丁四,丁四");await p.pass(500);await shut("dim");await p.pass(500);await shut("vdim");await p.pass(500);
 // a changed 效期: the rows stay for the next tap, then the row goes to its place; the right one was changed, the others are kept
 const line=k=>R.locator("#bl .l").nth(k);await line(1).locator('[data-f="e"]').tap();await R.fill("#bl input","2801");await R.press("#bl input","Enter");A.equal(await rows(),"5:2904,5:2801,5:—,6:2809,4:2803,4:2903,3:2712","not under the finger");
 await line(1).locator('[data-f="q"]').tap();await R.fill("#bl input","77");await p.pass(1500);A.equal((await rows()).slice(0,6),"5:2904","while typing");await R.press("#bl input","Enter");await p.pass(1500);await p.until(async()=>await rows()==="5:2801,5:2904,5:—,6:2809,4:2803,4:2903,3:2712","sorted");
 {const now=was.map(x=>x.slice());now[1]=["600005","2801","77"];A.deepEqual(await store(far),now)}
 // one more of a product that is there goes to it at once
 await R.fill("#fi","600003");await R.fill("#fe","2701");await R.fill("#fq","1");await R.press("#fq","Enter");await p.pass(300);A.ok((await rows()).endsWith("3:2701,3:2712"),await rows());await shut("dim");await p.pass(500);{const all=await store(far);await R.tap("#undo");A.deepEqual(await store(far),all.slice(0,-1),"the last one only");await p.pass(400);await R.tap("#undo");A.deepEqual(await store(far),all)}
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": OTC: its button stands in the 補貨 row; the cabinets slide; a tap shows the product, 效期 and 數量 change there; another device has it all",async()=>{
 const g=locked(),{p,R,wait,rect,at,tag}=await otcPage(g);
 for(const w of [360,393]){await p.setViewportSize({width:w,height:640});await wait(120);
  const see=()=>R.evaluate(()=>["skb","otc","slip"].map(i=>{const r=document.getElementById(i).getBoundingClientRect();return [Math.round(r.left),Math.round(r.right),Math.round(r.top)]})),[n,o,l]=await see();
  A.ok(n[1]+3<=o[0]&&o[1]+3<=l[0]&&l[1]<=w-5&&o[2]===l[2],JSON.stringify([w,n,o,l]));A.ok(l[0]-o[1]<=8&&Math.abs(l[1]-(await R.$eval("#list",e=>e.getBoundingClientRect().right)))<=2,"at the right edge, beside 下貨單 "+[o,l]);A.equal(await R.$("#chips #otc"),null)}
 await R.tap("#otc");A.equal(await R.isVisible(".ow"),true);A.equal(await R.isVisible(".pn.on .c"),false);A.deepEqual(await R.$$eval(".osh",b=>b.map(e=>e.querySelectorAll(".ops").length)),Array(16).fill(4));A.doesNotMatch(await R.innerText(".ow"),/＋/);A.equal(await R.$$eval("#chips .rk.on",b=>b.length),0);
 await otcIn(p,R);A.deepEqual(await at(1),["600001","00000","600002"]);A.deepEqual(await tag(600001),["150",""]);A.deepEqual(await tag(600002),["48+",""]);A.deepEqual(await tag(600003),["0","z"]);A.equal(await R.innerText('.opd[data-i="600003"] .obx'),"丙三");
 // no tag lies on another one, none is cut off
 A.deepEqual(await R.evaluate(()=>{const B=[];for(const s of document.querySelectorAll(".osh")){const q=s.getBoundingClientRect(),T=Array.from(s.querySelectorAll(".otg"),e=>e.getBoundingClientRect());T.forEach((r,k)=>{if(r.left<q.left-.5||r.right>q.right+.5||k&&r.left<T[k-1].right)B.push([s.dataset.n,k])})}return B}),[]);
 await p.shot("otc");await R.tap('.opd[data-i="600001"]');await p.pass(400);A.match((await R.innerText("#oi")).replace(/\s+/g," "),/^600001 甲一 OTC 補貨 待補 311 C5( ›)? 2809 120 205 A12( ›)? 2901 30 現場 ?$/);
 // one line per pallet, 現場效期 once beside the first; nothing cut off or on top of another at 360 points, two dates fit in one line
 await R.fill("#oi textarea","28052809");for(const w of [360,393]){await p.setViewportSize({width:w,height:640});await wait(150);await R.evaluate(()=>document.querySelector("#oi textarea").grow());A.deepEqual(await R.evaluate(()=>{const q=s=>document.querySelector("#oi "+s),B=e=>e.getBoundingClientRect(),bad=[],f=B(q("textarea")),c=B(q(".ic")),L=[...document.querySelectorAll("#rowsO .or")];
  if(Math.abs(f.top-B(L[0]).top)>1||f.height>39||f.right>c.right-8||f.width<85)bad.push("field "+[f.top,f.height,f.width]);for(const l of L){const k=[...l.children];if(k.some(e=>B(e).height<38||e.scrollWidth>e.offsetWidth||B(e).right>f.left-3))bad.push(l.textContent)}
  const h=[...q(".oh").children].map(B);h.forEach((r,i)=>{if(i&&r.left<h[i-1].right)bad.push("head "+i)});return bad}),[],"at "+w)}
 A.equal(await R.inputValue("#oi textarea"),"2805、2809");A.equal(await R.innerText("#oi .fw"),"現場");A.deepEqual(await R.evaluate(()=>[...new Set(["#oi .fw span","#oi textarea"].map(q=>getComputedStyle(document.querySelector(q)).color))].length),1,"the floor is grey, its date too");A.notEqual(await R.$eval("#oi textarea",e=>getComputedStyle(e).color),await R.$eval("#rowsO .f",e=>getComputedStyle(e).color));await p.shot("otc-card");await R.fill("#oi textarea","");await R.evaluate(()=>document.activeElement.blur());await p.pass(400);await wait(200);
 const kv=async k=>p.evaluate(k=>JSON.parse(localStorage["rack-v1"]).kv[k].v,k);
 await R.tap('#rowsO [data-f="q"]');await R.fill("#rowsO input","96");await R.press("#rowsO input","Enter");await p.pass(400);A.deepEqual((await kv("c:311:C5"))[0],["600001","2809","96"]);A.deepEqual(await tag(600001),["126",""]);
 await R.tap('#rowsO .or:nth-child(2) [data-f="e"]');await R.locator("#rowsO input").pressSequentially("07");await p.pass(400);A.deepEqual((await kv("c:205:A12"))[0].slice(0,2),["600001","2807"],"the year of its other pallet");
 // the earlier 效期 stands first now; a tap on the next field keeps what was typed; 0 = that one is gone
 const rq=k=>R.locator("#rowsO .or",{hasText:k}).locator('[data-f="q"]');await rq("C5").tap();await R.fill("#rowsO input","50");await rq("A12").tap();await p.pass(400);await R.fill("#rowsO input","0");await R.press("#rowsO input","Enter");await p.pass(400);
 A.equal((await kv("c:311:C5"))[0][2],"50");A.equal(await kv("c:205:A12"),null);A.equal((await R.$$("#rowsO .or")).length,1);await R.tap("#undo");A.equal((await R.$$("#rowsO .or")).length,2);
 await R.fill("#oi textarea","2805");await R.evaluate(()=>document.activeElement.blur());await p.pass(400);await wait(200);A.equal(await R.evaluate(()=>document.getElementById("sc").classList.contains("ty")),false);
 const two=()=>R.$$eval("#oi .wt .on",a=>a.map(b=>b.textContent).join()),tapTwo=w=>R.tap(`#oi .wt [data-w="${w}"]`);A.equal(await two(),"");
 // 待補, the same again takes it back, the other one changes it; at 360 points both are whole and beside the name
 await tapTwo("w");A.equal(await two(),"待補");A.equal((await tag(600001))[1],"s");A.match(await R.innerText("#list"),/待補\s*甲一/);await p.shot("otc-two");await tapTwo("w");A.equal(await two(),"");A.equal((await tag(600001))[1],"");await tapTwo("w");
 {const sz=p.viewportSize();for(const w of [360,393]){await p.setViewportSize({width:w,height:640});await R.evaluate(()=>{document.querySelector("#oi .oh b").textContent="NV葉黃素加強錠"});A.deepEqual(await R.evaluate(()=>{const b=e=>e.getBoundingClientRect(),h=b(document.querySelector("#oi .oh")),n=b(document.querySelector("#oi .oh i")),t=b(document.querySelector("#oi .oh b")),L=[...document.querySelectorAll("#oi .wt button")].map(b);return [L.every(r=>r.width===46&&r.height===40&&r.right<=h.right+.5&&r.bottom<=h.bottom&&r.left>=n.right),L[0].top===L[1].top,t.right<=n.left,t.width>=70]}),[true,true,true,true],w);if(w===360)await p.shot("otc-two-long")}await R.evaluate(()=>{document.querySelector("#oi .oh b").textContent="甲一"});await p.setViewportSize(sz)}
 await tapTwo("a");A.equal(await two(),"補貨");A.equal((await tag(600001))[1],"u");A.match(await R.innerText("#list"),/甲一/);
 // the place opens the pallet, and closes back to the cabinets
 await R.tap("#rowsO [data-open]");await R.waitForSelector("#dim",{state:"visible"});A.equal(await R.innerText("#bt"),"205 A12");await p.pass(500);await R.evaluate(()=>document.getElementById("dim").click());A.equal(await R.isVisible("#oi"),true);
 // the same product again closes the card; the other cabinet by a search
 await R.tap('.opd[data-i="600001"]');A.equal(await R.isVisible("#oi"),false);await p.pass(500);await R.fill("#find","600005");await p.until(async()=>await R.isVisible("#oi"),"found");A.match(await R.innerText("#oi"),/戊五[\s\S]*貨架沒有/);await R.fill("#oi textarea","2806");await R.evaluate(()=>document.activeElement.blur());await p.pass(400);await wait(200);A.match(await p.evaluate(()=>localStorage["rack-v1"]),/600005[^}]{0,12}2806/);
 await p.until(async()=>R.evaluate(()=>{const r=document.querySelector('.opd[data-i="600005"]').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth}),"slid there");await clr(R);A.equal(await R.isVisible("#oi"),false);
 // the product's window on the racks says where it is in the cabinets; a rack closes them
 await R.tap("#rks .rk");A.equal(await R.isVisible(".ow"),false);A.equal(await R.isVisible(".pn.on .c"),true);await R.tap("#list .l");await p.pass(500);A.doesNotMatch(await R.innerText("#vp"),/OTC|左櫃/);await p.pass(1500);await R.evaluate(()=>document.getElementById("vdim").click());
 await p.until(async()=>{await p.pass(800);return g.ss.getSheetByName("OTC照片")&&g.ss.getSheetByName("OTC照片").getLastRow()===5&&/c:001:A9/.test(JSON.stringify(g.post({action:"rack",op:"get",token:g.tok})))},"all sent");
 const q=await device(g,phone);await q.go();await unlock(q);await q.tab("貨架");await q.until(async()=>!!await q.f("rack.html").$("#otc"),"rack");await q.f("rack.html").tap("#otc");await q.until(async()=>(await q.f("rack.html").$$(".opd img")).length===4,"photos there");
 // locked: neither the photos nor what stands where can be read
 const left=()=>q.evaluate(()=>new Promise(r=>{const o=indexedDB.open("otc",1);o.onsuccess=()=>{const k=o.result.transaction("s").objectStore("s").count();k.onsuccess=()=>{o.result.close();r(k.result)}}}));A.equal(await left(),4);
 await q.evaluate(()=>LOCK.shut());await q.until(async()=>await left()===0,"photos gone");A.deepEqual((await q.tabs()).length,2);A.equal((await q.f("rack.html").$$(".opd img")).length,0);
 A.deepEqual(p.errors,[]);A.deepEqual(q.errors,[]);await p.context().close();await q.context().close()});

test(phone+": OTC: held, a product goes to another place, to the other cabinet and onto 補貨, 待補, 不補; − and ＋ while it jiggles; 復原",async()=>{
 const g=locked(),{p,R,T,wait,rect,hold,go,at,tag,area,add,shut}=await otcPage(g);await R.tap("#otc");await otcIn(p,R);
 const jig=()=>R.evaluate(()=>document.body.classList.contains("jig"));
 // let go where it was: nothing
 let a=await hold('.opd[data-i="600001"]');A.equal(await jig(),true);A.equal(await R.isVisible("#ob"),true);
 await T("touchEnd");await wait(450);A.deepEqual(await at(1),["600001","00000","600002"]);
 // over the empty place, behind the last one
 a=await hold('.opd[data-i="600001"]');let b=await rect('.osh[data-n="1"] .opd[data-i="600002"]');await go(a,[b[0]+b[2]/2-3,b[1]+14]);A.ok(await R.$(".obar"));await p.shot("otc-drag");await T("touchEnd");await wait(400);A.deepEqual(await at(1),["00000","600002","600001"]);A.equal(await R.$(".obar"),null);
 await R.tap("#undo");A.deepEqual(await at(1),["600001","00000","600002"]);
 // to another shelf, then held at the edge until the other cabinet is there
 a=await hold('.opd[data-i="600001"]');b=await rect('.osh[data-n="2"] .opd');await go(a,[b[0]-b[2]/2-4,b[1]+14]);await T("touchEnd");await wait(400);A.deepEqual([await at(1),await at(2)],[["00000","600002"],["600001","600003"]]);
 a=await hold('.opd[data-i="600001"]');const w=await R.evaluate(()=>innerWidth);await go(a,[w-8,a[1]+40]);await p.pass(400);await p.until(async()=>R.evaluate(()=>{const w=document.querySelector(".ow");return w.scrollLeft>w.scrollWidth-w.clientWidth-3}),"the other cabinet");
 b=await rect('.osh[data-n="9"] .opd[data-i="600005"]');await go([w-8,a[1]+40],[b[0]-b[2]/2+2,b[1]+14]);await p.pass(600);await T("touchMove",b[0]-b[2]/2+3,b[1]+14);await T("touchEnd");await wait(400);A.deepEqual([await at(2),await at(9)],[["600003"],["600004","600001","600005"]]);
 const onto=async(i,k)=>{const a=await hold(`.opd[data-i="${i}"]`),b=await rect(`#ob [data-k="${k}"]`);await go(a,b);A.equal(await R.$eval("#ob .over",e=>e.dataset.k),k);await T("touchEnd");await p.pass(600);await wait(300)};
 await onto(600001,"a");A.equal((await tag(600001))[1],"u");await onto(600001,"w");A.equal((await tag(600001))[1],"s");await onto(600001,"out");A.equal((await tag(600001))[1],"");A.deepEqual(await at(9),["600004","600001","600005"]);
 // − takes one off the shelf, nothing else; a tap on a product does nothing while it jiggles
 a=await rect('.opd[data-i="600005"]');await T("touchStart",a[0],a[1]);await T("touchEnd");A.equal(await R.isVisible("#oi"),false);await R.locator('.opd[data-i="600005"] .omi').evaluate(e=>e.click());A.deepEqual(await at(9),["600004","600001"]);A.equal(await jig(),true,"goes on after −");await R.tap("#undo");A.deepEqual(await at(9),["600004","600001","600005"]);
 // ✓, and a quick second tap is not one on OTC; ＋ at the end of a shelf
 await R.tap("#ok");A.equal(await jig(),false);await p.pass(500);await R.evaluate(()=>document.querySelector(".ow").scrollTo({left:0,behavior:"instant"}));await hold('.opd[data-i="600002"]');await T("touchEnd");await wait(300);await p.pass(100);
 await add(2);A.equal(await R.innerText("#at"),"左櫃 第1層");await R.fill("#ai","600003");await p.pass(500);await R.tap("#ag");A.equal(await R.isVisible("#adim"),true,"already on that shelf");
 await R.fill("#ai","600006");A.equal(await R.inputValue("#an"),"己六");
 const big=await p.evaluate(()=>{const v=document.createElement("canvas");v.width=3000;v.height=4000;const c=v.getContext("2d");for(let i=0;i<400;i++){c.fillStyle=`hsl(${i*47%360},80%,50%)`;c.fillRect(i*331%3000,i*577%4000,500,400)}return v.toDataURL("image/jpeg",.9)});
 const [ch]=await Promise.all([p.waitForEvent("filechooser"),R.tap("#ap")]);await ch.setFiles({name:"a.jpg",mimeType:"image/jpeg",buffer:Buffer.from(big.split(",")[1],"base64")});await p.until(async()=>/data:/.test(await R.$eval("#ap",e=>e.style.backgroundImage)),"photo");
 await R.tap("#ag");await p.until(async()=>!!await R.$('.opd[data-i="600006"] img'),"new one");A.deepEqual(await at(2),["600003","600006"]);
 // the window stays for the next one and says what is there; the shelf still offers ＋
 A.equal(await R.isVisible("#adim"),true);A.equal(await R.innerText("#al"),"丙三、己六");A.equal(await R.inputValue("#ai"),"");await R.fill("#ai","600001");await R.press("#ai","Enter");A.equal((await at(2)).length,3);A.equal((await at(2))[2],"600001");
 await shut();A.equal(await R.isVisible("#adim"),false);
 // the third empty place of an empty shelf: there, and the next one behind it; into an empty place by hand, nothing else moves
 const e3=()=>at(3),slot=(n,k)=>`.osh[data-n="${n}"] [data-k="${k}"]`;await add(3,2);await R.fill("#ai","600001");await R.tap("#ag");A.deepEqual(await e3(),["00000","00000","600001"]);await R.fill("#ai","600006");await R.tap("#ag");A.deepEqual(await e3(),["00000","00000","600001","600006"]);await shut();
 a=await hold('.osh[data-n="3"] .opd[data-i="600001"]');b=await rect(slot(3,0));await go(a,[b[0],b[1]+14]);A.ok(await R.$(".osh[data-n='3'] .over"));A.equal(await R.$(".obar"),null);await p.shot("otc-slot");await T("touchEnd");await wait(400);A.deepEqual(await e3(),["600001","00000","00000","600006"]);
 // from door to door in the whole cabinet
 await area(0);a=await hold('.osh[data-n="3"] .opd[data-i="600006"]');b=await rect(slot(4,1));await go(a,[b[0],b[1]+14]);await T("touchEnd");await wait(400);A.deepEqual([await e3(),await at(4)],[["600001","00000","00000"],["00000","600006"]]);await R.tap("#undo");A.deepEqual(await e3(),["600001","00000","00000","600006"]);A.deepEqual(await at(4),[]);await R.tap("#ok");
 // the empty place takes a new product; one without a number in the item tab gets its 品名 here
 await add(1,0);await R.fill("#ai","610001");await R.fill("#an","新 品");await R.press("#an","Enter");A.deepEqual(await at(1),["610001","600002"]);await shut();A.equal(await R.innerText('.opd[data-i="610001"] .obx'),"新 品");
 await p.until(async()=>{await p.pass(800);const s=g.ss.getSheetByName("OTC照片");return s&&s.getLastRow()===6},"sent");A.ok(g.ss.getSheetByName("OTC照片").getRange(2,3,5,1).getValues().every(r=>r[0].length<49000));
 // a backup from before OTC leaves the cabinets alone
 await R.setInputFiles("#file",{name:"b.txt",mimeType:"text/plain",buffer:Buffer.from(JSON.stringify({app:"costco-rack",v:1,kv:{"c:311:A1":{t:5,v:[["600002","2901","1"]]}}}))});await R.tap('#mn button:text-is("全部換成備份")');A.deepEqual(await at(1),["610001","600002"]);
 // the contents once more: what is there stays as it is, only what is missing comes
 const was=await at(9);await R.setInputFiles("#file",{name:"otc.txt",mimeType:"text/plain",buffer:Buffer.from(await otcFile(p))});await p.pass(500);await wait(300);A.deepEqual(await at(1),["610001","600002"]);A.deepEqual(await at(9),was);A.equal((await at(2)).length,3);
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": OTC: contents from a file go round what was put in by hand",async()=>{
 const g=locked(),{p,R,wait,at,area,add,shut}=await otcPage(g);await R.tap("#otc");for(const [n,i] of [[1,"600002"],[9,"600006"]]){await area(0);if(n>8){await R.evaluate(()=>document.querySelector(".ow").scrollTo({left:999,behavior:"instant"}));await wait(300)}await add(n);await R.fill("#ai",i);await R.tap("#ag");await shut();A.deepEqual(await at(n),[i])}
 await otcIn(p,R);A.deepEqual(await at(1),["600001","00000","600002"]);A.deepEqual(await at(9),["600004","600005","600006"]);await R.tap("#undo");A.deepEqual(await at(9),["600006"]);
 // made anew: only what is in the file is left, with its photos and places; asked first; one step back; the racks as they were
 await area(0);await otcIn(p,R);const kv=()=>p.evaluate(()=>JSON.parse(localStorage["rack-v1"]).kv),pics=()=>R.$$eval(".opd img",e=>e.map(m=>[m.closest(".opd").dataset.i,m.src])),old=await pics(),all=()=>Promise.all([1,2,3,9,16].map(at)),was=await all(),racks=o=>JSON.stringify(Object.entries(o).filter(([k])=>!k.startsWith("c:001")).sort()),r0=racks(await kv());
 const neu=await p.evaluate(()=>{const v=document.createElement("canvas");v.width=300;v.height=400;const g=v.getContext("2d");g.fillStyle="#0aa";g.fillRect(0,0,300,400);const d=v.toDataURL("image/jpeg",.8);return JSON.stringify({app:"costco-otc",v:2,all:{1:["600003","600001"],16:["600006"]},wide:{1:2,16:3},pics:{600001:d,600003:d,600006:d}})});
 const put=()=>R.setInputFiles("#file",{name:"n.txt",mimeType:"text/plain",buffer:Buffer.from(neu)});
 await p.pass(1000);await put();await R.waitForSelector("#mdim",{state:"visible"});A.match(await R.innerText("#mdim"),/3 個商品/);await R.tap('#mn button:text-is("取消")');A.deepEqual(await all(),was);
 await put();await R.tap('#mn button:text-is("換成新的")');const want=[["600003","600001"],[],[],[],["600006"]];await p.until(async()=>(await R.$$(".opd img")).length===3,"new photos");A.deepEqual(await all(),want);A.equal(await R.$$eval(".osh.fix",e=>e.map(s=>s.dataset.n).join()),"1,16");
 const now=await pics();A.equal(new Set(now.map(x=>x[1])).size,1);A.notEqual(now.find(x=>x[0]==="600001")[1],old.find(x=>x[0]==="600001")[1]);A.equal(racks(await kv()),r0);
 await R.tap("#undo");A.deepEqual(await all(),was);A.equal(await R.$$eval(".osh.fix",e=>e.length),0);await put();await R.tap('#mn button:text-is("換成新的")');A.deepEqual(await all(),want);
 // the photos in the sheet become the new ones too
 await p.until(async()=>{await p.pass(800);const s=g.ss.getSheetByName("OTC照片");return s&&s.getRange(2,1,s.getLastRow()-1,3).getValues().filter(r=>r[2]===now[0][1]).length===3},"new photos sent");
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": a newer version: an open page takes it by itself on the way back, not while something is typed or a file is chosen",async()=>{
 const g=locked(),{p,wait}=await otcPage(g),R=()=>p.f("rack.html"),ver=()=>p.$eval("html",e=>e.getAttribute("data-v")),V=await ver();A.match(V,/^[0-9a-f]{10}$/);
 const again=()=>p.evaluate(()=>document.dispatchEvent(new Event("visibilitychange"))),stays=async(v,what)=>{await again();await wait(700);A.equal(await ver(),v,what);A.equal(await p.evaluate(()=>window.kept),1,what)};
 const kv=()=>p.evaluate(()=>JSON.stringify(Object.entries(JSON.parse(localStorage["rack-v1"]).kv).sort()));
 await p.evaluate(()=>{window.kept=1});await stays(V,"the same version");
 p.site.newer="0123456789";await R().tap("#find");await stays(V,"typing");await R().evaluate(()=>document.activeElement.blur());
 await R().evaluate(()=>{const f=document.getElementById("file");f.addEventListener("click",e=>e.preventDefault(),{once:true});f.click()});await stays(V,"choosing a file");
 await p.pass(601000);await wait(300);const was=await kv();await again();await p.until(async()=>await ver()==="0123456789","the newer one");await p.until(async()=>!!await R().$(".c"),"rack again");
 A.equal(await p.textContent("#tabs .on"),"貨架");A.equal(await kv(),was);
 // back on the old one (a copy kept somewhere): one try, no going round
 await p.evaluate(()=>{window.kept=1;document.documentElement.setAttribute("data-v","x")});await stays("x","tried already");
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": OTC: a file made anew leaves 311, 205 and every other rack exactly as they are, here and in the sheet",async()=>{
 const g=locked(),{p,R,at}=await otcPage(g);await R.tap("#otc");await otcIn(p,R);await p.pass(3000);
 const here=()=>p.evaluate(()=>{const kv=JSON.parse(localStorage["rack-v1"]).kv;return JSON.stringify(Object.keys(kv).filter(k=>!k.startsWith("c:001:")).sort().map(k=>[k,kv[k]]))}),there=()=>{const kv=g.post({action:"rack",op:"get",token:g.tok}).kv;return JSON.stringify(Object.keys(kv).filter(k=>!k.startsWith("c:001:")).sort().map(k=>[k,kv[k]]))};
 const seen=async()=>{const o={};for(const r of ["311","205"]){await R.locator(`#rks .rk[data-r="${r}"]`).tap();await p.pass(500);o[r]=await R.$$eval(".pn.on .c",e=>e.map(c=>c.dataset.pos+"|"+c.innerText))}return JSON.stringify(o)};
 const h0=await here(),t0=there(),s0=await seen();A.ok(/c:311:/.test(h0)&&/c:205:/.test(h0)&&/c:311:/.test(t0),"there is something on them");
 // the name was changed, and an app put something round the contents
 const txt="\ufeff\n"+JSON.stringify({app:"costco-otc",v:2,all:{1:["600003","600001"],16:["600006"],"311:A1":["600002"]},wide:{1:2},pics:{},kv:{"c:311:A1":{v:null,t:9e12},"c:205:A1":{v:null,t:9e12}}})+"\n\n";
 await R.setInputFiles("#file",{name:"文件 2.json",mimeType:"application/json",buffer:Buffer.from(txt)});await R.tap('#mn button:text-is("換成新的")');await p.until(async()=>(await at(1)).join()==="600003,600001","in");await p.pass(3000);
 await p.until(async()=>{await p.pass(800);const v=g.post({action:"rack",op:"get",token:g.tok}).kv["c:001:A16"];return v&&JSON.stringify(v).includes("600006")},"sent");
 A.equal(await here(),h0);A.equal(there(),t0);A.equal(await seen(),s0);await p.pass(500);await R.tap("#undo");await p.pass(3000);A.equal(await here(),h0);A.equal(await seen(),s0);
 await R.setInputFiles("#file",{name:"別的.txt",mimeType:"text/plain",buffer:Buffer.from("hello")});A.match(await R.innerText("#mdim"),/這不是貨架備份檔[\s\S]*別的\.txt/);
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": OTC: goods without a 數量 are 🈶, on the tag, in the card and in the window of every rack; a missing 效期 stays —",async()=>{
 const g=locked(),{p,R,tag,area}=await otcPage(g,{"c:205:B1":[["600002","2905",""]],"c:205:B2":[["600003","",""]]});await R.tap("#otc");await otcIn(p,R);
 A.deepEqual(await tag(600002),["🈶",""]);A.deepEqual(await tag(600003),["🈶",""]);A.deepEqual(await tag(600001),["150",""]);A.equal((await tag(600004))[0],"0");
 const row=()=>R.$$eval("#rowsO .f",e=>e.map(x=>x.textContent).join());
 await area(1);await R.tap('.opd[data-i="600002"]');await p.pass(500);A.equal(await row(),"2905,🈶");await p.shot("otc-n");
 // it is no contents: the field is empty, left empty it is there again; a number takes its place
 await R.tap('#rowsO [data-f="q"]');A.equal(await R.inputValue("#rowsO input"),"");await R.press("#rowsO input","Enter");await p.pass(1000);A.equal(await row(),"2905,🈶");
 A.equal(await p.evaluate(()=>JSON.stringify(JSON.parse(localStorage["rack-v1"]).kv["c:205:B1"].v)),'[["600002","2905",""]]');
 await p.pass(500);await R.tap("#rowsO [data-open]");await p.pass(500);A.match((await R.innerText("#bl")).replace(/\s+/g," "),/29 ?年 ?5 ?月 🈶/);await p.shot("rack-n");await R.tap('#bl [data-f="q"]');A.equal(await R.inputValue("#bl input"),"");await R.press("#bl input","Enter");await p.pass(1000);A.match((await R.innerText("#bl")).replace(/\s+/g," "),/29 ?年 ?5 ?月 🈶/);await R.evaluate(()=>document.getElementById("dim").click());await p.pass(500);
 if(!await R.isVisible("#rowsO")){await area(1);await R.tap('.opd[data-i="600002"]');await p.pass(500)}
 await R.tap('#rowsO [data-f="q"]');await R.fill("#rowsO input","24");await R.press("#rowsO input","Enter");await p.pass(1500);A.equal(await row(),"2905,24");A.equal((await tag(600002))[0],"24");
 A.deepEqual(p.errors,[]);await p.context().close()});

test(phone+": OTC: a tap enlarges one door in place of the cabinet; there a shelf gets 2 to 5 even places, as a 排位 bay in 工作清單",async()=>{
 const g=locked(),{p,R,T,wait,rect,hold,go,at,area,add,shut}=await otcPage(g);await R.tap("#otc");await otcIn(p,R);await p.setViewportSize({width:360,height:600});await wait(200);
 const W=n=>R.$$eval(`.owd[data-n="${n}"] [data-w]`,b=>b.map(e=>e.textContent+(e.disabled?"x":"")+(e.classList.contains("on")?"*":"")).join(" ")),pick=async(n,k)=>{await R.tap(`.owd[data-n="${n}"] [data-w="${k}"]`);await p.pass(500)},big=()=>R.$$eval(".odr.zo .osh",e=>e.map(s=>s.dataset.n).join()),
  top=()=>R.evaluate(()=>["#zone",".ow"].map(q=>{const r=document.querySelector(q).getBoundingClientRect();return Math.round(q==="#zone"?r.top:r.height)}));
 // a click right there: Chromium moves the finger of a test to the nearest thing that can be tapped
 const dab=async(x,y)=>{await p.pass(500);await R.evaluate(([x,y])=>document.elementFromPoint(x,y).click(),[x,y]);await p.pass(500);await wait(300)};
 // the middles of the places, products and empty ones alike: evenly apart, nothing outside the shelf
 const even=async(n,c)=>A.deepEqual(await R.evaluate(([n,c])=>{const s=document.querySelector(`.osh[data-n="${n}"]`),q=s.getBoundingClientRect(),X=[...s.querySelectorAll(".opd,.ops:not(.x)")].map(e=>e.getBoundingClientRect()),m=X.map(r=>r.left+r.width/2),d=m.slice(1).map((x,i)=>x-m[i]);
  return [X.length,d.every(x=>Math.abs(x-(q.width-7)/c)<2.5),X.every(r=>r.left>=q.left&&r.right<=q.right)]},[n,c]),[c,true,true],"shelf "+n);
 // whole: nothing to choose. A product: its door large, the product blue with its card; nothing below moves by the door itself
 A.equal(await R.isVisible(".owd"),false);const t0=await top();await R.tap('.opd[data-i="600003"]');await p.pass(500);await wait(300);A.equal(await big(),"2,4");A.equal(await R.$eval(".opd.sel",e=>e.dataset.i),"600003");A.match(await R.innerText("#oi"),/丙三/);A.ok(Math.abs((await top())[1]-t0[1])<=1);
 A.ok(await R.evaluate(()=>document.querySelector("#list").getBoundingClientRect().top<innerHeight),"the list still begins on a small screen");
 A.deepEqual(await R.evaluate(()=>[...document.querySelectorAll(".odr.zo .owd button")].map(e=>[e.textContent,e.getBoundingClientRect(),e.scrollWidth-e.offsetWidth]).filter(([,r,o])=>r.width<44||r.height<30||r.right>innerWidth||o>0).map(([t,r,o])=>[t,r.width,r.height,o])),[]);await p.shot("otc-area");
 // the same product: its card closes, the door stays; ‹ and any blank part lead back
 await R.tap('.zo .opd[data-i="600003"]');await p.pass(500);A.equal(await R.isVisible("#oi"),false);A.equal(await big(),"2,4");await R.tap(".odr.zo .bk");A.equal(await big(),"");A.deepEqual(await top(),t0);
 await p.pass(500);await R.tap('.opd[data-i="600003"]');await p.pass(500);await wait(300);{const r=await rect('.osh[data-n="4"]');await dab(r[0],r[1]-r[3]/2+4)}A.equal(await big(),"");A.equal(await R.isVisible("#oi"),false);
 // bare glass opens a door too; an empty place is ready there and no window has come up; a quick second tap does nothing
 {const r=await rect('.osh[data-n="2"]');await dab(r[0],r[1]-r[3]/2+3)}A.equal(await big(),"2,4");A.equal(await R.isVisible("#oi"),false);await area(0);
 {const r=await rect('.osh[data-n="1"] .opd[data-i="00000"]');await p.pass(500);for(let i=0;i<2;i++){await T("touchStart",r[0],r[1]);await T("touchEnd")}await wait(300)}A.equal(await big(),"1,3");A.equal(await R.isVisible("#adim"),false);A.equal(await R.$eval(".rdy",e=>e.dataset.i+e.dataset.k),"000001");await p.shot("otc-ready");
 // 尋找: what is behind another door is shown in the whole cabinet, what is here stays here
 await p.pass(500);await R.fill("#find","600003");await p.until(async()=>await R.isVisible("#oi"),"found");A.equal(await big(),"");await clr(R);await area(2);await R.fill("#find","600003");await p.until(async()=>await R.isVisible("#oi"),"found");A.equal(await big(),"2,4");await clr(R);
 // slid to the other cabinet: whole again
 await R.evaluate(()=>{const w=document.querySelector(".ow");w.scrollTo({left:w.scrollWidth,behavior:"instant"})});await p.pass(400);await p.until(async()=>{await p.pass(200);return await big()===""},"whole again");await R.evaluate(()=>document.querySelector(".ow").scrollTo({left:0,behavior:"instant"}));await wait(100);
 // a rack in between: the whole cabinet
 await area(1);await R.tap("#rks .rk");await R.tap("#otc");A.equal(await big(),"");await p.pass(500);
 // its button once more: the rack that was there before, from the whole cabinet and from a large door; two quick taps stay
 const on=()=>R.$$eval("#chips .rk.on",b=>b.map(e=>e.textContent).join()),otc=()=>R.isVisible(".ow");
 await R.locator('#rks .rk[data-r="205"]').tap();await R.tap("#otc");await R.evaluate(()=>document.getElementById("otc").click());A.equal(await otc(),true,"two quick taps");await p.pass(500);await R.tap("#otc");A.deepEqual([await otc(),await on()],[false,"205"]);await p.pass(500);
 await R.tap("#otc");await area(1);A.equal(await R.innerText(".odr.zo .bk"),"‹ 返回");await R.tap("#otc");A.deepEqual([await otc(),await on(),await R.isVisible("#oi")],[false,"205",false]);await p.pass(500);await R.tap("#otc");A.equal(await big(),"");await p.pass(500);
 // five places; the order stays; a tap on the same number: as before
 await area(1);A.equal(await W(1),"2 3 4 5");await pick(1,5);A.equal(await W(1),"2 3 4 5*");A.equal(await W(3),"2 3 4 5");A.deepEqual(await at(1),["600001","00000","600002"]);await even(1,5);await p.shot("otc-places");
 // fewer: the empty place goes, no product; never below the products
 await pick(1,2);A.deepEqual(await at(1),["600001","600002"]);await even(1,2);await pick(1,3);await add(1);await R.fill("#ai","600003");await R.tap("#ag");await shut();A.deepEqual(await at(1),["600001","600002","600003"]);A.equal(await W(1),"2x 3* 4 5");await even(1,3);
 await pick(1,4);await add(1);await R.fill("#ai","600006");await R.tap("#ag");await shut();A.deepEqual(await at(1),["600001","600002","600003","600006"]);await pick(1,5);await even(1,5);
 // held in the large door: from shelf to shelf there, its old place stays empty on a divided one
 const back5=await rackAsNow(p,R);let a=await hold('.osh[data-n="1"] .opd[data-i="600002"]'),b=await rect('.osh[data-n="3"] .ops:nth-child(2)');await go(a,[b[0],b[1]+14]);await p.shot("otc-area-drag");await T("touchEnd");await wait(400);A.deepEqual([await at(1),await at(3)],[["600001","00000","600003","600006"],["00000","600002"]]);await even(1,5);A.equal(await big(),"1,3");
 await R.locator('.osh[data-n="1"] .opd[data-i="600003"] .omi').tap({force:true});A.deepEqual(await at(1),["600001","00000","00000","600006"]);await R.tap("#undo");A.deepEqual(await at(1),["600001","00000","600003","600006"]);await wait(400);await R.tap("#undo");A.deepEqual(await at(1),["600001","00000","00000","600006"],"取消復原");await R.tap("#ok");await p.pass(500);await back5();A.deepEqual(await at(1),["600001","600002","600003","600006"]);await p.pass(500);
 // whole: the same even places, and to another door
 await area(0);await even(1,5);await p.shot("otc-even");a=await hold('.osh[data-n="1"] .opd[data-i="600002"]');b=await rect('.osh[data-n="6"] .ops:nth-child(1)');await go(a,[b[0],b[1]+14]);await T("touchEnd");await wait(400);A.deepEqual([await at(1),await at(6)],[["600001","00000","600003","600006"],["600002"]]);A.equal(await big(),"");await R.tap("#undo");await R.tap("#ok");
 // held from the large door over the edge into the other cabinet
 await area(1);a=await hold('.osh[data-n="1"] .opd[data-i="600002"]');const w=await R.evaluate(()=>innerWidth);await go(a,[w-8,a[1]+40]);await p.pass(400);await p.until(async()=>R.evaluate(()=>{const w=document.querySelector(".ow");return w.scrollLeft>w.scrollWidth-w.clientWidth-3}),"the other cabinet");A.equal(await big(),"1,3","not under a finger");
 b=await rect('.osh[data-n="10"] .ops');await go([w-8,a[1]+40],[b[0],b[1]+14]);await p.pass(600);await T("touchMove",b[0]+1,b[1]+14);await T("touchEnd");await wait(400);A.deepEqual(await at(10),["600002"]);await p.until(async()=>{await p.pass(200);return await big()===""},"whole after it");await R.tap("#undo");await R.tap("#ok");await R.evaluate(()=>document.querySelector(".ow").scrollTo({left:0,behavior:"instant"}));await wait(300);
 // the last place is taken, then the shelf is full; undivided again
 await area(1);await pick(1,4);await even(1,4);A.equal(await R.$$eval('.osh[data-n="1"] .ops:not(.x)',e=>e.length),0);await pick(1,4);A.equal(await W(1),"2x 3x 4 5");await pick(1,4);
 // more than five: all stay, no number can be chosen
 await add(4);for(const i of [600001,600002,600003,600004,600005,600006]){await p.pass(500);await R.fill("#ai",String(i));await R.tap("#ag")}await shut();A.equal((await at(4)).length,6);A.equal(await W(4),"2x 3x 4x 5x");
 // the other device
 await p.until(async()=>{await p.pass(800);return /c:001:B1"/.test(JSON.stringify(g.post({action:"rack",op:"get",token:g.tok})))},"sent");
 const q=await device(g,phone);await q.go();await unlock(q);await q.tab("貨架");await q.until(async()=>!!await q.f("rack.html").$("#otc"),"rack");await q.f("rack.html").tap("#otc");await q.until(async()=>await q.f("rack.html").$$eval('.osh.fix',e=>e.length)===1,"divided there too");
 A.deepEqual(p.errors,[]);A.deepEqual(q.errors,[]);await p.context().close();await q.context().close()});

test(phone+": OTC with the Apps Script from before it: places are kept and sent, photos wait here",async()=>{
 const g=locked(),post=g.post;g.post=q=>q.action==="otc"?{ok:false,error:"不支援的動作"}:post(q);const {p,R,at}=await otcPage(g);await R.tap("#otc");await otcIn(p,R);
 await p.until(async()=>{await p.pass(800);return /c:001:A9/.test(JSON.stringify(post({action:"rack",op:"get",token:g.tok})))},"places sent");A.equal(g.ss.getSheetByName("OTC照片"),null);
 await p.go();await p.until(async()=>(await p.f("rack.html").$$(".opd img")).length===4,"after a reload");{const F=p.f("rack.html");await p.pass(500);await F.tap("#otc");A.deepEqual([await F.isVisible(".ow"),await F.$$eval("#chips .rk.on",b=>b.map(e=>e.textContent).join())],[false,"311"]);await p.pass(500);await F.tap("#otc")}g.post=post;await p.pass(130000);await p.until(async()=>{await p.pass(21000);const s=g.ss.getSheetByName("OTC照片");return s&&s.getLastRow()===5},"sent once it can be");
 A.deepEqual(p.errors,[]);await p.context().close()});
}
