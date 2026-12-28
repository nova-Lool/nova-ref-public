/**
 * NOVA REF decision-evidence gate.
 *
 * This module deliberately evaluates evidence readiness only. It never issues a
 * refereeing verdict. Generic COCO detections are not evidence of a foul/offside.
 * Keep this pure and deterministic so it can be tested without video or network.
 */

/** @typedef {'OFFSIDE'|'FOUL'|'HANDBALL'|'PENALTY'|'GOAL_VALIDITY'|'VIOLENT_CONDUCT'|'DOGSO'|'BALL_OUT'|'OTHER'} IncidentType */
/** @typedef {'EVIDENCE_INTEGRITY_FAILED'|'INSUFFICIENT_EVIDENCE'|'OFFSIDE_GEOMETRY_NOT_VERIFIABLE'|'REFEREE_MODEL_NOT_VALIDATED'|'REVIEW_READY'} ReadinessStatus */

export const INCIDENT_TYPES = Object.freeze([
  'OFFSIDE',
  'FOUL',
  'HANDBALL',
  'PENALTY',
  'GOAL_VALIDITY',
  'VIOLENT_CONDUCT',
  'DOGSO',
  'BALL_OUT',
  'OTHER',
]);

export const READINESS_STATUSES = Object.freeze([
  'EVIDENCE_INTEGRITY_FAILED',
  'INSUFFICIENT_EVIDENCE',
  'OFFSIDE_GEOMETRY_NOT_VERIFIABLE',
  'REFEREE_MODEL_NOT_VALIDATED',
  'REVIEW_READY',
]);

const isFiniteNonNegative = (value) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

/**
 * @typedef {Object} EvidenceGateInput
 * @property {IncidentType} incidentType
 * @property {boolean} sourceIntegrityVerified
 * @property {number} usableFrameCount
 * @property {boolean} sourceTimestampsVerified
 * @property {boolean} relevantMomentVerified
 * @property {boolean} unobstructedRelevantView
 * @property {boolean} independentViewAvailable
 * @property {boolean} specializedModelValidated
 * @property {boolean} modelMatchesIncidentType
 * @property {boolean} modelCalibrationPassed
 * @property {boolean} humanReviewAvailable
 * @property {Object=} offside
 * @property {boolean} offside.cameraCalibrationVerified
 * @property {boolean} offside.pitchPlaneMappingVerified
 * @property {boolean} offside.ballContactMomentVerified
 * @property {boolean} offside.secondLastOpponentContextVerified
 * @property {boolean} offside.relevantBodyPartsVisible
 * @property {boolean} offside.measurementUncertaintyWithinTolerance
 * @property {number=} offside.maxPositionUncertaintyPixels
 * @property {number=} offside.allowedPositionUncertaintyPixels
 */

/**
 * @typedef {Object} EvidenceGateResult
 * @property {ReadinessStatus} status
 * @property {boolean} verdictPermitted
 * @property {boolean} humanReviewRequired
 * @property {string[]} reasons
 * @property {string[]} missingEvidence
 * @property {string} decision
 */

/**
 * Evaluate whether evidence is ready for a later validated decision workflow.
 * This function cannot issue a decision, even when all evidence gates pass.
 * @param {EvidenceGateInput} input
 * @returns {EvidenceGateResult}
 */
