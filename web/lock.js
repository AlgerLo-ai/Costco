// 密碼鎖, the same part in every page (scripts/build_data.py puts it in; the screen for it is in web/shell.html).
// The Apps Script decides: without a token it answers only the public part of MVM. This part keeps the token for a day,
// sends it with each request (in the body, never in the address) and tells the page when it is locked or unlocked.
//   lock-v1   {token, until, name, admin, view} while unlocked, {on: 0} while 密碼鎖 is off in the Apps Script
//             view = 只能看: this password may only look at MVM, 工作清單 and Layout, and type 現場效期 and 數量 in Layout (Code.gs, viewOnly_)
//   lock-dev  this device's own number, so its wrong tries are counted apart from everybody else's
var LOCK=(function(){
 var URL_="__LIVE_URL__",KEY="lock-v1",GRACE=120000,DAY=86400000,subs=[],timer=0,was,as,gone=false;
 // Copies of locked content. What may hold something not sent yet stays: rack-…, worklist… (seen only after unlocking).
 var COPIES=["mvm-live-v1","layout-live-v1","layout-boards-v1","layout-names-v1","rack-names","rack-promos","rack-view","worklist-view","rack-short"];
 function get(){try{return JSON.parse(localStorage.getItem(KEY)||"null")||{}}catch(e){return {}}}
 function put(o){try{localStorage.setItem(KEY,JSON.stringify(o))}catch(e){}check()}
 // The page locks two minutes before the server does, so what was changed at the last moment still gets there.
 function left(){var s=get(),n=s.token?s.until-Date.now():0;return n>0&&n<=DAY+60000?n:0}   // more than a day: the clock was put back
 function token(){return left()?get().token:""}
 function open(){return get().on===0||left()>GRACE}
 function view(){return !!(left()&&get().view)}
 // The photos of the OTC cabinets (web/rack.html keeps them in a database): all that the spreadsheet has too
 function photos(){try{var q=indexedDB.open("otc",1);q.onupgradeneeded=function(){q.result.createObjectStore("s")};
  q.onsuccess=function(){var db=q.result,t=db.transaction("s","readwrite"),c=t.objectStore("s").openCursor();t.oncomplete=t.onabort=function(){db.close()};
   c.onsuccess=function(){var x=c.result;if(!x)return;if(x.value.sent)x.delete();x.continue()}}}catch(e){}}
 function check(){
  var o=open();clearTimeout(timer);if(left()>GRACE)timer=setTimeout(check,left()-GRACE+50);
  if(!o)COPIES.forEach(function(k){try{localStorage.removeItem(k)}catch(e){}});
  if(o&&as!==undefined&&view()!==as){if(!gone){gone=true;document.documentElement.style.visibility="hidden";location.reload()}return}   // see guard
  var st=o?view()?"view":"all":"";if(st!==was){was=st;if(!o)photos();subs.slice().forEach(function(f){f(o)})}}
 function shut(used){var s=get();if(!used||!s.token||s.token===used)put({})}
 function dev(){var d="";try{d=localStorage.getItem("lock-dev")||"";if(!/^[0-9a-f]{32}$/.test(d)){d=Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(16)),function(b){return ("0"+b.toString(16)).slice(-2)}).join("");localStorage.setItem("lock-dev",d)}}catch(e){}return d}
 function post(p,ms){return new Promise(function(res){
  var c=window.AbortController?new AbortController():null,t=setTimeout(function(){if(c)c.abort();res(null)},ms||15000);
  fetch(URL_,{method:"POST",body:JSON.stringify(p),credentials:"omit",redirect:"follow",signal:c?c.signal:undefined})
   .then(function(r){return r.json()}).then(function(r){clearTimeout(t);res(r||null)},function(){clearTimeout(t);res(null)})})}
 function opened(){return new Promise(function(res){var f=function(o){if(o){subs.splice(subs.indexOf(f),1);res()}};subs.push(f)})}
 // One request. Resolves with the answer, null = no answer. Locked: reading gives null; a change waits until this device
 // is unlocked again and is sent then, so nothing typed is lost. 只能看 is no such unlocking: it goes on waiting, but for 現場效期 and 數量, all that web/rack.html sends then.
 function api(p,ms){
  var a=p.action,read=!a||a==="mvm"||a==="layout"&&!p.op||p.op==="get",t=token(),q={},k;
  if(gone)return new Promise(function(){});
  if(a&&a!=="lock"&&!t&&get().on!==0){check();return read?Promise.resolve(null):opened().then(function(){return api(p,ms)})}
  if(a&&a!=="lock"&&!read&&view()&&!(a==="rack"&&p.op==="put"))return opened().then(function(){return api(p,ms)});
  for(k in p)q[k]=p[k];if(t&&a)q.token=t;
  return post(q,ms).then(function(r){
   if(!r||!r.locked)return r;
   shut(t);if(a!=="lock"&&open())return api(p,ms);   // a newer token is there already (password changed meanwhile)
   return read||a==="lock"?null:opened().then(function(){return api(p,ms)})})}
 // f(open) at every change, from now on
 function watch(f){subs.push(f)}
 // For a page that is locked as a whole: nothing of it shows while locked, and it only opens inside 藥局專用. It is made for one
 // kind of password (view()): when this device is unlocked with the other kind it loads anew, and does nothing until then.
 function guard(){if(window.parent===window){location.replace("./");return}
  as=view();
  var f=function(o){document.documentElement.style.visibility=o?"":"hidden"};f(open());watch(f)}
 // Starts a token the server gave (r = its answer)
 function start(r){put({token:r.token,until:Date.now()+r.left,name:r.name,admin:r.admin?1:0,view:r.view?1:0})}
 window.addEventListener("storage",function(e){if(e.key===KEY||e.key===null)check()});
 window.addEventListener("message",function(e){if(e.data&&e.data.cmd==="lock")check()});   // web/shell.html tells its frames too
 document.addEventListener("visibilitychange",check);window.addEventListener("pageshow",check);
 check();
 return {open:open,view:view,token:token,info:get,put:put,shut:shut,dev:dev,api:api,watch:watch,guard:guard,start:start}
})();
