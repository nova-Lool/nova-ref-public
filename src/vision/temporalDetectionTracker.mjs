// Deterministic short-horizon association for generic object detections.
// Track IDs are temporary visual tracklets, never player identities.
export function buildTemporalTracklets(frames, options = {}) {
  const maxGapSeconds = options.maxGapSeconds ?? 2.5;
  const maxCenterDistance = options.maxCenterDistance ?? 0.16;
  const minIoU = options.minIoU ?? 0.02;
  const ambiguityMargin = options.ambiguityMargin ?? 0.06;
  if (!Array.isArray(frames)) throw new TypeError('FRAMES_MUST_BE_ARRAY');
  if (!Number.isFinite(maxGapSeconds) || maxGapSeconds <= 0 ||
      !Number.isFinite(maxCenterDistance) || maxCenterDistance < 0 || maxCenterDistance > Math.SQRT2 ||
      !Number.isFinite(minIoU) || minIoU < 0 || minIoU > 1 ||
      !Number.isFinite(ambiguityMargin) || ambiguityMargin < 0 || ambiguityMargin > 1) {
    throw new Error('INVALID_TRACKING_OPTIONS');
  }
  const ordered = frames.map((frame, index) => ({ ...frame, _inputIndex: index }))
    .sort((a, b) => a.timestampSeconds - b.timestampSeconds || a._inputIndex - b._inputIndex);
  for (const frame of ordered) {
    if (!Number.isFinite(frame.timestampSeconds) || frame.timestampSeconds < 0 ||
        !Number.isInteger(frame.index) || frame.index < 0 ||
        !['actual', 'requested'].includes(frame.timestampBasis) ||
        !Array.isArray(frame.detections)) throw new Error('INVALID_TEMPORAL_FRAME');
    for (const d of frame.detections) {
      if (!['person', 'sports ball'].includes(d.label) ||
          ![d.x, d.y, d.width, d.height, d.score].every(Number.isFinite) ||
          d.width <= 0 || d.height <= 0 || d.score < 0 || d.score > 1 ||
          d.x < 0 || d.y < 0 || d.x + d.width > 1.000001 ||
          d.y + d.height > 1.000001) throw new Error('INVALID_GENERIC_DETECTION');
    }
  }
  const tracks = [];
  const associationDiagnostics = [];
  let nextId = 1;
  for (const frame of ordered) {
    const candidates = [];
    for (const track of tracks) {
      const last = track.observations[track.observations.length - 1];
      const gap = frame.timestampSeconds - last.timestampSeconds;
      if (gap < 0 || gap > maxGapSeconds) continue;
      for (let detectionIndex = 0; detectionIndex < frame.detections.length; detectionIndex += 1) {
        const detection = frame.detections[detectionIndex];
        if (detection.label !== track.label) continue;
        const a = center(last.detection), b = center(detection);
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        const overlap = iou(last.detection, detection);
        if (distance <= maxCenterDistance || overlap >= minIoU) {
          candidates.push({ track, detectionIndex, distance, overlap,
            cost: distance - overlap * 0.35 + gap * 0.01 });
        }
      }
    }
    candidates.sort((a, b) => a.cost - b.cost || a.track.id.localeCompare(b.track.id) || a.detectionIndex - b.detectionIndex);
    // Surface near-ties instead of presenting greedy choices as reliable associations.
    const byDetection = new Map();
    const byTrack = new Map();
    for (const candidate of candidates) {
      const detectionEdges = byDetection.get(candidate.detectionIndex) ?? [];
      detectionEdges.push(candidate);
      byDetection.set(candidate.detectionIndex, detectionEdges);
      const trackEdges = byTrack.get(candidate.track.id) ?? [];
      trackEdges.push(candidate);
      byTrack.set(candidate.track.id, trackEdges);
    }
    for (const [detectionIndex, edges] of byDetection) {
      if (edges.length > 1 && edges[1].cost - edges[0].cost <= ambiguityMargin) {
        associationDiagnostics.push({ frameIndex: frame.index, timestampSeconds: frame.timestampSeconds,
          type: 'AMBIGUOUS_TRACK_COMPETITION_FOR_DETECTION',
          trackIds: edges.slice(0, 2).map(edge => edge.track.id),
          detectionIndices: [detectionIndex], costMargin: edges[1].cost - edges[0].cost });
      }
    }
    for (const [trackId, edges] of byTrack) {
      if (edges.length > 1 && edges[1].cost - edges[0].cost <= ambiguityMargin) {
        associationDiagnostics.push({ frameIndex: frame.index, timestampSeconds: frame.timestampSeconds,
          type: 'AMBIGUOUS_DETECTION_COMPETITION_FOR_TRACK',
          trackIds: [trackId],
          detectionIndices: edges.slice(0, 2).map(edge => edge.detectionIndex),
          costMargin: edges[1].cost - edges[0].cost });
      }
    }
    const usedTracks = new Set(), usedDetections = new Set();
    for (const candidate of candidates) {
      if (usedTracks.has(candidate.track.id) || usedDetections.has(candidate.detectionIndex)) continue;
      candidate.track.observations.push(observation(frame, candidate.detectionIndex));
      usedTracks.add(candidate.track.id);
      usedDetections.add(candidate.detectionIndex);
    }
    frame.detections.forEach((_, detectionIndex) => {
      if (usedDetections.has(detectionIndex)) return;
      const detection = frame.detections[detectionIndex];
      const possibleBreaks = tracks.map(track => {
        const last = track.observations[track.observations.length - 1];
        const gap = frame.timestampSeconds - last.timestampSeconds;
        if (track.label !== detection.label || gap <= 0) return null;
        const a = center(last.detection), b = center(detection);
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        const overlap = iou(last.detection, detection);
        if (gap > maxGapSeconds && distance <= maxCenterDistance) {
          return { track, gap, distance, overlap, reason: 'TEMPORAL_GAP_EXCEEDED' };
        }
        if (gap <= maxGapSeconds && distance > maxCenterDistance &&
            overlap < minIoU && distance <= maxCenterDistance * 2) {
          return { track, gap, distance, overlap, reason: 'SPATIAL_ASSOCIATION_GATE_EXCEEDED' };
        }
        return null;
      }).filter(Boolean).sort((a, b) => a.distance - b.distance || a.gap - b.gap);
      const newId = 'track-' + String(nextId++).padStart(4, '0');
      if (possibleBreaks.length > 0) {
        const nearest = possibleBreaks[0];
        associationDiagnostics.push({
          frameIndex: frame.index,
          timestampSeconds: frame.timestampSeconds,
          type: 'POSSIBLE_TRACKLET_FRAGMENTATION',
          previousTrackId: nearest.track.id,
          newTrackId: newId,
          detectionIndex,
          reason: nearest.reason,
          centerDistance: nearest.distance,
          temporalGapSeconds: nearest.gap,
          iou: nearest.overlap,
        });
      }
      tracks.push({
        id: newId,
        label: detection.label,
        observations: [observation(frame, detectionIndex)],
      });
    });
  }
  const publicTracks = tracks.map(track => ({
    motion: estimateImagePlaneMotion(track.observations),

    id: track.id,
    label: track.label,
    observationCount: track.observations.length,
    startSeconds: track.observations[0].timestampSeconds,
    endSeconds: track.observations[track.observations.length - 1].timestampSeconds,
    observations: track.observations,
  }));
  return {
    status: 'SAMPLED_FRAME_TRACKLETS_ONLY',
    method: 'GREEDY_IOU_AND_NORMALIZED_CENTER_DISTANCE',
    maxGapSeconds,
    associationDiagnostics,
    tracks: publicTracks,
    limitations: [
      'Track IDs are temporary visual associations, not player or referee identities.',
      'Association is based only on the saved sparse frame sample; it is not continuous full-video tracking.',
      'Occlusion, camera motion, perspective changes, and crossing objects can break or swap tracklets.',
      'Near-tied greedy associations are reported as ambiguous; diagnostics do not resolve identity or prove continuity.',
      'Generic COCO detections do not establish contact, intent, a foul, offside, or any referee decision.',
    ],
  };
}

