/**
 * Validate the provenance contract for a locally persisted observation record.
 * This is structural/integrity validation, not a referee-decision validator.
 */
export function validateAnalysisProvenance(input) {
  if (!input || typeof input !== 'object') return failure('ANALYSIS_INPUT_INVALID');
  if (!/^case-[a-z0-9-]+$/.test(input.evidenceId ?? '')) return failure('INVALID_EVIDENCE_ID');
  if (!/^[a-f0-9]{64}$/i.test(input.sourceVideoSha256 ?? '')) return failure('INVALID_SOURCE_VIDEO_SHA256');
  if (!Array.isArray(input.frames) || input.frames.length < 1 || input.frames.length > 48) {
    return failure('INVALID_ANALYSIS_FRAME_COUNT');
  }

  for (let index = 0; index < input.frames.length; index += 1) {
    const frame = input.frames[index];
    if (!frame || typeof frame !== 'object') return failure('INVALID_ANALYSIS_FRAME');
    if (!/^frame-\d{2,}\.png$/.test(frame.imageFileName ?? '')) return failure('INVALID_FRAME_FILENAME');
    if (!Number.isFinite(frame.timestampSeconds) || frame.timestampSeconds < 0) return failure('INVALID_FRAME_TIMESTAMP');
    if (!['actual', 'requested'].includes(frame.timestampBasis)) return failure('INVALID_TIMESTAMP_BASIS');
    if (!/^[a-f0-9]{64}$/i.test(frame.sha256 ?? '')) return failure('INVALID_FRAME_SHA256');

    const result = frame.result;
    if (!result || result.status !== 'COMPLETED' ||
        result.modelScope !== 'GENERIC_COCO_OBJECT_DETECTION_ONLY' ||
        result.refereeDecisionModel !== false ||
        typeof result.modelId !== 'string' || result.modelId.length === 0) {
      return failure('INVALID_MODEL_PROVENANCE');
    }
    if (result.sourceFrameSha256?.toLowerCase() !== frame.sha256.toLowerCase()) {
      return failure('FRAME_HASH_PROVENANCE_MISMATCH');
    }
    if (result.timestampBasis !== frame.timestampBasis ||
        !Number.isFinite(result.timestampSeconds) ||
        Math.abs(result.timestampSeconds - frame.timestampSeconds) > 0.001) {
      return failure('FRAME_TIMESTAMP_PROVENANCE_MISMATCH');
    }
    if (!Number.isInteger(result.imageWidth) || result.imageWidth <= 0 ||
        !Number.isInteger(result.imageHeight) || result.imageHeight <= 0 ||
        !Number.isFinite(result.inferenceMs) || result.inferenceMs < 0 ||
        !Array.isArray(result.detections)) {
      return failure('INVALID_INFERENCE_METADATA');
    }
    for (const detection of result.detections) {
      if (!detection || !['person', 'sports ball'].includes(detection.label) ||
          ![detection.score, detection.x, detection.y, detection.width, detection.height].every(Number.isFinite) ||
          detection.score < 0 || detection.score > 1 ||
          detection.x < 0 || detection.y < 0 ||
          detection.width <= 0 || detection.height <= 0 ||
          detection.x + detection.width > 1.000001 ||
          detection.y + detection.height > 1.000001) {
        return failure('INVALID_GENERIC_DETECTION');
      }
    }
  }
  return Object.freeze({ valid: true, error: null });
}

