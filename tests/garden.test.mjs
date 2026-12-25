import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {compare,complete} from '../web/model.mjs';
import {bonus,coverage,deck,drySpell,firstExtra,game,winner} from '../web/garden-model.mjs';

const data=JSON.parse(readFileSync(new URL('../web/rain-2026-12-18.json',import.meta.url)));
const {defaults}=data;
const days=id=>data.stations.find(station=>station.id===id).months[defaults.month];

test('July replay credits full draws and finds the first extra evening',()=>{
  const a=compare(days('1102912'),defaults), b=compare(days('8202251'),defaults);
  assert.deepEqual([a.one.full,a.two.full,a.one.used,a.two.used,bonus(a)],[13,23,268,468,10]);
  assert.deepEqual([b.one.full,b.two.full,b.one.used,b.two.used,bonus(b)],[30,30,600,600,0]);
  assert.equal(winner(a,b),'A');
  assert.equal(winner(b,a),'B');
  assert.equal(winner(a,a),'tie');
  assert.equal(firstExtra(a,20).day,19);
  assert.equal(firstExtra(b,20),undefined);
  assert.equal(drySpell(days('1102912')).length,11);
  assert.equal(drySpell(days('8202251')).length,8);
  assert.deepEqual(drySpell([0,'T',0,.1,0]),{start:1,length:3});
  assert.deepEqual(drySpell([.1,0,1,0,0]),{start:4,length:2});
});

test('partial days are distinct from full and empty, even near the rounding threshold',()=>{
  assert.equal(coverage({used:19.999},20),'some');
  assert.equal(coverage({used:20},20),'enough');
  assert.equal(coverage({used:0},20),'empty');
  for (const station of data.stations) for (const month of Object.values(station.months)) {
    const result=compare(month,defaults);
    if (!result) continue;
    const count=result.two.rows.filter((r,i)=>r.used===defaults.draw && result.one.rows[i].used<defaults.draw);
    assert.equal(count.length,bonus(result));
    assert.equal(count[0],firstExtra(result,defaults.draw));
  }
});

test('rounds use distinct complete stations in different months',()=>{
  const hands=deck(data,()=>0);
  assert.equal(hands.length,game.rounds);
  assert.equal(new Set(hands.map(h=>h.month)).size,hands.length);
  for (const {a,b,month} of hands) {
    assert.notEqual(a,b);
    for (const id of [a,b]) assert.ok(complete(data.stations.find(s=>s.id===id).months[month]));
  }
});

test('a new station unlocks a previously incomplete month, including trace rain',()=>{
  const sample={stations:[
    {id:'A',months:{'2029-08':[1,2],'2029-09':[0,null]}},
    {id:'B',months:{'2029-08':[null,2],'2029-09':[null,2]}}
  ]};
  assert.deepEqual(deck(sample),[]);
  sample.stations.push({id:'New',months:{'2029-08':['T',0],'2029-09':[2,3]}});
  assert.deepEqual(deck(sample,()=>0),[{a:'A',b:'New',month:'2029-08',day:1}]);
});
