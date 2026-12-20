const E=require(process.argv[2]);
function run(d,seed){const s=E.create(d,seed),p=s.sides[0],q=s.sides[1],order=['gather','camp','perch','works','pike','aerie'];let changes=0,adv=[];
 for(let k=0;k<96000&&!s.result;k++){
  E.step(s,.05);if(k%60)continue; if(E.canEvolve(s,0)){E.evolve(s,0);adv.push(Math.round(s.time));continue}
  let useRoute=s.time>75?1:0;if(E.active(s,0).length>8&&s.time>150)useRoute=2;if(useRoute!==p.target)E.setTarget(s,0,useRoute);
  const r=E.eraRequirement(p.era),threat=E.active(s,1).some(u=>Math.abs(u.x-E.baseX(0))<500);
  const reserve=r&&p.research>=r.research*.85&&p.kills>=r.kills&&p.supply<r.supply+100&&!threat;
  if(reserve)continue;
  if(!r&&E.active(s,1).length>=5){for(const e of [4,3,2,1,0])if(E.canSpecial(s,0,e))E.useSpecial(s,0,e);}
  const t=order.find(t=>!p.buildings.some(b=>b?.type===t));
  if(t&&E.buildNext(s,0,t))continue;
  if(threat&&E.turretCount(p)<3){for(let dist of [145,330,530]){if(E.placeTurret(s,0,'repeater',E.baseX(0)+dist))break;}if(E.canSpecial(s,0,p.era)&&(!r||p.research>=r.research+E.TACTICS[p.era].cost))E.useSpecial(s,0,p.era);}
  let done=false; for(const track of ['respawn','power','health','speed']){let choices=p.buildings.filter(Boolean).filter(b=>b.upgrades[track]<(track==='speed'?2:5)).sort((a,b)=>a.upgrades[track]-b.upgrades[track]); if(choices.length&&E.upgradeBuilding(s,0,p.buildings.indexOf(choices[0]),track)){done=true;break}} if(done)continue;
  for(const type of ['gather','perch','camp','works','pike','aerie']){let i=p.buildings.findIndex(b=>b?.type===type&&b.upgrades.power<5);if(i>=0&&E.upgradeBuilding(s,0,i,"power")){done=true;break;}}
  if(done)continue;
  if(!r){for(let j=0;j<3;j++)if(E.upgradeTurret(s,0,j))break;}
 }
 if(!E.restore(E.snapshot(s)))throw Error('invalid save');
 return {d,seed,minutes:(s.time/60).toFixed(1),result:s.result,eras:[p.era,q.era],advanceTimes:adv,hq:[Math.round(p.hp),Math.round(q.hp)],turrets:[E.turretCount(p),E.turretCount(q)],kills:[p.kills,q.kills]};
}
for(const d of Object.keys(E.DIFFICULTY))for(let i=1;i<=5;i++)console.log(JSON.stringify(run(d,i)));
