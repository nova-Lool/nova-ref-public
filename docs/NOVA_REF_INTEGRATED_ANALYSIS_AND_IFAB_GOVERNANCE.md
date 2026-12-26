# NOVA REF — Integrated Analysis Quality & IFAB Governance Specification

Status: **RESEARCH IMPLEMENTATION SPECIFICATION — NOT A PRODUCTION DECISION ENGINE**
Revision: 1.0.0
Current ruleset baseline: IFAB Laws of the Game 2026/27, effective 2026-07-01.

## 1. Non-negotiable invariants

- All user match videos and every derivative (frames, crops, detections, tracks, embeddings, evidence clips and reports) remain on-device. No upload, remote inference, cloud AI, telemetry containing media or evidence, or remote fallback.
- The current detector remains observation-only until a replacement passes the same-device benchmark and licence review.
- Automated referee verdicts remain disabled until each incident class has its own validated evidence gate and independent test set.
- Never manufacture player identity, shirt number, event time, ball contact, field geometry, law citation or certainty.
- Never label an AI output as an official referee/VAR decision.
- Preserve application ID, signing identity, local data and current production fallback.

## 2. End-to-end pipeline

1. **Media intake:** validate container/codec, duration, dimensions, rotation, frame rate, timestamps, audio presence, corruption and file size. Keep original immutable; compute SHA-256.
2. **Quality assessment:** estimate blur, exposure, compression, camera motion, occlusion and visible pitch area. Produce per-segment quality, not one misleading whole-video score.
3. **Adaptive temporal sampling:** coarse scan to propose candidate intervals; dense local sampling around possible events; retain original presentation timestamps. Sampling gaps must be visible in the evidence record. Do not infer a precise contact instant between unobserved frames.
4. **Perception:** separate detectors for ball, players, goalkeepers, match officials and pitch landmarks. Each detection stores model/version, class, confidence, box/keypoints, timestamp and coordinate convention.
5. **Tracking:** associate objects across frames; preserve track confidence and identity-switch events; explicitly allow unknown/ambiguous identity. Ball tracking has its own small-object recall and occlusion gate.
6. **Geometry:** calibrate pitch/camera only when enough reliable landmarks exist. Store reprojection error, visible field coverage, camera-motion assumptions and uncertainty. No offside line if calibration/geometry fails.
7. **Event hypotheses:** identify candidate moments (ball played, contact, ball crosses line, hand/arm contact etc.) as hypotheses with evidence windows, not facts.
8. **Incident-specific rules:** evaluate only the criteria required for that incident type, against the selected IFAB edition and applicable competition rules.
9. **Counter-analysis:** seek evidence against the leading hypothesis; list alternative explanations and missing views.
10. **Decision gate:** return supported / contradicted / inconclusive / insufficient evidence. A positive verdict requires all mandatory evidence fields and all validation gates for that incident. Otherwise fail closed.
11. **Report and audit:** preserve source-video hash, local processing version, model hashes, sampling map, evidence references, law edition/article/section, source verification status, confidence components, limitations and timestamps.

## 3. Incident evidence gates (minimum; not a promise of automation)

| Incident | Required evidence before a legal assessment |
|---|---|
| Offside | Exact ball-played moment; relevant body parts; second-last opponent/ball positions; calibrated field geometry; active involvement criterion; phase of play. If any key geometry or moment is unobservable, return OFFSIDE_GEOMETRY_NOT_VERIFIABLE. |
| Handball | Ball/arm contact evidence; arm position and movement; body context; applicable Law 12 wording and relevant exceptions. A detector box alone is never enough. |
| Foul/challenge | Contact or attempted challenge; point of contact; action and intensity; player control/contest context; applicable Law 12 criteria. |
| Penalty | Foul gate plus location relative to penalty area, defending player/team, ball-in-play status and restart context. |
| Goal/no goal | Whole-ball crossing relative to goal line or reliable GLT evidence; prior attacking-phase incident checks; ball-in/out-of-play state. |
| DOGSO | Foul/handball context plus distance to goal, direction of play, likelihood of control, number/location of defenders and applicable law criteria. If geometry/player identity is uncertain, no categorical conclusion. |
| Violent conduct/serious foul play | Temporal sequence, action, contact/intensity where visible, opponent safety, and full contextual frames. A single still is insufficient. |
| Ball out | Whole-ball crossing of touchline/goal line; calibrated boundary; occlusion and perspective check. |

These gates are engineering requirements, not a replacement for the full IFAB text, referee training, or competition regulations.

## 4. Model and dataset governance