export function evaluateDecisionReadiness(input) {
  const reasons = [];
  const missingEvidence = [];

  if (!input || !INCIDENT_TYPES.includes(input.incidentType)) {
    return result('INSUFFICIENT_EVIDENCE', ['UNKNOWN_OR_UNSUPPORTED_INCIDENT_TYPE'], ['incidentType']);
  }

  if (input.sourceIntegrityVerified !== true) {
    return result('EVIDENCE_INTEGRITY_FAILED', ['SOURCE_OR_FRAME_INTEGRITY_NOT_VERIFIED'], ['verified source and frame hashes']);
  }

  if (!isFiniteNonNegative(input.usableFrameCount) || input.usableFrameCount < 1) {
    missingEvidence.push('at least one usable source frame');
  }
  if (input.sourceTimestampsVerified !== true) missingEvidence.push('verified source timestamps');
  if (input.relevantMomentVerified !== true) missingEvidence.push('verified incident moment');
  if (input.unobstructedRelevantView !== true) missingEvidence.push('unobstructed view of the relevant action');

  if (input.incidentType === 'OFFSIDE') {
    const geometry = input.offside;
    if (!geometry || typeof geometry !== 'object') {
      missingEvidence.push(
        'verified camera calibration',
        'verified pitch-plane mapping',
        'verified moment the ball was played',
        'verified second-last-opponent context',
        'visible relevant attacker body parts',
        'measurement uncertainty within validated tolerance',
      );
      return result('OFFSIDE_GEOMETRY_NOT_VERIFIABLE', ['OFFSIDE_GEOMETRY_INPUT_MISSING'], missingEvidence);
    }

    const geometryChecks = [
      ['cameraCalibrationVerified', 'verified camera calibration'],
      ['pitchPlaneMappingVerified', 'verified pitch-plane mapping'],
      ['ballContactMomentVerified', 'verified moment the ball was played'],
      ['secondLastOpponentContextVerified', 'verified second-last-opponent context'],
      ['relevantBodyPartsVisible', 'visible relevant attacker body parts'],
      ['measurementUncertaintyWithinTolerance', 'measurement uncertainty within validated tolerance'],
    ];
    for (const [key, label] of geometryChecks) {
      if (geometry[key] !== true) missingEvidence.push(label);
    }

    const maxUncertainty = geometry.maxPositionUncertaintyPixels;
    const allowedUncertainty = geometry.allowedPositionUncertaintyPixels;
    if (
      !isFiniteNonNegative(maxUncertainty) ||
      !isFiniteNonNegative(allowedUncertainty) ||
      maxUncertainty > allowedUncertainty
    ) {
      missingEvidence.push('quantified position uncertainty within the permitted tolerance');
    }

    if (missingEvidence.length > 0) {
      return result('OFFSIDE_GEOMETRY_NOT_VERIFIABLE', ['OFFSIDE_GEOMETRY_REQUIREMENTS_NOT_MET'], missingEvidence);
    }
  }

  if (input.independentViewAvailable !== true) {
    reasons.push('ONLY_ONE_VIEW_AVAILABLE; PARALLAX_OR_OCCLUSION_MAY_REMAIN');
  }

  if (missingEvidence.length > 0) {
    return result('INSUFFICIENT_EVIDENCE', reasons, missingEvidence);
  }

  // No incident-specific, independently validated model is currently shipped.
  // Even a complete evidence packet must never be turned into an automated verdict.
  if (
    input.specializedModelValidated !== true ||
    input.modelMatchesIncidentType !== true ||
    input.modelCalibrationPassed !== true
  ) {
    return result(
      'REFEREE_MODEL_NOT_VALIDATED',
      [...reasons, 'NO_VALIDATED_INCIDENT_SPECIFIC_MODEL_AVAILABLE'],
      [],
    );
  }

  // Deliberately do not return a verdict. This is an evidence-readiness gate only.
  return result('REVIEW_READY', [...reasons, 'EVIDENCE_PACKET_READY_FOR_REVIEW_ONLY'], []);
}

/**
 * @param {ReadinessStatus} status
 * @param {string[]} reasons
 * @param {string[]} missingEvidence
 * @returns {EvidenceGateResult}
 */
function result(status, reasons, missingEvidence) {
  return Object.freeze({
    status,
    verdictPermitted: false,
    humanReviewRequired: false,
    reasons: Object.freeze([...reasons]),
    missingEvidence: Object.freeze([...missingEvidence]),
    decision: 'NO_AUTOMATED_REFEREE_VERDICT',
  });
}
