/**
 * Temporal coverage audit for sparse local video analysis.
 * Reports sampling gaps and clip-boundary coverage only; never permits a verdict.
 */
export function auditTemporalCoverage(frames, options = {}) {
  const maxAllowedGapSeconds = options.maxAllowedGapSeconds ?? 2.5;
  const expectedDurationSeconds = options.expectedDurationSeconds ?? null;
  const boundaryToleranceSeconds = options.boundaryToleranceSeconds ?? 1.0;
  if (!Array.isArray(frames)) throw new TypeError('FRAMES_MUST_BE_ARRAY');
  if (!Number.isFinite(maxAllowedGapSeconds) || maxAllowedGapSeconds <= 0) {
    throw new Error('INVALID_MAX_ALLOWED_GAP');
  }
  if (expectedDurationSeconds !== null &&
      (!Number.isFinite(expectedDurationSeconds) || expectedDurationSeconds <= 0)) {
    throw new Error('INVALID_EXPECTED_DURATION');
  }
  if (!Number.isFinite(boundaryToleranceSeconds) || boundaryToleranceSeconds < 0) {
    throw new Error('INVALID_BOUNDARY_TOLERANCE');
  }
  if (frames.length === 0) {
    return Object.freeze({
      status: 'NO_TEMPORAL_COVERAGE', frameCount: 0, actualTimestampCount: 0,
      maxObservedGapSeconds: null, maxAllowedGapSeconds, gapsOverLimit: 0,
      firstTimestampSeconds: null, lastTimestampSeconds: null,
      expectedDurationSeconds,
      startBoundaryGapSeconds: null, endBoundaryGapSeconds: expectedDurationSeconds,
      boundaryToleranceSeconds, boundaryCoverage: expectedDurationSeconds === null ? 'UNKNOWN' : 'NOT_COVERED',
      verdictPermitted: false,
      limitations: Object.freeze(['No sampled frames are available.', 'No event absence can be inferred.']),
    });
  }

  for (const frame of frames) {
    if (!Number.isFinite(frame.timestampSeconds) || frame.timestampSeconds < 0 ||
        !['actual', 'requested'].includes(frame.timestampBasis)) {
      throw new Error('INVALID_TEMPORAL_COVERAGE_FRAME');
    }
  }
  const inputActual = frames.filter(frame => frame.timestampBasis === 'actual');
  for (let i = 1; i < inputActual.length; i += 1) {
    if (inputActual[i].timestampSeconds < inputActual[i - 1].timestampSeconds) {
      throw new Error('NON_MONOTONIC_ACTUAL_TIMESTAMPS');
    }
    if (inputActual[i].timestampSeconds === inputActual[i - 1].timestampSeconds) {
      throw new Error('DUPLICATE_ACTUAL_TIMESTAMPS');
    }
  }
  const ordered = frames.map((frame, index) => ({ ...frame, inputIndex: index }))
    .sort((a, b) => a.timestampSeconds - b.timestampSeconds || a.inputIndex - b.inputIndex);
  const actual = ordered.filter(frame => frame.timestampBasis === 'actual');
  const gaps = [];
  for (let i = 1; i < actual.length; i += 1) {
    gaps.push(actual[i].timestampSeconds - actual[i - 1].timestampSeconds);
  }
  const maxGap = gaps.length ? Math.max(...gaps) : null;
  const gapsOverLimit = gaps.filter(gap => gap > maxAllowedGapSeconds).length;
  const allActual = actual.length === ordered.length;
  const first = actual.length ? actual[0].timestampSeconds : null;
  const last = actual.length ? actual[actual.length - 1].timestampSeconds : null;
  const startBoundaryGap = first;
  const endBoundaryGap = expectedDurationSeconds === null || last === null
    ? null : Math.max(0, expectedDurationSeconds - last);
  const boundaryKnown = expectedDurationSeconds !== null && first !== null && last !== null;
  const boundaryCovered = boundaryKnown &&
    startBoundaryGap <= boundaryToleranceSeconds &&
    endBoundaryGap <= boundaryToleranceSeconds;
  const boundaryCoverage = !boundaryKnown ? 'UNKNOWN' : boundaryCovered ? 'WITHIN_TOLERANCE' : 'BOUNDARY_GAP';
  const status = !allActual
    ? 'TEMPORAL_COVERAGE_UNVERIFIABLE'
    : actual.length < 2
      ? 'TEMPORAL_COVERAGE_INSUFFICIENT'
      : gapsOverLimit > 0
        ? 'TEMPORAL_COVERAGE_INCOMPLETE'
        : boundaryKnown && !boundaryCovered
          ? 'TEMPORAL_BOUNDARY_INCOMPLETE'
          : 'SAMPLED_TEMPORAL_COVERAGE_ONLY';

  return Object.freeze({
    status, frameCount: ordered.length, actualTimestampCount: actual.length,
    maxObservedGapSeconds: maxGap === null ? null : round(maxGap),
    maxAllowedGapSeconds, gapsOverLimit,
    firstTimestampSeconds: first === null ? null : round(first),
    lastTimestampSeconds: last === null ? null : round(last),
    expectedDurationSeconds,
    startBoundaryGapSeconds: startBoundaryGap === null ? null : round(startBoundaryGap),
    endBoundaryGapSeconds: endBoundaryGap === null ? null : round(endBoundaryGap),
    boundaryToleranceSeconds, boundaryCoverage, verdictPermitted: false,
    limitations: Object.freeze([
      'A passing gap check describes sampled timestamps only; it is not exhaustive frame coverage.',
      'Clip-start and clip-end gaps are checked only when verified source duration is available.',
      'Brief incidents between sampled frames may be missed.',
      'No event, contact, offence, player identity, or referee decision is inferred.',
    ]),
  });
}
function round(value) { return Math.round(value * 1e6) / 1e6; }
