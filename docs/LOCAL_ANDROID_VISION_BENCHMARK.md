# NOVA REF — Local Android Vision Benchmark Protocol

## Status and scope

This protocol measures the existing **local, sampled, generic COCO object-detection pipeline** on physical Android devices. It does not validate football-event recognition, player identity, tracking accuracy, or referee decisions. A successful benchmark is performance evidence only.

The phone-side intake saves up to 48 requested-time preview/evidence thumbnails. The separate Analysis Room then performs an adaptive coarse scan across the complete clip using actual decoder presentation timestamps, with a current cap of 450 frames, followed by generic COCO inference and sparse temporal tracklets. It is not exhaustive frame-by-frame video analysis; brief events may fall between coarse samples. Candidate-window dense rescans, when triggered, are still generic COCO observations and are not incident recognition.

## Privacy boundary

- Use a non-sensitive, user-owned test clip stored locally on the device.
- Keep airplane mode enabled during the offline run after the app and model assets are installed.
- Do not upload the clip, extracted frames, crops, detections, tracklets, embeddings, logs containing media paths, or derived evidence.
- Do not enable remote inference, telemetry attachments, cloud evaluation, or crash-report media capture.
- Record only aggregate timings, memory/thermal observations, app/build identifiers, and pass/fail outcomes. Do not include media or personal identifiers in benchmark artifacts.

## Required device record

| Field | Value |
|---|---|
| Device manufacturer/model | |
| Android version and API level | |
| RAM / available storage before test | |
| NOVA REF version and Git commit | |
| APK SHA-256 and signing-certificate identity | |
| Model ID, model file size, model SHA-256 | |
| Battery level and thermal state before test | |
| Network state (must be offline for analysis) | |
| Clip container, resolution, FPS, duration, file size | |
| Sampled frame count | |

Do not publish the clip itself or its file path in the report.

## Test procedure

1. Install the signed release APK as an in-place update where an earlier NOVA REF installation exists. Do not uninstall or clear app data.
2. Verify the expected model is available and that the app reports its scope as generic COCO object detection only.
3. Select a locally stored test clip and allow the app to extract and hash its evidence frames.
4. Enable airplane mode. Confirm Wi-Fi/mobile data remain disabled.
5. Run the local analysis once. Record total pipeline elapsed time, per-frame inference durations, frame count, and any failure phase.
6. Repeat the same clip twice more after the first cold run. Report cold and warm runs separately; do not average them together.
7. Observe peak memory, thermal warnings/throttling, battery change, UI responsiveness, and whether the app can be backgrounded and resumed.
8. Re-open the saved local analysis while still offline. Confirm the evidence and result are available without network access.
9. Restore network connectivity only after the local test is complete.

## Metrics and interpretation

Capture the existing summarizeFramePerformance output where available:

- measured frame count;
- total inference time;
- mean, p50, and p95 inference time;
- total pipeline elapsed time;
- sampled inference FPS.

Also record separately:

- evidence extraction time;
- integrity verification time;
- tracking/association time;
- persistence time;
- peak memory (if measured by a reliable Android profiler);
- thermal state and any throttling;
- battery delta;
- UI stalls, crashes, or out-of-memory events.

Inference FPS is the rate for the processed coarse-scan frames only. It must never be described as full-video FPS, exhaustive-frame FPS, or real-time playback speed. Do not infer detection accuracy from latency, model confidence, or a successful model-load smoke test.

## Test matrix

Run at least these locally owned fixtures when available:

| Fixture | Duration | Resolution | Purpose |
|---|---:|---|---|
| Short | 10–15 s | 720p | Cold start and basic pipeline |
| Medium | 30–60 s | 720p | Sustained inference and memory |
| Long | 90–120 s | 720p or source-native | Long-run stability and thermal behavior |
| High resolution | 30–60 s | 1080p or higher | Decode/memory pressure |
| Difficult footage | 30–60 s | Source-native | Blur, occlusion, camera cuts; robustness observations only |

Use the same fixture files across devices where rights permit. Keep fixture hashes in a private test record, not media content.

## Acceptance and reporting

A run is **PASS** only when:
- analysis completes or returns a specific, saved failure state without crashing;
- the saved analysis can be reopened offline;
- no outbound request is observed during local analysis;
- there is no evidence of media/evidence transmission;
- timings and device/build metadata are recorded.

A run is **FAIL** if the app crashes, loses evidence, silently reports success after a failed stage, requires network access for local inference, or makes an outbound request containing media or derived evidence.

A device benchmark report must include raw aggregate measurements and explain any missing metrics. Do not define universal latency thresholds until the minimum supported Android device class is explicitly selected and measured. Report results per device; do not hide slow devices in an average.

## Product and model limitations

- The installed model is a generic COCO detector, not a football-specific event model.
- Person/ball detections and short-horizon tracklets are observations, not player identities or proof of contact.
- Sparse samples can miss brief events between sampled timestamps.
- Camera motion, occlusion, perspective, and cuts can break or swap tracklets.
- No foul, handball, penalty, offside, goal-validity, DOGSO, violent-conduct, or ball-out verdict may be inferred from these benchmark results.
- All automated referee-decision gates remain blocked until separate rights, dataset, calibration, incident-specific validation, and expert review requirements pass.

## Current execution status

**NOT RUN ON A PHYSICAL DEVICE.** CI, emulator, synthetic fixtures, and model-load tests are not substitutes for this protocol. Complete the record using a real Android phone before claiming device performance or release readiness.
