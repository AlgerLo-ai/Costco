// Finding an item by its 品名, the same in 貨架 and MVM (scripts/build_data.py puts it in both). Products are told apart by
// item, never by name: every item whose name fits is listed. The names come from the「item」tab, so only while unlocked.
var ITEMS=(function(){
 function norm(s){return String(s==null?"":s).normalize("NFKC").toLowerCase().replace(/\s+/g,"")}
 // sheets → {item: [its 品名 in the MVM tabs]}, without the discount behind it: another name the item can be found by
 function mvmNames(sheets){var out={};
  for(var s in sheets||{}){if(!/^FY\d+ MVM$/.test(s))continue;
   (sheets[s].values||[]).forEach(function(row){[1,8,15,22].forEach(function(c){
    var i=String(row[c+1]==null?"":row[c+1]).trim(),n=String(row[c+2]==null?"":row[c+2]).split(/-\s*\d+|-?\s*專案價/)[0].trim();
    if(/^\d{5,7}$/.test(i)&&n&&(out[i]=out[i]||[]).indexOf(n)<0)out[i].push(n)})})}
  return out}
 // list = [[item, 品名, [other names]], …] → what fits q, as [item, 品名, the other name when only that one fits]. All words
 // of q have to be in one name; three digits or more may also be part of the item.
 function find(q,list){
  var W=String(q).normalize("NFKC").split(/\s+/).map(norm).filter(Boolean),out=[];if(!W.length)return out;
  var fits=function(n,i){n=norm(n);return W.every(function(w){return n.indexOf(w)>=0||/^\d{3,}$/.test(w)&&i.indexOf(w)>=0})};
  list.forEach(function(x){if(fits(x[1],x[0])){out.push([x[0],x[1],""]);return}
   var a=(x[2]||[]).filter(function(n){return fits(n,x[0])})[0];if(a)out.push([x[0],x[1],a])});
  return out}
 // Bopomofo still being typed: no name has it, so what is listed stays until the character is there
 function half(q){return /[\u3105-\u312f\u02ca\u02c7\u02cb\u02d9]/.test(q)}
 return {find:find,mvmNames:mvmNames,half:half}
})();
