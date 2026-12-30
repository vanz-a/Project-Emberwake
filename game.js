/* Siege of Eons — mobile battlefield, original painted artwork and UI */
(()=>{'use strict';
const E=window.EmberEngine,$=id=>document.getElementById(id),canvas=$('battle'),mini=$('mini'),mctx=mini.getContext('2d');
let ctx=canvas.getContext('2d',{alpha:false});
const KEYS={main:'emberwake-v01-save',backup:'emberwake-v01-backup',stats:'emberwake-v01-stats'};
let s=E.create(),running=false,paused=false,speed=1,selectedSlot=-1,selectedMount=0,armyPage='build',pendingTurret=null,buildTier='tier1',openPanel='',camera=0,zoom=1,autosave=0,uiTimer=0,lastTime=performance.now(),lastEvent='',toastUntil=0,tipDismissed=false,mode='intro',acc=0,frame=0;
let width=1,height=1,dpr=1,scale=1,offsetY=0,view=1,gesture=null,panelHold=false;const pointers=new Map();
let graphics='Auto';try{const g=localStorage.getItem('emberwake-graphics');if(['Auto','High','Battery saver'].includes(g))graphics=g;}catch{}
let quality=graphics==='Battery saver'?0:2,materialMode=false,paintingPortrait=false,visualClock=null,recentFrame=16.7,qualityTimer=0;
let lastEra=-1,transitionFrom=-1,transitionElapsed=0,hasBattleFrame=false,reviewSpecial=-1,lastSpecialResult=null;const previousPositions=new Map();
const clans=[{main:'#73d6b3',dark:'#245b50',light:'#f0cd8f',name:'Sunleaf League'},{main:'#d3a2eb',dark:'#67476b',light:'#f4bb90',name:'Thornveil Colony'}];
const rom=['I','II','III','IV','V','VI','VII','VIII'];
const fmtTime=v=>String(Math.floor(v/60)).padStart(2,'0')+':'+String(Math.floor(v%60)).padStart(2,'0');
const escapeHTML=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct=(n,max)=>Math.max(0,Math.min(100,100*n/max));
function loadSave(){try{let raw=localStorage.getItem(KEYS.main),saved=raw&&E.restore(raw);if(saved&&!saved.result)return saved;raw=localStorage.getItem(KEYS.backup);saved=raw&&E.restore(raw);return saved&&!saved.result?saved:null;}catch{return null;}}
function save(manual=false){
 if(mode!=='battle'||!running||s.result)return false;
 try{
  const raw=E.snapshot(s),old=localStorage.getItem(KEYS.main),previous=old&&E.restore(old);
  localStorage.setItem(KEYS.main,raw);
  try{
   if(previous&&previous.battleId===s.battleId&&!previous.result&&old!==raw){
    // Never rotate damaged source bytes, or evict a good backup on repair alone.
    const checkpoint=E.snapshot(previous);
    if(checkpoint!==raw)localStorage.setItem(KEYS.backup,checkpoint);
   }else if(previous&&previous.battleId!==s.battleId)localStorage.removeItem(KEYS.backup);
  }catch{}
  if(manual)showToast('Battle saved on this device');
  return true;
 }catch{if(manual)showToast('Save unavailable — device storage may be full');return false;}
}
function stats(){try{return JSON.parse(localStorage.getItem(KEYS.stats)||'{"victories":0,"defeats":0,"played":0}')}catch{return{victories:0,defeats:0,played:0}}}
function gameEnd(){if(mode!=='battle')return;cancelPlacement(false);mode='ended';running=false;paused=true;openPanel='';renderPanel();let totals=stats();totals.played=(totals.played||0)+1;totals[s.result==='victory'?'victories':'defeats']=(totals[s.result==='victory'?'victories':'defeats']||0)+1;try{localStorage.setItem(KEYS.stats,JSON.stringify(totals));localStorage.removeItem(KEYS.main);localStorage.removeItem(KEYS.backup)}catch{}showDialog('<h2 class="outcome">'+(s.result==='victory'?'VICTORY':'DEFEAT')+'</h2><p>'+(s.result==='victory'?'Your armies destroyed the rival headquarters.':'The Thornveil Colony overtook your settlement.')+'</p><div class="detail"><div class="objective"><span>Battle duration</span><b>'+fmtTime(s.time)+'</b></div><div class="objective"><span>Era reached</span><b>'+E.ERA_NAMES[s.sides[0].era]+'</b></div><div class="objective"><span>Enemy forces defeated</span><b>'+s.sides[0].kills+'</b></div><div class="objective"><span>Structures constructed</span><b>'+s.stats.built+'</b></div></div><button class="primary" data-dialog="title">RETURN TO COMMAND</button>');}
// A read-only view of a snapshot. Keep requirements in the simulation and
// derive the same guidance for a saved battle and the live Evolution panel.
function eraBrief(battle){
 const p=battle.sides[0],cost=E.eraRequirement(p.era);
 const goals=cost?[
  ['supply','Supplies','Send foragers to collect supplies.'],
  ['research','Research','Save research for evolution before using a special.'],
  ['kills','Defeats','Train fighters to defeat more rivals.']
 ].map(([key,label,hint])=>{
  const need=cost[key],have=Math.floor(p[key]);
  return {label,hint,need,have,left:Math.max(0,need-have)};
 }):[];
 const ready=E.canEvolve(battle,0);
 const bottleneck=goals.reduce((worst,g)=>!worst||g.left/g.need>worst.left/worst.need?g:worst,null);
 const goal=cost?'Next · '+E.ERA_NAMES[p.era+1]:'Final objective';
 let advice='Destroy the Thornveil headquarters.';
 if(p.transition>0)advice='Retooling for '+Math.ceil(p.transition)+'s. Rebuild your army when it ends.';
 else if(ready)advice='Ready to advance. Review the army reset in Evolution.';
 else if(bottleneck)advice=bottleneck.hint;
 return {goals,goal,ready,advice};
}
function briefMarkup(battle){
 const p=battle.sides[0],info=eraBrief(battle);
 const path=E.ERA_NAMES.slice(0,E.PLAYABLE_ERAS).map((era,i)=>
  '<li class="'+(i<p.era?'past':i===p.era?'current':'future')+'" title="'+era+'" aria-label="'+era+'"'+
  (i===p.era?' aria-current="step"':'')+'>'+rom[i]+'</li>').join('');
 const bars=info.goals.map(g=>'<div class="brief-row"><span>'+g.label+'</span>'+
  '<span class="brief-bar"><i style="width:'+pct(g.have,g.need)+'%"></i></span>'+
  '<b>'+(g.left?g.left.toLocaleString('en-US')+' left':'Met')+'</b></div>').join('');
 return '<section class="brief"><div class="brief-top"><strong>'+E.ERA_NAMES[p.era]+'</strong><span>Era '+(p.era+1)+' of '+E.PLAYABLE_ERAS+'</span></div>'+
  '<ol aria-label="Era path">'+path+'</ol><h3>'+info.goal+'</h3>'+bars+'<p>'+info.advice+'</p></section>';
}
function showBriefing(){
 if(mode!=='intro')return;
 const battle=loadSave();
 if(!battle){refreshTitle();return;}
 const hp=i=>Math.ceil(pct(battle.sides[i].hp,E.BASE_HP))+'%';
 showDialog('<div class="brief-label">'+escapeHTML(battle.difficulty)+' · '+fmtTime(battle.time)+'</div>'+
  '<h2>Battle briefing</h2><div class="brief-hq"><span>Your HQ <b>'+hp(0)+'</b></span><span>Rival HQ <b>'+hp(1)+'</b></span></div>'+
  briefMarkup(battle)+'<div class="brief-buttons"><button id="briefHome" class="primary">Resume at HQ</button>'+
  '<button id="briefFront">Resume at front</button></div><button data-dialog="close">Back to title</button>');
 $('dialogBody').parentElement.scrollTop=0;
 function resume(front){
  // Another tab may have saved a later checkpoint while this card was open.
  const latest=loadSave();
  if(!latest||E.snapshot(latest)!==E.snapshot(battle)){
   closeDialog();refreshTitle();
   if(latest)showBriefing();
   return;
  }
  startBattle(latest);
  if(front)document.querySelector('[data-camera="front"]').click();
 }
 $('briefHome').onclick=()=>resume(false);
 $('briefFront').onclick=()=>resume(true);
}
$('saveSummary').onclick=showBriefing;
function refreshTitle(){const saved=loadSave();$('resumeGame').disabled=!saved;$('saveSummary').hidden=!saved;$('savedInfo').textContent=saved?E.ERA_NAMES[saved.sides[0].era]+' era • '+fmtTime(saved.time)+' • '+saved.difficulty:'No saved battle yet.';}
function startBattle(saved){
 // Do not simulate or persist a partially initialized battle on page hide.
 running=false;
 s=saved||E.create($('difficulty').value,Date.now());paint.resetMotion();paint.load(s.sides[0].era);previousPositions.clear();reviewSpecial=-1;lastSpecialResult=s.sides[0].lastSpecialResult||null;lastEra=s.sides[0].era;transitionFrom=-1;transitionElapsed=0;mode='battle';paused=false;speed=1;acc=0;selectedSlot=-1;selectedMount=0;armyPage='build';cancelPlacement(false);buildTier='tier1';openPanel='';camera=0;zoom=1;recalc();moveCamera(E.baseX(0)-125);tipDismissed=false;lastEvent=s.events.find(e=>e.side===0)?.message||'';toastUntil=0;$('status').classList.remove('show');$('tip').hidden=false;
 renderPanel();updateUI();
 $('overlay').hidden=true;$('dialog').hidden=true;
 running=true;save();
}
function title(){cancelPlacement(false);mode='intro';running=false;paused=true;openPanel='';renderPanel();$('overlay').hidden=false;$('dialog').hidden=true;refreshTitle();}
function showDialog(html){$('dialogBody').innerHTML=html;$('dialog').hidden=false;}
function closeDialog(){$('dialog').hidden=true;}
// A fresh Home Screen installation can have a separate localStorage area.
// Only transfer a validated battle and lifetime counters, never an entire origin.
function counters(value) {
 const {victories,defeats,played}=value;
 if(![victories,defeats,played].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('Invalid battle counts');
 return {victories,defeats,played};
}
function readTransfer(text) {
 const data=JSON.parse(text,(k,v)=>{
  if(['__proto__','constructor','prototype'].includes(k)||typeof v==='number'&&!Number.isFinite(v)||
     typeof v==='string'&&/[<>"]/u.test(v))throw Error('Unexpected save data');
  return v;
 });
 if(data?.game!=='siege-of-eons'||data.format!==1)throw Error('Not a Siege of Eons save');
 const totals=counters(data.stats);
 if(data.battle===null)return {totals,battle:null};
 const battle=E.restore(data.battle);
 if(!battle||battle.result!==null||!Object.hasOwn(E.DIFFICULTY,battle.difficulty)||battle.time<0||
    !Array.isArray(battle.events)||!battle.stats||!Number.isSafeInteger(battle.nextId)||
    !battle.sides.every((p,i)=>p.id===i&&p.hp>0&&p.target>=0&&p.target<=2)||
    battle.units.length>1000||battle.workers.length>100)throw Error('Invalid battle');
 // Test a throwaway copy, preserving the exact saved time and random seed.
 E.step(E.restore(E.snapshot(battle)),.05);
 return {totals,battle};
}
function restoreTransfer({totals,battle}) {
 const updates=[[KEYS.stats,JSON.stringify(totals)]];
 if(battle)updates.push([KEYS.main,E.snapshot(battle)]);
 const before=updates.map(([key])=>[key,localStorage.getItem(key)]);
 let written=0;
 try {
  for(const [key,value] of updates){localStorage.setItem(key,value);written++;}
  if(battle)localStorage.removeItem(KEYS.backup);
 }catch(err){
  for(const [key,value] of before.slice(0,written).reverse()){
   if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value);
  }
  throw err;
 }
}
$('transferSave').onclick=()=>{
 if(mode!=='intro')return;
 showDialog(`<h2>Save transfer</h2><p>Export progress to Files before switching Home Screen apps. Import that file on the new title screen.</p>
 <button id="exportSave" class="primary">Export save</button>
 <button id="shareSave" hidden>Share or save to Files</button>
 <button id="importSave">Import save</button>
 <input id="transferFile" type="file" accept=".json,application/json" hidden>
 <p id="transferStatus" role="status"></p><button data-dialog="close">Back</button>`);
 const input=$('transferFile'),status=$('transferStatus');
 const active=()=>mode==='intro'&&!$('dialog').hidden&&input.isConnected;
 try{
  const file=new File([JSON.stringify({game:'siege-of-eons',format:1,stats:counters(stats()),battle:loadSave()})],
      'Siege-of-Eons-'+new Date().toISOString().slice(0,10)+'.json',{type:'application/json'});
  $('exportSave').onclick=()=>{
   const link=document.createElement('a');link.href=URL.createObjectURL(file);link.download=file.name;
   document.body.append(link);link.click();link.remove();
   setTimeout(()=>URL.revokeObjectURL(link.href),60000);
   status.textContent='Check Files for '+file.name+' before leaving this app.';
  };
  if(navigator.share&&navigator.canShare?.({files:[file]})){
   $('shareSave').hidden=false;
   $('shareSave').onclick=()=>navigator.share({files:[file]}).catch(err=>{if(err.name!=='AbortError')status.textContent='Sharing is unavailable. Try Export save.';});
  }
 }catch{$('exportSave').disabled=true;status.textContent='Could not create a backup here.';}
 $('importSave').onclick=()=>{input.value='';input.click();};
 input.onchange=async()=>{
  const file=input.files[0];if(!file)return;
  try{
   if(file.size>2000000)throw Error('File too large');
   const pending=readTransfer(await file.text());
   if(!active())return;
   const {battle,totals}=pending;
   showDialog('<h2>Import progress?</h2><p id="transferPreview"></p><button id="restoreSave" class="primary">Confirm import</button><button data-dialog="close">Cancel</button>');
   $('transferPreview').textContent=(battle?
    E.ERA_NAMES[battle.sides[0].era]+' • '+fmtTime(battle.time)+' • '+battle.difficulty+'. This replaces your saved battle and statistics. ':
    'Only statistics will be replaced. Your current battle stays on this device. ')+totals.victories+' wins, '+totals.defeats+' losses.';
   $('restoreSave').onclick=()=>{
    if(mode!=='intro')return;
    try{restoreTransfer(pending);refreshTitle();showDialog('<h2>Progress imported</h2><button class="primary" data-dialog="close">Back to title</button>');}
    catch{$('transferPreview').textContent='Could not save. Check available device storage and retry.';}
   };
  }catch{status.textContent='Choose a valid Siege of Eons JSON save. No changes made.';}
 };
};
function newBattle(){if(loadSave())showDialog('<h2>Start a new battle?</h2><p>Your current saved battle will be replaced. Continue only if you are ready to restart.</p><button class="primary" data-dialog="new">START NEW BATTLE</button><button data-dialog="close">KEEP SAVED BATTLE</button>');else startBattle();}
$('newGame').onclick=newBattle;$('resumeGame').onclick=()=>{let saved=loadSave();if(saved)startBattle(saved);else refreshTitle()};
$('dialog').addEventListener('click',e=>{let cmd=e.target.closest('[data-dialog]')?.dataset.dialog;if(cmd==='close')closeDialog();else if(cmd==='new')startBattle();else if(cmd==='title')title();else if(cmd?.startsWith('sellTurret:')){const [,slot,id]=cmd.split(':');if(E.sellTurret(s,0,+slot,+id)){save();updateUI();renderPanel();}else showToast('Turret no longer available.');closeDialog();}else if(cmd?.startsWith('sell:')){const [,slot,id]=cmd.split(':');const soldType=s.sides[0].buildings[+slot]?.type;if(E.sellBuilding(s,0,+slot,+id)){buildTier=E.getBuildingTier(soldType);selectedSlot=-1;save();updateUI();renderPanel();}else showToast('Facility no longer available.');closeDialog();}});
function showToast(text){$('status').textContent=text;$('status').classList.add('show');toastUntil=performance.now()+3600;}
function updateUI(){let p=s.sides[0],q=s.sides[1];if(document.documentElement?.dataset)document.documentElement.dataset.era=String(p.era);$('sup').textContent=Math.floor(p.supply);$('res').textContent=Math.floor(p.research);$('population').textContent=E.active(s,0).length+'/'+E.cap(s,0);$('hp').textContent=Math.ceil(pct(p.hp,E.BASE_HP))+'%';$('ehp').textContent=Math.ceil(pct(q.hp,E.BASE_HP))+'%';$('hpbar').style.width=pct(p.hp,E.BASE_HP)+'%';$('ehpbar').style.width=pct(q.hp,E.BASE_HP)+'%';$('clock').textContent=fmtTime(s.time);$('eraNumber').textContent='ERA '+rom[p.era];$('eraName').textContent=E.ERA_NAMES[p.era].toUpperCase();$('rivalEra').textContent='You '+E.playerProgression(s).toFixed(1)+' · Thornveil '+E.rivalProgression(s).toFixed(1)+' pts';const badge=document.querySelector?.('[data-panel=era]');if(badge)badge.classList.toggle('ready',!!E.eraRequirement(p.era)&&E.canEvolve(s,0));$('speed').textContent=speed+'×';$('pause').textContent=paused?'▶':'Ⅱ';$('pause').setAttribute('aria-label',paused?'Resume':'Pause');$('placement').hidden=!pendingTurret;
 const ev=s.events.find(e=>e.side===0);if(ev&&ev.message!==lastEvent){lastEvent=ev.message;if(mode==='battle'&&s.time>.1)showToast(ev.message);}
 if(!tipDismissed&&mode==='battle'&&!pendingTurret){const next=E.eraRequirement(p.era);$('tip').hidden=false;$('tipText').textContent=!p.buildings.some(b=>b&&b.type==='gather')?'Build a '+E.getBuildingName('gather',p.era)+' to increase income from 1 to 3 workers.':!p.buildings.some(b=>b&&b.type==='camp')?'Build a '+E.getBuildingName('camp',p.era)+' to start automatic troop production.':!p.buildings.some(b=>b&&b.type==='perch')?'Build a '+E.getBuildingName('perch',p.era)+' for ranged support. Your troops advance and fight on their own.':next?(E.canEvolve(s,0)?'Evolution ready. Open Evolution to review your refund.':'Next: '+E.ERA_NAMES[p.era+1]+' · '+Math.max(0,Math.ceil(next.supply-p.supply))+' supplies, '+Math.max(0,Math.ceil(next.research-p.research))+' research, '+Math.max(0,next.kills-p.kills)+' kills left.'):E.ERA_NAMES[p.era]+' is unlocked. Use '+E.TACTICS[p.era].name+' and deploy era-specific specialist troops.';}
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
 const detail=role==='giant'?'Giant siege unit · one active at a time':role==='worker'?'Resource gatherer · +2 workers':role==='guard'?'Light melee · Frontline':role==='ranged'?'Light ranged · Anti-air':role==='heavy'?'Heavy unit · 2× damage vs turrets':role==='runner'?'Specialist melee · +'+(p.era===0?'80':'65')+'% vs ranged':role==='lancer'?'Anti-heavy · +'+(p.era===1||p.era>=3?'90':'75')+'% vs heavy':role==='glider'?(p.era>=3?'Light flying · +35% vs aircraft':p.era===2?'Light flying · +25% vs aircraft':'Light flying · Interceptor'):role==='bomber'?'Heavy flying · 2× vs turrets':d.description;
 return '<button class="action-card shop-card'+(type==='giant'?' giant-card':'')+'" data-action="construct:'+type+'" '+(disabled?'disabled':'')+'>'+
  portraitMarkup(p.era,role,1)+'<div class="shop-copy"><strong>'+escapeHTML(unitName||name)+'</strong>'+
  '<span class="shop-role">'+escapeHTML(detail)+'</span>'+
  (unitName?'<span class="shop-facility">'+escapeHTML(name)+'</span>':'')+'<span class="shop-stats">'+statText(stats.hp)+' HP'+(role==='worker'?'': ' · '+statText(stats.damage)+' damage')+'</span>'+
  '<em>'+d.cost.toLocaleString('en-US')+' supplies</em></div></button>';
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
  html='<div class="objective"><span>Settlement plots</span><b>'+used+' / '+E.PLOTS+'</b></div><div class="slots'+(used?'':' vacant')+'">'+p.buildings.map((b,i)=>b?'<button class="slot '+(i===selectedSlot?'selected':'')+'" data-action="slot:'+i+'">'+paint.portrait(p.era,9+['gather','camp','perch','works','trail','pike','glide','aerie','giant'].indexOf(b.type))+'<span>'+escapeHTML(E.getBuildingName(b.type,p.era))+'</span><small>Lv '+b.level+' · '+E.trainingCount(E.trainingOf(b))+'/16</small></button>':'<div class="slot empty-plot" aria-label="Empty location '+(i+1)+'">Empty<small>Plot '+(i+1)+'</small></div>').join('')+'</div>';
  let b=selectedSlot>=0?p.buildings[selectedSlot]:null;
  if(!b){const options=E.BUILD_TIER[buildTier];html+=tierTabs(buildTier,['tier1','tier2'],'buildTier')+
    '<p class="tier-note">'+(buildTier==='tier1'?'Core troops and resource gathering.':E.ERA_NAMES[p.era]+' specialists · higher-cost, specialized units.')+'</p>'+
    '<div class="cards shop-grid">'+options.map(type=>shopCard(type,p)).join('')+'</div>'+
    (options.every(type=>E.hasBuilding(p,type))?'<p class="tier-empty">All buildings in this tier are owned. Sell one to purchase it again.</p>':'');}
  else{let d=E.getBuildingData(b.type,p.era);html+=btn('BACK TO BUILDINGS','buildingShop',false,'class="wide"')+'<div class="detail"><div class="unit-detail-head">'+portraitMarkup(p.era,b.type==='gather'?'worker':d.role,b.level,E.trainingOf(b))+'<div><h3>'+escapeHTML(E.getBuildingName(b.type,p.era))+' · Level '+b.level+'</h3><p>'+d.description+'</p></div></div><div class="objective"><span>Integrity</span><b>'+Math.ceil(b.hp)+' / '+b.maxHp+'</b></div>'+progress(b.hp,b.maxHp)+(d.role?'<div class="objective"><span>Production</span><b>'+(p.transition>0?'Retooling '+Math.ceil(p.transition)+'s':b.enabled?E.productionPeriod(s,0,b).toFixed(1)+'s / unit':'Paused')+'</b></div>':'')+((b.type==='giant')?'<div class="objective"><span>Giant</span><b>'+(E.active(s,0).some(u=>u.type==='giant')?'On the battlefield':b.enabled?'Training '+Math.round(Math.min(1,b.progress/E.productionPeriod(s,0,b))*100)+'%':'Training paused')+'</b></div>':'')+buildingLevelTable(b,p)+(d.role?btn(b.enabled?'PAUSE PRODUCTION':'RESUME PRODUCTION','toggle'): '')+btn('SELL · '+E.sellValue(b)+' supplies','sellBuilding',b.hp<=0,'class="wide danger"')+'<p class="sale-note">Resale returns up to 60% of the supplies invested, adjusted for damage. Existing troops remain.</p></div>';}
 }
 if(openPanel==='defense'){
  t='Turrets';const count=E.turretCount(p),scaledDamage=E.TURRET_DAMAGE;
  html='<div class="objective"><span>'+E.ERA_NAMES[p.era]+' turrets</span><b>'+count+' / '+E.TURRET_LIMIT+'</b></div><p>Tap a turret, then place it in the highlighted 35% near HQ. Each era adds 20% health and firing speed. Rival towers have 1.5× base HP and never respawn.</p><div class="objective"><span>Damage per direct shot</span><b>'+scaledDamage+'</b></div><div class="turret-shop">'+Object.entries(E.TURRETS[p.era]).map(([type,d])=>card((paint.portrait(p.era,18+['repeater','ballista','lobber'].indexOf(type))||d.icon+' ')+escapeHTML(d.name),d.desc+' · '+Math.round(d.hp).toLocaleString('en-US')+' HP · '+scaledDamage+' damage · '+d.range+' range',d.cost+' supplies','deploy:'+type,count>=E.TURRET_LIMIT||p.supply<d.cost)).join('')+'</div>';
  if(count){html+='<h3 class="section-label">Deployed turrets</h3><div class="mount-grid">'+p.mounts.map((m,i)=>m&&m.hp>0?'<button class="'+(i===selectedMount?'selected':'')+'" data-action="mount:'+i+'">'+escapeHTML(E.mountName(m.type,p.era))+'<small>Lv '+m.level+'</small></button>':'<div class="empty-turret">Empty</div>').join('')+'</div>';}
  const m=p.mounts[selectedMount];if(m&&m.hp>0){const d=E.playerTurretStats(s,m.type,m.level),cost=E.turretUpgradeCost(m,p.era);
   html+='<div class="detail"><h3>'+escapeHTML(d.name)+' · Level '+m.level+'</h3><div class="objective"><span>Integrity</span><b>'+Math.round(m.hp)+' / '+Math.round(m.maxHp)+'</b></div>'+progress(m.hp,m.maxHp)+'<div class="objective"><span>Damage / shot</span><b>'+d.damage+'</b></div><div class="objective"><span>Range</span><b>'+Math.round(d.range)+'</b></div><div class="objective"><span>Fire cycle</span><b>'+E.turretStats(m.type,p.era,m.level).rate.toFixed(2)+'s</b></div>'+btn(m.level>=3?'MAX LEVEL':'UPGRADE · '+cost+' supplies','upgradeMount',m.level>=3||p.supply<cost,'class="primary"')+btn('SELL · '+E.turretSellValue(m)+' supplies','sellTurret',false,'class="wide danger"')+'</div>';
  }
 }
 if(openPanel==='special'){
  t='Special attacks';const next=E.eraRequirement(p.era);
  html='<div class="objective"><span>Research available</span><b class="research-value">'+Math.floor(p.research)+'</b></div><p>Costs are 25% of the attack’s era evolution research (rounded). Previously unlocked attacks stay available. Barrages damage troops, not turrets directly.</p>'+(p.era===E.PLAYABLE_ERAS-1?'<p class="sale-note">The final playable era uses the most recent evolution cost until the next era is added.</p>':'');
  if(p.activeSpecial!==null&&p.signal>0)html+='<div class="defense-note">'+E.TACTICS[p.activeSpecial].name+' active · '+Math.ceil(p.signal)+'s</div>';
  if(lastSpecialResult)html+='<div class="special-receipt" role="status"><b>Last cast: '+escapeHTML(lastSpecialResult.name)+'</b><span>'+lastSpecialResult.targets+' hit · '+Math.round(lastSpecialResult.direct)+' HP damage'+(lastSpecialResult.heal?' · '+Math.round(lastSpecialResult.heal)+' HP restored':'')+(lastSpecialResult.kills?' · '+lastSpecialResult.kills+' defeated':'')+' · '+lastSpecialResult.cost+' research spent</span></div>';
  html+=E.ERA_NAMES.map((name,e)=>{const a=E.TACTICS[e];if(!a||e>p.era)return '<div class="special-locked"><strong>'+escapeHTML(name)+'</strong><span>'+(a?'Unlock by evolving':'Coming in a future version')+'</span></div>';
   const v=E.specialPreview(s,0,e),ready=E.canSpecial(s,0,e),review=reviewSpecial===e,after=Math.floor(v.researchAfter),net=Math.floor(v.researchAfter+v.refund),r=E.eraRequirement(e)||E.eraRequirement(e-1);
   const beforeEvolution=next&&p.research>=next.research&&v.researchAfter+v.refund<next.research;
   let warning=(!v.targets?'No eligible enemy formation. ':v.targets<=2?'Few enemies in the strike area. ':'')+(!v.engaged&&v.army?'No friendly troops near the target. ':!v.army?'No friendly troops deployed. ':'')+(v.overwrites!==null?'Replaces the current troop bonus. ':'')+(beforeEvolution?'This cast would delay evolution.':'');
   return '<div class="detail special-card"><div class="objective"><h3>'+escapeHTML(a.name)+'</h3><span class="special-era">'+name+'</span></div><p>'+escapeHTML(a.description)+'</p>'+
    '<div class="special-preview"><div><span>Enemies in radius</span><b>'+v.targets+'</b></div><div><span>Instant HP damage</span><b>'+Math.round(v.direct)+'</b></div>'+(a.heal?'<div><span>Healing now</span><b>'+Math.round(v.heal)+' HP</b></div>':'')+'<div><span>Likely direct defeats</span><b>'+v.kills+'</b></div><div><span>Research cost</span><b>'+a.cost+' / '+r.research+'</b></div>'+(ready?'<div><span>Research after cast'+(v.refund?' &amp; defeats':'')+'</span><b>'+net+'</b></div>':'')+'</div>'+
    (warning?'<div class="cast-warning">'+escapeHTML(warning)+'</div>':'')+
    (review?'<div class="cast-confirm"><b>Spend '+a.cost+' research?</b>'+btn('CONFIRM CAST · '+a.cost,'specialConfirm:'+e,!ready,'class="primary"')+btn('CANCEL','specialCancel',false,'class="secondary"')+'</div>':btn(p.specialCooldowns[e]>0?'READY IN '+Math.ceil(p.specialCooldowns[e])+'s':'REVIEW CAST · '+a.cost,'special:'+e,!ready,'class="primary"'))+
    (v.centre!==undefined?btn('VIEW TARGET','specialTarget:'+e,false,'class="secondary"'):'')+'</div>';
  }).join('');
 }
 if(openPanel==='gather'){t='Army';const g=E.gatherStats(s,0);html='<p>Foragers carry supplies to your headquarters. Longer routes pay more but expose workers to attack. Upgrade the resource building to improve worker count, health, movement and carry yield. Route payouts include difficulty scaling.</p><div class="detail"><div class="objective"><span>Workers</span><b>'+s.workers.filter(w=>w.side===0).length+' / '+E.workerGoal(s,0)+'</b></div><div class="objective"><span>Supplies delivered</span><b>'+Math.floor(p.gathered)+'</b></div><div class="objective"><span>Gathering level</span><b>'+g.level+' / 5</b></div><div class="objective"><span>Carry yield</span><b>'+Math.round(g.yieldMultiplier*100)+'%</b></div></div><div class="cards">'+E.NODES.map((n,i)=>card(n.name,['Safe route','Exposed route','Contested route'][i],Math.round(n.yield*g.yieldMultiplier*E.playerIncome(s))+' supplies / trip','route:'+i,false,p.target===i)).join('')+'</div>';}
 if(openPanel==='era'){
  t='Evolution';html=paint.banner(Math.min(p.era+1,E.PLAYABLE_ERAS-1))+briefMarkup(s)+'<p>Advance with supplies, research and enemy defeats. All troop-producing buildings are sold and all your troops and foragers leave the field. Field turrets remain active. Rebuild your army for the new era. Thornveil earns 17 progression points for every 20 research you earn and never resets its army. Your troops start 10% stronger than equivalent rival troops; each era compounds health and damage by 20%.</p><div class="detail"><h3>Lifetime progression</h3><div class="objective"><span>Current era troop strength</span><b>'+statText(E.playerStrengthMultiplier(p.era)*100)+'% of rival baseline</b></div><div class="objective"><span>You</span><b>'+E.playerProgression(s).toFixed(1)+' pts</b></div><div class="objective"><span>Thornveil · 85%</span><b>'+E.rivalProgression(s).toFixed(1)+' pts</b></div><div class="objective"><span>Rival growth</span><b>'+Math.floor(E.rivalGrowth(s)*100)+'%</b></div>'+progress(E.rivalGrowth(s),1)+'<div class="objective"><span>Permanent rival defenses</span><b>'+E.turretCount(s.sides[1])+' / 3 left</b></div></div><div class="timeline">'+E.ERA_NAMES.map((name,i)=>'<div class="'+(i===p.era?'current':i>=E.PLAYABLE_ERAS?'future':'')+'"><small>'+rom[i]+'</small>'+name+(i>=E.PLAYABLE_ERAS?' · soon':'')+'</div>').join('')+'</div>';
  if(p.lastEvolution&&p.lastEvolution.era===p.era){const e=p.lastEvolution;html+='<div class="defense-note"><strong>Last evolution</strong><div>'+e.sold+' buildings sold · +'+e.refund.toLocaleString('en-US')+' supplies credited</div><div>'+e.troops+' troops and '+e.workers+' foragers retired.'+(p.transition>0?' Retooling: '+Math.ceil(p.transition)+'s.':'')+'</div></div>';}
  const r=E.eraRequirement(p.era);
  if(r){const next=E.ERA_NAMES[p.era+1],q=E.evolutionPreview(s,0);html+='<div class="detail"><h3>Unlock '+next+'</h3><div class="objective"><span>Troop health &amp; damage</span><b>+20%</b></div><div class="objective"><span>Supplies</span><b>'+Math.floor(p.supply)+' / '+r.supply+'</b></div>'+progress(p.supply,r.supply)+'<div class="objective"><span>Research</span><b>'+Math.floor(p.research)+' / '+r.research+'</b></div>'+progress(p.research,r.research)+'<div class="objective"><span>Rival fighters defeated (total)</span><b>'+p.kills+' / '+r.kills+'</b></div>'+progress(p.kills,r.kills)+'<div class="evolution-preview"><h3>Army reset on advance</h3><div class="objective"><span>Buildings sold</span><b>'+q.sold+'</b></div><div class="objective"><span>Resale credit</span><b class="credit-value">+'+q.refund.toLocaleString('en-US')+' supplies</b></div><div class="objective"><span>Troops and foragers retired</span><b>'+q.troops+' + '+q.workers+'</b></div>'+(p.supply>=r.supply?'<div class="objective"><span>Supplies after advance</span><b>'+q.afterSupply.toLocaleString('en-US')+'</b></div>':'')+'<p>Resale returns 60% of invested supplies, adjusted for damage. The evolution cost must be affordable before the refund. Unlock '+E.TACTICS[p.era+1].name+' and keep prior special attacks.</p></div>'+(p.transition>0?'<p>Retooling: '+Math.ceil(p.transition)+'s remaining.</p>':'')+btn('ADVANCE TO '+next.toUpperCase(),'evolve',!E.canEvolve(s,0),'class="primary"')+'</div>';}
  else html+='<div class="detail"><h3>'+E.ERA_NAMES[p.era]+' era unlocked</h3><p>Rebuild your settlement to train '+E.ERA_NAMES[p.era]+' units.'+(p.transition>0?' Retooling: '+Math.ceil(p.transition)+'s remaining.':'')+' Steampunk, Modern and Future will arrive in later versions.</p></div>';
 }
 if(openPanel==='menu'){t='Settings';let total=stats();html='<div class="detail"><div class="objective"><span>Difficulty</span><b>'+s.difficulty+'</b></div><div class="objective"><span>Target battle length ('+E.PLAYABLE_ERAS+' eras)</span><b>'+E.DIFFICULTY[s.difficulty].target.join('–')+' min</b></div><div class="objective"><span>Skirmishes won</span><b>'+(total.victories||0)+'</b></div><div class="objective"><span>Battle time</span><b>'+fmtTime(s.time)+'</b></div></div><div class="detail graphics-options"><h3>Graphics quality</h3><p>Auto targets 60 FPS and lowers detail when the device is under load.</p><div class="quality-buttons">'+['Auto','High','Battery saver'].map(g=>btn(g,'graphics:'+g,false,'aria-pressed="'+(graphics===g)+'" class="'+(graphics===g?'selected':'')+'"')).join('')+'</div><p class="graphics-status">Current detail: '+['Battery saver','Balanced','High'][quality]+'</p></div>'+btn('SAVE BATTLE','save',false,'class="wide primary"')+btn(paused?'RESUME BATTLE':'PAUSE BATTLE','pause',false,'class="wide"')+btn('SAVE & RETURN TO TITLE','title',false,'class="wide"')+'<p class="credits">Siege of Eons V0.6.6 · Original code and artwork by VANZ-A Game Design. Skirmish prototype. Mid-battle autosave every 15 seconds.</p>';}
 const heading=(['build','gather'].includes(openPanel)?'<div class="tier-tabs army-tabs">'+[['build','Buildings'],['gather','Gathering']].map(([id,label])=>'<button class="'+(id===openPanel?'selected':'')+'" data-action="armyPage:'+id+'" aria-pressed="'+(id===openPanel)+'">'+label+'</button>').join('')+'</div>':'<h2>'+t+'</h2>');
 return '<div class="panel-header">'+heading+'<button class="close" data-action="close" aria-label="Close command panel">×</button></div>'+html;
}
function isArmyPanel(name){return ['build','gather'].includes(name);}
function renderPanel(){const p=$('panel'),changed=p.hidden!==!openPanel;p.hidden=!openPanel;$('field').classList.toggle('command-open',!!openPanel);if(openPanel!=='special')reviewSpecial=-1;document.querySelectorAll('[data-panel]').forEach(b=>b.classList.toggle('active',b.dataset.panel===(isArmyPanel(openPanel)?'army':openPanel)||(b.dataset.panel==='defense'&&!!pendingTurret)));if(openPanel){let top=p.scrollTop,html=panelContent();if(p._renderedHTML!==html){p._renderedHTML=html;p.innerHTML=html;p.scrollTop=top;}}if(changed)resize();}
function cancelPlacement(restore=true){const was=!!pendingTurret;pendingTurret=null;$('placement').hidden=true;if(was){resize();}if(was&&restore&&mode==='battle'){openPanel='defense';renderPanel();updateUI();}}
function beginPlacement(type){const p=s.sides[0],d=E.turretData(type,p.era);if(!d||p.supply<d.cost||E.turretCount(p)>=E.TURRET_LIMIT)return;pendingTurret=type;openPanel='';$('placementText').textContent=d.name+' · '+d.cost+' supplies — tap green ground to deploy';$('placement').hidden=false;$('tip').hidden=true;resize();const b=E.turretBounds(0);moveCamera((b.min+b.max)/2);renderPanel();}
$('cancelPlacement').onclick=()=>cancelPlacement();
function selectPanel(name){if(mode!=='battle')return;if(pendingTurret){cancelPlacement(false);if(name==='defense'){openPanel='defense';renderPanel();return;}}
 if(name==='army'){if(isArmyPanel(openPanel)){openPanel='';}else{openPanel=armyPage;if(openPanel==='build'){selectedSlot=-1;moveCamera(E.baseX(0)-125);}}}
 else{openPanel=openPanel===name?'':name;if(openPanel==='defense'){const b=E.turretBounds(0);moveCamera((b.min+b.max)/2);}}
 $('panel').scrollTop=0;renderPanel();}
document.querySelectorAll('[data-panel]').forEach(b=>b.onclick=()=>selectPanel(b.dataset.panel));
$('panel').addEventListener('pointerdown',()=>{panelHold=true});
window.addEventListener('pointerup',()=>{panelHold=false});
window.addEventListener('pointercancel',()=>{panelHold=false});
$('panel').addEventListener('click',e=>{let a=e.target.closest('[data-action]')?.dataset.action;if(!a)return;let [cmd,arg,stat]=a.split(':');let result=false;if(cmd==='close'){openPanel='';renderPanel();return}
 if(cmd==='armyPage'&&isArmyPanel(arg)){openPanel=armyPage=arg;if(arg==='build')selectedSlot=-1;$('panel').scrollTop=0;}
 if(cmd==='deploy'){beginPlacement(arg);return;}
 if(cmd==='special'&&E.canSpecial(s,0,+arg))reviewSpecial=+arg;
 if(cmd==='specialCancel')reviewSpecial=-1;
 if(cmd==='specialTarget'){const v=E.specialPreview(s,0,+arg);if(v?.centre!==undefined)moveCamera(v.centre);}
 if(cmd==='specialConfirm'&&reviewSpecial===+arg){const v=E.specialPreview(s,0,+arg);result=E.useSpecial(s,0,+arg);if(result){lastSpecialResult=s.sides[0].lastSpecialResult;reviewSpecial=-1;if(v.centre!==undefined&&(v.centre<camera||v.centre>camera+view))moveCamera(v.centre);}}
 if(cmd==='slot'&&s.sides[0].buildings[+arg]){$('panel').scrollTop=0;selectedSlot=+arg;moveCamera(E.slotX(0,selectedSlot,s.sides[0].buildings[selectedSlot].type));}
 if(cmd==='buildingShop'){selectedSlot=-1;$('panel').scrollTop=0;}
 if(cmd==='buildTier'&&Object.hasOwn(E.BUILD_TIER,arg)){buildTier=arg;$('panel').scrollTop=0;}
 if(cmd==='mount'){selectedMount=+arg;const m=s.sides[0].mounts[selectedMount];if(m)moveCamera(m.x);}
 if(cmd==='upgradeMount')result=E.upgradeTurret(s,0,selectedMount);
 if(cmd==='sellTurret'){const m=s.sides[0].mounts[selectedMount];if(m){showDialog('<h2>Sell '+escapeHTML(E.mountName(m.type,s.sides[0].era))+'?</h2><p>Refund: '+E.turretSellValue(m)+' supplies. The field position becomes available.</p><button data-dialog="sellTurret:'+selectedMount+':'+m.id+'" class="danger">CONFIRM SALE</button><button data-dialog="close">KEEP TURRET</button>');}return;}
 if(cmd==='construct'&&openPanel==='build'&&selectedSlot<0){result=E.buildNext(s,0,arg);}
 if(cmd==='sellBuilding'){const b=s.sides[0].buildings[selectedSlot];if(b){showDialog('<h2>Sell '+escapeHTML(E.getBuildingName(b.type,s.sides[0].era))+'?</h2><p>Free this plot for a different building. Current refund: '+E.sellValue(b)+' supplies (adjusted for damage). Existing troops remain, but production stops.</p><button class="danger" data-dialog="sell:'+selectedSlot+':'+b.id+'">CONFIRM SALE</button><button data-dialog="close">KEEP FACILITY</button>');}return;}
 if(cmd==='upgradeBuilding'&&E.UPGRADE_TRACKS.includes(arg))result=E.upgradeBuilding(s,0,selectedSlot,arg);
 if(cmd==='toggle')result=E.toggle(s,0,selectedSlot);
 if(cmd==='route')result=E.setTarget(s,0,+arg);
 if(cmd==='evolve'){result=E.evolve(s,0);if(result){paint.load(s.sides[0].era);$('panel').scrollTop=0;selectedSlot=-1;armyPage='build';buildTier='tier1';}}
 if(cmd==='graphics'&&['Auto','High','Battery saver'].includes(arg)){graphics=arg;quality=arg==='Battery saver'?0:2;qualityTimer=0;recentFrame=16.7;try{localStorage.setItem('emberwake-graphics',graphics)}catch{}resize();}
 if(cmd==='save')save(true);
 if(cmd==='pause')$('pause').click();
 if(cmd==='title'){if(save(true))title();else showDialog('<h2>Save unavailable</h2><p>Your battle could not be saved. Return to title only if you are willing to lose the current session.</p><button data-dialog="title" class="danger">RETURN WITHOUT SAVING</button><button data-dialog="close">CONTINUE BATTLE</button>');return;}
 if(result){updateUI();save();}
 renderPanel();
});
function resize(){const r=canvas.getBoundingClientRect();width=Math.max(1,r.width);height=Math.max(1,r.height);dpr=Math.min([1,1.5,2][quality],devicePixelRatio||1);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);recalc();}
function portraitLayout(){return typeof window.matchMedia==='function'?window.matchMedia('(orientation: portrait)').matches:height>width;}
function recalc(){let oldCenter=camera+view/2;scale=Math.min(height/390,width/(portraitLayout()?534:690))*zoom;view=width/scale;offsetY=height-390*scale;camera=Math.max(0,Math.min(E.W-view,oldCenter-view/2));}
new ResizeObserver(resize).observe(canvas);resize();
function moveCamera(center){camera=Math.max(0,Math.min(Math.max(0,E.W-view),center-view/2));}
function changeZoom(z,center=camera+view/2){zoom=Math.max(.7,Math.min(2.4,z));recalc();moveCamera(center);}
document.querySelectorAll('[data-camera]').forEach(b=>b.onclick=()=>{const t=b.dataset.camera;if(t==='home')moveCamera(E.baseX(0)-125);else if(t==='enemy')moveCamera(E.baseX(1)+100);else{let ours=E.active(s,0),theirs=E.active(s,1);let x=ours.length&&theirs.length?(Math.max(...ours.map(u=>u.x))+Math.min(...theirs.map(u=>u.x)))/2:E.W/2;moveCamera(x);}});
document.querySelectorAll('[data-zoom]').forEach(b=>b.onclick=()=>changeZoom(zoom*(b.dataset.zoom==='+'?1.22:.82)));
mini.addEventListener('pointerdown',e=>{let r=mini.getBoundingClientRect();moveCamera((e.clientX-r.left)/r.width*E.W)});
canvas.addEventListener('pointerdown',e=>{if(mode!=='battle')return;canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.offsetX,y:e.offsetY});if(pointers.size===1)gesture={camera,x:e.offsetX,y:e.offsetY,moved:false};else if(pointers.size===2){let p=[...pointers.values()];gesture={pinch:true,dist:Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y),zoom,world:camera+((p[0].x+p[1].x)/2)/scale}}});
canvas.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.offsetX,y:e.offsetY});if(pointers.size===2&&gesture?.pinch){let p=[...pointers.values()],dist=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);changeZoom(gesture.zoom*dist/Math.max(10,gesture.dist),gesture.world);}
 else if(gesture&&!gesture.pinch){let dx=e.offsetX-gesture.x;if(Math.abs(dx)>6)gesture.moved=true;camera=Math.max(0,Math.min(Math.max(0,E.W-view),gesture.camera-dx/scale));}});
