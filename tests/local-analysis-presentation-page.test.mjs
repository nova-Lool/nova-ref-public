import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const adapter = readFileSync(new URL('../src/evidence/localAnalysisPresentationPage.ts', import.meta.url), 'utf8');

test('Analysis Room page hydrator reads one verified page and never more than 32 results', () => {
  assert.match(adapter, /readLocalAnalysisResultPage\(input\)/);
  assert.match(adapter, /page\.results\.length > 32/);
  assert.match(adapter, /resolveLocalDecodedFrames/);
  assert.match(adapter, /record\.frameSha256/);
  assert.match(adapter, /LOCAL_PRESENTATION_FRAME_INTEGRITY_FAILED/);
});

test('hydrated frames preserve actual PTS and original frame sequence', () => {
  assert.match(adapter, /index:\s*record\.sequence/);
  assert.match(adapter, /timestampSeconds:\s*record\.timestampMs \/ 1000/);
  assert.match(adapter, /timestampBasis:\s*'actual'/);
  assert.match(adapter, /uri:\s*file\.uri/);
});

test('page adapter returns only the requested page and scalar pagination metadata', () => {
  assert.match(adapter, /pageIndex:\s*page\.pageIndex/);
  assert.match(adapter, /pageCount:\s*page\.pageCount/);
  assert.match(adapter, /totalResults:\s*page\.totalResults/);
  assert.doesNotMatch(adapter, /allResults|accumulatedResults/);
});
