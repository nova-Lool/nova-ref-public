import { analyzeNextChunkedLocalEvidenceBatch, cancelChunkedLocalVideoAnalysis } from './localVideoDecodePipeline';

export type ChunkedAnalysisStopReason = 'cancel' | 'pause' | null;
export type ChunkedAnalysisProgress = {
  completedFrames: number;
  nextSequence: number;
  batchFrames: number;
  batchNumber: number;
  endOfStream: boolean;
  elapsedMs: number;
};
export type ChunkedAnalysisSummary = {
  jobId: string;
  completedFrames: number;
  batchCount: number;
  elapsedMs: number;
  status: 'COMPLETED' | 'PAUSED' | 'CANCELLED';
  modelScope: 'GENERIC_COCO_OBJECT_DETECTION_ONLY';
  refereeDecisionModel: false;
  verdictPermitted: false;
};

/**
 * Runs the on-device pipeline as sequential <=32-frame batches.
 * Only scalar progress escapes this function; frame/result arrays are discarded
 * after each callback so the caller never accumulates the complete video in RAM.
 */
export async function runChunkedLocalVideoAnalysis(
  evidenceId: string,
  options: {
    intervalMs?: number;
    maxBatches?: number;
    shouldStop?: () => ChunkedAnalysisStopReason;
    onProgress?: (progress: ChunkedAnalysisProgress) => void | Promise<void>;
  } = {},
): Promise<ChunkedAnalysisSummary> {
  const maxBatches = options.maxBatches ?? 100_000;
  if (!Number.isInteger(maxBatches) || maxBatches < 1 || maxBatches > 100_000) {
    throw new Error('INVALID_CHUNKED_ANALYSIS_BATCH_LIMIT');
  }

  const startedAt = Date.now();
  let batchCount = 0;
  let completedFrames = 0;
  let nextSequence = 1;
  let jobId = `job-${evidenceId}`;

  while (batchCount < maxBatches) {
    const stop = options.shouldStop?.() ?? null;
    if (stop === 'pause') {
      return {
        jobId, completedFrames, batchCount, elapsedMs: Date.now() - startedAt,
        status: 'PAUSED', modelScope: 'GENERIC_COCO_OBJECT_DETECTION_ONLY',
        refereeDecisionModel: false, verdictPermitted: false,
      };
    }
    if (stop === 'cancel') {
      await cancelChunkedLocalVideoAnalysis(evidenceId);
      return {
        jobId, completedFrames, batchCount, elapsedMs: Date.now() - startedAt,
        status: 'CANCELLED', modelScope: 'GENERIC_COCO_OBJECT_DETECTION_ONLY',
        refereeDecisionModel: false, verdictPermitted: false,
      };
    }

    const batch = await analyzeNextChunkedLocalEvidenceBatch(evidenceId, {
      intervalMs: options.intervalMs,
      maxFrames: 32,
    });
    batchCount += 1;
    jobId = batch.jobId;
    if (batch.completedFrames < completedFrames || batch.nextSequence < nextSequence) {
      throw new Error('LOCAL_ANALYSIS_PROGRESS_REGRESSION');
    }
    completedFrames = batch.completedFrames;
    nextSequence = batch.nextSequence;
    if (batch.inferredFrames > 32 || batch.results.length > 32) {
      throw new Error('LOCAL_ANALYSIS_BATCH_BOUND_EXCEEDED');
    }

    await options.onProgress?.({
      completedFrames,
      nextSequence,
      batchFrames: batch.inferredFrames,
      batchNumber: batchCount,
      endOfStream: batch.endOfStream,
      elapsedMs: Date.now() - startedAt,
    });

    // The native decoder can return its final frames and EOS together.
    // In that case those frames are already inferred and durably committed.
    if (batch.endOfStream) {
      return {
        jobId, completedFrames, batchCount, elapsedMs: Date.now() - startedAt,
        status: 'COMPLETED', modelScope: 'GENERIC_COCO_OBJECT_DETECTION_ONLY',
        refereeDecisionModel: false, verdictPermitted: false,
      };
    }
    if (batch.inferredFrames === 0) throw new Error('LOCAL_ANALYSIS_BATCH_NO_PROGRESS');
  }

  throw new Error('LOCAL_ANALYSIS_BATCH_LIMIT_REACHED');
}
