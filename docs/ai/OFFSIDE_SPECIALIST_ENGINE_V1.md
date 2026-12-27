# NOVA REF — Automated Offside Specialist Engine v1

**Status: SPECIFICATION ONLY — NOT TRAINED, NOT VALIDATED, NOT ENABLED FOR VERDICTS**  
**Law basis:** IFAB Law 11, with edition selected per match and competition transition.  
**Privacy:** on-device only; no user video, frames, crops, tracks, or derived evidence leave the device.

## Automatic workflow

The user uploads a clip only. The engine must automatically:
1. locate attacking phases and candidate teammate ball-play events;
2. detect and track the ball, all visible players, and goalkeeper candidates;
3. estimate the exact first point of contact for the relevant play/touch, with PTS and temporal uncertainty;
4. identify the candidate attacker and all opponents relevant to the second-last-opponent test;
5. estimate pitch direction, halfway line, goal line, and camera-to-pitch mapping;
6. estimate the leading playable body point of the attacker, excluding hands/arms (upper boundary aligned with bottom of armpit under Law 11);
7. compare attacker, ball, and second-last opponent positions in a common calibrated pitch coordinate system with propagated uncertainty;
8. determine whether the candidate becomes involved in active play, interferes with an opponent, or gains an advantage;
9. account for exceptions and context, including deliberate play by an opponent, deliberate save, deflections/rebounds, and direct receipt from goal kick, throw-in, or corner kick;
10. produce an evidence-backed state or abstain.

## Required specialist components

- high-recall ball detector plus ball segmentation/centre estimate;
- player instance segmentation and pose/body-part visibility;
- goalkeeper/player role candidate classifier (role remains unknown unless supported);
- robust multi-object tracker with camera-motion compensation and identity-switch detection;
- ball-contact/ball-play temporal localizer using actual PTS;
- pitch line/landmark segmentation and camera calibration;
- pitch-plane homography or a validated alternative for supported camera geometry;
- uncertainty estimator for every coordinate and timestamp;
- active-involvement and opponent-interference classifier;
- Law 11 rule-evidence engine separated from visual inference.

## Hard evidence gates

Block geometry if:
- pitch axis/direction or camera calibration is not verified;
- the candidate's relevant playable body part is hidden, cropped, or confused with an arm;
- ball-play moment is not localized within the preregistered tolerance;
- the ball or second-last-opponent context is missing;
- tracks contain unresolved identity switches or material occlusion;
- calibrated uncertainty intervals overlap the decision boundary;
- the camera view is outside the validated domain.

Use `OFFSIDE_GEOMETRY_NOT_VERIFIABLE` when geometry is unsupported; use `INSUFFICIENT_EVIDENCE` when temporal or contextual evidence is missing; use `REFEREE_MODEL_NOT_VALIDATED` until locked validation passes.

## Legal separation

An offside position is not by itself an offence. The legal layer must separately test involvement in active play and the applicable Law 11 exceptions. Geometric comparison alone must never output an offside offence. A potential foul occurring before an offside offence must not be incorrectly reordered. The exact IFAB edition and section must be verifiable for the match.

## Evaluation

Measure ball-play timestamp error, player/ball tracking continuity, identity switches, playable-body-point localization error, pitch calibration/reprojection error, longitudinal position error in calibrated units, uncertainty calibration, active-involvement precision/recall, false-positive/negative rates, and selective risk/coverage. Stratify by camera angle, zoom, resolution, frame rate, compression, occlusion, lighting, and camera motion.

Require match-separated train/validation/locked-test splits, independent double annotations, documented rights, preregistered thresholds, confidence intervals, and physical-device tests. Never train on public broadcast footage without explicit training rights.
