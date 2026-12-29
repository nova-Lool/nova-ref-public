# SoccerTrack v2 revision pin and schema gate

**Audit date:** 2026-12-29  
**Purpose:** metadata-first component benchmark preparation only. This document does not authorize a referee verdict, app integration, or bulk dataset download.

## 1. Access and licensing

The account holder confirmed that the Hugging Face dataset page displays an explicit access-granted message and the v1.2 card is visible.

- Dataset page: https://huggingface.co/datasets/atomscott/soccertrack-v2
- Dataset release stated by the card: `v1.2`
- Dataset licence: CC BY 4.0, subject to attribution.
- Upstream code licence: MIT.
- Dataset licence text: https://github.com/AtomScott/SoccerTrack-v2/blob/main/LICENSE-DATA
- Code licence: https://github.com/AtomScott/SoccerTrack-v2/blob/main/LICENSE

Access confirmation is not a manifest/checksum audit. No dataset payload has been downloaded as part of this audit.

## 2. Immutable upstream code reference

The public upstream `main` branch was resolved on 2026-12-29:

- Repository: https://github.com/AtomScott/SoccerTrack-v2
- Branch: `main`
- Commit SHA: `a752d294df2a0e816e827b70f284980698f5a50e`
- Commit URL: https://github.com/AtomScott/SoccerTrack-v2/commit/a752d294df2a0e816e827b70f284980698f5a50e
- Git tree SHA: `b8668d8f65d6709bfb72967418c507214fa713cb`

The upstream GitHub repository did not resolve a `v1.2` Git tag ref during this check. The `v1.2` identifier is confirmed from the Hugging Face dataset card, not from the code repository tag. Do not represent the code commit as a dataset revision or assume they are coupled. Before downloading, record the exact Hugging Face dataset revision/commit SHA from its repository metadata and file listing.

## 3. Schema findings — parser must fail closed

### GSR

Upstream `docs/format-gsr.md` contains a prominent maintainer warning that the published files do not match the documented schema. It reports a real released file with a SoccerNet-COCO top-level object (`info`, `images`, `annotations`, `categories`) rather than the documented flat-record array. It also reports:

- `image_id` is a string in shipped annotations, not the documented integer.
- Player identity, role, jersey and team fields are nested under `attributes`.
- Pitch positions are in `bbox_pitch.x_bottom_middle` / `y_bottom_middle`, not top-level `x` / `y`.
- `bbox_image` and `bbox_pitch` are objects, not the arrays shown in the specification.
- Pitch-line and camera annotation records also occur.
- Declared image dimensions are reported as incorrect for nine of ten matches.

Source: https://github.com/AtomScott/SoccerTrack-v2/blob/a752d294df2a0e816e827b70f284980698f5a50e/docs/format-gsr.md

**Gate:** no production parser until a small real sample from the authorized release is inspected and a versioned schema adapter is tested against it. Preserve unknown fields; reject malformed coordinates; never silently coerce IDs or geometry.

### BAS

The documented BAS format is one JSON object per match with an `annotations` array. Events use `gameTime`, `position`, `label`, `team`, optional `player_id`, and optional `visibility`. The documented `position` is milliseconds from the kickoff of the half specified by `gameTime`; do not assume it is a match-global timestamp. Same-time `Shot` + `Goal` events must not be collapsed. There is no dedicated `Penalty` class.

Source: https://github.com/AtomScott/SoccerTrack-v2/blob/a752d294df2a0e816e827b70f284980698f5a50e/docs/format-bas.md

**Gate:** validate event schema, allowed 12 labels, half/time alignment, duplicate timestamps and null actor handling against actual release samples.

### MOT

The documented MOT format is MOTChallenge CSV with 1-indexed frames and pixel-space boxes. The MOT subset is described as selected clips for the SoccerTrack Challenge, not necessarily a complete set of all-match full-length annotations. The baseline README lists YOLOv8-s + ByteTrack as suggested research defaults; it does not provide pretrained weights.

Sources:
- https://github.com/AtomScott/SoccerTrack-v2/blob/a752d294df2a0e816e827b70f284980698f5a50e/docs/format-mot.md
- https://github.com/AtomScott/SoccerTrack-v2/blob/a752d294df2a0e816e827b70f284980698f5a50e/baselines/mot/README.md

**Gate:** inspect one `seqinfo.ini` and `gt.txt` from the smallest authorized MOT sequence; validate CSV column count, frame indexing, sequence dimensions, ignored rows, and frame/video correspondence before scoring.

## 4. Split discipline

Use the release's official match-disjoint split; do not randomly split frames or clips across train/validation/test. Keep the validation and test match IDs untouched during tuning. Record match IDs in every result. Report MOT metrics only as tracking metrics (e.g. HOTA/IDF1/MOTA); GSR metrics only as game-state reconstruction metrics; BAS metrics only as temporal action-spotting metrics.

## 5. Download and storage limits

- Do not download the full 145 GB release.
- First obtain the exact HF dataset revision SHA, file manifest, per-file byte sizes, and available checksums/ETags.
- Select only the smallest authorized MOT sample needed for parser validation.
- Keep benchmark data outside the NOVA REF application repository and outside the Android app package.
- Do not upload user videos, app evidence, frames, derived geometry, or private data to Hugging Face, GitHub, or any cloud service.
- If the dataset service does not expose checksums, calculate SHA-256 immediately after an authorized download and retain the exact source path/revision metadata.

## 6. NOVA REF boundary

SoccerTrack v2 contains GSR/BAS/MOT annotations, not independently adjudicated referee decisions. It cannot establish offside, foul, handball, penalty, DOGSO, or other law-application accuracy. Its ball trajectories are reconstructed between event anchors and must not be treated as independent per-frame ball ground truth.

No change is permitted to the fail-closed gate:
- `REFEREE_MODEL_NOT_VALIDATED`
- `NO_AUTOMATED_REFEREE_VERDICT`
- `verdictPermitted: false`

**Current result:** upstream code commit pinned; dataset release label confirmed by the user; exact HF dataset revision, manifest, checksums, and real sample schema remain unverified. No dataset files or weights downloaded. No referee model admitted.


## 7. Split and download-helper cross-check

The upstream `baselines/mot/config.yaml` currently declares train/validation/test sequences that do not match the v1.2 Hugging Face dataset-card split reported by the account holder. In particular, the config lists 132877 among training matches and 118578 as validation, while the dataset card places 132877 in validation and 118578 in training. Treat this as a material split-source conflict: the dataset-card split is the intended official split for this benchmark, but the exact v1.2 manifest and split metadata must be reconciled before training or evaluation. Do not use the upstream baseline config's split assignments uncritically.

The upstream `scripts/download.sh --match ID` filter includes `gsr/`, `bas/`, `mot/`, `raw/`, and `videos/` for that match. It is therefore too broad for a minimal MOT-only sample. Use an explicit include pattern for the selected MOT sequence only after obtaining the exact Hugging Face dataset revision and file manifest; do not use `--match` for the initial minimal download.

A standard-library-only local validator and synthetic unit tests have been added under `scripts/benchmark/` and `tests/benchmark/`. They validate MOT CSV shape, frame indexing, finite/positive boxes, sequence bounds, class/confidence/visibility, and preservation of ignore rows. These are software contract tests only; they are not a dataset run or tracking score.
