/**
 * Build a stable lookup from sampled frame/detection coordinates to temporary
 * visual tracklet IDs. These IDs are not player identities and must never be
 * used as specialist evidence or legal conclusions.
 */
export function buildTrackletObservationIndex(tracking) {
  const index = new Map();
  if (!tracking || !Array.isArray(tracking.tracks)) return index;
  for (const track of tracking.tracks) {
    if (!track || typeof track.id !== 'string' || !Array.isArray(track.observations)) continue;
    for (const observation of track.observations) {
      if (!Number.isInteger(observation?.frameIndex) || observation.frameIndex < 0 ||
          !Number.isInteger(observation?.detectionIndex) || observation.detectionIndex < 0) continue;
      const key = observation.frameIndex + ':' + observation.detectionIndex;
      if (!index.has(key)) index.set(key, track.id);
    }
  }
  return index;
}
