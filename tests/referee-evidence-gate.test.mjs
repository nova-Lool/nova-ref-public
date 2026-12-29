import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateDecisionReadiness, INCIDENT_TYPES } from '../src/referee/decisionEvidenceGate.mjs';

const base = {
  incidentType: 'FOUL',
  sourceIntegrityVerified: true,
  usableFrameCount: 12,
  sourceTimestampsVerified: true,
  relevantMomentVerified: true,
  unobstructedRelevantView: true,
  independentViewAvailable: true,
  specializedModelValidated: false,
  modelMatchesIncidentType: false,
  modelCalibrationPassed: false,
  humanReviewAvailable: true,
};

test('covers the core refereeing incident taxonomy without claiming model support', () => {
  assert.deepEqual(INCIDENT_TYPES, [
    'OFFSIDE', 'FOUL', 'HANDBALL', 'PENALTY', 'GOAL_VALIDITY',
    'VIOLENT_CONDUCT', 'DOGSO', 'BALL_OUT', 'OTHER',
  ]);
});

test('fails closed when source or frame integrity is not verified', () => {
  const result = evaluateDecisionReadiness({ ...base, sourceIntegrityVerified: false });
  assert.equal(result.status, 'EVIDENCE_INTEGRITY_FAILED');
  assert.equal(result.verdictPermitted, false);
});

test('requires source timestamps, incident moment, and an unobstructed view', () => {
  const result = evaluateDecisionReadiness({
    ...base,
    sourceTimestampsVerified: false,
    relevantMomentVerified: false,
    unobstructedRelevantView: false,
  });
  assert.equal(result.status, 'INSUFFICIENT_EVIDENCE');
  assert.equal(result.missingEvidence.length, 3);
});

test('returns explicit offside geometry status when calibration and moment evidence are missing', () => {
  const result = evaluateDecisionReadiness({ ...base, incidentType: 'OFFSIDE' });
  assert.equal(result.status, 'OFFSIDE_GEOMETRY_NOT_VERIFIABLE');
  assert.equal(result.verdictPermitted, false);
  assert.ok(result.missingEvidence.includes('verified camera calibration'));
  assert.ok(result.missingEvidence.includes('verified moment the ball was played'));
});

test('rejects offside geometry when measurement uncertainty exceeds tolerance', () => {
  const result = evaluateDecisionReadiness({
    ...base,
    incidentType: 'OFFSIDE',
    offside: {
      cameraCalibrationVerified: true,
      pitchPlaneMappingVerified: true,
      ballContactMomentVerified: true,
      secondLastOpponentContextVerified: true,
      relevantBodyPartsVisible: true,
      measurementUncertaintyWithinTolerance: true,
      maxPositionUncertaintyPixels: 8,
      allowedPositionUncertaintyPixels: 3,
    },
  });
  assert.equal(result.status, 'OFFSIDE_GEOMETRY_NOT_VERIFIABLE');
  assert.ok(result.missingEvidence.some((x) => x.includes('uncertainty')));
});

test('never issues an automatic verdict without a validated incident-specific model', () => {
  const result = evaluateDecisionReadiness(base);
  assert.equal(result.status, 'REFEREE_MODEL_NOT_VALIDATED');
  assert.equal(result.verdictPermitted, false);
  assert.equal(result.decision, 'NO_AUTOMATED_REFEREE_VERDICT');
});

test('even a model-marked-ready packet cannot issue a verdict or require human review', () => {
  const result = evaluateDecisionReadiness({
    ...base,
    specializedModelValidated: true,
    modelMatchesIncidentType: true,
    modelCalibrationPassed: true,
    humanReviewAvailable: false,
  });
  assert.equal(result.status, 'REFEREE_MODEL_NOT_VALIDATED');
  assert.equal(result.verdictPermitted, false);
  assert.equal(result.humanReviewRequired, false);
  assert.equal(result.decision, 'NO_AUTOMATED_REFEREE_VERDICT');
});

test('rejects unknown incident labels safely', () => {
  const result = evaluateDecisionReadiness({ ...base, incidentType: 'GUESS' });
  assert.equal(result.status, 'INSUFFICIENT_EVIDENCE');
  assert.equal(result.verdictPermitted, false);
});
