// node --test tests/*.test.js   — 密碼鎖 in apps-script/Code.gs, on a pretend spreadsheet
process.env.TZ="Asia/Taipei";
const test=require("node:test"),A=require("node:assert/strict"),{make,sampleMvm}=require("./gs-mock.js");
const FY={26:new Date(2025,8,1),27:new Date(2026,7,31),28:new Date(2027,7,30)},DAY=864e5;
const at=(fy,p,n)=>new Date(FY[fy].getFullYear(),FY[fy].getMonth(),FY[fy].getDate()+(p-1)*28+(n||0),12);
const tabs=()=>({"FY27 MVM":sampleMvm(27,{fyStart:FY[27]}),"FY26 MVM":sampleMvm(26,{fyStart:FY[26]}),"FY28 MVM":sampleMvm(28,{fyStart:FY[28]}),
 item:{values:[["位置","item","品名","標示","範圍"],["E9","555001","機密甲","",""],["D1","555002","機密乙","",""],["","555003","機密丙","",""]]},"預計排面":{values:[["x"]]}});
const dev=n=>String(n).padStart(32,"0"),PW="abcd1234",W=x=>JSON.stringify(x);
function fresh(when){const g=make(tabs());g.env.fixed=+(when||at(27,5,3));return g}
function code(g){g.env.alerts.length=0;g.gs.adminCode();return /：([A-Za-z]{5})\n/.exec(g.env.alerts[0])[1]}
const L=(g,op,o)=>g.post({action:"lock",op,...o});
function locked(when){const g=fresh(when),r=L(g,"join",{code:code(g),pw:PW,dev:dev(1)});A.ok(r.ok,W(r));g.tok=r.token;return g}
const SECRET=/機密|55500|locked content/;
const later=(t,p)=>new RegExp(t.map(([fy,P])=>`${fy}${String(P).padStart(2,"0")}`).join("|"));

test("off until the first password: everything as before",()=>{const g=fresh();
 A.equal(L(g,"state",{}).on,0);A.match(g.get(),/271301/);A.equal(g.getJson({action:"layout"}).ok,true);
 A.equal(g.getJson({action:"work",op:"get"}).lists!==undefined,true);A.equal(g.getJson({action:"promo",op:"delete",fy:"27",locs:"[]",pw:"x"}).error,"密碼錯誤")});

const ALL=[{action:"mvm"},{action:"layout"},{action:"layout",op:"add",slot:"A1",item:"1",name:"x"},{action:"layout",op:"delete",slot:"E9",item:"555001"},{action:"layout",op:"swap",slot:"E9",to:"D1"},{action:"layout",op:"flag",slot:"E9",flag:"MVM"},{action:"layout",op:"geo",slot:"C1",geo:"0,0,1,1"},{action:"layout",op:"pos",slot:"E9",pos:"排位 2/4"},
 {action:"layout2",b:"lay",op:"add",slot:"A1",item:"1",name:"x"},{action:"layout2",b:"boss"},{action:"work",op:"get"},{action:"work",op:"put",k:"work",ts:"9",id:"a",i:"0",n:"1",d:"e30="},{action:"rack",op:"get"},{action:"rack",op:"put",d:"e30="},
 {action:"endcap",item:"5",name:"x"},{action:"endcap",item:"555003",op:"delete"},{action:"items",op:"get"},{action:"items",op:"short",item:"555001",v:"x"},{action:"items",op:"renum",item:"555001",to:"555009"},{action:"items",op:"uses",item:"555001",to:"555009"},{action:"add",start:"2026-12-21",end:"2027-01-03",item:"270501",type:"MVM"},{action:"paid",fy:"27",label:"P5W1W2",text:"x"},{action:"note",op:"add",start:"2026-12-21",end:"2027-01-03",l1:"x"},{action:"promo",op:"cell",fy:"27",locs:"[]",v:"{}",old:"[]"},{action:"promo",op:"delete",fy:"27",locs:"[]"},{action:"nothing"},{action:"__proto__"},{action:"constructor"}];
