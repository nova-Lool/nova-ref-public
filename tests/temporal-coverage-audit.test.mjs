import test from 'node:test';
import assert from 'node:assert/strict';
import { auditTemporalCoverage } from '../src/vision/temporalCoverageAudit.mjs';
const frame = (timestampSeconds, timestampBasis = 'actual') => ({ timestampSeconds, timestampBasis });

test('empty input reports no coverage and never permits a verdict', () => {
  const result = auditTemporalCoverage([]);
  assert.equal(result.status, 'NO_TEMPORAL_COVERAGE');
  assert.equal(result.verdictPermitted, false);
});
test('small sampled gaps are sampled coverage only, never exhaustive', () => {
  const result = auditTemporalCoverage([frame(0), frame(0.5), frame(1.1)]);
  assert.equal(result.status, 'SAMPLED_TEMPORAL_COVERAGE_ONLY');
  assert.equal(result.maxObservedGapSeconds, 0.6);
  assert.equal(result.verdictPermitted, false);
  assert.ok(result.limitations.some(item => item.includes('not exhaustive')));
});
test('large internal gaps explicitly flag incomplete coverage', () => {
  const result = auditTemporalCoverage([frame(0), frame(1), frame(5.2)]);
  assert.equal(result.status, 'TEMPORAL_COVERAGE_INCOMPLETE');
  assert.equal(result.gapsOverLimit, 1);
  assert.equal(result.maxObservedGapSeconds, 4.2);
});
test('requested timestamps cannot prove actual coverage', () => {
  const result = auditTemporalCoverage([frame(0), frame(1, 'requested'), frame(2)]);
  assert.equal(result.status, 'TEMPORAL_COVERAGE_UNVERIFIABLE');
  assert.equal(result.actualTimestampCount, 2);
});
test('clip start and end boundary gaps are audited against verified duration', () => {
  const result = auditTemporalCoverage([frame(0.2), frame(2), frame(8.7)], {
    expectedDurationSeconds: 10, boundaryToleranceSeconds: 1, maxAllowedGapSeconds: 10,
  });
  assert.equal(result.status, 'TEMPORAL_BOUNDARY_INCOMPLETE');
  assert.equal(result.startBoundaryGapSeconds, 0.2);
  assert.equal(result.endBoundaryGapSeconds, 1.3);
  assert.equal(result.boundaryCoverage, 'BOUNDARY_GAP');
  assert.equal(result.verdictPermitted, false);
});
test('clip boundaries within tolerance are still only sampled coverage', () => {
  const result = auditTemporalCoverage([frame(0.1), frame(2), frame(9.5)], {
    expectedDurationSeconds: 10, boundaryToleranceSeconds: 1, maxAllowedGapSeconds: 10,
  });
  assert.equal(result.status, 'SAMPLED_TEMPORAL_COVERAGE_ONLY');
  assert.equal(result.boundaryCoverage, 'WITHIN_TOLERANCE');
});
test('unknown source duration is explicitly marked unknown', () => {
  const result = auditTemporalCoverage([frame(0), frame(1)]);
  assert.equal(result.boundaryCoverage, 'UNKNOWN');
});
test('out-of-order and duplicate actual timestamps are rejected', () => {
  assert.throws(() => auditTemporalCoverage([frame(0), frame(2), frame(1)]), /NON_MONOTONIC_ACTUAL_TIMESTAMPS/);
  assert.throws(() => auditTemporalCoverage([frame(0), frame(1), frame(1)]), /DUPLICATE_ACTUAL_TIMESTAMPS/);
});
test('invalid timestamp, duration, and thresholds are rejected', () => {
  assert.throws(() => auditTemporalCoverage([frame(-1)]), /INVALID_TEMPORAL_COVERAGE_FRAME/);
  assert.throws(() => auditTemporalCoverage([frame(0)], { maxAllowedGapSeconds: 0 }), /INVALID_MAX_ALLOWED_GAP/);
  assert.throws(() => auditTemporalCoverage([frame(0)], { expectedDurationSeconds: -1 }), /INVALID_EXPECTED_DURATION/);
  assert.throws(() => auditTemporalCoverage([frame(0)], { boundaryToleranceSeconds: -1 }), /INVALID_BOUNDARY_TOLERANCE/);
});
