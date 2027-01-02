import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const moduleConfig = JSON.parse(readFileSync(new URL("../modules/nova-ref-vision/expo-module.config.json", import.meta.url), "utf8"));
const native = readFileSync(new URL("../modules/nova-ref-vision/android/src/main/java/com/novaref/vision/NovaRefVisionModule.kt", import.meta.url), "utf8");
const bridge = readFileSync(new URL("../src/vision/localObjectDetection.ts", import.meta.url), "utf8");
const screen = readFileSync(new URL("../app/(tabs)/analysis.tsx", import.meta.url), "utf8");
const localStore = readFileSync(new URL("../src/evidence/localAnalysisStore.ts", import.meta.url), "utf8");
const temporalTracker = readFileSync(new URL("../src/vision/temporalDetectionTracker.mjs", import.meta.url), "utf8");
const reportScreen = readFileSync(new URL("../app/(tabs)/report.tsx", import.meta.url), "utf8");
const truthRoom = readFileSync(new URL("../app/(tabs)/truth-room.tsx", import.meta.url), "utf8");
const androidBuild = readFileSync(new URL("../modules/nova-ref-vision/android/build.gradle", import.meta.url), "utf8");
const production = readFileSync(new URL("../.github/workflows/android-production-aab.yml", import.meta.url), "utf8");
const development = readFileSync(new URL("../.github/workflows/android-development-build.yml", import.meta.url), "utf8");

test("the Android local module is registered through Expo autolinking", () => {
  assert.deepEqual(moduleConfig.platforms, ["android"]);
  assert.deepEqual(moduleConfig.android.modules, ["com.novaref.vision.NovaRefVisionModule"]);
  assert.ok(androidBuild.includes("tasks-vision:0.10.29"));
});

test("native inference loads the pinned offline model and runs MediaPipe ObjectDetector", () => {
  assert.match(native, /efficientdet_lite0_int8\.tflite/);
  assert.match(native, /ObjectDetector\.createFromOptions/);
  assert.match(native, /activeDetector\.detect\(mpImage\)/);
  assert.match(native, /MODEL_NOT_INSTALLED/);
  assert.match(native, /MAX_FRAME_BYTES/);
  assert.match(native, /FRAME_DIMENSIONS_UNSUPPORTED/);
  assert.match(native, /detector\?\.close\(\)/);
});

test("model preflight passes only after the native on-device detector initializes successfully", () => {
  assert.match(native, /getOrCreateDetector\(context\)/);
  assert.match(native, /"status" to "MODEL_READY"/);
  assert.match(screen, /state=\{modelStatus\?\.modelAvailable\?'passed':'blocked'\}/);
  assert.match(screen, /تم تحميل ملف النموذج وتهيئة محرك MediaPipe فعليًا على الجهاز/);
});

test("stage 04 restores only a complete, provenance-checked persisted inference record", () => {
  assert.match(screen, /persistedInferenceComplete=savedAnalysis\?\.status==='OBJECT_DETECTION_COMPLETED'/);
  assert.match(screen, /savedAnalysis\.frames\.length===savedAnalysis\.frameCount/);
  assert.match(screen, /frame\.timestampBasis==='actual'/);
  assert.match(screen, /liveInferenceComplete\|\|persistedInferenceComplete\?'passed'/);
  assert.match(screen, /استعادة سجل استدلال محلي مكتمل/);
});

