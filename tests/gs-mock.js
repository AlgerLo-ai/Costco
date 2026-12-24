// The real apps-script/Code.gs running in Node on a pretend spreadsheet, for tests. Nothing here talks to Google.
const fs=require("fs"),path=require("path"),vm=require("vm"),crypto=require("crypto");
function make(tabs){
 const env={shift:0,fixed:null,alerts:[],answer:"OK",calls:0};
 const now=()=>env.fixed!=null?env.fixed:Date.now()+env.shift;
 class D extends Date{constructor(...a){a.length?super(...a):super(now())}static now(){return now()}}
 const blank=()=>({v:"",c:"#000000",b:"#ffffff",n:""});
 let ids=100;
 const a1=s=>{const m=/^([A-Z]+)(\d*)(?::([A-Z]+)(\d*))?$/.exec(s),col=x=>[...x].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0);
  const c=col(m[1]),r=+m[2]||1,c2=m[3]?col(m[3]):c,r2=m[3]?+m[4]||1000:r;return [r,c,r2-r+1,c2-c+1]};
 function sheet(name,rows,colors){
  let cells=(rows||[]).map((row,r)=>row.map((v,c)=>({...blank(),v:String(v==null?"":v),c:(colors||{})[r+","+c]||"#000000"})));
  const at=(r,c)=>{while(cells.length<r)cells.push([]);const w=cells[r-1];while(w.length<c)w.push(blank());return w[c-1]};
  const used=()=>{let R=0,C=0;cells.forEach((w,r)=>w.forEach((x,c)=>{if(x.v!==""){R=Math.max(R,r+1);C=Math.max(C,c+1)}}));return [Math.max(R,1),Math.max(C,1)]};
  const range=(r,c,nr=1,nc=1)=>{
   const grid=f=>Array.from({length:nr},(_,i)=>Array.from({length:nc},(_,j)=>f(at(r+i,c+j)))),each=f=>{for(let i=0;i<nr;i++)for(let j=0;j<nc;j++)f(at(r+i,c+j),i,j)};
   const o={getDisplayValues:()=>grid(x=>x.v),getValues:()=>grid(x=>x.v),getDisplayValue:()=>at(r,c).v,getValue:()=>at(r,c).v,getFontColors:()=>grid(x=>x.c),getBackgrounds:()=>grid(x=>x.b),getNotes:()=>grid(x=>x.n),
    getRow:()=>r,getColumn:()=>c,getNumRows:()=>nr,getNumColumns:()=>nc,getSheet:()=>me,getMergedRanges:()=>[],
    setValue(v){each(x=>{x.v=String(v==null?"":v)});return o},setValues(v){if(v.length!==nr||v[0].length!==nc)throw Error("size");each((x,i,j)=>{x.v=String(v[i][j]==null?"":v[i][j])});return o},
    setFontColor(v){each(x=>{x.c=v});return o},setBackground(v){each(x=>{x.b=v});return o},setNote(v){each(x=>{x.n=v});return o},clearNote(){return o.setNote("")},clearContent(){return o.setValue("")},
    setRichTextValue(v){return o.setValue(v.t)},
    copyTo(t){each((x,i,j)=>{t._cell(i,j).c=x.c})},_cell:(i,j)=>at(r+i,c+j),
    insertCells(){const [R]=used();for(let j=0;j<nc;j++){for(let k=R;k>=r;k--){at(k+nr,c+j);cells[k+nr-1][c+j-1]=at(k,c+j)}for(let k=r;k<r+nr;k++){at(k,c+j);cells[k-1][c+j-1]=blank()}}},
    deleteCells(){const [R]=used();for(let j=0;j<nc;j++)for(let k=r;k<=R;k++){at(k,c+j);cells[k-1][c+j-1]=at(k+nr,c+j)}}};
   return new Proxy(o,{get:(t,k)=>k in t?t[k]:typeof k==="string"&&/^(set|merge|break|clear)/.test(k)?()=>o:undefined})};
  const id=ids++;
  const me={getName:()=>name,setName(n){name=n;return me},getSheetId:()=>id,getIndex:()=>S.indexOf(me)+1,getDataRange(){const [R,C]=used();return range(1,1,R,C)},
   getRange:(r,c,nr,nc)=>typeof r==="string"?range(...a1(r)):range(r,c,nr,nc),getLastRow:()=>{const [R]=used();return R},getMaxColumns:()=>30,getMaxRows:()=>1000,
   appendRow(row){const [R]=used();row.forEach((v,i)=>{at(R+1,i+1).v=String(v==null?"":v)});return me},deleteRow(r){cells.splice(r-1,1);return me},
   copyTo(){const s=sheet(name+" copy",[]);s._set(cells.map(w=>w.map(x=>({...x}))));S.push(s);return s},_set(c){cells=c},_cells:()=>cells};
  return new Proxy(me,{get:(t,k)=>k in t?t[k]:typeof k==="string"&&/^(set|insert|hide|show)/.test(k)?()=>me:undefined})}
 const S=[];for(const n in tabs)S.push(sheet(n,tabs[n].values,tabs[n].colors));
 const props=()=>{const m={};return {getProperty:k=>k in m?m[k]:null,setProperty(k,v){v=String(v);if(Buffer.byteLength(v)>9216)throw Error("too big: "+k);m[k]=v;return this},setProperties(o,all){if(all)for(const k in m)delete m[k];Object.assign(m,o)},deleteProperty(k){delete m[k]},getProperties:()=>({...m}),getKeys:()=>Object.keys(m),_m:m}};
 const SP=props(),DP=props(),C=new Map();
 const cache={get:k=>{const x=C.get(k);return x&&x[1]>now()?x[0]:null},put:(k,v,s)=>{if(Buffer.byteLength(v)>1e5)throw Error("cache");C.set(k,[v,now()+(s||600)*1000])},remove:k=>C.delete(k)};
 cache.getAll=ks=>Object.fromEntries(ks.map(k=>[k,cache.get(k)]).filter(x=>x[1]!==null));cache.removeAll=ks=>ks.forEach(cache.remove);cache.putAll=(o,s)=>{for(const k in o)cache.put(k,o[k],s)};
 let held=false;const lock={waitLock(){if(held)throw Error("lock held");held=true},tryLock(){if(held)return false;held=true;return true},releaseLock(){held=false},hasLock:()=>held};
 const by=b=>Array.from(b,x=>x>127?x-256:x),un=b=>Buffer.from(typeof b==="string"?b:Uint8Array.from(b,x=>x&255));
 const ss={getSheets:()=>S.slice(),getSheetByName:n=>S.find(x=>x.getName()===n)||null,insertSheet(n){const s=sheet(n,[]);S.push(s);return s},setActiveSheet(){},moveActiveSheet(){},deleteSheet(s){S.splice(S.indexOf(s),1)}};
 const rich=()=>{let t="";const o={setText(x){t=x;return o},setTextStyle:()=>o,build:()=>({t})};return o},sty=()=>{const o={setForegroundColor:()=>o,build:()=>({})};return o};
 const ui={ButtonSet:{OK_CANCEL:1},Button:{OK:"OK"},alert(...a){env.alerts.push(a.join(" "));return env.answer},createMenu(){const o={addItem:(t,f)=>{env.menu=(env.menu||[]).concat(f);return o},addToUi(){}};return o}};
 const box={Date:D,console,
  SpreadsheetApp:{getActiveSpreadsheet:()=>ss,flush(){},getUi:()=>ui,newRichTextValue:rich,newTextStyle:sty,CopyPasteType:{},Dimension:{ROWS:"R"},BorderStyle:{}},
  PropertiesService:{getScriptProperties:()=>SP,getDocumentProperties:()=>DP},CacheService:{getScriptCache:()=>cache},LockService:{getScriptLock:()=>lock},
  ContentService:{MimeType:{JAVASCRIPT:"text/javascript",JSON:"application/json"},createTextOutput:t=>({t,m:"text/plain",setMimeType(m){this.m=m;return this}})},
  Utilities:{DigestAlgorithm:{SHA_256:"sha256"},Charset:{UTF_8:"utf8"},getUuid:()=>crypto.randomUUID(),computeDigest:(a,s)=>by(crypto.createHash("sha256").update(un(s)).digest()),
   computeHmacSha256Signature:(d,k)=>by(crypto.createHmac("sha256",un(k)).update(un(d)).digest()),base64Encode:b=>un(b).toString("base64"),base64Decode:s=>by(Buffer.from(s,"base64")),
   newBlob:s=>({getBytes:()=>by(un(s)),getDataAsString:()=>un(s).toString("utf8")}),
   formatDate:(d,tz,f)=>{const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:tz,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(+d)).map(x=>[x.type,x.value]));if(f!=="yyyy-MM-dd")throw Error(f);return `${p.year}-${p.month}-${p.day}`}}};
 vm.createContext(box);vm.runInContext(fs.readFileSync(path.join(__dirname,"..","apps-script","Code.gs"),"utf8"),box);
 const post=p=>{env.calls++;return JSON.parse(box.doPost({postData:{contents:JSON.stringify(p)}}).t)},get=p=>{env.calls++;return box.doGet({parameter:p||{}}).t};
 return {env,gs:box,post,get,getJson:p=>JSON.parse(get(p)),SP,DP,cache:C,ss,held:()=>held,now}
}
// A made-up year or two of MVM: `special` per P, with numbers that show which P they belong to (FY PP 0n)
function sampleMvm(fy,opt){
 const start=opt.fyStart,md=d=>`${d.getMonth()+1}/${d.getDate()}`,day=(p,n)=>new Date(start.getFullYear(),start.getMonth(),start.getDate()+(p-1)*28+n);
 const rows=[[]],colors={};const put=(r,c,cells,color)=>{while(rows.length<=r)rows.push([]);cells.forEach((v,i)=>{while(rows[r].length<=c+i)rows[r].push("");rows[r][c+i]=v});if(color)colors[r+","+c]=color};
 for(let p=1;p<=13;p++){const c=[1,8,15,22][Math.floor((p-1)/4)],i=(p-1)%4;let r=1+i*9;const P=String(p).padStart(2,"0"),it=n=>`${fy}${P}0${n}`;
  put(r,c,[`P${p}W1W2`,`付費 付${fy}${P}A`]);put(r+1,c,[`P${p}W3W4`,`付費 付${fy}${P}B`]);
  put(r+2,c,[`${md(day(p,0))}-${md(day(p,13))}`,`Fence 備${fy}${P}`],"#38761d");
  put(r+3,c,[`${md(day(p,0))}-${md(day(p,27))}`,it(1),`品${fy}${P}A -100`,"限2","900","800"],"#0070c0");
  put(r+4,c,[`${md(day(p,14))}-${md(day(p,27))}`,it(2),`品${fy}${P}B 專案價`,"","700","500"],"#7030a0");
  put(r+5,c,["平日限定",it(3),`品${fy}${P}C -50`,"","450","400"],"#0070c0")}
 return {values:rows,colors}
}
module.exports={make,sampleMvm};
