import test from 'node:test';
import assert from 'node:assert/strict';
import { compareOffsidePositionGeometry, OFFSIDE_GEOMETRY_RESEARCH_STATUS as S } from '../src/referee/offsideGeometryResearch.mjs';

const base = {
  coordinateSystem: 'CALIBRATED_PITCH_LONGITUDINAL_METERS',
  timestampBasis: 'actual',
  ballPlayTimestampSeconds: 12.4,
  attackerLongitudinalMeters: 42,
  attackerUncertaintyMeters: 0.1,
  ballLongitudinalMeters: 35,
  ballUncertaintyMeters: 0.1,
  secondLastOpponentLongitudinalMeters: 40,
  opponentUncertaintyMeters: 0.1,
  playableBodyPointVerified: true,
  pitchCalibrationVerified: true,
  ballPlayMomentVerified: true,
  secondLastOpponentVerified: true,
};

test('classifies only a clearly separated attacker interval as ahead of reference', () => {
  const result = compareOffsidePositionGeometry(base);
  assert.equal(result.status, S.AHEAD);
  assert.equal(result.legalOffenceDetermined, false);
});

test('uses the ball or second-last opponent whichever is nearer the goal line', () => {
  const result = compareOffsidePositionGeometry({
    ...base, attackerLongitudinalMeters: 39, attackerUncertaintyMeters: 0.1,
  });
  assert.equal(result.status, S.NOT_AHEAD);
});

test('abstains when uncertainty intervals overlap', () => {
  const result = compareOffsidePositionGeometry({
    ...base, attackerLongitudinalMeters: 40.05, attackerUncertaintyMeters: 0.2,
  });
  assert.equal(result.status, S.INDETERMINATE);
  assert.equal(result.legalOffenceDetermined, false);
});

test('abstains when pitch calibration or playable body point is not verified', () => {
  assert.equal(compareOffsidePositionGeometry({ ...base, pitchCalibrationVerified: false }).status,
    'OFFSIDE_GEOMETRY_NOT_VERIFIABLE');
  assert.equal(compareOffsidePositionGeometry({ ...base, playableBodyPointVerified: false }).status,
    'OFFSIDE_GEOMETRY_NOT_VERIFIABLE');
});

test('rejects requested timestamps rather than treating them as actual source time', () => {
  assert.equal(compareOffsidePositionGeometry({ ...base, timestampBasis: 'requested' }).status,
    'OFFSIDE_GEOMETRY_NOT_VERIFIABLE');
});

test('rejects uncalibrated pixel coordinates', () => {
  assert.equal(compareOffsidePositionGeometry({
    ...base, coordinateSystem: 'NORMALIZED_IMAGE_PIXELS',
  }).status, 'OFFSIDE_GEOMETRY_NOT_VERIFIABLE');
});
