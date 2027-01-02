import fs from 'node:fs';
import assert from 'node:assert/strict';

const intake = fs.readFileSync('app/(tabs)/case.tsx', 'utf8');
const evidenceStore = fs.readFileSync('src/evidence/localEvidenceStore.ts', 'utf8');
const localRoom = fs.readFileSync('app/(tabs)/analysis.tsx', 'utf8');
const readinessPresentation = fs.readFileSync('src/referee/readinessPresentation.mjs', 'utf8');
const caseDetails = fs.readFileSync('app/case/[id].tsx', 'utf8');
const cloudFunction = fs.readFileSync('supabase/functions/analyze-case/index.ts', 'utf8');
const privacyMigration = fs.readFileSync('supabase/migrations/20261224000100_nova_ref_local_only_privacy_lock.sql', 'utf8');
const report = fs.readFileSync('app/(tabs)/report.tsx', 'utf8');
const truthRoom = fs.readFileSync('app/(tabs)/truth-room.tsx', 'utf8');
const home = fs.readFileSync('app/(tabs)/index.tsx', 'utf8');
const nativeVision = fs.readFileSync('modules/nova-ref-vision/android/src/main/java/com/novaref/vision/NovaRefVisionModule.kt', 'utf8');
const localVisionApi = fs.readFileSync('src/vision/localObjectDetection.ts', 'utf8');


// Intake must keep all selected media on-device.
assert.ok(!intake.includes("from '@/lib/supabase'"), 'Video intake must not import Supabase.');
assert.ok(!intake.includes('functions.invoke') && !intake.includes('storage.from') && !intake.includes('fetch('),
  'Video intake must not upload evidence or call remote AI.');
assert.ok(intake.includes("mediaTypes: ['videos']"));
assert.ok(intake.includes('allowsMultipleSelection: false'));
assert.ok(intake.includes('useVideoPlayer(null)'));
assert.ok(intake.includes('generateThumbnailsAsync'));
assert.ok(intake.includes('saveLocalEvidence'));
assert.ok(intake.includes('verifyLocalEvidence'));
assert.ok(intake.includes("router.push('/(tabs)/analysis')"), 'Saving a complete local evidence packet must open the Analysis Room automatically.');

// The evidence archive must not contain network or remote-AI code.
assert.ok(!evidenceStore.includes('fetch(') && !evidenceStore.includes('.upload(') &&
  !evidenceStore.toLowerCase().includes('supabase') && !evidenceStore.toLowerCase().includes('gemini'));
assert.ok(evidenceStore.includes('new Directory(Paths.document, ROOT_NAME)'));
assert.ok(evidenceStore.includes("storedVideo.digest('SHA-256')"));
assert.ok(evidenceStore.includes("destination.digest('SHA-256')"));
assert.ok(evidenceStore.includes('verifyLocalEvidence'));

