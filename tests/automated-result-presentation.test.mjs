import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAutomatedResultSummary } from '../src/referee/automatedResultPresentation.mjs';

test('generic completed scan is never presented as a referee verdict', () => {
  const result = buildAutomatedResultSummary({
    status: 'OBJECT_DETECTION_COMPLETED',
    incidentReview: { readinessStatus: 'REFEREE_MODEL_NOT_VALIDATED' },
    frameCount: 120,
    detectionCount: 85,
  });
  assert.equal(result.code, 'REFEREE_MODEL_NOT_VALIDATED');
  assert.equal(result.decisionAr, 'لم يصدر قرار تحكيمي');
  assert.match(result.titleAr, /غير معتمد/);
});

test('integrity failure and insufficient evidence remain explicit abstentions', () => {
  assert.equal(buildAutomatedResultSummary({ incidentReview: { readinessStatus: 'EVIDENCE_INTEGRITY_FAILED' } }).tone, 'danger');
  assert.equal(buildAutomatedResultSummary({ incidentReview: { readinessStatus: 'INSUFFICIENT_EVIDENCE' } }).code, 'INSUFFICIENT_EVIDENCE');
});

test('failed processing is not shown as completed analysis', () => {
  assert.equal(buildAutomatedResultSummary({ status: 'FAILED' }).code, 'ANALYSIS_FAILED');
});

test('missing records never receive an invented result', () => {
  assert.equal(buildAutomatedResultSummary(null).code, 'NO_RESULT');
});
