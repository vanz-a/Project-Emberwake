'use strict';
// Build the self-contained app shell. Keep CSS/JS sources editable without network dependencies during play.
const fs=require('node:fs'),assert=require('node:assert/strict');
let html=fs.readFileSync('index.template.html','utf8');
for(const [marker,name,tag,id] of [
 ['EMBERWAKE_STYLES','style.css','style','emberwake-styles'],
 ['EMBERWAKE_ENGINE','engine.js','script','emberwake-engine'],
 ['EMBERWAKE_GAME','game.js','script','emberwake-game']
]){
 const source=fs.readFileSync(name,'utf8');assert(!source.toLowerCase().includes('</'+tag),'Unexpected closing tag in '+name);
 const token='<!-- '+marker+' -->';assert.equal(html.split(token).length,2,'Missing or duplicate '+marker);
 html=html.replace(token,()=>'<'+tag+' id="'+id+'">\n'+source+'\n</'+tag+'>');
}
fs.writeFileSync('index.html',html);
console.log('Built self-contained index.html ('+Buffer.byteLength(html)+' bytes)');
