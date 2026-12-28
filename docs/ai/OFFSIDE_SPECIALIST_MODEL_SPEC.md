# NOVA REF — Offside Specialist Model Specification

Status: DESIGN ONLY — NOT TRAINED, NOT VALIDATED, NOT ENABLED FOR VERDICTS
Target: first incident-specific research and engineering workstream
Privacy invariant: all user match video, decoded frames, crops, tracks, annotations derived from a user's upload, and inference remain on the user's device. No remote inference, telemetry, cloud upload, or third-party AI processing.

## 1. Purpose and non-goals

Build an on-device system that can automatically identify candidate offside events in an uploaded football video, collect the visual and temporal evidence needed to evaluate them, and abstain when the recording cannot support a reliable conclusion.

The user workflow remains upload-only. The app must not ask the user to choose an incident, identify players, mark frames, draw an offside line, or provide player/ball paths.

This specification does not authorize a referee verdict, claim IFAB/FIFA approval, or claim professional accuracy. The current EfficientDet-Lite0 COCO model is only a generic person/sports-ball detector and is not an offside model.

## 2. Pipeline boundary

1. Local media intake: validate the container, codec, duration, dimensions, rotation, and audio/video streams without network access.
2. Candidate spotting: scan the video temporally for potential attacking phases and ball-play/contact moments. Preserve source presentation timestamps (PTS).
3. Per-frame vision: detect and segment players, goalkeeper, ball, pitch markings, and relevant body regions. Generic COCO person/ball detections may be used only as a bootstrap, never as final offside evidence.
4. Multi-object tracking: associate observations across adjacent frames; maintain uncertainty, occlusion, camera-motion and identity-switch indicators. Track IDs are temporary visual associations, not real player identities.
5. Geometry reconstruction: estimate the pitch coordinate system and camera projection only when the image contains sufficient reliable calibration evidence. Detect/validate relevant pitch lines and camera motion. Do not manufacture a pitch plane from an uncalibrated single view.
6. Event reconstruction: estimate the exact ball-play moment and identify the attacking phase, candidate attacker, ball, and relevant opponents at that moment.
7. Offside evidence engine: compute the relative positions only when the camera/pitch mapping, ball-play timestamp, body-part visibility, and uncertainty are all within validated bounds.
8. Law applicability: resolve the applicable IFAB edition from match date and competition transition metadata. Keep legal interpretation disabled unless the exact official source/version and permitted use have been verified.
9. Decision gate: return an explicit abstention whenever any required visual, temporal, geometric, legal, or model-confidence condition fails.
10. Local report: persist source/frame hashes, actual PTS, model and calibration versions, evidence provenance, uncertainty, missing evidence, and the abstention/result state locally.

## 3. Required model components

The workstream is a coordinated set of independently testable components, not one opaque classifier:

- Player/goalkeeper instance detector and segmentation model.
- Ball detector with temporal association and ball-contact candidate scoring.
- Relevant-body-part visibility/pose estimator. The implementation must distinguish visible playable body regions from arms and must retain occlusion/visibility confidence.
- Pitch-line and field-landmark detector.
- Camera calibration and pitch-plane mapping estimator, with a calibrated uncertainty output.
- Temporal event spotter for the ball-play moment.
- Multi-object tracker with explicit identity-switch and occlusion diagnostics.
- Offside geometry engine that consumes only timestamped, calibrated, uncertainty-bounded observations.
- A separate decision/readiness layer that can abstain and cannot silently convert a low-confidence estimate into a verdict.

A neural network score alone is not a geometric measurement. The geometry engine must expose its inputs, coordinate frame, uncertainty, and provenance.

## 4. Minimum evidence contract

An offside evaluation must be blocked unless all applicable conditions are established:

- Source video and every used frame pass SHA-256 integrity checks.
- Frame times come from verified source PTS; requested sample times must never be mislabeled as actual capture times.
- The ball-play moment is localized with a measured temporal uncertainty.
- The attacker and relevant opponents are tracked at that moment with sufficient continuity.
- Relevant body parts are visible and not materially occluded.
- The second-last-opponent context and ball position are established.
- Camera calibration and pitch-plane mapping are independently quality-checked.
- Measurement uncertainty is quantified and within a tolerance established before evaluation on held-out data.
- The recording perspective and resolution fall within the validated operating domain.
- The correct law edition and applicable competition transition are verified from official IFAB material.

If geometry cannot be established, return `OFFSIDE_GEOMETRY_NOT_VERIFIABLE`. If the relevant moment or visibility is missing, return `INSUFFICIENT_EVIDENCE`. If the model is not independently validated for this operating domain, return `REFEREE_MODEL_NOT_VALIDATED`. These states must never be rendered as an offside or onside verdict.

