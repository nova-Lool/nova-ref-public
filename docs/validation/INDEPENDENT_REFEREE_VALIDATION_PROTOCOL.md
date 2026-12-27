# NOVA REF — Independent Referee Validation Protocol

**Status:** proposed validation protocol; not evidence that a referee-grade model exists or has passed validation.
**Scope:** local-only video processing and independent evaluation of future incident-analysis models.
**Authority:** IFAB Laws of the Game edition applicable to the match, competition regulations where relevant, and documented expert adjudication.

## 1. Non-negotiable safety and privacy rules

- Keep source video, decoded frames, crops, tracks, annotations, model inputs/outputs and reports on the device. No video, frame, crop, embedding, track or derived evidence may be uploaded to Supabase, Gemini, analytics, crash-reporting or any third-party service.
- Use a dataset or model only when its licence and provenance permit the intended local use. Do not download or redistribute broadcast footage without rights.
- Generic COCO detections (person / sports ball) are observations only. They are not evidence of a foul, handball, offside, penalty, goal, DOGSO or disciplinary outcome.
- Never convert missing, occluded, blurred, out-of-frame or geometrically unverifiable evidence into a confident decision.
- The app is decision-support / educational analysis, not an official referee, VAR system or match decision.
- Preserve an auditable record: source SHA-256, frame SHA-256, PTS/timebase, decoder version, model/version, law edition, test-set version, annotation provenance and all abstention reasons.

## 2. Independent gold-standard case set

Build a versioned, locally stored evaluation set with legally usable footage. Split by match, not by adjacent clips, to prevent leakage between training, validation and blind test sets.

Each case must contain:
- Stable case ID; source hash; rights/provenance; competition and match date only when verified.
- Incident family: offside, foul/challenge, handball, penalty, goal/no-goal, violent conduct, DOGSO, ball in/out, mistaken identity or another explicitly defined category.
- Full-speed context before and after the incident; exact source PTS/timebase; available camera angles; known limitations.
- Separate factual observations and legal interpretation. Do not mix the two.
- Applicable IFAB edition and exact Law / protocol section, plus competition-specific rule where applicable.
- Annotation status: CONSENSUS, DISPUTED, INSUFFICIENT_VIDEO or NOT_APPLICABLE.
- A sealed blind-test partition inaccessible to model development and threshold tuning.

Do not treat a public action-spotting or tracking dataset as a referee-decision gold standard. Such datasets can support detection/tracking tests only unless they provide validated referee labels and usage rights.

## 3. Offline benchmark creation only — never an in-app human workflow

**Absolute product requirement:** the shipped NOVA REF app must not ask a human to classify an incident, select frames, draw lines, identify players, enter a Law, judge contact, approve/reject an interpretation, adjudicate disagreement, or edit a referee decision. After the user's ordinary video upload and normal app operation, every analysis stage runs automatically on-device. The app must not wait for a human referee review or use a human decision as an input to the incident result.

