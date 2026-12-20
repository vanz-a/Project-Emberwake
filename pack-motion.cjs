'use strict';
// Rebuild only after editing animation pivots or the source frames. Requires
// @napi-rs/canvas and sharp. No runtime packages are used by the game.
const fs=require('fs'),assert=require('node:assert/strict');
const {createCanvas:makeSurface,loadImage}=require('@napi-rs/canvas'),sharp=require('sharp');
const game=fs.readFileSync('game.js','utf8');
const {frames}=JSON.parse(game.match(/const \{frames,icons\}=(.*?);/)[1]);
const tau=2*Math.PI,texture=[],clan=i=>texture[i];
// Build time only. Trim isolated flecks caught on the wrong side of an articulation.
function packBounds(pix,tex,body,f,j){
 const g=pix.getContext('2d'),w=pix.width,h=pix.height,img=g.getImageData(0,0,w,h),d=img.data;
 const seen=new Uint8Array(w*h),todo=new Int32Array(w*h),clusters=[];
 for(let i=0;i<w*h;i++){
  if(seen[i]||d[4*i+3]<12)continue;
  let head=0,tail=1;todo[0]=i;seen[i]=1;
  while(head<tail){
   const pos=todo[head++],x=pos%w,y=Math.floor(pos/w);
   for(let v=Math.max(0,y-1);v<=Math.min(h-1,y+1);v++)for(let u=Math.max(0,x-1);u<=Math.min(w-1,x+1);u++){
    const p=v*w+u;
    if(seen[p]||d[p*4+3]<12)continue;
    todo[tail++]=p;seen[p]=1;
   }
  }
  clusters.push(todo.slice(0,tail));
 }
 clusters.sort((a,b)=>b.length-a.length);
 for(let k=1;k<clusters.length;k++){
  const a=clusters[k];
  if(a.length>Math.min(f===5?85:body?365:182,clusters[0].length*(f===5?.1:.19)))continue;
  for(const n of a)d[n*4+3]=0;
 }
 let l=w,t=h,r=0,b=0;
 for(let i=0;i<w*h;i++)if(d[i*4+3]>15){
  const x=i%w,y=Math.floor(i/w);l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
 }
 if(l>r)return pix;
 l=Math.max(0,l-1);t=Math.max(0,t-1);r=Math.min(w,r+2);b=Math.min(h,b+2);
 tex.x+=l/2;tex.y+=t/2;tex.w=(r-l)/2;tex.h=(b-t)/2;
 const next=makeSurface(r-l,b-t);next.getContext('2d').putImageData(img,-l,-t);return next;
}

