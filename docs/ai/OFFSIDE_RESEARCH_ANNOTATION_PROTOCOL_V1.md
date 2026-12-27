# Offside Research Annotation Protocol v1

**Research-only. Not a match report, official decision, or training authorization.**

## Rights gate (mandatory before annotation)
1. Record the footage provider and exact licence/permission reference.
2. Confirm that the terms explicitly allow both research use and machine-learning training. Public availability or a streamable URL is not sufficient.
3. Record consent where required, redistribution limits, retention conditions, and the reviewer/date of the rights check.
4. If any permission is unclear or missing, mark the sample blocked and do not download, annotate, train on, or redistribute it.

## Annotation unit
An annotation unit is one candidate attacking phase from an authorized source. Retain the original source identifier, SHA-256, source presentation timestamps (PTS), frame dimensions, frame rate, camera/view type, edits, and match-group identifier. All clips from one match must remain in the same train/validation/test partition.

## Ball-play moment
- Mark the earliest visible frame that establishes the relevant teammate's deliberate play/touch of the ball for the candidate event.
- Record source PTS in microseconds, not a UI seek request or an assumed frame number.
- Record temporal uncertainty. If contact is obscured, outside the frame, or only inferred, label that explicitly; do not invent a precise instant.
- Separate an observed contact from a model's predicted contact.

## Tracks and body visibility
- Use anonymous temporary track IDs; never infer a real player identity, name, shirt number, team, or role from appearance alone.
- Mark attacker/defender/goalkeeper/ball only when supported by the clip; otherwise use unknown.
- Record bounding boxes normalized to [0,1] in source-frame coordinates.
- Record visible body regions separately. Hands/arms are not playable body parts for the offside position comparison; do not use them as the leading point.
- Record occlusion as none, partial, material, or unknown. If the relevant body region cannot be located reliably, the position label must be indeterminate/not assessable.

## Pitch geometry
- Record the calibration method, landmarks, camera motion, and uncertainty.
- Store the longitudinal pitch coordinate only if calibration is supported and independently checked. Define one consistent axis direction (increasing toward the opponents' goal line) for a sample.
- Never convert pixel x-coordinates directly into pitch distance without validated camera geometry.
- A single uncalibrated camera view must not be treated as proof of exact relative positions.

## Labels and adjudication
Annotate separately:
1. Candidate offside position at the ball-play moment.
2. Active involvement/participation question, if the clip contains enough context.
3. Evidence sufficiency and uncertainty.

Do not collapse these into one binary label. Offside position is not by itself a complete legal offence determination. Record disagreement, adjudication method, annotator protocol version, and unresolved cases. Do not force consensus where the footage cannot support it.

## Quality control
- Double-annotate all evaluation samples independently; adjudicate disagreements without showing model predictions to annotators.
- Audit timestamp alignment, box validity, body-region labels, calibration provenance, and rights metadata.
- Split datasets by match before frame extraction. Keep a locked test set and do not tune thresholds against it.
- Publish label agreement and uncertainty statistics with all model metrics.

## Required abstentions
Use not_assessable/indeterminate when ball-play time, second-last-opponent context, playable body regions, pitch calibration, or occlusion prevent a reliable label. The app's runtime status must remain `OFFSIDE_GEOMETRY_NOT_VERIFIABLE` or `INSUFFICIENT_EVIDENCE` as applicable; annotation labels never directly authorize a verdict.
