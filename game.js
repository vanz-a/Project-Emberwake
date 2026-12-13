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
function updateUI(){let p=s.sides[0],q=s.sides[1];$('sup').textContent=Math.floor(p.supply);$('res').textContent=Math.floor(p.research);$('population').textContent=E.active(s,0).length+'/'+E.cap(s,0);$('hp').textContent=Math.ceil(pct(p.hp,E.BASE_HP))+'%';$('ehp').textContent=Math.ceil(pct(q.hp,E.BASE_HP))+'%';$('hpbar').style.width=pct(p.hp,E.BASE_HP)+'%';$('ehpbar').style.width=pct(q.hp,E.BASE_HP)+'%';$('clock').textContent=fmtTime(s.time);$('eraNumber').textContent='ERA '+rom[p.era];$('eraName').textContent=E.ERA_NAMES[p.era].toUpperCase();$('rivalEra').textContent='Thornveil: '+E.stageName(1,q.era);$('speed').textContent=speed+'×';$('pause').textContent=paused?'▶':'Ⅱ';$('pause').setAttribute('aria-label',paused?'Resume':'Pause');$('placement').hidden=!pendingTurret;
 const ev=s.events.find(e=>e.side===0);if(ev&&ev.message!==lastEvent){lastEvent=ev.message;if(mode==='battle')showToast(ev.message);}
 if(!tipDismissed&&mode==='battle'&&!pendingTurret){const next=E.eraRequirement(p.era);$('tip').hidden=false;$('tipText').textContent=!p.buildings.some(b=>b&&b.type==='gather')?'Build a '+E.getBuildingName('gather',p.era)+' to increase income from 1 to 3 workers.':!p.buildings.some(b=>b&&b.type==='camp')?'Build a '+E.getBuildingName('camp',p.era)+' to start automatic troop production.':!p.buildings.some(b=>b&&b.type==='perch')?'Build a '+E.getBuildingName('perch',p.era)+' for ranged support. Your troops advance and fight on their own.':next?'Build and upgrade your troop facilities. HQ, resource deliveries and combat generate research for your next era.':'Stone is unlocked. Use Stoneguard to hold the line and deploy era-specific specialist troops.';}
}
$('dismissTip').onclick=()=>{tipDismissed=true;$('tip').hidden=true};
$('speed').onclick=()=>{if(mode==='battle'){speed=speed===3?1:speed+1;updateUI()}};
$('pause').onclick=()=>{if(mode==='battle'){paused=!paused;updateUI();showToast(paused?'Battle paused':'Battle resumed');if(paused)save();}};

