/**
 * Temporal coverage audit for sparse local video analysis.
 *
 * This reports sampling gaps only. It cannot prove that every event was observed,
 * and it never upgrades generic detections into football-event evidence.
 */
export function auditTemporalCoverage(frames, options = {}) {
  const maxAllowedGapSeconds = options.maxAllowedGapSeconds ?? 2.5;
  if (!Array.isArray(frames)) throw new TypeError('FRAMES_MUST_BE_ARRAY');
  if (!Number.isFinite(maxAllowedGapSeconds) || maxAllowedGapSeconds <= 0) {
    throw new Error('INVALID_MAX_ALLOWED_GAP');
  }
  if (frames.length === 0) {
    return Object.freeze({
      status: 'NO_TEMPORAL_COVERAGE',
      frameCount: 0,
      actualTimestampCount: 0,
      maxObservedGapSeconds: null,
      gapsOverLimit: 0,
      firstTimestampSeconds: null,
      lastTimestampSeconds: null,
      verdictPermitted: false,
      limitations: Object.freeze(['No sampled frames are available.', 'No event absence can be inferred.']),
    });
  }

  const ordered = frames.map((frame, index) => ({ ...frame, inputIndex: index }))
    .sort((a, b) => a.timestampSeconds - b.timestampSeconds || a.inputIndex - b.inputIndex);
  for (const frame of ordered) {
    if (!Number.isFinite(frame.timestampSeconds) || frame.timestampSeconds < 0 ||
        !['actual', 'requested'].includes(frame.timestampBasis)) {
      throw new Error('INVALID_TEMPORAL_COVERAGE_FRAME');
    }
  }

  const actual = ordered.filter(frame => frame.timestampBasis === 'actual');
  const gaps = [];
  for (let i = 1; i < actual.length; i += 1) {
    const gap = actual[i].timestampSeconds - actual[i - 1].timestampSeconds;
    if (gap < 0) throw new Error('NON_MONOTONIC_ACTUAL_TIMESTAMPS');
    gaps.push(gap);
  }
  const maxGap = gaps.length ? Math.max(...gaps) : null;
  const gapsOverLimit = gaps.filter(gap => gap > maxAllowedGapSeconds).length;
  const allActual = actual.length === ordered.length;
  const status = !allActual
    ? 'TEMPORAL_COVERAGE_UNVERIFIABLE'
    : actual.length < 2
      ? 'TEMPORAL_COVERAGE_INSUFFICIENT'
      : gapsOverLimit > 0
        ? 'TEMPORAL_COVERAGE_INCOMPLETE'
        : 'SAMPLED_TEMPORAL_COVERAGE_ONLY';

  return Object.freeze({
    status,
    frameCount: ordered.length,
    actualTimestampCount: actual.length,
    maxObservedGapSeconds: maxGap === null ? null : round(maxGap),
    maxAllowedGapSeconds,
    gapsOverLimit,
    firstTimestampSeconds: actual.length ? round(actual[0].timestampSeconds) : null,
    lastTimestampSeconds: actual.length ? round(actual[actual.length - 1].timestampSeconds) : null,
    verdictPermitted: false,
    limitations: Object.freeze([
      'A passing gap check describes sampled timestamps only; it is not exhaustive frame coverage.',
      'Brief incidents between sampled frames may be missed.',
      'No event, contact, offence, player identity, or referee decision is inferred.',
    ]),
  });
}

function round(value) {
  return Math.round(value * 1e6) / 1e6;
}
