import { getLocalEvidenceSource } from './localEvidenceStore';
import {
  createLocalAnalysisJob,
  getLocalAnalysisJob,
  updateLocalAnalysisJob,
  type LocalAnalysisJob,
} from './localAnalysisJobStore';
import { decodeLocalVideoFrames, probeLocalVideo } from '../vision/localObjectDetection';

export type LocalVideoDecodeProgress = {
  job: LocalAnalysisJob;
  decodedThisBatch: number;
  endOfStream: boolean;
  elapsedMs: number;
  rotationDegrees: number;
};

/**
 * Decode one bounded batch from a verified local evidence source.
 * The caller may invoke this again to continue from the last persisted PTS.
 * No source video or decoded frame is sent to a remote service.
 */
export async function decodeNextLocalEvidenceBatch(
  evidenceId: string,
  options: { intervalMs?: number; maxFrames?: number } = {},
): Promise<LocalVideoDecodeProgress> {
  const intervalMs = options.intervalMs ?? 500;
  const requestedMaxFrames = options.maxFrames ?? 120;
  if (!Number.isInteger(intervalMs) || intervalMs < 100 || intervalMs > 60_000) {
    throw new Error('INVALID_FRAME_INTERVAL');
  }
  if (!Number.isInteger(requestedMaxFrames) || requestedMaxFrames < 1 || requestedMaxFrames > 120) {
    throw new Error('INVALID_FRAME_BATCH_SIZE');
  }

  const source = await getLocalEvidenceSource(evidenceId);
  const probe = await probeLocalVideo(source.uri);
  const jobId = `job-${evidenceId}`;
  let job = await getLocalAnalysisJob(jobId);

  if (!job) {
    job = await createLocalAnalysisJob({
      evidenceId,
      sourceVideoSha256: source.sha256,
      durationMs: probe.durationMs,
    });
  }
  if (job.sourceVideoSha256.toLowerCase() !== source.sha256.toLowerCase()) {
    throw new Error('LOCAL_ANALYSIS_SOURCE_HASH_CHANGED');
  }
  if (job.coverage.totalDurationMs !== probe.durationMs) {
    throw new Error('LOCAL_ANALYSIS_SOURCE_METADATA_CHANGED');
  }
  if (['COMPLETED', 'INSUFFICIENT_EVIDENCE'].includes(job.state)) {
    return { job, decodedThisBatch: 0, endOfStream: true, elapsedMs: 0, rotationDegrees: probe.rotationDegrees };
  }
  if (['FAILED', 'CANCELLED'].includes(job.state)) {
    throw new Error('LOCAL_ANALYSIS_JOB_TERMINAL');
  }

  if (job.state === 'QUEUED') {
    job = await updateLocalAnalysisJob(job.id, job.revision, { state: 'VALIDATING' });
  }
  if (job.state === 'VALIDATING' || job.state === 'PAUSED') {
    job = await updateLocalAnalysisJob(job.id, job.revision, { state: 'DECODING' });
  }

  const remainingCheckpoints = 500 - job.checkpoints.length;
  if (remainingCheckpoints <= 0) throw new Error('LOCAL_ANALYSIS_CHECKPOINT_LIMIT_REACHED');
  const maxFrames = Math.min(requestedMaxFrames, remainingCheckpoints);
  const batch = await decodeLocalVideoFrames(
    source.uri,
    job.id,
    job.coverage.requestedThroughMs,
    intervalMs,
    maxFrames,
    job.nextSequence,
  );

  for (const frame of batch.frames) {
    job = await updateLocalAnalysisJob(job.id, job.revision, {
      checkpoint: {
        sequence: frame.sequence,
        timestampMs: frame.timestampMs,
        requestedTimestampMs: frame.requestedTimestampMs,
        frameFileName: frame.frameFileName,
        frameSha256: frame.sha256,
      },
    });
  }

  if (batch.endOfStream) {
    if (job.state === 'DECODING') {
      job = await updateLocalAnalysisJob(job.id, job.revision, { state: 'SCANNING' });
    }
    if (job.state === 'SCANNING') {
      job = await updateLocalAnalysisJob(job.id, job.revision, { state: 'COMPLETED' });
    }
  }

  return {
    job,
    decodedThisBatch: batch.decodedFrameCount,
    endOfStream: batch.endOfStream,
    elapsedMs: batch.elapsedMs,
    rotationDegrees: batch.rotationDegrees,
  };
}
