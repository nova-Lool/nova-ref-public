import { Directory, File, Paths } from 'expo-file-system';
import type { LocalFrameDetectionResult } from '../vision/localObjectDetection';
import type { FramePerformanceSummary, TemporalTracklets } from '../vision/temporalDetectionTracker.mjs';
import { validateAnalysisProvenance, validateStoredAnalysisRecord } from './analysisRecordValidation.mjs';

const ROOT_NAME = 'nova-ref-analysis';
const SCHEMA_VERSION = 1 as const;

export type LocalAnalysisFrame = {
  index: number;
  imageFileName: string;
  timestampSeconds: number;
  timestampBasis: 'actual' | 'requested';
  sha256: string;
  imageWidth: number;
  imageHeight: number;
  inferenceMs: number;
  detections: LocalFrameDetectionResult['detections'];
};

export type LocalAnalysisRecord = {
  performance?: FramePerformanceSummary;
  rulesetReview?: {
    status: 'UNVERIFIED_RULESET' | 'RULESET_SELECTED_METADATA_ONLY';
    edition: string | null;
    effectiveFrom: string | null;
    sourceStatus: string;
    reason: string;
    missing: string[];
    legalAssessmentPermitted: false;
    selectedBy?: string;
    transitionReview?: { reviewerId: string; verifiedAt: string; evidenceUrl: string };
  };
  schemaVersion: 1;
  id: string;
  evidenceId: string;
  createdAt: string;
  status: 'OBJECT_DETECTION_COMPLETED' | 'INSUFFICIENT_EVIDENCE' | 'FAILED';
  decisionStatus: 'REFEREE_MODEL_NOT_VALIDATED';
  incidentReview?: {
    incidentType: 'OFFSIDE' | 'FOUL' | 'HANDBALL' | 'PENALTY' | 'GOAL_VALIDITY' | 'VIOLENT_CONDUCT' | 'DOGSO' | 'BALL_OUT' | 'OTHER';
    readinessStatus: 'EVIDENCE_INTEGRITY_FAILED' | 'INSUFFICIENT_EVIDENCE' | 'OFFSIDE_GEOMETRY_NOT_VERIFIABLE' | 'REFEREE_MODEL_NOT_VALIDATED' | 'REVIEW_READY';
    reasons: string[];
    missingEvidence: string[];
    decision: 'NO_AUTOMATED_REFEREE_VERDICT';
    verdictPermitted: false;
    humanReviewRequired: boolean;
    evaluatedAt: string;
  };
  modelId: string | null;
  modelScope: 'GENERIC_COCO_OBJECT_DETECTION_ONLY';
  refereeDecisionIssued: false;
  sourceVideoSha256: string;
  frameCount: number;
  detectionCount: number;
  frames: LocalAnalysisFrame[];
  failureCode: string | null;
  limitations: string[];
  temporalTracking?: TemporalTracklets;
};

function rootDirectory() {
  return new Directory(Paths.document, ROOT_NAME);
}

function validateEvidenceId(id: string) {
  if (!/^case-[a-z0-9-]+$/.test(id)) throw new Error('INVALID_EVIDENCE_ID');
}

function recordFile(id: string) {
  if (!/^analysis-[a-z0-9-]+\.json$/.test(id)) throw new Error('INVALID_ANALYSIS_ID');
  return new File(rootDirectory(), id);
}

export async function saveLocalAnalysis(input: {
  evidenceId: string;
  incidentReview?: LocalAnalysisRecord['incidentReview'];
  rulesetReview?: LocalAnalysisRecord['rulesetReview'];
  sourceVideoSha256: string;
  temporalTracking?: TemporalTracklets;
  performance?: FramePerformanceSummary;
  frames: Array<{
    imageFileName: string;
    timestampSeconds: number;
    timestampBasis: 'actual' | 'requested';
    sha256: string;
    result: LocalFrameDetectionResult;
  }>;
}): Promise<LocalAnalysisRecord> {
  validateEvidenceId(input.evidenceId);
  const provenance = validateAnalysisProvenance(input);
  if (!provenance.valid) throw new Error(provenance.error ?? 'ANALYSIS_RECORD_PROVENANCE_INVALID');
  const root = rootDirectory();
  root.create({ idempotent: true, intermediates: true });
  const id = `analysis-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`;
  const frames: LocalAnalysisFrame[] = input.frames.map((item, index) => ({
    index: index + 1,
    imageFileName: item.imageFileName,
    timestampSeconds: item.timestampSeconds,
    timestampBasis: item.timestampBasis,
    sha256: item.sha256,
    imageWidth: item.result.imageWidth,
    imageHeight: item.result.imageHeight,
    inferenceMs: item.result.inferenceMs,
    detections: item.result.detections,
  }));
  const record: LocalAnalysisRecord = {
    schemaVersion: SCHEMA_VERSION,
    id,
    evidenceId: input.evidenceId,
    createdAt: new Date().toISOString(),
    status: 'OBJECT_DETECTION_COMPLETED',
    decisionStatus: 'REFEREE_MODEL_NOT_VALIDATED',
    ...(input.incidentReview ? { incidentReview: input.incidentReview } : {}),
    ...(input.rulesetReview ? { rulesetReview: input.rulesetReview } : {}),
    modelId: input.frames[0]?.result.modelId ?? null,
    modelScope: 'GENERIC_COCO_OBJECT_DETECTION_ONLY',
    refereeDecisionIssued: false,
    sourceVideoSha256: input.sourceVideoSha256,
    frameCount: frames.length,
    detectionCount: frames.reduce((sum, frame) => sum + frame.detections.length, 0),
    frames,
    ...(input.temporalTracking ? { temporalTracking: input.temporalTracking } : {}),
    ...(input.performance ? { performance: input.performance } : {}),
    failureCode: null,
    limitations: [
      'A bounded adaptive coarse sample of up to 450 frames across the full clip was processed using actual decoder presentation timestamps; this is not exhaustive frame-by-frame analysis and may miss brief events between samples. Dense rescans, when run, cover candidate windows only.',
      'The model is a generic COCO object detector, not a football-specific tracking or referee-decision model.',
      'No foul, handball, penalty, goal, DOGSO, ball-out, or offside verdict is produced.',
      'Offside geometry is not calibrated or verified in this build.',
      'Results are generic observations only; no referee decision is issued because no incident-specific model has passed independent validation.',
    ],
  };
  const file = recordFile(id);
  file.create();
  await file.write(JSON.stringify(record, null, 2));
  if (!file.exists || (await file.text()).length === 0) throw new Error('LOCAL_ANALYSIS_SAVE_FAILED');
  return record;
}

export async function listLocalAnalyses(): Promise<LocalAnalysisRecord[]> {
  const root = rootDirectory();
  if (!root.exists) return [];
  const records: LocalAnalysisRecord[] = [];
  for (const entry of root.list()) {
    if (!(entry instanceof File) || !/^analysis-[a-z0-9-]+\.json$/.test(entry.name)) continue;
    try {
      const parsed = JSON.parse(await entry.text()) as LocalAnalysisRecord;
      const validation = validateStoredAnalysisRecord(parsed, entry.name);
      if (!validation.valid) continue;
      records.push(parsed);
    } catch {
      // Invalid local records are excluded rather than displayed as trusted results.
    }
  }
  return records.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function deleteLocalAnalysis(id: string): Promise<void> {
  const file = recordFile(id);
  if (file.exists) file.delete();
}
