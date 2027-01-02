/**
 * Incremental bounded-state visual tracklets for locally detected generic COCO objects.
 * IDs are temporary tracklets, not player identities. This module never evaluates
 * contact, offside, fouls, intent, or referee decisions.
 */
export function createIncrementalTrackerState(options = {}) {
  const maxGapSeconds = options.maxGapSeconds ?? 2.5;
  const maxCenterDistance = options.maxCenterDistance ?? 0.16;
  const minIoU = options.minIoU ?? 0.02;
  if (!Number.isFinite(maxGapSeconds) || maxGapSeconds <= 0 ||
      !Number.isFinite(maxCenterDistance) || maxCenterDistance < 0 || maxCenterDistance > Math.SQRT2 ||
      !Number.isFinite(minIoU) || minIoU < 0 || minIoU > 1) {
    throw new Error('INVALID_TRACKING_OPTIONS');
  }
  return {
    schemaVersion: 1,
    method: 'GREEDY_IOU_AND_NORMALIZED_CENTER_DISTANCE_INCREMENTAL',
    maxGapSeconds,
    maxCenterDistance,
    minIoU,
    nextTrackNumber: 1,
    lastSequence: 0,
    lastTimestampSeconds: -1,
    tracks: [],
    diagnostics: { ambiguousFrameCount: 0, fragmentedTrackletCount: 0, rejectedOutOfOrderFrames: 0 },
    scope: 'GENERIC_COCO_TRACKLETS_ONLY',
    verdictPermitted: false,
  };
}

export function advanceIncrementalTracker(state, frame) {
  validateState(state);
  if (!frame || !Number.isInteger(frame.sequence) || frame.sequence < 1 ||
      !Number.isFinite(frame.timestampSeconds) || frame.timestampSeconds < 0 ||
      !Array.isArray(frame.detections)) throw new Error('INVALID_INCREMENTAL_TRACKER_FRAME');
  if (frame.sequence <= state.lastSequence) {
    if (frame.sequence === state.lastSequence) return state;
    throw new Error('TRACKER_SEQUENCE_REGRESSION');
  }
  if (frame.timestampSeconds <= state.lastTimestampSeconds && state.lastSequence > 0) {
    throw new Error('TRACKER_TIMESTAMP_REGRESSION');
  }
  const detections = frame.detections;
  for (const d of detections) {
    if (!['person', 'sports ball'].includes(d.label) ||
        ![d.x, d.y, d.width, d.height, d.score].every(Number.isFinite) ||
        d.width <= 0 || d.height <= 0 || d.score < 0 || d.score > 1 ||
        d.x < 0 || d.y < 0 || d.x + d.width > 1.000001 || d.y + d.height > 1.000001) {
      throw new Error('INVALID_GENERIC_DETECTION');
    }
  }
  const active = state.tracks.filter(track =>
    frame.timestampSeconds - track.lastTimestampSeconds <= state.maxGapSeconds);
  const candidates = [];
  for (const track of active) {
    for (let detectionIndex = 0; detectionIndex < detections.length; detectionIndex += 1) {
      const detection = detections[detectionIndex];
      if (track.label !== detection.label) continue;
      const distance = centerDistance(track.lastDetection, detection);
      const overlap = iou(track.lastDetection, detection);
      if (distance <= state.maxCenterDistance || overlap >= state.minIoU) {
        candidates.push({ track, detectionIndex, distance, overlap,
          cost: distance - overlap * 0.35 +
            (frame.timestampSeconds - track.lastTimestampSeconds) * 0.01 });
      }
    }
  }
  candidates.sort((a, b) => a.cost - b.cost ||
    a.track.id.localeCompare(b.track.id) || a.detectionIndex - b.detectionIndex);
  const byDetection = new Map();
  const byTrack = new Map();
  for (const edge of candidates) {
    const d = byDetection.get(edge.detectionIndex) ?? [];
    d.push(edge); byDetection.set(edge.detectionIndex, d);
    const t = byTrack.get(edge.track.id) ?? [];
    t.push(edge); byTrack.set(edge.track.id, t);
  }
  let ambiguous = false;
  for (const edges of byDetection.values()) {
    if (edges.length > 1 && edges[1].cost - edges[0].cost <= 0.06) ambiguous = true;
  }
  for (const edges of byTrack.values()) {
    if (edges.length > 1 && edges[1].cost - edges[0].cost <= 0.06) ambiguous = true;
  }
  const usedTracks = new Set();
  const usedDetections = new Set();
  const updates = new Map();
  for (const edge of candidates) {
    if (usedTracks.has(edge.track.id) || usedDetections.has(edge.detectionIndex)) continue;
    usedTracks.add(edge.track.id);
    usedDetections.add(edge.detectionIndex);
    updates.set(edge.track.id, edge.detectionIndex);
  }
  const tracks = state.tracks.filter(track =>
    frame.timestampSeconds - track.lastTimestampSeconds <= state.maxGapSeconds);
  for (const track of tracks) {
    const detectionIndex = updates.get(track.id);
    if (detectionIndex === undefined) continue;
    const detection = detections[detectionIndex];
    track.lastDetection = { ...detection };
    track.lastSequence = frame.sequence;
    track.lastTimestampSeconds = frame.timestampSeconds;
    track.observationCount += 1;
  }
  for (let detectionIndex = 0; detectionIndex < detections.length; detectionIndex += 1) {
    if (usedDetections.has(detectionIndex)) continue;
    const detection = detections[detectionIndex];
    const id = 'track-' + String(state.nextTrackNumber++).padStart(6, '0');
    tracks.push({
      id,
      label: detection.label,
      firstSequence: frame.sequence,
      lastSequence: frame.sequence,
      startSeconds: frame.timestampSeconds,
      lastTimestampSeconds: frame.timestampSeconds,
      observationCount: 1,
      lastDetection: { ...detection },
    });
  }
  return {
    ...state,
    lastSequence: frame.sequence,
    lastTimestampSeconds: frame.timestampSeconds,
    tracks,
    diagnostics: {
      ambiguousFrameCount: state.diagnostics.ambiguousFrameCount + (ambiguous ? 1 : 0),
      fragmentedTrackletCount: state.diagnostics.fragmentedTrackletCount +
        detections.filter((_, index) => !usedDetections.has(index)).length,
      rejectedOutOfOrderFrames: state.diagnostics.rejectedOutOfOrderFrames,
    },
  };
}

