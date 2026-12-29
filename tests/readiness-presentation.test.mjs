import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describeDecisionReadiness, localizeEvidenceRequirement, localizeReadinessReason } from '../src/referee/readinessPresentation.mjs';

test('pending state explains that integrity verification has not completed', () => {
  const view = describeDecisionReadiness(null);
  assert.equal(view.status, 'PENDING');
  assert.equal(view.verdictPermitted, false);
  assert.match(view.explanationAr, /سلامة الفيديو/);
});

test('all gate statuses have safe Arabic explanations and never permit verdicts', () => {
  const statuses = [
    'EVIDENCE_INTEGRITY_FAILED',
    'INSUFFICIENT_EVIDENCE',
    'OFFSIDE_GEOMETRY_NOT_VERIFIABLE',
    'REFEREE_MODEL_NOT_VALIDATED',
    'REVIEW_READY',
  ];
  for (const status of statuses) {
    const view = describeDecisionReadiness({ status, verdictPermitted: true });
    assert.equal(view.status, status);
    assert.equal(view.verdictPermitted, false);
    assert.ok(view.labelAr.length > 5);
    assert.ok(view.explanationAr.length > 10);
    assert.ok(['danger', 'warning', 'success'].includes(view.tone));
  }
});

test('review-ready describes technical evidence readiness only and never a referee decision', () => {
  const view = describeDecisionReadiness({ status: 'REVIEW_READY' });
  assert.match(view.labelAr, /الفحوص التقنية/);
  assert.match(view.explanationAr, /قرارًا تحكيميًا آليًا/);
  assert.equal(view.verdictPermitted, false);
});

test('offside requirements and untrusted model-registry reason are translated accurately', () => {
  assert.match(localizeEvidenceRequirement('verified camera calibration'), /معايرة الكاميرا/);
  assert.match(localizeEvidenceRequirement('verified moment the ball was played'), /لحظة لعب/);
  assert.match(localizeReadinessReason('OFFSIDE_GEOMETRY_REQUIREMENTS_NOT_MET'), /هندسة التسلل/);
  assert.match(
    localizeReadinessReason('NO_TRUSTED_ADMITTED_INCIDENT_SPECIFIC_MODEL_REGISTRY'),
    /قائمة موثوقة وموقعة/,
  );
});

test('the TypeScript declaration matches the runtime human-review contract', () => {
  const declaration = readFileSync(new URL('../src/referee/decisionEvidenceGate.d.mts', import.meta.url), 'utf8');
  assert.match(declaration, /humanReviewRequired: false;/);
  assert.doesNotMatch(declaration, /humanReviewRequired: true;/);
});

test('unknown codes remain visible rather than silently disappearing', () => {
  assert.match(localizeEvidenceRequirement('new_unknown_requirement'), /new_unknown_requirement/);
  assert.match(localizeReadinessReason('NEW_UNKNOWN_REASON'), /NEW_UNKNOWN_REASON/);
});
