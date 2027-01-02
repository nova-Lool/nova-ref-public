# Official TrackEval reference runner

**Status:** official-reference integration smoke gate; not yet a parity certification of the NOVA REF in-house diagnostic evaluator.

## Pinned reference

- Repository: https://github.com/JonathonLuiten/TrackEval
- Commit: `12c8791b303e0a0b50f753af204249e622d0281a`
- License: MIT (retain attribution and license notice when redistributing TrackEval source).
- The pinned version is used because it is a known immutable reference; dependency versions are pinned in CI to preserve compatibility with its legacy NumPy aliases.

TrackEval describes its HOTA implementation as the reference implementation and lists HOTA, CLEAR/MOTA, and Identity/IDF1 metrics. The official MOTChallenge runner accepts a benchmark split, tracker folder, sequence information, and metric families.

## Local usage

Install the pinned runtime dependencies in a research environment, and check out TrackEval at the pinned commit. Then run:

```bash
python scripts/benchmark/run_trackeval_reference.py \
  --trackeval-root /path/to/TrackEval \
  --gt /local/benchmark/sequence/gt/gt.txt \
  --pred /local/benchmark/predictions/sequence.txt \
  --output /local/benchmark/reports/trackeval-reference.json
```

The runner creates a temporary MOTChallenge-compatible directory tree, invokes TrackEval's official Python API, extracts HOTA/DetA/AssA, MOTA, and IDF1, then deletes the temporary staging tree. It reads annotation and prediction CSVs only; it does not read video, download data, or send user evidence to a server.

Accepted input:
- GT: 9 or 10 columns; the first 9 are staged as MOTChallenge ground truth.
- Predictions: 7 or 10 columns; 7-column rows are extended with `-1,-1,-1` world-coordinate placeholders.
- Both files must contain 1-indexed frames and finite numeric box fields.
- Use only properly licensed, match-disjoint evaluation data and preserve the dataset's attribution and revision metadata.

## CI smoke tests

The `trackeval-reference.yml` workflow checks out the pinned TrackEval commit and evaluates two synthetic fixtures:
1. Perfect two-frame tracking, expected to score 1.0 on HOTA, DetA, AssA, MOTA, and IDF1.
2. A two-frame identity switch, expected to reduce HOTA, MOTA, and IDF1.

These tests prove that the pinned official implementation can be called and that the result extraction is wired correctly. They are synthetic software tests, not real SoccerTrack results.

## What is not yet certified

- This runner does **not** yet establish numerical parity between `evaluate_mot_tracking.py` and TrackEval. The in-house evaluator remains explicitly labelled `NOT_TRACKEVAL_CERTIFIED`; do not cite its HOTA/MOTA/IDF1 values as official TrackEval scores.
- A separate golden-fixture comparison must be completed before the in-house evaluator is used for benchmark reporting.
- No real SoccerTrack media or annotations are included in this repository or CI run.
- MOT tracking metrics do not validate ball tracking, contact detection, offside, fouls, handball, penalties, DOGSO, or any IFAB interpretation.
- Keep NOVA REF's referee verdict gate closed: `production_approval=NOT_APPROVED`.

## References

- TrackEval: https://github.com/JonathonLuiten/TrackEval
- Official MOTChallenge runner: https://github.com/JonathonLuiten/TrackEval/blob/12c8791b303e0a0b50f753af204249e622d0281a/scripts/run_mot_challenge.py
- HOTA reference implementation: https://github.com/JonathonLuiten/TrackEval/blob/12c8791b303e0a0b50f753af204249e622d0281a/trackeval/metrics/hota.py
