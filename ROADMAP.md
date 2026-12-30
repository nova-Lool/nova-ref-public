# NOVA REF — verified completion roadmap

> This roadmap supersedes the legacy cloud-analysis checklist below. NOVA REF video analysis is local-only. Supabase/Gemini are not part of the video/evidence inference path.

## Product boundary

The user selects a video on Android. All original media, decoded frames, model inputs, observations, tracks, and derived evidence remain in app-private device storage. No remote inference, media upload, cloud evidence storage, or runtime model downloads are permitted. No manual user marking is required for analysis. The app must abstain when evidence is insufficient.

## Current verified baseline (repository evidence)

- Android local video metadata probe and MediaCodec frame decoding are implemented.
- Pinned MediaPipe EfficientDet-Lite0 INT8 COCO model is used locally.
- Current model scope is generic COCO object detection (person / sports ball), not football-specialist perception and not a referee-decision model.
- Bounded adaptive coarse scan currently caps at 450 frames; up to 48 preview/evidence thumbnails are stored separately. Candidate-window dense rescans reuse the same generic detector.
- Temporary tracklets and image-plane trails exist; they are not stable player identities or calibrated pitch-space tracks.
- Local evidence/history, hashes, bilingual-context observation report, and local report deletion exist in source.
- IFAB 2026/27 metadata registry is present, but law text is not embedded; official source and copyright restrictions must be respected.
- Automated referee verdicts are disabled. The mandatory output remains `REFEREE_MODEL_NOT_VALIDATED` / `NO_AUTOMATED_REFEREE_VERDICT`.
- iOS inference is not implemented.

## Completion gates — do not mark a stage complete without evidence

| Stage | Required implementation | Required proof | Current status |
|---|---|---|---|
| A. Intake and playback | Robust picker, validation, in-app playback, rotation and metadata | Real Android format/device tests, large-file and resume tests | Partially implemented; CI instrumentation currently in progress |
| B. Local decoding | Exact PTS extraction, bounded memory, cancellation, cleanup | Instrumentation reports on supported physical devices | Implemented in source; emulator/CI evidence only is not physical-device proof |
| C. Football perception | Licensed football-specific ball/player/referee detection | Pinned weights, rights audit, match-separated benchmark, per-class metrics | Not complete; generic COCO only |
| D. Temporal tracking | Stable track association with occlusion/camera motion handling | Identity switches, fragmentation, HOTA/IDF1 or suitable tracking metrics on held-out matches | Partial research tracklets only |
| E. Pitch/camera geometry | Field keypoints/lines, camera calibration and uncertainty | Reprojection error, calibration confidence and phone/broadcast domain tests | Not complete; PnLCalib research candidate only |
| F. Event-time localization | Ball-play time and contact/action temporal localization | Frame-level ground truth, timing error distributions, recall on short events | Not complete |
| G. Incident-specific analysis | Separate validated models/rules for offside, fouls, handball, penalty, goal, misconduct, DOGSO, ball out | Independent referee-annotated match-separated benchmark for each category | Not complete; no verdict model enabled |
| H. Evidence gate | Explicit prerequisites, uncertainty, contradiction and abstention | Adversarial and insufficient-evidence tests; zero unsupported verdicts | Safety gate exists; must be extended with validated upstream signals |
| I. IFAB mapping | Date-aware edition/competition resolution and exact law references | Official IFAB source/version checks and legal citation tests | Metadata registry exists; full mapping/permissions remain gated |
| J. Reporting | Bilingual evidence report, timeline, hashes, provenance, limitations | PDF content tests and device export/reopen tests | Implemented in source; physical-device verification pending |
| K. Security/privacy | Offline-only media/evidence processing and no runtime downloads | Network-denial tests, static scans, data-at-rest and cleanup tests | Source guardrails exist; end-to-end device verification required |
| L. Release | Signed APK/AAB, signing continuity, update without data loss | Signature comparison, upgrade tests, release artifact and device install evidence | Not complete in this roadmap; requires release pipeline evidence |

## Model intake decisions

- Production: `mediapipe-efficientdet-lite0-int8-coco-v1`, generic detection only.
- PnLCalib: research-only field calibration candidate; no conversion or Android runtime.
- box2boxcam: research-only ball detector; limited publisher-reported small test and no Android conversion.
- mobadam YOLO26l: blocked pending license conflict and Android validation.
- FootAndBall: research-only; weights rights and conversion not verified.

No candidate may replace the production detector or unlock referee verdicts until its artifact rights, security, mobile conversion, numerical parity, offline operation, physical-device benchmarks, and independent held-out evaluation all pass.

## Mandatory independent evaluation protocol

- Use rights-cleared video and match-level split boundaries; no frame leakage across train/validation/test.
- Include varied phone cameras, broadcast footage, zoom/pan, camera shake, lighting, distance, occlusion, pitch types, and small/blurred ball cases.
- Publish sample counts and confidence intervals with per-class precision, recall, F1, false positives per minute, localization error, event-time error, and calibration/abstention metrics.
- Keep each incident category separate. A detector benchmark is not a referee-decision benchmark.
- Expert review is an external model-validation activity only. No human reviewer is part of the in-app analysis or verdict workflow.

## Current automation evidence

The current PR #82 quality workflow passed, including TypeScript, Expo Doctor, evidence/citation guardrails, privacy regression tests, and TrackBench metadata probe. The Android workflow is still in progress at the MediaPipe x86_64 native-runtime packaging step; KVM and instrumentation have not yet run. Do not merge PR #82 until all required checks finish successfully.

## Release decision rule

A successful CI run proves only the checks that ran. It does not prove specialist football perception, referee-decision accuracy, physical-device behavior, or production readiness. If any required evidence is missing, keep the feature disabled and report the exact limitation.
