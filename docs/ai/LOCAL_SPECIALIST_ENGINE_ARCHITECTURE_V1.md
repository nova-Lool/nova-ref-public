# NOVA REF — Local Specialist Engine Architecture v1

**Status: ENGINEERING SPECIFICATION — NOT A TRAINED OR VALIDATED REFEREE MODEL**  
**Target runtime:** Android on-device inference  
**Privacy invariant:** uploaded video, decoded frames, crops, tracks, pose/keypoints, annotations derived from a user's video, and inference outputs remain on the device. No network inference, cloud upload, analytics payload, or remote AI fallback.

## Product contract

The user selects and uploads a video. NOVA REF automatically scans it, discovers candidate incidents, selects relevant evidence, applies the correct ruleset when verifiable, and produces a structured result or an explicit abstention. The user is never asked to choose an incident, identify a player, mark a frame, draw a line, or supply a referee decision. No human-review step is part of the decision workflow.

A model score is not a referee decision. A candidate event is not proof of an offence. The system must not convert uncertainty into a positive or negative decision.

## Shared pipeline

1. **Local intake:** verify media container, streams, duration, dimensions, frame rate, rotation, codec, and source SHA-256.
2. **Temporal decode:** decode locally with actual presentation timestamps (PTS); preserve source-to-frame provenance and hashes.
3. **Scene understanding:** detect field, markings, goals, players, goalkeeper candidates, ball, and relevant body landmarks. Every detection carries confidence, visibility, and uncertainty.
4. **Tracking:** associate objects over adjacent frames with explicit identity-switch, occlusion, camera-motion, and track-loss diagnostics. IDs are temporary and anonymous.
5. **Candidate event discovery:** detect possible ball-play/contact, challenge, hand/arm-ball contact, entry into penalty area, shot, save, goal-line crossing, and restart context. Candidate spotting must not be presented as a legal finding.
6. **Incident-specific evidence builder:** run independent offside, penalty, and foul evidence pipelines. A shared generic detector cannot satisfy any specialist model requirement.
7. **Law resolver:** select the IFAB edition and applicable competition transition using verified match/competition metadata. If unavailable, preserve the visual findings but block legal classification.
8. **Decision gate:** check model identity/version, incident match, operating domain, calibration, evidence completeness, uncertainty, and locked validation status.
9. **Local report:** save result state, evidence timeline, actual PTS, source/frame hashes, model checksums, ruleset metadata, uncertainty, missing evidence, and reasons for abstention.

## Model capability manifest

Each installed model must have a signed/versioned manifest containing:
- model ID, semantic version, file SHA-256, architecture, input/output schema, quantization and runtime version;
- training code revision and reproducible export metadata;
- dataset manifest, licence/permission records, match-level split manifest, annotation protocol version;
- validation report, confidence intervals, calibration report, supported camera/resolution/FPS envelope, and known failure modes;
- minimum device RAM/storage/compute requirements and measured latency/thermal/battery profile;
- explicit supported incident types. A model cannot claim another incident type by alias.

A model file being present, loadable, or returning a high score is not validation. Missing, corrupt, unsigned, mismatched, expired, or out-of-domain models fail closed.

## Decision states

- `SUPPORTED`: the validated incident-specific model and every required evidence/legal gate pass.
- `NOT_SUPPORTED`: sufficient validated evidence supports that the tested offence criterion is not met.
- `INCONCLUSIVE`: evidence exists but competing interpretations or uncertainty prevent a reliable conclusion.
- `INSUFFICIENT_EVIDENCE`: required visual/temporal context is absent, occluded, or corrupted.
- `OFFSIDE_GEOMETRY_NOT_VERIFIABLE`: offside pitch geometry or relevant body-point measurement cannot be established.
- `REFEREE_MODEL_NOT_VALIDATED`: no independently validated specialist model is available for this incident/domain.
- `RULESET_UNVERIFIED`: applicable IFAB edition/competition transition cannot be verified.
- `EVIDENCE_INTEGRITY_FAILED`: source or derived evidence hash does not match.

No state may be silently mapped to `SUPPORTED` or `NOT_SUPPORTED`.

## Data and validation governance

- Use only footage with documented rights for research and machine-learning training. Publicly viewable footage is not automatically trainable.
- Split by match, not by frame, to prevent leakage between train/validation/test.
- Require independent double annotation, disagreement records, adjudication protocol, and label confidence.
- Keep a locked test set untouched during training and threshold tuning.
- Report per-camera and per-condition precision/recall, false-positive/false-negative rates with confidence intervals, calibration, selective risk versus coverage, abstention rate, track continuity, and latency/thermal behavior.
- Test low resolution, motion blur, compression, occlusion, camera cuts, replays, slow motion, frame-rate changes, rolling shutter, and off-axis camera movement.
- Release only after independent evaluation and physical Android-device validation. No professional-grade accuracy claim without evidence.

## Free-first delivery

Prefer permissively licensed datasets and open-source on-device runtimes, but verify each licence before use. No paid API, cloud GPU, billing, or remote processing may be introduced. If a model cannot be trained, distributed, or validated within the free/local constraints, report that blocker rather than weakening evidence gates or promising unlimited capability.

## Integration rules

- Preserve the existing generic COCO detector as a bootstrap/diagnostic only.
- Keep specialist model interfaces separate from the generic detector.
- Do not change the current no-verdict gate merely to make UI states appear active.
- Do not add manual incident selection, player labeling, frame marking, or human referee review.
- Keep all processing offline; test network isolation while analysing.
- Model updates must be versioned, checksummed, regression-tested, and independently re-evaluated.
