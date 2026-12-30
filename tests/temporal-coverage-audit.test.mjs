import test from 'node:test';
import assert from 'node:assert/strict';
import { auditTemporalCoverage } from '../src/vision/temporalCoverageAudit.mjs';

const frame = (timestampSeconds, timestampBasis = 'actual') => ({ timestampSeconds, timestampBasis });

test('empty input reports no temporal coverage and never permits a verdict', () => {
  const result = auditTemporalCoverage([]);
  assert.equal(result.status, 'NO_TEMPORAL_COVERAGE');
  assert.equal(result.verdictPermitted, false);
});

test('small sampled gaps are reported as sampled coverage only, not exhaustive coverage', () => {
  const result = auditTemporalCoverage([frame(0), frame(0.5), frame(1.1)]);
  assert.equal(result.status, 'SAMPLED_TEMPORAL_COVERAGE_ONLY');
  assert.equal(result.maxObservedGapSeconds, 0.6);
  assert.equal(result.verdictPermitted, false);
  assert.ok(result.limitations.some(item => item.includes('not exhaustive')));
});

test('large gaps explicitly flag incomplete temporal coverage', () => {
  const result = auditTemporalCoverage([frame(0), frame(1), frame(5.2)]);
  assert.equal(result.status, 'TEMPORAL_COVERAGE_INCOMPLETE');
  assert.equal(result.gapsOverLimit, 1);
  assert.equal(result.maxObservedGapSeconds, 4.2);
  assert.equal(result.verdictPermitted, false);
});

test('requested timestamps cannot be treated as verified actual temporal coverage', () => {
  const result = auditTemporalCoverage([frame(0), frame(1, 'requested'), frame(2)]);
  assert.equal(result.status, 'TEMPORAL_COVERAGE_UNVERIFIABLE');
  assert.equal(result.actualTimestampCount, 2);
  assert.equal(result.verdictPermitted, false);
});

test('invalid timestamp metadata is rejected', () => {
  assert.throws(() => auditTemporalCoverage([{ timestampSeconds: -1, timestampBasis: 'actual' }]),
    /INVALID_TEMPORAL_COVERAGE_FRAME/);
  assert.throws(() => auditTemporalCoverage([frame(0)], { maxAllowedGapSeconds: 0 }),
    /INVALID_MAX_ALLOWED_GAP/);
});
