/**
 * Merge sparse candidate timestamps into bounded dense-decoding windows.
 * Pure planning only: this function does not infer a football incident.
 */
export function planDenseCandidateWindows(candidates, options = {}) {
  const preRollMs = options.preRollMs ?? 700;
  const postRollMs = options.postRollMs ?? 900;
  const maxWindows = options.maxWindows ?? 6;
  const maxFramesPerWindow = options.maxFramesPerWindow ?? 16;
  const intervalMs = options.intervalMs ?? 100;
  const durationMs = options.durationMs;
  if (!Array.isArray(candidates) ||
      ![preRollMs, postRollMs, maxWindows, maxFramesPerWindow, intervalMs, durationMs].every(Number.isFinite) ||
      preRollMs < 0 || postRollMs < 0 || !Number.isInteger(maxWindows) || maxWindows < 1 || maxWindows > 12 ||
      !Number.isInteger(maxFramesPerWindow) || maxFramesPerWindow < 1 || maxFramesPerWindow > 24 ||
      !Number.isInteger(intervalMs) || intervalMs < 100 || intervalMs > 1000 || durationMs <= 0) {
    throw new Error('INVALID_DENSE_WINDOW_OPTIONS');
  }
  const anchors = candidates.map(candidate => {
    if (!candidate || !Number.isFinite(candidate.timestampSeconds) || candidate.timestampSeconds < 0 ||
        !['actual', 'requested'].includes(candidate.timestampBasis)) {
      throw new Error('INVALID_DENSE_WINDOW_CANDIDATE');
    }
    const anchorMs = Math.min(durationMs, candidate.timestampSeconds * 1000);
    return {
      anchorMs,
      startMs: Math.max(0, Math.floor(anchorMs - preRollMs)),
      endMs: Math.min(durationMs, Math.ceil(anchorMs + postRollMs)),
      candidateId: String(candidate.candidateId ?? 'candidate'),
      sourceTimestampBasis: candidate.timestampBasis,
    };
  }).sort((a, b) => a.startMs - b.startMs);
  const merged = [];
  for (const item of anchors) {
    const last = merged[merged.length - 1];
    if (last && item.startMs <= last.endMs) {
      last.endMs = Math.max(last.endMs, item.endMs);
      last.candidateIds.push(item.candidateId);
      last.sourceTimestampBases.push(item.sourceTimestampBasis);
    } else {
      merged.push({
        startMs: item.startMs,
        endMs: item.endMs,
        candidateIds: [item.candidateId],
        sourceTimestampBases: [item.sourceTimestampBasis],
      });
    }
  }
  return merged.slice(0, maxWindows).map((window, index) => ({
    windowIndex: index + 1,
    ...window,
    intervalMs,
    maxFrames: Math.min(maxFramesPerWindow,
      Math.max(1, Math.ceil((window.endMs - window.startMs) / intervalMs) + 1)),
    status: 'PLANNED_FOR_LOCAL_DENSE_DECODE',
  }));
}

/** Return candidate IDs excluded when the planner reaches its window budget. */
export function findUnplannedDenseCandidateIds(candidates, plans) {
  if (!Array.isArray(candidates) || !Array.isArray(plans)) {
    throw new TypeError('DENSE_COVERAGE_INPUTS_MUST_BE_ARRAYS');
  }
  const plannedIds = new Set(plans.flatMap(plan =>
    Array.isArray(plan?.candidateIds) ? plan.candidateIds.map(String) : []));
  return candidates
    .filter(candidate => candidate && !plannedIds.has(String(candidate.candidateId ?? 'candidate')))
    .map(candidate => String(candidate.candidateId ?? 'candidate'));
}
