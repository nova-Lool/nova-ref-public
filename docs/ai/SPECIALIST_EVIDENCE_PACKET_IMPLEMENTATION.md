# Specialist evidence packet — implementation note

The module `src/referee/specialistEvidencePacket.mjs` implements a deterministic, local-only contract for packaging evidence requirements for OFFSIDE, PENALTY, and FOUL.

It checks shared provenance/time/visibility/tracking/uncertainty fields and incident-specific evidence fields. It also verifies that a model manifest matches the incident type and declares signature, checksum, independent validation, calibration, and domain-match checks. IFAB ruleset metadata must be explicitly verified.

**This is not a visual detector or referee model.** It does not populate evidence fields from video, infer contact, classify an event, interpret law, or issue a verdict. Generic COCO person/ball detections are explicitly insufficient. Even a complete packet is marked only as ready for a future decision engine and `verdictPermitted` remains false.

Tests use synthetic logic-only inputs; they do not measure football-analysis accuracy.
