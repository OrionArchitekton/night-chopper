import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { buildEscarpment } from '../src/ember-escarpment.js';

function collect(distant) {
  const records=[];
  buildEscarpment({quad:(color,a,b,c,d,style)=>records.push({color,style,vertices:[a,b,c,a,c,d]})},distant);
  const points=records.flatMap(r=>r.vertices);
  return {records,points,triangleCount:records.length*2};
}
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

test('Ember backdrop revision preserves the entire accepted near cliff and the distant horizontal footprint',()=>{
  const near=collect(false),far=collect(true);
  // Golden geometry from8c6cf22: the near cliff/town approach is deliberately
  // outside this background-only revision. Include colours/material routing.
  assert.equal(hash(near.records),'02e5e967312681963b2feb6f929d406c4240793ebf2df4e5df09d48559ede590');
  assert.equal(near.triangleCount,11040);
  assert.equal(hash(far.points.flatMap(p=>[p[0],p[2]])),'074e1258ec7fdea9d5b57709aee770313624f1d51026ebbd2ada7fdeb1ef6637');
  assert.equal(far.triangleCount,2640,'retain the existing terrain batch and triangle budget');
});

test('Ember distant mesa shoulders retain connected relief beyond the flight boundary without giant peaks',()=>{
  const {points,records}=collect(true);
  assert.ok(points.every(p=>p.every(Number.isFinite)));
  assert.ok(points.every(p=>p[2]<-180),'all revised vertices remain beyond the north flight boundary');
  const heights=points.map(p=>p[1]),top=Math.max(...heights);
  assert.ok(top>75&&top<85,'the outer range keeps real relief without the previous138m pyramid skyline');
  assert.ok(Math.min(...heights)<-14,'range retains its original low feet');
  assert.ok(records.every(r=>r.style==='sandstone'),'retain the authored rock response and welded normal pipeline');
  const unique=new Set(points.map(p=>p.map(n=>n.toFixed(5)).join(',')));
  assert.equal(unique.size,1452,'adjacent rows remain a single connected sampled surface');
});
