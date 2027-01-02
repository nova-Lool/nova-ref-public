import { getLocalEvidenceSource } from './localEvidenceStore';
import {
  createLocalAnalysisJob,
  getLocalAnalysisJob,
  updateLocalAnalysisJob,
  type LocalAnalysisJob,
} from './localAnalysisJobStore';
import { decodeLocalVideoFrames, deleteLocalDecodedFrames, detectLocalFrame, probeLocalVideo, resolveLocalDecodedFrames, type LocalDecodedVideoFrame } from '../vision/localObjectDetection';
import {
  appendLocalAnalysisCheckpointChunk,
  createChunkedLocalAnalysisJob,
  deleteChunkedLocalAnalysisJob,
  verifyLocalAnalysisCheckpointChain,
  readLocalAnalysisCheckpointChunk,
} from './localAnalysisChunkStore';
import { appendLocalAnalysisResultChunk, createLocalAnalysisResultJob, deleteLocalAnalysisResultJob, readLocalAnalysisResultChunk, verifyLocalAnalysisResultChain, type PersistedLocalFrameResult } from './localAnalysisResultChunkStore';
import { deleteLocalIncrementalTrackerState, loadLocalIncrementalTrackerState, saveLocalIncrementalTrackerState } from './localIncrementalTrackerStore';
import { advanceIncrementalTracker } from '../vision/incrementalTemporalTracker.mjs';

export type LocalVideoDecodeProgress = {
  job: LocalAnalysisJob;
  decodedThisBatch: number;
  endOfStream: boolean;
  elapsedMs: number;
  rotationDegrees: number;
  frames: LocalDecodedVideoFrame[];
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
  const requestedMaxFrames = options.maxFrames ?? 500;
  if (!Number.isInteger(requestedMaxFrames) || requestedMaxFrames < 1 || requestedMaxFrames > 500) {
    throw new Error('INVALID_FRAME_BATCH_SIZE');
  }
  if (options.intervalMs !== undefined && (!Number.isInteger(options.intervalMs) || options.intervalMs < 100 || options.intervalMs > 60_000)) {
    throw new Error('INVALID_FRAME_INTERVAL');
  }
  const source = await getLocalEvidenceSource(evidenceId);
  const probe = await probeLocalVideo(source.uri);
  // Keep the coarse pass bounded to at most ~450 frames while spanning the full duration.
  // Short clips retain a 2 fps sampling floor; longer clips use a wider interval.
  const intervalMs = options.intervalMs ?? Math.max(500, Math.ceil(probe.durationMs / 450));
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
    const verifiedFiles = await resolveLocalDecodedFrames(
      job.id,
      job.checkpoints.map((checkpoint) => checkpoint.frameFileName),
      job.checkpoints.map((checkpoint) => checkpoint.frameSha256),
    );
    const frames: LocalDecodedVideoFrame[] = job.checkpoints.map((checkpoint, index) => ({
      sequence: checkpoint.sequence,
      timestampUs: Math.round(checkpoint.timestampMs * 1000),
      timestampMs: checkpoint.timestampMs,
      requestedTimestampMs: checkpoint.requestedTimestampMs,
      frameFileName: checkpoint.frameFileName,
      uri: verifiedFiles[index].uri,
      sha256: verifiedFiles[index].sha256,
      width: verifiedFiles[index].width,
      height: verifiedFiles[index].height,
      rotationDegrees: probe.rotationDegrees,
    }));
    return { job, decodedThisBatch: 0, endOfStream: true, elapsedMs: 0, rotationDegrees: probe.rotationDegrees, frames };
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
    Math.floor(job.coverage.requestedThroughMs),
    intervalMs,
    maxFrames,
    job.nextSequence,
  );

  // A non-terminal batch must make measurable progress. Otherwise the next
  // invocation would seek from the same persisted PTS and repeat the same work.
  if (batch.frames.length === 0 && !batch.endOfStream) {
    if (job.state === 'DECODING') {
      job = await updateLocalAnalysisJob(job.id, job.revision, { state: 'SCANNING' });
    }
    if (job.state === 'SCANNING') {
      job = await updateLocalAnalysisJob(job.id, job.revision, {
        state: 'INSUFFICIENT_EVIDENCE',
        failureCode: 'LOCAL_VIDEO_DECODE_NO_PROGRESS',
      });
    }
    throw new Error('LOCAL_VIDEO_DECODE_NO_PROGRESS');
  }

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
      job = await updateLocalAnalysisJob(job.id, job.revision, {
        state: job.checkpoints.length > 0 ? 'COMPLETED' : 'INSUFFICIENT_EVIDENCE',
        failureCode: job.checkpoints.length > 0 ? null : 'NO_DECODABLE_VIDEO_FRAMES',
      });
    }
  }

  // Return the complete verified checkpoint set, not only the latest batch.
  // This lets the app reconstruct the full local frame sequence after process death.
  const persistedFiles = await resolveLocalDecodedFrames(
    job.id,
    job.checkpoints.map((checkpoint) => checkpoint.frameFileName),
    job.checkpoints.map((checkpoint) => checkpoint.frameSha256),
  );
  const persistedFrames: LocalDecodedVideoFrame[] = job.checkpoints.map((checkpoint, index) => ({
    sequence: checkpoint.sequence,
    timestampUs: Math.round(checkpoint.timestampMs * 1000),
    timestampMs: checkpoint.timestampMs,
    requestedTimestampMs: checkpoint.requestedTimestampMs,
    frameFileName: checkpoint.frameFileName,
    uri: persistedFiles[index].uri,
    sha256: persistedFiles[index].sha256,
    width: persistedFiles[index].width,
    height: persistedFiles[index].height,
    rotationDegrees: probe.rotationDegrees,
  }));
  return {
    job,
    decodedThisBatch: batch.decodedFrameCount,
    endOfStream: batch.endOfStream,
    elapsedMs: batch.elapsedMs,
    rotationDegrees: batch.rotationDegrees,
    frames: persistedFrames,
  };
}


