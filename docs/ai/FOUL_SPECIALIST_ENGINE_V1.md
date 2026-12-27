# NOVA REF — Automated Foul and Misconduct Specialist Engine v1

**Status: SPECIFICATION ONLY — NOT TRAINED, NOT VALIDATED, NOT ENABLED FOR VERDICTS**  
**Law basis:** primarily IFAB Law 12, with relevant restart and disciplinary provisions.  
**Privacy:** all inference and evidence remain local to the user's device.

## Automatic scope

Discover and classify candidate challenges and misconduct without manual incident selection. Required event families:
- charging, jumping at, kicking/attempting to kick, pushing, striking/attempting to strike;
- tackles/challenges and trips/attempts to trip;
- holding and impeding with contact;
- dangerous play and impeding without contact (indirect-free-kick categories);
- handball as a linked but separately validated specialist;
- reckless/excessive-force and serious-foul-play candidate indicators;
- violent conduct candidate indicators, with context and evidence sufficiency.

## Required model components

- high-recall player instance segmentation and pose estimation;
- continuous temporal tracking with camera-motion compensation and identity-switch diagnostics;
- body-part contact and relative-motion estimation with uncertainty;
- action recognition over a temporal window before, during, and after the challenge;
- ball trajectory and playability context;
- player movement, direction, speed, balance, and challenge trajectory estimation;
- contact location and sequence reconstruction;
- severity/context classifier calibrated to the supported camera domain;
- separate Law 12 rule-evidence layer.

A single still frame or bounding-box overlap cannot establish contact, intent, carelessness, recklessness, or excessive force. A fall animation or player reaction must not be used as a proxy for a foul.

## Required legal evidence dimensions

The engine must separately assess:
- whether the ball was in play;
- what action occurred and whether it was directed against an opponent;
- whether contact occurred where the law requires it;
- whether the action was careless, reckless, or used excessive force;
- whether the action endangered the opponent's safety;
- whether the event is instead a legal challenge, incidental contact, or non-offence;
- whether the correct restart is direct or indirect free kick;
- whether disciplinary consequences are supported by the applicable Law 12 criteria.

Do not infer intent from facial expression, nationality, team identity, reputation, shirt number, or commentary/audio. Do not infer a player's identity.

## Output contract

Store the event time range and actual PTS; involved anonymous tracklets; action hypotheses; contact/body-part evidence; visibility/occlusion; movement and severity measurements; each legal element as supported/contradicted/unknown; hashes; model/ruleset versions; confidence calibration; and abstention reasons.

Use `SUPPORTED` or `NOT_SUPPORTED` only after the validated model, sufficient context, and law gates pass. Use `INCONCLUSIVE` when the action/severity evidence supports competing interpretations. Use `INSUFFICIENT_EVIDENCE` when the contact/action sequence is obscured or incomplete. Use `REFEREE_MODEL_NOT_VALIDATED` until specialist validation passes.

## Validation dataset

Include controlled and match footage with lawful tackles, clean ball-first challenges, careless contact, reckless challenges, excessive force, late tackles, trips, pushes, charges, holding, incidental collisions, simulation, dangerous play, off-ball violent conduct, partial occlusion, camera cuts, replay footage, slow motion, and variable frame rates. Labels must distinguish observed action, contact, severity, and legal outcome; never collapse them into one binary tag.

Require independent double annotation, match-separated splits, locked test data, documented rights, inter-annotator agreement, per-class precision/recall, false-positive/negative rates, calibration, selective risk/coverage, and subgroup results. Physical Android performance and privacy isolation are release gates.
