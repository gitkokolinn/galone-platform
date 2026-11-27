import test from 'node:test';
import assert from 'node:assert/strict';
import {readSavedFilters,saveFilters,restoreFilters,removeSavedFilters} from '../admin/src/owner/savedFilters.js';
test('saved audiences follow Myanmar days, discard snapshots and replace unrelated filters',()=>{
 const data=new Map();globalThis.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const now=new Date('2026-11-27T20:00:00Z'),later=new Date('2026-11-28T20:00:00Z');
 const[row]=saveFilters(7,'မနေ့က ရှုံးသူ',{from:'2026-11-27',to:'2026-11-27',win_state:'lost',net_min:-15000,net_max:-5000,page:3,as_of:now.toISOString(),owner:'1'},now);
 assert.equal(row.period,'yesterday');assert.deepEqual(restoreFilters(row,later),{win_state:'lost',net_min:'-15000',net_max:'-5000',from:'2026-11-28',to:'2026-11-28'});assert.equal(readSavedFilters(8).length,0);
 const fixed=saveFilters(7,'သတ်မှတ်ရက်',{from:'2026-11-01',to:'2026-11-02',q:'မြန်မာ'},now)[1];assert.equal(fixed.period,'fixed');assert.equal(restoreFilters(fixed,later).from,'2026-11-01');assert.equal(removeSavedFilters(7,row.id).length,1);
 data.set('galone:owner-filters:v1:7','[null]');assert.throws(()=>readSavedFilters(7));
});
