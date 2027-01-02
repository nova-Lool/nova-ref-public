import { Platform } from 'react-native';
import { requireNativeModule } from 'expo-modules-core';

export type LocalVisionStatus = {
  platform: 'android' | 'unsupported';
  modelId: string | null;
  modelAvailable: boolean;
  status: 'MODEL_READY' | 'MODEL_NOT_INSTALLED' | 'MODEL_INITIALIZATION_FAILED' | 'UNSUPPORTED_PLATFORM' | 'NATIVE_MODULE_UNAVAILABLE';
  modelError: string | null;
  modelScope: 'GENERIC_COCO_OBJECT_DETECTION_ONLY' | 'UNAVAILABLE';
  refereeDecisionModel: false;
};

export type LocalVideoProbe = {
  status: 'PROBED';
  durationMs: number;
  width: number;
  height: number;
  rotationDegrees: number;
  captureFrameRate: number | null;
  timestampSource: 'ANDROID_MEDIA_METADATA_RETRIEVER';
  analysisScope: 'METADATA_PREFLIGHT_ONLY';
};

export type LocalDecodedVideoFrame = {
  sequence: number;
  timestampUs: number;
  timestampMs: number;
  requestedTimestampMs: number;
  frameFileName: string;
  uri: string;
  sha256: string;
  width: number;
  height: number;
  rotationDegrees: number;
};

export type LocalResolvedFrameFile = {
  frameFileName: string;
  uri: string;
  sha256: string;
  width: number;
  height: number;
};

export type LocalVideoDecodeBatch = {
  status: 'DECODED';
  timestampSource: 'MEDIACODEC_BUFFER_INFO_PRESENTATION_TIME_US';
  analysisScope: 'LOCAL_FRAME_EXTRACTION_ONLY';
  jobId: string;
  sourceUriScheme: 'file' | 'content';
  rotationDegrees: number;
  decodedFrameCount: number;
  endOfStream: boolean;
  nextTargetUs: number;
  elapsedMs: number;
  frames: LocalDecodedVideoFrame[];
};

