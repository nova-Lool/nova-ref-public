/**
 * NOVA REF specialist evidence packet builder.
 *
 * This module validates the shape/completeness of locally-derived evidence.
 * It does NOT detect incidents, infer contact, interpret law, or issue verdicts.
 * Generic COCO detections must never be mapped into specialist evidence fields.
 */
export const SPECIALIST_TYPES = Object.freeze(['OFFSIDE', 'PENALTY', 'FOUL']);

const COMMON_REQUIREMENTS = Object.freeze([
  ['sourceIntegrityVerified', 'verified source and derived-frame hashes'],
  ['actualTimestampsVerified', 'verified actual presentation timestamps (PTS)'],
  ['eventWindowComplete', 'complete pre-event, event, and post-event window'],
  ['relevantViewUnobstructed', 'unobstructed view of the relevant action'],
  ['cameraCutAbsentOrResolved', 'camera cut/replay transition absent or resolved'],
  ['trackingIdentityStable', 'stable anonymous track association through the event'],
  ['uncertaintyQuantified', 'calibrated uncertainty for required measurements'],
]);

const TYPE_REQUIREMENTS = Object.freeze({
  OFFSIDE: [
    ['ballPlayMomentVerified', 'verified teammate ball-play moment'],
    ['pitchCalibrationVerified', 'verified pitch calibration and attack direction'],
    ['secondLastOpponentVerified', 'verified second-last-opponent context'],
    ['attackerPlayableBodyPointVerified', 'visible and verified playable body point'],
    ['ballPositionAtPlayVerified', 'verified ball position at the moment of play'],
    ['activeInvolvementAssessed', 'active-play involvement assessed under Law 11'],
    ['law11ExceptionsAssessed', 'applicable Law 11 exceptions assessed'],
  ],
  PENALTY: [
    ['ballInPlayVerified', 'verified ball-in-play state'],
    ['allegedActionClassified', 'specialist-supported alleged action classification'],
    ['contactSequenceVerified', 'verified contact/non-contact sequence'],
    ['offenceCriteriaAssessed', 'applicable Law 12 offence criteria assessed'],
    ['offenceLocationVerified', 'verified location where the alleged offence occurred'],
    ['penaltyAreaBoundaryCalibrated', 'calibrated penalty-area boundary and uncertainty'],
    ['law12HandballCriteriaAssessed', 'Law 12 handball criteria assessed when relevant'],
    ['law14RestartContextAssessed', 'relevant Law 14/restart context assessed'],
  ],
  FOUL: [
    ['ballInPlayVerified', 'verified ball-in-play state'],
    ['challengeActionClassified', 'specialist-supported challenge/action classification'],
    ['contactSequenceVerified', 'verified contact/non-contact sequence'],
    ['carelessRecklessExcessiveAssessed', 'careless/reckless/excessive-force criteria assessed'],
    ['opponentSafetyRiskAssessed', 'opponent safety/endangerment assessed'],
    ['legalChallengeAlternativeAssessed', 'legal challenge and non-offence alternatives assessed'],
    ['restartAndDisciplineAssessed', 'restart and disciplinary criteria assessed'],
  ],
});

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function buildSpecialistEvidencePacket(input) {
  if (!isObject(input) || !SPECIALIST_TYPES.includes(input.incidentType)) {
    return freezePacket({
      incidentType: null,
      status: 'UNSUPPORTED_OR_UNKNOWN_INCIDENT',
      evidenceComplete: false,
      verdictPermitted: false,
      decision: 'NO_AUTOMATED_REFEREE_VERDICT',
      missingEvidence: ['supported incident type'],
      reasons: ['INCIDENT_TYPE_NOT_SUPPORTED'],
    });
  }

  const missingEvidence = [];
  for (const [key, label] of COMMON_REQUIREMENTS) {
    if (input[key] !== true) missingEvidence.push(label);
  }
  for (const [key, label] of TYPE_REQUIREMENTS[input.incidentType]) {
    if (input[key] !== true) missingEvidence.push(label);
  }

  const model = input.model;
  const modelReady = isObject(model) &&
    model.present === true &&
    model.signatureVerified === true &&
    model.checksumVerified === true &&
    model.incidentType === input.incidentType &&
    model.independentValidationPassed === true &&
    model.calibrationPassed === true &&
    model.domainMatchVerified === true;

  const rulesetReady = isObject(input.ruleset) &&
    input.ruleset.status === 'VERIFIED' &&
    input.ruleset.governingBody === 'IFAB' &&
    typeof input.ruleset.edition === 'string' &&
    input.ruleset.edition.length > 0 &&
    typeof input.ruleset.lawReference === 'string' &&
    input.ruleset.lawReference.length > 0;

  const status = missingEvidence.length
    ? 'INSUFFICIENT_EVIDENCE'
    : !modelReady
      ? 'REFEREE_MODEL_NOT_VALIDATED'
      : !rulesetReady
        ? 'RULESET_UNVERIFIED'
        : 'EVIDENCE_PACKET_READY_FOR_DECISION_ENGINE';

  return freezePacket({
    incidentType: input.incidentType,
    status,
    evidenceComplete: missingEvidence.length === 0,
    modelReady,
    rulesetReady,
    verdictPermitted: false,
    decision: 'NO_AUTOMATED_REFEREE_VERDICT',
    missingEvidence,
    reasons: [
      'EVIDENCE_PACKET_VALIDATION_ONLY',
      'NO_INCIDENT_CLASSIFICATION_OR_LEGAL_DECISION_PERFORMED',
      ...(modelReady ? [] : ['INCIDENT_SPECIFIC_MODEL_NOT_INDEPENDENTLY_VALIDATED']),
      ...(rulesetReady ? [] : ['APPLICABLE_IFAB_RULESET_NOT_VERIFIED']),
    ],
    provenance: isObject(input.provenance) ? {
      sourceSha256: input.provenance.sourceSha256 ?? null,
      modelId: model?.id ?? null,
      modelSha256: model?.sha256 ?? null,
      firstPtsSeconds: input.provenance.firstPtsSeconds ?? null,
      lastPtsSeconds: input.provenance.lastPtsSeconds ?? null,
    } : null,
  });
}

function freezePacket(packet) {
  Object.freeze(packet.missingEvidence);
  Object.freeze(packet.reasons);
  if (packet.provenance) Object.freeze(packet.provenance);
  return Object.freeze(packet);
}
