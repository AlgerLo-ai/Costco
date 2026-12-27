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
 {action:"endcap",item:"5",name:"x"},{action:"endcap",item:"555003",op:"delete"},{action:"add",start:"2026-12-21",end:"2027-01-03",item:"270501",type:"MVM"},{action:"paid",fy:"27",label:"P5W1W2",text:"x"},{action:"note",op:"add",start:"2026-12-21",end:"2027-01-03",l1:"x"},{action:"promo",op:"cell",fy:"27",locs:"[]",v:"{}",old:"[]"},{action:"promo",op:"delete",fy:"27",locs:"[]"},{action:"nothing"},{action:"__proto__"},{action:"constructor"}];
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
 for(const at of [0,4,-1,1.5,"x","length"])A.equal(L(g,"remove",{at,token:g.tok}).ok,false);A.equal(L(g,"list",{token:g.tok}).slots.length,4)});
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