// Analysis Room is a local evidence integrity preflight, not a fabricated detector.
for (const forbidden of ["from '@/lib/supabase'", 'supabase.functions', 'functions.invoke', 'storage.from', 'fetch(']) {
  assert.ok(!localRoom.includes(forbidden), `Analysis Room must not contain ${forbidden}.`);
}
assert.ok(localRoom.includes('listLocalEvidence'));
assert.ok(localRoom.includes('verifyLocalEvidence'));
assert.ok(localRoom.includes('INSUFFICIENT_EVIDENCE'));
assert.ok(localRoom.includes('MODEL_NOT_VALIDATED'));
assert.ok(localRoom.includes('state="blocked"'));
assert.ok(localRoom.includes("evaluateDecisionReadiness"), 'Analysis Room must use the shared evidence gate.');
assert.ok(localRoom.includes('describeDecisionReadiness'), 'Analysis Room must present evidence readiness in Arabic.');
assert.ok(localRoom.includes('localizeEvidenceRequirement') && localRoom.includes('localizeReadinessReason'), 'Analysis Room must explain missing evidence and reason codes.');
assert.ok(readinessPresentation.includes('verdictPermitted: false'), 'Readiness presentation must never permit automated referee verdicts.');
assert.ok(readinessPresentation.includes('OFFSIDE_GEOMETRY_NOT_VERIFIABLE'), 'Arabic readiness presentation must preserve the offside geometry abstention state.');
assert.ok(!localRoom.includes('INCIDENT_OPTIONS') && !localRoom.includes('setIncidentType'), 'Analysis Room must not require manual incident classification.');
assert.ok(localRoom.includes('AUTOMATIC ANALYSIS / NO MANUAL CLASSIFICATION'), 'Analysis Room must clearly present the automatic-only workflow.');
assert.ok(readinessPresentation.includes('OFFSIDE_GEOMETRY_NOT_VERIFIABLE'), 'Shared readiness presentation must expose unverified offside geometry.');
assert.ok(localRoom.includes('لم يصدر قرار تحكيمي') && localRoom.includes('NO_DECISION_ISSUED'), 'Analysis Room must clearly abstain from unvalidated referee verdicts.');
assert.ok(localRoom.includes('specializedModelValidated:false'), 'The UI must fail closed until an incident-specific model is validated.');
assert.ok(localRoom.includes('autoRunAttemptedRef'), 'New local evidence must be scanned automatically once.');
assert.ok(localRoom.includes('runPipelineRef.current=runAutomaticLocalPipeline') || localRoom.includes('runPipelineRef.current=runBoundedChunkedPipeline'), 'Automatic scan must use the same guarded local pipeline as manual retry.');
assert.ok(localRoom.includes('runChunkedLocalVideoAnalysis') && localRoom.includes('loadLocalAnalysisPresentationPage'), 'The Analysis Room must use bounded chunked inference and verified result-page hydration.');
assert.ok(localRoom.includes('listLocalAnalyses()'), 'Existing local analysis records must prevent duplicate automatic scans.');
assert.ok(localRoom.includes('if(visionBusy)return'), 'Evidence selection must be locked while a scan is active.');
assert.ok(localRoom.includes('cancelRequestedRef'), 'Local analysis must expose a safe cancellation signal.');
assert.ok(localRoom.includes('ANALYSIS_CANCELLED_BY_USER'), 'Cancellation must be checked between local inference operations.');
const cancelCatchIndex = localRoom.indexOf("else if(message==='ANALYSIS_CANCELLED_BY_USER')");
const saveCommitIndex = localRoom.indexOf('setSavedAnalysisId(saved.id)');
const catchIndex = localRoom.indexOf('}catch(e){', localRoom.indexOf('const runAutomaticLocalPipeline'));
assert.ok(cancelCatchIndex > catchIndex, 'Cancellation must be handled in the pipeline failure path.');
assert.ok(localRoom.includes('cancelLocalVideoAnalysis(current.id)'), 'Cancellation must persist a terminal cancelled state and clean private frame files.');
assert.ok(localRoom.includes('CANCEL & CLEAN'), 'The UI must expose an explicit cancel-and-clean action.');
assert.ok(saveCommitIndex > 0 && saveCommitIndex < catchIndex, 'A saved result may be exposed only after saveLocalAnalysis resolves; cancellation must exit through catch before this commit point.');
assert.ok(localRoom.includes("message==='ANALYSIS_CANCELLED_BY_USER'?'تم إلغاء التحليل وتنظيف إطاراته المؤقتة.'"), 'The cancellation state must be presented distinctly from successful completion.');
assert.ok(localRoom.includes("type PipelinePhase='idle'|'verifying'|'decoding'|'detecting'|'tracking'|'saving'"), 'Analysis progress must expose explicit pipeline phases.');
assert.ok(localRoom.includes("setPipelinePhase('saving')"), 'The UI must distinguish the final local save phase.');
assert.ok(localRoom.includes("pipelinePhase!=='saving'"), 'Cancellation must be disabled while a record is being committed.');
assert.ok(localRoom.includes('المرحلة 1/5') && localRoom.includes('المرحلة 5/5'), 'Users must see which analysis phase is running.');
assert.ok(localRoom.includes('التحقق من سلامته يظهر في المرحلة التالية'), 'Metadata presence must not be mislabeled as verified integrity.');