- Detector, tracker, pitch calibration, event model and rules engine are separately versioned and separately benchmarked.
- Each model record includes source URL, exact revision, artifact SHA-256, licence, model card, training data provenance, runtime/export chain, input/output contract and known limitations.
- Dataset admission requires rights-holder evidence for underlying footage, commercial ML training/evaluation, derivative-weight distribution, attribution, privacy/publicity rights, and match/source IDs.
- Split train/validation/test by match/source. Never randomly split adjacent frames from the same match across sets.
- No hosted inference service. No downloading or using candidate data currently marked HOLD.
- Synthetic fixtures test software plumbing only; never count toward real-world accuracy claims.

## 5. Benchmark and release gates

Report per class and per scenario: precision, recall, AP50/AP50:95 for object detection; ball recall by pixel-size/occlusion bucket; tracking IDF1/HOTA or documented alternatives; event timestamp error; event precision/recall; incident-level confusion matrix; false-positive and abstention rates; calibration/error bars and confidence intervals.

Stratify by camera angle, zoom, resolution, lighting, compression, crowd/background, occlusion, camera motion, pitch coverage and competition/source. Keep a locked match-disjoint test set not used for tuning.

On physical Android devices record cold start, p50/p95 latency, peak RAM, model size, thermal throttling, battery draw, crash rate, frame drops and airplane-mode network audit. Compare candidate and current detector on identical clips. Define product thresholds from device targets and safety review before the test; do not invent thresholds after seeing results.

A model is not approved merely because export succeeds or a synthetic test passes. Production integration requires rights clearance, reproducible export, correct output decoding, offline proof, benchmark acceptance, device testing, regression testing and explicit release review.

## 6. IFAB law-version registry and audit trail

Use `law_registry/ifab_laws_2026_27.json` as metadata-only registry.

Every law citation attached to a report must store:
- governing body = IFAB;
- edition and effective-from date;
- law number and exact section/subsection identifier;
- official IFAB source URL and language;
- publication/source-check date;
- source verification status and reviewer/tool version;
- optional SHA-256 of the exact downloaded official PDF, if lawfully retained locally;
- selected edition rationale (match date and any documented competition early-adoption rule).

### Version selection

- Select the edition effective on the match date, not the current date.
- Keep every edition immutable; add a new edition record rather than overwriting.
- If match date, effective date, or competition-specific early adoption cannot be verified, return UNVERIFIED_RULESET and do not produce a definitive legal assessment.
- The IFAB 2026/27 edition is effective 1 July 2026. IFAB states competitions already started before that date may delay implementation until competition end or implement announced changes earlier; record the competition's documented choice rather than assuming.
- English is authoritative if official-language wording diverges. IFAB lists an Arabic 2026/27 edition; use it as a display/reference translation and retain the English official wording as controlling for discrepancies.
- Laws 1–17 and section IDs in the registry are metadata only. Retrieve and verify the exact applicable text from IFAB for each legal review.

### Copyright-safe storage

IFAB's official booklet states it may not be reproduced or translated in whole or in part without IFAB permission. Therefore this implementation stores only law identifiers, section titles, edition metadata, official URLs, verification status and hashes. Do not scrape, bulk-copy, embed or translate the full law text into the app without written permission. Link to the official IFAB page/PDF. Do not use secondary law websites as legal sources.

### Required citation status values

- `SOURCE_INDEX_VERIFIED`: official IFAB document index lists this edition.
- `SOURCE_DOCUMENT_VERIFIED`: exact official document opened and its edition/language/effective date confirmed.
- `SECTION_VERIFIED`: exact section text checked against the official source for this case.
- `HASH_VERIFIED`: SHA-256 computed for the exact official source file retained lawfully.
- `UNVERIFIED`: required evidence absent or conflicting.
- `SUPERSEDED`: edition no longer governs the match date.

Never promote one status to another automatically. A page index check is not a full section review.

## 7. Licensing and IFAB limitations

The IFAB 2026/27 documents page lists English and Arabic editions. Its notes state English is authoritative where official-language wording diverges. The 2026/27 booklet says it may not be reproduced or translated in whole or in part without permission. Accordingly this repo does not contain IFAB law text or PDF binaries.

Official sources:
- https://www.theifab.com/documents/
- https://www.theifab.com/laws-of-the-game-documents/?language=all&year=2026/27
- https://downloads.theifab.com/downloads/laws-of-the-game-202627-double-pages?l=en
- https://www.theifab.com/laws/latest/notes-on-the-laws/

## 8. Implementation status

This document and metadata validator establish the research contract and guardrails. They do not implement a production Android pipeline, train a model, validate legal outcomes, or authorize automated verdicts. The app integration work must be done against the actual Android source and tested on devices; no production APK change is made by this research-only PR.
