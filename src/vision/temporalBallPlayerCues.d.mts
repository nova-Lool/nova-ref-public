export type TemporalBallPlayerCue = {
  cueId: string;
  cueType: 'BALL_APPROACHING_PLAYER_TRACKLET_CANDIDATE';
  startSeconds: number;
  closestApproachSeconds: number;
  endSeconds: number;
  sharedObservationCount: number;
  minimumImagePlaneDistance: number;
  approachDelta: number;
  coordinateSpace: 'NORMALIZED_IMAGE_PLANE_ONLY';
  timestampBasis: 'actual';
  personTrackletId: string;
  ballTrackletId: string;
  interpretation: 'UNVERIFIED_TEMPORAL_PROXIMITY_NOT_CONTACT';
  specialistEvidence: false;
  verdictPermitted: false;
};
export type TemporalBallPlayerCueResult = {
  status: 'TEMPORAL_PROXIMITY_CUES_FOUND' | 'NO_QUALIFYING_TEMPORAL_PROXIMITY_CUES';
  scope: 'LOCAL_GENERIC_TRACKLET_TRIAGE_ONLY';
  verdictPermitted: false;
  cues: readonly TemporalBallPlayerCue[];
  excludedAmbiguousTrackletCount: number;
  limitations: readonly string[];
};
export function findTemporalBallPlayerCues(
  temporalTracking: import('./temporalDetectionTracker.mjs').TemporalTracklets,
  options?: { nearDistance?: number; minApproachDelta?: number; maxPairGapSeconds?: number; minSharedObservations?: number },
): TemporalBallPlayerCueResult;
