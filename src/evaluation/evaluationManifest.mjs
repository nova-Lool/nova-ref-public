/**
 * Validate a local referee-evaluation manifest before any metrics are computed.
 * This is an admission/split-integrity check, not a model accuracy validator.
 */
const SPLITS = new Set(['TRAIN', 'VALIDATION', 'TEST']);
const MEDIA = new Set(['SYNTHETIC', 'RIGHTS_CLEARED_LOCAL']);
const INCIDENTS = new Set([
  'OFFSIDE', 'FOUL', 'HANDBALL', 'PENALTY', 'GOAL_VALIDITY',
  'VIOLENT_CONDUCT', 'DOGSO', 'BALL_OUT', 'OTHER',
]);

export function validateEvaluationManifest(manifest) {
  const issues = [];
  const add = (code, path, detail) => issues.push(Object.freeze({ code, path, detail }));
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    return Object.freeze({ valid: false, eligibleForDomainMetrics: false,
      issues: Object.freeze([{ code: 'MANIFEST_INVALID', path: '$', detail: 'Manifest must be an object.' }]) });
  }
  if (manifest.schemaVersion !== 1) add('SCHEMA_VERSION_UNSUPPORTED', 'schemaVersion', 'Expected schemaVersion 1.');
  const dataset = manifest.dataset;
  if (!dataset || typeof dataset !== 'object') {
    add('DATASET_METADATA_MISSING', 'dataset', 'Dataset metadata is required.');
  } else {
    if (dataset.splitPolicy !== 'MATCH_DISJOINT') add('SPLIT_POLICY_NOT_MATCH_DISJOINT', 'dataset.splitPolicy', 'Splits must be disjoint by match/source recording.');
    if (dataset.containsUserMedia !== false) add('USER_MEDIA_NOT_ADMISSIBLE', 'dataset.containsUserMedia', 'User-uploaded media cannot enter a central evaluation manifest.');
    if (!['VERIFIED_PRODUCT_USE', 'SYNTHETIC_ONLY'].includes(dataset.rightsStatus)) {
      add('DATASET_RIGHTS_NOT_CLEARED', 'dataset.rightsStatus', 'Only verified product-use rights or synthetic-only fixtures are admissible.');
    }
    if (dataset.rightsStatus === 'VERIFIED_PRODUCT_USE' &&
        (typeof dataset.rightsEvidence !== 'string' || dataset.rightsEvidence.trim().length < 8)) {
      add('DATASET_RIGHTS_EVIDENCE_MISSING', 'dataset.rightsEvidence', 'Document exact rights evidence.');
    }
  }
  if (!Array.isArray(manifest.cases) || manifest.cases.length === 0) {
    add('CASES_MISSING', 'cases', 'At least one case is required.');
  } else {
    const caseIds = new Set();
    const matchSplits = new Map();
    for (let index = 0; index < manifest.cases.length; index += 1) {
      const item = manifest.cases[index];
      const path = 'cases[' + index + ']';
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        add('CASE_INVALID', path, 'Case must be an object.');
        continue;
      }
      if (typeof item.caseId !== 'string' || !/^[a-zA-Z0-9._-]+$/.test(item.caseId)) {
        add('CASE_ID_INVALID', path + '.caseId', 'A stable case ID is required.');
      } else if (caseIds.has(item.caseId)) {
        add('CASE_ID_DUPLICATE', path + '.caseId', 'Case IDs must be unique.');
      } else caseIds.add(item.caseId);
      if (!INCIDENTS.has(item.incidentType)) add('INCIDENT_TYPE_INVALID', path + '.incidentType', 'Unsupported incident type.');
      if (!SPLITS.has(item.split)) add('SPLIT_INVALID', path + '.split', 'Split must be TRAIN, VALIDATION, or TEST.');
      if (typeof item.matchGroupId !== 'string' || item.matchGroupId.trim() === '') {
        add('MATCH_GROUP_REQUIRED', path + '.matchGroupId', 'A stable match/source recording group is required.');
      } else if (SPLITS.has(item.split)) {
        const prior = matchSplits.get(item.matchGroupId);
        if (prior && prior !== item.split) add('MATCH_SPLIT_LEAKAGE', path + '.matchGroupId', 'One match/source recording appears in multiple splits.');
        else matchSplits.set(item.matchGroupId, item.split);
      }
      if (!MEDIA.has(item.mediaKind)) add('MEDIA_KIND_INVALID', path + '.mediaKind', 'Unsupported media kind.');
      if (item.mediaKind === 'RIGHTS_CLEARED_LOCAL') {
        if (dataset?.rightsStatus !== 'VERIFIED_PRODUCT_USE') add('CASE_RIGHTS_NOT_CLEARED', path + '.mediaKind', 'Rights-cleared footage requires verified product-use dataset rights.');
        if (typeof item.rightsEvidence !== 'string' || item.rightsEvidence.trim().length < 8) {
          add('CASE_RIGHTS_EVIDENCE_MISSING', path + '.rightsEvidence', 'Record the exact rights basis for this case.');
        }
      }
      if (item.mediaKind === 'SYNTHETIC' && dataset?.rightsStatus !== 'SYNTHETIC_ONLY') {
        add('SYNTHETIC_DATASET_STATUS_MISMATCH', path + '.mediaKind', 'Synthetic fixtures require SYNTHETIC_ONLY dataset status.');
      }
      if (item.annotationStatus !== 'ADJUDICATED') {
        add('ANNOTATION_NOT_ADJUDICATED', path + '.annotationStatus', 'Evaluation labels must be independently reviewed and adjudicated.');
      }
      const reviewers = item.independentAnnotatorIds;
      if (!Array.isArray(reviewers) || reviewers.length < 2 ||
          reviewers.some(value => typeof value !== 'string' || value.trim() === '') ||
          new Set(reviewers).size < 2) {
        add('TWO_INDEPENDENT_ANNOTATORS_REQUIRED', path + '.independentAnnotatorIds', 'At least two distinct annotator IDs are required.');
      }
      if (!['AGREED', 'ADJUDICATED'].includes(item.adjudicationStatus)) {
        add('ADJUDICATION_STATUS_REQUIRED', path + '.adjudicationStatus', 'Record agreement or a documented adjudication.');
      }
    }
  }
  const valid = issues.length === 0;
  const eligibleForDomainMetrics = valid && dataset?.rightsStatus === 'VERIFIED_PRODUCT_USE' &&
    manifest.cases.every(item => item.mediaKind === 'RIGHTS_CLEARED_LOCAL');
  return Object.freeze({
    valid,
    eligibleForDomainMetrics,
    issues: Object.freeze(issues),
    limitations: Object.freeze([
      'Manifest validity does not prove annotation quality, model accuracy, or legal sufficiency beyond the supplied rights evidence.',
      'Synthetic-only fixtures may validate software behavior and abstention logic, never football-domain accuracy.',
      'No media is read, copied, uploaded, or processed by this validator.',
    ]),
  });
}
