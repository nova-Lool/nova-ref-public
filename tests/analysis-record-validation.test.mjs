import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAnalysisProvenance } from '../src/evidence/analysisRecordValidation.mjs';

const hash = 'a'.repeat(64);
const validInput = () => ({
  evidenceId: 'case-123-abc',
  sourceVideoSha256: hash,
  frames: [{
    imageFileName: 'frame-01.png',
    timestampSeconds: 2.5,
    timestampBasis: 'requested',
    sha256: hash,
    result: {
      status: 'COMPLETED',
      modelId: 'efficientdet-lite0-int8-coco-v1',
      modelScope: 'GENERIC_COCO_OBJECT_DETECTION_ONLY',
      refereeDecisionModel: false,
      timestampSeconds: 2.5,
      timestampBasis: 'requested',
      sourceFrameSha256: hash,
      imageWidth: 640,
      imageHeight: 360,
      inferenceMs: 12.4,
      detections: [{ label: 'person', score: 0.9, x: 0.1, y: 0.2, width: 0.2, height: 0.5 }],
    },
  }],
});

test('accepts a complete local observation provenance packet', () => {
  assert.deepEqual(validateAnalysisProvenance(validInput()), { valid: true, error: null });
});

test('rejects invalid source and frame hashes', () => {
  const input = validInput();
  input.sourceVideoSha256 = 'not-a-hash';
  assert.equal(validateAnalysisProvenance(input).error, 'INVALID_SOURCE_VIDEO_SHA256');
  const next = validInput();
  next.frames[0].sha256 = 'bad';
  assert.equal(validateAnalysisProvenance(next).error, 'INVALID_FRAME_SHA256');
});

test('rejects frame hash or timestamp provenance mismatches', () => {
  const hashMismatch = validInput();
  hashMismatch.frames[0].result.sourceFrameSha256 = 'b'.repeat(64);
  assert.equal(validateAnalysisProvenance(hashMismatch).error, 'FRAME_HASH_PROVENANCE_MISMATCH');
  const timeMismatch = validInput();
  timeMismatch.frames[0].result.timestampSeconds = 3;
  assert.equal(validateAnalysisProvenance(timeMismatch).error, 'FRAME_TIMESTAMP_PROVENANCE_MISMATCH');
});

test('rejects requested/actual timestamp basis confusion and malformed detections', () => {
  const basisMismatch = validInput();
  basisMismatch.frames[0].result.timestampBasis = 'actual';
  assert.equal(validateAnalysisProvenance(basisMismatch).error, 'FRAME_TIMESTAMP_PROVENANCE_MISMATCH');
  const detection = validInput();
  detection.frames[0].result.detections[0].x = 0.9;
  assert.equal(validateAnalysisProvenance(detection).error, 'INVALID_GENERIC_DETECTION');
});

test('accepts more than the legacy 48-frame limit up to the 450-frame coarse-scan cap', () => {
  const input = validInput();
  input.frames = Array.from({ length: 49 }, (_, index) => {
    const frame = validInput().frames[0];
    const timestampSeconds = index + 0.5;
    return {
      ...frame,
      imageFileName: 'frame-' + String(index + 1).padStart(2, '0') + '.png',
      timestampSeconds,
      result: { ...frame.result, timestampSeconds },
    };
  });
  assert.deepEqual(validateAnalysisProvenance(input), { valid: true, error: null });
});

test('accepts the exact 450-frame maximum used by the bounded coarse scan', () => {
  const input = validInput();
  input.frames = Array.from({ length: 450 }, (_, index) => {
    const frame = validInput().frames[0];
    const timestampSeconds = index + 0.5;
    return {
      ...frame,
      imageFileName: 'frame-' + String(index + 1).padStart(4, '0') + '.png',
      timestampSeconds,
      result: { ...frame.result, timestampSeconds },
    };
  });
  assert.deepEqual(validateAnalysisProvenance(input), { valid: true, error: null });
});

test('rejects empty and over-limit frame collections', () => {
  const empty = validInput();
  empty.frames = [];
  assert.equal(validateAnalysisProvenance(empty).error, 'INVALID_ANALYSIS_FRAME_COUNT');
  const tooMany = validInput();
  tooMany.frames = Array.from({ length: 451 }, (_, index) => ({
    ...validInput().frames[0],
    imageFileName: 'frame-' + String(index + 1).padStart(2, '0') + '.png',
  }));
  assert.equal(validateAnalysisProvenance(tooMany).error, 'INVALID_ANALYSIS_FRAME_COUNT');
});


