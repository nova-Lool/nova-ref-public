# Fut Traffic and RF-DETR — NOVA REF Candidate Review

Date: 2027-01-02

Decision: research reference only; no model or weight is admitted to production.

Fut Traffic is Apache-2.0 and documents a local player/ball tracking pipeline based on RF-DETR and C-BIoU. It targets one fixed panoramic camera and states that event detection is future work. Its measured tracking report is a single-match/single-ground result (HOTA 0.3836, DetA 0.6573, AssA 0.2242, IDF1 0.4022). The project's own ball benchmark reports correct final selection in 0.5850 of evaluated frames at 640 px across six TeamTrack clips. These results are not sufficient for NOVA REF deployment or referee decisions.

Its notices distinguish Apache-2.0 RF-DETR Nano/Small/Medium/Large from optional variants under a different license, and explain that exact ball checkpoints have different provenance; one DFL-trained checkpoint is explicitly not redistributed. No exact suitable distributable football ball checkpoint was verified.

RF-DETR has a direct LiteRT export route documented for Android, but the separate TFLite ONNX-to-TF route is explicitly experimental and carries numerical/output-layout risks. Direct LiteRT remains an experiment only. The first isolated test should use an official unmodified Apache-2.0 small checkpoint to validate export/runtime packaging, not to claim football detection. A football-trained checkpoint and independently licensed match-disjoint evaluation corpus remain necessary.

Do not change NOVA REF production detector, do not upload user media, and keep verdictPermitted=false. See the candidate register for full gates and source links.
