import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateDecisionReadiness } from '../src/referee/decisionEvidenceGate.mjs';
import { buildSpecialistEvidencePacket } from '../src/referee/specialistEvidencePacket.mjs';

const completeCommon = {
  sourceIntegrityVerified: true,
  usableFrameCount: 12,
  sourceTimestampsVerified: true,
  relevantMomentVerified: true,
  unobstructedRelevantView: true,
  independentViewAvailable: true,
};

test('caller-supplied model booleans can never unlock referee readiness', () => {
  const result = evaluateDecisionReadiness({
    ...completeCommon,
    incidentType: 'FOUL',
    specializedModelValidated: true,
    modelMatchesIncidentType: true,
    modelCalibrationPassed: true,
    humanReviewAvailable: true,
  });

  assert.equal(result.status, 'REFEREE_MODEL_NOT_VALIDATED');
  assert.equal(result.verdictPermitted, false);
  assert.equal(result.decision, 'NO_AUTOMATED_REFEREE_VERDICT');
  assert.ok(result.reasons.includes('NO_TRUSTED_ADMITTED_INCIDENT_SPECIFIC_MODEL_REGISTRY'));
});

test('missing source integrity blocks every claimed model state', () => {
  const result = evaluateDecisionReadiness({
    ...completeCommon,
    sourceIntegrityVerified: false,
    incidentType: 'PENALTY',
    specializedModelValidated: true,
    modelMatchesIncidentType: true,
    modelCalibrationPassed: true,
  });

  assert.equal(result.status, 'EVIDENCE_INTEGRITY_FAILED');
  assert.equal(result.verdictPermitted, false);
});

test('offside without verified geometry abstains even when model flags claim success', () => {
  const result = evaluateDecisionReadiness({
    ...completeCommon,
    incidentType: 'OFFSIDE',
    specializedModelValidated: true,
    modelMatchesIncidentType: true,
    modelCalibrationPassed: true,
  });

  assert.equal(result.status, 'OFFSIDE_GEOMETRY_NOT_VERIFIABLE');
  assert.equal(result.verdictPermitted, false);
});

test('a complete specialist evidence packet is review-only, never a decision-engine authorization', () => {
  const input = {
    incidentType: 'FOUL',
    sourceIntegrityVerified: true,
    actualTimestampsVerified: true,
    eventWindowComplete: true,
    relevantViewUnobstructed: true,
    cameraCutAbsentOrResolved: true,
    trackingIdentityStable: true,
    uncertaintyQuantified: true,
    ballInPlayVerified: true,
    challengeActionClassified: true,
    contactSequenceVerified: true,
    carelessRecklessExcessiveAssessed: true,
    opponentSafetyRiskAssessed: true,
    legalChallengeAlternativeAssessed: true,
    restartAndDisciplineAssessed: true,
    model: {
      present: true,
      signatureVerified: true,
      checksumVerified: true,
      incidentType: 'FOUL',
      independentValidationPassed: true,
      calibrationPassed: true,
      domainMatchVerified: true,
      id: 'untrusted-caller-claim',
    },
    ruleset: {
      status: 'VERIFIED',
      governingBody: 'IFAB',
      edition: 'claimed-edition',
      lawReference: 'claimed-law',
    },
  };

  const packet = buildSpecialistEvidencePacket(input);
  assert.equal(packet.status, 'EVIDENCE_PACKET_READY_FOR_REVIEW_ONLY');
  assert.equal(packet.evidenceComplete, true);
  assert.equal(packet.verdictPermitted, false);
  assert.equal(packet.decision, 'NO_AUTOMATED_REFEREE_VERDICT');
  assert.ok(packet.reasons.includes('EVIDENCE_PACKET_VALIDATION_ONLY'));
});
