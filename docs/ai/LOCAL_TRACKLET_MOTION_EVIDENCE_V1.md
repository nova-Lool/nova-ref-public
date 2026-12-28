# Local Tracklet Motion Evidence — V1

**Status:** deterministic image-plane observation only; not a referee model.

## What is added
For each generic COCO tracklet, NOVA REF computes an ordinary least-squares image-plane velocity estimate from the centers of its detections. It requires at least three observations whose timestamps are explicitly marked `actual` and originate from decoder presentation timestamps (PTS).

The local analysis screen displays the temporary tracklet ID, observation count, normalized image-plane X/Y velocity, image-plane speed, and direction. Saved tracklets already persist with the local analysis record and are restored for display.

## Conservative rules
- Requested extraction timestamps are never used for motion estimates.
- Fewer than three actual PTS observations yields `INSUFFICIENT_ACTUAL_TIMESTAMPS`.
- Coordinates are normalized image coordinates, not calibrated pitch coordinates or meters/second.
- The estimate does not compensate for camera pan, zoom, perspective, replay, or object identity switches.
- Tracklets remain anonymous temporary associations, not player identities.
- No motion value is passed to specialist evidence packets and no decision gate is relaxed.
- All processing stays on-device; no video, frame, or derived observation is transmitted.

## Validation
Unit tests verify a known synthetic linear image-plane movement, rejection of requested timestamps, and the minimum sample requirement. These tests validate arithmetic and guardrails only; they do not establish tracking accuracy on real match footage.

## Explicit non-goals
This is not continuous full-video tracking, ball trajectory reconstruction, pitch calibration, physical speed estimation, player identification, foul/contact detection, offside analysis, or a referee verdict.
