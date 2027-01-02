import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getOrderedDecodedFrameCheckpoints,
  mergeDecodedFrameCheckpoints,
} from '../src/evidence/decodedFrameCheckpointMerge.mjs';

const hash = (digit) => digit.repeat(64);
const frame = (sequence, timestampUs, digest) => ({
  sequence,
  timestampUs,
  timestampMs: timestampUs / 1000,
  sha256: hash(digest),
});

test('cumulative checkpoint snapshots merge without duplicating previous frames', () => {
  const checkpoints = new Map();
  assert.equal(mergeDecodedFrameCheckpoints(checkpoints, [
    frame(1, 500_000, 'a'),
    frame(2, 1_000_000, 'b'),
  ]), 2);

  // The decoder pipeline returns all persisted checkpoints, not just the new batch.
  assert.equal(mergeDecodedFrameCheckpoints(checkpoints, [
    frame(1, 500_000, 'a'),
    frame(2, 1_000_000, 'b'),
    frame(3, 1_500_000, 'c'),
    frame(4, 2_000_000, 'd'),
  ]), 4);

  assert.equal(mergeDecodedFrameCheckpoints(checkpoints, [
    frame(1, 500_000, 'a'),
    frame(2, 1_000_000, 'b'),
    frame(3, 1_500_000, 'c'),
    frame(4, 2_000_000, 'd'),
  ]), 4);

  assert.deepEqual(
    getOrderedDecodedFrameCheckpoints(checkpoints).map(item => item.sequence),
    [1, 2, 3, 4],
  );
});

test('checkpoint merge rejects a changed PTS or digest for an existing sequence', () => {
  const checkpoints = new Map([[1, frame(1, 500_000, 'a')]]);
  assert.throws(
    () => mergeDecodedFrameCheckpoints(checkpoints, [frame(1, 600_000, 'a')]),
    /LOCAL_DECODE_CHECKPOINT_CONFLICT/,
  );
  assert.throws(
    () => mergeDecodedFrameCheckpoints(checkpoints, [frame(1, 500_000, 'b')]),
    /LOCAL_DECODE_CHECKPOINT_CONFLICT/,
  );
  assert.equal(checkpoints.size, 1);
});

test('checkpoint merge rejects malformed frames and collections', () => {
  assert.throws(
    () => mergeDecodedFrameCheckpoints([], []),
    /INVALID_DECODED_CHECKPOINT_COLLECTION/,
  );
  assert.throws(
    () => mergeDecodedFrameCheckpoints(new Map(), [{ sequence: 1, timestampUs: 0, sha256: 'bad' }]),
    /INVALID_DECODED_CHECKPOINT_FRAME/,
  );
});
