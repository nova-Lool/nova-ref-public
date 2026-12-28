# Local Candidate Event Scanner — Engineering Note

**Status:** deterministic heuristic prototype; not a trained model and not integrated as a referee decision source.

## Purpose
The scanner consumes already-produced generic COCO detections from locally sampled frames and emits timestamped triage candidates for:
- person-to-person bounding-box proximity/overlap;
- sports-ball-to-person bounding-box proximity.

It is intended only to identify sampled moments that a future specialist model may inspect. It does not detect contact, touches, fouls, handball, offside, penalties, goals, player identity, intent, or legal outcomes.

## Input and output
Input frames carry frame index, timestamp, timestamp basis (`actual` or `requested`), and normalized generic detections. Output candidates retain frame index, timestamp, source detection indices, scores, and geometric proximity measurements. Requested timestamps remain explicitly marked as requested and must not be treated as decoder PTS.

Every candidate has `specialistEvidence: false`, `verdictPermitted: false`, and `interpretation: UNVERIFIED_VISUAL_PROXIMITY_ONLY`. The result always has `decision: NO_AUTOMATED_REFEREE_VERDICT`.

## Limitations
Sparse samples can miss short incidents. Bounding boxes do not encode body-part contact, occlusion, ball touch, motion direction, force, intent, or pitch geometry. Generic COCO ball detections can be unreliable. Proximity candidates can be false positives and are not evidence-packet inputs.

## Next integration requirements
A future orchestration layer may use these candidates to prioritize dense local frame decoding and specialist inference. It must retain original source/frame hashes and actual PTS, never upload media, and never map these candidates to specialist evidence booleans. Contact/pose/ball/pitch specialist models must independently produce validated observations before evidence packet construction can advance.