const storedRecord = () => ({
  schemaVersion: 1,
  id: 'analysis-123-abc.json',
  evidenceId: 'case-123-abc',
  createdAt: '2026-12-26T10:00:00.000Z',
  status: 'OBJECT_DETECTION_COMPLETED',
  decisionStatus: 'REFEREE_MODEL_NOT_VALIDATED',
  modelId: 'efficientdet-lite0-int8-coco-v1',
  modelScope: 'GENERIC_COCO_OBJECT_DETECTION_ONLY',
  refereeDecisionIssued: false,
  sourceVideoSha256: hash,
  frameCount: 1,
  detectionCount: 1,
  frames: [{
    index: 1,
    imageFileName: 'frame-01.png',
    timestampSeconds: 2.5,
    timestampBasis: 'requested',
    sha256: hash,
    imageWidth: 640,
    imageHeight: 360,
    inferenceMs: 12.4,
    detections: [{ label: 'person', score: 0.9, x: 0.1, y: 0.2, width: 0.2, height: 0.5 }],
  }],
  failureCode: null,
  limitations: ['Generic observations only; no referee decision.'],
});

test('accepts a structurally valid saved local observation record', async () => {
  const { validateStoredAnalysisRecord } = await import('../src/evidence/analysisRecordValidation.mjs');
  assert.deepEqual(validateStoredAnalysisRecord(storedRecord(), 'analysis-123-abc.json'), { valid: true, error: null });
});

test('accepts the exact 450-frame maximum in persisted local history', async () => {
  const { validateStoredAnalysisRecord } = await import('../src/evidence/analysisRecordValidation.mjs');
  const record = storedRecord();
  record.frames = Array.from({ length: 450 }, (_, index) => ({
    ...storedRecord().frames[0],
    index: index + 1,
    imageFileName: 'frame-' + String(index + 1).padStart(4, '0') + '.png',
    timestampSeconds: index + 0.5,
  }));
  record.frameCount = 450;
  record.detectionCount = 450;
  assert.deepEqual(validateStoredAnalysisRecord(record, 'analysis-123-abc.json'), { valid: true, error: null });
});

test('rejects persisted local history above the 450-frame cap', async () => {
  const { validateStoredAnalysisRecord } = await import('../src/evidence/analysisRecordValidation.mjs');
  const record = storedRecord();
  record.frames = Array.from({ length: 451 }, (_, index) => ({
    ...storedRecord().frames[0],
    index: index + 1,
    imageFileName: 'frame-' + String(index + 1).padStart(4, '0') + '.png',
    timestampSeconds: index + 0.5,
  }));
  record.frameCount = 451;
  record.detectionCount = 451;
  assert.equal(validateStoredAnalysisRecord(record, 'analysis-123-abc.json').error, 'INVALID_STORED_FRAME_COUNT');
});

test('rejects tampered saved record identity, verdict fields, frame hashes and counts', async () => {
  const { validateStoredAnalysisRecord } = await import('../src/evidence/analysisRecordValidation.mjs');
  const wrongId = storedRecord();
  wrongId.id = 'analysis-other.json';
  assert.equal(validateStoredAnalysisRecord(wrongId, 'analysis-123-abc.json').error, 'STORED_RECORD_ID_MISMATCH');

  const verdict = storedRecord();
  verdict.refereeDecisionIssued = true;
  assert.equal(validateStoredAnalysisRecord(verdict, 'analysis-123-abc.json').error, 'UNSAFE_OR_UNKNOWN_DECISION_PROVENANCE');

  const frameHash = storedRecord();
  frameHash.frames[0].sha256 = 'bad';
  assert.equal(validateStoredAnalysisRecord(frameHash, 'analysis-123-abc.json').error, 'INVALID_STORED_FRAME_SHA256');

  const count = storedRecord();
  count.detectionCount = 7;
  assert.equal(validateStoredAnalysisRecord(count, 'analysis-123-abc.json').error, 'STORED_DETECTION_COUNT_MISMATCH');
});

test('rejects unsupported labels and invalid normalized boxes in saved records', async () => {
  const { validateStoredAnalysisRecord } = await import('../src/evidence/analysisRecordValidation.mjs');
  const record = storedRecord();
  record.frames[0].detections[0].label = 'offside';
  assert.equal(validateStoredAnalysisRecord(record, 'analysis-123-abc.json').error, 'INVALID_STORED_DETECTION');
});

test('accepts a valid incident readiness snapshot without treating it as a verdict', async () => {
  const { validateStoredAnalysisRecord } = await import('../src/evidence/analysisRecordValidation.mjs');
  const record = storedRecord();
  record.incidentReview = {
    incidentType: 'OFFSIDE',
    readinessStatus: 'OFFSIDE_GEOMETRY_NOT_VERIFIABLE',
    reasons: ['OFFSIDE_GEOMETRY_REQUIREMENTS_NOT_MET'],
    missingEvidence: ['verified camera calibration'],
    decision: 'NO_AUTOMATED_REFEREE_VERDICT',
    verdictPermitted: false,
    humanReviewRequired: false,
    evaluatedAt: '2026-12-26T12:00:00.000Z',
  };
  assert.deepEqual(validateStoredAnalysisRecord(record, 'analysis-123-abc.json'), { valid: true, error: null });
});