function endPointer(e){let tap=pointers.size===1&&gesture&&!gesture.moved&&!gesture.pinch;const x=camera+e.offsetX/scale,y=(e.offsetY-offsetY)/scale;pointers.delete(e.pointerId);
 if(tap&&pendingTurret){if(y<210||y>386){showToast('Tap the highlighted ground to place the turret.');}else{const xpos=Math.round(x),reason=E.turretPlacement(s,0,pendingTurret,xpos);if(reason){showToast(reason);}else if(E.placeTurret(s,0,pendingTurret,xpos)){selectedMount=s.sides[0].mounts.findIndex(m=>m&&m.x===xpos);cancelPlacement();save();updateUI();}}}
 else if(tap&&y>128&&y<365){let near=-1,best=64;for(let i=0;i<s.sides[0].buildings.length;i++){if(!s.sides[0].buildings[i])continue;let dx=Math.abs(E.slotX(0,i,s.sides[0].buildings[i]?.type)-x),dy=Math.abs((E.slotRow(i)?274:197)-y),d=Math.hypot(dx,dy*.7);if(d<best){near=i;best=d;}}if(near>=0){selectedSlot=near;openPanel=armyPage='build';renderPanel();}else{const m=s.sides[0].mounts.findIndex(v=>v&&Math.abs(x-v.x)<45);if(m>=0){selectedMount=m;openPanel='defense';renderPanel();}}}
 if(pointers.size===0)gesture=null;else{let p=[...pointers.values()][0];gesture={camera,x:p.x,y:p.y,moved:true};}}
