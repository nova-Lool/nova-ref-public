# Local Tracklet Fragmentation Diagnostics V1

## Purpose
Expose conservative warnings when a new same-class detection appears close to a previous tracklet but the current greedy matcher cannot associate it. This can reveal possible fragmentation caused by a long sampling gap or a spatial association gate.

## Diagnostic
`POSSIBLE_TRACKLET_FRAGMENTATION` includes the prior and new temporary tracklet IDs, frame/time, center distance, IoU, temporal gap, and one reason:
- `TEMPORAL_GAP_EXCEEDED`: the new detection is near the last known position, but the prior observation is older than the tracker's maximum gap.
- `SPATIAL_ASSOCIATION_GATE_EXCEEDED`: the prior observation is recent, but the detection falls outside the configured center-distance and IoU association gates while remaining within a conservative nearby range.

Only the nearest qualifying prior tracklet is reported for each newly created tracklet. The existing greedy matcher is unchanged; no tracks are merged.

## Interpretation and safety
- A warning means possible fragmentation, not proof that two tracklets represent the same physical object.
- Different objects can pass near one another; camera motion, perspective, occlusion, sparse sampling, and detector jitter can create both false warnings and missed breaks.
- Absence of a warning does not establish correct tracking.
- No identity, continuous tracking, physical contact, specialist evidence, or referee verdict is inferred.
- Processing remains on-device and local.

## Validation
Synthetic unit tests cover temporal-gap breaks, spatial-gate breaks, and rejection of distant unrelated detections. They validate deterministic diagnostic logic only, not tracking accuracy on real match footage.
