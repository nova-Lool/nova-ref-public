/**
 * Build conservative image-plane path trails from saved anonymous tracklets.
 * This is a visualization aid only: it does not infer pitch coordinates,
 * physical trajectories, contact, identity, or referee decisions.
 */
export function buildTrackletPathTrails(temporalTracking, options = {}) {
  const maxGapSeconds = options.maxGapSeconds ?? 2.5;
  const maxPointsPerTrack = options.maxPointsPerTrack ?? 24;
  if (!Number.isFinite(maxGapSeconds) || maxGapSeconds <= 0 ||
      !Number.isInteger(maxPointsPerTrack) || maxPointsPerTrack < 2 || maxPointsPerTrack > 200) {
    throw new Error('INVALID_TRACKLET_PATH_OPTIONS');
  }
  const byFrame = new Map();
  if (!temporalTracking || !Array.isArray(temporalTracking.tracks)) {
    return { status: 'NO_TRACKLET_PATHS', coordinateSpace: 'NORMALIZED_IMAGE_PLANE_ONLY', segmentsByFrame: {} };
  }
  for (const track of temporalTracking.tracks) {
    const observations = Array.isArray(track.observations) ? track.observations
      .filter(item => item && item.timestampBasis === 'actual' &&
        Number.isFinite(item.timestampSeconds) && Number.isInteger(item.frameIndex) &&
        item.detection && [item.detection.x,item.detection.y,item.detection.width,item.detection.height]
          .every(Number.isFinite) &&
        item.detection.width > 0 && item.detection.height > 0 &&
        item.detection.x >= 0 && item.detection.y >= 0 &&
        item.detection.x + item.detection.width <= 1.000001 &&
        item.detection.y + item.detection.height <= 1.000001)
      .sort((a,b) => a.timestampSeconds - b.timestampSeconds)
      .slice(-maxPointsPerTrack) : [];
    for (let i = 1; i < observations.length; i += 1) {
      const previous = observations[i-1], current = observations[i];
      const gapSeconds = current.timestampSeconds - previous.timestampSeconds;
      if (!(gapSeconds > 0) || gapSeconds > maxGapSeconds) continue;
      const a = { x: previous.detection.x + previous.detection.width/2,
        y: previous.detection.y + previous.detection.height/2 };
      const b = { x: current.detection.x + current.detection.width/2,
        y: current.detection.y + current.detection.height/2 };
      const list = byFrame.get(current.frameIndex) ?? [];
      list.push({ trackId: track.id, label: track.label, from: a, to: b,
        fromTimestampSeconds: previous.timestampSeconds,
        toTimestampSeconds: current.timestampSeconds, gapSeconds });
      byFrame.set(current.frameIndex, list);
    }
  }
  const segmentsByFrame = Object.fromEntries([...byFrame.entries()].map(([key,value]) => [String(key),value]));
  return { status: Object.keys(segmentsByFrame).length ? 'IMAGE_PLANE_PATH_TRAILS_READY' : 'NO_VERIFIABLE_PATH_SEGMENTS',
    coordinateSpace: 'NORMALIZED_IMAGE_PLANE_ONLY', segmentsByFrame,
    limitations: ['Only consecutive anonymous tracklet observations with actual decoder PTS are connected.',
      'Gaps above the configured threshold are not bridged.',
      'Camera motion, zoom, perspective, occlusion, and identity switches are not compensated.',
      'Trails are normalized image-plane visualization, not calibrated pitch paths or physical trajectories.',
      'Trails do not establish contact, offside, a foul, or any referee decision.'] };
}