/** Mark an interrupted local job cancelled and remove only its private decoded frames. */
export async function cancelLocalVideoAnalysis(evidenceId: string): Promise<void> {
  const jobId = `job-${evidenceId}`;
  const job = await getLocalAnalysisJob(jobId);
  if (job && !['INSUFFICIENT_EVIDENCE', 'FAILED', 'CANCELLED'].includes(job.state)) {
    await updateLocalAnalysisJob(job.id, job.revision, {
      state: 'CANCELLED',
      failureCode: 'ANALYSIS_CANCELLED_BY_USER',
    });
  }
  await deleteLocalDecodedFrames(jobId);
}


/** Persist a resumable pause checkpoint without deleting decoded evidence. */
export async function pauseLocalVideoAnalysis(evidenceId: string): Promise<void> {
  const jobId = `job-${evidenceId}`;
  const job = await getLocalAnalysisJob(jobId);
  if (job && ['QUEUED', 'VALIDATING', 'DECODING', 'SCANNING'].includes(job.state)) {
    await updateLocalAnalysisJob(job.id, job.revision, {
      state: 'PAUSED',
      failureCode: null,
    });
  }
}


export type LocalVideoDecodeChunkProgress = {
  jobId: string;
  nextSequence: number;
  completedFrames: number;
  decodedThisBatch: number;
  endOfStream: boolean;
  elapsedMs: number;
  rotationDegrees: number;
  frames: LocalDecodedVideoFrame[];
};

const verifiedChunkChains = new Set<string>();
const verifiedAnalysisCheckpointChains = new Set<string>();
const verifiedAnalysisResultChains = new Set<string>();

/**
 * Decode and persist one small append-only checkpoint chunk.
 * This API is deliberately separate from the legacy cumulative 500-frame
 * pipeline until incremental inference and UI paging are integrated.
 */
