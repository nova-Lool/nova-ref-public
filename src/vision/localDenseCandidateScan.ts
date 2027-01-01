import { getLocalEvidenceSource } from '../evidence/localEvidenceStore';
import {
  decodeLocalVideoFrames,
  detectLocalFrame,
  deleteLocalDecodedFrameJob,
  probeLocalVideo,
  type LocalFrameDetectionResult,
} from './localObjectDetection';
import { findUnplannedDenseCandidateIds, planDenseCandidateWindows } from './denseCandidateWindowPlanner.mjs';

export type SparseCandidateAnchor = {
  candidateId: string;
  timestampSeconds: number;
  timestampBasis: 'actual' | 'requested';
};

export type DenseCandidateWindowResult = {
  windowIndex: number;
  candidateIds: string[];
  startMs: number;
  endMs: number;
  decodedFrameCount: number;
  inferenceResults: LocalFrameDetectionResult[];
  status: 'DENSE_LOCAL_SCAN_COMPLETED' | 'NO_DENSE_FRAMES_DECODED' | 'DENSE_SCAN_PARTIAL';
};

export type DenseCandidateScanResult = {
  status: 'LOCAL_DENSE_CANDIDATE_SCAN_COMPLETED' | 'LOCAL_DENSE_CANDIDATE_SCAN_PARTIAL';
  sourceVideoSha256: string;
  durationMs: number;
  windows: DenseCandidateWindowResult[];
  totalDecodedFrames: number;
  totalInferenceMs: number;
  unscannedCandidateIds: string[];
  scope: 'LOCAL_GENERIC_COCO_DENSE_RESCAN_ONLY';
  verdictPermitted: false;
  decision: 'NO_AUTOMATED_REFEREE_VERDICT';
  limitations: string[];
};

/**
 * Re-decode bounded, dense windows around sparse candidate timestamps and run
 * the existing generic COCO detector locally. Every frame is checked against
 * the decoder PTS and SHA-256. This does not turn proximity into specialist
 * evidence and never permits a referee verdict.
 */
export async function scanDenseLocalCandidateWindows(
  evidenceId: string,
  candidates: SparseCandidateAnchor[],
  options: { preRollMs?: number; postRollMs?: number; intervalMs?: number; maxWindows?: number; maxFramesPerWindow?: number } = {},
): Promise<DenseCandidateScanResult> {
  if (!/^case-[a-z0-9-]+$/.test(evidenceId)) throw new Error('INVALID_EVIDENCE_ID');
  if (!Array.isArray(candidates) || candidates.length === 0) throw new Error('NO_CANDIDATE_ANCHORS');
  const source = await getLocalEvidenceSource(evidenceId);
  if (!source.uri.startsWith('file://') && !source.uri.startsWith('content://')) {
    throw new Error('UNSUPPORTED_LOCAL_EVIDENCE_URI');
  }
  const probe = await probeLocalVideo(source.uri);
  const plans = planDenseCandidateWindows(candidates, {
    ...options,
    durationMs: probe.durationMs,
  });
  const unscannedCandidateIds = findUnplannedDenseCandidateIds(candidates, plans);
  const windows: DenseCandidateWindowResult[] = [];
  let totalDecodedFrames = 0;
  let totalInferenceMs = 0;

  for (const plan of plans) {
    const jobId = `job-case-dense-${evidenceId.slice(5)}-w${plan.windowIndex}`;
    try {
      const batch = await decodeLocalVideoFrames(
        source.uri,
        jobId,
        plan.startMs,
        plan.intervalMs,
        plan.maxFrames,
        1,
      );
      const inferenceResults: LocalFrameDetectionResult[] = [];
      for (const frame of batch.frames) {
        const result = await detectLocalFrame(
          frame.uri,
          frame.timestampUs / 1_000_000,
          'actual',
          frame.sha256,
          frame.rotationDegrees,
        );
        inferenceResults.push(result);
        totalInferenceMs += result.inferenceMs;
      }
      totalDecodedFrames += batch.decodedFrameCount;
      windows.push({
        windowIndex: plan.windowIndex,
        candidateIds: plan.candidateIds,
        startMs: plan.startMs,
        endMs: plan.endMs,
        decodedFrameCount: batch.decodedFrameCount,
        inferenceResults,
        status: batch.decodedFrameCount === 0
          ? 'NO_DENSE_FRAMES_DECODED'
          : batch.frames[batch.frames.length - 1].timestampMs < plan.endMs - plan.intervalMs * 1.5
            ? 'DENSE_SCAN_PARTIAL'
            : 'DENSE_LOCAL_SCAN_COMPLETED',
      });
    } finally {
      // Dense rescans are temporary; do not accumulate derived frames between cases.
      await deleteLocalDecodedFrameJob(jobId);
    }
  }

  const partial = unscannedCandidateIds.length > 0 ||
    windows.some(window => window.status !== 'DENSE_LOCAL_SCAN_COMPLETED');
  return {
    status: partial ? 'LOCAL_DENSE_CANDIDATE_SCAN_PARTIAL' : 'LOCAL_DENSE_CANDIDATE_SCAN_COMPLETED',
    sourceVideoSha256: source.sha256,
    durationMs: probe.durationMs,
    windows,
    totalDecodedFrames,
    totalInferenceMs,
    unscannedCandidateIds,
    scope: 'LOCAL_GENERIC_COCO_DENSE_RESCAN_ONLY',
    verdictPermitted: false,
    decision: 'NO_AUTOMATED_REFEREE_VERDICT',
    limitations: [
      'Only candidate windows are rescanned; this is not a full-video dense scan.',
      ...(unscannedCandidateIds.length ? ['One or more candidate windows were excluded by the configured scan budget; their IDs are listed as unscanned.'] : []),
      'The existing detector remains generic COCO person/ball detection, not a football specialist model.',
      'Dense generic detections do not prove contact, touch, body pose, offside geometry, or any legal offence.',
      'All video decoding, frame files, and inference remain on the Android device in app-private storage.',
      'No candidate or detection from this pipeline is accepted as specialist evidence or a referee verdict.',
    ],
  };
}
