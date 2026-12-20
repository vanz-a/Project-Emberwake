'use strict';
// Renderer-only checks, no dependencies or writes to game state. Trace the
// actual relative transforms issued between engine ticks, not a sample sine.
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm'),E=require('./engine');
const src=fs.readFileSync('game.js','utf8');
const code=src.slice(src.indexOf('const skeleton=(()=>'),src.indexOf(' function fighter(u,worker)'));
let now=0,angle=0,stack=[],drawn=[],count=0,pieces=0,walkers=0,frames=0;
const s=E.create('Normal',2718),pic={};
const ctx={
 save(){stack.push(angle)},restore(){assert(stack.length);angle=stack.pop()},
 scale(x,y){assert(Number.isFinite(x+y))},translate(x,y){assert(Number.isFinite(x+y))},
 rotate(t){assert(Number.isFinite(t));angle+=t},
 drawImage(img,x,y,w,h){assert(x>=0&&y>=0&&w>0&&h>0&&x+w<=img.w&&y+h<=img.h);drawn.push(angle)}
};
const R=vm.runInNewContext(code+'\nskeleton',{ctx,pic,E,artTime:()=>now,s});
const rigs=JSON.parse(src.split('/* JOINTS */')[1].split('/* END JOINTS */')[0]);
const span=xs=>Math.max(...xs)-Math.min(...xs);
assert.deepEqual(rigs.map(a=>a.length),[9,9,9,9,9,8]);
for(const [f,types] of rigs.entries()){
 const bytes=fs.readFileSync('art/motion'+f+'.webp');
 assert.equal(bytes.toString('ascii',12,16),'VP8X');
 pic['motion'+f]={w:bytes.readUIntLE(24,3)+1,h:bytes.readUIntLE(27,3)+1};
 for(const [j,rig] of types.entries()){
  const role=E.PLAYER_TYPES[j-1],air=E.isAir(role),worker=!j;
  const d=worker?{rate:1,speed:68}:E.unitStats(s,f===5?1:0,role,1,f===5?0:f);
  const u={id:++count,x:100,phase:.61,shot:0,rate:d.rate,attacking:false,range:d.range||0,speed:d.speed,side:f===5?1:0};
  const armCount=rig.arms.reduce((n,a)=>n+1+Number(!!a.mid),0);
  const slot=rig.legs.length*3;
  const armWalk=[],armHit=[],knees=[];
  function sample(at){
   s.time=Math.floor(at*20+1e-7)/20;now=at-.05;
   const before=JSON.stringify(u),p=R.poseFor(u,{moving:!u.attacking,air},j,f,60,worker);
   drawn=[];R.draw(f,j,60,58,p,1,null);assert.equal(stack.length,0);
   assert.equal(drawn.length,slot+1+armCount);
   assert.equal(JSON.stringify(u),before);frames++;
   return drawn;
  }
  for(let i=0;i<140;i++){
   u.x+=d.speed/60;
   const z=sample(10+i/60);
   if(slot)knees.push(z[1]-z[0]);
   armWalk.push(z.slice(slot+1).map(v=>v-z[slot]));
  }
  if(slot){assert(span(knees)>.15,'missing knee bend '+f+':'+j);walkers++}
  const range=rows=>Math.max(...rows[0].map((_,k)=>span(rows.map(row=>row[k]))));
  assert(range(armWalk)>.05,'no independent walk motion '+f+':'+j);
  if(!worker){
   u.attacking=true;
   for(let i=0;i<=Math.ceil(60*d.rate*2.3);i++){
    if(i%3===0)u.shot=u.shot<=.05+1e-7?d.rate:u.shot-.05;
    const z=sample(12.35+i/60);
    armHit.push(z.slice(slot+1).map(v=>v-z[slot]));
   }
   assert(range(armHit)>.07,'no arm/weapon motion '+f+':'+j);
  }
  const t=now+.05;
  assert.deepEqual(sample(t),sample(t),'paused poses must freeze');
  pieces+=slot+1+armCount;
 }
}
console.log('PASS:',count,'rigs,',pieces,'parts,',walkers,'walkers,',frames,'pose samples. Limb and weapon motion, bounds, pause and simulation isolation.');
