#!/usr/bin/env bash
set -euo pipefail

APP_GRADLE="android/app/build.gradle"
TEST_SOURCE="tests/android/LocalVisionRuntimeSmokeTest.kt"
DECODER_TEST_SOURCE="tests/android/LocalVideoDecoderInstrumentedTest.kt"
RUNNER_SOURCE="tests/android/NovaRefVisionSmokeTestRunner.kt"
DECODER_TEST_SOURCE="tests/android/LocalVideoDecoderInstrumentedTest.kt"
TEST_DEST="android/app/src/androidTest/java/com/novaref/vision/LocalVisionRuntimeSmokeTest.kt"
DECODER_TEST_DEST="android/app/src/androidTest/java/com/novaref/vision/LocalVideoDecoderInstrumentedTest.kt"
RUNNER_DEST="android/app/src/androidTest/java/com/novaref/vision/NovaRefVisionSmokeTestRunner.kt"
DECODER_TEST_DEST="android/app/src/androidTest/java/com/novaref/vision/LocalVideoDecoderInstrumentedTest.kt"

test -s "$APP_GRADLE"
test -s "$TEST_SOURCE"
test -s "$DECODER_TEST_SOURCE"
test -s "$RUNNER_SOURCE"
test -s "$DECODER_TEST_SOURCE"

python3 <<'PY'
from pathlib import Path
import re

path = Path("android/app/build.gradle")
text = path.read_text()
runner = 'testInstrumentationRunner "com.novaref.vision.NovaRefVisionSmokeTestRunner"'

if runner not in text:
    matches = list(re.finditer(r"defaultConfig\s*\{", text))
    if len(matches) != 1:
        raise SystemExit(f"Expected exactly one app defaultConfig block; found {len(matches)}")
    match = matches[0]
    text = text[:match.end()] + "\n        " + runner + text[match.end():]

dependencies = [
    'androidTestImplementation "androidx.test:runner:1.6.2"',
    'androidTestImplementation "androidx.test:rules:1.6.1"',
    'androidTestImplementation "androidx.test.ext:junit:1.2.1"',
    'androidTestImplementation "androidx.test:core:1.6.1"',
    'androidTestImplementation "com.google.mediapipe:tasks-vision:0.10.29"',
]
for dependency in dependencies:
    if dependency not in text:
        blocks = list(re.finditer(r"(?m)^dependencies\s*\{", text))
        if len(blocks) != 1:
            raise SystemExit(f"Expected exactly one app dependencies block; found {len(blocks)}")
        match = blocks[0]
        text = text[:match.end()] + "\n    " + dependency + text[match.end():]

path.write_text(text)
PY

mkdir -p "$(dirname "$TEST_DEST")"
cp "$TEST_SOURCE" "$TEST_DEST"
cp "$DECODER_TEST_SOURCE" "$DECODER_TEST_DEST"
cp "$RUNNER_SOURCE" "$RUNNER_DEST"
cp "$DECODER_TEST_SOURCE" "$DECODER_TEST_DEST"

grep -Fq 'com.novaref.vision.NovaRefVisionSmokeTestRunner' "$APP_GRADLE"
grep -Fq 'androidx.test.ext:junit:1.2.1' "$APP_GRADLE"
grep -Fq 'androidTestImplementation "com.google.mediapipe:tasks-vision:0.10.29"' "$APP_GRADLE"
test -s "$TEST_DEST"
test -s "$DECODER_TEST_DEST"
test -s "$RUNNER_DEST"
echo "Prepared Android decoder regression tests and runtime smoke test; fixtures are synthetic and all media stays local."
