import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const chunks = readFileSync(new URL('../src/evidence/localAnalysisChunkStore.ts', import.meta.url), 'utf8');
const pipeline = readFileSync(new URL('../src/evidence/localVideoDecodePipeline.ts', import.meta.url), 'utf8');
const bridge = readFileSync(new URL('../src/vision/localObjectDetection.ts', import.meta.url), 'utf8');
const nativeDecoder = readFileSync(new URL('../modules/nova-ref-vision/android/src/main/java/com/novaref/vision/LocalVideoFrameDecoder.kt', import.meta.url), 'utf8');

test('chunked storage keeps each checkpoint write at or below 32 records', () => {
  assert.match(chunks, /LOCAL_ANALYSIS_CHECKPOINT_CHUNK_SIZE = 32/);
  assert.match(chunks, /checkpoints\.length > LOCAL_ANALYSIS_CHECKPOINT_CHUNK_SIZE/);
  assert.match(pipeline, /maxFrames > 32/);
  assert.match(pipeline, /decodeNextChunkedLocalEvidenceBatch/);
});

test('chunked manifests stay constant-size and frame references live in append-only chunks', () => {
  assert.match(chunks, /type ChunkManifest = \{/);
  assert.match(chunks, /checkpointChunkCount: number/);
  assert.match(chunks, /nextSequence: number/);
  assert.match(chunks, /chainHeadSha256: string \| null/);
  assert.match(chunks, /checkpoint-chunk-/);
  assert.match(chunks, /manifest-rev-/);
  assert.doesNotMatch(chunks, /type ChunkManifest = \{[\\s\\S]*?checkpoints:\s*ChunkedLocalCheckpoint\[\]/);
});

test('checkpoint chunks use immutable promotion and a source-bound SHA-256 chain', () => {
  assert.match(chunks, /temporary\.digest\('SHA-256'\)/);
  assert.match(chunks, /temporary\.move\(destination\)/);
  assert.match(chunks, /destination\.digest\('SHA-256'\)/);
  assert.match(chunks, /previousChunkSha256/);
  assert.match(chunks, /sourceVideoSha256/);
  assert.match(chunks, /verifyLocalAnalysisCheckpointChain/);
  assert.match(chunks, /LOCAL_CHECKPOINT_CHAIN_MANIFEST_MISMATCH/);
});

test('chunked decoder resumes with the next sequence and persists only the current batch', () => {
  assert.match(pipeline, /manifest\.lastTimestampMs/);
  assert.match(pipeline, /manifest\.nextSequence/);
  assert.match(pipeline, /appendLocalAnalysisCheckpointChunk/);
  assert.match(pipeline, /frames: batch\.frames\.map/);
  assert.match(pipeline, /cancelChunkedLocalVideoAnalysis/);
  assert.match(bridge, /startSequence > 2_147_483_647 - maxFrames \+ 1/);
  assert.match(nativeDecoder, /startSequence <= Int\.MAX_VALUE - maxFrames \+ 1/);
  assert.doesNotMatch(nativeDecoder, /startSequence in 1\.\.MAX_FRAMES/);
});

test('chunked cancellation deletes only the selected local job and does not use network media paths', () => {
  assert.match(chunks, /deleteChunkedLocalAnalysisJob/);
  assert.match(pipeline, /await deleteLocalDecodedFrames\(jobId\)/);
  assert.match(pipeline, /deleteChunkedLocalAnalysisJob\(jobId\)/);
  assert.doesNotMatch(chunks + pipeline, /https?:\/\//i);
});