export function validateState(state) {
  if (!state || state.schemaVersion !== 1 ||
      state.method !== 'GREEDY_IOU_AND_NORMALIZED_CENTER_DISTANCE_INCREMENTAL' ||
      !Number.isInteger(state.nextTrackNumber) || state.nextTrackNumber < 1 ||
      !Number.isInteger(state.lastSequence) || state.lastSequence < 0 ||
      !Number.isFinite(state.lastTimestampSeconds) ||
      !Array.isArray(state.tracks) || !state.diagnostics ||
      state.scope !== 'GENERIC_COCO_TRACKLETS_ONLY' || state.verdictPermitted !== false) {
    throw new Error('INVALID_INCREMENTAL_TRACKER_STATE');
  }
  for (const track of state.tracks) {
    if (!track || typeof track.id !== 'string' ||
        !['person', 'sports ball'].includes(track.label) ||
        !Number.isInteger(track.observationCount) || track.observationCount < 1 ||
        !Number.isInteger(track.lastSequence) || track.lastSequence > state.lastSequence ||
        !Number.isFinite(track.lastTimestampSeconds) ||
        !track.lastDetection) throw new Error('INVALID_INCREMENTAL_TRACK');
  }
  return true;
}

export function summarizeIncrementalTracker(state) {
  validateState(state);
  return {
    status: 'INCREMENTAL_GENERIC_TRACKLETS_ONLY',
    method: state.method,
    processedFrames: state.lastSequence,
    activeTrackletCount: state.tracks.length,
    tracks: state.tracks.map(track => ({
      id: track.id,
      label: track.label,
      observationCount: track.observationCount,
      startSeconds: track.startSeconds,
      lastTimestampSeconds: track.lastTimestampSeconds,
      lastSequence: track.lastSequence,
    })),
    diagnostics: { ...state.diagnostics },
    scope: state.scope,
    verdictPermitted: false,
    limitations: [
      'Only the latest detection per active tracklet is retained; complete observation history is not stored in tracker memory.',
      'Tracklet IDs are temporary visual associations, not player identities.',
      'Greedy image-plane association is sensitive to occlusion, camera motion, crossings, and detector errors.',
      'Generic object detections do not establish contact, possession, a foul, offside, or any referee decision.',
    ],
  };
}

function center(d) { return { x: d.x + d.width / 2, y: d.y + d.height / 2 }; }
function centerDistance(a, b) {
  const x = center(a), y = center(b);
  return Math.hypot(x.x - y.x, x.y - y.y);
}
function iou(a, b) {
  const left = Math.max(a.x, b.x), top = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  const intersection = Math.max(0, right - left) * Math.max(0, bottom - top);
  const union = a.width * a.height + b.width * b.height - intersection;
  return union > 0 ? intersection / union : 0;
}
