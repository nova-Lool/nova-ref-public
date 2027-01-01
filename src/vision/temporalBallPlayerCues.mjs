/**
 * Temporal player/ball proximity cues from local generic COCO tracklets.
 *
 * These are image-plane triage cues only. Temporary tracklets are not stable
 * identities; proximity/approach is not contact, possession, a foul, or proof
 * of a referee-relevant event. This module never permits a verdict.
 */
export function findTemporalBallPlayerCues(temporalTracking, options = {}) {
  const nearDistance = options.nearDistance ?? 0.045;
  const minApproachDelta = options.minApproachDelta ?? 0.012;
  const maxPairGapSeconds = options.maxPairGapSeconds ?? 0.75;
  const minSharedObservations = options.minSharedObservations ?? 3;

  if (!temporalTracking || !Array.isArray(temporalTracking.tracks) ||
      !Array.isArray(temporalTracking.associationDiagnostics)) {
    throw new TypeError('INVALID_TEMPORAL_TRACKING_INPUT');
  }
  if (![nearDistance, minApproachDelta, maxPairGapSeconds].every(Number.isFinite) ||
      nearDistance < 0 || nearDistance > Math.SQRT2 ||
      minApproachDelta < 0 || minApproachDelta > Math.SQRT2 ||
      maxPairGapSeconds <= 0 ||
      !Number.isInteger(minSharedObservations) || minSharedObservations < 3) {
    throw new Error('INVALID_TEMPORAL_CUE_OPTIONS');
  }

  const ambiguousTrackIds = new Set();
  for (const diagnostic of temporalTracking.associationDiagnostics) {
    if (Array.isArray(diagnostic.trackIds)) {
      for (const id of diagnostic.trackIds) ambiguousTrackIds.add(id);
    }
    if (diagnostic.previousTrackId) ambiguousTrackIds.add(diagnostic.previousTrackId);
    if (diagnostic.newTrackId) ambiguousTrackIds.add(diagnostic.newTrackId);
  }

  const people = temporalTracking.tracks.filter(track =>
    track.label === 'person' && !ambiguousTrackIds.has(track.id));
  const balls = temporalTracking.tracks.filter(track =>
    track.label === 'sports ball' && !ambiguousTrackIds.has(track.id));
  const cues = [];

  for (const person of people) {
    const personByFrame = new Map(person.observations.map(item => [item.frameIndex, item]));
    for (const ball of balls) {
      const ballByFrame = new Map(ball.observations.map(item => [item.frameIndex, item]));
      const shared = [];
      for (const [frameIndex, personObservation] of personByFrame) {
        const ballObservation = ballByFrame.get(frameIndex);
        if (!ballObservation) continue;
        if (personObservation.timestampBasis !== 'actual' ||
            ballObservation.timestampBasis !== 'actual' ||
            Math.abs(personObservation.timestampSeconds - ballObservation.timestampSeconds) > 0.001) continue;
        const p = personObservation.detection;
        const b = ballObservation.detection;
        const point = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
        const dx = Math.max(p.x - point.x, 0, point.x - (p.x + p.width));
        const dy = Math.max(p.y - point.y, 0, point.y - (p.y + p.height));
        shared.push({
          frameIndex,
          timestampSeconds: personObservation.timestampSeconds,
          distance: Math.hypot(dx, dy),
        });
      }
      shared.sort((a, b) => a.timestampSeconds - b.timestampSeconds || a.frameIndex - b.frameIndex);
      if (shared.length < minSharedObservations) continue;
      const gaps = shared.slice(1).map((item, index) => item.timestampSeconds - shared[index].timestampSeconds);
      if (gaps.some(gap => gap <= 0 || gap > maxPairGapSeconds)) continue;
      const distances = shared.map(item => item.distance);
      const minDistance = Math.min(...distances);
      const approachDelta = distances[0] - minDistance;
      if (minDistance > nearDistance || approachDelta < minApproachDelta) continue;
      cues.push(Object.freeze({
        cueId: 'ball-approach-' + person.id + '-' + ball.id,
        cueType: 'BALL_APPROACHING_PLAYER_TRACKLET_CANDIDATE',
        startSeconds: shared[0].timestampSeconds,
        closestApproachSeconds: shared[distances.indexOf(minDistance)].timestampSeconds,
        endSeconds: shared[shared.length - 1].timestampSeconds,
        sharedObservationCount: shared.length,
        minimumImagePlaneDistance: round(minDistance),
        approachDelta: round(approachDelta),
        coordinateSpace: 'NORMALIZED_IMAGE_PLANE_ONLY',
        timestampBasis: 'actual',
        personTrackletId: person.id,
        ballTrackletId: ball.id,
        interpretation: 'UNVERIFIED_TEMPORAL_PROXIMITY_NOT_CONTACT',
        specialistEvidence: false,
        verdictPermitted: false,
      }));
    }
  }

  cues.sort((a, b) => a.closestApproachSeconds - b.closestApproachSeconds ||
    a.cueId.localeCompare(b.cueId));
  return Object.freeze({
    status: cues.length ? 'TEMPORAL_PROXIMITY_CUES_FOUND' : 'NO_QUALIFYING_TEMPORAL_PROXIMITY_CUES',
    scope: 'LOCAL_GENERIC_TRACKLET_TRIAGE_ONLY',
    verdictPermitted: false,
    cues: Object.freeze(cues),
    excludedAmbiguousTrackletCount: ambiguousTrackIds.size,
    limitations: Object.freeze([
      'Tracklets are temporary visual associations and are not stable player or ball identities.',
      'Image-plane proximity and approach do not prove physical contact, a touch, possession, a foul, or an offence.',
      'The estimate is not calibrated to pitch coordinates and is sensitive to camera perspective, occlusion, and detector error.',
      'Only shared observations with actual presentation timestamps and bounded temporal gaps are considered.',
      'No incident-specific model, IFAB interpretation, or referee verdict is evaluated.',
    ]),
  });
}

function round(value) { return Math.round(value * 1e6) / 1e6; }
