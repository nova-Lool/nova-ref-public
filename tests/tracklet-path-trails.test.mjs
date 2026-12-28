import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrackletPathTrails } from '../src/vision/trackletPathTrails.mjs';

const obs=(frameIndex,timestampSeconds,x,basis='actual')=>({frameIndex,timestampSeconds,timestampBasis:basis,
 detection:{x,y:0.2,width:0.1,height:0.1}});
const assertPointClose=(actual,expected,epsilon=1e-12)=>{
 assert.ok(Math.abs(actual.x-expected.x)<=epsilon,`x coordinate ${actual.x} is not within ${epsilon} of ${expected.x}`);
 assert.ok(Math.abs(actual.y-expected.y)<=epsilon,`y coordinate ${actual.y} is not within ${epsilon} of ${expected.y}`);
};
test('connects consecutive actual-PTS observations as normalized image-plane trail',()=>{
 const result=buildTrackletPathTrails({tracks:[{id:'track-0001',label:'person',observations:[
  obs(0,0,0.1),obs(1,0.1,0.2),obs(2,0.2,0.3)]}]});
 assert.equal(result.status,'IMAGE_PLANE_PATH_TRAILS_READY');
 assert.equal(result.segmentsByFrame['1'].length,1);
 assertPointClose(result.segmentsByFrame['1'][0].from,{x:0.15,y:0.25});
 assertPointClose(result.segmentsByFrame['1'][0].to,{x:0.25,y:0.25});
 assert.equal(result.segmentsByFrame['2'].length,1);
});
test('does not connect requested timestamps or bridge long gaps',()=>{
 const result=buildTrackletPathTrails({tracks:[{id:'track-1',label:'person',observations:[
  obs(0,0,0.1,'requested'),obs(1,0.1,0.2),obs(2,4,0.3)]}]});
 assert.equal(result.status,'NO_VERIFIABLE_PATH_SEGMENTS');
 assert.deepEqual(result.segmentsByFrame,{});
});
test('rejects invalid options and ignores invalid boxes',()=>{
 assert.throws(()=>buildTrackletPathTrails(null,{maxPointsPerTrack:1}),/INVALID_TRACKLET_PATH_OPTIONS/);
 const result=buildTrackletPathTrails({tracks:[{id:'track-1',label:'person',observations:[
  obs(0,0,0.1),{...obs(1,0.1,0.2),detection:{x:2,y:0,width:0.1,height:0.1}}]}]});
 assert.equal(result.status,'NO_VERIFIABLE_PATH_SEGMENTS');
});
