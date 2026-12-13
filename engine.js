/* Project Emberwake V0.3.1 — original VANZ-A strategy simulation */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.EmberEngine=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const W=3740, PLOTS=6, BASE_HP=2400, VERSION=6, TRANSITION_SECONDS=10, ERA_NAMES=['Monkeys','Tribal','Stone','Pirate','Renaissance','Steampunk','Modern','Future'];
const DIFFICULTY={Casual:{income:.84,production:1.16,damage:.86},Normal:{income:1,production:1,damage:1},Hard:{income:1.16,production:.89,damage:1.07},Brutal:{income:1.3,production:.78,damage:1.17}};
const NODES=[{name:'Sheltered Grove',distance:310,yield:38},{name:'Amber Clearing',distance:580,yield:83},{name:'Wild Canopy',distance:950,yield:150}];
const BUILDINGS={
 gather:{name:['Forager Den','Supply Hall','Granary Court'],icon:'🍃',cost:115,description:'Adds two automatic foragers per building level.'},
 camp:{name:['Branch Lodge','Shield Lodge','Flint Barracks'],icon:'🏕',cost:95,role:'guard',period:12,localCap:4,description:'Automatically fields light melee fighters.'},
 perch:{name:['Seed Perch','Bow Pavilion','Sling Terrace'],icon:'🏹',cost:135,role:'ranged',period:16,localCap:3,description:'Automatically fields light ranged fighters.'},
 works:{name:['Log Den','Siege Workshop','Boulder Foundry'],icon:'🪵',cost:190,role:'heavy',period:23,localCap:3,description:'Automatically fields heavy attackers.'},
 trail:{name:['Vine Track','Raider Yard','Obsidian Yard'],icon:'⚡',cost:130,role:'runner',period:13,localCap:3,description:'Swift skirmishers counter ranged fighters.'},
 pike:{name:['Spine Nursery','Pike Hall','Quartz Pike Hall'],icon:'⚔',cost:245,role:'lancer',period:18,localCap:3,description:'Long pikes counter heavy attackers.'},
 glide:{name:['Canopy Launch','Kite Loft','Cliff Glider Roost'],icon:'🪁',cost:195,role:'glider',period:24,localCap:2,description:'Flying fighters intercept ground and airborne enemies.'},
 aerie:{name:['Nutdrop Roost','Banner Hangar','Slate Airworks'],icon:'🪽',cost:265,role:'bomber',period:29,localCap:2,description:'Heavy airborne siege units attack ground targets and headquarters.'}
};
const TYPES=['guard','ranged','heavy','runner','lancer','glider','bomber'];
function isAir(type){return type==='glider'||type==='bomber';}
const BUILD_TIER={tier1:['gather','camp','perch','works'],tier2:['trail','pike','glide','aerie']};
const FORCE_TIER={tier1:['worker','guard','ranged','heavy'],tier2:['runner','lancer','glider','bomber']};
function getBuildingData(type,era=0){return Object.hasOwn(BUILDINGS,type)?BUILDINGS[type]:null;}
function forceTypes(tier,era){return FORCE_TIER[tier]||[];}
const WORKER_NAMES=['Canopy Forager','Clan Forager','Stone Porter'];
const ROLE_LABELS={worker:'Resource gatherer',guard:'Light melee',ranged:'Light ranged',heavy:'Heavy unit',runner:'Specialist melee',lancer:'Anti-heavy specialist',glider:'Light flying specialist',bomber:'Heavy flying specialist'};
const SPECIALTY=[
 {runner:'Canopy ambusher · +80% damage vs ranged',lancer:'Thorn spear · +75% damage vs heavy',glider:'Canopy scout · airborne interceptor',bomber:'Nut-drop siege glider · +30% damage vs HQ'},
 {runner:'Trail raider · +65% damage vs ranged',lancer:'Phalanx sentinel · +90% damage vs heavy',glider:'Woven skycraft · airborne interceptor',bomber:'Banner siege craft · +35% damage vs HQ'},
 {runner:'Obsidian skirmisher · +65% damage vs ranged',lancer:'Shard spear · +75% damage vs heavy',glider:'Cliff interceptor · +25% damage vs aircraft',bomber:'Slate payload craft · +45% damage vs HQ'}
];
function getBuildingTier(type){return Object.keys(BUILD_TIER).find(t=>BUILD_TIER[t].includes(type))||'tier1';}
function roleDescription(type,era){return SPECIALTY[era]?.[type]||ROLES[type]||ROLE_LABELS[type]||'';}
function buildingUnitName(type,era){return type==='gather'?WORKER_NAMES[era]:TROOPS[era]?.[getBuildingData(type,era)?.role]?.name||null;}
const LEGACY_BUILD_COST={trail:120,pike:155,glide:220,turret:145,study:135,quarters:110};
const REMOVED_SUPPORT=['turret','study','quarters'];
const TRACKS=['health','damage','speed','production'], ECO_TRACKS=['yield','speed','health'], MAX_LEVEL=5;
const ROLES={guard:'Reliable frontline',ranged:'Long range · anti-air',heavy:'Siege · durable',runner:'Fast · anti-ranged',lancer:'Anti-heavy',glider:'Airborne interceptor · ignores ground melee',bomber:'Heavy airborne siege · ground targets only'};
const TACTICS=[{name:'Canopy Surge',description:'12s: +35% movement and +20% damage.',duration:12,cooldown:75,movement:1.35,damage:1.2},{name:'Clan Standard',description:'Immediately heals troops 18%; 12s: +30% damage and 20% damage resistance.',duration:12,cooldown:75,heal:.18,damage:1.3,resist:.8},{name:'Stoneguard',description:'14s: troops and HQ take 30% less damage; HQ weapons deal 25% more damage.',duration:14,cooldown:85,resist:.7,hqResist:.7,mountDamage:1.25}];
const levels=()=>Object.fromEntries(TYPES.map(t=>[t,Object.fromEntries(TRACKS.map(k=>[k,1]))]));
const economy=()=>({yield:1,speed:1,health:1});
const TROOPS=[
 {guard:{name:'Branch Scrapper',hp:78,damage:13,range:27,rate:1.15,speed:38,cost:75},ranged:{name:'Seed Flinger',hp:48,damage:10,range:155,rate:1.5,speed:32,cost:85},heavy:{name:'Log Bruiser',hp:158,damage:25,range:34,rate:1.8,speed:27,cost:120},runner:{name:'Vine Runner',hp:56,damage:12,range:24,rate:.8,speed:64,cost:80},lancer:{name:'Spine Piker',hp:86,damage:20,range:54,rate:1.4,speed:33,cost:100},glider:{name:'Canopy Glider',hp:65,damage:16,range:125,rate:1.55,speed:48,cost:135},bomber:{name:'Nut Dropper',hp:105,damage:28,range:120,rate:2.3,speed:35,cost:168}},
 {guard:{name:'Crest Guard',hp:124,damage:20,range:34,rate:1.05,speed:40,cost:95},ranged:{name:'Reedbow Scout',hp:76,damage:17,range:175,rate:1.35,speed:35,cost:115},heavy:{name:'Totem Hauler',hp:225,damage:39,range:48,rate:1.65,speed:28,cost:150},runner:{name:'Trail Raider',hp:87,damage:18,range:28,rate:.75,speed:68,cost:100},lancer:{name:'Pike Sentinel',hp:130,damage:30,range:61,rate:1.3,speed:35,cost:125},glider:{name:'Woven Skycraft',hp:96,damage:24,range:145,rate:1.4,speed:51,cost:160},bomber:{name:'Banner Sky Barge',hp:154,damage:42,range:133,rate:2.2,speed:38,cost:210}},
 {guard:{name:'Flint Bulwark',hp:177,damage:30,range:37,rate:1.05,speed:42,cost:135},ranged:{name:'Quartz Slinger',hp:108,damage:26,range:195,rate:1.35,speed:36,cost:150},heavy:{name:'Boulder Breaker',hp:318,damage:58,range:50,rate:1.7,speed:29,cost:205},runner:{name:'Obsidian Streak',hp:122,damage:27,range:31,rate:.73,speed:73,cost:145},lancer:{name:'Shard Lancer',hp:182,damage:44,range:69,rate:1.3,speed:37,cost:170},glider:{name:'Cliff Sail',hp:137,damage:34,range:163,rate:1.42,speed:54,cost:215},bomber:{name:'Slate Wing',hp:215,damage:64,range:148,rate:2.1,speed:41,cost:287}}
];
// Premium specialist training: compare with the closest standard Tier 1 role.
for(const t of TROOPS){t.runner.cost=Math.round(t.guard.cost*1.35);t.lancer.cost=Math.round(t.heavy.cost*1.30);t.glider.cost=Math.round(t.ranged.cost*1.45);t.bomber.cost=Math.round(t.heavy.cost*1.4);}
const PLAYABLE_ERAS=TROOPS.length, ERA_REQUIREMENTS=[{supply:360,research:150,kills:3},{supply:610,research:280,kills:12}];
function eraRequirement(era){return ERA_REQUIREMENTS[era]||null;}
function mountEraMultiplier(era){return 1+.5*era;}
function tacticModifier(p,key){return p&&p.signal>0?(TACTICS[p.era]?.[key]??1):1;}

