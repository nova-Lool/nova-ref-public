/**
 * Research-only longitudinal geometry comparison for an offside-position candidate.
 * This is not an IFAB decision and does not assess active involvement.
 * Coordinates must already be calibrated to the same pitch axis and ball-play instant.
 */
export const OFFSIDE_GEOMETRY_RESEARCH_STATUS = Object.freeze({
  AHEAD: 'AHEAD_OF_REFERENCE_LINE',
  NOT_AHEAD: 'NOT_AHEAD_OF_REFERENCE_LINE',
  INDETERMINATE: 'GEOMETRY_INDETERMINATE',
});

export function compareOffsidePositionGeometry(input) {
  if (!input || input.coordinateSystem !== 'CALIBRATED_PITCH_LONGITUDINAL_METERS' ||
      input.timestampBasis !== 'actual' ||
      !Number.isFinite(input.ballPlayTimestampSeconds) || input.ballPlayTimestampSeconds < 0 ||
      !Number.isFinite(input.attackerLongitudinalMeters) ||
      !Number.isFinite(input.attackerUncertaintyMeters) || input.attackerUncertaintyMeters < 0 ||
      !Number.isFinite(input.ballLongitudinalMeters) ||
      !Number.isFinite(input.ballUncertaintyMeters) || input.ballUncertaintyMeters < 0 ||
      !Number.isFinite(input.secondLastOpponentLongitudinalMeters) ||
      !Number.isFinite(input.opponentUncertaintyMeters) || input.opponentUncertaintyMeters < 0 ||
      input.playableBodyPointVerified !== true ||
      input.pitchCalibrationVerified !== true ||
      input.ballPlayMomentVerified !== true ||
      input.secondLastOpponentVerified !== true) {
    return abstain('OFFSIDE_GEOMETRY_NOT_VERIFIABLE', 'REQUIRED_CALIBRATED_INPUT_MISSING_OR_UNVERIFIED');
  }

  // Increasing coordinates point toward the opponents' goal line.
  // Increasing coordinates point toward the opponents' goal line, so the reference is the farther-along (larger) coordinate.
  const reference = Math.max(input.ballLongitudinalMeters, input.secondLastOpponentLongitudinalMeters);
  // The reference can switch between ball/opponent within uncertainty.
  // Propagate the interval through min() rather than selecting only the nominal winner.
  const ballMin = input.ballLongitudinalMeters - input.ballUncertaintyMeters;
  const ballMax = input.ballLongitudinalMeters + input.ballUncertaintyMeters;
  const opponentMin = input.secondLastOpponentLongitudinalMeters - input.opponentUncertaintyMeters;
  const opponentMax = input.secondLastOpponentLongitudinalMeters + input.opponentUncertaintyMeters;
  const attackerMin = input.attackerLongitudinalMeters - input.attackerUncertaintyMeters;
  const attackerMax = input.attackerLongitudinalMeters + input.attackerUncertaintyMeters;
  const referenceMin = Math.max(ballMin, opponentMin);
  const referenceMax = Math.max(ballMax, opponentMax);

  if (attackerMin > referenceMax) {
    return Object.freeze({
      status: OFFSIDE_GEOMETRY_RESEARCH_STATUS.AHEAD,
      referenceLongitudinalMeters: reference,
      attackerIntervalMeters: Object.freeze([attackerMin, attackerMax]),
      referenceIntervalMeters: Object.freeze([referenceMin, referenceMax]),
      legalOffenceDetermined: false,
      reason: 'ATTACKER_POSITION_INTERVAL_STRICTLY_AHEAD_OF_REFERENCE_INTERVAL',
    });
  }
  if (attackerMax <= referenceMin) {
    return Object.freeze({
      status: OFFSIDE_GEOMETRY_RESEARCH_STATUS.NOT_AHEAD,
      referenceLongitudinalMeters: reference,
      attackerIntervalMeters: Object.freeze([attackerMin, attackerMax]),
      referenceIntervalMeters: Object.freeze([referenceMin, referenceMax]),
      legalOffenceDetermined: false,
      reason: 'ATTACKER_POSITION_INTERVAL_NOT_AHEAD_OF_REFERENCE_INTERVAL',
    });
  }
  return Object.freeze({
    status: OFFSIDE_GEOMETRY_RESEARCH_STATUS.INDETERMINATE,
    referenceLongitudinalMeters: reference,
    attackerIntervalMeters: Object.freeze([attackerMin, attackerMax]),
    referenceIntervalMeters: Object.freeze([referenceMin, referenceMax]),
    legalOffenceDetermined: false,
    reason: 'UNCERTAINTY_INTERVALS_OVERLAP',
  });
}

function abstain(status, reason) {
  return Object.freeze({ status, legalOffenceDetermined: false, reason });
}
