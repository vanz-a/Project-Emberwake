/* Project Emberwake — mobile battlefield, original vector artwork and UI */
(()=>{'use strict';
const E=window.EmberEngine,$=id=>document.getElementById(id),canvas=$('battle'),ctx=canvas.getContext('2d',{alpha:false}),mini=$('mini'),mctx=mini.getContext('2d');
const KEYS={main:'emberwake-v01-save',backup:'emberwake-v01-backup',stats:'emberwake-v01-stats'};
let s=E.create(),running=false,paused=false,speed=1,selectedSlot=-1,selectedMount=0,armyPage='build',pendingTurret=null,buildTier='tier1',openPanel='',camera=0,zoom=1,autosave=0,uiTimer=0,lastTime=performance.now(),lastEvent='',toastUntil=0,tipDismissed=false,mode='intro',acc=0,frame=0;
let width=1,height=1,dpr=1,scale=1,offsetY=0,view=1,gesture=null,panelHold=false;const pointers=new Map();
const clans=[{main:'#73d6b3',dark:'#245b50',light:'#f0cd8f',name:'Sunleaf League'},{main:'#d3a2eb',dark:'#67476b',light:'#f4bb90',name:'Thornveil Colony'}];
const rom=['I','II','III','IV','V','VI','VII','VIII'];
const fmtTime=v=>String(Math.floor(v/60)).padStart(2,'0')+':'+String(Math.floor(v%60)).padStart(2,'0');
const escapeHTML=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct=(n,max)=>Math.max(0,Math.min(100,100*n/max));
function loadSave(){try{let raw=localStorage.getItem(KEYS.main),saved=raw&&E.restore(raw);if(saved&&!saved.result)return saved;raw=localStorage.getItem(KEYS.backup);saved=raw&&E.restore(raw);return saved&&!saved.result?saved:null;}catch{return null;}}
function save(manual=false){if(mode!=='battle'||s.result)return false;try{const raw=E.snapshot(s),old=localStorage.getItem(KEYS.main),previous=old&&E.restore(old);localStorage.setItem(KEYS.main,raw);try{if(previous&&previous.battleId===s.battleId&&old!==raw)localStorage.setItem(KEYS.backup,old);else if(previous&&previous.battleId!==s.battleId)localStorage.removeItem(KEYS.backup);}catch{}if(manual)showToast('Battle saved on this device');return true;}catch{if(manual)showToast('Save unavailable — device storage may be full');return false;}}
function stats(){try{return JSON.parse(localStorage.getItem(KEYS.stats)||'{"victories":0,"defeats":0,"played":0}')}catch{return{victories:0,defeats:0,played:0}}}
function gameEnd(){if(mode!=='battle')return;cancelPlacement(false);mode='ended';running=false;paused=true;openPanel='';renderPanel();let totals=stats();totals.played=(totals.played||0)+1;totals[s.result==='victory'?'victories':'defeats']=(totals[s.result==='victory'?'victories':'defeats']||0)+1;try{localStorage.setItem(KEYS.stats,JSON.stringify(totals));localStorage.removeItem(KEYS.main);localStorage.removeItem(KEYS.backup)}catch{}showDialog('<h2 class="outcome">'+(s.result==='victory'?'VICTORY':'DEFEAT')+'</h2><p>'+(s.result==='victory'?'Your armies destroyed the rival headquarters.':'The Thornveil Colony overtook your settlement.')+'</p><div class="detail"><div class="objective"><span>Battle duration</span><b>'+fmtTime(s.time)+'</b></div><div class="objective"><span>Era reached</span><b>'+E.ERA_NAMES[s.sides[0].era]+'</b></div><div class="objective"><span>Enemy forces defeated</span><b>'+s.sides[0].kills+'</b></div><div class="objective"><span>Structures constructed</span><b>'+s.stats.built+'</b></div></div><button class="primary" data-dialog="title">RETURN TO COMMAND</button>');}
function refreshTitle(){const saved=loadSave();$('resumeGame').disabled=!saved;$('saveSummary').textContent=saved?E.ERA_NAMES[saved.sides[0].era]+' era • '+fmtTime(saved.time)+' • '+saved.difficulty:'No saved battle yet.';}
function startBattle(saved){s=saved||E.create($('difficulty').value,Date.now());mode='battle';running=true;paused=false;speed=1;acc=0;selectedSlot=-1;selectedMount=0;armyPage='build';cancelPlacement(false);buildTier='tier1';openPanel='';camera=0;zoom=1;recalc();moveCamera(E.baseX(0)-160);tipDismissed=false;lastEvent='';$('overlay').hidden=true;$('dialog').hidden=true;$('tip').hidden=false;renderPanel();updateUI();save();}
function title(){cancelPlacement(false);mode='intro';running=false;paused=true;openPanel='';renderPanel();$('overlay').hidden=false;$('dialog').hidden=true;refreshTitle();}
function showDialog(html){$('dialogBody').innerHTML=html;$('dialog').hidden=false;}
function closeDialog(){$('dialog').hidden=true;}
function newBattle(){if(loadSave())showDialog('<h2>Start a new battle?</h2><p>Your current saved battle will be replaced. Continue only if you are ready to restart.</p><button class="primary" data-dialog="new">START NEW BATTLE</button><button data-dialog="close">KEEP SAVED BATTLE</button>');else startBattle();}
$('newGame').onclick=newBattle;$('resumeGame').onclick=()=>{let saved=loadSave();if(saved)startBattle(saved);else refreshTitle()};
$('dialog').addEventListener('click',e=>{let cmd=e.target.closest('[data-dialog]')?.dataset.dialog;if(cmd==='close')closeDialog();else if(cmd==='new')startBattle();else if(cmd==='title')title();else if(cmd?.startsWith('sellTurret:')){const [,slot,id]=cmd.split(':');if(E.sellTurret(s,0,+slot,+id)){save();updateUI();renderPanel();}else showToast('Turret no longer available.');closeDialog();}else if(cmd?.startsWith('sell:')){const [,slot,id]=cmd.split(':');const soldType=s.sides[0].buildings[+slot]?.type;if(E.sellBuilding(s,0,+slot,+id)){buildTier=E.getBuildingTier(soldType);selectedSlot=-1;save();updateUI();renderPanel();}else showToast('Facility no longer available.');closeDialog();}});
function showToast(text){$('status').textContent=text;$('status').classList.add('show');toastUntil=performance.now()+3600;}
function updateUI(){let p=s.sides[0],q=s.sides[1];$('sup').textContent=Math.floor(p.supply);$('res').textContent=Math.floor(p.research);$('population').textContent=E.active(s,0).length+'/'+E.cap(s,0);$('hp').textContent=Math.ceil(pct(p.hp,E.BASE_HP))+'%';$('ehp').textContent=Math.ceil(pct(q.hp,E.BASE_HP))+'%';$('hpbar').style.width=pct(p.hp,E.BASE_HP)+'%';$('ehpbar').style.width=pct(q.hp,E.BASE_HP)+'%';$('clock').textContent=fmtTime(s.time);$('eraNumber').textContent='ERA '+rom[p.era];$('eraName').textContent=E.ERA_NAMES[p.era].toUpperCase();$('rivalEra').textContent='You '+E.playerProgression(s).toFixed(1)+' · Thornveil '+E.rivalProgression(s).toFixed(1)+' pts';$('speed').textContent=speed+'×';$('pause').textContent=paused?'▶':'Ⅱ';$('pause').setAttribute('aria-label',paused?'Resume':'Pause');$('placement').hidden=!pendingTurret;
 const ev=s.events.find(e=>e.side===0);if(ev&&ev.message!==lastEvent){lastEvent=ev.message;if(mode==='battle')showToast(ev.message);}
 if(!tipDismissed&&mode==='battle'&&!pendingTurret){const next=E.eraRequirement(p.era);$('tip').hidden=false;$('tipText').textContent=!p.buildings.some(b=>b&&b.type==='gather')?'Build a '+E.getBuildingName('gather',p.era)+' to increase income from 1 to 3 workers.':!p.buildings.some(b=>b&&b.type==='camp')?'Build a '+E.getBuildingName('camp',p.era)+' to start automatic troop production.':!p.buildings.some(b=>b&&b.type==='perch')?'Build a '+E.getBuildingName('perch',p.era)+' for ranged support. Your troops advance and fight on their own.':next?'Build and upgrade your troop facilities. HQ, resource deliveries and combat generate research for your next era.':E.ERA_NAMES[p.era]+' is unlocked. Use '+E.TACTICS[p.era].name+' and deploy era-specific specialist troops.';}
}
$('dismissTip').onclick=()=>{tipDismissed=true;$('tip').hidden=true};
$('speed').onclick=()=>{if(mode==='battle'){speed=speed===3?1:speed+1;updateUI()}};
$('pause').onclick=()=>{if(mode==='battle'){paused=!paused;updateUI();showToast(paused?'Battle paused':'Battle resumed');if(paused)save();}};

function btn(label,action,disabled=false,extra=''){return '<button data-action="'+action+'" '+(disabled?'disabled ':'')+extra+'>'+label+'</button>'}
function card(title,description,price,action,disabled=false,selected=false){return '<button class="action-card'+(selected?' selected':'')+'" data-action="'+action+'" '+(disabled?'disabled':'')+'><strong>'+title+'</strong><span>'+description+'</span><em>'+price+'</em></button>'}
const TIER_LABELS={tier1:'Tier 1',tier2:'Tier 2'};
function tierTabs(selected,keys,action){return '<div class="tier-tabs" aria-label="Troop tier">'+keys.map(k=>'<button class="'+(k===selected?'selected':'')+'" aria-pressed="'+(k===selected)+'" data-action="'+action+':'+k+'">'+TIER_LABELS[k]+'</button>').join('')+'</div>';}
function statText(v){return Number(v.toFixed(1)).toString();}
function shopCard(type,p){
 const d=E.getBuildingData(type,p.era),name=E.getBuildingName(type,p.era),unitName=E.buildingUnitName(type,p.era),role=type==='gather'?'worker':d.role;
 // A blank, inert grid cell reserves the purchased card's exact coordinates.
 if(E.hasBuilding(p,type))return '<div class="shop-gap'+(type==='giant'?' giant-card':'')+'" aria-hidden="true"></div>';
 const disabled=p.supply<d.cost||E.nextBuildPlot(s,0)<0||!E.canBuildType(s,0,type);const stats=role==='worker'?E.gatherStats(s,0,1):E.unitStats(s,0,role,1);
 const detail=role==='giant'?'Giant siege unit · one active at a time':role==='worker'?'Resource gatherer · +2 workers':role==='guard'?'Light melee · Frontline':role==='ranged'?'Light ranged · Anti-air':role==='heavy'?'Heavy unit · 2× damage vs turrets':role==='runner'?'Specialist melee · +'+(p.era===0?'80':'65')+'% vs ranged':role==='lancer'?'Anti-heavy · +'+(p.era===1||p.era===3?'90':'75')+'% vs heavy':role==='glider'?(p.era===3?'Light flying · +35% vs aircraft':p.era===2?'Light flying · +25% vs aircraft':'Light flying · Interceptor'):role==='bomber'?'Heavy flying · 2× vs turrets':d.description;
 return '<button class="action-card shop-card'+(type==='giant'?' giant-card':'')+'" data-action="construct:'+type+'" '+(disabled?'disabled':'')+'>'+
  '<strong>'+d.icon+' '+escapeHTML(unitName||name)+'</strong>'+
  '<span class="shop-role">'+escapeHTML(detail)+'</span>'+
  (unitName?'<span class="shop-facility">'+escapeHTML(name)+'</span>':'')+'<span class="shop-stats">'+statText(stats.hp)+' HP'+(role==='worker'?'': ' · '+statText(stats.damage)+' damage')+'</span>'+
  '<em>'+d.cost.toLocaleString('en-US')+' supplies</em></button>';
}
function buildingLevelTable(b,p){
 const d=E.getBuildingData(b.type,p.era),tr=E.trainingOf(b),worker=b.type==='gather';
 const format=(k,lv)=>{
  const next={...tr,[k]:lv},stats=worker?E.gatherStats(s,0,next):E.unitStats(s,0,d.role,next);
  if(k==='power')return worker?Math.round(stats.yieldMultiplier*100)+'% yield':statText(stats.damage)+' dmg';
  if(k==='health')return statText(stats.hp)+' HP';
  if(k==='speed')return statText(stats.speed)+' speed';
  return worker?Math.min(8,1+2*lv)+' workers · '+stats.respawn.toFixed(1)+'s':E.productionPeriod(s,0,b,next).toFixed(1)+'s / unit';
 };
 const descriptions={power:worker?'Carry yield':'Damage per hit',health:'Maximum health',speed:'Movement speed',respawn:worker?'Worker limit & replacement':b.type==='giant'?'Training cycle':'Training cycle · +1 army slot at Lv 3'};
 return '<div class="training-summary"><strong>Unit training</strong><span>'+E.trainingCount(tr)+' / 16 upgrades</span></div><div class="training-grid">'+E.UPGRADE_TRACKS.map(k=>{
  const lv=tr[k],max=lv>=E.BUILDING_MAX_LEVEL,cost=E.getBuildingUpgradeCost(b,p.era,k);
  return '<section class="training-card"><div class="training-title"><b>'+E.UPGRADE_LABELS[k]+'</b><span>Lv '+lv+' / 5</span></div><div class="training-meter" aria-label="Level '+lv+' of 5">'+Array.from({length:5},(_,j)=>'<i class="'+(j<lv?'filled':'')+'"></i>').join('')+'</div><span class="training-desc">'+descriptions[k]+'</span><div class="training-stat"><b>'+format(k,lv)+'</b>'+(!max?'<span>→</span><strong>'+format(k,lv+1)+'</strong>':'')+'</div>'+btn(max?'MAX LEVEL':'UPGRADE · '+cost.toLocaleString('en-US'),'upgradeBuilding:'+k,max||p.supply<cost,'class="primary training-buy" aria-label="'+(max?E.UPGRADE_LABELS[k]+' maximum level':'Upgrade '+E.UPGRADE_LABELS[k]+' to level '+(lv+1)+' for '+cost+' supplies')+'"')+'</section>';
 }).join('')+'</div><p class="sale-note">Each track upgrades independently. Already deployed troops from this facility receive the improvements.</p>';
}
function availableSlot(){return E.nextBuildPlot(s,0);}
function progress(n,total){return '<div class="progress"><i style="width:'+pct(n,total)+'%"></i></div>'}
function panelContent(){const p=s.sides[0];let html='',t='';
 if(openPanel==='build'){t='Army';const used=E.occupied(p);
  if(selectedSlot>=0&&!p.buildings[selectedSlot])selectedSlot=-1;
  html='<div class="objective"><span>Settlement plots</span><b>'+used+' / '+E.PLOTS+'</b></div><p>Buildings automatically occupy the first available plot. Select an owned building to manage it.</p><div class="slots">'+p.buildings.map((b,i)=>b?'<button class="slot '+(i===selectedSlot?'selected':'')+'" data-action="slot:'+i+'">'+escapeHTML(E.getBuildingName(b.type,p.era))+'<small>Lv '+b.level+' · '+E.trainingCount(E.trainingOf(b))+'/16</small></button>':'<div class="slot empty-plot" aria-label="Empty location '+(i+1)+'">Empty<small>Plot '+(i+1)+'</small></div>').join('')+'</div>';
  let b=selectedSlot>=0?p.buildings[selectedSlot]:null;
  if(!b){const options=E.BUILD_TIER[buildTier];html+=tierTabs(buildTier,['tier1','tier2'],'buildTier')+
    '<p class="tier-note">'+(buildTier==='tier1'?'Core troops and resource gathering.':E.ERA_NAMES[p.era]+' specialists · higher-cost, specialized units.')+'</p>'+
    '<div class="cards shop-grid">'+options.map(type=>shopCard(type,p)).join('')+'</div>'+
    (options.every(type=>E.hasBuilding(p,type))?'<p class="tier-empty">All buildings in this tier are owned. Sell one to purchase it again.</p>':'');}
  else{let d=E.getBuildingData(b.type,p.era);html+=btn('BACK TO BUILDINGS','buildingShop',false,'class="wide"')+'<div class="detail"><h3>'+escapeHTML(E.getBuildingName(b.type,p.era))+' · Level '+b.level+'</h3><p>'+d.description+'</p><div class="objective"><span>Integrity</span><b>'+Math.ceil(b.hp)+' / '+b.maxHp+'</b></div>'+progress(b.hp,b.maxHp)+(d.role?'<div class="objective"><span>Production</span><b>'+(p.transition>0?'Retooling '+Math.ceil(p.transition)+'s':b.enabled?E.productionPeriod(s,0,b).toFixed(1)+'s / unit':'Paused')+'</b></div>':'')+((b.type==='giant')?'<div class="objective"><span>Giant</span><b>'+(E.active(s,0).some(u=>u.type==='giant')?'On the battlefield':b.enabled?'Training '+Math.round(Math.min(1,b.progress/E.productionPeriod(s,0,b))*100)+'%':'Training paused')+'</b></div>':'')+buildingLevelTable(b,p)+(d.role?btn(b.enabled?'PAUSE PRODUCTION':'RESUME PRODUCTION','toggle'): '')+btn('SELL · '+E.sellValue(b)+' supplies','sellBuilding',b.hp<=0,'class="wide danger"')+'<p class="sale-note">Resale returns up to 60% of the supplies invested, adjusted for damage. Existing troops remain.</p></div>';}
 }
 if(openPanel==='defense'){
  t='Turrets';const count=E.turretCount(p),scaledDamage=E.TURRET_DAMAGE;
  html='<div class="objective"><span>'+E.ERA_NAMES[p.era]+' turrets</span><b>'+count+' / '+E.TURRET_LIMIT+'</b></div><p>Select a weapon, then tap the highlighted defensive zone. Turrets can only occupy the closest 35% of the distance from your HQ to the rival HQ. All turrets deal 150 damage per direct shot. Rival defenses begin at 150% base turret health and never respawn. Losing them increases the rival’s troop reinforcements.</p><div class="objective"><span>Damage per direct shot</span><b>'+scaledDamage+'</b></div><div class="turret-shop">'+Object.entries(E.TURRETS[p.era]).map(([type,d])=>card(d.icon+' '+escapeHTML(d.name),d.desc+' · '+d.hp.toLocaleString('en-US')+' HP · '+scaledDamage+' damage · '+d.range+' range',d.cost+' supplies','deploy:'+type,count>=E.TURRET_LIMIT||p.supply<d.cost)).join('')+'</div>';
  if(count){html+='<h3 class="section-label">Deployed turrets</h3><div class="mount-grid">'+p.mounts.map((m,i)=>m&&m.hp>0?'<button class="'+(i===selectedMount?'selected':'')+'" data-action="mount:'+i+'">'+escapeHTML(E.mountName(m.type,p.era))+'<small>Lv '+m.level+'</small></button>':'<div class="empty-turret">Empty</div>').join('')+'</div>';}
  const m=p.mounts[selectedMount];if(m&&m.hp>0){const d=E.playerTurretStats(s,m.type,m.level),cost=E.turretUpgradeCost(m,p.era);
   html+='<div class="detail"><h3>'+escapeHTML(d.name)+' · Level '+m.level+'</h3><div class="objective"><span>Integrity</span><b>'+Math.ceil(m.hp)+' / '+m.maxHp+'</b></div>'+progress(m.hp,m.maxHp)+'<div class="objective"><span>Damage / shot</span><b>'+d.damage+'</b></div><div class="objective"><span>Range</span><b>'+Math.round(d.range+14*(m.level-1))+'</b></div><div class="objective"><span>Fire cycle</span><b>'+E.turretStats(m.type,p.era,m.level).rate.toFixed(2)+'s</b></div>'+btn(m.level>=3?'MAX LEVEL':'UPGRADE · '+cost+' supplies','upgradeMount',m.level>=3||p.supply<cost,'class="primary"')+btn('SELL · '+E.turretSellValue(m)+' supplies','sellTurret',false,'class="wide danger"')+'</div>';
  }
 }
 if(openPanel==='special'){
  t='Special attacks';html='<div class="objective"><span>Research available</span><b class="research-value">'+Math.floor(p.research)+'</b></div><p>Each era permanently unlocks its own attack for this battle. Research also pays for evolution. One timed troop bonus can be active at a time.</p>';
  if(p.activeSpecial!==null&&p.signal>0)html+='<div class="defense-note">'+E.TACTICS[p.activeSpecial].name+' active · '+Math.ceil(p.signal)+'s</div>';
  html+=E.ERA_NAMES.map((name,e)=>{const a=E.TACTICS[e];if(!a||e>p.era)return '<div class="special-locked"><strong>'+escapeHTML(name)+'</strong><span>'+(a?'Unlock by evolving':'Coming in a future version')+'</span></div>';
   return '<div class="detail special-card"><div class="objective"><h3>'+escapeHTML(a.name)+'</h3><span class="special-era">'+name+'</span></div><p>'+escapeHTML(a.description)+'</p>'+btn(p.specialCooldowns[e]>0?'READY IN '+Math.ceil(p.specialCooldowns[e])+'s':'ACTIVATE · '+a.cost+' research','special:'+e,!E.canSpecial(s,0,e),'class="primary"')+'</div>';
  }).join('');
 }
 if(openPanel==='gather'){t='Army';const g=E.gatherStats(s,0);html='<p>Foragers carry supplies to your headquarters. Longer routes pay more but expose workers to attack. Upgrade the resource building to improve worker count, health, movement and carry yield.</p><div class="detail"><div class="objective"><span>Workers</span><b>'+s.workers.filter(w=>w.side===0).length+' / '+E.workerGoal(s,0)+'</b></div><div class="objective"><span>Supplies delivered</span><b>'+Math.floor(p.gathered)+'</b></div><div class="objective"><span>Gathering level</span><b>'+g.level+' / 5</b></div><div class="objective"><span>Carry yield</span><b>'+Math.round(g.yieldMultiplier*100)+'%</b></div></div><div class="cards">'+E.NODES.map((n,i)=>card(n.name,['Safe route','Exposed route','Contested route'][i],Math.round(n.yield*g.yieldMultiplier)+' supplies / trip','route:'+i,false,p.target===i)).join('')+'</div>';}
 if(openPanel==='era'){
  t='Evolution';html='<p>Advance with supplies, research and enemy defeats. All troop-producing buildings are sold and all your troops and foragers leave the field. Field turrets remain active. Rebuild your army for the new era. Thornveil earns 17 progression points for every 20 research you earn and never resets its army. Your troops start 10% stronger than equivalent rival troops; each era compounds health and damage by 20%.</p><div class="detail"><h3>Lifetime progression</h3><div class="objective"><span>Current era troop strength</span><b>'+statText(E.playerStrengthMultiplier(p.era)*100)+'% of rival baseline</b></div><div class="objective"><span>You</span><b>'+E.playerProgression(s).toFixed(1)+' pts</b></div><div class="objective"><span>Thornveil · 85%</span><b>'+E.rivalProgression(s).toFixed(1)+' pts</b></div><div class="objective"><span>Rival growth</span><b>'+Math.floor(E.rivalGrowth(s)*100)+'%</b></div>'+progress(E.rivalGrowth(s),1)+'<div class="objective"><span>Permanent rival defenses</span><b>'+E.turretCount(s.sides[1])+' / 3 left</b></div></div><div class="timeline">'+E.ERA_NAMES.map((name,i)=>'<div class="'+(i===p.era?'current':i>=E.PLAYABLE_ERAS?'future':'')+'"><small>'+rom[i]+'</small>'+name+(i>=E.PLAYABLE_ERAS?' · soon':'')+'</div>').join('')+'</div>';
  if(p.lastEvolution&&p.lastEvolution.era===p.era){const e=p.lastEvolution;html+='<div class="defense-note"><strong>Last evolution</strong><div>'+e.sold+' buildings sold · +'+e.refund.toLocaleString('en-US')+' supplies credited</div><div>'+e.troops+' troops and '+e.workers+' foragers retired.'+(p.transition>0?' Retooling: '+Math.ceil(p.transition)+'s.':'')+'</div></div>';}
  const r=E.eraRequirement(p.era);
  if(r){const next=E.ERA_NAMES[p.era+1],q=E.evolutionPreview(s,0);html+='<div class="detail"><h3>Unlock '+next+'</h3><div class="objective"><span>Troop health &amp; damage</span><b>+20%</b></div><div class="objective"><span>Supplies</span><b>'+Math.floor(p.supply)+' / '+r.supply+'</b></div>'+progress(p.supply,r.supply)+'<div class="objective"><span>Research</span><b>'+Math.floor(p.research)+' / '+r.research+'</b></div>'+progress(p.research,r.research)+'<div class="objective"><span>Rival fighters defeated (total)</span><b>'+p.kills+' / '+r.kills+'</b></div>'+progress(p.kills,r.kills)+'<div class="evolution-preview"><h3>Army reset on advance</h3><div class="objective"><span>Buildings sold</span><b>'+q.sold+'</b></div><div class="objective"><span>Resale credit</span><b class="credit-value">+'+q.refund.toLocaleString('en-US')+' supplies</b></div><div class="objective"><span>Troops and foragers retired</span><b>'+q.troops+' + '+q.workers+'</b></div>'+(p.supply>=r.supply?'<div class="objective"><span>Supplies after advance</span><b>'+q.afterSupply.toLocaleString('en-US')+'</b></div>':'')+'<p>Resale returns 60% of invested supplies, adjusted for damage. The evolution cost must be affordable before the refund. Unlock '+E.TACTICS[p.era+1].name+' and keep prior special attacks.</p></div>'+(p.transition>0?'<p>Retooling: '+Math.ceil(p.transition)+'s remaining.</p>':'')+btn('ADVANCE TO '+next.toUpperCase(),'evolve',!E.canEvolve(s,0),'class="primary"')+'</div>';}
  else html+='<div class="detail"><h3>'+E.ERA_NAMES[p.era]+' era unlocked</h3><p>Rebuild your settlement to train '+E.ERA_NAMES[p.era]+' units.'+(p.transition>0?' Retooling: '+Math.ceil(p.transition)+'s remaining.':'')+' Renaissance and later eras will arrive in future versions.</p></div>';
 }
 if(openPanel==='menu'){t='Settings';let total=stats();html='<div class="detail"><div class="objective"><span>Difficulty</span><b>'+s.difficulty+'</b></div><div class="objective"><span>Skirmishes won</span><b>'+(total.victories||0)+'</b></div><div class="objective"><span>Battle time</span><b>'+fmtTime(s.time)+'</b></div></div>'+btn('SAVE BATTLE','save',false,'class="wide primary"')+btn(paused?'RESUME BATTLE':'PAUSE BATTLE','pause',false,'class="wide"')+btn('SAVE & RETURN TO TITLE','title',false,'class="wide"')+'<p class="credits">V0.4.5 · Original code and artwork by VANZ-A Game Design. Skirmish prototype. Mid-battle autosave every 15 seconds.</p>';}
 return '<div class="panel-header"><h2>'+t+'</h2><button class="close" data-action="close" aria-label="Close command panel">×</button></div>'+(['build','gather'].includes(openPanel)?'<div class="tier-tabs army-tabs">'+[['build','Buildings'],['gather','Gathering']].map(([id,label])=>'<button class="'+(id===openPanel?'selected':'')+'" data-action="armyPage:'+id+'" aria-pressed="'+(id===openPanel)+'">'+label+'</button>').join('')+'</div>':'')+html;
}
function isArmyPanel(name){return ['build','gather'].includes(name);}
function renderPanel(){const p=$('panel');p.hidden=!openPanel;document.querySelectorAll('[data-panel]').forEach(b=>b.classList.toggle('active',b.dataset.panel===(isArmyPanel(openPanel)?'army':openPanel)||(b.dataset.panel==='defense'&&!!pendingTurret)));if(openPanel){let top=p.scrollTop;p.innerHTML=panelContent();p.scrollTop=top;}}
function cancelPlacement(restore=true){const was=!!pendingTurret;pendingTurret=null;$('placement').hidden=true;if(was){resize();}if(was&&restore&&mode==='battle'){openPanel='defense';renderPanel();updateUI();}}
function beginPlacement(type){const p=s.sides[0],d=E.turretData(type,p.era);if(!d||p.supply<d.cost||E.turretCount(p)>=E.TURRET_LIMIT)return;pendingTurret=type;openPanel='';$('placementText').textContent=d.name+' · '+d.cost+' supplies — tap green ground to deploy';$('placement').hidden=false;$('tip').hidden=true;resize();const b=E.turretBounds(0);moveCamera((b.min+b.max)/2);renderPanel();}
$('cancelPlacement').onclick=()=>cancelPlacement();
function selectPanel(name){if(mode!=='battle')return;if(pendingTurret){cancelPlacement(false);if(name==='defense'){openPanel='defense';renderPanel();return;}}
 if(name==='army'){if(isArmyPanel(openPanel)){openPanel='';}else{openPanel=armyPage;if(openPanel==='build'){selectedSlot=-1;moveCamera(E.baseX(0)-80);}}}
 else{openPanel=openPanel===name?'':name;if(openPanel==='defense'){const b=E.turretBounds(0);moveCamera((b.min+b.max)/2);}}
 $('panel').scrollTop=0;renderPanel();}
document.querySelectorAll('[data-panel]').forEach(b=>b.onclick=()=>selectPanel(b.dataset.panel));
$('panel').addEventListener('pointerdown',()=>{panelHold=true});
window.addEventListener('pointerup',()=>{panelHold=false});
window.addEventListener('pointercancel',()=>{panelHold=false});
$('panel').addEventListener('click',e=>{let a=e.target.closest('[data-action]')?.dataset.action;if(!a)return;let [cmd,arg,stat]=a.split(':');let result=false;if(cmd==='close'){openPanel='';renderPanel();return}
 if(cmd==='armyPage'&&isArmyPanel(arg)){openPanel=armyPage=arg;if(arg==='build')selectedSlot=-1;$('panel').scrollTop=0;}
 if(cmd==='deploy'){beginPlacement(arg);return;}
 if(cmd==='special')result=E.useSpecial(s,0,+arg);
 if(cmd==='slot'&&s.sides[0].buildings[+arg]){selectedSlot=+arg;moveCamera(E.slotX(0,selectedSlot,s.sides[0].buildings[selectedSlot].type));}
 if(cmd==='buildingShop')selectedSlot=-1;
 if(cmd==='buildTier'&&Object.hasOwn(E.BUILD_TIER,arg)){buildTier=arg;$('panel').scrollTop=0;}
 if(cmd==='mount'){selectedMount=+arg;const m=s.sides[0].mounts[selectedMount];if(m)moveCamera(m.x);}
 if(cmd==='upgradeMount')result=E.upgradeTurret(s,0,selectedMount);
 if(cmd==='sellTurret'){const m=s.sides[0].mounts[selectedMount];if(m){showDialog('<h2>Sell '+escapeHTML(E.mountName(m.type,s.sides[0].era))+'?</h2><p>Refund: '+E.turretSellValue(m)+' supplies. The field position becomes available.</p><button data-dialog="sellTurret:'+selectedMount+':'+m.id+'" class="danger">CONFIRM SALE</button><button data-dialog="close">KEEP TURRET</button>');}return;}
 if(cmd==='construct'&&openPanel==='build'&&selectedSlot<0){result=E.buildNext(s,0,arg);}
 if(cmd==='sellBuilding'){const b=s.sides[0].buildings[selectedSlot];if(b){showDialog('<h2>Sell '+escapeHTML(E.getBuildingName(b.type,s.sides[0].era))+'?</h2><p>Free this plot for a different building. Current refund: '+E.sellValue(b)+' supplies (adjusted for damage). Existing troops remain, but production stops.</p><button class="danger" data-dialog="sell:'+selectedSlot+':'+b.id+'">CONFIRM SALE</button><button data-dialog="close">KEEP FACILITY</button>');}return;}
 if(cmd==='upgradeBuilding'&&E.UPGRADE_TRACKS.includes(arg))result=E.upgradeBuilding(s,0,selectedSlot,arg);
 if(cmd==='toggle')result=E.toggle(s,0,selectedSlot);
 if(cmd==='route')result=E.setTarget(s,0,+arg);
 if(cmd==='evolve'){result=E.evolve(s,0);if(result){selectedSlot=-1;armyPage='build';buildTier='tier1';}}
 if(cmd==='save')save(true);
 if(cmd==='pause')$('pause').click();
 if(cmd==='title'){if(save(true))title();else showDialog('<h2>Save unavailable</h2><p>Your battle could not be saved. Return to title only if you are willing to lose the current session.</p><button data-dialog="title" class="danger">RETURN WITHOUT SAVING</button><button data-dialog="close">CONTINUE BATTLE</button>');return;}
 if(result){updateUI();save();}
 renderPanel();
});
function resize(){const r=canvas.getBoundingClientRect();width=Math.max(1,r.width);height=Math.max(1,r.height);dpr=Math.min(2,devicePixelRatio||1);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);recalc();}
function recalc(){let oldCenter=camera+view/2;scale=Math.min(height/390,width/690)*zoom;view=width/scale;offsetY=height-390*scale;camera=Math.max(0,Math.min(E.W-view,oldCenter-view/2));}
new ResizeObserver(resize).observe(canvas);resize();
function moveCamera(center){camera=Math.max(0,Math.min(Math.max(0,E.W-view),center-view/2));}
function changeZoom(z,center=camera+view/2){zoom=Math.max(.7,Math.min(2.4,z));recalc();moveCamera(center);}
document.querySelectorAll('[data-camera]').forEach(b=>b.onclick=()=>{const t=b.dataset.camera;if(t==='home')moveCamera(E.baseX(0)-100);else if(t==='enemy')moveCamera(E.baseX(1)+100);else{let ours=E.active(s,0),theirs=E.active(s,1);let x=ours.length&&theirs.length?(Math.max(...ours.map(u=>u.x))+Math.min(...theirs.map(u=>u.x)))/2:E.W/2;moveCamera(x);}});
document.querySelectorAll('[data-zoom]').forEach(b=>b.onclick=()=>changeZoom(zoom*(b.dataset.zoom==='+'?1.22:.82)));
mini.addEventListener('pointerdown',e=>{let r=mini.getBoundingClientRect();moveCamera((e.clientX-r.left)/r.width*E.W)});
canvas.addEventListener('pointerdown',e=>{if(mode!=='battle')return;canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.offsetX,y:e.offsetY});if(pointers.size===1)gesture={camera,x:e.offsetX,y:e.offsetY,moved:false};else if(pointers.size===2){let p=[...pointers.values()];gesture={pinch:true,dist:Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y),zoom,world:camera+((p[0].x+p[1].x)/2)/scale}}});
canvas.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.offsetX,y:e.offsetY});if(pointers.size===2&&gesture?.pinch){let p=[...pointers.values()],dist=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);changeZoom(gesture.zoom*dist/Math.max(10,gesture.dist),gesture.world);}
 else if(gesture&&!gesture.pinch){let dx=e.offsetX-gesture.x;if(Math.abs(dx)>6)gesture.moved=true;camera=Math.max(0,Math.min(Math.max(0,E.W-view),gesture.camera-dx/scale));}});
