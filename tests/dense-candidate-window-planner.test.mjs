import test from 'node:test';
import assert from 'node:assert/strict';
import { planDenseCandidateWindows } from '../src/vision/denseCandidateWindowPlanner.mjs';

const candidate=(id,timestampSeconds,basis='actual')=>({candidateId:id,timestampSeconds,timestampBasis:basis});
test('plans bounded pre/post windows around candidate timestamps',()=>{
 const [w]=planDenseCandidateWindows([candidate('c1',5)],{durationMs:10000});
 assert.equal(w.startMs,4300);
 assert.equal(w.endMs,5900);
 assert.equal(w.intervalMs,100);
 assert.equal(w.maxFrames,16);
});
test('merges overlapping windows and retains every candidate reference',()=>{
 const windows=planDenseCandidateWindows([candidate('a',5),candidate('b',5.5)],{durationMs:10000});
 assert.equal(windows.length,1);
 assert.deepEqual(windows[0].candidateIds,['a','b']);
});
test('clips windows to video boundaries and labels requested timestamp provenance',()=>{
 const [w]=planDenseCandidateWindows([candidate('start',0,'requested')],{durationMs:5000});
 assert.equal(w.startMs,0);
 assert.equal(w.sourceTimestampBases[0],'requested');
});
test('enforces window count and frame budgets',()=>{
 const windows=planDenseCandidateWindows(Array.from({length:20},(_,i)=>candidate(String(i),i*3)),{
  durationMs:100000,maxWindows:2,maxFramesPerWindow:8
 });
 assert.equal(windows.length,2);
 assert.ok(windows.every(w=>w.maxFrames<=8));
});
test('rejects invalid candidates and unsafe budgets',()=>{
 assert.throws(()=>planDenseCandidateWindows([candidate('bad',-1)],{durationMs:10000}),/INVALID_DENSE_WINDOW_CANDIDATE/);
 assert.throws(()=>planDenseCandidateWindows([],{durationMs:10000,maxFramesPerWindow:99}),/INVALID_DENSE_WINDOW_OPTIONS/);
});
