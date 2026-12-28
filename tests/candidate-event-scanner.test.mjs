import test from 'node:test';
import assert from 'node:assert/strict';
import { scanCandidateWindows } from '../src/vision/candidateEventScanner.mjs';

const detection=(label,x,y,width=.08,height=.16,score=.9)=>({label,x,y,width,height,score});
const frame=(index,time,detections,basis='actual')=>({index,timestampSeconds:time,timestampBasis:basis,detections});

test('flags nearby people as a proximity candidate, never as confirmed contact',()=>{
 const result=scanCandidateWindows([frame(4,12.5,[detection('person',.2,.3),detection('person',.24,.3)])]);
 assert.equal(result.candidates.length,1);
 assert.equal(result.candidates[0].candidateType,'PERSON_PROXIMITY_CANDIDATE');
 assert.equal(result.candidates[0].interpretation,'UNVERIFIED_VISUAL_PROXIMITY_ONLY');
 assert.equal(result.candidates[0].specialistEvidence,false);
 assert.equal(result.verdictPermitted,false);
});
test('flags a ball near a person as a candidate only',()=>{
 const result=scanCandidateWindows([frame(2,3,[detection('person',.2,.3,.1,.2),detection('sports ball',.24,.34,.02,.02)])]);
 assert.equal(result.candidates.length,1);
 assert.equal(result.candidates[0].candidateType,'BALL_NEAR_PERSON_CANDIDATE');
 assert.equal(result.candidates[0].timestampBasis,'actual');
});
test('does not flag distant objects or low confidence detections',()=>{
 const result=scanCandidateWindows([frame(0,1,[detection('person',.05,.05),detection('person',.8,.8),detection('sports ball',.5,.5,.02,.02,.2)])]);
 assert.equal(result.candidates.length,0);
 assert.equal(result.status,'NO_CANDIDATE_WINDOWS_IN_SAMPLE');
});
test('sorts input frames by timestamp and preserves source frame indices',()=>{
 const result=scanCandidateWindows([
  frame(9,9,[detection('person',.2,.2),detection('person',.22,.2)]),
  frame(3,3,[detection('person',.2,.2),detection('person',.22,.2)])
 ]);
 assert.deepEqual(result.candidates.map(x=>x.frameIndex),[3,9]);
});
test('rejects malformed timestamps, unsupported labels, and invalid thresholds',()=>{
 assert.throws(()=>scanCandidateWindows([frame(0,-1,[])]),/INVALID_CANDIDATE_SCAN_FRAME/);
 assert.throws(()=>scanCandidateWindows([frame(0,1,[detection('goal',.1,.1)])]),/INVALID_CANDIDATE_SCAN_DETECTION/);
 assert.throws(()=>scanCandidateWindows([],{minScore:2}),/INVALID_CANDIDATE_SCAN_OPTIONS/);
});
test('output limitations explicitly prohibit legal and specialist conclusions',()=>{
 const result=scanCandidateWindows([frame(0,1,[detection('person',.2,.2),detection('person',.21,.2)])]);
 assert.match(result.limitations.join(' '),/not proof of physical contact/);
 assert.match(result.limitations.join(' '),/cannot populate specialist evidence fields/);
 assert.equal(result.decision,'NO_AUTOMATED_REFEREE_VERDICT');
});


test('rejects non-finite, missing, and out-of-range frame geometry',()=>{
 assert.throws(()=>scanCandidateWindows([frame(0,1,[{...detection('person',.2,.2),x:NaN}])]),/INVALID_CANDIDATE_SCAN_DETECTION/);
 assert.throws(()=>scanCandidateWindows([frame(0,1,[detection('person',.95,.2,.1,.1)])]),/INVALID_CANDIDATE_SCAN_DETECTION/);
 assert.throws(()=>scanCandidateWindows([frame(0,1,[detection('person',.2,.2)],'estimated')]),/INVALID_CANDIDATE_SCAN_FRAME/);
});

test('does not promote repeated proximity hints across frames into tracks or specialist evidence',()=>{
 const result=scanCandidateWindows([
  frame(1,1,[detection('person',.2,.2),detection('person',.22,.2)]),
  frame(2,1.1,[detection('person',.2,.2),detection('person',.22,.2)])
 ]);
 assert.equal(result.candidates.length,2);
 assert.ok(result.candidates.every(item=>item.specialistEvidence===false));
 assert.ok(result.candidates.every(item=>item.verdictPermitted===false));
 assert.equal(result.decision,'NO_AUTOMATED_REFEREE_VERDICT');
});

test('keeps empty valid frames as an explicit no-candidate sample',()=>{
 const result=scanCandidateWindows([frame(0,0,[])]);
 assert.equal(result.status,'NO_CANDIDATE_WINDOWS_IN_SAMPLE');
 assert.deepEqual(result.candidates,[]);
 assert.equal(result.verdictPermitted,false);
});
