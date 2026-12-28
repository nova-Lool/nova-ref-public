import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrackletObservationIndex } from '../src/vision/trackletObservationIndex.mjs';

test('indexes tracklet IDs by exact sampled frame and detection position', () => {
  const index = buildTrackletObservationIndex({tracks:[
    {id:'track-0001',observations:[{frameIndex:1,detectionIndex:0},{frameIndex:2,detectionIndex:1}]},
    {id:'track-0002',observations:[{frameIndex:1,detectionIndex:1}]},
  ]});
  assert.equal(index.get('1:0'),'track-0001');
  assert.equal(index.get('2:1'),'track-0001');
  assert.equal(index.get('1:1'),'track-0002');
  assert.equal(index.has('2:0'),false);
});

test('returns an empty index for absent or malformed tracking data', () => {
  assert.equal(buildTrackletObservationIndex(null).size,0);
  assert.equal(buildTrackletObservationIndex({tracks:'invalid'}).size,0);
  const index=buildTrackletObservationIndex({tracks:[{id:'x',observations:[
    {frameIndex:-1,detectionIndex:0},{frameIndex:1,detectionIndex:-1},null,
  ]}]});
  assert.equal(index.size,0);
});

test('keeps the first association if malformed duplicate observations collide', () => {
  const index=buildTrackletObservationIndex({tracks:[
    {id:'track-0001',observations:[{frameIndex:1,detectionIndex:0}]},
    {id:'track-0002',observations:[{frameIndex:1,detectionIndex:0}]},
  ]});
  assert.equal(index.get('1:0'),'track-0001');
});
