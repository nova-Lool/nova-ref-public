# Referee Model Research and Validation Roadmap

Status: research assessment only. No specialist referee-decision model is approved for production in NOVA REF.

## 1. Evidence-backed research findings

### SoccerNet task suite
The official SoccerNet task catalogue separates several capabilities that must not be conflated:
- Action spotting: locating events in time.
- Ball action spotting: locating ball-related actions.
- Multi-view foul recognition: foul recognition and severity classification.
- Field localization and camera calibration.
- Player tracking and re-identification.
- Game-state reconstruction.

The official data portal states that public datasets can be downloaded directly, while some protected broadcast-video datasets are gated and require account access and acceptance of the SoccerNet NDA. Dataset-specific terms must be checked before any download, redistribution, training, or commercial deployment.

### SoccerNet-XFoul / X-VARS
The CVPR 2024 Workshop paper, "X-VARS: Introducing Explainability in Football Refereeing with Multi-Modal Large Language Models", describes SoccerNet-XFoul as more than 10,000 video clips and more than 22,000 referee-authored question/answer annotations from over 70 experienced referees. The paper describes questions about:
- Whether an incident is a foul and why.
- The appropriate disciplinary sanction and why.
- Whether a promising attack or goal-scoring opportunity was stopped.
- Whether advantage could have been applied.

The paper explicitly documents disagreement between referees on some clips, including card severity. Therefore, disagreement is a property to measure, not noise to erase. The paper's existence does not establish that a released checkpoint is licensed for commercial use, is suitable for Android, or has been validated on NOVA REF's intended input distribution. Before adoption, verify the current official dataset/model release, code and weight licenses, video access terms, model card, architecture, checkpoint hash, preprocessing, and export/runtime compatibility.

## 2. Capability decomposition

Do not train or evaluate one opaque "referee AI" score. Maintain independent modules and gates:

1. Video integrity and temporal coverage.
2. Shot/camera segmentation and replay detection.
3. Player, referee, and ball detection.
4. Multi-object tracking and identity uncertainty.
5. Pitch/goal/line localization and camera calibration.
6. Pose/body-part and contact cues.
7. Event proposal and temporal localization.
8. Incident-specific interpretation:
   - foul and severity;
   - handball;
   - penalty-area offence;
   - offside position and involvement;
   - DOGSO / SPA;
   - goal validity;
   - ball in/out;
   - violent conduct.
9. Law-version resolution from verified match metadata and official IFAB sources.
10. Evidence sufficiency, uncertainty calibration, and abstention.
11. Evidence report generation with traceable timestamps, source-frame hashes, model versions, and limitations.

A module may supply candidate evidence to another module, but a generic person/ball detector, image-plane proximity, or a temporal candidate cue must never be promoted to proof of contact, offence, or a legal decision.

## 3. Dataset and licensing intake gates

For each proposed dataset or model, record:
- Exact official project and dataset URL.
- Dataset version and retrieval date.
- License for annotations, source code, pretrained weights, and video separately.
- NDA, non-commercial, redistribution, attribution, and derivative-work restrictions.
- Whether local on-device inference and commercial app distribution are permitted.
- Match/sequence IDs and split definitions.
- Annotation provenance and number/experience of annotators.
- SHA-256 for every imported artifact.
- Whether raw video can legally be retained in the developer's local evaluation workspace.
- Whether the model can be redistributed inside the APK or must be user-provided.

Unknown or conflicting rights are a hard stop. A public GitHub repository or downloadable checkpoint is not, by itself, proof of commercial-use rights.

## 4. Evaluation design

Use match-disjoint and, where possible, competition/season-disjoint train, validation, and test splits. Never randomly split adjacent clips from the same match across train and test. Freeze a held-out test set and record exact manifest/model hashes.

