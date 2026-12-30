# PnLCalib — NOVA REF camera-calibration candidate intake

Status: research-only; no weights downloaded, converted, packaged, or executed.

## Intended role

PnLCalib is a candidate for soccer-pitch keypoint/line perception and camera-to-field registration. It is **not** a player/ball detector, event detector, offside model, or referee-decision model. Its output could only become one input to a later geometric evidence gate after independent validation.

## Pinned source and model artifacts

- Repository: https://github.com/mguti97/PnLCalib
- Release: `v1.0.0`
- Code license: GPL-2.0-or-later.
- Publisher-declared weights license: CC BY 4.0.
- Selected single-view WorldPose fine-tuned pair:
  - `SV_FT_WP_kp`: 264,955,430 bytes; publisher asset digest SHA-256 `bdb53e59089f8a323ff1a4797851c2efc4e04d20f4dbf5817b426e9d7dfa3121`.
  - `SV_FT_WP_lines`: 264,848,678 bytes; publisher asset digest SHA-256 `774f7363c27d58e2015c66796541901fc8d818e6bc9c0a7eb705215fc1401798`.
- Combined artifact size: 529,804,108 bytes (about 505 MiB).
- The release API reports both exact asset sizes and SHA-256 digests. These values are publisher metadata; payload verification is still required after any authorized download.

## License separation

The upstream README/LICENSE distinguishes:
- source code: GPL-2.0-or-later;
- released pretrained weights: CC BY 4.0, with attribution required;
- third-party code: retains its own licenses.

The publisher states the weights were trained using SoccerNet-Calibration data under a research agreement that has since expired, and states that the released weights contain no footage and carry no further restrictions. Preserve that statement and attribution in any future rights review; do not treat it as permission to download or redistribute the underlying datasets. Review GPL obligations before copying or integrating upstream source code.

## Android feasibility blockers

- The two selected model artifacts total roughly 505 MiB before app/runtime overhead. Do not bundle this pair into the APK.
- Upstream inference is a Python/PyTorch pipeline with HRNet-derived networks, keypoint/line heatmaps, and geometric refinement. No ONNX/LiteRT conversion has been run for this candidate.
- No tensor I/O contract, numerical parity report, quantization study, Android runtime integration, or physical-device benchmark has been established in this intake.
- The source stack includes substantial Python/PyTorch and geometry dependencies; the upstream requirements include PyTorch 2.3.1, TorchVision, SciPy, Shapely, OpenCV, and CUDA packages. This is not an Android-ready runtime.
- Its published target is broadcast soccer footage. Phone video, zoom/pan, cropped views, camera motion, non-standard viewpoints, and insufficiently visible field lines remain out-of-domain until measured.

## Acceptance gates before any experiment

1. Confirm attribution and distribution terms for the exact release artifacts; retain the publisher's separate code/weights/third-party license statements.
2. Obtain artifacts only in a disposable no-secrets environment; verify the downloaded bytes against the release digests.
3. Reproduce source outputs on rights-cleared, match-separated calibration examples.
4. Export keypoint and line models separately to a mobile-supported format; inspect graph operators and test numerical parity before adding a runtime dependency.
5. Investigate a substantially smaller model or selective inference strategy; do not compromise calibration quality without measured evidence.
6. Benchmark cold/warm latency, peak RAM, thermal/battery behavior, and failure rates on representative physical Android devices in airplane mode.
7. Evaluate calibration reprojection error and uncertainty on held-out broadcast **and** phone-recorded footage, with camera-motion and partial-pitch stress tests.
8. Keep the offside decision gate closed unless ball-play timestamp, relevant player body-part geometry, second-last-opponent context, and uncertainty all pass their separate validations.

## Decision

`RESEARCH_CANDIDATE_ONLY — NOT_APPROVED`

This intake adds a plausible research lead for field geometry, not a working app feature. Current NOVA REF production inference remains the existing generic COCO detector, and no automated referee verdict is enabled.

## Sources

- PnLCalib repository and model/weights license statements: https://github.com/mguti97/PnLCalib
- Immutable release v1.0.0 metadata: https://api.github.com/repos/mguti97/PnLCalib/releases/tags/v1.0.0
- CC BY 4.0: https://creativecommons.org/licenses/by/4.0/
- SoccerNet calibration task: https://github.com/SoccerNet/sn-calibration
