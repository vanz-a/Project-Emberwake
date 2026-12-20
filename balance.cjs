const E=require('./engine'),assert=require('node:assert/strict');
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' != '+b);
for(const diff of Object.keys(E.DIFFICULTY)){
 const s=E.create(diff,72);E.awardResearch(s,0,20);near(E.rivalProgression(s),17);
 for(let e=0;e<5;e++){
  s.sides[0].era=e;
  for(const t of E.TYPES){
   const base=E.unitStats(s,1,t,1);
   for(let lv=1;lv<=5;lv++){
    const a=E.unitStats(s,0,t,lv,e);
    near(a.hp,base.hp*1.1*1.2**e*(1+.35*(lv-1)));near(a.damage,base.damage*1.1*1.2**e*(1+.3*(lv-1)));
   }
  }
  for(const t of Object.keys(E.TURRETS[e])){
   for(let l=1;l<=3;l++){
    const a=E.turretStats(t,e,l),b=E.turretStats(t,0,l);
    near(a.hp,b.hp*1.2**e);near(b.rate/a.rate,1.2**e);near(a.damage,150);
   }
   near(E.rivalTurretStats(s,t).hp,E.turretStats(t,e,1).hp*1.5);
   for(let side=0;side<2;side++){
    const v=E.create(diff,1),p=v.sides[side];v.sides[0].era=e;v.sides[0].supply=10000;
    if(!side)assert(E.placeTurret(v,0,t,1100));
    let m=p.mounts.find(m=>m?.type===t);p.mounts=[m,null,null];const u={id:999,side:1-side,type:'guard',era:0,x:m.x,hp:2000,maxHp:2000,level:1,speed:0,damage:0,range:10,rate:1,shot:10,lane:0};
    v.units=[u];E.step(v,.05);near(u.hp,1850);
   }
  }
 }
}
console.log('PASS stats, progression and 120 direct shots');
