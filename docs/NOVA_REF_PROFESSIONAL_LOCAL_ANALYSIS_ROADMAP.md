# NOVA REF — Professional Local Analysis Roadmap

Status: implementation in progress. This document is not an accuracy certificate.
Working branch: `feat/nova-ref-professional-workspace`.
Pull request: #24 (Draft; do not merge without owner approval).

## Non-negotiable product contract

- NOVA REF analyzes user-selected football incident videos; it is not a news, league, club, or referee-profile product.
- Original video, extracted frames, thumbnails, audio, embeddings, detections, and all derived evidence remain on the Android device. Never send media or derived evidence to Supabase, Gemini, or any external AI/cloud service.
- Free-first: no paid API, billing, card, or unlimited-compute promise. On-device performance depends on the user's device.
- Never fabricate identities, shirt numbers, event labels, timestamps, measurements, legal passages, citations, confidence, or decisions.
- Keep observations, model outputs, interpretation, legal reasoning, and human review separate.
- Preserve application ID `com.novaref.app`, original release signing identity, and app data on updates. Development APKs are not production updates.
- No merge to `main` without explicit owner approval.

## Current implementation — verified in source, device validation still pending

### Evidence intake and local archive

- User selects a video directly from the phone; match/league selection is not required.
- The app previews the selected video with Expo Video.
- The intake now extracts a bounded, evenly-spaced sample of up to 48 timestamps across the complete clip in sequential batches of six. This improves temporal coverage but is not exhaustive frame-by-frame decoding and can miss brief events between samples.
- The original video and sampled PNG frames are copied into app-private document storage.
- A versioned manifest stores source metadata and SHA-256 hashes for the video and each saved frame.
- Integrity verification recomputes the source and frame hashes before inference.
- The evidence store supports listing and deletion. Separate local generic-observation history, provenance records, PDF export, and report-record deletion are implemented; these are not referee-decision reports.

### Android local computer vision

- Android native module: MediaPipe Tasks Vision `0.10.26`, Expo Modules bridge.
- Model: EfficientDet-Lite0 INT8, COCO generic object detector. Model bytes are fetched by CI from the pinned Google GCS URL, then checked against the pinned SHA-256 and byte size before packaging.
- Supported outputs are generic `person` and `sports ball` detections with normalized bounding boxes, score, source-frame SHA-256, timestamp basis, image dimensions, and inference duration.
- Inference is executed locally against saved PNG frames. No network request is made by the native detector or TypeScript bridge.
- The detector is generic COCO perception only. It is not a football player/ball tracking model and is not a referee-decision model.
- iOS inference is not implemented.
- Physical-device inference, airplane-mode verification, long-video resource behavior, and model accuracy on football footage remain unverified.

### One-tap local pipeline

- The Analysis Room offers one action that first verifies the source video and all persisted frame hashes.
- Only after integrity passes does the Analysis Room decode the private source video in bounded batches, using actual decoder presentation timestamps, then run local object detection on the resulting coarse sample.
- The interface exposes actual per-frame detections and explicitly labels the output as generic perception.
- Completed generic detection runs are persisted as versioned JSON records in app-private local storage, including source-video SHA-256, per-frame SHA-256, timestamp basis, model ID, inference duration, bounding boxes, and explicit limitations.
- The Reports screen reads only this local history, supports local deletion of a report record, and exports a bilingual-context PDF observation report from the saved data. It does not query Supabase or fetch remote evidence.
- The Truth Room now lists local evidence and local analysis records only; its case counts, filters, and links no longer depend on remote case metadata.
- These are generic object-observation reports, not referee-decision reports; no verdict is generated.
- The intake preview/archive retains up to 48 requested-time evidence thumbnails. The separate Analysis Room coarse scan samples the complete playable duration with an adaptive interval and a maximum of 450 decoded frames; it is not exhaustive frame-by-frame analysis and may miss brief events. Dense rescans cover candidate windows only. It does not infer fouls, handball, penalties, goals, violent conduct, DOGSO, ball-out, or offside.

### Privacy boundary

- The legacy cloud `analyze-case` function is fail-closed with `410 LOCAL_ONLY_PRIVACY_LOCK`.
- The legacy analysis worker is disabled. Previous read-only checks reported zero rows in `case_evidence` and zero objects in the `case-evidence` bucket at the time of that check; this is not a claim that every historical cloud artifact was erased.
- No video evidence is sent to remote services. Do not re-enable cloud inference or analytics carrying evidence.

## What is still required for genuine automatic refereeing analysis

1. **Exhaustive/adaptive local video processing:** the current Analysis Room performs a bounded coarse scan over the full duration (up to 450 frames) with actual decoder timestamps. It still needs validated event-driven adaptive refinement, explicit coverage-gap accounting, and resource-aware streaming for exhaustive or higher-density processing. Do not describe the current coarse scan as every-frame analysis.
2. **Football-specific perception:** evaluate separately licensed player, ball, pitch/field-line, and goalkeeper models. Confirm weight provenance, redistribution rights, model/runtime compatibility, and checksums before bundling.
3. **Temporal tracking:** stable short-lived track IDs, ball trajectory, occlusion handling, camera-motion compensation, and calibrated uncertainty. Never infer a player's real identity from a generic detector.
4. **Incident candidate models:** separately trained and independently evaluated temporal models for each incident class. A generic COCO detector cannot determine contact, intent, foul severity, handball, or goal validity.
5. **Offside geometry:** require a verified playing moment, calibrated camera/pitch geometry, ball and relevant body-part localization, second-last-opponent context, and uncertainty bounds. Otherwise return `OFFSIDE_GEOMETRY_NOT_VERIFIABLE`.
6. **IFAB mapping:** use only official `theifab.com` material; select the edition applicable to the match date and preserve exact law/section metadata and official links. Do not invent or reproduce unverified legal text.
7. **Persistent case reports:** save versioned local analysis results, evidence references, model/runtime versions, per-stage statuses, limitations, and audit history. Add bilingual PDF only after report provenance is complete.
8. **Independent validation:** use licensed footage with referee-reviewed event annotations and match-level train/validation/test separation. Publish per-class precision/recall, confusion matrix, localization error, tracking metrics, calibration, latency, memory, battery, and device coverage. Do not claim professional accuracy without these results.

