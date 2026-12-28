export type TemporalDetection = { label: string; score: number; x: number; y: number; width: number; height: number };
export type TemporalFrame = { index: number; timestampSeconds: number; timestampBasis: 'actual' | 'requested'; detections: TemporalDetection[] };
export type TrackletMotionEstimate =
  | { status: 'INSUFFICIENT_ACTUAL_TIMESTAMPS'; sampleCount: number; coordinateSpace: 'NORMALIZED_IMAGE_PLANE_ONLY' }
  | { status: 'IMAGE_PLANE_MOTION_ESTIMATE_ONLY'; sampleCount: number; durationSeconds: number; velocityXPerSecond: number; velocityYPerSecond: number; speedNormalizedPerSecond: number; directionDegrees: number; displacementX: number; displacementY: number; coordinateSpace: 'NORMALIZED_IMAGE_PLANE_ONLY' };
export type TemporalTracklets = { status: 'SAMPLED_FRAME_TRACKLETS_ONLY'; method: string; maxGapSeconds: number; tracks: Array<{ id: string; label: string; observationCount: number; startSeconds: number; endSeconds: number; motion: TrackletMotionEstimate; observations: Array<{ frameIndex: number; timestampSeconds: number; timestampBasis: 'actual' | 'requested'; detectionIndex: number; detection: TemporalDetection }> }>; limitations: string[] };
export function buildTemporalTracklets(frames: TemporalFrame[], options?: { maxGapSeconds?: number; maxCenterDistance?: number; minIoU?: number }): TemporalTracklets;

export type FramePerformanceSummary = { measuredFrames: number; totalInferenceMs: number; meanInferenceMs: number; p50InferenceMs: number; p95InferenceMs: number; pipelineElapsedMs: number; sampledInferenceFps: number | null; scope: 'SAMPLED_LOCAL_ANDROID_INFERENCE_ONLY' };
export function summarizeFramePerformance(inferenceDurationsMs: number[], pipelineElapsedMs: number): FramePerformanceSummary;
