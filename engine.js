/* Siege of Eons V0.6.1 — original VANZ-A strategy simulation */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.EmberEngine=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const W=3740, PLOTS=6, BASE_HP=2400, VERSION=16, TRANSITION_SECONDS=10, ERA_NAMES=['Monkeys','Tribal','Stone','Pirate','Renaissance','Steampunk','Modern','Future'];
// Match-length targets are for the current five playable eras, at 1× simulation speed.
const DIFFICULTY={
 Easy:{income:.84,production:1.16,damage:.86,playerIncome:0.87,target:[13,25],rivalCap:12},
 Normal:{income:1,production:1,damage:1,playerIncome:.52,target:[19,38],rivalCap:18},
 Hard:{income:1.16,production:.76,damage:1.07,playerIncome:.44,target:[25,56],rivalCap:25},
 Extreme:{income:1.3,production:.68,damage:1.17,playerIncome:0.32,target:[38,75],rivalCap:26}
};
function difficultyName(name){return name==='Casual'?'Easy':name==='Brutal'?'Extreme':name;}
const NODES=[{name:'Sheltered Grove',distance:310,yield:38},{name:'Amber Clearing',distance:580,yield:83},{name:'Wild Canopy',distance:950,yield:150}];
const GIANT_COSTS=[2500,5000,10000,15000,20000,30000,50000,80000];
const GIANT_CATALOG=[
 {name:'Canopy Titan',building:'Titan Grove',speed:23,range:48,rate:2.0},
 {name:'Thunder Tusk',building:'Mammoth Enclosure',speed:24,range:58,rate:1.92},
 {name:'Basalt Colossus',building:'Colossus Foundry',speed:25,range:68,rate:1.84},
 {name:'Harbor Leviathan',building:'Leviathan Drydock',speed:26,range:98,rate:1.76},
 {name:'Gilded Juggernaut',building:'Grand Arsenal',speed:27,range:108,rate:1.68},
 {name:'Boiler Behemoth',building:'Ironworks Hangar',speed:28,range:120,rate:1.60},
 {name:'Atlas Breaker',building:'Atlas Depot',speed:29,range:132,rate:1.52},
 {name:'Nova Titan',building:'Nova Assembly',speed:30,range:144,rate:1.44}
].map((d,e)=>({...d,cost:GIANT_COSTS[e]}));
const BUILDINGS={
 gather:{name:['Forager Den','Supply Hall','Granary Court','Cargo Wharf','Merchant Exchange'],icon:'🍃',cost:115,description:'Train resource gatherers. Power improves carry yield; Respawn Speed increases worker count and replacement speed.'},
 camp:{name:['Branch Lodge','Shield Lodge','Flint Barracks','Cutlass Quarters','Sword Academy'],icon:'🏕',cost:95,role:'guard',period:12,localCap:4,description:'Automatically fields light melee fighters.'},
 perch:{name:['Seed Perch','Bow Pavilion','Sling Terrace','Gun Deck','Arquebus Hall'],icon:'🏹',cost:135,role:'ranged',period:16,localCap:3,description:'Automatically fields light ranged fighters.'},
 works:{name:['Log Den','Siege Workshop','Boulder Foundry','Cannon Carriage Yard','Siege Atelier'],icon:'🪵',cost:190,role:'heavy',period:23,localCap:3,description:'Automatically fields heavy attackers.'},
 trail:{name:['Vine Track','Raider Yard','Obsidian Yard','Rigging School','Fencing Court'],icon:'⚡',cost:130,role:'runner',period:13,localCap:3,description:'Swift skirmishers counter ranged fighters.'},
 pike:{name:['Spine Nursery','Pike Hall','Quartz Pike Hall','Harpoon Forge','Halberd Armory'],icon:'⚔',cost:245,role:'lancer',period:18,localCap:3,description:'Long pikes counter heavy attackers.'},
 glide:{name:['Canopy Launch','Kite Loft','Cliff Glider Roost','Wind Skiff Pier','Wingwright Loft'],icon:'🪁',cost:195,role:'glider',period:24,localCap:2,description:'Flying fighters intercept ground and airborne enemies.'},
 aerie:{name:['Nutdrop Roost','Banner Hangar','Slate Airworks','Cloud Corsair Dock','Aerostat Workshop'],icon:'🪽',cost:265,role:'bomber',period:29,localCap:2,description:'Heavy airborne siege units attack ground targets and headquarters.'},
 giant:{name:GIANT_CATALOG.map(d=>d.building),icon:'♜',cost:GIANT_COSTS[0],role:'giant',period:60,localCap:1,description:'One giant at a time. Replacement training begins after defeat. Strong siege attacker; vulnerable to pike fighters.'}
};
const TYPES=['guard','ranged','heavy','runner','lancer','glider','bomber'];
const PLAYER_TYPES=[...TYPES,'giant'];
function isAir(type){return type==='glider'||type==='bomber';}
const BUILD_TIER={tier1:['gather','camp','perch','works'],tier2:['trail','pike','glide','aerie','giant']};
const FORCE_TIER={tier1:['worker','guard','ranged','heavy'],tier2:['runner','lancer','glider','bomber','giant']};
function getBuildingData(type,era=0){if(type==='giant')return GIANT_CATALOG[era]?{...BUILDINGS.giant,cost:GIANT_COSTS[era]}:null;return Object.hasOwn(BUILDINGS,type)?BUILDINGS[type]:null;}
function forceTypes(tier,era){return FORCE_TIER[tier]||[];}
const WORKER_NAMES=['Canopy Forager','Clan Forager','Stone Porter','Dockhand','Guild Porter'];
const ROLE_LABELS={worker:'Resource gatherer',guard:'Light melee',ranged:'Light ranged',heavy:'Heavy unit',runner:'Specialist melee',lancer:'Anti-heavy specialist',glider:'Light flying specialist',bomber:'Heavy flying specialist',giant:'Giant siege unit'};
const SPECIALTY=[
 {runner:'Canopy ambusher · +80% damage vs ranged',lancer:'Thorn spear · +75% damage vs heavy',glider:'Canopy scout · airborne interceptor',bomber:'Nut-drop siege glider · +30% damage vs HQ'},
 {runner:'Trail raider · +65% damage vs ranged',lancer:'Phalanx sentinel · +90% damage vs heavy',glider:'Woven skycraft · airborne interceptor',bomber:'Banner siege craft · +35% damage vs HQ'},
 {runner:'Obsidian skirmisher · +65% damage vs ranged',lancer:'Shard spear · +75% damage vs heavy',glider:'Cliff interceptor · +25% damage vs aircraft',bomber:'Slate payload craft · +45% damage vs HQ'},
 {runner:'Rigging runner · +65% damage vs ranged',lancer:'Harpoon team · +90% damage vs heavy',glider:'Wind skiff · +35% damage vs aircraft',bomber:'Cloud corsair · +50% damage vs HQ'},
 {runner:'Rapier duelist · +65% damage vs ranged',lancer:'Halberd marshal · +90% damage vs heavy',glider:'Clockwing scout · +35% damage vs aircraft',bomber:'Bombard kite · +55% damage vs HQ'}
];
function getBuildingTier(type){return Object.keys(BUILD_TIER).find(t=>BUILD_TIER[t].includes(type))||'tier1';}
function roleDescription(type,era){return SPECIALTY[era]?.[type]||ROLES[type]||ROLE_LABELS[type]||'';}
function buildingUnitName(type,era){return type==='giant'?GIANT_CATALOG[era]?.name??null:type==='gather'?WORKER_NAMES[era]:TROOPS[era]?.[getBuildingData(type,era)?.role]?.name||null;}
const LEGACY_BUILD_COST={trail:120,pike:155,glide:220,turret:145,study:135,quarters:110};
const REMOVED_SUPPORT=['turret','study','quarters'];
const TRACKS=['health','damage','speed','production'], ECO_TRACKS=['yield','speed','health'], MAX_LEVEL=5;
const ROLES={guard:'Reliable frontline',ranged:'Long range · anti-air',heavy:'Siege · durable · double damage vs turrets',runner:'Fast · anti-ranged',lancer:'Anti-heavy',glider:'Airborne interceptor · ignores ground melee',bomber:'Heavy airborne siege · double damage vs turrets',giant:'Giant siege unit · one active at a time · +50% vs fortifications'};
// Special costs are assigned from the era's next evolution research requirement below.
const TACTICS=[
 {name:'Canopy Surge',description:'Seeds rain down on the nearest enemy formation, including aircraft (100 damage per target). 14s: +35% troop speed and +25% damage.',cost:0,strike:100,radius:170,air:true,duration:14,cooldown:75,movement:1.35,damage:1.25,color:'#b9ed6a'},
 {name:'Clan Standard',description:'A ground shockwave (175 damage per target). Heal troops for 25% of maximum HP; 15s: +30% damage and 25% resistance.',cost:0,strike:175,radius:220,air:false,duration:15,cooldown:75,heal:.25,damage:1.3,resist:.75,color:'#f4bc6a'},
 {name:'Stoneguard',description:'Boulderfall (240 ground damage per target). 16s: troops and HQ take 35% less damage.',cost:0,strike:240,radius:260,air:false,duration:16,cooldown:85,resist:.65,hqResist:.65,color:'#c5c9df'},
 {name:'Tempest Broadside',description:'A cannon barrage (320 ground damage per target). 18s: troops move 25% faster and deal 40% more damage.',cost:0,strike:320,radius:305,air:false,duration:18,cooldown:95,movement:1.25,damage:1.4,color:'#ffba72'},
 {name:'Gilded Salvo',description:'A coordinated bombardment hits ground and air (400 damage per target). Heal troops for 15% of maximum HP; 20s: +35% damage and 25% resistance.',cost:0,strike:400,radius:345,air:true,duration:20,cooldown:105,heal:.15,damage:1.35,resist:.75,color:'#f3c765'}
];
// Shared progression is lifetime research earned; spending cannot rewind either side.
// The rival's points always equal 17/20 of the player's earned total.
const RIVAL_PROGRESSION_RATIO=17/20, RIVAL_MATURITY_POINTS=1600;
const RIVAL_UNLOCK={gather:0,camp:0,perch:30,trail:70,works:125,pike:200,glide:325,aerie:500};
const RIVAL_BUILDINGS={gather:'Nectar Pod',camp:'Hatch Pod',perch:'Spore Funnel',works:'Bark Warren',trail:'Thorn Nest',pike:'Prism Spire',glide:'Moth Crown',aerie:'Crystal Float'};
const RIVAL_TURRET_NAMES={repeater:'Spore Eye',ballista:'Briar Bastion',lobber:'Crystal Burst Pod'};
const RIVAL_TACTICS=[{name:'Sporeburst',description:'A burst of spores damages nearby enemies and speeds the colony.',cost:40,strike:35,radius:210,air:true,duration:11,cooldown:76,movement:1.25,damage:1.12,color:'#d997e7'}];
function stageName(i,era){return i===1?'Thornveil Colony':ERA_NAMES[era];}
function factionBuildingName(i,type,era){return i===1?(RIVAL_BUILDINGS[type]||'Colony pod'):getBuildingName(type,era);}
function factionTurretName(i,type,era){return i===1?(RIVAL_TURRET_NAMES[type]||'Colony turret'):mountName(type,era);}
function specialData(i,era){return i===1?RIVAL_TACTICS[era]:TACTICS[era];}
function playerProgression(s){return s.sides[0].progression||0;}
function rivalProgression(s){return playerProgression(s)*RIVAL_PROGRESSION_RATIO;}
function awardResearch(s,i,amount){
 if(i!==0||!Number.isFinite(amount)||amount<=0)return;
 const before=strengthGrowthKey(s),p=s.sides[0],q=s.sides[1];p.research+=amount;
 p.progression=playerProgression(s)+amount;
 q.research+=amount*RIVAL_PROGRESSION_RATIO;
 q.progression=rivalProgression(s);
 if(before!==strengthGrowthKey(s))refreshCombatStrength(s);
}
function rivalGrowth(s){return clamp(rivalProgression(s)/RIVAL_MATURITY_POINTS,0,1);}
function strengthGrowthKey(s){const g=rivalGrowth(s);return Math.round(g*20)*1000+Math.round(g*5)*100+Math.round(g*40);}
function rivalUnlocked(s,type){return Object.hasOwn(RIVAL_UNLOCK,type)&&rivalProgression(s)+1e-9>=RIVAL_UNLOCK[type];}
function rivalUpgradeAllowed(s,b){return rivalProgression(s)+1e-9>=Math.max(b.level===1?150:450,(RIVAL_UNLOCK[b.type]||0)+(b.level===1?60:150));}
const levels=()=>Object.fromEntries(TYPES.map(t=>[t,Object.fromEntries(TRACKS.map(k=>[k,1]))]));
const economy=()=>({yield:1,speed:1,health:1});
const TROOPS=[
 {guard:{name:'Branch Scrapper',hp:78,damage:13,range:27,rate:1.15,speed:38,cost:75},ranged:{name:'Seed Flinger',hp:48,damage:10,range:155,rate:1.5,speed:32,cost:85},heavy:{name:'Log Bruiser',hp:158,damage:25,range:34,rate:1.8,speed:27,cost:120},runner:{name:'Vine Runner',hp:56,damage:12,range:24,rate:.8,speed:64,cost:80},lancer:{name:'Spine Piker',hp:86,damage:20,range:54,rate:1.4,speed:33,cost:100},glider:{name:'Canopy Glider',hp:65,damage:16,range:125,rate:1.55,speed:48,cost:135},bomber:{name:'Nut Dropper',hp:105,damage:28,range:120,rate:2.3,speed:35,cost:168}},
 {guard:{name:'Crest Guard',hp:124,damage:20,range:34,rate:1.05,speed:40,cost:95},ranged:{name:'Reedbow Scout',hp:76,damage:17,range:175,rate:1.35,speed:35,cost:115},heavy:{name:'Totem Hauler',hp:225,damage:39,range:48,rate:1.65,speed:28,cost:150},runner:{name:'Trail Raider',hp:87,damage:18,range:28,rate:.75,speed:68,cost:100},lancer:{name:'Pike Sentinel',hp:130,damage:30,range:61,rate:1.3,speed:35,cost:125},glider:{name:'Woven Skycraft',hp:96,damage:24,range:145,rate:1.4,speed:51,cost:160},bomber:{name:'Banner Sky Barge',hp:154,damage:42,range:133,rate:2.2,speed:38,cost:210}},
 {guard:{name:'Flint Bulwark',hp:177,damage:30,range:37,rate:1.05,speed:42,cost:135},ranged:{name:'Quartz Slinger',hp:108,damage:26,range:195,rate:1.35,speed:36,cost:150},heavy:{name:'Boulder Breaker',hp:318,damage:58,range:50,rate:1.7,speed:29,cost:205},runner:{name:'Obsidian Streak',hp:122,damage:27,range:31,rate:.73,speed:73,cost:145},lancer:{name:'Shard Lancer',hp:182,damage:44,range:69,rate:1.3,speed:37,cost:170},glider:{name:'Cliff Sail',hp:137,damage:34,range:163,rate:1.42,speed:54,cost:215},bomber:{name:'Slate Wing',hp:215,damage:64,range:148,rate:2.1,speed:41,cost:287}},
 {guard:{name:'Deckblade',hp:395,damage:30,range:43,rate:.98,speed:44,cost:165},ranged:{name:'Deckshot',hp:340,damage:26,range:225,rate:1.18,speed:39,cost:180},heavy:{name:'Gun Carriage',hp:430,damage:36,range:102,rate:1.58,speed:30,cost:240},runner:{name:'Rigging Runner',hp:350,damage:28,range:37,rate:.67,speed:77,cost:210},lancer:{name:'Harpoon Team',hp:410,damage:33,range:110,rate:1.22,speed:39,cost:310},glider:{name:'Wind Skiff',hp:360,damage:29,range:182,rate:1.28,speed:59,cost:260},bomber:{name:'Cloud Corsair',hp:425,damage:36,range:170,rate:1.92,speed:44,cost:335}},
 {guard:{name:'Gilt Swordsman',range:47,rate:.93,speed:46,cost:198},ranged:{name:'Guild Marksman',range:242,rate:1.13,speed:41,cost:216},heavy:{name:'Siege Testudo',range:115,rate:1.5,speed:32,cost:288},runner:{name:'Rapier Duelist',range:40,rate:.64,speed:80,cost:1},lancer:{name:'Halberd Marshal',range:118,rate:1.18,speed:41,cost:1},glider:{name:'Clockwing Scout',range:199,rate:1.24,speed:62,cost:1},bomber:{name:'Bombard Kite',range:180,rate:1.84,speed:46,cost:1}}
];
// Premium specialist training: compare with the closest standard Tier 1 role.
for(const t of TROOPS){t.runner.cost=Math.round(t.guard.cost*1.35);t.lancer.cost=Math.round(t.heavy.cost*1.30);t.glider.cost=Math.round(t.ranged.cost*1.45);t.bomber.cost=Math.round(t.heavy.cost*1.4);}
// Player facilities have four independent training tracks. The rival retains three legacy tiers.
const BUILDING_MAX_LEVEL=5, RIVAL_MAX_LEVEL=3, HEALTH_PER_LEVEL=75,DAMAGE_PER_LEVEL=7;
const UPGRADE_TRACKS=['power','health','speed','respawn'];
const UPGRADE_LABELS={power:'Power',health:'Health',speed:'Speed',respawn:'Respawn Speed'};
const OLD_RIVAL_PRODUCTION_FACTOR=[1,.72,.52];
const PRODUCTION_FACTOR=[1,.76,.56,.40,.30], SPEED_FACTOR=[1,1.12,1.24,1.36,1.48];
const RIVAL_PRODUCTION_FACTOR=[1,.69,.46], RIVAL_SPEED_FACTOR=[1,1.05,1.10];
const uniformTraining=(l=1)=>Object.fromEntries(UPGRADE_TRACKS.map(k=>[k,clamp(l,1,BUILDING_MAX_LEVEL)]));
const validTraining=v=>!!v&&UPGRADE_TRACKS.every(k=>Number.isInteger(v[k])&&v[k]>=1&&v[k]<=BUILDING_MAX_LEVEL);
const trainingOf=b=>validTraining(b?.upgrades)?b.upgrades:uniformTraining(b?.level??1);
const trainingLevel=v=>Math.max(...UPGRADE_TRACKS.map(k=>v[k]));
const trainingCount=v=>UPGRADE_TRACKS.reduce((sum,k)=>sum+v[k]-1,0);
function trainValue(v,track){return validTraining(v)?v[track]:clamp(v??1,1,BUILDING_MAX_LEVEL);}
function playerTraining(p,type){const b=p.buildings.find(b=>b&&b.hp>0&&getBuildingData(b.type,p.era)?.role===type);return trainingOf(b);}
const PLAYER_BASE_ADVANTAGE=1.10, ERA_STRENGTH_FACTOR=1.20;
function playerStrengthMultiplier(era){return PLAYER_BASE_ADVANTAGE*Math.pow(ERA_STRENGTH_FACTOR,era);}
// Fixed, asymmetric species. Basic guards arrive first; specialist plants and crystals
// join the same army later. Every species grows gradually without changing its identity.
const RIVAL_TROOPS={
 guard:{name:'Cap Crawler',hp:345,damage:25,range:25,rate:1.03,speed:36},
 ranged:{name:'Spore Spitter',hp:295,damage:21,range:126,rate:1.04,speed:30},
 heavy:{name:'Bark Brute',hp:410,damage:31,range:36,rate:1.55,speed:24},
 runner:{name:'Thorn Wriggler',hp:280,damage:20,range:22,rate:.75,speed:70},
 lancer:{name:'Prism Quill',hp:365,damage:26,range:61,rate:1.45,speed:32},
 glider:{name:'Gloom Moth',hp:310,damage:22,range:118,rate:1.25,speed:55},
 bomber:{name:'Crystal Float',hp:380,damage:29,range:135,rate:2.05,speed:30}
};
// The static player catalog shows level-one starting stats; unitStats includes current rival growth.
for(let e=0;e<TROOPS.length;e++)for(const t of TYPES){TROOPS[e][t].hp=RIVAL_TROOPS[t].hp*playerStrengthMultiplier(e);TROOPS[e][t].damage=RIVAL_TROOPS[t].damage*playerStrengthMultiplier(e);}
const RIVAL_WORKER='Nectar Skitter';
const RIVAL_PRODUCTION={guard:.96,ranged:.92,heavy:1.14,runner:.78,lancer:1.05,glider:.92,bomber:1.08};
const PLAYABLE_ERAS=TROOPS.length, ERA_REQUIREMENTS=[{supply:1500,research:450,kills:12},{supply:3200,research:950,kills:36},{supply:5500,research:1200,kills:65},{supply:9000,research:1700,kills:100}];
function eraRequirement(era){return ERA_REQUIREMENTS[era]||null;}
const SPECIAL_COST_FRACTION=.25;
function specialCost(era){const r=eraRequirement(era)||eraRequirement(era-1);return r?Math.round(r.research*SPECIAL_COST_FRACTION):null;}
for(let e=0;e<TACTICS.length;e++)TACTICS[e].cost=specialCost(e);