// V0.6.3. Animation coordinates are local percentages of each original frame.
// Each rig defines a torso underlap, pairs of hip/knee/ankle pivots and silhouette
// cuts ordered front to back. A second arm pivot carries the forearm AND weapon.
 const part=(kind,p,mask)=>({kind,p,mask});
 const actor=(under,legs,...arms)=>({under,legs,arms});
 function pair(p,q,[left,cx,cy,right,bottom=cx]){
  return [part('leg',p,[0,left,p[0],p[1]-5,cx,cy,bottom,100,0,100]),
          part('leg',q,[cx,cy,q[0],q[1]-5,100,right,100,100,bottom,100])];
 }
 const rigs=[
 // Sunleaf. Tails, baskets and the gorillas' upper silhouettes stay on the trunk.
 [
 actor([55,59,18,13],pair([47,71,37,83,23,93],[62,70,74,79,76,94],[86,55,78,72,53]),
  part('carry',[52,48,48,59],[40,54,51,45,61,46,61,54,71,56,74,71,54,68,41,62])),
 actor([43,44,19,19],pair([33,62,22,78,16,92],[51,63,57,76,55,92],[66,42,72,69]),
  part('club',[27,32,17,55],[0,26,18,20,31,19,41,35,26,53,33,72,50,71,56,62,69,62,89,43,100,38,100,89,72,91,66,78,60,81,40,80,20,85,7,88,10,74,5,59])),
 actor([39,54,11,15],pair([36,69,25,79,15,94],[50,69,66,77,78,94],[77,42,75,71]),
  part('sling',[47,45,64,46],[42,42,61,38,73,33,64,0,100,0,100,58,64,59,59,51,49,52]),
  part('pull',[27,48,15,54],[8,51,21,47,30,41,33,50,26,56,20,59,9,57])),
 actor([50,47,22,24],pair([35,67,17,80,10,92],[55,67,67,79,68,92],[72,45,76,62]),
  part('fist',[31,39,18,54],[0,41,16,28,34,23,45,37,36,48,45,67,37,80,21,81,4,65,0,56]),
  part('log',[73,35],[58,0,100,0,100,58,69,54,71,47,76,31,73,18,59,14])),
 actor([53,43,11,13],pair([48,58,34,73,25,92],[56,58,66,69,46,84],[68,52,64,56,36]),
  part('reverse',[46,32,32,35],[15,46,29,25,50,23,50,35,38,38,30,50,38,58,28,80,16,89,9,76,14,61]),
  part('slash',[57,41,64,53],[54,42,65,43,76,50,80,33,100,32,100,78,74,74,68,63,57,55])),
 actor([39,43,17,17],pair([34,66,24,77,10,94],[50,65,56,78,53,92],[72,42,76,67]),
  part('pike',[22,31,12,50],[0,31,12,23,28,23,32,37,22,51,19,58,47,46,59,41,100,18,100,47,63,51,60,60,34,63,26,76,18,77,0,91])),
 actor([50,66,11,13],[],part('dangle',[45,78,35,84],[20,78,45,74,53,81,36,100,18,100]),
  part('sail',[49,50],[0,0,100,0,100,62,70,75,65,68,67,52,56,44,48,52,46,65,0,59])),
 actor([65,77,24,12],[],part('balloon',[61,55],[0,0,100,0,100,48,83,56,77,50,65,53,63,62,26,63,0,48]),
  part('basket',[63,65],[41,73,100,66,100,100,50,100])),
 actor([47,49,21,20],pair([32,67,14,77,9,92],[54,68,58,81,57,92],[66,42,76,62]),
  part('maul',[24,37,17,58],[0,34,13,28,31,29,36,43,39,52,49,61,60,58,68,42,81,36,100,42,100,100,63,100,55,76,41,76,32,82,19,78,4,65]))
 ],
 // Tribal: spear, axe, shield, dual blades, archer, war elephant.
 [
 actor([55,43,17,15],pair([47,64,34,76,14,77],[61,63,73,74,81,94],[69,53,70,63]),
  part('carry',[61,34,46,42],[37,41,50,29,64,28,71,34,71,41,81,40,78,52,60,52,43,47])),
 actor([45,44,14,17],pair([41,64,27,77,14,94],[57,64,68,78,59,93],[69,48,77,70]),
  part('axe',[37,31,24,40],[0,15,23,16,24,30,33,21,45,22,45,35,36,43,24,51,23,66,8,70,0,57]),
  part('shield',[63,39],[57,0,100,0,100,100,75,100,62,71,57,56,65,41,57,28])),
 actor([45,44,11,14],pair([34,67,20,79,10,94],[54,65,65,78,76,94],[68,46,79,65]),
  part('bow',[53,40,68,41],[48,36,69,34,57,0,100,0,100,74,71,78,69,46,52,44]),
  part('draw',[34,39,11,39],[0,36,38,33,45,38,35,43,5,44])),
 actor([40,48,19,21],pair([33,65,18,77,10,92],[54,66,63,79,69,93],[69,42,82,66]),
  part('maul',[26,30,17,46],[0,25,21,15,36,20,39,37,31,47,36,57,48,50,58,42,73,0,100,0,100,62,70,59,59,60,43,70,25,73,5,56])),
 actor([48,47,12,14],pair([44,63,25,77,9,94],[55,60,65,68,40,80],[75,43,68,54,27]),
  part('reverse',[46,35,33,33],[0,51,24,28,50,27,49,36,30,40,12,62,0,77]),
  part('slash',[58,40,73,50],[54,42,67,39,100,52,100,89,88,96,75,65,65,57])),
 actor([40,44,14,19],pair([32,68,17,79,8,93],[51,68,57,78,56,92],[73,44,84,68]),
  part('pike',[26,34,13,47],[0,37,22,22,35,26,35,39,26,48,50,40,60,37,100,18,100,47,67,44,61,54,45,53,35,57,14,65,0,72])),
 actor([58,65,12,10],[],part('dangle',[51,70,31,79],[0,63,44,66,58,73,29,100,0,100]),
  part('wing',[67,33],[0,0,37,0,76,28,66,40,8,50,0,47])),
 actor([61,81,20,10],[],part('balloon',[56,49],[0,0,100,0,100,64,0,66]),
  part('basket',[59,75],[19,72,90,67,100,96,43,100,0,100])),
 actor([45,54,23,23],[
  part('leg',[23,65,17,80,13,93],[0,66,25,57,32,77,22,100,0,100]),
  part('leg',[59,64,72,79,78,91],[56,61,72,62,91,89,84,100,61,100]),
  part('leg',[34,67,34,79,33,92],[25,67,39,60,44,100,25,100]),
  part('leg',[49,64,49,78,50,92],[39,65,55,57,64,100,40,100])],
  part('tusk',[70,43,69,64],[58,48,69,30,100,33,100,86,78,82,62,79,61,67]))
 ],
 // Stone: distinct golem proportions and crystal wings.
 [
 actor([57,56,16,17],pair([43,67,24,81,11,93],[64,67,75,79,66,92],[68,52,78,70]),
  part('off',[81,52,84,65],[72,56,84,49,100,59,100,83,81,84,72,72]),
  part('carry',[42,45,29,56],[14,60,37,38,51,40,49,54,61,67,55,85,43,84,28,75])),
 actor([50,46,17,16],pair([39,64,26,77,19,92],[54,65,66,78,68,92],[64,51,75,70]),
  part('slash',[25,33,18,49],[0,43,15,32,32,31,31,43,22,61,60,74,61,91,35,82,19,77,9,77,1,73]),
  part('shield',[70,39],[60,0,100,0,100,100,81,100,67,74,63,41,57,31])),
 actor([49,50,13,14],pair([40,64,23,77,6,94],[49,64,58,76,49,92],[75,41,68,71,34]),
  part('whip',[41,39,39,25],[23,30,43,9,62,0,100,0,100,32,79,31,65,18,50,30,44,47,35,42]),
  part('off',[61,49,66,66],[60,47,75,52,84,80,65,84,59,65])),
 actor([48,50,21,20],pair([31,68,19,80,12,89],[44,69,38,80,35,94],[76,28,81,73,20]),
  part('fist',[24,37,12,48],[0,28,26,25,41,45,40,61,30,71,4,74,0,61]),
  part('off',[72,46,76,61],[68,49,83,49,100,49,100,91,64,91,61,69])),
 actor([48,42,12,16],pair([42,60,28,79,11,93],[52,59,65,68,47,93],[73,47,65,61,34]),
  part('reverse',[40,27,21,36],[0,33,21,19,42,20,42,28,26,37,20,74,0,80]),
  part('slash',[60,40,69,48],[60,44,75,40,100,44,100,90,80,91,70,60,62,55])),
 actor([46,48,18,16],pair([38,70,24,81,14,94],[57,64,66,76,59,91],[72,49,77,62]),
  part('pike',[23,37,12,48],[0,34,25,29,30,37,18,56,46,51,58,43,100,40,100,58,75,56,55,61,33,63,0,73])),
 actor([62,59,19,14],[],part('wing',[63,55],[0,0,39,0,55,37,65,43,67,62,40,66,0,50]),
  part('tail',[45,74],[0,69,36,62,48,67,40,85,0,100])),
 actor([58,66,18,18],[],part('wing',[54,40],[0,0,68,0,59,34,48,42,36,41,0,51]),
  part('claw',[46,49,35,57],[0,59,22,52,46,37,58,54,30,75,0,96])),
 actor([51,48,21,19],pair([27,68,17,82,15,89],[50,67,46,80,47,93],[77,29,75,72,27]),
  part('fist',[24,36,13,54],[0,21,18,22,32,36,35,49,42,61,40,75,33,87,4,88,0,76]),
  part('off',[75,43,83,61],[71,46,81,43,100,61,100,95,72,94,68,70]))
 ],
 // Pirate. The mobile cannon uses axle pivots instead of legs.
 [
 actor([46,43,18,16],pair([42,57,23,73,6,88],[54,56,55,74,59,92],[63,45,68,60,40]),
  part('crate',[40,33,49,49],[24,24,44,15,55,25,62,13,100,13,100,64,65,66,45,55,32,45])),
 actor([49,43,14,17],[
    part('leg',[39,62,23,75,8,93],[0,67,28,61,38,57,45,60,32,80,22,100,0,100]),
    part('leg',[56,61,72,70,75,94],[48,64,55,55,78,57,97,100,60,100]) ],
  part('slash',[38,34,31,45],[23,46,30,31,42,30,47,40,47,46,72,38,100,8,100,45,61,50,54,55,43,61,33,60]),
  part('guard',[61,37,64,47],[57,38,67,35,81,57,72,60,62,55])),
 actor([37,44,12,16],pair([30,66,21,77,8,94],[56,71,65,78,79,93],[82,45,87,85,43]),
  part('gun',[49,28,62,25],[42,24,60,15,100,5,100,23,77,22,72,30,49,35,41,32]),
  part('off',[28,32,20,41],[7,40,27,25,30,35,21,50,10,51])),
 actor([43,54,26,22],[],
  part('wheel',[19,83],[4,71,17,65,28,70,37,82,31,100,5,100,0,88]),
  part('wheel',[60,83],[44,74,57,66,71,71,78,85,70,100,46,100]),
  part('cannon',[38,34],[0,28,36,13,100,0,100,35,50,41,35,35,14,46,0,46])),
 actor([52,39,12,14],pair([42,55,24,75,14,89],[53,57,67,67,54,93],[63,43,68,62]),
  part('reverse',[46,21,28,27],[0,27,26,17,56,12,53,24,33,31,16,45,6,67,10,78,0,83]),
  part('slash',[66,33,74,45],[59,32,69,31,78,45,93,0,100,0,100,60,78,62,68,51])),
 actor([41,42,15,17],pair([32,62,20,77,10,90],[48,61,61,74,68,93],[73,39,72,57]),
  part('pike',[26,27,18,39],[6,29,24,15,37,23,24,43,43,39,60,30,100,12,100,30,77,34,65,42,50,44,27,55,0,68])),
 actor([56,69,21,10],[],part('sail',[52,67],[0,0,58,0,69,63,51,72,32,74,0,86]),
  part('tail',[34,74],[0,65,30,67,41,77,19,100,0,100])),
 actor([51,75,21,13],[],part('balloon',[56,38],[0,0,100,0,100,39,53,43,12,53,0,43]),
  part('cannon',[62,67],[60,61,100,49,100,66,74,71,61,73])),
 actor([49,60,20,14],[
  part('leg',[26,68,16,74,13,85],[0,57,23,53,32,74,23,96,0,100]),
  part('leg',[75,68,83,76,91,86],[68,66,81,63,100,79,100,99,70,88]),
  part('leg',[30,62,37,74,51,90],[15,65,27,51,43,58,50,67,69,100,39,100])],
  part('jaw',[70,58],[53,49,66,33,76,30,81,46,74,58,84,66,100,56,100,69,81,73,65,68]))
 ],
 // Renaissance. The wheeled tortoise's legs and cannon have separate timelines.
 [
 actor([54,48,19,20],pair([44,69,27,80,24,94],[61,68,74,81,83,93],[79,50,81,70]),
  part('carry',[43,33,36,47],[25,39,37,28,49,30,50,42,63,39,65,51,52,57,32,55])),
 actor([51,46,14,13],pair([41,65,29,75,17,94],[58,66,68,76,74,91],[76,47,78,69]),
  part('slash',[32,32,22,43],[0,51,17,29,33,29,36,39,26,48,98,91,95,99,72,91,29,64,11,60]),
  part('shield',[72,40],[64,34,86,16,100,30,100,88,89,86,71,63])),
 actor([39,48,15,15],pair([33,67,25,78,15,94],[49,66,60,74,60,92],[77,41,82,68]),
  part('musket',[20,37,21,45],[7,34,25,28,34,34,43,29,100,20,100,38,73,38,64,50,44,48,42,40,26,44,15,49])),
 actor([45,59,30,16],[
  part('leg',[61,73,57,83,52,95],[41,77,62,65,70,73,64,100,39,100]),
  part('leg',[81,73,85,80,86,91],[75,74,86,70,100,84,100,100,75,100])],
  part('wheel',[26,86],[16,75,29,70,40,81,34,100,17,100]),
  part('wheel',[9,84],[0,69,16,71,19,92,16,100,0,100]),
  part('cannon',[58,37],[47,26,100,15,100,41,80,41,61,49,51,40])),
 actor([45,43,10,12],pair([42,57,28,74,13,94],[51,56,63,67,72,93],[73,46,65,60]),
  part('rapier',[46,32,61,40],[41,32,48,26,56,36,100,22,100,32,74,40,63,46,49,40]),
  part('cape',[42,39],[0,28,32,38,43,34,39,52,13,72,0,68])),
 actor([49,45,17,20],pair([34,70,23,80,12,94],[53,69,67,75,71,93],[76,47,81,65]),
  part('pike',[23,32,15,44],[0,40,18,30,28,30,24,48,52,39,68,30,89,0,100,0,100,54,76,50,72,42,56,45,20,62,0,77])),
 actor([68,63,12,9],[],part('wing',[68,62],[0,0,61,0,68,56,65,65,46,60,0,41]),
  part('wingFar',[72,57],[69,49,83,17,100,17,100,51,79,54,70,60]),
  part('tail',[50,75],[0,65,44,63,55,76,36,100,0,100])),
 actor([58,73,22,9],[],part('rotor',[12,48],[0,26,22,26,24,57,0,68]),
  part('balloon',[56,34],[0,0,100,0,100,36,16,61,0,52]),
  part('basket',[55,65],[20,75,100,51,100,100,23,100])),
 actor([50,48,20,17],[
    part('leg',[43,66,31,79,22,92],[0,75,39,63,49,66,35,100,0,100]),
    part('leg',[55,66,64,77,63,92],[48,69,55,63,72,70,92,100,48,100])],
  part('fist',[23,34,13,47],[0,18,21,24,33,40,34,53,39,66,25,77,3,76,0,66]),
  part('off',[78,42,84,53],[71,43,84,36,100,54,100,87,74,78,72,58]))
 ],
 // Thornveil: opposed pairs of legs, hinged stingers, mandibles, flight membranes.
 [
 actor([42,48,21,10],[
  part('bug',[24,54,14,80,3,92],[0,65,22,46,30,61,8,100,0,100]),
  part('bug',[57,54,66,77,70,87],[50,52,65,49,74,88,70,94,58,75]),
  part('bug',[36,53,29,74,22,91],[20,69,36,47,43,64,23,100,12,100]),
  part('bug',[67,56,74,75,86,91],[63,53,73,52,92,99,77,97]),
  part('bug',[49,55,45,74,42,95],[36,70,48,46,56,63,48,100,33,100])],
  part('mandible',[75,44],[69,46,82,30,86,41,92,66,71,58])),
 actor([38,50,24,13],[
  part('bug',[15,56,6,78,2,92],[0,55,13,49,21,63,0,100]),
  part('bug',[65,60,78,65,90,91],[57,57,80,51,100,95,86,100]),
  part('bug',[30,59,22,76,17,94],[13,78,31,53,36,70,20,100,10,100]),
  part('bug',[48,58,53,74,59,94],[40,59,52,51,64,100,46,100])],
  part('horn',[66,43],[58,19,67,0,100,0,100,53,73,51,60,34])),
 actor([49,61,19,10],[
  part('bug',[23,64,9,69,2,83],[0,56,29,59,24,69,0,90]),
  part('bug',[29,68,18,76,10,95],[11,72,32,60,35,73,11,100,3,100]),
  part('bug',[40,69,37,78,35,95],[27,69,43,66,47,92,28,100])],
  part('claw',[50,69,59,77],[41,69,51,64,74,76,87,100,49,100]),
  part('sting',[23,55,21,23],[0,0,74,0,67,42,47,48,32,44,32,53,19,59,0,48])),
 actor([33,53,23,10],[
  part('bug',[13,62,7,72,3,86],[0,58,16,54,20,68,0,100]),
  part('bug',[26,60,22,75,20,85],[17,62,29,51,34,68,23,91,13,90]),
  part('bug',[45,61,54,70,61,94],[31,54,51,49,70,84,66,100,47,100]),
  part('bug',[69,63,84,67,95,87],[64,66,83,60,100,76,100,96,78,85])],
  part('horn',[68,42],[69,28,84,22,90,0,100,0,100,57,78,52,70,48])),
 actor([45,41,10,10],[
  part('bug',[32,55,13,64,3,87],[0,51,34,46,38,56,0,94]),
  part('bug',[42,61,60,58,57,84],[37,64,62,49,70,68,58,94]),
  part('bug',[36,56,29,74,26,94],[24,62,38,47,42,55,23,100,0,100]),
  part('bug',[52,64,68,59,87,93],[50,67,69,51,93,96,81,100,67,68])],
  part('claw',[58,51,86,39],[54,51,59,51,83,29,100,28,100,95,83,93,84,41,59,58]),
  part('reverse',[48,30,25,41],[17,41,40,25,54,23,51,35,32,39,54,48,45,54])),
 actor([44,43,10,13],pair([35,52,27,67,6,93],[48,51,62,61,61,90],[70,39,63,55]),
  part('pike',[51,31,61,42],[49,33,56,30,100,52,100,67,55,48]),
  part('cape',[45,25],[0,8,36,7,48,23,30,43,0,65])),
 actor([71,64,12,6],[],part('wing',[69,57],[0,0,38,0,74,51,70,61,36,70,0,61]),
  part('tail',[65,68],[0,76,63,65,71,73,16,100,0,100])),
 actor([70,51,11,7],[],part('wing',[65,47],[0,0,65,0,69,47,43,47,0,44]),
  part('wingDown',[66,49],[0,46,66,44,71,58,29,100,0,100]))
 ]
 ];
 const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
 const norm=(x,y)=>Math.hypot(x,y);
 function cut(g,mask){
  g.beginPath();g.moveTo(mask[0],mask[1]);for(let k=2;k<mask.length;k+=2)g.lineTo(mask[k],mask[k+1]);
  g.closePath();g.clip();
 }
 function oval(g,x,y,w,h){
  g.beginPath();g.ellipse(x,y,w,h,0,0,tau);g.clip();
 }
 function prep(f,j){
  const spec=rigs[f][j],source=clan(f),rect=frames[f][j];
  const whole=makeSurface(200,200),temp=makeSurface(200,200);
  const core=whole.getContext('2d'),local=temp.getContext('2d');
  core.scale(2,2);local.scale(2,2);
  core.drawImage(source,...rect,0,0,100,100);
  const draws=[];
  // Shade the costume beneath overlapping joints. The original texture stays
  // on top, so only areas newly exposed in motion need the underpainting.
  const ink=['#482014','#542012','#34303b','#311c18','#553426','#340e3c'][f];
  const light=['#a06637','#bb6b39','#827873','#77472e','#bf965b','#843568'][f];
  const bulk=[[4.5,7.4,4.6,8.2,3.6,5.5,3,3,8.3],[4,4.8,3.6,6,3,5,3,3,6.4],[6,6.8,4,8,4,6,4,4,8],[5,5,3.3,5,4,4.5,3,3,6],[4.6,5.7,4,6,3,5,3,3,6.8],[1,1.9,1.2,2.2,1.2,2,2,2]][f][j];
  function link(d,x,y,kx,ky,r){
   d.save();d.globalCompositeOperation='destination-over';
   const length=Math.max(1,norm(kx-x,ky-y)),dx=(ky-y)/length*r,dy=(x-kx)/length*r;
   const grad=d.createLinearGradient(x-dx,y-dy,x+dx,y+dy);
   grad.addColorStop(0,ink);grad.addColorStop(.35,light);grad.addColorStop(.7,ink);grad.addColorStop(1,'#201624');
   d.lineWidth=2*r;d.lineCap='round';d.strokeStyle=grad;
   d.beginPath();d.moveTo(x,y);d.lineTo(kx,ky);d.stroke();d.restore();
  }
  function tile(g,shape,bounds){
   const [l,t,r,b]=bounds;
   const x=clamp(Math.floor(l)-1,0,99),y=clamp(Math.floor(t)-1,0,99);
   const w=clamp(Math.ceil(r)+1,x+1,100)-x,h=clamp(Math.ceil(b)+1,y+1,100)-y;
   const tex={x,y,w,h},pix=makeSurface(w*2,h*2),out=pix.getContext('2d');
   out.scale(2,2);out.translate(-x,-y);
   if(shape)shape(out);
   out.drawImage(g,0,0,100,100);
   const packed=packBounds(pix,tex,g===whole,f,j);
   draws.push({tex,pix:packed});return tex;
  }
  function capsule(g,x,y,xx,yy,a,b){
   // Round joins follow the bone rather than taking a horizontal strip of
   // neighboring armor, cloak or weapon along for the ride.
   const t=Math.atan2(yy-y,xx-x),r=Math.PI*.5;
   g.beginPath();g.arc(x,y,a,t+r,t+3*r);g.arc(xx,yy,b,t-r,t+r);g.closePath();g.clip();
  }
  function split(part){
   const {p,mask,kind}=part,leg=kind==='leg'||kind==='bug';
   const [x,y,kx,ky,ax,ay]=p;
   const px=mask.filter((_,i)=>!(i%2)),py=mask.filter((_,i)=>i%2);
   const l=Math.min(...px),t=Math.min(...py),r=Math.max(...px),b=Math.max(...py);
   const select=g=>{if(kind==='wheel')oval(g,x,y,(r-l)*.427,(b-t)*.47);else cut(g,mask)};
   local.clearRect(0,0,100,100);local.save();select(local);
   local.drawImage(whole,0,0,100,100);local.restore();
   core.save();select(core);core.clearRect(0,0,100,100);core.restore();
   // Retain a rounded socket where the part emerges from the torso.
   const socket=kind==='bug'?2.4:leg?6:kind==='wheel'?5:6.4;
   core.save();oval(core,x,y,socket,socket);core.drawImage(temp,0,0,100,100);core.restore();
   if(leg){
    link(local,x,y,kx,ky,bulk);
    link(local,kx,ky,ax,ay,bulk*.75);
    link(core,x,y,spec.under[0]+(x-spec.under[0])*.52,spec.under[1]+spec.under[3]*.56,bulk*1.04);
   }else if(p.length===4&&kind!=='draw'&&kind!=='pull'&&kind!=='sting'){
    link(local,x,y,kx,ky,bulk*.84);
   }
   const out={kind,p};
   if(p.length===2)out.top=tile(temp,null,[l,t,r,b]);
   else if(leg){
    const overlap=kind==='bug'?2.8:3.4;
    const extra=Math.ceil(bulk*1.1),x1=Math.min(l,x-extra,kx-extra,ax-extra),x2=Math.max(r,x+extra,kx+extra,ax+extra);
    const soft=kind==='bug'||spec.legs.length>2;
    const upper=soft?null:g=>capsule(g,x,y,kx,ky,bulk*1.57,bulk*1.53);
    const shin=soft?null:g=>capsule(g,kx,ky,ax,ay,bulk*1.48,bulk*1.14);
    const foot=soft?null:g=>capsule(g,ax,ay,ax+bulk*1.34,ay+1,bulk*1.24,bulk*1.12);
    out.top=tile(temp,upper,[x1,Math.min(t,y-extra),x2,ky+overlap]);
    out.mid=tile(temp,shin,[x1,ky-overlap,x2,ay+2.2]);
    out.end=tile(temp,foot,[x1,ay-2.5,x2,b]);
   }else{
    // Radial joint: a long blade can run back above the elbow without being severed.
    const radius=norm(kx-x,ky-y);
    out.top=tile(temp,g=>oval(g,x,y,radius+3,radius+3),[x-radius-3,y-radius-3,x+radius+3,y+radius+3]);
    out.mid=tile(temp,g=>{g.beginPath();g.rect(-1,-1,102,102);g.arc(x,y,Math.max(1,radius-3),0,tau);g.clip('evenodd')},[l,t,r,b]);
   }
   return out;
  }
  const arms=spec.arms.map(split).reverse(),legs=spec.legs.map(split);
  // The small patch under the rotating shoulder is hidden in the rest pose.
  // Sample a darkened patch of the same costume instead of leaving a hole.
  const [cx,cy,rx,ry]=spec.under;
  // Shielded troops and the club carrier expose their upper legs on the backswing.
  if((f===0&&(j===1||j===3||j===8))||(f===2&&j===1)||(f===4&&j===1)){
   core.save();oval(core,cx,cy+ry*.76,rx*.89,ry*.75);
   core.globalCompositeOperation='destination-over';
   core.fillStyle='#15122570';core.fillRect(0,0,100,100);
   core.drawImage(source,...rect,-cx*.12,cy*.24,112,112);core.restore();
  }
  core.save();oval(core,cx,cy,rx,ry);core.globalCompositeOperation='destination-over';
  core.fillStyle='#130f2061';core.fillRect(0,0,100,100);
  core.drawImage(source,...rect,-cx*.32,-cy*.32,132,132);core.restore();
  if(spec.legs.length===2&&j!==3){
   const a=spec.legs[0].p,b=spec.legs[1].p;
   link(core,a[0],a[1]-2,b[0],b[1]-2,bulk*1.25);
  }
  const torso=tile(whole,null,[0,0,100,100]);
  return {arms,legs,torso,cx,cy,draws};
 }

