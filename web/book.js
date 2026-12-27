// Excel in 匯出, the same part in MVM, the floor plan and 貨架 (scripts/build_data.py puts it in). It is there only while
// unlocked, and it is always the whole workbook: web/shell.html asks each page for its sheets (page), writes the file
// (web/xlsx.js) and hands it to the page whose 匯出 was tapped. That goes on behind the dialog, so PDF and JPG never wait.
//   parent → page  {cmd:"export"}  {cmd:"sheets", n}  {cmd:"book", blob, name} or {cmd:"book"} = could not be read
//   page → parent  {from:"book", n, sheets or null}   {from:"book", wait: true} = Excel was tapped, the file is not there yet
var BOOK=(function(){
 var got=null,wait=null,done=null,mine=null,busy=0;
 function clear(){got=wait=null}
 function put(b){got=b;if(done)done(b);done=null}
 // f = {ready: is everything read from the spreadsheet?, sheets: the page's sheets, start: called first}
 function page(f){mine=f}
 function give(n){if(!mine||busy===n)return;busy=n;var end=Date.now()+40000;
  function say(s){if(busy===n)parent.postMessage({from:"book",n:n,sheets:LOCK.open()?s:null},"*")}
  if(mine.start)mine.start();
  (function look(){if(!LOCK.open()||Date.now()>end||busy!==n)return say(null);if(!mine.ready())return setTimeout(look,150);
   Promise.resolve().then(mine.sheets).then(say,function(e){say(null);throw e})})()}
 if(window.parent!==window){
  window.addEventListener("message",function(e){var d=e.data;if(e.source!==parent||!d)return;
   if(d.cmd==="export"){if(!done){clear();if(LOCK.open())wait=new Promise(function(r){done=r})}}
   else if(d.cmd==="sheets")give(d.n);
   else if(d.cmd==="book"&&LOCK.open())put(d)});
  LOCK.watch(function(open){if(open)return;put({});clear();Array.prototype.forEach.call(document.querySelectorAll("dialog button,#mn button"),function(b){if(b.textContent==="Excel")b.remove()})})}
 // The file, once it is there. The share sheet of the iPhone needs a fresh tap: after waiting it is asked for once more.
 function take(ask,again){
  if(!wait)return Promise.resolve(null);
  var late=!got;if(late)parent.postMessage({from:"book",wait:true},"*");
  return wait.then(function(b){
   if(!LOCK.open())return null;
   if(!b.blob)return ask("匯出失敗：連不上，請稍後再試").then(function(){return null});
   return late&&again?ask("匯出格式",b.name,null,{choices:[["Excel","xlsx"]]}).then(function(k){return k&&LOCK.open()?b:null}):b})}
 return {page:page,take:take,choice:function(){return wait&&LOCK.open()?[["Excel","xlsx"]]:[]}}
})();