test('rejects any persisted incident snapshot that attempts to permit an automated verdict', async () => {
  const { validateStoredAnalysisRecord } = await import('../src/evidence/analysisRecordValidation.mjs');
  const record = storedRecord();
  record.incidentReview = {
    incidentType: 'FOUL',
    readinessStatus: 'REVIEW_READY',
    reasons: [],
    missingEvidence: [],
    decision: 'AUTOMATED_FOUL_VERDICT',
    verdictPermitted: true,
    humanReviewRequired: false,
    evaluatedAt: '2026-12-26T12:00:00.000Z',
  };
  assert.equal(validateStoredAnalysisRecord(record, 'analysis-123-abc.json').error, 'INVALID_STORED_INCIDENT_REVIEW');
});

test('rejects unknown incident types and readiness statuses in saved snapshots', async () => {
  const { validateStoredAnalysisRecord } = await import('../src/evidence/analysisRecordValidation.mjs');
  const record = storedRecord();
  record.incidentReview = {
    incidentType: 'UNSUPPORTED',
    readinessStatus: 'VERDICT_CONFIRMED',
    reasons: [],
    missingEvidence: [],
    decision: 'NO_AUTOMATED_REFEREE_VERDICT',
    verdictPermitted: false,
    humanReviewRequired: false,
    evaluatedAt: '2026-12-26T12:00:00.000Z',
  };
  assert.equal(validateStoredAnalysisRecord(record, 'analysis-123-abc.json').error, 'INVALID_STORED_INCIDENT_REVIEW');
});

test('accepts explicit fail-closed IFAB ruleset metadata without enabling legal assessment', async () => {
  const { validateStoredAnalysisRecord } = await import('../src/evidence/analysisRecordValidation.mjs');
  const record = storedRecord();
  record.rulesetReview = {
    status: 'UNVERIFIED_RULESET',
    edition: null,
    effectiveFrom: null,
    sourceStatus: 'UNVERIFIED',
    reason: 'INVALID_OR_MISSING_MATCH_DATE',
    missing: ['matchDate'],
    legalAssessmentPermitted: false,
  };
  assert.deepEqual(validateStoredAnalysisRecord(record, 'analysis-123-abc.json'), { valid: true, error: null });
});

test('rejects a ruleset record that claims an edition while unverified', async () => {
  const { validateStoredAnalysisRecord } = await import('../src/evidence/analysisRecordValidation.mjs');
  const record = storedRecord();
  record.rulesetReview = {
    status: 'UNVERIFIED_RULESET',
    edition: '2026/27',
    effectiveFrom: '2026-07-01',
    sourceStatus: 'UNVERIFIED',
    reason: 'MISSING_COMPETITION_DATA',
    missing: ['competitionStartDate'],
    legalAssessmentPermitted: false,
  };
  assert.equal(validateStoredAnalysisRecord(record, 'analysis-123-abc.json').error, 'UNVERIFIED_RULESET_MUST_NOT_CLAIM_EDITION');
});


test('accepts human-reviewed IFAB transition provenance while keeping legal assessment disabled', async () => {
  const { validateStoredAnalysisRecord } = await import('../src/evidence/analysisRecordValidation.mjs');
  const record = storedRecord();
  record.rulesetReview = {
    status: 'RULESET_SELECTED_METADATA_ONLY',
    edition: '2026/27',
    effectiveFrom: '2026-07-01',
    sourceStatus: 'official_index_and_edition_verified',
    reason: '',
    missing: [],
    legalAssessmentPermitted: false,
    selectedBy: 'MATCH_DATE_AND_HUMAN_REVIEWED_COMPETITION_TRANSITION',
    transitionReview: {
      reviewerId: 'reviewer-1',
      verifiedAt: '2026-07-02',
      evidenceUrl: 'https://example.org/competition-regulations'
    }
  };
  assert.deepEqual(validateStoredAnalysisRecord(record, 'analysis-123-abc.json'), { valid: true, error: null });
});

