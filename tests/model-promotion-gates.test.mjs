import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const manifest = JSON.parse(
  readFileSync(new URL("../assets/models/football-vision-candidate.json", import.meta.url), "utf8")
);

test("production model registry is fail-closed and local-only", () => {
  assert.equal(manifest.productionApproval, "NOT_APPROVED");
  assert.equal(manifest.privacy.mediaProcessing, "ON_DEVICE_ONLY");
  assert.equal(manifest.privacy.runtimeDownloads, false);
  assert.equal(manifest.privacy.remoteInference, false);
  assert.equal(manifest.privacy.remoteTelemetry, false);
  assert.equal(manifest.currentProductionModel.refereeDecisionModel, false);
  assert.equal(manifest.currentProductionModel.scope, "GENERIC_COCO_OBJECT_DETECTION_ONLY");
});

test("every research candidate is explicitly blocked from production promotion", () => {
  assert.ok(Array.isArray(manifest.additionalCandidates));
  assert.ok(manifest.additionalCandidates.length > 0);

  for (const candidate of manifest.additionalCandidates) {
    assert.ok(candidate.id, "each candidate must have a stable identifier");
    assert.ok(candidate.source, `${candidate.id}: source provenance is required`);
    assert.equal(candidate.approval, "NOT_APPROVED", `${candidate.id}: approval must remain closed`);
    assert.equal(candidate.status, "RESEARCH_CANDIDATE_ONLY", `${candidate.id}: research status must be explicit`);
    assert.ok(Array.isArray(candidate.blockers) && candidate.blockers.length > 0,
      `${candidate.id}: unresolved blockers must be recorded`);
    assert.ok(candidate.androidRuntime === null || typeof candidate.androidRuntime === "string");
    assert.ok(candidate.conversionStatus, `${candidate.id}: conversion status must be explicit`);
    const heldOutStatus = candidate.heldOutBenchmark ??
      candidate.heldOutBroadcastBenchmark ??
      candidate.phoneVideoDomainBenchmark;
    assert.ok(heldOutStatus, `${candidate.id}: a held-out benchmark status must be explicit`);
    assert.ok(candidate.physicalDeviceBenchmark,
      `${candidate.id}: physical-device benchmark status must be explicit`);
  }
});

test("promotion requirements include legal, parity, offline, and independent validation gates", () => {
  const requirements = manifest.requiredBeforeApproval.join("\n").toLowerCase();
  for (const phrase of [
    "license",
    "sha-256",
    "android",
    "offline",
    "independent",
    "precision",
    "recall",
    "uncertainty",
    "provenance"
  ]) {
    assert.ok(requirements.includes(phrase), `promotion gate is missing required evidence: ${phrase}`);
  }

  for (const candidate of manifest.additionalCandidates) {
    assert.ok(candidate.physicalDeviceBenchmark,
      `${candidate.id}: physical-device validation must be recorded`);
  }
});

test("no candidate registry entry can silently enable referee decisions", () => {
  const serialized = JSON.stringify(manifest);
  assert.equal(manifest.currentProductionModel.refereeDecisionModel, false);
  assert.equal(manifest.productionApproval, "NOT_APPROVED");
  assert.ok(!serialized.includes('"refereeDecisionModel":true'));
});