function mountEraMultiplier(era){return 1+.5*era;}
function tacticModifier(p,key){return p&&p.signal>0?(specialData(p.id,p.activeSpecial)?.[key]??1):1;}

const RESEARCH_COST=ERA_REQUIREMENTS[0].research, ERA_COST=ERA_REQUIREMENTS[0].supply, ERA_KILLS=ERA_REQUIREMENTS[0].kills;
const MOUNT_COSTS=[85,145,220];
const MOUNT_WEAPONS={
 repeater:{names:['Seed Repeater','Reed Dart Rack','Flint Repeater'],cost:90,damage:12,range:270,rate:.78,description:'Rapid defense against ground and airborne attackers.'},
 ballista:{names:['Branch Ballista','Timber Bolt','Obsidian Bolt'],cost:155,damage:34,range:410,rate:2.1,description:'Long-range fire against ground targets.'},
 lobber:{names:['Bramble Lobber','Clay Sling','Basalt Mortar'],cost:190,damage:23,range:330,rate:2.6,splash:64,description:'Area damage against clustered ground attackers.'}
};
// Turrets are field defenses, not settlement plots. Each era has its own weapon catalog.
// Old mount tables above remain solely to calculate exact migration investments.
const TURRET_LIMIT=3, TURRET_FRACTION=.35, TURRET_GAP=80, TURRET_START=94;
const TURRETS=[
 {repeater:{name:'Seed Repeater',icon:'🌰',cost:175,damage:12,range:270,rate:.78,hp:400,air:true,desc:'Fast shots · ground and air'},ballista:{name:'Branch Ballista',icon:'🏹',cost:240,damage:34,range:410,rate:2.1,hp:470,desc:'Long-range ground bolts'},lobber:{name:'Bramble Lobber',icon:'🪨',cost:275,damage:23,range:330,rate:2.6,hp:450,splash:64,desc:'Ground splash damage'}},
 {repeater:{name:'Reed Dart Rack',icon:'🎯',cost:210,damage:19,range:295,rate:.72,hp:510,air:true,desc:'Quick darts · ground and air'},ballista:{name:'Timber Bolt',icon:'🏹',cost:290,damage:55,range:445,rate:1.95,hp:590,desc:'Piercing long-range ground shots'},lobber:{name:'Clay Sling',icon:'🏺',cost:330,damage:38,range:365,rate:2.45,hp:560,splash:78,desc:'Clay bursts · wider ground splash'}},
 {repeater:{name:'Flint Repeater',icon:'🎯',cost:250,damage:26,range:320,rate:.66,hp:650,air:true,desc:'Rapid flint shards · ground and air'},ballista:{name:'Obsidian Bolt',icon:'🏹',cost:345,damage:78,range:480,rate:1.85,hp:750,desc:'Heavy long-range ground bolts'},lobber:{name:'Basalt Mortar',icon:'🪨',cost:390,damage:54,range:400,rate:2.25,hp:710,splash:92,desc:'Basalt bursts · broad ground splash'}},
 {repeater:{name:'Swivel Gun',icon:'⚙',cost:295,damage:10,range:345,rate:.60,hp:3900,air:true,desc:'Rapid swivel shot · ground and air'},ballista:{name:'Long Nine',icon:'⚓',cost:405,damage:10,range:515,rate:1.06,hp:4000,desc:'Long-range cannon · ground targets'},lobber:{name:'Deck Mortar',icon:'💣',cost:455,damage:10,range:430,rate:1.35,hp:4000,splash:105,desc:'Arcing shell · broad ground splash'}},
 {repeater:{name:'Volley Organ',icon:'♜',cost:355,damage:150,range:374,rate:.50,hp:4680,air:true,desc:'Rapid multi-barrel fire · ground and air'},ballista:{name:'Bronze Culverin',icon:'✦',cost:486,damage:150,range:550,rate:.8833,hp:4800,desc:'Long-range ground cannon'},lobber:{name:'Gilded Bombard',icon:'●',cost:546,damage:150,range:465,rate:1.125,hp:4800,splash:126,desc:'Siege shells · broad ground splash'}}
];
const TURRET_HP_STEP=500, TURRET_DAMAGE=150;
// Constant shot damage: compound durability and sustained fire, not burst damage.
const fortScale=e=>ERA_STRENGTH_FACTOR**e;
for(const [e,row] of TURRETS.entries())for(const [j,t] of ['repeater','ballista','lobber'].entries()){
 const d=row[t]; d.hp=[3000,3300,3200][j]*fortScale(e);d.damage=TURRET_DAMAGE;d.rate=[.78,1.35,1.65][j]/fortScale(e);
}
function turretStats(type,era,level=1){const d=turretData(type,era);if(!d)return null;return{...d,hp:d.hp+TURRET_HP_STEP*fortScale(era)*(level-1),range:d.range+14*(level-1),rate:d.rate/Math.pow(1.09,level-1)};}
function turretData(type,era){return Object.hasOwn(TURRETS[era]||{},type)?TURRETS[era][type]:null;}
const RIVAL_TURRET_STRENGTH=1.5, RIVAL_TURRET_DAMAGE=TURRET_DAMAGE;
// Fortification health stays asymmetric; all direct turret shots have the same fixed damage.
function rivalHeavyHealth(s){return Math.max(unitStats(s,1,'heavy').hp,...active(s,1).filter(u=>u.type==='heavy').map(u=>u.maxHp));}
function playerTurretDamage(s){return TURRET_DAMAGE;}
function playerTurretStats(s,type,level=1){const d=turretStats(type,s.sides[0].era,level);return d?{...d,damage:playerTurretDamage(s)}:null;}
function rivalTurretStats(s,type){const d=turretStats(type,s.sides[0].era,1);return d?{...d,hp:d.hp*RIVAL_TURRET_STRENGTH,damage:RIVAL_TURRET_DAMAGE}:null;}
function installStartingRivalTurrets(s){
 const p=s.sides[1];p.mounts=['repeater','ballista','lobber'].map((type,j)=>{
  const d=rivalTurretStats(s,type);
  return{id:s.nextId++,type,x:worldX(1,[160,380,620][j]),side:1,level:1,shot:0,hp:d.hp,maxHp:d.hp,invested:0,fixed:true};
 });
}
function syncRivalTurrets(s){for(const m of s.sides[1].mounts){if(!m||m.hp<=0)continue;
 const ratio=clamp(m.hp/m.maxHp,0,1),d=rivalTurretStats(s,m.type);
 m.level=1;m.fixed=true;m.maxHp=d.hp;m.hp=d.hp*ratio;
}}
function turretBounds(i){const span=Math.abs(baseX(1-i)-baseX(i))*TURRET_FRACTION,near=worldX(i,TURRET_START),far=worldX(i,span);return{min:Math.min(near,far),max:Math.max(near,far),near,far};}
function turretCount(p){return p.mounts.filter(m=>m&&m.hp>0).length;}
function turretPlacement(s,i,type,x){if(i===1)return 'Rival fortifications cannot be placed or replaced.';const p=s.sides[i],d=turretData(type,p.era),b=turretBounds(i);if(s.result||!d)return 'Weapon unavailable.';if(turretCount(p)>=TURRET_LIMIT)return 'All three turret positions are occupied.';if(p.supply<d.cost)return 'Not enough supplies.';if(!Number.isFinite(x)||x<b.min||x>b.max)return 'Place inside your closest 35% of the battlefield.';if(p.mounts.some(m=>m&&m.hp>0&&Math.abs(m.x-x)<TURRET_GAP))return 'Too close to another turret.';return '';}
function placeTurret(s,i,type,x){if(turretPlacement(s,i,type,x))return false;const p=s.sides[i],d=turretData(type,p.era),slot=p.mounts.findIndex(m=>!m||m.hp<=0);if(slot<0)return false;p.supply-=d.cost;p.mounts[slot]={id:s.nextId++,type,x,side:i,level:1,shot:0,hp:d.hp,maxHp:d.hp,invested:d.cost};if(i===0){s.stats.mounts=(s.stats.mounts||0)+1;event(s,d.name+' deployed.');}return true;}
function turretUpgradeCost(m,era){const d=m&&turretData(m.type,era);return d?Math.round(d.cost*(.7+.45*m.level)):Infinity;}
function upgradeTurret(s,i,slot){if(i===1)return false;const p=s.sides[i],m=p.mounts[slot],cost=turretUpgradeCost(m,p.era);if(s.result||!m||m.hp<=0||m.level>=3||p.supply<cost)return false;p.supply-=cost;m.invested+=cost;m.level++;const gain=TURRET_HP_STEP*fortScale(p.era);m.maxHp+=gain;m.hp=Math.min(m.maxHp,m.hp+gain);if(i===0){s.stats.upgraded++;event(s,turretData(m.type,p.era).name+' upgraded.');}return true;}
function turretSellValue(m){return m&&m.hp>0?Math.floor(m.invested*.6*clamp(m.hp/m.maxHp,0,1)):0;}
function sellTurret(s,i,slot,id){if(i===1)return false;const p=s.sides[i],m=p.mounts[slot];if(s.result||!m||m.hp<=0||(id!==undefined&&id!==m.id))return false;const refund=turretSellValue(m);p.supply+=refund;p.mounts[slot]=null;if(i===0)event(s,turretData(m.type,p.era).name+' sold for '+refund+' supplies.');return true;}
function canSpecial(s,i,era){const p=s.sides[i],a=specialData(i,era);return !!(!s.result&&Number.isInteger(era)&&era>=0&&era<=(i===1?0:p.era)&&a&&p.specialCooldowns[era]<=0&&p.research>=a.cost);}
// Preview and cast share the exact targeting rule, including air eligibility and damage resistance.
function specialTargets(s,i,a){const targets=active(s,1-i).filter(u=>a.air||!isAir(u.type)).sort((u,v)=>Math.abs(u.x-baseX(i))-Math.abs(v.x-baseX(i)));const centre=targets[0]?.x;return {centre,targets:centre===undefined?[]:targets.filter(u=>Math.abs(u.x-centre)<=a.radius)};}
function specialPreview(s,i,era){
 const p=s.sides[i],a=specialData(i,era);if(!a||!Number.isInteger(era)||era<0||era>(i===1?0:p.era))return null;
 const {centre,targets}=specialTargets(s,i,a),army=active(s,i),mult=tacticModifier(s.sides[1-i],'resist');
 const direct=targets.reduce((n,u)=>n+Math.min(u.hp,a.strike*mult),0),kills=targets.filter(u=>u.hp<=a.strike*mult).length;
 const heal=a.heal?army.reduce((n,u)=>n+Math.min(Math.max(0,u.maxHp-u.hp),u.maxHp*a.heal),0):0;
 const engaged=centre===undefined?0:army.filter(u=>Math.abs(u.x-centre)<=a.radius+Math.max(100,u.range||0)).length;
 return{centre,targets:targets.length,direct,kills,heal,army:army.length,engaged,cost:a.cost,researchAfter:p.research-a.cost,refund:i===0?3.5*kills:0,overwrites:p.signal>0?p.activeSpecial:null};
}
function useSpecial(s,i,era){
 if(!canSpecial(s,i,era))return false;const p=s.sides[i],a=specialData(i,era),{centre,targets}=specialTargets(s,i,a);
 p.research-=a.cost;p.specialCooldowns[era]=a.cooldown;p.activeSpecial=era;p.signal=a.duration;
 let heal=0,direct=0,kills=0,hitCount=0;
 if(a.heal)for(const u of active(s,i)){const before=u.hp;u.hp=Math.min(u.maxHp,u.hp+u.maxHp*a.heal);heal+=u.hp-before;}
 if(centre!==undefined){for(const u of targets){if(u.hp<=0)continue;const damage=Math.min(u.hp,a.strike*tacticModifier(s.sides[1-i],'resist'));hit(s,{side:i,x:centre},u,a.strike,'special');hitCount++;direct+=damage;if(u.hp<=0)kills++;}
  s.effects.push({kind:'specialZone',x:centre,fromX:centre,radius:a.radius,era,life:1.3,total:1.3,side:i});}
 if(i===0)p.lastSpecialResult={name:a.name,era,time:s.time,cost:a.cost,targets:hitCount,direct,kills,heal};
 const results=[hitCount?Math.round(direct)+' enemy HP · '+hitCount+' hit': 'No eligible enemy troops',kills?kills+' defeated':'',heal?Math.round(heal)+' HP restored':'',a.duration+'s bonus'].filter(Boolean).join(' · ');
 event(s,(i===0?'':'Rival ')+a.name+' — '+results,i);return true;
}
function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
function side(id,initial){return{id,era:0,supply:initial,research:0,progression:0,hp:BASE_HP,buildings:Array(PLOTS).fill(null),mounts:Array(3).fill(null),transition:0,target:0,kills:0,gathered:0,signal:0,activeSpecial:null,specialCooldowns:Array(PLAYABLE_ERAS).fill(0),nextWorker:0,unitCounter:0,aiTimer:1,lastSwap:0};}
function create(difficulty='Normal',seed=1234567){
 difficulty=difficultyName(difficulty);
 const s={version:VERSION,fortScaleVersion:1,battleId:seed>>>0,seed:seed>>>0,time:0,result:null,difficulty:DIFFICULTY[difficulty]?difficulty:'Normal',sides:[side(0,250),side(1,225)],units:[],workers:[],nextId:1,events:[],effects:[],stats:{built:0,upgraded:0,advances:0,mounts:0,sold:0}};
 installStartingRivalTurrets(s);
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
// The permanent loss of fortifications reallocates rival defenders to troop reinforcement, not new turrets.
function lostRivalTurrets(s){return 3-turretCount(s.sides[1]);}
function cap(s,i){const p=s.sides[i];return i===1?13+Math.floor(rivalGrowth(s)*DIFFICULTY[s.difficulty].rivalCap)+lostRivalTurrets(s):13+p.era*3+p.buildings.reduce((n,b)=>n+(b&&b.hp>0&&b.type!=='gather'&&b.type!=='giant'?(trainingOf(b).respawn>=3?1:0):0),0);}
function gatherTraining(p){const bs=p.buildings.filter(b=>b&&b.type==='gather'&&b.hp>0).map(trainingOf);return Object.fromEntries(UPGRADE_TRACKS.map(k=>[k,Math.max(1,...bs.map(tr=>tr[k]))]));}
function workerGoal(s,i){return Math.min(8,1+s.sides[i].buildings.filter(b=>b&&b.type==='gather'&&b.hp>0).reduce((n,b)=>n+2*(i===0?trainingOf(b).respawn:b.level),0));}
function gatherLevel(p){return Math.max(1,...p.buildings.filter(b=>b&&b.hp>0&&b.type==='gather').map(b=>b.level));}
function gatherStats(s,i,level=i===0?gatherTraining(s.sides[i]):gatherLevel(s.sides[i])){
 const base=Math.round(280+40*rivalGrowth(s));
 if(i===1){const l=clamp(level,1,3);return{level:l,hp:base+75*(l-1),speed:68*(1+.12*(l-1)),yieldMultiplier:1+.20*(l-1),respawn:7};}
 const tr=validTraining(level)?level:uniformTraining(level);return{level:trainingLevel(tr),hp:base*(1+.35*(tr.health-1))*playerStrengthMultiplier(s.sides[0].era),speed:68*SPEED_FACTOR[tr.speed-1],yieldMultiplier:1+.25*(tr.power-1),respawn:7*PRODUCTION_FACTOR[tr.respawn-1]};
}
function applyWorkerStats(s,i){const d=gatherStats(s,i);for(const w of s.workers.filter(w=>w.side===i&&w.hp>0)){const ratio=clamp(w.hp/w.maxHp,0,1);w.maxHp=d.hp;w.hp=d.hp*ratio;}}
function addWorker(s,i,delay=0){const d=gatherStats(s,i);s.workers.push({id:s.nextId++,side:i,x:baseX(i),hp:d.hp,maxHp:d.hp,target:s.sides[i].target,mode:'out',wait:delay,phase:rand(s)*6.28});}
function getBuildCost(type,era=0){return getBuildingData(type,era)?.cost??Infinity;}
function getBuildingUpgradeCost(b,era=0,track){
 if(!b)return Infinity;
 if(track===undefined)return Math.round(getBuildCost(b.type,era)*(.75+b.level*.35));
 if(!UPGRADE_TRACKS.includes(track))return Infinity;
 const l=trainingOf(b)[track];if(l>=BUILDING_MAX_LEVEL)return Infinity;
 return Math.max(1,Math.round(getBuildCost(b.type,era)*(.52+.18*(l-1)+.10*(l-1)**2)));
}
function investmentAtLevel(type,level,legacy=false,era=0){const base=legacy?(LEGACY_BUILD_COST[type]??getBuildCost(type,era)):getBuildCost(type,era);let total=base;for(let l=1;l<level;l++)total+=Math.round(base*(.75+l*.35));return total;}
function hasBuilding(p,type){return p.buildings.some(b=>b&&b.type===type&&b.hp>0);}
function canBuildType(s,i,type){if(type==='giant'&&(i!==0||s.sides[0].era>=PLAYABLE_ERAS))return false;return !s.result&&!!getBuildingData(type,s.sides[i].era)&&!hasBuilding(s.sides[i],type)&&(i===0||rivalUnlocked(s,type));}
function occupied(p){return p.buildings.filter(b=>b&&b.hp>0).length;}
function canBuildPlot(s,i,slot){const p=s.sides[i];return !s.result&&Number.isInteger(slot)&&slot>=0&&slot<PLOTS&&!p.buildings[slot]&&occupied(p)<PLOTS;}
function compactPlots(s,i){const p=s.sides[i];if(p.buildings.length<=PLOTS||p.buildings.filter(Boolean).length>PLOTS)return;const next=p.buildings.slice(0,PLOTS);for(const b of p.buildings.slice(PLOTS)){if(!b)continue;const j=next.findIndex(v=>!v);next[j]=b;b.x=slotX(i,j,b.type);}p.buildings=next;}
function sellValue(b){if(!b||b.hp<=0)return 0;const total=Number.isFinite(b.invested)?b.invested:investmentAtLevel(b.type,b.level,false,b.era??0);return Math.floor(total*.6*clamp(b.hp/b.maxHp,0,1));}
function sellBuilding(s,i,slot,expectedId){const p=s.sides[i],b=p.buildings[slot];if(s.result||!b||b.hp<=0||(expectedId!==undefined&&b.id!==expectedId))return false;const refund=sellValue(b);p.supply+=refund;p.buildings[slot]=null;if(b.type==='gather')applyWorkerStats(s,i);compactPlots(s,i);if(i===0){s.stats.sold=(s.stats.sold||0)+1;event(s,getBuildingName(b.type,p.era)+' sold for '+refund+' supplies.');}return true;}
function build(s,i,slot,type){let p=s.sides[i],d=getBuildingData(type,p.era);if(!d||!canBuildType(s,i,type)||!canBuildPlot(s,i,slot)||p.supply<d.cost)return false;p.supply-=d.cost;p.buildings[slot]={id:s.nextId++,x:slotX(i,slot,type),type,level:1,invested:d.cost,progress:d.period?d.period*.45:0,enabled:true,hp:360+70*p.era,maxHp:360+70*p.era,shot:0};if(i===0)p.buildings[slot].upgrades=uniformTraining();if(i===0){s.stats.built++;event(s,getBuildingName(type,p.era)+' constructed.');}return true;}
function nextBuildPlot(s,i){return s.sides[i].buildings.findIndex((b,j)=>canBuildPlot(s,i,j));}
function buildNext(s,i,type){const slot=nextBuildPlot(s,i);return slot>=0&&build(s,i,slot,type);}
function unitStats(s,i,type,level,era=s.sides[i].era){
 const p=s.sides[i],growth=rivalGrowth(s);
 if(i===0){
  const tr=level===undefined?playerTraining(p,type):validTraining(level)?level:uniformTraining(level),l=trainingLevel(tr),mult=playerStrengthMultiplier(era);
  const power=1+.30*(tr.power-1),health=1+.35*(tr.health-1),speed=SPEED_FACTOR[tr.speed-1];
  if(type==='giant'){const d=GIANT_CATALOG[era];if(!d)return null;return {...d,level:l,upgrades:{...tr},hp:3000*(Math.round(410+growth*20)/410)*mult*health,damage:180*(Math.round(31+growth*5)/31)*mult*power,speed:d.speed*speed};}
  const d=TROOPS[era]?.[type],ref=RIVAL_TROOPS[type];if(!d||!ref)return null;
  return {...d,level:l,upgrades:{...tr},hp:Math.round(ref.hp+growth*20)*mult*health,damage:Math.round(ref.damage+growth*5)*mult*power,speed:d.speed*speed};
 }
 const d=RIVAL_TROOPS[type];if(!d)return null;
 const l=clamp(level??Math.max(1,...p.buildings.filter(b=>b&&b.hp>0&&getBuildingData(b.type,p.era)?.role===type).map(b=>b.level)),1,3);
 return {...d,level:l,hp:Math.round(d.hp+HEALTH_PER_LEVEL*(l-1)+growth*20),damage:Math.round(d.damage+DAMAGE_PER_LEVEL*(l-1)+growth*5),speed:d.speed*RIVAL_SPEED_FACTOR[l-1]*(1+growth*.08),range:d.range*(1+growth*.18),rate:d.rate*(1-growth*.08)};
}
function applyUnitStats(s,u,level){const d=unitStats(s,u.side,u.type,level,u.era);if(!d)return false;const ratio=clamp(u.hp/u.maxHp,0,1);u.level=d.level;if(u.side===0)u.upgrades=d.upgrades;u.maxHp=d.hp;u.hp=d.hp*ratio;u.damage=d.damage;u.speed=d.speed;u.range=d.range;u.rate=d.rate;return true;}
function refreshCombatStrength(s){
 for(const u of s.units){if(u.hp<=0||!Number.isFinite(u.maxHp)||u.maxHp<=0)continue;const d=unitStats(s,u.side,u.type,u.side===0?trainingOf(u):(u.level??1),u.era);if(!d)continue;const ratio=clamp(u.hp/u.maxHp,0,1);u.maxHp=d.hp;u.hp=d.hp*ratio;u.damage=d.damage;}
 for(let i=0;i<2;i++)applyWorkerStats(s,i);
}
function upgradeBuilding(s,i,slot,track){
 const p=s.sides[i],b=p.buildings[slot];if(s.result||!b||b.hp<=0)return false;
 const tr=i===0?trainingOf(b):null;
 if(i===0?(!UPGRADE_TRACKS.includes(track)||tr[track]>=BUILDING_MAX_LEVEL):(b.level>=RIVAL_MAX_LEVEL||!rivalUpgradeAllowed(s,b)))return false;
 const cost=getBuildingUpgradeCost(b,p.era,i===0?track:undefined);if(p.supply<cost)return false;
 const prevPeriod=b.type==='gather'?0:productionPeriod(s,i,b),priorWorker=b.type==='gather'?gatherStats(s,i).respawn:0,oldLevel=b.level;
 p.supply-=cost;b.invested=(Number.isFinite(b.invested)?b.invested:investmentAtLevel(b.type,b.level,false,p.era))+cost;
 if(i===0){b.upgrades={...tr,[track]:tr[track]+1};b.level=trainingLevel(b.upgrades);}else b.level++;
 const added=170*(b.level-oldLevel);b.maxHp+=added;b.hp=Math.min(b.maxHp,b.hp+added);
 if(b.type==='gather'){applyWorkerStats(s,i);p.nextWorker=Math.min(gatherStats(s,i).respawn,Math.max(0,p.nextWorker)*gatherStats(s,i).respawn/priorWorker);}else{const period=productionPeriod(s,i,b);b.progress=Math.min(period,b.progress*period/prevPeriod);for(const u of active(s,i).filter(u=>u.origin===b.id))applyUnitStats(s,u,i===0?b.upgrades:b.level);}
 if(i===0){s.stats.upgraded++;event(s,getBuildingName(b.type,p.era)+' · '+UPGRADE_LABELS[track]+' Lv '+b.upgrades[track]+'.');}return true;
}
function productionPeriod(s,i,b,level=i===0?trainingOf(b):b.level){const d=getBuildingData(b.type,s.sides[i].era);return d?.role?d.period*(i===0?PRODUCTION_FACTOR[trainValue(level,'respawn')-1]:RIVAL_PRODUCTION_FACTOR[clamp(level,1,3)-1]*DIFFICULTY[s.difficulty].production*(RIVAL_PRODUCTION[d.role]||1)*(1-rivalGrowth(s)*.17)*(1-lostRivalTurrets(s)*.05)):0;}
function canTarget(a,b){return !isAir(b.type)||a.type==='ranged'||a.type==='glider';}
function counterMultiplier(a,b,era){if(a==='ranged'&&isAir(b))return 1.7;if(a==='runner'&&b==='ranged')return era===0?1.8:1.65;if(a==='lancer'&&b==='giant')return 2.5;if(a==='lancer'&&b==='heavy')return era===1||era>=3?1.9:1.75;if(a==='glider'&&era>=2&&isAir(b))return era>=3?1.35:1.25;return 1;}
function attackMultiplier(u,target,isHQ=false){const turret=target.invested!==undefined&&target.side!==undefined;return (u.side===0&&turret&&(u.type==='heavy'||u.type==='bomber')?2:1)*(u.type==='giant'&&(isHQ||target.fixed||target.invested!==undefined&&target.side!==undefined)?1.5:1)*counterMultiplier(u.type,target.type,u.era)*(u.type==='bomber'&&isHQ?([1.30,1.35,1.45,1.50,1.55][u.era]??1.30):1);}
function targetScore(u,v,d){return d/u.range-(counterMultiplier(u.type,v.type,u.era)>1?.56:0);}
function setTarget(s,i,target){if(s.result||!Number.isInteger(target)||target<0||target>=NODES.length)return false;s.sides[i].target=target;if(i===0)event(s,'Foragers routed to '+NODES[target].name+'.');return true;}
function canEvolve(s,i){const p=s.sides[i],r=eraRequirement(p.era);return !!(i===0&&!s.result&&r&&p.transition<=0&&p.supply>=r.supply&&p.research>=r.research&&p.kills>=r.kills);}
// Evolution liquidates the old troop roster and all six production plots atomically.
// The supply requirement is checked before the sale, and ordinary resale rules apply.
function evolutionPreview(s,i){
 const p=s.sides[i],r=eraRequirement(p.era),b=p.buildings.filter(v=>v&&v.hp>0);
 if(i===1)return{sold:0,refund:0,troops:0,workers:0,afterSupply:Math.floor(p.supply)};
 const refund=b.reduce((sum,v)=>sum+sellValue(v),0);
 return{sold:b.length,refund,troops:active(s,i).length,workers:s.workers.filter(w=>w.side===i&&w.hp>0).length,afterSupply:r?Math.floor(p.supply-r.supply+refund):Math.floor(p.supply)};
}
function evolve(s,i){
 const p=s.sides[i],r=eraRequirement(p.era);if(!canEvolve(s,i))return false;
 const sale=evolutionPreview(s,i);
 p.supply=p.supply-r.supply+sale.refund;p.research-=r.research;
 p.buildings=Array(PLOTS).fill(null);
 // Removal is not a combat defeat; it awards no kills, research, or loot to the rival.
 s.units=s.units.filter(u=>u.side!==i);s.workers=s.workers.filter(w=>w.side!==i);
 p.nextWorker=0;p.era++;p.transition=TRANSITION_SECONDS;
 p.lastEvolution={era:p.era,refund:sale.refund,sold:sale.sold,troops:sale.troops,workers:sale.workers,time:s.time};
 // Field turrets remain active in their positions, independent of the production settlement.
 for(const m of p.mounts){if(!m||m.hp<=0)continue;const next=turretData(m.type,p.era);const delta=Math.max(0,turretStats(m.type,p.era,m.level).hp-m.maxHp);m.maxHp+=delta;m.hp=Math.min(m.maxHp,m.hp+delta);}
 syncRivalTurrets(s);
 p.hp=Math.min(BASE_HP,p.hp+340);
 if(i===0){s.stats.advances++;s.stats.sold=(s.stats.sold||0)+sale.sold;event(s,ERA_NAMES[p.era].toUpperCase()+' ERA — '+sale.sold+' buildings sold for '+sale.refund+' supplies. Army reset; rebuild!');}
 
 return true;
}
function useSignal(s,i){return useSpecial(s,i,s.sides[i].era);}
function mountName(type,era){return turretData(type,era)?.name||'Empty position';}
function toggle(s,i,slot){let b=s.sides[i].buildings[slot];if(!b||!getBuildingData(b.type,s.sides[i].era)?.role||s.result)return false;b.enabled=!b.enabled;return true;}
function spawn(s,i,b){const p=s.sides[i],t=getBuildingData(b.type,p.era).role,d=unitStats(s,i,t,i===0?trainingOf(b):b.level);s.units.push({id:s.nextId++,origin:b.id,side:i,era:p.era,type:t,level:b.level,...(i===0?{upgrades:d.upgrades}:{}),x:Number.isFinite(b.x)?b.x:worldX(i,-115),hp:d.hp,maxHp:d.hp,damage:d.damage,range:d.range,rate:d.rate,speed:d.speed,shot:rand(s)*.25,phase:rand(s)*6.28,lane:Math.floor(rand(s)*3),attacking:false});}
function hit(s,attacker,target,amount,kind='strike'){if(target.hp<=0)return;if(PLAYER_TYPES.includes(target.type))amount*=tacticModifier(s.sides[target.side],'resist');else if(target===s.sides[target.id])amount*=tacticModifier(target,'hqResist');target.hp-=amount;if(kind!=='worker'&&kind!=='special'&&s.effects.length<90){const life=kind==='strike'?.22:.42;s.effects.push({x:target.x??baseX(target.id),fromX:attacker.x??baseX(attacker.side),side:attacker.side,life,total:life,kind,targetAir:isAir(target.type),sourceAir:isAir(attacker.type),sourceHeavyAir:attacker.type==='bomber',targetHeavyAir:target.type==='bomber',targetTower:target.invested!==undefined&&target.side!==undefined,sourceTower:!!attacker.tower});}if(target.hp<=0){target.hp=0;if(target.type&&PLAYER_TYPES.includes(target.type)){s.sides[attacker.side].kills++;awardResearch(s,attacker.side,3.5);s.sides[attacker.side].supply+=7;}}}
function ai(s){
 const p=s.sides[1];if(s.result)return;
 const threat=s.units.some(u=>u.side===0&&Math.abs(u.x-baseX(1))<430);
 
 const count=t=>p.buildings.filter(b=>b&&b.type===t).length, empty=p.buildings.findIndex((b,j)=>canBuildPlot(s,1,j));
 if(p.target===0&&s.time>95&&!threat)p.target=1;
 if(threat)p.target=0;else if(s.time>250&&active(s,1).length>6)p.target=2;
 const enemyMix=Object.fromEntries(TYPES.map(t=>[t,active(s,0).filter(u=>u.type===t).length]));
 let order=threat?['perch','camp','gather','trail','works','pike','glide','aerie']:['gather','camp','perch','trail','works','pike','glide','aerie'];
 const airThreat=enemyMix.glider+enemyMix.bomber;
 if(airThreat>1&&!count('perch'))order.unshift('perch');
 const giantThreat=active(s,0).some(u=>u.type==='giant');
 if((enemyMix.heavy>2||giantThreat)&&!count('pike'))order.unshift('pike');
 if(enemyMix.ranged>2&&!count('trail'))order.unshift('trail');
 
 if(empty>=0)for(const t of order){if(!count(t)&&p.supply>=getBuildCost(t,p.era)&&build(s,1,empty,t))return;}
 if(empty<0&&occupied(p)===PLOTS&&s.time-p.lastSwap>85&&p.supply>160){
  const counter=airThreat>=2&&!count('perch')&&rivalUnlocked(s,'perch')?'perch':(enemyMix.heavy>=3||giantThreat)&&!count('pike')&&rivalUnlocked(s,'pike')?'pike':enemyMix.ranged>=3&&!count('trail')&&rivalUnlocked(s,'trail')?'trail':null;
  const newcomer=counter||(['glide','aerie'].find(t=>rivalUnlocked(s,t)&&!count(t))||null);
  if(newcomer){
   const candidates=counter?['camp','works','aerie','glide','trail','pike']:['camp','trail','pike','works'];
   const replace=candidates.map(t=>p.buildings.findIndex(b=>b&&b.type===t&&t!==newcomer&&!(t==='pike'&&(enemyMix.heavy>=3||giantThreat))&&!(t==='trail'&&enemyMix.ranged>=3))).find(j=>j>=0)??-1;
   if(replace>=0&&p.supply+sellValue(p.buildings[replace])>=getBuildCost(newcomer,p.era)&&sellBuilding(s,1,replace)){if(build(s,1,replace,newcomer)){p.lastSwap=s.time;return;}}
  }
 }
 if(threat&&active(s,1).length>3&&rivalProgression(s)>=150&&canSpecial(s,1,0))useSpecial(s,1,0);
 if(p.supply>185&&!threat){const g=p.buildings.findIndex(b=>b&&b.type==='gather'&&b.level<3);if(g>=0&&upgradeBuilding(s,1,g))return;}
 if(p.supply>145){const roles=[...(airThreat>0?['ranged','glider']:[]),...(enemyMix.heavy>1||giantThreat?['lancer']:[]),...(enemyMix.ranged>1?['runner']:[]),...TYPES];for(const t of roles){const j=p.buildings.findIndex(b=>b&&b.level<3&&getBuildingData(b.type,p.era)?.role===t);if(j>=0&&upgradeBuilding(s,1,j))return;}}

}
function playerIncome(s){return s.sides[0].era===0?DIFFICULTY[s.difficulty].playerIncome:({Easy:.87,Normal:.415,Hard:.28,Extreme:.205})[s.difficulty];}
function step(s,dt){
 if(!Number.isFinite(dt)||dt<=0||s.result)return;
 dt=Math.min(dt,.2);s.time+=dt;awardResearch(s,0,dt*.50);
 const dd=DIFFICULTY[s.difficulty];
 for(let i=0;i<2;i++){
  const p=s.sides[i],factor=i===1?dd.income:playerIncome(s);
  p.supply+=dt*.42*factor*(i===1?1+rivalGrowth(s)*.15:1);
  p.transition=Math.max(0,p.transition-dt);p.signal=Math.max(0,p.signal-dt);if(!p.signal)p.activeSpecial=null;p.specialCooldowns=p.specialCooldowns.map(v=>Math.max(0,v-dt));
  const alive=s.workers.filter(w=>w.side===i&&w.hp>0).length;
  p.nextWorker-=dt;if(p.transition<=0&&alive<workerGoal(s,i)&&p.nextWorker<=0){addWorker(s,i);p.nextWorker=gatherStats(s,i).respawn;}
  for(let j=0;j<p.buildings.length;j++){
   const b=p.buildings[j];if(!b)continue;
   if(b.hp<=0){p.buildings[j]=null;if(b.type==='gather')applyWorkerStats(s,i);if(i===0)event(s,'A structure has fallen. Rebuild at the empty plot.');continue;}
   const d=getBuildingData(b.type,p.era);
   if(d.role&&b.enabled&&p.transition<=0){
    const period=productionPeriod(s,i,b);
    if(d.role==='giant'&&active(s,i).some(u=>u.type==='giant'))b.progress=0;else b.progress=Math.min(period,b.progress+dt);
    const from=s.units.reduce((sum,u)=>sum+(u.origin===b.id&&u.hp>0?1:0),0);
    if(b.progress>=period){
     const army=active(s,i),giantAlive=i===0&&army.some(u=>u.type==='giant');
     const waitingForGiant=i===0&&!giantAlive&&p.buildings.some(v=>v&&v.hp>0&&v.type==='giant'&&v.enabled);
     const allowed=d.role==='giant'?!giantAlive&&army.length<cap(s,i):army.length<cap(s,i)-(waitingForGiant?1:0)&&from<d.localCap+(i===0?trainingOf(b).respawn:b.level+(rivalGrowth(s)>=.60?1:0)+(rivalGrowth(s)>=.90?1:0)+(lostRivalTurrets(s)>=2?1:0))-1;
     if(allowed){
      spawn(s,i,b);b.progress=0;
      if(d.role==='giant')event(s,GIANT_CATALOG[p.era].name+' has entered the battlefield.');
     }
    }
   }

  }
  compactPlots(s,i);
  // Field turrets operate independently of troop production.
  for(const m of p.mounts){
   if(!m||m.hp<=0)continue;m.shot-=dt;if(m.shot>0)continue;
   const d=i===1?rivalTurretStats(s,m.type):playerTurretStats(s,m.type,m.level),x=m.x;
   const nearby=active(s,1-i).filter(u=>(d.air||!isAir(u.type))&&Math.abs(u.x-x)<=d.range).sort((a,b)=>Math.abs(a.x-x)-Math.abs(b.x-x));
   const u=nearby[0];if(!u){m.shot=0;continue;}
   const amount=TURRET_DAMAGE;
   hit(s,{side:i,x,tower:true},u,amount,m.type==='lobber'?'blast':'bolt');
   if(d.splash)for(const v of nearby.slice(1))if(Math.abs(v.x-u.x)<=d.splash)hit(s,{side:i,x,tower:true},v,amount*.58,'blast');
   m.shot=d.rate+Math.max(-dt,m.shot);
  }
 }
 for(const w of s.workers){if(w.hp<=0)continue;const p=s.sides[w.side],g=gatherStats(s,w.side),dir=w.side===0?1:-1;w.wait=Math.max(0,w.wait-dt);if(w.wait>0)continue;
  if(w.mode==='out'){let x=worldX(w.side,NODES[w.target].distance);w.x+=dir*g.speed*dt;if((w.x-x)*dir>=0){w.x=x;w.mode='back';w.wait=1.1;}}
  else {let x=baseX(w.side);w.x-=dir*g.speed*dt;if((w.x-x)*dir<=0){w.x=x;let reward=NODES[w.target].yield*g.yieldMultiplier*(w.side===1?dd.income:playerIncome(s));p.supply+=reward;p.gathered+=reward;awardResearch(s,w.side,.55);if(s.workers.filter(v=>v.side===w.side&&v.hp>0).length>workerGoal(s,w.side)){w.hp=0;continue;}w.mode='out';w.target=p.target;w.wait=.75;}}
 }
 const alive=[active(s,0),active(s,1)];
 for(const u of s.units){if(u.hp<=0)continue;let p=s.sides[u.side],enemy=s.sides[1-u.side],dir=u.side===0?1:-1;u.shot=Math.max(0,u.shot-dt);u.attacking=false;let near=null,dist=Infinity;
  for(const v of alive[1-u.side])if(v.hp>0&&canTarget(u,v)){let d=Math.abs(v.x-u.x);if(d<dist){dist=d;near=v;}}
  let target=null,best=Infinity;for(const v of alive[1-u.side])if(v.hp>0&&canTarget(u,v)){const d=Math.abs(v.x-u.x);if(d<=u.range){const score=targetScore(u,v,d);if(score<best){best=score;target=v;}}}
  if(!target||(u.side===0&&(u.type==='heavy'||u.type==='bomber'||u.type==='giant'))){const turret=enemy.mounts.filter(m=>m&&m.hp>0).sort((a,b)=>Math.abs(a.x-u.x)-Math.abs(b.x-u.x))[0];if(turret&&Math.abs(turret.x-u.x)<=u.range+28)target=turret;}
  if(!target&&dist>u.range+25){for(const w of s.workers)if(w.side!==u.side&&w.hp>0&&Math.abs(w.x-u.x)<u.range*.9){target=w;break;}}
  const baseDistance=Math.abs(baseX(1-u.side)-u.x);
  if(!target&&baseDistance<=u.range+28&&dist>u.range+20)target=enemy;
  if(target){u.attacking=true;if(u.shot<=0){hit(s,u,target,u.damage*attackMultiplier(u,target,target===enemy)*(u.type==='heavy'&&(target===enemy)?1.35:1)*tacticModifier(p,'damage')*(u.side===1?dd.damage:1),target.mode?'worker':u.side===0&&u.era>=3&&u.type==='heavy'?'blast':(u.type==='ranged'||isAir(u.type)||u.side===0&&u.era>=3&&u.type==='lancer')?'bolt':'strike');u.shot=u.rate;}}
  else {
   let stop=near&&dist<Math.max(13,u.range*.75);
   if(!stop){u.x=clamp(u.x+dir*u.speed*tacticModifier(p,'movement')*dt,18,W-18);}
  }
 }
 for(const p of s.sides)for(let j=0;j<p.mounts.length;j++)if(p.mounts[j]&&p.mounts[j].hp<=0){if(p.id===0)event(s,'A turret has been destroyed. Its position is available.');else event(s,'Rival fortification destroyed permanently ('+(3-turretCount(p))+'/3).');p.mounts[j]=null;}
 s.units=s.units.filter(u=>u.hp>0);s.workers=s.workers.filter(w=>w.hp>0);
 for(const e of s.effects)e.life-=dt;s.effects=s.effects.filter(e=>e.life>0);
 if(s.sides[0].hp<=0||s.sides[1].hp<=0){s.result=s.sides[0].hp<=0?'defeat':'victory';event(s,s.result==='victory'?'VICTORY — the rival headquarters has fallen.':'DEFEAT — your headquarters has fallen.');}
 const p=s.sides[1];p.aiTimer-=dt;if(p.aiTimer<=0){ai(s);p.aiTimer=4+rand(s)*2;}
}
function snapshot(s){return JSON.stringify({...s,effects:[]});}
function restore(raw){try{
 const s=typeof raw==='string'?JSON.parse(raw):JSON.parse(JSON.stringify(raw));
 if(s)s.difficulty=difficultyName(s.difficulty);
 if(!s||![1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,VERSION].includes(s.version)||!Array.isArray(s.sides)||s.sides.length!==2||!Array.isArray(s.units)||!Array.isArray(s.workers)||!Number.isFinite(s.time)||!DIFFICULTY[s.difficulty]||!s.sides.every(p=>Number.isFinite(p.hp)&&Number.isFinite(p.supply)&&Number.isFinite(p.research)&&Number.isInteger(p.era)&&p.era>=0&&p.era<(s.version<5?2:s.version<11?3:s.version<16?4:PLAYABLE_ERAS)&&Array.isArray(p.buildings)&&(s.version<3?p.buildings.length===8:s.version===3?p.buildings.length===12:[6,8,12].includes(p.buildings.length))&&p.buildings.every(b=>!b||!!getBuildingData(b.type,p.era)||(s.version<6&&Object.hasOwn(LEGACY_BUILD_COST,b.type)))))return null;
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
 if(s.version<7){
  for(let i=0;i<2;i++){
   const p=s.sides[i];if(!Array.isArray(p.mounts)||p.mounts.length!==3)return null;
   p.specialCooldowns=Array(PLAYABLE_ERAS).fill(0);p.specialCooldowns[p.era]=Math.max(0,Number(p.cooldown)||0);p.activeSpecial=p.signal>0?p.era:null;delete p.cooldown;
   for(let j=0;j<p.mounts.length;j++){
    const m=p.mounts[j];if(!m)continue;
    if(!m.type){p.supply+=MOUNT_COSTS[j];p.mounts[j]=null;continue;}
    const old=MOUNT_WEAPONS[m.type],d=turretData(m.type,p.era);if(!old||!d||!Number.isInteger(m.level)||m.level<1||m.level>3)return null;let invested=MOUNT_COSTS[j]+old.cost;for(let l=1;l<m.level;l++)invested+=Math.round(old.cost*(.7+.45*l));
    p.mounts[j]={id:s.nextId++,type:m.type,x:worldX(i,[135,300,465][j]),side:i,level:m.level,shot:Number.isFinite(m.shot)?m.shot:0,hp:d.hp+TURRET_HP_STEP*(m.level-1),maxHp:d.hp+TURRET_HP_STEP*(m.level-1),invested};
   }
  }
 }
 if(s.version<8){
  for(let i=0;i<2;i++){
   const p=s.sides[i];let refund=0;
   // Historical purchases were not tracked by era; refund the cost-equivalent
   // of completed legacy upgrades at the save's current era prices.
   for(const t of TYPES)for(const k of TRACKS){const l=clamp(Number(p.levels?.[t]?.[k])||1,1,5);for(let n=1;n<l;n++)refund+=Math.round(TROOPS[p.era][t].cost*(k==='production'?1.15:.8)*(1+.55*(n-1)));}
   for(const k of ECO_TRACKS){const l=clamp(Number(p.economy?.[k])||1,1,5);for(let n=1;n<l;n++)refund+=Math.round(105*(1+.55*(n-1)));}
   p.supply+=refund;delete p.levels;delete p.economy;
   for(const m of p.mounts){if(!m)continue;const oldRatio=clamp(m.hp/m.maxHp,0,1),d=turretStats(m.type,p.era,m.level);if(!d)return null;m.maxHp=d.hp;m.hp=d.hp*oldRatio;}
   for(const u of s.units.filter(u=>u.side===i)){const b=p.buildings.find(b=>b&&b.id===u.origin),l=b?.level??1;applyUnitStats(s,u,l);}
   applyWorkerStats(s,i);
   // Recalculate building integrity to match the stronger level upgrades, keeping fraction of health.
   for(const b of p.buildings){if(!b)continue;const ratio=clamp(b.hp/b.maxHp,0,1);b.maxHp=360+170*(b.level-1)+70*p.era;b.hp=b.maxHp*ratio;}
   if(refund>0&&i===0)event(s,'Building-level training: retired upgrades refunded '+refund+' supplies at current era prices.');
  }
 }
 if(s.version<9){
  const p=s.sides[1];p.era=0;p.transition=0;delete p.lastEvolution;
  const cooldown=Math.max(0,...(p.specialCooldowns||[]));p.specialCooldowns=Array(PLAYABLE_ERAS).fill(0);p.specialCooldowns[0]=cooldown;
  p.activeSpecial=p.signal>0?0:null;
  // Convert old creatures to corresponding fixed species, with their IDs, positions,
  // training levels, and wound fractions preserved. Buildings and turrets remain.
  for(const u of s.units.filter(u=>u.side===1)){u.era=0;applyUnitStats(s,u,u.level??1);}
  applyWorkerStats(s,1);
 }
 if(s.version<10){
  const p=s.sides[0],q=s.sides[1];
  const paid=[150,280,460].slice(0,p.era).reduce((sum,n)=>sum+n,0);
  p.progression=Math.max(0,p.research+paid,s.time*.5+p.kills*3.5);
  q.progression=rivalProgression(s);
  // Existing battles cannot distinguish a destroyed turret from an unpurchased one.
  // Never fill an old empty slot mid-battle; seed all three only on fresh starts.
  if(s.time===0&&q.mounts.every(m=>!m))installStartingRivalTurrets(s);
  else syncRivalTurrets(s);
  for(const u of s.units.filter(u=>u.side===1))applyUnitStats(s,u,u.level??1);
  applyWorkerStats(s,1);
 }
 if(s.version<11){for(const p of s.sides){if(!Array.isArray(p.specialCooldowns)||![3,4,PLAYABLE_ERAS].includes(p.specialCooldowns.length))return null;while(p.specialCooldowns.length<PLAYABLE_ERAS)p.specialCooldowns.push(0);}}
 if(s.version<12)refreshCombatStrength(s);
 if(s.sides[1].buildings.some(b=>b?.type==='giant')||s.units.some(u=>u.type==='giant'&&(u.side!==0||u.era!==s.sides[0].era))||s.sides[0].buildings.filter(b=>b?.type==='giant').length>1||s.units.filter(u=>u.type==='giant'&&u.hp>0).length>1)return null;
 if(s.version<14){
  const p=s.sides[0];
  for(const b of p.buildings){if(!b)continue;const oldLevel=clamp(b.level,1,3);b.upgrades=uniformTraining(oldLevel);b.level=oldLevel;
   if(b.type!=='gather'){const d=getBuildingData(b.type,p.era);const prev=d.period*OLD_RIVAL_PRODUCTION_FACTOR[oldLevel-1];const next=productionPeriod(s,0,b);b.progress=Math.min(next,b.progress*next/prev);}
  }
  for(const u of s.units.filter(u=>u.side===0)){const b=p.buildings.find(b=>b?.id===u.origin);applyUnitStats(s,u,b?trainingOf(b):uniformTraining(clamp(u.level??1,1,3)));}
  applyWorkerStats(s,0);p.nextWorker=Math.min(p.nextWorker,gatherStats(s,0).respawn);
  event(s,'Existing training converted to matching levels in all four upgrade tracks.');
 }
 if(s.version<15){
  // Preserve the work already invested in live rival training queues as their new cycle changes.
  const q=s.sides[1],g=rivalGrowth(s);
  for(const b of q.buildings){if(!b||b.type==='gather')continue;const d=getBuildingData(b.type,q.era);if(!d?.role||!Number.isFinite(b.progress))continue;
   const prev=d.period*OLD_RIVAL_PRODUCTION_FACTOR[clamp(b.level,1,3)-1]*DIFFICULTY[s.difficulty].production*(RIVAL_PRODUCTION[d.role]||1)*(1-g*.10);
   b.progress=Math.min(productionPeriod(s,1,b),b.progress*productionPeriod(s,1,b)/prev);
  }
 }
 if(s.version<16){
  // Preserve all unlocked attacks and remaining cooldowns; only append the new era.
  for(const p of s.sides){
   if(!Array.isArray(p.specialCooldowns)||![4,PLAYABLE_ERAS].includes(p.specialCooldowns.length))return null;
   while(p.specialCooldowns.length<PLAYABLE_ERAS)p.specialCooldowns.push(0);
  }
 }
 if(!s.fortScaleVersion){
  for(const m of s.sides[0].mounts){if(!m)continue;
   const fraction=m.hp/m.maxHp;if(!(fraction>0&&fraction<=1))return null;
   m.maxHp=turretStats(m.type,s.sides[0].era,m.level).hp;m.hp=m.maxHp*fraction;}
  syncRivalTurrets(s);s.fortScaleVersion=1;
 }
 s.version=VERSION;
 if(s.sides[1].era!==0||!s.sides.every(p=>Number.isFinite(p.progression)&&p.progression>=0)||Math.abs(s.sides[1].progression-rivalProgression(s))>1e-6)return null;
 if(s.sides[1].mounts.some(m=>m&&(!m.fixed||m.level!==1||m.maxHp!==rivalTurretStats(s,m.type)?.hp)))return null;
 if(!s.sides.every(p=>Number.isFinite(p.lastSwap)))return null;
 if(!s.sides.every((p,i)=>Number.isFinite(p.transition)&&p.buildings.every(b=>!b||(Number.isInteger(b.level)&&b.level>=1&&b.level<=(i===0?BUILDING_MAX_LEVEL:RIVAL_MAX_LEVEL)&&Number.isFinite(b.hp)&&Number.isFinite(b.maxHp)&&(i===1||(validTraining(b.upgrades)&&b.level===trainingLevel(b.upgrades)))))))return null;
 if(!s.sides.every((p,i)=>{const b=turretBounds(i);const ms=p.mounts;return Array.isArray(p.specialCooldowns)&&p.specialCooldowns.length===PLAYABLE_ERAS&&p.specialCooldowns.every(v=>Number.isFinite(v)&&v>=0)&&Number.isFinite(p.signal)&&(p.activeSpecial===null||(Number.isInteger(p.activeSpecial)&&p.activeSpecial>=0&&p.activeSpecial<=p.era))&&Array.isArray(ms)&&ms.length===TURRET_LIMIT&&ms.every((m,j)=>!m||(m.side===i&&Number.isInteger(m.id)&&turretData(m.type,p.era)&&Number.isInteger(m.level)&&m.level>=1&&m.level<=3&&Number.isFinite(m.x)&&m.x>=b.min&&m.x<=b.max&&Number.isFinite(m.hp)&&m.hp>0&&Number.isFinite(m.maxHp)&&m.hp<=m.maxHp&&Number.isFinite(m.invested)&&m.invested>=0&&Number.isFinite(m.shot)&&ms.every((n,k)=>!n||j===k||Math.abs(n.x-m.x)>=TURRET_GAP)));}))return null;
 if(s.units.some(u=>u.side===0&&(!validTraining(u.upgrades)||u.level!==trainingLevel(u.upgrades))))return null;
 // SOE-001: recent notices are cosmetic. Missing or damaged notices must
 // never prevent a valid battle from resuming or accepting new events.
 s.events=Array.isArray(s.events)?s.events.filter(e=>e&&typeof e.message==='string'&&
  (e.side===0||e.side===1)&&Number.isFinite(e.t)).slice(0,12):[];
 // A receipt is informational; discard a malformed optional receipt rather than a valid battle.
 const receipt=s.sides[0].lastSpecialResult;
 if(receipt&&(!Number.isInteger(receipt.era)||receipt.era<0||receipt.era>=PLAYABLE_ERAS||receipt.name!==TACTICS[receipt.era]?.name||!['time','cost','targets','direct','kills','heal'].every(k=>Number.isFinite(receipt[k])&&receipt[k]>=0)))delete s.sides[0].lastSpecialResult;
 s.effects=[];return s;
 }catch{return null;}}
return{playerIncome,W,PLOTS,isAir,UPGRADE_TRACKS,UPGRADE_LABELS,trainingOf,trainingLevel,trainingCount,gatherTraining,GIANT_CATALOG,GIANT_COSTS,PLAYER_TYPES,BUILD_TIER,FORCE_TIER,forceTypes,getBuildingData,WORKER_NAMES,ROLE_LABELS,SPECIALTY,getBuildingTier,roleDescription,buildingUnitName,hasBuilding,canBuildType,investmentAtLevel,attackMultiplier,PLAYABLE_ERAS,ERA_REQUIREMENTS,eraRequirement,mountEraMultiplier,tacticModifier,TRANSITION_SECONDS,occupied,canBuildPlot,sellValue,sellBuilding,BUILDING_MAX_LEVEL,ROLES,TACTICS,unitStats,gatherStats,gatherLevel,productionPeriod,canTarget,counterMultiplier,BASE_HP,VERSION,ERA_NAMES,PLAYER_BASE_ADVANTAGE,ERA_STRENGTH_FACTOR,playerStrengthMultiplier,RIVAL_PROGRESSION_RATIO,RIVAL_MATURITY_POINTS,playerProgression,rivalProgression,awardResearch,RIVAL_UNLOCK,RIVAL_TROOPS,RIVAL_WORKER,RIVAL_TACTICS,rivalGrowth,rivalUnlocked,rivalUpgradeAllowed,stageName,factionBuildingName,factionTurretName,specialData,specialCost,specialPreview,SPECIAL_COST_FRACTION,DIFFICULTY,NODES,BUILDINGS,TYPES,TROOPS,RESEARCH_COST,ERA_COST,ERA_KILLS,TURRET_LIMIT,TURRET_FRACTION,TURRET_GAP,TURRET_DAMAGE,TURRETS,RIVAL_TURRET_STRENGTH,rivalTurretStats,rivalHeavyHealth,playerTurretDamage,playerTurretStats,turretData,turretStats,turretBounds,turretCount,turretPlacement,placeTurret,turretUpgradeCost,upgradeTurret,turretSellValue,sellTurret,canSpecial,useSpecial,mountName,create,step,build,buildNext,nextBuildPlot,upgradeBuilding,getBuildCost,getBuildingUpgradeCost,cap,active,workerGoal,baseX,worldX,slotX,slotRow,getBuildingName,setTarget,canEvolve,evolutionPreview,evolve,useSignal,toggle,snapshot,restore};
});
