# NOVA REF — Referee Decision Intelligence System

منظومة ثنائية اللغة (العربية / English) لفحص أدلة الحالات التحكيمية في كرة القدم، مع فصل واضح بين الرصد البصري والاستنتاج التحكيمي.

An Arabic/English football incident evidence-analysis app. NOVA REF is not a football news, league, club, or referee-profile product.

## Product boundary and privacy

- The user selects a video from the phone; match or league selection is not required for basic evidence intake.
- Original video, extracted frames, thumbnails, model inputs, detections, tracks, and all media-derived evidence stay in app-private storage on the Android device.
- The video-analysis path is local-only. It must not send media or derived evidence to Supabase, Gemini, remote AI providers, cloud storage, telemetry, or third-party processors.
- The legacy cloud `analyze-case` function is fail-closed with `410 LOCAL_ONLY_PRIVACY_LOCK`; do not re-enable cloud inference.
- Legacy account/authentication or backend scaffolding may exist in the source tree, but it is not an approved path for video evidence or referee analysis. Do not infer that a backend deployment is required for local analysis.
- No paid inference API, billing activation, payment card, or unlimited-free-compute promise is part of the local analysis design. On-device speed and supported clip size depend on device resources.

## Current verified capability boundary

- Android has a local MediaPipe Tasks Vision runtime with the pinned EfficientDet-Lite0 INT8 COCO detector.
- The detector can report generic `person` and `sports ball` observations on local frames. It is not a football-specific player/ball tracker and is not a referee-decision model.
- The phone intake stores up to 48 preview/evidence thumbnails. The Analysis Room separately performs a bounded adaptive coarse scan across the full playable duration using actual decoder presentation timestamps, currently capped at 450 frames, followed by generic local detection. This is not exhaustive frame-by-frame analysis; brief events may fall between sampled frames.
- Candidate-window dense rescans, when triggered, use the same generic detector. Proximity is not proof of contact, a foul, handball, offside, or any other offence.
- Local observation history, evidence hashes, a bilingual-context PDF observation report, and local report-record deletion are implemented in source. Physical-device verification remains a separate release gate.
- iOS inference is not implemented.

**No automated referee verdict is currently enabled.** The app must not claim that it has determined offside, foul/challenge, handball, penalty, goal validity, violent conduct, DOGSO, or ball out. The current mandatory state is `REFEREE_MODEL_NOT_VALIDATED` / `NO_AUTOMATED_REFEREE_VERDICT`.

## Accuracy, evidence and legal-source policy

- Never fabricate identities, shirt numbers, event labels, timestamps, measurements, confidence, legal passages, citations, or decisions.
- Keep raw observations, model outputs, incident hypotheses, legal reasoning, and any external review distinct.
- If evidence is incomplete, conflicting, occluded, out of distribution, or not supported by an independently validated incident model, abstain and explain why.
- Offside must return `OFFSIDE_GEOMETRY_NOT_VERIFIABLE` unless ball-play time, camera/pitch calibration, relevant body-part visibility, second-last-opponent context, and uncertainty bounds all pass.
- Use only official IFAB sources at https://www.theifab.com/. Resolve the edition applicable to the match date and competition context; never invent an edition or legal citation.
- Do not claim FIFA/IFAB certification, official VAR authority, professional referee accuracy, or decision-grade performance without the applicable authorization and independent validation.

## Android identity and release safety

- Preserve application ID `com.novaref.app`, the existing production signing identity, and user data during updates.
- Never ask users to uninstall or clear app data to install an update.
- A successful CI build or emulator upgrade is not proof of physical-device compatibility. Test installation/update, offline inference, process restart, rotation, memory, thermal behavior, and local report export on real supported Android devices.
- Development APKs are not production updates.

## Development stack

- Expo / React Native mobile application.
- Android native Kotlin module for local MediaCodec decoding and MediaPipe Tasks Vision inference.
- Local app-private evidence and analysis stores with SHA-256 provenance.
- GitHub Actions for quality checks, Android instrumentation, and signed production builds.
- Supabase/Gemini legacy code must remain isolated from media/evidence analysis and fail-closed where applicable.

## Release gates

A feature is not complete merely because it compiles or a synthetic model smoke test passes. Before enabling a referee-decision category, require:

1. Rights-cleared specialist model weights and dataset provenance.
2. A representative referee-annotated benchmark with match-level train/validation/test separation.
3. Per-category precision, recall, false-positive/false-negative rates, calibration, confidence intervals, and abstention coverage.
4. Verified event-time localization, tracking, camera calibration, and uncertainty where relevant.
5. Physical Android device tests for offline operation, long clips, memory, thermal load, battery, cancellation, recovery, and data preservation.
6. Independent review of each category and the exact IFAB source/version mapping.
7. Explicit supported/unsupported incident matrix and fail-closed behavior.

See `docs/` for the local-analysis roadmap, automated execution contract, model acceptance criteria, dataset audits, Android benchmark protocol, and signing guidance.

## License and third-party materials

This repository does not grant rights to redistribute IFAB documents, third-party footage, datasets, model weights, or derived checkpoints. Verify code, weight, dataset, and media licenses independently before downloading, training, converting, bundling, or distributing any artifact.