export async function decodeNextChunkedLocalEvidenceBatch(
  evidenceId: string,
  options: { intervalMs?: number; maxFrames?: number } = {},
): Promise<LocalVideoDecodeChunkProgress> {
  const maxFrames = options.maxFrames ?? 32;
  if (!Number.isInteger(maxFrames) || maxFrames < 1 || maxFrames > 32) {
    throw new Error('INVALID_CHECKPOINT_CHUNK_SIZE');
  }
  if (options.intervalMs !== undefined &&
      (!Number.isInteger(options.intervalMs) || options.intervalMs < 100 || options.intervalMs > 60_000)) {
    throw new Error('INVALID_FRAME_INTERVAL');
  }

  const source = await getLocalEvidenceSource(evidenceId);
  const probe = await probeLocalVideo(source.uri);
  const jobId = `job-${evidenceId}`;
  const manifest = await createChunkedLocalAnalysisJob({
    jobId,
    sourceVideoSha256: source.sha256,
  });

  // Verify the append-only digest chain once after process start; each subsequent
  // append is serialized and linked to the last committed digest.
  if (!verifiedChunkChains.has(jobId)) {
    if (!(await verifyLocalAnalysisCheckpointChain(jobId))) {
      throw new Error('LOCAL_CHECKPOINT_CHAIN_NOT_VERIFIED');
    }
    verifiedChunkChains.add(jobId);
  }

  const intervalMs = options.intervalMs ?? Math.max(500, Math.ceil(probe.durationMs / 450));
  const batch = await decodeLocalVideoFrames(
    source.uri,
    jobId,
    manifest.lastTimestampMs < 0 ? 0 : Math.floor(manifest.lastTimestampMs),
    intervalMs,
    maxFrames,
    manifest.nextSequence,
  );

  if (batch.frames.length === 0 && !batch.endOfStream) {
    throw new Error('LOCAL_VIDEO_DECODE_NO_PROGRESS');
  }

  let completedFrames = manifest.completedFrames;
  let nextSequence = manifest.nextSequence;
  if (batch.frames.length > 0) {
    const nextManifest = await appendLocalAnalysisCheckpointChunk({
      jobId,
      sourceVideoSha256: source.sha256,
      checkpoints: batch.frames.map((frame) => ({
        sequence: frame.sequence,
        timestampMs: frame.timestampMs,
        timestampUs: frame.timestampUs,
        requestedTimestampMs: frame.requestedTimestampMs,
        frameFileName: frame.frameFileName,
        frameSha256: frame.sha256,
      })),
    });
    completedFrames = nextManifest.completedFrames;
    nextSequence = nextManifest.nextSequence;
  }

  const resolved = batch.frames.length > 0
    ? await resolveLocalDecodedFrames(
        jobId,
        batch.frames.map((frame) => frame.frameFileName),
        batch.frames.map((frame) => frame.sha256),
      )
    : [];

  return {
    jobId,
    nextSequence,
    completedFrames,
    decodedThisBatch: batch.decodedFrameCount,
    endOfStream: batch.endOfStream,
    elapsedMs: batch.elapsedMs,
    rotationDegrees: batch.rotationDegrees,
    frames: batch.frames.map((frame, index) => ({
      ...frame,
      uri: resolved[index].uri,
      sha256: resolved[index].sha256,
      width: resolved[index].width,
      height: resolved[index].height,
    })),
  };
}


/** Cancel and remove only this job's private decoded frames and chunk metadata. */
export async function cancelChunkedLocalVideoAnalysis(evidenceId: string): Promise<void> {
  const jobId = `job-${evidenceId}`;
  await deleteLocalDecodedFrames(jobId);
  deleteChunkedLocalAnalysisJob(jobId);
  deleteLocalAnalysisResultJob(jobId);
  deleteLocalIncrementalTrackerState(jobId);
  verifiedChunkChains.delete(jobId);
  verifiedAnalysisCheckpointChains.delete(jobId);
  verifiedAnalysisResultChains.delete(jobId);
}


export type LocalAnalysisInferenceChunkProgress = {
  jobId: string;
  completedFrames: number;
  nextSequence: number;
  decodedFrames: number;
  inferredFrames: number;
  endOfStream: boolean;
  elapsedMs: number;
  rotationDegrees: number;
  results: PersistedLocalFrameResult[];
};

/**
 * Resume-safe, bounded decode + generic inference. If decoding was committed
 * before a process interruption but inference was not, the next invocation
 * re-reads that persisted frame chunk and completes inference before decoding
 * more video. Only one chunk (at most 32 frames/results) is held in memory.
 */
