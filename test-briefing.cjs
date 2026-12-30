'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const E = require('./engine');
const source = fs.readFileSync('game.js', 'utf8');
const start = source.indexOf('function eraBrief(');
const end = source.indexOf('function briefMarkup(',start);
assert(start > 0 && end > start);
const brief = vm.runInNewContext(source.slice(start,end)+'\neraBrief',{E});
for (let era=0;era<E.PLAYABLE_ERAS;era++) {
 const s=E.create('Normal',1234),p=s.sides[0];
 p.era=era;
 const cost=E.eraRequirement(era);
 if(!cost){
  assert.equal(brief(s).goals.length,0);
  assert.equal(brief(s).ready,false);
  assert.match(brief(s).advice,/headquarters/);
  continue;
 }
 p.supply=cost.supply-0.1;
 p.research=cost.research-1.5;
 p.kills=cost.kills-3;
 const exact=E.snapshot(s);
 const report=brief(s);
 assert.equal(E.snapshot(s),exact);
 assert.equal(report.ready,false);
 assert.deepEqual(Array.from(report.goals,g=>g.left),[1,2,3]);
 assert(report.goal.includes(E.ERA_NAMES[era+1]));
 Object.assign(p,cost);
 assert.equal(brief(s).ready,true);
 p.transition=2.7;
 assert.equal(brief(s).ready,false);
 assert.match(brief(s).advice,/3s/);
 p.transition=0;
 p.research=0;
 assert.match(brief(s).advice,/research/);
 p.research=cost.research+10;
 p.supply=0;
 assert.match(brief(s).advice,/foragers/);
 assert.equal(brief(s).goals[1].left,0);
}
console.log('PASS briefing: exact costs, rounding, no mutation, retooling, final HQ');
