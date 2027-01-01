#!/usr/bin/env node
// Makes docs/icons/ from web/icon.svg (the app icon) and web/open.html (開頭畫面, one picture for each size of iPhone).
// Only after one of the two was changed: node scripts/icons.js   (needs Playwright, like the tests)
const fs=require("fs"),path=require("path"),{chromium}=require("playwright"),root=path.join(__dirname,".."),out=path.join(root,"docs","icons");
const PHONES=["320x568@2","375x667@2","375x812@3","390x844@3","393x852@3","402x874@3","414x736@3","414x896@2","420x912@3","428x926@3","430x932@3","440x956@3"];
(async()=>{fs.mkdirSync(out,{recursive:true});const b=await chromium.launch();
 const shot=async(html,w,h,s,name)=>{const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:s});await p.setContent(`<style>body{margin:0}body>svg{display:block;width:100vw}</style>${html}`);await p.screenshot({path:path.join(out,name)});await p.close()};
 const icon=fs.readFileSync(path.join(root,"web","icon.svg"),"utf8"),open=fs.readFileSync(path.join(root,"web","open.html"),"utf8");
 for(const n of [180,192,512])await shot(icon,n,n,1,n+".png");
 for(const q of PHONES){const [,w,h,s]=/(\d+)x(\d+)@(\d)/.exec(q);await shot(open,+w,+h,+s,`${w}x${h}.png`)}
 await b.close()})();
