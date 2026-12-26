# NOVA REF — Football Dataset Intake & Offline Android Benchmark Gate

Review date: 2026-12-26
Status: **INTAKE HOLD — NO DATA APPROVED, NO TRAINING STARTED**

## 1. Candidate screened

Repository: https://github.com/skaczylo/Football-Image-Dataset
License file: https://github.com/skaczylo/Football-Image-Dataset/blob/main/LICENSE
License declared by repository: Creative Commons Attribution 4.0 International (CC BY 4.0)
Declared contents: 612 Full HD match-frame images and YOLO bounding boxes; classes are ball, player, referee.
Published split: 512 train / 100 validation images; 500 ball boxes, 8,844 player boxes, 792 referee boxes.

The repository's LICENSE text grants sharing, adaptation, and commercial use subject to attribution, and explicitly warns that the license may not grant all permissions needed for the intended use; publicity, privacy, moral rights, and other rights may still apply.

## 2. Rights decision — do not download or train yet

**CC BY 4.0 on the repository is not sufficient evidence that the uploader owns or can sublicense the underlying broadcast/match footage.**

Before any image is copied into this project, training begins, or a derived checkpoint is distributed, obtain and archive:
- Written confirmation from the dataset publisher of the source/provenance of every image set.
- Written confirmation that the publisher has authority to license the underlying visual footage, not only the annotations.
- Confirmation that commercial model training, evaluation, derivative weights, and redistribution are permitted for this intended app.
- Any broadcaster, league, club, venue, player/official likeness, privacy, or other third-party permissions or limitations.
- A version-pinned dataset revision, complete file inventory, and SHA-256 manifest.
- Attribution text and a record of modifications required by CC BY 4.0.

Until all items are verified: **HOLD**. Do not import the dataset, cache its images in CI, or create weights from it. Do not assume public GitHub availability equals rights clearance.

## 3. Dataset suitability limitations

- 612 images is a small development dataset, not sufficient by itself to claim robust generalization.
- The published train/validation split does not establish match-disjoint independence. Determine match/source grouping before using it; near-duplicate frames across splits would invalidate evaluation.
- Player class combines outfield players and goalkeepers; referee is a separate class; ball has comparatively few boxes (500).
- The dataset does not annotate contact, foul, handball, offside line, ball-played frame, goal-line crossing, DOGSO, violent conduct, or legal outcomes.
- Detection quality cannot be presented as refereeing accuracy.

## 4. Required independent benchmark protocol

Once rights are cleared, create a separately versioned dataset manifest and split by match/source (never random frames from the same match across train and test).

Required reports:
- Per-class precision, recall, AP50 and AP50:95, plus confidence-threshold curves.
- Ball-specific recall at small-object scales and false positives on white boots, advertising boards, lines, and crowd/background.
- Referee/player confusion matrix and goalkeeper confusion where labels support it.
- Results by camera angle, zoom, lighting, resolution, occlusion, and broadcast vs. fixed camera.
- Match-disjoint held-out test set with source IDs recorded privately in the benchmark manifest.
- Reproducible preprocessing, input dimensions, decoder/NMS settings, model revision, dataset revision, seeds, and exact runtime versions.

Do not use the existing 100-image validation split as a final test set.

## 5. Android offline acceptance gate

No model enters the app until all checks pass on a physical Android device and a clean emulator:
1. Export a documented, reproducible ONNX artifact from an Apache-2.0-compatible RF-DETR detection configuration only; independently audit all transitive runtime and export dependencies.
2. Verify model and runtime license notices for the shipped binary.
3. Run inference in airplane mode after installation; verify no network requests are made by the analysis path.
4. Test input/output tensor shapes, coordinate scaling, class mapping, NMS, empty detections, malformed frames, and memory cleanup.
5. Record cold-start, per-frame latency (p50/p95), peak memory, model size, thermal behavior, and battery impact.
6. Run the match-disjoint benchmark and compare against the current generic detector on identical inputs.
7. Preserve package ID `com.novaref.app`, signing identity, user data, and current production fallback.
8. Keep automated referee verdicts disabled. Detection is evidence assistance only, not a law interpretation.

## 6. Privacy and scope invariants

- User match videos and all derived frames, crops, detections, tracks, embeddings, and reports remain on-device.
- Dataset/model downloads are build-time research assets only; never upload user clips to model providers or hosted inference.
- No remote telemetry may include frame content or derived evidence.
- No production app changes, model bundling, or APK release are authorized by this document.

## 7. Current disposition

| Item | Status |
|---|---|
| Candidate repository located | Yes |
| Repository declares CC BY 4.0 | Yes |
| Commercial reuse permitted by declared license text | Yes, with attribution |
| Underlying match-footage rights verified | **No** |
| Dataset admitted to NOVA REF | **No — HOLD** |
| Training started | No |
| Model weights downloaded | No |
| Android benchmark run | No |
| Production app changed | No |

**Next admissible action:** request written provenance and sublicensing confirmation from the dataset publisher. If unavailable, reject this dataset and continue searching for footage explicitly released by its rights holder for commercial ML training and model redistribution.
