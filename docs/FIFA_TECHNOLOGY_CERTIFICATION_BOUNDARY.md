# NOVA REF — FIFA Certification Boundary and Model Validation Plan

Status: engineering and research guidance only. This document does not certify NOVA REF, approve a model, or authorize referee verdicts.

Review date: 2026-12-29.

## 1. Certification is not a model-card label

A model being described as football-specific, trained with referee annotations, open source, or accurate in a paper does not make NOVA REF FIFA-certified or IFAB-approved.

FIFA operates distinct quality programmes for VAR technology and virtual offside-line technology. Certification applies to a defined technology/system and its tested operating configuration, not to a generic AI checkpoint in isolation. Providers must follow the relevant application process and independent testing requirements. NOVA REF must not use phrases such as “FIFA approved”, “IFAB certified”, “official referee AI”, or “certified decision” unless the exact product/system has obtained the relevant written authorization.

Official references:
- FIFA Quality Programme for VAR Technology: https://quality.fifa.com/innovation/standards/video-assistant-referee/fifa-quality-programme-for-var
- FIFA Quality Programme for Offside Technology: https://inside.fifa.com/innovation/standards/virtual-offside-lines/fifa-quality-programme-for-virtual-offside-lines
- FIFA VOL testing process: https://football-technology.fifa.com/innovation/standards/virtual-offside-lines/vol-testing-process
- FIFA Semi-Automated Offside Technology overview: https://inside.fifa.com/innovation/innovating-the-game/semi-automated-offside-technology

## 2. Consequences for NOVA REF

FIFA describes offside technology testing that addresses field topography, camera-angle distortion, player occlusion, and tracking relevant body parts. Its VOL testing process uses separate 2D and 3D test blocks at two stadiums. FIFA's SAOT description uses dedicated stadium cameras, high-frequency tracking, multiple body landmarks, and ball data.

A single uploaded phone/broadcast clip does not automatically provide those sensors, synchronized views, calibrated field geometry, or measurement guarantees. NOVA REF must therefore:
- treat single-video offside geometry as unsupported unless the exact camera/domain has passed an independently validated calibration protocol;
- never draw or publish an authoritative offside line from uncalibrated pixels;
- return OFFSIDE_GEOMETRY_NOT_VERIFIABLE when calibration, body visibility, ball-play time, or uncertainty is insufficient;
- describe any future output as decision-support/research unless the product has obtained applicable certification and authorization.

## 3. Research model status

X-VARS is a relevant research reference for referee-oriented video understanding. Its publication describes a multimodal video-language model and the SoccerNet-XFoul collection, with more than 22,000 video-question-answer examples annotated by experienced referees. This is research evidence, not proof of Android suitability, redistribution rights, commercial training rights, or FIFA certification.

The X-VARS project notes that access to its video clips requires an NDA/password. Do not download, redistribute, train on, or package those clips or derived artifacts until the exact dataset agreement expressly permits the intended activity.

References:
- X-VARS repository: https://github.com/heldJan/X-VARS
- X-VARS paper: https://doi.org/10.48550/arXiv.2404.06332

## 4. Required workstream before any specialist model is enabled

1. Rights-cleared data: obtain written permission covering local research, model training, evaluation, derived weights, redistribution/bundling, and retention. Keep match/source-level provenance.
2. Expert labels: use at least two qualified football-refereeing annotators per case, preserve disagreement, and document adjudication. Annotate observable facts separately from legal interpretation.
3. Task-specific models: evaluate perception, tracking, temporal event localization, and incident-specific evidence separately. Do not treat object detection as foul/handball/offside recognition.
4. Leakage-safe splits: split by match and source recording, not adjacent frames. Freeze a locked test set and preregister thresholds.
5. Independent metrics: publish per-incident precision/recall/F1, confusion matrices, localization/timing error, calibration, confidence intervals, abstention coverage/selective risk, and failure examples.
6. On-device proof: verify artifact provenance and checksum, conversion parity, offline inference, Android latency, peak memory, thermal/battery impact, and long-video stability on physical supported devices.
7. Release gate: require an independent review and a documented supported/unsupported incident matrix. Keep all user video and derived evidence on-device.

## 5. Current product rule

Until every applicable gate is passed, the generic COCO/MediaPipe detector remains observation-only. No automated referee verdict may be emitted. A successful build, model-load smoke test, synthetic fixture, research paper result, or UI label is not a validation result.

The existing REFEREE_MODEL_NOT_VALIDATED, INSUFFICIENT_EVIDENCE, and OFFSIDE_GEOMETRY_NOT_VERIFIABLE states remain mandatory fail-closed outcomes.