# Local Tracklet Path Trails — V1

## Purpose
Render short, conservative visual trails from the existing anonymous local tracklets. This makes observed image-plane movement easier to inspect without claiming a stable player identity or a pitch-space trajectory.

## Rules
- Only consecutive observations with actual decoder-derived PTS are connected.
- Requested extraction timestamps are excluded.
- Gaps above 2.5 seconds are left disconnected.
- Coordinates remain normalized image-plane coordinates.
- The UI draws each segment on the frame where the later observation occurred.
- No camera-motion compensation, calibration, interpolation across missing frames, or tracklet auto-merging is performed.
- Trails never populate specialist evidence fields and never relax the referee decision gate.
- Video, frames, and trails remain on-device.

## Validation
Unit tests cover actual-PTS connection, rejection of requested timestamps, long-gap breaks, invalid boxes, and option validation. These tests validate deterministic geometry only, not tracking accuracy on match footage.

## Limitations
A visible trail can be distorted by camera movement, zoom, perspective, occlusion, and tracklet identity switches. It is not a physical path on the pitch and cannot prove contact, offside, a foul, or a referee decision.