function endPointer(e){let tap=pointers.size===1&&gesture&&!gesture.moved&&!gesture.pinch;const x=camera+e.offsetX/scale,y=(e.offsetY-offsetY)/scale;pointers.delete(e.pointerId);
 if(tap&&pendingTurret){if(y<210||y>386){showToast('Tap the highlighted ground to place the turret.');}else{const xpos=Math.round(x),reason=E.turretPlacement(s,0,pendingTurret,xpos);if(reason){showToast(reason);}else if(E.placeTurret(s,0,pendingTurret,xpos)){selectedMount=s.sides[0].mounts.findIndex(m=>m&&m.x===xpos);cancelPlacement();save();updateUI();}}}
 else if(tap&&y>175&&y<365){let near=-1,best=64;for(let i=0;i<s.sides[0].buildings.length;i++){if(!s.sides[0].buildings[i])continue;let dx=Math.abs(E.slotX(0,i,s.sides[0].buildings[i]?.type)-x),dy=Math.abs((E.slotRow(i)?284:235)-y),d=Math.hypot(dx,dy*.7);if(d<best){near=i;best=d;}}if(near>=0){selectedSlot=near;openPanel=armyPage='build';renderPanel();}else{const m=s.sides[0].mounts.findIndex(v=>v&&Math.abs(x-v.x)<45);if(m>=0){selectedMount=m;openPanel='defense';renderPanel();}}}
 if(pointers.size===0)gesture=null;else{let p=[...pointers.values()][0];gesture={camera,x:p.x,y:p.y,moved:true};}}