export async function analyzeNextChunkedLocalEvidenceBatch(
  evidenceId: string,
  options: { intervalMs?: number; maxFrames?: number } = {},
): Promise<LocalAnalysisInferenceChunkProgress> {
  const source = await getLocalEvidenceSource(evidenceId);
  const probe = await probeLocalVideo(source.uri);
  const jobId = `job-${evidenceId}`;
  const checkpointManifest = await createChunkedLocalAnalysisJob({
    jobId,
    sourceVideoSha256: source.sha256,
  });
  const resultProgress = await createLocalAnalysisResultJob({
    jobId,
    sourceVideoSha256: source.sha256,
  });
  if (!verifiedAnalysisCheckpointChains.has(jobId)) {
    if (!(await verifyLocalAnalysisCheckpointChain(jobId))) throw new Error('LOCAL_CHECKPOINT_CHAIN_NOT_VERIFIED');
    verifiedAnalysisCheckpointChains.add(jobId);
  }
  if (!verifiedAnalysisResultChains.has(jobId)) {
    if (!(await verifyLocalAnalysisResultChain(jobId))) throw new Error('LOCAL_RESULT_CHAIN_NOT_VERIFIED');
    verifiedAnalysisResultChains.add(jobId);
  }

  // Reconcile a tracker checkpoint that may lag a committed inference chunk
  // after process death. Replay only compact persisted detection metadata.
  let trackerState = await loadLocalIncrementalTrackerState({
    jobId,
    sourceVideoSha256: source.sha256,
  });
  // Normal batches already have a tracker snapshot at the committed result head.
  // Replay old chunks only after a crash left the tracker behind committed results.
  if (trackerState.lastSequence < resultProgress.resultCount) {
    for (let chunkIndex = 1; chunkIndex <= resultProgress.chunkCount; chunkIndex += 1) {
      const savedResults = await readLocalAnalysisResultChunk({ jobId, chunkIndex });
      for (const saved of savedResults) {
        if (saved.sequence <= trackerState.lastSequence) continue;
        trackerState = advanceIncrementalTracker(trackerState, {
          sequence: saved.sequence,
          timestampSeconds: saved.result.timestampSeconds,
          detections: saved.result.detections,
        });
      }
    }
    await saveLocalIncrementalTrackerState({
      jobId,
      sourceVideoSha256: source.sha256,
      state: trackerState,
    });
  }

  let frames: LocalDecodedVideoFrame[] = [];
  let endOfStream = false;
  let elapsedMs = 0;
  let rotationDegrees = 0;
  let decodedFrames = 0;

  if (resultProgress.nextSequence <= checkpointManifest.nextSequence - 1) {
    // Recover a committed decode chunk whose inference results were not yet committed.
    for (let chunkIndex = 1; chunkIndex <= checkpointManifest.checkpointChunkCount; chunkIndex += 1) {
      const checkpoints = await readLocalAnalysisCheckpointChunk({ jobId, chunkIndex });
      const pending = checkpoints.filter(item => item.sequence >= resultProgress.nextSequence);
      if (pending.length === 0) continue;
      const resolved = await resolveLocalDecodedFrames(
        jobId,
        pending.map(item => item.frameFileName),
        pending.map(item => item.frameSha256),
      );
      frames = pending.map((item, index) => ({
        sequence: item.sequence,
        timestampUs: item.timestampUs,
        timestampMs: item.timestampMs,
        requestedTimestampMs: item.requestedTimestampMs,
        frameFileName: item.frameFileName,
        uri: resolved[index].uri,
        sha256: resolved[index].sha256,
        width: resolved[index].width,
        height: resolved[index].height,
        rotationDegrees: probe.rotationDegrees,
      }));
      decodedFrames = frames.length;
      break;
    }
    if (frames.length === 0) throw new Error('LOCAL_RESULT_CHECKPOINT_GAP');
  } else {
    const decoded = await decodeNextChunkedLocalEvidenceBatch(evidenceId, options);
    frames = decoded.frames;
    decodedFrames = decoded.decodedThisBatch;
    endOfStream = decoded.endOfStream;
    elapsedMs = decoded.elapsedMs;
    rotationDegrees = decoded.rotationDegrees;
  }

  if (frames.length === 0) {
    return {
      jobId,
      completedFrames: resultProgress.resultCount,
      nextSequence: resultProgress.nextSequence,
      decodedFrames,
      inferredFrames: 0,
      endOfStream,
      elapsedMs,
      rotationDegrees,
      results: [],
    };
  }

  const results: PersistedLocalFrameResult[] = [];
  for (const frame of frames) {
    const result = await detectLocalFrame(
      frame.uri,
      frame.timestampUs / 1_000_000,
      'actual',
      frame.sha256,
      frame.rotationDegrees,
    );
    results.push({
      sequence: frame.sequence,
      timestampMs: frame.timestampMs,
      frameFileName: frame.frameFileName,
      frameSha256: frame.sha256,
      result,
    });
  }
  const committed = await appendLocalAnalysisResultChunk({
    jobId,
    sourceVideoSha256: source.sha256,
    results,
  });
  for (const record of results) {
    if (record.sequence <= trackerState.lastSequence) continue;
    trackerState = advanceIncrementalTracker(trackerState, {
      sequence: record.sequence,
      timestampSeconds: record.result.timestampSeconds,
      detections: record.result.detections,
    });
  }
  await saveLocalIncrementalTrackerState({
    jobId,
    sourceVideoSha256: source.sha256,
    state: trackerState,
  });
  return {
    jobId,
    completedFrames: committed.resultCount,
    nextSequence: committed.nextSequence,
    decodedFrames,
    inferredFrames: results.length,
    endOfStream,
    elapsedMs,
    rotationDegrees,
    results,
  };
}
