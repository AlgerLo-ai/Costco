#!/usr/bin/env node
// Prints the racks of web/layout.html as LAYOUT_RACKS for apps-script/Code.gs:
// {A: {name, slots: [[id, x, y]]}, ...}. The Fence (C) has no fixed bays: Code.gs takes them from「排面」.
//   node scripts/layout_racks.js
const fs = require('fs'), path = require('path');
const s = fs.readFileSync(path.join(__dirname, '..', 'web', 'layout.html'), 'utf8');
const a = s.indexOf('const RACKS=[];'), b = s.indexOf('const SLOT={};');
const RACKS = (new Function(s.slice(a, b) + ';return RACKS'))();
const out = {};
for (const r of RACKS) out[r.id] = { name: r.name, slots: r.slots.map(t => [t[0], t[1], t[2]]) };
console.log(JSON.stringify(out));
