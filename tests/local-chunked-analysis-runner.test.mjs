import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const runner = readFileSync(new URL('../src/evidence/localChunkedAnalysisRunner.ts', import.meta.url), 'utf8');
const pipeline = readFileSync(new URL('../src/evidence/localVideoDecodePipeline.ts', import.meta.url), 'utf8');

test('production runner processes sequential bounded batches and emits scalar progress only', () => {
  assert.match(runner, /maxFrames:\s*32/);
  assert.match(runner, /batch\.results\.length > 32/);
  assert.match(runner, /onProgress\?\.\(/);
  assert.match(runner, /status:\s*'COMPLETED'/);
  assert.match(runner, /LOCAL_ANALYSIS_BATCH_NO_PROGRESS/);
  assert.match(runner, /LOCAL_ANALYSIS_BATCH_LIMIT_REACHED/);
  assert.doesNotMatch(runner, /results:\s*PersistedLocalFrameResult\[\]/);
  assert.match(runner, /verdictPermitted:\s*false/);
  assert.match(runner, /refereeDecisionModel:\s*false/);
});

test('tracker recovery is skipped when its durable sequence already matches committed results', () => {
  assert.match(pipeline, /trackerState\.lastSequence < resultProgress\.resultCount/);
  assert.match(pipeline, /verifiedAnalysisCheckpointChains/);
  assert.match(pipeline, /verifiedAnalysisResultChains/);
  assert.match(pipeline, /verifyLocalAnalysisCheckpointChain\(jobId\)/);
  assert.match(pipeline, /verifyLocalAnalysisResultChain\(jobId\)/);
});