// Legacy case details may show metadata and historical results, but may not fetch media or start cloud AI.
for (const forbidden of ['functions.invoke', 'createSignedUrl', 'consent_to_google_gemini', 'grantConsentAndAnalyze', 'retryAnalysis']) {
  assert.ok(!caseDetails.includes(forbidden), `Case details must not contain ${forbidden}.`);
}
assert.ok(caseDetails.includes('LOCAL-ONLY PRIVACY LOCK'));
assert.ok(caseDetails.includes('Legacy remote-storage record'));

// The legacy Edge Function is a minimal fail-closed endpoint.
assert.ok(cloudFunction.includes('Deno.serve(async'));
assert.ok(cloudFunction.includes('LOCAL_ONLY_PRIVACY_LOCK'));
assert.ok(cloudFunction.includes('status: 410'));
for (const forbidden of ['generativelanguage.googleapis.com', 'createClient', 'storage.from', 'fetchGemini']) {
  assert.ok(!cloudFunction.includes(forbidden), `Disabled Edge Function must not contain ${forbidden}.`);
}

// Stop scheduled cloud workers and visibly fail any old queued work.
assert.ok(privacyMigration.includes('cron.unschedule'));
assert.ok(privacyMigration.includes("status = 'failed'"));
assert.ok(privacyMigration.includes('local_only_privacy_lock'));

// The report studio is local-only and renders saved generic observations, never remote referee verdicts.
assert.ok(report.includes('listLocalAnalyses'));
assert.ok(report.includes('sourceVideoSha256'));
assert.ok(report.includes('Frame observations'));
assert.ok(report.includes('REFEREE_MODEL_NOT_VALIDATED'));
assert.ok(report.includes('incidentReview'), 'Local reports must render the saved incident readiness snapshot.');
assert.ok(report.includes('NO AUTOMATED REFEREE VERDICT'), 'PDF reports must explicitly state that no automated referee verdict was issued.');
assert.ok(report.includes('localizeEvidenceRequirement') && report.includes('localizeReadinessReason'), 'PDF reports must explain missing evidence and readiness reasons.');
assert.ok(report.includes('لم يتم استنتاجها بأثر رجعي'), 'Legacy records without a saved readiness snapshot must not receive invented retrospective assessments.');
const analysisStore = fs.readFileSync('src/evidence/localAnalysisStore.ts', 'utf8');
const recordValidation = fs.readFileSync('src/evidence/analysisRecordValidation.mjs', 'utf8');
assert.ok(analysisStore.includes('incidentReview'), 'New local analysis records must persist incident readiness.');
assert.ok(analysisStore.includes("verdictPermitted: false") || analysisStore.includes("verdictPermitted:false"), 'Stored readiness must fail closed.');
assert.ok(recordValidation.includes('INVALID_STORED_INCIDENT_REVIEW'), 'Stored incident readiness must be structurally validated.');