Evaluate each layer separately:
- Detection: precision, recall, AP by class, small-object/ball recall, and false positives per minute.
- Tracking: HOTA, DetA, AssA, IDF1, MOTA, identity switches, fragmentation, and track continuity under camera cuts.
- Calibration: field-line/landmark reprojection error, homography validity, uncertainty bounds, and failure rate.
- Event spotting: class-wise average precision at multiple temporal tolerances, onset/offset error, missed-event rate, and false alarms per 90 minutes.
- Decision classification: class-wise sensitivity/specificity, precision/recall, macro-F1, confusion matrices, and decision cost by incident class.
- Calibration/abstention: reliability diagrams, Brier score, expected calibration error, risk-versus-coverage curves, and selective accuracy.
- Explanation/evidence: timestamp localization accuracy, evidence-frame integrity, claim-to-frame traceability, and unsupported-claim rate.
- Human agreement: report each annotator distribution, pairwise agreement, and adjudicated labels separately. Do not collapse genuine disagreement into a single unquestioned ground truth.
- Mobile performance: cold/warm latency, end-to-end processing time per video minute, peak resident memory, thermal throttling, battery drain, storage overhead, and crash/ANR rate on a documented range of physical Android devices.

No single aggregate score may hide a severe failure in an incident class. Report per-class and per-condition results, including low-resolution, occlusion, camera cuts, replay, compression, night/rain, and partial views.

## 5. Mobile deployment gates

Before a specialist model is enabled:
- Pin model artifact and SHA-256.
- Verify license and APK redistribution rights.
- Export to a supported on-device runtime and compare outputs against the reference implementation on a frozen parity set.
- Test all operators, dynamic shapes, quantization, and preprocessing parity.
- Benchmark CPU first; enable delegates only after numerical and stability parity.
- Keep model files packaged/offline; no runtime model download.
- Ensure video, decoded frames, crops, tracks, and derived geometry remain in app-private on-device storage.
- Bound memory by streaming batches and compact persisted summaries; do not accumulate all decoded frames or detections in React state.
- Support cancellation, pause/resume, process death recovery, integrity verification, and deterministic cleanup.
- Preserve the abstention gate if a model, calibration, rule version, or evidence requirement is missing.

## 6. Production approval policy

Current NOVA REF status remains:
- Generic COCO detector only for generic person/ball observations.
- No validated specialist referee-decision model.
- No automated referee verdict permitted.
- Tracking benchmark results do not validate referee decisions.
- Synthetic tests do not validate real-match accuracy.
- Physical Android device validation remains separate from emulator CI.

Production approval requires a frozen, lawful, match-disjoint real-world test set; independently reviewed labels; incident-specific metrics and confidence intervals; documented failure/abstention behavior; model/runtime parity; device benchmarks; privacy/security review; and reproducible reports. Until all gates pass, the app must present "أدلة غير كافية للحسم" or an explicit non-decision status when applicable.

## 7. Primary references

- SoccerNet task catalogue: https://www.soccer-net.org/tasks
- SoccerNet data access and NDA guidance: https://www.soccer-net.org/data
- SoccerNet datasets on Hugging Face: https://huggingface.co/SoccerNet
- X-VARS paper (CVPR 2024 Workshop): https://openaccess.thecvf.com/content/CVPR2024W/CVsports/papers/Held_X-VARS_Introducing_Explainability_in_Football_Refereeing_with_Multi-Modal_Large_Language_CVPRW_2024_paper.pdf
- IFAB official Laws and law changes: https://www.theifab.com/

This document is a research and engineering gate, not a claim that any of these external datasets or models has already been downloaded, licensed, trained, converted, benchmarked, or integrated into NOVA REF.


## 8. Specific model candidates: feasibility and legal blockers

### X-VARS / SoccerNet-XFoul
The upstream `heldJan/X-VARS` README confirms that the project publishes an offline demo intended for a laptop, uses a fine-tuned CLIP visual encoder, two task-specific classification heads, and a Vicuna-v1.1/LLaVA-derived language model. Its documented environment includes CUDA-enabled PyTorch 2.2.1, torchvision, flash-attention, and Transformers. This is a research baseline, not evidence of an Android-ready LiteRT/ONNX package. No verified Android conversion, mobile latency/memory benchmark, APK packaging license, or NOVA REF parity result has been established.

The upstream README says the SoccerNet-XFoul video clips require an NDA/password. The paper and README describe multiple referee answers per action (about 1.5 answers per question on average), so the validation design must preserve the annotator distribution and disagreement. The X-VARS repository's root did not expose a LICENSE file in the inspected revision; do not infer a license from the paper, public GitHub visibility, or its dependencies. Obtain explicit rights for code, model weights, data, and commercial redistribution before any integration.

