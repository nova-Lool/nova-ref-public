# NOVA REF — Football Model & Dataset Candidate Register

**Status:** research register only — no candidate admitted for production inference or referee verdicts.
**Last reviewed:** 2026-12-29
**Privacy invariant:** user videos, frames, crops, embeddings, tracks, and derived evidence stay on-device. This register concerns public research sources and does not authorize uploading user evidence.

## Admission policy

A candidate is not approved merely because a repository is public, a dataset can be downloaded, a model card exists, or code has a permissive license. Review these separately:
1. implementation/code license;
2. pretrained checkpoint/weights license and redistribution rights;
3. training-data rights and permitted use;
4. evaluation-data rights and permitted use;
5. task fit and annotation quality;
6. reproducible artifact provenance and checksum;
7. Android offline runtime and physical-device measurements;
8. independent, match-disjoint validation and calibrated abstention.

No weights or datasets are downloaded, bundled, or integrated by this register. No user media is used.

## Candidate register

| Candidate | Potential contribution | Publicly documented access / licensing signal | Gaps and decision |
|---|---|---|---|
| SoccerTrack v2 (AtomScott) | Full-pitch player tracking (MOT), game-state reconstruction (GSR), ball-action spotting (BAS) | Repository states code MIT and videos/annotations CC BY 4.0, both permitting commercial use with attribution; dataset comprises 10 university-level amateur matches (~900 min) of panoramic 4K footage, with per-frame pitch coordinates/IDs/roles and 12 ball-action classes. | **CONDITIONAL — DO NOT DOWNLOAD YET.** HF file access is gated behind authenticated acceptance to share account information; no terms may be accepted on the user's behalf or bypassed. Pin v1.2 and code commit, inspect metadata/file sizes, then request explicit authorization before accessing files. Prefer only the curated MOT subset for a first component benchmark. Preserve official match-level splits. Exclude interpolated ball tracks from ground-truth metrics. Panoramic amateur footage differs from broadcast/phone clips. Labels are not referee adjudications. No download or integration yet. |
| SoccerNet SN-Tracking-2023 | Football player tracking benchmark and annotations | Official SoccerNet repository lists the dataset as public. Public access is not, by itself, a complete redistribution or product-training license grant. | **RESEARCH ONLY.** Obtain and review the exact dataset card, terms, video rights, annotations and intended-use permissions before downloading or training. Not an offside or referee-decision model. |
| SoccerNet SN-Calibration-2023 | Camera / pitch calibration research benchmark | Listed as public by SoccerNet. | **RESEARCH ONLY.** Verify exact dataset terms, label semantics, calibration protocol, and whether data covers the intended camera domain. Calibration labels do not prove accurate offside geometry on arbitrary clips. |
| SoccerNet Action Spotting labels/features | Temporal candidate spotting; official task taxonomy includes events such as offside, foul, penalty, goal and ball out | SoccerNet describes action spotting as locating soccer actions in long videos with timestamp labels. | **RESEARCH ONLY.** Sparse action timestamps are not incident adjudication, contact localization, geometry, or law interpretation. Do not train a referee verdict model from event labels alone. |
| SoccerNet SN-MVFouls-2024 / 2025 | Multi-view foul-recognition research | Current official GitHub access matrix and Hugging Face cards show repository-specific gated/NDA access for relevant releases; SN-MVFouls-2025 explicitly requests NDA acceptance. SoccerNet FAQ says its datasets are not intended for commercial purposes. | **NOT ADMITTED FOR PRODUCT USE.** Do not request/download under current product path. Labels must not be assumed to represent referee adjudication. Multi-view assumptions may not match a single uploaded clip. |
| SoccerNet SN-BAS-2023 / 2024 / 2025 and SN-PCBAS-2026 | Ball-action / ball-play temporal localization | Official GitHub access matrix marks 2023 gated and 2024–2026 NDA-gated; SN-PCBAS-2026 requires manual approval. SoccerNet FAQ states datasets are not intended for commercial purposes. | **NOT ADMITTED FOR PRODUCT USE.** Do not request/download. Research access does not grant product rights. |
| OpenMMLab MMPose | Pose / body-keypoint research component | MMPose source repository declares Apache-2.0. | **CODE LICENSE SIGNAL ONLY.** Check each pretrained checkpoint and training dataset independently. Generic pose estimation is not validated playable-body-part classification for offside. No Android packaging decision yet. |
| Ultralytics YOLO | Possible detection/tracking baseline | Ultralytics states its code, architectures and trained models are AGPL-3.0 by default, with Enterprise licensing required for deployments that do not comply with AGPL. | **REJECT FOR CURRENT PRODUCT PATH.** Conflicts with NOVA REF's current licensing/free-first constraints unless the entire applicable project is deliberately AGPL-compliant or a suitable license is obtained. Do not add it. |
| Roboflow football-players-detection dataset/model listing | Small football-specific player/referee/goalkeeper/ball detection experiment | A surfaced listing states CC BY 4.0 for a dataset of 372 images. | **UNVERIFIED / NOT ADMITTED.** Verify exact dataset version, source provenance, image rights, annotations, model architecture, checkpoint license, and redistribution rights. A 372-image dataset is not sufficient evidence for robust match-wide detection or referee decisions. |

