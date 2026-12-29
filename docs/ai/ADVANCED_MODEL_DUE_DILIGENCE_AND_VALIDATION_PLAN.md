# NOVA REF — Advanced Model Due Diligence & Validation Plan

**Reviewed:** 2026-12-29  
**Status:** research and engineering plan; no referee model admitted.  
**Privacy invariant:** all user video, frames, crops, embeddings, tracks, and derived evidence remain on-device. No cloud inference or remote evaluation.

## 1. Executive decision

Do not select a single end-to-end "referee AI" from a model catalogue. Build and validate a modular evidence pipeline. Keep the automated referee verdict gate closed until each incident-specific capability passes rights, task-fit, runtime, and independent-validation gates.

The current generic EfficientDet-Lite0 COCO model can only provide generic object observations (for example, person and sports ball). A successful model-load or synthetic-fixture test proves runtime wiring, not football-domain accuracy.

## 2. Critical rights finding: SoccerNet

The official SoccerNet FAQ states that its datasets are intended for research and are not intended for commercial purposes. The FAQ also says individual algorithms have their own licenses. The official data page explains that some datasets containing protected video are gated and require a SoccerNet NDA. The current SoccerNet Raw HQ dataset card further states that NDA access is research/non-commercial and does not grant copyright or other IP rights.

Consequences:
- Do not use SoccerNet media, annotations, derived representations, or trained weights in a commercial NOVA REF training/evaluation/release pipeline unless the exact intended use is separately authorized in writing by the relevant rights holders.
- Do not accept an NDA or request gated access as a workaround for product rights.
- Public repository visibility or a public download flag is not a commercial-use grant.
- Treat SoccerNet as literature/benchmark-protocol reference only for the current product path. Any academic-only experiment must remain separate and must not contribute assets to the product without a new rights review.
- SN-MVFouls-2025 is explicitly gated and requests acceptance of an NDA. Do not download it.
- SN-PCBAS-2026 requests access and NDA approval and lists a very large dataset. Do not request or download it.
- Re-check each dataset's current card, exact revision, NDA, and terms before any future access.

Sources:
- https://www.soccer-net.org/faq
- https://www.soccer-net.org/data
- https://huggingface.co/datasets/SoccerNet/SoccerNet_raw_HQ
- https://huggingface.co/datasets/SoccerNet/SN-MVFouls-2025
- https://huggingface.co/datasets/SoccerNet/SN-PCBAS-2026
- https://github.com/SoccerNet/SoccerNet

## 3. Candidate decisions

### Newly identified best candidate for engineering benchmarks: SoccerTrack v2

The upstream project separates MIT source code from CC BY 4.0 dataset files, with attribution required. The live Hugging Face card identifies release v1.2, 934 minutes across 10 university-level amateur matches, and 145 GB total size. Importantly, Hugging Face currently requires authenticated acceptance to share account information before file access. Do not accept this condition on the user's behalf or bypass it. The MOT component is a curated 4-minute-per-match subset; GSR and BAS align to v1.2 video frames. Auxiliary ball tracks are interpolated between event anchors and are not independent per-frame ground truth. Use only after access authorization, immutable revision pinning, and metadata/checksum audit; prefer the smallest MOT subset for the first component benchmark. This is not a referee-decision dataset: labels do not establish offside, foul, handball, penalty, DOGSO, or legal adjudication. Panoramic amateur camera domain differs materially from broadcast/phone clips. Never claim referee accuracy.

References:
- https://github.com/AtomScott/SoccerTrack-v2
- https://github.com/AtomScott/SoccerTrack-v2/blob/main/LICENSE
- https://github.com/AtomScott/SoccerTrack-v2/blob/main/LICENSE-DATA
- https://atomscott.github.io/SoccerTrack-v2/
- https://huggingface.co/datasets/atomscott/soccertrack-v2
- Detailed audit: docs/ai/SOCCERTRACK_V2_DATASET_AUDIT.md

| Candidate | What it can help with | Verified signal | Decision |
|---|---|---|---|
| SoccerNet tracking/calibration/action spotting/MVFouls/BAS | Research benchmarks, labels, task definitions | Dataset access and terms vary; SoccerNet FAQ says data is not for commercial use; some resources require NDA | Do not use as product training/evaluation data under current rights posture |
| MMPose | Human keypoint/pose estimation | MMPose source code is Apache-2.0; repository supports general human pose tasks | Conditional research candidate only. Exact checkpoint, training data, export/runtime license and task fit remain unverified |
| Ultralytics YOLO | Detection/tracking baseline | Official licensing page states AGPL-3.0 default with Enterprise option | Excluded from current product path absent explicit licensing decision |
| Roboflow football-players-detection listing | Small football-object detection experiment | Listing advertises a 372-image dataset and CC BY 4.0 | Not admitted: verify image provenance, exact version, annotation quality, checkpoint/architecture rights, and mobile export rights |
| Existing EfficientDet-Lite0 COCO | Generic person/ball observations | Already pinned in repository and offline runtime smoke path | Observation-only; never a referee verdict |

