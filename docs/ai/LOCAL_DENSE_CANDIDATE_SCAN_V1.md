# Local Dense Candidate Window Scan — V1

**Status:** implementation adapter using the existing generic COCO model; not a specialist model and not a decision engine.

The pipeline takes timestamped candidate anchors produced by the sparse scanner, merges overlapping windows, clamps them to the local video duration, and re-decodes bounded windows at a denser interval (default 100 ms, maximum 6 windows and 16 frames per window). Each decoded frame is passed to the existing on-device detector using decoder PTS and frame SHA-256.

## Privacy and integrity
- Reads the evidence source from the local evidence store and accepts only `file://` or `content://`.
- Uses the Android local MediaCodec decoder and local detector; no remote endpoint is called.
- Passes actual decoded PTS and the expected frame SHA-256 into the detector.
- Uses separate bounded local frame-job namespaces per dense window.

## Limits
This is a targeted rescan, not a full-video dense scan. Candidate anchors may originate from requested sample timestamps; those are only approximate anchors. Dense outputs are still generic person/ball detections. They cannot prove contact, ball touch, pose, intent, pitch geometry, an offence, or any referee decision. Results are not specialist evidence and the returned verdict permission is always false.

## Android acceptance still required
Physical-device validation is required for supported codecs, PTS accuracy, rotation, long clips, interruption, storage cleanup, latency, memory, heat, battery, and offline/network isolation. This PR does not claim that such tests have already passed.