canvas.addEventListener('pointerup',endPointer);canvas.addEventListener('pointercancel',e=>{pointers.delete(e.pointerId);gesture=null;});
canvas.addEventListener('wheel',e=>{e.preventDefault();changeZoom(zoom*(e.deltaY<0?1.1:.91),camera+e.offsetX/scale)},{passive:false});
window.addEventListener('keydown',e=>{if(mode!=='battle'||e.target.matches('select,input,button'))return;if(e.key==='ArrowLeft'){moveCamera(camera+view/2-120);e.preventDefault()}if(e.key==='ArrowRight'){moveCamera(camera+view/2+120);e.preventDefault()}if(e.code==='Space'){moveCamera(E.baseX(0)-125);e.preventDefault()}if(e.key==='Escape'){if(pendingTurret)cancelPlacement();else{openPanel='';renderPanel();}}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='battle'){save();paused=true;updateUI()}});
window.addEventListener('pagehide',()=>save());
// Directional light for original hand-painted shapes. Transparent/UI colors remain literal.
const toneCache=new Map();
function tones(color){if(typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color))return null;let t=toneCache.get(color);if(t)return t;const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));const mix=(to,a)=>'rgb('+rgb.map((n,i)=>Math.round(n+(to[i]-n)*a)).join(',')+')';t=[mix([255,237,200],.27),color,mix([19,24,35],.43)];toneCache.set(color,t);return t;}
function material(color,x,y,w,h){const t=materialMode&&quality>0&&tones(color);if(!t||Math.abs(h)<(quality===1?15:3))return color;const g=ctx.createLinearGradient(x,y,x+w*.28,y+h);g.addColorStop(0,t[0]);g.addColorStop(.43,t[1]);g.addColorStop(1,t[2]);return g;}
function poly(p,fill,stroke,lineWidth=1){ctx.beginPath();p.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();if(fill){let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;for(const [x,y] of p){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}ctx.fillStyle=material(fill,l,t,r-l,b-t);ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lineWidth;ctx.lineJoin='round';ctx.stroke()}}
function ellipse(x,y,rx,ry,color,stroke){ctx.beginPath();ctx.ellipse(x,y,Math.max(.01,rx),Math.max(.01,ry),0,0,6.283);ctx.fillStyle=material(color,x-rx,y-ry,rx*2,ry*2);ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke()}}
function round(x,y,w,h,r,fill,stroke){ctx.beginPath();ctx.roundRect(x,y,w,h,Math.min(r,Math.abs(w)*.5,Math.abs(h)*.5));ctx.fillStyle=material(fill,x,y,w,h);ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke()}}
function line(a,b,c,d,color,w=2){ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(c,d);ctx.lineWidth=w;ctx.strokeStyle=color;ctx.lineCap='round';ctx.stroke()}
function nameplate(text,x,y,fg='#e9f0d8',bg='#142e28c9',font=11){ctx.font='700 '+font+'px system-ui';ctx.textAlign='center';let n=ctx.measureText(text).width+15;round(x-n/2,y-14,n,20,5,bg);ctx.fillStyle=fg;ctx.fillText(text,x,y);}
function bar(x,y,w,ratio,color){round(x-w/2-1,y-1,w+2,7,2,'#071329');if(ratio>0){const width=w*Math.min(1,ratio);round(x-w/2,y,width,5,1,ratio<.23?'#ff6149':color);line(x-w/2,y+1,x-w/2+width,y+1,'#ffffff66',1);if(w>=50)for(let j=1;j<4;j++)line(x-w/2+w*j/4,y,x-w/2+w*j/4,y+5,'#06132999',1);}}
function seeded(i){let t=Math.sin(i*127.1+311.7)*43758.5453;return t-Math.floor(t)}
function drawTree(x,y,size,seed){ctx.save();ctx.translate(x,y);ctx.scale(size,size);ellipse(3,4,29,7,'#213d2c42');poly([[-6,4],[-4,-56],[3,-78],[11,-58],[7,4]],'#513b2e');line(0,-38,-20,-62,'#6a4b35',5);line(3,-45,17,-64,'#6a4b35',4);for(let i=0;i<6;i++){let a=i*1.13+seed;ellipse(Math.cos(a)*20,-62+Math.sin(a)*13,24,16,i%2?'#467744':'#5e8c4b');}ellipse(0,-78,22,16,'#769950');ctx.restore();}
function drawGrove(side,idx){if(paint.grove(side,idx))return;let n=E.NODES[idx],x=E.worldX(side,n.distance);if(x<camera-90||x>camera+view+90)return;let y=272;ellipse(x,y+4,49,13,'#426e4930');for(let j=0;j<4;j++){let a=x-27+j*18;poly([[a-8,y+4],[a-5,y-5-(j%2)*4],[a,y-15-(j%2)*3],[a+7,y-4],[a+8,y+4]],idx===2?'#b890d9':idx===1?'#eda761':'#9cd378','#4b6b49',1.2);line(a,y-12,a,y+1,'#f7e5b280',1.5);}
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
function drawFieldTurret(i,j,m){if(paint.turret(i,j,m))return;if(!m||m.hp<=0||m.x<camera-80||m.x>camera+view+80)return;const p=s.sides[i],c=clans[i];ctx.save();ctx.translate(m.x,312);ellipse(0,5,36,9,'#21382c55');if(i===1){drawColonyTurret(m);bar(0,-112,55,m.hp/m.maxHp,c.main);nameplate(E.factionTurretName(i,m.type,p.era)+' · FIXED',0,18,c.light,'#352746dc',9);ctx.restore();return;}if(p.era===4){drawRenTurret(m);}else if(p.era===3){drawPirateTurret(m);}else if(p.era===2){masonry(-23,-42,46,42,'#9d9b8b','#414942',3);masonry(-28,-45,56,8,'#b4ad99','#4d5149',1);}else{poly([[-27,0],[-20,-45],[20,-45],[27,0]],p.era===1?'#98744d':'#705437','#483d2a',2);line(-23,0,18,-44,'#caa776',3);line(23,0,-18,-44,'#caa776',3);round(-30,-7,60,8,3,'#7c7952','#4a4830');}if(p.era<3)drawMount(i,j,m,c,p.era);bar(0,-126,55,m.hp/m.maxHp,c.main);nameplate(E.mountName(m.type,p.era)+' '+m.level,0,18,c.light,'#19322cde',9);if(i===0&&openPanel==='defense'&&j===selectedMount){ctx.strokeStyle='#ffe4a4';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,4,34,10,0,0,6.283);ctx.stroke();}ctx.restore();}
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
function drawColonyUnit(u,worker=false){const e=0,a=colonyPalette[0],y=worker?278:338+(u.lane??0)*10,x=u.x,phase=artTime()*(u.attacking?7:11)+(u.phase||0),bob=Math.sin(phase)*1.7,fly=!worker&&E.isAir(u.type),heavy=u.type==='heavy',runner=u.type==='runner',ranged=u.type==='ranged',lancer=u.type==='lancer',bomber=u.type==='bomber',size=worker?.82:heavy?1.30:runner?.86:1;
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
 ctx.restore();if(!paintingPortrait&&(!worker||u.hp<u.maxHp))bar(x,fly?y-(bomber?161:147):y-48*size,28*size,u.hp/u.maxHp,'#d3a2eb');
}
// Renaissance: ivory masonry, hammered brass, vermilion tile, silk and canvas.
// Original articulated characters, buildings and early mechanical flight silhouettes.
const renInk='#352d36',renCream='#ead8b4',renTile='#aa584c',renTrim='#c9953e',renRed='#803b50',renBlue='#36536a',renMetal='#9eafb3',renTeal='#73d6b3',renWood='#876347';
function renArch(x,y,w,h,fill='#453946',edge=renInk){
 ctx.beginPath();ctx.moveTo(x,y+h);ctx.lineTo(x,y+w/2);ctx.quadraticCurveTo(x,y,x+w/2,y);ctx.quadraticCurveTo(x+w,y,x+w,y+w/2);ctx.lineTo(x+w,y+h);ctx.closePath();ctx.fillStyle=material(fill,x,y,w,h);ctx.fill();ctx.strokeStyle=edge;ctx.lineWidth=1.4;ctx.stroke();
}
function renColumn(x,y,h,w=10){
 round(x-w/2,y-h,w,h,1,renCream,renInk);line(x-2,y-h+4,x-2,y-4,'#fff0d2',1.3);round(x-w*.7,y-h-3,w*1.4,5,1,renTrim,renInk);round(x-w*.7,y-5,w*1.4,5,1,'#cdb891',renInk);
}
function renRoof(x,y,w,h){poly([[x-w/2,y],[x-w*.38,y-h],[x+w*.38,y-h],[x+w/2,y]],renTile,renInk,1.7);for(let j=-3;j<=3;j++)line(x+j*w/8,y-1,x+j*w*.095,y-h+2,'#edab866f',1.3);line(x-w/2+1,y,x+w/2-1,y,renTrim,2.5);}
function renDome(x,y,w,h){
 ctx.beginPath();ctx.moveTo(x-w/2,y);ctx.bezierCurveTo(x-w*.5,y-h*.7,x-w*.18,y-h,x,y-h);ctx.bezierCurveTo(x+w*.2,y-h,x+w*.5,y-h*.7,x+w*.5,y);ctx.closePath();ctx.fillStyle=material(renTile,x-w/2,y-h,w,h);ctx.fill();ctx.strokeStyle=renInk;ctx.lineWidth=1.8;ctx.stroke();
 for(let j=-2;j<=2;j++){ctx.beginPath();ctx.moveTo(x+j*w*.19,y);ctx.quadraticCurveTo(x+j*w*.17,y-h*.72,x,y-h);ctx.strokeStyle='#e5ab82';ctx.lineWidth=1.1;ctx.stroke();}
 round(x-w*.53,y-2,w*1.06,5,1,renTrim,renInk);round(x-4,y-h-9,8,9,1,renCream,renInk);ellipse(x,y-h-10,4,4,renTrim,renInk);
}
function renWheel(x,y,r){
 ellipse(x,y,r,r,renWood,renInk);ellipse(x,y,r*.76,r*.76,'#3b3541',renTrim);for(let j=0;j<8;j++){let a=j*Math.PI/4;line(x,y,x+Math.cos(a)*r*.80,y+Math.sin(a)*r*.80,renTrim,1.8);}ellipse(x,y,r*.24,r*.24,renTrim,renInk);
}
function renBanner(x,y,h=27){line(x,y,x,y-h,renTrim,2.5);poly([[x,y-h],[x+22,y-h+3],[x+18,y-h+12],[x+24,y-h+18],[x,y-h+16]],renRed,renInk,1);poly([[x+7,y-h+6],[x+12,y-h+9],[x+7,y-h+12],[x+3,y-h+9]],renCream);}
function renFacade(w,h){round(-w/2,-h,w,h,2,'#daba90',renInk);line(-w/2+2,-h+5,w/2-2,-h+5,renCream,2);for(let y=-h+15;y<0;y+=13)line(-w/2+2,y,w/2-2,y,'#9d785c65',1);}
function renGun(x,y,len=39,angle=-.12,bore=7){ctx.save();ctx.translate(x,y);ctx.rotate(angle);round(-12,-bore/2,len+12,bore,2,'#977341',renInk);round(len-5,-bore/2-2,7,bore+4,2,'#d7af59',renInk);line(-10,-bore/2+2,len-4,-bore/2+2,'#f4db91',1.5);for(const a of [-6,8,len-11])line(a,-bore/2,a,bore/2,renTrim,2);ctx.restore();}
function drawRenHQ(){
 renFacade(158,53);
 for(const x of [-57,-29,0,29,57]){renColumn(x,0,47,9);if(x!==0)renArch(x-7,-39,14,27,'#4b5860',renInk);}
 renArch(-17,-43,34,43,'#3b3844',renTrim);line(-20,-8,20,-8,renCream,2);
 round(-81,-58,162,9,2,renCream,renInk);renFacade(106,97);
 for(const x of [-36,-12,12,36]){renArch(x-8,-84,16,25,renBlue,renTrim);renColumn(x-11,-57,34,6);}
 round(-56,-102,112,9,2,renCream,renInk);renDome(0,-100,89,63);
 for(const x of [-72,72]){round(x-11,-105,22,50,2,renCream,renInk);renArch(x-5,-98,10,23,'#4e5861',renTrim);renDome(x,-105,32,24);}
 for(const x of [-64,64])renBanner(x,-58,26);
 for(let i=-3;i<=3;i++)ellipse(i*18,-54,1.6,1.6,renTrim,renInk);
 poly([[-31,-3],[-23,-10],[23,-10],[31,-3]],renCream,renInk,1);
}
function drawRenFacility(type){
 const hall=(w=68,h=46)=>{renFacade(w,h);renColumn(-w/2+7,0,h-3,7);renColumn(w/2-7,0,h-3,7);renRoof(0,-h,w+12,20);};
 if(type==='gather'){
  hall(75,39);for(const x of [-21,0,21])renArch(x-7,-33,14,32,'#71604c',renTrim);
  for(const x of [-29,-11,7,24]){round(x-6,-12,12,11,2,renWood,renInk);line(x-5,-8,x+5,-8,renTrim,1.7);ellipse(x,-13,5,2.5,'#c7a068',renInk);}
 }else if(type==='camp'){
  hall(66,53);renArch(-12,-37,24,37,renBlue,renTrim);for(const x of [-22,22])renBanner(x,-40,24);poly([[-11,-46],[0,-58],[11,-46],[0,-36]],renRed,renTrim);line(-4,-51,5,-41,renCream,2);
 }else if(type==='perch'){
  hall(79,54);for(const x of [-23,0,23]){renArch(x-8,-46,16,28,'#383b49',renTrim);renGun(x,-33,15,-.13,4);}
  line(-33,-20,33,-20,renCream,2);
 }else if(type==='works'){
  renFacade(81,42);renColumn(-34,0,53,11);renColumn(34,0,53,11);renRoof(0,-54,88,18);renArch(-24,-39,48,39,'#393741',renTrim);
  renWheel(-16,-10,10);renWheel(17,-10,10);renGun(-18,-24,42,-.09,9);line(0,-52,0,-29,renTrim,2);
 }else if(type==='trail'){
  hall(72,32);renColumn(-30,-32,47,7);renColumn(30,-32,47,7);renRoof(0,-79,75,14);renBanner(23,-37,35);
  for(const x of [-13,13]){line(x,-18,x+15,-56,renMetal,2.5);ellipse(x,-19,5,3,renTrim,renInk);}
 }else if(type==='pike'){
  hall(67,48);renArch(-17,-33,34,33,renBlue,renTrim);
  for(let j=0;j<4;j++){const x=-29+j*16;line(x,0,x+11,-66,renWood,3);poly([[x+11,-77],[x+4,-66],[x+10,-62],[x+19,-69]],renMetal,renInk,1);}
 }else if(type==='glide'){
  renFacade(65,24);for(const x of [-31,31])renColumn(x,-20,48,9);renRoof(0,-68,81,19);
  const yy=-46;poly([[-41,yy+12],[-23,yy-13],[0,yy-6],[22,yy-17],[40,yy+10],[12,yy+4],[0,yy+10],[-12,yy+4]],renCream,renInk,1.6);
  for(let j=-1;j<=1;j++)line(0,yy+10,j*21,yy-10,renWood,1.7);renWheel(0,-25,7);
 }else if(type==='aerie'){
  renFacade(83,42);for(const x of [-32,32])renColumn(x,0,61,8);renRoof(0,-64,93,18);
  ellipse(0,-48,27,15,renRed,renTrim);for(const x of [-14,0,14])line(x,-61,x*.6,-34,renCream,1.5);line(-19,-37,-9,-19,renWood,2);line(19,-37,9,-19,renWood,2);round(-16,-24,32,17,3,renWood,renTrim);renGun(6,-18,23,-.22,5);
 }else if(type==='giant'){
  renFacade(94,59);for(const x of [-39,39])renColumn(x,0,89,12);
  renRoof(0,-89,108,24);renArch(-37,-72,74,72,'#3a3943',renTrim);
  renWheel(-23,-11,12);renWheel(23,-11,12);
  ellipse(0,-32,37,29,renWood,renTrim);for(let j=-2;j<=2;j++)line(j*9,-55,j*14,-10,renTrim,2.6);
  round(-13,-46,26,20,3,renMetal,renInk);renGun(12,-31,30,0,9);renBanner(40,-62,32);
 }
}
function drawRenTurret(m){
 renFacade(55,44);for(const x of [-20,20])renColumn(x,0,43,7);
 round(-32,-49,64,8,2,renCream,renInk);renArch(-10,-32,20,32,'#3d3e48',renTrim);
 if(m.type==='repeater'){
  round(-20,-76,40,27,4,renBlue,renTrim);
  for(let j=0;j<4;j++)renGun(-11+j*3,-71+j*5,39,-.12,4.2);
  renWheel(-18,-59,8);
 }else if(m.type==='ballista'){
  renWheel(-16,-60,11);renWheel(16,-60,11);renGun(-13,-78,59,-.1,11);
 }else{
  round(-22,-71,44,23,4,renWood,renInk);renGun(-7,-74,38,-.82,16);renWheel(-18,-59,9);renWheel(18,-59,9);
 }
 for(let i=0;i<m.level;i++)ellipse(-10+i*10,-16,3.2,3.2,renTrim,renInk);
}
function renHelmet(x,y,type,tr){
 const skin='#bf896b';ellipse(x,y+3,8.5,10.5,skin,renInk);poly([[x+4,y-2],[x+11,y+3],[x+6,y+6],[x+2,y+9]],'#e0b28b',renInk,.9);line(x+3,y-2,x+7,y-2,renInk,1.5);
 if(type==='worker'||type==='runner'||type==='ranged'){
  ellipse(x-1,y-7,14,4,renInk);poly([[x-9,y-7],[x-5,y-18],[x+9,y-14],[x+12,y-7]],type==='worker'?renWood:renRed,renInk,1.4);line(x-10,y-7,x+12,y-7,renTrim,2);
  if(type!=='worker')poly([[x-3,y-14],[x-14,y-26],[x-10,y-30],[x-2,y-23],[x+2,y-14]],renCream,renInk,1);
 }else{poly([[x-10,y+5],[x-11,y-6],[x-4,y-17],[x+7,y-18],[x+12,y-6],[x+9,y+1],[x+1,y+5]],renMetal,renInk,1.5);line(x+1,y-13,x+1,y-3,renCream,2);line(x+1,y-1,x+9,y-3,renInk,2);if(tr.health>=3)poly([[x-6,y-16],[x-10,y-26],[x-4,y-30],[x+3,y-18]],renRed,renInk,1.2);}
}
function drawRenUnit(u,worker=false){
 const v=unitPose(u,worker),t=v.type,m=motion(u,worker,v),tr=worker?(u.upgrades||E.gatherTraining(s.sides[0])):E.trainingOf(u),p=tr.power,h=tr.health,f=tr.speed;
 const brass=h>=3?'#dfb76d':'#b18e54',metal=h>=2?'#b7c3c6':renMetal;
 if(v.air){
  const big=t==='bomber',alt=big?126:93,flap=Math.sin(m.p)*6;startUnit(v,-alt+Math.sin(m.p*.45)*4,big?35:29);
  if(big){
   // Tri-plane bombard kite: triangular sail cells, suspended brass carriage.
   for(const k of [-1,1]){poly([[0,-33],[k*31,-42+flap*k],[k*48,-11+flap*k],[k*21,0],[0,-10]],renCream,renInk,1.4);poly([[k*8,-31],[k*30,-38+flap*k],[k*25,-20],[k*12,-18]],renRed,renInk,1);line(k*31,-39+flap*k,k*18,12,renWood,2.5);}
   round(-23,4,46,23,4,renWood,renInk);line(-22,9,22,9,renTrim,2);renGun(4,15,33+p*2,-.13,8);for(let k=-1;k<=1;k++)ellipse(k*8,20,3,3,renTrim,renInk);
  }else{
   // Articulated bat-wing frame, pilot pod and oscillating spars.
   for(const k of [-1,1]){poly([[0,-13],[k*17,-34+flap*k],[k*(44+p),-19+flap*k],[k*30,1],[k*14,-3],[0,9]],k===-1?'#cfb58c':renCream,renInk,1.5);for(let j=1;j<=3;j++)line(0,-2,k*(j*12),-24+flap*k+j*3,renWood,1.7);line(k*7,-17,k*(41+p),-18+flap*k,brass,2);}
   ellipse(0,4,15,11,renBlue,renTrim);renHelmet(3,-3,'ranged',tr);renGun(8,9,24+p*2,-.2,4.5);ellipse(-9,7,4,4,renTrim,renInk);
  }
  if(h>1)for(let j=1;j<h;j++)ellipse(-14+j*7,12,2.1,2.1,brass,renInk);
  ctx.restore();finishUnit(u,worker,v,v.y-alt-51,big?55:43);return;
 }
 if(t==='heavy'){
  startUnit(v,m.bob,36);
  for(const x of [-24,23]){ctx.save();ctx.translate(x,-12);ctx.rotate(m.p*.27);renWheel(0,0,12+Math.floor(h/2));ctx.restore();}
  poly([[-40,-21],[-32,-54],[-4,-67],[29,-54],[42,-20]],renMetal,renInk,1.9);
  poly([[-35,-25],[-27,-50],[-5,-60],[-2,-25]],renBlue,renInk,1);
  for(let j=-2;j<=2;j++){line(j*12,-50+Math.abs(j)*6,j*14,-23,brass,2);ellipse(j*14,-26,2,2,renTrim,renInk);}
  round(5,-47,27,14,3,renInk,renTrim);renGun(20-m.hit*4,-41,33+p*3,-.06,9+Math.floor(p/2));
  for(let i=1;i<h;i++)round(-34+i*9,-22,8,5,1,brass,renInk);
  renBanner(-25,-51,23);ctx.restore();finishUnit(u,false,v,v.y-80,54);return;
 }
 const fast=t==='runner',lean=fast?5:m.hit*2,body=worker?renWood:fast?renRed:renBlue,hip=-24,shoulder=-48;
 startUnit(v,m.bob,worker?16:20);
 const sc=worker?.84:fast?.95:1;ctx.scale(sc,sc);
 for(const j of [-1,1]){
  const x=j*7,k=x+m.step*j*7,z=x+m.step*j*(fast?15:11),fy=-3-Math.max(0,m.lift*j)*5;
  limb(x,hip,k,-13,body,'#9c8984',6);limb(k,-13,z,fy,h>=2?metal:renInk,'#c4c6b9',5);ellipse(z+4,fy,8,3,renInk,renTrim);
  if(f>=2)round(z-3,fy-10,8,7,1,brass,renInk);
 }
 // Silhouette: tailored doublet, flared cape or waistcoat, polished chest plate.
 if(fast){poly([[-9,-48],[-27,-38-m.step*3],[-32,-15],[-6,-23]],renRed,renInk,1.6);line(-11,-46,-26,-18,renTrim,1.5);}
 poly([[-13,shoulder],[8+lean,shoulder-2],[16+lean,shoulder+7],[11,hip],[-13,hip],[-15,shoulder+7]],body,renInk,1.7);
 if(!worker){poly([[-11,-45],[4,-47],[12,-39],[7,-27],[-8,-27]],metal,renInk,1.4);for(let j=0;j<h;j++)line(-8,-43+j*3,7,-42+j*3,brass,1.3);line(-8,-44,8,-28,renRed,2.4);}
 line(-12,hip,11,hip,brass,3);
 renHelmet(lean,-59,t,tr);
 if(h>=2&&!worker){ellipse(-10,-47,7+h,6+h*.4,brass,renInk);ellipse(11+lean,-47,6+h*.5,6,brass,renInk);}
 limb(-9,-44,-19,-34,body,'#bc9d86',6);ellipse(-19,-34,4,4,'#c38d72',renInk);
 const handX=17+lean+m.hit*(t==='lancer'?12:6),handY=-36-m.hit*5;
 limb(10+lean,-44,handX-4,-39,body,'#b5a0a2',6);limb(handX-4,-39,handX,handY,metal,'#d1d5c9',5);ellipse(handX,handY,4,4,'#c8906e',renInk);
 if(worker){
  round(-28,-42,18,28,3,renWood,renInk);line(-26,-37,-12,-37,renTrim,2);line(-26,-21,-12,-21,renTrim,2);
  for(let j=0;j<4;j++)line(-25,-33+j*4,-12,-33+j*4,'#d4b38b',1);
  if(u.mode==='back'||paintingPortrait)for(let i=0;i<3;i++)ellipse(-24+i*5,-43,4,4,'#d6a552',renInk);
 }else{
  ctx.save();ctx.translate(handX,handY);
  if(t==='guard'||fast){
   ctx.rotate(fast?-.8+m.hit*.75:.55+m.hit*.90);round(-2,-6,4,12,1,renWood,renInk);line(-7,-7,7,-7,brass,3);
   poly([[-3,-8],[-2,-39-p*3],[1,-48-p*3],[4,-36-p*3],[3,-8]],metal,renInk,1.1);line(0,-10,1,-45-p*3,renCream,1.5);
  }else if(t==='ranged'){
   round(-19,-6,27,11,3,renWood,renInk);renGun(0,-4,40+p*3,-.12,6);ellipse(-15,-1,3,3,brass,renInk);
  }else if(t==='lancer'){
   ctx.rotate(-.09+m.hit*.09);round(-15,-2,55+p*5,4,1,renWood,renInk);poly([[40+p*5,0],[35+p*5,-11],[48+p*5,-9],[60+p*5,-2],[47+p*5,6],[37+p*5,6]],metal,renInk,1.5);line(39+p*5,-5,52+p*5,-2,renCream,1.5);
  }
  ctx.restore();
  if(t==='guard'){poly([[-24,-39],[-11,-43],[-5,-34],[-8,-21],[-15,-14],[-25,-23]],renRed,renTrim,2);poly([[-19,-35],[-12,-28],[-19,-21],[-22,-28]],renCream);}
  for(let j=1;j<tr.respawn;j++)round(-11-j*2,-29,4,6,1,renTrim,renInk);
 }
 ctx.restore();finishUnit(u,worker,v,v.y-87*sc,34);
}
function drawRenGiant(u,v){
 const tr=E.trainingOf(u),m=motion(u,false,v),h=tr.health,p=tr.power;
 startUnit(v,m.bob,66);
 // A massive turtle-shaped armored land fortress. Rotating wheel bogies, plated cupola,
 // distinctive gilded sunburst ram and side embrasures; no shared pirate ship silhouette.
 for(const x of [-48,-19,19,48]){ctx.save();ctx.translate(x,-15);ctx.rotate(m.p*.21);renWheel(0,0,14);ctx.restore();}
 round(-65,-29,130,21,5,renWood,renInk);
 ctx.beginPath();ctx.moveTo(-65,-30);ctx.bezierCurveTo(-65,-85,-36,-115,0,-115);ctx.bezierCurveTo(37,-115,65,-85,65,-30);ctx.closePath();ctx.fillStyle=material('#8d9c9a',-65,-115,130,85);ctx.fill();ctx.strokeStyle=renInk;ctx.lineWidth=2.5;ctx.stroke();
 for(let j=-3;j<=3;j++){ctx.beginPath();ctx.moveTo(j*18,-31);ctx.quadraticCurveTo(j*16,-97,0,-114);ctx.strokeStyle=renTrim;ctx.lineWidth=3;ctx.stroke();for(let n=0;n<5;n++)ellipse(j*16,-34-n*9+Math.abs(j)*3,2,2,'#e0c17f',renInk);}
 round(-22,-123,44,20,3,renBlue,renTrim);renDome(0,-124,45,22);
 for(const x of [-40,-13,14,40]){round(x-7,-57,14,11,2,renInk,renTrim);renGun(x,-51,16,0,4);}
 ctx.save();ctx.translate(47,-42);ctx.translate(-m.hit*3,0);poly([[-5,-9],[11,-19],[28,-10],[36,0],[27,10],[10,19],[-5,8]],renTrim,renInk,2);ellipse(11,0,9,9,renRed,renInk);for(let j=0;j<8;j++){let a=j*Math.PI/4;line(11+Math.cos(a)*10,Math.sin(a)*10,11+Math.cos(a)*17,Math.sin(a)*17,renCream,1.6);}ctx.restore();
 renGun(8-m.hit*6,-106,45+p*4,-.08,10);
 renBanner(-27,-111,26);for(let j=1;j<h;j++)round(-55+j*23,-31,18,9,1,'#d7b35f',renInk);
 ctx.restore();finishUnit(u,false,v,v.y-160,83);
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
function pirateHead(x,y,skin='#d7a276',hat=true){ellipse(x,y,8,10,skin,pirateInk);ellipse(x-5,y+1,2.9,4.2,skin,pirateInk);poly([[x+5,y-6],[x+10,y],[x+6,y+3],[x+4,y+7],[x,y+9]],'#d5a47c',pirateInk,1);line(x+1,y-4,x+6,y-4,pirateInk,1.4);ellipse(x+5,y-2,1.7,1.7,pirateInk);line(x+3,y+5,x+7,y+5,pirateInk,1);line(x,y+8,x+5,y+7,'#62493e',1.6);if(hat){poly([[x-15,y-9],[x-9,y-18],[x,y-13],[x+9,y-18],[x+14,y-9],[x,y-5]],pirateCloth,pirateInk,1.5);line(x-13,y-9,x+12,y-9,pirateGold,2);ellipse(x,y-9,2,2,pirateGold,pirateInk);}else{poly([[x-9,y-7],[x-5,y-13],[x+5,y-12],[x+9,y-6]],pirateAccent,pirateInk,1);line(x-8,y-6,x+8,y-6,pirateGold,1.1);}}
function pirateLeg(x,y,step,k=1){line(x,y,x+step*k,y+11,pirateCloth,6);line(x+step*k,y+11,x+step*k+6,y+12,pirateInk,4);}
function drawPirateUnit(u,worker=false){
 const v=unitPose(u,worker),{type:t,y,phase:p}=v,step=v.moving?Math.sin(p)*8:0,hit=u.attacking?Math.sin(p)*6:0;
 if(v.air){
  const bomber=t==='bomber',alt=bomber?114:89,bob=Math.sin(p*.55)*4;
  startUnit(v,-alt+bob,bomber?37:26);
  if(bomber){ // Aerial corsair: striped gas envelope, rigging, suspended cannon hull.
   ellipse(0,-22,37,23,pirateCloth,pirateInk);ellipse(-14,-22,10,22,pirateSail,pirateInk);ellipse(13,-22,11,22,pirateSail,pirateInk);line(-35,-22,35,-22,pirateGold,2);if(quality>0){for(let k=-2;k<=2;k++)line(k*13,-40,k*13,-5,'#766c5b88',1);ellipse(-10,-31,20,6,'#fff3cc24');}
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

function drawHQ(i,visualEra=null){if(paint.headquarters(i,visualEra))return;const p=visualEra===null?s.sides[i]:{...s.sides[i],era:visualEra,transition:0},x=E.baseX(i),c=clans[i],y=312;ctx.save();ctx.translate(x,y);ellipse(0,3,89,15,'#182b2148');
 if(i===1){drawColonyHQ(p);hqDetail(1,p.era);ctx.restore();return;}
 if(p.era===0){
 poly([[-42,0],[-34,-100],[-14,-138],[1,-104],[17,-150],[35,-97],[46,0]],'#6b4c34','#3e3729',2);
 line(-15,-16,-12,-99,'#8b6849',5);line(17,-18,12,-101,'#9d7750',3);
 for(let j=0;j<5;j++){let cx=(j-2)*26,cy=-126+(j%2)*10;ellipse(cx,cy,40,31,j%2?'#477f50':'#4b6940','#35583c');ellipse(cx-7,cy-9,28,15,'#75a15b');}
 poly([[-75,-67],[-49,-97],[-20,-68],[-44,-39]],'#a78b52','#523d29',2);poly([[26,-62],[52,-95],[80,-65],[56,-44]],'#b6a263','#523d29',2);line(-51,-78,48,-78,'#ccab6f',6);line(-35,-59,31,-59,'#5b3c2b',6);ctx.strokeStyle='#d4bd89';ctx.lineWidth=2;for(let t=-25;t<25;t+=5)line(t,-54,t,-6,'#caa77a',1);round(-16,-33,32,32,5,'#302619');
 }else if(p.era===2){
 drawStoneHQ(c);
 }else if(p.era===4){
 drawRenHQ();
 }else if(p.era===3){
 drawPirateHQ(c);
 }else{
 poly([[-72,0],[-63,-86],[-33,-114],[0,-139],[35,-115],[62,-86],[72,0]],'#8d643d','#4e3d2c',2.5);poly([[-80,-85],[0,-152],[80,-85],[61,-69],[0,-119],[-61,-69]],'#c4a06a','#684b31',2);for(let j=-52;j<=52;j+=13)line(j,-78,j,-2,'#533c27',3);poly([[-20,0],[-20,-45],[0,-61],[20,-45],[20,0]],'#312b20','#ddbb7f',2);for(let j=0;j<7;j++)line(-57+j*19,-87,-45+j*15,-93,c.dark,2);
 ellipse(0,-122,13,13,c.main,'#2a4c3b');poly([[0,-137],[8,-124],[0,-111],[-8,-124]],c.light);
 }
 hqDetail(0,p.era);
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
 if(era===4){for(const x of [-39,39])renColumn(x,0,35+(level-2)*10,9);round(-42,-10,84,9,1,renCream,renTrim);if(level>=3){renBanner(-36,-45,28);renBanner(36,-45,28);}return;}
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
function drawBuilding(i,slot,b){if(paint.facility(i,slot,b))return;const p=s.sides[i],x=E.slotX(i,slot,b?.type),y=E.slotRow(slot)?312:254,c=clans[i];if(x<camera-80||x>camera+view+80)return;ctx.save();ctx.translate(x,y);
 if(!b){ellipse(0,0,43,13,'#d9cc8d26','#b4c99e99');ctx.strokeStyle='#d8e0a8a0';ctx.setLineDash([4,4]);ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(0,0,40,12,0,0,6.28);ctx.stroke();ctx.setLineDash([]);if(i===0){nameplate('PLOT '+(slot+1),0,-15,'#e4f5d4','#33543eab',8);}ctx.restore();return;}
 ellipse(0,4,45,8,'#1a33284a');const drawType=E.getBuildingData(b.type,p.era).visualType||b.type,tribal=p.era===1,wood=tribal?'#94613e':'#7c6540',roof=tribal?'#c6a565':'#639166',edge='#42372b';
 ctx.save();ctx.scale(1+.045*(b.level-1),1+.065*(b.level-1));
 if(i===1){drawColonyFacility(drawType);structureDetail(i,p.era,drawType,b);facilityReinforcement(i,p.era,b.level);ctx.restore();if(b.hp<b.maxHp)bar(0,-94,42,b.hp/b.maxHp,c.main);nameplate(E.factionBuildingName(i,b.type,p.era)+' '+b.level,0,13,c.light,'#352746db',9);ctx.restore();return;}
 if(p.era===4){drawRenFacility(drawType);}
 else if(drawType==='giant'){drawGiantFacility(p.era);}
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
 structureDetail(i,p.era,drawType,b);facilityReinforcement(i,p.era,b.level);facilityTrainingMarks(b);ctx.restore();if(b.hp<b.maxHp)bar(0,-92,42,b.hp/b.maxHp,c.main);nameplate(E.getBuildingName(b.type,p.era)+' '+b.level,0,13,c.light,'#1f382fd4',9);ctx.restore();
}
/* Every era uses separate original silhouettes. Combat roles share mechanics, never a sprite.
 * Ground fighters are drawn in local world coordinates; animations are driven by battle time.
 * Player: tailed primates / upright woodland clan / animated carved-stone constructs.
 * Rival: fungi / living briars / angular crystal organisms.
 */
function unitPose(u,worker){const era=worker?s.sides[u.side].era:u.era,type=worker?'worker':u.type;return{era,type,y:worker?278:338+(u.lane??0)*10,x:u.x,phase:artTime()*(u.attacking?7:10)+(u.phase||0),moving:u._moving??(!u.attacking&&(!worker||!u.wait)),air:!worker&&E.isAir(type)};}
function finishUnit(u,worker,v,top,w=29){if(!paintingPortrait&&(!worker||u.hp<u.maxHp))bar(v.x,top,w,u.hp/u.maxHp,clans[u.side].main);}
function startUnit(v,dy=0,wide=19){if(quality>0)ellipse(v.x-3,v.y+4,wide*1.28,6,'#08162d24');ellipse(v.x,v.y+3,wide,4,'#10192368');ctx.save();ctx.translate(v.x,v.y+dy);}
function drawCanopyUnit(u,worker=false){
 const v=unitPose(u,worker),{type:t,x,y,phase:p}=v,fur='#865d41',skin='#e0b284',edge='#4c3528',accent='#73d6b3',leaf='#6c9b51',step=v.moving?Math.sin(p)*5:0,sw=Math.sin(p)*6,hit=u.attacking?Math.sin(p)*7:0;
 if(v.air){const bomber=t==='bomber',alt=bomber?126:93,bob=Math.sin(p*.55)*4;startUnit(v,-alt+bob,bomber?28:18);
  if(bomber){ // Four-leaf canopy hammock, laden with nuts.
   for(const [cx,cy,r] of [[-24,-18,-1],[24,-18,1]]){poly([[0,-10],[cx*.65,-44],[cx*1.9,-29],[cx*1.45,-10],[cx*.7,0]],leaf,edge,2);line(0,-10,cx*1.35,-27,'#d9dda1',2);line(cx,-14,cx*.45,12,'#90754a',2);if(quality>0)for(let k=1;k<=3;k++){line(cx*.34*k,-12-k*3,cx*.5*k,-21-k*3,'#d4dca883',1);}}
   poly([[-21,1],[21,1],[17,20],[-17,20]],'#a47d43',edge,2);for(let j=-1;j<=1;j++)ellipse(j*11,4+(j%2)*3,6,7,'#d2a85a',edge);line(-19,11,19,11,accent,2);ellipse(-16,-6,7,8,fur,edge);ellipse(-12,-6,5,5,skin);
  }else{ // Two tapered leaves, primate grips central vine.
   poly([[-37,-12],[-26,-32],[-11,-32],[1,-9],[-12,2]],leaf,edge,2);poly([[1,-9],[18,-35],[35,-18],[28,-3],[5,4]],'#94b96f',edge,2);line(-30,-22,0,-4,'#d7e5a1',2);line(26,-26,2,-4,'#d7e5a1',2);if(quality>0)for(let k=1;k<=3;k++){line(-k*8,-k*6,-k*9,-k*6-9,'#d2dfa29a',1);line(k*7,-k*7,k*9,-k*7-7,'#eff0bb80',1);}line(0,-10,0,6,'#77533c',2);ellipse(1,5,7,10,fur,edge);ellipse(6,-2,7,7,fur,edge);ellipse(9,-1,5,5,skin);ellipse(10,-2,1.4,1.4,edge);line(-3,7,-12,13,fur,3);line(4,8,7,17,fur,3);ctx.beginPath();ctx.moveTo(-4,9);ctx.bezierCurveTo(-20,20,-25,1,-15,0);ctx.strokeStyle=fur;ctx.lineWidth=3;ctx.stroke();}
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
function stoneFacet(points,base,light,edge='#454a4b'){poly(points,base,edge,1.6);const a=points[0],b=points[1],c=points[2],mid=[(b[0]+c[0])/2,(b[1]+c[1])/2];poly([a,b,mid],light);if(materialMode&&quality>0&&Math.hypot(b[0]-a[0],b[1]-a[1])>17){const ax=a[0]*.67+b[0]*.33,ay=a[1]*.67+b[1]*.33,bx=b[0]*.67+mid[0]*.33,by=b[1]*.67+mid[1]*.33;line(ax,ay,bx,by,'#f1eee269',.9);const cx=(a[0]+b[0]+c[0])/3,cy=(a[1]+b[1]+c[1])/3;line(cx,cy,cx+2,cy+3,'#263e444c',.8);line(cx+2,cy+3,cx+6,cy+2,'#263e444c',.8);}}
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
// V0.5: original procedural 2.5D visual system. No simulation objects are edited by the renderer.
const landscapes=[
 {sky:['#264957','#769b94','#ecce92'],far:'#668f8b',mid:'#4b7970',near:'#305b51',grass:['#71925e','#3a6351'],road:['#bca679','#877956','#514b3e'],sun:'#f8edbb',plant:'jungle',accent:'#84dbc1'},
 {sky:['#514b69','#b78075','#f5d395'],far:'#b39885',mid:'#92715d',near:'#645b48',grass:['#ad9d60','#7b754a'],road:['#d5b27f','#a68151','#726042'],sun:'#ffe2a5',plant:'savanna',accent:'#edb878'},
 {sky:['#233e59','#7198b0','#d3e0da'],far:'#9bb2bd',mid:'#708b9a',near:'#435e68',grass:['#839a90','#526e69'],road:['#a5b0a7','#737f77','#495e60'],sun:'#d9edf0',plant:'quarry',accent:'#9cdde6'},
 {sky:['#26435d','#6f9caa','#e7d2a2'],far:'#82a8ac',mid:'#56878f',near:'#315d67',grass:['#8b9d7c','#4b7169'],road:['#c8ae7e','#9c8460','#605346'],sun:'#ffe3b1',plant:'coast',accent:'#eabe82'},
 {sky:['#505e86','#a2b2c5','#f6d9a2'],far:'#9ba8ad',mid:'#859877',near:'#536b56',grass:['#8fa86d','#567044'],road:['#d1bd91','#a28c6d','#696052'],sun:'#ffe7b4',plant:'vineyard',accent:'#efc76b'}
];
const backdropCache=new Map(),terrainCache=new Map(),portraitCache=new Map();
// V0.6.4 • Painted battlefield. Atlas data = source x,y,width,height in pixels.
// Rows: troops 0..8, production 9..17, turrets 18..20, citadel 21. Faction 5 is Thornveil.
// Deliberately no dependency on these assets to boot, load a battle or run the simulation.
const paint=(()=>{
 const {frames,icons}={"frames":[[[11,4,189,204],[216,12,204,187],[428,14,204,183],[640,7,204,198],[852,15,204,182],[4,237,204,161],[216,241,204,154],[432,216,196,204],[640,218,204,200],[852,218,204,199],[12,428,188,204],[221,428,193,204],[428,438,204,184],[641,428,201,204],[852,433,204,193],[4,645,204,193],[222,640,192,204],[428,647,204,190],[19,852,174,204],[220,852,195,204],[428,853,204,201],[640,650,416,395]],[[16,4,179,204],[216,8,204,195],[437,4,185,204],[640,4,204,204],[852,10,204,192],[4,226,204,183],[216,228,204,180],[433,216,193,204],[640,226,204,184],[852,226,204,183],[4,436,204,187],[216,440,204,179],[428,437,204,186],[640,443,204,173],[852,440,204,179],[4,643,204,197],[217,640,201,204],[428,654,204,175],[19,852,174,204],[216,862,204,183],[429,852,202,204],[640,648,416,400]],[[15,4,181,204],[216,13,204,185],[428,17,204,177],[640,4,203,204],[852,13,204,186],[4,223,204,190],[216,237,204,161],[428,233,204,170],[640,221,204,194],[852,234,204,167],[4,442,204,176],[216,436,204,188],[428,439,204,182],[640,431,204,197],[852,435,204,189],[4,647,204,189],[216,646,204,192],[428,654,204,175],[8,852,195,204],[216,857,204,193],[433,852,194,204],[640,656,416,384]],[[4,7,204,198],[216,6,204,200],[428,7,204,197],[640,15,204,181],[852,17,204,178],[4,232,204,171],[216,235,204,165],[428,227,204,181],[640,224,204,187],[852,236,204,163],[4,433,204,194],[216,436,204,187],[428,445,204,170],[655,428,173,204],[852,444,204,172],[4,653,204,178],[216,650,204,183],[428,657,204,169],[4,861,204,186],[216,862,204,183],[428,857,204,193],[640,646,416,404]],[[11,4,190,204],[229,4,177,204],[428,10,204,192],[640,10,204,192],[852,12,204,187],[4,221,204,193],[216,222,204,192],[428,221,204,194],[640,219,204,198],[852,220,204,196],[11,428,190,204],[216,430,204,200],[428,429,204,201],[646,428,191,204],[852,429,204,202],[18,640,176,204],[222,640,191,204],[429,640,202,204],[16,852,180,204],[216,864,204,179],[447,852,166,204],[640,651,416,393]],[[4,32,204,147],[216,38,204,136],[428,10,204,192],[640,18,204,175],[852,13,204,186],[4,218,204,200],[216,240,204,156],[428,220,204,196],[640,218,204,199],[852,218,204,200],[4,437,204,185],[225,428,186,204],[428,441,204,178],[640,433,204,193],[852,436,204,188],[4,654,204,176],[216,640,203,204],[428,649,204,186],[4,867,204,173],[216,873,204,161],[428,866,204,176],[640,644,416,407]]],"icons":[[4,4,120,119],[137,4,109,120],[260,19,120,90],[388,5,120,117],[516,6,120,116],[4,133,120,118],[132,132,120,120],[265,132,109,120],[388,135,120,114],[516,135,120,114],[4,263,120,114],[144,260,95,120],[260,260,119,120],[388,273,120,94],[516,260,119,120],[5,388,118,120],[148,388,88,120],[260,395,120,106],[388,391,120,113],[516,388,120,120]]};
 const pic=Object.create(null), pending=new Set(), retry=new Map(), tiles=new Map(), cards=new Map();
 const roles=['worker',...E.PLAYER_TYPES], buildings=['gather','camp','perch','works','trail','pike','glide','aerie','giant'], guns=['repeater','ballista','lobber'];
 const hues=['#79f2cd','#ffb05e','#75e8ff','#52ebff','#ffcf75','#e89aff'];
 const mists=['#24656a','#ad6335','#607d9f','#196281','#925456','#48205c'];
 const clan=n=>pic['clan'+n], sky=n=>pic['sky'+n];
 let activeEra=-1,lastCheck=-10;
 function request(id){
  if(typeof Image==='undefined'||pic[id]||pending.has(id)||performance.now()<(retry.get(id)||0))return;
  pending.add(id);const image=new Image();image.decoding='async';
  image.onerror=()=>{pending.delete(id);retry.set(id,performance.now()+12000);};
  image.onload=()=>{
   pending.delete(id);
   if(!image.naturalWidth)return;
   pic[id]=image;
   if(id==='items')document.documentElement.classList.add('painted-icons');
   if(!id.startsWith('motion'))cards.clear();
  };
  image.src='art/'+id+'.webp';
 }
 function load(e){
  if(typeof Image==='undefined')return;
  if(activeEra!==e){
   const keep=new Set([activeEra,e,5]);
   for(let i=0;i<5;i++)if(!keep.has(i)){delete pic['clan'+i];delete pic['sky'+i];delete pic['motion'+i];}
   activeEra=e;skeleton.reset();
  }
  for(const key of ['clan'+e,'sky'+e,'motion'+e,'items','paths','clan5','motion5','sky5'])request(key);
  lastCheck=performance.now();
 }
 function prepare(){
  const e=s.sides[0].era;
  if(activeEra!==e||performance.now()-lastCheck>15000)load(e);
  if(openPanel==='era'&&e+1<E.PLAYABLE_ERAS){request('sky'+(e+1));request('clan'+(e+1));request('motion'+(e+1));}
 }
 function stamp(image,box,x,y,w,h){
  if(image&&box&&w>0&&h>0)ctx.drawImage(image,box[0],box[1],box[2],box[3],x,y,w,h);
 }
 function item(id,x,y,size){
  const a=icons[id],k=size/Math.max(a[2],a[3]),w=a[2]*k,h=a[3]*k;
  stamp(pic.items,a,x-w/2,y-h/2,w,h);
 }
 function halo(x,y,r,color,power=.6){
  if(quality===0||r<=0)return;
  const key='glow'+color;let c=tiles.get(key);
  if(!c){c=makeSurface(96,96);if(!c)return;withSurface(c,()=>{
   const g=ctx.createRadialGradient(48,48,0,48,48,48);
   g.addColorStop(0,'#fff9e9f5');g.addColorStop(.16,color+'db');g.addColorStop(.43,color+'64');g.addColorStop(1,color+'00');
   ctx.fillStyle=g;ctx.fillRect(0,0,96,96);
  });tiles.set(key,c)}
  ctx.save();ctx.globalAlpha*=power;ctx.globalCompositeOperation='lighter';ctx.drawImage(c,x-r,y-r,r*2,r*2);ctx.restore();
 }
 function shadow(x,y,w,h,alpha=.7){
  if(quality===0){ellipse(x,y,w*.8,h*.75,'#13102262');return}
  if(!tiles.has('shadow')){
   const c=makeSurface(128,128);if(!c)return;
   withSurface(c,()=>{const g=ctx.createRadialGradient(64,64,1,64,64,64);g.addColorStop(0,'#080b19fa');g.addColorStop(.5,'#0c1124b5');g.addColorStop(1,'#08111e00');ctx.fillStyle=g;ctx.fillRect(0,0,128,128)});tiles.set('shadow',c)
  }
  const a=ctx.globalAlpha;ctx.globalAlpha*=alpha;ctx.drawImage(tiles.get('shadow'),x-w,y-h,w*2,h*2);ctx.globalAlpha=a;
 }
 function edgeFade(x,y,w,h,from,to){
  const g=ctx.createLinearGradient(0,y,0,y+h);g.addColorStop(0,from);g.addColorStop(1,to);
  ctx.fillStyle=g;ctx.fillRect(x,y,w,h);
 }
 // The ground stays locked to simulation coordinates; distant landscape tracks the camera
 // more slowly. Approaching the colony blends into its own valley independently of era.
 function backdrop(bake=false){
  const e=s.sides[0].era;
  if(!sky(e)||!pic.paths)return false;
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const ratio=(camera+view*.5)/E.W,front=Math.max(0,Math.min(1,(ratio-.49)/.22)),hive=sky(5)?front*front*(3-2*front):0;
  const endY=Math.min(height,Math.max(.55*height,offsetY+258*scale));
  const dh=Math.max(endY,height*.68),dw=Math.max(width*1.09,dh*2.75);
  const shift=(dw-width)*(.12+.76*ratio);
  function vista(i,opacity){
   const img=sky(i); if(!img||opacity<=0)return;
   ctx.globalAlpha=opacity;ctx.drawImage(img,-shift,0,dw,dh);
   ctx.fillStyle=mists[i]+'21';ctx.fillRect(0,0,width,dh);
   edgeFade(0,dh*.43,width,dh*.57,mists[i]+'00',mists[i]+'ac');ctx.globalAlpha=1;
  }
  const a=visualFade();if(a<1&&sky(transitionFrom)){vista(transitionFrom,1);vista(e,a)}else vista(e,1);
  if(hive>0)vista(5,hive);
  edgeFade(0,0,width,Math.min(74,height*.28),'#020a1e56','#10273900');
  if(!bake)motes(dh,hive);
  return true;
 }
 function motes(dh,hive){
  if(quality>0){
   const time=artTime();for(let k=0;k<(quality===2?21:8);k++){
    const phase=seeded(k+419)*8,timeK=time*(.15+phase*.025);
    let x=seeded(k+192)*width+Math.sin(timeK+phase)*18-camera*.065;
    x=((x%width)+width)%width;
    let y=dh*(.46+seeded(k+1928)*.49)+Math.sin(timeK*2+phase)*8;
    ctx.globalAlpha=.22+.18*Math.cos(phase+timeK*4);ellipse(x,y,1.6,.95,hive>.5?'#ffa0ff':'#fff9bf');
   }ctx.globalAlpha=1;
  }
 }
 // Cache only settled terrain. A single screen-sized backing store prevents
 // gradients, foliage and full panorama resampling from competing with joint
 // animation. Bypass it during drags, pinch zoom and evolution.
 let still=null,stillKey='',lastView='';
 function environment(){
  const e=s.sides[0].era;
  prepare();
  if(!sky(e)||!pic.paths||!pic.items||visualFade()<1||pointers.size||!canvas.width||!canvas.height)return false;
  const id=[e,camera,view,width,height,dpr,quality,!!sky(5)].join('/');
  if(id!==lastView){lastView=id;return false}
  if(id!==stillKey||!still){
   if(!still||still.width!==canvas.width||still.height!==canvas.height){
    if(still)still.width=still.height=1;
    still=makeSurface(canvas.width,canvas.height);
    if(!still)return false;
   }
   withSurface(still,()=>{
    ctx.save();backdrop(true);
    ctx.translate(-camera*scale,offsetY);ctx.scale(scale,scale);lane();ctx.restore();
   });
   stillKey=id;
  }
  ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(still,0,0);
  ctx.setTransform(dpr,0,0,dpr,0,0);
  motes(Math.max(height*.68,Math.min(height,offsetY+258*scale)),(camera+view*.5)/E.W>.60?1:0);
  return true;
 }
 function strip(e){
  const key='road'+e;if(tiles.has(key))return tiles.get(key);
  const img=pic.paths,w=img.naturalWidth,part=img.naturalHeight/5;
  const c=makeSurface(w,Math.floor(part)-6);if(!c)return null;
  withSurface(c,()=>{
   ctx.drawImage(img,0,Math.round(e*part)+3,w,c.height,0,0,w,c.height);
   ctx.globalCompositeOperation='destination-in';
   const mask=ctx.createLinearGradient(0,0,0,c.height*.16);mask.addColorStop(0,'#0000');mask.addColorStop(1,'#000');ctx.fillStyle=mask;ctx.fillRect(0,0,w,c.height);
   ctx.globalCompositeOperation='source-over';
   edgeFade(0,c.height*.83,w,c.height*.17,'#05102100','#0610208a');
  });
  tiles.set(key,c);for(let i=0;i<5;i++)if(i!==e&&i!==transitionFrom)tiles.delete('road'+i);
  return c;
 }
 function lane(){
  const e=s.sides[0].era;if(!sky(e)||!pic.paths)return false;
  const left=Math.max(-1,camera-5),right=camera+view+6,unit=960;
  function lay(n,opacity){
   const path=strip(n);if(!path)return;ctx.save();ctx.globalAlpha=opacity;
   for(let j=Math.floor(left/unit);j<=Math.ceil(right/unit)-1;j++){
    ctx.save();ctx.translate((j+(j&1))*unit,0);if(j&1)ctx.scale(-1,1);
    // Keep enough road beneath both the workers and the nearest melee lane.
    ctx.drawImage(path,0,0,path.width,path.height*.3,-1,193,unit+2,79);
    ctx.drawImage(path,0,path.height*.3,path.width,path.height*.4,-1,271,unit+2,92);
    ctx.drawImage(path,0,path.height*.7,path.width,path.height*.3,-1,362,unit+2,42);
    ctx.restore();
   }ctx.restore();
  }
  const a=visualFade();if(a<1&&transitionFrom>=0){lay(transitionFrom,1);lay(e,a)}else lay(e,1);
  const shade=ctx.createLinearGradient(1750,0,2790,0);shade.addColorStop(0,'#30173800');shade.addColorStop(1,'#301341a1');
  ctx.fillStyle=shade;ctx.fillRect(left,232,right-left,165);
  edgeFade(left,360,right-left,32,'#06162800','#060e2066');
  if(pic.items)for(let i=Math.max(0,Math.floor(left/92)-1);i<=right/92+1;i++){
   const x=i*92+seeded(93+i)*53,n=x>2250?19:(nFor(e,i)),size=32+seeded(i+59)*43;
   item(n,x,228+seeded(i*42)*10,size);
   if(quality>0&&i%3!==1)item(nFor(e,i+1),x+24,398,34+seeded(i+23)*50);
  }
  return true;
 }
 function nFor(era,i){return era===0||era===4?(i%4===0?18:17):i%3===0?17:18}
 function grove(side,j){
  if(!pic.items)return false;const x=E.worldX(side,E.NODES[j].distance),y=273;
  if(x<camera-70||x>camera+view+70)return true;
  const col=['#52f1c0','#ffb655','#e798ff'][j],selected=s.sides[side].target===j;
  shadow(x,y,42,10);
  if(selected){ctx.lineWidth=1.8;ellipse(x,y,33,7,col+'38',col);halo(x,y-12,34,col,.38)}
  if(j===0&&clan(5))stamp(clan(5),frames[5][8],x-25,y-42,50,42);
  else item(j===0?17:j===1?8:9,x,y-20,47);
  halo(x+5,y-29,10,col,.52+.21*Math.cos(artTime()*2+j));
  if(selected&&!side&&!pendingTurret&&scale>.82)nameplate(E.NODES[j].name,x,y-55,'#efffff','#081723dd',10);
  return true;
 }
 function health(x,y,w,ratio,enemy,level=0,big=false){
  const h=big?7:4,fill=ratio<.2?'#ff6351':enemy?'#ee79bb':'#3aedd3',left=x-w*.5;
  ctx.fillStyle='#061523';ctx.fillRect(left-1.5,y-1.5,w+3,h+3);
  ctx.fillStyle=enemy?'#582d45':'#1b4254';ctx.fillRect(left,y,w,h);
  ctx.fillStyle=fill;ctx.fillRect(left,y,Math.max(0,Math.min(1,ratio))*w,h);
  ctx.fillStyle='#ffffff88';ctx.fillRect(left,y,w*Math.max(0,Math.min(1,ratio)),1);
  if(big||w>45){ctx.fillStyle='#08162e83';const count=big?8:4;for(let i=1;i<count;i++)ctx.fillRect(left+i*w/count,y,1,h);}
  if(level>1){
   ctx.fillStyle='#04142a';ctx.fillRect(left-3,y-4,level*4+2,4);
   ctx.fillStyle=enemy?'#ed9bff':'#ffdc80';for(let n=0;n<level;n++)ctx.fillRect(left-2+4*n,y-3,3,2);
  }
 }
 function activeRing(x,y,r,col='#ffdf86'){
  ctx.save();ctx.lineWidth=2;ellipse(x,y,r,r*.21,col+'41',col);ctx.restore();
 }
 function flares(x,y,spread,n,clr){
  if(quality<1)return;
  for(let k=0;k<n;k++){
   const phase=artTime()*(.37+seeded(k+52)*.4)+seeded(k+1);
   const t=phase%1;const a=ctx.globalAlpha;ctx.globalAlpha*=Math.sin(Math.PI*t)*.87;
   ellipse(x+Math.sin(k*7+t*4)*spread,y-t*spread*1.3,1.5,1.9,clr);ctx.globalAlpha=a;
  }
 }
 function headquarters(side,visualEra){
  const p=s.sides[side],f=side?5:visualEra??p.era,atlas=clan(f);
  if(!atlas)return false;
  const x=E.baseX(side)+(side?-21:21),y=313;
  if(x<camera-130||x>camera+view+130)return true;
  const area=frames[f][21],w=side?212:200,h=w*area[3]/area[2],col=hues[f];
  shadow(x,y-2,w*.66,22,.9);halo(x,y-h*.45,h*.7,col,.20);
  stamp(atlas,area,x-w/2,y-h,w,h);
  const flicker=.7+Math.sin(artTime()*4)*.12;
  if(!side){
   for(const dx of [-1,1]){item(16,x+dx*55,y-14,39);halo(x+dx*55,y-27,17,'#ff9a34',flicker);flares(x+dx*55,y-27,9,2,'#ffda6c');}
  }else{flares(x,y-19,50,7,'#ff83da');halo(x,y-29,45,'#6b52ff',flicker*.45)}
  if(p.transition>0&&visualEra===null){halo(x,y-84,132,col,.6);flares(x,y,93,16,col);}
  health(x,y-h-13,105,p.hp/E.BASE_HP,!!side,0,true);
  if(scale>.57)nameplate(p.transition>0?'RETOOLING '+Math.ceil(p.transition)+'s':side?'THORNVEIL':'SUNLEAF',x,y-h-26,side?'#ffc6e8':'#ffe4a4','#071426e5',11);
  return true;
 }
 function facility(side,slot,b){
  const f=side?5:s.sides[0].era,atlas=clan(f);if(!atlas)return false;
  const x=E.slotX(side,slot,b?.type),front=E.slotRow(slot),y=front?312:230;
  if(x<camera-78||x>camera+view+78)return true;
  if(!b){
   if(side)return true;
   shadow(x,y,50,13,.52);
   ctx.save();ctx.lineWidth=1;ctx.setLineDash([5,5]);ellipse(x,y,37,9,'#311d1850','#ffdc8a91');ctx.restore();
   for(const n of [-1,1])item(18,x+36*n,y-3,12);
   return true;
  }
  const n=buildings.indexOf(b.type);if(n<0)return false;
  const box=frames[f][n+9],l=b.level,large=b.type==='giant';
  const k=Math.min((large?101:92)/box[2],(front?91:85)/box[3])*(.95+.032*(l-1));
  const h=box[3]*k,w=box[2]*k;
  shadow(x,y,w*.62,11,.91);
  if(!side&&slot===selectedSlot&&openPanel==='build')activeRing(x,y,w*.54);
  if(!side&&l>=2)item(15,x-w*.33,y-h-2,20+4*l);
  stamp(atlas,box,x-w*.5,y-h,w,h);
  if(side){
   halo(x,y-h*.56,h*.24,'#dd49df',.22+.11*Math.cos(artTime()*3+slot));
   if(l>1)item(14,x-w*.31,y-h*.35,14+4*l);
  }else{
   if(l>=3)item(16,x-w*.35,y-12,28);
   if(l>=4)item(16,x+w*.35,y-12,28);
   if(l>=5)item(13,x,y-h*.71,28);
   if(b.enabled)halo(x,y-12,13,'#ffba38',.27+.13*Math.sin(artTime()*2+slot));
  }
  if(b.hp<b.maxHp)health(x,y-h-7,w*.65,b.hp/b.maxHp,side,l);
  if(!side){
   const len=36,period=b.type==='gather'?0:E.productionPeriod(s,0,b);
   if(period&&b.enabled){
    ctx.fillStyle='#081426';ctx.fillRect(x-len/2-1,y+1,len+2,5);
    ctx.fillStyle='#54deff';ctx.fillRect(x-len/2,y+2,Math.min(1,b.progress/period)*len,3);
   }
   if(!b.enabled)nameplate('Ⅱ',x,y-12,'#ffc465','#17141bea',11);
   else if(l>1||openPanel==='build'){
    const txt=(l>1?'Lv '+l:'');if(txt)nameplate(txt,x-w*.31,y-5,'#ffe3a9','#091624dc',10);
   }
  }
  return true;
 }
 function turret(side,slot,m){
  if(!m||m.hp<=0||m.x<camera-96||m.x>camera+view+96)return true;
  const f=side?5:s.sides[0].era,atlas=clan(f);if(!atlas)return false;
  const j=guns.indexOf(m.type);if(j<0)return false;
  const a=frames[f][18+j],x=m.x,y=311,d=side?-1:1,l=m.level;
  const h=(side?122:105)+6*(l-1),w=h*a[2]/a[3],stat=side?E.rivalTurretStats(s,m.type):E.playerTurretStats(s,m.type,l);
  const recoil=Math.max(0,Math.min(1,1-((stat.rate-m.shot+Math.max(0,Math.min(.05,artTime()-s.time+.05)))/.16)));
  shadow(x,y,w*.64,13);
  if(!side&&selectedMount===slot&&openPanel==='defense')activeRing(x,y,w*.53);
  ctx.save();ctx.translate(x,y);ctx.scale(d,1);
  if(!side&&l>=2)item(15,-w*.32,-h*.86,42);
  ctx.transform(1,0,.045*recoil,1-.024*recoil,0,0);
  stamp(atlas,a,-w/2,-h,w,h);
  if(l>=2)item(11,0,-h*.43,19+l*3);
  if(l>=3){item(16,-w*.31,-11,25);item(16,w*.31,-11,25)}
  if(side)halo(w*.32,-h*.74,26,'#ed48ed',.27+.13*Math.sin(artTime()*3+x));
  if(recoil>0)halo(w*.43,-h*.80,36,side?'#ff5cff':'#ffab42',recoil);
  ctx.restore();
  health(x,y-h-12,56,m.hp/m.maxHp,side,l);
  return true;
 }
 // Draw the running part of the pose in two hinged sections. Each foot shears
 // about its hip, leaving the painted shoulder and weapon silhouette intact.
 function stride(img,b,w,h,phase,weight,split){
  const seam=Math.floor(b[3]*.69),cut=Math.floor(b[2]*split);
  const hip=-h+h*seam/b[3],sx=w*cut/b[2];
  ctx.drawImage(img,b[0],b[1],b[2],seam,-w/2,-h,w,h+hip+.4);
  for(let j=0;j<2;j++){
   const dx=j?sx:0,px=j?cut:0,sign=j?1:-1;
   ctx.save();ctx.translate(0,hip);
   ctx.transform(1,0,(Math.sin(phase)*sign-.43*sign)*weight,1-Math.max(0,Math.cos(phase)*sign)*weight*.55,0,0);
   ctx.drawImage(img,b[0]+px,b[1]+seam,j?b[2]-cut:cut,b[3]-seam,-w/2+dx,0,j?w-sx:sx,-hip);ctx.restore();
  }
 }
 function wings(img,b,w,h,p){
  const seam=Math.floor(b[3]*.48),base=h*seam/b[3],amount=1+Math.sin(p*1.67)*.18;
  ctx.drawImage(img,b[0],b[1],b[2],seam,-w*.5,-h+base-base*amount,w,base*amount+.35);
  ctx.drawImage(img,b[0],b[1]+seam,b[2],b[3]-seam,-w*.5,-h+base,w,h-base);
 }
 const shoulder=[
  [[.50,.44],[.44,.35],[.44,.42],[.44,.41],[.43,.42],[.40,.43],[.47,.52],[.44,.72],[.35,.33]],
  [[.5,.42],[.42,.39],[.36,.39],[.36,.38],[.48,.39],[.38,.35],[.46,.63],[.38,.71],[.34,.60]],
  [[.44,.45],[.40,.38],[.47,.45],[.33,.39],[.45,.35],[.38,.44],[.32,.44],[.46,.46],[.35,.39]],
  [[.34,.34],[.36,.41],[.45,.33],[.4,.56],[.40,.38],[.35,.43],[.5,.57],[.41,.70],[.31,.46]],
  [[.46,.38],[.38,.33],[.38,.34],[.44,.57],[.40,.33],[.36,.34],[.47,.42],[.49,.62],[.31,.35]],
  [[.5,.45],[.35,.36],[.41,.56],[.37,.37],[.5,.46],[.4,.36],[.57,.61],[.51,.49],[.5,.5]]
 ];
 function regalia(f,j,w,h,lv,tr){
  if(!pic.items||lv<2)return;
  const [a,b]=shoulder[f][j],x=(a-.5)*w,y=(b-1)*h,size=Math.min(w,h);
  if(f===5){item(14,x,y,size*(.23+.053*lv));if(lv>=3)item(9,x-size*.15,y-size*.08,size*.25);return}
  const vehicle=(j===3&&f>=3)||j>=6;
  item(10,x,y,size*(.21+.023*lv));
  if(lv>=3)item(11,x-.065*size,y+.095*size,size*(.18+lv*.018));
  if(lv===4)item(12,x-.12*size,y-.21*size,size*.3);
  if(lv>=5)item(13,x-.015*size,y-.18*size,size*.33);
  if(tr){
   if(tr.power>=3)halo(w*.31,-h*.45,size*.23,'#ff963d',.55);
   if(tr.health>=3)halo(x,y,size*.17,'#4cdcff',.43);
   if(tr.respawn>=4&&!vehicle)halo(-w*.29,-h*.4,size*.16,'#da7fff',.6);
  }
 }

// Motion recipes and rig atlas bounds. Angles are in radians. Frames are
// percentages of the neutral pose, independent of world scale and camera zoom.
const skeleton=(()=>{
 const data=/* JOINTS */[[{"arms":[{"kind":"carry","p":[52,48,48,59],"top":{"x":39.5,"y":43.5,"w":26,"h":20,"u":3,"v":572},"mid":{"x":39.5,"y":45.5,"w":35,"h":26,"u":633,"v":439}}],"legs":[{"kind":"leg","p":[47,71,37,83,23,93],"top":{"x":29.5,"y":65.5,"w":24,"h":22.5,"u":556,"v":516},"mid":{"x":17.5,"y":78,"w":27,"h":19,"u":111,"v":572},"end":{"x":17.5,"y":89,"w":15.5,"h":9.5,"u":976,"v":572}},{"kind":"leg","p":[62,70,74,79,76,94],"top":{"x":56,"y":65,"w":24.5,"h":19,"u":171,"v":572},"mid":{"x":66.5,"y":74,"w":15.5,"h":24,"u":111,"v":516},"end":{"x":70.5,"y":90,"w":17,"h":10,"u":805,"v":572}}],"torso":{"x":0,"y":0,"w":100,"h":82,"u":169,"v":3},"cx":55,"cy":59},{"arms":[{"kind":"club","p":[27,32,17,55],"top":{"x":2.5,"y":18.5,"w":39,"h":42.5,"u":658,"v":319},"mid":{"x":2.5,"y":41.5,"w":97.5,"h":49,"u":367,"v":319}}],"legs":[{"kind":"leg","p":[33,62,22,78,16,92],"top":{"x":13,"y":54,"w":29,"h":29,"u":381,"v":439},"mid":{"x":8,"y":73,"w":25.5,"h":23,"u":458,"v":516},"end":{"x":8,"y":88,"w":18.5,"h":12,"u":459,"v":572}},{"kind":"leg","p":[51,63,57,76,55,92],"top":{"x":41.5,"y":55,"w":25.5,"h":26,"u":709,"v":439},"mid":{"x":45.5,"y":71,"w":21.5,"h":25,"u":3,"v":516},"end":{"x":45,"y":88,"w":22,"h":10,"u":845,"v":572}}],"torso":{"x":20,"y":0,"w":58,"h":73.5,"u":888,"v":3},"cx":43,"cy":44},{"arms":[{"kind":"pull","p":[27,48,15,54],"top":{"x":10,"y":40.5,"w":23.5,"h":18.5,"u":226,"v":572},"mid":{"x":7.5,"y":47.5,"w":15,"h":11.5,"u":680,"v":572}},{"kind":"sling","p":[47,45,64,46],"top":{"x":41.5,"y":38,"w":26,"h":14.5,"u":401,"v":572},"mid":{"x":59.5,"y":0.5,"w":40.5,"h":57,"u":3,"v":319}}],"legs":[{"kind":"leg","p":[36,69,25,79,15,94],"top":{"x":17,"y":63.5,"w":25,"h":20.5,"u":832,"v":516},"mid":{"x":9,"y":74,"w":23.5,"h":24,"u":148,"v":516},"end":{"x":8.5,"y":90,"w":16.5,"h":8,"u":60,"v":618}},{"kind":"leg","p":[50,69,66,77,78,94],"top":{"x":43,"y":63.5,"w":31,"h":18.5,"u":279,"v":572},"mid":{"x":58.5,"y":72,"w":25.5,"h":26,"u":766,"v":439},"end":{"x":72,"y":90,"w":18,"h":10,"u":895,"v":572}}],"torso":{"x":0,"y":8.5,"w":71,"h":67,"u":385,"v":177},"cx":39,"cy":54},{"arms":[{"kind":"log","p":[73,35],"top":{"x":58,"y":5,"w":42,"h":46.5,"u":568,"v":319}},{"kind":"fist","p":[31,39,18,54],"top":{"x":7.5,"y":22.5,"w":38,"h":40,"u":873,"v":319},"mid":{"x":0,"y":26.5,"w":45.5,"h":55,"u":90,"v":319}}],"legs":[{"kind":"leg","p":[35,67,17,80,10,92],"top":{"x":4,"y":58,"w":41,"h":27,"u":490,"v":439},"mid":{"x":0.5,"y":75,"w":29.5,"h":21,"u":767,"v":516},"end":{"x":0.5,"y":88,"w":25,"h":12,"u":502,"v":572}},{"kind":"leg","p":[55,67,67,79,68,92],"top":{"x":45,"y":58,"w":33,"h":26,"u":823,"v":439},"mid":{"x":54,"y":74,"w":25,"h":22,"u":610,"v":516},"end":{"x":58,"y":88,"w":31,"h":12,"u":558,"v":572}}],"torso":{"x":0,"y":0,"w":80,"h":84,"u":3,"v":3},"cx":50,"cy":47},{"arms":[{"kind":"slash","p":[57,41,64,53],"top":{"x":53.5,"y":37.5,"w":18,"h":20.5,"u":938,"v":516},"mid":{"x":55.5,"y":39,"w":44.5,"h":33,"u":163,"v":439}},{"kind":"reverse","p":[46,32,32,35],"top":{"x":28.5,"y":23.5,"w":22,"h":20.5,"u":888,"v":516},"mid":{"x":10,"y":23.5,"w":28.5,"h":60,"u":944,"v":177}}],"legs":[{"kind":"leg","p":[48,58,34,73,25,92],"top":{"x":29,"y":52.5,"w":23.5,"h":25.5,"u":961,"v":439},"mid":{"x":20.5,"y":68,"w":19.5,"h":28,"u":445,"v":439},"end":{"x":20.5,"y":88,"w":10,"h":9.5,"u":3,"v":618}},{"kind":"leg","p":[56,58,66,69,46,84],"top":{"x":51.5,"y":52.5,"w":19,"h":21.5,"u":723,"v":516},"mid":{"x":42,"y":64,"w":28.5,"h":24,"u":201,"v":516},"end":{"x":41.5,"y":80,"w":12.5,"h":9.5,"u":29,"v":618}}],"torso":{"x":0,"y":0,"w":85,"h":67.5,"u":209,"v":177},"cx":53,"cy":43},{"arms":[{"kind":"pike","p":[22,31,12,50],"top":{"x":1,"y":22.5,"w":31.5,"h":33.5,"u":94,"v":439},"mid":{"x":0,"y":25,"w":100,"h":64,"u":533,"v":177}}],"legs":[{"kind":"leg","p":[34,66,24,77,10,94],"top":{"x":15,"y":60,"w":25.5,"h":22,"u":666,"v":516},"mid":{"x":3,"y":72,"w":30,"h":26,"u":895,"v":439},"end":{"x":2.5,"y":90,"w":16.5,"h":10,"u":937,"v":572}},{"kind":"leg","p":[50,65,56,78,53,92],"top":{"x":43.5,"y":59,"w":20.5,"h":24,"u":264,"v":516},"mid":{"x":46,"y":73,"w":17.5,"h":23,"u":515,"v":516},"end":{"x":45.5,"y":88,"w":21.5,"h":10.5,"u":756,"v":572}}],"torso":{"x":2.5,"y":0,"w":57.5,"h":76.5,"u":561,"v":3},"cx":39,"cy":43},{"arms":[{"kind":"sail","p":[49,50],"top":{"x":0,"y":0,"w":100,"h":75.5,"u":682,"v":3}},{"kind":"dangle","p":[45,78,35,84],"top":{"x":29.5,"y":73.5,"w":24,"h":18,"u":347,"v":572},"mid":{"x":22,"y":75.5,"w":26.5,"h":24.5,"u":52,"v":516}}],"legs":[],"torso":{"x":11.5,"y":43,"w":62.5,"h":42.5,"u":742,"v":319},"cx":50,"cy":66},{"arms":[{"kind":"basket","p":[63,65],"top":{"x":41.5,"y":66.5,"w":58.5,"h":30.5,"u":258,"v":439}},{"kind":"balloon","p":[61,55],"top":{"x":0,"y":0,"w":99.5,"h":63.5,"u":739,"v":177}}],"legs":[],"torso":{"x":6.5,"y":48,"w":87,"h":52,"u":187,"v":319},"cx":65,"cy":77},{"arms":[{"kind":"maul","p":[24,37,17,58],"top":{"x":0,"y":27.5,"w":42.5,"h":35.5,"u":3,"v":439},"mid":{"x":0,"y":30.5,"w":100,"h":68,"u":3,"v":177}}],"legs":[{"kind":"leg","p":[32,67,14,77,9,92],"top":{"x":0.5,"y":58,"w":40.5,"h":24,"u":311,"v":516},"mid":{"x":0,"y":72,"w":27,"h":24,"u":398,"v":516},"end":{"x":0,"y":88,"w":24,"h":12,"u":626,"v":572}},{"kind":"leg","p":[54,68,58,81,57,92],"top":{"x":42.5,"y":59,"w":24.5,"h":27,"u":578,"v":439},"mid":{"x":45,"y":76,"w":22,"h":20,"u":61,"v":572},"end":{"x":47.5,"y":88,"w":17,"h":11,"u":716,"v":572}}],"torso":{"x":0,"y":0,"w":90,"h":80,"u":375,"v":3},"cx":47,"cy":49}],[{"arms":[{"kind":"carry","p":[61,34,46,42],"top":{"x":40.5,"y":27.5,"w":40,"h":25,"u":656,"v":447},"mid":{"x":36.5,"y":31,"w":44.5,"h":21.5,"u":744,"v":519}}],"legs":[{"kind":"leg","p":[47,64,34,76,14,77],"top":{"x":27,"y":58.5,"w":25.5,"h":22.5,"u":520,"v":519},"mid":{"x":9.5,"y":71,"w":31,"h":10,"u":744,"v":573},"end":{"x":9.5,"y":73,"w":15,"h":10,"u":812,"v":573}},{"kind":"leg","p":[61,63,73,74,81,94],"top":{"x":55,"y":57.5,"w":25,"h":21.5,"u":839,"v":519},"mid":{"x":66.5,"y":69,"w":20,"h":29,"u":164,"v":447},"end":{"x":76,"y":90,"w":15.5,"h":9.5,"u":908,"v":573}}],"torso":{"x":0,"y":0,"w":91.5,"h":70.5,"u":3,"v":194},"cx":55,"cy":43},{"arms":[{"kind":"shield","p":[63,39],"top":{"x":56.5,"y":4,"w":43.5,"h":92.5,"u":3,"v":3}},{"kind":"axe","p":[37,31,24,40],"top":{"x":17.5,"y":21,"w":28,"h":27,"u":281,"v":447},"mid":{"x":0,"y":18.5,"w":32,"h":52,"u":938,"v":194}}],"legs":[{"kind":"leg","p":[41,64,27,77,14,94],"top":{"x":19,"y":58.5,"w":27.5,"h":23.5,"u":151,"v":519},"mid":{"x":8,"y":72,"w":27,"h":26,"u":468,"v":447},"end":{"x":7.5,"y":90,"w":15,"h":10,"u":848,"v":573}},{"kind":"leg","p":[57,64,68,78,59,93],"top":{"x":51,"y":58.5,"w":22.5,"h":24.5,"u":792,"v":447},"mid":{"x":54.5,"y":73,"w":19,"h":24,"u":3,"v":519},"end":{"x":54.5,"y":89,"w":17,"h":9,"u":66,"v":621}}],"torso":{"x":19,"y":0,"w":51,"h":77.5,"u":544,"v":3},"cx":45,"cy":44},{"arms":[{"kind":"draw","p":[34,39,11,39],"top":{"x":7.5,"y":32.5,"w":38,"h":12,"u":403,"v":573},"mid":{"x":6,"y":34.5,"w":9,"h":10,"u":884,"v":573}},{"kind":"bow","p":[53,40,68,41],"top":{"x":47.5,"y":33.5,"w":24,"h":12,"u":349,"v":573},"mid":{"x":60,"y":0,"w":40,"h":76,"u":811,"v":3}}],"legs":[{"kind":"leg","p":[34,67,20,79,10,94],"top":{"x":14,"y":61.5,"w":26,"h":22.5,"u":577,"v":519},"mid":{"x":5,"y":74,"w":21,"h":24,"u":47,"v":519},"end":{"x":5,"y":90,"w":11,"h":9.5,"u":945,"v":573}},{"kind":"leg","p":[54,65,65,78,76,94],"top":{"x":49.5,"y":59.5,"w":21.5,"h":23.5,"u":212,"v":519},"mid":{"x":59,"y":73,"w":22,"h":25,"u":742,"v":447},"end":{"x":71,"y":90,"w":14.5,"h":9,"u":106,"v":621}}],"torso":{"x":0,"y":1,"w":66.5,"h":78.5,"u":405,"v":3},"cx":45,"cy":44},{"arms":[{"kind":"maul","p":[26,30,17,46],"top":{"x":4.5,"y":14.5,"w":35,"h":37.5,"u":677,"v":341},"mid":{"x":3.5,"y":6.5,"w":96.5,"h":67,"u":533,"v":194}}],"legs":[{"kind":"leg","p":[33,65,18,77,10,92],"top":{"x":8,"y":58.5,"w":31.5,"h":23.5,"u":261,"v":519},"mid":{"x":2.5,"y":72,"w":25,"h":24,"u":95,"v":519},"end":{"x":2,"y":88,"w":21,"h":12,"u":485,"v":573}},{"kind":"leg","p":[54,66,63,79,69,93],"top":{"x":46.5,"y":59.5,"w":26.5,"h":24.5,"u":843,"v":447},"mid":{"x":53.5,"y":74,"w":23,"h":23,"u":330,"v":519},"end":{"x":61,"y":89,"w":23.5,"h":11,"u":615,"v":573}}],"torso":{"x":4,"y":0,"w":63,"h":82.5,"u":273,"v":3},"cx":40,"cy":48},{"arms":[{"kind":"slash","p":[58,40,73,50],"top":{"x":53.5,"y":37,"w":25.5,"h":17,"u":243,"v":573},"mid":{"x":68,"y":41.5,"w":32,"h":49,"u":248,"v":341}},{"kind":"reverse","p":[46,35,33,33],"top":{"x":29,"y":26.5,"w":21.5,"h":14,"u":300,"v":573},"mid":{"x":0,"y":26.5,"w":40,"h":44,"u":524,"v":341}}],"legs":[{"kind":"leg","p":[44,63,25,77,9,94],"top":{"x":19.5,"y":57.5,"w":28,"h":24.5,"u":902,"v":447},"mid":{"x":5,"y":72,"w":25,"h":26,"u":528,"v":447},"end":{"x":4.5,"y":90,"w":10,"h":9,"u":141,"v":621}},{"kind":"leg","p":[55,60,65,68,40,80],"top":{"x":49.5,"y":54.5,"w":21,"h":18.5,"u":195,"v":573},"mid":{"x":36,"y":63,"w":34,"h":21,"u":3,"v":573},"end":{"x":36,"y":76,"w":11.5,"h":8.5,"u":167,"v":621}}],"torso":{"x":10,"y":0,"w":64.5,"h":70,"u":192,"v":194},"cx":48,"cy":47},{"arms":[{"kind":"pike","p":[26,34,13,47],"top":{"x":4,"y":21.5,"w":42.5,"h":34.5,"u":822,"v":341},"mid":{"x":0,"y":23.5,"w":100,"h":46,"u":318,"v":341}}],"legs":[{"kind":"leg","p":[32,68,17,79,8,93],"top":{"x":8.5,"y":62.5,"w":30,"h":21.5,"u":895,"v":519},"mid":{"x":1.5,"y":74,"w":23.5,"h":23,"u":382,"v":519},"end":{"x":1,"y":89,"w":14.5,"h":11,"u":668,"v":573}},{"kind":"leg","p":[51,68,57,78,56,92],"top":{"x":45.5,"y":62.5,"w":20,"h":20.5,"u":149,"v":573},"mid":{"x":49,"y":73,"w":16,"h":23,"u":435,"v":519},"end":{"x":51.5,"y":88,"w":17.5,"h":11,"u":703,"v":573}}],"torso":{"x":2,"y":0,"w":85.5,"h":84.5,"u":96,"v":3},"cx":40,"cy":44},{"arms":[{"kind":"wing","p":[67,33],"top":{"x":1,"y":0,"w":75.5,"h":50,"u":3,"v":341}},{"kind":"dangle","p":[51,70,31,79],"top":{"x":25.5,"y":64,"w":33,"h":25.5,"u":584,"v":447},"mid":{"x":9,"y":64,"w":31.5,"h":36,"u":753,"v":341}}],"legs":[],"torso":{"x":0,"y":20.5,"w":100,"h":69,"u":327,"v":194},"cx":58,"cy":65},{"arms":[{"kind":"basket","p":[59,75],"top":{"x":10,"y":67,"w":77.5,"h":33,"u":3,"v":447}},{"kind":"balloon","p":[56,49],"top":{"x":0,"y":0,"w":100,"h":66.5,"u":732,"v":194}}],"legs":[],"torso":{"x":40.5,"y":42,"w":41,"h":49.5,"u":160,"v":341},"cx":61,"cy":81},{"arms":[{"kind":"tusk","p":[70,43,69,64],"top":{"x":57.5,"y":29.5,"w":30.5,"h":38,"u":610,"v":341},"mid":{"x":59,"y":51,"w":41,"h":33.5,"u":913,"v":341}}],"legs":[{"kind":"leg","p":[23,65,17,80,13,93],"top":{"x":0,"y":56.5,"w":32.5,"h":28.5,"u":210,"v":447},"mid":{"x":2,"y":75,"w":30.5,"h":22,"u":635,"v":519},"end":{"x":2,"y":89,"w":18,"h":9.5,"u":973,"v":573}},{"kind":"leg","p":[59,64,72,79,78,91],"top":{"x":52,"y":57,"w":36,"h":27,"u":343,"v":447},"mid":{"x":57,"y":74,"w":33,"h":21,"u":77,"v":573},"end":{"x":61.5,"y":87,"w":28.5,"h":9.5,"u":3,"v":621}},{"kind":"leg","p":[34,67,34,79,33,92],"top":{"x":24.5,"y":59.5,"w":18,"h":24.5,"u":964,"v":447},"mid":{"x":26,"y":74,"w":18,"h":22,"u":702,"v":519},"end":{"x":26,"y":88,"w":18.5,"h":12,"u":533,"v":573}},{"kind":"leg","p":[49,64,49,78,50,92],"top":{"x":38.5,"y":56.5,"w":20.5,"h":26.5,"u":421,"v":447},"mid":{"x":38.5,"y":73,"w":20.5,"h":23,"u":473,"v":519},"end":{"x":42,"y":88,"w":16.5,"h":12,"u":576,"v":573}}],"torso":{"x":5,"y":0,"w":76.5,"h":77.5,"u":652,"v":3},"cx":45,"cy":54}],[{"arms":[{"kind":"carry","p":[42,45,29,56],"top":{"x":22.5,"y":37.5,"w":33,"h":28,"u":424,"v":452},"mid":{"x":13.5,"y":46,"w":48,"h":36.5,"u":704,"v":351}},{"kind":"off","p":[81,52,84,65],"top":{"x":71.5,"y":46.5,"w":23.5,"h":22.5,"u":65,"v":582},"mid":{"x":71.5,"y":56.5,"w":28.5,"h":27.5,"u":496,"v":452}}],"legs":[{"kind":"leg","p":[43,67,24,81,11,93],"top":{"x":14,"y":60.5,"w":35.5,"h":25.5,"u":129,"v":523},"mid":{"x":3.5,"y":76,"w":30,"h":21,"u":404,"v":582},"end":{"x":3,"y":89,"w":22,"h":9.5,"u":297,"v":634}},{"kind":"leg","p":[64,67,75,79,66,92],"top":{"x":57.5,"y":60.5,"w":24,"h":23.5,"u":670,"v":523},"mid":{"x":58.5,"y":74,"w":23,"h":22,"u":239,"v":582},"end":{"x":58,"y":88,"w":23.5,"h":12,"u":737,"v":582}}],"torso":{"x":0.5,"y":0,"w":95.5,"h":74,"u":3,"v":197},"cx":57,"cy":56},{"arms":[{"kind":"shield","p":[70,39],"top":{"x":56.5,"y":1.5,"w":43.5,"h":94,"u":3,"v":3}},{"kind":"slash","p":[25,33,18,49],"top":{"x":6.5,"y":26.5,"w":26,"h":27.5,"u":559,"v":452},"mid":{"x":0,"y":38.5,"w":61,"h":48,"u":887,"v":197}}],"legs":[{"kind":"leg","p":[39,64,26,77,19,92],"top":{"x":15,"y":56.5,"w":32.5,"h":25.5,"u":206,"v":523},"mid":{"x":10.5,"y":72,"w":26,"h":24,"u":564,"v":523},"end":{"x":10.5,"y":88,"w":24,"h":12,"u":790,"v":582}},{"kind":"leg","p":[54,65,66,78,68,92],"top":{"x":46.5,"y":57.5,"w":27,"h":25.5,"u":277,"v":523},"mid":{"x":55.5,"y":73,"w":21,"h":23,"u":882,"v":523},"end":{"x":59,"y":88,"w":21,"h":10,"u":3,"v":634}}],"torso":{"x":11.5,"y":0,"w":65.5,"h":73,"u":200,"v":197},"cx":50,"cy":46},{"arms":[{"kind":"off","p":[61,49,66,66],"top":{"x":57,"y":45,"w":17,"h":25,"u":408,"v":523},"mid":{"x":61,"y":59,"w":19.5,"h":23.5,"u":724,"v":523}},{"kind":"whip","p":[41,39,39,25],"top":{"x":24.5,"y":21,"w":27,"h":26.5,"u":860,"v":452},"mid":{"x":22.5,"y":0,"w":77.5,"h":37.5,"u":543,"v":351}}],"legs":[{"kind":"leg","p":[40,64,23,77,6,94],"top":{"x":16,"y":58.5,"w":28.5,"h":23.5,"u":769,"v":523},"mid":{"x":1,"y":72,"w":28.5,"h":26,"u":66,"v":523},"end":{"x":0.5,"y":90,"w":13.5,"h":10,"u":51,"v":634}},{"kind":"leg","p":[49,64,58,76,49,92],"top":{"x":42.5,"y":58.5,"w":21.5,"h":22.5,"u":118,"v":582},"mid":{"x":43.5,"y":71,"w":20.5,"h":25,"u":448,"v":523},"end":{"x":43.5,"y":88,"w":15.5,"h":10,"u":84,"v":634}}],"torso":{"x":7.5,"y":15,"w":68.5,"h":55.5,"u":478,"v":197},"cx":49,"cy":50},{"arms":[{"kind":"off","p":[72,46,76,61],"top":{"x":63,"y":38.5,"w":26,"h":26.5,"u":920,"v":452},"mid":{"x":62.5,"y":48.5,"w":37.5,"h":39.5,"u":380,"v":351}},{"kind":"fist","p":[24,37,12,48],"top":{"x":4,"y":24.5,"w":37.5,"h":32.5,"u":870,"v":351},"mid":{"x":0,"y":30.5,"w":41.5,"h":42,"u":136,"v":351}}],"legs":[{"kind":"leg","p":[31,68,19,80,12,89],"top":{"x":7,"y":59.5,"w":32.5,"h":25.5,"u":337,"v":523},"mid":{"x":3.5,"y":75,"w":28,"h":18,"u":568,"v":582},"end":{"x":3.5,"y":85,"w":23.5,"h":14.5,"u":684,"v":582}},{"kind":"leg","p":[44,69,38,80,35,94],"top":{"x":26,"y":60.5,"w":31.5,"h":24.5,"u":495,"v":523},"mid":{"x":25,"y":75,"w":25.5,"h":23,"u":930,"v":523},"end":{"x":24.5,"y":90,"w":28.5,"h":10,"u":121,"v":634}}],"torso":{"x":14,"y":0,"w":76,"h":86,"u":255,"v":3},"cx":48,"cy":50},{"arms":[{"kind":"slash","p":[60,40,69,48],"top":{"x":56,"y":36,"w":18,"h":19,"u":526,"v":582},"mid":{"x":60.5,"y":42.5,"w":39.5,"h":41.5,"u":225,"v":351}},{"kind":"reverse","p":[40,27,21,36],"top":{"x":15.5,"y":19,"w":28.5,"h":27,"u":741,"v":452},"mid":{"x":0,"y":25,"w":26.5,"h":52.5,"u":712,"v":197}}],"legs":[{"kind":"leg","p":[42,60,28,79,11,93],"top":{"x":21.5,"y":54.5,"w":26,"h":29.5,"u":366,"v":452},"mid":{"x":6.5,"y":74,"w":28,"h":23,"u":3,"v":582},"end":{"x":6,"y":89,"w":14,"h":10,"u":184,"v":634}},{"kind":"leg","p":[52,59,65,68,47,93],"top":{"x":47,"y":53.5,"w":25,"h":19.5,"u":470,"v":582},"mid":{"x":42.5,"y":63,"w":29,"h":34,"u":806,"v":351},"end":{"x":42.5,"y":89,"w":15,"h":10,"u":218,"v":634}}],"torso":{"x":26,"y":0,"w":59,"h":85.5,"u":413,"v":3},"cx":48,"cy":42},{"arms":[{"kind":"pike","p":[23,37,12,48],"top":{"x":5.5,"y":28.5,"w":25,"h":27,"u":804,"v":452},"mid":{"x":0,"y":39.5,"w":100,"h":32.5,"u":3,"v":452}}],"legs":[{"kind":"leg","p":[38,70,24,81,14,94],"top":{"x":14,"y":63.5,"w":33,"h":22.5,"u":167,"v":582},"mid":{"x":6.5,"y":76,"w":27,"h":22,"u":291,"v":582},"end":{"x":6,"y":90,"w":18.5,"h":10,"u":254,"v":634}},{"kind":"leg","p":[57,64,66,76,59,91],"top":{"x":50.5,"y":57.5,"w":22,"h":23.5,"u":832,"v":523},"mid":{"x":51.5,"y":71,"w":21,"h":24,"u":622,"v":523},"end":{"x":51,"y":87,"w":22,"h":11.5,"u":844,"v":582}}],"torso":{"x":8,"y":0,"w":66.5,"h":77.5,"u":537,"v":3},"cx":46,"cy":48},{"arms":[{"kind":"tail","p":[45,74],"top":{"x":0.5,"y":63,"w":48,"h":31.5,"u":209,"v":452}},{"kind":"wing","p":[63,55],"top":{"x":0,"y":0,"w":67.5,"h":66.5,"u":337,"v":197}}],"legs":[],"torso":{"x":23,"y":23,"w":77,"h":77,"u":676,"v":3},"cx":62,"cy":59},{"arms":[{"kind":"claw","p":[46,49,35,57],"top":{"x":29.5,"y":38.5,"w":29,"h":27.5,"u":617,"v":452},"mid":{"x":3.5,"y":41,"w":55,"h":48.5,"u":771,"v":197}},{"kind":"wing","p":[54,40],"top":{"x":0,"y":0,"w":63.5,"h":47.5,"u":3,"v":351}}],"legs":[],"torso":{"x":23.5,"y":13,"w":76.5,"h":87,"u":96,"v":3},"cx":58,"cy":66},{"arms":[{"kind":"off","p":[75,43,83,61],"top":{"x":67.5,"y":35.5,"w":24.5,"h":31,"u":311,"v":452},"mid":{"x":68,"y":51.5,"w":32,"h":41.5,"u":310,"v":351}},{"kind":"fist","p":[24,36,13,54],"top":{"x":1,"y":21.5,"w":38,"h":39.5,"u":461,"v":351},"mid":{"x":0,"y":35.5,"w":42.5,"h":53,"u":621,"v":197}}],"legs":[{"kind":"leg","p":[27,68,17,82,15,89],"top":{"x":8.5,"y":59.5,"w":27,"h":27.5,"u":681,"v":452},"mid":{"x":5,"y":77,"w":24,"h":16,"u":630,"v":582},"end":{"x":4.5,"y":85,"w":22,"h":10.5,"u":962,"v":582}},{"kind":"leg","p":[50,67,46,80,47,93],"top":{"x":35,"y":58.5,"w":28.5,"h":26.5,"u":3,"v":523},"mid":{"x":35,"y":75,"w":23.5,"h":22,"u":351,"v":582},"end":{"x":36.5,"y":89,"w":31,"h":11,"u":894,"v":582}}],"torso":{"x":15,"y":0,"w":76,"h":77,"u":836,"v":3},"cx":51,"cy":48}],[{"arms":[{"kind":"crate","p":[40,33,49,49],"top":{"x":25,"y":14.5,"w":37,"h":40,"u":104,"v":464},"mid":{"x":34.5,"y":14,"w":65.5,"h":52,"u":209,"v":351}}],"legs":[{"kind":"leg","p":[42,57,23,73,6,88],"top":{"x":14.5,"y":51.5,"w":33,"h":26.5,"u":886,"v":464},"mid":{"x":0.5,"y":68,"w":30.5,"h":24,"u":376,"v":558},"end":{"x":0.5,"y":84,"w":17.5,"h":11,"u":769,"v":617}},{"kind":"leg","p":[54,56,55,74,59,92],"top":{"x":46,"y":50.5,"w":17.5,"h":28.5,"u":546,"v":464},"mid":{"x":47,"y":69,"w":18.5,"h":27,"u":717,"v":464},"end":{"x":52,"y":88,"w":19.5,"h":11,"u":810,"v":617}}],"torso":{"x":3,"y":0,"w":61.5,"h":71.5,"u":198,"v":199},"cx":46,"cy":43},{"arms":[{"kind":"guard","p":[61,37,64,47],"top":{"x":56,"y":32,"w":13.5,"h":19,"u":355,"v":617},"mid":{"x":58,"y":41,"w":20,"h":19.5,"u":244,"v":617}},{"kind":"slash","p":[38,34,31,45],"top":{"x":24,"y":29,"w":26,"h":21.5,"u":767,"v":558},"mid":{"x":22.5,"y":13.5,"w":77.5,"h":48,"u":626,"v":351}}],"legs":[{"kind":"leg","p":[39,62,23,75,8,93],"top":{"x":14.5,"y":56.5,"w":31,"h":23.5,"u":497,"v":558},"mid":{"x":2.5,"y":70,"w":28.5,"h":27,"u":760,"v":464},"end":{"x":2.5,"y":89,"w":14.5,"h":10,"u":935,"v":617}},{"kind":"leg","p":[56,61,72,70,75,94],"top":{"x":48,"y":54.5,"w":32.5,"h":20.5,"u":42,"v":617},"mid":{"x":64,"y":65,"w":17.5,"h":33,"u":240,"v":464},"end":{"x":70,"y":90,"w":18,"h":10,"u":970,"v":617}}],"torso":{"x":0,"y":0,"w":74.5,"h":80,"u":523,"v":3},"cx":49,"cy":43},{"arms":[{"kind":"off","p":[28,32,20,41],"top":{"x":12.5,"y":24.5,"w":19,"h":22.5,"u":672,"v":558},"mid":{"x":10.5,"y":30,"w":16.5,"h":21,"u":3,"v":617}},{"kind":"gun","p":[49,28,62,25],"top":{"x":40.5,"y":17.5,"w":25.5,"h":18,"u":530,"v":617},"mid":{"x":56,"y":8,"w":44,"h":25,"u":182,"v":558}}],"legs":[{"kind":"leg","p":[30,66,21,77,8,94],"top":{"x":15,"y":60.5,"w":20,"h":21.5,"u":825,"v":558},"mid":{"x":3.5,"y":72,"w":23,"h":26,"u":74,"v":558},"end":{"x":3.5,"y":90,"w":10.5,"h":9,"u":102,"v":665}},{"kind":"leg","p":[56,71,65,78,79,93],"top":{"x":51,"y":65.5,"w":20,"h":17.5,"u":587,"v":617},"mid":{"x":59.5,"y":73,"w":24,"h":24,"u":443,"v":558},"end":{"x":74,"y":89,"w":13,"h":9.5,"u":70,"v":665}}],"torso":{"x":0,"y":0,"w":89,"h":85.5,"u":194,"v":3},"cx":37,"cy":44},{"arms":[{"kind":"cannon","p":[38,34],"top":{"x":6.5,"y":1,"w":93.5,"h":45.5,"u":787,"v":351}},{"kind":"wheel","p":[60,83],"top":{"x":45,"y":66.5,"w":30,"h":33,"u":281,"v":464}},{"kind":"wheel","p":[19,83],"top":{"x":2.5,"y":66,"w":33,"h":32,"u":347,"v":464}}],"legs":[],"torso":{"x":0,"y":27,"w":94.5,"h":73,"u":3,"v":199},"cx":43,"cy":54},{"arms":[{"kind":"slash","p":[66,33,74,45],"top":{"x":58.5,"y":29,"w":21,"h":21.5,"u":943,"v":558},"mid":{"x":64.5,"y":12,"w":35.5,"h":48.5,"u":346,"v":351}},{"kind":"reverse","p":[46,21,28,27],"top":{"x":23.5,"y":11.5,"w":33,"h":21.5,"u":871,"v":558},"mid":{"x":0,"y":19,"w":33,"h":60.5,"u":762,"v":199}}],"legs":[{"kind":"leg","p":[42,55,24,75,14,89],"top":{"x":17,"y":49.5,"w":29.5,"h":30.5,"u":419,"v":464},"mid":{"x":9.5,"y":70,"w":21,"h":23,"u":624,"v":558},"end":{"x":9.5,"y":85,"w":11.5,"h":10,"u":3,"v":665}},{"kind":"leg","p":[53,57,67,67,54,93],"top":{"x":47,"y":51.5,"w":27,"h":20.5,"u":113,"v":617},"mid":{"x":48.5,"y":62,"w":25,"h":35,"u":184,"v":464},"end":{"x":48.5,"y":89,"w":16,"h":10,"u":32,"v":665}}],"torso":{"x":19.5,"y":0,"w":61,"h":67,"u":482,"v":199},"cx":52,"cy":39},{"arms":[{"kind":"pike","p":[26,27,18,39],"top":{"x":10,"y":14.5,"w":28,"h":30.5,"u":484,"v":464},"mid":{"x":1.5,"y":19,"w":98.5,"h":48.5,"u":423,"v":351}}],"legs":[{"kind":"leg","p":[32,62,20,77,10,90],"top":{"x":12.5,"y":56.5,"w":25,"h":25.5,"u":126,"v":558},"mid":{"x":5,"y":72,"w":22.5,"h":22,"u":716,"v":558},"end":{"x":5,"y":86,"w":16,"h":10.5,"u":855,"v":617}},{"kind":"leg","p":[48,61,61,74,68,93],"top":{"x":42,"y":55.5,"w":26.5,"h":23.5,"u":565,"v":558},"mid":{"x":53.5,"y":69,"w":20.5,"h":28,"u":670,"v":464},"end":{"x":62,"y":89,"w":18,"h":10.5,"u":893,"v":617}}],"torso":{"x":0,"y":0,"w":85,"h":73.5,"u":678,"v":3},"cx":41,"cy":42},{"arms":[{"kind":"tail","p":[34,74],"top":{"x":13,"y":73,"w":28.5,"h":27,"u":823,"v":464}},{"kind":"sail","p":[52,67],"top":{"x":0,"y":0,"w":69.5,"h":81.5,"u":378,"v":3}}],"legs":[],"torso":{"x":27,"y":27.5,"w":73,"h":65,"u":610,"v":199},"cx":56,"cy":69},{"arms":[{"kind":"cannon","p":[62,67],"top":{"x":59.5,"y":54.5,"w":34,"h":19,"u":388,"v":617}},{"kind":"balloon","p":[56,38],"top":{"x":0,"y":0,"w":100,"h":53.5,"u":3,"v":351}}],"legs":[],"torso":{"x":5.5,"y":31,"w":74.5,"h":68.5,"u":327,"v":199},"cx":51,"cy":75},{"arms":[{"kind":"jaw","p":[70,58],"top":{"x":52.5,"y":29.5,"w":47.5,"h":44,"u":3,"v":464}}],"legs":[{"kind":"leg","p":[26,68,16,74,13,85],"top":{"x":0,"y":52.5,"w":32.5,"h":26.5,"u":3,"v":558},"mid":{"x":0,"y":69,"w":32.5,"h":20,"u":173,"v":617},"end":{"x":8,"y":81,"w":22,"h":9,"u":129,"v":665}},{"kind":"leg","p":[75,68,83,76,91,86],"top":{"x":67.5,"y":61.5,"w":29.5,"h":19.5,"u":290,"v":617},"mid":{"x":68,"y":71,"w":31,"h":19,"u":462,"v":617},"end":{"x":74,"y":82,"w":25,"h":11.5,"u":713,"v":617}},{"kind":"leg","p":[30,62,37,74,51,90],"top":{"x":19,"y":50.5,"w":38.5,"h":28.5,"u":587,"v":464},"mid":{"x":19,"y":69,"w":47,"h":25,"u":276,"v":558},"end":{"x":29.5,"y":86,"w":37,"h":14,"u":633,"v":617}}],"torso":{"x":5,"y":0,"w":92.5,"h":95,"u":3,"v":3},"cx":49,"cy":60}],[{"arms":[{"kind":"carry","p":[43,33,36,47],"top":{"x":24.5,"y":27.5,"w":36.5,"h":25,"u":3,"v":570},"mid":{"x":24.5,"y":33.5,"w":41,"h":24,"u":132,"v":570}}],"legs":[{"kind":"leg","p":[44,69,27,80,24,94],"top":{"x":19,"y":63.5,"w":30,"h":21.5,"u":792,"v":570},"mid":{"x":18,"y":75,"w":16.5,"h":23,"u":490,"v":570},"end":{"x":17.5,"y":90,"w":16.5,"h":10,"u":819,"v":626}},{"kind":"leg","p":[61,68,74,81,83,93],"top":{"x":54.5,"y":62.5,"w":27,"h":23.5,"u":317,"v":570},"mid":{"x":66.5,"y":76,"w":22.5,"h":21,"u":50,"v":626},"end":{"x":76.5,"y":89,"w":18,"h":10.5,"u":731,"v":626}}],"torso":{"x":0,"y":0,"w":90,"h":81.5,"u":541,"v":3},"cx":54,"cy":48},{"arms":[{"kind":"shield","p":[72,40],"top":{"x":63.5,"y":22.5,"w":36.5,"h":63,"u":595,"v":209}},{"kind":"slash","p":[32,32,22,43],"top":{"x":16,"y":26.5,"w":21.5,"h":23,"u":529,"v":570},"mid":{"x":5.5,"y":32,"w":87.5,"h":65,"u":414,"v":209}}],"legs":[{"kind":"leg","p":[41,65,29,75,17,94],"top":{"x":19.5,"y":58.5,"w":28,"h":21.5,"u":858,"v":570},"mid":{"x":10,"y":70,"w":28,"h":28,"u":443,"v":490},"end":{"x":10,"y":90,"w":15.5,"h":10,"u":858,"v":626}},{"kind":"leg","p":[58,66,68,76,74,91],"top":{"x":51.5,"y":59.5,"w":26,"h":21.5,"u":920,"v":570},"mid":{"x":59,"y":71,"w":21.5,"h":24,"u":220,"v":570},"end":{"x":67,"y":87,"w":20,"h":10.5,"u":773,"v":626}}],"torso":{"x":0,"y":0,"w":79,"h":76,"u":3,"v":209},"cx":51,"cy":46},{"arms":[{"kind":"musket","p":[20,37,21,45],"top":{"x":10,"y":27.5,"w":22,"h":21,"u":101,"v":626},"mid":{"x":10,"y":22.5,"w":90,"h":28,"u":505,"v":490}}],"legs":[{"kind":"leg","p":[33,67,25,78,15,94],"top":{"x":18,"y":61.5,"w":19.5,"h":21.5,"u":978,"v":570},"mid":{"x":9.5,"y":73,"w":22,"h":25,"u":82,"v":570},"end":{"x":9.5,"y":90,"w":12,"h":9.5,"u":967,"v":626}},{"kind":"leg","p":[49,66,60,74,60,92],"top":{"x":44.5,"y":60.5,"w":22.5,"h":18.5,"u":460,"v":626},"mid":{"x":53.5,"y":69,"w":13,"h":27,"u":841,"v":490},"end":{"x":55,"y":88,"w":15.5,"h":10,"u":895,"v":626}}],"torso":{"x":0,"y":0,"w":72.5,"h":82.5,"u":390,"v":3},"cx":39,"cy":48},{"arms":[{"kind":"cannon","p":[58,37],"top":{"x":46.5,"y":22,"w":46,"h":27.5,"u":691,"v":490}},{"kind":"wheel","p":[9,84],"top":{"x":0.5,"y":68.5,"w":17,"h":29.5,"u":299,"v":490}},{"kind":"wheel","p":[26,86],"top":{"x":15,"y":71,"w":22,"h":29,"u":339,"v":490}}],"legs":[{"kind":"leg","p":[61,73,57,83,52,95],"top":{"x":47,"y":64.5,"w":23.5,"h":23.5,"u":377,"v":570},"mid":{"x":44.5,"y":78,"w":22,"h":21,"u":151,"v":626},"end":{"x":44,"y":91,"w":22,"h":9,"u":92,"v":675}},{"kind":"leg","p":[81,73,85,80,86,91],"top":{"x":74.5,"y":66.5,"w":20,"h":18.5,"u":511,"v":626},"mid":{"x":75.5,"y":75,"w":19,"h":20,"u":261,"v":626},"end":{"x":78,"y":87,"w":19.5,"h":9.5,"u":3,"v":675}}],"torso":{"x":0,"y":0,"w":100,"h":100,"u":3,"v":3},"cx":45,"cy":59},{"arms":[{"kind":"cape","p":[42,39],"top":{"x":0,"y":33.5,"w":43.5,"h":38,"u":812,"v":367}},{"kind":"rapier","p":[46,32,61,40],"top":{"x":40.5,"y":25.5,"w":26,"h":20,"u":305,"v":626},"mid":{"x":54.5,"y":25.5,"w":45.5,"h":20,"u":363,"v":626}}],"legs":[{"kind":"leg","p":[42,57,28,74,13,94],"top":{"x":22.5,"y":51.5,"w":23,"h":27.5,"u":789,"v":490},"mid":{"x":9,"y":69,"w":24,"h":29,"u":389,"v":490},"end":{"x":8.5,"y":90,"w":9.5,"h":9,"u":142,"v":675}},{"kind":"leg","p":[51,56,63,67,72,93],"top":{"x":47.5,"y":50.5,"w":20.5,"h":21.5,"u":3,"v":626},"mid":{"x":58,"y":62,"w":18,"h":35,"u":135,"v":490},"end":{"x":68,"y":89,"w":11.5,"h":9,"u":167,"v":675}}],"torso":{"x":18.5,"y":0,"w":49,"h":65.5,"u":167,"v":209},"cx":45,"cy":43},{"arms":[{"kind":"pike","p":[23,32,15,44],"top":{"x":8,"y":27,"w":20.5,"h":23,"u":578,"v":570},"mid":{"x":0,"y":10,"w":100,"h":60,"u":674,"v":209}}],"legs":[{"kind":"leg","p":[34,70,23,80,12,94],"top":{"x":14.5,"y":64.5,"w":27,"h":20.5,"u":201,"v":626},"mid":{"x":6,"y":75,"w":25,"h":23,"u":625,"v":570},"end":{"x":6,"y":90,"w":14.5,"h":10,"u":932,"v":626}},{"kind":"leg","p":[53,69,67,75,71,93],"top":{"x":47.5,"y":63.5,"w":26.5,"h":16.5,"u":557,"v":626},"mid":{"x":59,"y":70,"w":18.5,"h":27,"u":873,"v":490},"end":{"x":64,"y":89,"w":19,"h":9.5,"u":48,"v":675}}],"torso":{"x":7.5,"y":0,"w":66.5,"h":81.5,"u":727,"v":3},"cx":49,"cy":45},{"arms":[{"kind":"tail","p":[50,75],"top":{"x":2,"y":62.5,"w":53.5,"h":37.5,"u":905,"v":367}},{"kind":"wingFar","p":[72,57],"top":{"x":68.5,"y":23.5,"w":30.5,"h":37,"u":3,"v":490}},{"kind":"wing","p":[68,62],"top":{"x":0,"y":0,"w":68.5,"h":65.5,"u":271,"v":209}}],"legs":[],"torso":{"x":4,"y":36,"w":96,"h":51,"u":380,"v":367},"cx":68,"cy":63},{"arms":[{"kind":"basket","p":[55,65],"top":{"x":19.5,"y":58,"w":72,"h":42,"u":662,"v":367}},{"kind":"balloon","p":[56,34],"top":{"x":0,"y":0,"w":100,"h":58,"u":174,"v":367}},{"kind":"rotor","p":[12,48],"top":{"x":0,"y":31.5,"w":24.5,"h":32,"u":177,"v":490}}],"legs":[],"torso":{"x":3.5,"y":27,"w":82.5,"h":58.5,"u":3,"v":367},"cx":58,"cy":73},{"arms":[{"kind":"off","p":[78,42,84,53],"top":{"x":70.5,"y":35.5,"w":21.5,"h":22.5,"u":681,"v":570},"mid":{"x":70.5,"y":45,"w":29.5,"h":36,"u":70,"v":490}},{"kind":"fist","p":[23,34,13,47],"top":{"x":3.5,"y":23.5,"w":30.5,"h":30.5,"u":232,"v":490},"mid":{"x":0.5,"y":32.5,"w":39,"h":43,"u":578,"v":367}}],"legs":[{"kind":"leg","p":[43,66,31,79,22,92],"top":{"x":20,"y":58.5,"w":30.5,"h":25.5,"u":916,"v":490},"mid":{"x":14,"y":74,"w":28,"h":22,"u":730,"v":570},"end":{"x":13.5,"y":88,"w":25,"h":11,"u":675,"v":626}},{"kind":"leg","p":[55,66,64,77,63,92],"top":{"x":47.5,"y":58.5,"w":27,"h":23.5,"u":430,"v":570},"mid":{"x":53.5,"y":72,"w":21,"h":24,"u":269,"v":570},"end":{"x":54,"y":88,"w":26.5,"h":12,"u":616,"v":626}}],"torso":{"x":0,"y":0,"w":87.5,"h":85.5,"u":209,"v":3},"cx":50,"cy":48}],[{"arms":[{"kind":"mandible","p":[75,44],"top":{"x":68.5,"y":29.5,"w":16.5,"h":32.5,"u":533,"v":333}}],"legs":[{"kind":"bug","p":[24,54,14,80,3,92],"top":{"x":7,"y":45.5,"w":23.5,"h":38.5,"u":141,"v":333},"mid":{"x":0,"y":76,"w":17,"h":19,"u":629,"v":491},"end":{"x":0,"y":88,"w":10,"h":7,"u":561,"v":547}},{"kind":"bug","p":[57,54,66,77,70,87],"top":{"x":49.5,"y":48.5,"w":19.5,"h":32.5,"u":572,"v":333},"mid":{"x":62.5,"y":73,"w":11,"h":18,"u":669,"v":491},"end":{"x":65,"y":83,"w":8.5,"h":8,"u":462,"v":547}},{"kind":"bug","p":[36,53,29,74,22,91],"top":{"x":25,"y":46.5,"w":18.5,"h":31.5,"u":869,"v":333},"mid":{"x":18.5,"y":70,"w":16,"h":25,"u":3,"v":491},"end":{"x":18.5,"y":87,"w":10,"h":9.5,"u":377,"v":547}},{"kind":"bug","p":[67,56,74,75,86,91],"top":{"x":65.5,"y":51.5,"w":16.5,"h":27.5,"u":553,"v":423},"mid":{"x":71,"y":71,"w":19.5,"h":23.5,"u":72,"v":491},"end":{"x":79.5,"y":87,"w":11,"h":7.5,"u":506,"v":547}},{"kind":"bug","p":[49,55,45,74,42,95],"top":{"x":40,"y":45.5,"w":15,"h":32.5,"u":617,"v":333},"mid":{"x":39.5,"y":70,"w":11,"h":29,"u":146,"v":423},"end":{"x":39.5,"y":91,"w":7.5,"h":9,"u":403,"v":547}}],"torso":{"x":9,"y":0,"w":91,"h":60.5,"u":3,"v":206},"cx":42,"cy":48},{"arms":[{"kind":"horn","p":[66,43],"top":{"x":57.5,"y":0,"w":42.5,"h":52.5,"u":514,"v":206}}],"legs":[{"kind":"bug","p":[15,56,6,78,2,92],"top":{"x":0.5,"y":48.5,"w":21,"h":33.5,"u":405,"v":333},"mid":{"x":0,"y":74,"w":14,"h":22,"u":199,"v":491},"end":{"x":0,"y":88,"w":6,"h":10.5,"u":166,"v":547}},{"kind":"bug","p":[65,60,78,65,90,91],"top":{"x":56.5,"y":51,"w":28,"h":18,"u":697,"v":491},"mid":{"x":59,"y":61,"w":37,"h":33.5,"u":453,"v":333},"end":{"x":85.5,"y":87,"w":10.5,"h":7.5,"u":534,"v":547}},{"kind":"bug","p":[30,59,22,76,17,94],"top":{"x":18.5,"y":52.5,"w":18,"h":27.5,"u":592,"v":423},"mid":{"x":15,"y":72,"w":18.5,"h":26,"u":840,"v":423},"end":{"x":15,"y":90,"w":8.5,"h":10,"u":236,"v":547}},{"kind":"bug","p":[48,58,53,74,59,94],"top":{"x":39.5,"y":50.5,"w":19,"h":27.5,"u":634,"v":423},"mid":{"x":45.5,"y":70,"w":15.5,"h":28,"u":442,"v":423},"end":{"x":55,"y":90,"w":6,"h":10,"u":259,"v":547}}],"torso":{"x":4.5,"y":8,"w":75,"h":67,"u":765,"v":3},"cx":38,"cy":50},{"arms":[{"kind":"sting","p":[23,55,21,23],"top":{"x":8,"y":19.5,"w":24.5,"h":40,"u":86,"v":333},"mid":{"x":11.5,"y":0,"w":57,"h":35.5,"u":194,"v":333}},{"kind":"claw","p":[50,69,59,77],"top":{"x":40.5,"y":63.5,"w":25,"h":21,"u":418,"v":491},"mid":{"x":41.5,"y":67.5,"w":42,"h":32.5,"u":653,"v":333}}],"legs":[{"kind":"bug","p":[23,64,9,69,2,83],"top":{"x":3.5,"y":57,"w":26,"h":16,"u":894,"v":491},"mid":{"x":0,"y":65,"w":26.5,"h":22,"u":233,"v":491},"end":{"x":0,"y":79,"w":7,"h":11.5,"u":81,"v":547}},{"kind":"bug","p":[29,68,18,76,10,95],"top":{"x":13,"y":59.5,"w":22.5,"h":20.5,"u":474,"v":491},"mid":{"x":8.5,"y":72,"w":27,"h":27,"u":678,"v":423},"end":{"x":8.5,"y":91,"w":5,"h":8.5,"u":424,"v":547}},{"kind":"bug","p":[40,69,37,78,35,95],"top":{"x":26.5,"y":65.5,"w":18,"h":16.5,"u":852,"v":491},"mid":{"x":32,"y":74,"w":12.5,"h":24,"u":41,"v":491},"end":{"x":32,"y":91,"w":5.5,"h":7,"u":587,"v":547}}],"torso":{"x":16,"y":43.5,"w":84,"h":51,"u":605,"v":206},"cx":49,"cy":61},{"arms":[{"kind":"horn","p":[68,42],"top":{"x":68.5,"y":0.5,"w":31.5,"h":54.5,"u":296,"v":206}}],"legs":[{"kind":"bug","p":[13,62,7,72,3,86],"top":{"x":0,"y":53.5,"w":20.5,"h":22.5,"u":117,"v":491},"mid":{"x":0.5,"y":68,"w":20,"h":22,"u":292,"v":491},"end":{"x":0.5,"y":82,"w":10.5,"h":12,"u":54,"v":547}},{"kind":"bug","p":[26,60,22,75,20,85],"top":{"x":14,"y":50.5,"w":20.5,"h":28.5,"u":174,"v":423},"mid":{"x":13.5,"y":71,"w":19.5,"h":18,"u":759,"v":491},"end":{"x":17.5,"y":81,"w":8,"h":8.5,"u":440,"v":547}},{"kind":"bug","p":[45,61,54,70,61,94],"top":{"x":30.5,"y":48.5,"w":32.5,"h":25.5,"u":883,"v":423},"mid":{"x":34.5,"y":66,"w":29.5,"h":32,"u":804,"v":333},"end":{"x":56,"y":90,"w":8,"h":10,"u":277,"v":547}},{"kind":"bug","p":[69,63,84,67,95,87],"top":{"x":63.5,"y":59.5,"w":29.5,"h":11.5,"u":101,"v":547},"mid":{"x":63.5,"y":63,"w":34,"h":28,"u":479,"v":423},"end":{"x":88,"y":83,"w":9.5,"h":10.5,"u":184,"v":547}}],"torso":{"x":1,"y":1.5,"w":88.5,"h":81,"u":427,"v":3},"cx":33,"cy":53},{"arms":[{"kind":"reverse","p":[48,30,25,41],"top":{"x":22,"y":24.5,"w":32,"h":30,"u":76,"v":423},"mid":{"x":22,"y":35,"w":26,"h":19.5,"u":571,"v":491}},{"kind":"claw","p":[58,51,86,39],"top":{"x":56,"y":32,"w":36,"h":28.5,"u":221,"v":423},"mid":{"x":80.5,"y":31,"w":19.5,"h":63,"u":921,"v":3}}],"legs":[{"kind":"bug","p":[32,55,13,64,3,87],"top":{"x":1.5,"y":46,"w":37,"h":22,"u":338,"v":491},"mid":{"x":1,"y":60,"w":33.5,"h":31,"u":3,"v":423},"end":{"x":0.5,"y":83,"w":10.5,"h":10.5,"u":209,"v":547}},{"kind":"bug","p":[42,61,60,58,57,84],"top":{"x":40,"y":48.5,"w":28,"h":13.5,"u":952,"v":491},"mid":{"x":38.5,"y":54,"w":32,"h":34,"u":335,"v":333},"end":{"x":55.5,"y":80,"w":7.5,"h":8,"u":485,"v":547}},{"kind":"bug","p":[36,56,29,74,26,94],"top":{"x":15.5,"y":46.5,"w":27,"h":31.5,"u":912,"v":333},"mid":{"x":11,"y":70,"w":25.5,"h":25.5,"u":954,"v":423},"end":{"x":0.5,"y":90,"w":27.5,"h":10,"u":299,"v":547}},{"kind":"bug","p":[52,64,68,59,87,93],"top":{"x":51,"y":50.5,"w":22.5,"h":12.5,"u":3,"v":547},"mid":{"x":50,"y":55,"w":38.5,"h":42,"u":3,"v":333},"end":{"x":83,"y":89,"w":5.5,"h":10,"u":360,"v":547}}],"torso":{"x":0,"y":0,"w":84.5,"h":98.5,"u":3,"v":3},"cx":45,"cy":41},{"arms":[{"kind":"cape","p":[45,25],"top":{"x":5.5,"y":10.5,"w":43,"h":50.5,"u":779,"v":206}},{"kind":"pike","p":[51,31,61,42],"top":{"x":48.5,"y":28.5,"w":20,"h":20,"u":525,"v":491},"mid":{"x":52,"y":33.5,"w":48,"h":27,"u":738,"v":423}}],"legs":[{"kind":"leg","p":[35,52,27,67,6,93],"top":{"x":23.5,"y":48,"w":14.5,"h":22.5,"u":164,"v":491},"mid":{"x":3,"y":63.5,"w":27.5,"h":32.5,"u":743,"v":333},"end":{"x":3,"y":90,"w":8,"h":7,"u":604,"v":547}},{"kind":"leg","p":[48,51,62,61,61,90],"top":{"x":44.5,"y":47,"w":21,"h":18,"u":804,"v":491},"mid":{"x":58,"y":57.5,"w":7.5,"h":35.5,"u":314,"v":333},"end":{"x":58.5,"y":87,"w":8,"h":7,"u":626,"v":547}}],"torso":{"x":21,"y":0,"w":49.5,"h":58.5,"u":191,"v":206},"cx":44,"cy":43},{"arms":[{"kind":"tail","p":[65,68],"top":{"x":3,"y":64.5,"w":68.5,"h":28.5,"u":299,"v":423}},{"kind":"wing","p":[69,57],"top":{"x":0,"y":0,"w":74.5,"h":69,"u":610,"v":3}}],"legs":[],"torso":{"x":43,"y":12.5,"w":57,"h":87.5,"u":178,"v":3},"cx":71,"cy":64},{"arms":[{"kind":"wingDown","p":[66,49],"top":{"x":0,"y":43.5,"w":71.5,"h":53,"u":365,"v":206}},{"kind":"wing","p":[65,47],"top":{"x":1.5,"y":0,"w":68,"h":47.5,"u":871,"v":206}}],"legs":[],"torso":{"x":38.5,"y":17.5,"w":61.5,"h":82.5,"u":298,"v":3},"cx":70,"cy":51}]]/* END JOINTS */;
 const tracks=new Map(),tau=2*Math.PI;
 const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
 const mix=(a,b,t)=>a+(b-a)*t;
 const ease=t=>(t=clamp(t),t*t*(3-2*t));
 const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
 const norm=(x,y)=>Math.hypot(x,y);
 function stampPart(sheet,d){ctx.drawImage(sheet,d.u,d.v,d.w*2,d.h*2,d.x,d.y,d.w,d.h)}
 function rotateAt(x,y,a){ctx.translate(x,y);ctx.rotate(a);ctx.translate(-x,-y)}
 // Relative segment angles, not a deformation of the entire character. Joint
 // transforms are inherited so elbows stay connected to shoulders and wrists.
 function arm(sheet,b,A,B=0){
  const [x,y,e,k]=b.p;
  ctx.save();rotateAt(x,y,A);stampPart(sheet,b.top);
  if(b.mid){rotateAt(e,k,B);stampPart(sheet,b.mid)}
  ctx.restore();
 }
 // Two-link leg IK: forward recovery with a bent knee, flat foot in the
 // loaded half of the stride. Reduce step size for insects and quadrupeds.
 function stepLeg(sheet,b,index,pose,n,giant,pCentre){
  const [hx,hy,kx,ky,ax,ay]=b.p;
  const bug=b.kind==='bug',multi=n>2;
  const angle=pose.phase+(index%2?Math.PI:0)+Math.floor(index/2)*1.35;
  const cycle=((angle/tau)%1+1)%1,plant=cycle<.52;
  const swing=plant?0:(cycle-.52)/.48;
  const reach=plant?1-2*cycle/.52:2*ease(swing)-1;
  const lift=plant?0:Math.sin(swing*Math.PI)**1.6;
  const stride=giant?13:17;
  const {walk,bob,hit,wind}=pose;
  let tx=mix(ax,hx+stride*reach,walk),ty=mix(ay,clamp(ay+3,91,96)-lift*(giant?8:10),walk)-bob;
  if(!index)tx-=hit*2;
  const shift=multi?0:clamp((pCentre-hx)*.58,-10,10)*walk;
  if(multi){
   const scuttle=(bug?.30:.21)*walk*Math.cos(angle);
   ctx.save();rotateAt(hx,hy,scuttle);stampPart(sheet,b.top);
   rotateAt(kx,ky,-scuttle*.46+lift*walk*.37);stampPart(sheet,b.mid);
   rotateAt(ax,ay,-scuttle*.52);stampPart(sheet,b.end);ctx.restore();return;
  }
  const dx=tx-hx,dy=ty-hy,d=Math.max(1,norm(dx,dy));
  const up=norm(kx-hx,ky-hy),low=norm(ax-kx,ay-ky);
  const a=Math.atan2(ky-hy,kx-hx),c=Math.atan2(ay-ky,ax-kx);
  
  const bend=Math.acos(clamp((d*d-up*up-low*low)/(2*up*low),-.15,.998));
  const top=Math.atan2(dy,dx)-Math.atan2(low*Math.sin(bend),up+low*Math.cos(bend));
  const weight=clamp(walk*1.6+Math.abs(bob)*.08+hit*.08+wind*.06);
  const A=delta(top,a)*weight,B=delta(top+bend,c)*weight;
  const scale=clamp(d/Math.max(1,Math.sqrt(up*up+low*low+2*up*low*Math.cos(bend))),.76,1.32);
  ctx.save();ctx.translate(hx+shift,hy);ctx.rotate(A);const stretch=mix(1,scale,weight);
  ctx.scale(stretch,stretch);ctx.translate(-hx,-hy);stampPart(sheet,b.top);
  rotateAt(kx,ky,B-A);stampPart(sheet,b.mid);
  const roll=walk*(plant?0:.33*Math.sin(swing*tau)*Math.sin(swing*Math.PI));
  rotateAt(ax,ay,roll-B*.88);stampPart(sheet,b.end);ctx.restore();
 }
 // Track elapsed travel rather than restarting a time sine when speed changes.
 // The rendered clock is continuous between the fixed 50 ms simulation ticks.
 function poseFor(u,v,j,f,w,worker){
  const key=u.id,now=artTime(),giant=j===8,heavy=j===3;
  let q=tracks.get(key);
  const moving=v.moving&&!v.air?1:0;
  const ranged=j===2||v.air||(heavy||j===5)&&f>2&&f!==5;
  // Lead the first blow as a unit enters reach, including the first strike of
  // a kill. This is visual anticipation only; the engine decides actual hits.
  let nearest=Infinity;
  if(!worker&&!v.air){
   for(const t of s.units)if(t.side!==u.side&&t.hp>0&&(j===2||!E.isAir(t.type)))nearest=Math.min(nearest,Math.abs(t.x-u.x));
   for(const t of s.sides[1-u.side].mounts)if(t&&t.hp>0)nearest=Math.min(nearest,Math.abs(t.x-u.x)-28);
   nearest=Math.min(nearest,Math.abs(E.baseX(1-u.side)-u.x));
  }
  const lead=moving&&!worker&&u.shot<=.05?ease(1-(nearest-u.range)/Math.max(11,u.speed*.28)):0;
  const space=!worker&&!ranged?clamp(w*.39-u.range*.5,0,w*.26)*ease(1-(nearest-u.range)/67):0;
  if(!q||now<q.clock||now-q.clock>.3||q.f!==f||q.j!==j){
   q={f,j,clock:now,x:u.x,phase:(u.phase||key*.71),walk:moving,attack:u.attacking?1:0,lead,space,strikeAt:-100};tracks.set(key,q);
  }
  const dt=clamp(now-q.clock,0,.15),distance=Math.abs(u.x-q.x);
  if(dt>0){
   const speed=clamp(distance/dt,0,165),length=w*(f===5?.45:.655);
   const hz=clamp(speed/length,giant?.49:heavy?.64:.79,worker?2.05:1.95);
   q.walk+=(moving-q.walk)*(1-Math.exp(-dt*17));
   q.attack+=((u.attacking?1:0)-q.attack)*(1-Math.exp(-dt*25));
   q.space+=(space-q.space)*(1-Math.exp(-dt*13));
   q.lead+=(lead-q.lead)*(1-Math.exp(-dt*25));
   q.phase=(q.phase+tau*dt*hz*q.walk)%tau;
   q.clock=now;q.x=u.x;
  }
  if(tracks.size>115)for(const [id,tr] of tracks)if(now-tr.clock>1)tracks.delete(id);
  const beat=now*(giant?2.7:3.6)+(u.phase||key*.73);
  const still=Math.sin(beat),breathe=Math.cos(beat);
  const period=u.rate||1;
  const elapsed=period-(u.shot||0)+clamp(now-s.time+.05,0,.05);
  const contact=Math.min(.124,period*.135),release=Math.min(period*.44,.43);
  if(u.attacking&&elapsed<contact+.12)q.strikeAt=now-elapsed;
  const since=now-q.strikeAt;
  const prep=q.attack*ease(1-(period-elapsed)/Math.min(period*.34,.4));
  const wind=Math.max(prep,q.lead,(1-ease(since/contact))*Math.max(q.attack,q.lead));
  const hit=ease(since/contact)*(1-ease((since-contact)/release));
  const brace=1-ease(since/.245);
  const fly=v.air,walk=q.walk;
  const sway=Math.cos(q.phase)*walk;
  const bob=fly?3.6*Math.sin(beat)+hit*3:walk*(Math.cos(q.phase*2)*1.9-1.3)+.69*still*(1-walk)+wind*1.45+hit*1.6;
  const power=hit-wind*.62;
  const lean=ranged?-.06*hit+.035*wind:.16*hit-.11*wind;
  return {phase:q.phase,space:q.space,beat,walk,sway,still,breathe,bob,wind,hit,brace,power,lean,attack:q.attack,ranged};
 }
 function limb(sheet,b,p){
  const {sway:s,still:i,wind:w,hit:h,power:k,brace:z,beat:t}=p;
  const walk=p.walk,flex=Math.sin(p.phase+.81)*walk;
  const relax=.033*i;
  switch(b.kind){
   case 'carry':return arm(sheet,b,s*.37+relax,-s*.19+flex*.15);
   case 'crate':return arm(sheet,b,s*.12+relax,-s*.07);
   case 'club':return arm(sheet,b,s*.27-.69*w-.34*h+relax,-.29*w+.34*h-.14*flex);
   case 'axe':return arm(sheet,b,s*.35+.72*w-1.28*h+relax,.3*w-.61*h-.23*flex);
   case 'reverse':return arm(sheet,b,s*.32+.28*w-.83*h+relax,-flex*.14-.48*h-.12*w);
   case 'slash':return arm(sheet,b,s*.3-.46*w-.58*h+relax,-.14*flex-.97*w+.68*h);
   case 'rapier':return arm(sheet,b,s*.27+.6*w-.44*h+relax,-.15*flex-.68*w+.65*h);
   case 'shield':return arm(sheet,b,-s*.17+.18*w-.2*h+relax);
   case 'guard':return arm(sheet,b,-s*.48+.46*k+relax,.11*flex+.25*k);
   case 'fist':return arm(sheet,b,s*.38+.28*w-.93*h+relax,-.13*flex-.42*w-.49*h);
   case 'off':return arm(sheet,b,-s*.41+.28*w-.82*h-relax,.23*flex-.32*w-.25*h);
   case 'log':return arm(sheet,b,-s*.1-.85*w+.6*h+relax);
   case 'maul':return arm(sheet,b,s*.23-.55*w-.46*h+relax,-flex*.11-.29*w+.59*h);
   case 'pike':return arm(sheet,b,s*.27+.32*w-.65*h+relax,-.21*s-.46*w+.68*h);
   case 'draw':case 'pull':return arm(sheet,b,s*.28+.41*w-.46*h+relax,-.23*flex-.7*w+.34*h);
   case 'bow':case 'sling':return arm(sheet,b,-s*.12+.16*w-.22*z+.04*h+relax,.07*s+.22*h);
   case 'musket':case 'gun':return arm(sheet,b,s*.18+.36*walk-.08*w-.31*h+relax,-.16*s-.09*z+.13*h);
   case 'whip':return arm(sheet,b,-s*.31-.98*w+.49*h+relax,-.24*flex-.31*w+.41*h);
   case 'claw':return arm(sheet,b,-s*.29-.91*w+.49*h+relax,-.12*flex-.61*w+.29*h);
   case 'mandible':return arm(sheet,b,-s*.32+.14*i);
   case 'horn':return arm(sheet,b,-s*.18-.57*w+.42*h+relax);
   case 'sting':return arm(sheet,b,.18*s-.21*w+.39*h+relax,.34*flex-.44*w+.64*h);
   case 'tusk':return arm(sheet,b,-.15*s+.48*w-.33*h+relax,.15*flex-.51*k);
   case 'jaw':return arm(sheet,b,-s*.1+.45*w-.22*h+relax);
   case 'cape':case 'tail':return arm(sheet,b,.13*Math.sin(t*2.6)+.16*s+.16*k);
   case 'dangle':return arm(sheet,b,.29*Math.sin(t*1.8)-.24*h,.2*Math.cos(t*1.8));
   case 'rotor':return arm(sheet,b,t*3.2);
   case 'wheel':return arm(sheet,b,p.phase*2);
   case 'sail':return arm(sheet,b,.093*Math.sin(t*1.66)+.18*k);
   case 'balloon':return arm(sheet,b,.045*i+.05*k);
   case 'basket':return arm(sheet,b,.047*Math.sin(t-.5)+.18*h-.14*w);
   case 'cannon':ctx.save();ctx.translate(-5*h+1.7*w,0);arm(sheet,b,-.18*h-.09*w+relax*.5);ctx.restore();return;
   case 'wing':case 'wingFar':case 'wingDown':{
    const far=b.kind==='wingFar',d=b.kind==='wingDown'?-1:1;
    const wave=Math.sin(t*3.4+(far?.63:0)),[x,y]=b.p;
    ctx.save();ctx.translate(x,y);ctx.rotate((far?-1:1)*d*wave*.45+.16*k);
    ctx.scale(1,.83+.27*wave);ctx.translate(-x,-y);stampPart(sheet,b.top);ctx.restore();
   }
  }
 }
 function draw(f,j,w,h,p,lv,tr){
  const {arms,legs,torso,cx,cy}=data[f][j],sheet=pic['motion'+f];
  ctx.save();ctx.scale(w/100,h/100);ctx.translate(-50,-100+p.bob);
  const middle=legs.length===2?(legs[0].p[0]+legs[1].p[0])/2:cx;
  for(let k=0;k<legs.length;k++)stepLeg(sheet,legs[k],k,p,legs.length,j===8,middle);
  const pivot=cy+14;
  rotateAt(cx,pivot,p.lean+.018*p.sway+.008*p.still);
  stampPart(sheet,torso);
  for(const part of arms)limb(sheet,part,p);
  if(lv>1){ctx.translate(50,100);ctx.scale(100/w,100/h);regalia(f,j,w,h,lv,tr)}
  ctx.restore();
 }
 return {draw,poseFor,reset:()=>tracks.clear()};
})();
 function fighter(u,worker){
  const f=u.side?5:worker?s.sides[0].era:u.era,atlas=clan(f);if(!atlas)return false;
  const v=unitPose(u,worker),j=roles.indexOf(v.type);
  if(j<0||j===8&&u.side===1)return false;
  const tr=u.side?null:worker?E.gatherTraining(s.sides[0]):u.upgrades;
  const lv=u.side?(worker?E.gatherLevel(s.sides[1]):u.level||1):tr?E.trainingLevel(tr):u.level||1;
  const giant=j===8,heavy=j===3,dir=(u.side?-1:1)*(worker&&u.mode==='back'?-1:1);
  const lane=u.lane||0,scaleRank=(1+.062*(lv-1))*(worker?1:1+lane*.042);
  const base=[46,65,60,81,60,69,71,84,136][j]*scaleRank;
  const a=frames[f][j],factor=base/Math.max(a[3],a[2]*.90),w=a[2]*factor,h=a[3]*factor;
  const p=skeleton.poseFor(u,v,j,f,w,worker);
  const impact=quality>0&&s.effects.some(e=>e.side!==u.side&&!!e.targetAir===v.air&&!e.targetTower&&Math.abs(e.x-u.x)<5&&e.life/e.total>.78);
  const x=v.x+(worker?0:(lane-1)*4)-dir*p.space,feet=worker?281:333+12*lane,alt=v.air?(j===7?122:92):0;
  const y=feet-alt;
  shadow(x-2,feet+1,w*(v.air?.43:.54),v.air?5:Math.max(5,h*.103),v.air?.36:.88);
  if(quality>0&&!worker&&s.sides[u.side].signal>0){
   const spell=E.specialData(u.side,s.sides[u.side].activeSpecial);
   if(spell){halo(x,y-h*.42,h*.77,spell.color,.29);flares(x,y,h*.38,3,spell.color)}
  }
  if(quality===2&&p.walk>.42&&!v.air&&!worker){
   const k=(p.phase/Math.PI)%1;
   ctx.save();ctx.globalAlpha*=p.walk*Math.sin(k*Math.PI)*.4;
   for(let n=0;n<3;n++){
    const px=x-dir*w*(.11+k*(.2+n*.04));
    ellipse(px,feet-k*(3+n*3),1.1+k*(2+n),.8+k,'#fee1aaa0');
   }
   ctx.restore();
   if((tr?.speed||0)>2)line(x-dir*w*.2,y-h*.29,x-dir*w*.73,y-h*.24,'#aaf6ff95',1.5);
  }
  // Leave room for opposing weapons at contact; displace only the drawing,
  // never the simulation coordinate, collision distance or targeting.
  const step=p.ranged?-.052*p.hit:(p.power*.095-p.attack*.021);
  ctx.save();ctx.translate(x+dir*(step*w-(impact?2.2:0)),y);ctx.scale(dir,1);
  if(pic['motion'+f]){
   skeleton.draw(f,j,w,h,p,lv,tr);
  }else{
   // A slow connection or an older offline installation must remain playable.
   ctx.save();ctx.rotate(p.lean);ctx.translate(0,h*.01*p.bob);
   if(v.air&&j===6)wings(atlas,a,w,h,artTime()*7);
   else if(!v.air&&p.walk>.42&&!(j===3&&(f===3||f===4)))stride(atlas,a,w,h,p.phase,.24,.5);
   else stamp(atlas,a,-w/2,-h,w,h);
   regalia(f,j,w,h,lv,tr);ctx.restore();
  }
  if(impact)halo(w*.1,-h*.5,w*.53,'#ffc37e',.46);
  if(quality>0&&p.hit>.26){
   const hitColor=u.side?'#f28aff':'#fff1ac';
   if(p.ranged)halo(w*.44,-h*(v.air?.24:.58),w*.32,hitColor,p.hit*.85);
   else if(j===5||j===4&&f===4){
    ctx.save();ctx.globalAlpha*=p.hit*.78;
    line(w*.23,-h*.38,w*.63,-h*.52,hitColor,1.7);ctx.restore();
   }else{
    ctx.save();ctx.globalAlpha*=p.hit*.73;
    const sweep=(p.brace>.01?1-p.brace:.99)*1.45;
    ctx.beginPath();ctx.arc(w*.075,-h*.29,h*.5,-2.16+sweep,-.99+sweep);ctx.lineWidth=giant?4:2;ctx.strokeStyle=hitColor;ctx.stroke();ctx.restore();
   }
  }
  ctx.restore();
  if(u.hp<u.maxHp||(!worker&&u.attacking)||giant)health(x,y-h-9,giant?67:heavy?43:34,u.hp/u.maxHp,!!u.side,lv);
  return true;
 }
 function portrait(e,role,level=1,tr=null){
  const img=clan(e),j=typeof role==='number'?role:roles.indexOf(role);
  if(!img||j<0)return '';
  const id=[e,j,level,...E.UPGRADE_TRACKS.map(k=>tr?.[k]||1)].join('/');
  if(!cards.has(id)){
   const c=makeSurface(272,200);if(!c)return '';
   withSurface(c,()=>{
    const a=frames[e][j],k=Math.min(248/a[2],(j>=9?182:187)/a[3]),w=k*a[2],h=k*a[3];
    ctx.fillStyle='#0c1d30';ctx.fillRect(0,0,272,200);
    if(sky(e)){ctx.globalAlpha=.52;ctx.drawImage(sky(e),-150-j*5,0,660,220);ctx.globalAlpha=1;}
    edgeFade(0,0,272,200,'#07162939','#051626c9');
    halo(136,100,160,hues[e],.40);
    ctx.translate(136,101+h/2);
    shadow(0,0,w*.55,14,.78);stamp(img,a,-w*.5,-h,w,h);
    if(j<9)regalia(e,j,w,h,level,tr);
   });
   try{remember(cards,id,c.toDataURL('image/webp',.9),42);}catch{remember(cards,id,null,42);}
  }
  if(!cards.get(id))return '';
  return '<img class="unit-portrait painted-card" alt="" draggable="false" src="'+cards.get(id)+'">';
 }
 function banner(e){
  if(!sky(e))return '';
  return '<div class="era-art" style="background-image:linear-gradient(90deg,#021327dd,transparent),url(art/sky'+e+'.webp)"><strong>'+escapeHTML(E.ERA_NAMES[e])+'</strong></div>';
 }
 function miniMap(){
  const m=mctx,pack=sky(s.sides[0].era);if(!pack)return false;
  m.clearRect(0,0,320,42);m.fillStyle='#0f1b31';m.fillRect(0,0,320,42);m.globalAlpha=.45;m.drawImage(pack,0,0,320,42);m.globalAlpha=1;
  const g=m.createLinearGradient(0,0,320,0);g.addColorStop(0,'#00bacc65');g.addColorStop(.52,'#020f214d');g.addColorStop(1,'#7f247ea1');
  m.fillStyle=g;m.fillRect(0,0,320,42);m.fillStyle='#fff9c961';m.fillRect(0,27,320,2);
  const px=x=>320*x/E.W;
  for(let side=0;side<2;side++){
   const p=s.sides[side],x=px(E.baseX(side));
   m.fillStyle=side?'#ff9edf':'#50ffe5';m.fillRect(x-4,13,8,16);m.fillRect(x-2,9,4,5);
   for(const t of p.mounts)if(t&&t.hp>0){m.fillRect(px(t.x)-1.5,17,3,11);m.fillRect(px(t.x)-2.5,15,5,3)}
   for(const u of s.units)if(u.side===side)m.fillRect(px(u.x)-1,u.type==='giant'?19:E.isAir(u.type)?12:24,u.type==='giant'?5:2,5);
  }
  if(pendingTurret){const r=E.turretBounds(0);m.fillStyle='#81ff9580';m.fillRect(px(r.min),1,px(r.max-r.min),39)}
  m.strokeStyle='#fff2c1';m.lineWidth=2;m.strokeRect(Math.max(1,px(camera)),2,Math.min(318,px(view)-1),38);return true;
 }
 return {load,environment,resetMotion:skeleton.reset,prepare,backdrop,lane,grove,headquarters,facility,turret,fighter,portrait,banner,miniMap,halo,flares,item};
})();
// Effects use the simulation's existing source/target, radius and lifetime. No game state writes.
function paintEffects(){
 const PI=Math.PI;
 function burst(x,y,r,t,c,n){
  ctx.save();ctx.globalAlpha*=1-t;
  paint.halo(x,y,r*(2.7-t),c,.8);
  const amt=Math.min(n,quality===2?10:quality===1?4:0);
  for(let i=0;i<amt;i++){
   const a=i*2.4+.5,rho=r*(.35+seeded(i+51))*(.5+t);
   const dx=Math.cos(a)*rho,dy=Math.sin(a)*rho;
   line(x+dx*.58,y+dy*.58,x+dx,y+dy,i%3===1?c:'#fff6cc',1.7);
  }
  ellipse(x,y,r*.32*(1-t),r*.26*(1-t),'#fff6d9');ctx.restore();
 }
 function zone(f,t){
  const {x,side,radius:r}=f,era=side?5:f.era,c=E.specialData(side,f.era).color,alpha=Math.min(1,(1-t)*4);
  ctx.save();ctx.globalAlpha*=alpha;ctx.lineWidth=2.3;
  // Outer ring marks the actual strike area; the inner ring is an expanding wave.
  ellipse(x,334,r,30,c+'24',c+'b0');
  const swell=1-(1-t)**3;
  ctx.save();ctx.globalAlpha*=1-t;ctx.lineWidth=era===1?7:2;
  ellipse(x,334,r*swell,30*swell,c+'32',c);ctx.restore();
  if(era===1){
   paint.item(15,x,278,116);paint.halo(x,291,84,c,.51);
   for(const d of [-1,1]){
    const edge=x+d*r*swell;
    burst(edge,328,27,t,c,8);
    const k=39*Math.sin(t*PI);
    poly([[edge,337],[edge-18*d,337],[edge+9*d,337-k]],'#fee5ba94',c);
   }
  }
  const count=quality===2?14:quality===1?9:6;
  for(let i=0;i<count;i++){
   const u=(t-seeded(i+32)*.44)*1.8;if(u<=0||u>=1)continue;
   const q=x+r*1.88*((i+.5)/count-.5),base=325+seeded(i+25)*24;
   if(q<camera-100||q>camera+view+134)continue;
   const z=Math.min(1,u*1.55),p=(1-z),py=base-p*(era===1?0:era===5?118:214);
   const px=q-(era===3?154:era===4?48:era===0?-27:9)*p;
   if(z===1){
    const b=(u-.645)/.355;
    burst(q,base,era===3?31:20,b,c,8);
    if(era===0){ctx.save();ctx.globalAlpha*=1-b;paint.item(17,q,base-7-17*b,30+b*23);ctx.restore();}
    if(era===2)ellipse(q,base,8+23*b,6,'#abafa960');
   }else if(era===5){
    const tx=q+Math.sin(6*u+i)*23,ty=base-104*z;
    paint.halo(tx,ty,30,c,.8);ellipse(tx,ty,6+z*5,6+z*5,'#fa63ed78','#f3afff');
   }else if(era===1){
    paint.flares(q,base,50,6,c);
    line(q,base,q+5,base-Math.sin(z*PI)*32,'#fff4b2',2);
   }else if(era===2){
    paint.item(18,px,py,45);poly([[px-16,py-6],[px+3,py-21],[px+14,py+6],[px-8,py+14]],'#51536b','#c4d9ef',1.7);
    line(px-12,py-7,px+2,py-18,'#edf5ff',2);
   }else{
    const sx=era===3?45:era===4?25:-6,sy=era===3?62:era===4?115:49;
    line(px-sx,py-sy,px,py,c+'61',era===4?11:7);
    line(px-sx,py-sy,px,py,era===4?'#fffde2':'#fffaccbd',2);
    paint.halo(px,py,28,c,.85);
    if(era===0){ellipse(px,py,4.5,7,'#a7e148','#f2ff99');line(px,py-3,px+10,py-12,'#68eb79',3);}
    else if(era===3)ellipse(px,py,8,8,'#37273b','#ffb357');
    else poly([[px-5,py-22],[px+3,py-15],[px,py+9],[px-8,py-14]],'#fff2b0','#ffe675');
   }
  }
  ctx.restore();
 }
 for(const f of s.effects){
  const t=Math.max(0,Math.min(1,1-(f.life-Math.max(0,Math.min(.05,artTime()-s.time+.05)))/f.total));
  if(f.kind==='specialZone'){if(f.x+f.radius>=camera&&f.x-f.radius<=camera+view)zone(f,t);continue}
  if(Math.max(f.x,f.fromX)<camera-75||Math.min(f.x,f.fromX)>camera+view+75)continue;
  const d=f.side?-1:1,a=f.fromX+d*(f.sourceTower?23:11),b=f.x;
  const ay=f.sourceTower?223:f.sourceHeavyAir?184:f.sourceAir?221:312,by=f.targetTower?266:f.targetHeavyAir?184:f.targetAir?221:312;
  const blast=f.kind==='blast',blade=f.kind==='strike',c=f.side?'#dd57ff':blast?'#ff7733':f.sourceTower?'#ffc454':'#74e9ff';
  if(blade){
   ctx.save();ctx.translate(b-9*d,by);ctx.scale(d,1);ctx.rotate(t*1.6-.7);
   ctx.globalAlpha=1-t;ctx.beginPath();ctx.arc(-16,1,34,-1.3,1.05);ctx.strokeStyle=c;ctx.lineWidth=5;ctx.stroke();
   ctx.beginPath();ctx.arc(-16,1,35,-.99,.81);ctx.strokeStyle='#fff7da';ctx.lineWidth=2.5;ctx.stroke();ctx.restore();
   burst(b,by,17,t,c,6);
  }else{
   const z=Math.min(1,t*1.33),h=blast?74:Math.min(27,Math.abs(a-b)*.095);
   const pos=u=>[a+(b-a)*u,ay+(by-ay)*u-h*4*u*(1-u)];
   if(z<1){
    const [x,y]=pos(z),[tx,ty]=pos(Math.max(0,z-.14)),[mx,my]=pos(Math.max(0,z-.078));
    line(tx,ty,mx,my,c+'8b',blast?5:3);line(mx,my,x,y,c,blast?8:4);
    line(mx,my,x,y,'#fff4de',2);paint.halo(x,y,blast?22:13,c,.81);
    ellipse(x,y,blast?5:2.6,blast?5:2.6,blast?'#4c2638':'#fff9cf',c);
   }else burst(b,by,blast?37:17,(t-.75)*4,c,blast?10:5);
  }
 }
}

function artTime(){return visualClock===null?s.time:visualClock;}
function makeSurface(w,h){if(!document.createElement)return null;const c=document.createElement('canvas');c.width=Math.max(1,Math.ceil(w));c.height=Math.max(1,Math.ceil(h));return c;}
function withSurface(c,paint){const old=ctx,oldMaterial=materialMode;ctx=c.getContext('2d');materialMode=false;try{paint();}finally{ctx=old;materialMode=oldMaterial;}}
function remember(map,key,value,limit=2){map.set(key,value);while(map.size>limit)map.delete(map.keys().next().value);return value;}
function grad(x,y,w,h,colors){let g=ctx.createLinearGradient(x,y,x+w,y+h);colors.forEach((c,i)=>g.addColorStop(i/Math.max(1,colors.length-1),c));return g;}
function backgroundHorizon(w,h){const visible=Math.max(1,w-340),nominal=Math.min(h/390,visible/(portraitLayout()?534:690));return h-171*nominal;}
function ridge(w,h,era,layer){const p=landscapes[era],horizon=backgroundHorizon(w,h),base=horizon+15+layer*14,amp=Math.min(h*.32,95)+layer*8,col=[p.far,p.mid,p.near][layer],peaks=era===2?1.54:era===3?.63:1;
 ctx.beginPath();ctx.moveTo(0,h);for(let x=0;x<=w+18;x+=era===2?28:18){let t=x/(117-layer*19),r=(Math.sin(t+layer*2.4)*.29+Math.cos(t*.54+1.4)*.35+Math.sin(t*1.8)*.19),y=base-amp*(.45+r*peaks);ctx.lineTo(x,y);}ctx.lineTo(w,h);ctx.closePath();ctx.fillStyle=grad(0,base-amp,0,amp*1.7,[col,col,layer===2?p.grass[1]:p.mid]);ctx.fill();
 if(era===2)for(let i=0;i<Math.ceil(w/127);i++){const x=i*127+seeded(i+layer*9)*60,b=base-amp*.11,top=b-amp*(.43+seeded(i+72)*.85);poly([[x-72,b],[x,top],[x+80,b]],col);poly([[x,top],[x+14,top+amp*.26],[x+2,top+amp*.20],[x-11,top+amp*.33],[x-19,top+amp*.25]],'#e6e9ddaa');poly([[x,top],[x+80,b],[x+11,b]],'#58717d42');}
}
function cloud(x,y,z,shade){ctx.save();ctx.translate(x,y);ctx.scale(z,z);ctx.beginPath();ctx.moveTo(-65,7);ctx.bezierCurveTo(-72,0,-47,-8,-35,-6);ctx.bezierCurveTo(-39,-20,-12,-20,1,-12);ctx.bezierCurveTo(13,-22,40,-13,42,-4);ctx.bezierCurveTo(71,-6,80,5,63,9);ctx.bezierCurveTo(20,14,-36,13,-65,7);ctx.fillStyle=shade;ctx.fill();ctx.restore();}
function renderSky(w,h,era){const p=landscapes[era],horizon=backgroundHorizon(w,h);ctx.fillStyle=grad(0,0,0,h,p.sky);ctx.fillRect(0,0,w,h);
 const sx=(w-340)*.72+76,sy=h*.23,r=Math.min(43,h*.105);if(quality>0&&ctx.createRadialGradient){const glow=ctx.createRadialGradient(sx,sy,0,sx,sy,r*5);if(glow){glow.addColorStop(0,p.sun+"b0");glow.addColorStop(1,p.sun+"00");ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);}}for(let i=4;i>=1;i--)ellipse(sx,sy,r*i*.68,r*i*.68,p.sun+(i>=3?'08':i===2?'20':'70'));ellipse(sx,sy,r*.58,r*.58,p.sun);
 for(let i=0;i<Math.ceil(w/198)+1;i++){const x=i*198+seeded(i+34)*65-25,y=h*(.09+seeded(i+62)*.22),z=.65+seeded(i+78)*.62;cloud(x,y,z,'#fff4d633');cloud(x+8,y+2,z*.77,'#fff2d31a');}
 for(let i=0;i<3;i++)ridge(w,h,era,i);
 if(era===3){const seaY=horizon-Math.min(37,h*.12);ctx.fillStyle=grad(0,seaY,0,Math.max(50,h*.22),['#96bdba','#5d93a0','#466f7a']);ctx.fillRect(0,seaY,w,h-seaY);for(let i=0;i<Math.ceil(w/80)*6;i++){let x=seeded(i+21)*w,y=seaY+seeded(i+55)*Math.max(40,h*.22);line(x,y,x+8+seeded(i+17)*34,y,'#d0e2d348',1.1);}for(let i=0;i<3;i++){let x=w*(.18+i*.29),y=seaY+15+i*7;poly([[x-18,y],[x+25,y],[x+15,y+6],[x-12,y+6]],'#34505f');line(x,y,x,y-37,'#576770',2);poly([[x-2,y-34],[x-2,y-7],[x-23,y-7]],'#dae0ba');poly([[x+3,y-31],[x+23,y-8],[x+3,y-8]],'#b8cec3');}}
 else if(era===4){
  for(let i=0;i<Math.ceil(w/100);i++){const x=i*100+seeded(i+63)*27,y=horizon+3,rh=23+seeded(i+8)*23;
   round(x-24,y-rh,48,rh,2,'#b29b83','#8d8678');poly([[x-29,y-rh],[x,y-rh-15],[x+29,y-rh]],'#865653');for(let q=-1;q<=1;q++)round(x+q*13-3,y-rh+9,6,11,1,'#736f70');
   for(const k of [-1,1]){const xx=x+k*36;ellipse(xx,y-21,5.5,21,p.near);ellipse(xx-1,y-28,3.5,19,'#72886b');}
   if(i%3===1){round(x-10,y-rh-22,20,20,1,'#a99e89');ellipse(x,y-rh-22,15,10,'#987267');}
  }
 }
 else if(era===0){for(let i=0;i<Math.ceil(w/23);i++){let x=i*23+seeded(i+3)*12,y=horizon+6+seeded(i+9)*17,rh=18+seeded(i+34)*41;line(x,y,x+3,y-rh*.67,p.near,3);for(let j=-1;j<=1;j++)ellipse(x+j*8,y-rh+(j===0?-4:3),14+seeded(i+j+5)*7,7+seeded(i+j+8)*6,p.near);}}
 else if(era===1){for(let i=0;i<Math.ceil(w/119);i++){let x=i*119+seeded(i+3)*48,y=horizon+3+seeded(i+9)*7,rh=25+seeded(i+34)*34;line(x,y,x+4,y-rh,p.near,3);line(x+2,y-rh*.65,x-17,y-rh*.9,p.near,2);ellipse(x+1,y-rh-2,23,6,p.near);}}
 else{for(let i=0;i<Math.ceil(w/90);i++){let x=i*90+seeded(i+19)*33,y=horizon+7;poly([[x-15,y],[x-6,y-19-seeded(i+10)*21],[x+7,y-15],[x+14,y]],p.near);}}
 // Atmospheric light between the distant layers and gameplay ground.
 const mist=ctx.createLinearGradient(0,horizon-22,0,horizon+24);mist.addColorStop(0,'#e8e1c800');mist.addColorStop(.55,'#e8e1c824');mist.addColorStop(1,'#e8e1c800');ctx.fillStyle=mist;ctx.fillRect(0,horizon-22,w,46);
}
function skySurface(era){const w=Math.ceil(width)+340,h=Math.ceil(height),key=[era,w,h].join(':');if(backdropCache.has(key))return backdropCache.get(key);const c=makeSurface(w,h);if(!c)return null;withSurface(c,()=>renderSky(w,h,era));return remember(backdropCache,key,c);}
function visualFade(){return transitionFrom>=0?Math.min(1,transitionElapsed/1.85):1;}
function background(){ctx.setTransform(dpr,0,0,dpr,0,0);if(paint.backdrop())return;const era=s.sides[0].era,p=landscapes[era],shift=Math.min(330,camera*.086),c=skySurface(era),fade=visualFade();
 if(!c){renderSky(width,height,era);return;}
 if(fade<1&&transitionFrom!==era){const old=skySurface(transitionFrom);if(old)ctx.drawImage(old,-shift,0);ctx.globalAlpha=fade;}
 ctx.drawImage(c,-shift,0);ctx.globalAlpha=1;
}
function leafShape(x,y,w,h,a,color){ctx.save();ctx.translate(x,y);ctx.rotate(a);ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(-w,-h*.5,0,-h);ctx.quadraticCurveTo(w,-h*.55,0,0);ctx.fillStyle=color;ctx.fill();if(quality>0)line(0,0,0,-h*.87,'#dfedb83a',.8);ctx.restore();}
function scenicPlant(x,y,era,i){const p=landscapes[era],z=.55+seeded(i+15)*.65;ctx.save();ctx.translate(x,y);ctx.scale(z,z);
 if(era===0){const h=63+seeded(i+8)*53;ellipse(5,0,31,6,'#22392d45');poly([[-8,2],[-4,-h*.65],[4,-h],[14,-h*.73],[8,1]],grad(-7,-h,16,h,['#897353','#574638','#3c3c30']),'#384b37',1);line(-1,-16,4,-h*.65,'#ad986351',2);for(let j=0;j<5;j++){let a=j*1.36+i*.8,xx=Math.sin(a)*25,yy=-h+Math.cos(a)*12;ellipse(xx,yy,25,14,j%2?'#315c44':'#48734d');ellipse(xx-4,yy-6,19,8,j%2?'#5d895a':'#75945a');for(let k=0;k<3;k++)leafShape(xx+k*4-7,yy+2,6,15,-.8+k*.75,'#91ae6a90');}line(8,-h*.35,-9,-h*.7,'#544f37',3);for(let j=0;j<3;j++)leafShape(-7+j*9,-9,5,24,j*.7-.8,'#83a95e');
 }else if(era===1){const h=48+seeded(i+8)*39;poly([[-4,0],[-1,-h*.75],[9,-h],[12,-h*.7],[5,0]],'#665039');line(4,-h*.62,-22,-h*.93,'#665039',4);line(5,-h*.7,29,-h*.91,'#665039',4);for(let j=-2;j<=2;j++){ellipse(j*14,-h+(Math.abs(j)*5),22,8,j%2?'#6c7647':'#858850');ellipse(j*14-3,-h+Math.abs(j)*5-3,16,5,'#a59e5b');}for(let j=0;j<4;j++)line(j*5-12,1,j*7-14,-13-seeded(i+j)*9,'#caba6a',1.8);
 }else if(era===2){const h=20+seeded(i+14)*50;poly([[-26,2],[-24,-h*.65],[-7,-h],[11,-h*.88],[29,-h*.27],[22,2]],'#697d7b','#465d62',1.2);poly([[-24,-h*.65],[-7,-h],[11,-h*.88],[1,-h*.33]],'#b0bab0');poly([[1,-h*.33],[11,-h*.88],[29,-h*.27],[22,2]],'#4c676b');line(-10,-h*.68,-1,-h*.36,'#d8ded0',1);if(i%4===0){poly([[8,-h*.7],[15,-h-9],[22,-h*.66],[15,-h*.37]],'#7ed9d0','#476a6a');line(15,-h-8,15,-h*.4,'#c7fbdf',1.5);}}
 else if(era===4){const h=48+seeded(i+8)*42;line(0,1,0,-h*.8,'#765841',5);ellipse(0,-h*.54,12,h*.46,'#46664a','#3c5544');ellipse(-3,-h*.61,7,h*.34,'#729269');ellipse(4,-h*.49,6,h*.3,'#3f5b42');for(let j=-1;j<=1;j++){line(j*11,1,j*11,-13,'#8c6945',2);ellipse(j*11,-14,9,5,'#81945a');if(i%3===0)ellipse(j*11+2,-10,3,3,'#90575c');}}
 else{const h=58+seeded(i+8)*38;ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(-12,-h*.48,8,-h);ctx.strokeStyle='#735544';ctx.lineWidth=9;ctx.stroke();for(let j=0;j<7;j++){let a=(j-3)*.52;leafShape(8,-h,10,36,a-.7,'#547856');leafShape(9,-h-1,7,30,a-.6,'#8aa56c');}ellipse(4,-h+4,6,7,'#bda37a');}
 ctx.restore();
}
function terrainPaint(era,x0=0,x1=E.W){const p=landscapes[era];ctx.fillStyle=grad(0,219,0,150,p.grass);ctx.fillRect(0,219,E.W,171);
 ctx.beginPath();ctx.moveTo(0,241);for(let x=0;x<E.W+38;x+=38)ctx.lineTo(x,229+Math.sin(x/95)*8+Math.sin(x/36)*4);ctx.lineTo(E.W,335);ctx.lineTo(0,335);ctx.closePath();ctx.fillStyle=grad(0,230,0,116,[p.grass[0],p.grass[1]]);ctx.fill();
 // Atmospheric back edge. Static flora and rocks are painted into a cached terrain layer.
 for(let i=Math.max(0,Math.floor(x0/71)-2);i<Math.ceil(x1/71)+2;i++){const x=i*71+seeded(i+32)*31,y=236+seeded(i+19)*13;if(x>E.W)continue;scenicPlant(x,y,era,i);}
 ctx.beginPath();ctx.moveTo(0,316);for(let x=0;x<=E.W+24;x+=24)ctx.lineTo(x,313+Math.sin(x/134)*4+Math.sin(x/39)*2);ctx.lineTo(E.W,390);ctx.lineTo(0,390);ctx.closePath();ctx.fillStyle=grad(0,314,0,76,p.road);ctx.fill();
 // Receding track contours and small stones; no visual obstacles affect combat.
 for(let k=0;k<4;k++){ctx.beginPath();for(let x=0;x<E.W+32;x+=32){const y=324+k*15+Math.sin(x/87+k)*2;x===0?ctx.moveTo(x,y):ctx.lineTo(x,y);}ctx.lineWidth=k===0?2:1;ctx.strokeStyle=k===0?'#f1d8a84c':'#473f3730';ctx.stroke();}
 for(let i=Math.max(0,Math.floor(x0/18)-1);i<Math.ceil(x1/18)+1;i++){let x=i*18+seeded(i+5)*17,y=322+seeded(i+75)*48;if(x>E.W)continue;ellipse(x,y,2+seeded(i)*5,.8+seeded(i+10)*1.8,'#413a303a');if(i%3===0)ellipse(x-1,y-1,2.5,1,'#e5d8b56b');if(i%2===0){let by=370+seeded(i+15)*12;for(let k=0;k<3;k++)line(x+k*3,by,x+k*3+(k-1)*4,by-5-seeded(i+k)*7,p.grass[1],1.8);}}
 ctx.fillStyle=grad(0,382,0,8,['#232e2b00','#172b2d80']);ctx.fillRect(0,382,E.W,8);
}
function terrainSurface(era){const key=String(era);if(terrainCache.has(key))return terrainCache.get(key);const c=makeSurface(E.W,300);if(!c)return null;withSurface(c,()=>{ctx.translate(0,-90);terrainPaint(era);});return remember(terrainCache,key,c);}
function drawTerrain(){if(paint.lane())return;const era=s.sides[0].era,c=terrainSurface(era),fade=visualFade();if(!c){terrainPaint(era,Math.max(0,camera-120),Math.min(E.W,camera+view+120));return;}
 const x=Math.max(0,Math.floor(camera)-2),w=Math.min(E.W-x,Math.ceil(view)+6);if(w<=0)return;
 if(fade<1&&transitionFrom!==era){const old=terrainSurface(transitionFrom);if(old)ctx.drawImage(old,x,0,w,300,x,90,w,300);ctx.globalAlpha=fade;}
 ctx.drawImage(c,x,0,w,300,x,90,w,300);ctx.globalAlpha=1;
}
function drawEvolvingHQ(i){const f=visualFade();if(i!==0||f>=1||transitionFrom===s.sides[0].era){drawHQ(i);return;}ctx.save();ctx.globalAlpha=1-f;drawHQ(i,transitionFrom);ctx.globalAlpha=f;drawHQ(i,s.sides[0].era);ctx.restore();}
function atmosphericMotion(){if(quality===0||width<180)return;const phase=artTime()*.04,base=(width*.2+phase*12-camera*.028)%(width+80);for(let j=0;j<3;j++){const x=((base+j*19)%(width+80)+width+80)%(width+80)-32,y=height*.41+Math.sin(phase+j*.9)*5+j*4,wing=Math.sin(artTime()*2+j)*1.8;line(x-5,y+wing,x,y,'#273d4e65',1);line(x,y,x+5,y+wing,'#273d4e65',1);}}
function architecture(paint){const prev=materialMode;materialMode=true;try{paint();}finally{materialMode=prev;}}
function structureDetail(side,era,type,b){if(quality===0)return;const wide=type==='giant'?43:32, accent=side?'#ddadcf':landscapes[era].accent,ink=side?'#483247':'#433d38',mat=side?'#936f92':era===2?'#c4c7b8':era===3?'#d1ad6c':'#c19b68';
 // Foundation lip, angled end caps, real fittings. Track-level additions are on separate focal parts.
 round(-wide,-5,wide*2,7,2,ink);line(-wide+3,-4,wide-3,-4,mat,1.5);
 for(const x of [-wide+4,wide-4]){line(x,-8,x,-25,ink,3);line(x-1,-9,x-1,-24,mat,1);ellipse(x,-9,1.4,1.4,accent);}
 if(side){for(let j=-2;j<=2;j++){let x=j*10;line(x,-9,x*1.2,-23,accent+'85',1.5);ellipse(x*1.2,-23,2.2,2.2,'#f5d1ae');}}
 else if(era===2){for(let j=-2;j<=2;j++){let x=j*13;line(x,-14,x+8,-14,'#495c61',1.1);line(x,-15,x+8,-15,'#e5e5cf',.9);}}
 else if(era===3){for(let j=-2;j<=2;j++)ellipse(j*12,-11,1.6,1.6,'#d8b370','#523d35');}
 else{for(let j=-2;j<=2;j++){line(j*12,-3,j*12+4,-12,'#96774d',1.1);line(j*12+1,-3,j*12+5,-12,'#d7b980',.8);}}
 const tr=b.upgrades;if(tr){for(let n=1;n<tr.health;n++)line(-wide-2-n*2,-3,-wide-2-n*2,-17-n*4,mat,2);for(let n=1;n<tr.power;n++)ellipse(wide-5,-18-n*4,2.1,2.1,'#e9bc77',ink);if(tr.speed>1)for(let n=1;n<tr.speed;n++)line(-wide+7+n*3,-10,-wide+10+n*3,-16,'#9ce0e5',1.4);if(tr.respawn>1)for(let n=1;n<tr.respawn;n++)round(5+n*6,-10,4,5,1,'#cfa9dc',ink);}
}
function hqDetail(side,era){if(quality===0)return;const ink='#303c38';
 if(side){for(let i=0;i<8;i++){const x=-52+i*14,y=-12-seeded(i+12)*17;line(x,0,x,y,'#9a799a',2);ellipse(x,y,3,3,'#efd1ae','#583d51');}return;}
 if(era===0){for(let i=0;i<8;i++){let x=-35+i*10;line(x,-4,x*.75,-31,'#cdad783b',1.5);ellipse(x,-6,2,2,'#d0ac6e');}for(let i=0;i<5;i++)line(-42,-58+i*4,39,-58+i*4,'#e1c89565',1);}
 else if(era===1){for(let i=0;i<8;i++){let x=-55+i*15;poly([[x,-2],[x+5,-8],[x+9,-2]],'#c7a879','#665239',1);}line(-59,-72,59,-72,'#f6d9a6',2);for(let i=-2;i<=2;i++){let x=i*18;poly([[x,-70],[x+5,-77],[x+10,-70],[x+5,-64]],'#8d5e45','#ddbc82');}}
 else if(era===2){for(let i=-3;i<=3;i++){let x=i*17;line(x,-4,x,-9,'#cddbcf',2);ellipse(x,-10,2,2,'#98ded6');}}
 else{line(-67,-21,66,-21,'#d8b370',2);for(let i=-4;i<=4;i++)ellipse(i*14,-13,2.4,2.4,'#d3ae6f',ink);}
}
function blendedUnit(u){if(!running||!previousPositions.has(u.id))return u;const x=previousPositions.get(u.id)+(u.x-previousPositions.get(u.id))*Math.max(0,Math.min(1,acc/.05));return {...u,x,_moving:Math.abs(u.x-previousPositions.get(u.id))>.001&&!u.attacking};}
function motion(u,worker,v){const n=artTime(),p=n*(v.moving?Math.max(6,Math.min(15,(u.speed||24)*.30)):3)+(u.phase||0);const cycle=u.attacking?Math.max(0,Math.min(1,1-(u.shot||0)/(u.rate||1))):0;const strike=u.attacking?(.86*Math.exp(-cycle*7)+.14*Math.sin(Math.PI*cycle)):0;return{p,step:v.moving?Math.sin(p):0,lift:v.moving?Math.cos(p):0,hit:strike,bob:v.moving?Math.sin(p*2)*1.4:Math.sin(p)*.55};}
function limb(a,b,c,d,base,shine,w){line(a,b,c,d,'#302c2d',w+2);line(a,b,c,d,base,w);if(quality>0)line(a-.8,b-.7,c-.8,d-.7,shine,Math.max(1,w*.23));}
function seam(x,y,w,ink){for(let i=0;i<Math.floor(w/4);i++)line(x+4*i,y-1,x+4*i+1.5,y+1,ink,.9);}
function woodenStaff(x,y,angle,len,col,edge){ctx.save();ctx.translate(x,y);ctx.rotate(angle);round(-2,-len,4,len+8,1,col,edge);line(-.8,-len+3,-.8,4,'#ecd1a2',1);ctx.restore();}
function equipmentWeapon(t,era,handX,handY,m,tr){const ink='#312d30',wood=era===3?'#987052':'#916642',steel=era===3?'#c8d4d8':era===1?'#d5d1b2':'#c0af8c',gold='#dfb876',rank=tr.power;
 ctx.save();ctx.translate(handX,handY);const reach=m.hit*5;
 if(t==='guard'){ctx.rotate(.40+m.hit*.9);round(-3,-21,5,28,2,wood,ink);if(era===0){ellipse(0,-23,6+rank*1.5,12+rank*1.8,'#9e805a',ink);for(let i=0;i<rank;i++)line(-5,-28+i*4,5,-26+i*4,'#dfc299',1.2);}else{poly([[-4,-17],[-7-rank,-33],[2,-43-rank*3],[9,-32],[5,-17]],steel,ink,1.4);line(1,-17,2,-40-rank*3,'#f1e7c6',1.4);line(-7,-17,9,-17,gold,3);}}
 else if(t==='ranged'){if(era===3){ctx.rotate(-.12-m.hit*.08);round(-16,-7,55+rank*3,9,2,'#435360',ink);round(-15,-6,24,6,2,wood,ink);for(let i=0;i<rank;i++)line(12+i*5,-7,12+i*5,2,gold,1.5);round(36+rank*3,-8,4,11,1,'#25313b',ink);}else if(era===0){line(-2,4,2,-13,wood,4);line(2,-13,-6,-27,wood,4);line(2,-13,12,-28,wood,4);line(-6,-27,-5-reach,-14,'#efe4b9',1.5);line(12,-28,-5-reach,-14,'#efe4b9',1.5);ellipse(-5-reach,-14,3.8,3.8,steel,ink);}else{ctx.beginPath();ctx.moveTo(2,-27);ctx.quadraticCurveTo(28+rank*2,-4,2,22);ctx.strokeStyle=wood;ctx.lineWidth=4;ctx.stroke();line(2,-27,-9-reach,-3,'#e4dcb4',1.2);line(-9-reach,-3,2,22,'#e4dcb4',1.2);line(-10-reach,-3,30+rank*4,-3,steel,2);poly([[37+rank*4,-3],[28+rank*4,-7],[28+rank*4,1]],steel,ink);}}
 else if(t==='lancer'){ctx.rotate(-.10+m.hit*.07);round(-15,-2,60+rank*4,4,1,wood,ink);line(-13,-1,44+rank*4,-1,'#dcc098',1);poly([[57+rank*5,0],[41+rank*4,-6-rank],[44+rank*4,0],[41+rank*4,6+rank]],steel,ink,1.3);}
 else if(t==='runner'){ctx.rotate(-.28+m.hit*.5);poly([[-3,2],[21+rank*3,-11],[25+rank*3,-7],[10,7]],steel,ink,1.5);line(2,0,19+rank*3,-8,'#f3dfb3',1.5);}
 ctx.restore();
}
function detailBiped(u,worker,v){const era=v.era,t=v.type,m=motion(u,worker,v),monkey=era===0,pirate=era===3,heavy=t==='heavy',fast=t==='runner',tr=worker?(u.upgrades||E.gatherTraining(s.sides[0])):E.trainingOf(u),ink='#342e30',fur=monkey?'#8e624a':pirate?'#324b60':'#77604a',light=monkey?'#c39169':pirate?'#718b95':'#b59d79',skin=monkey?'#d2a57f':pirate?'#bc896a':'#b78b65',skinHi='#edc299',cloth=pirate?'#36546e':monkey?'#638657':'#425f57',accent=landscapes[era].accent,metal=pirate?'#c6a46b':monkey?'#b59461':'#d5c19a',sc=worker?.82:heavy?1.24:fast?.90:1;
 const H=monkey?49:65,hip=monkey?-16:-24,shoulder=monkey?-35:-45,head=monkey?-45:-57;startUnit(v,m.bob,heavy?25:17);ctx.scale(sc,sc);
 if(monkey){ctx.beginPath();ctx.moveTo(-8,hip);ctx.bezierCurveTo(-35,hip-3,-29,head-6,-19,head+4);ctx.strokeStyle=ink;ctx.lineWidth=6;ctx.stroke();ctx.strokeStyle=fur;ctx.lineWidth=4;ctx.stroke();}
 // Articulated legs, planted heel/toe and independently raised feet.
 for(const j of [-1,1]){const sx=j*6,kneeX=sx+m.step*j*5,footX=sx+m.step*j*(fast?13:10),footY=-2-Math.max(0,m.lift*j)*5;limb(sx,hip,kneeX,hip*.51,fur,light,monkey?7:6);limb(kneeX,hip*.51,footX,footY,fur,light,monkey?6:5);ellipse(footX+3,footY,monkey?6.5:7,3,monkey?skin:'#423d39',ink);if(tr.speed>1){round(footX-3,footY-7,8,5,1,metal,ink);for(let n=1;n<tr.speed;n++)line(footX-3,footY-6-n,footX+4,footY-6-n,accent,.9);}}
 const lean=fast?5:m.hit*3,bodyW=monkey?12:13;
 // Back arm and tailored torso.
 limb(-8,shoulder,-16,shoulder+11+m.step*3,fur,light,6);ellipse(-16,shoulder+12+m.step*3,4,4,skin,ink);
 if(monkey){ellipse(lean,hip-10,bodyW,17,fur,ink);ellipse(lean+3,hip-11,7,12,skin);}
 else{poly([[-12,shoulder-2],[8+lean,shoulder-3],[15+lean,shoulder+6],[11,hip+2],[-11,hip+2],[-15,shoulder+6]],cloth,ink,1.7);poly([[-10,shoulder+4],[-2,shoulder+6],[2,hip],[ -9,hip]],light);line(-12,hip,11,hip,metal,3);}
 if(!worker){poly([[-10,shoulder+2],[7,shoulder+2],[12,hip-1],[0,hip+2],[-10,hip-1]],tr.health>1?metal:cloth,ink,1.4);for(let j=0;j<tr.health;j++){let y=shoulder+5+j*4;line(-8,y,8,y, j===0?'#f2dfb3':ink,1.2);}line(-8,shoulder+2,10,hip-2,accent,2.5);ellipse(2,hip-2,3.4,3.4,metal,ink);}
 // Distinct brows, nose ridge, ears, teeth and helmet/cap. The head remains visibly era-specific.
 if(monkey){ellipse(-8+lean,head+1,5.8,6.4,fur,ink);ellipse(-8+lean,head+1,3.1,3.8,skin);ellipse(8+lean,head,5,5.7,fur,ink);ellipse(lean,head,12,12,fur,ink);poly([[lean-7,head-7],[lean-3,head-12],[lean+3,head-10],[lean+7,head-6]],light);ellipse(6+lean,head+2,8.6,7.2,skin,ink);ellipse(6+lean,head+4,6.5,4.5,skinHi);line(4+lean,head-5,11+lean,head-5,ink,1.7);ellipse(9+lean,head-3,2.2,2.1,ink);ellipse(13+lean,head+2,1.4,1.4,ink);line(7+lean,head+6,13+lean,head+5,ink,.9);if(quality>0)for(let j=0;j<5;j++)line(lean-9+j*2,head+6,lean-7+j*2,head+8,'#d3af7a95',.8);}
 else{ellipse(lean+2,head,8.8,12,skin,ink);poly([[lean+7,head-5],[lean+13,head+1],[lean+9,head+3],[lean+8,head+8],[lean+3,head+10]],skinHi,ink,1);ellipse(lean+6,head-2,1.7,1.6,ink);line(lean+8,head+6,lean+4,head+6,ink,1);ellipse(lean-5,head+1,2.5,3.4,skinHi,ink);
 if(pirate){poly([[lean-17,head-7],[lean-12,head-18],[lean,head-12],[lean+11,head-18],[lean+16,head-7],[lean,head-3]],'#27394a',ink,1.5);line(lean-14,head-8,lean+13,head-8,metal,2);line(lean-1,head+8,lean+6,head+10,'#64493f',2);}
 else{poly([[lean-10,head-3],[lean-8,head-13],[lean+1,head-18],[lean+11,head-9],[lean+9,head-4]],worker?'#c9b28c':'#967655',ink,1.4);line(lean-9,head-5,lean+10,head-5,accent,2);if(!worker)poly([[lean-5,head-13],[lean-10,head-25],[lean-4,head-23],[lean+2,head-13]],metal,ink,1.2);}}
 if(!worker&&tr.health>2){poly([[lean-13,shoulder-3],[lean-8,shoulder-11],[lean+1,shoulder-8],[lean+3,shoulder+3],[lean-9,shoulder+7]],metal,ink);ellipse(lean-7,shoulder-2,2,2,accent,ink);if(tr.health>=4)line(lean-9,shoulder-9,lean-4,shoulder-15,metal,3);}
 if(worker){round(-24,shoulder+1,16,23,4,'#a88b5b',ink);for(let j=0;j<4;j++)line(-23,shoulder+5+j*5,-10,shoulder+5+j*5,'#e5c894',1.1);line(-24,shoulder+4,-9,hip+4,metal,2);if(u.mode==='back'||paintingPortrait)for(let j=0;j<3;j++)ellipse(-22+j*5,shoulder,5,5,era===0?'#a8bf74':'#d3b27a',ink);}
 const hx=17+lean+m.hit*(t==='lancer'?12:5),hy=shoulder+10-m.hit*(t==='guard'?8:2);limb(8+lean,shoulder,15+lean,shoulder+9,fur,light,7);limb(15+lean,shoulder+9,hx,hy,worker?skin:fur,light,5);ellipse(hx,hy,4.2,4.1,skin,ink);
 if(!worker){equipmentWeapon(t,era,hx,hy,m,tr);if(t==='guard'&&era!==0){poly([[-27,shoulder+1],[-14,shoulder-4],[-8,shoulder+5],[-12,hip+7],[-24,hip+1]],cloth,ink,1.4);line(-25,shoulder+2,-24,hip,metal,2);ellipse(-19,shoulder+10,4,4,metal,ink);}for(let j=1;j<tr.respawn;j++)round(-12-j*2,hip-6,4,7,1,'#be9abb',ink);}
 if(quality>0){seam(-8,hip-1,16,ink);if(!monkey)line(-7,shoulder+8,-4,hip-5,'#e0c29665',1);}
 ctx.restore();finishUnit(u,worker,v,v.y-(H+19)*sc,33*sc);
}
function insectUnit(u,worker,v){const t=v.type,m=motion(u,worker,v),air=v.air,big=t==='heavy'||t==='bomber',fast=t==='runner',long=t==='lancer',ranged=t==='ranged',rank=Math.max(1,u.level||1),growth=E.rivalGrowth(s),carapace=t==='lancer'||t==='bomber'?'#827ba7':t==='heavy'?'#836d67':t==='runner'||t==='glider'?'#7b9270':'#9a748e',rim='#d7b7b1',dark='#3b293d',eye='#ffe2a4',alt=t==='bomber'?126:93;startUnit(v,air?-alt+Math.sin(m.p*.45)*4:m.bob,big?30:21);ctx.scale(-1,1);
 if(air){const w=big?36:30,flap=Math.sin(m.p)*9;for(const j of [-1,1]){poly([[0,-13],[j*(w*.75),-44+flap*j],[j*(w+9),-22+flap*j],[j*w,3],[j*9,5]],big?'#9e8cb3':'#c0b79a',dark,1.6);for(let k=0;k<3;k++)line(j*5,-10,j*(w-1-k*3),-29+flap*j+k*9,'#e9d9bb85',1);}}
 const baseY=air?-4:big?-31:fast?-15:long?-29:-21,rx=big?29:fast?25:long?17:18,ry=big?28:fast?11:long?21:15;
 if(!air){const legs=fast?4:3;for(let j=0;j<legs;j++){let x=-rx+7+j*(rx*2-12)/(legs-1),z=Math.sin(m.p+j*2.1)*7,ky=baseY+ry*.2;for(const side of [-1,1]){const hx=x+side*6+z*side,fy=side===-1?-4:0;limb(x,ky,hx,ky+11,dark,carapace,3.7);limb(hx,ky+11,hx+z*.45+5,fy,dark,rim,2.5);ellipse(hx,ky+11,2.5,2.5,carapace,dark);}}}
 for(let j=0;j<(fast?4:3);j++){let x=-rx+j*rx*.43-3,y=baseY+Math.sin(j)*2;ellipse(x,y,rx*.50,ry*(.85-j*.06),carapace,dark);line(x-rx*.15,y-ry*.72,x+rx*.2,y-ry*.70,rim,1.4);}
 ellipse(3,baseY-1,rx*.73,ry,carapace,dark);poly([[-rx*.9,baseY-ry*.50],[-rx*.45,baseY-ry-6],[5,baseY-ry-4],[rx*.72,baseY-ry*.45],[rx*.35,baseY+1],[-rx*.5,baseY+2]],carapace,dark,1.8);
 for(let j=0;j<3+Math.floor(growth*2);j++){let x=-rx*.7+j*rx*.33;poly([[x-4,baseY-ry*.62],[x,baseY-ry-4-rank*2],[x+6,baseY-ry*.61]],rank>1?'#c0a5c5':carapace,dark,1.1);line(x-1,baseY-ry*.85,x+3,baseY-ry*.66,rim,1);}
 ellipse(rx*.77,baseY-3,big?15:10,big?14:10,dark,carapace);ellipse(rx*.96,baseY-6,big?6.5:4.7,big?5:4,eye,dark);ellipse(rx*.99,baseY-7,1.8,1.8,'#fff6d3');line(rx*.79,baseY-10,rx*.65,baseY-21,dark,2);line(rx*.95,baseY-13,rx*1.1,baseY-24,dark,2);
 if(worker){ellipse(-rx*.8,baseY-9,9,10,'#d7bb78',dark);if(u.mode==='back')ellipse(-rx*.8,baseY-14,5,5,eye);}
 else if(ranged){poly([[rx*.9,baseY-8],[rx+19,baseY-11],[rx+22+m.hit*6,baseY-3],[rx+15,baseY+6],[rx*.9,baseY+4]],carapace,dark,1.6);ellipse(rx+19+m.hit*6,baseY-3,4.4,4.1,eye,dark);}
 else if(long){limb(rx*.8,baseY+1,rx+23,baseY-9,dark,rim,5);poly([[rx+19,baseY-13],[rx+46+m.hit*8,baseY-14],[rx+39,baseY-6],[rx+25,baseY-2]],'#c7b2c4',dark,1.7);}
 else if(t==='bomber'){ellipse(0,baseY+19,15,10,'#c7a383',dark);for(let j=-1;j<=1;j++)ellipse(j*6,baseY+20,3,4,eye,dark);}
 else if(!air){for(const j of [-1,1]){const xx=rx+12+m.hit*8-j*5,yy=baseY+5+j*7;poly([[rx*.8,baseY+j*5],[xx,yy-8],[xx+10,yy],[xx+3,yy+2],[xx-5,yy-2],[rx*.85,baseY+7+j*5]],big?'#bc9991':'#a88eac',dark,1.7);}}
 if(quality>0)for(let j=0;j<5;j++){const x=-rx*.9+j*rx*.4,y=baseY-ry*.33;ellipse(x,y,1.6,2.2,rim);line(x-2,y+4,x+2,y+6,'#4b374b',.8);}
 ctx.restore();finishUnit(u,worker,v,v.y-(air?alt+53:big?79:long?64:46),big?49:36);
}
function giantDetail(u,v){const m=motion(u,false,v),t=E.trainingOf(u);ctx.save();ctx.translate(v.x,v.y+m.bob);const bronze='#e2c080',ink='#363b37';if(v.era===0){for(let j=0;j<11;j++){let x=-26+j*3,y=-86+Math.abs(j-5)*2;line(x,y,x-3,y+6,'#ccba9980',1.2);}for(let j=0;j<5;j++)line(-16+j*5,-66,-14+j*5,-58,'#e4ccb074',1.1);ellipse(17,-101,2,1.6,'#f0ca91');line(28,-87,37,-86,'#493d32',1.5);for(let j=1;j<t.health;j++)round(-27-j*3,-58+j*2,8,13,2,bronze,ink);}
 else if(v.era===1){for(let j=0;j<13;j++){let x=-39+j*6,y=-70+Math.sin(j)*4;line(x,y,x-3,y+12,'#c8a47580',1.4);}for(let j=0;j<5;j++)poly([[-26+j*10,-68],[-22+j*10,-73],[-18+j*10,-68],[-22+j*10,-63]],bronze,ink,.7);line(46,-64,57,-66,'#eacaa6',1.5);}
 else if(v.era===2){for(let j=0;j<5;j++){let x=-26+j*11;line(x,-86,x+6,-74,'#d2dfd1',1.6);line(x+6,-74,x+4,-67,'#4c706c',1.3);}for(let j=0;j<3;j++)poly([[-13+j*10,-46],[-9+j*10,-51],[-5+j*10,-46],[-9+j*10,-42]],'#8bd7cb',ink);}
 else{for(let j=0;j<12;j++)ellipse(-51+j*9,-34,1.8,1.8,bronze,ink);for(let j=0;j<5;j++)line(-32+j*13,-79,-32+j*13,-66,'#d6b87b',1.4);line(-17,-105,21,-105,'#dce5d9',2);}
 ctx.restore();}
function drawBattleUnit(u,worker=false){if(!paintingPortrait&&paint.fighter(u,worker))return;const e=worker?s.sides[u.side].era:u.era,v=unitPose(u,worker),lv=worker?(u.level||E.gatherLevel(s.sides[u.side])):Math.max(1,Math.min(u.side===0?5:3,u.level||1)),size=1+.10*(lv-1),reverse=!paintingPortrait&&worker&&u.mode==='back',m=motion(u,worker,v);const prev=materialMode;materialMode=true;ctx.save();ctx.translate(v.x,v.y);ctx.scale(size*(reverse?-1:1),size);ctx.translate(-v.x,-v.y);
 if(!paintingPortrait&&u.attacking&&m.hit>0){const sign=u.side===0?1:-1;ctx.translate(sign*m.hit*(u.type==='heavy'?1.5:2.7),0);}
 if(!paintingPortrait&&s.effects.some(f=>f.side!==u.side&&!f.targetTower&&Math.abs(f.x-u.x)<6&&f.life/f.total>.78)){ctx.translate(u.side===0?-2.5:2.5,0);}
 troopUpgradeGear(u,worker,v,lv);
 if(u.side===1)insectUnit(u,worker,v);
 else if(e===4){if(u.type==='giant')drawRenGiant(u,v);else drawRenUnit(u,worker);}
 else if(u.type==='giant'){drawGiantUnit(u);if(quality>0)giantDetail(u,v);}
 else if(e===0&&!v.air||e===1&&!v.air&&(worker||['guard','ranged','lancer'].includes(u.type))||e===3&&!v.air&&['guard','ranged'].includes(u.type))detailBiped(u,worker,v);
 else {if(v.air){const alt=u.type==='bomber'?126:93;ctx.translate(v.x,v.y-alt);ctx.rotate(Math.sin(m.p*.42)*.035);ctx.translate(-v.x,-v.y+alt);}[drawCanopyUnit,drawClanUnit,drawStoneUnit,drawPirateUnit][e]?.(u,worker);}
 troopTrainingMarks(u,worker,v);ctx.restore();materialMode=prev;}
function portraitMarkup(era,role,level,tracks){const painted=paint.portrait(era,role,level,tracks);if(painted)return painted;if(!role)return '';const tr=tracks||Object.fromEntries(E.UPGRADE_TRACKS.map(k=>[k,level])),key=[era,role,level,...E.UPGRADE_TRACKS.map(k=>tr[k])].join(':');if(!portraitCache.has(key)){const c=makeSurface(192,156);if(!c)return '<span class="unit-portrait portrait-fallback" aria-hidden="true">◆</span>';const oldPortrait=paintingPortrait,oldQuality=quality,oldClock=visualClock;try{paintingPortrait=true;quality=2;visualClock=0;withSurface(c,()=>{const p=landscapes[era],air=E.isAir(role),giant=role==='giant',worker=role==='worker',u={id:-1,x:0,side:0,era,type:role,hp:100,maxHp:100,phase:.87,level,upgrades:tr,mode:'back',wait:1,attacking:false};ctx.fillStyle=grad(0,0,192,156,['#24333a','#17222a','#10171d']);ctx.fillRect(0,0,192,156);ellipse(96,79,61,61,p.accent+'14',p.accent+'50');ellipse(96,79,50,50,'#40515a18');const sc=giant?.83:air?1.18:role==='lancer'?1.13:1.42;ctx.translate(role==='lancer'?78:93,giant?142:air?103:139);ctx.scale(sc,sc);ctx.translate(0,-(worker?278:338)+(air?(role==='bomber'?126:93):0));drawBattleUnit(u,worker);});remember(portraitCache,key,c.toDataURL('image/png'),64);}catch{return '<span class="unit-portrait portrait-fallback" aria-hidden="true">◆</span>';}finally{paintingPortrait=oldPortrait;quality=oldQuality;visualClock=oldClock;}}
 return '<img class="unit-portrait" alt="" draggable="false" src="'+portraitCache.get(key)+'">';}
function drawEvolution(){const p=s.sides[0];if(transitionFrom<0||transitionElapsed>=2.5)return;const t=transitionElapsed/2.5,alpha=Math.sin(Math.PI*Math.min(1,t));ctx.setTransform(dpr,0,0,dpr,0,0);const x=(E.baseX(0)-camera)*scale,y=offsetY+230*scale;if(x>=-100&&x<=width+100){ctx.globalAlpha=alpha*.67;for(let j=0;j<3;j++){const r=(25+t*115+j*16)*scale;ctx.beginPath();ctx.ellipse(x,y,r,r*.48,0,0,Math.PI*2);ctx.strokeStyle=landscapes[p.era].accent;ctx.lineWidth=2;ctx.stroke();}ctx.globalAlpha=1;}ctx.globalAlpha=alpha*.15;ctx.fillStyle=landscapes[p.era].accent;ctx.fillRect(0,0,width,height);ctx.globalAlpha=1;ctx.font='800 14px system-ui';ctx.textAlign='center';round(width/2-99,Math.max(8,height*.17),198,44,7,'#17232ddc',landscapes[p.era].accent);ctx.fillStyle='#f6e8cd';ctx.fillText('ERA '+rom[p.era]+' · '+E.ERA_NAMES[p.era].toUpperCase(),width/2,Math.max(8,height*.17)+19);ctx.font='11px system-ui';ctx.fillText('Settlement transformed',width/2,Math.max(8,height*.17)+34);}
let prevVisualNow=null;
function updateVisualClock(now,dt){if(lastEra!==s.sides[0].era){if(lastEra>=0&&mode==='battle'){transitionFrom=lastEra;transitionElapsed=0;}lastEra=s.sides[0].era;}if(transitionFrom>=0){transitionElapsed+=dt;if(transitionElapsed>=2.5)transitionFrom=-1;}
 visualClock=running?Math.max(0,s.time-.05+acc):s.time;
 if(prevVisualNow!==null&&graphics==='Auto'&&mode==='battle'){let real=now-prevVisualNow;if(real>0&&real<180){recentFrame=recentFrame*.96+real*.04;qualityTimer+=real/1000;if(qualityTimer>=4&&recentFrame>25&&quality>0){quality--;qualityTimer=0;resize();}else if(qualityTimer>=14&&recentFrame<17.4&&quality<2){quality++;qualityTimer=0;resize();}else if(qualityTimer>18)qualityTimer=0;}}prevVisualNow=now;}

// The delivery lane passes behind the player HQ. Keep the turn and unload
// inside its footprint, regardless of era, zoom or the artwork available.
function deliveryLaneEnd(){
 // Change layers in open ground, not midway across a nearby turret.
 let edge=E.baseX(0)+170;
 for(const m of s.sides[0].mounts.filter(m=>m&&m.hp>0).sort((a,b)=>a.x-b.x)){
  if(m.x>edge+110)break;
  edge=Math.max(edge,m.x+110);
 }
 return edge;
}
function drawGatherers(homeLane,edge){
 for(const w of s.workers){
  if(w.x<=camera-80||w.x>=camera+view+80)continue;
  const atHome=w.side===0&&w.x<edge;
  if(atHome!==homeLane)continue;
  const worker=blendedUnit(w);
  // Occlude the last few steps even through transparent windows or doorways.
  if(atHome&&worker.x<=E.baseX(0)+8)continue;
  drawBattleUnit(worker,true);
 }
}
function world(groundCached){ctx.save();ctx.translate(-camera*scale,offsetY);ctx.scale(scale,scale);
 if(!groundCached)drawTerrain();
 if(pendingTurret){const b=E.turretBounds(0);ctx.fillStyle='#7cf2a647';ctx.fillRect(b.min,223,b.max-b.min,145);ctx.strokeStyle='#d1ffc3';ctx.lineWidth=3;ctx.setLineDash([10,7]);ctx.strokeRect(b.min,223,b.max-b.min,145);ctx.setLineDash([]);nameplate('TURRET ZONE · NEAREST 35%',(b.min+b.max)/2,155,'#e2ffd2','#27563fdc',11);for(const m of s.sides[0].mounts)if(m){ctx.fillStyle='#e9786950';ctx.fillRect(m.x-E.TURRET_GAP,223,E.TURRET_GAP*2,145);}}
 const deliveryEnd=deliveryLaneEnd();
 for(let i=0;i<2;i++){
  for(let j=0;j<3;j++)drawGrove(i,j);
  const buildings=s.sides[i].buildings;
  for(let j=0;j<buildings.length;j++)if((j<E.PLOTS||buildings[j])&&!E.slotRow(j))architecture(()=>drawBuilding(i,j,buildings[j]));
  if(i===0)drawGatherers(true,deliveryEnd);
  architecture(()=>drawEvolvingHQ(i));
  for(let j=0;j<buildings.length;j++)if((j<E.PLOTS||buildings[j])&&E.slotRow(j))architecture(()=>drawBuilding(i,j,buildings[j]));
 }
 for(let i=0;i<2;i++)s.sides[i].mounts.forEach((m,j)=>architecture(()=>drawFieldTurret(i,j,m)));
 drawGatherers(false,deliveryEnd);
 for(const u of [...s.units].sort((a,b)=>a.lane-b.lane))if(u.x>camera-(u.type==='giant'?150:100)&&u.x<camera+view+(u.type==='giant'?150:100))drawBattleUnit(blendedUnit(u));
 paintEffects();
 ctx.restore();
}
function drawMini(){if(paint.miniMap())return;mctx.clearRect(0,0,320,42);mctx.fillStyle='#314b39';mctx.fillRect(4,8,312,28);mctx.fillStyle='#a49a60';mctx.fillRect(4,25,312,7);let sx=x=>4+x/E.W*312;if(pendingTurret){const b=E.turretBounds(0);mctx.fillStyle='#83e9a071';mctx.fillRect(sx(b.min),8,sx(b.max)-sx(b.min),28);}for(let i=0;i<2;i++)for(const m of s.sides[i].mounts)if(m&&m.hp>0){mctx.fillStyle=clans[i].main;mctx.fillRect(sx(m.x)-2,12,4,11);}for(const u of s.units){mctx.fillStyle=clans[u.side].main;mctx.fillRect(sx(u.x),19+(u.lane??0)*3,2,3)}for(let i=0;i<2;i++){mctx.fillStyle=clans[i].main;mctx.fillRect(sx(E.baseX(i))-3,11,7,20);}mctx.strokeStyle='#f7e4af';mctx.lineWidth=1.6;mctx.strokeRect(sx(camera),4,Math.min(312,view/E.W*312),34)}
function draw(){const cached=paint.environment();if(!cached)background();atmosphericMotion();world(cached);drawEvolution();if(frame%3===0||pointers.size||pendingTurret)drawMini();}
function loop(now){const dt=Math.min(.10,(now-lastTime)/1000);lastTime=now;if(running&&!paused&&!s.result){acc+=dt*speed;while(acc>=.05){previousPositions.clear();for(const u of s.units)previousPositions.set(u.id,u.x);for(const w of s.workers)previousPositions.set(w.id,w.x);E.step(s,.05);acc-=.05;}autosave+=dt;if(autosave>=15){autosave=0;save();}if(s.result)gameEnd();}
 updateVisualClock(now,dt);uiTimer+=dt;if(uiTimer>=.65){uiTimer=0;updateUI();if(openPanel&&!panelHold)renderPanel();}if(toastUntil&&now>toastUntil){$('status').classList.remove('show');toastUntil=0;}if(mode!=='intro'||!hasBattleFrame){draw();hasBattleFrame=true;}frame++;requestAnimationFrame(loop);}
refreshTitle();updateUI();draw();window.__emberwakeReady=true;requestAnimationFrame(loop);
if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js?v=066',{updateViaCache:'none'}).catch(()=>{});
})();