function btn(label,action,disabled=false,extra=''){return '<button data-action="'+action+'" '+(disabled?'disabled ':'')+extra+'>'+label+'</button>'}
function card(title,description,price,action,disabled=false,selected=false){return '<button class="action-card'+(selected?' selected':'')+'" data-action="'+action+'" '+(disabled?'disabled':'')+'><strong>'+title+'</strong><span>'+description+'</span><em>'+price+'</em></button>'}
const TIER_LABELS={tier1:'Tier 1',tier2:'Tier 2'};
function tierTabs(selected,keys,action){return '<div class="tier-tabs" aria-label="Troop tier">'+keys.map(k=>'<button class="'+(k===selected?'selected':'')+'" aria-pressed="'+(k===selected)+'" data-action="'+action+':'+k+'">'+TIER_LABELS[k]+'</button>').join('')+'</div>';}
function shopCard(type,p){
 const d=E.getBuildingData(type,p.era),name=E.getBuildingName(type,p.era),unitName=E.buildingUnitName(type,p.era),role=type==='gather'?'worker':d.role;
 // A blank, inert grid cell reserves the purchased card's exact coordinates.
 if(E.hasBuilding(p,type))return '<div class="shop-gap" aria-hidden="true"></div>';
 const disabled=p.supply<d.cost||E.nextBuildPlot(s,0)<0||!E.canBuildType(s,0,type);const stats=role==='worker'?E.gatherStats(s,0,1):E.unitStats(s,0,role,1);
 const detail=role==='worker'?'Resource gatherer · +2 workers':role==='guard'?'Light melee · Frontline':role==='ranged'?'Light ranged · Anti-air':role==='heavy'?'Heavy unit · Siege':role==='runner'?'Specialist melee · +'+(p.era===0?'80':'65')+'% vs ranged':role==='lancer'?'Anti-heavy · +'+(p.era===1?'90':'75')+'% vs heavy':role==='glider'?(p.era===2?'Light flying · +25% vs aircraft':'Light flying · Interceptor'):role==='bomber'?'Heavy flying · +'+[30,35,45][p.era]+'% vs HQ':d.description;
 return '<button class="action-card shop-card" data-action="construct:'+type+'" '+(disabled?'disabled':'')+'>'+
  '<strong>'+d.icon+' '+escapeHTML(unitName||name)+'</strong>'+
  '<span class="shop-role">'+escapeHTML(detail)+'</span>'+
  (unitName?'<span class="shop-facility">'+escapeHTML(name)+'</span>':'')+'<span class="shop-stats">'+stats.hp+' HP'+(role==='worker'?'': ' · '+stats.damage+' damage')+'</span>'+
  '<em>'+d.cost+' supplies</em></button>';
}
function buildingLevelTable(b,p){
 const role=E.getBuildingData(b.type,p.era).role,levels=[1,2,3],n=v=>Number.isInteger(v)?String(v):v.toFixed(1);
 const stats=levels.map(l=>role?E.unitStats(s,0,role,l):E.gatherStats(s,0,l));
 const rows=role?[['Troop health',...stats.map(d=>d.hp)],['Troop damage',...stats.map(d=>d.damage)],['Spawn cycle',...levels.map(l=>n(E.productionPeriod(s,0,b,l))+'s')],['Move speed',...stats.map(d=>n(d.speed))]]:[['Workers',...levels.map(l=>Math.min(8,1+l*2))],['Worker health',...stats.map(d=>d.hp)],['Carry yield',...stats.map(d=>Math.round(d.yieldMultiplier*100)+'%')],['Move speed',...stats.map(d=>n(d.speed))]];
 return '<div class="level-comparison"><div class="level-row level-head"><span>Building level</span>'+levels.map(l=>'<b class="'+(l===b.level?'current':'')+'">'+l+(l===b.level?' ✓':'')+'</b>').join('')+'</div>'+rows.map(([label,...values])=>'<div class="level-row"><span>'+label+'</span>'+values.map((v,j)=>'<b class="'+(j+1===b.level?'current':'')+'">'+v+'</b>').join('')+'</div>').join('')+'</div>';
}
function availableSlot(){return E.nextBuildPlot(s,0);}
function progress(n,total){return '<div class="progress"><i style="width:'+pct(n,total)+'%"></i></div>'}
function panelContent(){const p=s.sides[0];let html='',t='';
 if(openPanel==='build'){t='Army';const used=E.occupied(p);
  if(selectedSlot>=0&&!p.buildings[selectedSlot])selectedSlot=-1;
  html='<div class="objective"><span>Settlement plots</span><b>'+used+' / '+E.PLOTS+'</b></div><p>Buildings automatically occupy the first available plot. Select an owned building to manage it.</p><div class="slots">'+p.buildings.map((b,i)=>b?'<button class="slot '+(i===selectedSlot?'selected':'')+'" data-action="slot:'+i+'">'+escapeHTML(E.getBuildingName(b.type,p.era))+'<small>Lv '+b.level+'</small></button>':'<div class="slot empty-plot" aria-label="Empty location '+(i+1)+'">Empty<small>Plot '+(i+1)+'</small></div>').join('')+'</div>';
  let b=selectedSlot>=0?p.buildings[selectedSlot]:null;
  if(!b){const options=E.BUILD_TIER[buildTier];html+=tierTabs(buildTier,['tier1','tier2'],'buildTier')+
    '<p class="tier-note">'+(buildTier==='tier1'?'Core troops and resource gathering.':E.ERA_NAMES[p.era]+' specialists · higher-cost, specialized units.')+'</p>'+
    '<div class="cards shop-grid">'+options.map(type=>shopCard(type,p)).join('')+'</div>'+
    (options.every(type=>E.hasBuilding(p,type))?'<p class="tier-empty">All buildings in this tier are owned. Sell one to purchase it again.</p>':'');}
  else{let d=E.getBuildingData(b.type,p.era),cost=E.getBuildingUpgradeCost(b,p.era);html+=btn('BACK TO BUILDINGS','buildingShop',false,'class="wide"')+'<div class="detail"><h3>'+escapeHTML(E.getBuildingName(b.type,p.era))+' · Level '+b.level+'</h3><p>'+d.description+'</p><div class="objective"><span>Integrity</span><b>'+Math.ceil(b.hp)+' / '+b.maxHp+'</b></div>'+progress(b.hp,b.maxHp)+(d.role?'<div class="objective"><span>Production</span><b>'+(p.transition>0?'Retooling '+Math.ceil(p.transition)+'s':b.enabled?E.productionPeriod(s,0,b).toFixed(1)+'s / unit':'Paused')+'</b></div>':'')+buildingLevelTable(b,p)+btn(b.level>=3?'MAX LEVEL':'UPGRADE TO LV '+(b.level+1)+' · '+cost+' supplies','upgradeBuilding',b.level>=3||p.supply<cost,'class="primary"')+(d.role?btn(b.enabled?'PAUSE PRODUCTION':'RESUME PRODUCTION','toggle'): '')+btn('SELL · '+E.sellValue(b)+' supplies','sellBuilding',b.hp<=0,'class="wide danger"')+'<p class="sale-note">Resale returns up to 60% of the supplies invested, adjusted for damage. Existing troops remain.</p></div>';}
 }
 if(openPanel==='defense'){
  t='Turrets';const count=E.turretCount(p);
  html='<div class="objective"><span>'+E.ERA_NAMES[p.era]+' turrets</span><b>'+count+' / '+E.TURRET_LIMIT+'</b></div><p>Select a weapon, then tap the highlighted defensive zone. Turrets can only occupy the closest 35% of the distance from your HQ to the rival HQ.</p><div class="turret-shop">'+Object.entries(E.TURRETS[p.era]).map(([type,d])=>card(d.icon+' '+escapeHTML(d.name),d.desc+' · '+d.hp.toLocaleString('en-US')+' HP · '+d.damage+' damage · '+d.range+' range',d.cost+' supplies','deploy:'+type,count>=E.TURRET_LIMIT||p.supply<d.cost)).join('')+'</div>';
  if(count){html+='<h3 class="section-label">Deployed turrets</h3><div class="mount-grid">'+p.mounts.map((m,i)=>m&&m.hp>0?'<button class="'+(i===selectedMount?'selected':'')+'" data-action="mount:'+i+'">'+escapeHTML(E.mountName(m.type,p.era))+'<small>Lv '+m.level+'</small></button>':'<div class="empty-turret">Empty</div>').join('')+'</div>';}
  const m=p.mounts[selectedMount];if(m&&m.hp>0){const d=E.turretData(m.type,p.era),cost=E.turretUpgradeCost(m,p.era);
   html+='<div class="detail"><h3>'+escapeHTML(d.name)+' · Level '+m.level+'</h3><div class="objective"><span>Integrity</span><b>'+Math.ceil(m.hp)+' / '+m.maxHp+'</b></div>'+progress(m.hp,m.maxHp)+'<div class="objective"><span>Damage / shot</span><b>'+(d.damage+(E.tacticModifier(p,'mountDamage')>1?' base · '+(d.damage*E.tacticModifier(p,'mountDamage'))+' boosted':''))+'</b></div><div class="objective"><span>Range</span><b>'+Math.round(d.range+14*(m.level-1))+'</b></div><div class="objective"><span>Fire cycle</span><b>'+E.turretStats(m.type,p.era,m.level).rate.toFixed(2)+'s</b></div>'+btn(m.level>=3?'MAX LEVEL':'UPGRADE · '+cost+' supplies','upgradeMount',m.level>=3||p.supply<cost,'class="primary"')+btn('SELL · '+E.turretSellValue(m)+' supplies','sellTurret',false,'class="wide danger"')+'</div>';
  }
 }
 if(openPanel==='special'){
  t='Special attacks';html='<div class="objective"><span>Research available</span><b class="research-value">'+Math.floor(p.research)+'</b></div><p>Each era permanently unlocks its own attack for this battle. Research also pays for evolution. One timed troop bonus can be active at a time.</p>';
  if(p.activeSpecial!==null&&p.signal>0)html+='<div class="defense-note">'+E.TACTICS[p.activeSpecial].name+' active · '+Math.ceil(p.signal)+'s</div>';
  html+=E.ERA_NAMES.map((name,e)=>{const a=E.TACTICS[e];if(!a||e>p.era)return '<div class="special-locked"><strong>'+escapeHTML(name)+'</strong><span>'+(a?'Unlock by evolving':'Coming in a future version')+'</span></div>';
   return '<div class="detail special-card"><div class="objective"><h3>'+escapeHTML(a.name)+'</h3><span class="special-era">'+name+'</span></div><p>'+escapeHTML(a.description)+'</p>'+btn(p.specialCooldowns[e]>0?'READY IN '+Math.ceil(p.specialCooldowns[e])+'s':'ACTIVATE · '+a.cost+' research','special:'+e,!E.canSpecial(s,0,e),'class="primary"')+'</div>';
  }).join('');
 }
 if(openPanel==='gather'){t='Army';const g=E.gatherStats(s,0);html='<p>Foragers carry supplies to your headquarters. Longer routes pay more but expose workers to attack. Upgrade the resource building to improve worker count, health, movement and carry yield.</p><div class="detail"><div class="objective"><span>Workers</span><b>'+s.workers.filter(w=>w.side===0).length+' / '+E.workerGoal(s,0)+'</b></div><div class="objective"><span>Supplies delivered</span><b>'+Math.floor(p.gathered)+'</b></div><div class="objective"><span>Gathering level</span><b>'+g.level+' / 3</b></div><div class="objective"><span>Carry yield</span><b>'+Math.round(g.yieldMultiplier*100)+'%</b></div></div><div class="cards">'+E.NODES.map((n,i)=>card(n.name,['Safe route','Exposed route','Contested route'][i],Math.round(n.yield*g.yieldMultiplier)+' supplies / trip','route:'+i,false,p.target===i)).join('')+'</div>';}
 if(openPanel==='era'){
  t='Evolution';html='<p>Advance with supplies, research and enemy defeats. All troop-producing buildings are sold and all your troops and foragers leave the field. Field turrets remain active. Rebuild your army for the new era.</p><div class="timeline">'+E.ERA_NAMES.map((name,i)=>'<div class="'+(i===p.era?'current':i>=E.PLAYABLE_ERAS?'future':'')+'"><small>'+rom[i]+'</small>'+name+(i>=E.PLAYABLE_ERAS?' · soon':'')+'</div>').join('')+'</div>';
  if(p.lastEvolution&&p.lastEvolution.era===p.era){const e=p.lastEvolution;html+='<div class="defense-note"><strong>Last evolution</strong><div>'+e.sold+' buildings sold · +'+e.refund.toLocaleString('en-US')+' supplies credited</div><div>'+e.troops+' troops and '+e.workers+' foragers retired.'+(p.transition>0?' Retooling: '+Math.ceil(p.transition)+'s.':'')+'</div></div>';}
  const r=E.eraRequirement(p.era);
  if(r){const next=E.ERA_NAMES[p.era+1],q=E.evolutionPreview(s,0);html+='<div class="detail"><h3>Unlock '+next+'</h3><div class="objective"><span>Supplies</span><b>'+Math.floor(p.supply)+' / '+r.supply+'</b></div>'+progress(p.supply,r.supply)+'<div class="objective"><span>Research</span><b>'+Math.floor(p.research)+' / '+r.research+'</b></div>'+progress(p.research,r.research)+'<div class="objective"><span>Rival fighters defeated (total)</span><b>'+p.kills+' / '+r.kills+'</b></div>'+progress(p.kills,r.kills)+'<div class="evolution-preview"><h3>Army reset on advance</h3><div class="objective"><span>Buildings sold</span><b>'+q.sold+'</b></div><div class="objective"><span>Resale credit</span><b class="credit-value">+'+q.refund.toLocaleString('en-US')+' supplies</b></div><div class="objective"><span>Troops and foragers retired</span><b>'+q.troops+' + '+q.workers+'</b></div>'+(p.supply>=r.supply?'<div class="objective"><span>Supplies after advance</span><b>'+q.afterSupply.toLocaleString('en-US')+'</b></div>':'')+'<p>Resale returns 60% of invested supplies, adjusted for damage. The evolution cost must be affordable before the refund. Unlock '+E.TACTICS[p.era+1].name+' and keep prior special attacks.</p></div>'+(p.transition>0?'<p>Retooling: '+Math.ceil(p.transition)+'s remaining.</p>':'')+btn('ADVANCE TO '+next.toUpperCase(),'evolve',!E.canEvolve(s,0),'class="primary"')+'</div>';}
  else html+='<div class="detail"><h3>'+E.ERA_NAMES[p.era]+' era unlocked</h3><p>Rebuild your settlement to train '+E.ERA_NAMES[p.era]+' units.'+(p.transition>0?' Retooling: '+Math.ceil(p.transition)+'s remaining.':'')+' Pirate and later eras will arrive in future versions.</p></div>';
 }
 if(openPanel==='menu'){t='Settings';let total=stats();html='<div class="detail"><div class="objective"><span>Difficulty</span><b>'+s.difficulty+'</b></div><div class="objective"><span>Skirmishes won</span><b>'+(total.victories||0)+'</b></div><div class="objective"><span>Battle time</span><b>'+fmtTime(s.time)+'</b></div></div>'+btn('SAVE BATTLE','save',false,'class="wide primary"')+btn(paused?'RESUME BATTLE':'PAUSE BATTLE','pause',false,'class="wide"')+btn('SAVE & RETURN TO TITLE','title',false,'class="wide"')+'<p class="credits">V0.3.4 · Original code and artwork by VANZ-A Game Design. Skirmish prototype. Mid-battle autosave every 15 seconds.</p>';}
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
 if(cmd==='upgradeBuilding')result=E.upgradeBuilding(s,0,selectedSlot);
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
function drawFieldTurret(i,j,m){if(!m||m.hp<=0||m.x<camera-80||m.x>camera+view+80)return;const p=s.sides[i],c=clans[i];ctx.save();ctx.translate(m.x,312);ellipse(0,5,36,9,'#21382c55');if(i===1){drawColonyTurret(m,p.era);bar(0,-112,55,m.hp/m.maxHp,c.main);nameplate(E.factionTurretName(i,m.type,p.era)+' '+m.level,0,18,c.light,'#352746dc',9);ctx.restore();return;}if(p.era===2){masonry(-23,-42,46,42,'#9d9b8b','#414942',3);masonry(-28,-45,56,8,'#b4ad99','#4d5149',1);}else{poly([[-27,0],[-20,-45],[20,-45],[27,0]],p.era===1?'#98744d':'#705437','#483d2a',2);line(-23,0,18,-44,'#caa776',3);line(23,0,-18,-44,'#caa776',3);round(-30,-7,60,8,3,'#7c7952','#4a4830');}drawMount(i,j,m,c,p.era);bar(0,-126,55,m.hp/m.maxHp,c.main);nameplate(E.mountName(m.type,p.era)+' '+m.level,0,18,c.light,'#19322cde',9);if(i===0&&openPanel==='defense'&&j===selectedMount){ctx.strokeStyle='#ffe4a4';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,4,34,10,0,0,6.283);ctx.stroke();}ctx.restore();}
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
function drawColonyHQ(p){const a=colonyPalette[p.era];ellipse(0,-8,92,18,'#3e314f66');for(let j=0;j<7;j++){let x=(j-3)*25;poly([[x-16,4],[x-7,-24],[x-18,-42],[x+9,-20],[x+17,2]],a.dark,'#473243',2);}
 if(p.era===2){for(const [x,w,h] of [[-58,28,96],[57,30,110],[-31,24,132],[28,25,143],[0,39,177]])colonyCrystal(x,0,h,w,a);}
 else{for(const [x,w,h] of [[-58,25,76],[57,27,88],[-28,30,113],[30,32,129],[0,47,156]]){ellipse(x,-h*.38,w,h*.40,a.shell,a.dark);ellipse(x-4,-h*.7,w*1.26,h*.19,a.spine,a.dark);for(let j=-2;j<=2;j++)ellipse(x+j*w*.34,-h*.73+Math.abs(j)*2,3.3,3,a.light);if(p.era===1){for(const j of [-1,1])poly([[x+j*w*.5,-h*.44],[x+j*w*1.35,-h*.78],[x+j*w*.9,-h*.27]],a.spine,a.dark,1.4);}}}
 ellipse(0,-65,24,30,a.dark,a.light);ellipse(0,-65,15,21,a.glow,a.dark);ellipse(0,-67,6,15,'#fff2b1');for(let i=0;i<4;i++)line(-45+i*30,-20,-32+i*24,-49,a.spine,4);
 if(p.transition>0){nameplate('METAMORPHOSIS '+Math.ceil(p.transition)+'s',0,-199,'#fff0ca','#4e3857',11);}
 bar(0,-190,100,p.hp/E.BASE_HP,'#d3a2eb');nameplate('THORNVEIL HEART',0,-202,'#f5d1f3','#352746ed',11);
}
function drawColonyFacility(type,era){const a=colonyPalette[era];for(let j=-2;j<=2;j++)line(j*10,0,j*17,6,a.dark,4);
 if(type==='gather'){for(let j=-1;j<=1;j++){ellipse(j*21,-17,16,24,a.shell,a.dark);ellipse(j*21,-26,8,12,a.glow,a.dark);}ellipse(0,-41,27,8,a.spine,a.dark);}
 else if(type==='perch'||type==='pike'){const h=type==='pike'?79:66;line(0,0,0,-h*.75,a.dark,16);if(era===2)colonyCrystal(0,-12,h,24,a);else{ellipse(0,-h*.72,28,17,a.spine,a.dark);ellipse(-10,-h*.75,11,8,a.glow,a.dark);poly([[12,-h*.6],[36,-h*.9],[24,-h*.5]],a.light,a.dark);}}
 else if(type==='glide'||type==='aerie'){ellipse(0,-28,28,31,a.dark,a.light);const wing=type==='aerie'?41:33;poly([[-5,-42],[-wing,-76],[-wing-4,-37],[-12,-22]],a.spine,a.dark,2);poly([[5,-42],[wing,-76],[wing+4,-37],[12,-22]],a.spine,a.dark,2);ellipse(0,-28,15,23,a.shell,a.dark);ellipse(0,-39,8,8,a.glow);}
 else if(type==='works'){ellipse(0,-32,40,37,a.shell,a.dark);for(let k=-2;k<=2;k++)poly([[k*12-7,-42],[k*13,-73+Math.abs(k)*8],[k*12+8,-42]],a.spine,a.dark);ellipse(0,-17,22,13,a.dark,a.light);}
 else if(type==='trail'){for(let l=0;l<4;l++){let q=-25+l*17;ellipse(q,-18-(l%2)*9,16,20,a.shell,a.dark);ellipse(q,-28-(l%2)*9,6,6,a.glow);}}
 else{ellipse(0,-26,35,37,a.shell,a.dark);ellipse(0,-43,37,18,a.spine,a.dark);ellipse(0,-13,17,18,a.dark,a.light);ellipse(0,-20,8,8,a.glow);}
 if(era===2&&type!=='pike'&&type!=='perch')for(const x of [-25,22])colonyCrystal(x,0,35,10,a);
}
function drawColonyTurret(m,era){const a=colonyPalette[era];for(const x of [-23,-8,8,23])line(x,0,x*.42,-42,a.dark,7);if(era===2)colonyCrystal(0,-18,66,24,a);else{ellipse(0,-31,25,34,a.shell,a.dark);ellipse(0,-53,30,15,a.spine,a.dark);}
 if(m.type==='repeater'){ellipse(0,-75,32,20,a.dark,a.light);ellipse(-13,-75,15,12,a.glow,a.dark);ellipse(-18,-74,5,6,'#fff0b2');}
 else if(m.type==='ballista'){poly([[-43,-73],[5,-86],[26,-73],[4,-62]],a.spine,a.dark,2);line(-42,-73,23,-73,a.light,3);poly([[-49,-73],[-31,-81],[-31,-65]],a.glow,a.dark);}
 else{ellipse(0,-64,29,23,a.shell,a.dark);ellipse(-11,-78,21,13,a.glow,a.dark);ellipse(-15,-79,10,5,a.dark);}
 for(let j=0;j<m.level;j++)ellipse(-10+j*10,-25,4,4,a.glow,a.dark);
}
function drawColonyUnit(u,worker=false){const e=worker?s.sides[1].era:u.era,a=colonyPalette[e],y=worker?278:338+(u.lane??0)*10,x=u.x,phase=s.time*(u.attacking?7:11)+(u.phase||0),bob=Math.sin(phase)*1.7,fly=!worker&&E.isAir(u.type),heavy=u.type==='heavy',runner=u.type==='runner',ranged=u.type==='ranged',lancer=u.type==='lancer',bomber=u.type==='bomber',size=worker?.82:heavy?1.30:runner?.86:1;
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
function drawHQ(i){const p=s.sides[i],x=E.baseX(i),c=clans[i],y=312;ctx.save();ctx.translate(x,y);ellipse(0,3,89,15,'#182b2148');
 if(i===1){drawColonyHQ(p);ctx.restore();return;}
 if(p.era===0){
 poly([[-42,0],[-34,-100],[-14,-138],[1,-104],[17,-150],[35,-97],[46,0]],'#6b4c34','#3e3729',2);
 line(-15,-16,-12,-99,'#8b6849',5);line(17,-18,12,-101,'#9d7750',3);
 for(let j=0;j<5;j++){let cx=(j-2)*26,cy=-126+(j%2)*10;ellipse(cx,cy,40,31,j%2?'#477f50':'#4b6940','#35583c');ellipse(cx-7,cy-9,28,15,'#75a15b');}
 poly([[-75,-67],[-49,-97],[-20,-68],[-44,-39]],'#a78b52','#523d29',2);poly([[26,-62],[52,-95],[80,-65],[56,-44]],'#b6a263','#523d29',2);line(-51,-78,48,-78,'#ccab6f',6);line(-35,-59,31,-59,'#5b3c2b',6);ctx.strokeStyle='#d4bd89';ctx.lineWidth=2;for(let t=-25;t<25;t+=5)line(t,-54,t,-6,'#caa77a',1);round(-16,-33,32,32,5,'#302619');
 }else if(p.era===2){
 drawStoneHQ(c);
 }else{
 poly([[-72,0],[-63,-86],[-33,-114],[0,-139],[35,-115],[62,-86],[72,0]],'#8d643d','#4e3d2c',2.5);poly([[-80,-85],[0,-152],[80,-85],[61,-69],[0,-119],[-61,-69]],'#c4a06a','#684b31',2);for(let j=-52;j<=52;j+=13)line(j,-78,j,-2,'#533c27',3);poly([[-20,0],[-20,-45],[0,-61],[20,-45],[20,0]],'#312b20','#ddbb7f',2);for(let j=0;j<7;j++)line(-57+j*19,-87,-45+j*15,-93,c.dark,2);
 ellipse(0,-122,13,13,c.main,'#2a4c3b');poly([[0,-137],[8,-124],[0,-111],[-8,-124]],c.light);
 }
 if(p.transition>0){ctx.globalAlpha=.25+.25*Math.sin(s.time*6)**2;ellipse(0,-83,91,105,'#dfff9250','#fff3ab');ctx.globalAlpha=1;nameplate('RETOOLING '+Math.ceil(p.transition)+'s',0,-232,'#ffe2a7','#38412d');}
 line(0,p.era===0?-142:-152,0,p.era===0?-189:-190,'#503e2e',3);poly([[0,-188],[39,-181],[34,-163],[0,-171]],c.main,c.dark,1.5);poly([[10,-183],[21,-179],[10,-173]],c.light);
 bar(0,-205,100,p.hp/E.BASE_HP,i===0?'#72d8ac':'#ed8c74');nameplate(i===0?'SUNLEAF HQ':'REDFERN HQ',0,-215,c.light,'#19312bcf',11);ctx.restore();
}
function drawBuilding(i,slot,b){const p=s.sides[i],x=E.slotX(i,slot,b?.type),y=E.slotRow(slot)?312:254,c=clans[i];if(x<camera-80||x>camera+view+80)return;ctx.save();ctx.translate(x,y);
 if(!b){ellipse(0,0,43,13,'#d9cc8d26','#b4c99e99');ctx.strokeStyle='#d8e0a8a0';ctx.setLineDash([4,4]);ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(0,0,40,12,0,0,6.28);ctx.stroke();ctx.setLineDash([]);if(i===0){nameplate('PLOT '+(slot+1),0,-15,'#e4f5d4','#33543eab',8);}ctx.restore();return;}
 ellipse(0,4,45,8,'#1a33284a');const drawType=E.getBuildingData(b.type,p.era).visualType||b.type,tribal=p.era===1,wood=tribal?'#94613e':'#7c6540',roof=tribal?'#c6a565':'#639166',edge='#42372b';
 if(i===1){drawColonyFacility(drawType,p.era);if(b.hp<b.maxHp)bar(0,-94,42,b.hp/b.maxHp,c.main);nameplate(E.factionBuildingName(i,b.type,p.era)+' '+b.level,0,13,c.light,'#352746db',9);ctx.restore();return;}
 if(p.era===2){drawStoneFacility(drawType,c);}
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
 if(b.hp<b.maxHp)bar(0,-92,42,b.hp/b.maxHp,c.main);nameplate(E.getBuildingName(b.type,p.era)+' '+b.level,0,13,c.light,'#1f382fd4',9);ctx.restore();
}
function drawMonkey(u,worker=false){if(u.side===1){drawColonyUnit(u,worker);return;}const c=clans[u.side],dir=u.side===0?1:-1;let y=worker?278:338+(u.lane??0)*10,x=u.x,phase=s.time*(u.attacking?7:10)+(u.phase||0),bob=u.attacking?0:Math.sin(phase)*2.5,heavy=u.type==='heavy',ranged=u.type==='ranged',runner=u.type==='runner',lancer=u.type==='lancer',glider=u.type==='glider',bomber=u.type==='bomber',tribal=u.era===1,stone=(worker?s.sides[u.side].era:u.era)===2;let size=worker?.7:heavy?1.23:runner?.78:ranged?.88:1;
 if(bomber&&!worker){const gy=y-126+Math.sin(phase*.52)*4;ellipse(x,y+2,27,5,'#1b302834');ctx.save();ctx.translate(x,gy);ctx.scale(dir,1);
 const sail=stone?'#bbb7a0':tribal?'#bd9861':'#92b573',rim=stone?'#555e52':'#5e503c';
 poly([[-47,-18],[-27,-42],[-8,-31],[2,-17],[22,-42],[47,-19],[16,-3],[-20,-3]],sail,rim,2);line(-42,-18,-7,-6,c.main,3);line(23,-38,17,-6,c.main,3);
 line(-28,-29,-12,8,'#8c7758',2);line(29,-29,12,8,'#8c7758',2);
 poly([[-18,1],[18,1],[13,20],[-13,20]],stone?'#999784':'#a67b4d',c.dark,2);line(-13,6,13,6,c.light,2);
 ellipse(-7,-1,7,8,'#b99166',rim);ellipse(-4,-3,1.6,1.6,c.dark);ellipse(9,8,6,6,stone?'#d8d0af':'#ac8f54',rim);ellipse(0,12,6,6,stone?'#b7b4a0':'#d0ac74',rim);line(-12,20,12,20,c.main,2);
 ctx.restore();bar(x,gy-48,49,u.hp/u.maxHp,c.main);return;}
 if(glider&&!worker){const gy=y-93+Math.sin(phase*.6)*5;ellipse(x,y+2,19,4,'#1b302834');ctx.save();ctx.translate(x,gy);ctx.scale(dir,1);poly([[-30,-14],[-9,-31],[3,-20],[21,-33],[33,-12],[4,-2]],stone?'#c9c2a8':tribal?'#d2b77b':'#8caf6c',c.dark,2);line(-28,-14,4,-4,stone?c.main:c.light,2);line(22,-30,4,-4,stone?c.main:c.light,2);if(stone){line(-10,-30,4,0,'#68746a',2);line(19,-30,4,0,'#68746a',2);}line(4,-20,4,4,'#614e37',2);ellipse(4,3,8,10,'#8d6240',c.dark);ellipse(8,-4,7,7,'#c49b6b');ellipse(10,-5,1.8,1.8,c.dark);poly([[-3,0],[11,0],[8,9],[-1,9]],c.main,c.dark,1);ctx.restore();bar(x,gy-37,35,u.hp/u.maxHp,c.main);return;}
 ctx.save();ctx.translate(x,y);ellipse(0,3,12*size,3.5*size,'#1c2a2250');ctx.scale(dir*size,size);ctx.translate(0,bob);let fur=stone?'#928073':tribal?'#996a45':'#8b6246',skin='#d3a57b';ctx.beginPath();ctx.moveTo(-8,-14);ctx.bezierCurveTo(-28,-26,-22,-43,-14,-34);ctx.strokeStyle=fur;ctx.lineWidth=4;ctx.lineCap='round';ctx.stroke();let move=u.attacking?0:Math.sin(phase)*5;line(-6,-12,-9+move,-1,fur,5);line(5,-12,8-move,-1,fur,5);ellipse(0,-20,11,15,fur,'#4b392d');ellipse(1,-22,7,10,skin);ellipse(-9,-38,5,6,fur,'#50362c');ellipse(9,-38,5,6,fur,'#50362c');ellipse(1,-37,12,12,fur,'#50362c');ellipse(4,-36,9,8,skin);ellipse(6,-37,2.1,2.1,'#252821');ellipse(8,-31,4,2.8,'#e0b48e');line(-6,-25,-14,-14+Math.sin(phase)*2,fur,5);line(7,-25,16,-18+(u.attacking?-Math.sin(phase)*8:0),fur,5);
 if(worker){round(-17,-20,13,16,3,stone?'#b2aa92':'#cabc80','#523f2e');if(u.mode==='back')ellipse(-11,-22,9,5,stone?'#b7c5af':'#78b86b');if(stone)line(-9,-43,11,-43,c.main,4);}
 else if(stone){poly([[-11,-27],[5,-29],[12,-19],[7,-9],[-8,-9]],'#b9b3a0',c.dark,1.5);line(-9,-20,9,-20,'#737c70',1.5);line(-7,-14,7,-14,c.main,2);poly([[-12,-42],[-9,-50],[2,-55],[12,-46],[13,-40]],'#bcb8a4','#50574d',1.4);line(-10,-42,12,-42,c.main,3);if(u.type==='guard'){poly([[-21,-30],[-5,-28],[-3,-13],[-12,-5],[-22,-14]],'#b8b5a5',c.dark,2);line(-16,-28,-16,-10,c.main,3);} }
 else if(tribal){poly([[-9,-26],[3,-28],[12,-20],[6,-10],[-7,-10]],c.dark,c.main,1.2);line(-10,-43,11,-43,c.main,4);poly([[-4,-47],[2,-60],[6,-44]],c.light,'#6b4c38',1);if(u.type==='guard')ellipse(-11,-18,10,14,c.main,'#4b392e');}
 else{line(-8,-28,7,-11,c.main,4);ellipse(-5,-26,4,4,c.light);}
 if(!worker&&stone){
  if(heavy){line(12,-22,34,-38,'#806c50',7);poly([[25,-44],[40,-50],[48,-37],[39,-25],[25,-28]],'#969e8b','#444d43',2);line(30,-42,39,-31,c.main,2);}
  else if(ranged){line(12,-24,29,-38,'#a98d62',2.5);line(12,-24,34,-26,'#a98d62',2.5);ellipse(33,-32,5,10,'#b4ac92','#4a5147');ellipse(36,-34,4,4,'#d7ceb7');}
  else if(lancer){line(8,-20,53,-24,'#9a835e',3.5);poly([[63,-26],[49,-33],[52,-24],[47,-18]],'#dad8c2','#4c5549');}
  else if(runner){poly([[12,-20],[26,-32],[24,-16]],'#474a44',c.light,1);poly([[-13,-17],[-25,-27],[-23,-13]],'#474a44',c.light,1);}
  else{line(13,-20,26,-34,'#92764e',4);poly([[19,-33],[31,-43],[36,-31],[24,-27]],'#c1bdad','#4c5549',1.5);}
 }
 else if(!worker){if(heavy){line(12,-22,31,-33,'#5a4130',8);line(22,-29,37,-38,tribal?'#9b7f51':'#a1814e',12);if(tribal)line(27,-32,35,-37,c.light,2);}
 else if(ranged){ctx.strokeStyle=tribal?'#d4b275':'#4a382a';ctx.lineWidth=3;ctx.beginPath();ctx.arc(15,-21,12,-1.4,1.4);ctx.stroke();line(17,-32,17,-10,'#e4d3af',1);line(13,-21,32,-21,c.light,1.5);}
 else if(lancer){line(7,-19,51,-25,'#b38c56',3);poly([[60,-27],[45,-31],[45,-19]],c.light,'#53452e');}
 else if(runner){line(13,-19,25,-23,c.light,3);line(-12,-18,-25,-28,c.light,2);}
 else line(14,-20,29,-38,tribal?'#ddb67d':'#795637',tribal?4:6);}
 ctx.restore();if(u.hp<u.maxHp||!worker)bar(x,y-47*size,24*size,u.hp/u.maxHp,u.side===0?'#71d9ae':'#e07a6a');
}
function world(){ctx.save();ctx.translate(-camera*scale,offsetY);ctx.scale(scale,scale);
 // Layered terrain: original painterly jungle edge, distant terraces and winding trail.
 ctx.fillStyle='#5e8b60';ctx.fillRect(0,219,E.W,171);
 ctx.beginPath();ctx.moveTo(0,246);for(let x=0;x<=E.W;x+=32)ctx.lineTo(x,230+Math.sin(x/66)*9+Math.sin(x/23)*4);ctx.lineTo(E.W,330);ctx.lineTo(0,330);ctx.closePath();ctx.fillStyle='#769c6a';ctx.fill();
 ctx.beginPath();ctx.moveTo(0,330);for(let x=0;x<=E.W;x+=24)ctx.lineTo(x,313+Math.sin(x/135)*8+Math.sin(x/33)*2);ctx.lineTo(E.W,390);ctx.lineTo(0,390);ctx.closePath();ctx.fillStyle='#a99b67';ctx.fill();
 ctx.fillStyle='#6e7751';ctx.fillRect(0,368,E.W,22);
 if(pendingTurret){const b=E.turretBounds(0);ctx.fillStyle='#7cf2a647';ctx.fillRect(b.min,223,b.max-b.min,145);ctx.strokeStyle='#d1ffc3';ctx.lineWidth=3;ctx.setLineDash([10,7]);ctx.strokeRect(b.min,223,b.max-b.min,145);ctx.setLineDash([]);nameplate('TURRET ZONE · NEAREST 35%',(b.min+b.max)/2,155,'#e2ffd2','#27563fdc',11);for(const m of s.sides[0].mounts)if(m){ctx.fillStyle='#e9786950';ctx.fillRect(m.x-E.TURRET_GAP,223,E.TURRET_GAP*2,145);}}
 for(let i=0;i<Math.ceil(E.W/37)+1;i++){let x=i*37+seeded(i)*19;if(x<camera-100||x>camera+view+100)continue;let y=229+seeded(i+90)*12;if(i%3!==1)drawTree(x,y,.45+seeded(i+120)*.53,i);for(let j=0;j<2;j++){let bx=x+j*13;poly([[bx,367],[bx-6,357],[bx,360],[bx+5,350],[bx+4,367]],i%2?'#68864e':'#476d42');}ellipse(x+10,327+seeded(i+33)*35,5+seeded(i)*9,2,'#7e7957a5');}
 for(let i=0;i<2;i++){if(s.sides[i].era===2){const x=E.baseX(i);for(let k=0;k<16;k++){const bx=x-400+k*49,by=301+seeded(k+73)*19;if(bx<camera-45||bx>camera+view+45)continue;poly([[bx-13,by],[bx-10,by-8],[bx+3,by-10],[bx+14,by-3],[bx+11,by]],'#9d9985','#646c5d',1);}}if(i===1){const x=E.baseX(i),a=colonyPalette[s.sides[1].era];for(let k=0;k<10;k++){let bx=x-350+k*64,by=312+seeded(k+83)*18;if(bx<camera-50||bx>camera+view+50)continue;ctx.save();ctx.translate(bx,by);if(s.sides[1].era===2)colonyCrystal(0,0,25+seeded(k)*35,9,a);else{line(0,0,0,-24,a.dark,4);ellipse(0,-23,13,6,a.spine,a.dark);ellipse(-4,-23,3,3,a.light);}ctx.restore();}}for(let j=0;j<3;j++)drawGrove(i,j);for(let j=0;j<s.sides[i].buildings.length;j++)if((j<E.PLOTS||s.sides[i].buildings[j])&&!E.slotRow(j))drawBuilding(i,j,s.sides[i].buildings[j]);drawHQ(i);for(let j=0;j<s.sides[i].buildings.length;j++)if((j<E.PLOTS||s.sides[i].buildings[j])&&E.slotRow(j))drawBuilding(i,j,s.sides[i].buildings[j]);}
 for(let i=0;i<2;i++)s.sides[i].mounts.forEach((m,j)=>drawFieldTurret(i,j,m));
 for(const w of s.workers)if(w.x>camera-40&&w.x<camera+view+40)drawMonkey(w,true);
 for(const u of [...s.units].sort((a,b)=>a.lane-b.lane))if(u.x>camera-50&&u.x<camera+view+50)drawMonkey(u);
 for(const f of s.effects){if(f.kind==='specialZone'){if(f.x+f.radius<camera||f.x-f.radius>camera+view)continue;const a=E.specialData(f.side,f.era),t=1-f.life/f.total;ctx.globalAlpha=Math.max(0,1-t);ellipse(f.x,333,f.radius*(.4+.6*t),23+24*t,a.color+'55',a.color);for(let k=0;k<13;k++){const q=f.x+(seeded(k+f.era*39)*2-1)*f.radius,yy=184+Math.min(1,t*2)*143;line(q-9,yy-34,q,yy,a.color,3);ellipse(q,yy,5+f.era*2,7,a.color);if(t>.5)ellipse(q,335,12+16*t,5,a.color);}ctx.globalAlpha=1;continue;}if(Math.max(f.x,f.fromX)<camera-50||Math.min(f.x,f.fromX)>camera+view+50)continue;let t=1-f.life/f.total,sy=f.sourceHeavyAir?212:f.sourceAir?221:f.sourceTower?247:320,ey=f.targetHeavyAir?212:f.targetAir?222:f.targetTower?265:320,px=f.fromX+(f.x-f.fromX)*t,py=sy+(ey-sy)*t-(f.kind==='blast'?60:22)*4*t*(1-t);ctx.globalAlpha=Math.min(1,f.life*6);if(f.kind==='strike'){ellipse(f.x,ey,7+t*4,3+t*3,'#fff2ae');}else{let q=Math.max(0,t-.12);line(f.fromX+(f.x-f.fromX)*q,sy+(ey-sy)*q-(f.kind==='blast'?60:22)*4*q*(1-q),px,py,f.kind==='blast'?'#ffc17a':'#fcf0bb',f.kind==='blast'?4:2);ellipse(px,py,f.kind==='blast'?5:3,f.kind==='blast'?5:2,'#fff3c3');if(t>.72)ellipse(f.x,ey,5+t*8,5+t*5,'#fff2ae');}ctx.globalAlpha=1}

 ctx.restore();
}
function drawMini(){mctx.clearRect(0,0,320,42);mctx.fillStyle='#314b39';mctx.fillRect(4,8,312,28);mctx.fillStyle='#a49a60';mctx.fillRect(4,25,312,7);let sx=x=>4+x/E.W*312;if(pendingTurret){const b=E.turretBounds(0);mctx.fillStyle='#83e9a071';mctx.fillRect(sx(b.min),8,sx(b.max)-sx(b.min),28);}for(let i=0;i<2;i++)for(const m of s.sides[i].mounts)if(m&&m.hp>0){mctx.fillStyle=clans[i].main;mctx.fillRect(sx(m.x)-2,12,4,11);}for(const u of s.units){mctx.fillStyle=clans[u.side].main;mctx.fillRect(sx(u.x),19+(u.lane??0)*3,2,3)}for(let i=0;i<2;i++){mctx.fillStyle=clans[i].main;mctx.fillRect(sx(E.baseX(i))-3,11,7,20);}mctx.strokeStyle='#f7e4af';mctx.lineWidth=1.6;mctx.strokeRect(sx(camera),4,Math.min(312,view/E.W*312),34)}
function draw(){background();world();drawMini();}
function loop(now){const dt=Math.min(.10,(now-lastTime)/1000);lastTime=now;if(running&&!paused&&!s.result){acc+=dt*speed;while(acc>=.05){E.step(s,.05);acc-=.05;}autosave+=dt;if(autosave>=15){autosave=0;save();}if(s.result)gameEnd();}
 uiTimer+=dt;if(uiTimer>=.65){uiTimer=0;updateUI();if(openPanel&&!panelHold)renderPanel();}if(toastUntil&&now>toastUntil){$('status').classList.remove('show');toastUntil=0;}draw();frame++;requestAnimationFrame(loop);}
refreshTitle();updateUI();requestAnimationFrame(loop);
if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
