# NOVA REF — Automated Local Analysis Execution Contract

## Objective

After a user selects a video, NOVA REF must run a local-only workflow without asking the user to name the incident, choose a match/competition, mark frames, identify players, or draw geometry. The workflow may return multiple incident candidates. It must abstain whenever the evidence or validated model is insufficient.

This document is an engineering acceptance contract, not a claim that the capabilities below are already implemented.

## Non-negotiable constraints

- Original video, decoded frames, crops, embeddings, detections, and derived evidence remain on-device. No Supabase, Gemini, remote AI, telemetry upload, or third-party processing may receive them.
- Preserve Android application ID `com.novaref.app`, signing identity, existing user data, and the current local evidence archive format unless a backward-compatible migration is reviewed.
- Never turn generic COCO person/ball detections into a referee verdict.
- Never invent player identities, event timestamps, match dates, competition rules, law text, or evidence.
- Do not claim unlimited duration, speed, device compatibility, or accuracy.
- Every analysis artifact must preserve source-video SHA-256, frame hashes, timestamp basis, model/version provenance, processing status, and limitations.

## Required pipeline

1. **Intake and source verification**
   - Copy the selected video into the private app directory.
   - Verify file readability, size, duration, codec/container, dimensions, nominal and variable frame rate where available, and SHA-256.
   - Persist a resumable job before expensive processing.
   - Reject corrupt, truncated, unsupported, or insufficient-storage inputs with actionable failure codes.

2. **Full-video decode and adaptive scan**
   - Decode from the private local copy using media timestamps, not guessed evenly spaced thumbnail timestamps.
   - Perform a low-cost coarse scan over the complete playable duration.
   - Refine candidate windows at higher temporal density around detected motion/event cues.
   - Record coverage intervals, dropped/undecodable intervals, sampling gaps, and actual presentation timestamps.
   - Do not describe sparse sampling as exhaustive frame analysis.

3. **Visual understanding**
   - Detect players, officials where distinguishable, and the ball.
   - Track objects across adjacent frames with confidence, occlusion, camera-motion and identity-switch handling.
   - Estimate camera motion and pitch geometry only when calibration evidence supports it.
   - Preserve uncertainty; do not infer identity from shirt numbers or appearance without validated evidence.

4. **Automatic incident discovery**
   - Discover zero, one, or multiple candidate incidents without user-selected incident type.
   - Each candidate must include a temporal window, evidence references, detector/model version, confidence calibration status, and explicit unknowns.
   - Unknown or out-of-scope events remain unclassified rather than being forced into a known class.

5. **Incident-specific analysis**
   - Separate validated models/rules for offside, fouls/challenges, handball, penalty incidents, goal validity, violent conduct, DOGSO, ball out, and other supported categories.
   - Each incident engine declares required observations and forbidden inferences.
   - No incident engine is considered decision-capable until independently evaluated on held-out, rights-cleared clips with expert annotations.

6. **IFAB ruleset and legal reasoning**
   - Resolve rules by verified match date, competition start/end, and documented competition transition decision.
   - Store only permitted metadata, source links, section identifiers, hashes, and verification provenance unless text reproduction rights are granted.
   - Require exact section/source verification; a ruleset index or law title alone is not proof that a legal test is satisfied.
   - If match/competition metadata or the applicable edition is unknown, mark the legal assessment unverified.

7. **Independent validation and abstention**
   - Test evidence integrity, temporal alignment, visibility, occlusion, calibration, model applicability, calibration quality, and contradictory evidence.
   - Evaluate the strongest reasonable alternative interpretation.
   - Return `SUPPORTED`, `NOT_SUPPORTED`, `INCONCLUSIVE`, or `INSUFFICIENT_EVIDENCE` only under category-specific validated criteria.
   - Offside geometry must return `OFFSIDE_GEOMETRY_NOT_VERIFIABLE` unless all geometric prerequisites and uncertainty tolerances pass.
   - A model must not claim official referee/VAR authority.

8. **Persistence, recovery and reporting**
   - Persist job states and checkpoints: `QUEUED`, `VALIDATING`, `DECODING`, `SCANNING`, `CLASSIFYING`, `ANALYZING`, `VALIDATING_RESULT`, `COMPLETED`, `INSUFFICIENT_EVIDENCE`, `FAILED`, `CANCELLED`.
   - Resume safely after app process death; make writes idempotent and prevent duplicate reports.
   - Bound CPU, memory, temporary storage, battery and thermal load; allow safe pause/resume.
   - Generate bilingual evidence reports with per-incident findings, source frames, timestamps, applicable ruleset provenance, limitations, and integrity hashes.

## Release gates

A phase is not complete merely because TypeScript, a unit test, or an Android build passes.

- **Privacy:** automated regression tests prove no video/frame bytes or derived evidence leave the device.
- **Coverage:** test variable-frame-rate, slow-motion, rotation, long clips, dropped frames, camera cuts, corrupt files, and low-storage conditions.
- **Detection:** report per-class precision, recall, false-positive rate, missed-event rate, and confidence calibration on a held-out dataset.
- **Temporal accuracy:** measure event-boundary and contact/ball-play timestamp error against expert annotations.
- **Geometry:** validate camera calibration and position uncertainty; abstain outside tested operating conditions.
- **Legal correctness:** independently audit the applicable IFAB edition and every cited section for each supported test case.
- **Device performance:** test supported Android devices, memory pressure, thermal throttling, backgrounding, process death, and recovery.
- **Release integrity:** preserve package ID and signing key; test in-place update over the installed production build.

## Implementation sequence

### Milestone A — Local processing foundation
- Add a durable local job/checkpoint store with schema migration and idempotency.
- Add private-source URI access from the evidence manifest.
- Implement native Android media probing and timestamp-accurate frame decoding from the private copied video.
- Add resumable coarse scan and coverage audit; retain existing sparse-frame records as legacy evidence only.
- Add tests for job transitions, cancellation, resume, duplicate prevention, timestamp monotonicity, and privacy boundaries.

### Milestone B — Vision and temporal event discovery
- Add continuous/local object tracking, camera-motion handling, event proposal generation, and calibrated unknown handling.
- Do not expose incident verdicts.

### Milestone C — Specialist incident models
- Add category-specific models only with licensed, expert-annotated datasets and published evaluation results.

### Milestone D — IFAB and decision validation
- Add verified match/competition metadata resolution, source-section audit, counter-argument checks, and abstention tests.

### Milestone E — Product integration and production validation
- Add automatic reports/history/recovery UX and run device-level acceptance suites.

## Current known baseline (from source review)

- Intake saves the source video and a bounded set of generated thumbnails locally and computes SHA-256.
- The intake preview/archive sample is capped at 48 requested-time thumbnails. Separately, the Analysis Room decodes an adaptive coarse sample across the full duration (up to 450 frames) using actual presentation timestamps; this is not exhaustive full-frame decoding.
- Android MediaPipe model is generic COCO object detection for `person` and `sports ball`.
- Current temporal associations are sparse-sample tracklets, not continuous player tracking. The coarse scan is bounded to at most 450 frames; candidate-window rescans are generic detections only.
- The current analysis record explicitly stores `NO_AUTOMATED_REFEREE_VERDICT`.
- The current decision gate intentionally never permits a referee verdict.
- The current IFAB resolver fails closed when match/competition transition metadata is missing.
- Existing analysis records are not automatically duplicated/re-run.

These limitations must remain visible until the corresponding milestone is implemented and validated.
