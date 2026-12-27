// The .xlsx file of 匯出 (scripts/build_data.py puts it in web/shell.html). The pages say what is on their sheets (see
// web/book.js), here they become one workbook, without any library. A sheet:
//   name, cols: [widths], rows: [{h: height, c: [[column from 0, style, value]]}], merges: ["A1:B2"],
//   freeze: rows that stay on top (printed on every page too), grid: false = no gridlines, zoom, filter: "A1:F9",
//   page: {land, one: all on one page (otherwise as wide as one), m: [left, right, top, bottom] in cm, mid: centred}
// value: a number, a text, or [{t, c, b, u, sz, f}, …] = pieces of text in their own letters.
// style: {c: colour, b: bold, sz, f: font, fill, line: "RRGGBB thin|medium|dashed [bottom]", h, v, wrap, rot}; colours are RRGGBB.
var XLSX=(function(){
 function X(t){return String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,"")}
 function col(i){var s="";for(i++;i>0;i=(i-1-(i-1)%26)/26)s=String.fromCharCode(65+(i-1)%26)+s;return s}
 var HEAD='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',NS="http://schemas.openxmlformats.org/",MAIN=NS+"spreadsheetml/2006/main",REL=NS+"officeDocument/2006/relationships",CT="application/vnd.openxmlformats-officedocument.spreadsheetml.",FONT="微軟正黑體";
 function font(o,name){return (o.b?"<b/>":"")+(o.u?"<u/>":"")+'<sz val="'+(o.sz||11)+'"/><color rgb="FF'+(o.c||"222222")+'"/><'+name+' val="'+(o.f||FONT)+'"/>'}
 function write(sheets){
  // styles are the workbook's, not a sheet's: each one is written once
  function table(first){var L=first.slice(),at={};return {L:L,of:function(x){return x in at?at[x]:at[x]=L.push(x)-1}}}
  var fonts=table(["<font>"+font({},"name")+"</font>"]),fills=table(['<fill><patternFill patternType="none"/></fill>','<fill><patternFill patternType="gray125"/></fill>']),
   lines=table(["<border><left/><right/><top/><bottom/><diagonal/></border>"]),texts=table([]),xfs=table(['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>']),seen={};
  function style(s){var k=JSON.stringify(s);if(k in seen)return seen[k];
   var l=(s.line||"").split(" "),side=function(n){return l[0]&&(!l[2]||l[2]===n)?"<"+n+' style="'+l[1]+'"><color rgb="FF'+l[0]+'"/></'+n+">":"<"+n+"/>"};
   return seen[k]=xfs.of('<xf numFmtId="0" fontId="'+fonts.of("<font>"+font(s,"name")+"</font>")+'" fillId="'+(s.fill?fills.of('<fill><patternFill patternType="solid"><fgColor rgb="FF'+s.fill+'"/><bgColor indexed="64"/></patternFill></fill>'):0)+
    '" borderId="'+(l[0]?lines.of("<border>"+["left","right","top","bottom"].map(side).join("")+"<diagonal/></border>"):0)+'" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="'+(s.h||"left")+'" vertical="'+(s.v||"center")+'"'+(s.wrap?' wrapText="1"':"")+(s.rot?' textRotation="'+s.rot+'"':"")+"/></xf>")}
  // Pieces that look the same become one, and a line break ends a piece
  function pieces(L){var out=[],k=function(p){return [p.c,p.b,p.u,p.sz,p.f].join()};
   L.forEach(function(p){var l=out[out.length-1],t=p.t;if(l){var n=/^\n*/.exec(t)[0];l.t+=n;t=t.slice(n.length)}
    if(!t)return;if(l&&k(l)===k(p))l.t+=t;else out.push(Object.assign({},p,{t:t}))});return out}
  function cell(r,x){var v=x[2],a='<c r="'+col(x[0])+r+'" s="'+style(x[1]||{})+'"';
   if(v===undefined||v===null||v==="")return a+"/>";
   if(typeof v==="number")return a+"><v>"+v+"</v></c>";
   return a+' t="s"><v>'+texts.of("<si>"+(Array.isArray(v)?pieces(v).map(function(p){return "<r><rPr>"+font(p,"rFont")+'</rPr><t xml:space="preserve">'+X(p.t)+"</t></r>"}).join(""):'<t xml:space="preserve">'+X(v)+"</t>")+"</si>")+"</v></c>"}
  function sheet(s){var p=s.page||{},m=(p.m||[.5,.5,.5,.5]).map(function(cm){return Math.round(cm/2.54*1000)/1000}),z=s.zoom?' zoomScale="'+s.zoom+'" zoomScaleNormal="'+s.zoom+'"':"";
   return HEAD+'<worksheet xmlns="'+MAIN+'"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView'+(s.grid===false?' showGridLines="0"':"")+z+' workbookViewId="0">'+
    (s.freeze?'<pane ySplit="'+s.freeze+'" topLeftCell="A'+(s.freeze+1)+'" activePane="bottomLeft" state="frozen"/>':"")+'</sheetView></sheetViews><sheetFormatPr defaultRowHeight="'+(s.rowH||17)+'" customHeight="1"/><cols>'+
    s.cols.map(function(w,i){return '<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>'}).join("")+"</cols><sheetData>"+
    s.rows.map(function(r,i){return '<row r="'+(i+1)+'"'+(r.h?' ht="'+r.h+'" customHeight="1"':"")+">"+r.c.map(function(x){return cell(i+1,x)}).join("")+"</row>"}).join("")+"</sheetData>"+
    (s.filter?'<autoFilter ref="'+s.filter+'"/>':"")+(s.merges&&s.merges.length?'<mergeCells count="'+s.merges.length+'">'+s.merges.map(function(x){return '<mergeCell ref="'+x+'"/>'}).join("")+"</mergeCells>":"")+
    (p.mid?'<printOptions horizontalCentered="1" verticalCentered="1"/>':"")+'<pageMargins left="'+m[0]+'" right="'+m[1]+'" top="'+m[2]+'" bottom="'+m[3]+'" header="0" footer="0"/><pageSetup paperSize="9" orientation="'+(p.land?"landscape":"portrait")+'" fitToWidth="1" fitToHeight="'+(p.one?1:0)+'"/></worksheet>'}
  var files={},used={},names=sheets.map(function(s){   // Excel takes 31 letters, none of []:*?/\ and no name twice
   var n=s.name.replace(/[\[\]:*?\/\\]/g," ").slice(0,28)||"-",k=n,i=2;while(used[k.toLowerCase()])k=n+" "+i++;used[k.toLowerCase()]=1;return k});
  var q=function(i){return "'"+names[i].replace(/'/g,"''")+"'!"},abs=function(r){return r.replace(/([A-Z]+)(\d+)/g,"$$$1$$$2")},def="";
  sheets.forEach(function(s,i){files["xl/worksheets/sheet"+(i+1)+".xml"]=sheet(s);
   if(s.filter)def+='<definedName name="_xlnm._FilterDatabase" localSheetId="'+i+'" hidden="1">'+X(q(i)+abs(s.filter))+"</definedName>";
   if(s.freeze)def+='<definedName name="_xlnm.Print_Titles" localSheetId="'+i+'">'+X(q(i)+"$1:$"+s.freeze)+"</definedName>"});
  files["xl/styles.xml"]=HEAD+'<styleSheet xmlns="'+MAIN+'">'+[["fonts",fonts],["fills",fills],["borders",lines]].map(function(x){return "<"+x[0]+' count="'+x[1].L.length+'">'+x[1].L.join("")+"</"+x[0]+">"}).join("")+
   '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="'+xfs.L.length+'">'+xfs.L.join("")+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  // the texts stand in a part of their own, as Excel writes them, each once
  files["xl/sharedStrings.xml"]=HEAD+'<sst xmlns="'+MAIN+'" uniqueCount="'+texts.L.length+'">'+texts.L.join("")+"</sst>";
  files["xl/workbook.xml"]=HEAD+'<workbook xmlns="'+MAIN+'" xmlns:r="'+REL+'"><sheets>'+names.map(function(n,i){return '<sheet name="'+X(n)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>'}).join("")+"</sheets>"+(def?"<definedNames>"+def+"</definedNames>":"")+"</workbook>";
  files["xl/_rels/workbook.xml.rels"]=HEAD+'<Relationships xmlns="'+NS+'package/2006/relationships">'+names.map(function(n,i){return '<Relationship Id="rId'+(i+1)+'" Type="'+REL+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>'}).join("")+'<Relationship Id="rId'+(names.length+1)+'" Type="'+REL+'/styles" Target="styles.xml"/><Relationship Id="rId'+(names.length+2)+'" Type="'+REL+'/sharedStrings" Target="sharedStrings.xml"/></Relationships>';
  files["_rels/.rels"]=HEAD+'<Relationships xmlns="'+NS+'package/2006/relationships"><Relationship Id="rId1" Type="'+REL+'/officeDocument" Target="xl/workbook.xml"/></Relationships>';
  files["[Content_Types].xml"]=HEAD+'<Types xmlns="'+NS+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+CT+'sheet.main+xml"/>'+
   names.map(function(n,i){return '<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="'+CT+'worksheet+xml"/>'}).join("")+'<Override PartName="/xl/styles.xml" ContentType="'+CT+'styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="'+CT+'sharedStrings+xml"/></Types>';
  return zip(files).then(function(parts){return new Blob(parts,{type:CT+"sheet"})})}
 var T=null;
 function crc(b){if(!T)T=Array.from({length:256},function(_,n){for(var k=0;k<8;k++)n=n&1?0xEDB88320^(n>>>1):n>>>1;return n>>>0});
  var c=~0;for(var i=0;i<b.length;i++)c=T[(c^b[i])&255]^(c>>>8);return (~c)>>>0}
 // smaller where the browser can (a floor plan is some 1 MB of cells), otherwise stored as it is
 function pack(b){var raw={m:0,d:b};if(!window.CompressionStream)return Promise.resolve(raw);
  try{return new Response(new Blob([b]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer().then(function(a){return {m:8,d:new Uint8Array(a)}},function(){return raw})}catch(e){return Promise.resolve(raw)}}
 function zip(files){
  var enc=new TextEncoder(),names=Object.keys(files),data=names.map(function(n){return enc.encode(files[n])});
  function h(n,L){var a=new Uint8Array(n),d=new DataView(a.buffer);L.forEach(function(x){if(x[2]===2)d.setUint16(x[0],x[1],true);else d.setUint32(x[0],x[1],true)});return a}
  return Promise.all(data.map(pack)).then(function(P){
   var parts=[],cen=[],off=0;
   names.forEach(function(name,i){var nb=enc.encode(name),d=P[i].d,c=crc(data[i]),z=P[i].m,n=data[i].length;
    parts.push(h(30,[[0,0x04034b50],[4,20,2],[6,0x0800,2],[8,z,2],[12,33,2],[14,c],[18,d.length],[22,n],[26,nb.length,2]]),nb,d);
    cen.push(h(46,[[0,0x02014b50],[4,20,2],[6,20,2],[8,0x0800,2],[10,z,2],[14,33,2],[16,c],[20,d.length],[24,n],[28,nb.length,2],[42,off]]),nb);
    off+=30+nb.length+d.length});
   var cl=cen.reduce(function(a,b){return a+b.length},0);
   return parts.concat(cen,[h(22,[[0,0x06054b50],[8,names.length,2],[10,names.length,2],[12,cl],[16,off]])])})}
 return {write:write}
})();