### VARS / SoccerNet-MVFoul
The upstream `SoccerNet/sn-mvfoul` README describes a multi-view system trained/evaluated on foul clips with at least two live-action views and at least one replay view. Its listed split sizes are 2,916 training actions, 411 validation actions, 301 test actions, and 273 challenge actions without labels. This is useful foul/severity research, but its multi-view input assumption is a major mismatch for NOVA REF's single uploaded clip: do not pretend the model's original evaluation transfers to a single-view phone upload.

The inspected VARS repository contains a GPL-3.0 LICENSE. Its weights are linked separately from the repository. The SoccerNet MVFouls 2025 dataset is explicitly marked `soccernet-nda` on Hugging Face and requires access approval and NDA acceptance. These restrictions are blockers for bundling the dataset or model in a consumer APK unless compatible written permissions are obtained. GPL-3.0 obligations also require a separate distribution/compliance review before incorporating or adapting the code into NOVA REF.

### Decision
Neither X-VARS nor VARS is approved for direct APK integration at this stage. The correct next step is an offline research-only reproduction/evaluation in a controlled workspace after confirming rights, followed by single-view adaptation experiments and held-out evaluation. Only a small, independently validated, rights-cleared model component should be considered for on-device deployment. Keep the language model out of the critical verdict path unless its license, size, runtime, latency, and factual grounding are independently proven.


## 9. Additional single-view and Android deployment research

### Offside research is not yet operational proof
A 2026 peer-reviewed YOLOv8 offside proof-of-concept reports 83.0% accuracy on 240 held-out instances, with a stated 95% confidence interval of 79–87%, and explicitly describes the result as below professional benchmarks and limited by single-camera constraints and dataset size. This is useful evidence that offside geometry is difficult even with a task-specific detector; it is not a deployable model approval or a performance target to copy. NOVA REF must test camera zoom, perspective, player overlap, frame timing at the ball-played moment, and uncertainty on its own match-disjoint test set.

### Small single-view foul/dive data
A public Hugging Face dataset card describes CAS-FD as 600 five-second single-view broadcast clips for foul-versus-dive classification, licensed CC-BY-NC-4.0. Its non-commercial restriction makes it unsuitable for commercial app training/deployment without a separate rights grant. Its binary labels also do not cover the full IFAB decision space or foul severity. Treat it as research-only unless rights and task fit are resolved.

### Android runtime direction
Android's NNAPI is deprecated as of Android 15. The current Google AI Edge/LiteRT documentation supports Android deployment and model conversion from PyTorch, TensorFlow, and JAX; recent LiteRT guidance describes CPU/GPU/NPU deployment paths and model quantization. For NOVA REF, prefer a pinned, packaged, offline runtime and CPU reference path first, then enable GPU/NPU acceleration only after numerical parity, thermal, memory, and stability tests on physical devices. Do not make NNAPI a new architectural dependency. No inference runtime or accelerator is assumed to work on all Android devices.

## 10. Research references added
- X-VARS upstream implementation and data access notes: https://github.com/heldJan/X-VARS
- VARS / SoccerNet-MVFoul upstream code and GPL-3.0 license: https://github.com/SoccerNet/sn-mvfoul
- SoccerNet MVFouls 2025 NDA-gated dataset card: https://huggingface.co/datasets/SoccerNet/SN-MVFouls-2025
- Single-view offside proof-of-concept (2026): https://www.nature.com/articles/s41598-026-52668-4
- CAS-FD single-view foul/dive dataset card (CC-BY-NC-4.0): https://huggingface.co/datasets/jahid114593/foul-vs-dive-dataset
- Android NNAPI deprecation guidance: https://developer.android.com/ndk/guides/neuralnetworks/migration-guide
- LiteRT Android deployment and conversion overview: https://developers.google.com/edge/litert/overview
- LiteRT on-device GPU update (28 October 2026): https://developers.googleblog.com/en/smaller-apps-and-faster-gpu-inference-with-litert-in-google-play-services/
