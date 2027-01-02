# Offline MOT tracking evaluator — v1

**Status:** engineering diagnostic only; not a referee-decision model.

## Purpose

`scripts/benchmark/evaluate_mot_tracking.py` evaluates a local MOTChallenge-style ground-truth file against a local prediction file. It performs no network requests, does not copy media, and never reads user-uploaded NOVA REF evidence.

Example:

```bash
python scripts/benchmark/evaluate_mot_tracking.py \
  --gt /local/benchmark/sequence/gt/gt.txt \
  --pred /local/benchmark/predictions/sequence.txt \
  --output /local/benchmark/reports/sequence.json
```

The report includes:
- HOTA averaged over IoU thresholds 0.05 through 0.95 in 0.05 increments;
- DetA and AssA averaged over the same thresholds;
- MOTA and IDF1 at IoU 0.50;
- precision, recall, TP, FP, FN, identity switches;
- ignored ground-truth rows and predictions suppressed by ignore regions.

## Input contract

- Ground truth: MOTChallenge CSV with 9 or 10 columns:
  `frame,id,x,y,w,h,conf,class,visibility[,extra]`.
- Predictions: MOT-style CSV with 7 or 10 columns:
  `frame,id,x,y,w,h,confidence[,x,y,z]`.
- Frames are 1-indexed; IDs are positive integers; boxes have finite positive dimensions.
- Ground-truth class `1` is evaluated; class `-1` or confidence `0` is ignored.
- A prediction is suppressed when more than 50% of its own area overlaps an ignored GT box.
- Out-of-image boxes are retained; source annotations must not be silently clipped.

## Official TrackEval reference and parity gate

The pinned official reference is TrackEval commit
`12c8791b303e0a0b50f753af204249e622d0281a`. The reference adapter is
`scripts/benchmark/run_trackeval_reference.py`.

The dedicated CI job runs both reference smoke tests and
`tests/benchmark/test_trackeval_numeric_parity.py`. The parity fixtures compare
NOVA REF and official TrackEval outputs for HOTA, DetA, AssA, MOTA, and IDF1
with an absolute tolerance of `1e-6` on:
1. perfect two-object tracking;
2. a single-object identity switch;
3. a missed detection and a false positive.

A passing result establishes numerical agreement **only on these synthetic
fixtures and the tested input conventions**. It is not proof of universal
TrackEval parity. Additional cases are still required for ignored regions,
empty frames, crowded/overlapping detections, fragmentation, non-contiguous
frames, class filtering, and multi-sequence aggregation. Until these cases are
covered, keep the evaluator protocol label
`NOVA_REF_MOT_DIAGNOSTIC_V1_NOT_TRACKEVAL_CERTIFIED` and do not present its
metrics as official benchmark scores.

Record evaluator version, dataset revision, exact match IDs, prediction
model/checkpoint hash, device, and command with every report.

## Interpretation limits

SoccerTrack MOT results measure player-tracking components only. They do not
validate ball localization, contact detection, offside, fouls, handball,
penalties, DOGSO, or any IFAB law interpretation. The app's referee verdict
gate must remain closed; `production_approval=NOT_APPROVED` and
`referee_decision_validation=NOT_SUPPORTED_BY_MOT_TRACKING_DATA`.

## Data handling

Keep authorized benchmark files in a local research workspace outside the NOVA
REF repository and APK. Do not commit videos, annotations, prediction dumps,
private clips, frames, or derived evidence. Preserve CC BY 4.0 attribution and
dataset revision metadata in any external research report.