## Research findings that affect the plan

- SoccerTrack v2 is the strongest currently surfaced dataset lead for a rights-cleared engineering benchmark: its repository separates MIT code from CC BY 4.0 videos/annotations and describes commercial use with attribution. Its 10 amateur panoramic matches are useful for exploratory tracking/GSR/BAS evaluation but have significant domain shift and no referee-adjudication labels; not a verdict dataset.
- SoccerNet is a relevant research ecosystem: its official catalogue includes tracking, camera calibration, action spotting, multi-view foul recognition, game-state reconstruction, and ball-action spotting.
- Critical rights correction: SoccerNet FAQ explicitly says its datasets are intended for research and are not intended for commercial purposes. Therefore even datasets marked public are not admitted for NOVA REF product training/evaluation under the current rights posture unless separate written permissions cover the exact use. Some protected video datasets additionally require per-repository NDA approval.
- SoccerNet action spotting includes an offside event class, but a timestamp label is not a verified ball-contact instant, second-last-opponent position, body-part localization, camera calibration, or an adjudicated offside outcome.
- A generic pose or object detector cannot supply the missing football-specific temporal and geometric evidence by itself.
- Ultralytics is not a suitable default for this product without an explicit licensing decision because its stated default model/code licensing is AGPL-3.0.
- Apache-2.0 on MMPose's code does not settle the license of its model checkpoints or training datasets.

## Next technical work — safe order

1. Pin and audit SoccerTrack v2's exact dataset revision, file manifest, checksums, annotations, and attribution requirements; use only for non-verdict tracking/GSR/BAS engineering benchmarks after that audit. Do not assume its labels support referee decisions.
2. Treat SoccerNet as research literature/protocol reference only for the current product path. Do not request gated access or use SoccerNet data/derived assets for product training/evaluation absent separate written commercial permissions.
3. Build a rights manifest before any data download. Exclude any asset whose intended training/evaluation/redistribution use is not explicit.
4. Define separate benchmark tasks: player detection/tracking, ball localization/contact moment, pitch calibration, body-part visibility, and incident classification. Do not merge their scores into one accuracy number.
5. Create an offline-only evaluation harness using only authorized research material or synthetic software fixtures. Synthetic fixtures test code paths and abstention only, never football accuracy.
6. Benchmark candidate models in a separate development environment first. Measure Android export/runtime compatibility, model size, latency, memory, thermal behavior and battery before app integration.
7. Preserve REFEREE_MODEL_NOT_VALIDATED, NO_AUTOMATED_REFEREE_VERDICT, and OFFSIDE_GEOMETRY_NOT_VERIFIABLE until the full incident-specific independent validation gates pass.

