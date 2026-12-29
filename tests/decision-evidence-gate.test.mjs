import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateDecisionReadiness, INCIDENT_TYPES } from '../src/referee/decisionEvidenceGate.mjs';

const fixtures = JSON.parse(readFileSync(new URL('./fixtures/decision-evidence-scenarios.json', import.meta.url), 'utf8'));

function completeInput(incidentType) {
  return {
    incidentType,
    sourceIntegrityVerified: true,
    usableFrameCount: 12,
    sourceTimestampsVerified: true,
    relevantMomentVerified: true,
    unobstructedRelevantView: true,
    independentViewAvailable: true,
    specializedModelValidated: false,
    modelMatchesIncidentType: false,
    modelCalibrationPassed: false,
    humanReviewAvailable: false,
    ...(incidentType === 'OFFSIDE' ? {
      offside: {
        cameraCalibrationVerified: true,
        pitchPlaneMappingVerified: true,
        ballContactMomentVerified: true,
        secondLastOpponentContextVerified: true,
        relevantBodyPartsVisible: true,
        measurementUncertaintyWithinTolerance: true,
        maxPositionUncertaintyPixels: 1,
        allowedPositionUncertaintyPixels: 2,
      },
    } : {}),
  };
}

test('synthetic fixture pack covers every supported incident category', () => {
  assert.equal(fixtures.fixtureType, 'SYNTHETIC_LOGIC_ONLY');
  assert.deepEqual([...new Set(fixtures.scenarios.map((item) => item.incidentType))].sort(), [...INCIDENT_TYPES].sort());
});

for (const scenario of fixtures.scenarios) {
  test(`synthetic scenario: ${scenario.id}`, () => {
    const input = { ...completeInput(scenario.incidentType), ...scenario.overrides };
    const result = evaluateDecisionReadiness(input);
    assert.equal(result.status, scenario.expectedStatus);
    assert.equal(result.verdictPermitted, false);
    assert.equal(result.humanReviewRequired, false);
    assert.equal(result.decision, 'NO_AUTOMATED_REFEREE_VERDICT');
    if (scenario.expectedReason) assert.ok(result.reasons.includes(scenario.expectedReason) ||
      result.reasons.some((reason) => reason.includes(scenario.expectedReason)));
    assert.ok(Object.isFrozen(result));
    assert.ok(Object.isFrozen(result.reasons));
    assert.ok(Object.isFrozen(result.missingEvidence));
  });
}

test('even a fully populated offside geometry packet cannot issue an automated verdict', () => {
  const result = evaluateDecisionReadiness(completeInput('OFFSIDE'));
  assert.equal(result.status, 'REFEREE_MODEL_NOT_VALIDATED');
  assert.equal(result.verdictPermitted, false);
  assert.equal(result.decision, 'NO_AUTOMATED_REFEREE_VERDICT');
});

test('even a hypothetically validated model does not depend on an in-app human review step', () => {
  const input = {
    ...completeInput('FOUL'),
    specializedModelValidated: true,
    modelMatchesIncidentType: true,
    modelCalibrationPassed: true,
    humanReviewAvailable: true,
  };
  const result = evaluateDecisionReadiness(input);
  assert.equal(result.status, 'REFEREE_MODEL_NOT_VALIDATED');
  assert.equal(result.verdictPermitted, false);
  assert.equal(result.decision, 'NO_AUTOMATED_REFEREE_VERDICT');
});

test('unknown incident types fail closed', () => {
  const result = evaluateDecisionReadiness({ incidentType: 'AUTOMATIC_RED_CARD' });
  assert.equal(result.status, 'INSUFFICIENT_EVIDENCE');
  assert.equal(result.verdictPermitted, false);
  assert.ok(result.missingEvidence.includes('incidentType'));
});

test('source integrity failure takes precedence over all other evidence', () => {
  const result = evaluateDecisionReadiness({
    ...completeInput('PENALTY'),
    sourceIntegrityVerified: false,
    usableFrameCount: 0,
  });
  assert.equal(result.status, 'EVIDENCE_INTEGRITY_FAILED');
  assert.deepEqual(result.missingEvidence, ['verified source and frame hashes']);
});
