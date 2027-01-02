import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/evidence/localAnalysisResultChunkStore.ts', import.meta.url), 'utf8');

test('result store accepts normal JPEG frame filenames using a literal dot', () => {
  assert.ok(source.includes(String.raw`!/^frame-[a-zA-Z0-9_-]+\\.jpg$/.test(record.frameFileName)`));
  const framePattern = /^frame-[a-zA-Z0-9_-]+\\.jpg$/;
  assert.equal(framePattern.test('frame-1.jpg'), true);
  assert.equal(framePattern.test('frame-1Xjpg'), false);
});

test('result store discovers manifest revision files with numeric revision names', () => {
  assert.ok(source.includes(String.raw`/^manifest-rev-\\d{8}\\.json$/.test(entry.name)`));
  const manifestPattern = /^manifest-rev-\\d{8}\\.json$/;
  assert.equal(manifestPattern.test('manifest-rev-00000001.json'), true);
  assert.equal(manifestPattern.test('manifest-rev-abcdefgh.json'), false);
});

test('result store does not contain double-escaped filename or digit regexes', () => {
  assert.doesNotMatch(source, /\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\/);
  assert.ok(!source.includes(String.raw`\\\\.jpg`));
  assert.ok(!source.includes(String.raw`\\\\d{8}`));
});