const RESEARCH_COST=150, ERA_COST=360, ERA_KILLS=3;
const MOUNT_COSTS=[85,145,220];
const MOUNT_WEAPONS={
 repeater:{names:['Seed Repeater','Reed Dart Rack','Flint Repeater'],cost:90,damage:12,range:270,rate:.78,description:'Rapid defense against ground and airborne attackers.'},
 ballista:{names:['Branch Ballista','Timber Bolt','Obsidian Bolt'],cost:155,damage:34,range:410,rate:2.1,description:'Long-range fire against ground targets.'},
 lobber:{names:['Bramble Lobber','Clay Sling','Basalt Mortar'],cost:190,damage:23,range:330,rate:2.6,splash:64,description:'Area damage against clustered ground attackers.'}
};
function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
function side(id,initial){return{id,era:0,supply:initial,research:0,hp:BASE_HP,buildings:Array(PLOTS).fill(null),mounts:Array(3).fill(null),levels:levels(),economy:economy(),transition:0,target:0,kills:0,gathered:0,signal:0,cooldown:0,nextWorker:0,unitCounter:0,aiTimer:1,lastSwap:0};}
function create(difficulty='Normal',seed=1234567){
 const s={version:VERSION,battleId:seed>>>0,seed:seed>>>0,time:0,result:null,difficulty:DIFFICULTY[difficulty]?difficulty:'Normal',sides:[side(0,250),side(1,225)],units:[],workers:[],nextId:1,events:[],effects:[],stats:{built:0,upgraded:0,advances:0,mounts:0,sold:0}};
 for(let i=0;i<2;i++)addWorker(s,i);
 event(s,'Build a Forager Den for more income, then select your army carefully.',0);return s;
}
function rand(s){s.seed=(1664525*s.seed+1013904223)>>>0;return s.seed/4294967296;}
function event(s,message,sideId=0){s.events.unshift({t:s.time,message,side:sideId});if(s.events.length>12)s.events.length=12;}
function baseX(side){return side===0?760:W-760;}
function worldX(side,distance){return baseX(side)+(side===0?1:-1)*distance;}
function slotX(side,slot,type){return worldX(side,type==='turret'?105+Math.floor(slot/2)*90:-(115+Math.floor(slot/2)*110));}
function slotRow(slot){return slot%2;}
function getBuildingName(type,era){return BUILDINGS[type].name[era]||BUILDINGS[type].name[0];}
function active(s,i){return s.units.filter(u=>u.side===i&&u.hp>0);}
function cap(s,i){const p=s.sides[i];return 13+p.era*3;}
function workerGoal(s,i){return Math.min(8,1+s.sides[i].buildings.filter(b=>b&&b.type==='gather'&&b.hp>0).reduce((a,b)=>a+b.level*2,0));}
function addWorker(s,i,delay=0){s.workers.push({id:s.nextId++,side:i,x:baseX(i),hp:54*1.18**(s.sides[i].economy.health-1),maxHp:54*1.18**(s.sides[i].economy.health-1),target:s.sides[i].target,mode:'out',wait:delay,phase:rand(s)*6.28});}
function getBuildCost(type,era=0){return getBuildingData(type,era)?.cost??Infinity;}
function getBuildingUpgradeCost(b,era=0){return Math.round(getBuildCost(b.type,era)*(.75+b.level*.35));}
function investmentAtLevel(type,level,legacy=false,era=0){const base=legacy?(LEGACY_BUILD_COST[type]??getBuildCost(type,era)):getBuildCost(type,era);let total=base;for(let l=1;l<level;l++)total+=Math.round(base*(.75+l*.35));return total;}
function hasBuilding(p,type){return p.buildings.some(b=>b&&b.type===type&&b.hp>0);}
function canBuildType(s,i,type){return !s.result&&!!getBuildingData(type,s.sides[i].era)&&!hasBuilding(s.sides[i],type);}
function occupied(p){return p.buildings.filter(b=>b&&b.hp>0).length;}
function canBuildPlot(s,i,slot){const p=s.sides[i];return !s.result&&Number.isInteger(slot)&&slot>=0&&slot<PLOTS&&!p.buildings[slot]&&occupied(p)<PLOTS;}
function compactPlots(s,i){const p=s.sides[i];if(p.buildings.length<=PLOTS||p.buildings.filter(Boolean).length>PLOTS)return;const next=p.buildings.slice(0,PLOTS);for(const b of p.buildings.slice(PLOTS)){if(!b)continue;const j=next.findIndex(v=>!v);next[j]=b;b.x=slotX(i,j,b.type);}p.buildings=next;}
function sellValue(b){if(!b||b.hp<=0)return 0;const total=Number.isFinite(b.invested)?b.invested:investmentAtLevel(b.type,b.level,false,b.era??0);return Math.floor(total*.6*clamp(b.hp/b.maxHp,0,1));}
function sellBuilding(s,i,slot,expectedId){const p=s.sides[i],b=p.buildings[slot];if(s.result||!b||b.hp<=0||(expectedId!==undefined&&b.id!==expectedId))return false;const refund=sellValue(b);p.supply+=refund;p.buildings[slot]=null;compactPlots(s,i);if(i===0){s.stats.sold=(s.stats.sold||0)+1;event(s,getBuildingName(b.type,p.era)+' sold for '+refund+' supplies.');}return true;}
function build(s,i,slot,type){let p=s.sides[i],d=getBuildingData(type,p.era);if(!d||!canBuildType(s,i,type)||!canBuildPlot(s,i,slot)||p.supply<d.cost)return false;p.supply-=d.cost;p.buildings[slot]={id:s.nextId++,x:slotX(i,slot,type),type,level:1,invested:d.cost,progress:d.period?d.period*.45:0,enabled:true,hp:360,maxHp:360,shot:0};if(i===0){s.stats.built++;event(s,getBuildingName(type,p.era)+' constructed.');}return true;}
function upgradeBuilding(s,i,slot){const p=s.sides[i],b=p.buildings[slot];if(s.result||!b||b.level>=3)return false;const cost=getBuildingUpgradeCost(b,p.era);if(p.supply<cost)return false;p.supply-=cost;b.invested=(Number.isFinite(b.invested)?b.invested:investmentAtLevel(b.type,b.level,false,p.era))+cost;b.level++;b.maxHp+=85;b.hp=Math.min(b.maxHp,b.hp+110);if(i===0){s.stats.upgraded++;event(s,getBuildingName(b.type,p.era)+' upgraded to Lv '+b.level+'.');}return true;}
function getUnitUpgradeCost(s,i,type,stat='damage'){const p=s.sides[i];if(!TYPES.includes(type)||!TRACKS.includes(stat))return Infinity;return Math.round(TROOPS[p.era][type].cost*(stat==='production'?1.15:.8)*(1+.55*(p.levels[type][stat]-1)));}
function unitStats(s,i,type){const p=s.sides[i],d=TROOPS[p.era][type],l=p.levels[type];return {...d,hp:d.hp*1.18**(l.health-1),damage:d.damage*1.18**(l.damage-1),speed:d.speed*1.035**(l.speed-1)};}
function upgradeUnit(s,i,type,stat='damage'){const p=s.sides[i];if(s.result||!TYPES.includes(type)||!TRACKS.includes(stat)||p.levels[type][stat]>=MAX_LEVEL)return false;const c=getUnitUpgradeCost(s,i,type,stat);if(p.supply<c)return false;p.supply-=c;p.levels[type][stat]++;for(const u of active(s,i).filter(u=>u.type===type)){if(stat==='health'){u.maxHp*=1.18;u.hp*=1.18;}if(stat==='damage')u.damage*=1.18;if(stat==='speed')u.speed*=1.035;}if(i===0){s.stats.upgraded++;event(s,TROOPS[p.era][type].name+' '+stat+' improved.');}return true;}
function economyCost(s,i,stat){if(!ECO_TRACKS.includes(stat))return Infinity;return Math.round(105*(1+.55*(s.sides[i].economy[stat]-1)));}
function upgradeEconomy(s,i,stat){const p=s.sides[i];if(s.result||!ECO_TRACKS.includes(stat)||p.economy[stat]>=MAX_LEVEL)return false;const cost=economyCost(s,i,stat);if(p.supply<cost)return false;p.supply-=cost;p.economy[stat]++;if(stat==='health')for(const w of s.workers.filter(w=>w.side===i)){w.hp*=1.18;w.maxHp*=1.18;}if(i===0){s.stats.upgraded++;event(s,'Forager '+stat+' improved.');}return true;}
function productionPeriod(s,i,b){const d=getBuildingData(b.type,s.sides[i].era);return d.period*.8**(b.level-1)*.85**(s.sides[i].levels[d.role].production-1)*(i===1?DIFFICULTY[s.difficulty].production:1);}
function canTarget(a,b){return !isAir(b.type)||a.type==='ranged'||a.type==='glider';}
function counterMultiplier(a,b,era){if(a==='ranged'&&isAir(b))return 1.7;if(a==='runner'&&b==='ranged')return era===0?1.8:1.65;if(a==='lancer'&&b==='heavy')return era===1?1.9:1.75;if(a==='glider'&&era===2&&isAir(b))return 1.25;return 1;}
function attackMultiplier(u,target,isHQ=false){return counterMultiplier(u.type,target.type,u.era)*(u.type==='bomber'&&isHQ?([1.30,1.35,1.45][u.era]??1.30):1);}
function targetScore(u,v,d){return d/u.range-(counterMultiplier(u.type,v.type,u.era)>1?.56:0);}
function setTarget(s,i,target){if(s.result||!Number.isInteger(target)||target<0||target>=NODES.length)return false;s.sides[i].target=target;if(i===0)event(s,'Foragers routed to '+NODES[target].name+'.');return true;}
function canEvolve(s,i){const p=s.sides[i],r=eraRequirement(p.era);return !!(!s.result&&r&&p.transition<=0&&p.supply>=r.supply&&p.research>=r.research&&p.kills>=r.kills);}
function evolve(s,i){const p=s.sides[i],r=eraRequirement(p.era);if(!canEvolve(s,i))return false;p.supply-=r.supply;p.research-=r.research;p.era++;p.transition=TRANSITION_SECONDS;p.signal=0;p.hp=Math.min(BASE_HP,p.hp+340);for(const b of p.buildings)if(b){b.maxHp+=70;b.hp=Math.min(b.maxHp,b.hp+100);}if(i===0){s.stats.advances++;event(s,ERA_NAMES[p.era].toUpperCase()+' ERA — production paused for '+TRANSITION_SECONDS+' seconds during retooling!');}else event(s,'The rival settlement has entered the '+ERA_NAMES[p.era]+' era.',1);return true;}
function useSignal(s,i){const p=s.sides[i],t=TACTICS[p.era];if(s.result||p.cooldown>0)return false;p.signal=t.duration;p.cooldown=t.cooldown;if(t.heal)for(const u of active(s,i)){u.hp=Math.min(u.maxHp,u.hp+u.maxHp*t.heal);}event(s,(i===0?'':'Rival ') + t.name+' activated!',i);return true;}
function mountName(type,era){return MOUNT_WEAPONS[type]?.names[era]||'Unarmed Mount';}
function buyMount(s,i,slot){const p=s.sides[i];if(s.result||!Number.isInteger(slot)||slot<0||slot>=3||p.mounts[slot]||p.supply<MOUNT_COSTS[slot])return false;p.supply-=MOUNT_COSTS[slot];p.mounts[slot]={type:null,level:1,shot:0};if(i===0){s.stats.mounts=(s.stats.mounts||0)+1;event(s,'HQ defense mount '+(slot+1)+' constructed.');}return true;}
function armMount(s,i,slot,type){const p=s.sides[i],m=p.mounts[slot],d=MOUNT_WEAPONS[type];if(s.result||!m||m.type||!d||p.supply<d.cost)return false;p.supply-=d.cost;m.type=type;m.shot=0;if(i===0)event(s,mountName(type,p.era)+' installed at headquarters.');return true;}
function mountUpgradeCost(m){return m&&m.type?Math.round(MOUNT_WEAPONS[m.type].cost*(.7+.45*m.level)):Infinity;}
function upgradeMount(s,i,slot){const p=s.sides[i],m=p.mounts[slot];if(s.result||!m||!m.type||m.level>=3||p.supply<mountUpgradeCost(m))return false;p.supply-=mountUpgradeCost(m);m.level++;if(i===0){s.stats.upgraded++;event(s,mountName(m.type,p.era)+' upgraded to Lv '+m.level+'.');}return true;}
function toggle(s,i,slot){let b=s.sides[i].buildings[slot];if(!b||!getBuildingData(b.type,s.sides[i].era)?.role||s.result)return false;b.enabled=!b.enabled;return true;}
function spawn(s,i,b){const p=s.sides[i],t=getBuildingData(b.type,p.era).role,d=unitStats(s,i,t);s.units.push({id:s.nextId++,origin:b.id,side:i,era:p.era,type:t,x:Number.isFinite(b.x)?b.x:worldX(i,-115),hp:d.hp,maxHp:d.hp,damage:d.damage,range:d.range,rate:d.rate,speed:d.speed,shot:rand(s)*.25,phase:rand(s)*6.28,lane:Math.floor(rand(s)*3),attacking:false});}
function hit(s,attacker,target,amount,kind='strike'){if(target.hp<=0)return;if(TYPES.includes(target.type))amount*=tacticModifier(s.sides[target.side],'resist');else if(target===s.sides[target.id])amount*=tacticModifier(target,'hqResist');target.hp-=amount;if(kind!=='worker'&&s.effects.length<90){const life=kind==='strike'?.22:.42;s.effects.push({x:target.x??baseX(target.id),fromX:attacker.x??baseX(attacker.side),side:attacker.side,life,total:life,kind,targetAir:isAir(target.type),sourceAir:isAir(attacker.type),sourceHeavyAir:attacker.type==='bomber',targetHeavyAir:target.type==='bomber',sourceTower:!!attacker.tower});}if(target.hp<=0){target.hp=0;if(target.type&&TYPES.includes(target.type)){s.sides[attacker.side].kills++;s.sides[attacker.side].research+=3.5;s.sides[attacker.side].supply+=7;}}}
function ai(s){
 const p=s.sides[1];if(s.result)return;
 const threat=s.units.some(u=>u.side===0&&Math.abs(u.x-baseX(1))<430);
 if(canEvolve(s,1)&&(!threat||p.hp<BASE_HP*.45)){evolve(s,1);return}
 const count=t=>p.buildings.filter(b=>b&&b.type===t).length, empty=p.buildings.findIndex((b,j)=>canBuildPlot(s,1,j));
 if(p.target===0&&s.time>95&&!threat)p.target=1;
 if(threat)p.target=0;else if(s.time>250&&active(s,1).length>6)p.target=2;
 const enemyMix=Object.fromEntries(TYPES.map(t=>[t,active(s,0).filter(u=>u.type===t).length]));
 let order=threat?['camp','perch','gather','works','pike','glide','trail','aerie']:['gather','camp','perch','works','glide','pike','aerie','trail'];
 const airThreat=enemyMix.glider+enemyMix.bomber;
 if(airThreat>1&&!count('perch'))order.unshift('perch');
 if(enemyMix.heavy>2&&!count('pike'))order.unshift('pike');
 if(enemyMix.ranged>2&&!count('trail'))order.unshift('trail');
 const nextEra=eraRequirement(p.era);if(nextEra&&!threat&&p.research>=nextEra.research*.78&&p.kills>=nextEra.kills&&p.supply<nextEra.supply+30)return;
 if(empty>=0)for(const t of order){if(!count(t)&&p.supply>=getBuildCost(t,p.era)&&build(s,1,empty,t))return;}
 if(empty<0&&occupied(p)===PLOTS&&s.time-p.lastSwap>85&&p.supply>160){
  const counter=airThreat>=2&&!count('perch')?'perch':enemyMix.heavy>=3&&!count('pike')?'pike':enemyMix.ranged>=3&&!count('trail')?'trail':null;
  if(counter){
   const replace=p.buildings.findIndex(b=>b&&['works','aerie','glide','trail','pike'].includes(b.type)&&b.type!==counter&&!(b.type==='pike'&&enemyMix.heavy>=3)&&!(b.type==='trail'&&enemyMix.ranged>=3));
   if(replace>=0&&p.supply+sellValue(p.buildings[replace])>=getBuildCost(counter,p.era)&&sellBuilding(s,1,replace)){if(build(s,1,replace,counter)){p.lastSwap=s.time;return;}}
  }
 }
 if(threat&&p.supply>95&&p.buildings.filter(Boolean).length>=3){
   const free=p.mounts.findIndex(m=>m&&!m.type);
   if(free>=0&&armMount(s,1,free,free===0?'repeater':'ballista'))return;
   if(!p.mounts[0]&&buyMount(s,1,0))return;
   if(s.time>220&&!p.mounts[1]&&p.supply>225&&buyMount(s,1,1))return;
 }
 if(threat&&p.cooldown<=0&&active(s,1).length>3)useSignal(s,1);
 if(p.supply>185&&!threat){const g=p.buildings.findIndex(b=>b&&b.type==='gather'&&b.level<2);if(g>=0&&upgradeBuilding(s,1,g))return;if(p.economy.yield<3&&upgradeEconomy(s,1,'yield'))return;}
 if(p.supply>145){const roleOrder=[...(airThreat>0?['ranged','glider']:[]),...(enemyMix.heavy>1?['lancer']:[]),...(enemyMix.ranged>1?['runner']:[]),...TYPES];for(const stat of ['production','damage','health','speed'])for(const t of roleOrder)if(p.buildings.some(b=>b&&getBuildingData(b.type,p.era)?.role===t)&&p.levels[t][stat]<3&&upgradeUnit(s,1,t,stat))return;}
 if(p.supply>170){let bidx=p.buildings.findIndex(b=>b&&b.level<3&&p.supply>=getBuildingUpgradeCost(b,p.era));if(bidx>=0){upgradeBuilding(s,1,bidx);return}}
 if(threat&&p.cooldown<=0&&active(s,1).length>3)useSignal(s,1);
}
function step(s,dt){
 if(!Number.isFinite(dt)||dt<=0||s.result)return;
 dt=Math.min(dt,.2);s.time+=dt;
 const dd=DIFFICULTY[s.difficulty];
 for(let i=0;i<2;i++){
  const p=s.sides[i],factor=i===1?dd.income:1;
  p.supply+=dt*.42*factor;p.research+=dt*.50;
  p.transition=Math.max(0,p.transition-dt);p.signal=Math.max(0,p.signal-dt);p.cooldown=Math.max(0,p.cooldown-dt);
  const alive=s.workers.filter(w=>w.side===i&&w.hp>0).length;
  p.nextWorker-=dt;if(alive<workerGoal(s,i)&&p.nextWorker<=0){addWorker(s,i);p.nextWorker=7;}
  for(let j=0;j<p.buildings.length;j++){
   const b=p.buildings[j];if(!b)continue;
   if(b.hp<=0){p.buildings[j]=null;if(i===0)event(s,'A structure has fallen. Rebuild at the empty plot.');continue;}
   const d=getBuildingData(b.type,p.era);
   if(d.role&&b.enabled&&p.transition<=0){
    const period=productionPeriod(s,i,b);
    b.progress=Math.min(period,b.progress+dt);
    const from=s.units.reduce((sum,u)=>sum+(u.origin===b.id&&u.hp>0?1:0),0);
    if(b.progress>=period&&active(s,i).length<cap(s,i)&&from<d.localCap+b.level-1){spawn(s,i,b);b.progress=0;}
   }

  }
  compactPlots(s,i);
  // Headquarters-mounted defensive weapons operate independently of production.
  for(const m of p.mounts){
   if(!m||!m.type)continue;m.shot-=dt;if(m.shot>0)continue;
   const d=MOUNT_WEAPONS[m.type],x=baseX(i);
   const nearby=active(s,1-i).filter(u=>(m.type==='repeater'||!isAir(u.type))&&Math.abs(u.x-x)<=d.range+14*(m.level-1)).sort((a,b)=>Math.abs(a.x-x)-Math.abs(b.x-x));
   const u=nearby[0];if(!u)continue;
   const amount=d.damage*mountEraMultiplier(p.era)*tacticModifier(p,'mountDamage')*(1+(m.level-1)*.33)*(i===1?dd.damage:1);
   hit(s,{side:i,x,tower:true},u,amount,m.type==='lobber'?'blast':'bolt');
   if(d.splash)for(const v of nearby.slice(1))if(Math.abs(v.x-u.x)<=d.splash)hit(s,{side:i,x,tower:true},v,amount*.58,'blast');
   m.shot=d.rate/Math.pow(1.09,m.level-1);
  }
 }
 for(const w of s.workers){if(w.hp<=0)continue;const p=s.sides[w.side],dir=w.side===0?1:-1;w.wait=Math.max(0,w.wait-dt);if(w.wait>0)continue;
  if(w.mode==='out'){let x=worldX(w.side,NODES[w.target].distance);w.x+=dir*68*1.09**(p.economy.speed-1)*dt;if((w.x-x)*dir>=0){w.x=x;w.mode='back';w.wait=1.1;}}
  else {let x=baseX(w.side);w.x-=dir*68*1.09**(p.economy.speed-1)*dt;if((w.x-x)*dir<=0){w.x=x;let reward=NODES[w.target].yield*1.2**(p.economy.yield-1)*(w.side===1?dd.income:1);p.supply+=reward;p.gathered+=reward;p.research+=.55;if(s.workers.filter(v=>v.side===w.side&&v.hp>0).length>workerGoal(s,w.side)){w.hp=0;continue;}w.mode='out';w.target=p.target;w.wait=.75;}}
 }
 const alive=[active(s,0),active(s,1)];
 for(const u of s.units){if(u.hp<=0)continue;let p=s.sides[u.side],enemy=s.sides[1-u.side],dir=u.side===0?1:-1;u.shot=Math.max(0,u.shot-dt);u.attacking=false;let near=null,dist=Infinity;
  for(const v of alive[1-u.side])if(v.hp>0&&canTarget(u,v)){let d=Math.abs(v.x-u.x);if(d<dist){dist=d;near=v;}}
  let target=null,best=Infinity;for(const v of alive[1-u.side])if(v.hp>0&&canTarget(u,v)){const d=Math.abs(v.x-u.x);if(d<=u.range){const score=targetScore(u,v,d);if(score<best){best=score;target=v;}}}
  if(!target&&dist>u.range+25){for(const w of s.workers)if(w.side!==u.side&&w.hp>0&&Math.abs(w.x-u.x)<u.range*.9){target=w;break;}}
  const baseDistance=Math.abs(baseX(1-u.side)-u.x);
  if(!target&&baseDistance<=u.range+28&&dist>u.range+20)target=enemy;
  if(target){u.attacking=true;if(u.shot<=0){hit(s,u,target,u.damage*attackMultiplier(u,target,target===enemy)*(u.type==='heavy'&&(target===enemy)?1.35:1)*tacticModifier(p,'damage')*(u.side===1?dd.damage:1),target.mode?'worker':(u.type==='ranged'||isAir(u.type))?'bolt':'strike');u.shot=u.rate;}}
  else {
   let stop=near&&dist<Math.max(13,u.range*.75);
   if(!stop){u.x=clamp(u.x+dir*u.speed*tacticModifier(p,'movement')*dt,18,W-18);}
  }
 }
 s.units=s.units.filter(u=>u.hp>0);s.workers=s.workers.filter(w=>w.hp>0);
 for(const e of s.effects)e.life-=dt;s.effects=s.effects.filter(e=>e.life>0);
 if(s.sides[0].hp<=0||s.sides[1].hp<=0){s.result=s.sides[0].hp<=0?'defeat':'victory';event(s,s.result==='victory'?'VICTORY — the rival headquarters has fallen.':'DEFEAT — your headquarters has fallen.');}
 const p=s.sides[1];p.aiTimer-=dt;if(p.aiTimer<=0){ai(s);p.aiTimer=4+rand(s)*2;}
}
function snapshot(s){return JSON.stringify({...s,effects:[]});}
function restore(raw){try{
 const s=typeof raw==='string'?JSON.parse(raw):JSON.parse(JSON.stringify(raw));
 if(!s||![1,2,3,4,5,VERSION].includes(s.version)||!Array.isArray(s.sides)||s.sides.length!==2||!Array.isArray(s.units)||!Array.isArray(s.workers)||!Number.isFinite(s.time)||!DIFFICULTY[s.difficulty]||!s.sides.every(p=>Number.isFinite(p.hp)&&Number.isFinite(p.supply)&&Number.isFinite(p.research)&&Number.isInteger(p.era)&&p.era>=0&&p.era<(s.version<5?2:PLAYABLE_ERAS)&&Array.isArray(p.buildings)&&(s.version<3?p.buildings.length===8:s.version===3?p.buildings.length===12:[6,8,12].includes(p.buildings.length))&&p.buildings.every(b=>!b||!!getBuildingData(b.type,p.era)||(s.version<6&&Object.hasOwn(LEGACY_BUILD_COST,b.type)))))return null;
 if(s.version<3){
  const shift=s.version===1?660:240;
  for(const u of s.units)u.x+=shift;for(const w of s.workers)w.x+=shift;
  for(let i=0;i<2;i++){let p=s.sides[i],old=p.levels;p.levels=levels();for(const t of TYPES){const n=Number.isInteger(old?.[t])?clamp(old[t],1,3):1;for(const key of ['health','damage','speed'])p.levels[t][key]=n;}p.economy=economy();p.transition=0;p.mounts=p.mounts||Array(3).fill(null);p.buildings.forEach((b,j)=>{if(b)b.x=slotX(i,j,b.type);});}
  s.stats.mounts=s.stats.mounts||0;
 }
 if(s.version<4){s.stats.sold=0;for(let i=0;i<2;i++){s.sides[i].lastSwap=0;compactPlots(s,i);}}
 if(s.version<6){
  for(let i=0;i<2;i++){
   const p=s.sides[i];let refund=0;
   for(let j=0;j<p.buildings.length;j++){
    const b=p.buildings[j];if(!b)continue;
    b.invested=investmentAtLevel(b.type,b.level,true,p.era);
    if(REMOVED_SUPPORT.includes(b.type)){refund+=b.invested;p.buildings[j]=null;continue;}
    
   }
   // The eight choices still occupy at most six plots. Refund any inherited overflow in full.
   const remaining=p.buildings.filter(Boolean);
   if(remaining.length>PLOTS){
    for(const b of remaining.slice(PLOTS))refund+=b.invested;
    for(let j=0;j<p.buildings.length;j++)if(p.buildings[j]&&remaining.indexOf(p.buildings[j])>=PLOTS)p.buildings[j]=null;
   }
   p.supply+=refund;compactPlots(s,i);
   if(!p.levels.bomber)p.levels.bomber=levels().bomber;
   if(refund>0&&i===0)event(s,'Eight troop options, six plots: retired facilities refunded '+refund+' supplies.');
  }
 }
 if(!s.sides.every(p=>p.buildings.every(b=>!b||(Number.isFinite(b.invested)&&b.invested>=0))))return null;
 s.version=VERSION;
 if(!s.sides.every(p=>Number.isFinite(p.lastSwap)))return null;
 if(!s.sides.every(p=>TYPES.every(t=>TRACKS.every(k=>Number.isInteger(p.levels?.[t]?.[k])&&p.levels[t][k]>=1&&p.levels[t][k]<=MAX_LEVEL))&&ECO_TRACKS.every(k=>Number.isInteger(p.economy?.[k])&&p.economy[k]>=1&&p.economy[k]<=MAX_LEVEL)&&Number.isFinite(p.transition)))return null;
 if(!s.sides.every(p=>Array.isArray(p.mounts)&&p.mounts.length===3&&p.mounts.every(m=>!m||(Number.isInteger(m.level)&&m.level>=1&&m.level<=3&&(!m.type||MOUNT_WEAPONS[m.type])&&Number.isFinite(m.shot)))))return null;
 s.effects=[];return s;
 }catch{return null;}}