test("native results are generic person/ball observations with frame provenance", () => {
  assert.match(native, /categoryName\(\) == "person"/);
  assert.match(native, /categoryName\(\) == "sports ball"/);
  assert.match(native, /sourceFrameSha256/);
  assert.match(native, /timestampBasis/);
  assert.match(native, /inferenceMs/);
  assert.match(native, /refereeDecisionModel" to false/);
});

test("frame inference accepts local URIs only and verifies the saved SHA-256", () => {
  assert.match(bridge, /file:\/\//);
  assert.match(bridge, /content:\/\//);
  assert.match(bridge, /FRAME_HASH_MISMATCH/);
  assert.match(bridge, /sourceFrameSha256/);
  assert.match(bridge, /UNSUPPORTED_PLATFORM/);
});

test("video and image evidence never enter a network inference path", () => {
  assert.doesNotMatch(native, /https?:\/\//);
  assert.doesNotMatch(native, /fetch\s*\(|OkHttp|Retrofit|Supabase|Gemini/i);
  assert.doesNotMatch(bridge, /fetch\s*\(|supabase|gemini/i);
});

test("Analysis Room invokes the real bridge and labels generic detection separately from referee decisions", () => {
  assert.match(screen, /detectLocalFrame\(/);
  assert.match(screen, /runAutomaticLocalPipeline/);
  assert.match(screen, /REFEREE_MODEL_NOT_VALIDATED/);
  assert.match(screen, /sports ball/);
  assert.match(screen, /INSUFFICIENT_EVIDENCE/);
  assert.match(screen, /sourceFrameSha256/);
  assert.match(screen, /buildTemporalTracklets\(completed\.map/);
  assert.match(screen, /summarizeFramePerformance/);
  assert.match(screen, /performanceSummary\.p95InferenceMs/);
});

test("Android builds download and verify the exact model before packaging", () => {
  for (const workflow of [production, development]) {
    assert.match(workflow, /efficientdet_lite0_int8\.tflite/);
    assert.match(workflow, /0720bf247bd76e6594ea28fa9c6f7c5242be774818997dbbeffc4da460c723bb/);
    assert.match(workflow, /sha256sum --check/);
  }
});

test("the model asset is not committed as an unverified or mutable binary", () => {
  assert.equal(existsSync(new URL("../modules/nova-ref-vision/android/src/main/assets/efficientdet_lite0_int8.tflite", import.meta.url)), false);
});

test("one-tap local pipeline verifies evidence before running any on-device inference", () => {
  const verifyIndex = screen.indexOf("const valid=await verifyLocalEvidence(current.id)");
  const inferenceIndex = screen.indexOf("await detectLocalFrame(frame.uri");
  assert.ok(verifyIndex >= 0, "integrity verification must be part of the automatic pipeline");
  assert.ok(inferenceIndex > verifyIndex, "inference must happen only after integrity verification");
  assert.match(screen, /runAutomaticLocalPipeline/);
  assert.match(screen, /RUN LOCAL ANALYSIS/);
  assert.match(screen, /decodeNextLocalEvidenceBatch/);
  assert.match(screen, /maxFrames:100/);
  assert.match(screen, /decodeBatchCount<5/);
  assert.match(screen, /mergeDecodedFrameCheckpoints\(decodedCheckpointMap,batch\.frames\)/);
  assert.match(screen, /decodedCheckpointMap\.size<500/);
  assert.match(screen, /getOrderedDecodedFrameCheckpoints\(decodedCheckpointMap\)/);
  const checkpointMerge = readFileSync(new URL("../src/evidence/decodedFrameCheckpointMerge.mjs", import.meta.url), "utf8");
  assert.match(checkpointMerge, /LOCAL_DECODE_CHECKPOINT_CONFLICT/);
  assert.ok(screen.includes("(index+1)%5===0"), "UI updates must be throttled every five frames");
  assert.ok(screen.includes("index===analysisFrames.length-1"), "the final frame must always flush progress");
  assert.ok(screen.includes("visionResults.filter(({frame})=>frame.imageFileName===activeTimelineFrame)"), "only the selected evidence frame should render");
  assert.doesNotMatch(screen, /decodedFrames\.splice\(0,decodedFrames\.length,\.\.\.batch\.frames\)/);
  assert.match(screen, /decodedCheckpointMap\.size<500/);
  assert.match(screen, /LOCAL_VIDEO_DECODE_INCOMPLETE/);
  const chunkedRunnerIndex = screen.indexOf('const summary=await runChunkedLocalVideoAnalysis(current.id');
  assert.ok(chunkedRunnerIndex > verifyIndex, 'chunked inference must begin only after local evidence verification');
  assert.match(screen, /runPipelineRef\.current=runBoundedChunkedPipeline/);
  assert.match(screen, /onPress=\{\(\)=>void runBoundedChunkedPipeline\(\)\}/);
  const chunkedRunner = readFileSync(new URL('../src/evidence/localChunkedAnalysisRunner.ts', import.meta.url), 'utf8');
  assert.match(chunkedRunner, /maxFrames:\s*32/);
  assert.match(chunkedRunner, /batch\.inferredFrames > 32 \|\| batch\.results\.length > 32/);
  assert.doesNotMatch(screen, /عينة زمنية متباعدة بحد أقصى 500 إطار/);
  const decodePipeline = readFileSync(new URL("../src/evidence/localVideoDecodePipeline.ts", import.meta.url), "utf8");
  const decoderBridge = readFileSync(new URL("../src/vision/localObjectDetection.ts", import.meta.url), "utf8");
  const nativeDecoder = readFileSync(new URL("../modules/nova-ref-vision/android/src/main/java/com/novaref/vision/LocalVideoFrameDecoder.kt", import.meta.url), "utf8");
  assert.match(decodePipeline, /decodeLocalVideoFrames/);
  assert.match(decodePipeline, /resolveLocalDecodedFrames/);
  assert.match(decodePipeline, /INSUFFICIENT_EVIDENCE/);
  assert.match(decodePipeline, /batch\.frames\.length === 0 && !batch\.endOfStream/);
  assert.match(decodePipeline, /LOCAL_VIDEO_DECODE_NO_PROGRESS/);
  assert.match(decodePipeline, /failureCode: 'LOCAL_VIDEO_DECODE_NO_PROGRESS'/);
  assert.match(decoderBridge, /decodeLocalVideoFrames/);
  assert.match(decoderBridge, /resolveLocalDecodedFrames/);
  assert.match(nativeDecoder, /MediaExtractor/);
  assert.match(nativeDecoder, /MediaCodec/);
  assert.match(nativeDecoder, /presentationTimeUs/);
  assert.match(nativeDecoder, /private const val MAX_FRAMES = 500/);
  assert.match(nativeDecoder, /maxFrames in 1\.\.MAX_FRAMES/);
  assert.match(nativeDecoder, /SHA-256|sha256/i);
  assert.match(screen, /REFEREE_MODEL_NOT_VALIDATED/);
});


test("completed local detections are persisted with source and frame provenance", () => {
  assert.match(screen, /saveLocalAnalysis\(/);
  assert.match(localStore, /sourceVideoSha256/);
  assert.match(localStore, /sourceFrameSha256|sha256/);
  assert.match(localStore, /timestampBasis/);
  assert.match(localStore, /inferenceMs/);
  assert.match(localStore, /performance\?:/);
  assert.match(temporalTracker, /SAMPLED_LOCAL_ANDROID_INFERENCE_ONLY/);
  assert.match(localStore, /REFEREE_MODEL_NOT_VALIDATED/);
  assert.match(localStore, /refereeDecisionIssued: false/);
});

test("analysis history and PDF reports remain local-only and do not query Supabase", () => {
  assert.match(reportScreen, /listLocalAnalyses/);
  assert.match(reportScreen, /deleteLocalAnalysis/);
  assert.match(reportScreen, /printToFileAsync/);
  assert.doesNotMatch(reportScreen, /from ['"]@\/lib\/supabase|supabase\.(from|functions)|functions\.invoke|createSignedUrl|fetch\s*\(/i);
  assert.doesNotMatch(localStore, /https?:\/\/|fetch\s*\(|supabase|gemini/i);
});


test("Truth Room reads only the local evidence and analysis archives", () => {
  assert.match(truthRoom, /listLocalEvidence/);
  assert.match(truthRoom, /listLocalAnalyses/);
  assert.doesNotMatch(truthRoom, /from ['"]@\/lib\/supabase|supabase\.(from|functions)|functions\.invoke|fetch\s*\(/i);
});


test("Android decoder instrumentation covers local MP4, MOV, WebM, bounded resume, PTS and frame hashes", () => {
  const decoderTest = readFileSync(new URL("./android/LocalVideoDecoderInstrumentedTest.kt", import.meta.url), "utf8");
  const prepare = readFileSync(new URL("../.github/scripts/prepare-android-vision-instrumented-test.sh", import.meta.url), "utf8");
  const workflow = readFileSync(new URL("../.github/workflows/android-local-decoder-tests.yml", import.meta.url), "utf8");
  for (const fixture of ["decoder-fixture.mp4", "decoder-fixture.mov", "decoder-fixture.webm"]) {
    assert.ok(decoderTest.includes(fixture), `instrumentation test must cover ${fixture}`);
    assert.ok(workflow.includes(fixture), `workflow must generate ${fixture}`);
  }
  assert.match(decoderTest, /LocalVideoFrameDecoder\.decode/);
  assert.match(decoderTest, /endOfStream/);
  assert.match(decoderTest, /timestampUs/);
  assert.match(decoderTest, /sha256/);
  assert.match(decoderTest, /Frame sequence must be contiguous across resume/);
  assert.match(workflow, /connectedDebugAndroidTest/);
  assert.match(workflow, /android-emulator-runner/);
  assert.match(prepare, /LocalVideoDecoderInstrumentedTest\.kt/);
});


test("decoder regression coverage includes 90/180/270 rotation, long-video PSS and scoped cleanup", () => {
  const decoderTest = readFileSync(new URL("./android/LocalVideoDecoderInstrumentedTest.kt", import.meta.url), "utf8");
  const decoder = readFileSync(new URL("../modules/nova-ref-vision/android/src/main/java/com/novaref/vision/LocalVideoFrameDecoder.kt", import.meta.url), "utf8");
  const workflow = readFileSync(new URL("../.github/workflows/android-local-decoder-tests.yml", import.meta.url), "utf8");
  for (const rotation of [90, 180, 270]) {
    assert.ok(decoderTest.includes("decoder-fixture-rot" + rotation + ".mp4"));
    assert.ok(workflow.includes("decoder-fixture-rot${rotation}.mp4"));
  }
  assert.match(decoderTest, /boundsMemoryDuringLongVideoBatchDecoding/);
  assert.match(decoderTest, /NOVA_REF_MEMORY/);
  assert.ok(workflow.includes("decoder-fixture-long.mp4"));
  assert.match(decoderTest, /deletesOnlyTheCancelledJobsPrivateFrameDirectory/);
  assert.match(decoderTest, /removesPartialOutputDirectoryAfterDecodeFailure/);
  assert.match(decoder, /fun deleteJob/);
});


test("local analysis can reconstruct persisted frame checkpoints after app process restart", () => {
  const pipeline = readFileSync(new URL("../src/evidence/localVideoDecodePipeline.ts", import.meta.url), "utf8");
  const jobs = readFileSync(new URL("../src/evidence/localAnalysisJobStore.ts", import.meta.url), "utf8");
  const screen = readFileSync(new URL("../app/(tabs)/analysis.tsx", import.meta.url), "utf8");
  assert.match(jobs, /export async function listRecoverableLocalAnalysisJobs/);
  assert.match(jobs, /new Directory\(Paths\.document, ROOT_NAME\)/);
  assert.match(pipeline, /Return the complete verified checkpoint set/);
  assert.match(pipeline, /job\.checkpoints\.map/);
  assert.match(pipeline, /resolveLocalDecodedFrames/);
  assert.match(screen, /mergeDecodedFrameCheckpoints\(decodedCheckpointMap,batch\.frames\)/);
  assert.match(screen, /decodedCheckpointMap\.size<500/);
  assert.match(screen, /getOrderedDecodedFrameCheckpoints\(decodedCheckpointMap\)/);
  const checkpointMerge = readFileSync(new URL("../src/evidence/decodedFrameCheckpointMerge.mjs", import.meta.url), "utf8");
  assert.match(checkpointMerge, /LOCAL_DECODE_CHECKPOINT_CONFLICT/);
});

test("cancelling a local analysis marks its job terminal and deletes only its private frames", () => {
  const pipeline = readFileSync(new URL("../src/evidence/localVideoDecodePipeline.ts", import.meta.url), "utf8");
  const bridge = readFileSync(new URL("../src/vision/localObjectDetection.ts", import.meta.url), "utf8");
  const native = readFileSync(new URL("../modules/nova-ref-vision/android/src/main/java/com/novaref/vision/NovaRefVisionModule.kt", import.meta.url), "utf8");
  const screen = readFileSync(new URL("../app/(tabs)/analysis.tsx", import.meta.url), "utf8");
  assert.match(pipeline, /export async function cancelLocalVideoAnalysis/);
  assert.match(pipeline, /state: 'CANCELLED'/);
  assert.match(pipeline, /deleteLocalDecodedFrames/);
  assert.match(bridge, /deleteDecodedFrameJob\(jobId: string\)/);
  assert.match(native, /AsyncFunction\("deleteDecodedFrameJob"\)/);
  assert.match(screen, /await cancelLocalVideoAnalysis\(current\.id\)/);
});


test("pause preserves resumable checkpoints while cancel removes temporary decoded frames", () => {
  const pipeline = readFileSync(new URL("../src/evidence/localVideoDecodePipeline.ts", import.meta.url), "utf8");
  const screen = readFileSync(new URL("../app/(tabs)/analysis.tsx", import.meta.url), "utf8");
  assert.match(pipeline, /export async function pauseLocalVideoAnalysis/);
  assert.match(pipeline, /state: 'PAUSED'/);
  assert.match(screen, /ANALYSIS_PAUSED_BY_USER/);
  assert.match(screen, /pauseLocalVideoAnalysis\(current\.id\)/);
  assert.match(screen, /PAUSE & RESUME/);
  assert.match(screen, /CANCEL & CLEAN/);
});


test("Android decoder workflow compiles and runs decoder tests with an x86_64 MediaPipe JNI runtime", () => {
  const prepare = readFileSync(new URL("../.github/scripts/prepare-android-vision-instrumented-test.sh", import.meta.url), "utf8");
  const workflow = readFileSync(new URL("../.github/workflows/android-local-decoder-tests.yml", import.meta.url), "utf8");
  const moduleGradle = readFileSync(new URL("../modules/nova-ref-vision/android/build.gradle", import.meta.url), "utf8");
  assert.match(prepare, /DECODER_TEST_SOURCE="tests\/android\/LocalVideoDecoderInstrumentedTest\.kt"/);
  assert.match(prepare, /cp "\$DECODER_TEST_SOURCE" "\$DECODER_TEST_DEST"/);
  assert.match(prepare, /test -s "\$DECODER_TEST_DEST"/);
  assert.ok(moduleGradle.includes("tasks-vision:0.10.29"));
  assert.match(workflow, /lib\/x86_64\/libmediapipe_tasks_vision_jni\.so/);
  assert.match(workflow, /jni\/x86_64\/libmediapipe_tasks_vision_jni\.so/);
  assert.match(workflow, /assembleDebugAndroidTest/);
});


test("cancel after decoder completion transitions the job before deleting its frames", () => {
  const jobs = readFileSync(new URL("../src/evidence/localAnalysisJobStore.ts", import.meta.url), "utf8");
  const pipeline = readFileSync(new URL("../src/evidence/localVideoDecodePipeline.ts", import.meta.url), "utf8");
  assert.match(jobs, /COMPLETED:\s*\['CANCELLED'\]/);
  assert.match(jobs, /current\.state === 'COMPLETED' && update\.state === 'CANCELLED'/);
  assert.match(pipeline, /if \(job && !\['INSUFFICIENT_EVIDENCE', 'FAILED', 'CANCELLED'\]\.includes\(job\.state\)\)/);
});

 
test("production in-place upgrade gate runs only the in-memory MediaPipe smoke test", () => {
  const upgrade = readFileSync(new URL("../.github/scripts/test-android-in-place-upgrade.sh", import.meta.url), "utf8");
  assert.match(upgrade, /LocalVisionRuntimeSmokeTest/);
  assert.match(upgrade, /android\.testInstrumentationRunnerArguments\.class/);
  assert.doesNotMatch(upgrade, /connectedDebugAndroidTest[^\n]*LocalVideoDecoderInstrumentedTest/);
  assert.match(upgrade, /Decoder regression tests require synthetic video fixtures/);
});