test("locked: every action is refused without a token, by GET and POST, and nothing changes",()=>{const g=locked();
 const snap=()=>W([g.ss.getSheets().map(s=>s.getDataRange().getDisplayValues()),Object.keys(g.SP._m).filter(k=>!/^lock/.test(k)).map(k=>g.SP._m[k])]),was=snap();
 for(const a of ALL)for(const extra of [{},{who:"1"},{who:1,admin:1},{token:""},{token:"0".repeat(64)},{token:"x"},{token:{a:1}},{token:[g.tok,1]},{pw:"abcd1234"},{pw:PW,on:0}]){
  const p=g.post({...a,...extra}),q=g.get({...a,...extra});A.equal(p.locked,true,W(a));A.equal(p.sheets,undefined);A.match(q,/"locked":true/);A.doesNotMatch(q+W(p),SECRET)}
 for(const a of ALL)A.match(g.get({...a,token:g.tok}),/"locked":true/,"a token in an address does not count");
 for(const op of ["close","change","list","invite","remove","x"]){A.equal(L(g,op,{at:1,name:"x",old:PW,pw:PW,dev:dev(7)}).locked,true);A.equal(g.getJson({action:"lock",op,token:g.tok}).locked,true)}
 A.equal(g.getJson({action:"lock",op:"open",pw:PW,dev:dev(1)}).locked,true);
 A.equal(snap(),was)});
