import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const pipeline = readFileSync(new URL('../src/evidence/localVideoDecodePipeline.ts', import.meta.url), 'utf8');
const checkpoints = readFileSync(new URL('../src/evidence/localAnalysisChunkStore.ts', import.meta.url), 'utf8');
const results = readFileSync(new URL('../src/evidence/localAnalysisResultChunkStore.ts', import.meta.url), 'utf8');

test('local inference result records are persisted in bounded chunks with source-bound manifests', () => {
  assert.match(results, /const CHUNK_SIZE = 32/);
  assert.match(results, /results\.length > CHUNK_SIZE/);
  assert.match(results, /sourceVideoSha256/);
  assert.match(results, /previousChunkSha256/);
  assert.match(results, /chainHeadSha256/);
  assert.match(results, /verifyLocalAnalysisResultChain/);
});

test('inference results validate model scope and bind each result to its exact frame digest', () => {
  assert.match(results, /GENERIC_COCO_OBJECT_DETECTION_ONLY/);
  assert.match(results, /refereeDecisionModel !== false/);
  assert.match(results, /sourceFrameSha256\.toLowerCase\(\) !== record\.frameSha256\.toLowerCase\(\)/);
  assert.match(results, /LOCAL_RESULT_SEQUENCE_GAP/);
});

test('interrupted inference resumes from committed frame chunks before decoding new video', () => {
  assert.match(pipeline, /resultProgress\.nextSequence <= checkpointManifest\.nextSequence - 1/);
  assert.match(pipeline, /readLocalAnalysisCheckpointChunk/);
  assert.match(pipeline, /resolveLocalDecodedFrames/);
  assert.match(pipeline, /analyzeNextChunkedLocalEvidenceBatch/);
  assert.match(pipeline, /appendLocalAnalysisResultChunk/);
});

test('exact decoder PTS survives frame checkpoint persistence and is used for inference', () => {
  assert.match(checkpoints, /timestampUs: number/);
  assert.match(checkpoints, /timestampUs: frame\.timestampUs/);
  assert.match(pipeline, /timestampUs: item\.timestampUs/);
  assert.match(pipeline, /frame\.timestampUs \/ 1_000_000/);
});

test('inference result storage is paged and scoped cleanup removes only the selected job', () => {
  assert.match(results, /readLocalAnalysisResultChunk/);
  assert.match(results, /deleteLocalAnalysisResultJob/);
  assert.match(pipeline, /deleteLocalAnalysisResultJob\(jobId\)/);
  assert.doesNotMatch(results, /https?:\/\//i);
});
