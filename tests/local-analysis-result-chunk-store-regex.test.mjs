import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/evidence/localAnalysisResultChunkStore.ts', import.meta.url), 'utf8');

function productionRegex(marker, terminator, markerOffset = marker.length) {
  const markerIndex = source.indexOf(marker);
  assert.notEqual(markerIndex, -1, `Missing production regex marker: ${marker}`);
  const patternStart = markerIndex + markerOffset;
  const patternEnd = source.indexOf(terminator, patternStart);
  assert.notEqual(patternEnd, -1, `Missing production regex terminator: ${terminator}`);
  return new RegExp(source.slice(patternStart, patternEnd));
}

test('production frame filename regex accepts JPEG names and rejects wildcard-like names', () => {
  const framePattern = productionRegex('!/', '/.test(record.frameFileName)');
  assert.equal(framePattern.test('frame-1.jpg'), true);
  assert.equal(framePattern.test('frame-abc_2.jpg'), true);
  assert.equal(framePattern.test('frame-1Xjpg'), false);
  assert.equal(framePattern.test('other-1.jpg'), false);
});

test('production manifest regex accepts eight-digit revisions only', () => {
  const manifestPattern = productionRegex('/^manifest-rev-', '/.test(entry.name)', 1);
  assert.equal(manifestPattern.test('manifest-rev-00000001.json'), true);
  assert.equal(manifestPattern.test('manifest-rev-12345678.json'), true);
  assert.equal(manifestPattern.test('manifest-rev-abcdefgh.json'), false);
  assert.equal(manifestPattern.test('manifest-rev-1234567.json'), false);
});

test('production filename regexes contain single regex escapes', () => {
  const doubleBackslash = String.fromCharCode(92, 92);
  assert.equal(source.includes(doubleBackslash + '.jpg'), false);
  assert.equal(source.includes(doubleBackslash + 'd{8}'), false);
});
