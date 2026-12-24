#!/usr/bin/env node
// The MVM snapshot in this public repository (data/raw/FY* MVM.json) may only hold what the page shows without a password:
// up to the end of the next P. What is public is decided in one place, publicPart_ in apps-script/Code.gs, and used here.
//   node scripts/public.js check              fails when a file holds more than that today
//   node scripts/public.js write answer.json  writes the files from an answer of the Apps Script, with only the public part
process.env.TZ="Asia/Taipei";
const fs=require("fs"),path=require("path"),vm=require("vm"),root=path.join(__dirname,".."),raw=path.join(root,"data","raw");
const box={};vm.createContext(box);vm.runInContext(fs.readFileSync(path.join(root,"apps-script","Code.gs"),"utf8"),box);
const until=vm.runInContext("(function(){var d=new Date();return publicUntil_(new Date(d.getFullYear(),d.getMonth(),d.getDate()))})()",box);
const part=(name,values,colors)=>box.publicPart_({values,colors},+/^FY(\d+)/.exec(name)[1],until);
if(process.argv[2]==="write"){
 const sheets=JSON.parse(fs.readFileSync(process.argv[3],"utf8")).sheets;
 for(const name of Object.keys(sheets).filter(n=>/^FY\d+ MVM$/.test(n))){const p=part(name,sheets[name].values,sheets[name].colors||{});
  fs.writeFileSync(path.join(raw,name+".json"),JSON.stringify({values:p.values,dateColors:p.colors}))}
}
for(const f of fs.readdirSync(raw)){
 const m=/^(FY\d+ MVM)\.json$/.exec(f);if(!m){console.error(`data/raw/${f}: only the MVM snapshot belongs in this public repository`);process.exit(1)}
 const d=JSON.parse(fs.readFileSync(path.join(raw,f),"utf8")),p=part(m[1],d.values,d.dateColors||{}),flat=v=>JSON.stringify(v.map(r=>r.join("\t").trimEnd()).join("\n").trimEnd());
 if(flat(p.values)!==flat(d.values)){console.error(`data/raw/${f} holds specials that are not public yet. Use: node scripts/public.js write <answer>`);process.exit(1)}
}