export type LocalObjectDetection = {
  label: string;
  score: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type LocalFrameDetectionResult = {
  status: 'COMPLETED';
  modelId: string;
  modelScope: 'GENERIC_COCO_OBJECT_DETECTION_ONLY';
  refereeDecisionModel: false;
  timestampSeconds: number;
  timestampBasis: 'actual' | 'requested';
  sourceFrameSha256: string;
  imageWidth: number;
  imageHeight: number;
  inferenceMs: number;
  detections: LocalObjectDetection[];
};

type NativeVisionModule = {
  getModelStatus(): Promise<Omit<LocalVisionStatus, 'status' | 'modelError'> & { status: string; modelError?: string | null }>;
  probeVideo(uri: string): Promise<LocalVideoProbe>;
  resolveDecodedFrames(jobId: string, frameFileNames: string[]): Promise<LocalResolvedFrameFile[]>;
  deleteDecodedFrameJob(jobId: string): Promise<boolean>;
  decodeVideoFrames(uri: string, jobId: string, startAfterMs: number, intervalMs: number, maxFrames: number, startSequence: number): Promise<LocalVideoDecodeBatch>;
  detectFrame(uri: string, timestampSeconds: number, timestampBasis: 'actual' | 'requested', rotationDegrees: number): Promise<LocalFrameDetectionResult>;
};

function nativeVision(): NativeVisionModule {
  return requireNativeModule<NativeVisionModule>('NovaRefVision');
}

export async function getLocalVisionStatus(): Promise<LocalVisionStatus> {
  if (Platform.OS !== 'android') {
    return {
      platform: 'unsupported',
      modelId: null,
      modelAvailable: false,
      status: 'UNSUPPORTED_PLATFORM',
      modelError: null,
      modelScope: 'UNAVAILABLE',
      refereeDecisionModel: false,
    };
  }
  try {
    const status = await nativeVision().getModelStatus();
    return {
      platform: 'android',
      modelId: status.modelId,
      modelAvailable: status.modelAvailable,
      status: status.status === 'MODEL_READY' ? 'MODEL_READY' : status.status === 'MODEL_INITIALIZATION_FAILED' ? 'MODEL_INITIALIZATION_FAILED' : 'MODEL_NOT_INSTALLED',
      modelError: status.modelError ?? null,
      modelScope: 'GENERIC_COCO_OBJECT_DETECTION_ONLY',
      refereeDecisionModel: false,
    };
  } catch {
    return {
      platform: 'android',
      modelId: null,
      modelAvailable: false,
      status: 'NATIVE_MODULE_UNAVAILABLE',
      modelError: 'NATIVE_MODULE_UNAVAILABLE',
      modelScope: 'UNAVAILABLE',
      refereeDecisionModel: false,
    };
  }
}

/**
 * Read container/video metadata locally before frame decoding. Only file:// and
 * content:// inputs are accepted; this function never uploads or fetches media.
 */
export async function probeLocalVideo(uri: string): Promise<LocalVideoProbe> {
  if (Platform.OS !== 'android') throw new Error('UNSUPPORTED_PLATFORM');
  if (!uri.startsWith('file://') && !uri.startsWith('content://')) {
    throw new Error('UNSUPPORTED_VIDEO_URI');
  }
  const result = await nativeVision().probeVideo(uri);
  if (
    result.status !== 'PROBED' ||
    !Number.isFinite(result.durationMs) || result.durationMs <= 0 ||
    !Number.isInteger(result.width) || result.width <= 0 ||
    !Number.isInteger(result.height) || result.height <= 0 ||
    !Number.isInteger(result.rotationDegrees) ||
    result.timestampSource !== 'ANDROID_MEDIA_METADATA_RETRIEVER' ||
    result.analysisScope !== 'METADATA_PREFLIGHT_ONLY'
  ) throw new Error('VIDEO_PROBE_RESULT_INVALID');
  return result;
}


/**
 * Decode a bounded batch of frames locally using Android MediaExtractor/MediaCodec.
 * Timestamps are decoder presentation timestamps (PTS), never requested-time guesses.
 * Output files remain in the app-private files directory.
 */
export async function decodeLocalVideoFrames(
  uri: string,
  jobId: string,
  startAfterMs = 0,
  intervalMs = 500,
  maxFrames = 120,
  startSequence = 1,
): Promise<LocalVideoDecodeBatch> {
  if (Platform.OS !== 'android') throw new Error('UNSUPPORTED_PLATFORM');
  if (!uri.startsWith('file://') && !uri.startsWith('content://')) throw new Error('UNSUPPORTED_VIDEO_URI');
  if (!/^job-case-[a-z0-9-]+$/.test(jobId)) throw new Error('INVALID_LOCAL_ANALYSIS_JOB_ID');
  if (!Number.isInteger(startAfterMs) || startAfterMs < 0) throw new Error('INVALID_RESUME_TIMESTAMP');
  if (!Number.isInteger(intervalMs) || intervalMs < 100 || intervalMs > 60_000) throw new Error('INVALID_FRAME_INTERVAL');
  if (!Number.isInteger(maxFrames) || maxFrames < 1 || maxFrames > 500) throw new Error('INVALID_FRAME_LIMIT');
  if (!Number.isInteger(startSequence) || startSequence < 1 || startSequence > 2_147_483_647 - maxFrames + 1) {
    throw new Error('INVALID_FRAME_SEQUENCE');
  }
  const result = await nativeVision().decodeVideoFrames(uri, jobId, startAfterMs, intervalMs, maxFrames, startSequence);
  if (
    result.status !== 'DECODED' ||
    result.jobId !== jobId ||
    result.timestampSource !== 'MEDIACODEC_BUFFER_INFO_PRESENTATION_TIME_US' ||
    result.analysisScope !== 'LOCAL_FRAME_EXTRACTION_ONLY' ||
    result.decodedFrameCount !== result.frames.length ||
    result.frames.length > maxFrames ||
    typeof result.endOfStream !== 'boolean'
  ) throw new Error('VIDEO_DECODE_RESULT_INVALID');
  let previousSequence = startSequence - 1;
  let previousTimestampUs = -1;
  for (const frame of result.frames) {
    if (
      frame.sequence !== previousSequence + 1 ||
      !Number.isInteger(frame.timestampUs) ||
      frame.timestampUs < 0 ||
      frame.timestampUs < previousTimestampUs ||
      !Number.isFinite(frame.timestampMs) ||
      Math.abs(frame.timestampMs - frame.timestampUs / 1000) > 0.001 ||
      !/^frame-[a-zA-Z0-9_-]+\.jpg$/.test(frame.frameFileName) ||
      !/^[a-fA-F0-9]{64}$/.test(frame.sha256) ||
      (!frame.uri.startsWith('file://') && !frame.uri.startsWith('content://'))
    ) throw new Error('VIDEO_DECODE_FRAME_INVALID');
    previousSequence = frame.sequence;
    previousTimestampUs = frame.timestampUs;
  }
  return result;
}


/** Delete one validated decoder job directory from app-private storage. */
export async function deleteLocalDecodedFrameJob(jobId: string): Promise<void> {
  if (Platform.OS !== 'android') throw new Error('UNSUPPORTED_PLATFORM');
  if (!/^job-case-[a-z0-9-]+$/.test(jobId)) throw new Error('INVALID_LOCAL_ANALYSIS_JOB_ID');
  const deleted = await nativeVision().deleteDecodedFrameJob(jobId);
  if (deleted !== true) throw new Error('LOCAL_DECODED_FRAME_CLEANUP_FAILED');
}

export async function resolveLocalDecodedFrames(
  jobId: string,
  frameFileNames: string[],
  expectedHashes: string[],
): Promise<LocalResolvedFrameFile[]> {
  if (Platform.OS !== 'android') throw new Error('UNSUPPORTED_PLATFORM');
  if (!/^job-case-[a-z0-9-]+$/.test(jobId)) throw new Error('INVALID_LOCAL_ANALYSIS_JOB_ID');
  if (frameFileNames.length !== expectedHashes.length || frameFileNames.length > 500) {
    throw new Error('INVALID_DECODED_FRAME_MANIFEST');
  }
  const files = await nativeVision().resolveDecodedFrames(jobId, frameFileNames);
  if (files.length !== frameFileNames.length) throw new Error('DECODED_FRAME_LIST_INCOMPLETE');
  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    if (
      file.frameFileName !== frameFileNames[index] ||
      file.sha256.toLowerCase() !== expectedHashes[index].toLowerCase() ||
      !/^[a-fA-F0-9]{64}$/.test(file.sha256) ||
      !file.uri.startsWith('file://') ||
      !Number.isInteger(file.width) || file.width <= 0 ||
      !Number.isInteger(file.height) || file.height <= 0
    ) throw new Error('DECODED_FRAME_INTEGRITY_FAILED');
  }
  return files;
}

