# NOVA REF — completion and evidence register

**Purpose:** single source of truth for what exists, what has been verified, what remains blocked, and what evidence is required before release.

**Policy:** no fabricated capability claims. A code path, unit test, model candidate, emulator smoke test, or CI success is not by itself proof of accurate real-world refereeing.

## 1. Non-negotiable product and privacy requirements

- Android-first, Arabic RTL and English LTR.
- User action is limited to choosing a video and normal app navigation. No manual frame/player/line/trajectory annotation.
- All media and media-derived evidence remain on-device in app-private storage.
- No Supabase Storage, Gemini, cloud inference, remote AI, telemetry carrying evidence, or runtime model downloads.
- No in-app human referee or expert review step.
- The system must return an explicit insufficient-evidence state when prerequisites fail.
- Official IFAB sources only; edition selected by match date and competition rules. Do not reproduce copyrighted law text without permission.
- Preserve `com.novaref.app`, production signing identity, and user data during upgrades.

## 2. Evidence-backed current state

| Area | What exists in source | What is not proven / not complete |
|---|---|---|
| Android video intake | Native metadata probe and local MediaCodec decode | Full compatibility across all phone encoders and physical devices |
| Frame sampling | Adaptive full-duration coarse scan, cap 450 frames; actual decoder PTS used | Exhaustive analysis; short events may be missed |
| Object detection | MediaPipe EfficientDet-Lite0 INT8 generic COCO model | Football-specialist detector, robust small-ball recall, referee classification |
| Tracking | Greedy temporary tracklets and image-plane trails | Stable identities, occlusion-resistant MOT, pitch-space trajectories |
| Camera/pitch | Research intake for PnLCalib | Mobile conversion, parity, phone-domain calibration and reprojection validation |
| Event detection | Candidate windows and dense rescans using same generic detector | Validated event-time model and event category classifiers |
| Referee decisions | Fail-closed evidence/readiness gates | Any validated automatic verdict for offside, foul, handball, penalty, goal, DOGSO, misconduct or ball out |
| IFAB | 2026/27 official edition metadata registry | Full permission-cleared content, all incident-specific mapping and competition amendments |
| Reports | Local evidence/history, hashes and bilingual-context PDF report in source | Physical-device export, integrity and upgrade verification |
| Privacy | Local-only contracts and fail-closed legacy cloud analysis | Independent end-to-end network-denial verification on supported phones |
| Release | CI and Android instrumentation workflows | Signed production artifact, signature continuity, real-device install/upgrade evidence |

## 3. Model candidate ledger

| Candidate | Intended scope | Current decision |
|---|---|---|
| MediaPipe EfficientDet-Lite0 INT8 COCO | Generic person / sports-ball observations | Existing production detector; not a referee model |
| PnLCalib | Soccer pitch keypoints/lines and camera registration | Research only; 529,804,108 bytes across two assets; no mobile conversion |
| box2boxcam YOLO26s | Ball-only, amateur sideline footage | Research only; small publisher test reports 100 TP / 103 FP at threshold 0.25 |
| mobadam YOLO26l | Ball/player/referee/goalkeeper | Blocked by unresolved Apache/AGPL issue and missing Android validation |
| FootAndBall | Ball/player detection | Research only; checkpoint rights/hash and Android conversion unverified |

The candidate list is not a product feature list. Do not bundle or download unapproved weights.

## 4. Completion sequence and acceptance evidence

### Gate A — build and device foundation
- Complete Android CI and native runtime packaging.
- Verify APK ABI contents, min/target SDK, signing identity, update installation and data preservation.
- Test MP4/MOV/WebM and additional real-world phone encodings, rotation, long clips, app background/foreground, process death/resume, cancellation, cleanup and memory.
- Evidence: CI logs/artifacts plus physical-device test matrix.

### Gate B — specialist perception
- Select a model only after exact weight/code/dependency/dataset rights audit.
- Use safe isolated artifact inspection; pin source revision and SHA-256.
- Convert to ONNX/LiteRT with reproducible toolchain and numerical parity.
- Benchmark ball, player, referee and goalkeeper separately; include small/far/blurred/occluded targets.
- Evidence: match-separated dataset manifest, metrics, uncertainty and Android performance report.

### Gate C — tracking and geometry
- Replace temporary greedy tracklets with validated multi-object tracking if evidence supports it.
- Add field line/keypoint detection and camera calibration with confidence and reprojection error.
- Measure camera movement, zoom, perspective, partial field and phone-video domain gaps.
- Evidence: identity switches, fragmentation, tracking metrics, calibration error distributions.

### Gate D — event localization and incident analysis
- Build separate models/logic for each incident class. Never infer a foul from proximity alone.
- Validate exact ball-play time, contact/action localization, body-part visibility, player identity and context.
- Offside additionally requires second-last-opponent geometry and uncertainty propagation.
- Evidence: referee-annotated independent test set split by match, with category-specific confusion matrices and confidence intervals.

### Gate E — IFAB and evidence decisions
- Resolve edition and competition-specific regulations by match date.
- Link each supported decision to exact official source, law and section.
- Fail closed on unknown rules, missing evidence, conflicting detections, out-of-domain clips and low confidence.
- Evidence: law-reference tests, adversarial cases, abstention coverage and no unsupported verdicts.

### Gate F — report and release
- Include case ID, evidence timestamps, original-frame hashes, model/version provenance, law references, confidence/uncertainty, limitations and abstention reason.
- Verify Arabic/English layout, PDF generation, export, reopen and local deletion.
- Produce signed APK/AAB and prove update-without-data-loss on physical Android devices.
- Evidence: artifact checksum, signing certificate continuity, release workflow logs and device test reports.

## 5. Current open work

- PR #82: box2boxcam candidate intake. Quality workflow passed. Android workflow remains in progress at native MediaPipe x86_64 runtime packaging; emulator KVM and instrumentation are pending. Do not merge before all required checks pass.
- No independent referee-annotated dataset or validated referee-decision model is currently registered as production-ready.
- No physical-phone acceptance report is currently evidenced by this register.

## 6. Definition of done

NOVA REF is not complete as an automatic referee decision system until every enabled incident category passes its own legal, model, temporal, geometry, uncertainty, privacy, Android and independent validation gates. If those gates are not met, the product may still provide evidence observations and explain limitations, but must not claim a final referee decision.