assert.ok(!/(from\s+['"]@\/lib\/supabase|supabase\.(from|functions)|functions\.invoke)/i.test(report));
assert.ok(caseDetails.includes('geometry_integrity'));
assert.ok(truthRoom.includes('listLocalEvidence'));
assert.ok(truthRoom.includes('listLocalAnalyses'));
assert.ok(home.includes("listLocalEvidence") && home.includes("listLocalAnalyses"), 'Home dashboard must read actual local evidence and analysis counts.');
assert.ok(home.includes('LOCAL EVIDENCE') && home.includes('LOCAL ANALYSES'), 'Home dashboard must label on-device counts clearly.');
assert.ok(home.includes('loadLocalStats'), 'Home dashboard local metrics must refresh on focus and pull-to-refresh.');
assert.ok(!/(from\s+['"]@\/lib\/supabase|supabase\.(from|functions)|functions\.invoke)/i.test(truthRoom));

const tabs = fs.readFileSync('app/(tabs)/_layout.tsx', 'utf8');
assert.ok(tabs.includes("{ name: 'analysis'") || tabs.includes('name="analysis"'), 'Analysis tab must be registered in the tab route list.');

assert.ok(nativeVision.includes('AsyncFunction("decodeVideoFrames")'), 'Android must expose local MediaCodec frame decoding.');
assert.ok(nativeVision.includes('AsyncFunction("probeVideo")'), 'Android must expose a local video metadata probe before frame decoding.');
assert.ok(nativeVision.includes('UNSUPPORTED_VIDEO_URI'), 'Native video probing must reject non-local URI schemes.');
assert.ok(nativeVision.includes('METADATA_KEY_DURATION') && nativeVision.includes('METADATA_KEY_VIDEO_WIDTH') && nativeVision.includes('METADATA_KEY_VIDEO_HEIGHT'), 'Native probe must read duration and dimensions from Android media metadata.');
assert.ok(nativeVision.includes('METADATA_PREFLIGHT_ONLY'), 'Metadata probing must not be represented as incident analysis.');
assert.ok(localVisionApi.includes('export async function probeLocalVideo'), 'The app must expose a typed local video probe.');
assert.ok(localVisionApi.includes("uri.startsWith('file://')") && localVisionApi.includes("uri.startsWith('content://')"), 'The JS probe must accept only local file/content URIs.');
assert.ok(localVisionApi.includes('VIDEO_PROBE_RESULT_INVALID'), 'Untrusted native probe output must be validated.');
console.log('NOVA REF local-only analysis and privacy guardrails: PASS');


// Resumable local job state is durable, revision-checked, and bounded.
const localJobs = fs.readFileSync('src/evidence/localAnalysisJobStore.ts', 'utf8');
assert.ok(localJobs.includes("new Directory(Paths.document, ROOT_NAME)"), 'Analysis jobs must persist in the private app document directory.');
assert.ok(localJobs.includes('listRecoverableLocalAnalysisJobs'), 'Interrupted local jobs must be discoverable for recovery.');
assert.ok(localJobs.includes('LOCAL_JOB_REVISION_CONFLICT'), 'Concurrent or stale checkpoint writes must be rejected.');
assert.ok(localJobs.includes('MAX_CHECKPOINTS = 500'), 'Checkpoint storage must have an explicit bounded limit.');
assert.ok(localJobs.includes('LOCAL_JOB_CHECKPOINT_OUT_OF_ORDER'), 'Out-of-order or out-of-range checkpoints must be rejected.');
assert.ok(!/(fetch\(|\.upload\(|supabase|gemini)/i.test(localJobs), 'Local job persistence must not use network or remote AI.');
assert.ok(evidenceStore.includes('export async function getLocalEvidenceSource'), 'Analysis jobs must resolve the verified private source video.');
assert.ok(evidenceStore.includes('LOCAL_EVIDENCE_SOURCE_INTEGRITY_FAILED'), 'Source resolution must re-check the video SHA-256 before processing.');
console.log('NOVA REF resumable local job and private source guards: PASS');


// MediaCodec frame decoding must be local, PTS-based, bounded, and integrity-addressable.
const frameDecoder = fs.readFileSync('modules/nova-ref-vision/android/src/main/java/com/novaref/vision/LocalVideoFrameDecoder.kt', 'utf8');
assert.ok(frameDecoder.includes('MediaExtractor()') && frameDecoder.includes('MediaCodec.createDecoderByType'), 'Video frames must be decoded by Android media codecs.'); 
assert.ok(frameDecoder.includes('MediaCodec.BufferInfo()') && frameDecoder.includes('presentationTimeUs'), 'Frame timestamps must come from decoder presentation timestamps.'); 
assert.ok(frameDecoder.includes('ImageReader.newInstance') && frameDecoder.includes('YUV_420_888'), 'Decoded frames must use a bounded native image surface.'); 
assert.ok(frameDecoder.includes('MAX_FRAME_BYTES') && frameDecoder.includes('MAX_FRAME_PIXELS'), 'Decoded frames must have explicit memory and size limits.'); 
assert.ok(frameDecoder.includes('nova-ref-decoded-frames') && frameDecoder.includes('context.filesDir'), 'Decoded frames must remain in app-private storage.'); 
assert.ok(frameDecoder.includes('sha256(jpeg)'), 'Every extracted frame must receive a SHA-256 integrity hash.');
assert.ok(frameDecoder.includes('val shouldCapture = !isEos && ptsUs >= nextTargetUs'), 'Surface-output decoding must not rely on BufferInfo.size, which can be zero for rendered frames.'); 
assert.ok(frameDecoder.includes('endOfStream') && frameDecoder.includes('startSequence'), 'Frame decoding must expose completion and resumable sequence metadata.'); 
assert.ok(!/(fetch\(|\.upload\(|supabase|gemini)/i.test(frameDecoder), 'Native frame decoding must not access network or remote AI.'); 
assert.ok(localVisionApi.includes('export async function decodeLocalVideoFrames'), 'The app must expose a validated PTS frame decoding API.'); 

const decodePipeline = fs.readFileSync('src/evidence/localVideoDecodePipeline.ts', 'utf8');
assert.ok(decodePipeline.includes('getLocalEvidenceSource') && decodePipeline.includes('source.sha256'), 'The decode pipeline must resolve and verify the local source video first.');
assert.ok(decodePipeline.includes('updateLocalAnalysisJob') && decodePipeline.includes('frameSha256: frame.sha256'), 'Every decoded frame must be committed to a resumable integrity checkpoint.');
assert.ok(decodePipeline.includes('decodeLocalVideoFrames'), 'The local analysis job must invoke the native PTS decoder.');
assert.ok(decodePipeline.includes('resolveLocalDecodedFrames') && decodePipeline.includes('job.checkpoints.map((checkpoint) => checkpoint.frameSha256)'), 'Completed jobs must restore and hash-verify persisted frames for safe analysis retry.');
assert.ok(decodePipeline.includes('if (batch.endOfStream)') && decodePipeline.includes("? 'COMPLETED' : 'INSUFFICIENT_EVIDENCE'"), 'The job must complete only after end-of-stream and must abstain when no frames decode.');
assert.ok(!/(fetch\(|\.upload\(|supabase|gemini)/i.test(decodePipeline), 'The decode pipeline must not send evidence to a remote service.');

const decodedPipelineUi = fs.readFileSync('app/(tabs)/analysis.tsx', 'utf8');
const resolvedFramesApi = fs.readFileSync('src/vision/localObjectDetection.ts', 'utf8');
const persistedFrameResolver = fs.readFileSync('modules/nova-ref-vision/android/src/main/java/com/novaref/vision/LocalVideoFrameDecoder.kt', 'utf8');
assert.ok(decodedPipelineUi.includes('decodeNextLocalEvidenceBatch'), 'Analysis Room must decode the original local video before frame inference.');
assert.ok(decodedPipelineUi.includes("pipelinePhase==='decoding'"), 'Analysis Room must show a dedicated local video decoding phase.');
assert.ok(decodedPipelineUi.includes('LOCAL_VIDEO_DECODE_INCOMPLETE'), 'Partial decode batches must not be accepted as a complete scan.');
assert.ok(resolvedFramesApi.includes('resolveLocalDecodedFrames'), 'Previously decoded frames must be resolved through a verified local API.');
assert.ok(persistedFrameResolver.includes('fun resolve(') && persistedFrameResolver.includes('sha256(bytes)'), 'Persisted decoded frames must be re-read and hash-verified before reuse.');

assert.ok(nativeVision.includes('rotationDegrees: Int') && nativeVision.includes('Matrix().apply'), 'Frame inference must honor video display rotation.');