function validIsoDate(value) {
  if (typeof value !== 'string' || !/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function failure(error) {
  return Object.freeze({ valid: false, error });
}


/**
 * Validate a parsed analysis record before it is shown in local history.
 * This checks stored observation integrity only; it cannot validate a referee verdict.
 */
export function validateStoredAnalysisRecord(record, expectedFileName) {
  if (!record || typeof record !== 'object') return failure('STORED_RECORD_INVALID');
  if (record.schemaVersion !== 1) return failure('STORED_RECORD_SCHEMA_UNSUPPORTED');
  if (!/^analysis-[a-z0-9-]+\.json$/.test(expectedFileName ?? '') ||
      record.id !== expectedFileName) return failure('STORED_RECORD_ID_MISMATCH');
  if (!/^case-[a-z0-9-]+$/.test(record.evidenceId ?? '')) return failure('INVALID_EVIDENCE_ID');
  if (!/^([a-f0-9]{64})$/i.test(record.sourceVideoSha256 ?? '')) return failure('INVALID_SOURCE_VIDEO_SHA256');
  if (!Number.isFinite(Date.parse(record.createdAt ?? ''))) return failure('INVALID_RECORD_TIMESTAMP');
  if (!['OBJECT_DETECTION_COMPLETED', 'INSUFFICIENT_EVIDENCE', 'FAILED'].includes(record.status)) {
    return failure('INVALID_RECORD_STATUS');
  }
  if (record.incidentReview !== undefined) {
    const review = record.incidentReview;
    const incidentTypes = ['OFFSIDE', 'FOUL', 'HANDBALL', 'PENALTY', 'GOAL_VALIDITY', 'VIOLENT_CONDUCT', 'DOGSO', 'BALL_OUT', 'OTHER'];
    const readinessStatuses = ['EVIDENCE_INTEGRITY_FAILED', 'INSUFFICIENT_EVIDENCE', 'OFFSIDE_GEOMETRY_NOT_VERIFIABLE', 'REFEREE_MODEL_NOT_VALIDATED', 'REVIEW_READY'];
    if (!review || typeof review !== 'object' ||
        !incidentTypes.includes(review.incidentType) ||
        !readinessStatuses.includes(review.readinessStatus) ||
        !Array.isArray(review.reasons) || !review.reasons.every(item => typeof item === 'string') ||
        !Array.isArray(review.missingEvidence) || !review.missingEvidence.every(item => typeof item === 'string') ||
        review.decision !== 'NO_AUTOMATED_REFEREE_VERDICT' ||
        review.verdictPermitted !== false ||
        review.humanReviewRequired !== true ||
        !Number.isFinite(Date.parse(review.evaluatedAt ?? ''))) {
      return failure('INVALID_STORED_INCIDENT_REVIEW');
    }
  }
  if (record.rulesetReview !== undefined) {
    const ruleset = record.rulesetReview;
    if (!ruleset || typeof ruleset !== 'object' ||
        !['UNVERIFIED_RULESET', 'RULESET_SELECTED_METADATA_ONLY'].includes(ruleset.status) ||
        !(ruleset.edition === null || typeof ruleset.edition === 'string') ||
        !(ruleset.effectiveFrom === null || typeof ruleset.effectiveFrom === 'string') ||
        typeof ruleset.sourceStatus !== 'string' ||
        typeof ruleset.reason !== 'string' ||
        !Array.isArray(ruleset.missing) || !ruleset.missing.every(item => typeof item === 'string') ||
        ruleset.legalAssessmentPermitted !== false ||
        (ruleset.selectedBy !== undefined && typeof ruleset.selectedBy !== 'string')) {
      return failure('INVALID_STORED_RULESET_REVIEW');
    }
    if (ruleset.status === 'UNVERIFIED_RULESET' && (ruleset.edition !== null || ruleset.effectiveFrom !== null ||
        ruleset.selectedBy !== undefined || ruleset.transitionReview !== undefined)) {
      return failure('UNVERIFIED_RULESET_MUST_NOT_CLAIM_EDITION');
    }
    if (ruleset.status === 'RULESET_SELECTED_METADATA_ONLY' &&
        (typeof ruleset.edition !== 'string' || !ruleset.edition.trim() ||
         !validIsoDate(ruleset.effectiveFrom) ||
         !['MATCH_DATE_AND_COMPETITION_START_DATE', 'MATCH_DATE_AND_HUMAN_REVIEWED_COMPETITION_TRANSITION'].includes(ruleset.selectedBy))) {
      return failure('INVALID_SELECTED_RULESET_METADATA');
    }
    if (ruleset.transitionReview !== undefined) {
      const transition = ruleset.transitionReview;
      if (!transition || typeof transition !== 'object' ||
          typeof transition.reviewerId !== 'string' || !transition.reviewerId.trim() ||
          !/^\d{4}-\d{2}-\d{2}$/.test(transition.verifiedAt ?? '') ||
          typeof transition.evidenceUrl !== 'string') {
        return failure('INVALID_STORED_IFAB_TRANSITION_REVIEW');
      }
      let evidenceUrl;
      try { evidenceUrl = new URL(transition.evidenceUrl); } catch { return failure('INVALID_STORED_IFAB_TRANSITION_REVIEW'); }
      if (evidenceUrl.protocol !== 'https:' || !evidenceUrl.hostname || evidenceUrl.username || evidenceUrl.password ||
          ruleset.selectedBy !== 'MATCH_DATE_AND_HUMAN_REVIEWED_COMPETITION_TRANSITION') {
        return failure('INVALID_STORED_IFAB_TRANSITION_REVIEW');
      }
    }
    if (ruleset.selectedBy === 'MATCH_DATE_AND_HUMAN_REVIEWED_COMPETITION_TRANSITION' &&
        ruleset.transitionReview === undefined) {
      return failure('IFAB_TRANSITION_REVIEW_PROVENANCE_REQUIRED');
    }
  }
  if (record.decisionStatus !== 'REFEREE_MODEL_NOT_VALIDATED' ||
      record.refereeDecisionIssued !== false ||
      record.modelScope !== 'GENERIC_COCO_OBJECT_DETECTION_ONLY') {
    return failure('UNSAFE_OR_UNKNOWN_DECISION_PROVENANCE');
  }
  if (typeof record.modelId !== 'string' || record.modelId.length === 0) return failure('INVALID_MODEL_ID');
  if (!Array.isArray(record.frames) || record.frames.length < 1 || record.frames.length > 48 ||
      record.frameCount !== record.frames.length) return failure('INVALID_STORED_FRAME_COUNT');
  if (!Number.isInteger(record.detectionCount) || record.detectionCount < 0) return failure('INVALID_DETECTION_COUNT');
  if (!Array.isArray(record.limitations) || !record.limitations.every(item => typeof item === 'string')) {
    return failure('INVALID_RECORD_LIMITATIONS');
  }

  let detectionCount = 0;
  const names = new Set();
  for (let index = 0; index < record.frames.length; index += 1) {
    const frame = record.frames[index];
    if (!frame || typeof frame !== 'object' || frame.index !== index + 1) {
      return failure('INVALID_STORED_FRAME_INDEX');
    }
    if (!/^frame-\d{2,}\.png$/.test(frame.imageFileName ?? '') || names.has(frame.imageFileName)) {
      return failure('INVALID_STORED_FRAME_FILENAME');
    }
    names.add(frame.imageFileName);
    if (!Number.isFinite(frame.timestampSeconds) || frame.timestampSeconds < 0 ||
        !['actual', 'requested'].includes(frame.timestampBasis)) {
      return failure('INVALID_STORED_FRAME_TIMESTAMP');
    }
    if (!/^[a-f0-9]{64}$/i.test(frame.sha256 ?? '')) return failure('INVALID_STORED_FRAME_SHA256');
    if (!Number.isInteger(frame.imageWidth) || frame.imageWidth <= 0 ||
        !Number.isInteger(frame.imageHeight) || frame.imageHeight <= 0 ||
        !Number.isFinite(frame.inferenceMs) || frame.inferenceMs < 0 ||
        !Array.isArray(frame.detections)) return failure('INVALID_STORED_FRAME_METADATA');

    for (const detection of frame.detections) {
      if (!detection || !['person', 'sports ball'].includes(detection.label) ||
          ![detection.score, detection.x, detection.y, detection.width, detection.height].every(Number.isFinite) ||
          detection.score < 0 || detection.score > 1 ||
          detection.x < 0 || detection.y < 0 ||
          detection.width <= 0 || detection.height <= 0 ||
          detection.x + detection.width > 1.000001 ||
          detection.y + detection.height > 1.000001) {
        return failure('INVALID_STORED_DETECTION');
      }
      detectionCount += 1;
    }
  }
  if (detectionCount !== record.detectionCount) return failure('STORED_DETECTION_COUNT_MISMATCH');
  return Object.freeze({ valid: true, error: null });
}