return{W,PLOTS,isAir,BUILD_TIER,FORCE_TIER,forceTypes,getBuildingData,WORKER_NAMES,ROLE_LABELS,SPECIALTY,getBuildingTier,roleDescription,buildingUnitName,hasBuilding,canBuildType,investmentAtLevel,attackMultiplier,PLAYABLE_ERAS,ERA_REQUIREMENTS,eraRequirement,mountEraMultiplier,tacticModifier,TRANSITION_SECONDS,occupied,canBuildPlot,sellValue,sellBuilding,TRACKS,ECO_TRACKS,MAX_LEVEL,ROLES,TACTICS,unitStats,productionPeriod,economyCost,upgradeEconomy,canTarget,counterMultiplier,BASE_HP,VERSION,ERA_NAMES,DIFFICULTY,NODES,BUILDINGS,TYPES,TROOPS,RESEARCH_COST,ERA_COST,ERA_KILLS,MOUNT_COSTS,MOUNT_WEAPONS,mountName,buyMount,armMount,mountUpgradeCost,upgradeMount,create,step,build,upgradeBuilding,upgradeUnit,getBuildCost,getBuildingUpgradeCost,getUnitUpgradeCost,cap,active,workerGoal,baseX,worldX,slotX,slotRow,getBuildingName,setTarget,canEvolve,evolve,useSignal,toggle,snapshot,restore};
});
