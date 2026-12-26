# NOVA REF — Initial Local Football Vision Candidate Review

Review date: 2026-12-26

This is a source-and-license screening only. No checkpoint was downloaded, executed, converted, or admitted. No match footage or user evidence was transmitted.

## Findings

### 1. RF-DETR / Roboflow sports soccer example — conditional research path

- The RF-DETR model family/package is described as Apache-2.0 and suitable for local use, including commercial use, according to the Roboflow materials reviewed.
- The soccer example lists player/goalkeeper/referee/ball detection, pitch detection, tracking, and team classification as separate components.
- The soccer example explicitly says its port is experimental/in progress and that no RF-DETR checkpoints are published yet; its current YOLO demo checkpoints are AGPL-3.0.
- Decision: **not an immediately usable pretrained checkpoint**. Keep as a possible architecture for a future model trained with independently rights-cleared football images/video and labels. Re-check exact package, architecture, model-weight, and dataset terms at the time of adoption.

Sources:
- https://github.com/roboflow/sports/tree/main/examples/soccer
- https://roboflow.com/build/player-tracking-app

### 2. reco-yolo26s-football — reject for current product integration

- Model card describes a detector for ball, player, and referee in amateur football.
- The published model card identifies the license as AGPL-3.0.
- It is a detector, not an incident/event or referee-decision model.
- Decision: **do not bundle or integrate** under the current permissive-license preference. It also does not solve foul/handball/offside legal reasoning.

Source:
- https://huggingface.co/Dura-S/reco-yolo26s-football

### 3. SoccerNet datasets — not eligible as product-training data without a rights change

- SoccerNet states its video dataset is research-only and not for commercial purposes; the underlying broadcast video is copyrighted.
- Some raw video repositories are NDA-gated.
- Individual SoccerNet algorithms have their own licenses and must be reviewed separately.
- Decision: **do not include SoccerNet broadcast video in product training, bundled fixtures, or redistribution** under the current product constraints. Research-only reading of papers/protocols is distinct from using restricted data.

Sources:
- https://www.soccer-net.org/faq
- https://www.soccer-net.org/data
- https://huggingface.co/datasets/SoccerNet/SoccerNet_raw_HQ

### 4. FootAndBall — insufficient artifact-rights evidence

- The public repository describes an integrated player/ball detector and contains source and a LICENSE file.
- The repository landing-page evidence reviewed does not establish the redistribution/commercial rights for every model weight/checkpoint artifact.
- Decision: **do not use or redistribute model weights** until each exact artifact's provenance, license, training-data rights, hash, and reproducibility are verified.

Source:
- https://github.com/jac99/FootAndBall

### 5. Other football-analysis repositories — not a ready decision engine

- Several public repositories combine object detection, tracking, pitch mapping, and overlays, but their checkpoints may be absent, AGPL-licensed, or tied to narrow/demo datasets.
- Even a strong player/referee detector does not identify a foul, handball, DOGSO, goal validity, or offside law outcome.
- Decision: use such repositories only as architecture references after per-file and per-weight licensing review; do not import their checkpoints by implication.

## Current recommendation

There is **no candidate in this initial scan that is ready to integrate as a licensed, validated, on-device referee-decision model**.

The safest next engineering step is to preserve the current generic detector as observation-only and prepare an independent, rights-cleared evaluation path:
1. Use synthetic fixtures for pipeline correctness only, clearly labeled as synthetic.
2. Obtain football footage and annotations only where the provider grants explicit rights for the intended training/evaluation and product use.
3. Train or select each perception component separately (players/officials, ball, pitch geometry, temporal events).
4. Validate on match-disjoint data and physical Android devices.
5. Keep every legal decision blocked until the incident-specific evidence gate passes.

## Scope reminder

This review does not authorize network access from the mobile analysis runtime. It does not authorize sending user clips to Roboflow, SoccerNet, Hugging Face, hosted inference, or any external service. All future model downloads are build-time artifacts only; user media stays on-device.


### 6. mobadam/football-player-detection (YOLO26l) — promising classes, blocked pending runtime and licensing clearance

- The Hugging Face model card declares **Apache-2.0** for this repository and describes a YOLO26l detector for football broadcast footage.
- Its published class map is: 0 Ball, 1 Player, 2 Referee, 3 Goalkeeper.
- The repository currently exposes a single `player_detector.pt` checkpoint of **53.1 MB** (Xet file listing); the repository tree is pinned in the source review to commit `101de28525e0a8573e5a27c9652fbeb45196f3e9`. The documented loading path downloads a `.pt` checkpoint and loads it through the Ultralytics Python package. The reviewed model card does not document a ready-to-ship `.tflite`/LiteRT artifact, an Android runtime integration, a benchmark, or validation metrics.
- Ultralytics' current LiteRT documentation says its YOLO26 export can produce a `.tflite` artifact for mobile. However, the same documentation states that bundling a YOLO26 LiteRT export in a closed-source app requires an Ultralytics Enterprise License unless a separate agreement applies; the AGPL-3.0 route requires the applicable source disclosure. The model-card Apache-2.0 declaration must not be treated as overriding the separate framework/runtime licensing terms.
- Hugging Face's file scanner reports 28 detected pickle imports in `player_detector.pt`, including PyTorch and Ultralytics classes. This is not proof of malicious content, but it means the checkpoint must be treated as executable/untrusted serialization: do not load it in a privileged or production environment, and do not run it on the phone. If it is ever examined, use an isolated, disposable environment and verify the pinned revision and SHA-256 first.
- The current NOVA REF Android native implementation uses MediaPipe Tasks ObjectDetector. MediaPipe's ObjectDetector API requires a TFLite model with mandatory metadata and a specific DetectionPostProcess output signature. No evidence reviewed establishes that the candidate's YOLO26 export satisfies this interface. A raw `.pt` file cannot be substituted for the currently installed MediaPipe model asset.
- Decision: **RESEARCH CANDIDATE ONLY — DO NOT DOWNLOAD INTO THE APP, BUNDLE, EXPORT, OR SHIP YET.** First obtain written confirmation of the model-weight provenance and commercial redistribution rights, resolve Ultralytics framework/export licensing for NOVA REF's distribution model, inspect the exact checkpoint and its hash, then prove a compatible offline LiteRT/ONNX/NCNN path with a reproducible Android decoder and benchmark. Do not send user media to hosted inference or model providers.

