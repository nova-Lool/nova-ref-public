# SoccerTrack multi-sequence evaluation with official TrackEval

**Status:** implementation of an offline evaluation runner; no real dataset or model results are claimed.

## Purpose

`scripts/benchmark/evaluate_soccertrack_split.py` evaluates a complete locally held
`VALIDATION` or `TEST` split in one invocation of the pinned official TrackEval
MOTChallenge evaluator. It reports per-match metrics and TrackEval's combined
multi-sequence metrics. This avoids incorrectly averaging per-match metrics to
pretend that the result is a dataset-level aggregate.

## Local inputs

The dataset must already be acquired under its applicable terms. Supply the
same intake manifest accepted by `validate_football_benchmark_intake.py`,
with:
- immutable SoccerTrack v2 revision and explicit CC BY 4.0 license record;
- non-overlapping official train/validation/test match IDs;
- a locally present, byte-counted and SHA-256-pinned `MOT_GT` file for every
  match in the selected split.

Predictions must already exist locally as `<matchId>.txt` in a separate
predictions directory. Each file uses the MOT prediction format accepted by
`run_trackeval_reference.py`. The runner rejects a split if even one declared
match lacks ground truth or predictions. It does not silently evaluate a
partial split.

Example:

```bash
python scripts/benchmark/evaluate_soccertrack_split.py \
  --manifest /research/soccertrack/manifest.json \
  --dataset-root /research/soccertrack/data \
  --predictions-root /research/soccertrack/predictions/model-abc \
  --split VALIDATION \
  --model-sha256 <64-character-checkpoint-sha256> \
  --device "Android 14; physical device model; CPU XNNPACK" \
  --trackeval-root /research/TrackEval \
  --output /research/soccertrack/reports/model-abc-validation.json
```

Use a validation split while developing. Keep the test split untouched until
the model, thresholds, and preprocessing are frozen. Do not tune on test
results. Record the actual model hash and physical device; do not use a
placeholder hash or emulator label as a physical-device measurement.

## Privacy and licensing

- No network requests or downloads are performed.
- User-uploaded NOVA REF clips and evidence are never read.
- Only local annotation and prediction CSVs are staged in a temporary folder.
- The temporary TrackEval staging folder is deleted on exit.
- Keep the source dataset, videos, annotations, and predictions outside the
  repository and APK. Preserve the dataset attribution and license terms.

## Interpretation limits

SoccerTrack MOT metrics evaluate player-box tracking and identity association.
They do not validate ball localization, contact detection, offside geometry,
fouls, handball, penalties, DOGSO, or IFAB interpretation. A successful run
does not authorize a referee verdict. Keep
`referee_decision_validation=NOT_SUPPORTED_BY_MOT_TRACKING_DATA` and
`production_approval=NOT_APPROVED`.

## Current blocker

This runner is infrastructure only. The repository does not currently contain
the licensed SoccerTrack payload or a validated football detector/tracker
checkpoint. Therefore no real-match benchmark result can be produced until
the authorized local dataset and model predictions are supplied and verified.