async function exportRigs(){
 const library=[];
 for(let f=0;f<rigs.length;f++){
  texture[f]=await loadImage('art/clan'+f+'.webp');
  const jobs=[],actors=rigs[f].map((_,j)=>{
   const {draws,...meta}=prep(f,j);
   jobs.push(...draws);return meta;
  });
  let x=0,y=0,h=0;
  jobs.sort((a,b)=>b.pix.height-a.pix.height);
  const width=1024;
  for(const {tex,pix} of jobs){
   if(x+pix.width+6>width){x=0;y=h}
   tex.u=x+3;tex.v=y+3;x+=pix.width+6;h=Math.max(h,y+pix.height+6);
  }
  const sheet=makeSurface(width,h),g=sheet.getContext('2d');
  for(const {tex,pix} of jobs){g.drawImage(pix,tex.u,tex.v);pix.width=pix.height=1;}
  assert(h<=4096);
  const out=await sharp(sheet.toBuffer('image/png')).webp({quality:88,alphaQuality:99,effort:5}).toFile('art/motion'+f+'.webp');
  library.push(actors);
  console.log('Set',f,actors.length,'actors',jobs.length,'parts',width,'×',h,Math.round(out.size/1024)+' KB');
 }
 const json=JSON.stringify(library);
 assert(!json.includes('null'));
 const start='/* JOINTS */',end='/* END JOINTS */';
 assert(game.includes(start)&&game.includes(end));
 fs.writeFileSync('game.js',game.slice(0,game.indexOf(start)+start.length)+json+game.slice(game.indexOf(end)));
}
exportRigs().catch(e=>{console.error(e);process.exitCode=1});