Sources:
- https://huggingface.co/mobadam/football-player-detection
- https://huggingface.co/mobadam/football-player-detection/tree/101de28525e0a8573e5a27c9652fbeb45196f3e9
- https://huggingface.co/mobadam/football-player-detection/blob/101de28525e0a8573e5a27c9652fbeb45196f3e9/player_detector.pt
- https://docs.ultralytics.com/integrations/litert
- https://developers.google.com/edge/api/mediapipe/python/mp/tasks/vision/ObjectDetector

## Updated disposition

The mobadam YOLO26l candidate improves the research shortlist for football-specific object classes, but it does **not** change the integration decision: there is still no candidate proven to satisfy all of NOVA REF's requirements for permissive end-to-end licensing, compatible Android packaging, reproducible offline inference, measured device performance, and validated detection accuracy. The current generic COCO detector remains observation-only. Automated referee decisions remain disabled.


### 7. Dura-S/reco-yolo26s-football — ONNX runtime path exists, but reject for product use

- The model card publishes both `best.pt` (20.8 MB) and `best.onnx` (39.5 MB), with an ONNX Runtime CPU example. This is useful evidence that an exported football detector can be consumed without loading the Ultralytics Python package at inference time.
- The repository declares **AGPL-3.0**. Using ONNX Runtime instead of Ultralytics Python does not remove the model's declared license obligations.
- Its documented training footage comes from one camera-rig type; the card warns that generalization to other camera geometry and full-pitch 11-a-side footage is unmeasured. Ball recall is explicitly identified as weak, with false positives on white boots/socks at low thresholds. The referee class is limited by the kit colours in its training footage.
- It detects ball/player/referee only. It does not provide tracking, re-identification, team assignment, pitch calibration, incident recognition, or referee-law decisions.
- Decision: **REJECT for bundling in the current closed-source/free-first NOVA REF product**. Keep only as a technical reference for ONNX tensor preprocessing, output decoding, and the need for ball-specific temporal corroboration. No checkpoint downloaded or executed.

Source:
- https://huggingface.co/Dura-S/reco-yolo26s-football

### 8. izzicooki/yolo11-soccer-player-detection — reject

- The model card describes a YOLO11 nano checkpoint for player/referee only; it does not detect the ball.
- The published snapshot is from epoch 15 of a planned 50-epoch run. The card reports mAP50 60.51% and mAP50-95 32.90% on its development validation split, and explicitly warns that these are not independent test results and that referee classification is challenging.
- The model card points to Ultralytics AGPL-3.0 licensing for the software/models. The underlying SoccerNet-GSR data rights must also be reviewed separately before any product training or redistribution.
- Decision: **REJECT for current product integration**. It lacks ball detection, independent validation, and a clear permissive end-to-end license path.

Source:
- https://huggingface.co/izzicooki/yolo11-soccer-player-detection

### 9. RF-DETR — preferred permissive architecture to investigate, but no proven football checkpoint yet

- Roboflow describes the RF-DETR detection family (Nano through Large) and Python package as Apache-2.0, with local export options including ONNX. The same source distinguishes other model sizes/add-ons with separate PML terms; those must not be conflated with the Apache-2.0 family.
- The football example remains an architecture/demo path, not proof of an available, rights-cleared pretrained football checkpoint for this app. No model weights, football training set, or Android latency/accuracy evidence have been admitted to NOVA REF.
- Decision: **PREFERRED RESEARCH/TRAINING ROUTE ONLY**. If pursued, use only Apache-2.0 RF-DETR detection sizes and a separately rights-cleared dataset with explicit commercial redistribution/training permissions. Train and export in a controlled build environment, then validate a pure offline Android runtime and its complete license notices before integration.

Sources:
- https://roboflow.com/build/player-tracking-app
- https://github.com/roboflow/sports/tree/main/examples/soccer

## Updated candidate decision matrix

| Candidate | Football classes | Artifact/runtime evidence | License / rights status | Decision |
|---|---|---|---|---|
| mobadam YOLO26l | Ball, player, referee, goalkeeper | 53.1 MB PT; no validated Android artifact | Model card Apache-2.0, but Ultralytics app/export licensing unresolved for closed source | Research only |
| Dura-S reco YOLO26s | Ball, player, referee | 39.5 MB ONNX + ONNX Runtime example | AGPL-3.0; narrow camera domain | Reject |
| izzicooki YOLO11n | Player, referee | PT / Ultralytics path; no ball | AGPL-3.0; early checkpoint; SoccerNet data caveats | Reject |
| RF-DETR detection | Depends on separately trained labels | ONNX export supported by project materials; no admitted football checkpoint | Apache-2.0 for Nano–Large detection family; dataset must be separately cleared | Preferred research route |

**No candidate is approved for app integration.** The next admissible engineering milestone is a rights-cleared RF-DETR training/evaluation prototype using licensed football imagery, followed by ONNX Android CPU compatibility, memory/latency measurements, and a match-disjoint held-out evaluation. This prototype must not alter the production app until it passes those gates. User clips and derived evidence remain strictly on-device.
