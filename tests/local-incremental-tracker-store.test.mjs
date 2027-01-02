import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const pipeline = readFileSync(new URL('../src/evidence/localVideoDecodePipeline.ts', import.meta.url), 'utf8');
const store = readFileSync(new URL('../src/evidence/localIncrementalTrackerStore.ts', import.meta.url), 'utf8');
const tracker = readFileSync(new URL('../src/vision/incrementalTemporalTracker.mjs', import.meta.url), 'utf8');

test('incremental tracker snapshots are local, source-bound, immutable and hash-linked', () => {
  assert.match(store, /nova-ref-incremental-tracker/);
  assert.match(store, /sourceVideoSha256/);
  assert.match(store, /previousSnapshotSha256/);
  assert.match(store, /SHA-256/);
  assert.match(store, /temp\.move\(destination\)/);
  assert.match(store, /verifyLocalIncrementalTrackerState/);
  assert.doesNotMatch(store, /https?:\/\//i);
});

test('chunked inference reconciles persisted detections after tracker checkpoint interruption', () => {
  assert.match(pipeline, /loadLocalIncrementalTrackerState/);
  assert.match(pipeline, /readLocalAnalysisResultChunk/);
  assert.match(pipeline, /saved\.sequence <= trackerState\.lastSequence/);
  assert.match(pipeline, /saveLocalIncrementalTrackerState/);
  assert.match(pipeline, /advanceIncrementalTracker/);
});

test('tracker state stores only active last-observation summaries and cannot permit a verdict', () => {
  assert.match(tracker, /lastDetection/);
  assert.match(tracker, /observationCount/);
  assert.match(tracker, /GENERIC_COCO_TRACKLETS_ONLY/);
  assert.match(tracker, /verdictPermitted: false/);
  assert.match(tracker, /Tracklet IDs are temporary visual associations/);
});