MMPose license reference: https://github.com/open-mmlab/mmpose/blob/main/LICENSE  
MMPose capabilities: https://github.com/open-mmlab/mmpose  
Ultralytics license: https://www.ultralytics.com/license  
Roboflow candidate listing: https://universe.roboflow.com/new-workspace-rscdq/football-players-detection-3zvbc-bvjwz

## 4. Required model-by-model artifact audit

No candidate may proceed based only on a model name or repository README. Record all fields:

1. Upstream organization/repository and immutable commit or model revision.
2. Exact checkpoint file URL, byte size, SHA-256, and publication date.
3. Architecture, input tensor shape, color order, normalization, resize/letterbox rules, output tensor schema, label map, and post-processing.
4. Separate license/terms for source code, checkpoint weights, training data, evaluation data, and any conversion/runtime dependencies.
5. Commercial use, redistribution, derivative-work, app-bundling, attribution, and notice obligations.
6. Training-data provenance and known geographic/camera/competition bias.
7. Export path (for example TFLite/ONNX only where officially supported), numerical parity checks, quantization impact, and deterministic test fixtures.
8. Android ABI/runtime compatibility, model size, cold start, per-frame latency, peak RAM, thermal throttling, and battery impact on physical devices.
9. Failure modes: occlusion, tiny/distant ball, camera cuts, motion blur, compression, unusual kits, goalkeeper overlap, referee confusion, and off-screen events.
10. Admission decision, reviewer, date, evidence links, and explicit unsupported tasks.

Unknown or non-commercial rights mean reject for product use. Never deserialize untrusted pickle checkpoints in production.

## 5. Modular football-evidence pipeline

Keep the stages separate so a weak upstream component cannot silently create a legal conclusion:

A. Video intake and integrity
- Decode locally, preserve presentation timestamps and rotation metadata.
- Compute SHA-256 and maintain a versioned local evidence manifest.
- Detect corrupt/truncated streams and unsupported codecs.
- Never upload media, frames, embeddings, or model inputs.

B. Perception observations
- Player/person detection.
- Ball detection with explicit small-object and occlusion uncertainty.
- Referee/goalkeeper role only if visually supported; do not infer identities or shirt numbers.
- Preserve confidence and frame/time provenance.

C. Temporal continuity
- Track identity association only within the clip; expose track fragmentation and ID switches.
- Detect camera cuts and reset/reconcile tracks safely.
- Distinguish observed positions from interpolated or predicted positions.

D. Pitch and camera geometry
- Detect pitch landmarks/lines and estimate calibration only when enough reliable landmarks are visible.
- Quantify reprojection error and uncertainty.
- Do not draw offside lines from an uncalibrated single frame.

E. Ball-play moment
- Identify a candidate interval, not a falsely precise timestamp.
- Require visual evidence of the relevant touch/play and report temporal uncertainty.
- If the moment cannot be observed, abstain.

F. Incident-specific recognition
- Train/evaluate separate models for foul/contact, handball, penalty, DOGSO, violent conduct, goal-line crossing, ball out, and offside evidence.
- Event spotting labels alone are not adjudicated decisions.
- For offside, require the ball-play moment, second-last-opponent context, relevant playable body parts, calibrated geometry, and uncertainty bounds.

G. Law mapping and report
- Map evidence to the applicable IFAB law edition only after perception is complete.
- Keep factual observations, interpretations, alternative explanations, and law references separate.
- If evidence is incomplete or contradictory, return an abstention status.

## 6. Evaluation design

### Dataset rights and annotation
- Use only independently rights-cleared footage for the exact intended evaluation/training use.
- Prefer licensed, commissioned, or user-owned footage with documented permission; user clips must remain local and must not be silently added to a central dataset.
- Split strictly by match/source recording, never random adjacent frames.
- At least two qualified annotators independently label each incident; disagreements require adjudication.
- Preserve interval labels and uncertainty rather than forcing a single timestamp where the event is not observable.

