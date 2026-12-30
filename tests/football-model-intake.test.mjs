import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const manifest = JSON.parse(readFileSync(new URL("../assets/models/football-vision-candidate.json", import.meta.url), "utf8"));
const nativeModule = readFileSync(new URL("../modules/nova-ref-vision/android/src/main/java/com/novaref/vision/NovaRefVisionModule.kt", import.meta.url), "utf8");

test("football model candidate stays blocked until deployment evidence is complete", () => {
  assert.equal(manifest.productionApproval, "NOT_APPROVED");
  assert.equal(manifest.candidate.status, "BLOCKED_LICENSE_AND_ANDROID_VALIDATION");
  assert.equal(manifest.candidate.sourceRevision, "101de28");
  assert.equal(manifest.candidate.artifactSha256, "05ee5d6c1ed37d92b0425a4d98cbb656bd71869860615590dbfaae913d75087f");
  assert.equal(manifest.candidate.artifactBytes, 53140901);
  assert.equal(manifest.candidate.dependencyLicenseAudit, "CONFLICT_UNRESOLVED");
  assert.equal(manifest.candidate.redistributionRights, "NOT_VERIFIED");
  assert.equal(manifest.candidate.androidRuntime, null);
  assert.equal(manifest.candidate.heldOutBenchmark, "NOT_RUN");
  assert.ok(manifest.candidate.blockers.length >= 6);
});

test("candidate intake does not silently replace the current generic detector", () => {
  assert.equal(manifest.currentProductionModel.refereeDecisionModel, false);
  assert.match(nativeModule, /mediapipe-efficientdet-lite0-int8-coco-v1/);
  assert.match(nativeModule, /GENERIC_COCO_OBJECT_DETECTION_ONLY/);
  assert.match(nativeModule, /refereeDecisionModel" to false/);
});

test("candidate intake preserves local-only media policy and forbids runtime downloads", () => {
  assert.equal(manifest.privacy.mediaProcessing, "ON_DEVICE_ONLY");
  assert.equal(manifest.privacy.runtimeDownloads, false);
  assert.equal(manifest.privacy.remoteInference, false);
  assert.equal(manifest.privacy.remoteTelemetry, false);
});

test("candidate cannot be promoted while license conflict or security review is unresolved", () => {
  assert.ok(manifest.candidate.blockers.some((item) => item.includes("Apache-2.0") && item.includes("AGPL-3.0")));
  assert.ok(manifest.requiredBeforeApproval.some((item) => item.includes("no-secrets isolated environment")));
  assert.equal(manifest.productionApproval, "NOT_APPROVED");
});

test("MIT FootAndBall candidate is research-only until weights and Android gates are cleared", () => {
  const candidate = manifest.additionalCandidates.find((item) => item.id === "jac99-footandball-2020");
  assert.ok(candidate, "FootAndBall candidate must be tracked");
  assert.equal(candidate.declaredCodeLicense, "MIT");
  assert.equal(candidate.weightsBytes, 825503);
  assert.equal(candidate.weightsSha256, null);
  assert.deepEqual(candidate.declaredClasses, ["Ball", "Player"]);
  assert.equal(candidate.trainingDataRights, "NOT_VERIFIED");
  assert.equal(candidate.androidRuntime, "ONNX_RUNTIME_ANDROID_POC_ONLY");
  assert.equal(candidate.approval, "NOT_APPROVED");
  assert.equal(candidate.status, "RESEARCH_CANDIDATE_ONLY");
  assert.ok(candidate.blockers.some((item) => item.includes("checkpoint")));
  assert.ok(candidate.blockers.some((item) => item.includes("referees")));
});

test("FootAndBall Android POC contract is pinned and remains explicitly unconverted", () => {
  const candidate = manifest.additionalCandidates.find((item) => item.id === "jac99-footandball-2020");
  const poc = readFileSync(new URL("../docs/NOVA_REF_FOOTANDBALL_ANDROID_CONVERSION_POC.md", import.meta.url), "utf8");
  assert.equal(candidate.sourceRevision, "01261092a93de55026745e532a2e12188ad86801");
  assert.equal(candidate.androidRuntime, "ONNX_RUNTIME_ANDROID_POC_ONLY");
  assert.equal(candidate.conversionStatus, "NOT_RUN_NO_CHECKPOINT_HASH");
  assert.equal(candidate.weightsSha256, null);
  assert.deepEqual(candidate.inputContract.shape, [1, 3, 368, 640]);
  assert.deepEqual(candidate.outputContract.map((output) => output.shape), ["[1,23,40,4]", "[1,23,40,2]", "[1,92,160,2]"]);
  assert.match(poc, /torch\.load\(\.\.\., weights_only=True\)/);
  assert.match(poc, /Do NOT export the `detect` branch/);
  assert.match(poc, /airplane-mode operation/);
  assert.match(poc, /POC_DESIGN_COMPLETE_CONVERSION_NOT_RUN/);
  assert.equal(candidate.approval, "NOT_APPROVED");
});

test("PnLCalib is registered only as a large research-only camera-calibration candidate", () => {
  const candidate = manifest.additionalCandidates.find((item) => item.id === "mguti97-pnlcalib-single-view-field-calibration");
  assert.ok(candidate, "PnLCalib candidate must be tracked");
  assert.equal(candidate.codeLicense, "GPL-2.0-or-later");
  assert.equal(candidate.modelWeightsLicense, "CC-BY-4.0");
  assert.equal(candidate.combinedArtifactBytes, 529804108);
  assert.equal(candidate.androidRuntime, null);
  assert.equal(candidate.conversionStatus, "NOT_RUN");
  assert.equal(candidate.approval, "NOT_APPROVED");
  assert.equal(candidate.status, "RESEARCH_CANDIDATE_ONLY");
  assert.equal(candidate.selectedArtifacts.length, 2);
  assert.ok(candidate.blockers.some((item) => item.includes("529,804,108")));
  assert.ok(candidate.blockers.some((item) => item.includes("phone recordings")));
  assert.ok(candidate.blockers.some((item) => item.includes("does not establish")));
});


test("box2boxcam ball-only model remains research-only with limited publisher metrics", () => {
  const candidate = manifest.additionalCandidates.find((item) => item.id === "totorotibo84-box2boxcam-yolo26s-football-ball-detection");
  assert.ok(candidate, "box2boxcam candidate must be tracked");
  assert.deepEqual(candidate.declaredClasses, ["Ball"]);
  assert.equal(candidate.approval, "NOT_APPROVED");
  assert.equal(candidate.status, "RESEARCH_CANDIDATE_ONLY");
  assert.equal(candidate.androidRuntime, null);
  assert.equal(candidate.conversionStatus, "NOT_RUN");
  assert.equal(candidate.publishedEvaluation.truePositives, 100);
  assert.equal(candidate.publishedEvaluation.falsePositives, 103);
  assert.equal(candidate.publishedEvaluation.recall, 0.457);
  assert.equal(candidate.publishedEvaluation.precision, 0.493);
  assert.equal(candidate.publishedEvaluation.smallBallDetected, 57);
  assert.match(candidate.separateBlurredSplitReported.note, /not directly comparable/);
  assert.ok(candidate.blockers.some((item) => item.includes("AGPL-3.0")));
  assert.ok(candidate.blockers.some((item) => item.includes("third-party source videos")));
});
