const {test}=require('node:test'); const assert=require('node:assert/strict');
const {planCensus}=require('./census-plan.cjs');
test('deduplicates without losing conflicting records and never fabricates missing identity',()=>{
 const base={B:'8',C:'Persona',D:'Casa',E:'Juanoy Alto',F:'00123',G:'3001234567'};
 const p=planCensus([{...base,row:1},{...base,row:2},{...base,B:'9',F:undefined,row:3},
  {...base,B:'10',F:'456',row:4},{...base,B:'10',F:'789',row:5}]);
 assert.equal(p.records.length,2);assert.equal(p.records[0].documentNumber,'00123');assert.equal(p.records[0].activate,true);
 assert.equal(p.records[1].documentNumber,null);assert.equal(p.records[1].activate,false);
 assert.equal(p.conflicts.length,1);assert.deepEqual(p.duplicates,[[1,2]]);
});
test('invalid mobile does not enable login; duplicate document aborts',()=>{
 assert.equal(planCensus([{row:1,B:'1',C:'Name',F:'123',G:'7315691'}]).records[0].activate,false);
 assert.throws(()=>planCensus([{row:1,B:'1',C:'Name',F:'123'},{row:2,B:'2',C:'Other',F:'123'}]),/Duplicate identification/);
});