The following expert-review procedure is permitted only outside the product, during research and benchmark preparation, to establish independent reference labels against which a model can be tested. It is not part of the user's workflow and must never be invoked for a live uploaded case:
1. At least three qualified reviewers assess it independently, blinded to model output and to each other's decisions.
2. Each reviewer records the original decision if known, factual observations, incident category, technical decision, disciplinary decision where relevant, confidence, evidence timestamps, viewing speed/angle and applicable Law.
3. Reviewers first view normal speed with context. Slow motion is used for factual matters such as position or contact; normal speed remains essential for assessing intensity and some handball considerations, consistent with the IFAB VAR protocol.
4. Calculate raw agreement and an appropriate chance-corrected statistic (Cohen's kappa for two reviewers; Fleiss' kappa or Krippendorff's alpha for multiple reviewers, selected according to label type and missing data).
5. Disagreements go to a separately documented adjudication round. Preserve the original disagreement; never erase borderline cases.
6. Cases without defensible consensus remain DISPUTED or INSUFFICIENT_VIDEO and are evaluated as abstention cases, not forced into a majority-derived “truth”.

Reviewer qualifications, experience, conflicts of interest, protocol version and review date must be recorded. Do not represent reviewers as official IFAB/FIFA certified unless verified.

## 4. Evaluation layers and metrics

### A. Video/decoder integrity
- MP4, MOV and WebM compatibility by actual codec/profile, resolution, frame rate and rotation metadata.
- Monotonic presentation timestamps, correct timebase conversion, frame ordering, duration agreement and duplicate/missing-frame detection.
- Decode completion, bounded memory, cancellation, restart/resume, cleanup, corrupt/truncated files and low-storage behavior.
- Verify persisted frame hashes before reuse; verify source hash remains unchanged.
- Fail closed: partial decode must never be reported as a complete analysis.

### B. Detection and tracking
- Person and ball precision, recall, F1 and per-class confusion matrix.
- Bounding-box IoU; track identity switches, fragmentation, IDF1 and HOTA where ground-truth tracks exist.
- Report ball-specific performance separately; the ball's small size, blur and occlusion make generic object detection particularly fragile.
- Stratify by camera angle, distance, lighting, occlusion, crowding, motion blur and resolution.
- A sparse sample of frames is not exhaustive event coverage. Report temporal sampling gaps and never claim every incident was checked.

### C. Incident spotting
- Event-level precision/recall/F1 with a predeclared temporal tolerance.
- Event timestamp error (median and 95th percentile), missed-event rate and false alarms per video-minute.
- Per-category results and difficult-case results; no single aggregate score may hide a weak category.

### D. Referee decision support
- Exact-match agreement with adjudicated expert labels, per-category sensitivity/specificity and confusion matrices.
- Macro-F1 and balanced accuracy for imbalanced incident categories.
- Calibration (Brier score / reliability diagram) only when the model emits meaningful probabilities.
- Coverage-versus-risk: measure accuracy on decided cases and the percentage safely abstained.
- Critical false-positive / false-negative analysis for penalties, goals, direct red cards and offside.
- Compare model-to-expert agreement with expert-to-expert agreement; do not call agreement “accuracy” where the reference is disputed.

## 5. Required adversarial and negative tests

Include:
- No incident; legal shoulder-to-shoulder contact; incidental contact; simulation; obstruction; accidental hand contact; deliberate handball; arm/body enlargement; ball deflection.
- Clear and borderline offside geometry, occluded second-last opponent, uncertain body part, uncertain deliberate play/deflection and missing frame at the relevant moment.
- Ball partially hidden, behind players, motion-blurred, out of frame or near a touchline/goal line without a calibrated view.
- Foul intensity judged at normal speed versus slow motion; multiple plausible camera angles.
- Reversed, duplicated, dropped, timestamp-shifted and variable-frame-rate frames.
- Corrupt media, unsupported codec, rotation mismatch, interrupted decode, low storage, app process death and resumed job.
- Prompt/model perturbations and repeated runs to detect unstable conclusions.
- Cases where experts disagree; the correct system behavior is to preserve disagreement or abstain, not invent certainty.

## 6. Law and temporal correctness

- Use official IFAB material from theifab.com only for Laws and VAR protocol.
- Select the edition applicable to the match date and competition; do not silently apply the current edition to historical footage.
- Store edition, effective date, law number, section, source URL, retrieval date and verification status.
- Treat the 2026/27 edition as effective from 1 July 2026; verify the official text before enabling any rule-specific logic.
- Separate factual findings (e.g. contact point, player position) from subjective interpretation (e.g. intensity, deliberate action, handball considerations).
- Do not claim the app performs an official VAR review. IFAB's protocol reserves the final match decision to the referee and limits VAR use to its defined framework.

## 7. Proposed release gates (project policy; not universal scientific standards)

These are conservative proposed gates and must be approved by the independent referee panel before use:
- 100% pass of privacy, provenance, hash-integrity, fail-closed and deterministic contract tests.
- No unsupported verdict in any insufficient-evidence or disputed golden case.
- No category may be enabled for user-facing decision support until its blind test, subgroup results, confidence calibration and expert review are published internally.
- Target inter-reviewer agreement of at least 0.80 on a category before treating its adjudicated labels as a stable benchmark; report the statistic and confidence interval, not just the point estimate.
- Establish category-specific minimum sample sizes and confidence intervals before testing; do not infer high accuracy from a small convenience sample.
- Any critical regression, privacy violation, fabricated law citation or false confident verdict on a known abstention case blocks release.
- A passing CI workflow proves software checks only. It does not prove codec compatibility on physical devices, referee validity, model accuracy or official approval.

## 8. Automatic local evaluation pipeline

When implemented, the on-device test runner should:
1. Discover only locally registered, rights-cleared test cases.
2. Verify hashes and manifest schema before processing.
3. Run decoder, detector, tracker and incident modules as separate stages.
4. Record exact software/model/law versions and deterministic seeds where applicable.
5. Compare predictions with the sealed local labels only in the evaluation build.
6. Generate a local engineering report with per-category metrics, uncertainty, failure examples, benchmark agreement and abstention coverage. This is an automated test report, not a human review queue.
7. Block promotion when a gate fails; retain raw failures for audit.
8. Never upload videos, frames, labels, predictions or derived features.

## 9. Product interaction boundary

The only required user input for an incident-analysis run is selecting/uploading the video and ordinary app actions (such as starting, cancelling or viewing the run). Do not add in-app referee panels, manual incident forms, human approval gates, expert chat, manual evidence marking or user-entered verdicts. If a model cannot support a defensible conclusion, the app automatically returns the appropriate inconclusive / insufficient-evidence status with the reason; it does not ask a person to decide.

Offline benchmark reviewers are a research and quality-assurance mechanism only. Their labels are sealed test references and are never injected into the live analysis of a user's video.

## 10. Current NOVA REF capability boundary

The current generic EfficientDet-Lite0 / COCO path can detect generic people and sports-ball objects. It is not a validated football referee model and cannot substantiate an offside, foul, handball, penalty, goal, DOGSO or card decision. This protocol defines the evidence required before any such category can be enabled; it does not claim those capabilities are already implemented.

## 11. Research basis

- IFAB, Video Assistant Referee (VAR) protocol: https://www.theifab.com/laws/latest/video-assistant-referee-var-protocol/
- IFAB, 2025/26 VAR protocol (edition-specific historical reference): https://www.theifab.com/laws/2025-26/video-assistant-referee-var-protocol/
- Kayhan et al. (2024), Development of a video-based test for assessing decision-making proficiency in football referees, DOI: https://doi.org/10.1177/17543371241277017
- Pizzera et al. (2022), The video review system in association football: Implementation and effectiveness for match officials and referee education.
- Kittel et al. (2019), Video-based testing in sporting officials: A systematic review, DOI: https://doi.org/10.1016/j.psychsport.2019.03.013
- SoccerNet-Tracking (CVPR Workshops 2022), for object tracking benchmark design only; it is not a referee-decision gold standard.
- Research on visual search in foul-play situations used three independent experienced ex-FIFA referees and retained only unanimous-consensus clips, illustrating the need to preserve and separately report disputed cases.

Research findings are design inputs, not proof that NOVA REF has achieved the reported performance.


## 12. Professional automated result presentation

Every completed user run must produce a structured, readable report automatically. The report is generated from on-device evidence and must not require a human to complete, approve or edit it.

### A. Result header
- Incident label, only when the system has sufficient evidence to classify it.
- Outcome state: SUPPORTED, NOT_SUPPORTED, INCONCLUSIVE or INSUFFICIENT_EVIDENCE. Use OFFSIDE_GEOMETRY_NOT_VERIFIABLE when offside geometry cannot be established reliably.
- A plain-language conclusion in Arabic or English according to the app language.
- A clear notice: automated technical analysis; not an official match or VAR decision.
- Confidence must be calibrated on a validated, category-specific test set. Until calibration is demonstrated, show “confidence not validated” rather than a fabricated percentage or decorative confidence meter.

### B. Evidence timeline
- Ordered incident timeline using original media PTS/timebase, not guessed wall-clock timestamps.
- Key moments with frame references and local evidence thumbnails.
- Distinguish directly observed facts from model inferences and legal interpretation.
- Show relevant context before and after the event. Mark missing, blurred, occluded or unsampled intervals.
- Never draw offside lines, contact points, ball trajectories or player identities unless the underlying geometry/track has passed its own validation gate.

### C. Technical analysis
- What was detected and tracked, with per-observation reliability and known limitations.
- Relevant spatial/temporal relationships only when measurable and validated.
- Alternative plausible interpretations when evidence supports more than one explanation.
- Explicit reasons for any uncertainty, missed detection or abstention.

### D. Law analysis
- Applicable IFAB edition and effective date, Law number and exact section.
- Source link and source-verification state.
- Explain the rule elements and map each element to the observed evidence.
- Separate factual observations from subjective elements and avoid inventing law text or competition rules.
- If the match date/competition rule is unknown, disclose the limitation and do not silently select an edition.

### E. Decision rationale and limitations
- Explain why the selected outcome follows from the evidence and applicable law.
- List evidence supporting and evidence contradicting the outcome.
- List unavailable views, sampling gaps, occlusions, uncertain geometry, codec/decoder warnings and model-scope restrictions.
- If decisive evidence is missing, return an abstention state with a concise reason; do not force a yes/no answer.

### F. Audit and export
- Case reference, source SHA-256, frame hashes, decoder/model versions, analysis timestamp, law edition and report schema version.
- Local-only PDF export and local history; no network upload of video, frames, report evidence or derived features.
- Reproducible summary of analysis stages and any failed validation gates.
- The report must clearly distinguish “analysis completed” from “decision validated”. A completed scan is not proof of a correct decision.

### G. Suggested report layout
1. Decision summary and status.
2. Incident identification and media integrity.
3. Evidence timeline and key frames.
4. Technical findings.
5. Applicable Law and rule-element mapping.
6. Rationale and alternative interpretations.
7. Confidence/calibration disclosure.
8. Limitations and abstention reason, if any.
9. Audit fingerprint, model/version and sources.

The same structured report schema should power the in-app result screen, saved history and PDF export so these surfaces cannot contradict one another.