/**
 * Estimate image-plane motion only when at least three observations carry
 * decoder-derived presentation timestamps. Requested extraction times are
 * deliberately excluded: they are not reliable motion measurements.
 */
function estimateImagePlaneMotion(observations) {
  const actual = observations.filter(item => item.timestampBasis === 'actual');
  if (actual.length < 3) {
    return { status: 'INSUFFICIENT_ACTUAL_TIMESTAMPS', sampleCount: actual.length,
      coordinateSpace: 'NORMALIZED_IMAGE_PLANE_ONLY' };
  }
  const points = actual.map(item => {
    const c = center(item.detection);
    return { t: item.timestampSeconds, x: c.x, y: c.y };
  });
  const t0 = points[0].t;
  const times = points.map(point => point.t - t0);
  const meanT = times.reduce((sum, value) => sum + value, 0) / times.length;
  const meanX = points.reduce((sum, point) => sum + point.x, 0) / points.length;
  const meanY = points.reduce((sum, point) => sum + point.y, 0) / points.length;
  const denominator = times.reduce((sum, value) => sum + (value - meanT) ** 2, 0);
  const durationSeconds = points[points.length - 1].t - points[0].t;
  if (!(durationSeconds > 0) || !(denominator > 0)) {
    return { status: 'INSUFFICIENT_ACTUAL_TIMESTAMPS', sampleCount: actual.length,
      coordinateSpace: 'NORMALIZED_IMAGE_PLANE_ONLY' };
  }
  const velocityXPerSecond = points.reduce((sum, point, index) =>
    sum + (times[index] - meanT) * (point.x - meanX), 0) / denominator;
  const velocityYPerSecond = points.reduce((sum, point, index) =>
    sum + (times[index] - meanT) * (point.y - meanY), 0) / denominator;
  const first = points[0], last = points[points.length - 1];
  const displacementX = last.x - first.x;
  const displacementY = last.y - first.y;
  return {
    status: 'IMAGE_PLANE_MOTION_ESTIMATE_ONLY',
    sampleCount: actual.length,
    durationSeconds,
    velocityXPerSecond,
    velocityYPerSecond,
    speedNormalizedPerSecond: Math.hypot(velocityXPerSecond, velocityYPerSecond),
    directionDegrees: (Math.atan2(velocityYPerSecond, velocityXPerSecond) * 180 / Math.PI + 360) % 360,
    displacementX,
    displacementY,
    coordinateSpace: 'NORMALIZED_IMAGE_PLANE_ONLY',
  };
}
function center(d) { return { x: d.x + d.width / 2, y: d.y + d.height / 2 }; }
function iou(a, b) {
  const left = Math.max(a.x, b.x), top = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  const intersection = Math.max(0, right - left) * Math.max(0, bottom - top);
  const union = a.width * a.height + b.width * b.height - intersection;
  return union > 0 ? intersection / union : 0;
}
function observation(frame, detectionIndex) {
  return { frameIndex: frame.index, timestampSeconds: frame.timestampSeconds,
    timestampBasis: frame.timestampBasis, detectionIndex,
    detection: frame.detections[detectionIndex] };
}

 
// Runtime measurements describe the sampled local pipeline only, not detector accuracy.
export function summarizeFramePerformance(inferenceDurationsMs, pipelineElapsedMs) {
  if (!Array.isArray(inferenceDurationsMs) || inferenceDurationsMs.length === 0 ||
      !inferenceDurationsMs.every(value => Number.isFinite(value) && value >= 0) ||
      !Number.isFinite(pipelineElapsedMs) || pipelineElapsedMs < 0) {
    throw new Error('INVALID_PERFORMANCE_MEASUREMENTS');
  }
  const sorted = [...inferenceDurationsMs].sort((a, b) => a - b);
  const percentile = p => sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)];
  const totalInferenceMs = sorted.reduce((sum, value) => sum + value, 0);
  return {
    measuredFrames: sorted.length,
    totalInferenceMs,
    meanInferenceMs: totalInferenceMs / sorted.length,
    p50InferenceMs: percentile(0.50),
    p95InferenceMs: percentile(0.95),
    pipelineElapsedMs,
    sampledInferenceFps: pipelineElapsedMs > 0 ? sorted.length / (pipelineElapsedMs / 1000) : null,
    scope: 'SAMPLED_LOCAL_ANDROID_INFERENCE_ONLY',
  };
}
