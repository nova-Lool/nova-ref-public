import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTemporalTracklets } from '../src/vision/temporalDetectionTracker.mjs';
import { findTemporalBallPlayerCues } from '../src/vision/temporalBallPlayerCues.mjs';

const det=(label,x,y,w=.08,h=.16)=>({label,x,y,width:w,height:h,score:.92});
const frame=(index,time,detections,basis='actual')=>({index,timestampSeconds:time,timestampBasis:basis,detections});

test('finds a temporal approach cue from shared actual player and ball observations',()=>{
 const tracking=buildTemporalTracklets([
  frame(0,0,[det('person',.2,.3,.12,.25),det('sports ball',.40,.38,.02,.02)]),
  frame(1,.1,[det('person',.2,.3,.12,.25),det('sports ball',.36,.38,.02,.02)]),
  frame(2,.2,[det('person',.2,.3,.12,.25),det('sports ball',.33,.38,.02,.02)]),
  frame(3,.3,[det('person',.2,.3,.12,.25),det('sports ball',.31,.38,.02,.02)]),
 ]);
 const result=findTemporalBallPlayerCues(tracking);
 assert.equal(result.cues.length,1);
 assert.equal(result.cues[0].cueType,'BALL_APPROACHING_PLAYER_TRACKLET_CANDIDATE');
 assert.equal(result.cues[0].timestampBasis,'actual');
 assert.equal(result.cues[0].specialistEvidence,false);
 assert.equal(result.verdictPermitted,false);
});

test('does not emit a cue for requested timestamps',()=>{
 const tracking=buildTemporalTracklets([
  frame(0,0,[det('person',.2,.3,.12,.25),det('sports ball',.40,.38,.02,.02)],'requested'),
  frame(1,.1,[det('person',.2,.3,.12,.25),det('sports ball',.36,.38,.02,.02)],'requested'),
  frame(2,.2,[det('person',.2,.3,.12,.25),det('sports ball',.33,.38,.02,.02)],'requested'),
 ]);
 assert.equal(findTemporalBallPlayerCues(tracking).cues.length,0);
});

test('does not infer a cue from a distant ball',()=>{
 const tracking=buildTemporalTracklets([
  frame(0,0,[det('person',.2,.3,.12,.25),det('sports ball',.8,.8,.02,.02)]),
  frame(1,.1,[det('person',.2,.3,.12,.25),det('sports ball',.75,.8,.02,.02)]),
  frame(2,.2,[det('person',.2,.3,.12,.25),det('sports ball',.7,.8,.02,.02)]),
 ]);
 assert.equal(findTemporalBallPlayerCues(tracking).cues.length,0);
});

test('rejects pairs with a temporal gap larger than the configured limit',()=>{
 const tracking=buildTemporalTracklets([
  frame(0,0,[det('person',.2,.3,.12,.25),det('sports ball',.40,.38,.02,.02)]),
  frame(1,.1,[det('person',.2,.3,.12,.25),det('sports ball',.36,.38,.02,.02)]),
  frame(2,1.2,[det('person',.2,.3,.12,.25),det('sports ball',.33,.38,.02,.02)]),
 ]);
 assert.equal(findTemporalBallPlayerCues(tracking).cues.length,0);
});

test('excludes tracklets involved in association ambiguity',()=>{
 const tracking=buildTemporalTracklets([
  frame(0,0,[det('person',.2,.3,.12,.25),det('sports ball',.40,.38,.02,.02)]),
  frame(1,.1,[det('person',.2,.3,.12,.25),det('sports ball',.36,.38,.02,.02),det('sports ball',.361,.38,.02,.02)]),
  frame(2,.2,[det('person',.2,.3,.12,.25),det('sports ball',.33,.38,.02,.02)]),
 ]);
 const result=findTemporalBallPlayerCues(tracking);
 assert.equal(result.cues.length,0);
 assert.ok(result.excludedAmbiguousTrackletCount>0);
});

test('rejects malformed inputs and unsafe thresholds',()=>{
 assert.throws(()=>findTemporalBallPlayerCues(null),/INVALID_TEMPORAL_TRACKING_INPUT/);
 const empty={tracks:[],associationDiagnostics:[]};
 assert.throws(()=>findTemporalBallPlayerCues(empty,{nearDistance:2}),/INVALID_TEMPORAL_CUE_OPTIONS/);
 assert.throws(()=>findTemporalBallPlayerCues(empty,{minSharedObservations:2}),/INVALID_TEMPORAL_CUE_OPTIONS/);
});
