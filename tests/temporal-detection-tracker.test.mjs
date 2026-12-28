import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTemporalTracklets, summarizeFramePerformance } from '../src/vision/temporalDetectionTracker.mjs';
const det=(label,x,y=0)=>({label,score:.9,x,y,width:.1,height:.2});
const frame=(index,time,detections)=>({index,timestampSeconds:time,timestampBasis:'requested',detections});
test('associates nearby same-class detections across adjacent sampled frames',()=>{
 const r=buildTemporalTracklets([frame(1,1,[det('person',.1)]),frame(2,2,[det('person',.12)])]);
 assert.equal(r.tracks.length,1); assert.equal(r.tracks[0].observationCount,2);
 assert.equal(r.status,'SAMPLED_FRAME_TRACKLETS_ONLY');
});
test('does not associate different classes or long temporal gaps',()=>{
 const r=buildTemporalTracklets([frame(1,1,[det('person',.1)]),frame(2,9,[det('person',.11),det('sports ball',.1)])]);
 assert.equal(r.tracks.length,3);
});
test('keeps multiple objects in one frame as separate tracklets',()=>{
 const r=buildTemporalTracklets([frame(1,1,[det('person',.1),det('person',.7)])]);
 assert.equal(r.tracks.length,2);
});
test('rejects invalid timestamps and unsupported detection labels',()=>{
 assert.throws(()=>buildTemporalTracklets([frame(1,-1,[])]),/INVALID_TEMPORAL_FRAME/);
 assert.throws(()=>buildTemporalTracklets([frame(1,1,[det('goalkeeper',.1)])]),/INVALID_GENERIC_DETECTION/);
});
test('does not claim identity or a referee verdict',()=>{
 const r=buildTemporalTracklets([frame(1,1,[det('person',.1)])]);
 assert.match(r.limitations.join(' '),/not player or referee identities/);
 assert.match(r.limitations.join(' '),/do not establish contact/);
});

test('rejects boxes outside normalized image coordinates and invalid confidence',()=>{
 assert.throws(()=>buildTemporalTracklets([frame(1,1,[{...det('person',.95),width:.1}])]),/INVALID_GENERIC_DETECTION/);
 assert.throws(()=>buildTemporalTracklets([frame(1,1,[{...det('person',.1),score:1.1}])]),/INVALID_GENERIC_DETECTION/);
});
test('rejects invalid tracker thresholds and missing frame provenance',()=>{
 assert.throws(()=>buildTemporalTracklets([], {maxGapSeconds:0}),/INVALID_TRACKING_OPTIONS/);
 assert.throws(()=>buildTemporalTracklets([{index:0,timestampSeconds:1,detections:[]}]),/INVALID_TEMPORAL_FRAME/);
});

test('summarizes local sampled inference timings without claiming model accuracy',()=>{
 const r=summarizeFramePerformance([10,30,20,40],2000);
 assert.equal(r.measuredFrames,4);
 assert.equal(r.totalInferenceMs,100);
 assert.equal(r.meanInferenceMs,25);
 assert.equal(r.p50InferenceMs,20);
 assert.equal(r.p95InferenceMs,40);
 assert.equal(r.sampledInferenceFps,2);
 assert.equal(r.scope,'SAMPLED_LOCAL_ANDROID_INFERENCE_ONLY');
});
test('rejects missing or invalid performance measurements',()=>{
 assert.throws(()=>summarizeFramePerformance([],100),/INVALID_PERFORMANCE_MEASUREMENTS/);
 assert.throws(()=>summarizeFramePerformance([10,-1],100),/INVALID_PERFORMANCE_MEASUREMENTS/);
});

