# Local Tracklet Association Ambiguity Diagnostics V1

## Purpose
Expose near-tied candidate associations produced by the existing deterministic greedy IoU/normalized-center-distance matcher. The change does not replace or improve the underlying association algorithm; it makes uncertainty visible to downstream review.

## Diagnostics
For each sampled frame, compare the best and second-best candidate costs:
- `AMBIGUOUS_TRACK_COMPETITION_FOR_DETECTION`: two tracklets have near-equal costs for one detection.
- `AMBIGUOUS_DETECTION_COMPETITION_FOR_TRACK`: one tracklet has near-equal costs for two detections.

The default cost margin is 0.06 and can be overridden within [0, 1]. Diagnostics are deterministic and are emitted before greedy assignment. Greedy assignment behavior remains unchanged.

## Safety and interpretation
- A diagnostic is an association warning, not a person identity or a physical-contact observation.
- Absence of a warning does not establish correct tracking.
- The matcher remains sparse sampled-frame association; it is not continuous tracking.
- No camera-motion compensation, calibrated pitch geometry, player identity, specialist evidence, or referee verdict is added.
- Video and frames remain local; no network processing is introduced.
- Verdict remains disabled: `NO_AUTOMATED_REFEREE_VERDICT`.
