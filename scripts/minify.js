#!/usr/bin/env node
// Makes a built page smaller: node scripts/minify.js docs/x.html. The readable source stays in web/.
// Made for iOS 18 and later and a current Chrome on Android.
const fs=require("fs"),{transformSync}=require("esbuild"),file=process.argv[2];
const target=["safari18","chrome120"],small=(code,loader)=>transformSync(code,{loader,minify:true,target,charset:"utf8",legalComments:"none"}).code.trim();
fs.writeFileSync(file,fs.readFileSync(file,"utf8")
 .replace(/(<script>)([\s\S]*?)(<\/script>)|(<style>)([\s\S]*?)(<\/style>)/g,(all,a,js,b,c,css,d)=>a?a+small(js,"js")+b:c+small(css,"css")+d)
 .replace(/<!--(?!\[)[\s\S]*?-->\n?/g,""));
