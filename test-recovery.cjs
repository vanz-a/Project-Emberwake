'use strict';
// SOE-001. Exercise the game's real checkpoint and resume functions with disposable storage.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const E = require('./engine');
const src = fs.readFileSync('game.js', 'utf8');
function section(from, to) {
  const start = src.indexOf(from), end = src.indexOf(to, start);
  assert(start >= 0 && end > start, from);
  return src.slice(start, end);
}
const code = [
  section('const KEYS=', 'let width='),
  section('function loadSave(', 'function stats('),
  section('function startBattle(', 'function title('),
  '({loadSave,save,startBattle,KEYS})'
].join('\n');
const values = new Map();
const noop = () => {};
const env = {
  E, performance, localStorage: {
    getItem: k => values.get(k) ?? null,
    setItem: (k,v) => values.set(k,v),
    removeItem: k => values.delete(k)
  },
  paint:{resetMotion:noop,load:noop}, previousPositions:new Map(),
  $: () => ({classList:{remove:noop}}), cancelPlacement:noop,
  recalc:noop, moveCamera:noop, renderPanel:noop,
  updateUI:()=>{assert(Array.isArray(env.current().events))}
};
const api = vm.runInContext(code, vm.createContext(env));
env.current = vm.runInContext('()=>s', env);
const {main,backup} = api.KEYS;
const state = E.create('Normal',1234);
function advance(){for(let i=0;i<300;i++) E.step(state,.05)}
advance();
const good = E.snapshot(state);
advance();
const healthy = E.snapshot(state);
for(const events of [undefined, null, {}, [null], [{side:0,message:42}]]){
  values.set(backup, good);
  values.set(main, JSON.stringify({...state,events}));
  const recovered = api.loadSave();
  assert.deepEqual({...recovered,events:[]},{...JSON.parse(healthy),events:[]});
  assert.deepEqual(recovered.events, []);
  api.startBattle(recovered);
  assert.equal(values.get(backup),good,'repair must not displace good fallback');
  assert.deepEqual(JSON.parse(values.get(main)).events,[]);
  for(let i=0;i<2;i++){
    E.step(env.current(),.05);
    assert(api.save());
    for(const k of [main,backup])assert(Array.isArray(JSON.parse(values.get(k)).events));
    api.startBattle(api.loadSave());
  }
}
values.set(main,'{');
values.set(backup,good);
assert.equal(api.loadSave().time,JSON.parse(good).time);
values.set(main,healthy);
const valid=api.loadSave();
assert.deepEqual(valid.events,state.events);
env.updateUI=()=>{throw Error('interrupted resume')};
assert.throws(()=>api.startBattle(valid),/interrupted resume/);
E.step(valid,.05);
assert.equal(api.save(),false);
assert.equal(values.get(main),healthy);
assert.equal(values.get(backup),good);
console.log('PASS SOE-001: event recovery, rotation, two reloads, JSON fallback, interrupted resume');
