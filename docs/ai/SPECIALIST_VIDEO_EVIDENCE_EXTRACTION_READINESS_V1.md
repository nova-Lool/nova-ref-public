# Specialist Video Evidence Extraction Readiness Plan — V1

## Status and scope

This document records the remaining implementation and acceptance work required after the shared specialist evidence-packet gate.

**Current state:** `specialistEvidencePacket.mjs` validates structured evidence and model/ruleset metadata supplied by future components. It does not decode video into specialist evidence, detect incidents, or issue referee decisions.

**This plan is not evidence that models, datasets, or Android validation already exist.** All verdict permissions remain disabled until every applicable gate below is independently satisfied.

## Required on-device specialist capabilities

Build and validate separate, task-specific components rather than treating generic COCO person/ball detections as referee evidence:

1. **Contact and interaction evidence**
   - Detect candidate player-player and player-ball interactions across a temporal window.
   - Preserve uncertainty and occlusion; do not infer a foul, intent, or unlawfulness from contact detection alone.
2. **Body pose and relevant body-part localization**
   - Estimate visible body keypoints/pose with confidence and visibility/occlusion flags.
   - Support the relevant law-specific questions without claiming that pose alone establishes an offence.
3. **Ball localization and temporal tracking**
   - Track the ball across decoded frames with timestamps/PTS, confidence, gaps, and identity continuity.
   - Detect tracking loss, motion blur, occlusion, and shot/camera cuts.
4. **Pitch geometry and line understanding**
   - Detect relevant field markings and estimate calibrated pitch geometry where the view supports it.
   - Record calibration quality, camera perspective, uncertainty, and whether the required reference lines are actually observable.
   - Never draw or rely on an offside line when geometry is not verifiable.

Each component must emit provenance-rich observations, not legal conclusions. A temporal event-candidate layer may combine observations, but the law-specific decision layer remains separately gated.

## Dataset and rights gate

Before training or evaluation:
- Use only footage and annotations with documented rights permitting the intended training, validation, testing, and distribution uses.
- Record source, owner/licensor, license text or reference, permitted uses, restrictions, consent/privacy basis where applicable, retention rules, and provenance.
- Keep a dataset register and immutable version identifiers; exclude material with unclear or incompatible rights.
- Define annotation manuals and adjudication rules for contact, pose/keypoints, ball tracks, pitch markings/calibration, timestamps, occlusion, and uncertainty.
- Split train/validation/test by match or source-video identity, not random adjacent frames, to prevent leakage.
- Keep a held-out, rights-cleared test set untouched until final evaluation.

No unlicensed broadcast footage, scraped clips, or undocumented annotations may be silently used.

## Validation and acceptance gates

For every model and supported incident domain, publish a versioned model card and evaluation report containing:
- Dataset/license manifest, class definitions, annotation protocol, exclusions, and split strategy.
- Precision/recall and class-wise error analysis; localization/tracking metrics appropriate to the task; calibration and confidence reliability.
- Performance by camera angle, resolution, frame rate, lighting, occlusion, motion blur, distance, and competition/recording domain where represented.
- False-positive and false-negative review, failure modes, out-of-distribution detection, and abstention thresholds.
- Independent review and reproducible evaluation artifacts.

A model is not considered validated merely because it loads, runs inference, or passes unit tests.

## Android on-device acceptance

Test on physical Android devices, not only CI or emulators:
- Confirm video decode and timestamp/PTS fidelity for supported MP4/MOV/WebM codecs and rotation metadata.
- Confirm all decoding, frame extraction, model inference, crops, tracks, and derived evidence remain on-device.
- Verify airplane-mode/offline operation after model installation; inspect network behavior to ensure no video, frame, crop, track, or derived annotation is transmitted.
- Measure latency, throughput, peak memory, thermal behavior, battery impact, storage use, and long-video stability.
- Test interruption, app backgrounding/restart, cancellation, retry, cleanup, and corrupted/unsupported media.
- Record exact device model, Android version, app build, model hashes, test-video rights/provenance, and results.

A passing emulator or CI run is not a substitute for physical-device acceptance.

## Integration contract

Each specialist component must provide:
- Model ID/version, task/domain, input requirements, output schema version, checksum/signature, and local asset path.
- Frame PTS/timebase, source-video fingerprint, frame fingerprint, detection/track IDs, confidence, visibility/occlusion, uncertainty, and provenance.
- Explicit statuses for unsupported input, insufficient visibility, lost tracking, uncalibrated geometry, and out-of-domain footage.
- A signed/verified manifest and independent validation record consumed by the existing evidence-packet gate.

The evidence packet must reject missing, stale, mismatched, unverified, or low-quality evidence. Generic COCO detections cannot satisfy specialist requirements.

## No-verdict safety invariant

- Evidence extraction and event-candidate detection are not referee decisions.
- Contact is not automatically a foul; pose is not automatically a handball; a ball track is not automatically proof of a goal; geometry is not automatically an offside offence.
- Law-version selection and verified IFAB references remain separate prerequisites.
- Until all model, evidence, ruleset, calibration, and Android acceptance gates are met, the application must return an explicit non-verdict state such as `INSUFFICIENT_EVIDENCE`, `INCONCLUSIVE`, or `REFEREE_MODEL_NOT_VALIDATED`.
- No human reviewer is introduced as a required decision step. The application must abstain automatically when evidence is inadequate.

## Work packages still outstanding

- [ ] Rights-cleared dataset register and annotation protocol for each specialist task.
- [ ] Contact/interaction detector and temporal evidence extraction.
- [ ] Body-pose/keypoint model and visibility-aware evidence extraction.
- [ ] Ball detector/tracker with true PTS continuity and failure reporting.
- [ ] Pitch-marking detector and calibrated geometry estimator.
- [ ] Temporal event-candidate fusion with uncertainty and abstention.
- [ ] Specialist model manifests, checksums, model cards, and independent evaluation.
- [ ] Physical Android performance, privacy, codec, interruption, and long-video validation.
- [ ] End-to-end evidence-packet integration tests using rights-cleared fixtures.
- [ ] Separate legal decision-engine validation before any verdict permission can be considered.

**Release rule:** This plan may be marked complete only with linked artifacts and reproducible test evidence for every applicable gate. Documentation or synthetic tests alone do not satisfy these requirements.