## Release and acceptance gates

- [x] Local evidence store and SHA-256 provenance implemented.
- [x] Generic Android object detector integrated in source and CI model packaging.
- [x] Cloud evidence analysis disabled/fail-closed.
- [x] One-tap integrity-first local detection pipeline implemented in source.
- [x] CI quality/type/privacy tests pass on commit `10613385e6947c2b5e5946ee672c59952e1cc012` (run `51622291515`).
- [x] Android release APK/AAB build succeeds (run `51622291679`; signed production artifact uploaded).
- [x] In-place update test passes using the original signing identity, same package ID, unchanged CE/DE app data, and successful launch; never uninstall or clear data (run `51622291679`, emulator test).
- [ ] Physical Android device inference verified, including offline mode and app restart.
- [ ] Full-video local decode and temporal processing implemented and measured.
- [ ] Football-specific event models validated against a documented independent benchmark.
- [ ] Offside geometry evidence gates and versioned IFAB mapping validated.
- [x] Local generic-detection history, provenance, PDF observation export, and report-record deletion implemented in source.
- [ ] Local history/PDF export and deletion verified on a physical Android device.
- [ ] Privacy, performance, accessibility, and release audits pass.

## Latest verified CI evidence (2026-12-24)

- Quality workflow `51622291515`: completed successfully. Expo dependency compatibility, Expo Doctor, evidence/citation guardrails, TypeScript, privacy regression tests, and backend Deno type-check all passed.
- Production Android workflow `51622291679`: completed successfully. Release APK and AAB were built, signatures verified against the original NOVA REF upload certificate, and the in-place upgrade test passed without uninstalling or clearing app data. Android `versionCode=209`; package ID remains `com.novaref.app`.
- Production artifact `nova-ref-android-production-aab` (artifact ID `17782099739`) was available at verification time; SHA-256 `c5ea5cd5285ff445e0520ff8b46da92b09aac26e6298f06352af8d25945b3607`; expires `2027-01-23T16:24:22Z`.
- LiteRT Android compatibility probe `51622291535` passed dependency resolution and temporary Expo Android debug APK compilation. It did not modify tracked project files and does not validate production integration, real-device inference, or football accuracy.
- These CI/emulator results do not replace physical-device testing. Physical Android inference, airplane-mode behavior, app restart, long-video resource behavior, and local PDF/history behavior remain open gates.

## Model and runtime notes

The current implementation uses MediaPipe Tasks Vision and EfficientDet-Lite0 INT8 (COCO), not LiteRT CompiledModel. A separate LiteRT compatibility probe is experimental only and must not be treated as the production inference runtime. Do not add a second inference runtime to the shipping app without a documented comparison and clean build/device evidence.

## Honest user-facing result states

- `EVIDENCE_INTEGRITY_FAILED`: source or frame hash does not match.
- `LOCAL_MODEL_UNAVAILABLE`: native runtime/model is not present or cannot initialize.
- `OBJECT_DETECTION_COMPLETED`: generic object detections completed for the sampled frames only.
- `INSUFFICIENT_EVIDENCE`: evidence is inadequate for a referee conclusion.
- `OFFSIDE_GEOMETRY_NOT_VERIFIABLE`: required geometry/timing/visibility checks are not satisfied.
- `REFEREE_MODEL_NOT_VALIDATED`: no referee decision may be issued.

## Official references

- MediaPipe Tasks Vision: https://ai.google.dev/edge/mediapipe/solutions/vision/object_detector
- EfficientDet-Lite0 model: https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite
- IFAB Laws of the Game: https://www.theifab.com/laws-of-the-game-documents/

## Decision-evidence foundation added on 2026-12-25

A separate development branch, `feat/nova-ref-decision-evidence-foundation`, now contains:
- A deterministic incident taxonomy and fail-closed evidence-readiness gate.
- Explicit source-integrity, timestamp, incident-moment, and unobstructed-view requirements.
- An offside geometry gate for camera calibration, pitch-plane mapping, ball-contact moment, second-last-opponent context, visible body parts, and quantified measurement uncertainty.
- Explicit `OFFSIDE_GEOMETRY_NOT_VERIFIABLE` and `REFEREE_MODEL_NOT_VALIDATED` abstention states.
- A hard contract that this foundation never issues an automated referee verdict.
- Node tests covering integrity failures, missing evidence, offside uncertainty, unsupported incident labels, and no-verdict behavior.
- A detailed decision-engine specification at `docs/REFEREE_DECISION_ENGINE_SPEC.md`.

This is a tested-design foundation only once CI passes. It does not add football-specific models, full-video tracking, IFAB interpretation, calibrated offside measurements, or professional decision accuracy. Do not merge this branch or PR without owner approval.
