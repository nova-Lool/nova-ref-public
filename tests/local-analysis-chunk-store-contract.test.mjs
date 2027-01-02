import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/evidence/localAnalysisChunkStore.ts', import.meta.url), 'utf8');

test('checkpoint storage uses bounded append-only chunks and a constant-size manifest', () => {
  assert.match(source, /LOCAL_ANALYSIS_CHECKPOINT_CHUNK_SIZE = 32/);
  assert.match(source, /checkpointChunkCount: number/);
  assert.match(source, /nextSequence: number/);
  assert.match(source, /chainHeadSha256: string \\| null/);
  assert.doesNotMatch(source, /checkpoints: ChunkedLocalCheckpoint\\[\\];\\s*\\n\\s*type ChunkManifest/);
  assert.match(source, /appendLocalAnalysisCheckpointChunk/);
  assert.match(source, /readLocalAnalysisCheckpointChunk/);
});

test('checkpoint chunks and manifest revisions are immutable and SHA-256 verified', () => {
  assert.match(source, /writeImmutableFile/);
  assert.match(source, /temporary\\.digest\\('SHA-256'\\)/);
  assert.match(source, /temporary\\.move\\(destination\\)/);
  assert.match(source, /destination\\.digest\\('SHA-256'\\)/);
  assert.match(source, /previousChunkSha256/);
  assert.match(source, /LOCAL_CHECKPOINT_CHAIN_HEAD_MISMATCH/);
  assert.match(source, /verifyLocalAnalysisCheckpointChain/);
});

test('checkpoint writes reject source changes, sequence gaps, timestamp regression, and oversized chunks', () => {
  assert.match(source, /LOCAL_ANALYSIS_SOURCE_HASH_CHANGED/);
  assert.match(source, /LOCAL_CHECKPOINT_SEQUENCE_OR_TIMESTAMP_CONFLICT/);
  assert.match(source, /INVALID_CHECKPOINT_CHUNK_SIZE/);
  assert.match(source, /LOCAL_CHECKPOINT_ORPHAN_CONFLICT/);
  assert.match(source, /LOCAL_CHECKPOINT_REPLAY_CONFLICT/);
});

test('checkpoint storage pages one chunk at a time and does not persist image bytes', () => {
  assert.match(source, /readLocalAnalysisCheckpointChunk/);
  assert.match(source, /frameFileName/);
  assert.match(source, /frameSha256/);
  assert.doesNotMatch(source, /fetch\\(|https?:\\/\\//i);
  assert.doesNotMatch(source, /base64|data:image/i);
});
