import test from 'node:test';
import assert from 'node:assert/strict';
import { validateEvaluationManifest } from '../src/evaluation/evaluationManifest.mjs';

const base = () => ({
  schemaVersion: 1,
  dataset: {
    datasetId: 'cleared-set-v1',
    rightsStatus: 'VERIFIED_PRODUCT_USE',
    rightsEvidence: 'Written product evaluation permission v1',
    splitPolicy: 'MATCH_DISJOINT',
    containsUserMedia: false,
  },
  cases: [{
    caseId: 'case-001',
    incidentType: 'FOUL',
    split: 'TRAIN',
    matchGroupId: 'match-A',
    mediaKind: 'RIGHTS_CLEARED_LOCAL',
    rightsEvidence: 'License permits local product evaluation',
    annotationStatus: 'ADJUDICATED',
    independentAnnotatorIds: ['referee-A', 'referee-B'],
    adjudicationStatus: 'AGREED',
    expectedSystemDisposition: 'ABSTAIN',
  }],
});

test('admits a fully documented match-disjoint rights-cleared manifest', () => {
  const result = validateEvaluationManifest(base());
  assert.equal(result.valid, true);
  assert.equal(result.eligibleForDomainMetrics, true);
});
test('synthetic-only manifests are software-test eligible, never domain-metric eligible', () => {
  const value = base();
  value.dataset.rightsStatus = 'SYNTHETIC_ONLY';
  delete value.dataset.rightsEvidence;
  value.cases[0].mediaKind = 'SYNTHETIC';
  delete value.cases[0].rightsEvidence;
  const result = validateEvaluationManifest(value);
  assert.equal(result.valid, true);
  assert.equal(result.eligibleForDomainMetrics, false);
});
test('rejects one match/source recording leaking across splits', () => {
  const value = base();
  value.cases.push({ ...value.cases[0], caseId: 'case-002', split: 'TEST' });
  const result = validateEvaluationManifest(value);
  assert.equal(result.valid, false);
  assert.ok(result.issues.some(issue => issue.code === 'MATCH_SPLIT_LEAKAGE'));
});
test('rejects unknown or research-only rights and user media', () => {
  const value = base();
  value.dataset.rightsStatus = 'RESEARCH_ONLY';
  value.dataset.containsUserMedia = true;
  const result = validateEvaluationManifest(value);
  assert.equal(result.valid, false);
  assert.ok(result.issues.some(issue => issue.code === 'DATASET_RIGHTS_NOT_CLEARED'));
  assert.ok(result.issues.some(issue => issue.code === 'USER_MEDIA_NOT_ADMISSIBLE'));
});
test('requires two distinct independent annotators and adjudication', () => {
  const value = base();
  value.cases[0].independentAnnotatorIds = ['same', 'same'];
  value.cases[0].annotationStatus = 'SINGLE_ANNOTATOR';
  value.cases[0].adjudicationStatus = 'PENDING';
  const result = validateEvaluationManifest(value);
  assert.equal(result.valid, false);
  assert.ok(result.issues.some(issue => issue.code === 'TWO_INDEPENDENT_ANNOTATORS_REQUIRED'));
  assert.ok(result.issues.some(issue => issue.code === 'ANNOTATION_NOT_ADJUDICATED'));
});
test('requires stable match group and unique case IDs', () => {
  const value = base();
  value.cases.push({ ...value.cases[0], matchGroupId: '', caseId: 'case-001' });
  const result = validateEvaluationManifest(value);
  assert.equal(result.valid, false);
  assert.ok(result.issues.some(issue => issue.code === 'MATCH_GROUP_REQUIRED'));
  assert.ok(result.issues.some(issue => issue.code === 'CASE_ID_DUPLICATE'));
});
test('does not treat an empty manifest or malformed input as valid', () => {
  assert.equal(validateEvaluationManifest(null).valid, false);
  const value = base();
  value.cases = [];
  assert.equal(validateEvaluationManifest(value).valid, false);
});