## 5. Dataset and rights requirements

No model training begins until a dataset register exists and each source has documented:
- owner/provider, source URL or acquisition record, licence/terms, permitted research/training use, redistribution limits, retention rules, and consent where required;
- match-level identity and provenance, camera/view characteristics, frame-rate/resolution metadata, and known edits/re-encoding;
- independent annotations for ball-play moments, player/ball tracks, relevant body-part visibility, pitch calibration landmarks, occlusion, and geometry uncertainty;
- adjudication protocol, annotator qualifications, disagreement records, and label confidence.

Do not assume that publicly accessible match footage is licensed for machine-learning training. Do not scrape or ingest broadcast footage without documented rights. Research datasets such as SoccerNet may help with event-spotting research, but their task labels and access terms do not by themselves provide a complete, licensed offside-geometry training corpus.

Split train/validation/test by match (and preferably competition/season/camera source) to prevent near-duplicate frames or the same match appearing across splits. Keep a locked external test set.

## 6. Evaluation and release gates

Report at minimum:
- candidate-event precision/recall and temporal localization error for ball-play moments;
- player/ball detection and tracking metrics, identity-switch rate, and track continuity;
- pitch calibration reprojection/geometry error with confidence intervals;
- offside-line/relative-position measurement error in real-world or calibrated pitch coordinates;
- relevant-body-part visibility and occlusion performance;
- calibration curves, Brier score or an equivalent proper scoring metric, selective risk versus coverage, and abstention rate;
- false-positive and false-negative rates with confidence intervals, stratified by camera angle, resolution, frame rate, lighting, occlusion, and competition;
- latency, memory, thermal behavior, battery impact, and crash/recovery on representative Android devices.

All thresholds must be preregistered before locked-test evaluation. Report failures and unsupported operating conditions; do not tune on the locked test set. A high aggregate score cannot hide a dangerous subgroup failure.

Release is blocked until independent evaluation demonstrates the stated operating envelope, calibration is stable, privacy/security review passes, and physical-device tests pass. A model update requires a new version, regression suite, and evaluation report.

## 7. On-device deployment constraints

- Train/research on authorized development data in a controlled environment; do not upload user evidence.
- Export a reproducible model artifact with source revision, training-data manifest, configuration, checksum, runtime/operator compatibility, and licence manifest.
- Benchmark a mobile-friendly architecture and quantization only after accuracy/uncertainty impact is measured.
- Package the signed model artifact with the Android app or deliver it through a separately verified, user-consented update mechanism that does not transmit match evidence.
- Verify the model checksum before loading. Fail closed on missing, altered, incompatible, or unverified assets.
- Keep model inference offline. Do not add analytics or crash payloads that contain frames, crops, tracks, timestamps tied to a match, or other derived evidence.

Free-first is a cost constraint, not a reason to weaken dataset rights, validation, privacy, or safety gates. No promise is made that professional model training or unlimited on-device processing can be achieved at zero cost.

## 8. Integration with current NOVA REF code

Existing reusable foundations:
- local Android media probing and MediaCodec frame decoding;
- source/frame SHA-256 integrity checks and actual/requested timestamp distinction;
- local frame inference and evidence persistence;
- temporal tracklet prototype and explicit evidence-readiness gate;
- report/history infrastructure and fail-closed result presentation.

Known gaps:
- current detector is generic COCO only;
- current tracklets are sparse-sample greedy associations, not robust full-video tracking;
- no specialized offside dataset, model, pitch calibration, ball-play localization, body-part visibility model, or validated uncertainty model is present;
- the existing offside gate is a safety gate, not an offside evaluator.

Integration rule: add the specialist pipeline behind a new, versioned capability interface. Do not change the current gate to allow verdicts merely because a model file exists or returns a high score. Keep the current no-verdict behavior until every release gate above is met.

## 9. First implementation milestones

A. Dataset and rights register plus annotation schema.
B. Offline evaluation harness using synthetic/authorized research clips only.
C. Ball-play moment localization benchmark.
D. Pitch calibration and uncertainty benchmark.
E. Player/body-part visibility and tracking benchmark.
F. Offside geometry engine with deterministic tests and explicit abstentions.
G. Specialist model training, calibration, locked test, and independent evaluation.
H. Android packaging, local-only integration, device matrix and signed-release regression.

Each milestone must publish its artefacts, tests, limitations, and pass/fail evidence. Do not mark a milestone complete from a code compile alone.
