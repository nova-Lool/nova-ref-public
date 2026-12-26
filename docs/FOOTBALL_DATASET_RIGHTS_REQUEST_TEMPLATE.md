# Rights and provenance request — Football-Image-Dataset

Subject: Permission and provenance clarification for commercial offline football-object-detection research

Hello,

We are evaluating the Football-Image-Dataset repository (612 annotated football match frames; ball/player/referee classes) for a possible offline, on-device football video analysis application.

The repository declares CC BY 4.0. Before downloading or using any image for training, evaluation, or derived model weights, could you please clarify the following in writing?

1. **Source and provenance:** From which original match recordings or image sources were the 612 frames extracted? Please identify the rights holder(s), broadcaster(s), competition(s), and source URLs or source identifiers where disclosure is permitted.
2. **Authority to license:** Did you create the underlying footage, or do you hold written permission from the relevant rights holder(s) to license the image content itself under CC BY 4.0? If not, what separate terms govern the underlying footage?
3. **Commercial ML use:** Does your permission explicitly cover commercial machine-learning training and evaluation, including commercial deployment of a model trained on the images?
4. **Model weights:** May trained/derived weights be distributed and embedded in a closed-source commercial Android application? Are there any restrictions on weights, outputs, or derivative works?
5. **Attribution and notices:** What exact attribution, change notices, and license references should accompany a trained model and app?
6. **People and other rights:** Are there any relevant publicity, privacy, likeness, trademark, broadcaster-graphics, database, or contractual restrictions?
7. **Match grouping:** Can you provide match/source identifiers for each image (or a split manifest) so we can create match-disjoint train/validation/test splits and prevent frame leakage?

We will not download, redistribute, or train on the images unless the rights and intended uses are clearly confirmed. We will not upload any end-user match footage to external services; all eventual inference is intended to remain local on-device.

Thank you for your time and clarification.

Best regards,
NOVA REF research review

---

## Decision record

- Candidate page describes 612 Full HD frames extracted from football match footage and declares CC BY 4.0.
- A related public paper identifies the dataset as a contribution, but that alone does not establish chain of title or permission from the underlying broadcast rights holders.
- Current decision: **HOLD — do not download or train** until the above questions are answered with adequate evidence.
- This request is a draft only. It has not been sent to the dataset maintainer.