test('rejects human-reviewed transition metadata without reviewer provenance', async () => {
  const { validateStoredAnalysisRecord } = await import('../src/evidence/analysisRecordValidation.mjs');
  const record = storedRecord();
  record.rulesetReview = {
    status: 'RULESET_SELECTED_METADATA_ONLY',
    edition: '2026/27',
    effectiveFrom: '2026-07-01',
    sourceStatus: 'official_index_and_edition_verified',
    reason: '',
    missing: [],
    legalAssessmentPermitted: false,
    selectedBy: 'MATCH_DATE_AND_HUMAN_REVIEWED_COMPETITION_TRANSITION'
  };
  assert.equal(validateStoredAnalysisRecord(record, 'analysis-123-abc.json').error, 'IFAB_TRANSITION_REVIEW_PROVENANCE_REQUIRED');
});

test('rejects non-HTTPS IFAB transition evidence in saved records', async () => {
  const { validateStoredAnalysisRecord } = await import('../src/evidence/analysisRecordValidation.mjs');
  const record = storedRecord();
  record.rulesetReview = {
    status: 'RULESET_SELECTED_METADATA_ONLY',
    edition: '2026/27',
    effectiveFrom: '2026-07-01',
    sourceStatus: 'official_index_and_edition_verified',
    reason: '',
    missing: [],
    legalAssessmentPermitted: false,
    selectedBy: 'MATCH_DATE_AND_HUMAN_REVIEWED_COMPETITION_TRANSITION',
    transitionReview: {
      reviewerId: 'reviewer-1',
      verifiedAt: '2026-07-02',
      evidenceUrl: 'http://example.org/competition-regulations'
    }
  };
  assert.equal(validateStoredAnalysisRecord(record, 'analysis-123-abc.json').error, 'INVALID_STORED_IFAB_TRANSITION_REVIEW');
});

test('rejects IFAB metadata that attempts to permit automated legal assessment', async () => {
  const { validateStoredAnalysisRecord } = await import('../src/evidence/analysisRecordValidation.mjs');
  const record = storedRecord();
  record.rulesetReview = {
    status: 'RULESET_SELECTED_METADATA_ONLY',
    edition: '2026/27',
    effectiveFrom: '2026-07-01',
    sourceStatus: 'official_index_and_edition_verified',
    reason: 'MATCH_DATE_AND_DOCUMENTED_COMPETITION_TRANSITION',
    missing: [],
    legalAssessmentPermitted: true,
  };
  assert.equal(validateStoredAnalysisRecord(record, 'analysis-123-abc.json').error, 'INVALID_STORED_RULESET_REVIEW');
});


test('rejects impossible IFAB transition review dates', async () => {
  const { validateStoredAnalysisRecord } = await import('../src/evidence/analysisRecordValidation.mjs');
  const record = storedRecord();
  record.rulesetReview = {
    status: 'RULESET_SELECTED_METADATA_ONLY',
    edition: '2026/27',
    effectiveFrom: '2026-07-01',
    sourceStatus: 'official_index_and_edition_verified',
    reason: '',
    missing: [],
    legalAssessmentPermitted: false,
    selectedBy: 'MATCH_DATE_AND_HUMAN_REVIEWED_COMPETITION_TRANSITION',
    transitionReview: {
      reviewerId: 'reviewer-1',
      verifiedAt: '2026-99-99',
      evidenceUrl: 'https://example.org/competition-regulations'
    }
  };
  assert.equal(validateStoredAnalysisRecord(record, 'analysis-123-abc.json').error, 'INVALID_STORED_IFAB_TRANSITION_REVIEW');
});

test('rejects selected IFAB metadata with an impossible effective date', async () => {
  const { validateStoredAnalysisRecord } = await import('../src/evidence/analysisRecordValidation.mjs');
  const record = storedRecord();
  record.rulesetReview = {
    status: 'RULESET_SELECTED_METADATA_ONLY',
    edition: '2026/27',
    effectiveFrom: '2026-99-99',
    sourceStatus: 'official_index_and_edition_verified',
    reason: '',
    missing: [],
    legalAssessmentPermitted: false,
    selectedBy: 'MATCH_DATE_AND_COMPETITION_START_DATE'
  };
  assert.equal(validateStoredAnalysisRecord(record, 'analysis-123-abc.json').error, 'INVALID_SELECTED_RULESET_METADATA');
});

test('rejects unknown IFAB ruleset selection provenance', async () => {
  const { validateStoredAnalysisRecord } = await import('../src/evidence/analysisRecordValidation.mjs');
  const record = storedRecord();
  record.rulesetReview = {
    status: 'RULESET_SELECTED_METADATA_ONLY',
    edition: '2026/27',
    effectiveFrom: '2026-07-01',
    sourceStatus: 'official_index_and_edition_verified',
    reason: '',
    missing: [],
    legalAssessmentPermitted: false,
    selectedBy: 'AUTOMATIC_GUESS'
  };
  assert.equal(validateStoredAnalysisRecord(record, 'analysis-123-abc.json').error, 'INVALID_SELECTED_RULESET_METADATA');
});
