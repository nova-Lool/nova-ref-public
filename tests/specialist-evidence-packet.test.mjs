import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSpecialistEvidencePacket } from '../src/referee/specialistEvidencePacket.mjs';

const common = {
  sourceIntegrityVerified: true,
  actualTimestampsVerified: true,
  eventWindowComplete: true,
  relevantViewUnobstructed: true,
  cameraCutAbsentOrResolved: true,
  trackingIdentityStable: true,
  uncertaintyQuantified: true,
};
const specialist = {
  OFFSIDE: {
    ballPlayMomentVerified: true, pitchCalibrationVerified: true,
    secondLastOpponentVerified: true, attackerPlayableBodyPointVerified: true,
    ballPositionAtPlayVerified: true, activeInvolvementAssessed: true,
    law11ExceptionsAssessed: true,
  },
  PENALTY: {
    ballInPlayVerified: true, allegedActionClassified: true, contactSequenceVerified: true,
    offenceCriteriaAssessed: true, offenceLocationVerified: true,
    penaltyAreaBoundaryCalibrated: true, law12HandballCriteriaAssessed: true,
    law14RestartContextAssessed: true,
  },
  FOUL: {
    ballInPlayVerified: true, challengeActionClassified: true, contactSequenceVerified: true,
    carelessRecklessExcessiveAssessed: true, opponentSafetyRiskAssessed: true,
    legalChallengeAlternativeAssessed: true, restartAndDisciplineAssessed: true,
  },
};
const validatedModel = {
  present: true, signatureVerified: true, checksumVerified: true,
  incidentType: 'OFFSIDE', independentValidationPassed: true,
  calibrationPassed: true, domainMatchVerified: true, id: 'test-model', sha256: 'a'.repeat(64),
};
const verifiedRuleset = {
  status: 'VERIFIED', governingBody: 'IFAB', edition: 'test-edition', lawReference: 'Law 11',
};

for (const incidentType of ['OFFSIDE', 'PENALTY', 'FOUL']) {
  test(incidentType + ': missing specialist evidence fails closed', () => {
    const packet = buildSpecialistEvidencePacket({ incidentType, ...common });
    assert.equal(packet.status, 'INSUFFICIENT_EVIDENCE');
    assert.equal(packet.verdictPermitted, false);
    assert.equal(packet.decision, 'NO_AUTOMATED_REFEREE_VERDICT');
    assert.ok(packet.missingEvidence.length > 0);
    assert.ok(Object.isFrozen(packet));
  });

  test(incidentType + ': complete evidence still cannot issue a verdict without a matching validated model', () => {
    const packet = buildSpecialistEvidencePacket({
      incidentType, ...common, ...specialist[incidentType],
      model: { ...validatedModel, incidentType },
      ruleset: verifiedRuleset,
    });
    assert.equal(packet.status, 'EVIDENCE_PACKET_READY_FOR_DECISION_ENGINE');
    assert.equal(packet.evidenceComplete, true);
    assert.equal(packet.verdictPermitted, false);
    assert.equal(packet.decision, 'NO_AUTOMATED_REFEREE_VERDICT');
  });
}

test('model for another incident type is rejected', () => {
  const packet = buildSpecialistEvidencePacket({
    incidentType: 'PENALTY', ...common, ...specialist.PENALTY,
    model: validatedModel, ruleset: verifiedRuleset,
  });
  assert.equal(packet.modelReady, false);
  assert.equal(packet.verdictPermitted, false);
});

test('missing IFAB ruleset blocks readiness even with a validated model', () => {
  const packet = buildSpecialistEvidencePacket({
    incidentType: 'OFFSIDE', ...common, ...specialist.OFFSIDE,
    model: validatedModel, ruleset: null,
  });
  assert.equal(packet.status, 'RULESET_UNVERIFIED');
  assert.equal(packet.rulesetReady, false);
  assert.equal(packet.verdictPermitted, false);
});

test('generic COCO labels cannot be substituted for specialist evidence', () => {
  const packet = buildSpecialistEvidencePacket({
    incidentType: 'FOUL', detections: [{ label: 'person' }, { label: 'sports ball' }],
  });
  assert.equal(packet.status, 'INSUFFICIENT_EVIDENCE');
  assert.equal(packet.verdictPermitted, false);
  assert.ok(packet.missingEvidence.length > 0);
});

test('unknown incident type is rejected', () => {
  const packet = buildSpecialistEvidencePacket({ incidentType: 'UNKNOWN' });
  assert.equal(packet.status, 'UNSUPPORTED_OR_UNKNOWN_INCIDENT');
  assert.equal(packet.verdictPermitted, false);
});