canvas.addEventListener('pointerup',endPointer);canvas.addEventListener('pointercancel',e=>{pointers.delete(e.pointerId);gesture=null;});
canvas.addEventListener('wheel',e=>{e.preventDefault();changeZoom(zoom*(e.deltaY<0?1.1:.91),camera+e.offsetX/scale)},{passive:false});
window.addEventListener('keydown',e=>{if(mode!=='battle'||e.target.matches('select,input,button'))return;if(e.key==='ArrowLeft'){moveCamera(camera+view/2-120);e.preventDefault()}if(e.key==='ArrowRight'){moveCamera(camera+view/2+120);e.preventDefault()}if(e.code==='Space'){moveCamera(E.baseX(0)-100);e.preventDefault()}if(e.key==='Escape'){if(pendingTurret)cancelPlacement();else{openPanel='';renderPanel();}}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='battle'){save();paused=true;updateUI()}});
window.addEventListener('pagehide',()=>save());
function poly(p,fill,stroke,line=1){ctx.beginPath();p.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=line;ctx.stroke()}}
function ellipse(x,y,rx,ry,color,stroke){ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,6.283);ctx.fillStyle=color;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke()}}
function round(x,y,w,h,r,fill,stroke){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke()}}
function line(a,b,c,d,color,w=2){ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(c,d);ctx.lineWidth=w;ctx.strokeStyle=color;ctx.lineCap='round';ctx.stroke()}
function nameplate(text,x,y,fg='#e9f0d8',bg='#142e28c9',font=11){ctx.font='700 '+font+'px system-ui';ctx.textAlign='center';let n=ctx.measureText(text).width+15;round(x-n/2,y-14,n,20,5,bg);ctx.fillStyle=fg;ctx.fillText(text,x,y);}
function bar(x,y,w,ratio,color){round(x-w/2,y,w,5,2,'#28372c');if(ratio>0)round(x-w/2,y,w*Math.min(1,ratio),5,2,color);}
function seeded(i){let t=Math.sin(i*127.1+311.7)*43758.5453;return t-Math.floor(t)}
function background(){ctx.setTransform(dpr,0,0,dpr,0,0);const sky=ctx.createLinearGradient(0,0,0,height);sky.addColorStop(0,'#457d86');sky.addColorStop(.48,'#b1ccb2');sky.addColorStop(.8,'#e2d3a2');sky.addColorStop(1,'#b2a36c');ctx.fillStyle=sky;ctx.fillRect(0,0,width,height);let sunX=width*.72-camera*.015;ellipse(sunX,height*.24,36,36,'#f4e3b3ac');ellipse(sunX,height*.24,22,22,'#fff0c8c0');
 for(let layer=0;layer<3;layer++){let col=['#7faaa2','#638f80','#4f7763'][layer],h=height*(.16+layer*.085),base=height*(.66+layer*.077);ctx.beginPath();ctx.moveTo(0,height);for(let x=-30;x<width+60;x+=23){let world=x+camera*(.035+layer*.04);let y=base-h*(.3+.36*Math.sin(world/(95-layer*17)+layer)+.20*Math.sin(world/(42-layer*6)+layer*2));ctx.lineTo(x,y);}ctx.lineTo(width,height);ctx.closePath();ctx.fillStyle=col;ctx.fill();}
 for(let i=0;i<12;i++){let x=((i*287+Math.sin(i*2.2)*80-camera*.065)%(width+240)+width+240)%(width+240)-100;let y=height*(.10+.1*seeded(i));for(let j=0;j<4;j++)ellipse(x+j*20,y+Math.sin(j)*5,29+j*3,9+j*2,'#f8f0ca50');}
}
function drawTree(x,y,size,seed){ctx.save();ctx.translate(x,y);ctx.scale(size,size);ellipse(3,4,29,7,'#213d2c42');poly([[-6,4],[-4,-56],[3,-78],[11,-58],[7,4]],'#513b2e');line(0,-38,-20,-62,'#6a4b35',5);line(3,-45,17,-64,'#6a4b35',4);for(let i=0;i<6;i++){let a=i*1.13+seed;ellipse(Math.cos(a)*20,-62+Math.sin(a)*13,24,16,i%2?'#467744':'#5e8c4b');}ellipse(0,-78,22,16,'#769950');ctx.restore();}
function drawGrove(side,idx){let n=E.NODES[idx],x=E.worldX(side,n.distance);if(x<camera-90||x>camera+view+90)return;let y=272;ellipse(x,y+4,49,13,'#426e4930');for(let j=0;j<4;j++){let a=x-27+j*18;poly([[a-8,y+4],[a-5,y-5-(j%2)*4],[a,y-15-(j%2)*3],[a+7,y-4],[a+8,y+4]],idx===2?'#b890d9':idx===1?'#eda761':'#9cd378','#4b6b49',1.2);line(a,y-12,a,y+1,'#f7e5b280',1.5);}
 if(s.sides[side].target===idx){ctx.strokeStyle=clans[side].main;ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(x,y+5,40,12,0,0,6.283);ctx.stroke();}
 nameplate(n.name,x,y-26,side===0?'#e0f1cd':'#fbe0c0','#254238bc',9);
}
function drawMount(i,j,m,c,era){
 const dir=i===0?1:-1;ctx.save();ctx.translate(0,-69);ctx.scale(dir,1);
 const wood=era===2?'#746f68':era?'#95704c':'#795c3e',edge=era===2?'#383f3c':'#44382a',trim=era===2?'#c3bca3':era?'#d6a872':'#92b777';
 line(-20,6,-29,31,edge,5);line(15,6,2,31,edge,5);round(-28,-3,56,10,3,wood,edge);round(-21,-9,42,7,2,trim,edge);
 if(!m.type){line(-12,-5,-12,-24,wood,4);line(12,-5,12,-24,wood,4);line(-12,-22,12,-22,trim,3);ellipse(0,-6,8,3,c.main,edge);}
 else if(m.type==='repeater'){round(-13,-24,28,16,4,wood,edge);line(0,-19,27,-26,edge,7);line(1,-19,27,-26,c.main,3);ellipse(-8,-25,8,9,trim,edge);ellipse(27,-26,3,3,c.light);}
 else if(m.type==='ballista'){round(-12,-17,25,10,3,wood,edge);line(-12,-18,30,-27,edge,5);line(11,-38,11,-8,trim,4);line(10,-38,29,-27,'#e0cca4',1.5);line(10,-8,29,-27,'#e0cca4',1.5);line(23,-25,37,-30,c.light,2);}
 else{line(-13,-7,-4,-27,edge,6);line(17,-7,-4,-27,wood,5);line(-4,-27,24,-55,wood,5);ellipse(24,-55,8,6,trim,edge);ellipse(-12,-10,9,7,'#af824b',edge);}
 if(m.type){for(let k=0;k<m.level;k++)ellipse(-13+k*9,5,2.5,2.5,c.light);}
 ctx.restore();
}
function drawFieldTurret(i,j,m){if(!m||m.hp<=0||m.x<camera-80||m.x>camera+view+80)return;const p=s.sides[i],c=clans[i];ctx.save();ctx.translate(m.x,312);ellipse(0,5,36,9,'#21382c55');if(i===1){drawColonyTurret(m);bar(0,-112,55,m.hp/m.maxHp,c.main);nameplate(E.factionTurretName(i,m.type,p.era)+' · FIXED',0,18,c.light,'#352746dc',9);ctx.restore();return;}if(p.era===3){drawPirateTurret(m);}else if(p.era===2){masonry(-23,-42,46,42,'#9d9b8b','#414942',3);masonry(-28,-45,56,8,'#b4ad99','#4d5149',1);}else{poly([[-27,0],[-20,-45],[20,-45],[27,0]],p.era===1?'#98744d':'#705437','#483d2a',2);line(-23,0,18,-44,'#caa776',3);line(23,0,-18,-44,'#caa776',3);round(-30,-7,60,8,3,'#7c7952','#4a4830');}if(p.era!==3)drawMount(i,j,m,c,p.era);bar(0,-126,55,m.hp/m.maxHp,c.main);nameplate(E.mountName(m.type,p.era)+' '+m.level,0,18,c.light,'#19322cde',9);if(i===0&&openPanel==='defense'&&j===selectedMount){ctx.strokeStyle='#ffe4a4';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,4,34,10,0,0,6.283);ctx.stroke();}ctx.restore();}
function masonry(x,y,w,h,color='#a49d89',edge='#4d5149',rows=3){
 round(x,y,w,h,3,color,edge);
 for(let j=1;j<rows;j++){let yy=y+j*h/rows;line(x+3,yy,x+w-3,yy,'#65695e',1.1);}
 for(let j=0;j<rows;j++){let yy=y+j*h/rows;for(let k=x+((j%2)?19:10);k<x+w-5;k+=22)line(k,yy+1,k,yy+h/rows-1,'#77796b',1);}
}
function drawStoneHQ(c){
 // Tiered citadel with flanking watch pillars, original architecture.
 masonry(-79,-52,158,52,'#a6a18c','#42483e',3);
 masonry(-61,-96,122,46,'#b0aa94','#42483e',3);
 masonry(-38,-143,76,49,'#bdb5a0','#42483e',3);
 for(const x of [-68,47]){masonry(x,-83,21,83,'#898c7b','#42483e',4);poly([[x-3,-83],[x+10,-98],[x+25,-83]],'#d4c9ae','#42483e',1.5);}
 poly([[-41,-143],[0,-163],[41,-143]],'#ded4b7','#4f554b',2);
 poly([[-22,0],[-22,-33],[0,-54],[22,-33],[22,0]],'#333d35','#d3c5a9',2.5);
 masonry(-32,-16,64,7,'#d6cbb2','#676b5d',1);
 line(-53,-57,53,-57,c.main,4);line(-32,-102,32,-102,c.main,3);
 poly([[0,-137],[16,-119],[0,-101],[-16,-119]],c.dark,'#e4d4b4',2);poly([[0,-132],[10,-119],[0,-107],[-10,-119]],c.main);
 for(const x of [-43,43])round(x-5,-82,10,15,2,'#404c41');
}
function drawStoneFacility(type,c){
 const edge='#454b42',rock='#a49f8c',light='#d6ccb0',slate='#787d71';
 const base=()=>{masonry(-35,-35,70,35,rock,edge,2);poly([[-41,-35],[-26,-58],[26,-58],[41,-35]],light,edge,2);};
 switch(type){
  case 'turret':masonry(-20,-69,40,69,slate,edge,4);masonry(-29,-75,58,12,rock,edge,1);for(let j=-27;j<30;j+=19)round(j,-87,13,13,1,light,edge);line(-5,-68,25,-57,c.main,4);ellipse(17,-60,7,5,light,edge);break;
  case 'study':masonry(-30,-64,60,64,rock,edge,3);poly([[-36,-64],[0,-91],[36,-64]],light,edge,1.7);for(let j=0;j<3;j++)line(-18,-50+j*13,18,-50+j*13,c.dark,2);poly([[0,-74],[10,-63],[0,-52],[-10,-63]],c.main,edge);break;
  case 'works':base();round(-22,-29,44,29,2,'#343d35');for(let j=0;j<4;j++)ellipse(-21+j*14,-9,8,7,j%2?slate:light,edge);line(-28,-56,24,-56,c.main,3);break;
  case 'perch':masonry(-30,-44,60,44,rock,edge,3);masonry(-39,-53,78,11,light,edge,1);for(const x of [-27,27])round(x-6,-66,10,18,2,slate,edge);line(-20,-50,20,-50,c.main,3);ellipse(0,-61,7,5,light,edge);break;
  case 'trail':masonry(-36,-21,72,21,rock,edge,1);for(const x of [-26,0,26]){poly([[x-8,-21],[x-5,-57],[x+4,-67],[x+8,-21]],slate,edge,1.8);line(x-6,-41,x+6,-41,c.main,3);}break;
  case 'pike':base();for(let j=0;j<4;j++){let x=-24+j*16;line(x,-4,x+12,-66,'#8e7551',3);poly([[x+13,-76],[x+7,-63],[x+18,-63]],'#ddd8bf',edge);}break;
  case 'glide':masonry(-30,-52,60,52,rock,edge,3);masonry(-41,-63,82,11,light,edge,1);poly([[-46,-65],[0,-108],[46,-65],[0,-80]],c.dark,edge,2);line(-41,-65,0,-80,c.main,2.5);line(0,-80,41,-65,c.main,2.5);break;
  case 'aerie':masonry(-38,-52,76,52,rock,edge,3);masonry(-43,-63,86,13,light,edge,1);for(const x of [-33,33])masonry(x-6,-89,12,31,slate,edge,2);poly([[-42,-77],[-18,-97],[18,-97],[42,-77],[16,-82],[-16,-82]],c.dark,edge,2);line(-38,-79,0,-87,c.main,2.5);line(0,-87,38,-79,c.main,2.5);ellipse(0,-62,14,8,light,edge);break;
  case 'gather':base();for(let j=-24;j<=24;j+=12){round(j-6,-22,12,20,4,'#bdad83',edge);ellipse(j,-22,6,3,'#e2cf98',edge);}break;
  case 'quarters':masonry(-36,-40,72,40,rock,edge,2);poly([[-42,-40],[0,-77],[42,-40]],light,edge,2);for(let x=-24;x<=24;x+=24)round(x-5,-29,10,15,2,'#414b3e');break;
  default:base();poly([[-12,0],[-12,-22],[0,-36],[12,-22],[12,0]],'#333d35',edge);line(-28,-40,28,-40,c.main,3);break;
 }
}
const colonyPalette=[{shell:'#996c9e',dark:'#533846',light:'#dcc0a1',glow:'#f5c57e',spine:'#bd84b8'},{shell:'#82654e',dark:'#4f3846',light:'#c3b17d',glow:'#eac68c',spine:'#a377a9'},{shell:'#85849b',dark:'#4d405e',light:'#d6c4cc',glow:'#f6b4ec',spine:'#aa92d2'}];
function colonyCrystal(x,y,h,w,p){poly([[x-w,y],[x-w*.76,y-h*.68],[x,y-h],[x+w*.82,y-h*.65],[x+w,y]],p.spine,p.dark,1.6);poly([[x,y-h],[x+w*.82,y-h*.65],[x+w,y],[x,y]],p.shell);line(x,y-h+3,x,y-3,p.light,1.3);}
function drawColonyHQ(p){
 const a=colonyPalette[0],growth=E.rivalGrowth(s);ellipse(0,-8,92,18,'#3e314f66');
 for(let j=0;j<7;j++){const x=(j-3)*25,h=24+growth*18;poly([[x-16,4],[x-7,-h],[x-18,-h-18],[x+9,-20],[x+17,2]],a.dark,'#473243',2);}
 for(const [x,w,h] of [[-58,25,76],[57,27,88],[-28,30,113],[30,32,129],[0,47,156]]){
  ellipse(x,-h*.38,w,h*.40,a.shell,a.dark);ellipse(x-4,-h*.7,w*1.26,h*.19,a.spine,a.dark);for(let j=-2;j<=2;j++)ellipse(x+j*w*.34,-h*.73+Math.abs(j)*2,3.3,3,a.light);
 }
 // Roots and crystals grow around the same heart, never replace it.
 for(const dx of [-72,65]){colonyCrystal(dx,0,10+growth*47,7+growth*7,colonyPalette[2]);line(dx,0,dx*1.25,-5-growth*13,colonyPalette[1].dark,4);}
 ellipse(0,-65,24,30,a.dark,a.light);ellipse(0,-65,15,21,a.glow,a.dark);ellipse(0,-67,6,15,'#fff2b1');for(let i=0;i<4;i++)line(-45+i*30,-20,-32+i*24,-49,a.spine,4);
 bar(0,-190,100,p.hp/E.BASE_HP,'#d3a2eb');nameplate('THORNVEIL HEART',0,-202,'#f5d1f3','#352746ed',11);
}
function drawColonyFacility(type){const species=({works:1,trail:1,glide:1,pike:2,aerie:2})[type]??0,a=colonyPalette[species];for(let j=-2;j<=2;j++)line(j*10,0,j*17,6,a.dark,4);
 if(type==='gather'){for(let j=-1;j<=1;j++){ellipse(j*21,-17,16,24,a.shell,a.dark);ellipse(j*21,-26,8,12,a.glow,a.dark);}ellipse(0,-41,27,8,a.spine,a.dark);}
 else if(type==='perch'||type==='pike'){const h=type==='pike'?79:66;line(0,0,0,-h*.75,a.dark,16);if(species===2)colonyCrystal(0,-12,h,24,a);else{ellipse(0,-h*.72,28,17,a.spine,a.dark);ellipse(-10,-h*.75,11,8,a.glow,a.dark);poly([[12,-h*.6],[36,-h*.9],[24,-h*.5]],a.light,a.dark);}}
 else if(type==='glide'||type==='aerie'){ellipse(0,-28,28,31,a.dark,a.light);const wing=type==='aerie'?41:33;poly([[-5,-42],[-wing,-76],[-wing-4,-37],[-12,-22]],a.spine,a.dark,2);poly([[5,-42],[wing,-76],[wing+4,-37],[12,-22]],a.spine,a.dark,2);ellipse(0,-28,15,23,a.shell,a.dark);ellipse(0,-39,8,8,a.glow);}
 else if(type==='works'){ellipse(0,-32,40,37,a.shell,a.dark);for(let k=-2;k<=2;k++)poly([[k*12-7,-42],[k*13,-73+Math.abs(k)*8],[k*12+8,-42]],a.spine,a.dark);ellipse(0,-17,22,13,a.dark,a.light);}
 else if(type==='trail'){for(let l=0;l<4;l++){let q=-25+l*17;ellipse(q,-18-(l%2)*9,16,20,a.shell,a.dark);ellipse(q,-28-(l%2)*9,6,6,a.glow);}}
 else{ellipse(0,-26,35,37,a.shell,a.dark);ellipse(0,-43,37,18,a.spine,a.dark);ellipse(0,-13,17,18,a.dark,a.light);ellipse(0,-20,8,8,a.glow);}
 if(species===2&&type!=='pike'&&type!=='perch')for(const x of [-25,22])colonyCrystal(x,0,35,10,a);
}
function drawColonyTurret(m){const species=({repeater:0,ballista:1,lobber:2})[m.type]??0,a=colonyPalette[species];for(const x of [-23,-8,8,23])line(x,0,x*.42,-42,a.dark,7);if(species===2)colonyCrystal(0,-18,66,24,a);else{ellipse(0,-31,25,34,a.shell,a.dark);ellipse(0,-53,30,15,a.spine,a.dark);}
 if(m.type==='repeater'){ellipse(0,-75,32,20,a.dark,a.light);ellipse(-13,-75,15,12,a.glow,a.dark);ellipse(-18,-74,5,6,'#fff0b2');}
 else if(m.type==='ballista'){poly([[-43,-73],[5,-86],[26,-73],[4,-62]],a.spine,a.dark,2);line(-42,-73,23,-73,a.light,3);poly([[-49,-73],[-31,-81],[-31,-65]],a.glow,a.dark);}
 else{ellipse(0,-64,29,23,a.shell,a.dark);ellipse(-11,-78,21,13,a.glow,a.dark);ellipse(-15,-79,10,5,a.dark);}
 for(let j=0;j<m.level;j++)ellipse(-10+j*10,-25,4,4,a.glow,a.dark);
}
function drawColonyUnit(u,worker=false){const e=0,a=colonyPalette[0],y=worker?278:338+(u.lane??0)*10,x=u.x,phase=s.time*(u.attacking?7:11)+(u.phase||0),bob=Math.sin(phase)*1.7,fly=!worker&&E.isAir(u.type),heavy=u.type==='heavy',runner=u.type==='runner',ranged=u.type==='ranged',lancer=u.type==='lancer',bomber=u.type==='bomber',size=worker?.82:heavy?1.30:runner?.86:1;
 ellipse(x,y+3,fly?24:18*size,4,'#29203c42');ctx.save();ctx.translate(x,fly?y-(bomber?125:112)+Math.sin(phase*.55)*4:y+bob);ctx.scale(-size,size);
 if(fly){let wing=bomber?34:28;poly([[-6,-12],[-wing,-31-Math.sin(phase)*6],[-wing+4,-5],[-5,4]],a.spine,a.dark,1.8);poly([[6,-12],[wing,-31+Math.sin(phase)*6],[wing-4,-5],[5,4]],a.spine,a.dark,1.8);ellipse(0,-8,bomber?18:10,bomber?22:14,a.shell,a.dark);ellipse(12,-13,9,8,a.dark,a.light);ellipse(15,-15,3.7,3.7,a.glow);if(bomber){ellipse(0,12,12,8,a.light,a.dark);line(0,4,0,13,a.dark,3);}if(e===2)colonyCrystal(0,-14,19,8,a);}
 else{const bodyY=heavy?-24:runner?-13:-18,rx=heavy?20:runner?18:14,ry=heavy?23:runner?10:14;for(let j=0;j<3;j++){let q=-rx+6+j*12,k=Math.sin(phase+j*2.2)*6;line(q,bodyY+4,q-6+k,-4,a.dark,3.7);line(q-6+k,-4,q+1+k,0,a.light,2.2);}
 ellipse(-3,bodyY,rx,ry,a.shell,a.dark);if(e===2)colonyCrystal(-5,bodyY-6,heavy?28:17,heavy?15:10,a);else if(!runner){ellipse(-4,bodyY-ry*.85,rx*1.18,ry*.43,a.spine,a.dark);for(let j=-1;j<=1;j++)ellipse(-4+j*rx*.45,bodyY-ry*.95,2.8,2.8,a.light);}
 ellipse(rx*.65,bodyY+1,10,9,a.dark,a.light);ellipse(rx*.9,bodyY-2,4.5,4.2,a.glow);ellipse(rx*1.03,bodyY-2,1.9,2,a.dark);
 if(worker){ellipse(-rx*.85,bodyY-5,8,8,a.glow,a.dark);}
 else if(ranged){line(8,bodyY+8,rx+17,bodyY+2,a.dark,6);ellipse(rx+17,bodyY+2,5,5,a.glow,a.dark);}
 else if(lancer){poly([[0,bodyY-ry],[33,bodyY-ry-4],[12,bodyY+3]],a.light,a.dark,1.5);}
 else if(heavy){poly([[rx-6,bodyY+8],[rx+20,bodyY+4],[rx+9,bodyY+19]],a.spine,a.dark,2);}
 else if(runner){poly([[-15,bodyY-7],[-30,bodyY-20],[-12,bodyY+2]],a.spine,a.dark);}
 }
 ctx.restore();if(!worker||u.hp<u.maxHp)bar(x,fly?y-(bomber?161:147):y-48*size,28*size,u.hp/u.maxHp,'#d3a2eb');
}
// Pirate-era equipment is original: brass fittings, navy canvas and dry-land shipworks.
const pirateInk='#292d35',pirateOak='#8c563b',pirateGold='#e0b46f',pirateCloth='#304b61',pirateSail='#ebd9b0',pirateAccent='#64c8b5';
function pirateWheel(x,y,r){ellipse(x,y,r,r,pirateOak,pirateInk);ellipse(x,y,r*.63,r*.63,pirateInk,pirateGold);for(let k=0;k<4;k++){let a=k*Math.PI/2;line(x,y,x+Math.cos(a)*r*.66,y+Math.sin(a)*r*.66,pirateGold,1.8);}ellipse(x,y,2.8,2.8,pirateGold);}
function pirateCrate(x,y,w=16,h=17){round(x,y,w,h,2,pirateOak,pirateInk);line(x+2,y+2,x+w-2,y+h-2,pirateGold,1.5);line(x+w-2,y+2,x+2,y+h-2,pirateGold,1.5);}
function piratePlank(x,y,w,h){round(x,y,w,h,3,pirateOak,pirateInk);for(let k=8;k<h;k+=9)line(x+2,y+k,x+w-2,y+k,'#5c3d35',1.4);line(x+3,y+3,x+w-3,y+3,pirateGold,2);}
function pirateHull(w,h){poly([[-w,-h],[w,-h],[w*.73,0],[-w*.72,0],[-w*.88,-h*.45]],pirateOak,pirateInk,2);line(-w+3,-h+5,w-3,-h+5,pirateGold,3);line(-w*.77,-h*.26,w*.77,-h*.26,'#422f30',2);}
function pirateCannon(x,y,len=32,angle=-.13,scale=1){ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(scale,scale);round(-11,-8,len+11,16,5,'#435061',pirateInk);round(len-4,-10,8,20,2,'#202c36',pirateInk);line(-7,-5,len-3,-5,'#82919b',2);round(4,-9,5,18,1,pirateGold,pirateInk);ctx.restore();}
function pirateFlag(x,y){line(x,y,x,y-31,pirateGold,2.3);poly([[x,y-31],[x+23,y-25],[x+17,y-18],[x,y-21]],pirateAccent,pirateInk,1.2);}
function drawPirateHQ(c){
 // Landlocked frigate rebuilt as an elevated fortress with sail towers and gun ports.
 piratePlank(-80,-28,160,28);ctx.save();ctx.translate(0,-10);pirateHull(84,55);ctx.restore();
 piratePlank(-63,-83,42,24);piratePlank(22,-79,49,23);for(let x=-49;x<=49;x+=25){round(x-8,-51,16,13,2,pirateInk,pirateGold);pirateCannon(x,-44,9,0,.65);}
 for(const [x,h,w] of [[-30,148,43],[30,122,36]]){line(x,-65,x,-h,pirateGold,5);line(x-w,-h+16,x+w,-h+16,pirateInk,3);poly([[x-w+3,-h+19],[x+w-3,-h+19],[x+w*.66,-h+61],[x-w*.67,-h+56]],pirateSail,pirateInk,2);line(x,-h+20,x,-h+56,'#b19474',1.4);poly([[x-11,-h+33],[x,-h+25],[x+11,-h+33],[x,-h+43]],pirateAccent,pirateInk,1.2);line(x-w,-h+16,-65,-64,pirateInk,1.5);line(x+w,-h+16,65,-63,pirateInk,1.5);}
 for(let x=-53;x<=57;x+=18)line(x,-65,x,-74,pirateGold,2);line(-58,-75,61,-75,pirateGold,2);
 round(-16,-25,32,25,4,pirateInk,pirateGold);line(0,-21,0,-1,pirateGold,2);
}
function drawPirateFacility(type){
 const awning=(w=36,y=-45)=>{poly([[-w,y],[0,y-20],[w,y],[-w,y]],pirateSail,pirateInk,2);for(let j=-w+8;j<w;j+=14)line(j,y,Math.round(j*.2),y-16,pirateAccent,2);};
 const post=(x,h)=>line(x,0,x,-h,pirateOak,5);
 switch(type){
 case 'gather':piratePlank(-40,-19,80,19);post(-34,52);line(-34,-52,13,-52,pirateGold,4);line(10,-52,10,-27,pirateInk,2);pirateCrate(0,-27,20,17);pirateCrate(-32,-17);pirateCrate(22,-19,20,19);break;
 case 'camp':piratePlank(-33,-40,66,40);awning(40,-39);round(-11,-24,22,24,2,pirateInk,pirateGold);pirateFlag(22,-37);break;
 case 'perch':piratePlank(-38,-24,76,24);for(const x of [-32,33])post(x,49);pirateCannon(-21,-26,28,-.18,.78);pirateCannon(12,-26,27,-.18,.78);line(-37,-47,38,-47,pirateGold,4);poly([[-40,-50],[40,-50],[30,-65],[-30,-65]],pirateCloth,pirateInk,2);break;
 case 'works':piratePlank(-39,-20,78,20);post(-36,76);post(31,76);line(-39,-76,35,-76,pirateGold,4);line(-31,-72,26,-25,pirateInk,2);line(26,-72,-28,-25,pirateInk,2);line(0,-76,0,-40,pirateInk,2);pirateWheel(-14,-8,9);pirateWheel(15,-8,9);pirateCannon(-10,-26,39,-.12,1);break;
 case 'trail':for(const x of [-23,23])post(x,78);line(-30,-76,30,-76,pirateGold,4);for(let y=-12;y>=-70;y-=12)line(-20,y,20,y,pirateSail,2);line(-27,-73,29,-11,pirateInk,1.8);pirateFlag(23,-75);pirateCrate(-35,-19);break;
 case 'pike':piratePlank(-33,-42,66,42);round(-15,-27,30,27,8,pirateInk);round(-26,-75,17,39,2,'#52616b',pirateInk);ellipse(-17,-82,9,5,'#dfdbcc80');for(let k=0;k<3;k++){let y=-26-k*9;line(10,y,42,y-5,pirateGold,2.5);poly([[45,y-5],[35,y-12],[36,y]],'#c4d0d4',pirateInk,1);}break;
 case 'glide':piratePlank(-40,-12,80,12);post(-29,78);post(29,78);line(-34,-78,34,-78,pirateGold,4);line(0,-78,0,-45,pirateInk,2);poly([[-33,-45],[2,-63],[36,-38],[1,-31]],pirateSail,pirateInk,2);line(-29,-45,1,-36,pirateAccent,2);ctx.save();ctx.translate(0,-15);pirateHull(24,12);ctx.restore();break;
 case 'aerie':piratePlank(-43,-20,86,20);post(-39,72);post(39,72);line(-45,-72,45,-72,pirateGold,4);ellipse(0,-65,29,17,pirateCloth,pirateInk);ellipse(0,-65,13,17,pirateSail,pirateGold);line(-18,-52,-18,-26,pirateInk,2);line(18,-52,18,-26,pirateInk,2);ctx.save();ctx.translate(0,-18);pirateHull(30,13);ctx.restore();break;
 }
}
function drawPirateTurret(m){
 piratePlank(-29,-44,58,44);line(-24,-5,23,-39,pirateGold,2.4);line(24,-5,-23,-39,pirateGold,2.4);piratePlank(-34,-52,68,10);
 if(m.type==='repeater'){line(0,-52,0,-75,pirateGold,6);pirateCannon(-8,-79,38,-.18,.85);ellipse(0,-60,11,6,pirateGold,pirateInk);}
 else if(m.type==='ballista'){pirateWheel(-16,-60,12);pirateWheel(13,-60,12);pirateCannon(-15,-80,57,-.07,1.13);}
 else{round(-23,-73,46,21,5,pirateInk,pirateGold);pirateCannon(-7,-76,38,-.86,1.32);for(let j=0;j<3;j++)ellipse(-23+j*8,-57,5,5,'#58616b',pirateInk);}
 for(let j=0;j<m.level;j++)ellipse(-10+j*10,-21,3.3,3.3,pirateAccent,pirateInk);
}
function pirateHead(x,y,skin='#d7a276',hat=true){ellipse(x,y,8,10,skin,pirateInk);ellipse(x+5,y-2,2,2,pirateInk);if(hat){poly([[x-15,y-9],[x-9,y-18],[x,y-13],[x+9,y-18],[x+14,y-9],[x,y-5]],pirateCloth,pirateInk,1.7);line(x-9,y-10,x+9,y-10,pirateGold,1.8);}else poly([[x-8,y-7],[x-8,y-14],[x+9,y-11],[x+9,y-7]],pirateAccent,pirateInk,1.4);}
function pirateLeg(x,y,step,k=1){line(x,y,x+step*k,y+11,pirateCloth,6);line(x+step*k,y+11,x+step*k+6,y+12,pirateInk,4);}
function drawPirateUnit(u,worker=false){
 const v=unitPose(u,worker),{type:t,y,phase:p}=v,step=v.moving?Math.sin(p)*8:0,hit=u.attacking?Math.sin(p)*6:0;
 if(v.air){
  const bomber=t==='bomber',alt=bomber?114:89,bob=Math.sin(p*.55)*4;
  startUnit(v,-alt+bob,bomber?37:26);
  if(bomber){ // Aerial corsair: striped gas envelope, rigging, suspended cannon hull.
   ellipse(0,-22,37,23,pirateCloth,pirateInk);ellipse(-14,-22,10,22,pirateSail,pirateInk);ellipse(13,-22,11,22,pirateSail,pirateInk);line(-35,-22,35,-22,pirateGold,2);
   line(-26,-7,-22,12,pirateInk,2);line(26,-7,22,12,pirateInk,2);
   ctx.save();ctx.translate(0,24);pirateHull(33,18);ctx.restore();pirateCannon(10,4,27,-.06,.72);pirateFlag(-19,5);
  }else{ // Narrow asymmetric sail, single outrigged pilot pod.
   poly([[-43,8],[-15,-28],[3,-32],[13,7],[-43,8]],pirateSail,pirateInk,2);poly([[4,-31],[39,-8],[19,5],[9,6]],pirateAccent,pirateInk,2);line(0,-31,0,19,pirateGold,2.5);ctx.save();ctx.translate(7,23);pirateHull(25,12);ctx.restore();pirateHead(8,5,'#d7a276',false);line(-24,13,29,13,pirateInk,2);ellipse(-26,13,9,3,pirateOak,pirateInk);
  }
  ctx.restore();finishUnit(u,worker,v,y-alt+bob-(bomber?51:42),bomber?52:38);return;
 }
 startUnit(v,v.moving?Math.sin(p*2):0,t==='heavy'?40:t==='lancer'?35:19);
 if(worker){
  // Stooped wheelbarrow operator, cloth head wrap and cargo rather than a backpack.
  pirateLeg(-17,-12,step,1);pirateLeg(-26,-12,step,-1);poly([[-29,-12],[-31,-31],[-16,-38],[-7,-17],[-12,-10]],pirateCloth,pirateInk,1.7);pirateHead(-14,-39,'#b98261',false);line(-13,-26,0,-12,'#b98261',4);line(-4,-11,30,-11,pirateOak,3);poly([[1,-22],[31,-22],[24,-5],[8,-5]],pirateOak,pirateInk,2);if(u.mode==='back')pirateCrate(7,-33,18,14);pirateWheel(25,-3,8);
 }else if(t==='heavy'){
  // Large wheeled cannon with a low, broad silhouette and its crew behind the breech.
  pirateWheel(-20,-11,13);pirateWheel(19,-11,13);piratePlank(-34,-26,65,14);pirateCannon(-15,-32,57,-.12,1.18);pirateHead(-31,-45,'#b98261');poly([[-39,-35],[-24,-36],[-20,-18],[-43,-18]],pirateCloth,pirateInk);line(-29,-29,-7,-30,'#d7a276',4);
 }else if(t==='lancer'){
  // Shoulder-fired harpoon mechanism, two crew members and long projecting shaft.
  pirateLeg(-23,-12,step,1);pirateLeg(-34,-12,step,-1);pirateLeg(1,-12,step,-1);pirateLeg(13,-12,step,1);poly([[-40,-13],[-37,-34],[-13,-34],[-9,-13]],pirateCloth,pirateInk);poly([[-4,-12],[-8,-30],[15,-35],[23,-12]],pirateOak,pirateInk);pirateHead(-24,-39,'#d7a276');pirateHead(8,-40,'#a67856',false);line(-19,-27,59,-29-hit,pirateGold,5);poly([[68,-29-hit],[52,-37-hit],[55,-29-hit],[52,-21-hit]],'#d1dad9',pirateInk,1.4);line(24,-40,24,-19,pirateInk,3);line(20,-40,44,-29-hit,pirateSail,1.5);line(20,-19,44,-29-hit,pirateSail,1.5);
 }else if(t==='runner'){
  // Forward-leaning rope runner; broad trailing line and low lunging blade.
  pirateLeg(-6,-10,step,1);line(-12,-15,-29+step,-2,pirateCloth,5);poly([[-28,-14],[-15,-37],[4,-34],[9,-18],[-8,-9]],pirateCloth,pirateInk);pirateHead(7,-40,'#b98261',false);line(-10,-25,-18,-13,'#d7a276',4);line(3,-24,19,-14-hit,'#d7a276',4);poly([[17,-17],[44,-23-hit],[49,-17-hit],[23,-9]],'#c4d0d4',pirateInk);ctx.beginPath();ctx.moveTo(-17,-22);ctx.bezierCurveTo(-53,-43,-61,-9,-33,-4);ctx.strokeStyle=pirateGold;ctx.lineWidth=3;ctx.stroke();
 }else if(t==='ranged'){
  // Kneeling deck shooter with a conspicuous long-stock gun.
  line(-8,-17,-16+step*.4,-4,pirateCloth,7);line(-16+step*.4,-4,0,-2,pirateInk,5);line(7,-16,17,-3,pirateCloth,7);poly([[-19,-16],[-17,-37],[0,-45],[15,-20],[6,-13]],pirateCloth,pirateInk);pirateHead(1,-44,'#a67856');line(7,-34,26,-31,'#d7a276',5);line(-5,-33,43,-34-hit,pirateInk,6);line(15,-35,45,-35-hit,pirateGold,2);poly([[-14,-35],[-4,-34],[-6,-26],[-17,-28]],pirateOak,pirateInk);ellipse(43,-34-hit,3,3,pirateInk);
 }else{
  // Upright cutlass fighter with distinct broad tricorn, triangular coat and long curved weapon.
  pirateLeg(-9,-13,step,1);pirateLeg(12,-13,step,-1);poly([[-22,-14],[-12,-48],[10,-48],[25,-10],[7,-4],[-2,-15],[-12,-5]],pirateCloth,pirateInk,2);line(-13,-29,16,-22,pirateGold,5);line(-4,-44,2,-26,pirateSail,3);pirateHead(0,-52,'#d7a276');line(12,-39,26,-29-hit,'#d7a276',5);line(24,-28-hit,31,-25-hit,pirateGold,3);poly([[27,-31-hit],[45,-52-hit],[50,-48-hit],[38,-23-hit],[30,-19-hit]],'#c3d0cf',pirateInk,1.5);ellipse(-17,-27,7,8,pirateOak,pirateGold);
 }
 ctx.restore();finishUnit(u,worker,v,y-(t==='guard'?75:t==='heavy'?69:64),t==='heavy'?55:t==='lancer'?42:34);
}

