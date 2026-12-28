# NOVA REF — Post-Merge Reliability & Privacy Hardening V1

**Status:** Engineering hardening plan and executable regression coverage; not a claim of validated football-referee accuracy.

## Scope

This hardening pass protects the current on-device evidence pipeline:

1. Original video intake and SHA-256 verification.
2. Local MediaCodec decoding with presentation timestamps (PTS).
3. Sparse generic COCO detections.
4. Candidate-only proximity triage.
5. Bounded dense rescans around candidate timestamps.
6. Cleanup of temporary decoded-frame jobs.
7. Fail-closed readiness and report presentation.

The pipeline remains local-only. Original video, decoded frames, thumbnails, derived detections, and analysis evidence must not be uploaded to Supabase, Gemini, or another remote service.

## Non-negotiable decision boundary

The current EfficientDet-Lite0 COCO model is a generic person/ball detector. It is not a football incident classifier and does not establish physical contact, ball touch, offside geometry, a foul, a penalty, handball, DOGSO, or a goal decision.

Candidate proximity and dense rescans are triage hints only. They must never be accepted as specialist evidence. Until an incident-specific model is independently evaluated and calibrated against a representative, rights-cleared dataset, the application must preserve:

- `verdictPermitted: false`
- `decision: NO_AUTOMATED_REFEREE_VERDICT`
- `INSUFFICIENT_EVIDENCE` or the applicable model/ruleset readiness blocker when requirements are missing.

## Automated regression gates

| Gate | Required evidence | Failure behavior |
|---|---|---|
| Local-source gate | Only app-local `file://` and `content://` URIs reach native decode/inference | Reject unsupported URI |
| Integrity gate | Original video and decoded frame SHA-256 are verified before reuse | Stop processing; do not reuse corrupt evidence |
| Timestamp gate | Frame time comes from decoder PTS; requested and actual timestamps remain distinguishable | Mark the affected scan incomplete |
| Decode-budget gate | Duration, frame count, pixel count, byte size, and dense windows are bounded | Reject or return a partial status |
| Candidate gate | Detection labels, normalized boxes, scores, and timestamps are validated | Reject malformed detections |
| Rescan gate | Dense windows are clipped, merged, and capped; temporary job directories are removed in `finally` | Preserve explicit partial/failure state |
| Decision gate | Generic detections cannot populate specialist evidence or permit a verdict | Abstain; never infer a referee decision |
| Privacy gate | Source and derived media remain in app-private storage; no evidence upload or remote inference | Fail the release privacy checks |
| Release gate | Existing Android package and upload signing identity remain unchanged; APK/AAB signatures are verified | Block release and preserve the installed app |

## Device validation still required

CI and synthetic fixtures cannot establish real-device reliability. Before declaring the feature production-ready, test on supported physical Android devices with representative local videos:

- MP4/H.264 baseline and high profile, variable frame rate, and rotated portrait video.
- MOV and WebM only where the installed Android decoder reports support; unsupported codecs must fail clearly rather than crash.
- Short clips, long clips, high-resolution clips, truncated files, zero-frame decodes, and files with unusual PTS behavior.
- Backgrounding, process death, low storage, low memory, thermal throttling, cancellation, and retry.
- Confirm that temporary decoded-frame directories are removed after success, failure, and cancellation.
- Confirm the previous signed release upgrades in place without uninstalling and without changing `com.novaref.app`.

Record device model, Android version, codec, resolution, frame rate, duration, result status, peak memory, elapsed time, and battery/thermal observations. Use synthetic or explicitly authorized test footage; never upload user evidence to CI.

## Release and privacy verification

- Do not print, upload, or expose keystore material or passwords in logs/artifacts.
- Verify APK and AAB signatures against the protected release signing identity.
- Verify package ID and monotonic versionCode.
- Verify Android app backup remains disabled for the local evidence store.
- Inspect network behavior with synthetic test media and confirm no source video, frame, thumbnail, or derived evidence leaves the device.
- Keep the Android build artifact private to the workflow unless an intentional release process explicitly publishes it.

## Current limitations

- This document and the regression tests do not train or validate an incident-specific model.
- Generic COCO person/ball detections remain sparse and can miss brief events or produce false candidates.
- Dense rescans only inspect bounded windows around already-detected candidate timestamps; they are not a full-video dense analysis.
- CI success does not replace physical-device testing.
- No claim of professional-grade referee accuracy or official decision is permitted.