test('estimates image-plane motion only from three actual presentation timestamps',()=>{
 const frames=[
  {index:1,timestampSeconds:0,timestampBasis:'actual',detections:[det('person',.1)]},
  {index:2,timestampSeconds:1,timestampBasis:'actual',detections:[det('person',.2)]},
  {index:3,timestampSeconds:2,timestampBasis:'actual',detections:[det('person',.3)]},
 ];
 const track=buildTemporalTracklets(frames).tracks[0];
 assert.equal(track.motion.status,'IMAGE_PLANE_MOTION_ESTIMATE_ONLY');
 assert.equal(track.motion.sampleCount,3);
 assert.ok(Math.abs(track.motion.velocityXPerSecond-.1)<1e-9);
 assert.ok(Math.abs(track.motion.velocityYPerSecond)<1e-9);
 assert.equal(track.motion.coordinateSpace,'NORMALIZED_IMAGE_PLANE_ONLY');
});
test('never estimates motion from requested extraction timestamps',()=>{
 const r=buildTemporalTracklets([
  frame(1,0,[det('person',.1)]),
  frame(2,1,[det('person',.2)]),
  frame(3,2,[det('person',.3)]),
 ]);
 assert.equal(r.tracks[0].motion.status,'INSUFFICIENT_ACTUAL_TIMESTAMPS');
 assert.equal(r.tracks[0].motion.sampleCount,0);
});
test('requires at least three actual observations for motion estimation',()=>{
 const r=buildTemporalTracklets([
  {index:1,timestampSeconds:0,timestampBasis:'actual',detections:[det('person',.1)]},
  {index:2,timestampSeconds:1,timestampBasis:'actual',detections:[det('person',.2)]},
 ]);
 assert.equal(r.tracks[0].motion.status,'INSUFFICIENT_ACTUAL_TIMESTAMPS');
 assert.equal(r.tracks[0].motion.sampleCount,2);
});

test('reports near-tied track competition without hiding ambiguity',()=>{
 const r=buildTemporalTracklets([
  frame(1,1,[det('person',.10),det('person',.12)]),
  frame(2,2,[det('person',.11)]),
 ]);
 assert.ok(r.associationDiagnostics.some(item=>item.type==='AMBIGUOUS_TRACK_COMPETITION_FOR_DETECTION'));
 assert.ok(r.associationDiagnostics.every(item=>item.costMargin>=0));
 assert.equal(r.tracks.length,2);
});
test('reports near-tied detection competition for one track',()=>{
 const r=buildTemporalTracklets([
  frame(1,1,[det('person',.10)]),
  frame(2,2,[det('person',.09),det('person',.11)]),
 ]);
 assert.ok(r.associationDiagnostics.some(item=>item.type==='AMBIGUOUS_DETECTION_COMPETITION_FOR_TRACK'));
});
test('rejects invalid ambiguity margin',()=>{
 assert.throws(()=>buildTemporalTracklets([], {ambiguityMargin:-.1}),/INVALID_TRACKING_OPTIONS/);
});

test('flags a possible tracklet break after a long gap near the prior position',()=>{
 const r=buildTemporalTracklets([
  frame(1,1,[det('person',.2)]),
  frame(2,5,[det('person',.21)]),
 ]);
 const item=r.associationDiagnostics.find(value=>value.type==='POSSIBLE_TRACKLET_FRAGMENTATION');
 assert.equal(item?.reason,'TEMPORAL_GAP_EXCEEDED');
 assert.equal(item?.previousTrackId,'track-0001');
 assert.equal(item?.newTrackId,'track-0002');
});
test('flags a nearby spatial gate break without merging the tracklets',()=>{
 const r=buildTemporalTracklets([
  frame(1,1,[det('person',.1)]),
  frame(2,2,[det('person',.36)]),
 ],{maxCenterDistance:.16,minIoU:.02});
 const item=r.associationDiagnostics.find(value=>value.type==='POSSIBLE_TRACKLET_FRAGMENTATION');
 assert.equal(item?.reason,'SPATIAL_ASSOCIATION_GATE_EXCEEDED');
 assert.equal(r.tracks.length,2);
});
test('does not label distant unrelated detections as fragmentation',()=>{
 const r=buildTemporalTracklets([
  frame(1,1,[det('person',.1)]),
  frame(2,2,[det('person',.8)]),
 ]);
 assert.equal(r.associationDiagnostics.some(value=>value.type==='POSSIBLE_TRACKLET_FRAGMENTATION'),false);
});