function drawHQ(i){const p=s.sides[i],x=E.baseX(i),c=clans[i],y=312;ctx.save();ctx.translate(x,y);ellipse(0,3,89,15,'#182b2148');
 if(i===1){drawColonyHQ(p);ctx.restore();return;}
 if(p.era===0){
 poly([[-42,0],[-34,-100],[-14,-138],[1,-104],[17,-150],[35,-97],[46,0]],'#6b4c34','#3e3729',2);
 line(-15,-16,-12,-99,'#8b6849',5);line(17,-18,12,-101,'#9d7750',3);
 for(let j=0;j<5;j++){let cx=(j-2)*26,cy=-126+(j%2)*10;ellipse(cx,cy,40,31,j%2?'#477f50':'#4b6940','#35583c');ellipse(cx-7,cy-9,28,15,'#75a15b');}
 poly([[-75,-67],[-49,-97],[-20,-68],[-44,-39]],'#a78b52','#523d29',2);poly([[26,-62],[52,-95],[80,-65],[56,-44]],'#b6a263','#523d29',2);line(-51,-78,48,-78,'#ccab6f',6);line(-35,-59,31,-59,'#5b3c2b',6);ctx.strokeStyle='#d4bd89';ctx.lineWidth=2;for(let t=-25;t<25;t+=5)line(t,-54,t,-6,'#caa77a',1);round(-16,-33,32,32,5,'#302619');
 }else if(p.era===2){
 drawStoneHQ(c);
 }else if(p.era===3){
 drawPirateHQ(c);
 }else{
 poly([[-72,0],[-63,-86],[-33,-114],[0,-139],[35,-115],[62,-86],[72,0]],'#8d643d','#4e3d2c',2.5);poly([[-80,-85],[0,-152],[80,-85],[61,-69],[0,-119],[-61,-69]],'#c4a06a','#684b31',2);for(let j=-52;j<=52;j+=13)line(j,-78,j,-2,'#533c27',3);poly([[-20,0],[-20,-45],[0,-61],[20,-45],[20,0]],'#312b20','#ddbb7f',2);for(let j=0;j<7;j++)line(-57+j*19,-87,-45+j*15,-93,c.dark,2);
 ellipse(0,-122,13,13,c.main,'#2a4c3b');poly([[0,-137],[8,-124],[0,-111],[-8,-124]],c.light);
 }
 if(p.transition>0){ctx.globalAlpha=.25+.25*Math.sin(s.time*6)**2;ellipse(0,-83,91,105,'#dfff9250','#fff3ab');ctx.globalAlpha=1;nameplate('RETOOLING '+Math.ceil(p.transition)+'s',0,-232,'#ffe2a7','#38412d');}
 line(0,p.era===0?-142:-152,0,p.era===0?-189:-190,'#503e2e',3);poly([[0,-188],[39,-181],[34,-163],[0,-171]],c.main,c.dark,1.5);poly([[10,-183],[21,-179],[10,-173]],c.light);
 bar(0,-205,100,p.hp/E.BASE_HP,i===0?'#72d8ac':'#ed8c74');nameplate(i===0?'SUNLEAF HQ':'REDFERN HQ',0,-215,c.light,'#19312bcf',11);ctx.restore();
}
// Era-exclusive champions: eight catalog entries, with bespoke art for each playable era.
function drawGiantFacility(era){
 const edge='#34392f';
 if(era===0){ // Timber gate between massive tree trunks, reinforced canopy nest.
  for(const x of [-31,31]){poly([[x-12,0],[x-9,-81],[x+4,-105],[x+11,-76],[x+13,0]],'#775139',edge,2);line(x-7,-6,x-5,-84,'#ac8555',3);ellipse(x,-98,24,15,'#6c9459',edge);}
  line(-34,-77,34,-77,'#b39763',12);line(-34,-57,34,-57,'#9f7544',7);for(const x of [-18,0,18])line(x,-74,x,-28,'#594a35',3);poly([[-48,-30],[0,-53],[48,-30],[43,-20],[-43,-20]],'#85a867',edge,2);line(-37,-30,37,-30,'#d8c589',3);
 }else if(era===1){ // Mammoth enclosure, rope palisade and broad tusk arch.
  for(let x=-38;x<=38;x+=19){line(x,0,x,-40,'#8a5d43',9);poly([[x-6,-39],[x,-51],[x+6,-39]],'#dbb47c',edge);}
  line(-44,-19,44,-19,'#cba066',5);line(-44,-31,44,-31,'#cba066',4);
  ctx.beginPath();ctx.moveTo(-39,-40);ctx.bezierCurveTo(-49,-97,-10,-113,0,-88);ctx.bezierCurveTo(10,-113,49,-97,39,-40);ctx.strokeStyle='#eadbb1';ctx.lineWidth=9;ctx.stroke();
  poly([[-18,-73],[0,-89],[18,-73],[0,-54]],'#b77a52',edge,2);line(-25,-11,25,-11,'#7f6244',4);
 }else if(era===2){ // Large rune doorway and stone hoist.
  masonry(-40,-23,80,23,'#92978c','#3f4944',2);for(const x of [-37,20])masonry(x,-91,18,81,'#777f7d',edge,4);masonry(-45,-98,90,14,'#b9b6a3',edge,1);poly([[-10,-86],[0,-98],[10,-86],[0,-74]],'#82dac5',edge,2);line(0,-84,0,-42,'#445754',3);poly([[-15,-43],[0,-56],[19,-39],[6,-22],[-15,-28]],'#8da9a1','#414c49',2);
 }else if(era===3){ // A drydock that cradles a miniature armored hull.
  piratePlank(-45,-16,90,16);for(const x of [-42,42])line(x,0,x,-92,pirateOak,7);line(-47,-92,47,-92,pirateGold,6);line(-39,-88,39,-20,pirateInk,2);line(39,-88,-39,-20,pirateInk,2);line(0,-90,0,-52,pirateGold,3);ctx.save();ctx.translate(0,-16);pirateHull(37,29);ctx.restore();pirateCannon(0,-50,32,-.07,.8);pirateFlag(-28,-65);
 }
}
function drawGiantUnit(u){
 const v=unitPose(u,false),y=v.y,p=v.phase,step=v.moving?Math.sin(p*.72)*8:0,hit=u.attacking?Math.sin(p)*8:0;
 const gold='#d7ae71',ink='#303b35',teal='#79d6bf';
 startUnit(v,Math.sin(p*1.15)*1.1,44);
 if(u.era===0){ // Towering knuckle-walking silverback with a tree-trunk swing.
  const fur='#51473c',light='#a49b87',skin='#a98261';
  for(const [x,k] of [[-20,1],[16,-1]]){line(x,-37,x+step*k,-9,fur,18);ellipse(x+step*k+4,-6,15,7,fur,ink);}
  ellipse(-6,-59,32,37,fur,ink);ellipse(-14,-66,24,28,light,ink);
  ellipse(18,-94,22,21,fur,ink);ellipse(27,-88,15,12,skin,ink);ellipse(21,-100,3,3,ink);ellipse(36,-90,3,3,ink);
  line(-20,-72,-36,-36+step,fur,19);ellipse(-34,-30+step,12,10,skin,ink);
  line(19,-70,41,-38-hit,fur,20);ellipse(40,-36-hit,13,10,skin,ink);
  line(37,-35-hit,68,-72-hit,'#7f5735',18);line(48,-47-hit,70,-75-hit,'#ac8251',5);ellipse(69,-73-hit,9,10,'#d0aa71',ink);
  poly([[-12,-69],[0,-85],[13,-69],[0,-52]],teal,ink,2);
 }else if(u.era===1){ // Giant woolly mammoth with an elevated tribal rider and sweeping tusks.
  const hide='#8e684c',dark='#543f36',ivory='#eadbb9';
  for(const [x,k] of [[-40,1],[-20,-1],[19,1],[35,-1]]){line(x,-36,x+step*k,-7,hide,14);ellipse(x+step*k+4,-4,10,5,dark,ink);}
  ellipse(-7,-51,49,32,hide,ink);ellipse(-31,-67,25,25,'#a77c54',ink);ellipse(42,-63,25,28,hide,ink);ellipse(25,-62,22,27,'#6a5442',ink);ellipse(53,-69,4,4,ink);
  ctx.beginPath();ctx.moveTo(59,-54);ctx.bezierCurveTo(83,-44,64,-12-hit,49,-20-hit);ctx.strokeStyle=hide;ctx.lineWidth=14;ctx.lineCap='round';ctx.stroke();
  for(const d of [-3,8]){ctx.beginPath();ctx.moveTo(42,-44+d);ctx.bezierCurveTo(68,-22+d,89,-32+d,84,-55+d);ctx.strokeStyle=ivory;ctx.lineWidth=5;ctx.stroke();}
  poly([[-29,-76],[22,-76],[25,-51],[-30,-51]],'#358c78',ink,2);line(-26,-74,24,-74,gold,3);line(-27,-56,22,-56,gold,3);
  round(-16,-98,28,23,4,'#a47d4f',ink);ellipse(0,-110,10,11,'#d3a27d',ink);poly([[-12,-115],[0,-126],[12,-115]],gold,ink,1.7);line(8,-99,33,-111,gold,3);
 }else if(u.era===2){ // Faceted giant with floating jade core and hammer-like arm.
  const stone='#878f8c',light='#b5b8a8',dark='#465552',facet=(pts,col,hi)=>stoneFacet(pts,col,hi,dark);
  for(const [x,k] of [[-20,1],[20,-1]]){facet([[x-13,-40],[x+13,-40],[x+step*k+16,-6],[x+step*k-16,-6]],dark,stone);}
  facet([[-40,-79],[-22,-111],[18,-111],[42,-81],[29,-38],[0,-25],[-32,-44]],stone,light);
  facet([[-18,-106],[-14,-132],[10,-138],[24,-113],[12,-102]],dark,light);line(-4,-119,13,-119,teal,4);
  poly([[-19,-78],[0,-97],[20,-78],[0,-55]],teal,ink,2.7);
  facet([[-39,-80],[-57,-72],[-62,-35+step],[-38,-26+step],[-26,-54]],dark,stone);
  facet([[31,-82],[53,-83],[61,-53-hit],[40,-42-hit],[25,-64]],stone,light);
  facet([[43,-64-hit],[72,-72-hit],[83,-53-hit],[76,-30-hit],[49,-31-hit]],dark,light);line(50,-46-hit,75,-46-hit,teal,3);
 }else{ // Armored landship with stacked decks and a broad siege gun.
  const iron='#495867',bronze='#b2935e';
  round(-61,-32,119,31,12,iron,pirateInk);for(let x=-45;x<=48;x+=23)pirateWheel(x,-14,12);
  ctx.save();ctx.translate(-4,-29);pirateHull(60,35);ctx.restore();piratePlank(-37,-82,69,22);round(-24,-108,48,26,4,iron,pirateInk);
  for(const x of [-38,-4,30]){round(x-8,-53,16,12,3,pirateInk,bronze);pirateCannon(x,-48,13,0,.62);}
  line(-23,-108,-23,-128,pirateGold,4);pirateFlag(-23,-122);pirateCannon(10,-96,72,-.12,1.3);ellipse(5,-94,14,14,iron,pirateGold);
  for(const x of [-19,15])ellipse(x,-90,4,4,teal,pirateInk);line(-45,-28,37,-28,pirateGold,2);
 }
 ctx.restore();finishUnit(u,false,v,y-(u.era===0?124:u.era===1?139:u.era===2?149:160),70);
}

