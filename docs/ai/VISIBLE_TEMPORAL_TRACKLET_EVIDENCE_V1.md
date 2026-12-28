# Visible Temporal Tracklet Evidence — V1

## Scope
NOVA REF now displays the deterministic tracklet ID associated with each generic COCO detection box in the sampled local analysis frames. The same associations are persisted in the existing local analysis record and restored when the saved analysis is reopened.

## Meaning
A label such as `track-0001` means only that the generic detector produced spatially nearby same-class boxes across sampled frames and the deterministic association heuristic linked them. It is not a player identity, shirt number, team, continuous trajectory, or proof that the same physical person was followed.

## Safety and provenance
- The lookup key is the exact sampled `frameIndex:detectionIndex` pair.
- Missing or malformed observations produce no label; the UI does not guess.
- Tracklet IDs are not passed to the specialist evidence packet and do not change referee readiness.
- No video, frame, or detection is sent to a remote service.
- No referee verdict is enabled by this display.

## Validation
Unit tests cover exact frame/detection mapping, absent or malformed data, and duplicate association collisions. These are deterministic software tests, not measurements of tracking accuracy on match footage.
