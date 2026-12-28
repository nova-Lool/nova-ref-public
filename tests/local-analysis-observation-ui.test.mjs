import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const analysis = readFileSync(new URL('../app/(tabs)/analysis.tsx', import.meta.url), 'utf8');
const tracker = readFileSync(new URL('../src/vision/temporalDetectionTracker.mjs', import.meta.url), 'utf8');

test('analysis renders the saved local frame itself, not a remote media URL', () => {
  assert.match(analysis, /<Image source=\{\{uri:frame\.uri\}\}/);
  assert.match(analysis, /frame\.imageFileName/);
  assert.doesNotMatch(analysis, /https?:\/\/[^'"]+\.(?:mp4|mov|webm|png|jpe?g)/i);
});

test('detection boxes use normalized model coordinates over the matching frame', () => {
  assert.match(analysis, /result\.detections\.map\(\(detection,detectionIndex\)/);
  assert.match(analysis, /left:\(detection\.x\*100\)\+'%'/);
  assert.match(analysis, /top:\(detection\.y\*100\)\+'%'/);
  assert.match(analysis, /width:\(detection\.width\*100\)\+'%'/);
  assert.match(analysis, /height:\(detection\.height\*100\)\+'%'/);
});

test('visible confidence is explicitly a generic observation, not referee confidence', () => {
  assert.match(analysis, /Math\.round\(detection\.score\*100\)/);
  assert.match(analysis, /رصد عام/);
  assert.match(analysis, /النموذج الحالي EfficientDet-Lite0 \(COCO\)/);
  assert.match(analysis, /لا يتعرف على المخالفات ولا يقرر التسلل أو صحة الهدف/);
});

test('timeline distinguishes actual timestamps from requested extraction times', () => {
  assert.match(analysis, /توقيت فعلي من المشغل/);
  assert.match(analysis, /توقيت مطلوب للاستخراج/);
  assert.match(analysis, /timestampBasis==='actual'/);
});

test('temporary tracklets are never presented as player identities', () => {
  assert.match(analysis, /مسارات رصد مؤقتة بين العينة، وليست هويات لاعبين/);
  assert.match(tracker, /not player or referee identities/i);
  assert.match(tracker, /not continuous full-video tracking/i);
});

test('the analysis screen has no executable remote inference or evidence-upload calls', () => {
  assert.doesNotMatch(analysis, /\bfetch\s*\(|XMLHttpRequest|axios\.(?:post|put|request)\s*\(|supabase\.(?:from|functions|storage)\s*\(/i);
  assert.match(analysis, /لا يغادر الفيديو أو الإطارات هذا الجهاز/);
  assert.match(analysis, /لا توجد اتصالات Supabase أو Gemini أو خدمات شبكية في مسار الفيديو/);
});

test('generic detections cannot create an automated referee verdict', () => {
  assert.match(analysis, /decision:'NO_AUTOMATED_REFEREE_VERDICT'/);
  assert.match(analysis, /verdictPermitted:false/);
  assert.match(analysis, /humanReviewRequired:false/);
  assert.match(analysis, /INSUFFICIENT_EVIDENCE · REFEREE_MODEL_NOT_VALIDATED · NO_DECISION_ISSUED/);
});


test('analysis never asks the user to select or classify an incident', () => {
  assert.doesNotMatch(analysis, /INCIDENT_OPTIONS|setIncidentType|ما الواقعة التي تريد مراجعتها|GUIDED INCIDENT INTAKE/);
  assert.match(analysis, /AUTOMATIC ANALYSIS \/ NO MANUAL CLASSIFICATION/);
});

test('automated pipeline does not depend on an in-app human review', () => {
  assert.match(analysis, /humanReviewAvailable:false/);
  assert.match(analysis, /humanReviewRequired:false/);
});