// Reinforcement geometry is attached to the era's actual architecture, not a color swap.
function facilityReinforcement(i,era,level){
 if(level<2)return;
 const c=clans[i];
 if(i===1){
  for(const x of [-36,36]){colonyCrystal(x,0,35+(Math.min(3,level)-2)*16,8+(Math.min(3,level)-2)*4,colonyPalette[2]);line(x,0,x*.7,-21,colonyPalette[1].dark,5);}
  if(level>=3){for(const x of [-22,22])colonyCrystal(x,-47,26,6,colonyPalette[2]);ellipse(0,-15,8,7,'#f6b4ec','#4d405e');}return;
 }
 if(era===2){for(const x of [-41,33])masonry(x,-32-(Math.min(3,level)-2)*11,9,32+(Math.min(3,level)-2)*11,'#c0bbae','#414942',2);poly([[-12,-30],[0,-43],[12,-30],[0,-17]],'#72cbbb','#465654',2);if(level>=3){masonry(-39,-9,78,9,'#bfbca9','#414942',1);for(const x of [-36,36])poly([[x-6,-42],[x,-56],[x+6,-42]],'#83dbc6','#4d5d55',1.7);}return;}
 const plank=era===3?pirateOak:era===1?'#94613e':'#84613e',ed=era===3?pirateInk:'#4b4231',trim=era===3?pirateGold:'#d8bf82';
 for(const x of [-37,37]){line(x,0,x,-41-(Math.min(3,level)-2)*15,ed,8);line(x,0,x,-41-(Math.min(3,level)-2)*15,plank,5);line(x-4,-16,x+4,-16,trim,3);}
 round(-38,-10,76,10,2,plank,ed);line(-35,-8,35,-8,trim,2);
 poly([[-10,-30],[0,-42],[10,-30],[0,-19]],c.main,ed,1.2);
 if(level>=3){for(const x of [-35,35]){line(x,-38,x,-64,trim,2.8);poly([[x,-64],[x+15*(x<0?-1:1),-59],[x+12*(x<0?-1:1),-50],[x,-54]],c.main,ed,1.2);}line(-40,-33,40,-33,trim,3);}
}
function troopUpgradeGear(u,worker,v,level){
 if(level<2)return;
 const {era,type:t,x,y}=v,giant=t==='giant',wide=giant?45:t==='heavy'?26:worker?16:19;
 const color=u.side===1?'#b490c9':era===0?'#c6a66d':era===1?'#d7af72':era===2?'#b9ccc5':'#d5b47c',
 edge=u.side===1?'#4c3b5d':era===2?'#485451':'#3a3d32',accent=u.side===1?'#ecc6ef':'#73d7b7';
 ctx.save();ctx.translate(x,y);ctx.scale(u.side===1?-1:1,1);
 if(v.air){
  const alt=t==='bomber'?(era===3&&u.side===0?114:126):(era===3&&u.side===0?89:93),span=t==='bomber'?34:29;
  ctx.translate(0,-alt);
  for(const k of [-1,1]){poly([[k*span,-13],[k*(span+10+5*(Math.min(3,level)-2)),-20],[k*(span+9),-3],[k*(span-1),5]],color,edge,1.5);line(k*span,-12,k*(span+10),-17,accent,2);if(level>=3)ellipse(k*(span+12),-9,5,9,accent,edge);}
 }else if(worker){
  for(let q=0;q<level-1;q++){round(-wide-9,-31-8*q,17,12,3,color,edge);line(-wide-8,-25-8*q,-wide+6,-25-8*q,accent,2);}
 }else{
  const h=giant?64:t==='heavy'?38:26;
  // The upgraded shoulder/back armor sticks out beyond the original silhouette.
  poly([[-wide-8,-h-8],[-wide+5,-h-14],[-wide+12,-h],[-wide+6,-h+11],[-wide-9,-h+6]],color,edge,1.8);
  line(-wide-6,-h-5,-wide+6,-h-3,accent,2.4);
  if(level>=3){
   poly([[-wide-5,-h-10],[-wide-14,-h-24],[-wide+2,-h-17],[-wide+7,-h]],accent,edge,1.6);
   poly([[wide-4,-h-8],[wide+12,-h-12],[wide+16,-h+2],[wide+4,-h+12]],color,edge,1.8);
   line(wide+1,-h-4,wide+11,-h-4,accent,2);
  }
 }
 ctx.restore();
}