### Metrics (report per class and camera/quality stratum)
- Detection: precision, recall, AP at declared IoU thresholds, small-object recall.
- Tracking: HOTA/IDF1/association errors and track fragmentation.
- Ball: localization error in pixels/normalized coordinates, recall under occlusion, contact-moment interval error.
- Calibration: landmark reprojection error and field-plane mapping uncertainty.
- Event classification: per-class precision/recall/F1, confusion matrix, false-positive/false-negative review.
- Calibration and safety: reliability diagrams, expected calibration error, coverage-versus-selective-risk, abstention reason rates.
- Always publish sample counts and confidence intervals. Never hide a weak class in an aggregate score.

### Split and leakage controls
- Match-disjoint TRAIN/VALIDATION/TEST splits.
- Near-duplicate and broadcast replay detection across splits.
- Freeze thresholds before opening the held-out test set.
- Report performance on unseen camera angles, resolutions, frame rates, and compression levels.

### Stress tests
- Low light, motion blur, heavy compression, camera shake, zoom/pan, cuts/replays, partial field visibility, crowded penalty area, occlusion, tiny ball, frame-rate drops, variable frame timing, and missing audio.
- Negative and ambiguous examples are mandatory.
- Synthetic fixtures validate decoder/runtime/abstention only; never count as football accuracy evidence.

## 7. Android offline performance gate

Measure on at least one low/mid-range supported physical Android device and one stronger device:
- APK/AAB packaged model hashes and ABI contents.
- Airplane-mode inference and packet capture/network instrumentation showing zero analysis-related outbound traffic.
- Cold-start and warm-start.
- Decode time, inference latency per sampled frame, total clip processing time.
- Peak Java/native memory, model memory, battery drain, temperature and throttling.
- Long clips, rotation, variable frame rate, and repeated analysis.
- Graceful cancellation, cleanup, retry, and no leaked frame buffers.

Do not promise real-time or unlimited-length processing until measurements support it. Batch/adaptive sampling must preserve timestamps and explicitly disclose sampling gaps.

## 8. Incident release matrix

| Incident | Minimum required validated evidence | Current NOVA REF status |
|---|---|---|
| Offside | Ball-play moment, calibrated pitch geometry, second-last opponent, playable body parts, uncertainty | BLOCKED — OFFSIDE_GEOMETRY_NOT_VERIFIABLE |
| Foul / penalty / handball | Temporal interaction model, contact/arm evidence, context, calibrated abstention | BLOCKED — REFEREE_MODEL_NOT_VALIDATED |
| DOGSO / violent conduct | Temporal event model plus law-specific contextual evidence | BLOCKED — REFEREE_MODEL_NOT_VALIDATED |
| Goal / ball out | Ball trajectory and boundary/line-crossing evidence with perspective and occlusion handling | BLOCKED — REFEREE_MODEL_NOT_VALIDATED |
| Generic person/ball detection | Validated detector scope and confidence | Observation-only; no legal conclusion |

## 9. Immediate execution order

1. Keep PR #74 documentation-only until its CI completes.
2. Pin and audit SoccerTrack v2's immutable dataset revision, file manifest, checksums, schema, and attribution before any download; if approved, use it only for MOT/GSR/BAS component benchmarks.
3. Correct the candidate register to explicitly mark SoccerNet data as research/non-commercial and NDA-controlled where applicable.
4. Add automated checks for documentation links and privacy/model admission invariants where practical.
5. Build a local benchmark harness around the existing pinned generic model; label outputs as observations only.
6. Search for alternative datasets/models only where code, weights, training data and evaluation rights all permit the intended product use.
7. Do not download or bundle any uncertain asset.
8. Do not change the fail-closed referee decision gate.
9. Do not publish a production APK based on CI alone; require signing/upgrade verification and physical-device testing.

## 10. Current conclusion

**NO REFEREE MODEL ADMITTED. NO AUTOMATED REFEREE VERDICT.**

The strongest defensible path is a modular, local-only evidence system with per-task validation and calibrated abstention. The immediate blocker is not merely model architecture: it is the absence of a rights-cleared, representative, adjudicated football dataset and a specialist model independently validated for each incident class.


## 11. SoccerTrack v2 access update — 2026-12-29

The account holder reports Hugging Face now displays an explicit access-granted message for SoccerTrack v2 and the v1.2 dataset card. The user-side gate is cleared. This does not complete immutable code-commit pinning, dataset file-manifest inspection, checksum verification, or subset selection. Proceed metadata-first and do not fetch the full 145 GB dataset. Any limited component benchmark must remain offline, outside the app repository, attributed under CC BY 4.0, and restricted to MOT/GSR/BAS engineering metrics. It cannot validate referee decisions or change the fail-closed verdict gate.