test("errors, callbacks and odd bodies give nothing away",()=>{const g=locked();
 for(const b of ["","{","null","[]","5","\"x\""]){const r=g.gs.doPost({postData:{contents:b}}).t;A.doesNotMatch(r,/270701|271301/);A.doesNotMatch(r,SECRET)}
 for(const e of [undefined,{},{parameter:null}])A.doesNotMatch(g.gs.doGet(e).t,/270701/);
 A.match(g.get({callback:"fn"}),/^fn\(/);A.doesNotMatch(g.get({callback:"fn"}),/270701/);A.match(g.get({callback:"a(b"}),/^\{/)});
test("with a token everything can be read and changed, by every slot",()=>{const g=locked();
 A.match(W(g.post({action:"mvm",token:g.tok})),/281301/);A.match(W(g.post({action:"layout",token:g.tok})),/機密甲/);
 A.equal(g.post({action:"layout",op:"add",slot:"A1",item:"555002",token:g.tok}).ok,true);
 const inv=L(g,"invite",{at:1,name:"小明",token:g.tok}),j=L(g,"join",{code:inv.code,pw:"Zz9!@#$%",dev:dev(2)});A.ok(j.ok);A.equal(j.admin,false);
 A.match(W(g.post({action:"layout",token:j.token})),/機密甲/);A.ok(g.post({action:"paid",fy:"27",label:"P5W1W2",text:"新付費",token:j.token}).ok);A.match(g.get(),/新付費/);
 for(const op of ["list","invite","remove"])A.match(L(g,op,{at:2,name:"x",token:j.token}).error,/只有管理者/)});

test("public part: past, this P and the next; nothing of later ones, on every day of three years",()=>{const g=locked();
 for(let d=+at(26,1);d<+at(28,3);d+=DAY){g.env.fixed=d;const t=new Date(d).toDateString(),S=g.getJson().sheets;
  const fy=d>=+FY[28]?28:d>=+FY[27]?27:26,p=Math.min(13,Math.floor((d-FY[fy])/DAY/28)+1);
  for(let f=26;f<=28;f++){const s=W(S[`FY${f} MVM`]);for(let q=1;q<=13;q++){const n=(f-fy)*13+q-p,tag=`${f}${String(q).padStart(2,"0")}`,all=[`"${tag}01"`,`"${tag}02"`,`"${tag}03"`,`付${tag}A`,`付${tag}B`,`備${tag}`,`"P${q}W1W2"`,`"P${q}W3W4"`];
   if(n<=1)A.ok(all.every(x=>s.includes(x)),`${t} should show ${tag}`);else{A.ok(!all.some(x=>s.includes(x)),`${t} must hide ${tag}`);A.ok(!s.includes(`品${tag}`))}}}
 }});
test("public part: midnight in Taipei, whatever the server's own clock says",()=>{const g=locked();
 g.env.fixed=Date.UTC(2027,0,17,15,59);A.ok(!g.get().includes('"270701"'));g.env.fixed=Date.UTC(2027,0,17,16,1);A.ok(g.get().includes('"270701"'));A.ok(!g.get().includes('"270801"'))});
test("public part: a later special written in the wrong place, a long note, a text line, a stray cell",()=>{const g=make(tabs());g.env.fixed=+at(27,5,3);
 const sh=g.ss.getSheetByName("FY27 MVM"),put=(r,c,v)=>sh.getRange(r,c,1,v.length).setValues([v]);
 put(40,2,["3/20-4/11","888001","未來甲 -10","","9","8"]);put(41,2,["2027/02/20-2027/03/11","888002","未來乙","","9","8"]);put(42,2,["12/21-1/3、2/20-3/11","未來丙"]);put(43,2,["","未來丁 續行"]);
 put(60,9,["","","未來戊"]);
 A.ok(L(g,"join",{code:code(g),pw:PW,dev:dev(1)}).ok);const s=g.get();A.doesNotMatch(s,/未來|88800/)});
test("public answer is not mixed up with the full one in the cache",()=>{const g=locked();g.post({action:"mvm",token:g.tok});A.doesNotMatch(g.get(),/271301/);A.match(W(g.post({action:"mvm",token:g.tok})),/271301/)});

test("password rules",()=>{const g=fresh(),c=code(g);
 for(const pw of ["","abc1234","abcdefgh","12345678","abcd1234efgh5","abcd 1234","ａbcd1234","密碼abcd123","abcd123é","!!!!!!!!"])A.equal(L(g,"join",{code:c,pw,dev:dev(1)}).error,"密碼不符合規則",pw);
 A.ok(L(g,"join",{code:c,pw:"aB3$_-~^12",dev:dev(1)}).ok);
 A.equal(L(g,"open",{pw:"ab3$_-~^12",dev:dev(1)}).ok,false);A.ok(L(g,"open",{pw:"aB3$_-~^12",dev:dev(1)}).ok)});
test("nothing readable is stored",()=>{const g=locked();const s=W(g.SP._m);A.ok(!s.includes(PW));A.ok(!s.includes(g.tok));A.ok(!s.includes(dev(1)))});
test("invite codes: 5 letters, no look-alikes, exact case, one use, one day, replaced by a newer one",()=>{const g=locked(),seen=new Set();
 for(let i=0;i<300;i++){const c=g.gs.newCode_();A.match(c,/^[A-HJ-NP-Za-km-np-z]{5}$/);seen.add(c)}A.ok(seen.size>295);
 let c=L(g,"invite",{at:1,name:"甲",token:g.tok}).code;const sw=[...c].map(x=>x===x.toUpperCase()?x.toLowerCase():x.toUpperCase()).join("");
 A.equal(L(g,"join",{code:sw,pw:"qqqq1111",dev:dev(20)}).ok,false);A.ok(L(g,"join",{code:c,pw:"qqqq1111",dev:dev(21)}).ok);A.equal(L(g,"join",{code:c,pw:"qqqq2222",dev:dev(22)}).ok,false);
 A.match(L(g,"invite",{at:1,name:"乙",token:g.tok}).error,/有人/);
 c=L(g,"invite",{at:2,name:"乙",token:g.tok}).code;const c2=L(g,"invite",{at:2,name:"乙",token:g.tok}).code;A.equal(L(g,"join",{code:c,pw:"wwww1111",dev:dev(23)}).ok,false);
 g.env.fixed+=DAY+1;A.equal(L(g,"join",{code:c2,pw:"wwww1111",dev:dev(24)}).ok,false);
 A.equal(L(g,"join",{code:"",pw:"wwww1111",dev:dev(25)}).ok,false)});
test("the same password twice is refused without telling whose",()=>{const g=locked(),c=L(g,"invite",{at:1,name:"甲",token:g.tok}).code,r=L(g,"join",{code:c,pw:PW,dev:dev(2)});A.equal(r.error,"請換一組密碼");A.ok(L(g,"join",{code:c,pw:"other123",dev:dev(2)}).ok)});

test("third wrong password: that device waits ten minutes, even with the right one",()=>{const g=locked();
 for(const [d,name] of [[1,"known"],[50,"unknown"]]){
  A.equal(L(g,"open",{pw:"x",dev:dev(d)}).wait,undefined,name);A.equal(L(g,"open",{pw:"x",dev:dev(d)}).wait,undefined);const r=L(g,"open",{pw:"x",dev:dev(d)});A.equal(r.wait,600000);A.match(r.error,/10 分鐘/);
  A.ok(L(g,"open",{pw:PW,dev:dev(d)}).wait>0);g.env.fixed+=9.9*60000;A.ok(L(g,"open",{pw:PW,dev:dev(d)}).wait>0);g.env.fixed+=0.2*60000;A.ok(L(g,"open",{pw:PW,dev:dev(d)}).ok)}
 A.match(L(g,"open",{pw:PW,dev:"x"}).error,/重新整理/)});
test("a right one clears the count",()=>{const g=locked();for(let i=0;i<5;i++){L(g,"open",{pw:"x",dev:dev(1)});L(g,"open",{pw:"x",dev:dev(1)});A.ok(L(g,"open",{pw:PW,dev:dev(1)}).ok)}});
test("many made-up devices: 30 tries an hour together; known devices still get in",()=>{const g=locked();let seen=0;
 for(let i=0;i<500;i++){const r=L(g,"open",{pw:"guess"+i+"a",dev:dev(1000+i)});if(!r.wait)seen++}
 A.equal(seen,30);A.ok(L(g,"open",{pw:PW,dev:dev(5000)}).wait>0);A.ok(L(g,"open",{pw:PW,dev:dev(1)}).ok);
 seen=0;for(let i=0;i<100;i++)if(!L(g,"join",{code:"ABCDE",pw:"abcd1235",dev:dev(6000+i)}).wait)seen++;A.equal(seen,30);
 const c=code(g);A.ok(L(g,"join",{code:c,pw:"new12345",dev:dev(7000)}).ok,"a new admin code clears it")});

test("a token ends after a day; several devices side by side; lock now",()=>{const g=locked(),b=L(g,"open",{pw:PW,dev:dev(2)});
 A.equal(b.left,DAY);A.ok(g.post({action:"layout",token:g.tok}).ok);A.ok(g.post({action:"layout",token:b.token}).ok);
 L(g,"close",{token:b.token});A.equal(g.post({action:"layout",token:b.token}).locked,true);A.ok(g.post({action:"layout",token:g.tok}).ok);
 g.env.fixed+=DAY-1000;A.ok(g.post({action:"layout",token:g.tok}).ok);g.env.fixed+=2000;A.equal(g.post({action:"layout",token:g.tok}).locked,true);
 A.equal(g.post({action:"rack",op:"put",d:"e30=",token:g.tok}).locked,true)});
test("change one's own password: old needed, other devices out, new one in",()=>{const g=locked(),b=L(g,"open",{pw:PW,dev:dev(2)});
 A.equal(L(g,"change",{old:"nope1234",pw:"newp1234",dev:dev(1),token:g.tok}).error,"舊密碼錯誤");const r=L(g,"change",{old:PW,pw:"newp1234",dev:dev(1),token:g.tok});A.ok(r.ok&&r.admin);
 A.equal(g.post({action:"layout",token:b.token}).locked,true);A.equal(g.post({action:"layout",token:g.tok}).locked,true);A.ok(g.post({action:"layout",token:r.token}).ok);
 A.equal(L(g,"open",{pw:PW,dev:dev(1)}).ok,false);A.ok(L(g,"open",{pw:"newp1234",dev:dev(1)}).ok)});
test("remove a colleague: out at once, password dead, others stay; the admin's own place cannot be removed",()=>{const g=locked(),c=L(g,"invite",{at:3,name:"丙",token:g.tok}).code,j=L(g,"join",{code:c,pw:"cccc1111",dev:dev(3)});
 A.ok(g.post({action:"layout",token:j.token}).ok);A.ok(L(g,"remove",{at:3,token:g.tok}).ok);A.equal(g.post({action:"layout",token:j.token}).locked,true);A.equal(L(g,"open",{pw:"cccc1111",dev:dev(3)}).ok,false);A.ok(g.post({action:"layout",token:g.tok}).ok);
 for(const at of [0,10,-1,1.5,"x","length"])A.equal(L(g,"remove",{at,token:g.tok}).ok,false);A.equal(L(g,"list",{token:g.tok}).slots.length,10)});
test("forgotten admin password: menu on a computer, or the tab 密碼 from the phone app",()=>{const g=locked();const t=g.ss.insertSheet("密碼"),cell=t.getRange(1,1);cell.setValue("重設");g.gs.onEdit({range:cell});
 const c=cell.getValue();A.match(c,/^[A-Za-z]{5}$/);A.ok(L(g,"open",{pw:PW,dev:dev(1)}).ok,"the old one works until then");const r=L(g,"join",{code:c,pw:"reset123",dev:dev(9)});A.ok(r.ok&&r.admin);
 A.equal(L(g,"open",{pw:PW,dev:dev(1)}).ok,false);cell.setValue("");g.gs.onEdit({range:cell});A.equal(cell.getValue(),"");A.doesNotMatch(g.get(),new RegExp(c));A.equal(g.held(),false)});
test("the way back: 關閉密碼鎖 opens everything as before, a new code locks again",()=>{const g=locked();g.env.answer="NO";g.gs.lockOff();A.equal(L(g,"state",{}).on,1);g.env.answer="OK";g.gs.lockOff();A.equal(L(g,"state",{}).on,0);
 A.ok(g.getJson({action:"layout"}).ok);A.match(g.get(),/271301/);A.ok(L(g,"join",{code:code(g),pw:"again123",dev:dev(1)}).ok);A.equal(g.getJson({action:"layout"}).locked,true)});
test("menus are there",()=>{const g=fresh();g.gs.onOpen();A.deepEqual(g.env.menu,["redrawLayout","adminCode","lockOff"]);for(const f of g.env.menu)A.equal(typeof g.gs[f],"function")});
test("40 devices fit in one property",()=>{const g=locked();for(let i=0;i<60;i++)A.ok(L(g,"open",{pw:PW,dev:dev(1)}).ok);
 for(let i=0;i<60;i++){g.env.fixed+=1000;const c=L(g,"open",{pw:PW,dev:dev(100+i)});A.ok(c.ok)}A.ok(JSON.parse(g.SP._m.lock_s).length<=40)});
test("OTC photos: only unlocked, a hidden tab of their own, the newer one stays, nothing but pictures",()=>{const g=locked(),o=(p,k)=>g.post({action:"otc",token:k===0?"":g.tok,...p}),pic=x=>"data:image/jpeg;base64,"+Buffer.from(x).toString("base64");
 A.equal(o({op:"get"},0).locked,true);A.equal(o({op:"put",item:"600001",t:5,d:pic("a")},0).locked,true);A.equal(g.getJson({action:"otc",op:"get"}).locked,true);A.deepEqual(o({op:"get"}).v,{});A.equal(g.ss.getSheetByName("OTC照片"),null);
 A.ok(o({op:"put",item:"600001",t:5,d:pic("a")}).ok);A.ok(o({op:"put",item:"600002",t:6,d:pic("b")}).ok);A.equal(o({op:"put",item:"600001",t:4,d:pic("old")}).t,5);A.deepEqual(o({op:"get"}).v,{600001:5,600002:6});
 A.ok(o({op:"put",item:"600001",t:9,d:pic("c")}).ok);A.deepEqual(o({op:"get",items:"600001,600009"}).pics,{600001:[9,pic("c")]});A.equal(g.ss.getSheetByName("OTC照片").getLastRow(),3);
 for(const bad of [{item:"12"},{t:0},{d:"x"},{d:"=IMPORTDATA(1)"},{d:pic("x".repeat(50000))},{d:"data:text/html;base64,AAAA"}])A.equal(o({op:"put",item:"600003",t:1,d:pic("z"),...bad}).ok,false,JSON.stringify(bad).slice(0,40));
 A.equal(o({op:"x"}).ok,false);A.equal(g.held(),false);A.deepEqual(Object.keys(g.post({action:"mvm",token:g.tok}).sheets).filter(n=>!/^FY/.test(n)),[])});
// ---- 只能看: the places behind the first four
const viewer=(g,at,pw,d)=>{const i=L(g,"invite",{at,name:"看"+at,token:g.tok});A.ok(i.ok,W(i));return L(g,"join",{code:i.code,pw,dev:dev(d)})};
const b64=o=>Buffer.from(JSON.stringify(o)).toString("base64"),snapOf=g=>W([g.ss.getSheets().map(s=>[s.getName(),s.getDataRange().getDisplayValues()]),Object.keys(g.SP._m).filter(k=>!/^lock/.test(k)).sort().map(k=>[k,g.SP._m[k]])]);
// what the tabs a viewer has do not show is called 機密 (names) or 5550xx (items); what they do show is 6000xx
function filled(){const g=locked(),ok=r=>A.ok(r.ok,W(r)),it=g.ss.getSheetByName("item");it.getRange(it.getLastRow()+1,1,2,3).setValues([["","600001","薑黃"],["","600002","水梨"]]);
 const put=(k,n)=>{const d=b64({date:"2026-12-21",note:n,rows:[]});ok(g.post({action:"work",op:"put",k,ts:"5",id:"a",i:"0",n:"1",d,token:g.tok}))};put("work","600001 可以看");put("work2","機密清單");
 ok(g.post({action:"rack",op:"put",token:g.tok,d:b64({"c:311:A1":[5,[["600001","2805","12"]]],"c:311:A2":[5,[["600002","2806",""]]],"c:001:A1":[5,[["600001","",""]]],"m:work:600001":[5,"u"],"m:work2:555002":[5,"u"],"p:work2:311:A2":[5,1],
  "p:work2:001:A0":[5,{600001:["1224"],555001:["2805"]}],"p:work2:002:A0":[5,{555003:["2805m"]}],"c:311:A3":[5,null]})}));
 ok(g.post({action:"otc",op:"put",item:"600001",t:5,d:"data:image/jpeg;base64,AAAA",token:g.tok}));return g}
test("只能看: reads its tabs, gets nothing of the others",()=>{const g=filled(),v=viewer(g,4,"look1234",40);A.ok(v.ok);A.equal(v.view,true);A.equal(v.admin,false);
 const t={token:v.token};A.match(W(g.post({action:"mvm",...t})),/281301/);A.doesNotMatch(W(g.post({action:"mvm",...t})),/機密|5550/);
 const l=g.post({action:"layout",...t});A.ok(l.ok&&l.rack);A.deepEqual(Object.keys(l).sort(),["boards","names","ok","rack","updatedAt"]);A.deepEqual(Object.keys(l.boards),["lay"]);A.equal(l.names[600001],"薑黃");A.equal(l.names[600002],undefined);A.doesNotMatch(W(l),/機密清單/);
 const w=g.post({action:"work",op:"get",...t});A.deepEqual(Object.keys(w.lists),["work"]);A.match(w.lists.work.data,/可以看/);
 const r=g.post({action:"rack",op:"get",since:0,...t});A.ok(r.ok&&r.rev);A.deepEqual(Object.keys(r.kv).sort(),["p:work2:001:A0"]);A.deepEqual(r.years,{600001:"28",600002:"28"});A.deepEqual(r.kv["p:work2:001:A0"][1],{600001:["1224"]});
 A.equal(g.post({action:"rack",op:"get",since:r.rev,...t}).kv,undefined);for(const x of [{},{items:"600001"}])A.equal(g.post({action:"otc",op:"get",...x,...t}).view,1);
 // the same as ever for one who may change everything
 A.match(W(g.post({action:"layout",token:g.tok})),/機密甲/);A.match(W(g.post({action:"work",op:"get",token:g.tok})),/work2/);A.match(W(g.post({action:"rack",op:"get",token:g.tok})),/m:work2:555002/)});
test("只能看: every change is refused, and so is every other action",()=>{const g=filled(),v=viewer(g,9,"look1234",40);g.post({action:"layout",token:g.tok});const was=snapOf(g),READ=[W({action:"mvm"}),W({action:"layout"}),W({action:"work",op:"get"}),W({action:"rack",op:"get"})];let n=0;
 const more=[{action:"otc",op:"put",item:"600002",t:9,d:"data:image/jpeg;base64,AAAA"},{action:"otc"},{action:"otc",op:"x"},{action:"rack"},{action:"rack",op:"PUT"},{action:"work"},{action:"work",op:"x"},{action:"rack",op:"put",d:b64({"c:311:A9":[9,[["600001","",""]]]})},{action:"layout",op:"get"},{action:"layout2",b:"lay"},{action:"xyz"},{action:"toString"},{action:["layout"],op:["add"]},{action:"layout",op:["add"],slot:"A1",item:"1"}];
 for(const a of ALL.concat(more)){if(READ.includes(W(a)))continue;for(const x of [{},{who:1},{who:1,admin:1,view:0},{pw:PW},{pw:"look1234"}]){n++;const r=g.post({...a,...x,token:v.token});A.equal(r.ok,false,W(a));A.equal(r.view,1,W(a));A.doesNotMatch(W(r),/機密|5550|281301/)}}
 A.ok(n>150);A.equal(snapOf(g),was);A.equal(g.held(),false);
A.equal(g.post({action:"layout2",b:"boss",op:"add",slot:"A1",item:"600001",token:v.token}).ok,false);
 // 現場效期 and 數量 are the one thing they may change, and nothing beside them in the same request
 const put=o=>g.post({action:"rack",op:"put",d:b64(o),token:v.token}),k="p:work:001:A0",good=[9,{600001:["2801","2903m"]}];
 for(const o of [{},[],{"p:work:311:A2":[9,1]},{[k]:good,"c:311:A1":[9,null]},{[k]:good,"m:work:600001":[9,null]},{[k]:[9,1]},{[k]:[9,["600001"]]},{[k]:[9,{600001:["=1+1"]}]},{[k]:[9,{600001:[]}]},{[k]:[9,{x:["2801"]}]},{"p:work2:001:A0":[9,{600001:["2801"]}]}])A.equal(put(o).view,1,W(o));A.equal(snapOf(g),was);
 A.ok(put({[k]:good,"p:work2:001:A0":[9,{600001:["1231","2801=6"]}]}).ok);const kv=g.post({action:"rack",op:"get",token:g.tok}).kv;A.deepEqual(kv[k],good);A.deepEqual(kv["c:311:A1"][1],[["600001","2805","12"]]);
 for(const op of ["list","invite","remove"])A.match(L(g,op,{at:4,name:"x",token:v.token}).error,/只有管理者/)});
test("只能看: six places, each with its own password, which stays 只能看 when it is opened again or changed",()=>{const g=locked();
 for(let i=4;i<10;i++){const v=viewer(g,i,"look000"+i,40+i);A.ok(v.ok&&v.view)}A.equal(L(g,"invite",{at:10,name:"x",token:g.tok}).error,"資料錯誤");A.equal(L(g,"list",{token:g.tok}).slots.length,10);
 let v=L(g,"open",{pw:"look0004",dev:dev(44)});A.equal(v.view,true);const c=L(g,"change",{old:"look0004",pw:"look4444",dev:dev(44),token:v.token});A.ok(c.ok&&c.view);A.equal(g.post({action:"layout2",b:"lay",token:c.token}).view,1);
 for(let i=1;i<4;i++){const f=viewer(g,i,"full000"+i,60+i);A.ok(f.ok);A.equal(f.view,false);A.ok(g.post({action:"layout",token:f.token}).layout)}A.equal(L(g,"open",{pw:PW,dev:dev(2)}).view,false);
 A.ok(L(g,"remove",{at:4,token:g.tok}).ok);A.equal(g.post({action:"rack",op:"get",token:c.token}).locked,true);A.ok(L(g,"close",{token:L(g,"open",{pw:"look0005",dev:dev(45)}).token}))});
test("只能看: passwords made before there was such a thing keep everything",()=>{const g=locked(),o=JSON.parse(g.SP._m.lock);o.slots=o.slots.slice(0,4);g.SP._m.lock=JSON.stringify(o);
 A.ok(g.post({action:"layout",token:g.tok}).layout);const r=L(g,"open",{pw:PW,dev:dev(2)});A.ok(r.ok&&r.admin);A.equal(r.view,false);A.ok(viewer(g,4,"look1234",40).view)});

// ---- 速記 and another number for an item
test("速記: a column of the item tab, for the admin alone; it stays with its item when rows go",()=>{const g=filled(),it=(p,t)=>g.post({action:"items",token:t||g.tok,...p}),tab=()=>g.ss.getSheetByName("item").getDataRange().getDisplayValues();
 A.deepEqual(it({op:"get"}),{ok:true,short:{}});A.deepEqual(it({op:"short",item:"555001",v:" =丑|"}).short,{555001:"丑"});A.equal(tab()[0][5],"速記");
 A.deepEqual(it({op:"short",item:"600009",v:"新"}).short,{555001:"丑",600009:"新"});A.ok(g.post({action:"endcap",item:"600009",name:"新貨",token:g.tok}).ok);A.equal(tab().filter(r=>r[1]==="600009").length,1,"one row, whichever came first");
 // nobody else gets it, by no answer
 g.post({action:"rack",op:"put",token:g.tok,d:b64({"n:0550701":[9,"555001=密語"],"n:0311102":[9,"1228"]})});
 const c=L(g,"join",{code:L(g,"invite",{at:1,name:"乙",token:g.tok}).code,pw:"yiyi1234",dev:dev(31)}),v=viewer(g,4,"look1234",40);
 A.equal(g.post({action:"rack",op:"get",token:g.tok}).kv["n:0550701"][1],"555001=密語");
 for(const t of [c.token,v.token]){for(const p of [{op:"get"},{op:"short",item:"555001",v:"x"},{op:"uses",item:"555001",to:"555009"},{op:"renum",item:"555001",to:"555009"}])A.equal(it(p,t).ok,false);
  for(const a of ALL.filter(a=>/^(mvm|layout|work|rack)$/.test(a.action)&&(!a.op||a.op==="get")))A.doesNotMatch(W(g.post({...a,token:t})),/丑|"新"|密語/,W(a));}
 A.equal(g.post({action:"rack",op:"get",token:c.token}).kv["n:0311102"][1],"1228");
 // two rows of one item, the older one with the 速記 goes
 A.ok(g.post({action:"layout",op:"add",slot:"A1",item:"555001",name:"機密甲",token:g.tok}).ok);A.ok(g.post({action:"layout",op:"delete",slot:"E9",item:"555001",token:g.tok}).ok);A.equal(it({op:"get"}).short[555001],"丑");A.equal(tab().filter(r=>r[1]==="555001").length,1);
 A.equal(it({op:"short",item:"555001",v:""}).short[555001],undefined);A.equal(g.held(),false)});
test("another number for an item: everywhere but in MVM, never onto one that is taken, and back again exactly",()=>{const g=filled(),ok=r=>{A.ok(r.ok,W(r));return r},it=p=>g.post({action:"items",token:g.tok,...p}),t=g.now()-1000;
 ok(g.post({action:"layout",op:"add",slot:"E9",item:"600001",name:"薑黃",token:g.tok}));ok(g.post({action:"layout",op:"pos",slot:"E9",pos:"排位 2/4 555001|600001|||",token:g.tok}));ok(g.post({action:"layout",token:g.tok}));ok(g.post({action:"layout2",b:"boss",op:"add",slot:"G1",item:"600001",name:"薑黃",token:g.tok}));
 ok(g.post({action:"rack",op:"put",token:g.tok,d:b64({"c:311:B1":[t,[["600002","2805","600001"],["600001","2806","6"]]],"n:600001":[t,"薑黃"],"p:work:311:B1":[t,["00000","600001","00000"]],"p:work:001:A0":[t,{600001:["2801m"],600002:["2802"]}],"n:0311201":[t,"1228"]})}));
 const plain=()=>{const kv=g.post({action:"rack",op:"get",token:g.tok}).kv;for(const k in kv)if(kv[k][1]===null)delete kv[k];else kv[k]=kv[k][1];const lay=g.post({action:"layout",token:g.tok}),w=g.post({action:"work",op:"get",token:g.tok}).lists;
   return W([Object.entries(kv).sort((a,b)=>a[0]<b[0]?-1:1),lay.layout,lay.boards,lay.names,w.work.data,w.work2.data,Object.keys(g.post({action:"otc",op:"get",token:g.tok}).v)])},was=plain(),mvm=W(g.post({action:"mvm",token:g.tok}).sheets);
 const u=it({op:"uses",item:"600001",to:"600008"});A.deepEqual([u.taken,Math.floor(u.rack),u.slots.sort().join(),u.work,u.otc,u.mvm],[false,3,"E9,G1",1,1,false]);A.equal(it({op:"uses",item:"600001",to:"271301"}).taken,false,"a number that only MVM has is free");
 for(const to of ["600002","555002","555003"]){A.equal(it({op:"uses",item:"600001",to}).taken,true);A.equal(it({op:"renum",item:"600001",to}).taken,true)}for(const to of ["","12","012345","600001","6000011234","6x0001"])A.equal(it({op:"renum",item:"600001",to}).ok,false);
 A.equal(plain(),was,"a refusal changes nothing");
 const row=g.ss.getSheetByName("item").getDataRange().getDisplayValues().map(r=>r[2]);ok(it({op:"renum",item:"600001",to:"600008"}));const now=plain();
 A.deepEqual(JSON.parse(now),JSON.parse(was.replace(/600001/g,"600008").replace('["600002","2805","600008"]','["600002","2805","600001"]')));A.deepEqual(g.ss.getSheetByName("item").getDataRange().getDisplayValues().map(r=>r[2]),row,"no row moves");
 A.equal(W(g.post({action:"mvm",token:g.tok}).sheets),mvm);ok(it({op:"renum",item:"600008",to:"600001"}));A.deepEqual(JSON.parse(plain()),JSON.parse(was),"and back");A.equal(g.held(),false)});

test("預計排面 and Layout stand on their own: a change on one, 端架 or not, leaves the other",()=>{const g=filled(),t={token:g.tok},ok=r=>{A.ok(r.ok,W(r));return r},of=(L,s)=>L.filter(x=>x[0]===s&&x[1]).map(x=>x[1]).join();
 let r=ok(g.post({action:"layout",...t}));A.deepEqual(r.boards.lay.map(x=>x.slice(0,3)),r.layout.map(x=>x.slice(0,3)),"Layout starts as a copy");
 r=ok(g.post({action:"layout",op:"add",slot:"G4",item:"600001",...t}));A.equal(of(r.layout,"G4"),"600001");A.equal(of(r.boards.lay,"G4"),"");
 r=ok(g.post({action:"layout2",b:"lay",op:"add",slot:"G4",item:"600002",...t}));A.equal(of(r.boards.lay,"G4"),"600002");A.equal(of(r.layout,"G4"),"600001");
 r=ok(g.post({action:"layout2",b:"lay",op:"swap",slot:"D1",to:"A3",...t}));A.equal(of(r.layout,"D1"),"555002");A.equal(of(r.boards.lay,"A3"),"555002");
 r=ok(g.post({action:"layout",...t}));A.equal(of(r.layout,"G4")+"/"+of(r.boards.lay,"G4"),"600001/600002");A.equal(of(r.layout,"A3"),"");A.equal(g.held(),false)});