const trainingColors={power:'#e8b86c',health:'#7dd4b4',speed:'#a9d9ee',respawn:'#d3b0dd'};
function facilityTrainingMarks(b){
 if(!b.upgrades)return;const tr=E.trainingOf(b);
 for(const [j,k] of E.UPGRADE_TRACKS.entries()){
  const n=tr[k]-1;if(n<=0)continue;const x=-32+j*19;
  for(let v=0;v<n;v++)round(x,-12-v*4,12,3,1,trainingColors[k],'#253b36');
 }
 if(b.level>=4){line(-31,-28,31,-28,'#e5d09a',3);if(b.level>=5){poly([[-9,-59],[0,-69],[9,-59],[0,-51]],'#ffdf9a','#395e54',1.5);}}
}
function troopTrainingMarks(u,worker,v){
 if(u.side!==0)return;
 const tr=worker?E.gatherTraining(s.sides[0]):u.upgrades;if(!tr)return;
 const giant=u.type==='giant',h=v.air?(u.type==='bomber'?114:89):giant?64:u.type==='heavy'?38:worker?29:26;
 const wide=giant?45:u.type==='heavy'?26:worker?16:19;
 ctx.save();ctx.translate(v.x,v.y);
 for(const [j,k] of E.UPGRADE_TRACKS.entries()){
  const n=tr[k]-1;if(n<=0)continue;
  const x=(j<2?-wide-11:wide+4)+(j%2)*5,y=-h-2+(j%2)*7;
  for(let n0=0;n0<n;n0++)round(x,y-n0*3.5,4.5,3,1,trainingColors[k],'#253b36');
 }
 ctx.restore();
}
function drawBuilding(i,slot,b){const p=s.sides[i],x=E.slotX(i,slot,b?.type),y=E.slotRow(slot)?312:254,c=clans[i];if(x<camera-80||x>camera+view+80)return;ctx.save();ctx.translate(x,y);
 if(!b){ellipse(0,0,43,13,'#d9cc8d26','#b4c99e99');ctx.strokeStyle='#d8e0a8a0';ctx.setLineDash([4,4]);ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(0,0,40,12,0,0,6.28);ctx.stroke();ctx.setLineDash([]);if(i===0){nameplate('PLOT '+(slot+1),0,-15,'#e4f5d4','#33543eab',8);}ctx.restore();return;}
 ellipse(0,4,45,8,'#1a33284a');const drawType=E.getBuildingData(b.type,p.era).visualType||b.type,tribal=p.era===1,wood=tribal?'#94613e':'#7c6540',roof=tribal?'#c6a565':'#639166',edge='#42372b';
 ctx.save();ctx.scale(1+.045*(b.level-1),1+.065*(b.level-1));
 if(i===1){drawColonyFacility(drawType);facilityReinforcement(i,p.era,b.level);ctx.restore();if(b.hp<b.maxHp)bar(0,-94,42,b.hp/b.maxHp,c.main);nameplate(E.factionBuildingName(i,b.type,p.era)+' '+b.level,0,13,c.light,'#352746db',9);ctx.restore();return;}
 if(drawType==='giant'){drawGiantFacility(p.era);}
 else if(p.era===2){drawStoneFacility(drawType,c);}
 else if(p.era===3){drawPirateFacility(drawType);}
 else if(drawType==='turret'){for(const xx of [-14,14])line(xx,0,xx*.75,-59,wood,6);line(-16,-3,18,-40,wood,3);line(16,-3,-18,-40,wood,3);round(-29,-65,58,14,3,wood,edge);poly([[-33,-65],[0,-93],[33,-65]],roof,edge,2);line(-14,-55,22,-43,c.main,4);ellipse(3,-55,6,6,c.light,edge);
 }else if(drawType==='study'){poly([[-25,0],[-22,-63],[0,-78],[22,-63],[25,0]],wood,edge,2);for(let j=0;j<4;j++)ellipse(-20+j*14,-55-(j%2)*14,22,18,roof,edge);poly([[0,-71],[13,-51],[0,-30],[-13,-51]],'#9be9d4','#e3eed3',1.7);line(0,-69,0,-33,'#dbf9e2',1);
 }else if(drawType==='works'){round(-35,-40,70,40,4,wood,edge);poly([[-43,-36],[-27,-59],[26,-59],[44,-36]],roof,edge,2);round(-21,-25,42,25,2,'#463e29');for(let j=-30;j<35;j+=16)ellipse(j,-10,6,6,'#c9a66c',edge);
 }else if(drawType==='perch'){line(-19,0,-14,-53,wood,5);line(20,0,14,-53,wood,5);round(-32,-54,64,13,3,wood,edge);poly([[-40,-52],[-4,-78],[35,-53]],roof,edge,1.7);line(-16,-39,23,-39,c.main,3);ellipse(10,-43,6,5,c.light,edge);
 }else if(drawType==='trail'){round(-36,-21,72,21,3,wood,edge);for(let j=0;j<3;j++){line(-26+j*26,0,-26+j*26,-52,wood,5);line(-26+j*26,-49,-8+j*26,-49,c.main,4);}poly([[-40,-25],[0,-62],[41,-25]],roof,edge,2);line(-20,-30,20,-30,c.light,3);
 }else if(drawType==='pike'){round(-34,-37,68,37,4,wood,edge);poly([[-40,-36],[0,-70],[41,-36]],roof,edge,2);for(let j=0;j<4;j++){line(-24+j*15,-4,-13+j*15,-60,'#bd9a66',3);poly([[-13+j*15,-69],[-19+j*15,-55],[-8+j*15,-55]],c.light,edge);}
 }else if(drawType==='glide'){for(const xx of [-24,24])line(xx,0,xx,-65,wood,5);round(-37,-63,74,8,2,wood,edge);poly([[-47,-65],[0,-108],[47,-65],[0,-77]],roof,edge,2);line(-42,-65,0,-77,c.light,2);line(0,-77,42,-65,c.light,2);
 }else if(drawType==='aerie'){for(const xx of [-31,31]){line(xx,0,xx,-67,wood,7);line(xx,0,xx*.55,-57,edge,3);}round(-43,-65,86,12,3,wood,edge);poly([[-47,-67],[-22,-102],[22,-102],[47,-67],[14,-81],[-14,-81]],roof,edge,2);line(-43,-68,0,-86,c.main,3);line(0,-86,43,-68,c.main,3);ellipse(0,-56,14,8,'#ba9260',edge);line(-11,-61,11,-61,c.light,2);
 }else if(drawType==='gather'){round(-33,-34,66,34,4,wood,edge);poly([[-40,-32],[0,-68],[40,-32]],roof,edge,2);for(let j=-24;j<=24;j+=12)ellipse(j,-10,8,8,'#9db76b',edge);line(-37,-4,36,-4,'#d4b57c',3);
 }else{poly([[-36,0],[-30,-41],[0,-71],[31,-42],[37,0]],wood,edge,2);poly([[-43,-39],[0,-79],[44,-39],[31,-29],[0,-57],[-31,-29]],roof,edge,2);round(-12,-25,24,25,3,'#423626');if(tribal){for(let j=-23;j<=23;j+=10)line(j,-40,j,-7,'#d2ac73',1.6);}else{for(let j=0;j<5;j++)line(-32+j*13,-34,-28+j*12,-42,'#a3bc72',2);}}
 line(26,-45,26,-79,'#493c30',2);poly([[26,-79],[47,-75],[42,-65],[26,-68]],c.main,edge);
 if(i===0&&selectedSlot===slot&&openPanel==='build'){ctx.strokeStyle='#ffe1a2';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,1,42,11,0,0,6.28);ctx.stroke();}
 facilityReinforcement(i,p.era,b.level);facilityTrainingMarks(b);ctx.restore();if(b.hp<b.maxHp)bar(0,-92,42,b.hp/b.maxHp,c.main);nameplate(E.getBuildingName(b.type,p.era)+' '+b.level,0,13,c.light,'#1f382fd4',9);ctx.restore();
}
/* Every era uses separate original silhouettes. Combat roles share mechanics, never a sprite.
 * Ground fighters are drawn in local world coordinates; animations are driven by battle time.
 * Player: tailed primates / upright woodland clan / animated carved-stone constructs.
 * Rival: fungi / living briars / angular crystal organisms.
 */
