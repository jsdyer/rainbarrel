import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compare, complete, readSettings, weatherLink, csv, simulate} from '../web/model.mjs';
const data = JSON.parse(readFileSync(new URL('../web/rain-2026-12-18.json',import.meta.url)));
const defs = data.defaults;
const get = id => data.stations.find(s=>s.id===id).months[defs.month];

test('July 2025 comparison reproduces daily rainfall, trace dates, spills and water supplied',()=>{
  const langley=compare(get(defs.a),defs);
  const halifax=compare(get(defs.b),defs);
  assert.deepEqual([langley.one.rain,langley.one.used,langley.two.used,langley.extra],[20.8,268,468,200]);
  assert.deepEqual(langley.one.rows[7],{day:8,mm:12.8,inflow:512,spilled:312,used:20,left:180});
  assert.deepEqual(halifax.one.rows.filter(r=>r.mm==='T').map(r=>r.day),[4,6,11]);
  assert.deepEqual([halifax.one.rain,halifax.one.used,halifax.two.used,halifax.extra],[30.6,600,600,0]);
  assert.equal(compare(get(defs.b),{...defs,draw:25}).extra,47);
});

test('all station-months preserve daily mass balance at three operating points',()=>{
  let count = 0;
  for (const station of data.stations) for (const [month,days] of Object.entries(station.months)) {
    assert.equal(days.length,new Date(Date.UTC(...month.split('-').map(Number),0)).getUTCDate());
    if (!complete(days)) {
      assert.ok(days.includes(null));
      assert.equal(compare(days,defs),null);
      continue;
    }
    count++;
    for (const setup of [defs,{roof:79,draw:13,rate:67,capacity:77},{roof:500,draw:250,rate:100,capacity:2000}]) {
      const {one,two,extra}=compare(days,setup);
      assert.ok(extra >= 0);
      for (const tank of [one,two]) {
        let left=0;
        for (const r of tank.rows) {
          assert.ok(Math.abs(left+r.inflow-r.used-r.spilled-r.left) < 1e-7);
          assert.ok(r.left>=0 && r.left<=tank.capacity && r.used<=setup.draw);
          left=r.left;
        }
        assert.ok(Math.abs(tank.input-tank.used-tank.spilled-tank.left)<1e-7);
      }
    }
  }
  assert.equal(count,254);
});

test('gaps and invalid values are never dry days',()=>{
  for (const v of [null,'',-0.1,NaN,undefined,Infinity]) assert.throws(()=>simulate([0,v],defs));
  assert.throws(()=>simulate([2],{...defs,rate:101}));
  assert.equal(compare([0,0,'T'],defs).two.used,0);
});

test('share links clamp unknown controls and accept a new station',()=>{
  const next = {...data,stations:[...data.stations,{id:'TEST123',months:data.stations[0].months}]};
  assert.deepEqual(readSettings(next,'#a=TEST123&month=__proto__&roof=-5&day=100&rate=999&draw=25'),{...defs,a:'TEST123',draw:25});
  assert.equal(new URL(weatherLink(defs,31)).searchParams.get('through'),'2025-07-31');
  const parsed=readSettings(data,'#a='+defs.b);
  assert.notEqual(parsed.a,parsed.b);
});

test('CSV preserves dates, flags, IDs and both capacities',()=>{
  const rows=csv([{station:{id:defs.b},result:compare(get(defs.b),defs)}],defs,data.retrieved).split('\r\n');
  assert.equal(rows.length,64);
  assert.match(rows[4],/8202251,2025-07-04,0,T,50,80,20,200,/);
  assert.match(rows[62],/2025-07-31,0.9,,50,80,20,400,/);
});
