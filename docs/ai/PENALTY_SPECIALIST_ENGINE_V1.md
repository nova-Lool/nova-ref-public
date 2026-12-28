# NOVA REF — Automated Penalty-Area Decision Engine v1

**Status: SPECIFICATION ONLY — NOT TRAINED, NOT VALIDATED, NOT ENABLED FOR VERDICTS**  
**Law basis:** primarily IFAB Laws 12 and 14, plus applicable restart/advantage provisions.  
**Privacy:** local inference only; user video and all derived evidence remain on device.

## Scope

Automatically discover possible penalty-area incidents without asking the user to select a foul, handball, player, frame, or location. The engine must distinguish:
- direct-free-kick offence by a defender inside their own penalty area;
- handball offence inside the penalty area;
- no offence / legal challenge;
- offence outside the penalty area (not a penalty);
- inconclusive or insufficient evidence.

A fall, appeal, ball contact, or presence inside the penalty area is not by itself evidence of a penalty.

## Required visual and temporal components

1. Penalty-area and goal-area line/landmark segmentation, with camera calibration and boundary uncertainty.
2. Player/goalkeeper instance segmentation, pose estimation, and continuous short-horizon tracking.
3. Ball tracking and ball-contact candidate localization with actual PTS.
4. Body-part interaction model for foot/leg/body/arm contact, with visibility and occlusion estimates.
5. Challenge-action classifier: tackle, trip, kick/attempt, push, charge, jump, strike, holding, and impeding with contact.
6. Fall simulation/continuity analysis as a supporting signal only; never infer a foul solely from a fall.
7. Hand/arm geometry and ball-contact sequence analysis, including arm boundary at bottom of armpit and body-movement context.
8. Event context reconstruction: ball in play, attacking/defending roles where supported, advantage, subsequent play, and restart context.
9. Spatial classifier for whether the offence location is inside, on, or outside the penalty-area boundary, including uncertainty.
10. Independent Law 12/14 evidence evaluator and abstention gate.

## Penalty-specific decision contract

The engine must establish all applicable elements before supporting a penalty:
- the ball was in play when the offence occurred;
- the alleged offence is an offence punishable by a direct free kick or a relevant handball offence;
- the action and contact/non-contact criteria match the applicable law;
- the location of the offence, not merely the player's later position or where they fell, is inside the defending team's penalty area;
- the event is not a lawful challenge or a non-offence;
- video coverage and timing support the sequence, with no unresolved replay/cut or missing critical frames.

For handball, not every hand/arm contact is an offence. The model must evaluate deliberate movement toward the ball and whether the arm position makes the body unnaturally bigger in the context of the player's movement, plus the relevant scoring/goal consequence rules. Do not use a simple hand-ball proximity score as a legal decision.

## Output

Return a structured evidence packet with:
- candidate event time range and actual PTS;
- contact/action sequence and visibility;
- penalty-area boundary estimate and uncertainty;
- relevant player/ball track IDs (anonymous);
- detected action hypotheses and calibrated confidence;
- Law 12/14 elements individually supported, contradicted, or unknown;
- source/frame hashes and model versions;
- result state and explicit missing evidence.

Use `SUPPORTED` only after validated model and legal gates pass. Use `NOT_SUPPORTED` only when the required sequence is sufficiently visible and a tested offence criterion is not met. Use `INCONCLUSIVE` for competing interpretations; use `INSUFFICIENT_EVIDENCE` for missing/occluded critical evidence; use `REFEREE_MODEL_NOT_VALIDATED` until validation passes.

## Validation

Build a rights-cleared dataset with independent event and boundary annotations. Split by match. Include legal tackles, shoulder-to-shoulder challenges, incidental contact, dives/simulation, missed contact, contact outside the area followed by a fall inside, handball with arms in natural/unnatural positions, deflections, screened views, and different camera angles. Report confusion matrices per incident subtype, false penalty rate, false-negative rate, calibration, selective risk/coverage, and subgroup performance with confidence intervals. No release on aggregate accuracy alone.