function unitPose(u,worker){const era=worker?s.sides[u.side].era:u.era,type=worker?'worker':u.type;return{era,type,y:worker?278:338+(u.lane??0)*10,x:u.x,phase:s.time*(u.attacking?7:10)+(u.phase||0),moving:!u.attacking&&(!worker||!u.wait),air:!worker&&E.isAir(type)};}
function finishUnit(u,worker,v,top,w=29){if(!worker||u.hp<u.maxHp)bar(v.x,top,w,u.hp/u.maxHp,clans[u.side].main);}
function startUnit(v,dy=0,wide=19){ellipse(v.x,v.y+3,wide,4,'#172a2449');ctx.save();ctx.translate(v.x,v.y+dy);}
function drawCanopyUnit(u,worker=false){
 const v=unitPose(u,worker),{type:t,x,y,phase:p}=v,fur='#865d41',skin='#e0b284',edge='#4c3528',accent='#73d6b3',leaf='#6c9b51',step=v.moving?Math.sin(p)*5:0,sw=Math.sin(p)*6,hit=u.attacking?Math.sin(p)*7:0;
 if(v.air){const bomber=t==='bomber',alt=bomber?126:93,bob=Math.sin(p*.55)*4;startUnit(v,-alt+bob,bomber?28:18);
  if(bomber){ // Four-leaf canopy hammock, laden with nuts.
   for(const [cx,cy,r] of [[-24,-18,-1],[24,-18,1]]){poly([[0,-10],[cx*.65,-44],[cx*1.9,-29],[cx*1.45,-10],[cx*.7,0]],leaf,edge,2);line(0,-10,cx*1.35,-27,'#d9dda1',2);line(cx,-14,cx*.45,12,'#90754a',2);}
   poly([[-21,1],[21,1],[17,20],[-17,20]],'#a47d43',edge,2);for(let j=-1;j<=1;j++)ellipse(j*11,4+(j%2)*3,6,7,'#d2a85a',edge);line(-19,11,19,11,accent,2);ellipse(-16,-6,7,8,fur,edge);ellipse(-12,-6,5,5,skin);
  }else{ // Two tapered leaves, primate grips central vine.
   poly([[-37,-12],[-26,-32],[-11,-32],[1,-9],[-12,2]],leaf,edge,2);poly([[1,-9],[18,-35],[35,-18],[28,-3],[5,4]],'#94b96f',edge,2);line(-30,-22,0,-4,'#d7e5a1',2);line(26,-26,2,-4,'#d7e5a1',2);line(0,-10,0,6,'#77533c',2);ellipse(1,5,7,10,fur,edge);ellipse(6,-2,7,7,fur,edge);ellipse(9,-1,5,5,skin);ellipse(10,-2,1.4,1.4,edge);line(-3,7,-12,13,fur,3);line(4,8,7,17,fur,3);ctx.beginPath();ctx.moveTo(-4,9);ctx.bezierCurveTo(-20,20,-25,1,-15,0);ctx.strokeStyle=fur;ctx.lineWidth=3;ctx.stroke();}
  ctx.restore();finishUnit(u,worker,v,y-alt+bob-(bomber?51:43),bomber?48:34);return;
 }
 const heavy=t==='heavy',runner=t==='runner',sc=worker?.76:heavy?1.23:runner?.82:t==='ranged'?.9:1;startUnit(v,v.moving?Math.sin(p*2)*1.6:0,14*sc);ctx.scale(sc,sc);
 // Deliberate primate anatomy: crouched body, rounded muzzle, large ears and curled tail.
 ctx.beginPath();ctx.moveTo(-8,-13);ctx.bezierCurveTo(-30,-15,-31,-46,-17,-35);ctx.strokeStyle=fur;ctx.lineWidth=4.5;ctx.lineCap='round';ctx.stroke();
 line(-7,-12,-11+step,-1,fur,6);line(6,-12,11-step,-1,fur,6);ellipse(0,-20,heavy?14:11,14,fur,edge);ellipse(2,-21,7,10,skin);
 ellipse(-9,-37,5,6,fur,edge);ellipse(11,-37,5,6,fur,edge);ellipse(2,-37,12,12,fur,edge);ellipse(7,-34,9,8,skin);ellipse(10,-37,2,2,'#201f18');ellipse(13,-31,3,2.5,'#f0c49a');line(-7,-25,-15,-12+sw*.4,fur,5);line(7,-25,17,-16-hit,fur,5);
 if(worker){round(-22,-25,15,19,4,'#c6ae72',edge);line(-21,-18,-7,-18,'#958150',2);if(u.mode==='back')for(let j=0;j<3;j++)ellipse(-18+j*5,-26,5,4,'#81bd59',edge);}
 else{line(-8,-29,7,-10,accent,3);switch(t){
  case 'guard':line(16,-17,27,-35-hit,'#715236',6);ellipse(27,-35-hit,4,6,'#98784d',edge);break;
  case 'ranged':line(16,-17,24,-29,'#78573c',3);line(24,-29,20,-36,'#78573c',3);line(24,-29,30,-35,'#78573c',3);line(20,-36,15,-27,'#ddd1ae',1.6);line(30,-35,15,-27,'#ddd1ae',1.6);ellipse(15,-27,3,3,'#ba8153',edge);break;
  case 'heavy':line(12,-19,35,-33-hit,'#715236',13);ellipse(35,-33-hit,8,9,'#b7925b',edge);ellipse(35,-33-hit,4.5,5.5,'#a07944',edge);line(24,-27,30,-39,leaf,3);break;
  case 'runner':poly([[14,-17],[28,-25],[28,-18],[17,-12]],'#668e4c',edge,1.4);poly([[-15,-18],[-25,-25],[-25,-17],[-14,-12]],'#668e4c',edge);break;
  case 'lancer':line(10,-19,52,-26,'#9b7546',3.5);poly([[64,-28],[48,-33],[48,-21]],'#d8c99d',edge,1.3);break;
 }}
 ctx.restore();finishUnit(u,worker,v,y-51*sc,27*sc);
}
function drawClanUnit(u,worker=false){
 const v=unitPose(u,worker),{type:t,y,phase:p}=v,skin='#ad7653',skinLight='#d2a47a',edge='#362d25',cloth='#2d6b63',linen='#e2c99a',wood='#a67d47',ink='#4f4740',swing=v.moving?Math.sin(p)*7:0,hit=u.attacking?Math.sin(p)*8:0;
 if(v.air){const barge=t==='bomber',alt=barge?126:93,bob=Math.sin(p*.48)*4;startUnit(v,-alt+bob,barge?30:21);
  if(barge){ // Tall round woven balloon over a narrow rigid boat, unlike canopy hammock.
   ellipse(-3,-30,30,25,'#d4a163',edge);ellipse(-3,-30,20,25,'#e7c08a',edge);ellipse(-3,-30,8,25,'#f1d9a6',ink);line(-29,-29,23,-29,cloth,3);
   line(-23,-11,-18,7,wood,2);line(17,-11,13,7,wood,2);poly([[-29,6],[29,6],[15,18],[-19,18]],wood,edge,2);line(-25,10,23,10,cloth,4);line(17,4,17,-12,wood,2);poly([[17,-12],[31,-17],[28,-7],[17,-5]],cloth,edge);ellipse(-5,4,5,6,skinLight,edge);round(2,-1,12,9,2,'#8b795e',edge);
  }else{ // Tall silk diamond kite with asymmetrical tail and a hanging crew frame.
   poly([[-18,-22],[2,-52],[28,-20],[3,3]],linen,edge,2);poly([[2,-52],[28,-20],[3,3],[2,-20]],cloth,edge);line(-18,-22,28,-20,wood,2);line(2,-50,3,3,wood,2);line(3,3,-9,16,wood,2);line(3,3,16,16,wood,2);line(-12,17,20,17,wood,3);ellipse(4,10,5,6,skinLight,edge);round(-1,14,10,12,2,cloth,edge);line(-18,-22,-24,-6,linen,2);line(-24,-6,-36,1,cloth,3);
  }
  ctx.restore();finishUnit(u,worker,v,y-alt+bob-61,barge?48:38);return;
 }
 if(t==='heavy'){ // Log ram carried on sturdy wheels, with a masked upright operator.
  startUnit(v,0,32);for(const xx of [-19,19]){ellipse(xx,-8,9,9,ink,edge);ellipse(xx,-8,5,5,wood,edge);const angle=v.moving?p*.72:0,dx=Math.cos(angle)*5,dy=Math.sin(angle)*5;line(xx-dx,-8-dy,xx+dx,-8+dy,linen,1.5);line(xx+dy,-8-dx,xx-dy,-8+dx,linen,1.5);}
  poly([[-30,-12],[23,-12],[33,-23],[-25,-23]],wood,edge,2);round(-24,-34,52,15,3,'#ac885b',edge);poly([[28,-37],[42,-29],[28,-21]],'#7b7463',edge,2);line(-13,-34,-13,-19,cloth,5);line(11,-34,11,-19,cloth,5);
  round(-24,-48,13,18,3,cloth,edge);ellipse(-17,-52,7,9,skin,edge);poly([[-24,-58],[-18,-64],[-10,-58],[-8,-48],[-25,-48]],linen,edge);line(-21,-53,-13,-53,edge,2);line(-11,-43,3,-33,skin,4);ctx.restore();finishUnit(u,worker,v,y-69,48);return;
 }
 if(t==='runner'){ // Low four-legged mount, crouching rider with short curved blade.
  startUnit(v,0,26);const hoof=swing*.8;for(const [xx,ss] of [[-17,1],[-8,-1],[15,1],[23,-1]]){line(xx,-12,xx+hoof*ss,-1,'#584333',4);line(xx+hoof*ss,-1,xx+hoof*ss+4,-1,edge,3);}
  poly([[-26,-16],[-22,-30],[-4,-32],[12,-25],[22,-21],[31,-23],[36,-16],[23,-9],[-22,-9]],'#a78c69',edge,2);poly([[19,-23],[18,-34],[27,-24]],'#745d40',edge);ellipse(30,-19,2,2,edge);line(34,-16,39,-22,linen,2.5);line(-26,-22,-34,-31,edge,2);
  poly([[-7,-38],[8,-40],[13,-27],[-9,-27]],cloth,edge,1.6);ellipse(8,-45,7,8,skinLight,edge);poly([[0,-47],[5,-55],[15,-51],[17,-45]],linen,edge);line(10,-36,26,-30,skin,4);poly([[22,-31],[34,-40],[37,-29],[30,-23]],'#d5c4a2',edge);ctx.restore();finishUnit(u,worker,v,y-58,37);return;
 }
 const sc=worker?.85:t==='lancer'?1.09:1;startUnit(v,v.moving?Math.sin(p*2)*1.1:0,15);ctx.scale(sc,sc);
 // Upright two-leg stance, long legs, rectangular torso, no tail/round monkey ears.
 const far=swing*.85;line(-6,-23,-10+far,-4,ink,6);line(6,-23,12-far,-4,'#644b39',6);line(-10+far,-3,-3+far,-3,edge,4);line(12-far,-3,19-far,-3,edge,4);
 poly([[-12,-45],[5,-48],[14,-39],[10,-24],[14,-19],[-13,-19],[-9,-28]],worker?linen:cloth,edge,1.7);line(-11,-23,12,-23,wood,4);
 if(worker){line(-9,-43,4,-24,wood,3);round(-26,-44,18,23,2,'#b49b6f',edge);for(let j=0;j<4;j++)line(-24,-40+j*5,-10,-40+j*5,'#806a47',1.1);if(u.mode==='back')for(let j=0;j<3;j++)ellipse(-23+j*6,-45,5,4,'#d1a54e',edge);}
 ellipse(3,-54,7,10,skinLight,edge);poly([[-6,-57],[-5,-65],[1,-69],[10,-65],[12,-59],[7,-55],[-5,-55]],worker?'#ead5b4':'#d8c599',edge,1.5);if(!worker){poly([[-6,-57],[10,-58],[11,-48],[3,-44],[-4,-49]],wood,edge,1.2);line(0,-53,8,-53,edge,2.3);}else ellipse(8,-54,1.3,1.3,edge);
 line(-8,-40,-15,-29+swing*.3,skin,5);line(10,-40,20,-33-hit,skinLight,5);
 switch(t){
  case 'guard':poly([[-27,-45],[-9,-48],[-7,-17],[-18,-8],[-28,-20]],'#b78e57',edge,2);poly([[-23,-40],[-12,-42],[-12,-21],[-18,-14],[-24,-21]],cloth,edge);line(19,-33-hit,27,-49-hit,wood,4);poly([[23,-48-hit],[30,-59-hit],[37,-48-hit],[30,-42-hit]],'#e6d9ba',edge,1.5);break;
  case 'ranged':poly([[-10,-45],[-18,-48],[-24,-35],[-14,-30]],'#b68b55',edge);ctx.beginPath();ctx.moveTo(24,-58);ctx.quadraticCurveTo(48,-36,24,-13);ctx.strokeStyle=wood;ctx.lineWidth=3;ctx.stroke();line(24,-58,15,-36,linen,1.5);line(15,-36,24,-13,linen,1.5);line(15,-36,41,-36,linen,2);poly([[44,-36],[37,-39],[37,-33]],ink);break;
  case 'lancer':poly([[-10,-46],[-27,-40],[-19,-20],[-13,-27]],linen,edge);line(13,-34,61,-37-hit,wood,4);poly([[73,-38-hit],[59,-45-hit],[61,-36-hit],[57,-31-hit]],'#ded0ae',edge,1.5);break;
 }
 ctx.restore();finishUnit(u,worker,v,y-73*sc,32*sc);
}
function stoneFacet(points,base,light,edge='#454a4b'){poly(points,base,edge,1.8);const a=points[0],b=points[1],c=points[2];poly([a,b,[(b[0]+c[0])/2,(b[1]+c[1])/2]],light);}
function drawStoneUnit(u,worker=false){
 const v=unitPose(u,worker),{type:t,y,phase:p}=v,slate='#686e73',rock='#9ca59d',light='#d8d9c5',dark='#384446',jade='#81e0d1',step=v.moving?Math.sin(p*.85)*5:0,hit=u.attacking?Math.sin(p)*7:0;
 const facet=(pts,col=rock,hi=light)=>stoneFacet(pts,col,hi,dark);
 if(v.air){const bomber=t==='bomber',alt=bomber?126:93,bob=Math.sin(p*.36)*4;startUnit(v,-alt+bob,bomber?30:20);
  if(bomber){ // Massive suspended stone ring: hexagonal plates and hanging payload.
   facet([[-37,-7],[-24,-30],[24,-30],[38,-7],[25,3],[-25,3]],slate,light);
   poly([[-20,-12],[-12,-21],[12,-21],[21,-12],[10,-5],[-10,-5]],'#253e40',jade,2);ellipse(0,-12,10,7,jade,dark);for(const dx of [-23,23]){poly([[dx-7,-4],[dx+7,-4],[dx+10,8],[dx,15],[dx-9,8]],rock,dark);line(dx-5,5,dx+5,5,jade,2);}
   line(-9,2,-9,16,slate,3);line(9,2,9,16,slate,3);facet([[-13,15],[0,8],[13,15],[8,28],[-8,28]],slate,light);line(-7,18,7,18,jade,2);
  }else{ // Angular long-beaked carved bird, rigid segmented wings.
   facet([[-31,-16],[-40,-32],[-12,-26],[0,-12],[-9,1]],slate,light);facet([[0,-12],[18,-38],[37,-42],[22,-16],[8,1]],rock,light);
   facet([[-12,-7],[0,-20],[19,-14],[27,-6],[14,6],[-12,4]],rock,light);poly([[17,-13],[40,-10],[26,-4]],light,dark);ellipse(16,-10,3,2.5,jade,dark);line(-7,4,-17,12,slate,3);line(-3,4,-5,13,slate,3);
  }
  ctx.restore();finishUnit(u,worker,v,y-alt+bob-49,bomber?49:38);return;
 }
 startUnit(v,v.moving?Math.sin(p*.8)*1.4:0,t==='heavy'?32:22);
 if(worker){ // Low stone scarab porter with a cargo platform and four wedge legs.
  for(const [xx,k] of [[-20,1],[-7,-1],[9,1],[21,-1]])facet([[xx-5,-12],[xx+5,-12],[xx+step*k+6,0],[xx+step*k-4,0]],slate,rock);
  facet([[-28,-10],[-28,-22],[-12,-32],[16,-32],[29,-19],[27,-10]],rock,light);line(-20,-21,21,-21,jade,2.5);facet([[18,-18],[31,-24],[37,-16],[30,-8],[18,-9]],slate,rock);ellipse(31,-17,2.7,2.5,jade);
  round(-18,-39,30,12,2,'#a87b45',dark);if(u.mode==='back')for(let j=0;j<3;j++)facet([[-18+j*10,-40],[-13+j*10,-50],[-8+j*10,-40],[-12+j*10,-36]],light,rock);
  ctx.restore();finishUnit(u,worker,v,y-51,35);return;
 }
 if(t==='heavy'){ // Oversized block golem, crushing slab fists, faceted torso.
  const st=step*.8;for(const [xx,sg] of [[-14,1],[11,-1]])facet([[xx-8,-20],[xx+8,-20],[xx+st*sg+10,-3],[xx+st*sg-8,-3]],slate,rock);
  facet([[-30,-49],[-12,-61],[19,-57],[32,-43],[19,-18],[-18,-18]],rock,light);facet([[-31,-46],[-16,-39],[-19,-19],[-35,-15],[-40,-29]],slate,rock);facet([[19,-43],[33,-45],[43,-31-hit],[32,-21-hit],[18,-30]],slate,light);facet([[28,-31-hit],[45,-36-hit],[51,-24-hit],[42,-12-hit],[27,-18-hit]],rock,light);
  facet([[-10,-64],[1,-75],[15,-67],[19,-53],[5,-47],[-10,-54]],slate,rock);line(3,-60,14,-60,jade,4);poly([[-8,-39],[1,-48],[11,-38],[1,-27]],jade,dark,2);ctx.restore();finishUnit(u,worker,v,y-80,50);return;
 }
 if(t==='runner'){ // Fast obsidian hound; long angular four-legged outline.
  for(const [xx,k] of [[-19,1],[-7,-1],[12,1],[24,-1]])facet([[xx-4,-14],[xx+4,-15],[xx+step*k+6,-2],[xx+step*k-1,-2]],slate,rock);
  facet([[-28,-14],[-18,-32],[8,-35],[23,-23],[25,-13],[-20,-11]],dark,slate);facet([[14,-22],[23,-40],[28,-31],[37,-27],[42,-19],[28,-12],[18,-16]],slate,rock);line(29,-25,36,-24,jade,3);poly([[-25,-17],[-41,-31],[-35,-16],[-23,-7]],slate,dark,1.8);line(-16,-29,7,-31,jade,2);ctx.restore();finishUnit(u,worker,v,y-46,40);return;
 }
 if(t==='ranged'){ // Three-legged quartz throwing platform with rotating stone cup.
  for(const [xx,k] of [[-17,1],[0,-1],[18,1]])facet([[xx-4,-14],[xx+7,-14],[xx+step*k+8,-1],[xx+step*k-3,-1]],slate,rock);
  facet([[-25,-13],[-23,-32],[-4,-40],[23,-31],[27,-13]],rock,light);poly([[-10,-36],[-15,-55],[-2,-60],[10,-48],[6,-34]],slate,dark,2);line(-4,-50,18,-38-hit,slate,6);facet([[13,-48-hit],[30,-45-hit],[36,-37-hit],[26,-29-hit],[15,-34-hit]],rock,light);ellipse(26,-41-hit,5,5,jade,dark);line(-14,-24,17,-24,jade,3);ctx.restore();finishUnit(u,worker,v,y-66,40);return;
 }
 // Flint guard has a single polygonal shield body; Shard lancer has a tall segmented obelisk body.
 if(t==='guard'){
  for(const [xx,k] of [[-10,1],[9,-1]])facet([[xx-7,-13],[xx+6,-13],[xx+step*k+10,-1],[xx+step*k-7,-1]],slate,rock);
  facet([[-25,-40],[-10,-53],[12,-53],[28,-39],[18,-12],[1,-5],[-17,-15]],rock,light);facet([[-8,-48],[0,-59],[13,-52],[15,-41],[-3,-37]],slate,rock);line(3,-48,12,-48,jade,3);poly([[-11,-35],[0,-45],[13,-35],[0,-20]],jade,dark,1.5);facet([[21,-34],[36,-46-hit],[44,-37-hit],[34,-18]],slate,light);
 }else{
  for(const [xx,k] of [[-9,1],[11,-1]])facet([[xx-5,-15],[xx+5,-15],[xx+step*k+6,-1],[xx+step*k-6,-1]],slate,rock);
  facet([[-17,-15],[-15,-45],[-6,-70],[9,-58],[17,-35],[14,-15]],slate,light);facet([[-13,-48],[-6,-70],[6,-68],[15,-51],[6,-40]],rock,light);line(-2,-51,8,-51,jade,3);poly([[-5,-41],[4,-35],[-5,-22]],jade,dark);facet([[8,-37],[23,-37],[25,-26],[10,-20]],rock,light);facet([[19,-33],[68,-37-hit],[79,-32-hit],[62,-25-hit],[19,-26]],light,rock);
 }
 ctx.restore();finishUnit(u,worker,v,y-(t==='guard'?65:77),36);
}
function drawBriarUnit(u,worker=false){
 const v=unitPose(u,worker),{type:t,y,phase:p}=v,bark='#694b36',deep='#3c3d2a',leaf='#608849',lime='#a4bf68',bloom='#b783a0',eye='#f4c969',step=v.moving?Math.sin(p)*6:0;
 const thorn=(x,y,d=1)=>poly([[x-3,y],[x+5*d,y-11],[x+5,y+3]],lime,deep,1.2);
 if(v.air){const b=t==='bomber',alt=b?126:93,wave=Math.sin(p*.52)*5;startUnit(v,-alt+wave,b?30:22);ctx.scale(-1,1);
  if(b){ // Floating seed pod with a radial crown of petals and dangling roots.
   for(let j=0;j<5;j++){const xx=(j-2)*13;poly([[xx-8,-8],[xx-12,-30-Math.abs(j-2)*5],[xx,-42],[xx+12,-24],[xx+8,-8]],bloom,deep,1.6);}
   ellipse(0,-4,26,15,leaf,deep);ellipse(0,-9,13,10,eye,deep);for(let j=-2;j<=2;j++)line(j*8,6,j*11+Math.sin(p+j)*4,24,bark,3);ellipse(0,6,9,5,'#ad825d',deep);
  }else{ // Long leaf-moth with unequal fluttering lobes and narrow abdomen.
   let f=Math.sin(p)*8;poly([[-4,-8],[-44,-28-f],[-29,4],[-8,8]],leaf,deep,2);poly([[4,-8],[39,-36+f],[28,5],[7,8]],lime,deep,2);line(-39,-24-f,0,-4,bark,1.5);line(33,-30+f,0,-4,bark,1.5);ellipse(0,1,7,20,bark,deep);ellipse(5,-15,8,7,bloom,deep);line(7,-19,13,-30,bark,2);ellipse(10,-17,3,3,eye);}
  ctx.restore();finishUnit(u,worker,v,y-alt+wave-50,39);return;
 }
 startUnit(v,0,t==='heavy'?29:20);ctx.scale(-1,1);
 if(t==='runner'){ // Slithering thorn-vine; segmented length animated independently.
  for(let j=0;j<6;j++){const xx=-29+j*12,yy=-9-Math.sin(p*.9-j*.7)*5;ellipse(xx,yy,10,8,j%2?bark:leaf,deep);thorn(xx,yy-5);}
  poly([[27,-20],[37,-16],[43,-7],[33,-2],[21,-9]],leaf,deep,1.8);ellipse(35,-12,3,3,eye,deep);
 }else if(t==='heavy'){ // Broad rooted tree brute with branching arms.
  for(const xx of [-25,-12,13,24]){line(xx*.45,-22,xx+step*.5,-3,bark,8);line(xx+step*.5,-3,xx+step*.5+7,0,deep,4);}
  poly([[-27,-17],[-21,-48],[-12,-65],[1,-56],[16,-65],[29,-43],[23,-13]],bark,deep,2);for(const [xx,yy] of [[-27,-40],[20,-48],[-10,-61],[16,-58]]){line(xx,yy,xx*1.4,yy-10,bark,7);thorn(xx*1.4,yy-10);}
  round(2,-47,14,14,4,leaf,deep);ellipse(13,-40,4,4,eye,deep);line(19,-30,37,-20,bark,12);thorn(38,-22);line(-19,-29,-32,-17,bark,9);
 }else if(t==='lancer'){ // Long thorn-speared bramble walking on bent roots.
  for(const [xx,k] of [[-14,1],[0,-1],[14,1]]){line(xx,-24,xx+step*k,-12,bark,5);line(xx+step*k,-12,xx+step*k+5,0,bark,4);}
  poly([[-17,-19],[-13,-47],[4,-58],[17,-35],[15,-19]],leaf,deep,2);line(6,-38,54,-34,bark,6);poly([[67,-35],[51,-43],[54,-34],[50,-27]],lime,deep,1.6);ellipse(8,-44,5,5,eye,deep);thorn(-10,-48);
 }else if(t==='ranged'){ // Bell-shaped spitting flower with a stalk and two root feet.
  for(const xx of [-10,10]){line(xx*.4,-21,xx+step*.45,-2,bark,5);}
  line(0,-5,-3,-32,bark,8);poly([[-15,-21],[-26,-36],[-7,-31]],leaf,deep);poly([[4,-25],[25,-35],[14,-18]],lime,deep);ellipse(6,-36,19,12,bloom,deep);ellipse(20,-36,12,10,leaf,deep);ellipse(26,-36,7,6,deep,eye);ellipse(12,-42,3,3,eye,deep);
 }else{ // Bud-worker / thorn-stag guarding colony; distinct from round spores.
  for(const [xx,k] of [[-19,1],[-8,-1],[10,1],[20,-1]]){line(xx,-13,xx+step*k,-3,bark,4);line(xx+step*k,-3,xx+step*k+4,0,deep,3);}
  poly([[-28,-13],[-23,-27],[-4,-35],[16,-27],[25,-13]],leaf,deep,1.7);poly([[13,-23],[23,-36],[32,-34],[36,-22],[24,-13]],bark,deep,1.5);ellipse(29,-26,3.3,3.3,eye,deep);
  if(worker){ellipse(-9,-33,14,12,bloom,deep);if(u.mode==='back')ellipse(-9,-36,7,8,eye,deep);}
  else {line(21,-34,14,-51,bark,4);line(29,-35,37,-50,bark,4);thorn(14,-47,-1);thorn(37,-46);thorn(-18,-29);}
 }
 ctx.restore();finishUnit(u,worker,v,y-(t==='heavy'?76:t==='lancer'?68:t==='guard'?61:56),t==='heavy'?47:35);
}
function drawCrystalUnit(u,worker=false){
 const v=unitPose(u,worker),{type:t,y,phase:p}=v,shell='#696f97',pale='#cfc5f1',purple='#9b86ce',deep='#413952',glow='#ffc3f1',step=v.moving?Math.sin(p*.95)*6:0;
 const facet=(pts,col=shell,hi=pale)=>stoneFacet(pts,col,hi,deep);
 if(v.air){const big=t==='bomber',alt=big?126:93,wave=Math.sin(p*.44)*5;startUnit(v,-alt+wave,big?32:18);ctx.scale(-1,1);
  if(big){ // Multi-crystal orb with separated satellites — no wings.
   facet([[-28,-7],[-16,-35],[13,-35],[30,-7],[16,18],[-15,18]],shell,pale);poly([[-12,-8],[0,-23],[13,-8],[0,8]],glow,deep,2);for(const [j,dx] of [[0,-39],[1,37]]){let dy=-12+Math.sin(p*.5+j*3)*6;facet([[dx-9,dy],[dx,dy-15],[dx+10,dy],[dx,dy+14]],purple,pale);line(dx*.75,dy,dx*.45,-7,glow,1.7);}
   facet([[-10,22],[0,13],[10,22],[0,34]],purple,pale);
  }else{ // Narrow spinning prism dart with two slanted crystal fins.
   facet([[-26,-4],[-12,-19],[10,-13],[29,-3],[8,11],[-13,12]],shell,pale);facet([[-12,-11],[-20,-39],[3,-23],[8,-12]],purple,pale);facet([[-6,7],[-20,25],[7,18],[16,5]],purple,pale);poly([[16,-9],[32,-3],[15,5]],glow,deep,1.7);line(-15,-3,11,-3,glow,2);
  }
  ctx.restore();finishUnit(u,worker,v,y-alt+wave-47,big?51:38);return;
 }
 startUnit(v,0,t==='heavy'?29:20);ctx.scale(-1,1);
 if(t==='runner'){ // Spinning spiked crystal wheel, completely unlike plant vine or fungus.
  ctx.save();ctx.translate(0,-22);ctx.rotate(v.moving?p*.8:0);for(let j=0;j<6;j++){ctx.save();ctx.rotate(j*Math.PI/3);facet([[-5,-11],[0,-24],[7,-11]],purple,pale);ctx.restore();}facet([[-18,0],[-9,-16],[10,-16],[19,0],[9,16],[-9,16]],shell,pale);ellipse(0,0,7,7,glow,deep);ctx.restore();finishUnitAfter(51,37);
 }else if(t==='heavy'){ // Hulking mineral pillar with segmented claw arms.
  for(const [xx,k] of [[-17,1],[17,-1]])facet([[xx-8,-25],[xx+8,-25],[xx+step*k+12,-2],[xx+step*k-8,-2]],shell,purple);
  facet([[-30,-46],[-14,-57],[12,-57],[32,-42],[22,-15],[-24,-15]],shell,pale);facet([[-14,-54],[-11,-76],[5,-83],[20,-65],[15,-46]],purple,pale);poly([[-13,-36],[0,-50],[15,-36],[0,-20]],glow,deep,2);
  facet([[-30,-38],[-43,-30],[-39,-11],[-23,-13],[-22,-29]],purple,pale);facet([[22,-38],[43,-32],[48,-16],[30,-11],[24,-23]],purple,pale);line(2,-63,12,-63,glow,3);finishUnitAfter(88,47);
 }else if(t==='ranged'){ // Low prism cannon, three spiky feet and glowing aperture.
  for(const xx of [-19,0,17])facet([[xx-5,-13],[xx+6,-13],[xx+step*.5+8,0],[xx-6+step*.5,0]],shell,purple);facet([[-27,-13],[-18,-37],[0,-51],[18,-36],[25,-13]],shell,pale);facet([[-1,-38],[22,-44],[38,-33],[28,-20],[4,-21]],purple,pale);poly([[26,-38],[37,-33],[27,-25],[22,-31]],glow,deep,1.4);finishUnitAfter(58,39);
 }else if(t==='lancer'){ // Needle crystal on three angular struts.
  for(const [xx,k] of [[-16,1],[0,-1],[16,1]])facet([[xx-5,-21],[xx+6,-21],[xx+step*k+9,0],[xx+step*k-4,0]],shell,pale);
  facet([[-16,-21],[-14,-52],[0,-72],[18,-44],[14,-22]],purple,pale);facet([[5,-44],[36,-48],[67,-38],[32,-31],[9,-34]],shell,pale);poly([[39,-44],[67,-38],[41,-33]],glow,deep,1.5);finishUnitAfter(79,40);
 }else{ // Geometric eight-foot cluster with distinct worker cargo or crystal blades.
  for(const [xx,k] of [[-24,1],[-12,-1],[8,1],[22,-1]])facet([[xx-4,-13],[xx+6,-13],[xx+step*k+7,0],[xx+step*k-5,0]],shell,purple);
  facet([[-27,-11],[-19,-34],[-1,-42],[19,-34],[27,-11]],shell,pale);facet([[13,-24],[27,-33],[38,-24],[30,-13],[19,-12]],purple,pale);ellipse(30,-24,4,3,glow,deep);
  if(worker){facet([[-16,-37],[-7,-53],[8,-37],[0,-26]],purple,pale);if(u.mode==='back')facet([[-22,-40],[-17,-57],[-11,-40],[-16,-32]],pale,purple);}
  else{facet([[-25,-26],[-31,-47],[-13,-37],[-6,-24]],purple,pale);facet([[13,-26],[33,-48],[39,-29],[26,-17]],purple,pale);poly([[-6,-30],[0,-37],[6,-30],[0,-21]],glow,deep);}
  finishUnitAfter(worker?59:54,36);
 }
 function finishUnitAfter(top=32,w=37){ctx.restore();finishUnit(u,worker,v,y-top,w);}
}
function drawBattleUnit(u,worker=false){
 const e=worker?s.sides[u.side].era:u.era,v=unitPose(u,worker),lv=worker?E.gatherLevel(s.sides[u.side]):Math.max(1,Math.min(u.side===0?5:3,u.level||1)),size=1+.10*(lv-1);
 ctx.save();ctx.translate(v.x,v.y);ctx.scale(size,size);ctx.translate(-v.x,-v.y);
 troopUpgradeGear(u,worker,v,lv);
 if(u.side===0&&u.type==='giant')drawGiantUnit(u);
 else if(u.side===0){[drawCanopyUnit,drawClanUnit,drawStoneUnit,drawPirateUnit][e]?.(u,worker);}
 else{const paint=worker?drawColonyUnit:({guard:drawColonyUnit,ranged:drawColonyUnit,heavy:drawBriarUnit,runner:drawBriarUnit,lancer:drawCrystalUnit,glider:drawBriarUnit,bomber:drawCrystalUnit})[u.type];paint?.(u,worker);}
 troopTrainingMarks(u,worker,v);ctx.restore();
}
function world(){ctx.save();ctx.translate(-camera*scale,offsetY);ctx.scale(scale,scale);
 // Layered terrain: original painterly jungle edge, distant terraces and winding trail.
 ctx.fillStyle='#5e8b60';ctx.fillRect(0,219,E.W,171);
 ctx.beginPath();ctx.moveTo(0,246);for(let x=0;x<=E.W;x+=32)ctx.lineTo(x,230+Math.sin(x/66)*9+Math.sin(x/23)*4);ctx.lineTo(E.W,330);ctx.lineTo(0,330);ctx.closePath();ctx.fillStyle='#769c6a';ctx.fill();
 ctx.beginPath();ctx.moveTo(0,330);for(let x=0;x<=E.W;x+=24)ctx.lineTo(x,313+Math.sin(x/135)*8+Math.sin(x/33)*2);ctx.lineTo(E.W,390);ctx.lineTo(0,390);ctx.closePath();ctx.fillStyle='#a99b67';ctx.fill();
 ctx.fillStyle='#6e7751';ctx.fillRect(0,368,E.W,22);
 if(pendingTurret){const b=E.turretBounds(0);ctx.fillStyle='#7cf2a647';ctx.fillRect(b.min,223,b.max-b.min,145);ctx.strokeStyle='#d1ffc3';ctx.lineWidth=3;ctx.setLineDash([10,7]);ctx.strokeRect(b.min,223,b.max-b.min,145);ctx.setLineDash([]);nameplate('TURRET ZONE · NEAREST 35%',(b.min+b.max)/2,155,'#e2ffd2','#27563fdc',11);for(const m of s.sides[0].mounts)if(m){ctx.fillStyle='#e9786950';ctx.fillRect(m.x-E.TURRET_GAP,223,E.TURRET_GAP*2,145);}}
 for(let i=0;i<Math.ceil(E.W/37)+1;i++){let x=i*37+seeded(i)*19;if(x<camera-100||x>camera+view+100)continue;let y=229+seeded(i+90)*12;if(i%3!==1)drawTree(x,y,.45+seeded(i+120)*.53,i);for(let j=0;j<2;j++){let bx=x+j*13;poly([[bx,367],[bx-6,357],[bx,360],[bx+5,350],[bx+4,367]],i%2?'#68864e':'#476d42');}ellipse(x+10,327+seeded(i+33)*35,5+seeded(i)*9,2,'#7e7957a5');}
 for(let i=0;i<2;i++){if(i===0&&s.sides[i].era===3){const x=E.baseX(i);for(let k=0;k<20;k++){const bx=x-440+k*43,by=308+seeded(k+63)*22;if(bx<camera-45||bx>camera+view+45)continue;poly([[bx-16,by],[bx-9,by-5],[bx+20,by-5],[bx+15,by]],pirateOak,pirateInk,1.2);line(bx-3,by-4,bx-3,by-1,pirateGold,1.2);}}if(s.sides[i].era===2){const x=E.baseX(i);for(let k=0;k<16;k++){const bx=x-400+k*49,by=301+seeded(k+73)*19;if(bx<camera-45||bx>camera+view+45)continue;poly([[bx-13,by],[bx-10,by-8],[bx+3,by-10],[bx+14,by-3],[bx+11,by]],'#9d9985','#646c5d',1);}}if(i===1){const x=E.baseX(i),a=colonyPalette[0];for(let k=0;k<10;k++){let bx=x-350+k*64,by=312+seeded(k+83)*18;if(bx<camera-50||bx>camera+view+50)continue;ctx.save();ctx.translate(bx,by);if(k%3===0)colonyCrystal(0,0,8+E.rivalGrowth(s)*(25+seeded(k)*35),6,colonyPalette[2]);else{line(0,0,0,-24,a.dark,4);ellipse(0,-23,13,6,a.spine,a.dark);ellipse(-4,-23,3,3,a.light);}ctx.restore();}}for(let j=0;j<3;j++)drawGrove(i,j);for(let j=0;j<s.sides[i].buildings.length;j++)if((j<E.PLOTS||s.sides[i].buildings[j])&&!E.slotRow(j))drawBuilding(i,j,s.sides[i].buildings[j]);drawHQ(i);for(let j=0;j<s.sides[i].buildings.length;j++)if((j<E.PLOTS||s.sides[i].buildings[j])&&E.slotRow(j))drawBuilding(i,j,s.sides[i].buildings[j]);}
 for(let i=0;i<2;i++)s.sides[i].mounts.forEach((m,j)=>drawFieldTurret(i,j,m));
 for(const w of s.workers)if(w.x>camera-80&&w.x<camera+view+80)drawBattleUnit(w,true);
 for(const u of [...s.units].sort((a,b)=>a.lane-b.lane))if(u.x>camera-(u.type==='giant'?150:100)&&u.x<camera+view+(u.type==='giant'?150:100))drawBattleUnit(u);
 for(const f of s.effects){if(f.kind==='specialZone'){if(f.x+f.radius<camera||f.x-f.radius>camera+view)continue;const a=E.specialData(f.side,f.era),t=1-f.life/f.total;ctx.globalAlpha=Math.max(0,1-t);ellipse(f.x,333,f.radius*(.4+.6*t),23+24*t,a.color+'55',a.color);if(f.side===0&&f.era===3){for(let k=0;k<13;k++){const q=f.x+(seeded(k+117)*2-1)*f.radius,impact=Math.min(1,Math.max(0,t*1.6-k*.035));if(impact<=0)continue;const px=q-95*(1-impact),py=222+113*impact;line(px-16,py-12,px,py,'#ffe4ae',4);ellipse(px,py,6,6,'#ffba72');if(impact>.74){ellipse(q,335,14+impact*14,7,'#f8c47d');ellipse(q,325-20*impact,11+impact*8,13,'#aa765d80');}}ctx.globalAlpha=1;continue;}for(let k=0;k<13;k++){const q=f.x+(seeded(k+f.era*39)*2-1)*f.radius,yy=184+Math.min(1,t*2)*143;line(q-9,yy-34,q,yy,a.color,3);ellipse(q,yy,5+f.era*2,7,a.color);if(t>.5)ellipse(q,335,12+16*t,5,a.color);}ctx.globalAlpha=1;continue;}if(Math.max(f.x,f.fromX)<camera-50||Math.min(f.x,f.fromX)>camera+view+50)continue;let t=1-f.life/f.total,sy=f.sourceHeavyAir?212:f.sourceAir?221:f.sourceTower?247:320,ey=f.targetHeavyAir?212:f.targetAir?222:f.targetTower?265:320,px=f.fromX+(f.x-f.fromX)*t,py=sy+(ey-sy)*t-(f.kind==='blast'?60:22)*4*t*(1-t);ctx.globalAlpha=Math.min(1,f.life*6);if(f.kind==='strike'){ellipse(f.x,ey,7+t*4,3+t*3,'#fff2ae');}else{let q=Math.max(0,t-.12);line(f.fromX+(f.x-f.fromX)*q,sy+(ey-sy)*q-(f.kind==='blast'?60:22)*4*q*(1-q),px,py,f.kind==='blast'?'#ffc17a':'#fcf0bb',f.kind==='blast'?4:2);ellipse(px,py,f.kind==='blast'?5:3,f.kind==='blast'?5:2,'#fff3c3');if(t>.72)ellipse(f.x,ey,5+t*8,5+t*5,'#fff2ae');}ctx.globalAlpha=1}

 ctx.restore();
}
function drawMini(){mctx.clearRect(0,0,320,42);mctx.fillStyle='#314b39';mctx.fillRect(4,8,312,28);mctx.fillStyle='#a49a60';mctx.fillRect(4,25,312,7);let sx=x=>4+x/E.W*312;if(pendingTurret){const b=E.turretBounds(0);mctx.fillStyle='#83e9a071';mctx.fillRect(sx(b.min),8,sx(b.max)-sx(b.min),28);}for(let i=0;i<2;i++)for(const m of s.sides[i].mounts)if(m&&m.hp>0){mctx.fillStyle=clans[i].main;mctx.fillRect(sx(m.x)-2,12,4,11);}for(const u of s.units){mctx.fillStyle=clans[u.side].main;mctx.fillRect(sx(u.x),19+(u.lane??0)*3,2,3)}for(let i=0;i<2;i++){mctx.fillStyle=clans[i].main;mctx.fillRect(sx(E.baseX(i))-3,11,7,20);}mctx.strokeStyle='#f7e4af';mctx.lineWidth=1.6;mctx.strokeRect(sx(camera),4,Math.min(312,view/E.W*312),34)}
function draw(){background();world();drawMini();}
function loop(now){const dt=Math.min(.10,(now-lastTime)/1000);lastTime=now;if(running&&!paused&&!s.result){acc+=dt*speed;while(acc>=.05){E.step(s,.05);acc-=.05;}autosave+=dt;if(autosave>=15){autosave=0;save();}if(s.result)gameEnd();}
 uiTimer+=dt;if(uiTimer>=.65){uiTimer=0;updateUI();if(openPanel&&!panelHold)renderPanel();}if(toastUntil&&now>toastUntil){$('status').classList.remove('show');toastUntil=0;}draw();frame++;requestAnimationFrame(loop);}
refreshTitle();updateUI();draw();window.__emberwakeReady=true;requestAnimationFrame(loop);
if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js?v=045',{updateViaCache:'none'}).catch(()=>{});
})();