export async function detectLocalFrame(
  uri: string,
  timestampSeconds: number,
  timestampBasis: 'actual' | 'requested',
  expectedSha256: string,
  rotationDegrees = 0,
): Promise<LocalFrameDetectionResult> {
  if (Platform.OS !== 'android') throw new Error('UNSUPPORTED_PLATFORM');
  if (!uri.startsWith('file://') && !uri.startsWith('content://')) {
    throw new Error('UNSUPPORTED_FRAME_URI');
  }
  if (!Number.isFinite(timestampSeconds) || timestampSeconds < 0) {
    throw new Error('INVALID_FRAME_TIMESTAMP');
  }
  if (![0, 90, 180, 270].includes(rotationDegrees)) throw new Error('INVALID_FRAME_ROTATION');
  const result = await nativeVision().detectFrame(uri, timestampSeconds, timestampBasis, rotationDegrees);
  if (result.sourceFrameSha256.toLowerCase() !== expectedSha256.toLowerCase()) {
    throw new Error('FRAME_HASH_MISMATCH');
  }
  return result;
}


/** Delete only the app-private decoded-frame directory for one validated local job. */
export async function deleteLocalDecodedFrames(jobId: string): Promise<boolean> {
  if (Platform.OS !== 'android') throw new Error('UNSUPPORTED_PLATFORM');
  if (!/^job-case-[a-z0-9-]+$/.test(jobId)) throw new Error('INVALID_LOCAL_ANALYSIS_JOB_ID');
  return nativeVision().deleteDecodedFrameJob(jobId);
}
