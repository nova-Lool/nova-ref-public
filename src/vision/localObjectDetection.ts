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
  detectFrame(uri: string, timestampSeconds: number, timestampBasis: 'actual' | 'requested'): Promise<LocalFrameDetectionResult>;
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

export async function detectLocalFrame(
  uri: string,
  timestampSeconds: number,
  timestampBasis: 'actual' | 'requested',
  expectedSha256: string,
): Promise<LocalFrameDetectionResult> {
  if (Platform.OS !== 'android') throw new Error('UNSUPPORTED_PLATFORM');
  if (!uri.startsWith('file://') && !uri.startsWith('content://')) {
    throw new Error('UNSUPPORTED_FRAME_URI');
  }
  if (!Number.isFinite(timestampSeconds) || timestampSeconds < 0) {
    throw new Error('INVALID_FRAME_TIMESTAMP');
  }
  const result = await nativeVision().detectFrame(uri, timestampSeconds, timestampBasis);
  if (result.sourceFrameSha256.toLowerCase() !== expectedSha256.toLowerCase()) {
    throw new Error('FRAME_HASH_MISMATCH');
  }
  return result;
}