## Release status

**BLOCKED — no football-specific model or dataset has been admitted for NOVA REF production use.**
No model weights or datasets were downloaded or bundled in this work. No user videos or derived evidence were transmitted. No runtime or verdict behavior was changed.

## Sources reviewed

- SoccerTrack v2 dataset page and task details: https://atomscott.github.io/SoccerTrack-v2/
- SoccerTrack v2 code license (MIT): https://github.com/AtomScott/SoccerTrack-v2/blob/main/LICENSE
- SoccerTrack v2 dataset license (CC BY 4.0): https://github.com/AtomScott/SoccerTrack-v2/blob/main/LICENSE-DATA
- SoccerTrack v2 repository and baseline tooling: https://github.com/AtomScott/SoccerTrack-v2
- SoccerNet official data catalogue: https://www.soccer-net.org/data
- SoccerNet FAQ (research-only/non-commercial dataset statement): https://www.soccer-net.org/faq
- SoccerNet Raw HQ dataset card and NDA limitations: https://huggingface.co/datasets/SoccerNet/SoccerNet_raw_HQ
- SN-MVFouls-2025 gated dataset card: https://huggingface.co/datasets/SoccerNet/SN-MVFouls-2025
- SN-PCBAS-2026 access request: https://huggingface.co/datasets/SoccerNet/SN-PCBAS-2026
- SoccerNet official GitHub package and dataset access matrix: https://github.com/SoccerNet/SoccerNet
- SoccerNet action spotting task definition: https://www.soccer-net.org/tasks/action-spotting
- SoccerNet Hugging Face organization: https://huggingface.co/SoccerNet
- MMPose source license: https://github.com/open-mmlab/mmpose/blob/main/LICENSE
- Ultralytics licensing statement: https://www.ultralytics.com/license
- Roboflow candidate listing: https://universe.roboflow.com/new-workspace-rscdq/football-players-detection-3zvbc-bvjwz

## SoccerTrack v2 access status update — 2026-12-29

The account holder confirms the Hugging Face page now states that access has been granted and displays the v1.2 dataset content. The prior account-access gate is therefore cleared for the user's account. This does not mean files have been downloaded, checksummed, or admitted to the product. Continue with immutable revision pinning and metadata-first file-manifest review; select only the smallest useful MOT subset if rights and checksums are verified. No full 145 GB download, no app bundling, no user media, and no referee-verdict use. SoccerTrack remains a conditional component benchmark only.

## Fut Traffic / RF-DETR Android candidate review — 2027-01-02

**Decision: RESEARCH REFERENCE ONLY — NOT ADMITTED FOR NOVA REF INFERENCE.**

### What was verified

- Fut Traffic is an Apache-2.0 project using RF-DETR for player detection, C-BIoU tracking, pitch-space track stitching, and a separate ball-candidate pipeline. Its stated workflow targets one fixed panoramic camera and its own local desktop/web application, not NOVA REF's Android runtime.
- Fut Traffic's README says event detection is still future work. It therefore does not provide an incident/referee decision model.
- Fut Traffic reports a single-match stock-detector tracking result of HOTA 0.3836, DetA 0.6573, AssA 0.2242, IDF1 0.4022. Its own benchmark notes describe one camera/one ground and identify weak identity association and missed occluded/far players. These figures are a research lead, not a transferable NOVA REF benchmark.
- Its ball benchmark uses six TeamTrack clips and reports that the picker selects the correct ball in 0.5850 of evaluated frames at 640 px. The report explicitly distinguishes candidate recall from correct final selection. This is not sufficient to use its ball pipeline for a decision.
- Fut Traffic's third-party notice identifies TeamTrack as MIT and explains that a trained ball detector is a derivative requiring the notice. It also explicitly refuses distribution of a separate checkpoint trained on DFL competition data. Do not take or redistribute weights without checking the exact artifact and training provenance.
- RF-DETR Nano/Small/Medium/Large detection packages and the main project are Apache-2.0; optional Atto/Femto/Pico/XL/2XL models have a different PML 1.0 license and are excluded from this candidate path.
- RF-DETR now documents a direct LiteRT export path as well as ONNX, TFLite and ExecuTorch. However, the separate ONNX-to-TFLite path is documented as experimental with known conversion and parity risks. The existence of an exporter does not prove the model is Android-compatible or numerically equivalent.

