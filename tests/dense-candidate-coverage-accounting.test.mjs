import test from 'node:test';
import assert from 'node:assert/strict';
import { findUnplannedDenseCandidateIds, planDenseCandidateWindows } from '../src/vision/denseCandidateWindowPlanner.mjs';

const candidate=(id,timestampSeconds,basis='actual')=>({candidateId:id,timestampSeconds,timestampBasis:basis});

test('reports candidate windows omitted by the configured window budget',()=>{
 const candidates=[candidate('a',1),candidate('b',5),candidate('c',9)];
 const plans=planDenseCandidateWindows(candidates,{durationMs:12000,maxWindows:2});
 assert.deepEqual(plans.flatMap(plan=>plan.candidateIds),['a','b']);
 assert.deepEqual(findUnplannedDenseCandidateIds(candidates,plans),['c']);
});

test('reports all candidates as unscanned when the planner returns no windows',()=>{
 const candidates=[candidate('a',1),candidate('b',5)];
 assert.deepEqual(findUnplannedDenseCandidateIds(candidates,[]),['a','b']);
});

test('returns no omitted candidates when all planned windows fit the budget',()=>{
 const candidates=[candidate('a',1),candidate('b',1.5),candidate('c',8)];
 const plans=planDenseCandidateWindows(candidates,{durationMs:12000,maxWindows:4});
 assert.deepEqual(findUnplannedDenseCandidateIds(candidates,plans),[]);
});

test('rejects malformed coverage inputs',()=>{
 assert.throws(()=>findUnplannedDenseCandidateIds(null,[]),/DENSE_COVERAGE_INPUTS_MUST_BE_ARRAYS/);
 assert.throws(()=>findUnplannedDenseCandidateIds([],null),/DENSE_COVERAGE_INPUTS_MUST_BE_ARRAYS/);
});
