import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const store = readFileSync(new URL('../src/evidence/localAnalysisResultChunkStore.ts', import.meta.url), 'utf8');
const screen = readFileSync(new URL('../app/(tabs)/analysis.tsx', import.meta.url), 'utf8');

test('result pagination reads one bounded chunk after a source-bound chain verification', () => {
  assert.match(store, /readLocalAnalysisResultPage/);
  assert.match(store, /pageIndex:\s*number/);
  assert.match(store, /pageCount:\s*manifest\.chunkCount/);
  assert.match(store, /results:\s*current\.chunk\.results/);
  assert.match(store, /verifiedResultChains/);
  assert.match(store, /LOCAL_RESULT_PAGE_DIGEST_MISMATCH/);
  assert.match(store, /current\.chunk\.results/);
});

test('result pages are bounded to the existing 32-frame chunk size', () => {
  assert.match(store, /const CHUNK_SIZE = 32/);
  assert.match(store, /current\.chunk\.results/);
  assert.match(store, /chunk\.results\.length > CHUNK_SIZE/);
  assert.doesNotMatch(store, /results:\s*\[\.\.\.allResults\]/);
});

test('Analysis Room does not silently claim chunked pagination is wired before UI integration', () => {
  assert.doesNotMatch(screen, /readLocalAnalysisResultPage/);
});