### NOVA REF candidate decision

| Component | Decision | Reason |
|---|---|---|
| RF-DETR Nano/Small/Medium/Large architecture and Apache-2.0 code/weights | Candidate for isolated export experiment only | License signal is favorable for those variants; a football-trained checkpoint, exact artifact hash, data provenance, and Android parity are still missing. |
| Fut Traffic player detector/tracker | Reference implementation only | Panoramic-only, single-ground evidence; no Android package; reported association score is weak; no referee event model. |
| Fut Traffic ball detector | Do not integrate | No approved exact distributable checkpoint was verified; the project notice distinguishes a refused DFL-trained checkpoint from other research artifacts. |
| Fut Traffic event logic | Not available | The upstream project explicitly leaves event detection as future work. |
| RF-DETR TFLite export | Do not use as first path | Upstream marks the ONNX→TF→TFLite route experimental and warns of output-layout, API, and numerical parity risks. |
| RF-DETR direct LiteRT export | Preferred experiment to investigate, not approved | Requires a suitable football checkpoint, pinned toolchain, CPU-only Android smoke, tensor decoder parity, device profiling and held-out validation. |

### Next implementation gate

1. Keep PR #89's temporal cue feature strictly as generic observation triage; do not interpret it as contact or an offence.
2. Build a disposable, isolated model-conversion experiment using only official Apache-2.0 RF-DETR variants and a legally cleared, non-user dataset. Do not run untrusted pickle checkpoints in CI or on a workstation with credentials.
3. First test an official unmodified small RF-DETR checkpoint through direct LiteRT export to answer only runtime/packaging questions. It is not a football-specialist model and must not replace the current generic detector in production.
4. Compare native PyTorch and LiteRT outputs on a fixed synthetic/software test corpus; record tensor shapes, post-processing, max/mean absolute error, top-k class agreement, and exact hashes.
5. Run the resulting artifact only in an isolated Android test module. Measure model size, CPU latency p50/p95, peak RSS, thermal behavior, battery, and crash rate on an emulator and a physical handset before considering integration.
6. Separately obtain a rights-cleared football-specific player/ball training and held-out evaluation set. Preserve match-disjoint splits and annotate visible players, ball boxes, and ball-contact instants independently; generic action labels are not referee decisions.
7. Do not enable offside/foul/handball/penalty/goal verdicts until each specialist has independently adjudicated labels, calibrated uncertainty, and physical-device validation. The decision evidence gate remains closed.

### Sources

- Fut Traffic repository and method/limitations: https://github.com/danrublop/futtraffic
- Fut Traffic measured benchmark report: https://github.com/danrublop/futtraffic/blob/main/docs/benchmarks.md
- Fut Traffic third-party notices and TeamTrack/model provenance: https://github.com/danrublop/futtraffic/blob/main/docs/THIRD_PARTY_NOTICES.md
- RF-DETR repository and model-size licensing: https://github.com/roboflow/rf-detr
- RF-DETR export overview (ONNX, TFLite, LiteRT, ExecuTorch): https://rfdetr.roboflow.com/latest/learn/export/
- RF-DETR TFLite experimental warning: https://github.com/roboflow/rf-detr/blob/develop/docs/exports/tflite.md

**Privacy:** no NOVA REF user video, frame, crop, embedding or evidence was sent to any external service. No dataset or model artifact was downloaded or added to the APK. No production inference path or verdict behavior was changed.
