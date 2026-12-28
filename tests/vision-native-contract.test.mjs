import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const nativeModule = readFileSync(
  new URL("../modules/nova-ref-vision/android/src/main/java/com/novaref/vision/NovaRefVisionModule.kt", import.meta.url),
  "utf8"
);
const gradle = readFileSync(
  new URL("../modules/nova-ref-vision/android/build.gradle", import.meta.url),
  "utf8"
);

test("Android vision inference loads only the pinned packaged model asset", () => {
  assert.match(nativeModule, /private const val MODEL_ASSET = "efficientdet_lite0_int8\.tflite"/);
  assert.match(nativeModule, /\.setModelAssetPath\(MODEL_ASSET\)/);
  assert.match(nativeModule, /mediapipe-efficientdet-lite0-int8-coco-v1/);
  assert.doesNotMatch(nativeModule, /https?:\/\//i);
  assert.doesNotMatch(nativeModule, /\b(okhttp|retrofit|ktor-client)\b/i);
});

test("native frame intake accepts only local file and content URIs with bounded bytes", () => {
  assert.match(nativeModule, /"content"\s*->\s*context\.contentResolver\.openInputStream/);
  assert.match(nativeModule, /"file"\s*->\s*context\.contentResolver\.openInputStream/);
  assert.match(nativeModule, /else\s*->\s*throw IllegalArgumentException\("UNSUPPORTED_FRAME_URI"\)/);
  assert.match(nativeModule, /MAX_FRAME_BYTES\s*=\s*16\s*\*\s*1024\s*\*\s*1024/);
  assert.match(nativeModule, /total\s*>\s*MAX_FRAME_BYTES/);
  assert.match(nativeModule, /FRAME_TOO_LARGE/);
});

test("native image decoding rejects invalid and excessive frame dimensions", () => {
  assert.match(nativeModule, /bounds\.outWidth\s*<=\s*0/);
  assert.match(nativeModule, /bounds\.outHeight\s*<=\s*0/);
  assert.match(nativeModule, /bounds\.outWidth\s*>\s*4096/);
  assert.match(nativeModule, /bounds\.outHeight\s*>\s*4096/);
  assert.match(nativeModule, /16_000_000L/);
  assert.match(nativeModule, /FRAME_DIMENSIONS_UNSUPPORTED/);
});

test("native detector exposes generic person and sports-ball detections, never referee verdicts", () => {
  assert.match(nativeModule, /categoryName\(\)\s*==\s*"person"/);
  assert.match(nativeModule, /categoryName\(\)\s*==\s*"sports ball"/);
  assert.match(nativeModule, /GENERIC_COCO_OBJECT_DETECTION_ONLY/);
  assert.match(nativeModule, /"refereeDecisionModel"\s*to\s*false/);
  assert.doesNotMatch(nativeModule, /"decision"\s*to\s*"SUPPORTED"/);
  assert.match(gradle, /com\.google\.mediapipe:tasks-vision:0\\.10\\.29/);
});

test("native detector serializes inference and releases image and detector resources", () => {
  assert.match(nativeModule, /synchronized\(detectorLock\)/);
  assert.match(nativeModule, /finally\s*\{\s*mpImage\?\.close\(\)\s*bitmap\.recycle\(\)/);
  assert.match(nativeModule, /OnDestroy\s*\{[\s\S]*?detector\?\.close\(\)/);
});
