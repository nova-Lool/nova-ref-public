import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceIncrementalTracker,
  createIncrementalTrackerState,
  summarizeIncrementalTracker,
  validateState,
} from '../src/vision/incrementalTemporalTracker.mjs';

const person = (x, y = 0.2) => ({ label: 'person', score: 0.95, x, y, width: 0.1, height: 0.2 });
const ball = (x, y = 0.4) => ({ label: 'sports ball', score: 0.9, x, y, width: 0.02, height: 0.02 });

test('incremental tracker preserves temporary tracklet IDs across independent batches', () => {
  let state = createIncrementalTrackerState();
  state = advanceIncrementalTracker(state, { sequence: 1, timestampSeconds: 0.5, detections: [person(0.1), ball(0.4)] });
  const ids = state.tracks.map(track => track.id);
  const resumed = JSON.parse(JSON.stringify(state));
  const next = advanceIncrementalTracker(resumed, { sequence: 2, timestampSeconds: 1.0, detections: [person(0.11), ball(0.41)] });
  assert.deepEqual(next.tracks.map(track => track.id), ids);
  assert.deepEqual(next.tracks.map(track => track.observationCount), [2, 2]);
  assert.equal(next.lastSequence, 2);
});

test('incremental tracker is serializable and can continue after process restart', () => {
  let state = createIncrementalTrackerState();
  state = advanceIncrementalTracker(state, { sequence: 1, timestampSeconds: 0.25, detections: [person(0.2)] });
  const restored = JSON.parse(JSON.stringify(state));
  const next = advanceIncrementalTracker(restored, { sequence: 2, timestampSeconds: 0.75, detections: [person(0.21)] });
  assert.equal(next.tracks[0].observationCount, 2);
  assert.equal(next.lastSequence, 2);
  assert.equal(validateState(next), true);
});

test('replayed last sequence is idempotent while sequence or timestamp regression fails closed', () => {
  let state = createIncrementalTrackerState();
  state = advanceIncrementalTracker(state, { sequence: 1, timestampSeconds: 1, detections: [person(0.1)] });
  assert.equal(advanceIncrementalTracker(state, { sequence: 1, timestampSeconds: 1, detections: [person(0.1)] }), state);
  const next = advanceIncrementalTracker(state, { sequence: 2, timestampSeconds: 2, detections: [person(0.11)] });
  assert.throws(() => advanceIncrementalTracker(next, { sequence: 1, timestampSeconds: 3, detections: [] }), /TRACKER_SEQUENCE_REGRESSION/);
  assert.throws(() => advanceIncrementalTracker(next, { sequence: 3, timestampSeconds: 1.5, detections: [] }), /TRACKER_TIMESTAMP_REGRESSION/);
});

test('tracklets expire after bounded temporal gaps and verdicts remain disabled', () => {
  let state = createIncrementalTrackerState({ maxGapSeconds: 1 });
  state = advanceIncrementalTracker(state, { sequence: 1, timestampSeconds: 0.5, detections: [person(0.1)] });
  state = advanceIncrementalTracker(state, { sequence: 2, timestampSeconds: 3, detections: [person(0.8)] });
  assert.equal(state.tracks.length, 1);
  assert.notEqual(state.tracks[0].id, 'track-000001');
  const summary = summarizeIncrementalTracker(state);
  assert.equal(summary.verdictPermitted, false);
  assert.equal(summary.scope, 'GENERIC_COCO_TRACKLETS_ONLY');
  assert.equal(summary.tracks[0].observationCount, 1);
});

test('invalid detections cannot enter incremental tracker state', () => {
  const state = createIncrementalTrackerState();
  assert.throws(() => advanceIncrementalTracker(state, {
    sequence: 1, timestampSeconds: 0.5,
    detections: [{ label: 'referee decision', score: 1, x: 0, y: 0, width: 1, height: 1 }],
  }), /INVALID_GENERIC_DETECTION/);
});
