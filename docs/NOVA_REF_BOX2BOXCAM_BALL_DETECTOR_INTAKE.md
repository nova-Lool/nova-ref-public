# box2boxcam — NOVA REF ball-detector candidate intake

Status: research-only; no weights or datasets downloaded, converted, packaged, or executed.

## Intended role

The candidate is a YOLO26s-derived ball-only detector aimed at amateur/grassroots sideline phone footage. It does not detect players or referees and cannot determine contact, offside, fouls, penalties, or any referee decision. Its only possible future role is one input to a separately validated local ball-observation pipeline.

## Sources and licensing

- Model: https://huggingface.co/Totorotibo84/box2boxcam-football-ball-detection
- Dataset: https://huggingface.co/datasets/Totorotibo84/box2boxcam-football-ball-detection-dataset
- The dataset publisher declares CC BY 4.0 for the author's images and annotations. That does not grant rights to third-party source videos.
- The model inherits an AGPL-3.0/Ultralytics YOLO26 licensing path according to the published project context. Exact code, weights, dependencies, and redistribution obligations must be reviewed before adoption. Do not assume a model-card label overrides upstream obligations.

## Reported evaluation — keep splits separate

The publisher reports an unblurred held-out amateur-match test of 396 frames containing 219 ball instances. At confidence 0.25, it reports 100 true positives and 103 false positives (precision about 49.3%, recall about 45.7%). Of 149 small-ball instances at or below 16 pixels, 57 were detected (about 38.3% recall).

A separate blurred split reports 82 true positives and 4 false positives at confidence 0.55. This is a different split and threshold; it must not be combined with the unblurred result or presented as the same benchmark.

The sample is limited and does not establish performance across multiple phones, pitches, lighting conditions, camera motion, or broadcast footage.

## Android and privacy gates

- The repository publishes PyTorch and Core ML artifacts; Core ML is not an Android runtime.
- No ONNX/LiteRT conversion, numerical parity, Android runtime integration, or physical-device benchmark has been performed.
- Any future inference must remain fully offline and on-device. No video, frames, detections, or derived evidence may be uploaded.
- Pin exact artifact revision and SHA-256 only after an authorized, isolated retrieval; do not deserialize untrusted pickle checkpoints on a developer machine with secrets.

## Acceptance gates

1. Verify exact artifact provenance, hashes, AGPL obligations, and all third-party licenses.
2. Build a match-separated independent evaluation set with rights-cleared footage, including phone and broadcast domains.
3. Measure precision/recall by ball pixel size, false positives per minute, localization error, and uncertainty calibration.
4. Convert to ONNX or LiteRT and verify numerical parity against the source model.
5. Measure offline Android latency, peak memory, thermals, battery, and crash rate on representative physical devices.
6. Keep the referee-decision gate closed until ball observations are temporally reliable and event-time evidence is independently validated.

## Decision

`RESEARCH_CANDIDATE_ONLY — NOT_APPROVED`

This intake records a research lead only. It does not change the production detector or enable any referee verdict.
