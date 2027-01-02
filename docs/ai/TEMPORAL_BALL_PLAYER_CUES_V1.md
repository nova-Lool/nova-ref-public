# Temporal ball/player proximity cues — v1

## Scope

This module derives conservative *candidate cues* from already-created local generic COCO tracklets. It does not add a football-specific detector, identify a player, prove a ball touch, or issue a refereeing decision.

## Method

- Pair temporary `person` and `sports ball` tracklets only where observations share the same decoded frame index.
- Require actual presentation timestamps on both observations.
- Require at least three shared observations and reject pairs with non-positive or over-limit time gaps.
- Exclude any tracklet referenced by association ambiguity or possible fragmentation diagnostics.
- Measure the ball-center distance to the player's normalized image-plane bounding box.
- Emit a cue only when the minimum distance is within a conservative threshold and the distance has decreased by a minimum amount across the shared observations.

## Output interpretation

`BALL_APPROACHING_PLAYER_TRACKLET_CANDIDATE` means only that the generic detector's temporary boxes appear to approach in image coordinates. It is not evidence of contact, possession, a foul, handball, offside, penalty, or any other offence. Camera perspective, missed detections, occlusion, box jitter, and incorrect tracklet association can all produce misleading cues.

All outputs are marked `specialistEvidence=false` and `verdictPermitted=false`. The existing decision evidence gate remains fail-closed.

## Privacy and runtime

The helper is pure local JavaScript over detections already produced on-device. It performs no network access, media upload, model download, or external inference.

## Validation still required

- Real football clips with rights-cleared frame-level player/ball labels.
- Match-disjoint held-out evaluation for ball recall, player association, cue precision/recall, and timestamp error.
- Device benchmarks on physical Android phones.
- Incident-specific datasets and independent referee-labelled cases before any law-specific model can be considered.

This milestone is an observation/triage improvement only, not a specialist referee engine.
